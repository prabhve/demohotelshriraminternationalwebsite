import { Suspense, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bath,
  BedDouble,
  Clock,
  Droplets,
  Expand,
  Eye,
  EyeOff,
  Flame,
  Info,
  Phone,
  PhoneCall,
  Shirt,
  Snowflake,
  Sparkles,
  Tv,
  Users,
  UtensilsCrossed,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { useResolvedMediaSrc } from '../../hooks/useResolvedMediaSrc';
import type { StayPurpose } from '../../types/hotel';
import { TiltCard } from '../interactions/TiltCard';
import { lazyWithRetry } from '../../utils/lazyWithRetry';

const GalleryLightbox = lazyWithRetry(() =>
  import('../gallery/GalleryLightbox').then((m) => ({
    default: m.GalleryLightbox,
  }))
);

const RoomEnquiryModal = lazyWithRetry(() =>
  import('./RoomEnquiryModal').then((m) => ({
    default: m.RoomEnquiryModal,
  }))
);

interface RoomHotspot {
  id: string;
  label: string;
  detail: string;
  xPercent: number;
  yPercent: number;
}

// Strictly grounded in features visibly present in /assets/hotel/rooms/guest-room-main.jpg (960x660)
const VISIBLE_ROOM_HOTSPOTS: RoomHotspot[] = [
  {
    id: 'intercom',
    label: 'Bedside Telephone / Intercom',
    detail:
      'Direct desk intercom on the bedside table connecting you with hotel reception and in-room dining service.',
    xPercent: 10.5,
    yPercent: 64,
  },
  {
    id: 'double-bed',
    label: 'Double Bed with Fresh Linens',
    detail:
      'Spacious wooden-frame double bed dressed in fresh linens for 1–2 adults, with extra bedding available on request.',
    xPercent: 40,
    yPercent: 61,
  },
  {
    id: 'window',
    label: 'Curtained Wooden Window',
    detail:
      'Full-width wooden window fitted with heavy privacy curtains for quiet rest and natural daytime ventilation.',
    xPercent: 69,
    yPercent: 35,
  },
  {
    id: 'television',
    label: 'In-Room Television',
    detail:
      'Wall-shelf television angled directly toward the bed for convenient evening viewing.',
    xPercent: 93.5,
    yPercent: 42,
  },
];

type AmenityCategory = 'All' | 'Sleep & Climate' | 'Bath & Care' | 'Essentials & Service';

interface RoomAmenityItem {
  id: string;
  name: string;
  note: string;
  category: Exclude<AmenityCategory, 'All'>;
  icon: LucideIcon;
}

const ALL_ROOM_AMENITIES: RoomAmenityItem[] = [
  {
    id: 'double-bed',
    name: 'Double bed with fresh linens',
    note: 'Clean, freshly prepared double bedding for restful sleep',
    category: 'Sleep & Climate',
    icon: BedDouble,
  },
  {
    id: 'occupancy',
    name: 'Occupancy: 1–2 adults',
    note: 'Comfortable standard layout across all 40 guest rooms',
    category: 'Sleep & Climate',
    icon: Users,
  },
  {
    id: 'extra-bed',
    name: 'Extra bed on request',
    note: 'Additional bedding arranged through reception when needed',
    category: 'Sleep & Climate',
    icon: BedDouble,
  },
  {
    id: 'ac',
    name: 'Air conditioning',
    note: 'In-room air conditioning for warm Sonbhadra summers',
    category: 'Sleep & Climate',
    icon: Snowflake,
  },
  {
    id: 'heater',
    name: 'Seasonal room heater',
    note: 'Warmth support available during cooler winter months',
    category: 'Sleep & Climate',
    icon: Flame,
  },
  {
    id: 'bathroom',
    name: 'Attached bathroom',
    note: 'Private en-suite bathroom inside every guest room',
    category: 'Bath & Care',
    icon: Bath,
  },
  {
    id: 'hot-cold',
    name: 'Hot and cold running water',
    note: 'Dependable hot and cold water supply year-round',
    category: 'Bath & Care',
    icon: Droplets,
  },
  {
    id: 'toiletries',
    name: 'Toiletries',
    note: 'Essential bath amenities refreshed with daily housekeeping',
    category: 'Bath & Care',
    icon: Sparkles,
  },
  {
    id: 'wardrobe',
    name: 'Wardrobe',
    note: 'Dedicated storage cabinet for short visits and extended stays',
    category: 'Essentials & Service',
    icon: Shirt,
  },
  {
    id: 'tv',
    name: 'In-room television',
    note: 'Television in every room for evening relaxation',
    category: 'Essentials & Service',
    icon: Tv,
  },
  {
    id: 'intercom',
    name: 'Bedside telephone / intercom',
    note: 'Instant internal line to front desk and room service',
    category: 'Essentials & Service',
    icon: PhoneCall,
  },
  {
    id: 'water',
    name: 'Bottled drinking water',
    note: 'Provided in-room for guest hydration and convenience',
    category: 'Essentials & Service',
    icon: Droplets,
  },
  {
    id: 'wifi',
    name: 'Wi-Fi',
    note: 'Wireless internet access for work correspondence and browsing',
    category: 'Essentials & Service',
    icon: Wifi,
  },
  {
    id: 'room-service',
    name: 'Room service',
    note: 'Fresh meals from our multicuisine kitchen delivered to your door',
    category: 'Essentials & Service',
    icon: UtensilsCrossed,
  },
];

const AMENITY_TABS: AmenityCategory[] = [
  'All',
  'Sleep & Climate',
  'Bath & Care',
  'Essentials & Service',
];

const STAY_PURPOSE_CHOICES: { value: StayPurpose; label: string }[] = [
  { value: 'Individual Stay', label: 'Individual Stay' },
  { value: 'Business / Corporate Visit', label: 'Business Stay' },
  { value: 'Family Stay', label: 'Family Stay' },
  { value: 'Group Stay', label: 'Group / Event' },
];

interface RoomExplorerProps {
  compact?: boolean;
}

export function RoomExplorer({ compact = false }: RoomExplorerProps) {
  const { hotelConfig, images } = useSiteContent();
  const resolvedRoomSrc = useResolvedMediaSrc(images.guestRoom.src);
  const [showHotspots, setShowHotspots] = useState(true);
  const [activeHotspotId, setActiveHotspotId] = useState<string>('double-bed');
  const [activeTab, setActiveTab] = useState<AmenityCategory>('All');
  const [selectedPurpose, setSelectedPurpose] = useState<StayPurpose>('Individual Stay');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);

  const activeHotspot = useMemo(
    () => VISIBLE_ROOM_HOTSPOTS.find((h) => h.id === activeHotspotId) ?? VISIBLE_ROOM_HOTSPOTS[0],
    [activeHotspotId]
  );

  const filteredAmenities = useMemo(() => {
    if (activeTab === 'All') return ALL_ROOM_AMENITIES;
    return ALL_ROOM_AMENITIES.filter((item) => item.category === activeTab);
  }, [activeTab]);

  return (
    <div className="space-y-12">
      {/* Upper Split: Left Interactive Photo + Right Room Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        {/* LEFT: Interactive Photograph with Verified Hotspots & Full-Screen Trigger */}
        <div className="lg:col-span-7 flex flex-col">
          <TiltCard
            maxTilt={3}
            disabled={showHotspots}
            className="flex-1 flex flex-col bg-[#F2EEE5] border border-[#202D29]/12 overflow-hidden"
          >
            <div className="relative w-full aspect-[960/660] bg-[#16201D] overflow-hidden group">
              <img
                src={resolvedRoomSrc || images.guestRoom.src}
                alt={images.guestRoom.alt}
                width={images.guestRoom.width}
                height={images.guestRoom.height}
                sizes="(max-width: 1024px) 100vw, 58vw"
                loading="eager"
                referrerPolicy="no-referrer"
                className="block w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              />

              {/* Subtle bottom vignette for crisp button legibility */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 sm:h-24 bg-gradient-to-t from-[#16201D]/65 to-transparent"
              />

              {/* Interactive Verified Feature Hotspots (44px touch target ring) */}
              {showHotspots &&
                VISIBLE_ROOM_HOTSPOTS.map((spot, idx) => {
                  const isActive = spot.id === activeHotspotId;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => setActiveHotspotId(spot.id)}
                      aria-label={`Inspect ${spot.label}`}
                      aria-pressed={isActive}
                      style={{
                        left: `${spot.xPercent}%`,
                        top: `${spot.yPercent}%`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-11 h-11 inline-flex items-center justify-center cursor-pointer group/pin"
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[#D6BE96]/75 sri-ambient-ring pointer-events-none"
                        />
                      )}
                      <span
                        className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums transition-all duration-200 border-2 shadow-md ${
                          isActive
                            ? 'bg-[#A88A5C] text-[#FCFAF6] border-[#FCFAF6] scale-110'
                            : 'bg-[#202D29]/90 text-[#FCFAF6] border-[#D6BE96] group-hover/pin:bg-[#A88A5C] group-hover/pin:scale-105'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </button>
                  );
                })}

              {/* Top-Right Viewer Controls */}
              <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setShowHotspots((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] sm:min-h-[36px] bg-[#202D29]/88 text-[#FCFAF6] border border-[#FCFAF6]/20 text-xs font-medium hover:bg-[#202D29] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {showHotspots ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-[#D6BE96]" />
                      <span>Hide Pins</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-[#D6BE96]" />
                      <span>Inspect Room</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Open full-screen room photograph viewer"
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] sm:min-h-[36px] bg-[#202D29]/88 text-[#FCFAF6] border border-[#FCFAF6]/20 text-xs font-medium hover:bg-[#202D29] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Expand className="w-3.5 h-3.5 text-[#D6BE96]" />
                  <span className="hidden sm:inline">Full Screen</span>
                </button>
              </div>
            </div>

            {/* Grounded Active Hotspot Readout Bar */}
            <div className="flex-1 bg-[#FCFAF6] border-t border-[#202D29]/12 px-5 py-4 flex flex-col justify-between gap-4">
              <AnimatePresence mode="wait">
                {showHotspots && activeHotspot ? (
                  <motion.div
                    key={activeHotspot.id}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-[#A88A5C] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-[#202D29]">
                          {activeHotspot.label}
                        </p>
                        <p className="text-xs text-[#525852] mt-0.5 leading-relaxed">
                          {activeHotspot.detail}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {VISIBLE_ROOM_HOTSPOTS.map((spot, idx) => (
                        <button
                          key={spot.id}
                          type="button"
                          onClick={() => setActiveHotspotId(spot.id)}
                          aria-label={`Select ${spot.label}`}
                          className={`w-7 h-7 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                            spot.id === activeHotspotId
                              ? 'bg-[#202D29] text-[#FCFAF6]'
                              : 'bg-[#F2EEE5] text-[#202D29] hover:bg-[#E6DFD1]'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                ) : (
                  <motion.p
                    key="no-pins"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-xs text-[#6F7D70]"
                  >
                    Actual photograph of our {hotelConfig.property.roomCategory} at{' '}
                    {hotelConfig.name}, {hotelConfig.address.locality}. Click “Inspect Room” to highlight visible features.
                  </motion.p>
                )}
              </AnimatePresence>

              <div className="pt-3 border-t border-[#202D29]/10 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-[#6F7D70]">
                <span>Actual Room Photograph · {hotelConfig.property.roomCategory}</span>
                <span>AC &amp; Seasonal Heating · En-Suite Bath · Daily Housekeeping</span>
              </div>
            </div>
          </TiltCard>
        </div>

        {/* RIGHT: Room Dossier & Stay-Purpose Quick Selector */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-[#FCFAF6] border border-[#202D29]/14 p-5 sm:p-8 lg:p-9">
          <div className="space-y-5">
            <div>
              <p className="font-accent italic text-lg text-[#8C7046]">
                Primary Room Category · {hotelConfig.property.totalRooms} Rooms
              </p>
              <h2 className="font-display text-2xl sm:text-3xl text-[#202D29] mt-1 leading-tight">
                {hotelConfig.property.roomCategory}
              </h2>
              <p className="text-xs text-[#6F7D70] mt-2 leading-relaxed">
                Occupancy: {hotelConfig.property.standardOccupancy} · {hotelConfig.property.extraBedPolicy} · {hotelConfig.property.floors} elevator-served floors
              </p>
            </div>

            <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
              Designed for calm rest after travel or workdays in Anpara and Sonbhadra,
              every guest room combines air conditioning, seasonal room heating, fresh
              double bedding, attached hot-and-cold water bath facilities, television,
              Wi-Fi, and direct room service.
            </p>

            {/* Transparent Tariff & Timings */}
            <div className="bg-[#F2EEE5]/60 border border-[#202D29]/10 divide-y divide-[#202D29]/10">
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <span className="text-[11px] uppercase tracking-[0.14em] font-medium text-[#6F7D70]">
                  Current Room Tariff
                </span>
                <span className="text-sm font-semibold text-[#202D29]">
                  Enquire for Current Tariff
                </span>
              </div>
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 tabular-nums">
                <span className="text-[11px] uppercase tracking-[0.14em] font-medium text-[#6F7D70] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
                  <span>Check-in / Check-out</span>
                </span>
                <span className="text-sm font-semibold text-[#202D29] whitespace-nowrap">
                  {hotelConfig.property.checkInTime} / {hotelConfig.property.checkOutTime}
                </span>
              </div>
            </div>

            {/* Stay Purpose Selector (Prefills the Enquiry Modal) */}
            <div className="space-y-2.5">
              <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6F7D70]">
                Select Stay Purpose for Enquiry
              </p>
              <div
                role="radiogroup"
                aria-label="Stay purpose preference"
                className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-2"
              >
                {STAY_PURPOSE_CHOICES.map((option) => {
                  const active = selectedPurpose === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedPurpose(option.value)}
                      className={`flex items-center gap-2.5 px-3.5 py-3 text-[13px] font-medium text-left border transition-all cursor-pointer leading-snug ${
                        active
                          ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29] shadow-sm'
                          : 'bg-[#F2EEE5]/55 text-[#242724] border-[#202D29]/12 hover:border-[#A88A5C] hover:bg-[#F2EEE5]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 rounded-full border shrink-0 flex items-center justify-center transition-colors ${
                          active
                            ? 'border-[#D6BE96]'
                            : 'border-[#202D29]/30'
                        }`}
                      >
                        {active && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D6BE96]" />
                        )}
                      </span>
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Animated Room Enquiry CTA */}
          <div className="mt-6 pt-5 border-t border-[#202D29]/10 space-y-2.5">
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => setEnquiryModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#202D29] text-[#FCFAF6] text-sm font-medium tracking-wide hover:bg-[#2F413B] transition-colors cursor-pointer group"
            >
              <span>Enquire About This Room</span>
              <ArrowRight className="w-4 h-4 text-[#D6BE96] transition-transform duration-150 group-hover:translate-x-1 shrink-0" />
            </motion.button>

            <a
              href={hotelConfig.contact.mobileHref}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#FCFAF6] border border-[#202D29]/20 text-[#202D29] text-[13px] sm:text-sm font-medium hover:bg-[#F2EEE5] hover:border-[#A88A5C] transition-colors tabular-nums text-center"
            >
              <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
              <span className="min-[360px]:whitespace-nowrap">
                Call Reception ·{' '}
                <span className="whitespace-nowrap">
                  {hotelConfig.contact.mobileDisplay}
                </span>
              </span>
            </a>
          </div>
        </div>
      </div>

      {/* BELOW: Interactive Categorized Amenity Explorer */}
      <div className="bg-[#FCFAF6] border border-[#202D29]/12 p-5 sm:p-8 lg:p-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-5 pb-5 sm:pb-6 border-b border-[#202D29]/12">
          <div>
            <p className="font-accent italic text-base sm:text-lg text-[#8C7046]">
              Interactive Amenity Explorer
            </p>
            <h3 className="font-display sri-card-title sm:text-3xl text-[#202D29] mt-1">
              {compact
                ? 'Included Inside Every Furnished AC Double Room'
                : 'Complete In-Room Features & Provisions'}
            </h3>
          </div>

          <div
            role="tablist"
            aria-label="Filter room amenities by category"
            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
          >
            {AMENITY_TABS.map((tab) => {
              const active = activeTab === tab;
              const count =
                tab === 'All'
                  ? ALL_ROOM_AMENITIES.length
                  : ALL_ROOM_AMENITIES.filter((a) => a.category === tab).length;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab)}
                  className={`relative px-3.5 min-h-[40px] py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#FCFAF6]'
                      : 'bg-[#F2EEE5] text-[#242724] hover:bg-[#E6DFD1]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="room-amenity-tab"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="absolute inset-0 bg-[#202D29]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">
                    {tab} <span className="opacity-70 tabular-nums">({count})</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={`mt-6 sm:mt-7 grid gap-3.5 sm:gap-4 ${
              activeTab === 'All'
                ? 'grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                : 'grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {filteredAmenities.map((item, idx) => {
              const Icon = item.icon;
              const orphanSpanClass =
                activeTab === 'Bath & Care' && idx === filteredAmenities.length - 1
                  ? 'min-[415px]:col-span-2 lg:col-span-1'
                  : '';
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.26,
                    delay: Math.min(idx * 0.025, 0.25),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`group p-4 bg-[#F2EEE5]/55 border border-[#202D29]/10 hover:border-[#A88A5C]/50 hover:bg-[#FCFAF6] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_6px_18px_rgba(32,45,41,0.06)] ${orphanSpanClass}`}
                >
                  <div className="flex items-start gap-3">
                    <span className="w-8 h-8 inline-flex items-center justify-center bg-[#202D29]/6 text-[#8C7046] group-hover:bg-[#202D29] group-hover:text-[#D6BE96] transition-colors shrink-0">
                      <Icon className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" strokeWidth={1.65} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#202D29] leading-snug">
                        {item.name}
                      </p>
                      <p className="text-xs text-[#525852] mt-1 leading-relaxed">
                        {item.note}
                      </p>
                    </div>
                  </div>
                </motion.div>
              );
            })}

            {activeTab === 'All' && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="min-[415px]:col-span-2 lg:col-span-1 xl:col-span-2 p-4 sm:p-5 bg-[#202D29] text-[#FCFAF6] border border-[#202D29] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#D6BE96] font-medium">
                    Direct Front Desk Assistance
                  </p>
                  <p className="text-sm font-medium text-[#FCFAF6] mt-1 leading-snug">
                    Check-in {hotelConfig.property.checkInTime} · Check-out{' '}
                    {hotelConfig.property.checkOutTime}
                  </p>
                  <p className="text-xs text-[#FCFAF6]/75 mt-1 leading-relaxed">
                    Confirm live room availability, applicable tariff, or extra bedding directly with reception.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEnquiryModalOpen(true)}
                  className="shrink-0 min-h-[40px] px-4 py-2 bg-[#A88A5C] text-[#FCFAF6] text-xs font-medium hover:bg-[#94774A] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span>Enquire Now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}

            {activeTab === 'Sleep & Climate' && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.26, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="p-4 bg-[#202D29] text-[#FCFAF6] border border-[#202D29] flex items-start gap-3"
              >
                <span className="w-8 h-8 inline-flex items-center justify-center bg-[#FCFAF6]/10 text-[#D6BE96] shrink-0">
                  <Clock className="w-4 h-4" strokeWidth={1.65} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#FCFAF6] leading-snug">
                    {hotelConfig.property.totalRooms} AC Rooms · {hotelConfig.property.floors} Elevator Floors
                  </p>
                  <p className="text-xs text-[#FCFAF6]/75 mt-1 leading-relaxed">
                    Check-in {hotelConfig.property.checkInTime} / Check-out{' '}
                    {hotelConfig.property.checkOutTime} with generator power backup.
                  </p>
                </div>
              </motion.div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Full-Screen Room Photograph Viewer */}
      {lightboxOpen && (
        <Suspense fallback={null}>
          <GalleryLightbox
            items={[images.guestRoom]}
            activeIndex={0}
            onClose={() => setLightboxOpen(false)}
            onNavigate={() => {}}
          />
        </Suspense>
      )}

      {/* Pre-filled Room Enquiry Modal */}
      {enquiryModalOpen && (
        <Suspense fallback={null}>
          <RoomEnquiryModal
            open={enquiryModalOpen}
            onClose={() => setEnquiryModalOpen(false)}
            initialPurpose={selectedPurpose}
          />
        </Suspense>
      )}
    </div>
  );
}
