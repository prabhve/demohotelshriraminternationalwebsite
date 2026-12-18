import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AnyEnquiryPayload } from '../types/hotel';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

function detectViewportClass(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export async function trackMonitoringEvent(
  eventType: 'page_view' | 'enquiry_submit' | 'whatsapp_click' | 'call_click' | 'gallery_open',
  path: string,
  label = ''
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (path.startsWith('/admin') && eventType === 'page_view') return;

  try {
    const id = makeDocId('evt');
    await setDoc(doc(db, 'monitoring_events', id), {
      eventType,
      path: path.slice(0, 120) || '/',
      label: label.slice(0, 120),
      viewportClass: detectViewportClass(),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Monitoring telemetry is strictly non-blocking for guest visitors.
  }
}

export function formatEnquirySummary(payload: AnyEnquiryPayload): string {
  if (payload.enquiryType === 'Dining Enquiry') {
    return [
      `Venue: ${payload.diningVenue}`,
      payload.preferredDate ? `Date: ${payload.preferredDate}` : '',
      payload.guestCount ? `Guests: ${payload.guestCount}` : '',
      payload.cuisinePreference ? `Cuisine: ${payload.cuisinePreference}` : '',
      `Details: ${payload.message}`,
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 1180);
  }

  if (payload.enquiryType === 'Banquet & Events') {
    return [
      `Event: ${payload.eventType}`,
      `Date: ${payload.eventDate}`,
      `Guests: ${payload.expectedGuestCount}`,
      payload.specialRequirements ? `Notes: ${payload.specialRequirements}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 1180);
  }

  if (payload.enquiryType === 'General Contact') {
    return [
      payload.subject ? `Subject: ${payload.subject}` : '',
      payload.preferredDate ? `Date: ${payload.preferredDate}` : '',
      payload.message,
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 1180);
  }

  return [
    `Dates: ${payload.checkInDate} to ${payload.checkOutDate}`,
    `Rooms: ${payload.numberOfRooms} (${payload.stayPurpose})`,
    `Guests: ${payload.adults} Adults, ${payload.children} Children`,
    payload.specialRequests ? `Notes: ${payload.specialRequests}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 1180);
}

export async function recordPublicEnquiryToCloud(options: {
  reference: string;
  payload: AnyEnquiryPayload;
  sourcePage: string;
}): Promise<void> {
  const { reference, payload, sourcePage } = options;
  try {
    const safeId = reference.replace(/[^a-zA-Z0-9_-]/g, '') || makeDocId('enq');
    await setDoc(doc(db, 'enquiries', safeId), {
      reference: reference.slice(0, 40),
      enquiryType: payload.enquiryType.slice(0, 60),
      fullName: payload.fullName.trim().slice(0, 120),
      mobileNumber: payload.mobileNumber.trim().slice(0, 30),
      email: (payload.email || '').trim().slice(0, 180),
      summary: formatEnquirySummary(payload),
      sourcePage: sourcePage.slice(0, 80) || '/',
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking: guest already received WhatsApp + API receipt.
  }
}
