// src/screens/SubjectSelectionScreen.jsx
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { getDocs } from "firebase/firestore";
import BottomWave from "../components/BottomWave";
import { appSubjectsCollection } from "../services/firestorePaths";

import MathIcon from "../assets/ic_math.png";
import EnglishIcon from "../assets/ic_language.png";
import LogicIcon from "../assets/ic_brain.png";
import GeneralIcon from "../assets/ic_gen_info.png";
import ScienceIcon from "../assets/ic_science.png";
import DefaultIcon from "../assets/ic_book.png";
import DictionaryIcon from "../assets/ic_dictionary.png";

const iconMap = {
  Calculator: MathIcon,
  BookOpen: EnglishIcon,
  Puzzle: LogicIcon,
  Globe: GeneralIcon,
  FlaskConical: ScienceIcon,
  Book: DefaultIcon,
  BookA: DictionaryIcon,
};

const isNonNegativeNumber = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const formatSubjectTitle = (title) =>
  String(title || "")
    .replace(/\s*\([^)]*\)\s*/g, "")
    .trim();

const getIconNameForSubject = (title) => {
  const lower = String(title || "").toLowerCase();

  if (
    lower.includes("math") ||
    lower.includes("numerical") ||
    lower.includes("quantitative") ||
    lower.includes("arithmetic") ||
    lower.includes("algebra")
  ) {
    return "Calculator";
  }

  if (
    lower.includes("language") ||
    lower.includes("english") ||
    lower.includes("grammar") ||
    lower.includes("vocabulary")
  ) {
    return "BookOpen";
  }

  if (
    lower.includes("logic") ||
    lower.includes("reasoning") ||
    lower.includes("analytical")
  ) {
    return "Puzzle";
  }

  if (
    lower.includes("general") ||
    lower.includes("information") ||
    lower.includes("current") ||
    lower.includes("affairs")
  ) {
    return "Globe";
  }

  if (
    lower.includes("science") ||
    lower.includes("biology") ||
    lower.includes("chemistry") ||
    lower.includes("physics")
  ) {
    return "FlaskConical";
  }

  if (
    lower.includes("dictionary") ||
    lower.includes("word") ||
    lower.includes("idioms")
  ) {
    return "BookA";
  }

  return "Book";
};

const getSubjectIconKey = (data, fallbackTitle) => {
  if (data?.iconKey) return data.iconKey;
  if (data?.iconName) return data.iconName;
  if (data?.icon) return data.icon;

  return getIconNameForSubject(data?.title || fallbackTitle);
};

const pageShellClasses =
  "relative isolate flex h-[calc(100dvh-4.25rem)] max-h-[calc(100dvh-4.25rem)] flex-col overflow-hidden bg-[#FAF9F6]";
const mainShellClasses =
  "relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden mx-auto w-full max-w-7xl px-[clamp(1rem,3vw,2rem)]";
const sectionCardClasses =
  "rounded-3xl border border-gray-300 bg-white shadow-sm";
const focusRingClasses =
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ca9833]/25";
const subtleTransitionClasses = "transition-all duration-300";
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const createCarouselSubjects = (items) => {
  if (!items.length) return [];

  return [...items, ...items, ...items];
};

const getNormalizedIndex = (index, length) => {
  if (!length) return 0;

  return ((index % length) + length) % length;
};

const fetchSubjects = async () => {
  try {
    const snapshot = await getDocs(appSubjectsCollection());

    const subjectsList = snapshot.docs.map((subjectDoc) => {
      const data = subjectDoc.data() || {};
      const title = data.title || subjectDoc.id;
      const iconKey = getSubjectIconKey(data, title);
      // The student app trusts subject metadata for performance.
      // Admin/backend must maintain hasQuestions and readyTopicsCount.
      const hasQuestions = data.hasQuestions === true;
      const readyTopicsCount = isNonNegativeNumber(data.readyTopicsCount)
        ? data.readyTopicsCount
        : 0;

      return {
        id: subjectDoc.id,
        title,
        readyTopicsCount,
        hasQuestions,
        iconKey,
        iconName: iconKey,
        icon: data.icon || null,
      };
    });

    return subjectsList.sort((a, b) => a.title.localeCompare(b.title));
  } catch (err) {
    console.error("Failed to fetch subjects:", err);
    throw err;
  }
};

const SubjectSelectionScreen = () => {
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState([]);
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

  const carouselSubjects = useMemo(
    () => createCarouselSubjects(subjects),
    [subjects],
  );
  const subjectCount = subjects.length;
  const middleCopyStartIndex = subjectCount;
  const initialCarouselIndex = subjectCount ? middleCopyStartIndex : 0;

  const isMiddleCopyIndex = useCallback(
    (index) => index >= subjectCount && index < subjectCount * 2,
    [subjectCount],
  );

  const getMiddleCopyIndex = useCallback(
    (index) => middleCopyStartIndex + getNormalizedIndex(index, subjectCount),
    [middleCopyStartIndex, subjectCount],
  );

  const scrollToCarouselIndex = useCallback(
    (index, behavior = "smooth", shouldFocus = false) => {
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

      if (shouldFocus && typeof target.focus === "function") {
        window.requestAnimationFrame(() => {
          target.focus({ preventScroll: true });
        });
      }
    },
    [],
  );

  const recenterToMiddleCopy = useCallback(
    (index) => {
      if (!subjectCount) return;

      const targetIndex = getMiddleCopyIndex(index);

      if (targetIndex === index) return;

      recenterLockRef.current = true;
      scrollToCarouselIndex(targetIndex, "auto");

      if (recenterTimeoutRef.current) {
        window.clearTimeout(recenterTimeoutRef.current);
      }

      recenterTimeoutRef.current = window.setTimeout(() => {
        recenterLockRef.current = false;
        recenterTimeoutRef.current = 0;
      }, 50);
    },
    [getMiddleCopyIndex, scrollToCarouselIndex, subjectCount],
  );

  const syncActiveSlide = useCallback(() => {
    const container = carouselRef.current;

    if (!container || !carouselSubjects.length) return;

    const containerCenter = container.scrollLeft + container.clientWidth / 2;

    let bestIndex = activeIndexRef.current;
    let bestDistance = Number.POSITIVE_INFINITY;
    let leftNeighbor = null;
    let rightNeighbor = null;

    for (let index = 0; index < carouselSubjects.length; index += 1) {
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
  }, [carouselSubjects.length]);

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
      if (!subjectCount) return;

      const currentSubjectIndex = getNormalizedIndex(
        activeIndexRef.current,
        subjectCount,
      );
      let nextSubjectIndex = null;

      switch (event.key) {
        case "ArrowLeft":
          nextSubjectIndex = currentSubjectIndex - 1;
          break;
        case "ArrowRight":
          nextSubjectIndex = currentSubjectIndex + 1;
          break;
        case "Home":
          nextSubjectIndex = 0;
          break;
        case "End":
          nextSubjectIndex = subjectCount - 1;
          break;
        default:
          return;
      }

      event.preventDefault();
      scrollToCarouselIndex(
        getMiddleCopyIndex(nextSubjectIndex),
        "smooth",
        true,
      );
    },
    [getMiddleCopyIndex, scrollToCarouselIndex, subjectCount],
  );

  const handleCardFocus = useCallback(
    (index) => {
      if (activeIndexRef.current === index) return;

      activeIndexRef.current = index;
      setActiveCarouselIndex(index);
      scrollToCarouselIndex(index, "smooth");
    },
    [scrollToCarouselIndex],
  );

  const handlePreviousSubject = useCallback(() => {
    if (!subjectCount) return;

    const currentSubjectIndex = getNormalizedIndex(
      activeIndexRef.current,
      subjectCount,
    );
    const previousSubjectIndex = getNormalizedIndex(
      currentSubjectIndex - 1,
      subjectCount,
    );

    scrollToCarouselIndex(
      getMiddleCopyIndex(previousSubjectIndex),
      "smooth",
      true,
    );
  }, [getMiddleCopyIndex, scrollToCarouselIndex, subjectCount]);

  const handleNextSubject = useCallback(() => {
    if (!subjectCount) return;

    const currentSubjectIndex = getNormalizedIndex(
      activeIndexRef.current,
      subjectCount,
    );
    const nextSubjectIndex = getNormalizedIndex(
      currentSubjectIndex + 1,
      subjectCount,
    );

    scrollToCarouselIndex(getMiddleCopyIndex(nextSubjectIndex), "smooth", true);
  }, [getMiddleCopyIndex, scrollToCarouselIndex, subjectCount]);

  useEffect(() => {
    window.scrollTo(0, 0);

    let isMounted = true;

    const loadSubjects = async () => {
      try {
        setLoading(true);
        setError(null);

        const data = await fetchSubjects();
        if (isMounted) setSubjects(data);
      } catch (err) {
        if (isMounted) {
          console.error("Error loading subjects:", err);
          setError(
            "Failed to load subjects. Please check your connection and try again.",
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadSubjects();

    return () => {
      isMounted = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    if (!subjectCount) return undefined;

    visualIndexRef.current = initialCarouselIndex;
    setCarouselVisualIndex(initialCarouselIndex);

    const frame = window.requestAnimationFrame(() => {
      scrollToCarouselIndex(initialCarouselIndex, "auto");
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [initialCarouselIndex, scrollToCarouselIndex, subjectCount]);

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

  const handleRetry = () => {
    setRefreshKey((key) => key + 1);
  };

  if (loading) {
    return (
      <div
        className={`${pageShellClasses} items-center justify-center px-[clamp(1rem,3vw,1.5rem)] text-center`}
      >
      <div
          className={`flex w-full max-w-[min(24rem,92vw)] flex-col items-center gap-[clamp(0.75rem,2vw,1rem)] ${sectionCardClasses} px-[clamp(1.5rem,4vw,2.5rem)]`}
          role="status"
          aria-live="polite"
        >
          <div
            className="h-[clamp(2.75rem,7vw,3.25rem)] w-[clamp(2.75rem,7vw,3.25rem)] animate-spin rounded-full border border-[#ca9833]/25 border-t-[#072b06]"
            style={{ borderWidth: "clamp(3px,0.5vw,4px)" }}
            aria-hidden="true"
          />
          <p className="text-[clamp(0.9rem,2vw,1rem)] text-[#072b06] font-black font-body uppercase tracking-[0.18em]">
            Loading Subjects
          </p>
          <p className="max-w-[min(20rem,80vw)] text-[clamp(0.875rem,1.8vw,1rem)] text-gray-500 font-medium font-body leading-relaxed">
            Fetching available subjects from the BRAINS App 2 catalog.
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
      <div
        className={`${pageShellClasses} flex-col items-center justify-center px-[clamp(1rem,3vw,1.5rem)] text-center`}
      >
        <div
          className={`${sectionCardClasses} w-full max-w-[min(30rem,92vw)] px-[clamp(1.5rem,4vw,2.5rem)]`}
          role="alert"
          aria-live="assertive"
        >
          <p className="text-[clamp(1.1rem,2.6vw,1.35rem)] leading-snug text-[#072b06] font-black font-body">
            {error}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className={`px-[clamp(1.5rem,4vw,2.5rem)] bg-[#072b06] text-white font-black font-body uppercase tracking-widest rounded-full shadow-lg hover:bg-[#203b05] active:scale-95 ${subtleTransitionClasses} ${focusRingClasses}`}
          >
            Retry Connection
          </button>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-0 opacity-30 pointer-events-none">
          <BottomWave />
        </div>
      </div>
    );
  }

  const activeSubjectIndex =
    subjectCount > 0
      ? getNormalizedIndex(activeCarouselIndex, subjectCount)
      : 0;
  const paginationIndices = Array.from(
    { length: subjectCount },
    (_, index) => index,
  );

  return (
    <div className={`${pageShellClasses} flex-col font-sans`}>
      <main className={mainShellClasses}>
        <header className="">
          <h1 className="pt-6 text-center text-[clamp(1.75rem,4vw,2.5rem)] text-[#072b06] font-black font-heading tracking-[0.02em] uppercase">
            Subjects
          </h1>
          <div className="mx-auto h-[clamp(0.25rem,0.45vw,0.375rem)] w-[clamp(4.5rem,12vw,6.5rem)] rounded-full bg-[#ca9833]" />
        </header>

        {subjects.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-gray-300 bg-white px-[clamp(1.25rem,4vw,2rem)] shadow-sm"
            role="status"
            aria-live="polite"
          >
            <img
              src={DefaultIcon}
              alt="Empty state icon"
              className="h-[clamp(3.5rem,7vw,4rem)] w-[clamp(3.5rem,7vw,4rem)] opacity-30"
            />
            <p className="text-center text-[clamp(1rem,2.2vw,1.125rem)] font-bold font-body uppercase tracking-tight text-[#072b06]">
              No subjects available yet.
            </p>
          </div>
        ) : (
          <div className="mt-13 overflow-hidden">
          <div className="relative">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2">
              <div className="mx-auto h-56 max-w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(202,152,51,0.18)_0%,rgba(202,152,51,0.04)_40%,rgba(202,152,51,0)_75%)] blur-3xl" />
            </div>

            <div
              ref={carouselRef}
              role="region"
              aria-roledescription="carousel"
              aria-label="Subject carousel"
              aria-describedby="subject-carousel-hint"
              tabIndex={0}
              onScroll={handleCarouselScroll}
              onKeyDown={handleCarouselKeyDown}
              style={{
                scrollPaddingInline: "calc(50% - clamp(10rem, 28vw, 14rem))",
                perspective: "clamp(1000px, 160vw, 1600px)",
              }}
              className="relative flex gap-[clamp(0.65rem,1.6vw,0.9rem)] overflow-x-auto overflow-y-visible px-[clamp(1rem,6vw,4rem)] snap-x snap-mandatory touch-pan-x select-none focus-visible:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {carouselSubjects.map((subject, index) => {
                const iconSrc =
                  iconMap[subject.iconKey] ||
                  iconMap[subject.iconName] ||
                  iconMap[subject.icon] ||
                  DefaultIcon;
                const cleanTitle = formatSubjectTitle(subject.title);
                const isReady = subject.hasQuestions;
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
                const brightness = isActive
                  ? 1
                  : clamp(0.98 + progress * 0.03, 0.98, 1);
                const cardTransform = `translate3d(${translateX}, ${translateY}, 0) rotateY(${rotateY}) scale(${scale})`;
                const cardShellClasses = `group relative flex h-full min-h-[clamp(15.75rem,30vh,22rem)] w-full flex-col items-center justify-center gap-[clamp(0.95rem,2.2vw,1.2rem)] rounded-[clamp(2rem,5vw,2.5rem)] border bg-[linear-gradient(180deg,rgba(255,255,255,0.98)_0%,rgba(252,250,244,0.96)_100%)] px-[clamp(1.15rem,3vw,1.55rem)] text-center shadow-[0_6px_16px_rgba(0,0,0,0.05)] backdrop-blur-sm ${subtleTransitionClasses} ${focusRingClasses} ${
                  isReady ? "cursor-pointer" : "cursor-not-allowed"
                } ${isActive ? "border-[#072b06] shadow-[0_10px_24px_rgba(7,43,6,0.10)]" : "border-[#072b06]/30"} ${
                  isReady
                    ? "hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(7,43,6,0.10)] active:scale-[0.98]"
                    : "opacity-75"
                }`;

                const cardInner = (
                  <>
                    <div className="mb-[clamp(1.35rem,3vw,1.65rem)] rounded-[1.15rem] border border-[#072b06]/10 bg-white p-[clamp(0.7rem,1.7vw,0.95rem)] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_6px_rgba(7,43,6,0.04)] transition-colors duration-300 group-hover:bg-[#ca9833]/10 group-hover:border-[#ca9833]/20">
                      <img
                        src={iconSrc}
                        alt=""
                        aria-hidden="true"
                        className="h-[clamp(3.25rem,7vw,3.5rem)] w-[clamp(3.25rem,7vw,3.5rem)] object-contain transition-all duration-300 group-hover:scale-110 group-hover:brightness-110"
                      />
                    </div>

                    <h3 className="text-[clamp(0.95rem,2vw,1.125rem)] font-black uppercase leading-[1.05] tracking-[0.12em] text-[#072b06] font-heading">
                      {cleanTitle}
                    </h3>

                    <div
                      className={`inline-flex items-center rounded-full px-[clamp(0.8rem,2vw,1rem)] py-[clamp(0.25rem,0.6vw,0.35rem)] text-[clamp(0.625rem,1.2vw,0.75rem)] font-black uppercase tracking-[0.14em] transition-colors ${
                        isReady
                          ? "bg-[#072b06] text-white group-hover:bg-[#ca9833] group-hover:text-[#072b06]"
                          : "bg-gray-300 text-gray-500"
                      }`}
                    >
                      <span style={{ letterSpacing: "2px" }}>
                        {isReady ? (
                          subject.readyTopicsCount > 0 ? (
                            <>
                              <span className="font-mono">
                                {subject.readyTopicsCount}
                              </span>{" "}
                              {subject.readyTopicsCount === 1
                                ? "Topic"
                                : "Topics"}
                            </>
                          ) : (
                            "Ready"
                          )
                        ) : (
                          "Under Development"
                        )}
                      </span>
                    </div>
                  </>
                );

                return (
                  <div
                    key={`${subject.id}-${index}`}
                    ref={(node) => {
                      slideRefs.current[index] = node;
                    }}
                    aria-hidden={!isMiddleCopy}
                    className="relative flex-none snap-center snap-always basis-[clamp(15.25rem,66vw,23rem)] will-change-transform"
                    style={{
                      opacity,
                      zIndex,
                      transform: cardTransform,
                      transformOrigin: "center center",
                      transition:
                        "transform 640ms cubic-bezier(0.16, 1, 0.3, 1), opacity 240ms ease, filter 240ms ease",
                      pointerEvents: isMiddleCopy ? "auto" : "none",
                      filter: `saturate(${isActive ? 1 : 0.95}) brightness(${brightness})`,
                    }}
                  >
                    {isMiddleCopy ? (
                      <button
                        type="button"
                        disabled={!isReady}
                        onClick={() =>
                          navigate(`/topics/${encodeURIComponent(subject.id)}`)
                        }
                        onFocus={() => handleCardFocus(index)}
                        aria-current={isActive ? "true" : undefined}
                        aria-disabled={!isReady}
                        aria-label={
                          isReady
                            ? `Open ${cleanTitle}`
                            : `${cleanTitle} is under development`
                        }
                        style={{ WebkitTapHighlightColor: "transparent" }}
                        className={cardShellClasses}
                      >
                        {cardInner}
                      </button>
                    ) : (
                      <div
                        role="presentation"
                        className={`${cardShellClasses} pointer-events-none`}
                      >
                        {cardInner}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {subjectCount > 1 && (
              <div className="mt-13 mb-15 flex items-center justify-center gap-[clamp(1.25rem,3vw,2.5rem)]">
                <button
                  type="button"
                  onClick={handlePreviousSubject}
                  aria-label="Previous subject"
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
                      {paginationIndices.map((subjectIndex) => {
                        const distance = Math.abs(
                          subjectIndex - activeSubjectIndex,
                        );
                        const isActiveDot = subjectIndex === activeSubjectIndex;
                        const isNearbyDot = distance === 1;
                          const dotWidth = isActiveDot
                          ? "clamp(2.1rem,5vw,2.65rem)"
                            : isNearbyDot
                            ? "clamp(1.05rem,2.8vw,1.25rem)"
                            : "clamp(0.5rem,1.1vw,0.6rem)";
                        const dotOpacity = isActiveDot
                          ? 1
                          : isNearbyDot
                            ? 0.88
                            : 0.65;

                        return (
                          <span
                            key={`pagination-dot-${subjectIndex}`}
                            aria-hidden="true"
                            className="block rounded-full transition-[width,opacity,transform,background-color,box-shadow,filter] duration-300 ease-out will-change-[width,transform,opacity]"
                            style={{
                              width: dotWidth,
                              height: isActiveDot
                                ? "clamp(0.34rem,0.5vw,0.42rem)"
                                : "clamp(0.26rem,0.38vw,0.3rem)",
                              backgroundColor: isActiveDot
                                ? "#072b06"
                                : isNearbyDot
                                  ? "rgba(7, 43, 6, 0.8)"
                                  : "rgba(7, 43, 6, 0.34)",
                              opacity: dotOpacity,
                              filter: isActiveDot
                                ? "saturate(1.15)"
                                : "saturate(1)",
                              boxShadow: isActiveDot
                                ? "0 0 0 6px rgba(7, 43, 6, 0.08), 0 7px 18px rgba(7, 43, 6, 0.18)"
                                : isNearbyDot
                                  ? "0 0 0 3px rgba(7, 43, 6, 0.05)"
                                : "none",
                              transform: isActiveDot
                                ? "translateY(-1px) scale(1.08)"
                                : "scale(1)",
                            }}
                          />
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleNextSubject}
                  aria-label="Next subject"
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

export default SubjectSelectionScreen;
