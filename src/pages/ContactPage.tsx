import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { trackMonitoringEvent } from '../services/monitoringService';
import type { StayPurpose } from '../types/hotel';
import { PageHeader } from '../components/ui/PageHeader';
import { UnifiedEnquiryForm } from '../components/forms/UnifiedEnquiryForm';
import { ExternalTrustSection } from '../components/sections/ExternalTrustSection';
import { Reveal } from '../components/ui/Reveal';
import { EditorialLine } from '../components/motion/EditorialLine';
import { TextMaskReveal } from '../components/motion/TextMaskReveal';
import { StaggerGroup, StaggerItem } from '../components/motion/StaggerGroup';

const VALID_PURPOSES: StayPurpose[] = [
  'Individual Stay',
  'Business / Corporate Visit',
  'Family Stay',
  'Group Stay',
];

export default function ContactPage() {
  const { hotelConfig, contactContent, pageCopy, routeSeo } = useSiteContent();
  const [searchParams] = useSearchParams();

  const initialFormProps = useMemo(() => {
    const typeParam = searchParams.get('type');
    const defaultMode: 'room' | 'banquet' | 'dining' | 'general' =
      typeParam === 'banquet' || typeParam === 'dining' || typeParam === 'general'
        ? typeParam
        : 'room';

    const purposeParam = searchParams.get('purpose') as StayPurpose | null;
    const initialPurpose: StayPurpose =
      purposeParam && VALID_PURPOSES.includes(purposeParam)
        ? purposeParam
        : 'Individual Stay';

    const adultsNum = Number(searchParams.get('adults'));
    const roomsNum = Number(searchParams.get('rooms'));

    return {
      defaultMode,
      initialCheckIn: searchParams.get('checkIn') || undefined,
      initialCheckOut: searchParams.get('checkOut') || undefined,
      initialAdults:
        Number.isFinite(adultsNum) && adultsNum >= 1 ? Math.min(80, adultsNum) : 2,
      initialRooms:
        Number.isFinite(roomsNum) && roomsNum >= 1 ? Math.min(40, roomsNum) : 1,
      initialPurpose,
    };
  }, [searchParams]);

  return (
    <>
      <PageHeader
        kicker={pageCopy.contact.headerKicker}
        title={pageCopy.contact.headerTitle}
        description={pageCopy.contact.headerDescription}
        breadcrumbs={routeSeo['/contact']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'Contact Reception', path: '/contact' }]}
      />

      <section id="enquiry-desk" className="sri-section-compact bg-[#FCFAF6] scroll-mt-20 md:scroll-mt-24">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
            {/* Left: Direct Reception Details */}
            <Reveal className="lg:col-span-4 lg:sticky lg:top-24 space-y-5 sm:space-y-6">
              <div>
                <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                  {pageCopy.contact.sectionKicker || 'Direct Reception Desk'}
                </p>
                <TextMaskReveal>
                  <h2 className="sri-section-title font-display text-[#202D29] mt-1">
                    {pageCopy.contact.sectionHeadline || 'Speak or Write to Us'}
                  </h2>
                </TextMaskReveal>
                <EditorialLine tone="bronze" className="max-w-20 my-3.5" />
                <p className="text-sm text-[#525852] leading-relaxed">
                  {pageCopy.contact.sectionDescription ||
                    'Room availability, current tariffs, extra beds, and banquet hall arrangements are confirmed directly by our reception desk.'}
                </p>
              </div>

              <StaggerGroup className="bg-[#F2EEE5] border border-[#202D29]/12 p-5 sm:p-6 space-y-4 sm:space-y-5 text-sm shadow-[0_8px_24px_rgba(32,45,41,0.04)]">
                <StaggerItem className="grid grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  <a
                    href={hotelConfig.contact.mobileHref}
                    onClick={() => void trackMonitoringEvent('call_click', '/contact', 'Contact Mobile')}
                    className="flex items-center justify-between min-[415px]:justify-start lg:justify-between xl:justify-start gap-2.5 px-3.5 py-2.5 min-h-[46px] bg-[#FCFAF6] border border-[#202D29]/10 hover:border-[#A88A5C] transition-colors group"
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
                    onClick={() => void trackMonitoringEvent('call_click', '/contact', 'Contact Landline')}
                    className="flex items-center justify-between min-[415px]:justify-start lg:justify-between xl:justify-start gap-2.5 px-3.5 py-2.5 min-h-[46px] bg-[#FCFAF6] border border-[#202D29]/10 hover:border-[#A88A5C] transition-colors group"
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
                </StaggerItem>

                <StaggerItem className="flex items-start gap-3 pt-4 border-t border-[#202D29]/10">
                  <Mail className="w-4 h-4 text-[#A88A5C] shrink-0 mt-1" />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6F7D70]">Email</p>
                    <a
                      href={hotelConfig.contact.emailHref}
                      className="inline-flex items-center min-h-[34px] font-medium text-[#202D29] hover:text-[#8C7046] transition-colors break-all mt-0.5"
                    >
                      {hotelConfig.contact.email}
                    </a>
                  </div>
                </StaggerItem>

                <StaggerItem className="flex items-start gap-3 pt-4 border-t border-[#202D29]/10">
                  <MapPin className="w-4 h-4 text-[#A88A5C] shrink-0 mt-1" />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6F7D70]">Address</p>
                    <address className="not-italic text-[#242724] leading-relaxed mt-0.5">
                      {hotelConfig.address.full}
                    </address>
                  </div>
                </StaggerItem>

                <StaggerItem className="flex items-start gap-3 pt-4 border-t border-[#202D29]/10 tabular-nums">
                  <Clock className="w-4 h-4 text-[#A88A5C] shrink-0 mt-1" />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6F7D70]">Check-in &amp; Check-out</p>
                    <p className="text-[#242724] mt-0.5">
                      Check-in: {hotelConfig.property.checkInTime} · Check-out:{' '}
                      {hotelConfig.property.checkOutTime}
                    </p>
                  </div>
                </StaggerItem>
                {(contactContent.tariffNote || contactContent.confirmationGuidance) && (
                  <StaggerItem className="pt-4 border-t border-[#202D29]/10 space-y-1.5 text-xs text-[#525852]">
                    {contactContent.tariffNote && (
                      <p className="font-medium text-[#202D29]">{contactContent.tariffNote}</p>
                    )}
                    {contactContent.confirmationGuidance && (
                      <p className="leading-relaxed">{contactContent.confirmationGuidance}</p>
                    )}
                  </StaggerItem>
                )}
              </StaggerGroup>
            </Reveal>

            {/* Right: Reusable Enquiry System */}
            <Reveal className="lg:col-span-8 space-y-4" delay={0.08}>
              {(contactContent.formSectionTitle || contactContent.formIntro) && (
                <div className="bg-[#F2EEE5]/70 border border-[#202D29]/12 px-5 py-4">
                  {contactContent.formSectionKicker && (
                    <p className="text-[11px] uppercase tracking-[0.14em] font-medium text-[#8C7046]">
                      {contactContent.formSectionKicker}
                    </p>
                  )}
                  {contactContent.formSectionTitle && (
                    <h3 className="font-display text-lg sm:text-xl text-[#202D29] mt-0.5">
                      {contactContent.formSectionTitle}
                    </h3>
                  )}
                  {contactContent.formIntro && (
                    <p className="text-xs sm:text-sm text-[#525852] mt-1 leading-relaxed">
                      {contactContent.formIntro}
                    </p>
                  )}
                </div>
              )}
              <UnifiedEnquiryForm {...initialFormProps} />
            </Reveal>
          </div>
        </div>
      </section>

      <ExternalTrustSection />
    </>
  );
}
