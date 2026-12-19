import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  classifyEnquiryCategory,
  getEnquiryPmsEligibility,
  resolveRoomStayPurpose,
} from '../src/utils/enquiryClassification.ts';
import { normalizeEnquiryRecord } from '../src/services/enquiryLifecycle.ts';
import {
  buildCanonical40Rooms,
  executeBookingTransactionCore,
  type BookingTransactionAdapter,
  type TransactionSnapshotLike,
} from '../src/services/pmsService.ts';
import type { PmsBookingRecord } from '../src/types/admin.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

test('classifyEnquiryCategory and getEnquiryPmsEligibility classify strictly from structured enquiryType', () => {
  for (const type of [
    'Room Reservation',
    'Business / Corporate Stay',
    'Family Stay',
    'Group Stay',
  ]) {
    const res = getEnquiryPmsEligibility({
      enquiryType: type,
      summary: 'Wedding group banquet dinner mention in free text should not confuse classification',
    });
    assert.equal(res.category, 'room', type);
    assert.equal(res.eligible, true, type);
  }

  for (const type of [
    'Banquet & Events',
    'Wedding Enquiry',
    'Wedding Reception',
    'Marriage Function',
    'Event Booking',
  ]) {
    const res = getEnquiryPmsEligibility({
      enquiryType: type,
      summary: 'Room stay accommodation mentioned in text',
    });
    assert.equal(res.category, 'banquet', type);
    assert.equal(res.eligible, false, type);
    assert.equal(res.reason, 'Room booking conversion is not applicable to banquet/event enquiries.');
  }

  for (const type of ['Dining Enquiry', 'Food / Restaurant Enquiry']) {
    const res = getEnquiryPmsEligibility({ enquiryType: type });
    assert.equal(res.category, 'dining', type);
    assert.equal(res.eligible, false, type);
    assert.equal(res.reason, 'Dining enquiries cannot be converted into a room booking.');
  }

  const general = getEnquiryPmsEligibility({ enquiryType: 'General Contact' });
  assert.equal(general.category, 'general');
  assert.equal(general.eligible, false);
  assert.equal(general.reason, 'Room-booking conversion is unavailable for general enquiries.');

  for (const type of ['', '   ', 'Random Custom Type']) {
    const unknown = getEnquiryPmsEligibility({ enquiryType: type });
    assert.equal(unknown.category, 'unknown', JSON.stringify(type));
    assert.equal(unknown.eligible, false, JSON.stringify(type));
  }

  const alreadyConverted = getEnquiryPmsEligibility({
    enquiryType: 'Room Reservation',
    status: 'converted',
    convertedBookingReference: 'PMS-123456',
  });
  assert.equal(alreadyConverted.eligible, false);
  assert.match(alreadyConverted.reason, /PMS-123456/);
});

test('Group Stay stays a Room Stay booking with stayPurpose = Group Stay', () => {
  assert.equal(resolveRoomStayPurpose({ enquiryType: 'Group Stay' }), 'Group Stay');
  assert.equal(
    resolveRoomStayPurpose({ enquiryType: 'Business / Corporate Stay' }),
    'Business / Corporate Visit'
  );
  assert.equal(resolveRoomStayPurpose({ enquiryType: 'Family Stay' }), 'Family Stay');
  assert.equal(resolveRoomStayPurpose({ enquiryType: 'Room Reservation' }), 'Individual Stay');
  assert.equal(
    resolveRoomStayPurpose({
      enquiryType: 'Room Reservation',
      stayPurpose: 'Group Stay',
    }),
    'Group Stay'
  );
});

test('normalizeEnquiryRecord preserves missing enquiryType as empty string instead of defaulting to Room Reservation', () => {
  const normalized = normalizeEnquiryRecord('enq-ambiguous', {
    reference: 'SRI-AMB-1',
    fullName: 'Test Guest',
    mobileNumber: '9876543210',
    status: 'enquiry_received',
  });
  assert.equal(normalized.enquiryType, '');
  assert.equal(classifyEnquiryCategory(normalized), 'unknown');
  assert.equal(getEnquiryPmsEligibility(normalized).eligible, false);
});

test('executeBookingTransactionCore atomically rejects Banquet, Dining, General, and Unknown enquiries with zero writes', async () => {
  const allRooms = buildCanonical40Rooms(2200).map((r) => ({ ...r, updatedBy: 'owner-uid' }));
  const disallowedTypes = [
    { id: 'enq-banquet', type: 'Banquet & Events', pattern: /banquet\/event/i },
    { id: 'enq-dining', type: 'Dining Enquiry', pattern: /Dining enquiries/i },
    { id: 'enq-general', type: 'General Contact', pattern: /general enquiries/i },
    { id: 'enq-unknown', type: '', pattern: /unknown or ambiguous/i },
  ];

  for (const item of disallowedTypes) {
    const writes: string[] = [];
    const enquiryDoc = {
      reference: `SRI-${item.id.toUpperCase()}`,
      enquiryType: item.type,
      status: 'enquiry_received',
    };

    const makeSnap = (data?: Record<string, unknown>): TransactionSnapshotLike => ({
      exists: () => data !== undefined,
      data: () => (data ? structuredClone(data) : undefined),
    });

    const adapter: BookingTransactionAdapter = {
      getBooking: async () => makeSnap(undefined),
      getEnquiry: async () => makeSnap(enquiryDoc),
      getHold: async () => makeSnap(undefined),
      getRoom: async (roomNo) =>
        makeSnap(allRooms.find((r) => r.roomNumber === roomNo) as unknown as Record<string, unknown>),
      getLockOrAssignment: async () => makeSnap(undefined),
      setBooking: (id) => writes.push(`booking:${id}`),
      setFolio: (id) => writes.push(`folio:${id}`),
      setPayment: (id) => writes.push(`payment:${id}`),
      setHold: (id) => writes.push(`hold:${id}`),
      setRoomAssignment: (id) => writes.push(`asg:${id}`),
      setRoom: (no) => writes.push(`room:${no}`),
      setHousekeeping: (id) => writes.push(`hk:${id}`),
      updateEnquiryConverted: (id) => writes.push(`enq:${id}`),
    };

    const futureIn = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const futureOut = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);

    const booking: PmsBookingRecord = {
      id: `bkg-${item.id}`,
      reference: `PMS-${item.id.slice(-4).toUpperCase()}`,
      bookingKind: 'Room Stay',
      bookingSource: 'Website Enquiry',
      guestName: 'Non Room Guest',
      guestPhone: '9876543210',
      guestEmail: '',
      roomNumbers: ['101'],
      checkInDate: futureIn,
      checkOutDate: futureOut,
      guestsCount: 2,
      adults: 2,
      children: 0,
      nights: 2,
      nightlyRate: 2200,
      baseAmount: 4400,
      extraChargesAmount: 0,
      discountAmount: 0,
      totalAmount: 4400,
      advanceAmount: 0,
      paidAmount: 0,
      balanceAmount: 4400,
      paymentStatus: 'Unpaid',
      payments: [],
      extraCharges: [],
      status: 'Reserved',
      notes: '',
    };

    await assert.rejects(
      () =>
        executeBookingTransactionCore({
          booking,
          allRooms,
          allBookings: [],
          actorEmail: 'prabhve5@gmail.com',
          uid: 'owner-uid',
          sourceEnquiryId: item.id,
          runTx: async (fn) => fn(adapter),
        }),
      item.pattern
    );

    assert.equal(writes.length, 0, `Expected zero writes for ${item.id}`);
    assert.equal(enquiryDoc.status, 'enquiry_received');
  }
});

test('Enquiry-to-PMS modal architecture opens from AdminPage without tab switch and does not invent missing defaults', () => {
  const adminPage = fs.readFileSync(path.join(ROOT, 'src/pages/AdminPage.tsx'), 'utf8');
  const modal = fs.readFileSync(
    path.join(ROOT, 'src/components/admin/EnquiryToPmsModal.tsx'),
    'utf8'
  );
  const inbox = fs.readFileSync(
    path.join(ROOT, 'src/components/admin/EnquiriesInboxTab.tsx'),
    'utf8'
  );
  const pmsTab = fs.readFileSync(path.join(ROOT, 'src/components/admin/PmsTab.tsx'), 'utf8');

  assert.match(adminPage, /<EnquiryToPmsModal/);
  assert.match(adminPage, /setConversionModalEnquiry\(enq\)/);
  assert.match(modal, /bookingKind:\s*'Room Stay'/);
  assert.match(modal, /setCheckInDate\(enquiry\.checkInDate \|\| ''\)/);
  assert.match(modal, /setCheckOutDate\(enquiry\.checkOutDate \|\| ''\)/);
  assert.match(modal, /setBookingStatus\('Pending'\)/);
  assert.match(modal, /setAdvanceInput\('0'\)/);
  assert.match(inbox, /getEnquiryPmsEligibility/);
  assert.match(inbox, /!selectedEligibility\.eligible/);
  assert.match(pmsTab, /getEnquiryPmsEligibility/);
  assert.match(pmsTab, /setBKind\('Room Stay'\)/);
});
