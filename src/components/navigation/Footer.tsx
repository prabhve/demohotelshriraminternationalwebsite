import { Link } from 'react-router-dom';
import { ArrowUp, ArrowUpRight, Lock, Mail, MapPin, Phone } from 'lucide-react';
import { FOOTER_DISCOVER_LINKS, FOOTER_SERVICES_LINKS } from '../../data/navigation';
import { useSiteContent } from '../../context/SiteContentContext';
import { trackMonitoringEvent } from '../../services/monitoringService';
import { StaggerGroup, StaggerItem } from '../motion/StaggerGroup';
import { EditorialLine } from '../motion/EditorialLine';

export function Footer() {
  const { hotelConfig, buildQuickWhatsAppUrl } = useSiteContent();
  const year = new Date().getFullYear();

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-[#202D29] text-[#FCFAF6] border-t border-[#FCFAF6]/10">
      <div className="sri-container py-12 sm:py-16 md:py-20">
        <StaggerGroup className="grid grid-cols-1 min-[415px]:grid-cols-2 lg:grid-cols-12 gap-9 sm:gap-10 lg:gap-8">
          {/* Brand Column */}
          <StaggerItem className="min-[415px]:col-span-2 lg:col-span-4 space-y-5">
            <Link to="/" className="inline-flex items-center gap-3 group">
              <img
                src={hotelConfig.brandLogo}
                alt={`${hotelConfig.name} Monogram`}
                width={44}
                height={44}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-sm shrink-0 transition-transform duration-200 group-hover:scale-105"
              />
              <div className="min-w-0">
                <p className="font-display text-base sm:text-lg font-medium text-[#FCFAF6]">
                  {hotelConfig.name}
                </p>
                <p className="text-xs text-[#D6BE96] tracking-wide">
                  {hotelConfig.subtitle}
                </p>
              </div>
            </Link>

            <p className="text-sm text-[#FCFAF6]/75 leading-relaxed max-w-sm">
              {hotelConfig.tagline}
            </p>

            <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#FCFAF6]/72 tabular-nums">
              <span>Check-in: {hotelConfig.property.checkInTime}</span>
              <span aria-hidden="true">·</span>
              <span>Check-out: {hotelConfig.property.checkOutTime}</span>
            </div>
          </StaggerItem>

          {/* Discover Links */}
          <StaggerItem className="lg:col-span-2">
            <h2 className="font-display text-base font-medium text-[#FCFAF6] mb-4 sm:mb-5">
              Explore
            </h2>
            <ul className="space-y-2.5 text-sm text-[#FCFAF6]/75">
              {FOOTER_DISCOVER_LINKS.map((link) => (
                <li key={link.path}>
                  <Link
                    to={link.path}
                    className="inline-flex items-center min-h-[32px] hover:text-[#D6BE96] hover:translate-x-1 transition-all duration-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </StaggerItem>

          {/* Guest Services Links */}
          <StaggerItem className="lg:col-span-2">
            <h2 className="font-display text-base font-medium text-[#FCFAF6] mb-4 sm:mb-5">
              Guest Services
            </h2>
            <ul className="space-y-2.5 text-sm text-[#FCFAF6]/75">
              {FOOTER_SERVICES_LINKS.map((link) => (
                <li key={link.path}>
                  <Link
                    to={link.path}
                    className="inline-flex items-center min-h-[32px] hover:text-[#D6BE96] hover:translate-x-1 transition-all duration-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </StaggerItem>

          {/* Reception & Address */}
          <StaggerItem className="min-[415px]:col-span-2 lg:col-span-4 space-y-4">
            <h2 className="font-display text-base font-medium text-[#FCFAF6] mb-4 sm:mb-5">
              Reception &amp; Address
            </h2>

            <div className="flex items-start gap-3 text-sm text-[#FCFAF6]/80">
              <MapPin className="w-4 h-4 text-[#A88A5C] shrink-0 mt-1" />
              <address className="not-italic leading-relaxed">
                {hotelConfig.address.full}
              </address>
            </div>

            <div className="space-y-2 text-sm text-[#FCFAF6]/80 tabular-nums">
              <a
                href={hotelConfig.contact.mobileHref}
                onClick={() => void trackMonitoringEvent('call_click', '/footer', 'footer-mobile')}
                className="flex items-center gap-3 min-h-[32px] hover:text-[#D6BE96] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                <span>
                  Mobile / WhatsApp:{' '}
                  <span className="whitespace-nowrap">
                    {hotelConfig.contact.mobileDisplay}
                  </span>
                </span>
              </a>
              <a
                href={hotelConfig.contact.landlineHref}
                onClick={() => void trackMonitoringEvent('call_click', '/footer', 'footer-landline')}
                className="flex items-center gap-3 min-h-[32px] hover:text-[#D6BE96] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                <span>
                  Landline:{' '}
                  <span className="whitespace-nowrap">
                    {hotelConfig.contact.landlineDisplay}
                  </span>
                </span>
              </a>
              <a
                href={hotelConfig.contact.emailHref}
                className="flex items-center gap-3 min-h-[32px] hover:text-[#D6BE96] transition-colors break-all"
              >
                <Mail className="w-4 h-4 text-[#A88A5C] shrink-0" />
                <span>{hotelConfig.contact.email}</span>
              </a>
            </div>

            <div className="pt-2 flex flex-wrap gap-x-5 gap-y-2.5">
              <a
                href={buildQuickWhatsAppUrl(
                  'I would like to enquire about room availability and current tariff.'
                )}
                onClick={() => void trackMonitoringEvent('whatsapp_click', '/footer', 'footer-whatsapp')}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-1.5 min-h-[36px] text-sm font-medium text-[#D6BE96] hover:text-[#FCFAF6] transition-colors"
              >
                <span>Enquire on WhatsApp</span>
                <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
              <a
                href={hotelConfig.externalLinks.googleMapsDirections}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-1.5 min-h-[36px] text-sm font-medium text-[#FCFAF6]/80 hover:text-[#FCFAF6] transition-colors"
              >
                <span>Get Directions</span>
                <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </StaggerItem>
        </StaggerGroup>

        <EditorialLine tone="light" className="mt-10 sm:mt-14 mb-6 sm:mb-8" />

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-[#FCFAF6]/65">
          <p>
            &copy; {year} {hotelConfig.name}, {hotelConfig.address.locality},{' '}
            {hotelConfig.address.district}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <p>{hotelConfig.property.tariffNotice}</p>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 min-h-[36px] text-[#FCFAF6]/75 hover:text-[#D6BE96] transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
              <span>Admin Portal</span>
            </Link>
            <button
              type="button"
              onClick={scrollToTop}
              aria-label="Scroll back to top"
              className="group inline-flex items-center gap-1.5 min-h-[36px] text-[#D6BE96] hover:text-[#FCFAF6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Back to Top</span>
              <ArrowUp className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
