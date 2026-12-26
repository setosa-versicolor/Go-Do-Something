import { describe, expect, it } from 'vitest';
import { places } from '../src/cities/madison';
import { CATEGORIES, type Option } from '../src/core/types';
import { dayList, guidePage, homeStatic, hours, inSection, SECTIONS, SKY, sitemap } from '../src/site/pages';
import { auroraPage, darkPlaces, meteorPage, seasonOf, strongest, sunsetPage, type SkyDay } from '../src/site/sky';
import { city } from '../src/cities/madison';
import { offsetMiles } from '../src/core/geo';
import { HOUR } from '../src/core/time';
import { CALENDARS, SOURCES, thanks } from '../src/core/events';
import { at, option, TZ } from './helpers';

// The plain pages a search engine reads, written after each build.

const thu = (h: number, mi = 0) => at(2026, 12, 10, h, mi);
const ev = (id: string, h: number, over: Partial<Option> = {}): Option =>
  option({ id, name: id, kind: 'event', category: 'show', dropIn: false, rules: undefined, minutes: [60, 120], lat: 43.05 + id.length * 0.003, when: { start: thu(h), end: thu(h) + 2 * HOUR }, ...over });

const hockey = ev('hockey', 19, { name: "UW Men's Hockey", what: 'Game at Kohl Center', venue: 'Kohl Center', url: 'https://example.com/hockey', source: 'isthmus' });
const fair = ev('fair', 11, { name: 'Elm Street Fair', category: 'market', setting: 'out', dropIn: true, venue: 'Elm Street', when: { start: thu(11), end: thu(17) } });
const morning = ev('early-talk', 9, { category: 'talk', name: 'Breakfast talk', venue: 'Library' });
const day = (now: number, events: Option[] = [hockey, fair, morning]) => ({ places, events, now, tz: TZ, city: 'Madison' });

describe('the guide to Madison', () => {
  it('puts every kind of place in exactly one section', () => {
    for (const c of CATEGORIES) expect(SECTIONS.filter((s) => s.categories.includes(c))).toHaveLength(1);
    expect(SECTIONS.reduce((n, s) => n + inSection(places, s).length, 0)).toBe(places.length);
  });

  it('lists every place, with what it is, where, and the story', () => {
    const html = guidePage(day(thu(4, 17)));
    const picnic = places.find((p) => p.id === 'picnic-point')!;
    expect(html).toContain('<h1>Things to do in Madison</h1>');
    expect(html).toContain(`<link rel="canonical" href="https://dosomethingmadison.com/things-to-do/" />`);
    expect(html).toContain(`<title>Things to Do in Madison, WI: ${places.length} Places and What’s On Today</title>`);
    for (const p of places) expect(html).toContain(`<article id="${p.id}">`);
    expect(html).toContain(picnic.story);
    expect(html).not.toContain('<script src'); // no script but the structured data
  });

  it('lists the whole day it was built on, with times that do not go stale', () => {
    // Built at 4 am, or at 3 pm on a push: the morning's talk is listed either way.
    for (const built of [thu(4, 17), thu(15)]) {
      const html = guidePage(day(built));
      expect(html).toContain('<h2>On Thursday, December 10</h2>');
      expect(html).toContain('Breakfast talk');
      expect(html).not.toContain('On now');
    }
    expect(dayList([fair, hockey], thu(15), TZ).map((k) => hours(k, TZ))).toEqual(['11 am–5 pm', '7 pm']);
    const html = guidePage(day(thu(4)));
    expect(html).toContain(`<a href="https://example.com/hockey" rel="noopener">UW Men's Hockey</a> <span class="src">(Isthmus)</span>`);
    expect(html).toContain('Hockey · Kohl Center');
  });

  it('leaves the day out when there are no events, and never links what is not a web address', () => {
    expect(guidePage(day(thu(4), []))).not.toContain('id="today"');
    const bad = ev('bad', 20, { name: 'A <b>bold</b> & "quoted" night', url: 'javascript:alert(1)' });
    const html = guidePage(day(thu(4), [bad]));
    expect(html).toContain('A &lt;b&gt;bold&lt;/b&gt; &amp; &quot;quoted&quot; night');
    expect(html).not.toContain('javascript:');
  });
});

describe('the plain copy of the app’s page', () => {
  it('says what the page is, lists the day, and links the guide', () => {
    const html = homeStatic(day(thu(4)));
    expect(html).toContain('<h1>Things to do in Madison, WI, right now</h1>');
    expect(html).toContain("UW Men's Hockey");
    expect(html).toContain(`<a href="things-to-do/">All ${places.length} things to do in Madison, by kind</a>`);
    expect(html).toContain('<a href="things-to-do/#outside">outside</a>');
  });
});

describe('the sitemap', () => {
  it('lists every page, dated in Madison', () => {
    // 8 pm in Madison is already the 11th in UTC.
    const xml = sitemap(thu(20), TZ);
    expect(xml).toContain('<loc>https://dosomethingmadison.com/</loc><lastmod>2026-12-10</lastmod>');
    expect(xml).toContain('<loc>https://dosomethingmadison.com/things-to-do/</loc><lastmod>2026-12-10</lastmod>');
    for (const x of SKY) expect(xml).toContain(`<loc>https://dosomethingmadison.com/${x.path}</loc><lastmod>2026-12-10</lastmod>`);
  });
});

describe('the thanks to the calendars', () => {
  it('names every calendar the events come from, so a new one cannot arrive without its thanks', () => {
    // OpenStreetMap is thanked on its own line, for the map.
    for (const source of Object.keys(SOURCES).filter((s) => s !== 'osm')) expect(CALENDARS.map((c) => c.source)).toContain(source);
    for (const c of CALENDARS) expect(c.url).toMatch(/^https:\/\//);
  });

  it('reads as a sentence, and says thank you', () => {
    const text = thanks().map((x) => (typeof x === 'string' ? x : x.name)).join('');
    expect(text).toBe('Events come from the calendars of Isthmus, UW–Madison, the Madison Children’s Museum, the Aldo Leopold Nature Center, the UW Cinematheque, Madison Parks, Groundswell Conservancy, Willy Street Co-op, Dane Buy Local, Visit Middleton, Madison Public Library, Sun Prairie Public Library and Verona Public Library. Thank you to the people who keep them. We couldn’t do this without you.');
  });

  it('is at the foot of the guide and in the plain copy of the app’s page, with a link to each calendar', () => {
    const guide = guidePage(day(thu(4)));
    const plain = homeStatic(day(thu(4)));
    for (const c of CALENDARS) {
      expect(guide.slice(guide.indexOf('<footer>'))).toContain(`<a href="${c.url}" rel="noopener">`);
      expect(plain).toContain(`<a href="${c.url}" rel="noopener">`);
    }
    expect(guide).toContain('<h2>With thanks</h2>');
  });
});

describe('the sky pages', () => {
  const sky = (now: number, kp: SkyDay['kp'] = null): SkyDay => ({ places, now, tz: TZ, city: 'Madison', center: city.center, centerName: city.centerName, kp });
  const built = thu(4, 17);

  it('gives the next shower and the year of them, with the moon, from the morning it is built', () => {
    const html = meteorPage(sky(built));
    expect(html).toContain('<h1>Meteor showers over Madison</h1>');
    expect(html).toContain('<link rel="canonical" href="https://dosomethingmadison.com/meteor-showers/" />');
    expect(html).toContain('Sunday night, December 13</span>: the Geminids, one of the big three, best from about 9 pm, with little moon');
    // The year from here, in order: the Geminids, then January's Quadrantids.
    const rows = [...html.matchAll(/<tr><td>(\w+)s/g)].map((m) => m[1]);
    expect(rows).toEqual(['Geminid', 'Quadrantid', 'Lyrid', 'Perseid', 'Orionid', 'Leonid']);
    expect(html).toContain('<td>Sunday, January 3</td><td>after midnight</td>');
    expect(html).not.toContain('<script src');
  });

  it('sends people to dark places that are outdoors, out of town and open after dark, and says till when', () => {
    const list = darkPlaces(sky(built), thu(18));
    expect(list.length).toBeGreaterThanOrEqual(3);
    for (const { place, miles, until } of list) {
      expect(place.setting).not.toBe('in');
      expect(miles).toBeGreaterThanOrEqual(4);
      expect(Math.hypot(offsetMiles(city.center, place).east, offsetMiles(city.center, place).north)).toBeCloseTo(miles);
      expect(until).toMatch(/^open (all night|until \d)/);
    }
    // Farthest first; a place open round the clock is open all night, not "until midnight".
    expect(list.map((x) => x.miles)).toEqual([...list.map((x) => x.miles)].sort((a, b) => b - a));
    expect(list.find((x) => x.place.id === 'pope-farm')?.until).toBe('open all night');
    // A conservancy that shuts at 5 is no place for a meteor shower.
    expect(list.map((x) => x.place.id)).not.toContain('edna-taylor');
    expect(meteorPage(sky(built))).toContain('<a href="../things-to-do/#pope-farm">');
  });

  it('reads NOAA’s forecast for the next three days, and says plainly when it could not', () => {
    expect(auroraPage(sky(built))).toContain('The forecast couldn’t be fetched this morning.');
    const quiet = auroraPage(sky(built, [{ t: thu(0), kp: 8 }, { t: thu(21), kp: 3.33 }]));
    // Last night's storm is over: what counts is what's ahead.
    expect(quiet).toContain('Kp 3.3</span> at most, Thursday, December 10, 9 pm to midnight. Quiet.');
    expect(auroraPage(sky(built, [{ t: thu(21), kp: 5.33 }]))).toContain('probably too weak to see from here by eye');
    expect(auroraPage(sky(built, [{ t: thu(21), kp: 7.33 }]))).toContain('Strong enough to reach Madison.');
    expect(strongest([{ t: thu(21) + 80 * HOUR, kp: 9 }], built)).toBeNull();
  });

  it('lists every sunset place, tonight’s time, and the year’s', () => {
    const html = sunsetPage(sky(built));
    for (const p of places.filter((x) => x.best?.includes('sunset'))) expect(html).toContain(`<a href="../things-to-do/#${p.id}">`);
    expect(html).toMatch(/Tonight the sun sets at 4:2\d pm\./);
    expect(html).toContain('Campus, open Apr 15 – Oct 20.'); // the Terrace's chairs are put away for winter
    expect(seasonOf(places.find((p) => p.id === 'picnic-point')!)).toBe('');
    expect(html.match(/<tr><td>[A-Z][a-z]+<\/td>/g)).toHaveLength(12);
    expect(html).toMatch(/The earliest is around December \d+, at 4:2\d pm; the latest around June \d+, at 8:4\d pm\./);
  });

  it('is linked from the guide and the plain copy of the app’s page', () => {
    for (const x of SKY) {
      expect(guidePage(day(thu(4)))).toContain(`<a href="../${x.path}">${x.name}</a>`);
      expect(homeStatic(day(thu(4)))).toContain(`<a href="${x.path}">${x.name}</a>`);
    }
  });
});
