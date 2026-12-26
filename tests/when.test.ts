import { describe, expect, it } from 'vitest';
import { mayOpen } from '../src/core/robots';
import { dedupe, findVenue } from '../src/core/events';
import { isTip, parseCityCast, type Tip } from '../src/core/sources';
import { akin, hoursIn, whenOnPage } from '../src/core/when';
import { VENUES } from '../src/cities/madison/venues';
import { at, option, TZ } from './helpers';

// City Cast Madison lists what's on without the hour. The hour comes from the organizer's page, or not at all.
// The page fragments are cut down from real ones, December 2026.

const jan8 = { y: 2027, mo: 1, d: 8 };
const on = (html: string, title = 'The Freezing Man', day = jan8) => whenOnPage(html, title, day, TZ);
const ld = (...events: object[]) => events.map((e) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'MusicEvent', name: 'The Freezing Man', ...e })}</script>`).join('');

describe('the hour on an organizer’s page', () => {
  it('reads what the page tells search engines, with the address', () => {
    expect(on(ld({ startDate: '2027-01-08T19:00:00-06:00', endDate: '2027-01-08T21:00:00-06:00', location: { address: { streetAddress: '1 Main St', addressLocality: 'Madison', addressRegion: 'WI', postalCode: '53703' } } })))
      .toEqual({ start: at(2027, 1, 8, 19), end: at(2027, 1, 8, 21), address: '1 Main St, Madison, WI 53703' });
    // UTC, nested in a graph, and no zone at all, which is the city's.
    expect(on(`<script type="application/ld+json">{"@graph":[{"@type":["Event"],"name":"x","startDate":"2027-01-09T01:00:00Z"}]}</script>`)!.start).toBe(at(2027, 1, 8, 19));
    expect(on(ld({ startDate: '2027-01-08T19:00' }))!.start).toBe(at(2027, 1, 8, 19));
    expect(on(ld({ startDate: '2027-01-08T19:00:00-06:00', eventStatus: 'https://schema.org/EventCancelled' }))!.off).toBe(true);
  });

  it('is silent when that is another day, only a day, or two showings', () => {
    expect(on(ld({ startDate: '2027-01-15T19:00:00-06:00' }))).toBeNull();
    expect(on(ld({ startDate: '2027-01-08' }))).toBeNull();
    expect(on(ld({ startDate: '2027-01-08T00:00:00-06:00' }))).toBeNull();
    expect(on(ld({ startDate: '2027-01-08T19:00:00-06:00' }, { startDate: '2027-01-08T21:30:00-06:00' }))).toBeNull();
    expect(on(`${ld({ startDate: '2027-01-08T13:00:00-06:00' })}<p>January 8, 7:00 pm</p>`)).toBeNull();
    expect(on('<script type="application/ld+json">{broken</script>')).toBeNull();
  });

  it('picks ours out of a page of several', () => {
    expect(on(ld({ startDate: '2027-01-08T19:00:00-06:00' }, { name: 'Trivia', startDate: '2027-01-08T17:00:00-06:00' }))!.start).toBe(at(2027, 1, 8, 19));
  });

  it('reads the words when that is all there is: an hour right after the day', () => {
    expect(on('<p>Date Friday, January 8 Time 1:30 p.m. – 2:30 p.m.</p>')).toEqual({ start: at(2027, 1, 8, 13, 30), end: at(2027, 1, 8, 14, 30) });
    expect(on('<p>Event Start Date: 1/8/2027 9:00 AM Event End Date: 1/8/2027 5:00 PM</p>')!.start).toBe(at(2027, 1, 8, 9));
    expect(on('<p>January 8, 7PM – 9PM: Touring Musician</p>')!.start).toBe(at(2027, 1, 8, 19));
    expect(on('<p>Friday, January 8, 9 pm - 1 am</p>')!.end).toBe(at(2027, 1, 9, 1));
  });

  it('takes the show over the doors, and says nothing when there are only doors', () => {
    expect(on('<p>Event Date Friday, January 08 Event Times Doors Open 6:30 pm Event Starts 7:30 pm</p>')!.start).toBe(at(2027, 1, 8, 19, 30));
    expect(on('<p>Friday, January 8, 2027 Seating Begins 6:30 PM · Show 7:00 PM</p>')!.start).toBe(at(2027, 1, 8, 19));
    expect(on('<p>January 8 Doors 7:00 pm. $20.</p>')).toBeNull();
    // Search engines get the doors, readers get the show.
    expect(on(`${ld({ startDate: '2027-01-08T18:30:00-06:00' })}<p>January 8 Doors 6:30 pm Show 7:30 pm</p>`)!.start).toBe(at(2027, 1, 8, 19, 30));
  });

  it('is silent when the hour may belong to something else', () => {
    // The next event's, on a page of many.
    expect(on('<p>January 8 The Freezing Man January 9 at 5:00 pm Bingo</p>')).toBeNull();
    expect(on('<p>January 8 The Freezing Man returns with a new record and a band of old friends. Open mic 6 pm</p>')).toBeNull();
    // Last year's, a range of days, an opening hour, two different answers, the end.
    expect(on('<p>January 8, 2026 at 7 pm</p>')).toBeNull();
    expect(on('<p>January 8-10, 2027 11 am</p>')).toBeNull();
    expect(on('<p>Hours: Mon-Fri 7:45am-4:30pm</p>')).toBeNull();
    expect(on('<p>January 8 at 7 pm</p><p>January 8 at 9:30 pm</p>')).toBeNull();
    expect(on('<p>open from noon January 8 until 12:00 AM</p>')).toBeNull();
    expect(on('<p>Jan 1 to Jan 8, 3:30pm</p>')).toBeNull();
  });

  it('knows an hour from a price, an age or a street number', () => {
    expect(hoursIn('$7, ages 21, 900 University Bay Dr')).toBeNull();
    expect(hoursIn('from 1 to 3 pm')).toEqual({ start: 13 * 60, end: 15 * 60 });
    expect(hoursIn('11 – 1 pm')).toEqual({ start: 11 * 60, end: 13 * 60 });
    expect(hoursIn('12:30 a.m.')).toEqual({ start: 30 });
  });

  it('tells names that share a word that means something', () => {
    expect(akin('Harlem Globetrotters: Rivalry Tour', 'Harlem Globetrotters')).toBe(true);
    expect(akin('Live Music Night', 'Live Music with Sam')).toBe(false);
  });
});

describe('City Cast Madison’s list', () => {
  const page = `<h2 class="x">Thursday, December 31</h2><div><ul>
    <li>🎸 <a href="https://majesticmadison.com/event/granny-shot/" class="u">Granny Shot (Ages 18+)</a> at Majestic Theatre</li>
    <li>😂 <a href="https://comedy.example/tim">TIM DILLON </a>at Comedy on State (thru Jan. 2)</li>
    <li>Submit an event</li></ul></div>
    <h2>Friday, January 8</h2><ul><li>🎨 N<a href="https://abel.example/5?a=1&amp;b=2">o. 5: You Cannot Rest Here</a> at Abel Contemporary</li></ul>`;

  it('takes the day, the name, the place and the link, and works out the year', () => {
    const tips = parseCityCast(page, at(2026, 12, 26, 8), TZ);
    expect(tips).toEqual([
      { title: 'Granny Shot', venue: 'Majestic Theatre', url: 'https://majesticmadison.com/event/granny-shot/', day: { y: 2026, mo: 12, d: 31 }, run: false, tags: ['Ages 18+', 'live music'] },
      { title: 'Tim Dillon', venue: 'Comedy on State', url: 'https://comedy.example/tim', day: { y: 2026, mo: 12, d: 31 }, run: true, tags: ['comedy'] },
      { title: 'No. 5: You Cannot Rest Here', venue: 'Abel Contemporary', url: 'https://abel.example/5?a=1&b=2', day: { y: 2027, mo: 1, d: 8 }, run: false, tags: [] },
    ]);
    // Yesterday's list, still up on New Year's Day.
    expect(parseCityCast(page, at(2027, 1, 1, 8), TZ)[2]!.day.y).toBe(2027);
    expect(parseCityCast('<h1>Not here</h1>', at(2026, 12, 26, 8), TZ)).toEqual([]);
  });
});

describe('what City Cast and another calendar both have', () => {
  const tip = (over: Partial<Tip> = {}): Tip => ({ title: 'Guys on Ice: The Musical', venue: 'Barrymore Theatre', url: 'https://example.org/', day: { y: 2027, mo: 1, d: 8 }, tags: [], run: false, ...over });
  const hall = findVenue('Barrymore Theatre', VENUES)!;
  const show = (d: number, over = {}) => option({ id: `s${d}`, kind: 'event', name: 'Guys on Ice', venue: 'Barrymore Theatre', lat: hall.lat, lng: hall.lng, when: { start: at(2027, 1, d, 19), end: at(2027, 1, d, 21) }, ...over });

  it('is the same thing on the same day at the same place', () => {
    expect(isTip(show(8), tip(), VENUES, TZ)).toBe(true);
    expect(isTip(show(9), tip(), VENUES, TZ)).toBe(false);
    expect(isTip(show(9), tip({ run: true }), VENUES, TZ)).toBe(true);
    expect(isTip(show(7), tip({ run: true }), VENUES, TZ)).toBe(false);
    expect(isTip(show(8, { name: 'Open Mic' }), tip(), VENUES, TZ)).toBe(false);
    expect(isTip(show(8, { lat: hall.lat + 0.02 }), tip(), VENUES, TZ)).toBe(false);
  });

  it('keeps the mark when the copy that carried it goes', () => {
    const [kept, ...rest] = dedupe([show(8, { source: 'isthmus' }), show(8, { source: 'citycast', picked: true })]);
    expect(rest).toEqual([]);
    expect(kept).toMatchObject({ source: 'isthmus', picked: true });
    expect(dedupe([show(8), show(9, { picked: true })])[0]!.picked).toBeUndefined();
  });
});

describe('robots.txt', () => {
  const NAME = 'do-something-madison events fetcher';
  it('lets the longest rule win, and Allow win a tie', () => {
    const r = 'User-agent: *\nDisallow: /events\nAllow: /events/public\nDisallow: /*?\nDisallow: /*.ics$ # exports';
    expect(mayOpen(r, '/events/1', NAME)).toBe(false);
    expect(mayOpen(r, '/events/public/1', NAME)).toBe(true);
    expect(mayOpen(r, '/show?id=1', NAME)).toBe(false);
    expect(mayOpen(r, '/show/1.ics', NAME)).toBe(false);
    expect(mayOpen(r, '/show/1.icsx', NAME)).toBe(true);
    expect(mayOpen('', '/x', NAME)).toBe(true);
    expect(mayOpen('User-agent: *\nDisallow:', '/x', NAME)).toBe(true);
  });
  it('reads rules for everybody split over two groups, and leaves other robots’ rules to them', () => {
    // As on the library platform: a list of small rules, then "nobody", then the search engines that may.
    expect(mayOpen('User-agent: *\nAllow: /core/*.css$\nDisallow: /admin/\n\nUser-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nUser-agent: Bingbot\nAllow: /', '/events/feed/json', NAME)).toBe(false);
    expect(mayOpen('User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nDisallow: /api/', '/events', NAME)).toBe(true);
    expect(mayOpen('User-agent: *\nAllow: /\n\nUser-agent: do-something-madison\nDisallow: /', '/events', NAME)).toBe(false);
  });
});
