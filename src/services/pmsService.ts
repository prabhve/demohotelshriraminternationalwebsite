import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  updateDoc,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import {
  auth,
  db,
  firebaseProjectId,
  firestoreDatabaseId,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  ADMIN_AUTHORIZED_EMAIL,
  type PmsBookingRecord,
  type PmsBookingStatus,
  type PmsExtraCharge,
  type PmsHousekeepingStatus,
  type PmsPaymentEntry,
  type PmsRoomRecord,
  type PmsRoomStatus,
  type StaffRole,
} from '../types/admin';
import { recordAuditLog } from './auditService';
import {
  buildValidatedGuestFolio,
  buildValidatedHousekeepingRecord,
  buildValidatedPaymentRecord,
  buildValidatedReservationHold,
  buildValidatedRoomAssignment,
  sanitizeFirestoreId,
  stripUndefinedDeep,
  validatePmsBookingInput,
  validatePmsRoomInput,
} from './dbValidation';
import {
  compareStringsAsc,
  compareTimestampsDesc,
  toIsoTimestampString,
} from '../utils/timestamp';
import { getEnquiryPmsEligibility } from '../utils/enquiryClassification';

export interface AdminWriteSessionCheck {
  ok: boolean;
  uid: string;
  email: string;
  role: StaffRole;
  code?:
    | 'no_firebase_user'
    | 'email_unverified'
    | 'role_denied'
    | 'token_refresh_failed';
  message?: string;
}

/**
 * Verifies the live Firebase Google Admin session before direct Firestore PMS writes.
 * Never trusts a password-only server session or UI role claim when auth.currentUser is absent.
 */
export async function verifyGoogleAdminWriteSession(options: {
  actorRole: StaffRole;
  requireManagerOrOwner?: boolean;
  forceRefreshToken?: boolean;
}): Promise<AdminWriteSessionCheck> {
  const { actorRole, requireManagerOrOwner = false, forceRefreshToken = false } = options;
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      uid: '',
      email: '',
      role: actorRole,
      code: 'no_firebase_user',
      message:
        'Your Owner/Manager session is not connected. Please sign in with the authorized Google Admin account.',
    };
  }
  const email = (user.email || '').trim().toLowerCase();
  if (!user.emailVerified || !email) {
    return {
      ok: false,
      uid: user.uid,
      email,
      role: actorRole,
      code: 'email_unverified',
      message:
        'Your Google account email must be verified before modifying PMS records. Sign in again with the verified Google Admin account.',
    };
  }
  const isPrimaryOwner = email === ADMIN_AUTHORIZED_EMAIL.toLowerCase();
  if (requireManagerOrOwner) {
    if (!isPrimaryOwner && actorRole !== 'owner' && actorRole !== 'manager') {
      return {
        ok: false,
        uid: user.uid,
        email,
        role: actorRole,
        code: 'role_denied',
        message:
          'Only Owner or Manager roles can apply PMS inventory reconciliation fixes.',
      };
    }
  } else if (
    !isPrimaryOwner &&
    actorRole !== 'owner' &&
    actorRole !== 'manager' &&
    actorRole !== 'reception'
  ) {
    return {
      ok: false,
      uid: user.uid,
      email,
      role: actorRole,
      code: 'role_denied',
      message: 'Your role does not have permission to modify PMS bookings or room inventory.',
    };
  }
  if (forceRefreshToken) {
    try {
      await user.getIdToken(true);
    } catch {
      return {
        ok: false,
        uid: user.uid,
        email,
        role: actorRole,
        code: 'token_refresh_failed',
        message:
          'Your Google Admin session expired and could not be refreshed. Please sign in again with Google.',
      };
    }
  }
  return { ok: true, uid: user.uid, email, role: actorRole };
}

export function buildCanonical40Rooms(defaultTariff = 2200): PmsRoomRecord[] {
  const list: PmsRoomRecord[] = [];
  const floorConfigs = [
    { floor: 1, start: 101, end: 114 },
    { floor: 2, start: 201, end: 213 },
    { floor: 3, start: 301, end: 313 },
  ];
  for (const cfg of floorConfigs) {
    for (let num = cfg.start; num <= cfg.end; num += 1) {
      const roomNumber = String(num);
      list.push({
        id: `room-${roomNumber}`,
        roomNumber,
        floor: cfg.floor,
        category: 'Furnished AC Double Room',
        status: 'Available',
        housekeeping: 'Clean',
        tariff: defaultTariff,
        currentGuestName: '',
        currentBookingId: '',
        holdUntilDate: '',
        holdUntilTime: '',
        notes: '',
      });
    }
  }
  return list;
}

export const KOLKATA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getKolkataDateParts(nowMs = Date.now()): {
  isoDate: string;
  hours: number;
  minutes: number;
  minutesOfDay: number;
  monthStartIso: string;
  weekAgoIso: string;
} {
  const shifted = new Date(nowMs + KOLKATA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const isoDate = `${year}-${month}-${day}`;
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const weekShifted = new Date(nowMs + KOLKATA_OFFSET_MS - 7 * 24 * 60 * 60 * 1000);
  const wY = weekShifted.getUTCFullYear();
  const wM = String(weekShifted.getUTCMonth() + 1).padStart(2, '0');
  const wD = String(weekShifted.getUTCDate()).padStart(2, '0');
  return {
    isoDate,
    hours,
    minutes,
    minutesOfDay: hours * 60 + minutes,
    monthStartIso: `${year}-${month}-01`,
    weekAgoIso: `${wY}-${wM}-${wD}`,
  };
}

export function getKolkataTodayIso(nowMs = Date.now()): string {
  return getKolkataDateParts(nowMs).isoDate;
}

export function addKolkataDaysIso(days: number, baseIso?: string, nowMs = Date.now()): string {
  const anchor = baseIso && /^\d{4}-\d{2}-\d{2}$/.test(baseIso) ? baseIso : getKolkataTodayIso(nowMs);
  const startMs = Date.parse(`${anchor}T00:00:00Z`);
  if (Number.isNaN(startMs)) return anchor;
  return new Date(startMs + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function parseHotelClockMinutes(
  timeStr: string | undefined,
  fallbackMinutes = 11 * 60 + 30
): number {
  if (!timeStr) return fallbackMinutes;
  const trimmed = timeStr.trim().toUpperCase();
  const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/.exec(trimmed);
  if (!match) return fallbackMinutes;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3];
  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return fallbackMinutes;
  }
  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  if (hours < 0 || hours > 23) return fallbackMinutes;
  return hours * 60 + minutes;
}

export function calculateNights(checkInDate: string, checkOutDate: string): number {
  if (!checkInDate || !checkOutDate) return 1;
  const start = Date.parse(`${checkInDate}T00:00:00Z`);
  const end = Date.parse(`${checkOutDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 1;
  return Math.max(1, Math.round((end - start) / (24 * 60 * 60 * 1000)));
}

export function enumerateStayDates(
  checkInDate: string,
  checkOutDate: string,
  maxDays = 45
): string[] {
  if (!checkInDate) return [];
  const startMs = Date.parse(`${checkInDate}T00:00:00Z`);
  if (Number.isNaN(startMs)) return [checkInDate];
  const nights = Math.min(maxDays, calculateNights(checkInDate, checkOutDate || checkInDate));
  const out: string[] = [];
  for (let i = 0; i < nights; i += 1) {
    const d = new Date(startMs + i * 24 * 60 * 60 * 1000);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export function datesOverlap(
  aIn: string,
  aOut: string,
  bIn: string,
  bOut: string
): boolean {
  if (!aIn || !aOut || !bIn || !bOut) return true;
  return aIn < bOut && aOut > bIn;
}

export function isActiveOccupancyStatus(status: PmsBookingStatus): boolean {
  return (
    status === 'Pending' ||
    status === 'Reserved' ||
    status === 'Confirmed' ||
    status === 'Checked In'
  );
}

export function getHoldExpiryState(
  holdUntilDate?: string,
  holdUntilTime?: string,
  nowMs = Date.now()
): 'none' | 'active' | 'expiring_soon' | 'expired' {
  if (!holdUntilDate) return 'none';
  const timeMatch = /^(\d{2}:\d{2})/.exec((holdUntilTime || '').trim());
  const timeStr = timeMatch ? timeMatch[1] : '23:59';
  const targetMs = Date.parse(`${holdUntilDate}T${timeStr}:00+05:30`);
  if (Number.isNaN(targetMs)) return 'none';
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'expired';
  if (diffMs <= 4 * 60 * 60 * 1000) return 'expiring_soon';
  return 'active';
}

export function isBookingHoldExpired(
  booking: Pick<PmsBookingRecord, 'status' | 'holdUntilDate' | 'holdUntilTime'>,
  nowMs = Date.now()
): boolean {
  return (
    (booking.status === 'Pending' || booking.status === 'Reserved') &&
    getHoldExpiryState(booking.holdUntilDate, booking.holdUntilTime, nowMs) === 'expired'
  );
}

/**
 * Returns the effective end date that a booking blocks in room inventory.
 * - Normal active bookings block [checkInDate, checkOutDate).
 * - Early check-outs where remaining dates were NOT released keep blocking
 *   [todayIso, checkOutDate) until housekeeping/authorized release completes.
 * - Early check-outs already released (earlyCheckOutReleasedRemaining === true)
 *   do NOT block future dates.
 */
export function getBookingBlockedInterval(
  booking: PmsBookingRecord,
  todayIso = getKolkataTodayIso(),
  nowMs = Date.now()
): { checkInDate: string; checkOutDate: string } | null {
  if (booking.status === 'Checked In') {
    return {
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate > todayIso ? booking.checkOutDate : addKolkataDaysIso(1, todayIso),
    };
  }
  if (isActiveOccupancyStatus(booking.status) && !isBookingHoldExpired(booking, nowMs)) {
    return { checkInDate: booking.checkInDate, checkOutDate: booking.checkOutDate };
  }
  if (
    booking.status === 'Checked Out' &&
    booking.earlyCheckOut === true &&
    booking.earlyCheckOutReleasedRemaining === false &&
    booking.checkOutDate > todayIso
  ) {
    const startIso = booking.checkInDate > todayIso ? booking.checkInDate : todayIso;
    return { checkInDate: startIso, checkOutDate: booking.checkOutDate };
  }
  return null;
}

export type RoomOccupancyLabel =
  | 'Occupied'
  | 'Vacant'
  | 'Arriving Today'
  | 'Maintenance'
  | 'Out of Service';

export type RoomOperationalReadiness =
  | 'Ready'
  | 'Needs Cleaning'
  | 'Inspecting'
  | 'Maintenance';

export interface RoomAvailabilityResult {
  roomId: string;
  roomNumber: string;
  floor: number;
  category: string;
  currentOccupancyStatus: RoomOccupancyLabel;
  housekeepingStatus: PmsHousekeepingStatus;
  operationalReadiness: RoomOperationalReadiness;
  availableForRequestedDates: boolean;
  sameDayReady: boolean;
  nextReservation: PmsBookingRecord | null;
  conflictingBooking: PmsBookingRecord | null;
  conflictingReservation: PmsBookingRecord | null;
  earlyRetainedBlock: PmsBookingRecord | null;
  pendingReleaseBlock: PmsBookingRecord | null;
  inventoryReleased: boolean;
  blockedInterval: { checkInDate: string; checkOutDate: string } | null;
  availabilityReason: string;
}

/**
 * Single authoritative date-aware room availability engine.
 * Used by Room Board, Room Details, Create/Edit Booking, Extend Stay,
 * Room Move, and Enquiry-to-PMS conversion.
 */
export function getRoomAvailability(options: {
  room: PmsRoomRecord;
  bookings: PmsBookingRecord[];
  checkIn: string;
  checkOut: string;
  asOf?: string;
  nowMs?: number;
  nowMinutesOfDay?: number;
  checkOutTime?: string;
  excludeBookingId?: string;
  requireCleanForSameDay?: boolean;
}): RoomAvailabilityResult {
  const nowMs = options.nowMs ?? Date.now();
  const parts = getKolkataDateParts(nowMs);
  const todayIso = options.asOf || parts.isoDate;
  const nowMinutesOfDay = options.nowMinutesOfDay ?? parts.minutesOfDay;
  const checkOutCutoffMinutes = parseHotelClockMinutes(options.checkOutTime, 11 * 60 + 30);
  const { room, bookings, checkIn, checkOut, excludeBookingId } = options;

  const roomBookings = bookings.filter(
    (b) => b.id !== excludeBookingId && b.roomNumbers.includes(room.roomNumber)
  );

  const currentStay =
    roomBookings
      .filter((b) => b.status === 'Checked In')
      .sort((a, b) => compareStringsAsc(a.checkInDate, b.checkInDate))[0] || null;

  const activeReservations = roomBookings
    .filter(
      (b) =>
        (b.status === 'Pending' || b.status === 'Reserved' || b.status === 'Confirmed') &&
        !isBookingHoldExpired(b, nowMs)
    )
    .sort((a, b) => compareStringsAsc(a.checkInDate, b.checkInDate));

  const arrivingToday = !currentStay
    ? activeReservations.find((b) => b.checkInDate <= todayIso && b.checkOutDate > todayIso) || null
    : null;

  const nextReservation =
    activeReservations.find((b) => b.checkOutDate > todayIso && b.checkInDate >= todayIso) ||
    activeReservations.find((b) => b.checkOutDate > todayIso) ||
    null;

  const earlyRetainedBookings = roomBookings
    .filter(
      (b) =>
        b.status === 'Checked Out' &&
        b.earlyCheckOut === true &&
        b.earlyCheckOutReleasedRemaining === false &&
        b.checkOutDate > todayIso
    )
    .sort((a, b) => compareStringsAsc(a.checkOutDate, b.checkOutDate));

  const releasedEarlyCheckOut = roomBookings.some(
    (b) =>
      b.status === 'Checked Out' &&
      b.earlyCheckOut === true &&
      b.earlyCheckOutReleasedRemaining === true
  );

  const operationalReadiness: RoomOperationalReadiness =
    room.status === 'Maintenance'
      ? 'Maintenance'
      : room.housekeeping === 'Needs Cleaning'
        ? 'Needs Cleaning'
        : room.housekeeping === 'Inspecting'
          ? 'Inspecting'
          : 'Ready';

  const currentOccupancyStatus: RoomOccupancyLabel =
    room.status === 'Maintenance'
      ? 'Maintenance'
      : currentStay
        ? 'Occupied'
        : arrivingToday
          ? 'Arriving Today'
          : 'Vacant';

  const isSameDayRequest = Boolean(checkIn && checkIn <= todayIso && checkOut > todayIso);
  const sameDayReady = room.status !== 'Maintenance' && room.housekeeping === 'Clean';

  const baseResult: RoomAvailabilityResult = {
    roomId: room.id,
    roomNumber: room.roomNumber,
    floor: room.floor,
    category: room.category,
    currentOccupancyStatus,
    housekeepingStatus: room.housekeeping,
    operationalReadiness,
    availableForRequestedDates: true,
    sameDayReady,
    nextReservation,
    conflictingBooking: null,
    conflictingReservation: null,
    earlyRetainedBlock: earlyRetainedBookings[0] || null,
    pendingReleaseBlock: earlyRetainedBookings.find((b) => b.earlyCheckOutPendingRelease === true) || null,
    inventoryReleased: earlyRetainedBookings.length === 0 && releasedEarlyCheckOut,
    blockedInterval: null,
    availabilityReason: 'Available for selected dates',
  };

  if (room.status === 'Maintenance') {
    return {
      ...baseResult,
      availableForRequestedDates: false,
      sameDayReady: false,
      availabilityReason: room.notes
        ? `Under Maintenance: ${room.notes}`
        : 'Room is currently marked under Maintenance.',
    };
  }

  // Check overlapping bookings using authoritative blocked intervals
  const overlapping = roomBookings
    .map((b) => ({ booking: b, interval: getBookingBlockedInterval(b, todayIso, nowMs) }))
    .filter(
      (entry): entry is { booking: PmsBookingRecord; interval: { checkInDate: string; checkOutDate: string } } =>
        Boolean(entry.interval && datesOverlap(checkIn, checkOut, entry.interval.checkInDate, entry.interval.checkOutDate))
    )
    .sort((a, b) => {
      const rank = (s: PmsBookingStatus) =>
        s === 'Checked In' ? 0 : s === 'Confirmed' || s === 'Reserved' || s === 'Pending' ? 1 : 2;
      return rank(a.booking.status) - rank(b.booking.status);
    })[0];

  if (overlapping) {
    const b = overlapping.booking;
    const isEarlyRetained =
      b.status === 'Checked Out' &&
      b.earlyCheckOut === true &&
      b.earlyCheckOutReleasedRemaining === false;
    const isPendingRelease = isEarlyRetained && b.earlyCheckOutPendingRelease === true;
    const isReservation = b.status === 'Pending' || b.status === 'Reserved' || b.status === 'Confirmed';

    let reason: string;
    if (isPendingRelease) {
      reason = `Blocked — Pending housekeeping release from early check-out (${b.reference}, retained through ${b.checkOutDate}). Mark room Clean to release inventory.`;
    } else if (isEarlyRetained) {
      reason = `Blocked — Retained after early check-out (${b.reference}, blocked through ${b.checkOutDate}${b.inventoryRetainedReason ? ` · ${b.inventoryRetainedReason}` : ''}).`;
    } else if (b.status === 'Checked In') {
      const isOverdue =
        todayIso > b.checkOutDate ||
        (todayIso === b.checkOutDate && nowMinutesOfDay > checkOutCutoffMinutes);
      reason = isOverdue
        ? `Occupied (overdue checkout) — ${b.reference} · ${b.guestName} (scheduled out ${b.checkOutDate})`
        : `Occupied — ${b.reference} · ${b.guestName} (${b.checkInDate} → ${b.checkOutDate})`;
    } else {
      reason = `Reserved (${b.status}) — ${b.reference} · ${b.guestName} (${b.checkInDate} → ${b.checkOutDate})`;
    }

    return {
      ...baseResult,
      availableForRequestedDates: false,
      conflictingBooking: b,
      conflictingReservation: isReservation ? b : null,
      earlyRetainedBlock: isEarlyRetained ? b : baseResult.earlyRetainedBlock,
      pendingReleaseBlock: isPendingRelease ? b : baseResult.pendingReleaseBlock,
      inventoryReleased: false,
      blockedInterval: overlapping.interval,
      availabilityReason: reason,
    };
  }

  // Same-day housekeeping readiness guard (opt-in for immediate check-in or booking)
  if (options.requireCleanForSameDay && isSameDayRequest && room.housekeeping !== 'Clean') {
    return {
      ...baseResult,
      availableForRequestedDates: false,
      sameDayReady: false,
      availabilityReason: `Room requires ${room.housekeeping === 'Needs Cleaning' ? 'housekeeping cleaning' : 'inspection'} before same-day check-in.`,
    };
  }

  if (isSameDayRequest && room.housekeeping !== 'Clean') {
    return {
      ...baseResult,
      availableForRequestedDates: true,
      sameDayReady: false,
      availabilityReason: nextReservation
        ? `Available (${room.housekeeping}) · Next reservation ${nextReservation.reference} on ${nextReservation.checkInDate}`
        : `Available for booking (${room.housekeeping} before check-in)`,
    };
  }

  if (nextReservation) {
    return {
      ...baseResult,
      availableForRequestedDates: true,
      availabilityReason: `Available for selected dates · Next reservation ${nextReservation.reference} (${nextReservation.checkInDate} → ${nextReservation.checkOutDate})`,
    };
  }

  return baseResult;
}

export interface RoomOperationalSnapshot {
  room: PmsRoomRecord;
  displayStatus: PmsRoomStatus;
  currentOccupancyLabel: RoomOccupancyLabel;
  operationalReadiness: RoomOperationalReadiness;
  currentStay: PmsBookingRecord | null;
  arrivingToday: PmsBookingRecord | null;
  upcomingReservations: PmsBookingRecord[];
  earliestNextReservation: PmsBookingRecord | null;
  earlyRetainedBookings: PmsBookingRecord[];
  pendingReleaseBookings: PmsBookingRecord[];
  releasedHistoryBookings: PmsBookingRecord[];
  pastBookings: PmsBookingRecord[];
  activeMaintenanceNote: string;
  isOverdueCheckout: boolean;
  overdueConflictWithUpcoming: boolean;
  overdueConflictBooking: PmsBookingRecord | null;
  holdState: 'none' | 'active' | 'expiring_soon' | 'expired';
  elapsedNights: number;
  remainingNights: number;
  upcomingReservedNights: number;
  occupiedOrReservedToday: boolean;
}

export function getRoomOperationalSnapshot(options: {
  room: PmsRoomRecord;
  bookings: PmsBookingRecord[];
  todayIso?: string;
  nowMinutesOfDay?: number;
  checkOutTime?: string;
  nowMs?: number;
}): RoomOperationalSnapshot {
  const nowMs = options.nowMs ?? Date.now();
  const parts = getKolkataDateParts(nowMs);
  const todayIso = options.todayIso || parts.isoDate;
  const nowMinutesOfDay = options.nowMinutesOfDay ?? parts.minutesOfDay;
  const checkOutCutoffMinutes = parseHotelClockMinutes(options.checkOutTime, 11 * 60 + 30);

  const roomBookings = options.bookings.filter((b) =>
    b.roomNumbers.includes(options.room.roomNumber)
  );

  // Authoritative CURRENT STAY exists ONLY when a guest is physically Checked In.
  const currentStay =
    roomBookings
      .filter((b) => b.status === 'Checked In')
      .sort((a, b) => compareStringsAsc(a.checkInDate, b.checkInDate))[0] || null;

  const isOverdueCheckout = Boolean(
    currentStay &&
      (todayIso > currentStay.checkOutDate ||
        (todayIso === currentStay.checkOutDate && nowMinutesOfDay > checkOutCutoffMinutes))
  );

  const activeReservations = roomBookings
    .filter(
      (b) =>
        (b.status === 'Pending' || b.status === 'Reserved' || b.status === 'Confirmed') &&
        !isBookingHoldExpired(b, nowMs)
    )
    .sort((a, b) => compareStringsAsc(a.checkInDate, b.checkInDate));

  // A reservation starting on or before today (with checkout > today) is an active today arrival.
  const arrivingToday =
    !currentStay
      ? activeReservations.find((b) => b.checkInDate <= todayIso && b.checkOutDate > todayIso) || null
      : null;

  const upcomingReservations = activeReservations.filter(
    (b) => b.id !== arrivingToday?.id && b.checkOutDate > todayIso
  );
  const earliestNextReservation = upcomingReservations[0] || null;

  const earlyRetainedBookings = roomBookings
    .filter(
      (b) =>
        b.status === 'Checked Out' &&
        b.earlyCheckOut === true &&
        b.earlyCheckOutReleasedRemaining === false &&
        b.checkOutDate > todayIso
    )
    .sort((a, b) => compareStringsAsc(a.checkOutDate, b.checkOutDate));

  const pendingReleaseBookings = earlyRetainedBookings.filter(
    (b) => b.earlyCheckOutPendingRelease === true
  );

  const releasedHistoryBookings = roomBookings
    .filter(
      (b) =>
        b.status === 'Checked Out' &&
        b.earlyCheckOut === true &&
        b.earlyCheckOutReleasedRemaining === true
    )
    .sort((a, b) =>
      compareTimestampsDesc(
        a.inventoryReleasedAt || a.checkedOutAt || a.checkOutDate,
        b.inventoryReleasedAt || b.checkedOutAt || b.checkOutDate
      )
    );

  const overdueConflictBooking =
    currentStay && isOverdueCheckout
      ? activeReservations.find((b) => b.checkInDate <= todayIso) || null
      : null;

  const pastBookings = roomBookings
    .filter((b) => b.status === 'Checked Out' || b.status === 'Cancelled')
    .sort((a, b) =>
      compareTimestampsDesc(
        a.checkedOutAt || a.checkOutDate || a.createdAt,
        b.checkedOutAt || b.checkOutDate || b.createdAt
      )
    );

  const operationalReadiness: RoomOperationalReadiness =
    options.room.status === 'Maintenance'
      ? 'Maintenance'
      : options.room.housekeeping === 'Needs Cleaning'
        ? 'Needs Cleaning'
        : options.room.housekeeping === 'Inspecting'
          ? 'Inspecting'
          : 'Ready';

  const currentOccupancyLabel: RoomOccupancyLabel =
    options.room.status === 'Maintenance'
      ? 'Maintenance'
      : currentStay
        ? 'Occupied'
        : arrivingToday
          ? 'Arriving Today'
          : 'Vacant';

  let displayStatus: PmsRoomStatus = 'Available';
  if (options.room.status === 'Maintenance') {
    displayStatus = 'Maintenance';
  } else if (currentStay) {
    displayStatus = 'Occupied';
  } else if (options.room.status === 'Housekeeping' || options.room.housekeeping === 'Needs Cleaning') {
    displayStatus = 'Housekeeping';
  } else if (arrivingToday || earlyRetainedBookings.length > 0) {
    // Surface retained early-CO blocks explicitly instead of silently saying Available!
    displayStatus = 'Reserved';
  } else {
    displayStatus = 'Available';
  }

  const holdTarget = arrivingToday || (displayStatus === 'Reserved' && !earlyRetainedBookings.length ? options.room : null);
  const holdState = holdTarget
    ? getHoldExpiryState(holdTarget.holdUntilDate, holdTarget.holdUntilTime, nowMs)
    : 'none';

  const elapsedNights = currentStay
    ? Math.max(
        0,
        Math.min(
          calculateNights(currentStay.checkInDate, currentStay.checkOutDate),
          todayIso > currentStay.checkInDate
            ? calculateNights(currentStay.checkInDate, todayIso)
            : 0
        )
      )
    : 0;
  const remainingNights = currentStay
    ? currentStay.checkOutDate > todayIso
      ? calculateNights(todayIso, currentStay.checkOutDate)
      : 0
    : 0;

  const upcomingReservedNights = upcomingReservations.reduce(
    (sum, b) => sum + calculateNights(b.checkInDate, b.checkOutDate),
    0
  );

  return {
    room: options.room,
    displayStatus,
    currentOccupancyLabel,
    operationalReadiness,
    currentStay,
    arrivingToday,
    upcomingReservations,
    earliestNextReservation,
    earlyRetainedBookings,
    pendingReleaseBookings,
    releasedHistoryBookings,
    pastBookings,
    activeMaintenanceNote: options.room.status === 'Maintenance' ? options.room.notes || '' : '',
    isOverdueCheckout,
    overdueConflictWithUpcoming: Boolean(overdueConflictBooking),
    overdueConflictBooking,
    holdState,
    elapsedNights,
    remainingNights,
    upcomingReservedNights,
    occupiedOrReservedToday: Boolean(currentStay || arrivingToday || earlyRetainedBookings.length > 0),
  };
}

export interface RoomTimelineDayCell {
  dateIso: string;
  isToday: boolean;
  isPast: boolean;
  state:
    | 'free'
    | 'occupied'
    | 'reserved'
    | 'past_stay'
    | 'overdue_conflict'
    | 'maintenance'
    | 'early_retained'
    | 'pending_release'
    | 'released_early_co';
  booking: PmsBookingRecord | null;
  secondaryBooking?: PmsBookingRecord | null;
}

export function buildRoomTimelineDays(options: {
  snapshot: RoomOperationalSnapshot;
  roomBookings: PmsBookingRecord[];
  startDateIso: string;
  daysCount: number;
  todayIso?: string;
}): RoomTimelineDayCell[] {
  const todayIso = options.todayIso || getKolkataTodayIso();
  const { snapshot, roomBookings, startDateIso, daysCount } = options;
  const cells: RoomTimelineDayCell[] = [];

  for (let i = 0; i < daysCount; i += 1) {
    const dateIso = addKolkataDaysIso(i, startDateIso);
    const isToday = dateIso === todayIso;
    const isPast = dateIso < todayIso;

    if (snapshot.room.status === 'Maintenance' && !isPast) {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: 'maintenance',
        booking: null,
      });
      continue;
    }

    const activeStayCovers =
      snapshot.currentStay &&
      dateIso >= snapshot.currentStay.checkInDate &&
      (dateIso < snapshot.currentStay.checkOutDate ||
        (snapshot.isOverdueCheckout && dateIso === todayIso))
        ? snapshot.currentStay
        : null;

    const futureBookingCovers =
      roomBookings.find(
        (b) =>
          (b.status === 'Pending' || b.status === 'Reserved' || b.status === 'Confirmed') &&
          !isBookingHoldExpired(b) &&
          dateIso >= b.checkInDate &&
          dateIso < b.checkOutDate
      ) || null;

    const earlyRetainedCovers =
      !isPast &&
      (roomBookings.find(
        (b) =>
          b.status === 'Checked Out' &&
          b.earlyCheckOut === true &&
          b.earlyCheckOutReleasedRemaining === false &&
          dateIso >= (b.checkInDate > todayIso ? b.checkInDate : todayIso) &&
          dateIso < b.checkOutDate
      ) || null);

    const releasedEarlyCoCovers =
      !isPast &&
      (roomBookings.find(
        (b) =>
          b.status === 'Checked Out' &&
          b.earlyCheckOut === true &&
          b.earlyCheckOutReleasedRemaining === true &&
          dateIso >=
            ((b.actualCheckOutDate || todayIso) > b.checkInDate
              ? b.actualCheckOutDate || todayIso
              : b.checkInDate) &&
          dateIso < b.checkOutDate
      ) || null);

    const pastBookingCovers =
      roomBookings.find(
        (b) =>
          b.status === 'Checked Out' &&
          dateIso >= b.checkInDate &&
          dateIso < (b.earlyCheckOut && b.actualCheckOutDate ? b.actualCheckOutDate : b.checkOutDate) &&
          !(b.earlyCheckOut === true && b.earlyCheckOutReleasedRemaining === false && !isPast)
      ) || null;

    if (activeStayCovers && futureBookingCovers && isToday) {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: 'overdue_conflict',
        booking: activeStayCovers,
        secondaryBooking: futureBookingCovers,
      });
    } else if (activeStayCovers) {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: isPast ? 'past_stay' : 'occupied',
        booking: activeStayCovers,
      });
    } else if (futureBookingCovers) {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: 'reserved',
        booking: futureBookingCovers,
      });
    } else if (earlyRetainedCovers) {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: earlyRetainedCovers.earlyCheckOutPendingRelease ? 'pending_release' : 'early_retained',
        booking: earlyRetainedCovers,
      });
    } else if (pastBookingCovers) {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: 'past_stay',
        booking: pastBookingCovers,
      });
    } else if (releasedEarlyCoCovers) {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: 'released_early_co',
        booking: releasedEarlyCoCovers,
      });
    } else {
      cells.push({
        dateIso,
        isToday,
        isPast,
        state: 'free',
        booking: null,
      });
    }
  }

  return cells;
}

export function computeBookingFinancials(params: {
  checkInDate: string;
  checkOutDate: string;
  roomCount: number;
  nightlyRate: number;
  extraCharges?: PmsExtraCharge[];
  extraChargesAmountOverride?: number;
  discountAmount?: number;
  payments?: PmsPaymentEntry[];
  paidAmountOverride?: number;
}) {
  const nights = calculateNights(params.checkInDate, params.checkOutDate);
  const roomsUsed = Math.max(1, params.roomCount);
  const nightlyRate = Math.max(0, Number(params.nightlyRate) || 0);
  const baseAmount = nights * nightlyRate * roomsUsed;

  const extraChargesAmount = params.extraCharges
    ? params.extraCharges.reduce((sum, c) => sum + Math.max(0, Number(c.amount) || 0), 0)
    : Math.max(0, Number(params.extraChargesAmountOverride) || 0);

  const discountAmount = Math.max(0, Number(params.discountAmount) || 0);
  const totalAmount = Math.max(0, baseAmount + extraChargesAmount - discountAmount);

  let grossCollected = 0;
  let totalRefunded = 0;
  if (params.payments) {
    for (const p of params.payments) {
      const amt = Math.max(0, Number(p.amount) || 0);
      if (p.kind === 'Refund') {
        totalRefunded += amt;
      } else {
        grossCollected += amt;
      }
    }
  } else {
    grossCollected = Math.max(0, Number(params.paidAmountOverride) || 0);
  }

  const paidAmount = Math.max(0, grossCollected - totalRefunded);
  const balanceAmount = Math.max(0, totalAmount - paidAmount);

  let paymentStatus: 'Unpaid' | 'Partial' | 'Paid' | 'Refunded';
  if (totalRefunded > 0 && paidAmount === 0) {
    paymentStatus = 'Refunded';
  } else if (totalAmount === 0 || paidAmount >= totalAmount) {
    paymentStatus = paidAmount > 0 ? 'Paid' : 'Unpaid';
  } else if (paidAmount > 0) {
    paymentStatus = 'Partial';
  } else {
    paymentStatus = 'Unpaid';
  }

  const folioPaymentStatus: 'Unpaid' | 'Partial' | 'Paid' =
    paymentStatus === 'Refunded' ? 'Unpaid' : paymentStatus;

  return {
    nights,
    nightlyRate,
    baseAmount,
    extraChargesAmount,
    discountAmount,
    totalAmount,
    paidAmount,
    totalRefunded,
    balanceAmount,
    paymentStatus,
    folioPaymentStatus,
  };
}

export function findRoomConflicts(options: {
  rooms: PmsRoomRecord[];
  bookings: PmsBookingRecord[];
  requestedRooms: string[];
  checkInDate: string;
  checkOutDate: string;
  excludeBookingId?: string;
  todayIso?: string;
  nowMs?: number;
  requireCleanForSameDay?: boolean;
}): string[] {
  const {
    rooms,
    bookings,
    requestedRooms,
    checkInDate,
    checkOutDate,
    excludeBookingId,
    nowMs = Date.now(),
    todayIso = getKolkataTodayIso(nowMs),
    requireCleanForSameDay = false,
  } = options;
  const conflicts: string[] = [];

  for (const roomNo of requestedRooms) {
    const roomDoc = rooms.find((r) => r.roomNumber === roomNo);
    if (!roomDoc) {
      conflicts.push(
        `Room ${roomNo} is not part of the active 40-room property inventory.`
      );
      continue;
    }

    const avail = getRoomAvailability({
      room: roomDoc,
      bookings,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      asOf: todayIso,
      nowMs,
      excludeBookingId,
      requireCleanForSameDay,
    });

    if (!avail.availableForRequestedDates) {
      conflicts.push(`Room ${roomNo} is unavailable: ${avail.availabilityReason}`);
    }
  }

  return conflicts;
}

export function findAvailableRoomsForDates(options: {
  rooms: PmsRoomRecord[];
  bookings: PmsBookingRecord[];
  checkInDate: string;
  checkOutDate: string;
  preferredFloors?: number[];
  excludeBookingId?: string;
  todayIso?: string;
  nowMs?: number;
  requireCleanForSameDay?: boolean;
}): PmsRoomRecord[] {
  const {
    rooms,
    bookings,
    checkInDate,
    checkOutDate,
    preferredFloors,
    excludeBookingId,
    nowMs = Date.now(),
    todayIso = getKolkataTodayIso(nowMs),
    requireCleanForSameDay = false,
  } = options;
  const preferredSet = new Set(preferredFloors || []);

  const available = rooms.filter((r) =>
    getRoomAvailability({
      room: r,
      bookings,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      asOf: todayIso,
      nowMs,
      excludeBookingId,
      requireCleanForSameDay,
    }).availableForRequestedDates
  );

  return available.sort((a, b) => {
    const aPref = preferredSet.has(a.floor) ? 0 : 1;
    const bPref = preferredSet.has(b.floor) ? 0 : 1;
    if (aPref !== bPref) return aPref - bPref;
    const aClean = a.housekeeping === 'Clean' ? 0 : 1;
    const bClean = b.housekeeping === 'Clean' ? 0 : 1;
    if (aClean !== bClean) return aClean - bClean;
    return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
  });
}

export async function initializeRoomsInFirestore(
  rooms: PmsRoomRecord[],
  actorEmail: string,
  actorRole: StaffRole
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Cloud Admin sign-in is required to initialize rooms in Firestore.');
  }
  const uid = auth.currentUser.uid;
  const batch = writeBatch(db);
  for (const room of rooms) {
    const validatedRoom = validatePmsRoomInput(room, uid);
    batch.set(doc(db, 'pms_rooms', room.id), {
      ...validatedRoom,
      updatedAt: serverTimestamp(),
    });
    const hkId = `hk-room-${room.roomNumber}`;
    batch.set(doc(db, 'pms_housekeeping', hkId), {
      ...buildValidatedHousekeepingRecord(
        {
          id: hkId,
          roomNumber: room.roomNumber,
          floor: room.floor,
          roomStatus: room.status,
          housekeepingStatus: room.housekeeping,
          notes: room.notes || '',
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  await recordAuditLog({
    action: 'pms_initialize_rooms',
    entityType: 'room',
    entityId: 'all-40-rooms',
    newSummary: `Initialized ${rooms.length} canonical hotel rooms + housekeeping states`,
    actorEmail,
    actorRole,
  });
}

export async function initializeMissingRoomsOnlyInFirestore(options: {
  existingRooms: PmsRoomRecord[];
  defaultTariff?: number;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<number> {
  const { existingRooms, defaultTariff = 2200, actorEmail, actorRole } = options;
  if (!auth.currentUser) {
    throw new Error('Cloud Admin sign-in is required to sync missing rooms.');
  }
  const existingSet = new Set(existingRooms.map((r) => r.roomNumber));
  const canonical = buildCanonical40Rooms(defaultTariff);
  const missing = canonical.filter((r) => !existingSet.has(r.roomNumber));
  if (missing.length === 0) return 0;

  const uid = auth.currentUser.uid;
  const batch = writeBatch(db);
  for (const room of missing) {
    const validatedRoom = validatePmsRoomInput(room, uid);
    batch.set(doc(db, 'pms_rooms', room.id), {
      ...validatedRoom,
      updatedAt: serverTimestamp(),
    });
    const hkId = `hk-room-${room.roomNumber}`;
    batch.set(doc(db, 'pms_housekeeping', hkId), {
      ...buildValidatedHousekeepingRecord(
        {
          id: hkId,
          roomNumber: room.roomNumber,
          floor: room.floor,
          roomStatus: room.status,
          housekeepingStatus: room.housekeeping,
          notes: room.notes || '',
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  await recordAuditLog({
    action: 'pms_sync_missing_rooms',
    entityType: 'room',
    entityId: 'missing-rooms',
    newSummary: `Added ${missing.length} missing room(s): ${missing.map((m) => m.roomNumber).join(', ')}`,
    actorEmail,
    actorRole,
  });
  return missing.length;
}

export async function updateRoomOperationalState(options: {
  room: PmsRoomRecord;
  nextStatus: PmsRoomStatus;
  nextHousekeeping: PmsHousekeepingStatus;
  nextTariff?: number;
  nextNotes?: string;
  activeBookings: PmsBookingRecord[];
  pendingReleaseBookings?: PmsBookingRecord[];
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<{ releasedBookingRefs: string[] }> {
  const {
    room,
    nextStatus,
    nextHousekeeping,
    nextTariff,
    nextNotes,
    activeBookings,
    pendingReleaseBookings = [],
    actorEmail,
    actorRole,
  } = options;

  if (!auth.currentUser) {
    throw new Error('Cloud sign-in is required to update room status.');
  }

  const nowIso = new Date().toISOString();
  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());
  const activeStayForRoom = activeBookings.find(
    (b) =>
      b.roomNumbers.includes(room.roomNumber) &&
      (b.status === 'Checked In' ||
        ((b.status === 'Reserved' || b.status === 'Confirmed') &&
          !isBookingHoldExpired(b) &&
          b.checkInDate <= todayIso &&
          b.checkOutDate > todayIso))
  );

  if (nextStatus === 'Available' && activeStayForRoom) {
    throw new Error(
      `Room ${room.roomNumber} cannot be marked Available while active stay ${activeStayForRoom.reference} (${activeStayForRoom.status}) covers today. Perform Check-Out or Cancellation first.`
    );
  }

  const canApplyBookingRelease =
    nextHousekeeping === 'Clean' &&
    actorRole !== 'housekeeping' &&
    actorRole !== 'editor';
  const candidateReleases = canApplyBookingRelease
    ? pendingReleaseBookings.filter(
        (b) =>
          b.roomNumbers.includes(room.roomNumber) &&
          b.status === 'Checked Out' &&
          b.earlyCheckOut === true &&
          b.earlyCheckOutReleasedRemaining === false &&
          b.earlyCheckOutPendingRelease === true &&
          b.checkOutDate > todayIso
      )
    : [];

  const releasedBookingRefs: string[] = [];

  try {
    const uid = auth.currentUser.uid;
    const hkId = `hk-room-${room.roomNumber}`;
    await runTransaction(db, async (tx) => {
      // Phase 1: ALL reads before ANY writes
      const ref = doc(db, 'pms_rooms', room.id);
      const snap = await tx.get(ref);
      const current = snap.exists() ? (snap.data() as Partial<PmsRoomRecord>) : room;

      const releasePlans: Array<{
        booking: PmsBookingRecord;
        lockSnaps: Array<{ lockId: string; stayDate: string; bookingId?: string }>;
      }> = [];

      for (const relBooking of candidateReleases) {
        const bSnap = await tx.get(doc(db, 'pms_bookings', relBooking.id));
        const liveB = bSnap.exists()
          ? ({ id: relBooking.id, ...(bSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
          : relBooking;
        if (
          liveB.status !== 'Checked Out' ||
          !liveB.earlyCheckOut ||
          liveB.earlyCheckOutReleasedRemaining === true ||
          !liveB.earlyCheckOutPendingRelease
        ) {
          continue;
        }
        const remDates = enumerateStayDates(liveB.checkInDate, liveB.checkOutDate, 45).filter(
          (d) => d >= todayIso
        );
        const lockSnaps = await Promise.all(
          remDates.map(async (stayDate) => {
            const lockId = sanitizeFirestoreId(`lock-${room.roomNumber}-${stayDate}`, 'lock');
            const lSnap = await tx.get(doc(db, 'pms_room_assignments', lockId));
            return {
              lockId,
              stayDate,
              bookingId: lSnap.exists()
                ? ((lSnap.data() as { bookingId?: string }).bookingId || undefined)
                : undefined,
            };
          })
        );
        releasePlans.push({ booking: liveB, lockSnaps });
      }

      const hkPayload = buildValidatedHousekeepingRecord(
        {
          id: hkId,
          roomNumber: room.roomNumber,
          floor: room.floor,
          roomStatus: nextStatus,
          housekeepingStatus: nextHousekeeping,
          ...(nextHousekeeping === 'Clean' ? { lastCleanedAt: nowIso } : {}),
          notes: typeof nextNotes === 'string' ? nextNotes.slice(0, 300) : current.notes || '',
        },
        uid
      );

      // Phase 2: ALL writes
      if (actorRole === 'housekeeping' && snap.exists()) {
        tx.update(ref, {
          status: nextStatus,
          housekeeping: nextHousekeeping,
          notes: typeof nextNotes === 'string' ? nextNotes.slice(0, 300) : current.notes || '',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'pms_housekeeping', hkId), {
          ...hkPayload,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const payload = validatePmsRoomInput(
        {
          ...room,
          status: nextStatus,
          housekeeping: nextHousekeeping,
          tariff: typeof nextTariff === 'number' ? nextTariff : Number(current.tariff ?? room.tariff),
          currentGuestName:
            nextStatus === 'Available' || nextStatus === 'Housekeeping' || nextStatus === 'Maintenance'
              ? ''
              : current.currentGuestName || '',
          currentBookingId:
            nextStatus === 'Available' || nextStatus === 'Housekeeping' || nextStatus === 'Maintenance'
              ? ''
              : current.currentBookingId || '',
          holdUntilDate: nextStatus === 'Reserved' ? current.holdUntilDate || '' : '',
          holdUntilTime: nextStatus === 'Reserved' ? current.holdUntilTime || '' : '',
          notes: typeof nextNotes === 'string' ? nextNotes.slice(0, 300) : current.notes || '',
        },
        uid
      );

      tx.set(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'pms_housekeeping', hkId), {
        ...hkPayload,
        updatedAt: serverTimestamp(),
      });

      // Apply pre-authorized early-checkout inventory releases upon housekeeping Clean
      for (const plan of releasePlans) {
        tx.update(
          doc(db, 'pms_bookings', plan.booking.id),
          stripUndefinedDeep({
            earlyCheckOutReleasedRemaining: true,
            earlyCheckOutPendingRelease: false,
            inventoryReleasedAt: nowIso,
            inventoryReleasedBy: actorEmail,
            inventoryReleaseReason: `Released on housekeeping completion (Room ${room.roomNumber} marked Clean)`,
            updatedAt: nowIso,
          })
        );
        for (const item of plan.lockSnaps) {
          if (item.bookingId && item.bookingId !== plan.booking.id) continue;
          tx.set(doc(db, 'pms_room_assignments', item.lockId), {
            ...buildValidatedRoomAssignment(
              {
                id: item.lockId,
                bookingId: plan.booking.id,
                bookingReference: plan.booking.reference,
                roomNumber: room.roomNumber,
                floor: room.floor,
                guestName: plan.booking.guestName,
                checkInDate: item.stayDate,
                checkOutDate: item.stayDate,
                status: 'Released',
                nightlyRate: plan.booking.nightlyRate,
                assignedAt: toIsoTimestampString(plan.booking.createdAt) || nowIso,
                releasedAt: nowIso,
              },
              uid
            ),
            updatedAt: serverTimestamp(),
          });
        }
        releasedBookingRefs.push(plan.booking.reference);
      }
    });

    await recordAuditLog({
      action:
        releasedBookingRefs.length > 0
          ? 'room_cleaned_and_inventory_released'
          : 'room_status_updated',
      entityType: 'room',
      entityId: room.id,
      reference: `Room ${room.roomNumber}`,
      oldSummary: `${room.status} / ${room.housekeeping}`,
      newSummary: `${nextStatus} / ${nextHousekeeping}${
        releasedBookingRefs.length > 0
          ? ` · Auto-released early-CO inventory: ${releasedBookingRefs.join(', ')}`
          : ''
      }`,
      actorEmail,
      actorRole,
    });

    return { releasedBookingRefs };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Firestore')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `pms_rooms/${room.id}`);
  }
  return { releasedBookingRefs };
}

export class PmsTransactionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PmsTransactionValidationError';
  }
}

export function formatStaffPmsError(
  err: unknown,
  fallback = 'Booking could not be saved. No changes were committed.'
): string {
  if (!(err instanceof Error)) return fallback;
  let rawMessage = err.message || '';
  if (rawMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        rawMessage = parsed.error.trim();
      }
    } catch {
      // Keep original error message if not valid JSON
    }
  }
  const lower = rawMessage.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Firestore denied write permission. Verify you are signed in with the verified Google Owner/Manager account and that deployed security rules match this action.';
  }
  if (lower.includes('unavailable') && (lower.includes('offline') || lower.includes('network') || lower.includes('client is offline'))) {
    return 'The database connection was interrupted. Please verify the booking before retrying.';
  }
  if (lower.includes('aborted') || lower.includes('failed-precondition') || lower.includes('deadline-exceeded')) {
    return 'The database transaction was interrupted by a concurrent update. Please review room availability and retry.';
  }
  if (lower.includes('require') && lower.includes('reads to be executed before all writes')) {
    return 'Booking could not be saved due to a transaction conflict. No changes were committed.';
  }
  return rawMessage || fallback;
}

const CANONICAL_ROOM_NUMBER_SET = new Set(
  buildCanonical40Rooms().map((r) => r.roomNumber)
);

export interface TransactionSnapshotLike {
  exists(): boolean;
  data(): unknown;
}

export interface BookingTransactionAdapter {
  getBooking(bookingId: string): Promise<TransactionSnapshotLike>;
  getEnquiry(enquiryId: string): Promise<TransactionSnapshotLike>;
  getHold(holdId: string): Promise<TransactionSnapshotLike>;
  getRoom(roomNo: string): Promise<TransactionSnapshotLike>;
  getLockOrAssignment(docId: string): Promise<TransactionSnapshotLike>;
  setBooking(bookingId: string, data: Record<string, unknown>): void;
  setFolio(folioId: string, data: Record<string, unknown>): void;
  setPayment(payId: string, data: Record<string, unknown>): void;
  setHold(holdId: string, data: Record<string, unknown>): void;
  setRoomAssignment(docId: string, data: Record<string, unknown>): void;
  setRoom(roomNo: string, data: Record<string, unknown>): void;
  setHousekeeping(hkId: string, data: Record<string, unknown>): void;
  updateEnquiryConverted(enquiryId: string, data: Record<string, unknown>): void;
}

export type BookingTransactionReader = Pick<
  BookingTransactionAdapter,
  'getBooking' | 'getEnquiry' | 'getHold' | 'getRoom' | 'getLockOrAssignment'
>;

export type BookingTransactionWriter = Pick<
  BookingTransactionAdapter,
  | 'setBooking'
  | 'setFolio'
  | 'setPayment'
  | 'setHold'
  | 'setRoomAssignment'
  | 'setRoom'
  | 'setHousekeeping'
  | 'updateEnquiryConverted'
>;

interface LockDocSummary {
  bookingId?: string;
  bookingReference?: string;
  guestName?: string;
  status?: string;
}

interface BookingTransactionReadState {
  targetBookingExists: boolean;
  targetBookingData: Partial<PmsBookingRecord> | null;
  enquiryExists: boolean;
  enquiryData: {
    enquiryType?: string;
    stayPurpose?: string;
    sourcePage?: string;
    status?: string;
    workflowStatus?: string;
    isClosed?: boolean;
    conversionStatus?: string;
    linkedBookingId?: string;
    linkedBookingRef?: string;
    convertedBookingId?: string;
    convertedBookingReference?: string;
  } | null;
  holdExists: boolean;
  roomSnaps: Map<string, PmsRoomRecord | null>;
  desiredLockSnaps: Map<string, LockDocSummary | null>;
  obsoleteLockSnaps: Map<string, { bookingId?: string; roomNumber?: string } | null>;
  liveConflictBookings: Map<string, PmsBookingRecord | null>;
}

/**
 * STAGE 1 — READ ONLY.
 * Executes all transaction reads in deterministic waves before ANY write begins.
 */
async function readBookingTransactionState(
  reader: BookingTransactionReader,
  params: {
    validatedBooking: PmsBookingRecord;
    allInvolvedRoomNos: string[];
    sourceEnquiryId?: string;
    holdId: string;
    desiredLockPairs: Map<string, { roomNo: string; stayDate: string }>;
    obsoleteLockIds: Array<{ lockId: string; roomNo: string }>;
  }
): Promise<BookingTransactionReadState> {
  const {
    validatedBooking,
    allInvolvedRoomNos,
    sourceEnquiryId,
    holdId,
    desiredLockPairs,
    obsoleteLockIds,
  } = params;

  const [targetBookingSnap, enqSnap, holdSnap, roomSnapEntries, desiredLockEntries, obsoleteLockEntries] =
    await Promise.all([
      reader.getBooking(validatedBooking.id),
      sourceEnquiryId ? reader.getEnquiry(sourceEnquiryId) : Promise.resolve(null),
      reader.getHold(holdId),
      Promise.all(
        allInvolvedRoomNos.map(async (roomNo) => ({
          roomNo,
          snap: await reader.getRoom(roomNo),
        }))
      ),
      isActiveOccupancyStatus(validatedBooking.status)
        ? Promise.all(
            Array.from(desiredLockPairs.keys()).map(async (lockId) => ({
              lockId,
              snap: await reader.getLockOrAssignment(lockId),
            }))
          )
        : Promise.resolve([]),
      Promise.all(
        obsoleteLockIds.map(async (item) => ({
          lockId: item.lockId,
          snap: await reader.getLockOrAssignment(item.lockId),
        }))
      ),
    ]);

  const roomSnaps = new Map<string, PmsRoomRecord | null>();
  for (const entry of roomSnapEntries) {
    roomSnaps.set(
      entry.roomNo,
      entry.snap.exists() ? (entry.snap.data() as PmsRoomRecord) : null
    );
  }

  const desiredLockSnaps = new Map<string, LockDocSummary | null>();
  for (const entry of desiredLockEntries) {
    desiredLockSnaps.set(
      entry.lockId,
      entry.snap.exists() ? (entry.snap.data() as LockDocSummary) : null
    );
  }

  const obsoleteLockSnaps = new Map<
    string,
    { bookingId?: string; roomNumber?: string } | null
  >();
  for (const entry of obsoleteLockEntries) {
    obsoleteLockSnaps.set(
      entry.lockId,
      entry.snap.exists()
        ? (entry.snap.data() as { bookingId?: string; roomNumber?: string })
        : null
    );
  }

  // Wave 2 of reads (still BEFORE any writes): read any referenced live bookings for authoritative overlap/expiry checks
  const otherBookingIds = new Set<string>();
  for (const roomData of roomSnaps.values()) {
    if (
      roomData?.currentBookingId &&
      roomData.currentBookingId !== validatedBooking.id
    ) {
      otherBookingIds.add(roomData.currentBookingId);
    }
  }
  for (const lockData of desiredLockSnaps.values()) {
    if (lockData?.bookingId && lockData.bookingId !== validatedBooking.id) {
      otherBookingIds.add(lockData.bookingId);
    }
  }

  const liveConflictBookings = new Map<string, PmsBookingRecord | null>();
  if (otherBookingIds.size > 0) {
    const otherBookingEntries = await Promise.all(
      Array.from(otherBookingIds).map(async (otherId) => ({
        otherId,
        snap: await reader.getBooking(otherId),
      }))
    );
    for (const entry of otherBookingEntries) {
      liveConflictBookings.set(
        entry.otherId,
        entry.snap.exists()
          ? ({ id: entry.otherId, ...(entry.snap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
          : null
      );
    }
  }

  return {
    targetBookingExists: targetBookingSnap.exists(),
    targetBookingData: targetBookingSnap.exists()
      ? (targetBookingSnap.data() as Partial<PmsBookingRecord>)
      : null,
    enquiryExists: Boolean(enqSnap && enqSnap.exists()),
    enquiryData:
      enqSnap && enqSnap.exists()
        ? (enqSnap.data() as BookingTransactionReadState['enquiryData'])
        : null,
    holdExists: holdSnap.exists(),
    roomSnaps,
    desiredLockSnaps,
    obsoleteLockSnaps,
    liveConflictBookings,
  };
}

/**
 * STAGE 2 — PURE VALIDATION.
 * Takes ONLY already-read state; receives no database/transaction handle so reads are impossible.
 */
function validateBookingTransactionState(
  reads: BookingTransactionReadState,
  params: {
    validatedBooking: PmsBookingRecord;
    existingBooking?: PmsBookingRecord | null;
    allRooms: PmsRoomRecord[];
    allBookings: PmsBookingRecord[];
    sourceEnquiryId?: string;
    desiredLockPairs: Map<string, { roomNo: string; stayDate: string }>;
    todayIso: string;
  }
): { outcome: 'idempotent_noop' | 'commit' } {
  const {
    validatedBooking,
    existingBooking,
    allRooms,
    allBookings,
    sourceEnquiryId,
    desiredLockPairs,
    todayIso,
  } = params;

  if (!validatedBooking.checkInDate || !validatedBooking.checkOutDate) {
    throw new PmsTransactionValidationError('Check-in and check-out dates are required.');
  }
  if (validatedBooking.checkOutDate <= validatedBooking.checkInDate) {
    throw new PmsTransactionValidationError('Check-out date must be after check-in date.');
  }
  if ((validatedBooking.adults ?? 1) < 1 || (validatedBooking.children ?? 0) < 0) {
    throw new PmsTransactionValidationError('Guest count must include at least 1 adult.');
  }
  if (validatedBooking.roomNumbers.length > 40) {
    throw new PmsTransactionValidationError('Cannot assign more than 40 rooms to a booking.');
  }

  // Enquiry conversion guards & idempotent retry detection
  if (sourceEnquiryId) {
    if (!reads.enquiryExists) {
      throw new PmsTransactionValidationError('The original enquiry could not be found.');
    }

    const enqStatus = reads.enquiryData?.status;
    const enqLinkedId =
      reads.enquiryData?.convertedBookingId || reads.enquiryData?.linkedBookingId;
    const enqLinkedRef =
      reads.enquiryData?.convertedBookingReference || reads.enquiryData?.linkedBookingRef;
    const alreadyConverted =
      enqStatus === 'converted' ||
      reads.enquiryData?.conversionStatus === 'converted_to_pms_booking';

    if (
      alreadyConverted &&
      enqLinkedId === validatedBooking.id &&
      reads.targetBookingExists &&
      reads.targetBookingData?.sourceEnquiryId === sourceEnquiryId
    ) {
      return { outcome: 'idempotent_noop' };
    }

    if (
      alreadyConverted ||
      (enqLinkedId && enqLinkedId !== validatedBooking.id)
    ) {
      throw new PmsTransactionValidationError(
        enqLinkedRef || enqLinkedId
          ? `This enquiry has already been converted (${enqLinkedRef || enqLinkedId}).`
          : 'This enquiry has already been converted.'
      );
    }

    const eligibility = getEnquiryPmsEligibility(reads.enquiryData);
    if (!eligibility.eligible) {
      throw new PmsTransactionValidationError(eligibility.reason);
    }
  }

  // Duplicate booking guard on new bookings
  if (!existingBooking && reads.targetBookingExists) {
    if (
      sourceEnquiryId &&
      reads.targetBookingData?.sourceEnquiryId === sourceEnquiryId &&
      reads.enquiryData?.status === 'converted'
    ) {
      return { outcome: 'idempotent_noop' };
    }
    throw new PmsTransactionValidationError('Booking reference already exists.');
  }

  // Authoritative room & overlap validation using transactional snapshots
  const cloudInventorySeeded =
    allRooms.some((r) => Boolean(r.updatedBy)) ||
    Array.from(reads.roomSnaps.values()).some((r) => r !== null);

  for (const roomNo of validatedBooking.roomNumbers) {
    const liveRoom = reads.roomSnaps.get(roomNo) || null;
    if (!liveRoom && (!CANONICAL_ROOM_NUMBER_SET.has(roomNo) || cloudInventorySeeded)) {
      throw new PmsTransactionValidationError(`Room ${roomNo} does not exist.`);
    }

    if (!isActiveOccupancyStatus(validatedBooking.status)) {
      continue;
    }

    if (liveRoom) {
      if (liveRoom.status === 'Maintenance') {
        throw new PmsTransactionValidationError(
          `The selected room is under maintenance (Room ${roomNo}). Please choose another room.`
        );
      }
      if (validatedBooking.status === 'Checked In') {
        if (liveRoom.status === 'Housekeeping' || liveRoom.housekeeping === 'Needs Cleaning') {
          throw new PmsTransactionValidationError(
            `Room ${roomNo} is not ready for check-in (housekeeping required).`
          );
        }
        if (
          liveRoom.status === 'Occupied' &&
          liveRoom.currentBookingId &&
          liveRoom.currentBookingId !== validatedBooking.id
        ) {
          throw new PmsTransactionValidationError(
            `Room ${roomNo} is currently occupied by ${liveRoom.currentGuestName || 'another guest'}.`
          );
        }
      }

      if (
        (liveRoom.status === 'Occupied' || liveRoom.status === 'Reserved') &&
        liveRoom.currentBookingId &&
        liveRoom.currentBookingId !== validatedBooking.id
      ) {
        const liveOther =
          reads.liveConflictBookings.get(liveRoom.currentBookingId) ||
          allBookings.find((b) => b.id === liveRoom.currentBookingId) ||
          null;
        if (liveOther) {
          const blocked = getBookingBlockedInterval(liveOther, todayIso);
          if (
            blocked &&
            blocked.checkOutDate > blocked.checkInDate &&
            datesOverlap(
              validatedBooking.checkInDate,
              validatedBooking.checkOutDate,
              blocked.checkInDate,
              blocked.checkOutDate
            )
          ) {
            throw new PmsTransactionValidationError(
              `This room has an overlapping booking (Room ${roomNo} · ${liveOther.reference || liveOther.id}).`
            );
          }
        } else if (liveRoom.status === 'Occupied' && validatedBooking.checkInDate <= todayIso) {
          throw new PmsTransactionValidationError(
            `Room ${roomNo} is currently occupied by ${liveRoom.currentGuestName || 'another guest'}.`
          );
        }
      }
    }
  }

  if (isActiveOccupancyStatus(validatedBooking.status)) {
    for (const [lockId, info] of desiredLockPairs) {
      const existingLock = reads.desiredLockSnaps.get(lockId);
      if (
        existingLock &&
        (existingLock.status === 'Reserved' || existingLock.status === 'Checked In') &&
        existingLock.bookingId &&
        existingLock.bookingId !== validatedBooking.id
      ) {
        const conflictingBooking =
          reads.liveConflictBookings.get(existingLock.bookingId) ||
          allBookings.find((b) => b.id === existingLock.bookingId) ||
          null;
        const holdSafelyExpiredOrClosed = Boolean(
          conflictingBooking &&
            (!isActiveOccupancyStatus(conflictingBooking.status) ||
              isBookingHoldExpired(conflictingBooking) ||
              (conflictingBooking.earlyCheckOut && conflictingBooking.earlyCheckOutReleasedRemaining))
        );
        if (!holdSafelyExpiredOrClosed) {
          throw new PmsTransactionValidationError(
            `This room has an overlapping booking (Room ${info.roomNo} on ${info.stayDate}, conflicts with ${existingLock.bookingReference || existingLock.bookingId} · ${existingLock.guestName || 'existing reservation'}).`
          );
        }
      }
    }
  }

  return { outcome: 'commit' };
}

/**
 * STAGE 3 — WRITE ONLY.
 * Executes all mutations atomically; receives no read methods so read-after-write is impossible.
 */
function applyBookingTransactionWrites(
  writer: BookingTransactionWriter,
  reads: BookingTransactionReadState,
  params: {
    validatedBooking: PmsBookingRecord;
    existingBooking?: PmsBookingRecord | null;
    allRooms: PmsRoomRecord[];
    bookingCalc: ReturnType<typeof computeBookingFinancials>;
    holdId: string;
    targetRoomStatus: PmsRoomStatus;
    newStayDates: string[];
    obsoleteLockIds: Array<{ lockId: string; roomNo: string }>;
    sourceEnquiryId?: string;
    uid: string;
    actorEmail: string;
    nowIso: string;
    todayIso: string;
    serverTimeValue: unknown;
  }
): void {
  const {
    validatedBooking,
    existingBooking,
    allRooms,
    bookingCalc,
    holdId,
    targetRoomStatus,
    newStayDates,
    obsoleteLockIds,
    sourceEnquiryId,
    uid,
    actorEmail,
    nowIso,
    todayIso,
    serverTimeValue,
  } = params;

  const prevRooms = existingBooking?.roomNumbers || [];

  writer.setBooking(
    validatedBooking.id,
    stripUndefinedDeep({
      ...validatedBooking,
      ...(sourceEnquiryId ? { sourceEnquiryId } : {}),
      createdBy: existingBooking?.createdBy || uid,
      createdAt: existingBooking?.createdAt || nowIso,
      updatedAt: nowIso,
    })
  );

  // Normalized Guest Folio sync
  const folioId = sanitizeFirestoreId(`folio-${validatedBooking.id}`, 'folio');
  const folioStatus =
    validatedBooking.status === 'Cancelled'
      ? 'Void'
      : validatedBooking.status === 'Checked Out' && validatedBooking.balanceAmount === 0
        ? 'Settled'
        : 'Open';
  writer.setFolio(folioId, {
    ...buildValidatedGuestFolio(
      {
        id: folioId,
        bookingId: validatedBooking.id,
        bookingReference: validatedBooking.reference,
        guestName: validatedBooking.guestName,
        guestPhone: validatedBooking.guestPhone,
        roomNumbers: validatedBooking.roomNumbers,
        nights: validatedBooking.nights,
        nightlyRate: validatedBooking.nightlyRate,
        baseAmount: validatedBooking.baseAmount,
        extraChargesAmount: validatedBooking.extraChargesAmount,
        discountAmount: validatedBooking.discountAmount,
        totalAmount: validatedBooking.totalAmount,
        paidAmount: validatedBooking.paidAmount,
        balanceAmount: validatedBooking.balanceAmount,
        paymentStatus: bookingCalc.folioPaymentStatus,
        folioStatus,
        extraCharges: validatedBooking.extraCharges || [],
        createdAt: existingBooking?.createdAt || nowIso,
      },
      uid
    ),
    updatedAt: serverTimeValue,
  });

  // Normalized Payment Ledger entries sync
  for (const pay of validatedBooking.payments || []) {
    const payId = sanitizeFirestoreId(`pay-${validatedBooking.id}-${pay.id}`, 'pay');
    writer.setPayment(payId, {
      ...buildValidatedPaymentRecord({
        id: payId,
        bookingId: validatedBooking.id,
        bookingReference: validatedBooking.reference,
        folioId,
        guestName: validatedBooking.guestName,
        amount: pay.amount,
        method: pay.method,
        note: pay.note,
        status:
          validatedBooking.status === 'Cancelled'
            ? 'Void'
            : pay.kind === 'Refund'
              ? 'Refunded'
              : 'Recorded',
        recordedBy: pay.recordedBy || actorEmail,
        recordedAt: pay.recordedAt || nowIso,
        createdByUid: uid,
      }),
    });
  }

  // Normalized Reservation Hold sync
  if (validatedBooking.holdUntilDate || reads.holdExists) {
    const holdStatus =
      validatedBooking.status === 'Checked In'
        ? 'Converted'
        : validatedBooking.status === 'Cancelled' || validatedBooking.status === 'Checked Out'
          ? 'Released'
          : 'Active';
    writer.setHold(holdId, {
      ...buildValidatedReservationHold(
        {
          id: holdId,
          bookingId: validatedBooking.id,
          bookingReference: validatedBooking.reference,
          guestName: validatedBooking.guestName,
          guestPhone: validatedBooking.guestPhone,
          roomNumbers: validatedBooking.roomNumbers,
          holdUntilDate: validatedBooking.holdUntilDate || '',
          holdUntilTime: validatedBooking.holdUntilTime || '18:00',
          status: holdStatus,
          notes: validatedBooking.notes || '',
        },
        uid
      ),
      updatedAt: serverTimeValue,
    });
  }

  // Release obsolete per-night locks when booking dates or rooms shrink
  for (const item of obsoleteLockIds) {
    const oldLockData = reads.obsoleteLockSnaps.get(item.lockId);
    if (oldLockData && oldLockData.bookingId === validatedBooking.id) {
      const liveOld = reads.roomSnaps.get(item.roomNo);
      writer.setRoomAssignment(item.lockId, {
        ...buildValidatedRoomAssignment(
          {
            id: item.lockId,
            bookingId: validatedBooking.id,
            bookingReference: validatedBooking.reference,
            roomNumber: item.roomNo,
            floor: liveOld?.floor || Number(item.roomNo[0]) || 1,
            guestName: validatedBooking.guestName,
            checkInDate: existingBooking?.checkInDate || validatedBooking.checkInDate,
            checkOutDate: existingBooking?.checkOutDate || validatedBooking.checkOutDate,
            status: 'Released',
            nightlyRate: validatedBooking.nightlyRate,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimeValue,
      });
    }
  }

  // Release unassigned rooms + normalized Room Assignment & Housekeeping records
  for (const oldRoomNo of prevRooms) {
    if (!validatedBooking.roomNumbers.includes(oldRoomNo)) {
      const liveOld = reads.roomSnaps.get(oldRoomNo);
      const asgId = sanitizeFirestoreId(`asg-${validatedBooking.id}-${oldRoomNo}`, 'asg');
      writer.setRoomAssignment(asgId, {
        ...buildValidatedRoomAssignment(
          {
            id: asgId,
            bookingId: validatedBooking.id,
            bookingReference: validatedBooking.reference,
            roomNumber: oldRoomNo,
            floor: liveOld?.floor || Number(oldRoomNo[0]) || 1,
            guestName: validatedBooking.guestName,
            checkInDate: validatedBooking.checkInDate,
            checkOutDate: validatedBooking.checkOutDate,
            status: 'Released',
            nightlyRate: validatedBooking.nightlyRate,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimeValue,
      });

      if (liveOld && liveOld.currentBookingId === validatedBooking.id) {
        const releasedStatus =
          liveOld.housekeeping === 'Needs Cleaning' ? 'Housekeeping' : 'Available';
        writer.setRoom(oldRoomNo, {
          roomNumber: oldRoomNo,
          floor: liveOld.floor || Number(oldRoomNo[0]) || 1,
          category: liveOld.category || 'Furnished AC Double Room',
          status: releasedStatus,
          housekeeping: liveOld.housekeeping || 'Clean',
          tariff: Number(liveOld.tariff || validatedBooking.nightlyRate || 2200),
          currentGuestName: '',
          currentBookingId: '',
          holdUntilDate: '',
          holdUntilTime: '',
          notes: liveOld.notes || '',
          updatedBy: uid,
          updatedAt: serverTimeValue,
        });
        writer.setHousekeeping(`hk-room-${oldRoomNo}`, {
          ...buildValidatedHousekeepingRecord(
            {
              id: `hk-room-${oldRoomNo}`,
              roomNumber: oldRoomNo,
              floor: liveOld.floor || Number(oldRoomNo[0]) || 1,
              roomStatus: releasedStatus,
              housekeepingStatus: liveOld.housekeeping || 'Clean',
              notes: liveOld.notes || '',
            },
            uid
          ),
          updatedAt: serverTimeValue,
        });
      }
    }
  }

  // Bind newly/currently assigned rooms + per-night locks & summary assignments
  const isRelease =
    validatedBooking.status === 'Cancelled' || validatedBooking.status === 'Checked Out';
  const asgStatus =
    validatedBooking.status === 'Checked In'
      ? 'Checked In'
      : validatedBooking.status === 'Checked Out'
        ? 'Checked Out'
        : validatedBooking.status === 'Cancelled'
          ? 'Released'
          : 'Reserved';

  for (const roomNo of validatedBooking.roomNumbers) {
    const base =
      reads.roomSnaps.get(roomNo) ||
      allRooms.find((r) => r.roomNumber === roomNo) || {
        id: `room-${roomNo}`,
        roomNumber: roomNo,
        floor: Number(roomNo[0]) || 1,
        category: 'Furnished AC Double Room',
        status: 'Available' as PmsRoomStatus,
        housekeeping: 'Clean' as PmsHousekeepingStatus,
        tariff: validatedBooking.nightlyRate || 2200,
        currentGuestName: '',
        currentBookingId: '',
        notes: '',
      };

    const isFutureNonCheckedIn =
      validatedBooking.status !== 'Checked In' &&
      !isRelease &&
      validatedBooking.checkInDate > todayIso;
    const isCurrentlyOccupiedByAnother =
      base.status === 'Occupied' &&
      Boolean(base.currentBookingId) &&
      base.currentBookingId !== validatedBooking.id;

    // Never allow future reservations to overwrite current occupied guest state or mark an available room Occupied/Reserved today
    const shouldReleaseMovedFutureRoom =
      isFutureNonCheckedIn && base.currentBookingId === validatedBooking.id;

    const shouldUpdateRoomBoardState =
      validatedBooking.status === 'Checked In' ||
      (!isFutureNonCheckedIn &&
        !isRelease &&
        !isCurrentlyOccupiedByAnother &&
        (!base.currentBookingId || base.currentBookingId === validatedBooking.id) &&
        validatedBooking.checkInDate <= todayIso) ||
      (isRelease && base.currentBookingId === validatedBooking.id) ||
      shouldReleaseMovedFutureRoom;

    if (shouldUpdateRoomBoardState) {
      const nextHk =
        validatedBooking.status === 'Checked Out' ? 'Needs Cleaning' : base.housekeeping;
      const clearRoomBoard = isRelease || shouldReleaseMovedFutureRoom;
      const nextRoomStatus: PmsRoomStatus = clearRoomBoard
        ? nextHk === 'Needs Cleaning'
          ? 'Housekeeping'
          : 'Available'
        : targetRoomStatus;
      writer.setRoom(roomNo, {
        roomNumber: roomNo,
        floor: base.floor,
        category: base.category,
        status: nextRoomStatus,
        housekeeping: nextHk,
        tariff: base.tariff,
        currentGuestName: clearRoomBoard ? '' : validatedBooking.guestName,
        currentBookingId: clearRoomBoard ? '' : validatedBooking.id,
        holdUntilDate: clearRoomBoard ? '' : validatedBooking.holdUntilDate || '',
        holdUntilTime: clearRoomBoard ? '' : validatedBooking.holdUntilTime || '',
        notes: base.notes || '',
        updatedBy: uid,
        updatedAt: serverTimeValue,
      });

      writer.setHousekeeping(`hk-room-${roomNo}`, {
        ...buildValidatedHousekeepingRecord(
          {
            id: `hk-room-${roomNo}`,
            roomNumber: roomNo,
            floor: base.floor,
            roomStatus: nextRoomStatus,
            housekeepingStatus: nextHk,
            notes: base.notes || '',
          },
          uid
        ),
        updatedAt: serverTimeValue,
      });
    }

    const asgId = sanitizeFirestoreId(`asg-${validatedBooking.id}-${roomNo}`, 'asg');
    writer.setRoomAssignment(asgId, {
      ...buildValidatedRoomAssignment(
        {
          id: asgId,
          bookingId: validatedBooking.id,
          bookingReference: validatedBooking.reference,
          roomNumber: roomNo,
          floor: base.floor,
          guestName: validatedBooking.guestName,
          checkInDate: validatedBooking.checkInDate,
          checkOutDate: validatedBooking.checkOutDate,
          status: asgStatus,
          nightlyRate: validatedBooking.nightlyRate,
          assignedAt: existingBooking?.createdAt || nowIso,
          ...(isRelease ? { releasedAt: nowIso } : {}),
        },
        uid
      ),
      updatedAt: serverTimeValue,
    });

    // Write atomic per-room per-night locks
    for (const stayDate of newStayDates) {
      const lockId = sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock');
      writer.setRoomAssignment(lockId, {
        ...buildValidatedRoomAssignment(
          {
            id: lockId,
            bookingId: validatedBooking.id,
            bookingReference: validatedBooking.reference,
            roomNumber: roomNo,
            floor: base.floor,
            guestName: validatedBooking.guestName,
            checkInDate: stayDate,
            checkOutDate: stayDate,
            status: asgStatus,
            nightlyRate: validatedBooking.nightlyRate,
            assignedAt: existingBooking?.createdAt || nowIso,
            ...(isRelease ? { releasedAt: nowIso } : {}),
          },
          uid
        ),
        updatedAt: serverTimeValue,
      });
    }
  }

  // Atomically mark source enquiry converted and permanently closed inside the final write stage
  if (sourceEnquiryId && reads.enquiryExists) {
    writer.updateEnquiryConverted(sourceEnquiryId, {
      status: 'converted',
      workflowStatus: 'converted',
      conversionStatus: 'converted_to_pms_booking',
      isClosed: true,
      closedReason: 'converted_to_booking',
      closedAt: nowIso,
      convertedBookingId: validatedBooking.id,
      convertedBookingReference: validatedBooking.reference,
      convertedAt: nowIso,
      convertedBy: actorEmail,
      lastActivityAt: nowIso,
      linkedBookingId: validatedBooking.id,
      linkedBookingRef: validatedBooking.reference,
      updatedAt: serverTimeValue,
    });
  }
}

/**
 * Pure injectable transaction coordinator used by saveBookingTransaction and automated unit tests.
 */
export async function executeBookingTransactionCore(options: {
  booking: PmsBookingRecord;
  existingBooking?: PmsBookingRecord | null;
  allRooms: PmsRoomRecord[];
  allBookings: PmsBookingRecord[];
  actorEmail: string;
  uid: string;
  sourceEnquiryId?: string;
  nowIso?: string;
  serverTimeValue?: unknown;
  runTx: <T>(fn: (adapter: BookingTransactionAdapter) => Promise<T>) => Promise<T>;
}): Promise<{ outcome: 'idempotent_noop' | 'commit'; validatedBooking: PmsBookingRecord }> {
  const {
    booking,
    existingBooking,
    allRooms,
    allBookings,
    actorEmail,
    uid,
    sourceEnquiryId,
    nowIso = new Date().toISOString(),
    serverTimeValue = serverTimestamp(),
    runTx,
  } = options;

  const validatedBooking = validatePmsBookingInput(booking, existingBooking?.createdBy || uid);

  if (validatedBooking.checkOutDate <= validatedBooking.checkInDate) {
    throw new PmsTransactionValidationError('Check-out date must be after check-in date.');
  }

  const targetRoomStatus: PmsRoomStatus =
    validatedBooking.status === 'Checked In'
      ? 'Occupied'
      : validatedBooking.status === 'Reserved' ||
          validatedBooking.status === 'Confirmed' ||
          validatedBooking.status === 'Pending'
        ? 'Reserved'
        : validatedBooking.status === 'Checked Out'
          ? 'Housekeeping'
          : 'Available';

  const newStayDates = enumerateStayDates(
    validatedBooking.checkInDate,
    validatedBooking.checkOutDate,
    45
  );
  const oldStayDates = existingBooking
    ? enumerateStayDates(existingBooking.checkInDate, existingBooking.checkOutDate, 45)
    : [];

  const desiredLockPairs = new Map<string, { roomNo: string; stayDate: string }>();
  for (const roomNo of validatedBooking.roomNumbers) {
    for (const d of newStayDates) {
      const lockId = sanitizeFirestoreId(`lock-${roomNo}-${d}`, 'lock');
      desiredLockPairs.set(lockId, { roomNo, stayDate: d });
    }
  }

  const obsoleteLockIds: Array<{ lockId: string; roomNo: string }> = [];
  if (existingBooking) {
    for (const oldRoomNo of existingBooking.roomNumbers) {
      for (const d of oldStayDates) {
        const lockId = sanitizeFirestoreId(`lock-${oldRoomNo}-${d}`, 'lock');
        if (!desiredLockPairs.has(lockId)) {
          obsoleteLockIds.push({ lockId, roomNo: oldRoomNo });
        }
      }
    }
  }

  const bookingCalc = computeBookingFinancials({
    checkInDate: validatedBooking.checkInDate,
    checkOutDate: validatedBooking.checkOutDate,
    roomCount: Math.max(1, validatedBooking.roomNumbers.length),
    nightlyRate: validatedBooking.nightlyRate,
    extraCharges: validatedBooking.extraCharges,
    extraChargesAmountOverride: validatedBooking.extraChargesAmount,
    discountAmount: validatedBooking.discountAmount,
    payments: validatedBooking.payments,
    paidAmountOverride: validatedBooking.paidAmount,
  });

  const prevRooms = existingBooking?.roomNumbers || [];
  const allInvolvedRoomNos = Array.from(
    new Set([...prevRooms, ...validatedBooking.roomNumbers])
  );
  const holdId = sanitizeFirestoreId(`hold-${validatedBooking.id}`, 'hold');
  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());

  const outcome = await runTx(async (adapter) => {
    // STAGE 1: READ ALL REQUIRED DOCUMENTS BEFORE ANY WRITE
    const reads = await readBookingTransactionState(adapter, {
      validatedBooking,
      allInvolvedRoomNos,
      sourceEnquiryId,
      holdId,
      desiredLockPairs,
      obsoleteLockIds,
    });

    // STAGE 2: VALIDATE IN MEMORY (NO DATABASE CALLS)
    const validation = validateBookingTransactionState(reads, {
      validatedBooking,
      existingBooking,
      allRooms,
      allBookings,
      sourceEnquiryId,
      desiredLockPairs,
      todayIso,
    });

    if (validation.outcome === 'idempotent_noop') {
      return 'idempotent_noop' as const;
    }

    // STAGE 3: PERFORM ALL WRITES ONLY AFTER ALL READS & VALIDATIONS SUCCEED
    applyBookingTransactionWrites(adapter, reads, {
      validatedBooking,
      existingBooking,
      allRooms,
      bookingCalc,
      holdId,
      targetRoomStatus,
      newStayDates,
      obsoleteLockIds,
      sourceEnquiryId,
      uid,
      actorEmail,
      nowIso,
      todayIso,
      serverTimeValue,
    });

    return 'commit' as const;
  });

  return { outcome, validatedBooking };
}

export async function saveBookingTransaction(options: {
  booking: PmsBookingRecord;
  existingBooking?: PmsBookingRecord | null;
  allRooms: PmsRoomRecord[];
  allBookings: PmsBookingRecord[];
  actorEmail: string;
  actorRole: StaffRole;
  sourceEnquiryId?: string;
}): Promise<void> {
  const {
    booking,
    existingBooking,
    allRooms,
    allBookings,
    actorEmail,
    actorRole,
    sourceEnquiryId,
  } = options;

  if (!auth.currentUser) {
    throw new Error('Cloud Admin sign-in is required to create or update PMS bookings.');
  }

  const uid = auth.currentUser.uid;
  const nowIso = new Date().toISOString();
  const validatedPreview = validatePmsBookingInput(booking, existingBooking?.createdBy || uid);

  if (isActiveOccupancyStatus(validatedPreview.status) && validatedPreview.roomNumbers.length > 0) {
    const conflicts = findRoomConflicts({
      rooms: allRooms,
      bookings: allBookings,
      requestedRooms: validatedPreview.roomNumbers,
      checkInDate: validatedPreview.checkInDate,
      checkOutDate: validatedPreview.checkOutDate,
      excludeBookingId: validatedPreview.id,
    });
    if (conflicts.length > 0) {
      throw new PmsTransactionValidationError(conflicts[0]);
    }
  }

  try {
    const { outcome, validatedBooking } = await executeBookingTransactionCore({
      booking,
      existingBooking,
      allRooms,
      allBookings,
      actorEmail,
      uid,
      sourceEnquiryId,
      nowIso,
      serverTimeValue: serverTimestamp(),
      runTx: (fn) =>
        runTransaction(db, async (tx) => {
          const adapter: BookingTransactionAdapter = {
            getBooking: (bookingId) => tx.get(doc(db, 'pms_bookings', bookingId)),
            getEnquiry: (enquiryId) => tx.get(doc(db, 'enquiries', enquiryId)),
            getHold: (holdId) => tx.get(doc(db, 'pms_reservation_holds', holdId)),
            getRoom: (roomNo) => tx.get(doc(db, 'pms_rooms', `room-${roomNo}`)),
            getLockOrAssignment: (docId) =>
              tx.get(doc(db, 'pms_room_assignments', docId)),
            setBooking: (bookingId, data) =>
              tx.set(doc(db, 'pms_bookings', bookingId), data),
            setFolio: (folioId, data) =>
              tx.set(doc(db, 'pms_folios', folioId), data),
            setPayment: (payId, data) =>
              tx.set(doc(db, 'pms_payments', payId), data),
            setHold: (holdId, data) =>
              tx.set(doc(db, 'pms_reservation_holds', holdId), data),
            setRoomAssignment: (docId, data) =>
              tx.set(doc(db, 'pms_room_assignments', docId), data),
            setRoom: (roomNo, data) =>
              tx.set(doc(db, 'pms_rooms', `room-${roomNo}`), data),
            setHousekeeping: (hkId, data) =>
              tx.set(doc(db, 'pms_housekeeping', hkId), data),
            updateEnquiryConverted: (enquiryId, data) =>
              tx.update(doc(db, 'enquiries', enquiryId), data),
          };
          return fn(adapter);
        }),
    });

    if (outcome === 'idempotent_noop') {
      return;
    }

    await recordAuditLog({
      action: existingBooking
        ? 'booking_updated'
        : sourceEnquiryId
          ? 'enquiry_converted_to_booking'
          : 'booking_created',
      entityType: 'booking',
      entityId: validatedBooking.id,
      reference: validatedBooking.reference,
      oldSummary: existingBooking
        ? `${existingBooking.status} · Rooms: ${existingBooking.roomNumbers.join(', ')}`
        : undefined,
      newSummary: `${validatedBooking.status} · ${validatedBooking.guestName} · Rooms: ${validatedBooking.roomNumbers.join(', ') || 'Unassigned'} · Total ₹${validatedBooking.totalAmount}`,
      actorEmail,
      actorRole,
    });
  } catch (err) {
    if (err instanceof PmsTransactionValidationError) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `pms_bookings/${validatedPreview.id}`);
  }
}

export async function addPaymentTransaction(options: {
  booking: PmsBookingRecord;
  payment: PmsPaymentEntry;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, payment, actorEmail, actorRole } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');

  const uid = auth.currentUser.uid;
  const sanitizedPayment = stripUndefinedDeep({
    ...payment,
    kind: payment.kind || ('Payment' as const),
  });
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');
  const payId = sanitizeFirestoreId(`pay-${booking.id}-${sanitizedPayment.id}`, 'pay');
  const nowIso = new Date().toISOString();

  let latestCalc = computeBookingFinancials({
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    roomCount: Math.max(1, booking.roomNumbers.length),
    nightlyRate: booking.nightlyRate,
    extraCharges: booking.extraCharges,
    extraChargesAmountOverride: booking.extraChargesAmount,
    discountAmount: booking.discountAmount,
    payments: [...(booking.payments || []), sanitizedPayment],
  });

  await runTransaction(db, async (tx) => {
    // Phase 1: Read latest booking doc before any write
    const liveSnap = await tx.get(doc(db, 'pms_bookings', booking.id));
    const liveBooking = liveSnap.exists()
      ? ({ id: booking.id, ...(liveSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
      : booking;

    const existingPayments = liveBooking.payments || [];
    const alreadyRecorded = existingPayments.some((p) => p.id === sanitizedPayment.id);
    const nextPayments = stripUndefinedDeep(
      alreadyRecorded ? existingPayments : [...existingPayments, sanitizedPayment]
    );
    const calc = computeBookingFinancials({
      checkInDate: liveBooking.checkInDate,
      checkOutDate: liveBooking.checkOutDate,
      roomCount: Math.max(1, liveBooking.roomNumbers.length),
      nightlyRate: liveBooking.nightlyRate,
      extraCharges: liveBooking.extraCharges,
      extraChargesAmountOverride: liveBooking.extraChargesAmount,
      discountAmount: liveBooking.discountAmount,
      payments: nextPayments,
    });
    latestCalc = calc;

    const folioStatus =
      liveBooking.status === 'Cancelled'
        ? 'Void'
        : liveBooking.status === 'Checked Out' && calc.balanceAmount === 0
          ? 'Settled'
          : 'Open';

    // Phase 2: All writes after read
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        payments: nextPayments,
        paidAmount: calc.paidAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: nowIso,
      })
    );
    tx.set(
      doc(db, 'pms_payments', payId),
      buildValidatedPaymentRecord({
        id: payId,
        bookingId: liveBooking.id,
        bookingReference: liveBooking.reference,
        folioId,
        guestName: liveBooking.guestName,
        amount: sanitizedPayment.amount,
        method: sanitizedPayment.method,
        note: sanitizedPayment.note,
        status: sanitizedPayment.kind === 'Refund' ? 'Refunded' : 'Recorded',
        recordedBy: sanitizedPayment.recordedBy || actorEmail,
        recordedAt: sanitizedPayment.recordedAt || nowIso,
        createdByUid: uid,
      })
    );
    tx.set(doc(db, 'pms_folios', folioId), {
      ...buildValidatedGuestFolio(
        {
          id: folioId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          guestName: liveBooking.guestName,
          guestPhone: liveBooking.guestPhone,
          roomNumbers: liveBooking.roomNumbers,
          nights: calc.nights,
          nightlyRate: calc.nightlyRate,
          baseAmount: calc.baseAmount,
          extraChargesAmount: calc.extraChargesAmount,
          discountAmount: calc.discountAmount,
          totalAmount: calc.totalAmount,
          paidAmount: calc.paidAmount,
          balanceAmount: calc.balanceAmount,
          paymentStatus: calc.folioPaymentStatus,
          folioStatus,
          extraCharges: liveBooking.extraCharges || [],
          createdAt: liveBooking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
  });

  await recordAuditLog({
    action: sanitizedPayment.kind === 'Refund' ? 'payment_refunded' : 'payment_recorded',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: `Paid ₹${booking.paidAmount} / Balance ₹${booking.balanceAmount}`,
    newSummary: `${sanitizedPayment.kind === 'Refund' ? '-' : '+'}₹${payment.amount} (${payment.method}) -> Paid ₹${latestCalc.paidAmount} / Balance ₹${latestCalc.balanceAmount}`,
    actorEmail,
    actorRole,
  });
}

export async function updateBookingDiscountTransaction(options: {
  booking: PmsBookingRecord;
  nextDiscountAmount: number;
  reason?: string;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, nextDiscountAmount, reason, actorEmail, actorRole } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');

  const uid = auth.currentUser.uid;
  const cleanDiscount = Math.max(0, Number(nextDiscountAmount) || 0);
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');
  const nowIso = new Date().toISOString();

  let latestCalc = computeBookingFinancials({
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    roomCount: Math.max(1, booking.roomNumbers.length),
    nightlyRate: booking.nightlyRate,
    extraCharges: booking.extraCharges,
    extraChargesAmountOverride: booking.extraChargesAmount,
    discountAmount: cleanDiscount,
    payments: booking.payments,
    paidAmountOverride: booking.paidAmount,
  });

  await runTransaction(db, async (tx) => {
    // Phase 1: Read latest booking doc before any writes
    const liveSnap = await tx.get(doc(db, 'pms_bookings', booking.id));
    const liveBooking = liveSnap.exists()
      ? ({ id: booking.id, ...(liveSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
      : booking;

    const calc = computeBookingFinancials({
      checkInDate: liveBooking.checkInDate,
      checkOutDate: liveBooking.checkOutDate,
      roomCount: Math.max(1, liveBooking.roomNumbers.length),
      nightlyRate: liveBooking.nightlyRate,
      extraCharges: liveBooking.extraCharges,
      extraChargesAmountOverride: liveBooking.extraChargesAmount,
      discountAmount: cleanDiscount,
      payments: liveBooking.payments,
      paidAmountOverride: liveBooking.paidAmount,
    });
    latestCalc = calc;

    const folioStatus =
      liveBooking.status === 'Cancelled'
        ? 'Void'
        : liveBooking.status === 'Checked Out' && calc.balanceAmount === 0
          ? 'Settled'
          : 'Open';

    // Phase 2: All writes
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        discountAmount: calc.discountAmount,
        totalAmount: calc.totalAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: nowIso,
      })
    );
    tx.set(doc(db, 'pms_folios', folioId), {
      ...buildValidatedGuestFolio(
        {
          id: folioId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          guestName: liveBooking.guestName,
          guestPhone: liveBooking.guestPhone,
          roomNumbers: liveBooking.roomNumbers,
          nights: calc.nights,
          nightlyRate: calc.nightlyRate,
          baseAmount: calc.baseAmount,
          extraChargesAmount: calc.extraChargesAmount,
          discountAmount: calc.discountAmount,
          totalAmount: calc.totalAmount,
          paidAmount: calc.paidAmount,
          balanceAmount: calc.balanceAmount,
          paymentStatus: calc.folioPaymentStatus,
          folioStatus,
          extraCharges: liveBooking.extraCharges || [],
          createdAt: liveBooking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
  });

  await recordAuditLog({
    action: 'discount_adjusted',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: `Discount ₹${booking.discountAmount || 0}`,
    newSummary: `Discount ₹${latestCalc.discountAmount}${reason ? ` (${reason})` : ''} -> New Total ₹${latestCalc.totalAmount}`,
    actorEmail,
    actorRole,
  });
}

export async function addExtraChargeTransaction(options: {
  booking: PmsBookingRecord;
  charge: PmsExtraCharge;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, charge, actorEmail, actorRole } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');

  const uid = auth.currentUser.uid;
  const sanitizedCharge = stripUndefinedDeep(charge);
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');
  const nowIso = new Date().toISOString();

  let latestCalc = computeBookingFinancials({
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    roomCount: Math.max(1, booking.roomNumbers.length),
    nightlyRate: booking.nightlyRate,
    extraCharges: [...(booking.extraCharges || []), sanitizedCharge],
    discountAmount: booking.discountAmount,
    payments: booking.payments,
    paidAmountOverride: booking.paidAmount,
  });

  await runTransaction(db, async (tx) => {
    // Phase 1: Read latest booking doc before any writes
    const liveSnap = await tx.get(doc(db, 'pms_bookings', booking.id));
    const liveBooking = liveSnap.exists()
      ? ({ id: booking.id, ...(liveSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
      : booking;

    const existingCharges = liveBooking.extraCharges || [];
    const nextCharges = stripUndefinedDeep(
      existingCharges.some((c) => c.id === sanitizedCharge.id)
        ? existingCharges
        : [...existingCharges, sanitizedCharge]
    );
    const calc = computeBookingFinancials({
      checkInDate: liveBooking.checkInDate,
      checkOutDate: liveBooking.checkOutDate,
      roomCount: Math.max(1, liveBooking.roomNumbers.length),
      nightlyRate: liveBooking.nightlyRate,
      extraCharges: nextCharges,
      discountAmount: liveBooking.discountAmount,
      payments: liveBooking.payments,
      paidAmountOverride: liveBooking.paidAmount,
    });
    latestCalc = calc;

    const folioStatus =
      liveBooking.status === 'Cancelled'
        ? 'Void'
        : liveBooking.status === 'Checked Out' && calc.balanceAmount === 0
          ? 'Settled'
          : 'Open';

    // Phase 2: All writes
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        extraCharges: nextCharges,
        extraChargesAmount: calc.extraChargesAmount,
        totalAmount: calc.totalAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: nowIso,
      })
    );
    tx.set(doc(db, 'pms_folios', folioId), {
      ...buildValidatedGuestFolio(
        {
          id: folioId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          guestName: liveBooking.guestName,
          guestPhone: liveBooking.guestPhone,
          roomNumbers: liveBooking.roomNumbers,
          nights: calc.nights,
          nightlyRate: calc.nightlyRate,
          baseAmount: calc.baseAmount,
          extraChargesAmount: calc.extraChargesAmount,
          discountAmount: calc.discountAmount,
          totalAmount: calc.totalAmount,
          paidAmount: calc.paidAmount,
          balanceAmount: calc.balanceAmount,
          paymentStatus: calc.folioPaymentStatus,
          folioStatus,
          extraCharges: nextCharges,
          createdAt: liveBooking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
  });

  await recordAuditLog({
    action: 'extra_charge_added',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    newSummary: `${charge.label} ₹${charge.amount} -> New Total ₹${latestCalc.totalAmount}`,
    actorEmail,
    actorRole,
  });
}

export async function checkInBookingTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  allowDirtyOverride?: boolean;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, allRooms, allowDirtyOverride = false, actorEmail, actorRole } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');
  if (booking.roomNumbers.length === 0) {
    throw new Error('Assign at least one room number before checking the guest in.');
  }
  if (
    booking.status !== 'Pending' &&
    booking.status !== 'Reserved' &&
    booking.status !== 'Confirmed'
  ) {
    throw new Error(`Booking ${booking.reference} is "${booking.status}" and cannot check in.`);
  }

  const uid = auth.currentUser.uid;
  const nowIso = new Date().toISOString();
  const holdId = sanitizeFirestoreId(`hold-${booking.id}`, 'hold');
  const stayDates = enumerateStayDates(booking.checkInDate, booking.checkOutDate, 45);

  await runTransaction(db, async (tx) => {
    // Phase 1: ALL reads before ANY writes
    const roomDataMap = new Map<string, PmsRoomRecord | undefined>();
    for (const roomNo of booking.roomNumbers) {
      const snap = await tx.get(doc(db, 'pms_rooms', `room-${roomNo}`));
      const roomData = snap.exists()
        ? (snap.data() as PmsRoomRecord)
        : allRooms.find((r) => r.roomNumber === roomNo);

      if (roomData?.status === 'Maintenance') {
        throw new Error(`Room ${roomNo} is under Maintenance and cannot be checked in.`);
      }
      if (
        roomData?.status === 'Occupied' &&
        roomData.currentBookingId &&
        roomData.currentBookingId !== booking.id
      ) {
        throw new Error(`Room ${roomNo} is currently occupied by another active stay.`);
      }
      if (roomData?.housekeeping === 'Needs Cleaning' && !allowDirtyOverride) {
        throw new Error(
          `Room ${roomNo} currently needs cleaning. Mark housekeeping Clean or Confirm Front Desk Override before check-in.`
        );
      }
      roomDataMap.set(roomNo, roomData);
    }

    const holdRef = doc(db, 'pms_reservation_holds', holdId);
    const holdSnap = await tx.get(holdRef);

    // Phase 2: ALL writes
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        status: 'Checked In',
        checkedInAt: nowIso,
        checkedInBy: actorEmail,
        holdUntilDate: '',
        holdUntilTime: '',
        updatedAt: nowIso,
      })
    );

    if (holdSnap.exists() || booking.holdUntilDate) {
      tx.set(holdRef, {
        ...buildValidatedReservationHold(
          {
            id: holdId,
            bookingId: booking.id,
            bookingReference: booking.reference,
            guestName: booking.guestName,
            guestPhone: booking.guestPhone,
            roomNumbers: booking.roomNumbers,
            holdUntilDate: booking.holdUntilDate || '',
            holdUntilTime: booking.holdUntilTime || '',
            status: 'Converted',
            notes: 'Guest checked in',
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }

    for (const roomNo of booking.roomNumbers) {
      const base = roomDataMap.get(roomNo);
      const hk = base?.housekeeping || 'Clean';
      tx.set(
        doc(db, 'pms_rooms', `room-${roomNo}`),
        stripUndefinedDeep({
          roomNumber: roomNo,
          floor: base?.floor || Number(roomNo[0]) || 1,
          category: base?.category || 'Furnished AC Double Room',
          status: 'Occupied',
          housekeeping: hk,
          tariff: base?.tariff || booking.nightlyRate || 2200,
          currentGuestName: booking.guestName,
          currentBookingId: booking.id,
          holdUntilDate: '',
          holdUntilTime: '',
          notes: base?.notes || '',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        })
      );

      const asgId = sanitizeFirestoreId(`asg-${booking.id}-${roomNo}`, 'asg');
      tx.set(doc(db, 'pms_room_assignments', asgId), {
        ...buildValidatedRoomAssignment(
          {
            id: asgId,
            bookingId: booking.id,
            bookingReference: booking.reference,
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            guestName: booking.guestName,
            checkInDate: booking.checkInDate,
            checkOutDate: booking.checkOutDate,
            status: 'Checked In',
            nightlyRate: booking.nightlyRate,
            assignedAt: booking.createdAt || nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });

      for (const stayDate of stayDates) {
        const lockId = sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock');
        tx.set(doc(db, 'pms_room_assignments', lockId), {
          ...buildValidatedRoomAssignment(
            {
              id: lockId,
              bookingId: booking.id,
              bookingReference: booking.reference,
              roomNumber: roomNo,
              floor: base?.floor || Number(roomNo[0]) || 1,
              guestName: booking.guestName,
              checkInDate: stayDate,
              checkOutDate: stayDate,
              status: 'Checked In',
              nightlyRate: booking.nightlyRate,
              assignedAt: booking.createdAt || nowIso,
            },
            uid
          ),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'pms_housekeeping', `hk-room-${roomNo}`), {
        ...buildValidatedHousekeepingRecord(
          {
            id: `hk-room-${roomNo}`,
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            roomStatus: 'Occupied',
            housekeepingStatus: hk,
            notes: base?.notes || '',
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }
  });

  await recordAuditLog({
    action: 'guest_checked_in',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: booking.status,
    newSummary: `Checked In -> Rooms ${booking.roomNumbers.join(', ')} Occupied${allowDirtyOverride ? ' (HK override)' : ''}`,
    actorEmail,
    actorRole,
  });
}

export async function checkOutBookingTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  finalPayment?: PmsPaymentEntry | null;
  releaseRemainingDates?: boolean;
  releaseImmediately?: boolean;
  earlyCheckOutReason?: string;
  earlyCheckOutNotes?: string;
  inventoryRetainedReason?: string;
  actorEmail: string;
  actorRole: StaffRole;
  nowIso?: string;
}): Promise<void> {
  const {
    booking,
    allRooms,
    finalPayment,
    releaseRemainingDates = true,
    releaseImmediately = false,
    earlyCheckOutReason = '',
    earlyCheckOutNotes = '',
    inventoryRetainedReason = '',
    actorEmail,
    actorRole,
    nowIso = new Date().toISOString(),
  } = options;
  const session = await verifyGoogleAdminWriteSession({
    actorRole,
    requireManagerOrOwner: false,
    forceRefreshToken: true,
  });
  if (!session.ok) {
    throw new PmsTransactionValidationError(
      session.message || 'Cloud sign-in is required to complete check-out.'
    );
  }

  const uid = session.uid;
  const verifiedActorEmail = session.email || actorEmail;
  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());
  const isEarlyCheckOut = todayIso < booking.checkOutDate;
  const wantsRelease = isEarlyCheckOut ? Boolean(releaseRemainingDates) : true;
  // Separate checkout vs. housekeeping completion vs. inventory release:
  // When releasing early, mark pending_release until housekeeping completes (Clean),
  // unless staff explicitly authorized immediate release.
  const releaseNow = isEarlyCheckOut ? wantsRelease && releaseImmediately : true;
  const pendingRelease = isEarlyCheckOut ? wantsRelease && !releaseImmediately : false;
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');
  const holdId = sanitizeFirestoreId(`hold-${booking.id}`, 'hold');

  let latestCalc = computeBookingFinancials({
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    roomCount: Math.max(1, booking.roomNumbers.length),
    nightlyRate: booking.nightlyRate,
    extraCharges: booking.extraCharges,
    extraChargesAmountOverride: booking.extraChargesAmount,
    discountAmount: booking.discountAmount,
    payments: finalPayment
      ? [...(booking.payments || []), { ...finalPayment, kind: 'Payment' as const }]
      : booking.payments || [],
    paidAmountOverride: booking.paidAmount,
  });

  let coStage = 'init';
  let capturedWrites: CapturedPmsRuleWrites = {};
  try {
    await runTransaction(db, async (tx) => {
      capturedWrites = {};
      // Phase 1: ALL reads before ANY writes
      coStage = 'booking_read';
      const liveSnap = await tx.get(doc(db, 'pms_bookings', booking.id));
      const rawLive = liveSnap.exists() ? (liveSnap.data() as Record<string, unknown>) : null;
      const liveBooking = rawLive
        ? ({
            ...(rawLive as Omit<PmsBookingRecord, 'id'>),
            id: booking.id,
            createdAt: toIsoTimestampString(rawLive.createdAt) || nowIso,
            updatedAt: toIsoTimestampString(rawLive.updatedAt) || undefined,
          } as PmsBookingRecord)
        : {
            ...booking,
            createdAt: toIsoTimestampString(booking.createdAt) || nowIso,
          };

      if (liveBooking.status === 'Checked Out') {
        throw new PmsTransactionValidationError(
          `Booking ${liveBooking.reference} has already been checked out.`
        );
      }

      const liveIsEarlyCheckOut = todayIso < liveBooking.checkOutDate;
      const stayDates = enumerateStayDates(liveBooking.checkInDate, liveBooking.checkOutDate, 45);

      coStage = 'room_read';
      const roomReads = new Map<string, PmsRoomRecord | undefined>();
      for (const roomNo of liveBooking.roomNumbers) {
        const snap = await tx.get(doc(db, 'pms_rooms', `room-${roomNo}`));
        roomReads.set(
          roomNo,
          snap.exists()
            ? (snap.data() as PmsRoomRecord)
            : allRooms.find((r) => r.roomNumber === roomNo)
        );
      }
      coStage = 'hold_read';
      const holdRef = doc(db, 'pms_reservation_holds', holdId);
      const holdSnap = await tx.get(holdRef);

      const existingPayments = liveBooking.payments || [];
      const nextPayments = stripUndefinedDeep(
        finalPayment && !existingPayments.some((p) => p.id === finalPayment.id)
          ? [...existingPayments, { ...finalPayment, kind: 'Payment' as const }]
          : existingPayments
      );

      const calc = computeBookingFinancials({
        checkInDate: liveBooking.checkInDate,
        checkOutDate: liveBooking.checkOutDate,
        roomCount: Math.max(1, liveBooking.roomNumbers.length),
        nightlyRate: liveBooking.nightlyRate,
        extraCharges: liveBooking.extraCharges,
        extraChargesAmountOverride: liveBooking.extraChargesAmount,
        discountAmount: liveBooking.discountAmount,
        payments: nextPayments,
      });
      latestCalc = calc;

      const normalizedCreatedAt = toIsoTimestampString(liveBooking.createdAt) || nowIso;

      // Phase 2: ALL writes — preserve original dates, baseAmount, totalAmount & payment history (no auto-refund)
      coStage = 'tx_commit_checkout';
      const bookingPatch = stripUndefinedDeep({
        status: 'Checked Out',
        checkedOutAt: nowIso,
        checkedOutBy: verifiedActorEmail,
        actualCheckOutDate: todayIso,
        earlyCheckOut: liveIsEarlyCheckOut,
        earlyCheckOutReleasedRemaining: liveIsEarlyCheckOut ? releaseNow : undefined,
        earlyCheckOutPendingRelease: liveIsEarlyCheckOut ? pendingRelease : undefined,
        earlyCheckOutReason: liveIsEarlyCheckOut ? earlyCheckOutReason.slice(0, 160) : undefined,
        earlyCheckOutNotes: liveIsEarlyCheckOut ? earlyCheckOutNotes.slice(0, 400) : undefined,
        earlyCheckOutDecisionBy: liveIsEarlyCheckOut ? verifiedActorEmail : undefined,
        earlyCheckOutDecisionAt: liveIsEarlyCheckOut ? nowIso : undefined,
        ...(liveIsEarlyCheckOut && releaseNow
          ? {
              inventoryReleasedAt: nowIso,
              inventoryReleasedBy: verifiedActorEmail,
              inventoryReleaseReason:
                earlyCheckOutReason.slice(0, 200) || 'Released immediately during early check-out',
            }
          : {}),
        ...(liveIsEarlyCheckOut && !wantsRelease
          ? {
              inventoryRetainedAt: nowIso,
              inventoryRetainedBy: verifiedActorEmail,
              inventoryRetainedReason:
                (inventoryRetainedReason || earlyCheckOutReason || 'Retained by staff during early check-out').slice(0, 300),
            }
          : {}),
        payments: nextPayments,
        paidAmount: calc.paidAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: nowIso,
      }) as Record<string, unknown>;
      capturedWrites.bookingPatch = bookingPatch;
      capturedWrites.bookingMerged = rawLive ? { ...rawLive, ...bookingPatch } : bookingPatch;
      tx.update(doc(db, 'pms_bookings', liveBooking.id), bookingPatch);

      const folioPayload = {
        ...buildValidatedGuestFolio(
          {
            id: folioId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            guestName: liveBooking.guestName,
            guestPhone: liveBooking.guestPhone,
            roomNumbers: liveBooking.roomNumbers,
            nights: calc.nights,
            nightlyRate: calc.nightlyRate,
            baseAmount: calc.baseAmount,
            extraChargesAmount: calc.extraChargesAmount,
            discountAmount: calc.discountAmount,
            totalAmount: calc.totalAmount,
            paidAmount: calc.paidAmount,
            balanceAmount: calc.balanceAmount,
            paymentStatus: calc.folioPaymentStatus,
            folioStatus: calc.balanceAmount === 0 ? 'Settled' : 'Open',
            extraCharges: liveBooking.extraCharges || [],
            createdAt: normalizedCreatedAt,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      } as Record<string, unknown>;
      capturedWrites.folios = [folioPayload];
      tx.set(doc(db, 'pms_folios', folioId), folioPayload);

      if (finalPayment && finalPayment.amount > 0) {
        const payId = sanitizeFirestoreId(`pay-${liveBooking.id}-${finalPayment.id}`, 'pay');
        const payPayload = buildValidatedPaymentRecord({
          id: payId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          folioId,
          guestName: liveBooking.guestName,
          amount: finalPayment.amount,
          method: finalPayment.method,
          note: finalPayment.note || 'Final checkout settlement',
          status: 'Recorded',
          recordedBy: finalPayment.recordedBy || verifiedActorEmail,
          recordedAt: finalPayment.recordedAt || nowIso,
          createdByUid: uid,
        }) as unknown as Record<string, unknown>;
        capturedWrites.payments = [payPayload];
        tx.set(doc(db, 'pms_payments', payId), payPayload);
      }

      if (holdSnap.exists() || liveBooking.holdUntilDate) {
        const holdPayload = {
          ...buildValidatedReservationHold(
            {
              id: holdId,
              bookingId: liveBooking.id,
              bookingReference: liveBooking.reference,
              guestName: liveBooking.guestName,
              guestPhone: liveBooking.guestPhone,
              roomNumbers: liveBooking.roomNumbers,
              holdUntilDate: liveBooking.holdUntilDate || '',
              holdUntilTime: liveBooking.holdUntilTime || '',
              status: 'Released',
              notes: liveIsEarlyCheckOut
                ? releaseNow
                  ? 'Early check-out with remaining dates released'
                  : pendingRelease
                    ? 'Early check-out — pending housekeeping completion for inventory release'
                    : 'Early check-out with remaining dates retained'
                : 'Checked out',
            },
            uid
          ),
          updatedAt: serverTimestamp(),
        } as Record<string, unknown>;
        capturedWrites.holds = [holdPayload];
        tx.set(holdRef, holdPayload);
      }

      capturedWrites.rooms = [];
      capturedWrites.housekeeping = [];
      capturedWrites.assignments = [];

      for (const roomNo of liveBooking.roomNumbers) {
        const base = roomReads.get(roomNo);
        if (!base || base.currentBookingId === liveBooking.id || !base.currentBookingId) {
          const roomPayload = stripUndefinedDeep({
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            category: base?.category || 'Furnished AC Double Room',
            status: 'Housekeeping',
            housekeeping: 'Needs Cleaning',
            tariff: base?.tariff || liveBooking.nightlyRate || 2200,
            currentGuestName: '',
            currentBookingId: '',
            holdUntilDate: '',
            holdUntilTime: '',
            notes: base?.notes || '',
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          }) as Record<string, unknown>;
          capturedWrites.rooms.push(roomPayload);
          tx.set(doc(db, 'pms_rooms', `room-${roomNo}`), roomPayload);

          const hkPayload = {
            ...buildValidatedHousekeepingRecord(
              {
                id: `hk-room-${roomNo}`,
                roomNumber: roomNo,
                floor: base?.floor || Number(roomNo[0]) || 1,
                roomStatus: 'Housekeeping',
                housekeepingStatus: 'Needs Cleaning',
                notes: base?.notes || '',
              },
              uid
            ),
            updatedAt: serverTimestamp(),
          } as Record<string, unknown>;
          capturedWrites.housekeeping.push(hkPayload);
          tx.set(doc(db, 'pms_housekeeping', `hk-room-${roomNo}`), hkPayload);
        }

        const asgId = sanitizeFirestoreId(`asg-${liveBooking.id}-${roomNo}`, 'asg');
        const asgPayload = {
          ...buildValidatedRoomAssignment(
            {
              id: asgId,
              bookingId: liveBooking.id,
              bookingReference: liveBooking.reference,
              roomNumber: roomNo,
              floor: base?.floor || Number(roomNo[0]) || 1,
              guestName: liveBooking.guestName,
              checkInDate: liveBooking.checkInDate,
              checkOutDate: liveBooking.checkOutDate,
              status: 'Checked Out',
              nightlyRate: liveBooking.nightlyRate,
              assignedAt: normalizedCreatedAt,
              releasedAt: nowIso,
            },
            uid
          ),
          updatedAt: serverTimestamp(),
        } as Record<string, unknown>;
        capturedWrites.assignments.push(asgPayload);
        tx.set(doc(db, 'pms_room_assignments', asgId), asgPayload);

        for (const stayDate of stayDates) {
          const lockId = sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock');
          const isRemainingNight = liveIsEarlyCheckOut && stayDate >= todayIso;
          const lockStatus = isRemainingNight
            ? releaseNow
              ? 'Released'
              : 'Reserved'
            : 'Checked Out';
          const lockPayload = {
            ...buildValidatedRoomAssignment(
              {
                id: lockId,
                bookingId: liveBooking.id,
                bookingReference: liveBooking.reference,
                roomNumber: roomNo,
                floor: base?.floor || Number(roomNo[0]) || 1,
                guestName: liveBooking.guestName,
                checkInDate: stayDate,
                checkOutDate: stayDate,
                status: lockStatus,
                nightlyRate: liveBooking.nightlyRate,
                assignedAt: normalizedCreatedAt,
                ...(lockStatus !== 'Reserved' ? { releasedAt: nowIso } : {}),
              },
              uid
            ),
            updatedAt: serverTimestamp(),
          } as Record<string, unknown>;
          capturedWrites.assignments.push(lockPayload);
          tx.set(doc(db, 'pms_room_assignments', lockId), lockPayload);
        }
      }
    });
  } catch (err) {
    if (isFirestorePermissionDenied(err)) {
      const diagMessage = await diagnoseEarlyCheckoutPermissionDenied({
        action: 'checkout',
        stage: coStage,
        booking,
        session,
        rawError: err,
        capturedWrites,
      });
      throw new PmsTransactionValidationError(diagMessage);
    }
    throw err;
  }

  await recordAuditLog({
    action: isEarlyCheckOut ? 'guest_checked_out_early' : 'guest_checked_out',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: booking.status,
    newSummary: `Checked Out${
      isEarlyCheckOut
        ? releaseNow
          ? ' (Early · remaining nights released immediately)'
          : pendingRelease
            ? ' (Early · release queued for housekeeping Clean)'
            : ` (Early · remaining nights retained${inventoryRetainedReason ? `: ${inventoryRetainedReason}` : ''})`
        : ''
    } · Paid ₹${latestCalc.paidAmount} · Balance ₹${latestCalc.balanceAmount} -> Rooms Needs Cleaning`,
    actorEmail,
    actorRole,
  });
}

function isFirestorePermissionDenied(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  const code = typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code || '').toLowerCase()
    : '';
  return (
    code === 'permission-denied' ||
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  );
}

function describeFieldType(val: unknown): string {
  if (val === undefined) return 'missing';
  if (val === null) return 'null';
  if (Array.isArray(val)) return `array(${val.length})`;
  if (typeof val === 'object') {
    if ('toDate' in (val as Record<string, unknown>) || 'seconds' in (val as Record<string, unknown>)) {
      return 'timestamp';
    }
    return 'map';
  }
  return typeof val;
}

const REQUIRED_BOOKING_RULE_KEYS = [
  'reference',
  'bookingKind',
  'guestName',
  'guestPhone',
  'checkInDate',
  'status',
  'createdBy',
];

const ALLOWED_BOOKING_RULE_KEYS = new Set([
  'id', 'reference', 'bookingKind', 'bookingSource', 'guestName', 'guestPhone', 'guestEmail',
  'roomNumbers', 'checkInDate', 'checkOutDate', 'guestsCount', 'adults', 'children',
  'nights', 'nightlyRate', 'baseAmount', 'extraChargesAmount', 'discountAmount',
  'totalAmount', 'advanceAmount', 'paidAmount', 'balanceAmount', 'paymentStatus',
  'payments', 'extraCharges', 'status', 'holdUntilDate', 'holdUntilTime',
  'sourceEnquiryId', 'sourceEnquiryRef', 'checkedInAt', 'checkedInBy',
  'checkedOutAt', 'checkedOutBy', 'earlyCheckOut', 'earlyCheckOutReleasedRemaining',
  'earlyCheckOutPendingRelease', 'actualCheckOutDate', 'earlyCheckOutReason',
  'earlyCheckOutNotes', 'earlyCheckOutDecisionBy', 'earlyCheckOutDecisionAt',
  'inventoryReleasedAt', 'inventoryReleasedBy', 'inventoryReleaseReason',
  'inventoryRetainedAt', 'inventoryRetainedBy', 'inventoryRetainedReason',
  'extendedFromCheckOutDate', 'extensionHistory', 'roomMoveHistory',
  'noShowAt', 'noShowBy', 'noShowReason',
  'cancelledAt', 'cancelledBy', 'cancellationReason',
  'notes', 'createdBy', 'createdAt', 'updatedAt',
]);

export interface CapturedPmsRuleWrites {
  bookingPatch?: Record<string, unknown>;
  bookingMerged?: Record<string, unknown>;
  rooms?: Record<string, unknown>[];
  housekeeping?: Record<string, unknown>[];
  folios?: Record<string, unknown>[];
  payments?: Record<string, unknown>[];
  holds?: Record<string, unknown>[];
  assignments?: Record<string, unknown>[];
}

const RULE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isMapObject(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function isRuleNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function checkStr(
  issues: string[],
  prefix: string,
  data: Record<string, unknown>,
  key: string,
  required: boolean,
  minLen: number,
  maxLen: number
): void {
  if (!(key in data)) {
    if (required) issues.push(`${prefix}.${key}:missing`);
    return;
  }
  const v = data[key];
  if (typeof v !== 'string') {
    issues.push(`${prefix}.${key}:type=${describeFieldType(v)}`);
    return;
  }
  if (v.length < minLen) issues.push(`${prefix}.${key}:len=${v.length}<${minLen}`);
  if (v.length > maxLen) issues.push(`${prefix}.${key}:len=${v.length}>${maxLen}`);
}

function checkNum(
  issues: string[],
  prefix: string,
  data: Record<string, unknown>,
  key: string,
  required: boolean,
  minVal: number,
  maxVal: number
): void {
  if (!(key in data)) {
    if (required) issues.push(`${prefix}.${key}:missing`);
    return;
  }
  const v = data[key];
  if (!isRuleNumber(v)) {
    issues.push(`${prefix}.${key}:type=${describeFieldType(v)}`);
    return;
  }
  if (v < minVal || v > maxVal) {
    issues.push(`${prefix}.${key}:val=${v}_out_of_${minVal}..${maxVal}`);
  }
}

function checkBool(
  issues: string[],
  prefix: string,
  data: Record<string, unknown>,
  key: string,
  required: boolean
): void {
  if (!(key in data)) {
    if (required) issues.push(`${prefix}.${key}:missing`);
    return;
  }
  if (typeof data[key] !== 'boolean') {
    issues.push(`${prefix}.${key}:type=${describeFieldType(data[key])}`);
  }
}

function checkEnum(
  issues: string[],
  prefix: string,
  data: Record<string, unknown>,
  key: string,
  required: boolean,
  allowed: readonly string[]
): void {
  if (!(key in data)) {
    if (required) issues.push(`${prefix}.${key}:missing`);
    return;
  }
  const v = data[key];
  if (typeof v !== 'string' || !allowed.includes(v)) {
    issues.push(`${prefix}.${key}:invalid=${String(v)}`);
  }
}

function checkList(
  issues: string[],
  prefix: string,
  data: Record<string, unknown>,
  key: string,
  required: boolean,
  maxLen: number,
  firstElemType: 'string' | 'map'
): void {
  if (!(key in data)) {
    if (required) issues.push(`${prefix}.${key}:missing`);
    return;
  }
  const v = data[key];
  if (!Array.isArray(v)) {
    issues.push(`${prefix}.${key}:type=${describeFieldType(v)}`);
    return;
  }
  if (v.length > maxLen) issues.push(`${prefix}.${key}:size=${v.length}>${maxLen}`);
  if (v.length > 0) {
    const ok = firstElemType === 'string' ? typeof v[0] === 'string' : isMapObject(v[0]);
    if (!ok) issues.push(`${prefix}.${key}[0]:type=${describeFieldType(v[0])}`);
  }
}

function checkKeys(
  issues: string[],
  prefix: string,
  data: Record<string, unknown>,
  required: readonly string[],
  allowed: Set<string>
): void {
  for (const k of required) {
    if (!(k in data)) issues.push(`${prefix}.${k}:missing_req`);
  }
  for (const k of Object.keys(data)) {
    if (!allowed.has(k)) issues.push(`${prefix}.${k}:extra_key`);
  }
}

function isTimestampOrIsoVal(val: unknown): boolean {
  if (typeof val === 'string') return val.length <= 40;
  if (val !== null && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    return (
      typeof obj.toDate === 'function' ||
      typeof obj.seconds === 'number' ||
      typeof obj._methodName === 'string'
    );
  }
  return false;
}

function checkTimestampOrIso(
  issues: string[],
  prefix: string,
  data: Record<string, unknown>,
  key: string,
  required: boolean
): void {
  if (!(key in data)) {
    if (required) issues.push(`${prefix}.${key}:missing`);
    return;
  }
  if (!isTimestampOrIsoVal(data[key])) {
    issues.push(`${prefix}.${key}:type=${describeFieldType(data[key])}`);
  }
}

const ALLOWED_PAYMENT_ENTRY_KEYS = new Set([
  'id', 'amount', 'method', 'kind', 'note', 'recordedBy', 'recordedAt',
]);

function checkPaymentEntry(
  issues: string[],
  prefix: string,
  entry: unknown
): void {
  if (!isMapObject(entry)) {
    issues.push(`${prefix}.payments[0]:type=${describeFieldType(entry)}`);
    return;
  }
  checkKeys(issues, `${prefix}.payments[0]`, entry, ['id', 'amount', 'method'], ALLOWED_PAYMENT_ENTRY_KEYS);
  checkStr(issues, `${prefix}.payments[0]`, entry, 'id', true, 1, 128);
  checkNum(issues, `${prefix}.payments[0]`, entry, 'amount', true, 0, 10000000);
  checkEnum(issues, `${prefix}.payments[0]`, entry, 'method', true, ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Advance']);
  checkEnum(issues, `${prefix}.payments[0]`, entry, 'kind', false, ['Payment', 'Refund']);
  checkStr(issues, `${prefix}.payments[0]`, entry, 'note', false, 0, 300);
  checkStr(issues, `${prefix}.payments[0]`, entry, 'recordedBy', false, 0, 180);
  checkTimestampOrIso(issues, `${prefix}.payments[0]`, entry, 'recordedAt', false);
}

const ALLOWED_ROOM_KEYS = new Set([
  'roomNumber', 'floor', 'category', 'status', 'housekeeping',
  'tariff', 'currentGuestName', 'currentBookingId',
  'holdUntilDate', 'holdUntilTime', 'notes', 'updatedBy', 'updatedAt',
]);
const ALLOWED_ASG_KEYS = new Set([
  'id', 'bookingId', 'bookingReference', 'roomNumber', 'floor', 'guestName',
  'checkInDate', 'checkOutDate', 'status', 'nightlyRate', 'assignedAt',
  'releasedAt', 'updatedBy', 'updatedAt',
]);
const ALLOWED_FOLIO_KEYS = new Set([
  'id', 'bookingId', 'bookingReference', 'guestName', 'guestPhone', 'roomNumbers',
  'nights', 'nightlyRate', 'baseAmount', 'extraChargesAmount', 'discountAmount',
  'totalAmount', 'paidAmount', 'balanceAmount', 'paymentStatus', 'folioStatus',
  'extraCharges', 'updatedBy', 'updatedAt', 'createdAt',
]);
const ALLOWED_PAY_KEYS = new Set([
  'id', 'bookingId', 'bookingReference', 'folioId', 'guestName', 'amount',
  'method', 'note', 'status', 'recordedBy', 'recordedAt', 'createdByUid',
]);
const ALLOWED_HOLD_KEYS = new Set([
  'id', 'bookingId', 'bookingReference', 'guestName', 'guestPhone', 'roomNumbers',
  'holdUntilDate', 'holdUntilTime', 'status', 'notes', 'updatedBy', 'updatedAt',
]);
const ALLOWED_HK_KEYS = new Set([
  'id', 'roomNumber', 'floor', 'roomStatus', 'housekeepingStatus', 'assignedStaff',
  'lastCleanedAt', 'notes', 'updatedBy', 'updatedAt',
]);

/**
 * Pure mirror of firestore.rules validators for all 7 PMS collections.
 * Returns empty array if every payload satisfies local firestore.rules constraints.
 */
export function validateFirestoreRulePayloads(writes: CapturedPmsRuleWrites): string[] {
  const issues: string[] = [];

  if (writes.bookingMerged) {
    const d = writes.bookingMerged;
    const p = 'booking';
    checkKeys(issues, p, d, REQUIRED_BOOKING_RULE_KEYS, ALLOWED_BOOKING_RULE_KEYS);
    checkStr(issues, p, d, 'reference', true, 2, 40);
    checkEnum(issues, p, d, 'bookingKind', true, ['Room Stay', 'Banquet Event', 'Corporate Group']);
    checkStr(issues, p, d, 'guestName', true, 2, 120);
    checkStr(issues, p, d, 'guestPhone', true, 6, 30);
    checkStr(issues, p, d, 'checkInDate', true, 8, 20);
    checkEnum(issues, p, d, 'status', true, ['Pending', 'Reserved', 'Confirmed', 'Checked In', 'Checked Out', 'Cancelled']);
    checkStr(issues, p, d, 'createdBy', true, 0, 128);
    checkStr(issues, p, d, 'id', false, 0, 128);
    checkStr(issues, p, d, 'guestEmail', false, 0, 180);
    checkStr(issues, p, d, 'checkOutDate', false, 0, 20);
    checkTimestampOrIso(issues, p, d, 'checkedInAt', false);
    checkStr(issues, p, d, 'checkedInBy', false, 0, 180);
    checkTimestampOrIso(issues, p, d, 'checkedOutAt', false);
    checkStr(issues, p, d, 'checkedOutBy', false, 0, 180);
    checkTimestampOrIso(issues, p, d, 'cancelledAt', false);
    checkStr(issues, p, d, 'cancelledBy', false, 0, 180);
    checkTimestampOrIso(issues, p, d, 'createdAt', false);
    checkTimestampOrIso(issues, p, d, 'updatedAt', false);
    checkBool(issues, p, d, 'earlyCheckOut', false);
    checkBool(issues, p, d, 'earlyCheckOutReleasedRemaining', false);
    checkBool(issues, p, d, 'earlyCheckOutPendingRelease', false);
    checkStr(issues, p, d, 'actualCheckOutDate', false, 0, 20);
    checkStr(issues, p, d, 'earlyCheckOutReason', false, 0, 160);
    checkStr(issues, p, d, 'earlyCheckOutNotes', false, 0, 400);
    checkStr(issues, p, d, 'earlyCheckOutDecisionBy', false, 0, 180);
    checkTimestampOrIso(issues, p, d, 'earlyCheckOutDecisionAt', false);
    checkTimestampOrIso(issues, p, d, 'inventoryReleasedAt', false);
    checkStr(issues, p, d, 'inventoryReleasedBy', false, 0, 180);
    checkStr(issues, p, d, 'inventoryReleaseReason', false, 0, 300);
    checkTimestampOrIso(issues, p, d, 'inventoryRetainedAt', false);
    checkStr(issues, p, d, 'inventoryRetainedBy', false, 0, 180);
    checkStr(issues, p, d, 'inventoryRetainedReason', false, 0, 300);
    checkStr(issues, p, d, 'extendedFromCheckOutDate', false, 0, 20);
    checkList(issues, p, d, 'extensionHistory', false, 30, 'map');
    checkList(issues, p, d, 'roomMoveHistory', false, 30, 'map');
    checkTimestampOrIso(issues, p, d, 'noShowAt', false);
    checkStr(issues, p, d, 'noShowBy', false, 0, 180);
    checkStr(issues, p, d, 'noShowReason', false, 0, 300);
    checkList(issues, p, d, 'roomNumbers', false, 40, 'string');
    checkList(issues, p, d, 'payments', false, 50, 'map');
    if (Array.isArray(d.payments) && d.payments.length > 0) {
      checkPaymentEntry(issues, p, d.payments[0]);
    }
    checkList(issues, p, d, 'extraCharges', false, 50, 'map');
    checkNum(issues, p, d, 'adults', false, 1, 200);
    checkNum(issues, p, d, 'children', false, 0, 200);
    checkNum(issues, p, d, 'nights', false, 1, 365);
    checkNum(issues, p, d, 'nightlyRate', false, 0, 100000);
    checkNum(issues, p, d, 'baseAmount', false, 0, 10000000);
    checkNum(issues, p, d, 'extraChargesAmount', false, 0, 10000000);
    checkNum(issues, p, d, 'discountAmount', false, 0, 10000000);
    checkNum(issues, p, d, 'advanceAmount', false, 0, 10000000);
    checkNum(issues, p, d, 'totalAmount', false, 0, 10000000);
    checkNum(issues, p, d, 'paidAmount', false, 0, 10000000);
    checkNum(issues, p, d, 'balanceAmount', false, 0, 10000000);
    checkEnum(issues, p, d, 'paymentStatus', false, ['Unpaid', 'Partial', 'Paid', 'Refunded']);
    checkStr(issues, p, d, 'notes', false, 0, 600);
    checkStr(issues, p, d, 'cancellationReason', false, 0, 300);
  }

  for (const r of writes.rooms || []) {
    const p = `room(${String(r.roomNumber || '?')})`;
    checkKeys(issues, p, r, ['roomNumber', 'floor', 'status', 'housekeeping', 'tariff', 'updatedBy'], ALLOWED_ROOM_KEYS);
    checkStr(issues, p, r, 'roomNumber', true, 1, 16);
    checkNum(issues, p, r, 'floor', true, 1, 20);
    checkEnum(issues, p, r, 'status', true, ['Available', 'Occupied', 'Reserved', 'Housekeeping', 'Maintenance']);
    checkEnum(issues, p, r, 'housekeeping', true, ['Clean', 'Inspecting', 'Needs Cleaning']);
    checkNum(issues, p, r, 'tariff', true, 0, 100000);
    checkStr(issues, p, r, 'updatedBy', true, 0, 128);
    checkStr(issues, p, r, 'category', false, 0, 80);
    checkStr(issues, p, r, 'currentGuestName', false, 0, 120);
    checkStr(issues, p, r, 'currentBookingId', false, 0, 128);
    checkStr(issues, p, r, 'holdUntilDate', false, 0, 20);
    checkStr(issues, p, r, 'holdUntilTime', false, 0, 20);
    checkStr(issues, p, r, 'notes', false, 0, 300);
  }

  for (const f of writes.folios || []) {
    const p = `folio`;
    checkKeys(issues, p, f, ['id', 'bookingId', 'bookingReference', 'guestName', 'totalAmount', 'paidAmount', 'balanceAmount', 'paymentStatus', 'folioStatus', 'updatedBy'], ALLOWED_FOLIO_KEYS);
    if (typeof f.id !== 'string' || !RULE_ID_REGEX.test(f.id)) issues.push(`${p}.id:invalid`);
    if (typeof f.bookingId !== 'string' || !RULE_ID_REGEX.test(f.bookingId)) issues.push(`${p}.bookingId:invalid`);
    checkStr(issues, p, f, 'bookingReference', true, 2, 40);
    checkStr(issues, p, f, 'guestName', true, 2, 120);
    checkNum(issues, p, f, 'totalAmount', true, 0, 10000000);
    checkNum(issues, p, f, 'paidAmount', true, 0, 10000000);
    checkNum(issues, p, f, 'balanceAmount', true, 0, 10000000);
    checkEnum(issues, p, f, 'paymentStatus', true, ['Unpaid', 'Partial', 'Paid']);
    checkEnum(issues, p, f, 'folioStatus', true, ['Open', 'Settled', 'Void']);
    checkStr(issues, p, f, 'updatedBy', true, 0, 128);
    checkStr(issues, p, f, 'guestPhone', false, 0, 30);
    checkList(issues, p, f, 'roomNumbers', false, 40, 'string');
    checkList(issues, p, f, 'extraCharges', false, 50, 'map');
  }

  for (const pay of writes.payments || []) {
    const p = `payment`;
    checkKeys(issues, p, pay, ['id', 'bookingId', 'bookingReference', 'folioId', 'guestName', 'amount', 'method', 'status', 'recordedBy', 'recordedAt', 'createdByUid'], ALLOWED_PAY_KEYS);
    if (typeof pay.id !== 'string' || !RULE_ID_REGEX.test(pay.id)) issues.push(`${p}.id:invalid`);
    if (typeof pay.bookingId !== 'string' || !RULE_ID_REGEX.test(pay.bookingId)) issues.push(`${p}.bookingId:invalid`);
    if (typeof pay.folioId !== 'string' || !RULE_ID_REGEX.test(pay.folioId)) issues.push(`${p}.folioId:invalid`);
    checkStr(issues, p, pay, 'bookingReference', true, 2, 40);
    checkStr(issues, p, pay, 'guestName', true, 2, 120);
    checkNum(issues, p, pay, 'amount', true, 0, 10000000);
    checkEnum(issues, p, pay, 'method', true, ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Advance']);
    checkEnum(issues, p, pay, 'status', true, ['Recorded', 'Refunded', 'Void']);
    checkStr(issues, p, pay, 'recordedBy', true, 0, 180);
    checkStr(issues, p, pay, 'recordedAt', true, 0, 40);
    checkStr(issues, p, pay, 'createdByUid', true, 0, 128);
    checkStr(issues, p, pay, 'note', false, 0, 300);
  }

  for (const h of writes.holds || []) {
    const p = `hold`;
    checkKeys(issues, p, h, ['id', 'bookingId', 'bookingReference', 'guestName', 'roomNumbers', 'status', 'updatedBy'], ALLOWED_HOLD_KEYS);
    if (typeof h.id !== 'string' || !RULE_ID_REGEX.test(h.id)) issues.push(`${p}.id:invalid`);
    if (typeof h.bookingId !== 'string' || !RULE_ID_REGEX.test(h.bookingId)) issues.push(`${p}.bookingId:invalid`);
    checkStr(issues, p, h, 'bookingReference', true, 2, 40);
    checkStr(issues, p, h, 'guestName', true, 2, 120);
    checkList(issues, p, h, 'roomNumbers', true, 40, 'string');
    checkEnum(issues, p, h, 'status', true, ['Active', 'Extended', 'Converted', 'Released', 'Expired']);
    checkStr(issues, p, h, 'updatedBy', true, 0, 128);
    checkStr(issues, p, h, 'guestPhone', false, 0, 30);
    checkStr(issues, p, h, 'holdUntilDate', false, 0, 20);
    checkStr(issues, p, h, 'holdUntilTime', false, 0, 20);
    checkStr(issues, p, h, 'notes', false, 0, 300);
  }

  for (const hk of writes.housekeeping || []) {
    const p = `hk(${String(hk.roomNumber || '?')})`;
    checkKeys(issues, p, hk, ['id', 'roomNumber', 'floor', 'roomStatus', 'housekeepingStatus', 'updatedBy'], ALLOWED_HK_KEYS);
    if (typeof hk.id !== 'string' || !RULE_ID_REGEX.test(hk.id)) issues.push(`${p}.id:invalid`);
    checkStr(issues, p, hk, 'roomNumber', true, 1, 16);
    checkNum(issues, p, hk, 'floor', true, 1, 20);
    checkEnum(issues, p, hk, 'roomStatus', true, ['Available', 'Occupied', 'Reserved', 'Housekeeping', 'Maintenance']);
    checkEnum(issues, p, hk, 'housekeepingStatus', true, ['Clean', 'Inspecting', 'Needs Cleaning']);
    checkStr(issues, p, hk, 'updatedBy', true, 0, 128);
    checkStr(issues, p, hk, 'assignedStaff', false, 0, 120);
    checkStr(issues, p, hk, 'lastCleanedAt', false, 0, 40);
    checkStr(issues, p, hk, 'notes', false, 0, 300);
  }

  for (const a of writes.assignments || []) {
    const p = `asg(${String(a.id || '?').slice(0, 18)})`;
    checkKeys(issues, p, a, ['id', 'bookingId', 'bookingReference', 'roomNumber', 'floor', 'guestName', 'checkInDate', 'checkOutDate', 'status', 'updatedBy'], ALLOWED_ASG_KEYS);
    if (typeof a.id !== 'string' || !RULE_ID_REGEX.test(a.id)) issues.push(`${p}.id:invalid`);
    if (typeof a.bookingId !== 'string' || !RULE_ID_REGEX.test(a.bookingId)) issues.push(`${p}.bookingId:invalid`);
    checkStr(issues, p, a, 'bookingReference', true, 2, 40);
    checkStr(issues, p, a, 'roomNumber', true, 1, 16);
    checkNum(issues, p, a, 'floor', true, 1, 20);
    checkStr(issues, p, a, 'guestName', true, 2, 120);
    checkStr(issues, p, a, 'checkInDate', true, 8, 20);
    checkStr(issues, p, a, 'checkOutDate', true, 8, 20);
    checkEnum(issues, p, a, 'status', true, ['Reserved', 'Checked In', 'Checked Out', 'Released']);
    checkStr(issues, p, a, 'updatedBy', true, 0, 128);
    checkNum(issues, p, a, 'nightlyRate', false, 0, 100000);
    checkTimestampOrIso(issues, p, a, 'assignedAt', false);
    checkTimestampOrIso(issues, p, a, 'releasedAt', false);
    checkTimestampOrIso(issues, p, a, 'updatedAt', false);
  }

  return issues;
}

async function probeExactNoOpUpdate(
  collectionName: string,
  docId: string,
  preferredFields: Array<{ key: string; matchVal?: unknown }>
): Promise<string> {
  try {
    const ref = doc(db, collectionName, docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return 'missing';
    const raw = snap.data() as Record<string, unknown>;
    for (const f of preferredFields) {
      if (raw[f.key] !== undefined && (f.matchVal === undefined || raw[f.key] === f.matchVal)) {
        try {
          await updateDoc(ref, { [f.key]: raw[f.key] });
          return 'OK';
        } catch {
          return 'DENIED';
        }
      }
    }
    return 'skipped';
  } catch {
    return 'readDenied';
  }
}

async function diagnoseEarlyCheckoutPermissionDenied(params: {
  action: 'release' | 'retain' | 'checkout';
  stage: string;
  booking: PmsBookingRecord;
  session: AdminWriteSessionCheck;
  rawError: unknown;
  capturedWrites?: CapturedPmsRuleWrites;
}): Promise<string> {
  const { action, stage, booking, session, rawError, capturedWrites } = params;
  const idValid = RULE_ID_REGEX.test(booking.id);
  const details: string[] = [
    `op=${action}`,
    `stage=${stage}`,
    `project=${firebaseProjectId}`,
    `db=${firestoreDatabaseId}`,
    `idValid=${idValid}`,
    `uid=${session.uid ? session.uid.slice(0, 12) + '...' : 'none'}`,
    `email=${session.email || 'none'}`,
    `primaryOwner=${session.email.toLowerCase() === ADMIN_AUTHORIZED_EMAIL.toLowerCase()}`,
    `role=${session.role}`,
    `rooms=${booking.roomNumbers?.length || 0}`,
  ];

  // Safe Auth token claims inspection (never logs the raw token string)
  const currentUser = auth.currentUser;
  let firebaseAuthState = 'missing';
  if (currentUser) {
    try {
      const tokenResult = await currentUser.getIdTokenResult(false);
      const claimEmailVerified = tokenResult.claims?.email_verified === true;
      firebaseAuthState = claimEmailVerified ? 'VERIFIED' : 'UNVERIFIED_CLAIM';
      details.push(
        `authState=${firebaseAuthState}`,
        `provider=${tokenResult.signInProvider || 'unknown'}`,
        `tokenExp=${tokenResult.expirationTime || 'unknown'}`
      );
    } catch {
      firebaseAuthState = 'TOKEN_CHECK_FAILED';
      details.push(`authState=${firebaseAuthState}`);
    }
  } else {
    details.push('authState=NO_USER');
  }

  // 1) Pure local mirror check against hardened firestore.rules (NOT live deployed rules)
  let ruleViolations: string[] = [];
  if (capturedWrites) {
    ruleViolations = validateFirestoreRulePayloads(capturedWrites);
    details.push(
      `localRulesMirror=${ruleViolations.length === 0 ? 'PASS' : 'FAIL'}`,
      'deployedRulesVerified=false'
    );
    if (ruleViolations.length > 0) {
      details.push(`ruleViolations=[${ruleViolations.slice(0, 6).join('; ')}]`);
    }
    if (capturedWrites.bookingPatch) {
      details.push(`patchKeys=[${Object.keys(capturedWrites.bookingPatch).join(',')}]`);
    }
  }

  // 2) Non-destructive exact-value no-op probes (writes back exact existing values, zero state change)
  if (!session.email || session.email.toLowerCase() !== ADMIN_AUTHORIZED_EMAIL.toLowerCase()) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', session.uid));
      if (!adminSnap.exists()) {
        details.push('adminsDoc=missing');
      } else {
        const ad = adminSnap.data() as Record<string, unknown>;
        details.push(`adminsDoc=role:${String(ad.role)}/active:${String(ad.active)}`);
      }
    } catch {
      details.push('adminsDoc=unreadable');
    }
  }

  let bookingNoOp = 'skipped';
  try {
    const bookingRef = doc(db, 'pms_bookings', booking.id);
    const liveSnap = await getDoc(bookingRef);
    details.push(`bookingPath=pms_bookings/${booking.id}`);
    if (!liveSnap.exists()) {
      details.push('bookingDoc=missing');
    } else {
      const raw = liveSnap.data() as Record<string, unknown>;
      const rawPayments = Array.isArray(raw.payments) ? raw.payments : [];
      const firstPayKeys =
        rawPayments.length > 0 && rawPayments[0] !== null && typeof rawPayments[0] === 'object'
          ? Object.keys(rawPayments[0] as Record<string, unknown>).join('|')
          : 'none';
      details.push(
        `status=${String(raw.status)}`,
        `earlyCheckOut=${describeFieldType(raw.earlyCheckOut)}:${String(raw.earlyCheckOut)}`,
        `checkedInAt=${describeFieldType(raw.checkedInAt)}`,
        `checkedInBy=${describeFieldType(raw.checkedInBy)}`,
        `checkedOutAt=${describeFieldType(raw.checkedOutAt)}`,
        `cancelledAt=${describeFieldType(raw.cancelledAt)}`,
        `createdAt=${describeFieldType(raw.createdAt)}`,
        `updatedAt=${describeFieldType(raw.updatedAt)}`,
        `rawPayCount=${rawPayments.length}`,
        `rawPay0Keys=${firstPayKeys}`
      );
      if (raw.updatedAt !== undefined) {
        try {
          await updateDoc(bookingRef, { updatedAt: raw.updatedAt });
          bookingNoOp = 'OK';
        } catch (noOpErr) {
          const code =
            typeof noOpErr === 'object' && noOpErr !== null && 'code' in noOpErr
              ? String((noOpErr as { code?: unknown }).code || '')
              : 'err';
          bookingNoOp = `DENIED(${code})`;
        }
        details.push(`bookingNoOp=${bookingNoOp}`);
      }
    }
  } catch {
    details.push('bookingRead=denied');
  }

  // Probe ALL affected rooms, housekeeping, folio, hold, assignments, and locks
  const deniedTargets: string[] = [];
  const roomList = (booking.roomNumbers || []).slice(0, 10);
  if (roomList.length > 0) {
    const roomStatuses = await Promise.all(
      roomList.map(async (roomNo) => {
        const res = await probeExactNoOpUpdate('pms_rooms', `room-${roomNo}`, [
          { key: 'updatedBy', matchVal: session.uid },
          { key: 'roomNumber' },
        ]);
        if (res === 'DENIED') deniedTargets.push(`pms_rooms/room-${roomNo}`);
        return `${roomNo}:${res}`;
      })
    );
    details.push(`roomProbes=[${roomStatuses.join(',')}]`);

    if (action === 'checkout') {
      const hkStatuses = await Promise.all(
        roomList.map(async (roomNo) => {
          const res = await probeExactNoOpUpdate('pms_housekeeping', `hk-room-${roomNo}`, [
            { key: 'updatedBy', matchVal: session.uid },
            { key: 'roomNumber' },
          ]);
          if (res === 'DENIED') deniedTargets.push(`pms_housekeeping/hk-room-${roomNo}`);
          return `${roomNo}:${res}`;
        })
      );
      details.push(`hkProbes=[${hkStatuses.join(',')}]`);
    }
  }

  if (capturedWrites?.folios?.[0]?.id) {
    const folioId = String(capturedWrites.folios[0].id);
    const res = await probeExactNoOpUpdate('pms_folios', folioId, [
      { key: 'updatedBy', matchVal: session.uid },
      { key: 'bookingId', matchVal: booking.id },
    ]);
    if (res === 'DENIED') deniedTargets.push(`pms_folios/${folioId}`);
    details.push(`folioNoOp=${res}`);
  }

  if (capturedWrites?.holds?.[0]?.id) {
    const holdId = String(capturedWrites.holds[0].id);
    const res = await probeExactNoOpUpdate('pms_reservation_holds', holdId, [
      { key: 'updatedBy', matchVal: session.uid },
      { key: 'bookingId', matchVal: booking.id },
    ]);
    if (res === 'DENIED') deniedTargets.push(`pms_reservation_holds/${holdId}`);
    details.push(`holdNoOp=${res}`);
  }

  if (capturedWrites?.assignments && capturedWrites.assignments.length > 0) {
    const sampleAsg = capturedWrites.assignments.slice(0, 10);
    const asgResults = await Promise.all(
      sampleAsg.map(async (a) => {
        const docId = String(a.id || '');
        const res = await probeExactNoOpUpdate('pms_room_assignments', docId, [
          { key: 'updatedBy', matchVal: session.uid },
          { key: 'bookingId', matchVal: booking.id },
        ]);
        if (res === 'DENIED') deniedTargets.push(`pms_room_assignments/${docId}`);
        return `${docId.slice(0, 16)}:${res}`;
      })
    );
    details.push(`asgProbes=[${asgResults.join(',')}]`);
  }

  if (deniedTargets.length > 0) {
    details.push(`deniedTargets=[${deniedTargets.join(',')}]`);
  }
  details.push('liveWrite=DENIED');

  const rawMsg = rawError instanceof Error ? rawError.message : String(rawError ?? '');
  const summary = details.join(', ');
  console.error('[PMS Permission Denied]', summary, rawMsg);

  if (!idValid) {
    return `Firestore denied write permission because booking ID "${booking.id}" does not match allowed ID characters [a-zA-Z0-9_-]. (${summary})`;
  }
  if (ruleViolations.length > 0) {
    return `Local security-rule mirror found field violation(s): ${ruleViolations.slice(0, 6).join(', ')}. [Diag: ${summary}]`;
  }
  if (deniedTargets.length > 0) {
    return `Firestore denied no-op write on target document(s): ${deniedTargets.join(', ')}. [Diag: ${summary}]`;
  }
  if (bookingNoOp === 'OK') {
    return `Firebase Auth (${firebaseAuthState}) and base document no-op probes succeeded, and local rules mirror passed (deployed rules not remotely verified) — live deployed rules on ${firestoreDatabaseId} are rejecting the new checkout/early-release fields or a newly written payment/assignment doc. [Diag: ${summary}]`;
  }
  return `Firestore denied write permission. Verify live deployed security rules on ${firestoreDatabaseId} match this checkout workflow. [Diag: ${summary}]`;
}

export async function releaseEarlyCheckoutRemainingDatesTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  otherBookings?: PmsBookingRecord[];
  reason?: string;
  actorEmail: string;
  actorRole: StaffRole;
  expectedUpdatedAt?: string;
  discrepancyId?: string;
  operationId?: string;
  dryRunRef?: string;
  source?: string;
  nowIso?: string;
}): Promise<{
  outcome: 'released' | 'already_released';
  releasedDates: string[];
  releasedNights: number;
}> {
  const {
    booking,
    allRooms,
    otherBookings = [],
    reason = 'Early checkout; room cleaned and released for resale',
    actorEmail,
    actorRole,
    expectedUpdatedAt,
    discrepancyId,
    operationId,
    dryRunRef,
    source = 'admin_console',
    nowIso = new Date().toISOString(),
  } = options;
  const session = await verifyGoogleAdminWriteSession({
    actorRole,
    requireManagerOrOwner: Boolean(operationId || discrepancyId),
    forceRefreshToken: Boolean(operationId || discrepancyId),
  });
  if (!session.ok) {
    throw new PmsTransactionValidationError(
      session.message || 'Your Owner/Manager Google session is not connected.'
    );
  }
  const uid = session.uid;
  const verifiedActorEmail = session.email || actorEmail;
  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());
  const stayDates = enumerateStayDates(booking.checkInDate, booking.checkOutDate, 365).filter(
    (d) => d >= todayIso
  );

  // Conflict check against other active bookings covering these rooms/dates before opening tx
  if (otherBookings.length > 0 && stayDates.length > 0) {
    const startRelease = stayDates[0];
    const endRelease = booking.checkOutDate;
    for (const roomNo of booking.roomNumbers) {
      const conflicts = otherBookings.filter((other) => {
        if (other.id === booking.id || !other.roomNumbers.includes(roomNo)) return false;
        const interval = getBookingBlockedInterval(other, todayIso, Date.parse(nowIso) || Date.now());
        if (!interval) return false;
        return datesOverlap(startRelease, endRelease, interval.checkInDate, interval.checkOutDate);
      });
      if (conflicts.length > 0) {
        const refs = conflicts.map((c) => `${c.reference} (${c.checkInDate}→${c.checkOutDate})`).join(', ');
        throw new PmsTransactionValidationError(
          `Cannot release Room ${roomNo} (${startRelease}→${endRelease}) because it conflicts with active booking(s): ${refs}.`
        );
      }
    }
  }

  let alreadyReleased = false;
  let releasedDateList = [...stayDates];
  let liveBookingRef = booking.reference;
  let prevSummary = booking.earlyCheckOutPendingRelease
    ? 'Early checkout pending release'
    : 'Early checkout remaining dates retained';

  let txStage = 'init';
  let capturedReleaseWrites: CapturedPmsRuleWrites = {};
  try {
    await runTransaction(db, async (tx) => {
      capturedReleaseWrites = {};
      // Phase 1: ALL reads before ANY writes
      txStage = 'booking_read';
      const bookingRef = doc(db, 'pms_bookings', booking.id);
      const liveSnap = await tx.get(bookingRef);
      if (!liveSnap.exists()) {
        throw new PmsTransactionValidationError(
          `Booking ${booking.reference} no longer exists in Firestore. Re-run Dry Run.`
        );
      }
      const rawLive = liveSnap.data() as Record<string, unknown>;
      const liveBooking: PmsBookingRecord = {
        ...(rawLive as Omit<PmsBookingRecord, 'id'>),
        id: booking.id,
        createdAt: toIsoTimestampString(rawLive.createdAt) || nowIso,
        updatedAt: toIsoTimestampString(rawLive.updatedAt) || undefined,
      };
      liveBookingRef = liveBooking.reference || booking.reference;

      if (liveBooking.status !== 'Checked Out' || liveBooking.earlyCheckOut !== true) {
        throw new PmsTransactionValidationError(
          `Booking ${liveBookingRef} is no longer an early check-out (current status: ${liveBooking.status}). Re-run Dry Run.`
        );
      }

      if (liveBooking.earlyCheckOutReleasedRemaining === true) {
        alreadyReleased = true;
        return;
      }

      if (
        expectedUpdatedAt &&
        liveBooking.updatedAt &&
        expectedUpdatedAt !== liveBooking.updatedAt
      ) {
        throw new PmsTransactionValidationError(
          `Booking ${liveBookingRef} was modified by another staff action after the Dry Run. Please run a fresh Dry Run before applying.`
        );
      }

      const effectiveStayDates = enumerateStayDates(
        liveBooking.checkInDate,
        liveBooking.checkOutDate,
        365
      ).filter((d) => d >= todayIso);
      releasedDateList = effectiveStayDates;
      prevSummary = liveBooking.earlyCheckOutPendingRelease
        ? 'Early checkout pending release'
        : liveBooking.inventoryRetainedReason
          ? `Early checkout retained (${liveBooking.inventoryRetainedReason})`
          : 'Early checkout remaining dates retained (no reason logged)';

      txStage = 'lock_read';
      const lockIdsToRead: Array<{ lockId: string; roomNo: string; stayDate: string }> = [];
      for (const roomNo of liveBooking.roomNumbers) {
        for (const stayDate of effectiveStayDates) {
          lockIdsToRead.push({
            lockId: sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock'),
            roomNo,
            stayDate,
          });
        }
      }
      const lockSnaps = await Promise.all(
        lockIdsToRead.map(async (item) => ({
          ...item,
          snap: await tx.get(doc(db, 'pms_room_assignments', item.lockId)),
        }))
      );

      // Protect locks owned by any other active booking
      const conflictingLocks = lockSnaps.filter((item) => {
        if (!item.snap.exists()) return false;
        const data = item.snap.data() as { bookingId?: string; status?: string; bookingReference?: string };
        return (
          Boolean(data.bookingId) &&
          data.bookingId !== liveBooking.id &&
          (data.status === 'Reserved' || data.status === 'Checked In')
        );
      });
      if (conflictingLocks.length > 0) {
        const first = conflictingLocks[0].snap.data() as { bookingReference?: string; bookingId?: string };
        throw new PmsTransactionValidationError(
          `Room ${conflictingLocks[0].roomNo} date ${conflictingLocks[0].stayDate} is currently held by ${first.bookingReference || first.bookingId}. Release blocked to protect an active booking.`
        );
      }

      // Phase 2: ALL writes — preserve original dates, status, totals, and payment history (no auto-refund)
      txStage = 'tx_commit_booking_or_locks';
      const releasePatch = stripUndefinedDeep({
        earlyCheckOutReleasedRemaining: true,
        earlyCheckOutPendingRelease: false,
        earlyCheckOutDecisionBy: verifiedActorEmail,
        earlyCheckOutDecisionAt: nowIso,
        inventoryReleasedAt: nowIso,
        inventoryReleasedBy: verifiedActorEmail,
        inventoryReleaseReason: reason.slice(0, 300),
        updatedAt: nowIso,
      }) as Record<string, unknown>;
      capturedReleaseWrites.bookingPatch = releasePatch;
      capturedReleaseWrites.bookingMerged = { ...rawLive, ...releasePatch };
      capturedReleaseWrites.assignments = [];
      tx.update(bookingRef, releasePatch);

      for (const item of lockSnaps) {
        const existingData = item.snap.exists()
          ? (item.snap.data() as { bookingId?: string })
          : null;
        if (existingData && existingData.bookingId && existingData.bookingId !== liveBooking.id) {
          continue;
        }
        const base = allRooms.find((r) => r.roomNumber === item.roomNo);
        const lockPayload = {
          ...buildValidatedRoomAssignment(
            {
              id: item.lockId,
              bookingId: liveBooking.id,
              bookingReference: liveBooking.reference,
              roomNumber: item.roomNo,
              floor: base?.floor || Number(item.roomNo[0]) || 1,
              guestName: liveBooking.guestName,
              checkInDate: item.stayDate,
              checkOutDate: item.stayDate,
              status: 'Released',
              nightlyRate: liveBooking.nightlyRate,
              assignedAt: liveBooking.createdAt || nowIso,
              releasedAt: nowIso,
            },
            uid
          ),
          updatedAt: serverTimestamp(),
        } as Record<string, unknown>;
        capturedReleaseWrites.assignments.push(lockPayload);
        tx.set(doc(db, 'pms_room_assignments', item.lockId), lockPayload);
      }
    });
  } catch (err) {
    if (isFirestorePermissionDenied(err)) {
      const diagMessage = await diagnoseEarlyCheckoutPermissionDenied({
        action: 'release',
        stage: txStage,
        booking,
        session,
        rawError: err,
        capturedWrites: capturedReleaseWrites,
      });
      throw new PmsTransactionValidationError(diagMessage);
    }
    throw err;
  }

  if (alreadyReleased) {
    return { outcome: 'already_released', releasedDates: [], releasedNights: 0 };
  }

  const startIso = releasedDateList[0] || todayIso;
  const metaSuffix = [
    operationId ? `op=${operationId}` : '',
    discrepancyId ? `disc=${discrepancyId}` : '',
    dryRunRef ? `dryRun=${dryRunRef}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  await recordAuditLog({
    action: 'early_checkout_inventory_released',
    entityType: 'booking',
    entityId: booking.id,
    reference: liveBookingRef,
    oldSummary: prevSummary.slice(0, 480),
    newSummary: `Released ${releasedDateList.length} night(s) (${startIso} → ${booking.checkOutDate}) for Room(s) ${booking.roomNumbers.join(', ')} · ${reason}${metaSuffix ? ` [${metaSuffix}]` : ''}`.slice(0, 480),
    source,
    actorEmail: verifiedActorEmail,
    actorRole,
  });

  return {
    outcome: 'released',
    releasedDates: releasedDateList,
    releasedNights: releasedDateList.length,
  };
}

/**
 * Explicit Action B for early check-out inventory reconciliation:
 * Keeps remaining nights blocked with a mandatory documented reason and authorized actor.
 * Preserves original booking dates, status, and all financial amounts.
 */
export async function retainEarlyCheckoutRemainingDatesTransaction(options: {
  booking: PmsBookingRecord;
  reason: string;
  actorEmail: string;
  actorRole: StaffRole;
  expectedUpdatedAt?: string;
  discrepancyId?: string;
  operationId?: string;
  dryRunRef?: string;
  source?: string;
  nowIso?: string;
}): Promise<{ outcome: 'retained' }> {
  const {
    booking,
    reason,
    actorEmail,
    actorRole,
    expectedUpdatedAt,
    discrepancyId,
    operationId,
    dryRunRef,
    source = 'pms_reconciliation',
    nowIso = new Date().toISOString(),
  } = options;
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 3) {
    throw new PmsTransactionValidationError(
      'A clear retention reason (at least 3 characters) is required to keep remaining nights blocked.'
    );
  }
  const session = await verifyGoogleAdminWriteSession({
    actorRole,
    requireManagerOrOwner: Boolean(operationId || discrepancyId),
    forceRefreshToken: Boolean(operationId || discrepancyId),
  });
  if (!session.ok) {
    throw new PmsTransactionValidationError(
      session.message || 'Your Owner/Manager Google session is not connected.'
    );
  }
  const verifiedActorEmail = session.email || actorEmail;
  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());
  let prevSummary = 'Early checkout retained without documented reason';
  let liveBookingRef = booking.reference;

  let retainStage = 'init';
  let capturedRetainWrites: CapturedPmsRuleWrites = {};
  try {
    await runTransaction(db, async (tx) => {
      capturedRetainWrites = {};
      // Phase 1: ALL reads before ANY writes
      retainStage = 'booking_read';
      const bookingRef = doc(db, 'pms_bookings', booking.id);
      const liveSnap = await tx.get(bookingRef);
      if (!liveSnap.exists()) {
        throw new PmsTransactionValidationError(
          `Booking ${booking.reference} no longer exists in Firestore. Re-run Dry Run.`
        );
      }
      const rawLive = liveSnap.data() as Record<string, unknown>;
      const liveUpdatedAt = toIsoTimestampString(rawLive.updatedAt) || undefined;
      liveBookingRef = String(rawLive.reference || booking.reference);

      if (rawLive.status !== 'Checked Out' || rawLive.earlyCheckOut !== true) {
        throw new PmsTransactionValidationError(
          `Booking ${liveBookingRef} is no longer an early check-out. Re-run Dry Run.`
        );
      }
      if (rawLive.earlyCheckOutReleasedRemaining === true) {
        throw new PmsTransactionValidationError(
          `Booking ${liveBookingRef} remaining nights were already released. Re-run Dry Run.`
        );
      }
      if (expectedUpdatedAt && liveUpdatedAt && expectedUpdatedAt !== liveUpdatedAt) {
        throw new PmsTransactionValidationError(
          `Booking ${liveBookingRef} was modified by another staff action after the Dry Run. Please run a fresh Dry Run before applying.`
        );
      }
      prevSummary = rawLive.inventoryRetainedReason
        ? `Retained (${String(rawLive.inventoryRetainedReason)})`
        : 'Early checkout retained without recorded reason or authorizer';

      // Phase 2: ALL writes — record retention metadata only; never alter financials or dates
      retainStage = 'tx_commit_booking';
      const retainPatch = stripUndefinedDeep({
        earlyCheckOutReleasedRemaining: false,
        earlyCheckOutPendingRelease: false,
        earlyCheckOutDecisionBy: verifiedActorEmail,
        earlyCheckOutDecisionAt: nowIso,
        inventoryRetainedAt: nowIso,
        inventoryRetainedBy: verifiedActorEmail,
        inventoryRetainedReason: trimmedReason.slice(0, 300),
        updatedAt: nowIso,
      }) as Record<string, unknown>;
      capturedRetainWrites.bookingPatch = retainPatch;
      capturedRetainWrites.bookingMerged = { ...rawLive, ...retainPatch };
      tx.update(bookingRef, retainPatch);
    });
  } catch (err) {
    if (isFirestorePermissionDenied(err)) {
      const diagMessage = await diagnoseEarlyCheckoutPermissionDenied({
        action: 'retain',
        stage: retainStage,
        booking,
        session,
        rawError: err,
        capturedWrites: capturedRetainWrites,
      });
      throw new PmsTransactionValidationError(diagMessage);
    }
    throw err;
  }

  const metaSuffix = [
    operationId ? `op=${operationId}` : '',
    discrepancyId ? `disc=${discrepancyId}` : '',
    dryRunRef ? `dryRun=${dryRunRef}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  await recordAuditLog({
    action: 'early_checkout_inventory_retained',
    entityType: 'booking',
    entityId: booking.id,
    reference: liveBookingRef,
    oldSummary: prevSummary.slice(0, 480),
    newSummary: `Retained remaining nights (${todayIso} → ${booking.checkOutDate}) for Room(s) ${booking.roomNumbers.join(', ')} · Reason: ${trimmedReason}${metaSuffix ? ` [${metaSuffix}]` : ''}`.slice(0, 480),
    source,
    actorEmail: verifiedActorEmail,
    actorRole,
  });

  return { outcome: 'retained' };
}

export async function cancelBookingTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  reason: string;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, allRooms, reason, actorEmail, actorRole } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');

  const uid = auth.currentUser.uid;
  const nowIso = new Date().toISOString();
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');
  const holdId = sanitizeFirestoreId(`hold-${booking.id}`, 'hold');
  const stayDates = enumerateStayDates(booking.checkInDate, booking.checkOutDate, 45);
  const folioPaymentStatus: 'Unpaid' | 'Partial' | 'Paid' =
    booking.paymentStatus === 'Refunded' ? 'Unpaid' : booking.paymentStatus;

  await runTransaction(db, async (tx) => {
    // Phase 1: Read all involved room documents, lock docs & optional hold doc before any writes
    const roomReads = new Map<string, PmsRoomRecord | undefined>();
    for (const roomNo of booking.roomNumbers) {
      const snap = await tx.get(doc(db, 'pms_rooms', `room-${roomNo}`));
      roomReads.set(
        roomNo,
        snap.exists()
          ? (snap.data() as PmsRoomRecord)
          : allRooms.find((r) => r.roomNumber === roomNo)
      );
    }
    const holdRef = doc(db, 'pms_reservation_holds', holdId);
    const holdSnap = await tx.get(holdRef);

    const lockItems: Array<{ lockId: string; roomNo: string; stayDate: string }> = [];
    for (const roomNo of booking.roomNumbers) {
      for (const stayDate of stayDates) {
        lockItems.push({
          lockId: sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock'),
          roomNo,
          stayDate,
        });
      }
    }
    const lockSnaps = await Promise.all(
      lockItems.map(async (item) => ({
        ...item,
        snap: await tx.get(doc(db, 'pms_room_assignments', item.lockId)),
      }))
    );

    // Phase 2: Perform all writes
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        status: 'Cancelled',
        cancelledAt: nowIso,
        cancelledBy: actorEmail,
        cancellationReason: reason.slice(0, 300),
        holdUntilDate: '',
        holdUntilTime: '',
        updatedAt: nowIso,
      })
    );

    tx.set(doc(db, 'pms_folios', folioId), {
      ...buildValidatedGuestFolio(
        {
          id: folioId,
          bookingId: booking.id,
          bookingReference: booking.reference,
          guestName: booking.guestName,
          guestPhone: booking.guestPhone,
          roomNumbers: booking.roomNumbers,
          nights: booking.nights,
          nightlyRate: booking.nightlyRate,
          baseAmount: booking.baseAmount,
          extraChargesAmount: booking.extraChargesAmount,
          discountAmount: booking.discountAmount,
          totalAmount: booking.totalAmount,
          paidAmount: booking.paidAmount,
          balanceAmount: booking.balanceAmount,
          paymentStatus: folioPaymentStatus,
          folioStatus: 'Void',
          extraCharges: booking.extraCharges || [],
          createdAt: booking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });

    if (holdSnap.exists() || booking.holdUntilDate) {
      tx.set(holdRef, {
        ...buildValidatedReservationHold(
          {
            id: holdId,
            bookingId: booking.id,
            bookingReference: booking.reference,
            guestName: booking.guestName,
            guestPhone: booking.guestPhone,
            roomNumbers: booking.roomNumbers,
            holdUntilDate: booking.holdUntilDate || '',
            holdUntilTime: booking.holdUntilTime || '',
            status: 'Released',
            notes: reason.slice(0, 300),
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }

    for (const roomNo of booking.roomNumbers) {
      const base = roomReads.get(roomNo);
      const asgId = sanitizeFirestoreId(`asg-${booking.id}-${roomNo}`, 'asg');
      tx.set(doc(db, 'pms_room_assignments', asgId), {
        ...buildValidatedRoomAssignment(
          {
            id: asgId,
            bookingId: booking.id,
            bookingReference: booking.reference,
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            guestName: booking.guestName,
            checkInDate: booking.checkInDate,
            checkOutDate: booking.checkOutDate,
            status: 'Released',
            nightlyRate: booking.nightlyRate,
            assignedAt: booking.createdAt,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });

      if (!base || base.currentBookingId === booking.id || !base.currentBookingId) {
        const nextStatus = base?.housekeeping === 'Needs Cleaning' ? 'Housekeeping' : 'Available';
        tx.set(
          doc(db, 'pms_rooms', `room-${roomNo}`),
          stripUndefinedDeep({
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            category: base?.category || 'Furnished AC Double Room',
            status: nextStatus,
            housekeeping: base?.housekeeping || 'Clean',
            tariff: base?.tariff || booking.nightlyRate || 2200,
            currentGuestName: '',
            currentBookingId: '',
            holdUntilDate: '',
            holdUntilTime: '',
            notes: base?.notes || '',
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          })
        );
        tx.set(doc(db, 'pms_housekeeping', `hk-room-${roomNo}`), {
          ...buildValidatedHousekeepingRecord(
            {
              id: `hk-room-${roomNo}`,
              roomNumber: roomNo,
              floor: base?.floor || Number(roomNo[0]) || 1,
              roomStatus: nextStatus,
              housekeepingStatus: base?.housekeeping || 'Clean',
              notes: base?.notes || '',
            },
            uid
          ),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const item of lockSnaps) {
      const existingData = item.snap.exists()
        ? (item.snap.data() as { bookingId?: string })
        : null;
      if (existingData && existingData.bookingId && existingData.bookingId !== booking.id) {
        continue;
      }
      const base = roomReads.get(item.roomNo);
      tx.set(doc(db, 'pms_room_assignments', item.lockId), {
        ...buildValidatedRoomAssignment(
          {
            id: item.lockId,
            bookingId: booking.id,
            bookingReference: booking.reference,
            roomNumber: item.roomNo,
            floor: base?.floor || Number(item.roomNo[0]) || 1,
            guestName: booking.guestName,
            checkInDate: item.stayDate,
            checkOutDate: item.stayDate,
            status: 'Released',
            nightlyRate: booking.nightlyRate,
            assignedAt: booking.createdAt,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }
  });

  await recordAuditLog({
    action: 'booking_cancelled',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: booking.status,
    newSummary: `Cancelled (${reason || 'No reason entered'})`,
    actorEmail,
    actorRole,
  });
}

export async function extendStayTransaction(options: {
  booking: PmsBookingRecord;
  nextCheckOutDate: string;
  allRooms: PmsRoomRecord[];
  allBookings: PmsBookingRecord[];
  actorEmail: string;
  actorRole: StaffRole;
  nowIso?: string;
}): Promise<PmsBookingRecord> {
  const {
    booking,
    nextCheckOutDate,
    allRooms,
    allBookings,
    actorEmail,
    actorRole,
    nowIso = new Date().toISOString(),
  } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');
  if (!nextCheckOutDate || nextCheckOutDate <= booking.checkOutDate) {
    throw new PmsTransactionValidationError(
      `New check-out date must be after current check-out date (${booking.checkOutDate}).`
    );
  }
  if (!isActiveOccupancyStatus(booking.status)) {
    throw new PmsTransactionValidationError(
      `Cannot extend stay for ${booking.status} booking (${booking.reference}).`
    );
  }

  const uid = auth.currentUser.uid;
  const extensionDates = enumerateStayDates(booking.checkOutDate, nextCheckOutDate, 45);
  const clientConflicts = findRoomConflicts({
    rooms: allRooms,
    bookings: allBookings,
    requestedRooms: booking.roomNumbers,
    checkInDate: booking.checkOutDate,
    checkOutDate: nextCheckOutDate,
    excludeBookingId: booking.id,
  });
  if (clientConflicts.length > 0) {
    throw new PmsTransactionValidationError(clientConflicts[0]);
  }

  let updatedBookingRecord: PmsBookingRecord = booking;

  await runTransaction(db, async (tx) => {
    // Phase 1: ALL reads (live booking, rooms, and new extension per-night locks + any referencing booking)
    const liveSnap = await tx.get(doc(db, 'pms_bookings', booking.id));
    const liveBooking = liveSnap.exists()
      ? ({ id: booking.id, ...(liveSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
      : booking;

    if (nextCheckOutDate <= liveBooking.checkOutDate) {
      throw new PmsTransactionValidationError(
        `New check-out date must be after ${liveBooking.checkOutDate}.`
      );
    }

    const roomSnaps = new Map<string, PmsRoomRecord | undefined>();
    for (const roomNo of liveBooking.roomNumbers) {
      const rSnap = await tx.get(doc(db, 'pms_rooms', `room-${roomNo}`));
      roomSnaps.set(
        roomNo,
        rSnap.exists()
          ? (rSnap.data() as PmsRoomRecord)
          : allRooms.find((r) => r.roomNumber === roomNo)
      );
    }

    const liveExtensionDates = enumerateStayDates(liveBooking.checkOutDate, nextCheckOutDate, 45);
    const desiredLockKeys: Array<{ lockId: string; roomNo: string; stayDate: string }> = [];
    for (const roomNo of liveBooking.roomNumbers) {
      for (const stayDate of liveExtensionDates) {
        desiredLockKeys.push({
          lockId: sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock'),
          roomNo,
          stayDate,
        });
      }
    }

    const lockEntries = await Promise.all(
      desiredLockKeys.map(async (item) => ({
        ...item,
        snap: await tx.get(doc(db, 'pms_room_assignments', item.lockId)),
      }))
    );

    const conflictBookingIds = new Set<string>();
    for (const entry of lockEntries) {
      if (entry.snap.exists()) {
        const d = entry.snap.data() as LockDocSummary;
        if (
          (d.status === 'Reserved' || d.status === 'Checked In') &&
          d.bookingId &&
          d.bookingId !== liveBooking.id
        ) {
          conflictBookingIds.add(d.bookingId);
        }
      }
    }

    const conflictBookings = new Map<string, PmsBookingRecord | null>();
    if (conflictBookingIds.size > 0) {
      const snaps = await Promise.all(
        Array.from(conflictBookingIds).map(async (id) => ({
          id,
          snap: await tx.get(doc(db, 'pms_bookings', id)),
        }))
      );
      for (const item of snaps) {
        conflictBookings.set(
          item.id,
          item.snap.exists()
            ? ({ id: item.id, ...(item.snap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
            : null
        );
      }
    }

    // Phase 2: Validate in-memory against transactional locks
    for (const entry of lockEntries) {
      if (!entry.snap.exists()) continue;
      const d = entry.snap.data() as LockDocSummary;
      if (
        (d.status === 'Reserved' || d.status === 'Checked In') &&
        d.bookingId &&
        d.bookingId !== liveBooking.id
      ) {
        const conflict =
          conflictBookings.get(d.bookingId) ||
          allBookings.find((b) => b.id === d.bookingId) ||
          null;
        const cleared = Boolean(
          conflict &&
            (!isActiveOccupancyStatus(conflict.status) ||
              isBookingHoldExpired(conflict) ||
              (conflict.earlyCheckOut && conflict.earlyCheckOutReleasedRemaining))
        );
        if (!cleared) {
          throw new PmsTransactionValidationError(
            `Cannot extend stay: Room ${entry.roomNo} is already booked on ${entry.stayDate} (${d.bookingReference || d.bookingId}).`
          );
        }
      }
    }

    const calc = computeBookingFinancials({
      checkInDate: liveBooking.checkInDate,
      checkOutDate: nextCheckOutDate,
      roomCount: Math.max(1, liveBooking.roomNumbers.length),
      nightlyRate: liveBooking.nightlyRate,
      extraCharges: liveBooking.extraCharges,
      extraChargesAmountOverride: liveBooking.extraChargesAmount,
      discountAmount: liveBooking.discountAmount,
      payments: liveBooking.payments,
      paidAmountOverride: liveBooking.paidAmount,
    });

    const nextExtensionHistory = stripUndefinedDeep([
      ...(liveBooking.extensionHistory || []),
      {
        previousCheckOutDate: liveBooking.checkOutDate,
        nextCheckOutDate,
        extendedBy: actorEmail,
        extendedAt: nowIso,
      },
    ]);

    updatedBookingRecord = {
      ...liveBooking,
      extendedFromCheckOutDate: liveBooking.extendedFromCheckOutDate || liveBooking.checkOutDate,
      extensionHistory: nextExtensionHistory,
      checkOutDate: nextCheckOutDate,
      nights: calc.nights,
      baseAmount: calc.baseAmount,
      totalAmount: calc.totalAmount,
      balanceAmount: calc.balanceAmount,
      paymentStatus: calc.paymentStatus,
      updatedAt: nowIso,
    };

    const folioId = sanitizeFirestoreId(`folio-${liveBooking.id}`, 'folio');
    const asgStatus = liveBooking.status === 'Checked In' ? 'Checked In' : 'Reserved';

    // Phase 3: Atomic writes
    tx.update(
      doc(db, 'pms_bookings', liveBooking.id),
      stripUndefinedDeep({
        checkOutDate: nextCheckOutDate,
        extendedFromCheckOutDate: liveBooking.extendedFromCheckOutDate || liveBooking.checkOutDate,
        extensionHistory: nextExtensionHistory,
        nights: calc.nights,
        baseAmount: calc.baseAmount,
        totalAmount: calc.totalAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: nowIso,
      })
    );

    tx.set(doc(db, 'pms_folios', folioId), {
      ...buildValidatedGuestFolio(
        {
          id: folioId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          guestName: liveBooking.guestName,
          guestPhone: liveBooking.guestPhone,
          roomNumbers: liveBooking.roomNumbers,
          nights: calc.nights,
          nightlyRate: calc.nightlyRate,
          baseAmount: calc.baseAmount,
          extraChargesAmount: calc.extraChargesAmount,
          discountAmount: calc.discountAmount,
          totalAmount: calc.totalAmount,
          paidAmount: calc.paidAmount,
          balanceAmount: calc.balanceAmount,
          paymentStatus: calc.folioPaymentStatus,
          folioStatus: 'Open',
          extraCharges: liveBooking.extraCharges || [],
          createdAt: liveBooking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });

    for (const roomNo of liveBooking.roomNumbers) {
      const base = roomSnaps.get(roomNo);
      const asgId = sanitizeFirestoreId(`asg-${liveBooking.id}-${roomNo}`, 'asg');
      tx.set(doc(db, 'pms_room_assignments', asgId), {
        ...buildValidatedRoomAssignment(
          {
            id: asgId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            guestName: liveBooking.guestName,
            checkInDate: liveBooking.checkInDate,
            checkOutDate: nextCheckOutDate,
            status: asgStatus,
            nightlyRate: liveBooking.nightlyRate,
            assignedAt: liveBooking.createdAt || nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }

    for (const item of lockEntries) {
      const base = roomSnaps.get(item.roomNo);
      tx.set(doc(db, 'pms_room_assignments', item.lockId), {
        ...buildValidatedRoomAssignment(
          {
            id: item.lockId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            roomNumber: item.roomNo,
            floor: base?.floor || Number(item.roomNo[0]) || 1,
            guestName: liveBooking.guestName,
            checkInDate: item.stayDate,
            checkOutDate: item.stayDate,
            status: asgStatus,
            nightlyRate: liveBooking.nightlyRate,
            assignedAt: liveBooking.createdAt || nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }
  });

  await recordAuditLog({
    action: 'booking_stay_extended',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: `${booking.checkInDate} -> ${booking.checkOutDate}`,
    newSummary: `Extended to ${nextCheckOutDate} (+${extensionDates.length} night${extensionDates.length === 1 ? '' : 's'}) · Total ₹${updatedBookingRecord.totalAmount}`,
    actorEmail,
    actorRole,
  });

  return updatedBookingRecord;
}

export async function extendOrReleaseHoldTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  mode: 'extend' | 'release';
  nextHoldDate?: string;
  nextHoldTime?: string;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, allRooms, mode, nextHoldDate, nextHoldTime, actorEmail, actorRole } =
    options;

  if (mode === 'release') {
    await cancelBookingTransaction({
      booking,
      allRooms,
      reason: 'Reservation hold expired / manually released',
      actorEmail,
      actorRole,
    });
    return;
  }

  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');
  const uid = auth.currentUser.uid;
  const nowIso = new Date().toISOString();
  const holdId = sanitizeFirestoreId(`hold-${booking.id}`, 'hold');

  await runTransaction(db, async (tx) => {
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        holdUntilDate: nextHoldDate || '',
        holdUntilTime: nextHoldTime || '',
        updatedAt: nowIso,
      })
    );
    tx.set(doc(db, 'pms_reservation_holds', holdId), {
      ...buildValidatedReservationHold(
        {
          id: holdId,
          bookingId: booking.id,
          bookingReference: booking.reference,
          guestName: booking.guestName,
          guestPhone: booking.guestPhone,
          roomNumbers: booking.roomNumbers,
          holdUntilDate: nextHoldDate || '',
          holdUntilTime: nextHoldTime || '',
          status: nextHoldDate ? 'Extended' : 'Released',
          notes: booking.notes || '',
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
    for (const roomNo of booking.roomNumbers) {
      const base = allRooms.find((r) => r.roomNumber === roomNo);
      if (base && base.currentBookingId === booking.id) {
        tx.set(
          doc(db, 'pms_rooms', `room-${roomNo}`),
          stripUndefinedDeep({
            roomNumber: base.roomNumber,
            floor: base.floor,
            category: base.category,
            status: base.status,
            housekeeping: base.housekeeping,
            tariff: base.tariff,
            currentGuestName: base.currentGuestName || '',
            currentBookingId: base.currentBookingId || '',
            holdUntilDate: nextHoldDate || '',
            holdUntilTime: nextHoldTime || '',
            notes: base.notes || '',
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
  });

  await recordAuditLog({
    action: 'reservation_hold_extended',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: `${booking.holdUntilDate || 'No expiry'} ${booking.holdUntilTime || ''}`.trim(),
    newSummary: `${nextHoldDate || 'Removed'} ${nextHoldTime || ''}`.trim(),
    actorEmail,
    actorRole,
  });
}

export async function releaseExpiredHoldsTransaction(options: {
  bookings: PmsBookingRecord[];
  allRooms: PmsRoomRecord[];
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<number> {
  const { bookings, allRooms, actorEmail, actorRole } = options;
  const expired = bookings.filter((b) => isBookingHoldExpired(b));
  let releasedCount = 0;
  for (const b of expired) {
    await cancelBookingTransaction({
      booking: b,
      allRooms,
      reason: `Automatic release of expired reservation hold (${b.holdUntilDate} ${b.holdUntilTime || ''})`.trim(),
      actorEmail,
      actorRole,
    });
    releasedCount += 1;
  }
  return releasedCount;
}

export interface RoomRevenueSummary {
  roomNumber: string;
  floor: number;
  bookedValue: number;
  realizedRevenue: number;
  currentStayAmount: number;
  collectedAmount: number;
  pendingBalance: number;
  completedStays: number;
  activeBookingsCount: number;
}

export interface PmsFinancialAnalytics {
  totalBookedValue: number;
  realizedRevenue: number;
  totalCollected: number;
  outstandingReceivables: number;
  cancelledCount: number;
  activeBookingsCount: number;
  completedStaysCount: number;
  totalNightsBooked: number;
  averageDailyRate: number;
  occupiedRoomsCount: number;
  reservedRoomsCount: number;
  availableRoomsCount: number;
  maintenanceRoomsCount: number;
  sellableRoomsCount: number;
  occupancyRatePct: number;
  sellableOccupancyRatePct: number;
  upcomingReservationsCount: number;
  arrivingTodayCount: number;
  departingTodayCount: number;
  overdueCheckoutsCount: number;
  overdueConflictsCount: number;
  next7DaysRoomNights: number;
  next30DaysBookingsCount: number;
  todayRevenue: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
  revenueByKind: Record<string, { count: number; bookedValue: number; collected: number }>;
  perRoom: RoomRevenueSummary[];
}

export function computeFinancialAnalytics(
  bookings: PmsBookingRecord[],
  rooms: PmsRoomRecord[],
  fromDate?: string,
  toDate?: string,
  referenceNowMs = Date.now()
): PmsFinancialAnalytics {
  const filtered = bookings.filter((b) => {
    if (fromDate && b.checkInDate < fromDate) return false;
    if (toDate && b.checkInDate > toDate) return false;
    return true;
  });

  const kolkataNow = getKolkataDateParts(referenceNowMs);
  const todayIso = kolkataNow.isoDate;
  const weekAgo = addKolkataDaysIso(-7, todayIso, referenceNowMs);
  const monthStart = kolkataNow.monthStartIso;
  const next7End = addKolkataDaysIso(7, todayIso, referenceNowMs);
  const next30End = addKolkataDaysIso(30, todayIso, referenceNowMs);

  let totalBookedValue = 0;
  let realizedRevenue = 0;
  let totalCollected = 0;
  let outstandingReceivables = 0;
  let cancelledCount = 0;
  let activeBookingsCount = 0;
  let completedStaysCount = 0;
  let totalNightsBooked = 0;
  let totalRoomNightsRevenue = 0;
  let totalRoomNightsCount = 0;
  let todayRevenue = 0;
  let weeklyRevenue = 0;
  let monthlyRevenue = 0;

  let upcomingReservationsCount = 0;
  let arrivingTodayCount = 0;
  let departingTodayCount = 0;
  let overdueCheckoutsCount = 0;
  let overdueConflictsCount = 0;
  let next7DaysRoomNights = 0;
  let next30DaysBookingsCount = 0;

  const revenueByKind: Record<
    string,
    { count: number; bookedValue: number; collected: number }
  > = {};

  const roomMap = new Map<string, RoomRevenueSummary>();
  for (const r of rooms) {
    roomMap.set(r.roomNumber, {
      roomNumber: r.roomNumber,
      floor: r.floor,
      bookedValue: 0,
      realizedRevenue: 0,
      currentStayAmount: 0,
      collectedAmount: 0,
      pendingBalance: 0,
      completedStays: 0,
      activeBookingsCount: 0,
    });
  }

  for (const b of filtered) {
    if (b.status === 'Cancelled') {
      cancelledCount += 1;
      continue;
    }

    const total = Math.max(0, Number(b.totalAmount) || 0);
    const paid = Math.max(0, Number(b.paidAmount) || 0);
    const pending = Math.max(0, total - paid);
    const nights = Math.max(1, Number(b.nights) || 1);
    const splitCount = Math.max(1, b.roomNumbers.length);

    totalBookedValue += total;
    totalCollected += paid;
    outstandingReceivables += pending;
    totalNightsBooked += nights;
    totalRoomNightsRevenue += Number(b.baseAmount) || total;
    totalRoomNightsCount += nights * splitCount;

    if (b.checkInDate === todayIso) {
      todayRevenue += total;
    }
    if (b.checkInDate >= weekAgo && b.checkInDate <= todayIso) {
      weeklyRevenue += total;
    }
    if (b.checkInDate >= monthStart) {
      monthlyRevenue += total;
    }

    if (b.status === 'Checked Out') {
      realizedRevenue += total;
      completedStaysCount += 1;
    }
    if (isActiveOccupancyStatus(b.status)) {
      activeBookingsCount += 1;
    }

    const kindBucket = revenueByKind[b.bookingKind] || {
      count: 0,
      bookedValue: 0,
      collected: 0,
    };
    kindBucket.count += 1;
    kindBucket.bookedValue += total;
    kindBucket.collected += paid;
    revenueByKind[b.bookingKind] = kindBucket;

    for (const rNo of b.roomNumbers) {
      const entry = roomMap.get(rNo);
      if (!entry) continue;
      entry.bookedValue += total / splitCount;
      entry.collectedAmount += paid / splitCount;
      entry.pendingBalance += pending / splitCount;
      if (b.status === 'Checked In') {
        entry.currentStayAmount += total / splitCount;
      }
      if (b.status === 'Checked Out') {
        entry.realizedRevenue += total / splitCount;
        entry.completedStays += 1;
      }
      if (isActiveOccupancyStatus(b.status)) {
        entry.activeBookingsCount += 1;
      }
    }
  }

  for (const b of bookings) {
    if (b.status === 'Cancelled' || b.status === 'Checked Out') continue;
    const isHeldFuture =
      b.status === 'Pending' || b.status === 'Reserved' || b.status === 'Confirmed';
    if (isHeldFuture && !isBookingHoldExpired(b, referenceNowMs)) {
      if (b.checkInDate > todayIso) {
        upcomingReservationsCount += 1;
      } else if (b.checkInDate === todayIso) {
        arrivingTodayCount += 1;
      }
      if (b.checkInDate >= todayIso && b.checkInDate < next30End) {
        next30DaysBookingsCount += 1;
      }
      // Overlap with [todayIso, next7End)
      if (b.checkInDate < next7End && b.checkOutDate > todayIso) {
        const effStart = b.checkInDate > todayIso ? b.checkInDate : todayIso;
        const effEnd = b.checkOutDate < next7End ? b.checkOutDate : next7End;
        const nightsInWindow = Math.max(0, calculateNights(effStart, effEnd));
        next7DaysRoomNights += nightsInWindow * Math.max(1, b.roomNumbers.length);
      }
    }
    if (b.status === 'Checked In') {
      if (b.checkOutDate === todayIso) {
        departingTodayCount += 1;
      } else if (b.checkOutDate < todayIso) {
        overdueCheckoutsCount += 1;
      }
      if (b.checkInDate < next7End && b.checkOutDate > todayIso) {
        const effStart = b.checkInDate > todayIso ? b.checkInDate : todayIso;
        const effEnd = b.checkOutDate < next7End ? b.checkOutDate : next7End;
        const nightsInWindow = Math.max(0, calculateNights(effStart, effEnd));
        next7DaysRoomNights += nightsInWindow * Math.max(1, b.roomNumbers.length);
      }
    }
  }

  let occupiedRoomsCount = 0;
  let reservedRoomsCount = 0;
  let availableRoomsCount = 0;
  let maintenanceRoomsCount = 0;
  for (const room of rooms) {
    const snap = getRoomOperationalSnapshot({
      room,
      bookings,
      todayIso,
      nowMinutesOfDay: kolkataNow.minutesOfDay,
      nowMs: referenceNowMs,
    });
    if (snap.displayStatus === 'Occupied') {
      occupiedRoomsCount += 1;
    } else if (snap.displayStatus === 'Reserved') {
      reservedRoomsCount += 1;
    } else if (snap.displayStatus === 'Maintenance') {
      maintenanceRoomsCount += 1;
    } else if (snap.displayStatus === 'Available') {
      availableRoomsCount += 1;
    }
    if (snap.overdueConflictWithUpcoming) {
      overdueConflictsCount += 1;
    }
  }

  const sellableRoomsCount = Math.max(0, rooms.length - maintenanceRoomsCount);
  const occupancyRatePct =
    rooms.length > 0 ? Math.round((occupiedRoomsCount / rooms.length) * 100) : 0;
  const sellableOccupancyRatePct =
    sellableRoomsCount > 0 ? Math.round((occupiedRoomsCount / sellableRoomsCount) * 100) : 0;

  return {
    totalBookedValue,
    realizedRevenue,
    totalCollected,
    outstandingReceivables,
    cancelledCount,
    activeBookingsCount,
    completedStaysCount,
    totalNightsBooked,
    averageDailyRate:
      totalRoomNightsCount > 0 ? Math.round(totalRoomNightsRevenue / totalRoomNightsCount) : 0,
    occupiedRoomsCount,
    reservedRoomsCount,
    availableRoomsCount,
    maintenanceRoomsCount,
    sellableRoomsCount,
    occupancyRatePct,
    sellableOccupancyRatePct,
    upcomingReservationsCount,
    arrivingTodayCount,
    departingTodayCount,
    overdueCheckoutsCount,
    overdueConflictsCount,
    next7DaysRoomNights,
    next30DaysBookingsCount,
    todayRevenue,
    weeklyRevenue,
    monthlyRevenue,
    revenueByKind,
    perRoom: Array.from(roomMap.values()).sort((a, b) =>
      a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true })
    ),
  };
}

/**
 * Atomically moves a Checked-In guest from one room to another while preserving
 * booking financials, folio continuity, and protecting future reservations.
 * Old room is released into Housekeeping / Needs Cleaning immediately.
 */
export async function moveRoomTransaction(options: {
  booking: PmsBookingRecord;
  fromRoomNumber: string;
  toRoomNumber: string;
  reason?: string;
  allRooms: PmsRoomRecord[];
  allBookings: PmsBookingRecord[];
  actorEmail: string;
  actorRole: StaffRole;
  nowIso?: string;
}): Promise<void> {
  const {
    booking,
    fromRoomNumber,
    toRoomNumber,
    reason = 'Guest room move / reassignment',
    allRooms,
    allBookings,
    actorEmail,
    actorRole,
    nowIso = new Date().toISOString(),
  } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');
  if (booking.status !== 'Checked In') {
    throw new PmsTransactionValidationError(
      `Room move is only available for Checked-In stays (${booking.reference} is ${booking.status}).`
    );
  }
  if (!booking.roomNumbers.includes(fromRoomNumber)) {
    throw new PmsTransactionValidationError(
      `Room ${fromRoomNumber} is not assigned to booking ${booking.reference}.`
    );
  }
  if (fromRoomNumber === toRoomNumber) {
    throw new PmsTransactionValidationError('Choose a different destination room.');
  }
  if (booking.roomNumbers.includes(toRoomNumber)) {
    throw new PmsTransactionValidationError(
      `Room ${toRoomNumber} is already part of booking ${booking.reference}.`
    );
  }

  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());
  const targetRoomPreview = allRooms.find((r) => r.roomNumber === toRoomNumber);
  if (!targetRoomPreview) {
    throw new PmsTransactionValidationError(`Room ${toRoomNumber} is not in property inventory.`);
  }
  const avail = getRoomAvailability({
    room: targetRoomPreview,
    bookings: allBookings,
    checkIn: todayIso,
    checkOut: booking.checkOutDate > todayIso ? booking.checkOutDate : addKolkataDaysIso(1, todayIso),
    asOf: todayIso,
    excludeBookingId: booking.id,
    requireCleanForSameDay: false,
  });
  if (!avail.availableForRequestedDates) {
    throw new PmsTransactionValidationError(
      `Cannot move to Room ${toRoomNumber}: ${avail.availabilityReason}`
    );
  }

  const uid = auth.currentUser.uid;
  const remainingDates = enumerateStayDates(
    todayIso,
    booking.checkOutDate > todayIso ? booking.checkOutDate : addKolkataDaysIso(1, todayIso),
    45
  );
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');

  await runTransaction(db, async (tx) => {
    // Phase 1: ALL reads before ANY writes
    const bookingRef = doc(db, 'pms_bookings', booking.id);
    const liveSnap = await tx.get(bookingRef);
    const liveBooking = liveSnap.exists()
      ? ({ id: booking.id, ...(liveSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
      : booking;
    if (liveBooking.status !== 'Checked In') {
      throw new PmsTransactionValidationError(
        `Booking ${liveBooking.reference} is no longer Checked In.`
      );
    }

    const fromRoomSnap = await tx.get(doc(db, 'pms_rooms', `room-${fromRoomNumber}`));
    const toRoomSnap = await tx.get(doc(db, 'pms_rooms', `room-${toRoomNumber}`));
    const fromRoom = fromRoomSnap.exists()
      ? (fromRoomSnap.data() as PmsRoomRecord)
      : allRooms.find((r) => r.roomNumber === fromRoomNumber);
    const toRoom = toRoomSnap.exists()
      ? (toRoomSnap.data() as PmsRoomRecord)
      : targetRoomPreview;

    if (!toRoom || toRoom.status === 'Maintenance') {
      throw new PmsTransactionValidationError(`Room ${toRoomNumber} is under Maintenance.`);
    }
    if (toRoom.status === 'Occupied' && toRoom.currentBookingId && toRoom.currentBookingId !== liveBooking.id) {
      throw new PmsTransactionValidationError(`Room ${toRoomNumber} is currently occupied by another stay.`);
    }

    const oldLockSnaps = await Promise.all(
      remainingDates.map(async (stayDate) => {
        const lockId = sanitizeFirestoreId(`lock-${fromRoomNumber}-${stayDate}`, 'lock');
        const snap = await tx.get(doc(db, 'pms_room_assignments', lockId));
        return {
          lockId,
          stayDate,
          bookingId: snap.exists() ? (snap.data() as { bookingId?: string }).bookingId : undefined,
        };
      })
    );
    const newLockSnaps = await Promise.all(
      remainingDates.map(async (stayDate) => {
        const lockId = sanitizeFirestoreId(`lock-${toRoomNumber}-${stayDate}`, 'lock');
        const snap = await tx.get(doc(db, 'pms_room_assignments', lockId));
        return {
          lockId,
          stayDate,
          data: snap.exists() ? (snap.data() as LockDocSummary) : null,
        };
      })
    );

    const conflictIds = new Set<string>();
    for (const nl of newLockSnaps) {
      if (
        nl.data &&
        (nl.data.status === 'Reserved' || nl.data.status === 'Checked In') &&
        nl.data.bookingId &&
        nl.data.bookingId !== liveBooking.id
      ) {
        conflictIds.add(nl.data.bookingId);
      }
    }
    const conflictBookingMap = new Map<string, PmsBookingRecord | null>();
    if (conflictIds.size > 0) {
      const snaps = await Promise.all(
        Array.from(conflictIds).map(async (id) => ({
          id,
          snap: await tx.get(doc(db, 'pms_bookings', id)),
        }))
      );
      for (const s of snaps) {
        conflictBookingMap.set(
          s.id,
          s.snap.exists()
            ? ({ id: s.id, ...(s.snap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
            : null
        );
      }
    }

    for (const nl of newLockSnaps) {
      if (
        nl.data &&
        (nl.data.status === 'Reserved' || nl.data.status === 'Checked In') &&
        nl.data.bookingId &&
        nl.data.bookingId !== liveBooking.id
      ) {
        const conflict =
          conflictBookingMap.get(nl.data.bookingId) ||
          allBookings.find((b) => b.id === nl.data?.bookingId) ||
          null;
        const cleared = Boolean(
          conflict &&
            (!isActiveOccupancyStatus(conflict.status) ||
              isBookingHoldExpired(conflict) ||
              (conflict.earlyCheckOut && conflict.earlyCheckOutReleasedRemaining))
        );
        if (!cleared) {
          throw new PmsTransactionValidationError(
            `Room ${toRoomNumber} is already locked on ${nl.stayDate} (${nl.data.bookingReference || nl.data.bookingId}).`
          );
        }
      }
    }

    const nextRoomNumbers = liveBooking.roomNumbers.map((r) =>
      r === fromRoomNumber ? toRoomNumber : r
    );
    const nextMoveHistory = stripUndefinedDeep([
      ...(liveBooking.roomMoveHistory || []),
      {
        fromRoomNumber,
        toRoomNumber,
        movedAt: nowIso,
        movedBy: actorEmail,
        reason: reason.slice(0, 200),
      },
    ]);

    const calc = computeBookingFinancials({
      checkInDate: liveBooking.checkInDate,
      checkOutDate: liveBooking.checkOutDate,
      roomCount: Math.max(1, nextRoomNumbers.length),
      nightlyRate: liveBooking.nightlyRate,
      extraCharges: liveBooking.extraCharges,
      extraChargesAmountOverride: liveBooking.extraChargesAmount,
      discountAmount: liveBooking.discountAmount,
      payments: liveBooking.payments,
      paidAmountOverride: liveBooking.paidAmount,
    });

    // Phase 2: ALL writes — preserve folio continuity
    tx.update(
      bookingRef,
      stripUndefinedDeep({
        roomNumbers: nextRoomNumbers,
        roomMoveHistory: nextMoveHistory,
        updatedAt: nowIso,
      })
    );

    tx.set(doc(db, 'pms_folios', folioId), {
      ...buildValidatedGuestFolio(
        {
          id: folioId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          guestName: liveBooking.guestName,
          guestPhone: liveBooking.guestPhone,
          roomNumbers: nextRoomNumbers,
          nights: calc.nights,
          nightlyRate: calc.nightlyRate,
          baseAmount: calc.baseAmount,
          extraChargesAmount: calc.extraChargesAmount,
          discountAmount: calc.discountAmount,
          totalAmount: calc.totalAmount,
          paidAmount: calc.paidAmount,
          balanceAmount: calc.balanceAmount,
          paymentStatus: calc.folioPaymentStatus,
          folioStatus: 'Open',
          extraCharges: liveBooking.extraCharges || [],
          createdAt: liveBooking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });

    // Old room -> Housekeeping / Needs Cleaning
    if (!fromRoom || !fromRoom.currentBookingId || fromRoom.currentBookingId === liveBooking.id) {
      tx.set(
        doc(db, 'pms_rooms', `room-${fromRoomNumber}`),
        stripUndefinedDeep({
          roomNumber: fromRoomNumber,
          floor: fromRoom?.floor || Number(fromRoomNumber[0]) || 1,
          category: fromRoom?.category || 'Furnished AC Double Room',
          status: 'Housekeeping',
          housekeeping: 'Needs Cleaning',
          tariff: fromRoom?.tariff || liveBooking.nightlyRate || 2200,
          currentGuestName: '',
          currentBookingId: '',
          holdUntilDate: '',
          holdUntilTime: '',
          notes: fromRoom?.notes || '',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        })
      );
      tx.set(doc(db, 'pms_housekeeping', `hk-room-${fromRoomNumber}`), {
        ...buildValidatedHousekeepingRecord(
          {
            id: `hk-room-${fromRoomNumber}`,
            roomNumber: fromRoomNumber,
            floor: fromRoom?.floor || Number(fromRoomNumber[0]) || 1,
            roomStatus: 'Housekeeping',
            housekeepingStatus: 'Needs Cleaning',
            notes: `Guest moved to Room ${toRoomNumber} (${liveBooking.reference})`.slice(0, 300),
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }

    // New room -> Occupied
    tx.set(
      doc(db, 'pms_rooms', `room-${toRoomNumber}`),
      stripUndefinedDeep({
        roomNumber: toRoomNumber,
        floor: toRoom.floor,
        category: toRoom.category,
        status: 'Occupied',
        housekeeping: toRoom.housekeeping,
        tariff: toRoom.tariff,
        currentGuestName: liveBooking.guestName,
        currentBookingId: liveBooking.id,
        holdUntilDate: '',
        holdUntilTime: '',
        notes: toRoom.notes || '',
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      })
    );
    tx.set(doc(db, 'pms_housekeeping', `hk-room-${toRoomNumber}`), {
      ...buildValidatedHousekeepingRecord(
        {
          id: `hk-room-${toRoomNumber}`,
          roomNumber: toRoomNumber,
          floor: toRoom.floor,
          roomStatus: 'Occupied',
          housekeepingStatus: toRoom.housekeeping,
          notes: `Guest moved from Room ${fromRoomNumber} (${liveBooking.reference})`.slice(0, 300),
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });

    // Release old summary & remaining locks
    tx.set(doc(db, 'pms_room_assignments', sanitizeFirestoreId(`asg-${liveBooking.id}-${fromRoomNumber}`, 'asg')), {
      ...buildValidatedRoomAssignment(
        {
          id: sanitizeFirestoreId(`asg-${liveBooking.id}-${fromRoomNumber}`, 'asg'),
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          roomNumber: fromRoomNumber,
          floor: fromRoom?.floor || Number(fromRoomNumber[0]) || 1,
          guestName: liveBooking.guestName,
          checkInDate: liveBooking.checkInDate,
          checkOutDate: todayIso > liveBooking.checkInDate ? todayIso : liveBooking.checkInDate,
          status: 'Released',
          nightlyRate: liveBooking.nightlyRate,
          assignedAt: liveBooking.createdAt,
          releasedAt: nowIso,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
    for (const ol of oldLockSnaps) {
      if (ol.bookingId && ol.bookingId !== liveBooking.id) continue;
      tx.set(doc(db, 'pms_room_assignments', ol.lockId), {
        ...buildValidatedRoomAssignment(
          {
            id: ol.lockId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            roomNumber: fromRoomNumber,
            floor: fromRoom?.floor || Number(fromRoomNumber[0]) || 1,
            guestName: liveBooking.guestName,
            checkInDate: ol.stayDate,
            checkOutDate: ol.stayDate,
            status: 'Released',
            nightlyRate: liveBooking.nightlyRate,
            assignedAt: liveBooking.createdAt,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }

    // Create new summary & remaining locks
    tx.set(doc(db, 'pms_room_assignments', sanitizeFirestoreId(`asg-${liveBooking.id}-${toRoomNumber}`, 'asg')), {
      ...buildValidatedRoomAssignment(
        {
          id: sanitizeFirestoreId(`asg-${liveBooking.id}-${toRoomNumber}`, 'asg'),
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          roomNumber: toRoomNumber,
          floor: toRoom.floor,
          guestName: liveBooking.guestName,
          checkInDate: todayIso,
          checkOutDate: liveBooking.checkOutDate,
          status: 'Checked In',
          nightlyRate: liveBooking.nightlyRate,
          assignedAt: nowIso,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });
    for (const nl of newLockSnaps) {
      tx.set(doc(db, 'pms_room_assignments', nl.lockId), {
        ...buildValidatedRoomAssignment(
          {
            id: nl.lockId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            roomNumber: toRoomNumber,
            floor: toRoom.floor,
            guestName: liveBooking.guestName,
            checkInDate: nl.stayDate,
            checkOutDate: nl.stayDate,
            status: 'Checked In',
            nightlyRate: liveBooking.nightlyRate,
            assignedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }
  });

  await recordAuditLog({
    action: 'guest_room_moved',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: `Room ${fromRoomNumber}`,
    newSummary: `Moved to Room ${toRoomNumber} (${reason}) · Room ${fromRoomNumber} -> Needs Cleaning`,
    actorEmail,
    actorRole,
  });
}

/**
 * Marks a confirmed/reserved un-arrived booking as No-Show, releases room locks,
 * records reason/actor/timestamp, and preserves full booking & payment history.
 */
export async function markNoShowTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  reason?: string;
  actorEmail: string;
  actorRole: StaffRole;
  nowIso?: string;
}): Promise<void> {
  const {
    booking,
    allRooms,
    reason = 'Guest did not arrive (No-Show)',
    actorEmail,
    actorRole,
    nowIso = new Date().toISOString(),
  } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');
  if (
    booking.status !== 'Pending' &&
    booking.status !== 'Reserved' &&
    booking.status !== 'Confirmed'
  ) {
    throw new PmsTransactionValidationError(
      `Only un-arrived bookings can be marked No-Show (${booking.reference} is ${booking.status}).`
    );
  }

  const uid = auth.currentUser.uid;
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');
  const holdId = sanitizeFirestoreId(`hold-${booking.id}`, 'hold');
  const stayDates = enumerateStayDates(booking.checkInDate, booking.checkOutDate, 45);
  const folioPaymentStatus: 'Unpaid' | 'Partial' | 'Paid' =
    booking.paymentStatus === 'Refunded' ? 'Unpaid' : booking.paymentStatus;

  await runTransaction(db, async (tx) => {
    // Phase 1: ALL reads before ANY writes
    const bookingRef = doc(db, 'pms_bookings', booking.id);
    const liveSnap = await tx.get(bookingRef);
    const liveBooking = liveSnap.exists()
      ? ({ id: booking.id, ...(liveSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
      : booking;
    if (
      liveBooking.status !== 'Pending' &&
      liveBooking.status !== 'Reserved' &&
      liveBooking.status !== 'Confirmed'
    ) {
      throw new PmsTransactionValidationError(
        `Booking ${liveBooking.reference} is ${liveBooking.status} and cannot be marked No-Show.`
      );
    }

    const roomReads = new Map<string, PmsRoomRecord | undefined>();
    for (const roomNo of liveBooking.roomNumbers) {
      const snap = await tx.get(doc(db, 'pms_rooms', `room-${roomNo}`));
      roomReads.set(
        roomNo,
        snap.exists()
          ? (snap.data() as PmsRoomRecord)
          : allRooms.find((r) => r.roomNumber === roomNo)
      );
    }
    const holdRef = doc(db, 'pms_reservation_holds', holdId);
    const holdSnap = await tx.get(holdRef);

    const lockItems: Array<{ lockId: string; roomNo: string; stayDate: string }> = [];
    for (const roomNo of liveBooking.roomNumbers) {
      for (const stayDate of stayDates) {
        lockItems.push({
          lockId: sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock'),
          roomNo,
          stayDate,
        });
      }
    }
    const lockSnaps = await Promise.all(
      lockItems.map(async (item) => ({
        ...item,
        snap: await tx.get(doc(db, 'pms_room_assignments', item.lockId)),
      }))
    );

    // Phase 2: ALL writes
    tx.update(
      bookingRef,
      stripUndefinedDeep({
        status: 'Cancelled',
        noShowAt: nowIso,
        noShowBy: actorEmail,
        noShowReason: reason.slice(0, 300),
        cancelledAt: nowIso,
        cancelledBy: actorEmail,
        cancellationReason: `No-Show: ${reason}`.slice(0, 300),
        holdUntilDate: '',
        holdUntilTime: '',
        updatedAt: nowIso,
      })
    );

    tx.set(doc(db, 'pms_folios', folioId), {
      ...buildValidatedGuestFolio(
        {
          id: folioId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          guestName: liveBooking.guestName,
          guestPhone: liveBooking.guestPhone,
          roomNumbers: liveBooking.roomNumbers,
          nights: liveBooking.nights,
          nightlyRate: liveBooking.nightlyRate,
          baseAmount: liveBooking.baseAmount,
          extraChargesAmount: liveBooking.extraChargesAmount,
          discountAmount: liveBooking.discountAmount,
          totalAmount: liveBooking.totalAmount,
          paidAmount: liveBooking.paidAmount,
          balanceAmount: liveBooking.balanceAmount,
          paymentStatus: folioPaymentStatus,
          folioStatus: 'Void',
          extraCharges: liveBooking.extraCharges || [],
          createdAt: liveBooking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });

    if (holdSnap.exists() || liveBooking.holdUntilDate) {
      tx.set(holdRef, {
        ...buildValidatedReservationHold(
          {
            id: holdId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            guestName: liveBooking.guestName,
            guestPhone: liveBooking.guestPhone,
            roomNumbers: liveBooking.roomNumbers,
            holdUntilDate: liveBooking.holdUntilDate || '',
            holdUntilTime: liveBooking.holdUntilTime || '',
            status: 'Released',
            notes: `No-Show: ${reason}`.slice(0, 300),
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }

    for (const roomNo of liveBooking.roomNumbers) {
      const base = roomReads.get(roomNo);
      const asgId = sanitizeFirestoreId(`asg-${liveBooking.id}-${roomNo}`, 'asg');
      tx.set(doc(db, 'pms_room_assignments', asgId), {
        ...buildValidatedRoomAssignment(
          {
            id: asgId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            guestName: liveBooking.guestName,
            checkInDate: liveBooking.checkInDate,
            checkOutDate: liveBooking.checkOutDate,
            status: 'Released',
            nightlyRate: liveBooking.nightlyRate,
            assignedAt: liveBooking.createdAt,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
      if (!base || base.currentBookingId === liveBooking.id || !base.currentBookingId) {
        const nextStatus = base?.housekeeping === 'Needs Cleaning' ? 'Housekeeping' : 'Available';
        tx.set(
          doc(db, 'pms_rooms', `room-${roomNo}`),
          stripUndefinedDeep({
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            category: base?.category || 'Furnished AC Double Room',
            status: nextStatus,
            housekeeping: base?.housekeeping || 'Clean',
            tariff: base?.tariff || liveBooking.nightlyRate || 2200,
            currentGuestName: '',
            currentBookingId: '',
            holdUntilDate: '',
            holdUntilTime: '',
            notes: base?.notes || '',
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    for (const item of lockSnaps) {
      const existingData = item.snap.exists()
        ? (item.snap.data() as { bookingId?: string })
        : null;
      if (existingData && existingData.bookingId && existingData.bookingId !== liveBooking.id) {
        continue;
      }
      const base = roomReads.get(item.roomNo);
      tx.set(doc(db, 'pms_room_assignments', item.lockId), {
        ...buildValidatedRoomAssignment(
          {
            id: item.lockId,
            bookingId: liveBooking.id,
            bookingReference: liveBooking.reference,
            roomNumber: item.roomNo,
            floor: base?.floor || Number(item.roomNo[0]) || 1,
            guestName: liveBooking.guestName,
            checkInDate: item.stayDate,
            checkOutDate: item.stayDate,
            status: 'Released',
            nightlyRate: liveBooking.nightlyRate,
            assignedAt: liveBooking.createdAt,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }
  });

  await recordAuditLog({
    action: 'booking_no_show',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: booking.status,
    newSummary: `Marked No-Show & inventory released (${reason})`,
    actorEmail,
    actorRole,
  });
}

export type InventoryDiscrepancyKind =
  | 'stale_room_occupied_ref'
  | 'pending_release_on_clean_room'
  | 'early_retained_without_reason'
  | 'room_status_mismatch'
  | 'overdue_checkout_conflict'
  | 'expired_hold_still_active'
  | 'legacy_early_checkout_block';

export type InventoryDiscrepancyClassification =
  | 'fixable'
  | 'review_required'
  | 'blocked'
  | 'already_resolved'
  | 'conflict';

export interface InventoryDiscrepancy {
  id: string;
  kind: InventoryDiscrepancyKind;
  classification: InventoryDiscrepancyClassification;
  severity: 'high' | 'medium' | 'low';
  safeAutoFix: boolean;
  requiresOwnerApproval: boolean;
  supportsRetainDecision?: boolean;
  resolutionStatus: 'open' | 'resolved' | 'blocked' | 'conflict';
  requiredPermission: string;
  roomNumber: string;
  bookingId?: string;
  bookingReference?: string;
  problem: string;
  conflictingData: string;
  expectedData: string;
  evidence: string;
  recommendedCorrection: string;
  dateRange?: { startDate: string; endDate: string; nightsCount: number };
  conflictingBookings?: string[];
  sourceBookingUpdatedAt?: string;
  sourceRoomUpdatedAt?: string;
  actionType:
    | 'clear_room_stale_ref'
    | 'sync_room_status_to_snapshot'
    | 'release_early_checkout_remaining'
    | 'retain_early_checkout_remaining'
    | 'release_expired_hold'
    | 'manual_review';
}

export interface InventoryDryRunReport {
  dryRunId: string;
  scannedAt: string;
  todayIso: string;
  roomsScanned: number;
  bookingsScanned: number;
  bookingPagesRead: number;
  malformedDocsCount: number;
  scanComplete: boolean;
  rooms: PmsRoomRecord[];
  bookings: PmsBookingRecord[];
  discrepancies: InventoryDiscrepancy[];
  summary: {
    total: number;
    highPriority: number;
    reviewRequired: number;
    fixable: number;
    blocked: number;
    conflict: number;
    alreadyResolved: number;
  };
}

export interface ReconciliationItemResult {
  discrepancyId: string;
  roomNumber: string;
  bookingReference?: string;
  action: 'release' | 'retain' | 'clear_stale_ref' | 'sync_status' | 'release_expired_hold' | 'skip';
  status: 'applied' | 'already_resolved' | 'blocked' | 'skipped' | 'failed';
  message: string;
}

export interface ReconciliationApplyResult {
  operationId: string;
  dryRunId: string;
  appliedCount: number;
  alreadyResolvedCount: number;
  blockedCount: number;
  skippedCount: number;
  errors: string[];
  authError?: string;
  itemResults: ReconciliationItemResult[];
}

export function summarizeInventoryDiscrepancies(
  items: InventoryDiscrepancy[]
): InventoryDryRunReport['summary'] {
  return {
    total: items.length,
    highPriority: items.filter((i) => i.severity === 'high').length,
    reviewRequired: items.filter((i) => i.classification === 'review_required').length,
    fixable: items.filter((i) => i.classification === 'fixable').length,
    blocked: items.filter((i) => i.classification === 'blocked').length,
    conflict: items.filter((i) => i.classification === 'conflict').length,
    alreadyResolved: items.filter((i) => i.classification === 'already_resolved').length,
  };
}

/**
 * Pure dry-run PMS inventory reconciliation scanner.
 * Never mutates Firestore or hides ambiguous active bookings.
 */
export function detectInventoryDiscrepancies(options: {
  rooms: PmsRoomRecord[];
  bookings: PmsBookingRecord[];
  todayIso?: string;
  nowMs?: number;
}): InventoryDiscrepancy[] {
  const nowMs = options.nowMs ?? Date.now();
  const parts = getKolkataDateParts(nowMs);
  const todayIso = options.todayIso || parts.isoDate;
  const { rooms, bookings } = options;
  const bookingById = new Map(bookings.map((b) => [b.id, b]));
  const items: InventoryDiscrepancy[] = [];

  const findOverlappingBookingsForRelease = (
    targetBooking: PmsBookingRecord,
    roomNumber: string,
    startIso: string,
    endIso: string
  ): PmsBookingRecord[] => {
    return bookings.filter((other) => {
      if (other.id === targetBooking.id || !other.roomNumbers.includes(roomNumber)) return false;
      const interval = getBookingBlockedInterval(other, todayIso, nowMs);
      if (!interval) return false;
      return datesOverlap(startIso, endIso, interval.checkInDate, interval.checkOutDate);
    });
  };

  for (const room of rooms) {
    const snap = getRoomOperationalSnapshot({
      room,
      bookings,
      todayIso,
      nowMinutesOfDay: parts.minutesOfDay,
      nowMs,
    });

    // 1. Room doc references a booking that is Checked Out / Cancelled / missing
    if (room.currentBookingId) {
      const refBooking = bookingById.get(room.currentBookingId);
      if (!refBooking || refBooking.status === 'Checked Out' || refBooking.status === 'Cancelled') {
        items.push({
          id: `stale-ref-${room.roomNumber}-${room.currentBookingId}`,
          kind: 'stale_room_occupied_ref',
          classification: 'fixable',
          severity: 'high',
          safeAutoFix: true,
          requiresOwnerApproval: false,
          resolutionStatus: 'open',
          requiredPermission: 'Owner / Manager',
          roomNumber: room.roomNumber,
          bookingId: refBooking?.id,
          bookingReference: refBooking?.reference || room.currentBookingId,
          problem: 'Room document still points to a completed/cancelled/missing booking.',
          conflictingData: `Room doc: status=${room.status}, currentBookingId=${room.currentBookingId} · Booking status=${refBooking?.status || 'Missing'}`,
          expectedData: `Room ${room.roomNumber} currentBookingId cleared and status=${snap.displayStatus}`,
          evidence: refBooking
            ? `${refBooking.reference} is ${refBooking.status}`
            : `No booking document matching ${room.currentBookingId} found`,
          recommendedCorrection: `Clear stale booking link on Room ${room.roomNumber} and align status with live snapshot (${snap.displayStatus}).`,
          sourceRoomUpdatedAt: toIsoTimestampString(room.updatedAt) || undefined,
          sourceBookingUpdatedAt: refBooking ? toIsoTimestampString(refBooking.updatedAt) || undefined : undefined,
          actionType: 'clear_room_stale_ref',
        });
      }
    }

    // 2. Stored room.status mismatches computed operational snapshot (excluding Maintenance)
    if (
      room.status !== 'Maintenance' &&
      snap.displayStatus !== room.status &&
      !(room.status === 'Available' && snap.displayStatus === 'Reserved' && snap.earlyRetainedBookings.length > 0)
    ) {
      items.push({
        id: `status-mismatch-${room.roomNumber}`,
        kind: 'room_status_mismatch',
        classification: 'fixable',
        severity: 'medium',
        safeAutoFix: true,
        requiresOwnerApproval: false,
        resolutionStatus: 'open',
        requiredPermission: 'Owner / Manager',
        roomNumber: room.roomNumber,
        bookingId: snap.currentStay?.id || snap.arrivingToday?.id,
        bookingReference: snap.currentStay?.reference || snap.arrivingToday?.reference,
        problem: `Stored room status "${room.status}" disagrees with live booking/housekeeping state "${snap.displayStatus}".`,
        conflictingData: `Room doc: ${room.status} / HK: ${room.housekeeping} · Live snapshot: ${snap.displayStatus}`,
        expectedData: `Room ${room.roomNumber} status="${snap.displayStatus}"`,
        evidence: snap.currentStay
          ? `Active Checked-In stay ${snap.currentStay.reference}`
          : snap.arrivingToday
            ? `Arriving reservation ${snap.arrivingToday.reference}`
            : `HK=${room.housekeeping}, no active Checked-In stay`,
        recommendedCorrection: `Synchronize Room ${room.roomNumber} status to "${snap.displayStatus}".`,
        sourceRoomUpdatedAt: toIsoTimestampString(room.updatedAt) || undefined,
        actionType: 'sync_room_status_to_snapshot',
      });
    }

    // 3. Pending early-checkout release still waiting even though room is already Clean
    for (const b of snap.pendingReleaseBookings) {
      if (room.housekeeping === 'Clean') {
        const startDate = b.checkInDate > todayIso ? b.checkInDate : todayIso;
        const nightsCount = enumerateStayDates(startDate, b.checkOutDate, 365).length;
        const overlaps = findOverlappingBookingsForRelease(b, room.roomNumber, startDate, b.checkOutDate);
        const hasConflict = overlaps.length > 0;
        items.push({
          id: `pending-release-${room.roomNumber}-${b.id}`,
          kind: 'pending_release_on_clean_room',
          classification: hasConflict ? 'conflict' : 'fixable',
          severity: 'high',
          safeAutoFix: !hasConflict,
          requiresOwnerApproval: hasConflict,
          resolutionStatus: hasConflict ? 'conflict' : 'open',
          requiredPermission: 'Owner / Manager',
          roomNumber: room.roomNumber,
          bookingId: b.id,
          bookingReference: b.reference,
          problem: hasConflict
            ? `Pre-authorized release on ${b.reference} overlaps with another active booking.`
            : 'Pre-authorized early check-out release was not applied after housekeeping marked the room Clean.',
          conflictingData: `Room HK=Clean · ${b.reference} has earlyCheckOutPendingRelease=true through ${b.checkOutDate}`,
          expectedData: hasConflict
            ? `Resolve conflict with ${overlaps.map((o) => o.reference).join(', ')} first`
            : `Release ${nightsCount} night(s) (${startDate} → ${b.checkOutDate}) into sellable inventory`,
          evidence: `Checked out early on ${b.actualCheckOutDate || b.checkedOutAt?.slice(0, 10) || 'unknown'} · Room ${room.roomNumber} is ${room.status} / ${room.housekeeping}`,
          recommendedCorrection: hasConflict
            ? `Blocked by overlapping reservation(s): ${overlaps.map((o) => `${o.reference} (${o.checkInDate}→${o.checkOutDate})`).join(', ')}. Review manually.`
            : `Release remaining dates (${startDate} → ${b.checkOutDate}, ${nightsCount} night(s)) for ${b.reference}.`,
          dateRange: { startDate, endDate: b.checkOutDate, nightsCount },
          conflictingBookings: overlaps.map((o) => o.reference),
          sourceBookingUpdatedAt: toIsoTimestampString(b.updatedAt) || undefined,
          sourceRoomUpdatedAt: toIsoTimestampString(room.updatedAt) || undefined,
          actionType: hasConflict ? 'manual_review' : 'release_early_checkout_remaining',
        });
      }
    }

    // 4. Legacy / unexplained early-checkout block (no recorded retention reason or authorizer)
    for (const b of snap.earlyRetainedBookings) {
      if (!b.earlyCheckOutPendingRelease && !b.inventoryRetainedReason) {
        const startDate = b.checkInDate > todayIso ? b.checkInDate : todayIso;
        const nightsCount = enumerateStayDates(startDate, b.checkOutDate, 365).length;
        const overlaps = findOverlappingBookingsForRelease(b, room.roomNumber, startDate, b.checkOutDate);
        const hasConflict = overlaps.length > 0;
        const roomReadyForResale = room.status === 'Available' && room.housekeeping === 'Clean';
        const actualOut = b.actualCheckOutDate || b.checkedOutAt?.slice(0, 10) || 'unknown';
        items.push({
          id: `legacy-early-co-${room.roomNumber}-${b.id}`,
          kind: 'legacy_early_checkout_block',
          classification: hasConflict ? 'conflict' : 'review_required',
          severity: 'high',
          safeAutoFix: false,
          requiresOwnerApproval: true,
          supportsRetainDecision: true,
          resolutionStatus: hasConflict ? 'conflict' : 'open',
          requiredPermission: 'Owner / Manager',
          roomNumber: room.roomNumber,
          bookingId: b.id,
          bookingReference: b.reference,
          problem:
            'Early check-out booking is retaining remaining nights with no recorded retention reason or authorizer.',
          conflictingData: `${b.reference} checked out early (${actualOut}), retained until ${b.checkOutDate} · Room status=${room.status} / HK=${room.housekeeping} · Retention reason: missing · Authorizer: missing`,
          expectedData: hasConflict
            ? `Manual resolution required due to overlapping booking(s): ${overlaps.map((o) => o.reference).join(', ')}`
            : roomReadyForResale
              ? `Release unused inventory (${startDate} → ${b.checkOutDate}, ${nightsCount} night(s)) OR record explicit retention reason & authorizer.`
              : `Room ${room.roomNumber} is ${room.status} / ${room.housekeeping}; review before releasing or retaining remaining nights.`,
          evidence: `Check-in: ${b.checkInDate} · Scheduled out: ${b.checkOutDate} · Actual early CO: ${actualOut} · Room: ${room.status}/${room.housekeeping} · Conflicts: ${hasConflict ? overlaps.map((o) => o.reference).join(', ') : 'None'}`,
          recommendedCorrection: hasConflict
            ? `Release blocked by conflicting booking(s): ${overlaps.map((o) => `${o.reference} (${o.checkInDate}→${o.checkOutDate})`).join(', ')}. Review manually.`
            : roomReadyForResale
              ? `Release unused inventory for Room ${room.roomNumber} from ${startDate} to ${b.checkOutDate} (${nightsCount} night(s)), preserving ${b.reference} history & financials.`
              : `Review Room ${room.roomNumber} housekeeping/status (${room.status} / ${room.housekeeping}) before releasing or retaining ${b.reference} (${startDate} → ${b.checkOutDate}).`,
          dateRange: { startDate, endDate: b.checkOutDate, nightsCount },
          conflictingBookings: overlaps.map((o) => o.reference),
          sourceBookingUpdatedAt: toIsoTimestampString(b.updatedAt) || undefined,
          sourceRoomUpdatedAt: toIsoTimestampString(room.updatedAt) || undefined,
          actionType: hasConflict ? 'manual_review' : 'release_early_checkout_remaining',
        });
      }
    }

    // 5. Overdue checkout conflicting with incoming reservation (manual review only!)
    if (snap.overdueConflictWithUpcoming && snap.currentStay && snap.overdueConflictBooking) {
      items.push({
        id: `overdue-conflict-${room.roomNumber}-${snap.currentStay.id}`,
        kind: 'overdue_checkout_conflict',
        classification: 'conflict',
        severity: 'high',
        safeAutoFix: false,
        requiresOwnerApproval: true,
        resolutionStatus: 'conflict',
        requiredPermission: 'Owner / Manager',
        roomNumber: room.roomNumber,
        bookingId: snap.currentStay.id,
        bookingReference: snap.currentStay.reference,
        problem: 'Overdue Checked-In guest overlaps with an incoming reservation today.',
        conflictingData: `In-house ${snap.currentStay.reference} (due out ${snap.currentStay.checkOutDate}) vs. Incoming ${snap.overdueConflictBooking.reference} (${snap.overdueConflictBooking.checkInDate})`,
        expectedData: 'Complete check-out or move one booking to another open room.',
        evidence: `Room ${room.roomNumber} overdue checkout past cutoff`,
        recommendedCorrection: 'Manual desk resolution required: complete check-out or move the incoming/current guest.',
        conflictingBookings: [snap.overdueConflictBooking.reference],
        actionType: 'manual_review',
      });
    }
  }

  // 6. Expired holds still blocking inventory
  for (const b of bookings) {
    if (isBookingHoldExpired(b, nowMs)) {
      items.push({
        id: `expired-hold-${b.id}`,
        kind: 'expired_hold_still_active',
        classification: 'fixable',
        severity: 'low',
        safeAutoFix: true,
        requiresOwnerApproval: false,
        resolutionStatus: 'open',
        requiredPermission: 'Owner / Manager',
        roomNumber: b.roomNumbers.join(', ') || 'Unassigned',
        bookingId: b.id,
        bookingReference: b.reference,
        problem: 'Temporary reservation hold has passed its expiry time.',
        conflictingData: `${b.reference} (${b.status}) hold expired at ${b.holdUntilDate} ${b.holdUntilTime || ''}`.trim(),
        expectedData: 'Hold released and room(s) returned to sellable inventory.',
        evidence: `Hold deadline ${b.holdUntilDate} ${b.holdUntilTime || ''}`.trim(),
        recommendedCorrection: `Release expired hold ${b.reference} back to inventory.`,
        sourceBookingUpdatedAt: toIsoTimestampString(b.updatedAt) || undefined,
        actionType: 'release_expired_hold',
      });
    }
  }

  return items.sort((a, b) => {
    const sevRank = { high: 0, medium: 1, low: 2 };
    return sevRank[a.severity] - sevRank[b.severity];
  });
}

/**
 * Full read-only paginated Dry Run scanner across ALL pms_rooms and ALL pms_bookings.
 * Never mutates Firestore and never silently truncates to the first 10 or 350 bookings.
 */
export async function runPaginatedInventoryDryRun(options?: {
  pageSize?: number;
  maxPages?: number;
  todayIso?: string;
  nowMs?: number;
}): Promise<InventoryDryRunReport> {
  const pageSize = Math.min(500, Math.max(50, options?.pageSize ?? 250));
  const maxPages = Math.min(40, Math.max(1, options?.maxPages ?? 20));
  const nowMs = options?.nowMs ?? Date.now();
  const todayIso = options?.todayIso || getKolkataTodayIso(nowMs);
  const dryRunId = `dry-${todayIso.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8)}`;

  // 1. Scan all rooms (canonical 40 rooms, capped at 100 safely)
  const roomSnap = await getDocs(
    query(collection(db, 'pms_rooms'), orderBy(documentId()), limit(100))
  );
  const rooms: PmsRoomRecord[] = [];
  let malformedDocsCount = 0;
  roomSnap.forEach((docSnap) => {
    const raw = docSnap.data() as Record<string, unknown>;
    if (!raw || typeof raw.roomNumber !== 'string') {
      malformedDocsCount += 1;
      return;
    }
    rooms.push({
      id: docSnap.id,
      ...(raw as Omit<PmsRoomRecord, 'id'>),
      updatedAt: toIsoTimestampString(raw.updatedAt) || undefined,
    });
  });
  rooms.sort((a, b) => compareStringsAsc(a.roomNumber, b.roomNumber, true));

  // 2. Paginate across ALL pms_bookings using deterministic documentId() cursor
  const bookings: PmsBookingRecord[] = [];
  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  let bookingPagesRead = 0;
  let scanComplete = false;

  while (bookingPagesRead < maxPages) {
    const q: Query<DocumentData> = lastDoc
      ? query(
          collection(db, 'pms_bookings'),
          orderBy(documentId()),
          startAfter(lastDoc),
          limit(pageSize)
        )
      : query(collection(db, 'pms_bookings'), orderBy(documentId()), limit(pageSize));
    const snap: QuerySnapshot<DocumentData> = await getDocs(q);
    bookingPagesRead += 1;
    if (snap.empty) {
      scanComplete = true;
      break;
    }
    snap.forEach((docSnap: QueryDocumentSnapshot<DocumentData>) => {
      const raw = docSnap.data() as Record<string, unknown>;
      if (!raw || !Array.isArray(raw.roomNumbers)) {
        malformedDocsCount += 1;
        return;
      }
      bookings.push({
        id: docSnap.id,
        ...(raw as Omit<PmsBookingRecord, 'id'>),
        createdAt: toIsoTimestampString(raw.createdAt),
        updatedAt: toIsoTimestampString(raw.updatedAt) || undefined,
        checkedInAt: toIsoTimestampString(raw.checkedInAt) || undefined,
        checkedOutAt: toIsoTimestampString(raw.checkedOutAt) || undefined,
        cancelledAt: toIsoTimestampString(raw.cancelledAt) || undefined,
        earlyCheckOutDecisionAt: toIsoTimestampString(raw.earlyCheckOutDecisionAt) || undefined,
        inventoryReleasedAt: toIsoTimestampString(raw.inventoryReleasedAt) || undefined,
        inventoryRetainedAt: toIsoTimestampString(raw.inventoryRetainedAt) || undefined,
      });
    });
    lastDoc = snap.docs[snap.docs.length - 1];
    if (snap.docs.length < pageSize) {
      scanComplete = true;
      break;
    }
  }

  const discrepancies = detectInventoryDiscrepancies({
    rooms,
    bookings,
    todayIso,
    nowMs,
  });

  return {
    dryRunId,
    scannedAt: new Date(nowMs).toISOString(),
    todayIso,
    roomsScanned: rooms.length,
    bookingsScanned: bookings.length,
    bookingPagesRead,
    malformedDocsCount,
    scanComplete,
    rooms,
    bookings,
    discrepancies,
    summary: summarizeInventoryDiscrepancies(discrepancies),
  };
}

/**
 * Applies ONLY the discrepancies explicitly selected by Owner/Manager.
 * Pre-validates Google Firebase Admin session, refreshes ID token, re-validates records
 * inside each transaction, records durable audit logs, and reports per-item results.
 */
export async function applyReconciliationFixesTransaction(options: {
  discrepancies: InventoryDiscrepancy[];
  allRooms: PmsRoomRecord[];
  allBookings: PmsBookingRecord[];
  actorEmail: string;
  actorRole: StaffRole;
  dryRunId?: string;
  decisionsById?: Record<string, 'release' | 'retain'>;
  retainReasonsById?: Record<string, string>;
}): Promise<ReconciliationApplyResult> {
  const {
    discrepancies,
    allRooms,
    allBookings,
    actorEmail,
    actorRole,
    dryRunId = 'manual',
    decisionsById = {},
    retainReasonsById = {},
  } = options;
  const operationId = `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const session = await verifyGoogleAdminWriteSession({
    actorRole,
    requireManagerOrOwner: true,
    forceRefreshToken: true,
  });
  if (!session.ok) {
    const authMessage =
      session.message ||
      'Your Owner/Manager session is not connected. Please sign in with the authorized Google Admin account.';
    return {
      operationId,
      dryRunId,
      appliedCount: 0,
      alreadyResolvedCount: 0,
      blockedCount: discrepancies.length,
      skippedCount: 0,
      errors: [authMessage],
      authError: authMessage,
      itemResults: discrepancies.map((item) => ({
        discrepancyId: item.id,
        roomNumber: item.roomNumber,
        bookingReference: item.bookingReference,
        action: 'skip',
        status: 'blocked',
        message: authMessage,
      })),
    };
  }

  const verifiedActorEmail = session.email || actorEmail;
  const bookingById = new Map(allBookings.map((b) => [b.id, b]));
  const roomByNumber = new Map(allRooms.map((r) => [r.roomNumber, r]));
  let appliedCount = 0;
  let alreadyResolvedCount = 0;
  let blockedCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];
  const itemResults: ReconciliationItemResult[] = [];

  for (const item of discrepancies) {
    if (item.actionType === 'manual_review' || item.classification === 'conflict') {
      blockedCount += 1;
      itemResults.push({
        discrepancyId: item.id,
        roomNumber: item.roomNumber,
        bookingReference: item.bookingReference,
        action: 'skip',
        status: 'blocked',
        message: 'Blocked for manual review due to active conflict or ambiguous stay.',
      });
      continue;
    }

    const decision = decisionsById[item.id] || 'release';

    try {
      if (item.actionType === 'release_early_checkout_remaining' && item.bookingId) {
        const b = bookingById.get(item.bookingId);
        if (!b) {
          skippedCount += 1;
          itemResults.push({
            discrepancyId: item.id,
            roomNumber: item.roomNumber,
            bookingReference: item.bookingReference,
            action: decision,
            status: 'skipped',
            message: 'Booking record not found in current scan. Re-run Dry Run.',
          });
          continue;
        }

        if (decision === 'retain') {
          const retainReason = (retainReasonsById[item.id] || '').trim();
          if (retainReason.length < 3) {
            blockedCount += 1;
            const msg = 'Retention reason (min 3 characters) is required to retain remaining nights.';
            errors.push(`${item.roomNumber}${item.bookingReference ? ` (${item.bookingReference})` : ''}: ${msg}`);
            itemResults.push({
              discrepancyId: item.id,
              roomNumber: item.roomNumber,
              bookingReference: item.bookingReference,
              action: 'retain',
              status: 'blocked',
              message: msg,
            });
            continue;
          }
          await retainEarlyCheckoutRemainingDatesTransaction({
            booking: b,
            reason: retainReason,
            actorEmail: verifiedActorEmail,
            actorRole,
            expectedUpdatedAt: item.sourceBookingUpdatedAt,
            discrepancyId: item.id,
            operationId,
            dryRunRef: dryRunId,
            source: 'pms_reconciliation',
          });
          appliedCount += 1;
          itemResults.push({
            discrepancyId: item.id,
            roomNumber: item.roomNumber,
            bookingReference: item.bookingReference,
            action: 'retain',
            status: 'applied',
            message: `Retained remaining nights with recorded reason: ${retainReason}.`,
          });
        } else {
          const res = await releaseEarlyCheckoutRemainingDatesTransaction({
            booking: b,
            allRooms,
            otherBookings: allBookings,
            reason:
              item.kind === 'legacy_early_checkout_block'
                ? 'Early checkout; room cleaned and released for resale'
                : `Reconciliation fix (${item.kind}): ${item.recommendedCorrection}`.slice(0, 280),
            actorEmail: verifiedActorEmail,
            actorRole,
            expectedUpdatedAt: item.sourceBookingUpdatedAt,
            discrepancyId: item.id,
            operationId,
            dryRunRef: dryRunId,
            source: 'pms_reconciliation',
          });
          if (res.outcome === 'already_released') {
            alreadyResolvedCount += 1;
            itemResults.push({
              discrepancyId: item.id,
              roomNumber: item.roomNumber,
              bookingReference: item.bookingReference,
              action: 'release',
              status: 'already_resolved',
              message: 'Already released previously — no duplicate update performed.',
            });
          } else {
            appliedCount += 1;
            itemResults.push({
              discrepancyId: item.id,
              roomNumber: item.roomNumber,
              bookingReference: item.bookingReference,
              action: 'release',
              status: 'applied',
              message: `Released ${res.releasedNights} unused night(s) for Room ${item.roomNumber}; original booking & financials preserved.`,
            });
          }
        }
      } else if (item.actionType === 'release_expired_hold' && item.bookingId) {
        const b = bookingById.get(item.bookingId);
        if (!b) {
          skippedCount += 1;
          continue;
        }
        await cancelBookingTransaction({
          booking: b,
          allRooms,
          reason: `Reconciliation: released expired hold (${b.holdUntilDate} ${b.holdUntilTime || ''})`.trim(),
          actorEmail: verifiedActorEmail,
          actorRole,
        });
        appliedCount += 1;
        itemResults.push({
          discrepancyId: item.id,
          roomNumber: item.roomNumber,
          bookingReference: item.bookingReference,
          action: 'release_expired_hold',
          status: 'applied',
          message: `Released expired hold ${b.reference}.`,
        });
      } else if (
        item.actionType === 'clear_room_stale_ref' ||
        item.actionType === 'sync_room_status_to_snapshot'
      ) {
        const room = roomByNumber.get(item.roomNumber);
        if (!room) {
          skippedCount += 1;
          continue;
        }
        const snap = getRoomOperationalSnapshot({ room, bookings: allBookings });
        const nextStatus: PmsRoomStatus =
          snap.displayStatus === 'Reserved' && snap.earlyRetainedBookings.length > 0 && !snap.arrivingToday
            ? room.housekeeping === 'Needs Cleaning'
              ? 'Housekeeping'
              : 'Available'
            : snap.displayStatus;
        await updateRoomOperationalState({
          room,
          nextStatus,
          nextHousekeeping: room.housekeeping,
          nextNotes: room.notes,
          activeBookings: allBookings,
          actorEmail: verifiedActorEmail,
          actorRole,
        });
        appliedCount += 1;
        itemResults.push({
          discrepancyId: item.id,
          roomNumber: item.roomNumber,
          bookingReference: item.bookingReference,
          action: item.actionType === 'clear_room_stale_ref' ? 'clear_stale_ref' : 'sync_status',
          status: 'applied',
          message: `Room ${item.roomNumber} synchronized to ${nextStatus}.`,
        });
      } else {
        skippedCount += 1;
        itemResults.push({
          discrepancyId: item.id,
          roomNumber: item.roomNumber,
          bookingReference: item.bookingReference,
          action: 'skip',
          status: 'skipped',
          message: 'Unsupported action type or missing target record.',
        });
      }
    } catch (err) {
      const formatted = formatStaffPmsError(err);
      errors.push(`${item.roomNumber}${item.bookingReference ? ` (${item.bookingReference})` : ''}: ${formatted}`);
      itemResults.push({
        discrepancyId: item.id,
        roomNumber: item.roomNumber,
        bookingReference: item.bookingReference,
        action: decision === 'retain' ? 'retain' : 'release',
        status: 'failed',
        message: formatted,
      });
    }
  }

  await recordAuditLog({
    action: 'pms_reconciliation_applied',
    entityType: 'database',
    entityId: 'pms-reconciliation',
    reference: operationId,
    newSummary: `dryRun=${dryRunId} · Applied ${appliedCount}, already resolved ${alreadyResolvedCount}, blocked ${blockedCount}, skipped ${skippedCount}, failed ${errors.length}`.slice(0, 480),
    source: 'pms_reconciliation',
    actorEmail: verifiedActorEmail,
    actorRole,
  });

  return {
    operationId,
    dryRunId,
    appliedCount,
    alreadyResolvedCount,
    blockedCount,
    skippedCount,
    errors,
    itemResults,
  };
}
