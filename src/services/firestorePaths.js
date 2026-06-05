import { collection, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { buildAppNamespaceSegments } from '../../appNamespace.js';

const buildPath = (...segments) => buildAppNamespaceSegments(...segments);

export const appCollection = (...segments) => collection(db, ...buildPath(...segments));
export const appDoc = (...segments) => doc(db, ...buildPath(...segments));

export const appSubjectsCollection = () => appCollection('subjects');
export const appSubjectDoc = (subjectId) => appDoc('subjects', subjectId);
export const appTopicsCollection = (subjectId) => appCollection('subjects', subjectId, 'topics');
export const appTopicDoc = (subjectId, topicId) => appDoc('subjects', subjectId, 'topics', topicId);
export const appDifficultiesCollection = (subjectId, topicId) =>
  appCollection('subjects', subjectId, 'topics', topicId, 'difficulties');
export const appDifficultyDoc = (subjectId, topicId, difficultyId) =>
  appDoc('subjects', subjectId, 'topics', topicId, 'difficulties', difficultyId);
export const appQuestionsCollection = (subjectId, topicId, difficultyId) =>
  appCollection('subjects', subjectId, 'topics', topicId, 'difficulties', difficultyId, 'questions');

export const appUsersCollection = () => appCollection('users');
export const appUserDoc = (uid) => appDoc('users', uid);
export const appUserProgressDoc = (uid, topicId) => appDoc('users', uid, 'progress', topicId);
export const appUserStatsDoc = (uid) => appDoc('users', uid, 'stats', 'summary');
export const appUserTopicMasteryCollection = (uid) => appCollection('users', uid, 'topic_mastery');
export const appUserTopicMasteryDoc = (uid, topicId) => appDoc('users', uid, 'topic_mastery', topicId);
export const appUserPerformanceHistoryCollection = (uid) => appCollection('users', uid, 'performance_history');
export const appUserSecuritySessionDoc = (uid) => appDoc('users', uid, 'security', 'session');
