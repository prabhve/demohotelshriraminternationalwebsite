import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { ROUTE_SEO } from '../data/seoMetadata';
import { getRolePermissions } from '../utils/rbac';
import type {
  CmsPageRecord,
  PmsBookingRecord,
  PmsRoomRecord,
  StaffRole,
  StaffRoleDefinition,
} from '../types/admin';
import { recordAuditLog } from './auditService';
import { buildCanonical40Rooms, computeBookingFinancials } from './pmsService';
import {
  buildValidatedGuestFolio,
  buildValidatedHousekeepingRecord,
  buildValidatedPaymentRecord,
  buildValidatedReservationHold,
  buildValidatedRoomAssignment,
  sanitizeFirestoreId,
  validateCmsPageInput,
  validateStaffRoleDefinition,
} from './dbValidation';

export const CANONICAL_CMS_PAGES: Omit<CmsPageRecord, 'updatedBy' | 'updatedAt'>[] = [
  {
    id: 'home',
    slug: 'home',
    routePath: '/',
    title: 'Home',
    seoTitle: ROUTE_SEO['/'].title,
    seoDescription: ROUTE_SEO['/'].description,
    sectionKeys: [
      'heroSlideshow',
      'homeSections',
      'homeCopy',
      'quickHighlights',
      'roomFacilities',
      'stayPurposes',
      'diningVenues',
      'banquetFeatures',
      'nearbyLandmarks',
      'externalTrustProfiles',
    ],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 0,
  },
  {
    id: 'about',
    slug: 'about',
    routePath: '/about',
    title: 'About the Property',
    seoTitle: ROUTE_SEO['/about'].title,
    seoDescription: ROUTE_SEO['/about'].description,
    sectionKeys: ['aboutCopy', 'nearbyLandmarks'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 1,
  },
  {
    id: 'accommodation',
    slug: 'accommodation',
    routePath: '/accommodation',
    title: 'Accommodation',
    seoTitle: ROUTE_SEO['/accommodation'].title,
    seoDescription: ROUTE_SEO['/accommodation'].description,
    sectionKeys: ['pageCopy', 'roomFacilities', 'stayPurposes'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 2,
  },
  {
    id: 'dining',
    slug: 'dining',
    routePath: '/dining',
    title: 'Dining & Lounge',
    seoTitle: ROUTE_SEO['/dining'].title,
    seoDescription: ROUTE_SEO['/dining'].description,
    sectionKeys: ['pageCopy', 'diningVenues'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 3,
  },
  {
    id: 'banquet',
    slug: 'banquet',
    routePath: '/banquet',
    title: 'Banquet & Conference Hall',
    seoTitle: ROUTE_SEO['/banquet'].title,
    seoDescription: ROUTE_SEO['/banquet'].description,
    sectionKeys: ['banquetCopy', 'banquetEventTypes', 'banquetFeatures'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 4,
  },
  {
    id: 'facilities',
    slug: 'facilities',
    routePath: '/facilities',
    title: 'Facilities & Services',
    seoTitle: ROUTE_SEO['/facilities'].title,
    seoDescription: ROUTE_SEO['/facilities'].description,
    sectionKeys: ['pageCopy', 'facilityGroups'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 5,
  },
  {
    id: 'gallery',
    slug: 'gallery',
    routePath: '/gallery',
    title: 'Photo & Video Gallery',
    seoTitle: ROUTE_SEO['/gallery'].title,
    seoDescription: ROUTE_SEO['/gallery'].description,
    sectionKeys: ['pageCopy'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 6,
  },
  {
    id: 'location',
    slug: 'location',
    routePath: '/location',
    title: 'Location & Directions',
    seoTitle: ROUTE_SEO['/location'].title,
    seoDescription: ROUTE_SEO['/location'].description,
    sectionKeys: ['pageCopy', 'nearbyLandmarks'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 7,
  },
  {
    id: 'contact',
    slug: 'contact',
    routePath: '/contact',
    title: 'Reservations & Contact',
    seoTitle: ROUTE_SEO['/contact'].title,
    seoDescription: ROUTE_SEO['/contact'].description,
    sectionKeys: ['pageCopy'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 8,
  },
  {
    id: 'faq',
    slug: 'faq',
    routePath: '/faq',
    title: 'Frequently Asked Questions',
    seoTitle: ROUTE_SEO['/faq'].title,
    seoDescription: ROUTE_SEO['/faq'].description,
    sectionKeys: ['pageCopy', 'faqItems'],
    status: 'published',
    publishedVersion: 1,
    sortOrder: 9,
  },
];

const ROLE_DESCRIPTIONS: Record<StaffRole, string> = {
  owner: 'Full governance over property settings, CMS, PMS financials, staff roles, and immutable logs.',
  manager: 'Operational control across PMS reservations, enquiries CRM, CMS publishing, events, media, and audit views.',
  reception: 'Front-desk authority for enquiries inbox, 40-room PMS bookings, check-in/out, folios, and payments.',
  housekeeping: 'Room readiness and cleaning/inspection status updates across all 40 rooms without financial mutation.',
  editor: 'Website copy, SEO, gallery media, and hotel event publishing permissions.',
};

export function buildCanonicalRoleDefinitions(): Omit<StaffRoleDefinition, 'updatedBy' | 'updatedAt'>[] {
  const roles: StaffRole[] = ['owner', 'manager', 'reception', 'housekeeping', 'editor'];
  return roles.map((roleId) => {
    const perms = getRolePermissions(roleId);
    const booleanPerms: Record<string, boolean> = {
      canManageCms: perms.canManageCms,
      canPublishCms: perms.canPublishCms,
      canManageEvents: perms.canManageEvents,
      canManageMedia: perms.canManageMedia,
      canManageEnquiries: perms.canManageEnquiries,
      canManageBookings: perms.canManageBookings,
      canManageRoomStatus: perms.canManageRoomStatus,
      canManageHousekeeping: perms.canManageHousekeeping,
      canViewFinancials: perms.canViewFinancials,
      canExportCsv: perms.canExportCsv,
      canManageStaff: perms.canManageStaff,
      canViewAuditLogs: perms.canViewAuditLogs,
      canDeleteRecords: perms.canDeleteRecords,
    };
    return {
      id: roleId,
      label: perms.roleLabel,
      description: ROLE_DESCRIPTIONS[roleId],
      allowedTabs: [...perms.allowedTabs],
      permissions: booleanPerms,
    };
  });
}

export interface MigrationPlanOperation {
  collection:
    | 'staff_roles'
    | 'cms_pages'
    | 'pms_rooms'
    | 'pms_housekeeping'
    | 'pms_room_assignments'
    | 'pms_folios'
    | 'pms_payments'
    | 'pms_reservation_holds';
  docId: string;
  data: Record<string, unknown>;
}

/**
 * Pure, non-destructive migration planner.
 * Only schedules inserts for normalized documents whose IDs do not already exist in target collections.
 * Existing production documents are NEVER overwritten or deleted.
 */
export function planNonDestructiveMigration(params: {
  updatedByUid: string;
  existingIds: {
    staffRoles: Set<string>;
    cmsPages: Set<string>;
    pmsRooms: Set<string>;
    pmsHousekeeping: Set<string>;
    pmsRoomAssignments: Set<string>;
    pmsFolios: Set<string>;
    pmsPayments: Set<string>;
    pmsReservationHolds: Set<string>;
  };
  existingRooms: PmsRoomRecord[];
  existingBookings: PmsBookingRecord[];
  defaultRoomTariff?: number;
}): MigrationPlanOperation[] {
  const { updatedByUid, existingIds, existingRooms, existingBookings, defaultRoomTariff = 2200 } =
    params;
  const ops: MigrationPlanOperation[] = [];

  // 1. Canonical Staff Roles
  for (const roleDef of buildCanonicalRoleDefinitions()) {
    if (!existingIds.staffRoles.has(roleDef.id)) {
      ops.push({
        collection: 'staff_roles',
        docId: roleDef.id,
        data: validateStaffRoleDefinition(roleDef, updatedByUid),
      });
    }
  }

  // 2. Canonical CMS Pages
  for (const page of CANONICAL_CMS_PAGES) {
    if (!existingIds.cmsPages.has(page.id)) {
      ops.push({
        collection: 'cms_pages',
        docId: page.id,
        data: validateCmsPageInput(page, updatedByUid),
      });
    }
  }

  // 3. Canonical 40 PMS Rooms (seed only missing room docs)
  const roomMap = new Map<string, PmsRoomRecord>();
  for (const r of existingRooms) roomMap.set(r.roomNumber, r);

  const canonicalRooms = buildCanonical40Rooms(defaultRoomTariff);
  for (const room of canonicalRooms) {
    if (!existingIds.pmsRooms.has(room.id)) {
      ops.push({
        collection: 'pms_rooms',
        docId: room.id,
        data: {
          roomNumber: room.roomNumber,
          floor: room.floor,
          category: room.category,
          status: room.status,
          housekeeping: room.housekeeping,
          tariff: room.tariff,
          currentGuestName: '',
          currentBookingId: '',
          holdUntilDate: '',
          holdUntilTime: '',
          notes: '',
          updatedBy: updatedByUid,
        },
      });
    }

    const sourceRoom = roomMap.get(room.roomNumber) || room;
    const hkId = `hk-room-${room.roomNumber}`;
    if (!existingIds.pmsHousekeeping.has(hkId)) {
      ops.push({
        collection: 'pms_housekeeping',
        docId: hkId,
        data: buildValidatedHousekeepingRecord(
          {
            id: hkId,
            roomNumber: sourceRoom.roomNumber,
            floor: sourceRoom.floor,
            roomStatus: sourceRoom.status,
            housekeepingStatus: sourceRoom.housekeeping,
            notes: sourceRoom.notes || '',
          },
          updatedByUid
        ),
      });
    }
  }

  // 4. Backfill normalized PMS Assignments, Folios, Payments, and Holds from existing pms_bookings
  for (const b of existingBookings) {
    const calc = computeBookingFinancials({
      checkInDate: b.checkInDate,
      checkOutDate: b.checkOutDate,
      roomCount: Math.max(1, b.roomNumbers?.length || 1),
      nightlyRate: b.nightlyRate || defaultRoomTariff,
      extraCharges: b.extraCharges,
      extraChargesAmountOverride: b.extraChargesAmount,
      discountAmount: b.discountAmount,
      payments: b.payments,
      paidAmountOverride: b.paidAmount,
    });

    const folioId = sanitizeFirestoreId(`folio-${b.id}`, 'folio');
    if (!existingIds.pmsFolios.has(folioId)) {
      const folioStatus =
        b.status === 'Cancelled'
          ? 'Void'
          : b.status === 'Checked Out' && calc.balanceAmount === 0
            ? 'Settled'
            : 'Open';
      ops.push({
        collection: 'pms_folios',
        docId: folioId,
        data: buildValidatedGuestFolio(
          {
            id: folioId,
            bookingId: b.id,
            bookingReference: b.reference,
            guestName: b.guestName,
            guestPhone: b.guestPhone,
            roomNumbers: b.roomNumbers || [],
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
            extraCharges: b.extraCharges || [],
            createdAt: b.createdAt,
          },
          updatedByUid
        ),
      });
    }

    for (const roomNo of b.roomNumbers || []) {
      const asgId = sanitizeFirestoreId(`asg-${b.id}-${roomNo}`, 'asg');
      if (!existingIds.pmsRoomAssignments.has(asgId)) {
        const asgStatus =
          b.status === 'Checked In'
            ? 'Checked In'
            : b.status === 'Checked Out'
              ? 'Checked Out'
              : b.status === 'Cancelled'
                ? 'Released'
                : 'Reserved';
        ops.push({
          collection: 'pms_room_assignments',
          docId: asgId,
          data: buildValidatedRoomAssignment(
            {
              id: asgId,
              bookingId: b.id,
              bookingReference: b.reference,
              roomNumber: roomNo,
              floor: roomMap.get(roomNo)?.floor || Number(roomNo[0]) || 1,
              guestName: b.guestName,
              checkInDate: b.checkInDate,
              checkOutDate: b.checkOutDate || b.checkInDate,
              status: asgStatus,
              nightlyRate: b.nightlyRate,
              assignedAt: b.createdAt,
              ...(b.checkedOutAt || b.cancelledAt
                ? { releasedAt: b.checkedOutAt || b.cancelledAt }
                : {}),
            },
            updatedByUid
          ),
        });
      }
    }

    for (const pay of b.payments || []) {
      const payId = sanitizeFirestoreId(`pay-${b.id}-${pay.id}`, 'pay');
      if (!existingIds.pmsPayments.has(payId)) {
        ops.push({
          collection: 'pms_payments',
          docId: payId,
          data: {
            ...buildValidatedPaymentRecord({
              id: payId,
              bookingId: b.id,
              bookingReference: b.reference,
              folioId,
              guestName: b.guestName,
              amount: pay.amount,
              method: pay.method,
              note: pay.note,
              status: b.status === 'Cancelled' ? 'Void' : 'Recorded',
              recordedBy: pay.recordedBy || 'staff',
              recordedAt: pay.recordedAt || b.createdAt || new Date().toISOString(),
              createdByUid: updatedByUid,
            }),
          },
        });
      }
    }

    if (b.holdUntilDate) {
      const holdId = sanitizeFirestoreId(`hold-${b.id}`, 'hold');
      if (!existingIds.pmsReservationHolds.has(holdId)) {
        const holdStatus =
          b.status === 'Checked In'
            ? 'Converted'
            : b.status === 'Cancelled' || b.status === 'Checked Out'
              ? 'Released'
              : 'Active';
        ops.push({
          collection: 'pms_reservation_holds',
          docId: holdId,
          data: buildValidatedReservationHold(
            {
              id: holdId,
              bookingId: b.id,
              bookingReference: b.reference,
              guestName: b.guestName,
              guestPhone: b.guestPhone,
              roomNumbers: b.roomNumbers || [],
              holdUntilDate: b.holdUntilDate,
              holdUntilTime: b.holdUntilTime || '18:00',
              status: holdStatus,
              notes: b.notes || '',
            },
            updatedByUid
          ),
        });
      }
    }
  }

  return ops;
}

export async function exportDatabaseBackup(): Promise<{
  exportedAt: string;
  collections: Record<string, { id: string; data: unknown }[]>;
}> {
  if (!auth.currentUser) {
    throw new Error('Cloud Admin sign-in is required to export a database backup.');
  }

  const targetCollections = [
    'site_settings',
    'cms_pages',
    'cms_blocks',
    'cms_drafts',
    'cms_revisions',
    'gallery_assets',
    'events',
    'enquiries',
    'pms_rooms',
    'pms_bookings',
    'pms_room_assignments',
    'pms_folios',
    'pms_payments',
    'pms_reservation_holds',
    'pms_housekeeping',
    'staff_roles',
    'staff_accounts',
    'admins',
    'audit_logs',
  ];

  const collections: Record<string, { id: string; data: unknown }[]> = {};
  for (const colName of targetCollections) {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(500)));
      collections[colName] = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    } catch {
      collections[colName] = [];
    }
  }

  return {
    exportedAt: new Date().toISOString(),
    collections,
  };
}

export async function runDatabaseFoundationMigration(options?: {
  defaultRoomTariff?: number;
  actorEmail?: string;
}): Promise<{
  createdCount: number;
  byCollection: Record<string, number>;
}> {
  if (!auth.currentUser) {
    throw new Error('Cloud Admin sign-in is required to run database migration.');
  }
  const uid = auth.currentUser.uid;

  const [
    roleSnap,
    pageSnap,
    roomSnap,
    hkSnap,
    asgSnap,
    folioSnap,
    paySnap,
    holdSnap,
    bookingSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'staff_roles'), limit(50))),
    getDocs(query(collection(db, 'cms_pages'), limit(50))),
    getDocs(query(collection(db, 'pms_rooms'), limit(100))),
    getDocs(query(collection(db, 'pms_housekeeping'), limit(100))),
    getDocs(query(collection(db, 'pms_room_assignments'), limit(500))),
    getDocs(query(collection(db, 'pms_folios'), limit(500))),
    getDocs(query(collection(db, 'pms_payments'), limit(500))),
    getDocs(query(collection(db, 'pms_reservation_holds'), limit(500))),
    getDocs(query(collection(db, 'pms_bookings'), limit(500))),
  ]);

  const existingRooms: PmsRoomRecord[] = roomSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PmsRoomRecord, 'id'>),
  }));
  const existingBookings: PmsBookingRecord[] = bookingSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PmsBookingRecord, 'id'>),
  }));

  const ops = planNonDestructiveMigration({
    updatedByUid: uid,
    existingIds: {
      staffRoles: new Set(roleSnap.docs.map((d) => d.id)),
      cmsPages: new Set(pageSnap.docs.map((d) => d.id)),
      pmsRooms: new Set(roomSnap.docs.map((d) => d.id)),
      pmsHousekeeping: new Set(hkSnap.docs.map((d) => d.id)),
      pmsRoomAssignments: new Set(asgSnap.docs.map((d) => d.id)),
      pmsFolios: new Set(folioSnap.docs.map((d) => d.id)),
      pmsPayments: new Set(paySnap.docs.map((d) => d.id)),
      pmsReservationHolds: new Set(holdSnap.docs.map((d) => d.id)),
    },
    existingRooms,
    existingBookings,
    defaultRoomTariff: options?.defaultRoomTariff || 2200,
  });

  const byCollection: Record<string, number> = {};
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      byCollection[op.collection] = (byCollection[op.collection] || 0) + 1;
      const payload =
        op.collection === 'pms_payments'
          ? op.data
          : { ...op.data, updatedAt: serverTimestamp() };
      batch.set(doc(db, op.collection, op.docId), payload);
    }
    await batch.commit();
  }

  if (ops.length > 0) {
    await recordAuditLog({
      action: 'database_foundation_migration',
      entityType: 'database',
      entityId: 'non_destructive_backfill',
      newSummary: `Backfilled ${ops.length} missing normalized record(s): ${Object.entries(byCollection)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ')}`,
      actorEmail: options?.actorEmail || auth.currentUser.email || 'owner',
      actorRole: 'owner',
    });
  }

  return {
    createdCount: ops.length,
    byCollection,
  };
}
