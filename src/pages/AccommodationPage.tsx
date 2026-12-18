import { useState } from 'react';
import { ArrowRight, Phone } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { trackMonitoringEvent } from '../services/monitoringService';
import type { StayPurpose } from '../types/hotel';
import { PageHeader } from '../components/ui/PageHeader';
import { Reveal } from '../components/ui/Reveal';
import { RoomExplorer } from '../components/room-explorer/RoomExplorer';
import { RoomEnquiryForm } from '../components/forms';
import { TiltCard } from '../components/interactions/TiltCard';

export default function AccommodationPage() {
  const { hotelConfig, accommodationContent, stayPurposes, pageCopy, routeSeo } = useSiteContent();
  const [selectedPurpose, setSelectedPurpose] = useState<StayPurpose>('Individual Stay');

  const handleSelectPurpose = (purpose: StayPurpose) => {
    setSelectedPurpose(purpose);
    const el = document.getElementById('room-enquiry');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <>
      <PageHeader
        kicker={pageCopy.accommodation.headerKicker}
        title={pageCopy.accommodation.headerTitle}
        description={pageCopy.accommodation.headerDescription}
        breadcrumbs={routeSeo['/accommodation']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'Accommodation', path: '/accommodation' }]}
      />

      {/* Interactive Room Explorer Showcase */}
      <section className="sri-section-compact bg-[#F2EEE5]/70 border-b border-[#202D29]/10">
        <div className="sri-container">
          <RoomExplorer />
        </div>
      </section>

      {/* Stay Purpose Enquiry Options (Explicitly booking purposes, NOT room categories) */}
      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container">
          <Reveal className="max-w-2xl mb-8 sm:mb-12">
            <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
              {pageCopy.accommodation.sectionKicker || 'Enquiry Preferences'}
            </p>
            <h2 className="sri-section-title font-display text-[#202D29] mt-1">
              {pageCopy.accommodation.sectionHeadline || 'Enquire by Stay Purpose'}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#525852] leading-relaxed">
              {pageCopy.accommodation.sectionDescription ||
                `All stays are hosted in our ${hotelConfig.property.roomCategory}. Select your stay purpose below so reception can assist with appropriate room allocation, extra bedding, or multi-room coordination.`}
            </p>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {stayPurposes.map((item, idx) => (
              <Reveal key={item.purpose} delay={idx * 0.05}>
                <TiltCard
                  maxTilt={2.5}
                  className="h-full bg-[#F2EEE5]/60 border border-[#202D29]/12 hover:border-[#A88A5C]/50 transition-colors p-5 sm:p-7 flex flex-col justify-between"
                >
                  <div>
                    <p className="text-xs text-[#6F7D70]">
                      Stay Purpose · {hotelConfig.property.roomCategory}
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl text-[#202D29] mt-1.5">
                      {item.purpose === 'Group Stay'
                        ? 'Group / Event Enquiry'
                        : item.purpose}
                    </h3>
                    <p className="text-sm text-[#525852] mt-2.5 sm:mt-3 leading-relaxed">
                      {item.summary}
                    </p>
                  </div>

                  <div className="mt-5 sm:mt-6 pt-4 border-t border-[#202D29]/10">
                    <button
                      type="button"
                      onClick={() => handleSelectPurpose(item.purpose)}
                      className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#202D29] hover:text-[#8C7046] transition-colors group cursor-pointer"
                    >
                      <span>
                        Start{' '}
                        {item.purpose === 'Group Stay'
                          ? 'Group / Event'
                          : item.purpose}{' '}
                        Enquiry
                      </span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Dedicated Room Reservation Enquiry Form */}
      <section
        id="room-enquiry"
        className="sri-section scroll-mt-20 md:scroll-mt-24 bg-[#F2EEE5] border-t border-[#202D29]/10"
      >
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
            <Reveal className="lg:col-span-4 lg:sticky lg:top-24 space-y-4 sm:space-y-5">
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                Direct Reception Desk
              </p>
              <h2 className="sri-section-title font-display text-[#202D29]">
                Room Reservation Enquiry
              </h2>
              <p className="text-sm text-[#525852] leading-relaxed">
                Share your check-in and check-out dates, room count, and stay purpose
                for our {hotelConfig.property.roomCategory}. Reception will confirm
                current tariff and room availability directly.
              </p>

              <div className="bg-[#FCFAF6] border border-[#202D29]/12 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                  <span className="text-[#6F7D70]">Room Inventory</span>
                  <span className="font-medium text-[#202D29] text-right">
                    {hotelConfig.property.totalRooms} AC Rooms · {hotelConfig.property.floors} Floors
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10 tabular-nums">
                  <span className="text-[#6F7D70]">Check-in / Check-out</span>
                  <span className="font-medium text-[#202D29] text-right">
                    {hotelConfig.property.checkInTime} / {hotelConfig.property.checkOutTime}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6F7D70]">Applicable Tariff</span>
                  <span className="font-medium text-[#202D29] text-right">
                    {accommodationContent.tariffLabel || 'Confirmed by reception'}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#202D29]/12 space-y-2.5 text-sm">
                <p className="text-xs font-medium text-[#6F7D70]">
                  Direct Telephone Support
                </p>
                <div className="grid grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-1 gap-2">
                  <a
                    href={hotelConfig.contact.mobileHref}
                    onClick={() => void trackMonitoringEvent('call_click', '/accommodation', 'Mobile Desk')}
                    className="flex items-center justify-between min-[415px]:justify-start lg:justify-between xl:justify-start gap-2.5 px-3.5 py-2.5 min-h-[44px] bg-[#FCFAF6] border border-[#202D29]/12 hover:border-[#A88A5C] transition-colors group"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                      <span className="text-[11px] uppercase tracking-[0.07em] text-[#6F7D70] min-[415px]:hidden lg:inline xl:hidden">
                        Mobile
                      </span>
                    </span>
                    <span className="min-w-0 leading-tight text-right min-[415px]:text-left lg:text-right xl:text-left">
                      <span className="hidden min-[415px]:block lg:hidden xl:block text-[10px] uppercase tracking-[0.08em] text-[#6F7D70] whitespace-nowrap">
                        Mobile
                      </span>
                      <span className="block text-[13px] font-medium text-[#202D29] group-hover:text-[#8C7046] tabular-nums whitespace-nowrap min-[415px]:mt-0.5 lg:mt-0 xl:mt-0.5">
                        {hotelConfig.contact.mobileDisplay}
                      </span>
                    </span>
                  </a>
                  <a
                    href={hotelConfig.contact.landlineHref}
                    onClick={() => void trackMonitoringEvent('call_click', '/accommodation', 'Landline Desk')}
                    className="flex items-center justify-between min-[415px]:justify-start lg:justify-between xl:justify-start gap-2.5 px-3.5 py-2.5 min-h-[44px] bg-[#FCFAF6] border border-[#202D29]/12 hover:border-[#A88A5C] transition-colors group"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                      <span className="text-[11px] uppercase tracking-[0.07em] text-[#6F7D70] min-[415px]:hidden lg:inline xl:hidden">
                        Landline
                      </span>
                    </span>
                    <span className="min-w-0 leading-tight text-right min-[415px]:text-left lg:text-right xl:text-left">
                      <span className="hidden min-[415px]:block lg:hidden xl:block text-[10px] uppercase tracking-[0.08em] text-[#6F7D70] whitespace-nowrap">
                        Landline
                      </span>
                      <span className="block text-[13px] font-medium text-[#202D29] group-hover:text-[#8C7046] tabular-nums whitespace-nowrap min-[415px]:mt-0.5 lg:mt-0 xl:mt-0.5">
                        {hotelConfig.contact.landlineDisplay}
                      </span>
                    </span>
                  </a>
                </div>
              </div>
            </Reveal>

            <Reveal className="lg:col-span-8" delay={0.08}>
              <div className="bg-[#FCFAF6] border border-[#202D29]/14 p-4 min-[360px]:p-5 sm:p-8 lg:p-10">
                <RoomEnquiryForm
                  idPrefix="accomm-room"
                  initialPurpose={selectedPurpose}
                />
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
