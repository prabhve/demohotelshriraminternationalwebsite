import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  TrainFront,
} from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { trackMonitoringEvent } from '../services/monitoringService';
import { PageHeader } from '../components/ui/PageHeader';
import { HotelInteractiveMap } from '../components/location/HotelInteractiveMap';
import { Reveal } from '../components/ui/Reveal';
import { EditorialLine } from '../components/motion/EditorialLine';
import { TextMaskReveal } from '../components/motion/TextMaskReveal';
import { StaggerGroup, StaggerItem } from '../components/motion/StaggerGroup';
import { TiltCard } from '../components/interactions/TiltCard';

export default function LocationPage() {
  const { hotelConfig, locationContent, nearbyLandmarks, pageCopy, buildQuickWhatsAppUrl, routeSeo } =
    useSiteContent();
  const [addressCopied, setAddressCopied] = useState(false);

  const directionsWhatsAppHref = buildQuickWhatsAppUrl(
    locationContent.arrivalWhatsappPrompt ||
      'Could you please share directions and arrival guidance to Hotel Shri Ram International at Auri More, NH-75, Anpara?'
  );

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(
        `${hotelConfig.name}, ${hotelConfig.address.full}`
      );
      setAddressCopied(true);
      setTimeout(() => setAddressCopied(false), 2200);
    } catch {
      setAddressCopied(false);
    }
  };

  return (
    <>
      <PageHeader
        kicker={pageCopy.location.headerKicker}
        title={pageCopy.location.headerTitle}
        description={pageCopy.location.headerDescription}
        breadcrumbs={routeSeo['/location']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'Location & Directions', path: '/location' }]}
      />

      {/* Interactive Map + Address Summary */}
      <section className="sri-section-compact bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <Reveal className="lg:col-span-8">
              <HotelInteractiveMap />
              <div className="mt-3.5 sm:mt-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-xs text-[#6F7D70] tabular-nums">
                <span>GPS Coordinates: {hotelConfig.coordinates.label}</span>
                <span>{hotelConfig.address.line1} · {hotelConfig.address.corridor} · {hotelConfig.address.locality} {hotelConfig.address.postalCode}</span>
              </div>
            </Reveal>

            <Reveal
              className="lg:col-span-4 bg-[#F2EEE5] border border-[#202D29]/12 p-5 sm:p-7 space-y-5 sm:space-y-6 shadow-[0_8px_24px_rgba(32,45,41,0.04)]"
              delay={0.08}
            >
              <div>
                <p className="font-accent italic text-lg text-[#8C7046]">
                  Official Address
                </p>
                <h2 className="font-display text-xl sm:text-2xl text-[#202D29] mt-1">
                  {hotelConfig.name}
                </h2>
                <EditorialLine tone="bronze" className="max-w-20 mt-3" />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-3 text-sm text-[#242724]">
                  <MapPin className="w-4 h-4 text-[#A88A5C] shrink-0 mt-1" />
                  <address className="not-italic leading-relaxed">
                    {hotelConfig.address.full}
                  </address>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1.5 pl-7 text-xs font-medium text-[#8C7046] hover:text-[#202D29] transition-colors cursor-pointer"
                >
                  {addressCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#202D29]" />
                      <span className="text-[#202D29]">Address copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy full address</span>
                    </>
                  )}
                </button>
              </div>

              <div className="border-t border-[#202D29]/12 pt-4 sm:pt-5 space-y-2 text-sm tabular-nums">
                <a
                  href={hotelConfig.contact.mobileHref}
                  onClick={() => void trackMonitoringEvent('call_click', '/location', 'Location Mobile')}
                  className="flex items-center gap-2.5 min-h-[38px] text-[#202D29] hover:text-[#8C7046] font-medium transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                  <span>
                    Mobile / WhatsApp:{' '}
                    <span className="whitespace-nowrap">
                      {hotelConfig.contact.mobileDisplay}
                    </span>
                  </span>
                </a>
                <a
                  href={hotelConfig.contact.landlineHref}
                  onClick={() => void trackMonitoringEvent('call_click', '/location', 'Location Landline')}
                  className="flex items-center gap-2.5 min-h-[38px] text-[#202D29] hover:text-[#8C7046] font-medium transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                  <span>
                    Landline:{' '}
                    <span className="whitespace-nowrap">
                      {hotelConfig.contact.landlineDisplay}
                    </span>
                  </span>
                </a>
                <div className="flex items-center gap-2.5 min-h-[34px] text-xs text-[#525852]">
                  <Clock className="w-4 h-4 text-[#A88A5C] shrink-0" />
                  <span>
                    Check-in {hotelConfig.property.checkInTime} · Check-out{' '}
                    {hotelConfig.property.checkOutTime} ·{' '}
                    {hotelConfig.property.receptionDesk}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 sm:space-y-3 pt-1">
                <a
                  href={hotelConfig.externalLinks.googleMapsDirections}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors"
                >
                  <Navigation className="w-4 h-4 text-[#D6BE96] shrink-0" />
                  <span>Get Directions on Google Maps</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>

                <a
                  href={hotelConfig.externalLinks.googleMapsProfile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#202D29]/20 bg-[#FCFAF6] text-[#202D29] text-sm font-medium hover:border-[#A88A5C] transition-colors"
                >
                  <span>View Google Maps Business Listing</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#A88A5C] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>

                <a
                  href={directionsWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void trackMonitoringEvent('whatsapp_click', '/location', 'Directions WhatsApp')}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#202D29]/20 bg-[#FCFAF6] text-[#202D29] text-sm font-medium hover:border-[#A88A5C] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#A88A5C] shrink-0" />
                  <span>WhatsApp Directions Assistance</span>
                </a>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Nearby Landmarks & Transit */}
      <section className="sri-section bg-[#F2EEE5] border-t border-[#202D29]/10">
        <div className="sri-container">
          <Reveal className="max-w-2xl mb-8 sm:mb-12">
            <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
              {pageCopy.location.sectionKicker || 'Local Connectivity'}
            </p>
            <TextMaskReveal>
              <h2 className="sri-section-title font-display text-[#202D29] mt-1">
                {pageCopy.location.sectionHeadline || 'Nearby Landmarks & Transit Access'}
              </h2>
            </TextMaskReveal>
            <EditorialLine tone="bronze" className="max-w-24 my-4" />
            <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
              {pageCopy.location.sectionDescription ||
                'All distances listed below are approximate road distances from Hotel Shri Ram International at Auri More, NH-75.'}
            </p>
          </Reveal>

          <StaggerGroup className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {nearbyLandmarks.map((landmark) => (
              <StaggerItem key={landmark.id}>
                <TiltCard maxTilt={2.5} className="h-full">
                  <div className="h-full bg-[#FCFAF6] border border-[#202D29]/12 hover:border-[#A88A5C]/50 hover:shadow-[0_10px_24px_rgba(32,45,41,0.06)] transition-all duration-200 p-5 sm:p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-3 text-xs text-[#6F7D70]">
                        <span>{landmark.category}</span>
                        <span className="font-medium text-[#8C7046] tabular-nums shrink-0">
                          {landmark.approximateDistance}
                        </span>
                      </div>
                      <h3 className="font-display text-lg sm:text-xl text-[#202D29] mt-2">
                        {landmark.name}
                      </h3>
                      <p className="text-sm text-[#525852] mt-2 leading-relaxed">
                        {landmark.description}
                      </p>
                    </div>
                  </div>
                </TiltCard>
              </StaggerItem>
            ))}

            <StaggerItem>
              <TiltCard maxTilt={2.5} glare={false} className="h-full">
                <div className="h-full bg-[#202D29] text-[#FCFAF6] p-5 sm:p-6 flex flex-col justify-between border border-[#202D29]">
                  <div>
                    <TrainFront
                      className="w-6 h-6 text-[#D6BE96] mb-3"
                      strokeWidth={1.5}
                    />
                    <h3 className="font-display text-lg sm:text-xl text-[#FCFAF6]">
                      {locationContent.transitCardTitle || 'Arriving by Train or Highway?'}
                    </h3>
                    <p className="text-sm text-[#FCFAF6]/80 mt-2.5 leading-relaxed">
                      {locationContent.transitCardDescription ||
                        'Anpara Railway Station lies approximately 1 km from the hotel. Call reception in advance if you would like travel assistance or arrival coordination.'}
                    </p>
                  </div>
                  <a
                    href={hotelConfig.contact.mobileHref}
                    onClick={() => void trackMonitoringEvent('call_click', '/location', 'Transit Card Call')}
                    className="mt-5 inline-flex items-center gap-2 min-h-[42px] text-sm font-medium text-[#D6BE96] hover:text-[#FCFAF6] transition-colors tabular-nums"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call {hotelConfig.contact.mobileDisplay}</span>
                  </a>
                </div>
              </TiltCard>
            </StaggerItem>
          </StaggerGroup>
        </div>
      </section>
    </>
  );
}
