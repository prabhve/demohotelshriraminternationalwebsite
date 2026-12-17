import { Link } from 'react-router-dom';
import { ArrowUp, ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';
import { HOTEL_CONFIG } from '../../config/hotel';
import { FOOTER_DISCOVER_LINKS, FOOTER_SERVICES_LINKS } from '../../data/navigation';
import { buildQuickWhatsAppUrl } from '../../utils/whatsapp';
import { StaggerGroup, StaggerItem } from '../motion/StaggerGroup';
import { EditorialLine } from '../motion/EditorialLine';

export function Footer() {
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
                src={HOTEL_CONFIG.brandLogo}
                alt="Hotel Shri Ram International Monogram"
                width={44}
                height={44}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-sm shrink-0 transition-transform duration-200 group-hover:scale-105"
              />
              <div className="min-w-0">
                <p className="font-display text-base sm:text-lg font-medium text-[#FCFAF6]">
                  {HOTEL_CONFIG.name}
                </p>
                <p className="text-xs text-[#D6BE96] tracking-wide">
                  Auri More · NH-75 · Anpara, Sonbhadra
                </p>
              </div>
            </Link>

            <p className="text-sm text-[#FCFAF6]/75 leading-relaxed max-w-sm">
              Three-storey hospitality address offering 40 furnished air-conditioned
              double rooms, multicuisine dining, Platinum Cafe, Hills Bar &amp; Lounge,
              and an indoor banquet &amp; conference hall in Anpara.
            </p>

            <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#FCFAF6]/72 tabular-nums">
              <span>Check-in: {HOTEL_CONFIG.property.checkInTime}</span>
              <span aria-hidden="true">·</span>
              <span>Check-out: {HOTEL_CONFIG.property.checkOutTime}</span>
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
                {HOTEL_CONFIG.address.full}
              </address>
            </div>

            <div className="space-y-2 text-sm text-[#FCFAF6]/80 tabular-nums">
              <a
                href={HOTEL_CONFIG.contact.mobileHref}
                className="flex items-center gap-3 min-h-[32px] hover:text-[#D6BE96] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                <span>
                  Mobile / WhatsApp:{' '}
                  <span className="whitespace-nowrap">
                    {HOTEL_CONFIG.contact.mobileDisplay}
                  </span>
                </span>
              </a>
              <a
                href={HOTEL_CONFIG.contact.landlineHref}
                className="flex items-center gap-3 min-h-[32px] hover:text-[#D6BE96] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#A88A5C] shrink-0" />
                <span>
                  Landline:{' '}
                  <span className="whitespace-nowrap">
                    {HOTEL_CONFIG.contact.landlineDisplay}
                  </span>
                </span>
              </a>
              <a
                href={HOTEL_CONFIG.contact.emailHref}
                className="flex items-center gap-3 min-h-[32px] hover:text-[#D6BE96] transition-colors break-all"
              >
                <Mail className="w-4 h-4 text-[#A88A5C] shrink-0" />
                <span>{HOTEL_CONFIG.contact.email}</span>
              </a>
            </div>

            <div className="pt-2 flex flex-wrap gap-x-5 gap-y-2.5">
              <a
                href={buildQuickWhatsAppUrl(
                  'I would like to enquire about room availability and current tariff.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-1.5 min-h-[36px] text-sm font-medium text-[#D6BE96] hover:text-[#FCFAF6] transition-colors"
              >
                <span>Enquire on WhatsApp</span>
                <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
              <a
                href={HOTEL_CONFIG.externalLinks.googleMapsDirections}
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
            &copy; {year} {HOTEL_CONFIG.name}, Anpara, Sonbhadra. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <p>Tariffs &amp; availability confirmed directly by hotel reception.</p>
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
