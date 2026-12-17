import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useInView, type Variants } from 'motion/react';

const containerVariants: Variants = {
  hidden: {},
  visible: (stagger = 0.055) => ({
    transition: {
      staggerChildren: stagger,
      delayChildren: 0.04,
    },
  }),
};

const itemVariants: Variants = {
  hidden: { opacity: 0.01, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.52,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

interface StaggerGroupProps {
  children: ReactNode;
  className?: string;
  stagger?: number;
}

export function StaggerGroup({
  children,
  className = '',
  stagger = 0.055,
}: StaggerGroupProps) {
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
      variants={containerVariants}
      custom={stagger}
      initial="hidden"
      animate={revealed ? 'visible' : 'hidden'}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
}

export function StaggerItem({ children, className = '' }: StaggerItemProps) {
  return (
    <motion.div variants={itemVariants} className={className}>
      {children}
    </motion.div>
  );
}
