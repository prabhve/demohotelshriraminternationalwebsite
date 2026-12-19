import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightCircle,
  BedDouble,
  CheckCircle2,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  buildCanonical40Rooms,
  computeBookingFinancials,
  findRoomConflicts,
  formatStaffPmsError,
  getRoomAvailability,
  saveBookingTransaction,
} from '../../services/pmsService';
import { sanitizeFirestoreId } from '../../services/dbValidation';
import {
  getEnquiryCategoryMeta,
  getEnquiryPmsEligibility,
  resolveRoomStayPurpose,
  type CanonicalRoomStayPurpose,
} from '../../utils/enquiryClassification';
import type {
  EnquiryRecord,
  PmsBookingRecord,
  PmsBookingStatus,
  PmsExtraCharge,
  PmsPaymentEntry,
  PmsRoomRecord,
  StaffRole,
} from '../../types/admin';

interface EnquiryToPmsModalProps {
  enquiry: EnquiryRecord | null;
  isCloudAuthed: boolean;
  actorEmail: string;
  actorRole: StaffRole;
  onClose: () => void;
  onOpenPmsBooking: (bookingId: string) => void;
}

const STAY_PURPOSES: CanonicalRoomStayPurpose[] = [
  'Individual Stay',
  'Business / Corporate Visit',
  'Family Stay',
  'Group Stay',
];

const PAYMENT_METHODS: PmsPaymentEntry['method'][] = [
  'Cash',
  'UPI',
  'Card',
  'Bank Transfer',
  'Advance',
];

export function EnquiryToPmsModal({
  enquiry,
  isCloudAuthed,
  actorEmail,
  actorRole,
  onClose,
  onOpenPmsBooking,
}: EnquiryToPmsModalProps) {
  const { settings } = useSiteContent();
  const submitLockRef = useRef(false);

  const [rooms, setRooms] = useState<PmsRoomRecord[]>([]);
  const [bookings, setBookings] = useState<PmsBookingRecord[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState('');
  const [inventoryRetryTick, setInventoryRetryTick] = useState(0);

  // Form state (never invents missing guest info!)
  const [bookingId, setBookingId] = useState('');
  const [bookingRef, setBookingRef] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [adultsInput, setAdultsInput] = useState('');
  const [childrenInput, setChildrenInput] = useState('0');
  const [requestedRoomsInput, setRequestedRoomsInput] = useState('');
  const [stayPurpose, setStayPurpose] = useState<CanonicalRoomStayPurpose>('Individual Stay');
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [saveUnassignedPending, setSaveUnassignedPending] = useState(false);
  const [nightlyRateInput, setNightlyRateInput] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [extraChargeLabel, setExtraChargeLabel] = useState('Additional Charges');
  const [extraChargeAmountInput, setExtraChargeAmountInput] = useState('0');
  const [advanceInput, setAdvanceInput] = useState('0');
  const [advanceMethod, setAdvanceMethod] = useState<PmsPaymentEntry['method']>('UPI');
  const [bookingStatus, setBookingStatus] = useState<PmsBookingStatus>('Pending');
  const [holdDate, setHoldDate] = useState('');
  const [holdTime, setHoldTime] = useState('18:00');
  const [staffNotes, setStaffNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdResult, setCreatedResult] = useState<{
    bookingId: string;
    reference: string;
    guestName: string;
    roomNumbers: string[];
    checkInDate: string;
    checkOutDate: string;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    status: PmsBookingStatus;
  } | null>(null);

  const eligibility = useMemo(() => getEnquiryPmsEligibility(enquiry), [enquiry]);

  // Reset form strictly when a new enquiry is opened (no invented dates/adults/confirmed/paid defaults)
  useEffect(() => {
    if (!enquiry) return;
    const stableEnqPart = sanitizeFirestoreId(enquiry.id, 'enq').slice(0, 96);
    setBookingId(`bkg-enq-${stableEnqPart}`);
    setBookingRef(`PMS-${String(Date.now()).slice(-6)}`);
    setGuestName(enquiry.fullName || '');
    setGuestPhone(enquiry.mobileNumber || '');
    setGuestEmail(enquiry.email || '');
    setCheckInDate(enquiry.checkInDate || '');
    setCheckOutDate(enquiry.checkOutDate || '');
    setAdultsInput(
      typeof enquiry.adults === 'number' && enquiry.adults >= 1 ? String(enquiry.adults) : ''
    );
    setChildrenInput(
      typeof enquiry.children === 'number' && enquiry.children >= 0
        ? String(enquiry.children)
        : '0'
    );
    setRequestedRoomsInput(
      typeof enquiry.numberOfRooms === 'number' && enquiry.numberOfRooms >= 1
        ? String(enquiry.numberOfRooms)
        : ''
    );
    setStayPurpose(resolveRoomStayPurpose(enquiry));
    setSelectedRooms([]);
    setSaveUnassignedPending(false);
    setNightlyRateInput(
      typeof settings.defaultRoomTariff === 'number' && settings.defaultRoomTariff > 0
        ? String(settings.defaultRoomTariff)
        : ''
    );
    setDiscountInput('0');
    setExtraChargeLabel('Additional Charges');
    setExtraChargeAmountInput('0');
    setAdvanceInput('0');
    setAdvanceMethod('UPI');
    setBookingStatus('Pending');
    setHoldDate(enquiry.checkInDate || '');
    setHoldTime('18:00');

    const noteParts = [
      enquiry.specialRequests ? `Guest Requests: ${enquiry.specialRequests}` : '',
      enquiry.staffNotes ? `Enquiry Notes: ${enquiry.staffNotes}` : '',
      !enquiry.specialRequests && enquiry.summary ? enquiry.summary : '',
    ].filter(Boolean);
    setStaffNotes(noteParts.join(' | ').slice(0, 520));

    setSubmitError('');
    setCreatedResult(null);
    submitLockRef.current = false;
  }, [enquiry?.id, settings.defaultRoomTariff]);

  // Live Firestore subscriptions for authoritative room inventory & bookings while modal is open
  useEffect(() => {
    if (!enquiry || !isCloudAuthed) {
      setInventoryLoading(false);
      return;
    }

    setInventoryLoading(true);
    setInventoryError('');
    let roomsReady = false;
    let bookingsReady = false;
    const markReady = () => {
      if (roomsReady && bookingsReady) setInventoryLoading(false);
    };

    const unsubRooms = onSnapshot(
      query(collection(db, 'pms_rooms'), limit(60)),
      (snap) => {
        if (snap.empty) {
          setRooms(buildCanonical40Rooms(settings.defaultRoomTariff || 2200));
        } else {
          const list: PmsRoomRecord[] = [];
          snap.forEach((d) => {
            list.push({ id: d.id, ...(d.data() as Omit<PmsRoomRecord, 'id'>) });
          });
          list.sort((a, b) =>
            String(a.roomNumber || '').localeCompare(String(b.roomNumber || ''), undefined, {
              numeric: true,
            })
          );
          setRooms(list);
        }
        roomsReady = true;
        markReady();
      },
      (err) => {
        setInventoryError(err.message || 'Unable to load live room availability.');
        roomsReady = true;
        markReady();
      }
    );

    const unsubBookings = onSnapshot(
      query(collection(db, 'pms_bookings'), limit(350)),
      (snap) => {
        const list: PmsBookingRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<PmsBookingRecord, 'id'>) });
        });
        setBookings(list);
        bookingsReady = true;
        markReady();
      },
      (err) => {
        setInventoryError(err.message || 'Unable to load existing bookings for conflict checks.');
        bookingsReady = true;
        markReady();
      }
    );

    return () => {
      unsubRooms();
      unsubBookings();
    };
  }, [enquiry?.id, inventoryRetryTick, isCloudAuthed, settings.defaultRoomTariff]);

  // Escape to close safely when not submitting
  useEffect(() => {
    if (!enquiry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enquiry, onClose, submitting]);

  const datesValid = Boolean(checkInDate && checkOutDate && checkOutDate > checkInDate);

  const [roomDateRevalidationNotice, setRoomDateRevalidationNotice] = useState('');

  const roomAvailabilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getRoomAvailability>>();
    if (!datesValid) return map;
    for (const room of rooms) {
      map.set(
        room.roomNumber,
        getRoomAvailability({
          room,
          bookings,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          excludeBookingId: bookingId || undefined,
        })
      );
    }
    return map;
  }, [bookingId, bookings, checkInDate, checkOutDate, datesValid, rooms]);

  const availableRooms = useMemo(() => {
    if (!datesValid) return [];
    return rooms
      .filter((r) => roomAvailabilityMap.get(r.roomNumber)?.availableForRequestedDates)
      .sort((a, b) => {
        const aClean = a.housekeeping === 'Clean' ? 0 : 1;
        const bClean = b.housekeeping === 'Clean' ? 0 : 1;
        if (aClean !== bClean) return aClean - bClean;
        return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
      });
  }, [datesValid, roomAvailabilityMap, rooms]);

  // Revalidate selected rooms when dates change — keep guest inputs intact, remove only newly invalid rooms
  useEffect(() => {
    if (!datesValid || selectedRooms.length === 0 || inventoryLoading) return;
    const removed: string[] = [];
    const stillValid = selectedRooms.filter((rNo) => {
      const avail = roomAvailabilityMap.get(rNo);
      if (avail && !avail.availableForRequestedDates) {
        removed.push(`Room ${rNo} (${avail.availabilityReason})`);
        return false;
      }
      return true;
    });
    if (removed.length > 0) {
      setSelectedRooms(stillValid);
      setRoomDateRevalidationNotice(
        `Removed unavailable room(s) for ${checkInDate} → ${checkOutDate}: ${removed.join('; ')}`
      );
    }
  }, [checkInDate, checkOutDate, datesValid, inventoryLoading, roomAvailabilityMap, selectedRooms]);

  const selectedRoomConflicts = useMemo(() => {
    if (!datesValid || selectedRooms.length === 0) return [];
    return findRoomConflicts({
      rooms,
      bookings,
      requestedRooms: selectedRooms,
      checkInDate,
      checkOutDate,
      excludeBookingId: bookingId || undefined,
    });
  }, [bookingId, bookings, checkInDate, checkOutDate, datesValid, rooms, selectedRooms]);

  const parsedAdults = adultsInput.trim() === '' ? NaN : Number(adultsInput);
  const parsedChildren = childrenInput.trim() === '' ? 0 : Number(childrenInput);
  const parsedRequestedRooms =
    requestedRoomsInput.trim() === '' ? NaN : Number(requestedRoomsInput);
  const parsedRate = nightlyRateInput.trim() === '' ? NaN : Number(nightlyRateInput);
  const parsedDiscount = Math.max(0, Number(discountInput) || 0);
  const parsedExtraAmt = Math.max(0, Number(extraChargeAmountInput) || 0);
  const parsedAdvance = Math.max(0, Number(advanceInput) || 0);

  const calc = useMemo(
    () =>
      computeBookingFinancials({
        checkInDate: checkInDate || '2026-01-01',
        checkOutDate: datesValid ? checkOutDate : '2026-01-02',
        roomCount: Math.max(
          1,
          selectedRooms.length > 0
            ? selectedRooms.length
            : Number.isFinite(parsedRequestedRooms) && parsedRequestedRooms >= 1
              ? parsedRequestedRooms
              : 1
        ),
        nightlyRate: Number.isFinite(parsedRate) && parsedRate >= 0 ? parsedRate : 0,
        extraChargesAmountOverride: parsedExtraAmt,
        discountAmount: parsedDiscount,
        paidAmountOverride: parsedAdvance,
      }),
    [
      checkInDate,
      checkOutDate,
      datesValid,
      parsedAdvance,
      parsedDiscount,
      parsedExtraAmt,
      parsedRate,
      parsedRequestedRooms,
      selectedRooms.length,
    ]
  );

  if (!enquiry) return null;

  const categoryMeta = getEnquiryCategoryMeta(eligibility.category);

  const toggleRoom = (roomNo: string) => {
    setSaveUnassignedPending(false);
    setSelectedRooms((prev) =>
      prev.includes(roomNo) ? prev.filter((r) => r !== roomNo) : [...prev, roomNo]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;
    setSubmitError('');

    if (!isCloudAuthed) {
      setSubmitError('Connect Google Cloud Auth to convert this enquiry into a persistent PMS booking.');
      return;
    }

    if (!eligibility.eligible) {
      setSubmitError(eligibility.reason);
      return;
    }

    if (inventoryLoading) {
      setSubmitError('Still verifying live room availability. Please wait a moment and retry.');
      return;
    }

    if (inventoryError) {
      setSubmitError('Live room availability could not be verified. Click Retry Availability before saving.');
      return;
    }

    if (guestName.trim().length < 2) {
      setSubmitError('Enter the guest full name (minimum 2 characters).');
      return;
    }

    if (guestPhone.trim().replace(/[^\d]/g, '').length < 6) {
      setSubmitError('Enter a valid guest mobile number.');
      return;
    }

    if (!checkInDate || !checkOutDate) {
      setSubmitError('Check-in and check-out dates are required before creating the booking.');
      return;
    }

    if (checkOutDate <= checkInDate) {
      setSubmitError('Check-out date must be after check-in date.');
      return;
    }

    if (!Number.isInteger(parsedAdults) || parsedAdults < 1 || parsedAdults > 200) {
      setSubmitError('Enter the verified number of adults (at least 1).');
      return;
    }

    if (!Number.isInteger(parsedChildren) || parsedChildren < 0 || parsedChildren > 200) {
      setSubmitError('Enter a valid number of children (0 or more).');
      return;
    }

    if (
      !Number.isInteger(parsedRequestedRooms) ||
      parsedRequestedRooms < 1 ||
      parsedRequestedRooms > 40
    ) {
      setSubmitError('Enter the number of rooms required (1–40).');
      return;
    }

    if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100000) {
      setSubmitError('Enter a valid nightly tariff per room (₹0–₹1,00,000).');
      return;
    }

    if (selectedRooms.length === 0 && !saveUnassignedPending) {
      setSubmitError(
        'Select at least one available room number, or check "Save as unassigned pending booking" to assign later.'
      );
      return;
    }

    if (selectedRooms.length === 0 && (bookingStatus === 'Confirmed' || bookingStatus === 'Reserved')) {
      setSubmitError(
        'Unassigned bookings must use Pending status. Select room number(s) to Reserve or Confirm.'
      );
      return;
    }

    if (selectedRoomConflicts.length > 0) {
      setSubmitError(selectedRoomConflicts[0]);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const nowIso = new Date().toISOString();
      const initialPayments: PmsPaymentEntry[] =
        parsedAdvance > 0
          ? [
              {
                id: `pay-${Date.now()}`,
                amount: parsedAdvance,
                method: advanceMethod,
                kind: 'Payment',
                note: 'Advance recorded during enquiry conversion',
                recordedBy: actorEmail,
                recordedAt: nowIso,
              },
            ]
          : [];

      const initialExtras: PmsExtraCharge[] =
        parsedExtraAmt > 0
          ? [
              {
                id: `chg-${Date.now()}`,
                label: extraChargeLabel.trim() || 'Additional Charges',
                amount: parsedExtraAmt,
                addedBy: actorEmail,
                addedAt: nowIso,
              },
            ]
          : [];

      const finalCalc = computeBookingFinancials({
        checkInDate,
        checkOutDate,
        roomCount: Math.max(1, selectedRooms.length > 0 ? selectedRooms.length : parsedRequestedRooms),
        nightlyRate: parsedRate,
        extraCharges: initialExtras,
        discountAmount: parsedDiscount,
        payments: initialPayments,
      });

      const structuredNotes = [
        `Stay Purpose: ${stayPurpose}`,
        `Source Enquiry: ${enquiry.reference} (${enquiry.enquiryType})`,
        staffNotes.trim(),
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 600);

      const finalRef = (bookingRef.trim() || `PMS-${String(Date.now()).slice(-6)}`).slice(0, 40);

      // Room enquiries ALWAYS create bookingKind = 'Room Stay' (including Group Stay!)
      const record: PmsBookingRecord = {
        id: bookingId,
        reference: finalRef,
        bookingKind: 'Room Stay',
        bookingSource: 'Website Enquiry',
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        guestEmail: guestEmail.trim(),
        roomNumbers: selectedRooms,
        checkInDate,
        checkOutDate,
        guestsCount: parsedAdults + parsedChildren,
        adults: parsedAdults,
        children: parsedChildren,
        nights: finalCalc.nights,
        nightlyRate: finalCalc.nightlyRate,
        baseAmount: finalCalc.baseAmount,
        extraChargesAmount: finalCalc.extraChargesAmount,
        discountAmount: finalCalc.discountAmount,
        totalAmount: finalCalc.totalAmount,
        advanceAmount: parsedAdvance,
        paidAmount: finalCalc.paidAmount,
        balanceAmount: finalCalc.balanceAmount,
        paymentStatus: finalCalc.paymentStatus,
        payments: initialPayments,
        extraCharges: initialExtras,
        status: bookingStatus,
        holdUntilDate:
          bookingStatus === 'Reserved' || bookingStatus === 'Pending' ? holdDate || checkInDate : '',
        holdUntilTime:
          bookingStatus === 'Reserved' || bookingStatus === 'Pending' ? holdTime || '18:00' : '',
        sourceEnquiryId: enquiry.id,
        sourceEnquiryRef: enquiry.reference,
        notes: structuredNotes,
      };

      await saveBookingTransaction({
        booking: record,
        existingBooking: null,
        allRooms: rooms,
        allBookings: bookings,
        actorEmail,
        actorRole,
        sourceEnquiryId: enquiry.id,
      });

      setCreatedResult({
        bookingId: record.id,
        reference: record.reference,
        guestName: record.guestName,
        roomNumbers: record.roomNumbers,
        checkInDate: record.checkInDate,
        checkOutDate: record.checkOutDate,
        totalAmount: record.totalAmount,
        paidAmount: record.paidAmount,
        balanceAmount: record.balanceAmount,
        status: record.status,
      });
    } catch (err) {
      setSubmitError(formatStaffPmsError(err));
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="convert-enquiry-modal-title"
    >
      <div className="bg-white border border-[#202D29]/20 shadow-2xl w-full max-w-3xl max-h-[85dvh] sm:max-h-[84vh] overflow-y-auto my-auto">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-[#202D29]/12 px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-[#8C7046]">
                Source: {enquiry.reference}
              </span>
              <span className={`px-2 py-0.5 border text-[10px] font-medium ${categoryMeta.tone}`}>
                {categoryMeta.label}
              </span>
            </div>
            <h2
              id="convert-enquiry-modal-title"
              className="font-display text-xl sm:text-2xl text-[#202D29] mt-0.5"
            >
              Convert Enquiry to PMS Room Stay Booking
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close conversion modal"
            className="w-10 h-10 border border-[#202D29]/15 inline-flex items-center justify-center text-[#525852] hover:text-[#202D29] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Success Screen after Atomic Commit */}
        {createdResult ? (
          <div className="p-6 space-y-5">
            <div className="p-5 bg-emerald-50 border border-emerald-200 space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-xl text-emerald-950">
                    Converted to PMS Booking
                  </h3>
                  <p className="text-xs text-emerald-900 mt-1 leading-relaxed">
                    Enquiry <strong>{enquiry.reference}</strong> has been atomically linked to PMS
                    booking <strong className="font-mono">{createdResult.reference}</strong> and
                    moved to <strong>Completed / Closed</strong>.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-emerald-200 text-xs tabular-nums">
                <div>
                  <p className="text-emerald-800/80 text-[11px]">Guest</p>
                  <p className="font-medium text-emerald-950">{createdResult.guestName}</p>
                </div>
                <div>
                  <p className="text-emerald-800/80 text-[11px]">Dates</p>
                  <p className="font-mono text-emerald-950">
                    {createdResult.checkInDate} → {createdResult.checkOutDate}
                  </p>
                </div>
                <div>
                  <p className="text-emerald-800/80 text-[11px]">Rooms &amp; Status</p>
                  <p className="font-medium text-emerald-950">
                    {createdResult.roomNumbers.length > 0
                      ? `Rm ${createdResult.roomNumbers.join(', ')}`
                      : 'Unassigned'}{' '}
                    · {createdResult.status}
                  </p>
                </div>
                <div>
                  <p className="text-emerald-800/80 text-[11px]">Total / Pending</p>
                  <p className="font-mono font-semibold text-emerald-950">
                    ₹{createdResult.totalAmount.toLocaleString('en-IN')} / ₹
                    {createdResult.balanceAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] cursor-pointer"
              >
                Back to Enquiries Inbox
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = createdResult.bookingId;
                  onClose();
                  onOpenPmsBooking(targetId);
                }}
                className="min-h-[44px] px-5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Open PMS Booking Folio</span>
                <ArrowRightCircle className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : !eligibility.eligible ? (
          <div className="p-6 space-y-4">
            <div className="p-4 bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Conversion Blocked</p>
                <p>{eligibility.reason}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-5" noValidate>
            {/* Status banners */}
            <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 text-[11px] text-[#525852] flex flex-wrap items-center justify-between gap-2">
              <span>
                Enquiry status stays <strong>Active</strong> until this booking transaction commits
                atomically. Missing guest fields are left blank for verification.
              </span>
              {inventoryLoading && (
                <span className="inline-flex items-center gap-1.5 text-[#8C7046] font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading live rooms...</span>
                </span>
              )}
            </div>

            {inventoryError && (
              <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{inventoryError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setInventoryRetryTick((t) => t + 1)}
                  className="px-2.5 py-1 bg-white border border-red-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry Availability</span>
                </button>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {/* 1. Guest Information */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8C7046] border-b border-[#202D29]/10 pb-1.5">
                1. Guest Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">
                    Full Name <span className="text-red-700">*</span>
                  </label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Guest full name"
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">
                    Mobile Number <span className="text-red-700">*</span>
                  </label>
                  <input
                    type="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Email (optional)</label>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>
              </div>
            </section>

            {/* 2. Stay Information */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8C7046] border-b border-[#202D29]/10 pb-1.5">
                2. Stay Information (Booking Kind: Room Stay)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">
                    Check-In Date <span className="text-red-700">*</span>
                  </label>
                  <input
                    type="date"
                    value={checkInDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCheckInDate(next);
                      if (!holdDate) setHoldDate(next);
                    }}
                    className={`w-full h-10 px-3 border ${
                      !checkInDate ? 'bg-amber-50/70 border-amber-400' : 'bg-[#FCFAF6] border-[#202D29]/20'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">
                    Check-Out Date <span className="text-red-700">*</span>
                  </label>
                  <input
                    type="date"
                    value={checkOutDate}
                    min={checkInDate || undefined}
                    onChange={(e) => setCheckOutDate(e.target.value)}
                    className={`w-full h-10 px-3 border ${
                      !checkOutDate || (checkInDate && checkOutDate <= checkInDate)
                        ? 'bg-amber-50/70 border-amber-400'
                        : 'bg-[#FCFAF6] border-[#202D29]/20'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">
                    Adults <span className="text-red-700">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={adultsInput}
                    onChange={(e) => setAdultsInput(e.target.value)}
                    placeholder="Enter count"
                    className={`w-full h-10 px-3 border tabular-nums ${
                      !adultsInput ? 'bg-amber-50/70 border-amber-400' : 'bg-[#FCFAF6] border-[#202D29]/20'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Children</label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={childrenInput}
                    onChange={(e) => setChildrenInput(e.target.value)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">
                    Rooms Required <span className="text-red-700">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={requestedRoomsInput}
                    onChange={(e) => setRequestedRoomsInput(e.target.value)}
                    placeholder="Enter count"
                    className={`w-full h-10 px-3 border tabular-nums ${
                      !requestedRoomsInput
                        ? 'bg-amber-50/70 border-amber-400'
                        : 'bg-[#FCFAF6] border-[#202D29]/20'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Stay Purpose</label>
                  <select
                    value={stayPurpose}
                    onChange={(e) => setStayPurpose(e.target.value as CanonicalRoomStayPurpose)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    {STAY_PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Room Category</label>
                  <input
                    type="text"
                    value="Furnished AC Double Room"
                    readOnly
                    className="w-full h-10 px-3 bg-[#F6F4EF] border border-[#202D29]/15 text-[#525852]"
                  />
                </div>
              </div>
            </section>

            {/* 3. Live Room Availability & Selection */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202D29]/10 pb-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8C7046] inline-flex items-center gap-1.5">
                  <BedDouble className="w-3.5 h-3.5" />
                  <span>3. Select Available Room(s)</span>
                </h3>
                <span className="text-[11px] text-[#525852] tabular-nums">
                  {datesValid
                    ? `${availableRooms.length} available for ${checkInDate} → ${checkOutDate}`
                    : 'Enter valid dates to check availability'}
                </span>
              </div>

              {roomDateRevalidationNotice && (
                <div className="p-2.5 bg-amber-50 border border-amber-300 text-[11px] text-amber-950 flex items-start justify-between gap-2">
                  <span>{roomDateRevalidationNotice}</span>
                  <button
                    type="button"
                    onClick={() => setRoomDateRevalidationNotice('')}
                    className="text-amber-900 underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {selectedRoomConflicts.length > 0 && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-[11px] text-red-800">
                  {selectedRoomConflicts[0]}
                </div>
              )}

              {!datesValid ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3">
                  Select Check-In and Check-Out dates above to inspect real room availability.
                </p>
              ) : inventoryLoading ? (
                <div className="p-4 bg-[#FCFAF6] border border-[#202D29]/10 text-xs text-[#525852] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#8C7046]" />
                  <span>Checking authoritative room occupancy and future reservations...</span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 gap-1.5 max-h-52 overflow-y-auto p-2 bg-[#FCFAF6] border border-[#202D29]/12">
                    {rooms.map((room) => {
                      const active = selectedRooms.includes(room.roomNumber);
                      const avail = roomAvailabilityMap.get(room.roomNumber);
                      const isBlocked = Boolean(avail && !avail.availableForRequestedDates);
                      const isDirty = room.housekeeping === 'Needs Cleaning';
                      const hasFuture = Boolean(avail?.nextReservation);
                      const statusTag = isBlocked
                        ? avail?.pendingReleaseBlock
                          ? 'Pending Rel'
                          : avail?.earlyRetainedBlock
                            ? 'Retained'
                            : room.status === 'Maintenance'
                              ? 'Maint'
                              : 'Booked'
                        : isDirty
                          ? 'HK'
                          : hasFuture
                            ? `Next ${avail?.nextReservation?.checkInDate.slice(5)}`
                            : 'Ready';

                      return (
                        <button
                          key={room.id}
                          type="button"
                          disabled={isBlocked && !active}
                          onClick={() => toggleRoom(room.roomNumber)}
                          title={`Room ${room.roomNumber} · F${room.floor} · ${room.category} · ${room.housekeeping} · ${avail?.availabilityReason || 'Checking...'}`}
                          className={`min-h-[44px] px-1.5 py-1 text-left border transition-colors ${
                            active
                              ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29] font-semibold cursor-pointer'
                              : isBlocked
                                ? 'bg-red-50/70 text-red-900 border-red-200 opacity-65 cursor-not-allowed'
                                : isDirty
                                  ? 'bg-amber-50 text-amber-950 border-amber-300 hover:border-[#A88A5C] cursor-pointer'
                                  : 'bg-white text-[#202D29] border-[#202D29]/20 hover:border-[#A88A5C] cursor-pointer'
                          }`}
                        >
                          <span className="block font-mono text-xs font-semibold leading-tight">
                            {room.roomNumber}
                          </span>
                          <span className="block text-[9px] truncate opacity-80 leading-tight mt-0.5">
                            {statusTag}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#525852] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveUnassignedPending}
                      onChange={(e) => {
                        setSaveUnassignedPending(e.target.checked);
                        if (e.target.checked) {
                          setSelectedRooms([]);
                          setBookingStatus('Pending');
                        }
                      }}
                      className="w-4 h-4 accent-[#202D29]"
                    />
                    <span>Save as unassigned Pending booking (assign room number later)</span>
                  </label>
                </div>
              )}
            </section>

            {/* 4. Booking Status & Financials */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8C7046] border-b border-[#202D29]/10 pb-1.5">
                4. Booking Reference, Status &amp; Financials
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Booking Reference</label>
                  <input
                    type="text"
                    value={bookingRef}
                    onChange={(e) => setBookingRef(e.target.value)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Booking Status</label>
                  <select
                    value={bookingStatus}
                    onChange={(e) => setBookingStatus(e.target.value as PmsBookingStatus)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    <option value="Pending">Pending (Verify / Hold)</option>
                    <option value="Reserved" disabled={selectedRooms.length === 0}>
                      Reserved (Rooms Selected)
                    </option>
                    <option value="Confirmed" disabled={selectedRooms.length === 0}>
                      Confirmed (Rooms Selected)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">
                    Nightly Tariff / Room (₹) <span className="text-red-700">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={nightlyRateInput}
                    onChange={(e) => setNightlyRateInput(e.target.value)}
                    placeholder="Review tariff"
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                  <p className="text-[10px] text-[#6F7D70] mt-0.5">
                    Suggested from Hotel Settings — please review
                  </p>
                </div>
              </div>

              {(bookingStatus === 'Pending' || bookingStatus === 'Reserved') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-[#202D29] mb-1">Hold Until Date</label>
                    <input
                      type="date"
                      value={holdDate}
                      onChange={(e) => setHoldDate(e.target.value)}
                      className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#202D29] mb-1">Hold Until Time (IST)</label>
                    <input
                      type="time"
                      value={holdTime}
                      onChange={(e) => setHoldTime(e.target.value)}
                      className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Discount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Extra Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={extraChargeAmountInput}
                    onChange={(e) => setExtraChargeAmountInput(e.target.value)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Advance Paid (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={advanceInput}
                    onChange={(e) => setAdvanceInput(e.target.value)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#202D29] mb-1">Payment Method</label>
                  <select
                    value={advanceMethod}
                    onChange={(e) => setAdvanceMethod(e.target.value as PmsPaymentEntry['method'])}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {parsedExtraAmt > 0 && (
                <div className="text-xs">
                  <label className="block font-medium text-[#202D29] mb-1">Extra Charge Label</label>
                  <input
                    type="text"
                    value={extraChargeLabel}
                    onChange={(e) => setExtraChargeLabel(e.target.value)}
                    className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>
              )}

              <div className="p-3.5 bg-[#F2EEE5]/60 border border-[#A88A5C]/35 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div>
                  <p className="text-[#6F7D70] text-[11px]">Nights</p>
                  <p className="font-semibold text-[#202D29]">{datesValid ? calc.nights : '—'}</p>
                </div>
                <div>
                  <p className="text-[#6F7D70] text-[11px]">Total Amount</p>
                  <p className="font-mono font-semibold text-[#202D29]">
                    ₹{calc.totalAmount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[#6F7D70] text-[11px]">Advance Paid</p>
                  <p className="font-mono font-semibold text-emerald-800">
                    ₹{calc.paidAmount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[#6F7D70] text-[11px]">Pending Balance</p>
                  <p className="font-mono font-semibold text-[#202D29]">
                    ₹{calc.balanceAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="text-xs">
                <label className="block font-medium text-[#202D29] mb-1">
                  Staff Notes &amp; Guest Requests
                </label>
                <textarea
                  rows={2}
                  value={staffNotes}
                  onChange={(e) => setStaffNotes(e.target.value)}
                  className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
            </section>

            {/* Footer Actions */}
            <div className="pt-3 border-t border-[#202D29]/10 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="min-h-[44px] px-5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] disabled:opacity-50 cursor-pointer"
              >
                Cancel (Keep Enquiry Active)
              </button>
              <button
                type="submit"
                disabled={submitting || inventoryLoading || Boolean(inventoryError)}
                className="min-h-[44px] px-5 bg-[#202D29] hover:bg-[#2F413B] text-[#FCFAF6] text-xs font-medium disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Booking...</span>
                  </>
                ) : (
                  <>
                    <span>Create PMS Booking</span>
                    <ArrowRightCircle className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
