import { useEffect, useState } from 'react';
import { fetchResolvedMediaSrc, getCachedMediaSrc } from '../services/mediaResolver';

export function useResolvedMediaSrc(src: string): string {
  const [resolved, setResolved] = useState<string>(() => getCachedMediaSrc(src));

  useEffect(() => {
    if (!src.startsWith('media:')) {
      setResolved(src);
      return;
    }

    const immediate = getCachedMediaSrc(src);
    if (immediate) {
      setResolved(immediate);
      return;
    }

    let cancelled = false;
    void fetchResolvedMediaSrc(src).then((url) => {
      if (!cancelled && url) {
        setResolved(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [src]);

  return resolved;
}
