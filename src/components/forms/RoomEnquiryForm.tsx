import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, MessageCircle } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  confirmWhatsappHandoffStart,
  submitEnquiry,
} from '../../services/enquiryService';
import type {
  EnquiryApiResponse,
  EnquiryCategory,
  RoomEnquiryPayload,
  StayPurpose,
} from '../../types/hotel';
import {
  buildRoomWhatsAppMessage,
  isValidMobileNumber,
  isValidOptionalEmail,
  openWhatsAppHandoff,
} from '../../utils/whatsapp';
import { DirectCallStrip } from './DirectCallStrip';
import { EnquiryConfirmationCard } from './EnquiryConfirmationCard';

export interface RoomEnquiryFormProps {
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialAdults?: number;
  initialRooms?: number;
  initialPurpose?: StayPurpose;
  idPrefix?: string;
}

function getTodayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

function getNextDayIso(from?: string): string {
  const base = from ? new Date(`${from}T00:00:00`) : new Date();
  base.setDate(base.getDate() + 1);
  const offset = base.getTimezoneOffset() * 60000;
  return new Date(base.getTime() - offset).toISOString().split('T')[0];
}

function purposeToCategory(
  purpose: StayPurpose
): Extract<
  EnquiryCategory,
  'Room Reservation' | 'Business / Corporate Stay' | 'Family Stay' | 'Group Stay'
> {
  if (purpose === 'Business / Corporate Visit') return 'Business / Corporate Stay';
  if (purpose === 'Family Stay') return 'Family Stay';
  if (purpose === 'Group Stay') return 'Group Stay';
  return 'Room Reservation';
}

function newSubmissionId(): string {
  return `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Store ONLY non-PII stay preferences in sessionStorage (zero guest PII cached locally)
const ROOM_STAY_PREFS_KEY = 'sri_room_stay_prefs_v1';

interface NonPiiStayPrefs {
  checkInDate?: string;
  checkOutDate?: string;
  adults?: number;
  children?: number;
  numberOfRooms?: number;
  stayPurpose?: StayPurpose;
  earlyCheckIn?: boolean;
  lateCheckOut?: boolean;
  extraBed?: boolean;
}

function loadStayPrefs(): NonPiiStayPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(ROOM_STAY_PREFS_KEY);
    return raw ? (JSON.parse(raw) as NonPiiStayPrefs) : {};
  } catch {
    return {};
  }
}

export function RoomEnquiryForm({
  initialCheckIn,
  initialCheckOut,
  initialAdults = 2,
  initialRooms = 1,
  initialPurpose = 'Individual Stay',
  idPrefix = 'room-enq',
}: RoomEnquiryFormProps) {
  const { hotelConfig, buildWhatsAppUrl } = useSiteContent();
  const today = getTodayIso();
  const prefs = loadStayPrefs();

  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [checkInDate, setCheckInDate] = useState(
    initialCheckIn || prefs.checkInDate || today
  );
  const [checkOutDate, setCheckOutDate] = useState(
    initialCheckOut ||
      prefs.checkOutDate ||
      getNextDayIso(initialCheckIn || prefs.checkInDate || today)
  );
  const [adults, setAdults] = useState(prefs.adults ?? initialAdults);
  const [children, setChildren] = useState(prefs.children ?? 0);
  const [numberOfRooms, setNumberOfRooms] = useState(
    prefs.numberOfRooms ?? initialRooms
  );
  const [stayPurpose, setStayPurpose] = useState<StayPurpose>(
    initialPurpose || prefs.stayPurpose || 'Individual Stay'
  );
  const [earlyCheckIn, setEarlyCheckIn] = useState(prefs.earlyCheckIn ?? false);
  const [lateCheckOut, setLateCheckOut] = useState(prefs.lateCheckOut ?? false);
  const [extraBed, setExtraBed] = useState(prefs.extraBed ?? false);
  const [accessibilityNeeded, setAccessibilityNeeded] = useState(false);
  const [accessibilityDetails, setAccessibilityDetails] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionIdRef = useRef(newSubmissionId());
  const lastFingerprintRef = useRef('');
  const [completed, setCompleted] = useState<{
    apiResponse: EnquiryApiResponse;
    whatsappMessage: string;
    whatsappUrl: string;
    whatsappInitiated: boolean;
  } | null>(null);

  useEffect(() => {
    if (initialCheckIn) setCheckInDate(initialCheckIn);
    if (initialCheckOut) setCheckOutDate(initialCheckOut);
    if (initialAdults) setAdults(initialAdults);
    if (initialRooms) setNumberOfRooms(initialRooms);
    if (initialPurpose) setStayPurpose(initialPurpose);
  }, [initialCheckIn, initialCheckOut, initialAdults, initialRooms, initialPurpose]);

  useEffect(() => {
    try {
      const toSave: NonPiiStayPrefs = {
        checkInDate,
        checkOutDate,
        adults,
        children,
        numberOfRooms,
        stayPurpose,
        earlyCheckIn,
        lateCheckOut,
        extraBed,
      };
      window.sessionStorage.setItem(ROOM_STAY_PREFS_KEY, JSON.stringify(toSave));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    checkInDate,
    checkOutDate,
    adults,
    children,
    numberOfRooms,
    stayPurpose,
    earlyCheckIn,
    lateCheckOut,
    extraBed,
  ]);

  const clearError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (submitError) setSubmitError('');
  };

  const validate = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      errors.fullName = 'Please enter your full name.';
    }
    if (!mobileNumber.trim()) {
      errors.mobileNumber = 'Please enter your mobile number.';
    } else if (!isValidMobileNumber(mobileNumber)) {
      errors.mobileNumber = 'Enter a valid 10 to 15 digit mobile number.';
    }
    if (!isValidOptionalEmail(email)) {
      errors.email = 'Enter a valid email address, or leave this field blank.';
    }
    if (!checkInDate) errors.checkInDate = 'Select a check-in date.';
    if (!checkOutDate) errors.checkOutDate = 'Select a check-out date.';
    if (checkInDate && checkOutDate && checkOutDate <= checkInDate) {
      errors.checkOutDate = 'Check-out date must be after the check-in date.';
    }
    if (adults < 1) errors.adults = 'At least 1 adult is required.';
    if (numberOfRooms < 1) errors.numberOfRooms = 'At least 1 room is required.';
    if (!privacyConsent) {
      errors.privacyConsent =
        'Please confirm consent so hotel reception can respond to your enquiry.';
    }
    return errors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const accessibilityRequirements = accessibilityNeeded
      ? accessibilityDetails.trim() || 'Ground floor / step-free access requested'
      : accessibilityDetails.trim() || undefined;

    const payload: RoomEnquiryPayload = {
      enquiryType: purposeToCategory(stayPurpose),
      fullName: fullName.trim(),
      mobileNumber: mobileNumber.trim(),
      email: email.trim() || undefined,
      checkInDate,
      checkOutDate,
      adults: Number(adults),
      children: Number(children),
      numberOfRooms: Number(numberOfRooms),
      roomPreference: hotelConfig.property.roomCategory,
      stayPurpose,
      earlyCheckIn,
      lateCheckOut,
      extraBed,
      accessibilityRequirements,
      specialRequests: specialRequests.trim() || undefined,
      additionalNotes: additionalNotes.trim() || undefined,
      clientSubmissionId: submissionIdRef.current,
      website: honeypot || undefined,
    };

    const fingerprint = JSON.stringify(payload);
    if (completed && lastFingerprintRef.current === fingerprint) return;

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const apiResponse = await submitEnquiry(payload);
      const whatsappMessage = buildRoomWhatsAppMessage(payload, apiResponse.reference);
      const whatsappUrl = buildWhatsAppUrl(whatsappMessage);
      lastFingerprintRef.current = fingerprint;
      try {
        window.sessionStorage.removeItem(ROOM_STAY_PREFS_KEY);
      } catch {
        // Ignore storage errors
      }
      const opened = openWhatsAppHandoff(whatsappUrl);
      if (opened) {
        void confirmWhatsappHandoffStart(
          apiResponse.reference,
          apiResponse.handoffNonce
        );
      }
      setCompleted({
        apiResponse,
        whatsappMessage,
        whatsappUrl,
        whatsappInitiated: opened,
      });
    } catch (err) {
      const typedErr = err as Error & { fieldErrors?: Record<string, string> };
      if (typedErr.fieldErrors) setFieldErrors(typedErr.fieldErrors);
      setSubmitError(
        typedErr.message ||
          'Unable to submit your room enquiry right now. Please try again or call reception.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (completed) {
    return (
      <EnquiryConfirmationCard
        apiResponse={completed.apiResponse}
        whatsappMessage={completed.whatsappMessage}
        whatsappUrl={completed.whatsappUrl}
        initialWhatsappOpened={completed.whatsappInitiated}
        onReset={() => {
          setCompleted(null);
          lastFingerprintRef.current = '';
          submissionIdRef.current = newSubmissionId();
        }}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6" noValidate>
      <div className="hidden" aria-hidden="true">
        <label htmlFor={`${idPrefix}-website`}>Website</label>
        <input
          id={`${idPrefix}-website`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <div className="bg-[#F2EEE5] border border-[#202D29]/10 px-3.5 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="text-[#525852]">Room Category: </span>
          <strong className="text-[#202D29]">
            {hotelConfig.property.roomCategory}
          </strong>
        </div>
        <span className="text-[#525852]">
          Occupancy: {hotelConfig.property.standardOccupancy} · Extra bed on request
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-name`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Full Name <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            required
            autoComplete="name"
            placeholder="Your full name"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              clearError('fullName');
            }}
            aria-invalid={Boolean(fieldErrors.fullName)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.fullName && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-mobile`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Mobile Number <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-mobile`}
            type="tel"
            required
            autoComplete="tel"
            placeholder="+91 98XXX XXXXX"
            value={mobileNumber}
            onChange={(e) => {
              setMobileNumber(e.target.value);
              clearError('mobileNumber');
            }}
            aria-invalid={Boolean(fieldErrors.mobileNumber)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.mobileNumber && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.mobileNumber}
            </p>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-email`}
          className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
        >
          Email Address{' '}
          <span className="text-[#6F7D70] font-normal">
            (Optional — for enquiry receipt acknowledgement)
          </span>
        </label>
        <input
          id={`${idPrefix}-email`}
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            clearError('email');
          }}
          aria-invalid={Boolean(fieldErrors.email)}
          className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
        />
        {fieldErrors.email && (
          <p className="mt-1.5 text-xs text-red-700" role="alert">
            {fieldErrors.email}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 min-[415px]:grid-cols-2 gap-4 sm:gap-5">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-checkin`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Check-in Date <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-checkin`}
            type="date"
            min={today}
            required
            value={checkInDate}
            onChange={(e) => {
              const nextIn = e.target.value;
              setCheckInDate(nextIn);
              clearError('checkInDate');
              if (nextIn && checkOutDate && checkOutDate <= nextIn) {
                setCheckOutDate(getNextDayIso(nextIn));
                clearError('checkOutDate');
              }
            }}
            className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.checkInDate && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.checkInDate}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-checkout`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Check-out Date <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-checkout`}
            type="date"
            min={getNextDayIso(checkInDate)}
            required
            value={checkOutDate}
            onChange={(e) => {
              setCheckOutDate(e.target.value);
              clearError('checkOutDate');
            }}
            className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.checkOutDate && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.checkOutDate}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-adults`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Adults <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-adults`}
            type="number"
            min={1}
            max={80}
            required
            value={adults}
            onChange={(e) => {
              setAdults(Math.max(1, Number(e.target.value) || 1));
              clearError('adults');
            }}
            aria-invalid={Boolean(fieldErrors.adults)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.adults && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.adults}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-children`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Children <span className="text-[#6F7D70] font-normal">(Optional)</span>
          </label>
          <input
            id={`${idPrefix}-children`}
            type="number"
            min={0}
            max={40}
            value={children}
            onChange={(e) => setChildren(Math.max(0, Number(e.target.value) || 0))}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
        </div>

        <div className="min-w-0 min-[360px]:col-span-2 sm:col-span-1">
          <label
            htmlFor={`${idPrefix}-rooms`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Number of Rooms <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-rooms`}
            type="number"
            min={1}
            max={40}
            required
            value={numberOfRooms}
            onChange={(e) => {
              setNumberOfRooms(Math.max(1, Math.min(40, Number(e.target.value) || 1)));
              clearError('numberOfRooms');
            }}
            aria-invalid={Boolean(fieldErrors.numberOfRooms)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.numberOfRooms && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.numberOfRooms}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-room-category`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Room Category Preference
          </label>
          <select
            id={`${idPrefix}-room-category`}
            value={hotelConfig.property.roomCategory}
            disabled
            className="w-full min-w-0 h-11 px-3.5 bg-[#F2EEE5] border border-[#202D29]/20 text-base sm:text-sm text-[#202D29] font-medium cursor-not-allowed"
          >
            <option value={hotelConfig.property.roomCategory}>
              {hotelConfig.property.roomCategory} (All 40 Rooms)
            </option>
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-purpose`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Stay Purpose <span className="text-[#8C7046]">*</span>
          </label>
          <select
            id={`${idPrefix}-purpose`}
            value={stayPurpose}
            onChange={(e) => setStayPurpose(e.target.value as StayPurpose)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
          >
            <option value="Individual Stay">Individual Stay</option>
            <option value="Business / Corporate Visit">Business / Corporate Visit</option>
            <option value="Family Stay">Family Stay</option>
            <option value="Group Stay">Group / Event Enquiry</option>
          </select>
        </div>
      </div>

      {/* Optional Stay Preferences & Accessibility */}
      <div className="bg-[#F2EEE5]/60 border border-[#202D29]/10 p-3.5 sm:p-4 space-y-3">
        <p className="text-xs font-medium text-[#242724]">
          Optional Stay Requests{' '}
          <span className="text-[#6F7D70] font-normal">(Subject to availability)</span>
        </p>
        <div className="grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs text-[#242724]">
          <label className="flex items-center gap-2.5 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={earlyCheckIn}
              onChange={(e) => setEarlyCheckIn(e.target.checked)}
              className="w-4 h-4 accent-[#202D29] cursor-pointer shrink-0"
            />
            <span>Early check-in</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={lateCheckOut}
              onChange={(e) => setLateCheckOut(e.target.checked)}
              className="w-4 h-4 accent-[#202D29] cursor-pointer shrink-0"
            />
            <span>Late check-out</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={extraBed}
              onChange={(e) => setExtraBed(e.target.checked)}
              className="w-4 h-4 accent-[#202D29] cursor-pointer shrink-0"
            />
            <span>Extra bed</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={accessibilityNeeded}
              onChange={(e) => setAccessibilityNeeded(e.target.checked)}
              className="w-4 h-4 accent-[#202D29] cursor-pointer shrink-0"
            />
            <span>Accessibility support</span>
          </label>
        </div>
        {accessibilityNeeded && (
          <input
            type="text"
            value={accessibilityDetails}
            onChange={(e) => setAccessibilityDetails(e.target.value)}
            placeholder="Specify lower-floor preference, elevator proximity, or mobility support..."
            className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#242724]"
          />
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-requests`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Special Requests <span className="text-[#6F7D70] font-normal">(Optional)</span>
          </label>
          <textarea
            id={`${idPrefix}-requests`}
            rows={2}
            placeholder="Arrival timing, seasonal room heater, or corporate billing details"
            value={specialRequests}
            onChange={(e) => setSpecialRequests(e.target.value)}
            className="w-full min-w-0 p-3 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none resize-y"
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-additional-notes`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Additional Notes <span className="text-[#6F7D70] font-normal">(Optional)</span>
          </label>
          <textarea
            id={`${idPrefix}-additional-notes`}
            rows={2}
            placeholder="Vehicle parking, meal timing, or pickup guidance"
            value={additionalNotes}
            onChange={(e) => setAdditionalNotes(e.target.value)}
            className="w-full min-w-0 p-3 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none resize-y"
          />
        </div>
      </div>

      {/* Required Privacy Consent */}
      <div>
        <label className="flex items-start gap-3 cursor-pointer select-none py-1">
          <input
            id={`${idPrefix}-consent`}
            type="checkbox"
            checked={privacyConsent}
            onChange={(e) => {
              setPrivacyConsent(e.target.checked);
              clearError('privacyConsent');
            }}
            aria-invalid={Boolean(fieldErrors.privacyConsent)}
            className="mt-0.5 w-4 h-4 accent-[#202D29] border border-[#202D29]/30 cursor-pointer shrink-0"
          />
          <span className="text-xs text-[#525852] leading-relaxed">
            I consent to Hotel Shri Ram International using my enquiry details to check
            availability and contact me via WhatsApp, phone, or optional email. I
            understand that submitting this enquiry does not automatically confirm a room
            reservation. <span className="text-[#8C7046]">*</span>
          </span>
        </label>
        {fieldErrors.privacyConsent && (
          <p className="mt-1.5 text-xs text-red-700" role="alert">
            {fieldErrors.privacyConsent}
          </p>
        )}
      </div>

      {submitError && (
        <div
          className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800"
          role="alert"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#202D29]/10">
        <p className="text-xs text-[#525852] leading-relaxed max-w-md">
          Submitting saves your enquiry directly with reception and prepares WhatsApp for{' '}
          <span className="text-[#202D29] font-medium tabular-nums whitespace-nowrap">
            {hotelConfig.contact.mobileDisplay}
          </span>
          .
        </p>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] disabled:opacity-60 transition-colors cursor-pointer shrink-0 text-center min-[360px]:whitespace-nowrap"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Saving Enquiry...</span>
            </>
          ) : (
            <>
              <MessageCircle className="w-4 h-4 text-[#D6BE96]" />
              <span>Continue to WhatsApp</span>
            </>
          )}
        </button>
      </div>

      <DirectCallStrip prompt="Prefer speaking directly?" />
    </form>
  );
}
