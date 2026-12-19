import type { EnquiryRecord } from '../types/admin';

export type EnquiryCategory = 'room' | 'banquet' | 'dining' | 'general' | 'unknown';

export interface EnquiryPmsEligibility {
  eligible: boolean;
  reason: string;
  category: EnquiryCategory;
}

export type CanonicalRoomStayPurpose =
  | 'Individual Stay'
  | 'Business / Corporate Visit'
  | 'Family Stay'
  | 'Group Stay';

const ROOM_ENQUIRY_TYPES = new Set([
  'Room Reservation',
  'Business / Corporate Stay',
  'Family Stay',
  'Group Stay',
]);

const BANQUET_ENQUIRY_TYPES = new Set([
  'Banquet & Events',
  'Wedding Enquiry',
  'Wedding Reception',
  'Marriage Function',
  'Event Booking',
]);

const DINING_ENQUIRY_TYPES = new Set([
  'Dining Enquiry',
  'Food / Restaurant Enquiry',
]);

const GENERAL_ENQUIRY_TYPES = new Set(['General Contact']);

const CATEGORY_LABELS: Record<EnquiryCategory, string> = {
  room: 'Room Enquiry',
  banquet: 'Banquet / Event',
  dining: 'Dining Enquiry',
  general: 'General Contact',
  unknown: 'Needs Classification',
};

const CATEGORY_BADGE_TONES: Record<EnquiryCategory, string> = {
  room: 'bg-[#F2EEE5] text-[#202D29] border-[#A88A5C]/45',
  banquet: 'bg-purple-50 text-purple-900 border-purple-200',
  dining: 'bg-amber-50 text-amber-900 border-amber-200',
  general: 'bg-slate-100 text-slate-700 border-slate-300',
  unknown: 'bg-red-50 text-red-900 border-red-200',
};

/**
 * Classifies an enquiry strictly from its structured `enquiryType` field.
 * Does NOT perform keyword matching on free-text summaries (so a Room Enquiry
 * with stay purpose "Group Stay" is never misclassified as a Banquet Event).
 */
export function classifyEnquiryCategory(
  enquiry: Pick<Partial<EnquiryRecord>, 'enquiryType'> | null | undefined
): EnquiryCategory {
  const rawType = typeof enquiry?.enquiryType === 'string' ? enquiry.enquiryType.trim() : '';
  if (!rawType) return 'unknown';
  if (ROOM_ENQUIRY_TYPES.has(rawType)) return 'room';
  if (BANQUET_ENQUIRY_TYPES.has(rawType)) return 'banquet';
  if (DINING_ENQUIRY_TYPES.has(rawType)) return 'dining';
  if (GENERAL_ENQUIRY_TYPES.has(rawType)) return 'general';
  return 'unknown';
}

export function getEnquiryCategoryMeta(category: EnquiryCategory): {
  label: string;
  tone: string;
} {
  return {
    label: CATEGORY_LABELS[category],
    tone: CATEGORY_BADGE_TONES[category],
  };
}

export interface EnquiryEligibilityInput {
  enquiryType?: string;
  stayPurpose?: string;
  sourcePage?: string;
  summary?: string;
  status?: string;
  workflowStatus?: string;
  conversionStatus?: string;
  convertedBookingId?: string;
  convertedBookingReference?: string;
  linkedBookingId?: string;
  linkedBookingRef?: string;
}

function hasExistingBookingLink(enquiry: EnquiryEligibilityInput): boolean {
  return Boolean(
    enquiry.status === 'converted' ||
      enquiry.workflowStatus === 'converted' ||
      enquiry.conversionStatus === 'converted_to_pms_booking' ||
      enquiry.convertedBookingId ||
      enquiry.convertedBookingReference ||
      enquiry.linkedBookingId ||
      enquiry.linkedBookingRef
  );
}

/**
 * Single authoritative eligibility function shared across the Enquiries Inbox,
 * conversion modal, PMS tab, and Firestore transaction validation.
 */
export function getEnquiryPmsEligibility(
  enquiry: EnquiryEligibilityInput | null | undefined
): EnquiryPmsEligibility {
  if (!enquiry) {
    return {
      eligible: false,
      category: 'unknown',
      reason: 'Enquiry record could not be loaded for classification.',
    };
  }

  const category = classifyEnquiryCategory(enquiry);

  if (hasExistingBookingLink(enquiry)) {
    const refLabel =
      enquiry.convertedBookingReference ||
      enquiry.linkedBookingRef ||
      enquiry.convertedBookingId ||
      enquiry.linkedBookingId;
    return {
      eligible: false,
      category,
      reason: refLabel
        ? `This enquiry has already been converted to PMS Booking ${refLabel}.`
        : 'This enquiry has already been converted to a PMS booking.',
    };
  }

  switch (category) {
    case 'room':
      return {
        eligible: true,
        category: 'room',
        reason: 'Eligible for conversion to a PMS Room Stay booking.',
      };
    case 'banquet':
      return {
        eligible: false,
        category: 'banquet',
        reason: 'Room booking conversion is not applicable to banquet/event enquiries.',
      };
    case 'dining':
      return {
        eligible: false,
        category: 'dining',
        reason: 'Dining enquiries cannot be converted into a room booking.',
      };
    case 'general':
      return {
        eligible: false,
        category: 'general',
        reason: 'Room-booking conversion is unavailable for general enquiries.',
      };
    case 'unknown':
    default:
      return {
        eligible: false,
        category: 'unknown',
        reason:
          'This enquiry category is unknown or ambiguous. Authorized staff must verify it before room-booking conversion.',
      };
  }
}

/**
 * Maps a room enquiry's structured `stayPurpose` or `enquiryType` to the
 * canonical Stay Purpose label while keeping bookingKind strictly "Room Stay".
 */
export function resolveRoomStayPurpose(
  enquiry: Pick<Partial<EnquiryRecord>, 'enquiryType' | 'stayPurpose'>
): CanonicalRoomStayPurpose {
  const structuredPurpose = (enquiry.stayPurpose || '').trim();
  if (
    structuredPurpose === 'Individual Stay' ||
    structuredPurpose === 'Business / Corporate Visit' ||
    structuredPurpose === 'Family Stay' ||
    structuredPurpose === 'Group Stay'
  ) {
    return structuredPurpose;
  }

  switch ((enquiry.enquiryType || '').trim()) {
    case 'Business / Corporate Stay':
      return 'Business / Corporate Visit';
    case 'Family Stay':
      return 'Family Stay';
    case 'Group Stay':
      return 'Group Stay';
    default:
      return 'Individual Stay';
  }
}
