import { describe, expect, it } from 'vitest';
import { places, shape } from '../src/cities/madison';
import { hoods } from '../src/cities/madison/es';
import { plan } from '../src/ui/tour';

const reels = shape.flyover!;
const scenes = reels.flatMap((r, i) => r.map((s, j) => [`reel ${i + 1}, scene ${j + 1}: ${s.name || 'the boat'}`, s] as const));

describe('the flyover', () => {
  it.each(scenes)('%s can be filmed', (_name, s) => {
    expect(s.seconds ?? 9).toBeGreaterThanOrEqual(6);
    expect(s.seconds ?? 9).toBeLessThanOrEqual(12);
    if (!('follow' in s && s.follow === 'boat')) {
      expect(s.name).not.toBe('');
      // The part of town is one the cards know, or words that Spanish has too.
      expect(s.area in hoods || places.some((p) => p.hood === s.area) || shape.lakes.some((l) => l.name === s.area)).toBe(true);
    }
    // A turn is slow, and goes the short way round: 350 to 20 is written 350 to 380.
    const bearing = 'stand' in s || 'follow' in s ? 0 : 2;
    expect(Math.abs(s.to[bearing]! - s.from[bearing]!)).toBeLessThan(75);
    for (const v of [s.from, s.to]) {
      if ('stand' in s) {
        expect(s.stand[2]).toBeGreaterThan(0.03);
        expect(v[2]).toBeGreaterThanOrEqual(1);
        continue;
      }
      // Off the ground, and not with its nose against the wall.
      const [tilt, miles, up] = 'follow' in s ? [v[1]!, v[2]!, 0.05] : [v[3]!, v[4]!, v[5] ?? 0];
      expect(miles).toBeGreaterThan(0.12);
      expect(up + miles * Math.sin((tilt * Math.PI) / 180)).toBeGreaterThan(0.05);
    }
  });

  it('sets the day’s events among the scenes: two at most, never first, never together', () => {
    const on = (n: number) => Array.from({ length: n }, (_, i) => ({ over: 'On today', name: `Event ${i}` }));
    const at = (stops: ReturnType<typeof plan>) => stops.flatMap((s, i) => ('live' in s.shot ? [i] : []));
    for (const which of reels.keys()) {
      expect(plan(reels, which, []).length).toBe(reels[which]!.length);
      expect(at(plan(reels, which, on(1)))).toEqual([2]);
      expect(at(plan(reels, which, on(5)))).toEqual([2, 6]);
    }
  });

  it('goes round the reels', () => {
    expect(plan(reels, reels.length, [])).toEqual(plan(reels, 0, []));
    expect(plan([], 0, [])).toEqual([]);
  });
});
