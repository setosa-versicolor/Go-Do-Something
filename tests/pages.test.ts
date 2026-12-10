import { describe, expect, it } from 'vitest';
import { places } from '../src/cities/madison';
import { CATEGORIES, type Option } from '../src/core/types';
import { dayList, guidePage, homeStatic, hours, inSection, SECTIONS, sitemap } from '../src/site/pages';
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
  it('lists both pages, dated in Madison', () => {
    // 8 pm in Madison is already the 11th in UTC.
    const xml = sitemap(thu(20), TZ);
    expect(xml).toContain('<loc>https://dosomethingmadison.com/</loc><lastmod>2026-12-10</lastmod>');
    expect(xml).toContain('<loc>https://dosomethingmadison.com/things-to-do/</loc><lastmod>2026-12-10</lastmod>');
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
    expect(text).toBe('Events come from the calendars of Isthmus, UW–Madison, the Madison Children’s Museum and the Aldo Leopold Nature Center. Thank you to the people who keep them. We couldn’t do this without you.');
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
