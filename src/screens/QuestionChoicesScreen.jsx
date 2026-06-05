// src/screens/QuestionChoicesScreen.jsx
import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { useQuiz } from "../hooks/useQuiz";
import {
  RefreshCw,
  CheckCircle,
  XCircle,
  ChevronRight,
  Lock,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { getDoc } from "firebase/firestore";
import { PrivacyScreen } from "@capacitor-community/privacy-screen";
import {
  clearGuestTrialMarker,
  consumeGuestTrial,
  getGuestTrialCount,
  hasGuestTrialStarted,
} from "../services/guestTrialService";
import { formatDifficultyLabel } from "../utils/difficultyDisplay";
import { appDifficultyDoc, appTopicDoc } from "../services/firestorePaths";

const shuffleArray = (items) => {
  const copy = [...items];

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy;
};

const escapeHtml = (value = "") => {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

const plainTextToHtml = (value = "") => {
  return escapeHtml(value)
    .replace(/\r\n/g, "\n")
    .replace(/\n/g, "<br />");
};

const htmlToPlainText = (value = "") => {
  const temp = document.createElement("div");
  temp.innerHTML = value;
  return temp.textContent || temp.innerText || "";
};

const sanitizeRichHtml = (value = "") => {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const allowedTags = new Set(["BR", "STRONG", "B", "EM", "I", "U", "SUP", "SUB"]);
  const wrapper = document.createElement("div");
  wrapper.innerHTML = raw;

  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent || "");
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const tagName = node.tagName.toUpperCase();
    if (tagName === "BR") return "<br />";

    const children = Array.from(node.childNodes).map(walk).join("");
    if (!allowedTags.has(tagName)) {
      return children;
    }

    const normalizedTag =
      tagName === "B"
        ? "strong"
        : tagName === "I"
        ? "em"
        : tagName.toLowerCase();

    return `<${normalizedTag}>${children}</${normalizedTag}>`;
  };

  return Array.from(wrapper.childNodes).map(walk).join("");
};

const isSafeImageSrc = (value = "") =>
  /^(https?:|data:image\/|blob:|\/)/i.test(String(value || "").trim());

const extractQuestionImages = (question = {}) => {
  const htmlSources = [
    question.questionTextHtml,
    question.textHtml,
  ].filter(Boolean);

  const directSources = [
    question.questionImageUrl,
    question.imageUrl,
    question.questionImage,
    question.image,
  ].filter(Boolean);

  const images = [];

  htmlSources.forEach((html) => {
    const wrapper = document.createElement("div");
    wrapper.innerHTML = String(html || "");

    wrapper.querySelectorAll("img").forEach((img) => {
      const src = String(img.getAttribute("src") || "").trim();
      if (!src || !isSafeImageSrc(src)) return;

      images.push({
        src,
        alt: String(img.getAttribute("alt") || "Question image").trim(),
      });
    });
  });

  directSources.forEach((src) => {
    const normalizedSrc = String(src || "").trim();
    if (!normalizedSrc || !isSafeImageSrc(normalizedSrc)) return;

    images.push({
      src: normalizedSrc,
      alt: "Question image",
    });
  });

  const seen = new Set();
  return images.filter((image) => {
    const key = `${image.src}::${image.alt}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const getSafeHtml = (htmlValue = "", plainTextValue = "") => {
  const source = String(htmlValue || "").trim();
  return sanitizeRichHtml(source || plainTextToHtml(plainTextValue));
};

const getPlainText = (htmlValue = "", plainTextValue = "") => {
  const source = String(htmlValue || "").trim();
  if (source) {
    return htmlToPlainText(source);
  }
  return String(plainTextValue || "");
};

const RichText = ({ html, fallbackText, className = "" }) => (
  <span
    className={className}
    dangerouslySetInnerHTML={{ __html: getSafeHtml(html, fallbackText) }}
  />
);

const QuestionTextBody = ({ html, fallbackText, question = {} }) => {
  const images = React.useMemo(() => extractQuestionImages(question), [question]);
  const textHtml = React.useMemo(() => sanitizeRichHtml(html), [html]);
  const hasText = Boolean(textHtml.trim() || String(fallbackText || "").trim());

  return (
    <div className="space-y-4">
      {hasText && (
        <p className="text-[#072b06] font-body font-normal text-lg leading-relaxed text-left whitespace-pre-wrap">
          <RichText html={textHtml} fallbackText={fallbackText} className="whitespace-pre-wrap" />
        </p>
      )}

      {images.length > 0 && (
        <div className="space-y-3">
          {images.map((image, index) => (
            <figure
              key={`${image.src}-${index}`}
              className="overflow-hidden rounded-2xl border border-[#ca9833]/20 bg-[#FAF9F6]"
            >
              <img
                src={image.src}
                alt={image.alt || `Question image ${index + 1}`}
                className="block h-auto w-full object-contain"
                loading="lazy"
              />
            </figure>
          ))}
        </div>
      )}
    </div>
  );
};

const QuestionChoicesScreen = () => {
  const { subjectId, topicId, difficulty } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isGuest } = useAuth();
  const routeTopicTitle = location.state?.topicTitle;
  const routeDifficultyTitle = location.state?.difficultyTitle;
  const routeSubjectTitle = location.state?.subjectTitle;
  const routeQuestionDurationSeconds = location.state?.questionDurationSeconds;
  const [topicTitle, setTopicTitle] = useState(routeTopicTitle || "Loading...");
  const [difficultyTitle, setDifficultyTitle] = useState(
    routeDifficultyTitle || "Loading..."
  );
  const [titleError, setTitleError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  const cleanTitle = (title) =>
    title.replace(/\s*\((under development|coming soon|in progress)\)/i, "").trim();

  useEffect(() => {
    if (isGuest) {
      if (difficultyTitle === "Loading...") return;

      const lowerDifficulty = difficultyTitle.toLowerCase();
      const triesLeft = getGuestTrialCount(subjectId, topicId);

      if (lowerDifficulty === "beginner" && triesLeft <= 0) {
        navigate(`/difficulties/${subjectId}/${topicId}`);
        return;
      }

      // Also prevent guests from accessing non-beginner levels if they try to bypass via URL.
      if (lowerDifficulty !== "beginner") {
        navigate(`/difficulties/${subjectId}/${topicId}`);
        return;
      }

      // Consume a trial only once per active quiz session.
      if (!hasGuestTrialStarted(subjectId, topicId)) {
        consumeGuestTrial(subjectId, topicId);
      }
    }

    return () => {
      clearGuestTrialMarker(subjectId, topicId);
    };
  }, [isGuest, topicId, difficultyTitle, subjectId, navigate]);

  useEffect(() => {
    if (routeTopicTitle && routeDifficultyTitle) return;

    let isMounted = true;

    const loadTitles = async () => {
      try {
        if (!routeTopicTitle) {
          const topicSnap = await getDoc(
            appTopicDoc(subjectId, topicId)
          );

          if (isMounted) {
            setTopicTitle(topicSnap.data()?.title ?? "Topic");
          }
        }

        if (!routeDifficultyTitle) {
          const diffSnap = await getDoc(
            appDifficultyDoc(subjectId, topicId, difficulty)
          );

          if (isMounted) {
            setDifficultyTitle(diffSnap.data()?.level ?? difficulty);
          }
        }
      } catch {
        if (isMounted) {
          setTitleError("Failed loading titles");
          setDifficultyTitle(difficulty);
        }
      }
    };
    loadTitles();

    return () => {
      isMounted = false;
    };
  }, [
    subjectId,
    topicId,
    difficulty,
    routeTopicTitle,
    routeDifficultyTitle,
  ]);

  return (
    <QuestionChoicesQuizContent
      key={retryKey}
      subjectId={subjectId}
      topicId={topicId}
      difficulty={difficulty}
      isGuest={isGuest}
      topicTitle={topicTitle}
      difficultyTitle={difficultyTitle}
      routeSubjectTitle={routeSubjectTitle}
      routeQuestionDurationSeconds={routeQuestionDurationSeconds}
      titleError={titleError}
      cleanTitle={cleanTitle}
      onRetry={() => setRetryKey((key) => key + 1)}
      navigate={navigate}
    />
  );
};

const QuestionChoicesQuizContent = ({
  subjectId,
  topicId,
  difficulty,
  isGuest,
  topicTitle,
  difficultyTitle,
  routeSubjectTitle,
  routeQuestionDurationSeconds,
  titleError,
  cleanTitle,
  onRetry,
  navigate,
}) => {
  const { uiState, selectAnswer, handleNextQuestion, finishQuiz, abortQuiz } = useQuiz(
    subjectId,
    topicId,
    difficulty,
    10,
    isGuest,
    {
      questionDurationSeconds: routeQuestionDurationSeconds,
      topicTitle,
      subjectTitle: routeSubjectTitle,
      difficultyTitle,
    }
  );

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
    totalQuestionSeconds,
  } = uiState;

  const [isTerminated, setIsTerminated] = useState(false);

  const correctAudioRef = useRef(null);
  const incorrectAudioRef = useRef(null);
  const countdownAudioRef = useRef(null);
  const hasTerminatedRef = useRef(false);

  useEffect(() => {
    correctAudioRef.current = new Audio("/sounds/correct.mp3");
    incorrectAudioRef.current = new Audio("/sounds/incorrect.mp3");
    countdownAudioRef.current = new Audio("/sounds/countdown.mp3");

    return () => {
      [correctAudioRef.current, incorrectAudioRef.current, countdownAudioRef.current].forEach(
        (audio) => {
          if (!audio) return;
          audio.pause();
          audio.currentTime = 0;
        }
      );
    };
  }, []);

  const playSound = (isCorrect) => {
    try {
      const audio = isCorrect ? correctAudioRef.current : incorrectAudioRef.current;
      if (!audio) return;
      audio.pause();
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } catch {
      // Ignore autoplay or decoding failures.
    }
  };

  useEffect(() => {
    const audio = countdownAudioRef.current;
    if (
      !audio ||
      remainingSeconds > 5 ||
      remainingSeconds <= 1 ||
      currentQuestion?.hasAnswered
    ) {
      return;
    }

    if (audio.paused) {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    }
  }, [remainingSeconds, currentQuestion]);

  useEffect(() => {
    if (remainingSeconds === 1 && !currentQuestion?.hasAnswered) {
      playSound(false);
    }
  }, [remainingSeconds, currentQuestion]);

  const terminateQuiz = React.useCallback(() => {
    if (hasTerminatedRef.current) return;

    hasTerminatedRef.current = true;
    abortQuiz();
    setIsTerminated(true);
  }, [abortQuiz]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || isQuizCompleted || isTerminated) {
      return undefined;
    }

    let isCancelled = false;
    const handles = [];

    const registerListener = async (eventName) => {
      try {
        const handle = await PrivacyScreen.addListener(eventName, terminateQuiz);

        if (isCancelled) {
          await handle.remove().catch(() => {});
          return;
        }

        handles.push(handle);
      } catch {
        // Some native builds only support a subset of privacy events.
        // We keep the browser lifecycle fallbacks below as a safety net.
      }
    };

    registerListener("screenRecordingStarted");
    registerListener("screenshotTaken");

    return () => {
      isCancelled = true;
      handles.forEach((handle) => {
        handle.remove().catch(() => {});
      });
    };
  }, [isQuizCompleted, isTerminated, terminateQuiz]);

  useEffect(() => {
    if (isQuizCompleted || isTerminated) return undefined;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        terminateQuiz();
      }
    };

    const handleBlur = () => {
      terminateQuiz();
    };

    const handlePageHide = () => {
      terminateQuiz();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [isQuizCompleted, isTerminated, terminateQuiz]);

  const handleSelect = (index) => {
    if (!currentQuestion || currentQuestion.hasAnswered) return;
    selectAnswer(index);
    const isCorrect = index === currentQuestion.question.correctAnswerIndex;
    playSound(isCorrect);
  };

  const handleNext = () => {
    if (!currentQuestion) return;

    if (currentQuestionNumber === totalQuestions) {
      finishQuiz();
    } else {
      handleNextQuestion();
    }
  };

  if (isTerminated) {
    return (
      <div
        className="fixed inset-0 z-[10000] min-h-screen min-h-[100dvh] isolate overflow-hidden flex flex-col items-center justify-center bg-[#811312] px-6 py-10 text-center text-white font-body"
        role="alert"
        aria-live="assertive"
      >
        <div className="bg-white/20 p-6 rounded-full mb-6 shrink-0">
          <Lock className="w-16 h-16 text-white" aria-hidden="true" />
        </div>
        <h1 className="text-white font-heading font-black text-3xl mb-4 uppercase tracking-tighter">
          EXAM TERMINATED
        </h1>
        <p className="text-white/90 font-body font-bold mb-10 leading-relaxed max-w-xs">
          Switching tabs, minimizing the browser, or locking your device is a
          violation of our security policy. Your progress has been invalidated.
        </p>
        <button
          type="button"
          onClick={() => navigate("/subjects", { replace: true })}
          className="w-full max-w-xs py-4 bg-white text-[#811312] font-body font-black rounded-2xl shadow-xl uppercase tracking-widest hover:bg-[#FAF9F6] transition-colors"
        >
          Return to Subjects
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div
        className="min-h-screen min-h-[100dvh] relative isolate overflow-hidden flex flex-col items-center justify-center bg-[#FAF9F6] text-[#072b06] font-body"
        role="status"
        aria-live="polite"
      >
        <div
          className="animate-spin rounded-full h-12 w-12 border-b-4 border-[#072b06] mb-4"
          aria-hidden="true"
        />
        <p className="text-[#072b06] font-body font-bold animate-pulse">
          Loading Questions...
        </p>
        <div className="absolute inset-x-0 bottom-0 z-0">
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="min-h-screen min-h-[100dvh] relative isolate overflow-hidden flex flex-col items-center justify-center bg-[#FAF9F6] p-6 text-center text-[#072b06] font-body"
        role="alert"
        aria-live="assertive"
      >
        <XCircle className="w-16 h-16 text-[#811312] mb-4" aria-hidden="true" />
        <p className="text-[#811312] font-body font-bold text-lg mb-6">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="px-8 py-3 bg-[#072b06] text-white font-body font-bold rounded-full shadow-md hover:bg-[#203b05] transition-colors"
        >
          Try Again
        </button>
        <div className="absolute inset-x-0 bottom-0 z-0">
        </div>
      </div>
    );
  }

  if (isQuizCompleted) {
    const scorePercent = Math.round((correctCount / totalQuestions) * 100);
    const isPassed = scorePercent >= 80;
    const avg = totalQuestions ? Math.round(totalTimeSeconds / totalQuestions) : 0;

    return (
      <div className="min-h-screen min-h-[100dvh] relative isolate overflow-hidden flex flex-col items-center pt-2 px-6 pb-32 sm:pb-36 bg-[#FAF9F6] text-[#072b06] overflow-y-auto font-body">
        <h1 className="text-[#072b06] font-heading font-black text-2xl tracking-widest mb-6 uppercase text-center">
          Quiz Results
        </h1>

        <div className="relative w-40 h-40 mb-8">
          <svg
            className="w-full h-full transform -rotate-90"
            viewBox="0 0 100 100"
          >
            <circle cx="50" cy="50" r="40" stroke="#FAF9F6" strokeWidth="8" fill="none" />
            <circle
              cx="50"
              cy="50"
              r="40"
              stroke={isPassed ? "#072b06" : "#811312"}
              strokeWidth="8"
              fill="none"
              strokeDasharray="251.2"
              strokeDashoffset={251.2 * (1 - scorePercent / 100)}
              strokeLinecap="round"
              className="transition-all duration-1000"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center text-3xl font-black font-mono text-[#072b06]">
            {scorePercent}%
          </div>
        </div>

        <p
          className={`font-body font-black uppercase mb-8 ${
            isPassed ? "text-[#072b06]" : "text-[#811312]"
          }`}
        >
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
            <p className="text-[#ca9833] font-body font-black text-sm uppercase">
              Guest Trial Finished
            </p>
            <p className="text-xs text-[#072b06]/70 mb-3 font-body">
              Sign up to save your progress permanently.
            </p>
            <button
              type="button"
              onClick={() => navigate("/login", { replace: true })}
              className="bg-[#072b06] text-white px-6 py-2 rounded-full font-body font-bold text-xs"
            >
              CREATE ACCOUNT
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 w-full max-w-sm">
          {!isGuest && (
            <button
              type="button"
              onClick={onRetry}
              className="flex items-center justify-center gap-2 py-4 bg-[#072b06] text-white font-body font-black rounded-2xl shadow-xl uppercase"
            >
              <RefreshCw size={18} aria-hidden="true" /> Retake Quiz
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="py-4 bg-white text-[#072b06] border-2 border-[#072b06] font-body font-black rounded-2xl uppercase"
          >
            Back to Difficulties
          </button>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-0">
        </div>
      </div>
    );
  }

  const currentDifficultyTitle = titleError ? difficulty : difficultyTitle;
  const currentDifficultyDisplayTitle = formatDifficultyLabel(currentDifficultyTitle);

  return (
    <div className="min-h-screen min-h-[100dvh] relative isolate overflow-hidden flex flex-col bg-[#FAF9F6] text-[#072b06] pb-32 sm:pb-36 font-body">
      <div className="bg-white/95 pt-1 px-4 pb-4 flex items-center justify-between shadow-sm sticky top-0 z-20 border-b border-[#ca9833]/15">
        <div className="text-center flex-1">
          <p className="text-[10px] font-heading font-black text-[#072b06]/55 uppercase">
            Question{" "}
            <span className="font-mono">{currentQuestionNumber}</span> of{" "}
            <span className="font-mono">{totalQuestions}</span>
          </p>

          <p className="text-xs font-heading font-black text-[#072b06] uppercase tracking-widest">
            {currentDifficultyDisplayTitle}
          </p>

          <p className="text-sm font-body font-bold text-[#072b06]">
            {cleanTitle(topicTitle)}
          </p>
        </div>

        <div
          className="relative w-10 h-10"
          role="timer"
          aria-live="polite"
          aria-label={`Time remaining: ${remainingSeconds} seconds`}
        >
          <svg
            className="w-full h-full transform -rotate-90"
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            <circle cx="50" cy="50" r="45" stroke="#FAF9F6" strokeWidth="10" fill="none" />
            <circle
              cx="50"
              cy="50"
              r="45"
              stroke={remainingSeconds <= 5 ? "#811312" : "#072b06"}
              strokeWidth="10"
              fill="none"
              strokeDasharray="282.6"
              strokeDashoffset={282.6 * (1 - remainingSeconds / totalQuestionSeconds)}
              strokeLinecap="round"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-mono font-black text-xs text-[#072b06]">
            {remainingSeconds}
          </span>
        </div>
      </div>

      <div className="p-6 flex-1">
        <div className="bg-white rounded-3xl p-6 shadow-sm mb-8 border-b-4 border-[#ca9833]/25">
          <QuestionTextBody
            html={currentQuestion.question.questionTextHtml}
            fallbackText={currentQuestion.question.questionText}
            question={currentQuestion.question}
          />
        </div>

        <div className="flex flex-col gap-4 mb-8">
          <ShuffledChoicesList
            key={`${currentQuestionNumber}-${currentQuestion?.question?.questionText ?? ""}`}
            currentQuestion={currentQuestion}
            currentQuestionNumber={currentQuestionNumber}
            handleSelect={handleSelect}
          />
        </div>

        {currentQuestion.hasAnswered &&
          currentQuestion.shouldShowExplanation && (
            <>
              <div
                className={`p-4 rounded-2xl mb-4 flex items-center gap-3 ${
                  currentQuestion.isCorrect ? "bg-[#072b06]" : "bg-[#811312]"
                }`}
              >
                {currentQuestion.isCorrect ? (
                  <CheckCircle className="text-white" aria-hidden="true" />
                ) : (
                  <XCircle className="text-white" aria-hidden="true" />
                )}
                <span className="text-white font-body font-black uppercase text-sm">
                  {currentQuestion.isCorrect ? "Correct!" : "Incorrect"}
                </span>
              </div>

              <div className="bg-[#ca9833] p-5 rounded-2xl shadow-lg border-b-4 border-[#ca9833]">
                <h4 className="text-white font-body font-black text-[10px] uppercase mb-1">
                  Explanation
                </h4>
                <RichText
                  html={currentQuestion.feedbackExplanationHtml}
                  fallbackText={currentQuestion.feedbackExplanation}
                  className="text-white text-sm font-body font-normal leading-relaxed whitespace-pre-wrap"
                />
              </div>
            </>
          )}
      </div>

      <div className="px-6 py-4">
        <button
          type="button"
          onClick={handleNext}
          disabled={!currentQuestion.hasAnswered}
          className={`w-full py-4 font-body font-black rounded-2xl shadow-xl flex items-center justify-center gap-2 uppercase transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/25 ${
            !currentQuestion.hasAnswered
              ? "bg-[#FAF9F6] text-[#072b06]/45"
              : "bg-[#072b06] text-white"
          }`}
        >
          {currentQuestionNumber === totalQuestions ? "Finish Quiz" : "Next Question"}
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-0">
      </div>
    </div>
  );
};

const Stat = ({ label, value }) => (
  <div className="bg-white p-4 rounded-2xl shadow-sm border border-[#ca9833]/20 text-center">
    <p className="text-[10px] text-[#072b06]/55 font-body font-bold uppercase mb-1">
      {label}
    </p>
    <p className="text-xl font-black font-mono text-[#072b06]">{value}</p>
  </div>
);

const ShuffledChoicesList = ({
  currentQuestion,
  currentQuestionNumber,
  handleSelect,
}) => {
  const shuffledChoices = React.useState(() => {
    const choices = currentQuestion?.question?.choices ?? [];
    const choicesHtml = currentQuestion?.question?.choicesHtml ?? [];

    return shuffleArray(
      choices.map((choice, originalIndex) => ({
        choice,
        choiceHtml: choicesHtml[originalIndex] || "",
        originalIndex,
      }))
    );
  })[0];

  return shuffledChoices.map(({ choice, choiceHtml, originalIndex }, displayIndex) => {
    const isSelected = currentQuestion.selectedIndex === originalIndex;
    const isCorrectAnswer = currentQuestion.question.correctAnswerIndex === originalIndex;
    const hasAnswered = currentQuestion.hasAnswered;

    let border = "border-[#072b06]/10";
    let icon = null;
    let bg = "bg-white";

    if (hasAnswered) {
      if (isCorrectAnswer) {
        border = "border-[#072b06] border-b-4";
        bg = "bg-[#072b06]/5";
        icon = <CheckCircle className="text-[#072b06] w-5 h-5" aria-hidden="true" />;
      } else if (isSelected) {
        border = "border-[#811312] border-b-4";
        bg = "bg-[#811312]/5";
        icon = <XCircle className="text-[#811312] w-5 h-5" aria-hidden="true" />;
      }
    }

    return (
      <button
        key={`${currentQuestionNumber}-${originalIndex}`}
        type="button"
        onClick={() => handleSelect(originalIndex)}
        disabled={hasAnswered}
        aria-label={`Answer ${String.fromCharCode(65 + displayIndex)}: ${getPlainText(choiceHtml, choice)}`}
        aria-pressed={isSelected}
        className={`p-5 rounded-2xl border-2 flex justify-between items-center text-left gap-3 font-body transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/25 ${border} ${bg}`}
      >
        <span className="font-body font-normal text-sm leading-relaxed flex-1 text-left whitespace-pre-wrap text-[#072b06]">
          <RichText html={choiceHtml} fallbackText={choice} />
        </span>
        {icon}
      </button>
    );
  });
};

export default QuestionChoicesScreen;
