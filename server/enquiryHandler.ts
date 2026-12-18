import crypto from 'node:crypto';
import { sendOptionalEnquiryReceipt, type EmailSendResult } from './emailService.js';

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX_REQUESTS = 15;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const recentSubmissions = new Map<
  string,
  { reference: string; receivedAt: string; emailAcknowledgement: EmailSendResult; expiresAt: number }
>();

const VALID_ENQUIRY_TYPES = new Set([
  'Room Reservation',
  'Business / Corporate Stay',
  'Family Stay',
  'Group Stay',
  'Dining Enquiry',
  'Banquet & Events',
  'General Contact',
]);

const VALID_STAY_PURPOSES = new Set([
  'Individual Stay',
  'Business / Corporate Visit',
  'Family Stay',
  'Group Stay',
]);

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(clientKey);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function generateEnquiryReference(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const token = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SRI-${y}${m}${d}-${token}`;
}

function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function getYesterdayUtcIso(): string {
  const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export interface ProcessEnquiryResult {
  statusCode: number;
  body: {
    ok: boolean;
    reference?: string;
    receivedAt?: string;
    deduplicated?: boolean;
    emailAcknowledgement?: EmailSendResult;
    error?: string;
    fieldErrors?: Record<string, string>;
  };
}

export async function processEnquiryRequest(
  rawBody: unknown,
  clientIp: string
): Promise<ProcessEnquiryResult> {
  if (!checkRateLimit(clientIp || 'unknown')) {
    return {
      statusCode: 429,
      body: {
        ok: false,
        error:
          'Too many enquiry requests from this connection. Please wait a few minutes or call reception directly.',
      },
    };
  }

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return {
      statusCode: 400,
      body: { ok: false, error: 'Invalid request payload.' },
    };
  }

  const input = rawBody as Record<string, unknown>;

  // Honeypot spam protection
  if (typeof input.website === 'string' && input.website.trim().length > 0) {
    return {
      statusCode: 400,
      body: { ok: false, error: 'Unable to process this submission.' },
    };
  }

  const clientSubmissionId = cleanString(input.clientSubmissionId, 64);
  if (clientSubmissionId) {
    const now = Date.now();
    for (const [k, v] of recentSubmissions.entries()) {
      if (now > v.expiresAt) recentSubmissions.delete(k);
    }
    const existing = recentSubmissions.get(clientSubmissionId);
    if (existing && now <= existing.expiresAt) {
      return {
        statusCode: 200,
        body: {
          ok: true,
          reference: existing.reference,
          receivedAt: existing.receivedAt,
          deduplicated: true,
          emailAcknowledgement: existing.emailAcknowledgement,
        },
      };
    }
  }

  const enquiryType = cleanString(input.enquiryType, 60);
  const fullName = cleanString(input.fullName, 120);
  const mobileNumber = cleanString(input.mobileNumber, 30);
  const email = cleanString(input.email, 254);

  const fieldErrors: Record<string, string> = {};

  if (!VALID_ENQUIRY_TYPES.has(enquiryType)) {
    return {
      statusCode: 400,
      body: { ok: false, error: 'Unsupported enquiry type.' },
    };
  }

  if (fullName.length < 2) {
    fieldErrors.fullName = 'Please enter your full name.';
  }

  const mobileDigits = mobileNumber.replace(/[^\d]/g, '');
  if (mobileDigits.length < 10 || mobileDigits.length > 15) {
    fieldErrors.mobileNumber = 'Enter a valid 10 to 15 digit mobile number.';
  }

  if (email && !isValidEmail(email)) {
    fieldErrors.email = 'Please provide a valid email address or leave blank.';
  }

  const earliestAllowedDate = getYesterdayUtcIso();
  const summaryRows: Array<{ label: string; value: string }> = [
    { label: 'Enquiry Type', value: enquiryType },
  ];

  if (
    enquiryType === 'Room Reservation' ||
    enquiryType === 'Business / Corporate Stay' ||
    enquiryType === 'Family Stay' ||
    enquiryType === 'Group Stay'
  ) {
    const checkInDate = cleanString(input.checkInDate, 20);
    const checkOutDate = cleanString(input.checkOutDate, 20);
    const adults = Number(input.adults);
    const children = Number(input.children ?? 0);
    const numberOfRooms = Number(input.numberOfRooms);
    const stayPurpose = cleanString(input.stayPurpose, 60);
    const specialRequests = cleanString(input.specialRequests, 1000);
    const accessibilityRequirements = cleanString(input.accessibilityRequirements, 400);
    const additionalNotes = cleanString(input.additionalNotes, 600);
    const earlyCheckIn = input.earlyCheckIn === true;
    const lateCheckOut = input.lateCheckOut === true;
    const extraBed = input.extraBed === true;

    if (!isValidDateString(checkInDate)) {
      fieldErrors.checkInDate = 'Select a valid check-in date.';
    } else if (checkInDate < earliestAllowedDate) {
      fieldErrors.checkInDate = 'Check-in date cannot be in the past.';
    }
    if (!isValidDateString(checkOutDate)) {
      fieldErrors.checkOutDate = 'Select a valid check-out date.';
    }
    if (
      isValidDateString(checkInDate) &&
      isValidDateString(checkOutDate) &&
      checkOutDate <= checkInDate
    ) {
      fieldErrors.checkOutDate = 'Check-out date must be after check-in date.';
    }
    if (!Number.isInteger(adults) || adults < 1 || adults > 80) {
      fieldErrors.adults = 'Enter a valid number of adults (1–80).';
    }
    if (!Number.isInteger(children) || children < 0 || children > 40) {
      fieldErrors.children = 'Enter a valid number of children (0–40).';
    }
    if (!Number.isInteger(numberOfRooms) || numberOfRooms < 1 || numberOfRooms > 40) {
      fieldErrors.numberOfRooms = 'Enter a valid room count (1–40).';
    }
    if (!VALID_STAY_PURPOSES.has(stayPurpose)) {
      fieldErrors.stayPurpose = 'Select a valid stay purpose.';
    }

    summaryRows.push(
      { label: 'Room Preference', value: 'Furnished AC Double Room' },
      { label: 'Check-in Date', value: checkInDate },
      { label: 'Check-out Date', value: checkOutDate },
      { label: 'Adults / Children', value: `${adults} Adults, ${children} Children` },
      { label: 'Number of Rooms', value: String(numberOfRooms) },
      { label: 'Stay Purpose', value: stayPurpose }
    );
    const extras = [
      earlyCheckIn ? 'Early check-in request' : '',
      lateCheckOut ? 'Late check-out request' : '',
      extraBed ? 'Extra bed request' : '',
    ].filter(Boolean);
    if (extras.length > 0) {
      summaryRows.push({ label: 'Requested Add-ons', value: extras.join(', ') });
    }
    if (accessibilityRequirements) {
      summaryRows.push({ label: 'Accessibility Requirements', value: accessibilityRequirements });
    }
    if (specialRequests) {
      summaryRows.push({ label: 'Special Requests', value: specialRequests });
    }
    if (additionalNotes) {
      summaryRows.push({ label: 'Additional Notes', value: additionalNotes });
    }
  } else if (enquiryType === 'Banquet & Events') {
    const eventType = cleanString(input.eventType, 100);
    const eventDate = cleanString(input.eventDate, 20);
    const expectedGuestCount = cleanString(input.expectedGuestCount, 80);
    const specialRequirements = cleanString(input.specialRequirements, 1000);

    if (eventType.length < 2) {
      fieldErrors.eventType = 'Select an event type.';
    }
    if (!isValidDateString(eventDate)) {
      fieldErrors.eventDate = 'Select a valid preferred event date.';
    } else if (eventDate < earliestAllowedDate) {
      fieldErrors.eventDate = 'Event date cannot be in the past.';
    }
    if (expectedGuestCount.length < 1) {
      fieldErrors.expectedGuestCount = 'Enter your expected guest count.';
    }

    summaryRows.push(
      { label: 'Event Type', value: eventType },
      { label: 'Preferred Event Date', value: eventDate },
      { label: 'Expected Guest Count', value: expectedGuestCount }
    );
    if (specialRequirements) {
      summaryRows.push({ label: 'Special Requirements', value: specialRequirements });
    }
  } else if (enquiryType === 'Dining Enquiry') {
    const diningVenue = cleanString(input.diningVenue, 100) || 'In-House Multicuisine Restaurant';
    const preferredDate = cleanString(input.preferredDate, 20);
    const guestCount = cleanString(input.guestCount, 60);
    const cuisinePreference = cleanString(input.cuisinePreference, 80);
    const message = cleanString(input.message, 1500);

    if (message.length < 6) {
      fieldErrors.message = 'Please share a brief note about your dining enquiry.';
    }
    if (preferredDate) {
      if (!isValidDateString(preferredDate)) {
        fieldErrors.preferredDate = 'Select a valid preferred date.';
      } else if (preferredDate < earliestAllowedDate) {
        fieldErrors.preferredDate = 'Preferred date cannot be in the past.';
      }
    }

    summaryRows.push({ label: 'Dining Space', value: diningVenue });
    if (preferredDate) summaryRows.push({ label: 'Preferred Date', value: preferredDate });
    if (guestCount) summaryRows.push({ label: 'Expected Guests', value: guestCount });
    if (cuisinePreference) {
      summaryRows.push({ label: 'Cuisine Preference', value: cuisinePreference });
    }
    summaryRows.push({ label: 'Dining Details', value: message });
  } else {
    const subject = cleanString(input.subject, 160);
    const preferredDate = cleanString(input.preferredDate, 20);
    const message = cleanString(input.message, 1500);

    if (message.length < 6) {
      fieldErrors.message = 'Please include your enquiry details.';
    }
    if (preferredDate) {
      if (!isValidDateString(preferredDate)) {
        fieldErrors.preferredDate = 'Select a valid preferred date.';
      } else if (preferredDate < earliestAllowedDate) {
        fieldErrors.preferredDate = 'Preferred date cannot be in the past.';
      }
    }

    if (subject) summaryRows.push({ label: 'Subject', value: subject });
    if (preferredDate) summaryRows.push({ label: 'Preferred Date', value: preferredDate });
    summaryRows.push({ label: 'Message', value: message });
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      statusCode: 400,
      body: {
        ok: false,
        error: 'Please review the highlighted fields and try again.',
        fieldErrors,
      },
    };
  }

  const reference = generateEnquiryReference();
  const receivedAt = new Date().toISOString();

  let emailAcknowledgement: EmailSendResult = {
    requested: false,
    sent: false,
    status: 'not_requested',
    message: 'No email address provided.',
  };

  if (email) {
    emailAcknowledgement = await sendOptionalEnquiryReceipt({
      reference,
      enquiryType,
      guestName: fullName,
      guestEmail: email,
      mobileNumber,
      summaryRows,
    });
  }

  if (clientSubmissionId) {
    recentSubmissions.set(clientSubmissionId, {
      reference,
      receivedAt,
      emailAcknowledgement,
      expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
    });
  }

  // Structured non-PII server log
  console.info(
    JSON.stringify({
      event: 'hotel_enquiry_recorded',
      reference,
      enquiryType,
      emailStatus: emailAcknowledgement.status,
      timestamp: receivedAt,
    })
  );

  return {
    statusCode: 200,
    body: {
      ok: true,
      reference,
      receivedAt,
      deduplicated: false,
      emailAcknowledgement,
    },
  };
}
