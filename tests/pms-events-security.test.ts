import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanonical40Rooms,
  calculateNights,
  computeBookingFinancials,
  computeFinancialAnalytics,
  enumerateStayDates,
  findAvailableRoomsForDates,
  findRoomConflicts,
  isBookingHoldExpired,
} from '../src/services/pmsService.js';
import {
  validateEventInput,
  validatePmsBookingInput,
} from '../src/services/dbValidation.js';
import { validateMediaFile } from '../src/services/mediaResolver.js';
import { processEnquiryRequest } from '../server/enquiryHandler.js';
import { handleAdminAction, verifyImageMagicBytes } from '../server/adminAuthHandler.js';
import type { PmsBookingRecord } from '../src/types/admin.js';

function futureIso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

test('Canonical 40-room property roster has 101-114, 201-213, 301-313 in Furnished AC Double Room', () => {
  const rooms = buildCanonical40Rooms(2400);
  assert.equal(rooms.length, 40);
  assert.equal(rooms.filter((r) => r.floor === 1).length, 14);
  assert.equal(rooms.filter((r) => r.floor === 2).length, 13);
  assert.equal(rooms.filter((r) => r.floor === 3).length, 13);
  assert.equal(rooms[0].roomNumber, '101');
  assert.equal(rooms[13].roomNumber, '114');
  assert.equal(rooms[14].roomNumber, '201');
  assert.equal(rooms[26].roomNumber, '213');
  assert.equal(rooms[27].roomNumber, '301');
  assert.equal(rooms[39].roomNumber, '313');
  assert.ok(rooms.every((r) => r.category === 'Furnished AC Double Room'));
  assert.ok(rooms.every((r) => r.tariff === 2400));
});

test('PMS date enumeration, double-booking conflict prevention, expired hold release, and smart room suggestions', () => {
  const rooms = buildCanonical40Rooms(2200);
  rooms[0].status = 'Maintenance'; // 101 under maintenance

  const checkIn1 = futureIso(2);
  const checkOut1 = futureIso(5);
  assert.equal(calculateNights(checkIn1, checkOut1), 3);
  assert.deepEqual(enumerateStayDates(checkIn1, checkOut1), [
    futureIso(2),
    futureIso(3),
    futureIso(4),
  ]);

  const bookings: PmsBookingRecord[] = [
    {
      id: 'bk-active-1',
      reference: 'BK-ACTIVE1',
      bookingKind: 'Room Stay',
      guestName: 'Amit Kumar',
      guestPhone: '9876543210',
      guestEmail: 'amit@example.com',
      roomNumbers: ['102'],
      checkInDate: futureIso(2),
      checkOutDate: futureIso(5),
      guestsCount: 2,
      adults: 2,
      children: 0,
      nights: 3,
      nightlyRate: 2200,
      baseAmount: 6600,
      extraChargesAmount: 0,
      discountAmount: 0,
      totalAmount: 6600,
      advanceAmount: 2000,
      paidAmount: 2000,
      balanceAmount: 4600,
      paymentStatus: 'Partial',
      status: 'Confirmed',
      notes: '',
    },
    {
      id: 'bk-expired-hold',
      reference: 'BK-EXPIRED',
      bookingKind: 'Room Stay',
      guestName: 'Expired Hold Guest',
      guestPhone: '9876543211',
      guestEmail: '',
      roomNumbers: ['103'],
      checkInDate: futureIso(2),
      checkOutDate: futureIso(4),
      guestsCount: 2,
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
      status: 'Reserved',
      holdUntilDate: futureIso(-2),
      holdUntilTime: '12:00',
      notes: '',
    },
  ];

  assert.equal(isBookingHoldExpired(bookings[1]), true);
  assert.equal(isBookingHoldExpired(bookings[0]), false);

  // Room 101 (maintenance) & Room 102 (overlapping booking) must conflict
  const conflicts = findRoomConflicts({
    rooms,
    bookings,
    requestedRooms: ['101', '102', '103', '999'],
    checkInDate: futureIso(3),
    checkOutDate: futureIso(4),
  });
  assert.equal(conflicts.length, 3); // 101 maintenance, 102 overlap, 999 invalid; 103 expired hold is open!

  // Adjacent non-overlapping checkout->checkin on Room 102 is permitted
  const backToBackConflicts = findRoomConflicts({
    rooms,
    bookings,
    requestedRooms: ['102'],
    checkInDate: futureIso(5),
    checkOutDate: futureIso(7),
  });
  assert.equal(backToBackConflicts.length, 0);

  // Suggested open rooms exclude 101 (maintenance) & 102 (conflict)
  const suggested = findAvailableRoomsForDates({
    rooms,
    bookings,
    checkInDate: futureIso(3),
    checkOutDate: futureIso(4),
  });
  assert.equal(suggested.some((r) => r.roomNumber === '101'), false);
  assert.equal(suggested.some((r) => r.roomNumber === '102'), false);
  assert.equal(suggested.some((r) => r.roomNumber === '103'), true);
});

test('PMS booking financials handle discounts, extra charges, refunds, folio status mapping, and analytics', () => {
  const fin = computeBookingFinancials({
    checkInDate: futureIso(1),
    checkOutDate: futureIso(4), // 3 nights
    roomCount: 2,
    nightlyRate: 2500,
    extraCharges: [{ id: 'ch1', label: 'Extra Bed', amount: 1500, addedBy: 'staff', addedAt: '' }],
    discountAmount: 500,
    payments: [
      { id: 'p1', amount: 5000, method: 'UPI', recordedBy: 'staff', recordedAt: '' },
      { id: 'p2', amount: 5000, method: 'UPI', kind: 'Refund', recordedBy: 'staff', recordedAt: '' },
    ],
  });

  // Base = 3 * 2 * 2500 = 15000; +1500 - 500 = 16000
  assert.equal(fin.nights, 3);
  assert.equal(fin.baseAmount, 15000);
  assert.equal(fin.extraChargesAmount, 1500);
  assert.equal(fin.discountAmount, 500);
  assert.equal(fin.totalAmount, 16000);
  assert.equal(fin.paidAmount, 0);
  assert.equal(fin.totalRefunded, 5000);
  assert.equal(fin.balanceAmount, 16000);
  assert.equal(fin.paymentStatus, 'Refunded');
  assert.equal(fin.folioPaymentStatus, 'Unpaid'); // keeps firestore.rules compatibility

  const rooms = buildCanonical40Rooms(2200);
  rooms[0].status = 'Occupied';
  rooms[0].currentBookingId = 'bk-1';
  const today = futureIso(0);
  const sampleBooking: PmsBookingRecord = {
    id: 'bk-1',
    reference: 'BK-FIN1',
    bookingKind: 'Room Stay',
    guestName: 'Test Guest',
    guestPhone: '9876543210',
    guestEmail: '',
    roomNumbers: ['101'],
    checkInDate: today,
    checkOutDate: futureIso(2),
    guestsCount: 2,
    adults: 2,
    children: 0,
    nights: 2,
    nightlyRate: 2200,
    baseAmount: 4400,
    extraChargesAmount: 0,
    discountAmount: 0,
    totalAmount: 4400,
    advanceAmount: 2000,
    paidAmount: 2000,
    balanceAmount: 2400,
    paymentStatus: 'Partial',
    status: 'Checked In',
    payments: [
      { id: 'p1', amount: 2000, method: 'Cash', recordedBy: 'staff', recordedAt: `${today}T12:00:00Z` },
    ],
    notes: '',
  };

  const analytics = computeFinancialAnalytics([sampleBooking], rooms);
  assert.equal(analytics.totalBookedValue, 4400);
  assert.equal(analytics.totalCollected, 2000);
  assert.equal(analytics.outstandingReceivables, 2400);
  assert.equal(analytics.occupiedRoomsCount, 1);
  assert.equal(analytics.availableRoomsCount, 39);
  assert.equal(analytics.todayRevenue, 4400);
  assert.equal(analytics.weeklyRevenue, 4400);
  assert.equal(analytics.monthlyRevenue, 4400);
  const rm101Report = analytics.perRoom.find((r) => r.roomNumber === '101');
  assert.equal(rm101Report?.currentStayAmount, 4400);
});

test('Guest Enquiry handler validates dates/accessibility/notes and deduplicates idempotently', async () => {
  // Reject past date & invalid checkout
  const invalidRes = await processEnquiryRequest(
    {
      enquiryType: 'Room Reservation',
      fullName: 'Guest One',
      mobileNumber: '+91 9876543210',
      checkInDate: '2020-01-01',
      checkOutDate: '2020-01-01',
      adults: 2,
      numberOfRooms: 1,
      stayPurpose: 'Individual Stay',
    },
    '10.20.30.1'
  );
  assert.equal(invalidRes.statusCode, 400);
  assert.ok(invalidRes.body.fieldErrors?.checkInDate);
  assert.ok(invalidRes.body.fieldErrors?.checkOutDate);

  // Reject honeypot bot trigger
  const botRes = await processEnquiryRequest(
    {
      enquiryType: 'Room Reservation',
      fullName: 'Bot',
      mobileNumber: '9876543210',
      website: 'https://spam.example',
    },
    '10.20.30.2'
  );
  assert.equal(botRes.statusCode, 400);

  // Valid room enquiry + idempotent retry
  const clientSubmissionId = `sub-test-${Date.now()}`;
  const validPayload = {
    enquiryType: 'Room Reservation',
    fullName: 'Priya Sharma',
    mobileNumber: '+91 9598614567',
    checkInDate: futureIso(1),
    checkOutDate: futureIso(3),
    adults: 2,
    children: 1,
    numberOfRooms: 1,
    stayPurpose: 'Family Stay',
    accessibilityRequirements: 'Ground or elevator-adjacent room preferred',
    additionalNotes: 'Arriving by evening train',
    clientSubmissionId,
  };
  const first = await processEnquiryRequest(validPayload, '10.20.30.3');
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.deduplicated, false);
  assert.ok(first.body.reference?.startsWith('SRI-'));

  const retry = await processEnquiryRequest(validPayload, '10.20.30.3');
  assert.equal(retry.statusCode, 200);
  assert.equal(retry.body.deduplicated, true);
  assert.equal(retry.body.reference, first.body.reference);
});

test('Upload security verifies real binary magic bytes and rejects forged image MIME payloads', async () => {
  const prevEmail = process.env.ADMIN_EMAIL;
  const prevPasscode = process.env.ADMIN_PASSCODE;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  const prevVercel = process.env.VERCEL;

  process.env.ADMIN_EMAIL = 'prabhve5@gmail.com';
  process.env.ADMIN_PASSCODE = 'upload-sec-passcode-123';
  process.env.ADMIN_SESSION_SECRET = 'upload-sec-secret-minimum-32-chars';
  process.env.VERCEL = '1';

  try {
    // Direct magic byte verifier
    const htmlSpoofBuf = Buffer.from('<script>alert(1)</script><html></html>', 'utf8');
    assert.equal(verifyImageMagicBytes('png', htmlSpoofBuf), false);
    assert.equal(verifyImageMagicBytes('jpg', htmlSpoofBuf), false);
    assert.equal(verifyImageMagicBytes('webp', htmlSpoofBuf), false);

    const validJpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(20).fill(0)]);
    assert.equal(verifyImageMagicBytes('jpg', validJpegBuf), true);

    const loginRes = await handleAdminAction({
      action: 'login',
      method: 'POST',
      body: { email: 'prabhve5@gmail.com', password: 'upload-sec-passcode-123' },
      clientIp: '10.20.40.1',
    });
    const token = String(loginRes.body.token || '');

    // Reject forged PNG containing <script> bytes
    const forgedPngDataUrl = `data:image/png;base64,${htmlSpoofBuf.toString('base64')}`;
    const forgedUpload = await handleAdminAction({
      action: 'upload',
      method: 'POST',
      body: { fileName: 'spoof.png', dataUrl: forgedPngDataUrl },
      authHeader: `Bearer ${token}`,
      clientIp: '10.20.40.1',
    });
    assert.equal(forgedUpload.statusCode, 400);

    // Reject invalid media file format client helper
    assert.throws(() =>
      validateMediaFile({
        name: 'payload.exe',
        type: 'application/x-msdownload',
        size: 1024,
      } as unknown as File)
    );
  } finally {
    if (prevEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevEmail;
    if (prevPasscode === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevPasscode;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

test('Event and PMS booking input validators clamp strings and enforce adults/children/slugs', () => {
  const evt = validateEventInput(
    {
      id: 'evt-1',
      slug: 'winter-gala',
      title: 'Winter Banquet Showcase',
      description: 'Annual gala showcase',
      eventDate: futureIso(10),
      eventTime: '19:00',
      location: 'Indoor AC Hall',
      category: 'Banquet',
      bannerImage: '/assets/hotel/banquet/banquet-conference-hall.jpg',
      galleryImages: [],
      ctaLabel: 'Book Event',
      ctaPath: '/banquet',
      status: 'published',
      placements: ['homepage', 'gallery'],
    },
    'uid-owner-1'
  );
  assert.equal(evt.slug, 'winter-gala');
  assert.equal(evt.status, 'published');

  const bk = validatePmsBookingInput(
    {
      id: 'bk-val-1',
      reference: 'BK-VAL1',
      bookingKind: 'Room Stay',
      guestName: 'Rohan Mehta',
      guestPhone: '9876543210',
      guestEmail: 'rohan@example.com',
      roomNumbers: ['201'],
      checkInDate: futureIso(1),
      checkOutDate: futureIso(2),
      guestsCount: 3,
      adults: 2,
      children: 1,
      nights: 1,
      nightlyRate: 2200,
      baseAmount: 2200,
      extraChargesAmount: 0,
      discountAmount: 0,
      totalAmount: 2200,
      advanceAmount: 0,
      paidAmount: 0,
      balanceAmount: 2200,
      paymentStatus: 'Unpaid',
      status: 'Confirmed',
      notes: 'Early arrival note',
    },
    'uid-owner-1'
  );
  assert.equal(bk.adults, 2);
  assert.equal(bk.children, 1);
});
