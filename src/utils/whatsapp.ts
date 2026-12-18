import { HOTEL_CONFIG } from '../config/hotel';
import type {
  AnyEnquiryPayload,
  DiningEnquiryPayload,
  EventEnquiryPayload,
  GeneralContactPayload,
  RoomEnquiryPayload,
} from '../types/hotel';

export function normalizeMobileDigits(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export function isValidMobileNumber(raw: string): boolean {
  const digits = normalizeMobileDigits(raw);
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidOptionalEmail(raw?: string): boolean {
  if (!raw || !raw.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim());
}

export function formatReadableDate(dateStr: string): string {
  if (!dateStr) return 'Not specified';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function buildRoomWhatsAppMessage(
  payload: RoomEnquiryPayload,
  reference: string
): string {
  const lines = [
    'Hello Hotel Shri Ram International Team,',
    '',
    'I would like to enquire about a room reservation.',
    '',
    `Enquiry Reference: ${reference}`,
    `Guest Name: ${payload.fullName.trim()}`,
    `Mobile Number: ${payload.mobileNumber.trim()}`,
  ];

  if (payload.email?.trim()) {
    lines.push(`Email: ${payload.email.trim()}`);
  }

  lines.push(
    `Check-in: ${formatReadableDate(payload.checkInDate)}`,
    `Check-out: ${formatReadableDate(payload.checkOutDate)}`,
    `Adults: ${payload.adults}`,
    `Children: ${payload.children}`,
    `Number of Rooms: ${payload.numberOfRooms}`,
    `Room Preference: ${payload.roomPreference}`,
    `Stay Purpose: ${payload.stayPurpose}`
  );

  if (payload.earlyCheckIn) {
    lines.push('Early Check-in: Requested (subject to availability)');
  }
  if (payload.lateCheckOut) {
    lines.push('Late Check-out: Requested (subject to availability)');
  }
  if (payload.extraBed) {
    lines.push('Extra Bed: Requested');
  }
  if (payload.accessibilityRequirements?.trim()) {
    lines.push(`Accessibility Requirements: ${payload.accessibilityRequirements.trim()}`);
  }
  if (payload.specialRequests?.trim()) {
    lines.push(`Special Requests: ${payload.specialRequests.trim()}`);
  }
  if (payload.additionalNotes?.trim()) {
    lines.push(`Additional Notes: ${payload.additionalNotes.trim()}`);
  }

  lines.push(
    '',
    'Please share the current room availability and applicable tariff.',
    '',
    'Thank you.'
  );

  return lines.join('\n');
}

export function buildDiningWhatsAppMessage(
  payload: DiningEnquiryPayload,
  reference: string
): string {
  const lines = [
    'Hello Hotel Shri Ram International Team,',
    '',
    'I would like to enquire about dining at Hotel Shri Ram International.',
    '',
    `Enquiry Reference: ${reference}`,
    `Guest Name: ${payload.fullName.trim()}`,
    `Mobile Number: ${payload.mobileNumber.trim()}`,
  ];

  if (payload.email?.trim()) {
    lines.push(`Email: ${payload.email.trim()}`);
  }

  lines.push(`Dining Space: ${payload.diningVenue}`);

  if (payload.preferredDate?.trim()) {
    lines.push(`Preferred Date: ${formatReadableDate(payload.preferredDate)}`);
  }
  if (payload.guestCount?.trim()) {
    lines.push(`Expected Guests: ${payload.guestCount.trim()}`);
  }
  if (payload.cuisinePreference?.trim()) {
    lines.push(`Cuisine Preference: ${payload.cuisinePreference.trim()}`);
  }

  lines.push(`Details: ${payload.message.trim()}`, '', 'Thank you.');
  return lines.join('\n');
}

export function buildEventWhatsAppMessage(
  payload: EventEnquiryPayload,
  reference: string
): string {
  const lines = [
    'Hello Hotel Shri Ram International Team,',
    '',
    'I would like to enquire about your indoor Banquet & Conference Hall.',
    '',
    `Enquiry Reference: ${reference}`,
    `Guest Name: ${payload.fullName.trim()}`,
    `Mobile Number: ${payload.mobileNumber.trim()}`,
  ];

  if (payload.email?.trim()) {
    lines.push(`Email: ${payload.email.trim()}`);
  }

  lines.push(
    `Event Type: ${payload.eventType}`,
    `Preferred Event Date: ${formatReadableDate(payload.eventDate)}`,
    `Expected Guest Count: ${payload.expectedGuestCount.trim()}`
  );

  if (payload.specialRequirements?.trim()) {
    lines.push(`Special Requirements: ${payload.specialRequirements.trim()}`);
  }

  lines.push(
    '',
    'Please share hall availability and arrangement details.',
    '',
    'Thank you.'
  );

  return lines.join('\n');
}

export function buildGeneralWhatsAppMessage(
  payload: GeneralContactPayload,
  reference: string
): string {
  const lines = [
    'Hello Hotel Shri Ram International Team,',
    '',
    'I have a general enquiry for Hotel Shri Ram International.',
    '',
    `Enquiry Reference: ${reference}`,
    `Guest Name: ${payload.fullName.trim()}`,
    `Mobile Number: ${payload.mobileNumber.trim()}`,
  ];

  if (payload.email?.trim()) {
    lines.push(`Email: ${payload.email.trim()}`);
  }
  if (payload.preferredDate?.trim()) {
    lines.push(`Preferred Date: ${formatReadableDate(payload.preferredDate)}`);
  }
  if (payload.subject?.trim()) {
    lines.push(`Subject: ${payload.subject.trim()}`);
  }

  lines.push(`Message: ${payload.message.trim()}`, '', 'Thank you.');
  return lines.join('\n');
}

export function buildWhatsAppMessage(
  payload: AnyEnquiryPayload,
  reference: string
): string {
  if (payload.enquiryType === 'Banquet & Events') {
    return buildEventWhatsAppMessage(payload, reference);
  }
  if (payload.enquiryType === 'Dining Enquiry') {
    return buildDiningWhatsAppMessage(payload, reference);
  }
  if (payload.enquiryType === 'General Contact') {
    return buildGeneralWhatsAppMessage(payload, reference);
  }
  return buildRoomWhatsAppMessage(payload, reference);
}

let liveWhatsappDigits = HOTEL_CONFIG.contact.whatsappDigits;

export function setLiveWhatsAppDigits(digits: string): void {
  const cleaned = digits.replace(/[^\d]/g, '');
  if (cleaned.length >= 8) {
    liveWhatsappDigits = cleaned;
  }
}

export function buildWhatsAppUrl(message: string, overrideDigits?: string): string {
  const targetDigits =
    (overrideDigits ? overrideDigits.replace(/[^\d]/g, '') : '') || liveWhatsappDigits;
  return `https://wa.me/${targetDigits}?text=${encodeURIComponent(
    message
  )}`;
}

export function buildQuickWhatsAppUrl(
  customGreeting: string,
  overrideDigits?: string
): string {
  return buildWhatsAppUrl(
    `Hello Hotel Shri Ram International Team,\n\n${customGreeting}\n\nThank you.`,
    overrideDigits
  );
}

export function openWhatsAppHandoff(whatsappUrl: string): boolean {
  try {
    const anchor = document.createElement('a');
    anchor.href = whatsappUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return true;
  } catch {
    return false;
  }
}
