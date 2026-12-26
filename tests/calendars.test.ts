import { describe, expect, it } from 'vitest';
import { dedupe, judge, markOneOffs, toOption, type RawEvent } from '../src/core/events';
import { keyEvents } from '../src/core/key';
import { match } from '../src/core/match';
import { parksWords, parseCinematheque, parseDaneBuyLocal, parseLibraryMarket, parseMadisonLibrary, parseParks, parseWilly } from '../src/core/sources';
import { HOUR, MIN } from '../src/core/time';
import type { Option } from '../src/core/types';
import { city, libraries, venues } from '../src/cities/madison';
import { at, option, request, TZ, world } from './helpers';

// The calendars added in December 2026, each against a cut-down piece of the real thing, and the rule that keeps
// what is on every week from crowding out what isn't.

const keep = (r: RawEvent) => toOption(r, venues, city.center);

describe('Madison Public Library', () => {
  const row = (title: string, blurb: string, branch = 'Pinney Library', start = '2027-01-14T16:00:00-06:00', end = '2027-01-14T17:30:00-06:00') => `<div class="add-1-m-bottom views-row">
    <div class="views-field views-field-title"><h2 class="field-content text-xlarge"><a href="/spaces/events/x-1" hreflang="en">${title}</a></h2></div><div class="views-field views-field-field-event-smart-date add-half-m-bottom"><strong class="field-content"><time datetime="${start}" class="datetime">Thu, Jan 14, 4</time>
 - <time datetime="${end}" class="datetime">5:30pm</time>
</strong></div><div class="views-field views-field-field-library-reference"><em class="field-content"><a href="/locations/x" hreflang="en">${branch}</a></em></div><div class="views-field views-field-body add-1-m-bottom add-half-m-top"><span class="field-content"><p>${blurb}</p></span></div></div>`;
  const titles = (html: string) => parseMadisonLibrary(html, libraries).map((e) => e.title);

  it('reads a program with its times, branch and link', () => {
    const [e] = parseMadisonLibrary(row('Sequoya Kids&#039; Chess Club', 'For kids who know the moves.', 'Sequoya Library'), libraries);
    expect(e).toMatchObject({ source: 'mpl', title: "Sequoya Kids' Chess Club", venue: 'Sequoya Library', start: at(2027, 1, 14, 16), end: at(2027, 1, 14, 17, 30), url: 'https://www.madisonpubliclibrary.org/spaces/events/x-1', everyday: true });
    // "Club" is filler on a city-wide calendar. This is the library's own.
    expect(keep(e!)).toMatchObject({ kids: 2, price: 0, category: 'play', everyday: true, what: 'Kids’ program at Sequoya Library' });
  });

  it('says to sign up only when the words say you have to', () => {
    const signs = (blurb: string) => keep(parseMadisonLibrary(row('LEGO Club', blurb), libraries)[0]!)!.signUp ?? false;
    expect(signs('Registration is required.')).toBe(true);
    expect(signs('Please register at the desk.')).toBe(true);
    expect(signs('No registration required, this is a drop-in program.')).toBe(false);
    expect(signs('No need to register online, just come.')).toBe(false);
    expect(signs('Pre-registration is appreciated.')).toBe(false);
  });

  it('places a branch that is not on the venue list', () => {
    const [e] = parseMadisonLibrary(row('Baby Play Date', 'Babies and caregivers.', 'Imagination Center'), libraries);
    expect(keep(e!)).toMatchObject({ venue: 'Imagination Center Library', hood: 'East Side' });
  });

  it("takes what is for children or families, by the program's own words, and leaves the rest", () => {
    expect(titles([
      row('LEGO Club', 'We provide the LEGOs.'), row('Snowy Day Art-Making', 'Bring your little one (5 &amp; under).'), row('Read to a Dog', 'A furry friend.'),
    ].join(''))).toEqual(['LEGO Club', 'Snowy Day Art-Making', 'Read to a Dog']);
    expect(titles([
      row('Adult Knitting Group', 'Share tips.'), row('Pen Pals Writing Group', 'For your novel.'),
      row('All-ages knitting circle', 'Children under 9 must be accompanied by an adult.'),
      row('Book Discussion of The Salt Stones', 'A family of shepherds.'), row('After School: Game Day', 'For youth between 12 and 18 years old.'),
      row('Munch Mobile Lunch Van', 'Free lunch for kids.'), row('Library closed, no storytime today', 'See you soon.'),
    ].join(''))).toEqual([]);
  });

  it('reads nothing from a page that is not the listing', () => {
    expect(parseMadisonLibrary('<html><h1>Permission denied</h1></html>', libraries)).toEqual([]);
  });
});

describe('the Sun Prairie and Verona libraries', () => {
  const e = (over: object) => ({ title: 'LEGO® Club', type: 'lc_event', public: true, url: 'https://l/e', start_date: '2027-01-07 14:00:00', end_date: '2027-01-07 15:30:00', branch: { 82: 'Sun Prairie Public Library' }, room: { 1: 'The Mixer' }, age_group: { 1: 'Children (5 - 8)' }, program_type: { 1: 'Lego' }, registration_enabled: true, description: '<p>Build.</p>', ...over });
  const read = (...list: object[]) => parseLibraryMarket(list, 'spl', TZ, libraries);

  it('reads wall times in the city’s zone, and says when you have to sign up', () => {
    expect(read(e({}))[0]).toMatchObject({ source: 'spl', start: at(2027, 1, 7, 14), end: at(2027, 1, 7, 15, 30), signUp: true });
    expect(keep(read(e({}))[0]!)).toMatchObject({ hood: 'Sun Prairie', kids: 2, signUp: true, everyday: true });
    expect(keep(read(e({ registration_enabled: false }))[0]!)!.signUp).toBeUndefined();
  });

  it('leaves out closings, grown-ups’ programs, screens, exhibits, and what is somewhere else', () => {
    expect(read(
      e({ type: 'lc_closing' }), e({ age_group: { 1: 'Adults' } }), e({ age_group: [] }), e({ room: { 1: 'Virtual' } }), e({ title: 'Virtual Author Talk' }),
      e({ program_type: { 1: 'Exhibit' } }), e({ branch: { 1: 'Off Site' } }), e({ branch: [] }), e({ start_date: null }),
    )).toEqual([]);
    expect(parseLibraryMarket({ error: 1 }, 'spl', TZ, libraries)).toEqual([]);
  });
});

describe('the UW Cinematheque', () => {
  const page = (name: string, desc: string, start: number, place = '') => `<span data-time="${start / 1000}-${start / 1000 + 17940}"></span><script type="application/ld+json">{"@context": "http://schema.org","@type": "Event",
    "name": "${name}", "description":"<p>${desc}</p> "${place}}</script>`;

  it('takes the end from the running time, not the made-up one, and the title out of capitals', () => {
    const [e] = parseCinematheque(page('CAMERON WINTER AT CARNEGIE HALL', 'USA | 2026 | 35mm | 72 min.<br /> Director: Paul Thomas Anderson', at(2027, 1, 21, 19)), 'https://cinema.wisc.edu/events/x/');
    expect(e).toMatchObject({ title: 'Cameron Winter at Carnegie Hall', start: at(2027, 1, 21, 19), end: at(2027, 1, 21, 19) + 72 * MIN, venue: 'UW Vilas Hall' });
    expect(keep(e!)).toMatchObject({ category: 'show', price: 0, kids: 0, what: 'Film at UW Vilas Hall' });
  });

  it('knows the ones at the Chazen, and keeps a three-hour film', () => {
    const [e] = parseCinematheque(page('ALL OF A SUDDEN', 'Japan | 2026 | DCP | 196 min.', at(2027, 1, 22, 19), ',"location":[{"@type":"Place","name":"Chazen Museum of Art"}]'), 'https://cinema.wisc.edu/events/y/');
    expect(keep(e!)).toMatchObject({ venue: 'Chazen Museum of Art', placeId: 'chazen', minutes: [45, 196] });
    expect(parseCinematheque('<html>gone</html>', 'https://cinema.wisc.edu/z')).toEqual([]);
  });
});

describe('Madison Parks', () => {
  const html = `<div class="event-content"><div class="event-header"><h2 class="event-heading">
      <a href="/parks/events/2027-01-22/groove-glide-door-creek">Groove &amp; Glide | Door Creek</a></h2></div>
    <time class="start-date" datetime="2027-01-22T18:00:00-06:00"></time> <time class="end-date" datetime="2027-01-22T20:00:00-06:00"></time>
    <address><div class="address-location-name"> <strong>Door Creek Park</strong></div><span >7035 Littlemore Drive</span></address></div>
    <div class="event-content"><h2 class="event-heading"><a href="/parks/events/2027-01-16/candlelight-hike">Candlelight Hike | Edna Taylor Conservation Park </a></h2>
    <time class="start-date" datetime="2027-01-16T16:30:00-06:00"></time><strong>Multiple Locations</strong></div>`;

  it('reads the time, the park and its address, and finds the park in the title when that is the only place it is', () => {
    const events = parseParks(html, 'Madison, WI');
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ title: 'Groove & Glide: Door Creek', start: at(2027, 1, 22, 18), end: at(2027, 1, 22, 20), venue: 'Door Creek Park', address: '7035 Littlemore Drive, Madison, WI' });
    expect(keep(events[1]!)).toMatchObject({ name: 'Candlelight Hike', placeId: 'edna-taylor', setting: 'out' });
  });

  it('takes the words from the event’s own page, and does not read "may be canceled" as canceled', () => {
    const words = parksWords('<div class="field-cost-multi string"><div>Free</div></div><h2 class="visually-hidden">Event Description</h2><p>Ice skating under the stars with music. No registration is needed.</p><p>This event may be canceled or rescheduled.</p>');
    expect(words).toBe('Ice skating under the stars with music. No registration is needed. This event may be canceled or rescheduled. Free.');
    const skate = { ...parseParks(html, 'Madison, WI')[0]!, description: words };
    expect(keep(skate)).toMatchObject({ category: 'trail', setting: 'out', price: 0 });
    expect(keep(skate)!.signUp).toBeUndefined();
    expect(judge({ ...skate, description: 'This event has been canceled.' }, venues, city.center)).toEqual({ dropped: 'sold out or cancelled' });
  });
});

describe('the co-op and Dane Buy Local', () => {
  const tribe = (title: string, venue: object, over: object = {}) => ({ title, url: `https://t/${title}`, description: '', all_day: false, utc_start_date: '2027-01-12 23:30:00', utc_end_date: '2027-01-13 01:30:00', venue, categories: [], ...over });
  const aubergine = { venue: 'Aubergine', address: '1226 Williamson St.', city: 'Madison', stateprovince: 'WI', zip: '53703' };

  it('keeps the cooking classes, with their price and that you book, and not the board meeting', () => {
    const events = parseWilly({ events: [
      tribe('Winter Warmers', aubergine, { categories: [{ name: 'Cooking Class' }], cost: '&#x24;30.00 – &#x24;40.00', description: '<p>Stews. Recipes contain: wheat. Refund Policy: registrations for events canceled by the co-op are refunded.</p>' }),
      tribe('Sprouts: Super Soups', aubergine, { categories: [{ name: 'Kids Cooking Classes' }], cost: '&#x24;15.00' }),
      tribe('Board of Directors', aubergine, { categories: [{ name: 'Board' }] }),
    ] });
    expect(events.map((e) => e.title)).toEqual(['Winter Warmers', 'Sprouts: Super Soups']);
    expect(events[0]!.address).toBe('1226 Williamson St., Madison, WI 53703');
    expect(keep(events[0]!)).toMatchObject({ what: 'Cooking class at Aubergine', price: 2, kids: 0, signUp: true, everyday: true, story: 'Stews.' });
    expect(keep(events[1]!)).toMatchObject({ what: 'Kids’ cooking class at Aubergine', price: 1, kids: 2 });
  });

  it("takes the business's name out of the title, and leaves other colons alone", () => {
    const titled = (title: string, venue: string) => parseDaneBuyLocal({ events: [tribe(title, { ...aubergine, venue })] })[0]!.title;
    expect(titled('Doug White Quintet: Cafe CODA', 'Cafe Coda')).toBe('Doug White Quintet');
    expect(titled('Nerd Nite @ Garver Feed Mill', 'Garver Feed Mill')).toBe('Nerd Nite');
    expect(titled('Working Draft Beer Company: Lego Night', 'Working Draft Beer Company')).toBe('Lego Night');
    expect(titled('Sauna Session: A Winter Residency', 'San Damiano Park')).toBe('Sauna Session: A Winter Residency');
  });

  it('takes one night on two calendars for one, half an hour apart, and two showings for two', () => {
    const disco = (name: string, source: string, h: number, mi = 0): Option => option({ id: name + h, name, source, kind: 'event', when: { start: at(2026, 12, 31, h, mi), end: at(2026, 12, 31, 23, 59) } });
    expect(dedupe([disco('Gimme Gimme Disco DJs', 'isthmus', 21, 30), disco("New Year's Eve w/ Gimme Gimme Disco", 'middleton', 21)]).map((o) => o.source)).toEqual(['isthmus']);
    expect(dedupe([disco('Winter Restaurant Tasting', 'isthmus', 18), disco('Nerd Nite', 'middleton', 18, 30)])).toHaveLength(2);
    expect(dedupe([disco('Cameron Winter at Carnegie Hall', 'cinematheque', 19), disco('Cameron Winter at Carnegie Hall', 'cinematheque', 21)])).toHaveLength(2);
  });
});

describe('what is on every week', () => {
  const day = (h: number) => at(2027, 1, 12, h);
  let spot = 0;
  const ev = (id: string, h: number, over: Partial<Option> = {}): Option =>
    option({ id, name: id, kind: 'event', category: 'music', dropIn: false, rules: undefined, minutes: [45, 60], lat: 43.05 + (spot++ % 97) * 0.002, when: { start: day(h), end: day(h) + HOUR }, ...over });
  const story = (id: string, h: number, over: Partial<Option> = {}) => ev(id, h, { category: 'play', kids: 2, moods: { kids: 1 }, everyday: true, ...over });
  const bands = (n: number) => Array.from({ length: n }, (_, i) => ev(`band${i}`, 19, { atBar: true }));
  const stories = Array.from({ length: 9 }, (_, i) => story(`story${i}`, 10));

  it('never takes a key event’s seat, however plain the thing that has it', () => {
    const ids = keyEvents([...stories, ...bands(8)], day(8), TZ).map((k) => k.option.id);
    expect(ids.filter((id) => id.startsWith('band'))).toHaveLength(8);
  });

  it('fills the seats left over, three of a kind at most, so a quiet day is not a wall of storytimes', () => {
    const list = keyEvents([...stories, ...bands(2)], day(8), TZ);
    expect(list.filter((k) => k.option.everyday)).toHaveLength(3);
    expect(list).toHaveLength(5);
  });

  it('offers a children’s one when children are coming, and not otherwise', () => {
    const w = world({ options: [story('storytime', 10)] });
    const alone = match(request(day(10) - 20 * MIN, ''), w);
    expect(alone.picks).toEqual([]);
    expect(alone.debug.rejected).toMatchObject([{ id: 'storytime', gate: 'forkids' }]);
    expect(match(request(day(10) - 20 * MIN, 'kids'), w).picks.map((p) => p.option.id)).toEqual(['storytime']);
    // A cooking class for grown-ups is everyone's.
    expect(match(request(day(10) - 20 * MIN, ''), world({ options: [story('class', 10, { kids: 0, moods: { learn: 1 } })] })).picks).toHaveLength(1);
  });

  it('is never "for one day only", and two at one library at the same hour are two', () => {
    const a = story('Toddler Time', 10, { source: 'vpl', lat: 43, lng: -89.5, venue: 'V' }), b = story('LEGO Club', 10, { source: 'vpl', lat: 43, lng: -89.5, venue: 'V' });
    expect(dedupe([a, b])).toHaveLength(2);
    const listing = { source: 'vpl', title: 'Toddler Time', description: '', start: day(10), venue: 'V', url: '' };
    expect(markOneOffs([a], [listing])[0]!.oneOff).toBeUndefined();
    expect(markOneOffs([{ ...a, everyday: undefined }], [listing])[0]!.oneOff).toBe(true);
  });
});
