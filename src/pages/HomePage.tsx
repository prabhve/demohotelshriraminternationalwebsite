import { Suspense, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  MapPin,
  Phone,
  UtensilsCrossed,
} from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { trackMonitoringEvent } from '../services/monitoringService';
import { HomeHero } from '../components/hero/HomeHero';
import { QuickBookingBar } from '../components/booking/QuickBookingBar';
import { RoomExplorer } from '../components/room-explorer/RoomExplorer';
import { ExternalTrustSection } from '../components/sections/ExternalTrustSection';
import { HotelImage } from '../components/ui/HotelImage';
import { Reveal } from '../components/ui/Reveal';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { MaskReveal } from '../components/motion/MaskReveal';
import { ParallaxFrame } from '../components/motion/ParallaxFrame';
import { EditorialLine } from '../components/motion/EditorialLine';
import { TextMaskReveal } from '../components/motion/TextMaskReveal';
import { StaggerGroup, StaggerItem } from '../components/motion/StaggerGroup';
import { TiltCard } from '../components/interactions/TiltCard';
import type { HomeSectionKey } from '../types/admin';

const RoomEnquiryModal = lazyWithRetry(() =>
  import('../components/room-explorer/RoomEnquiryModal').then((m) => ({
    default: m.RoomEnquiryModal,
  }))
);

export default function HomePage() {
  const {
    hotelConfig,
    images,
    homeCopy,
    homeSections,
    diningVenues,
    quickHighlights,
    nearbyLandmarks,
    publishedEvents,
  } = useSiteContent();
  const [bookingModalOpen, setBookingModalOpen] = useState(false);

  const visibleDining = useMemo(
    () => diningVenues.filter((v) => v.visible !== false),
    [diningVenues]
  );
  const platinumCafe =
    visibleDining.find((v) => v.id === 'platinum-cafe') || visibleDining[0];
  const hillsBar =
    visibleDining.find((v) => v.id === 'hills-bar-lounge') || visibleDining[1];
  const multicuisine =
    visibleDining.find((v) => v.id === 'multicuisine-restaurant') || visibleDining[0];

  const homepageEvents = useMemo(
    () =>
      publishedEvents.filter(
        (ev) => ev.status === 'published' && ev.placements?.includes('homepage')
      ),
    [publishedEvents]
  );

  const sectionElements: Record<HomeSectionKey, ReactNode> = {
    highlights: (
      <section aria-label="Property highlights" className="bg-[#202D29] text-[#FCFAF6]">
        <div className="sri-container py-5 sm:py-6">
          <StaggerGroup
            stagger={0.055}
            className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-y-4 sm:gap-y-5 gap-x-5 sm:gap-x-6 lg:divide-x lg:divide-[#FCFAF6]/15"
          >
            {quickHighlights.map((item, idx) => (
              <StaggerItem key={item.label} className={idx > 0 ? 'lg:pl-6' : ''}>
                <p className="font-display text-[15px] min-[360px]:text-base sm:text-lg text-[#FCFAF6] leading-snug">
                  {item.label}
                </p>
                <p className="text-xs text-[#D6BE96]/90 mt-0.5 leading-snug">
                  {item.detail}
                </p>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>
    ),
    bookingBar: <QuickBookingBar />,
    intro: (
      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-16 items-center">
            <MaskReveal className="lg:col-span-5">
              <TiltCard maxTilt={3.5} className="relative">
                <ParallaxFrame
                  offsetPx={24}
                  className="aspect-[4/3] sm:aspect-[4/5] max-h-[540px] border border-[#202D29]/10"
                >
                  <HotelImage
                    src={images.exteriorVertical.src}
                    alt={images.exteriorVertical.alt}
                    width={images.exteriorVertical.width}
                    height={images.exteriorVertical.height}
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover object-top"
                  />
                </ParallaxFrame>
              </TiltCard>
              <p className="mt-3 text-xs text-[#6F7D70] flex flex-wrap items-center justify-between gap-2">
                <span>Three-storey elevation at {hotelConfig.address.line1}</span>
                <span className="tabular-nums">
                  {hotelConfig.address.corridor}, {hotelConfig.address.locality}
                </span>
              </p>
            </MaskReveal>

            <Reveal className="lg:col-span-7 space-y-5 sm:space-y-6" delay={0.08}>
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                {homeCopy.introKicker}
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  {homeCopy.introHeadline}
                </h2>
              </TextMaskReveal>
              <EditorialLine tone="bronze" className="max-w-24" />
              <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                {homeCopy.introPara1}
              </p>
              <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                {homeCopy.introPara2}
              </p>

              <StaggerGroup className="pt-4 border-t border-[#202D29]/12 grid grid-cols-3 gap-3 sm:gap-6">
                <StaggerItem>
                  <p className="font-display text-lg min-[360px]:text-xl sm:text-2xl text-[#202D29] tabular-nums">
                    {hotelConfig.property.totalRooms}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#6F7D70] mt-1 leading-snug">
                    Furnished AC rooms
                  </p>
                </StaggerItem>
                <StaggerItem>
                  <p className="font-display text-lg min-[360px]:text-xl sm:text-2xl text-[#202D29] tabular-nums">
                    {hotelConfig.property.checkInTime}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#6F7D70] mt-1 leading-snug">
                    Standard check-in
                  </p>
                </StaggerItem>
                <StaggerItem>
                  <p className="font-display text-lg min-[360px]:text-xl sm:text-2xl text-[#202D29] tabular-nums">
                    {hotelConfig.property.checkOutTime}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#6F7D70] mt-1 leading-snug">
                    Standard check-out
                  </p>
                </StaggerItem>
              </StaggerGroup>

              <div className="pt-2">
                <Link
                  to="/about"
                  className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#202D29] hover:text-[#8C7046] transition-colors group"
                >
                  <span>Read About the Property</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    ),
    roomExplorer: (
      <section className="sri-section bg-[#F2EEE5] border-y border-[#202D29]/10">
        <div className="sri-container">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-8 sm:mb-10">
            <Reveal className="max-w-2xl">
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                Interactive Room Explorer
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29] mt-1">
                  Inspect Our {hotelConfig.property.roomCategory}
                </h2>
              </TextMaskReveal>
            </Reveal>
            <Reveal delay={0.05}>
              <Link
                to="/accommodation"
                className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#202D29] hover:text-[#8C7046] transition-colors group"
              >
                <span>View Full Accommodation Page</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            </Reveal>
          </div>

          <RoomExplorer compact />
        </div>
      </section>
    ),
    dining: (
      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-8 sm:mb-12">
            <Reveal className="max-w-2xl">
              <p className="font-accent italic text-lg md:text-xl text-[#8C7046]">
                Culinary &amp; Evening Spaces
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29] mt-1">
                  Dining, Cafe &amp; Indoor Lounge
                </h2>
              </TextMaskReveal>
            </Reveal>
            <Reveal delay={0.05}>
              <Link
                to="/dining"
                className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#202D29] hover:text-[#8C7046] transition-colors group"
              >
                <span>Explore All Dining Spaces</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            </Reveal>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 lg:gap-8">
            {platinumCafe && (
              <MaskReveal className="md:col-span-1 lg:col-span-6 flex flex-col">
                <TiltCard
                  maxTilt={3.5}
                  className="flex-1 flex flex-col bg-[#F2EEE5]/60 border border-[#202D29]/10 hover:border-[#A88A5C]/45 transition-colors group"
                >
                  <ParallaxFrame offsetPx={18} className="aspect-[16/10]">
                    <HotelImage
                      src={platinumCafe.customMediaSrc || images.platinumCafe.src}
                      alt={images.platinumCafe.alt}
                      width={images.platinumCafe.width}
                      height={images.platinumCafe.height}
                      containerClassName="w-full h-full"
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                    />
                  </ParallaxFrame>
                  <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-[#8C7046]">{platinumCafe.subtitle}</p>
                      <h3 className="font-display text-xl sm:text-2xl text-[#202D29] mt-1.5">
                        {platinumCafe.name}
                      </h3>
                      <p className="text-sm text-[#525852] mt-2.5 sm:mt-3 leading-relaxed">
                        {platinumCafe.description}
                      </p>
                    </div>
                  </div>
                </TiltCard>
              </MaskReveal>
            )}

            {hillsBar && (
              <MaskReveal className="md:col-span-1 lg:col-span-6 flex flex-col" delay={0.07}>
                <TiltCard
                  maxTilt={3.5}
                  className="flex-1 flex flex-col bg-[#F2EEE5]/60 border border-[#202D29]/10 hover:border-[#A88A5C]/45 transition-colors group"
                >
                  <ParallaxFrame offsetPx={18} className="aspect-[16/10]">
                    <HotelImage
                      src={hillsBar.customMediaSrc || images.hillsBarLounge.src}
                      alt={images.hillsBarLounge.alt}
                      width={images.hillsBarLounge.width}
                      height={images.hillsBarLounge.height}
                      containerClassName="w-full h-full"
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                    />
                  </ParallaxFrame>
                  <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-[#8C7046]">{hillsBar.subtitle}</p>
                      <h3 className="font-display text-xl sm:text-2xl text-[#202D29] mt-1.5">
                        {hillsBar.name}
                      </h3>
                      <p className="text-sm text-[#525852] mt-2.5 sm:mt-3 leading-relaxed">
                        {hillsBar.description}
                      </p>
                    </div>
                  </div>
                </TiltCard>
              </MaskReveal>
            )}

            {multicuisine && (
              <Reveal
                className="md:col-span-2 lg:col-span-12 bg-[#F2EEE5] border border-[#202D29]/10 p-5 sm:p-8 lg:p-10"
                delay={0.1}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="inline-flex items-center gap-2 text-xs text-[#8C7046]">
                      <UtensilsCrossed className="w-4 h-4 shrink-0" />
                      <span>{multicuisine.subtitle}</span>
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl text-[#202D29]">
                      {multicuisine.name}
                    </h3>
                    <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
                      {multicuisine.description}
                    </p>
                  </div>
                  <div className="lg:col-span-5 flex flex-col items-stretch sm:items-start lg:items-end justify-between gap-4">
                    <p className="text-xs sm:text-sm text-[#242724] lg:text-right lg:max-w-[23rem] leading-relaxed">
                      {multicuisine.highlights.slice(0, 3).join(' · ')}
                    </p>
                    <Link
                      to="/dining#dining-enquiry"
                      className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors text-center min-[360px]:whitespace-nowrap group"
                    >
                      <span>Request Menu &amp; Dining Enquiry</span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5 shrink-0" />
                    </Link>
                  </div>
                </div>
              </Reveal>
            )}
          </div>
        </div>
      </section>
    ),
    banquet: (
      <section className="sri-section bg-[#202D29] text-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            <Reveal className="lg:col-span-5 space-y-5 order-2 lg:order-1">
              <p className="font-accent italic text-lg sm:text-xl text-[#D6BE96]">
                {homeCopy.banquetKicker}
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#FCFAF6]">
                  {homeCopy.banquetHeadline}
                </h2>
              </TextMaskReveal>
              <EditorialLine tone="bronze" className="max-w-24" />
              <p className="text-sm sm:text-base text-[#FCFAF6]/80 leading-relaxed">
                {homeCopy.banquetDescription}
              </p>
              <div className="pt-2 flex flex-col min-[415px]:flex-row min-[415px]:flex-wrap gap-3">
                <Link
                  to="/banquet"
                  className="w-full min-[415px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#A88A5C] text-[#FCFAF6] text-sm font-medium hover:bg-[#94774A] transition-colors group"
                >
                  <span>Explore Banquet Hall</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to="/facilities"
                  className="w-full min-[415px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 border border-[#FCFAF6]/30 text-[#FCFAF6] text-sm font-medium hover:border-[#D6BE96] transition-colors"
                >
                  <span>Explore All Facilities</span>
                </Link>
              </div>
            </Reveal>

            <MaskReveal className="lg:col-span-7 order-1 lg:order-2" delay={0.08}>
              <TiltCard maxTilt={3.5} glare={false}>
                <ParallaxFrame
                  offsetPx={22}
                  className="aspect-[16/10] border border-[#FCFAF6]/15"
                >
                  <HotelImage
                    src={images.banquetHall.src}
                    alt={images.banquetHall.alt}
                    width={images.banquetHall.width}
                    height={images.banquetHall.height}
                    containerClassName="w-full h-full"
                  />
                </ParallaxFrame>
              </TiltCard>
            </MaskReveal>
          </div>
        </div>
      </section>
    ),
    events:
      homepageEvents.length > 0 ? (
        <section className="sri-section bg-[#F2EEE5] border-y border-[#202D29]/10">
          <div className="sri-container">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-8 sm:mb-10">
              <Reveal className="max-w-2xl">
                <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                  Hosted Gatherings &amp; Announcements
                </p>
                <TextMaskReveal>
                  <h2 className="sri-section-title font-display text-[#202D29] mt-1">
                    Upcoming Events &amp; Gatherings
                  </h2>
                </TextMaskReveal>
              </Reveal>
              <Reveal delay={0.05}>
                <Link
                  to="/banquet"
                  className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#202D29] hover:text-[#8C7046] transition-colors group"
                >
                  <span>View Banquet &amp; Events Page</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              </Reveal>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {homepageEvents.map((ev) => (
                <article
                  key={ev.id}
                  className="bg-[#FCFAF6] border border-[#202D29]/12 flex flex-col justify-between overflow-hidden"
                >
                  {ev.bannerImage && (
                    <div className="aspect-[16/9] overflow-hidden bg-[#E6DFD1]">
                      <HotelImage
                        src={ev.bannerImage}
                        alt={ev.title}
                        containerClassName="w-full h-full"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#8C7046]">
                        <Calendar className="w-3.5 h-3.5" />
                        <span className="tabular-nums">
                          {ev.eventDate || 'Upcoming'}{ev.eventTime ? ` · ${ev.eventTime}` : ''}
                        </span>
                      </div>
                      <h3 className="font-display text-xl text-[#202D29] mt-1.5">
                        {ev.title}
                      </h3>
                      <p className="text-sm text-[#525852] mt-2 leading-relaxed line-clamp-3">
                        {ev.description}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#202D29]/10 flex items-center justify-between gap-2 text-xs text-[#6F7D70]">
                      <span className="truncate">{ev.location || 'Indoor Banquet Hall'}</span>
                      <Link
                        to={ev.ctaPath || '/banquet'}
                        className="inline-flex items-center gap-1 text-[#202D29] font-medium hover:text-[#8C7046] shrink-0"
                      >
                        <span>{ev.ctaLabel || 'Enquire'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null,
    location: (
      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            <Reveal className="lg:col-span-6 space-y-5 sm:space-y-6">
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                {homeCopy.locationKicker}
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  {homeCopy.locationHeadline}
                </h2>
              </TextMaskReveal>
              <EditorialLine tone="bronze" className="max-w-24" />

              <div className="flex items-start gap-3 text-sm sm:text-base text-[#242724]">
                <MapPin className="w-5 h-5 text-[#A88A5C] shrink-0 mt-0.5" />
                <p className="leading-relaxed">{hotelConfig.address.full}</p>
              </div>

              <StaggerGroup
                stagger={0.05}
                className="border-t border-[#202D29]/12 divide-y divide-[#202D29]/10"
              >
                {nearbyLandmarks.slice(0, 4).map((landmark) => (
                  <StaggerItem
                    key={landmark.id}
                    className="py-3 sm:py-3.5 flex items-baseline justify-between gap-4 text-sm"
                  >
                    <span className="font-medium text-[#202D29]">{landmark.name}</span>
                    <span className="text-xs sm:text-sm text-[#6F7D70] tabular-nums shrink-0">
                      {landmark.approximateDistance}
                    </span>
                  </StaggerItem>
                ))}
              </StaggerGroup>
              <p className="text-xs text-[#6F7D70]">
                All landmark distances are approximate.
              </p>

              <div className="flex flex-col min-[415px]:flex-row min-[415px]:flex-wrap gap-2 pt-1">
                <Link
                  to="/location"
                  className="w-full min-[415px]:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 lg:px-3.5 xl:px-4 py-2.5 bg-[#202D29] text-[#FCFAF6] text-[13px] font-medium hover:bg-[#2F413B] transition-colors whitespace-nowrap group"
                >
                  <span>Interactive Map &amp; Directions</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5 shrink-0" />
                </Link>
                <a
                  href={hotelConfig.externalLinks.googleMapsDirections}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-[415px]:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 border border-[#202D29]/20 text-[#202D29] text-[13px] font-medium hover:bg-[#F2EEE5] transition-colors whitespace-nowrap"
                >
                  <span>Google Maps</span>
                  <ArrowUpRight className="w-4 h-4 text-[#A88A5C] shrink-0" />
                </a>
                <a
                  href={hotelConfig.contact.mobileHref}
                  onClick={() => void trackMonitoringEvent('call_click', '/', 'Home Location Call')}
                  className="w-full min-[415px]:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 border border-[#202D29]/20 text-[#202D29] text-[13px] font-medium hover:bg-[#F2EEE5] transition-colors tabular-nums whitespace-nowrap"
                >
                  <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                  <span>{hotelConfig.contact.mobileDisplay}</span>
                </a>
              </div>
            </Reveal>

            <MaskReveal className="lg:col-span-6" delay={0.08}>
              <TiltCard maxTilt={3.5}>
                <ParallaxFrame
                  offsetPx={22}
                  className="aspect-[7/8] max-h-[520px] border border-[#202D29]/10"
                >
                  <HotelImage
                    src={images.gateEntrance.src}
                    alt={images.gateEntrance.alt}
                    width={images.gateEntrance.width}
                    height={images.gateEntrance.height}
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover object-top"
                  />
                </ParallaxFrame>
              </TiltCard>
            </MaskReveal>
          </div>
        </div>
      </section>
    ),
    trust: <ExternalTrustSection />,
  };

  return (
    <>
      <HomeHero onOpenBooking={() => setBookingModalOpen(true)} />

      {homeSections
        .filter((s) => s.visible !== false)
        .map((s) => (
          <div key={s.id}>{sectionElements[s.id]}</div>
        ))}

      {bookingModalOpen && (
        <Suspense fallback={null}>
          <RoomEnquiryModal
            open={bookingModalOpen}
            onClose={() => setBookingModalOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
