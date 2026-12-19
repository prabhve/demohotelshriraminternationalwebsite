import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyReconciliationFixesTransaction,
  buildCanonical40Rooms,
  buildRoomTimelineDays,
  detectInventoryDiscrepancies,
  getRoomAvailability,
  getRoomOperationalSnapshot,
  summarizeInventoryDiscrepancies,
  validateFirestoreRulePayloads,
  verifyGoogleAdminWriteSession,
} from '../src/services/pmsService.ts';
import { getRolePermissions } from '../src/utils/rbac.ts';
import type { PmsBookingRecord, PmsRoomRecord } from '../src/types/admin.ts';

function makeBooking(overrides: Partial<PmsBookingRecord>): PmsBookingRecord {
  const checkInDate = overrides.checkInDate || '2026-12-18';
  const checkOutDate = overrides.checkOutDate || '2026-12-24';
  const nights = overrides.nights ?? 6;
  const nightlyRate = overrides.nightlyRate ?? 2200;
  const baseAmount = nights * nightlyRate * Math.max(1, (overrides.roomNumbers || ['112']).length);
  return {
    id: overrides.id || 'bkg-212790',
    reference: overrides.reference || 'PMS-212790',
    bookingKind: 'Room Stay',
    bookingSource: 'Walk-In',
    guestName: overrides.guestName || 'Guest 112',
    guestPhone: overrides.guestPhone || '9876543210',
    guestEmail: overrides.guestEmail || 'guest112@example.com',
    roomNumbers: overrides.roomNumbers || ['112'],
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
    paidAmount: baseAmount,
    balanceAmount: 0,
    paymentStatus: 'Paid',
    payments: [],
    extraCharges: [],
    status: overrides.status || 'Checked Out',
    notes: '',
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-19T05:00:00.000Z',
    ...overrides,
  };
}

// Test A & C: Unauthenticated / password-only session is blocked before any Firestore write
test('Tests A & C: Reconciliation pre-check blocks Apply when Google Firebase session is missing', async () => {
  const session = await verifyGoogleAdminWriteSession({
    actorRole: 'owner',
    requireManagerOrOwner: true,
    forceRefreshToken: true,
  });
  assert.equal(session.ok, false);
  assert.equal(session.code, 'no_firebase_user');
  assert.match(session.message || '', /sign in with the authorized Google Admin account/i);

  const rooms = buildCanonical40Rooms(2200);
  const bkg = makeBooking({
    earlyCheckOut: true,
    earlyCheckOutReleasedRemaining: false,
    actualCheckOutDate: '2026-12-19',
  });
  const items = detectInventoryDiscrepancies({
    rooms,
    bookings: [bkg],
    todayIso: '2026-12-19',
    nowMs: Date.parse('2026-12-19T06:00:00.000Z'),
  });
  assert.equal(items.length, 1);

  const res = await applyReconciliationFixesTransaction({
    discrepancies: items,
    allRooms: rooms,
    allBookings: [bkg],
    actorEmail: 'prabhve5@gmail.com',
    actorRole: 'owner',
    dryRunId: 'dry-test-auth',
  });
  assert.equal(res.appliedCount, 0);
  assert.equal(res.blockedCount, 1);
  assert.ok(res.authError);
  assert.equal(res.itemResults.length, 1);
  assert.equal(res.itemResults[0].status, 'blocked');
});

// Test D: Room 112 / PMS-212790 unexplained early check-out detection & release recommendation
test('Test D: Room 112 / PMS-212790 reports exact 5-night range, zero conflicts, and Release recommendation', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const rooms = buildCanonical40Rooms(2200);
  const room112: PmsRoomRecord = {
    ...rooms.find((r) => r.roomNumber === '112')!,
    status: 'Available',
    housekeeping: 'Clean',
  };
  const pms212790 = makeBooking({
    id: 'bkg-212790',
    reference: 'PMS-212790',
    roomNumbers: ['112'],
    checkInDate: '2026-12-18',
    checkOutDate: '2026-12-24',
    nights: 6,
    totalAmount: 13200,
    paidAmount: 13200,
    balanceAmount: 0,
    status: 'Checked Out',
    earlyCheckOut: true,
    earlyCheckOutReleasedRemaining: false,
    actualCheckOutDate: '2026-12-19',
    updatedAt: '2026-12-19T05:00:00.000Z',
  });

  const items = detectInventoryDiscrepancies({
    rooms: [room112],
    bookings: [pms212790],
    todayIso,
    nowMs,
  });
  assert.equal(items.length, 1);
  const disc = items[0];
  assert.equal(disc.roomNumber, '112');
  assert.equal(disc.bookingReference, 'PMS-212790');
  assert.equal(disc.severity, 'high');
  assert.equal(disc.classification, 'review_required');
  assert.equal(disc.requiresOwnerApproval, true);
  assert.equal(disc.supportsRetainDecision, true);
  assert.deepEqual(disc.dateRange, {
    startDate: '2026-12-19',
    endDate: '2026-12-24',
    nightsCount: 5,
  });
  assert.equal(disc.sourceBookingUpdatedAt, '2026-12-19T05:00:00.000Z');
  assert.match(disc.recommendedCorrection, /Release unused inventory for Room 112/i);
  assert.match(disc.recommendedCorrection, /5 night\(s\)/);
  assert.match(disc.evidence, /Conflicts: None/);

  // Summary counts match
  const summary = summarizeInventoryDiscrepancies(items);
  assert.equal(summary.total, 1);
  assert.equal(summary.highPriority, 1);
  assert.equal(summary.reviewRequired, 1);
  assert.equal(summary.conflict, 0);

  // After release (financials & dates preserved), Room 112 is sellable and discrepancy clears
  const released: PmsBookingRecord = {
    ...pms212790,
    earlyCheckOutReleasedRemaining: true,
    earlyCheckOutPendingRelease: false,
    inventoryReleasedAt: '2026-12-19T06:10:00.000Z',
    inventoryReleasedBy: 'prabhve5@gmail.com',
    inventoryReleaseReason: 'Early checkout; room cleaned and released for resale',
  };
  assert.equal(released.totalAmount, 13200);
  assert.equal(released.paidAmount, 13200);
  assert.equal(released.checkOutDate, '2026-12-24');

  const postDryRun = detectInventoryDiscrepancies({
    rooms: [room112],
    bookings: [released],
    todayIso,
    nowMs,
  });
  assert.equal(postDryRun.length, 0);

  const avail = getRoomAvailability({
    room: room112,
    bookings: [released],
    checkIn: '2026-12-19',
    checkOut: '2026-12-24',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(avail.availableForRequestedDates, true);
  assert.equal(avail.sameDayReady, true);

  const snap = getRoomOperationalSnapshot({
    room: room112,
    bookings: [released],
    todayIso,
    nowMs,
  });
  const cells = buildRoomTimelineDays({
    snapshot: snap,
    roomBookings: [released],
    startDateIso: '2026-12-19',
    daysCount: 5,
    todayIso,
  });
  assert.ok(cells.every((c) => c.state === 'released_early_co'));
});

// Test E: Documented Retain decision clears the unexplained retention discrepancy
test('Test E: Documented retention reason and authorizer clears unexplained discrepancy while keeping dates blocked', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const room112 = buildCanonical40Rooms(2200).find((r) => r.roomNumber === '112')!;
  const retainedWithReason = makeBooking({
    id: 'bkg-212790',
    reference: 'PMS-212790',
    roomNumbers: ['112'],
    earlyCheckOut: true,
    earlyCheckOutReleasedRemaining: false,
    earlyCheckOutPendingRelease: false,
    actualCheckOutDate: '2026-12-19',
    inventoryRetainedReason: 'Corporate room block paid and held per GM approval',
    inventoryRetainedBy: 'prabhve5@gmail.com',
    inventoryRetainedAt: '2026-12-19T06:15:00.000Z',
  });

  const postDryRun = detectInventoryDiscrepancies({
    rooms: [room112],
    bookings: [retainedWithReason],
    todayIso,
    nowMs,
  });
  assert.equal(postDryRun.length, 0);

  const avail = getRoomAvailability({
    room: room112,
    bookings: [retainedWithReason],
    checkIn: '2026-12-20',
    checkOut: '2026-12-22',
    asOf: todayIso,
    nowMs,
  });
  assert.equal(avail.availableForRequestedDates, false);
  assert.match(avail.availabilityReason, /Corporate room block/);
});

// Conflict Protection: Overlapping future reservation blocks auto-release recommendation
test('Conflict Protection: Overlapping active booking marks legacy early check-out as conflict and manual_review', () => {
  const todayIso = '2026-12-19';
  const nowMs = Date.parse('2026-12-19T06:00:00.000Z');
  const room112 = buildCanonical40Rooms(2200).find((r) => r.roomNumber === '112')!;
  const legacyEarly = makeBooking({
    id: 'bkg-212790',
    reference: 'PMS-212790',
    roomNumbers: ['112'],
    earlyCheckOut: true,
    earlyCheckOutReleasedRemaining: false,
    actualCheckOutDate: '2026-12-19',
  });
  const overlappingFuture = makeBooking({
    id: 'bkg-future-112',
    reference: 'PMS-FUT112',
    roomNumbers: ['112'],
    checkInDate: '2026-12-21',
    checkOutDate: '2026-12-23',
    nights: 2,
    status: 'Confirmed',
  });

  const items = detectInventoryDiscrepancies({
    rooms: [room112],
    bookings: [legacyEarly, overlappingFuture],
    todayIso,
    nowMs,
  });
  const disc = items.find((i) => i.bookingReference === 'PMS-212790')!;
  assert.equal(disc.classification, 'conflict');
  assert.equal(disc.actionType, 'manual_review');
  assert.deepEqual(disc.conflictingBookings, ['PMS-FUT112']);
  assert.match(disc.recommendedCorrection, /PMS-FUT112/);
});

// Test I: RBAC separation — only Owner & Manager can run reconciliation or apply inventory overrides
test('Test I: RBAC grants reconciliation/override exclusively to Owner and Manager roles', () => {
  const owner = getRolePermissions('owner');
  const manager = getRolePermissions('manager');
  const reception = getRolePermissions('reception');
  const housekeeping = getRolePermissions('housekeeping');
  const editor = getRolePermissions('editor');

  assert.equal(owner.canRunReconciliationDryRun, true);
  assert.equal(owner.canApplyInventoryFix, true);
  assert.equal(owner.canOverrideInventoryRestriction, true);

  assert.equal(manager.canRunReconciliationDryRun, true);
  assert.equal(manager.canApplyInventoryFix, true);
  assert.equal(manager.canOverrideInventoryRestriction, true);

  assert.equal(reception.canRunReconciliationDryRun, false);
  assert.equal(reception.canApplyInventoryFix, false);
  assert.equal(reception.canOverrideInventoryRestriction, false);
  assert.equal(reception.canReleaseEarlyCheckoutNights, true);
  assert.equal(reception.canRetainEarlyCheckoutNights, true);

  assert.equal(housekeeping.canRunReconciliationDryRun, false);
  assert.equal(housekeeping.canApplyInventoryFix, false);
  assert.equal(housekeeping.canReleaseEarlyCheckoutNights, false);
  assert.equal(housekeeping.canRetainEarlyCheckoutNights, false);

  assert.equal(editor.canRunReconciliationDryRun, false);
  assert.equal(editor.canApplyInventoryFix, false);
});

test('validateFirestoreRulePayloads accepts a valid PMS-332240 early check-out payload and catches real rule violations', () => {
  const nowIso = '2026-12-19T08:00:00.000Z';
  const validPayload = {
    bookingMerged: {
      id: 'bkg-332240',
      reference: 'PMS-332240',
      bookingKind: 'Room Stay',
      bookingSource: 'Walk-In',
      guestName: 'Prabhve',
      guestPhone: '9876543210',
      guestEmail: '',
      roomNumbers: ['101', '102', '103', '104', '105'],
      checkInDate: '2026-12-19',
      checkOutDate: '2026-12-20',
      guestsCount: 5,
      adults: 5,
      children: 0,
      nights: 1,
      nightlyRate: 2200,
      baseAmount: 11000,
      extraChargesAmount: 0,
      discountAmount: 0,
      totalAmount: 11000,
      advanceAmount: 0,
      paidAmount: 11000,
      balanceAmount: 0,
      paymentStatus: 'Paid',
      payments: [{ id: 'pay-1', amount: 11000, method: 'UPI', kind: 'Payment' }],
      extraCharges: [],
      status: 'Checked Out',
      checkedOutAt: nowIso,
      checkedOutBy: 'prabhve5@gmail.com',
      actualCheckOutDate: '2026-12-19',
      earlyCheckOut: true,
      earlyCheckOutReleasedRemaining: true,
      earlyCheckOutPendingRelease: false,
      earlyCheckOutReason: 'Guest departed early',
      earlyCheckOutNotes: '',
      earlyCheckOutDecisionBy: 'prabhve5@gmail.com',
      earlyCheckOutDecisionAt: nowIso,
      inventoryReleasedAt: nowIso,
      inventoryReleasedBy: 'prabhve5@gmail.com',
      inventoryReleaseReason: 'Guest departed early',
      notes: '',
      cancellationReason: '',
      createdBy: 'uid-owner-1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    rooms: [
      {
        roomNumber: '101',
        floor: 1,
        category: 'Furnished AC Double Room',
        status: 'Housekeeping',
        housekeeping: 'Needs Cleaning',
        tariff: 2200,
        currentGuestName: '',
        currentBookingId: '',
        holdUntilDate: '',
        holdUntilTime: '',
        notes: '',
        updatedBy: 'uid-owner-1',
      },
    ],
    housekeeping: [
      {
        id: 'hk-room-101',
        roomNumber: '101',
        floor: 1,
        roomStatus: 'Housekeeping',
        housekeepingStatus: 'Needs Cleaning',
        notes: '',
        updatedBy: 'uid-owner-1',
      },
    ],
    folios: [
      {
        id: 'folio-bkg-332240',
        bookingId: 'bkg-332240',
        bookingReference: 'PMS-332240',
        guestName: 'Prabhve',
        guestPhone: '9876543210',
        roomNumbers: ['101', '102', '103', '104', '105'],
        nights: 1,
        nightlyRate: 2200,
        baseAmount: 11000,
        extraChargesAmount: 0,
        discountAmount: 0,
        totalAmount: 11000,
        paidAmount: 11000,
        balanceAmount: 0,
        paymentStatus: 'Paid',
        folioStatus: 'Settled',
        extraCharges: [],
        createdAt: nowIso,
        updatedBy: 'uid-owner-1',
      },
    ],
    payments: [
      {
        id: 'pay-bkg-332240-1',
        bookingId: 'bkg-332240',
        bookingReference: 'PMS-332240',
        folioId: 'folio-bkg-332240',
        guestName: 'Prabhve',
        amount: 11000,
        method: 'UPI',
        note: 'Final settlement on check-out',
        status: 'Recorded',
        recordedBy: 'prabhve5@gmail.com',
        recordedAt: nowIso,
        createdByUid: 'uid-owner-1',
      },
    ],
    assignments: [
      {
        id: 'lock-101-2026-12-19',
        bookingId: 'bkg-332240',
        bookingReference: 'PMS-332240',
        roomNumber: '101',
        floor: 1,
        guestName: 'Prabhve',
        checkInDate: '2026-12-19',
        checkOutDate: '2026-12-19',
        status: 'Released',
        nightlyRate: 2200,
        assignedAt: nowIso,
        releasedAt: nowIso,
        updatedBy: 'uid-owner-1',
      },
    ],
  };

  assert.deepEqual(validateFirestoreRulePayloads(validPayload), []);

  const invalidPayload = {
    ...validPayload,
    bookingMerged: {
      ...validPayload.bookingMerged,
      unexpectedField: 'bad',
      adults: 0,
    },
    assignments: [
      {
        ...validPayload.assignments[0],
        assignedAt: 12345,
      },
    ],
  };
  const issues = validateFirestoreRulePayloads(invalidPayload);
  assert.ok(issues.includes('booking.unexpectedField:extra_key'));
  assert.ok(issues.includes('booking.adults:val=0_out_of_1..200'));
  assert.ok(issues.some((i) => i.includes('assignedAt:type=number')));
});

test('validateFirestoreRulePayloads handles legacy bookings, Timestamp objects, and malformed nested payments', () => {
  const legacyBooking = {
    reference: 'PMS-100001',
    bookingKind: 'Room Stay',
    guestName: 'Legacy Guest',
    guestPhone: '9876543210',
    checkInDate: '2026-12-10',
    status: 'Checked Out',
    createdBy: 'uid-owner-1',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: { seconds: 1765400000, nanoseconds: 0 },
    checkedOutAt: { seconds: 1765400000, nanoseconds: 0 },
    checkedOutBy: 'prabhve5@gmail.com',
    payments: [],
  };
  assert.deepEqual(validateFirestoreRulePayloads({ bookingMerged: legacyBooking }), []);

  const badPaymentPayload = {
    bookingMerged: {
      ...legacyBooking,
      payments: [{ id: 'p1', amount: -50, method: 'Crypto', badField: true }],
    },
  };
  const issues = validateFirestoreRulePayloads(badPaymentPayload);
  assert.ok(issues.some((i) => i.includes('payments[0].amount')));
  assert.ok(issues.some((i) => i.includes('payments[0].method')));
  assert.ok(issues.some((i) => i.includes('payments[0].badField:extra_key')));

  const validEarlyWithTimestamp = {
    bookingMerged: {
      ...legacyBooking,
      earlyCheckOut: true,
      earlyCheckOutReleasedRemaining: true,
      earlyCheckOutPendingRelease: false,
      earlyCheckOutDecisionAt: { seconds: 1765400000, nanoseconds: 0 },
      inventoryReleasedAt: '2026-12-19T08:00:00.000Z',
      payments: [
        {
          id: 'pay-1',
          amount: 11000,
          method: 'UPI',
          kind: 'Payment',
          note: 'Final settlement',
          recordedBy: 'prabhve5@gmail.com',
          recordedAt: '2026-12-19T08:00:00.000Z',
        },
      ],
    },
  };
  assert.deepEqual(validateFirestoreRulePayloads(validEarlyWithTimestamp), []);
});


