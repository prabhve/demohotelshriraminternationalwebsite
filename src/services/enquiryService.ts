import type { AnyEnquiryPayload, EnquiryApiResponse } from '../types/hotel';
import {
  recordPublicEnquiryToCloud,
  trackMonitoringEvent,
} from './monitoringService';

export async function submitEnquiry(
  payload: AnyEnquiryPayload
): Promise<EnquiryApiResponse> {
  const endpoint =
    payload.enquiryType === 'General Contact' ||
    payload.enquiryType === 'Dining Enquiry'
      ? '/api/contact'
      : '/api/enquiries';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(payload),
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

  void recordPublicEnquiryToCloud({
    reference: data.reference,
    payload,
    sourcePage: currentPath,
  });
  void trackMonitoringEvent('enquiry_submit', currentPath, payload.enquiryType);

  return data;
}
