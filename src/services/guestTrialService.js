const DEFAULT_GUEST_TRIES = 3;
const LEGACY_TRIES_PREFIX = 'tries_';
const ACTIVE_TRIAL_PREFIX = 'guest_trial_active_';
const TRIES_PREFIX = 'guest_trial_tries_';

const normalizePart = (value) => encodeURIComponent(String(value ?? '').trim());

const getSubjectTopicKey = (subjectId, topicId) => {
  return `${normalizePart(subjectId)}_${normalizePart(topicId)}`;
};

export const getGuestTrialCountKey = (subjectId, topicId) => {
  return `${TRIES_PREFIX}${getSubjectTopicKey(subjectId, topicId)}`;
};

export const getGuestTrialActiveKey = (subjectId, topicId) => {
  return `${ACTIVE_TRIAL_PREFIX}${getSubjectTopicKey(subjectId, topicId)}`;
};

export const getGuestTrialCount = (subjectId, topicId, fallback = DEFAULT_GUEST_TRIES) => {
  const newKey = getGuestTrialCountKey(subjectId, topicId);
  const legacyKey = `${LEGACY_TRIES_PREFIX}${normalizePart(topicId)}`;
  const storedValue = localStorage.getItem(newKey) ?? localStorage.getItem(legacyKey);
  const parsed = parseInt(storedValue ?? `${fallback}`, 10);

  return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
};

export const hasGuestTrialStarted = (subjectId, topicId) => {
  return sessionStorage.getItem(getGuestTrialActiveKey(subjectId, topicId)) === 'true';
};

export const consumeGuestTrial = (subjectId, topicId) => {
  const current = getGuestTrialCount(subjectId, topicId);
  const next = Math.max(0, current - 1);
  const newKey = getGuestTrialCountKey(subjectId, topicId);
  const legacyKey = `${LEGACY_TRIES_PREFIX}${normalizePart(topicId)}`;

  localStorage.setItem(newKey, String(next));
  localStorage.removeItem(legacyKey);
  sessionStorage.setItem(getGuestTrialActiveKey(subjectId, topicId), 'true');

  return next;
};

export const clearGuestTrialMarker = (subjectId, topicId) => {
  sessionStorage.removeItem(getGuestTrialActiveKey(subjectId, topicId));
};
