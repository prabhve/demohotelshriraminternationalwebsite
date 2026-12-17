import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useInView } from 'motion/react';

interface TextMaskRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
}

export function TextMaskReveal({
  children,
  className = '',
  delay = 0,
  immediate = false,
}: TextMaskRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { once: true, amount: 'some' });
  const [revealed, setRevealed] = useState(immediate);

  useEffect(() => {
    if (immediate || inView) {
      setRevealed(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.98) {
      setRevealed(true);
    }
  }, [immediate, inView]);

  return (
    <div ref={containerRef} className={`overflow-hidden ${className}`}>
      <motion.div
        initial={immediate ? false : { y: '34%', opacity: 0.01 }}
        animate={revealed ? { y: '0%', opacity: 1 } : { y: '34%', opacity: 0.01 }}
        transition={{
          duration: 0.65,
          delay: immediate ? delay : Math.min(delay, 0.12),
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        {children}
      </motion.div>
    </div>
  );
}
