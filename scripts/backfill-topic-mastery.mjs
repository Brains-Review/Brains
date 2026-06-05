import { initializeApp, applicationDefault, cert, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { buildAppNamespacePath } from '../appNamespace.js';

const USERS_COLLECTION = buildAppNamespacePath('users');
const HISTORY_COLLECTION = 'performance_history';
const TOPIC_MASTERY_COLLECTION = 'topic_mastery';
const PAGE_SIZE = 500;

const normalizeStoredLabel = (value) => {
  const text = String(value || '').trim();
  return text || '';
};

const getDifficultyRank = (difficultyLevel = '') => {
  const text = String(difficultyLevel || '').toLowerCase();

  if (text.includes('advance')) return 2;
  if (text.includes('advanced')) return 2;
  if (text.includes('beginner')) return 1;
  if (text.includes('easy')) return 1;

  return 1;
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

const loadAllHistoryForUser = async (db, uid) => {
  const history = [];
  let lastDoc = null;

  while (true) {
    let queryRef = db
      .collection(USERS_COLLECTION)
      .doc(uid)
      .collection(HISTORY_COLLECTION)
      .orderBy('timestamp', 'desc')
      .limit(PAGE_SIZE);

    if (lastDoc) {
      queryRef = queryRef.startAfter(lastDoc);
    }

    const snapshot = await queryRef.get();
    if (snapshot.empty) break;

    for (const docSnap of snapshot.docs) {
      history.push({
        id: docSnap.id,
        ...docSnap.data(),
      });
    }

    lastDoc = snapshot.docs[snapshot.docs.length - 1];
    if (snapshot.size < PAGE_SIZE) break;
  }

  return history;
};

const buildTopicMasteryDocs = (historyEntries) => {
  const grouped = historyEntries.reduce((acc, entry) => {
    const topicId = entry.topicId || 'unknown';
    if (!acc[topicId]) {
      acc[topicId] = [];
    }
    acc[topicId].push(entry);
    return acc;
  }, {});

  return Object.entries(grouped).map(([topicId, entries]) => {
    const latestAttempt = entries[0] || {};
    const bestScore = entries.reduce(
      (max, entry) => Math.max(max, Number(entry.scorePercent || 0)),
      0
    );
    const bestDifficultyRank = entries.reduce(
      (max, entry) => Math.max(max, getDifficultyRank(entry.difficultyLevel)),
      0
    );
    const bestRank = Math.max(bestDifficultyRank, 1);

    return {
      topicId,
      subjectId: latestAttempt.subjectId || 'unknown',
      subjectTitle: normalizeStoredLabel(latestAttempt.subjectTitle) || 'Unknown Subject',
      topicTitle: normalizeStoredLabel(latestAttempt.topicTitle) || topicId,
      bestScore,
      bestDifficultyLevel: bestRank >= 2 ? 'ADVANCE' : 'BEGINNER',
      bestDifficultyRank: bestRank,
      maxPoints: 2,
      earnedPoints: bestRank >= 2 ? 2 : 1,
      attempts: entries.length,
      lastScore: Number(latestAttempt.scorePercent || 0),
      lastDifficultyLevel: normalizeStoredLabel(latestAttempt.difficultyLevel) || 'BEGINNER',
      lastAttemptAt: latestAttempt.timestamp || null,
      sourceHistoryCount: entries.length,
      backfilledFromFullHistory: true,
      backfilledAt: FieldValue.serverTimestamp(),
    };
  });
};

const writeTopicMasteryDocs = async (db, uid, docs) => {
  if (docs.length === 0) {
    return 0;
  }

  let written = 0;
  let batch = db.batch();
  let batchWrites = 0;

  const commitBatch = async () => {
    if (batchWrites === 0) {
      return;
    }

    await batch.commit();
    written += batchWrites;
    batch = db.batch();
    batchWrites = 0;
  };

  for (const data of docs) {
    const ref = db
      .collection(USERS_COLLECTION)
      .doc(uid)
      .collection(TOPIC_MASTERY_COLLECTION)
      .doc(data.topicId);

    batch.set(ref, data, { merge: true });
    batchWrites += 1;

    if (batchWrites >= 450) {
      await commitBatch();
    }
  }

  await commitBatch();
  return written;
};

const main = async () => {
  createAdminApp();
  const db = getFirestore();
  const targetUid = process.env.UID || process.env.USER_ID || '';

  const usersSnap = targetUid
    ? await db.collection(USERS_COLLECTION).doc(targetUid).get().then((docSnap) => ({
        empty: !docSnap.exists,
        docs: docSnap.exists ? [docSnap] : [],
      }))
    : await db.collection(USERS_COLLECTION).get();

  if (usersSnap.empty) {
    console.log('No user documents found. Nothing to backfill.');
    return;
  }

  console.log(`Found ${usersSnap.docs.length} user document(s). Backfilling topic mastery...`);

  let usersProcessed = 0;
  let usersSkipped = 0;
  let totalTopicDocs = 0;

  for (const userDoc of usersSnap.docs) {
    const uid = userDoc.id;
    const historyEntries = await loadAllHistoryForUser(db, uid);

    if (historyEntries.length === 0) {
      usersSkipped += 1;
      console.log(`- ${uid}: no performance history found, skipped`);
      continue;
    }

    const topicMasteryDocs = buildTopicMasteryDocs(historyEntries);
    const written = await writeTopicMasteryDocs(db, uid, topicMasteryDocs);

    usersProcessed += 1;
    totalTopicDocs += written;
    console.log(
      `- ${uid}: history=${historyEntries.length}, topics=${written}`
    );
  }

  console.log(
    `Backfill complete. Users processed ${usersProcessed}, skipped ${usersSkipped}, topic docs written ${totalTopicDocs}.`
  );
};

main().catch((error) => {
  console.error('Topic mastery backfill failed:', error);
  console.error(
    'Provide credentials with GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON before running npm run backfill:topic-mastery.'
  );
  process.exitCode = 1;
});
