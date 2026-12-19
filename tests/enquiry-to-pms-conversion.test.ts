import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanonical40Rooms,
  executeBookingTransactionCore,
  formatStaffPmsError,
  type BookingTransactionAdapter,
  type TransactionSnapshotLike,
} from '../src/services/pmsService.ts';
import type { PmsBookingRecord, PmsRoomRecord } from '../src/types/admin.ts';

function isoDay(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

class FakeFirestoreStore {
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
      this.rooms.set(r.roomNumber, {
        ...r,
        updatedBy: 'owner-uid',
      });
    }
  }

  async runTransaction<T>(
    fn: (adapter: BookingTransactionAdapter) => Promise<T>,
    options?: { failAfterWriteCount?: number }
  ): Promise<T> {
    let hasStartedWrites = false;
    let writeCount = 0;

    const stagedWrites: Array<() => void> = [];

    const assertReadsBeforeWrites = (label: string) => {
      if (hasStartedWrites) {
        throw new Error(
          `Firestore transactions require all reads to be executed before all writes. (attempted ${label} after write)`
        );
      }
    };

    const queueWrite = (applyFn: () => void) => {
      hasStartedWrites = true;
      writeCount += 1;
      if (
        options?.failAfterWriteCount !== undefined &&
        writeCount >= options.failAfterWriteCount
      ) {
        throw new Error('aborted: simulated mid-transaction commit failure');
      }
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
      getBooking: async (bookingId) => {
        assertReadsBeforeWrites(`getBooking(${bookingId})`);
        return makeSnap(this.bookings, bookingId);
      },
      getEnquiry: async (enquiryId) => {
        assertReadsBeforeWrites(`getEnquiry(${enquiryId})`);
        return makeSnap(this.enquiries, enquiryId);
      },
      getHold: async (holdId) => {
        assertReadsBeforeWrites(`getHold(${holdId})`);
        return makeSnap(this.holds, holdId);
      },
      getRoom: async (roomNo) => {
        assertReadsBeforeWrites(`getRoom(${roomNo})`);
        return makeSnap(this.rooms, roomNo);
      },
      getLockOrAssignment: async (docId) => {
        assertReadsBeforeWrites(`getLockOrAssignment(${docId})`);
        return makeSnap(this.roomAssignments, docId);
      },
      setBooking: (bookingId, data) => {
        queueWrite(() => this.bookings.set(bookingId, structuredClone(data)));
      },
      setFolio: (folioId, data) => {
        queueWrite(() => this.folios.set(folioId, structuredClone(data)));
      },
      setPayment: (payId, data) => {
        queueWrite(() => this.payments.set(payId, structuredClone(data)));
      },
      setHold: (holdId, data) => {
        queueWrite(() => this.holds.set(holdId, structuredClone(data)));
      },
      setRoomAssignment: (docId, data) => {
        queueWrite(() => this.roomAssignments.set(docId, structuredClone(data)));
      },
      setRoom: (roomNo, data) => {
        queueWrite(() => this.rooms.set(roomNo, structuredClone(data)));
      },
      setHousekeeping: (hkId, data) => {
        queueWrite(() => this.housekeeping.set(hkId, structuredClone(data)));
      },
      updateEnquiryConverted: (enquiryId, data) => {
        queueWrite(() => {
          const prev = this.enquiries.get(enquiryId);
          if (!prev) throw new Error(`NOT_FOUND: enquiries/${enquiryId}`);
          this.enquiries.set(enquiryId, { ...prev, ...structuredClone(data) });
        });
      },
    };

    const result = await fn(adapter);
    // Commit atomically ONLY after callback resolves cleanly
    for (const applyFn of stagedWrites) {
      applyFn();
    }
    return result;
  }
}

function makeBaseBooking(overrides: Partial<PmsBookingRecord> = {}): PmsBookingRecord {
  const checkIn = overrides.checkInDate ?? isoDay(0);
  const checkOut = overrides.checkOutDate ?? isoDay(2);
  const rooms = overrides.roomNumbers ?? ['101'];
  const roomCount = Math.max(1, rooms.length || 1);
  const rate = overrides.nightlyRate ?? 2200;
  const baseAmount = 2 * rate * roomCount;

  return {
    id: overrides.id ?? 'bkg-enq-enq1',
    reference: overrides.reference ?? 'PMS-100001',
    bookingKind: 'Room Stay',
    bookingSource: 'Website Enquiry',
    guestName: 'Aarav Sharma',
    guestPhone: '9876543210',
    guestEmail: 'aarav@example.com',
    roomNumbers: rooms,
    checkInDate: checkIn,
    checkOutDate: checkOut,
    guestsCount: 2,
    adults: 2,
    children: 0,
    nights: 2,
    nightlyRate: rate,
    baseAmount,
    extraChargesAmount: 0,
    discountAmount: 0,
    totalAmount: baseAmount,
    advanceAmount: 1000,
    paidAmount: 1000,
    balanceAmount: Math.max(0, baseAmount - 1000),
    paymentStatus: 'Partial',
    payments: [
      {
        id: 'pay-init-1',
        amount: 1000,
        method: 'UPI',
        kind: 'Payment',
        note: 'Advance',
        recordedBy: 'prabhve5@gmail.com',
        recordedAt: new Date().toISOString(),
      },
    ],
    extraCharges: [],
    status: 'Reserved',
    holdUntilDate: checkIn,
    holdUntilTime: '18:00',
    notes: 'Converted from guest enquiry',
    ...overrides,
  };
}

test('TEST A: Convert room enquiry with no room assigned completes all reads before writes atomically', async () => {
  const allRooms = buildCanonical40Rooms(2200).map((r) => ({ ...r, updatedBy: 'owner-uid' }));
  const store = new FakeFirestoreStore(allRooms);
  store.enquiries.set('enq-unassigned', {
    reference: 'SRI-20261218-UNAS',
    enquiryType: 'Group Stay',
    stayPurpose: 'Group Stay',
    fullName: 'Meera Verma',
    mobileNumber: '9988776655',
    status: 'enquiry_received',
  });

  const booking = makeBaseBooking({
    id: 'bkg-enq-enqunassigned',
    reference: 'PMS-900001',
    bookingKind: 'Room Stay',
    roomNumbers: [],
    sourceEnquiryId: 'enq-unassigned',
    sourceEnquiryRef: 'SRI-20261218-UNAS',
  });

  const res = await executeBookingTransactionCore({
    booking,
    allRooms,
    allBookings: [],
    actorEmail: 'prabhve5@gmail.com',
    uid: 'owner-uid',
    sourceEnquiryId: 'enq-unassigned',
    serverTimeValue: 'SERVER_TS',
    runTx: (fn) => store.runTransaction(fn),
  });

  assert.equal(res.outcome, 'commit');
  assert.equal(store.bookings.has('bkg-enq-enqunassigned'), true);
  assert.equal(store.folios.has('folio-bkg-enq-enqunassigned'), true);
  assert.equal(store.enquiries.get('enq-unassigned')?.status, 'converted');
  assert.equal(store.enquiries.get('enq-unassigned')?.linkedBookingId, 'bkg-enq-enqunassigned');
  assert.equal(store.roomAssignments.size, 0);
});

test('TEST B & TEST C & TEST J: Convert enquiry with 1 room and multiple rooms atomically updates booking, rooms, locks, folio, payment, and enquiry', async () => {
  const allRooms = buildCanonical40Rooms(2200).map((r) => ({ ...r, updatedBy: 'owner-uid' }));
  const store = new FakeFirestoreStore(allRooms);
  store.enquiries.set('enq-single', {
    reference: 'SRI-20261218-S001',
    enquiryType: 'Room Reservation',
    status: 'enquiry_received',
  });
  store.enquiries.set('enq-multi', {
    reference: 'SRI-20261218-M002',
    enquiryType: 'Family Stay',
    status: 'enquiry_received',
  });

  // TEST B: 1 room
  const single = makeBaseBooking({
    id: 'bkg-enq-single',
    reference: 'PMS-101001',
    roomNumbers: ['101'],
    sourceEnquiryId: 'enq-single',
  });
  await executeBookingTransactionCore({
    booking: single,
    allRooms,
    allBookings: [],
    actorEmail: 'prabhve5@gmail.com',
    uid: 'owner-uid',
    sourceEnquiryId: 'enq-single',
    serverTimeValue: 'SERVER_TS',
    runTx: (fn) => store.runTransaction(fn),
  });

  assert.equal(store.rooms.get('101')?.status, 'Reserved');
  assert.equal(store.rooms.get('101')?.currentBookingId, 'bkg-enq-single');
  assert.equal(store.enquiries.get('enq-single')?.status, 'converted');
  assert.equal(store.enquiries.get('enq-single')?.linkedBookingRef, 'PMS-101001');
  assert.equal(store.payments.size, 1);

  // TEST C: Multiple rooms
  const multi = makeBaseBooking({
    id: 'bkg-enq-multi',
    reference: 'PMS-201003',
    roomNumbers: ['201', '202', '203'],
    sourceEnquiryId: 'enq-multi',
  });
  await executeBookingTransactionCore({
    booking: multi,
    allRooms,
    allBookings: [],
    actorEmail: 'prabhve5@gmail.com',
    uid: 'owner-uid',
    sourceEnquiryId: 'enq-multi',
    serverTimeValue: 'SERVER_TS',
    runTx: (fn) => store.runTransaction(fn),
  });

  for (const rNo of ['201', '202', '203']) {
    assert.equal(store.rooms.get(rNo)?.status, 'Reserved');
    assert.equal(store.rooms.get(rNo)?.currentBookingId, 'bkg-enq-multi');
    assert.equal(
      store.roomAssignments.get(`asg-bkg-enq-multi-${rNo}`)?.status,
      'Reserved'
    );
  }
  assert.equal(store.enquiries.get('enq-multi')?.status, 'converted');
});

test('TEST D: Duplicate conversion retry is idempotent for same booking ID and blocked for different booking ID', async () => {
  const allRooms = buildCanonical40Rooms(2200).map((r) => ({ ...r, updatedBy: 'owner-uid' }));
  const store = new FakeFirestoreStore(allRooms);
  store.enquiries.set('enq-dup', {
    reference: 'SRI-20261218-DUP1',
    enquiryType: 'Room Reservation',
    status: 'enquiry_received',
  });

  const booking = makeBaseBooking({
    id: 'bkg-enq-dup',
    reference: 'PMS-DUP1',
    roomNumbers: ['102'],
    sourceEnquiryId: 'enq-dup',
  });

  // First commit
  const first = await executeBookingTransactionCore({
    booking,
    allRooms,
    allBookings: [],
    actorEmail: 'prabhve5@gmail.com',
    uid: 'owner-uid',
    sourceEnquiryId: 'enq-dup',
    serverTimeValue: 'SERVER_TS',
    runTx: (fn) => store.runTransaction(fn),
  });
  assert.equal(first.outcome, 'commit');

  // Exact idempotent retry of the same conversion -> safely no-ops without duplicate
  const retry = await executeBookingTransactionCore({
    booking,
    allRooms,
    allBookings: [],
    actorEmail: 'prabhve5@gmail.com',
    uid: 'owner-uid',
    sourceEnquiryId: 'enq-dup',
    serverTimeValue: 'SERVER_TS',
    runTx: (fn) => store.runTransaction(fn),
  });
  assert.equal(retry.outcome, 'idempotent_noop');
  assert.equal(store.bookings.size, 1);

  // Attempting to convert the same enquiry again into a DIFFERENT booking ID fails
  const secondBooking = makeBaseBooking({
    id: 'bkg-enq-dup-second',
    reference: 'PMS-DUP2',
    roomNumbers: ['103'],
    sourceEnquiryId: 'enq-dup',
  });
  await assert.rejects(
    () =>
      executeBookingTransactionCore({
        booking: secondBooking,
        allRooms,
        allBookings: [],
        actorEmail: 'prabhve5@gmail.com',
        uid: 'owner-uid',
        sourceEnquiryId: 'enq-dup',
        serverTimeValue: 'SERVER_TS',
        runTx: (fn) => store.runTransaction(fn),
      }),
    /already been converted/i
  );
  assert.equal(store.bookings.size, 1);
  assert.equal(store.rooms.get('103')?.status, 'Available');
});

test('TEST E, F, G: Reject missing room, maintenance room, occupied room, and overlapping reservation without mutating enquiry', async () => {
  const allRooms = buildCanonical40Rooms(2200).map((r) => ({ ...r, updatedBy: 'owner-uid' }));
  const store = new FakeFirestoreStore(allRooms);
  store.enquiries.set('enq-fail', {
    reference: 'SRI-20261218-FAIL',
    enquiryType: 'Business / Corporate Stay',
    status: 'enquiry_received',
  });

  // TEST E: Missing room (e.g. '999')
  await assert.rejects(
    () =>
      executeBookingTransactionCore({
        booking: makeBaseBooking({
          id: 'bkg-missing',
          reference: 'PMS-MISS1',
          roomNumbers: ['999'],
          sourceEnquiryId: 'enq-fail',
        }),
        allRooms,
        allBookings: [],
        actorEmail: 'prabhve5@gmail.com',
        uid: 'owner-uid',
        sourceEnquiryId: 'enq-fail',
        runTx: (fn) => store.runTransaction(fn),
      }),
    /does not exist/i
  );
  assert.equal(store.enquiries.get('enq-fail')?.status, 'enquiry_received');

  // Maintenance room
  store.rooms.set('104', { ...store.rooms.get('104'), status: 'Maintenance' });
  await assert.rejects(
    () =>
      executeBookingTransactionCore({
        booking: makeBaseBooking({
          id: 'bkg-maint',
          reference: 'PMS-MAINT',
          roomNumbers: ['104'],
          sourceEnquiryId: 'enq-fail',
        }),
        allRooms,
        allBookings: [],
        actorEmail: 'prabhve5@gmail.com',
        uid: 'owner-uid',
        sourceEnquiryId: 'enq-fail',
        runTx: (fn) => store.runTransaction(fn),
      }),
    /maintenance/i
  );

  // TEST F: Occupied room (live DB shows room 105 occupied even with empty React allBookings)
  const checkIn = isoDay(0);
  const checkOut = isoDay(2);
  store.bookings.set('bkg-active-105', {
    id: 'bkg-active-105',
    reference: 'PMS-ACTIVE105',
    status: 'Checked In',
    roomNumbers: ['105'],
    checkInDate: checkIn,
    checkOutDate: checkOut,
  });
  store.rooms.set('105', {
    ...store.rooms.get('105'),
    status: 'Occupied',
    currentBookingId: 'bkg-active-105',
    currentGuestName: 'Existing Guest',
  });
  await assert.rejects(
    () =>
      executeBookingTransactionCore({
        booking: makeBaseBooking({
          id: 'bkg-occ',
          reference: 'PMS-OCC1',
          roomNumbers: ['105'],
          checkInDate: checkIn,
          checkOutDate: checkOut,
          status: 'Checked In',
          sourceEnquiryId: 'enq-fail',
        }),
        allRooms,
        allBookings: [], // Stale React state deliberately empty — transaction reads live Firestore
        actorEmail: 'prabhve5@gmail.com',
        uid: 'owner-uid',
        sourceEnquiryId: 'enq-fail',
        runTx: (fn) => store.runTransaction(fn),
      }),
    /occupied/i
  );

  // TEST G: Overlapping future reservation via transactional per-night lock
  const futureIn = isoDay(5);
  const futureOut = isoDay(7);
  store.bookings.set('bkg-future-205', {
    id: 'bkg-future-205',
    reference: 'PMS-FUT205',
    status: 'Confirmed',
    roomNumbers: ['205'],
    checkInDate: futureIn,
    checkOutDate: futureOut,
  });
  store.roomAssignments.set(`lock-205-${isoDay(6)}`, {
    id: `lock-205-${isoDay(6)}`,
    bookingId: 'bkg-future-205',
    bookingReference: 'PMS-FUT205',
    guestName: 'Earlier Reservation',
    status: 'Reserved',
  });

  await assert.rejects(
    () =>
      executeBookingTransactionCore({
        booking: makeBaseBooking({
          id: 'bkg-overlap-205',
          reference: 'PMS-OVL205',
          roomNumbers: ['205'],
          checkInDate: futureIn,
          checkOutDate: futureOut,
          sourceEnquiryId: 'enq-fail',
        }),
        allRooms,
        allBookings: [], // Deliberately stale React state
        actorEmail: 'prabhve5@gmail.com',
        uid: 'owner-uid',
        sourceEnquiryId: 'enq-fail',
        runTx: (fn) => store.runTransaction(fn),
      }),
    /overlapping booking/i
  );

  // Enquiry remained unconverted after all failed attempts
  assert.equal(store.enquiries.get('enq-fail')?.status, 'enquiry_received');
  assert.equal(store.bookings.has('bkg-overlap-205'), false);
});

test('TEST H & TEST I: Simulated mid-write transaction failure commits ZERO partial writes and leaves enquiry unconverted', async () => {
  const allRooms = buildCanonical40Rooms(2200).map((r) => ({ ...r, updatedBy: 'owner-uid' }));
  const store = new FakeFirestoreStore(allRooms);
  store.enquiries.set('enq-abort', {
    reference: 'SRI-20261218-ABRT',
    enquiryType: 'Room Reservation',
    status: 'enquiry_received',
  });

  await assert.rejects(
    () =>
      executeBookingTransactionCore({
        booking: makeBaseBooking({
          id: 'bkg-abort-1',
          reference: 'PMS-ABRT1',
          roomNumbers: ['301'],
          sourceEnquiryId: 'enq-abort',
        }),
        allRooms,
        allBookings: [],
        actorEmail: 'prabhve5@gmail.com',
        uid: 'owner-uid',
        sourceEnquiryId: 'enq-abort',
        runTx: (fn) => store.runTransaction(fn, { failAfterWriteCount: 4 }),
      }),
    /aborted/i
  );

  // Verify 100% rollback
  assert.equal(store.bookings.size, 0);
  assert.equal(store.folios.size, 0);
  assert.equal(store.payments.size, 0);
  assert.equal(store.roomAssignments.size, 0);
  assert.equal(store.rooms.get('301')?.status, 'Available');
  assert.equal(store.enquiries.get('enq-abort')?.status, 'enquiry_received');
  assert.equal(store.enquiries.get('enq-abort')?.linkedBookingId, undefined);
});

test('Missing original enquiry throws clean staff-facing error and commits nothing', async () => {
  const allRooms = buildCanonical40Rooms(2200).map((r) => ({ ...r, updatedBy: 'owner-uid' }));
  const store = new FakeFirestoreStore(allRooms);

  await assert.rejects(
    () =>
      executeBookingTransactionCore({
        booking: makeBaseBooking({
          id: 'bkg-no-enq',
          reference: 'PMS-NOENQ',
          roomNumbers: ['101'],
          sourceEnquiryId: 'enq-does-not-exist',
        }),
        allRooms,
        allBookings: [],
        actorEmail: 'prabhve5@gmail.com',
        uid: 'owner-uid',
        sourceEnquiryId: 'enq-does-not-exist',
        runTx: (fn) => store.runTransaction(fn),
      }),
    /original enquiry could not be found/i
  );
  assert.equal(store.bookings.size, 0);
  assert.equal(store.rooms.get('101')?.status, 'Available');
});

test('formatStaffPmsError unwraps raw Firestore JSON payloads into clean staff-facing messages', () => {
  const wrapped = new Error(
    JSON.stringify({
      error: 'Firestore transactions require all reads to be executed before all writes.',
      operationType: 'write',
      path: 'pms_bookings/bkg-123',
    })
  );
  const formatted = formatStaffPmsError(wrapped);
  assert.ok(!formatted.includes('{'));
  assert.ok(formatted.includes('No changes were committed'));

  const aborted = new Error(
    JSON.stringify({
      error: 'aborted: concurrent update',
      operationType: 'write',
      path: 'pms_bookings/bkg-123',
    })
  );
  assert.ok(formatStaffPmsError(aborted).includes('concurrent update'));
});
