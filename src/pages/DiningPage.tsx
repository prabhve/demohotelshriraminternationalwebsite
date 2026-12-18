import { useState } from 'react';
import { ArrowRight, Check, Phone } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { trackMonitoringEvent } from '../services/monitoringService';
import type { DiningVenuePreference } from '../types/hotel';
import { PageHeader } from '../components/ui/PageHeader';
import { HotelImage } from '../components/ui/HotelImage';
import { Reveal } from '../components/ui/Reveal';
import { MaskReveal } from '../components/motion/MaskReveal';
import { ParallaxFrame } from '../components/motion/ParallaxFrame';
import { EditorialLine } from '../components/motion/EditorialLine';
import { TiltCard } from '../components/interactions/TiltCard';
import { DiningExperienceShowcase } from '../components/dining/DiningExperienceShowcase';
import { DiningEnquiryForm } from '../components/forms';

export default function DiningPage() {
  const { hotelConfig, diningVenues, diningContent, images, pageCopy, routeSeo } = useSiteContent();
  const visibleVenues = diningVenues.filter((v) => v.visible !== false);
  const platinumCafe = visibleVenues.find((v) => v.id === 'platinum-cafe');
  const hillsBar = visibleVenues.find((v) => v.id === 'hills-bar-lounge');
  const platinumCafeImage = platinumCafe?.customMediaSrc
    ? { ...images.platinumCafe, src: platinumCafe.customMediaSrc }
    : images.platinumCafe;
  const hillsBarImage = hillsBar?.customMediaSrc
    ? { ...images.hillsBarLounge, src: hillsBar.customMediaSrc }
    : images.hillsBarLounge;
  const [selectedVenue, setSelectedVenue] = useState<DiningVenuePreference>(
    'In-House Multicuisine Restaurant'
  );

  const jumpToEnquiry = (venue: DiningVenuePreference) => {
    setSelectedVenue(venue);
    const el = document.getElementById('dining-enquiry');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <>
      <PageHeader
        kicker={pageCopy.dining.headerKicker}
        title={pageCopy.dining.headerTitle}
        description={pageCopy.dining.headerDescription}
        breadcrumbs={routeSeo['/dining']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'Dining & Lounge', path: '/dining' }]}
      />

      {/* Interactive Category Showcase */}
      <DiningExperienceShowcase onSelectVenueForEnquiry={setSelectedVenue} />

      {/* Editorial Feature — Platinum Cafe */}
      {platinumCafe && (
        <section className="sri-section bg-[#F2EEE5] border-y border-[#202D29]/10">
          <div className="sri-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-14 items-center">
              <Reveal className="lg:col-span-6 space-y-4 sm:space-y-5 order-2 lg:order-1">
                <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                  {platinumCafe.index}. {platinumCafe.subtitle}
                </p>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  {platinumCafe.name}
                </h2>
                <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                  {platinumCafe.description}
                </p>
                <ul className="space-y-2.5 pt-2 sm:pt-3">
                  {platinumCafe.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#242724]"
                    >
                      <Check className="w-4 h-4 text-[#A88A5C] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => jumpToEnquiry('Platinum Cafe')}
                    className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#202D29] hover:text-[#8C7046] transition-colors group cursor-pointer"
                  >
                    <span>{platinumCafe.ctaLabel || 'Enquire About Platinum Cafe'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </Reveal>

              <MaskReveal className="lg:col-span-6 order-1 lg:order-2" delay={0.08}>
                {platinumCafeImage && (
                  <TiltCard maxTilt={3.5}>
                    <ParallaxFrame
                      offsetPx={20}
                      className="aspect-[16/11] border border-[#202D29]/12"
                    >
                      <HotelImage
                        src={platinumCafeImage.src}
                        alt={platinumCafeImage.alt}
                        width={platinumCafeImage.width}
                        height={platinumCafeImage.height}
                        containerClassName="w-full h-full"
                      />
                    </ParallaxFrame>
                  </TiltCard>
                )}
              </MaskReveal>
            </div>
          </div>
        </section>
      )}

      {/* Editorial Feature — Hills Bar & Lounge */}
      {hillsBar && (
        <section className="sri-section bg-[#FCFAF6]">
          <div className="sri-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-14 items-center">
              <MaskReveal className="lg:col-span-6">
                {hillsBarImage && (
                  <TiltCard maxTilt={3.5}>
                    <ParallaxFrame
                      offsetPx={20}
                      className="aspect-[16/11] border border-[#202D29]/12"
                    >
                      <HotelImage
                        src={hillsBarImage.src}
                        alt={hillsBarImage.alt}
                        width={hillsBarImage.width}
                        height={hillsBarImage.height}
                        containerClassName="w-full h-full"
                      />
                    </ParallaxFrame>
                  </TiltCard>
                )}
              </MaskReveal>

              <Reveal className="lg:col-span-6 space-y-4 sm:space-y-5" delay={0.08}>
                <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                  {hillsBar.index}. {hillsBar.subtitle}
                </p>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  {hillsBar.name}
                </h2>
                <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                  {hillsBar.description}
                </p>
                <ul className="space-y-2.5 pt-2 sm:pt-3">
                  {hillsBar.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#242724]"
                    >
                      <Check className="w-4 h-4 text-[#A88A5C] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => jumpToEnquiry('Hills Bar & Lounge')}
                    className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors cursor-pointer group"
                  >
                    <span>{hillsBar.ctaLabel || 'Enquire About Dining or Group Meals'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </Reveal>
            </div>
          </div>
        </section>
      )}

      {/* Dedicated Dining & Group Meal Enquiry Form */}
      <section
        id="dining-enquiry"
        className="sri-section bg-[#F2EEE5] border-t border-[#202D29]/10 scroll-mt-20 md:scroll-mt-24"
      >
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
            <Reveal className="lg:col-span-4 lg:sticky lg:top-24 space-y-4 sm:space-y-5">
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                {diningContent.enquiryKicker || 'Culinary Coordination'}
              </p>
              <h2 className="sri-section-title font-display text-[#202D29]">
                {diningContent.enquiryHeadline || 'Menu & Group Dining Enquiry'}
              </h2>
              <EditorialLine tone="bronze" className="max-w-20" />
              <p className="text-sm text-[#525852] leading-relaxed">
                {diningContent.enquiryDescription ||
                  'Planning a family dinner, group meal, Platinum Cafe visit, or lounge gathering? Send your venue and cuisine preferences directly to our team for current menu details and assistance.'}
              </p>

              <div className="bg-[#FCFAF6] border border-[#202D29]/12 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                  <span className="text-[#6F7D70]">Kitchen Focus</span>
                  <span className="font-medium text-[#202D29] text-right">
                    North Indian &amp; Chinese
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                  <span className="text-[#6F7D70]">On-Site Venues</span>
                  <span className="font-medium text-[#202D29] text-right">
                    Restaurant, Cafe &amp; Lounge
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6F7D70]">In-Room Dining</span>
                  <span className="font-medium text-[#202D29] text-right">
                    {diningContent.roomServiceBadge || 'Room Service Available'}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#202D29]/12 space-y-2.5 text-sm">
                <p className="text-xs font-medium text-[#6F7D70]">Direct Dining Desk</p>
                <div className="grid grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-1 gap-2">
                  <a
                    href={hotelConfig.contact.mobileHref}
                    onClick={() => void trackMonitoringEvent('call_click', '/dining', 'Dining Mobile')}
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
                    onClick={() => void trackMonitoringEvent('call_click', '/dining', 'Dining Landline')}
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
                <DiningEnquiryForm
                  idPrefix="dining-page"
                  defaultVenue={selectedVenue}
                />
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
