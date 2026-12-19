import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeftRight,
  BedDouble,
  Calendar,
  CalendarRange,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  History,
  LayoutGrid,
  ListFilter,
  LogIn,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  addExtraChargeTransaction,
  addKolkataDaysIso,
  addPaymentTransaction,
  applyReconciliationFixesTransaction,
  buildCanonical40Rooms,
  buildRoomTimelineDays,
  cancelBookingTransaction,
  checkInBookingTransaction,
  checkOutBookingTransaction,
  computeBookingFinancials,
  computeFinancialAnalytics,
  detectInventoryDiscrepancies,
  extendOrReleaseHoldTransaction,
  extendStayTransaction,
  findAvailableRoomsForDates,
  findRoomConflicts,
  formatStaffPmsError,
  getBookingBlockedInterval,
  getHoldExpiryState,
  getKolkataDateParts,
  getRoomAvailability,
  getRoomOperationalSnapshot,
  initializeMissingRoomsOnlyInFirestore,
  initializeRoomsInFirestore,
  isActiveOccupancyStatus,
  isBookingHoldExpired,
  markNoShowTransaction,
  moveRoomTransaction,
  releaseEarlyCheckoutRemainingDatesTransaction,
  releaseExpiredHoldsTransaction,
  saveBookingTransaction,
  updateBookingDiscountTransaction,
  updateRoomOperationalState,
  type InventoryDiscrepancy,
  type RoomOperationalSnapshot,
} from '../../services/pmsService';
import { sanitizeFirestoreId } from '../../services/dbValidation';
import {
  getEnquiryPmsEligibility,
  resolveRoomStayPurpose,
} from '../../utils/enquiryClassification';
import { PMS_NAV_ITEMS, type PmsSubViewSlug } from '../../utils/adminRoutes';
import {
  compareStringsAsc,
  compareTimestampsDesc,
  toIsoTimestampString,
} from '../../utils/timestamp';
import type { RolePermissions } from '../../utils/rbac';
import type {
  AuditLogRecord,
  EnquiryRecord,
  PmsBookingRecord,
  PmsBookingStatus,
  PmsExtraCharge,
  PmsHousekeepingStatus,
  PmsPaymentEntry,
  PmsRoomRecord,
  PmsRoomStatus,
  StaffRole,
} from '../../types/admin';

interface PmsTabProps {
  isCloudAuthed: boolean;
  actorEmail: string;
  actorRole: StaffRole;
  permissions: RolePermissions;
  prefillEnquiry: EnquiryRecord | null;
  onClearPrefill: () => void;
  initialOpenBookingId?: string | null;
  onClearInitialBooking?: () => void;
  activeSubView?: PmsSubViewSlug;
  onChangeSubView?: (slug: PmsSubViewSlug) => void;
}

const ROOM_STATUS_STYLE: Record<PmsRoomStatus, string> = {
  Available: 'bg-emerald-50 border-emerald-200 text-emerald-950',
  Occupied: 'bg-[#202D29] border-[#202D29] text-[#FCFAF6]',
  Reserved: 'bg-amber-50 border-amber-300 text-amber-950',
  Housekeeping: 'bg-sky-50 border-sky-200 text-sky-950',
  Maintenance: 'bg-red-50 border-red-200 text-red-950',
};

export function PmsTab({
  isCloudAuthed,
  actorEmail,
  actorRole,
  permissions,
  prefillEnquiry,
  onClearPrefill,
  initialOpenBookingId,
  onClearInitialBooking,
  activeSubView,
  onChangeSubView,
}: PmsTabProps) {
  const { settings } = useSiteContent();

  // Live Asia/Kolkata (+05:30) 60-second ticker so check-out cutoffs, holds, and dates auto-refresh
  const [kolkataTickMs, setKolkataTickMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setKolkataTickMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const kolkataParts = useMemo(() => getKolkataDateParts(kolkataTickMs), [kolkataTickMs]);
  const todayKolkata = kolkataParts.isoDate;

  const [subTab, setSubTab] = useState<PmsSubViewSlug>(
    activeSubView || (permissions.isHousekeepingOnly ? 'housekeeping' : 'rooms')
  );
  const [guestSearch, setGuestSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'Paid' | 'Partial' | 'Unpaid' | 'Refunded'>('all');
  const [hkFloorFilter, setHkFloorFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [hkStateFilter, setHkStateFilter] = useState<'all' | PmsHousekeepingStatus>('all');
  const [hkBusyRoomId, setHkBusyRoomId] = useState<string | null>(null);

  useEffect(() => {
    if (activeSubView) {
      setSubTab(activeSubView);
    }
  }, [activeSubView]);

  const selectSubTab = (slug: PmsSubViewSlug) => {
    setSubTab(slug);
    onChangeSubView?.(slug);
  };

  const isSubViewPermitted = (slug: PmsSubViewSlug): boolean => {
    switch (slug) {
      case 'rooms':
        return permissions.canViewRooms;
      case 'housekeeping':
        return permissions.canManageHousekeeping || permissions.canViewRooms;
      case 'bookings':
      case 'guests':
      case 'check-in':
      case 'check-out':
        return permissions.canManageBookings;
      case 'payments':
        return permissions.canManagePayments;
      case 'reports':
        return permissions.canViewFinancials;
      default:
        return false;
    }
  };

  const [rooms, setRooms] = useState<PmsRoomRecord[]>(() =>
    buildCanonical40Rooms(settings.defaultRoomTariff)
  );
  const [roomsExistInCloud, setRoomsExistInCloud] = useState(false);
  const [bookings, setBookings] = useState<PmsBookingRecord[]>([]);
  const [syncError, setSyncError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [releasingExpired, setReleasingExpired] = useState(false);

  // Room Board Filters + Date Range Availability Checker
  const [floorFilter, setFloorFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [roomStatusFilter, setRoomStatusFilter] = useState<string>('all');
  const [roomSearch, setRoomSearch] = useState('');
  const [roomViewMode, setRoomViewMode] = useState<'compact' | 'detailed'>('compact');
  const [availFrom, setAvailFrom] = useState('');
  const [availTo, setAvailTo] = useState('');

  // Bookings Filters
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>('active');

  // Room Detail Drawer
  const [selectedRoom, setSelectedRoom] = useState<PmsRoomRecord | null>(null);
  const [roomStatusEdit, setRoomStatusEdit] = useState<PmsRoomStatus>('Available');
  const [roomHkEdit, setRoomHkEdit] = useState<PmsHousekeepingStatus>('Clean');
  const [roomTariffEdit, setRoomTariffEdit] = useState<number>(2200);
  const [roomNotesEdit, setRoomNotesEdit] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);
  const [roomAuditHistory, setRoomAuditHistory] = useState<AuditLogRecord[]>([]);
  const [historyPageLimit, setHistoryPageLimit] = useState(5);
  const [releasingEarlyId, setReleasingEarlyId] = useState<string | null>(null);

  // Create / Edit / Convert Booking Modal
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<PmsBookingRecord | null>(null);
  const [bRef, setBRef] = useState('');
  const [bKind, setBKind] = useState<PmsBookingRecord['bookingKind']>('Room Stay');
  const [bSource, setBSource] =
    useState<NonNullable<PmsBookingRecord['bookingSource']>>('Walk-In');
  const [bGuestName, setBGuestName] = useState('');
  const [bGuestPhone, setBGuestPhone] = useState('');
  const [bGuestEmail, setBGuestEmail] = useState('');
  const [bCheckIn, setBCheckIn] = useState(() => addKolkataDaysIso(0));
  const [bCheckOut, setBCheckOut] = useState(() => addKolkataDaysIso(1));
  const [bRooms, setBRooms] = useState<string[]>([]);
  const [bRequestedRoomsHint, setBRequestedRoomsHint] = useState<number>(1);
  const [bAdults, setBAdults] = useState(2);
  const [bChildren, setBChildren] = useState(0);
  const [bRate, setBRate] = useState(settings.defaultRoomTariff || 2200);
  const [bDiscount, setBDiscount] = useState(0);
  const [bExtraInitialAmt, setBExtraInitialAmt] = useState(0);
  const [bExtraInitialLabel, setBExtraInitialLabel] = useState('Additional Charges');
  const [bAdvance, setBAdvance] = useState(0);
  const [bAdvanceMethod, setBAdvanceMethod] = useState<PmsPaymentEntry['method']>('UPI');
  const [bStatus, setBStatus] = useState<PmsBookingStatus>('Reserved');
  const [bHoldDate, setBHoldDate] = useState('');
  const [bHoldTime, setBHoldTime] = useState('18:00');
  const [bNotes, setBNotes] = useState('');
  const [sourceEnquiryId, setSourceEnquiryId] = useState<string | undefined>(undefined);
  const [sourceEnquiryRef, setSourceEnquiryRef] = useState<string | undefined>(undefined);
  const [draftBookingId, setDraftBookingId] = useState<string>('');
  const [savingBooking, setSavingBooking] = useState(false);

  // Check-In dirty room confirmation state
  const [checkInPromptBooking, setCheckInPromptBooking] = useState<PmsBookingRecord | null>(null);
  const [checkInBusy, setCheckInBusy] = useState(false);

  // Check-Out settlement modal state (Early Check-Out defaults to Release Remaining Nights = YES)
  const [checkOutModalBooking, setCheckOutModalBooking] = useState<PmsBookingRecord | null>(null);
  const [coFinalPayAmt, setCoFinalPayAmt] = useState(0);
  const [coFinalPayMethod, setCoFinalPayMethod] = useState<PmsPaymentEntry['method']>('UPI');
  const [coFinalPayNote, setCoFinalPayNote] = useState('');
  const [coReleaseRemainingDates, setCoReleaseRemainingDates] = useState(true);
  const [coReleaseImmediately, setCoReleaseImmediately] = useState(false);
  const [coEarlyReason, setCoEarlyReason] = useState('Guest departed early');
  const [coEarlyNotes, setCoEarlyNotes] = useState('');
  const [coRetainedReason, setCoRetainedReason] = useState('');
  const [coBusy, setCoBusy] = useState(false);

  // Room Move / Reassignment modal state
  const [moveRoomBooking, setMoveRoomBooking] = useState<PmsBookingRecord | null>(null);
  const [moveFromRoom, setMoveFromRoom] = useState('');
  const [moveToRoom, setMoveToRoom] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [moveBusy, setMoveBusy] = useState(false);

  // No-Show modal state
  const [noShowBooking, setNoShowBooking] = useState<PmsBookingRecord | null>(null);
  const [noShowReason, setNoShowReason] = useState('Guest did not arrive by cutoff');
  const [noShowBusy, setNoShowBusy] = useState(false);

  // Inventory Reconciliation modal state (Owner / Manager)
  const [reconOpen, setReconOpen] = useState(false);
  const [reconItems, setReconItems] = useState<InventoryDiscrepancy[]>([]);
  const [reconSelectedIds, setReconSelectedIds] = useState<string[]>([]);
  const [reconRunning, setReconRunning] = useState(false);
  const [reconResult, setReconResult] = useState('');

  // Inline notice when date change removes invalid rooms in Create/Edit Booking
  const [bDateRevalidationNotice, setBDateRevalidationNotice] = useState('');

  // Stay Extension modal state
  const [extendStayModalBooking, setExtendStayModalBooking] = useState<PmsBookingRecord | null>(
    null
  );
  const [extendStayNewDate, setExtendStayNewDate] = useState('');
  const [extendStayBusy, setExtendStayBusy] = useState(false);

  // Guest Folio Drawer
  const [folioBooking, setFolioBooking] = useState<PmsBookingRecord | null>(null);
  const [newChargeLabel, setNewChargeLabel] = useState('');
  const [newChargeAmt, setNewChargeAmt] = useState('');
  const [newPayAmt, setNewPayAmt] = useState('');
  const [newPayMethod, setNewPayMethod] = useState<PmsPaymentEntry['method']>('UPI');
  const [newPayKind, setNewPayKind] = useState<'Payment' | 'Refund'>('Payment');
  const [newPayNote, setNewPayNote] = useState('');
  const [discountEditAmt, setDiscountEditAmt] = useState('');
  const [discountEditReason, setDiscountEditReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [extendHoldDate, setExtendHoldDate] = useState('');
  const [extendHoldTime, setExtendHoldTime] = useState('18:00');
  const [folioBusy, setFolioBusy] = useState(false);
  const [printPreviewBooking, setPrintPreviewBooking] = useState<PmsBookingRecord | null>(null);

  // Analytics date range & per-room search
  const [anaFrom, setAnaFrom] = useState('');
  const [anaTo, setAnaTo] = useState('');
  const [roomReportFilter, setRoomReportFilter] = useState('');

  // Ensure legacy localStorage PII keys are purged on mount
  useEffect(() => {
    try {
      window.localStorage.removeItem('sri_pms_rooms_local_v1');
      window.localStorage.removeItem('sri_pms_bookings_local_v1');
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  // Escape-to-close topmost open PMS modal or drawer
  useEffect(() => {
    const hasOpenOverlay = Boolean(
      printPreviewBooking ||
        extendStayModalBooking ||
        checkOutModalBooking ||
        checkInPromptBooking ||
        bookingModalOpen ||
        folioBooking ||
        selectedRoom
    );
    if (!hasOpenOverlay) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (printPreviewBooking) {
        setPrintPreviewBooking(null);
      } else if (extendStayModalBooking && !extendStayBusy) {
        setExtendStayModalBooking(null);
      } else if (checkOutModalBooking && !coBusy) {
        setCheckOutModalBooking(null);
      } else if (checkInPromptBooking && !checkInBusy) {
        setCheckInPromptBooking(null);
      } else if (bookingModalOpen && !savingBooking) {
        setBookingModalOpen(false);
      } else if (folioBooking && !folioBusy) {
        setFolioBooking(null);
        setConfirmCancel(false);
      } else if (selectedRoom && !savingRoom) {
        setSelectedRoom(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    bookingModalOpen,
    checkInBusy,
    checkInPromptBooking,
    coBusy,
    extendStayBusy,
    extendStayModalBooking,
    folioBooking,
    folioBusy,
    printPreviewBooking,
    savingBooking,
    savingRoom,
    selectedRoom,
    checkOutModalBooking,
  ]);

  // Firestore real-time subscriptions
  useEffect(() => {
    if (!isCloudAuthed) return;

    const unsubRooms = onSnapshot(
      query(collection(db, 'pms_rooms'), limit(60)),
      (snap) => {
        if (snap.empty) {
          setRoomsExistInCloud(false);
          setRooms(buildCanonical40Rooms(settings.defaultRoomTariff));
          return;
        }
        setRoomsExistInCloud(true);
        const list: PmsRoomRecord[] = [];
        snap.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as Omit<PmsRoomRecord, 'id'>) });
        });
        list.sort((a, b) => compareStringsAsc(a.roomNumber, b.roomNumber, true));
        setRooms(list);
      },
      (err) => setSyncError(err.message)
    );

    let unsubBookings = () => {};
    if (permissions.canManageBookings) {
      unsubBookings = onSnapshot(
        query(collection(db, 'pms_bookings'), limit(350)),
        (snap) => {
          const list: PmsBookingRecord[] = [];
          snap.forEach((docSnap) => {
            const raw = docSnap.data() as Record<string, unknown>;
            list.push({
              id: docSnap.id,
              ...(raw as Omit<PmsBookingRecord, 'id'>),
              createdAt: toIsoTimestampString(raw.createdAt),
              updatedAt: toIsoTimestampString(raw.updatedAt) || undefined,
              checkedInAt: toIsoTimestampString(raw.checkedInAt) || undefined,
              checkedOutAt: toIsoTimestampString(raw.checkedOutAt) || undefined,
              cancelledAt: toIsoTimestampString(raw.cancelledAt) || undefined,
            });
          });
          list.sort((a, b) => compareTimestampsDesc(a.createdAt, b.createdAt));
          setBookings(list);
          setFolioBooking((prev) => (prev ? list.find((b) => b.id === prev.id) || null : null));
        },
        (err) => setSyncError(err.message)
      );
    }

    return () => {
      unsubRooms();
      unsubBookings();
    };
  }, [isCloudAuthed, permissions.canManageBookings, settings.defaultRoomTariff]);

  // Fetch room operational history when Room Detail Drawer opens
  useEffect(() => {
    if (!selectedRoom || !isCloudAuthed || !permissions.canViewAuditLogs) {
      setRoomAuditHistory([]);
      return;
    }
    const q = query(
      collection(db, 'audit_logs'),
      where('entityId', '==', selectedRoom.id),
      limit(15)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const logs: AuditLogRecord[] = [];
        snap.forEach((d) => {
          const raw = d.data() as Record<string, unknown>;
          logs.push({
            id: d.id,
            ...(raw as Omit<AuditLogRecord, 'id'>),
            createdAt: toIsoTimestampString(raw.createdAt),
          });
        });
        logs.sort((a, b) => compareTimestampsDesc(a.createdAt, b.createdAt));
        setRoomAuditHistory(logs);
      },
      () => setRoomAuditHistory([])
    );
    return () => unsub();
  }, [isCloudAuthed, permissions.canViewAuditLogs, selectedRoom]);

  // Handle jump-to-booking from Enquiries Inbox or external deep-link
  useEffect(() => {
    if (!initialOpenBookingId || !permissions.canManageBookings || bookings.length === 0) return;
    const found = bookings.find((b) => b.id === initialOpenBookingId);
    if (found) {
      selectSubTab('bookings');
      setFolioBooking(found);
      onClearInitialBooking?.();
    }
  }, [bookings, initialOpenBookingId, onClearInitialBooking, permissions.canManageBookings]);

  // Handle prefill when converting from Enquiries Inbox (fallback path)
  useEffect(() => {
    if (!prefillEnquiry || !permissions.canManageBookings) return;
    const eligibility = getEnquiryPmsEligibility(prefillEnquiry);
    if (!eligibility.eligible) {
      setSyncError(eligibility.reason);
      selectSubTab('bookings');
      onClearPrefill();
      return;
    }

    const stableEnqPart = sanitizeFirestoreId(prefillEnquiry.id, 'enq').slice(0, 96);
    const stayPurposeLabel = resolveRoomStayPurpose(prefillEnquiry);

    setEditingBooking(null);
    setDraftBookingId(`bkg-enq-${stableEnqPart}`);
    setBRef(`PMS-${String(Date.now()).slice(-6)}`);
    setBKind('Room Stay');
    setBSource('Website Enquiry');
    setBGuestName(prefillEnquiry.fullName || '');
    setBGuestPhone(prefillEnquiry.mobileNumber || '');
    setBGuestEmail(prefillEnquiry.email || '');
    setBCheckIn(prefillEnquiry.checkInDate || '');
    setBCheckOut(prefillEnquiry.checkOutDate || '');
    setBRooms([]);
    setBRequestedRoomsHint(
      typeof prefillEnquiry.numberOfRooms === 'number' && prefillEnquiry.numberOfRooms >= 1
        ? prefillEnquiry.numberOfRooms
        : 1
    );
    setBAdults(
      typeof prefillEnquiry.adults === 'number' && prefillEnquiry.adults >= 1
        ? prefillEnquiry.adults
        : 1
    );
    setBChildren(
      typeof prefillEnquiry.children === 'number' && prefillEnquiry.children >= 0
        ? prefillEnquiry.children
        : 0
    );
    setBRate(settings.defaultRoomTariff || 2200);
    setBDiscount(0);
    setBExtraInitialAmt(0);
    setBExtraInitialLabel('Additional Charges');
    setBAdvance(0);
    setBStatus('Pending');
    setBHoldDate(prefillEnquiry.checkInDate || '');
    setBHoldTime('18:00');
    setBNotes(
      [
        `Stay Purpose: ${stayPurposeLabel}`,
        prefillEnquiry.specialRequests || prefillEnquiry.summary || '',
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 560)
    );
    setSourceEnquiryId(prefillEnquiry.id);
    setSourceEnquiryRef(prefillEnquiry.reference);
    setSyncError('');
    setBookingModalOpen(true);
    selectSubTab('bookings');
    onClearPrefill();
  }, [
    onClearPrefill,
    permissions.canManageBookings,
    prefillEnquiry,
    settings.defaultRoomTariff,
  ]);

  const handleInitializeRooms = async () => {
    setSyncError('');
    try {
      await initializeRoomsInFirestore(
        buildCanonical40Rooms(settings.defaultRoomTariff || 2200),
        actorEmail,
        actorRole
      );
      setActionNotice('Initialized all 40 canonical rooms (101–114, 201–213, 301–313) in Cloud PMS.');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Room initialization failed.');
    }
  };

  const handleSyncMissingRooms = async () => {
    setSyncError('');
    try {
      const added = await initializeMissingRoomsOnlyInFirestore({
        existingRooms: rooms,
        defaultTariff: settings.defaultRoomTariff || 2200,
        actorEmail,
        actorRole,
      });
      setActionNotice(
        added > 0
          ? `Added ${added} missing room(s) to restore full 40-room property inventory.`
          : 'All 40 canonical rooms are already present.'
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Syncing missing rooms failed.');
    }
  };

  const expiredHoldsCount = useMemo(
    () => bookings.filter((b) => isBookingHoldExpired(b)).length,
    [bookings]
  );

  const handleReleaseAllExpiredHolds = async () => {
    if (releasingExpired) return;
    setReleasingExpired(true);
    setSyncError('');
    try {
      const released = await releaseExpiredHoldsTransaction({
        bookings,
        allRooms: rooms,
        actorEmail,
        actorRole,
      });
      setActionNotice(
        released > 0
          ? `Released ${released} expired reservation hold(s) and freed assigned rooms.`
          : 'No expired reservation holds needed release.'
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to release expired holds.');
    } finally {
      setReleasingExpired(false);
    }
  };

  const roomSnapshotMap = useMemo(() => {
    const map = new Map<string, RoomOperationalSnapshot>();
    for (const room of rooms) {
      map.set(
        room.roomNumber,
        getRoomOperationalSnapshot({
          room,
          bookings,
          todayIso: todayKolkata,
          nowMinutesOfDay: kolkataParts.minutesOfDay,
          checkOutTime: settings.checkOutTime,
          nowMs: kolkataTickMs,
        })
      );
    }
    return map;
  }, [bookings, kolkataParts.minutesOfDay, kolkataTickMs, rooms, settings.checkOutTime, todayKolkata]);

  const busyRoomNumbersInRange = useMemo(() => {
    if (!availFrom || !availTo || availFrom >= availTo) return new Set<string>();
    const busy = new Set<string>();
    for (const b of bookings) {
      const interval = getBookingBlockedInterval(b, todayKolkata, kolkataTickMs);
      if (!interval) continue;
      if (availFrom < interval.checkOutDate && availTo > interval.checkInDate) {
        for (const rNo of b.roomNumbers) busy.add(rNo);
      }
    }
    return busy;
  }, [availFrom, availTo, bookings, kolkataTickMs, todayKolkata]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      const snap = roomSnapshotMap.get(r.roomNumber);
      const displayStatus = snap?.displayStatus || r.status;
      if (floorFilter !== 'all' && r.floor !== floorFilter) return false;
      if (roomStatusFilter === 'dirty') {
        if (r.housekeeping !== 'Needs Cleaning' && displayStatus !== 'Housekeeping') return false;
      } else if (roomStatusFilter === 'upcoming') {
        if (!snap || snap.upcomingReservations.length === 0) return false;
      } else if (roomStatusFilter === 'overdue') {
        if (!snap || !snap.isOverdueCheckout) return false;
      } else if (roomStatusFilter !== 'all' && displayStatus !== roomStatusFilter) {
        return false;
      }
      if (!q) return true;
      const stay = snap?.currentStay || snap?.arrivingToday || snap?.earliestNextReservation;
      const visibleGuest = snap?.currentStay?.guestName || snap?.arrivingToday?.guestName || '';
      return (
        r.roomNumber.toLowerCase().includes(q) ||
        (!permissions.isHousekeepingOnly &&
          (visibleGuest.toLowerCase().includes(q) ||
            (stay?.reference || '').toLowerCase().includes(q)))
      );
    });
  }, [floorFilter, permissions.isHousekeepingOnly, roomSearch, roomSnapshotMap, roomStatusFilter, rooms]);

  const roomStats = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    let housekeeping = 0;
    let maintenance = 0;
    let upcomingReservedRooms = 0;
    let overdueCount = 0;
    let conflictCount = 0;

    for (const r of rooms) {
      const snap = roomSnapshotMap.get(r.roomNumber);
      const displayStatus = snap?.displayStatus || r.status;
      if (displayStatus === 'Available') available += 1;
      else if (displayStatus === 'Occupied') occupied += 1;
      else if (displayStatus === 'Reserved') reserved += 1;
      else if (displayStatus === 'Maintenance') maintenance += 1;
      if (displayStatus === 'Housekeeping' || r.housekeeping === 'Needs Cleaning') {
        housekeeping += 1;
      }
      if (snap && snap.upcomingReservations.length > 0) upcomingReservedRooms += 1;
      if (snap?.isOverdueCheckout) overdueCount += 1;
      if (snap?.overdueConflictWithUpcoming) conflictCount += 1;
    }

    return {
      total: rooms.length,
      available,
      occupied,
      reserved,
      housekeeping,
      maintenance,
      upcomingReservedRooms,
      overdueCount,
      conflictCount,
    };
  }, [roomSnapshotMap, rooms]);

  const openRoomDrawer = (room: PmsRoomRecord) => {
    setSelectedRoom(room);
    setRoomStatusEdit(room.status);
    setRoomHkEdit(room.housekeeping);
    setRoomTariffEdit(room.tariff);
    setRoomNotesEdit(room.notes || '');
    setHistoryPageLimit(5);
    setSyncError('');
  };

  const handleSaveRoom = async () => {
    if (!selectedRoom || savingRoom) return;
    setSavingRoom(true);
    setSyncError('');
    try {
      const { releasedBookingRefs } = await updateRoomOperationalState({
        room: selectedRoom,
        nextStatus: roomStatusEdit,
        nextHousekeeping: roomHkEdit,
        nextTariff: permissions.isHousekeepingOnly ? selectedRoom.tariff : roomTariffEdit,
        nextNotes: roomNotesEdit,
        activeBookings: bookings,
        pendingReleaseBookings: bookings,
        actorEmail,
        actorRole,
      });
      setActionNotice(
        releasedBookingRefs.length > 0
          ? `Updated Room ${selectedRoom.roomNumber} and released early check-out inventory (${releasedBookingRefs.join(', ')}).`
          : `Updated Room ${selectedRoom.roomNumber}.`
      );
      setSelectedRoom(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Room update failed.');
    } finally {
      setSavingRoom(false);
    }
  };

  const handleQuickHousekeeping = async (
    room: PmsRoomRecord,
    nextHk: PmsHousekeepingStatus
  ) => {
    if (hkBusyRoomId) return;
    setHkBusyRoomId(room.id);
    setSyncError('');
    try {
      const nextStatus: PmsRoomStatus =
        room.status === 'Occupied' || room.status === 'Reserved' || room.status === 'Maintenance'
          ? room.status
          : nextHk === 'Clean'
            ? 'Available'
            : 'Housekeeping';

      const { releasedBookingRefs } = await updateRoomOperationalState({
        room,
        nextStatus,
        nextHousekeeping: nextHk,
        nextTariff: room.tariff,
        nextNotes: room.notes || '',
        activeBookings: bookings,
        pendingReleaseBookings: bookings,
        actorEmail,
        actorRole,
      });
      const waitingForAuth =
        nextHk === 'Clean' &&
        actorRole === 'housekeeping' &&
        bookings.some(
          (b) =>
            b.roomNumbers.includes(room.roomNumber) &&
            b.status === 'Checked Out' &&
            b.earlyCheckOutPendingRelease === true &&
            b.earlyCheckOutReleasedRemaining === false
        );
      setActionNotice(
        releasedBookingRefs.length > 0
          ? `Room ${room.roomNumber} marked Clean & released early check-out inventory (${releasedBookingRefs.join(', ')}).`
          : waitingForAuth
            ? `Room ${room.roomNumber} marked Clean. Pending early check-out release awaits Reception/Manager confirmation.`
            : `Room ${room.roomNumber} marked "${nextHk}".`
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Housekeeping update failed.');
    } finally {
      setHkBusyRoomId(null);
    }
  };

  const openNewBookingModal = (
    preselectRoomNo?: string,
    preselectCheckIn?: string,
    preselectCheckOut?: string
  ) => {
    const startIso = preselectCheckIn || todayKolkata;
    const endIso =
      preselectCheckOut && preselectCheckOut > startIso
        ? preselectCheckOut
        : addKolkataDaysIso(1, startIso, kolkataTickMs);

    setEditingBooking(null);
    setDraftBookingId(`bkg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    setBRef(`PMS-${String(Date.now()).slice(-6)}`);
    setBKind('Room Stay');
    setBSource('Walk-In');
    setBGuestName('');
    setBGuestPhone('');
    setBGuestEmail('');
    setBCheckIn(startIso);
    setBCheckOut(endIso);
    setBRooms(preselectRoomNo ? [preselectRoomNo] : []);
    setBRequestedRoomsHint(1);
    setBAdults(2);
    setBChildren(0);
    setBRate(settings.defaultRoomTariff || 2200);
    setBDiscount(0);
    setBExtraInitialAmt(0);
    setBExtraInitialLabel('Additional Charges');
    setBAdvance(0);
    setBStatus(startIso === todayKolkata ? 'Reserved' : 'Confirmed');
    setBHoldDate(startIso);
    setBHoldTime('18:00');
    setBNotes('');
    setSourceEnquiryId(undefined);
    setSourceEnquiryRef(undefined);
    setSyncError('');
    setBookingModalOpen(true);
  };

  const openEditBookingModal = (booking: PmsBookingRecord) => {
    setEditingBooking(booking);
    setDraftBookingId(booking.id);
    setBRef(booking.reference);
    setBKind(booking.bookingKind);
    setBSource(booking.bookingSource || 'Walk-In');
    setBGuestName(booking.guestName);
    setBGuestPhone(booking.guestPhone);
    setBGuestEmail(booking.guestEmail || '');
    setBCheckIn(booking.checkInDate);
    setBCheckOut(booking.checkOutDate);
    setBRooms([...booking.roomNumbers]);
    setBRequestedRoomsHint(Math.max(1, booking.roomNumbers.length || 1));
    setBAdults(booking.adults ?? booking.guestsCount ?? 2);
    setBChildren(booking.children ?? 0);
    setBRate(booking.nightlyRate);
    setBDiscount(booking.discountAmount || 0);
    setBExtraInitialAmt(0);
    setBExtraInitialLabel('Additional Charges');
    setBAdvance(booking.advanceAmount || 0);
    setBStatus(booking.status);
    setBHoldDate(booking.holdUntilDate || '');
    setBHoldTime(booking.holdUntilTime || '18:00');
    setBNotes(booking.notes || '');
    setSourceEnquiryId(booking.sourceEnquiryId);
    setSourceEnquiryRef(booking.sourceEnquiryRef);
    setSyncError('');
    setBookingModalOpen(true);
  };

  const modalRoomAvailabilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getRoomAvailability>>();
    if (!bookingModalOpen || !bCheckIn || !bCheckOut || bCheckOut <= bCheckIn) return map;
    for (const room of rooms) {
      map.set(
        room.roomNumber,
        getRoomAvailability({
          room,
          bookings,
          checkIn: bCheckIn,
          checkOut: bCheckOut,
          asOf: todayKolkata,
          nowMs: kolkataTickMs,
          excludeBookingId: editingBooking?.id,
        })
      );
    }
    return map;
  }, [bCheckIn, bCheckOut, bookingModalOpen, bookings, editingBooking?.id, kolkataTickMs, rooms, todayKolkata]);

  // Revalidate selected rooms when dates change — keep guest inputs intact, drop only newly invalid rooms
  useEffect(() => {
    if (!bookingModalOpen || bRooms.length === 0 || !isActiveOccupancyStatus(bStatus)) return;
    if (!bCheckIn || !bCheckOut || bCheckOut <= bCheckIn) return;
    const removed: string[] = [];
    const kept = bRooms.filter((rNo) => {
      const avail = modalRoomAvailabilityMap.get(rNo);
      if (avail && !avail.availableForRequestedDates) {
        removed.push(`Room ${rNo} (${avail.availabilityReason})`);
        return false;
      }
      return true;
    });
    if (removed.length > 0) {
      setBRooms(kept);
      setBDateRevalidationNotice(
        `Removed unavailable room(s) for ${bCheckIn} → ${bCheckOut}: ${removed.join('; ')}`
      );
    }
  }, [bCheckIn, bCheckOut, bRooms, bStatus, bookingModalOpen, modalRoomAvailabilityMap]);

  const modalConflicts = useMemo(() => {
    if (!bookingModalOpen || bRooms.length === 0 || !isActiveOccupancyStatus(bStatus)) return [];
    return findRoomConflicts({
      rooms,
      bookings,
      requestedRooms: bRooms,
      checkInDate: bCheckIn,
      checkOutDate: bCheckOut,
      excludeBookingId: editingBooking?.id,
    });
  }, [bCheckIn, bCheckOut, bRooms, bStatus, bookingModalOpen, bookings, editingBooking?.id, rooms]);

  const suggestedReplacementRooms = useMemo(() => {
    if (!bookingModalOpen) return [];
    const preferredFloors = bRooms
      .map((rNo) => rooms.find((r) => r.roomNumber === rNo)?.floor || Number(rNo[0]) || 1)
      .filter((f) => f >= 1 && f <= 3);
    return findAvailableRoomsForDates({
      rooms,
      bookings,
      checkInDate: bCheckIn,
      checkOutDate: bCheckOut,
      preferredFloors,
      excludeBookingId: editingBooking?.id,
    }).filter((r) => !bRooms.includes(r.roomNumber));
  }, [bCheckIn, bCheckOut, bRooms, bookingModalOpen, bookings, editingBooking?.id, rooms]);

  const modalPreviewFinancials = useMemo(() => {
    const baseExtraCharges = editingBooking?.extraCharges || [];
    const combinedExtras: PmsExtraCharge[] =
      !editingBooking && bExtraInitialAmt > 0
        ? [
            {
              id: 'init-extra',
              label: bExtraInitialLabel.trim() || 'Additional Charges',
              amount: bExtraInitialAmt,
              addedBy: actorEmail,
              addedAt: new Date().toISOString(),
            },
          ]
        : baseExtraCharges;

    return computeBookingFinancials({
      checkInDate: bCheckIn,
      checkOutDate: bCheckOut,
      roomCount: Math.max(1, bRooms.length || bRequestedRoomsHint || 1),
      nightlyRate: bRate,
      extraCharges: combinedExtras,
      extraChargesAmountOverride: editingBooking?.extraChargesAmount || bExtraInitialAmt,
      discountAmount: bDiscount,
      payments: editingBooking
        ? editingBooking.payments
        : bAdvance > 0
          ? [
              {
                id: 'adv',
                amount: bAdvance,
                method: bAdvanceMethod,
                kind: 'Payment',
                recordedBy: actorEmail,
                recordedAt: new Date().toISOString(),
              },
            ]
          : [],
      paidAmountOverride: editingBooking ? editingBooking.paidAmount : bAdvance,
    });
  }, [
    actorEmail,
    bAdvance,
    bAdvanceMethod,
    bCheckIn,
    bCheckOut,
    bDiscount,
    bExtraInitialAmt,
    bExtraInitialLabel,
    bRate,
    bRequestedRoomsHint,
    bRooms.length,
    editingBooking,
  ]);

  const handleSaveBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (savingBooking) return;
    setSyncError('');

    if (bGuestName.trim().length < 2) {
      setSyncError('Guest name must be at least 2 characters.');
      return;
    }
    if (bGuestPhone.trim().length < 6) {
      setSyncError('Enter a valid guest phone number.');
      return;
    }
    if (bCheckOut <= bCheckIn) {
      setSyncError('Check-out date must be after check-in date.');
      return;
    }
    if (modalConflicts.length > 0) {
      setSyncError(modalConflicts[0]);
      return;
    }

    setSavingBooking(true);
    try {
      const id =
        editingBooking?.id ||
        draftBookingId ||
        (sourceEnquiryId
          ? `bkg-enq-${sanitizeFirestoreId(sourceEnquiryId, 'enq').slice(0, 96)}`
          : `bkg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      if (!draftBookingId && !editingBooking) {
        setDraftBookingId(id);
      }
      const reference = (bRef.trim() || editingBooking?.reference || `PMS-${String(Date.now()).slice(-6)}`).slice(0, 40);

      const initialPayments: PmsPaymentEntry[] = editingBooking?.payments
        ? editingBooking.payments
        : bAdvance > 0
          ? [
              {
                id: `pay-${Date.now()}`,
                amount: bAdvance,
                method: bAdvanceMethod,
                kind: 'Payment',
                note: 'Advance at booking creation',
                recordedBy: actorEmail,
                recordedAt: new Date().toISOString(),
              },
            ]
          : [];

      const initialExtras: PmsExtraCharge[] = editingBooking?.extraCharges
        ? editingBooking.extraCharges
        : bExtraInitialAmt > 0
          ? [
              {
                id: `chg-${Date.now()}`,
                label: bExtraInitialLabel.trim() || 'Additional Charges',
                amount: bExtraInitialAmt,
                addedBy: actorEmail,
                addedAt: new Date().toISOString(),
              },
            ]
          : [];

      const calc = computeBookingFinancials({
        checkInDate: bCheckIn,
        checkOutDate: bCheckOut,
        roomCount: Math.max(1, bRooms.length || 1),
        nightlyRate: bRate,
        extraCharges: initialExtras,
        discountAmount: bDiscount,
        payments: initialPayments,
      });

      const record: PmsBookingRecord = {
        id,
        reference,
        bookingKind: bKind,
        bookingSource: bSource,
        guestName: bGuestName.trim(),
        guestPhone: bGuestPhone.trim(),
        guestEmail: bGuestEmail.trim(),
        roomNumbers: bRooms,
        checkInDate: bCheckIn,
        checkOutDate: bCheckOut,
        guestsCount: Math.max(1, bAdults + bChildren),
        adults: Math.max(1, bAdults),
        children: Math.max(0, bChildren),
        nights: calc.nights,
        nightlyRate: calc.nightlyRate,
        baseAmount: calc.baseAmount,
        extraChargesAmount: calc.extraChargesAmount,
        discountAmount: calc.discountAmount,
        totalAmount: calc.totalAmount,
        advanceAmount: editingBooking ? editingBooking.advanceAmount : bAdvance,
        paidAmount: calc.paidAmount,
        balanceAmount: calc.balanceAmount,
        paymentStatus: calc.paymentStatus,
        payments: initialPayments,
        extraCharges: initialExtras,
        status: bStatus,
        holdUntilDate:
          bStatus === 'Reserved' || bStatus === 'Pending' ? bHoldDate : '',
        holdUntilTime:
          bStatus === 'Reserved' || bStatus === 'Pending' ? bHoldTime : '',
        ...(sourceEnquiryId ? { sourceEnquiryId } : {}),
        ...(sourceEnquiryRef ? { sourceEnquiryRef } : {}),
        notes: bNotes.trim().slice(0, 600),
      };

      await saveBookingTransaction({
        booking: record,
        existingBooking: editingBooking,
        allRooms: rooms,
        allBookings: bookings,
        actorEmail,
        actorRole,
        sourceEnquiryId: editingBooking ? undefined : sourceEnquiryId,
      });

      setActionNotice(
        sourceEnquiryRef && !editingBooking
          ? `Converted enquiry ${sourceEnquiryRef} into PMS booking ${reference} for ${record.guestName}.`
          : `Saved booking ${reference} for ${record.guestName}.`
      );
      setBookingModalOpen(false);
    } catch (err) {
      setSyncError(formatStaffPmsError(err));
    } finally {
      setSavingBooking(false);
    }
  };

  const initiateCheckIn = async (booking: PmsBookingRecord) => {
    setSyncError('');
    const dirtyAssigned = booking.roomNumbers.some((rNo) => {
      const roomDoc = rooms.find((r) => r.roomNumber === rNo);
      return roomDoc?.housekeeping === 'Needs Cleaning';
    });
    if (dirtyAssigned) {
      setCheckInPromptBooking(booking);
      return;
    }
    setCheckInBusy(true);
    try {
      await checkInBookingTransaction({
        booking,
        allRooms: rooms,
        actorEmail,
        actorRole,
      });
      setActionNotice(`Checked in ${booking.guestName} (${booking.reference}).`);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setCheckInBusy(false);
    }
  };

  const confirmDirtyCheckInOverride = async (markCleanFirst: boolean) => {
    if (!checkInPromptBooking || checkInBusy) return;
    setCheckInBusy(true);
    setSyncError('');
    try {
      if (markCleanFirst) {
        for (const rNo of checkInPromptBooking.roomNumbers) {
          const roomDoc = rooms.find((r) => r.roomNumber === rNo);
          if (roomDoc && roomDoc.housekeeping !== 'Clean') {
            await updateRoomOperationalState({
              room: roomDoc,
              nextStatus: roomDoc.status === 'Housekeeping' ? 'Reserved' : roomDoc.status,
              nextHousekeeping: 'Clean',
              activeBookings: bookings,
              actorEmail,
              actorRole,
            });
          }
        }
      }
      await checkInBookingTransaction({
        booking: checkInPromptBooking,
        allRooms: rooms,
        allowDirtyOverride: !markCleanFirst,
        actorEmail,
        actorRole,
      });
      setActionNotice(
        `Checked in ${checkInPromptBooking.guestName} (${checkInPromptBooking.reference}).`
      );
      setCheckInPromptBooking(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Check-in override failed.');
    } finally {
      setCheckInBusy(false);
    }
  };

  const openCheckOutModal = (booking: PmsBookingRecord) => {
    setCheckOutModalBooking(booking);
    setCoFinalPayAmt(booking.balanceAmount || 0);
    setCoFinalPayMethod('UPI');
    setCoFinalPayNote('Final settlement on check-out');
    setCoReleaseRemainingDates(true);
    setCoReleaseImmediately(false);
    setCoEarlyReason('Guest departed early');
    setCoEarlyNotes('');
    setCoRetainedReason('');
    setSyncError('');
  };

  const confirmCheckOut = async () => {
    if (!checkOutModalBooking || coBusy) return;
    const isEarly = todayKolkata < checkOutModalBooking.checkOutDate;
    if (isEarly && !coReleaseRemainingDates && !coRetainedReason.trim()) {
      setSyncError('Please enter a reason for retaining remaining nights on early check-out.');
      return;
    }
    setCoBusy(true);
    setSyncError('');
    try {
      const payAmount = Math.max(0, Number(coFinalPayAmt) || 0);
      const finalPayment: PmsPaymentEntry | null =
        payAmount > 0
          ? {
              id: `pay-${Date.now()}`,
              amount: payAmount,
              method: coFinalPayMethod,
              kind: 'Payment',
              note: coFinalPayNote.trim() || 'Final checkout settlement',
              recordedBy: actorEmail,
              recordedAt: new Date().toISOString(),
            }
          : null;

      await checkOutBookingTransaction({
        booking: checkOutModalBooking,
        allRooms: rooms,
        finalPayment,
        releaseRemainingDates: coReleaseRemainingDates,
        releaseImmediately: coReleaseRemainingDates && coReleaseImmediately,
        earlyCheckOutReason: isEarly ? coEarlyReason.trim() : undefined,
        earlyCheckOutNotes: isEarly ? coEarlyNotes.trim() : undefined,
        inventoryRetainedReason: isEarly && !coReleaseRemainingDates ? coRetainedReason.trim() : undefined,
        actorEmail,
        actorRole,
      });

      const outcomeNote = !isEarly
        ? 'and routed room(s) to Housekeeping.'
        : !coReleaseRemainingDates
          ? 'and retained remaining nights in inventory (reason logged).'
          : coReleaseImmediately
            ? 'and released remaining nights immediately into sellable inventory.'
            : 'and queued remaining nights to release automatically once Housekeeping marks the room Clean.';

      setActionNotice(
        `Checked out ${checkOutModalBooking.guestName} (${checkOutModalBooking.reference}) ${outcomeNote}`
      );
      setCheckOutModalBooking(null);
      setFolioBooking(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Check-out failed.');
    } finally {
      setCoBusy(false);
    }
  };

  const openMoveRoomModal = (booking: PmsBookingRecord) => {
    setMoveRoomBooking(booking);
    setMoveFromRoom(booking.roomNumbers[0] || '');
    setMoveToRoom('');
    setMoveReason('');
    setSyncError('');
  };

  const confirmMoveRoom = async () => {
    if (!moveRoomBooking || !moveFromRoom || !moveToRoom || moveBusy) return;
    setMoveBusy(true);
    setSyncError('');
    try {
      await moveRoomTransaction({
        booking: moveRoomBooking,
        fromRoomNumber: moveFromRoom,
        toRoomNumber: moveToRoom,
        reason: moveReason.trim() || 'Guest room move / reassignment',
        allRooms: rooms,
        allBookings: bookings,
        actorEmail,
        actorRole,
      });
      setActionNotice(
        `Moved ${moveRoomBooking.guestName} (${moveRoomBooking.reference}) from Room ${moveFromRoom} to Room ${moveToRoom}. Room ${moveFromRoom} is now Needs Cleaning.`
      );
      setMoveRoomBooking(null);
      setFolioBooking(null);
    } catch (err) {
      setSyncError(formatStaffPmsError(err, 'Room move failed.'));
    } finally {
      setMoveBusy(false);
    }
  };

  const confirmNoShow = async () => {
    if (!noShowBooking || noShowBusy) return;
    setNoShowBusy(true);
    setSyncError('');
    try {
      await markNoShowTransaction({
        booking: noShowBooking,
        allRooms: rooms,
        reason: noShowReason.trim() || 'Guest did not arrive (No-Show)',
        actorEmail,
        actorRole,
      });
      setActionNotice(
        `Marked ${noShowBooking.guestName} (${noShowBooking.reference}) as No-Show and released reserved room lock(s).`
      );
      setNoShowBooking(null);
      setFolioBooking(null);
    } catch (err) {
      setSyncError(formatStaffPmsError(err, 'Failed to mark reservation No-Show.'));
    } finally {
      setNoShowBusy(false);
    }
  };

  const openReconciliationDryRun = () => {
    const found = detectInventoryDiscrepancies({
      rooms,
      bookings,
      todayIso: todayKolkata,
      nowMs: kolkataTickMs,
    });
    setReconItems(found);
    setReconSelectedIds([]);
    setReconResult('');
    setReconOpen(true);
  };

  const handleApplyReconciliation = async () => {
    if (reconRunning || reconSelectedIds.length === 0) return;
    const selected = reconItems.filter(
      (item) => reconSelectedIds.includes(item.id) && item.actionType !== 'manual_review'
    );
    if (selected.length === 0) return;
    setReconRunning(true);
    setReconResult('');
    setSyncError('');
    try {
      const res = await applyReconciliationFixesTransaction({
        discrepancies: selected,
        allRooms: rooms,
        allBookings: bookings,
        actorEmail,
        actorRole,
      });
      const summary = `Applied ${res.appliedCount} fix(es)${res.skippedCount ? `, skipped ${res.skippedCount}` : ''}${res.errors.length ? `. Errors: ${res.errors.join(' | ')}` : '.'}`;
      setReconResult(summary);
      setReconSelectedIds([]);
      const remaining = detectInventoryDiscrepancies({
        rooms,
        bookings,
        todayIso: todayKolkata,
        nowMs: Date.now(),
      });
      setReconItems(remaining);
      setActionNotice(`PMS Inventory Reconciliation: ${summary}`);
    } catch (err) {
      setSyncError(formatStaffPmsError(err, 'Failed to apply reconciliation fixes.'));
    } finally {
      setReconRunning(false);
    }
  };

  const openExtendStayModal = (booking: PmsBookingRecord) => {
    setExtendStayModalBooking(booking);
    setExtendStayNewDate(addKolkataDaysIso(1, booking.checkOutDate, kolkataTickMs));
    setSyncError('');
  };

  const confirmExtendStay = async () => {
    if (!extendStayModalBooking || extendStayBusy) return;
    setExtendStayBusy(true);
    setSyncError('');
    try {
      const updated = await extendStayTransaction({
        booking: extendStayModalBooking,
        nextCheckOutDate: extendStayNewDate,
        allRooms: rooms,
        allBookings: bookings,
        actorEmail,
        actorRole,
      });
      setActionNotice(
        `Extended stay ${updated.reference} through ${updated.checkOutDate} (Total ₹${updated.totalAmount.toLocaleString('en-IN')}).`
      );
      if (folioBooking?.id === updated.id) {
        setFolioBooking(updated);
      }
      setExtendStayModalBooking(null);
    } catch (err) {
      setSyncError(formatStaffPmsError(err, 'Failed to extend stay dates.'));
    } finally {
      setExtendStayBusy(false);
    }
  };

  const handleReleaseEarlyCheckoutDates = async (booking: PmsBookingRecord) => {
    if (releasingEarlyId) return;
    setReleasingEarlyId(booking.id);
    setSyncError('');
    try {
      await releaseEarlyCheckoutRemainingDatesTransaction({
        booking,
        allRooms: rooms,
        actorEmail,
        actorRole,
      });
      setActionNotice(
        `Released remaining early check-out dates for booking ${booking.reference} into sellable inventory.`
      );
    } catch (err) {
      setSyncError(formatStaffPmsError(err, 'Could not release early check-out remaining dates.'));
    } finally {
      setReleasingEarlyId(null);
    }
  };

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (bookingStatusFilter === 'active') {
        if (!isActiveOccupancyStatus(b.status)) return false;
      } else if (bookingStatusFilter !== 'all' && b.status !== bookingStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        b.reference.toLowerCase().includes(q) ||
        b.guestName.toLowerCase().includes(q) ||
        b.guestPhone.toLowerCase().includes(q) ||
        b.roomNumbers.join(',').toLowerCase().includes(q)
      );
    });
  }, [bookingSearch, bookingStatusFilter, bookings]);

  const analytics = useMemo(
    () =>
      computeFinancialAnalytics(
        bookings,
        rooms,
        anaFrom || undefined,
        anaTo || undefined,
        kolkataTickMs
      ),
    [anaFrom, anaTo, bookings, kolkataTickMs, rooms]
  );

  const filteredPerRoomReport = useMemo(() => {
    const q = roomReportFilter.trim().toLowerCase();
    return analytics.perRoom.filter((r) => !q || r.roomNumber.includes(q));
  }, [analytics.perRoom, roomReportFilter]);

  const checkInQueue = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'Pending' || b.status === 'Reserved' || b.status === 'Confirmed')
        .sort((a, b) => compareStringsAsc(a.checkInDate, b.checkInDate)),
    [bookings]
  );

  const checkOutQueue = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'Checked In')
        .sort((a, b) => compareStringsAsc(a.checkOutDate, b.checkOutDate)),
    [bookings]
  );

  const guestDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        guestName: string;
        guestPhone: string;
        guestEmail: string;
        staysCount: number;
        activeCount: number;
        totalBilled: number;
        totalPaid: number;
        totalBalance: number;
        latestBooking: PmsBookingRecord;
      }
    >();

    for (const b of bookings) {
      const normalizedPhone = b.guestPhone.replace(/\D/g, '').slice(-10);
      const key = normalizedPhone || b.guestName.trim().toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          guestName: b.guestName,
          guestPhone: b.guestPhone,
          guestEmail: b.guestEmail || '',
          staysCount: 1,
          activeCount: isActiveOccupancyStatus(b.status) ? 1 : 0,
          totalBilled: b.status === 'Cancelled' ? 0 : b.totalAmount,
          totalPaid: b.paidAmount,
          totalBalance: b.status === 'Cancelled' ? 0 : b.balanceAmount,
          latestBooking: b,
        });
      } else {
        existing.staysCount += 1;
        if (isActiveOccupancyStatus(b.status)) existing.activeCount += 1;
        if (b.status !== 'Cancelled') {
          existing.totalBilled += b.totalAmount;
          existing.totalBalance += b.balanceAmount;
        }
        existing.totalPaid += b.paidAmount;
        if (!existing.guestEmail && b.guestEmail) existing.guestEmail = b.guestEmail;
        if (compareStringsAsc(b.checkInDate, existing.latestBooking.checkInDate) > 0) {
          existing.latestBooking = b;
        }
      }
    }

    const q = guestSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (g) =>
          !q ||
          g.guestName.toLowerCase().includes(q) ||
          g.guestPhone.toLowerCase().includes(q) ||
          g.guestEmail.toLowerCase().includes(q)
      )
      .sort((a, b) =>
        compareStringsAsc(b.latestBooking.checkInDate, a.latestBooking.checkInDate)
      );
  }, [bookings, guestSearch]);

  const folioPaymentsList = useMemo(() => {
    return bookings
      .filter((b) => b.status !== 'Cancelled')
      .filter((b) => paymentStatusFilter === 'all' || b.paymentStatus === paymentStatusFilter);
  }, [bookings, paymentStatusFilter]);

  const housekeepingRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (hkFloorFilter !== 'all' && r.floor !== hkFloorFilter) return false;
      if (hkStateFilter !== 'all' && r.housekeeping !== hkStateFilter) return false;
      return true;
    });
  }, [hkFloorFilter, hkStateFilter, rooms]);

  const selectedRoomSnapshot = useMemo(() => {
    if (!selectedRoom) return null;
    return (
      roomSnapshotMap.get(selectedRoom.roomNumber) ||
      getRoomOperationalSnapshot({
        room: selectedRoom,
        bookings,
        todayIso: todayKolkata,
        nowMinutesOfDay: kolkataParts.minutesOfDay,
        checkOutTime: settings.checkOutTime,
        nowMs: kolkataTickMs,
      })
    );
  }, [
    bookings,
    kolkataParts.minutesOfDay,
    kolkataTickMs,
    roomSnapshotMap,
    selectedRoom,
    settings.checkOutTime,
    todayKolkata,
  ]);

  const selectedRoomAllBookings = useMemo(() => {
    if (!selectedRoom) return [];
    return bookings.filter((b) => b.roomNumbers.includes(selectedRoom.roomNumber));
  }, [bookings, selectedRoom]);

  const selectedRoomTimelineDays = useMemo(() => {
    if (!selectedRoom || !selectedRoomSnapshot) return [];
    return buildRoomTimelineDays({
      snapshot: selectedRoomSnapshot,
      roomBookings: selectedRoomAllBookings,
      startDateIso: addKolkataDaysIso(-3, todayKolkata, kolkataTickMs),
      daysCount: 21,
      todayIso: todayKolkata,
    });
  }, [
    kolkataTickMs,
    selectedRoom,
    selectedRoomAllBookings,
    selectedRoomSnapshot,
    todayKolkata,
  ]);

  const exportBookingsCsv = () => {
    if (!permissions.canExportCsv) return;
    const headers = [
      'Reference',
      'Status',
      'Kind',
      'Guest Name',
      'Phone',
      'Rooms',
      'Check In',
      'Check Out',
      'Nights',
      'Total INR',
      'Paid INR',
      'Balance INR',
      'Payment Status',
    ];
    const rows = filteredBookings.map((b) => [
      b.reference,
      b.status,
      b.bookingKind,
      b.guestName,
      b.guestPhone,
      b.roomNumbers.join(' / '),
      b.checkInDate,
      b.checkOutDate,
      String(b.nights),
      String(b.totalAmount),
      String(b.paidAmount),
      String(b.balanceAmount),
      b.paymentStatus,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sri-pms-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPerRoomCsv = () => {
    if (!permissions.canExportCsv) return;
    const headers = [
      'Room',
      'Floor',
      'Booked Value INR',
      'Current Stay INR',
      'Realized Revenue INR',
      'Collected INR',
      'Pending INR',
      'Completed Stays',
      'Active Stays',
    ];
    const rows = analytics.perRoom.map((r) => [
      r.roomNumber,
      String(r.floor),
      String(Math.round(r.bookedValue)),
      String(Math.round(r.currentStayAmount)),
      String(Math.round(r.realizedRevenue)),
      String(Math.round(r.collectedAmount)),
      String(Math.round(r.pendingBalance)),
      String(r.completedStays),
      String(r.activeBookingsCount),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sri-pms-room-revenue-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {!isCloudAuthed && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            Google Cloud Auth is required to load live PMS rooms, prevent overlapping reservations,
            and process guest check-ins/check-outs.
          </span>
        </div>
      )}

      {syncError && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">{syncError}</div>
      )}
      {actionNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Top Sub-Navigation & Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#202D29]/12 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PMS_NAV_ITEMS.filter((item) => isSubViewPermitted(item.slug)).map((item) => {
            const active = subTab === item.slug;
            const badge =
              item.slug === 'rooms'
                ? roomStats.total
                : item.slug === 'bookings'
                  ? bookings.length
                  : item.slug === 'check-in'
                    ? checkInQueue.length
                    : item.slug === 'check-out'
                      ? checkOutQueue.length
                      : item.slug === 'housekeeping'
                        ? roomStats.housekeeping
                        : null;
            return (
              <button
                key={item.slug}
                type="button"
                onClick={() => selectSubTab(item.slug)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#202D29] text-[#FCFAF6]'
                    : 'bg-white border border-[#202D29]/15 text-[#202D29] hover:border-[#A88A5C]'
                }`}
              >
                <span>{item.label}</span>
                {badge !== null && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] tabular-nums ${
                      active ? 'bg-[#FCFAF6]/15 text-[#FCFAF6]' : 'bg-[#F6F4EF] text-[#525852]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!roomsExistInCloud && isCloudAuthed && permissions.canManageBookings && (
            <button
              type="button"
              onClick={() => void handleInitializeRooms()}
              className="min-h-[40px] px-3.5 bg-[#A88A5C] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Initialize 40 Cloud Rooms</span>
            </button>
          )}

          {roomsExistInCloud &&
            rooms.length < 40 &&
            isCloudAuthed &&
            permissions.canManageBookings && (
              <button
                type="button"
                onClick={() => void handleSyncMissingRooms()}
                className="min-h-[40px] px-3.5 bg-[#A88A5C] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Missing Rooms ({40 - rooms.length})</span>
              </button>
            )}

          {expiredHoldsCount > 0 && permissions.canManageBookings && (
            <button
              type="button"
              disabled={releasingExpired}
              onClick={() => void handleReleaseAllExpiredHolds()}
              className="min-h-[40px] px-3.5 bg-amber-100 border border-amber-300 text-amber-950 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {releasingExpired
                  ? 'Releasing...'
                  : `Release Expired Holds (${expiredHoldsCount})`}
              </span>
            </button>
          )}

          {permissions.canManageBookings && (
            <button
              type="button"
              onClick={() => openNewBookingModal()}
              className="min-h-[40px] px-4 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Booking</span>
            </button>
          )}
        </div>
      </div>

      {/* UNAUTHORIZED PMS SUB-VIEW GUARD */}
      {!isSubViewPermitted(subTab) && (
        <div className="bg-white border border-red-200 p-6 space-y-3 text-xs">
          <p className="font-display text-lg text-[#202D29]">
            Restricted PMS Section for {permissions.roleLabel}
          </p>
          <p className="text-[#525852]">
            Your assigned staff permissions do not allow opening this PMS workspace.
          </p>
          <button
            type="button"
            onClick={() =>
              selectSubTab(permissions.isHousekeepingOnly ? 'housekeeping' : 'rooms')
            }
            className="px-4 min-h-[38px] bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
          >
            Open Permitted Room Workspace
          </button>
        </div>
      )}

      {/* SUBTAB 1: 40-ROOM BOARD */}
      {subTab === 'rooms' && permissions.canViewRooms && (
        <div className="space-y-4">
          {/* Status Summary + Date-Range Availability Checker */}
          <div className="bg-white border border-[#202D29]/12 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 tabular-nums">
                  {roomStats.available} Available
                </span>
                <span className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] tabular-nums">
                  {roomStats.occupied} Occupied (Checked In)
                </span>
                <span className="px-2.5 py-1 bg-amber-50 border border-amber-300 tabular-nums">
                  {roomStats.reserved} Arriving Today
                </span>
                <span className="px-2.5 py-1 bg-sky-50 border border-sky-200 tabular-nums">
                  {roomStats.housekeeping} Housekeeping
                </span>
                <span className="px-2.5 py-1 bg-red-50 border border-red-200 tabular-nums">
                  {roomStats.maintenance} Maintenance
                </span>
                {!permissions.isHousekeepingOnly && roomStats.upcomingReservedRooms > 0 && (
                  <span className="px-2.5 py-1 bg-[#F2EEE5] border border-[#A88A5C]/40 text-[#202D29] tabular-nums">
                    {roomStats.upcomingReservedRooms} Future Booked
                  </span>
                )}
                {!permissions.isHousekeepingOnly && roomStats.conflictCount > 0 && (
                  <span className="px-2.5 py-1 bg-red-600 text-white font-medium tabular-nums">
                    {roomStats.conflictCount} Overdue Conflict
                  </span>
                )}
                {!permissions.isHousekeepingOnly &&
                  roomStats.overdueCount > 0 &&
                  roomStats.conflictCount === 0 && (
                    <span className="px-2.5 py-1 bg-amber-600 text-white font-medium tabular-nums">
                      {roomStats.overdueCount} Overdue Check-Out
                    </span>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-44">
                  <Search className="w-3.5 h-3.5 text-[#6F7D70] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={roomSearch}
                    onChange={(e) => setRoomSearch(e.target.value)}
                    placeholder={
                      permissions.isHousekeepingOnly ? 'Room no...' : 'Room, guest, ref...'
                    }
                    className="w-full h-9 pl-8 pr-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>

                <select
                  value={floorFilter === 'all' ? 'all' : String(floorFilter)}
                  onChange={(e) =>
                    setFloorFilter(
                      e.target.value === 'all' ? 'all' : (Number(e.target.value) as 1 | 2 | 3)
                    )
                  }
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="all">All 3 Floors (40)</option>
                  <option value="1">Floor 1 (101–114)</option>
                  <option value="2">Floor 2 (201–213)</option>
                  <option value="3">Floor 3 (301–313)</option>
                </select>

                <select
                  value={roomStatusFilter}
                  onChange={(e) => setRoomStatusFilter(e.target.value)}
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="all">All Room States</option>
                  <option value="Available">Available</option>
                  <option value="Occupied">Occupied (Checked In)</option>
                  <option value="Reserved">Arriving Today (Held)</option>
                  <option value="Housekeeping">Housekeeping</option>
                  <option value="dirty">Needs Cleaning (All)</option>
                  <option value="Maintenance">Maintenance</option>
                  {!permissions.isHousekeepingOnly && (
                    <>
                      <option value="upcoming">Has Future Reservations</option>
                      <option value="overdue">Overdue Check-Out</option>
                    </>
                  )}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setRoomViewMode((prev) => (prev === 'compact' ? 'detailed' : 'compact'))
                  }
                  title="Toggle compact grid vs detailed cards"
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {roomViewMode === 'compact' ? (
                    <>
                      <ListFilter className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Detailed</span>
                    </>
                  ) : (
                    <>
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Compact</span>
                    </>
                  )}
                </button>
                {(actorRole === 'owner' || actorRole === 'manager') && (
                  <button
                    type="button"
                    onClick={openReconciliationDryRun}
                    className="h-9 px-3 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1.5 cursor-pointer"
                    title="Scan for stale early-checkout blocks, mismatched statuses, or expired holds"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#A88A5C]" />
                    <span className="hidden sm:inline">Reconcile Inventory</span>
                  </button>
                )}
              </div>
            </div>

            {permissions.canManageBookings && (
              <div className="pt-3 border-t border-[#202D29]/10 flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-[#202D29] inline-flex items-center gap-1.5">
                  <CalendarRange className="w-4 h-4 text-[#8C7046]" />
                  <span>Date-Range Availability Checker:</span>
                </span>
                <input
                  type="date"
                  value={availFrom}
                  onChange={(e) => setAvailFrom(e.target.value)}
                  aria-label="Availability check-in date"
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
                <span className="text-[#6F7D70]">to</span>
                <input
                  type="date"
                  value={availTo}
                  onChange={(e) => setAvailTo(e.target.value)}
                  aria-label="Availability check-out date"
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
                {(availFrom || availTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvailFrom('');
                      setAvailTo('');
                    }}
                    className="px-2.5 h-9 border border-[#202D29]/20 text-[11px] cursor-pointer"
                  >
                    Clear Dates
                  </button>
                )}
                {availFrom && availTo && availFrom < availTo && (
                  <span className="text-[#525852] tabular-nums">
                    {rooms.length - busyRoomNumbersInRange.size} of {rooms.length} rooms open for
                    these dates
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 40-Room Grid */}
          <div
            className={
              roomViewMode === 'detailed'
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3'
                : 'grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-8 gap-3'
            }
          >
            {filteredRooms.map((room) => {
              const snap = roomSnapshotMap.get(room.roomNumber);
              const displayStatus = snap?.displayStatus || room.status;
              const busyForCheckedRange = busyRoomNumbersInRange.has(room.roomNumber);
              const holdState = snap?.holdState || 'none';
              // Authoritative today occupant only (Checked In current stay OR today's arrival hold)
              const activeStay = !permissions.isHousekeepingOnly
                ? snap?.currentStay || snap?.arrivingToday || null
                : null;
              const visibleGuestName = activeStay?.guestName || '';

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => openRoomDrawer(room)}
                  className={`p-3 border text-left transition-colors flex flex-col justify-between min-h-[128px] cursor-pointer ${
                    ROOM_STATUS_STYLE[displayStatus]
                  } ${busyForCheckedRange ? 'ring-2 ring-red-500' : ''}`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-mono text-base font-bold tabular-nums">
                      {room.roomNumber}
                    </span>
                    <span className="text-[10px] opacity-80">
                      F{room.floor}
                      {!permissions.isHousekeepingOnly ? ` · ₹${room.tariff}` : ''}
                    </span>
                  </div>

                  <div className="space-y-0.5 text-[11px] pt-2">
                    <p className="font-medium truncate">
                      {displayStatus === 'Reserved'
                        ? snap?.arrivingToday
                          ? 'Arriving Today'
                          : snap?.pendingReleaseBookings.length
                            ? 'Pending Release'
                            : snap?.earlyRetainedBookings.length
                              ? 'Retained Early-CO'
                              : 'Reserved'
                        : displayStatus}
                    </p>
                    <p className="text-[10px] opacity-85 truncate">{room.housekeeping}</p>
                    {visibleGuestName && !permissions.isHousekeepingOnly && (
                      <p className="text-[10px] font-medium truncate pt-0.5">
                        {visibleGuestName}
                      </p>
                    )}
                    {!visibleGuestName &&
                      !permissions.isHousekeepingOnly &&
                      snap &&
                      snap.earlyRetainedBookings.length > 0 && (
                        <p className="text-[10px] font-mono text-amber-900 truncate pt-0.5">
                          {snap.earlyRetainedBookings[0].reference} →{' '}
                          {snap.earlyRetainedBookings[0].checkOutDate.slice(5)}
                        </p>
                      )}

                    {!permissions.isHousekeepingOnly && snap?.overdueConflictWithUpcoming && (
                      <p className="text-[10px] px-1.5 py-0.5 bg-red-600 text-white font-semibold inline-block mt-0.5">
                        Conflict Alert
                      </p>
                    )}
                    {!permissions.isHousekeepingOnly &&
                      snap?.isOverdueCheckout &&
                      !snap.overdueConflictWithUpcoming && (
                        <p className="text-[10px] px-1.5 py-0.5 bg-amber-600 text-white font-semibold inline-block mt-0.5">
                          Overdue CO
                        </p>
                      )}

                    {!permissions.isHousekeepingOnly &&
                      snap &&
                      snap.upcomingReservations.length > 0 && (
                        <p
                          className={`text-[10px] truncate pt-0.5 ${
                            displayStatus === 'Occupied' ? 'text-[#E7DFD2]' : 'text-[#6F7D70]'
                          }`}
                        >
                          Next: {snap.earliestNextReservation?.checkInDate.slice(5)}
                          {snap.upcomingReservations.length > 1
                            ? ` (+${snap.upcomingReservations.length - 1})`
                            : ''}
                        </p>
                      )}

                    {roomViewMode === 'detailed' && activeStay && !permissions.isHousekeepingOnly && (
                      <div className="pt-1 mt-1 border-t border-current/15 text-[10px] space-y-0.5 tabular-nums opacity-90">
                        <p className="font-mono">{activeStay.reference}</p>
                        <p>
                          {activeStay.checkInDate} → {activeStay.checkOutDate}
                        </p>
                        <p>
                          Paid ₹{activeStay.paidAmount.toLocaleString('en-IN')} · Due ₹
                          {activeStay.balanceAmount.toLocaleString('en-IN')}
                        </p>
                      </div>
                    )}
                    {!permissions.isHousekeepingOnly && holdState === 'expired' && (
                      <p className="text-[10px] text-red-700 font-semibold">Hold Expired</p>
                    )}
                    {!permissions.isHousekeepingOnly && holdState === 'expiring_soon' && (
                      <p className="text-[10px] text-amber-800 font-semibold">Expiring Soon</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: BOOKINGS & GUEST FOLIOS */}
      {subTab === 'bookings' && permissions.canManageBookings && (
        <div className="space-y-4">
          <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  placeholder="Guest name, ref, phone, room..."
                  className="w-full h-9 pl-8 pr-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>

              <select
                value={bookingStatusFilter}
                onChange={(e) => setBookingStatusFilter(e.target.value)}
                className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              >
                <option value="active">Active &amp; Upcoming Stays</option>
                <option value="all">All Bookings</option>
                <option value="Pending">Pending</option>
                <option value="Reserved">Reserved</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Checked In">Checked In</option>
                <option value="Checked Out">Checked Out</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            {permissions.canExportCsv && (
              <button
                type="button"
                onClick={exportBookingsCsv}
                className="h-9 px-3 border border-[#202D29]/20 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-[#202D29]/12">
            {filteredBookings.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-display text-lg text-[#202D29]">No bookings found</p>
                <p className="text-xs text-[#6F7D70]">
                  Create a new walk-in reservation or convert an enquiry from the Enquiries Inbox.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Responsive Cards (< md) */}
                <div className="md:hidden divide-y divide-[#202D29]/10 text-xs">
                  {filteredBookings.map((b) => {
                    const holdState =
                      b.status === 'Reserved' || b.status === 'Pending'
                        ? getHoldExpiryState(b.holdUntilDate, b.holdUntilTime)
                        : 'none';
                    return (
                      <div key={b.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-[11px] text-[#8C7046]">{b.reference}</p>
                            <p className="font-medium text-sm text-[#202D29]">{b.guestName}</p>
                            <p className="font-mono text-[11px] text-[#6F7D70]">{b.guestPhone}</p>
                          </div>
                          <span className="px-2 py-0.5 border border-[#202D29]/15 bg-[#F6F4EF] text-[11px] font-medium shrink-0">
                            {b.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#525852] space-y-0.5 tabular-nums">
                          <p>
                            Stay: {b.checkInDate} → {b.checkOutDate} ({b.nights}N)
                          </p>
                          <p>
                            Rooms:{' '}
                            <span className="font-mono text-[#202D29]">
                              {b.roomNumbers.length > 0 ? b.roomNumbers.join(', ') : 'Unassigned'}
                            </span>
                          </p>
                          <p className="font-mono text-[#202D29]">
                            Total ₹{b.totalAmount.toLocaleString('en-IN')} · Paid ₹
                            {b.paidAmount.toLocaleString('en-IN')} · Bal ₹
                            {b.balanceAmount.toLocaleString('en-IN')}
                          </p>
                          {holdState === 'expired' && (
                            <p className="text-red-700 font-medium">Hold expired</p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {(b.status === 'Reserved' ||
                            b.status === 'Confirmed' ||
                            b.status === 'Pending') && (
                            <button
                              type="button"
                              disabled={checkInBusy}
                              onClick={() => void initiateCheckIn(b)}
                              className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <LogIn className="w-3 h-3" />
                              <span>Check In</span>
                            </button>
                          )}
                          {b.status === 'Checked In' && (
                            <button
                              type="button"
                              onClick={() => openCheckOutModal(b)}
                              className="px-3 py-1.5 bg-[#A88A5C] text-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>Check Out</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setFolioBooking(b)}
                            className="px-3 py-1.5 border border-[#202D29]/20 text-[11px] cursor-pointer"
                          >
                            Folio
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditBookingModal(b)}
                            className="px-3 py-1.5 border border-[#202D29]/20 text-[11px] cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#202D29]/15 bg-[#FCFAF6] text-[#6F7D70]">
                        <th className="py-2.5 px-3 font-medium">Ref &amp; Guest</th>
                        <th className="py-2.5 px-3 font-medium">Dates &amp; Rooms</th>
                        <th className="py-2.5 px-3 font-medium">Status</th>
                        <th className="py-2.5 px-3 font-medium text-right">Folio (INR)</th>
                        <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#202D29]/10">
                      {filteredBookings.map((b) => {
                        const holdState =
                          b.status === 'Reserved' || b.status === 'Pending'
                            ? getHoldExpiryState(b.holdUntilDate, b.holdUntilTime)
                            : 'none';
                        return (
                          <tr key={b.id} className="hover:bg-[#FCFAF6]">
                            <td className="py-3 px-3">
                              <p className="font-mono text-[11px] text-[#8C7046]">{b.reference}</p>
                              <p className="font-medium text-[#202D29]">{b.guestName}</p>
                              <p className="font-mono text-[11px] text-[#6F7D70] tabular-nums">
                                {b.guestPhone}
                              </p>
                            </td>
                            <td className="py-3 px-3 tabular-nums">
                              <p className="text-[#202D29]">
                                {b.checkInDate} → {b.checkOutDate} ({b.nights}N)
                              </p>
                              <p className="text-[11px] text-[#6F7D70]">
                                Rooms:{' '}
                                <span className="font-mono text-[#202D29]">
                                  {b.roomNumbers.length > 0 ? b.roomNumbers.join(', ') : 'Unassigned'}
                                </span>{' '}
                                · {b.bookingKind}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 border border-[#202D29]/15 bg-[#F6F4EF] text-[11px] font-medium">
                                {b.status}
                              </span>
                              {holdState === 'expired' && (
                                <p className="text-[10px] text-red-700 mt-1">Hold expired</p>
                              )}
                              {holdState === 'expiring_soon' && (
                                <p className="text-[10px] text-amber-800 mt-1">Hold expiring soon</p>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              <p className="text-[#202D29] font-medium">
                                ₹{b.totalAmount.toLocaleString('en-IN')}
                              </p>
                              <p className="text-[11px] text-[#6F7D70]">
                                Paid ₹{b.paidAmount.toLocaleString('en-IN')} · Bal ₹
                                {b.balanceAmount.toLocaleString('en-IN')}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {(b.status === 'Reserved' ||
                                  b.status === 'Confirmed' ||
                                  b.status === 'Pending') && (
                                  <button
                                    type="button"
                                    disabled={checkInBusy}
                                    onClick={() => void initiateCheckIn(b)}
                                    className="px-2.5 py-1.5 bg-[#202D29] text-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <LogIn className="w-3 h-3" />
                                    <span>Check In</span>
                                  </button>
                                )}
                                {b.status === 'Checked In' && (
                                  <button
                                    type="button"
                                    onClick={() => openCheckOutModal(b)}
                                    className="px-2.5 py-1.5 bg-[#A88A5C] text-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <LogOut className="w-3 h-3" />
                                    <span>Settle &amp; Check Out</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setFolioBooking(b)}
                                  className="px-2.5 py-1.5 border border-[#202D29]/20 text-[11px] cursor-pointer"
                                >
                                  Folio
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditBookingModal(b)}
                                  className="px-2.5 py-1.5 border border-[#202D29]/20 text-[11px] cursor-pointer"
                                >
                                  Edit
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: GUEST DIRECTORY */}
      {subTab === 'guests' && permissions.canManageBookings && (
        <div className="space-y-4">
          <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={guestSearch}
                onChange={(e) => setGuestSearch(e.target.value)}
                placeholder="Search guest name, phone, email..."
                className="w-full h-9 pl-8 pr-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>
            <span className="text-[#6F7D70] inline-flex items-center gap-1.5 tabular-nums">
              <Users className="w-4 h-4 text-[#8C7046]" />
              <span>{guestDirectory.length} unique guest profile(s)</span>
            </span>
          </div>

          <div className="bg-white border border-[#202D29]/12 overflow-x-auto">
            {guestDirectory.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-display text-lg text-[#202D29]">No guest records yet</p>
                <p className="text-xs text-[#6F7D70]">
                  Guest profiles populate automatically from live PMS bookings and converted enquiries.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#202D29]/15 bg-[#FCFAF6] text-[#6F7D70]">
                    <th className="py-2.5 px-3 font-medium">Guest &amp; Contact</th>
                    <th className="py-2.5 px-3 font-medium">Stays &amp; Latest Dates</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total Billed / Balance</th>
                    <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202D29]/10">
                  {guestDirectory.map((g) => (
                    <tr key={g.key} className="hover:bg-[#FCFAF6]">
                      <td className="py-3 px-3">
                        <p className="font-medium text-[#202D29]">{g.guestName}</p>
                        <p className="font-mono text-[11px] text-[#6F7D70] tabular-nums">
                          {g.guestPhone} {g.guestEmail ? `· ${g.guestEmail}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <p className="text-[#202D29]">
                          {g.staysCount} stay(s){g.activeCount > 0 ? ` · ${g.activeCount} active` : ''}
                        </p>
                        <p className="text-[11px] text-[#6F7D70]">
                          Latest: {g.latestBooking.checkInDate} → {g.latestBooking.checkOutDate} (
                          {g.latestBooking.roomNumbers.join(', ') || 'Unassigned'})
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <p className="text-[#202D29] font-medium">
                          ₹{g.totalBilled.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-[#6F7D70]">
                          Bal ₹{g.totalBalance.toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setFolioBooking(g.latestBooking)}
                            className="px-2.5 py-1.5 border border-[#202D29]/20 text-[11px] cursor-pointer"
                          >
                            Latest Folio
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              openNewBookingModal();
                              setBGuestName(g.guestName);
                              setBGuestPhone(g.guestPhone);
                              setBGuestEmail(g.guestEmail);
                            }}
                            className="px-2.5 py-1.5 bg-[#202D29] text-[#FCFAF6] text-[11px] cursor-pointer"
                          >
                            New Stay
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 4: CHECK-IN DESK */}
      {subTab === 'check-in' && permissions.canManageBookings && (
        <div className="space-y-4">
          <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#202D29] font-medium">
              <UserCheck className="w-4 h-4 text-[#8C7046]" />
              <span>Arrivals &amp; Reserved Holds Ready for Check-In ({checkInQueue.length})</span>
            </div>
            <button
              type="button"
              onClick={() => openNewBookingModal()}
              className="min-h-[36px] px-3 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Walk-In / New Arrival</span>
            </button>
          </div>

          <div className="bg-white border border-[#202D29]/12 overflow-x-auto">
            {checkInQueue.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-display text-lg text-[#202D29]">No pending arrivals</p>
                <p className="text-xs text-[#6F7D70]">
                  All Pending, Reserved, and Confirmed bookings appear here for quick front-desk check-in.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#202D29]/15 bg-[#FCFAF6] text-[#6F7D70]">
                    <th className="py-2.5 px-3 font-medium">Ref &amp; Guest</th>
                    <th className="py-2.5 px-3 font-medium">Arrival &amp; Rooms</th>
                    <th className="py-2.5 px-3 font-medium">Housekeeping</th>
                    <th className="py-2.5 px-3 font-medium">Hold Expiry</th>
                    <th className="py-2.5 px-3 font-medium text-right">Folio Due</th>
                    <th className="py-2.5 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202D29]/10">
                  {checkInQueue.map((b) => {
                    const roomStates = b.roomNumbers.map((rNo) => {
                      const rDoc = rooms.find((r) => r.roomNumber === rNo);
                      return `${rNo}: ${rDoc?.housekeeping || 'Clean'}`;
                    });
                    const anyDirty = b.roomNumbers.some(
                      (rNo) => rooms.find((r) => r.roomNumber === rNo)?.housekeeping === 'Needs Cleaning'
                    );
                    return (
                      <tr key={b.id} className="hover:bg-[#FCFAF6]">
                        <td className="py-3 px-3">
                          <p className="font-mono text-[11px] text-[#8C7046]">{b.reference}</p>
                          <p className="font-medium text-[#202D29]">{b.guestName}</p>
                          <p className="font-mono text-[11px] text-[#6F7D70]">{b.guestPhone}</p>
                        </td>
                        <td className="py-3 px-3 tabular-nums">
                          <p className="text-[#202D29]">
                            {b.checkInDate} → {b.checkOutDate} ({b.nights}N)
                          </p>
                          <p className="text-[11px] text-[#6F7D70]">
                            Rooms: {b.roomNumbers.length > 0 ? b.roomNumbers.join(', ') : 'Assign before check-in'}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-[11px]">
                          {b.roomNumbers.length === 0 ? (
                            <span className="text-amber-800">Unassigned</span>
                          ) : (
                            <span
                              className={`px-2 py-0.5 border ${
                                anyDirty
                                  ? 'bg-sky-50 border-sky-200 text-sky-900 font-medium'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              }`}
                            >
                              {roomStates.join(', ')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-[11px]">
                          {b.holdUntilDate ? `${b.holdUntilDate} ${b.holdUntilTime || ''}` : 'No cutoff'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          ₹{b.balanceAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditBookingModal(b)}
                              className="px-2.5 py-1.5 border border-[#202D29]/20 text-[11px] cursor-pointer"
                            >
                              Assign / Edit
                            </button>
                            <button
                              type="button"
                              disabled={checkInBusy}
                              onClick={() => void initiateCheckIn(b)}
                              className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <LogIn className="w-3 h-3" />
                              <span>Check In Now</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 5: CHECK-OUT DESK */}
      {subTab === 'check-out' && permissions.canManageBookings && (
        <div className="space-y-4">
          <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#202D29] font-medium">
              <LogOut className="w-4 h-4 text-[#8C7046]" />
              <span>In-House Checked-In Guests ({checkOutQueue.length})</span>
            </div>
            <span className="text-[11px] text-[#6F7D70]">
              Checking out collects final payment and automatically moves rooms into Needs Cleaning.
            </span>
          </div>

          <div className="bg-white border border-[#202D29]/12 overflow-x-auto">
            {checkOutQueue.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-display text-lg text-[#202D29]">No active in-house stays</p>
                <p className="text-xs text-[#6F7D70]">
                  Guests currently checked in appear here for folio settlement and checkout.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#202D29]/15 bg-[#FCFAF6] text-[#6F7D70]">
                    <th className="py-2.5 px-3 font-medium">Ref &amp; Guest</th>
                    <th className="py-2.5 px-3 font-medium">Stay &amp; Rooms</th>
                    <th className="py-2.5 px-3 font-medium text-right">Folio Summary</th>
                    <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202D29]/10">
                  {checkOutQueue.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FCFAF6]">
                      <td className="py-3 px-3">
                        <p className="font-mono text-[11px] text-[#8C7046]">{b.reference}</p>
                        <p className="font-medium text-[#202D29]">{b.guestName}</p>
                        <p className="font-mono text-[11px] text-[#6F7D70]">{b.guestPhone}</p>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <p className="text-[#202D29]">
                          Check-Out: {b.checkOutDate} ({b.nights}N)
                        </p>
                        <p className="text-[11px] text-[#6F7D70]">
                          Rooms: <span className="font-mono text-[#202D29]">{b.roomNumbers.join(', ')}</span>
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <p className="text-[#202D29] font-medium">
                          Total ₹{b.totalAmount.toLocaleString('en-IN')}
                        </p>
                        <p
                          className={`text-[11px] ${
                            b.balanceAmount > 0 ? 'text-amber-800 font-semibold' : 'text-emerald-800'
                          }`}
                        >
                          Balance ₹{b.balanceAmount.toLocaleString('en-IN')} ({b.paymentStatus})
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setFolioBooking(b)}
                            className="px-2.5 py-1.5 border border-[#202D29]/20 text-[11px] cursor-pointer"
                          >
                            Open Folio
                          </button>
                          <button
                            type="button"
                            onClick={() => openCheckOutModal(b)}
                            className="px-3 py-1.5 bg-[#A88A5C] text-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>Settle &amp; Check Out</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 6: PAYMENTS & FOLIOS */}
      {subTab === 'payments' && permissions.canManagePayments && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Total Active Folio Billing</p>
              <p className="mt-1 font-display text-2xl text-[#202D29] tabular-nums">
                ₹{analytics.totalBookedValue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Payments Collected</p>
              <p className="mt-1 font-display text-2xl text-emerald-900 tabular-nums">
                ₹{analytics.totalCollected.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Pending Balances</p>
              <p className="mt-1 font-display text-2xl text-amber-900 tabular-nums">
                ₹{analytics.outstandingReceivables.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#8C7046]" />
              <span className="font-medium text-[#202D29]">Filter Payment Status:</span>
              {(['all', 'Unpaid', 'Partial', 'Paid', 'Refunded'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setPaymentStatusFilter(status)}
                  className={`px-3 py-1.5 border text-xs cursor-pointer ${
                    paymentStatusFilter === status
                      ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                      : 'bg-[#FCFAF6] border-[#202D29]/15 text-[#202D29]'
                  }`}
                >
                  {status === 'all' ? 'All Folios' : status}
                </button>
              ))}
            </div>
            {permissions.canExportCsv && (
              <button
                type="button"
                onClick={exportBookingsCsv}
                className="h-9 px-3 border border-[#202D29]/20 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-[#202D29]/12 overflow-x-auto">
            {folioPaymentsList.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-display text-lg text-[#202D29]">No matching folios</p>
                <p className="text-xs text-[#6F7D70]">
                  Switch filter above or create a booking to track charges and receipts.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#202D29]/15 bg-[#FCFAF6] text-[#6F7D70]">
                    <th className="py-2.5 px-3 font-medium">Folio &amp; Guest</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Recorded Payments</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total / Paid / Due</th>
                    <th className="py-2.5 px-3 font-medium text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202D29]/10">
                  {folioPaymentsList.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FCFAF6]">
                      <td className="py-3 px-3">
                        <p className="font-mono text-[11px] text-[#8C7046]">{b.reference}</p>
                        <p className="font-medium text-[#202D29]">{b.guestName}</p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 border border-[#202D29]/15 bg-[#F6F4EF] text-[11px]">
                          {b.paymentStatus} · {b.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-[#525852]">
                        {b.payments && b.payments.length > 0
                          ? b.payments
                              .map(
                                (p) =>
                                  `${p.kind === 'Refund' ? 'Refund ' : ''}${p.method} ₹${p.amount.toLocaleString('en-IN')}`
                              )
                              .join(' · ')
                          : 'No payments logged yet'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <p className="text-[#202D29]">₹{b.totalAmount.toLocaleString('en-IN')}</p>
                        <p className="text-[11px] text-[#6F7D70]">
                          Paid ₹{b.paidAmount.toLocaleString('en-IN')} · Due ₹
                          {b.balanceAmount.toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPrintPreviewBooking(b)}
                            title="Printable Folio Invoice"
                            className="px-2.5 py-1.5 border border-[#202D29]/20 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Receipt</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFolioBooking(b)}
                            className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] text-[11px] cursor-pointer"
                          >
                            Manage
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 7: HOUSEKEEPING BOARD */}
      {subTab === 'housekeeping' &&
        (permissions.canManageHousekeeping || permissions.canViewRooms) && (
          <div className="space-y-4">
            <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#8C7046]" />
                <span className="font-medium text-[#202D29]">
                  Housekeeping Readiness ({housekeepingRooms.length} rooms)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={hkFloorFilter === 'all' ? 'all' : String(hkFloorFilter)}
                  onChange={(e) =>
                    setHkFloorFilter(
                      e.target.value === 'all' ? 'all' : (Number(e.target.value) as 1 | 2 | 3)
                    )
                  }
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="all">All 3 Floors</option>
                  <option value="1">Floor 1 (101–114)</option>
                  <option value="2">Floor 2 (201–213)</option>
                  <option value="3">Floor 3 (301–313)</option>
                </select>
                <select
                  value={hkStateFilter}
                  onChange={(e) =>
                    setHkStateFilter(e.target.value as 'all' | PmsHousekeepingStatus)
                  }
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="all">All Housekeeping States</option>
                  <option value="Needs Cleaning">Needs Cleaning</option>
                  <option value="Inspecting">Inspecting</option>
                  <option value="Clean">Clean</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {housekeepingRooms.map((room) => {
                const isBusy = hkBusyRoomId === room.id;
                return (
                  <div
                    key={room.id}
                    className="bg-white border border-[#202D29]/15 p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-mono text-base font-bold text-[#202D29]">
                          Room {room.roomNumber}
                        </p>
                        <p className="text-[11px] text-[#6F7D70]">
                          Floor {room.floor} · {room.status}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-medium border ${
                          room.housekeeping === 'Clean'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : room.housekeeping === 'Inspecting'
                              ? 'bg-amber-50 border-amber-200 text-amber-900'
                              : 'bg-sky-50 border-sky-200 text-sky-900'
                        }`}
                      >
                        {room.housekeeping}
                      </span>
                    </div>

                    {room.notes && (
                      <p className="text-[11px] text-[#525852] line-clamp-2 bg-[#FCFAF6] p-2 border border-[#202D29]/10">
                        {room.notes}
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-1">
                      {(['Clean', 'Inspecting', 'Needs Cleaning'] as PmsHousekeepingStatus[]).map(
                        (hkOpt) => (
                          <button
                            key={hkOpt}
                            type="button"
                            disabled={isBusy || room.housekeeping === hkOpt}
                            onClick={() => void handleQuickHousekeeping(room, hkOpt)}
                            className={`py-1.5 px-1 text-[10px] border cursor-pointer disabled:opacity-45 ${
                              room.housekeeping === hkOpt
                                ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                                : 'bg-[#FCFAF6] border-[#202D29]/20 text-[#202D29]'
                            }`}
                          >
                            {hkOpt === 'Needs Cleaning' ? 'Dirty' : hkOpt}
                          </button>
                        )
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openRoomDrawer(room)}
                      className="w-full py-1.5 border border-[#202D29]/15 text-[11px] text-[#202D29] hover:border-[#A88A5C] cursor-pointer"
                    >
                      Room Notes &amp; Status
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {/* SUBTAB 8: REPORTS & PER-ROOM FINANCIAL LEDGER */}
      {subTab === 'reports' && permissions.canViewFinancials && (
        <div className="space-y-5">
          <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="w-4 h-4 text-[#8C7046]" />
              <span>Filter Check-In Date Range:</span>
              <input
                type="date"
                value={anaFrom}
                onChange={(e) => setAnaFrom(e.target.value)}
                className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              />
              <span>to</span>
              <input
                type="date"
                value={anaTo}
                onChange={(e) => setAnaTo(e.target.value)}
                className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              />
              {(anaFrom || anaTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setAnaFrom('');
                    setAnaTo('');
                  }}
                  className="px-2.5 h-9 border border-[#202D29]/20 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <span className="text-[11px] text-[#6F7D70]">
              Cancelled bookings ({analytics.cancelledCount}) are excluded from revenue totals.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-xs text-[#6F7D70]">Total Booked Value (Active + Done)</p>
              <p className="mt-1 font-display text-2xl text-[#202D29] tabular-nums">
                ₹{analytics.totalBookedValue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-xs text-[#6F7D70]">Realized Revenue (Checked Out)</p>
              <p className="mt-1 font-display text-2xl text-[#202D29] tabular-nums">
                ₹{analytics.realizedRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-xs text-[#6F7D70]">Collected Payments</p>
              <p className="mt-1 font-display text-2xl text-emerald-900 tabular-nums">
                ₹{analytics.totalCollected.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-xs text-[#6F7D70]">Outstanding Receivables</p>
              <p className="mt-1 font-display text-2xl text-amber-900 tabular-nums">
                ₹{analytics.outstandingReceivables.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Daily / Weekly / Monthly / Occupancy KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 text-xs">
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Today Check-In Value</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#202D29] tabular-nums">
                ₹{analytics.todayRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Last 7 Days Value</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#202D29] tabular-nums">
                ₹{analytics.weeklyRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Current Month Value</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#202D29] tabular-nums">
                ₹{analytics.monthlyRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Checked-In Occupancy</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#202D29] tabular-nums">
                {analytics.occupancyRatePct}% ({analytics.occupiedRoomsCount}/{rooms.length})
              </p>
              <p className="text-[11px] text-[#6F7D70] mt-0.5">Physical inventory</p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Sellable Occupancy</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#202D29] tabular-nums">
                {analytics.sellableOccupancyRatePct}% ({analytics.occupiedRoomsCount}/
                {analytics.sellableRoomsCount})
              </p>
              <p className="text-[11px] text-[#6F7D70] mt-0.5">
                Excl. {analytics.maintenanceRoomsCount} maint.
              </p>
            </div>
            <div className="bg-white border border-[#202D29]/12 p-4">
              <p className="text-[#6F7D70]">Avg. Nightly Tariff</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#202D29] tabular-nums">
                ₹{analytics.averageDailyRate.toLocaleString('en-IN')} / night
              </p>
            </div>
          </div>

          {/* Upcoming Operations & Demand Pipeline */}
          <div className="bg-white border border-[#202D29]/12 p-5">
            <h3 className="font-display text-lg text-[#202D29] pb-3 border-b border-[#202D29]/10">
              Upcoming Operations &amp; Forward Demand ({todayKolkata} IST)
            </h3>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Arriving Today</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#202D29]">
                  {analytics.arrivingTodayCount}
                </p>
              </div>
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Departing Today</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#202D29]">
                  {analytics.departingTodayCount}
                </p>
              </div>
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Future Reservations</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#202D29]">
                  {analytics.upcomingReservationsCount}
                </p>
              </div>
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Next 7D Room Nights</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#202D29]">
                  {analytics.next7DaysRoomNights}
                </p>
              </div>
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Next 30D Bookings</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#202D29]">
                  {analytics.next30DaysBookingsCount}
                </p>
              </div>
              <div
                className={`p-3 border ${
                  analytics.overdueConflictsCount > 0 || analytics.overdueCheckoutsCount > 0
                    ? 'bg-red-50 border-red-200'
                    : 'bg-[#FCFAF6] border-[#202D29]/10'
                }`}
              >
                <p className="text-[#6F7D70]">Overdue &amp; Conflicts</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#202D29]">
                  {analytics.overdueCheckoutsCount} / {analytics.overdueConflictsCount}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#202D29]/12 p-5">
            <h3 className="font-display text-lg text-[#202D29] pb-3 border-b border-[#202D29]/10">
              Revenue by Booking Category
            </h3>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {Object.entries(analytics.revenueByKind).map(([kind, stats]) => (
                <div key={kind} className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                  <p className="font-medium text-[#202D29]">{kind}</p>
                  <p className="text-[#6F7D70] mt-1 tabular-nums">{stats.count} bookings</p>
                  <p className="font-mono text-[#202D29] mt-1 tabular-nums">
                    Booked: ₹{stats.bookedValue.toLocaleString('en-IN')} · Paid: ₹
                    {stats.collected.toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Per-Room Financial Breakdown (40 Rooms) */}
          <div className="bg-white border border-[#202D29]/12 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg text-[#202D29]">
                  Per-Room Financial Report ({filteredPerRoomReport.length} rooms)
                </h3>
                <p className="text-[11px] text-[#6F7D70]">
                  Room-level booked totals, current checked-in stay value, collections, and completed check-outs.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={roomReportFilter}
                  onChange={(e) => setRoomReportFilter(e.target.value)}
                  placeholder="Filter room no..."
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 w-36"
                />
                {permissions.canExportCsv && (
                  <button
                    type="button"
                    onClick={exportPerRoomCsv}
                    className="h-9 px-3 border border-[#202D29]/20 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Room Report CSV</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#202D29]/10">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#202D29]/15 bg-[#FCFAF6] text-[#6F7D70]">
                    <th className="py-2 px-3 font-medium">Room</th>
                    <th className="py-2 px-3 font-medium text-right">Booked Value</th>
                    <th className="py-2 px-3 font-medium text-right">Current Stay</th>
                    <th className="py-2 px-3 font-medium text-right">Collected</th>
                    <th className="py-2 px-3 font-medium text-right">Pending</th>
                    <th className="py-2 px-3 font-medium text-right">Completed</th>
                    <th className="py-2 px-3 font-medium text-right">Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202D29]/10 font-mono tabular-nums">
                  {filteredPerRoomReport.map((r) => (
                    <tr key={r.roomNumber} className="hover:bg-[#FCFAF6]">
                      <td className="py-2 px-3 text-[#202D29] font-semibold">
                        {r.roomNumber}{' '}
                        <span className="font-sans font-normal text-[#6F7D70]">(F{r.floor})</span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        ₹{Math.round(r.bookedValue).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3 text-right text-[#202D29]">
                        ₹{Math.round(r.currentStayAmount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3 text-right text-emerald-800">
                        ₹{Math.round(r.collectedAmount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3 text-right text-amber-800">
                        ₹{Math.round(r.pendingBalance).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3 text-right">{r.completedStays}</td>
                      <td className="py-2 px-3 text-right">{r.activeBookingsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SMART ROOM DETAIL DRAWER (SECTIONS A–F + TIMELINE) */}
      {selectedRoom && selectedRoomSnapshot && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto p-6 space-y-5 text-xs">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-[#202D29]/10">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[#8C7046] font-mono">
                    Floor {selectedRoom.floor} · Today {todayKolkata} IST
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-medium border ${ROOM_STATUS_STYLE[selectedRoomSnapshot.displayStatus]}`}
                  >
                    {selectedRoomSnapshot.displayStatus === 'Reserved'
                      ? 'Arriving Today (Held)'
                      : selectedRoomSnapshot.displayStatus}
                  </span>
                  {selectedRoomSnapshot.overdueConflictWithUpcoming && (
                    <span className="px-2 py-0.5 text-[10px] font-semibold bg-red-600 text-white">
                      Overdue / Incoming Conflict
                    </span>
                  )}
                </div>
                <h3 className="font-display text-2xl text-[#202D29] mt-1">
                  Room {selectedRoom.roomNumber}
                </h3>
                <p className="text-[#6F7D70]">{selectedRoom.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRoom(null)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* SECTION B: CURRENT OCCUPANCY (AUTHORITATIVE CHECKED-IN ONLY) */}
            {!permissions.isHousekeepingOnly && (
              <div className="border border-[#202D29]/15 bg-[#FCFAF6] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#202D29] uppercase tracking-wider text-[11px]">
                    Current Occupancy Today
                  </p>
                  <span className="text-[11px] text-[#6F7D70] tabular-nums">
                    Cutoff {settings.checkOutTime} IST
                  </span>
                </div>

                {selectedRoomSnapshot.currentStay ? (
                  <div className="space-y-3">
                    {selectedRoomSnapshot.isOverdueCheckout && (
                      <div
                        className={`p-2.5 border text-[11px] flex items-start gap-2 ${
                          selectedRoomSnapshot.overdueConflictWithUpcoming
                            ? 'bg-red-50 border-red-300 text-red-900'
                            : 'bg-amber-50 border-amber-300 text-amber-950'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {selectedRoomSnapshot.overdueConflictWithUpcoming
                            ? `Overdue Check-Out Conflict: Scheduled check-out (${selectedRoomSnapshot.currentStay.checkOutDate}) has passed and incoming reservation ${selectedRoomSnapshot.overdueConflictBooking?.reference} is scheduled today.`
                            : `Overdue Check-Out: Guest was scheduled to depart ${selectedRoomSnapshot.currentStay.checkOutDate} by ${settings.checkOutTime} IST. Extend stay or settle check-out.`}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-start justify-between gap-3 bg-white border border-[#202D29]/12 p-3">
                      <div className="space-y-0.5">
                        <p className="font-mono text-[11px] text-[#8C7046]">
                          {selectedRoomSnapshot.currentStay.reference} · Checked In
                        </p>
                        <p className="font-medium text-sm text-[#202D29]">
                          {selectedRoomSnapshot.currentStay.guestName}
                        </p>
                        <p className="font-mono text-[11px] text-[#6F7D70]">
                          {selectedRoomSnapshot.currentStay.guestPhone}
                        </p>
                        <p className="text-[11px] text-[#525852] tabular-nums pt-0.5">
                          Stay: {selectedRoomSnapshot.currentStay.checkInDate} →{' '}
                          {selectedRoomSnapshot.currentStay.checkOutDate} · Elapsed{' '}
                          <strong>{selectedRoomSnapshot.elapsedNights}N</strong> · Remaining{' '}
                          <strong>{selectedRoomSnapshot.remainingNights}N</strong>
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-[#202D29] font-semibold">
                          Total ₹{selectedRoomSnapshot.currentStay.totalAmount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-emerald-800">
                          Paid ₹{selectedRoomSnapshot.currentStay.paidAmount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-amber-800 font-medium">
                          Bal ₹{selectedRoomSnapshot.currentStay.balanceAmount.toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>

                    {permissions.canManageBookings && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const stay = selectedRoomSnapshot.currentStay!;
                            setSelectedRoom(null);
                            setFolioBooking(stay);
                          }}
                          className="px-3 h-8 bg-[#202D29] text-[#FCFAF6] text-[11px] cursor-pointer"
                        >
                          Open Guest Folio
                        </button>
                        <button
                          type="button"
                          onClick={() => openExtendStayModal(selectedRoomSnapshot.currentStay!)}
                          className="px-3 h-8 border border-[#202D29]/25 text-[#202D29] text-[11px] cursor-pointer"
                        >
                          Extend Stay
                        </button>
                        <button
                          type="button"
                          onClick={() => openMoveRoomModal(selectedRoomSnapshot.currentStay!)}
                          className="px-3 h-8 border border-[#202D29]/25 text-[#202D29] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>Move Room</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openCheckOutModal(selectedRoomSnapshot.currentStay!)}
                          className="px-3 h-8 bg-[#A88A5C] text-[#FCFAF6] text-[11px] cursor-pointer"
                        >
                          Settle &amp; Check Out
                        </button>
                      </div>
                    )}
                  </div>
                ) : selectedRoomSnapshot.arrivingToday ? (
                  <div className="p-3 bg-amber-50 border border-amber-300 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] text-amber-900">
                          Arriving Today Hold · {selectedRoomSnapshot.arrivingToday.reference}
                        </p>
                        <p className="font-medium text-sm text-[#202D29]">
                          {selectedRoomSnapshot.arrivingToday.guestName}
                        </p>
                        <p className="text-[11px] text-[#525852] tabular-nums">
                          {selectedRoomSnapshot.arrivingToday.checkInDate} →{' '}
                          {selectedRoomSnapshot.arrivingToday.checkOutDate}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 bg-white border border-amber-300 text-[10px]">
                        {selectedRoomSnapshot.arrivingToday.status}
                      </span>
                    </div>
                    {permissions.canManageBookings && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={checkInBusy}
                          onClick={() => void initiateCheckIn(selectedRoomSnapshot.arrivingToday!)}
                          className="px-3 h-8 bg-[#202D29] text-[#FCFAF6] text-[11px] cursor-pointer"
                        >
                          Check In Guest
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const stay = selectedRoomSnapshot.arrivingToday!;
                            setSelectedRoom(null);
                            setFolioBooking(stay);
                          }}
                          className="px-3 h-8 border border-[#202D29]/20 bg-white text-[11px] cursor-pointer"
                        >
                          Open Folio
                        </button>
                      </div>
                    )}
                  </div>
                ) : selectedRoomSnapshot.earlyRetainedBookings.length > 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-300 space-y-2">
                    {selectedRoomSnapshot.earlyRetainedBookings.map((eb) => (
                      <div key={eb.id} className="space-y-1.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-[11px] font-semibold text-amber-950">
                              {eb.earlyCheckOutPendingRelease
                                ? `Pending Housekeeping Release · ${eb.reference}`
                                : `Retained Early Check-Out Block · ${eb.reference}`}
                            </p>
                            <p className="text-[11px] text-amber-900">
                              {eb.guestName} departed early ({eb.actualCheckOutDate || eb.checkedOutAt?.slice(0, 10) || '—'}); remaining nights blocked through{' '}
                              <strong>{eb.checkOutDate}</strong>.
                            </p>
                            {(eb.inventoryRetainedReason || eb.earlyCheckOutReason) && (
                              <p className="text-[10px] text-amber-900/90">
                                Reason: {eb.inventoryRetainedReason || eb.earlyCheckOutReason}
                                {eb.inventoryRetainedBy ? ` · Authorized by ${eb.inventoryRetainedBy}` : ''}
                              </p>
                            )}
                          </div>
                          {permissions.canManageBookings && (
                            <button
                              type="button"
                              disabled={releasingEarlyId === eb.id}
                              onClick={() => void handleReleaseEarlyCheckoutDates(eb)}
                              className="px-3 h-8 bg-[#202D29] text-[#FCFAF6] text-[11px] font-medium cursor-pointer disabled:opacity-50"
                            >
                              {releasingEarlyId === eb.id ? 'Releasing...' : 'Release Remaining Nights'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 bg-white border border-[#202D29]/10 text-[#525852]">
                    {selectedRoomSnapshot.displayStatus === 'Maintenance'
                      ? `Room is currently placed Under Maintenance and blocked from guest check-in.${selectedRoomSnapshot.activeMaintenanceNote ? ` Note: ${selectedRoomSnapshot.activeMaintenanceNote}` : ''}`
                      : 'Vacant today — no Checked-In guest currently occupies this room.'}
                  </div>
                )}
              </div>
            )}

            {/* SECTION E: INTERACTIVE 21-DAY ROOM TIMELINE */}
            <div className="border border-[#202D29]/15 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#202D29] uppercase tracking-wider text-[11px]">
                  21-Day Room Schedule Timeline (IST)
                </p>
                <div className="flex flex-wrap gap-1.5 text-[10px] text-[#525852]">
                  <span className="px-1.5 py-0.5 bg-[#202D29] text-[#FCFAF6]">Occupied</span>
                  <span className="px-1.5 py-0.5 bg-amber-100 border border-amber-300 text-amber-950">
                    Reserved
                  </span>
                  <span className="px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-900">
                    Free (Click to Book)
                  </span>
                  <span className="px-1.5 py-0.5 bg-stone-100 border border-stone-300">
                    Retained Early-CO
                  </span>
                  <span className="px-1.5 py-0.5 bg-sky-50 border border-sky-300 text-sky-900">
                    Pending Release
                  </span>
                  <span className="px-1.5 py-0.5 bg-emerald-100 border border-emerald-300 text-emerald-950">
                    Released (Open)
                  </span>
                </div>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-2">
                {selectedRoomTimelineDays.map((cell) => {
                  const tone =
                    cell.state === 'overdue_conflict'
                      ? 'bg-red-600 text-white border-red-700'
                      : cell.state === 'occupied'
                        ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                        : cell.state === 'reserved'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : cell.state === 'pending_release'
                            ? 'bg-sky-50 border-sky-300 text-sky-950'
                            : cell.state === 'early_retained'
                              ? 'bg-stone-100 border-stone-300 text-stone-800'
                              : cell.state === 'released_early_co'
                                ? 'bg-emerald-100/80 border-emerald-300 text-emerald-950 hover:border-[#202D29]'
                                : cell.state === 'maintenance'
                                  ? 'bg-red-50 border-red-200 text-red-900'
                                  : cell.state === 'past_stay'
                                    ? 'bg-[#F6F4EF] border-[#202D29]/15 text-[#6F7D70]'
                                    : 'bg-emerald-50/70 border-emerald-200 text-emerald-950 hover:border-[#202D29]';

                  const stateLabel =
                    cell.state === 'released_early_co'
                      ? 'Released'
                      : cell.state === 'pending_release'
                        ? 'Pending Rel'
                        : cell.state === 'early_retained'
                          ? 'Retained'
                          : cell.state === 'overdue_conflict'
                            ? 'Conflict'
                            : cell.state.replace('_', ' ');

                  const isBookable =
                    (cell.state === 'free' || cell.state === 'released_early_co') && !cell.isPast;

                  const clickable =
                    permissions.canManageBookings &&
                    !permissions.isHousekeepingOnly &&
                    (isBookable || Boolean(cell.booking));

                  return (
                    <button
                      key={cell.dateIso}
                      type="button"
                      disabled={!clickable}
                      onClick={() => {
                        if (!clickable) return;
                        if (isBookable) {
                          const rNo = selectedRoom.roomNumber;
                          setSelectedRoom(null);
                          openNewBookingModal(
                            rNo,
                            cell.dateIso,
                            addKolkataDaysIso(1, cell.dateIso, kolkataTickMs)
                          );
                        } else if (cell.booking) {
                          const target = cell.booking;
                          setSelectedRoom(null);
                          setFolioBooking(target);
                        }
                      }}
                      title={
                        permissions.isHousekeepingOnly
                          ? `${cell.dateIso} · ${stateLabel}`
                          : isBookable
                            ? `${cell.dateIso} · ${stateLabel}${cell.booking ? ` (previously ${cell.booking.reference})` : ''} — click to book`
                            : cell.booking
                              ? `${cell.dateIso} · ${stateLabel} — ${cell.booking.guestName} (${cell.booking.reference})`
                              : `${cell.dateIso} · ${stateLabel}`
                      }
                      className={`min-w-[74px] p-2 border text-left shrink-0 transition-colors ${tone} ${
                        cell.isToday ? 'ring-2 ring-[#A88A5C]' : ''
                      } ${clickable ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-mono text-[10px] font-semibold tabular-nums">
                          {cell.dateIso.slice(5)}
                        </p>
                        {cell.isToday && (
                          <span className="text-[8px] px-1 bg-[#A88A5C] text-[#FCFAF6] font-semibold">
                            TODAY
                          </span>
                        )}
                      </div>
                      <p className="text-[9px] truncate mt-0.5 capitalize">{stateLabel}</p>
                      {!permissions.isHousekeepingOnly && cell.booking && (
                        <p className="font-mono text-[9px] truncate opacity-85 mt-0.5">
                          {cell.booking.reference}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inventory Release History (early check-outs) */}
            {!permissions.isHousekeepingOnly &&
              selectedRoomSnapshot.releasedHistoryBookings.length > 0 && (
                <div className="border border-[#202D29]/15 p-4 space-y-2">
                  <p className="font-semibold text-[#202D29] uppercase tracking-wider text-[11px]">
                    Inventory Release History ({selectedRoomSnapshot.releasedHistoryBookings.length})
                  </p>
                  <div className="space-y-1.5 text-[11px]">
                    {selectedRoomSnapshot.releasedHistoryBookings.slice(0, 5).map((rb) => (
                      <div
                        key={rb.id}
                        className="p-2 bg-emerald-50/60 border border-emerald-200 flex flex-wrap justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-semibold text-emerald-950">
                            {rb.reference}
                          </span>{' '}
                          <span className="text-[#525852]">
                            · Original {rb.checkInDate} → {rb.checkOutDate} · Actual CO:{' '}
                            {rb.actualCheckOutDate || rb.checkedOutAt?.slice(0, 10) || '—'}
                          </span>
                          {rb.inventoryReleaseReason && (
                            <p className="text-[10px] text-[#6F7D70]">
                              {rb.inventoryReleaseReason}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] text-emerald-900 font-mono">
                          Released by {rb.inventoryReleasedBy || rb.checkedOutBy || 'Staff'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* SECTION C: UPCOMING RESERVATIONS */}
            {!permissions.isHousekeepingOnly && (
              <div className="border border-[#202D29]/15 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#202D29] uppercase tracking-wider text-[11px]">
                    Upcoming Reservations ({selectedRoomSnapshot.upcomingReservations.length})
                  </p>
                  {selectedRoomSnapshot.upcomingReservations.length > 0 && (
                    <span className="text-[11px] text-[#6F7D70] tabular-nums">
                      {selectedRoomSnapshot.upcomingReservedNights} reserved night(s) · Next:{' '}
                      {selectedRoomSnapshot.earliestNextReservation?.checkInDate}
                    </span>
                  )}
                </div>

                {selectedRoomSnapshot.upcomingReservations.length === 0 ? (
                  <p className="text-[11px] text-[#6F7D70]">
                    No future reservations scheduled for Room {selectedRoom.roomNumber}.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedRoomSnapshot.upcomingReservations.map((b) => (
                      <div
                        key={b.id}
                        className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#202D29] truncate">{b.guestName}</p>
                          <p className="text-[10px] text-[#6F7D70] font-mono tabular-nums">
                            {b.reference} · {b.checkInDate} → {b.checkOutDate} ({b.nights}N)
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 bg-white border border-[#202D29]/15 text-[10px]">
                            {b.status}
                          </span>
                          {permissions.canManageBookings && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRoom(null);
                                  openEditBookingModal(b);
                                }}
                                className="px-2 py-1 border border-[#202D29]/20 bg-white text-[10px] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRoom(null);
                                  setFolioBooking(b);
                                }}
                                className="px-2 py-1 bg-[#202D29] text-[#FCFAF6] text-[10px] cursor-pointer"
                              >
                                Folio
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SECTION A: ROOM STATUS, HOUSEKEEPING & TARIFF CONTROLS */}
            <div className="border border-[#202D29]/15 p-4 space-y-3">
              <p className="font-semibold text-[#202D29] uppercase tracking-wider text-[11px]">
                Room Configuration &amp; Housekeeping Control
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#242724] mb-1">
                    Housekeeping State
                  </label>
                  <select
                    value={roomHkEdit}
                    onChange={(e) => {
                      const nextHk = e.target.value as PmsHousekeepingStatus;
                      setRoomHkEdit(nextHk);
                      if (
                        permissions.isHousekeepingOnly &&
                        nextHk === 'Clean' &&
                        roomStatusEdit === 'Housekeeping'
                      ) {
                        setRoomStatusEdit('Available');
                      }
                    }}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    <option value="Clean">Clean &amp; Inspected Ready</option>
                    <option value="Inspecting">Inspecting</option>
                    <option value="Needs Cleaning">Needs Cleaning</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#242724] mb-1">
                    Operational Room Status
                  </label>
                  <select
                    value={roomStatusEdit}
                    disabled={
                      permissions.isHousekeepingOnly &&
                      (selectedRoom.status === 'Occupied' || selectedRoom.status === 'Reserved')
                    }
                    onChange={(e) => setRoomStatusEdit(e.target.value as PmsRoomStatus)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
                  >
                    <option value="Available">Available</option>
                    <option value="Housekeeping">Housekeeping Hold</option>
                    <option value="Maintenance">Under Maintenance</option>
                    {(!permissions.isHousekeepingOnly ||
                      selectedRoom.status === 'Reserved' ||
                      selectedRoom.status === 'Occupied') && (
                      <>
                        <option value="Reserved">Reserved</option>
                        <option value="Occupied">Occupied</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {!permissions.isHousekeepingOnly && (
                <div>
                  <label className="block font-medium text-[#242724] mb-1">
                    Nightly Room Tariff (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={roomTariffEdit}
                    onChange={(e) => setRoomTariffEdit(Number(e.target.value) || 0)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-[#242724] mb-1">
                  Room / Maintenance Notes
                </label>
                <textarea
                  rows={2}
                  value={roomNotesEdit}
                  onChange={(e) => setRoomNotesEdit(e.target.value)}
                  className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>

              {/* SECTION F: ROLE-AUTHORIZED QUICK ACTIONS */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSaveRoom()}
                  disabled={savingRoom}
                  className="flex-1 min-w-[160px] min-h-[40px] bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
                >
                  {savingRoom ? 'Updating Room...' : 'Save Room State'}
                </button>

                {permissions.canManageBookings &&
                  selectedRoomSnapshot.displayStatus !== 'Maintenance' && (
                    <>
                      {!selectedRoomSnapshot.occupiedOrReservedToday && (
                        <button
                          type="button"
                          onClick={() => {
                            const rNo = selectedRoom.roomNumber;
                            setSelectedRoom(null);
                            openNewBookingModal(
                              rNo,
                              todayKolkata,
                              addKolkataDaysIso(1, todayKolkata, kolkataTickMs)
                            );
                          }}
                          className="min-h-[40px] px-3.5 border border-[#A88A5C] text-[#202D29] font-medium cursor-pointer"
                        >
                          Walk-In Today
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const rNo = selectedRoom.roomNumber;
                          const futureStart = addKolkataDaysIso(1, todayKolkata, kolkataTickMs);
                          setSelectedRoom(null);
                          openNewBookingModal(
                            rNo,
                            futureStart,
                            addKolkataDaysIso(1, futureStart, kolkataTickMs)
                          );
                        }}
                        className="min-h-[40px] px-3.5 border border-[#202D29]/25 text-[#202D29] font-medium cursor-pointer"
                      >
                        Reserve Future Dates
                      </button>
                    </>
                  )}
              </div>
            </div>

            {/* SECTION D: BOOKING HISTORY (PAGINATED + EARLY-CHECKOUT RELEASE) */}
            {!permissions.isHousekeepingOnly && selectedRoomSnapshot.pastBookings.length > 0 && (
              <div className="pt-3 border-t border-[#202D29]/10 space-y-2">
                <p className="font-medium text-[#202D29] flex items-center gap-1.5">
                  <BedDouble className="w-3.5 h-3.5 text-[#8C7046]" />
                  <span>
                    Booking History ({selectedRoomSnapshot.pastBookings.length})
                  </span>
                </p>
                <div className="space-y-1.5">
                  {selectedRoomSnapshot.pastBookings.slice(0, historyPageLimit).map((b) => {
                    const hasRetainedDates =
                      b.status === 'Checked Out' &&
                      b.earlyCheckOut === true &&
                      b.earlyCheckOutReleasedRemaining === false &&
                      todayKolkata < b.checkOutDate;
                    return (
                      <div
                        key={b.id}
                        className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRoom(null);
                              setFolioBooking(b);
                            }}
                            className="min-w-0 text-left hover:underline cursor-pointer"
                          >
                            <p className="font-medium text-[#202D29] truncate">{b.guestName}</p>
                            <p className="text-[10px] text-[#6F7D70] tabular-nums">
                              {b.reference} · {b.checkInDate} → {b.checkOutDate}
                            </p>
                          </button>
                          <span className="px-1.5 py-0.5 bg-white border border-[#202D29]/15 text-[10px] shrink-0">
                            {b.status}
                          </span>
                        </div>
                        {hasRetainedDates && permissions.canManageBookings && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#202D29]/10 text-[10px]">
                            <span className="text-amber-900">
                              Early check-out: remaining dates ({todayKolkata} → {b.checkOutDate})
                              still held
                            </span>
                            <button
                              type="button"
                              disabled={releasingEarlyId === b.id}
                              onClick={() => void handleReleaseEarlyCheckoutDates(b)}
                              className="px-2 py-1 bg-amber-100 border border-amber-300 text-amber-950 font-medium cursor-pointer disabled:opacity-50"
                            >
                              {releasingEarlyId === b.id
                                ? 'Releasing...'
                                : 'Release Remaining Nights'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {selectedRoomSnapshot.pastBookings.length > historyPageLimit && (
                  <button
                    type="button"
                    onClick={() => setHistoryPageLimit((n) => n + 5)}
                    className="w-full py-2 border border-[#202D29]/20 text-[11px] font-medium text-[#202D29] hover:border-[#A88A5C] cursor-pointer"
                  >
                    Load More History (
                    {selectedRoomSnapshot.pastBookings.length - historyPageLimit} remaining)
                  </button>
                )}
              </div>
            )}

            {roomAuditHistory.length > 0 && (
              <div className="pt-3 border-t border-[#202D29]/10 space-y-2">
                <p className="font-medium text-[#202D29] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#8C7046]" />
                  <span>Operational Activity History</span>
                </p>
                <div className="space-y-1.5">
                  {roomAuditHistory.map((log) => (
                    <div
                      key={log.id}
                      className="p-2 bg-[#FCFAF6] border border-[#202D29]/10 text-[10px] space-y-0.5"
                    >
                      <p className="font-medium text-[#202D29]">{log.newSummary || log.action}</p>
                      <p className="text-[#6F7D70] tabular-nums">
                        {log.actorEmail} ·{' '}
                        {log.createdAt && !Number.isNaN(Date.parse(log.createdAt))
                          ? new Date(log.createdAt).toLocaleString()
                          : 'Pending sync'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOOKING CREATE / EDIT / CONVERT MODAL */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveBooking(e)}
            className="bg-white border border-[#202D29]/15 max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
              <div>
                <h3 className="font-display text-xl text-[#202D29]">
                  {editingBooking ? `Edit Booking ${editingBooking.reference}` : 'Create PMS Booking'}
                </h3>
                {sourceEnquiryRef && (
                  <p className="text-[11px] text-[#8C7046] mt-0.5">
                    Converting Enquiry {sourceEnquiryRef} · Requested {bRequestedRoomsHint} room(s)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSyncError('');
                  setBookingModalOpen(false);
                }}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {syncError && (
              <div className="p-3 bg-red-50 border border-red-300 text-red-900 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                <span>{syncError}</span>
              </div>
            )}

            {modalConflicts.length > 0 && (
              <div className="p-3 bg-red-50 border border-red-300 text-red-900 space-y-2">
                <p>{modalConflicts[0]}</p>
                {suggestedReplacementRooms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="font-medium text-[11px]">Suggested Open Rooms:</span>
                    {suggestedReplacementRooms.slice(0, 6).map((sr) => (
                      <button
                        key={sr.roomNumber}
                        type="button"
                        onClick={() =>
                          setBRooms((prev) =>
                            prev.filter((rNo) =>
                              findRoomConflicts({
                                rooms,
                                bookings,
                                requestedRooms: [rNo],
                                checkInDate: bCheckIn,
                                checkOutDate: bCheckOut,
                                excludeBookingId: editingBooking?.id,
                              }).length === 0
                            ).concat(sr.roomNumber)
                          )
                        }
                        className="px-2 py-0.5 bg-white border border-red-300 text-red-950 font-mono text-[11px] cursor-pointer"
                      >
                        Switch to {sr.roomNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Guest Full Name *</label>
                <input
                  type="text"
                  required
                  value={bGuestName}
                  onChange={(e) => setBGuestName(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={bGuestPhone}
                  onChange={(e) => setBGuestPhone(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Booking Ref</label>
                <input
                  type="text"
                  value={bRef}
                  onChange={(e) => setBRef(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={bGuestEmail}
                  onChange={(e) => setBGuestEmail(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Room Category</label>
                <input
                  type="text"
                  readOnly
                  value="Furnished AC Double Room"
                  className="w-full h-10 px-3 bg-[#F6F4EF] border border-[#202D29]/15 text-[#525852]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium mb-1">Check-In Date</label>
                <input
                  type="date"
                  value={bCheckIn}
                  onChange={(e) => setBCheckIn(e.target.value)}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Check-Out Date</label>
                <input
                  type="date"
                  value={bCheckOut}
                  onChange={(e) => setBCheckOut(e.target.value)}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Booking Kind</label>
                <select
                  value={bKind}
                  onChange={(e) =>
                    setBKind(e.target.value as PmsBookingRecord['bookingKind'])
                  }
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="Room Stay">Room Stay</option>
                  <option value="Corporate Group">Corporate Group</option>
                  <option value="Banquet Event">Banquet Event</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Booking Status</label>
                <select
                  value={bStatus}
                  onChange={(e) => setBStatus(e.target.value as PmsBookingStatus)}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="Pending">Pending Hold</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Checked In">Checked In Now</option>
                  {editingBooking && (
                    <>
                      <option value="Checked Out">Checked Out</option>
                      <option value="Cancelled">Cancelled</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            {(bStatus === 'Reserved' || bStatus === 'Pending') && (
              <div className="p-3 bg-amber-50 border border-amber-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-amber-950 mb-1">
                    Hold Expiry Date (Optional — blank = indefinite hold)
                  </label>
                  <input
                    type="date"
                    value={bHoldDate}
                    onChange={(e) => setBHoldDate(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-amber-300"
                  />
                </div>
                <div>
                  <label className="block font-medium text-amber-950 mb-1">
                    Hold Cutoff Time
                  </label>
                  <input
                    type="time"
                    value={bHoldTime}
                    onChange={(e) => setBHoldTime(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-amber-300"
                  />
                </div>
              </div>
            )}

            {/* Room Selection Grid */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <p className="font-medium">
                  Assign Rooms ({bRooms.length} selected
                  {bRequestedRoomsHint > 1 ? ` · Target: ${bRequestedRoomsHint}` : ''}) — unavailable rooms blocked
                </p>
                {suggestedReplacementRooms.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const pickCount = Math.max(1, bRequestedRoomsHint || 1);
                      const cleanFirst = suggestedReplacementRooms.slice(0, pickCount).map((r) => r.roomNumber);
                      setBRooms(cleanFirst);
                    }}
                    className="text-[11px] text-[#8C7046] hover:underline cursor-pointer"
                  >
                    Auto-Select {Math.max(1, bRequestedRoomsHint)} Clean Open Room(s)
                  </button>
                )}
              </div>
              {bDateRevalidationNotice && (
                <div className="mb-2 p-2.5 bg-amber-50 border border-amber-300 text-[11px] text-amber-950 flex items-start justify-between gap-2">
                  <span>{bDateRevalidationNotice}</span>
                  <button
                    type="button"
                    onClick={() => setBDateRevalidationNotice('')}
                    className="underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 gap-1.5 max-h-56 overflow-y-auto p-2 bg-[#FCFAF6] border border-[#202D29]/15">
                {rooms.map((r) => {
                  const chosen = bRooms.includes(r.roomNumber);
                  const avail = modalRoomAvailabilityMap.get(r.roomNumber);
                  const conflict = Boolean(!chosen && avail && !avail.availableForRequestedDates);
                  const isDirty = r.housekeeping === 'Needs Cleaning';
                  const tag = conflict
                    ? avail?.pendingReleaseBlock
                      ? 'Pending Rel'
                      : avail?.earlyRetainedBlock
                        ? 'Retained'
                        : r.status === 'Maintenance'
                          ? 'Maint'
                          : 'Blocked'
                    : isDirty
                      ? 'HK Clean'
                      : avail?.nextReservation
                        ? `Next ${avail.nextReservation.checkInDate.slice(5)}`
                        : 'Ready';

                  return (
                    <button
                      key={r.roomNumber}
                      type="button"
                      disabled={conflict}
                      title={`Room ${r.roomNumber} · Floor ${r.floor} · ${r.category} · ${r.housekeeping} · ${avail?.availabilityReason || 'Available'}`}
                      onClick={() =>
                        setBRooms((prev) =>
                          prev.includes(r.roomNumber)
                            ? prev.filter((x) => x !== r.roomNumber)
                            : [...prev, r.roomNumber]
                        )
                      }
                      className={`min-h-[44px] px-1.5 py-1 text-left border cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        chosen
                          ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                          : conflict
                            ? 'bg-red-50 border-red-200 text-red-800'
                            : isDirty
                              ? 'bg-amber-50 border-amber-300 text-amber-950'
                              : 'bg-white border-[#202D29]/20 text-[#202D29]'
                      }`}
                    >
                      <span className="block font-mono text-xs font-semibold leading-tight">
                        {r.roomNumber}
                      </span>
                      <span className="block text-[9px] truncate opacity-80 leading-tight mt-0.5">
                        {tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium mb-1">Adults</label>
                <input
                  type="number"
                  min={1}
                  value={bAdults}
                  onChange={(e) => setBAdults(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Children</label>
                <input
                  type="number"
                  min={0}
                  value={bChildren}
                  onChange={(e) => setBChildren(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Nightly Rate (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={bRate}
                  onChange={(e) => setBRate(Number(e.target.value) || 0)}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Discount (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={bDiscount}
                  onChange={(e) => setBDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                />
              </div>
            </div>

            {!editingBooking && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Additional Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={bExtraInitialAmt}
                    onChange={(e) => setBExtraInitialAmt(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Charge Label</label>
                  <input
                    type="text"
                    value={bExtraInitialLabel}
                    onChange={(e) => setBExtraInitialLabel(e.target.value)}
                    placeholder="Extra bed, early check-in..."
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Advance Paid (₹)</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min={0}
                      value={bAdvance}
                      onChange={(e) => setBAdvance(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full h-10 px-2 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                    />
                    <select
                      value={bAdvanceMethod}
                      onChange={(e) =>
                        setBAdvanceMethod(e.target.value as PmsPaymentEntry['method'])
                      }
                      aria-label="Advance payment mode"
                      className="h-10 px-1.5 bg-[#FCFAF6] border border-[#202D29]/20"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="p-3 bg-[#F2EEE5] border border-[#A88A5C]/40 flex flex-wrap justify-between gap-2 tabular-nums">
              <span>
                {modalPreviewFinancials.nights} night(s) × {Math.max(1, bRooms.length || 1)} room(s) ·{' '}
                {bAdults} adult(s){bChildren > 0 ? `, ${bChildren} child` : ''}
              </span>
              <span className="font-semibold text-[#202D29]">
                Total ₹{modalPreviewFinancials.totalAmount.toLocaleString('en-IN')} · Balance ₹
                {modalPreviewFinancials.balanceAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <div>
              <label className="block font-medium mb-1">Staff &amp; Guest Notes</label>
              <textarea
                rows={2}
                value={bNotes}
                onChange={(e) => setBNotes(e.target.value)}
                className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="px-4 h-10 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBooking || modalConflicts.length > 0}
                className="px-5 h-10 bg-[#202D29] text-[#FCFAF6] font-medium disabled:opacity-50 cursor-pointer"
              >
                {savingBooking ? 'Saving Transaction...' : 'Save Booking'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CHECK-IN HOUSEKEEPING READINESS PROMPT MODAL */}
      {checkInPromptBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/20 max-w-md w-full p-6 space-y-4 text-xs">
            <h3 className="font-display text-xl text-[#202D29]">Housekeeping Verification</h3>
            <p className="text-[#525852] leading-relaxed">
              Room(s){' '}
              <strong className="text-[#202D29]">
                {checkInPromptBooking.roomNumbers.join(', ')}
              </strong>{' '}
              for guest <strong>{checkInPromptBooking.guestName}</strong> are currently marked{' '}
              <strong>Needs Cleaning</strong>. Confirm how front desk would like to proceed:
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                disabled={checkInBusy}
                onClick={() => void confirmDirtyCheckInOverride(true)}
                className="min-h-[40px] px-4 bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
              >
                {checkInBusy ? 'Processing...' : 'Mark Room Clean & Complete Check-In'}
              </button>
              <button
                type="button"
                disabled={checkInBusy}
                onClick={() => void confirmDirtyCheckInOverride(false)}
                className="min-h-[40px] px-4 bg-amber-100 border border-amber-300 text-amber-950 font-medium cursor-pointer"
              >
                Proceed with Front Desk Override
              </button>
              <button
                type="button"
                disabled={checkInBusy}
                onClick={() => setCheckInPromptBooking(null)}
                className="min-h-[38px] px-4 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHECK-OUT SETTLEMENT MODAL */}
      {checkOutModalBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/20 max-w-lg w-full p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between pb-3 border-b border-[#202D29]/10">
              <div>
                <p className="font-mono text-[#8C7046]">{checkOutModalBooking.reference}</p>
                <h3 className="font-display text-xl text-[#202D29]">
                  Check-Out &amp; Final Settlement — {checkOutModalBooking.guestName}
                </h3>
                <p className="text-[#6F7D70] mt-0.5 tabular-nums">
                  Rooms: {checkOutModalBooking.roomNumbers.join(', ')} ·{' '}
                  {checkOutModalBooking.checkInDate} → {checkOutModalBooking.checkOutDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckOutModalBooking(null)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Total Folio</p>
                <p className="font-mono font-bold text-sm text-[#202D29]">
                  ₹{checkOutModalBooking.totalAmount.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-2.5 bg-emerald-50 border border-emerald-200">
                <p className="text-emerald-900">Already Paid</p>
                <p className="font-mono font-bold text-sm text-emerald-950">
                  ₹{checkOutModalBooking.paidAmount.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-2.5 bg-amber-50 border border-amber-200">
                <p className="text-amber-900">Pending Balance</p>
                <p className="font-mono font-bold text-sm text-amber-950">
                  ₹{checkOutModalBooking.balanceAmount.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {permissions.canManagePayments && (
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/15 space-y-2.5">
                <p className="font-medium text-[#202D29]">
                  Collect Final Payment at Check-Out (Enter 0 if already settled / post-bill)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#6F7D70] mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={coFinalPayAmt}
                      onChange={(e) => setCoFinalPayAmt(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6F7D70] mb-1">Payment Method</label>
                    <select
                      value={coFinalPayMethod}
                      onChange={(e) =>
                        setCoFinalPayMethod(e.target.value as PmsPaymentEntry['method'])
                      }
                      className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>
                <input
                  type="text"
                  value={coFinalPayNote}
                  onChange={(e) => setCoFinalPayNote(e.target.value)}
                  placeholder="Receipt reference / settlement note..."
                  className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                />
              </div>
            )}

            {checkOutModalBooking && todayKolkata < checkOutModalBooking.checkOutDate && (
              <div className="p-3 bg-amber-50 border border-amber-300 space-y-2.5">
                <p className="font-semibold text-amber-950">
                  Early Check-Out Decision (Scheduled Check-Out: {checkOutModalBooking.checkOutDate} · Actual: {todayKolkata} IST)
                </p>

                <div className="space-y-1.5">
                  <label className="flex items-start gap-2 p-2 bg-white border border-emerald-300 cursor-pointer">
                    <input
                      type="radio"
                      name="earlyCoPolicy"
                      checked={coReleaseRemainingDates}
                      onChange={() => setCoReleaseRemainingDates(true)}
                      className="mt-0.5 accent-[#202D29]"
                    />
                    <span>
                      <strong className="text-emerald-950">Release Remaining Nights to Inventory (Recommended)</strong>
                      <span className="block text-[11px] text-[#525852]">
                        Frees {todayKolkata} → {checkOutModalBooking.checkOutDate} after housekeeping marks the room Clean.
                      </span>
                    </span>
                  </label>

                  {coReleaseRemainingDates && (
                    <label className="flex items-center gap-2 pl-6 text-[11px] text-[#525852] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={coReleaseImmediately}
                        onChange={(e) => setCoReleaseImmediately(e.target.checked)}
                        className="accent-[#202D29]"
                      />
                      <span>Release immediately now without waiting for housekeeping Clean</span>
                    </label>
                  )}

                  <label className="flex items-start gap-2 p-2 bg-white border border-amber-300 cursor-pointer">
                    <input
                      type="radio"
                      name="earlyCoPolicy"
                      checked={!coReleaseRemainingDates}
                      onChange={() => {
                        setCoReleaseRemainingDates(false);
                        setCoReleaseImmediately(false);
                      }}
                      className="mt-0.5 accent-[#202D29]"
                    />
                    <span>
                      <strong className="text-amber-950">Retain Remaining Nights / Keep Inventory Blocked</strong>
                      <span className="block text-[11px] text-[#525852]">
                        Clears guest occupancy today while keeping remaining nights reserved (requires reason).
                      </span>
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-amber-950 mb-0.5">
                      Early Departure Reason
                    </label>
                    <input
                      type="text"
                      value={coEarlyReason}
                      onChange={(e) => setCoEarlyReason(e.target.value)}
                      placeholder="e.g. Travel change, completed work..."
                      className="w-full h-8 px-2 bg-white border border-amber-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-amber-950 mb-0.5">
                      {coReleaseRemainingDates ? 'Staff Notes (Optional)' : 'Retention Authorization Reason (Required)'}
                    </label>
                    <input
                      type="text"
                      value={coReleaseRemainingDates ? coEarlyNotes : coRetainedReason}
                      onChange={(e) =>
                        coReleaseRemainingDates
                          ? setCoEarlyNotes(e.target.value)
                          : setCoRetainedReason(e.target.value)
                      }
                      placeholder={
                        coReleaseRemainingDates
                          ? 'Optional handover notes...'
                          : 'Required: why block remaining nights?'
                      }
                      className="w-full h-8 px-2 bg-white border border-amber-300"
                    />
                  </div>
                </div>

                <p className="text-[10px] text-amber-900">
                  Financial safety: Original contracted dates, room tariff, and payment history are preserved. No automatic refund is triggered.
                </p>
              </div>
            )}

            <p className="text-[11px] text-[#525852]">
              Confirming check-out will finalize the folio, mark the booking Checked Out, release active
              room occupancy, and queue room(s) into <strong>Needs Cleaning</strong>.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setCheckOutModalBooking(null)}
                className="px-4 h-10 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={coBusy}
                onClick={() => void confirmCheckOut()}
                className="px-5 h-10 bg-[#A88A5C] text-[#FCFAF6] font-medium cursor-pointer disabled:opacity-60"
              >
                {coBusy ? 'Checking Out...' : 'Confirm Check-Out & Release Room'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAY EXTENSION MODAL */}
      {extendStayModalBooking && (
        <div className="fixed inset-0 z-[55] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/20 max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between pb-3 border-b border-[#202D29]/10">
              <div>
                <p className="font-mono text-[#8C7046]">{extendStayModalBooking.reference}</p>
                <h3 className="font-display text-xl text-[#202D29]">
                  Extend Stay — {extendStayModalBooking.guestName}
                </h3>
                <p className="text-[#6F7D70] mt-0.5 tabular-nums">
                  Current: {extendStayModalBooking.checkInDate} →{' '}
                  {extendStayModalBooking.checkOutDate} · Rooms:{' '}
                  {extendStayModalBooking.roomNumbers.join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExtendStayModalBooking(null)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {syncError && (
              <div className="p-2.5 bg-red-50 border border-red-300 text-red-900">
                {syncError}
              </div>
            )}

            <div>
              <label className="block font-medium text-[#202D29] mb-1">
                New Check-Out Date (Must be after {extendStayModalBooking.checkOutDate})
              </label>
              <input
                type="date"
                min={addKolkataDaysIso(1, extendStayModalBooking.checkOutDate, kolkataTickMs)}
                value={extendStayNewDate}
                onChange={(e) => setExtendStayNewDate(e.target.value)}
                className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            {(() => {
              if (!extendStayNewDate || extendStayNewDate <= extendStayModalBooking.checkOutDate) {
                return (
                  <p className="text-amber-800">
                    Select a date strictly after {extendStayModalBooking.checkOutDate}.
                  </p>
                );
              }
              const extConflicts = findRoomConflicts({
                rooms,
                bookings,
                requestedRooms: extendStayModalBooking.roomNumbers,
                checkInDate: extendStayModalBooking.checkOutDate,
                checkOutDate: extendStayNewDate,
                excludeBookingId: extendStayModalBooking.id,
              });
              if (extConflicts.length > 0) {
                return (
                  <div className="p-2.5 bg-red-50 border border-red-300 text-red-900">
                    {extConflicts[0]}
                  </div>
                );
              }
              const previewCalc = computeBookingFinancials({
                checkInDate: extendStayModalBooking.checkInDate,
                checkOutDate: extendStayNewDate,
                roomCount: Math.max(1, extendStayModalBooking.roomNumbers.length),
                nightlyRate: extendStayModalBooking.nightlyRate,
                extraCharges: extendStayModalBooking.extraCharges,
                extraChargesAmountOverride: extendStayModalBooking.extraChargesAmount,
                discountAmount: extendStayModalBooking.discountAmount,
                payments: extendStayModalBooking.payments,
                paidAmountOverride: extendStayModalBooking.paidAmount,
              });
              return (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1 tabular-nums">
                  <p className="font-medium">Rooms are open for extension dates.</p>
                  <p>
                    Updated Stay: {previewCalc.nights} night(s) · Total ₹
                    {previewCalc.totalAmount.toLocaleString('en-IN')} · New Balance ₹
                    {previewCalc.balanceAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              );
            })()}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setExtendStayModalBooking(null)}
                className="px-4 h-10 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  extendStayBusy ||
                  !extendStayNewDate ||
                  extendStayNewDate <= extendStayModalBooking.checkOutDate
                }
                onClick={() => void confirmExtendStay()}
                className="px-5 h-10 bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer disabled:opacity-50"
              >
                {extendStayBusy ? 'Extending...' : 'Confirm Extension'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE FOLIO RECEIPT MODAL */}
      {printPreviewBooking && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4 sri-print-folio-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Printable folio receipt for ${printPreviewBooking.reference}`}
        >
          <div className="bg-white max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 text-xs border border-[#202D29]/20 sri-print-folio">
            <div className="flex items-start justify-between pb-3 border-b border-[#202D29]/15 print:border-black">
              <div>
                <p className="font-display text-2xl text-[#202D29]">{settings.name}</p>
                <p className="text-[11px] text-[#525852]">{settings.addressFull}</p>
                <p className="text-[11px] text-[#525852] tabular-nums">
                  {settings.mobileDisplay} · {settings.email}
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 h-9 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  aria-label="Close printable folio receipt"
                  onClick={() => setPrintPreviewBooking(null)}
                  className="w-9 h-9 border border-[#202D29]/20 inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-[#FCFAF6] p-3.5 border border-[#202D29]/10">
              <div>
                <p className="text-[#6F7D70]">Guest Details</p>
                <p className="font-semibold text-sm text-[#202D29]">
                  {printPreviewBooking.guestName}
                </p>
                <p className="font-mono text-[#525852]">{printPreviewBooking.guestPhone}</p>
                {printPreviewBooking.guestEmail && <p>{printPreviewBooking.guestEmail}</p>}
              </div>
              <div className="text-right tabular-nums">
                <p className="text-[#6F7D70]">Booking Folio Ref</p>
                <p className="font-mono font-bold text-[#202D29]">
                  {printPreviewBooking.reference}
                </p>
                <p>
                  Stay: {printPreviewBooking.checkInDate} → {printPreviewBooking.checkOutDate} (
                  {printPreviewBooking.nights}N)
                </p>
                <p>Rooms: {printPreviewBooking.roomNumbers.join(', ') || 'Unassigned'}</p>
              </div>
            </div>

            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#202D29]/15 text-[#6F7D70]">
                  <th className="py-2 font-medium">Particulars</th>
                  <th className="py-2 font-medium text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202D29]/10 font-mono tabular-nums">
                <tr>
                  <td className="py-2 font-sans">
                    Room Tariff ({printPreviewBooking.nights} night ×{' '}
                    {Math.max(1, printPreviewBooking.roomNumbers.length)} room @ ₹
                    {printPreviewBooking.nightlyRate})
                  </td>
                  <td className="py-2 text-right">
                    ₹{printPreviewBooking.baseAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
                {(printPreviewBooking.extraCharges || []).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 font-sans">{c.label}</td>
                    <td className="py-2 text-right">₹{c.amount.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
                {printPreviewBooking.discountAmount > 0 && (
                  <tr>
                    <td className="py-2 font-sans text-emerald-800">Authorized Discount</td>
                    <td className="py-2 text-right text-emerald-800">
                      -₹{printPreviewBooking.discountAmount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="border-t-2 border-[#202D29]/20 font-mono tabular-nums">
                <tr>
                  <td className="py-2 font-sans font-bold">Net Payable Total</td>
                  <td className="py-2 text-right font-bold">
                    ₹{printPreviewBooking.totalAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-sans text-emerald-900">Amount Paid</td>
                  <td className="py-1.5 text-right text-emerald-900">
                    ₹{printPreviewBooking.paidAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-sans font-semibold text-amber-900">Balance Due</td>
                  <td className="py-1.5 text-right font-semibold text-amber-900">
                    ₹{printPreviewBooking.balanceAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* GUEST FOLIO, PAYMENTS & CHECK-IN/OUT DRAWER */}
      {folioBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white w-full max-w-lg h-full overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between pb-3 border-b border-[#202D29]/10">
              <div>
                <p className="font-mono text-[#8C7046]">{folioBooking.reference}</p>
                <h3 className="font-display text-2xl text-[#202D29]">
                  {folioBooking.guestName}
                </h3>
                <p className="text-[#6F7D70] tabular-nums">
                  Rooms: {folioBooking.roomNumbers.join(', ') || 'None'} ·{' '}
                  {folioBooking.checkInDate} → {folioBooking.checkOutDate} ({folioBooking.nights}N)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintPreviewBooking(folioBooking)}
                  title="Print / Download Guest Folio"
                  aria-label="Print or download guest folio"
                  className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Close guest folio drawer"
                  onClick={() => {
                    setFolioBooking(null);
                    setConfirmCancel(false);
                  }}
                  className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Financial Breakdown */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Total Folio</p>
                <p className="font-mono text-base font-bold text-[#202D29] tabular-nums">
                  ₹{folioBooking.totalAmount.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200">
                <p className="text-emerald-900">Collected</p>
                <p className="font-mono text-base font-bold text-emerald-950 tabular-nums">
                  ₹{folioBooking.paidAmount.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200">
                <p className="text-amber-900">Balance Due</p>
                <p className="font-mono text-base font-bold text-amber-950 tabular-nums">
                  ₹{folioBooking.balanceAmount.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10 text-[11px] text-[#525852] flex flex-wrap justify-between gap-2 tabular-nums">
              <span>Base: ₹{folioBooking.baseAmount.toLocaleString('en-IN')}</span>
              <span>Extras: ₹{folioBooking.extraChargesAmount.toLocaleString('en-IN')}</span>
              <span>Discount: ₹{folioBooking.discountAmount.toLocaleString('en-IN')}</span>
              <span>Status: {folioBooking.paymentStatus}</span>
            </div>

            {/* Extra Charges */}
            <div className="space-y-2 border-t border-[#202D29]/10 pt-3">
              <p className="font-medium text-[#202D29]">Add Room Service / Extra Charge</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newChargeLabel}
                  onChange={(e) => setNewChargeLabel(e.target.value)}
                  placeholder="e.g. Room Dining / Extra Bed / Laundry"
                  className="flex-1 h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
                <input
                  type="number"
                  min={1}
                  value={newChargeAmt}
                  onChange={(e) => setNewChargeAmt(e.target.value)}
                  placeholder="₹"
                  className="w-24 h-9 px-2 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                />
                <button
                  type="button"
                  disabled={folioBusy || !newChargeLabel.trim() || !Number(newChargeAmt)}
                  onClick={async () => {
                    setFolioBusy(true);
                    try {
                      await addExtraChargeTransaction({
                        booking: folioBooking,
                        charge: {
                          id: `chg-${Date.now()}`,
                          label: newChargeLabel.trim(),
                          amount: Number(newChargeAmt),
                          addedBy: actorEmail,
                          addedAt: new Date().toISOString(),
                        },
                        actorEmail,
                        actorRole,
                      });
                      setNewChargeLabel('');
                      setNewChargeAmt('');
                    } catch (err) {
                      setSyncError(err instanceof Error ? err.message : 'Failed to add extra charge.');
                    } finally {
                      setFolioBusy(false);
                    }
                  }}
                  className="px-3 h-9 bg-[#202D29] text-[#FCFAF6] disabled:opacity-45 cursor-pointer"
                >
                  Add
                </button>
              </div>
              {(folioBooking.extraCharges || []).length > 0 && (
                <div className="text-[11px] text-[#525852] space-y-1 pt-1">
                  {folioBooking.extraCharges?.map((c) => (
                    <div key={c.id} className="flex justify-between">
                      <span>{c.label}</span>
                      <span className="font-mono tabular-nums">₹{c.amount}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Authorized Discount Adjustment */}
            {permissions.canManagePayments && folioBooking.status !== 'Cancelled' && (
              <div className="space-y-2 border-t border-[#202D29]/10 pt-3">
                <p className="font-medium text-[#202D29]">Update Authorized Discount</p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    value={discountEditAmt}
                    onChange={(e) => setDiscountEditAmt(e.target.value)}
                    placeholder={`Current: ₹${folioBooking.discountAmount}`}
                    className="w-32 h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                  <input
                    type="text"
                    value={discountEditReason}
                    onChange={(e) => setDiscountEditReason(e.target.value)}
                    placeholder="Reason / Approval note"
                    className="flex-1 h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                  <button
                    type="button"
                    disabled={folioBusy || discountEditAmt === ''}
                    onClick={async () => {
                      setFolioBusy(true);
                      try {
                        await updateBookingDiscountTransaction({
                          booking: folioBooking,
                          nextDiscountAmount: Number(discountEditAmt) || 0,
                          reason: discountEditReason.trim(),
                          actorEmail,
                          actorRole,
                        });
                        setDiscountEditAmt('');
                        setDiscountEditReason('');
                      } catch (err) {
                        setSyncError(
                          err instanceof Error ? err.message : 'Failed to update discount.'
                        );
                      } finally {
                        setFolioBusy(false);
                      }
                    }}
                    className="px-3 h-9 border border-[#202D29]/25 text-[#202D29] font-medium disabled:opacity-45 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}

            {/* Payment & Refund Ledger */}
            {permissions.canManagePayments && (
              <div className="space-y-2 border-t border-[#202D29]/10 pt-3">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-[#202D29] flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#8C7046]" />
                    <span>Record Payment / Refund</span>
                  </p>
                  <div className="inline-flex border border-[#202D29]/20">
                    <button
                      type="button"
                      onClick={() => setNewPayKind('Payment')}
                      className={`px-2 py-0.5 text-[10px] cursor-pointer ${
                        newPayKind === 'Payment' ? 'bg-[#202D29] text-[#FCFAF6]' : 'bg-white'
                      }`}
                    >
                      Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewPayKind('Refund')}
                      className={`px-2 py-0.5 text-[10px] cursor-pointer ${
                        newPayKind === 'Refund' ? 'bg-red-700 text-white' : 'bg-white'
                      }`}
                    >
                      Refund
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={newPayAmt}
                    onChange={(e) => setNewPayAmt(e.target.value)}
                    placeholder="Amount ₹"
                    className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                  <select
                    value={newPayMethod}
                    onChange={(e) =>
                      setNewPayMethod(e.target.value as PmsPaymentEntry['method'])
                    }
                    className="h-9 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                  <button
                    type="button"
                    disabled={folioBusy || !Number(newPayAmt)}
                    onClick={async () => {
                      setFolioBusy(true);
                      setSyncError('');
                      try {
                        const trimmedNote = newPayNote.trim();
                        await addPaymentTransaction({
                          booking: folioBooking,
                          payment: {
                            id: `pay-${Date.now()}`,
                            amount: Number(newPayAmt),
                            method: newPayMethod,
                            kind: newPayKind,
                            ...(trimmedNote ? { note: trimmedNote } : {}),
                            recordedBy: actorEmail,
                            recordedAt: new Date().toISOString(),
                          },
                          actorEmail,
                          actorRole,
                        });
                        setNewPayAmt('');
                        setNewPayNote('');
                      } catch (err) {
                        setSyncError(err instanceof Error ? err.message : 'Failed to record entry.');
                      } finally {
                        setFolioBusy(false);
                      }
                    }}
                    className={`h-9 text-white disabled:opacity-45 cursor-pointer ${
                      newPayKind === 'Refund' ? 'bg-red-700' : 'bg-emerald-800'
                    }`}
                  >
                    {newPayKind === 'Refund' ? 'Log Refund' : 'Record Pay'}
                  </button>
                </div>
                <input
                  type="text"
                  value={newPayNote}
                  onChange={(e) => setNewPayNote(e.target.value)}
                  placeholder="Transaction ref / note (optional)"
                  className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
                {(folioBooking.payments || []).length > 0 && (
                  <div className="text-[11px] text-[#525852] space-y-1 pt-1">
                    {folioBooking.payments?.map((p) => (
                      <div key={p.id} className="flex justify-between">
                        <span>
                          {p.kind === 'Refund' ? 'Refund · ' : ''}
                          {p.method} ({new Date(p.recordedAt).toLocaleDateString()})
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            p.kind === 'Refund' ? 'text-red-700' : 'text-emerald-800'
                          }`}
                        >
                          {p.kind === 'Refund' ? '-' : '+'}₹{p.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Hold Expiry Management */}
            {(folioBooking.status === 'Reserved' || folioBooking.status === 'Pending') && (
              <div className="p-3 bg-amber-50 border border-amber-200 space-y-2">
                <p className="font-medium text-amber-950">Reservation Hold Control</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="date"
                    value={extendHoldDate || folioBooking.holdUntilDate || todayKolkata}
                    onChange={(e) => setExtendHoldDate(e.target.value)}
                    className="h-9 px-2 bg-white border border-amber-300"
                  />
                  <input
                    type="time"
                    value={extendHoldTime}
                    onChange={(e) => setExtendHoldTime(e.target.value)}
                    className="h-9 px-2 bg-white border border-amber-300"
                  />
                  <button
                    type="button"
                    disabled={folioBusy}
                    onClick={async () => {
                      if (folioBusy) return;
                      setFolioBusy(true);
                      setSyncError('');
                      try {
                        const targetDate =
                          extendHoldDate || addKolkataDaysIso(1, todayKolkata, kolkataTickMs);
                        await extendOrReleaseHoldTransaction({
                          booking: folioBooking,
                          allRooms: rooms,
                          mode: 'extend',
                          nextHoldDate: targetDate,
                          nextHoldTime: extendHoldTime,
                          actorEmail,
                          actorRole,
                        });
                        setActionNotice(
                          `Hold extended for ${folioBooking.reference} until ${targetDate} ${extendHoldTime}.`
                        );
                      } catch (err) {
                        setSyncError(
                          err instanceof Error ? err.message : 'Failed to extend hold.'
                        );
                      } finally {
                        setFolioBusy(false);
                      }
                    }}
                    className="px-3 h-9 bg-[#202D29] text-[#FCFAF6] disabled:opacity-50 cursor-pointer"
                  >
                    {folioBusy ? 'Saving...' : 'Extend Hold'}
                  </button>
                  <button
                    type="button"
                    disabled={folioBusy}
                    onClick={async () => {
                      if (folioBusy) return;
                      setFolioBusy(true);
                      setSyncError('');
                      try {
                        await extendOrReleaseHoldTransaction({
                          booking: folioBooking,
                          allRooms: rooms,
                          mode: 'release',
                          actorEmail,
                          actorRole,
                        });
                        setActionNotice(
                          `Released held rooms for ${folioBooking.reference}.`
                        );
                      } catch (err) {
                        setSyncError(
                          err instanceof Error ? err.message : 'Failed to release rooms.'
                        );
                      } finally {
                        setFolioBusy(false);
                      }
                    }}
                    className="px-3 h-9 border border-red-400 text-red-800 disabled:opacity-50 cursor-pointer"
                  >
                    {folioBusy ? 'Releasing...' : 'Release Rooms'}
                  </button>
                </div>
              </div>
            )}

            {/* Early Check-Out Retained Dates Release inside Folio */}
            {folioBooking.status === 'Checked Out' &&
              folioBooking.earlyCheckOut === true &&
              folioBooking.earlyCheckOutReleasedRemaining === false &&
              todayKolkata < folioBooking.checkOutDate && (
                <div className="p-3 bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-amber-950">
                    Early check-out retained inventory through {folioBooking.checkOutDate}.
                  </span>
                  <button
                    type="button"
                    disabled={releasingEarlyId === folioBooking.id}
                    onClick={() => void handleReleaseEarlyCheckoutDates(folioBooking)}
                    className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer disabled:opacity-50"
                  >
                    {releasingEarlyId === folioBooking.id
                      ? 'Releasing...'
                      : 'Release Remaining Nights'}
                  </button>
                </div>
              )}

            {/* Lifecycle Transitions */}
            <div className="space-y-2.5 pt-3 border-t border-[#202D29]/10">
              {isActiveOccupancyStatus(folioBooking.status) && (
                <button
                  type="button"
                  onClick={() => openExtendStayModal(folioBooking)}
                  className="w-full min-h-[38px] border border-[#202D29]/25 text-[#202D29] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CalendarRange className="w-4 h-4 text-[#8C7046]" />
                  <span>Extend Stay Dates</span>
                </button>
              )}

              {(folioBooking.status === 'Reserved' ||
                folioBooking.status === 'Confirmed' ||
                folioBooking.status === 'Pending') && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={checkInBusy}
                    onClick={() => void initiateCheckIn(folioBooking)}
                    className="w-full min-h-[42px] bg-[#202D29] text-[#FCFAF6] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Check In Guest Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNoShowBooking(folioBooking);
                      setNoShowReason('Guest did not arrive by cutoff');
                    }}
                    className="w-full min-h-[36px] border border-amber-400 text-amber-950 bg-amber-50 font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Mark as No-Show &amp; Release Room</span>
                  </button>
                </div>
              )}

              {folioBooking.status === 'Checked In' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => openMoveRoomModal(folioBooking)}
                    className="w-full min-h-[38px] border border-[#202D29]/25 text-[#202D29] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-[#8C7046]" />
                    <span>Move / Reassign Room</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCheckOutModal(folioBooking)}
                    className="w-full min-h-[42px] bg-[#A88A5C] text-[#FCFAF6] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Settle &amp; Complete Check-Out</span>
                  </button>
                </div>
              )}

              {folioBooking.status !== 'Cancelled' && folioBooking.status !== 'Checked Out' && (
                <>
                  {!confirmCancel ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="w-full min-h-[38px] border border-red-300 text-red-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Cancel Booking &amp; Free Rooms</span>
                    </button>
                  ) : (
                    <div className="p-3 bg-red-50 border border-red-200 space-y-2">
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Cancellation reason..."
                        className="w-full h-9 px-2.5 bg-white border border-red-300"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={folioBusy}
                          onClick={async () => {
                            if (folioBusy) return;
                            setFolioBusy(true);
                            setSyncError('');
                            try {
                              await cancelBookingTransaction({
                                booking: folioBooking,
                                allRooms: rooms,
                                reason: cancelReason,
                                actorEmail,
                                actorRole,
                              });
                              setConfirmCancel(false);
                              setCancelReason('');
                              setActionNotice(
                                `Cancelled booking ${folioBooking.reference} and freed assigned rooms.`
                              );
                            } catch (err) {
                              setSyncError(
                                err instanceof Error ? err.message : 'Failed to cancel booking.'
                              );
                            } finally {
                              setFolioBusy(false);
                            }
                          }}
                          className="flex-1 h-9 bg-red-700 text-white disabled:opacity-50 cursor-pointer"
                        >
                          {folioBusy ? 'Cancelling...' : 'Confirm Cancellation'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(false)}
                          className="px-3 h-9 border border-[#202D29]/20 cursor-pointer"
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ROOM MOVE / REASSIGNMENT MODAL */}
      {moveRoomBooking && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/20 max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between pb-2 border-b border-[#202D29]/10">
              <div>
                <p className="font-mono text-[#8C7046]">{moveRoomBooking.reference}</p>
                <h3 className="font-display text-xl text-[#202D29]">Move / Reassign Room</h3>
                <p className="text-[#6F7D70] mt-0.5">{moveRoomBooking.guestName}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoveRoomBooking(null)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-medium mb-1">From Current Room</label>
                <select
                  value={moveFromRoom}
                  onChange={(e) => setMoveFromRoom(e.target.value)}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                >
                  {moveRoomBooking.roomNumbers.map((rNo) => (
                    <option key={rNo} value={rNo}>
                      Room {rNo}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">To Available Room</label>
                <select
                  value={moveToRoom}
                  onChange={(e) => setMoveToRoom(e.target.value)}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                >
                  <option value="">Select destination room...</option>
                  {rooms
                    .filter((r) => !moveRoomBooking.roomNumbers.includes(r.roomNumber))
                    .map((r) => {
                      const avail = getRoomAvailability({
                        room: r,
                        bookings,
                        checkIn: todayKolkata,
                        checkOut:
                          moveRoomBooking.checkOutDate > todayKolkata
                            ? moveRoomBooking.checkOutDate
                            : addKolkataDaysIso(1, todayKolkata, kolkataTickMs),
                        asOf: todayKolkata,
                        nowMs: kolkataTickMs,
                        excludeBookingId: moveRoomBooking.id,
                      });
                      return (
                        <option
                          key={r.roomNumber}
                          value={r.roomNumber}
                          disabled={!avail.availableForRequestedDates}
                        >
                          Room {r.roomNumber} (F{r.floor} · {r.housekeeping})
                          {!avail.availableForRequestedDates ? ` — ${avail.availabilityReason}` : ''}
                        </option>
                      );
                    })}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Move Reason</label>
                <input
                  type="text"
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  placeholder="e.g. AC issue, guest requested higher floor..."
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <p className="text-[11px] text-[#525852]">
                Folio, charges, and payment history continue unchanged. Room {moveFromRoom || '—'} will move into <strong>Needs Cleaning</strong>.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setMoveRoomBooking(null)}
                className="px-4 h-9 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!moveToRoom || moveBusy}
                onClick={() => void confirmMoveRoom()}
                className="px-4 h-9 bg-[#202D29] text-[#FCFAF6] font-medium disabled:opacity-50 cursor-pointer"
              >
                {moveBusy ? 'Moving...' : 'Confirm Room Move'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NO-SHOW CONFIRMATION MODAL */}
      {noShowBooking && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/20 max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between pb-2 border-b border-[#202D29]/10">
              <div>
                <p className="font-mono text-[#8C7046]">{noShowBooking.reference}</p>
                <h3 className="font-display text-xl text-[#202D29]">Mark Reservation No-Show</h3>
              </div>
              <button
                type="button"
                onClick={() => setNoShowBooking(null)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[#525852]">
              Marks <strong>{noShowBooking.guestName}</strong> ({noShowBooking.roomNumbers.join(', ') || 'Unassigned'}) as No-Show, releases reserved room locks back to inventory, and preserves the billing record.
            </p>
            <input
              type="text"
              value={noShowReason}
              onChange={(e) => setNoShowReason(e.target.value)}
              placeholder="No-show notes / contact attempt..."
              className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setNoShowBooking(null)}
                className="px-4 h-9 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={noShowBusy}
                onClick={() => void confirmNoShow()}
                className="px-4 h-9 bg-amber-700 text-white font-medium disabled:opacity-50 cursor-pointer"
              >
                {noShowBusy ? 'Processing...' : 'Confirm No-Show'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVENTORY RECONCILIATION & BACKFILL MODAL (DRY RUN) */}
      {reconOpen && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/20 max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between pb-3 border-b border-[#202D29]/10">
              <div>
                <p className="font-mono text-[#8C7046] uppercase tracking-wider text-[10px]">
                  Owner / Manager Tool · Dry Run First
                </p>
                <h3 className="font-display text-2xl text-[#202D29]">
                  PMS Inventory Reconciliation
                </h3>
                <p className="text-[#525852] mt-0.5">
                  Scans all {rooms.length} rooms and {bookings.length} bookings for stale early-checkout blocks, mismatched statuses, pending releases, or expired holds. No data is modified until you click Apply Selected Fixes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReconOpen(false)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reconResult && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-950 font-medium">
                {reconResult}
              </div>
            )}

            {reconItems.length === 0 ? (
              <div className="p-6 bg-emerald-50/60 border border-emerald-200 text-center space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto" />
                <p className="font-semibold text-emerald-950">All clear — zero inventory discrepancies detected.</p>
                <p className="text-[#525852]">Room Board, Room Details, Timeline, and Bookings are aligned.</p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#525852]">
                  <span>{reconItems.length} discrepancy item(s) found</span>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setReconSelectedIds(
                          reconItems.filter((i) => i.actionType !== 'manual_review').map((i) => i.id)
                        )
                      }
                      className="underline cursor-pointer"
                    >
                      Select Fixable
                    </button>
                    <button
                      type="button"
                      onClick={() => setReconSelectedIds([])}
                      className="underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                {reconItems.map((item) => {
                  const checked = reconSelectedIds.includes(item.id);
                  const disabled = item.actionType === 'manual_review';
                  return (
                    <label
                      key={item.id}
                      className={`block p-3 border space-y-1 ${
                        disabled
                          ? 'bg-red-50/60 border-red-200 cursor-default'
                          : checked
                            ? 'bg-amber-50/60 border-amber-300 cursor-pointer'
                            : 'bg-[#FCFAF6] border-[#202D29]/15 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={checked}
                          onChange={(e) =>
                            setReconSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, item.id]
                                : prev.filter((id) => id !== item.id)
                            )
                          }
                          className="mt-0.5 accent-[#202D29]"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#202D29]">
                              Room {item.roomNumber}
                            </span>
                            {item.bookingReference && (
                              <span className="font-mono text-[#8C7046]">{item.bookingReference}</span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 text-[9px] uppercase font-semibold border ${
                                item.severity === 'high'
                                  ? 'bg-red-100 border-red-300 text-red-900'
                                  : item.severity === 'medium'
                                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                                    : 'bg-stone-100 border-stone-300 text-stone-800'
                              }`}
                            >
                              {item.severity}
                            </span>
                            {disabled && (
                              <span className="px-1.5 py-0.5 text-[9px] bg-white border border-red-300 text-red-900">
                                Manual Review Only
                              </span>
                            )}
                          </div>
                          <p className="font-medium text-[#202D29]">{item.problem}</p>
                          <p className="text-[11px] text-[#525852]">{item.conflictingData}</p>
                          <p className="text-[11px] text-[#202D29]/80">
                            <strong>Recommended:</strong> {item.recommendedCorrection}
                          </p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={openReconciliationDryRun}
                className="px-3 h-9 border border-[#202D29]/20 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-Run Dry Run</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setReconOpen(false)}
                  className="px-4 h-9 border border-[#202D29]/20 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={reconSelectedIds.length === 0 || reconRunning}
                  onClick={() => void handleApplyReconciliation()}
                  className="px-4 h-9 bg-[#202D29] text-[#FCFAF6] font-medium disabled:opacity-50 cursor-pointer"
                >
                  {reconRunning
                    ? 'Applying Fixes...'
                    : `Apply ${reconSelectedIds.length} Selected Fix(es)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
