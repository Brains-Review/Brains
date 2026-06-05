import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getDoc, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { ChevronDown, History, RefreshCcw, Award, Target, BookOpen } from 'lucide-react';
import { backfillTopicMasteryFromRecentHistory } from '../services/quizService';
import { formatDifficultyLabel } from '../utils/difficultyDisplay';
import {
  appUserPerformanceHistoryCollection,
  appUserStatsDoc,
  appUserTopicMasteryCollection,
} from '../services/firestorePaths';

// --- CONFIGURATION & UTILS ---
const TITLE_REGEX = /\s*\([^)]*\)\s*/g;
const COLORS = {
  primary: '#072b06',
  advanced: '#811312',
  beginner: '#072b06',
  background: '#FAF9F6',
  gold: '#ca9833',
};

const getRankDetails = (averageScore) => {
  if (averageScore >= 80) return { name: 'Gold', color: 'text-[#ca9833]', bg: 'bg-[#ca9833]/10' };
  if (averageScore >= 60) return { name: 'Silver', color: 'text-[#072b06]/70', bg: 'bg-[#FAF9F6]' };
  if (averageScore >= 40) return { name: 'Bronze', color: 'text-[#811312]', bg: 'bg-[#811312]/10' };
  return { name: 'Novice', color: 'text-[#072b06]/55', bg: 'bg-[#FAF9F6]' };
};

// --- SUB-COMPONENTS ---

const StatCard = React.memo(({ label, value, icon: Icon }) => (
  <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-300 flex flex-col items-center justify-center transition-transform hover:scale-[1.02]">
    {Icon && <Icon className="text-[#072b06]/55 mb-2" size={18} aria-hidden="true" />}
    <p className="text-[#072b06]/70 font-body font-bold text-[10px] uppercase tracking-widest mb-1">{label}</p>
    <h3 className="text-[#072b06] font-mono font-black text-2xl tracking-tight">{value}</h3>
  </div>
));

const TopicProgress = React.memo(({ topic }) => (
  <div className="bg-white border border-gray-300 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
    <div className="flex justify-between items-start mb-4">
      <div className="flex flex-col gap-2">
        <span
          className="text-[10px] text-white px-3 py-1 rounded-full font-body font-black uppercase tracking-tighter w-fit"
          style={{ backgroundColor: topic.tagColor }}
        >
          {topic.difficulty}
        </span>
        <h4 className="font-heading font-bold text-[#072b06] leading-tight">{topic.topicTitle}</h4>
      </div>
      <div className="text-right">
        <span className="block text-[10px] text-[#072b06]/55 font-body font-bold uppercase">Best Score</span>
        <span className="font-mono font-black text-xl text-[#072b06]">{topic.bestScore}%</span>
      </div>
    </div>

    <div className="space-y-1">
      <div className="h-2.5 bg-[#FAF9F6] rounded-full overflow-hidden border border-gray-300">
        <div
          className="h-full rounded-full transition-all duration-1000 ease-out"
          style={{
            width: `${topic.difficultyProgress * 100}%`,
            backgroundColor: topic.tagColor,
          }}
        />
      </div>
    </div>

    {topic.recentQuizzes?.length > 0 && (
      <div className="mt-5 pt-4 border-t border-dashed border-gray-300">
        <p className="text-[10px] text-[#072b06]/55 font-body font-black uppercase mb-3 tracking-widest">Recent Activity</p>
        <div className="space-y-2">
          {topic.recentQuizzes.map((quiz, i) => (
            <div key={i} className="flex justify-between items-center text-xs">
              <span className="text-[#072b06]/70 font-body font-medium">{quiz.difficulty}</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-1 bg-[#FAF9F6] rounded-full overflow-hidden">
                  <div className="h-full bg-gray-300" style={{ width: `${quiz.scorePercent}%` }} />
                </div>
                <span className="font-mono font-bold text-[#072b06]/85 w-8 text-right">{quiz.scorePercent}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
));

// --- MAIN COMPONENT ---

const PerformanceHistoryScreen = () => {
  const { user, isGuest } = useAuth();
  const uid = user?.uid;
  const navigate = useNavigate();

  const [rawHistory, setRawHistory] = useState([]);
  const [summaryStats, setSummaryStats] = useState(null);
  const [topicMastery, setTopicMastery] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedSubjects, setExpandedSubjects] = useState({});
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (isGuest || !uid) {
      setRawHistory([]);
      setSummaryStats(null);
      setTopicMastery([]);
      setIsLoading(false);
      return;
    }

    const loadHistory = async () => {
      try {
        const summaryRef = appUserStatsDoc(uid);
        const masteryCol = appUserTopicMasteryCollection(uid);
        const historyCol = appUserPerformanceHistoryCollection(uid);
        const q = query(
          historyCol,
          orderBy('timestamp', 'desc'),
          limit(30)
        );
        const [summarySnap, masterySnap, snapshot] = await Promise.all([
          getDoc(summaryRef),
          getDocs(masteryCol),
          getDocs(q),
        ]);

        setSummaryStats(summarySnap.exists() ? summarySnap.data() : null);
        const recentHistory = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        const masteryDocs = masterySnap.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        if (masterySnap.empty && recentHistory.length > 0) {
          const backfilledDocs = await backfillTopicMasteryFromRecentHistory(
            recentHistory,
            uid
          );

          setTopicMastery(backfilledDocs.length > 0 ? backfilledDocs : masteryDocs);
        } else {
          setTopicMastery(masteryDocs);
        }

        setRawHistory(recentHistory);
      } catch (err) {
        console.error('History load failed:', err);
        setError('Connection error. Please check your network.');
      } finally {
        setIsLoading(false);
      }
    };

    loadHistory();
  }, [uid, isGuest, refreshKey]);

  const handleRetry = useCallback(() => {
    setError(null);
    setIsLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  // 2. Optimized Data Processing with DATA NORMALIZER
  const processedData = useMemo(() => {
    const historyByTopic = rawHistory.reduce((acc, item) => {
      const topicId = item.topicId || 'unknown';
      if (!acc[topicId]) acc[topicId] = [];
      acc[topicId].push(item);
      return acc;
    }, {});

    const buildLegacySubjects = () => {
      if (rawHistory.length === 0) return [];

        const subjectGroups = rawHistory.reduce((acc, item) => {
        const sId = item.subjectId || 'unknown';
        if (!acc[sId]) {
          acc[sId] = {
            title: (item.subjectTitle || sId).replace(TITLE_REGEX, '').trim(),
            topics: {},
            totalTopics: 0
          };
        }

        const tId = item.topicId || 'unknown';
        if (!acc[sId].topics[tId]) {
          acc[sId].topics[tId] = {
            title: (item.topicTitle || tId).replace(TITLE_REGEX, '').trim().toUpperCase(),
            attempts: [],
            maxLevel: 'BEGINNER'
          };
          acc[sId].totalTopics += 1;
        }

        acc[sId].topics[tId].attempts.push(item);

        const levelDisplayName = formatDifficultyLabel(item.difficultyLevel || 'BEGINNER');
        if (levelDisplayName.toUpperCase().includes('ADVAN')) {
          acc[sId].topics[tId].maxLevel = 'ADVANCE';
        }

        return acc;
      }, {});

      return Object.entries(subjectGroups).map(([id, data]) => ({
        id,
        title: data.title,
        totalTopics: data.totalTopics,
        earnedPoints: Object.values(data.topics).reduce((sum, t) => sum + (t.maxLevel === 'ADVANCE' ? 2 : 1), 0),
          topics: Object.entries(data.topics).map(([tId, tData]) => ({
            topicId: tId,
            topicTitle: tData.title,
            difficulty: formatDifficultyLabel(tData.maxLevel),
            bestScore: Math.max(...tData.attempts.map(a => a.scorePercent || 0), 0),
            difficultyProgress: tData.maxLevel === 'ADVANCE' ? 1 : 0.5,
            tagColor: tData.maxLevel === 'ADVANCE' ? COLORS.advanced : COLORS.beginner,
            recentQuizzes: tData.attempts.slice(0, 3).map(att => ({
              ...att,
              difficulty: formatDifficultyLabel(att.difficultyLevel || 'BEGINNER')
            }))
          }))
        }));
    };

    const buildFromTopicMastery = () => {
      if (topicMastery.length === 0) return [];

      const subjectGroups = topicMastery.reduce((acc, item) => {
        const sId = item.subjectId || 'unknown';
        if (!acc[sId]) {
          acc[sId] = {
            title: (item.subjectTitle || sId).replace(TITLE_REGEX, '').trim(),
            topics: [],
          };
        }

        acc[sId].topics.push(item);
        return acc;
      }, {});

      return Object.entries(subjectGroups).map(([id, data]) => {
        const topics = data.topics.map((topic) => {
          const topicId = topic.topicId || 'unknown';
          const bestRank = Number(topic.bestDifficultyRank || 0);
          const earnedPoints = Number(topic.earnedPoints || (bestRank >= 2 ? 2 : 1));
          const maxPoints = Number(topic.maxPoints || 2);
            const recentQuizzes = (historyByTopic[topicId] || [])
              .filter((history) => (history.topicId || 'unknown') === topicId)
              .slice(0, 3)
              .map((att) => ({
                ...att,
                difficulty: formatDifficultyLabel(att.difficultyLevel || 'BEGINNER')
              }));

          return {
            topicId,
            topicTitle: (topic.topicTitle || topicId || 'UNKNOWN').replace(TITLE_REGEX, '').trim().toUpperCase(),
            difficulty: formatDifficultyLabel(topic.bestDifficultyLevel || 'BEGINNER'),
            bestScore: Number(topic.bestScore || 0),
            difficultyProgress: bestRank >= 2 ? 1 : 0.5,
            tagColor: bestRank >= 2 ? COLORS.advanced : COLORS.beginner,
            earnedPoints,
            maxPoints,
            recentQuizzes,
          };
        });

        const earnedPoints = topics.reduce((sum, t) => sum + Number(t.earnedPoints || 0), 0);
        const possiblePoints = topics.reduce((sum, t) => sum + Number(t.maxPoints || 2), 0);

        return {
          id,
          title: data.title,
          totalTopics: topics.length,
          earnedPoints,
          possiblePoints,
          topics,
          progress: possiblePoints > 0 ? earnedPoints / possiblePoints : 0,
        };
      });
    };

    const subjects = topicMastery.length > 0 ? buildFromTopicMastery() : buildLegacySubjects();
    if (subjects.length === 0 && rawHistory.length === 0 && !summaryStats) return null;

    const summaryAttempts = Number(summaryStats?.totalAttempts || 0);
    const summaryScoreSum = Number(summaryStats?.totalScoreSum || 0);
    const fallbackAvg = rawHistory.length
      ? Math.round(rawHistory.reduce((sum, h) => sum + (h.scorePercent || 0), 0) / rawHistory.length)
      : 0;
    const avg = summaryAttempts > 0
      ? Math.round(summaryScoreSum / summaryAttempts)
      : fallbackAvg;

    return {
      subjects,
      stats: {
        totalAttempts: summaryAttempts > 0 ? summaryAttempts : rawHistory.length,
        averageScore: avg,
        mastery: getRankDetails(avg),
        points: topicMastery.length > 0
          ? topicMastery.reduce((sum, topic) => sum + Number(topic.earnedPoints || 0), 0)
          : subjects.reduce((sum, s) => sum + s.earnedPoints, 0),
        possible: topicMastery.length > 0
          ? topicMastery.reduce((sum, topic) => sum + Number(topic.maxPoints || 2), 0)
          : subjects.reduce((sum, s) => sum + (s.totalTopics * 2), 0)
      }
    };
  }, [rawHistory, summaryStats, topicMastery]);

  useEffect(() => {
    if (processedData?.subjects?.length > 0 && Object.keys(expandedSubjects).length === 0) {
      setExpandedSubjects({ [processedData.subjects[0].id]: true });
    }
  }, [processedData, expandedSubjects]);

  const toggleExpand = useCallback((id) => {
    setExpandedSubjects(prev => ({ ...prev, [id]: !prev[id] }));
  }, []);

  if (isLoading) return (
    <div className="min-h-screen bg-[#FAF9F6] p-6 space-y-6 font-body" role="status" aria-live="polite">
      <div className="h-8 w-48 bg-[#FAF9F6] animate-pulse rounded-lg mx-auto" />
      <div className="grid grid-cols-2 gap-4">
        {[1, 2, 3, 4].map(i => <div key={i} className="h-24 bg-white rounded-2xl animate-pulse shadow-sm" />)}
      </div>
      <div className="h-64 bg-white rounded-2xl animate-pulse shadow-sm" />
    </div>
  );

  if (isGuest) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F6] p-10 text-center font-body">
      <div className="w-20 h-20 bg-[#FAF9F6] rounded-full flex items-center justify-center mb-6">
        <History size={40} className="text-[#072b06]/55" aria-hidden="true" />
      </div>
      <h2 className="text-[#072b06] font-heading font-black text-2xl mb-3 tracking-tight">PROGRESS TRACKING</h2>
      <p className="text-[#072b06]/70 font-body font-medium max-w-xs leading-relaxed">
        Join our community to unlock detailed performance analytics and mastery badges.
      </p>
      <button type="button" onClick={() => navigate('/login')} className="mt-8 px-10 py-4 bg-[#072b06] text-white font-body font-bold rounded-2xl shadow-lg hover:shadow-lg transition-all">
        Sign Up Now
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col font-body pb-10">
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-gray-300 px-4 pt-1 pb-3">
        <div className="max-w-4xl mx-auto flex items-center">
          <h1 className="flex-1 text-center font-heading font-black text-sm uppercase tracking-[0.2em] text-[#072b06]">
            Dashboard
          </h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full pt-2 px-4 pb-4 sm:pt-2 sm:px-6 sm:pb-6">
        {processedData ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
              <StatCard label="Total Quizzes" value={processedData.stats.totalAttempts} icon={History} />
              <StatCard label="Average Score" value={`${processedData.stats.averageScore}%`} icon={Target} />
              <StatCard label="Points" value={`${processedData.stats.points}/${processedData.stats.possible}`} icon={BookOpen} />
              <StatCard label="Mastery" value={processedData.stats.mastery.name} icon={Award} />
            </div>

            <div className="space-y-6">
              {processedData.subjects.map((subject) => (
                <div key={subject.id} className="group bg-white rounded-[2rem] shadow-sm border border-gray-300 overflow-hidden transition-all hover:shadow-md">
                  <button
                    onClick={() => toggleExpand(subject.id)}
                    type="button"
                    aria-expanded={Boolean(expandedSubjects[subject.id])}
                    aria-controls={`subject-panel-${subject.id}`}
                    className="w-full p-6 flex justify-between items-center text-left font-body"
                  >
                    <div>
                      <p className="text-[10px] font-body font-black text-[#072b06]/55 uppercase tracking-widest mb-1">Subject Progress</p>
                      <h2 className="font-heading font-black text-xl text-[#072b06]">{subject.title}</h2>
                      <p className="text-xs font-body font-bold text-[#072b06] mt-1 bg-[#072b06]/5 px-2 py-0.5 rounded-md inline-block">
                        <span className="font-mono">{subject.earnedPoints}</span> / <span className="font-mono">{subject.totalTopics * 2}</span> Points Earned
                      </p>
                    </div>
                    <div className={`p-3 rounded-2xl transition-all ${expandedSubjects[subject.id] ? 'bg-[#072b06] text-white rotate-180' : 'bg-[#FAF9F6] text-[#072b06]/55'}`}>
                      <ChevronDown size={20} aria-hidden="true" />
                    </div>
                  </button>

                  {expandedSubjects[subject.id] && (
                    <div
                      id={`subject-panel-${subject.id}`}
                      aria-hidden={false}
                      className="px-6 pb-6 grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2 duration-300"
                    >
                      {subject.topics.map(topic => (
                        <TopicProgress key={topic.topicId} topic={topic} />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-[#FAF9F6] rounded-full flex items-center justify-center mx-auto mb-4">
              <Target size={30} className="text-gray-300" aria-hidden="true" />
            </div>
            <p className="text-[#072b06]/55 font-body font-bold uppercase tracking-widest text-xs">No activity found</p>
            <p className="mt-2 text-sm text-[#072b06]/70 font-body max-w-xs mx-auto leading-relaxed">
              Complete a quiz to start tracking your progress.
            </p>
            <button type="button" onClick={() => navigate('/')} className="mt-4 text-[#072b06] font-body font-black text-sm underline underline-offset-4">
              Start Your First Quiz
            </button>
          </div>
        )}
      </main>

      {error && (
        <div role="alert" aria-live="assertive" className="fixed bottom-6 left-6 right-6 bg-[#811312] text-white p-4 rounded-2xl shadow-2xl flex items-center justify-between animate-in fade-in slide-in-from-bottom-2 duration-300">
          <span className="font-body font-bold text-sm">{error}</span>
          <button type="button" onClick={handleRetry} className="bg-white/20 p-2 rounded-lg">
            <RefreshCcw size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

export default React.memo(PerformanceHistoryScreen);
