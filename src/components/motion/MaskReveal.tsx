import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useInView } from 'motion/react';

interface MaskRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

export function MaskReveal({
  children,
  className = '',
  delay = 0,
}: MaskRevealProps) {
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

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0.01, clipPath: 'inset(6% 0% 0% 0%)', scale: 1.02 }}
      animate={
        revealed
          ? { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', scale: 1 }
          : { opacity: 0.01, clipPath: 'inset(6% 0% 0% 0%)', scale: 1.02 }
      }
      transition={{
        duration: 0.68,
        delay: Math.min(delay, 0.14),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
