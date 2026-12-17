import { useEffect, useRef, type ReactNode } from 'react';
import { motion, useMotionValue, useTransform } from 'motion/react';

interface ParallaxFrameProps {
  children: ReactNode;
  className?: string;
  offsetPx?: number;
  scaleRange?: [number, number];
}

export function ParallaxFrame({
  children,
  className = '',
  offsetPx = 24,
  scaleRange = [1.06, 1.0],
}: ParallaxFrameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const progress = useMotionValue(0.5);

  const y = useTransform(progress, [0, 1], [-offsetPx, offsetPx]);
  const scale = useTransform(
    progress,
    [0, 0.5, 1],
    [scaleRange[0], scaleRange[1], scaleRange[0] * 0.99]
  );

  useEffect(() => {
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
  }, [progress]);

  return (
    <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
      <motion.div
        style={{ y, scale }}
        className="w-full h-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
