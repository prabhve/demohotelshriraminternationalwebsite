import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bath,
  BedDouble,
  Building,
  Car,
  Compass,
  ConciergeBell,
  Flame,
  Luggage,
  Shirt,
  Snowflake,
  Sparkles,
  UtensilsCrossed,
  Wifi,
  Wine,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { ImageSlotKey } from '../../types/admin';
import { HotelImage } from '../ui/HotelImage';
import { TiltCard } from '../interactions/TiltCard';

interface FacilityPanel {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  description: string;
  imageSlot: Exclude<ImageSlotKey, 'galleryOnly'>;
  highlights: { name: string; detail: string; icon: LucideIcon }[];
}

const VISUAL_PANELS: FacilityPanel[] = [
  {
    id: 'rooms-climate',
    index: '01',
    title: 'Guest Rooms & Year-Round Climate',
    subtitle: '40 Furnished AC Double Rooms Across Three Floors',
    description:
      'Every guest stay is supported by quiet air conditioning for Sonbhadra summers, seasonal room heating during winter evenings, daily housekeeping, and attentive laundry care.',
    imageSlot: 'guestRoom',
    highlights: [
      {
        name: 'Air-Conditioned Rooms',
        detail: '40 furnished AC double rooms with attached bathrooms.',
        icon: Snowflake,
      },
      {
        name: 'Seasonal Room Heating',
        detail: 'Room heater support arranged during cooler winter months.',
        icon: Flame,
      },
      {
        name: 'Daily Housekeeping',
        detail: 'Consistent room care, linen refresh, and bath replenishment.',
        icon: Sparkles,
      },
      {
        name: 'Laundry Service',
        detail: 'Practical garment care for business and multi-day stays.',
        icon: Shirt,
      },
    ],
  },
  {
    id: 'dining-gatherings',
    index: '02',
    title: 'Dining, Lounge & Indoor Banquet',
    subtitle: 'Hospitality Spaces Under One Roof',
    description:
      'Enjoy freshly cooked North Indian vegetarian, non-vegetarian, and Chinese cuisine, unwind indoors at Hills Bar & Lounge, or host celebrations inside our air-conditioned hall.',
    imageSlot: 'banquetHall',
    highlights: [
      {
        name: 'Multicuisine Dining',
        detail: 'In-house restaurant serving North Indian veg, non-veg, and Chinese cuisine.',
        icon: UtensilsCrossed,
      },
      {
        name: 'Room Service',
        detail: 'In-room dining orders delivered directly via bedside intercom.',
        icon: BedDouble,
      },
      {
        name: 'Hills Bar & Lounge',
        detail: 'Calm indoor bar counter and seating inside the hotel premises.',
        icon: Wine,
      },
      {
        name: 'Indoor Banquet & Conference Hall',
        detail: 'Air-conditioned event hall with a raised stage for functions and meetings.',
        icon: Building,
      },
    ],
  },
  {
    id: 'infrastructure',
    index: '03',
    title: 'Building Infrastructure & Access',
    subtitle: 'Dependable Utilities Right on NH-75',
    description:
      'Designed for dependable comfort along the Anpara industrial corridor with elevator access to all three floors, on-site generator power backup, parking, and wireless internet.',
    imageSlot: 'facadeBanner',
    highlights: [
      {
        name: 'Guest Elevator',
        detail: 'Lift access serving all three floors for effortless arrival with luggage.',
        icon: Building,
      },
      {
        name: 'Generator Backup',
        detail: 'Uninterrupted on-site power backup supporting guest rooms and halls.',
        icon: Zap,
      },
      {
        name: 'On-Site Parking',
        detail: 'Dedicated vehicle parking directly off NH-75 at Auri More.',
        icon: Car,
      },
      {
        name: 'Free Wi-Fi',
        detail: 'Wireless internet connectivity across guest stays.',
        icon: Wifi,
      },
    ],
  },
  {
    id: 'front-desk',
    index: '04',
    title: 'Front Desk & Guest Assistance',
    subtitle: 'Practical Local Support in Anpara',
    description:
      'From railway station transfer guidance and luggage storage to extra-bed coordination and tariff assistance, our reception desk remains your single point of contact.',
    imageSlot: 'gateEntrance',
    highlights: [
      {
        name: 'Front Desk',
        detail: 'Direct reception support for check-in, check-out, and stay queries.',
        icon: ConciergeBell,
      },
      {
        name: 'Travel Assistance',
        detail: 'Local guidance for Anpara Railway Station, bus stand, and project sites.',
        icon: Compass,
      },
      {
        name: 'Luggage Storage',
        detail: 'Short-term baggage assistance coordinated through reception.',
        icon: Luggage,
      },
      {
        name: 'Attached En-Suite Comfort',
        detail: 'Hot and cold running water with toiletries in every room.',
        icon: Bath,
      },
    ],
  },
];

// Complete 15 approved property facilities arranged in an editorial directory
const APPROVED_FACILITIES_DIRECTORY: {
  name: string;
  category: string;
  icon: LucideIcon;
}[] = [
  { name: 'Air-conditioned rooms', category: 'Accommodation', icon: Snowflake },
  { name: 'Seasonal room heating', category: 'Accommodation', icon: Flame },
  { name: 'Multicuisine dining', category: 'Dining', icon: UtensilsCrossed },
  { name: 'Room service', category: 'Dining', icon: BedDouble },
  { name: 'Hills Bar & Lounge', category: 'Lounge', icon: Wine },
  { name: 'Indoor banquet and conference hall', category: 'Events', icon: Building },
  { name: 'On-site parking', category: 'Infrastructure', icon: Car },
  { name: 'Free Wi-Fi', category: 'Connectivity', icon: Wifi },
  { name: 'Laundry', category: 'Guest Care', icon: Shirt },
  { name: 'Daily housekeeping', category: 'Guest Care', icon: Sparkles },
  { name: 'Elevator', category: 'Infrastructure', icon: Building },
  { name: 'Generator backup', category: 'Infrastructure', icon: Zap },
  { name: 'Front desk', category: 'Guest Care', icon: ConciergeBell },
  { name: 'Travel assistance', category: 'Guest Care', icon: Compass },
  { name: 'Luggage storage', category: 'Guest Care', icon: Luggage },
];

const FACILITY_ICON_BY_NAME: Record<string, LucideIcon> = {
  Snowflake,
  UtensilsCrossed,
  Building,
  ConciergeBell,
  BedDouble,
  Car,
  Compass,
  Wifi,
  Zap,
  Flame,
  Sparkles,
  Shirt,
  Wine,
  Luggage,
  Bath,
};

export function FacilityExplorer() {
  const { images, facilityGroups } = useSiteContent();
  const visibleGroups = facilityGroups.filter((g) => g.visible !== false);
  const dynamicPanels: FacilityPanel[] = visibleGroups.map((group, idx) => {
    const fallbackPanel = VISUAL_PANELS[idx % VISUAL_PANELS.length];
    const groupIcon = FACILITY_ICON_BY_NAME[group.iconName || ''] || Building;
    return {
      id: `fac-group-${idx}-${group.index}`,
      index: group.index || String(idx + 1).padStart(2, '0'),
      title: group.title,
      subtitle: group.subtitle || fallbackPanel.subtitle,
      description: group.summary,
      imageSlot: group.imageSlot || fallbackPanel.imageSlot,
      highlights: group.items.map((item, itemIdx) => ({
        name: item.name,
        detail: item.detail,
        icon: fallbackPanel.highlights[itemIdx]?.icon || groupIcon,
      })),
    };
  });

  const effectivePanels = dynamicPanels.length > 0 ? dynamicPanels : VISUAL_PANELS;
  const [activePanelId, setActivePanelId] = useState<string>(effectivePanels[0].id);

  const activePanel =
    effectivePanels.find((p) => p.id === activePanelId) ?? effectivePanels[0];
  const matchedGroup = visibleGroups.find(
    (g, idx) => `fac-group-${idx}-${g.index}` === activePanel.id
  );
  const baseImage = images[activePanel.imageSlot];
  const activeImage = matchedGroup?.imageSrc
    ? { ...baseImage, src: matchedGroup.imageSrc }
    : baseImage;
  const directoryItems = visibleGroups.flatMap((g) =>
    g.items.map((item) => ({
      name: item.name,
      category: g.title,
    }))
  );

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* Interactive Visual Spotlight Panel */}
      <div className="space-y-6 sm:space-y-8">
        <div
          role="tablist"
          aria-label="Explore facility domains"
          className="grid grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3"
        >
          {effectivePanels.map((panel) => {
            const active = panel.id === activePanel.id;
            return (
              <button
                key={panel.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActivePanelId(panel.id)}
                className={`relative text-left p-4 sm:p-5 border transition-colors duration-200 cursor-pointer ${
                  active
                    ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                    : 'bg-[#FCFAF6] text-[#202D29] border-[#202D29]/12 hover:border-[#A88A5C]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="facility-chapter-bar"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-x-0 top-0 h-[2px] bg-[#A88A5C]"
                    aria-hidden="true"
                  />
                )}
                <p
                  className={`text-xs tabular-nums ${
                    active ? 'text-[#D6BE96]' : 'text-[#8C7046]'
                  }`}
                >
                  Chapter {panel.index}
                </p>
                <p className="font-display text-base sm:text-lg mt-1 leading-snug">
                  {panel.title}
                </p>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activePanel.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-stretch bg-[#FCFAF6] border border-[#202D29]/12 p-4 min-[360px]:p-5 sm:p-8 lg:p-10"
          >
            <div className="lg:col-span-5 flex flex-col">
              <TiltCard
                maxTilt={3.5}
                className="flex-1 flex flex-col border border-[#202D29]/12 overflow-hidden"
              >
                <HotelImage
                  src={activeImage.src}
                  alt={activeImage.alt}
                  width={activeImage.width}
                  height={activeImage.height}
                  containerClassName="w-full aspect-[4/3] lg:flex-1"
                  className={`w-full h-full object-cover ${
                    activeImage.id === 'gate-entrance' ||
                    activeImage.id === 'facade-banner'
                      ? 'object-top'
                      : 'object-center'
                  }`}
                />
              </TiltCard>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between space-y-5 sm:space-y-6">
              <div>
                <p className="font-accent italic text-base sm:text-lg text-[#8C7046]">
                  {activePanel.index}. {activePanel.subtitle}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl text-[#202D29] mt-1 leading-tight">
                  {activePanel.title}
                </h2>
                <p className="text-sm sm:text-base text-[#525852] mt-2.5 sm:mt-3 leading-relaxed">
                  {activePanel.description}
                </p>
              </div>

              <div className="divide-y divide-[#202D29]/10 border-t border-[#202D29]/10">
                {activePanel.highlights.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.name}
                      className="group py-3.5 sm:py-4 flex items-start gap-3.5 sm:gap-4 transition-colors hover:bg-[#F2EEE5]/45 px-2 -mx-2"
                    >
                      <span className="w-9 h-9 inline-flex items-center justify-center bg-[#F2EEE5] text-[#8C7046] group-hover:bg-[#202D29] group-hover:text-[#D6BE96] transition-colors shrink-0">
                        <Icon
                          className="w-4 h-4 transition-transform duration-200 group-hover:scale-110"
                          strokeWidth={1.65}
                        />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display text-base sm:text-lg text-[#202D29]">
                          {item.name}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#525852] mt-0.5 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Editorial Full Index of All 15 Approved Property Facilities */}
      <div className="bg-[#202D29] text-[#FCFAF6] p-5 min-[415px]:p-7 sm:p-10 lg:p-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 pb-6 sm:pb-7 border-b border-[#FCFAF6]/15">
          <div>
            <p className="font-accent italic text-base sm:text-lg text-[#D6BE96]">
              Complete Property Directory
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#FCFAF6] mt-1">
              All Approved Hotel Facilities &amp; Services
            </h2>
          </div>
          <p className="text-xs text-[#FCFAF6]/70">
            {directoryItems.length} core guest amenities across three floors
          </p>
        </div>

        <ol className="mt-5 sm:mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-1">
          {directoryItems.map((item, idx) => {
            const matchedApproved = APPROVED_FACILITIES_DIRECTORY.find(
              (a) => a.name.toLowerCase() === item.name.toLowerCase()
            );
            const Icon = matchedApproved?.icon ?? Building;
            return (
              <li
                key={`${item.name}-${idx}`}
                className="group py-3.5 border-b border-[#FCFAF6]/10 flex items-start sm:items-center justify-between gap-3"
              >
                <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="text-xs text-[#A88A5C] tabular-nums w-5 shrink-0 mt-0.5 sm:mt-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <Icon
                    className="w-4 h-4 text-[#D6BE96] shrink-0 mt-0.5 sm:mt-0 transition-transform duration-200 group-hover:translate-x-0.5"
                    strokeWidth={1.6}
                  />
                  <span className="text-sm text-[#FCFAF6] leading-snug">
                    {item.name}
                  </span>
                </div>
                <span className="text-[11px] text-[#FCFAF6]/60 shrink-0 whitespace-nowrap">
                  {item.category}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
