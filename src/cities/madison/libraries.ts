// The libraries whose calendars we read, by the name each calendar gives them. Kept apart from venues.ts: a branch
// that is only here takes its events from the library's own calendar, not from a city-wide one that may have the
// day or the hour wrong. Coordinates from OpenStreetMap, December 2026.

import type { Branches } from '../../core/sources';

export const LIBRARIES: Branches = {
  'Alicia Ashman Library': { lat: 43.0757, lng: -89.5187, hood: 'Far West' },
  'Central Library': { lat: 43.0745, lng: -89.388, hood: 'Downtown' },
  'Goodman South Madison Library': { lat: 43.0413, lng: -89.3944, hood: 'South Side' },
  'Hawthorne Library': { lat: 43.1018, lng: -89.3473, hood: 'East Side' },
  'Imagination Center Library': { lat: 43.124, lng: -89.3169, hood: 'East Side' },
  'Lakeview Library': { lat: 43.1296, lng: -89.3637, hood: 'North Side' },
  'Meadowridge Library': { lat: 43.032, lng: -89.4781, hood: 'West Side' },
  'Monroe Street Library': { lat: 43.0659, lng: -89.4152, hood: 'Monroe Street' },
  'Pinney Library': { lat: 43.0842, lng: -89.3182, hood: 'East Side' },
  'Sequoya Library': { lat: 43.0536, lng: -89.4501, hood: 'West Side' },
  'Sun Prairie Public Library': { lat: 43.1758, lng: -89.2353, hood: 'Sun Prairie' },
  'Verona Public Library': { lat: 42.9974, lng: -89.528, hood: 'Verona' },
};
