// One small parser per calendar: raw text in, RawEvents out. Pure, so each can
// be tested against a saved sample. Fetching lives in scripts/fetch-events.ts;
// judging what's worth keeping lives in events.ts.
//
// To add a calendar: write a parser here, add a test with a real sample, add
// its name to SOURCES in events.ts, and list it in the fetch script.

import { clean, findVenue, parseIsthmusTitle, type RawEvent, type Venue } from './events';
import { miles } from './geo';
import { fromLocal, MIN, toLocal } from './time';
import type { Option } from './types';
import { akin } from './when';

/** Isthmus calendar RSS. Title carries name, time and venue. */
export function parseIsthmus(xml: string, tz: string): RawEvent[] {
  const out: RawEvent[] = [];
  for (const item of xml.split('<item>').slice(1)) {
    const tag = (t: string) => new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(item)?.[1]?.replace(/^<!\[CDATA\[|\]\]>$/g, '') ?? '';
    const url = clean(tag('link'));
    const parsed = parseIsthmusTitle(tag('title'), tz);
    if (parsed && url) out.push({ source: 'isthmus', description: tag('description'), url, ...parsed });
  }
  return out;
}

/**
 * UW–Madison events, as returned by today.wisc.edu/events/tag/<tag>.json.
 * Times are true instants and buildings carry coordinates, so campus venues
 * don't need to be in our venue table.
 */
export function parseUw(json: unknown): RawEvent[] {
  if (!Array.isArray(json)) return [];
  const out: RawEvent[] = [];
  for (const e of json as Record<string, any>[]) {
    const at = e?.building?.latlng;
    if (!e || e.allDayEvent || typeof e.startDateUnix !== 'number' || !e.building?.name) continue;
    if (e.virtual_url && !e.location) continue;
    out.push({
      source: 'uw', title: String(e.title ?? ''), description: String(e.description ?? ''),
      start: e.startDateUnix * 1000, end: typeof e.endDateUnix === 'number' ? e.endDateUnix * 1000 : undefined,
      venue: String(e.building.name), url: `https://today.wisc.edu/events/view/${e.id}`,
      lat: Array.isArray(at) ? Number(at[0]) : undefined, lng: Array.isArray(at) ? Number(at[1]) : undefined,
      tags: Array.isArray(e.tags) ? e.tags.map(String) : [],
    });
  }
  return out;
}

function utc(s: unknown): number {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(String(s ?? ''));
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) : NaN;
}

/**
 * Any site running The Events Calendar (WordPress): /wp-json/tribe/events/v1/events.
 * We read the UTC fields, never the zoneless local ones. `fixed` is for a
 * venue's own calendar: `venue` when every event is at that venue, `own`
 * (implied by `venue`) when everything listed is the venue's own program.
 */
export function parseTribe(json: unknown, source: string, fixed?: Partial<Pick<RawEvent, 'venue' | 'preset' | 'own' | 'lat' | 'lng' | 'hood' | 'placeId'>>): RawEvent[] {
  const events = (json as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) return [];
  const out: RawEvent[] = [];
  for (const e of events as Record<string, any>[]) {
    const start = utc(e?.utc_start_date);
    const end = utc(e?.utc_end_date);
    const venue = fixed?.venue ?? (e?.venue && !Array.isArray(e.venue) ? String(e.venue.venue ?? '') : '');
    if (!e || e.all_day || Number.isNaN(start) || !venue) continue;
    const at = fixed?.venue || !e.venue?.address ? '' : [e.venue.address, e.venue.city, [e.venue.stateprovince ?? e.venue.state, e.venue.zip].filter(Boolean).join(' ')].map((s) => clean(String(s ?? ''))).filter(Boolean).join(', ');
    out.push({
      source, title: String(e.title ?? ''), description: `${e.description ?? ''} ${e.cost ?? ''}`, start,
      end: end > start ? end : undefined, venue, url: String(e.url ?? ''),
      tags: Array.isArray(e.categories) ? e.categories.map((c: any) => String(c?.name ?? '')) : [], preset: fixed?.preset,
      ...(fixed?.own ?? fixed?.venue ? { own: true } : {}),
      ...(at ? { address: at } : {}),
      ...(fixed?.lat !== undefined && fixed.lng !== undefined ? { lat: fixed.lat, lng: fixed.lng, hood: fixed.hood, placeId: fixed.placeId } : {}),
    });
  }
  return out;
}

/** An instant with its offset written out: "2027-01-14T16:00:00-06:00". Anything else is NaN. */
const instant = (s: string | undefined): number => (s && /T\d\d:\d\d.*([+-]\d\d:?\d\d|Z)$/.test(s) ? Date.parse(s) : NaN);

/** Dollars off a price line, as the four steps we use: "$30.00 – $40.00" is a meal out. */
function priceStep(cost: string): 0 | 1 | 2 | 3 {
  const least = Number(/\$\s?(\d+)/.exec(cost)?.[1] ?? NaN);
  return Number.isNaN(least) ? (/free/i.test(cost) ? 0 : 2) : least === 0 ? 0 : least <= 15 ? 1 : least <= 40 ? 2 : 3;
}

/** Dane Buy Local puts the business in every title, before it or after it: "Doug White Quintet: Cafe CODA". The card already says where. */
export function parseDaneBuyLocal(json: unknown): RawEvent[] {
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return parseTribe(json, 'danebuylocal', { own: true }).map((e) => {
    const venue = plain(clean(e.venue));
    const isVenue = (s: string) => plain(s).length > 3 && (venue.startsWith(plain(s)) || plain(s).startsWith(venue));
    const title = clean(e.title).replace(/^(.+?): (?=\S)/, (all, a: string) => (isVenue(a) ? '' : all)).replace(/(?::| @|:? at) ([^:@]+)$/, (all, b: string) => (isVenue(b) ? '' : all));
    return { ...e, title: title.trim() };
  });
}

const COOKING = { label: 'Cooking class', category: 'play' as const, moods: { learn: 1, eat: 0.6, date: 0.6 }, kids: 0 as const };
const COOKING_KIDS = { label: 'Kids’ cooking class', category: 'play' as const, moods: { kids: 1 }, kids: 2 as const };

/**
 * The Willy Street Co-op's classes (an Events Calendar site). Its categories say what each one is: the cooking,
 * baking and make-it-yourself classes are kept, the board meetings, lectures and wellness sessions are not. You
 * book them, so they say so. The description is cut where the house rules start: they talk of "events canceled".
 */
export function parseWilly(json: unknown): RawEvent[] {
  const costs = new Map(((json as { events?: Record<string, any>[] } | null)?.events ?? []).map((e) => [String(e?.url ?? ''), clean(String(e?.cost ?? ''))]));
  return parseTribe(json, 'willy').flatMap((e) => {
    const kids = e.tags?.some((t) => /^kids cooking/i.test(t));
    if (!kids && !e.tags?.some((t) => /^(cooking class|baking class|diy)/i.test(t))) return [];
    const description = clean(e.description).split(/\b(Recipes contain|Class Notes|Refund Policy|Tips for)\b/i)[0]!.trim();
    return [{ ...e, description, own: true, everyday: true, signUp: true, preset: { ...(kids ? COOKING_KIDS : COOKING), price: priceStep(costs.get(e.url) ?? '') } }];
  });
}

/** Where a library's branches are, for the ones that aren't on the city's list of venues. */
export type Branches = Record<string, { lat: number; lng: number; hood: string }>;

const LIBRARY_PROGRAM = { label: 'Kids’ program', category: 'play' as const, moods: { kids: 1, cozy: 0.6 }, kids: 2 as const, price: 0 as const };
/** On a library's calendar but not something to go to: closings, services, the van that calls round, a talk on a screen. */
const NOT_A_PROGRAM = /\b(clos(ed|ing)|cancel+ed|virtual|online|zoom|assistance|enrollment|office hours|outreach|munch|book sale|dream bus|mobile library|tutorials?|blood drive|board meeting|test proctoring|grab (and|&|n) go|take[- ]home)\b/i;

const program = (source: string, title: string, description: string, start: number, end: number, venue: string, url: string, branches: Branches, signUp: boolean): RawEvent => ({
  source, title, description, start, ...(end > start ? { end } : {}), venue, url, own: true, everyday: true, preset: LIBRARY_PROGRAM,
  ...(signUp ? { signUp } : {}), ...(branches[venue] ?? {}),
});

/**
 * A library whose calendar runs on LibraryMarket (Sun Prairie, Verona): /events/feed/json. Only what is put on for
 * children or for families, by the ages the library itself gives, and only at the library.
 *
 * Not in use: the platform's stock robots.txt lets only named search engines and link previews in. It is ready for the
 * day a library says yes.
 */
export function parseLibraryMarket(json: unknown, source: string, tz: string, branches: Branches): RawEvent[] {
  if (!Array.isArray(json)) return [];
  const named = (v: unknown) => (v && typeof v === 'object' ? Object.values(v).map(String) : []);
  const wall = (s: unknown) => {
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(String(s ?? ''));
    return m ? fromLocal(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]) * 60 + Number(m[5]), tz) : NaN;
  };
  const out: RawEvent[] = [];
  for (const e of json as Record<string, any>[]) {
    const title = clean(String(e?.title ?? ''));
    const start = wall(e?.start_date);
    const branch = named(e?.branch)[0] ?? '';
    if (!e || e.type !== 'lc_event' || e.public === false || Number.isNaN(start) || !branches[branch]) continue;
    if (!named(e.age_group).some((a) => /child|family|little|school age/i.test(a))) continue;
    if (NOT_A_PROGRAM.test(`${title} ${named(e.room).join(' ')}`) || named(e.program_type).some((t) => /exhibit|meeting/i.test(t))) continue;
    out.push(program(source, title, clean(String(e.description ?? '')), start, wall(e.end_date), branch, String(e.url ?? ''), branches, e.registration_enabled === true));
  }
  return out;
}

/** What a children's program calls itself. The Madison library's pages don't say who a thing is for, so its words have to. */
const FOR_CHILDREN = /\b(story ?times?|bab(y|ies)|toddlers?|play ?(dates?|pals|group)|preschool\w*|kids?'?|child(ren)?('s)?|famil(y|ies)|youth|little ones?|caregivers?|elementary|school[- ]aged?|legos?®?|puppets?|read to a dog|(ages?|under) (\d|birth)|\d+ (&|and) under)\b/i;
/** Said of a grown-ups' group: "children under 9 must be accompanied by an adult". Not what makes it one for children. */
const CHILDREN_MAY_COME = /\bchildren under \w+ (must|should|need)[^.]*/gi;
const NOT_FOR_CHILDREN = /\b(adults?|teens?|seniors?|writing group|ages? 1[2-9]|1[2-9] (and|to) 1\d)\b/i;
/** A grown-ups' book group, whose book may well be about a family. A children's one says so in its title. */
const BOOK_GROUP = /\bbook (club|discussion|group)\b/i;

/**
 * Madison Public Library: one branch's own page, which lists the next nine things on there with exact times and rooms.
 * There is no feed. Only what is put on for children or for families, by its title or by being in the children's room.
 * What it is about is on its own page: libraryWords.
 */
export function parseMadisonLibrary(html: string, branch: string, branches: Branches): RawEvent[] {
  const out: RawEvent[] = [];
  for (const item of html.split('responsive-grid__item-inner').slice(1)) {
    const link = /ga-title.*?<a href="(\/[^"?]+)"[^>]*>(.*?)<\/a>/s.exec(item);
    // A whole day has a date and no time: a closing, mostly.
    const times = [...item.matchAll(/<time datetime="([^"]+T[^"]+)"/g)].map((m) => instant(m[1]));
    if (!link || !Number.isFinite(times[0])) continue;
    const title = clean(link[2]!);
    const room = clean(/ga-room[^>]*><div[^>]*>(.*?)<\/div>/s.exec(item)?.[1] ?? '');
    if (NOT_A_PROGRAM.test(title) || NOT_FOR_CHILDREN.test(title)) continue;
    if (!FOR_CHILDREN.test(title) && (!/\b(youth|child|kids)/i.test(room) || BOOK_GROUP.test(title))) continue;
    out.push(program('mpl', title, '', times[0]!, times[1] ?? NaN, branch, `https://www.madisonpubliclibrary.org${link[1]}`, branches, false));
  }
  return out;
}

/** What a Madison library program's own page says about it. */
export const libraryWords = (html: string): string => clean([...(html.split('blocknodeeventbody')[1]?.split(/class="[^"]*\bblock-(?:views|layout-builder)\b/)[0] ?? '').matchAll(/<(p|li)\b[^>]*>(.*?)<\/\1>/gs)].map((m) => m[2]).join(' '));

/** Whether a program is for children after all, once its own words are known: a title that doesn't say can turn out to be a teens' one. */
export const stillForChildren = (e: RawEvent): boolean => FOR_CHILDREN.test(clean(e.title)) || !NOT_FOR_CHILDREN.test(e.description.replace(CHILDREN_MAY_COME, ''));

const SCREENING = { label: 'Film', category: 'show' as const, moods: { date: 0.6, cozy: 0.6, think: 0.6 }, kids: 0 as const, price: 0 as const };

/**
 * One film's page at the UW Cinematheque. The site's data gives the start as an instant and a made-up end (one
 * minute to midnight), so the end is the running time in the film's own credits. All its films are free, and none
 * is a children's film unless somebody says so.
 */
export function parseCinematheque(html: string, url: string): RawEvent[] {
  const start = Number(/data-time="(\d+)-\d+"/.exec(html)?.[1]) * 1000;
  const ld = /<script type="application\/ld\+json">(\{[^<]*?"@type": ?"Event".*?)<\/script>/s.exec(html)?.[1] ?? '';
  const said = (key: string) => new RegExp(`"${key}": ?"((?:[^"\\\\]|\\\\.)*)"`, 's').exec(ld)?.[1]?.replace(/\\(.)/g, '$1') ?? '';
  const title = clean(said('name'));
  const description = clean(said('description'));
  if (!Number.isFinite(start) || start <= 0 || !title) return [];
  const minutes = Number(/\b(\d{2,3}) min\b/.exec(description)?.[1] ?? NaN);
  const place = /"@type": ?"Place", ?"name": ?"([^"]*)"/.exec(ld)?.[1];
  return [{
    source: 'cinematheque', title: titleCase(title), description, start, ...(minutes ? { end: start + minutes * MIN } : {}),
    venue: place ? clean(place) : 'UW Vilas Hall', url, own: true, tags: ['Film'], preset: SCREENING,
  }];
}

const SMALL = /^(a|an|and|at|but|by|for|from|in|of|on|or|the|to|with)$/;
/** "CAMERON WINTER AT CARNEGIE HALL" as a person would write it. A title that isn't shouted is left alone. */
function titleCase(s: string): string {
  if (/[a-z]/.test(s.split('–')[0]!)) return s;
  const words = s.toLowerCase().split(' ');
  return words.map((w, i) => (/^[ivx]+$/.test(w) && w.length > 1 ? w.toUpperCase() : i > 0 && SMALL.test(w) && !/[:–(]$/.test(words[i - 1]!) ? w : w.replace(/\p{L}/u, (c) => c.toUpperCase()))).join(' ');
}

/** Madison Parks' events page: skating nights, candlelight walks, movies in the park. Each row has its times, its park and an address. */
export function parseParks(html: string, town: string): RawEvent[] {
  const out: RawEvent[] = [];
  for (const row of html.split('<div class="event-content">').slice(1)) {
    const link = /<h2 class="event-heading">\s*<a href="(\/parks\/events\/[^"]+)">(.*?)<\/a>/s.exec(row);
    const start = instant(/<time class="start-date" datetime="([^"]+)"/.exec(row)?.[1]);
    const end = instant(/<time class="end-date" datetime="([^"]+)"/.exec(row)?.[1]);
    const venue = clean(/address-location-name">\s*<strong>(.*?)<\/strong>/s.exec(row)?.[1] ?? '');
    const street = clean(/<\/div>\s*<span\s*>([^<]*)<\/span>\s*<\/address>/s.exec(row)?.[1] ?? '');
    if (!link || Number.isNaN(start)) continue;
    // "Skate Cinema | Smallfoot" is the thing and which one it is. "Candlelight Hike | Edna Taylor Conservation Park",
    // at "Multiple Locations", has its park only there; if it isn't one we know, the listing is dropped later.
    const [what, which] = clean(link[2]!).split(' | ');
    if (!venue && !which) continue;
    out.push({
      source: 'parks', title: which && venue ? `${what}: ${which}` : what!, description: '', start, ...(end > start ? { end } : {}), venue: venue || which!,
      url: `https://www.cityofmadison.com${link[1]}`, own: true, ...(street ? { address: `${street}, ${town}` } : {}),
    });
  }
  return out;
}

/** What a parks event's own page says about it, and that it is free where the page says so. */
export function parksWords(html: string): string {
  const body = html.split('Event Description</h2>')[1] ?? '';
  const words = [...body.matchAll(/<p\b[^>]*>(.*?)<\/p>/gs)].map((m) => clean(m[1]!)).filter(Boolean).slice(0, 4).join(' ');
  const cost = clean(/field-cost-multi[^>]*>(.*?)<\/div>/s.exec(html)?.[1] ?? '');
  return [words || clean(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? ''), cost && !words.includes(cost) ? `${cost}.` : ''].filter(Boolean).join(' ');
}

/** One line of City Cast Madison's list: a day, a name, a place and the organizer's own page. No hour. */
export interface Tip {
  title: string;
  venue: string;
  url: string;
  day: { y: number; mo: number; d: number };
  tags: string[];
  /** "Through Jan. 10": on for more days than this one. */
  run: boolean;
}

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The picture before the name says what kind of thing it is when the name doesn't. */
const PICTURED: [string, RegExp][] = [['live music', /[🎸🎷🎵🎶🎹🪕🥁🤘🎼🎻🎺]/u], ['comedy', /[😂😆]/u]];

/**
 * City Cast Madison's "Daily Madison Events": what a local newsroom would send you to. We take the facts (what, which
 * day, where, whose page) and none of its writing. The hour comes from the organizer's page (when.ts).
 */
export function parseCityCast(html: string, now: number, tz: string): Tip[] {
  const out: Tip[] = [];
  const today = toLocal(now, tz);
  let day: Tip['day'] | null = null;
  for (const m of html.replace(/<script\b.*?<\/script>/gis, '').matchAll(/<h2[^>]*>(.*?)<\/h2>|<li>(.*?)<\/li>/gs)) {
    if (m[1] !== undefined) {
      const d = /^\w+day, (\w+) (\d{1,2})$/.exec(clean(m[1]));
      const mo = d ? MONTH.indexOf(d[1]!) + 1 : 0;
      // The list gives no year. It runs a few weeks ahead, so a month well behind this one is next year's.
      day = mo ? { y: today.y + (mo < today.mo - 6 ? 1 : 0), mo, d: Number(d![2]) } : null;
      continue;
    }
    const link = /<a href="(https?:[^"]+)"[^>]*>(.*?)<\/a>(.*)$/s.exec(m[2]!);
    if (!day || !link) continue;
    const place = /^\s*at (.+)$/.exec(clean(link[3]!))?.[1];
    if (!place) continue;
    const ages = /\s*\((ages? [^)]*)\)/i.exec(clean(link[2]!));
    // Now and then the link starts a letter late: "N" and then "o. 5: You Cannot Rest Here".
    const letter = /\p{L}$/u.exec(clean(m[2]!.split('<a')[0]!))?.[0] ?? '';
    const title = titleCase((letter + clean(link[2]!).replace(ages?.[0] ?? '', '')).trim());
    out.push({
      title, venue: place.replace(/\s*\([^)]*\)\s*$/, '').replace(/^the (?=UW )/, ''), url: clean(link[1]!), day, run: /\((through|thru|until) /i.test(place),
      tags: [...(ages ? [ages[1]!] : []), ...PICTURED.filter(([, re]) => re.test(m[2]!.split('<a')[0]!)).map(([t]) => t)],
    });
  }
  return out;
}

/**
 * Whether an event another calendar gave us is the one on City Cast's list: that day (or a later one, for something on
 * "through Jan. 10"), at that place, under a name that shares a word that means something.
 */
export function isTip(o: Option, tip: Tip, venues: Venue[], tz: string): boolean {
  if (!o.when) return false;
  const l = toLocal(o.when.start, tz);
  const day = (d: { y: number; mo: number; d: number }) => d.y * 10_000 + d.mo * 100 + d.d;
  if (tip.run ? day(l) < day(tip.day) : day(l) !== day(tip.day)) return false;
  const here = findVenue(tip.venue, venues);
  return akin(o.name, tip.title) && (here ? miles(here, o) < 0.1 : akin(o.venue ?? '', tip.venue));
}
