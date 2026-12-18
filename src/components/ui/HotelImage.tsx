import { useEffect, useRef, useState } from 'react';
import { Building2 } from 'lucide-react';
import { useResolvedMediaSrc } from '../../hooks/useResolvedMediaSrc';

interface HotelImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
  containerClassName?: string;
  priority?: boolean;
  caption?: string;
}

export function HotelImage({
  src,
  alt,
  width,
  height,
  sizes,
  className = 'w-full h-full object-cover',
  containerClassName = '',
  priority = false,
  caption,
}: HotelImageProps) {
  const resolvedSrc = useResolvedMediaSrc(src);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(priority);

  useEffect(() => {
    setFailed(false);
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [resolvedSrc]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F2EEE5] text-[#202D29]/70 p-6 text-center ${containerClassName}`}
        role="img"
        aria-label={alt}
      >
        <Building2 className="w-8 h-8 mb-3 text-[#A88A5C]" strokeWidth={1.5} />
        <p className="font-display text-base text-[#202D29]">Hotel Shri Ram International</p>
        <p className="text-xs text-[#525852] mt-1 max-w-xs">{caption || alt}</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#E6DFD1] ${containerClassName}`}>
      {(!loaded || !resolvedSrc) && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#EAE3D5] via-[#E3DAC8] to-[#EAE3D5]"
        />
      )}
      {resolvedSrc && (
        <img
          ref={imgRef}
          src={resolvedSrc}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`block transition-opacity duration-500 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${className}`}
        />
      )}
    </div>
  );
}
