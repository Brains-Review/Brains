// src/screens/SubjectSelectionScreen.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

// ────────────────────────────────────────────────
// IMPORT YOUR PNG ASSETS
import MathIcon from '../assets/icons/ic_math.png';
import EnglishIcon from '../assets/icons/ic_language.png';
import LogicIcon from '../assets/icons/ic_brain.png';
import GeneralIcon from '../assets/icons/ic_gen_info.png';
import ScienceIcon from '../assets/icons/ic_science.png';
import DefaultIcon from '../assets/icons/ic_book.png';
import DictionaryIcon from '../assets/icons/ic_dictionary.png';

// ────────────────────────────────────────────────
// Fetch function
const fetchSubjects = async () => {
  try {
    const subjectsCol = collection(db, 'subjects');
    const snapshot = await getDocs(subjectsCol);

    const subjectsList = await Promise.all(
      snapshot.docs.map(async (doc) => {
        const data = doc.data();
        const topicsCol = collection(db, 'subjects', doc.id, 'topics');
        const topicsSnap = await getDocs(topicsCol);

        let hasQuestionsAtAll = false;
        let readyTopicsCount = 0;

        // Deep check: Subject -> Topics -> Difficulties -> Questions
        for (const topicDoc of topicsSnap.docs) {
          const diffCol = collection(db, 'subjects', doc.id, 'topics', topicDoc.id, 'difficulties');
          const diffSnap = await getDocs(diffCol);
          
          let topicHasQuestions = false;
          for (const diffDoc of diffSnap.docs) {
            const qCol = collection(db, 'subjects', doc.id, 'topics', topicDoc.id, 'difficulties', diffDoc.id, 'questions');
            const qSnap = await getDocs(qCol);
            if (!qSnap.empty) {
              topicHasQuestions = true;
              hasQuestionsAtAll = true;
              break;
            }
          }

          if (topicHasQuestions) {
            readyTopicsCount++;
          }
        }

        return {
          id: doc.id,
          title: data.title || doc.id,
          topicsCount: topicsSnap.size, // Original total topics count
          readyTopicsCount, // Topics that actually have questions
          hasQuestions: hasQuestionsAtAll,
          iconName: getIconNameForSubject(data.title || doc.id),
        };
      })
    );

    return subjectsList.sort((a, b) => a.title.localeCompare(b.title));
  } catch (err) {
    console.error('Failed to fetch subjects:', err);
    throw err;
  }
};

const getIconNameForSubject = (title) => {
  const lower = title.toLowerCase();
  if (lower.includes('math') || lower.includes('numerical') || lower.includes('quantitative') || lower.includes('arithmetic') || lower.includes('algebra')) {
    return 'Calculator';
  }
  if (lower.includes('language') || lower.includes('english') || lower.includes('grammar') || lower.includes('vocabulary')) {
    return 'BookOpen';
  }
  if (lower.includes('logic') || lower.includes('reasoning') || lower.includes('analytical')) {
    return 'Puzzle';
  }
  if (lower.includes('general') || lower.includes('information') || lower.includes('current') || lower.includes('affairs')) {
    return 'Globe';
  }
  if (lower.includes('science') || lower.includes('biology') || lower.includes('chemistry') || lower.includes('physics')) {
    return 'FlaskConical';
  }
  if (lower.includes('dictionary') || lower.includes('word') || lower.includes('idioms')) {
    return 'BookA';
  }
  return 'Book';
};

// Map icon name strings → actual imported PNG paths
const iconMap = {
  Calculator: MathIcon,
  BookOpen: EnglishIcon,
  Puzzle: LogicIcon,
  Globe: GeneralIcon,
  FlaskConical: ScienceIcon,
  Book: DefaultIcon,
  BookA: DictionaryIcon,
};

const SubjectSelectionScreen = () => {
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    let isMounted = true;

    const loadSubjects = async () => {
      try {
        const data = await fetchSubjects();
        if (isMounted) setSubjects(data);
      } catch (err) {
        if (isMounted) {
          console.error('Error loading subjects:', err);
          setError('Failed to load subjects. Please check your connection.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadSubjects();
    return () => { isMounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-[#14532d]"></div>
          <p className="text-[#14532d] font-bold animate-pulse">Loading Subjects...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6 text-center">
        <div className="bg-red-50 p-8 rounded-3xl border border-red-100 shadow-sm">
          <p className="text-red-600 font-black text-xl mb-6">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-10 py-4 bg-[#14532d] text-white font-black uppercase tracking-widest rounded-full shadow-lg hover:bg-green-900 active:scale-95 transition-all"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans py-0 px-4 sm:px-6 lg:px-8">
      
      <main className="max-w-7xl mx-auto w-full">
        <header className="mb-6 pt-0">
          <h1 className="text-center text-[#062A07] font-black text-2xl sm:text-3xl tracking-[0.2em] uppercase">
            Subjects
          </h1>
          <div className="h-1.5 w-24 bg-[#ca9833] mx-auto mt-4 rounded-full" />
        </header>

        {subjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border-2 border-dashed border-gray-200">
            <img src={DefaultIcon} alt="Empty" className="w-16 h-16 opacity-30 mb-4" />
            <p className="text-center text-gray-500 text-lg font-bold uppercase tracking-tight">
              No subjects available yet.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:gap-8 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {subjects.map((subject) => {
              // Get the PNG path from our map
              const iconSrc = iconMap[subject.iconName] || DefaultIcon;

              return (
                <div
                  key={subject.id}
                  onClick={() => subject.readyTopicsCount > 0 && navigate(`/topics/${encodeURIComponent(subject.id)}`)}
                  className={`group bg-white border border-[#DDDDDD] rounded-[2rem] p-8 shadow-sm transition-all duration-300 flex flex-col items-center justify-center text-center aspect-square md:aspect-auto md:min-h-[240px] ${
                    subject.readyTopicsCount > 0 
                    ? 'hover:shadow-2xl hover:border-[#ca9833] hover:-translate-y-2 active:scale-95 cursor-pointer' 
                    : 'opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="p-4 rounded-2xl bg-gray-50 group-hover:bg-[#ca9833]/10 transition-colors mb-4">
                    {/* Render the PNG Image */}
                    <img 
                      src={iconSrc} 
                      alt={subject.title} 
                      className="w-12 h-12 object-contain group-hover:scale-110 group-hover:brightness-110 transition-all duration-300"
                    />
                  </div>

                  <h3 className="text-[#062A07] font-black text-sm sm:text-base uppercase tracking-wider leading-tight mb-3">
                    {subject.title.replace(/\s*\([^)]*\)\s*/g, '').trim()}
                  </h3>

                  <div 
                    className={`inline-flex items-center px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tighter transition-colors ${
                      subject.readyTopicsCount === 0 
                      ? 'bg-gray-100 text-gray-400' 
                      : 'bg-green-50 text-[#14532d] group-hover:bg-[#14532d] group-hover:text-white'
                    }`}
                  >
                    {subject.readyTopicsCount === 0
                      ? 'Under Development'
                      : `${subject.readyTopicsCount} ${subject.readyTopicsCount === 1 ? 'Topic' : 'Topics'}`}
                  </div>
                </div>
              );
            })}
            <div classname="h-10"></div>
          </div>
        )}
        
      </main>
    </div>
  );
};

export default SubjectSelectionScreen;