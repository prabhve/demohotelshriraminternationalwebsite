import type {
  CmsPageRecord,
  EditableSiteSettings,
  EventRecord,
  GalleryAssetRecord,
  PmsBookingRecord,
  PmsGuestFolioRecord,
  PmsHousekeepingRecord,
  PmsPaymentLedgerRecord,
  PmsReservationHoldRecord,
  PmsRoomAssignmentRecord,
  PmsRoomRecord,
  StaffAccountRecord,
  StaffRole,
  StaffRoleDefinition,
} from '../types/admin';

export const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function stripUndefinedDeep<T>(value: T): T {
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

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 128);
  if (FIRESTORE_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`.slice(0, 128);
}

export function assertValidFirestoreId(id: string, entityLabel = 'Document'): string {
  const trimmed = String(id || '').trim();
  if (!FIRESTORE_ID_REGEX.test(trimmed)) {
    throw new Error(
      `${entityLabel} ID "${trimmed}" must be 1–128 alphanumeric, hyphen, or underscore characters.`
    );
  }
  return trimmed;
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function validateSiteSettingsInput(
  input: EditableSiteSettings,
  updatedByUid: string
): EditableSiteSettings {
  const name = clampString(input.name, 140);
  if (name.length < 2) throw new Error('Hotel name must be at least 2 characters.');

  const mobileDisplay = clampString(input.mobileDisplay, 30);
  if (mobileDisplay.length < 6) throw new Error('Mobile display number is required.');

  const whatsappDigits = clampString(input.whatsappDigits, 20);
  if (whatsappDigits.length < 6) throw new Error('WhatsApp digits must be valid.');

  const email = clampString(input.email, 180);
  if (email.length < 5 || !email.includes('@')) {
    throw new Error('Hotel contact email must be valid.');
  }

  const addressFull = clampString(input.addressFull, 320);
  if (addressFull.length < 5) throw new Error('Full property address is required.');

  return stripUndefinedDeep({
    ...input,
    name,
    alternateName: clampString(input.alternateName, 140),
    shortName: clampString(input.shortName, 60),
    subtitle: clampString(input.subtitle, 120),
    tagline: clampString(input.tagline, 220),
    category: clampString(input.category, 180),
    brandLogo: clampString(input.brandLogo, 500),
    announcementBanner: clampString(input.announcementBanner, 280),
    announcementEnabled: Boolean(input.announcementEnabled),
    addressLine1: clampString(input.addressLine1, 200),
    addressCorridor: clampString(input.addressCorridor, 120),
    addressLocality: clampString(input.addressLocality, 80),
    addressDistrict: clampString(input.addressDistrict, 80),
    addressState: clampString(input.addressState, 80),
    addressPostalCode: clampString(input.addressPostalCode, 20),
    addressFull,
    mobileDisplay,
    whatsappDigits,
    landlineDisplay: clampString(input.landlineDisplay, 30),
    email,
    totalRooms: clampNumber(input.totalRooms, 1, 500, 40),
    floors: clampNumber(input.floors, 1, 50, 3),
    roomCategory: clampString(input.roomCategory, 120),
    standardOccupancy: clampString(input.standardOccupancy, 80),
    extraBedPolicy: clampString(input.extraBedPolicy, 160),
    checkInTime: clampString(input.checkInTime, 40) || '11:00 AM',
    checkOutTime: clampString(input.checkOutTime, 40) || '11:30 AM',
    earlyLatePolicy: clampString(input.earlyLatePolicy, 220),
    receptionDesk: clampString(input.receptionDesk, 120),
    parkingAndSecurity: clampString(input.parkingAndSecurity, 160),
    tariffNotice: clampString(input.tariffNotice, 160),
    defaultRoomTariff: clampNumber(input.defaultRoomTariff, 0, 100000, 2200),
    googleMapsRating: clampString(input.googleMapsRating, 16),
    googleMapsReviewsLabel: clampString(input.googleMapsReviewsLabel, 60),
    justdialRating: clampString(input.justdialRating, 16),
    trustSectionVisible: input.trustSectionVisible ?? true,
    enquiryAutoCloseEnabled: input.enquiryAutoCloseEnabled ?? true,
    enquiryAutoCloseDays: Number(input.enquiryAutoCloseDays) === 2 ? 2 : 3,
    updatedBy: assertValidFirestoreId(updatedByUid, 'UpdatedBy'),
  });
}

export function validateCmsSectionInput(
  sectionKey: string,
  payload: unknown,
  updatedByUid: string,
  version?: number
) {
  const cleanKey = assertValidFirestoreId(sectionKey, 'CMS sectionKey');
  if (cleanKey.length < 2 || cleanKey.length > 64) {
    throw new Error('CMS sectionKey must be 2–64 characters.');
  }
  const mapPayload = stripUndefinedDeep(
    (Array.isArray(payload) ? { items: payload } : payload && typeof payload === 'object' ? payload : {}) as Record<
      string,
      unknown
    >
  );
  return {
    sectionKey: cleanKey,
    payload: mapPayload,
    ...(typeof version === 'number'
      ? { version: clampNumber(version, 1, 100000, 1) }
      : {}),
    updatedBy: clampString(updatedByUid, 128),
  };
}

export function validateCmsPageInput(
  page: CmsPageRecord,
  updatedByUid: string
): Omit<CmsPageRecord, 'updatedAt'> {
  const id = assertValidFirestoreId(page.id, 'CMS Page');
  const title = clampString(page.title, 180);
  if (title.length < 2) throw new Error('CMS Page title must be at least 2 characters.');
  return stripUndefinedDeep({
    id: id.slice(0, 64),
    slug: clampString(page.slug || id, 64),
    routePath: clampString(page.routePath || '/', 120),
    title,
    ...(page.seoTitle ? { seoTitle: clampString(page.seoTitle, 180) } : {}),
    ...(page.seoDescription ? { seoDescription: clampString(page.seoDescription, 360) } : {}),
    sectionKeys: (page.sectionKeys || []).slice(0, 30).map((k) => clampString(k, 64)),
    status: page.status === 'draft' ? 'draft' : 'published',
    ...(typeof page.publishedVersion === 'number'
      ? { publishedVersion: clampNumber(page.publishedVersion, 1, 100000, 1) }
      : {}),
    ...(typeof page.sortOrder === 'number'
      ? { sortOrder: clampNumber(page.sortOrder, 0, 100, 0) }
      : {}),
    updatedBy: clampString(updatedByUid, 128),
  });
}

export function validateGalleryAssetInput(
  asset: GalleryAssetRecord,
  updatedByUid: string
): Record<string, unknown> {
  const id = assertValidFirestoreId(asset.id, 'GalleryAsset');
  const src = clampString(asset.src, 2000);
  if (src.length < 2) throw new Error('Gallery asset media source URL is required.');
  const title = clampString(asset.title || 'Property Media', 140);

  const out: Record<string, unknown> = {
    id,
    mediaType: asset.mediaType === 'video' ? 'video' : 'image',
    src,
    slotKey: clampString(asset.slotKey || 'galleryOnly', 64),
    alt: clampString(asset.alt || title, 320),
    title,
    caption: clampString(asset.caption, 400),
    category: clampString(asset.category || 'Exterior & Entrance', 60),
    width: clampNumber(asset.width, 1, 20000, 1200),
    height: clampNumber(asset.height, 1, 20000, 800),
    orientation:
      asset.orientation === 'portrait' || asset.orientation === 'square'
        ? asset.orientation
        : 'landscape',
    sortOrder: clampNumber(asset.sortOrder, 0, 5000, 0),
    visible: asset.visible !== false,
    updatedBy: clampString(updatedByUid, 128),
  };

  if (asset.mediaId) out.mediaId = clampString(asset.mediaId, 128);
  if (asset.storagePath) out.storagePath = clampString(asset.storagePath, 400);
  if (asset.libraryCategory) out.libraryCategory = clampString(asset.libraryCategory, 60);
  if (asset.assignedPage) out.assignedPage = clampString(asset.assignedPage, 60);
  if (asset.assignedSection) out.assignedSection = clampString(asset.assignedSection, 80);
  if (asset.description) out.description = clampString(asset.description, 500);
  if (typeof asset.byteSize === 'number') out.byteSize = Math.max(0, asset.byteSize);
  if (typeof asset.durationSec === 'number') out.durationSec = Math.max(0, asset.durationSec);
  if (typeof asset.featured === 'boolean') out.featured = asset.featured;

  return stripUndefinedDeep(out);
}

export function validateEventInput(
  event: EventRecord,
  updatedByUid: string
): Record<string, unknown> {
  const id = assertValidFirestoreId(event.id, 'Event');
  const title = clampString(event.title, 160);
  if (title.length < 2) throw new Error('Event title must be at least 2 characters.');
  const slug = clampString(event.slug || id, 140);
  if (!slug) throw new Error('Event slug is required.');

  const out: Record<string, unknown> = {
    id,
    slug,
    title,
    description: clampString(event.description, 2000),
    eventDate: clampString(event.eventDate, 30),
    eventTime: clampString(event.eventTime, 40),
    location: clampString(event.location, 160),
    category: clampString(event.category || 'Celebration', 80),
    bannerImage: clampString(event.bannerImage, 2000),
    galleryImages: (event.galleryImages || []).slice(0, 24).map((s) => clampString(s, 2000)),
    ctaLabel: clampString(event.ctaLabel || 'Enquire for This Event', 80),
    ctaPath: clampString(event.ctaPath || '/banquet', 240),
    status: ['draft', 'scheduled', 'published', 'archived'].includes(event.status)
      ? event.status
      : 'draft',
    placements: (event.placements || ['events_listing']).slice(0, 10),
    updatedBy: clampString(updatedByUid, 128),
    updatedAt: new Date().toISOString(),
    createdAt: clampString(event.createdAt || new Date().toISOString(), 40),
  };

  if (event.videoUrl) out.videoUrl = clampString(event.videoUrl, 2000);
  if (event.expectedGuestCount) out.expectedGuestCount = clampString(event.expectedGuestCount, 60);
  if (event.requirements) out.requirements = clampString(event.requirements, 600);
  if (event.publishStartAt) out.publishStartAt = clampString(event.publishStartAt, 40);
  if (event.publishEndAt) out.publishEndAt = clampString(event.publishEndAt, 40);
  if (event.seoTitle) out.seoTitle = clampString(event.seoTitle, 180);
  if (event.seoDescription) out.seoDescription = clampString(event.seoDescription, 320);

  return stripUndefinedDeep(out);
}

export function validatePmsRoomInput(
  room: PmsRoomRecord,
  updatedByUid: string
): Omit<PmsRoomRecord, 'id' | 'updatedAt'> {
  const roomNumber = clampString(room.roomNumber, 16);
  if (!roomNumber) throw new Error('Room number is required.');

  return stripUndefinedDeep({
    roomNumber,
    floor: clampNumber(room.floor, 1, 20, 1),
    category: clampString(room.category || 'Furnished AC Double Room', 80),
    status: room.status,
    housekeeping: room.housekeeping,
    tariff: clampNumber(room.tariff, 0, 100000, 2200),
    currentGuestName: clampString(room.currentGuestName, 120),
    currentBookingId: clampString(room.currentBookingId, 128),
    holdUntilDate: clampString(room.holdUntilDate, 20),
    holdUntilTime: clampString(room.holdUntilTime, 20),
    notes: clampString(room.notes, 300),
    updatedBy: clampString(updatedByUid, 128),
  });
}

export function validatePmsBookingInput(
  booking: PmsBookingRecord,
  createdByUid: string
): PmsBookingRecord {
  assertValidFirestoreId(booking.id, 'Booking');
  const reference = clampString(booking.reference, 40);
  const guestName = clampString(booking.guestName, 120);
  const guestPhone = clampString(booking.guestPhone, 30);
  const checkInDate = clampString(booking.checkInDate, 20);

  if (reference.length < 2) throw new Error('Booking reference is required.');
  if (guestName.length < 2) throw new Error('Guest name must be at least 2 characters.');
  if (guestPhone.length < 6) throw new Error('Guest phone must be at least 6 digits.');
  if (checkInDate.length < 8) throw new Error('Valid check-in date is required.');

  return stripUndefinedDeep({
    ...booking,
    reference,
    guestName,
    guestPhone,
    guestEmail: clampString(booking.guestEmail, 180),
    roomNumbers: (booking.roomNumbers || []).slice(0, 40).map((r) => clampString(r, 16)),
    checkInDate,
    checkOutDate: clampString(booking.checkOutDate || checkInDate, 20),
    guestsCount: clampNumber(booking.guestsCount, 1, 500, 1),
    ...(typeof booking.adults === 'number'
      ? { adults: clampNumber(booking.adults, 1, 200, 1) }
      : {}),
    ...(typeof booking.children === 'number'
      ? { children: clampNumber(booking.children, 0, 200, 0) }
      : {}),
    nights: clampNumber(booking.nights, 1, 365, 1),
    nightlyRate: clampNumber(booking.nightlyRate, 0, 100000, 2200),
    baseAmount: clampNumber(booking.baseAmount, 0, 10000000, 0),
    extraChargesAmount: clampNumber(booking.extraChargesAmount, 0, 10000000, 0),
    discountAmount: clampNumber(booking.discountAmount, 0, 10000000, 0),
    totalAmount: clampNumber(booking.totalAmount, 0, 10000000, 0),
    advanceAmount: clampNumber(booking.advanceAmount, 0, 10000000, 0),
    paidAmount: clampNumber(booking.paidAmount, 0, 10000000, 0),
    balanceAmount: clampNumber(booking.balanceAmount, 0, 10000000, 0),
    payments: (booking.payments || []).slice(0, 50),
    extraCharges: (booking.extraCharges || []).slice(0, 50),
    holdUntilDate: clampString(booking.holdUntilDate, 20),
    holdUntilTime: clampString(booking.holdUntilTime, 20),
    ...(typeof booking.earlyCheckOut === 'boolean'
      ? { earlyCheckOut: booking.earlyCheckOut }
      : {}),
    ...(typeof booking.earlyCheckOutReleasedRemaining === 'boolean'
      ? { earlyCheckOutReleasedRemaining: booking.earlyCheckOutReleasedRemaining }
      : {}),
    ...(typeof booking.earlyCheckOutPendingRelease === 'boolean'
      ? { earlyCheckOutPendingRelease: booking.earlyCheckOutPendingRelease }
      : {}),
    ...(booking.actualCheckOutDate
      ? { actualCheckOutDate: clampString(booking.actualCheckOutDate, 20) }
      : {}),
    ...(booking.earlyCheckOutReason
      ? { earlyCheckOutReason: clampString(booking.earlyCheckOutReason, 160) }
      : {}),
    ...(booking.earlyCheckOutNotes
      ? { earlyCheckOutNotes: clampString(booking.earlyCheckOutNotes, 400) }
      : {}),
    ...(booking.earlyCheckOutDecisionBy
      ? { earlyCheckOutDecisionBy: clampString(booking.earlyCheckOutDecisionBy, 180) }
      : {}),
    ...(booking.earlyCheckOutDecisionAt
      ? { earlyCheckOutDecisionAt: clampString(booking.earlyCheckOutDecisionAt, 40) }
      : {}),
    ...(booking.inventoryReleasedAt
      ? { inventoryReleasedAt: clampString(booking.inventoryReleasedAt, 40) }
      : {}),
    ...(booking.inventoryReleasedBy
      ? { inventoryReleasedBy: clampString(booking.inventoryReleasedBy, 180) }
      : {}),
    ...(booking.inventoryReleaseReason
      ? { inventoryReleaseReason: clampString(booking.inventoryReleaseReason, 300) }
      : {}),
    ...(booking.inventoryRetainedAt
      ? { inventoryRetainedAt: clampString(booking.inventoryRetainedAt, 40) }
      : {}),
    ...(booking.inventoryRetainedBy
      ? { inventoryRetainedBy: clampString(booking.inventoryRetainedBy, 180) }
      : {}),
    ...(booking.inventoryRetainedReason
      ? { inventoryRetainedReason: clampString(booking.inventoryRetainedReason, 300) }
      : {}),
    ...(booking.extendedFromCheckOutDate
      ? { extendedFromCheckOutDate: clampString(booking.extendedFromCheckOutDate, 20) }
      : {}),
    ...(Array.isArray(booking.extensionHistory)
      ? { extensionHistory: booking.extensionHistory.slice(0, 20) }
      : {}),
    ...(Array.isArray(booking.roomMoveHistory)
      ? { roomMoveHistory: booking.roomMoveHistory.slice(0, 20) }
      : {}),
    ...(booking.noShowAt ? { noShowAt: clampString(booking.noShowAt, 40) } : {}),
    ...(booking.noShowBy ? { noShowBy: clampString(booking.noShowBy, 180) } : {}),
    ...(booking.noShowReason ? { noShowReason: clampString(booking.noShowReason, 300) } : {}),
    cancellationReason: clampString(booking.cancellationReason, 300),
    notes: clampString(booking.notes, 600),
    createdBy: clampString(booking.createdBy || createdByUid, 128),
  });
}

export function buildValidatedRoomAssignment(
  params: PmsRoomAssignmentRecord,
  updatedByUid: string
): Omit<PmsRoomAssignmentRecord, 'updatedAt'> {
  return stripUndefinedDeep({
    id: assertValidFirestoreId(params.id, 'RoomAssignment'),
    bookingId: assertValidFirestoreId(params.bookingId, 'BookingId'),
    bookingReference: clampString(params.bookingReference, 40),
    roomNumber: clampString(params.roomNumber, 16),
    floor: clampNumber(params.floor, 1, 20, 1),
    guestName: clampString(params.guestName, 120),
    checkInDate: clampString(params.checkInDate, 20),
    checkOutDate: clampString(params.checkOutDate, 20),
    status: params.status,
    ...(typeof params.nightlyRate === 'number'
      ? { nightlyRate: clampNumber(params.nightlyRate, 0, 100000, 2200) }
      : {}),
    ...(params.assignedAt ? { assignedAt: clampString(params.assignedAt, 40) } : {}),
    ...(params.releasedAt ? { releasedAt: clampString(params.releasedAt, 40) } : {}),
    updatedBy: clampString(updatedByUid, 128),
  });
}

export function buildValidatedGuestFolio(
  params: PmsGuestFolioRecord,
  updatedByUid: string
): Omit<PmsGuestFolioRecord, 'updatedAt'> {
  return stripUndefinedDeep({
    id: assertValidFirestoreId(params.id, 'GuestFolio'),
    bookingId: assertValidFirestoreId(params.bookingId, 'BookingId'),
    bookingReference: clampString(params.bookingReference, 40),
    guestName: clampString(params.guestName, 120),
    guestPhone: clampString(params.guestPhone, 30),
    roomNumbers: (params.roomNumbers || []).slice(0, 40).map((r) => clampString(r, 16)),
    nights: clampNumber(params.nights, 1, 365, 1),
    nightlyRate: clampNumber(params.nightlyRate, 0, 100000, 2200),
    baseAmount: clampNumber(params.baseAmount, 0, 10000000, 0),
    extraChargesAmount: clampNumber(params.extraChargesAmount, 0, 10000000, 0),
    discountAmount: clampNumber(params.discountAmount, 0, 10000000, 0),
    totalAmount: clampNumber(params.totalAmount, 0, 10000000, 0),
    paidAmount: clampNumber(params.paidAmount, 0, 10000000, 0),
    balanceAmount: clampNumber(params.balanceAmount, 0, 10000000, 0),
    paymentStatus: params.paymentStatus,
    folioStatus: params.folioStatus,
    extraCharges: (params.extraCharges || []).slice(0, 50),
    createdAt: clampString(params.createdAt || new Date().toISOString(), 40),
    updatedBy: clampString(updatedByUid, 128),
  });
}

export function buildValidatedPaymentRecord(
  params: PmsPaymentLedgerRecord
): PmsPaymentLedgerRecord {
  return stripUndefinedDeep({
    id: assertValidFirestoreId(params.id, 'Payment'),
    bookingId: assertValidFirestoreId(params.bookingId, 'BookingId'),
    bookingReference: clampString(params.bookingReference, 40),
    folioId: assertValidFirestoreId(params.folioId, 'FolioId'),
    guestName: clampString(params.guestName, 120),
    amount: clampNumber(params.amount, 0, 10000000, 0),
    method: params.method,
    ...(params.note ? { note: clampString(params.note, 300) } : {}),
    status: params.status,
    recordedBy: clampString(params.recordedBy, 180),
    recordedAt: clampString(params.recordedAt, 40),
    createdByUid: clampString(params.createdByUid, 128),
  });
}

export function buildValidatedReservationHold(
  params: PmsReservationHoldRecord,
  updatedByUid: string
): Omit<PmsReservationHoldRecord, 'updatedAt'> {
  return stripUndefinedDeep({
    id: assertValidFirestoreId(params.id, 'ReservationHold'),
    bookingId: assertValidFirestoreId(params.bookingId, 'BookingId'),
    bookingReference: clampString(params.bookingReference, 40),
    guestName: clampString(params.guestName, 120),
    guestPhone: clampString(params.guestPhone, 30),
    roomNumbers: (params.roomNumbers || []).slice(0, 40).map((r) => clampString(r, 16)),
    holdUntilDate: clampString(params.holdUntilDate, 20),
    holdUntilTime: clampString(params.holdUntilTime, 20),
    status: params.status,
    ...(params.notes ? { notes: clampString(params.notes, 300) } : {}),
    updatedBy: clampString(updatedByUid, 128),
  });
}

export function buildValidatedHousekeepingRecord(
  params: PmsHousekeepingRecord,
  updatedByUid: string
): Omit<PmsHousekeepingRecord, 'updatedAt'> {
  return stripUndefinedDeep({
    id: assertValidFirestoreId(params.id, 'Housekeeping'),
    roomNumber: clampString(params.roomNumber, 16),
    floor: clampNumber(params.floor, 1, 20, 1),
    roomStatus: params.roomStatus,
    housekeepingStatus: params.housekeepingStatus,
    ...(params.assignedStaff ? { assignedStaff: clampString(params.assignedStaff, 120) } : {}),
    ...(params.lastCleanedAt ? { lastCleanedAt: clampString(params.lastCleanedAt, 40) } : {}),
    notes: clampString(params.notes, 300),
    updatedBy: clampString(updatedByUid, 128),
  });
}

export function validateStaffAccountInput(
  staff: StaffAccountRecord,
  updatedByUid: string
): StaffAccountRecord {
  const email = clampString(staff.email, 180).toLowerCase();
  const displayName = clampString(staff.displayName, 120);
  if (!email.includes('@') || email.length < 5) {
    throw new Error('Staff email must be a valid Google Workspace or Gmail address.');
  }
  if (displayName.length < 2) {
    throw new Error('Staff display name must be at least 2 characters.');
  }

  return stripUndefinedDeep({
    id: assertValidFirestoreId(staff.id, 'StaffAccount'),
    email,
    displayName,
    role: staff.role,
    active: Boolean(staff.active),
    notes: clampString(staff.notes, 300),
    createdAt: staff.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: clampString(updatedByUid, 128),
  });
}

export function validateStaffRoleDefinition(
  def: StaffRoleDefinition,
  updatedByUid: string
): Omit<StaffRoleDefinition, 'updatedAt'> {
  const validRoles: StaffRole[] = ['owner', 'manager', 'reception', 'housekeeping', 'editor'];
  if (!validRoles.includes(def.id)) {
    throw new Error(`Invalid staff role key: ${def.id}`);
  }
  return stripUndefinedDeep({
    id: def.id,
    label: clampString(def.label, 80),
    description: clampString(def.description, 300),
    allowedTabs: (def.allowedTabs || []).slice(0, 12).map((t) => clampString(t, 40)),
    permissions: def.permissions || {},
    updatedBy: clampString(updatedByUid, 128),
  });
}
