import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { buildAppNamespacePath } from '../../appNamespace.js';

const SUBJECTS_COLLECTION = buildAppNamespacePath('subjects');

const iconForSubjectTitle = (title) => {
  const lower = String(title || '').toLowerCase();

  if (
    lower.includes('math') ||
    lower.includes('numerical') ||
    lower.includes('quantitative') ||
    lower.includes('arithmetic') ||
    lower.includes('algebra')
  ) {
    return 'Calculator';
  }

  if (
    lower.includes('language') ||
    lower.includes('english') ||
    lower.includes('grammar') ||
    lower.includes('vocabulary')
  ) {
    return 'BookOpen';
  }

  if (lower.includes('logic') || lower.includes('reasoning') || lower.includes('analytical')) {
    return 'Puzzle';
  }

  if (
    lower.includes('general') ||
    lower.includes('information') ||
    lower.includes('current') ||
    lower.includes('affairs')
  ) {
    return 'Globe';
  }

  if (
    lower.includes('science') ||
    lower.includes('biology') ||
    lower.includes('chemistry') ||
    lower.includes('physics')
  ) {
    return 'FlaskConical';
  }

  if (lower.includes('dictionary') || lower.includes('word') || lower.includes('idioms')) {
    return 'BookA';
  }

  return 'Book';
};

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();

const recomputeSubjectMetadata = async (subjectId) => {
  const subjectRef = db.collection(SUBJECTS_COLLECTION).doc(subjectId);
  const subjectSnap = await subjectRef.get();

  if (!subjectSnap.exists) {
    logger.info('Skipping metadata recompute because subject doc does not exist', { subjectId });
    return;
  }

  const subjectData = subjectSnap.data() || {};
  const title = subjectData.title || subjectId;
  const iconKey = subjectData.iconKey || subjectData.iconName || subjectData.icon || iconForSubjectTitle(title);

  const topicsSnap = await subjectRef.collection('topics').get();
  let readyTopicsCount = 0;

  for (const topicDoc of topicsSnap.docs) {
    const diffSnap = await subjectRef.collection('topics').doc(topicDoc.id).collection('difficulties').get();
    let topicHasQuestions = false;

    for (const diffDoc of diffSnap.docs) {
      const questionsSnap = await subjectRef
        .collection('topics')
        .doc(topicDoc.id)
        .collection('difficulties')
        .doc(diffDoc.id)
        .collection('questions')
        .get();

      if (!questionsSnap.empty) {
        topicHasQuestions = true;
        break;
      }
    }

    if (topicHasQuestions) {
      readyTopicsCount += 1;
    }
  }

  await subjectRef.set(
    {
      topicsCount: topicsSnap.size,
      readyTopicsCount,
      hasQuestions: readyTopicsCount > 0,
      iconKey,
      metadataSyncedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
};

export const syncSubjectMetadataOnQuestionWrite = onDocumentWritten(
  buildAppNamespacePath('subjects/{subjectId}/topics/{topicId}/difficulties/{difficultyId}/questions/{questionId}'),
  async (event) => {
    const subjectId = event.params.subjectId;

    try {
      await recomputeSubjectMetadata(subjectId);
      logger.info('Subject metadata synced after question write', { subjectId });
    } catch (error) {
      logger.error('Failed to sync subject metadata after question write', {
        subjectId,
        error: error?.message || String(error),
      });
    }
  }
);

export { recomputeSubjectMetadata };
