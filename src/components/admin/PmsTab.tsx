import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  BedDouble,
  Calendar,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  LogIn,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  addExtraChargeTransaction,
  addPaymentTransaction,
  buildCanonical40Rooms,
  cancelBookingTransaction,
  checkInBookingTransaction,
  checkOutBookingTransaction,
  computeBookingFinancials,
  computeFinancialAnalytics,
  datesOverlap,
  extendOrReleaseHoldTransaction,
  findRoomConflicts,
  getHoldExpiryState,
  initializeRoomsInFirestore,
  isActiveOccupancyStatus,
  saveBookingTransaction,
  updateRoomOperationalState,
} from '../../services/pmsService';
import type { RolePermissions } from '../../utils/rbac';
import type {
  EnquiryRecord,
  PmsBookingRecord,
  PmsBookingStatus,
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
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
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
}: PmsTabProps) {
  const { settings } = useSiteContent();

  const [subTab, setSubTab] = useState<'rooms' | 'bookings' | 'analytics'>('rooms');

  const [rooms, setRooms] = useState<PmsRoomRecord[]>(() =>
    buildCanonical40Rooms(settings.defaultRoomTariff)
  );
  const [roomsExistInCloud, setRoomsExistInCloud] = useState(false);
  const [bookings, setBookings] = useState<PmsBookingRecord[]>([]);
  const [syncError, setSyncError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Room Board Filters + Date Range Availability Checker
  const [floorFilter, setFloorFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [roomStatusFilter, setRoomStatusFilter] = useState<string>('all');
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

  // Create / Edit Booking Modal
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<PmsBookingRecord | null>(null);
  const [bKind, setBKind] = useState<PmsBookingRecord['bookingKind']>('Room Stay');
  const [bSource, setBSource] =
    useState<NonNullable<PmsBookingRecord['bookingSource']>>('Walk-In');
  const [bGuestName, setBGuestName] = useState('');
  const [bGuestPhone, setBGuestPhone] = useState('');
  const [bGuestEmail, setBGuestEmail] = useState('');
  const [bCheckIn, setBCheckIn] = useState(() => addDaysIso(0));
  const [bCheckOut, setBCheckOut] = useState(() => addDaysIso(1));
  const [bRooms, setBRooms] = useState<string[]>([]);
  const [bGuestsCount, setBGuestsCount] = useState(2);
  const [bRate, setBRate] = useState(settings.defaultRoomTariff || 2200);
  const [bDiscount, setBDiscount] = useState(0);
  const [bAdvance, setBAdvance] = useState(0);
  const [bAdvanceMethod, setBAdvanceMethod] = useState<PmsPaymentEntry['method']>('UPI');
  const [bStatus, setBStatus] = useState<PmsBookingStatus>('Reserved');
  const [bHoldDate, setBHoldDate] = useState('');
  const [bHoldTime, setBHoldTime] = useState('18:00');
  const [bNotes, setBNotes] = useState('');
  const [sourceEnquiryId, setSourceEnquiryId] = useState<string | undefined>(undefined);
  const [sourceEnquiryRef, setSourceEnquiryRef] = useState<string | undefined>(undefined);
  const [savingBooking, setSavingBooking] = useState(false);

  // Guest Folio Drawer
  const [folioBooking, setFolioBooking] = useState<PmsBookingRecord | null>(null);
  const [newChargeLabel, setNewChargeLabel] = useState('');
  const [newChargeAmt, setNewChargeAmt] = useState('');
  const [newPayAmt, setNewPayAmt] = useState('');
  const [newPayMethod, setNewPayMethod] = useState<PmsPaymentEntry['method']>('UPI');
  const [newPayNote, setNewPayNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [extendHoldDate, setExtendHoldDate] = useState('');
  const [extendHoldTime, setExtendHoldTime] = useState('18:00');
  const [folioBusy, setFolioBusy] = useState(false);

  // Analytics date range
  const [anaFrom, setAnaFrom] = useState('');
  const [anaTo, setAnaTo] = useState('');

  // Ensure legacy localStorage PII keys are purged on mount
  useEffect(() => {
    try {
      window.localStorage.removeItem('sri_pms_rooms_local_v1');
      window.localStorage.removeItem('sri_pms_bookings_local_v1');
    } catch {
      // Ignore storage restrictions
    }
  }, []);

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
        list.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));
        setRooms(list);
      },
      (err) => setSyncError(err.message)
    );

    let unsubBookings = () => {};
    if (permissions.canManageBookings) {
      unsubBookings = onSnapshot(
        query(collection(db, 'pms_bookings'), limit(300)),
        (snap) => {
          const list: PmsBookingRecord[] = [];
          snap.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...(docSnap.data() as Omit<PmsBookingRecord, 'id'>) });
          });
          list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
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

  // Handle prefill when converting from Enquiries Inbox
  useEffect(() => {
    if (!prefillEnquiry || !permissions.canManageBookings) return;
    setEditingBooking(null);
    setBKind(
      prefillEnquiry.enquiryType.includes('Banquet')
        ? 'Banquet Event'
        : prefillEnquiry.enquiryType.includes('Corporate') ||
            prefillEnquiry.enquiryType.includes('Group')
          ? 'Corporate Group'
          : 'Room Stay'
    );
    setBSource('Website Enquiry');
    setBGuestName(prefillEnquiry.fullName || '');
    setBGuestPhone(prefillEnquiry.mobileNumber || '');
    setBGuestEmail(prefillEnquiry.email || '');
    setBCheckIn(prefillEnquiry.checkInDate || prefillEnquiry.eventDate || addDaysIso(0));
    setBCheckOut(prefillEnquiry.checkOutDate || addDaysIso(1));
    setBRooms([]);
    setBGuestsCount((prefillEnquiry.adults || 2) + (prefillEnquiry.children || 0));
    setBRate(settings.defaultRoomTariff || 2200);
    setBDiscount(0);
    setBAdvance(0);
    setBStatus('Reserved');
    setBHoldDate(addDaysIso(0));
    setBHoldTime('18:00');
    setBNotes(prefillEnquiry.summary || '');
    setSourceEnquiryId(prefillEnquiry.id);
    setSourceEnquiryRef(prefillEnquiry.reference);
    setBookingModalOpen(true);
    setSubTab('bookings');
    onClearPrefill();
  }, [onClearPrefill, permissions.canManageBookings, prefillEnquiry, settings.defaultRoomTariff]);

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

  const busyRoomNumbersInRange = useMemo(() => {
    if (!availFrom || !availTo || availFrom >= availTo) return new Set<string>();
    const busy = new Set<string>();
    for (const b of bookings) {
      if (!isActiveOccupancyStatus(b.status)) continue;
      if (datesOverlap(availFrom, availTo, b.checkInDate, b.checkOutDate)) {
        for (const rNo of b.roomNumbers) busy.add(rNo);
      }
    }
    return busy;
  }, [availFrom, availTo, bookings]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (floorFilter !== 'all' && r.floor !== floorFilter) return false;
      if (roomStatusFilter === 'dirty') {
        return r.housekeeping === 'Needs Cleaning' || r.status === 'Housekeeping';
      }
      if (roomStatusFilter !== 'all' && r.status !== roomStatusFilter) return false;
      return true;
    });
  }, [floorFilter, roomStatusFilter, rooms]);

  const roomStats = useMemo(
    () => ({
      total: rooms.length,
      available: rooms.filter((r) => r.status === 'Available').length,
      occupied: rooms.filter((r) => r.status === 'Occupied').length,
      reserved: rooms.filter((r) => r.status === 'Reserved').length,
      housekeeping: rooms.filter(
        (r) => r.status === 'Housekeeping' || r.housekeeping === 'Needs Cleaning'
      ).length,
      maintenance: rooms.filter((r) => r.status === 'Maintenance').length,
    }),
    [rooms]
  );

  const openRoomDrawer = (room: PmsRoomRecord) => {
    setSelectedRoom(room);
    setRoomStatusEdit(room.status);
    setRoomHkEdit(room.housekeeping);
    setRoomTariffEdit(room.tariff);
    setRoomNotesEdit(room.notes || '');
    setSyncError('');
  };

  const handleSaveRoom = async () => {
    if (!selectedRoom || savingRoom) return;
    setSavingRoom(true);
    setSyncError('');
    try {
      await updateRoomOperationalState({
        room: selectedRoom,
        nextStatus: roomStatusEdit,
        nextHousekeeping: roomHkEdit,
        nextTariff: permissions.isHousekeepingOnly ? selectedRoom.tariff : roomTariffEdit,
        nextNotes: roomNotesEdit,
        activeBookings: bookings,
        actorEmail,
        actorRole,
      });
      setActionNotice(`Updated Room ${selectedRoom.roomNumber}.`);
      setSelectedRoom(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Room update failed.');
    } finally {
      setSavingRoom(false);
    }
  };

  const openNewBookingModal = (preselectRoomNo?: string) => {
    setEditingBooking(null);
    setBKind('Room Stay');
    setBSource('Walk-In');
    setBGuestName('');
    setBGuestPhone('');
    setBGuestEmail('');
    setBCheckIn(addDaysIso(0));
    setBCheckOut(addDaysIso(1));
    setBRooms(preselectRoomNo ? [preselectRoomNo] : []);
    setBGuestsCount(2);
    setBRate(settings.defaultRoomTariff || 2200);
    setBDiscount(0);
    setBAdvance(0);
    setBStatus('Reserved');
    setBHoldDate(addDaysIso(0));
    setBHoldTime('18:00');
    setBNotes('');
    setSourceEnquiryId(undefined);
    setSourceEnquiryRef(undefined);
    setSyncError('');
    setBookingModalOpen(true);
  };

  const openEditBookingModal = (booking: PmsBookingRecord) => {
    setEditingBooking(booking);
    setBKind(booking.bookingKind);
    setBSource(booking.bookingSource || 'Walk-In');
    setBGuestName(booking.guestName);
    setBGuestPhone(booking.guestPhone);
    setBGuestEmail(booking.guestEmail || '');
    setBCheckIn(booking.checkInDate);
    setBCheckOut(booking.checkOutDate);
    setBRooms([...booking.roomNumbers]);
    setBGuestsCount(booking.guestsCount);
    setBRate(booking.nightlyRate);
    setBDiscount(booking.discountAmount || 0);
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

  const modalPreviewFinancials = useMemo(() => {
    return computeBookingFinancials({
      checkInDate: bCheckIn,
      checkOutDate: bCheckOut,
      roomCount: Math.max(1, bRooms.length),
      nightlyRate: bRate,
      extraCharges: editingBooking?.extraCharges,
      extraChargesAmountOverride: editingBooking?.extraChargesAmount || 0,
      discountAmount: bDiscount,
      payments: editingBooking
        ? editingBooking.payments
        : bAdvance > 0
          ? [
              {
                id: 'adv',
                amount: bAdvance,
                method: bAdvanceMethod,
                recordedBy: actorEmail,
                recordedAt: new Date().toISOString(),
              },
            ]
          : [],
      paidAmountOverride: editingBooking ? editingBooking.paidAmount : bAdvance,
    });
  }, [actorEmail, bAdvance, bAdvanceMethod, bCheckIn, bCheckOut, bDiscount, bRate, bRooms.length, editingBooking]);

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
      const id = editingBooking?.id || `bkg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const reference =
        editingBooking?.reference || `PMS-${String(Date.now()).slice(-6)}`;

      const initialPayments: PmsPaymentEntry[] = editingBooking?.payments
        ? editingBooking.payments
        : bAdvance > 0
          ? [
              {
                id: `pay-${Date.now()}`,
                amount: bAdvance,
                method: bAdvanceMethod,
                note: 'Advance at booking creation',
                recordedBy: actorEmail,
                recordedAt: new Date().toISOString(),
              },
            ]
          : [];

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
        guestsCount: bGuestsCount,
        nights: modalPreviewFinancials.nights,
        nightlyRate: modalPreviewFinancials.nightlyRate,
        baseAmount: modalPreviewFinancials.baseAmount,
        extraChargesAmount: modalPreviewFinancials.extraChargesAmount,
        discountAmount: modalPreviewFinancials.discountAmount,
        totalAmount: modalPreviewFinancials.totalAmount,
        advanceAmount: editingBooking ? editingBooking.advanceAmount : bAdvance,
        paidAmount: modalPreviewFinancials.paidAmount,
        balanceAmount: modalPreviewFinancials.balanceAmount,
        paymentStatus: modalPreviewFinancials.paymentStatus,
        payments: initialPayments,
        extraCharges: editingBooking?.extraCharges || [],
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

      setActionNotice(`Saved booking ${reference} for ${record.guestName}.`);
      setBookingModalOpen(false);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to save booking.');
    } finally {
      setSavingBooking(false);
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
    () => computeFinancialAnalytics(bookings, rooms, anaFrom || undefined, anaTo || undefined),
    [anaFrom, anaTo, bookings, rooms]
  );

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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('rooms')}
            className={`min-h-[40px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
              subTab === 'rooms'
                ? 'bg-[#202D29] text-[#FCFAF6]'
                : 'bg-white border border-[#202D29]/15 text-[#202D29]'
            }`}
          >
            <BedDouble className="w-4 h-4" />
            <span>40-Room Board ({roomStats.total})</span>
          </button>

          {permissions.canManageBookings && (
            <button
              type="button"
              onClick={() => setSubTab('bookings')}
              className={`min-h-[40px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
                subTab === 'bookings'
                  ? 'bg-[#202D29] text-[#FCFAF6]'
                  : 'bg-white border border-[#202D29]/15 text-[#202D29]'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Bookings &amp; Folios ({bookings.length})</span>
            </button>
          )}

          {permissions.canViewFinancials && (
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`min-h-[40px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
                subTab === 'analytics'
                  ? 'bg-[#202D29] text-[#FCFAF6]'
                  : 'bg-white border border-[#202D29]/15 text-[#202D29]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Financial Ledger</span>
            </button>
          )}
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

      {/* SUBTAB 1: 40-ROOM BOARD */}
      {subTab === 'rooms' && (
        <div className="space-y-4">
          {/* Status Summary + Date-Range Availability Checker */}
          <div className="bg-white border border-[#202D29]/12 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 tabular-nums">
                  {roomStats.available} Available
                </span>
                <span className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] tabular-nums">
                  {roomStats.occupied} Occupied
                </span>
                <span className="px-2.5 py-1 bg-amber-50 border border-amber-300 tabular-nums">
                  {roomStats.reserved} Reserved
                </span>
                <span className="px-2.5 py-1 bg-sky-50 border border-sky-200 tabular-nums">
                  {roomStats.housekeeping} Housekeeping
                </span>
                <span className="px-2.5 py-1 bg-red-50 border border-red-200 tabular-nums">
                  {roomStats.maintenance} Maintenance
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={floorFilter === 'all' ? 'all' : String(floorFilter)}
                  onChange={(e) =>
                    setFloorFilter(
                      e.target.value === 'all' ? 'all' : (Number(e.target.value) as 1 | 2 | 3)
                    )
                  }
                  className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="all">All 3 Floors (40 Rooms)</option>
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
                  <option value="Occupied">Occupied</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Housekeeping">Housekeeping</option>
                  <option value="dirty">Needs Cleaning (All)</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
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
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-8 gap-3">
            {filteredRooms.map((room) => {
              const busyForCheckedRange = busyRoomNumbersInRange.has(room.roomNumber);
              const holdState =
                room.status === 'Reserved'
                  ? getHoldExpiryState(room.holdUntilDate, room.holdUntilTime)
                  : 'none';
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => openRoomDrawer(room)}
                  className={`p-3 border text-left transition-colors flex flex-col justify-between min-h-[112px] cursor-pointer ${
                    ROOM_STATUS_STYLE[room.status]
                  } ${busyForCheckedRange ? 'ring-2 ring-red-500' : ''}`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-mono text-base font-bold tabular-nums">
                      {room.roomNumber}
                    </span>
                    <span className="text-[10px] opacity-80">F{room.floor}</span>
                  </div>

                  <div className="space-y-0.5 text-[11px]">
                    <p className="font-medium truncate">{room.status}</p>
                    <p className="text-[10px] opacity-85 truncate">{room.housekeeping}</p>
                    {room.currentGuestName && !permissions.isHousekeepingOnly && (
                      <p className="text-[10px] font-medium truncate pt-0.5">
                        {room.currentGuestName}
                      </p>
                    )}
                    {holdState === 'expired' && (
                      <p className="text-[10px] text-red-700 font-semibold">Hold Expired</p>
                    )}
                    {holdState === 'expiring_soon' && (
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
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-60">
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

          <div className="bg-white border border-[#202D29]/12 overflow-x-auto">
            {filteredBookings.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-display text-lg text-[#202D29]">No bookings found</p>
                <p className="text-xs text-[#6F7D70]">
                  Create a new walk-in reservation or convert an enquiry from the Enquiries Inbox.
                </p>
              </div>
            ) : (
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
                                onClick={() =>
                                  void checkInBookingTransaction({
                                    booking: b,
                                    allRooms: rooms,
                                    actorEmail,
                                    actorRole,
                                  }).catch((err: Error) => setSyncError(err.message))
                                }
                                className="px-2.5 py-1.5 bg-[#202D29] text-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <LogIn className="w-3 h-3" />
                                <span>Check In</span>
                              </button>
                            )}
                            {b.status === 'Checked In' && (
                              <button
                                type="button"
                                onClick={() => setFolioBooking(b)}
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
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: FINANCIAL ANALYTICS */}
      {subTab === 'analytics' && permissions.canViewFinancials && (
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
        </div>
      )}

      {/* ROOM DETAIL DRAWER */}
      {selectedRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between pb-3 border-b border-[#202D29]/10">
              <div>
                <p className="text-[#8C7046] font-mono">Floor {selectedRoom.floor}</p>
                <h3 className="font-display text-2xl text-[#202D29]">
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

            {selectedRoom.currentGuestName && !permissions.isHousekeepingOnly && (
              <div className="p-3.5 bg-[#F2EEE5] border border-[#A88A5C]/40">
                <p className="text-[#6F7D70]">Currently Assigned Guest</p>
                <p className="font-medium text-[#202D29] text-sm mt-0.5">
                  {selectedRoom.currentGuestName}
                </p>
              </div>
            )}

            <div className="space-y-3">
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
                  onChange={(e) => setRoomStatusEdit(e.target.value as PmsRoomStatus)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="Available">Available</option>
                  <option value="Housekeeping">Housekeeping Hold</option>
                  <option value="Maintenance">Under Maintenance</option>
                  {!permissions.isHousekeepingOnly && (
                    <>
                      <option value="Reserved">Reserved</option>
                      <option value="Occupied">Occupied</option>
                    </>
                  )}
                </select>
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
                  rows={3}
                  value={roomNotesEdit}
                  onChange={(e) => setRoomNotesEdit(e.target.value)}
                  className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleSaveRoom()}
                disabled={savingRoom}
                className="w-full min-h-[42px] bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
              >
                {savingRoom ? 'Updating Room...' : 'Save Room State'}
              </button>

              {permissions.canManageBookings && selectedRoom.status === 'Available' && (
                <button
                  type="button"
                  onClick={() => {
                    const rNo = selectedRoom.roomNumber;
                    setSelectedRoom(null);
                    openNewBookingModal(rNo);
                  }}
                  className="w-full min-h-[42px] border border-[#A88A5C] text-[#202D29] font-medium cursor-pointer"
                >
                  Create Walk-In / Reservation for Room {selectedRoom.roomNumber}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BOOKING CREATE / EDIT MODAL */}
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
                    Converting Enquiry {sourceEnquiryRef}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalConflicts.length > 0 && (
              <div className="p-3 bg-red-50 border border-red-300 text-red-900">
                {modalConflicts[0]}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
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
                <label className="block font-medium mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={bGuestEmail}
                  onChange={(e) => setBGuestEmail(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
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
                </select>
              </div>
            </div>

            {(bStatus === 'Reserved' || bStatus === 'Pending') && (
              <div className="p-3 bg-amber-50 border border-amber-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-amber-950 mb-1">
                    Hold Expiry Date (Optional)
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
              <p className="font-medium mb-1.5">
                Assign Rooms ({bRooms.length} selected) — unavailable rooms for chosen dates are
                blocked automatically
              </p>
              <div className="grid grid-cols-5 sm:grid-cols-8 gap-1.5 max-h-44 overflow-y-auto p-2 bg-[#FCFAF6] border border-[#202D29]/15">
                {rooms.map((r) => {
                  const chosen = bRooms.includes(r.roomNumber);
                  const conflict =
                    !chosen &&
                    findRoomConflicts({
                      rooms: [r],
                      bookings,
                      requestedRooms: [r.roomNumber],
                      checkInDate: bCheckIn,
                      checkOutDate: bCheckOut,
                      excludeBookingId: editingBooking?.id,
                    }).length > 0;

                  return (
                    <button
                      key={r.roomNumber}
                      type="button"
                      disabled={conflict}
                      onClick={() =>
                        setBRooms((prev) =>
                          prev.includes(r.roomNumber)
                            ? prev.filter((x) => x !== r.roomNumber)
                            : [...prev, r.roomNumber]
                        )
                      }
                      className={`h-9 font-mono text-xs border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        chosen
                          ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                          : conflict
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-white border-[#202D29]/20 text-[#202D29]'
                      }`}
                    >
                      {r.roomNumber}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
                <label className="block font-medium mb-1">Guests Count</label>
                <input
                  type="number"
                  min={1}
                  value={bGuestsCount}
                  onChange={(e) => setBGuestsCount(Math.max(1, Number(e.target.value) || 1))}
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
              {!editingBooking && (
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
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 bg-[#F2EEE5] border border-[#A88A5C]/40 flex flex-wrap justify-between gap-2 tabular-nums">
              <span>
                {modalPreviewFinancials.nights} night(s) × {Math.max(1, bRooms.length)} room(s)
              </span>
              <span className="font-semibold text-[#202D29]">
                Total ₹{modalPreviewFinancials.totalAmount.toLocaleString('en-IN')} · Balance ₹
                {modalPreviewFinancials.balanceAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <div>
              <label className="block font-medium mb-1">Booking Notes</label>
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
                  {folioBooking.checkInDate} → {folioBooking.checkOutDate}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="Print Guest Folio"
                  className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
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

            {/* Financial Totals */}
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

            {/* Extra Charges & Payments History */}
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

            <div className="space-y-2 border-t border-[#202D29]/10 pt-3">
              <p className="font-medium text-[#202D29] flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#8C7046]" />
                <span>Record Payment</span>
              </p>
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
                      setSyncError(err instanceof Error ? err.message : 'Failed to record payment.');
                    } finally {
                      setFolioBusy(false);
                    }
                  }}
                  className="h-9 bg-emerald-800 text-white disabled:opacity-45 cursor-pointer"
                >
                  Record Pay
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
                        {p.method} ({new Date(p.recordedAt).toLocaleDateString()})
                      </span>
                      <span className="font-mono tabular-nums text-emerald-800">
                        +₹{p.amount}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hold Expiry Management */}
            {(folioBooking.status === 'Reserved' || folioBooking.status === 'Pending') && (
              <div className="p-3 bg-amber-50 border border-amber-200 space-y-2">
                <p className="font-medium text-amber-950">Reservation Hold Control</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="date"
                    value={extendHoldDate || folioBooking.holdUntilDate || addDaysIso(0)}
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
                    onClick={() =>
                      void extendOrReleaseHoldTransaction({
                        booking: folioBooking,
                        allRooms: rooms,
                        mode: 'extend',
                        nextHoldDate: extendHoldDate || addDaysIso(1),
                        nextHoldTime: extendHoldTime,
                        actorEmail,
                        actorRole,
                      }).catch((err: Error) => setSyncError(err.message))
                    }
                    className="px-3 h-9 bg-[#202D29] text-[#FCFAF6] cursor-pointer"
                  >
                    Extend Hold
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void extendOrReleaseHoldTransaction({
                        booking: folioBooking,
                        allRooms: rooms,
                        mode: 'release',
                        actorEmail,
                        actorRole,
                      }).catch((err: Error) => setSyncError(err.message))
                    }
                    className="px-3 h-9 border border-red-400 text-red-800 cursor-pointer"
                  >
                    Release Rooms
                  </button>
                </div>
              </div>
            )}

            {/* Lifecycle Transitions */}
            <div className="space-y-2.5 pt-3 border-t border-[#202D29]/10">
              {(folioBooking.status === 'Reserved' ||
                folioBooking.status === 'Confirmed' ||
                folioBooking.status === 'Pending') && (
                <button
                  type="button"
                  onClick={() =>
                    void checkInBookingTransaction({
                      booking: folioBooking,
                      allRooms: rooms,
                      actorEmail,
                      actorRole,
                    }).catch((err: Error) => setSyncError(err.message))
                  }
                  className="w-full min-h-[42px] bg-[#202D29] text-[#FCFAF6] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Check In Guest Now</span>
                </button>
              )}

              {folioBooking.status === 'Checked In' && (
                <button
                  type="button"
                  onClick={() =>
                    void checkOutBookingTransaction({
                      booking: folioBooking,
                      allRooms: rooms,
                      actorEmail,
                      actorRole,
                    }).catch((err: Error) => setSyncError(err.message))
                  }
                  className="w-full min-h-[42px] bg-[#A88A5C] text-[#FCFAF6] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Complete Check-Out &amp; Send Rooms to Housekeeping</span>
                </button>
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
                          onClick={async () => {
                            try {
                              await cancelBookingTransaction({
                                booking: folioBooking,
                                allRooms: rooms,
                                reason: cancelReason,
                                actorEmail,
                                actorRole,
                              });
                              setConfirmCancel(false);
                            } catch (err) {
                              setSyncError(
                                err instanceof Error ? err.message : 'Failed to cancel booking.'
                              );
                            }
                          }}
                          className="flex-1 h-9 bg-red-700 text-white cursor-pointer"
                        >
                          Confirm Cancellation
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
    </div>
  );
}
