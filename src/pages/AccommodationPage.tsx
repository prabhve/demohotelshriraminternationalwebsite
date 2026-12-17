import { useState } from 'react';
import { ArrowRight, Phone } from 'lucide-react';
import { HOTEL_CONFIG } from '../config/hotel';
import { STAY_PURPOSES } from '../data/hotelContent';
import { ROUTE_SEO } from '../data/seoMetadata';
import type { StayPurpose } from '../types/hotel';
import { PageHeader } from '../components/ui/PageHeader';
import { Reveal } from '../components/ui/Reveal';
import { RoomExplorer } from '../components/room-explorer/RoomExplorer';
import { RoomEnquiryForm } from '../components/forms';
import { TiltCard } from '../components/interactions/TiltCard';

export default function AccommodationPage() {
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
        kicker="Accommodation in Anpara"
        title="40 Furnished Air-Conditioned Double Rooms"
        description="Thoughtfully maintained rooms across three elevator-served floors, designed for comfortable individual, corporate, family, and group stays at Auri More, NH-75."
        breadcrumbs={ROUTE_SEO['/accommodation'].breadcrumbs}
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
              Enquiry Preferences
            </p>
            <h2 className="sri-section-title font-display text-[#202D29] mt-1">
              Enquire by Stay Purpose
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#525852] leading-relaxed">
              All stays are hosted in our {HOTEL_CONFIG.property.roomCategory}. Select
              your stay purpose below so reception can assist with appropriate room
              allocation, extra bedding, or multi-room coordination.
            </p>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {STAY_PURPOSES.map((item, idx) => (
              <Reveal key={item.purpose} delay={idx * 0.05}>
                <TiltCard
                  maxTilt={2.5}
                  className="h-full bg-[#F2EEE5]/60 border border-[#202D29]/12 hover:border-[#A88A5C]/50 transition-colors p-5 sm:p-7 flex flex-col justify-between"
                >
                  <div>
                    <p className="text-xs text-[#6F7D70]">
                      Stay Purpose · {HOTEL_CONFIG.property.roomCategory}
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
                for our {HOTEL_CONFIG.property.roomCategory}. Reception will confirm
                current tariff and room availability directly.
              </p>

              <div className="bg-[#FCFAF6] border border-[#202D29]/12 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                  <span className="text-[#6F7D70]">Room Inventory</span>
                  <span className="font-medium text-[#202D29] text-right">
                    {HOTEL_CONFIG.property.totalRooms} AC Rooms · {HOTEL_CONFIG.property.floors} Floors
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10 tabular-nums">
                  <span className="text-[#6F7D70]">Check-in / Check-out</span>
                  <span className="font-medium text-[#202D29] text-right">
                    {HOTEL_CONFIG.property.checkInTime} / {HOTEL_CONFIG.property.checkOutTime}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6F7D70]">Applicable Tariff</span>
                  <span className="font-medium text-[#202D29] text-right">
                    Confirmed by reception
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#202D29]/12 space-y-2 text-sm tabular-nums">
                <p className="text-xs text-[#6F7D70]">Direct Telephone Support</p>
                <a
                  href={HOTEL_CONFIG.contact.mobileHref}
                  className="inline-flex items-center gap-2 min-h-[38px] font-medium text-[#202D29] hover:text-[#8C7046]"
                >
                  <Phone className="w-4 h-4 text-[#A88A5C]" />
                  <span>{HOTEL_CONFIG.contact.mobileDisplay}</span>
                </a>
                <div>
                  <a
                    href={HOTEL_CONFIG.contact.landlineHref}
                    className="inline-flex items-center gap-2 min-h-[38px] font-medium text-[#202D29] hover:text-[#8C7046]"
                  >
                    <Phone className="w-4 h-4 text-[#A88A5C]" />
                    <span>{HOTEL_CONFIG.contact.landlineDisplay}</span>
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
