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
import { HOUR, fmtTime, fromLocal, toLocal } from '../core/time';
import type { Option } from '../core/types';
import { GUIDE, NAME, SITE, SKY, STYLE, dayName, esc, isoDay, json } from './pages';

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

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const OUTSIDE = ['park', 'trail', 'view', 'garden', 'water'];

const miles = (center: LatLng, p: LatLng) => {
  const o = offsetMiles(center, p);
  return Math.hypot(o.east, o.north);
};
const link = (p: Option) => `<a href="../${GUIDE}#${esc(p.id)}">${esc(p.name)}</a>`;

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
      const until = !open ? '' : open[1] - nine >= 7 * HOUR ? 'open all night' : `open until ${fmtTime(open[1], o.tz)}`;
      return { place, miles: miles(o.center, place), until };
    })
    .filter((x) => x.until && x.miles >= 4)
    .sort((a, b) => b.miles - a.miles)
    .slice(0, n);
}

function darkList(o: SkyDay, night: number): string {
  const list = darkPlaces(o, night);
  return `<ul class="list">\n${list.map(({ place, miles: m, until }) => `<li>${link(place)} <span class="v">${esc(place.what)}. ${esc(place.hood)}, ${m.toFixed(0)} miles out, ${until}.</span></li>`).join('\n')}\n</ul>`;
}

/** "Sunday night, December 13", from the evening it starts on. */
const nightOf = (night: number, tz: string) => dayName(night, tz).replace(', ', ' night, ');
const moonWords = (lit: number) => (lit > 0.55 ? 'a bright moon will hide the faint ones' : lit < 0.3 ? 'little moon to wash them out' : 'some moon, setting or rising part of the night');

function head(o: SkyDay, path: string, title: string, description: string, short: string, extra: object): string {
  const url = SITE + path;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${url}" />
<link rel="icon" href="../icons/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="../icons/apple-touch-icon.png" />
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

function foot(o: SkyDay, path: string, credit: string): string {
  const others = SKY.filter((s) => s.path !== path).map((s) => `<a href="../${s.path}">${s.name}</a>`).join(' · ');
  return `<footer>
<p>${credit} Updated ${esc(dayName(o.now, o.tz))}.</p>
<p>Also: ${others} · <a href="../${GUIDE}">all the things to do</a> · <a href="../">Do Something · ${esc(o.city)}</a></p>
</footer>
</body>
</html>
`;
}

export function meteorPage(o: SkyDay): string {
  const list = nextShowers(o.now, o.tz).map((x) => ({ ...x, lit: moonLit(x.night + 5 * HOUR) }));
  const next = list[0]!;
  const year = toLocal(o.now, o.tz).y;
  const description = `When the meteor showers peak over ${o.city}, Wisconsin, how much moon there'll be, and the darkest places to watch from. Next: the ${next.shower.name}s, ${nightOf(next.night, o.tz)}.`;
  const from = (m: number) => (m >= 24 * 60 ? 'after midnight' : `from about ${fmtTime(fromLocal(year, 1, 1, m, o.tz), o.tz)}`);
  return `${head(o, 'meteor-showers/', `Meteor Showers in ${o.city}, WI: Peak Nights, the Moon, and Where to Watch`, description, `Meteor showers over ${o.city}`, {})}
<h1>Meteor showers over ${esc(o.city)}</h1>
<p class="lede">The year’s best showers, the night each peaks, and how much moon there’ll be. On the night, the map’s “Coming up” list says whether the sky will be clear.</p>
<a class="go" href="../">Open the map</a>
</header>
<main>
<h2>Next</h2>
<div class="next"><p><span class="t">${esc(nightOf(next.night, o.tz))}</span>: the ${esc(next.shower.name)}s, ${next.shower.major ? 'one of the big three' : 'a smaller shower'}, best ${from(next.shower.from)}, with ${moonWords(next.lit)} (${Math.round(next.lit * 100)}% lit).</p></div>
<h2>The year’s showers</h2>
<p class="line">Peaks drift a night either way from year to year. Away from city light, a major shower shows dozens an hour; a smaller one, ten or twenty.</p>
<table>
<thead><tr><th>Shower</th><th>Peak night</th><th>Best</th><th>Moon lit</th></tr></thead>
<tbody>
${list.map((x) => `<tr><td>${esc(x.shower.name)}s${x.shower.major ? ' (major)' : ''}</td><td>${esc(dayName(x.night, o.tz))}</td><td>${from(x.shower.from).replace('from about ', 'from ')}</td><td>${Math.round(x.lit * 100)}%</td></tr>`).join('\n')}
</tbody>
</table>
<h2>Where to watch</h2>
<p class="line">The places on our list farthest from downtown’s lights, outdoors and open at 9 pm. Miles are from ${esc(o.centerName)}.</p>
${darkList(o, next.night)}
<h2>How</h2>
<p>Give your eyes twenty minutes in the dark, lie back, and take in as much sky as you can. Look up, not at your phone.</p>
</main>
${foot(o, 'meteor-showers/', 'Peak dates from the International Meteor Organization’s calendar; the moon is worked out here.')}`;
}

/** The strongest step of NOAA's three-day forecast from `now`, if there is one. */
export function strongest(kp: SkyDay['kp'], now: number): { t: number; kp: number } | null {
  const ahead = (kp ?? []).filter((k) => k.t + 3 * HOUR > now && k.t < now + 72 * HOUR);
  return ahead.length ? ahead.reduce((a, b) => (b.kp > a.kp ? b : a)) : null;
}

export function auroraPage(o: SkyDay): string {
  const top = strongest(o.kp, o.now);
  const verdict = !top ? '' : top.kp >= AURORA_KP
    ? 'Strong enough to reach Madison. If the sky is clear, get somewhere dark and look north.'
    : top.kp >= 5
      ? 'A storm, but probably too weak to see from here by eye. A phone camera pointed north might catch a glow.'
      : 'Quiet. Not strong enough to reach this far south.';
  const forecast = top
    ? `<div class="next"><p><span class="t">Kp ${top.kp.toFixed(1)}</span> at most, ${esc(dayName(top.t, o.tz))}, ${fmtTime(top.t, o.tz)} to ${fmtTime(top.t + 3 * HOUR, o.tz)}. ${verdict}</p></div>\n<p class="line">NOAA’s three-day forecast, as of ${fmtTime(o.now, o.tz)} on ${esc(dayName(o.now, o.tz))}. The map checks it again whenever it’s opened.</p>`
    : `<p>The forecast couldn’t be fetched this morning. The map checks it whenever it’s opened.</p>`;
  const description = `Can you see the northern lights from ${o.city}, Wisconsin? What it takes, NOAA's forecast for the next three days, and the darkest places to look from.`;
  return `${head(o, 'northern-lights/', `Northern Lights in ${o.city}, WI: The Forecast and Where to Look`, description, `Northern lights over ${o.city}`, {})}
<h1>Northern lights over ${esc(o.city)}</h1>
<p class="lede">${esc(o.city)} is far enough south that it takes a strong geomagnetic storm, around Kp ${AURORA_KP} on NOAA’s scale, and a clear sky. When both line up, the map’s “Coming up” list says so.</p>
<a class="go" href="../">Open the map</a>
</header>
<main>
<h2>The next three days</h2>
${forecast}
<h2>Where to look from</h2>
<p class="line">The places on our list farthest from downtown’s lights, outdoors and open at 9 pm. Miles are from ${esc(o.centerName)}. Face north, with as little in the way as you can find.</p>
${darkList(o, o.now)}
<h2>How</h2>
<p>Look low in the north. Your eyes see it greyer than it is: a phone camera, held still for a few seconds, shows the colour.</p>
</main>
${foot(o, 'northern-lights/', 'Forecast from NOAA’s Space Weather Prediction Center.')}`;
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
  return m ? `${SHORT[+m[1]! - 1]} ${+m[2]!} – ${SHORT[+m[3]! - 1]} ${+m[4]!}` : '';
}

export function sunsetPage(o: SkyDay): string {
  const { y } = toLocal(o.now, o.tz);
  const today = sunFor(o.now, o.center.lat, o.center.lng, o.tz).sunset;
  const spots = o.places.filter((p) => p.best?.includes('sunset')).sort((a, b) => (b.gem ?? 0.5) - (a.gem ?? 0.5) || a.name.localeCompare(b.name));
  const year: { mo: number; d: number; minutes: number; text: string }[] = [];
  for (let mo = 1; mo <= 12; mo++) for (let d = 1; d <= new Date(Date.UTC(y, mo, 0)).getUTCDate(); d++) year.push({ mo, d, ...sunsetOn(o, mo, d, y) });
  const earliest = year.reduce((a, b) => (b.minutes < a.minutes ? b : a));
  const latest = year.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const description = `The ${spots.length} best places to watch the sunset in ${o.city}, Wisconsin, from lakeshore lawns to hilltops, and the time the sun sets through the year. Tonight: ${fmtTime(today, o.tz)}.`;
  return `${head(o, 'sunsets/', `Where to Watch the Sunset in ${o.city}, WI, and Tonight’s Sunset Time`, description, `Sunsets in ${o.city}`, {})}
<h1>Sunsets in ${esc(o.city)}</h1>
<p class="lede">Tonight the sun sets at ${fmtTime(today, o.tz)}. The best ones have high cloud to catch the colour and a clear sky low in the west: the map’s “Coming up” list says when the forecast has both.</p>
<a class="go" href="../">Open the map</a>
</header>
<main>
<h2>Where to watch</h2>
<ul class="list">
${spots.map((p) => { const season = seasonOf(p); return `<li>${link(p)} <span class="v">${esc(p.what)}. ${esc(p.hood)}${season ? `, open ${season}` : ''}.</span></li>`; }).join('\n')}
</ul>
<h2>Sunset through the year</h2>
<p class="line">The earliest is around ${MONTHS[earliest.mo - 1]} ${earliest.d}, at ${earliest.text}; the latest around ${MONTHS[latest.mo - 1]} ${latest.d}, at ${latest.text}.</p>
<table>
<thead><tr><th>Month</th><th>1st</th><th>15th</th></tr></thead>
<tbody>
${MONTHS.map((name, i) => `<tr><td>${name}</td><td>${sunsetOn(o, i + 1, 1, y).text}</td><td>${sunsetOn(o, i + 1, 15, y).text}</td></tr>`).join('\n')}
</tbody>
</table>
</main>
${foot(o, 'sunsets/', `Sunset times are worked out for ${esc(o.centerName)}.`)}`;
}
