// Turn whatever the person said — typed words or tapped chips, which are just
// canned words — into a structured Intent. One parser, one path. Deterministic
// and inspectable: `heard` lists exactly which phrases were understood.

import type { Category, Mood } from './types';
import { getLang, type Lang } from './i18n';
import { ANYTIME_ES, durationEs, FALSE_FRIENDS, LEXICON_ES, plain, startEs } from './intent-es';
import { fromLocal, localDatePlus, toLocal } from './time';

export interface StartHint {
  /** Days from today, or a weekday 0-6 to find next. */
  dayOffset?: number;
  weekday?: number;
  /** Minutes from midnight. */
  at?: number;
  /** "At sunset", "for sunrise": the time is the sun's, and only the day's date can say when that is. */
  sun?: 'sunset' | 'sunrise';
}

export interface Intent {
  moods: Partial<Record<Mood, number>>;
  /** Kinds of place asked for by name ("coffee", "a bar", "a museum"). A boost, never a wall. */
  kinds: Category[];
  withKids: boolean;
  cheap: boolean;
  inside: boolean;
  /** Asked to be outdoors, in so many words. A wall, like `inside`: nothing wholly indoors. */
  outside: boolean;
  /**
   * Who's coming along, as moods. A lean only: it shades the order of what was
   * asked for, and never lets in something that wasn't.
   */
  company?: Partial<Record<Mood, number>>;
  surprise: boolean;
  /** Only what is specifically on that day: dated events and markets. A wall, unlike moods. */
  today: boolean;
  /** Asked for something that needs snow on the ground (sledding, skiing). Said out loud when there isn't any. */
  snow: boolean;
  /** "Any time today", "later today": the outing can be whenever things are on that day, not only from now. */
  anytime: boolean;
  /** A vibe id from vibes.ts. A lean, never a wall. */
  vibe?: string;
  durationMin?: number;
  start?: StartHint;
  /** Phrases we understood, for the UI ("Heard: …") and debugging. */
  heard: string[];
  /** The person said something and we understood none of it. Never silent. */
  lost: boolean;
}

interface Entry {
  re: RegExp;
  moods?: Partial<Record<Mood, number>>;
  kinds?: Category[];
  flag?: 'withKids' | 'cheap' | 'inside' | 'outside' | 'surprise' | 'today' | 'snow';
}

// Order doesn't matter; every entry is tried. Keep phrases human, not clever.
const LEXICON: Entry[] = [
  { re: /\b(think|clear my head|quiet|alone|solo|by myself|peace|calm|reflect|decompress|read(ing)?|journal|write|writing|sad|stressed|overwhelmed|restless)\b/, moods: { think: 1 } },
  { re: /\b(date|romantic|anniversary|girlfriend|boyfriend|wife|husband|partner|impress)\b/, moods: { date: 1 } },
  { re: /\b(kids?|child(ren)?|toddlers?|teens?|teenagers?|family|son|daughter|nephew|niece|little ones?)\b/, moods: { kids: 1 }, flag: 'withKids' },
  { re: /\b(visit(ing|or|ors)?|in town|out[- ]of[- ]town(ers?)?|guests?|parents|show (them|him|her) (around|madison)|tourist|first time)\b/, moods: { showoff: 1 } },
  // Every way of saying it: "hike", "hikes", "hiking". (The words are matched whole, so each form must be listed.)
  { re: /\b(burn (off )?energy|walk(s|ing)?|hik(e|es|ing)|run(s|ning)?|jog(ging)?|bik(e|es|ing)|cycl(e|ing)|ride|paddl(e|ing)|paddleboard(ing)?|kayak(s|ing)?|canoe(s|ing)?|swim(ming)?|exercise|active|move|stretch my legs|sled(s|ding)?|ski(s|ing)?|snowshoe(s|ing)?)\b/, moods: { move: 1 } },
  { re: /\b(sled(s|ding)?|ski(s|ing)?|snowshoe(s|ing)?)\b/, flag: 'snow' },
  { re: /\b(beach(es)?|swim(ming)?|kayak(s|ing)?|canoe(s|ing)?|paddl(e|ing)|paddleboard(ing)?|on the water)\b/, moods: { nature: 1 }, kinds: ['water'] },
  { re: /\b(hungry|eat(s|ing)?|food|lunch|dinner|supper|breakfast|brunch|bite|snacks?|starving|pizza|tacos?|burgers?|sushi|ramen|noodles|dumplings|sandwich(es)?|bbq|barbecue|fish fry|(cheese )?curds)\b/, moods: { eat: 1 }, kinds: ['food', 'market'] },
  { re: /\b(drinks?|drinking|beers?|cocktails?|bars?|wine|pints?|nightcap|brewery|breweries|brewpub|taproom|cider|happy hour)\b/, moods: { drink: 1 }, kinds: ['bar'] },
  { re: /\b(coffee|cafe|café|tea|espresso|caffeine)\b/, moods: { cozy: 0.7, think: 0.5 }, kinds: ['cafe'] },
  { re: /\b(ice cream|dessert|sweet|treat|donuts?|pastry)\b/, moods: { eat: 0.8 }, kinds: ['treat'] },
  { re: /\b(learn|museum|art|history|science|culture|books?|bookstore|library|lecture|curious|nerd(y)?|ideas|gallery|exhibit\w*|talk|reading)\b/, moods: { learn: 1 }, kinds: ['museum', 'bookstore', 'library', 'talk'] },
  { re: /\b(outside|outdoors?|nature|fresh air|trees|woods|lakes?|water|parks?|sun(ny|shine)?|sunset|sunrise|birds?|birding|stars|stargaz\w*|picnic|flowers)\b/, moods: { nature: 1 } },
  { re: /\b(views?|lookout|overlook|skyline|vista)\b/, moods: { nature: 1 }, kinds: ['view'] },
  { re: /\b(gardens?|botanical|flowers)\b/, moods: { nature: 1 }, kinds: ['garden'] },
  { re: /\b(zoo|animals)\b/, moods: { kids: 0.6, nature: 0.6 }, kinds: ['play'] },
  { re: /\b(farmers'? markets?|markets?)\b/, moods: { eat: 0.6, lively: 0.4 }, kinds: ['market'] },
  { re: /\b(rain(y|ing)?|cold|freezing|snow(y|ing)?|cozy|warm up|hide|shelter|gloomy|grey|gray)\b/, moods: { cozy: 1 } },
  { re: /\b(inside|indoors?|rain(y|ing)?|storm(y|ing)?)\b/, flag: 'inside' },
  { re: /\b(outside|outdoors?|fresh air|open air|al fresco)\b/, flag: 'outside' },
  { re: /\b(friends?|group|people|music|live|show|concert|danc(e|es|ing)|loud|fun|party|social|celebrat\w+|birthday|crowd|night ?life|go(ing)? out|karaoke|trivia|open mic|dj)\b/, moods: { lively: 1 } },
  { re: /\b(music|concerts?|bands?|jazz|shows?|comedy|theat(er|re)|films?|movies?|stage|open mic)\b/, moods: { lively: 1 }, kinds: ['music', 'show'] },
  { re: /\b(play|games?|arcade|pinball|bowling|mini ?golf|climb(ing)?|bouldering|billiards|darts|shuffleboard|board games)\b/, moods: { lively: 0.6, move: 0.5 }, kinds: ['play'] },
  { re: /\b(weird|odd|strange|different|unusual|hidden|secret|never been|new to me|something new|bored)\b/, moods: { odd: 1 } },
  { re: /\b(relax(ing)?|chill|unwind|low[- ]key|laid[- ]back|mellow|study(ing)?|homework|laptop|somewhere to work|work remotely)\b/, moods: { think: 0.7, cozy: 0.6 } },
  { re: /\b(architecture|landmarks?|frank lloyd wright)\b/, moods: { learn: 1, showoff: 0.6 } },
  // "a free evening" is about time, not money.
  { re: /\b(cheap|free(?! (hour|time|evening|afternoon|morning|day|night|weekend|minute|sat|sun|mon|tue|wed|thu|fri)\w*)|broke|no money|budget|inexpensive)\b/, flag: 'cheap' },
  // "Local today": what's on, not what's always there.
  { re: /\b(local today|what'?s on|what is on|happening|going on|events?|festivals?|fairs?)\b/, flag: 'today' },
  { re: /\b(surprise( me)?|anything|whatever|dealer'?s choice|you pick|don'?t care|no idea)\b/, flag: 'surprise' },
];

const NUMBER: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, couple: 2, few: 3 };
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const PART: Record<string, number> = { morning: 9 * 60, afternoon: 13 * 60, evening: 18 * 60, night: 19 * 60 };

function parseDuration(text: string, heard: string[]): number | undefined {
  let m = /\bhalf an? hour\b/.exec(text);
  if (m) return heard.push(m[0]), 30;
  m = /\b(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|couple|few)(?: of)?[ -]?(hours?|hrs?|h|minutes?|mins?)\b/.exec(text);
  if (m) {
    const n = NUMBER[m[1]!] ?? Number(m[1]);
    heard.push(m[0]);
    return Math.round(m[2]!.startsWith('h') ? n * 60 : n);
  }
  m = /\b(all|whole) (day|afternoon|morning|evening)\b/.exec(text);
  if (m) return heard.push(m[0]), m[2] === 'day' ? 360 : 240;
  m = /\b(quick|short|brief)\b/.exec(text);
  if (m) return heard.push(m[0]), 45;
  return undefined;
}

function parseStart(text: string, heard: string[]): StartHint | undefined {
  const hint: StartHint = {};
  const sun = /\b(?:at |for |by )(sunset|sundown|dusk|sunrise|dawn)\b/.exec(text);
  if (sun) {
    heard.push(sun[0]);
    hint.sun = /sunrise|dawn/.test(sun[1]!) ? 'sunrise' : 'sunset';
  }
  let m = /\b(tonight|this evening)\b/.exec(text);
  if (m) {
    heard.push(m[0]);
    return { ...hint, dayOffset: 0, at: PART.evening };
  }
  m = /\btomorrow\b/.exec(text);
  if (m) {
    heard.push(m[0]);
    hint.dayOffset = 1;
  }
  m = new RegExp(`\\b(${WEEKDAYS.join('|')})\\b`).exec(text);
  if (m) {
    heard.push(m[0]);
    hint.weekday = WEEKDAYS.indexOf(m[1]!);
  }
  m = /\b(?:this |in the |at )?(morning|afternoon|evening|night)\b/.exec(text);
  if (m) {
    heard.push(m[1]!);
    hint.at = PART[m[1]!];
  }
  return hint.dayOffset !== undefined || hint.weekday !== undefined || hint.at !== undefined || hint.sun ? hint : undefined;
}

/**
 * On a Spanish page, Spanish words are read as well as English ones: the tiles and the time choices are canned
 * English words, and people mix the two.
 */
export function parseIntent(raw: string, lang: Lang = getLang()): Intent {
  const typed = raw.toLowerCase().normalize('NFC').replace(/[’]/g, "'").trim();
  const es = lang === 'es';
  // On a Spanish page, "son" and "solo" are Spanish words, not a son and being alone.
  const text = es ? typed.replace(FALSE_FRIENDS, (w) => ' '.repeat(w.length)) : typed;
  const flat = plain(typed);
  // What was heard, as it was typed (with its accents), from a match in the text without them.
  const said = (from: number, to: number) => typed.slice(from, to);
  const intent: Intent = { moods: {}, kinds: [], withKids: false, cheap: false, inside: false, outside: false, surprise: false, today: false, snow: false, anytime: false, heard: [], lost: false };
  const read = (lexicon: Entry[], words: string, heard: (m: RegExpExecArray) => string) => {
    for (const e of lexicon) {
      const m = e.re.exec(words);
      if (!m) continue;
      intent.heard.push(heard(m));
      if (e.flag) intent[e.flag] = true;
      for (const k of e.kinds ?? []) if (!intent.kinds.includes(k)) intent.kinds.push(k);
      for (const [mood, w] of Object.entries(e.moods ?? {}) as [Mood, number][]) {
        intent.moods[mood] = Math.max(intent.moods[mood] ?? 0, w);
      }
    }
  };
  read(LEXICON, text, (m) => m[0]);
  if (es) read(LEXICON_ES, flat, (m) => said(m.index, m.index + m[0].length));
  const anytime = /\b(any ?time( today)?|later today|sometime today|whenever today|rest of the day)\b/.exec(text) ?? (es ? ANYTIME_ES.exec(flat) : null);
  if (anytime) {
    intent.anytime = true;
    intent.heard.push(said(anytime.index, anytime.index + anytime[0].length));
  }
  const hear = (from: number, to: number) => intent.heard.push(said(from, to));
  intent.durationMin = parseDuration(text, intent.heard) ?? (es ? durationEs(flat, hear) : undefined);
  intent.start = (es ? startEs(flat, hear) : undefined) ?? parseStart(text, intent.heard);
  // "Surprise me" wins over any accidental mood words.
  if (intent.surprise) {
    intent.moods = {};
    intent.kinds = [];
    intent.snow = false;
  }
  // Asking for both at once is a contradiction; trust neither as a wall.
  if (intent.inside && intent.outside) intent.inside = intent.outside = false;
  intent.heard = [...new Set(intent.heard)];
  intent.lost = text.length > 0 && intent.heard.length === 0;
  return intent;
}

/** Words that mean this minute, not some time today: "coffee right now", "¿qué hay ahora?". */
export function saysNow(words: string): boolean {
  return /(^|[^\p{L}])(now|ahora)(?![\p{L}])/iu.test(words);
}

/**
 * Resolve a start hint to an instant in the city's zone. A time that has
 * already passed today means "now" (never the past). `sunOn` gives the sun's
 * times for a date's noon; without it, "at sunset" is only a mood.
 */
export function resolveStart(hint: StartHint | undefined, now: number, tz: string, sunOn?: (noon: number) => { sunrise: number; sunset: number }): number {
  if (!hint) return now;
  let offset = hint.dayOffset ?? 0;
  if (hint.weekday !== undefined) {
    const today = toLocal(now, tz).dow;
    offset = (hint.weekday - today + 7) % 7;
  }
  const date = localDatePlus(now, offset, tz);
  // At sunset, be there three quarters of an hour ahead to find a spot; at sunrise, half an hour.
  if (hint.sun && sunOn) {
    const sun = sunOn(fromLocal(date.y, date.mo, date.d, 12 * 60, tz));
    const t = hint.sun === 'sunset' ? sun.sunset - 45 * 60_000 : sun.sunrise - 30 * 60_000;
    if (t > now) return t;
  }
  const at = hint.at ?? (offset === 0 ? undefined : 10 * 60);
  if (at === undefined) return now;
  const t = fromLocal(date.y, date.mo, date.d, at, tz);
  if (t > now) return t;
  // Named weekday is today but that part of the day is gone: next week.
  if (hint.weekday !== undefined && hint.dayOffset === undefined) {
    const next = localDatePlus(now, 7, tz);
    return fromLocal(next.y, next.mo, next.d, at, tz);
  }
  return now;
}
