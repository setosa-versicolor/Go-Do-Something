import { describe, expect, it } from 'vitest';
import { parseIntent, resolveStart } from '../src/core/intent';
import type { Live } from '../src/core/live';
import { momentStart, momentWhen, moments, nextShowers, NORMAL_HIGH, SHOWERS, WARM_BY } from '../src/core/moments';
import { sunFor } from '../src/core/sun';
import { HOUR, MIN, toLocal } from '../src/core/time';
import type { Weather } from '../src/core/weather';
import { city } from '../src/cities/madison';
import { TZ, at, weatherOf } from './helpers';

const live = (kp: { t: number; kp: number }[] = []): Live => ({ alerts: [], air: [], kp });
const sunOn = (t: number) => sunFor(t, city.center.lat, city.center.lng, TZ);
/** A flat week of weather, with cloud layers and wind on every hour; `edit` changes single hours. */
const week = (from: number, h: Parameters<typeof weatherOf>[1], more: { low?: number; mid?: number; high?: number; wind?: number } = {}, edit?: (x: Weather['hours'][number]) => Partial<Weather['hours'][number]>): Weather => {
  const w = weatherOf(from, h);
  return { ...w, hours: w.hours.map((x) => ({ ...x, cloudLow: more.low ?? 0, cloudMid: more.mid ?? 0, cloudHigh: more.high ?? 0, windMph: more.wind ?? 8, ...(edit?.(x) ?? {}) })) };
};
const friday = at(2026, 12, 11, 15); // the Friday before the Geminids
const kinds = (list: ReturnType<typeof moments>) => list.map((m) => m.kind);

describe('moments', () => {
  it('finds the Geminids on their peak night, under a clear sky, and says how to ask for it', () => {
    const list = moments(friday, week(friday, { tempF: 20 }), live(), city.center, TZ);
    const m = list.find((x) => x.kind === 'meteors')!;
    expect(m).toMatchObject({ tag: 'Geminid meteors', day: 2, say: 'stargazing outside sunday night', act: 'Somewhere dark' });
    expect(momentWhen(m, friday, TZ)).toBe('Sunday night');
    expect(momentStart(m, friday, TZ)).toBe('Sunday night');
    expect(m.line).toMatch(/^The Geminids peak Sunday night: dozens an hour/);
    expect(toLocal(m.start, TZ)).toMatchObject({ d: 13, h: 21 });
    // The words go through the parser like anything typed: Sunday, in the evening.
    expect(toLocal(resolveStart(parseIntent(m.say).start, friday, TZ), TZ)).toMatchObject({ d: 13, h: 19 });
    // Under low cloud there's nothing to see, so there's no moment.
    expect(kinds(moments(friday, week(friday, { tempF: 20 }, { low: 90 }), live(), city.center, TZ))).not.toContain('meteors');
  });

  it('puts the northern lights first when a strong storm meets an open sky, and never on an unknown forecast', () => {
    const tonight = at(2026, 12, 11, 22);
    const storm = live([{ t: tonight, kp: 7.33 }]);
    const list = moments(friday, week(friday, { tempF: 20 }), storm, city.center, TZ);
    expect(list[0]).toMatchObject({ kind: 'aurora', day: 0, say: 'stargazing outside tonight' });
    expect(momentWhen(list[0]!, friday, TZ)).toBe('Tonight');
    expect(kinds(moments(friday, week(friday, { tempF: 20 }), live([{ t: tonight, kp: 5 }]), city.center, TZ))).not.toContain('aurora');
    expect(kinds(moments(friday, week(friday, { tempF: 20 }), null, city.center, TZ))).not.toContain('aurora');
    expect(moments(friday, null, storm, city.center, TZ)).toEqual([]);
  });

  it('notices fresh snow by morning, and sends you sledding', () => {
    const fall = at(2026, 12, 12, 2);
    const w = week(friday, { tempF: 25 }, {}, (x) => ({ snowIn: x.t >= fall ? 5 : 0 }));
    const m = moments(friday, w, live(), city.center, TZ).find((x) => x.kind === 'snow')!;
    expect(m).toMatchObject({ tag: 'Fresh snow', day: 1, say: 'sledding tomorrow morning' });
    expect(m.line).toBe('About 5 inches of new snow by tomorrow morning. The sledding hills will be at their best.');
    expect(momentWhen(m, friday, TZ)).toBe('Tomorrow morning');
    expect(momentStart(m, friday, TZ)).toBe('tomorrow morning');
    expect(parseIntent(m.say).snow).toBe(true);
  });

  it('calls a warm winter day a moment by the month’s normal, and leaves summer heat alone', () => {
    const warm = NORMAL_HIGH[11]! + WARM_BY + 3;
    const m = moments(friday, week(friday, { tempF: warm }), live(), city.center, TZ).find((x) => x.kind === 'warm')!;
    expect(m.tag).toBe(`${Math.round(warm)}° in December`);
    expect(m.line).toMatch(/when 32° is normal/);
    expect(kinds(moments(friday, week(friday, { tempF: NORMAL_HIGH[11]! + 5 }), live(), city.center, TZ))).not.toContain('warm');
    const july = at(2026, 7, 8, 9);
    expect(kinds(moments(july, week(july, { tempF: 100 }), live(), city.center, TZ))).not.toContain('warm');
  });

  it('points out a sunset with high cloud to light, and asks for it by the sun’s time', () => {
    const noon = at(2026, 12, 11, 12);
    const m = moments(noon, week(noon, { tempF: 30 }, { mid: 50 }), live(), city.center, TZ).find((x) => x.kind === 'sunset')!;
    expect(m).toMatchObject({ day: 0, say: 'outside at sunset', tag: 'Good sunset' });
    const sunset = sunOn(noon).sunset;
    expect(momentWhen(m, noon, TZ)).toMatch(/^Today, 4:\d\d pm$/);
    expect(momentStart(m, noon, TZ)).toBe('today at sunset');
    expect(resolveStart(parseIntent(m.say).start, noon, TZ, sunOn)).toBe(sunset - 45 * MIN);
  });

  it('finds flat water on a summer morning', () => {
    const evening = at(2026, 7, 8, 20);
    const m = moments(evening, week(evening, { tempF: 70 }, { wind: 3 }), live(), city.center, TZ).find((x) => x.kind === 'calm')!;
    expect(m).toMatchObject({ day: 1, tag: 'Flat lakes', say: 'on the water tomorrow morning' });
    expect(parseIntent(m.say).kinds).toContain('water');
    expect(kinds(moments(evening, week(evening, { tempF: 70 }, { wind: 9 }), live(), city.center, TZ))).not.toContain('calm');
  });

  it('keeps one of each kind, rarest first', () => {
    const storm = live([{ t: at(2026, 12, 11, 22), kp: 8 }, { t: at(2026, 12, 13, 22), kp: 7 }]);
    const list = moments(friday, week(friday, { tempF: 52 }), storm, city.center, TZ);
    expect(new Set(kinds(list)).size).toBe(list.length);
    expect(kinds(list).slice(0, 2)).toEqual(['aurora', 'meteors']);
    expect(list[0]!.day).toBe(0); // the stronger storm
  });

  it('knows when each shower comes round next', () => {
    const next = nextShowers(friday, TZ);
    expect(next).toHaveLength(SHOWERS.length);
    expect(next[0]!.shower.name).toBe('Geminid');
    expect(toLocal(next[1]!.night, TZ)).toMatchObject({ y: 2027, mo: 1, d: 3 });
  });
});

describe('asking for a time by the sun', () => {
  it('reads "at sunset" and "for sunrise", and falls back to the plain part of the day without the sun', () => {
    const friday9 = at(2026, 12, 11, 9);
    const hint = parseIntent('outside tomorrow at sunset').start!;
    expect(hint).toMatchObject({ sun: 'sunset', dayOffset: 1 });
    expect(resolveStart(hint, friday9, TZ, sunOn)).toBe(sunOn(at(2026, 12, 12, 12)).sunset - 45 * MIN);
    expect(resolveStart(parseIntent('a walk for sunrise saturday').start, friday9, TZ, sunOn)).toBe(sunOn(at(2026, 12, 12, 12)).sunrise - 30 * MIN);
    // Today's sunset already gone: now, never the past.
    const late = at(2026, 12, 11, 18);
    expect(resolveStart(parseIntent('at sunset').start, late, TZ, sunOn)).toBe(late);
    // "Sunset" alone is still a mood, not a time.
    expect(parseIntent('sunset outside').start).toBeUndefined();
    expect(resolveStart(parseIntent('at sunset').start, friday9, TZ)).toBe(friday9);
    void HOUR;
  });
});
