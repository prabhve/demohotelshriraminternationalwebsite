import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { StayPurpose } from '../../types/hotel';
import { RoomEnquiryForm } from '../forms/RoomEnquiryForm';

interface RoomEnquiryModalProps {
  open: boolean;
  onClose: () => void;
  initialPurpose?: StayPurpose;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialAdults?: number;
  initialRooms?: number;
}

export function RoomEnquiryModal({
  open,
  onClose,
  initialPurpose = 'Individual Stay',
  initialCheckIn,
  initialCheckOut,
  initialAdults = 2,
  initialRooms = 1,
}: RoomEnquiryModalProps) {
  const { hotelConfig } = useSiteContent();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-enquiry-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#16201D]/78 backdrop-blur-sm"
          />

          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.985 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-2xl max-h-[94dvh] sm:max-h-[90dvh] flex flex-col bg-[#FCFAF6] border border-[#202D29]/15 shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 bg-[#202D29] text-[#FCFAF6] px-4 min-[360px]:px-5 sm:px-8 py-4 sm:py-5 flex items-start justify-between gap-3 border-b border-[#A88A5C]/30">
              <div className="min-w-0">
                <p className="font-accent italic text-sm sm:text-base text-[#D6BE96]">
                  Direct Reception Enquiry
                </p>
                <h2
                  id="room-enquiry-modal-title"
                  className="font-display text-xl sm:text-2xl text-[#FCFAF6] mt-0.5 leading-snug"
                >
                  {hotelConfig.property.roomCategory}
                </h2>
                <p className="text-[11.5px] sm:text-xs text-[#FCFAF6]/75 mt-1">
                  Enquire for Current Tariff · Check-in {hotelConfig.property.checkInTime} / Check-out{' '}
                  {hotelConfig.property.checkOutTime}
                </p>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close room enquiry form"
                className="w-11 h-11 inline-flex items-center justify-center rounded-full border border-[#FCFAF6]/18 text-[#FCFAF6]/90 hover:text-[#FCFAF6] hover:bg-[#A88A5C] hover:border-[#A88A5C] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 min-[360px]:p-5 sm:p-8 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              <RoomEnquiryForm
                idPrefix="modal-room"
                initialPurpose={initialPurpose}
                initialCheckIn={initialCheckIn}
                initialCheckOut={initialCheckOut}
                initialAdults={initialAdults}
                initialRooms={initialRooms}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
