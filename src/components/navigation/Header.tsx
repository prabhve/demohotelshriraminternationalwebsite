import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BedDouble,
  Building2,
  Camera,
  ChevronDown,
  HelpCircle,
  Home,
  Info,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { PRIMARY_NAVIGATION } from '../../data/navigation';
import { useSiteContent } from '../../context/SiteContentContext';
import { trackMonitoringEvent } from '../../services/monitoringService';

const MOBILE_NAV_LINKS = [
  { label: 'Home', subtitle: 'Property Overview', path: '/', icon: Home },
  { label: 'About', subtitle: 'Heritage & Hospitality', path: '/about', icon: Info },
  { label: 'Accommodation', subtitle: 'Air-Conditioned Rooms', path: '/accommodation', icon: BedDouble },
  { label: 'Dining & Lounge', subtitle: 'Restaurant, Cafe & Hills Bar', path: '/dining', icon: UtensilsCrossed },
  { label: 'Banquet & Events', subtitle: 'Weddings & Conferences', path: '/banquet', icon: Sparkles },
  { label: 'Facilities & Services', subtitle: 'Amenities & Guest Care', path: '/facilities', icon: Building2 },
  { label: 'Photo Gallery', subtitle: 'Property Photographs', path: '/gallery', icon: Camera },
  { label: 'Location & Directions', subtitle: 'Auri More, NH-75 Anpara', path: '/location', icon: MapPin },
  { label: 'Guest FAQ', subtitle: 'Policies & Stay Info', path: '/faq', icon: HelpCircle },
  { label: 'Contact', subtitle: 'Direct Reception Desk', path: '/contact', icon: Phone },
] as const;

export function Header() {
  const { pathname } = useLocation();
  const {
    hotelConfig,
    settings,
    publishedEvents,
    isPreviewMode,
    setPreviewMode,
    buildQuickWhatsAppUrl,
  } = useSiteContent();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expOpen, setExpOpen] = useState(false);

  const announcementEvent = publishedEvents.find((ev) =>
    ev.placements?.includes('announcement')
  );

  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);

  const isHomeHero = pathname === '/' && !scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setExpOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setExpOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  // Accessible focus management & body scroll lock for mobile drawer
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    if (mobileOpen) {
      window.setTimeout(() => drawerCloseRef.current?.focus(), 40);
    } else if (menuTriggerRef.current && document.activeElement === document.body) {
      menuTriggerRef.current.focus();
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const whatsappMenuHref = buildQuickWhatsAppUrl(
    'I would like to enquire about room availability, dining, or upcoming stays at Hotel Shri Ram International, Anpara.'
  );

  return (
    <>
    <header
      className={`fixed top-0 inset-x-0 z-40 pt-[env(safe-area-inset-top)] transition-all duration-300 ${
        isHomeHero
          ? 'bg-[#202D29]/72 backdrop-blur-md border-b border-[#FCFAF6]/14 text-[#FCFAF6]'
          : 'bg-[#FCFAF6]/95 backdrop-blur-md border-b border-[#202D29]/10 text-[#242724] shadow-[0_2px_18px_rgba(32,45,41,0.06)]'
      }`}
    >
      <div
        className={`sri-container flex items-center justify-between gap-1.5 min-[360px]:gap-3 sm:gap-6 transition-[height] duration-300 ${
          scrolled ? 'h-14 min-[360px]:h-15 md:h-[4.25rem]' : 'h-15 min-[360px]:h-16 md:h-[4.75rem]'
        }`}
      >
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          className="flex items-center gap-1.5 min-[360px]:gap-2.5 sm:gap-3 min-w-0 shrink group focus-visible:outline-offset-4"
          aria-label={`${hotelConfig.name} — Home`}
        >
          <img
            src={hotelConfig.brandLogo}
            alt="SRI Monogram"
            width={38}
            height={38}
            className="w-7 h-7 min-[360px]:w-8 min-[360px]:h-8 md:w-9 md:h-9 rounded-sm shrink-0 transition-transform duration-200 group-hover:scale-[1.04]"
          />
          <span
            className={`font-display text-[12.5px] min-[360px]:text-sm sm:text-base font-semibold tracking-tight truncate ${
              isHomeHero ? 'text-[#FCFAF6]' : 'text-[#202D29]'
            }`}
          >
            {hotelConfig.name}
          </span>
        </Link>

        {/* Zone 2: Desktop Navigation with Shared-Element Active Indicator */}
        <nav
          aria-label="Primary"
          className="hidden xl:flex items-center gap-6 text-[13.5px] font-medium"
        >
          {PRIMARY_NAVIGATION.map((item) => {
            if (item.children) {
              const isChildActive = item.children.some((c) => c.path === pathname);
              return (
                <div key={item.label} ref={dropdownRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setExpOpen((prev) => !prev)}
                    aria-expanded={expOpen}
                    aria-haspopup="menu"
                    className={`relative inline-flex items-center gap-1 py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isChildActive
                        ? isHomeHero
                          ? 'text-[#D6BE96]'
                          : 'text-[#8C7046]'
                        : isHomeHero
                          ? 'text-[#FCFAF6]/88 hover:text-[#FCFAF6]'
                          : 'text-[#242724]/82 hover:text-[#202D29]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        expOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                    {isChildActive && (
                      <motion.span
                        layoutId="nav-active-underline"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#A88A5C]"
                      />
                    )}
                  </button>

                  <AnimatePresence>
                    {expOpen && (
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.98 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute left-0 top-full mt-3 w-76 bg-[#FCFAF6] text-[#242724] border border-[#202D29]/12 shadow-xl py-2"
                      >
                        {item.children.map((child) => (
                          <Link
                            key={child.path}
                            to={child.path}
                            role="menuitem"
                            className={`group/item flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F2EEE5] ${
                              pathname === child.path ? 'bg-[#F2EEE5]/80' : ''
                            }`}
                          >
                            <div>
                              <span className="block text-sm font-medium text-[#202D29] group-hover/item:text-[#8C7046] transition-colors">
                                {child.label}
                              </span>
                              <span className="block text-xs text-[#525852] mt-0.5">
                                {child.description}
                              </span>
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-[#A88A5C] opacity-0 -translate-x-1 group-hover/item:opacity-100 group-hover/item:translate-x-0 transition-all shrink-0" />
                          </Link>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            }

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `relative py-2 whitespace-nowrap shrink-0 transition-colors group ${
                    isActive
                      ? isHomeHero
                        ? 'text-[#FCFAF6]'
                        : 'text-[#202D29]'
                      : isHomeHero
                        ? 'text-[#FCFAF6]/84 hover:text-[#FCFAF6]'
                        : 'text-[#242724]/80 hover:text-[#202D29]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span>{item.label}</span>
                    {isActive ? (
                      <motion.span
                        layoutId="nav-active-underline"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#A88A5C]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#A88A5C] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-200"
                      />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action & Mobile Drawer Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/contact?type=room#enquiry-desk"
            className={`hidden sm:inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-[13px] font-medium tracking-wide whitespace-nowrap shrink-0 active:scale-[0.98] transition-all group ${
              isHomeHero
                ? 'bg-[#A88A5C] text-[#FCFAF6] hover:bg-[#95784B]'
                : 'bg-[#202D29] text-[#FCFAF6] hover:bg-[#2F413B]'
            }`}
          >
            <span>Book Your Stay</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>

          <button
            ref={menuTriggerRef}
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className={`xl:hidden inline-flex items-center justify-center w-11 h-11 transition-colors cursor-pointer ${
              isHomeHero
                ? 'text-[#FCFAF6] hover:bg-[#FCFAF6]/10'
                : 'text-[#202D29] hover:bg-[#202D29]/5'
            }`}
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {isPreviewMode && (
        <div className="bg-[#202D29] text-[#FCFAF6] px-4 py-1.5 text-xs flex items-center justify-center gap-3 border-t border-[#A88A5C]/40">
          <span className="text-[#D6BE96] font-medium">
            Draft Preview Mode — Showing unpublished CMS edits
          </span>
          <button
            type="button"
            onClick={() => setPreviewMode(false)}
            className="px-2.5 py-0.5 bg-[#A88A5C] text-[#16201D] font-medium hover:bg-[#D6BE96] transition-colors cursor-pointer"
          >
            Exit Preview
          </button>
        </div>
      )}

      {(settings.announcementEnabled && settings.announcementBanner.trim()) ||
      announcementEvent ? (
        <div className="bg-[#A88A5C] text-[#16201D] px-4 py-1.5 text-center text-[11.5px] sm:text-xs font-medium tracking-wide border-t border-[#16201D]/10">
          {settings.announcementEnabled && settings.announcementBanner.trim() ? (
            <span>{settings.announcementBanner}</span>
          ) : announcementEvent ? (
            <Link to={announcementEvent.ctaPath || '/banquet'} className="hover:underline">
              {announcementEvent.title}
              {announcementEvent.eventDate ? ` · ${announcementEvent.eventDate}` : ''} —{' '}
              {announcementEvent.ctaLabel || 'Learn More'}
            </Link>
          ) : null}
        </div>
      ) : null}
    </header>

    {/* Portal-mounted Full-Viewport Mobile Navigation Drawer */}
    {typeof document !== 'undefined' &&
      createPortal(
        <AnimatePresence>
          {mobileOpen && (
            <div
              className="fixed inset-0 z-[60] xl:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Site navigation"
            >
              {/* Full-screen dark frosted backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24 }}
                className="fixed inset-0 bg-[#141D1A]/75 backdrop-blur-sm"
                onClick={() => setMobileOpen(false)}
              />

              {/* Full-height slide-over navigation sheet */}
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="fixed inset-y-0 right-0 w-[min(94vw,24rem)] h-[100dvh] bg-[#FCFAF6] text-[#242724] shadow-[0_24px_64px_rgba(16,24,21,0.45)] border-l border-[#A88A5C]/25 flex flex-col overflow-hidden"
              >
                {/* Branded Deep Forest Drawer Header */}
                <div className="shrink-0 bg-[#202D29] text-[#FCFAF6] px-4 min-[360px]:px-5 py-3.5 min-[360px]:py-4 border-b border-[#A88A5C]/25 flex items-center justify-between gap-2.5 min-[360px]:gap-3">
                  <Link
                    to="/"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 min-[360px]:gap-3 min-w-0"
                  >
                    <img
                      src={hotelConfig.brandLogo}
                      alt="SRI Monogram"
                      width={36}
                      height={36}
                      className="w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 rounded-sm shrink-0 ring-1 ring-[#A88A5C]/40"
                    />
                    <div className="min-w-0">
                      <span className="block font-display text-[13px] min-[360px]:text-sm font-semibold text-[#FCFAF6] leading-snug">
                        {hotelConfig.name}
                      </span>
                      <span className="block text-[10px] uppercase tracking-[0.16em] text-[#D6BE96] mt-0.5">
                        {hotelConfig.address.locality} • {hotelConfig.address.district}
                      </span>
                    </div>
                  </Link>
                  <button
                    ref={drawerCloseRef}
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Close navigation menu"
                    className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-full border border-[#FCFAF6]/18 bg-[#FCFAF6]/6 text-[#FCFAF6] hover:bg-[#A88A5C] hover:border-[#A88A5C] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrollable Route Directory */}
                <nav
                  data-lenis-prevent
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 space-y-1"
                  aria-label="Mobile primary"
                >
                  <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8C7046]">
                    Explore Property
                  </p>

                  {MOBILE_NAV_LINKS.map((link, index) => {
                    const Icon = link.icon;
                    return (
                      <motion.div
                        key={link.path}
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.26,
                          delay: 0.04 + index * 0.025,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        <NavLink
                          to={link.path}
                          end={link.path === '/'}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) =>
                            `group flex items-center gap-3 px-3 py-2 rounded-sm transition-all border ${
                              isActive
                                ? 'border-[#A88A5C]/55 bg-[#F2EEE5] text-[#202D29]'
                                : 'border-transparent text-[#242724] hover:bg-[#F2EEE5]/65 hover:border-[#202D29]/10'
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <span
                                className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center border transition-colors ${
                                  isActive
                                    ? 'bg-[#202D29] border-[#202D29] text-[#D6BE96]'
                                    : 'bg-[#FCFAF6] border-[#202D29]/12 text-[#8C7046] group-hover:border-[#A88A5C]/45'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <span
                                  className={`block text-[14px] leading-tight font-medium ${
                                    isActive ? 'text-[#202D29] font-semibold' : 'text-[#202D29]'
                                  }`}
                                >
                                  {link.label}
                                </span>
                                <span className="block text-[11px] text-[#5D655E] mt-0.5 truncate">
                                  {link.subtitle}
                                </span>
                              </div>
                              <ArrowRight
                                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                                  isActive
                                    ? 'text-[#A88A5C] translate-x-0.5'
                                    : 'text-[#A88A5C]/60 group-hover:translate-x-0.5 group-hover:text-[#A88A5C]'
                                }`}
                                aria-hidden="true"
                              />
                            </>
                          )}
                        </NavLink>
                      </motion.div>
                    );
                  })}
                </nav>

                {/* Pinned Concierge Action Footer */}
                <div className="shrink-0 px-4 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-[#F2EEE5] border-t border-[#202D29]/12 space-y-2.5">
                  <Link
                    to="/contact?type=room#enquiry-desk"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-2 w-full py-3.5 px-5 bg-[#202D29] text-[#FCFAF6] text-sm font-medium tracking-wide hover:bg-[#2F413B] active:scale-[0.99] transition-all"
                  >
                    <span>Book Your Stay</span>
                    <ArrowRight className="w-4 h-4 text-[#D6BE96]" />
                  </Link>

                  <div className="grid grid-cols-2 gap-2.5">
                    <a
                      href={hotelConfig.contact.mobileHref}
                      onClick={() => void trackMonitoringEvent('call_click', pathname, 'mobile-drawer-call')}
                      className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#FCFAF6] border border-[#202D29]/15 text-[#202D29] text-xs font-medium hover:border-[#A88A5C] transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
                      <span>Call Desk</span>
                    </a>
                    <a
                      href={whatsappMenuHref}
                      onClick={() => void trackMonitoringEvent('whatsapp_click', pathname, 'mobile-drawer-whatsapp')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#FCFAF6] border border-[#202D29]/15 text-[#202D29] text-xs font-medium hover:border-[#A88A5C] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#2D7A4E] shrink-0" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
