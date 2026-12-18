import type { AdminTabKey } from './rbac';

export type CmsPageSlug =
  | 'settings'
  | 'home'
  | 'about'
  | 'accommodation'
  | 'dining'
  | 'platinum-cafe'
  | 'hills-bar-lounge'
  | 'facilities'
  | 'banquet'
  | 'gallery'
  | 'location'
  | 'contact'
  | 'faq'
  | 'reviews-trust'
  | 'seo';

export type PmsSubViewSlug =
  | 'rooms'
  | 'bookings'
  | 'guests'
  | 'check-in'
  | 'check-out'
  | 'payments'
  | 'housekeeping'
  | 'reports';

export interface AdminSubRouteItem<T extends string> {
  slug: T;
  label: string;
  path: string;
}

export const CMS_NAV_ITEMS: AdminSubRouteItem<CmsPageSlug>[] = [
  { slug: 'settings', label: 'Global Settings', path: '/admin/cms/settings' },
  { slug: 'home', label: 'Home', path: '/admin/cms/home' },
  { slug: 'about', label: 'About', path: '/admin/cms/about' },
  { slug: 'accommodation', label: 'Accommodation', path: '/admin/cms/accommodation' },
  { slug: 'dining', label: 'Dining', path: '/admin/cms/dining' },
  { slug: 'platinum-cafe', label: 'Platinum Cafe', path: '/admin/cms/platinum-cafe' },
  { slug: 'hills-bar-lounge', label: 'Hills Bar & Lounge', path: '/admin/cms/hills-bar-lounge' },
  { slug: 'facilities', label: 'Facilities', path: '/admin/cms/facilities' },
  { slug: 'banquet', label: 'Banquet & Events', path: '/admin/cms/banquet' },
  { slug: 'gallery', label: 'Gallery', path: '/admin/cms/gallery' },
  { slug: 'location', label: 'Location', path: '/admin/cms/location' },
  { slug: 'contact', label: 'Contact', path: '/admin/cms/contact' },
  { slug: 'faq', label: 'FAQ', path: '/admin/cms/faq' },
  { slug: 'reviews-trust', label: 'Reviews & Trust', path: '/admin/cms/reviews-trust' },
  { slug: 'seo', label: 'SEO Settings', path: '/admin/cms/seo' },
];

export const PMS_NAV_ITEMS: AdminSubRouteItem<PmsSubViewSlug>[] = [
  { slug: 'rooms', label: 'Room Board', path: '/admin/pms/rooms' },
  { slug: 'bookings', label: 'Bookings', path: '/admin/pms/bookings' },
  { slug: 'guests', label: 'Guests', path: '/admin/pms/guests' },
  { slug: 'check-in', label: 'Check-In', path: '/admin/pms/check-in' },
  { slug: 'check-out', label: 'Check-Out', path: '/admin/pms/check-out' },
  { slug: 'payments', label: 'Payments & Folios', path: '/admin/pms/payments' },
  { slug: 'housekeeping', label: 'Housekeeping', path: '/admin/pms/housekeeping' },
  { slug: 'reports', label: 'Reports', path: '/admin/pms/reports' },
];

export interface ParsedAdminRoute {
  requestedTab: AdminTabKey | null;
  cmsPageSlug: CmsPageSlug;
  pmsSubViewSlug: PmsSubViewSlug;
  unrecognizedSlug: string | null;
}

const VALID_CMS_SLUGS = new Set<string>(CMS_NAV_ITEMS.map((item) => item.slug));
const VALID_PMS_SLUGS = new Set<string>(PMS_NAV_ITEMS.map((item) => item.slug));

export function parseAdminRoute(pathname: string): ParsedAdminRoute {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === '/admin') {
    return {
      requestedTab: null,
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: null,
    };
  }

  const segments = clean.replace(/^\/admin\//, '').split('/').filter(Boolean);
  const top = (segments[0] || '').toLowerCase();
  const sub = (segments[1] || '').toLowerCase();

  if (!top) {
    return {
      requestedTab: null,
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: null,
    };
  }

  if (top === 'overview') {
    return {
      requestedTab: 'overview',
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: sub ? `${top}/${sub}` : null,
    };
  }

  if (top === 'settings') {
    return {
      requestedTab: 'cms',
      cmsPageSlug: 'settings',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: null,
    };
  }

  if (top === 'cms') {
    if (!sub) {
      return {
        requestedTab: 'cms',
        cmsPageSlug: 'settings',
        pmsSubViewSlug: 'rooms',
        unrecognizedSlug: null,
      };
    }
    if (VALID_CMS_SLUGS.has(sub)) {
      return {
        requestedTab: 'cms',
        cmsPageSlug: sub as CmsPageSlug,
        pmsSubViewSlug: 'rooms',
        unrecognizedSlug: null,
      };
    }
    return {
      requestedTab: 'cms',
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: `${top}/${sub}`,
    };
  }

  if (top === 'media' || top === 'gallery') {
    return {
      requestedTab: 'media',
      cmsPageSlug: 'gallery',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: sub ? `${top}/${sub}` : null,
    };
  }

  if (top === 'events') {
    return {
      requestedTab: 'events',
      cmsPageSlug: 'banquet',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: sub ? `${top}/${sub}` : null,
    };
  }

  if (top === 'enquiries') {
    return {
      requestedTab: 'enquiries',
      cmsPageSlug: 'contact',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: sub ? `${top}/${sub}` : null,
    };
  }

  if (top === 'pms' || top === 'rooms' || top === 'bookings') {
    if (!sub) {
      return {
        requestedTab: 'pms',
        cmsPageSlug: 'home',
        pmsSubViewSlug: top === 'bookings' ? 'bookings' : 'rooms',
        unrecognizedSlug: null,
      };
    }
    if (VALID_PMS_SLUGS.has(sub)) {
      return {
        requestedTab: 'pms',
        cmsPageSlug: 'home',
        pmsSubViewSlug: sub as PmsSubViewSlug,
        unrecognizedSlug: null,
      };
    }
    return {
      requestedTab: 'pms',
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: `${top}/${sub}`,
    };
  }

  if (top === 'staff' || top === 'roles') {
    return {
      requestedTab: 'staff',
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: sub ? `${top}/${sub}` : null,
    };
  }

  if (top === 'audit') {
    return {
      requestedTab: 'audit',
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: sub ? `${top}/${sub}` : null,
    };
  }

  if (top === 'system') {
    return {
      requestedTab: 'system',
      cmsPageSlug: 'home',
      pmsSubViewSlug: 'rooms',
      unrecognizedSlug: sub ? `${top}/${sub}` : null,
    };
  }

  return {
    requestedTab: null,
    cmsPageSlug: 'home',
    pmsSubViewSlug: 'rooms',
    unrecognizedSlug: segments.join('/'),
  };
}
