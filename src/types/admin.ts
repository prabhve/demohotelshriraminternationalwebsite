import type {
  FaqItem,
  GalleryCategory,
  HotelImageAsset,
  LandmarkItem,
  PageSeoConfig,
  StayPurpose,
} from '../types/hotel';

export const ADMIN_AUTHORIZED_EMAIL = 'prabhve5@gmail.com';

export type StaffRole = 'owner' | 'manager' | 'reception' | 'housekeeping' | 'editor';

export interface StaffAccountRecord {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface EditableSiteSettings {
  name: string;
  alternateName: string;
  shortName: string;
  subtitle: string;
  tagline: string;
  category: string;
  brandLogo: string;
  announcementBanner: string;
  announcementEnabled: boolean;
  addressLine1: string;
  addressCorridor: string;
  addressLocality: string;
  addressDistrict: string;
  addressState: string;
  addressPostalCode: string;
  addressFull: string;
  mobileDisplay: string;
  whatsappDigits: string;
  landlineDisplay: string;
  email: string;
  totalRooms: number;
  floors: number;
  roomCategory: string;
  standardOccupancy: string;
  extraBedPolicy: string;
  checkInTime: string;
  checkOutTime: string;
  earlyLatePolicy: string;
  receptionDesk: string;
  parkingAndSecurity: string;
  tariffNotice: string;
  defaultRoomTariff: number;
  googleMapsRating: string;
  googleMapsReviewsLabel: string;
  justdialRating: string;
  trustSectionVisible?: boolean;
  updatedBy?: string;
}

export interface HeroSlideConfig {
  id: string;
  mediaType: 'image' | 'video';
  src: string;
  alt: string;
  label: string;
  caption: string;
  ctaLabel?: string;
  ctaPath?: string;
  objectPosition: string;
  visible: boolean;
  sortOrder: number;
  width: number;
  height: number;
}

export interface HeroSlideshowConfig {
  autoPlay: boolean;
  durationMs: number;
  transition: 'crossfade' | 'zoom' | 'slide';
  slides: HeroSlideConfig[];
}

export type HomeSectionKey =
  | 'highlights'
  | 'bookingBar'
  | 'intro'
  | 'roomExplorer'
  | 'dining'
  | 'banquet'
  | 'events'
  | 'location'
  | 'trust';

export interface HomeSectionConfig {
  id: HomeSectionKey;
  label: string;
  visible: boolean;
  order: number;
}

export interface HomeCopyContent {
  heroKicker: string;
  heroHeadline: string;
  heroSecondaryPhrase: string;
  heroDescription: string;
  heroPrimaryCtaLabel?: string;
  heroPrimaryCtaPath?: string;
  heroSecondaryCtaLabel?: string;
  introKicker: string;
  introHeadline: string;
  introPara1: string;
  introPara2: string;
  banquetKicker: string;
  banquetHeadline: string;
  banquetDescription: string;
  locationKicker: string;
  locationHeadline: string;
}

export interface AboutCopyContent {
  headerKicker: string;
  headerTitle: string;
  headerDescription: string;
  overviewKicker: string;
  overviewHeadline: string;
  overviewPara1: string;
  overviewPara2: string;
  highlight1Title: string;
  highlight1Desc: string;
  highlight2Title: string;
  highlight2Desc: string;
  connectivityKicker: string;
  connectivityHeadline: string;
  connectivityPara1: string;
}

export interface BanquetCopyContent {
  headerKicker: string;
  headerTitle: string;
  headerDescription: string;
  sectionKicker: string;
  sectionHeadline: string;
  sectionDescription: string;
  occasions: string[];
}

export interface PageCopyEntry {
  headerKicker: string;
  headerTitle: string;
  headerDescription: string;
  sectionKicker?: string;
  sectionHeadline?: string;
  sectionDescription?: string;
  ctaLabel?: string;
  ctaPath?: string;
}

export type PageCopyMap = Record<
  'accommodation' | 'dining' | 'facilities' | 'gallery' | 'location' | 'contact' | 'faq',
  PageCopyEntry
>;

export interface QuickHighlightItem {
  label: string;
  detail: string;
}

export interface RoomFacilityItem {
  name: string;
  note: string;
}

export interface StayPurposeItem {
  purpose: StayPurpose;
  enquiryType: 'Room Reservation' | 'Business / Corporate Stay' | 'Family Stay' | 'Group Stay';
  summary: string;
}

export interface DiningVenueItem {
  id: string;
  index: string;
  name: string;
  subtitle: string;
  description: string;
  highlights: string[];
  imageSlotKey?: string | null;
  customMediaSrc?: string;
  placeholderNote?: string;
  visible?: boolean;
}

export interface BanquetFeatureItem {
  title: string;
  description: string;
}

export interface FacilityGroupItem {
  index: string;
  title: string;
  summary: string;
  items: { name: string; detail: string }[];
  visible?: boolean;
}

export interface ExternalTrustProfileItem {
  platform: string;
  badgeLabel: string;
  url: string;
  description: string;
  actionLabel: string;
  visible?: boolean;
}

export type ImageSlotKey =
  | 'facadeBanner'
  | 'exteriorVertical'
  | 'gateEntrance'
  | 'guestRoom'
  | 'platinumCafe'
  | 'hillsBarLounge'
  | 'banquetHall'
  | 'galleryOnly';

export type MediaLibraryCategory =
  | 'Hotel Exterior'
  | 'Entrance'
  | 'Guest Rooms'
  | 'Dining'
  | 'Platinum Cafe'
  | 'Hills Bar & Lounge'
  | 'Banquet Hall'
  | 'Facilities'
  | 'Events'
  | 'Gallery'
  | 'Homepage Hero'
  | 'Website Banners'
  | 'Videos'
  | 'Other';

export interface GalleryAssetRecord extends HotelImageAsset {
  slotKey: ImageSlotKey;
  mediaId?: string;
  storagePath?: string;
  libraryCategory?: MediaLibraryCategory;
  assignedPage?: string;
  assignedSection?: string;
  description?: string;
  byteSize?: number;
  durationSec?: number;
  featured?: boolean;
  sortOrder: number;
  visible: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CmsSectionMeta {
  sectionKey: string;
  version: number;
  hasDraftChanges: boolean;
  publishedAt?: string;
  publishedBy?: string;
  draftUpdatedAt?: string;
  draftUpdatedBy?: string;
}

export interface CmsRevisionRecord {
  id: string;
  sectionKey: string;
  version: number;
  payload: Record<string, unknown>;
  publishedBy: string;
  publishedAt: string;
  note?: string;
}

export type EventPlacement =
  | 'homepage'
  | 'banquet'
  | 'events_listing'
  | 'gallery'
  | 'announcement';

export type EventStatus = 'draft' | 'scheduled' | 'published' | 'archived';

export interface EventRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  eventDate: string;
  eventTime: string;
  location: string;
  category: string;
  bannerImage: string;
  galleryImages: string[];
  videoUrl?: string;
  ctaLabel: string;
  ctaPath: string;
  expectedGuestCount?: string;
  requirements?: string;
  status: EventStatus;
  placements: EventPlacement[];
  publishStartAt?: string;
  publishEndAt?: string;
  seoTitle?: string;
  seoDescription?: string;
  updatedBy?: string;
  updatedAt?: string;
  createdAt?: string;
}

export type PmsRoomStatus =
  | 'Available'
  | 'Occupied'
  | 'Reserved'
  | 'Housekeeping'
  | 'Maintenance';

export type PmsHousekeepingStatus = 'Clean' | 'Inspecting' | 'Needs Cleaning';

export interface PmsRoomRecord {
  id: string;
  roomNumber: string;
  floor: number;
  category: string;
  status: PmsRoomStatus;
  housekeeping: PmsHousekeepingStatus;
  tariff: number;
  currentGuestName: string;
  currentBookingId: string;
  holdUntilDate?: string;
  holdUntilTime?: string;
  notes: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface PmsPaymentEntry {
  id: string;
  amount: number;
  method: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Advance';
  note?: string;
  recordedBy: string;
  recordedAt: string;
}

export interface PmsExtraCharge {
  id: string;
  label: string;
  amount: number;
  addedBy: string;
  addedAt: string;
}

export type PmsBookingStatus =
  | 'Pending'
  | 'Reserved'
  | 'Confirmed'
  | 'Checked In'
  | 'Checked Out'
  | 'Cancelled';

export interface PmsBookingRecord {
  id: string;
  reference: string;
  bookingKind: 'Room Stay' | 'Banquet Event' | 'Corporate Group';
  bookingSource?: 'Website Enquiry' | 'Walk-In' | 'Phone / WhatsApp' | 'Corporate';
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  roomNumbers: string[];
  checkInDate: string;
  checkOutDate: string;
  guestsCount: number;
  adults?: number;
  children?: number;
  nights: number;
  nightlyRate: number;
  baseAmount: number;
  extraChargesAmount: number;
  discountAmount: number;
  totalAmount: number;
  advanceAmount: number;
  paidAmount: number;
  balanceAmount: number;
  paymentStatus: 'Unpaid' | 'Partial' | 'Paid';
  payments?: PmsPaymentEntry[];
  extraCharges?: PmsExtraCharge[];
  status: PmsBookingStatus;
  holdUntilDate?: string;
  holdUntilTime?: string;
  sourceEnquiryId?: string;
  sourceEnquiryRef?: string;
  checkedInAt?: string;
  checkedInBy?: string;
  checkedOutAt?: string;
  checkedOutBy?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  notes: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type EnquiryStatus =
  | 'enquiry_received'
  | 'whatsapp_handoff_initiated'
  | 'staff_contacted'
  | 'follow_up_required'
  | 'converted'
  | 'closed'
  | 'archived'
  | 'new'
  | 'contacted';

export type WhatsappHandoffStatus = 'not_initiated' | 'initiated';

export interface EnquiryRecord {
  id: string;
  reference: string;
  clientSubmissionId?: string;
  handoffNonce?: string;
  enquiryType: string;
  fullName: string;
  mobileNumber: string;
  email: string;
  summary: string;
  sourcePage: string;
  status: EnquiryStatus;
  whatsappHandoffStatus: WhatsappHandoffStatus;
  whatsappHandoffAt?: string;
  checkInDate?: string;
  checkOutDate?: string;
  numberOfRooms?: number;
  adults?: number;
  children?: number;
  stayPurpose?: string;
  earlyCheckIn?: boolean;
  lateCheckOut?: boolean;
  extraBed?: boolean;
  eventType?: string;
  eventDate?: string;
  expectedGuestCount?: string;
  diningVenue?: string;
  cuisinePreference?: string;
  specialRequests?: string;
  assignedStaff?: string;
  followUpDate?: string;
  linkedBookingId?: string;
  linkedBookingRef?: string;
  staffNotes: string;
  updatedAt?: string;
  createdAt: string;
}

export interface MonitoringEventRecord {
  id: string;
  eventType: 'page_view' | 'enquiry_submit' | 'whatsapp_click' | 'call_click' | 'gallery_open';
  path: string;
  label: string;
  viewportClass: 'mobile' | 'tablet' | 'desktop';
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  actorUid?: string;
  actorRole: StaffRole | 'system';
  action: string;
  entityType:
    | 'booking'
    | 'room'
    | 'enquiry'
    | 'cms'
    | 'media'
    | 'event'
    | 'staff'
    | 'settings';
  entityId: string;
  reference?: string;
  oldSummary?: string;
  newSummary?: string;
  source: string;
  createdAt: string;
}

export type EditableSeoMap = Record<string, PageSeoConfig>;
export type { FaqItem, GalleryCategory, LandmarkItem };
