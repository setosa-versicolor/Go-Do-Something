// The pages a search engine reads. The app draws everything with script, so
// after each build (every morning, with the day's events) these are written as
// plain HTML: a guide to every place on the list, by kind, with what's on that
// day; the same day's list inside the app's page, for anything that reads it
// without running the script; and the sitemap. See scripts/pages.ts.

import { SOURCES, thanks } from '../core/events';
import { keyEvents, kindWord, type KeyEvent } from '../core/key';
import { getLang, langInfo, LANGS, N, root, t as tr, type Lang } from '../core/i18n';
import { fmtTime, startOfDay } from '../core/time';
import type { Category, Option } from '../core/types';

export const SITE = 'https://dosomethingmadison.com/';
export const GUIDE = 'things-to-do/';
export const NAME = 'Do Something Madison';
/** The pages about looking up (src/site/sky.ts). */
/** The guide's address under es/. */
export const GUIDE_ES = 'que-hacer/';
/** The guide's address under the language's home. */
export const guideAt = (): string => (getLang() === 'es' ? GUIDE_ES : GUIDE);
/** The sky pages: in English at `path`, in Spanish at es/ + `es`. */
export const SKY = [
  { path: 'meteor-showers/', es: 'lluvias-de-estrellas/', name: N('meteor showers') },
  { path: 'northern-lights/', es: 'auroras-boreales/', name: N('northern lights') },
  { path: 'sunsets/', es: 'atardeceres/', name: N('sunsets') },
] as const;
export type SkyLink = (typeof SKY)[number];
/** A sky page's address under the language's home. */
export const skyAt = (x: SkyLink): string => (getLang() === 'es' ? x.es : x.path);

/** The links that tell a search engine where the same page is in each language, given its address under each home. */
export function alternates(paths: Record<Lang, string>): string {
  return [...LANGS.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${SITE}${l.path}${paths[l.code]}" />`), `<link rel="alternate" hreflang="x-default" href="${SITE}${paths.en}" />`].join('\n');
}

/** The same page in the other languages, for its footer: `paths` as for `alternates`, from `depth` folders under the home. */
export function langLinks(paths: Record<Lang, string>, depth: number): string {
  return LANGS.filter((l) => l.code !== getLang()).map((l) => `<a href="${root(depth)}${l.path}${paths[l.code]}" lang="${l.code}" hreflang="${l.code}">${l.name}</a>`).join(' · ');
}

export interface Section { id: string; title: string; line: string; categories: Category[] }

/** Every category in exactly one section: things to do first, then where to eat and drink. */
export const SECTIONS: Section[] = [
  { id: 'outside', title: N('Outside'), line: N('Parks, trails, gardens, views and the lakes.'), categories: ['park', 'trail', 'water', 'garden', 'view'] },
  { id: 'art-and-ideas', title: N('Art & ideas'), line: N('Museums, bookshops, libraries and talks.'), categories: ['museum', 'bookstore', 'library', 'talk'] },
  { id: 'markets', title: N('Markets'), line: N('Farmers, makers and things to eat as you walk.'), categories: ['market'] },
  { id: 'music-and-shows', title: N('Music & shows'), line: N('Whatever’s on a stage.'), categories: ['music', 'show'] },
  { id: 'play', title: N('Play'), line: N('Games, climbing and things to have a go at.'), categories: ['play'] },
  { id: 'something-odd', title: N('Something odd'), line: N('Off the usual list.'), categories: ['oddity'] },
  { id: 'coffee', title: N('Coffee'), line: N('And somewhere to sit.'), categories: ['cafe'] },
  { id: 'food', title: N('Food'), line: N('A snack to a real dinner, and something sweet after.'), categories: ['food', 'treat'] },
  { id: 'drinks', title: N('Drinks'), line: N('Dives to cocktail bars.'), categories: ['bar'] },
];

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Only a web address goes in a link: feeds are not trusted to give one. */
const href = (url: string | undefined) => (url && /^https?:\/\/[^\s"<>]+$/.test(url) ? esc(url) : null);
export const json = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** "Thursday, December 10" ("jueves, 10 de diciembre"), in the city's zone. */
export function dayName(t: number, tz: string): string {
  return new Intl.DateTimeFormat(langInfo().locale, { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' }).format(t);
}

/** "2026-12-10", in the city's zone. */
export function isoDay(t: number, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
}

/** The day's key events, all of them: the page stands for the whole day, not the hour it was built. */
export function dayList(options: Option[], now: number, tz: string): KeyEvent[] {
  return keyEvents(options, startOfDay(now, tz), tz);
}

/** "7 pm" for something to be there at the start of; "11 am–5 pm" for something to drop in on. */
export function hours(k: KeyEvent, tz: string): string {
  return k.option.dropIn || !k.option.when ? `${fmtTime(k.start, tz)}–${fmtTime(k.end, tz)}` : fmtTime(k.start, tz);
}

/** The places in one section, the ones we'd vouch for most first. */
export function inSection(places: Option[], s: Section): Option[] {
  return places
    .filter((p) => s.categories.includes(p.category))
    .sort((a, b) => (b.gem ?? 0.5) - (a.gem ?? 0.5) || a.name.localeCompare(b.name));
}

function eventItem(k: KeyEvent, tz: string): string {
  const o = k.option;
  const link = href(o.url);
  const name = link ? `<a href="${link}" rel="noopener">${esc(o.name)}</a>` : esc(o.name);
  const from = o.source && SOURCES[o.source] && link ? ` <span class="src">(${esc(SOURCES[o.source]!)})</span>` : '';
  return `<li><span class="t">${esc(hours(k, tz))}</span><span class="n">${name}${from}</span><span class="v">${esc(kindWord(k))} · ${esc(o.venue ?? tr(o.hood))}</span></li>`;
}

/** The thanks to the calendars, as HTML. */
function thanksHtml(): string {
  return thanks().map((x) => (typeof x === 'string' ? esc(x) : `<a href="${esc(x.url)}" rel="noopener">${esc(x.name)}</a>`)).join('');
}

function eventList(list: KeyEvent[], tz: string): string {
  return `<ul class="today">\n${list.map((k) => eventItem(k, tz)).join('\n')}\n</ul>`;
}

function placeCard(p: Option): string {
  const link = href(p.url);
  const tags = [p.price === 0 && esc(tr('Free')), p.kids === 2 && esc(tr('Kids love it')), p.setting === 'out' ? esc(tr('Outdoors')) : p.setting === 'in' ? esc(tr('Indoors')) : null, link && `<a href="${link}" rel="noopener">${esc(tr('Website'))}</a>`].filter(Boolean);
  return [
    `<article id="${esc(p.id)}">`,
    `<h3>${esc(p.name)}</h3>`,
    `<p class="what">${esc(p.what)} · ${esc(tr(p.hood))}</p>`,
    `<p>${esc(p.story)}</p>`,
    p.nudge ? `<p class="nudge">${esc(p.nudge)}</p>` : '',
    tags.length ? `<p class="tags">${tags.join(' · ')}</p>` : '',
    `</article>`,
  ].filter(Boolean).join('\n');
}

export const STYLE = `
:root { --bg: #f4efe4; --card: #fffdf7; --ink: #1b2528; --muted: #5b676a; --line: #e0d9c8; --accent: #17605a; --on-accent: #fff;
  --serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif; --sans: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --bg: #0f1516; --card: #182022; --ink: #ece8de; --muted: #9ba7a9; --line: #2a3537; --accent: #84cfc1; --on-accent: #0c1918; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 var(--sans); }
main, header, footer { max-width: 40rem; margin: 0 auto; padding: 0 1.25rem; }
header { padding-top: 1.6rem; }
.kicker { margin: 0; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
.kicker a { color: inherit; text-decoration: none; }
h1, h2, h3 { font-family: var(--serif); line-height: 1.15; }
h1 { font-size: 2.4rem; margin: 0.5rem 0 0.6rem; }
h2 { font-size: 1.6rem; margin: 2.6rem 0 0.2rem; }
h3 { font-size: 1.2rem; margin: 0 0 0.15rem; }
a { color: var(--accent); }
.lede { font-size: 1.1rem; margin: 0 0 1.1rem; }
.go { display: inline-block; padding: 0.7rem 1.2rem; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-weight: 600; text-decoration: none; }
.line { margin: 0 0 1rem; color: var(--muted); }
nav ul { list-style: none; padding: 0; margin: 1.6rem 0 0; display: flex; flex-wrap: wrap; gap: 0.45rem; }
nav a { display: inline-block; padding: 0.3rem 0.8rem; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--ink); text-decoration: none; font-size: 0.92rem; }
.today { list-style: none; padding: 0; margin: 0; border-top: 1px solid var(--line); }
.today li { display: grid; grid-template-columns: 6.6rem 1fr; gap: 0 0.8rem; padding: 0.6rem 0; border-bottom: 1px solid var(--line); }
.today .t { grid-row: span 2; font-weight: 600; color: var(--accent); }
.today .v, .src { color: var(--muted); font-size: 0.92rem; }
article { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 1rem 1.1rem; margin: 0 0 0.8rem; }
article p { margin: 0.5rem 0 0; }
article .what { margin: 0; color: var(--muted); font-size: 0.95rem; }
.nudge { font-style: italic; }
.tags { color: var(--muted); font-size: 0.88rem; }
footer { padding-top: 2rem; padding-bottom: 3rem; color: var(--muted); font-size: 0.85rem; }
.thanks { border-top: 1px solid var(--line); padding-top: 1.2rem; }
.thanks h2 { margin: 0; font: 600 0.78rem var(--sans); letter-spacing: 0.12em; text-transform: uppercase; }
.thanks p { color: var(--ink); font-size: 0.95rem; }
.thanks a { white-space: nowrap; }
`;

/** The guide: every place on the list, by kind, and what's on that day. */
export function guidePage(o: { places: Option[]; events: Option[]; now: number; tz: string; city: string }): string {
  const { places, now, tz, city } = o;
  const day = dayName(now, tz);
  const list = dayList([...places, ...o.events], now, tz);
  const sections = SECTIONS.map((s) => ({ s, items: inSection(places, s) })).filter((x) => x.items.length);
  const url = SITE + langInfo().path + guideAt();
  const n = places.length;
  const title = tr('Things to Do in {city}, WI: {n} Places and What’s On Today', { city, n });
  const description = tr('{n} hand-picked things to do in {city}, Wisconsin: parks and lakes, museums, markets, cafés, restaurants and bars, each with why it’s worth going and what to do there. Plus what’s on {day}.', { n, city, day });
  const named = tr('Things to do in {city}, WI', { city });
  return `<!doctype html>
<html lang="${getLang()}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${url}" />
${alternates({ en: GUIDE, es: GUIDE_ES })}
<link rel="icon" href="${root(1)}icons/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="${root(1)}icons/apple-touch-icon.png" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="${NAME}" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="${esc(named)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${SITE}og.jpg" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="theme-color" content="#f4efe4" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#0f1516" media="(prefers-color-scheme: dark)" />
<script type="application/ld+json">${json({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: named,
    url,
    description,
    inLanguage: getLang(),
    dateModified: isoDay(now, tz),
    about: { '@type': 'City', name: city, containedInPlace: { '@type': 'State', name: 'Wisconsin' } },
    isPartOf: { '@type': 'WebSite', name: NAME, url: SITE },
  })}</script>
<style>${STYLE}</style>
</head>
<body>
<header>
<p class="kicker"><a href="../">Do Something · ${esc(city)}</a></p>
<h1>${esc(tr('Things to do in {city}', { city }))}</h1>
<p class="lede">${esc(tr('{n} places in and around {city}, Wisconsin, that we’d send a friend to, each with why it’s worth going and what to do when you get there. For three ideas that fit the hour, the weather and who’s coming, open the map.', { n, city }))}</p>
<a class="go" href="../">${esc(tr('Three ideas for right now'))}</a>
<nav aria-label="${esc(tr('Kinds of things to do'))}"><ul>
${sections.map(({ s, items }) => `<li><a href="#${s.id}">${esc(tr(s.title))} (${items.length})</a></li>`).join('\n')}
</ul></nav>
</header>
<main>
${list.length ? `<section id="today">\n<h2>${esc(tr('On {day}', { day }))}</h2>\n<p class="line">${esc(tr('The day’s fairs, markets, games, shows and music, from the local calendars.'))}</p>\n${eventList(list, tz)}\n</section>` : ''}
${sections.map(({ s, items }) => `<section id="${s.id}">\n<h2>${esc(tr(s.title))}</h2>\n<p class="line">${esc(tr(s.line))}</p>\n${items.map(placeCard).join('\n')}\n</section>`).join('\n')}
</main>
<footer>
<section class="thanks">
<h2>${esc(tr('With thanks'))}</h2>
<p>${thanksHtml()}</p>
</section>
<p>${esc(tr('The places are written by hand. Hours change, so check before a long trip; the map shows what’s usually open right now. Updated {day}.', { day }))}</p>
<p>${esc(tr('In the sky:'))} ${SKY.map((x) => `<a href="../${skyAt(x)}">${esc(tr(x.name))}</a>`).join(' · ')}</p>
<p><a href="../">Do Something · ${esc(city)}</a> · ${langLinks({ en: GUIDE, es: GUIDE_ES }, 1)}</p>
</footer>
</body>
</html>
`;
}

/** Inside the app's page, for anything that reads it without running the script: what the page is, and the day. */
export function homeStatic(o: { places: Option[]; events: Option[]; now: number; tz: string; city: string }): string {
  const { places, now, tz, city } = o;
  const list = dayList([...places, ...o.events], now, tz);
  const guide = guideAt();
  return `<div class="static">
<h1>${esc(tr('Things to do in {city}, WI, right now', { city }))}</h1>
<p>${esc(tr('Three good ideas for what to do in {city}, picked for the hour, the weather and who’s coming, on a map of the lakes. The map and the picks need JavaScript.', { city }))}</p>
${list.length ? `<h2>${esc(tr('On {day}', { day: dayName(now, tz) }))}</h2>\n${eventList(list, tz)}` : ''}
<p><a href="${guide}">${esc(tr('All {n} things to do in {city}, by kind', { n: places.length, city }))}</a>: ${SECTIONS.map((s) => `<a href="${guide}#${s.id}">${esc(tr(s.title).toLowerCase())}</a>`).join(', ')}.</p>
<p>${esc(tr('In the sky over {city}:', { city }))} ${SKY.map((x) => `<a href="${skyAt(x)}">${esc(tr(x.name))}</a>`).join(', ')}.</p>
<p>${langLinks({ en: '', es: '' }, 0)}</p>
<h2>${esc(tr('With thanks'))}</h2>
<p>${thanksHtml()}</p>
</div>`;
}

/** The words of the app's page (index.html) that a person or a search engine reads before the script runs. */
const SHELL = [
  N('Things to do in Madison, WI right now: three good ideas picked for the hour, the weather and who’s coming, and today’s fairs, markets, games and shows on a map of the lakes.'),
  N('Do Something Madison: things to do in Madison, WI, right now'),
  N('Three good ideas for right now, picked for the hour, the weather and who’s coming, and what’s on today, on a map of the lakes.'),
  N('A model of Madison between Lake Mendota and Lake Monona, with the Capitol in the middle.'),
  N('Things to do in Madison, WI right now: three good ideas for the hour, the weather and who’s coming, and what’s on today.'),
  N('Things to Do in Madison, WI Today · Do Something Madison'),
  N('Drawing the lakes…'),
  N('Looking at the sky…'),
  N('Seeing what’s open…'),
];

/**
 * The app's page (dist/index.html, as Vite wrote it) for the current language, under its home: its words, its
 * addresses, and the files it loads, which stay at the root. English is returned as it is.
 */
export function appShell(html: string): string {
  const info = langInfo();
  if (!info.path) return html;
  let out = html;
  const swap = (from: string, to: string) => {
    if (!out.includes(from)) throw new Error(`appShell: "${from.slice(0, 60)}" not found in index.html`);
    out = out.split(from).join(to);
  };
  for (const en of SHELL) swap(en, esc(tr(en)));
  swap('<html lang="en">', `<html lang="${info.code}">`);
  swap(`<link rel="canonical" href="${SITE}" />`, `<link rel="canonical" href="${SITE}${info.path}" />`);
  swap(`<meta property="og:url" content="${SITE}" />`, `<meta property="og:url" content="${SITE}${info.path}" />\n    <meta property="og:locale" content="${info.locale.replace('-', '_')}" />`);
  swap(`"url":"${SITE}"`, `"url":"${SITE}${info.path}","inLanguage":"${info.code}"`);
  // The files stay where Vite put them, at the root.
  const up = root();
  out = out.replace(/(\s(?:src|href))="(?:\.\/)?(assets\/|icons\/)/g, `$1="${up}$2`);
  return out;
}

/** The app's manifest for a language other than English: its own start page, the same icons. */
export function manifest(base: { description?: string; icons?: { src: string }[] } & Record<string, unknown>): string {
  return `${JSON.stringify({
    ...base,
    ...(base.description ? { description: tr(base.description) } : {}),
    lang: langInfo().locale,
    start_url: './',
    icons: (base.icons ?? []).map((i) => ({ ...i, src: `${root()}${i.src}` })),
  }, null, 2)}\n`;
}

export function sitemap(now: number, tz: string): string {
  const day = isoDay(now, tz);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${SITE}</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq></url>
<url><loc>${SITE}${GUIDE}</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq></url>
${SKY.map((x) => `<url><loc>${SITE}${x.path}</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq></url>\n`).join('')}<url><loc>${SITE}es/</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq></url>
<url><loc>${SITE}es/${GUIDE_ES}</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq></url>
${SKY.map((x) => `<url><loc>${SITE}es/${x.es}</loc><lastmod>${day}</lastmod><changefreq>daily</changefreq></url>\n`).join('')}</urlset>
`;
}
