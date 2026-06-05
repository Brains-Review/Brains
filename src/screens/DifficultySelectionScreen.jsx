import React, { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { getDocs, getDoc, query, limit } from "firebase/firestore";
import { Lock, ChevronLeft } from "lucide-react";
import { getGuestTrialCount } from "../services/guestTrialService";
import BottomWave from "../components/BottomWave";
import { formatDifficultyLabel } from "../utils/difficultyDisplay";
import {
  appDifficultiesCollection,
  appQuestionsCollection,
  appTopicDoc,
  appUserProgressDoc,
} from "../services/firestorePaths";

const GUEST_MAX_TRIES = 3;
const ORDERED_LEVELS = ["Core", "Advanced"];
const STATUS_REGEX = /\s*\((UNDER DEVELOPMENT|Under Development|Coming Soon|In Progress)\)/i;
const normalizeDifficultyLabel = (value = "") =>
  String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

const isCoreDifficultyLabel = (value) => {
  const normalized = normalizeDifficultyLabel(value);
  return normalized === "core" || normalized === "beginner" || normalized === "easy";
};

const DifficultySelectionScreen = () => {
  const { subjectId, topicId } = useParams();
  const navigate = useNavigate();
  const { user, isGuest } = useAuth();
  const uid = user?.uid;

  const [difficulties, setDifficulties] = useState([]);
  const [topicTitle, setTopicTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleStart = useCallback((difficultyId, routeState = {}) => {
    navigate(
      `/question-choices/${encodeURIComponent(subjectId)}/${encodeURIComponent(topicId)}/${difficultyId}`,
      {
        state: routeState,
      }
    );
  }, [subjectId, topicId, navigate]);

  const handleRetry = useCallback(() => {
    setError(null);
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  const hasQuestionsForDifficulty = useCallback(async (difficultyId, metadata = {}) => {
    if (typeof metadata.hasQuestions === "boolean") {
      return metadata.hasQuestions;
    }

    if (typeof metadata.questionCount === "number") {
      return metadata.questionCount > 0;
    }

    const qRef = appQuestionsCollection(subjectId, topicId, difficultyId);
    const qSnap = await getDocs(query(qRef, limit(1)));
    return !qSnap.empty;
  }, [subjectId, topicId]);

  useEffect(() => {
    window.scrollTo(0, 0);

    let isMounted = true;

    const loadData = async () => {
      try {
        setError(null);
        const topicDocRef = appTopicDoc(subjectId, topicId);
        const diffRef = appDifficultiesCollection(subjectId, topicId);
        const progressRef = uid ? appUserProgressDoc(uid, topicId) : null;

        const [topicSnap, diffSnap, progressSnap] = await Promise.all([
          getDoc(topicDocRef),
          getDocs(diffRef),
          progressRef ? getDoc(progressRef) : Promise.resolve(null),
        ]);

        if (!isMounted) return;

        const progressData = progressSnap?.exists() ? progressSnap.data() : { bestScore: 0 };
        const rawTitle = topicSnap.exists() ? topicSnap.data().title || topicId : topicId;
        setTopicTitle(rawTitle.replace(STATUS_REGEX, "").trim());

        const levelDocs = diffSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        const questionsChecks = await Promise.all(
          levelDocs.map(async (docData) => {
            const hasQuestions = await hasQuestionsForDifficulty(docData.id, docData);
            return { id: docData.id, hasQuestions };
          })
        );

        if (!isMounted) return;

        const list = ORDERED_LEVELS.map((levelName) => {
          const targetIsCore = isCoreDifficultyLabel(levelName);
          const matchingDoc = levelDocs.find((d) => {
            const docLevel = normalizeDifficultyLabel(d.level || d.title || d.id || "");
            return targetIsCore
              ? isCoreDifficultyLabel(docLevel)
              : docLevel === normalizeDifficultyLabel(levelName);
          });
          if (!matchingDoc) return null;

          const hasQuestions = questionsChecks.find((c) => c.id === matchingDoc.id)?.hasQuestions ?? false;
          const displayName = formatDifficultyLabel(levelName);
          const questionCount =
            typeof matchingDoc.questionCount === "number" && Number.isFinite(matchingDoc.questionCount)
              ? matchingDoc.questionCount
              : null;
          let isUnlocked = false;
          let remainingTries = null;

          if (isGuest) {
            const triesLeft = getGuestTrialCount(subjectId, topicId, GUEST_MAX_TRIES);
            isUnlocked = targetIsCore && triesLeft > 0;
            remainingTries = targetIsCore ? triesLeft : null;
          } else if (targetIsCore) {
            isUnlocked = true;
          } else {
            isUnlocked = (progressData.bestScore || 0) >= 80;
          }

          const routeDifficultyTitle = targetIsCore ? "Beginner" : levelName;

          return {
            id: matchingDoc.id,
            rawName: levelName,
            displayName,
            routeDifficultyTitle,
            isUnlocked,
            remainingTries,
            hasQuestions,
            questionCount,
          };
        }).filter(Boolean);

        if (isMounted) {
          setDifficulties(list);
        }
      } catch (err) {
        if (isMounted) setError(err.message || "Failed to load difficulties.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [subjectId, topicId, uid, isGuest, hasQuestionsForDifficulty, refreshKey]);

  if (loading) {
    return (
      <div className="min-h-screen min-h-[100dvh] relative isolate overflow-hidden flex flex-col items-center justify-center bg-[#FAF9F6]">
        <div role="status" aria-live="polite" className="flex flex-col items-center justify-center text-center">
          <div
            className="animate-spin rounded-full h-14 w-14 border-t-4 border-b-4 border-[#072b06]"
            aria-hidden="true"
          />
          <p className="mt-6 text-[#072b06] font-black uppercase tracking-widest text-xs animate-pulse">
            Loading Levels...
          </p>
        </div>
        <div className="absolute inset-x-0 bottom-0 z-0">
          <BottomWave />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen min-h-[100dvh] relative isolate overflow-hidden flex flex-col items-center justify-center bg-[#FAF9F6] p-6 text-center">
        <div role="alert" aria-live="assertive" className="max-w-md">
          <p className="text-[#811312] font-bold mb-4">{error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-6 py-2 bg-[#072b06] text-white rounded-full font-bold"
          >
            Try Again
          </button>
        </div>
        <div className="absolute inset-x-0 bottom-0 z-0">
          <BottomWave />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-[100dvh] relative isolate overflow-hidden bg-[#FAF9F6] flex flex-col font-sans">
      <main className="relative z-10 flex-1 pt-2 px-6 pb-32 sm:pb-36 max-w-7xl mx-auto w-full">
        <div className="relative flex items-center justify-center mb-6 min-h-[64px]">
          <div className="text-center px-12">
            <h1 className="text-[#072b06] font-heading font-black text-2xl sm:text-3xl tracking-widest uppercase leading-tight">
              {topicTitle}
            </h1>
            <div className="h-1.5 w-20 bg-[#ca9833] mx-auto mt-4 rounded-full" />
            <p className="mt-4 text-[#072b06]/70 font-body font-black uppercase tracking-widest text-[10px] sm:text-xs">
              {isGuest ? "Trial Mode: Core Only" : "Select Difficulty"}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/90 text-[#072b06] shadow-sm border border-gray-300 transition-all duration-200 hover:bg-white hover:border-[#ca9833] hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/25 touch-manipulation select-none"
          >
            <ChevronLeft
              size={24}
              strokeWidth={2.5}
              aria-hidden="true"
            />
          </button>

        </div>

        <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
          {difficulties.map((difficulty) => {
              const { isUnlocked, id, rawName, displayName, remainingTries, hasQuestions, routeDifficultyTitle } = difficulty;
              const questionCount =
                typeof difficulty.questionCount === "number" && Number.isFinite(difficulty.questionCount)
                  ? difficulty.questionCount
                : null;

            const itemSubtitle = !hasQuestions ? "Questions coming soon" :
              isGuest && !isCoreDifficultyLabel(rawName) ? "Locked in Trial" :
              isGuest && remainingTries === 0 ? <span className="font-mono">No Tries Left</span> :
              isGuest && isCoreDifficultyLabel(rawName) ? <><span className="font-mono">{remainingTries}</span> Tries Left</> :
              isUnlocked
                ? <><span className="font-mono">{questionCount ?? 10}</span> {questionCount === 1 ? "Question" : "Questions"}</>
                : <><span>Unlock at </span><span className="font-mono">8/10</span><span> Score</span></>;

            const canStart = isUnlocked && hasQuestions;

            return (
              <button
              key={id}
              type="button"
              disabled={!canStart}
              onClick={() => handleStart(id, { topicTitle, difficultyTitle: routeDifficultyTitle })}
              aria-disabled={!canStart}
              aria-label={
                canStart
                  ? `Start ${displayName} quiz`
                    : `${displayName} quiz is not available`
                }
                className={`bg-white border-2 rounded-[2.5rem] p-8 shadow-sm flex flex-col items-center justify-center text-center min-h-[240px] transition-all duration-300 w-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/25 select-none touch-manipulation ${
                  canStart
                    ? "border-[#072b06]/10 cursor-pointer hover:shadow-2xl hover:border-[#ca9833] hover:-translate-y-1 active:scale-95"
                    : "border-gray-300 opacity-60 cursor-not-allowed"
                }`}
              >
                <h3 className="text-[#072b06] font-heading font-black text-lg sm:text-xl uppercase tracking-wider mb-2">
                  {displayName}
                </h3>

                <div
                  className={`px-4 py-1.5 rounded-full text-[10px] font-body font-black uppercase tracking-widest mb-6 ${
                    !hasQuestions ? "bg-[#ca9833]/10 text-[#ca9833]" :
                      isUnlocked ? "bg-[#811312]/10 text-[#811312]" : "bg-[#FAF9F6] text-[#072b06]/55"
                  }`}
                >
                  {!hasQuestions ? "\u2022 Under Development" :
                    isUnlocked ? "\u2022 Available" : "\u2022 Locked"}
                </div>

                <p className="text-[#072b06]/70 font-body font-bold text-xs uppercase tracking-wide mb-6">
                  {itemSubtitle}
                </p>

                {canStart ? (
                  <div className="px-10 py-3 bg-[#072b06] text-white font-body font-black uppercase text-[10px] tracking-[0.2em] rounded-full shadow-md">
                    Start Quiz
                  </div>
                ) : (
                  <div className="p-3 bg-[#FAF9F6] rounded-full">
                    <Lock size={20} className="text-[#072b06]/55" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </main>

      <div className="absolute inset-x-0 bottom-0 z-0">
        <BottomWave />
      </div>
    </div>
  );
};

export default DifficultySelectionScreen;
