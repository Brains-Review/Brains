// src/screens/TopicSelectionScreen.jsx
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getDocs, getDoc, getCountFromServer } from 'firebase/firestore';
import { ChevronLeft } from 'lucide-react';
import BottomWave from '../components/BottomWave';
import {
  appDifficultiesCollection,
  appQuestionsCollection,
  appSubjectDoc,
  appTopicsCollection,
} from '../services/firestorePaths';

const isNonNegativeNumber = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const formatTitle = (title) =>
  String(title || '')
    .replace(/\s*\([^)]*\)\s*/g, '')
    .trim();

const pageShellClasses =
  'relative isolate flex h-[calc(100dvh-4.25rem)] max-h-[calc(100dvh-4.25rem)] flex-col overflow-hidden bg-[#FAF9F6]';
const mainShellClasses =
  'relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden mx-auto w-full max-w-7xl px-[clamp(1rem,3vw,2rem)]';
const sectionCardClasses = 'rounded-3xl border border-gray-300 bg-white shadow-sm';
const focusRingClasses =
  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/25';
const subtleTransitionClasses = 'transition-all duration-300';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const createCarouselTopics = (items) => {
  if (!items.length) return [];

  return [...items, ...items, ...items];
};

const getNormalizedIndex = (index, length) => {
  if (!length) return 0;

  return ((index % length) + length) % length;
};

const readTopicReadinessFromDifficulties = async (subjectId, topicId) => {
  // Compatibility fallback for older Firestore data.
  // Admin/backend should eventually maintain topic metadata so this fallback can be removed later.
  const difficultiesSnap = await getDocs(appDifficultiesCollection(subjectId, topicId));

  let readyDifficultyCount = 0;
  let questionCount = 0;

  for (const difficultyDoc of difficultiesSnap.docs) {
    const data = difficultyDoc.data() || {};
    let difficultyQuestionCount = null;

    if (isNonNegativeNumber(data.questionCount)) {
      difficultyQuestionCount = data.questionCount;
    } else {
      const questionsCol = appQuestionsCollection(subjectId, topicId, difficultyDoc.id);
      const countSnap = await getCountFromServer(questionsCol);
      difficultyQuestionCount = countSnap.data().count || 0;
    }

    const difficultyHasQuestions = data.hasQuestions === true || difficultyQuestionCount > 0;

    if (difficultyHasQuestions) {
      readyDifficultyCount += 1;
    }

    questionCount += difficultyQuestionCount;
  }

  return {
    hasQuestions: readyDifficultyCount > 0,
    readyDifficultyCount,
    questionCount: questionCount > 0 ? questionCount : null,
  };
};

const TopicSelectionScreen = () => {
  const { subjectId } = useParams();
  const navigate = useNavigate();

  const [topics, setTopics] = useState([]);
  const [subjectTitle, setSubjectTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeCarouselIndex, setActiveCarouselIndex] = useState(0);
  const [carouselVisualIndex, setCarouselVisualIndex] = useState(0);
  const carouselRef = useRef(null);
  const slideRefs = useRef([]);
  const activeIndexRef = useRef(0);
  const visualIndexRef = useRef(0);
  const scrollRafRef = useRef(0);
  const scrollIdleTimeoutRef = useRef(0);
  const recenterLockRef = useRef(false);
  const recenterTimeoutRef = useRef(0);

  const carouselTopics = useMemo(() => createCarouselTopics(topics), [topics]);
  const topicCount = topics.length;
  const middleCopyStartIndex = topicCount;
  const initialCarouselIndex = topicCount ? middleCopyStartIndex : 0;

  const isMiddleCopyIndex = useCallback(
    (index) => index >= topicCount && index < topicCount * 2,
    [topicCount],
  );

  const getMiddleCopyIndex = useCallback(
    (index) => middleCopyStartIndex + getNormalizedIndex(index, topicCount),
    [middleCopyStartIndex, topicCount],
  );

  const scrollToCarouselIndex = useCallback((index, behavior = 'smooth', shouldFocus = false) => {
    const container = carouselRef.current;
    const target = slideRefs.current[index];

    if (!container || !target) return;

    const targetLeft =
      target.offsetLeft - container.clientWidth / 2 + target.clientWidth / 2;

    activeIndexRef.current = index;
    setActiveCarouselIndex(index);

    container.scrollTo({
      left: targetLeft,
      behavior,
    });

    if (shouldFocus && typeof target.focus === 'function') {
      window.requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
      });
    }
  }, []);

  const recenterToMiddleCopy = useCallback(
    (index) => {
      if (!topicCount) return;

      const targetIndex = getMiddleCopyIndex(index);

      if (targetIndex === index) return;

      recenterLockRef.current = true;
      scrollToCarouselIndex(targetIndex, 'auto');

      if (recenterTimeoutRef.current) {
        window.clearTimeout(recenterTimeoutRef.current);
      }

      recenterTimeoutRef.current = window.setTimeout(() => {
        recenterLockRef.current = false;
        recenterTimeoutRef.current = 0;
      }, 50);
    },
    [getMiddleCopyIndex, scrollToCarouselIndex, topicCount],
  );

  const syncActiveSlide = useCallback(() => {
    const container = carouselRef.current;

    if (!container || !carouselTopics.length) return;

    const containerCenter = container.scrollLeft + container.clientWidth / 2;

    let bestIndex = activeIndexRef.current;
    let bestDistance = Number.POSITIVE_INFINITY;
    let leftNeighbor = null;
    let rightNeighbor = null;

    for (let index = 0; index < carouselTopics.length; index += 1) {
      const node = slideRefs.current[index];

      if (!node) continue;

      const nodeCenter = node.offsetLeft + node.clientWidth / 2;
      const distance = nodeCenter - containerCenter;
      const absDistance = Math.abs(distance);

      if (absDistance < bestDistance) {
        bestDistance = absDistance;
        bestIndex = index;
      }

      if (
        nodeCenter <= containerCenter &&
        (!leftNeighbor || nodeCenter > leftNeighbor.center)
      ) {
        leftNeighbor = { index, center: nodeCenter };
      }

      if (
        nodeCenter >= containerCenter &&
        (!rightNeighbor || nodeCenter < rightNeighbor.center)
      ) {
        rightNeighbor = { index, center: nodeCenter };
      }
    }

    let visualIndex = bestIndex;

    if (
      leftNeighbor &&
      rightNeighbor &&
      leftNeighbor.index !== rightNeighbor.index
    ) {
      const range = rightNeighbor.center - leftNeighbor.center || 1;
      const progress = clamp(
        (containerCenter - leftNeighbor.center) / range,
        0,
        1,
      );
      visualIndex = leftNeighbor.index + progress;
    }

    if (bestIndex !== activeIndexRef.current) {
      activeIndexRef.current = bestIndex;
      setActiveCarouselIndex(bestIndex);
    }

    if (Math.abs(visualIndex - visualIndexRef.current) > 0.001) {
      visualIndexRef.current = visualIndex;
      setCarouselVisualIndex(visualIndex);
    }
  }, [carouselTopics.length]);

  const recenterIfNeeded = useCallback(() => {
    if (recenterLockRef.current) return;

    const currentIndex = activeIndexRef.current;

    if (!isMiddleCopyIndex(currentIndex)) {
      recenterToMiddleCopy(currentIndex);
    }
  }, [isMiddleCopyIndex, recenterToMiddleCopy]);

  const handleCarouselScroll = useCallback(() => {
    if (scrollIdleTimeoutRef.current) {
      window.clearTimeout(scrollIdleTimeoutRef.current);
      scrollIdleTimeoutRef.current = 0;
    }

    if (scrollRafRef.current) return;

    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      syncActiveSlide();
    });

    scrollIdleTimeoutRef.current = window.setTimeout(() => {
      scrollIdleTimeoutRef.current = 0;
      syncActiveSlide();
      recenterIfNeeded();
    }, 70);
  }, [recenterIfNeeded, syncActiveSlide]);

  const handleCarouselKeyDown = useCallback(
    (event) => {
      if (!topicCount) return;

      const currentTopicIndex = getNormalizedIndex(activeIndexRef.current, topicCount);
      let nextTopicIndex = null;

      switch (event.key) {
        case 'ArrowLeft':
          nextTopicIndex = currentTopicIndex - 1;
          break;
        case 'ArrowRight':
          nextTopicIndex = currentTopicIndex + 1;
          break;
        case 'Home':
          nextTopicIndex = 0;
          break;
        case 'End':
          nextTopicIndex = topicCount - 1;
          break;
        default:
          return;
      }

      event.preventDefault();
      scrollToCarouselIndex(getMiddleCopyIndex(nextTopicIndex), 'smooth', true);
    },
    [getMiddleCopyIndex, scrollToCarouselIndex, topicCount],
  );

  const handleCardFocus = useCallback(
    (index) => {
      if (activeIndexRef.current === index) return;

      activeIndexRef.current = index;
      setActiveCarouselIndex(index);
      scrollToCarouselIndex(index, 'smooth');
    },
    [scrollToCarouselIndex],
  );

  const handlePreviousTopic = useCallback(() => {
    if (!topicCount) return;

    const currentTopicIndex = getNormalizedIndex(activeIndexRef.current, topicCount);
    const previousTopicIndex = getNormalizedIndex(currentTopicIndex - 1, topicCount);

    scrollToCarouselIndex(getMiddleCopyIndex(previousTopicIndex), 'smooth', true);
  }, [getMiddleCopyIndex, scrollToCarouselIndex, topicCount]);

  const handleNextTopic = useCallback(() => {
    if (!topicCount) return;

    const currentTopicIndex = getNormalizedIndex(activeIndexRef.current, topicCount);
    const nextTopicIndex = getNormalizedIndex(currentTopicIndex + 1, topicCount);

    scrollToCarouselIndex(getMiddleCopyIndex(nextTopicIndex), 'smooth', true);
  }, [getMiddleCopyIndex, scrollToCarouselIndex, topicCount]);

  useEffect(() => {
    window.scrollTo(0, 0);

    if (!subjectId) {
      setError('Invalid subject');
      setLoading(false);
      return undefined;
    }

    let isMounted = true;

    const fetchSubjectAndTopics = async () => {
      try {
        setError(null);

        const subjectRef = appSubjectDoc(subjectId);
        const topicsCol = appTopicsCollection(subjectId);

        const [subjectSnap, topicsSnap] = await Promise.all([
          getDoc(subjectRef),
          getDocs(topicsCol),
        ]);

        if (!isMounted) return;

        if (subjectSnap.exists()) {
          const subjectData = subjectSnap.data() || {};
          if (subjectData.title) {
            setSubjectTitle(subjectData.title);
          }
        } else {
          setSubjectTitle(subjectId);
        }

        const topicsList = topicsSnap.docs.map((topicDoc) => {
          const data = topicDoc.data() || {};
          // Student app trusts topic metadata for performance.
          // Admin/backend must maintain hasQuestions, readyDifficultyCount, and questionCount.
          const readyDifficultyCount = isNonNegativeNumber(data.readyDifficultyCount)
            ? data.readyDifficultyCount
            : null;
          const questionCount = isNonNegativeNumber(data.questionCount)
            ? data.questionCount
            : null;
          const hasQuestions =
            data.hasQuestions === true ||
            (readyDifficultyCount !== null && readyDifficultyCount > 0) ||
            (questionCount !== null && questionCount > 0);
          const needsFallback =
            data.hasQuestions !== true &&
            readyDifficultyCount === null &&
            questionCount === null;

          return {
            id: topicDoc.id,
            title: data.title || topicDoc.id,
            hasQuestions,
            readyDifficultyCount,
            questionCount,
            needsFallback,
          };
        });

        const hydratedTopicsList = await Promise.all(
          topicsList.map(async (topic) => {
            if (!topic.needsFallback) {
              const { needsFallback: _needsFallback, ...rest } = topic;
              return rest;
            }

            const fallback = await readTopicReadinessFromDifficulties(subjectId, topic.id);
            const { needsFallback: _needsFallback, ...rest } = topic;
            return {
              ...rest,
              ...fallback,
            };
          }),
        );

        if (isMounted) {
          setTopics(hydratedTopicsList.sort((a, b) => a.title.localeCompare(b.title)));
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

    return () => {
      isMounted = false;
    };
  }, [subjectId, refreshKey]);

  useEffect(() => {
    if (!topicCount) return undefined;

    visualIndexRef.current = initialCarouselIndex;
    setCarouselVisualIndex(initialCarouselIndex);

    const frame = window.requestAnimationFrame(() => {
      scrollToCarouselIndex(initialCarouselIndex, 'auto');
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [initialCarouselIndex, scrollToCarouselIndex, topicCount]);

  useEffect(
    () => () => {
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      if (scrollIdleTimeoutRef.current) {
        window.clearTimeout(scrollIdleTimeoutRef.current);
      }
      if (recenterTimeoutRef.current) {
        window.clearTimeout(recenterTimeoutRef.current);
      }
    },
    [],
  );

  const handleRetry = useCallback(() => {
    setError(null);
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  if (loading) {
    return (
      <div className={`${pageShellClasses} items-center justify-center px-6 text-center`}>
        <div
          className={`flex w-full max-w-[min(24rem,92vw)] flex-col items-center gap-4 ${sectionCardClasses} px-6 py-8`}
          role="status"
          aria-live="polite"
        >
          <div
            className="h-12 w-12 animate-spin rounded-full border border-[#ca9833]/25 border-t-[#072b06]"
            style={{ borderWidth: '4px' }}
            aria-hidden="true"
          />
          <p className="text-sm text-[#072b06] font-black font-body uppercase tracking-[0.18em]">
            Finding Topics
          </p>
          <p className="max-w-[20rem] text-sm text-gray-500 font-medium font-body leading-relaxed">
            Fetching available topics from the BRAINS App 2 catalog.
          </p>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-0 opacity-20 pointer-events-none">
          <BottomWave />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`${pageShellClasses} flex-col items-center justify-center px-6 text-center`}>
        <div
          className={`${sectionCardClasses} w-full max-w-[min(30rem,92vw)] px-6 py-8`}
          role="alert"
          aria-live="assertive"
        >
          <p className="text-lg leading-snug text-[#072b06] font-black font-body">
            {error}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className={`mt-6 px-10 py-4 bg-[#072b06] text-white font-black font-body uppercase tracking-widest rounded-full shadow-lg hover:bg-[#203b05] active:scale-95 ${subtleTransitionClasses} ${focusRingClasses}`}
          >
            Retry
          </button>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-0 opacity-30 pointer-events-none">
          <BottomWave />
        </div>
      </div>
    );
  }

  const activeTopicIndex =
    topicCount > 0 ? getNormalizedIndex(activeCarouselIndex, topicCount) : 0;
  const paginationIndices = Array.from({ length: topicCount }, (_, index) => index);

  return (
    <div className={`${pageShellClasses} flex-col font-sans`}>
      <main className={mainShellClasses}>
        <header className="relative flex items-center justify-center pt-6 pb-4 min-h-[64px]">
          <div className="text-center px-12">
            <h1 className="text-[#072b06] font-heading font-black text-[clamp(1.75rem,4vw,2.5rem)] tracking-[0.02em] uppercase leading-tight">
              {loading ? 'Loading...' : subjectTitle || 'Subject'}
            </h1>
            <div className="mx-auto mt-4 h-[clamp(0.25rem,0.45vw,0.375rem)] w-[clamp(4.5rem,12vw,6.5rem)] rounded-full bg-[#ca9833]" />
          </div>

          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className={`absolute right-0 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/90 text-[#072b06] shadow-sm border border-gray-300 transition-all duration-200 hover:bg-white hover:border-[#ca9833] hover:shadow-md active:scale-95 ${focusRingClasses} touch-manipulation select-none`}
          >
            <ChevronLeft size={24} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </header>

        {topics.length === 0 ? (
          <div
            className="flex flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-gray-300 bg-white px-6 py-12 shadow-sm"
            role="status"
            aria-live="polite"
          >
            <p className="text-center text-base font-bold font-body uppercase tracking-tight text-[#072b06]">
              No topics available yet.
            </p>
          </div>
        ) : (
          <div className="mt-6 overflow-hidden">
            <div className="relative">
              <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2">
                <div className="mx-auto h-56 max-w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(202,152,51,0.18)_0%,rgba(202,152,51,0.04)_40%,rgba(202,152,51,0)_75%)] blur-3xl" />
              </div>

              <div
                ref={carouselRef}
                role="region"
                aria-roledescription="carousel"
                aria-label="Topic carousel"
                aria-describedby="topic-carousel-hint"
                tabIndex={0}
                onScroll={handleCarouselScroll}
                onKeyDown={handleCarouselKeyDown}
                style={{
                  scrollPaddingInline: 'calc(50% - clamp(10rem, 28vw, 14rem))',
                  perspective: 'clamp(1000px, 160vw, 1600px)',
                }}
                className="relative flex gap-[clamp(0.65rem,1.6vw,0.9rem)] overflow-x-auto overflow-y-visible px-[clamp(1rem,6vw,4rem)] snap-x snap-mandatory touch-pan-x select-none focus-visible:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <p id="topic-carousel-hint" className="sr-only">
                  Use the left and right arrow keys or the chevron buttons below to move between topics.
                </p>
                {carouselTopics.map((topic, index) => {
                  const cleanTitle = formatTitle(topic.title);
                  const isReady = topic.hasQuestions;
                  const isActive = index === activeCarouselIndex;
                  const isMiddleCopy = isMiddleCopyIndex(index);
                  const delta = index - carouselVisualIndex;
                  const distance = Math.abs(delta);
                  const depth = Math.min(distance, 3.5);
                  const direction = delta === 0 ? 0 : delta > 0 ? 1 : -1;
                  const progress = clamp(1 - depth / 3.5, 0, 1);
                  const scale = isActive
                    ? 1
                    : clamp(0.88 + progress * 0.06, 0.88, 0.96);
                  const translateY = `${clamp(depth * 2.5, 0, 9)}px`;
                  const translateX = `${direction * clamp(depth * 5, 0, 14)}px`;
                  const rotateY = `${direction * clamp(depth * 3.5, 0, 10)}deg`;
                  const opacity = isActive
                    ? 1
                    : clamp(0.62 + progress * 0.24, 0.62, 0.92);
                  const zIndex = Math.round(100 - distance * 12);
                  const brightness = isActive ? 1 : clamp(0.98 + progress * 0.03, 0.98, 1);
                  const cardTransform = `translate3d(${translateX}, ${translateY}, 0) rotateY(${rotateY}) scale(${scale})`;
                  const cardShellClasses = `group relative flex h-full min-h-[clamp(15.75rem,30vh,22rem)] w-full flex-col items-center justify-center gap-[clamp(0.95rem,2.2vw,1.2rem)] rounded-[clamp(2rem,5vw,2.5rem)] border bg-[linear-gradient(180deg,rgba(255,255,255,0.98)_0%,rgba(252,250,244,0.96)_100%)] px-[clamp(1.15rem,3vw,1.55rem)] text-center shadow-[0_6px_16px_rgba(0,0,0,0.05)] backdrop-blur-sm ${subtleTransitionClasses} ${focusRingClasses} ${
                    isReady ? 'cursor-pointer' : 'cursor-not-allowed'
                  } ${isActive ? 'border-[#072b06] shadow-[0_10px_24px_rgba(7,43,6,0.10)]' : 'border-[#072b06]/30'} ${
                    isReady
                      ? 'hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(7,43,6,0.10)] active:scale-[0.98]'
                      : 'opacity-75'
                  }`;

                  const cardInner = (
                    <>
                      <h3 className="mb-3 text-[clamp(1.05rem,2.2vw,1.25rem)] font-black uppercase leading-[1.05] tracking-[0.12em] text-[#072b06] font-heading">
                        {cleanTitle}
                      </h3>

                      <div className="flex flex-col items-center gap-2">
                        <div
                          className={`inline-flex items-center rounded-full px-[clamp(0.8rem,2vw,1rem)] py-[clamp(0.25rem,0.6vw,0.35rem)] text-[clamp(0.625rem,1.2vw,0.75rem)] font-black uppercase tracking-[0.14em] transition-colors ${
                            isReady
                              ? 'bg-[#072b06] text-white group-hover:bg-[#ca9833] group-hover:text-[#072b06]'
                              : 'bg-gray-300 text-gray-500'
                          }`}
                        >
                          <span style={{ letterSpacing: '2px' }}>
                            {isReady ? (
                              topic.readyDifficultyCount !== null ? (
                                <>
                                  <span className="font-mono">
                                    {topic.readyDifficultyCount}
                                  </span>{' '}
                                  {topic.readyDifficultyCount === 1
                                    ? 'Level Ready'
                                    : 'Levels Ready'}
                                </>
                              ) : topic.questionCount !== null ? (
                                <>
                                  <span className="font-mono">{topic.questionCount}</span>{' '}
                                  {topic.questionCount === 1 ? 'Question' : 'Questions'}
                                </>
                              ) : (
                                'Ready'
                              )
                            ) : (
                              'Under Development'
                            )}
                          </span>
                        </div>

                        {(topic.questionCount !== null || topic.readyDifficultyCount !== null) && (
                          <p className="max-w-[18rem] text-xs sm:text-sm font-bold uppercase tracking-wide leading-tight text-[#072b06]/70">
                            {topic.questionCount !== null && (
                              <>
                                <span className="font-mono">{topic.questionCount}</span>{' '}
                                {topic.questionCount === 1 ? 'Question' : 'Questions'}
                              </>
                            )}
                            {topic.questionCount !== null &&
                              topic.readyDifficultyCount !== null && (
                                <span
                                  aria-hidden="true"
                                  className="mx-2 inline-flex items-center align-middle text-[#072b06]/40"
                                >
                                  <span className="block h-1 w-1 rounded-full bg-current" />
                                </span>
                              )}
                            {topic.readyDifficultyCount !== null && (
                              <>
                                <span className="font-mono">{topic.readyDifficultyCount}</span>{' '}
                                {topic.readyDifficultyCount === 1
                                  ? 'Level Ready'
                                  : 'Levels Ready'}
                              </>
                            )}
                          </p>
                        )}
                      </div>

                      {isReady && (
                        <span className="mt-6 px-8 py-2.5 bg-[#072b06] text-white font-body font-black uppercase text-[10px] tracking-[0.2em] rounded-full shadow-md">
                          Open
                        </span>
                      )}
                    </>
                  );

                  return (
                    <div
                      key={`${topic.id}-${index}`}
                      ref={(node) => {
                        slideRefs.current[index] = node;
                      }}
                      aria-hidden={!isMiddleCopy}
                      className="relative flex-none snap-center snap-always basis-[clamp(15.25rem,66vw,23rem)] will-change-transform"
                      style={{
                        opacity,
                        zIndex,
                        transform: cardTransform,
                        transformOrigin: 'center center',
                        transition:
                          'transform 640ms cubic-bezier(0.16, 1, 0.3, 1), opacity 240ms ease, filter 240ms ease',
                        pointerEvents: isMiddleCopy ? 'auto' : 'none',
                        filter: `saturate(${isActive ? 1 : 0.95}) brightness(${brightness})`,
                      }}
                    >
                      {isMiddleCopy ? (
                        <button
                          type="button"
                          disabled={!isReady}
                          onClick={() =>
                            navigate(
                              `/difficulties/${encodeURIComponent(subjectId)}/${encodeURIComponent(topic.id)}`,
                            )
                          }
                          onFocus={() => handleCardFocus(index)}
                          aria-current={isActive ? 'true' : undefined}
                          aria-disabled={!isReady}
                          aria-label={
                            isReady
                              ? `Open ${cleanTitle}`
                              : `${cleanTitle} is under development`
                          }
                          style={{ WebkitTapHighlightColor: 'transparent' }}
                          className={cardShellClasses}
                        >
                          {cardInner}
                        </button>
                      ) : (
                        <div role="presentation" className={`${cardShellClasses} pointer-events-none`}>
                          {cardInner}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {topicCount > 1 && (
                <div className="mt-13 mb-15 flex items-center justify-center gap-[clamp(1.25rem,3vw,2.5rem)]">
                  <button
                    type="button"
                    onClick={handlePreviousTopic}
                    aria-label="Previous topic"
                    className="group flex h-[clamp(2.5rem,6vw,3rem)] w-[clamp(2.5rem,6vw,3rem)] items-center justify-center rounded-full border border-[#072b06]/15 bg-[linear-gradient(180deg,rgba(255,255,255,0.99)_0%,rgba(247,249,244,0.96)_100%)] text-[#072b06]/80 shadow-[0_8px_18px_rgba(7,43,6,0.07)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:text-[#072b06] hover:shadow-[0_12px_22px_rgba(7,43,6,0.12)] active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/20"
                  >
                    <svg
                      className="h-[clamp(0.95rem,2.2vw,1.1rem)] w-[clamp(0.95rem,2.2vw,1.1rem)] transition-transform duration-200 group-hover:-translate-x-0.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <path
                        d="M15 18L9 12L15 6"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <div className="mx-[clamp(0.25rem,1vw,0.5rem)] inline-flex items-center rounded-full border border-transparent bg-transparent px-[clamp(0.7rem,1.6vw,0.9rem)] py-[clamp(0.14rem,0.35vw,0.22rem)] shadow-none backdrop-blur-0">
                    <div className="flex items-center gap-[clamp(0.45rem,1vw,0.65rem)]">
                      {paginationIndices.map((topicIndex) => {
                        const distance = Math.abs(topicIndex - activeTopicIndex);
                        const isActiveDot = topicIndex === activeTopicIndex;
                        const isNearbyDot = distance === 1;
                        const dotWidth = isActiveDot
                          ? 'clamp(2.1rem,5vw,2.65rem)'
                          : isNearbyDot
                            ? 'clamp(1.05rem,2.8vw,1.25rem)'
                            : 'clamp(0.5rem,1.1vw,0.6rem)';
                        const dotOpacity = isActiveDot
                          ? 1
                          : isNearbyDot
                            ? 0.88
                            : 0.65;

                        return (
                          <span
                            key={`pagination-dot-${topicIndex}`}
                            aria-hidden="true"
                            className="block rounded-full transition-[width,opacity,transform,background-color,box-shadow,filter] duration-300 ease-out will-change-[width,transform,opacity]"
                            style={{
                              width: dotWidth,
                              height: isActiveDot
                                ? 'clamp(0.34rem,0.5vw,0.42rem)'
                                : 'clamp(0.26rem,0.38vw,0.3rem)',
                              backgroundColor: isActiveDot
                                ? '#072b06'
                                : isNearbyDot
                                  ? 'rgba(7, 43, 6, 0.8)'
                                  : 'rgba(7, 43, 6, 0.34)',
                              opacity: dotOpacity,
                              filter: isActiveDot ? 'saturate(1.15)' : 'saturate(1)',
                              boxShadow: isActiveDot
                                ? '0 0 0 6px rgba(7, 43, 6, 0.08), 0 7px 18px rgba(7, 43, 6, 0.18)'
                                : isNearbyDot
                                  ? '0 0 0 3px rgba(7, 43, 6, 0.05)'
                                  : 'none',
                              transform: isActiveDot
                                ? 'translateY(-1px) scale(1.08)'
                                : 'scale(1)',
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextTopic}
                    aria-label="Next topic"
                    className="group flex h-[clamp(2.5rem,6vw,3rem)] w-[clamp(2.5rem,6vw,3rem)] items-center justify-center rounded-full border border-[#072b06]/15 bg-[linear-gradient(180deg,rgba(255,255,255,0.99)_0%,rgba(247,249,244,0.96)_100%)] text-[#072b06]/80 shadow-[0_8px_18px_rgba(7,43,6,0.07)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:text-[#072b06] hover:shadow-[0_12px_22px_rgba(7,43,6,0.12)] active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/20"
                  >
                    <svg
                      className="h-[clamp(0.95rem,2.2vw,1.1rem)] w-[clamp(0.95rem,2.2vw,1.1rem)] transition-transform duration-200 group-hover:translate-x-0.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <path
                        d="M9 6L15 12L9 18"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-0 opacity-10 pointer-events-none">
        <BottomWave />
      </div>
    </div>
  );
};

export default TopicSelectionScreen;
