import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useResolvedMediaSrc } from '../../hooks/useResolvedMediaSrc';
import { useEffectiveReducedMotion } from '../../hooks/useEffectiveReducedMotion';
import type { HotelImageAsset } from '../../types/hotel';

interface GalleryLightboxProps {
  items: HotelImageAsset[];
  activeIndex: number;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

export function GalleryLightbox({
  items,
  activeIndex,
  onClose,
  onNavigate,
}: GalleryLightboxProps) {
  const reduceMotion = useEffectiveReducedMotion();
  const [zoomed, setZoomed] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const current = items[activeIndex];
  const resolvedSrc = useResolvedMediaSrc(current?.src ?? '');

  useEffect(() => {
    setZoomed(false);
  }, [activeIndex]);

  useEffect(() => {
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && items.length > 1) {
        onNavigate((activeIndex + 1) % items.length);
      }
      if (e.key === 'ArrowLeft' && items.length > 1) {
        onNavigate((activeIndex - 1 + items.length) % items.length);
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeIndex, items.length, onClose, onNavigate]);

  if (!current || typeof document === 'undefined') return null;

  const goPrev = () => onNavigate((activeIndex - 1 + items.length) % items.length);
  const goNext = () => onNavigate((activeIndex + 1) % items.length);

  return createPortal(
    <motion.div
      data-lenis-prevent
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[70] h-[100dvh] bg-[#16201D]/96 backdrop-blur-sm text-[#FCFAF6] flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      role="dialog"
      aria-modal="true"
      aria-label={`Viewing photograph: ${current.title}`}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || items.length <= 1) return;
        const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        if (Math.abs(delta) > 48) {
          if (delta < 0) goNext();
          else goPrev();
        }
        touchStartX.current = null;
      }}
    >
      {/* Top Bar */}
      <div className="px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between border-b border-[#FCFAF6]/12 shrink-0 gap-3">
        <div className="text-xs sm:text-sm text-[#FCFAF6]/85 tabular-nums truncate">
          <span>
            {activeIndex + 1} / {items.length}
          </span>
          <span className="mx-2 text-[#A88A5C]" aria-hidden="true">
            ·
          </span>
          <span>{current.category}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? 'Reset zoom' : 'Zoom photograph'}
            className="w-11 h-11 inline-flex items-center justify-center text-[#FCFAF6]/85 hover:text-[#FCFAF6] hover:bg-[#FCFAF6]/10 transition-colors cursor-pointer"
          >
            {zoomed ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
          </button>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close gallery lightbox"
            className="w-11 h-11 inline-flex items-center justify-center text-[#FCFAF6]/85 hover:text-[#FCFAF6] hover:bg-[#FCFAF6]/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center p-3 sm:p-10 overflow-hidden">
        {/* Desktop/Tablet Side Arrows (never overlap small mobile photos) */}
        {items.length > 1 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photograph"
            className="hidden sm:inline-flex absolute left-4 lg:left-6 z-10 w-11 h-11 items-center justify-center bg-[#202D29]/85 border border-[#FCFAF6]/18 text-[#FCFAF6] hover:bg-[#202D29] hover:border-[#D6BE96] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <AnimatePresence mode="wait">
          <motion.figure
            key={current.id}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-5xl max-h-full flex flex-col items-center justify-center"
          >
            <div className="overflow-auto max-h-[60dvh] sm:max-h-[68dvh] flex items-center justify-center w-full">
              {current.mediaType === 'video' ? (
                <video
                  src={resolvedSrc || current.src}
                  controls
                  autoPlay={!reduceMotion}
                  playsInline
                  className="max-h-[58dvh] sm:max-h-[66dvh] w-auto max-w-full bg-black"
                />
              ) : (
                <img
                  src={resolvedSrc || current.src}
                  alt={current.alt}
                  referrerPolicy="no-referrer"
                  onClick={() => setZoomed((z) => !z)}
                  className={`max-h-[58dvh] sm:max-h-[66dvh] w-auto max-w-full object-contain transition-transform duration-300 ease-out ${
                    zoomed
                      ? 'scale-135 cursor-zoom-out'
                      : 'scale-100 cursor-zoom-in'
                  }`}
                />
              )}
            </div>
            <figcaption className="mt-4 sm:mt-5 text-center max-w-2xl px-3">
              <p className="font-display text-base sm:text-xl text-[#FCFAF6]">
                {current.title}
              </p>
              <p className="text-xs sm:text-sm text-[#FCFAF6]/75 mt-1 leading-relaxed">
                {current.caption}
              </p>
            </figcaption>
          </motion.figure>
        </AnimatePresence>

        {items.length > 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next photograph"
            className="hidden sm:inline-flex absolute right-4 lg:right-6 z-10 w-11 h-11 items-center justify-center bg-[#202D29]/85 border border-[#FCFAF6]/18 text-[#FCFAF6] hover:bg-[#202D29] hover:border-[#D6BE96] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar (touch-friendly 44px prev/next + swipe hint) */}
      {items.length > 1 && (
        <div className="sm:hidden shrink-0 px-4 py-3 border-t border-[#FCFAF6]/12 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photograph"
            className="inline-flex items-center justify-center gap-1.5 px-4 h-11 bg-[#202D29] border border-[#FCFAF6]/20 text-xs font-medium text-[#FCFAF6] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <span className="text-[11px] text-[#FCFAF6]/60">Swipe or tap arrows</span>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next photograph"
            className="inline-flex items-center justify-center gap-1.5 px-4 h-11 bg-[#202D29] border border-[#FCFAF6]/20 text-xs font-medium text-[#FCFAF6] cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </motion.div>,
    document.body
  );
}
