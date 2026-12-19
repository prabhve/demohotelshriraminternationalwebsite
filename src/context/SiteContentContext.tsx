import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { HOTEL_CONFIG } from '../config/hotel';
import {
  BANQUET_EVENT_TYPES,
  BANQUET_FEATURES,
  DINING_VENUES,
  EXTERNAL_TRUST_PROFILES,
  FACILITY_GROUPS,
  GALLERY_ITEMS,
  HOTEL_IMAGES,
  NEARBY_LANDMARKS,
  QUICK_INFO_HIGHLIGHTS,
  ROOM_FACILITIES,
  STAY_PURPOSES,
  FAQ_ITEMS,
} from '../data/hotelContent';
import { ROUTE_SEO } from '../data/seoMetadata';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { recordAuditLog } from '../services/auditService';
import {
  assertValidFirestoreId,
  stripUndefinedDeep,
  validateCmsSectionInput,
  validateEventInput,
  validateGalleryAssetInput,
  validateSiteSettingsInput,
} from '../services/dbValidation';
import {
  buildQuickWhatsAppUrl as rawBuildQuickWhatsAppUrl,
  buildWhatsAppUrl as rawBuildWhatsAppUrl,
  setLiveWhatsAppDigits,
} from '../utils/whatsapp';
import type {
  AboutCopyContent,
  AccommodationContent,
  BanquetCopyContent,
  BanquetFeatureItem,
  CmsRevisionRecord,
  CmsSectionMeta,
  ContactCopyContent,
  DiningContent,
  DiningVenueItem,
  EditableSeoMap,
  EditableSiteSettings,
  EventRecord,
  ExternalTrustProfileItem,
  FacilityGroupItem,
  FaqItem,
  FaqPageConfig,
  GalleryAssetRecord,
  GalleryPageConfig,
  HeroSlideshowConfig,
  HomeCopyContent,
  HomeSectionConfig,
  ImageSlotKey,
  LandmarkItem,
  LocationContent,
  PageCopyMap,
  QuickHighlightItem,
  RoomFacilityItem,
  StaffRole,
  StayPurposeItem,
  TrustSectionConfig,
} from '../types/admin';
import { ADMIN_AUTHORIZED_EMAIL } from '../types/admin';

export const DEFAULT_SITE_SETTINGS: EditableSiteSettings = {
  name: HOTEL_CONFIG.name,
  alternateName: HOTEL_CONFIG.alternateName,
  shortName: HOTEL_CONFIG.shortName,
  subtitle: HOTEL_CONFIG.subtitle,
  tagline: HOTEL_CONFIG.tagline,
  category: HOTEL_CONFIG.category,
  brandLogo: HOTEL_CONFIG.brandLogo,
  announcementBanner: '',
  announcementEnabled: false,
  addressLine1: HOTEL_CONFIG.address.line1,
  addressCorridor: HOTEL_CONFIG.address.corridor,
  addressLocality: HOTEL_CONFIG.address.locality,
  addressDistrict: HOTEL_CONFIG.address.district,
  addressState: HOTEL_CONFIG.address.state,
  addressPostalCode: HOTEL_CONFIG.address.postalCode,
  addressFull: HOTEL_CONFIG.address.full,
  mobileDisplay: HOTEL_CONFIG.contact.mobileDisplay,
  whatsappDigits: HOTEL_CONFIG.contact.whatsappDigits,
  landlineDisplay: HOTEL_CONFIG.contact.landlineDisplay,
  email: HOTEL_CONFIG.contact.email,
  totalRooms: HOTEL_CONFIG.property.totalRooms,
  floors: HOTEL_CONFIG.property.floors,
  roomCategory: HOTEL_CONFIG.property.roomCategory,
  standardOccupancy: HOTEL_CONFIG.property.standardOccupancy,
  extraBedPolicy: HOTEL_CONFIG.property.extraBedPolicy,
  checkInTime: HOTEL_CONFIG.property.checkInTime,
  checkOutTime: HOTEL_CONFIG.property.checkOutTime,
  earlyLatePolicy: HOTEL_CONFIG.property.earlyLatePolicy,
  receptionDesk: HOTEL_CONFIG.property.receptionDesk,
  parkingAndSecurity: HOTEL_CONFIG.property.parkingAndSecurity,
  tariffNotice: HOTEL_CONFIG.property.tariffNotice,
  defaultRoomTariff: 2200,
  googleMapsRating: HOTEL_CONFIG.externalDirectoryMetrics.googleMaps.rating,
  googleMapsReviewsLabel: HOTEL_CONFIG.externalDirectoryMetrics.googleMaps.reviewsLabel,
  justdialRating: HOTEL_CONFIG.externalDirectoryMetrics.justdial.rating,
  trustSectionVisible: true,
  enquiryAutoCloseEnabled: true,
  enquiryAutoCloseDays: 3,
};

export const DEFAULT_HOME_COPY: HomeCopyContent = {
  heroKicker: `${HOTEL_CONFIG.name} · Auri More, Anpara`,
  heroHeadline: 'An Elegant Stay in the Heart of Anpara.',
  heroSecondaryPhrase: 'Comfort • Hospitality • Convenience',
  heroDescription:
    'Discover a welcoming stay at Auri More, NH-75 in Anpara, bringing together 40 AC guest rooms, multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and indoor banquet spaces.',
  heroPrimaryCtaLabel: 'Enquire for a Stay',
  heroPrimaryCtaPath: '/contact',
  heroSecondaryCtaLabel: 'Explore Dining & Banquet',
  introKicker: 'A Composed Address on National Highway 75',
  introHeadline: 'Practical Hospitality for Travellers, Families, and Visiting Teams',
  introPara1:
    'Positioned right beside Anpara Police Station at Auri More, Hotel Shri Ram International brings together 40 furnished air-conditioned guest rooms across three elevator-served floors, on-site multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and an indoor air-conditioned banquet and conference hall.',
  introPara2:
    'Whether arriving by rail at Anpara Railway Station for regional power-project assignments, travelling along NH-75 with family, or gathering guests for a celebration, every essential stays seamlessly within reach under one roof.',
  introImageSrc: '',
  introImageCaption: 'Three-storey elevation at Auri More, Near Police Station',
  roomExplorerKicker: 'Interactive Room Explorer',
  roomExplorerHeadline: `Inspect Our ${HOTEL_CONFIG.property.roomCategory}`,
  diningKicker: 'Culinary & Evening Spaces',
  diningHeadline: 'Dining, Cafe & Indoor Lounge',
  facilitiesKicker: 'Essential Property Amenities',
  facilitiesHeadline: 'Facilities Built for Work & Family Stays',
  facilitiesDescription:
    'Three elevator-served floors backed by generator power, on-site vehicle parking, daily housekeeping, free Wi-Fi, and 24-hour front desk support.',
  facilitiesCtaLabel: 'Explore All Facilities',
  banquetKicker: 'Gatherings & Conferences',
  banquetHeadline: 'Indoor Air-Conditioned Banquet & Conference Hall',
  banquetDescription:
    'Host family celebrations, receptions, community gatherings, and business meetings inside our air-conditioned hall featuring a raised stage, in-house catering coordination, generator power backup, and 40 guest rooms on-site for visiting attendees.',
  banquetImageSrc: '',
  banquetCtaLabel: 'Explore Banquet Hall',
  banquetCtaPath: '/banquet',
  galleryKicker: 'Property Showcase',
  galleryHeadline: 'Inside Hotel Shri Ram International',
  galleryDescription:
    'Explore real photographs of our NH-75 hotel facade, covered arrival portico, furnished AC double rooms, Platinum Cafe, Hills Bar & Lounge, and banquet hall.',
  galleryCtaLabel: 'Open Full Photo Gallery',
  locationKicker: 'Auri More · NH-75 Connectivity',
  locationHeadline: 'Easy to Reach in Anpara, Sonbhadra',
  locationImageSrc: '',
  faqKicker: 'Guest Information',
  faqHeadline: 'Frequently Asked Questions',
  faqDescription:
    'Check-in timings, guest ID requirements, room inventory, extra bedding, parking, and banquet booking guidance before arrival.',
  faqCtaLabel: 'View All FAQs',
  footerCtaKicker: 'Direct Reception Assistance',
  footerCtaHeadline: 'Planning a Stay or Event in Anpara?',
  footerCtaDescription:
    'Speak directly with reception for confirmed room availability, current tariffs, group accommodations, or indoor banquet hall enquiries.',
  footerCtaPrimaryLabel: 'Send Enquiry Online',
  footerCtaPrimaryPath: '/contact',
  footerCtaSecondaryLabel: 'View Room Details',
  footerCtaSecondaryPath: '/accommodation',
};

export const DEFAULT_ABOUT_COPY: AboutCopyContent = {
  headerKicker: 'About the Property',
  headerTitle: 'Hotel Shri Ram International, Anpara',
  headerDescription:
    'A three-storey hospitality address at Auri More along National Highway 75, uniting 40 furnished air-conditioned guest rooms, multicuisine dining, and an indoor banquet & conference hall.',
  overviewKicker: 'Thoughtfully Positioned at Auri More',
  overviewHeadline: 'Accommodation, Dining & Gatherings Under One Roof',
  overviewPara1:
    'Located at Auri More, Near Police Station, NH-75 in Anpara, Sonbhadra, Hotel Shri Ram International serves individual travellers, corporate guests visiting regional power projects, families, and event hosts with dependable comfort and straightforward hospitality.',
  overviewPara2:
    'Our three-storey building houses 40 furnished air-conditioned double rooms linked by a guest elevator and backed by on-site generator power, daily housekeeping, Wi-Fi connectivity, laundry service, luggage storage assistance, travel assistance, and on-site vehicle parking.',
  layout: 'image-left',
  connectivityLayout: 'image-right',
  primaryImageSrc: '',
  primaryImageCaption: `Three-storey hotel facade and arrival portico facing ${HOTEL_CONFIG.address.corridor} at ${HOTEL_CONFIG.address.line1}.`,
  secondaryImageSrc: '',
  highlight1Title: 'Three-Storey Convenience',
  highlight1Desc:
    '40 furnished AC double rooms spread across three floors with elevator access, bedside intercom support, and seasonal heating for winter stays.',
  highlight2Title: 'Integrated Dining & Events',
  highlight2Desc:
    'In-house multicuisine kitchen, ground-floor Platinum Cafe frontage, Hills Bar & Lounge, and an indoor air-conditioned banquet and conference hall with a raised stage.',
  highlights: [
    {
      title: 'Three-Storey Convenience',
      description:
        '40 furnished AC double rooms spread across three floors with elevator access, bedside intercom support, and seasonal heating for winter stays.',
    },
    {
      title: 'Integrated Dining & Events',
      description:
        'In-house multicuisine kitchen, ground-floor Platinum Cafe frontage, Hills Bar & Lounge, and an indoor air-conditioned banquet and conference hall with a raised stage.',
    },
  ],
  connectivityKicker: 'Direct Highway & Rail Access',
  connectivityHeadline: 'Easy Orientation for Visiting Guests',
  connectivityPara1:
    'Situated adjacent to Anpara Police Station along NH-75 and approximately 1 km from Anpara Railway Station, the property offers an unmistakable arrival point with a covered portico and on-site vehicle parking.',
};

export const DEFAULT_BANQUET_COPY: BanquetCopyContent = {
  headerKicker: 'Banquet & Conference Hall',
  headerTitle: 'Indoor Air-Conditioned Event Space in Anpara',
  headerDescription:
    'Host family functions, receptions, community gatherings, and business meetings inside a dedicated air-conditioned hall with a raised stage and on-site guest accommodation.',
  sectionKicker: 'Designed for Celebrations & Meetings',
  sectionHeadline: 'Comfortable Indoor Venue on NH-75',
  sectionDescription:
    'Whether planning a formal family reception or a corporate briefing in Anpara, our indoor air-conditioned hall provides an organized venue with direct access from Auri More, on-site parking, and 40 guest rooms for visiting guests.',
  bannerImageSrc: '',
  bannerCaption:
    'Indoor air-conditioned banquet and conference hall featuring a built-in raised stage at Hotel Shri Ram International.',
  hallCapacityNote:
    'Hall seating layouts, catering details, and applicable charges are shared directly by hotel management based on your event date and guest count.',
  ctaLabel: 'Enquire for Your Event',
  ctaPath: '#banquet-enquiry',
  occasions: [
    'Family celebrations & milestone dinners',
    'Wedding receptions & engagement ceremonies',
    'Community & social gatherings',
    'Business meetings & regional briefings',
    'Corporate workshops & project conferences',
  ],
};

export const DEFAULT_PAGE_COPY: PageCopyMap = {
  accommodation: {
    headerKicker: 'Accommodation',
    headerTitle: '40 Furnished AC Guest Rooms',
    headerDescription:
      'Air-conditioned double rooms across three elevator-served floors at Auri More, tailored for solo corporate travellers, families, and group delegations.',
    sectionKicker: 'Single Verified Category',
    sectionHeadline: 'Furnished AC Double Room',
    sectionDescription:
      'Practical air-conditioned comfort with intercom support, en-suite bath, Wi-Fi access, daily housekeeping, and 24-hour room service.',
    ctaLabel: 'Request Availability',
    ctaPath: '/contact',
  },
  dining: {
    headerKicker: 'Dining & Lounge',
    headerTitle: 'Multicuisine Kitchen, Cafe & Lounge',
    headerDescription:
      'Enjoy freshly prepared North Indian and Chinese dining alongside ground-floor Platinum Cafe and Hills Bar & Lounge under one roof.',
    sectionKicker: 'Culinary Spaces',
    sectionHeadline: 'Three Distinct Hospitality Venues',
    sectionDescription:
      'Whether ordering in-room meals during an extended work assignment or meeting friends downstairs, our dining team serves everyday comfort cleanly.',
    ctaLabel: 'Enquire for Table or Group Dining',
    ctaPath: '/contact',
  },
  facilities: {
    headerKicker: 'Facilities & Services',
    headerTitle: 'Everyday Essentials for Work & Family Stays',
    headerDescription:
      'Thoughtfully organized property amenities supporting comfortable rest, seamless transit, generator backup, and event hosting in Anpara.',
    sectionKicker: 'Property Standards',
    sectionHeadline: 'Reliable Support Across All Three Floors',
    sectionDescription:
      'From covered entry and vehicle parking to elevator access, laundry, and 24-hour reception assistance.',
    ctaLabel: 'Plan Your Stay',
    ctaPath: '/contact',
  },
  gallery: {
    headerKicker: 'Photo & Video Gallery',
    headerTitle: 'Explore Our Property Visually',
    headerDescription:
      'Browse real photographs and video highlights of our NH-75 hotel facade, entrance portico, furnished AC rooms, cafe, lounge, and banquet hall.',
    sectionKicker: 'Property Showcase',
    sectionHeadline: 'Visual Walkthrough of Hotel Shri Ram International',
    sectionDescription:
      'All media displayed here represents our actual Auri More property in Anpara, Sonbhadra.',
    ctaLabel: 'Enquire About a Stay',
    ctaPath: '/contact',
  },
  location: {
    headerKicker: 'Location & Directions',
    headerTitle: 'Auri More · NH-75 · Anpara, Sonbhadra',
    headerDescription:
      'Directly beside Anpara Police Station on National Highway 75 and roughly 1 km from Anpara Railway Station for effortless arrival.',
    sectionKicker: 'Regional Connectivity',
    sectionHeadline: 'Gateway to Anpara, Singrauli & Obra Power Belt',
    sectionDescription:
      'Verify landmark distances and driving routes directly on Google Maps before travelling.',
    ctaLabel: 'Open Enquiry Form',
    ctaPath: '/contact',
  },
  contact: {
    headerKicker: 'Reservations & Contact',
    headerTitle: 'Speak Directly with Reception',
    headerDescription:
      'Share your room dates, dining requests, or banquet requirements. Enquiries are logged securely and handed off directly to our reception desk.',
    sectionKicker: 'Direct Reception Desk',
    sectionHeadline: 'Room Availability, Dining & Banquet Desk',
    sectionDescription:
      'Tariffs and room allocations are confirmed directly by our reception desk to ensure accurate rates for your dates.',
    ctaLabel: 'Call Reception',
    ctaPath: 'tel:+919598614567',
  },
  faq: {
    headerKicker: 'Guest Information',
    headerTitle: 'Frequently Asked Questions',
    headerDescription:
      'Clear answers regarding check-in/out timings, ID requirements, room inventory, dining facilities, parking, and banquet bookings.',
    sectionKicker: 'Quick Clarity',
    sectionHeadline: 'Everything to Know Before Arrival',
    sectionDescription:
      'Need further clarification? Reach our reception desk directly by phone or WhatsApp.',
    ctaLabel: 'Contact Reception',
    ctaPath: '/contact',
  },
};

export const DEFAULT_HERO_SLIDESHOW: HeroSlideshowConfig = {
  autoPlay: true,
  durationMs: 6500,
  transition: 'crossfade',
  slides: [
    {
      id: 'hero-facade',
      mediaType: 'image',
      src: HOTEL_IMAGES.facadeBanner.src,
      alt: HOTEL_IMAGES.facadeBanner.alt,
      label: 'Property Facade',
      caption: 'Three-storey hospitality address on National Highway 75 at Auri More, Anpara.',
      ctaLabel: 'Book Your Stay',
      ctaPath: '/contact',
      objectPosition: '50% 42%',
      visible: true,
      sortOrder: 0,
      width: HOTEL_IMAGES.facadeBanner.width,
      height: HOTEL_IMAGES.facadeBanner.height,
    },
    {
      id: 'hero-entrance',
      mediaType: 'image',
      src: HOTEL_IMAGES.gateEntrance.src,
      alt: HOTEL_IMAGES.gateEntrance.alt,
      label: 'Auri More Entrance',
      caption: 'Welcoming covered portico with direct vehicle arrival and reception access.',
      ctaLabel: 'View Location',
      ctaPath: '/location',
      objectPosition: '50% 45%',
      visible: true,
      sortOrder: 1,
      width: HOTEL_IMAGES.gateEntrance.width,
      height: HOTEL_IMAGES.gateEntrance.height,
    },
    {
      id: 'hero-room',
      mediaType: 'image',
      src: HOTEL_IMAGES.guestRoom.src,
      alt: HOTEL_IMAGES.guestRoom.alt,
      label: '40 AC Guest Rooms',
      caption: 'Furnished air-conditioned double rooms across three elevator-served floors.',
      ctaLabel: 'Explore Rooms',
      ctaPath: '/accommodation',
      objectPosition: '50% 50%',
      visible: true,
      sortOrder: 2,
      width: HOTEL_IMAGES.guestRoom.width,
      height: HOTEL_IMAGES.guestRoom.height,
    },
    {
      id: 'hero-banquet',
      mediaType: 'image',
      src: HOTEL_IMAGES.banquetHall.src,
      alt: HOTEL_IMAGES.banquetHall.alt,
      label: 'Banquet & Conferences',
      caption: 'Indoor air-conditioned banquet hall for celebrations and corporate gatherings.',
      ctaLabel: 'Explore Banquet Hall',
      ctaPath: '/banquet',
      objectPosition: '50% 50%',
      visible: true,
      sortOrder: 3,
      width: HOTEL_IMAGES.banquetHall.width,
      height: HOTEL_IMAGES.banquetHall.height,
    },
  ],
};

export const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'highlights', label: 'Quick Highlights Strip', visible: true, order: 0 },
  { id: 'bookingBar', label: 'Availability & Stay Strip', visible: true, order: 1 },
  { id: 'intro', label: 'Property Introduction', visible: true, order: 2 },
  { id: 'roomExplorer', label: 'Accommodation Explorer', visible: true, order: 3 },
  { id: 'dining', label: 'Dining & Lounge Preview', visible: true, order: 4 },
  { id: 'facilities', label: 'Facilities Highlights', visible: true, order: 5 },
  { id: 'banquet', label: 'Banquet & Events Preview', visible: true, order: 6 },
  { id: 'gallery', label: 'Gallery Showcase Preview', visible: true, order: 7 },
  { id: 'events', label: 'Upcoming Events & Gatherings', visible: true, order: 8 },
  { id: 'location', label: 'Location & Directions', visible: true, order: 9 },
  { id: 'faq', label: 'FAQ Quick Answers', visible: true, order: 10 },
  { id: 'trust', label: 'Verified External Profiles', visible: true, order: 11 },
  { id: 'footerCta', label: 'Reception CTA Banner', visible: true, order: 12 },
];

export const DEFAULT_ACCOMMODATION_CONTENT: AccommodationContent = {
  badgeLabel: `Primary Room Category · ${HOTEL_CONFIG.property.totalRooms} Rooms`,
  roomCategoryTitle: HOTEL_CONFIG.property.roomCategory,
  roomDescription:
    'Designed for calm rest after travel or workdays in Anpara and Sonbhadra, every guest room combines air conditioning, seasonal room heating, fresh double bedding, attached hot-and-cold water bath facilities, television, Wi-Fi, and direct room service.',
  occupancySummary: `Occupancy: ${HOTEL_CONFIG.property.standardOccupancy} · ${HOTEL_CONFIG.property.extraBedPolicy} · ${HOTEL_CONFIG.property.floors} elevator-served floors`,
  extraBedNote: HOTEL_CONFIG.property.extraBedPolicy,
  tariffLabel: 'Enquire for Current Tariff',
  roomImageSrc: '',
  primaryCtaLabel: 'Enquire About This Room',
  primaryCtaPath: '/contact?type=room#enquiry-desk',
  explorerKicker: 'Interactive Amenity Explorer',
  explorerHeadline: 'Complete In-Room Features & Provisions',
};

export const DEFAULT_DINING_CONTENT: DiningContent = {
  showcaseKicker: 'Three Distinct Culinary & Lounge Spaces',
  showcaseHeadline: 'Explore On-Site Dining',
  cuisineTitle: 'Freshly Cooked Multicuisine Meals & In-Room Dining',
  cuisineSubtitle: '01. Hotel Kitchen & Dining Room',
  cuisineDescription:
    'Every dish is prepared fresh in our in-house kitchen for resident guests and visiting diners. Current daily menu options are shared directly by our dining desk.',
  cuisines: [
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
  ],
  roomServiceBadge: 'Room Service Available',
  roomServiceNote:
    'For current menu selections, dietary requests, or group dining coordination, please send a direct dining enquiry to reception.',
  enquiryKicker: 'Culinary Coordination',
  enquiryHeadline: 'Menu & Group Dining Enquiry',
  enquiryDescription:
    'Planning a family dinner, group meal, Platinum Cafe visit, or lounge gathering? Send your venue and cuisine preferences directly to our team for current menu details and assistance.',
};

export const DEFAULT_GALLERY_CONFIG: GalleryPageConfig = {
  visibleCategories: [
    'Exterior',
    'Guest Room',
    'Platinum Cafe',
    'Hills Bar & Lounge',
    'Banquet',
    'Property Facilities',
  ],
  showFeaturedFirst: true,
  showMediaCount: true,
};

export const DEFAULT_LOCATION_CONTENT: LocationContent = {
  lat: HOTEL_CONFIG.coordinates.lat,
  lng: HOTEL_CONFIG.coordinates.lng,
  gpsLabel: HOTEL_CONFIG.coordinates.label,
  defaultZoom: 16,
  mapTitle: `Interactive Google Map — ${HOTEL_CONFIG.name}, ${HOTEL_CONFIG.address.locality}`,
  displayAddress: HOTEL_CONFIG.address.full,
  googleMapsProfileUrl: HOTEL_CONFIG.externalLinks.googleMapsProfile,
  googleMapsDirectionsUrl: HOTEL_CONFIG.externalLinks.googleMapsDirections,
  transitCardTitle: 'Arriving by Train or Highway?',
  transitCardDescription:
    'Anpara Railway Station lies approximately 1 km from the hotel. Call reception in advance if you would like travel assistance or arrival coordination.',
  arrivalWhatsappPrompt:
    'Could you please share directions and arrival guidance to Hotel Shri Ram International at Auri More, NH-75, Anpara?',
};

export const DEFAULT_CONTACT_CONTENT: ContactCopyContent = {
  formSectionKicker: 'Reception Enquiry Form',
  formSectionTitle: 'Submit a Room, Dining, or Event Enquiry',
  formIntro:
    'Select the nature of your stay or event. Enquiries are stored securely in our reception desk system with an optional WhatsApp handoff.',
  tariffNote: HOTEL_CONFIG.property.tariffNotice,
  confirmationGuidance:
    'Our reception desk responds directly by phone or WhatsApp during your preferred contact window.',
};

export const DEFAULT_FAQ_CONFIG: FaqPageConfig = {
  visibleCategories: [
    'Accommodation',
    'Booking & Policies',
    'Dining & Lounge',
    'Banquet & Events',
    'Location & Arrival',
  ],
  escalationTitle: 'Have Another Question?',
  escalationDescription:
    'Contact hotel reception directly for current room tariffs, group stay coordination, or banquet hall enquiries.',
  escalationCtaLabel: 'Contact Reception',
  escalationCtaPath: '/contact#enquiry-desk',
};

export const DEFAULT_TRUST_CONFIG: TrustSectionConfig = {
  visible: true,
  kicker: 'Independent Traveller Listings',
  headline: 'Verified External Profiles',
  description:
    'Read current, independently hosted guest feedback directly on each platform. Ratings and guest reviews remain attributed solely to their respective live directories.',
  googleMapsRating: HOTEL_CONFIG.externalDirectoryMetrics.googleMaps.rating,
  googleMapsReviewsLabel: HOTEL_CONFIG.externalDirectoryMetrics.googleMaps.reviewsLabel,
  justdialRating: HOTEL_CONFIG.externalDirectoryMetrics.justdial.rating,
};

export const DEFAULT_ROOM_FACILITIES: RoomFacilityItem[] = ROOM_FACILITIES.map((item, idx) => ({
  ...item,
  category:
    idx <= 2 ? 'Sleep & Climate' : idx <= 5 ? 'Bath & Care' : 'Essentials & Service',
  iconName:
    idx === 0
      ? 'BedDouble'
      : idx === 1
        ? 'Snowflake'
        : idx === 2
          ? 'Flame'
          : idx === 3
            ? 'Bath'
            : idx === 4
              ? 'Sparkles'
              : idx === 5
                ? 'Shirt'
                : idx === 6
                  ? 'Tv'
                  : idx === 7
                    ? 'PhoneCall'
                    : idx === 8
                      ? 'Droplets'
                      : idx === 9
                        ? 'Wifi'
                        : 'UtensilsCrossed',
}));

export const DEFAULT_FACILITY_GROUPS: FacilityGroupItem[] = FACILITY_GROUPS.map((g, idx) => ({
  ...g,
  subtitle:
    idx === 0
      ? '40 Furnished AC Double Rooms Across Three Floors'
      : idx === 1
        ? 'Hospitality Spaces Under One Roof'
        : idx === 2
          ? 'Dependable Utilities Right on NH-75'
          : 'Practical Local Support in Anpara',
  iconName:
    idx === 0 ? 'Snowflake' : idx === 1 ? 'UtensilsCrossed' : idx === 2 ? 'Building' : 'ConciergeBell',
  imageSlot:
    idx === 0
      ? 'guestRoom'
      : idx === 1
        ? 'banquetHall'
        : idx === 2
          ? 'facadeBanner'
          : 'gateEntrance',
  visible: true,
}));

const SLOT_BY_ID: Record<string, ImageSlotKey> = {
  'facade-banner': 'facadeBanner',
  'exterior-vertical': 'exteriorVertical',
  'gate-entrance': 'gateEntrance',
  'guest-room': 'guestRoom',
  'platinum-cafe': 'platinumCafe',
  'hills-bar-lounge': 'hillsBarLounge',
  'banquet-hall': 'banquetHall',
};

export const DEFAULT_GALLERY_ASSETS: GalleryAssetRecord[] = GALLERY_ITEMS.map((item, idx) => ({
  ...item,
  mediaType: item.mediaType || 'image',
  slotKey: SLOT_BY_ID[item.id] || 'galleryOnly',
  sortOrder: idx,
  visible: true,
}));

export const DEFAULT_DINING_VENUES: DiningVenueItem[] = DINING_VENUES.map((v) => ({
  id: v.id,
  index: v.index,
  name: v.name,
  subtitle: v.subtitle,
  description: v.description,
  highlights: [...v.highlights],
  imageSlotKey:
    v.id === 'platinum-cafe'
      ? 'platinumCafe'
      : v.id === 'hills-bar-lounge'
        ? 'hillsBarLounge'
        : null,
  placeholderNote: 'placeholderNote' in v ? v.placeholderNote : undefined,
  ctaLabel:
    v.id === 'platinum-cafe'
      ? 'Enquire About Platinum Cafe'
      : v.id === 'hills-bar-lounge'
        ? 'Enquire About Lounge or Group Meals'
        : 'Request Menu & Dining Enquiry',
  visible: true,
}));

function unwrapBlockPayload<T>(raw: unknown, isList: boolean): T | undefined {
  if (!raw) return undefined;
  if (isList && typeof raw === 'object' && 'items' in (raw as Record<string, unknown>)) {
    return (raw as { items: T }).items;
  }
  return raw as T;
}

export interface SiteContentContextValue {
  settings: EditableSiteSettings;
  hotelConfig: {
    name: string;
    alternateName: string;
    shortName: string;
    subtitle: string;
    tagline: string;
    category: string;
    brandLogo: string;
    address: {
      line1: string;
      corridor: string;
      locality: string;
      district: string;
      state: string;
      postalCode: string;
      country: string;
      full: string;
    };
    coordinates: typeof HOTEL_CONFIG.coordinates;
    contact: {
      mobileDisplay: string;
      mobileHref: string;
      whatsappDigits: string;
      landlineDisplay: string;
      landlineHref: string;
      email: string;
      emailHref: string;
    };
    property: {
      floors: number;
      totalRooms: number;
      roomCategory: string;
      standardOccupancy: string;
      extraBedPolicy: string;
      checkInTime: string;
      checkOutTime: string;
      earlyLatePolicy: string;
      receptionDesk: string;
      parkingAndSecurity: string;
      tariffNotice: string;
    };
    externalLinks: typeof HOTEL_CONFIG.externalLinks;
    externalDirectoryMetrics: {
      googleMaps: { rating: string; scale: string; reviewsLabel: string };
      justdial: { rating: string; scale: string; reviewsLabel: string };
    };
  };
  images: Record<Exclude<ImageSlotKey, 'galleryOnly'>, GalleryAssetRecord>;
  galleryItems: GalleryAssetRecord[];
  allGalleryAssets: GalleryAssetRecord[];
  heroSlideshow: HeroSlideshowConfig;
  homeSections: HomeSectionConfig[];
  homeCopy: HomeCopyContent;
  aboutCopy: AboutCopyContent;
  banquetCopy: BanquetCopyContent;
  accommodationContent: AccommodationContent;
  diningContent: DiningContent;
  galleryConfig: GalleryPageConfig;
  locationContent: LocationContent;
  contactContent: ContactCopyContent;
  faqConfig: FaqPageConfig;
  trustConfig: TrustSectionConfig;
  pageCopy: PageCopyMap;
  quickHighlights: QuickHighlightItem[];
  roomFacilities: RoomFacilityItem[];
  stayPurposes: StayPurposeItem[];
  diningVenues: DiningVenueItem[];
  banquetEventTypes: string[];
  banquetFeatures: BanquetFeatureItem[];
  facilityGroups: FacilityGroupItem[];
  nearbyLandmarks: LandmarkItem[];
  externalTrustProfiles: ExternalTrustProfileItem[];
  faqItems: FaqItem[];
  routeSeo: EditableSeoMap;
  events: EventRecord[];
  publishedEvents: EventRecord[];
  draftBlocks: Record<string, unknown>;
  draftSectionKeys: string[];
  publishedBlocks: Record<string, unknown>;
  cmsMeta: Record<string, CmsSectionMeta>;
  settingsMeta: { updatedAt?: string; updatedBy?: string };
  revisions: CmsRevisionRecord[];
  isPreviewMode: boolean;
  canPreviewDrafts: boolean;
  setPreviewMode: (enabled: boolean) => void;
  cloudConnected: boolean;
  isOnline: boolean;
  lastSyncAt: string | null;
  syncError: string | null;
  firebaseUser: User | null;
  staffRole: StaffRole | null;
  buildWhatsAppUrl: (message: string) => string;
  buildQuickWhatsAppUrl: (greeting: string) => string;
  saveSiteSettings: (next: EditableSiteSettings) => Promise<{ syncedToCloud: boolean }>;
  saveCmsSection: <T>(sectionKey: string, payload: T, options?: { note?: string }) => Promise<{ syncedToCloud: boolean }>;
  saveDraftSection: <T>(sectionKey: string, payload: T) => Promise<{ syncedToCloud: boolean }>;
  discardDraftSection: (sectionKey: string) => Promise<void>;
  publishSection: (sectionKey: string, note?: string) => Promise<{ syncedToCloud: boolean }>;
  publishAllDrafts: (note?: string) => Promise<{ count: number }>;
  rollbackToRevision: (revision: CmsRevisionRecord) => Promise<{ syncedToCloud: boolean }>;
  loadRevisionIntoDraft: (revision: CmsRevisionRecord) => Promise<{ syncedToCloud: boolean }>;
  saveGalleryAsset: (asset: GalleryAssetRecord) => Promise<{ syncedToCloud: boolean }>;
  reorderGalleryAssets: (orderedIds: string[]) => Promise<void>;
  removeGalleryAsset: (assetId: string) => Promise<{ syncedToCloud: boolean }>;
  saveEvent: (event: EventRecord) => Promise<{ syncedToCloud: boolean }>;
  deleteEvent: (eventId: string) => Promise<{ syncedToCloud: boolean }>;
}

const SiteContentContext = createContext<SiteContentContextValue | null>(null);

export function SiteContentProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);

  const [cloudSettings, setCloudSettings] = useState<EditableSiteSettings | null>(null);
  const [settingsMeta, setSettingsMeta] = useState<{ updatedAt?: string; updatedBy?: string }>({});
  const [publishedBlocks, setPublishedBlocks] = useState<Record<string, unknown>>({});
  const [blockVersions, setBlockVersions] = useState<Record<string, number>>({});
  const [publishedMetaMap, setPublishedMetaMap] = useState<
    Record<string, { version: number; publishedAt?: string; publishedBy?: string }>
  >({});
  const [draftBlocks, setDraftBlocks] = useState<Record<string, unknown>>({});
  const [draftMetaMap, setDraftMetaMap] = useState<
    Record<string, { draftUpdatedAt?: string; draftUpdatedBy?: string }>
  >({});
  const [revisions, setRevisions] = useState<CmsRevisionRecord[]>([]);
  const [cloudGallery, setCloudGallery] = useState<GalleryAssetRecord[] | null>(null);
  const [publishedEvents, setPublishedEvents] = useState<EventRecord[]>([]);
  const [staffEvents, setStaffEvents] = useState<EventRecord[]>([]);

  const [cloudConnected, setCloudConnected] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [isPreviewMode, setPreviewModeState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('preview') === 'draft';
  });

  // Track browser connectivity status
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Track Firebase auth & resolved staff role
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setStaffRole(null);
        return;
      }
      const normalizedEmail = (user.email || '').trim().toLowerCase();
      if (normalizedEmail === ADMIN_AUTHORIZED_EMAIL.toLowerCase() && user.emailVerified) {
        setStaffRole('owner');
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'admins', user.uid));
        if (snap.exists()) {
          const data = snap.data() as { role?: StaffRole; active?: boolean };
          if (data.active && data.role && user.emailVerified) {
            setStaffRole(data.role);
            return;
          }
        }
      } catch {
        // Not an active staff record
      }
      setStaffRole(null);
    });
    return () => unsub();
  }, []);

  const canManageCms = useMemo(
    () =>
      Boolean(firebaseUser?.emailVerified) &&
      (staffRole === 'owner' || staffRole === 'manager' || staffRole === 'editor'),
    [firebaseUser, staffRole]
  );

  // Sync live Firestore public CMS state (site_settings, cms_blocks, gallery_assets, published events)
  useEffect(() => {
    const parseIso = (rawTs: unknown): string | undefined => {
      if (!rawTs) return undefined;
      if (typeof rawTs === 'string') return rawTs;
      if (typeof rawTs === 'object' && rawTs !== null && 'toDate' in rawTs) {
        return (rawTs as { toDate: () => Date }).toDate().toISOString();
      }
      return undefined;
    };

    const markSync = () => {
      setCloudConnected(true);
      setLastSyncAt(new Date().toISOString());
      setSyncError(null);
    };

    const unsubSettings = onSnapshot(
      doc(db, 'site_settings', 'hotelProfile'),
      (snap) => {
        markSync();
        if (snap.exists()) {
          const data = snap.data() as EditableSiteSettings & { updatedAt?: unknown };
          setCloudSettings(data);
          setSettingsMeta({
            updatedAt: parseIso(data.updatedAt),
            updatedBy: data.updatedBy,
          });
        }
      },
      (err) => {
        setCloudConnected(false);
        setSyncError(err.message || 'Live settings sync interrupted.');
      }
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'cms_blocks'), limit(50)),
      (snap) => {
        markSync();
        const map: Record<string, unknown> = {};
        const vers: Record<string, number> = {};
        const meta: Record<string, { version: number; publishedAt?: string; publishedBy?: string }> = {};
        snap.forEach((docSnap) => {
          const data = docSnap.data() as {
            sectionKey?: string;
            payload?: unknown;
            version?: number;
            updatedAt?: unknown;
            updatedBy?: string;
          };
          if (data.sectionKey && data.payload !== undefined) {
            map[data.sectionKey] = data.payload;
            const version = data.version || 1;
            vers[data.sectionKey] = version;
            meta[data.sectionKey] = {
              version,
              publishedAt: parseIso(data.updatedAt),
              publishedBy: data.updatedBy,
            };
          }
        });
        setPublishedBlocks(map);
        setBlockVersions(vers);
        setPublishedMetaMap(meta);
      },
      (err) => {
        setSyncError(err.message || 'Live CMS block sync interrupted.');
      }
    );

    const unsubGallery = onSnapshot(
      query(collection(db, 'gallery_assets'), limit(120)),
      (snap) => {
        markSync();
        if (!snap.empty) {
          const list: GalleryAssetRecord[] = [];
          snap.forEach((docSnap) => {
            list.push(docSnap.data() as GalleryAssetRecord);
          });
          list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          setCloudGallery(list);
        }
      },
      (err) => {
        setSyncError(err.message || 'Live media gallery sync interrupted.');
      }
    );

    const unsubPubEvents = onSnapshot(
      query(collection(db, 'events'), where('status', '==', 'published'), limit(40)),
      (snap) => {
        markSync();
        const list: EventRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as EventRecord);
        });
        list.sort((a, b) => String(a.eventDate || '').localeCompare(String(b.eventDate || '')));
        setPublishedEvents(list);
      },
      () => {
        setPublishedEvents([]);
      }
    );

    return () => {
      unsubSettings();
      unsubBlocks();
      unsubGallery();
      unsubPubEvents();
    };
  }, []);

  // Staff-only live subscriptions (cms_drafts, cms_revisions, full events list)
  useEffect(() => {
    if (!canManageCms) {
      setDraftBlocks({});
      setDraftMetaMap({});
      setRevisions([]);
      setStaffEvents([]);
      return;
    }

    const parseIso = (rawTs: unknown): string | undefined => {
      if (!rawTs) return undefined;
      if (typeof rawTs === 'string') return rawTs;
      if (typeof rawTs === 'object' && rawTs !== null && 'toDate' in rawTs) {
        return (rawTs as { toDate: () => Date }).toDate().toISOString();
      }
      return undefined;
    };

    const unsubDrafts = onSnapshot(
      query(collection(db, 'cms_drafts'), limit(50)),
      (snap) => {
        const map: Record<string, unknown> = {};
        const dMeta: Record<string, { draftUpdatedAt?: string; draftUpdatedBy?: string }> = {};
        snap.forEach((docSnap) => {
          const data = docSnap.data() as {
            sectionKey?: string;
            payload?: unknown;
            updatedAt?: unknown;
            updatedBy?: string;
          };
          if (data.sectionKey && data.payload !== undefined) {
            map[data.sectionKey] = data.payload;
            dMeta[data.sectionKey] = {
              draftUpdatedAt: parseIso(data.updatedAt),
              draftUpdatedBy: data.updatedBy,
            };
          }
        });
        setDraftBlocks(map);
        setDraftMetaMap(dMeta);
      },
      (err) => {
        setSyncError(err.message || 'Unable to sync CMS drafts.');
      }
    );

    const unsubRevs = onSnapshot(
      query(collection(db, 'cms_revisions'), limit(80)),
      (snap) => {
        const list: CmsRevisionRecord[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as Record<string, unknown>;
          const pubIso = raw.publishedAt
            ? typeof raw.publishedAt === 'string'
              ? raw.publishedAt
              : (raw.publishedAt as { toDate?: () => Date; seconds?: number })?.toDate
                ? (raw.publishedAt as { toDate: () => Date }).toDate().toISOString()
                : typeof (raw.publishedAt as { seconds?: number }).seconds === 'number'
                  ? new Date((raw.publishedAt as { seconds: number }).seconds * 1000).toISOString()
                  : ''
            : '';
          const publishedAt = pubIso || new Date().toISOString();
          list.push({
            id: docSnap.id,
            sectionKey: String(raw.sectionKey || ''),
            version: Number(raw.version || 1),
            payload: (raw.payload as Record<string, unknown>) || {},
            publishedBy: String(raw.publishedBy || ''),
            publishedAt,
            note: raw.note ? String(raw.note) : undefined,
          });
        });
        list.sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
        setRevisions(list);
      },
      (err) => {
        setSyncError(err.message || 'Unable to sync CMS revision history.');
      }
    );

    const unsubAllEvents = onSnapshot(
      query(collection(db, 'events'), limit(80)),
      (snap) => {
        const list: EventRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as EventRecord);
        });
        list.sort((a, b) => String(b.eventDate || '').localeCompare(String(a.eventDate || '')));
        setStaffEvents(list);
      },
      (err) => {
        setSyncError(err.message || 'Unable to sync Events list.');
      }
    );

    return () => {
      unsubDrafts();
      unsubRevs();
      unsubAllEvents();
    };
  }, [canManageCms]);

  const setPreviewMode = useCallback((enabled: boolean) => {
    setPreviewModeState(enabled);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (enabled) {
        url.searchParams.set('preview', 'draft');
      } else {
        url.searchParams.delete('preview');
      }
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const canPreviewDrafts = canManageCms;
  const effectivePreview = isPreviewMode && canPreviewDrafts;

  // Effective blocks used to render the site (published + optional drafts when previewing)
  const activeBlocks = useMemo(() => {
    if (!effectivePreview) return publishedBlocks;
    return {
      ...publishedBlocks,
      ...draftBlocks,
    };
  }, [draftBlocks, effectivePreview, publishedBlocks]);

  const settings: EditableSiteSettings = useMemo(
    () => ({
      ...DEFAULT_SITE_SETTINGS,
      ...(cloudSettings || {}),
    }),
    [cloudSettings]
  );

  useEffect(() => {
    setLiveWhatsAppDigits(settings.whatsappDigits);
  }, [settings.whatsappDigits]);

  const locationContent: LocationContent = useMemo(
    () => ({
      ...DEFAULT_LOCATION_CONTENT,
      ...(unwrapBlockPayload<Partial<LocationContent>>(activeBlocks.locationContent, false) || {}),
    }),
    [activeBlocks.locationContent]
  );

  const trustConfig: TrustSectionConfig = useMemo(() => {
    const raw = unwrapBlockPayload<Partial<TrustSectionConfig>>(activeBlocks.trustConfig, false) || {};
    return {
      ...DEFAULT_TRUST_CONFIG,
      visible:
        typeof raw.visible === 'boolean'
          ? raw.visible
          : settings.trustSectionVisible ?? DEFAULT_TRUST_CONFIG.visible,
      googleMapsRating: raw.googleMapsRating || settings.googleMapsRating || DEFAULT_TRUST_CONFIG.googleMapsRating,
      googleMapsReviewsLabel:
        raw.googleMapsReviewsLabel ||
        settings.googleMapsReviewsLabel ||
        DEFAULT_TRUST_CONFIG.googleMapsReviewsLabel,
      justdialRating: raw.justdialRating || settings.justdialRating || DEFAULT_TRUST_CONFIG.justdialRating,
      ...(raw.kicker ? { kicker: raw.kicker } : {}),
      ...(raw.headline ? { headline: raw.headline } : {}),
      ...(raw.description ? { description: raw.description } : {}),
    };
  }, [
    activeBlocks.trustConfig,
    settings.googleMapsRating,
    settings.googleMapsReviewsLabel,
    settings.justdialRating,
    settings.trustSectionVisible,
  ]);

  const hotelConfig = useMemo(() => {
    const mobileDigits = settings.mobileDisplay.replace(/[^\d]/g, '') || '919598614567';
    const landlineDigits = settings.landlineDisplay.replace(/[^\d]/g, '');
    const formattedLandlineHref = landlineDigits.startsWith('0')
      ? `tel:+91${landlineDigits.slice(1)}`
      : `tel:${landlineDigits}`;

    return {
      name: settings.name,
      alternateName: settings.alternateName,
      shortName: settings.shortName,
      subtitle: settings.subtitle,
      tagline: settings.tagline,
      category: settings.category,
      brandLogo: settings.brandLogo,
      address: {
        line1: settings.addressLine1,
        corridor: settings.addressCorridor,
        locality: settings.addressLocality,
        district: settings.addressDistrict,
        state: settings.addressState,
        postalCode: settings.addressPostalCode,
        country: HOTEL_CONFIG.address.country,
        full: locationContent.displayAddress || settings.addressFull,
      },
      coordinates: {
        ...HOTEL_CONFIG.coordinates,
        lat: locationContent.lat || HOTEL_CONFIG.coordinates.lat,
        lng: locationContent.lng || HOTEL_CONFIG.coordinates.lng,
        label: locationContent.gpsLabel || HOTEL_CONFIG.coordinates.label,
      },
      contact: {
        mobileDisplay: settings.mobileDisplay,
        mobileHref: `tel:+${mobileDigits}`,
        whatsappDigits: settings.whatsappDigits,
        landlineDisplay: settings.landlineDisplay,
        landlineHref: formattedLandlineHref || HOTEL_CONFIG.contact.landlineHref,
        email: settings.email,
        emailHref: `mailto:${settings.email}`,
      },
      property: {
        floors: settings.floors,
        totalRooms: settings.totalRooms,
        roomCategory: settings.roomCategory,
        standardOccupancy: settings.standardOccupancy,
        extraBedPolicy: settings.extraBedPolicy,
        checkInTime: settings.checkInTime,
        checkOutTime: settings.checkOutTime,
        earlyLatePolicy: settings.earlyLatePolicy,
        receptionDesk: settings.receptionDesk,
        parkingAndSecurity: settings.parkingAndSecurity,
        tariffNotice: settings.tariffNotice,
      },
      externalLinks: {
        ...HOTEL_CONFIG.externalLinks,
        googleMapsProfile: locationContent.googleMapsProfileUrl || HOTEL_CONFIG.externalLinks.googleMapsProfile,
        googleMapsDirections:
          locationContent.googleMapsDirectionsUrl || HOTEL_CONFIG.externalLinks.googleMapsDirections,
      },
      externalDirectoryMetrics: {
        googleMaps: {
          rating: trustConfig.googleMapsRating,
          scale: '5',
          reviewsLabel: trustConfig.googleMapsReviewsLabel,
        },
        justdial: {
          rating: trustConfig.justdialRating,
          scale: '5',
          reviewsLabel: HOTEL_CONFIG.externalDirectoryMetrics.justdial.reviewsLabel,
        },
      },
    };
  }, [locationContent, settings, trustConfig]);

  const allGalleryAssets: GalleryAssetRecord[] = useMemo(() => {
    if (cloudGallery && cloudGallery.length > 0) return cloudGallery;
    return DEFAULT_GALLERY_ASSETS;
  }, [cloudGallery]);

  const galleryItems = useMemo(
    () => allGalleryAssets.filter((item) => item.visible !== false),
    [allGalleryAssets]
  );

  const images = useMemo(() => {
    const bySlot = (slotKey: Exclude<ImageSlotKey, 'galleryOnly'>, fallback: typeof HOTEL_IMAGES.facadeBanner) => {
      const matched =
        allGalleryAssets.find((item) => item.slotKey === slotKey && item.visible !== false) ||
        allGalleryAssets.find((item) => item.slotKey === slotKey);
      return (
        matched || {
          ...fallback,
          mediaType: 'image' as const,
          slotKey,
          sortOrder: 0,
          visible: true,
        }
      );
    };

    return {
      facadeBanner: bySlot('facadeBanner', HOTEL_IMAGES.facadeBanner),
      exteriorVertical: bySlot('exteriorVertical', HOTEL_IMAGES.exteriorVertical),
      gateEntrance: bySlot('gateEntrance', HOTEL_IMAGES.gateEntrance),
      guestRoom: bySlot('guestRoom', HOTEL_IMAGES.guestRoom),
      platinumCafe: bySlot('platinumCafe', HOTEL_IMAGES.platinumCafe),
      hillsBarLounge: bySlot('hillsBarLounge', HOTEL_IMAGES.hillsBarLounge),
      banquetHall: bySlot('banquetHall', HOTEL_IMAGES.banquetHall),
    };
  }, [allGalleryAssets]);

  const heroSlideshow: HeroSlideshowConfig = useMemo(() => {
    const raw = unwrapBlockPayload<Partial<HeroSlideshowConfig>>(activeBlocks.heroSlideshow, false);
    if (!raw) return DEFAULT_HERO_SLIDESHOW;
    return {
      autoPlay: raw.autoPlay ?? DEFAULT_HERO_SLIDESHOW.autoPlay,
      durationMs: raw.durationMs ?? DEFAULT_HERO_SLIDESHOW.durationMs,
      transition: raw.transition ?? DEFAULT_HERO_SLIDESHOW.transition,
      slides: Array.isArray(raw.slides) && raw.slides.length > 0 ? raw.slides : DEFAULT_HERO_SLIDESHOW.slides,
    };
  }, [activeBlocks.heroSlideshow]);

  const homeSections: HomeSectionConfig[] = useMemo(() => {
    const raw = unwrapBlockPayload<HomeSectionConfig[]>(activeBlocks.homeSections, true);
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_HOME_SECTIONS;
    const known = new Map(raw.map((s) => [s.id, s]));
    return DEFAULT_HOME_SECTIONS.map((def) => known.get(def.id) || def).sort((a, b) => a.order - b.order);
  }, [activeBlocks.homeSections]);

  const homeCopy: HomeCopyContent = useMemo(
    () => ({
      ...DEFAULT_HOME_COPY,
      ...(unwrapBlockPayload<Partial<HomeCopyContent>>(activeBlocks.homeCopy, false) || {}),
    }),
    [activeBlocks.homeCopy]
  );

  const aboutCopy: AboutCopyContent = useMemo(
    () => ({
      ...DEFAULT_ABOUT_COPY,
      ...(unwrapBlockPayload<Partial<AboutCopyContent>>(activeBlocks.aboutCopy, false) || {}),
    }),
    [activeBlocks.aboutCopy]
  );

  const banquetCopy: BanquetCopyContent = useMemo(
    () => ({
      ...DEFAULT_BANQUET_COPY,
      ...(unwrapBlockPayload<Partial<BanquetCopyContent>>(activeBlocks.banquetCopy, false) || {}),
    }),
    [activeBlocks.banquetCopy]
  );

  const accommodationContent: AccommodationContent = useMemo(
    () => ({
      ...DEFAULT_ACCOMMODATION_CONTENT,
      ...(unwrapBlockPayload<Partial<AccommodationContent>>(activeBlocks.accommodationContent, false) || {}),
    }),
    [activeBlocks.accommodationContent]
  );

  const diningContent: DiningContent = useMemo(
    () => ({
      ...DEFAULT_DINING_CONTENT,
      ...(unwrapBlockPayload<Partial<DiningContent>>(activeBlocks.diningContent, false) || {}),
    }),
    [activeBlocks.diningContent]
  );

  const galleryConfig: GalleryPageConfig = useMemo(
    () => ({
      ...DEFAULT_GALLERY_CONFIG,
      ...(unwrapBlockPayload<Partial<GalleryPageConfig>>(activeBlocks.galleryConfig, false) || {}),
    }),
    [activeBlocks.galleryConfig]
  );

  const contactContent: ContactCopyContent = useMemo(
    () => ({
      ...DEFAULT_CONTACT_CONTENT,
      ...(unwrapBlockPayload<Partial<ContactCopyContent>>(activeBlocks.contactContent, false) || {}),
    }),
    [activeBlocks.contactContent]
  );

  const faqConfig: FaqPageConfig = useMemo(
    () => ({
      ...DEFAULT_FAQ_CONFIG,
      ...(unwrapBlockPayload<Partial<FaqPageConfig>>(activeBlocks.faqConfig, false) || {}),
    }),
    [activeBlocks.faqConfig]
  );

  const pageCopy: PageCopyMap = useMemo(() => {
    const raw = unwrapBlockPayload<Partial<PageCopyMap>>(activeBlocks.pageCopy, false) || {};
    return {
      accommodation: { ...DEFAULT_PAGE_COPY.accommodation, ...(raw.accommodation || {}) },
      dining: { ...DEFAULT_PAGE_COPY.dining, ...(raw.dining || {}) },
      facilities: { ...DEFAULT_PAGE_COPY.facilities, ...(raw.facilities || {}) },
      gallery: { ...DEFAULT_PAGE_COPY.gallery, ...(raw.gallery || {}) },
      location: { ...DEFAULT_PAGE_COPY.location, ...(raw.location || {}) },
      contact: { ...DEFAULT_PAGE_COPY.contact, ...(raw.contact || {}) },
      faq: { ...DEFAULT_PAGE_COPY.faq, ...(raw.faq || {}) },
    };
  }, [activeBlocks.pageCopy]);

  const quickHighlights = useMemo(
    () => unwrapBlockPayload<QuickHighlightItem[]>(activeBlocks.quickHighlights, true) || QUICK_INFO_HIGHLIGHTS,
    [activeBlocks.quickHighlights]
  );

  const roomFacilities = useMemo(
    () => unwrapBlockPayload<RoomFacilityItem[]>(activeBlocks.roomFacilities, true) || DEFAULT_ROOM_FACILITIES,
    [activeBlocks.roomFacilities]
  );

  const stayPurposes = useMemo(
    () => unwrapBlockPayload<StayPurposeItem[]>(activeBlocks.stayPurposes, true) || STAY_PURPOSES,
    [activeBlocks.stayPurposes]
  );

  const diningVenues = useMemo(
    () => unwrapBlockPayload<DiningVenueItem[]>(activeBlocks.diningVenues, true) || DEFAULT_DINING_VENUES,
    [activeBlocks.diningVenues]
  );

  const banquetEventTypes = useMemo(
    () => unwrapBlockPayload<string[]>(activeBlocks.banquetEventTypes, true) || BANQUET_EVENT_TYPES,
    [activeBlocks.banquetEventTypes]
  );

  const banquetFeatures = useMemo(
    () => unwrapBlockPayload<BanquetFeatureItem[]>(activeBlocks.banquetFeatures, true) || BANQUET_FEATURES,
    [activeBlocks.banquetFeatures]
  );

  const facilityGroups = useMemo(
    () => unwrapBlockPayload<FacilityGroupItem[]>(activeBlocks.facilityGroups, true) || DEFAULT_FACILITY_GROUPS,
    [activeBlocks.facilityGroups]
  );

  const nearbyLandmarks = useMemo(
    () => unwrapBlockPayload<LandmarkItem[]>(activeBlocks.nearbyLandmarks, true) || NEARBY_LANDMARKS,
    [activeBlocks.nearbyLandmarks]
  );

  const externalTrustProfiles = useMemo(
    () =>
      unwrapBlockPayload<ExternalTrustProfileItem[]>(activeBlocks.externalTrustProfiles, true) ||
      EXTERNAL_TRUST_PROFILES,
    [activeBlocks.externalTrustProfiles]
  );

  const faqItems = useMemo(
    () => unwrapBlockPayload<FaqItem[]>(activeBlocks.faqItems, true) || FAQ_ITEMS,
    [activeBlocks.faqItems]
  );

  const routeSeo: EditableSeoMap = useMemo(
    () => ({
      ...ROUTE_SEO,
      ...(unwrapBlockPayload<EditableSeoMap>(activeBlocks.routeSeo, false) || {}),
    }),
    [activeBlocks.routeSeo]
  );

  const draftSectionKeys = useMemo(() => Object.keys(draftBlocks), [draftBlocks]);

  const cmsMeta = useMemo(() => {
    const allKeys = new Set([
      ...Object.keys(publishedMetaMap),
      ...Object.keys(draftMetaMap),
    ]);
    const out: Record<string, CmsSectionMeta> = {};
    for (const key of allKeys) {
      const pub = publishedMetaMap[key];
      const dft = draftMetaMap[key];
      out[key] = {
        sectionKey: key,
        version: pub?.version || 0,
        hasDraftChanges: Boolean(draftBlocks[key] !== undefined),
        publishedAt: pub?.publishedAt,
        publishedBy: pub?.publishedBy,
        draftUpdatedAt: dft?.draftUpdatedAt,
        draftUpdatedBy: dft?.draftUpdatedBy,
      };
    }
    return out;
  }, [draftBlocks, draftMetaMap, publishedMetaMap]);

  const events = useMemo(() => {
    if (canManageCms && staffEvents.length > 0) return staffEvents;
    return publishedEvents;
  }, [canManageCms, publishedEvents, staffEvents]);

  const saveSiteSettings = useCallback(
    async (next: EditableSiteSettings): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to save hotel settings.');
      }
      if (staffRole !== 'owner' && staffRole !== 'manager' && staffRole !== 'editor') {
        throw new Error('Your staff role is not permitted to update website settings.');
      }
      const cleanPayload = validateSiteSettingsInput(next, auth.currentUser.uid);
      try {
        if (staffRole === 'owner') {
          await setDoc(doc(db, 'site_settings', 'hotelProfile'), {
            ...cleanPayload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'site_settings', 'hotelProfile'), {
            announcementBanner: cleanPayload.announcementBanner,
            announcementEnabled: cleanPayload.announcementEnabled,
            trustSectionVisible: cleanPayload.trustSectionVisible,
            tagline: cleanPayload.tagline,
            subtitle: cleanPayload.subtitle,
            brandLogo: cleanPayload.brandLogo,
            updatedBy: cleanPayload.updatedBy,
            updatedAt: serverTimestamp(),
          });
        }
        await recordAuditLog({
          action: staffRole === 'owner' ? 'settings_update' : 'cms_banner_settings_update',
          entityType: 'settings',
          entityId: 'hotelProfile',
          newSummary:
            staffRole === 'owner'
              ? `Updated hotel settings (${cleanPayload.name}, Tariff INR ${cleanPayload.defaultRoomTariff})`
              : `Updated announcement banner / display toggles (${cleanPayload.announcementEnabled ? 'Banner ON' : 'Banner OFF'})`,
          actorRole: staffRole,
        });
        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'site_settings/hotelProfile');
      }
    },
    [staffRole]
  );

  const saveDraftSection = useCallback(
    async <T,>(sectionKey: string, payload: T): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to save CMS drafts.');
      }
      const actor = auth.currentUser.email || auth.currentUser.uid;
      const validated = validateCmsSectionInput(sectionKey, payload, actor);
      try {
        await setDoc(doc(db, 'cms_drafts', validated.sectionKey), {
          sectionKey: validated.sectionKey,
          payload: validated.payload,
          updatedBy: validated.updatedBy,
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog({
          action: 'cms_save_draft',
          entityType: 'cms',
          entityId: validated.sectionKey,
          newSummary: `Saved CMS draft for ${validated.sectionKey}`,
          actorRole: staffRole || 'owner',
        });
        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `cms_drafts/${sectionKey}`);
      }
    },
    [staffRole]
  );

  const discardDraftSection = useCallback(
    async (sectionKey: string): Promise<void> => {
      if (!auth.currentUser) return;
      const cleanKey = assertValidFirestoreId(sectionKey, 'CMS sectionKey');
      try {
        await deleteDoc(doc(db, 'cms_drafts', cleanKey));
        await recordAuditLog({
          action: 'cms_discard_draft',
          entityType: 'cms',
          entityId: cleanKey,
          newSummary: `Discarded unpublished draft for ${cleanKey}`,
          actorRole: staffRole || 'owner',
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `cms_drafts/${cleanKey}`);
      }
    },
    [staffRole]
  );

  const saveCmsSection = useCallback(
    async <T,>(
      sectionKey: string,
      payload: T,
      options?: { note?: string }
    ): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to publish CMS changes.');
      }
      const actor = auth.currentUser.email || auth.currentUser.uid;
      const nextVersion = (blockVersions[sectionKey] || 0) + 1;
      const validated = validateCmsSectionInput(
        sectionKey,
        payload,
        actor,
        nextVersion
      );
      const revId = `${validated.sectionKey}-v${nextVersion}-${Date.now()}`;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'cms_blocks', validated.sectionKey), {
          sectionKey: validated.sectionKey,
          payload: validated.payload,
          version: nextVersion,
          updatedBy: validated.updatedBy,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'cms_revisions', revId), {
          sectionKey: validated.sectionKey,
          version: nextVersion,
          payload: validated.payload,
          publishedBy: actor,
          publishedAt: serverTimestamp(),
          note: (options?.note || `Published ${validated.sectionKey} v${nextVersion}`).slice(0, 240),
        });
        batch.delete(doc(db, 'cms_drafts', validated.sectionKey));
        await batch.commit();

        await recordAuditLog({
          action: 'cms_publish',
          entityType: 'cms',
          entityId: validated.sectionKey,
          reference: `v${nextVersion}`,
          newSummary: options?.note || `Published CMS section ${validated.sectionKey} (v${nextVersion})`,
          actorRole: staffRole || 'owner',
        });

        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `cms_blocks/${sectionKey}`);
      }
    },
    [blockVersions, staffRole]
  );

  const publishSection = useCallback(
    async (sectionKey: string, note?: string): Promise<{ syncedToCloud: boolean }> => {
      const draft = draftBlocks[sectionKey];
      if (!draft) {
        throw new Error('No draft found for this section.');
      }
      return saveCmsSection(sectionKey, draft, { note });
    },
    [draftBlocks, saveCmsSection]
  );

  const publishAllDrafts = useCallback(
    async (note?: string): Promise<{ count: number }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to publish drafts.');
      }
      const entries = Object.entries(draftBlocks);
      if (entries.length === 0) return { count: 0 };

      const actor = auth.currentUser.email || auth.currentUser.uid;
      const batch = writeBatch(db);
      for (const [sectionKey, draftPayload] of entries) {
        const nextVersion = (blockVersions[sectionKey] || 0) + 1;
        const validated = validateCmsSectionInput(
          sectionKey,
          draftPayload,
          actor,
          nextVersion
        );
        const revId = `${validated.sectionKey}-v${nextVersion}-${Date.now()}`;
        batch.set(doc(db, 'cms_blocks', validated.sectionKey), {
          sectionKey: validated.sectionKey,
          payload: validated.payload,
          version: nextVersion,
          updatedBy: validated.updatedBy,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'cms_revisions', revId), {
          sectionKey: validated.sectionKey,
          version: nextVersion,
          payload: validated.payload,
          publishedBy: actor,
          publishedAt: serverTimestamp(),
          note: (note || `Batch publish ${validated.sectionKey} v${nextVersion}`).slice(0, 240),
        });
        batch.delete(doc(db, 'cms_drafts', validated.sectionKey));
      }
      await batch.commit();

      await recordAuditLog({
        action: 'cms_publish_all',
        entityType: 'cms',
        entityId: 'batch',
        newSummary: `Published ${entries.length} draft section(s): ${entries.map(([k]) => k).join(', ')}`,
        actorRole: staffRole || 'owner',
      });

      return { count: entries.length };
    },
    [blockVersions, draftBlocks, staffRole]
  );

  const rollbackToRevision = useCallback(
    async (revision: CmsRevisionRecord): Promise<{ syncedToCloud: boolean }> => {
      return saveCmsSection(revision.sectionKey, revision.payload, {
        note: `Rollback to v${revision.version}`,
      });
    },
    [saveCmsSection]
  );

  const loadRevisionIntoDraft = useCallback(
    async (revision: CmsRevisionRecord): Promise<{ syncedToCloud: boolean }> => {
      const res = await saveDraftSection(revision.sectionKey, revision.payload);
      await recordAuditLog({
        action: 'cms_revision_to_draft',
        entityType: 'cms',
        entityId: revision.sectionKey,
        reference: `v${revision.version}`,
        newSummary: `Loaded revision v${revision.version} of ${revision.sectionKey} into draft`,
        actorRole: staffRole || 'owner',
      });
      return res;
    },
    [saveDraftSection, staffRole]
  );

  const saveGalleryAsset = useCallback(
    async (asset: GalleryAssetRecord): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to save media assets.');
      }

      try {
        const batch = writeBatch(db);

        // If assigning a homepage/section slot, clear that slot from any other asset cleanly
        if (asset.slotKey !== 'galleryOnly') {
          for (const existing of allGalleryAssets) {
            if (existing.id !== asset.id && existing.slotKey === asset.slotKey) {
              batch.set(
                doc(db, 'gallery_assets', existing.id),
                stripUndefinedDeep({
                  ...existing,
                  slotKey: 'galleryOnly',
                  updatedBy: auth.currentUser.uid,
                  updatedAt: serverTimestamp(),
                }),
                { merge: true }
              );
            }
          }
        }

        const cleanDoc = validateGalleryAssetInput(asset, auth.currentUser.uid);

        batch.set(doc(db, 'gallery_assets', asset.id), {
          ...cleanDoc,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        await recordAuditLog({
          action: 'media_save',
          entityType: 'media',
          entityId: asset.id,
          newSummary: `${asset.title} (${asset.slotKey}, ${asset.mediaType || 'image'})`,
          actorRole: staffRole || 'owner',
        });

        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `gallery_assets/${asset.id}`);
      }
    },
    [allGalleryAssets, staffRole]
  );

  const reorderGalleryAssets = useCallback(
    async (orderedIds: string[]): Promise<void> => {
      if (!auth.currentUser) return;
      const batch = writeBatch(db);
      const map = new Map(allGalleryAssets.map((a) => [a.id, a]));
      orderedIds.forEach((id, idx) => {
        const asset = map.get(id);
        if (!asset) return;
        const clean = validateGalleryAssetInput({ ...asset, sortOrder: idx }, auth.currentUser!.uid);
        batch.set(
          doc(db, 'gallery_assets', asset.id),
          {
            ...clean,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      });
      await batch.commit();
      await recordAuditLog({
        action: 'media_reorder',
        entityType: 'media',
        entityId: 'gallery_order',
        newSummary: `Reordered ${orderedIds.length} gallery assets`,
        actorRole: staffRole || 'owner',
      });
    },
    [allGalleryAssets, staffRole]
  );

  const removeGalleryAsset = useCallback(
    async (assetId: string): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to remove media assets.');
      }
      const cleanId = assertValidFirestoreId(assetId, 'GalleryAsset');
      try {
        await deleteDoc(doc(db, 'gallery_assets', cleanId));
        await recordAuditLog({
          action: 'media_delete',
          entityType: 'media',
          entityId: cleanId,
          newSummary: `Deleted gallery asset ${cleanId}`,
          actorRole: staffRole || 'owner',
        });
        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `gallery_assets/${cleanId}`);
      }
    },
    [staffRole]
  );

  const saveEvent = useCallback(
    async (event: EventRecord): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to save events.');
      }
      const cleanEvent = validateEventInput(event, auth.currentUser.uid);

      try {
        await setDoc(doc(db, 'events', String(cleanEvent.id)), cleanEvent);
        await recordAuditLog({
          action: 'event_save',
          entityType: 'event',
          entityId: String(cleanEvent.id),
          reference: String(cleanEvent.slug),
          newSummary: `${cleanEvent.title} (${cleanEvent.status})`,
          actorRole: staffRole || 'owner',
        });
        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `events/${event.id}`);
      }
    },
    [staffRole]
  );

  const deleteEvent = useCallback(
    async (eventId: string): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to delete events.');
      }
      try {
        await deleteDoc(doc(db, 'events', eventId));
        await recordAuditLog({
          action: 'event_delete',
          entityType: 'event',
          entityId: eventId,
          newSummary: `Deleted event ${eventId}`,
          actorRole: staffRole || 'owner',
        });
        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
      }
    },
    [staffRole]
  );

  const buildWhatsAppUrl = useCallback(
    (message: string) => rawBuildWhatsAppUrl(message, settings.whatsappDigits),
    [settings.whatsappDigits]
  );

  const buildQuickWhatsAppUrl = useCallback(
    (greeting: string) => rawBuildQuickWhatsAppUrl(greeting, settings.whatsappDigits),
    [settings.whatsappDigits]
  );

  const value: SiteContentContextValue = {
    settings,
    hotelConfig,
    images,
    galleryItems,
    allGalleryAssets,
    heroSlideshow,
    homeSections,
    homeCopy,
    aboutCopy,
    banquetCopy,
    accommodationContent,
    diningContent,
    galleryConfig,
    locationContent,
    contactContent,
    faqConfig,
    trustConfig,
    pageCopy,
    quickHighlights,
    roomFacilities,
    stayPurposes,
    diningVenues,
    banquetEventTypes,
    banquetFeatures,
    facilityGroups,
    nearbyLandmarks,
    externalTrustProfiles,
    faqItems,
    routeSeo,
    events,
    publishedEvents,
    draftBlocks,
    draftSectionKeys,
    publishedBlocks,
    cmsMeta,
    settingsMeta,
    revisions,
    isPreviewMode: effectivePreview,
    canPreviewDrafts,
    setPreviewMode,
    cloudConnected,
    isOnline,
    lastSyncAt,
    syncError,
    firebaseUser,
    staffRole,
    buildWhatsAppUrl,
    buildQuickWhatsAppUrl,
    saveSiteSettings,
    saveCmsSection,
    saveDraftSection,
    discardDraftSection,
    publishSection,
    publishAllDrafts,
    rollbackToRevision,
    loadRevisionIntoDraft,
    saveGalleryAsset,
    reorderGalleryAssets,
    removeGalleryAsset,
    saveEvent,
    deleteEvent,
  };

  return (
    <SiteContentContext.Provider value={value}>
      {children}
    </SiteContentContext.Provider>
  );
}

export function useSiteContent(): SiteContentContextValue {
  const ctx = useContext(SiteContentContext);
  if (!ctx) {
    throw new Error('useSiteContent must be used inside SiteContentProvider');
  }
  return ctx;
}
