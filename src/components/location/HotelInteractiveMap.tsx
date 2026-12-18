import { Suspense, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, ExternalLink, Layers, MapPin, Navigation } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { lazyWithRetry } from '../../utils/lazyWithRetry';

const GoogleMapsJsView = lazyWithRetry(() => import('./GoogleMapsJsView'));

type MapLayerMode = 'm' | 'k';

function EmbeddedInteractiveMap() {
  const { hotelConfig, locationContent } = useSiteContent();
  const [layer, setLayer] = useState<MapLayerMode>('m');
  const [copiedCoords, setCopiedCoords] = useState(false);

  const zoom = locationContent.defaultZoom || 16;
  const embedSrc = `https://maps.google.com/maps?q=${hotelConfig.coordinates.lat},${hotelConfig.coordinates.lng}+(${encodeURIComponent(`${hotelConfig.name}, ${hotelConfig.address.locality}`)})&t=${layer}&z=${zoom}&ie=UTF8&iwloc=B&output=embed`;

  const handleCopyGps = async () => {
    try {
      await navigator.clipboard.writeText(hotelConfig.coordinates.label);
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 2200);
    } catch {
      setCopiedCoords(false);
    }
  };

  return (
    <div className="border border-[#202D29]/14 bg-[#F2EEE5] overflow-hidden shadow-[0_10px_28px_rgba(32,45,41,0.05)]">
      {/* Map Header Controls */}
      <div className="bg-[#202D29] text-[#FCFAF6] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <MapPin className="w-4 h-4 text-[#D6BE96] shrink-0" />
          <div className="min-w-0">
            <p className="font-display text-sm sm:text-base leading-tight truncate">
              {hotelConfig.name}
            </p>
            <p className="text-[11px] text-[#FCFAF6]/70 truncate">
              {hotelConfig.address.line1} · {hotelConfig.address.locality}
            </p>
          </div>
        </div>

        {/* Layer Switcher (Map vs Satellite) */}
        <div
          className="inline-flex items-center bg-[#18221F] border border-[#FCFAF6]/15 p-0.5"
          role="group"
          aria-label="Map view type"
        >
          {[
            { id: 'm' as const, label: 'Street Map' },
            { id: 'k' as const, label: 'Satellite' },
          ].map((option) => {
            const active = layer === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setLayer(option.id)}
                className={`relative px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#202D29]'
                    : 'text-[#FCFAF6]/80 hover:text-[#FCFAF6]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="map-layer-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-[#FCFAF6]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {option.id === 'k' && <Layers className="w-3 h-3" />}
                  <span>{option.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Google Maps Frame */}
      <div className="relative w-full h-[300px] min-[415px]:h-[340px] sm:h-[400px] lg:h-[450px] bg-[#E8E2D5]">
        <iframe
          key={`${layer}-${zoom}`}
          title={locationContent.mapTitle || `Interactive Google Map — ${hotelConfig.name}, ${hotelConfig.address.locality}`}
          src={embedSrc}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full border-0"
          allowFullScreen
        />
      </div>

      {/* Bottom Quick Action Bar */}
      <div className="bg-[#FCFAF6] border-t border-[#202D29]/12 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleCopyGps}
          className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-medium text-[#525852] hover:text-[#202D29] transition-colors cursor-pointer tabular-nums"
        >
          {copiedCoords ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#202D29]" />
              <span className="text-[#202D29]">
                GPS Copied ({hotelConfig.coordinates.label})
              </span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#A88A5C]" />
              <span>Copy GPS: {hotelConfig.coordinates.label}</span>
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={hotelConfig.externalLinks.googleMapsProfile}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] transition-colors whitespace-nowrap"
          >
            <span>Open Listing</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#A88A5C]" />
          </a>
          <a
            href={hotelConfig.externalLinks.googleMapsDirections}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] transition-colors whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5 text-[#D6BE96]" />
            <span>Directions</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export function HotelInteractiveMap() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return <EmbeddedInteractiveMap />;
  }

  return (
    <Suspense fallback={<EmbeddedInteractiveMap />}>
      <GoogleMapsJsView apiKey={apiKey} />
    </Suspense>
  );
}
