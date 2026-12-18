import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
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
import {
  buildQuickWhatsAppUrl as rawBuildQuickWhatsAppUrl,
  buildWhatsAppUrl as rawBuildWhatsAppUrl,
  setLiveWhatsAppDigits,
} from '../utils/whatsapp';
import type {
  AboutCopyContent,
  BanquetCopyContent,
  BanquetFeatureItem,
  DiningVenueItem,
  EditableSeoMap,
  EditableSiteSettings,
  ExternalTrustProfileItem,
  FacilityGroupItem,
  FaqItem,
  GalleryAssetRecord,
  HomeCopyContent,
  ImageSlotKey,
  LandmarkItem,
  QuickHighlightItem,
  RoomFacilityItem,
  StayPurposeItem,
} from '../types/admin';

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
};

export const DEFAULT_HOME_COPY: HomeCopyContent = {
  heroKicker: `${HOTEL_CONFIG.name} · Auri More, Anpara`,
  heroHeadline: 'An Elegant Stay in the Heart of Anpara.',
  heroSecondaryPhrase: 'Comfort • Hospitality • Convenience',
  heroDescription:
    'Discover a welcoming stay at Auri More, NH-75 in Anpara, bringing together 40 AC guest rooms, multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and indoor banquet spaces.',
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
}));

const LOCAL_OVERRIDE_STORAGE_KEY = 'sri_cms_local_overrides_v1';

interface LocalOverrides {
  settings?: EditableSiteSettings;
  homeCopy?: HomeCopyContent;
  aboutCopy?: AboutCopyContent;
  banquetCopy?: BanquetCopyContent;
  quickHighlights?: QuickHighlightItem[];
  roomFacilities?: RoomFacilityItem[];
  stayPurposes?: StayPurposeItem[];
  diningVenues?: DiningVenueItem[];
  banquetEventTypes?: string[];
  banquetFeatures?: BanquetFeatureItem[];
  facilityGroups?: FacilityGroupItem[];
  nearbyLandmarks?: LandmarkItem[];
  externalTrustProfiles?: ExternalTrustProfileItem[];
  faqItems?: FaqItem[];
  routeSeo?: EditableSeoMap;
  galleryAssets?: GalleryAssetRecord[];
}

function readLocalOverrides(): LocalOverrides {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_OVERRIDE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalOverrides) : {};
  } catch {
    return {};
  }
}

function writeLocalOverrides(next: LocalOverrides): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_OVERRIDE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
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
  homeCopy: HomeCopyContent;
  aboutCopy: AboutCopyContent;
  banquetCopy: BanquetCopyContent;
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
  cloudConnected: boolean;
  buildWhatsAppUrl: (message: string) => string;
  buildQuickWhatsAppUrl: (greeting: string) => string;
  saveSiteSettings: (next: EditableSiteSettings) => Promise<{ syncedToCloud: boolean }>;
  saveCmsSection: <T>(sectionKey: string, payload: T) => Promise<{ syncedToCloud: boolean }>;
  saveGalleryAsset: (asset: GalleryAssetRecord) => Promise<{ syncedToCloud: boolean }>;
  removeGalleryAsset: (assetId: string) => Promise<{ syncedToCloud: boolean }>;
  resetLocalOverrides: () => void;
}

const SiteContentContext = createContext<SiteContentContextValue | null>(null);

export function SiteContentProvider({ children }: { children: ReactNode }) {
  const [localOverrides, setLocalOverrides] = useState<LocalOverrides>(() => readLocalOverrides());
  const [cloudSettings, setCloudSettings] = useState<EditableSiteSettings | null>(null);
  const [cloudBlocks, setCloudBlocks] = useState<Record<string, unknown>>({});
  const [cloudGallery, setCloudGallery] = useState<GalleryAssetRecord[] | null>(null);
  const [cloudConnected, setCloudConnected] = useState(false);

  // Sync live Firestore public CMS state
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'site_settings', 'hotelProfile'),
      (snap) => {
        setCloudConnected(true);
        if (snap.exists()) {
          setCloudSettings(snap.data() as EditableSiteSettings);
        }
      },
      () => {
        setCloudConnected(false);
      }
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'cms_blocks'), limit(35)),
      (snap) => {
        setCloudConnected(true);
        const map: Record<string, unknown> = {};
        snap.forEach((docSnap) => {
          const data = docSnap.data() as { sectionKey?: string; payload?: unknown };
          if (data.sectionKey && data.payload !== undefined) {
            map[data.sectionKey] = data.payload;
          }
        });
        setCloudBlocks(map);
      },
      () => {
        // Keep seamless static/local defaults on error
      }
    );

    const unsubGallery = onSnapshot(
      query(collection(db, 'gallery_assets'), limit(60)),
      (snap) => {
        setCloudConnected(true);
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
        // Keep defaults cleanly
      }
    );

    return () => {
      unsubSettings();
      unsubBlocks();
      unsubGallery();
    };
  }, []);

  const settings: EditableSiteSettings = useMemo(
    () => ({
      ...DEFAULT_SITE_SETTINGS,
      ...(localOverrides.settings || {}),
      ...(cloudSettings || {}),
    }),
    [cloudSettings, localOverrides.settings]
  );

  // Keep global WhatsApp helper synced with Admin settings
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
    if (localOverrides.galleryAssets && localOverrides.galleryAssets.length > 0) {
      return [...localOverrides.galleryAssets].sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return DEFAULT_GALLERY_ASSETS;
  }, [cloudGallery, localOverrides.galleryAssets]);

  const galleryItems = useMemo(
    () => allGalleryAssets.filter((item) => item.visible !== false),
    [allGalleryAssets]
  );

  const images = useMemo(() => {
    const bySlot = (slotKey: Exclude<ImageSlotKey, 'galleryOnly'>, fallback: typeof HOTEL_IMAGES.facadeBanner) => {
      const matched = allGalleryAssets.find((item) => item.slotKey === slotKey && item.visible !== false)
        || allGalleryAssets.find((item) => item.slotKey === slotKey);
      return (
        matched || {
          ...fallback,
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

  const homeCopy: HomeCopyContent = useMemo(
    () => ({
      ...DEFAULT_HOME_COPY,
      ...(localOverrides.homeCopy || {}),
      ...((cloudBlocks.homeCopy as Partial<HomeCopyContent> | undefined) || {}),
    }),
    [cloudBlocks.homeCopy, localOverrides.homeCopy]
  );

  const aboutCopy: AboutCopyContent = useMemo(
    () => ({
      ...DEFAULT_ABOUT_COPY,
      ...(localOverrides.aboutCopy || {}),
      ...((cloudBlocks.aboutCopy as Partial<AboutCopyContent> | undefined) || {}),
    }),
    [cloudBlocks.aboutCopy, localOverrides.aboutCopy]
  );

  const banquetCopy: BanquetCopyContent = useMemo(
    () => ({
      ...DEFAULT_BANQUET_COPY,
      ...(localOverrides.banquetCopy || {}),
      ...((cloudBlocks.banquetCopy as Partial<BanquetCopyContent> | undefined) || {}),
    }),
    [cloudBlocks.banquetCopy, localOverrides.banquetCopy]
  );

  const quickHighlights = useMemo(
    () =>
      ((cloudBlocks.quickHighlights as { items?: QuickHighlightItem[] } | undefined)?.items ||
        localOverrides.quickHighlights ||
        QUICK_INFO_HIGHLIGHTS),
    [cloudBlocks.quickHighlights, localOverrides.quickHighlights]
  );

  const roomFacilities = useMemo(
    () =>
      ((cloudBlocks.roomFacilities as { items?: RoomFacilityItem[] } | undefined)?.items ||
        localOverrides.roomFacilities ||
        ROOM_FACILITIES),
    [cloudBlocks.roomFacilities, localOverrides.roomFacilities]
  );

  const stayPurposes = useMemo(
    () =>
      ((cloudBlocks.stayPurposes as { items?: StayPurposeItem[] } | undefined)?.items ||
        localOverrides.stayPurposes ||
        STAY_PURPOSES),
    [cloudBlocks.stayPurposes, localOverrides.stayPurposes]
  );

  const diningVenues = useMemo(
    () =>
      ((cloudBlocks.diningVenues as { items?: DiningVenueItem[] } | undefined)?.items ||
        localOverrides.diningVenues ||
        DEFAULT_DINING_VENUES),
    [cloudBlocks.diningVenues, localOverrides.diningVenues]
  );

  const banquetEventTypes = useMemo(
    () =>
      ((cloudBlocks.banquetEventTypes as { items?: string[] } | undefined)?.items ||
        localOverrides.banquetEventTypes ||
        BANQUET_EVENT_TYPES),
    [cloudBlocks.banquetEventTypes, localOverrides.banquetEventTypes]
  );

  const banquetFeatures = useMemo(
    () =>
      ((cloudBlocks.banquetFeatures as { items?: BanquetFeatureItem[] } | undefined)?.items ||
        localOverrides.banquetFeatures ||
        BANQUET_FEATURES),
    [cloudBlocks.banquetFeatures, localOverrides.banquetFeatures]
  );

  const facilityGroups = useMemo(
    () =>
      ((cloudBlocks.facilityGroups as { items?: FacilityGroupItem[] } | undefined)?.items ||
        localOverrides.facilityGroups ||
        FACILITY_GROUPS),
    [cloudBlocks.facilityGroups, localOverrides.facilityGroups]
  );

  const nearbyLandmarks = useMemo(
    () =>
      ((cloudBlocks.nearbyLandmarks as { items?: LandmarkItem[] } | undefined)?.items ||
        localOverrides.nearbyLandmarks ||
        NEARBY_LANDMARKS),
    [cloudBlocks.nearbyLandmarks, localOverrides.nearbyLandmarks]
  );

  const externalTrustProfiles = useMemo(
    () =>
      ((cloudBlocks.externalTrustProfiles as { items?: ExternalTrustProfileItem[] } | undefined)?.items ||
        localOverrides.externalTrustProfiles ||
        EXTERNAL_TRUST_PROFILES),
    [cloudBlocks.externalTrustProfiles, localOverrides.externalTrustProfiles]
  );

  const faqItems = useMemo(
    () =>
      ((cloudBlocks.faqItems as { items?: FaqItem[] } | undefined)?.items ||
        localOverrides.faqItems ||
        FAQ_ITEMS),
    [cloudBlocks.faqItems, localOverrides.faqItems]
  );

  const routeSeo: EditableSeoMap = useMemo(
    () => ({
      ...ROUTE_SEO,
      ...(localOverrides.routeSeo || {}),
      ...((cloudBlocks.routeSeo as EditableSeoMap | undefined) || {}),
    }),
    [cloudBlocks.routeSeo, localOverrides.routeSeo]
  );

  const saveSiteSettings = useCallback(
    async (next: EditableSiteSettings): Promise<{ syncedToCloud: boolean }> => {
      const updatedOverrides = { ...localOverrides, settings: next };
      setLocalOverrides(updatedOverrides);
      writeLocalOverrides(updatedOverrides);

      if (auth.currentUser) {
        const cleanPayload: EditableSiteSettings = {
          ...next,
          updatedBy: auth.currentUser.uid,
        };
        try {
          await setDoc(doc(db, 'site_settings', 'hotelProfile'), {
            ...cleanPayload,
            updatedAt: serverTimestamp(),
          });
          return { syncedToCloud: true };
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'site_settings/hotelProfile');
        }
      }
      return { syncedToCloud: false };
    },
    [localOverrides]
  );

  const saveCmsSection = useCallback(
    async <T,>(sectionKey: string, payload: T): Promise<{ syncedToCloud: boolean }> => {
      const mapPayload = Array.isArray(payload) ? { items: payload } : payload;
      const overrideValue = Array.isArray(payload) ? payload : payload;
      const nextOverrides: LocalOverrides = {
        ...localOverrides,
        [sectionKey]: overrideValue,
      };
      setLocalOverrides(nextOverrides);
      writeLocalOverrides(nextOverrides);

      if (auth.currentUser) {
        try {
          await setDoc(doc(db, 'cms_blocks', sectionKey), {
            sectionKey,
            payload: mapPayload,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp(),
          });
          return { syncedToCloud: true };
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `cms_blocks/${sectionKey}`);
        }
      }
      return { syncedToCloud: false };
    },
    [localOverrides]
  );

  const saveGalleryAsset = useCallback(
    async (asset: GalleryAssetRecord): Promise<{ syncedToCloud: boolean }> => {
      const baseList = allGalleryAssets;
      const existsIdx = baseList.findIndex((i) => i.id === asset.id);
      const nextList =
        existsIdx >= 0
          ? baseList.map((i) => (i.id === asset.id ? asset : i))
          : [...baseList, asset];

      // Ensure unique slot assignment when assigning a primary section slot
      const normalizedList =
        asset.slotKey !== 'galleryOnly'
          ? nextList.map((item) =>
              item.id !== asset.id && item.slotKey === asset.slotKey
                ? { ...item, slotKey: 'galleryOnly' as const }
                : item
            )
          : nextList;

      const nextOverrides = { ...localOverrides, galleryAssets: normalizedList };
      setLocalOverrides(nextOverrides);
      writeLocalOverrides(nextOverrides);

      if (auth.currentUser) {
        try {
          await setDoc(doc(db, 'gallery_assets', asset.id), {
            id: asset.id,
            src: asset.src,
            ...(asset.mediaId ? { mediaId: asset.mediaId } : {}),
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
          });
          return { syncedToCloud: true };
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `gallery_assets/${asset.id}`);
        }
      }
      return { syncedToCloud: false };
    },
    [allGalleryAssets, localOverrides]
  );

  const removeGalleryAsset = useCallback(
    async (assetId: string): Promise<{ syncedToCloud: boolean }> => {
      const nextList = allGalleryAssets.filter((i) => i.id !== assetId);
      const nextOverrides = { ...localOverrides, galleryAssets: nextList };
      setLocalOverrides(nextOverrides);
      writeLocalOverrides(nextOverrides);

      if (auth.currentUser) {
        try {
          await deleteDoc(doc(db, 'gallery_assets', assetId));
          return { syncedToCloud: true };
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `gallery_assets/${assetId}`);
        }
      }
      return { syncedToCloud: false };
    },
    [allGalleryAssets, localOverrides]
  );

  const resetLocalOverrides = useCallback(() => {
    setLocalOverrides({});
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LOCAL_OVERRIDE_STORAGE_KEY);
    }
  }, []);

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
    homeCopy,
    aboutCopy,
    banquetCopy,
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
    cloudConnected,
    buildWhatsAppUrl,
    buildQuickWhatsAppUrl,
    saveSiteSettings,
    saveCmsSection,
    saveGalleryAsset,
    removeGalleryAsset,
    resetLocalOverrides,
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
