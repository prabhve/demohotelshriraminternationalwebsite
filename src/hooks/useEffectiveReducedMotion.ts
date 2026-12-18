import { useEffect, useState } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function getMotionPolicy(): 'never' | 'user' {
  return import.meta.env.DEV ? 'never' : 'user';
}

export function isEffectiveReducedMotionActive(): boolean {
  if (import.meta.env.DEV) {
    return false;
  }
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Mirrors the root <MotionConfig> policy without invoking Motion's
 * un-scoped useReducedMotion() hook:
 * - In development preview (`import.meta.env.DEV`), returns `false` so
 *   intentional animations remain inspectable and Motion doesn't warn.
 * - In production builds, tracks `(prefers-reduced-motion: reduce)` reactively.
 */
export function useEffectiveReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    isEffectiveReducedMotionActive()
  );

  useEffect(() => {
    if (import.meta.env.DEV || typeof window === 'undefined' || !window.matchMedia) {
      setReducedMotion(false);
      return;
    }

    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const syncPreference = () => setReducedMotion(mediaQuery.matches);

    syncPreference();
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', syncPreference);
      return () => mediaQuery.removeEventListener('change', syncPreference);
    }

    mediaQuery.addListener?.(syncPreference);
    return () => mediaQuery.removeListener?.(syncPreference);
  }, []);

  return reducedMotion;
}
