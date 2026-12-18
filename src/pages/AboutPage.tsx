import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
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
  const { hotelConfig, images, aboutCopy, routeSeo } = useSiteContent();
  const isOverviewImageRight = aboutCopy.layout === 'image-right';
  const isConnImageLeft = aboutCopy.connectivityLayout === 'image-left';
  const overviewHighlights =
    aboutCopy.highlights && aboutCopy.highlights.length > 0
      ? aboutCopy.highlights
      : [
          { title: aboutCopy.highlight1Title, description: aboutCopy.highlight1Desc },
          { title: aboutCopy.highlight2Title, description: aboutCopy.highlight2Desc },
        ];

  return (
    <>
      <PageHeader
        kicker={aboutCopy.headerKicker}
        title={aboutCopy.headerTitle}
        description={aboutCopy.headerDescription}
        breadcrumbs={routeSeo['/about']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'About', path: '/about' }]}
      />

      {/* Property Overview */}
      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-16 items-start">
            <MaskReveal
              className={`lg:col-span-5 ${isOverviewImageRight ? 'lg:order-2' : 'lg:order-1'}`}
            >
              <TiltCard maxTilt={3.5}>
                <ParallaxFrame
                  offsetPx={24}
                  className="aspect-[4/3] sm:aspect-[3/4] max-h-[540px] border border-[#202D29]/12"
                >
                  <HotelImage
                    src={aboutCopy.primaryImageSrc || images.exteriorVertical.src}
                    alt={images.exteriorVertical.alt}
                    width={images.exteriorVertical.width}
                    height={images.exteriorVertical.height}
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover object-top"
                  />
                </ParallaxFrame>
              </TiltCard>
              <p className="mt-3 text-xs text-[#6F7D70]">
                {aboutCopy.primaryImageCaption ||
                  `Three-storey hotel facade and arrival portico facing ${hotelConfig.address.corridor} at ${hotelConfig.address.line1}.`}
              </p>
            </MaskReveal>

            <Reveal
              className={`lg:col-span-7 space-y-5 sm:space-y-6 lg:pt-2 ${isOverviewImageRight ? 'lg:order-1' : 'lg:order-2'}`}
              delay={0.08}
            >
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                {aboutCopy.overviewKicker}
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  {aboutCopy.overviewHeadline}
                </h2>
              </TextMaskReveal>
              <EditorialLine tone="bronze" className="max-w-24" />
              <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                {aboutCopy.overviewPara1}
              </p>
              <p className="text-[15px] sm:text-base text-[#525852] leading-relaxed">
                {aboutCopy.overviewPara2}
              </p>

              <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pt-5 sm:pt-6 border-t border-[#202D29]/12">
                {overviewHighlights.map((item, idx) => (
                  <StaggerItem
                    key={`${item.title}-${idx}`}
                    className="bg-[#F2EEE5]/60 border border-[#202D29]/10 p-5 sm:p-6 hover:border-[#A88A5C]/45 transition-colors"
                  >
                    <h3 className="font-display text-lg sm:text-xl text-[#202D29]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#525852] mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  </StaggerItem>
                ))}
              </StaggerGroup>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Architectural Second Composition */}
      <section className="sri-section bg-[#F2EEE5] border-t border-[#202D29]/10">
        <div className="sri-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-center">
            <Reveal
              className={`lg:col-span-6 space-y-5 order-2 ${isConnImageLeft ? 'lg:order-2' : 'lg:order-1'}`}
            >
              <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
                {aboutCopy.connectivityKicker}
              </p>
              <TextMaskReveal>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  {aboutCopy.connectivityHeadline}
                </h2>
              </TextMaskReveal>
              <EditorialLine tone="bronze" className="max-w-24" />
              <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
                {aboutCopy.connectivityPara1}
              </p>
              <p className="text-sm text-[#525852] leading-relaxed">
                Standard check-in is {hotelConfig.property.checkInTime} and standard
                check-out is {hotelConfig.property.checkOutTime}. For room availability,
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

            <MaskReveal
              className={`lg:col-span-6 order-1 ${isConnImageLeft ? 'lg:order-1' : 'lg:order-2'}`}
              delay={0.08}
            >
              <TiltCard maxTilt={3.5}>
                <ParallaxFrame
                  offsetPx={20}
                  className="aspect-[7/8] max-h-[520px] sm:max-h-[560px] w-full border border-[#202D29]/12"
                >
                  <HotelImage
                    src={aboutCopy.secondaryImageSrc || images.gateEntrance.src}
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

      <ExternalTrustSection />
    </>
  );
}
