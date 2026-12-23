// The sky pages: meteor showers, the northern lights and sunsets over Madison. What people search for before
// they go out to look up, answered from the same sources as the app's "Coming up" list (the showers' dates,
// the moon, the sun, NOAA's K index) and the same places, picked from the list by what the data says of them.
// Built each morning with the guide (scripts/pages.ts), so the next shower and the forecast stay current.

import { offsetMiles, type LatLng } from '../core/geo';
import { openIntervals } from '../core/hours';
import { AURORA_KP } from '../core/live';
import { nextShowers } from '../core/moments';
import { moonLit } from '../core/moon';
import { sunFor } from '../core/sun';
import { cap, getLang, langInfo, root, t as tr } from '../core/i18n';
import { HOUR, MONTH_NAMES, MONTH_SHORT, fmtAt, fmtTime, fmtUntil, fromLocal, toLocal } from '../core/time';
import type { Option } from '../core/types';
import { NAME, SITE, SKY, STYLE, alternates, dayName, esc, guideAt, isoDay, json, langLinks, skyAt, type SkyLink } from './pages';

export interface SkyDay {
  places: Option[];
  now: number;
  tz: string;
  city: string;
  center: LatLng;
  /** "the Capitol Square": where the sun's times are worked out for, and the miles are counted from. */
  centerName: string;
  /** NOAA's K index forecast as the build found it; null if it couldn't be had. */
  kp: { t: number; kp: number }[] | null;
}

const OUTSIDE = ['park', 'trail', 'view', 'garden', 'water'];

const miles = (center: LatLng, p: LatLng) => {
  const o = offsetMiles(center, p);
  return Math.hypot(o.east, o.north);
};
const link = (p: Option) => `<a href="../${guideAt()}#${esc(p.id)}">${esc(p.name)}</a>`;
const page = (path: SkyLink['path']) => SKY.find((x) => x.path === path)!;
/** "December 8" ("8 de diciembre"); `short` for "Dec 8". */
const monthDay = (mo: number, d: number, short = false) => tr('{month} {d}', { month: tr((short ? MONTH_SHORT : MONTH_NAMES)[mo - 1]!), d });

/**
 * The places on the list farthest from downtown's light that are outdoors and open at 9 pm on the given night,
 * with when they close. Distance is the only measure of dark we have, so that is what the page says it is.
 */
export function darkPlaces(o: SkyDay, night: number, n = 5): { place: Option; miles: number; until: string }[] {
  const { y, mo, d } = toLocal(night, o.tz);
  const nine = fromLocal(y, mo, d, 21 * 60, o.tz);
  return o.places
    .filter((p) => p.setting !== 'in' && OUTSIDE.includes(p.category) && !p.when)
    .map((place) => {
      // Ask past midnight, so a place open around the clock reads as one stretch, not as closing at 12.
      const open = openIntervals(place, nine, nine + 9 * HOUR, o.tz).find(([a, b]) => a <= nine && b > nine + HOUR / 2);
      const until = !open ? '' : open[1] - nine >= 7 * HOUR ? tr('open all night') : tr('open {until}', { until: fmtUntil(open[1], o.tz) });
      return { place, miles: miles(o.center, place), until };
    })
    .filter((x) => x.until && x.miles >= 4)
    .sort((a, b) => b.miles - a.miles)
    .slice(0, n);
}

function darkList(o: SkyDay, night: number): string {
  const list = darkPlaces(o, night);
  return `<ul class="list">\n${list.map(({ place, miles: m, until }) => `<li>${link(place)} <span class="v">${esc(tr('{what}. {hood}, {miles} miles out, {until}.', { what: place.what, hood: tr(place.hood), miles: m.toFixed(0), until }))}</span></li>`).join('\n')}\n</ul>`;
}

/** "Sunday night, December 13", from the evening it starts on. */
const nightOf = (night: number, tz: string) => {
  const weekday = new Intl.DateTimeFormat(langInfo().locale, { timeZone: tz, weekday: 'long' }).format(night);
  const { mo, d } = toLocal(night, tz);
  return tr('{weekday} night, {date}', { weekday, date: monthDay(mo, d) });
};
const moonWords = (lit: number) => (lit > 0.55 ? tr('a bright moon will hide the faint ones') : lit < 0.3 ? tr('little moon to wash them out') : tr('some moon, setting or rising part of the night'));

function head(o: SkyDay, at: SkyLink, title: string, description: string, short: string, extra: object): string {
  const url = SITE + langInfo().path + skyAt(at);
  return `<!doctype html>
<html lang="${getLang()}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${url}" />
${alternates({ en: at.path, es: at.es })}
<link rel="icon" href="${root(1)}icons/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="${root(1)}icons/apple-touch-icon.png" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="${NAME}" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="${esc(short)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${SITE}og.jpg" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="theme-color" content="#f4efe4" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#0f1516" media="(prefers-color-scheme: dark)" />
<script type="application/ld+json">${json({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: short,
    url,
    description,
    inLanguage: getLang(),
    dateModified: isoDay(o.now, o.tz),
    about: { '@type': 'City', name: o.city, containedInPlace: { '@type': 'State', name: 'Wisconsin' } },
    isPartOf: { '@type': 'WebSite', name: NAME, url: SITE },
    ...extra,
  })}</script>
<style>${STYLE}${SKY_STYLE}</style>
</head>
<body>
<header>
<p class="kicker"><a href="../">Do Something · ${esc(o.city)}</a></p>`;
}

const SKY_STYLE = `
.next { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 1rem 1.1rem; margin: 0 0 1.2rem; }
.next p { margin: 0; }
.next .t { font-weight: 600; color: var(--accent); }
table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
th, td { text-align: left; padding: 0.5rem 0.4rem 0.5rem 0; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-size: 0.78rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); font-weight: 600; }
.list { padding: 0; margin: 0; list-style: none; border-top: 1px solid var(--line); }
.list li { padding: 0.6rem 0; border-bottom: 1px solid var(--line); }
.list .v { display: block; color: var(--muted); font-size: 0.92rem; }
`;

function foot(o: SkyDay, at: SkyLink, credit: string): string {
  const others = SKY.filter((s) => s !== at).map((s) => `<a href="../${skyAt(s)}">${esc(tr(s.name))}</a>`).join(' · ');
  return `<footer>
<p>${esc(credit)} ${esc(tr('Updated {day}.', { day: dayName(o.now, o.tz) }))}</p>
<p>${esc(tr('Also:'))} ${others} · <a href="../${guideAt()}">${esc(tr('all the things to do'))}</a> · <a href="../">Do Something · ${esc(o.city)}</a></p>
<p>${langLinks({ en: at.path, es: at.es }, 1)}</p>
</footer>
</body>
</html>
`;
}

export function meteorPage(o: SkyDay): string {
  const list = nextShowers(o.now, o.tz).map((x) => ({ ...x, lit: moonLit(x.night + 5 * HOUR) }));
  const next = list[0]!;
  const year = toLocal(o.now, o.tz).y;
  const city = o.city;
  const at = page('meteor-showers/');
  const shower = tr('the {shower}', { shower: tr(next.shower.plural) });
  const description = tr("When the meteor showers peak over {city}, Wisconsin, how much moon there'll be, and the darkest places to watch from. Next: {shower}, {night}.", { city, shower, night: nightOf(next.night, o.tz) });
  // The showers are best from late evening; "after midnight" for those whose radiant rises late.
  const best = (m: number, about = true) => {
    if (m >= 24 * 60) return tr('after midnight');
    const v = { time: fmtTime(fromLocal(year, 1, 1, m, o.tz), o.tz) };
    return about ? tr('from about {time}', v) : tr('from {time}', v);
  };
  const moon = (lit: number) => tr('{pct}% lit', { pct: Math.round(lit * 100) });
  return `${head(o, at, tr('Meteor Showers in {city}, WI: Peak Nights, the Moon, and Where to Watch', { city }), description, tr('Meteor showers over {city}', { city }), {})}
<h1>${esc(tr('Meteor showers over {city}', { city }))}</h1>
<p class="lede">${esc(tr('The year’s best showers, the night each peaks, and how much moon there’ll be. On the night, the map’s “Coming up” list says whether the sky will be clear.'))}</p>
<a class="go" href="../">${esc(tr('Open the map'))}</a>
</header>
<main>
<h2>${esc(tr('Next'))}</h2>
<div class="next"><p><span class="t">${esc(cap(nightOf(next.night, o.tz)))}</span>: ${esc(tr('{shower}, {size}, best {best}, with {moon} ({lit}).', { shower, size: next.shower.major ? tr('one of the big three') : tr('a smaller shower'), best: best(next.shower.from), moon: moonWords(next.lit), lit: moon(next.lit) }))}</p></div>
<h2>${esc(tr('The year’s showers'))}</h2>
<p class="line">${esc(tr('Peaks drift a night either way from year to year. Away from city light, a major shower shows dozens an hour; a smaller one, ten or twenty.'))}</p>
<table>
<thead><tr><th>${esc(tr('Shower'))}</th><th>${esc(tr('Peak night'))}</th><th>${esc(tr('Best'))}</th><th>${esc(tr('Moon lit'))}</th></tr></thead>
<tbody>
${list.map((x) => `<tr><td>${esc(cap(tr(x.shower.plural)))}${x.shower.major ? esc(tr(' (major)')) : ''}</td><td>${esc(cap(dayName(x.night, o.tz)))}</td><td>${esc(best(x.shower.from, false))}</td><td>${Math.round(x.lit * 100)}%</td></tr>`).join('\n')}
</tbody>
</table>
<h2>${esc(tr('Where to watch'))}</h2>
<p class="line">${esc(tr('The places on our list farthest from downtown’s lights, outdoors and open at 9 pm. Miles are from {center}.', { center: tr(o.centerName) }))}</p>
${darkList(o, next.night)}
<h2>${esc(tr('How'))}</h2>
<p>${esc(tr('Give your eyes twenty minutes in the dark, lie back, and take in as much sky as you can. Look up, not at your phone.'))}</p>
</main>
${foot(o, at, tr('Peak dates from the International Meteor Organization’s calendar; the moon is worked out here.'))}`;
}

/** The strongest step of NOAA's three-day forecast from `now`, if there is one. */
export function strongest(kp: SkyDay['kp'], now: number): { t: number; kp: number } | null {
  const ahead = (kp ?? []).filter((k) => k.t + 3 * HOUR > now && k.t < now + 72 * HOUR);
  return ahead.length ? ahead.reduce((a, b) => (b.kp > a.kp ? b : a)) : null;
}

export function auroraPage(o: SkyDay): string {
  const top = strongest(o.kp, o.now);
  const city = o.city;
  const at = page('northern-lights/');
  const verdict = !top ? '' : top.kp >= AURORA_KP
    ? tr('Strong enough to reach {city}. If the sky is clear, get somewhere dark and look north.', { city })
    : top.kp >= 5
      ? tr('A storm, but probably too weak to see from here by eye. A phone camera pointed north might catch a glow.')
      : tr('Quiet. Not strong enough to reach this far south.');
  const forecast = top
    ? `<div class="next"><p><span class="t">Kp ${top.kp.toFixed(1)}</span> ${esc(tr('at most, {day}, {from} to {to}.', { day: dayName(top.t, o.tz), from: fmtTime(top.t, o.tz), to: fmtTime(top.t + 3 * HOUR, o.tz) }))} ${esc(verdict)}</p></div>\n<p class="line">${esc(tr('NOAA’s three-day forecast, as of {time} on {day}. The map checks it again whenever it’s opened.', { time: fmtTime(o.now, o.tz), day: dayName(o.now, o.tz) }))}</p>`
    : `<p>${esc(tr('The forecast couldn’t be fetched this morning. The map checks it whenever it’s opened.'))}</p>`;
  const description = tr("Can you see the northern lights from {city}, Wisconsin? What it takes, NOAA's forecast for the next three days, and the darkest places to look from.", { city });
  return `${head(o, at, tr('Northern Lights in {city}, WI: The Forecast and Where to Look', { city }), description, tr('Northern lights over {city}', { city }), {})}
<h1>${esc(tr('Northern lights over {city}', { city }))}</h1>
<p class="lede">${esc(tr('{city} is far enough south that it takes a strong geomagnetic storm, around Kp {kp} on NOAA’s scale, and a clear sky. When both line up, the map’s “Coming up” list says so.', { city, kp: AURORA_KP }))}</p>
<a class="go" href="../">${esc(tr('Open the map'))}</a>
</header>
<main>
<h2>${esc(tr('The next three days'))}</h2>
${forecast}
<h2>${esc(tr('Where to look from'))}</h2>
<p class="line">${esc(tr('The places on our list farthest from downtown’s lights, outdoors and open at 9 pm. Miles are from {center}. Face north, with as little in the way as you can find.', { center: tr(o.centerName) }))}</p>
${darkList(o, o.now)}
<h2>${esc(tr('How'))}</h2>
<p>${esc(tr('Look low in the north. Your eyes see it greyer than it is: a phone camera, held still for a few seconds, shows the colour.'))}</p>
</main>
${foot(o, at, tr('Forecast from NOAA’s Space Weather Prediction Center.'))}`;
}

/** Sunset on a local date, as minutes after midnight and as text. */
const sunsetOn = (o: SkyDay, mo: number, d: number, y: number) => {
  const t = sunFor(fromLocal(y, mo, d, 12 * 60, o.tz), o.center.lat, o.center.lng, o.tz).sunset;
  const l = toLocal(t, o.tz);
  return { t, minutes: l.h * 60 + l.mi, text: fmtTime(t, o.tz) };
};

/** "Apr 15 – Oct 20" for a place that's only open part of the year; "" for one that's open all of it. */
export function seasonOf(p: Option): string {
  const rules = p.rules ?? [];
  if (!rules.length || rules.some((r) => !r.season)) return '';
  const m = /^(\d\d)-(\d\d)\.\.(\d\d)-(\d\d)$/.exec(rules[0]!.season!);
  return m ? `${monthDay(+m[1]!, +m[2]!, true)} – ${monthDay(+m[3]!, +m[4]!, true)}` : '';
}

export function sunsetPage(o: SkyDay): string {
  const { y } = toLocal(o.now, o.tz);
  const today = sunFor(o.now, o.center.lat, o.center.lng, o.tz).sunset;
  const spots = o.places.filter((p) => p.best?.includes('sunset')).sort((a, b) => (b.gem ?? 0.5) - (a.gem ?? 0.5) || a.name.localeCompare(b.name));
  const year: { mo: number; d: number; minutes: number; text: string }[] = [];
  for (let mo = 1; mo <= 12; mo++) for (let d = 1; d <= new Date(Date.UTC(y, mo, 0)).getUTCDate(); d++) year.push({ mo, d, ...sunsetOn(o, mo, d, y) });
  const earliest = year.reduce((a, b) => (b.minutes < a.minutes ? b : a));
  const latest = year.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const city = o.city;
  const at = page('sunsets/');
  const description = tr('The {n} best places to watch the sunset in {city}, Wisconsin, from lakeshore lawns to hilltops, and the time the sun sets through the year. Tonight: {time}.', { n: spots.length, city, time: fmtTime(today, o.tz) });
  return `${head(o, at, tr('Where to Watch the Sunset in {city}, WI, and Tonight’s Sunset Time', { city }), description, tr('Sunsets in {city}', { city }), {})}
<h1>${esc(tr('Sunsets in {city}', { city }))}</h1>
<p class="lede">${esc(tr('Tonight the sun sets {at}. The best ones have high cloud to catch the colour and a clear sky low in the west: the map’s “Coming up” list says when the forecast has both.', { at: fmtAt(today, o.tz) }))}</p>
<a class="go" href="../">${esc(tr('Open the map'))}</a>
</header>
<main>
<h2>${esc(tr('Where to watch'))}</h2>
<ul class="list">
${spots.map((p) => { const season = seasonOf(p); return `<li>${link(p)} <span class="v">${esc(season ? tr('{what}. {hood}, open {season}.', { what: p.what, hood: tr(p.hood), season }) : tr('{what}. {hood}.', { what: p.what, hood: tr(p.hood) }))}</span></li>`; }).join('\n')}
</ul>
<h2>${esc(tr('Sunset through the year'))}</h2>
<p class="line">${esc(tr('The earliest is around {early}, at {earlyTime}; the latest around {late}, at {lateTime}.', { early: monthDay(earliest.mo, earliest.d), earlyTime: earliest.text, late: monthDay(latest.mo, latest.d), lateTime: latest.text }))}</p>
<table>
<thead><tr><th>${esc(tr('Month'))}</th><th>${esc(tr('1st'))}</th><th>${esc(tr('15th'))}</th></tr></thead>
<tbody>
${MONTH_NAMES.map((name, i) => `<tr><td>${esc(cap(tr(name)))}</td><td>${sunsetOn(o, i + 1, 1, y).text}</td><td>${sunsetOn(o, i + 1, 15, y).text}</td></tr>`).join('\n')}
</tbody>
</table>
</main>
${foot(o, at, tr('Sunset times are worked out for {center}.', { center: tr(o.centerName) }))}`;
}
