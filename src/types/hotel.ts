export type EnquiryCategory =
  | 'Room Reservation'
  | 'Business / Corporate Stay'
  | 'Family Stay'
  | 'Group Stay'
  | 'Dining Enquiry'
  | 'Banquet & Events'
  | 'General Contact';

export type StayPurpose =
  | 'Individual Stay'
  | 'Business / Corporate Visit'
  | 'Family Stay'
  | 'Group Stay';

export type DiningVenuePreference =
  | 'In-House Multicuisine Restaurant'
  | 'Platinum Cafe'
  | 'Hills Bar & Lounge'
  | 'In-Room Dining / Group Meal';

export type GalleryCategory =
  | 'All'
  | 'Exterior'
  | 'Guest Room'
  | 'Platinum Cafe'
  | 'Hills Bar & Lounge'
  | 'Banquet'
  | 'Property Facilities';

export interface HotelImageAsset {
  id: string;
  src: string;
  alt: string;
  title: string;
  caption: string;
  category: Exclude<GalleryCategory, 'All'>;
  width: number;
  height: number;
  orientation: 'landscape' | 'portrait' | 'square';
  mediaType?: 'image' | 'video';
}

export interface RoomEnquiryPayload {
  enquiryType: Extract<
    EnquiryCategory,
    'Room Reservation' | 'Business / Corporate Stay' | 'Family Stay' | 'Group Stay'
  >;
  fullName: string;
  mobileNumber: string;
  email?: string;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  numberOfRooms: number;
  roomPreference: string;
  stayPurpose: StayPurpose;
  earlyCheckIn?: boolean;
  lateCheckOut?: boolean;
  extraBed?: boolean;
  accessibilityRequirements?: string;
  additionalNotes?: string;
  specialRequests?: string;
  clientSubmissionId?: string;
  website?: string; // Honeypot field for spam protection
}

export interface DiningEnquiryPayload {
  enquiryType: 'Dining Enquiry';
  fullName: string;
  mobileNumber: string;
  email?: string;
  diningVenue: DiningVenuePreference;
  preferredDate?: string;
  guestCount?: string;
  cuisinePreference?: string;
  message: string;
  clientSubmissionId?: string;
  website?: string;
}

export interface EventEnquiryPayload {
  enquiryType: 'Banquet & Events';
  fullName: string;
  mobileNumber: string;
  email?: string;
  eventType: string;
  eventDate: string;
  expectedGuestCount: string;
  specialRequirements?: string;
  clientSubmissionId?: string;
  website?: string;
}

export interface GeneralContactPayload {
  enquiryType: 'General Contact';
  fullName: string;
  mobileNumber: string;
  email?: string;
  subject?: string;
  message: string;
  preferredDate?: string;
  clientSubmissionId?: string;
  website?: string;
}

export type AnyEnquiryPayload =
  | RoomEnquiryPayload
  | DiningEnquiryPayload
  | EventEnquiryPayload
  | GeneralContactPayload;

export interface EnquiryApiResponse {
  ok: boolean;
  reference: string;
  receivedAt: string;
  deduplicated?: boolean;
  cloudPersisted?: boolean;
  handoffNonce?: string;
  emailAcknowledgement: {
    requested: boolean;
    sent: boolean;
    status: 'sent' | 'not_requested' | 'provider_unconfigured' | 'failed';
    message: string;
  };
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface LandmarkItem {
  id: string;
  name: string;
  approximateDistance: string;
  category: string;
  description: string;
}

export interface FaqItem {
  id: string;
  category:
    | 'Accommodation'
    | 'Dining & Lounge'
    | 'Banquet & Events'
    | 'Location & Arrival'
    | 'Booking & Policies';
  question: string;
  answer: string;
  visible?: boolean;
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface PageSeoConfig {
  path: string;
  title: string;
  description: string;
  canonicalUrl?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage: string;
  ogImageAlt: string;
  breadcrumbs: BreadcrumbItem[];
  schemaType?: 'Hotel' | 'AboutPage' | 'ContactPage' | 'FAQPage' | 'CollectionPage' | 'WebPage';
  noIndex?: boolean;
}
