import { ArrowUpRight } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { Reveal } from '../ui/Reveal';
import { StaggerGroup, StaggerItem } from '../motion/StaggerGroup';
import { EditorialLine } from '../motion/EditorialLine';
import { TextMaskReveal } from '../motion/TextMaskReveal';
import { TiltCard } from '../interactions/TiltCard';

export function ExternalTrustSection() {
  const { externalTrustProfiles, settings, trustConfig } = useSiteContent();

  if (settings.trustSectionVisible === false || trustConfig.visible === false) {
    return null;
  }

  const visibleProfiles = externalTrustProfiles.filter((p) => p.visible !== false);
  if (visibleProfiles.length === 0) {
    return null;
  }

  return (
    <section className="sri-section-compact bg-[#F2EEE5] border-t border-[#202D29]/10">
      <div className="sri-container">
        <Reveal className="max-w-2xl mb-8 sm:mb-12">
          <p className="font-accent italic text-lg md:text-xl text-[#8C7046]">
            {trustConfig.kicker || 'Independent Traveller Listings'}
          </p>
          <TextMaskReveal>
            <h2 className="sri-section-title font-display text-[#202D29] mt-1">
              {trustConfig.headline || 'Verified External Profiles'}
            </h2>
          </TextMaskReveal>
          <EditorialLine tone="bronze" className="max-w-24 my-4" />
          <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
            {trustConfig.description ||
              'Read current, independently hosted guest feedback directly on each platform. Ratings and guest reviews remain attributed solely to their respective live directories.'}
          </p>
        </Reveal>

        <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {visibleProfiles.map((profile) => (
            <StaggerItem key={profile.platform}>
              <TiltCard maxTilt={3} className="h-full">
                <a
                  href={profile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col justify-between h-full bg-[#FCFAF6] border border-[#202D29]/12 p-5 sm:p-7 hover:border-[#A88A5C] hover:shadow-[0_12px_30px_rgba(32,45,41,0.08)] transition-all duration-200"
                >
                  <div>
                    <p className="text-xs text-[#6F7D70] tracking-wide">
                      {profile.badgeLabel}
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl text-[#202D29] mt-2 group-hover:text-[#8C7046] transition-colors">
                      {profile.platform}
                    </h3>
                    <p className="text-sm text-[#525852] mt-2.5 sm:mt-3 leading-relaxed">
                      {profile.description}
                    </p>
                  </div>

                  <div className="mt-6 sm:mt-7 pt-4 border-t border-[#202D29]/10 inline-flex items-center justify-between text-sm font-medium text-[#202D29] group-hover:text-[#8C7046] transition-colors">
                    <span>{profile.actionLabel}</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </a>
              </TiltCard>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
