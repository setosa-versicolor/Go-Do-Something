// When an organizer's own page says its event starts. Used for a list that names the day and links to the page but
// gives no hour. A wrong hour sends someone out for nothing, so this answers only when the page ties an hour to that
// very day, and says nothing (null) whenever there is room for doubt.

import { clean } from './events';
import { DAY, fromLocal, HOUR, toLocal } from './time';

export interface PageSays {
  start: number;
  end?: number;
  description?: string;
  address?: string;
  /** The page says it's off. */
  off?: boolean;
}

/** A day on the city's calendar. */
export interface Day { y: number; mo: number; d: number }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ANY_DATE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/i;
/** "7pm", "7:30 p.m.", "1 – 3 pm", "7–9PM". The first hour can leave its am or pm to the second. */
const HOURS = /(?<![\d:$/.-])(1[0-2]|0?[1-9])(?::([0-5]\d))?(?::00)?\s*([ap])?\.?(?:m\b\.?)?(?:\s*(?:-|–|—|to|until|till)\s*(1[0-2]|0?[1-9])(?::([0-5]\d))?(?::00)?\s*([ap])\.?m\b\.?)?/gi;

/** Every event a page describes for search engines, however deep it is nested. */
function described(html: string): Record<string, any>[] {
  const out: Record<string, any>[] = [];
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      const o = x as Record<string, any>;
      if ([o['@type']].flat().some((t) => /Event$/.test(String(t))) && o.startDate) out.push(o);
      Object.values(o).forEach(walk);
    }
  };
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>(.*?)<\/script>/gis)) {
    try {
      walk(JSON.parse(m[1]!.replace(/[\n\r\t]+/g, ' ')));
    } catch {
      // Broken data on their side: the words on the page may still do.
    }
  }
  return out;
}

/** What the page shows a reader. */
export function wordsOf(html: string): string {
  return clean(html.replace(/<(script|style|svg|noscript|head|template)\b[^>]*>.*?<\/\1>/gis, ' ').replace(/<!--.*?-->/gs, ' '));
}

const minutesOf = (h: string, m: string | undefined, half: string) => ((Number(h) % 12) + (/p/i.test(half) ? 12 : 0)) * 60 + Number(m ?? 0);

/** Said of the hour you may come in, not the hour it starts. */
const WAITING = /\b(doors?|seating|check-?in|sign-?ups?|registration)\b[^\d]*$/i;

/** The first hours said in a stretch of text, in minutes past midnight. "Doors 7, show 8" starts at 8. */
export function hoursIn(text: string): { start: number; end?: number } | null {
  const found: { at: number; start: number; end?: number }[] = [];
  for (const m of text.matchAll(HOURS)) {
    const [, h1, m1, half1, h2, m2, half2] = m;
    if (!half1 && !half2) continue; // a bare number is an age, a price, a house number
    const end = h2 && half2 ? minutesOf(h2, m2, half2) : undefined;
    let start = minutesOf(h1!, m1, half1 ?? half2!);
    // "11 – 1 pm" begins in the morning.
    if (!half1 && end !== undefined && start > end) start -= 12 * 60;
    found.push({ at: m.index, start, ...(end !== undefined ? { end } : {}) });
  }
  if (!found.length) return null;
  const said = (f: { at: number }, re: RegExp) => re.test(text.slice(Math.max(0, f.at - 28), f.at));
  // "from 4 PM Thu, Dec 31st until 12:00 AM Sat": that one is when it's over.
  while (found.length && said(found[0]!, /\b(until|till|to|through|ends?( at)?:?)\s*$/i)) found.shift();
  if (!found.length) return null;
  const show = found.find((f) => said(f, /\b(show|starts?|begins?|music|bands?|performance|curtain|stories)\b[^\d]*$/i) && !said(f, WAITING));
  const first = found[0]!;
  // Only the doors: it starts some time after, and we don't know when.
  const answer = said(first, WAITING) ? show : first;
  return answer ? { start: answer.start, ...(answer.end !== undefined ? { end: answer.end } : {}) } : null;
}

/** The hours a page gives for one day, from its words: only a time that comes right after that date, before any other. */
function saidFor(day: Day, words: string): { start: number; end?: number } | null | 'unsure' {
  const month = MONTHS[day.mo - 1]!;
  const date = new RegExp(`(?:\\b${month}[a-z]*\\.?\\s+0?${day.d}(?:st|nd|rd|th)?\\b|\\b0?${day.mo}/0?${day.d}(?:/(?:20)?\\d\\d)?\\b)(?!\\s*[-–—]\\s*\\d)(?:,?\\s*(20\\d\\d))?`, 'gi');
  const answers: { start: number; end?: number }[] = [];
  for (const m of words.matchAll(date)) {
    if (m[1] && Number(m[1]) !== day.y) continue;
    // "Event End Date: 12/26 5:00 PM", "Dec 20 to Dec 27, 3:30pm": when it's over.
    if (/\b(end date|ends?( on)?|until|through|thru|to)\b:?\s*(\w+day,?\s*)?$|[-–—]\s*$/i.test(words.slice(Math.max(0, m.index - 30), m.index))) continue;
    const after = words.slice(m.index + m[0].length, m.index + m[0].length + 170);
    const next = ANY_DATE.exec(after);
    const mine = next ? after.slice(0, next.index) : after;
    // The hour has to follow the date closely. Further on, it is as likely the next event's.
    const near = hoursIn(mine);
    const at = [...mine.matchAll(HOURS)].find((h) => h[3] || h[6])?.index ?? Infinity;
    if (near && at <= 45) answers.push(near);
  }
  if (!answers.length) return null;
  // Two different hours for the same day: two showings, or two events. Not ours to pick.
  return answers.every((a) => a.start === answers[0]!.start) ? answers.find((a) => a.end !== undefined) ?? answers[0]! : 'unsure';
}

const telling = (s: string) => new Set(clean(s).toLowerCase().normalize('NFD').match(/[a-z0-9]{4,}/g)?.filter((w) => !/^(with|from|night|live|music|show|madison|20\d\d)$/.test(w)) ?? []);
/** Whether two names share a word that means something. */
export function akin(a: string, b: string): boolean {
  const [x, y] = [telling(a), telling(b)];
  return [...x].some((w) => y.has(w));
}

export function whenOnPage(html: string, title: string, day: Day, tz: string): PageSays | null {
  const words = wordsOf(html);
  const midnight = fromLocal(day.y, day.mo, day.d, 0, tz);
  const at = (minutes: number) => fromLocal(day.y, day.mo, day.d, minutes, tz);
  const onDay = (t: number) => { if (!Number.isFinite(t)) return false; const l = toLocal(t, tz); return l.y === day.y && l.mo === day.mo && l.d === day.d; };
  const read = (s: unknown): number => {
    const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)?$/.exec(String(s ?? '').trim());
    if (!m) return NaN;
    return m[6] ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00${m[6] === 'Z' ? 'Z' : m[6].replace(/^(...):?/, '$1:')}`) : fromLocal(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]) * 60 + Number(m[5]), tz);
  };
  const text = saidFor(day, words);

  const events = described(html).filter((e) => onDay(read(e.startDate)) && read(e.startDate) >= midnight + 6 * HOUR);
  const ours = events.length > 1 ? events.filter((e) => akin(String(e.name ?? ''), title)) : events;
  const starts = new Set(ours.map((e) => read(e.startDate)));
  if (starts.size === 1) {
    const e = ours[0]!;
    const start = [...starts][0]!;
    const end = read(e.endDate);
    const place = [e.location].flat()[0];
    const a = place?.address;
    const address = typeof a === 'string' ? a : a?.streetAddress ? [a.streetAddress, a.addressLocality, [a.addressRegion, a.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
    // Some sites print the hour their reader sees and give search engines another (a zone gone wrong). Then neither will do.
    if (text && text !== 'unsure' && Math.abs(at(text.start) - start) > 2 * HOUR) return null;
    return {
      // Doors at one and the show at the other: the later one is the show.
      start: text && text !== 'unsure' ? Math.max(at(text.start), start) : start,
      ...(end > start && end - start < DAY ? { end } : {}),
      ...(e.description ? { description: clean(clean(String(e.description))) } : {}),
      ...(address ? { address: clean(address) } : {}),
      ...(/cancel|postpone/i.test(String(e.eventStatus ?? '')) ? { off: true } : {}),
    };
  }
  // Before six in the morning it is the end of the night before, or a page that only gives the day.
  if (starts.size > 1 || !text || text === 'unsure' || text.start < 6 * 60) return null;
  const end = text.end === undefined ? undefined : at(text.end) + (text.end <= text.start ? DAY : 0);
  return { start: at(text.start), ...(end ? { end } : {}) };
}
