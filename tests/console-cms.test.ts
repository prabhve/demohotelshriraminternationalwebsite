import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CMS_NAV_ITEMS,
  PMS_NAV_ITEMS,
  parseAdminRoute,
} from '../src/utils/adminRoutes.js';
import { getRolePermissions } from '../src/utils/rbac.js';
import { validateCmsSectionInput } from '../src/services/dbValidation.js';

test('Admin console navigation parses all 9 top-level routes, 15 CMS pages, and 8 PMS views', () => {
  assert.deepEqual(parseAdminRoute('/admin'), {
    requestedTab: null,
    cmsPageSlug: 'home',
    pmsSubViewSlug: 'rooms',
    unrecognizedSlug: null,
  });

  assert.equal(parseAdminRoute('/admin/overview').requestedTab, 'overview');
  assert.equal(parseAdminRoute('/admin/media').requestedTab, 'media');
  assert.equal(parseAdminRoute('/admin/events').requestedTab, 'events');
  assert.equal(parseAdminRoute('/admin/enquiries').requestedTab, 'enquiries');
  assert.equal(parseAdminRoute('/admin/staff').requestedTab, 'staff');
  assert.equal(parseAdminRoute('/admin/audit').requestedTab, 'audit');
  assert.equal(parseAdminRoute('/admin/system').requestedTab, 'system');

  // All 15 CMS sub-routes resolve cleanly with zero dead links
  assert.equal(CMS_NAV_ITEMS.length, 15);
  for (const item of CMS_NAV_ITEMS) {
    const parsed = parseAdminRoute(item.path);
    assert.equal(parsed.requestedTab, 'cms', `Failed requestedTab for ${item.path}`);
    assert.equal(parsed.cmsPageSlug, item.slug, `Failed cmsPageSlug for ${item.path}`);
    assert.equal(parsed.unrecognizedSlug, null, `Unexpected unrecognizedSlug for ${item.path}`);
  }

  // All 8 PMS sub-routes resolve cleanly
  assert.equal(PMS_NAV_ITEMS.length, 8);
  for (const item of PMS_NAV_ITEMS) {
    const parsed = parseAdminRoute(item.path);
    assert.equal(parsed.requestedTab, 'pms', `Failed requestedTab for ${item.path}`);
    assert.equal(parsed.pmsSubViewSlug, item.slug, `Failed pmsSubViewSlug for ${item.path}`);
    assert.equal(parsed.unrecognizedSlug, null, `Unexpected unrecognizedSlug for ${item.path}`);
  }

  // Unrecognized sub-routes are flagged rather than silently failing
  const unknownCms = parseAdminRoute('/admin/cms/non-existent');
  assert.equal(unknownCms.requestedTab, 'cms');
  assert.equal(unknownCms.unrecognizedSlug, 'cms/non-existent');

  const unknownPms = parseAdminRoute('/admin/pms/invalid-view');
  assert.equal(unknownPms.requestedTab, 'pms');
  assert.equal(unknownPms.unrecognizedSlug, 'pms/invalid-view');

  const unknownTop = parseAdminRoute('/admin/unknown-tab');
  assert.equal(unknownTop.requestedTab, null);
  assert.equal(unknownTop.unrecognizedSlug, 'unknown-tab');
});

test('Console RBAC tab visibility matches the 9-module architecture per role', () => {
  assert.deepEqual(getRolePermissions('owner').allowedTabs, [
    'overview',
    'cms',
    'media',
    'events',
    'enquiries',
    'pms',
    'staff',
    'audit',
    'system',
  ]);
  assert.deepEqual(getRolePermissions('manager').allowedTabs, [
    'overview',
    'cms',
    'media',
    'events',
    'enquiries',
    'pms',
    'audit',
  ]);
  assert.deepEqual(getRolePermissions('reception').allowedTabs, ['overview', 'enquiries', 'pms']);
  assert.deepEqual(getRolePermissions('housekeeping').allowedTabs, ['overview', 'pms']);
  assert.deepEqual(getRolePermissions('editor').allowedTabs, [
    'overview',
    'cms',
    'media',
    'events',
  ]);
});

test('validateCmsSectionInput accepts all page-wise CMS schemas and strips undefined fields', () => {
  const uid = 'uid-owner-123';

  const samplePayloads: Record<string, unknown> = {
    accommodationContent: {
      badgeLabel: 'Primary Room Category · 40 Rooms',
      roomCategoryTitle: 'Furnished AC Double Room',
      roomDescription: 'Comfortable room description',
      occupancySummary: 'Occupancy: 1–2 adults',
      extraBedNote: 'Extra bed on request',
      tariffLabel: 'Enquire for Current Tariff',
      roomImageSrc: undefined,
      primaryCtaLabel: 'Enquire About This Room',
      primaryCtaPath: '/contact?type=room#enquiry-desk',
      explorerKicker: 'Interactive Amenity Explorer',
      explorerHeadline: 'Complete In-Room Features',
    },
    diningContent: {
      showcaseKicker: 'Three Venues',
      showcaseHeadline: 'Explore On-Site Dining',
      cuisineTitle: 'Multicuisine Meals',
      cuisineSubtitle: '01. Kitchen',
      cuisineDescription: 'Prepared fresh.',
      cuisines: [{ name: 'North Indian Veg', note: 'Fresh dishes.' }],
      roomServiceBadge: 'Room Service Available',
      roomServiceNote: 'Send enquiry.',
      enquiryKicker: 'Coordination',
      enquiryHeadline: 'Menu & Dining Enquiry',
      enquiryDescription: 'Share venue preferences.',
    },
    galleryConfig: {
      visibleCategories: ['Exterior', 'Guest Room', 'Platinum Cafe'],
      showFeaturedFirst: true,
      showMediaCount: true,
    },
    locationContent: {
      lat: 24.205,
      lng: 82.775,
      gpsLabel: '24.2050° N, 82.7750° E',
      defaultZoom: 16,
      mapTitle: 'Hotel Shri Ram International Map',
      displayAddress: 'Auri More, Near Police Station, NH-75, Anpara',
      googleMapsProfileUrl: 'https://maps.google.com/',
      googleMapsDirectionsUrl: 'https://maps.google.com/',
      transitCardTitle: 'Arriving by Train?',
      transitCardDescription: '1 km from Anpara Railway Station.',
      arrivalWhatsappPrompt: 'Directions please.',
    },
    contactContent: {
      formSectionKicker: 'Reception Enquiry Form',
      formSectionTitle: 'Submit an Enquiry',
      formIntro: 'Logged securely for reception.',
      tariffNote: 'Tariffs confirmed directly by reception.',
      confirmationGuidance: 'Confirmed by phone or WhatsApp.',
    },
    faqConfig: {
      visibleCategories: ['Accommodation', 'Booking & Policies'],
      escalationTitle: 'Need Help?',
      escalationDescription: 'Call reception.',
      escalationCtaLabel: 'Contact Reception',
      escalationCtaPath: '/contact#enquiry-desk',
    },
    trustConfig: {
      visible: true,
      kicker: 'Independent Traveller Listings',
      headline: 'Verified External Profiles',
      description: 'Third-party profiles.',
      googleMapsRating: '4.1',
      googleMapsReviewsLabel: '620+ reviews',
      justdialRating: '4.2',
    },
    homeSections: [
      { id: 'highlights', label: 'Quick Highlights Strip', visible: true, order: 0 },
      { id: 'facilities', label: 'Facilities Highlights', visible: true, order: 1 },
      { id: 'footerCta', label: 'Reception CTA Banner', visible: true, order: 2 },
    ],
    routeSeo: {
      '/': {
        path: '/',
        title: 'Hotel Shri Ram International, Anpara',
        description: '40 AC rooms on NH-75',
        canonicalUrl: 'https://demohotelshriraminternationalwebsit.vercel.app/',
        ogTitle: 'Hotel Shri Ram International OG',
        ogDescription: 'OG desc',
        ogImage: '/assets/hotel/exterior/hotel-facade-banner.jpg',
        ogImageAlt: 'Hotel exterior',
        breadcrumbs: [{ name: 'Home', path: '/' }],
        schemaType: 'Hotel',
      },
    },
  };

  for (const [sectionKey, payload] of Object.entries(samplePayloads)) {
    const validated = validateCmsSectionInput(sectionKey, payload, uid, 3);
    assert.equal(validated.sectionKey, sectionKey);
    assert.equal(validated.version, 3);
    assert.equal(validated.updatedBy, uid);
    if (sectionKey === 'accommodationContent') {
      assert.equal('roomImageSrc' in validated.payload, false);
    }
    if (sectionKey === 'homeSections') {
      assert.ok(Array.isArray((validated.payload as { items?: unknown[] }).items));
    }
  }
});
