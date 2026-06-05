// src/services/quizService.js

import {
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  limit,
  orderBy,
  startAfter,
  where,
  increment,
  serverTimestamp,
  runTransaction,
  writeBatch,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { db } from "../firebase";
import { createQuestion, isQuestionValid } from "../models/quizModels";
import {
  getRotationState,
  rememberShownQuestions,
} from "./questionRotationService";
import { syncUserProfile } from "./userService";
import {
  appDifficultyDoc,
  appQuestionsCollection,
  appSubjectDoc,
  appTopicDoc,
  appUserDoc,
  appUserPerformanceHistoryCollection,
  appUserProgressDoc,
  appUserStatsDoc,
  appUserTopicMasteryDoc,
} from "./firestorePaths";

const normalizeStoredLabel = (value) => {
  const text = String(value || "").trim();
  if (!text || /^loading(\.\.\.)?$/i.test(text)) {
    return "";
  }
  return text;
};

const getDifficultyRank = (difficultyLevel = "") => {
  const text = String(difficultyLevel || "").toLowerCase();

  if (text.includes("advance")) return 2;
  if (text.includes("advanced")) return 2;
  if (text.includes("beginner")) return 1;
  if (text.includes("easy")) return 1;

  return 1;
};

const shuffleInPlace = (items) => {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

const backfillTopicMasteryFromRecentHistory = async (historyEntries = [], uid) => {
  const userId = uid || quizService.getUserId();
  if (!userId || !Array.isArray(historyEntries) || historyEntries.length === 0) {
    return [];
  }

  const groupedByTopic = historyEntries.reduce((acc, entry) => {
    const topicId = entry?.topicId || "unknown";
    if (!acc[topicId]) {
      acc[topicId] = [];
    }
    acc[topicId].push(entry);
    return acc;
  }, {});

  const topicEntries = Object.entries(groupedByTopic);
  if (topicEntries.length === 0) {
    return [];
  }

  const batch = writeBatch(db);
  const backfilledDocs = [];

  for (const [topicId, entries] of topicEntries) {
    const latestAttempt = entries[0] || {};
    const bestScore = entries.reduce(
      (max, entry) => Math.max(max, Number(entry?.scorePercent || 0)),
      0
    );
    const bestDifficultyRank = entries.reduce(
      (max, entry) => Math.max(max, getDifficultyRank(entry?.difficultyLevel)),
      0
    );
    const subjectId = latestAttempt.subjectId || "unknown";
    const subjectTitle = normalizeStoredLabel(latestAttempt.subjectTitle) || "Unknown Subject";
    const topicTitle = normalizeStoredLabel(latestAttempt.topicTitle) || topicId;
    const currentRank = bestDifficultyRank >= 2 ? 2 : 1;

    const docData = {
      subjectId,
      subjectTitle,
      topicId,
      topicTitle,
      bestScore,
      bestDifficultyLevel: currentRank >= 2 ? "ADVANCE" : "BEGINNER",
      bestDifficultyRank: currentRank,
      maxPoints: 2,
      earnedPoints: currentRank >= 2 ? 2 : 1,
      attempts: entries.length,
      lastScore: Number(latestAttempt.scorePercent || 0),
      lastDifficultyLevel: normalizeStoredLabel(latestAttempt.difficultyLevel) || "BEGINNER",
      lastAttemptAt: latestAttempt.timestamp || serverTimestamp(),
      backfilledFromRecentHistory: true,
      backfilledAt: serverTimestamp(),
    };

    const topicMasteryRef = appUserTopicMasteryDoc(userId, topicId);

    batch.set(topicMasteryRef, docData, { merge: true });
    backfilledDocs.push({
      id: topicId,
      ...docData,
    });
  }

  await batch.commit();
  return backfilledDocs;
};

const quizService = {
  /* ================================
     AUTH HELPERS
  ================================= */
  getUserId: () => getAuth().currentUser?.uid,

  /* ================================
     USER PROFILE
  ================================= */
  // syncUserProfile removed - now in userService.js

  /* ================================
     LEVEL UNLOCK LOGIC
  ================================= */
  isLevelUnlocked: async (topicId, difficulty) => {
    const lowerDiff = difficulty.toLowerCase();

    if (lowerDiff === "beginner" || lowerDiff === "easy") return true;

    const uid = quizService.getUserId();
    if (!uid) return false;

    try {
      const progressRef = appUserProgressDoc(uid, topicId);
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
      const requestedSize = Math.max(Number(size) || 0, 0);
      if (requestedSize <= 0) {
        return [];
      }

      const poolSize = Math.min(
        Math.max(requestedSize * 2, 20),
        50
      );
      const questionsRef = appQuestionsCollection(subjectId, topicId, difficultyId);

      const rotationState = getRotationState(subjectId, topicId, difficultyId);
      const recentQuestionIds = new Set(rotationState.recentQuestionIds || []);

      const fetchQuestionDocs = async (cursorId = null, queryLimit = poolSize) => {
        const baseQuery = cursorId
          ? query(
            questionsRef,
            orderBy(documentId()),
            startAfter(cursorId),
            limit(queryLimit)
          )
          : query(questionsRef, orderBy(documentId()), limit(queryLimit));

        const snapshot = await getDocs(baseQuery);
        return snapshot.docs;
      };

      const seenDocIds = new Set();
      const fetchedDocs = [];
      let nextCursorId = rotationState.lastCursorId || null;
      const toValidQuestions = (docs) =>
        docs
          .map((docSnap) => createQuestion(docSnap.data(), docSnap.id))
          .filter((q) => {
            const valid = isQuestionValid(q);
            if (!valid) console.warn(`Invalid question: ${q.id}`);
            return valid;
          });

      const primaryDocs = await fetchQuestionDocs(rotationState.lastCursorId);
      if (primaryDocs.length) {
        nextCursorId = primaryDocs[primaryDocs.length - 1].id;
      }
      for (const docSnap of primaryDocs) {
        if (seenDocIds.has(docSnap.id)) continue;
        seenDocIds.add(docSnap.id);
        fetchedDocs.push(docSnap);
      }

      let validQuestions = toValidQuestions(fetchedDocs);
      let freshQuestions = validQuestions.filter(
        (q) => !recentQuestionIds.has(q.id)
      );

      if (freshQuestions.length < requestedSize) {
        const wrapLimit = Math.max(
          requestedSize - freshQuestions.length,
          requestedSize
        );
        const wrappedDocs = await fetchQuestionDocs(
          null,
          wrapLimit
        );
        if (wrappedDocs.length) {
          nextCursorId = wrappedDocs[wrappedDocs.length - 1].id;
        }
        for (const docSnap of wrappedDocs) {
          if (seenDocIds.has(docSnap.id)) continue;
          seenDocIds.add(docSnap.id);
          fetchedDocs.push(docSnap);
        }

        validQuestions = toValidQuestions(fetchedDocs);
        freshQuestions = validQuestions.filter(
          (q) => !recentQuestionIds.has(q.id)
        );
      }

      if (!validQuestions.length) return [];

      const shuffledFreshQuestions = shuffleInPlace([...freshQuestions]);
      const fallbackQuestions = shuffleInPlace(
        validQuestions.filter((q) => recentQuestionIds.has(q.id))
      );

      const selected = [...shuffledFreshQuestions, ...fallbackQuestions].slice(
        0,
        requestedSize
      );

      const selectedIds = selected.map((q) => q.id);

      const traversalBoundaryId =
        fetchedDocs[fetchedDocs.length - 1]?.id ||
        nextCursorId ||
        rotationState.lastCursorId ||
        null;

      rememberShownQuestions(
        subjectId,
        topicId,
        difficultyId,
        selectedIds,
        traversalBoundaryId
      );

      return selected;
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
    metadata = {}
  ) => {
    const uid = quizService.getUserId();

    if (isGuest) {
      return {
        success: true,
        message: "Guest mode - results not saved",
      };
    }

    if (!uid) throw new Error("User not logged in");

    const {
      subjectId,
      topicId: perfTopicId,
      difficultyId,
    } = performance;
    const providedSubjectTitle =
      normalizeStoredLabel(performance.subjectTitle) ||
      normalizeStoredLabel(metadata.subjectTitle);
    const providedTopicTitle =
      normalizeStoredLabel(performance.topicTitle) ||
      normalizeStoredLabel(metadata.topicTitle);
    const providedDifficultyLevel =
      normalizeStoredLabel(performance.difficultyLevel) ||
      normalizeStoredLabel(metadata.difficultyLevel);

    try {
      /* ================================
         FETCH TITLES + LEVEL
      ================================= */

      let subjectTitle = providedSubjectTitle;
      let topicTitle = providedTopicTitle;
      let difficultyLevel = providedDifficultyLevel;

      const needsSubjectTitleLookup = !subjectTitle;
      const needsTopicTitleLookup = !topicTitle;
      const needsDifficultyLookup = !difficultyLevel;

      const subjectSnapPromise = needsSubjectTitleLookup
        ? getDoc(appSubjectDoc(subjectId))
        : Promise.resolve(null);
      const topicSnapPromise = needsTopicTitleLookup
        ? getDoc(appTopicDoc(subjectId, perfTopicId))
        : Promise.resolve(null);
      const difficultySnapPromise = needsDifficultyLookup
        ? getDoc(appDifficultyDoc(subjectId, perfTopicId, difficultyId))
        : Promise.resolve(null);

      const [subjectSnap, topicSnap, difficultySnap] = await Promise.all([
        subjectSnapPromise,
        topicSnapPromise,
        difficultySnapPromise,
      ]);

      if (needsSubjectTitleLookup) {
        subjectTitle = subjectSnap?.exists?.()
          ? subjectSnap.data().title || "Unknown Subject"
          : "Unknown Subject";
      }

      if (needsTopicTitleLookup) {
        topicTitle = topicSnap?.exists?.()
          ? topicSnap.data().title || "Unknown Topic"
          : "Unknown Topic";
      }

      if (needsDifficultyLookup) {
        difficultyLevel = difficultySnap?.exists?.()
          ? difficultySnap.data().level || difficultyId
          : difficultyId;
      }

      /* ================================
         SAVE PERFORMANCE
      ================================= */

      const batch = writeBatch(db);

      const historyRef = doc(appUserPerformanceHistoryCollection(uid));
      const summaryRef = appUserStatsDoc(uid);

      batch.set(historyRef, {
        ...performance,
        subjectTitle,
        topicTitle,
        difficultyLevel,
        timestamp: serverTimestamp(),
      });

      batch.set(
        summaryRef,
        {
          totalAttempts: increment(1),
          totalScoreSum: increment(performance.scorePercent || 0),
          lastScore: performance.scorePercent || 0,
          lastUpdated: serverTimestamp(),
        },
        { merge: true }
      );

      /* ================================
         PROGRESS UPDATE
      ================================= */

      if (performance.scorePercent >= 80) {
        const progressRef = appUserProgressDoc(uid, perfTopicId);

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

      const topicMasteryRef = appUserTopicMasteryDoc(uid, perfTopicId);

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(topicMasteryRef);
        const existing = snap.exists() ? snap.data() : {};

        const previousBestScore = Number(existing.bestScore || 0);
        const previousBestRank = Number(existing.bestDifficultyRank || 0);

        const currentScore = Number(performance.scorePercent || 0);
        const currentRank = getDifficultyRank(difficultyLevel);

        const nextBestScore = Math.max(previousBestScore, currentScore);
        const nextBestRank = Math.max(previousBestRank, currentRank);

        transaction.set(
          topicMasteryRef,
          {
            subjectId,
            subjectTitle,
            topicId: perfTopicId,
            topicTitle,
            bestScore: nextBestScore,
            bestDifficultyLevel: nextBestRank >= 2 ? "ADVANCE" : "BEGINNER",
            bestDifficultyRank: nextBestRank,
            maxPoints: 2,
            earnedPoints: nextBestRank >= 2 ? 2 : 1,
            attempts: increment(1),
            lastScore: currentScore,
            lastDifficultyLevel: difficultyLevel,
            lastAttemptAt: serverTimestamp(),
          },
          { merge: true }
        );
      });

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
      appUserPerformanceHistoryCollection(uid),
      orderBy("timestamp", "desc"),
      limit(50)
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
      appUserPerformanceHistoryCollection(uid),
      where("topicId", "==", topicId),
      orderBy("timestamp", "desc"),
      limit(50)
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
      const userRef = appUserDoc(uid);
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
  isLevelUnlocked,
  getRandomQuestionsForDifficulty,
  submitQuizResults,
  getPerformanceHistory,
  getHistoryByTopic,
  isAccountEnabled,
} = quizService;

export { backfillTopicMasteryFromRecentHistory };
export { syncUserProfile };

export default quizService;
