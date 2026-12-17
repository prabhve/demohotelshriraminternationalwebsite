import { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { ExternalLink } from 'lucide-react';
import { HOTEL_CONFIG } from '../../config/hotel';

const HOTEL_POSITION = {
  lat: HOTEL_CONFIG.coordinates.lat,
  lng: HOTEL_CONFIG.coordinates.lng,
};

function HotelPinWithWindow() {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={HOTEL_POSITION}
        title={HOTEL_CONFIG.name}
        onClick={() => setInfoOpen((prev) => !prev)}
      >
        <Pin background="#202D29" borderColor="#A88A5C" glyphColor="#FCFAF6" />
      </AdvancedMarker>

      {infoOpen && (
        <InfoWindow
          anchor={marker}
          onCloseClick={() => setInfoOpen(false)}
          maxWidth={280}
        >
          <div className="p-1 text-[#242724] font-sans">
            <p className="font-display text-sm font-semibold text-[#202D29]">
              {HOTEL_CONFIG.name}
            </p>
            <p className="text-xs text-[#525852] mt-1 leading-relaxed">
              {HOTEL_CONFIG.address.line1}, {HOTEL_CONFIG.address.locality},{' '}
              {HOTEL_CONFIG.address.district} {HOTEL_CONFIG.address.postalCode}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <a
                href={HOTEL_CONFIG.externalLinks.googleMapsDirections}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8C7046] hover:underline"
              >
                <span>Directions</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={HOTEL_CONFIG.externalLinks.googleMapsProfile}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#202D29] hover:underline"
              >
                <span>Google Profile</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export default function GoogleMapsJsView({ apiKey }: { apiKey: string }) {
  return (
    <div className="w-full h-[300px] min-[415px]:h-[340px] sm:h-[400px] lg:h-[480px] border border-[#202D29]/14 overflow-hidden bg-[#F2EEE5]">
      <APIProvider
        apiKey={apiKey}
        libraries={['marker']}
        language="en"
        region="IN"
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={HOTEL_POSITION}
          defaultZoom={16}
          gestureHandling="cooperative"
          streetViewControl={false}
          mapTypeControl={true}
          fullscreenControl={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          <HotelPinWithWindow />
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
