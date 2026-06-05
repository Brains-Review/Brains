// src/models/quizModels.js

/**
 * Mirrors Kotlin data class:
 *
 * data class Question(
 *   val id: String = "",
 *   val questionText: String = "",
 *   val choices: List<String> = emptyList(),
 *   val correctAnswerIndex: Int = -1,
 *   val explanation: String? = null
 * )
 */

/**
 * Firestore → App Model mapper
 * Equivalent to Kotlin constructor with @PropertyName mappings.
 */
export const createQuestion = (docData = {}, id = "") => ({
  id: id || "",

  // @PropertyName("text")
  questionText: docData.text ?? "",

  // @PropertyName("textHtml")
  questionTextHtml:
    typeof docData.textHtml === "string" ? docData.textHtml : "",

  // @PropertyName("options")
  choices: Array.isArray(docData.options) ? docData.options : [],

  // @PropertyName("optionsHtml")
  choicesHtml: Array.isArray(docData.optionsHtml) ? docData.optionsHtml : [],

  // @PropertyName("answer")
  correctAnswerIndex:
    typeof docData.answer === "number" ? docData.answer : -1,

  // @PropertyName("explanation")
  // Kotlin allows null → keep null (do NOT force default string)
  explanation:
    typeof docData.explanation === "string"
      ? docData.explanation
      : typeof docData.Explanation === "string"
      ? docData.Explanation
      : null,

  // @PropertyName("explanationHtml")
  explanationHtml:
    typeof docData.explanationHtml === "string" ? docData.explanationHtml : "",
});


/**
 * Equivalent to Kotlin:
 *
 * @Exclude
 * fun isValid(): Boolean =
 *   questionText.isNotBlank() &&
 *   choices.size >= 2 &&
 *   choices.all { it.isNotBlank() } &&
 *   correctAnswerIndex in choices.indices
 */
export const isQuestionValid = (question) => {
  if (!question) return false;

  const { questionText, choices, correctAnswerIndex } = question;

  return (
    typeof questionText === "string" &&
    questionText.trim().length > 0 &&

    Array.isArray(choices) &&
    choices.length >= 2 &&
    choices.every(
      (choice) => typeof choice === "string" && choice.trim().length > 0
    ) &&

    typeof correctAnswerIndex === "number" &&
    correctAnswerIndex >= 0 &&
    correctAnswerIndex < choices.length
  );
};


/**
 * Equivalent to Kotlin:
 *
 * @Exclude
 * fun toMap(): Map<String, Any?> =
 *   mapOf(
 *     "text" to questionText,
 *     "options" to choices,
 *     "answer" to correctAnswerIndex,
 *     "explanation" to explanation
 *   )
 *
 * Used for manual Firestore updates.
 */
export const questionToMap = (question) => ({
  text: question.questionText,
  textHtml: question.questionTextHtml ?? "",
  options: question.choices,
  optionsHtml: question.choicesHtml ?? [],
  answer: question.correctAnswerIndex,
  explanation: question.explanation ?? null,
  explanationHtml: question.explanationHtml ?? "",
});


/**
 * UI State Model (Equivalent to ActiveQuestion in Android)
 *
 * This mirrors your Kotlin ActiveQuestion structure:
 * - selectedIndex: Int?
 * - computed helpers
 */
export const createActiveQuestion = (
  question,
  selectedIndex = null,
  showExplanation = false
) => {
  const hasAnswered = selectedIndex !== null;
  const isCorrect =
    hasAnswered && selectedIndex === question.correctAnswerIndex;

  return {
    question,
    selectedIndex,
    showExplanation,

    // Computed flags
    hasAnswered,
    isCorrect,

    // Used by UI
    shouldShowExplanation: hasAnswered && showExplanation,
    feedbackExplanation: question.explanation,
    feedbackExplanationHtml: question.explanationHtml ?? "",

    resultStatus: !hasAnswered
      ? "UNANSWERED"
      : isCorrect
      ? "CORRECT"
      : "INCORRECT",
  };
};
