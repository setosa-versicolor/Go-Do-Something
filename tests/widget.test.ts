import { afterEach, describe, expect, it, vi } from 'vitest';
import { city, places } from '../src/cities/madison';
import { match } from '../src/core/match';
import { DAY, HOUR, endOfDay } from '../src/core/time';
import type { Live } from '../src/core/live';
import {
  dateIntent, forgetCache, forgetRate, gather, handle, readAsk, round2, RATE, todayIntent, toRequest, toResponse, toWorld, tonight, type Ask, type Sources,
} from '../worker/widget';
import { at, option, weatherOf } from './helpers';

// The clock below is pinned, and a review dated after it is refused as being in the future. So these tests see the
// reviews there were by then, whatever has been checked since.
vi.mock('../src/cities/madison/reviews.json', async (actual) => {
  const all = (await actual<{ default: Record<string, { checked: string }> }>()).default;
  return { default: Object.fromEntries(Object.entries(all).filter(([, r]) => r.checked <= '2026-12-18')) };
});

const ENV = { SITE_URL: 'https://example.test/' };
// Friday afternoon in December, Madison time.
const NOW = at(2026, 12, 18, 14);
const SIX = at(2026, 12, 18, 18);

const event = (id: string, startH: number, endH: number) =>
  option({ id, kind: 'event', name: id, category: 'music', moods: { date: 1, lively: 1 }, dropIn: false, rules: undefined, when: { start: at(2026, 12, 18, startH), end: at(2026, 12, 18, endH) }, url: `https://calendar.test/${id}` });

const LIVE: Live = { alerts: [], air: [], kp: [] };
const fixtures = (): Sources => ({
  weather: weatherOf(NOW, { tempF: 28 }),
  live: LIVE,
  events: [event('jazz-tonight', 19, 21), event('over-already', 9, 11)],
  nearby: [option({ id: 'osm-cafe', name: 'A map cafe', hoursTrust: 'unverified', gem: 0 })],
});

const post = (body: unknown, headers: Record<string, string> = {}, path = '/date-night') =>
  new Request(`https://api.test${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

afterEach(() => {
  forgetRate();
  forgetCache();
  vi.unstubAllGlobals();
});

describe('reading the request', () => {
  it('rounds the point to two decimals before anything else sees it', () => {
    expect(round2(43.074_68)).toBe(43.07);
    expect(round2(-89.384_99)).toBe(-89.38);
    expect(round2(-89.385_01)).toBe(-89.39);
    const ask = readAsk({ lat: 43.074_68, lng: -89.411_23 }, NOW) as Ask;
    expect(ask.origin).toEqual({ lat: 43.07, lng: -89.41 });
    expect(toRequest(ask, NOW).origin).toEqual({ lat: 43.07, lng: -89.41 });
  });

  it('turns away points far outside Madison', () => {
    const milwaukee = readAsk({ lat: 43.0389, lng: -87.9065 }, NOW);
    expect(milwaukee).toMatchObject({ status: 422, error: 'outside_area' });
    expect(readAsk({ lat: 0, lng: 0 }, NOW)).toMatchObject({ status: 422, error: 'outside_area' });
    // The edge of town is still town.
    expect('error' in (readAsk({ lat: 43.183, lng: -89.213 }, NOW) as object)).toBe(false); // Sun Prairie
    expect('error' in (readAsk({ lat: 42.99, lng: -89.533 }, NOW) as object)).toBe(false); // Verona
  });

  it('says what is wrong with a bad body', () => {
    expect(readAsk(null, NOW)).toMatchObject({ status: 400 });
    expect(readAsk({ lat: '43.07', lng: -89.38 }, NOW)).toMatchObject({ status: 400 });
    expect(readAsk({ lat: 43.07 }, NOW)).toMatchObject({ status: 400 });
    expect(readAsk({ lat: 43.07, lng: -89.38, mode: 'boat' }, NOW)).toMatchObject({ status: 400 });
    expect(readAsk({ lat: 43.07, lng: -89.38, hours: 12 }, NOW)).toMatchObject({ status: 400 });
    expect(readAsk({ lat: 43.07, lng: -89.38, start: 'soonish' }, NOW)).toMatchObject({ status: 400 });
    expect(readAsk({ lat: 43.07, lng: -89.38, start: NOW + 10 * DAY }, NOW)).toMatchObject({ status: 400 });
  });

  it('defaults to six this evening, for three hours, by car', () => {
    const ask = readAsk({ lat: 43.07, lng: -89.38 }, NOW) as Ask;
    expect(ask).toEqual({ kind: 'date-night', origin: { lat: 43.07, lng: -89.38 }, start: SIX, durationMin: 180, mode: 'drive' });
  });

  it('starts now once six has passed, and never in the past', () => {
    const late = at(2026, 12, 18, 21, 15);
    expect(tonight(late)).toBe(late);
    expect((readAsk({ lat: 43.07, lng: -89.38 }, late) as Ask).start).toBe(late);
    expect((readAsk({ lat: 43.07, lng: -89.38, start: late - HOUR }, late) as Ask).start).toBe(late);
  });

  it('takes a start, hours and mode when given', () => {
    const ask = readAsk({ lat: 43.07, lng: -89.38, start: '2026-12-18T19:30:00-06:00', hours: 3.5, mode: 'walk' }, NOW) as Ask;
    expect(ask.start).toBe(at(2026, 12, 18, 19, 30));
    expect(ask.durationMin).toBe(210);
    expect(ask.mode).toBe('walk');
  });
});

describe('mapping to the matcher', () => {
  it('asks what the app asks for "A date" with the "Romantic" feel', () => {
    const intent = dateIntent();
    expect(intent.moods).toEqual({ date: 1 });
    expect(intent.vibe).toBe('romantic');
    expect(intent.today).toBe(false);
    expect(intent.withKids).toBe(false);
    const req = toRequest(readAsk({ lat: 43.07, lng: -89.38 }, NOW) as Ask, NOW);
    expect(req).toMatchObject({ now: NOW, start: SIX, durationMin: 180, mode: 'drive', seed: Math.floor(NOW / DAY) * 31 });
    expect(req.latest).toBeUndefined();
  });

  it('builds the world from the places, live events, the map, the weather and nothing remembered', () => {
    const s = fixtures();
    const world = toWorld(s, NOW);
    expect(world.city).toBe(city);
    const ids = world.options.map((o) => o.id);
    expect(ids).toContain('jazz-tonight');
    expect(ids).not.toContain('over-already');
    // The same curated list the app uses, reviews applied.
    expect(world.options.filter((o) => !s.events.includes(o)).map((o) => o.id).sort()).toEqual(places.map((o) => o.id).sort());
    expect(world.fallback).toBe(s.nearby);
    expect(world.weather).toBe(s.weather);
    expect(world.live).toBe(s.live);
    expect(world.memory.saved).toEqual([]);
    expect(world.memory.went.size).toBe(0);
  });
});

describe('POST /date-night', () => {
  it('answers with three picks in the agreed shape', async () => {
    const res = await handle(post({ lat: 43.0747, lng: -89.3841 }), ENV, { now: () => NOW, gather: async () => fixtures() });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(['generatedAt', 'note', 'picks']);
    expect(body.generatedAt).toBe(new Date(NOW).toISOString());
    expect(body.picks).toHaveLength(3);
    for (const p of body.picks) {
      expect(Object.keys(p).sort()).toEqual(['appUrl', 'begin', 'id', 'name', 'reason', 'stretch', 'travelMin', 'turn', 'until', 'url', 'waits']);
      expect(typeof p.reason).toBe('string');
      expect(p.reason.length).toBeGreaterThan(0);
      expect(Date.parse(p.begin)).toBeGreaterThanOrEqual(SIX);
      expect(Date.parse(p.until)).toBeGreaterThan(Date.parse(p.begin));
      expect(p.begin).toMatch(/Z$/);
      expect(typeof p.travelMin).toBe('number');
      expect(typeof p.waits).toBe('boolean');
      expect(typeof p.turn).toBe('boolean');
      expect([null, 'indoors', 'off']).toContain(p.stretch);
      expect(p.appUrl).toBe(`https://example.test/#/p/${encodeURIComponent(p.id)}`);
    }
    // Nothing about where they are comes back.
    expect(JSON.stringify(body)).not.toMatch(/43\.07|89\.38/);
  });

  it('gives exactly what match() gives: there is no second copy of the logic', async () => {
    const s = fixtures();
    const res = await handle(post({ lat: 43.09, lng: -89.35, mode: 'bike' }), ENV, { now: () => NOW, gather: async () => s });
    const body = await res.json();
    const ask = readAsk({ lat: 43.09, lng: -89.35, mode: 'bike' }, NOW) as Ask;
    const direct = toResponse(match(toRequest(ask, NOW), toWorld(s, NOW)), NOW, ENV.SITE_URL);
    expect(body).toEqual(direct);
  });

  it('leads the note with a warning when there is one', async () => {
    const s = { ...fixtures(), live: { ...LIVE, alerts: [{ event: 'Winter Storm Warning', from: NOW, until: NOW + DAY }] } };
    const body = await (await handle(post({ lat: 43.07, lng: -89.38 }), ENV, { now: () => NOW, gather: async () => s })).json();
    expect(body.note).toMatch(/^Winter storm warning/i);
  });

  it('rejects a point outside Madison without looking anything up', async () => {
    const look = vi.fn(async () => fixtures());
    const res = await handle(post({ lat: 41.8781, lng: -87.6298 }), ENV, { now: () => NOW, gather: look });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('outside_area');
    expect(look).not.toHaveBeenCalled();
  });

  it('turns away a body that is not JSON', async () => {
    const res = await handle(post('lat=43&lng=-89'), ENV, { now: () => NOW, gather: async () => fixtures() });
    expect(res.status).toBe(400);
  });

  it('never reads a location from the address', async () => {
    const look = vi.fn(async () => fixtures());
    const res = await handle(new Request('https://api.test/date-night?lat=43.07&lng=-89.38'), ENV, { now: () => NOW, gather: look });
    expect(res.status).toBe(200);
    expect(await res.json()).toHaveProperty('usage');
    expect(look).not.toHaveBeenCalled();
  });

  it('answers a CORS preflight', async () => {
    const res = await handle(new Request('https://api.test/date-night', { method: 'OPTIONS' }), ENV);
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-methods')).toBe('GET, POST, OPTIONS');
  });

  it('slows down one caller who asks too often', async () => {
    const deps = { now: () => NOW, gather: async () => fixtures() };
    const ip = { 'cf-connecting-ip': '203.0.113.9' };
    for (let i = 0; i < RATE.perMinute; i++) expect((await handle(post({ lat: 43.07, lng: -89.38 }, ip), ENV, deps)).status).toBe(200);
    expect((await handle(post({ lat: 43.07, lng: -89.38 }, ip), ENV, deps)).status).toBe(429);
    // Someone else is unaffected, and a minute later so are they.
    expect((await handle(post({ lat: 43.07, lng: -89.38 }, { 'cf-connecting-ip': '203.0.113.10' }), ENV, deps)).status).toBe(200);
    expect((await handle(post({ lat: 43.07, lng: -89.38 }, ip), ENV, { ...deps, now: () => NOW + 61_000 })).status).toBe(200);
  });
});

describe('looking things up', () => {
  it("asks for the city's weather and events, never for the caller's point, and keeps them a few minutes", async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      urls.push(String(u));
      if (u.includes('events.json')) return Response.json({ generatedAt: NOW, sources: {}, events: [event('jazz-tonight', 19, 21)] });
      if (u.includes('nearby.json')) return Response.json({ places: [] });
      if (u.includes('api.open-meteo.com')) return Response.json({ hourly: { time: [Math.floor(NOW / 1000)], temperature_2m: [28] } });
      return new Response('nope', { status: 500 });
    }));
    const res = await handle(post({ lat: 43.11, lng: -89.47 }), ENV, { now: () => NOW });
    expect(res.status).toBe(200);
    expect(urls.some((u) => u === 'https://example.test/events.json')).toBe(true);
    expect(urls.some((u) => u.startsWith('https://api.open-meteo.com/'))).toBe(true);
    for (const u of urls) expect(u).not.toMatch(/43\.11|89\.47/);

    const before = urls.length;
    await gather('https://example.test/', NOW + 60_000);
    // Weather and events came from memory; only the feeds that failed are asked again.
    expect(urls.slice(before).some((u) => u.includes('events.json') || u.includes('api.open-meteo.com/v1/forecast'))).toBe(false);
    await gather('https://example.test/', NOW + 6 * 60_000);
    expect(urls.slice(before).some((u) => u.includes('events.json'))).toBe(true);
  });
});

describe('POST /local-today', () => {
  const TODAY = { lat: 43.0747, lng: -89.3841 };
  const today = (body: unknown) => post(body, {}, '/local-today');

  it('asks what the app asks for the "Local today" tile: only what is on, any time today', () => {
    const intent = todayIntent();
    expect(intent.today).toBe(true);
    expect(intent.moods).toEqual({});
    expect(intent.vibe).toBeUndefined();
    const ask = readAsk(TODAY, NOW, 'local-today') as Ask;
    expect(ask).toEqual({ kind: 'local-today', origin: { lat: 43.07, lng: -89.38 }, start: NOW, latest: endOfDay(NOW, 'America/Chicago'), durationMin: 120, mode: 'drive' });
    const req = toRequest(ask, NOW);
    expect(req.intent.today).toBe(true);
    expect(req.latest).toBe(endOfDay(NOW, 'America/Chicago'));
  });

  it('takes a chosen start as a fixed time, as picking one in the app does', () => {
    const ask = readAsk({ ...TODAY, start: '2026-12-18T19:00:00-06:00', hours: 3 }, NOW, 'local-today') as Ask;
    expect(ask.start).toBe(at(2026, 12, 18, 19));
    expect(ask.latest).toBeUndefined();
    expect(ask.durationMin).toBe(180);
  });

  it('answers with what is on, never the places that are always there', async () => {
    const res = await handle(today(TODAY), ENV, { now: () => NOW, gather: async () => fixtures() });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(['generatedAt', 'note', 'picks']);
    const ids = body.picks.map((p: { id: string }) => p.id);
    expect(ids).toContain('jazz-tonight');
    expect(ids).not.toContain('over-already');
    expect(ids).not.toContain('osm-cafe'); // the map never fills a "what's on" seat
    const s = fixtures();
    const onDay = new Set([...s.events.map((e) => e.id), ...toWorld(s, NOW).options.filter((o) => o.category === 'market').map((o) => o.id)]);
    for (const id of ids) expect(onDay.has(id)).toBe(true);
    // Each opens as the map's card for it, not the shared-link card.
    for (const p of body.picks) expect(p.appUrl).toBe(`https://example.test/#/e/${encodeURIComponent(p.id)}`);
    const ask = readAsk(TODAY, NOW, 'local-today') as Ask;
    expect(body).toEqual(toResponse(match(toRequest(ask, NOW), toWorld(s, NOW)), NOW, ENV.SITE_URL, 'local-today'));
  });

  it('says so when nothing is on', async () => {
    const body = await (await handle(today(TODAY), ENV, { now: () => NOW, gather: async () => ({ ...fixtures(), events: [] }) })).json();
    expect(body.picks).toEqual([]);
    expect(body.note).toMatch(/Nothing on/);
  });

  it('turns away points outside Madison too', async () => {
    const res = await handle(today({ lat: 43.0389, lng: -87.9065 }), ENV, { now: () => NOW, gather: async () => fixtures() });
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/^That point .* Local today only knows Madison, WI\.$/);
  });

  it('shares the rate limit with date night', async () => {
    const deps = { now: () => NOW, gather: async () => fixtures() };
    const ip = { 'cf-connecting-ip': '198.51.100.7' };
    for (let i = 0; i < RATE.perMinute; i++) await handle(post(TODAY, ip, i % 2 ? '/local-today' : '/date-night'), ENV, deps);
    expect((await handle(post(TODAY, ip, '/local-today'), ENV, deps)).status).toBe(429);
  });
});

it('has nothing at other paths', async () => {
  expect((await handle(post({ lat: 43.07, lng: -89.38 }, {}, '/elsewhere'), ENV, { now: () => NOW, gather: async () => fixtures() })).status).toBe(404);
});
