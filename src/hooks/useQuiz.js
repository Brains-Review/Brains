// src/hooks/useQuiz.js

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  getRandomQuestionsForDifficulty,
  submitQuizResults
} from '../services/quizService';
import { createActiveQuestion } from '../models/quizModels';

export const useQuiz = (
  subjectId,
  topicId,
  difficulty,
  quizSize = 10,
  isGuest = false
) => {

  /* ================= SMART QUESTION TIMER ================= */

  const questionDuration =
    /numerical|math/i.test(subjectId) ||
    /numerical|math/i.test(topicId)
      ? 60
      : 30;

  /* ================= STATE ================= */

  const [uiState, setUiState] = useState({
    isLoading: true,
    isSavingResults: false,
    currentQuestion: null,
    currentQuestionNumber: 1,
    totalQuestions: quizSize,
    correctCount: 0,
    totalTimeSeconds: 0,
    remainingSeconds: questionDuration,
    totalQuestionSeconds: questionDuration,
    isQuizCompleted: false,
    error: null
  });

  const [quizPool, setQuizPool] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const globalTimerRef = useRef(null);
  const questionTimerRef = useRef(null);
  const quizStartTimeRef = useRef(0);

  /* ================= GLOBAL TIMER ================= */

  const startGlobalTimer = () => {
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
  };

  const stopGlobalTimer = () => {
    if (globalTimerRef.current) {
      clearInterval(globalTimerRef.current);
      globalTimerRef.current = null;
    }
  };

  /* ================= QUESTION TIMER ================= */

  const stopQuestionTimer = () => {
    if (questionTimerRef.current) {
      clearInterval(questionTimerRef.current);
      questionTimerRef.current = null;
    }
  };

  const startQuestionTimer = useCallback((duration) => {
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
  }, []);

  /* ================= LOAD QUIZ ================= */

  useEffect(() => {
    const loadQuiz = async () => {
      setUiState(prev => ({
        ...prev,
        isLoading: true,
        error: null
      }));

      try {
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

        startQuestionTimer(questionDuration);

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

  }, [subjectId, topicId, difficulty, quizSize]);

  /* ================= SUBMIT ANSWER ================= */

  const submitAnswer = (selectedIndex) => {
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
  };

  /* ================= NEXT QUESTION ================= */

  const goToNextQuestion = () => {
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

    startQuestionTimer(questionDuration);
  };

  /* ================= FINISH QUIZ ================= */

  const onQuizFinished = async () => {
    if (uiState.isQuizCompleted) return;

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
      score: uiState.correctCount,
      totalQuestions: quizPool.length,
      scorePercent: percentage,
      timestamp: new Date()
    };

    try {
      await submitQuizResults(performance, isGuest, topicId);

      setUiState(prev => ({
        ...prev,
        isQuizCompleted: true,
        isSavingResults: false,
        currentQuestion: null
      }));

    } catch (err) {
      setUiState(prev => ({
        ...prev,
        error: `Saved locally, but failed to sync: ${err.message}`,
        isSavingResults: false,
        isQuizCompleted: true
      }));
    }
  };

  /* ================= RESET ================= */

  const resetQuiz = () => {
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
      remainingSeconds: questionDuration,
      totalQuestionSeconds: questionDuration,
      isQuizCompleted: false,
      error: null
    });
  };

  return {
    uiState,
    selectAnswer: submitAnswer,
    handleNextQuestion: goToNextQuestion,
    finishQuiz: onQuizFinished,
    resetQuiz
  };
};
