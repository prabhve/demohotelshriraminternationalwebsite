import {
  doc,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  PmsBookingRecord,
  PmsBookingStatus,
  PmsExtraCharge,
  PmsHousekeepingStatus,
  PmsPaymentEntry,
  PmsRoomRecord,
  PmsRoomStatus,
  StaffRole,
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
import { compareStringsAsc, compareTimestampsDesc } from '../utils/timestamp';
import { getEnquiryPmsEligibility } from '../utils/enquiryClassification';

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
 *   [checkInDate, checkOutDate) until manually released.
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
    return { checkInDate: todayIso, checkOutDate: booking.checkOutDate };
  }
  return null;
}

export interface RoomOperationalSnapshot {
  room: PmsRoomRecord;
  displayStatus: PmsRoomStatus;
  currentStay: PmsBookingRecord | null;
  arrivingToday: PmsBookingRecord | null;
  upcomingReservations: PmsBookingRecord[];
  earliestNextReservation: PmsBookingRecord | null;
  pastBookings: PmsBookingRecord[];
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

  let displayStatus: PmsRoomStatus = 'Available';
  if (options.room.status === 'Maintenance') {
    displayStatus = 'Maintenance';
  } else if (currentStay) {
    displayStatus = 'Occupied';
  } else if (options.room.status === 'Housekeeping' || options.room.housekeeping === 'Needs Cleaning') {
    displayStatus = 'Housekeeping';
  } else if (arrivingToday) {
    displayStatus = 'Reserved';
  } else {
    displayStatus = 'Available';
  }

  const holdTarget = arrivingToday || (displayStatus === 'Reserved' ? options.room : null);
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
    currentStay,
    arrivingToday,
    upcomingReservations,
    earliestNextReservation,
    pastBookings,
    isOverdueCheckout,
    overdueConflictWithUpcoming: Boolean(overdueConflictBooking),
    overdueConflictBooking,
    holdState,
    elapsedNights,
    remainingNights,
    upcomingReservedNights,
    occupiedOrReservedToday: Boolean(currentStay || arrivingToday),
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
    | 'early_retained';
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
          dateIso >= b.checkInDate &&
          dateIso < b.checkOutDate
      ) || null);

    const pastBookingCovers =
      roomBookings.find(
        (b) =>
          b.status === 'Checked Out' &&
          dateIso >= b.checkInDate &&
          dateIso < b.checkOutDate &&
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
        state: 'early_retained',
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
    if (roomDoc.status === 'Maintenance') {
      conflicts.push(
        `Room ${roomNo} is unavailable (currently marked under Maintenance). Please choose another room.`
      );
      continue;
    }

    const overlapping = bookings.find((b) => {
      if (b.id === excludeBookingId) return false;
      if (!b.roomNumbers.includes(roomNo)) return false;
      const interval = getBookingBlockedInterval(b, todayIso, nowMs);
      if (!interval) return false;
      return datesOverlap(checkInDate, checkOutDate, interval.checkInDate, interval.checkOutDate);
    });

    if (overlapping) {
      conflicts.push(
        `Room ${roomNo} is unavailable for the selected dates (conflicts with ${overlapping.reference} · ${overlapping.guestName}). Please choose another room or change the booking dates.`
      );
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
}): PmsRoomRecord[] {
  const { rooms, bookings, checkInDate, checkOutDate, preferredFloors, excludeBookingId } =
    options;
  const preferredSet = new Set(preferredFloors || []);

  const available = rooms.filter((r) => {
    if (r.status === 'Maintenance') return false;
    return (
      findRoomConflicts({
        rooms: [r],
        bookings,
        requestedRooms: [r.roomNumber],
        checkInDate,
        checkOutDate,
        excludeBookingId,
      }).length === 0
    );
  });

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
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const {
    room,
    nextStatus,
    nextHousekeeping,
    nextTariff,
    nextNotes,
    activeBookings,
    actorEmail,
    actorRole,
  } = options;

  if (!auth.currentUser) {
    throw new Error('Cloud sign-in is required to update room status.');
  }

  const todayIso = getKolkataTodayIso();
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

  try {
    const uid = auth.currentUser.uid;
    const hkId = `hk-room-${room.roomNumber}`;
    await runTransaction(db, async (tx) => {
      // Phase 1: Reads
      const ref = doc(db, 'pms_rooms', room.id);
      const snap = await tx.get(ref);
      const current = snap.exists() ? (snap.data() as Partial<PmsRoomRecord>) : room;

      const hkPayload = buildValidatedHousekeepingRecord(
        {
          id: hkId,
          roomNumber: room.roomNumber,
          floor: room.floor,
          roomStatus: nextStatus,
          housekeepingStatus: nextHousekeeping,
          ...(nextHousekeeping === 'Clean' ? { lastCleanedAt: new Date().toISOString() } : {}),
          notes: typeof nextNotes === 'string' ? nextNotes.slice(0, 300) : current.notes || '',
        },
        uid
      );

      // Phase 2: Writes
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
    });

    await recordAuditLog({
      action: 'room_status_updated',
      entityType: 'room',
      entityId: room.id,
      reference: `Room ${room.roomNumber}`,
      oldSummary: `${room.status} / ${room.housekeeping}`,
      newSummary: `${nextStatus} / ${nextHousekeeping}`,
      actorEmail,
      actorRole,
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Firestore')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `pms_rooms/${room.id}`);
  }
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
    return 'You do not have permission to complete this PMS action. Verify your Google Admin session and try again.';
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
  actorEmail: string;
  actorRole: StaffRole;
  nowIso?: string;
}): Promise<void> {
  const {
    booking,
    allRooms,
    finalPayment,
    releaseRemainingDates = false,
    actorEmail,
    actorRole,
    nowIso = new Date().toISOString(),
  } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');

  const uid = auth.currentUser.uid;
  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());
  const isEarlyCheckOut = todayIso < booking.checkOutDate;
  const releasedRemaining = isEarlyCheckOut ? Boolean(releaseRemainingDates) : true;
  const folioId = sanitizeFirestoreId(`folio-${booking.id}`, 'folio');
  const holdId = sanitizeFirestoreId(`hold-${booking.id}`, 'hold');
  const stayDates = enumerateStayDates(booking.checkInDate, booking.checkOutDate, 45);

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

  await runTransaction(db, async (tx) => {
    // Phase 1: ALL reads before ANY writes
    const liveSnap = await tx.get(doc(db, 'pms_bookings', booking.id));
    const liveBooking = liveSnap.exists()
      ? ({ id: booking.id, ...(liveSnap.data() as Omit<PmsBookingRecord, 'id'>) } as PmsBookingRecord)
      : booking;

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

    // Phase 2: ALL writes
    tx.update(
      doc(db, 'pms_bookings', liveBooking.id),
      stripUndefinedDeep({
        status: 'Checked Out',
        checkedOutAt: nowIso,
        checkedOutBy: actorEmail,
        earlyCheckOut: isEarlyCheckOut,
        earlyCheckOutReleasedRemaining: isEarlyCheckOut ? releasedRemaining : undefined,
        payments: nextPayments,
        paidAmount: calc.paidAmount,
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
          folioStatus: calc.balanceAmount === 0 ? 'Settled' : 'Open',
          extraCharges: liveBooking.extraCharges || [],
          createdAt: liveBooking.createdAt,
        },
        uid
      ),
      updatedAt: serverTimestamp(),
    });

    if (finalPayment && finalPayment.amount > 0) {
      const payId = sanitizeFirestoreId(`pay-${liveBooking.id}-${finalPayment.id}`, 'pay');
      tx.set(
        doc(db, 'pms_payments', payId),
        buildValidatedPaymentRecord({
          id: payId,
          bookingId: liveBooking.id,
          bookingReference: liveBooking.reference,
          folioId,
          guestName: liveBooking.guestName,
          amount: finalPayment.amount,
          method: finalPayment.method,
          note: finalPayment.note || 'Final checkout settlement',
          status: 'Recorded',
          recordedBy: finalPayment.recordedBy || actorEmail,
          recordedAt: finalPayment.recordedAt || nowIso,
          createdByUid: uid,
        })
      );
    }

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
            notes: isEarlyCheckOut
              ? releasedRemaining
                ? 'Early check-out with remaining dates released'
                : 'Early check-out with remaining dates retained'
              : 'Checked out',
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });
    }

    for (const roomNo of liveBooking.roomNumbers) {
      const base = roomReads.get(roomNo);
      if (!base || base.currentBookingId === liveBooking.id || !base.currentBookingId) {
        tx.set(
          doc(db, 'pms_rooms', `room-${roomNo}`),
          stripUndefinedDeep({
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
          })
        );

        tx.set(doc(db, 'pms_housekeeping', `hk-room-${roomNo}`), {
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
        });
      }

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
            status: 'Checked Out',
            nightlyRate: liveBooking.nightlyRate,
            assignedAt: liveBooking.createdAt,
            releasedAt: nowIso,
          },
          uid
        ),
        updatedAt: serverTimestamp(),
      });

      for (const stayDate of stayDates) {
        const lockId = sanitizeFirestoreId(`lock-${roomNo}-${stayDate}`, 'lock');
        const isRemainingNight = isEarlyCheckOut && stayDate >= todayIso;
        const lockStatus = isRemainingNight
          ? releasedRemaining
            ? 'Released'
            : 'Reserved'
          : 'Checked Out';
        tx.set(doc(db, 'pms_room_assignments', lockId), {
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
              assignedAt: liveBooking.createdAt,
              ...(lockStatus !== 'Reserved' ? { releasedAt: nowIso } : {}),
            },
            uid
          ),
          updatedAt: serverTimestamp(),
        });
      }
    }
  });

  await recordAuditLog({
    action: isEarlyCheckOut ? 'guest_checked_out_early' : 'guest_checked_out',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: booking.status,
    newSummary: `Checked Out${
      isEarlyCheckOut
        ? releasedRemaining
          ? ' (Early · remaining nights released)'
          : ' (Early · remaining nights kept reserved)'
        : ''
    } · Paid ₹${latestCalc.paidAmount} · Balance ₹${latestCalc.balanceAmount} -> Rooms Needs Cleaning`,
    actorEmail,
    actorRole,
  });
}

export async function releaseEarlyCheckoutRemainingDatesTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  actorEmail: string;
  actorRole: StaffRole;
  nowIso?: string;
}): Promise<void> {
  const { booking, allRooms, actorEmail, actorRole, nowIso = new Date().toISOString() } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');
  const uid = auth.currentUser.uid;
  const todayIso = getKolkataTodayIso(Date.parse(nowIso) || Date.now());
  const stayDates = enumerateStayDates(booking.checkInDate, booking.checkOutDate, 45).filter(
    (d) => d >= todayIso
  );

  await runTransaction(db, async (tx) => {
    const lockIdsToRead: Array<{ lockId: string; roomNo: string; stayDate: string }> = [];
    for (const roomNo of booking.roomNumbers) {
      for (const stayDate of stayDates) {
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

    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        earlyCheckOutReleasedRemaining: true,
        updatedAt: nowIso,
      })
    );

    for (const item of lockSnaps) {
      const existingData = item.snap.exists()
        ? (item.snap.data() as { bookingId?: string })
        : null;
      if (existingData && existingData.bookingId && existingData.bookingId !== booking.id) {
        continue;
      }
      const base = allRooms.find((r) => r.roomNumber === item.roomNo);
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
    action: 'early_checkout_inventory_released',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: 'Early checkout remaining dates reserved',
    newSummary: `Released remaining dates (${todayIso} to ${booking.checkOutDate}) for rooms ${booking.roomNumbers.join(', ')}`,
    actorEmail,
    actorRole,
  });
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
