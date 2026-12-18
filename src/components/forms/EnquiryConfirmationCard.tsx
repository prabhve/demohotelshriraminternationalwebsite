import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { confirmWhatsappHandoffStart } from '../../services/enquiryService';
import { trackMonitoringEvent } from '../../services/monitoringService';
import type { EnquiryApiResponse } from '../../types/hotel';

interface EnquiryConfirmationCardProps {
  apiResponse: EnquiryApiResponse;
  whatsappMessage: string;
  whatsappUrl: string;
  initialWhatsappOpened?: boolean;
  onReset: () => void;
}

export function EnquiryConfirmationCard({
  apiResponse,
  whatsappMessage,
  whatsappUrl,
  initialWhatsappOpened = true,
  onReset,
}: EnquiryConfirmationCardProps) {
  const { hotelConfig } = useSiteContent();
  const [copied, setCopied] = useState(false);
  const [waClicked, setWaClicked] = useState(initialWhatsappOpened);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleWhatsAppClick = () => {
    setWaClicked(true);
    void confirmWhatsappHandoffStart(apiResponse.reference, apiResponse.handoffNonce);
    void trackMonitoringEvent('whatsapp_click', '/enquiry-confirmation', apiResponse.reference);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="bg-[#FCFAF6] border border-[#202D29]/15 p-4 min-[360px]:p-5 sm:p-8 space-y-5 sm:space-y-6 shadow-[0_8px_24px_rgba(32,45,41,0.05)]"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <motion.div
          initial={{ scale: 0.75, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 24, delay: 0.08 }}
          className="shrink-0 mt-0.5"
        >
          <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-700" />
        </motion.div>
        <div className="min-w-0">
          <p className="font-accent italic text-base sm:text-lg text-[#8C7046]">
            Enquiry Saved to Hotel Reception Database
          </p>
          <h3 className="font-display text-xl sm:text-2xl text-[#202D29] mt-0.5">
            Ready to Send on WhatsApp
          </h3>
          <p className="text-sm text-[#525852] mt-2 leading-relaxed">
            Your enquiry reference is{' '}
            <strong className="text-[#202D29] tabular-nums break-all">
              {apiResponse.reference}
            </strong>
            . Reception can already see your full details in our system. Tap{' '}
            <strong>Open WhatsApp</strong> below with your details pre-filled, then press{' '}
            <strong>Send</strong> inside WhatsApp.
          </p>
        </div>
      </div>

      {/* Two-step status tracker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-950">
          <p className="font-semibold">1. Saved to Reception Desk</p>
          <p className="mt-0.5 text-emerald-800 tabular-nums">
            Confirmed · Ref {apiResponse.reference}
          </p>
        </div>
        <div className="p-3 bg-[#F2EEE5] border border-[#202D29]/15 text-[#202D29]">
          <p className="font-semibold">2. WhatsApp Handoff Status</p>
          <p className="mt-0.5 text-[#525852]">
            {waClicked
              ? 'WhatsApp window opened — press Send in chat.'
              : 'Ready to launch — click Open WhatsApp below.'}
          </p>
        </div>
      </div>

      <div className="bg-[#F2EEE5] border border-[#202D29]/10 p-3.5 sm:p-4 text-xs sm:text-sm text-[#242724] space-y-1.5">
        <p className="font-medium text-[#202D29]">Important Notice</p>
        <p className="text-[#525852] leading-relaxed">
          Your enquiry has been logged for reception follow-up even if you do not finish
          sending on WhatsApp. Submitting an enquiry does not automatically confirm a
          room reservation. Our desk will confirm tariffs and availability directly.
        </p>
        {apiResponse.emailAcknowledgement.requested && (
          <p className="pt-1.5 text-[#202D29] font-medium">
            Email receipt status: {apiResponse.emailAcknowledgement.message}
          </p>
        )}
      </div>

      <div className="flex flex-col min-[480px]:flex-row min-[480px]:flex-wrap gap-2.5 sm:gap-3">
        <a
          href={whatsappUrl}
          onClick={handleWhatsAppClick}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-[480px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors"
        >
          <MessageCircle className="w-4 h-4 text-[#D6BE96] shrink-0" />
          <span className="truncate">Open WhatsApp ({hotelConfig.contact.mobileDisplay})</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>

        <button
          type="button"
          onClick={handleCopyMessage}
          className="w-full min-[480px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 border border-[#202D29]/20 text-[#202D29] text-sm font-medium hover:bg-[#F2EEE5] transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-[#202D29]" />
              <span>Message Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-[#A88A5C]" />
              <span>Copy Message</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onReset}
          className="w-full min-[480px]:w-auto min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 text-sm text-[#525852] hover:text-[#202D29] underline underline-offset-4 cursor-pointer"
        >
          Submit Another Enquiry
        </button>
      </div>

      <details className="border-t border-[#202D29]/10 pt-4">
        <summary className="text-xs font-medium text-[#525852] cursor-pointer hover:text-[#202D29] py-1">
          Preview formatted WhatsApp message
        </summary>
        <pre className="mt-3 p-3.5 sm:p-4 bg-[#F2EEE5] text-xs text-[#242724] whitespace-pre-wrap break-words overflow-x-auto font-sans leading-relaxed border border-[#202D29]/10">
          {whatsappMessage}
        </pre>
      </details>
    </motion.div>
  );
}
