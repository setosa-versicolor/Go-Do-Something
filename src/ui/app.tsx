import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { city, ice, places, shape } from '../cities/madison';
import { COMPANY, TILES } from '../core/asks';
import { loadEvents, SOURCES, thanks } from '../core/events';
import { inSeasonAt, openIntervals } from '../core/hours';
import { AURORA_KP, fetchLive, headline, kpFor, warningFor, type Live as LiveNow } from '../core/live';
import { moonPhase } from '../core/moon';
import { momentStart, momentWhen, moments, type MomentKind } from '../core/moments';
import { fetchJson } from '../core/net';
import { lakesUnderIce, loadLakes, type LakesFile } from '../core/lakes';
import { loadNearby } from '../core/nearby';
import { directionsUrl, miles, offsetMiles, travelLabel, type LatLng, type Mode } from '../core/geo';
import { append, MAX_SAVED, pendingCheckIn, summarize, type Entry, type Verb } from '../core/history';
import { parseIntent, resolveStart } from '../core/intent';
import { keyEventFor, keyEvents, kindWord, whenLong, whenShort, type KeyEvent, type Look, type Sport } from '../core/key';
import { match, statusLine, type Pick, type Request, type Result } from '../core/match';
import { sunFor } from '../core/sun';
import { DAY, HOUR, MIN, daySaid, daysFrom, endOfDay, fmtDay, fmtTime, parseLocalInput, toLocal, toLocalInput } from '../core/time';
import { cap, getLang, LANGS, N, root, t as tr } from '../core/i18n';
import { GROUP, type Category, type Option } from '../core/types';
import { conditionsFor, fetchWeather, hourAt, skyLook, type Weather } from '../core/weather';
import type { Diorama, Live, Pin, Pose, Shot, SkyInput, View as FreeCamera } from './scene';
import { partOfDay, skyAt } from './sky';
import { GUIDE, GUIDE_ES, SKY } from '../site/pages';
import { Intro } from './intro';
import { logSay, sayLogOn } from './say-log';
import { DIM, IDLE, onLake, plan, Tour, useIdle, type Phase, type Stop } from './tour';
import { VibeIcon, vibeLabel, VibeSheet } from './vibe';
import { forgetEverything, loadForecast, loadLangChoice, loadLog, loadKeyShow, loadMode, loadStart, loadTheme, markIntroSeen, saveForecast, saveLangChoice, saveLog, saveKeyShow, saveMode, saveStart, saveTheme, seenIntro, type KeyShow, type Theme } from './store';

const tz = city.tz;

// Tiles and pills are just canned words: they go through the same parser as typing does.
const MOODS = TILES;
// The page can't ask again once a phone or browser has said no, so say where the switch is.
const BLOCKED = /iPhone|iPad|iPod/.test(navigator.userAgent)
  ? N('Your phone isn’t letting this browser share a location. In the Settings app, go to Privacy & Security › Location Services, find this browser in the list, choose “While Using the App”, then come back and reload.')
  : /Android/.test(navigator.userAgent)
    ? N('Location is turned off for this site. Tap the icon beside the address, open Permissions, allow Location, then reload.')
    : N('Location is turned off for this site. Click the icon beside the address, allow Location, then reload.');

/** The id in a link to one thing that's on (#/e/<id>), opened as the map's card for it. */
function linkedEvent(hash: string): string | null {
  const m = /^#\/e\/(.+)$/.exec(hash);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]!);
  } catch {
    return null;
  }
}

const DURATIONS: [number, string, string][] = [
  [60, N('An hour'), N('in and out')], [120, N('Two hours'), N('room to linger')], [180, N('Three hours'), N('a proper outing')], [300, N('Half the day'), N('no rush at all')],
];
/** What's on, with no time named ("now" is a time): the day is what's meant. */
function wantsDay(words: string): boolean {
  const intent = parseIntent(words);
  return intent.today && !intent.start && !/(^|[^\p{L}])(now|ahora)(?![\p{L}])/iu.test(words);
}

// The values are words the parser reads (in English, whatever the page's language); the labels are what's shown.
const STARTS: [string, string][] = [
  ['now', N('now')], ['anytime', N('any time today')], ['tonight', N('tonight')], ['tomorrow morning', N('tomorrow morning')],
  ['saturday morning', N('Saturday morning')], ['pick', N('at a time I pick…')],
];
const MODES: [Mode, string][] = [['walk', N('on foot')], ['bike', N('by bike')], ['drive', N('by car')]];
const THINKING = [N("Checking what's open…"), N('Looking at the sky…'), N('Leaving out the obvious…')];
const COUNT = [N('Nothing'), N('One'), N('Two'), N('Three')];
/** The part of the day, as the headings say it. */
const PART_SAID = { morning: N('morning'), afternoon: N('afternoon'), evening: N('evening'), night: N('night') } as const;
/** What a place is, over its card. */
const CATEGORY_SAID: Record<Category, string> = {
  park: N('Park'), trail: N('Trail'), water: N('Water'), garden: N('Garden'), view: N('View'),
  cafe: N('Cafe'), bar: N('Bar'), food: N('Food'), treat: N('Treat'),
  museum: N('Museum'), bookstore: N('Bookstore'), library: N('Library'), talk: N('Talk'), oddity: N('Oddity'),
  music: N('Music'), show: N('Show'), market: N('Market'), play: N('Play'),
};
/** `?weather=snow` (or ice, rain, storm, fog, clear) dresses the model for weather we aren't having, to look at it. The picks still use the real forecast. */
const ALL_ICE = shape.lakes.map((l) => l.name);
const PREVIEW: Record<string, Partial<SkyInput>> = {
  fog: { wet: 0, fog: 1, snowing: false, storm: false, snowIn: 0, frozen: [] },
  ice: { wet: 0, snowing: false, storm: false, snowIn: 0, frozen: ALL_ICE },
  snow: { wet: 0.85, snowing: true, storm: false, snowIn: 4, frozen: ALL_ICE },
  rain: { wet: 0.85, snowing: false, storm: false, snowIn: 0, frozen: [] },
  storm: { wet: 1, snowing: false, storm: true, snowIn: 0, frozen: [] },
  clear: { wet: 0, snowing: false, storm: false, snowIn: 0, frozen: [] },
};
/**
 * `?scene=market,gameday` (any of: market, gameday, arena, holiday, aurora, meteors, sunset, shelf, cold, windy, calm, full, new)
 * switches on the model's occasional details, to look at them on a day that isn't having them.
 */
const DETAILS: Record<string, (landmarks: typeof shape.landmarks) => Partial<SkyInput>> = {
  market: () => ({ market: true }),
  gameday: (l) => ({ busy: l.filter((m) => m.kind === 'stadium').map((m) => m.name) }),
  arena: (l) => ({ busy: l.filter((m) => m.kind === 'arena').map((m) => m.name) }),
  holiday: () => ({ holiday: true }),
  aurora: () => ({ aurora: true }),
  meteors: () => ({ meteors: true }),
  sunset: () => ({ sunsetGlow: 1 }),
  shelf: () => ({ shelf: true }),
  cold: () => ({ tempF: 12 }),
  windy: () => ({ windMph: 24, windFrom: 315 }),
  calm: () => ({ windMph: 1 }),
  full: () => ({ moonPhase: 0.5 }),
  new: () => ({ moonPhase: 0.02 }),
};
/**
 * `?studio=east,north,bearing,tilt,miles` (miles from the center, the way the camera faces, degrees it looks down, how
 * far off it stands): the model alone, filling the window, with a camera that goes anywhere. For working on the model;
 * scripts/studio.ts takes pictures through it. Anything left out has a default, so a bare `?studio` is the whole city from the south.
 */
const STUDIO: FreeCamera | null = (() => {
  const raw = new URLSearchParams(location.search).get('studio');
  if (raw === null) return null;
  const n = raw.split(',').map((v) => (v.trim() === '' ? NaN : Number(v)));
  const at = (i: number, other: number) => (Number.isFinite(n[i]) ? n[i]! : other);
  return { east: at(0, 0), north: at(1, 0), bearing: at(2, 0), tilt: at(3, 45), miles: at(4, 12), up: at(5, 0) };
})();
/** How far out the flyover goes for an event, in miles: past this there is little on the model but fields. */
const IN_TOWN = 7;
const PIN_COLOR: Record<string, string> = { outdoors: '#2fa58a', consume: '#e08a3c', mind: '#8a6fd0', lively: '#e0567a' };
/** The key events of the day: the ring on the map and the icon in the row share a colour. */
const LOOK_COLOR: Record<Look, string> = { fair: '#e8743b', market: '#d9483b', game: '#3f9a45', music: '#e0567a', show: '#c9a227', kids: '#3d8fe0', talk: '#8a6fd0', outdoors: '#2fa58a', other: '#e08a3c' };
const KEY_SHOWS: [KeyShow, string][] = [['ribbon', N('Show key events')], ['details', N('Show key event details')], ['off', N('Don’t show key events')]];

/** The shore under the map, in the header's 1200 × 60 box: three cubic curves, each from where the last one ended. */
const SHORE: [number, number][][] = [
  [[0, 34], [150, 6], [300, 58], [450, 32]],
  [[450, 32], [600, 6], [750, 8], [900, 34]],
  [[900, 34], [1050, 60], [1100, 54], [1200, 26]],
];
const SHORE_PATH = `M${SHORE[0]![0]!.join(' ')} ${SHORE.map((c) => `C${c.slice(1).map((p) => p.join(' ')).join(', ')}`).join(' ')}`;
/** Points along the shore, left to right, in the same box. */
const SHORE_LINE: [number, number][] = SHORE.flatMap(([a, b, c, d], k) =>
  Array.from({ length: k === SHORE.length - 1 ? 41 : 40 }, (_, i) => {
    const t = i / 40;
    const u = 1 - t;
    const at = (n: 0 | 1) => u * u * u * a![n] + 3 * u * u * t * b![n] + 3 * u * t * t * c![n] + t * t * t * d![n];
    return [at(0), at(1)] as [number, number];
  }),
);


type Stage = 'mood' | 'time' | 'thinking' | 'results';

interface View {
  req: Request;
  result: Result;
  options: Option[];
  label: string;
  /** For a typed request, the phrases the parser understood: shown under the heading, so a miss can be rephrased. */
  heard?: string[];
}

export function App() {
  const [stage, setStage] = useState<Stage>('mood');
  const [mood, setMood] = useState<string>(''); // the canned words of the chosen tile
  const [company, setCompany] = useState<string | null>(null); // label of the chosen pill
  const [text, setText] = useState('');
  const [duration, setDuration] = useState(120);
  const [startKey, setStartKey] = useState('now');
  /** A moment's time, offered as a start ("Sunday night") while its words are the ask. */
  const [momentAt, setMomentAt] = useState<string | null>(null);
  /** "Any time today" was chosen for them (asking what's on), not by them: undone if they ask for something else. */
  const autoAnytime = useRef(false);
  const [custom, setCustom] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>(loadMode);
  // Where travel is measured from: '' is the city center, 'me' is the device, anything else is a named area.
  const [startFrom, setStartFrom] = useState<string>(() => (city.starts.some((s) => s.name === loadStart()) ? loadStart() : ''));
  const [here, setHere] = useState<LatLng | null>(null);
  const [finding, setFinding] = useState(false);
  /** Why the device wouldn't give a location, and what to do about it. Stays up until they choose again. */
  const [locHelp, setLocHelp] = useState('');
  const origin: LatLng | null = startFrom === 'me' ? here : city.starts.find((s) => s.name === startFrom) ?? null;
  const [log, setLog] = useState<Entry[]>(loadLog);
  const [view, setView] = useState<View | null>(null);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [shuffles, setShuffles] = useState(0);
  const [line, setLine] = useState(0);
  const [sheet, setSheet] = useState(false);
  // The introduction plays on the first visit, and again from the "?" button.
  const [intro, setIntro] = useState(() => !STUDIO && !seenIntro() && !/^#\/[pe]\//.test(location.hash));
  const [keyShow, setKeyShow] = useState<KeyShow>(loadKeyShow);
  /**
   * A link to one thing that's on (#/e/<id>, as a widget sends): it opens as the card the map opens for it, whether
   * or not it is among the day's key events.
   */
  const [linked, setLinked] = useState<string | null>(() => linkedEvent(location.hash));
  /** The key event open under the map, by id. */
  const [onToday, setOnToday] = useState<string | null>(() => linked);
  // Gone from the opening screen, it's let go: coming back starts from the whole town again.
  useEffect(() => { if (stage !== 'mood') setOnToday(null); }, [stage]);
  // The introduction waits for the page to be shown (below). If the model never draws (no WebGL), that still happens, over the painted sky.
  const [sceneReady, setSceneReady] = useState(false);
  // The page holds back until the model has drawn and the weather is in (or a few seconds pass), then everything
  // appears at once, instead of the painted sky and half the controls flashing up first.
  const [sceneFailed, setSceneFailed] = useState(false);
  const [weatherIn, setWeatherIn] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (shown) return;
    const reveal = () => {
      setShown(true);
      const boot = document.getElementById('boot');
      if (boot) {
        boot.classList.add('gone');
        setTimeout(() => boot.remove(), 900);
      }
    };
    if ((sceneReady || sceneFailed) && weatherIn) return reveal();
    // Never hold the page for long: a slow network or a slow device gets the page anyway.
    const t = setTimeout(reveal, sceneReady || sceneFailed ? 1200 : 4000);
    return () => clearTimeout(t);
  }, [shown, sceneReady, sceneFailed, weatherIn]);
  /** The flyover: where it is up to, what it is showing, and which reel is next (a different one to start with, visit to visit). */
  const [phase, setPhase] = useState<Phase>('off');
  const [tour, setTour] = useState<{ stops: Stop[]; shots: Shot[]; live: Live[] } | null>(null);
  const [at, setAt] = useState(0);
  const [lake, setLake] = useState<{ over: string; name: string } | null>(null);
  const leg = useRef(Math.floor(Math.random() * 2));
  const skyHeight = useRef(0);
  const endIntro = () => { setIntro(false); markIntroSeen(); };
  const [vibe, setVibe] = useState('');
  const [moodLabel, setMoodLabel] = useState<string | null>(null);
  // The "right now" banner: folded until tapped. Once it has been opened it stops calling for attention.
  const [nowOpen, setNowOpen] = useState(false);
  const [aheadOpen, setAheadOpen] = useState<MomentKind | null>(null);
  const [nowSeen, setNowSeen] = useState(false);
  const [vibeOpen, setVibeOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [active, setActive] = useState<number | null>(null); // the card the model is looking at
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [, setWeatherTick] = useState(0);
  const [shared, setShared] = useState<string | null>(() => /^#\/p\/(.+)$/.exec(location.hash)?.[1] ?? null);
  /** A browser set to Spanish, on the English page, is offered the Spanish one once, until they choose. */
  const [offerEs, setOfferEs] = useState(() => getLang() === 'en' && !loadLangChoice() && /^es\b/i.test(navigator.language));

  const weather = useRef<Weather | null>(null);
  const liveNow = useRef<LiveNow | null>(null);
  const events = useRef<Option[]>([]);
  /** Whether the events file has been asked for and answered (or failed): until then, a linked event may yet arrive. */
  const eventsIn = useRef(false);
  const nearby = useRef<Option[]>([]);
  /** Which lakes the climatology office last called frozen (src/core/lakes.ts); null until it's read, or if it can't be. */
  const lakesCalled = useRef<LakesFile | null>(null);
  const loaded = useRef<Promise<unknown>>(Promise.resolve());
  const logRef = useRef(log);
  const said = useRef('');
  const deck = useRef<HTMLOListElement>(null);
  /** `?tour` starts the flyover after three seconds instead of thirty, to look at it. */
  const tourSoon = useMemo(() => new URLSearchParams(location.search).has('tour'), []);
  const debug = useMemo(() => new URLSearchParams(location.search).has('debug'), []);
  const preview = useMemo(() => new URLSearchParams(location.search).get('weather'), []);
  const atShift = useMemo(() => {
    const at = /^(\d{1,2})(?::(\d{2}))?$/.exec(new URLSearchParams(location.search).get('at') ?? '');
    if (!at) return 0;
    const then = new Date();
    then.setHours(Number(at[1]), Number(at[2] ?? 0), 0, 0);
    return then.getTime() - Date.now();
  }, []);
  const snowPreview = useMemo(() => {
    const raw = new URLSearchParams(location.search).get('snow');
    const inches = raw === null || raw === '' ? NaN : Number(raw);
    return Number.isFinite(inches) ? Math.max(0, Math.min(40, inches)) : null;
  }, []);
  const details = useMemo(() => (new URLSearchParams(location.search).get('scene') ?? '').split(',').filter((d) => d in DETAILS), []);

  const record = (id: string, verb: Verb) => {
    const next = append(logRef.current, id, verb, Date.now());
    logRef.current = next;
    saveLog(next);
    setLog(next);
  };

  // One timer for whatever toast is up: a second message gets its own full time, not the rest of the first one's.
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = (message: string) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 4500);
  };

  // Look outside and at the calendar while the person is choosing.
  useEffect(() => {
    // A forecast from the last few minutes is still the forecast; one from the last few hours beats none at all.
    const kept = loadForecast();
    const age = kept ? Date.now() - kept.fetchedAt : Infinity;
    const got = (x: Weather | null) => { weather.current = x; setWeatherTick((n) => n + 1); setWeatherIn(true); };
    const ask = async () => {
      const first = await fetchWeather(city.center, Date.now());
      if (first) return first;
      await new Promise((r) => setTimeout(r, 1200));
      return fetchWeather(city.center, Date.now());
    };
    const w = age < 15 * MIN
      ? Promise.resolve(got(kept))
      : ask().then((x) => { if (x) saveForecast(x); got(x ?? (age < 6 * HOUR ? kept : null)); });
    // Alerts, air and the like arrive when they arrive. Nothing waits for them.
    fetchLive(city.center).then((x) => { liveNow.current = x; setWeatherTick((n) => n + 1); });
    const e = fetchJson(`${root()}events.json`, (json) => loadEvents(json, Date.now())).then((x) => { events.current = x ?? []; eventsIn.current = true; setWeatherTick((n) => n + 1); });
    const n = fetchJson(`${root()}nearby.json`, loadNearby).then((x) => void (nearby.current = x ?? []));
    // Nothing waits for the lakes: until the call is read, they're as they usually are on the date.
    fetchJson(`${root()}lakes.json`, loadLakes).then((x) => { lakesCalled.current = x; setWeatherTick((k) => k + 1); });
    loaded.current = Promise.all([w, e, n]);
  }, []);

  const world = (options: Option[], now: number) => ({ city, options, weather: weather.current, live: liveNow.current, memory: summarize(logRef.current, options, now), fallback: nearby.current });

  /** Ask the matcher. Everything the person chose is passed in, so nothing here reads stale state. */
  const ask = (q: { mood: string; text: string; duration: number; shuffles: number; dealt?: string[]; exclude?: string[] }) => {
    const now = Date.now();
    const along = COMPANY.find((c) => c[0] === company);
    // What they want and who's coming are read separately: the company can shade the picks, but
    // only the ask decides what qualifies. (Typed words are one sentence and read as one.)
    const intent = parseIntent(q.text || q.mood);
    if (!q.text && along?.[1]) {
      const who = parseIntent(along[1]);
      intent.withKids ||= who.withKids;
      if (q.mood) intent.company = who.moods;
      else Object.assign(intent.moods, who.moods); // "Surprise me" with a date: the company is all we have to go on
    }
    if (vibe) intent.vibe = vibe;
    const picked = startKey === 'pick' ? custom : null;
    // A moment's time stands only while it's the one selected: picking "now" instead means now.
    if (!q.text && momentAt && startKey !== 'moment') delete intent.start;
    // Words win over the controls: "tomorrow morning" typed beats "now" selected.
    const start = Math.max(now, picked ?? resolveStart(intent.start ?? parseIntent(startKey).start, now, tz, (t) => sunFor(t, city.center.lat, city.center.lng, tz)));
    // "Any time today": whenever things are on that day, not only from now. Asking what's on, without a time, means that.
    const anytime = !picked && (intent.anytime || (startKey === 'anytime' && !intent.start) || (startKey === 'now' && wantsDay(q.text)));
    const latest = anytime ? endOfDay(start, tz) : undefined;
    const options = [...places, ...events.current.filter((e) => e.when!.end > now)];
    const durationMin = intent.durationMin ?? q.duration;
    // The same question gets the same answer all day, except a surprise, which is drawn afresh each time.
    const seed = intent.surprise ? Math.floor(Math.random() * 2 ** 31) : Math.floor(now / DAY) * 31 + q.shuffles;
    const req: Request = { now, start, durationMin, ...(latest && latest > start ? { latest } : {}), origin: origin ?? city.center, mode, intent, seed, ...(q.dealt ? { dealt: q.dealt } : {}), ...(q.exclude ? { exclude: q.exclude } : {}) };
    const w = world(options, now);
    const result = match(req, w);
    // "Local today" asked about tomorrow is still what's on, just not today.
    const tileWords = MOODS.find((m) => m[2] === q.mood)?.[0];
    const tile = intent.today && q.mood && daysFrom(start, now, tz) !== 0 ? tr("What's on") : (tileWords ? tr(tileWords) : null) ?? (q.mood ? moodLabel : null) ?? undefined;
    const hours = durationMin % 60 !== 0 ? tr('{n} minutes', { n: durationMin }) : durationMin === 60 ? tr('1 hour') : tr('{n} hours', { n: durationMin / 60 });
    setActive(null);
    setView({ req, result, options, label: [q.text ? `“${q.text}”` : [tile ?? tr('Anything'), along && along[1] ? tr(along[0]).toLowerCase() : null, vibe ? vibeLabel(vibe) : null].filter(Boolean).join(', '), req.latest && !q.text ? tr('any time') : null, hours].filter(Boolean).join(' · '), heard: q.text ? intent.heard : undefined });
    setExcluded(q.exclude ?? []);
    // What was typed, once per phrase (not again on "deal three more"): the words and what came of them, nothing else.
    if (q.text && said.current !== q.text) {
      said.current = q.text;
      logSay({ text: q.text, heard: intent.heard, lost: intent.lost, picks: result.picks.length, minutes: durationMin });
    }
    for (const p of result.picks) {
      const last = w.memory.lastShown.get(p.option.id);
      if (!last || now - last > 10 * MIN) record(p.option.id, 'shown');
    }
  };

  // Each step is an entry in the browser's history, so the phone's back gesture steps back through them instead of
  // leaving the app. The address doesn't change: a step is only worth coming back to during this visit.
  const viewRef = useRef(view);
  viewRef.current = view;
  const dealing = useRef(0); // which deal is in progress; going back abandons it
  const go = (next: Stage) => {
    setStage(next);
    if (history.state?.gds !== next) history.pushState({ gds: next }, '');
  };
  useEffect(() => {
    history.replaceState({ gds: 'mood' }, '');
    const onPop = (e: PopStateEvent) => {
      dealing.current++;
      setSheet(false);
      setVibeOpen(false);
      const want = (e.state as { gds?: Stage } | null)?.gds ?? 'mood';
      setStage(want === 'results' && !viewRef.current ? 'mood' : want === 'thinking' ? 'mood' : want);
    };
    // A shared link opened in a tab where the app is already running.
    const onHash = () => {
      const event = linkedEvent(location.hash);
      if (event) {
        history.replaceState({ gds: 'mood' }, '');
        setLinked(event);
        setOnToday(event);
        setStage('mood');
        return;
      }
      const id = /^#\/p\/(.+)$/.exec(location.hash)?.[1];
      if (!id) return;
      history.replaceState({ gds: 'mood' }, '');
      setShared(id);
      setStage('mood');
      window.scrollTo(0, 0);
    };
    addEventListener('popstate', onPop);
    addEventListener('hashchange', onHash);
    return () => {
      removeEventListener('popstate', onPop);
      removeEventListener('hashchange', onHash);
    };
  }, []);

  // When the step changes, the button that was pressed is gone. Put focus on the new step's heading, so a keyboard
  // or screen reader carries on from there instead of from the top of the page.
  const firstStage = useRef(true);
  useEffect(() => {
    if (firstStage.current) return void (firstStage.current = false);
    document.querySelector<HTMLElement>('.sky-inner h1')?.focus({ preventScroll: true });
  }, [stage]);

  /** The beat between asking and the reveal: real work, kept short. */
  const reveal = async (q: { mood: string; text: string; duration: number; shuffles: number; dealt?: string[]; exclude?: string[] }) => {
    const deal = ++dealing.current;
    setStage('thinking');
    setLine(0);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ticker = setInterval(() => setLine((n) => (n + 1) % THINKING.length), 600);
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([pause(calm ? 200 : 1700), Promise.race([loaded.current, pause(2500)])]);
    clearInterval(ticker);
    if (deal !== dealing.current) return; // they went back while it was dealing
    ask(q);
    go('results');
    window.scrollTo(0, 0);
  };

  /** Asking what's on, with no time named, means the whole day: the start choice moves to "any time today" to say so. */
  const startFor = (words: string) => {
    if (wantsDay(words) && startKey === 'now') {
      setStartKey('anytime');
      autoAnytime.current = true;
    } else if (!wantsDay(words) && startKey === 'anytime' && autoAnytime.current) {
      setStartKey('now');
      autoAnytime.current = false;
    }
  };

  const forgetMoment = () => {
    if (!momentAt) return;
    setMomentAt(null);
    if (startKey === 'moment') setStartKey('now');
  };

  /** `label` names a choice that isn't a tile (the "right now" banner), for the heading over the picks. */
  const chooseMood = (words: string, label: string | null = null, when: string | null = null) => {
    if (when) {
      setMomentAt(when);
      setStartKey('moment');
      autoAnytime.current = false;
    } else forgetMoment();
    startFor(words);
    setMood(words);
    setMoodLabel(label);
    setNowOpen(false);
    setText('');
    go('time');
  };

  const submitText = (e: Event) => {
    e.preventDefault();
    const typed = String(new FormData(e.currentTarget as HTMLFormElement).get('say') ?? '').trim();
    if (!typed) return;
    forgetMoment();
    setMood('');
    setText(typed);
    startFor(typed);
    // If they already said how long, don't ask again.
    if (parseIntent(typed).durationMin) reveal({ mood: '', text: typed, duration, shuffles });
    else go('time');
  };

  const chooseDuration = (minutes: number) => {
    setDuration(minutes);
    reveal({ mood, text, duration: minutes, shuffles });
  };

  const again = () => {
    setShuffles(shuffles + 1);
    // Three others: not these, not the ones dealt before them, and nothing that was turned down. Once it has all
    // come round, the count starts again from what's on the table.
    const here = view?.result.picks.map((p) => p.option.id) ?? [];
    const dealt = view?.result.wentRound ? here : [...(view?.req.dealt ?? []), ...here];
    reveal({ mood, text, duration, shuffles: shuffles + 1, dealt, exclude: excluded });
  };

  const swap = (id: string) => {
    if (!view) return;
    const exclude = [...excluded, id];
    const keep = view.result.picks.map((p) => p.option.id).filter((x) => x !== id);
    const req = { ...view.req, keep, exclude };
    const next = match(req, world(view.options, view.req.now));
    const replacement = next.picks.find((p) => !keep.includes(p.option.id));
    // The newcomer takes the seat of the one that left; the others don't move.
    const picks = view.result.picks
      .map((p) => (p.option.id === id ? replacement : next.picks.find((n) => n.option.id === p.option.id)))
      .filter((p): p is Pick => Boolean(p));
    setExcluded(exclude);
    setView({ ...view, req, result: { ...next, picks } });
    record(id, 'skip');
    if (replacement) record(replacement.option.id, 'shown');
    else say(tr("That was the last good one. I won't pad the list."));
  };

  const onBalloon = () => {
    if (stage !== 'mood' && stage !== 'time') return;
    say(tr('Up we go. A surprise it is.'));
    chooseMood('surprise me');
  };

  /** A beacon was tapped: bring its card forward. */
  const onPin = (i: number) => {
    setActive(i);
    const li = deck.current?.children[i] as HTMLElement | undefined;
    li?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  /** The deck was swiped: point the model at the card now in front. */
  const onDeckScroll = () => {
    const el = deck.current;
    if (!el || el.scrollWidth <= el.clientWidth + 4) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    [...el.children].forEach((c, i) => {
      const li = c as HTMLElement;
      if (Math.abs(li.offsetLeft + li.offsetWidth / 2 - mid) < Math.abs((el.children[best] as HTMLElement).offsetLeft + (el.children[best] as HTMLElement).offsetWidth / 2 - mid)) best = i;
    });
    if (el.scrollLeft > 8 || active !== null) setActive(best);
  };

  const memory = useMemo(() => summarize(log, view?.options ?? places, Date.now()), [log, view]);
  const byId = (id: string) => (view?.options ?? places).find((o) => o.id === id) ?? events.current.find((o) => o.id === id) ?? nearby.current.find((o) => o.id === id);

  const toggleSave = (id: string) => {
    if (memory.saved.includes(id)) return record(id, 'unsave');
    if (memory.saved.length >= MAX_SAVED) return say(tr("Your list holds {max}. That's on purpose. Let one go first.", { max: MAX_SAVED }));
    record(id, 'save');
  };

  const share = async (o: Option) => {
    const url = `${location.origin}${location.pathname}#/p/${encodeURIComponent(o.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: o.name, text: `${o.name}: ${o.what}.`, url });
      else {
        await navigator.clipboard.writeText(url);
        say(tr('Link copied. Send it to someone.'));
      }
    } catch {
      /* they changed their mind */
    }
  };

  /** Pick where travel is measured from. Only "where I am" needs the device; if that fails, say exactly why. */
  const chooseStart = (name: string) => {
    setLocHelp('');
    if (name !== 'me') {
      setStartFrom(name);
      saveStart(name);
      return;
    }
    const fallBack = (why: string) => {
      setFinding(false);
      setLocHelp(why);
    };
    if (!navigator.geolocation) return fallBack(tr("This browser can't share a location."));
    setFinding(true);
    const found = (pos: GeolocationPosition) => {
      setFinding(false);
      const at = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const away = miles(at, city.center);
      if (away > 30) return say(tr("You're about {miles} miles from {city}, so I'll keep measuring from {from}.", { miles: Math.round(away), city: city.name, from: tr(startFrom || city.centerName) }));
      setHere(at);
      setStartFrom('me');
      say(tr('Got it. Measuring from where you are.'));
    };
    const failed = (err: GeolocationPositionError) => {
      // A precise fix can time out indoors; a rough one is plenty for travel estimates.
      if (err.code !== err.PERMISSION_DENIED && !retried) {
        retried = true;
        return navigator.geolocation.getCurrentPosition(found, failed, { enableHighAccuracy: false, maximumAge: 30 * 60_000, timeout: 20_000 });
      }
      fallBack(err.code === err.PERMISSION_DENIED ? tr(BLOCKED) : tr("Your device couldn't work out where it is just now."));
    };
    let retried = false;
    navigator.geolocation.getCurrentPosition(found, failed, { enableHighAccuracy: false, maximumAge: 5 * 60_000, timeout: 10_000 });
  };

  // The backdrop is the sky over the city at the moment in question.
  const results = stage === 'results' && view;
  // `?at=17:40` moves the sky (and the header's read of it) to that time today, to look at the model at an hour
  // that isn't now. The picks are still dealt for the real time.
  const skyTime = (results ? view.req.start : Date.now()) + atShift;
  const sun = sunFor(skyTime, city.center.lat, city.center.lng, tz);
  const sky = skyAt(skyTime, sun);
  // The header describes the sky at that moment, not the worst of the whole window.
  const conditions = conditionsFor(weather.current, skyTime, skyTime + HOUR);
  const part = partOfDay(toLocal(skyTime, tz).h);
  const local = toLocal(skyTime, tz);
  const skyInput: SkyInput = {
    time: skyTime, sunrise: sun.sunrise, sunset: sun.sunset,
    wet: !conditions.known ? 0 : { dry: 0, damp: 0.45, wet: 0.85, storm: 1 }[conditions.sky],
    fog: conditions.known && conditions.foggy ? 1 : 0,
    snowing: /snow|flurr/.test(conditions.summary), storm: conditions.known && conditions.sky === 'storm', snowIn: conditions.known ? conditions.snowIn : 0,
    // The lakes as the people who watch them call them, not the thermometer: a cold night doesn't close a lake,
    // and a warm afternoon doesn't open one.
    frozen: lakesUnderIce(lakesCalled.current, ice.lakes, skyTime, tz), month: local.mo,
    ...PREVIEW[preview ?? ''],
    // `?snow=6` lays that many inches on the ground, to look at any depth of it.
    ...(snowPreview === null ? {} : { snowIn: snowPreview }),
  };
  // The small things on the model that follow the real day.
  {
    const hour = hourAt(weather.current, skyTime);
    const look = skyLook(weather.current, sun.sunset);
    const kp = kpFor(liveNow.current, skyTime, skyTime + 3 * HOUR);
    const warned = warningFor(liveNow.current, skyTime, skyTime + HOUR);
    const stall = shape.marketPlace ? places.find((p) => p.id === shape.marketPlace) : undefined;
    // A stadium or an arena is busy from two hours before something starts there until it ends.
    const busy = shape.landmarks
      .filter((m) => m.kind === 'stadium' || m.kind === 'arena')
      .filter((m) => events.current.some((e) => e.when!.start - 2 * HOUR < skyTime && e.when!.end > skyTime && Math.hypot(offsetMiles(city.center, e).east - m.east, offsetMiles(city.center, e).north - m.north) < 0.15))
      .map((m) => m.name);
    Object.assign(skyInput, {
      windMph: hour?.windMph, windFrom: hour?.windFrom, tempF: conditions.known ? conditions.tempF : undefined,
      sunsetGlow: look === 'colour' ? 1 : look === 'clear' ? 0.4 : look === 'plain' ? 0.15 : 0,
      moonPhase: moonPhase(skyTime),
      aurora: kp !== null && kp >= AURORA_KP && look !== 'hidden',
      meteors: moments(skyTime, weather.current, null, city.center, tz).some((m) => m.kind === 'meteors' && m.start <= skyTime && m.end > skyTime),
      shelf: Boolean(warned && /thunderstorm|tornado/i.test(warned.alert.event)),
      market: Boolean(stall && inSeasonAt(stall, skyTime, tz) && openIntervals(stall, skyTime, skyTime + 1, tz).some(([from, to]) => from <= skyTime && to > skyTime)),
      busy,
      holiday: (local.mo === 11 && local.d >= 20) || local.mo === 12 || (local.mo === 1 && local.d === 1),
    } satisfies Partial<SkyInput>);
    for (const d of details) {
      const extra = DETAILS[d]!(shape.landmarks);
      Object.assign(skyInput, extra, extra.busy ? { busy: [...(skyInput.busy ?? []), ...extra.busy] } : {});
    }
  }
  const pins: Pin[] = results
    ? view.result.picks.map((p) => ({
        ...offsetMiles(city.center, p.option),
        color: PIN_COLOR[GROUP[p.option.category]]!,
        minutes: p.travelMin,
      }))
    : [];
  const home = results ? offsetMiles(city.center, view.req.origin) : null;
  // The key events of the day. As a ribbon along the shore, only the one chosen stands on the map; with the
  // details, every one does, and a row of them sits under it.
  const key: KeyEvent[] = !results && keyShow !== 'off' && !intro && !STUDIO ? keyEvents([...places, ...events.current], skyTime, tz) : [];
  // A linked event is shown as the map shows it, from whatever is on today, key event or not.
  const linkedOption = linked ? [...places, ...events.current].find((o) => o.id === linked) : undefined;
  const linkedKey = linkedOption ? keyEventFor(linkedOption, Date.now(), tz) : null;
  const chosenKey = stage === 'mood' ? key.find((k) => k.option.id === onToday) ?? (onToday && onToday === linked ? linkedKey : null) : null;
  // Over, or not something on today: say so as a shared link does (its card, or that it's gone), once the events are in.
  const sharedId = shared ?? (linked && eventsIn.current && !linkedKey ? encodeURIComponent(linked) : null);
  const forgetLink = () => {
    if (/^#\/[pe]\//.test(location.hash)) history.replaceState({ gds: 'mood' }, '', location.pathname + location.search);
    setLinked(null);
  };
  const onMap = keyShow === 'details' ? key : chosenKey ? [chosenKey] : [];
  const chosenAt = chosenKey ? onMap.indexOf(chosenKey) : -1;
  const choose = (id: string) => setOnToday(id === onToday ? null : id);
  const asLive = (k: KeyEvent): Live => {
    const label = `${whenShort(k, skyTime, tz)} · ${k.option.name}`;
    return { ...offsetMiles(city.center, k.option), color: LOOK_COLOR[k.look], look: k.look, sport: k.sport, label: label.length > 34 ? `${label.slice(0, 33)}…` : label };
  };
  const live = onMap.map(asLive);
  // The flyover (tour.tsx): the opening screen, left alone with nothing on it open, and motion welcome.
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const alone = stage === 'mood' && shown && sceneReady && !calm && !intro && !STUDIO && !sheet && !settingsOpen && !vibeOpen && !nowOpen && !aheadOpen && !onToday && !sharedId;
  useIdle(alone && phase === 'off', tourSoon ? 3 : IDLE, () => {
    // The two that matter most of what's on in town today, each with its own mark and label.
    const near = [...places, ...events.current].filter((o) => miles(city.center, o) < IN_TOWN);
    const on = keyShow === 'off' ? [] : keyEvents(near, skyTime, tz, 2);
    const stops = plan(shape.flyover ?? [], leg.current++, on.map((k) => ({ over: tr('On today'), name: k.option.venue ?? tr(k.option.hood) })));
    if (!stops.length) return;
    skyHeight.current = document.querySelector<HTMLElement>('.sky')?.offsetHeight ?? 0;
    setTour({ stops, shots: stops.map((s) => s.shot), live: on.map(asLive) });
    setAt(0);
    setPhase('dim');
  });
  useEffect(() => {
    if (phase === 'dim') {
      const t = setTimeout(() => setPhase('on'), DIM);
      return () => clearTimeout(t);
    }
    if (phase === 'leaving') {
      // The model says when it is back, a frame from now. If it isn't drawing, don't wait for it.
      const t = setTimeout(() => setPhase('off'), 600);
      return () => clearTimeout(t);
    }
  }, [phase]);
  const endTour = () => setPhase((p) => (p === 'on' ? 'leaving' : p === 'dim' ? 'off' : p));
  useEffect(() => { if (!alone) endTour(); }, [alone]);
  const away = phase === 'on' || phase === 'leaving';
  const now = Date.now();
  const checkIn = pendingCheckIn(log, now);
  const checkInPlace = checkIn ? byId(checkIn) ?? places.find((p) => p.id === checkIn) : undefined;
  const r = view?.result;
  // The one thing worth knowing about right now, if there is one. Tapping it asks for exactly that.
  const head = stage === 'mood' && !intro ? headline(now, weather.current, liveNow.current, sun, tz) : null;
  // The week's rare windows, less whatever the banner is already saying about right now.
  const ahead = stage === 'mood' && !intro
    ? moments(now, weather.current, liveNow.current, city.center, tz).filter((m) => !(head?.kind === m.kind && m.day === 0)).slice(0, 3)
    : [];
  const momentParts = [
    results && view.req.start - view.req.now > 5 * MIN ? `${cap(fmtDay(view.req.start, view.req.now, tz))}, ${fmtTime(view.req.start, tz)}` : fmtTime(now, tz),
    conditions.known ? conditions.summary : null,
  ].filter((x): x is string => Boolean(x));
  const sunsetAt = skyTime < sun.sunset && skyTime > sun.sunrise ? tr('sunset {time}', { time: fmtTime(sun.sunset, tz) }) : null;
  const moment = [...momentParts, sunsetAt].filter(Boolean).join(' · ');
  // On the banner the tag takes the sunset's place; the time and the weather stay.
  const momentShort = momentParts.join(' · ');

  return (
    <div class={`page stage-${stage}${intro ? ' intro-on' : ''}${away ? ' tour-on' : ''}${shown ? ' shown' : ''}${STUDIO ? ' studio' : ''}`} style={away ? { paddingTop: `${skyHeight.current}px` } : undefined}>
      <header class={`sky ${sky.phase}${conditions.known && conditions.sky !== 'dry' ? ' grey' : ''}${results ? ' small' : ''}`}>
        <Scene onReady={() => setSceneReady(true)} onFail={() => setSceneFailed(true)} pose={intro ? (shown && sceneReady ? 'intro' : 'mood') : stage} sky={skyInput} pins={pins} home={home} live={away && tour ? tour.live : live} tour={phase === 'on' && tour ? tour.shots : null} onShot={(i, on) => { if (i === null) return setPhase('off'); setAt(i); setLake(on ? onLake(on) : null); }} chosen={chosenAt >= 0 ? chosenAt : null} active={active} onPin={onPin} onBalloon={onBalloon}
          liveHint={keyShow === 'ribbon' && key.length > 0 ? tr('Tap a colour along the shore to see what’s on today.') : null}
          onLive={(i) => onMap[i] && choose(onMap[i]!.option.id)} />
        <div class="orb" aria-hidden="true" style={{ left: `${10 + 80 * sky.progress}%`, top: `${62 - Math.sin(Math.PI * sky.progress) * 44}%` }} />
        <div class="sky-inner">
          <p class="brand">
            <button class="plain" onClick={() => go('mood')} aria-label={tr('Do Something, {city}: start over', { city: city.name })}>Do Something · {city.name}</button>
            {head ? (
              <button type="button" class={`moment ${head.tone}${nowSeen ? ' seen' : ''}`} aria-expanded={nowOpen} aria-controls="now-panel"
                onClick={() => { setNowOpen(!nowOpen); setNowSeen(true); }}>
                <span class="dot" aria-hidden="true" />
                <span class="tag">{head.tag}</span>
                <span class="rest">{momentShort}</span>
                <svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
              </button>
            ) : <span>{moment}</span>}
          </p>
          {head && (
            <div id="now-panel" class={`now-panel ${head.tone}${nowOpen ? ' open' : ''}`} role="region" aria-label={tr('Right now')} {...(nowOpen ? {} : { inert: true, 'aria-hidden': true })}>
              <div>
                <div class="now-card">
                  <p>{head.line}</p>
                  {head.say && <button type="button" onClick={() => chooseMood(head.say!, head.tag)}>{head.act}<span aria-hidden="true">→</span></button>}
                </div>
              </div>
            </div>
          )}
          {stage === 'mood' && !intro && <button type="button" class="help" onClick={() => setIntro(true)} aria-label={tr('How this works')}>?</button>}
          {stage === 'mood' && <h1 tabIndex={-1}>{tr('You have a free {part}.', { part: tr(PART_SAID[part]) })}<em>{tr('Make the most of it.')}</em></h1>}
          {stage === 'time' && <h1 tabIndex={-1}>{tr('How long have you got?')}</h1>}
          {stage === 'thinking' && <h1 tabIndex={-1} class="pulse" aria-live="polite">{tr(THINKING[line]!)}</h1>}
          {results && r && (
            <h1 tabIndex={-1}>
              {r.picks.length === 0
                ? r.empty === 'shelter' ? tr('Not just now.') : r.empty === 'far' ? tr('Nothing close enough.') : r.empty === 'day' ? (view.req.latest ? tr('Nothing on {day}.', { day: daySaid(view.req.start, view.req.now, tz) }) : tr('Nothing on just then.')) : tr('Nothing honest to offer.')
                : view.req.latest
                  ? tr('{count} for {day}.', { count: tr(COUNT[r.picks.length]!), day: daySaid(view.req.start, view.req.now, tz) })
                  : tr('{count} for your {part}.', { count: tr(COUNT[r.picks.length]!), part: tr(PART_SAID[partOfDay(toLocal(view.req.start, tz).h)]) })}
              <em>{view.label}</em>
            </h1>
          )}
          {results && view.heard && view.heard.length > 0 && <p class="heard">{tr('Heard:')} {view.heard.join(' · ')}</p>}
        </div>
        <svg class="shore" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">
          <path d={`${SHORE_PATH} V60 H0 Z`} />
        </svg>
        {stage === 'mood' && keyShow === 'ribbon' && key.length > 0 && <Ribbon events={key} chosen={onToday} now={Date.now()} onChoose={choose} />}
        {intro && <Intro ready={shown} onDone={endIntro} />}
        {intro && offerEs && (
          <a class="intro-lang" lang="es" href={`${root()}es/`} hreflang="es" onClick={() => saveLangChoice('es')}>Ver en español</a>
        )}
      </header>

      {stage === 'mood' && (
        <main class="step" key="mood">
          {offerEs && (
            <p class="lang-offer" lang="es">
              ¿Prefieres español? <a href={`${root()}es/`} hreflang="es" onClick={() => saveLangChoice('es')}>Ver en español</a>
              <button type="button" class="link" onClick={() => { saveLangChoice('en'); setOfferEs(false); }}>No, gracias</button>
            </p>
          )}
          {checkInPlace && (
            <section class="checkin" aria-label={tr('Check-in')}>
              <p>{tr('Before anything else: did you make it to')} <strong>{checkInPlace.name}</strong>?</p>
              <div class="row">
                <button onClick={() => record(checkInPlace.id, 'liked')}>{tr('Went. Glad I did')}</button>
                <button onClick={() => record(checkInPlace.id, 'meh')}>{tr('Went. Not for me')}</button>
                <button onClick={() => record(checkInPlace.id, 'nope')}>{tr("Didn't go")}</button>
              </div>
            </section>
          )}
          {sharedId && <Shared id={sharedId} options={[...places, ...events.current, ...nearby.current]} weather={weather.current} mode={mode} saved={memory.saved.includes(decodeURIComponent(sharedId))} onSave={() => toggleSave(decodeURIComponent(sharedId))}
            onClose={() => { history.replaceState({ gds: 'mood' }, '', location.pathname + location.search); setShared(null); setLinked(null); }} />}
          {ahead.length > 0 && (
            <section class="ahead" aria-labelledby="ahead-h">
              <h2 class="q" id="ahead-h">{tr('Coming up')} <span>{tr('in the sky and the weather')}</span></h2>
              <ul>
                {ahead.map((m) => (
                  <li key={m.kind}>
                    <button type="button" class="mo" aria-expanded={aheadOpen === m.kind} aria-controls={`mo-${m.kind}`} onClick={() => setAheadOpen(aheadOpen === m.kind ? null : m.kind)}>
                      <MomentIcon kind={m.kind} />
                      <span class="t">{momentWhen(m, now, tz)}</span>
                      <span class="n">{m.tag}</span>
                      <svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
                    </button>
                    {aheadOpen === m.kind && (
                      <div class="mo-card" id={`mo-${m.kind}`}>
                        <p>{m.line}</p>
                        <button type="button" onClick={() => chooseMood(m.say, m.tag, momentStart(m, now, tz))}>{m.act}<span aria-hidden="true">→</span></button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {((key.length > 0 && keyShow === 'details') || chosenKey) && (
            <section class="ontoday" aria-label={tr('On today')}>
              {keyShow === 'details' && <h2 class="q">{tr('On today')} <span>{tr('tap one to see it on the map')}</span></h2>}
              {keyShow === 'details' && <div class="pills evs">
                {key.map((k) => (
                  <button class="ev" style={{ '--c': LOOK_COLOR[k.look] }} aria-pressed={onToday === k.option.id} onClick={() => choose(k.option.id)}>
                    <LookIcon look={k.look} sport={k.sport} />
                    <span class="t">{whenShort(k, now, tz)}</span>
                    <span class="n">{k.option.name}</span>
                    <span class="v">{k.option.venue ?? tr(k.option.hood)}</span>
                  </button>
                ))}
              </div>}
              {chosenKey && (
                <OnToday k={chosenKey} now={now} mode={mode} origin={origin} saved={memory.saved.includes(chosenKey.option.id)}
                  onSave={() => toggleSave(chosenKey.option.id)} onGo={() => record(chosenKey.option.id, 'go')} onClose={() => { setOnToday(null); if (chosenKey.option.id === linked) forgetLink(); }} />
              )}
            </section>
          )}
          <h2 class="q">{tr("Who's coming?")} <span>{tr('optional')}</span></h2>
          <div class="pills" role="group" aria-label={tr("Who's coming")}>
            {COMPANY.map(([label]) => (
              <button class="pill" aria-pressed={company === label} onClick={() => setCompany(company === label ? null : label)}>{tr(label)}</button>
            ))}
          </div>
          <h2 class="q">{tr('What sounds good?')}</h2>
          <div class="tiles">
            {MOODS.map(([label, sub, words], i) => (
              <button class="tile" style={{ '--i': i }} onClick={() => chooseMood(words)}>
                <strong>{tr(label)}</strong>
                <span>{tr(sub)}</span>
              </button>
            ))}
            <button class="tile accent" style={{ '--i': MOODS.length }} onClick={() => chooseMood('surprise me')}>
              <strong>{tr('Surprise me')}</strong>
              <span>{tr("whatever's best right now")}</span>
            </button>
          </div>
          <form class="say" onSubmit={submitText}>
            <label class="sr" for="say">{tr('Or say it your own way')}</label>
            <input id="say" name="say" type="text" placeholder={tr('or say it: “rainy afternoon, two hours, cheap”')} autocomplete="off" enterkeyhint="go" />
            <button type="submit" class="go" aria-label={tr('Go')}>→</button>
          </form>
        </main>
      )}

      {stage === 'time' && (
        <main class="step" key="time">
          <h2 class="q">{tr('The details')} <span>{tr('change any of them')}</span></h2>
          <p class="sentence">
            {tr('Starting')}{' '}
            <select aria-label={tr('Starting when')} value={startKey} onChange={(e) => { setStartKey(e.currentTarget.value); autoAnytime.current = false; if (e.currentTarget.value === 'pick' && !custom) setCustom(Date.now() + 2 * HOUR); }}>
              {momentAt && <option value="moment">{momentAt}</option>}
              {STARTS.map(([v, l]) => <option value={v}>{tr(l)}</option>)}
            </select>
            {tr(', getting there')}{' '}
            <select aria-label={tr("How you're getting around")} value={mode} onChange={(e) => { const m = e.currentTarget.value as Mode; setMode(m); saveMode(m); }}>
              {MODES.map(([v, l]) => <option value={v}>{tr(l)}</option>)}
            </select>
            {tr(', from')}{' '}
            <select aria-label={tr("Where you're starting from")} value={finding ? 'finding' : startFrom} disabled={finding} onChange={(e) => { const v = e.currentTarget.value; if (v === 'me') e.currentTarget.value = startFrom; chooseStart(v); }}>
              {finding && <option value="finding">{tr('finding you…')}</option>}
              <option value="">{tr(city.centerName)}</option>
              <option value="me">{tr('where I am now')}</option>
              {city.starts.map((s) => <option value={s.name}>{tr(s.name)}</option>)}
            </select>.<br />{tr('And the vibe is')}{' '}
            <button type="button" class="link vibe-link" aria-haspopup="dialog" onClick={() => setVibeOpen(true)}><VibeIcon id={vibe} />{vibeLabel(vibe)}</button>.
          </p>
          {locHelp && (
            <p class="note" role="status" style={{ margin: "0 0 1.1rem", fontSize: "0.95rem" }}>
              {locHelp} {tr('Or skip it: pick the nearest area from the “from” list above. It only changes the travel times.')}
            </p>
          )}
          {startKey === 'pick' && (
            <label class="pick">
              <span>{tr('When ({city} time)', { city: city.name })}</span>
              <input type="datetime-local" value={toLocalInput(custom ?? Date.now(), tz)} min={toLocalInput(Date.now(), tz)}
                onChange={(e) => { const t = parseLocalInput(e.currentTarget.value, tz); if (t) setCustom(t); }} />
            </label>
          )}
          {/* Last on purpose: tapping a time is the "go", so everything adjustable sits above it. */}
          <h2 class="q">{tr('How long?')} <span>{tr('tap one to go')}</span></h2>
          <div class="tiles">
            {DURATIONS.map(([minutes, label, sub], i) => (
              <button class="tile" style={{ '--i': i + 3 }} onClick={() => chooseDuration(minutes)}>
                <strong>{tr(label)}</strong>
                <span>{tr(sub)}</span>
              </button>
            ))}
          </div>
          <p class="back"><button class="link" onClick={() => (history.state?.gds === 'time' ? history.back() : go('mood'))}>← {tr('Back')}</button></p>
        </main>
      )}

      {stage === 'thinking' && <main class="step waiting" key="thinking" aria-hidden="true"><span /><span /><span /></main>}

      {results && r && (
        <main class="step" key="results" aria-live="polite">
          {r.alert && <p class="note warn" role="status">{r.alert}</p>}
          {r.note && <p class="note">{r.note}</p>}
          {!r.conditions.known && r.picks.some((p) => p.option.setting === 'out') && (
            <p class="note quiet">{tr("I couldn't get the weather just now, so take the outdoor ideas with a look out the window.")}</p>
          )}
          <ol class={`deck n${r.picks.length}`} ref={deck} onScroll={onDeckScroll}>
            {r.picks.map((p, i) => (
              <li key={p.option.id} style={{ '--i': i }} class={active === i ? 'lit' : ''} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActive(i); }}>
                <Card pick={p} index={i} total={r.picks.length} now={view.req.now} mode={view.req.mode} origin={origin}
                  saved={memory.saved.includes(p.option.id)} venueNudge={p.option.placeId ? byId(p.option.placeId)?.nudge : undefined}
                  onSave={() => toggleSave(p.option.id)} onShare={() => share(p.option)} onSkip={() => swap(p.option.id)} onGo={() => record(p.option.id, 'go')} />
              </li>
            ))}
          </ol>
          {r.picks.length > 1 && <p class="hint">{tr('Swipe for the others')}</p>}
          <p class="after">
            {r.picks.length > 0 && <button class="ghost" onClick={again}>{tr('Deal three more')}</button>}
            <button class="ghost" onClick={() => go('mood')}>{tr('Start over')}</button>
          </p>
          {debug && <Debug result={r} />}
        </main>
      )}

      <footer>
        <div class="row">
          <button class="link" onClick={() => setSheet(true)}>{tr('Saved ({n}/{max}) · Been ({been})', { n: memory.saved.length, max: MAX_SAVED, been: memory.went.size })}</button>
          <span class="langs">
            {LANGS.filter((l) => l.code !== getLang()).map((l) => <a href={`${root()}${l.path}${location.hash}`} lang={l.code} hreflang={l.code} onClick={() => saveLangChoice(l.code)}>{l.name}</a>)}
          </span>
        </div>
        <button class="link settings-toggle" aria-expanded={settingsOpen} aria-controls="settings" onClick={() => setSettingsOpen(!settingsOpen)}>
          <svg class="gear" viewBox="0 0 20 20" aria-hidden="true"><path fill-rule="evenodd" d="M16.55 7.53 19.02 8.17 19.02 11.83 16.55 12.47 16.38 12.89 17.67 15.08 15.08 17.67 12.89 16.38 12.47 16.55 11.83 19.02 8.17 19.02 7.53 16.55 7.11 16.38 4.92 17.67 2.33 15.08 3.62 12.89 3.45 12.47 0.98 11.83 0.98 8.17 3.45 7.53 3.62 7.11 2.33 4.92 4.92 2.33 7.11 3.62 7.53 3.45 8.17 0.98 11.83 0.98 12.47 3.45 12.89 3.62 15.08 2.33 17.67 4.92 16.38 7.11ZM12.8 10a2.8 2.8 0 1 0-5.6 0 2.8 2.8 0 1 0 5.6 0Z" /></svg>
          {tr('Settings')}
        </button>
        {settingsOpen && (
          <div id="settings" class="settings">
            <button class="link" onClick={() => { const next: Theme = theme === 'auto' ? 'dark' : theme === 'dark' ? 'light' : 'auto'; setTheme(next); saveTheme(next); }}>{tr('Theme: {theme}', { theme: tr(THEME_SAID[theme]) })}</button>
            <fieldset class="keyshow">
              <legend>{tr('Key events in {city}', { city: city.name })}</legend>
              {KEY_SHOWS.map(([v, label]) => (
                <label><input type="radio" name="keyshow" value={v} checked={keyShow === v} onChange={() => { setKeyShow(v); saveKeyShow(v); setOnToday(null); }} />{tr(label)}</label>
              ))}
            </fieldset>
            <p><a href={getLang() === 'es' ? GUIDE_ES : GUIDE}>{tr('All the things to do in {city}, by kind', { city: city.name })}</a>{tr(', and what’s on today. In the sky:')} {SKY.map((x, i) => <>{i ? ', ' : ''}<a href={getLang() === 'es' ? x.es : x.path}>{tr(x.name)}</a></>)}.</p>
          </div>
        )}
        <section class="thanks" aria-labelledby="thanks">
          <h2 id="thanks">{tr('With thanks')}</h2>
          <p>{thanks().map((x) => (typeof x === 'string' ? x : <a href={x.url} target="_blank" rel="noreferrer">{x.name}</a>))}</p>
          <p>{tr('Map data ©')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> {tr('contributors, with thanks to the volunteers who make it.')}</p>
          <p>{tr('Lake ice as called by the')} <a href={ice.source} target="_blank" rel="noreferrer">Wisconsin State Climatology Office</a>{tr(', who have kept watch since 1855.')}</p>
        </section>
        {sayLogOn() && <p>{tr('Data from your use of the app is used for continuous improvement but is not sold or given to others.')}</p>}
        {results && <p>{tr("“Usually open” means the hours haven't been checked by hand yet, or it's a holiday, so confirm before a long trip. Travel times are estimates. Your history stays on this device.")}</p>}
      </footer>

      {sheet && (
        <Sheet onClose={() => setSheet(false)}>
          <h2>{tr('Saved for later')}</h2>
          {memory.saved.length === 0 && <p class="muted">{tr("Nothing yet. Five spots, no more. A list longer than that is a list you won't use.")}</p>}
          <ul class="list">
            {memory.saved.map((id) => {
              const o = byId(id);
              // An event that has been and gone still holds its place on the list until it's let go.
              return o ? (
                <li>
                  <div><strong>{o.name}</strong><span>{o.what}</span></div>
                  <a class="link" href={directionsUrl(o.venue ?? o.name, city.label, mode, origin ?? undefined)} target="_blank" rel="noopener" onClick={() => record(id, 'go')}>{tr('Directions')}</a>
                  <button class="link" onClick={() => record(id, 'unsave')}>{tr('Remove')}</button>
                </li>
              ) : (
                <li>
                  <div><strong>{tr('No longer on')}</strong><span>{tr('Something you saved has ended or left the list.')}</span></div>
                  <button class="link" onClick={() => record(id, 'unsave')}>{tr('Remove')}</button>
                </li>
              );
            })}
          </ul>
          <h2>{tr("Where you've been")}</h2>
          {memory.went.size === 0 && <p class="muted">{tr("When you tap Directions, I'll ask later whether you went. Those places collect here.")}</p>}
          <ul class="list">
            {[...memory.went.entries()].map(([id, w]) => {
              const o = byId(id);
              return o ? <li><div><strong>{o.name}</strong><span>{tr(o.hood)} · {w.liked ? tr('glad you went') : tr('not for you')}</span></div></li> : null;
            })}
          </ul>
          <p><button class="link danger" onClick={() => { if (confirm(tr('Forget everything this device remembers about where you went, saved and skipped?'))) { forgetEverything(); logRef.current = []; setLog([]); } }}>{tr('Forget everything')}</button></p>
        </Sheet>
      )}

      {vibeOpen && <VibeSheet value={vibe} onPick={(id) => { setVibe(id); setVibeOpen(false); }} onClose={() => setVibeOpen(false)} />}
      <Tour phase={phase} stop={tour?.stops[at] && { ...tour.stops[at]!, ...lake }} first={at === 0} onEnd={endTour} />
      {toast && <div class="toast" role="status">{toast}</div>}
    </div>
  );
}

/** The theme switch's three settings. */
const THEME_SAID: Record<Theme, string> = { auto: N('auto'), dark: N('dark'), light: N('light') };

/**
 * The 3D model behind the header. Loaded on demand; if it can't start (no
 * WebGL, an old phone), nothing is rendered and the painted sky stays.
 */
function Scene(props: { onReady?: () => void; onFail?: () => void; pose: Pose; sky: SkyInput; pins: Pin[]; home: { east: number; north: number } | null; live: Live[]; tour: Shot[] | null; onShot: NonNullable<Parameters<typeof import('./scene').createDiorama>[2]['onShot']>; chosen: number | null; liveHint?: string | null; active: number | null; onPin: (i: number) => void; onLive: (i: number) => void; onBalloon: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const model = useRef<Diorama | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [on, setOn] = useState(false);
  const [hint, setHint] = useState(true);
  // Shown only once it has actually drawn, so nothing half-built ever flashes up.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('./scene')
      .then((m) => {
        if (gone || !canvas.current) return;
        model.current = m.createDiorama(canvas.current, shape, {
          onPin: (i) => latest.current.onPin(i),
          onLive: (i) => latest.current.onLive(i),
          onBalloon: () => latest.current.onBalloon(),
          onTouch: () => setHint(false),
          onShot: (i, on) => latest.current.onShot(i, on),
          onReady: () => { setReady(true); latest.current.onReady?.(); },
        }, calm);
        setOn(true);
        if (STUDIO) model.current.look(STUDIO);
        // With ?debug (or in the studio), the model is on the window, to fly it around from the console.
        if (STUDIO || new URLSearchParams(location.search).has('debug')) (window as unknown as { model?: Diorama }).model = model.current;
      })
      .catch(() => latest.current.onFail?.()); // no WebGL: the painted sky is the fallback
    const t = setTimeout(() => setHint(false), 12_000);
    return () => {
      gone = true;
      clearTimeout(t);
      model.current?.dispose();
      model.current = null;
    };
  }, []);

  const s = props.sky;
  useEffect(() => model.current?.setSky(s), [on, Math.round(s.time / 60_000), s.wet, s.fog, s.snowing, s.storm, s.frozen.join('|'), Math.round(s.snowIn * 4), s.month,
    Math.round(s.windMph ?? -1), Math.round((s.windFrom ?? -1) / 10), Math.round(s.tempF ?? 99), s.sunsetGlow, Math.round((s.moonPhase ?? 0) * 50), s.aurora, s.meteors, s.shelf, s.market, s.holiday, s.busy?.join('|')]);
  useEffect(() => model.current?.setPose(props.pose), [on, props.pose]);
  useEffect(() => model.current?.setPins(props.pins), [on, props.pins.map((p) => `${p.east.toFixed(3)},${p.north.toFixed(3)}`).join('|')]);
  useEffect(() => model.current?.setHome(props.home), [on, props.home ? `${props.home.east.toFixed(3)},${props.home.north.toFixed(3)}` : '']);
  const liveKey = props.live.map((l) => `${l.look}:${l.label}`).join('|');
  useEffect(() => model.current?.setLive(props.live), [on, liveKey]);
  useEffect(() => model.current?.chooseLive(props.chosen), [on, liveKey, props.chosen]);
  // After the events: it goes to look at some of them.
  useEffect(() => model.current?.tour(props.tour), [on, props.tour]);
  useEffect(() => model.current?.focus(props.active), [on, props.active]);

  return (
    <div class={`scene${ready ? ' on' : ''}`}>
      <canvas ref={canvas} aria-label={tr('A small model of {city} under the current sky. Decorative; everything it does is also available below.', { city: city.name })} />
      {ready && !STUDIO && (
        <div class="scene-zoom">
          <button type="button" aria-label={tr('Zoom in')} onClick={() => model.current?.zoom(0.7)}>+</button>
          <button type="button" aria-label={tr('Zoom out')} onClick={() => model.current?.zoom(1 / 0.7)}>−</button>
        </div>
      )}
      {ready && STUDIO && <StudioView model={model} />}
      {ready && hint && !STUDIO && <span class="scene-hint">{props.liveHint ?? (props.live.length ? tr('Drag to look. Tap anything that’s on to see what it is.') : tr('Drag to look around. Tap things.'))}</span>}
    </div>
  );
}

/** The studio's one control: where the camera is, as the text that brings it back there. */
function StudioView(props: { model: { current: Diorama | null } }) {
  const [said, setSaid] = useState('');
  useEffect(() => {
    const t = setInterval(() => {
      const v = props.model.current?.view();
      if (v) setSaid([v.east.toFixed(3), v.north.toFixed(3), v.bearing.toFixed(0), v.tilt.toFixed(0), v.miles.toPrecision(3), ...(v.up ? [v.up] : [])].join(','));
    }, 250);
    return () => clearInterval(t);
  }, []);
  return <code class="studio-view">?studio={said}</code>;
}

function Card(props: {
  pick: Pick; index: number; total: number; now: number; mode: Mode; origin: LatLng | null; saved: boolean; venueNudge?: string;
  onSave: () => void; onShare: () => void; onSkip: () => void; onGo: () => void;
}) {
  const { pick } = props;
  const o = pick.option;
  const turn = Boolean(pick.turn);
  const turnSaid = `${tr('The left turn.')} `;
  return (
    <article class={`card g-${GROUP[o.category]}`}>
      <div class="plate">
        <span class="num" aria-hidden="true">{props.index + 1}</span>
        <span class="kicker">{o.kind === 'event' ? tr('Happening') : tr(CATEGORY_SAID[o.category])} · {tr(o.hood)}</span>
        <span class="tags">
          {turn && <b>{tr('The left turn')}</b>}
          {pick.stretch && <b>{tr('A stretch')}</b>}
          {o.source === 'osm' && <b>{tr('From the map')}</b>}
          {o.signUp && <b>{tr('Sign up ahead')}</b>}
          {o.price === 0 && <b>{tr('Free')}</b>}
        </span>
        <svg viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 22 C 50 8, 100 34, 150 20 S 250 6, 300 22 S 370 32, 400 16" />
          <path d="M0 32 C 60 20, 110 42, 170 30 S 260 18, 320 32 S 380 38, 400 28" />
        </svg>
      </div>
      <div class="body">
        <h3>{o.name}</h3>
        <p class="what">{o.what}</p>
        <p class="reason">{turn && pick.reason.startsWith(turnSaid) ? pick.reason.slice(turnSaid.length) : pick.reason}</p>
        <p class="facts">
          <span class="open">{statusLine(pick, props.now, tz)}</span>
          <span>{cap(travelLabel(pick.travelMin, props.mode))}</span>
        </p>
        <p class="story">{o.story}</p>
        {o.nudge && <p class="nudge"><span>{tr('Do this')}</span>{o.nudge}</p>}
        {!o.nudge && props.venueNudge && <p class="nudge"><span>{tr("While you're there")}</span>{props.venueNudge}</p>}
        {o.url && <p class="source"><a href={o.url} target="_blank" rel="noopener">{o.source === 'osm' || !o.source ? tr('Their website') : o.source === 'citycast' ? tr('Their page, found through {source}', { source: SOURCES.citycast! }) : tr('Details and tickets ({source})', { source: SOURCES[o.source] ?? tr('source') })}</a></p>}
      </div>
      <div class="actions">
        <a class="primary" href={directionsUrl(o.venue ?? o.name, city.label, props.mode, props.origin ?? undefined)} target="_blank" rel="noopener" onClick={props.onGo}>{tr('Take me there')}</a>
        <div>
          <button onClick={props.onSave} aria-pressed={props.saved}>{props.saved ? tr('Saved') : tr('Save')}</button>
          <button onClick={props.onShare}>{tr('Share')}</button>
          <button onClick={props.onSkip} aria-label={tr('Not {name}. Show me something else', { name: o.name })}>{tr('Not this')}</button>
        </div>
      </div>
    </article>
  );
}

/**
 * The day's key events as a ribbon of colours along the shore under the map, one block each, in the order of the
 * day. Tapping one opens it under the map and takes the map there.
 */
function Ribbon(props: { events: KeyEvent[]; chosen: string | null; now: number; onChoose: (id: string) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const [[w, h], setBox] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setBox([el.clientWidth, el.clientHeight]);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // In pixels, so the band is the same thickness everywhere; lifted a little, to sit on the map side of the edge.
  const line = SHORE_LINE.map(([x, y]) => [(x / 1200) * w, (y / 60) * h - 4] as const);
  const piece = (from: number, to: number) => {
    const y = (x: number) => {
      const j = Math.max(1, line.findIndex(([px]) => px >= x));
      const [x0, y0] = line[j - 1]!;
      const [x1, y1] = line[j] ?? line[j - 1]!;
      return x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    };
    const inside = line.filter(([x]) => x > from && x < to);
    return `M${from.toFixed(1)} ${y(from).toFixed(1)}${inside.map(([x, yy]) => ` L${x.toFixed(1)} ${yy.toFixed(1)}`).join('')} L${to.toFixed(1)} ${y(to).toFixed(1)}`;
  };
  const left = w * 0.05;
  const each = (w * 0.9) / Math.max(1, props.events.length);
  const gap = Math.min(10, each * 0.22);
  return (
    <svg ref={ref} class="ribbon" viewBox={`0 0 ${w || 1} ${h || 1}`} role="group" aria-label={tr('Key events today')}>
      {w > 0 && props.events.map((k, i) => {
        const d = piece(left + i * each + gap / 2, left + (i + 1) * each - gap / 2);
        const say = `${whenShort(k, props.now, tz)}: ${k.option.name}, ${k.option.venue ?? tr(k.option.hood)}`;
        return (
          <g key={k.option.id} role="button" tabindex={0} aria-pressed={props.chosen === k.option.id} aria-label={say} style={{ '--c': LOOK_COLOR[k.look], '--i': i }}
            onClick={() => props.onChoose(k.option.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); props.onChoose(k.option.id); } }}>
            <title>{say}</title>
            <path class="hit" d={d} />
            <path class="band" d={d} />
          </g>
        );
      })}
    </svg>
  );
}

/** The icon for a kind of key event, in the row under the map: the same thing the map draws over it. */
/** What a game is played with, for its icon; a trophy when the sport isn't named. */
const SPORT_ICON: Record<Sport, ComponentChildren> = {
  hockey: <><path d="M5 3l9 14h4.5M19 3l-9 14H5.5" /><ellipse class="fill" cx="12" cy="20.4" rx="3.4" ry="1.5" /></>,
  basketball: <><circle cx="12" cy="12" r="8.75" /><path d="M12 3.25v17.5M3.25 12h17.5M6.4 5.3c2.6 3.6 2.6 9.8 0 13.4M17.6 5.3c-2.6 3.6-2.6 9.8 0 13.4" /></>,
  football: <><ellipse cx="12" cy="12" rx="9.6" ry="5.6" transform="rotate(-40 12 12)" /><path d="M9.6 13.9l4.8-3.8M10.5 11.7l1.5 1.9M12 10.4l1.5 1.9" /></>,
  soccer: <><circle cx="12" cy="12" r="8.75" /><path class="fill" d="M12 8.4l3.3 2.4-1.3 3.9h-4l-1.3-3.9z" /><path d="M12 8.4V3.3M15.3 10.8l4.6-1.5M14 14.7l2.8 3.9M10 14.7l-2.8 3.9M8.7 10.8 4.1 9.3" /></>,
  baseball: <><circle cx="12" cy="12" r="8.75" /><path d="M7.2 4.7c2.4 4.2 2.4 10.4 0 14.6M16.8 4.7c-2.4 4.2-2.4 10.4 0 14.6" /></>,
  volleyball: <><circle cx="12" cy="12" r="8.75" /><path d="M12 12c0-4 1.9-6.9 5.2-8.2M12 12c-3.4 2-6.9 2.1-9.6.6M12 12c3.4 2 5.2 5 5.3 8" /></>,
  other: <><path class="fill" d="M7 3.5h10v4.5a5 5 0 0 1-10 0z" /><path d="M12 13v4M8.5 20.5h7M9.5 17.5h5M7 5.5H4.5c0 2.8 1.1 4.4 3 4.8M17 5.5h2.5c0 2.8-1.1 4.4-3 4.8" /></>,
};

/** One moment's icon: a curtain of light, a falling star, a flake, the sun, the moon, a sunset, flat water. */
function MomentIcon({ kind }: { kind: MomentKind }) {
  const shapes: Record<MomentKind, ComponentChildren> = {
    aurora: <path d="M3 17c2-6 3.5-10 4.5-10S9 14 11 14s2.5-9 4-9 2 9 3.5 9 2-2 2.5-3M3 21h18" />,
    meteors: <><path d="M4 4l10 10" /><path class="fill" d="m16.5 12.8 1 2.2 2.4.3-1.8 1.6.5 2.4-2.1-1.2-2.1 1.2.5-2.4-1.8-1.6 2.4-.3z" /><path d="M9 3.5l4 4M3.5 9l4 4" /></>,
    snow: <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />,
    warm: <><circle class="fill" cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></>,
    moon: <circle class="fill" cx="12" cy="12" r="7.5" />,
    sunset: <><path class="fill" d="M6 16a6 6 0 0 1 12 0z" /><path d="M2.5 16h19M5 20h14M12 3.5V7M5.8 7.8l1.8 1.8M18.2 7.8l-1.8 1.8" /></>,
    calm: <path d="M3 9h18M3 13.5h18M3 18h18" />,
  };
  return <svg class="look" viewBox="0 0 24 24" aria-hidden="true">{shapes[kind]}</svg>;
}

function LookIcon({ look, sport }: { look: Look; sport?: Sport }) {
  const shapes: Record<Look, ComponentChildren> = {
    game: SPORT_ICON[sport ?? 'other'],
    music: <path class="fill" d="M9.5 18.5a3 3 0 1 1-2-2.83V3h2.2c.4 2.6 5.3 3.6 4.8 8.2-1-1.7-2.9-2.4-5-2.5z" />,
    market: <><path class="fill" d="M2.5 10 12 3.5l9.5 6.5z" /><path d="M5 10v9h14v-9M9.5 19v-5h5v5" /></>,
    fair: <><circle cx="12" cy="10" r="6.5" /><path d="M12 3.5v13M5.5 10h13M7.4 5.4l9.2 9.2M16.6 5.4l-9.2 9.2M8 21.5l4-11.5 4 11.5" /></>,
    show: <path class="fill cut" fill-rule="evenodd" d="M4.5 4.2c5-1.6 10-1.6 15 0v7.3c0 4.6-3.4 9-7.5 9s-7.5-4.4-7.5-9zM7.6 9.6a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0zm5.8 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0zM7.8 13.1c2.1 3.6 6.3 3.6 8.4 0-2.5 1.4-5.9 1.4-8.4 0z" />,
    kids: <><ellipse class="fill" cx="12" cy="9" rx="6" ry="7" /><path d="M12 16c-1.4 1.6 1.4 2.6 0 6" /></>,
    talk: <><path d="M4 5h16v10.5H10.5L6 19.5v-4H4z" /><path class="dots" d="M8.5 10.25h.01M12 10.25h.01M15.5 10.25h.01" /></>,
    outdoors: <><path d="M6 21.5v-19" /><path class="fill" d="M6 3.5l12.5 4.25L6 12z" /></>,
    other: <path class="fill" d="m12 2.8 2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z" />,
  };
  return <svg class="look" viewBox="0 0 24 24" aria-hidden="true">{shapes[look]}</svg>;
}

/** One key event, opened from the row or the map: what it is, when, and how to get there. */
function OnToday(props: { k: KeyEvent; now: number; mode: Mode; origin: LatLng | null; saved: boolean; onSave: () => void; onGo: () => void; onClose: () => void }) {
  const { k } = props;
  const o = k.option;
  const ref = useRef<HTMLElement>(null);
  // Chosen on the map, it may be below the fold.
  useEffect(() => ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), [o.id]);
  return (
    <article ref={ref} class="ev-card" style={{ '--c': LOOK_COLOR[k.look] }}>
      <button type="button" class="close" aria-label={tr('Close')} onClick={props.onClose}>×</button>
      <p class="kicker"><LookIcon look={k.look} sport={k.sport} />{kindWord(k)} · {tr(o.hood)}</p>
      <h3>{o.name}</h3>
      <p class="when">{whenLong(k, props.now, tz)}</p>
      <p class="what">{o.what}{o.signUp && <> · <b>{tr('Sign up ahead')}</b></>}</p>
      {o.story && o.story !== o.what && <p class="story">{o.story}</p>}
      <div class="ev-actions">
        <a class="primary" href={directionsUrl(o.venue ?? o.name, city.label, props.mode, props.origin ?? undefined)} target="_blank" rel="noopener" onClick={props.onGo}>{tr('Take me there')}</a>
        <DetailsLink o={o} />
        <button type="button" class="link" aria-pressed={props.saved} onClick={props.onSave}>{props.saved ? tr('Saved') : tr('Save')}</button>
      </div>
    </article>
  );
}

/** Where it comes from: "Details (Isthmus)" for a calendar's listing, or the place's own site. Nothing if it has neither. */
function DetailsLink({ o }: { o: Option }) {
  if (!o.url) return null;
  return <a class="link" href={o.url} target="_blank" rel="noopener">{o.source === 'citycast' ? tr('Their page, found through {source}', { source: SOURCES.citycast! }) : o.source && SOURCES[o.source] ? tr('Details ({source})', { source: SOURCES[o.source]! }) : tr('Their website')}</a>;
}

/** A suggestion a friend sent. Judged by the same matcher, for right now. */
function Shared(props: { id: string; options: Option[]; weather: Weather | null; mode: Mode; saved: boolean; onSave: () => void; onClose: () => void }) {
  const o = props.options.find((x) => x.id === decodeURIComponent(props.id));
  const now = Date.now();
  if (!o) {
    return <section class="shared"><p>{tr("Someone sent you a suggestion, but it's over or no longer on the list.")}</p><button class="link" onClick={props.onClose}>{tr('OK')}</button></section>;
  }
  const req: Request = { now, start: now, durationMin: 180, origin: city.center, mode: 'drive', intent: parseIntent(''), seed: 0 };
  const result = match(req, { city, options: [o], weather: props.weather, memory: summarize([], [o], now) });
  const pick = result.picks[0];
  return (
    <section class="shared" aria-label={tr('Sent to you')}>
      <span class="kicker">{tr("A friend thought you'd like this")}</span>
      <h2>{o.name}</h2>
      <p class="what">{o.what} · {tr(o.hood)}</p>
      <p class="status"><span>{pick ? statusLine(pick, now, tz) : tr('Not right now: {why}', { why: result.debug.rejected[0]?.why ?? tr('closed') })}</span></p>
      <p>{o.story}</p>
      {o.nudge && <p class="nudge"><span>{tr('Do this')}</span>{o.nudge}</p>}
      <div class="actions">
        <a class="primary" href={directionsUrl(o.venue ?? o.name, city.label, props.mode)} target="_blank" rel="noopener">{tr('Directions')}</a>
        <button onClick={props.onSave} aria-pressed={props.saved}>{props.saved ? tr('Saved') : tr('Save')}</button>
        <button onClick={props.onClose}>{tr('Close')}</button>
      </div>
      {o.url && <p class="details"><DetailsLink o={o} /></p>}
    </section>
  );
}

function Sheet(props: { onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} class="sheet" onClose={props.onClose} onClick={(e) => { if (e.target === ref.current) props.onClose(); }}>
      <div class="sheet-body">
        {props.children}
        <button class="go" onClick={props.onClose}>{tr('Done')}</button>
      </div>
    </dialog>
  );
}

/** ?debug — why each pick was chosen, and why everything else wasn't. */
function Debug({ result }: { result: Result }) {
  const gates = new Map<string, string[]>();
  for (const x of result.debug.rejected) gates.set(x.gate, [...(gates.get(x.gate) ?? []), x.id]);
  const chosen = new Set(result.picks.map((p) => p.option.id));
  return (
    <details class="debug" open>
      <summary>Why these ({result.debug.ranked.length} doable, {result.debug.rejected.length} ruled out)</summary>
      <table>
        <tbody>
          {result.debug.ranked.slice(0, 15).map((p) => (
            <tr class={chosen.has(p.option.id) ? 'chosen' : ''}>
              <td>{p.option.id}</td>
              <td>{p.score.toFixed(2)}</td>
              <td>{Object.entries(p.parts).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v.toFixed(2)}`).join('  ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {[...gates.entries()].map(([gate, ids]) => <p><strong>{gate}</strong> ({ids.length}): {ids.join(', ')}</p>)}
    </details>
  );
}
