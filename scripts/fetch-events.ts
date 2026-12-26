// The events process. Run every morning by the deploy workflow, and by hand
// with `npm run events` (add --dry to see what would be kept without writing,
// and --venues to list the venues whose listings were dropped as unknown).
//
//   fetch each calendar → parse (src/core/sources.ts) → judge each listing
//   (src/core/events.ts) → drop duplicates → write public/events.json
//
// A calendar that fails is skipped and reported; the rest still publish. If
// every calendar fails the old file is left alone and the script exits
// non-zero. The app ignores a file more than four days old.

import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { city, libraries, venues } from '../src/cities/madison';
import { clean, dedupe, judge, markOneOffs, SOURCES, type EventFile, type RawEvent } from '../src/core/events';
import { miles } from '../src/core/geo';
import { parksWords, parseCinematheque, parseDaneBuyLocal, parseIsthmus, libraryWords, parseMadisonLibrary, stillForChildren, parseParks, parseTribe, parseUw, parseWilly } from '../src/core/sources';
import { DAY } from '../src/core/time';
import type { Option } from '../src/core/types';

const now = Date.now();
const HORIZON = 8 * DAY;
/** How far ahead we read, to tell a one-off from a run or a weekly night. Nothing past HORIZON is published. */
const LOOKAHEAD = 15 * DAY;
/** Everything the calendars showed, published or not. */
const everything: RawEvent[] = [];
const dry = process.argv.includes('--dry');
/** --venues: list the venues we dropped listings for, busiest first, so the next ones to add are obvious. */
const listVenues = process.argv.includes('--venues');
/** --raw <file>: also write every listing as the calendars gave it, before any judging, for the tagging report and for labelling. */
const rawOut = process.argv.includes('--raw') ? process.argv[process.argv.indexOf('--raw') + 1] : undefined;
const strangers = new Map<string, { n: number; sample: string; url: string }>();

const NAME = 'do-something-madison events fetcher';

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': NAME }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

/**
 * The same request made with curl, under the same name. Two sites' web hosts put a "prove you're human" page in front
 * of Node's fetch and not of curl: Dane Buy Local's, and the Aldo Leopold Nature Center's (only on the machines the
 * morning job runs on). Neither site publishes any terms of use, and each one's robots.txt allows the address we read
 * (checked December 26, 2026; look again before using this for any other site).
 */
async function getWithCurl(url: string): Promise<string> {
  const { stdout } = await promisify(execFile)('curl', ['-fsSL', '--max-time', '20', '-A', NAME, url], { maxBuffer: 32 * 1024 * 1024 });
  return stdout;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getPatiently(url: string, get_ = get): Promise<string> {
  await pause(200);
  try {
    return await get_(url);
  } catch {
    await pause(4000);
    return get_(url);
  }
}

/** "2027-01-14", for the calendars that take a last day. */
const isoDay = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);

/** The Madison library's branches, as their pages are named. */
const MADISON_BRANCHES = ['Alicia Ashman Library', 'Central Library', 'Goodman South Madison Library', 'Hawthorne Library', 'Imagination Center', 'Lakeview Library', 'Meadowridge Library', 'Monroe Street Library', 'Pinney Library', 'Sequoya Library'];

/** Everything on an Events Calendar site up to the lookahead, fifty to a page, as far apart as its robots.txt asks (`gap`). */
async function tribe(site: string, gap = 1000, get_ = get): Promise<{ events: unknown[] }> {
  const events: { id?: number }[] = [];
  const seen = new Set<number | undefined>();
  for (let page = 1; page <= 4; page++) {
    if (page > 1) await pause(gap);
    const json = JSON.parse(await getPatiently(`${site}/wp-json/tribe/events/v1/events?per_page=50&start_date=now&end_date=${isoDay(now + LOOKAHEAD)}&page=${page}`, get_)) as { events?: { id?: number }[]; total_pages?: number };
    // Visit Middleton gives its first page whichever page is asked for.
    const fresh = (json.events ?? []).filter((e) => !seen.has(e.id));
    for (const e of fresh) seen.add(e.id);
    events.push(...fresh);
    if (fresh.length === 0 || page >= (json.total_pages ?? 1)) break;
  }
  return { events };
}

// Order matters: when two calendars list the same show, the earlier one is kept.
const sources: Record<keyof typeof SOURCES, () => Promise<RawEvent[]>> = {
  /** Paged, soonest first; stop once we're past the horizon. */
  async isthmus() {
    const out: RawEvent[] = [];
    const seen = new Set<string>();
    for (let page = 1; page <= 36; page++) {
      // Three dozen pages is a lot to ask of one site in one go: ask gently, try a failed page once more,
      // and if it still fails, keep the days we already have and go without the rest.
      let xml: string;
      try {
        xml = await getPatiently(`https://isthmus.com/search/event/calendar-of-events/index.rss?page=${page}`);
      } catch (err) {
        if (page === 1) throw err;
        console.error(`Isthmus: stopped at page ${page} (${(err as Error).message}); keeping the ${out.length} listings already read`);
        break;
      }
      const fresh = parseIsthmus(xml, city.tz).filter((e) => !seen.has(e.url));
      for (const e of fresh) seen.add(e.url);
      out.push(...fresh);
      if (fresh.length === 0 || Math.max(...fresh.map((e) => e.start)) > now + LOOKAHEAD) break;
    }
    return out;
  },
  /**
   * The whole campus calendar, soonest first, twenty to a page, until we're past the lookahead. It carries the
   * Wisconsin Union's films and concerts, the Badgers' home games, exhibitions and talks; seminars and the like
   * are dropped as filler. (Reading only the arts tags, as we did, missed the games and most of the rest.)
   */
  async uw() {
    const out: RawEvent[] = [];
    for (let page = 1; page <= 40; page++) {
      const json: unknown = JSON.parse(await getPatiently(`https://today.wisc.edu/events.json?page=${page}`));
      if (!Array.isArray(json) || json.length === 0) break;
      out.push(...parseUw(json));
      const last = Math.max(...json.map((e: { startDateUnix?: number }) => (e.startDateUnix ?? 0) * 1000));
      if (last > now + LOOKAHEAD) break;
    }
    return out;
  },
  /** The museum's own programs. All at the museum, all for kids, all included with admission. */
  async mcm() {
    const json = JSON.parse(await get('https://madisonchildrensmuseum.org/wp-json/tribe/events/v1/events?per_page=50&start_date=now'));
    return parseTribe(json, 'mcm', {
      venue: "Madison Children's Museum",
      preset: { label: 'Kids’ program', category: 'play', moods: { kids: 1, cozy: 0.6 }, kids: 2, price: 2 },
    });
  },
  /**
   * The nature center's own programs: walks, hikes, concerts and talks, judged like any listing but for filler
   * words in the descriptions. Everything is at its Monona campus, so the place comes with it.
   */
  async alnc() {
    const json = JSON.parse(await getWithCurl('https://aldoleopoldnaturecenter.org/wp-json/tribe/events/v1/events?per_page=50&start_date=now'));
    return parseTribe(json, 'alnc', {
      venue: 'Aldo Leopold Nature Center', lat: 43.0545, lng: -89.3209, hood: 'Monona', placeId: 'aldo-leopold-nature-center',
    });
  },
  /**
   * UW Cinematheque. Its list of films has no dates, only the day each was posted, so we open each film posted in the
   * last five months (a season's worth, sixty at most), unhurried. If it stops answering, keep what we have.
   */
  async cinematheque() {
    const list = JSON.parse(await get('https://cinema.wisc.edu/wp-json/wp/v2/ajde_events?per_page=100&_fields=date,link')) as { date: string; link: string }[];
    const season = list.filter((f) => Date.parse(f.date) > now - 150 * DAY && /^https:\/\/cinema\.wisc\.edu\/events\//.test(f.link));
    const out: RawEvent[] = [];
    for (const [i, film] of season.entries()) {
      try {
        out.push(...parseCinematheque(await getPatiently(film.link), film.link));
      } catch (err) {
        if (i === 0) throw err;
        console.error(`Cinematheque: stopped at film ${i + 1} of ${season.length} (${(err as Error).message})`);
        break;
      }
    }
    return out;
  },
  /** Skating nights, candlelight walks, movies in the park. The list has no words about them, so the ones coming up get theirs from their own page. */
  async parks() {
    const events = parseParks(await get('https://www.cityofmadison.com/parks/events'), 'Madison, WI');
    for (const e of events.filter((x) => x.start < now + HORIZON)) {
      await pause(2000);
      e.description = await get(e.url).then(parksWords, () => '');
    }
    return events;
  },
  async groundswell() {
    return parseTribe(await tribe('https://groundswellconservancy.org', 10_000), 'groundswell', { own: true });
  },
  async willy() {
    return parseWilly(await tribe('https://www.willystreet.coop'));
  },
  async danebuylocal() {
    return parseDaneBuyLocal(await tribe('https://danebuylocal.com', 1000, getWithCurl));
  },
  async middleton() {
    return parseTribe(await tribe('https://visitmiddleton.com', 10_000), 'middleton', { own: true });
  },
  /**
   * Children's and family programs at the city's libraries: each branch's own page, then the page of each program we
   * would show, for what it is about. One at a time, two seconds apart: asked for several at once, the site turns us
   * away. Its robots.txt asks that no address with a "?" be opened, so not the event search, which pages with one.
   */
  async mpl() {
    const site = 'https://www.madisonpubliclibrary.org';
    const out: RawEvent[] = [];
    let failed = 0;
    for (const branch of MADISON_BRANCHES) {
      await pause(2000);
      try {
        out.push(...parseMadisonLibrary(await getPatiently(`${site}/locations/${branch.toLowerCase().replaceAll(' ', '-')}`), /library/i.test(branch) ? branch : `${branch} Library`, libraries));
      } catch (err) {
        console.error(`Madison Public Library: no answer for ${branch} (${(err as Error).message})`);
        if (++failed === 3) break;
      }
    }
    if (failed === 3 && out.length === 0) throw new Error('no branch answered');
    const soon = out.filter((e) => e.start >= now && e.start < now + LOOKAHEAD);
    for (const e of soon) {
      await pause(2000);
      e.description = await get(e.url).then(libraryWords, () => '');
    }
    return soon.filter(stillForChildren);
  },
};

const WORTH_FINDING = /\b(fair|festival|fest|parade|block party|street (party|dance)|market|fireworks|5k|fun run|concerts? (on|in) the)\b/i;

/** The neighbourhood of the nearest venue we know, if one is near. */
function hoodOf(at: { lat: number; lng: number }): string | undefined {
  const near = venues.map((v) => ({ v, d: miles(v, at) })).sort((a, b) => a.d - b.d)[0];
  return near && near.d < 0.6 ? near.v.hood : undefined;
}

type Where = { lat: number; lng: number; hood: string } | null;
const looked = new Map<string, Where>();

/** Where a street address is, by the US Census Bureau's public geocoder. Each address is asked about once a run. */
async function whereIsAddress(address: string): Promise<Where> {
  if (looked.has(address)) return looked.get(address)!;
  let where: Where = null;
  try {
    // "Suite 1", "Sui 108": the geocoder knows the building, not the door.
    const street = address.replace(/,?\s*\b(suite|ste|sui|unit|#)\b\.?\s*[\w-]*/i, '');
    const json = JSON.parse(await getPatiently(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(street)}`));
    const m = json?.result?.addressMatches?.[0];
    if (m) {
      const at = { lat: Number(m.coordinates.y), lng: Number(m.coordinates.x) };
      const town = String(m.addressComponents?.city ?? '').toLowerCase().replace(/\b\w/g, (c: string) => c.toUpperCase());
      where = { ...at, hood: hoodOf(at) ?? (town || city.name) };
    }
  } catch (err) {
    console.error(`Address lookup failed for ${address}: ${(err as Error).message}`);
  }
  looked.set(address, where);
  return where;
}

/** Coordinates from an Isthmus listing page, and the neighbourhood of the nearest venue we know. */
async function whereIs(url: string): Promise<{ lat: number; lng: number; hood: string } | null> {
  try {
    const page = await get(url);
    const lat = Number(/latitude" content="([-\d.]+)"/.exec(page)?.[1]);
    const lng = Number(/longitude" content="([-\d.]+)"/.exec(page)?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
    await new Promise((r) => setTimeout(r, 250));
    return { lat, lng, hood: hoodOf({ lat, lng }) ?? /"addressLocality">([^<]*)</.exec(page)?.[1] ?? city.name };
  } catch {
    return null;
  }
}

const counts: Record<string, number> = {};
const kept: Option[] = [];
let failures = 0;

for (const [name, fetchSource] of Object.entries(sources)) {
  try {
    const fetched = await fetchSource();
    everything.push(...fetched);
    const raw = fetched.filter((r) => r.start > now - DAY && r.start < now + HORIZON);
    const dropped = new Map<string, number>();
    const before = kept.length;
    for (const r of raw) {
      let verdict = judge(r, venues, city.center);
      // A fair, a parade or a street festival is held on a street or a lot, not at a venue we'd have on file.
      // Those are exactly the listings worth having, so look up where it is from its own page.
      if ('dropped' in verdict && verdict.dropped === 'unknown venue' && WORTH_FINDING.test(`${r.title} ${clean(r.description)}`) && r.url.includes('isthmus.com')) {
        const at = await whereIs(r.url);
        if (at) verdict = judge({ ...r, ...at }, venues, city.center);
      }
      // A calendar that gives a street address says where it is. Look it up only for what would be kept if we knew.
      if ('dropped' in verdict && verdict.dropped === 'unknown venue' && r.address && 'option' in judge({ ...r, ...city.center }, venues, city.center)) {
        const at = await whereIsAddress(r.address);
        if (at) verdict = judge({ ...r, ...at }, venues, city.center);
      }
      if ('option' in verdict) kept.push(verdict.option);
      else {
        dropped.set(verdict.dropped, (dropped.get(verdict.dropped) ?? 0) + 1);
        if (verdict.dropped === 'unknown venue') {
          const v = r.venue.trim() || '(no venue given)';
          strangers.set(v, { n: (strangers.get(v)?.n ?? 0) + 1, sample: r.title, url: r.url });
        }
      }
    }
    counts[name] = kept.length - before;
    const why = [...dropped].sort((a, b) => b[1] - a[1]).map(([reason, n]) => `${n} ${reason}`).join(', ');
    console.log(`${SOURCES[name]}: ${raw.length} this week, ${counts[name]} kept${why ? ` (dropped: ${why})` : ''}`);
  } catch (err) {
    failures++;
    console.error(`${SOURCES[name]}: FAILED — ${(err as Error).message}`);
  }
}

if (failures === Object.keys(sources).length) {
  console.error('Every source failed; leaving the existing events.json untouched.');
  process.exit(1);
}

if (listVenues) {
  // Isthmus event pages carry the venue's address and coordinates, so each
  // line below is ready to paste into the city's venues.ts once you've decided
  // the venue belongs there.
  console.log('\nVenues not in the list, by listings this week:');
  for (const [v, { n, sample, url }] of [...strangers].sort((a, b) => b[1].n - a[1].n)) {
    let where = '';
    if (url.includes('isthmus.com')) {
      try {
        const page = await get(url);
        const lat = /latitude" content="([-\d.]+)"/.exec(page)?.[1];
        const lng = /longitude" content="([-\d.]+)"/.exec(page)?.[1];
        const street = /"streetAddress">([^<]*)</.exec(page)?.[1] ?? '';
        const town = /"addressLocality">([^<]*)</.exec(page)?.[1] ?? '';
        if (lat && lng) where = `lat: ${Number(lat).toFixed(4)}, lng: ${Number(lng).toFixed(4)}  (${street}, ${town})`;
        await new Promise((r) => setTimeout(r, 250));
      } catch {
        where = '(page not readable)';
      }
    }
    console.log(`${String(n).padStart(4)}  ${v}  |  ${where}  |  e.g. ${sample.slice(0, 50)}`);
  }
  console.log('');
}

if (rawOut) {
  const window = everything.filter((r) => r.start > now - DAY && r.start < now + HORIZON);
  writeFileSync(rawOut, JSON.stringify({ fetchedAt: now, listings: window }, null, 1) + '\n');
  console.log(`${window.length} raw listings written to ${rawOut}`);
}

const events = markOneOffs(dedupe(kept), everything).sort((a, b) => a.when!.start - b.when!.start);
console.log(`${events.length} events after removing ${kept.length - events.length} duplicates: ${events.filter((e) => e.oneOff).length} one-offs, ${events.filter((e) => e.setting === 'out').length} outdoors, ${events.filter((e) => e.kids === 2).length} for families`);
if (!dry) {
  const file: EventFile = { generatedAt: now, sources: counts, events };
  writeFileSync(new URL('../public/events.json', import.meta.url), JSON.stringify(file, null, 1) + '\n');
}
