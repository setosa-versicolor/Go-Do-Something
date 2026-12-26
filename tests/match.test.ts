import { describe, expect, it } from 'vitest';
import { append, MAX_LOG, summarize, type Entry } from '../src/core/history';
import { openIntervals } from '../src/core/hours';
import { match, statusLine, TUNING, type Result } from '../src/core/match';
import { sunFor } from '../src/core/sun';
import { DAY, HOUR, MIN, toLocal } from '../src/core/time';
import { GROUP, type Option } from '../src/core/types';
import { vibeFit, VIBES } from '../src/core/vibes';
import { city, places } from '../src/cities/madison';
import { at, emptyMemory, option, request, TZ, weatherOf, world } from './helpers';

const ids = (r: ReturnType<typeof match>) => r.picks.map((p) => p.option.id);
const SAYS = ['', 'need to think', 'date night', 'kids need to burn energy', 'rainy afternoon', 'a friend is visiting', 'cheap', 'surprise me', 'drinks', 'hungry'];

describe('what gets picked is actually doable', () => {
  it('never suggests anything closed, out of season, or unreachable — across a year of moments', () => {
    let checked = 0;
    for (const [mo, d] of [[1, 17], [3, 8], [5, 15], [7, 4], [9, 26], [11, 1], [11, 11], [12, 24]] as const) {
      for (const h of [0, 3, 7, 10, 13, 16, 19, 22]) {
        for (const say of SAYS) {
          for (const mode of ['walk', 'drive'] as const) {
            const start = at(2026, mo, d, h, 20);
            const req = request(start, say, { mode, durationMin: say === 'cheap' ? 60 : 150 });
            const r = match(req, world());
            expect(r.picks.length).toBeLessThanOrEqual(3);
            expect(new Set(ids(r)).size).toBe(r.picks.length);
            if (r.picks.length < 3) expect(r.note).toBeTruthy();
            const end = start + req.durationMin * MIN;
            for (const p of r.picks) {
              checked++;
              const arrive = start + p.travelMin * MIN;
              expect(p.begin).toBeGreaterThanOrEqual(arrive);
              // Open for at least the minimum worthwhile visit, starting when we say.
              const open = openIntervals(p.option, p.begin, p.begin + 1, TZ).some(([s, e]) => s <= p.begin && e >= p.begin + p.option.minutes[0] * MIN);
              expect(open, `${p.option.id} at ${mo}/${d} ${h}:20 (${say})`).toBe(true);
              // And you can get back inside your window.
              expect(p.begin + p.option.minutes[0] * MIN + p.travelMin * MIN).toBeLessThanOrEqual(end);
              expect(p.stayMin).toBeGreaterThanOrEqual(p.option.minutes[0]);
              expect(p.reason.length).toBeGreaterThan(10);
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1500);
  }, 60_000);

  it('keeps seasonal places in their season', () => {
    for (let h = 8; h < 22; h += 2) {
      const r = match(request(at(2026, 11, 11, h), 'a friend is visiting'), world());
      expect(ids(r)).not.toContain('union-terrace');
      expect(ids(r)).not.toContain('olbrich-biergarten');
    }
    const july = match(request(at(2026, 7, 8, 19), 'a friend is visiting'), world());
    expect(july.debug.ranked.map((p) => p.option.id)).toContain('union-terrace');
  });

  it("doesn't send anyone down a trail in the dark", () => {
    for (const h of [17, 18, 20, 5]) {
      const r = match(request(at(2026, 11, 11, h)), world());
      for (const p of r.picks) expect(p.option.needs ?? []).not.toContain('daylight');
    }
    // Nor to one where the light runs out before the minimum visit.
    const start = at(2026, 11, 11, 16, 15);
    const sun = sunFor(start, 43.07, -89.38, TZ);
    const r = match(request(start, 'nature'), world());
    for (const p of r.picks.filter((x) => x.option.needs?.includes('daylight'))) {
      expect(p.begin + p.stayMin * MIN).toBeLessThanOrEqual(sun.sunset + 21 * MIN);
    }
  });

  it('respects travel time for the way you are getting around', () => {
    const r = match(request(at(2026, 7, 11, 10), '', { mode: 'walk', durationMin: 60 }), world());
    expect(r.picks.length).toBeGreaterThan(0);
    for (const p of r.picks) expect(p.travelMin).toBeLessThanOrEqual(18);
  });

  it('says so, with reasons, when nothing fits', () => {
    const r = match(request(at(2026, 11, 12, 3)), world());
    expect(r.picks).toEqual([]);
    expect(r.note).toMatch(/Nothing honest/);
    expect(r.note).toMatch(/closed then/);
    expect(r.debug.rejected.length).toBe(places.length);
  });

  it('admits when only one or two things fit instead of padding', () => {
    const opts = [option({ id: 'a' }), option({ id: 'b', rules: [{ hours: 'mo 09:00-10:00' }] })];
    const r = match(request(at(2026, 11, 11, 12)), world({ options: opts }));
    expect(ids(r)).toEqual(['a']);
    expect(r.note).toMatch(/Only one thing really fits/);
  });

  it('still answers when it did not understand, and says that too', () => {
    const r = match(request(at(2026, 11, 11, 12), 'xyzzy plugh'), world());
    expect(r.picks).toHaveLength(3);
    expect(r.note).toMatch(/didn't follow/);
  });
});

describe('weather', () => {
  const noon = at(2026, 7, 8, 12);

  it('keeps people indoors-or-covered when it is pouring', () => {
    const r = match(request(noon), world({ weather: weatherOf(noon, { tempF: 68, code: 65, precipProb: 95, precipMm: 4 }) }));
    expect(r.picks).toHaveLength(3);
    for (const p of r.picks) expect(p.option.setting).not.toBe('out');
    expect(r.conditions.summary).toBe('68° and raining');
  });

  it('calls fog fog, without letting it rule anything out', () => {
    const fog = match(request(noon), world({ weather: weatherOf(noon, { tempF: 52, code: 45 }) }));
    expect(fog.conditions.foggy).toBe(true);
    expect(fog.conditions.sky).toBe('dry');
    expect(fog.conditions.summary).toBe('52° and foggy');
    const clear = match(request(noon), world({ weather: weatherOf(noon, { tempF: 52 }) }));
    expect(fog.picks.map((p) => p.option.id)).toEqual(clear.picks.map((p) => p.option.id));
  });

  it('uses the weather as the reason when it is the reason', () => {
    const rain = match(request(noon, 'rainy afternoon', { start: noon }), world({ weather: weatherOf(noon, { tempF: 60, code: 63, precipProb: 90, precipMm: 2 }) }));
    expect(rain.picks.some((p) => /wait it out/.test(p.reason))).toBe(true);
    const fine = match(request(noon, 'outside'), world({ weather: weatherOf(noon, { tempF: 72 }) }));
    expect(fine.picks.some((p) => /72° and dry/.test(p.reason))).toBe(true);
  });

  it('only suggests swimming and paddling when it is warm enough', () => {
    const cold = match(request(noon, 'swim paddle'), world({ weather: weatherOf(noon, { tempF: 58 }) }));
    for (const p of cold.picks) expect(p.option.needs ?? []).not.toContain('warm');
    const hot = match(request(noon, 'swim paddle'), world({ weather: weatherOf(noon, { tempF: 88 }) }));
    expect(hot.picks.some((p) => p.option.needs?.includes('warm'))).toBe(true);
  });

  it('only suggests sledding when it can see snow on the ground', () => {
    const jan = at(2026, 1, 17, 13);
    const has = (w: ReturnType<typeof weatherOf> | null) =>
      match(request(jan, 'kids sledding'), world({ weather: w })).debug.ranked.some((p) => p.option.id === 'elver-sledding');
    expect(has(weatherOf(jan, { tempF: 22, snowIn: 6 }))).toBe(true);
    expect(has(weatherOf(jan, { tempF: 22, snowIn: 0 }))).toBe(false);
    expect(has(null)).toBe(false); // unknown is not the same as yes
  });

  it('works without any weather at all', () => {
    const r = match(request(noon), world({ weather: null }));
    expect(r.conditions.known).toBe(false);
    expect(r.picks).toHaveLength(3);
  });
});

describe('constraints', () => {
  const sat = at(2026, 11, 14, 11);

  it('never suggests a bar when kids are along', () => {
    for (const say of ['kids', 'family dinner', 'my daughter is bored']) {
      const r = match(request(at(2026, 11, 14, 17), say, { durationMin: 180 }), world());
      expect(r.picks.length).toBeGreaterThan(0);
      for (const p of r.picks) expect(p.option.kids).toBeGreaterThan(0);
    }
  });

  it('keeps cheap cheap and indoors indoors', () => {
    for (const p of match(request(sat, 'cheap food'), world()).picks) expect(p.option.price).toBeLessThan(3);
    for (const p of match(request(sat, 'something indoors'), world()).picks) expect(p.option.setting).not.toBe('out');
  });

  it('only offers things that match what was asked for', () => {
    const r = match(request(at(2026, 11, 13, 19), 'date night', { durationMin: 180 }), world());
    expect(r.picks).toHaveLength(3);
    for (const p of r.picks) expect(p.option.moods.date).toBeGreaterThan(0);
  });
});

describe('broad asks stay broad', () => {
  it('offers cocktail bars as well as dives for "drinks"', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      for (const p of match(request(at(2026, 11, 13, 20), 'drinks', { seed, durationMin: 180 }), world()).picks) seen.add(p.option.id);
    }
    const doable = match(request(at(2026, 11, 13, 20), 'drinks', { durationMin: 180 }), world()).debug.ranked.map((p) => p.option.id);
    for (const id of ['gibs', 'robin-room', 'merchant', 'mickeys', 'le-tigre']) expect(doable).toContain(id);
    // Some pick, across a dozen deals, is a bar you'd choose for a date and not only a dive.
    const classy = places.filter((p) => p.category === 'bar' && p.moods.date === 1).map((p) => p.id);
    expect(classy.some((id) => seen.has(id))).toBe(true);
  });

  it('puts the named kind of place first, and still varies the rest', () => {
    const r = match(request(at(2026, 11, 14, 10), 'coffee'), world());
    expect(r.picks[0]!.option.category).toBe('cafe');
    expect(r.picks[0]!.parts.kind).toBeGreaterThan(0);
    const play = match(request(at(2026, 11, 14, 14), 'play games'), world());
    expect(play.picks.some((p) => p.option.category === 'play')).toBe(true);
  });
});

describe('three different things', () => {
  it('does not offer three versions of the same thing', () => {
    for (const [mo, d, h] of [[11, 14, 11], [7, 11, 14], [11, 11, 19], [5, 15, 9]] as const) {
      for (const say of ['', 'surprise me', 'a friend is visiting', 'date night', 'need to think']) {
        const r = match(request(at(2026, mo, d, h), say, { durationMin: 180 }), world());
        const cats = r.picks.map((p) => p.option.category);
        expect(new Set(cats).size, `${say} ${mo}/${d} ${h}h: ${cats}`).toBe(cats.length);
        if (r.picks.length === 3) expect(new Set(r.picks.map((p) => GROUP[p.option.category])).size).toBeGreaterThan(1);
      }
    }
  });

  it('prefers variety but will not invent it', () => {
    const cafes = ['a', 'b', 'c'].map((id) => option({ id }));
    expect(match(request(at(2026, 11, 11, 12)), world({ options: cafes })).picks).toHaveLength(3);
    const mixed = [...cafes.map((c) => ({ ...c, gem: 0.9 })), option({ id: 'park', category: 'park', gem: 0.4 })];
    expect(ids(match(request(at(2026, 11, 11, 12)), world({ options: mixed })))).toContain('park');
  });

  it('is deterministic for a seed, and the left turn can change with it', () => {
    const start = at(2026, 7, 11, 14);
    const a = match(request(start, '', { seed: 7 }), world());
    const b = match(request(start, '', { seed: 7 }), world());
    expect(ids(a)).toEqual(ids(b));
    const thirds = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) thirds.add(match(request(start, '', { seed }), world()).picks[2]!.option.id);
    expect(thirds.size).toBeGreaterThan(1);
  });

  it('makes a surprise a draw, not the same sights every time', () => {
    const dry = (t: number, tempF: number) => ({ weather: weatherOf(t, { tempF }) });
    for (const [start, tempF] of [[at(2026, 7, 11, 14), 78], [at(2026, 12, 27, 14), 30], [at(2026, 5, 16, 10), 62]] as const) {
      const w = world(dry(start, tempF));
      const seen = new Map<string, number>();
      let sights = 0;
      const n = 200;
      for (let seed = 1; seed <= n; seed++) {
        const r = match(request(start, 'surprise me', { seed: seed * 7919, durationMin: 180 }), w);
        expect(r.picks).toHaveLength(3);
        expect(new Set(r.picks.map((p) => p.option.category)).size).toBe(3);
        for (const p of r.picks) {
          seen.set(p.option.name, (seen.get(p.option.name) ?? 0) + 1);
          if ((p.option.moods.showoff ?? 0) >= 1) sights++;
        }
      }
      const [top, times] = [...seen].sort((a, b) => b[1] - a[1])[0]!;
      expect(times / n, top).toBeLessThan(0.25);
      expect(seen.size).toBeGreaterThan(80);
      expect(sights / n).toBeLessThan(0.15);
    }
    // The same seed is the same draw.
    const start = at(2026, 7, 11, 14);
    expect(ids(match(request(start, 'surprise me', { seed: 9 }), world()))).toEqual(ids(match(request(start, 'surprise me', { seed: 9 }), world())));
  });

  it('keeps a surprise a good idea: what was turned down, shown lately or lies in the dark', () => {
    const night = at(2026, 12, 29, 20);
    const w = world({ weather: weatherOf(night, { tempF: 30 }) });
    for (let seed = 1; seed <= 60; seed++) {
      for (const p of match(request(night, 'surprise me', { seed: seed * 7919, durationMin: 180 }), w).picks) expect(p.parts.dark, p.option.name).toBeUndefined();
    }
    const cafes = [option({ id: 'old' }), option({ id: 'new' })];
    const memory = { ...emptyMemory(), lastShown: new Map([['old', night - 60 * MIN]]) };
    let old = 0;
    for (let seed = 1; seed <= 200; seed++) if (match(request(night, 'surprise me', { seed: seed * 7919 }), world({ options: cafes, memory })).picks[0]!.option.id === 'old') old++;
    expect(old).toBeGreaterThan(10);
    expect(old).toBeLessThan(70);
    const first = match(request(night, 'surprise me', { seed: 5, durationMin: 180 }), w);
    const [out, ...stay] = ids(first);
    const swapped = match(request(night, 'surprise me', { seed: 5, durationMin: 180, keep: stay, exclude: [out!] }), w);
    expect(ids(swapped)).toEqual(expect.arrayContaining(stay));
    expect(ids(swapped)).toHaveLength(3);
    expect(ids(swapped)).not.toContain(out);
  });

  it('never gives two picks the same reason', () => {
    for (const say of ['', 'date night', 'drinks', 'need to think']) {
      const r = match(request(at(2026, 11, 13, 21), say, { durationMin: 180 }), world());
      const reasons = r.picks.map((p) => p.reason.replace('The left turn. ', ''));
      expect(new Set(reasons).size, say).toBe(reasons.length);
    }
  });

  it('labels the left turn, and it still clears the bar', () => {
    const start = at(2026, 7, 11, 14);
    for (let seed = 1; seed <= 25; seed++) {
      const r = match(request(start, '', { seed }), world());
      const turn = r.picks.find((p) => p.wildcard);
      if (!turn) continue;
      expect(turn.reason).toMatch(/^The left turn\./);
      expect(turn.score).toBeGreaterThanOrEqual(r.debug.ranked[0]!.score * 0.55);
    }
  });

  it('keeps the left turn in the family of what was named', () => {
    const gig = (id: string, category: 'music' | 'show', n: number) => option({
      id, kind: 'event', category, moods: { lively: 1 }, gem: 0.4, dropIn: true,
      hood: `Hood ${n}`, lat: city.center.lat + 0.004 * n, lng: city.center.lng - 0.004 * n,
      rules: [], when: { start: at(2026, 11, 18, 18), end: at(2026, 11, 18, 21) },
    });
    const options = [
      gig('band-a', 'music', 1), gig('band-b', 'music', 2), gig('band-c', 'music', 3), gig('play-a', 'show', 4),
      option({ id: 'dumplings', category: 'food', moods: { eat: 1, odd: 1, lively: 1 }, gem: 0.9 }),
    ];
    for (let seed = 1; seed <= 25; seed++) {
      const r = match(request(at(2026, 11, 18, 18), 'music show', { seed, durationMin: 180 }), world({ options }));
      expect(ids(r), `seed ${seed}`).not.toContain('dumplings');
      expect(r.picks).toHaveLength(3);
    }
  });

  it('asked for a stage, keeps a left-turn seat for a gig in a bar', () => {
    const gig = (id: string, category: 'music' | 'show', n: number, over: Partial<Option> = {}) => option({
      id, kind: 'event', category, moods: { lively: 1 }, gem: 0.4, dropIn: true, rules: [],
      hood: `Hood ${n}`, lat: city.center.lat + 0.004 * n, lng: city.center.lng - 0.004 * n,
      when: { start: at(2026, 11, 18, 18), end: at(2026, 11, 18, 21) }, ...over,
    });
    // Two touring shows that outscore everything, as a ticketing feed would bring.
    const options = [
      gig('arena-a', 'music', 1, { gem: 1 }), gig('theatre-b', 'show', 2, { gem: 1 }), gig('hall-c', 'music', 3, { gem: 1 }),
      gig('pub-band', 'music', 4, { atBar: true }), gig('bar-jazz', 'music', 5, { atBar: true }),
      option({ id: 'arcade', category: 'play', moods: { lively: 1 }, gem: 0.9 }),
    ];
    let barSeat = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const r = match(request(at(2026, 11, 18, 18), 'music show', { seed, durationMin: 180 }), world({ options }));
      expect(ids(r).slice(0, 2), `seed ${seed}`).not.toContain('pub-band');
      if (r.picks.some((p) => p.option.atBar)) barSeat++;
    }
    expect(barSeat).toBeGreaterThanOrEqual(20);
  });

  it('replaces one pick and leaves the other two alone', () => {
    const start = at(2026, 11, 14, 11);
    const first = match(request(start), world());
    const [a, b, c] = ids(first) as [string, string, string];
    const second = match(request(start, '', { keep: [a, c], exclude: [b] }), world());
    expect(ids(second)).toContain(a);
    expect(ids(second)).toContain(c);
    expect(ids(second)).not.toContain(b);
    expect(second.picks).toHaveLength(3);
    // And again: the rejected ones stay rejected.
    const fresh = ids(second).find((id) => id !== a && id !== c)!;
    const third = match(request(start, '', { keep: [a, c], exclude: [b, fresh] }), world());
    expect(ids(third)).not.toContain(b);
    expect(ids(third)).not.toContain(fresh);
  });
});

describe('"Deal three more"', () => {
  const start = at(2026, 11, 14, 18, 30);
  const dealAll = (say: string, options: Option[], deals: number) => {
    let dealt: string[] = [];
    return Array.from({ length: deals }, (_, i) => {
      const r = match(request(start, say, { durationMin: 180, seed: i, dealt }), world({ options }));
      dealt = r.wentRound ? ids(r) : [...dealt, ...ids(r)];
      return r;
    });
  };

  it('deals three others every time, while there are any', () => {
    for (const say of ['food', 'drinks', 'music show', 'odd', '']) {
      const deals = dealAll(say, places, 5);
      expect(new Set(deals.flatMap(ids)).size, say).toBe(15);
      expect(deals.some((r) => r.wentRound), say).toBe(false);
    }
  });

  it('says so when the list runs out, and starts again', () => {
    const [one, two, three] = dealAll('', ['a', 'b', 'c', 'd'].map((id) => option({ id })), 3) as [Result, Result, Result];
    expect(one.wentRound).toBeUndefined();
    const left = ['a', 'b', 'c', 'd'].find((id) => !ids(one).includes(id))!;
    expect(ids(two)[0]).toBe(left);
    expect(two.note).toMatch(/some of these you've already seen/);
    expect(ids(three)).toHaveLength(3);
    const same = match(request(start, '', { dealt: ['a', 'b', 'c'] }), world({ options: ['a', 'b', 'c'].map((id) => option({ id })) }));
    expect(same.note).toMatch(/starts again from the top/);
  });

  it('keeps out what was turned down, even when the list comes round', () => {
    const options = ['a', 'b', 'c', 'd'].map((id) => option({ id }));
    expect(ids(match(request(start, '', { dealt: ['a', 'b', 'c'], exclude: ['b'] }), world({ options }))).sort()).toEqual(['a', 'c', 'd']);
  });

  it('leaves the seat empty rather than bring back an old card in place of the one turned down', () => {
    const options = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => option({ id }));
    const r = match(request(start, '', { dealt: ['a', 'b', 'c'], keep: ['d', 'e'], exclude: ['f'] }), world({ options }));
    expect(ids(r).sort()).toEqual(['d', 'e']);
    expect(r.wentRound).toBeUndefined();
  });

  it("does not say cafes are closed when they've simply all been dealt", () => {
    const options = [...['a', 'b', 'c'].map((id) => option({ id })), ...['x', 'y', 'z'].map((id) => option({ id, category: 'library', moods: { cozy: 1, think: 1 } })),
      option({ id: 'shut', rules: [{ hours: 'daily 06:00-08:00' }] })];
    const r = match(request(start, 'coffee', { dealt: ['a', 'b', 'c'] }), world({ options }));
    expect(ids(r).sort()).toEqual(['x', 'y', 'z']);
    expect(r.note).toMatch(/That's all of that kind that fits/);
    expect(r.note).not.toMatch(/closed/);
  });
});

describe('coming back day after day', () => {
  it('works through the restaurants, rather than leaning on one place', () => {
    let log: Entry[] = [];
    const days = new Map<string, number>();
    for (let i = 0; i < 14; i++) {
      const t = at(2027, 1, 12, 18, 30) + i * DAY;
      const r = match(request(t, 'food', { durationMin: 180, seed: i }), world({ memory: summarize(log, places, t) }));
      for (const id of ids(r)) {
        days.set(id, (days.get(id) ?? 0) + 1);
        log = append(log, id, 'shown', t);
      }
    }
    expect(days.size).toBeGreaterThan(28);
    expect(Math.max(...days.values())).toBeLessThanOrEqual(4);
  });

  it('never lets looking around push out what was saved or been to', () => {
    let log = append(append([], 'keeper', 'save', 1), 'loved', 'liked', 2);
    for (let i = 0; i < MAX_LOG * 3; i++) log = append(log, `place-${i}`, 'shown', 10 + i);
    expect(log).toHaveLength(MAX_LOG);
    expect(log.filter((e) => e.verb !== 'shown').map((e) => e.id)).toEqual(['keeper', 'loved']);
    // Seen twice is remembered once: only the last time matters.
    expect(append(append([], 'a', 'shown', 1), 'a', 'shown', 5)).toEqual([{ id: 'a', verb: 'shown', t: 5 }]);
  });
});

describe('an open mic that has already started', () => {
  // The case that prompted this: 10:07 on a Sunday night, an open mic at Mickey's from 10 to midnight.
  const now = at(2026, 11, 15, 22, 7);
  const mic = option({ id: 'mic', kind: 'event', category: 'music', dropIn: true, rules: undefined, minutes: [45, 120], moods: { lively: 1, date: 0.6 }, lat: 43.0843, lng: -89.3615, when: { start: at(2026, 11, 15, 22), end: at(2026, 11, 16, 0) } });
  it('is still offered for "local today" and for music', () => {
    for (const say of ['local today', 'music show']) {
      const r = match(request(now, say), world({ options: [mic] }));
      expect(r.picks.map((p) => p.option.id), say).toEqual(['mic']);
    }
  });
  it('would not be, if it were a concert you had to be at the start of', () => {
    const r = match(request(now, 'music show'), world({ options: [{ ...mic, dropIn: false }] }));
    expect(r.debug.rejected[0]).toMatchObject({ gate: 'missed' });
  });
});

describe('events tagged outdoors, for families, or as one-offs', () => {
  const sat = at(2026, 7, 11, 17);
  const ev = (id: string, over: Partial<Parameters<typeof option>[0]> = {}) =>
    option({ id, kind: 'event', category: 'music', dropIn: false, rules: undefined, minutes: [45, 120], moods: { lively: 1 }, setting: 'in', when: { start: at(2026, 7, 11, 18), end: at(2026, 7, 11, 20) }, ...over });
  const lawn = ev('lawn', { setting: 'out', moods: { lively: 1, nature: 0.6 } });
  const club = ev('club', { lat: 43.08 });
  const park = option({ id: 'park', category: 'park', setting: 'out', moods: { nature: 1 } });
  const ids = (say: string, options: ReturnType<typeof option>[], w: Partial<Parameters<typeof world>[0]> = {}) =>
    match(request(sat, say, { durationMin: 240 }), world({ options, ...w })).picks.map((p) => p.option.id);

  it('offers an outdoor concert for "outside", and an indoor one never as the answer', () => {
    const r = match(request(sat, 'outside', { durationMin: 240 }), world({ options: [lawn, club, park] }));
    expect(r.picks.map((p) => p.option.id).sort()).toEqual(['lawn', 'park']);
    expect(r.picks.every((p) => !p.stretch)).toBe(true);
  });

  it('does not offer the outdoor concert in the rain', () => {
    expect(ids('outside', [lawn, park], { weather: weatherOf(sat, { tempF: 70, code: 63, precipMm: 3 }) })).toEqual([]);
    expect(ids('music show', [lawn, club], { weather: weatherOf(sat, { tempF: 70, code: 63, precipMm: 3 }) })).toEqual(['club']);
  });

  it('offers a family event when kids are along, and a bar gig never', () => {
    const fam = ev('fam', { kids: 2, moods: { lively: 1, kids: 1 } });
    const bar = ev('bar', { kids: 0, lat: 43.08 });
    expect(ids('kids', [fam, bar])).toEqual(['fam']);
  });

  it('leans toward a one-off that fits, and not toward one that does not', () => {
    const once = ev('once', { oneOff: true, lat: 43.08, kids: 2 }); // a family concert, this once
    const weekly = ev('weekly');
    const r = match(request(sat, 'music show', { durationMin: 240 }), world({ options: [weekly, once] }));
    expect(r.picks[0]!.option.id).toBe('once');
    expect(r.picks[0]!.parts.once).toBeGreaterThan(0);
    expect(r.picks[0]!.reason).toMatch(/^It starts at 6 pm tonight, for one day only\. You'd be there with 5\d minutes in hand\.$/);
    // Asked for the outdoors: an indoor one-off gets no credit for being rare.
    // An ordinary gig that happens to be on once gets none either.
    const gig = match(request(sat, 'music show', { durationMin: 240 }), world({ options: [ev('gig', { oneOff: true })] }));
    expect(gig.picks[0]!.parts.once).toBeUndefined();
    const off = match(request(sat, 'outside', { durationMin: 240 }), world({ options: [once, park] }));
    expect(off.picks.find((p) => p.option.id === 'once')?.parts.once).toBeUndefined();
  });

  it('names the day it is on, rather than "then"', () => {
    const once = ev('once', { oneOff: true, lat: 43.08, kids: 2 });
    const say = (now: number) => match(request(sat, 'music show', { durationMin: 240, now }), world({ options: [once] })).picks[0]!.reason;
    expect(say(at(2026, 7, 10, 12))).toMatch(/^It starts at 6 pm tomorrow night, for one day only\./);
    expect(say(at(2026, 7, 8, 12))).toMatch(/^It starts at 6 pm on Saturday, for one day only\./);
    expect(say(at(2026, 7, 1, 12))).toMatch(/^It starts at 6 pm on Saturday, Jul 11, for one day only\./);
  });

  it('says once a year where the listing says it is annual', () => {
    const fest = ev('fest', { oneOff: true, lat: 43.08, kids: 2, story: 'Annual event, with artisan food and crafts.' });
    const r = match(request(sat, 'music show', { durationMin: 240 }), world({ options: [fest] }));
    expect(r.picks[0]!.reason).toMatch(/^It starts at 6 pm tonight, one day a year\. /);
    const drop = ev('drop', { oneOff: true, dropIn: true, lat: 43.08, kids: 2, name: '40th Annual Fair', when: { start: at(2026, 7, 11, 16), end: at(2026, 7, 11, 21) } });
    const d = match(request(sat, 'music show', { durationMin: 240 }), world({ options: [drop] }));
    expect(d.picks[0]!.reason).toMatch(/^It's on tonight, one day a year\. Turn up any time\./);
  });

  it('gives events no more than two of the three seats, unless what is on was the question', () => {
    const cafe = option({ id: 'cafe', moods: { lively: 0.6 } });
    const shows = [ev('a', { oneOff: true, kids: 2 }), ev('b', { oneOff: true, kids: 2, lat: 43.08 }), ev('c', { oneOff: true, kids: 2, lat: 43.07 })];
    const kinds = (say: string) => match(request(sat, say, { durationMin: 240 }), world({ options: [...shows, cafe] })).picks.map((p) => p.option.kind);
    expect(kinds('friends').filter((k) => k === 'event')).toHaveLength(2);
    expect(kinds('friends')).toContain('place');
    expect(kinds('local today').filter((k) => k === 'event')).toHaveLength(3);
    expect(kinds('music show').filter((k) => k === 'event')).toHaveLength(3);
  });
});

describe('dated events', () => {
  const start = at(2026, 11, 11, 18);
  const show = (h: number, mi = 0, len = 120) =>
    option({ id: 'show', kind: 'event', category: 'music', dropIn: false, rules: undefined, minutes: [60, 120], moods: { lively: 1 }, when: { start: at(2026, 11, 11, h, mi), end: at(2026, 11, 11, h, mi) + len * MIN } });
  const run = (o: ReturnType<typeof show>, over = {}) => match(request(start, '', { durationMin: 240, ...over }), world({ options: [o] }));

  it('offers an event you can make, with its start time', () => {
    const r = run(show(19));
    expect(ids(r)).toEqual(['show']);
    expect(statusLine(r.picks[0]!, start, TZ)).toBe('Starts at 7 pm');
    expect(r.picks[0]!.reason).toBe("It starts at 7 pm tonight. You'd be there with 55 minutes in hand.");
  });

  it('drops events that already started, start too late, or run too long', () => {
    expect(run(show(17, 30)).debug.rejected[0]).toMatchObject({ gate: 'missed' });
    expect(run(show(21)).debug.rejected[0]).toMatchObject({ gate: 'late' });
    expect(run(show(19, 0, 300)).debug.rejected[0]).toMatchObject({ gate: 'short' });
    expect(run(show(19), { start: start + DAY, now: start + DAY }).picks).toEqual([]);
  });

  it('treats the farmers market as a Saturday-morning-in-season thing', () => {
    const on = (y: number, mo: number, d: number, h: number) =>
      match(request(at(y, mo, d, h), 'a friend is visiting'), world()).debug.ranked.some((p) => p.option.id === 'farmers-market');
    expect(on(2026, 7, 11, 9)).toBe(true); // Saturday
    expect(on(2026, 7, 12, 9)).toBe(false); // Sunday
    expect(on(2026, 7, 11, 14)).toBe(false); // over
    expect(on(2026, 1, 17, 9)).toBe(false); // winter
  });
});

describe('memory', () => {
  const start = at(2026, 11, 14, 11);
  const mem = (log: Entry[]) => world({ memory: summarize(log, places, start) });
  const top = match(request(start), world()).picks[0]!.option.id;

  it("doesn't bring back somewhere you went and didn't like", () => {
    const r = match(request(start), mem([{ id: top, verb: 'meh', t: start - 5 * DAY }]));
    expect(r.debug.rejected.find((x) => x.id === top)?.gate).toBe('disliked');
  });

  it('rests a place you just went to and liked, then welcomes it back', () => {
    const recent = match(request(start), mem([{ id: top, verb: 'liked', t: start - 3 * DAY }]));
    expect(recent.debug.ranked.find((p) => p.option.id === top)!.parts.been).toBeLessThan(0);
    const later = match(request(start), mem([{ id: top, verb: 'liked', t: start - 60 * DAY }]));
    expect(later.debug.ranked.find((p) => p.option.id === top)!.parts.been).toBeGreaterThan(0);
  });

  it('stays put on reload, but rotates what you saw yesterday', () => {
    const justNow = match(request(start), mem([{ id: top, verb: 'shown', t: start - 10 * MIN }]));
    expect(justNow.debug.ranked.find((p) => p.option.id === top)!.parts.seen).toBeUndefined();
    const yesterday = match(request(start), mem([{ id: top, verb: 'shown', t: start - 20 * HOUR }]));
    expect(yesterday.debug.ranked.find((p) => p.option.id === top)!.parts.seen).toBeLessThan(0);
  });

  it('learns more from going than from tapping', () => {
    const cafe = places.find((p) => p.category === 'cafe')!.id;
    const went = summarize([{ id: cafe, verb: 'liked', t: start - DAY }], places, start).affinity.cafe!;
    const tapped = summarize([{ id: cafe, verb: 'go', t: start - DAY }], places, start).affinity.cafe!;
    const skipped = summarize([{ id: cafe, verb: 'skip', t: start - DAY }], places, start).affinity.cafe!;
    expect(went).toBeGreaterThan(tapped * 2);
    expect(skipped).toBeLessThan(0);
  });

  it('carries a liking for quiet places over to other kinds of place', () => {
    const nook = option({ id: 'nook', category: 'cafe', moods: { cozy: 1 } });
    const still = option({ id: 'still', category: 'food', moods: { eat: 1, cozy: 1 } });
    const loud = option({ id: 'loud', category: 'food', moods: { eat: 1, lively: 1 } });
    const options = [nook, still, loud];
    const log: Entry[] = [30, 40, 50].map((d) => ({ id: 'nook', verb: 'liked', t: start - d * DAY }));
    const taste = (id: string) => match(request(start, 'food'), world({ options, memory: summarize(log, options, start) })).debug.ranked.find((p) => p.option.id === id)!.parts.taste ?? 0;
    expect(taste('still')).toBeGreaterThan(taste('loud'));
  });

  it('never lets company outvote what was asked for', () => {
    expect(TUNING.stretchPenalty).toBeGreaterThan(TUNING.weight.company);
  });
});

describe('explainability', () => {
  it('accounts for every option and every point of score', () => {
    const r = match(request(at(2026, 11, 14, 11), 'date'), world());
    expect(r.debug.ranked.length + r.debug.rejected.length).toBe(places.length);
    for (const p of r.debug.ranked) {
      expect(Object.values(p.parts).reduce((s, v) => s + v, 0)).toBeCloseTo(p.score, 10);
    }
    for (const x of r.debug.rejected) expect(x.why.length).toBeGreaterThan(3);
  });

  it('hedges hours it cannot vouch for', () => {
    const start = at(2026, 11, 14, 11);
    const r = match(request(start), world({ options: [option({ id: 'x', hoursTrust: 'unverified', rules: [{ hours: 'daily 09:00-17:00' }] }), option({ id: 'y', rules: [{ hours: 'daily 09:00-17:00' }] })] }));
    const line = (id: string) => statusLine(r.picks.find((p) => p.option.id === id)!, start, TZ);
    expect(line('x')).toBe('Usually open until 5 pm');
    expect(line('y')).toBe('Open until 5 pm');
  });

  it('says when it opens if you would get there first', () => {
    const start = at(2026, 11, 14, 8, 50);
    const r = match(request(start), world({ options: [option({ id: 'x', rules: [{ hours: 'daily 09:00-17:00' }] })] }));
    expect(r.picks[0]!.waits).toBe(true);
    expect(statusLine(r.picks[0]!, start, TZ)).toBe('Opens at 9 am, until 5 pm');
    expect(toLocal(r.picks[0]!.begin, TZ).h).toBe(9);
  });
});

describe('vibes', () => {
  const start = at(2026, 7, 11, 18);
  const quiet = option({ id: 'quiet', category: 'food', moods: { eat: 1, cozy: 1 } });
  const loud = option({ id: 'loud', category: 'food', moods: { eat: 1, lively: 1 } });
  const library = option({ id: 'library', category: 'library', moods: { cozy: 1 } });
  const pick = (vibe?: string) => {
    const req = request(start, 'hungry');
    req.intent.vibe = vibe;
    return match(req, world({ options: [quiet, loud, library] }));
  };

  it('lean the order toward the feel that was asked for', () => {
    expect(ids(pick('chill'))[0]).toBe('quiet');
    expect(ids(pick('upbeat'))[0]).toBe('loud');
  });

  it("never let in something that isn't what was asked for, and never shut anything out", () => {
    expect(ids(pick('chill'))).not.toContain('library');
    expect(ids(pick('chill')).sort()).toEqual(ids(pick()).sort());
  });

  it('change the answer over the real list: nearly every pick has the feel, and no two vibes give the same three', () => {
    const times = [[at(2026, 12, 29, 14), 28], [at(2027, 7, 10, 10), 76], [at(2027, 5, 15, 15), 64]] as const;
    const got = VIBES.map((v) => {
      const picks = times.flatMap(([t, tempF]) => ['', 'surprise me'].flatMap((say) => [1, 2, 3].flatMap((seed) => {
        const req = request(t, say, { seed: seed * 7919 });
        req.intent.vibe = v.id;
        return match(req, world({ weather: weatherOf(t, { tempF }) })).picks.map((p) => ({ say, key: `${t} ${p.option.id}`, fits: vibeFit(v, p.option.moods) > 0 }));
      })));
      expect(picks.filter((p) => p.fits).length / picks.length, v.id).toBeGreaterThan(0.9);
      return new Set(picks.filter((p) => p.say === '').map((p) => p.key));
    });
    got.forEach((a, i) => got.forEach((b, j) => {
      if (i !== j) expect([...a].filter((k) => b.has(k)).length / a.size, `${VIBES[i]!.id} and ${VIBES[j]!.id}`).toBeLessThan(0.4);
    }));
  });

  it('beat our own guess at what a kind of place is like: upbeat coffee is not a quiet cafe', () => {
    const start = at(2026, 12, 28, 10);
    const cafes = (vibe?: string) => {
      const req = request(start, 'coffee');
      req.intent.vibe = vibe;
      return match(req, world({ weather: weatherOf(start, { tempF: 28 }) })).picks;
    };
    expect(cafes('upbeat')).toHaveLength(3);
    for (const p of cafes('upbeat')) {
      expect(p.option.category).toBe('cafe');
      expect(p.option.moods.lively, p.option.name).toBeGreaterThan(0);
      expect(p.reason.replace('The left turn. ', '')).toBe(p.option.why!.lively);
    }
    // Somewhat upbeat (0.3) comes after upbeat (0.6), and before not upbeat at all.
    const req = request(start, 'coffee');
    req.intent.vibe = 'upbeat';
    const ranked = match(req, world({ weather: weatherOf(start, { tempF: 28 }) })).debug.ranked.filter((c) => c.option.category === 'cafe');
    const part = (id: string) => ranked.find((c) => c.option.id === id)!.parts.vibe!;
    expect(part('broken-board-coffee')).toBeLessThan(part('indie-coffee'));
    expect(part('broken-board-coffee')).toBeGreaterThan(0);
    expect(part('java-cat')).toBeLessThan(0);
    // One Colectivo is enough.
    expect(cafes('upbeat').filter((p) => p.option.id.startsWith('colectivo')).length).toBeLessThan(2);
    // Upbeat for a cafe is not a party.
    for (const say of ['party', 'night out with friends', 'birthday']) {
      expect(match(request(start, say), world({ weather: weatherOf(start, { tempF: 28 }) })).picks.some((p) => p.option.category === 'cafe'), say).toBe(false);
    }
  });

  it('are named as the reason when they tipped it', () => {
    expect(pick('chill').picks.find((p) => p.option.id === 'quiet')!.reason).toBe('Easygoing, like you asked.');
    expect(pick('upbeat').debug.ranked.find((r) => r.option.id === 'quiet')!.parts.vibe).toBeLessThan(0);
  });
});

describe('when everything that fits is too far', () => {
  it('says how far it looked and names the nearest miss, not the things nobody asked for', () => {
    // A Monday morning: the far west side's bakery and kitchens are closed, so everything that fits is too far.
    const farWest = { lat: 43.058, lng: -89.503 };
    const r = match(request(at(2026, 11, 16, 9), 'food', { origin: farWest, mode: 'bike', durationMin: 60 }), world());
    expect(r.picks).toEqual([]);
    expect(r.note).toMatch(/within about 18 minutes by bike/);
    expect(r.note).toMatch(/The nearest is .+, about \d+ minutes away/);
    expect(r.note).not.toMatch(/don't match what you asked for/);
  });
});

describe('a stretch: something that departs from the request, knowingly', () => {
  const evening = at(2026, 11, 13, 18);
  const lookout = option({ id: 'lookout', category: 'view', setting: 'out', moods: { nature: 1 } });
  const concert = option({ id: 'concert', category: 'music', setting: 'in', moods: { lively: 1 }, gem: 1 });
  const office = option({ id: 'office', category: 'museum', setting: 'in', moods: { learn: 1 } });
  const ask = (company?: Record<string, number>, options = [concert, lookout, office]) => {
    const req = request(evening, 'outside');
    if (company) req.intent.company = company;
    return match(req, world({ options }));
  };

  it('lets in what suits the company, but never first, and says so', () => {
    const r = ask({ lively: 1 });
    expect(ids(r)).toEqual(['lookout', 'concert']);
    expect(r.picks[0]!.stretch).toBeUndefined();
    expect(r.picks[1]!.stretch).toBe('indoors');
    expect(r.picks[1]!.reason).toMatch(/^Not outdoors, I know\. /);
    expect(r.picks[1]!.parts.stretch).toBeLessThan(0);
  });

  it('does not let company alone open the door when nobody is coming', () => {
    expect(ids(ask())).toEqual(['lookout']);
  });

  it('never admits something that suits neither the ask nor the company', () => {
    expect(ids(ask({ lively: 1 }))).not.toContain('office');
  });

  it('says plainly when every pick is a stretch', () => {
    const r = ask({ lively: 1 }, [concert]);
    expect(r.picks.map((p) => p.stretch)).toEqual(['indoors']);
    expect(r.note).toMatch(/Nothing that is quite what you asked for fits right now/);
  });

  it('flags the same way when the words are typed as one sentence', () => {
    const r = match(request(evening, 'outside with friends'), world({ options: [concert, lookout] }));
    expect(ids(r)).toEqual(['lookout', 'concert']);
    expect(r.picks[1]!.stretch).toBe('indoors');
  });

  it('marks a mismatch that is not about indoors as off the ask', () => {
    const cafe = option({ id: 'cafe', category: 'cafe', setting: 'in', moods: { cozy: 1 } });
    const req = request(evening, 'coffee');
    req.intent.company = { lively: 1 };
    const r = match(req, world({ options: [cafe, concert] }));
    expect(ids(r)).toEqual(['cafe', 'concert']);
    expect(r.picks[1]!.stretch).toBe('off');
    expect(r.picks[1]!.reason).toMatch(/^Not quite what you asked for\. /);
  });
});

describe('when what was named cannot be done', () => {
  // A café that closes at six, a bar open late, and a park. All open-ended moods, so something always fits.
  const cafe = option({ id: 'cafe', category: 'cafe', moods: { cozy: 1, think: 1 }, rules: [{ hours: 'daily 07:00-18:00' }] });
  const bar = option({ id: 'bar', category: 'bar', moods: { cozy: 1, drink: 1 }, kids: 0, rules: [{ hours: 'daily 16:00-02:00' }] });
  const park = option({ id: 'park', category: 'park', setting: 'out', moods: { nature: 1, move: 1, kids: 1 }, rules: [{ hours: 'daily 04:00-23:00' }] });
  const late = at(2026, 12, 11, 21);
  const noon = at(2026, 12, 11, 12);

  it('says why, rather than passing off the nearest fit as the thing', () => {
    const r = match(request(late, 'coffee'), world({ options: [cafe, bar, park], weather: weatherOf(late, { tempF: 40 }) }));
    expect(r.picks.map((p) => p.option.id)).not.toContain('cafe');
    expect(r.note).toMatch(/^Cafes are closed then, so here's what else fits\./);
  });

  it('says nothing extra when the thing was there to be had', () => {
    const r = match(request(noon, 'coffee'), world({ options: [cafe, bar, park], weather: weatherOf(noon, { tempF: 40 }) }));
    expect(r.picks[0]!.option.id).toBe('cafe');
    expect(r.note ?? '').not.toMatch(/what else fits/);
  });

  it('asks the sky whether there is snow for sledding, not the picks', () => {
    const say = 'sledding with the kids';
    const bare = match(request(noon, say), world({ options: [park], weather: weatherOf(noon, { tempF: 25, snowIn: 0 }) }));
    expect(bare.picks.map((p) => p.option.id)).toEqual(['park']);
    expect(bare.note).toMatch(/isn't enough snow on the ground/);
    expect(match(request(noon, say), world({ options: [park], weather: weatherOf(noon, { tempF: 25, snowIn: 5 }) })).note ?? '').not.toMatch(/snow/);
    expect(match(request(noon, say), world({ options: [park], weather: null })).note).toMatch(/can't promise there's snow/);
  });

  it('works on the real list: swimming in December', () => {
    const t = at(2026, 12, 12, 13);
    const r = match(request(t, 'swimming'), world({ weather: weatherOf(t, { tempF: 30 }) }));
    expect(r.picks.length).toBeGreaterThan(0);
    expect(r.note).toMatch(/^The beaches and boat rentals are out of season/);
  });
});
