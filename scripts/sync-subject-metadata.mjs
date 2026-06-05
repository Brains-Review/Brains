import { initializeApp, applicationDefault, cert, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { buildAppNamespacePath } from '../appNamespace.js';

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

const createAdminApp = () => {
  if (getApps().length > 0) {
    return getApps()[0];
  }

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const projectId = process.env.FIREBASE_PROJECT_ID;

  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      const serviceAccount = {
        ...parsed,
        private_key: parsed.private_key?.replace(/\\n/g, '\n'),
      };

      return initializeApp({
        credential: cert(serviceAccount),
        projectId: projectId || serviceAccount.project_id,
      });
    } catch (error) {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_JSON is set but could not be parsed. Make sure it contains valid service account JSON.'
      );
    }
  }

  return initializeApp({
    credential: applicationDefault(),
    projectId,
  });
};

const countReadyTopicsForSubject = async (db, subjectId) => {
  const topicsSnap = await db.collection(SUBJECTS_COLLECTION).doc(subjectId).collection('topics').get();
  let readyTopicsCount = 0;

  for (const topicDoc of topicsSnap.docs) {
    const diffSnap = await db
      .collection(SUBJECTS_COLLECTION)
      .doc(subjectId)
      .collection('topics')
      .doc(topicDoc.id)
      .collection('difficulties')
      .get();

    let topicHasQuestions = false;

    for (const diffDoc of diffSnap.docs) {
      const questionsSnap = await db
        .collection(SUBJECTS_COLLECTION)
        .doc(subjectId)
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

  return {
    topicsCount: topicsSnap.size,
    readyTopicsCount,
    hasQuestions: readyTopicsCount > 0,
  };
};

const main = async () => {
  createAdminApp();
  const db = getFirestore();

  const subjectsSnap = await db.collection(SUBJECTS_COLLECTION).get();

  if (subjectsSnap.empty) {
    console.log('No subject documents found. Nothing to sync.');
    return;
  }

  console.log(`Found ${subjectsSnap.size} subject documents. Syncing metadata...`);

  let updated = 0;
  let skipped = 0;

  for (const subjectDoc of subjectsSnap.docs) {
    const data = subjectDoc.data() || {};
    const title = data.title || subjectDoc.id;
    const iconKey = data.iconKey || data.iconName || data.icon || iconForSubjectTitle(title);

    const computed = await countReadyTopicsForSubject(db, subjectDoc.id);

    const nextData = {
      ...computed,
      iconKey,
      metadataSyncedAt: FieldValue.serverTimestamp(),
    };

    const hasSameCounts =
      data.topicsCount === nextData.topicsCount &&
      data.readyTopicsCount === nextData.readyTopicsCount &&
      data.hasQuestions === nextData.hasQuestions &&
      data.iconKey === nextData.iconKey;

    if (hasSameCounts) {
      skipped += 1;
      console.log(`- ${subjectDoc.id}: already in sync`);
      continue;
    }

    await subjectDoc.ref.set(nextData, { merge: true });
    updated += 1;
    console.log(
      `- ${subjectDoc.id}: topics=${nextData.topicsCount}, readyTopics=${nextData.readyTopicsCount}, hasQuestions=${nextData.hasQuestions}`
    );
  }

  console.log(`Sync complete. Updated ${updated}, skipped ${skipped}.`);
};

main().catch((error) => {
  console.error('Subject metadata sync failed:', error);
  console.error(
    'Provide credentials with GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON before running npm run sync:subjects.'
  );
  process.exitCode = 1;
});
