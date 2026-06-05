// src/hooks/useQuiz.js

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  getRandomQuestionsForDifficulty,
  submitQuizResults
} from '../services/quizService';
import { syncUserProfile } from '../services/userService';
import { getAuth } from 'firebase/auth';
import { createActiveQuestion } from '../models/quizModels';
import { getDoc } from 'firebase/firestore';
import { clearGuestTrialMarker } from '../services/guestTrialService';
import { appSubjectDoc, appTopicDoc } from '../services/firestorePaths';

const normalizeText = (value = '') => {
  const raw = String(value || '');

  try {
    return decodeURIComponent(raw)
      .toLowerCase()
      .replace(/[_-]+/g, ' ')
      .trim();
  } catch {
    return raw.toLowerCase().replace(/[_-]+/g, ' ').trim();
  }
};

const hasMeaningfulTitle = (value) => {
  const text = String(value || '').trim();
  return Boolean(text) && !/^loading(\.\.\.)?$/i.test(text);
};

export const useQuiz = (
  subjectId,
  topicId,
  difficulty,
  quizSize = 10,
  isGuest = false,
  options = {}
) => {
  const {
    questionDurationSeconds: routeQuestionDurationSecondsRaw,
    topicTitle: routeTopicTitleRaw,
    subjectTitle: routeSubjectTitleRaw,
    difficultyTitle: routeDifficultyTitleRaw
  } = options || {};
  const normalizedQuestionDurationSeconds = Number(
    routeQuestionDurationSecondsRaw
  );
  const hasQuestionDurationSeconds =
    Number.isFinite(normalizedQuestionDurationSeconds) &&
    normalizedQuestionDurationSeconds > 0;
  const routeTopicTitle = hasMeaningfulTitle(routeTopicTitleRaw)
    ? routeTopicTitleRaw
    : null;
  const routeSubjectTitle = hasMeaningfulTitle(routeSubjectTitleRaw)
    ? routeSubjectTitleRaw
    : null;
  const routeDifficultyTitle = hasMeaningfulTitle(routeDifficultyTitleRaw)
    ? routeDifficultyTitleRaw
    : null;

  /* ================= SMART QUESTION TIMER ================= */

  const DEFAULT_QUESTION_DURATION = 60;
  const initialQuestionDuration = hasQuestionDurationSeconds
    ? normalizedQuestionDurationSeconds
    : DEFAULT_QUESTION_DURATION;

  const normalizedSubjectId = normalizeText(subjectId);
  const normalizedTopicId = normalizeText(topicId);

  const questionDurationRef = useRef(initialQuestionDuration);

  /* ================= STATE ================= */

  const [uiState, setUiState] = useState({
    isLoading: true,
    isSavingResults: false,
    currentQuestion: null,
    currentQuestionNumber: 1,
    totalQuestions: quizSize,
    correctCount: 0,
    totalTimeSeconds: 0,
    remainingSeconds: initialQuestionDuration,
    totalQuestionSeconds: initialQuestionDuration,
    isQuizCompleted: false,
    error: null
  });

  const [quizPool, setQuizPool] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const globalTimerRef = useRef(null);
  const questionTimerRef = useRef(null);
  const quizStartTimeRef = useRef(0);
  const isQuizAbortedRef = useRef(false);

  /* ================= GLOBAL TIMER ================= */

  const stopGlobalTimer = useCallback(() => {
    if (globalTimerRef.current) {
      clearInterval(globalTimerRef.current);
      globalTimerRef.current = null;
    }
  }, []);

  const startGlobalTimer = useCallback(() => {
    stopGlobalTimer();
    quizStartTimeRef.current = Date.now();

    globalTimerRef.current = setInterval(() => {
      const elapsed = Math.floor(
        (Date.now() - quizStartTimeRef.current) / 1000
      );
      setUiState(prev => ({
        ...prev,
        totalTimeSeconds: elapsed
      }));
    }, 1000);
  }, [stopGlobalTimer]);

  /* ================= QUESTION TIMER ================= */

  const stopQuestionTimer = useCallback(() => {
    if (questionTimerRef.current) {
      clearInterval(questionTimerRef.current);
      questionTimerRef.current = null;
    }
  }, []);

  const submitAnswer = useCallback((selectedIndex) => {
    if (isQuizAbortedRef.current) return;

    setUiState(prev => {
      const current = prev.currentQuestion;
      if (!current || current.hasAnswered) return prev;

      stopQuestionTimer();

      const isCorrect =
        selectedIndex === current.question.correctAnswerIndex;

      return {
        ...prev,
        correctCount: isCorrect
          ? prev.correctCount + 1
          : prev.correctCount,
        currentQuestion: createActiveQuestion(
          current.question,
          selectedIndex,
          true
        )
      };
    });
  }, [stopQuestionTimer]);

  const startQuestionTimer = useCallback((duration) => {
    if (isQuizAbortedRef.current) return;

    stopQuestionTimer();

    setUiState(prev => ({
      ...prev,
      remainingSeconds: duration,
      totalQuestionSeconds: duration
    }));

    questionTimerRef.current = setInterval(() => {
      setUiState(prev => {
        if (prev.remainingSeconds <= 1) {
          stopQuestionTimer();
          submitAnswer(-1); // Auto-submit incorrect
          return { ...prev, remainingSeconds: 0 };
        }

        return {
          ...prev,
          remainingSeconds: prev.remainingSeconds - 1
        };
      });
    }, 1000);
  }, [stopQuestionTimer, submitAnswer]);

  const resolveQuestionDuration = useCallback(async () => {
    if (hasQuestionDurationSeconds) {
      return normalizedQuestionDurationSeconds;
    }

    // Avoid title reads during quiz load when route metadata is available.
    let normalizedSubjectTitle = normalizeText(routeSubjectTitle || subjectId);
    let normalizedTopicTitle = normalizeText(routeTopicTitle || topicId);

    const needsSubjectTitleLookup =
      !routeSubjectTitle &&
      !/reading comprehension/.test(normalizedSubjectId) &&
      !/quantitative reasoning/.test(normalizedSubjectId);

    const needsTopicTitleLookup =
      !routeTopicTitle &&
      !/number operations?/.test(normalizedTopicId) &&
      !/data interpretation/.test(normalizedTopicId) &&
      !/word problems?/.test(normalizedTopicId);

    if (needsSubjectTitleLookup || needsTopicTitleLookup) {
      try {
        const subjectSnapPromise = needsSubjectTitleLookup
          ? getDoc(appSubjectDoc(subjectId))
          : Promise.resolve(null);
        const topicSnapPromise = needsTopicTitleLookup
          ? getDoc(appTopicDoc(subjectId, topicId))
          : Promise.resolve(null);

        const [subjectSnap, topicSnap] = await Promise.all([
          subjectSnapPromise,
          topicSnapPromise
        ]);

        if (subjectSnap?.exists?.()) {
          const subjectTitle = subjectSnap.data()?.title || '';
          normalizedSubjectTitle = normalizeText(subjectTitle || subjectId);
        }

        if (topicSnap?.exists?.()) {
          const topicTitle = topicSnap.data()?.title || '';
          normalizedTopicTitle = normalizeText(topicTitle || topicId);
        }
      } catch {
        // Fallback to ID-based matching below if title lookup fails.
      }
    }

    const isReadingComprehension =
      /reading comprehension/.test(normalizedSubjectId) ||
      /reading comprehension/.test(normalizedSubjectTitle);

    if (isReadingComprehension) return 120;

    const isQuantBySubjectId = /quantitative reasoning/.test(normalizedSubjectId);
    const isQuantTopicByName =
      /number operations?/.test(normalizedTopicTitle) ||
      /data interpretation/.test(normalizedTopicTitle) ||
      /word problems?/.test(normalizedTopicTitle);

    const isQuantitativeReasoning = isQuantBySubjectId || isQuantTopicByName;
    if (!isQuantitativeReasoning) return DEFAULT_QUESTION_DURATION;

    if (/number operations?/.test(normalizedTopicTitle)) return 60;
    if (/data interpretation/.test(normalizedTopicTitle)) return 120;
    if (/word problems?/.test(normalizedTopicTitle)) return 120;

    return DEFAULT_QUESTION_DURATION;
  }, [
    hasQuestionDurationSeconds,
    normalizedQuestionDurationSeconds,
    routeSubjectTitle,
    routeTopicTitle,
    normalizedSubjectId,
    normalizedTopicId,
    subjectId,
    topicId
  ]);

  /* ================= LOAD QUIZ ================= */

  useEffect(() => {
    const loadQuiz = async () => {
      setUiState(prev => ({
        ...prev,
        isLoading: true,
        error: null
      }));

      try {
        const resolvedDuration = await resolveQuestionDuration();
        questionDurationRef.current = resolvedDuration;

        const questions = await getRandomQuestionsForDifficulty(
          subjectId,
          topicId,
          difficulty,
          quizSize
        );

        if (!questions?.length) {
          throw new Error('No questions found for this level.');
        }

        setQuizPool(questions);
        setCurrentIndex(0);

        startGlobalTimer();

        const firstQuestion = createActiveQuestion(questions[0]);

        setUiState(prev => ({
          ...prev,
          isLoading: false,
          totalQuestions: questions.length,
          currentQuestion: firstQuestion,
          currentQuestionNumber: 1
        }));

        startQuestionTimer(resolvedDuration);

      } catch (err) {
        setUiState(prev => ({
          ...prev,
          isLoading: false,
          error: err.message
        }));
      }
    };

    loadQuiz();

    return () => {
      stopGlobalTimer();
      stopQuestionTimer();
    };

  }, [
    subjectId,
    topicId,
    difficulty,
    quizSize,
    resolveQuestionDuration,
    startGlobalTimer,
    startQuestionTimer,
    stopGlobalTimer,
    stopQuestionTimer
  ]);

  /* ================= NEXT QUESTION ================= */

  const goToNextQuestion = () => {
    if (isQuizAbortedRef.current) return;

    setUiState(prev => {
      if (!prev.currentQuestion?.hasAnswered) return prev;
      return prev;
    });

    if (currentIndex >= quizPool.length - 1) {
      onQuizFinished();
      return;
    }

    const nextIndex = currentIndex + 1;
    setCurrentIndex(nextIndex);

    const nextQuestion = createActiveQuestion(
      quizPool[nextIndex]
    );

    setUiState(prev => ({
      ...prev,
      currentQuestion: nextQuestion,
      currentQuestionNumber: nextIndex + 1
    }));

    startQuestionTimer(questionDurationRef.current);
  };

  /* ================= FINISH QUIZ ================= */

  const onQuizFinished = async () => {
    if (uiState.isQuizCompleted || isQuizAbortedRef.current) return;

    stopGlobalTimer();
    stopQuestionTimer();

    setUiState(prev => ({
      ...prev,
      isSavingResults: true
    }));

    const percentage =
      quizPool.length > 0
        ? Math.floor(
            (uiState.correctCount * 100) / quizPool.length
          )
        : 0;

    const performance = {
      subjectId,
      topicId,
      difficultyId: difficulty,
      subjectTitle: routeSubjectTitle,
      topicTitle: routeTopicTitle,
      difficultyLevel: routeDifficultyTitle || difficulty,
      score: uiState.correctCount,
      totalQuestions: quizPool.length,
      scorePercent: percentage,
      timestamp: new Date()
    };

    try {
      await submitQuizResults(performance, isGuest, topicId);

      if (isQuizAbortedRef.current) {
        return;
      }

      // Sync user activity after quiz finish (updates lastActivity and updatedAt)
      const auth = getAuth();
      if (auth.currentUser) {
        await syncUserProfile(auth.currentUser);
      }

      if (isQuizAbortedRef.current) {
        return;
      }

      setUiState(prev => ({
        ...prev,
        isQuizCompleted: true,
        isSavingResults: false,
        currentQuestion: null
      }));

    } catch (err) {
      if (isQuizAbortedRef.current) {
        return;
      }

      setUiState(prev => ({
        ...prev,
        error: `Saved locally, but failed to sync: ${err.message}`,
        isSavingResults: false,
        isQuizCompleted: true
      }));
    } finally {
      if (isGuest) {
        clearGuestTrialMarker(subjectId, topicId);
      }
    }
  };

  /* ================= RESET ================= */

  const resetQuiz = () => {
    isQuizAbortedRef.current = false;
    stopGlobalTimer();
    stopQuestionTimer();

    setUiState({
      isLoading: true,
      isSavingResults: false,
      currentQuestion: null,
      currentQuestionNumber: 1,
      totalQuestions: quizSize,
      correctCount: 0,
      totalTimeSeconds: 0,
      remainingSeconds: questionDurationRef.current,
      totalQuestionSeconds: questionDurationRef.current,
      isQuizCompleted: false,
      error: null
    });
  };

  const abortQuiz = useCallback(() => {
    if (isQuizAbortedRef.current) return;

    isQuizAbortedRef.current = true;
    stopGlobalTimer();
    stopQuestionTimer();

    setUiState(prev => ({
      ...prev,
      isSavingResults: false,
      currentQuestion: null,
    }));
  }, [stopGlobalTimer, stopQuestionTimer]);

  return {
    uiState,
    selectAnswer: submitAnswer,
    handleNextQuestion: goToNextQuestion,
    finishQuiz: onQuizFinished,
    abortQuiz,
    resetQuiz
  };
};
