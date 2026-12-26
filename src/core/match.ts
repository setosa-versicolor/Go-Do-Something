// The matcher. One pure function, four stages, every decision recorded:
//
//   1. assess  — hard gates. Can this person actually do this, then? If not, why not.
//   2. score   — named, additive parts. Nothing hidden in a single opaque number.
//   3. choose  — best fit, then the best *different* thing, then a left turn.
//   4. explain — one human line per pick, built from the part that mattered most.
//
// This is the only place any of that logic lives.

import type { LatLng, Mode } from './geo';
import { travelMinutes } from './geo';
import type { Memory } from './history';
import { holidayOn } from './holidays';
import { datedOn, inSeason, inSeasonAt, openIntervals, parseHours } from './hours';
import type { Intent } from './intent';
import { sunFor, type Sun } from './sun';
import { cap, N, t as tr } from './i18n';
import { localDatePlus, DAY, DAY_NAMES, HOUR, MIN, MONTH_SHORT, endOfDay, fmtAt, fmtUntil, toLocal } from './time';


/** A listing that says it comes round once a year: "Annual event", "the 40th annual", "yearly". */
const ANNUAL = /\b(annual|annually|yearly|once a year|every year)\b/i;
import { GROUP, type Category, type City, type Mood, type Option } from './types';
import { VIBES, vibeFit } from './vibes';
import { AIR, airFor, alertLine, alertName, warningFor, type Live } from './live';
import { moonNearFull } from './moon';
import { conditionsFor, skyLook, type Conditions, type Weather, type WeatherWord } from './weather';

/** What the weather is doing, said as a sentence, for a place to wait it out. */
const WET_SAID: Partial<Record<WeatherWord, string>> = { storming: N("It's storming."), raining: N("It's raining."), snowing: N("It's snowing."), flurries: N('There are flurries.'), drizzly: N("It's drizzly.") };

export interface Request {
  now: number;
  start: number;
  durationMin: number;
  /**
   * "Any time today": the outing may begin at any point from `start` until this instant, so each option is timed
   * to when it's on (the 7 pm gig, the bar that opens at four) rather than to `start`. `durationMin` is then how
   * long the outing lasts, not a window that opens now.
   */
  latest?: number;
  origin: LatLng;
  mode: Mode;
  intent: Intent;
  /** Same seed, same world → same picks. */
  seed: number;
  /** Picks to hold in place while one is replaced. */
  keep?: string[];
  /** Turned down this session. */
  exclude?: string[];
  /**
   * Already dealt for this same question ("Deal three more"). These wait until everything else that fits has had
   * its turn; only then do they come round again, and the note says so.
   */
  dealt?: string[];
}

export interface World {
  city: City;
  options: Option[];
  weather: Weather | null;
  memory: Memory;
  /** Alerts, air and the like. Optional: without it nothing is claimed and nothing is ruled out. */
  live?: Live | null;
  /** Unvouched places from the map. Only ever used to fill seats the main list couldn't. */
  fallback?: Option[];
}

export type Gate =
  | 'dismissed' | 'disliked' | 'today' | 'mood' | 'kids' | 'forkids' | 'price' | 'inside' | 'far'
  | 'season' | 'closed' | 'short' | 'missed' | 'late' | 'dark' | 'weather' | 'unconfirmed';

export interface Rejection {
  id: string;
  gate: Gate;
  why: string;
}

export interface Pick {
  option: Option;
  reason: string;
  wildcard: boolean;
  travelMin: number;
  /** When you'd start: arrival, opening time, or the event's start. */
  begin: number;
  stayMin: number;
  /** Closing time / end of the event. */
  until: number;
  /** It opens (or starts) after you'd arrive. */
  waits: boolean;
  score: number;
  parts: Record<string, number>;
  /**
   * A knowing departure from the request: 'indoors' when they asked for outside,
   * 'off' when it suits who's coming but isn't the thing they asked for.
   * Never shown first, always flagged, always said out loud in the reason.
   */
  stretch?: 'indoors' | 'off';
  /** The left turn: said at the start of the reason, and tagged on the card. */
  turn?: boolean;
}

export interface Result {
  picks: Pick[];
  /** Said out loud when there are fewer than three, or we didn't follow. */
  note: string | null;
  /** With no picks, why: stay in, too far, nothing on, or nothing that fits. */
  empty?: 'shelter' | 'far' | 'day' | 'none';
  /** The fresh ones ran out, so some of these have been dealt before. The next deal starts counting again from here. */
  wentRound?: boolean;
  /** Something official about the weather or the air that shaped these picks. Always shown when set. */
  alert: string | null;
  conditions: Conditions;
  sun: Sun;
  debug: { ranked: Pick[]; rejected: Rejection[] };
}

/** Every tunable number in the matcher. Change them here and nowhere else. */
export const TUNING = {
  maxTravelShare: 0.3, // one-way travel may eat this much of the window…
  maxTravelMin: 45, // …and never more than this
  maxWaitMin: 20, // willing to arrive this long before it opens
  lateGraceMin: 10, // may arrive this late to a timed event
  overrunMin: 30, // a timed event may run this far past the window
  twilightMin: 20,
  weight: { mood: 1, vibe: 0.9, company: 0.6, kind: 0.4, moment: 1, time: 0.25, near: 0.45, gem: 0.25, kids: 0.35, cheap: 0.3, taste: 0.5, jitter: 0.06 },
  vibeMiss: 0.2, // what a place gives up when it has none of the feel that was asked for
  shownPenalty: 0.6, // seen lately: enough to let the next few good ones have a go
  shownHalfDays: 14, // …and it wears off slowly, so somebody who looks once a week still sees new places
  justShownPenalty: 0.4, // more on top for the last day or two: where the list is short, this is what makes it take turns
  justShownHalfDays: 2,
  shownQuietHours: 3, // don't reshuffle on every reload
  wentPenalty: 0.5,
  wentCooldownDays: 21,
  dislikedDays: 180,
  sameCategory: 0.6,
  sameGroup: 0.2,
  sameNamed: 0.2, // two of the very kind they named: three restaurants is a fair answer to "food"
  sameSetting: 0.08,
  sameHood: 0.06,
  stretchPenalty: 0.8, // what a pick gives up for not being what was asked: more than company can ever add
  oneOff: 0.18, // a one-off occasion (a fair, something outdoors, something for families) that fits what was asked
  maxEvents: 2, // of the three seats, unless they asked for what's on or for a stage
  wildcardFloor: 0.55, // a left turn must still score this share of the top pick
  surpriseFloor: 0.35, // for a surprise nearly anything that's open and suits the weather will do…
  surpriseKnown: 0.85, // …but the sights everybody knows give up this much of their chance
  surpriseSeen: 0.25, // …and what they've been shown in the last two weeks keeps only this much of it
  surpriseSeenDays: 14,
  afterDark: 0.2, // a park or a trail once the light has gone, unless night is when it's best
  windyMph: 12, // on the water, a steady wind from here up is work
  tooWindyMph: 20, // …and from here up (or gusts half as strong again) the boats stay in
  calmMph: 5, // a lake this still is worth saying out loud
  strongMoment: 0.3, // from here up, the moment is the reason; below it, the place's own line comes first
  closeMin: 6, // this near is worth saying out loud
  vouchGem: 0.85, // editorial weight from which "I'd vouch for it" is the reason
  freshCheckDays: 60, // hours checked by hand this recently are worth mentioning
};

const W = TUNING.weight;
/** Inches on the ground before anything that needs snow is worth the trip. */
const SLEDDING_SNOW_IN = 3;

// ---------------------------------------------------------------- stage 1: assess

interface Candidate extends Pick {
  conditions: Conditions;
  moments: { score: number; line: string }[];
  moodFit: number;
}

function reject(id: string, gate: Gate, why: string): Rejection {
  return { id, gate, why };
}

/**
 * Specifically on that day, rather than always there: a dated event, or a
 * market that only sets up a few days a week. A food hall or a shop that is
 * open most days is a place, whatever its category says.
 */
export function happening(opt: Option): boolean {
  if (opt.kind === 'event') return true;
  if (opt.category !== 'market') return false;
  return (opt.rules ?? []).every((r) => parseHours(r.hours).filter((day) => day.length > 0).length <= 3);
}

function assess(opt: Option, req: Request, world: World): Candidate | Rejection {
  const { intent } = req;
  const { city, memory } = world;
  const tz = city.tz;
  const id = opt.id;

  if (req.exclude?.includes(id)) return reject(id, 'dismissed', tr('you passed on it'));
  const went = memory.went.get(id);
  if (went && !went.liked && req.now - went.t < TUNING.dislikedDays * DAY) return reject(id, 'disliked', tr("you went and weren't taken with it"));
  // "Local today" is a wall: what's on, not what's always there.
  if (intent.today && !happening(opt)) return reject(id, 'today', tr("it's always there, not something on that day"));
  if (intent.withKids && opt.kids === 0) return reject(id, 'kids', tr('not a place for kids'));
  // A library's storytime is a fine answer with a four-year-old along, and no answer at all without one.
  if (!intent.withKids && opt.everyday && opt.kids === 2) return reject(id, 'forkids', tr("it's put on for kids"));
  if (intent.cheap && opt.price >= 3) return reject(id, 'price', tr('not cheap'));
  if (intent.inside && opt.setting === 'out') return reject(id, 'inside', tr("it's outdoors"));

  const wanted = Object.entries(intent.moods) as [Mood, number][];
  const company = Object.entries(intent.company ?? {}) as [Mood, number][];
  const suitsCompany = company.some(([m]) => (opt.moods[m] ?? 0) > 0);
  let stretch: Pick['stretch'];
  let moodFit = 0;
  const kindFit = intent.kinds.includes(opt.category);
  if (wanted.length) {
    const total = wanted.reduce((s, [, w]) => s + w, 0);
    moodFit = wanted.reduce((s, [m, w]) => s + w * (opt.moods[m] ?? 0), 0) / total;
    // Asked for what's on, any event or market counts; other words only lean the order.
    if (moodFit === 0 && !kindFit && !intent.today) {
      // Not what they asked for. It may still earn a seat if it suits who's coming along, as a flagged stretch.
      if (!suitsCompany) return reject(id, 'mood', tr("doesn't match what you asked for"));
      stretch = 'off';
    }
  }
  // Asked for outdoors and this is indoors: allowed, but as a stretch, never as the answer.
  if (intent.outside && opt.setting === 'in') stretch = 'indoors';

  const travelMin = travelMinutes(req.origin, opt, req.mode);
  if (travelMin > Math.min(TUNING.maxTravelMin, req.durationMin * TUNING.maxTravelShare)) {
    return reject(id, 'far', tr('{min} min each way is too much of your time', { min: travelMin }));
  }

  const [minStay, idealStay] = opt.minutes;
  const start = req.latest ? leaveFor(opt, req, travelMin, minStay, tz) : req.start;
  if (start > (req.latest ?? Infinity)) return reject(id, 'late', tr('not on until after that'));
  const arrive = start + travelMin * MIN;
  const leaveBy = start + req.durationMin * MIN - travelMin * MIN;
  let begin: number;
  let until: number;

  if (opt.when && !opt.dropIn) {
    // A timed event: you have to be there when it starts.
    begin = opt.when.start;
    until = opt.when.end;
    if (begin < arrive - TUNING.lateGraceMin * MIN) return reject(id, 'missed', tr("you'd miss the start"));
    if (begin > start + (req.durationMin * MIN) / 2) return reject(id, 'late', tr('starts after the time you have'));
    if (until > leaveBy + TUNING.overrunMin * MIN) return reject(id, 'short', tr('runs longer than you have'));
  } else {
    if (!inSeasonAt(opt, arrive, tz)) return reject(id, 'season', tr('out of season'));
    const intervals = openIntervals(opt, arrive, leaveBy, tz);
    const iv = intervals.find(([s, e]) => s <= arrive + TUNING.maxWaitMin * MIN && e > arrive);
    if (!iv) return reject(id, 'closed', intervals.length ? tr('not open until later') : tr('closed then'));
    begin = Math.max(arrive, iv[0]);
    until = iv[1];
    if (Math.min(until, leaveBy) - begin < minStay * MIN) {
      return reject(id, 'short', until < leaveBy ? tr('closes too soon after you arrive') : tr('not enough time once you get there'));
    }
  }

  const available = Math.max(0, (Math.min(until, Math.max(leaveBy, begin)) - begin) / MIN);
  let stayMin = Math.round(Math.min(idealStay, opt.when && !opt.dropIn ? (until - begin) / MIN : available));

  // Daylight and weather are judged for the time you'd actually be there.
  const sun = sunFor(begin, opt.lat, opt.lng, tz);
  const conditions = conditionsFor(world.weather, begin, begin + stayMin * MIN);
  const twilight = TUNING.twilightMin * MIN;
  if (opt.needs?.includes('daylight')) {
    const lightLeft = (sun.sunset + twilight - begin) / MIN;
    if (begin < sun.sunrise - twilight || lightLeft < minStay) return reject(id, 'dark', tr("it'd be dark"));
    stayMin = Math.min(stayMin, Math.round(lightLeft));
  }
  if (opt.needs?.includes('snow')) {
    // We only send someone sledding if we can see snow on the ground.
    if (!conditions.known) return reject(id, 'unconfirmed', tr("can't confirm there's snow"));
    if (conditions.snowIn < SLEDDING_SNOW_IN) return reject(id, 'weather', tr('not enough snow'));
  }
  if (conditions.known) {
    if (opt.setting === 'out') {
      if (conditions.sky === 'storm') return reject(id, 'weather', tr('storms'));
      if (conditions.sky === 'wet') return reject(id, 'weather', tr("it's coming down"));
      if (conditions.feelsF < 0 && !opt.best?.includes('snow')) return reject(id, 'weather', tr('dangerously cold'));
    }
    if (opt.needs?.includes('warm') && conditions.feelsF < 66) return reject(id, 'weather', tr('too cold for it'));
    if (opt.needs?.includes('mild') && conditions.feelsF < 45) return reject(id, 'weather', tr('too cold to enjoy'));
    if (opt.category === 'water' && ((conditions.windMph ?? 0) >= TUNING.tooWindyMph || (conditions.gustMph ?? 0) >= TUNING.tooWindyMph * 1.5)) {
      return reject(id, 'weather', tr('too windy for the water'));
    }
  }
  // Official warnings and bad air, for the time you'd be there. Anything with a roof is still fine.
  const there = [begin, begin + Math.max(stayMin, 1) * MIN] as const;
  const air = airFor(world.live, ...there);
  if (opt.setting === 'out') {
    const warn = warningFor(world.live, ...there);
    if (warn) return reject(id, 'weather', tr("there's a {what} out", { what: alertName(warn.alert.event).toLowerCase() }));
    if (air !== null && air >= AIR.bad) return reject(id, 'weather', tr('the air is bad'));
  }

  // ------------------------------------------------------------ stage 2: score

  const parts: Record<string, number> = {};
  const moments: Candidate['moments'] = [];
  const local = toLocal(begin, tz);
  const hour = local.h + local.mi / 60;
  const end = begin + stayMin * MIN;
  const outdoorsy = opt.setting !== 'in';
  const daylight = begin > sun.sunrise && begin < sun.sunset;
  const dryEnough = !conditions.known || conditions.sky === 'dry';

  // A sunset behind a solid deck of cloud is not a reason to go anywhere, so ask the forecast first.
  const look = skyLook(world.weather, sun.sunset);
  if (opt.best?.includes('sunset') && dryEnough && look !== 'hidden' && begin <= sun.sunset - 10 * MIN && end >= sun.sunset - 5 * MIN) {
    const spare = Math.round((sun.sunset - begin) / MIN);
    const v = { at: fmtAt(sun.sunset, tz), spare };
    if (look === 'colour') moments.push({ score: 0.6, line: tr("Sunset is {at}, and the forecast leaves high cloud for it to light up. You'd be there {spare} minutes ahead.", v) });
    else if (look === 'clear') moments.push({ score: 0.5, line: tr("Sunset is {at} under a clear sky. You'd be there {spare} minutes ahead of it.", v) });
    else moments.push({ score: look ? 0.35 : 0.5, line: tr("Sunset is {at}. You'd be there {spare} minutes ahead of it.", v) });
  }
  if (opt.best?.includes('sunrise') && dryEnough && begin <= sun.sunrise + 10 * MIN && end >= sun.sunrise) {
    moments.push({ score: 0.5, line: tr('Sunrise is {at}. Almost nobody sees it from here. You could.', { at: fmtAt(sun.sunrise, tz) }) });
  }
  for (const m of opt.moments ?? []) {
    if (inSeason(m.season, local.mo, local.d)) moments.push({ score: 0.45, line: m.line });
  }
  if (conditions.known) {
    const feels = Math.round(conditions.feelsF);
    if (opt.best?.includes('snow') && conditions.snowIn >= 3) moments.push({ score: 0.4, line: tr("There's snow on the ground. This is what it's for.") });
    if (opt.best?.includes('hot') && conditions.feelsF >= 84) moments.push({ score: 0.4, line: tr('It feels like {feels}° out. This is the fix.', { feels }) });
    if (outdoorsy && daylight && conditions.sky === 'dry' && conditions.feelsF >= 55 && conditions.feelsF <= 84) {
      moments.push({ score: opt.setting === 'out' ? 0.3 : 0.2, line: tr("It's {temp}° and dry. Days like this are for being outside.", { temp: Math.round(conditions.tempF) }) });
    }
    if (opt.setting === 'in' && (opt.moods.cozy ?? 0) > 0) {
      if (conditions.sky !== 'dry') moments.push({ score: 0.35, line: `${tr(WET_SAID[conditions.word] ?? WET_SAID.raining!)} ${tr('This is where you wait it out.')}` });
      else if (conditions.feelsF < 25) moments.push({ score: 0.3, line: tr("It feels like {feels}° out there. In here it doesn't.", { feels }) });
    }
    if (opt.category === 'water' && conditions.windMph !== null && conditions.sky === 'dry' && daylight) {
      if (conditions.windMph <= TUNING.calmMph) moments.push({ score: 0.3, line: tr('Hardly any wind right now. The lake will be flat.') });
      else if (conditions.windMph >= TUNING.windyMph) parts.wind = -0.15;
    }
    // After dark, under a clear sky and a bright moon, a view or a shoreline is a different place.
    const moonlit = !daylight && begin > sun.sunset + 45 * MIN && conditions.sky === 'dry' && moonNearFull(begin) && skyLook(world.weather, begin) === 'clear';
    if (moonlit && outdoorsy && (opt.category === 'view' || opt.best?.includes('night') || opt.best?.includes('sunset'))) {
      moments.push({ score: 0.3, line: tr('The sky is clear and the moon is close to full. It will be bright out there.') });
    }
    if (opt.setting === 'out' && conditions.sky === 'damp') parts.drizzle = -0.2;
    if (opt.setting === 'out' && conditions.feelsF < 25 && !opt.best?.includes('snow')) parts.cold = -0.2;
  }
  if (opt.setting !== 'in' && air !== null && air >= AIR.poor) parts.air = opt.setting === 'out' ? -0.25 : -0.1;
  // A lawn or a trail is a lesser thing once you can't see it. Views, beer gardens and lit hills are not.
  const unlit = begin > sun.sunset + twilight || begin < sun.sunrise - twilight;
  if (unlit && opt.setting === 'out' && GROUP[opt.category] === 'outdoors' && opt.category !== 'view' && !opt.best?.includes('night')) parts.dark = -TUNING.afterDark;
  if (opt.best?.includes('morning') && hour >= 5 && hour < 10.5) moments.push({ score: 0.2, line: tr("It's at its best in the morning, and it's morning.") });
  if (opt.best?.includes('night') && (hour >= 20 || hour < 3)) moments.push({ score: 0.2, line: tr('It gets better after dark, and it is.') });
  if (opt.when || intent.today) {
    const today = toLocal(req.now, tz);
    // Name the day: "then" leaves the reader to work out which.
    const ahead = Math.round((Date.UTC(local.y, local.mo - 1, local.d) - Date.UTC(today.y, today.mo - 1, today.d)) / DAY);
    const weekday = tr(DAY_NAMES[local.dow]!);
    const day =
      ahead <= 0 ? (hour >= 17 ? tr('tonight') : tr('today'))
      : ahead === 1 ? (hour >= 17 ? tr('tomorrow night') : tr('tomorrow'))
      : ahead < 7 ? tr('on {weekday}', { weekday })
      : tr('on {weekday}, {month} {d}', { weekday, month: tr(MONTH_SHORT[local.mo - 1]!), d: local.d });
    // For something with a start time, the sharpest thing to say is when, and how comfortably you'd make it.
    const spare = Math.round((begin - arrive) / MIN);
    // A single day is worth saying: miss it and it's gone. The calendars only see two weeks ahead, so say no
    // more than that. Most of these come round far less often (a yearly festival), and "two weeks" undersells them.
    // Where the listing says it comes round once a year, say so: that is the real reason not to miss it.
    const yearly = opt.kind === 'event' && ANNUAL.test(`${opt.name} ${opt.story}`);
    const only = opt.oneOff ? (yearly ? tr(', one day a year') : tr(', for one day only')) : yearly ? tr(', and only once a year') : '';
    const v = { at: fmtAt(begin, tz), day, only, spare };
    const starts = tr('It starts {at} {day}{only}', v);
    const timed = spare >= 10 ? `${starts}. ${tr("You'd be there with {spare} minutes in hand.", v)}` : only ? `${starts}. ${tr("You'd just make it.")}` : `${starts}${tr(", and you'd just make it.")}`;
    // A market asked for as "what's on" earns the same credit as an event.
    const open = only ? tr("It's on {day}{only}. Turn up any time.", v) : tr("It's on {day}, and you can turn up any time.", v);
    moments.push({ score: opt.oneOff && (opt.category === 'market' || opt.setting === 'out' || opt.kids === 2) ? 0.3 : 0.25, line: opt.when ? (opt.dropIn ? open : timed) : tr("It's open {day}, and you can turn up any time.", v) });
  }
  moments.sort((a, b) => b.score - a.score);
  if (moments.length) parts.moment = W.moment * Math.min(0.6, moments[0]!.score + 0.3 * moments.slice(1).reduce((s, m) => s + m.score, 0));

  const vibe = VIBES.find((v) => v.id === intent.vibe);
  // "Coffee" is read as cozy and quiet, which is our guess. Where they also chose a feel, a cafe with that feel is
  // as much what they asked for, so the guess doesn't count against it.
  if (wanted.length) parts.mood = W.mood * (vibe && kindFit ? Math.max(moodFit, vibeFit(vibe, opt.moods)) : moodFit);
  // An occasion leans up the order: a one-off that is also a fair or a festival, out of doors, or put on for
  // families. (A Tuesday gig in a bar is also on only once, and gets no such credit: there's one every night.)
  // Only as an answer to what was asked. It never makes a poor fit a good one.
  const occasion = opt.oneOff && (opt.category === 'market' || opt.setting === 'out' || opt.kids === 2);
  if (occasion && !stretch && (wanted.length === 0 || moodFit > 0 || kindFit)) parts.once = TUNING.oneOff;
  // Who's along shades the order; it is never a reason on its own to let something in.
  if (company.length) {
    const fit = company.reduce((s, [m, w]) => s + w * (opt.moods[m] ?? 0), 0) / company.reduce((s, [, w]) => s + w, 0);
    if (fit > 0) parts.company = W.company * fit;
  }
  if (stretch) parts.stretch = -TUNING.stretchPenalty;
  // They named this kind of place outright ("coffee", "a bar").
  if (kindFit) parts.kind = W.kind;
  // A lean, not a gate: the right feel is worth a lot, the wrong one costs a little.
  if (vibe) parts.vibe = W.vibe * vibeFit(vibe, opt.moods) || -TUNING.vibeMiss;
  parts.time = W.time * Math.min(1, stayMin / idealStay);
  // A fifteen-minute curiosity is thin for a whole afternoon.
  if (idealStay < (req.durationMin - 2 * travelMin) * 0.25) parts.slight = -0.1;
  parts.near = W.near * (1 - travelMin / Math.min(TUNING.maxTravelMin, req.durationMin * TUNING.maxTravelShare));
  parts.gem = W.gem * (opt.gem ?? 0.5);
  if (intent.withKids && opt.kids === 2) parts.kids = W.kids;
  if (intent.cheap) parts.cheap = W.cheap * [1, 0.5, -0.35][opt.price]!;

  // Taste is half the kind of place and half what it's like: someone who keeps liking quiet cafes should be shown
  // the quieter restaurants too, not only more cafes.
  const kindTaste = memory.affinity[opt.category] ?? 0;
  const feel = Object.entries(opt.moods) as [Mood, number][];
  const feelTaste = feel.reduce((s, [m, w]) => s + w * (memory.feel[m] ?? 0), 0) / Math.max(1, feel.reduce((s, [, w]) => s + w, 0));
  if (kindTaste || feelTaste) parts.taste = W.taste * (kindTaste + feelTaste) / 2;
  const shown = memory.lastShown.get(id);
  if (shown !== undefined && req.now - shown > TUNING.shownQuietHours * HOUR) {
    const days = (req.now - shown) / DAY;
    parts.seen = -TUNING.shownPenalty * 0.5 ** (days / TUNING.shownHalfDays) - TUNING.justShownPenalty * 0.5 ** (days / TUNING.justShownHalfDays);
  }
  if (went?.liked) {
    parts.been = req.now - went.t < TUNING.wentCooldownDays * DAY ? -TUNING.wentPenalty : 0.1;
  }
  const skips = (memory.skips.get(id) ?? []).filter((t) => req.now - t < 30 * DAY).length;
  if (skips) parts.skipped = -0.15 * Math.min(3, skips);
  if (memory.saved.includes(id)) parts.saved = 0.2;
  parts.jitter = W.jitter * (random(hash(id) ^ req.seed)() - 0.5);

  const score = Object.values(parts).reduce((s, v) => s + v, 0);
  return {
    option: opt, reason: '', wildcard: false, travelMin, begin, stayMin, until,
    waits: begin > arrive + MIN, score, parts, conditions, moments, moodFit,
    ...(stretch ? { stretch } : {}),
  };
}

/**
 * With any time until `req.latest` on offer, when to set out for this option: in time for a show's start, with a
 * few minutes in hand, or as soon as it's open for long enough to be worth going. Never before `req.start`. If it
 * isn't on at all in that time, `req.start`, and the usual checks say why.
 */
function leaveFor(opt: Option, req: Request, travelMin: number, minStay: number, tz: string): number {
  const travel = travelMin * MIN;
  if (opt.when && !opt.dropIn) return Math.max(req.start, opt.when.start - travel - 15 * MIN);
  const from = req.start + travel;
  for (const [open, close] of openIntervals(opt, from, req.latest! + travel, tz)) {
    const there = Math.max(open, from);
    if (close - there >= minStay * MIN && inSeasonAt(opt, there, tz)) return Math.max(req.start, there - travel);
  }
  return req.start;
}

// ---------------------------------------------------------------- stage 3: choose

/** Two shops of one name ("Colectivo", twice): the same kind of place with the same website. Not parks or libraries, which share the city's. */
function sameChain(a: Option, b: Option): boolean {
  const site = (o: Option) => /^https?:\/\/(?:www\.)?([^/]+)/.exec(o.url ?? '')?.[1];
  return a.kind === 'place' && b.kind === 'place' && a.category === b.category && GROUP[a.category] === 'consume' && site(a) !== undefined && site(a) === site(b);
}

function overlap(a: Option, b: Option, named: Category[]): number {
  let p = 0;
  if (sameChain(a, b)) p += TUNING.sameCategory;
  // Asked for food, a second restaurant is no more of a repeat than a market is. Charging it the full price
  // handed a seat to the one food market every single night.
  if (a.category === b.category) p += named.includes(a.category) ? TUNING.sameNamed : TUNING.sameCategory;
  else if (GROUP[a.category] === GROUP[b.category]) p += TUNING.sameGroup;
  if (a.setting === b.setting) p += TUNING.sameSetting;
  if (a.hood === b.hood) p += TUNING.sameHood;
  // Two things at one address are one outing, not two.
  if (Math.abs(a.lat - b.lat) < 0.0008 && Math.abs(a.lng - b.lng) < 0.0008) p += TUNING.sameCategory;
  return p;
}

/**
 * A surprise is a draw, not a ranking: ranked, the same few sights win every time. All three seats are drawn from
 * whatever could be done right now, each a different kind of thing, and every kind gets a fair chance however many of
 * it are on the list. The odd gets better chances, the sights everybody knows (what we'd show a visitor) far worse.
 */
function drawSurprise(ranked: Candidate[], req: Request, memory: Memory): Candidate[] {
  const chosen = ranked.filter((c) => req.keep?.includes(c.option.id));
  const replacing = (req.keep?.length ?? 0) > 0;
  const rng = random(req.seed);
  const near = (a: Option, b: Option) => Math.abs(a.lat - b.lat) < 0.0008 && Math.abs(a.lng - b.lng) < 0.0008;
  const prefer = (from: Candidate[], test: (c: Candidate) => boolean) => (from.some(test) ? from.filter(test) : from);
  while (chosen.length < 3) {
    const eventsFull = !req.intent.today && chosen.filter((x) => x.option.kind === 'event').length >= TUNING.maxEvents;
    const all = ranked.filter((c) => !chosen.includes(c) && !(eventsFull && c.option.kind === 'event'));
    const fresh = all.filter((c) => !req.dealt?.includes(c.option.id));
    let pool = fresh.length || replacing ? fresh : all;
    if (pool.length === 0) break;
    pool = prefer(pool, (c) => !c.stretch);
    // A surprise, not a dare: no park in the dark, no lawn in the drizzle. And the feel they chose still holds.
    pool = prefer(pool, ({ parts: p }) => !(p.dark || p.cold || p.drizzle || p.wind || p.air || p.slight));
    pool = prefer(pool, (c) => (c.parts.vibe ?? 1) > 0);
    pool = prefer(pool, (c) => !chosen.some((x) => near(x.option, c.option)));
    pool = prefer(pool, (c) => chosen.every((x) => x.option.category !== c.option.category));
    if (chosen.length === 2 && GROUP[chosen[0]!.option.category] === GROUP[chosen[1]!.option.category]) {
      pool = prefer(pool, (c) => GROUP[c.option.category] !== GROUP[chosen[0]!.option.category]);
    }
    const top = Math.max(...pool.map((c) => c.score));
    pool = prefer(pool, (c) => c.score >= top * TUNING.surpriseFloor);
    const ofKind = new Map<Category, number>();
    for (const c of pool) ofKind.set(c.option.category, (ofKind.get(c.option.category) ?? 0) + 1);
    const weights = pool.map((c) => {
      const o = c.option;
      const shown = memory.lastShown.get(o.id);
      const seen = shown !== undefined && req.now - shown < TUNING.surpriseSeenDays * DAY ? TUNING.surpriseSeen : 1;
      const known = 1 - TUNING.surpriseKnown * (o.moods.showoff ?? 0);
      return (Math.max(0.01, c.score) * (1 + (o.moods.odd ?? 0)) * known * seen) / Math.sqrt(ofKind.get(o.category)!);
    });
    let r = rng() * weights.reduce((s, w) => s + w, 0);
    chosen.push(pool.find((_, i) => (r -= weights[i]!) <= 0) ?? pool[0]!);
  }
  return chosen;
}

function choose(ranked: Candidate[], req: Request, memory: Memory): Candidate[] {
  if (req.intent.surprise) return drawSurprise(ranked, req, memory);
  const chosen = ranked.filter((c) => req.keep?.includes(c.option.id));
  const replacing = (req.keep?.length ?? 0) > 0;
  const rng = random(req.seed);
  const allEvents = req.intent.today || req.intent.kinds.includes('music') || req.intent.kinds.includes('show');
  // When they named a kind of thing ("music & shows", "coffee"), every seat goes to that kind, or to something
  // on tonight in the same family (a dance night or a market for a gig), while there is any. Not a dumpling shop.
  const named = req.intent.kinds;
  const inFamily = (c: Candidate) => named.length === 0 || named.includes(c.option.category)
    || (c.option.kind === 'event' && named.some((k) => GROUP[k] === GROUP[c.option.category]));
  while (chosen.length < 3) {
    // Dated events are the spice, not the meal: the list of places is the product. No more than two of the
    // three seats go to them, unless what's on (or a stage) is exactly what was asked for.
    const eventsFull = !allEvents && chosen.filter((x) => x.option.kind === 'event').length >= TUNING.maxEvents;
    const all = ranked.filter((c) => !chosen.includes(c) && !(eventsFull && c.option.kind === 'event'));
    // "Deal three more" means three others, while there are any. Replacing one card never brings an old one back:
    // the seat stays empty instead, and the page says that was the last good one.
    const fresh = all.filter((c) => !req.dealt?.includes(c.option.id));
    const open = fresh.length || replacing ? fresh : all;
    const pool = open.some(inFamily) ? open.filter(inFamily) : open;
    if (pool.length === 0) break;
    // The bar is set by what's still on the table, not by what has already been dealt.
    const top = Math.max(...pool.map((c) => c.score), ...chosen.map((c) => c.score));

    // The third pick is a left turn: still a real fit, but not the obvious next one. Asked for a stage, a gig in a
    // bar or a restaurant counts as a turn even beside two other gigs, and is the one leaned to: the touring act
    // at the theatre will rank well on its own, and this keeps a seat for the band down the street.
    if (chosen.length === 2 && !replacing) {
      const stage = named.includes('music') || named.includes('show');
      const barRoom = (c: Candidate) => stage && c.option.atBar === true && !chosen.some((x) => x.option.atBar);
      const fair = pool.filter(
        (c) => !chosen.some((x) => sameChain(x.option, c.option)) && c.score >= top * TUNING.wildcardFloor && (chosen.every((x) => x.option.category !== c.option.category) || (!stage && named.includes(c.option.category)) || barRoom(c)),
      );
      // Not the obvious one, but still with the feel they asked for, while there is any.
      const felt = fair.filter((c) => (c.parts.vibe ?? 0) > 0);
      const turns = felt.length > 0 ? felt : fair;
      if (turns.length > 1 || felt.length > 0) {
        const weights = turns.map((c) => {
          const fresh = memory.lastShown.has(c.option.id) ? 1 : 1.5;
          const elsewhere = chosen.every((x) => GROUP[x.option.category] !== GROUP[c.option.category]) || (stage && c.option.atBar) ? 2 : 1;
          // A left turn should be worth taking: lean to what we'd vouch for, and to the odd.
          const worth = (0.6 + (c.option.gem ?? 0.5)) * (1 + 0.5 * (c.option.moods.odd ?? 0));
          return Math.max(0.01, c.score) ** 2 * fresh * elsewhere * worth;
        });
        let r = rng() * weights.reduce((s, w) => s + w, 0);
        const turn = turns.find((_, i) => (r -= weights[i]!) <= 0) ?? turns[0]!;
        chosen.push({ ...turn, wildcard: turn !== pool[0] });
        continue;
      }
    }

    let best = pool[0]!;
    let bestValue = -Infinity;
    for (const c of pool) {
      const value = c.score - chosen.reduce((s, x) => s + overlap(c.option, x.option, named), 0);
      if (value > bestValue) [best, bestValue] = [c, value];
    }
    chosen.push(best);
  }
  return chosen;
}

// ---------------------------------------------------------------- stage 4: explain

/** [what it's for, also good for] — the softer line is used when the fit is partial. */
const MOOD_LINE: Record<Mood, [string, string]> = {
  think: [N("You wanted quiet. This is the kind you don't have to ask for."), N("Not silent, but there's room to be left alone.")],
  date: [N("Made for two people who'd rather talk than look at their phones."), N('Works for two, if you let it.')],
  kids: [N('Built with kids in mind. They can be themselves here.'), N('Kids are welcome here, not just tolerated.')],
  showoff: [N('This is the Madison you want a visitor to go home talking about.'), N('A good one to show somebody from out of town.')],
  move: [N("You'll use your legs and forget you meant to."), N('Some moving involved, none of it punishing.')],
  eat: [N("You're hungry. This is worth being hungry for."), N("There's food, and it's better than it needs to be.")],
  drink: [N('A proper drink, no performance required.'), N('You can get a drink here, and a decent one.')],
  learn: [N("You'll leave knowing something you didn't."), N('You might learn something by accident.')],
  nature: [N("Real trees, real water, closer than you'd think."), N("More green than you'd expect this close in.")],
  cozy: [N('Warm, dry, and in no hurry to move you along.'), N('Indoors, and nobody will rush you.')],
  lively: [N('Other people, some noise, a reason to stay out.'), N("There'll be people around, in the good way.")],
  odd: [N("You wouldn't have thought of it. That's the point."), N('A little off the usual list.')],
};

/** They named this kind of place. Worded by what was asked for, never by a word they may not have used. */
const KIND_LINE: Partial<Record<Category, string>> = {
  food: N('You wanted to eat. This is a place that exists to feed you.'),
  market: N('You wanted to eat. This is a market, so you can look before you choose.'),
  bar: N('You wanted a drink. This is a bar, so that part is covered.'),
  cafe: N('This is a cafe first and everything else second, which is what you asked for.'),
  treat: N("You wanted something sweet. That's this place's whole job."),
  museum: N('You wanted something to look at and think about. A museum is built for that.'),
  bookstore: N('You wanted books and ideas. This is a bookstore, so start at any shelf.'),
  library: N('You wanted books and ideas. A library has more of both than you can use.'),
  talk: N('You wanted ideas. This is someone explaining theirs out loud.'),
  music: N("You wanted to be in an audience. Here it's for music."),
  show: N('You wanted to be in an audience. This is a show, so take a seat.'),
  play: N('You wanted to play. This place is set up for exactly that.'),
};

/**
 * What to say when nothing sharper applies: a few honest lines per family, so
 * no single one becomes wallpaper. They claim only what the family guarantees.
 */
const GROUP_LINES: Record<string, string[]> = {
  outdoors: [
    N("It's close and it's outside. That's most of what you need."),
    N("You'll be outdoors, which is half the reason to leave the house."),
    N('Open air, and nobody setting the pace.'),
    N('Being outside for a while tends to fix more than it should.'),
  ],
  consume: [
    N('Nothing to plan. You turn up and order.'),
    N("It's on a short list that somebody wrote by hand."),
    N('A small decision that is hard to regret.'),
    N("Open when you'd get there, and worth the trip on its own."),
    N('The note below says what to do there. That is the whole plan.'),
  ],
  mind: [
    N('An hour here goes somewhere.'),
    N("You'll come out with something to talk about."),
    N('It asks for your attention and gives something back.'),
    N('It gives your head something to do besides scroll.'),
  ],
  lively: [
    N("Something's actually happening here."),
    N('A place with something on, not only somewhere to be.'),
    N("You won't have to make your own entertainment."),
    N('It gives the outing a centre: something to do, not just somewhere to sit.'),
  ],
};

const EVENT_LINES = [N("Something's actually happening here."), N("It's on the calendar, which most of this list isn't.")];

/** The same items, started from a place that depends only on `id`: a given option tends to get the same line. */
function rotate<T>(items: T[], id: string): T[] {
  const k = items.length ? hash(id) % items.length : 0;
  return [...items.slice(k), ...items.slice(0, k)];
}

/**
 * True, checkable things about this pick for this request, each straight from
 * a field: travel time, price, hours, editorial weight, ideal stay, weather.
 * Nothing here is an opinion the data can't back.
 */
function facts(c: Candidate, req: Request, world: World): string[] {
  const o = c.option;
  const tz = world.city.tz;
  const out: string[] = [];
  if (o.when) {
    if (o.venue) out.push(tr("It's at {venue}, about {min} minutes from where you're starting.", { venue: o.venue, min: c.travelMin }));
    return out;
  }
  const group = GROUP[o.category];
  const local = toLocal(c.begin, tz);
  const hour = local.h + local.mi / 60;
  const solid = vouched(o, c.begin, tz);
  const idealStay = o.minutes[1];
  if (c.travelMin >= 2 && c.travelMin <= TUNING.closeMin) out.push(tr('Only {min} minutes away. You could be there before you talk yourself out of it.', { min: c.travelMin }));
  if ((o.gem ?? 0.5) >= TUNING.vouchGem) out.push(tr("One of the places on this list I'd vouch for hardest."));
  if (group !== 'outdoors' && c.until - c.begin < 20 * HOUR) {
    const until = fmtUntil(c.until, tz);
    if (hour >= 21 || hour < 4) out.push(solid ? tr("Open {until}, which isn't a given at this hour.", { until }) : tr("Usually open {until}, which isn't a given at this hour.", { until }));
    else if (hour < 7.5 && !c.waits) out.push(solid ? tr("Open this early, which most places aren't.") : tr("Usually open this early, which most places aren't."));
  }
  if (!req.intent.cheap && group !== 'outdoors') {
    if (o.price === 0) out.push(tr('It costs nothing to walk in.'));
    else if (o.price === 1 && o.category !== 'cafe' && o.category !== 'treat') out.push(tr("It's on the cheap end: a few dollars covers it."));
  }
  if (solid && o.checked && Math.abs(req.now - Date.parse(o.checked)) < TUNING.freshCheckDays * DAY) {
    out.push(tr('The hours on this card were checked by hand, not guessed.'));
  }
  if (c.stayMin >= idealStay) {
    if (idealStay <= 30) out.push(tr("It doesn't ask for long. {min} minutes does it justice.", { min: idealStay }));
    else if (idealStay >= 90) out.push(tr('You have enough time to do it properly, not just look in.'));
  }
  if (o.setting === 'in' && c.conditions.known && (c.conditions.sky !== 'dry' || c.conditions.feelsF < 25)) {
    out.push(tr("It's indoors, and in this weather that counts."));
  }
  return out;
}

/**
 * One reason per card, the sharpest true one. In order: a moment that won't
 * keep (sunset, a seasonal peak, the weather); their own history with it;
 * the place's own line for what they asked; a lesser moment; a general line
 * for what they asked; the place's own line regardless; a fact; a stock line.
 * `used` holds lines already given to earlier picks: three cards never share a reason.
 */
function explain(c: Candidate, req: Request, world: World, used: Set<string>): string {
  const o = c.option;
  const lines: string[] = [];
  const top = c.moments[0];
  if (top && top.score >= TUNING.strongMoment) lines.push(top.line);
  if (world.memory.saved.includes(o.id)) lines.push(tr("You saved this one. Now's a good time for it."));
  if (c.parts.been && c.parts.been > 0) lines.push(tr('You liked it last time.'));

  const vibe = VIBES.find((v) => v.id === req.intent.vibe);
  // What they asked for, strongest first: the moods in their words, the feel they picked, then who's coming along.
  // With a kind of place named, its moods are our guess, so the feel they picked goes first (as in the score).
  const byFit = (moods: Partial<Record<Mood, number>>) =>
    (Object.entries(moods) as [Mood, number][]).map(([m, w]) => [m, w * (o.moods[m] ?? 0)] as const).sort((a, b) => b[1] - a[1]);
  const wanted = byFit(req.intent.moods)[0];
  const [inWords, inFeel] = [byFit(req.intent.moods), byFit(vibe?.moods ?? {})];
  const asked: Mood[] = [...(req.intent.kinds.includes(o.category) ? [...inFeel, ...inWords] : [...inWords, ...inFeel]), ...byFit(req.intent.company ?? {})].filter(([, fit]) => fit > 0).map(([m]) => m);
  if (req.intent.withKids) asked.push('kids');
  const why = o.why ?? {};
  const lead = Object.values(why)[0];
  // The place's own sentence for that. With nothing asked, or for the left turn, its lead sentence.
  const own = asked.map((m) => why[m]).find(Boolean) ?? (asked.length === 0 || c.wildcard ? lead : undefined);
  if (own) lines.push(own);
  if (top && top.score >= 0.2) lines.push(top.line);

  const lineFor = (m: Mood) => tr(MOOD_LINE[m][(o.moods[m] ?? 0) >= 1 ? 0 : 1]).replace('Madison', world.city.name);
  if (vibe && vibeFit(vibe, o.moods) >= 0.6) lines.push(tr(vibe.line));
  const kind = req.intent.kinds.includes(o.category) ? KIND_LINE[o.category] : undefined;
  if (kind) lines.push(tr(kind));
  if (wanted && wanted[1] > 0) lines.push(lineFor(wanted[0]));
  if (req.intent.withKids && wanted?.[0] !== 'kids' && (o.moods.kids ?? 0) > 0) lines.push(lineFor('kids'));
  if (req.intent.cheap && o.price === 0) lines.push(tr('And it costs nothing.'));
  if (lead) lines.push(lead);
  lines.push(...rotate(facts(c, req, world), o.id));
  lines.push(...rotate(o.kind === 'event' ? EVENT_LINES : GROUP_LINES[GROUP[o.category]]!, o.id).map((l) => tr(l)));
  lines.push(tr('It fits the time you have: about {stay} minutes there, {travel} each way.', { stay: c.stayMin, travel: c.travelMin }));
  // One reason. Never a list.
  // Two cards saying the same thing with different minutes in it are still saying the same thing.
  // (Not so for events: the time each one starts is the point.)
  const key = (l: string) => (o.kind === 'event' ? l : l.replace(/\d+/g, '#'));
  const line = lines.find((l) => !used.has(key(l))) ?? '';
  used.add(key(line));
  return c.wildcard ? `${tr('The left turn.')} ${line}` : line;
}

/** What ruled them out, for one place and for several: "is closed then", "are closed then". */
const GATE_WORDS: Record<Gate, [one: string, many: string]> = {
  dismissed: [N('you passed on'), N('you passed on')], disliked: [N("you didn't love"), N("you didn't love")],
  today: [N("isn't on that day"), N("aren't on that day")], mood: [N("doesn't match what you asked for"), N("don't match what you asked for")],
  kids: [N("isn't for kids"), N("aren't for kids")], forkids: [N('is put on for kids'), N('are put on for kids')], price: [N("isn't cheap"), N("aren't cheap")], inside: [N('is outdoors'), N('are outdoors')],
  far: [N('is too far for the time you have'), N('are too far for the time you have')], season: [N('is out of season'), N('are out of season')],
  closed: [N('is closed then'), N('are closed then')], short: [N("wouldn't leave you enough time"), N("wouldn't leave you enough time")],
  missed: [N('has already started'), N('have already started')], late: [N('starts after the time you have'), N('start after the time you have')],
  dark: [N('needs daylight'), N('need daylight')], weather: [N("doesn't suit the weather"), N("don't suit the weather")],
  unconfirmed: [N("can't be confirmed"), N("can't be confirmed")],
};

/** What a kind of place is called, in the plural, at the start of a sentence. */
const KIND_WORDS: Record<Category, string> = {
  park: N('Parks'), trail: N('Trails'), water: N('The beaches and boat rentals'), garden: N('Gardens'), view: N('Lookouts'),
  cafe: N('Cafes'), bar: N('Bars'), food: N('Places to eat'), treat: N('Sweet shops'),
  museum: N('Museums'), bookstore: N('Bookstores'), library: N('Libraries'), talk: N('Talks'), oddity: N('Oddities'),
  music: N('Gigs'), show: N('Shows'), market: N('Markets'), play: N('Places to play'),
};

/**
 * They named the thing ("coffee", "swimming", "sledding") and none of it can be done just then, so the picks
 * are the nearest fits instead. Say so, and say why, rather than let a park pass for a sledding hill.
 */
function missedFor(picks: Candidate[], ranked: Candidate[], rejected: Rejection[], req: Request, world: World, conditions: Conditions): string | null {
  const { intent } = req;
  if (picks.length === 0 || intent.today) return null;
  const why = (ids: Set<string>) => {
    const counts = new Map<Gate, number>();
    for (const r of rejected) if (ids.has(r.id) && r.gate !== 'dismissed' && r.gate !== 'disliked') counts.set(r.gate, (counts.get(r.gate) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  // Asked of the sky, not of the picks: a park that is also a sledding hill is still only a park without snow.
  if (intent.snow && !conditions.known) return tr("I can't see the forecast just now, so I can't promise there's snow on the ground. Here's what else fits.");
  if (intent.snow && conditions.snowIn < SLEDDING_SNOW_IN) return tr("There isn't enough snow on the ground for that, so here's what else fits.");
  const named = intent.kinds;
  const fits = (o: Option) => named.includes(o.category) || (o.kind === 'event' && named.some((k) => GROUP[k] === GROUP[o.category]));
  if (named.length === 0 || picks.some((p) => fits(p.option))) return null;
  // There were some, and they've been dealt already: don't blame the hour.
  if (ranked.some((c) => fits(c.option) && req.dealt?.includes(c.option.id))) return tr("That's all of that kind that fits, so here's what else does.");
  const gate = why(new Set(world.options.filter((o) => named.includes(o.category)).map((o) => o.id)));
  return gate ? tr("{kinds} {why}, so here's what else fits.", { kinds: tr(KIND_WORDS[named[0]!]), why: tr(GATE_WORDS[gate][1]) }) : null;
}

function noteFor(picks: Candidate[], rejected: Rejection[], req: Request, world: World): string | null {
  const { intent } = req;
  const lost = intent.lost ? `${tr("I didn't follow that, so here's what's good regardless.")} ` : '';
  if (picks.length >= 3) return lost || null;
  // Things that simply aren't what was asked for are not a reason; only count those when nothing else explains it.
  // Nor are the ordinary places a "what's on" request never meant.
  // Only what is on that day counts: a gig next week is not why nothing is on this afternoon.
  const dayEnd = endOfDay(Math.max(req.latest ?? 0, req.start + req.durationMin * MIN), world.city.tz);
  const thatDay = new Set(world.options.filter((o) => !o.when || o.when.start < dayEnd).map((o) => o.id));
  const onDay = rejected.filter((r) => thatDay.has(r.id));
  const relevant = onDay.filter((r) => r.gate !== 'dismissed' && r.gate !== 'mood' && r.gate !== 'today');
  const counted = relevant.length ? relevant : onDay.filter((r) => r.gate !== 'dismissed' && r.gate !== 'today');
  const counts = new Map<Gate, number>();
  for (const r of counted) counts.set(r.gate, (counts.get(r.gate) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  const because = top.map(([g, n]) => `${n} ${tr(GATE_WORDS[g][n === 1 ? 0 : 1])}`).join(tr(', and '));
  if (picks.length === 0) {
    if (top[0]?.[0] === 'far') {
      // Say how far we were willing to look, and what the nearest miss was, so the fix is obvious.
      const reach = Math.round(Math.min(TUNING.maxTravelMin, req.durationMin * TUNING.maxTravelShare));
      const far = new Set(rejected.filter((r) => r.gate === 'far').map((r) => r.id));
      const nearest = world.options
        .filter((o) => far.has(o.id))
        .map((o) => ({ o, min: travelMinutes(req.origin, o, req.mode) }))
        .sort((a, b) => a.min - b.min)[0];
      const how = { walk: tr('on foot'), bike: tr('by bike'), drive: tr('by car') }[req.mode];
      const next = nearest ? ` ${tr('The nearest is {name}, about {min} minutes away.', { name: nearest.o.venue ?? nearest.o.name, min: nearest.min })}` : '';
      const fix = req.mode === 'drive' ? tr('Give it more time and it opens up.') : tr('More time, or going by car, opens it up.');
      return `${lost}${tr("Nothing close enough. With the time you have I only look within about {reach} minutes {how}, and nothing that fits is that near where you're starting.", { reach, how })}${next} ${fix}`;
    }
    if (intent.today) {
      const known = because ? tr('Of the events and markets I know about, {because}.', { because }) : tr("I don't know of an event or a market then.");
      return req.latest
        ? `${lost}${tr('Nothing on for the rest of the day.')} ${known}`
        : `${lost}${tr('Nothing on in the time you have.')} ${known} ${tr('More time, or "any time today", would open things up.')}`;
    }
    const tip = top[0]?.[0] === 'mood' ? tr('Try fewer words, or just ask for a surprise.') : tr('A different start time would open things up.');
    return `${lost}${tr('Nothing honest to suggest for that. Of the places I know, {because}.', { because: because || tr('none fit') })} ${tip}`;
  }
  const v = { because: because ? ` (${because})` : '' };
  return `${lost}${picks.length === 1 ? tr('Only one thing really fits right now{because}. Better that than filler.', v) : tr('Only two things really fit right now{because}. Better that than filler.', v)}`;
}

// ---------------------------------------------------------------- the one entry point

/** What to say above the picks when a warning or the air shaped them. */
function alertFor(req: Request, world: World, picks: { option: Option }[]): string | null {
  const from = req.start;
  const to = (req.latest ?? req.start) + req.durationMin * MIN;
  // With the whole day on offer, a park before tonight's storm is a fair pick: then don't say nothing here is outdoors.
  const roofed = picks.some((p) => p.option.setting === 'out') ? '' : ` ${tr('Nothing here needs you to be outdoors.')}`;
  const warn = warningFor(world.live, from, to);
  if (warn) return `${alertLine(warn.alert, world.city.tz)}${roofed}`;
  // The air is spoken of as it is "just now", so ask about the coming hours, not tonight's.
  const air = airFor(world.live, from, req.start + req.durationMin * MIN);
  if (air !== null && air >= AIR.bad) return `${tr('The air is bad just now (index {aqi}).', { aqi: Math.round(air) })}${roofed}`;
  if (air !== null && air >= AIR.poor) return tr("The air is hazy just now (index {aqi}), so I've leaned away from outdoor ideas.", { aqi: Math.round(air) });
  return null;
}

export function match(req: Request, world: World): Result {
  const conditions = conditionsFor(world.weather, req.start, req.start + req.durationMin * MIN);
  const sun = sunFor(req.start, world.city.center.lat, world.city.center.lng, world.city.tz);
  // A tornado or a blizzard is not something to route around. Say so, and offer nothing.
  const danger = warningFor(world.live, req.start, req.start + Math.min(req.durationMin, 120) * MIN);
  if (danger?.level === 'shelter') {
    return { picks: [], note: `${alertLine(danger.alert, world.city.tz)} ${tr("Stay in. I'll have ideas when it lifts.")}`, empty: 'shelter', alert: null, conditions, sun, debug: { ranked: [], rejected: [] } };
  }
  const ranked: Candidate[] = [];
  const rejected: Rejection[] = [];
  for (const opt of world.options) {
    const a = assess(opt, req, world);
    if ('gate' in a) rejected.push(a);
    else ranked.push(a);
  }
  ranked.sort((a, b) => b.score - a.score || a.option.id.localeCompare(b.option.id));
  const used = new Set<string>();
  const chosen = choose(ranked, req, world.memory);
  const own = chosen.length;
  // Never for "what's on": a map place is an ordinary restaurant, not something happening that day.
  if (world.fallback?.length && own < 3 && !req.intent.today) {
    // The list came up short. Fill the empty seats from the map: same gates, no opinions.
    const extra: Candidate[] = [];
    for (const opt of world.fallback) {
      const a = assess(opt, req, world);
      if (!('gate' in a)) extra.push(a);
    }
    extra.sort((a, b) => b.score - a.score || a.option.id.localeCompare(b.option.id));
    chosen.push(...extra.filter((c) => req.keep?.includes(c.option.id)).slice(0, 3 - chosen.length));
    while (chosen.length < 3) {
      let best: Candidate | undefined;
      let bestValue = -Infinity;
      for (const c of extra) {
        if (chosen.includes(c) || (req.keep?.length && req.dealt?.includes(c.option.id))) continue;
        // A map place already dealt gives way to one that hasn't been.
        const value = c.score - chosen.reduce((s, x) => s + overlap(c.option, x.option, req.intent.kinds), 0) - (req.dealt?.includes(c.option.id) ? 10 : 0);
        if (value > bestValue) [best, bestValue] = [c, value];
      }
      if (!best) break;
      chosen.push(best);
    }
  }
  const borrowed = chosen.length - own;
  const SAID = { indoors: tr('Not outdoors, I know.'), off: tr('Not quite what you asked for.') };
  const picks = chosen
    .map((c, i) => {
      const turn = i < own && c.wildcard && !c.stretch;
      const why = i < own ? explain(c.stretch ? { ...c, wildcard: false } : c, req, world, used) : tr("Open, and about {min} minutes away. Beyond that, you'd be finding out for me.", { min: c.travelMin });
      return { ...c, reason: c.stretch ? `${SAID[c.stretch]} ${why}` : why, ...(turn ? { turn } : {}) };
    })
    // What was asked for always comes first; a stretch follows it. (Stable, so the rest of the order holds.)
    .sort((a, b) => Number(Boolean(a.stretch)) - Number(Boolean(b.stretch)));
  const allStretch = picks.length > 0 && picks.every((p) => p.stretch);
  const strip = ({ conditions: _c, moments: _m, moodFit: _f, ...pick }: Candidate): Pick => pick;
  const missed = missedFor(picks, ranked, rejected, req, world, conditions);
  // (A pick held in place while another is replaced hasn't come round again. It never left.)
  const repeats = picks.filter((p) => req.dealt?.includes(p.option.id) && !req.keep?.includes(p.option.id)).length;
  const round = !repeats ? null
    : repeats === picks.length ? tr("You've seen everything that fits, so this starts again from the top.")
    : tr("That's everything that fits, so some of these you've already seen.");
  const note = borrowed
    ? own === 0
      ? tr('Nothing on my own list fits from where you are, so these come from the map: open and nearby, but nobody has vouched for them.')
      : own === 1
        ? borrowed === 1 ? tr('Only one from my own list fits, so the rest comes from the map: open and nearby, but not vouched for.') : tr('Only one from my own list fits, so the rest come from the map: open and nearby, but not vouched for.')
        : tr('Only two from my own list fit, so the rest comes from the map: open and nearby, but not vouched for.')
    : allStretch
      // Already said, and better, by what was missed.
      ? missed ? null : picks.length === 1 ? tr('Nothing that is quite what you asked for fits right now, so this is the nearest I have. Each says where it departs.') : tr('Nothing that is quite what you asked for fits right now, so these are the nearest I have. Each says where it departs.')
      : noteFor(picks, rejected, req, world);
  return {
    picks: picks.map(strip),
    note: [holidayLine(picks, req, world.city.tz), round, missed, note].filter(Boolean).join(' ') || null,
    ...(picks.length ? {} : { empty: emptyFor(rejected, req, world) }),
    ...(repeats ? { wentRound: true } : {}),
    alert: alertFor(req, world, picks),
    conditions,
    sun,
    debug: { ranked: ranked.map(strip), rejected },
  };
}

/** With nothing to offer, the gist of why: the heading over the empty page says it. */
function emptyFor(rejected: Rejection[], req: Request, world: World): Result['empty'] {
  const note = noteGate(rejected, req, world);
  return note === 'far' ? 'far' : req.intent.today ? 'day' : 'none';
}

/** The commonest reason that day's places were ruled out, as noteFor counts them. */
function noteGate(rejected: Rejection[], req: Request, world: World): Gate | undefined {
  const dayEnd = endOfDay(Math.max(req.latest ?? 0, req.start + req.durationMin * MIN), world.city.tz);
  const thatDay = new Set(world.options.filter((o) => !o.when || o.when.start < dayEnd).map((o) => o.id));
  const onDay = rejected.filter((r) => thatDay.has(r.id));
  const relevant = onDay.filter((r) => r.gate !== 'dismissed' && r.gate !== 'mood' && r.gate !== 'today');
  const counted = relevant.length ? relevant : onDay.filter((r) => r.gate !== 'dismissed' && r.gate !== 'today');
  const counts = new Map<Gate, number>();
  for (const r of counted) counts.set(r.gate, (counts.get(r.gate) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Whether the hours at `t` can be stated as fact. Checked hours can, except on a holiday the place has said
 * nothing about; what it has said about that very day always can. Rules nobody had to check (city parks) hold.
 */
function vouched(o: Option, t: number, tz: string): boolean {
  const date = localDatePlus(t, 0, tz);
  if (datedOn(o, date)) return true;
  return o.hoursTrust === 'solid' && !(o.checked && holidayOn(date));
}

/** On a holiday, what the page can't know about the hours it shows. Nothing, when every pick is sure. */
function holidayLine(picks: Pick[], req: Request, tz: string): string | null {
  const holiday = holidayOn(localDatePlus(picks[0]?.begin ?? req.start, 0, tz));
  if (!holiday) return null;
  const v = { holiday: cap(tr(holiday.name)) };
  if (holiday.shut) return tr("{holiday}: I've left out anywhere indoors that hasn't said it's open.", v);
  return picks.some((p) => !p.option.when && !vouched(p.option, p.begin, tz)) ? tr('{holiday}: plenty of places close early or stay shut, so check before you go.', v) : null;
}

/** "Open until 9 pm" — hedged with "usually" whenever the hours aren't verified. */
export function statusLine(pick: Pick, now: number, tz: string): string {
  const { option: opt } = pick;
  const solid = vouched(opt, pick.begin, tz);
  if (opt.when && !opt.dropIn) return tr('Starts {at}', { at: fmtAt(pick.begin, tz) });
  const future = pick.begin - now > 30 * MIN;
  const v = {
    at: fmtAt(pick.begin, tz),
    closes: (pick.until - pick.begin) / MIN > 20 * 60 ? tr('all day') : fmtUntil(pick.until, tz),
    soon: pick.until - pick.begin < 60 * MIN ? ` ${tr('({min} min after you arrive)', { min: Math.round((pick.until - pick.begin) / MIN) })}` : '',
  };
  if (pick.waits) return solid ? tr('Opens {at}, {closes}', v) : tr('Usually opens {at}, {closes}', v);
  if (future) return solid ? tr('Open {at}, {closes}{soon}', v) : tr('Usually open {at}, {closes}{soon}', v);
  return solid ? tr('Open {closes}{soon}', v) : tr('Usually open {closes}{soon}', v);
}

// ---------------------------------------------------------------- small deterministic helpers

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
