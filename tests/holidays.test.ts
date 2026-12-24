import { describe, expect, it } from 'vitest';
import { holidayOn } from '../src/core/holidays';
import { openIntervals, span } from '../src/core/hours';
import { match, statusLine } from '../src/core/match';
import { applyReviews, reviewQueue } from '../src/core/reviews';
import { places } from '../src/cities/madison';
import { at, option, request, TZ, world } from './helpers';

const seen = { checked: '2026-12-01', source: 'https://example.org/hours' };
const bare = option({ id: 'bar', hoursTrust: 'unverified', rules: [{ hours: 'daily 10:00-22:00' }] });
const bar = (review = {}) => applyReviews([bare], { bar: { ...seen, ...review } }, at(2026, 12, 20, 12))[0]!;
const open = (o: ReturnType<typeof bar>, mo: number, d: number, y = 2026) => openIntervals(o, at(y, mo, d, 0), at(y, mo, d, 23, 59), TZ).map(([a, b]) => (b - a) / 3_600_000);
const card = (o: ReturnType<typeof bar>, mo: number, d: number) => {
  const now = at(2026, mo, d, 12);
  const r = match(request(now), world({ options: [o] }));
  return { line: r.picks[0] && statusLine(r.picks[0], now, TZ), note: r.note };
};

describe('days that differ', () => {
  it('knows which holidays move', () => {
    const on = (mo: number, d: number, dow: number) => holidayOn({ mo, d, dow })?.name;
    expect([on(11, 26, 4), on(11, 19, 4), on(5, 31, 1), on(5, 24, 1), on(9, 7, 1), on(9, 14, 1)]).toEqual(['Thanksgiving', undefined, 'Memorial Day', undefined, 'Labor Day', undefined]);
  });

  it('a dated entry closes a place, or gives it other hours, on those days only', () => {
    const o = bar({ dates: [{ on: '2026-12-19..2026-12-22' }, { on: '2026-12-24', hours: 'daily 10:00-15:00' }] });
    expect(open(o, 12, 18)).toEqual([12]);
    expect(open(o, 12, 19)).toEqual([]);
    expect(open(o, 12, 22)).toEqual([]);
    expect(open(o, 12, 23)).toEqual([12]);
    expect(open(o, 12, 24)).toEqual([5]);
  });

  it('on Christmas Day nothing indoors is taken to be open unless it has said so; a park is', () => {
    expect(open(bar(), 12, 25)).toEqual([]);
    expect(open(bar({ dates: [{ on: '2026-12-25', hours: 'daily 12:00-20:00' }] }), 12, 25)).toEqual([8]);
    expect(open(option({ id: 'park', setting: 'out' }), 12, 25)).not.toEqual([]);
    expect(card(bar(), 12, 25).note).toMatch(/^Christmas Day: I've left out/);
  });

  it('on other holidays checked hours are only "usually", and the note says to check', () => {
    expect(card(bar(), 12, 23)).toMatchObject({ line: expect.stringMatching(/^Open until/) });
    expect(card(bar(), 12, 23).note ?? '').not.toMatch(/check before/);
    expect(card(bar(), 12, 24)).toMatchObject({ line: expect.stringMatching(/^Usually open/), note: expect.stringMatching(/^Christmas Eve: .*check before/) });
  });

  it('what a place has said about the day itself is fact, even when its weekly hours are not', () => {
    const o = bar({ unsure: true, dates: [{ on: '2026-12-24', hours: 'daily 10:00-15:00' }] });
    expect(card(o, 12, 24).line).toMatch(/^Open until 3 pm/);
    expect(card(o, 12, 24).note ?? '').not.toMatch(/check before/);
    expect(card(o, 12, 23).line).toMatch(/^Usually open/);
  });

  it('an unsure review stays in the queue, with the day it was last looked at', () => {
    expect(reviewQueue([bare], { bar: { ...seen, unsure: true } }, at(2026, 12, 20, 12))).toEqual([{ id: 'bar', name: 'bar', lastChecked: '2026-12-01' }]);
  });

  it('rejects a bad date', () => {
    for (const on of ['Dec 24', '2026-13-01', '2026-12-24..2026-12-20']) expect(() => span(on)).toThrow(/Bad date/);
    expect(() => bar({ dates: [{ on: '2026-12-24', hours: 'closed' }] })).toThrow();
  });

  it('the Rathskeller is shut for winter break', () => {
    const r = places.find((p) => p.id === 'rathskeller')!;
    expect(openIntervals(r, at(2027, 1, 5, 9), at(2027, 1, 5, 22), TZ)).toEqual([]);
    expect(openIntervals(r, at(2027, 1, 12, 9), at(2027, 1, 12, 22), TZ)).toHaveLength(1);
  });
});
