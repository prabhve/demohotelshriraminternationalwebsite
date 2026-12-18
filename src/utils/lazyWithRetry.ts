import { lazy, type ComponentType } from 'react';

const RETRY_KEY = 'sri_chunk_retry_done';

export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      const mod = await factory();
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(RETRY_KEY);
      }
      return mod;
    } catch (firstError) {
      // Retry once after a brief delay for transient network / server restart hiccups
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        const mod = await factory();
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(RETRY_KEY);
        }
        return mod;
      } catch (secondError) {
        if (
          typeof window !== 'undefined' &&
          !window.sessionStorage.getItem(RETRY_KEY)
        ) {
          window.sessionStorage.setItem(RETRY_KEY, '1');
          window.location.reload();
          return new Promise<never>(() => {});
        }
        throw secondError ?? firstError;
      }
    }
  });
}
