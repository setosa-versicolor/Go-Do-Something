import { describe, expect, it } from 'vitest';
import { FRESH_DAYS, lakesUnderIce, loadLakes, readIceStatus, type LakesFile } from '../src/core/lakes';
import { ice, shape } from '../src/cities/madison';
import { TZ, at } from './helpers';

const called = ['Lake Mendota', 'Lake Monona', 'Lake Wingra'];
/** The office's page, as much of it as matters: each lake, a colon, and its state. */
const page = (m: string, mo: string, w: string) =>
  `<h2>Madison Lake Ice Status (2026-2027 Season)</h2><p><strong>Lake Mendota</strong>: ${m}<br><strong>Lake Monona</strong>&nbsp;: <span>${mo}</span><br>Lake Wingra : ${w}</p>`;
const file = (checkedAt: number, lakes: LakesFile['lakes']): LakesFile => ({ checkedAt: new Date(checkedAt).toISOString(), source: ice.source, lakes });

describe('lake ice', () => {
  it('reads each lake’s state from the office’s page, and leaves out what it can’t read', () => {
    expect(readIceStatus(page('Open', 'Open', 'Open'), called)).toEqual({ 'Lake Mendota': 'open', 'Lake Monona': 'open', 'Lake Wingra': 'open' });
    expect(readIceStatus(page('Open', 'Frozen (December 28)', 'Ice-covered'), called)).toEqual({ 'Lake Mendota': 'open', 'Lake Monona': 'frozen', 'Lake Wingra': 'frozen' });
    expect(readIceStatus(page('Closed', 'Thawed', 'Partly frozen'), called)).toEqual({ 'Lake Mendota': 'frozen', 'Lake Monona': 'open' });
    expect(readIceStatus('<p>Nothing about the lakes here.</p>', called)).toEqual({});
  });

  it('follows a recent call, lake by lake, and the lake that follows another', () => {
    const now = at(2026, 12, 20, 21);
    // Wingra has closed, so Waubesa has too; the big lakes are still open.
    expect(lakesUnderIce(file(now - 3_600_000, { 'Lake Mendota': 'open', 'Lake Monona': 'open', 'Lake Wingra': 'frozen' }), ice.lakes, now, TZ)).toEqual(['Lake Wingra', 'Lake Waubesa']);
    // Monona has closed while Wingra, oddly, is open: Waubesa goes with Wingra.
    expect(lakesUnderIce(file(now, { 'Lake Mendota': 'open', 'Lake Monona': 'frozen', 'Lake Wingra': 'open' }), ice.lakes, now, TZ)).toEqual(['Lake Monona']);
    // A warm afternoon in January doesn't open a frozen lake, and a cold night in December doesn't close an open one.
    const jan = at(2027, 1, 20, 15);
    expect(lakesUnderIce(file(jan, { 'Lake Mendota': 'frozen', 'Lake Monona': 'frozen', 'Lake Wingra': 'frozen' }), ice.lakes, jan, TZ)).toHaveLength(4);
    const dec = at(2026, 12, 11, 2);
    expect(lakesUnderIce(file(dec, { 'Lake Mendota': 'open', 'Lake Monona': 'open', 'Lake Wingra': 'open' }), ice.lakes, dec, TZ)).toEqual([]);
  });

  it('falls back to each lake’s usual stretch of ice without a recent call', () => {
    const usual = (y: number, mo: number, d: number) => lakesUnderIce(null, ice.lakes, at(y, mo, d, 12), TZ);
    expect(usual(2026, 11, 20)).toEqual([]);
    expect(usual(2026, 12, 15)).toEqual(['Lake Wingra', 'Lake Waubesa']);
    expect(usual(2026, 12, 31)).toEqual(['Lake Monona', 'Lake Wingra', 'Lake Waubesa']);
    expect(usual(2027, 2, 1)).toEqual(['Lake Mendota', 'Lake Monona', 'Lake Wingra', 'Lake Waubesa']);
    expect(usual(2027, 3, 23)).toEqual(['Lake Mendota']);
    expect(usual(2027, 7, 4)).toEqual([]);
    // A call more than a few days old is no better than the usual dates; a lake the call left out has its usual dates.
    const now = at(2027, 2, 1, 12);
    expect(lakesUnderIce(file(now - (FRESH_DAYS + 1) * 86_400_000, { 'Lake Mendota': 'open' }), ice.lakes, now, TZ)).toHaveLength(4);
    expect(lakesUnderIce(file(now, { 'Lake Mendota': 'open' }), ice.lakes, now, TZ)).toEqual(['Lake Monona', 'Lake Wingra', 'Lake Waubesa']);
  });

  it('names every lake on the map, and only lakes on the map', () => {
    expect(ice.lakes.map((l) => l.name).sort()).toEqual(shape.lakes.map((l) => l.name).sort());
    for (const l of ice.lakes) if ('like' in l) expect(ice.lakes.some((x) => x.name === l.like && !('like' in x))).toBe(true);
  });

  it('takes lakes.json only when it is one', () => {
    const f = { checkedAt: '2026-12-11T13:52:21.193Z', source: ice.source, lakes: { 'Lake Mendota': 'open', 'Lake Wingra': 'slushy' } };
    expect(loadLakes(f)).toEqual({ ...f, lakes: { 'Lake Mendota': 'open' } });
    expect(loadLakes({ lakes: {} })).toBeNull();
    expect(loadLakes(null)).toBeNull();
  });
});
