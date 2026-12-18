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
import { fetchResolvedMediaSrc } from '../../services/mediaResolver';
import { trackMonitoringEvent } from '../../services/monitoringService';

interface HeroSlide {
  id: string;
  src: string;
  alt: string;
  label: string;
  caption: string;
  objectPosition: string;
  width: number;
  height: number;
}

const SLIDE_DURATION_MS = 3000;

interface HomeHeroProps {
  onOpenBooking?: () => void;
}

function HeroSlideImage({
  slide,
  isPrimary,
}: {
  slide: HeroSlide;
  isPrimary: boolean;
}) {
  const resolvedSrc = useResolvedMediaSrc(slide.src);

  return (
    <img
      src={resolvedSrc || slide.src}
      alt={slide.alt}
      width={slide.width}
      height={slide.height}
      sizes="100vw"
      loading="eager"
      decoding={isPrimary ? 'sync' : 'async'}
      fetchPriority={isPrimary ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      className={`block w-full h-full object-cover ${slide.objectPosition}`}
    />
  );
}

export function HomeHero({ onOpenBooking }: HomeHeroProps) {
  const { images, homeCopy, hotelConfig, buildQuickWhatsAppUrl } = useSiteContent();
  const touchStartX = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [typedCount, setTypedCount] = useState(0);

  const [isDesktopParallax, setIsDesktopParallax] = useState(false);

  const heroSlides: HeroSlide[] = useMemo(
    () => [
      {
        id: 'exterior',
        src: images.facadeBanner.src,
        alt: images.facadeBanner.alt,
        label: images.facadeBanner.title || 'Exterior Facade',
        caption: images.facadeBanner.caption || 'Three-storey heritage frontage at Auri More, NH-75',
        objectPosition: 'object-[50%_20%] sm:object-[center_26%]',
        width: images.facadeBanner.width,
        height: images.facadeBanner.height,
      },
      {
        id: 'guest-room',
        src: images.guestRoom.src,
        alt: images.guestRoom.alt,
        label: images.guestRoom.title || 'Furnished AC Double Room',
        caption: images.guestRoom.caption || `${hotelConfig.property.totalRooms} air-conditioned guest rooms across three elevator-served floors`,
        objectPosition: 'object-[55%_50%] sm:object-center',
        width: images.guestRoom.width,
        height: images.guestRoom.height,
      },
      {
        id: 'platinum-cafe',
        src: images.platinumCafe.src,
        alt: images.platinumCafe.alt,
        label: images.platinumCafe.title || 'Platinum Cafe',
        caption: images.platinumCafe.caption || 'Ground-floor arrival portico and cafe frontage along NH-75',
        objectPosition: 'object-[50%_45%] sm:object-center',
        width: images.platinumCafe.width,
        height: images.platinumCafe.height,
      },
      {
        id: 'hills-bar-lounge',
        src: images.hillsBarLounge.src,
        alt: images.hillsBarLounge.alt,
        label: images.hillsBarLounge.title || 'Hills Bar & Lounge',
        caption: images.hillsBarLounge.caption || 'Dedicated indoor lounge and bar counter for quiet evening relaxation',
        objectPosition: 'object-[52%_45%] sm:object-center',
        width: images.hillsBarLounge.width,
        height: images.hillsBarLounge.height,
      },
      {
        id: 'banquet-hall',
        src: images.banquetHall.src,
        alt: images.banquetHall.alt,
        label: images.banquetHall.title || 'Banquet & Conference Hall',
        caption: images.banquetHall.caption || 'Indoor air-conditioned venue with raised stage for celebrations and meetings',
        objectPosition: 'object-[50%_45%] sm:object-center',
        width: images.banquetHall.width,
        height: images.banquetHall.height,
      },
      {
        id: 'arrival-forecourt',
        src: images.gateEntrance.src,
        alt: images.gateEntrance.alt,
        label: images.gateEntrance.title || 'Main Gate & Arrival',
        caption: images.gateEntrance.caption || 'Direct NH-75 access and on-site parking at Auri More, Anpara',
        objectPosition: 'object-[50%_30%] sm:object-[center_35%]',
        width: images.gateEntrance.width,
        height: images.gateEntrance.height,
      },
    ],
    [hotelConfig.property.totalRooms, images]
  );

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

  // Window-based scroll parallax (desktop fine-pointer only) — zero top/bottom gap on mobile
  const { scrollY } = useScroll();
  const bgParallaxY = useTransform(
    scrollY,
    [0, 850],
    ['0%', isDesktopParallax ? '6%' : '0%']
  );

  const currentSlide = heroSlides[activeIndex % heroSlides.length];
  const secondaryPhrase = homeCopy.heroSecondaryPhrase;

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % heroSlides.length);
  }, [heroSlides.length]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);

  // Auto-advance slideshow every 3 seconds unless explicitly paused by user
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % heroSlides.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, activeIndex, heroSlides.length]);

  // Progressive preloading of next slide for seamless crossfade
  useEffect(() => {
    const nextIdx = (activeIndex + 1) % heroSlides.length;
    const nextSrc = heroSlides[nextIdx].src;
    if (nextSrc.startsWith('media:')) {
      void fetchResolvedMediaSrc(nextSrc);
    } else {
      const preload = new Image();
      preload.src = nextSrc;
    }
  }, [activeIndex, heroSlides]);

  // Smooth one-time character reveal for secondary accent phrase
  useEffect(() => {
    if (typedCount >= secondaryPhrase.length) return;
    const timer = window.setTimeout(
      () => setTypedCount((c) => c + 1),
      typedCount === 0 ? 380 : 34
    );
    return () => window.clearTimeout(timer);
  }, [secondaryPhrase.length, typedCount]);

  const whatsappHeroHref = buildQuickWhatsAppUrl(
    `I would like to enquire about room availability and current tariff at ${hotelConfig.name}, ${hotelConfig.address.locality}.`
  );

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
      {/* Background Cinematic Slideshow with Ken Burns Motion & Scroll Depth */}
      <motion.div
        style={isDesktopParallax ? { y: bgParallaxY } : undefined}
        className={
          isDesktopParallax
            ? 'absolute inset-x-0 -top-[12%] -bottom-[12%] will-change-transform'
            : 'absolute inset-0'
        }
      >
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1.0 }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 0.72, ease: [0.22, 1, 0.36, 1] },
              scale: { duration: SLIDE_DURATION_MS / 1000 + 0.7, ease: 'linear' },
            }}
            className="absolute inset-0"
          >
            <HeroSlideImage slide={currentSlide} isPrimary={activeIndex === 0} />
          </motion.div>
        </AnimatePresence>

        {/* Measured Luxury Dark Gradient Scrims for WCAG AA Contrast across Portrait & Landscape */}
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

            {/* Masked Hero Headline Reveal */}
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

            {/* Subtle bronze hairline accent */}
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.75, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="w-20 h-[1px] bg-[#A88A5C]/80 origin-left mt-3.5 sm:mt-4"
            />

            {/* Subtle character-reveal secondary phrase */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, delay: 0.22 }}
              aria-label={secondaryPhrase}
              className="mt-3 sm:mt-3.5 font-accent italic text-lg min-[360px]:text-xl sm:text-2xl text-[#E7D4B3] min-h-[1.75rem]"
            >
              <span aria-hidden="true">
                {secondaryPhrase.slice(0, typedCount)}
                {typedCount < secondaryPhrase.length && (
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

            {/* Three-Level Mobile & Desktop Responsive Action Cluster */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="mt-5 sm:mt-7 grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3.5"
            >
              <Link
                to="/accommodation"
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2.5 px-5 sm:px-7 min-h-[46px] py-3 bg-[#A88A5C] text-[#FCFAF6] text-sm font-medium tracking-wide hover:bg-[#94774A] active:scale-[0.985] transition-all group text-center whitespace-nowrap"
              >
                <span>Explore Accommodation</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-1 shrink-0" />
              </Link>

              {onOpenBooking ? (
                <button
                  type="button"
                  onClick={onOpenBooking}
                  className="inline-flex items-center justify-center gap-1.5 min-[360px]:gap-2 px-3 min-[360px]:px-4 sm:px-6 min-h-[46px] py-2.5 bg-[#FCFAF6] text-[#202D29] text-[13px] min-[360px]:text-sm font-medium tracking-wide hover:bg-[#F2EEE5] active:scale-[0.985] transition-all cursor-pointer text-center whitespace-nowrap"
                >
                  <CalendarCheck className="w-4 h-4 text-[#8C7046] shrink-0" />
                  <span>Book Your Stay</span>
                </button>
              ) : (
                <Link
                  to="/contact?type=room#enquiry-desk"
                  className="inline-flex items-center justify-center gap-1.5 min-[360px]:gap-2 px-3 min-[360px]:px-4 sm:px-6 min-h-[46px] py-2.5 bg-[#FCFAF6] text-[#202D29] text-[13px] min-[360px]:text-sm font-medium tracking-wide hover:bg-[#F2EEE5] active:scale-[0.985] transition-all text-center whitespace-nowrap"
                >
                  <CalendarCheck className="w-4 h-4 text-[#8C7046] shrink-0" />
                  <span>Book Your Stay</span>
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

          {/* Slideshow Controls & Active Photograph Caption */}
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
                    0{activeIndex + 1} / 0{heroSlides.length} · {currentSlide.label}
                  </p>
                  <p className="hidden sm:block text-xs text-[#FCFAF6]/78 mt-1 leading-relaxed">
                    {currentSlide.caption}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Touch-Friendly Controls Row: Prev, Pause/Resume, Next */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous property photograph"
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
                  aria-label="Next property photograph"
                  className="w-10 h-10 inline-flex items-center justify-center border border-[#FCFAF6]/25 bg-[#16201D]/65 text-[#FCFAF6] hover:border-[#D6BE96] hover:bg-[#202D29] active:scale-95 transition-all cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Slide Progress Indicators */}
            <div
              role="tablist"
              aria-label="Hero showcase slides"
              className="flex items-center gap-2 w-full sm:w-[240px] lg:w-[260px] sm:self-end"
            >
              {heroSlides.map((slide, idx) => {
                const isActive = idx === activeIndex;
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
                            duration: paused ? 0.01 : SLIDE_DURATION_MS / 1000,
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
          </div>
        </div>
      </div>
    </section>
  );
}
