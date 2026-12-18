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
  buildQuickWhatsAppUrl as rawBuildQuickWhatsAppUrl,
  buildWhatsAppUrl as rawBuildWhatsAppUrl,
  setLiveWhatsAppDigits,
} from '../utils/whatsapp';
import type {
  AboutCopyContent,
  BanquetCopyContent,
  BanquetFeatureItem,
  CmsRevisionRecord,
  DiningVenueItem,
  EditableSeoMap,
  EditableSiteSettings,
  EventRecord,
  ExternalTrustProfileItem,
  FacilityGroupItem,
  FaqItem,
  GalleryAssetRecord,
  HeroSlideshowConfig,
  HomeCopyContent,
  HomeSectionConfig,
  ImageSlotKey,
  LandmarkItem,
  PageCopyMap,
  QuickHighlightItem,
  RoomFacilityItem,
  StaffRole,
  StayPurposeItem,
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
  banquetKicker: 'Gatherings & Conferences',
  banquetHeadline: 'Indoor Air-Conditioned Banquet & Conference Hall',
  banquetDescription:
    'Host family celebrations, receptions, community gatherings, and business meetings inside our air-conditioned hall featuring a raised stage, in-house catering coordination, generator power backup, and 40 guest rooms on-site for visiting attendees.',
  locationKicker: 'Auri More · NH-75 Connectivity',
  locationHeadline: 'Easy to Reach in Anpara, Sonbhadra',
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
  highlight1Title: 'Three-Storey Convenience',
  highlight1Desc:
    '40 furnished AC double rooms spread across three floors with elevator access, bedside intercom support, and seasonal heating for winter stays.',
  highlight2Title: 'Integrated Dining & Events',
  highlight2Desc:
    'In-house multicuisine kitchen, ground-floor Platinum Cafe frontage, Hills Bar & Lounge, and an indoor air-conditioned banquet and conference hall with a raised stage.',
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
  { id: 'banquet', label: 'Banquet & Events Preview', visible: true, order: 5 },
  { id: 'events', label: 'Upcoming Events & Gatherings', visible: true, order: 6 },
  { id: 'location', label: 'Location & Directions', visible: true, order: 7 },
  { id: 'trust', label: 'Verified External Profiles', visible: true, order: 8 },
];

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
  revisions: CmsRevisionRecord[];
  isPreviewMode: boolean;
  canPreviewDrafts: boolean;
  setPreviewMode: (enabled: boolean) => void;
  cloudConnected: boolean;
  isOnline: boolean;
  lastSyncAt: string | null;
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
  const [publishedBlocks, setPublishedBlocks] = useState<Record<string, unknown>>({});
  const [blockVersions, setBlockVersions] = useState<Record<string, number>>({});
  const [draftBlocks, setDraftBlocks] = useState<Record<string, unknown>>({});
  const [revisions, setRevisions] = useState<CmsRevisionRecord[]>([]);
  const [cloudGallery, setCloudGallery] = useState<GalleryAssetRecord[] | null>(null);
  const [publishedEvents, setPublishedEvents] = useState<EventRecord[]>([]);
  const [staffEvents, setStaffEvents] = useState<EventRecord[]>([]);

  const [cloudConnected, setCloudConnected] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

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
          if (data.active && data.role) {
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
    const markSync = () => {
      setCloudConnected(true);
      setLastSyncAt(new Date().toISOString());
    };

    const unsubSettings = onSnapshot(
      doc(db, 'site_settings', 'hotelProfile'),
      (snap) => {
        markSync();
        if (snap.exists()) {
          setCloudSettings(snap.data() as EditableSiteSettings);
        }
      },
      () => {
        setCloudConnected(false);
      }
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'cms_blocks'), limit(50)),
      (snap) => {
        markSync();
        const map: Record<string, unknown> = {};
        const vers: Record<string, number> = {};
        snap.forEach((docSnap) => {
          const data = docSnap.data() as {
            sectionKey?: string;
            payload?: unknown;
            version?: number;
          };
          if (data.sectionKey && data.payload !== undefined) {
            map[data.sectionKey] = data.payload;
            vers[data.sectionKey] = data.version || 1;
          }
        });
        setPublishedBlocks(map);
        setBlockVersions(vers);
      },
      () => {
        // Retain defaults safely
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
      () => {
        // Retain defaults safely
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
        list.sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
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
      setRevisions([]);
      setStaffEvents([]);
      return;
    }

    const unsubDrafts = onSnapshot(
      query(collection(db, 'cms_drafts'), limit(50)),
      (snap) => {
        const map: Record<string, unknown> = {};
        snap.forEach((docSnap) => {
          const data = docSnap.data() as { sectionKey?: string; payload?: unknown };
          if (data.sectionKey && data.payload !== undefined) {
            map[data.sectionKey] = data.payload;
          }
        });
        setDraftBlocks(map);
      },
      () => {}
    );

    const unsubRevs = onSnapshot(
      query(collection(db, 'cms_revisions'), limit(80)),
      (snap) => {
        const list: CmsRevisionRecord[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as Record<string, unknown>;
          const pubTs = raw.publishedAt as { toDate?: () => Date } | string | undefined;
          const publishedAt =
            typeof pubTs === 'string'
              ? pubTs
              : pubTs?.toDate
                ? pubTs.toDate().toISOString()
                : new Date().toISOString();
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
        list.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
        setRevisions(list);
      },
      () => {}
    );

    const unsubAllEvents = onSnapshot(
      query(collection(db, 'events'), limit(80)),
      (snap) => {
        const list: EventRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as EventRecord);
        });
        list.sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
        setStaffEvents(list);
      },
      () => {}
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
        full: settings.addressFull,
      },
      coordinates: HOTEL_CONFIG.coordinates,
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
      externalLinks: HOTEL_CONFIG.externalLinks,
      externalDirectoryMetrics: {
        googleMaps: {
          rating: settings.googleMapsRating,
          scale: '5',
          reviewsLabel: settings.googleMapsReviewsLabel,
        },
        justdial: {
          rating: settings.justdialRating,
          scale: '5',
          reviewsLabel: HOTEL_CONFIG.externalDirectoryMetrics.justdial.reviewsLabel,
        },
      },
    };
  }, [settings]);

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
    () => unwrapBlockPayload<RoomFacilityItem[]>(activeBlocks.roomFacilities, true) || ROOM_FACILITIES,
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
    () => unwrapBlockPayload<FacilityGroupItem[]>(activeBlocks.facilityGroups, true) || FACILITY_GROUPS,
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

  const events = useMemo(() => {
    if (canManageCms && staffEvents.length > 0) return staffEvents;
    return publishedEvents;
  }, [canManageCms, publishedEvents, staffEvents]);

  const stripUndefinedDeep = <V,>(value: V): V => {
    if (Array.isArray(value)) {
      return value.map((item) => stripUndefinedDeep(item)) as unknown as V;
    }
    if (
      value !== null &&
      typeof value === 'object' &&
      Object.getPrototypeOf(value) === Object.prototype
    ) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = stripUndefinedDeep(v);
        }
      }
      return out as V;
    }
    return value;
  };

  const saveSiteSettings = useCallback(
    async (next: EditableSiteSettings): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to save hotel settings.');
      }
      const cleanPayload = stripUndefinedDeep<EditableSiteSettings>({
        ...next,
        updatedBy: auth.currentUser.uid,
      });
      try {
        await setDoc(doc(db, 'site_settings', 'hotelProfile'), {
          ...cleanPayload,
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog({
          action: 'settings_update',
          entityType: 'settings',
          entityId: 'hotelProfile',
          newSummary: `Updated hotel settings (${next.name}, Tariff INR ${next.defaultRoomTariff})`,
          actorRole: staffRole || 'owner',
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
      const mapPayload = stripUndefinedDeep(Array.isArray(payload) ? { items: payload } : payload);
      try {
        await setDoc(doc(db, 'cms_drafts', sectionKey), {
          sectionKey,
          payload: mapPayload,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `cms_drafts/${sectionKey}`);
      }
    },
    []
  );

  const discardDraftSection = useCallback(
    async (sectionKey: string): Promise<void> => {
      if (!auth.currentUser) return;
      try {
        await deleteDoc(doc(db, 'cms_drafts', sectionKey));
        await recordAuditLog({
          action: 'cms_discard_draft',
          entityType: 'cms',
          entityId: sectionKey,
          newSummary: `Discarded unpublished draft for ${sectionKey}`,
          actorRole: staffRole || 'owner',
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `cms_drafts/${sectionKey}`);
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
      const mapPayload = stripUndefinedDeep(
        (Array.isArray(payload) ? { items: payload } : payload) as Record<string, unknown>
      );
      const nextVersion = (blockVersions[sectionKey] || 0) + 1;
      const revId = `${sectionKey}-v${nextVersion}-${Date.now()}`;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'cms_blocks', sectionKey), {
          sectionKey,
          payload: mapPayload,
          version: nextVersion,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'cms_revisions', revId), {
          sectionKey,
          version: nextVersion,
          payload: mapPayload,
          publishedBy: auth.currentUser.email || auth.currentUser.uid,
          publishedAt: serverTimestamp(),
          note: (options?.note || `Published ${sectionKey} v${nextVersion}`).slice(0, 240),
        });
        batch.delete(doc(db, 'cms_drafts', sectionKey));
        await batch.commit();

        await recordAuditLog({
          action: 'cms_publish',
          entityType: 'cms',
          entityId: sectionKey,
          reference: `v${nextVersion}`,
          newSummary: options?.note || `Published CMS section ${sectionKey} (v${nextVersion})`,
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

      const batch = writeBatch(db);
      for (const [sectionKey, draftPayload] of entries) {
        const mapPayload = stripUndefinedDeep(
          (Array.isArray(draftPayload) ? { items: draftPayload } : draftPayload) as Record<
            string,
            unknown
          >
        );
        const nextVersion = (blockVersions[sectionKey] || 0) + 1;
        const revId = `${sectionKey}-v${nextVersion}-${Date.now()}`;
        batch.set(doc(db, 'cms_blocks', sectionKey), {
          sectionKey,
          payload: mapPayload,
          version: nextVersion,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'cms_revisions', revId), {
          sectionKey,
          version: nextVersion,
          payload: mapPayload,
          publishedBy: auth.currentUser.email || auth.currentUser.uid,
          publishedAt: serverTimestamp(),
          note: (note || `Batch publish ${sectionKey} v${nextVersion}`).slice(0, 240),
        });
        batch.delete(doc(db, 'cms_drafts', sectionKey));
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

        const cleanDoc: Record<string, unknown> = {
          id: asset.id,
          mediaType: asset.mediaType || 'image',
          src: asset.src,
          slotKey: asset.slotKey,
          alt: asset.alt,
          title: asset.title,
          caption: asset.caption,
          category: asset.category,
          width: asset.width,
          height: asset.height,
          orientation: asset.orientation,
          sortOrder: asset.sortOrder,
          visible: asset.visible,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        };
        if (asset.mediaId) cleanDoc.mediaId = asset.mediaId;
        if (asset.storagePath) cleanDoc.storagePath = asset.storagePath;
        if (asset.libraryCategory) cleanDoc.libraryCategory = asset.libraryCategory;
        if (asset.assignedPage) cleanDoc.assignedPage = asset.assignedPage;
        if (asset.assignedSection) cleanDoc.assignedSection = asset.assignedSection;
        if (asset.description) cleanDoc.description = asset.description;
        if (typeof asset.byteSize === 'number') cleanDoc.byteSize = asset.byteSize;
        if (typeof asset.durationSec === 'number') cleanDoc.durationSec = asset.durationSec;
        if (typeof asset.featured === 'boolean') cleanDoc.featured = asset.featured;

        batch.set(doc(db, 'gallery_assets', asset.id), cleanDoc);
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
        batch.set(
          doc(db, 'gallery_assets', asset.id),
          {
            ...asset,
            sortOrder: idx,
            updatedBy: auth.currentUser!.uid,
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
      try {
        await deleteDoc(doc(db, 'gallery_assets', assetId));
        await recordAuditLog({
          action: 'media_delete',
          entityType: 'media',
          entityId: assetId,
          newSummary: `Deleted gallery asset ${assetId}`,
          actorRole: staffRole || 'owner',
        });
        return { syncedToCloud: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `gallery_assets/${assetId}`);
      }
    },
    [staffRole]
  );

  const saveEvent = useCallback(
    async (event: EventRecord): Promise<{ syncedToCloud: boolean }> => {
      if (!auth.currentUser) {
        throw new Error('Sign in with Google Admin account to save events.');
      }
      const cleanEvent: Record<string, unknown> = {
        id: event.id,
        slug: event.slug,
        title: event.title,
        description: event.description || '',
        eventDate: event.eventDate || '',
        eventTime: event.eventTime || '',
        location: event.location || '',
        category: event.category || 'Celebration',
        bannerImage: event.bannerImage || '',
        galleryImages: event.galleryImages || [],
        ctaLabel: event.ctaLabel || 'Enquire for This Event',
        ctaPath: event.ctaPath || '/banquet',
        status: event.status,
        placements: event.placements || ['events_listing'],
        updatedBy: auth.currentUser.uid,
        updatedAt: new Date().toISOString(),
        createdAt: event.createdAt || new Date().toISOString(),
      };
      if (event.videoUrl) cleanEvent.videoUrl = event.videoUrl;
      if (event.expectedGuestCount) cleanEvent.expectedGuestCount = event.expectedGuestCount;
      if (event.requirements) cleanEvent.requirements = event.requirements;
      if (event.publishStartAt) cleanEvent.publishStartAt = event.publishStartAt;
      if (event.publishEndAt) cleanEvent.publishEndAt = event.publishEndAt;
      if (event.seoTitle) cleanEvent.seoTitle = event.seoTitle;
      if (event.seoDescription) cleanEvent.seoDescription = event.seoDescription;

      try {
        await setDoc(doc(db, 'events', event.id), cleanEvent);
        await recordAuditLog({
          action: 'event_save',
          entityType: 'event',
          entityId: event.id,
          reference: event.slug,
          newSummary: `${event.title} (${event.status})`,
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
    revisions,
    isPreviewMode: effectivePreview,
    canPreviewDrafts,
    setPreviewMode,
    cloudConnected,
    isOnline,
    lastSyncAt,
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
