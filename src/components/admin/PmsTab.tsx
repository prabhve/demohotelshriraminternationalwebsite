import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  BedDouble,
  CalendarPlus,
  Check,
  Edit3,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import type {
  EnquiryRecord,
  PmsBookingRecord,
  PmsHousekeepingStatus,
  PmsRoomRecord,
  PmsRoomStatus,
} from '../../types/admin';

const LOCAL_ROOMS_KEY = 'sri_pms_rooms_local_v1';
const LOCAL_BOOKINGS_KEY = 'sri_pms_bookings_local_v1';

function buildInitial40Rooms(defaultTariff: number, category: string): PmsRoomRecord[] {
  const rooms: PmsRoomRecord[] = [];
  const floorSpecs = [
    { floor: 1, start: 101, count: 14 },
    { floor: 2, start: 201, count: 13 },
    { floor: 3, start: 301, count: 13 },
  ];
  for (const spec of floorSpecs) {
    for (let i = 0; i < spec.count; i++) {
      const roomNumber = String(spec.start + i);
      rooms.push({
        id: `room-${roomNumber}`,
        roomNumber,
        floor: spec.floor,
        category,
        status: 'Available',
        housekeeping: 'Clean',
        tariff: defaultTariff,
        currentGuestName: '',
        currentBookingId: '',
        notes: '',
      });
    }
  }
  return rooms;
}

const ROOM_STATUS_STYLE: Record<PmsRoomStatus, string> = {
  Available: 'bg-emerald-50 border-emerald-300 text-emerald-900',
  Occupied: 'bg-[#202D29] border-[#202D29] text-[#FCFAF6]',
  Reserved: 'bg-amber-50 border-amber-300 text-amber-900',
  Housekeeping: 'bg-sky-50 border-sky-300 text-sky-900',
  Maintenance: 'bg-red-50 border-red-300 text-red-900',
};

export interface PmsTabProps {
  isCloudAuthed: boolean;
  prefillEnquiry: EnquiryRecord | null;
  onClearPrefill: () => void;
}

export function PmsTab({ isCloudAuthed, prefillEnquiry, onClearPrefill }: PmsTabProps) {
  const { settings } = useSiteContent();
  const [subView, setSubView] = useState<'rooms' | 'bookings'>(
    prefillEnquiry ? 'bookings' : 'rooms'
  );

  const [rooms, setRooms] = useState<PmsRoomRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_ROOMS_KEY);
      if (raw) return JSON.parse(raw) as PmsRoomRecord[];
    } catch {
      // ignore
    }
    return buildInitial40Rooms(settings.defaultRoomTariff, settings.roomCategory);
  });

  const [bookings, setBookings] = useState<PmsBookingRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_BOOKINGS_KEY);
      if (raw) return JSON.parse(raw) as PmsBookingRecord[];
    } catch {
      // ignore
    }
    return [];
  });

  const [floorFilter, setFloorFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PmsRoomStatus | 'all'>('all');
  const [roomSearch, setRoomSearch] = useState('');
  const [editingRoom, setEditingRoom] = useState<PmsRoomRecord | null>(null);
  const [seedingRooms, setSeedingRooms] = useState(false);

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [editingBookingId, setEditingBookingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  // Booking form state
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const [bKind, setBKind] = useState<PmsBookingRecord['bookingKind']>('Room Stay');
  const [bGuestName, setBGuestName] = useState('');
  const [bGuestPhone, setBGuestPhone] = useState('');
  const [bGuestEmail, setBGuestEmail] = useState('');
  const [bRooms, setBRooms] = useState<string[]>([]);
  const [bCheckIn, setBCheckIn] = useState(today);
  const [bCheckOut, setBCheckOut] = useState(tomorrow);
  const [bGuestsCount, setBGuestsCount] = useState(2);
  const [bStatus, setBStatus] = useState<PmsBookingRecord['status']>('Confirmed');
  const [bTotal, setBTotal] = useState(settings.defaultRoomTariff);
  const [bPaid, setBPaid] = useState(0);
  const [bNotes, setBNotes] = useState('');

  useEffect(() => {
    if (!isCloudAuthed) return;
    const unsubRooms = onSnapshot(
      query(collection(db, 'pms_rooms'), limit(60)),
      (snap) => {
        if (!snap.empty) {
          const next: PmsRoomRecord[] = [];
          snap.forEach((d) => {
            const data = d.data() as Omit<PmsRoomRecord, 'id'>;
            next.push({ id: d.id, ...data });
          });
          next.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
          setRooms(next);
        }
      },
      () => {}
    );
    const unsubBookings = onSnapshot(
      query(collection(db, 'pms_bookings'), limit(120)),
      (snap) => {
        const next: PmsBookingRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<PmsBookingRecord, 'id'>;
          next.push({ id: d.id, ...data });
        });
        next.sort((a, b) => (b.checkInDate || '').localeCompare(a.checkInDate || ''));
        setBookings(next);
      },
      () => {}
    );
    return () => {
      unsubRooms();
      unsubBookings();
    };
  }, [isCloudAuthed]);

  // Handle Convert from Guest Enquiry prefill
  useEffect(() => {
    if (!prefillEnquiry) return;
    setSubView('bookings');
    setEditingBookingId(null);
    setBKind(
      prefillEnquiry.enquiryType.toLowerCase().includes('banquet')
        ? 'Banquet Event'
        : prefillEnquiry.enquiryType.toLowerCase().includes('group')
          ? 'Corporate Group'
          : 'Room Stay'
    );
    setBGuestName(prefillEnquiry.fullName);
    setBGuestPhone(prefillEnquiry.mobileNumber);
    setBGuestEmail(prefillEnquiry.email || '');
    setBRooms([]);
    setBCheckIn(today);
    setBCheckOut(tomorrow);
    setBGuestsCount(2);
    setBStatus('Confirmed');
    setBTotal(settings.defaultRoomTariff);
    setBPaid(0);
    setBNotes(`Converted from ${prefillEnquiry.reference}: ${prefillEnquiry.summary}`);
    setBookingModalOpen(true);
    onClearPrefill();
  }, [prefillEnquiry, onClearPrefill, settings.defaultRoomTariff, today, tomorrow]);

  const persistRoomsLocal = (next: PmsRoomRecord[]) => {
    setRooms(next);
    try {
      window.localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const persistBookingsLocal = (next: PmsBookingRecord[]) => {
    setBookings(next);
    try {
      window.localStorage.setItem(LOCAL_BOOKINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const saveRoomRecord = async (updated: PmsRoomRecord) => {
    const nextList = rooms.map((r) => (r.id === updated.id ? updated : r));
    persistRoomsLocal(nextList);

    if (auth.currentUser) {
      const { id: _id, ...roomPayload } = updated;
      try {
        await setDoc(doc(db, 'pms_rooms', updated.id), {
          ...roomPayload,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `pms_rooms/${updated.id}`);
      }
    }
  };

  const handleSeedAll40Rooms = async () => {
    setSeedingRooms(true);
    const fresh = buildInitial40Rooms(settings.defaultRoomTariff, settings.roomCategory);
    persistRoomsLocal(fresh);
    try {
      if (auth.currentUser) {
        for (const room of fresh) {
          const { id: _id, ...roomPayload } = room;
          await setDoc(doc(db, 'pms_rooms', room.id), {
            ...roomPayload,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
        setNotice('All 40 rooms (101–114, 201–213, 301–313) synced to Cloud PMS.');
      } else {
        setNotice('40-room roster initialized locally. Sign in with Google to sync to Cloud.');
      }
    } finally {
      setSeedingRooms(false);
    }
  };

  const openNewBooking = () => {
    setEditingBookingId(null);
    setBKind('Room Stay');
    setBGuestName('');
    setBGuestPhone('');
    setBGuestEmail('');
    setBRooms([]);
    setBCheckIn(today);
    setBCheckOut(tomorrow);
    setBGuestsCount(2);
    setBStatus('Confirmed');
    setBTotal(settings.defaultRoomTariff);
    setBPaid(0);
    setBNotes('');
    setBookingModalOpen(true);
  };

  const openEditBooking = (booking: PmsBookingRecord) => {
    setEditingBookingId(booking.id);
    setBKind(booking.bookingKind);
    setBGuestName(booking.guestName);
    setBGuestPhone(booking.guestPhone);
    setBGuestEmail(booking.guestEmail);
    setBRooms(booking.roomNumbers || []);
    setBCheckIn(booking.checkInDate);
    setBCheckOut(booking.checkOutDate);
    setBGuestsCount(booking.guestsCount);
    setBStatus(booking.status);
    setBTotal(booking.totalAmount);
    setBPaid(booking.paidAmount);
    setBNotes(booking.notes);
    setBookingModalOpen(true);
  };

  const handleSaveBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!bGuestName.trim() || !bGuestPhone.trim()) return;
    setSaving(true);
    try {
      const id = editingBookingId || `bk-${Date.now()}`;
      const existing = bookings.find((b) => b.id === id);
      const paymentStatus: PmsBookingRecord['paymentStatus'] =
        bPaid <= 0 ? 'Unpaid' : bPaid >= bTotal ? 'Paid' : 'Partial';
      const record: PmsBookingRecord = {
        id,
        reference:
          existing?.reference || `PMS-${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-5)}`,
        bookingKind: bKind,
        guestName: bGuestName.trim(),
        guestPhone: bGuestPhone.trim(),
        guestEmail: bGuestEmail.trim(),
        roomNumbers: bRooms,
        checkInDate: bCheckIn,
        checkOutDate: bCheckOut,
        guestsCount: bGuestsCount,
        status: bStatus,
        totalAmount: Number(bTotal) || 0,
        paidAmount: Number(bPaid) || 0,
        paymentStatus,
        notes: bNotes.trim(),
        createdAt: existing?.createdAt || new Date().toISOString(),
      };

      const nextBookings = existing
        ? bookings.map((b) => (b.id === id ? record : b))
        : [record, ...bookings];
      persistBookingsLocal(nextBookings);

      if (auth.currentUser) {
        const { id: _id, ...bookingPayload } = record;
        await setDoc(doc(db, 'pms_bookings', id), {
          ...bookingPayload,
          createdBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      // Sync room board status automatically for assigned rooms
      if (bRooms.length > 0) {
        for (const rNum of bRooms) {
          const roomObj = rooms.find((r) => r.roomNumber === rNum);
          if (!roomObj) continue;
          if (bStatus === 'Checked In') {
            await saveRoomRecord({
              ...roomObj,
              status: 'Occupied',
              currentGuestName: record.guestName,
              currentBookingId: record.reference,
            });
          } else if (bStatus === 'Confirmed') {
            await saveRoomRecord({
              ...roomObj,
              status: 'Reserved',
              currentGuestName: record.guestName,
              currentBookingId: record.reference,
            });
          } else if (bStatus === 'Checked Out') {
            await saveRoomRecord({
              ...roomObj,
              status: 'Housekeeping',
              housekeeping: 'Needs Cleaning',
              currentGuestName: '',
              currentBookingId: '',
            });
          }
        }
      }

      setBookingModalOpen(false);
      setNotice(`Booking ${record.reference} saved.`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    persistBookingsLocal(bookings.filter((b) => b.id !== bookingId));
    setConfirmDeleteId(null);
    if (auth.currentUser) {
      await deleteDoc(doc(db, 'pms_bookings', bookingId));
    }
  };

  const counts = useMemo(() => {
    return {
      total: rooms.length,
      available: rooms.filter((r) => r.status === 'Available').length,
      occupied: rooms.filter((r) => r.status === 'Occupied').length,
      reserved: rooms.filter((r) => r.status === 'Reserved').length,
      attention: rooms.filter((r) => r.status === 'Housekeeping' || r.status === 'Maintenance')
        .length,
    };
  }, [rooms]);

  const visibleRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (floorFilter !== 'all' && r.floor !== floorFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (roomSearch.trim()) {
        const q = roomSearch.trim().toLowerCase();
        if (
          !r.roomNumber.toLowerCase().includes(q) &&
          !r.currentGuestName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [rooms, floorFilter, statusFilter, roomSearch]);

  return (
    <div className="space-y-6">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard label="Total Inventory" value={counts.total} />
        <KpiCard label="Available" value={counts.available} tone="emerald" />
        <KpiCard label="Occupied" value={counts.occupied} tone="dark" />
        <KpiCard label="Reserved" value={counts.reserved} tone="amber" />
        <KpiCard label="Housekeeping / Maint." value={counts.attention} tone="slate" />
      </div>

      {/* Mode Switch + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/12">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubView('rooms')}
            className={`min-h-[42px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
              subView === 'rooms'
                ? 'bg-[#202D29] text-[#FCFAF6]'
                : 'bg-white border border-[#202D29]/15 text-[#242724]'
            }`}
          >
            <BedDouble className="w-4 h-4" />
            <span>40-Room Board</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('bookings')}
            className={`min-h-[42px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
              subView === 'bookings'
                ? 'bg-[#202D29] text-[#FCFAF6]'
                : 'bg-white border border-[#202D29]/15 text-[#242724]'
            }`}
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Bookings &amp; Check-ins ({bookings.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'rooms' && (
            <button
              type="button"
              disabled={seedingRooms}
              onClick={() => void handleSeedAll40Rooms()}
              className="min-h-[42px] px-3.5 py-2 border border-[#202D29]/20 bg-white text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {seedingRooms ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#8C7046]" />
              )}
              <span>Initialize / Sync 40 Rooms</span>
            </button>
          )}
          <button
            type="button"
            onClick={openNewBooking}
            className="min-h-[42px] px-4 py-2 bg-[#A88A5C] text-[#FCFAF6] text-xs font-medium hover:bg-[#94774A] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Booking / Walk-in</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-800 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ROOM BOARD */}
      {subView === 'rooms' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 1, 2, 3] as const).map((fl) => (
                <button
                  key={String(fl)}
                  type="button"
                  onClick={() => setFloorFilter(fl)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    floorFilter === fl
                      ? 'bg-[#202D29] text-[#FCFAF6]'
                      : 'bg-white border border-[#202D29]/15 text-[#242724]'
                  }`}
                >
                  {fl === 'all' ? 'All Floors' : `Floor ${fl}`}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PmsRoomStatus | 'all')}
                className="h-10 px-3 bg-white border border-[#202D29]/15 text-xs text-[#242724]"
              >
                <option value="all">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Occupied">Occupied</option>
                <option value="Reserved">Reserved</option>
                <option value="Housekeeping">Housekeeping</option>
                <option value="Maintenance">Maintenance</option>
              </select>

              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="Room # or guest name"
                  className="w-full h-10 pl-8 pr-3 bg-white border border-[#202D29]/15 text-xs text-[#242724]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleRooms.map((room) => (
              <div
                key={room.id}
                className="bg-white border border-[#202D29]/12 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-lg text-[#202D29] tabular-nums">
                        Room {room.roomNumber}
                      </p>
                      <p className="text-[11px] text-[#6F7D70] tabular-nums">
                        Floor {room.floor} · ₹{room.tariff.toLocaleString('en-IN')}/night
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium border ${ROOM_STATUS_STYLE[room.status]}`}
                    >
                      {room.status}
                    </span>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-[#202D29]/10 text-xs space-y-1">
                    <p className="text-[#525852]">
                      Housekeeping: <strong className="text-[#202D29]">{room.housekeeping}</strong>
                    </p>
                    {room.currentGuestName ? (
                      <p className="text-[#202D29] truncate">
                        Guest: <strong>{room.currentGuestName}</strong>
                      </p>
                    ) : (
                      <p className="text-[#6F7D70]">No active guest assigned</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#202D29]/10">
                  <select
                    aria-label={`Status for room ${room.roomNumber}`}
                    value={room.status}
                    onChange={(e) =>
                      void saveRoomRecord({
                        ...room,
                        status: e.target.value as PmsRoomStatus,
                      })
                    }
                    className="h-9 px-2 bg-[#FCFAF6] border border-[#202D29]/15 text-xs flex-1 min-w-0"
                  >
                    <option value="Available">Available</option>
                    <option value="Occupied">Occupied</option>
                    <option value="Reserved">Reserved</option>
                    <option value="Housekeeping">Housekeeping</option>
                    <option value="Maintenance">Maintenance</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setEditingRoom(room)}
                    className="h-9 px-2.5 border border-[#202D29]/20 text-xs text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOOKINGS & EVENTS LEDGER */}
      {subView === 'bookings' && (
        <div className="bg-white border border-[#202D29]/12 overflow-hidden">
          {bookings.length === 0 ? (
            <div className="p-8 sm:p-12 text-center space-y-3">
              <p className="font-display text-xl text-[#202D29]">No PMS Bookings Recorded Yet</p>
              <p className="text-xs sm:text-sm text-[#525852] max-w-md mx-auto">
                Create a room check-in, banquet reservation, or convert an incoming guest enquiry
                directly from Monitoring.
              </p>
              <button
                type="button"
                onClick={openNewBooking}
                className="min-h-[42px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Log First Booking</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#F6F4EF] border-b border-[#202D29]/12 text-[11px] uppercase tracking-wider text-[#525852]">
                    <th className="py-3 px-4">Ref / Type</th>
                    <th className="py-3 px-4">Guest</th>
                    <th className="py-3 px-4">Dates &amp; Rooms</th>
                    <th className="py-3 px-4 text-right">Billing</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202D29]/10">
                  {bookings.map((bk) => (
                    <tr key={bk.id} className="hover:bg-[#FCFAF6]">
                      <td className="py-3 px-4 align-top">
                        <p className="font-mono text-xs font-semibold text-[#202D29] tabular-nums">
                          {bk.reference}
                        </p>
                        <p className="text-[11px] text-[#6F7D70] mt-0.5">{bk.bookingKind}</p>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <p className="font-medium text-[#202D29]">{bk.guestName}</p>
                        <p className="text-xs text-[#525852] tabular-nums">{bk.guestPhone}</p>
                      </td>
                      <td className="py-3 px-4 align-top tabular-nums">
                        <p className="text-xs text-[#202D29]">
                          {bk.checkInDate} → {bk.checkOutDate}
                        </p>
                        <p className="text-[11px] text-[#6F7D70] mt-0.5">
                          {bk.roomNumbers.length > 0
                            ? `Rooms: ${bk.roomNumbers.join(', ')}`
                            : 'No room assigned yet'}
                        </p>
                      </td>
                      <td className="py-3 px-4 align-top text-right tabular-nums">
                        <p className="font-medium text-[#202D29]">
                          ₹{bk.totalAmount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-[#6F7D70]">
                          Paid ₹{bk.paidAmount.toLocaleString('en-IN')} · {bk.paymentStatus}
                        </p>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <span className="text-xs font-medium text-[#202D29]">{bk.status}</span>
                      </td>
                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditBooking(bk)}
                            className="min-h-[34px] px-2.5 border border-[#202D29]/20 text-xs hover:border-[#A88A5C] cursor-pointer"
                          >
                            Manage
                          </button>
                          {confirmDeleteId === bk.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteBooking(bk.id)}
                              className="min-h-[34px] px-2.5 bg-red-700 text-white text-xs cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(bk.id)}
                              aria-label="Delete booking"
                              className="min-h-[34px] px-2 border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* EDIT ROOM DRAWER / MODAL */}
      {editingRoom && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/15 max-w-md w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
              <h3 className="font-display text-xl text-[#202D29]">
                Room {editingRoom.roomNumber} · Floor {editingRoom.floor}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="w-9 h-9 inline-flex items-center justify-center text-[#525852] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">Status</label>
                <select
                  value={editingRoom.status}
                  onChange={(e) =>
                    setEditingRoom({ ...editingRoom, status: e.target.value as PmsRoomStatus })
                  }
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                >
                  <option value="Available">Available</option>
                  <option value="Occupied">Occupied</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Housekeeping">Housekeeping</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Housekeeping
                </label>
                <select
                  value={editingRoom.housekeeping}
                  onChange={(e) =>
                    setEditingRoom({
                      ...editingRoom,
                      housekeeping: e.target.value as PmsHousekeepingStatus,
                    })
                  }
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                >
                  <option value="Clean">Clean</option>
                  <option value="Inspecting">Inspecting</option>
                  <option value="Needs Cleaning">Needs Cleaning</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Nightly Tariff (INR)
                </label>
                <input
                  type="number"
                  value={editingRoom.tariff}
                  onChange={(e) =>
                    setEditingRoom({
                      ...editingRoom,
                      tariff: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Current Guest Name
                </label>
                <input
                  type="text"
                  value={editingRoom.currentGuestName}
                  onChange={(e) =>
                    setEditingRoom({ ...editingRoom, currentGuestName: e.target.value })
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525852] mb-1">Notes</label>
              <textarea
                rows={2}
                value={editingRoom.notes}
                onChange={(e) => setEditingRoom({ ...editingRoom, notes: e.target.value })}
                className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="min-h-[40px] px-4 py-2 border border-[#202D29]/20 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await saveRoomRecord(editingRoom);
                  setEditingRoom(null);
                  setNotice(`Room ${editingRoom.roomNumber} updated.`);
                }}
                className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium cursor-pointer"
              >
                Save Room
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOOKING MODAL */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveBooking}
            className="bg-white border border-[#202D29]/15 max-w-2xl w-full p-5 sm:p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
              <h3 className="font-display text-xl text-[#202D29]">
                {editingBookingId ? 'Update PMS Booking' : 'Create Room / Banquet Booking'}
              </h3>
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="w-9 h-9 inline-flex items-center justify-center text-[#525852] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">Booking Type</label>
                <select
                  value={bKind}
                  onChange={(e) => setBKind(e.target.value as PmsBookingRecord['bookingKind'])}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                >
                  <option value="Room Stay">Room Stay</option>
                  <option value="Banquet Event">Banquet Event</option>
                  <option value="Corporate Group">Corporate Group</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">Status</label>
                <select
                  value={bStatus}
                  onChange={(e) => setBStatus(e.target.value as PmsBookingRecord['status'])}
                  className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                >
                  <option value="Pending">Pending</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Checked In">Checked In</option>
                  <option value="Checked Out">Checked Out</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">Guests Count</label>
                <input
                  type="number"
                  min={1}
                  value={bGuestsCount}
                  onChange={(e) => setBGuestsCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">Guest Name *</label>
                <input
                  type="text"
                  required
                  value={bGuestName}
                  onChange={(e) => setBGuestName(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">Mobile *</label>
                <input
                  type="tel"
                  required
                  value={bGuestPhone}
                  onChange={(e) => setBGuestPhone(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Check-in Date
                </label>
                <input
                  type="date"
                  value={bCheckIn}
                  onChange={(e) => setBCheckIn(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Check-out Date
                </label>
                <input
                  type="date"
                  value={bCheckOut}
                  onChange={(e) => setBCheckOut(e.target.value)}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525852] mb-1.5">
                Assign Rooms ({bRooms.length} selected)
              </label>
              <div className="max-h-32 overflow-y-auto p-2 bg-[#FCFAF6] border border-[#202D29]/15 grid grid-cols-5 sm:grid-cols-8 gap-1.5">
                {rooms.map((rm) => {
                  const selected = bRooms.includes(rm.roomNumber);
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() =>
                        setBRooms(
                          selected
                            ? bRooms.filter((n) => n !== rm.roomNumber)
                            : [...bRooms, rm.roomNumber]
                        )
                      }
                      className={`h-8 text-xs font-mono cursor-pointer border ${
                        selected
                          ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                          : 'bg-white text-[#242724] border-[#202D29]/15 hover:border-[#A88A5C]'
                      }`}
                    >
                      {rm.roomNumber}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Total Amount (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={bTotal}
                  onChange={(e) => setBTotal(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Paid Amount (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={bPaid}
                  onChange={(e) => setBPaid(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525852] mb-1">Booking Notes</label>
              <textarea
                rows={2}
                value={bNotes}
                onChange={(e) => setBNotes(e.target.value)}
                className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="min-h-[40px] px-4 py-2 border border-[#202D29]/20 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Booking</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: number;
  tone?: 'default' | 'emerald' | 'dark' | 'amber' | 'slate';
}) {
  const accent =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'amber'
        ? 'text-amber-700'
        : tone === 'dark'
          ? 'text-[#202D29]'
          : 'text-[#525852]';

  return (
    <div className="bg-white border border-[#202D29]/12 p-4">
      <p className="text-xs text-[#6F7D70]">{label}</p>
      <p className={`font-display text-2xl sm:text-3xl mt-1 tabular-nums ${accent}`}>{value}</p>
    </div>
  );
}
