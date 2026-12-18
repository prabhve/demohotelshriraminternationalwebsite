import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Check, Phone } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { trackMonitoringEvent } from '../services/monitoringService';
import { PageHeader } from '../components/ui/PageHeader';
import { HotelImage } from '../components/ui/HotelImage';
import { Reveal } from '../components/ui/Reveal';
import { MaskReveal } from '../components/motion/MaskReveal';
import { ParallaxFrame } from '../components/motion/ParallaxFrame';
import { EditorialLine } from '../components/motion/EditorialLine';
import { StaggerGroup, StaggerItem } from '../components/motion/StaggerGroup';
import { TiltCard } from '../components/interactions/TiltCard';
import { BanquetEnquiryForm } from '../components/forms';

export default function BanquetPage() {
  const { hotelConfig, images, banquetCopy, banquetFeatures, publishedEvents, routeSeo } =
    useSiteContent();
  const banquetEvents = publishedEvents.filter(
    (ev) =>
      ev.status === 'published' &&
      (ev.placements?.includes('banquet') || ev.placements?.includes('events_listing'))
  );

  return (
    <>
      <PageHeader
        kicker={banquetCopy.headerKicker}
        title={banquetCopy.headerTitle}
        description={banquetCopy.headerDescription}
        breadcrumbs={routeSeo['/banquet']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'Banquet & Events', path: '/banquet' }]}
      />

      {/* Visual Feature Section */}
      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
            <MaskReveal className="lg:col-span-7">
              <TiltCard maxTilt={3.5}>
                <ParallaxFrame
                  offsetPx={22}
                  className="aspect-[16/10] border border-[#202D29]/12"
                >
                  <HotelImage
                    src={banquetCopy.bannerImageSrc || images.banquetHall.src}
                    alt={images.banquetHall.alt}
                    width={images.banquetHall.width}
                    height={images.banquetHall.height}
                    containerClassName="w-full h-full"
                    priority
                  />
                </ParallaxFrame>
              </TiltCard>
              <p className="mt-3 text-xs text-[#6F7D70]">
                {banquetCopy.bannerCaption ||
                  'Indoor air-conditioned banquet and conference hall featuring a built-in raised stage at Hotel Shri Ram International.'}
              </p>
            </MaskReveal>

            <Reveal className="lg:col-span-5 space-y-5 sm:space-y-6" delay={0.08}>
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                {banquetCopy.sectionKicker}
              </p>
              <h2 className="sri-section-title font-display text-[#202D29]">
                {banquetCopy.sectionHeadline}
              </h2>
              <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
                {banquetCopy.sectionDescription}
              </p>

              <div className="pt-4 border-t border-[#202D29]/12">
                <h3 className="font-display text-lg text-[#202D29] mb-3">
                  Suitable Occasions
                </h3>
                <ul className="space-y-2.5 text-sm text-[#242724]">
                  {banquetCopy.occasions.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#A88A5C] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 space-y-4">
                <p className="text-xs text-[#6F7D70] leading-relaxed">
                  {banquetCopy.hallCapacityNote ||
                    'Hall seating layouts, catering details, and applicable charges are shared directly by hotel management based on your event date and guest count.'}
                </p>
                {(banquetCopy.ctaPath || '#banquet-enquiry').startsWith('#') ? (
                  <a
                    href={banquetCopy.ctaPath || '#banquet-enquiry'}
                    className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2.5 px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors group"
                  >
                    <span>{banquetCopy.ctaLabel || 'Enquire for Your Event'}</span>
                    <ArrowRight className="w-4 h-4 text-[#D6BE96] transition-transform duration-150 group-hover:translate-x-0.5" />
                  </a>
                ) : (
                  <Link
                    to={banquetCopy.ctaPath || '/contact'}
                    className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2.5 px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors group"
                  >
                    <span>{banquetCopy.ctaLabel || 'Enquire for Your Event'}</span>
                    <ArrowRight className="w-4 h-4 text-[#D6BE96] transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Link>
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Hall Highlights */}
      <section className="sri-section-compact bg-[#F2EEE5] border-y border-[#202D29]/10">
        <div className="sri-container">
          <StaggerGroup className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {banquetFeatures.map((feature, idx) => (
              <StaggerItem key={feature.title}>
                <div className="h-full bg-[#FCFAF6] border border-[#202D29]/10 p-5 sm:p-6 hover:border-[#A88A5C]/45 hover:-translate-y-0.5 transition-all duration-200 hover:shadow-[0_6px_18px_rgba(32,45,41,0.06)]">
                  <p className="text-xs text-[#8C7046] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </p>
                  <h3 className="font-display text-lg sm:text-xl text-[#202D29] mt-2">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-[#525852] mt-2 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>

      {/* Published Upcoming Events & Gatherings */}
      {banquetEvents.length > 0 && (
        <section className="sri-section-compact bg-[#FCFAF6] border-b border-[#202D29]/10">
          <div className="sri-container">
            <Reveal className="max-w-2xl mb-7">
              <p className="font-accent italic text-lg text-[#8C7046]">
                Scheduled &amp; Featured Events
              </p>
              <h2 className="sri-section-title font-display text-[#202D29] mt-1">
                Upcoming Gatherings &amp; Programs
              </h2>
            </Reveal>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {banquetEvents.map((ev) => (
                <article
                  key={ev.id}
                  className="bg-[#F2EEE5]/60 border border-[#202D29]/12 flex flex-col justify-between overflow-hidden"
                >
                  {ev.bannerImage && (
                    <div className="aspect-[16/9] bg-[#E6DFD1] overflow-hidden">
                      <HotelImage
                        src={ev.bannerImage}
                        alt={ev.title}
                        containerClassName="w-full h-full"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-5 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="inline-flex items-center gap-1.5 text-xs text-[#8C7046] tabular-nums">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {ev.eventDate || 'Upcoming'}
                          {ev.eventTime ? ` · ${ev.eventTime}` : ''}
                        </span>
                      </p>
                      <h3 className="font-display text-xl text-[#202D29] mt-1">
                        <Link to={`/events/${ev.slug}`} className="hover:text-[#8C7046]">
                          {ev.title}
                        </Link>
                      </h3>
                      <p className="text-sm text-[#525852] mt-1.5 leading-relaxed">
                        {ev.description}
                      </p>
                    </div>
                    <div className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <Link
                        to={`/events/${ev.slug}`}
                        className="font-medium text-[#8C7046] hover:text-[#202D29]"
                      >
                        Event Details
                      </Link>
                      <a
                        href="#banquet-enquiry"
                        className="inline-flex items-center gap-1.5 font-medium text-[#202D29] hover:text-[#8C7046]"
                      >
                        <span>{ev.ctaLabel || 'Enquire About Similar Event'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Dedicated Event Enquiry Form */}
      <section id="banquet-enquiry" className="sri-section scroll-mt-20 md:scroll-mt-24 bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
            <Reveal className="lg:col-span-4 lg:sticky lg:top-24 space-y-4 sm:space-y-5">
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                Plan Your Event
              </p>
              <h2 className="sri-section-title font-display text-[#202D29]">
                Banquet &amp; Conference Enquiry
              </h2>
              <EditorialLine tone="bronze" className="max-w-20" />
              <p className="text-sm text-[#525852] leading-relaxed">
                Share your occasion, preferred date, expected guest count, and any
                stage or catering preferences. Submitting prepares a structured WhatsApp
                enquiry for our reception team.
              </p>

              <div className="bg-[#F2EEE5] border border-[#202D29]/12 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                  <span className="text-[#6F7D70]">Venue</span>
                  <span className="font-medium text-[#202D29] text-right">
                    Indoor AC Hall
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                  <span className="text-[#6F7D70]">Focal Setup</span>
                  <span className="font-medium text-[#202D29] text-right">
                    Raised Stage Available
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6F7D70]">Guest Support</span>
                  <span className="font-medium text-[#202D29] text-right">
                    {hotelConfig.property.totalRooms} Rooms · Parking · Backup
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#202D29]/12 space-y-2.5 text-sm">
                <p className="text-xs font-medium text-[#6F7D70]">Direct Event Assistance</p>
                <div className="grid grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-1 gap-2">
                  <a
                    href={hotelConfig.contact.mobileHref}
                    onClick={() => void trackMonitoringEvent('call_click', '/banquet', 'Banquet Mobile')}
                    className="flex items-center justify-between min-[415px]:justify-start lg:justify-between xl:justify-start gap-2.5 px-3.5 py-2.5 min-h-[44px] bg-[#F2EEE5]/75 border border-[#202D29]/12 hover:border-[#A88A5C] transition-colors group"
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
                    onClick={() => void trackMonitoringEvent('call_click', '/banquet', 'Banquet Landline')}
                    className="flex items-center justify-between min-[415px]:justify-start lg:justify-between xl:justify-start gap-2.5 px-3.5 py-2.5 min-h-[44px] bg-[#F2EEE5]/75 border border-[#202D29]/12 hover:border-[#A88A5C] transition-colors group"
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
              <div className="bg-[#FCFAF6] border border-[#202D29]/14 p-4 min-[360px]:p-5 sm:p-8 lg:p-10 shadow-[0_8px_24px_rgba(32,45,41,0.04)]">
                <BanquetEnquiryForm idPrefix="banquet-page" />
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
