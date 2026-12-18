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
import { useSiteContent } from '../../context/SiteContentContext';

function HotelPinWithWindow() {
  const { hotelConfig } = useSiteContent();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const hotelPosition = {
    lat: hotelConfig.coordinates.lat,
    lng: hotelConfig.coordinates.lng,
  };

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={hotelPosition}
        title={hotelConfig.name}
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
              {hotelConfig.name}
            </p>
            <p className="text-xs text-[#525852] mt-1 leading-relaxed">
              {hotelConfig.address.line1}, {hotelConfig.address.locality},{' '}
              {hotelConfig.address.district} {hotelConfig.address.postalCode}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <a
                href={hotelConfig.externalLinks.googleMapsDirections}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8C7046] hover:underline"
              >
                <span>Directions</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={hotelConfig.externalLinks.googleMapsProfile}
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
  const { hotelConfig, locationContent } = useSiteContent();
  const hotelPosition = {
    lat: hotelConfig.coordinates.lat,
    lng: hotelConfig.coordinates.lng,
  };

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
          defaultCenter={hotelPosition}
          defaultZoom={locationContent.defaultZoom || 16}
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
