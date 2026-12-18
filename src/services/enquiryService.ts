import type { AnyEnquiryPayload, EnquiryApiResponse } from '../types/hotel';
import {
  generateRandomToken,
  markWhatsappHandoffInitiated,
  recordPublicEnquiryToCloud,
  trackMonitoringEvent,
} from './monitoringService';

export async function submitEnquiry(
  payload: AnyEnquiryPayload
): Promise<EnquiryApiResponse> {
  const submissionId =
    payload.clientSubmissionId || `sub-${Date.now()}-${generateRandomToken(8)}`;
  const handoffNonce = generateRandomToken(20);

  const enrichedPayload: AnyEnquiryPayload = {
    ...payload,
    clientSubmissionId: submissionId,
  };

  const endpoint =
    enrichedPayload.enquiryType === 'General Contact' ||
    enrichedPayload.enquiryType === 'Dining Enquiry'
      ? '/api/contact'
      : '/api/enquiries';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(enrichedPayload),
  });

  const data = (await response.json().catch(() => null)) as EnquiryApiResponse | null;

  if (!response.ok || !data?.ok) {
    const err = new Error(
      data?.error || 'Unable to process your enquiry right now. Please try again or call reception.'
    ) as Error & { fieldErrors?: Record<string, string> };
    if (data?.fieldErrors) {
      err.fieldErrors = data.fieldErrors;
    }
    throw err;
  }

  const currentPath =
    typeof window !== 'undefined' ? window.location.pathname : '/';

  // IMPORTANT: Await durable Firestore persistence BEFORE returning to allow WhatsApp handoff
  const cloudPersisted = await recordPublicEnquiryToCloud({
    reference: data.reference,
    handoffNonce,
    payload: enrichedPayload,
    sourcePage: currentPath,
  });

  if (!cloudPersisted) {
    throw new Error(
      'Unable to confirm database persistence for your enquiry. Please try again or call reception.'
    );
  }

  void trackMonitoringEvent('enquiry_submit', currentPath, enrichedPayload.enquiryType);

  return {
    ...data,
    cloudPersisted: true,
    handoffNonce,
  };
}

export async function confirmWhatsappHandoffStart(
  reference: string,
  handoffNonce?: string
): Promise<void> {
  await markWhatsappHandoffInitiated(reference, handoffNonce);
  const currentPath =
    typeof window !== 'undefined' ? window.location.pathname : '/';
  void trackMonitoringEvent('whatsapp_click', currentPath, reference);
}
