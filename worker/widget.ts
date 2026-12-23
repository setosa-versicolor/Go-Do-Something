// Picks for a Home Screen widget. A Cloudflare Worker of its own, apart from the say-log collector: it has no
// database, no log and no secrets.
//
//   POST /date-night    { lat, lng, start?, hours?, mode? }  →  tonight's three date-night picks, from where you are
//   POST /local-today   { lat, lng, start?, hours?, mode? }  →  three things on today (events and markets)
//
// Each asks the one matcher (src/core/match.ts) exactly as the app does when the same choice is made there:
// "A date" with the "Romantic" feel, or the "Local today" tile. Same places (with the same reviews applied), same
// events file, same map tier, same forecast and live conditions, all for the city centre as the app has them.
//
// Where you are is used for this one answer and nothing else:
//   - it is rounded to two decimals (about half a mile) the moment it arrives, and only the rounded point is used;
//   - it arrives in the body, never in a URL, and is never put in one (the weather and alerts are asked for the
//     city centre, as the app asks for them, so nothing about you reaches them);
//   - it is never stored, cached, logged or sent anywhere, and nothing here writes to a database or a log;
//   - the rate limit keeps the caller's IP address in memory for at most a minute, to count requests, and nothing else.
//
// Deploying it is in worker/README.md.

import { fetchJson } from '../src/core/net';
import { loadEvents } from '../src/core/events';
import { summarize } from '../src/core/history';
import { parseIntent, type Intent } from '../src/core/intent';
import { fetchLive, type Live } from '../src/core/live';
import { match, type Request as MatchRequest, type Result, type World } from '../src/core/match';
import { loadNearby } from '../src/core/nearby';
import { applyReviews, type Reviews } from '../src/core/reviews';
import { miles, type LatLng, type Mode } from '../src/core/geo';
import { DAY, HOUR, MIN, endOfDay, fromLocal, toLocal } from '../src/core/time';
import type { Option } from '../src/core/types';
import { fetchWeather, type Weather } from '../src/core/weather';
import { COMPANY, TILES } from '../src/core/asks';
import { VIBES } from '../src/core/vibes';
import { city, PLACES } from '../src/cities/madison/city';
import reviewData from '../src/cities/madison/reviews.json';

export interface Env {
  /** Where the site is served, with a trailing slash: events.json, nearby.json and the app's links hang off it. */
  SITE_URL?: string;
}

// ---------------------------------------------------------------- what the app asks, for a date

/** The company tile the app offers for a date ("A date"), read through the one parser as the app reads it. */
const DATE_WORDS = COMPANY.find(([label]) => label === 'A date')![1];
/** The feel the app offers for two ("Romantic"). */
const DATE_VIBE = VIBES.find((v) => v.id === 'romantic')!.id;

/**
 * The intent the app builds when "A date" is chosen with no tile, and the "Romantic" feel: with no tile the
 * company is all there is to go on, so its moods become the ask (app.tsx, `ask`).
 */
export function dateIntent(): Intent {
  const intent = parseIntent('', 'en');
  const who = parseIntent(DATE_WORDS, 'en');
  intent.withKids ||= who.withKids;
  Object.assign(intent.moods, who.moods);
  intent.vibe = DATE_VIBE;
  return intent;
}

/** The words the app's "Local today" tile says. */
const TODAY_WORDS = TILES.find(([label]) => label === 'Local today')![2];

/** The intent the app builds for the "Local today" tile, with no one along and no feel: only what's on that day. */
export function todayIntent(): Intent {
  return parseIntent(TODAY_WORDS, 'en');
}

// ---------------------------------------------------------------- the request body

export const LIMITS = {
  /** How far from the Capitol a point may be and still be "in Madison". Events are dropped past 12 miles. */
  areaMiles: 20,
  /** The evening starts here, in the city's time, unless it's later than that already. */
  eveningMin: 18 * 60,
  hours: { min: 1, max: 6 },
  /** The forecast reaches a week; a start further out than that can't be answered honestly. */
  aheadMs: 6 * DAY,
};

export const round2 = (x: number): number => Math.round(x * 100) / 100;

export interface Ask {
  kind: Kind;
  /** Already rounded to two decimals. */
  origin: LatLng;
  start: number;
  /** "Any time today": things may be timed to whenever they're on, from `start` until this instant. */
  latest?: number;
  durationMin: number;
  mode: Mode;
}

export type AskError = { status: number; error: string; message: string };

/** Six o'clock this evening in the city, or now if that has passed. */
export function tonight(now: number): number {
  const l = toLocal(now, city.tz);
  return Math.max(now, fromLocal(l.y, l.mo, l.d, LIMITS.eveningMin, city.tz));
}

export type Kind = 'date-night' | 'local-today';

/** What each endpoint asks, and its defaults, as the app has them for the same choice. */
/**
 * How a pick opens in the app. `p`: the shared-link card ("A friend thought you'd like this"), which can show
 * anything on the list. `e`: the card the map opens for something on today (when, "Take me there", the source's
 * page), which is what everything "Local today" gives is.
 */
type Link = 'p' | 'e';

export const KINDS: Record<Kind, { intent: () => Intent; label: string; hours: number; start: (now: number) => number; anytime: boolean; link: Link }> = {
  // The evening, for three hours.
  'date-night': { intent: dateIntent, label: 'Date night', hours: 3, start: tonight, anytime: false, link: 'p' },
  // Choosing "Local today" with no time named moves the app's start to "any time today": from now until midnight,
  // each thing timed to when it's on. Two hours is the app's own default length.
  'local-today': { intent: todayIntent, label: 'Local today', hours: 2, start: (now) => now, anytime: true, link: 'e' },
};

/** Read and check the body. The point is rounded before anything else looks at it. */
export function readAsk(body: unknown, now: number, kind: Kind = 'date-night'): Ask | AskError {
  const how = KINDS[kind];
  const bad = (message: string): AskError => ({ status: 400, error: 'bad_request', message });
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('Send a JSON object: { "lat": 43.07, "lng": -89.38 }.');
  const b = body as Record<string, unknown>;
  if (typeof b.lat !== 'number' || typeof b.lng !== 'number' || !Number.isFinite(b.lat) || !Number.isFinite(b.lng) || Math.abs(b.lat) > 90 || Math.abs(b.lng) > 180) {
    return bad('lat and lng are required, as numbers.');
  }
  const origin = { lat: round2(b.lat), lng: round2(b.lng) };
  if (miles(origin, city.center) > LIMITS.areaMiles) {
    return { status: 422, error: 'outside_area', message: `That point is more than ${LIMITS.areaMiles} miles from ${city.name}. ${how.label} only knows ${city.label}.` };
  }

  let start = how.start(now);
  // A time they chose is a time, as when one is picked in the app: no longer "any time today".
  let anytime = how.anytime;
  if (b.start !== undefined && b.start !== null) {
    const t = typeof b.start === 'number' ? b.start : typeof b.start === 'string' ? Date.parse(b.start) : NaN;
    if (!Number.isFinite(t)) return bad('start must be an ISO 8601 time with its offset, or milliseconds since 1970.');
    if (t > now + LIMITS.aheadMs) return bad('start is too far ahead: the forecast only reaches a week.');
    start = Math.max(now, t); // never the past, as in the app
    anytime = false;
  }

  let hours = how.hours;
  if (b.hours !== undefined && b.hours !== null) {
    if (typeof b.hours !== 'number' || !Number.isFinite(b.hours) || b.hours < LIMITS.hours.min || b.hours > LIMITS.hours.max) {
      return bad(`hours must be a number from ${LIMITS.hours.min} to ${LIMITS.hours.max}.`);
    }
    hours = b.hours;
  }

  let mode: Mode = 'drive'; // the app's own default
  if (b.mode !== undefined && b.mode !== null) {
    if (b.mode !== 'walk' && b.mode !== 'bike' && b.mode !== 'drive') return bad('mode must be "walk", "bike" or "drive".');
    mode = b.mode;
  }
  const latest = anytime ? endOfDay(start, city.tz) : undefined;
  return { kind, origin, start, ...(latest && latest > start ? { latest } : {}), durationMin: Math.round(hours * 60), mode };
}

// ---------------------------------------------------------------- the world, as the app sees it

export interface Sources {
  weather: Weather | null;
  live: Live | null;
  events: Option[];
  nearby: Option[];
}

/** The matcher's request: the app's for the same choice, with no history (there is no device to remember anything). */
export function toRequest(ask: Ask, now: number): MatchRequest {
  return {
    now, start: ask.start, durationMin: ask.durationMin, ...(ask.latest ? { latest: ask.latest } : {}),
    origin: ask.origin, mode: ask.mode, intent: KINDS[ask.kind].intent(), seed: Math.floor(now / DAY) * 31,
  };
}

/** The matcher's world, built the way app.tsx builds it. */
export function toWorld(sources: Sources, now: number): World {
  const places = applyReviews(PLACES, reviewData as Reviews, now);
  const options = [...places, ...sources.events.filter((e) => e.when!.end > now)];
  return { city, options, weather: sources.weather, live: sources.live, memory: summarize([], options, now), fallback: sources.nearby };
}

// ---------------------------------------------------------------- the answer

export interface WidgetPick {
  id: string;
  name: string;
  reason: string;
  /** ISO 8601, UTC. */
  begin: string;
  until: string;
  travelMin: number;
  waits: boolean;
  stretch: 'indoors' | 'off' | null;
  turn: boolean;
  /** The place's or the event's own page, if it has one. */
  url: string | null;
  /** This pick, opened in the app. */
  appUrl: string;
}

export interface WidgetAnswer {
  generatedAt: string;
  note: string | null;
  picks: WidgetPick[];
}

export function siteOf(env: Env): string {
  const s = env.SITE_URL || 'https://dosomethingmadison.com/';
  return s.endsWith('/') ? s : `${s}/`;
}

export function toResponse(result: Result, now: number, site: string, kind: Kind = 'date-night'): WidgetAnswer {
  // An alert (a warning, bad air) always shapes what's said in the app; here it leads the note.
  const note = [result.alert, result.note].filter(Boolean).join(' ') || null;
  return {
    generatedAt: new Date(now).toISOString(),
    note,
    picks: result.picks.map((p) => ({
      id: p.option.id,
      name: p.option.name,
      reason: p.reason,
      begin: new Date(p.begin).toISOString(),
      until: new Date(p.until).toISOString(),
      travelMin: p.travelMin,
      waits: p.waits,
      stretch: p.stretch ?? null,
      turn: p.turn ?? false,
      url: p.option.url ?? null,
      appUrl: `${site}#/${KINDS[kind].link}/${encodeURIComponent(p.option.id)}`,
    })),
  };
}

// ---------------------------------------------------------------- fetching, with a short memory

/** Kept in this isolate's memory only. Nothing about the person is ever put in here: only the city's data. */
interface Kept<T> { at: number; value: T }
const kept = new Map<string, Kept<unknown>>();

export const FRESH = { weather: 5 * MIN, live: 5 * MIN, events: 5 * MIN, nearby: HOUR };
/** A failed forecast falls back to one this old, as the app does. */
const WEATHER_STALE = 6 * HOUR;

async function cached<T>(key: string, fresh: number, now: number, get: () => Promise<T | null>, usable: (v: T) => boolean, staleFor = 0): Promise<T | null> {
  const old = kept.get(key) as Kept<T> | undefined;
  if (old && now - old.at < fresh) return old.value;
  const got = await get();
  if (got !== null && usable(got)) {
    kept.set(key, { at: now, value: got });
    return got;
  }
  return old && now - old.at < staleFor ? old.value : got;
}

export function forgetCache(): void {
  kept.clear();
}

/** Everything the matcher needs from outside, for the city (never for the caller's point). */
export async function gather(site: string, now: number): Promise<Sources> {
  const [weather, live, events, nearby] = await Promise.all([
    cached('weather', FRESH.weather, now, () => fetchWeather(city.center, now), () => true, WEATHER_STALE),
    // A feed that failed is null inside Live; don't hold on to an answer that knows nothing.
    cached('live', FRESH.live, now, () => fetchLive(city.center), (l) => l.alerts !== null || l.air !== null || l.kp !== null),
    cached('events', FRESH.events, now, () => fetchJson(`${site}events.json`, (json) => loadEvents(json, now)), (e) => e.length > 0),
    cached('nearby', FRESH.nearby, now, () => fetchJson(`${site}nearby.json`, loadNearby), (n) => n.length > 0),
  ]);
  return { weather, live, events: events ?? [], nearby: nearby ?? [] };
}

// ---------------------------------------------------------------- a rate limit, cheaply

export const RATE = { perMinute: 30 };
/** IP address → request times in the last minute. Held in memory for a minute at most, never written or logged. */
const seen = new Map<string, number[]>();

export function allow(ip: string, now: number): boolean {
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < MIN);
  if (recent.length >= RATE.perMinute) {
    seen.set(ip, recent);
    return false;
  }
  recent.push(now);
  seen.set(ip, recent);
  // Sweep anyone gone quiet, so nothing lingers past its minute.
  if (seen.size > 1000) for (const [k, v] of seen) if (!v.some((t) => now - t < MIN)) seen.delete(k);
  return true;
}

export function forgetRate(): void {
  seen.clear();
}

// ---------------------------------------------------------------- the handler

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400',
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  // Personal to the caller's point: never stored by a cache on the way.
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS, ...extra } });
}

const USAGE = {
  usage: 'POST /date-night or /local-today with a JSON body { "lat": number, "lng": number }, and optionally "start" (ISO 8601 or epoch ms), "hours" (1-6) and "mode" ("walk", "bike" or "drive"). Location goes in the body only: never in the URL.',
};

export interface Deps {
  now?: () => number;
  gather?: (site: string, now: number) => Promise<Sources>;
}

export async function handle(request: Request, env: Env, deps: Deps = {}): Promise<Response> {
  const now = (deps.now ?? Date.now)();
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const kind = url.pathname.replace(/^\/+|\/+$/g, '');
  if (kind !== 'date-night' && kind !== 'local-today') return json({ error: 'not_found', message: 'Nothing here. Try POST /date-night or POST /local-today.' }, 404);
  // A point in the address would end up in logs along the way. Say how to send it, and use nothing from the query.
  if (request.method === 'GET') return json(USAGE);
  if (request.method !== 'POST') return json({ error: 'method_not_allowed', ...USAGE }, 405, { allow: 'GET, POST, OPTIONS' });

  if (!allow(request.headers.get('cf-connecting-ip') ?? 'unknown', now)) {
    return json({ error: 'rate_limited', message: 'Too many requests. Try again in a minute.' }, 429, { 'retry-after': '60' });
  }

  const raw = await request.text();
  if (raw.length > 2000) return json({ error: 'bad_request', message: 'The body is too long.' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'bad_request', message: 'The body must be JSON.' }, 400);
  }
  const ask = readAsk(body, now, kind);
  if ('error' in ask) return json({ error: ask.error, message: ask.message }, ask.status);

  const site = siteOf(env);
  try {
    const sources = await (deps.gather ?? gather)(site, now);
    const result = match(toRequest(ask, now), toWorld(sources, now));
    return json(toResponse(result, now, site, kind));
  } catch {
    // Deliberately not logged: the request carried a location.
    return json({ error: 'failed', message: 'Something went wrong on our side. Try again shortly.' }, 500);
  }
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };
