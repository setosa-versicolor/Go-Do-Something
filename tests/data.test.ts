import { describe, expect, it } from 'vitest';
import { edgeDistance, miles, offsetMiles } from '../src/core/geo';
import { inSeason, parseHours } from '../src/core/hours';
import { CATEGORIES, MOODS } from '../src/core/types';
import { city, places, shape, venues } from '../src/cities/madison';
import { SITES } from '../src/ui/scene-landmarks';
import { hillAt } from '../src/ui/scene-land';
import { back, planMain } from '../src/ui/scene-main';
import { alongStreet, drawnAt, gaps, stopAt } from '../src/ui/scene-street';

describe('the Madison list', () => {
  it('never gives two places the same reason', () => {
    const lines = places.flatMap((p) => Object.values(p.why ?? {}));
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('has unique ids', () => {
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
  });

  it.each(places.map((p) => [p.id, p] as const))('%s is complete and well-formed', (_id, p) => {
    expect(CATEGORIES).toContain(p.category);
    expect(Object.keys(p.moods).length).toBeGreaterThan(0);
    for (const [m, w] of Object.entries(p.moods)) {
      expect(MOODS).toContain(m);
      expect([0.3, 0.6, 1]).toContain(w);
    }
    expect(miles(city.center, p)).toBeLessThan(12);
    expect(p.minutes[0]).toBeGreaterThanOrEqual(10);
    expect(p.minutes[1]).toBeGreaterThanOrEqual(p.minutes[0]);
    // The writing is the product.
    expect(p.story.length).toBeGreaterThan(80);
    expect(p.nudge!.length).toBeGreaterThan(60);
    expect(p.what.length).toBeLessThanOrEqual(60);
    expect(p.story + p.nudge).not.toMatch(/\b(must-see|hidden gem|iconic|vibrant|nestled|world-class|something for everyone)\b/i);
    // The reason on its card: one for everything the place is *for*, about this place, a sentence, and short.
    const why = Object.entries(p.why ?? {});
    expect(why.length, 'needs a why line').toBeGreaterThan(0);
    for (const [m, w] of Object.entries(p.moods)) if (w === 1) expect(p.why, `needs a why line for ${m}`).toHaveProperty(m);
    for (const [m, line] of why) {
      expect(Object.keys(p.moods), `why.${m} is for a mood the place doesn't have`).toContain(m);
      expect(line).toMatch(/^[A-Z].{20,118}[.]$/);
      expect(line).not.toMatch(/\b(must-see|hidden gem|iconic|vibrant|nestled|world-class|something for everyone)\b/i);
    }
    // Hours and seasons parse; nothing is "open" for zero minutes a week.
    expect(p.rules!.length).toBeGreaterThan(0);
    for (const r of p.rules!) {
      expect(parseHours(r.hours).flat().length).toBeGreaterThan(0);
      inSeason(r.season, 1, 1);
    }
    for (const m of p.moments ?? []) inSeason(m.season, 1, 1);
    // Anything that only works in daylight or warmth is outdoors.
    if (p.needs?.includes('warm') || p.needs?.includes('snow')) expect(p.setting).toBe('out');
    // The stock lines for cosy say it's warm, dry and indoors.
    if (p.setting === 'out') expect(Object.keys(p.moods)).not.toContain('cozy');
  });

  it('covers every mood with enough choices to pick three', () => {
    for (const m of MOODS) expect(places.filter((p) => p.moods[m]).length, m).toBeGreaterThanOrEqual(6);
  });
});

describe('the shape of the city', () => {
  const water = (east: number, north: number) => Math.min(...shape.lakes.map((l) => edgeDistance(l.outline, east, north)));

  it('has the lakes where the lakes are', () => {
    expect(water(0, 0)).toBeGreaterThan(0.2); // the Capitol is on dry land
    expect(water(-2, 2.5)).toBeLessThan(-0.5); // the middle of Mendota is not
    expect(water(1.2, -0.8)).toBeLessThan(-0.3); // nor the middle of Monona
    expect(shape.lakes.every((l) => l.outline.length >= 12 && l.outline.length % 2 === 0)).toBe(true);
  });

  it('keeps every place and venue out of the water', () => {
    // A pin more than a few hundred feet out into a lake means a bad coordinate.
    const soggy = [...places, ...venues]
      .map((p) => ({ name: 'name' in p ? p.name : p.match, ...offsetMiles(city.center, p) }))
      .filter((p) => water(p.east, p.north) < -0.08)
      .map((p) => p.name);
    expect(soggy).toEqual([]);
  });

  it('leaves no road stopping short in open water', () => {
    // A road that ends out in a lake, touching no other road, is a causeway with a piece missing.
    const ends = shape.roads.flatMap((r, i) => [[r[1]!, r[2]!, i], [r[r.length - 2]!, r[r.length - 1]!, i]] as const);
    const meets = (e: readonly [number, number, number]) =>
      shape.roads.some((r, i) => i !== e[2] && r.some((_, k) => k % 2 === 1 && Math.hypot(r[k]! - e[0], r[k + 1]! - e[1]) < 0.011));
    const adrift = ends.filter((e) => water(e[0], e[1]) < -0.02 && !meets(e)).map((e) => [e[0], e[1]]);
    expect(adrift).toEqual([]);
  });

  it('carries John Nolen Drive over Monona Bay in one piece', () => {
    // One road makes the crossing, from dry land to dry land: the scene builds its long bridge on it.
    const crossing = shape.roads.filter((r) => {
      let wet = 0;
      for (let i = 1; i + 3 < r.length; i += 2) {
        for (let k = 0; k < 10; k++) {
          const at = [r[i]! + ((r[i + 2]! - r[i]!) * k) / 10, r[i + 1]! + ((r[i + 3]! - r[i + 1]!) * k) / 10] as const;
          if (water(...at) < -0.012) wet += Math.hypot(r[i + 2]! - r[i]!, r[i + 3]! - r[i + 1]!) / 10;
        }
      }
      return wet > 0.35;
    });
    expect(crossing).toHaveLength(1);
    const [r] = crossing;
    expect(water(r![1]!, r![2]!)).toBeGreaterThan(0.03);
    expect(water(r![r!.length - 2]!, r![r!.length - 1]!)).toBeGreaterThan(0.03);
  });

  it('has houses in every town the app sends people to', () => {
    const { east, north, cell, rows } = shape.town!;
    const digit = (e: number, n: number) => Number(rows[Math.floor((n - north) / cell)]?.[Math.floor((e - east) / cell)] ?? 0);
    const empty = city.starts.filter((s) => {
      const p = offsetMiles(city.center, s);
      let sum = 0;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) sum += digit(p.east + i * cell, p.north + j * cell);
      return sum < 25;
    });
    expect(empty.map((s) => s.name)).toEqual([]);
  });

  it('keeps the small landmarks off the roads and out of the lakes', () => {
    const toRoad = (e: number, n: number) => Math.min(...shape.roads.flatMap((r) => Array.from({ length: (r.length - 3) / 2 }, (_, k) => {
      const [ax, ay, bx, by] = r.slice(1 + k * 2, 5 + k * 2) as [number, number, number, number];
      const t = Math.max(0, Math.min(1, ((e - ax) * (bx - ax) + (n - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      return Math.hypot(ax + (bx - ax) * t - e, ay + (by - ay) * t - n);
    })));
    const crowded = shape.landmarks.filter((m) => {
      const reach = SITES[m.kind]?.reach;
      return reach && (toRoad(m.east, m.north) < reach * 0.7 || water(m.east, m.north) < reach * 0.7);
    });
    expect(crowded.map((m) => m.name)).toEqual([]);
  });

  it('keeps State Street, the prairies and the marshes out of the lakes', () => {
    const { from, to, mall } = shape.promenade!;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (let d = 0; d <= long + mall!; d += 0.02) {
      const at = [from[0] + ((to[0] - from[0]) * d) / long, from[1] + ((to[1] - from[1]) * d) / long] as const;
      expect(water(...at)).toBeGreaterThan(0.05);
    }
    for (const g of shape.grounds!) expect(water(g.east, g.north), g.name).toBeGreaterThan(0.05);
  });

  it('lines State Street with its own buildings, on land, none on top of another', () => {
    const p = shape.promenade!;
    const boxes = p.stops!.map((s) => ({ ...s, ...stopAt(p, s) }));
    for (const s of boxes) expect(water(s.east, s.north), s.name).toBeGreaterThan(0.02);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const [u, v] = [alongStreet(p, a.east, a.north), alongStreet(p, b.east, b.north)];
        const clear = Math.abs(u.x - v.x) >= (a.w + b.w) / 2 - 1e-6 || Math.abs(u.z - v.z) >= (a.depth + b.depth) / 2 - 1e-6;
        expect(clear, `${a.name} and ${b.name}`).toBe(true);
      }
    }
    // And room for shops between them, on both sides.
    for (const side of [-1, 1] as const) expect(gaps(p, side).reduce((sum, [a, b]) => sum + b - a, 0)).toBeGreaterThan(0.1);
  });

  describe.each(shape.mainStreets!.map((m) => [m.name, m] as const))('%s', (_name, m) => {
    let n = 11;
    const plan = planMain(m, shape.roads.map((r) => r.slice(1)), (e, k) => water(e, k) > 0.012, () => (n = (n * 16807) % 2147483647) / 2147483647);

    it('follows its road, with shops down both sides and houses among them', () => {
      expect(plan.path.length).toBeGreaterThan(50);
      for (const side of [1, -1]) expect(plan.shops.filter((s) => s.side === side).length).toBeGreaterThan(5);
      expect(plan.homes.length).toBeGreaterThan(3);
    });

    it('has the buildings people know at their addresses, on the right side of the road', () => {
      expect(plan.stops.map((s) => s.name)).toEqual(m.stops!.map((s) => s.name));
      for (const s of plan.stops) {
        const real = m.stops!.find((x) => x.name === s.name)!;
        expect(Math.hypot(s.middle[0] - real.east, s.middle[1] - real.north), s.name).toBeLessThan(0.06);
        expect(water(...s.middle), s.name).toBeGreaterThan(0.012);
      }
    });

    it('stands none of it in the lake or on top of anything else', () => {
      const all = [
        ...plan.stops.map((s) => ({ name: s.name, at: s.middle, turn: s.turn, w: s.w, d: 0.036 })),
        ...plan.shops.map((s) => ({ name: `shop ${s.n}`, at: back(s, 0.0495), turn: s.turn, w: s.lot * 0.96, d: 0.045 })),
        ...plan.homes.map((h, i) => ({ name: `house ${i}`, at: [h.east, h.north] as [number, number], turn: h.turn, w: 0.054, d: 0.042 })),
      ];
      // Two rectangles are apart if, seen along some side of one of them, there is daylight between them.
      const apart = (a: (typeof all)[number], b: (typeof all)[number]) => [a.turn, a.turn + Math.PI / 2, b.turn, b.turn + Math.PI / 2].some((t) => {
        const reach = (r: typeof a) => (Math.abs(Math.cos(t - r.turn)) * r.w + Math.abs(Math.sin(t - r.turn)) * r.d) / 2;
        return Math.abs((b.at[0] - a.at[0]) * Math.cos(t) + (b.at[1] - a.at[1]) * Math.sin(t)) > reach(a) + reach(b) - 0.004;
      });
      // How far a spot is from the edge of the nearest river, drawn 0.045 across.
      const bank = (e: number, k: number) => Math.min(...shape.rivers.flatMap((r) => Array.from({ length: r.length / 2 - 1 }, (_, i) => {
        const [ax, ay, bx, by] = r.slice(i * 2, i * 2 + 4) as [number, number, number, number];
        const t = Math.max(0, Math.min(1, ((e - ax) * (bx - ax) + (k - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
        return Math.hypot(e - ax - t * (bx - ax), k - ay - t * (by - ay));
      }))) - 0.0225;
      for (const s of plan.stops) for (const u of [-0.5, 0.5]) for (const z of [0.026, 0.05, 0.074]) {
        const [e, k] = back(s, z);
        expect(bank(e + Math.cos(s.turn) * u * s.w, k + Math.sin(s.turn) * u * s.w), `${s.name} and the river`).toBeGreaterThan(0.004);
      }
      for (const [i, a] of all.entries()) {
        expect(water(...a.at), a.name).toBeGreaterThan(0.01);
        for (const b of all.slice(i + 1)) expect(apart(a, b), `${a.name} and ${b.name}`).toBe(true);
      }
    });
  });

  it('puts a show at the Orpheum or the Overture at that building, though the street is drawn further out than it is', () => {
    const p = shape.promenade!;
    for (const [match, name] of [['orpheum', 'Orpheum Theater'], ['overture', 'Overture Center for the Arts']] as const) {
      const v = offsetMiles(city.center, venues.find((x) => x.match === match)!);
      const s = p.stops!.find((x) => x.name === name)!;
      const at = alongStreet(p, ...drawnAt(p, v.east, v.north));
      expect(Math.abs(at.x - s.x), name).toBeLessThan(s.w / 2);
    }
    // Everywhere else is left where it is.
    expect(drawnAt(p, 1, 1)).toEqual([1, 1]);
    expect(drawnAt(p, 0, 0)).toEqual([0, 0]);
  });

  it('puts each secret where it belongs: two in Mendota, the rest on dry ground', () => {
    for (const s of shape.secrets!) {
      if (s.kind === 'liberty' || s.kind === 'serpent') expect(water(s.east, s.north), s.name).toBeLessThan(-0.1);
      else expect(water(s.east, s.north), s.name).toBeGreaterThan(0.05);
    }
  });

  it('sets out each campus with its buildings clear of one another, inside its grounds, and its skyways between real ones', () => {
    const campuses = shape.landmarks.filter((m) => m.halls);
    expect(campuses.map((m) => m.name)).toContain('Epic');
    for (const m of campuses) {
      const names = m.halls!.map((h) => h.name);
      expect(new Set(names).size).toBe(names.length);
      for (const link of m.links ?? []) for (const n of link) expect(names).toContain(n);
      for (const [i, a] of m.halls!.entries()) {
        expect(Math.hypot(a.x, a.z), a.name).toBeLessThan(SITES[m.kind]!.reach);
        for (const b of m.halls!.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.name} and ${b.name}`).toBeGreaterThan(0.035);
      }
    }
  });

  it('keeps the hills low: this is not mountain country', () => {
    for (const h of shape.hills!) expect(h.height / h.radius).toBeLessThan(0.2);
  });

  it('has nowhere to go on top of a hill, where a beacon would be buried', () => {
    const buried = [...places, ...venues].filter((p) => {
      const { east, north } = offsetMiles(city.center, p);
      return hillAt(shape, east, north) > 0.02;
    });
    expect(buried).toEqual([]);
    for (const r of shape.roads) for (let i = 1; i + 1 < r.length; i += 2) expect(hillAt(shape, r[i]!, r[i + 1]!)).toBeLessThan(0.02);
  });

  it('puts landmarks on land', () => {
    const soggy = shape.landmarks.filter((m) => m.kind !== 'woods' && water(m.east, m.north) < -0.05).map((m) => m.name);
    expect(soggy).toEqual([]);
  });
});
