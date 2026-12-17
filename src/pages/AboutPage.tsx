import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { HOTEL_CONFIG } from '../config/hotel';
import { HOTEL_IMAGES } from '../data/hotelContent';
import { ROUTE_SEO } from '../data/seoMetadata';
import { PageHeader } from '../components/ui/PageHeader';
import { HotelImage } from '../components/ui/HotelImage';
import { Reveal } from '../components/ui/Reveal';
import { MaskReveal } from '../components/motion/MaskReveal';
import { ParallaxFrame } from '../components/motion/ParallaxFrame';
import { EditorialLine } from '../components/motion/EditorialLine';
import { TextMaskReveal } from '../components/motion/TextMaskReveal';
import { StaggerGroup, StaggerItem } from '../components/motion/StaggerGroup';
import { TiltCard } from '../components/interactions/TiltCard';
import { ExternalTrustSection } from '../components/sections/ExternalTrustSection';

export default function AboutPage() {
  return (
    <>
      <PageHeader
        kicker="About the Property"
        title="Hotel Shri Ram International, Anpara"
        description="A three-storey hospitality address at Auri More along National Highway 75, uniting 40 furnished air-conditioned guest rooms, multicuisine dining, and an indoor banquet & conference hall."
        breadcrumbs={ROUTE_SEO['/about'].breadcrumbs}
      />

      {/* Property Overview */}
      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-16 items-start">
            <MaskReveal className="lg:col-span-5">
              <TiltCard maxTilt={3.5}>
                <ParallaxFrame
                  offsetPx={24}
                  className="aspect-[4/3] sm:aspect-[3/4] max-h-[540px] border border-[#202D29]/12"
                >
                  <HotelImage
                    src={HOTEL_IMAGES.exteriorVertical.src}
                    alt={HOTEL_IMAGES.exteriorVertical.alt}
                    width={HOTEL_IMAGES.exteriorVertical.width}
                    height={HOTEL_IMAGES.exteriorVertical.height}
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover object-top"
                  />
                </ParallaxFrame>
              </TiltCard>
              <p className="mt-3 text-xs text-[#6F7D70]">
                Three-storey hotel facade and arrival portico facing NH-75 at Auri More.
              </p>
            </MaskReveal>

            <Reveal className="lg:col-span-7 space-y-5 sm:space-y-6 lg:pt-2" delay={0.08}>
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                Thoughtfully Positioned at Auri More
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  Accommodation, Dining &amp; Gatherings Under One Roof
                </h2>
              </TextMaskReveal>
              <EditorialLine tone="bronze" className="max-w-24" />
              <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                Located at Auri More, Near Police Station, NH-75 in Anpara, Sonbhadra,
                Hotel Shri Ram International serves individual travellers, corporate
                guests visiting regional power projects, families, and event hosts with
                dependable comfort and straightforward hospitality.
              </p>
              <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                Our three-storey building houses 40 furnished air-conditioned double
                rooms linked by a guest elevator and backed by on-site generator power,
                daily housekeeping, Wi-Fi connectivity, laundry service, luggage storage
                assistance, travel assistance, and on-site vehicle parking.
              </p>

              <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pt-5 sm:pt-6 border-t border-[#202D29]/12">
                <StaggerItem className="bg-[#F2EEE5]/60 border border-[#202D29]/10 p-5 sm:p-6 hover:border-[#A88A5C]/45 transition-colors">
                  <h3 className="font-display text-lg sm:text-xl text-[#202D29]">
                    Three-Storey Convenience
                  </h3>
                  <p className="text-sm text-[#525852] mt-2 leading-relaxed">
                    40 furnished AC double rooms spread across three floors with elevator
                    access, bedside intercom support, and seasonal heating for winter
                    stays.
                  </p>
                </StaggerItem>
                <StaggerItem className="bg-[#F2EEE5]/60 border border-[#202D29]/10 p-5 sm:p-6 hover:border-[#A88A5C]/45 transition-colors">
                  <h3 className="font-display text-lg sm:text-xl text-[#202D29]">
                    Integrated Dining &amp; Events
                  </h3>
                  <p className="text-sm text-[#525852] mt-2 leading-relaxed">
                    In-house multicuisine kitchen, ground-floor Platinum Cafe frontage,
                    Hills Bar &amp; Lounge, and an indoor air-conditioned banquet and
                    conference hall with a raised stage.
                  </p>
                </StaggerItem>
              </StaggerGroup>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Architectural Second Composition */}
      <section className="sri-section bg-[#F2EEE5] border-t border-[#202D29]/10">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-center">
            <Reveal className="lg:col-span-6 space-y-5 order-2 lg:order-1">
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                Direct Highway &amp; Rail Access
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  Easy Orientation for Visiting Guests
                </h2>
              </TextMaskReveal>
              <EditorialLine tone="bronze" className="max-w-24" />
              <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
                Situated adjacent to Anpara Police Station along NH-75 and approximately
                1 km from Anpara Railway Station, the property offers an unmistakable
                arrival point with a covered portico and on-site vehicle parking.
              </p>
              <p className="text-sm text-[#525852] leading-relaxed">
                Standard check-in is {HOTEL_CONFIG.property.checkInTime} and standard
                check-out is {HOTEL_CONFIG.property.checkOutTime}. For room availability,
                applicable tariffs, or group arrangements, contact our reception desk
                directly via WhatsApp or telephone.
              </p>
              <div className="pt-2 flex flex-col min-[415px]:flex-row min-[415px]:flex-wrap gap-3">
                <Link
                  to="/accommodation"
                  className="w-full min-[415px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors group"
                >
                  <span>View Accommodation</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to="/contact"
                  className="w-full min-[415px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 border border-[#202D29]/20 text-[#202D29] text-sm font-medium hover:bg-[#FCFAF6] transition-colors"
                >
                  <span>Contact Reception</span>
                </Link>
              </div>
            </Reveal>

            <MaskReveal className="lg:col-span-6 order-1 lg:order-2" delay={0.08}>
              <TiltCard maxTilt={3.5}>
                <ParallaxFrame
                  offsetPx={20}
                  className="aspect-[7/8] max-h-[520px] sm:max-h-[560px] w-full border border-[#202D29]/12"
                >
                  <HotelImage
                    src={HOTEL_IMAGES.gateEntrance.src}
                    alt={HOTEL_IMAGES.gateEntrance.alt}
                    width={HOTEL_IMAGES.gateEntrance.width}
                    height={HOTEL_IMAGES.gateEntrance.height}
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover object-top"
                  />
                </ParallaxFrame>
              </TiltCard>
            </MaskReveal>
          </div>
        </div>
      </section>

      <ExternalTrustSection />
    </>
  );
}
