// After `vite build`: write the pages a search engine reads into dist/ (see
// src/site/pages.ts). Run by `npm run build`, so every deploy, and so every
// morning with the day's events.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { city, places } from '../src/cities/madison';
import { loadEvents } from '../src/core/events';
import { startOfDay } from '../src/core/time';
import { GUIDE, guidePage, homeStatic, sitemap } from '../src/site/pages';
import type { Option } from '../src/core/types';

const dist = new URL('../dist/', import.meta.url);
const now = Date.now();

// The events the build shipped. Missing or stale, the pages go without them.
let events: Option[] = [];
try {
  events = loadEvents(JSON.parse(readFileSync(new URL('events.json', dist), 'utf8')), startOfDay(now, city.tz));
} catch {
  console.warn('pages: no events.json in dist; the pages go without the day’s events');
}

const day = { places, events, now, tz: city.tz, city: city.name };

const indexUrl = new URL('index.html', dist);
const index = readFileSync(indexUrl, 'utf8');
const slot = '<div id="app"></div>';
if (!index.includes(slot)) throw new Error(`pages: ${slot} not found in dist/index.html`);
writeFileSync(indexUrl, index.replace(slot, `<div id="app">${homeStatic(day)}</div>`));

mkdirSync(new URL(GUIDE, dist), { recursive: true });
writeFileSync(new URL(GUIDE + 'index.html', dist), guidePage(day));
writeFileSync(new URL('sitemap.xml', dist), sitemap(now, city.tz));
console.log(`pages: ${GUIDE} (${places.length} places, ${events.length} events), sitemap.xml, the day in index.html`);
