// src/screens/TopicSelectionScreen.jsx
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { ArrowLeft } from 'lucide-react';

const TopicSelectionScreen = () => {
  const { subjectId } = useParams();
  const navigate = useNavigate();
  const { isGuest } = useAuth();

  const [topics, setTopics] = useState([]);
  const [subjectTitle, setSubjectTitle] = useState(subjectId || 'Loading...');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!subjectId) {
      setError('Invalid subject');
      setLoading(false);
      return;
    }

    let isMounted = true;

    const fetchSubjectAndTopics = async () => {
      try {
        const subjectDocRef = collection(db, 'subjects');
        const subjectSnap = await getDocs(subjectDocRef);
        const subj = subjectSnap.docs.find(d => d.id === subjectId);
        
        if (isMounted && subj?.data()?.title) {
          setSubjectTitle(subj.data().title);
        }

        const topicsCol = collection(db, 'subjects', subjectId, 'topics');
        const topicsSnap = await getDocs(topicsCol);

        const topicsList = await Promise.all(
          topicsSnap.docs.map(async (doc) => {
            const data = doc.data();
            const diffCol = collection(db, 'subjects', subjectId, 'topics', doc.id, 'difficulties');
            const diffSnap = await getDocs(diffCol);
            
            let hasQuestionsAtAll = false;
            
            // Check each difficulty to see if it has ANY questions
            for (const diffDoc of diffSnap.docs) {
              const qCol = collection(db, 'subjects', subjectId, 'topics', doc.id, 'difficulties', diffDoc.id, 'questions');
              const qSnap = await getDocs(qCol);
              if (!qSnap.empty) {
                hasQuestionsAtAll = true;
                break; // Found questions in one difficulty, that's enough to mark topic as Ready
              }
            }

            return {
              id: doc.id,
              title: data.title || doc.id,
              hasQuestions: hasQuestionsAtAll,
            };
          })
        );

        if (isMounted) {
          setTopics(topicsList.sort((a, b) => a.title.localeCompare(b.title)));
        }
      } catch (err) {
        if (isMounted) {
          console.error('Error fetching topics:', err);
          setError('Failed to load topics. Please try again.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchSubjectAndTopics();
    return () => { isMounted = false; };
  }, [subjectId]);

  const handleBack = () => navigate(-1);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <main className="flex-1 pt-2 px-6 pb-6 max-w-7xl mx-auto w-full">
        
        {/* HEADER SECTION - Right-aligned Back Button */}
        <div className="relative flex items-center justify-center mb-6 min-h-[64px]">
          {/* Title stays centered */}
          <div className="text-center px-12">
            <h1 className="text-[#062A07] font-black text-2xl sm:text-3xl tracking-widest uppercase">
              {subjectTitle}
            </h1>
            <div className="h-1.5 w-20 bg-[#ca9833] mx-auto mt-4 rounded-full" />
          </div>

          {/* Back Button - Fixed to the RIGHT */}
          <button
            onClick={handleBack}
            className="absolute right-0 p-3 rounded-2xl bg-white shadow-sm border border-gray-100 hover:bg-gray-50 active:scale-95 transition-all group"
            aria-label="Go back"
          >
            <ArrowLeft size={24} className="text-[#14532d] group-hover:-translate-x-1 transition-transform" strokeWidth={3} />
          </button>
        </div>

        {error ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="text-red-600 font-black text-xl mb-6 bg-red-50 px-6 py-3 rounded-2xl">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-10 py-4 bg-[#014621] text-white font-black uppercase tracking-widest rounded-full"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center py-32">
            <div className="animate-spin rounded-full h-14 w-14 border-t-4 border-b-4 border-[#062A07]"></div>
            <p className="mt-6 text-[#062A07] font-black uppercase tracking-widest text-xs animate-pulse">
              Finding Topics...
            </p>
          </div>
        ) : topics.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 bg-white rounded-[3rem] border-2 border-dashed border-gray-200">
            <p className="text-gray-400 font-black uppercase tracking-widest">No topics available yet.</p>
          </div>
        ) : (
          <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 animate-in fade-in duration-500">
            {topics.map((topic) => {
              const cleanTitle = topic.title.replace(/\s*\([^)]*\)\s*/g, '').trim();
              const isReady = topic.hasQuestions;

              return (
                <div
                  key={topic.id}
                  onClick={() => isReady && navigate(`/difficulties/${encodeURIComponent(subjectId)}/${encodeURIComponent(topic.id)}?isGuest=${isGuest}`)}
                  className={`bg-white border-2 rounded-[2.5rem] p-8 shadow-sm flex flex-col items-center justify-center text-center min-h-[220px] transition-all duration-300 ${
                    isReady
                      ? 'border-[#006400]/10 cursor-pointer hover:shadow-2xl hover:border-[#ca9833] hover:-translate-y-1 active:scale-95'
                      : 'border-gray-100 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <h3 className="text-[#062A07] font-black text-base sm:text-lg uppercase tracking-wider leading-tight mb-4">
                    {cleanTitle}
                  </h3>

                  <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-6 ${
                    isReady ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-400'
                  }`}>
                    {isReady ? '● Ready' : 'Under Development'}
                  </div>

                  {isReady && (
                    <button className="px-8 py-2.5 bg-[#014621] text-white font-black uppercase text-[10px] tracking-[0.2em] rounded-full shadow-md">
                      Open
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default TopicSelectionScreen;