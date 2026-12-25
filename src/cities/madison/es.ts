// Madison in Spanish: each place's own words, by id, and the names of the parts of town. The phrases the app says
// around them are in src/i18n/es.ts. A place missing here is shown in English (tests/i18n.test.ts lists them).
// Written for Spanish speakers in Madison: plain, warm, tú. Names of places, streets and teams stay as they are.

import type { PlaceWords } from '../../core/types';
import { CENTRAL } from './es/central';
import { CORE } from './es/core';
import { NORTH_EAST } from './es/north-east';
import { SOUTH } from './es/south';
import { WEST } from './es/west';

/** The parts of town, as the cards name them. A name that is a name (Atwood, Monroe Street) needs no entry. */
export const hoods: Record<string, string> = {
  Downtown: 'Centro',
  Campus: 'Campus',
  'North Side': 'Lado norte',
  'South Side': 'Lado sur',
  'East Side': 'Lado este',
  'West Side': 'Lado oeste',
  'Far West': 'Extremo oeste',
  'Far East Side': 'Extremo este',
  'Near West': 'Oeste cercano',
  'Town of Middleton': 'Municipio de Middleton',
  // And the flyover's words (`flyover` in shape.ts) that aren't only names.
  'The Capitol': 'El Capitolio',
  'The view from Bascom Hill': 'La vista desde Bascom Hill',
  'Across Lake Monona': 'Al otro lado del lago Monona',
  'From the air': 'Desde el aire',
  'On the Yahara': 'A orillas del Yahara',
};

export const words: Record<string, PlaceWords> = { ...CORE, ...CENTRAL, ...WEST, ...NORTH_EAST, ...SOUTH };
