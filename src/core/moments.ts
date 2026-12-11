// Moments: the short windows that the weather or the sky opens in the next few days, which no calendar lists.
// The northern lights, a meteor shower on a clear night, fresh snow on the hills, a warm day in winter, a full
// moon over the lakes, a sunset with cloud to catch it, flat water on a summer morning.
//
// Each is worked out from the forecasts the app already reads (Open-Meteo's hours, NOAA's K index) and from the
// sky's own clock (the moon, the showers' dates, the sun). Unknown is never yes: no forecast, no moment. And a
// moment is a forecast, never a promise, so the words say "forecast", "should" and "around".

import { AURORA_KP, kpFor, type Live } from './live';
import { moonLit, moonNearFull } from './moon';
import { sunFor } from './sun';
import { cap, N, t as tr } from './i18n';
import { DAY, HOUR, MIN, MONTH_NAMES, daySaid, fmtAt, fmtTime, fromLocal, localDatePlus, toLocal } from './time';
import { conditionsFor, hourAt, skyLook, type Weather } from './weather';

export type MomentKind = 'aurora' | 'meteors' | 'snow' | 'warm' | 'moon' | 'sunset' | 'calm';

export interface Moment {
  kind: MomentKind;
  /** The window it's worth being out in. */
  start: number;
  end: number;
  /** Days from today (0 = today; a night belongs to the evening it starts on). */
  day: number;
  /** Two or three words: "Geminid meteors". */
  tag: string;
  /** What it is and what to do about it, in a sentence or two. */
  line: string;
  /** Canned words for the parser, carrying the day and the time: "stargazing outside sunday night". */
  say: string;
  /** The button that asks for it. */
  act: string;
  /** Higher is rarer and better. Only used to order them. */
  rank: number;
}

export interface Showers {
  name: string;
  /** "The Geminids", in the page's language: translate with `t`. */
  plural: string;
  /** For the list: "Geminid meteors". */
  tag: string;
  /** The local date whose night holds the peak (the evening of this day into the next morning). Peaks drift a day either way from year to year. */
  mo: number;
  d: number;
  major: boolean;
  /** When it's worth starting: most showers only get going after midnight; the Geminids are up by mid-evening. */
  from: number;
}

/** The year's showers worth going out for at Madison's latitude, by their usual peak nights (IMO calendar). */
export const SHOWERS: Showers[] = [
  { name: 'Quadrantid', plural: N('Quadrantids'), tag: N('Quadrantid meteors'), mo: 1, d: 3, major: true, from: 24 * 60 },
  { name: 'Lyrid', plural: N('Lyrids'), tag: N('Lyrid meteors'), mo: 4, d: 21, major: false, from: 23 * 60 },
  { name: 'Perseid', plural: N('Perseids'), tag: N('Perseid meteors'), mo: 8, d: 12, major: true, from: 22 * 60 },
  { name: 'Orionid', plural: N('Orionids'), tag: N('Orionid meteors'), mo: 10, d: 21, major: false, from: 24 * 60 },
  { name: 'Leonid', plural: N('Leonids'), tag: N('Leonid meteors'), mo: 11, d: 17, major: false, from: 24 * 60 },
  { name: 'Geminid', plural: N('Geminids'), tag: N('Geminid meteors'), mo: 12, d: 13, major: true, from: 21 * 60 },
];

/**
 * Madison's normal daily high by month, °F (NOAA 1991–2020 normals, Dane County Regional Airport). A warm day
 * is only a moment in the cold months: in July, fifteen degrees over normal is a heat warning, not a gift.
 */
export const NORMAL_HIGH = [27.0, 31.2, 43.6, 56.9, 69.0, 78.6, 82.1, 79.9, 72.9, 59.6, 44.8, 32.3];
const WARM_MONTHS = [11, 12, 1, 2, 3];
export const WARM_BY = 15;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const RANK: Record<MomentKind, number> = { aurora: 6, meteors: 4, snow: 4, warm: 3, moon: 2, sunset: 2, calm: 1 };

/** The words for a day, as the parser reads them: "" for today, "tomorrow", or the weekday. */
export function dayWords(day: number, now: number, tz: string): string {
  if (day === 0) return '';
  if (day === 1) return 'tomorrow';
  return WEEKDAYS[localDatePlus(now, day, tz).dow]!;
}

/** The same day for a sentence, in the page's language: "today", "tomorrow", "Sunday" ("el domingo"). */
export function dayName(day: number, now: number, tz: string): string {
  return daySaid(at(now, day, 12 * 60, tz), now, tz);
}

/** The day on its own, capitalised, for a label: "Today", "Sunday" ("Domingo"). */
const dayLabel = (day: number, now: number, tz: string) => cap(day === 0 ? tr('today') : day === 1 ? tr('tomorrow') : tr(WEEKDAY_NAMES[localDatePlus(now, day, tz).dow]!));
const WEEKDAY_NAMES = [N('Sunday'), N('Monday'), N('Tuesday'), N('Wednesday'), N('Thursday'), N('Friday'), N('Saturday')];

const at = (now: number, day: number, minutes: number, tz: string) => {
  const d = localDatePlus(now, day, tz);
  return fromLocal(d.y, d.mo, d.d, minutes, tz);
};

/** Every moment in the coming week, rarest first, at most one of each kind. */
export function moments(now: number, weather: Weather | null, live: Live | null, place: { lat: number; lng: number }, tz: string): Moment[] {
  if (!weather) return [];
  const found: Moment[] = [];
  const last = weather.hours.at(-1)?.t ?? now;
  const sunOn = (day: number) => sunFor(at(now, day, 12 * 60, tz), place.lat, place.lng, tz);
  const say = (words: string) => words.replace(/\s+/g, ' ').trim();

  for (let day = 0; day < 7; day++) {
    const sun = sunOn(day);
    const nextSun = sunOn(day + 1);
    // Dark enough for the faint things: from an hour and a quarter after sunset to as long before sunrise.
    const dusk = sun.sunset + 75 * MIN;
    const dawn = nextSun.sunrise - 75 * MIN;
    if (dawn <= now || dusk > last) continue;
    const words = dayWords(day, now, tz);
    const night = day === 0 ? 'tonight' : `${words} night`;
    const nightSaid = day === 0 ? tr('tonight') : tr('{day} night', { day: dayName(day, now, tz) });
    const mid = Math.max(now, dusk) + 2 * HOUR;
    const look = skyLook(weather, mid);
    const open = look === 'clear' || look === 'plain';

    // The northern lights: a storm strong enough to reach this far south, on a night the sky is open.
    const kp = kpFor(live, Math.max(now, dusk), dawn);
    if (kp !== null && kp >= AURORA_KP && look !== null && look !== 'hidden') {
      found.push({
        kind: 'aurora', start: Math.max(now, dusk), end: dawn, day, tag: tr('Northern lights'),
        line: tr('A geomagnetic storm strong enough to bring the northern lights this far south is forecast for {night}, and the sky should be open. Get away from the streetlights and look north.', { night: nightSaid }),
        say: say(`stargazing outside ${night}`), act: tr('Somewhere dark'),
        rank: RANK.aurora + Math.min(2, kp - AURORA_KP),
      });
    }

    // A meteor shower's peak night, under a sky clear enough to see it.
    const local = toLocal(at(now, day, 12 * 60, tz), tz);
    const shower = SHOWERS.find((s) => s.mo === local.mo && s.d === local.d);
    if (shower && open) {
      const from = at(now, day, shower.from, tz);
      const lit = moonLit(from + 2 * HOUR);
      const moon = lit > 0.55 ? ` ${tr('A bright moon will hide the faint ones; the bright ones still show.')}` : lit < 0.3 ? ` ${tr('And there’s little moon to wash them out.')}` : '';
      const peak = tr('The {shower} peak {night}: {rate}, best {when}, and the forecast is {sky}.', {
        shower: tr(shower.plural), night: nightSaid,
        rate: shower.major ? tr('dozens an hour away from city light') : tr('ten or twenty an hour, away from city light'),
        when: shower.from < 24 * 60 ? tr('from about {time}', { time: fmtTime(from, tz) }) : tr('after midnight'),
        sky: look === 'clear' ? tr('clear') : tr('mostly clear'),
      });
      found.push({
        kind: 'meteors', start: Math.max(now, from), end: dawn, day, tag: tr(shower.tag),
        line: `${peak}${moon} ${tr('Give your eyes twenty minutes, and look up, not at your phone.')}`,
        say: say(`stargazing outside ${night}`), act: tr('Somewhere dark'),
        rank: shower.major ? RANK.meteors : RANK.meteors - 2,
      });
    }

    // A full moon on a clear night: the lakes lit, and the snow too if there is any.
    if (moonNearFull(mid) && look === 'clear') {
      found.push({
        kind: 'moon', start: Math.max(now, sun.sunset + 30 * MIN), end: Math.min(dawn, sun.sunset + 5 * HOUR), day, tag: tr('Full moon'),
        line: tr('The moon is close to full {night}, and the forecast is clear. The lakes will be lit.', { night: nightSaid }),
        say: say(`outside ${night}`), act: tr('Take me out under it'), rank: RANK.moon,
      });
    }
  }

  for (let day = 0; day < 7; day++) {
    const sun = sunOn(day);
    if (sun.sunset <= now || sun.sunrise > last) continue;
    const words = dayWords(day, now, tz);
    const mo = toLocal(sun.sunrise, tz).mo;
    const named = dayName(day, now, tz);

    // Fresh snow by morning: a few inches that weren't there the evening before.
    const morning = at(now, day, 8 * 60, tz);
    const before = hourAt(weather, morning - 14 * HOUR);
    const after = hourAt(weather, morning);
    if (before && after && after.snowIn >= 3 && after.snowIn - before.snowIn >= 2) {
      const inches = Math.round(after.snowIn - before.snowIn);
      found.push({
        kind: 'snow', start: Math.max(now, morning), end: sun.sunset, day, tag: tr('Fresh snow'),
        line: day === 0 ? tr('About {n} inches of new snow this morning. The sledding hills will be at their best.', { n: inches }) : tr('About {n} inches of new snow by {day} morning. The sledding hills will be at their best.', { n: inches, day: named }),
        say: say(`sledding ${words} morning`), act: tr('Find me a hill'), rank: RANK.snow,
      });
    }

    // A warm day in the cold months, measured against what's normal for the month.
    if (WARM_MONTHS.includes(mo)) {
      const noon = at(now, day, 11 * 60, tz);
      const hours = weather.hours.filter((h) => h.t >= noon && h.t < noon + 6 * HOUR);
      const c = conditionsFor(weather, noon, noon + 5 * HOUR);
      const high = hours.length ? Math.max(...hours.map((h) => h.tempF)) : NaN;
      const normal = NORMAL_HIGH[mo - 1]!;
      if (c.known && (c.sky === 'dry' || c.sky === 'damp') && high >= normal + WARM_BY && noon + 5 * HOUR > now) {
        found.push({
          kind: 'warm', start: Math.max(now, noon), end: noon + 5 * HOUR, day, tag: tr('{temp}° in {month}', { temp: Math.round(high), month: tr(MONTH_NAMES[mo - 1]!) }),
          line: tr('A high near {temp}° {day}, when {normal}° is normal. Take it outside.', { temp: Math.round(high), day: named, normal: Math.round(normal) }),
          say: say(`outside ${words} afternoon`), act: tr('Plan it outside'), rank: RANK.warm + (high - normal - WARM_BY) / 20,
        });
      }
    }

    // A sunset with high cloud to light up and a clear horizon under it. Cloud forecasts are only worth reading a day out.
    if (day <= 1 && sun.sunset > now + 20 * MIN && skyLook(weather, sun.sunset) === 'colour' && conditionsFor(weather, sun.sunset - HOUR, sun.sunset).sky === 'dry') {
      found.push({
        kind: 'sunset', start: sun.sunset - 45 * MIN, end: sun.sunset + 20 * MIN, day, tag: tr('Good sunset'),
        line: tr('Sunset is {at} {day}, and the forecast leaves high cloud above a clear horizon, which is how the good ones start. Find a view west.', { at: fmtAt(sun.sunset, tz), day: named }),
        say: say(`outside ${words} at sunset`), act: tr('Find me a view west'), rank: RANK.sunset,
      });
    }

    // Flat water on a summer morning: no wind to speak of, and warm enough to be out on it.
    if (mo >= 5 && mo <= 9) {
      const from = at(now, day, 7 * 60, tz);
      const hours = weather.hours.filter((h) => h.t >= from && h.t < from + 4 * HOUR);
      const c = conditionsFor(weather, from, from + 4 * HOUR);
      if (hours.length === 4 && from + 4 * HOUR > now && c.known && c.sky === 'dry' && hours.every((h) => h.windMph !== undefined && h.windMph <= 5) && hours[3]!.tempF >= 62) {
        found.push({
          kind: 'calm', start: Math.max(now, from), end: from + 4 * HOUR, day, tag: tr('Flat lakes'),
          line: day === 0
            ? tr('Hardly a breath of wind this morning, and {temp}° by eleven. The lakes will be flat: the time for a paddle.', { temp: Math.round(hours[3]!.tempF) })
            : tr('Hardly a breath of wind {day} morning, and {temp}° by eleven. The lakes will be flat: the time for a paddle.', { temp: Math.round(hours[3]!.tempF), day: named }),
          say: say(`on the water ${words} morning`), act: tr('Get me on the water'), rank: RANK.calm,
        });
      }
    }
  }

  // One of each kind (the best of them), rarest first, then soonest.
  const best = new Map<MomentKind, Moment>();
  for (const m of found) {
    const had = best.get(m.kind);
    if (!had || m.rank > had.rank || (m.rank === had.rank && m.start < had.start)) best.set(m.kind, m);
  }
  return [...best.values()].sort((a, b) => b.rank - a.rank || a.start - b.start);
}

/** "Tonight", "Sunday night", "Tomorrow, 4:25 pm", "Saturday morning": when it is, for the list. */
export function momentWhen(m: Moment, now: number, tz: string): string {
  const Day = dayLabel(m.day, now, tz);
  if (m.kind === 'aurora' || m.kind === 'meteors' || m.kind === 'moon') return m.day === 0 ? tr('Tonight') : tr('{Day} night', { Day });
  if (m.kind === 'sunset') return `${Day}, ${fmtTime(m.end - 20 * MIN, tz)}`;
  if (m.kind === 'snow' || m.kind === 'calm') return m.day === 0 ? (m.start - now < 2 * HOUR ? tr('Now') : tr('This morning')) : tr('{Day} morning', { Day });
  return Day;
}

/** How the "Starting" control reads once a moment is chosen: "Sunday night", "tomorrow at sunset". Null if it's on now. */
export function momentStart(m: Moment, now: number, tz: string): string | null {
  if (m.start <= now) return null;
  const day = dayName(m.day, now, tz);
  if (m.kind === 'aurora' || m.kind === 'meteors' || m.kind === 'moon') return m.day === 0 ? tr('tonight') : tr('{day} night', { day });
  if (m.kind === 'sunset') return tr('{day} at sunset', { day });
  if (m.kind === 'warm') return m.day === 0 ? tr('this afternoon') : tr('{day} afternoon', { day });
  return m.day === 0 ? tr('this morning') : tr('{day} morning', { day });
}

/** The next time each shower peaks, from `now`, for the page about them. */
export function nextShowers(now: number, tz: string): { shower: Showers; night: number }[] {
  const today = toLocal(now, tz);
  return SHOWERS.map((shower) => {
    let y = today.y;
    let night = fromLocal(y, shower.mo, shower.d, 18 * 60, tz);
    if (night + DAY / 2 < now) night = fromLocal(++y, shower.mo, shower.d, 18 * 60, tz);
    return { shower, night };
  }).sort((a, b) => a.night - b.night);
}
