import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { StayPurpose } from '../../types/hotel';
import { BanquetEnquiryForm } from './BanquetEnquiryForm';
import { DiningEnquiryForm } from './DiningEnquiryForm';
import { GeneralContactForm } from './GeneralContactForm';
import { RoomEnquiryForm } from './RoomEnquiryForm';

interface UnifiedEnquiryFormProps {
  defaultMode?: 'room' | 'banquet' | 'dining' | 'general';
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialAdults?: number;
  initialRooms?: number;
  initialPurpose?: StayPurpose;
  lockToBanquet?: boolean;
}

type FormTab = 'room' | 'banquet' | 'dining' | 'general';

export function UnifiedEnquiryForm({
  defaultMode = 'room',
  initialCheckIn,
  initialCheckOut,
  initialAdults = 2,
  initialRooms = 1,
  initialPurpose = 'Individual Stay',
  lockToBanquet = false,
}: UnifiedEnquiryFormProps) {
  const [activeTab, setActiveTab] = useState<FormTab>(
    lockToBanquet ? 'banquet' : defaultMode
  );

  useEffect(() => {
    if (!lockToBanquet && defaultMode) {
      setActiveTab(defaultMode);
    }
  }, [defaultMode, lockToBanquet]);

  return (
    <div className="bg-[#FCFAF6] border border-[#202D29]/14 p-4 min-[360px]:p-5 sm:p-8 lg:p-10 shadow-[0_8px_24px_rgba(32,45,41,0.04)]">
      {!lockToBanquet && (
        <div
          role="tablist"
          aria-label="Enquiry type"
          className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 p-1 bg-[#F2EEE5] border border-[#202D29]/10 mb-6 sm:mb-8"
        >
          {(
            [
              { id: 'room', label: 'Room & Stay Enquiry' },
              { id: 'banquet', label: 'Banquet & Events' },
              { id: 'dining', label: 'Dining Enquiry' },
              { id: 'general', label: 'General Contact' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[44px] inline-flex items-center justify-center px-2.5 min-[360px]:px-3.5 sm:px-4 py-2 text-[12px] min-[360px]:text-xs sm:text-sm font-medium text-center transition-colors cursor-pointer sm:whitespace-nowrap leading-snug ${
                  isActive
                    ? 'text-[#FCFAF6]'
                    : 'text-[#242724]/80 hover:text-[#202D29] hover:bg-[#FCFAF6]/70'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="enquiry-mode-tab"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 bg-[#202D29]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          {activeTab === 'room' && (
            <RoomEnquiryForm
              initialCheckIn={initialCheckIn}
              initialCheckOut={initialCheckOut}
              initialAdults={initialAdults}
              initialRooms={initialRooms}
              initialPurpose={initialPurpose}
            />
          )}
          {activeTab === 'banquet' && <BanquetEnquiryForm />}
          {activeTab === 'dining' && <DiningEnquiryForm />}
          {activeTab === 'general' && <GeneralContactForm />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
