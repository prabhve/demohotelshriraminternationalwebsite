import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addKolkataDaysIso,
  buildCanonical40Rooms,
  buildRoomTimelineDays,
  computeFinancialAnalytics,
  executeBookingTransactionCore,
  findRoomConflicts,
  getBookingBlockedInterval,
  getKolkataTodayIso,
  getRoomOperationalSnapshot,
  type BookingTransactionAdapter,
  type TransactionSnapshotLike,
} from '../src/services/pmsService.ts';
import {
  findAutoCloseEligibleEnquiries,
  getKolkataTodayDateIso,
  isEnquiryClosed,
  isEnquiryConverted,
  normalizeEnquiryRecord,
  shouldAutoCloseEnquiry,
} from '../src/services/enquiryLifecycle.ts';
import {
  evaluateStaleEnquiryCandidates,
  handleCloseStaleEnquiriesCron,
  verifyCronBearerSecret,
} from '../server/cronEnquiryHandler.ts';
import type { EnquiryRecord, PmsBookingRecord, PmsRoomRecord } from '../src/types/admin.ts';

class MemoryPmsStore {
  bookings = new Map<string, Record<string, unknown>>();
  enquiries = new Map<string, Record<string, unknown>>();
  holds = new Map<string, Record<string, unknown>>();
  rooms = new Map<string, Record<string, unknown>>();
  roomAssignments = new Map<string, Record<string, unknown>>();
  folios = new Map<string, Record<string, unknown>>();
  payments = new Map<string, Record<string, unknown>>();
  housekeeping = new Map<string, Record<string, unknown>>();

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
  const checkOutDate = overrides.checkOutDate || '2026-12-20';
  const nights = overrides.nights ?? 2;
  const nightlyRate = overrides.nightlyRate ?? 2200;
  const roomsCount = Math.max(1, (overrides.roomNumbers || ['101']).length);
  const baseAmount = nights * nightlyRate * roomsCount;
  return {
    id: overrides.id || 'bkg-test-1',
    reference: overrides.reference || 'PMS-1001',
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

// A: Future reservation on currently occupied room does NOT overwrite current occupant or inflate occupancy
test('Test A: Future reservation on an occupied room preserves active Checked In guest and accurate occupancy', async () => {
  const fixedNowIso = '2026-12-18T05:00:00.000Z'; // 10:30 AM IST on 2026-12-18
  const fixedNowMs = Date.parse(fixedNowIso);
  const todayIso = getKolkataTodayIso(fixedNowMs);
  assert.equal(todayIso, '2026-12-18');

  const rooms = buildCanonical40Rooms(2200);
  const store = new MemoryPmsStore(rooms);

  const currentStay = makeBooking({
    id: 'bkg-current-101',
    reference: 'PMS-CUR101',
    guestName: 'Ramesh Verma',
    roomNumbers: ['101'],
    checkInDate: addKolkataDaysIso(-1, todayIso),
    checkOutDate: addKolkataDaysIso(2, todayIso),
    nights: 3,
    status: 'Checked In',
  });

  await executeBookingTransactionCore({
    booking: currentStay,
    allRooms: rooms,
    allBookings: [],
    actorEmail: 'reception@hotelshriram.com',
    uid: 'rec-uid',
    nowIso: fixedNowIso,
    serverTimeValue: fixedNowIso,
    runTx: (fn) => store.runTransaction(fn),
  });

  const futureBooking = makeBooking({
    id: 'bkg-future-101',
    reference: 'PMS-FUT101',
    guestName: 'Future Guest Priya',
    roomNumbers: ['101'],
    checkInDate: addKolkataDaysIso(5, todayIso),
    checkOutDate: addKolkataDaysIso(7, todayIso),
    nights: 2,
    status: 'Confirmed',
  });

  await executeBookingTransactionCore({
    booking: futureBooking,
    allRooms: Array.from(store.rooms.values()) as unknown as PmsRoomRecord[],
    allBookings: [currentStay],
    actorEmail: 'reception@hotelshriram.com',
    uid: 'rec-uid',
    nowIso: fixedNowIso,
    serverTimeValue: fixedNowIso,
    runTx: (fn) => store.runTransaction(fn),
  });

  // Room 101 operational doc must still belong to current Checked In guest Ramesh Verma
  const liveRoom101 = store.rooms.get('101') as unknown as PmsRoomRecord;
  assert.equal(liveRoom101.status, 'Occupied');
  assert.equal(liveRoom101.currentBookingId, 'bkg-current-101');
  assert.equal(liveRoom101.currentGuestName, 'Ramesh Verma');

  const allBookings = [currentStay, futureBooking];
  const snap = getRoomOperationalSnapshot({
    room: liveRoom101,
    bookings: allBookings,
    todayIso,
    nowMs: fixedNowMs,
  });
  assert.equal(snap.displayStatus, 'Occupied');
  assert.equal(snap.currentStay?.guestName, 'Ramesh Verma');
  assert.equal(snap.upcomingReservations.length, 1);
  assert.equal(snap.upcomingReservations[0].guestName, 'Future Guest Priya');

  // Occupancy rate must be 1/40 (2.5% -> rounded 3%), NOT 2/40!
  const analytics = computeFinancialAnalytics(
    allBookings,
    Array.from(store.rooms.values()) as unknown as PmsRoomRecord[],
    undefined,
    undefined,
    fixedNowMs
  );
  assert.equal(analytics.occupiedRoomsCount, 1);
  assert.equal(analytics.upcomingReservationsCount, 1);
});

// B: Future reservation on vacant room preserves Available today & allows back-to-back [in, out)
test('Test B: Future reservation keeps vacant room Available today and permits same-day turnarounds', () => {
  const fixedNowMs = Date.parse('2026-12-18T06:00:00.000Z');
  const todayIso = getKolkataTodayIso(fixedNowMs);
  const rooms = buildCanonical40Rooms(2200);
  const room202 = rooms.find((r) => r.roomNumber === '202')!;

  const future202 = makeBooking({
    id: 'bkg-fut-202',
    reference: 'PMS-FUT202',
    guestName: 'Suresh Tiwari',
    roomNumbers: ['202'],
    checkInDate: addKolkataDaysIso(3, todayIso),
    checkOutDate: addKolkataDaysIso(6, todayIso),
    nights: 3,
    status: 'Reserved',
  });

  const snap = getRoomOperationalSnapshot({
    room: room202,
    bookings: [future202],
    todayIso,
    nowMs: fixedNowMs,
  });
  assert.equal(snap.displayStatus, 'Available');
  assert.equal(snap.currentStay, null);
  assert.equal(snap.upcomingReservations.length, 1);

  // Back-to-back checkout on day +3 -> no conflict
  const backToBackConflicts = findRoomConflicts({
    rooms,
    bookings: [future202],
    requestedRooms: ['202'],
    checkInDate: todayIso,
    checkOutDate: addKolkataDaysIso(3, todayIso),
    todayIso,
    nowMs: fixedNowMs,
  });
  assert.equal(backToBackConflicts.length, 0);

  // Check-in on day +6 (same day Suresh checks out) -> no conflict
  const afterCheckoutConflicts = findRoomConflicts({
    rooms,
    bookings: [future202],
    requestedRooms: ['202'],
    checkInDate: addKolkataDaysIso(6, todayIso),
    checkOutDate: addKolkataDaysIso(8, todayIso),
    todayIso,
    nowMs: fixedNowMs,
  });
  assert.equal(afterCheckoutConflicts.length, 0);
});

// C: Overlapping future double-booking rejected inside atomic transaction with zero partial writes
test('Test C: Overlapping future reservation rejects atomically with no partial writes', async () => {
  const fixedNowIso = '2026-12-18T06:00:00.000Z';
  const rooms = buildCanonical40Rooms(2200);
  const store = new MemoryPmsStore(rooms);

  const firstFuture = makeBooking({
    id: 'bkg-fut-a',
    reference: 'PMS-FUTA',
    roomNumbers: ['205'],
    checkInDate: '2026-12-22',
    checkOutDate: '2026-12-25',
    nights: 3,
    status: 'Confirmed',
  });

  await executeBookingTransactionCore({
    booking: firstFuture,
    allRooms: rooms,
    allBookings: [],
    actorEmail: 'owner@hotelshriram.com',
    uid: 'owner-uid',
    nowIso: fixedNowIso,
    serverTimeValue: fixedNowIso,
    runTx: (fn) => store.runTransaction(fn),
  });

  const overlappingFuture = makeBooking({
    id: 'bkg-fut-b',
    reference: 'PMS-FUTB',
    roomNumbers: ['205'],
    checkInDate: '2026-12-24',
    checkOutDate: '2026-12-27',
    nights: 3,
    status: 'Confirmed',
  });

  await assert.rejects(
    executeBookingTransactionCore({
      booking: overlappingFuture,
      allRooms: rooms,
      allBookings: [firstFuture],
      actorEmail: 'owner@hotelshriram.com',
      uid: 'owner-uid',
      nowIso: fixedNowIso,
      serverTimeValue: fixedNowIso,
      runTx: (fn) => store.runTransaction(fn),
    }),
    /conflicts with PMS-FUTA|already booked/i
  );

  assert.equal(store.bookings.has('bkg-fut-b'), false);
  assert.equal(store.folios.has('folio-bkg-fut-b'), false);
});

// D: Overdue checkout + today's arrival triggers overdueConflictWithUpcoming & timeline conflict cell
test('Test D: Overdue Checked In stay with arriving reservation today triggers conflict alert', () => {
  const todayIso = '2026-12-18';
  const nowMs = Date.parse('2026-12-18T08:00:00.000Z'); // 13:30 IST (past 11:30 AM checkout)
  const rooms = buildCanonical40Rooms(2200);
  const room104 = rooms.find((r) => r.roomNumber === '104')!;

  const overdueStay = makeBooking({
    id: 'bkg-overdue-104',
    reference: 'PMS-OVER104',
    guestName: 'Overdue Guest',
    roomNumbers: ['104'],
    checkInDate: '2026-12-16',
    checkOutDate: '2026-12-18',
    nights: 2,
    status: 'Checked In',
  });
  const arrivingToday = makeBooking({
    id: 'bkg-arrive-104',
    reference: 'PMS-ARR104',
    guestName: 'Arriving Guest',
    roomNumbers: ['104'],
    checkInDate: '2026-12-18',
    checkOutDate: '2026-12-20',
    nights: 2,
    status: 'Confirmed',
  });

  const snap = getRoomOperationalSnapshot({
    room: room104,
    bookings: [overdueStay, arrivingToday],
    todayIso,
    nowMinutesOfDay: 13 * 60 + 30,
    checkOutTime: '11:30 AM',
    nowMs,
  });

  assert.equal(snap.isOverdueCheckout, true);
  assert.equal(snap.overdueConflictWithUpcoming, true);
  assert.equal(snap.overdueConflictBooking?.reference, 'PMS-ARR104');

  const days = buildRoomTimelineDays({
    snapshot: snap,
    roomBookings: [overdueStay, arrivingToday],
    startDateIso: todayIso,
    daysCount: 5,
    todayIso,
  });
  assert.equal(days[0].state, 'overdue_conflict');
  assert.equal(days[0].booking?.id, 'bkg-overdue-104');
  assert.equal(days[0].secondaryBooking?.id, 'bkg-arrive-104');
});

// E: Stay extension conflict checks prevent extending into an upcoming reservation
test('Test E: Half-open extension conflict detection blocks extending over upcoming reservation', () => {
  const rooms = buildCanonical40Rooms(2200);
  const currentStay = makeBooking({
    id: 'bkg-stay-108',
    reference: 'PMS-108',
    roomNumbers: ['108'],
    checkInDate: '2026-12-18',
    checkOutDate: '2026-12-20',
    nights: 2,
    status: 'Checked In',
  });
  const nextBooking = makeBooking({
    id: 'bkg-next-108',
    reference: 'PMS-108-NEXT',
    roomNumbers: ['108'],
    checkInDate: '2026-12-21',
    checkOutDate: '2026-12-23',
    nights: 2,
    status: 'Confirmed',
  });

  // Extending 1 night from Dec 20 to Dec 21 -> FREE (adjacent, non-overlapping)
  const validExt = findRoomConflicts({
    rooms,
    bookings: [currentStay, nextBooking],
    requestedRooms: ['108'],
    checkInDate: currentStay.checkOutDate,
    checkOutDate: '2026-12-21',
    excludeBookingId: currentStay.id,
    todayIso: '2026-12-18',
  });
  assert.equal(validExt.length, 0);

  // Extending to Dec 22 -> CONFLICTS with PMS-108-NEXT
  const conflictingExt = findRoomConflicts({
    rooms,
    bookings: [currentStay, nextBooking],
    requestedRooms: ['108'],
    checkInDate: currentStay.checkOutDate,
    checkOutDate: '2026-12-22',
    excludeBookingId: currentStay.id,
    todayIso: '2026-12-18',
  });
  assert.equal(conflictingExt.length, 1);
  assert.match(conflictingExt[0], /PMS-108-NEXT/);
});

// F: Early checkout retained vs released remaining nights affects inventory availability
test('Test F: Early check-out retains remaining dates by default unless explicitly released', () => {
  const todayIso = '2026-12-18';
  const rooms = buildCanonical40Rooms(2200);

  const retainedEarlyCheckout = makeBooking({
    id: 'bkg-early-retained',
    reference: 'PMS-EARLY-RET',
    roomNumbers: ['201'],
    checkInDate: '2026-12-17',
    checkOutDate: '2026-12-21',
    nights: 4,
    status: 'Checked Out',
    earlyCheckOut: true,
    earlyCheckOutReleasedRemaining: false,
  });

  const intervalRetained = getBookingBlockedInterval(retainedEarlyCheckout, todayIso);
  assert.deepEqual(intervalRetained, { checkInDate: '2026-12-18', checkOutDate: '2026-12-21' });

  const conflictsWhenRetained = findRoomConflicts({
    rooms,
    bookings: [retainedEarlyCheckout],
    requestedRooms: ['201'],
    checkInDate: '2026-12-19',
    checkOutDate: '2026-12-20',
    todayIso,
  });
  assert.equal(conflictsWhenRetained.length, 1);

  const releasedEarlyCheckout: PmsBookingRecord = {
    ...retainedEarlyCheckout,
    earlyCheckOutReleasedRemaining: true,
  };
  assert.equal(getBookingBlockedInterval(releasedEarlyCheckout, todayIso), null);

  const conflictsAfterRelease = findRoomConflicts({
    rooms,
    bookings: [releasedEarlyCheckout],
    requestedRooms: ['201'],
    checkInDate: '2026-12-19',
    checkOutDate: '2026-12-20',
    todayIso,
  });
  assert.equal(conflictsAfterRelease.length, 0);
});

// G: Interactive 21-day room timeline builder accurately marks occupied, free, reserved, early_retained, past_stay
test('Test G: 21-day timeline renders occupied, early_retained, free, and reserved states accurately', () => {
  const todayIso = '2026-12-18';
  const rooms = buildCanonical40Rooms(2200);
  const room110 = rooms.find((r) => r.roomNumber === '110')!;

  const bookings: PmsBookingRecord[] = [
    makeBooking({
      id: 'b-cur',
      reference: 'PMS-CUR',
      roomNumbers: ['110'],
      checkInDate: '2026-12-17',
      checkOutDate: '2026-12-20',
      nights: 3,
      status: 'Checked In',
    }),
    makeBooking({
      id: 'b-early',
      reference: 'PMS-EARLY',
      roomNumbers: ['110'],
      checkInDate: '2026-12-21',
      checkOutDate: '2026-12-23',
      nights: 2,
      status: 'Checked Out',
      earlyCheckOut: true,
      earlyCheckOutReleasedRemaining: false,
    }),
    makeBooking({
      id: 'b-fut',
      reference: 'PMS-FUT',
      roomNumbers: ['110'],
      checkInDate: '2026-12-25',
      checkOutDate: '2026-12-27',
      nights: 2,
      status: 'Confirmed',
    }),
  ];

  const snap = getRoomOperationalSnapshot({
    room: room110,
    bookings,
    todayIso,
    nowMs: Date.parse('2026-12-18T06:00:00.000Z'),
  });

  const cells = buildRoomTimelineDays({
    snapshot: snap,
    roomBookings: bookings,
    startDateIso: addKolkataDaysIso(-3, todayIso),
    daysCount: 21,
    todayIso,
  });

  assert.equal(cells.length, 21);
  const byDate = new Map(cells.map((c) => [c.dateIso, c.state]));
  assert.equal(byDate.get('2026-12-17'), 'past_stay');
  assert.equal(byDate.get('2026-12-18'), 'occupied');
  assert.equal(byDate.get('2026-12-19'), 'occupied');
  assert.equal(byDate.get('2026-12-20'), 'free');
  assert.equal(byDate.get('2026-12-21'), 'early_retained');
  assert.equal(byDate.get('2026-12-23'), 'free');
  assert.equal(byDate.get('2026-12-25'), 'reserved');
});

// H: Sellable occupancy excludes Maintenance rooms while overall occupancy uses 40-room denominator
test('Test H: Occupancy metrics compute checked-in rate against 40 total rooms and sellable rooms', () => {
  const fixedNowMs = Date.parse('2026-12-18T06:00:00.000Z');
  const todayIso = getKolkataTodayIso(fixedNowMs);
  const rooms = buildCanonical40Rooms(2200);
  // Put 5 rooms into Maintenance -> 35 sellable rooms
  for (let i = 0; i < 5; i += 1) {
    rooms[i].status = 'Maintenance';
  }
  const checkedInBookings = [
    makeBooking({
      id: 'b-1',
      reference: 'PMS-1',
      roomNumbers: ['201', '202', '203', '204', '205', '206', '207'],
      checkInDate: todayIso,
      checkOutDate: addKolkataDaysIso(2, todayIso),
      nights: 2,
      status: 'Checked In',
    }),
  ];

  const analytics = computeFinancialAnalytics(
    checkedInBookings,
    rooms,
    undefined,
    undefined,
    fixedNowMs
  );

  assert.equal(analytics.occupiedRoomsCount, 7);
  assert.equal(analytics.maintenanceRoomsCount, 5);
  assert.equal(analytics.sellableRoomsCount, 35);
  assert.equal(analytics.occupancyRatePct, Math.round((7 / 40) * 100)); // 18%
  assert.equal(analytics.sellableOccupancyRatePct, 20); // 7 / 35 = 20%
});

// I: Enquiry conversion atomically closes enquiry & marks Converted to PMS Booking, retry is idempotent
test('Test I: Enquiry to PMS booking conversion closes enquiry atomically and retry is idempotent', async () => {
  const fixedNowIso = '2026-12-18T06:00:00.000Z';
  const rooms = buildCanonical40Rooms(2200);
  const store = new MemoryPmsStore(rooms);

  store.enquiries.set('SRI-20261218-AA11', {
    reference: 'SRI-20261218-AA11',
    handoffNonce: 'nonce-1234567890abcdef',
    enquiryType: 'Room Reservation',
    fullName: 'Vikram Singh',
    mobileNumber: '9876501234',
    status: 'enquiry_received',
    workflowStatus: 'new',
    conversionStatus: 'unconverted',
    isClosed: false,
    keepOpen: false,
    whatsappHandoffStatus: 'not_initiated',
    createdAt: fixedNowIso,
  });

  const convBooking = makeBooking({
    id: 'bkg-enq-sri-20261218-aa11',
    reference: 'PMS-CONV1',
    guestName: 'Vikram Singh',
    guestPhone: '9876501234',
    roomNumbers: ['301'],
    checkInDate: '2026-12-20',
    checkOutDate: '2026-12-22',
    nights: 2,
    status: 'Confirmed',
    sourceEnquiryId: 'SRI-20261218-AA11',
    sourceEnquiryRef: 'SRI-20261218-AA11',
  });

  const first = await executeBookingTransactionCore({
    booking: convBooking,
    allRooms: rooms,
    allBookings: [],
    actorEmail: 'reception@hotelshriram.com',
    uid: 'rec-uid',
    sourceEnquiryId: 'SRI-20261218-AA11',
    nowIso: fixedNowIso,
    serverTimeValue: fixedNowIso,
    runTx: (fn) => store.runTransaction(fn),
  });
  assert.equal(first.outcome, 'commit');

  const rawEnq = store.enquiries.get('SRI-20261218-AA11')!;
  const normalized = normalizeEnquiryRecord('SRI-20261218-AA11', rawEnq);
  assert.equal(isEnquiryConverted(normalized), true);
  assert.equal(isEnquiryClosed(normalized), true);
  assert.equal(normalized.workflowStatus, 'converted');
  assert.equal(normalized.conversionStatus, 'converted_to_pms_booking');
  assert.equal(normalized.closedReason, 'converted_to_booking');
  assert.equal(normalized.convertedBookingReference, 'PMS-CONV1');

  // Idempotent retry with exact same booking ID & enquiry ID must succeed as no-op without duplicating
  const retry = await executeBookingTransactionCore({
    booking: convBooking,
    allRooms: rooms,
    allBookings: [convBooking],
    actorEmail: 'reception@hotelshriram.com',
    uid: 'rec-uid',
    sourceEnquiryId: 'SRI-20261218-AA11',
    nowIso: fixedNowIso,
    serverTimeValue: fixedNowIso,
    runTx: (fn) => store.runTransaction(fn),
  });
  assert.equal(retry.outcome, 'idempotent_noop');
});

// J: Enquiry auto-closure rules (2/3 days IST), protections (converted, keepOpen, future followUp), and cron auth/Starter Tier 503
test('Test J: Stale enquiry auto-closure rules, protections, and secured cron endpoint behavior', async () => {
  const nowMs = Date.parse('2026-12-18T12:00:00.000Z'); // 17:30 IST on 2026-12-18
  const todayIst = getKolkataTodayDateIso(nowMs);
  assert.equal(todayIst, '2026-12-18');

  const stale3Days: EnquiryRecord = normalizeEnquiryRecord('enq-stale-3', {
    reference: 'SRI-STALE3',
    enquiryType: 'Room Reservation',
    fullName: 'Stale Guest',
    mobileNumber: '9876540001',
    status: 'enquiry_received',
    whatsappHandoffStatus: 'not_initiated',
    lastActivityAt: '2026-12-15T10:00:00.000Z',
    createdAt: '2026-12-15T10:00:00.000Z',
  });

  const recent2Days: EnquiryRecord = normalizeEnquiryRecord('enq-2d', {
    reference: 'SRI-2D',
    enquiryType: 'Room Reservation',
    fullName: 'Recent Guest',
    mobileNumber: '9876540002',
    status: 'staff_contacted',
    whatsappHandoffStatus: 'initiated',
    lastActivityAt: '2026-12-16T08:00:00.000Z', // 52 hours ago -> triggers 2-day, NOT 3-day
    createdAt: '2026-12-16T08:00:00.000Z',
  });

  const heldOpen: EnquiryRecord = normalizeEnquiryRecord('enq-hold', {
    ...stale3Days,
    id: 'enq-hold',
    reference: 'SRI-HOLD',
    keepOpen: true,
  });

  const futureFollowUp: EnquiryRecord = normalizeEnquiryRecord('enq-fu', {
    ...stale3Days,
    id: 'enq-fu',
    reference: 'SRI-FOLLOWUP',
    followUpDate: '2026-12-19',
  });

  const alreadyConverted: EnquiryRecord = normalizeEnquiryRecord('enq-conv', {
    ...stale3Days,
    id: 'enq-conv',
    reference: 'SRI-CONV',
    status: 'converted',
    convertedBookingId: 'bkg-1',
    convertedBookingReference: 'PMS-1',
  });

  const all = [stale3Days, recent2Days, heldOpen, futureFollowUp, alreadyConverted];

  // With 3-day rule: only stale3Days closes
  const due3 = findAutoCloseEligibleEnquiries(all, { enabled: true, days: 3 }, nowMs);
  assert.deepEqual(
    due3.map((e) => e.reference),
    ['SRI-STALE3']
  );

  // With 2-day rule: stale3Days + recent2Days close, protections remain intact
  const due2 = evaluateStaleEnquiryCandidates(all, { enabled: true, days: 2 }, nowMs);
  assert.deepEqual(due2.eligibleRefs, ['SRI-STALE3', 'SRI-2D']);

  // Disabled rule -> 0 eligible
  assert.equal(shouldAutoCloseEnquiry(stale3Days, { enabled: false, days: 2 }, nowMs), false);

  // Timing-safe cron verification & Starter Tier response
  assert.equal(verifyCronBearerSecret('Bearer super-secret-key', 'super-secret-key'), true);
  assert.equal(verifyCronBearerSecret('Bearer wrong-key', 'super-secret-key'), false);

  const unauthRes = await handleCloseStaleEnquiriesCron({
    method: 'GET',
    authHeader: 'Bearer wrong',
    cronSecret: 'super-secret-key',
  });
  assert.equal(unauthRes.statusCode, 401);

  const starterTierRes = await handleCloseStaleEnquiriesCron({
    method: 'GET',
    authHeader: 'Bearer super-secret-key',
    cronSecret: 'super-secret-key',
    hasAdminCredentials: false,
  });
  assert.equal(starterTierRes.statusCode, 503);
  assert.equal(starterTierRes.body.code, 'FIREBASE_STARTER_TIER_NO_IAM');
});
