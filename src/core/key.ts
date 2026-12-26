// What's on in the city today worth knowing about: the few things a visitor would
// want pointed out (a street fair, a market, the big show), not every band in
// every bar. Shown on the opening screen's map, each as a little scene of its own
// kind, and in a row under it.

import { openIntervals } from './hours';
import { happening, TUNING } from './match';
import { N, t } from './i18n';
import { daySaid, daysFrom, endOfDay, fmtAt, fmtFrom, fmtTime, fmtUntil, MIN, toLocal } from './time';
import type { Option } from './types';

/** How a thing is drawn on the map, and the icon beside it in the row. */
export type Look = 'fair' | 'market' | 'game' | 'music' | 'show' | 'kids' | 'talk' | 'outdoors' | 'other';
/** For a game, which ball the map bounces over it. */
export type Sport = 'hockey' | 'basketball' | 'football' | 'soccer' | 'baseball' | 'volleyball' | 'other';

export interface KeyEvent {
  option: Option;
  /** When it is on today: a dated event's own times, or a market's opening hours. */
  start: number;
  end: number;
  look: Look;
  sport?: Sport;
}

const LOOK_WORD: Record<Look, string> = { fair: N('Fair or festival'), market: N('Market'), game: N('Game'), music: N('Music'), show: N('Show'), kids: N('For kids'), talk: N('Talk or reading'), outdoors: N('Outdoors'), other: N('On today') };
const SPORT_WORD: Record<Sport, string> = { hockey: N('Hockey'), basketball: N('Basketball'), football: N('Football'), soccer: N('Soccer'), baseball: N('Baseball'), volleyball: N('Volleyball'), other: N('Game') };
/** What kind of thing it is, in a word or two: "Market", "Hockey". */
export const kindWord = (k: Pick<KeyEvent, 'look' | 'sport'>) => t(k.sport ? SPORT_WORD[k.sport] : LOOK_WORD[k.look]);

/** A fair or a festival out of doors: what the person who wondered what that street fair was would have wanted to know. */
const FAIR = /\b(fairs?|festivals?|fest|carnival|parade|block party|street party)\b/i;

const DANCE = /\b(danc\w*|dj|salsa|swing|tango|polka|contra|bachata|milonga|disco)\b/i;

const SPORTS: [Sport, RegExp][] = [
  ['hockey', /\bhockey\b/i],
  ['basketball', /\bbasketball\b/i],
  ['football', /\bfootball\b/i],
  ['soccer', /\b(soccer|fc)\b/i],
  ['baseball', /\b(baseball|softball)\b/i],
  ['volleyball', /\bvolleyball\b/i],
  ['other', /\b(roller derby|wrestling|lacrosse|rugby|gymnastics|swim meet|track meet)\b/i],
];

/**
 * A game is something played, not performed: the feed calls it one ("Game at Kohl Center"), it names a sport, or
 * it is listed as one side against another ("vs. Green Bay").
 */
export function sportOf(o: Option): Sport | null {
  if (o.category !== 'show') return null;
  const words = `${o.name} ${o.what} ${o.story}`;
  const named = SPORTS.find(([, re]) => re.test(words));
  if (named) return named[0];
  return /^Game at\b/.test(o.what) || /^vs\.?\s/i.test(o.story) ? 'other' : null;
}

export function lookOf(o: Option): Look {
  if (o.setting !== 'in' && FAIR.test(`${o.name} ${o.what}`)) return 'fair';
  if (o.category === 'market') return 'market';
  if (sportOf(o)) return 'game';
  // Balloons only for what is put on for children: "play" also covers dance nights and trivia.
  if (o.kids === 2 && (o.category === 'play' || o.category === 'show')) return 'kids';
  if (o.category === 'music' || (o.category === 'play' && DANCE.test(`${o.name} ${o.what}`))) return 'music';
  if (o.category === 'show') return 'show';
  if (o.category === 'talk' || o.category === 'museum' || o.category === 'library' || o.category === 'bookstore') return 'talk';
  if (o.setting === 'out') return 'outdoors';
  return 'other';
}

/** How much worth pointing out each kind is, before the particulars. */
const WEIGHT: Record<Look, number> = { fair: 6, market: 4.5, game: 3.5, show: 3.5, kids: 3, outdoors: 3, music: 2.5, talk: 2, other: 1.5 };

function weight(k: KeyEvent): number {
  const o = k.option;
  let w = WEIGHT[k.look];
  if (o.atBar) w -= 1; // a band in a bar is any night of the week
  if (o.oneOff) w += 1; // only today
  if (o.setting !== 'in') w += 1; // the kind of thing you'd see from the street
  return w + (o.gem ?? 0.5) * 2;
}

function keyed(option: Option, start: number, end: number): KeyEvent {
  const look = lookOf(option);
  return look === 'game' ? { option, start, end, look, sport: sportOf(option) ?? 'other' } : { option, start, end, look };
}

/**
 * One thing on for the rest of today, as the map's card shows it, whether or not it is among the key events: a dated
 * event you could still get to, or a market on the list on one of its days, from when it opens. Null if it is neither.
 */
export function keyEventFor(o: Option, now: number, tz: string): KeyEvent | null {
  const until = endOfDay(now, tz);
  if (o.when) {
    const { start, end } = o.when;
    const makeable = (o.dropIn ? end - 30 * MIN : start + TUNING.lateGraceMin * MIN) > now;
    return makeable && start < until ? keyed(o, start, end) : null;
  }
  if (o.category === 'market' && happening(o)) {
    const open = openIntervals(o, now, until, tz).find(([, e]) => e - 30 * MIN > now);
    if (open) return keyed(o, open[0], open[1]);
  }
  return null;
}

/** What a newsroom's pick adds. It settles a close call: half of what being on today only does, or being out of doors. */
const PICKED = 0.5;
/** A weekly night in a bar is on their list every week, so there it says nothing about tonight. */
const picked = (o: Option) => (o.picked && (o.oneOff || !o.atBar) ? PICKED : 0);

/**
 * Best first. A pick moves a thing up among its own kind only (this band before that one), in the places its kind
 * already had: it never puts a comedy night where the hockey was.
 */
function rank(all: KeyEvent[]): KeyEvent[] {
  const best = (extra: (o: Option) => number) => (a: KeyEvent, b: KeyEvent) =>
    weight(b) + extra(b.option) - weight(a) - extra(a.option) || a.start - b.start || a.option.id.localeCompare(b.option.id);
  const plain = [...all].sort(best(() => 0));
  const kinds = new Map<Look, KeyEvent[]>();
  for (const k of [...all].sort(best(picked))) kinds.set(k.look, [...(kinds.get(k.look) ?? []), k]);
  return plain.map((k) => kinds.get(k.look)!.shift()!);
}

/** No more than this many of one kind while there are other kinds to show. */
const PER_LOOK = 3;

/**
 * The key things on for the rest of today, one per venue, at most `max`, in the order of the day. Only what you
 * could still get to: something you can turn up to until near its end, a show until just after it starts.
 */
export function keyEvents(options: Option[], now: number, tz: string, max = 8): KeyEvent[] {
  const all = options.flatMap((o) => keyEventFor(o, now, tz) ?? []);
  const out: KeyEvent[] = [];
  const venues = new Set<string>();
  const per = new Map<Look, number>();
  // First with a cap on each kind, so a night of bands still leaves room for the one market; then without. What is
  // part of the ordinary week (a storytime, a cooking class) waits for all of that, and gets only seats left empty:
  // still capped, so a quiet Monday shows fewer things rather than a wall of storytimes.
  const once = rank(all.filter((k) => !k.option.everyday));
  const everyday = rank(all.filter((k) => k.option.everyday));
  for (const [list, capped] of [[once, true], [once, false], [everyday, true]] as const) {
    for (const k of list) {
      if (out.length >= max) break;
      const venue = `${k.option.lat.toFixed(3)},${k.option.lng.toFixed(3)}`;
      if (venues.has(venue) || (capped && (per.get(k.look) ?? 0) >= PER_LOOK)) continue;
      venues.add(venue);
      per.set(k.look, (per.get(k.look) ?? 0) + 1);
      out.push(k);
    }
  }
  return out.sort((a, b) => a.start - b.start || a.option.id.localeCompare(b.option.id));
}

/** Short, for the row: "On now" or "7:30 pm". */
export function whenShort(k: KeyEvent, now: number, tz: string): string {
  return k.start <= now ? t('On now') : fmtTime(k.start, tz);
}

/** A sentence, for the card: when to be there. */
export function whenLong(k: KeyEvent, now: number, tz: string): string {
  const today = daysFrom(k.start, now, tz) === 0;
  const vars = { at: fmtAt(k.start, tz), from: fmtFrom(k.start, tz), until: fmtUntil(k.end, tz), day: daySaid(k.start, now, tz) };
  // Something you can turn up to any time: a market, an open mic, a fair.
  if (k.option.dropIn || !k.option.when) {
    if (k.start <= now) return t('On now, {until}', vars);
    return today ? t('{From} {until}', { ...vars, From: cap1(vars.from) }) : t('{From} {day} {until}', { ...vars, From: cap1(vars.from) });
  }
  if (k.start <= now) return t('Started {at}', vars);
  if (today) return toLocal(k.start, tz).h >= 17 ? t('Starts {at} tonight', vars) : t('Starts {at}', vars);
  return t('Starts {at} {day}', vars);
}

const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
