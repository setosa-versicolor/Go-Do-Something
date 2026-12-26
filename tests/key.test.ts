import { describe, expect, it } from 'vitest';
import { keyEventFor, keyEvents, lookOf, sportOf, whenLong, whenShort } from '../src/core/key';
import { HOUR, MIN } from '../src/core/time';
import { places } from '../src/cities/madison';
import type { Option } from '../src/core/types';
import { at, option, TZ } from './helpers';

// The key things on today, for the map on the opening screen.

const thu = (h: number, mi = 0) => at(2026, 12, 10, h, mi);
let spot = 0;
/** A dated event at its own venue, unless one is given. */
const ev = (id: string, h: number, over: Partial<Option> = {}): Option =>
  option({ id, name: id, kind: 'event', category: 'music', dropIn: false, rules: undefined, minutes: [60, 120], lat: 43.05 + (spot++ % 97) * 0.002, when: { start: thu(h), end: thu(h) + 2 * HOUR }, ...over });

describe('how a thing on today is drawn', () => {
  it('knows a fair from a market from a show', () => {
    expect(lookOf(ev('a', 12, { name: 'Elm Street Fair', setting: 'out' }))).toBe('fair');
    expect(lookOf(ev('a', 12, { what: 'A block party on Willy Street', setting: 'both' }))).toBe('fair');
    expect(lookOf(ev('a', 12, { name: 'Holiday Market', category: 'market' }))).toBe('market');
    // Indoors, a "festival" is a market with a grander name, not a Ferris wheel.
    expect(lookOf(ev('a', 12, { name: 'Winter Design Festival', category: 'market', setting: 'in' }))).toBe('market');
    expect(lookOf(ev('a', 12, { category: 'show', kids: 2 }))).toBe('kids');
    expect(lookOf(ev('a', 12, { category: 'show', kids: 1 }))).toBe('show');
    expect(lookOf(ev('a', 12, { category: 'play', kids: 2 }))).toBe('kids');
    // "Play" is also a dance night or a quiz: notes for the dancing, and no balloons for the bar.
    expect(lookOf(ev('a', 12, { category: 'play', name: 'Salsa Night', what: 'Dancing at a bar' }))).toBe('music');
    expect(lookOf(ev('a', 12, { category: 'play', name: 'Rebulú, DJ Someone' }))).toBe('music');
    expect(lookOf(ev('a', 12, { category: 'play', name: 'Pub Trivia' }))).toBe('other');
    expect(lookOf(ev('a', 12))).toBe('music');
    expect(lookOf(ev('a', 12, { category: 'talk' }))).toBe('talk');
    expect(lookOf(ev('a', 12, { category: 'trail', setting: 'out' }))).toBe('outdoors');
  });

  it('knows a game from a show, and which ball it is played with', () => {
    // The feed files a game under shows, as "Game at" the arena.
    const hockey = ev('a', 19, { category: 'show', name: "UW Men's Hockey vs. Michigan", what: 'Game at Kohl Center' });
    expect(lookOf(hockey)).toBe('game');
    expect(sportOf(hockey)).toBe('hockey');
    expect(sportOf(ev('a', 19, { category: 'show', name: 'Badgers Basketball', what: 'Game at Kohl Center' }))).toBe('basketball');
    expect(sportOf(ev('a', 19, { category: 'show', name: 'Forward Madison FC', what: 'Show at Breese Stevens Field' }))).toBe('soccer');
    // A minor-league team whose listing reads like a show, but starts "vs.".
    const capitols = ev('a', 19, { category: 'show', name: 'Madison Capitols', what: 'Show at Wings Arena', story: 'vs. Green Bay Gamblers' });
    expect(lookOf(capitols)).toBe('game');
    expect(sportOf(capitols)).toBe('other');
    expect(keyEvents([capitols], thu(13), TZ)[0]).toMatchObject({ look: 'game', sport: 'other' });
    // Not a game: a DJ night billed as one act "vs." another, or a play.
    expect(lookOf(ev('a', 21, { category: 'music', name: 'Funk Night', story: 'vs. the world' }))).toBe('music');
    expect(lookOf(ev('a', 19, { category: 'show', name: 'A Christmas Carol', what: 'Show at Overture Center' }))).toBe('show');
    expect(sportOf(ev('a', 19, { category: 'show', name: 'A Christmas Carol' }))).toBeNull();
    expect(keyEvents([ev('carol', 19, { category: 'show' })], thu(13), TZ)[0]!.sport).toBeUndefined();
  });
});

describe('the key events of the day', () => {
  it('puts the fair and the market ahead of the bands in bars, and shows them in the order of the day', () => {
    const bars = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map((id, i) => ev(id, 19 + (i % 3), { atBar: true }));
    const fair = ev('fair', 11, { name: 'Street Fair', setting: 'out', dropIn: true, when: { start: thu(11), end: thu(18) } });
    const market = ev('market', 16, { category: 'market', name: 'Holiday Market', dropIn: true });
    const list = keyEvents([...bars, fair, market], thu(13), TZ, 4);
    expect(list.map((k) => k.option.id).slice(0, 2)).toEqual(['fair', 'market']);
    expect(list).toHaveLength(4);
    expect(list.map((k) => k.start)).toEqual([...list.map((k) => k.start)].sort((a, b) => a - b));
  });

  it('keeps to three of a kind while there are other kinds, and fills up with more when there are not', () => {
    const bands = Array.from({ length: 6 }, (_, i) => ev(`band${i}`, 19));
    const mixed = keyEvents([...bands, ev('play', 19, { category: 'show' })], thu(13), TZ, 4);
    expect(mixed.filter((k) => k.look === 'music')).toHaveLength(3);
    expect(keyEvents(bands, thu(13), TZ, 5)).toHaveLength(5);
  });

  it('lets a newsroom’s pick settle a close call among its own kind, and no more', () => {
    const shown = (list: Option[], max = 8) => keyEvents(list, thu(13), TZ, max).map((k) => k.option.id);
    const bands = (over: Partial<Option>) => [ev('a', 19), ev('b', 19), ev('c', 19), ev('z', 19, over)];
    expect(shown(bands({}), 3)).toEqual(['a', 'b', 'c']);
    expect(shown(bands({ picked: true }), 3)).toEqual(['a', 'b', 'z']);
    // Being on today only, or being in a hall and not a bar, still counts for more.
    const once = bands({ picked: true }).map((o) => (o.id === 'z' ? o : { ...o, oneOff: true }));
    expect(shown(once, 3)).toEqual(['a', 'b', 'c']);
    expect(shown(bands({ picked: true, atBar: true, oneOff: false }), 3)).toEqual(['a', 'b', 'c']);
    // It never takes another kind's place: the show stays, whichever band is picked.
    const play = ev('play', 20, { category: 'show' });
    expect(shown([...bands({ picked: true }), play], 1)).toEqual(['play']);
    // Nor does it move a routine program into a seat something else has.
    expect(shown([...bands({ picked: true, everyday: true })], 3)).toEqual(['a', 'b', 'c']);
  });

  it('shows one thing per venue', () => {
    const here = { lat: 43.07, lng: -89.38 };
    expect(keyEvents([ev('early', 18, here), ev('late', 21, here)], thu(13), TZ)).toHaveLength(1);
  });

  it('leaves out what has been missed, and what is not today', () => {
    const list = keyEvents([
      ev('started', 13, { when: { start: thu(13), end: thu(15) } }), // a show that began half an hour ago
      ev('dropin', 12, { dropIn: true, when: { start: thu(12), end: thu(17) } }), // you can still turn up
      ev('nearly-over', 11, { dropIn: true, when: { start: thu(11), end: thu(13, 50) } }),
      ev('tomorrow', 12, { when: { start: thu(12) + 24 * HOUR, end: thu(14) + 24 * HOUR } }),
    ], thu(13, 30), TZ);
    expect(list.map((k) => k.option.id)).toEqual(['dropin']);
  });

  it('includes a market from the list on its day, timed to its hours', () => {
    // It's on the square Saturdays, 6:15 am to 1:45 pm.
    const sat = at(2026, 7, 11, 5);
    const list = keyEvents(places, sat, TZ);
    const dane = list.find((k) => k.option.id === 'farmers-market');
    expect(dane).toMatchObject({ look: 'market', start: at(2026, 7, 11, 6, 15), end: at(2026, 7, 11, 13, 45) });
    expect(whenShort(keyEvents(places, at(2026, 7, 11, 9), TZ).find((k) => k.option.id === 'farmers-market')!, at(2026, 7, 11, 9), TZ)).toBe('On now');
    expect(keyEvents(places, at(2026, 7, 11, 13, 30), TZ).find((k) => k.option.id === 'farmers-market')).toBeUndefined(); // packing up
    // Not on a Tuesday, and not ordinary places that are always there.
    expect(keyEvents(places, at(2026, 7, 14, 7), TZ).find((k) => k.option.id === 'farmers-market')).toBeUndefined();
    expect(list.every((k) => k.option.category === 'market')).toBe(true);
  });
});

describe('saying when', () => {
  const k = (o: Option) => keyEvents([o], thu(13), TZ)[0]!;

  it('tells a show from something you can turn up to', () => {
    expect(whenLong(k(ev('show', 19, { when: { start: thu(19, 30), end: thu(21, 30) } })), thu(13), TZ)).toBe('Starts at 7:30 pm tonight');
    expect(whenLong(k(ev('matinee', 14)), thu(13), TZ)).toBe('Starts at 2 pm');
    expect(whenLong(k(ev('fair', 11, { dropIn: true, when: { start: thu(11), end: thu(18) } })), thu(13), TZ)).toBe('On now, until 6 pm');
    expect(whenLong(k(ev('market', 16, { dropIn: true, when: { start: thu(16), end: thu(20) } })), thu(13), TZ)).toBe('From 4 pm until 8 pm');
  });

  it('is short in the row', () => {
    expect(whenShort(k(ev('fair', 11, { dropIn: true, when: { start: thu(11), end: thu(18) } })), thu(13), TZ)).toBe('On now');
    expect(whenShort(k(ev('show', 19, { when: { start: thu(19, 30), end: thu(21) } })), thu(13), TZ)).toBe('7:30 pm');
  });

  it('keeps a show you could still just make', () => {
    const late = ev('late', 13, { when: { start: thu(13), end: thu(15) } });
    expect(keyEvents([late], thu(13) + 5 * MIN, TZ)).toHaveLength(1);
    expect(whenLong(keyEvents([late], thu(13) + 5 * MIN, TZ)[0]!, thu(13) + 5 * MIN, TZ)).toBe('Started at 1 pm');
  });

  it('gives the card for any one thing on today, key event or not, as a link opens it', () => {
    // Nine bands: only eight make the list, but a link to the ninth still opens its card.
    const bands = Array.from({ length: 9 }, (_, i) => ev(`band-${i}`, 19));
    const shown = new Set(keyEvents(bands, thu(13), TZ).map((k) => k.option.id));
    const left = bands.find((b) => !shown.has(b.id))!;
    expect(keyEventFor(left, thu(13), TZ)).toMatchObject({ option: left, start: thu(19), end: thu(21), look: 'music' });
    expect(whenLong(keyEventFor(left, thu(13), TZ)!, thu(13), TZ)).toBe('Starts at 7 pm tonight');
    // A market on its day; nothing for one that's missed, tomorrow's, or a place that's always there.
    const dane = places.find((p) => p.id === 'farmers-market')!;
    expect(keyEventFor(dane, at(2026, 7, 11, 9), TZ)).toMatchObject({ look: 'market' });
    expect(keyEventFor(ev('gone', 9), thu(13), TZ)).toBeNull();
    expect(keyEventFor(ev('later', 12, { when: { start: thu(12) + 24 * HOUR, end: thu(14) + 24 * HOUR } }), thu(13), TZ)).toBeNull();
    expect(keyEventFor(places.find((p) => p.category === 'cafe')!, thu(13), TZ)).toBeNull();
  });
});
