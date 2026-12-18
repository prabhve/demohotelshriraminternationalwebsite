import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarCheck, ConciergeBell, MessageCircle, Phone, X } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { trackMonitoringEvent } from '../../services/monitoringService';

export function FloatingConcierge() {
  const { pathname } = useLocation();
  const { hotelConfig, buildQuickWhatsAppUrl } = useSiteContent();
  const [expanded, setExpanded] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);

  const whatsappHref = buildQuickWhatsAppUrl(
    `Hello, I would like assistance with a stay, dining, or banquet enquiry at ${hotelConfig.name}, ${hotelConfig.address.locality}.`
  );

  // Close desktop speed-dial on route change
  useEffect(() => {
    setExpanded(false);
  }, [pathname]);

  // Hide mobile sticky bar while typing in forms so it never blocks form controls
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        setIsInputFocused(true);
      }
    };
    const onFocusOut = () => setIsInputFocused(false);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const speedDialItems = [
    {
      id: 'whatsapp',
      label: 'WhatsApp Enquiry',
      sublabel: hotelConfig.contact.mobileDisplay,
      icon: MessageCircle,
      href: whatsappHref,
      external: true,
      orbClass:
        'bg-[#202D29] text-[#D6BE96] border-[#A88A5C]/65 hover:bg-[#2A3B36] hover:border-[#D6BE96]',
    },
    {
      id: 'call',
      label: 'Call Reception',
      sublabel: hotelConfig.contact.landlineDisplay,
      icon: Phone,
      href: hotelConfig.contact.mobileHref,
      external: false,
      orbClass:
        'bg-[#FCFAF6] text-[#202D29] border-[#202D29]/22 hover:border-[#A88A5C] hover:text-[#8C7046]',
    },
    {
      id: 'book',
      label: 'Book Your Stay',
      sublabel: 'Direct Room Enquiry',
      icon: CalendarCheck,
      to: '/contact?type=room#enquiry-desk',
      orbClass:
        'bg-[#A88A5C] text-[#FCFAF6] border-[#D6BE96]/70 hover:bg-[#94774A]',
    },
  ] as const;

  return (
    <>
      {/* Desktop Floating Icon Speed-Dial (md and above) */}
      <div className="hidden md:flex fixed bottom-6 right-6 z-30 flex-col items-center gap-3">
        <AnimatePresence>
          {expanded && (
            <motion.div
              role="menu"
              aria-label="Quick hotel reception actions"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col items-center gap-2.5"
            >
              {speedDialItems.map((item, idx) => {
                const Icon = item.icon;
                const reverseOrder = speedDialItems.length - 1 - idx;

                const tooltip = (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute right-full mr-3 px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] border border-[#A88A5C]/45 shadow-lg text-right whitespace-nowrap opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-200 ease-out"
                  >
                    <span className="block text-xs font-medium tracking-wide leading-tight">
                      {item.label}
                    </span>
                    <span className="block text-[10.5px] text-[#D6BE96] tabular-nums mt-0.5">
                      {item.sublabel}
                    </span>
                  </span>
                );

                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 16, scale: 0.72 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.75 }}
                    transition={{
                      type: 'spring',
                      stiffness: 380,
                      damping: 26,
                      delay: reverseOrder * 0.045,
                    }}
                    className="relative group flex items-center"
                  >
                    {tooltip}

                    {'to' in item ? (
                      <Link
                        to={item.to}
                        role="menuitem"
                        aria-label={item.label}
                        onClick={() => setExpanded(false)}
                        className={`w-11 h-11 rounded-full inline-flex items-center justify-center border shadow-[0_8px_22px_rgba(22,32,29,0.28)] hover:scale-108 active:scale-95 transition-all duration-200 ${item.orbClass}`}
                      >
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                      </Link>
                    ) : (
                      <a
                        href={item.href}
                        role="menuitem"
                        aria-label={`${item.label} (${item.sublabel})`}
                        target={item.external ? '_blank' : undefined}
                        rel={item.external ? 'noopener noreferrer' : undefined}
                        onClick={() =>
                          void trackMonitoringEvent(
                            item.id === 'whatsapp' ? 'whatsapp_click' : 'call_click',
                            pathname,
                            `concierge-${item.id}`
                          )
                        }
                        className={`w-11 h-11 rounded-full inline-flex items-center justify-center border shadow-[0_8px_22px_rgba(22,32,29,0.28)] hover:scale-108 active:scale-95 transition-all duration-200 ${item.orbClass}`}
                      >
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                      </a>
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Floating Icon Trigger */}
        <div className="relative group flex items-center justify-center">
          <span
            role="tooltip"
            className="pointer-events-none absolute right-full mr-3 px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] border border-[#A88A5C]/45 shadow-lg text-xs font-medium tracking-wide whitespace-nowrap opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-200 ease-out"
          >
            {expanded ? 'Close Reception' : 'Reception Desk'}
          </span>

          {!expanded && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full border border-[#A88A5C]/50 sri-ambient-ring"
            />
          )}

          <motion.button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Close reception quick actions' : 'Reception Desk'}
            whileTap={{ scale: 0.92 }}
            className="relative w-13 h-13 rounded-full inline-flex items-center justify-center bg-[#202D29] text-[#D6BE96] border border-[#A88A5C]/65 shadow-[0_10px_28px_rgba(22,32,29,0.38)] hover:bg-[#2A3B36] hover:border-[#D6BE96] hover:scale-105 transition-all duration-200 cursor-pointer"
          >
            <motion.span
              animate={{ rotate: expanded ? 90 : 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center justify-center"
            >
              {expanded ? (
                <X className="w-5 h-5 text-[#FCFAF6]" strokeWidth={1.8} />
              ) : (
                <ConciergeBell
                  className="w-5 h-5 text-[#D6BE96] transition-transform duration-200 group-hover:-translate-y-0.5"
                  strokeWidth={1.75}
                />
              )}
            </motion.span>
          </motion.button>
        </div>
      </div>

      {/* Mobile Compact Safe-Area Action Bar (auto-hidden when typing or in short landscape mode) */}
      <AnimatePresence>
        {!isInputFocused && (
          <motion.nav
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Quick contact actions"
            className="md:hidden [@media(max-height:480px)]:hidden fixed bottom-0 inset-x-0 z-30 bg-[#202D29]/96 backdrop-blur-md border-t border-[#FCFAF6]/15 text-[#FCFAF6] pb-[env(safe-area-inset-bottom)]"
          >
            <div className="grid grid-cols-3 divide-x divide-[#FCFAF6]/12 h-12">
              <a
                href={whatsappHref}
                onClick={() => void trackMonitoringEvent('whatsapp_click', pathname, 'mobile-bar-whatsapp')}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 text-[11.5px] min-[360px]:text-xs font-medium text-[#FCFAF6] hover:bg-[#2F413B] active:bg-[#2F413B] transition-colors whitespace-nowrap px-1"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#D6BE96] shrink-0" />
                <span>WhatsApp</span>
              </a>

              <a
                href={hotelConfig.contact.mobileHref}
                onClick={() => void trackMonitoringEvent('call_click', pathname, 'mobile-bar-call')}
                className="flex items-center justify-center gap-1.5 text-[11.5px] min-[360px]:text-xs font-medium text-[#FCFAF6] hover:bg-[#2F413B] active:bg-[#2F413B] transition-colors whitespace-nowrap px-1"
              >
                <Phone className="w-3.5 h-3.5 text-[#D6BE96] shrink-0" />
                <span>Call</span>
              </a>

              <Link
                to="/contact?type=room#enquiry-desk"
                className="flex items-center justify-center gap-1.5 text-[11.5px] min-[360px]:text-xs font-medium bg-[#A88A5C] text-[#FCFAF6] hover:bg-[#94774A] active:bg-[#94774A] transition-colors whitespace-nowrap px-1"
              >
                <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Book Stay</span>
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  );
}
