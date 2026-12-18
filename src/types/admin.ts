import type {
  FaqItem,
  GalleryCategory,
  HotelImageAsset,
  LandmarkItem,
  PageSeoConfig,
  StayPurpose,
} from '../types/hotel';

export const ADMIN_AUTHORIZED_EMAIL = 'prabhve5@gmail.com';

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
  updatedBy?: string;
}

export interface HomeCopyContent {
  heroKicker: string;
  heroHeadline: string;
  heroSecondaryPhrase: string;
  heroDescription: string;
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
  placeholderNote?: string;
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
}

export interface ExternalTrustProfileItem {
  platform: string;
  badgeLabel: string;
  url: string;
  description: string;
  actionLabel: string;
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

export interface GalleryAssetRecord extends HotelImageAsset {
  slotKey: ImageSlotKey;
  mediaId?: string;
  sortOrder: number;
  visible: boolean;
  updatedBy?: string;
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
  notes: string;
  updatedBy?: string;
}

export interface PmsBookingRecord {
  id: string;
  reference: string;
  bookingKind: 'Room Stay' | 'Banquet Event' | 'Corporate Group';
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  roomNumbers: string[];
  checkInDate: string;
  checkOutDate: string;
  guestsCount: number;
  status: 'Confirmed' | 'Checked In' | 'Checked Out' | 'Cancelled' | 'Pending';
  totalAmount: number;
  paidAmount: number;
  paymentStatus: 'Unpaid' | 'Partial' | 'Paid';
  notes: string;
  createdBy?: string;
  createdAt?: string;
}

export interface EnquiryRecord {
  id: string;
  reference: string;
  enquiryType: string;
  fullName: string;
  mobileNumber: string;
  email: string;
  summary: string;
  sourcePage: string;
  status: 'new' | 'contacted' | 'converted' | 'archived';
  staffNotes: string;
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

export type EditableSeoMap = Record<string, PageSeoConfig>;
export type { FaqItem, GalleryCategory, LandmarkItem };
