import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { ChevronDown, History, RefreshCcw, Award, Target, BookOpen } from 'lucide-react';

// --- CONFIGURATION & UTILS ---
const TITLE_REGEX = /\s*\([^)]*\)\s*/g;
const COLORS = {
  primary: '#14532d',
  advanced: '#B22222',
  beginner: '#228B22',
  background: '#f9fafb',
};

const getRankDetails = (averageScore) => {
  if (averageScore >= 80) return { name: 'Gold', color: 'text-yellow-600', bg: 'bg-yellow-50' };
  if (averageScore >= 60) return { name: 'Silver', color: 'text-gray-500', bg: 'bg-gray-50' };
  if (averageScore >= 40) return { name: 'Bronze', color: 'text-orange-600', bg: 'bg-orange-50' };
  return { name: 'Novice', color: 'text-blue-600', bg: 'bg-blue-50' };
};

// --- SUB-COMPONENTS ---

const StatCard = React.memo(({ label, value, icon: Icon }) => (
  <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col items-center justify-center transition-transform hover:scale-[1.02]">
    {Icon && <Icon className="text-gray-400 mb-2" size={18} />}
    <p className="text-gray-500 font-bold text-[10px] uppercase tracking-widest mb-1">{label}</p>
    <h3 className="text-[#14532d] font-black text-2xl tracking-tight">{value}</h3>
  </div>
));

const TopicProgress = React.memo(({ topic }) => (
  <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
    <div className="flex justify-between items-start mb-4">
      <div className="flex flex-col gap-2">
        <span
          className="text-[10px] text-white px-3 py-1 rounded-full font-black uppercase tracking-tighter w-fit"
          style={{ backgroundColor: topic.tagColor }}
        >
          {topic.difficulty}
        </span>
        <h4 className="font-bold text-gray-800 leading-tight">{topic.topicTitle}</h4>
      </div>
      <div className="text-right">
        <span className="block text-[10px] text-gray-400 font-bold uppercase">Best Score</span>
        <span className="font-black text-xl text-[#14532d]">{topic.bestScore}%</span>
      </div>
    </div>

    <div className="space-y-1">
        <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden border border-gray-50">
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
      <div className="mt-5 pt-4 border-t border-dashed border-gray-100">
        <p className="text-[10px] text-gray-400 font-black uppercase mb-3 tracking-widest">Recent Activity</p>
        <div className="space-y-2">
          {topic.recentQuizzes.map((quiz, i) => (
            <div key={i} className="flex justify-between items-center text-xs">
              <span className="text-gray-500 font-medium">{quiz.difficulty}</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-1 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-gray-300" style={{ width: `${quiz.scorePercent}%` }} />
                </div>
                <span className="font-bold text-gray-700 w-8 text-right">{quiz.scorePercent}%</span>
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
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedSubjects, setExpandedSubjects] = useState({});

  useEffect(() => {
    if (isGuest || !uid) {
      setIsLoading(false);
      return;
    }

    const loadHistory = async () => {
      try {
        const historyCol = collection(db, 'users', uid, 'performance_history');
        const q = query(historyCol, orderBy('timestamp', 'desc'));
        const snapshot = await getDocs(q);
        setRawHistory(snapshot.docs.map(doc => doc.data()));
      } catch (err) {
        console.error('History load failed:', err);
        setError('Connection error. Please check your network.');
      } finally {
        setIsLoading(false);
      }
    };

    loadHistory();
  }, [uid, isGuest]);

  // 2. Optimized Data Processing with DATA NORMALIZER
  const processedData = useMemo(() => {
    if (rawHistory.length === 0) return null;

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
          maxLevel: 'BEGINNER' // Default initial display
        };
        acc[sId].totalTopics += 1;
      }

      acc[sId].topics[tId].attempts.push(item);

      // --- USE THE FIELD SAVED BY YOUR QUIZ SERVICE ---
      const levelDisplayName = item.difficultyLevel || 'BEGINNER';
      
      // If the display name is 'ADVANCE' or 'ADVANCED', upgrade the topic mastery
      if (levelDisplayName.toUpperCase().includes('ADVAN')) {
        acc[sId].topics[tId].maxLevel = 'ADVANCE';
      }

      return acc;
    }, {});

    const subjects = Object.entries(subjectGroups).map(([id, data]) => ({
      id,
      title: data.title,
      totalTopics: data.totalTopics,
      // Points calculation
      earnedPoints: Object.values(data.topics).reduce((sum, t) => sum + (t.maxLevel === 'ADVANCE' ? 2 : 1), 0),
      topics: Object.entries(data.topics).map(([tId, tData]) => ({
        topicId: tId,
        topicTitle: tData.title,
        difficulty: tData.maxLevel, // Shows BEGINNER or ADVANCE
        bestScore: Math.max(...tData.attempts.map(a => a.scorePercent || 0), 0),
        difficultyProgress: tData.maxLevel === 'ADVANCE' ? 1 : 0.5,
        tagColor: tData.maxLevel === 'ADVANCE' ? COLORS.advanced : COLORS.beginner,
        recentQuizzes: tData.attempts.slice(0, 3).map(att => ({
          ...att,
          // Use the stored difficultyLevel for the activity list rows
          difficulty: att.difficultyLevel || 'BEGINNER'
        }))
      }))
    }));

    const avg = Math.round(rawHistory.reduce((sum, h) => sum + (h.scorePercent || 0), 0) / rawHistory.length);

    return {
      subjects,
      stats: {
        totalAttempts: rawHistory.length,
        averageScore: avg,
        mastery: getRankDetails(avg),
        points: subjects.reduce((sum, s) => sum + s.earnedPoints, 0),
        possible: subjects.reduce((sum, s) => sum + (s.totalTopics * 2), 0)
      }
    };
  }, [rawHistory]);

  useEffect(() => {
    if (processedData?.subjects?.length > 0 && Object.keys(expandedSubjects).length === 0) {
      setExpandedSubjects({ [processedData.subjects[0].id]: true });
    }
  }, [processedData, expandedSubjects]);

  const toggleExpand = useCallback((id) => {
    setExpandedSubjects(prev => ({ ...prev, [id]: !prev[id] }));
  }, []);

  if (isLoading) return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
        <div className="h-8 w-48 bg-gray-200 animate-pulse rounded-lg mx-auto" />
        <div className="grid grid-cols-2 gap-4">
            {[1,2,3,4].map(i => <div key={i} className="h-24 bg-white rounded-2xl animate-pulse shadow-sm" />)}
        </div>
        <div className="h-64 bg-white rounded-2xl animate-pulse shadow-sm" />
    </div>
  );

  if (isGuest) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-10 text-center">
      <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-6">
        <History size={40} className="text-gray-400" />
      </div>
      <h2 className="text-[#14532d] font-black text-2xl mb-3 tracking-tight">PROGRESS TRACKING</h2>
      <p className="text-gray-500 font-medium max-w-xs leading-relaxed">
        Join our community to unlock detailed performance analytics and mastery badges.
      </p>
      <button onClick={() => navigate('/login')} className="mt-8 px-10 py-4 bg-[#14532d] text-white font-bold rounded-2xl shadow-lg hover:shadow-green-900/20 transition-all">
        Sign Up Now
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f9fafb] flex flex-col font-sans pb-10">
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 pt-1 pb-3">
        <div className="max-w-4xl mx-auto flex items-center">
            <h1 className="flex-1 text-center font-black text-sm uppercase tracking-[0.2em] text-gray-800">
                Dashboard
            </h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full pt-2 px-4 pb-4 sm:pt-2 sm:px-6 sm:pb-6">
        {processedData ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
              <StatCard label="Total Quizzes" value={processedData.stats.totalAttempts} icon={History} />
              <StatCard label="Avg. Accuracy" value={`${processedData.stats.averageScore}%`} icon={Target} />
              <StatCard label="Points" value={`${processedData.stats.points}/${processedData.stats.possible}`} icon={BookOpen} />
              <StatCard label="Mastery" value={processedData.stats.mastery.name} icon={Award} />
            </div>

            <div className="space-y-6">
              {processedData.subjects.map((subject) => (
                <div key={subject.id} className="group bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden transition-all hover:shadow-md">
                  <button
                    onClick={() => toggleExpand(subject.id)}
                    className="w-full p-6 flex justify-between items-center text-left"
                  >
                    <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Subject Progress</p>
                        <h2 className="font-black text-xl text-gray-800">{subject.title}</h2>
                        <p className="text-xs font-bold text-[#14532d] mt-1 bg-green-50 px-2 py-0.5 rounded-md inline-block">
                            {subject.earnedPoints} / {subject.totalTopics * 2} Points Earned
                        </p>
                    </div>
                    <div className={`p-3 rounded-2xl transition-all ${expandedSubjects[subject.id] ? 'bg-[#14532d] text-white rotate-180' : 'bg-gray-50 text-gray-400'}`}>
                        <ChevronDown size={20} />
                    </div>
                  </button>

                  {expandedSubjects[subject.id] && (
                    <div className="px-6 pb-6 grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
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
            <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Target size={30} className="text-gray-300" />
            </div>
            <p className="text-gray-400 font-bold uppercase tracking-widest text-xs">No activity found</p>
            <button onClick={() => navigate('/')} className="mt-4 text-[#14532d] font-black text-sm underline underline-offset-4">
                Start Your First Quiz
            </button>
          </div>
        )}
      </main>

      {error && (
        <div className="fixed bottom-6 left-6 right-6 bg-red-600 text-white p-4 rounded-2xl shadow-2xl flex items-center justify-between animate-bounce">
            <span className="font-bold text-sm">{error}</span>
            <button onClick={() => window.location.reload()} className="bg-white/20 p-2 rounded-lg">
                <RefreshCcw size={18} />
            </button>
        </div>
      )}
    </div>
  );
};

export default React.memo(PerformanceHistoryScreen);