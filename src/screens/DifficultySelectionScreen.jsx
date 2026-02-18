import React, { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { Lock, ChevronLeft } from "lucide-react";

/**
 * THEME CONSTANTS 
 * Matching TopicSelectionScreen visual identity
 */
const COLORS = {
  DEEP_GREEN: "#062A07",
  GOLD: "#ca9833",
  SUCCESS_RED: "#dc2626", // Ready tag color from Topic screen
  OFF_WHITE: "#f9fafb",
  BUTTON_GREEN: "#014621"
};

const GUEST_MAX_TRIES = 3;
const ORDERED_LEVELS = ["Beginner", "Advanced"];
const STATUS_REGEX = /\s*\((UNDER DEVELOPMENT|Under Development|Coming Soon|In Progress)\)/i;

const DifficultySelectionScreen = () => {
  const { subjectId, topicId } = useParams();
  const navigate = useNavigate();
  const { user, isGuest } = useAuth();
  const uid = user?.uid;

  const [difficulties, setDifficulties] = useState([]);
  const [topicTitle, setTopicTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const handleStart = useCallback((difficultyId) => {
    navigate(`/question-choices/${encodeURIComponent(subjectId)}/${encodeURIComponent(topicId)}/${difficultyId}?isGuest=${isGuest}`);
  }, [subjectId, topicId, isGuest, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    let isMounted = true;
    const loadData = async () => {
      try {
        const topicDocRef = doc(db, "subjects", subjectId, "topics", topicId);
        const diffRef = collection(db, "subjects", subjectId, "topics", topicId, "difficulties");
        const progressRef = uid ? doc(db, "users", uid, "progress", topicId) : null;

        const [topicSnap, diffSnap, progressSnap] = await Promise.all([
          getDoc(topicDocRef),
          getDocs(diffRef),
          progressRef ? getDoc(progressRef) : Promise.resolve(null)
        ]);

        if (!isMounted) return;

        const progressData = progressSnap?.exists() ? progressSnap.data() : { bestScore: 0 };

        const rawTitle = topicSnap.exists() ? topicSnap.data().title || topicId : topicId;
        setTopicTitle(rawTitle.replace(STATUS_REGEX, "").trim());

        const levelDocs = diffSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        // Check for questions availability for each difficulty
        const questionsChecks = await Promise.all(
          levelDocs.map(async (docData) => {
            const qRef = collection(db, "subjects", subjectId, "topics", topicId, "difficulties", docData.id, "questions");
            const qSnap = await getDocs(qRef);
            return { id: docData.id, hasQuestions: !qSnap.empty };
          })
        );

        const list = ORDERED_LEVELS.map((levelName) => {
          const matchingDoc = levelDocs.find(d => d.level?.toLowerCase() === levelName.toLowerCase());
          if (!matchingDoc) return null;

          const hasQuestions = questionsChecks.find(c => c.id === matchingDoc.id)?.hasQuestions ?? false;
          let isUnlocked = false;
          let remainingTries = null;

          if (isGuest) {
            const key = `tries_${topicId}`;
            const triesLeft = parseInt(localStorage.getItem(key) || GUEST_MAX_TRIES, 10);
            isUnlocked = levelName === "Beginner" && triesLeft > 0;
            remainingTries = levelName === "Beginner" ? triesLeft : null;
          } else {
            // New logic: Beginner is always unlocked, others based on bestScore
            if (levelName.toLowerCase() === "beginner" || levelName.toLowerCase() === "easy") {
              isUnlocked = true;
            } else {
              // Unlock higher levels if beginner's bestScore >= 80% (8/10)
              isUnlocked = (progressData.bestScore || 0) >= 80;
            }
          }

          return { id: matchingDoc.id, displayName: levelName, isUnlocked, remainingTries, hasQuestions };
        }).filter(Boolean);

        setDifficulties(list);
      } catch (err) {
        if (isMounted) setError(err.message || "Failed to load difficulties.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadData();
    return () => { isMounted = false; };
  }, [subjectId, topicId, isGuest, uid]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-14 w-14 border-t-4 border-b-4 border-[#062A07]"></div>
        <p className="mt-6 text-[#062A07] font-black uppercase tracking-widest text-xs animate-pulse">Loading Levels...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6 text-center">
        <p className="text-red-600 font-bold mb-4">{error}</p>
        <button 
          onClick={() => window.location.reload()}
          className="px-6 py-2 bg-[#062A07] text-white rounded-full font-bold"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <main className="flex-1 pt-2 px-6 pb-6 max-w-7xl mx-auto w-full">
        
        {/* HEADER SECTION - Same as Topic Screen */}
        <div className="relative flex items-center justify-center mb-6 min-h-[64px]">
          <div className="text-center px-12">
            <h1 className="text-[#062A07] font-black text-2xl sm:text-3xl tracking-widest uppercase leading-tight">
              {topicTitle}
            </h1>
            <div className="h-1.5 w-20 bg-[#ca9833] mx-auto mt-4 rounded-full" />
            <p className="mt-4 text-gray-500 font-black uppercase tracking-widest text-[10px] sm:text-xs">
              {isGuest ? "Trial Mode: Beginner Only" : "Select Difficulty"}
            </p>
          </div>

          <button
            onClick={() => navigate(-1)}
            className="absolute right-0 p-3 rounded-2xl bg-white shadow-sm border border-gray-100 hover:bg-gray-50 active:scale-95 transition-all group"
          >
            <ChevronLeft size={24} className="text-[#14532d] group-hover:-translate-x-1 transition-transform" strokeWidth={3} />
          </button>
        </div>

        {/* GRID SECTION */}
        <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
          {difficulties.map((difficulty) => {
            const { isUnlocked, id, displayName, remainingTries, hasQuestions } = difficulty;
            
            const itemSubtitle = !hasQuestions ? "Questions coming soon" :
                                 isGuest && displayName !== "Beginner" ? "Locked in Trial" :
                                 isGuest && remainingTries === 0 ? "No tries left" :
                                 isGuest && displayName === "Beginner" ? `${remainingTries} tries left` :
                                 isUnlocked ? "10 Questions" : "Unlock at 8/10 score";

            const canStart = isUnlocked && hasQuestions;

            return (
              <div
                key={id}
                onClick={() => canStart && handleStart(id)}
                className={`bg-white border-2 rounded-[2.5rem] p-8 shadow-sm flex flex-col items-center justify-center text-center min-h-[240px] transition-all duration-300 ${
                  canStart 
                    ? 'border-[#006400]/10 cursor-pointer hover:shadow-2xl hover:border-[#ca9833] hover:-translate-y-1 active:scale-95' 
                    : 'border-gray-100 opacity-60 cursor-not-allowed'
                }`}
              >
                <h3 className="text-[#062A07] font-black text-lg sm:text-xl uppercase tracking-wider mb-2">
                  {displayName}
                </h3>

                {/* Status Badge - Matching Topic Screen style */}
                <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-6 ${
                  !hasQuestions ? 'bg-amber-50 text-amber-600' :
                  isUnlocked ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-400'
                }`}>
                  {!hasQuestions ? '● Under Development' :
                   isUnlocked ? '● Available' : '● Locked'}
                </div>
                
                <p className="text-gray-500 font-bold text-xs uppercase tracking-wide mb-6">
                  {itemSubtitle}
                </p>

                {canStart ? (
                  <button className="px-10 py-3 bg-[#014621] text-white font-black uppercase text-[10px] tracking-[0.2em] rounded-full shadow-md">
                    Start Quiz
                  </button>
                ) : (
                  <div className="p-3 bg-gray-50 rounded-full">
                    <Lock size={20} className="text-gray-400" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default DifficultySelectionScreen;