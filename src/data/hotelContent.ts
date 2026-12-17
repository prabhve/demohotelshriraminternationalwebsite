import { HOTEL_CONFIG } from '../config/hotel';
import type { FaqItem, HotelImageAsset, LandmarkItem, StayPurpose } from '../types/hotel';

export const HOTEL_IMAGES: Record<string, HotelImageAsset> = {
  facadeBanner: {
    id: 'facade-banner',
    src: '/assets/hotel/exterior/hotel-facade-banner.jpg',
    alt: 'Three-storey exterior facade of Hotel Shri Ram International at Auri More, NH-75, Anpara',
    title: 'Hotel Exterior Facade',
    caption: 'Three-storey architectural frontage along NH-75 at Auri More, Anpara.',
    category: 'Exterior',
    width: 1440,
    height: 1388,
    orientation: 'square',
  },
  exteriorVertical: {
    id: 'exterior-vertical',
    src: '/assets/hotel/exterior/hotel-exterior-main.jpg',
    alt: 'Full vertical exterior perspective of Hotel Shri Ram International showing the arched windows, Platinum Cafe canopy, and entry driveway',
    title: 'Three-Storey Elevation & Driveway',
    caption: 'Arched glass elevation above the covered ground-floor arrival porch and entry forecourt.',
    category: 'Exterior',
    width: 1200,
    height: 2000,
    orientation: 'portrait',
  },
  gateEntrance: {
    id: 'gate-entrance',
    src: '/assets/hotel/exterior/hotel-gate-entrance.jpg',
    alt: 'Main gate entrance, driveway forecourt, and Platinum Cafe frontage of Hotel Shri Ram International in Anpara',
    title: 'Main Gate & Arrival Forecourt',
    caption: 'Direct road access from NH-75 near Anpara Police Station with on-site vehicle parking.',
    category: 'Property Facilities',
    width: 768,
    height: 874,
    orientation: 'portrait',
  },
  guestRoom: {
    id: 'guest-room',
    src: '/assets/hotel/rooms/guest-room-main.jpg',
    alt: 'Furnished AC Double Room at Hotel Shri Ram International featuring double bed with crisp linens, bedside intercom, and television',
    title: 'Furnished AC Double Room',
    caption: 'Air-conditioned double room with fresh linens, bedside telephone/intercom, television, and attached bathroom.',
    category: 'Guest Room',
    width: 960,
    height: 660,
    orientation: 'landscape',
  },
  platinumCafe: {
    id: 'platinum-cafe',
    src: '/assets/hotel/dining/platinum-cafe-entrance.jpg',
    alt: 'Ground-floor Platinum Cafe frontage and covered porch at Hotel Shri Ram International, Anpara',
    title: 'Platinum Cafe Frontage',
    caption: 'Ground-floor Platinum Cafe entrance welcoming residential guests and local visitors along NH-75.',
    category: 'Platinum Cafe',
    width: 1439,
    height: 1012,
    orientation: 'landscape',
  },
  hillsBarLounge: {
    id: 'hills-bar-lounge',
    src: '/assets/hotel/lounge/hills-bar-lounge.jpg',
    alt: 'Interior bar counter and illuminated shelving at Hills Bar & Lounge inside Hotel Shri Ram International',
    title: 'Hills Bar & Lounge',
    caption: 'Dedicated indoor lounge and bar counter offering a relaxed evening setting inside the property.',
    category: 'Hills Bar & Lounge',
    width: 1440,
    height: 957,
    orientation: 'landscape',
  },
  banquetHall: {
    id: 'banquet-hall',
    src: '/assets/hotel/banquet/banquet-conference-hall.jpg',
    alt: 'Indoor air-conditioned banquet and conference hall with raised stage at Hotel Shri Ram International, Anpara',
    title: 'Indoor Banquet & Conference Hall',
    caption: 'Air-conditioned indoor gathering hall equipped with a raised stage for family celebrations, receptions, and corporate meetings.',
    category: 'Banquet',
    width: 1600,
    height: 960,
    orientation: 'landscape',
  },
};

// Strictly unique verified photographs — never duplicated to pad grids
export const GALLERY_ITEMS: HotelImageAsset[] = [
  HOTEL_IMAGES.facadeBanner,
  HOTEL_IMAGES.guestRoom,
  HOTEL_IMAGES.banquetHall,
  HOTEL_IMAGES.platinumCafe,
  HOTEL_IMAGES.hillsBarLounge,
  HOTEL_IMAGES.exteriorVertical,
  HOTEL_IMAGES.gateEntrance,
];

export const QUICK_INFO_HIGHLIGHTS = [
  { label: `${HOTEL_CONFIG.property.totalRooms} AC Guest Rooms`, detail: 'Furnished double rooms' },
  { label: `${HOTEL_CONFIG.property.floors} Floors`, detail: 'Served by guest elevator' },
  { label: 'On-site Dining', detail: 'Restaurant, Cafe & Lounge' },
  { label: 'Banquet & Conference Hall', detail: 'Indoor AC hall with stage' },
  { label: HOTEL_CONFIG.subtitle, detail: 'NH-75, near Police Station' },
];

export const ROOM_FACILITIES = [
  { name: 'Double bed with fresh linens', note: `Standard occupancy for ${HOTEL_CONFIG.property.standardOccupancy}; ${HOTEL_CONFIG.property.extraBedPolicy.toLowerCase()}` },
  { name: 'Air conditioning', note: 'Individual climate control for year-round comfort' },
  { name: 'Seasonal room heater', note: 'Provided during cooler Sonbhadra winter months' },
  { name: 'Attached bathroom', note: 'Private en-suite bathroom with hot and cold water' },
  { name: 'Essential toiletries', note: 'Fresh bath amenities replenished with daily housekeeping' },
  { name: 'Wardrobe storage', note: 'Dedicated storage space for short and extended stays' },
  { name: 'Television', note: 'In-room television for evening relaxation' },
  { name: 'Bedside telephone / intercom', note: 'Direct desk connection to reception and room service' },
  { name: 'Bottled drinking water', note: 'Provided in-room for guest convenience' },
  { name: 'Wi-Fi access', note: 'Wireless internet connectivity across guest stays' },
  { name: 'Room service support', note: 'In-room dining orders delivered from the hotel kitchen' },
];

export const STAY_PURPOSES: {
  purpose: StayPurpose;
  enquiryType: 'Room Reservation' | 'Business / Corporate Stay' | 'Family Stay' | 'Group Stay';
  summary: string;
}[] = [
  {
    purpose: 'Individual Stay',
    enquiryType: 'Room Reservation',
    summary: `Comfortable single or double occupancy in our ${HOTEL_CONFIG.property.roomCategory} with dining and Wi-Fi access.`,
  },
  {
    purpose: 'Business / Corporate Visit',
    enquiryType: 'Business / Corporate Stay',
    summary: 'Convenient NH-75 / Bina Road positioning near Anpara, Bina, and Shaktinagar power hubs with laundry, parking, and Wi-Fi.',
  },
  {
    purpose: 'Family Stay',
    enquiryType: 'Family Stay',
    summary: 'Peaceful rooms across three elevator-served floors, extra bed on request, and multicuisine in-house dining.',
  },
  {
    purpose: 'Group Stay',
    enquiryType: 'Group Stay',
    summary: `Coordinated multi-room enquiries across our ${HOTEL_CONFIG.property.totalRooms} AC guest rooms for delegations, teams, or family gatherings.`,
  },
];

export const DINING_VENUES = [
  {
    id: 'multicuisine-restaurant',
    index: '01',
    name: 'In-House Multicuisine Restaurant',
    subtitle: 'North Indian Vegetarian · North Indian Non-Vegetarian · Chinese Cuisine',
    description:
      'Prepared fresh inside the hotel kitchen, our multicuisine dining service welcomes both resident guests and local diners with North Indian vegetarian dishes including paneer specialties, North Indian non-vegetarian preparations, and Chinese dishes — alongside in-room dining through room service.',
    highlights: [
      'North Indian vegetarian cuisine & paneer specialties',
      'North Indian non-vegetarian & chicken preparations',
      'Chinese cuisine & freshly prepared dining menu',
      'In-room dining via room service',
    ],
    image: null as HotelImageAsset | null,
    placeholderNote:
      'Dining photography is reserved strictly for verified property views; speak with reception for daily kitchen offerings.',
  },
  {
    id: 'platinum-cafe',
    index: '02',
    name: 'Platinum Cafe',
    subtitle: 'Ground-Floor Frontage along NH-75',
    description:
      'Positioned prominently at the hotel’s ground-floor portico facing Auri More, Platinum Cafe offers an inviting arrival point for refreshments, casual conversations, and welcoming guests arriving off National Highway 75.',
    highlights: [
      'Accessible ground-floor entrance',
      'Covered arrival canopy and courtyard access',
      'Convenient stop for hotel guests and local visitors',
    ],
    image: HOTEL_IMAGES.platinumCafe,
  },
  {
    id: 'hills-bar-lounge',
    index: '03',
    name: 'Hills Bar & Lounge',
    subtitle: 'Dedicated Indoor Lounge & Bar Counter',
    description:
      'Located on the premises with a dedicated bar counter and calm indoor lounge seating, Hills Bar & Lounge offers resident guests and visitors a composed evening setting away from highway bustle.',
    highlights: [
      'Indoor bar counter and comfortable lounge seating',
      'Ground-level access inside the hotel premises',
      'Accessible to resident guests and visitors',
    ],
    image: HOTEL_IMAGES.hillsBarLounge,
  },
];

export const BANQUET_EVENT_TYPES = [
  'Family Celebration',
  'Wedding Reception',
  'Engagement / Ring Ceremony',
  'Birthday / Anniversary Gathering',
  'Community Gathering',
  'Business Meeting',
  'Corporate Conference / Training',
  'Other Event',
];

export const BANQUET_FEATURES = [
  {
    title: 'Indoor Air-Conditioned Hall',
    description: 'Climate-controlled indoor hall designed for year-round comfort regardless of weather.',
  },
  {
    title: 'Raised Stage Focal Point',
    description: 'Built-in raised stage suited for ceremonies, couple seating, keynote speakers, or presentations.',
  },
  {
    title: 'In-House Catering Support',
    description: 'Coordinate North Indian vegetarian, non-vegetarian, and Chinese meal arrangements directly with our kitchen team.',
  },
  {
    title: 'Adjacent Guest Accommodation',
    description: `Host visiting family members or corporate delegates across ${HOTEL_CONFIG.property.totalRooms} air-conditioned rooms under the same roof.`,
  },
  {
    title: 'On-Site Vehicle Parking',
    description: 'Convenient forecourt parking right off NH-75 at Auri More for arriving event guests.',
  },
  {
    title: 'Generator Power Backup',
    description: 'Uninterrupted lighting and hall essentials supported by on-site generator backup.',
  },
];

export const FACILITY_GROUPS = [
  {
    index: '01',
    title: 'Guest Rooms & Comfort',
    summary: `${HOTEL_CONFIG.property.totalRooms} air-conditioned rooms arranged across three floors for restful short and extended stays.`,
    items: [
      { name: 'Furnished AC Accommodation', detail: `${HOTEL_CONFIG.property.totalRooms} air-conditioned double rooms with fresh linens and attached bathrooms.` },
      { name: 'Seasonal Heating', detail: 'Seasonal room heaters arranged during cooler winter temperatures.' },
      { name: 'Attached Bathrooms', detail: 'Private en-suite bathrooms with hot and cold water supply and toiletries.' },
      { name: 'Daily Housekeeping', detail: 'Regular room care, linen refresh, and attentive cleanliness.' },
    ],
  },
  {
    index: '02',
    title: 'Dining, Cafe & Gatherings',
    summary: 'Food, beverage, and indoor event venues integrated directly within the hotel building.',
    items: [
      { name: 'Multicuisine Restaurant', detail: 'North Indian vegetarian, North Indian non-vegetarian, and Chinese cuisine.' },
      { name: 'Room Service', detail: 'In-room meal delivery accessible via bedside intercom telephone.' },
      { name: 'Platinum Cafe', detail: 'Ground-floor cafe frontage welcoming guests at the hotel portico.' },
      { name: 'Hills Bar & Lounge', detail: 'Indoor bar and lounge environment for relaxed evening gatherings.' },
      { name: 'Banquet & Conference Hall', detail: 'Indoor air-conditioned hall with raised stage for celebrations and meetings.' },
    ],
  },
  {
    index: '03',
    title: 'Building Infrastructure & Utilities',
    summary: 'Essential amenities designed for dependable comfort along the NH-75 corridor.',
    items: [
      { name: 'Guest Elevator', detail: 'Convenient lift access connecting all three guest floors.' },
      { name: 'Generator Backup', detail: 'Reliable on-site power backup supporting rooms and public spaces.' },
      { name: 'On-Site Vehicle Parking & Security', detail: 'Dedicated parking area and property security directly off NH-75.' },
      { name: 'Wi-Fi Connectivity', detail: 'Wireless internet access for business correspondence and browsing.' },
    ],
  },
  {
    index: '04',
    title: 'Reception & Guest Assistance',
    summary: 'Practical day-to-day support coordinated directly through our front desk team.',
    items: [
      { name: '24-Hour Front Desk Assistance', detail: 'Direct reception coordination for check-in, tariff enquiries, extra beds, and local guidance.' },
      { name: 'Laundry Service', detail: 'Garment care support ideal for corporate visitors and multi-day stays.' },
      { name: 'Travel Assistance', detail: 'Local transport guidance for railway station transfers and area visits.' },
      { name: 'Luggage Storage Assistance', detail: 'Helpful short-term luggage support coordinated with reception.' },
    ],
  },
];

export const NEARBY_LANDMARKS: LandmarkItem[] = [
  {
    id: 'police-station',
    name: 'Anpara Police Station',
    approximateDistance: 'Adjacent',
    category: 'Immediate Landmark',
    description: 'Located immediately beside the hotel at Auri More along NH-75, making the property easy to identify.',
  },
  {
    id: 'railway-station',
    name: 'Anpara Railway Station',
    approximateDistance: 'Approx. 1 km',
    category: 'Rail Connectivity',
    description: 'Short transfer from the station for arriving business travellers, project visitors, and families.',
  },
  {
    id: 'bus-stand',
    name: 'Anpara Bus Stand',
    approximateDistance: 'Approx. 2 km',
    category: 'Road Transit',
    description: 'Accessible along the NH-75 corridor connecting Sonbhadra, Renukoot, Singrauli, and regional routes.',
  },
  {
    id: 'anpara-market',
    name: 'Anpara Market',
    approximateDistance: 'Approx. 3 km',
    category: 'Commercial Area',
    description: 'Local shopping, banking, and daily conveniences within a brief drive from Auri More.',
  },
  {
    id: 'power-projects',
    name: 'Anpara, Bina & Shaktinagar Power Belt',
    approximateDistance: 'Regional corridor (approx.)',
    category: 'Industrial & Corporate',
    description: 'Convenient base along the NH-75 / Bina Road belt for engineers, contractors, and delegations visiting Anpara Thermal Power Station, Bina, and NTPC Shaktinagar installations.',
  },
];

export const EXTERNAL_TRUST_PROFILES = [
  {
    platform: 'Google Maps',
    badgeLabel: `Google Maps · ${HOTEL_CONFIG.externalDirectoryMetrics.googleMaps.rating} ★ · ${HOTEL_CONFIG.externalDirectoryMetrics.googleMaps.reviewsLabel}`,
    url: HOTEL_CONFIG.externalLinks.googleMapsProfile,
    description:
      `View the verified Auri More location pin, guest-submitted property photos, turn-by-turn directions, and ${HOTEL_CONFIG.externalDirectoryMetrics.googleMaps.reviewsLabel} directly on Google Maps.`,
    actionLabel: 'View on Google Maps',
  },
  {
    platform: 'Justdial',
    badgeLabel: `Justdial · ${HOTEL_CONFIG.externalDirectoryMetrics.justdial.rating} ★ local listing`,
    url: HOTEL_CONFIG.externalLinks.justdial,
    description:
      'Check local directory details, dining and banquet listings, and verified customer ratings attributed on Justdial.',
    actionLabel: 'View on Justdial',
  },
  {
    platform: 'Tripadvisor',
    badgeLabel: 'Tripadvisor · Traveller Profile',
    url: HOTEL_CONFIG.externalLinks.tripadvisor,
    description:
      'Read independent traveller impressions and Sonbhadra property listing details hosted on Tripadvisor.',
    actionLabel: 'View on Tripadvisor',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'location-exact',
    category: 'Location & Arrival',
    question: `Where is ${HOTEL_CONFIG.name} located in Anpara?`,
    answer:
      `${HOTEL_CONFIG.name} (also searched as ${HOTEL_CONFIG.alternateName}) is situated at ${HOTEL_CONFIG.address.full} (GPS Coordinates: ${HOTEL_CONFIG.coordinates.label}).`,
  },
  {
    id: 'distance-railway',
    category: 'Location & Arrival',
    question: 'How far is the hotel from Anpara Railway Station and Anpara Bus Stand?',
    answer:
      'Anpara Railway Station is approximately 1 km away, Anpara Bus Stand is approximately 2 km away, and Anpara Market is approximately 3 km away. All distances are approximate.',
  },
  {
    id: 'checkin-checkout',
    category: 'Booking & Policies',
    question: 'What are the standard check-in and check-out times?',
    answer:
      `Standard check-in time is ${HOTEL_CONFIG.property.checkInTime} and standard check-out time is ${HOTEL_CONFIG.property.checkOutTime}. ${HOTEL_CONFIG.property.earlyLatePolicy}.`,
  },
  {
    id: 'room-types',
    category: 'Accommodation',
    question: `What room category is available at ${HOTEL_CONFIG.name}?`,
    answer:
      `The hotel offers ${HOTEL_CONFIG.property.totalRooms} ${HOTEL_CONFIG.property.roomCategory}s spread across ${HOTEL_CONFIG.property.floors} elevator-served floors. Standard occupancy is ${HOTEL_CONFIG.property.standardOccupancy}, with an extra bed available on request.`,
  },
  {
    id: 'room-amenities',
    category: 'Accommodation',
    question: 'What facilities are included inside each guest room?',
    answer:
      'Each Furnished AC Double Room includes a double bed with fresh linens, air conditioning, seasonal room heater, attached bathroom with hot and cold water, toiletries, wardrobe, television, bedside telephone/intercom, bottled drinking water, Wi-Fi access, and room service support.',
  },
  {
    id: 'tariff-enquiry',
    category: 'Booking & Policies',
    question: 'How can I check current room availability and room tariff?',
    answer:
      `Room tariffs and live availability are confirmed directly by hotel reception. Submit an enquiry through our website to open a pre-filled WhatsApp message to ${HOTEL_CONFIG.contact.mobileDisplay}, or call our landline at ${HOTEL_CONFIG.contact.landlineDisplay}.`,
  },
  {
    id: 'whatsapp-booking-confirmation',
    category: 'Booking & Policies',
    question: 'Does submitting the online enquiry form immediately confirm my booking?',
    answer:
      'No. Submitting the form records your enquiry reference and prepares a formatted WhatsApp message for you to send to reception. Your reservation is confirmed only after our reception team verifies availability and shares tariff confirmation with you.',
  },
  {
    id: 'dining-options',
    category: 'Dining & Lounge',
    question: 'What dining and bar facilities are available on the property?',
    answer:
      'The property features an in-house multicuisine restaurant serving North Indian vegetarian (including popular paneer dishes), North Indian non-vegetarian, and Chinese cuisine, along with room service, ground-floor Platinum Cafe frontage, and Hills Bar & Lounge.',
  },
  {
    id: 'banquet-events',
    category: 'Banquet & Events',
    question: 'Does the hotel have a banquet and conference hall for events?',
    answer:
      `Yes. ${HOTEL_CONFIG.name} has an indoor air-conditioned banquet and conference hall with a raised stage suitable for family celebrations, receptions, community gatherings, and business meetings. Contact reception with your event date and expected guest count for details.`,
  },
  {
    id: 'power-belt-corporate',
    category: 'Location & Arrival',
    question: 'Is the hotel suitable for corporate visits to Anpara, Bina, or Shaktinagar?',
    answer:
      'Yes. Positioned on the NH-75 / Bina Road corridor at Auri More with 24-hour front desk assistance, Wi-Fi, laundry service, on-site parking, and in-house dining, the hotel frequently hosts engineers and visiting project delegations.',
  },
  {
    id: 'parking-elevator',
    category: 'Location & Arrival',
    question: 'Are on-site parking, security, an elevator, and power backup available?',
    answer:
      'Yes. The hotel provides on-site vehicle parking, property security, a guest elevator serving all three floors, generator backup, Wi-Fi, laundry service, daily housekeeping, travel assistance, and luggage storage assistance.',
  },
];
