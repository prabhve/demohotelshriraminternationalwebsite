import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import { useEffectiveReducedMotion } from '../../hooks/useEffectiveReducedMotion';

interface SmoothScrollProviderProps {
  children: ReactNode;
}

export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const { pathname, hash } = useLocation();
  const reduceMotion = useEffectiveReducedMotion();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || reduceMotion) return;

    // Keep native touch scrolling crisp on mobile/tablet; apply silky inertia on desktop pointer devices
    const isDesktopPointer = window.matchMedia?.('(pointer: fine)').matches ?? true;
    if (!isDesktopPointer) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.92,
      touchMultiplier: 1.5,
      infinite: false,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    // Pause smooth scroll automatically whenever a modal, lightbox, or drawer locks body scroll
    const syncBodyLock = () => {
      if (document.body.style.overflow === 'hidden') {
        lenis.stop();
      } else {
        lenis.start();
      }
    };

    const observer = new MutationObserver(syncBodyLock);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style'],
    });

    // Smoothly intercept same-page anchor clicks
    const onAnchorClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest('a[href^="#"]');
      if (!target) return;
      const href = target.getAttribute('href');
      if (!href || href === '#') return;
      const el = document.querySelector(href);
      if (el instanceof HTMLElement) {
        event.preventDefault();
        lenis.scrollTo(el, { offset: -88, duration: 1.05 });
      }
    };
    document.addEventListener('click', onAnchorClick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener('click', onAnchorClick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reduceMotion]);

  // Reset scroll cleanly on route changes, or scroll cleanly to hash target if present
  useEffect(() => {
    if (hash) {
      const timer = window.setTimeout(() => {
        const el = document.querySelector(hash);
        if (el instanceof HTMLElement) {
          if (lenisRef.current && !reduceMotion) {
            lenisRef.current.scrollTo(el, { offset: -88, duration: 0.95 });
          } else {
            el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
          }
        }
      }, 90);
      return () => window.clearTimeout(timer);
    }

    if (lenisRef.current && !reduceMotion) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname, hash, reduceMotion]);

  return <>{children}</>;
}
