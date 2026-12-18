import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AnyEnquiryPayload } from '../types/hotel';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function generateRandomToken(length = 16): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(Math.ceil(length / 2));
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, length);
  }
  return (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, length);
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
    // Monitoring telemetry is non-blocking.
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

  const extras = [
    payload.earlyCheckIn ? 'Early Check-in' : '',
    payload.lateCheckOut ? 'Late Check-out' : '',
    payload.extraBed ? 'Extra Bed' : '',
  ]
    .filter(Boolean)
    .join(', ');

  return [
    `Dates: ${payload.checkInDate} to ${payload.checkOutDate}`,
    `Rooms: ${payload.numberOfRooms} × ${payload.roomPreference} (${payload.stayPurpose})`,
    `Guests: ${payload.adults} Adults, ${payload.children} Children`,
    extras ? `Extras: ${extras}` : '',
    payload.accessibilityRequirements ? `Accessibility: ${payload.accessibilityRequirements}` : '',
    payload.specialRequests ? `Requests: ${payload.specialRequests}` : '',
    payload.additionalNotes ? `Notes: ${payload.additionalNotes}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 1180);
}

export async function recordPublicEnquiryToCloud(options: {
  reference: string;
  handoffNonce: string;
  payload: AnyEnquiryPayload;
  sourcePage: string;
}): Promise<boolean> {
  const { reference, handoffNonce, payload, sourcePage } = options;
  const safeId = reference.replace(/[^a-zA-Z0-9_-]/g, '') || makeDocId('enq');
  const structuredFields: Record<string, unknown> = {};

  if (
    payload.enquiryType === 'Room Reservation' ||
    payload.enquiryType === 'Business / Corporate Stay' ||
    payload.enquiryType === 'Family Stay' ||
    payload.enquiryType === 'Group Stay'
  ) {
    structuredFields.checkInDate = payload.checkInDate.slice(0, 20);
    structuredFields.checkOutDate = payload.checkOutDate.slice(0, 20);
    structuredFields.numberOfRooms = payload.numberOfRooms;
    structuredFields.adults = payload.adults;
    structuredFields.children = payload.children;
    structuredFields.stayPurpose = payload.stayPurpose.slice(0, 60);
    structuredFields.earlyCheckIn = Boolean(payload.earlyCheckIn);
    structuredFields.lateCheckOut = Boolean(payload.lateCheckOut);
    structuredFields.extraBed = Boolean(payload.extraBed);
    const combinedRequests = [
      payload.accessibilityRequirements?.trim()
        ? `Accessibility: ${payload.accessibilityRequirements.trim()}`
        : '',
      payload.specialRequests?.trim() ? payload.specialRequests.trim() : '',
      payload.additionalNotes?.trim() ? `Notes: ${payload.additionalNotes.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    if (combinedRequests) {
      structuredFields.specialRequests = combinedRequests.slice(0, 1000);
    }
  } else if (payload.enquiryType === 'Banquet & Events') {
    structuredFields.eventType = payload.eventType.slice(0, 100);
    structuredFields.eventDate = payload.eventDate.slice(0, 20);
    structuredFields.expectedGuestCount = payload.expectedGuestCount.slice(0, 80);
    if (payload.specialRequirements?.trim()) {
      structuredFields.specialRequests = payload.specialRequirements.trim().slice(0, 1000);
    }
  } else if (payload.enquiryType === 'Dining Enquiry') {
    structuredFields.diningVenue = payload.diningVenue.slice(0, 100);
    if (payload.cuisinePreference?.trim()) {
      structuredFields.cuisinePreference = payload.cuisinePreference.trim().slice(0, 80);
    }
    if (payload.guestCount?.trim()) {
      structuredFields.expectedGuestCount = payload.guestCount.trim().slice(0, 80);
    }
    if (payload.preferredDate?.trim()) {
      structuredFields.checkInDate = payload.preferredDate.trim().slice(0, 20);
    }
    structuredFields.specialRequests = payload.message.trim().slice(0, 1000);
  } else if (payload.enquiryType === 'General Contact') {
    if (payload.preferredDate?.trim()) {
      structuredFields.checkInDate = payload.preferredDate.trim().slice(0, 20);
    }
    structuredFields.specialRequests = payload.message.trim().slice(0, 1000);
  }

  try {
    await setDoc(doc(db, 'enquiries', safeId), {
      reference: reference.slice(0, 40),
      ...(payload.clientSubmissionId
        ? { clientSubmissionId: payload.clientSubmissionId.slice(0, 64) }
        : {}),
      handoffNonce,
      enquiryType: payload.enquiryType.slice(0, 60),
      fullName: payload.fullName.trim().slice(0, 120),
      mobileNumber: payload.mobileNumber.trim().slice(0, 30),
      email: (payload.email || '').trim().slice(0, 180),
      summary: formatEnquirySummary(payload),
      sourcePage: sourcePage.slice(0, 80) || '/',
      status: 'enquiry_received',
      workflowStatus: 'new',
      conversionStatus: 'unconverted',
      isClosed: false,
      keepOpen: false,
      whatsappHandoffStatus: 'not_initiated',
      ...structuredFields,
      lastActivityAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Database write error';
    throw new Error(
      `Your enquiry could not be saved to hotel reception (${detail}). Your form details remain preserved—please retry or call reception.`
    );
  }
}

export async function markWhatsappHandoffInitiated(
  reference: string,
  handoffNonce?: string
): Promise<boolean> {
  if (!reference || !handoffNonce) return false;
  try {
    const safeId = reference.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId) return false;
    await updateDoc(doc(db, 'enquiries', safeId), {
      handoffNonce,
      whatsappHandoffStatus: 'initiated',
      whatsappHandoffAt: serverTimestamp(),
      status: 'whatsapp_handoff_initiated',
      workflowStatus: 'whatsapp_handoff',
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}
