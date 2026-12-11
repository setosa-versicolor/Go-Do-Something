// After `vite build`: write the pages a search engine reads into dist/ (see
// src/site/pages.ts). Run by `npm run build`, so every deploy, and so every
// morning with the day's events.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as madison from '../src/cities/madison';
import { langInfo, setLang } from '../src/core/i18n';
import { loadLanguage } from '../src/i18n/load';
import { loadEvents } from '../src/core/events';
import { startOfDay } from '../src/core/time';
import { KP_URL, parseKp } from '../src/core/live';
import { fetchJson } from '../src/core/net';
import { SKY, appShell, guideAt, guidePage, homeStatic, manifest, sitemap, skyAt } from '../src/site/pages';
import { auroraPage, meteorPage, sunsetPage } from '../src/site/sky';
import type { Option } from '../src/core/types';

const dist = new URL('../dist/', import.meta.url);
const now = Date.now();
const { city } = madison;

const indexUrl = new URL('index.html', dist);
// As Vite wrote it, before this script puts the day in: each language's page starts from it.
const index = readFileSync(indexUrl, 'utf8');
const slot = '<div id="app"></div>';
if (!index.includes(slot)) throw new Error(`pages: ${slot} not found in dist/index.html`);
const baseManifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', dist), 'utf8')) as Record<string, unknown>;
// The sky pages. NOAA's forecast is asked for once; without it the northern lights page says so.
const kp = await fetchJson(KP_URL, parseKp, 15000);
const pages = { 'meteor-showers/': meteorPage, 'northern-lights/': auroraPage, 'sunsets/': sunsetPage };

/** Every page in one language, under its home (dist/ for English, dist/es/ for Spanish). */
function writeLanguage(): string {
  const home = new URL(langInfo().path, dist);
  const write = (path: string, html: string) => {
    mkdirSync(new URL(path, home), { recursive: true });
    writeFileSync(new URL(path + 'index.html', home), html);
  };
  // Read now, not at the top: the places are in the language's words once it's loaded.
  const places = madison.places;
  // The events the build shipped. Missing or stale, the pages go without them.
  let events: Option[] = [];
  try {
    events = loadEvents(JSON.parse(readFileSync(new URL('events.json', dist), 'utf8')), startOfDay(now, city.tz));
  } catch {
    console.warn('pages: no events.json in dist; the pages go without the day’s events');
  }
  const day = { places, events, now, tz: city.tz, city: city.name };
  write('', appShell(index).replace(slot, `<div id="app">${homeStatic(day)}</div>`));
  if (langInfo().path) writeFileSync(new URL('manifest.webmanifest', home), manifest(baseManifest));
  write(guideAt(), guidePage(day));
  const sky = { places, now, tz: city.tz, city: city.name, center: city.center, centerName: city.centerName, kp };
  for (const x of SKY) write(skyAt(x), pages[x.path](sky));
  return `${langInfo().path || '/'}: the app's page, ${guideAt()} (${places.length} places, ${events.length} events), ${SKY.map(skyAt).join(', ')}`;
}

const said = [writeLanguage()];
await loadLanguage('es');
said.push(writeLanguage());
setLang('en');

writeFileSync(new URL('sitemap.xml', dist), sitemap(now, city.tz));
console.log(`pages: ${said.join('; ')} (Kp ${kp ? 'forecast' : 'unavailable'}), sitemap.xml`);
