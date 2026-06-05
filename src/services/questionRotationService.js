const MAX_RECENT_IDS = 100;
const STORAGE_PREFIX = "brains_question_rotation:";

const getLocalStorage = () => {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }

    return window.localStorage;
  } catch {
    return null;
  }
};

const createDefaultState = () => ({
  recentQuestionIds: [],
  lastCursorId: null,
  updatedAt: Date.now(),
});

const normalizeState = (state) => {
  if (!state || typeof state !== "object") {
    return null;
  }

  const recentQuestionIds = Array.isArray(state.recentQuestionIds)
    ? state.recentQuestionIds
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    : null;

  if (!recentQuestionIds) {
    return null;
  }

  return {
    recentQuestionIds,
    lastCursorId:
      state.lastCursorId === null || state.lastCursorId === undefined
        ? null
        : String(state.lastCursorId),
    updatedAt:
      Number.isFinite(Number(state.updatedAt)) && Number(state.updatedAt) > 0
        ? Number(state.updatedAt)
        : Date.now(),
  };
};

const dedupeRecentIds = (ids) => {
  const normalized = ids
    .map((id) => String(id || "").trim())
    .filter(Boolean);

  const seen = new Set();
  const dedupedReversed = [];

  for (let i = normalized.length - 1; i >= 0; i -= 1) {
    const id = normalized[i];
    if (seen.has(id)) continue;
    seen.add(id);
    dedupedReversed.push(id);
  }

  return dedupedReversed.reverse().slice(-MAX_RECENT_IDS);
};

export const getRotationKey = (subjectId, topicId, difficultyId) =>
  `${STORAGE_PREFIX}${encodeURIComponent(String(subjectId ?? ""))}:${encodeURIComponent(String(topicId ?? ""))}:${encodeURIComponent(String(difficultyId ?? ""))}`;

export const getRotationState = (subjectId, topicId, difficultyId) => {
  const storage = getLocalStorage();
  const fallbackState = createDefaultState();

  if (!storage) {
    return fallbackState;
  }

  try {
    const raw = storage.getItem(getRotationKey(subjectId, topicId, difficultyId));
    if (!raw) {
      return fallbackState;
    }

    const parsed = JSON.parse(raw);
    const normalized = normalizeState(parsed);
    return normalized || fallbackState;
  } catch {
    return fallbackState;
  }
};

export const saveRotationState = (subjectId, topicId, difficultyId, state) => {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }

  try {
    const normalized = normalizeState(state);
    if (!normalized) {
      return;
    }

    storage.setItem(
      getRotationKey(subjectId, topicId, difficultyId),
      JSON.stringify(normalized)
    );
  } catch {
    // Ignore storage failures so quiz loading still works.
  }
};

export const rememberShownQuestions = (
  subjectId,
  topicId,
  difficultyId,
  questionIds,
  lastCursorId
) => {
  const currentState = getRotationState(subjectId, topicId, difficultyId);
  const recentQuestionIds = dedupeRecentIds([
    ...(currentState.recentQuestionIds || []),
    ...(Array.isArray(questionIds) ? questionIds : []),
  ]);

  saveRotationState(subjectId, topicId, difficultyId, {
    recentQuestionIds,
    lastCursorId:
      lastCursorId === null || lastCursorId === undefined
        ? currentState.lastCursorId || null
        : String(lastCursorId),
    updatedAt: Date.now(),
  });
};

export const clearRotationState = (subjectId, topicId, difficultyId) => {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }

  try {
    storage.removeItem(getRotationKey(subjectId, topicId, difficultyId));
  } catch {
    // Ignore storage failures.
  }
};
