import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useMotionValue, useTransform } from 'motion/react';
import { useEffectiveReducedMotion } from '../../hooks/useEffectiveReducedMotion';

interface ParallaxFrameProps {
  children: ReactNode;
  className?: string;
  offsetPx?: number;
  scaleRange?: [number, number];
}

export function ParallaxFrame({
  children,
  className = '',
  offsetPx = 14,
  scaleRange = [1.02, 1.0],
}: ParallaxFrameProps) {
  const reduceMotion = useEffectiveReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const progress = useMotionValue(0.5);
  const [enableParallax, setEnableParallax] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(
      '(min-width: 1024px) and (hover: hover) and (pointer: fine)'
    );
    const update = () => setEnableParallax(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const activeParallax = enableParallax && !reduceMotion;
  const safeOffset = activeParallax ? Math.min(Math.abs(offsetPx), 14) : 0;
  const bleedPx = activeParallax ? safeOffset + 14 : 0;
  const edgeScale = activeParallax ? Math.max(1.02, scaleRange[0]) : 1;
  const midScale = activeParallax ? Math.max(1.02, scaleRange[1]) : 1;

  const y = useTransform(progress, [0, 1], [-safeOffset, safeOffset]);
  const scale = useTransform(
    progress,
    [0, 0.5, 1],
    [edgeScale, midScale, edgeScale]
  );

  useEffect(() => {
    if (!activeParallax) {
      progress.set(0.5);
      return;
    }

    const el = containerRef.current;
    if (!el) return;

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const rect = el.getBoundingClientRect();
      const total = window.innerHeight + rect.height;
      if (total <= 0) return;
      const raw = (window.innerHeight - rect.top) / total;
      const clamped = Math.max(0, Math.min(1, raw));
      progress.set(clamped);
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeParallax, progress]);

  if (!activeParallax) {
    return (
      <div ref={containerRef} className={`relative w-full overflow-hidden ${className}`}>
        <div className="w-full h-full">{children}</div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative w-full overflow-hidden ${className}`}>
      <motion.div
        style={{
          y,
          scale,
          top: -bleedPx,
          bottom: -bleedPx,
          left: -4,
          right: -4,
        }}
        className="absolute will-change-transform origin-center"
      >
        {children}
      </motion.div>
    </div>
  );
}
