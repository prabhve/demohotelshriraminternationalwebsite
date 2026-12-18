import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Coffee, UtensilsCrossed, Wine } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { DiningVenuePreference } from '../../types/hotel';
import { HotelImage } from '../ui/HotelImage';
import { TiltCard } from '../interactions/TiltCard';

interface DiningExperienceShowcaseProps {
  onSelectVenueForEnquiry?: (venue: DiningVenuePreference) => void;
}

const VENUE_TABS: {
  id: string;
  index: string;
  label: string;
  enquiryVenue: DiningVenuePreference;
}[] = [
  {
    id: 'multicuisine-restaurant',
    index: '01',
    label: 'Multicuisine Restaurant',
    enquiryVenue: 'In-House Multicuisine Restaurant',
  },
  {
    id: 'platinum-cafe',
    index: '02',
    label: 'Platinum Cafe',
    enquiryVenue: 'Platinum Cafe',
  },
  {
    id: 'hills-bar-lounge',
    index: '03',
    label: 'Hills Bar & Lounge',
    enquiryVenue: 'Hills Bar & Lounge',
  },
];

const CUISINE_CATEGORIES = [
  {
    name: 'North Indian Vegetarian',
    note: 'Freshly prepared regional and classic vegetarian dishes served dine-in or via room service.',
  },
  {
    name: 'North Indian Non-Vegetarian',
    note: 'Traditional North Indian non-vegetarian preparations cooked to order in the hotel kitchen.',
  },
  {
    name: 'Chinese Cuisine',
    note: 'Popular savoury Indo-Chinese selections prepared for individual diners and family tables.',
  },
];

export function DiningExperienceShowcase({
  onSelectVenueForEnquiry,
}: DiningExperienceShowcaseProps) {
  const { diningVenues, diningContent, images } = useSiteContent();
  const visibleVenues = diningVenues.filter((v) => v.visible !== false);
  const availableTabs = VENUE_TABS.filter(
    (tab) => visibleVenues.length === 0 || visibleVenues.some((v) => v.id === tab.id)
  );
  const [activeId, setActiveId] = useState<string>(availableTabs[0]?.id || VENUE_TABS[0].id);

  const activeVenue =
    visibleVenues.find((v) => v.id === activeId) ?? visibleVenues[0] ?? diningVenues[0];
  const activeTab =
    availableTabs.find((t) => t.id === activeVenue?.id) ??
    VENUE_TABS.find((t) => t.id === activeId) ??
    VENUE_TABS[0];

  const baseVenueImage =
    activeVenue?.imageSlotKey === 'platinumCafe'
      ? images.platinumCafe
      : activeVenue?.imageSlotKey === 'hillsBarLounge'
        ? images.hillsBarLounge
        : null;

  const activeVenueImage = activeVenue?.customMediaSrc
    ? {
        ...(baseVenueImage || images.platinumCafe),
        src: activeVenue.customMediaSrc,
        title: activeVenue.name,
      }
    : baseVenueImage;

  const handleEnquireClick = () => {
    onSelectVenueForEnquiry?.(activeTab.enquiryVenue);
    const el = document.getElementById('dining-enquiry');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const cuisines =
    diningContent.cuisines && diningContent.cuisines.length > 0
      ? diningContent.cuisines
      : CUISINE_CATEGORIES;

  return (
    <section className="sri-section-compact bg-[#FCFAF6]">
      <div className="sri-container space-y-8 sm:space-y-10">
        {/* Interactive Editorial Venue Tabs */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-5 sm:pb-6 border-b border-[#202D29]/12">
          <div>
            <p className="font-accent italic text-lg sm:text-xl text-[#8C7046]">
              {diningContent.showcaseKicker || 'Three Distinct Culinary & Lounge Spaces'}
            </p>
            <h2 className="font-display sri-section-title text-[#202D29] mt-1">
              {diningContent.showcaseHeadline || 'Explore On-Site Dining'}
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Select dining venue"
            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
          >
            {availableTabs.map((tab) => {
              const selected = tab.id === activeVenue?.id;
              const matchedVenue = visibleVenues.find((v) => v.id === tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveId(tab.id)}
                  className={`relative px-3.5 sm:px-4 min-h-[42px] py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selected
                      ? 'text-[#FCFAF6]'
                      : 'bg-[#F2EEE5] text-[#242724] hover:bg-[#E6DFD1]'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="dining-venue-tab"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="absolute inset-0 bg-[#202D29]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">
                    <span className="text-[#A88A5C] mr-1.5 tabular-nums">
                      {matchedVenue?.index || tab.index}.
                    </span>
                    <span>{matchedVenue?.name || tab.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Animated Active Venue Composition */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeVenue.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-stretch"
          >
            {/* Visual Left / Focal Anchor */}
            <div className="lg:col-span-6 flex flex-col">
              {activeVenueImage ? (
                <TiltCard
                  maxTilt={3.5}
                  className="flex-1 flex flex-col border border-[#202D29]/12 bg-[#F2EEE5] overflow-hidden"
                >
                  <HotelImage
                    src={activeVenueImage.src}
                    alt={activeVenueImage.alt}
                    width={activeVenueImage.width}
                    height={activeVenueImage.height}
                    priority
                    containerClassName="w-full aspect-[16/11] lg:flex-1"
                    className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
                  />
                  <div className="px-4 sm:px-5 py-3 bg-[#FCFAF6] border-t border-[#202D29]/10 text-xs text-[#6F7D70] flex flex-wrap items-center justify-between gap-2">
                    <span>{activeVenueImage.title}</span>
                    <span>Verified Property Photograph</span>
                  </div>
                </TiltCard>
              ) : (
                <div className="flex-1 bg-[#202D29] text-[#FCFAF6] p-5 min-[415px]:p-7 sm:p-9 flex flex-col justify-between border border-[#202D29]">
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <p className="font-accent italic text-base sm:text-lg text-[#D6BE96]">
                        {diningContent.cuisineSubtitle || '01. Hotel Kitchen & Dining Room'}
                      </p>
                      <UtensilsCrossed
                        className="w-5 h-5 sm:w-6 sm:h-6 text-[#A88A5C] shrink-0"
                        strokeWidth={1.5}
                      />
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl text-[#FCFAF6] mt-4 leading-snug">
                      {diningContent.cuisineTitle || 'Freshly Cooked Multicuisine Meals & In-Room Dining'}
                    </h3>
                    <p className="text-sm text-[#FCFAF6]/78 mt-3 leading-relaxed">
                      {diningContent.cuisineDescription ||
                        'Every dish is prepared fresh in our in-house kitchen for resident guests and visiting diners. Current daily menu options are shared directly by our dining desk.'}
                    </p>
                  </div>

                  <div className="mt-7 pt-5 border-t border-[#FCFAF6]/15 space-y-3.5">
                    {cuisines.map((cuisine) => (
                      <div
                        key={cuisine.name}
                        className="border-b border-[#FCFAF6]/10 pb-3 last:border-b-0 last:pb-0"
                      >
                        <p className="font-display text-base text-[#FCFAF6]">
                          {cuisine.name}
                        </p>
                        <p className="text-xs text-[#FCFAF6]/72 mt-0.5 leading-relaxed">
                          {cuisine.note}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Editorial Details Right */}
            <div className="lg:col-span-6 flex flex-col justify-between bg-[#F2EEE5]/65 border border-[#202D29]/12 p-5 min-[415px]:p-7 sm:p-9">
              <div className="space-y-4 sm:space-y-5">
                <div className="inline-flex items-center gap-2 text-xs text-[#8C7046]">
                  {activeVenue.id === 'platinum-cafe' ? (
                    <Coffee className="w-4 h-4 shrink-0" />
                  ) : activeVenue.id === 'hills-bar-lounge' ? (
                    <Wine className="w-4 h-4 shrink-0" />
                  ) : (
                    <UtensilsCrossed className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {activeVenue.index}. {activeVenue.subtitle}
                  </span>
                </div>

                <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl text-[#202D29] leading-tight">
                  {activeVenue.name}
                </h3>

                <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
                  {activeVenue.description}
                </p>

                <ul className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3 pt-4 border-t border-[#202D29]/12">
                  {activeVenue.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#242724]"
                    >
                      <Check className="w-4 h-4 text-[#A88A5C] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 pt-5 border-t border-[#202D29]/12 space-y-3">
                <p className="text-xs text-[#6F7D70] leading-relaxed">
                  {diningContent.roomServiceNote ||
                    'For current menu selections, dietary requests, or group dining coordination, please send a direct dining enquiry to reception.'}
                </p>
                <button
                  type="button"
                  onClick={handleEnquireClick}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-5 sm:px-6 min-h-[46px] py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors cursor-pointer text-center group"
                >
                  <span>{activeVenue?.ctaLabel || 'Request Menu & Dining Enquiry'}</span>
                  <ArrowRight className="w-4 h-4 text-[#D6BE96] transition-transform duration-150 group-hover:translate-x-0.5 shrink-0" />
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
