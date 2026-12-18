import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useEffectiveReducedMotion } from '../../hooks/useEffectiveReducedMotion';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  disabled?: boolean;
  glare?: boolean;
}

export function TiltCard({
  children,
  className = '',
  maxTilt = 4,
  disabled = false,
  glare = true,
}: TiltCardProps) {
  const reduceMotion = useEffectiveReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const [canHover, setCanHover] = useState(false);
  const [transformStyle, setTransformStyle] = useState(
    'perspective(1100px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)'
  );
  const [glarePos, setGlarePos] = useState({ x: 50, y: 50, opacity: 0 });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const isEnabled = canHover && !disabled && !reduceMotion;

  useEffect(() => {
    if (!isEnabled) {
      setTransformStyle(
        'perspective(1100px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)'
      );
      setGlarePos((prev) => ({ ...prev, opacity: 0 }));
    }
  }, [isEnabled]);

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (!isEnabled || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const relX = (e.clientX - rect.left) / rect.width;
      const relY = (e.clientY - rect.top) / rect.height;

      const rotateY = (relX - 0.5) * (maxTilt * 2);
      const rotateX = (0.5 - relY) * (maxTilt * 2);

      setTransformStyle(
        `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translate3d(0, -3px, 0)`
      );

      if (glare) {
        setGlarePos({
          x: Math.round(relX * 100),
          y: Math.round(relY * 100),
          opacity: 0.16,
        });
      }
    },
    [glare, isEnabled, maxTilt]
  );

  const handleMouseLeave = useCallback(() => {
    if (!isEnabled) return;
    setTransformStyle(
      'perspective(1100px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)'
    );
    setGlarePos((prev) => ({ ...prev, opacity: 0 }));
  }, [isEnabled]);

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        isEnabled
          ? {
              transform: transformStyle,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease',
              willChange: 'transform',
            }
          : undefined
      }
      className={`relative ${className}`}
    >
      {children}
      {isEnabled && glare && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at ${glarePos.x}% ${glarePos.y}%, rgba(252, 250, 246, 0.55), transparent 62%)`,
            opacity: glarePos.opacity,
            transition: 'opacity 260ms ease',
          }}
          className="pointer-events-none absolute inset-0 z-10"
        />
      )}
    </div>
  );
}
