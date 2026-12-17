import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');

const hotelProfile = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../src/data/hotelProfile.json'), 'utf8')
);

const SITE_ORIGIN = (
  process.env.APP_URL || 'https://hotelshriraminternational.com'
).replace(/\/$/, '');

const HOTEL_SCHEMA = {
  '@type': ['Hotel', 'LocalBusiness'],
  '@id': `${SITE_ORIGIN}/#hotel`,
  name: hotelProfile.name,
  alternateName: hotelProfile.alternateName,
  description:
    'Three-storey hotel at Auri More, Near Police Station, NH-75, Anpara, Sonbhadra offering 40 furnished air-conditioned guest rooms, multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and an indoor air-conditioned banquet and conference hall.',
  url: SITE_ORIGIN,
  logo: `${SITE_ORIGIN}${hotelProfile.brandLogo}`,
  image: [
    `${SITE_ORIGIN}/assets/hotel/exterior/hotel-facade-banner.jpg`,
    `${SITE_ORIGIN}/assets/hotel/rooms/guest-room-main.jpg`,
    `${SITE_ORIGIN}/assets/hotel/dining/platinum-cafe-entrance.jpg`,
    `${SITE_ORIGIN}/assets/hotel/lounge/hills-bar-lounge.jpg`,
    `${SITE_ORIGIN}/assets/hotel/banquet/banquet-conference-hall.jpg`,
  ],
  telephone: [
    hotelProfile.contact.mobileDisplay,
    hotelProfile.contact.landlineDisplay,
  ],
  email: hotelProfile.contact.email,
  numberOfRooms: hotelProfile.property.totalRooms,
  checkinTime: '11:00',
  checkoutTime: '11:30',
  address: {
    '@type': 'PostalAddress',
    streetAddress: hotelProfile.address.line1,
    addressLocality: hotelProfile.address.locality,
    addressRegion: `${hotelProfile.address.district}, ${hotelProfile.address.state}`,
    postalCode: hotelProfile.address.postalCode,
    addressCountry: 'IN',
  },
  geo: {
    '@type': 'GeoCoordinates',
    latitude: hotelProfile.coordinates.lat,
    longitude: hotelProfile.coordinates.lng,
  },
  hasMap: hotelProfile.externalLinks.googleMapsProfile,
  sameAs: [
    hotelProfile.externalLinks.googleMapsProfile,
    hotelProfile.externalLinks.tripadvisor,
    hotelProfile.externalLinks.justdial,
  ],
};

const ROUTES = [
  {
    route: '/',
    title: 'Hotel Shri Ram International, Anpara | 40 AC Rooms, Dining & Banquet on NH-75',
    description:
      'Discover Hotel Shri Ram International at Auri More, Near Police Station, NH-75, Anpara, Sonbhadra. 40 furnished AC double rooms, multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and indoor banquet hall.',
    ogImage: '/assets/hotel/exterior/hotel-facade-banner.jpg',
    heading: 'Your Stay, Thoughtfully Placed in Anpara.',
    summary:
      `${hotelProfile.name} at ${hotelProfile.address.full} offers ${hotelProfile.property.totalRooms} ${hotelProfile.property.roomCategory}s across ${hotelProfile.property.floors} floors, multicuisine restaurant, Platinum Cafe, Hills Bar & Lounge, and indoor air-conditioned banquet & conference hall. Check-in: ${hotelProfile.property.checkInTime}. Check-out: ${hotelProfile.property.checkOutTime}. Mobile / WhatsApp: ${hotelProfile.contact.mobileDisplay}. Landline: ${hotelProfile.contact.landlineDisplay}.`,
  },
  {
    route: '/about',
    title: 'About Hotel Shri Ram International | Auri More, NH-75, Anpara, Sonbhadra',
    description:
      'Learn about Hotel Shri Ram International — a three-storey hotel at Auri More, Anpara offering 40 furnished air-conditioned rooms, dining, and an indoor banquet & conference hall.',
    ogImage: '/assets/hotel/exterior/hotel-exterior-main.jpg',
    heading: 'About Hotel Shri Ram International, Anpara',
    summary:
      `Three-storey hotel at ${hotelProfile.address.full} with ${hotelProfile.property.totalRooms} furnished AC double rooms, guest elevator, generator backup, on-site parking, multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and indoor banquet hall.`,
  },
  {
    route: '/accommodation',
    title: 'Accommodation in Anpara | 40 Furnished AC Double Rooms — Hotel Shri Ram International',
    description:
      'Explore 40 Furnished AC Double Rooms at Hotel Shri Ram International, Anpara. Standard occupancy 1–2 adults with extra bed on request, air conditioning, seasonal heater, Wi-Fi, TV, and room service.',
    ogImage: '/assets/hotel/rooms/guest-room-main.jpg',
    heading: '40 Furnished AC Double Rooms in Anpara',
    summary:
      `One genuine room category: ${hotelProfile.property.roomCategory} (${hotelProfile.property.totalRooms} rooms across ${hotelProfile.property.floors} floors). Standard occupancy ${hotelProfile.property.standardOccupancy}, ${hotelProfile.property.extraBedPolicy.toLowerCase()}. Includes air conditioning, seasonal room heater, attached bathroom with hot & cold water, toiletries, wardrobe, TV, bedside telephone/intercom, bottled water, Wi-Fi, and room service. Contact reception for current tariff.`,
  },
  {
    route: '/dining',
    title: 'Dining, Platinum Cafe & Hills Bar & Lounge | Restaurant in Anpara',
    description:
      'Experience North Indian vegetarian, North Indian non-vegetarian, and Chinese cuisine at our in-house restaurant, ground-floor Platinum Cafe, and Hills Bar & Lounge in Anpara.',
    ogImage: '/assets/hotel/dining/platinum-cafe-entrance.jpg',
    heading: 'In-House Multicuisine Restaurant, Platinum Cafe & Hills Bar & Lounge',
    summary:
      'Enjoy North Indian vegetarian, North Indian non-vegetarian, and Chinese cuisine at the in-house multicuisine restaurant with room service, ground-floor Platinum Cafe frontage, and Hills Bar & Lounge.',
  },
  {
    route: '/banquet',
    title: 'Banquet & Conference Hall in Anpara | Hotel Shri Ram International',
    description:
      'Host family celebrations, wedding receptions, community gatherings, and business meetings in our indoor air-conditioned banquet and conference hall with raised stage in Anpara.',
    ogImage: '/assets/hotel/banquet/banquet-conference-hall.jpg',
    heading: 'Indoor Air-Conditioned Banquet & Conference Hall in Anpara',
    summary:
      'Indoor air-conditioned banquet and conference hall with raised stage suitable for family functions, receptions, community gatherings, business meetings, and corporate gatherings.',
  },
  {
    route: '/facilities',
    title: 'Hotel Facilities & Guest Services | Hotel Shri Ram International, Anpara',
    description:
      'Review guest facilities at Hotel Shri Ram International, Anpara: 40 AC rooms, elevator, generator backup, on-site parking, Wi-Fi, laundry, daily housekeeping, travel assistance, and luggage storage.',
    ogImage: '/assets/hotel/exterior/hotel-gate-entrance.jpg',
    heading: 'Facilities & Guest Services at Hotel Shri Ram International',
    summary:
      'Facilities include 40 furnished AC rooms, seasonal heating, attached bathrooms, multicuisine restaurant, room service, Platinum Cafe, Hills Bar & Lounge, banquet & conference hall, on-site parking, Wi-Fi, laundry, daily housekeeping, guest elevator, generator backup, reception, travel assistance, and luggage storage.',
  },
  {
    route: '/gallery',
    title: 'Photo Gallery | Hotel Shri Ram International, Auri More, Anpara',
    description:
      'Browse authentic property photographs of Hotel Shri Ram International in Anpara — exterior elevation, Furnished AC Double Room, Platinum Cafe, Hills Bar & Lounge, and indoor banquet hall.',
    ogImage: '/assets/hotel/exterior/hotel-facade-banner.jpg',
    heading: 'Authentic Property Photo Gallery',
    summary:
      'Verified photographs of Hotel Shri Ram International exterior, Furnished AC Double Room, Platinum Cafe entrance, Hills Bar & Lounge, and indoor banquet & conference hall.',
  },
  {
    route: '/location',
    title: 'Location & Directions | Hotel Near Auri More & Anpara Railway Station',
    description:
      'Find Hotel Shri Ram International at Auri More, Near Police Station, NH-75, Anpara, Sonbhadra (231225). Approximately 1 km from Anpara Railway Station with interactive Google Maps directions.',
    ogImage: '/assets/hotel/exterior/hotel-gate-entrance.jpg',
    heading: 'Location & Connectivity — Auri More, NH-75, Anpara',
    summary:
      `Located at ${hotelProfile.address.full} (${hotelProfile.coordinates.label}). Approximate distances: Anpara Police Station adjacent, Anpara Railway Station ~1 km, Anpara Bus Stand ~2 km, Anpara Market ~3 km.`,
  },
  {
    route: '/contact',
    title: 'Contact & WhatsApp Booking Desk | Hotel Shri Ram International, Anpara',
    description:
      'Submit a room, corporate, family, group, dining, or banquet enquiry to Hotel Shri Ram International reception in Anpara via WhatsApp (+91 95986 14567) or telephone (05446 274049).',
    ogImage: '/assets/hotel/exterior/hotel-facade-banner.jpg',
    heading: 'Contact & WhatsApp Enquiry Desk',
    summary:
      `Mobile / WhatsApp: ${hotelProfile.contact.mobileDisplay}. Landline: ${hotelProfile.contact.landlineDisplay}. Email: ${hotelProfile.contact.email}. Address: ${hotelProfile.address.full}.`,
  },
  {
    route: '/faq',
    title: 'Frequently Asked Questions | Hotel Shri Ram International, Anpara',
    description:
      'Direct answers to common guest questions about Hotel Shri Ram International, Anpara — check-in/check-out times, 40 AC rooms, dining, banquet hall, parking, and proximity to Anpara Railway Station.',
    ogImage: '/assets/hotel/exterior/hotel-facade-banner.jpg',
    heading: 'Frequently Asked Questions — Hotel Shri Ram International',
    summary:
      `Check-in ${hotelProfile.property.checkInTime}, check-out ${hotelProfile.property.checkOutTime}. ${hotelProfile.property.totalRooms} ${hotelProfile.property.roomCategory}s across ${hotelProfile.property.floors} floors. Multicuisine dining, Platinum Cafe, Hills Bar & Lounge, and indoor AC banquet hall at Auri More, NH-75, Anpara.`,
  },
];

function escapeAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function prerender() {
  const baseHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(baseHtmlPath)) {
    throw new Error('dist/index.html not found. Run vite build first.');
  }

  const baseHtml = fs.readFileSync(baseHtmlPath, 'utf8');

  for (const page of ROUTES) {
    const pageUrl = `${SITE_ORIGIN}${page.route === '/' ? '' : page.route}`;
    const ogImageUrl = `${SITE_ORIGIN}${page.ogImage}`;

    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        HOTEL_SCHEMA,
        {
          '@type': 'WebPage',
          '@id': `${pageUrl}#webpage`,
          url: pageUrl,
          name: page.title,
          description: page.description,
          about: { '@id': `${SITE_ORIGIN}/#hotel` },
          inLanguage: 'en-IN',
        },
      ],
    };

    const headInjection = [
      `<link rel="canonical" href="${escapeAttr(pageUrl)}" />`,
      `<script id="sri-structured-data" type="application/ld+json">${JSON.stringify(structuredData)}</script>`,
    ].join('\n    ');

    let html = baseHtml
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(page.title)}</title>`)
      .replace(
        /<meta\s+name="description"[^>]*>/,
        `<meta name="description" content="${escapeAttr(page.description)}" />`
      )
      .replace(
        /<meta\s+property="og:title"[^>]*>/,
        `<meta property="og:title" content="${escapeAttr(page.title)}" />`
      )
      .replace(
        /<meta\s+property="og:description"[^>]*>/,
        `<meta property="og:description" content="${escapeAttr(page.description)}" />`
      )
      .replace(
        /<meta\s+property="og:image"[^>]*>/,
        `<meta property="og:image" content="${escapeAttr(ogImageUrl)}" />`
      )
      .replace(
        /<meta\s+name="twitter:title"[^>]*>/,
        `<meta name="twitter:title" content="${escapeAttr(page.title)}" />`
      )
      .replace(
        /<meta\s+name="twitter:description"[^>]*>/,
        `<meta name="twitter:description" content="${escapeAttr(page.description)}" />`
      )
      .replace(
        /<meta\s+name="twitter:image"[^>]*>/,
        `<meta name="twitter:image" content="${escapeAttr(ogImageUrl)}" />`
      )
      .replace('</head>', `    ${headInjection}\n  </head>`)
      .replace(
        '<div id="root"></div>',
        `<div id="root"></div>\n    <noscript><main style="max-width:760px;margin:40px auto;padding:24px;font-family:Georgia,serif;color:#202D29;"><h1>${escapeAttr(page.heading)}</h1><p>${escapeAttr(page.summary)}</p></main></noscript>`
      );

    if (page.route === '/') {
      fs.writeFileSync(baseHtmlPath, html, 'utf8');
    } else {
      const targetDir = path.join(distDir, page.route.slice(1));
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');
    }
  }

  console.info(`Prerendered SEO HTML for ${ROUTES.length} routes.`);
}

prerender();
