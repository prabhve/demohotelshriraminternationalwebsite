import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Calendar, Users, BedDouble, Briefcase } from 'lucide-react';
import type { StayPurpose } from '../../types/hotel';
import { Reveal } from '../ui/Reveal';
import { EditorialLine } from '../motion/EditorialLine';

function getTodayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

function getTomorrowIso(fromDate?: string): string {
  const base = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date();
  base.setDate(base.getDate() + 1);
  const offset = base.getTimezoneOffset() * 60000;
  return new Date(base.getTime() - offset).toISOString().split('T')[0];
}

export function QuickBookingBar() {
  const navigate = useNavigate();
  const today = getTodayIso();
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(getTomorrowIso(today));
  const [guests, setGuests] = useState('2');
  const [rooms, setRooms] = useState('1');
  const [stayPurpose, setStayPurpose] = useState<StayPurpose>('Individual Stay');
  const [error, setError] = useState('');

  const handleCheckInChange = (val: string) => {
    setCheckIn(val);
    setError('');
    if (checkOut && val && checkOut <= val) {
      setCheckOut(getTomorrowIso(val));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setError('Please select a check-out date after check-in.');
      return;
    }

    const params = new URLSearchParams({
      type: 'room',
      checkIn,
      checkOut,
      adults: guests,
      rooms,
      purpose: stayPurpose,
    });

    navigate(`/contact?${params.toString()}#enquiry-desk`);
  };

  return (
    <section
      aria-label="Room availability enquiry"
      className="bg-[#F2EEE5] border-y border-[#202D29]/12"
    >
      <div className="sri-container py-7 sm:py-9 md:py-10">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-5">
            <div>
              <p className="font-accent italic text-base sm:text-lg text-[#8C7046]">
                Direct Reception Enquiry
              </p>
              <h2 className="font-display sri-section-title text-[#202D29] mt-0.5">
                Plan Your Stay at Auri More
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#525852] max-w-md leading-relaxed">
              Share your preferred dates below to prepare a formatted WhatsApp
              enquiry directly for our reception desk.
            </p>
          </div>
          <EditorialLine tone="dark" className="mb-5 sm:mb-6" />
        </Reveal>

        <Reveal delay={0.07}>
          <form
            onSubmit={handleSubmit}
            className="bg-[#FCFAF6] border border-[#202D29]/12 p-4 sm:p-5 lg:p-6 shadow-[0_8px_24px_rgba(32,45,41,0.04)]"
            noValidate
          >
            <div className="grid grid-cols-1 min-[415px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-12 gap-3.5 sm:gap-4 items-end">
              {/* Check-in */}
              <div className="min-w-0 lg:col-span-2">
                <label
                  htmlFor="quick-checkin"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#525852] mb-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
                  <span>Check-in</span>
                </label>
                <input
                  id="quick-checkin"
                  type="date"
                  min={today}
                  value={checkIn}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                  required
                  className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/18 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
                />
              </div>

              {/* Check-out */}
              <div className="min-w-0 lg:col-span-2">
                <label
                  htmlFor="quick-checkout"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#525852] mb-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
                  <span>Check-out</span>
                </label>
                <input
                  id="quick-checkout"
                  type="date"
                  min={getTomorrowIso(checkIn)}
                  value={checkOut}
                  onChange={(e) => {
                    setCheckOut(e.target.value);
                    setError('');
                  }}
                  required
                  className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/18 text-base sm:text-sm text-[#242724] tabular-nums focus:border-[#A88A5C] focus:outline-none"
                />
              </div>

              {/* Guests */}
              <div className="min-w-0 lg:col-span-2">
                <label
                  htmlFor="quick-guests"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#525852] mb-1.5"
                >
                  <Users className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
                  <span>Guests</span>
                </label>
                <select
                  id="quick-guests"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/18 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
                    <option key={num} value={num}>
                      {num} {num === 1 ? 'Adult' : 'Adults'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Number of rooms */}
              <div className="min-w-0 lg:col-span-2">
                <label
                  htmlFor="quick-rooms"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#525852] mb-1.5"
                >
                  <BedDouble className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
                  <span>Rooms</span>
                </label>
                <select
                  id="quick-rooms"
                  value={rooms}
                  onChange={(e) => setRooms(e.target.value)}
                  className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/18 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
                    <option key={num} value={num}>
                      {num} {num === 1 ? 'Room' : 'Rooms'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Stay purpose */}
              <div className="min-w-0 min-[415px]:col-span-2 md:col-span-1 lg:col-span-2">
                <label
                  htmlFor="quick-purpose"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#525852] mb-1.5"
                >
                  <Briefcase className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
                  <span>Stay Purpose</span>
                </label>
                <select
                  id="quick-purpose"
                  value={stayPurpose}
                  onChange={(e) => setStayPurpose(e.target.value as StayPurpose)}
                  className="w-full min-w-0 h-11 px-3 bg-[#FCFAF6] border border-[#202D29]/18 text-base sm:text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
                >
                  <option value="Individual Stay">Individual Stay</option>
                  <option value="Business / Corporate Visit">Business / Corporate Visit</option>
                  <option value="Family Stay">Family Stay</option>
                  <option value="Group Stay">Group / Event Enquiry</option>
                </select>
              </div>

              {/* Submit */}
              <div className="min-w-0 min-[415px]:col-span-2 md:col-span-1 lg:col-span-2">
                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full h-11 px-4 bg-[#202D29] text-[#FCFAF6] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2F413B] transition-colors cursor-pointer whitespace-nowrap group"
                >
                  <span>Check Availability</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5 shrink-0" />
                </motion.button>
              </div>
            </div>

            {error && (
              <p className="mt-3 text-xs text-red-700" role="alert">
                {error}
              </p>
            )}
          </form>
        </Reveal>
      </div>
    </section>
  );
}
