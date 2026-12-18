import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { recordAuditLog } from './auditService';
import type {
  EnquiryClosedReason,
  EnquiryConversionStatus,
  EnquiryRecord,
  EnquiryStatus,
  EnquiryWorkflowStatus,
  StaffRole,
} from '../types/admin';

const KOLKATA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getKolkataTodayDateIso(nowMs = Date.now()): string {
  const shifted = new Date(nowMs + KOLKATA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseTimestampToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed ? trimmed : undefined;
  }
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function isEnquiryConverted(enq: Partial<EnquiryRecord>): boolean {
  return Boolean(
    enq.status === 'converted' ||
      enq.workflowStatus === 'converted' ||
      enq.conversionStatus === 'converted_to_pms_booking' ||
      enq.convertedBookingId ||
      enq.convertedBookingReference ||
      enq.linkedBookingId ||
      enq.linkedBookingRef
  );
}

export function isEnquiryClosed(enq: Partial<EnquiryRecord>): boolean {
  if (isEnquiryConverted(enq)) return true;
  if (enq.isClosed === true) return true;
  if (
    enq.status === 'closed' ||
    enq.status === 'archived' ||
    enq.workflowStatus === 'closed_manual' ||
    enq.workflowStatus === 'closed_inactive' ||
    enq.workflowStatus === 'rejected'
  ) {
    return true;
  }
  return false;
}

export function deriveEnquiryWorkflowStatus(enq: Partial<EnquiryRecord>): EnquiryWorkflowStatus {
  if (isEnquiryConverted(enq)) return 'converted';
  if (enq.workflowStatus) return enq.workflowStatus;
  switch (enq.status) {
    case 'whatsapp_handoff_initiated':
      return 'whatsapp_handoff';
    case 'staff_contacted':
    case 'contacted':
      return 'contacted';
    case 'follow_up_required':
      return 'follow_up';
    case 'closed':
    case 'archived':
      return enq.closedReason === 'inactivity_timeout'
        ? 'closed_inactive'
        : enq.closedReason === 'rejected'
          ? 'rejected'
          : 'closed_manual';
    default:
      return 'new';
  }
}

export function normalizeEnquiryRecord(
  id: string,
  d: Record<string, unknown>
): EnquiryRecord {
  const createdAt = parseTimestampToIso(d.createdAt) || new Date().toISOString();
  const updatedAt = parseTimestampToIso(d.updatedAt);
  const whatsappHandoffAt = parseTimestampToIso(d.whatsappHandoffAt);
  const closedAt = parseTimestampToIso(d.closedAt);
  const convertedAt = parseTimestampToIso(d.convertedAt);
  const lastActivityAt =
    parseTimestampToIso(d.lastActivityAt) ||
    updatedAt ||
    whatsappHandoffAt ||
    createdAt;

  const base: EnquiryRecord = {
    id,
    reference: String(d.reference || id),
    ...(d.clientSubmissionId ? { clientSubmissionId: String(d.clientSubmissionId) } : {}),
    ...(d.handoffNonce ? { handoffNonce: String(d.handoffNonce) } : {}),
    enquiryType: String(d.enquiryType || 'Room Reservation'),
    fullName: String(d.fullName || ''),
    mobileNumber: String(d.mobileNumber || ''),
    email: String(d.email || ''),
    summary: String(d.summary || ''),
    sourcePage: String(d.sourcePage || '/'),
    status: (d.status as EnquiryStatus) || 'enquiry_received',
    whatsappHandoffStatus:
      (d.whatsappHandoffStatus as EnquiryRecord['whatsappHandoffStatus']) ||
      'not_initiated',
    whatsappHandoffAt,
    checkInDate: d.checkInDate ? String(d.checkInDate) : undefined,
    checkOutDate: d.checkOutDate ? String(d.checkOutDate) : undefined,
    numberOfRooms: typeof d.numberOfRooms === 'number' ? d.numberOfRooms : undefined,
    adults: typeof d.adults === 'number' ? d.adults : undefined,
    children: typeof d.children === 'number' ? d.children : undefined,
    stayPurpose: d.stayPurpose ? String(d.stayPurpose) : undefined,
    earlyCheckIn: Boolean(d.earlyCheckIn),
    lateCheckOut: Boolean(d.lateCheckOut),
    extraBed: Boolean(d.extraBed),
    eventType: d.eventType ? String(d.eventType) : undefined,
    eventDate: d.eventDate ? String(d.eventDate) : undefined,
    expectedGuestCount: d.expectedGuestCount ? String(d.expectedGuestCount) : undefined,
    diningVenue: d.diningVenue ? String(d.diningVenue) : undefined,
    cuisinePreference: d.cuisinePreference ? String(d.cuisinePreference) : undefined,
    specialRequests: d.specialRequests ? String(d.specialRequests) : undefined,
    assignedStaff: d.assignedStaff ? String(d.assignedStaff) : '',
    followUpDate: d.followUpDate ? String(d.followUpDate) : '',
    linkedBookingId: d.linkedBookingId ? String(d.linkedBookingId) : undefined,
    linkedBookingRef: d.linkedBookingRef ? String(d.linkedBookingRef) : undefined,
    convertedBookingId: d.convertedBookingId
      ? String(d.convertedBookingId)
      : d.linkedBookingId
        ? String(d.linkedBookingId)
        : undefined,
    convertedBookingReference: d.convertedBookingReference
      ? String(d.convertedBookingReference)
      : d.linkedBookingRef
        ? String(d.linkedBookingRef)
        : undefined,
    convertedAt,
    convertedBy: d.convertedBy ? String(d.convertedBy) : undefined,
    keepOpen: Boolean(d.keepOpen),
    lastActivityAt,
    staffNotes: String(d.staffNotes || ''),
    updatedAt,
    createdAt,
    closedReason: d.closedReason as EnquiryClosedReason | undefined,
    closedAt,
    workflowStatus: d.workflowStatus as EnquiryWorkflowStatus | undefined,
    conversionStatus: d.conversionStatus as EnquiryConversionStatus | undefined,
    isClosed: typeof d.isClosed === 'boolean' ? d.isClosed : undefined,
  };

  const converted = isEnquiryConverted(base);
  const closed = isEnquiryClosed(base);

  return {
    ...base,
    workflowStatus: deriveEnquiryWorkflowStatus(base),
    conversionStatus: converted ? 'converted_to_pms_booking' : 'unconverted',
    isClosed: closed,
    ...(converted && !base.closedReason ? { closedReason: 'converted_to_booking' } : {}),
  };
}

export function getEnquiryDisplayBadge(enq: EnquiryRecord): { label: string; tone: string } {
  const wf = deriveEnquiryWorkflowStatus(enq);
  switch (wf) {
    case 'converted':
      return {
        label: 'Converted to PMS Booking',
        tone: 'bg-emerald-100 text-emerald-950 border-emerald-300',
      };
    case 'closed_inactive':
      return {
        label: 'Closed — Inactive',
        tone: 'bg-stone-100 text-stone-700 border-stone-300',
      };
    case 'rejected':
      return {
        label: 'Rejected / Not Proceeding',
        tone: 'bg-red-50 text-red-900 border-red-200',
      };
    case 'closed_manual':
      return {
        label: enq.status === 'archived' ? 'Archived / Closed' : 'Closed Manually',
        tone: 'bg-slate-100 text-slate-700 border-slate-300',
      };
    case 'follow_up':
      return {
        label: 'Follow-Up Due',
        tone: 'bg-amber-50 text-amber-900 border-amber-300',
      };
    case 'contacted':
      return {
        label: 'Staff Contacted',
        tone: 'bg-[#F2EEE5] text-[#202D29] border-[#A88A5C]/40',
      };
    case 'whatsapp_handoff':
      return {
        label: 'WA Handoff Opened',
        tone: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      };
    case 'new':
    default:
      return {
        label: 'Enquiry Received',
        tone: 'bg-sky-50 text-sky-900 border-sky-200',
      };
  }
}

export interface AutoCloseSettings {
  enabled: boolean;
  days: 2 | 3;
}

export function getEnquiryLastActivityMs(enq: Partial<EnquiryRecord>): number {
  const raw =
    enq.lastActivityAt ||
    enq.updatedAt ||
    enq.whatsappHandoffAt ||
    enq.createdAt;
  if (!raw) return NaN;
  return Date.parse(raw);
}

/**
 * Pure deterministic eligibility rule for automatic enquiry closure after 2 or 3 days
 * of inactivity. Safeguards:
 * - Already closed / archived / converted enquiries are skipped.
 * - Converted / booking-linked enquiries are never re-closed as inactive.
 * - Enquiries with keepOpen === true are protected.
 * - Enquiries with a followUpDate today or in the future (Asia/Kolkata) are protected.
 */
export function shouldAutoCloseEnquiry(
  enq: Partial<EnquiryRecord>,
  settings: AutoCloseSettings,
  nowMs = Date.now()
): boolean {
  if (!settings.enabled) return false;
  if (isEnquiryConverted(enq) || isEnquiryClosed(enq)) return false;
  if (enq.keepOpen === true) return false;

  const todayKolkata = getKolkataTodayDateIso(nowMs);
  if (enq.followUpDate && enq.followUpDate >= todayKolkata) {
    return false;
  }

  const lastMs = getEnquiryLastActivityMs(enq);
  if (Number.isNaN(lastMs)) return false;

  const days = settings.days === 2 ? 2 : 3;
  const thresholdMs = days * 24 * 60 * 60 * 1000;
  return nowMs - lastMs >= thresholdMs;
}

export function findAutoCloseEligibleEnquiries(
  enquiries: EnquiryRecord[],
  settings: AutoCloseSettings,
  nowMs = Date.now()
): EnquiryRecord[] {
  if (!settings.enabled) return [];
  return enquiries.filter((e) => shouldAutoCloseEnquiry(e, settings, nowMs));
}

export async function runClientEnquiryAutoClose(options: {
  enquiries: EnquiryRecord[];
  autoCloseEnabled: boolean;
  autoCloseDays: number;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<{ closedCount: number; closedRefs: string[] }> {
  if (!auth.currentUser) {
    throw new Error('Cloud Admin sign-in is required to auto-close stale enquiries.');
  }

  const settings: AutoCloseSettings = {
    enabled: options.autoCloseEnabled,
    days: options.autoCloseDays === 2 ? 2 : 3,
  };
  const nowIso = new Date().toISOString();
  const eligible = findAutoCloseEligibleEnquiries(options.enquiries, settings, Date.now());
  if (eligible.length === 0) {
    return { closedCount: 0, closedRefs: [] };
  }

  const chunkSize = 400;
  for (let i = 0; i < eligible.length; i += chunkSize) {
    const chunk = eligible.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const enq of chunk) {
      batch.update(doc(db, 'enquiries', enq.id), {
        status: 'closed',
        workflowStatus: 'closed_inactive',
        isClosed: true,
        closedReason: 'inactivity_timeout',
        closedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }

  const closedRefs = eligible.map((e) => e.reference);
  await recordAuditLog({
    action: 'enquiries_auto_closed_inactive',
    entityType: 'enquiry',
    entityId: 'batch-auto-close',
    reference: closedRefs.slice(0, 3).join(', '),
    newSummary: `Auto-closed ${eligible.length} stale enquiry(s) after ${settings.days} day(s) inactivity`,
    source: 'admin_console',
    actorEmail: options.actorEmail,
    actorRole: options.actorRole,
  });

  return { closedCount: eligible.length, closedRefs };
}
