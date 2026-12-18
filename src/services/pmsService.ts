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

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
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

export function calculateNights(checkInDate: string, checkOutDate: string): number {
  if (!checkInDate || !checkOutDate) return 1;
  const start = Date.parse(`${checkInDate}T00:00:00Z`);
  const end = Date.parse(`${checkOutDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 1;
  return Math.max(1, Math.round((end - start) / (24 * 60 * 60 * 1000)));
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
  holdUntilTime?: string
): 'none' | 'active' | 'expiring_soon' | 'expired' {
  if (!holdUntilDate) return 'none';
  const timeStr = holdUntilTime && /^\d{2}:\d{2}/.test(holdUntilTime) ? holdUntilTime : '23:59';
  const targetMs = Date.parse(`${holdUntilDate}T${timeStr}:00`);
  if (Number.isNaN(targetMs)) return 'none';
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) return 'expired';
  if (diffMs <= 4 * 60 * 60 * 1000) return 'expiring_soon';
  return 'active';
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

  const paidAmount = params.payments
    ? params.payments.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
    : Math.max(0, Number(params.paidAmountOverride) || 0);

  const balanceAmount = Math.max(0, totalAmount - paidAmount);
  const paymentStatus: 'Unpaid' | 'Partial' | 'Paid' =
    totalAmount === 0 || paidAmount >= totalAmount
      ? paidAmount > 0
        ? 'Paid'
        : 'Unpaid'
      : paidAmount > 0
        ? 'Partial'
        : 'Unpaid';

  return {
    nights,
    nightlyRate,
    baseAmount,
    extraChargesAmount,
    discountAmount,
    totalAmount,
    paidAmount,
    balanceAmount,
    paymentStatus,
  };
}

export function findRoomConflicts(options: {
  rooms: PmsRoomRecord[];
  bookings: PmsBookingRecord[];
  requestedRooms: string[];
  checkInDate: string;
  checkOutDate: string;
  excludeBookingId?: string;
}): string[] {
  const { rooms, bookings, requestedRooms, checkInDate, checkOutDate, excludeBookingId } =
    options;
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

    const overlapping = bookings.find(
      (b) =>
        b.id !== excludeBookingId &&
        isActiveOccupancyStatus(b.status) &&
        b.roomNumbers.includes(roomNo) &&
        datesOverlap(checkInDate, checkOutDate, b.checkInDate, b.checkOutDate)
    );

    if (overlapping) {
      conflicts.push(
        `Room ${roomNo} is unavailable for the selected dates (conflicts with ${overlapping.reference} · ${overlapping.guestName}). Please choose another room or change the booking dates.`
      );
    }
  }

  return conflicts;
}

export async function initializeRoomsInFirestore(
  rooms: PmsRoomRecord[],
  actorEmail: string,
  actorRole: StaffRole
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Cloud Admin sign-in is required to initialize rooms in Firestore.');
  }
  const batch = writeBatch(db);
  for (const room of rooms) {
    batch.set(doc(db, 'pms_rooms', room.id), {
      roomNumber: room.roomNumber,
      floor: room.floor,
      category: room.category,
      status: room.status,
      housekeeping: room.housekeeping,
      tariff: room.tariff,
      currentGuestName: room.currentGuestName || '',
      currentBookingId: room.currentBookingId || '',
      holdUntilDate: room.holdUntilDate || '',
      holdUntilTime: room.holdUntilTime || '',
      notes: room.notes || '',
      updatedBy: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  await recordAuditLog({
    action: 'pms_initialize_rooms',
    entityType: 'room',
    entityId: 'all-40-rooms',
    newSummary: `Initialized ${rooms.length} canonical hotel rooms`,
    actorEmail,
    actorRole,
  });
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

  const activeStayForRoom = activeBookings.find(
    (b) =>
      (b.status === 'Checked In' || b.status === 'Reserved' || b.status === 'Confirmed') &&
      b.roomNumbers.includes(room.roomNumber)
  );

  if (nextStatus === 'Available' && activeStayForRoom) {
    throw new Error(
      `Room ${room.roomNumber} cannot be marked Available while active booking ${activeStayForRoom.reference} (${activeStayForRoom.status}) is assigned. Perform Check-Out or Cancellation first.`
    );
  }

  try {
    const uid = auth.currentUser.uid;
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'pms_rooms', room.id);
      const snap = await tx.get(ref);
      const current = snap.exists() ? (snap.data() as Partial<PmsRoomRecord>) : room;

      if (actorRole === 'housekeeping' && snap.exists()) {
        tx.update(ref, {
          status: nextStatus,
          housekeeping: nextHousekeeping,
          notes: typeof nextNotes === 'string' ? nextNotes.slice(0, 300) : current.notes || '',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const payload: Record<string, unknown> = {
        roomNumber: room.roomNumber,
        floor: room.floor,
        category: room.category,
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
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };

      tx.set(ref, stripUndefinedDeep(payload));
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

  // Client pre-check + inside transaction re-verification of assigned room docs
  if (isActiveOccupancyStatus(booking.status) && booking.roomNumbers.length > 0) {
    const conflicts = findRoomConflicts({
      rooms: allRooms,
      bookings: allBookings,
      requestedRooms: booking.roomNumbers,
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      excludeBookingId: booking.id,
    });
    if (conflicts.length > 0) {
      throw new Error(conflicts[0]);
    }
  }

  const uid = auth.currentUser.uid;
  const targetRoomStatus: PmsRoomStatus =
    booking.status === 'Checked In'
      ? 'Occupied'
      : booking.status === 'Reserved' || booking.status === 'Confirmed' || booking.status === 'Pending'
        ? 'Reserved'
        : booking.status === 'Checked Out'
          ? 'Housekeeping'
          : 'Available';

  try {
    await runTransaction(db, async (tx) => {
      // Phase 1: ALL transaction reads MUST run before ANY writes
      const prevRooms = existingBooking?.roomNumbers || [];
      const allInvolvedRoomNos = Array.from(new Set([...prevRooms, ...booking.roomNumbers]));
      const roomSnaps = new Map<string, PmsRoomRecord | null>();

      for (const roomNo of allInvolvedRoomNos) {
        const roomSnap = await tx.get(doc(db, 'pms_rooms', `room-${roomNo}`));
        roomSnaps.set(roomNo, roomSnap.exists() ? (roomSnap.data() as PmsRoomRecord) : null);
      }

      const enqRef = sourceEnquiryId ? doc(db, 'enquiries', sourceEnquiryId) : null;
      const enqSnap = enqRef ? await tx.get(enqRef) : null;

      // Re-verify live room locks inside transaction (prevents two concurrent staff double-booking)
      if (isActiveOccupancyStatus(booking.status)) {
        for (const roomNo of booking.roomNumbers) {
          const liveRoom = roomSnaps.get(roomNo);
          if (liveRoom) {
            if (liveRoom.status === 'Maintenance') {
              throw new Error(
                `Room ${roomNo} is unavailable (under Maintenance). Please choose another room.`
              );
            }
            if (
              liveRoom.currentBookingId &&
              liveRoom.currentBookingId !== booking.id &&
              (liveRoom.status === 'Occupied' || liveRoom.status === 'Reserved')
            ) {
              const linkedOther = allBookings.find((b) => b.id === liveRoom.currentBookingId);
              if (
                !linkedOther ||
                datesOverlap(
                  booking.checkInDate,
                  booking.checkOutDate,
                  linkedOther.checkInDate,
                  linkedOther.checkOutDate
                )
              ) {
                throw new Error(
                  `Room ${roomNo} is unavailable for the selected dates. Please choose another room or change the booking dates.`
                );
              }
            }
          }
        }
      }

      // Phase 2: ALL transaction writes cleanly sanitized
      tx.set(
        doc(db, 'pms_bookings', booking.id),
        stripUndefinedDeep({
          ...booking,
          createdBy: existingBooking?.createdBy || uid,
          createdAt: existingBooking?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
      );

      // Release unassigned rooms if room assignment was edited
      for (const oldRoomNo of prevRooms) {
        if (!booking.roomNumbers.includes(oldRoomNo)) {
          const liveOld = roomSnaps.get(oldRoomNo);
          if (liveOld && liveOld.currentBookingId === booking.id) {
            tx.set(doc(db, 'pms_rooms', `room-${oldRoomNo}`), {
              roomNumber: oldRoomNo,
              floor: liveOld.floor || Number(oldRoomNo[0]) || 1,
              category: liveOld.category || 'Furnished AC Double Room',
              status: 'Available',
              housekeeping: liveOld.housekeeping || 'Clean',
              tariff: Number(liveOld.tariff || booking.nightlyRate || 2200),
              currentGuestName: '',
              currentBookingId: '',
              holdUntilDate: '',
              holdUntilTime: '',
              notes: liveOld.notes || '',
              updatedBy: uid,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      // Bind newly/currently assigned rooms
      for (const roomNo of booking.roomNumbers) {
        const base =
          roomSnaps.get(roomNo) ||
          allRooms.find((r) => r.roomNumber === roomNo) || {
            id: `room-${roomNo}`,
            roomNumber: roomNo,
            floor: Number(roomNo[0]) || 1,
            category: 'Furnished AC Double Room',
            status: 'Available' as PmsRoomStatus,
            housekeeping: 'Clean' as PmsHousekeepingStatus,
            tariff: booking.nightlyRate || 2200,
            currentGuestName: '',
            currentBookingId: '',
            notes: '',
          };

        const isRelease = booking.status === 'Cancelled' || booking.status === 'Checked Out';
        tx.set(doc(db, 'pms_rooms', `room-${roomNo}`), {
          roomNumber: roomNo,
          floor: base.floor,
          category: base.category,
          status: targetRoomStatus,
          housekeeping:
            booking.status === 'Checked Out' ? 'Needs Cleaning' : base.housekeeping,
          tariff: base.tariff,
          currentGuestName: isRelease ? '' : booking.guestName,
          currentBookingId: isRelease ? '' : booking.id,
          holdUntilDate: isRelease ? '' : booking.holdUntilDate || '',
          holdUntilTime: isRelease ? '' : booking.holdUntilTime || '',
          notes: base.notes || '',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }

      // If converting from an enquiry, atomically mark enquiry converted
      if (enqRef && enqSnap && enqSnap.exists()) {
        tx.update(enqRef, {
          status: 'converted',
          linkedBookingId: booking.id,
          linkedBookingRef: booking.reference,
          updatedAt: serverTimestamp(),
        });
      }
    });

    await recordAuditLog({
      action: existingBooking ? 'booking_updated' : sourceEnquiryId ? 'enquiry_converted_to_booking' : 'booking_created',
      entityType: 'booking',
      entityId: booking.id,
      reference: booking.reference,
      oldSummary: existingBooking
        ? `${existingBooking.status} · Rooms: ${existingBooking.roomNumbers.join(', ')}`
        : undefined,
      newSummary: `${booking.status} · ${booking.guestName} · Rooms: ${booking.roomNumbers.join(', ') || 'Unassigned'} · Total ₹${booking.totalAmount}`,
      actorEmail,
      actorRole,
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('unavailable')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `pms_bookings/${booking.id}`);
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

  const sanitizedPayment = stripUndefinedDeep(payment);
  const nextPayments = stripUndefinedDeep([...(booking.payments || []), sanitizedPayment]);
  const calc = computeBookingFinancials({
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    roomCount: Math.max(1, booking.roomNumbers.length),
    nightlyRate: booking.nightlyRate,
    extraCharges: booking.extraCharges,
    extraChargesAmountOverride: booking.extraChargesAmount,
    discountAmount: booking.discountAmount,
    payments: nextPayments,
  });

  await runTransaction(db, async (tx) => {
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        payments: nextPayments,
        paidAmount: calc.paidAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: new Date().toISOString(),
      })
    );
  });

  await recordAuditLog({
    action: 'payment_recorded',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: `Paid ₹${booking.paidAmount} / Balance ₹${booking.balanceAmount}`,
    newSummary: `+₹${payment.amount} (${payment.method}) -> Paid ₹${calc.paidAmount} / Balance ₹${calc.balanceAmount}`,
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

  const nextCharges = stripUndefinedDeep([...(booking.extraCharges || []), charge]);
  const calc = computeBookingFinancials({
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    roomCount: Math.max(1, booking.roomNumbers.length),
    nightlyRate: booking.nightlyRate,
    extraCharges: nextCharges,
    discountAmount: booking.discountAmount,
    payments: booking.payments,
    paidAmountOverride: booking.paidAmount,
  });

  await runTransaction(db, async (tx) => {
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        extraCharges: nextCharges,
        extraChargesAmount: calc.extraChargesAmount,
        totalAmount: calc.totalAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: new Date().toISOString(),
      })
    );
  });

  await recordAuditLog({
    action: 'extra_charge_added',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    newSummary: `${charge.label} ₹${charge.amount} -> New Total ₹${calc.totalAmount}`,
    actorEmail,
    actorRole,
  });
}

export async function checkInBookingTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, allRooms, actorEmail, actorRole } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');
  if (booking.roomNumbers.length === 0) {
    throw new Error('Assign at least one room number before checking the guest in.');
  }

  const uid = auth.currentUser.uid;
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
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
    }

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

    for (const roomNo of booking.roomNumbers) {
      const base = allRooms.find((r) => r.roomNumber === roomNo);
      tx.set(
        doc(db, 'pms_rooms', `room-${roomNo}`),
        stripUndefinedDeep({
          roomNumber: roomNo,
          floor: base?.floor || Number(roomNo[0]) || 1,
          category: base?.category || 'Furnished AC Double Room',
          status: 'Occupied',
          housekeeping: base?.housekeeping || 'Clean',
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
    }
  });

  await recordAuditLog({
    action: 'guest_checked_in',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: booking.status,
    newSummary: `Checked In -> Rooms ${booking.roomNumbers.join(', ')} Occupied`,
    actorEmail,
    actorRole,
  });
}

export async function checkOutBookingTransaction(options: {
  booking: PmsBookingRecord;
  allRooms: PmsRoomRecord[];
  finalPayment?: PmsPaymentEntry | null;
  actorEmail: string;
  actorRole: StaffRole;
}): Promise<void> {
  const { booking, allRooms, finalPayment, actorEmail, actorRole } = options;
  if (!auth.currentUser) throw new Error('Cloud sign-in is required.');

  const uid = auth.currentUser.uid;
  const nowIso = new Date().toISOString();
  const nextPayments = stripUndefinedDeep(
    finalPayment
      ? [...(booking.payments || []), finalPayment]
      : booking.payments || []
  );

  const calc = computeBookingFinancials({
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    roomCount: Math.max(1, booking.roomNumbers.length),
    nightlyRate: booking.nightlyRate,
    extraCharges: booking.extraCharges,
    extraChargesAmountOverride: booking.extraChargesAmount,
    discountAmount: booking.discountAmount,
    payments: nextPayments,
    paidAmountOverride: booking.paidAmount,
  });

  await runTransaction(db, async (tx) => {
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        status: 'Checked Out',
        checkedOutAt: nowIso,
        checkedOutBy: actorEmail,
        payments: nextPayments,
        paidAmount: calc.paidAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        updatedAt: nowIso,
      })
    );

    for (const roomNo of booking.roomNumbers) {
      const base = allRooms.find((r) => r.roomNumber === roomNo);
      tx.set(
        doc(db, 'pms_rooms', `room-${roomNo}`),
        stripUndefinedDeep({
          roomNumber: roomNo,
          floor: base?.floor || Number(roomNo[0]) || 1,
          category: base?.category || 'Furnished AC Double Room',
          status: 'Housekeeping',
          housekeeping: 'Needs Cleaning',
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
    }
  });

  await recordAuditLog({
    action: 'guest_checked_out',
    entityType: 'booking',
    entityId: booking.id,
    reference: booking.reference,
    oldSummary: booking.status,
    newSummary: `Checked Out · Paid ₹${calc.paidAmount} · Balance ₹${calc.balanceAmount} -> Rooms Needs Cleaning`,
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

  await runTransaction(db, async (tx) => {
    // Phase 1: Read all involved room documents before any writes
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

    for (const roomNo of booking.roomNumbers) {
      const base = roomReads.get(roomNo);
      if (!base || base.currentBookingId === booking.id || !base.currentBookingId) {
        tx.set(
          doc(db, 'pms_rooms', `room-${roomNo}`),
          stripUndefinedDeep({
            roomNumber: roomNo,
            floor: base?.floor || Number(roomNo[0]) || 1,
            category: base?.category || 'Furnished AC Double Room',
            status: base?.housekeeping === 'Needs Cleaning' ? 'Housekeeping' : 'Available',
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
      }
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

  await runTransaction(db, async (tx) => {
    tx.update(
      doc(db, 'pms_bookings', booking.id),
      stripUndefinedDeep({
        holdUntilDate: nextHoldDate || '',
        holdUntilTime: nextHoldTime || '',
        updatedAt: nowIso,
      })
    );
    for (const roomNo of booking.roomNumbers) {
      const base = allRooms.find((r) => r.roomNumber === roomNo);
      if (base) {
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

export interface RoomRevenueSummary {
  roomNumber: string;
  floor: number;
  bookedValue: number;
  realizedRevenue: number;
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
  revenueByKind: Record<string, { count: number; bookedValue: number; collected: number }>;
  perRoom: RoomRevenueSummary[];
}

export function computeFinancialAnalytics(
  bookings: PmsBookingRecord[],
  rooms: PmsRoomRecord[],
  fromDate?: string,
  toDate?: string
): PmsFinancialAnalytics {
  const filtered = bookings.filter((b) => {
    if (fromDate && b.checkInDate < fromDate) return false;
    if (toDate && b.checkInDate > toDate) return false;
    return true;
  });

  let totalBookedValue = 0;
  let realizedRevenue = 0;
  let totalCollected = 0;
  let outstandingReceivables = 0;
  let cancelledCount = 0;
  let activeBookingsCount = 0;
  let completedStaysCount = 0;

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

    totalBookedValue += total;
    totalCollected += paid;
    outstandingReceivables += pending;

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

    const splitCount = Math.max(1, b.roomNumbers.length);
    for (const rNo of b.roomNumbers) {
      const entry = roomMap.get(rNo);
      if (!entry) continue;
      entry.bookedValue += total / splitCount;
      entry.collectedAmount += paid / splitCount;
      entry.pendingBalance += pending / splitCount;
      if (b.status === 'Checked Out') {
        entry.realizedRevenue += total / splitCount;
        entry.completedStays += 1;
      }
      if (isActiveOccupancyStatus(b.status)) {
        entry.activeBookingsCount += 1;
      }
    }
  }

  return {
    totalBookedValue,
    realizedRevenue,
    totalCollected,
    outstandingReceivables,
    cancelledCount,
    activeBookingsCount,
    completedStaysCount,
    revenueByKind,
    perRoom: Array.from(roomMap.values()).sort((a, b) =>
      a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true })
    ),
  };
}
