import { HOTEL_CONFIG } from '../config/hotel';
import { FAQ_ITEMS, HOTEL_IMAGES } from './hotelContent';
import type { PageSeoConfig } from '../types/hotel';

export const ROUTE_SEO: Record<string, PageSeoConfig> = {
  '/': {
    path: '/',
    title: 'Hotel Shri Ram International, Anpara | 40 AC Rooms, Dining & Banquet on NH-75',
    description:
      'Stay at Hotel Shri Ram International at Auri More, Near Police Station, NH-75, Anpara, Sonbhadra. 40 furnished AC double rooms, multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and indoor banquet hall.',
    ogImage: HOTEL_IMAGES.facadeBanner.src,
    ogImageAlt: HOTEL_IMAGES.facadeBanner.alt,
    breadcrumbs: [{ name: 'Home', path: '/' }],
    schemaType: 'Hotel',
  },
  '/about': {
    path: '/about',
    title: 'About Hotel Shri Ram International | Auri More, NH-75, Anpara, Sonbhadra',
    description:
      'Learn about Hotel Shri Ram International — a three-storey hotel at Auri More, Anpara offering 40 air-conditioned guest rooms, on-site dining, and an indoor banquet & conference hall.',
    ogImage: HOTEL_IMAGES.exteriorVertical.src,
    ogImageAlt: HOTEL_IMAGES.exteriorVertical.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
    ],
    schemaType: 'AboutPage',
  },
  '/accommodation': {
    path: '/accommodation',
    title: 'Accommodation in Anpara | 40 Furnished AC Double Rooms — Hotel Shri Ram International',
    description:
      'Explore our 40 Furnished AC Double Rooms at Hotel Shri Ram International, Anpara. Ideal for individual, corporate, family, and group stays with Wi-Fi, room service, and attached bathrooms.',
    ogImage: HOTEL_IMAGES.guestRoom.src,
    ogImageAlt: HOTEL_IMAGES.guestRoom.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Accommodation', path: '/accommodation' },
    ],
    schemaType: 'WebPage',
  },
  '/dining': {
    path: '/dining',
    title: 'Dining, Platinum Cafe & Hills Bar & Lounge | Restaurant in Anpara',
    description:
      'Experience North Indian vegetarian, North Indian non-vegetarian, and Chinese cuisine at our in-house restaurant, ground-floor Platinum Cafe, and Hills Bar & Lounge in Anpara.',
    ogImage: HOTEL_IMAGES.platinumCafe.src,
    ogImageAlt: HOTEL_IMAGES.platinumCafe.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Dining', path: '/dining' },
    ],
    schemaType: 'WebPage',
  },
  '/banquet': {
    path: '/banquet',
    title: 'Banquet & Conference Hall in Anpara | Hotel Shri Ram International',
    description:
      'Host family celebrations, wedding receptions, community gatherings, and business meetings in our indoor air-conditioned banquet and conference hall with raised stage in Anpara.',
    ogImage: HOTEL_IMAGES.banquetHall.src,
    ogImageAlt: HOTEL_IMAGES.banquetHall.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Banquet & Events', path: '/banquet' },
    ],
    schemaType: 'WebPage',
  },
  '/facilities': {
    path: '/facilities',
    title: 'Hotel Facilities & Guest Services | Hotel Shri Ram International, Anpara',
    description:
      'Review complete guest facilities at Hotel Shri Ram International, Anpara: 40 AC rooms, guest elevator, generator backup, on-site parking, Wi-Fi, laundry, housekeeping, and dining.',
    ogImage: HOTEL_IMAGES.gateEntrance.src,
    ogImageAlt: HOTEL_IMAGES.gateEntrance.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Facilities & Services', path: '/facilities' },
    ],
    schemaType: 'WebPage',
  },
  '/gallery': {
    path: '/gallery',
    title: 'Photo Gallery | Hotel Shri Ram International, Auri More, Anpara',
    description:
      'Browse authentic property photographs of Hotel Shri Ram International in Anpara — exterior elevation, Furnished AC Double Room, Platinum Cafe, Hills Bar & Lounge, and indoor banquet hall.',
    ogImage: HOTEL_IMAGES.facadeBanner.src,
    ogImageAlt: HOTEL_IMAGES.facadeBanner.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Gallery', path: '/gallery' },
    ],
    schemaType: 'CollectionPage',
  },
  '/location': {
    path: '/location',
    title: 'Location & Directions | Hotel Near Auri More & Anpara Railway Station',
    description:
      'Find Hotel Shri Ram International at Auri More, Near Police Station, NH-75, Anpara, Sonbhadra (231225). Approximately 1 km from Anpara Railway Station with interactive Google Maps directions.',
    ogImage: HOTEL_IMAGES.gateEntrance.src,
    ogImageAlt: HOTEL_IMAGES.gateEntrance.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Location', path: '/location' },
    ],
    schemaType: 'WebPage',
  },
  '/contact': {
    path: '/contact',
    title: 'Contact & WhatsApp Booking Desk | Hotel Shri Ram International, Anpara',
    description:
      'Send a room, corporate, group, dining, or banquet enquiry directly to Hotel Shri Ram International reception in Anpara via WhatsApp (+91 95986 14567) or telephone (05446 274049).',
    ogImage: HOTEL_IMAGES.facadeBanner.src,
    ogImageAlt: HOTEL_IMAGES.facadeBanner.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' },
    ],
    schemaType: 'ContactPage',
  },
  '/faq': {
    path: '/faq',
    title: 'Frequently Asked Questions | Hotel Shri Ram International, Anpara',
    description:
      'Direct answers to common guest questions about Hotel Shri Ram International, Anpara — check-in/check-out times, 40 AC rooms, dining, banquet hall, parking, and proximity to Anpara Railway Station.',
    ogImage: HOTEL_IMAGES.facadeBanner.src,
    ogImageAlt: HOTEL_IMAGES.facadeBanner.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'FAQ', path: '/faq' },
    ],
    schemaType: 'FAQPage',
  },
  '/events': {
    path: '/events',
    title: 'Events & Gatherings | Hotel Shri Ram International, Anpara',
    description:
      'Upcoming hotel events, banquet showcases, seasonal dining programs, and corporate gatherings at Hotel Shri Ram International, Anpara.',
    ogImage: HOTEL_IMAGES.banquetHall.src,
    ogImageAlt: HOTEL_IMAGES.banquetHall.alt,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Events', path: '/events' },
    ],
    schemaType: 'CollectionPage',
  },
};

export function buildStructuredDataGraph(page: PageSeoConfig, origin: string) {
  const cleanOrigin = origin.replace(/\/$/, '');
  const pageUrl = `${cleanOrigin}${page.path === '/' ? '' : page.path}`;

  const hotelNode = {
    '@type': ['Hotel', 'LocalBusiness'],
    '@id': `${cleanOrigin}/#hotel`,
    name: HOTEL_CONFIG.name,
    description:
      'Three-storey hotel at Auri More, Near Police Station, NH-75, Anpara, Sonbhadra offering 40 furnished air-conditioned guest rooms, an in-house multicuisine restaurant, ground-floor Platinum Cafe frontage, Hills Bar & Lounge, and an indoor air-conditioned banquet and conference hall.',
    url: cleanOrigin,
    logo: `${cleanOrigin}${HOTEL_CONFIG.brandLogo}`,
    image: [
      `${cleanOrigin}${HOTEL_IMAGES.facadeBanner.src}`,
      `${cleanOrigin}${HOTEL_IMAGES.guestRoom.src}`,
      `${cleanOrigin}${HOTEL_IMAGES.platinumCafe.src}`,
      `${cleanOrigin}${HOTEL_IMAGES.hillsBarLounge.src}`,
      `${cleanOrigin}${HOTEL_IMAGES.banquetHall.src}`,
    ],
    telephone: [HOTEL_CONFIG.contact.mobileDisplay, HOTEL_CONFIG.contact.landlineDisplay],
    email: HOTEL_CONFIG.contact.email,
    numberOfRooms: HOTEL_CONFIG.property.totalRooms,
    checkinTime: '11:00',
    checkoutTime: '11:30',
    address: {
      '@type': 'PostalAddress',
      streetAddress: HOTEL_CONFIG.address.line1,
      addressLocality: HOTEL_CONFIG.address.locality,
      addressRegion: `${HOTEL_CONFIG.address.district}, ${HOTEL_CONFIG.address.state}`,
      postalCode: HOTEL_CONFIG.address.postalCode,
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: HOTEL_CONFIG.coordinates.lat,
      longitude: HOTEL_CONFIG.coordinates.lng,
    },
    hasMap: HOTEL_CONFIG.externalLinks.googleMapsProfile,
    sameAs: [
      HOTEL_CONFIG.externalLinks.googleMapsProfile,
      HOTEL_CONFIG.externalLinks.tripadvisor,
      HOTEL_CONFIG.externalLinks.justdial,
    ],
    amenityFeature: [
      { '@type': 'LocationFeatureSpecification', name: '40 Furnished AC Double Rooms', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'In-House Multicuisine Restaurant', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Platinum Cafe', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Hills Bar & Lounge', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Indoor Air-Conditioned Banquet & Conference Hall', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'On-Site Vehicle Parking', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Wi-Fi', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Guest Elevator', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Generator Backup', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Laundry & Daily Housekeeping', value: true },
    ],
  };

  const organizationNode = {
    '@type': 'Organization',
    '@id': `${cleanOrigin}/#organization`,
    name: HOTEL_CONFIG.name,
    url: cleanOrigin,
    logo: `${cleanOrigin}${HOTEL_CONFIG.brandLogo}`,
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: HOTEL_CONFIG.contact.mobileDisplay,
      contactType: 'reservations',
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
  };

  const websiteNode = {
    '@type': 'WebSite',
    '@id': `${cleanOrigin}/#website`,
    url: cleanOrigin,
    name: HOTEL_CONFIG.name,
    publisher: { '@id': `${cleanOrigin}/#organization` },
    inLanguage: 'en-IN',
  };

  const breadcrumbNode = {
    '@type': 'BreadcrumbList',
    '@id': `${pageUrl}#breadcrumb`,
    itemListElement: page.breadcrumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: `${cleanOrigin}${crumb.path === '/' ? '' : crumb.path}`,
    })),
  };

  const webPageNode = {
    '@type': page.schemaType === 'Hotel' ? 'WebPage' : page.schemaType || 'WebPage',
    '@id': `${pageUrl}#webpage`,
    url: pageUrl,
    name: page.title,
    description: page.description,
    isPartOf: { '@id': `${cleanOrigin}/#website` },
    about: { '@id': `${cleanOrigin}/#hotel` },
    breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
    inLanguage: 'en-IN',
  };

  const graph: Record<string, unknown>[] = [
    hotelNode,
    organizationNode,
    websiteNode,
    webPageNode,
    breadcrumbNode,
  ];

  if (page.path === '/faq') {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${pageUrl}#faq`,
      mainEntity: FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
