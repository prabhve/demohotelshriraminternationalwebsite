import { useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, MessageCircle, Phone } from 'lucide-react';
import { HOTEL_CONFIG } from '../../config/hotel';
import { BANQUET_EVENT_TYPES } from '../../data/hotelContent';
import { submitEnquiry } from '../../services/enquiryService';
import type { EnquiryApiResponse, EventEnquiryPayload } from '../../types/hotel';
import {
  buildEventWhatsAppMessage,
  buildWhatsAppUrl,
  isValidMobileNumber,
  isValidOptionalEmail,
  openWhatsAppHandoff,
} from '../../utils/whatsapp';
import { EnquiryConfirmationCard } from './EnquiryConfirmationCard';

export interface BanquetEnquiryFormProps {
  idPrefix?: string;
}

function getTodayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().split('T')[0];
}

export function BanquetEnquiryForm({
  idPrefix = 'banquet-enq',
}: BanquetEnquiryFormProps) {
  const today = getTodayIso();
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [eventType, setEventType] = useState(BANQUET_EVENT_TYPES[0]);
  const [eventDate, setEventDate] = useState(getTomorrowIso());
  const [expectedGuestCount, setExpectedGuestCount] = useState('');
  const [specialRequirements, setSpecialRequirements] = useState('');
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
    if (!eventType.trim()) errors.eventType = 'Select an event type.';
    if (!eventDate) errors.eventDate = 'Select your preferred event date.';
    if (!expectedGuestCount.trim()) {
      errors.expectedGuestCount = 'Enter your approximate expected guest count.';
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

    const payload: EventEnquiryPayload = {
      enquiryType: 'Banquet & Events',
      fullName: fullName.trim(),
      mobileNumber: mobileNumber.trim(),
      email: email.trim() || undefined,
      eventType,
      eventDate,
      expectedGuestCount: expectedGuestCount.trim(),
      specialRequirements: specialRequirements.trim() || undefined,
      website: honeypot || undefined,
    };

    const fingerprint = JSON.stringify(payload);
    if (completed && lastFingerprintRef.current === fingerprint) return;

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const apiResponse = await submitEnquiry(payload);
      const whatsappMessage = buildEventWhatsAppMessage(payload, apiResponse.reference);
      const whatsappUrl = buildWhatsAppUrl(whatsappMessage);
      lastFingerprintRef.current = fingerprint;
      setCompleted({ apiResponse, whatsappMessage, whatsappUrl });
      openWhatsAppHandoff(whatsappUrl);
    } catch (err) {
      const typedErr = err as Error & { fieldErrors?: Record<string, string> };
      if (typedErr.fieldErrors) setFieldErrors(typedErr.fieldErrors);
      setSubmitError(
        typedErr.message ||
          'Unable to submit your banquet enquiry right now. Please try again or call reception.'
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
            Guest Name <span className="text-[#8C7046]">*</span>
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

      <div className="grid grid-cols-1 min-[415px]:grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5">
        <div className="min-w-0 min-[415px]:col-span-2 sm:col-span-1">
          <label
            htmlFor={`${idPrefix}-type`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Event Type <span className="text-[#8C7046]">*</span>
          </label>
          <select
            id={`${idPrefix}-type`}
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              clearError('eventType');
            }}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
          >
            {BANQUET_EVENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-date`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Event Date <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            min={today}
            required
            value={eventDate}
            onChange={(e) => {
              setEventDate(e.target.value);
              clearError('eventDate');
            }}
            className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.eventDate && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.eventDate}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-guests`}
            className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
          >
            Expected Guest Count <span className="text-[#8C7046]">*</span>
          </label>
          <input
            id={`${idPrefix}-guests`}
            type="text"
            required
            placeholder="e.g. Approx. 80 guests"
            value={expectedGuestCount}
            onChange={(e) => {
              setExpectedGuestCount(e.target.value);
              clearError('expectedGuestCount');
            }}
            className="w-full min-w-0 h-11 px-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
          />
          {fieldErrors.expectedGuestCount && (
            <p className="mt-1.5 text-xs text-red-700" role="alert">
              {fieldErrors.expectedGuestCount}
            </p>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-requirements`}
          className="block text-xs font-medium text-[#242724] mb-1.5 sm:mb-2"
        >
          Special Requirements{' '}
          <span className="text-[#6F7D70] font-normal">(Optional)</span>
        </label>
        <textarea
          id={`${idPrefix}-requirements`}
          rows={3}
          placeholder="Stage arrangement, catering preferences, room requirements for visiting guests, or conference setup"
          value={specialRequirements}
          onChange={(e) => setSpecialRequirements(e.target.value)}
          className="w-full min-w-0 p-3.5 bg-[#FCFAF6] border border-[#202D29]/20 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none resize-y"
        />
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
          Submitting prepares a structured WhatsApp banquet enquiry for{' '}
          <span className="text-[#202D29] font-medium tabular-nums">
            {HOTEL_CONFIG.contact.mobileDisplay}
          </span>
          . Press Send inside WhatsApp to reach hotel management.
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
        <span>Direct banquet enquiries:</span>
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
