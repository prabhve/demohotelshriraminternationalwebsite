import hotelProfile from '../data/hotelProfile.json';

export const HOTEL_CONFIG = {
  ...hotelProfile,
  property: {
    ...hotelProfile.property,
    roomCategory: 'Furnished AC Double Room' as const,
  },
} as const;
