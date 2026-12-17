import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'motion/react';

interface EditorialLineProps {
  className?: string;
  tone?: 'bronze' | 'dark' | 'light';
  delay?: number;
}

export function EditorialLine({
  className = '',
  tone = 'bronze',
  delay = 0,
}: EditorialLineProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (inView) {
      setRevealed(true);
      return;
    }
    const el = ref.current;
    if (el && el.getBoundingClientRect().top < window.innerHeight * 0.98) {
      setRevealed(true);
    }
  }, [inView]);

  const colorClass =
    tone === 'light'
      ? 'bg-[#FCFAF6]/22'
      : tone === 'dark'
        ? 'bg-[#202D29]/16'
        : 'bg-[#A88A5C]/80';

  return (
    <motion.div
      ref={ref}
      aria-hidden="true"
      initial={{ scaleX: 0 }}
      animate={revealed ? { scaleX: 1 } : { scaleX: 0 }}
      transition={{ duration: 0.72, delay: Math.min(delay, 0.14), ease: [0.22, 1, 0.36, 1] }}
      className={`h-[1px] w-full origin-left ${colorClass} ${className}`}
    />
  );
}
