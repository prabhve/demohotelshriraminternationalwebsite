import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanonical40Rooms,
  buildRoomTimelineDays,
  detectInventoryDiscrepancies,
  executeBookingTransactionCore,
  findRoomConflicts,
  getBookingBlockedInterval,
  getRoomAvailability,
  getRoomOperationalSnapshot,
  type BookingTransactionAdapter,
  type TransactionSnapshotLike,
} from '../src/services/pmsService.ts';
import type { PmsBookingRecord, PmsRoomRecord } from '../src/types/admin.ts';

class MemoryPmsStore {
  bookings = new Map<string, Record<string, unknown>>();
  enquiries = new Map<string, Record<string, unknown>>();
  holds = new Map<string, Record<string, unknown>>();
  rooms = new Map<string, Record<string, unknown>>();
  roomAssignments = new Map<string, Record<string, unknown>>();
  folios = new Map<string, Record<string, unknown>>();
  payments = new Map<string, Record<string, unknown>>();
  housekeeping = new Map<string, Record<string, unknown>>();
  txReadAfterWriteViolations = 0;

  constructor(seedRooms: PmsRoomRecord[]) {
    for (const r of seedRooms) {
      this.rooms.set(r.roomNumber, { ...r, updatedBy: 'owner-uid' });
    }
  }

  async runTransaction<T>(fn: (adapter: BookingTransactionAdapter) => Promise<T>): Promise<T> {
    let hasStartedWrites = false;
    const stagedWrites: Array<() => void> = [];

    const assertReadsBeforeWrites = (label: string) => {
      if (hasStartedWrites) {
        this.txReadAfterWriteViolations += 1;
        throw new Error(
          `Firestore transactions require all reads to be executed before all writes. (${label})`
        );
      }
    };

    const queueWrite = (applyFn: () => void) => {
      hasStartedWrites = true;
      stagedWrites.push(applyFn);
    };

    const makeSnap = (
      map: Map<string, Record<string, unknown>>,
      key: string
    ): TransactionSnapshotLike => {
      const found = map.get(key);
      return {
        exists: () => found !== undefined,
        data: () => (found ? structuredClone(found) : undefined),
      };
    };

    const adapter: BookingTransactionAdapter = {
      getBooking: async (id) => {
        assertReadsBeforeWrites(`getBooking(${id})`);
        return makeSnap(this.bookings, id);
      },
      getEnquiry: async (id) => {
        assertReadsBeforeWrites(`getEnquiry(${id})`);
        return makeSnap(this.enquiries, id);
      },
      getHold: async (id) => {
        assertReadsBeforeWrites(`getHold(${id})`);
        return makeSnap(this.holds, id);
      },
      getRoom: async (roomNo) => {
        assertReadsBeforeWrites(`getRoom(${roomNo})`);
        return makeSnap(this.rooms, roomNo);
      },
      getLockOrAssignment: async (id) => {
        assertReadsBeforeWrites(`getLockOrAssignment(${id})`);
        return makeSnap(this.roomAssignments, id);
      },
      setBooking: (id, data) => queueWrite(() => this.bookings.set(id, structuredClone(data))),
      setFolio: (id, data) => queueWrite(() => this.folios.set(id, structuredClone(data))),
      setPayment: (id, data) => queueWrite(() => this.payments.set(id, structuredClone(data))),
      setHold: (id, data) => queueWrite(() => this.holds.set(id, structuredClone(data))),
      setRoomAssignment: (id, data) =>
        queueWrite(() => this.roomAssignments.set(id, structuredClone(data))),
      setRoom: (roomNo, data) => queueWrite(() => this.rooms.set(roomNo, structuredClone(data))),
      setHousekeeping: (id, data) =>
        queueWrite(() => this.housekeeping.set(id, structuredClone(data))),
      updateEnquiryConverted: (id, data) =>
        queueWrite(() => {
          const prev = this.enquiries.get(id);
          if (!prev) throw new Error(`NOT_FOUND: enquiries/${id}`);
          this.enquiries.set(id, { ...prev, ...structuredClone(data) });
        }),
    };

    const res = await fn(adapter);
    for (const applyFn of stagedWrites) applyFn();
    return res;
  }
}

function makeBooking(overrides: Partial<PmsBookingRecord>): PmsBookingRecord {
  const checkInDate = overrides.checkInDate || '2026-12-18';
  const checkOutDate = overrides.checkOutDate || '2026-12-23';
  const nights = overrides.nights ?? 5;
  const nightlyRate = overrides.nightlyRate ?? 2200;
  const roomsCount = Math.max(1, (overrides.roomNumbers || ['101']).length);
  const baseAmount = nights * nightlyRate * roomsCount;
  return {
    id: overrides.id || 'bkg-462760',
    reference: overrides.reference || 'PMS-462760',
    bookingKind: 'Room Stay',
    bookingSource: 'Walk-In',
    guestName: overrides.guestName || 'Guest User',
    guestPhone: overrides.guestPhone || '9876543210',
    guestEmail: overrides.guestEmail || 'guest@example.com',
    roomNumbers: overrides.roomNumbers || ['101'],
    checkInDate,
    checkOutDate,
    guestsCount: 2,
    adults: 2,
    children: 0,
    nights,
    nightlyRate,
    baseAmount,
    extraChargesAmount: 0,
    discountAmount: 0,
    totalAmount: baseAmount,
    advanceAmount: 0,
    paidAmount: 0,
    balanceAmount: baseAmount,
    paymentStatus: 'Unpaid',
    payments: [],
    extraCharges: [],
    status: overrides.status || 'Confirmed',
    notes: '',
    createdAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  };
}

// Scenario A: Screenshot case (Room 101, PMS-462760, 5 nights, early CO released + Clean HK)
test('Scenario A: Early check-out with release + Clean HK makes Room 101 sellable and keeps history intact', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const rooms = buildCanonical40Rooms(2200);
  const room101 = rooms.find((r) => r.roomNumber === '101')!;

  const pms462760 = makeBooking({
    id: 'bkg-462760',
    reference: 'PMS-462760',
    roomNumbers: ['101'],
    checkInDate: '2026-12-18',
    checkOutDate: '2026-12-23',
    nights: 5,
    totalAmount: 11000,
    paidAmount: 11000,
    balanceAmount: 0,
    paymentStatus: 'Paid',
    status: 'Checked Out',
    earlyCheckOut: true,
    earlyCheckOutPendingRelease: false,
    earlyCheckOutReleasedRemaining: true,
    actualCheckOutDate: '2026-12-19',
    checkedOutAt: '2026-12-19T04:30:00.000Z',
    inventoryReleasedAt: '2026-12-19T05:15:00.000Z',
    inventoryReleasedBy: 'owner@hotelshriram.com',
  });

  const avail = getRoomAvailability({
    room: room101,
    bookings: [pms462760],
    checkIn: '2026-12-19',
    checkOut: '2026-12-20',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(avail.availableForRequestedDates, true);
  assert.equal(avail.currentOccupancyStatus, 'Vacant');
  assert.equal(avail.operationalReadiness, 'Ready');
  assert.equal(avail.inventoryReleased, true);
  assert.equal(avail.earlyRetainedBlock, null);
  assert.equal(avail.pendingReleaseBlock, null);

  const snap = getRoomOperationalSnapshot({
    room: room101,
    bookings: [pms462760],
    todayIso,
    nowMs,
  });
  assert.equal(snap.displayStatus, 'Available');
  assert.equal(snap.earlyRetainedBookings.length, 0);
  assert.equal(snap.pendingReleaseBookings.length, 0);
  assert.equal(snap.releasedHistoryBookings.length, 1);

  const timeline = buildRoomTimelineDays({
    snapshot: snap,
    roomBookings: [pms462760],
    startDateIso: '2026-12-18',
    daysCount: 6,
    todayIso,
  });
  const byDate = new Map(timeline.map((d) => [d.dateIso, d.state]));
  assert.equal(byDate.get('2026-12-18'), 'past_stay');
  assert.equal(byDate.get('2026-12-19'), 'released_early_co');
  assert.equal(byDate.get('2026-12-20'), 'released_early_co');
  assert.equal(byDate.get('2026-12-22'), 'released_early_co');
  assert.equal(byDate.get('2026-12-23'), 'free');

  // Original dates & financials remain intact (no auto-refund / truncation)
  assert.equal(pms462760.checkOutDate, '2026-12-23');
  assert.equal(pms462760.nights, 5);
  assert.equal(pms462760.totalAmount, 11000);
  assert.equal(pms462760.paidAmount, 11000);
});

// Scenario B: Future reservation protection
test('Scenario B: Vacant room with future reservation allows adjacent stay and blocks overlap', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const rooms = buildCanonical40Rooms(2200);
  const room101 = rooms.find((r) => r.roomNumber === '101')!;

  const future = makeBooking({
    id: 'bkg-fut-101',
    reference: 'PMS-FUT101',
    roomNumbers: ['101'],
    checkInDate: '2026-12-22',
    checkOutDate: '2026-12-25',
    nights: 3,
    status: 'Confirmed',
  });

  const nonOverlap = getRoomAvailability({
    room: room101,
    bookings: [future],
    checkIn: '2026-12-19',
    checkOut: '2026-12-22',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(nonOverlap.availableForRequestedDates, true);
  assert.equal(nonOverlap.currentOccupancyStatus, 'Vacant');
  assert.equal(nonOverlap.nextReservation?.reference, 'PMS-FUT101');

  const overlap = getRoomAvailability({
    room: room101,
    bookings: [future],
    checkIn: '2026-12-20',
    checkOut: '2026-12-23',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(overlap.availableForRequestedDates, false);
  assert.equal(overlap.conflictingReservation?.reference, 'PMS-FUT101');
  assert.match(overlap.availabilityReason, /PMS-FUT101/);
});

// Scenario C: Early check-out with Retain Remaining Nights
test('Scenario C: Early check-out retaining remaining nights surfaces across Board, Availability, and Timeline', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const rooms = buildCanonical40Rooms(2200);
  const room101 = rooms.find((r) => r.roomNumber === '101')!;

  const retained = makeBooking({
    id: 'bkg-462760',
    reference: 'PMS-462760',
    roomNumbers: ['101'],
    checkInDate: '2026-12-18',
    checkOutDate: '2026-12-23',
    nights: 5,
    status: 'Checked Out',
    earlyCheckOut: true,
    earlyCheckOutPendingRelease: false,
    earlyCheckOutReleasedRemaining: false,
    actualCheckOutDate: '2026-12-19',
    inventoryRetainedReason: 'Corporate billing retainer approved by GM',
    earlyCheckOutDecisionBy: 'manager@hotelshriram.com',
  });

  const snap = getRoomOperationalSnapshot({
    room: room101,
    bookings: [retained],
    todayIso,
    nowMs,
  });
  assert.equal(snap.displayStatus, 'Reserved');
  assert.equal(snap.earlyRetainedBookings.length, 1);
  assert.equal(snap.earlyRetainedBookings[0].reference, 'PMS-462760');

  const avail = getRoomAvailability({
    room: room101,
    bookings: [retained],
    checkIn: '2026-12-19',
    checkOut: '2026-12-20',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(avail.availableForRequestedDates, false);
  assert.equal(avail.earlyRetainedBlock?.reference, 'PMS-462760');
  assert.match(avail.availabilityReason, /Retained after early check-out/i);
  assert.match(avail.availabilityReason, /Corporate billing retainer/);

  const timeline = buildRoomTimelineDays({
    snapshot: snap,
    roomBookings: [retained],
    startDateIso: '2026-12-18',
    daysCount: 6,
    todayIso,
  });
  const byDate = new Map(timeline.map((d) => [d.dateIso, d.state]));
  assert.equal(byDate.get('2026-12-18'), 'past_stay');
  assert.equal(byDate.get('2026-12-19'), 'early_retained');
  assert.equal(byDate.get('2026-12-22'), 'early_retained');
  assert.equal(byDate.get('2026-12-23'), 'free');
});

// Scenario D & E: Pending release while HK incomplete, then cleared when HK completes
test('Scenarios D & E: Pending housekeeping release blocks until HK Clean, then clears and updates timeline', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const rooms = buildCanonical40Rooms(2200);
  const dirtyRoom: PmsRoomRecord = {
    ...rooms.find((r) => r.roomNumber === '101')!,
    housekeeping: 'Needs Cleaning',
  };

  // D: Release requested, HK incomplete
  const pendingBooking = makeBooking({
    id: 'bkg-462760',
    reference: 'PMS-462760',
    roomNumbers: ['101'],
    checkInDate: '2026-12-18',
    checkOutDate: '2026-12-23',
    nights: 5,
    status: 'Checked Out',
    earlyCheckOut: true,
    earlyCheckOutPendingRelease: true,
    earlyCheckOutReleasedRemaining: false,
    actualCheckOutDate: '2026-12-19',
  });

  const availD = getRoomAvailability({
    room: dirtyRoom,
    bookings: [pendingBooking],
    checkIn: '2026-12-19',
    checkOut: '2026-12-20',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(availD.availableForRequestedDates, false);
  assert.equal(availD.sameDayReady, false);
  assert.equal(availD.operationalReadiness, 'Needs Cleaning');
  assert.equal(availD.pendingReleaseBlock?.reference, 'PMS-462760');
  assert.match(availD.availabilityReason, /Pending housekeeping release/i);

  const snapD = getRoomOperationalSnapshot({
    room: dirtyRoom,
    bookings: [pendingBooking],
    todayIso,
    nowMs,
  });
  assert.equal(snapD.pendingReleaseBookings.length, 1);
  const timelineD = buildRoomTimelineDays({
    snapshot: snapD,
    roomBookings: [pendingBooking],
    startDateIso: '2026-12-19',
    daysCount: 4,
    todayIso,
  });
  assert.equal(timelineD[0].state, 'pending_release');
  assert.equal(timelineD[1].state, 'pending_release');

  // E: After Housekeeping Clean + release executed
  const cleanRoom: PmsRoomRecord = { ...dirtyRoom, housekeeping: 'Clean' };
  const releasedBooking: PmsBookingRecord = {
    ...pendingBooking,
    earlyCheckOutPendingRelease: false,
    earlyCheckOutReleasedRemaining: true,
    inventoryReleasedAt: '2026-12-19T08:00:00.000Z',
  };

  const availE = getRoomAvailability({
    room: cleanRoom,
    bookings: [releasedBooking],
    checkIn: '2026-12-19',
    checkOut: '2026-12-20',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(availE.availableForRequestedDates, true);
  assert.equal(availE.sameDayReady, true);
  assert.equal(availE.pendingReleaseBlock, null);
  assert.equal(availE.earlyRetainedBlock, null);
  assert.equal(availE.inventoryReleased, true);

  const snapE = getRoomOperationalSnapshot({
    room: cleanRoom,
    bookings: [releasedBooking],
    todayIso,
    nowMs,
  });
  assert.equal(snapE.pendingReleaseBookings.length, 0);
  const timelineE = buildRoomTimelineDays({
    snapshot: snapE,
    roomBookings: [releasedBooking],
    startDateIso: '2026-12-19',
    daysCount: 4,
    todayIso,
  });
  assert.equal(timelineE[0].state, 'released_early_co');
});

// Scenario F & K: Concurrent double-booking prevention + Reads-before-Writes ordering
test('Scenarios F & K: Concurrent room bookings allow only one winner and enforce reads-before-writes', async () => {
  const fixedNowIso = '2026-12-19T06:00:00.000Z';
  const rooms = buildCanonical40Rooms(2200);
  const store = new MemoryPmsStore(rooms);

  const b1 = makeBooking({
    id: 'bkg-race-1',
    reference: 'PMS-RACE1',
    roomNumbers: ['105'],
    checkInDate: '2026-12-20',
    checkOutDate: '2026-12-22',
    nights: 2,
    status: 'Confirmed',
  });
  const b2 = makeBooking({
    id: 'bkg-race-2',
    reference: 'PMS-RACE2',
    roomNumbers: ['105'],
    checkInDate: '2026-12-21',
    checkOutDate: '2026-12-23',
    nights: 2,
    status: 'Confirmed',
  });

  await executeBookingTransactionCore({
    booking: b1,
    allRooms: rooms,
    allBookings: [],
    actorEmail: 'rec1@hotelshriram.com',
    uid: 'rec1-uid',
    nowIso: fixedNowIso,
    serverTimeValue: fixedNowIso,
    runTx: (fn) => store.runTransaction(fn),
  });

  await assert.rejects(
    executeBookingTransactionCore({
      booking: b2,
      allRooms: rooms,
      allBookings: [], // Intentionally stale client cache — transaction lock must still catch conflict!
      actorEmail: 'rec2@hotelshriram.com',
      uid: 'rec2-uid',
      nowIso: fixedNowIso,
      serverTimeValue: fixedNowIso,
      runTx: (fn) => store.runTransaction(fn),
    }),
    /PMS-RACE1|already booked|conflicts/i
  );

  assert.equal(store.bookings.has('bkg-race-1'), true);
  assert.equal(store.bookings.has('bkg-race-2'), false);
  assert.equal(store.folios.has('folio-bkg-race-2'), false);
  assert.equal(store.txReadAfterWriteViolations, 0);
});

// Scenario G: Stay extension conflicts against future reservations & retained early-CO blocks
test('Scenario G: Stay extension detects conflicts against both future bookings and retained blocks', () => {
  const rooms = buildCanonical40Rooms(2200);
  const current = makeBooking({
    id: 'bkg-stay',
    reference: 'PMS-STAY',
    roomNumbers: ['102'],
    checkInDate: '2026-12-19',
    checkOutDate: '2026-12-21',
    nights: 2,
    status: 'Checked In',
  });
  const retainedBlock = makeBooking({
    id: 'bkg-ret',
    reference: 'PMS-RET',
    roomNumbers: ['102'],
    checkInDate: '2026-12-22',
    checkOutDate: '2026-12-24',
    nights: 2,
    status: 'Checked Out',
    earlyCheckOut: true,
    earlyCheckOutReleasedRemaining: false,
  });

  // Adjacent extension (21 -> 22) allowed
  const ok = findRoomConflicts({
    rooms,
    bookings: [current, retainedBlock],
    requestedRooms: ['102'],
    checkInDate: '2026-12-21',
    checkOutDate: '2026-12-22',
    excludeBookingId: current.id,
    todayIso: '2026-12-19',
  });
  assert.equal(ok.length, 0);

  // Overlapping extension (21 -> 23) blocked
  const conflict = findRoomConflicts({
    rooms,
    bookings: [current, retainedBlock],
    requestedRooms: ['102'],
    checkInDate: '2026-12-21',
    checkOutDate: '2026-12-23',
    excludeBookingId: current.id,
    todayIso: '2026-12-19',
  });
  assert.equal(conflict.length, 1);
  assert.match(conflict[0], /PMS-RET/);
});

// Scenario H: Room Move / Reassignment destination validation
test('Scenario H: Room Move availability blocks occupied or maintenance rooms and allows open room', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const rooms = buildCanonical40Rooms(2200);
  const maintRoom: PmsRoomRecord = {
    ...rooms.find((r) => r.roomNumber === '103')!,
    status: 'Maintenance',
    notes: 'AC compressor replacement',
  };
  const occupiedRoom = rooms.find((r) => r.roomNumber === '104')!;
  const openRoom = rooms.find((r) => r.roomNumber === '106')!;

  const occupant = makeBooking({
    id: 'bkg-occ',
    reference: 'PMS-OCC',
    roomNumbers: ['104'],
    checkInDate: '2026-12-18',
    checkOutDate: '2026-12-21',
    nights: 3,
    status: 'Checked In',
  });

  const moveToMaint = getRoomAvailability({
    room: maintRoom,
    bookings: [occupant],
    checkIn: '2026-12-19',
    checkOut: '2026-12-21',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(moveToMaint.availableForRequestedDates, false);
  assert.match(moveToMaint.availabilityReason, /Maintenance/);

  const moveToOccupied = getRoomAvailability({
    room: occupiedRoom,
    bookings: [occupant],
    checkIn: '2026-12-19',
    checkOut: '2026-12-21',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(moveToOccupied.availableForRequestedDates, false);
  assert.match(moveToOccupied.availabilityReason, /PMS-OCC/);

  const moveToOpen = getRoomAvailability({
    room: openRoom,
    bookings: [occupant],
    checkIn: '2026-12-19',
    checkOut: '2026-12-21',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(moveToOpen.availableForRequestedDates, true);
});

// Scenario I: Inventory Reconciliation Dry-Run detects discrepancies without mutating inputs
test('Scenario I: Dry-run reconciliation catches stale refs, status mismatch, pending release on Clean room, legacy early-CO, overdue conflict, and expired hold', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T08:00:00.000Z'); // 13:30 IST
  const rooms = buildCanonical40Rooms(2200).map((r) => {
    if (r.roomNumber === '101') {
      return { ...r, status: 'Occupied' as const, currentBookingId: 'bkg-stale' };
    }
    if (r.roomNumber === '102') {
      return { ...r, status: 'Reserved' as const, housekeeping: 'Clean' as const };
    }
    if (r.roomNumber === '103') {
      return { ...r, status: 'Available' as const, housekeeping: 'Clean' as const };
    }
    return r;
  });

  const bookings: PmsBookingRecord[] = [
    makeBooking({
      id: 'bkg-stale',
      reference: 'PMS-STALE',
      roomNumbers: ['101'],
      checkInDate: '2026-12-16',
      checkOutDate: '2026-12-18',
      nights: 2,
      status: 'Checked Out',
    }),
    makeBooking({
      id: 'bkg-pending-clean',
      reference: 'PMS-PEND',
      roomNumbers: ['103'],
      checkInDate: '2026-12-18',
      checkOutDate: '2026-12-22',
      nights: 4,
      status: 'Checked Out',
      earlyCheckOut: true,
      earlyCheckOutPendingRelease: true,
      earlyCheckOutReleasedRemaining: false,
    }),
    makeBooking({
      id: 'bkg-legacy-ret',
      reference: 'PMS-LEG',
      roomNumbers: ['104'],
      checkInDate: '2026-12-18',
      checkOutDate: '2026-12-22',
      nights: 4,
      status: 'Checked Out',
      earlyCheckOut: true,
      earlyCheckOutReleasedRemaining: false,
    }),
    makeBooking({
      id: 'bkg-overdue',
      reference: 'PMS-OVD',
      roomNumbers: ['105'],
      checkInDate: '2026-12-17',
      checkOutDate: '2026-12-19',
      nights: 2,
      status: 'Checked In',
    }),
    makeBooking({
      id: 'bkg-arrive',
      reference: 'PMS-ARR',
      roomNumbers: ['105'],
      checkInDate: '2026-12-19',
      checkOutDate: '2026-12-21',
      nights: 2,
      status: 'Confirmed',
    }),
    makeBooking({
      id: 'bkg-exp-hold',
      reference: 'PMS-HOLD',
      roomNumbers: ['106'],
      checkInDate: '2026-12-19',
      checkOutDate: '2026-12-21',
      nights: 2,
      status: 'Reserved',
      holdUntilDate: '2026-12-18',
      holdUntilTime: '18:00',
    }),
  ];

  const snapshotRooms = structuredClone(rooms);
  const snapshotBookings = structuredClone(bookings);

  const items = detectInventoryDiscrepancies({ rooms, bookings, todayIso, nowMs });
  const kinds = new Set(items.map((i) => i.kind));

  assert.equal(kinds.has('stale_room_occupied_ref'), true);
  assert.equal(kinds.has('room_status_mismatch'), true);
  assert.equal(kinds.has('pending_release_on_clean_room'), true);
  assert.equal(kinds.has('legacy_early_checkout_block'), true);
  assert.equal(kinds.has('overdue_checkout_conflict'), true);
  assert.equal(kinds.has('expired_hold_still_active'), true);

  const overdueItem = items.find((i) => i.kind === 'overdue_checkout_conflict')!;
  assert.equal(overdueItem.safeAutoFix, false);
  assert.equal(overdueItem.actionType, 'manual_review');

  const legacyItem = items.find((i) => i.kind === 'legacy_early_checkout_block')!;
  assert.equal(legacyItem.safeAutoFix, false);

  // Confirm pure dry-run never mutates inputs
  assert.deepEqual(rooms, snapshotRooms);
  assert.deepEqual(bookings, snapshotBookings);
  assert.equal(getBookingBlockedInterval(bookings[2], todayIso, nowMs)?.checkOutDate, '2026-12-22');
});
