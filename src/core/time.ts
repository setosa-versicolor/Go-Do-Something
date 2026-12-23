// All wall-clock reasoning happens in the *city's* time zone, never the
// device's or the server's. Instants are epoch milliseconds everywhere.

import { getLang, N, t as tr } from './i18n';

export interface Local {
  y: number;
  mo: number; // 1-12
  d: number;
  h: number;
  mi: number;
  dow: number; // 0 = Sunday
}

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
    });
    formatters.set(tz, f);
  }
  return f;
}

/** The wall-clock reading in `tz` at instant `t`, asked of Intl. Slow: a few microseconds a call. */
function readClock(t: number, tz: string): Local {
  const out: Record<string, string> = {};
  for (const p of formatter(tz).formatToParts(new Date(t))) out[p.type] = p.value;
  return {
    y: Number(out.year),
    mo: Number(out.month),
    d: Number(out.day),
    h: Number(out.hour) % 24,
    mi: Number(out.minute),
    dow: DOW.indexOf(out.weekday ?? ''),
  };
}

// A zone's offset from UTC only changes at a transition, and every transition in use falls on a quarter
// hour of UTC (offsets are whole quarter hours, and clocks change on the hour or half hour). So the offset
// is asked of Intl once per quarter hour and kept; everything else is arithmetic. The matcher reads the
// clock thousands of times a deal, and this was most of its time.
const QUARTER = 15 * MIN;
const offsets = new Map<string, Map<number, number>>();

function offsetAt(t: number, tz: string): number {
  const block = Math.floor(t / QUARTER);
  let byBlock = offsets.get(tz);
  if (!byBlock) offsets.set(tz, (byBlock = new Map()));
  let offset = byBlock.get(block);
  if (offset === undefined) {
    const at = block * QUARTER;
    const l = readClock(at, tz);
    offset = Date.UTC(l.y, l.mo - 1, l.d, l.h, l.mi) - at;
    if (byBlock.size > 100_000) byBlock.clear(); // years of quarter hours; never reached in the app
    byBlock.set(block, offset);
  }
  return offset;
}

/** The wall-clock reading in `tz` at instant `t`. */
export function toLocal(t: number, tz: string): Local {
  const u = new Date(Math.floor(t / MIN) * MIN + offsetAt(t, tz));
  return { y: u.getUTCFullYear(), mo: u.getUTCMonth() + 1, d: u.getUTCDate(), h: u.getUTCHours(), mi: u.getUTCMinutes(), dow: u.getUTCDay() };
}

/**
 * The instant at which clocks in `tz` read the given wall time. `minutes` may
 * exceed 1440 (or be negative) and `d` may overflow the month; both roll over
 * correctly. A wall time skipped by spring-forward resolves to the hour after.
 */
export function fromLocal(y: number, mo: number, d: number, minutes: number, tz: string): number {
  const want = Date.UTC(y, mo - 1, d, 0, minutes);
  const first = want - offsetAt(want, tz);
  const second = want - offsetAt(first, tz);
  const reads = (t: number) => t + offsetAt(t, tz) === want;
  if (reads(second)) return second;
  if (reads(first)) return first;
  return Math.max(first, second); // inside the spring-forward gap
}

/** Midnight (start of the local day) containing `t`. */
export function startOfDay(t: number, tz: string): number {
  const l = toLocal(t, tz);
  return fromLocal(l.y, l.mo, l.d, 0, tz);
}

/** Midnight at the end of the local day containing `t`. */
export function endOfDay(t: number, tz: string): number {
  const next = localDatePlus(t, 1, tz);
  return fromLocal(next.y, next.mo, next.d, 0, tz);
}

/** Calendar date `n` days after the local date of `t`. */
export function localDatePlus(t: number, n: number, tz: string): { y: number; mo: number; d: number; dow: number } {
  const l = toLocal(t, tz);
  const u = new Date(Date.UTC(l.y, l.mo - 1, l.d + n));
  return { y: u.getUTCFullYear(), mo: u.getUTCMonth() + 1, d: u.getUTCDate(), dow: u.getUTCDay() };
}

/** "9 pm", "9:30 pm", "noon", "midnight" — in the city's zone, in the page's language ("9 p.m.", "mediodía"). */
export function fmtTime(t: number, tz: string): string {
  const { h, mi } = toLocal(t, tz);
  if (mi === 0 && h === 12) return tr('noon');
  if (mi === 0 && h === 0) return tr('midnight');
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mi ? ':' + String(mi).padStart(2, '0') : ''} ${h < 12 ? tr('am') : tr('pm')}`;
}

/** "at 7 pm", "until 1 am", "from noon": Spanish wants an article that depends on the hour ("a la 1", "a las 7", "al mediodía"). */
function timeWith(kind: 'at' | 'until' | 'from', t: number, tz: string): string {
  const time = fmtTime(t, tz);
  if (getLang() !== 'es') return `${kind} ${time}`;
  const { h, mi } = toLocal(t, tz);
  const word = { at: 'a', until: 'hasta', from: 'desde' }[kind];
  if (mi === 0 && h === 12) return kind === 'at' ? 'al mediodía' : `${word} el mediodía`;
  if (mi === 0 && h === 0) return `${word} medianoche`;
  return `${word} ${h % 12 === 1 ? 'la' : 'las'} ${time}`;
}
export const fmtAt = (t: number, tz: string): string => timeWith('at', t, tz);
export const fmtUntil = (t: number, tz: string): string => timeWith('until', t, tz);
export const fmtFrom = (t: number, tz: string): string => timeWith('from', t, tz);

export const DAY_NAMES = [N('Sunday'), N('Monday'), N('Tuesday'), N('Wednesday'), N('Thursday'), N('Friday'), N('Saturday')];
export const MONTH_SHORT = [N('Jan'), N('Feb'), N('Mar'), N('Apr'), N('May'), N('Jun'), N('Jul'), N('Aug'), N('Sep'), N('Oct'), N('Nov'), N('Dec')];
export const MONTH_NAMES = [N('January'), N('February'), N('March'), N('April'), N('May'), N('June'), N('July'), N('August'), N('September'), N('October'), N('November'), N('December')];

/** Whole local days from `now`'s date to `t`'s: 0 today, 1 tomorrow. */
export function daysFrom(t: number, now: number, tz: string): number {
  return Math.round((startOfDay(t, tz) - startOfDay(now, tz)) / DAY);
}

/** "today", "tomorrow", or a weekday name, relative to `now`: on its own, as in a heading. */
export function fmtDay(t: number, now: number, tz: string): string {
  const days = daysFrom(t, now, tz);
  if (days === 0) return tr('today');
  if (days === 1) return tr('tomorrow');
  return tr(DAY_NAMES[toLocal(t, tz).dow] ?? '');
}

/** The same day inside a sentence: English says "Saturday", Spanish "el sábado". */
export function daySaid(t: number, now: number, tz: string): string {
  const day = fmtDay(t, now, tz);
  return getLang() === 'es' && daysFrom(t, now, tz) > 1 ? `el ${day}` : day;
}

/** Parse an `<input type="datetime-local">` value as wall time in `tz`. */
export function parseLocalInput(value: string, tz: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  return fromLocal(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]) * 60 + Number(m[5]), tz);
}

/** The inverse of parseLocalInput. */
export function toLocalInput(t: number, tz: string): string {
  const l = toLocal(t, tz);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${l.y}-${p(l.mo)}-${p(l.d)}T${p(l.h)}:${p(l.mi)}`;
}
