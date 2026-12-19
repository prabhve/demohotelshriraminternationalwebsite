import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareStringsAsc,
  compareTimestampsDesc,
  toIsoTimestampString,
} from '../src/utils/timestamp.js';
import { buildCanonical40Rooms, getRoomOperationalSnapshot } from '../src/services/pmsService.js';
import type { PmsBookingRecord } from '../src/types/admin.js';

test('toIsoTimestampString normalizes Firestore Timestamps, serialized objects, Dates, numbers, and strings', () => {
  const sampleDate = new Date('2026-12-18T10:15:30.000Z');
  const sampleMs = sampleDate.getTime();
  const sampleSecs = Math.floor(sampleMs / 1000);

  assert.equal(toIsoTimestampString('2026-12-18T10:15:30.000Z'), '2026-12-18T10:15:30.000Z');
  assert.equal(toIsoTimestampString('  2026-12-18T10:15:30.000Z  '), '2026-12-18T10:15:30.000Z');
  assert.equal(toIsoTimestampString(sampleDate), '2026-12-18T10:15:30.000Z');
  assert.equal(toIsoTimestampString(sampleMs), '2026-12-18T10:15:30.000Z');
  assert.equal(
    toIsoTimestampString({ toDate: () => sampleDate }),
    '2026-12-18T10:15:30.000Z'
  );
  assert.equal(
    toIsoTimestampString({ toMillis: () => sampleMs }),
    '2026-12-18T10:15:30.000Z'
  );
  assert.equal(
    toIsoTimestampString({ seconds: sampleSecs, nanoseconds: 0 }),
    '2026-12-18T10:15:30.000Z'
  );
  assert.equal(
    toIsoTimestampString({ _seconds: sampleSecs, _nanoseconds: 0 }),
    '2026-12-18T10:15:30.000Z'
  );
  assert.equal(toIsoTimestampString(null), '');
  assert.equal(toIsoTimestampString(undefined), '');
  assert.equal(toIsoTimestampString({}), '');
});

test('compareTimestampsDesc safely sorts mixed Firestore Timestamp objects and ISO strings newest-first', () => {
  const items = [
    { id: 'old-str', createdAt: '2026-12-10T08:00:00.000Z' },
    { id: 'newest-ts', createdAt: { toDate: () => new Date('2026-12-18T12:00:00.000Z') } },
    { id: 'mid-secs', createdAt: { seconds: Math.floor(Date.parse('2026-12-15T09:00:00.000Z') / 1000), nanoseconds: 0 } },
    { id: 'missing', createdAt: undefined },
  ];

  items.sort((a, b) => compareTimestampsDesc(a.createdAt, b.createdAt));
  assert.deepEqual(
    items.map((i) => i.id),
    ['newest-ts', 'mid-secs', 'old-str', 'missing']
  );
});

test('compareStringsAsc handles numeric room numbers and missing values cleanly', () => {
  // Per ECMAScript Array.prototype.sort, `undefined` entries always move to the end without invoking the comparator.
  const rooms = ['201', '102', '101', 103, null, undefined];
  rooms.sort((a, b) => compareStringsAsc(a, b, true));
  assert.deepEqual(rooms, [null, '101', '102', 103, '201', undefined]);
});

test('getRoomOperationalSnapshot sorts past bookings even when createdAt or checkedOutAt are Firestore Timestamp objects', () => {
  const room = buildCanonical40Rooms(2200)[0];
  const baseBooking: Omit<PmsBookingRecord, 'id' | 'reference' | 'createdAt' | 'checkedOutAt'> = {
    bookingKind: 'Room Stay',
    guestName: 'Test Guest',
    guestPhone: '9876543210',
    guestEmail: 'test@example.com',
    checkInDate: '2026-12-01',
    checkOutDate: '2026-12-02',
    nights: 1,
    roomNumbers: [room.roomNumber],
    guestsCount: 2,
    adults: 2,
    children: 0,
    nightlyRate: 2200,
    baseAmount: 2200,
    discountAmount: 0,
    extraChargesAmount: 0,
    extraCharges: [],
    totalAmount: 2200,
    advanceAmount: 0,
    paidAmount: 2200,
    balanceAmount: 0,
    payments: [],
    status: 'Checked Out',
    paymentStatus: 'Paid',
    notes: '',
  };

  const b1 = {
    ...baseBooking,
    id: 'b1',
    reference: 'SRI-1',
    createdAt: { toDate: () => new Date('2026-12-01T10:00:00.000Z') } as unknown as string,
    checkedOutAt: { toDate: () => new Date('2026-12-02T11:00:00.000Z') } as unknown as string,
  };
  const b2 = {
    ...baseBooking,
    id: 'b2',
    reference: 'SRI-2',
    createdAt: '2026-12-05T10:00:00.000Z',
    checkedOutAt: '2026-12-06T11:00:00.000Z',
  };

  const snapshot = getRoomOperationalSnapshot({
    room,
    bookings: [b1, b2],
    todayIso: '2026-12-18',
  });

  assert.deepEqual(
    snapshot.pastBookings.map((b) => b.id),
    ['b2', 'b1']
  );
});
