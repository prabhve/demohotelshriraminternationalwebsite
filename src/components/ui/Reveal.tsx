import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useInView } from 'motion/react';

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}

export function Reveal({
  children,
  className = '',
  delay = 0,
  yOffset = 18,
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (revealed) return;
    if (inView) {
      setRevealed(true);
      return;
    }

    const checkRect = () => {
      const el = ref.current;
      if (el && el.getBoundingClientRect().top < window.innerHeight * 0.98) {
        setRevealed(true);
      }
    };

    checkRect();
    window.addEventListener('scroll', checkRect, { passive: true });
    return () => window.removeEventListener('scroll', checkRect);
  }, [inView, revealed]);

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0.01, y: yOffset }}
      animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0.01, y: yOffset }}
      transition={{
        duration: 0.42,
        delay: Math.min(delay, 0.1),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
