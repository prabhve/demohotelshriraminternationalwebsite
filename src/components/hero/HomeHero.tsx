import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
} from 'motion/react';
import {
  ArrowRight,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Pause,
  Play,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { useResolvedMediaSrc } from '../../hooks/useResolvedMediaSrc';
import { useEffectiveReducedMotion } from '../../hooks/useEffectiveReducedMotion';
import { fetchResolvedMediaSrc } from '../../services/mediaResolver';
import { trackMonitoringEvent } from '../../services/monitoringService';
import type { HeroSlideConfig } from '../../types/admin';

interface HomeHeroProps {
  onOpenBooking?: () => void;
}

function HeroSlideMedia({
  slide,
  isPrimary,
  reduceMotion,
}: {
  slide: HeroSlideConfig;
  isPrimary: boolean;
  reduceMotion: boolean;
}) {
  const resolvedSrc = useResolvedMediaSrc(slide.src);
  const effectiveSrc = resolvedSrc || slide.src;

  if (slide.mediaType === 'video') {
    return (
      <video
        src={effectiveSrc}
        autoPlay={!reduceMotion}
        controls={reduceMotion}
        muted
        loop={!reduceMotion}
        playsInline
        preload="auto"
        style={{ objectPosition: slide.objectPosition || '50% 50%' }}
        className="block w-full h-full object-cover"
      />
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={slide.alt}
      width={slide.width || 1600}
      height={slide.height || 1000}
      sizes="100vw"
      loading="eager"
      decoding={isPrimary ? 'sync' : 'async'}
      fetchPriority={isPrimary ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      style={{ objectPosition: slide.objectPosition || '50% 35%' }}
      className="block w-full h-full object-cover"
    />
  );
}

export function HomeHero({ onOpenBooking }: HomeHeroProps) {
  const {
    images,
    homeCopy,
    heroSlideshow,
    hotelConfig,
    buildQuickWhatsAppUrl,
  } = useSiteContent();
  const reduceMotion = useEffectiveReducedMotion();
  const touchStartX = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(() => !heroSlideshow.autoPlay || reduceMotion);
  const [typedCount, setTypedCount] = useState(0);
  const [isDesktopParallax, setIsDesktopParallax] = useState(false);

  useEffect(() => {
    setPaused(!heroSlideshow.autoPlay || reduceMotion);
  }, [heroSlideshow.autoPlay, reduceMotion]);

  const heroSlides: HeroSlideConfig[] = useMemo(() => {
    const visibleConfigured = heroSlideshow.slides
      .filter((s) => s.visible !== false && s.src)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    if (visibleConfigured.length > 0) return visibleConfigured;

    return [
      {
        id: 'exterior',
        mediaType: 'image',
        src: images.facadeBanner.src,
        alt: images.facadeBanner.alt,
        label: images.facadeBanner.title || 'Exterior Facade',
        caption:
          images.facadeBanner.caption ||
          'Three-storey heritage frontage at Auri More, NH-75',
        objectPosition: '50% 24%',
        visible: true,
        sortOrder: 0,
        width: images.facadeBanner.width,
        height: images.facadeBanner.height,
      },
      {
        id: 'guest-room',
        mediaType: 'image',
        src: images.guestRoom.src,
        alt: images.guestRoom.alt,
        label: images.guestRoom.title || 'Furnished AC Double Room',
        caption:
          images.guestRoom.caption ||
          `${hotelConfig.property.totalRooms} air-conditioned guest rooms across three elevator-served floors`,
        objectPosition: '50% 50%',
        visible: true,
        sortOrder: 1,
        width: images.guestRoom.width,
        height: images.guestRoom.height,
      },
    ];
  }, [heroSlideshow.slides, hotelConfig.property.totalRooms, images]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(
      '(min-width: 1024px) and (hover: hover) and (pointer: fine)'
    );
    const update = () => setIsDesktopParallax(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const allowDesktopParallax = isDesktopParallax && !reduceMotion;
  const { scrollY } = useScroll();
  const bgParallaxY = useTransform(
    scrollY,
    [0, 850],
    ['0%', allowDesktopParallax ? '6%' : '0%']
  );

  const safeIndex = activeIndex % heroSlides.length;
  const currentSlide = heroSlides[safeIndex];
  const secondaryPhrase = homeCopy.heroSecondaryPhrase;
  const slideDurationMs = Math.max(2000, Math.min(20000, heroSlideshow.durationMs || 6500));

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % heroSlides.length);
  }, [heroSlides.length]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);

  useEffect(() => {
    if (paused || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % heroSlides.length);
    }, slideDurationMs);
    return () => window.clearInterval(timer);
  }, [paused, safeIndex, heroSlides.length, slideDurationMs]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const nextIdx = (safeIndex + 1) % heroSlides.length;
    const nextSlide = heroSlides[nextIdx];
    if (nextSlide.mediaType !== 'image') return;
    if (nextSlide.src.startsWith('media:')) {
      void fetchResolvedMediaSrc(nextSlide.src);
    } else {
      const preload = new Image();
      preload.src = nextSlide.src;
    }
  }, [safeIndex, heroSlides]);

  useEffect(() => {
    if (reduceMotion) {
      setTypedCount(secondaryPhrase.length);
      return;
    }
    if (typedCount >= secondaryPhrase.length) return;
    const timer = window.setTimeout(
      () => setTypedCount((c) => c + 1),
      typedCount === 0 ? 380 : 34
    );
    return () => window.clearTimeout(timer);
  }, [reduceMotion, secondaryPhrase.length, typedCount]);

  const whatsappHeroHref = buildQuickWhatsAppUrl(
    `I would like to enquire about room availability and current tariff at ${hotelConfig.name}, ${hotelConfig.address.locality}.`
  );

  const primaryCtaLabel = homeCopy.heroPrimaryCtaLabel || 'Explore Accommodation';
  const primaryCtaPath = homeCopy.heroPrimaryCtaPath || '/accommodation';
  const secondaryCtaLabel = homeCopy.heroSecondaryCtaLabel || 'Book Your Stay';

  const slideAnimation = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
      }
    : heroSlideshow.transition === 'slide'
      ? {
          initial: { opacity: 0, x: 40 },
          animate: { opacity: 1, x: 0 },
          exit: { opacity: 0, x: -24 },
          transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] as const },
        }
      : heroSlideshow.transition === 'crossfade'
        ? {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 },
            transition: { duration: 0.72, ease: [0.22, 1, 0.36, 1] as const },
          }
        : {
            initial: { opacity: 0, scale: 1.06 },
            animate: { opacity: 1, scale: 1.0 },
            exit: { opacity: 0 },
            transition: {
              opacity: { duration: 0.72, ease: [0.22, 1, 0.36, 1] as const },
              scale: { duration: slideDurationMs / 1000 + 0.7, ease: 'linear' as const },
            },
          };

  return (
    <section
      aria-label={`${hotelConfig.name} Showcase`}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        if (Math.abs(delta) > 48) {
          if (delta < 0) goNext();
          else goPrev();
        }
        touchStartX.current = null;
      }}
      className="relative min-h-[min(92svh,720px)] min-[415px]:min-h-[min(90svh,780px)] lg:min-h-[min(88svh,840px)] xl:min-h-[min(89svh,900px)] flex items-end bg-[#16201D] text-[#FCFAF6] overflow-hidden pt-20 sm:pt-24"
    >
      {/* Background Cinematic Slideshow */}
      <motion.div
        style={allowDesktopParallax ? { y: bgParallaxY } : undefined}
        className={
          allowDesktopParallax
            ? 'absolute inset-x-0 -top-[12%] -bottom-[12%] will-change-transform'
            : 'absolute inset-0'
        }
      >
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={currentSlide.id}
            initial={slideAnimation.initial}
            animate={slideAnimation.animate}
            exit={slideAnimation.exit}
            transition={slideAnimation.transition}
            className="absolute inset-0"
          >
            <HeroSlideMedia
              slide={currentSlide}
              isPrimary={safeIndex === 0}
              reduceMotion={reduceMotion}
            />
          </motion.div>
        </AnimatePresence>

        {/* Luxury Dark Gradient Scrims */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#16201D]/96 via-[#202D29]/58 to-[#16201D]/38"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#16201D]/90 via-[#202D29]/48 to-transparent"
          aria-hidden="true"
        />
      </motion.div>

      {/* Main Content Foreground */}
      <div className="relative z-10 sri-container pb-16 pt-6 min-[360px]:pb-[4.5rem] min-[360px]:pt-8 min-[415px]:pb-20 md:pb-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-end">
          <div className="lg:col-span-8 max-w-2xl">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="text-[11px] min-[360px]:text-xs sm:text-sm font-medium tracking-[0.14em] text-[#D6BE96] mb-2.5 sm:mb-3"
            >
              {homeCopy.heroKicker}
            </motion.p>

            <div className="overflow-hidden">
              <motion.h1
                initial={{ opacity: 0.01, y: '28%' }}
                animate={{ opacity: 1, y: '0%' }}
                transition={{ duration: 0.72, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="font-display sri-hero-title font-medium text-[#FCFAF6]"
              >
                {homeCopy.heroHeadline}
              </motion.h1>
            </div>

            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.75, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="w-20 h-[1px] bg-[#A88A5C]/80 origin-left mt-3.5 sm:mt-4"
            />

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, delay: 0.22 }}
              aria-label={secondaryPhrase}
              className="mt-3 sm:mt-3.5 font-accent italic text-lg min-[360px]:text-xl sm:text-2xl text-[#E7D4B3] min-h-[1.75rem]"
            >
              <span aria-hidden="true">
                {secondaryPhrase.slice(0, reduceMotion ? secondaryPhrase.length : typedCount)}
                {!reduceMotion && typedCount < secondaryPhrase.length && (
                  <span className="inline-block w-[1.5px] h-4 sm:h-5 bg-[#A88A5C] ml-1 align-middle animate-pulse" />
                )}
              </span>
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="mt-2.5 sm:mt-3.5 text-[13.5px] min-[360px]:text-[15px] sm:text-lg text-[#FCFAF6]/88 leading-relaxed max-w-xl"
            >
              {homeCopy.heroDescription}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="mt-5 sm:mt-7 grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3.5"
            >
              <Link
                to={currentSlide.ctaPath || primaryCtaPath}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2.5 px-5 sm:px-7 min-h-[46px] py-3 bg-[#A88A5C] text-[#FCFAF6] text-sm font-medium tracking-wide hover:bg-[#94774A] active:scale-[0.985] transition-all group text-center whitespace-nowrap"
              >
                <span>{currentSlide.ctaLabel || primaryCtaLabel}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-1 shrink-0" />
              </Link>

              {onOpenBooking ? (
                <button
                  type="button"
                  onClick={onOpenBooking}
                  className="inline-flex items-center justify-center gap-1.5 min-[360px]:gap-2 px-3 min-[360px]:px-4 sm:px-6 min-h-[46px] py-2.5 bg-[#FCFAF6] text-[#202D29] text-[13px] min-[360px]:text-sm font-medium tracking-wide hover:bg-[#F2EEE5] active:scale-[0.985] transition-all cursor-pointer text-center whitespace-nowrap"
                >
                  <CalendarCheck className="w-4 h-4 text-[#8C7046] shrink-0" />
                  <span>{secondaryCtaLabel}</span>
                </button>
              ) : (
                <Link
                  to="/contact?type=room#enquiry-desk"
                  className="inline-flex items-center justify-center gap-1.5 min-[360px]:gap-2 px-3 min-[360px]:px-4 sm:px-6 min-h-[46px] py-2.5 bg-[#FCFAF6] text-[#202D29] text-[13px] min-[360px]:text-sm font-medium tracking-wide hover:bg-[#F2EEE5] active:scale-[0.985] transition-all text-center whitespace-nowrap"
                >
                  <CalendarCheck className="w-4 h-4 text-[#8C7046] shrink-0" />
                  <span>{secondaryCtaLabel}</span>
                </Link>
              )}

              <a
                href={whatsappHeroHref}
                onClick={() => void trackMonitoringEvent('whatsapp_click', '/', 'hero-whatsapp')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-[360px]:gap-2 px-3 min-[360px]:px-4 sm:px-6 min-h-[46px] py-2.5 bg-[#202D29]/80 border border-[#FCFAF6]/35 text-[#FCFAF6] text-[13px] min-[360px]:text-sm font-medium tracking-wide hover:bg-[#202D29] hover:border-[#D6BE96] active:scale-[0.985] transition-all text-center whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#D6BE96] shrink-0" />
                <span>WhatsApp</span>
              </a>
            </motion.div>
          </div>

          {/* Slideshow Controls & Active Slide Caption */}
          <div className="lg:col-span-4 flex flex-col gap-2.5 sm:gap-4 pt-3.5 sm:pt-0 border-t border-[#FCFAF6]/14 lg:border-t-0">
            <div className="flex items-end justify-between gap-3 sm:flex-col sm:items-end">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentSlide.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  className="sm:text-right min-w-0 max-w-xs"
                >
                  <p className="text-[11.5px] min-[360px]:text-xs text-[#D6BE96] tabular-nums leading-snug">
                    {String(safeIndex + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')} · {currentSlide.label}
                  </p>
                  <p className="hidden sm:block text-xs text-[#FCFAF6]/78 mt-1 leading-relaxed">
                    {currentSlide.caption}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous property slide"
                  className="w-10 h-10 inline-flex items-center justify-center border border-[#FCFAF6]/25 bg-[#16201D]/65 text-[#FCFAF6] hover:border-[#D6BE96] hover:bg-[#202D29] active:scale-95 transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
                  aria-pressed={paused}
                  className="w-10 h-10 inline-flex items-center justify-center border border-[#FCFAF6]/25 bg-[#16201D]/65 text-[#FCFAF6] hover:border-[#D6BE96] hover:bg-[#202D29] active:scale-95 transition-all cursor-pointer"
                >
                  {paused ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next property slide"
                  className="w-10 h-10 inline-flex items-center justify-center border border-[#FCFAF6]/25 bg-[#16201D]/65 text-[#FCFAF6] hover:border-[#D6BE96] hover:bg-[#202D29] active:scale-95 transition-all cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {heroSlides.length > 1 && (
              <div
                role="tablist"
                aria-label="Hero showcase slides"
                className="flex items-center gap-2 w-full sm:w-[240px] lg:w-[260px] sm:self-end"
              >
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`View ${slide.label}`}
                      onClick={() => setActiveIndex(idx)}
                      className="relative flex-1 h-7 flex items-center cursor-pointer group"
                    >
                      <span className="w-full h-[2.5px] bg-[#FCFAF6]/28 overflow-hidden block">
                        {isActive && (
                          <motion.span
                            key={`${slide.id}-${paused ? 'paused' : 'run'}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{
                              duration: paused ? 0.01 : slideDurationMs / 1000,
                              ease: 'linear',
                            }}
                            className="block h-full w-full bg-[#A88A5C] origin-left"
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
