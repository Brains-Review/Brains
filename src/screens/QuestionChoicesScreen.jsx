// src/screens/QuestionChoicesScreen.jsx
import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuiz } from "../hooks/useQuiz";
import { RefreshCw, CheckCircle, XCircle, ChevronRight, Lock } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";

const QuestionChoicesScreen = () => {
  const { subjectId, topicId, difficulty } = useParams();
  const navigate = useNavigate();
  const { isGuest } = useAuth();

  useEffect(() => {
    if (isGuest) {
      const key = `tries_${topicId}`;
      const triesLeft = parseInt(localStorage.getItem(key) ?? "3", 10);
      if (triesLeft <= 0 && difficulty.toLowerCase() === "beginner") {
        navigate(`/difficulties/${subjectId}/${topicId}`);
      }
      // Also prevent guests from accessing non-beginner levels if they try to bypass via URL
      if (difficulty.toLowerCase() !== "beginner") {
        navigate(`/difficulties/${subjectId}/${topicId}`);
      }
    }
  }, [isGuest, topicId, difficulty, subjectId, navigate]);

  const {
    uiState,
    selectAnswer,
    handleNextQuestion,
    finishQuiz
  } = useQuiz(subjectId, topicId, difficulty, 10, isGuest);

  const {
    currentQuestion,
    remainingSeconds,
    currentQuestionNumber,
    totalQuestions,
    isLoading,
    error,
    isQuizCompleted,
    correctCount,
    totalTimeSeconds,
    totalQuestionSeconds
  } = uiState;

  /* ---------------- TITLE FETCH ---------------- */

  const [topicTitle, setTopicTitle] = useState("Loading...");
  const [difficultyTitle, setDifficultyTitle] = useState("Loading...");
  const [titleError, setTitleError] = useState(null);

  const cleanTitle = (title) =>
    title.replace(/\s*\((under development|coming soon|in progress)\)/i, "").trim();

  useEffect(() => {
    const loadTitles = async () => {
      try {
        const topicSnap = await getDoc(
          doc(db, "subjects", subjectId, "topics", topicId)
        );
        setTopicTitle(topicSnap.data()?.title ?? "Topic");

        const diffSnap = await getDoc(
          doc(
            db,
            "subjects",
            subjectId,
            "topics",
            topicId,
            "difficulties",
            difficulty
          )
        );
        setDifficultyTitle(diffSnap.data()?.level ?? difficulty);
      } catch (err) {
        setTitleError("Failed loading titles");
      }
    };
    loadTitles();
  }, [subjectId, topicId, difficulty]);

  /* ---------------- SOUNDS ---------------- */

  const playSound = (isCorrect) => {
    try {
      const audio = new Audio(isCorrect ? "/sounds/correct.mp3" : "/sounds/incorrect.mp3");
      audio.currentTime = 0;
      audio.play();
    } catch {}
  };

  useEffect(() => {
    if (
      remainingSeconds <= 5 &&
      remainingSeconds > 0 &&
      !currentQuestion?.hasAnswered
    ) {
      const audio = new Audio("/sounds/countdown.mp3");
      audio.play().catch(() => {});
    }
  }, [remainingSeconds, currentQuestion]);

  const [isTerminated, setIsTerminated] = useState(false);

  useEffect(() => {
    if (isQuizCompleted || isTerminated) return;

    const handleViolation = () => {
      document.body.classList.add("blackout-mode");
      setIsTerminated(true);
      finishQuiz();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) handleViolation();
    };

    const handleBlur = () => {
      // In many mobile browsers, opening the screenshot/recording UI triggers a blur event
      handleViolation();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    
    return () => {
      document.body.classList.remove("blackout-mode");
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
    };
  }, [isQuizCompleted, isTerminated, finishQuiz]);

  /* ---------------- HANDLERS ---------------- */

  const handleSelect = (index) => {
    if (currentQuestion.hasAnswered) return;
    selectAnswer(index);
    const isCorrect = index === currentQuestion.question.correctAnswerIndex;
    playSound(isCorrect);
  };

  const handleNext = () => {
    if (currentQuestionNumber === totalQuestions) {
      finishQuiz();
    } else {
      handleNextQuestion();
    }
  };

  /* ---------------- TERMINATED ---------------- */

  if (isTerminated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#8b292a] p-8 text-center">
        <div className="bg-white/20 p-6 rounded-full mb-6">
          <Lock className="w-16 h-16 text-white" />
        </div>
        <h1 className="text-white font-black text-3xl mb-4 uppercase tracking-tighter">
          EXAM TERMINATED
        </h1>
        <p className="text-white/90 font-bold mb-10 leading-relaxed max-w-xs">
          Switching tabs, minimizing the browser, or locking your device is a violation of our security policy. Your progress has been invalidated.
        </p>
        <button
          onClick={() => navigate("/subjects")}
          className="w-full max-w-xs py-4 bg-white text-[#8b292a] font-black rounded-2xl shadow-xl uppercase tracking-widest hover:bg-gray-100 transition-colors"
        >
          Return to Subjects
        </button>
      </div>
    );
  }

  /* ---------------- STATES ---------------- */

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-[#014621] mb-4" />
        <p className="text-[#014621] font-bold animate-pulse">Loading Questions...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6 text-center">
        <XCircle className="w-16 h-16 text-red-600 mb-4" />
        <p className="text-red-600 font-bold text-lg mb-6">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-8 py-3 bg-[#014621] text-white font-bold rounded-full shadow-md"
        >
          Try Again
        </button>
      </div>
    );
  }

  /* ---------------- COMPLETED ---------------- */

  if (isQuizCompleted) {
    const scorePercent = Math.round((correctCount / totalQuestions) * 100);
    const isPassed = scorePercent >= 80;
    const avg = totalQuestions ? Math.round(totalTimeSeconds / totalQuestions) : 0;

    return (
      <div className="min-h-screen flex flex-col items-center pt-2 px-6 pb-6 bg-gray-50 overflow-y-auto">
        <h1 className="text-[#014621] font-black text-2xl tracking-widest mb-6 uppercase text-center">
          Quiz Results
        </h1>

        <div className="relative w-40 h-40 mb-8">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" stroke="#E0E0E0" strokeWidth="8" fill="none" />
            <circle
              cx="50"
              cy="50"
              r="40"
              stroke={isPassed ? "#014621" : "#7A1013"}
              strokeWidth="8"
              fill="none"
              strokeDasharray="251.2"
              strokeDashoffset={251.2 * (1 - scorePercent / 100)}
              strokeLinecap="round"
              className="transition-all duration-1000"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center text-3xl font-black text-[#014621]">
            {scorePercent}%
          </div>
        </div>

        <p className={`font-black uppercase mb-8 ${isPassed ? "text-[#014621]" : "text-[#7A1013]"}`}>
          {isPassed ? "Excellent! Level Mastered" : "Keep Practicing!"}
        </p>

        <div className="grid grid-cols-3 gap-4 w-full max-w-sm mb-8">
          <Stat label="Correct" value={`${correctCount}/${totalQuestions}`} />
          <Stat
            label="Time"
            value={`${Math.floor(totalTimeSeconds / 60)}:${(totalTimeSeconds % 60)
              .toString()
              .padStart(2, "0")}`}
          />
          <Stat label="Avg/Q" value={`${avg}s`} />
        </div>

        {isGuest && (
          <div className="bg-[#ca9833]/10 border-2 border-[#ca9833] rounded-2xl p-4 mb-6 w-full max-w-sm text-center">
            <p className="text-[#ca9833] font-black text-sm uppercase">
              Guest Trial Finished
            </p>
            <p className="text-xs text-gray-600 mb-3">
              Sign up to save your progress permanently.
            </p>
            <button
              onClick={() => navigate("/login")}
              className="bg-[#014621] text-white px-6 py-2 rounded-full font-bold text-xs"
            >
              CREATE ACCOUNT
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 w-full max-w-sm">
          <button
            onClick={() => window.location.reload()}
            className="flex items-center justify-center gap-2 py-4 bg-[#014621] text-white font-black rounded-2xl shadow-lg uppercase"
          >
            <RefreshCw size={18} /> Retake Quiz
          </button>

          <button
            onClick={() => navigate(-1)}
            className="py-4 bg-white text-[#014621] border-2 border-[#014621] font-black rounded-2xl uppercase"
          >
            Back to Difficulties
          </button>
        </div>
      </div>
    );
  }

  /* ---------------- ACTIVE QUIZ ---------------- */

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 pb-10">
      {/* Header */}
      <div className="bg-white pt-1 px-4 pb-4 flex items-center justify-between shadow-sm sticky top-0 z-10">
        <div className="text-center flex-1">
          <p className="text-[10px] font-black text-gray-400 uppercase">
            Question {currentQuestionNumber} of {totalQuestions}
          </p>

          <p className="text-xs font-black text-[#014621] uppercase tracking-widest">
            {titleError ? difficulty : difficultyTitle}
          </p>

          <p className="text-sm font-bold text-black">
            {cleanTitle(topicTitle)}
          </p>
        </div>

        {/* Timer */}
        <div className="relative w-10 h-10">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="45" stroke="#F3F4F6" strokeWidth="10" fill="none" />
            <circle
              cx="50"
              cy="50"
              r="45"
              stroke={remainingSeconds <= 5 ? "#7A1013" : "#014621"}
              strokeWidth="10"
              fill="none"
              strokeDasharray="282.6"
              strokeDashoffset={282.6 * (1 - remainingSeconds / totalQuestionSeconds)}
              strokeLinecap="round"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-black text-xs">
            {remainingSeconds}
          </span>
        </div>
      </div>

      {/* Question */}
      <div className="p-6 flex-1">
        <div className="bg-white rounded-3xl p-6 shadow-sm mb-8 border-b-4 border-gray-200">
          <p className="text-[#1C2526] font-extrabold text-lg text-center">
            {currentQuestion.question.questionText}
          </p>
        </div>

        {/* Choices */}
        <div className="flex flex-col gap-4 mb-8">
          {currentQuestion.question.choices.map((choice, index) => {
            const isSelected = currentQuestion.selectedIndex === index;
            const isCorrectAnswer =
              currentQuestion.question.correctAnswerIndex === index;
            const hasAnswered = currentQuestion.hasAnswered;

            let border = "border-gray-200";
            let icon = null;
            let bg = "bg-white";

            if (hasAnswered) {
              if (isCorrectAnswer) {
                border = "border-[#014621] border-b-4";
                bg = "bg-green-50";
                icon = <CheckCircle className="text-[#014621] w-5 h-5" />;
              } else if (isSelected) {
                border = "border-[#7A1013] border-b-4";
                bg = "bg-red-50";
                icon = <XCircle className="text-[#7A1013] w-5 h-5" />;
              }
            }

            return (
              <button
                key={index}
                onClick={() => handleSelect(index)}
                disabled={hasAnswered}
                className={`p-5 rounded-2xl border-2 flex justify-between items-center ${border} ${bg}`}
              >
                <span className="font-bold text-sm">{choice}</span>
                {icon}
              </button>
            );
          })}
        </div>

        {/* Result */}
        {currentQuestion.hasAnswered &&
          currentQuestion.shouldShowExplanation && (
            <>
              <div
                className={`p-4 rounded-2xl mb-4 flex items-center gap-3 ${
                  currentQuestion.isCorrect ? "bg-[#014621]" : "bg-[#7A1013]"
                }`}
              >
                {currentQuestion.isCorrect ? (
                  <CheckCircle className="text-white" />
                ) : (
                  <XCircle className="text-white" />
                )}
                <span className="text-white font-black uppercase text-sm">
                  {currentQuestion.isCorrect ? "Correct!" : "Incorrect"}
                </span>
              </div>

              <div className="bg-[#ca9833] p-5 rounded-2xl shadow-lg border-b-4 border-[#a17a29]">
                <h4 className="text-white font-black text-[10px] uppercase mb-1">
                  Explanation
                </h4>
                <p className="text-white text-sm font-bold italic">
                  {currentQuestion.feedbackExplanation}
                </p>
              </div>
            </>
          )}
      </div>

      {/* Next */}
      <div className="px-6 py-4">
        <button
          onClick={handleNext}
          disabled={!currentQuestion.hasAnswered}
          className={`w-full py-4 font-black rounded-2xl shadow-xl flex items-center justify-center gap-2 uppercase ${
            !currentQuestion.hasAnswered
              ? "bg-gray-300 text-gray-500"
              : "bg-[#014621] text-white"
          }`}
        >
          {currentQuestionNumber === totalQuestions
            ? "Finish Quiz"
            : "Next Question"}
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  );
};

/* ---------------- STAT COMPONENT ---------------- */

const Stat = ({ label, value }) => (
  <div className="bg-white p-4 rounded-2xl shadow-sm border text-center">
    <p className="text-[10px] text-gray-400 font-bold uppercase mb-1">
      {label}
    </p>
    <p className="text-xl font-black text-[#014621]">{value}</p>
  </div>
);

export default QuestionChoicesScreen;
