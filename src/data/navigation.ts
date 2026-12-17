export interface NavLinkItem {
  label: string;
  path: string;
  children?: {
    label: string;
    path: string;
    description: string;
  }[];
}

export const PRIMARY_NAVIGATION: NavLinkItem[] = [
  { label: 'Home', path: '/' },
  { label: 'About', path: '/about' },
  { label: 'Accommodation', path: '/accommodation' },
  { label: 'Dining', path: '/dining' },
  {
    label: 'Experiences',
    path: '/facilities',
    children: [
      {
        label: 'Banquet & Events',
        path: '/banquet',
        description: 'Indoor air-conditioned hall with raised stage',
      },
      {
        label: 'Facilities & Services',
        path: '/facilities',
        description: 'Guest elevator, generator backup, parking & assistance',
      },
      {
        label: 'Guest FAQ',
        path: '/faq',
        description: 'Check-in times, room details, dining & directions',
      },
    ],
  },
  { label: 'Gallery', path: '/gallery' },
  { label: 'Location', path: '/location' },
  { label: 'Contact', path: '/contact' },
];

export const FOOTER_DISCOVER_LINKS = [
  { label: 'Home', path: '/' },
  { label: 'About the Hotel', path: '/about' },
  { label: 'Accommodation', path: '/accommodation' },
  { label: 'Dining & Lounge', path: '/dining' },
  { label: 'Photo Gallery', path: '/gallery' },
];

export const FOOTER_SERVICES_LINKS = [
  { label: 'Banquet & Events', path: '/banquet' },
  { label: 'Facilities & Services', path: '/facilities' },
  { label: 'Location & Directions', path: '/location' },
  { label: 'Frequently Asked Questions', path: '/faq' },
  { label: 'Enquiries & Contact', path: '/contact' },
];
