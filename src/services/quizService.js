// src/services/quizService.js

import {
  collection,
  doc,
  getDoc,
  setDoc,
  getDocs,
  query,
  orderBy,
  where,
  limit,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { db } from "../firebase";
import { createQuestion, isQuestionValid } from "../models/quizModels";

const quizService = {
  /* ================================
     AUTH HELPERS
  ================================= */
  getUserId: () => getAuth().currentUser?.uid,

  /* ================================
     USER PROFILE
  ================================= */
  syncUserProfile: async (email, displayName = null) => {
    const uid = quizService.getUserId();
    if (!uid) throw new Error("User not authenticated");

    const userRef = doc(db, "users", uid);

    const profileData = {
      email,
      lastActivity: serverTimestamp(),
    };

    if (displayName) profileData.displayName = displayName;

    await setDoc(userRef, profileData, { merge: true });
  },

  /* ================================
     LEVEL UNLOCK LOGIC
  ================================= */
  isLevelUnlocked: async (topicId, difficulty) => {
    const lowerDiff = difficulty.toLowerCase();

    if (lowerDiff === "beginner" || lowerDiff === "easy") return true;

    const uid = quizService.getUserId();
    if (!uid) return false;

    try {
      const progressRef = doc(db, "users", uid, "progress", topicId);
      const docSnap = await getDoc(progressRef);

      if (!docSnap.exists()) return false;

      const { maxLevel = "Beginner", bestScore = 0 } = docSnap.data();

      return (
        maxLevel.toLowerCase() === "advanced" ||
        bestScore >= 80
      );
    } catch (error) {
      console.error("isLevelUnlocked failed:", error);
      return false;
    }
  },

  /* ================================
     SUBJECT/TOPIC-BASED QUESTIONS
  ================================= */
  getRandomQuestionsForDifficulty: async (
    subjectId,
    topicId,
    difficultyId,
    size = 10
  ) => {
    try {
      const questionsRef = collection(
        db,
        "subjects",
        subjectId,
        "topics",
        topicId,
        "difficulties",
        difficultyId,
        "questions"
      );

      const snapshot = await getDocs(questionsRef);

      const validQuestions = snapshot.docs
        .map((doc) => createQuestion(doc.data(), doc.id))
        .filter((q) => {
          const valid = isQuestionValid(q);
          if (!valid) console.warn(`Invalid question: ${q.id}`);
          return valid;
        });

      if (!validQuestions.length) return [];

      // Fisher-Yates shuffle
      for (let i = validQuestions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [validQuestions[i], validQuestions[j]] = [
          validQuestions[j],
          validQuestions[i],
        ];
      }

      return validQuestions.slice(0, size);
    } catch (error) {
      console.error("Error fetching nested questions:", error);
      throw error;
    }
  },

  /* ================================
     QUIZ SUBMISSION + PROGRESS
  ================================= */
  submitQuizResults: async (
    performance,
    isGuest = false,
    topicId = null
  ) => {
    const uid = quizService.getUserId();

    if (isGuest) {
      if (topicId) {
        const key = `tries_${topicId}`;
        const current = parseInt(localStorage.getItem(key) || "3", 10);
        localStorage.setItem(key, Math.max(0, current - 1).toString());
      }

      return {
        success: true,
        message: "Guest mode – results not saved",
      };
    }

    if (!uid) throw new Error("User not logged in");

    const {
      subjectId,
      topicId: perfTopicId,
      difficultyId,
    } = performance;

    try {
      /* ================================
         FETCH TITLES + LEVEL
      ================================= */

      // Subject
      const subjectRef = doc(db, "subjects", subjectId);
      const subjectSnap = await getDoc(subjectRef);
      const subjectTitle = subjectSnap.exists()
        ? subjectSnap.data().title
        : "Unknown Subject";

      // Topic
      const topicRef = doc(
        db,
        "subjects",
        subjectId,
        "topics",
        perfTopicId
      );
      const topicSnap = await getDoc(topicRef);
      const topicTitle = topicSnap.exists()
        ? topicSnap.data().title
        : "Unknown Topic";

      // Difficulty
      const difficultyRef = doc(
        db,
        "subjects",
        subjectId,
        "topics",
        perfTopicId,
        "difficulties",
        difficultyId
      );
      const difficultySnap = await getDoc(difficultyRef);
      const difficultyLevel = difficultySnap.exists()
        ? difficultySnap.data().level
        : difficultyId;

      /* ================================
         SAVE PERFORMANCE
      ================================= */

      const batch = writeBatch(db);

      const historyRef = doc(
        collection(db, "users", uid, "performance_history")
      );

      batch.set(historyRef, {
        ...performance,
        subjectTitle,
        topicTitle,
        difficultyLevel,
        timestamp: serverTimestamp(),
      });

      /* ================================
         PROGRESS UPDATE
      ================================= */

      if (performance.scorePercent >= 80) {
        const progressRef = doc(
          db,
          "users",
          uid,
          "progress",
          perfTopicId
        );

        batch.set(
          progressRef,
          {
            subjectId,
            subjectTitle,
            topicTitle,
            maxLevel: difficultyLevel,
            bestScore: performance.scorePercent,
            lastUpdated: serverTimestamp(),
          },
          { merge: true }
        );
      }

      await batch.commit();

      return { success: true };
    } catch (error) {
      console.error("submitQuizResults failed:", error);
      throw error;
    }
  },

  /* ================================
     HISTORY
  ================================= */
  getPerformanceHistory: async () => {
    const uid = quizService.getUserId();
    if (!uid) throw new Error("User not logged in");

    const q = query(
      collection(db, "users", uid, "performance_history"),
      orderBy("timestamp", "desc")
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  getHistoryByTopic: async (topicId) => {
    const uid = quizService.getUserId();
    if (!uid) throw new Error("User not logged in");

    const q = query(
      collection(db, "users", uid, "performance_history"),
      where("topicId", "==", topicId),
      orderBy("timestamp", "desc")
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  /* ================================
     ACCOUNT STATUS
  ================================= */
  isAccountEnabled: async (uid) => {
    try {
      const userRef = doc(db, "users", uid);
      const docSnap = await getDoc(userRef);

      if (!docSnap.exists()) return true;

      return docSnap.data().status !== "Disabled";
    } catch (error) {
      console.error("Account status check failed:", error);
      return true;
    }
  },
};

/* ================================
   EXPORTS
================================= */

export const {
  syncUserProfile,
  isLevelUnlocked,
  getRandomQuestionsForDifficulty,
  submitQuizResults,
  getPerformanceHistory,
  getHistoryByTopic,
  isAccountEnabled,
} = quizService;

export default quizService;
