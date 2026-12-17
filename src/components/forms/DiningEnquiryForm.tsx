import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, MessageCircle, Phone } from 'lucide-react';
import { HOTEL_CONFIG } from '../../config/hotel';
import { submitEnquiry } from '../../services/enquiryService';
import type {
  DiningEnquiryPayload,
  DiningVenuePreference,
  EnquiryApiResponse,
} from '../../types/hotel';
import {
  buildDiningWhatsAppMessage,
  buildWhatsAppUrl,
  isValidMobileNumber,
  isValidOptionalEmail,
  openWhatsAppHandoff,
} from '../../utils/whatsapp';
import { EnquiryConfirmationCard } from './EnquiryConfirmationCard';

export interface DiningEnquiryFormProps {
  defaultVenue?: DiningVenuePreference;
  idPrefix?: string;
}

const DINING_VENUES: DiningVenuePreference[] = [
  'In-House Multicuisine Restaurant',
  'Platinum Cafe',
  'Hills Bar & Lounge',
  'In-Room Dining / Group Meal',
];

function getTodayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

export function DiningEnquiryForm({
  defaultVenue = 'In-House Multicuisine Restaurant',
  idPrefix = 'dining-enq',
}: DiningEnquiryFormProps) {
  const today = getTodayIso();
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [diningVenue, setDiningVenue] = useState<DiningVenuePreference>(defaultVenue);
  const [preferredDate, setPreferredDate] = useState('');
  const [guestCount, setGuestCount] = useState('');
  const [cuisinePreference, setCuisinePreference] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const lastFingerprintRef = useRef('');
  const [completed, setCompleted] = useState<{
    apiResponse: EnquiryApiResponse;
    whatsappMessage: string;
    whatsappUrl: string;
  } | null>(null);

  useEffect(() => {
    setDiningVenue(defaultVenue);
  }, [defaultVenue]);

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
    if (!message.trim() || message.trim().length < 6) {
      errors.message = 'Please share a brief note about your dining enquiry.';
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

    const payload: DiningEnquiryPayload = {
      enquiryType: 'Dining Enquiry',
      fullName: fullName.trim(),
      mobileNumber: mobileNumber.trim(),
      email: email.trim() || undefined,
      diningVenue,
      preferredDate: preferredDate || undefined,
      guestCount: guestCount.trim() || undefined,
      cuisinePreference: cuisinePreference.trim() || undefined,
      message: message.trim(),
      website: honeypot || undefined,
    };

    const fingerprint = JSON.stringify(payload);
    if (completed && lastFingerprintRef.current === fingerprint) return;

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const apiResponse = await submitEnquiry(payload);
      const whatsappMessage = buildDiningWhatsAppMessage(payload, apiResponse.reference);
      const whatsappUrl = buildWhatsAppUrl(whatsappMessage);
      lastFingerprintRef.current = fingerprint;
      setCompleted({ apiResponse, whatsappMessage, whatsappUrl });
      openWhatsAppHandoff(whatsappUrl);
    } catch (err) {
      const typedErr = err as Error & { fieldErrors?: Record<string, string> };
      if (typedErr.fieldErrors) setFieldErrors(typedErr.fieldErrors);
      setSubmitError(
        typedErr.message ||
          'Unable to submit your dining enquiry right now. Please try again or call reception.'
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
        onReset={() => {
          setCompleted(null);
          lastFingerprintRef.current = '';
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-email`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Email Address{' '}
            <span className="text-[#6F7D70] font-normal">(Optional)</span>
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

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-venue`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Dining Space <span className="text-[#8C7046]">*</span>
          </label>
          <select
            id={`${idPrefix}-venue`}
            value={diningVenue}
            onChange={(e) => setDiningVenue(e.target.value as DiningVenuePreference)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
          >
            {DINING_VENUES.map((venue) => (
              <option key={venue} value={venue}>
                {venue}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 min-[415px]:grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-date`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Preferred Date <span className="text-[#6F7D70] font-normal">(Optional)</span>
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            min={today}
            value={preferredDate}
            onChange={(e) => setPreferredDate(e.target.value)}
            className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-guests`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Number of Guests <span className="text-[#6F7D70] font-normal">(Optional)</span>
          </label>
          <input
            id={`${idPrefix}-guests`}
            type="text"
            placeholder="e.g. 6 guests"
            value={guestCount}
            onChange={(e) => setGuestCount(e.target.value)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
          />
        </div>

        <div className="min-w-0 min-[415px]:col-span-2 sm:col-span-1">
          <label
            htmlFor={`${idPrefix}-cuisine`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Cuisine Preference <span className="text-[#6F7D70] font-normal">(Optional)</span>
          </label>
          <select
            id={`${idPrefix}-cuisine`}
            value={cuisinePreference}
            onChange={(e) => setCuisinePreference(e.target.value)}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
          >
            <option value="">No preference / Mix</option>
            <option value="North Indian Vegetarian">North Indian Vegetarian</option>
            <option value="North Indian Non-Vegetarian">North Indian Non-Vegetarian</option>
            <option value="Chinese Cuisine">Chinese Cuisine</option>
            <option value="Refreshments / Lounge">Refreshments / Lounge</option>
          </select>
        </div>
      </div>

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-message`}
          className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
        >
          Dining Details / Request <span className="text-[#8C7046]">*</span>
        </label>
        <textarea
          id={`${idPrefix}-message`}
          rows={3}
          required
          placeholder="Family dinner enquiry, group lunch arrangement, dietary requirements, or questions for our kitchen team"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            clearError('message');
          }}
          className="w-full min-w-0 p-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none resize-y"
        />
        {fieldErrors.message && (
          <p className="mt-1.5 text-xs text-red-700" role="alert">
            {fieldErrors.message}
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
          Submitting prepares a WhatsApp dining enquiry for{' '}
          <span className="text-[#202D29] font-medium tabular-nums">
            {HOTEL_CONFIG.contact.mobileDisplay}
          </span>
          . Press Send inside WhatsApp to reach reception.
        </p>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] disabled:opacity-60 transition-colors cursor-pointer shrink-0 text-center min-[360px]:whitespace-nowrap"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Preparing Enquiry...</span>
            </>
          ) : (
            <>
              <MessageCircle className="w-4 h-4 text-[#D6BE96]" />
              <span>Continue to WhatsApp</span>
            </>
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6F7D70] pt-1">
        <span>Call dining &amp; reception desk:</span>
        <a
          href={HOTEL_CONFIG.contact.mobileHref}
          className="inline-flex items-center gap-1.5 min-h-[36px] text-[#202D29] hover:text-[#8C7046] font-medium tabular-nums"
        >
          <Phone className="w-3.5 h-3.5 text-[#A88A5C]" />
          <span>{HOTEL_CONFIG.contact.mobileDisplay}</span>
        </a>
        <a
          href={HOTEL_CONFIG.contact.landlineHref}
          className="inline-flex items-center gap-1.5 min-h-[36px] text-[#202D29] hover:text-[#8C7046] font-medium tabular-nums"
        >
          <Phone className="w-3.5 h-3.5 text-[#A88A5C]" />
          <span>{HOTEL_CONFIG.contact.landlineDisplay}</span>
        </a>
      </div>
    </form>
  );
}
