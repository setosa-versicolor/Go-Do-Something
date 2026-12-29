import { describe, expect, it } from 'vitest';
import { clean, dedupe, findVenue, judge, loadEvents, markOneOffs, parseIsthmusTitle, STALE_AFTER, toOption, type RawEvent } from '../src/core/events';
import { parseIsthmus, parseTribe, parseUw } from '../src/core/sources';
import { fmtTime, HOUR } from '../src/core/time';
import { city, shape, venues } from '../src/cities/madison';
import { offsetMiles } from '../src/core/geo';
import { drawnAt, stopAt } from '../src/ui/scene-street';
import { at, TZ } from './helpers';

const raw = (over: Partial<RawEvent>): RawEvent => ({
  source: 'test', title: 'Doug White Quartet', description: 'Jazz. Free.', start: at(2026, 11, 12, 19), venue: 'Cafe Coda', url: 'https://example.org/e', ...over,
});

describe('event listings', () => {
  it('parses Isthmus titles as Madison wall time', () => {
    const e = parseIsthmusTitle('Salsa Dance - Nov 10, 2026 7:30 PM - 10:30 PM @ Cafe Coda', TZ)!;
    expect(e).toMatchObject({ title: 'Salsa Dance', venue: 'Cafe Coda', start: at(2026, 11, 10, 19, 30), end: at(2026, 11, 10, 22, 30) });
    // Summer listings land in daylight time, not a fixed offset.
    expect(parseIsthmusTitle('X - Jul 4, 2026 12:00 PM @ Y', TZ)!.start).toBe(Date.UTC(2026, 6, 4, 17));
    // No end time given, a title containing dashes, an end past midnight.
    expect(parseIsthmusTitle('A - B - Nov 11, 2026 5:45 PM @ Movin&apos; Shoes', TZ)).toMatchObject({ title: 'A - B', end: undefined, venue: "Movin' Shoes" });
    const late = parseIsthmusTitle('DJ Night - Nov 13, 2026 10:00 PM - 1:00 AM @ Mickey\'s Tavern', TZ)!;
    expect(fmtTime(late.end!, TZ)).toBe('1 am');
    expect(late.end! - late.start).toBe(3 * HOUR);
    expect(parseIsthmusTitle('Not an event title', TZ)).toBeNull();
  });

  it('keeps a real show at a venue we know', () => {
    const o = toOption(raw({}), venues, city.center)!;
    expect(o).toMatchObject({ kind: 'event', category: 'music', what: 'Live music at Cafe Coda', price: 0, dropIn: false, hood: 'Willy Street' });
    expect(o.when!.end - o.when!.start).toBe(2 * HOUR); // assumed length when none is given
  });

  it('marks an event held in a bar or a restaurant, and not one in a theatre', () => {
    expect(toOption(raw({ venue: 'Harmony Bar and Grill' }), venues, city.center)!.atBar).toBe(true);
    expect(toOption(raw({ title: 'Gaslight', description: 'A play.', venue: 'Overture Center-Playhouse' }), venues, city.center)!.atBar).toBeUndefined();
  });

  it('lets you turn up late to an open mic, a DJ night or a band in a bar, but not a concert', () => {
    const mic = toOption(raw({ title: 'Open Mic', description: '', venue: "Mickey's Tavern", start: at(2026, 11, 15, 22), end: at(2026, 11, 16, 0) }), venues, city.center)!;
    expect(mic).toMatchObject({ what: "Open mic at Mickey's Tavern", dropIn: true });
    expect(toOption(raw({ title: 'DJ Night', description: '', venue: 'Cafe Coda' }), venues, city.center)!.dropIn).toBe(true);
    // Mickey's is a bar: the trio plays to whoever walks in.
    expect(toOption(raw({ venue: "Mickey's Tavern" }), venues, city.center)!.dropIn).toBe(true);
    // Cafe Coda is a listening room; the Sylvee a hall. Be there at the start.
    expect(toOption(raw({}), venues, city.center)!.dropIn).toBe(false);
    expect(toOption(raw({ title: 'Big Touring Band', venue: 'The Sylvee' }), venues, city.center)!.dropIn).toBe(false);
  });

  it('knows an outdoor event from its venue or its own words, and is not fooled by a title', () => {
    const july = at(2026, 7, 8, 19);
    const out = (over: Partial<RawEvent>) => toOption(raw({ start: july, ...over }), venues, city.center)!;
    // A concert on the square: outdoors because of where it is, and an answer to "outside" as well as to music.
    expect(out({ title: 'Wisconsin Chamber Orchestra', description: 'Concerts on the Square.', venue: 'Capitol Square' })).toMatchObject({ setting: 'out', category: 'music', moods: { lively: 1, nature: 0.6 } });
    // Says so itself, at a venue that is otherwise indoors.
    expect(out({ description: 'Jazz on the patio. Outdoor show, weather permitting.' }).setting).toBe('out');
    expect(out({ title: 'Willy Street Fair', description: 'Music, food and a parade.', venue: 'James Madison Park' })).toMatchObject({ setting: 'out', category: 'market', gem: 0.6 });
    // The Terrace is outside in July and inside in November.
    expect(out({ title: 'Open Mic', description: '', venue: 'UW Memorial Union-Terrace' }).setting).toBe('out');
    expect(toOption(raw({ title: 'Open Mic', description: '', venue: 'UW Memorial Union-Terrace' }), venues, city.center)!.setting).toBe('in');
    // In November a park's listing is as likely in the pavilion: it has to say it's outside. The winter farmers' market says the opposite.
    expect(toOption(raw({ title: 'Tenney Winter Art Market', description: '20 artists.', venue: 'Tenney Park' }), venues, city.center)!.setting).toBe('in');
    expect(toOption(raw({ title: 'Candlelight Ski', description: 'Snowshoe or ski the lit trail.', venue: 'Elver Park' }), venues, city.center)!.setting).toBe('out');
    expect(out({ title: "Dane County Farmers' Market", description: 'Indoor market.', venue: 'Capitol Square' }).setting).toBe('in');
    expect(out({ title: 'The Bird and the Worm', description: 'Art reception.', venue: 'Cafe Coda' }).setting).toBe('in');
    // An outing or a parade is a kind of event in its own right, and outdoors by nature.
    expect(out({ title: 'Nature Walk', description: 'Meet at the shelter.', venue: 'Hoyt Park' })).toMatchObject({ what: 'Outing at Hoyt Park', category: 'trail', setting: 'out', moods: { nature: 1 } });
    // As the feed really lists it, with no mention of film: the Cinematheque shows films, so it's a film.
    expect(out({ title: 'Paramount on Parade', description: '1930, 102 min.', venue: 'UW Cinematheque' })).toMatchObject({ setting: 'in', category: 'show' });
    // A film called "Paramount on Parade" is a film, indoors.
    expect(out({ title: 'Paramount on Parade', description: 'A 1930 film revue.', venue: 'UW Cinematheque' })).toMatchObject({ setting: 'in', category: 'show' });
    // Nothing said, an indoor venue: indoors.
    expect(out({})).toMatchObject({ setting: 'in', moods: { lively: 1, date: 0.6 } });
  });

  it('knows a family event when the listing says so, and not when it is only about children', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center)!;
    // A children's musician playing a family show in a bar: for kids, bar or not.
    expect(o({ title: 'David Landau', description: 'Family concert for kids of all ages.', venue: 'Harmony Bar and Grill' })).toMatchObject({ kids: 2, moods: { kids: 1 } });
    expect(o({ description: 'Jazz. All ages welcome.', venue: "Mickey's Tavern" }).kids).toBe(2);
    expect(o({ description: 'Jazz. All ages.', venue: "Mickey's Tavern" }).kids).toBe(1);
    // A bar that says nothing is not for kids; a listening room is fine with them.
    expect(o({ venue: "Mickey's Tavern" }).kids).toBe(0);
    expect(o({}).kids).toBe(1);
    // A film about street kids is not a kids' film. Nor is anything that says 21+.
    expect(o({ title: 'City of God', description: 'Film. Two kids grow up in the favelas of Rio.', venue: 'Union South' })).toMatchObject({ kids: 1 });
    expect(o({ title: 'City of God', description: 'Film. Two kids grow up in the favelas of Rio.', venue: 'Union South' }).moods.kids).toBeUndefined();
    expect(o({ description: 'Jazz and burlesque. 21+.' }).kids).toBe(0);
    expect(o({ description: 'Family show early; 21 and over after 8 pm.' }).kids).toBe(0);
  });

  it('marks what is on once and only once', () => {
    const day = (d: number, title = 'Jake Blount', venue = 'Cafe Coda') => raw({ title, venue, description: 'Folk.', start: at(2026, 11, d, 19) });
    // Published: the 17th. The calendars also show a play running three nights and a jam that comes round again next week.
    const listings = [day(17), day(17, 'Newsies'), day(18, 'Newsies'), day(19, 'Newsies'), day(17, 'Bluegrass Jam'), day(24, 'Bluegrass Jam')];
    const options = [day(17), day(17, 'Newsies'), day(17, 'Bluegrass Jam')].map((r) => toOption(r, venues, city.center)!);
    expect(markOneOffs(options, listings).map((o) => [o.name, Boolean(o.oneOff)])).toEqual([['Jake Blount', true], ['Newsies', false], ['Bluegrass Jam', false]]);
  });

  it('drops filler, unknown venues, sold-out shows, and things it cannot classify', () => {
    expect(toOption(raw({ title: 'Intro to Pottery Workshop' }), venues, city.center)).toBeNull();
    expect(toOption(raw({ title: 'Trivia Night', venue: "Mickey's Tavern" }), venues, city.center)).toBeNull();
    expect(toOption(raw({ venue: 'Somebody\'s Basement' }), venues, city.center)).toBeNull();
    expect(toOption(raw({ title: 'SOLD OUT: Big Band' }), venues, city.center)).toBeNull();
    expect(toOption(raw({ title: 'Quarterly Gathering', description: '', venue: 'Madison Public Market' }), venues, city.center)).toBeNull();
    expect(toOption(raw({ title: 'Art Exhibition', description: 'paintings', end: at(2026, 11, 13, 19) }), venues, city.center)).toBeNull();
  });

  it('labels by what the listing says, else by what the venue does', () => {
    expect(toOption(raw({ title: 'The Mic on State', description: '$5.', venue: 'Comedy on State' }), venues, city.center)).toMatchObject({ what: 'Show at Comedy on State', kids: 0, price: 1 });
    expect(toOption(raw({ title: 'Our Land', description: 'MMoCA Cinema screening.', venue: 'Madison Museum of Contemporary Art' }), venues, city.center)).toMatchObject({ category: 'show', what: 'Film at Madison Museum of Contemporary Art', placeId: 'mmoca' });
    expect(toOption(raw({ title: 'A Poet', description: 'Poetry reading. $45', venue: "A Room of One's Own" }), venues, city.center)).toMatchObject({ category: 'talk', price: 3 });
  });

  it('calls a social dance something you do, with move, and does not drop it for its "club" or its "practice"', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center);
    // The swing club's weekly night, and the tango lesson/practice before the open dance, are the dance itself.
    expect(o({ title: 'Madison West Coast Swing Club', description: 'Lesson 6:15 pm, open dance, 7-9 pm Tuesdays. $10.', venue: 'Dancesport' })).toMatchObject({ category: 'play', what: 'Social dance at Dancesport', dropIn: true, moods: { move: 1 } });
    expect(o({ title: 'Tango Tuesday', description: 'Lessons/practice 7 pm, open dance 8:30-10:30 pm Tuesdays.' })).toMatchObject({ category: 'play', moods: { move: 1, date: 0.6 } });
    // The old folk forms are odd as well: few would have thought of a contra dance or a polka night.
    expect(o({ title: 'Madison Contra Dance', description: '7:30-9:30 pm Tuesdays. Donations.', venue: 'Wil-Mar Center' })).toMatchObject({ category: 'play', what: 'Folk dance at Wil-Mar Center', moods: { move: 1, odd: 0.6 } });
    expect(o({ title: 'Four Lakes Polka Club', description: 'Dance lesson 6:30 pm, open dance with a live band 7 pm.', venue: 'The Bur Oak' })).toMatchObject({ category: 'play', moods: { move: 1, odd: 0.6 } });
    expect(o({ title: 'Salsa Dance', description: '$10.' })!.moods.odd).toBeUndefined();
    // Near misses: a dance performance is a show to watch; a dance form in a show's name doesn't make it a social dance;
    // a club that isn't a dance is still filler, and so is a dance class.
    expect(o({ title: 'UW Dance Department', description: 'Annual faculty concert.', venue: 'UW Lathrop Hall-H\'Doubler Performance Space' })).toMatchObject({ category: 'show' });
    expect(o({ title: 'Tango Fire', description: 'Argentina\'s touring tango show.', venue: 'Overture Center-Capitol Theater' })).toMatchObject({ category: 'show' });
    expect(o({ title: 'Madison Area Run Club', description: 'Weekly social run.' })).toBeNull();
    expect(o({ title: 'Ballroom Dance Class', description: 'Six-week course, register online.' })).toBeNull();
  });

  it('gives a drink to what you drop in on at a bar, and not to a concert hall or a bar that is only the venue', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center)!;
    // A blues band in a corner bar, an open mic in a tavern: a drink is part of it.
    expect(o({ title: 'Cash Box Kings', description: 'Blues.', venue: 'Crystal Corner Bar', end: at(2026, 11, 12, 22) }).moods.drink).toBe(0.6);
    expect(o({ title: 'Open Mic', description: '', venue: "Mickey's Tavern" }).moods.drink).toBe(0.6);
    // A listening room isn't a bar, and a short set at a bar isn't a night there.
    expect(o({}).moods.drink).toBeUndefined();
    expect(o({ venue: "Mickey's Tavern", end: at(2026, 11, 12, 20) }).moods.drink).toBeUndefined();
  });

  it('hears classical music as seated and quiet, not lively, and does not mistake a jazz quartet for it', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center)!;
    const recital = o({ title: 'Conor Nelson', description: 'UW Mead Witter School of Music Faculty Artist Series. $20.', venue: 'UW Hamel Music Center-Collins Recital Hall' });
    expect(recital).toMatchObject({ category: 'music', what: expect.stringMatching(/^Classical concert/), dropIn: false, moods: { date: 0.6, cozy: 0.6, think: 0.6 } });
    expect(recital.moods.lively).toBeUndefined();
    expect(o({ title: 'Wisconsin Chamber Orchestra', description: 'A holiday program with strings.', venue: 'Orpheum Theater' }).moods.lively).toBeUndefined();
    // Near miss: a quartet in a bar is a jazz band, lively as ever.
    expect(o({ title: 'Ben Dameron Quartet', description: 'Standards/originals. Free.', venue: 'Cafe Coda' })).toMatchObject({ what: 'Live music at Cafe Coda', moods: { lively: 1 } });
  });

  it('hears gentle music as gentle: strings, an acoustic set, a piano at dinner, but not a piano bar or a rock band', () => {
    const o = (title: string, description: string, venue: string) => toOption(raw({ title, description, venue }), venues, city.center)!;
    for (const title of ['A String Trio Evening', 'Candlelight Concert: Vivaldi', 'Holiday String Concert']) {
      expect(o(title, '', 'Cafe Coda'), title).toMatchObject({ what: 'Classical concert at Cafe Coda', moods: { cozy: 0.6 } });
    }
    const gentle = { lively: 0.6, cozy: 0.6, date: 0.6 };
    expect(o('Jane Doe', 'Acoustic. Free.', 'Cafe Coda').moods).toMatchObject(gentle);
    expect(o('Borris', 'Piano, 6 pm Wednesdays.', 'Zafferano Ristorante, Fitchburg').moods).toMatchObject(gentle);
    // Near misses: a piano bar, a rock band that also plays acoustic sets, and any other band.
    expect(o('Jim Ripp', 'Piano.', 'Ivory Room').moods).toMatchObject({ lively: 1 });
    expect(o('The Loud Ones', 'Rock band, with an acoustic opener.', 'Cafe Coda').moods).toMatchObject({ lively: 1 });
    expect(o('Ben Dameron Quartet', 'Standards/originals. Free.', 'Cafe Coda').moods.cozy).toBeUndefined();
  });

  it('does not call an open mic a date, though a band still can be', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center)!;
    expect(o({ title: 'Open Mic', description: '10 pm Sundays. Free.', venue: "Mickey's Tavern", start: at(2026, 11, 15, 22), end: at(2026, 11, 16, 0) }).moods.date).toBeUndefined();
    // Near miss: a band at a club keeps its date.
    expect(o({}).moods.date).toBe(0.6);
  });

  it('calls a dinner or a brunch put on as the event a meal out, by its title, with drink only when the wine is part of it', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center)!;
    expect(o({ title: "New Year's Eve Dinner", description: 'A three-course prix fixe. Optional wine pairing.', venue: 'The Edgewater' }))
      .toMatchObject({ category: 'food', what: 'Dinner at The Edgewater', dropIn: false, moods: { eat: 1, date: 0.6, drink: 0.6 } });
    // The Frosty Feast's carollers and a jazz brunch's trio come with the meal: it is still a meal, not a show or a band.
    expect(o({ title: 'Frosty Feast', description: 'Music by the Wisconsin Singers, three-course dinner, song and dance. $60.', venue: 'UW Memorial Union' })).toMatchObject({ category: 'food', moods: { eat: 1 } });
    const brunch = o({ title: "New Year's Day Brunch", description: 'A brunch with soulful jazz. Book now.', venue: 'The Edgewater Hotel' });
    expect(brunch).toMatchObject({ category: 'food', what: 'Brunch at The Edgewater Hotel' });
    expect(brunch.moods.drink).toBeUndefined();
    // Near miss: a show whose blurb mentions dinner in passing is still a show.
    expect(o({ title: 'Monkey Business Institute', description: 'Improv. Dinner available from the kitchen.', venue: 'Cafe Coda' })).toMatchObject({ category: 'show' });
  });

  it('lets you turn up to a bluegrass jam or a song circle when you like, as something few would think of, not a date', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center)!;
    for (const title of ['The Southern Wisconsin Bluegrass Music Association (SWBMA) Jam', 'Madison Song Circle', 'Wild Hog in the Woods Hootenanny', 'Sea Shanty Sing', 'Slow Irish Session']) {
      const jam = o({ title, description: 'Bring an instrument. Donations.', venue: 'Goodman Community Center' });
      expect(jam, title).toMatchObject({ category: 'music', dropIn: true, moods: { lively: 1, odd: 0.6 } });
      expect(jam.moods.date, title).toBeUndefined();
    }
    // Near misses: a jazz jam is a band to sit with, and a bluegrass band is a band.
    expect(o({ title: 'Django Jazz Jam', description: 'Gypsy jazz.', venue: 'Goodman Community Center' }).moods.odd).toBeUndefined();
    expect(o({ title: 'Soggy Prairie', description: 'Bluegrass. Free.', venue: 'Goodman Community Center' })).toMatchObject({ dropIn: false, moods: { date: 0.6 } });
  });

  it('calls a film something to think about, and only a documentary something to learn from', () => {
    const film = (description: string) => toOption(raw({ title: 'WUD Film Presents: Autumn Sonata', description, venue: 'Union South' }), venues, city.center)!.moods;
    expect(film('Free.')).toEqual({ date: 0.6, cozy: 0.6, think: 0.6 });
    expect(film('A documentary screening about the gold standard.')).toMatchObject({ think: 0.6, learn: 0.6 });
  });

  it('does not drop an in-person lecture for its Zoom option, and still drops what is online', () => {
    const v = (over: Partial<RawEvent>) => judge(raw(over), venues, city.center);
    // An in-person lecture with a Zoom option is not an online event.
    expect(v({ title: 'Insurgency in the Sahel', description: 'Lecture by Matt Turner, Room 206. RSVP for Zoom option.', venue: 'UW Ingraham Hall' })).toHaveProperty('option');
    // Near miss: a listing that is online is still dropped.
    expect(v({ title: 'Insurgency in the Sahel', description: 'Lecture, on Zoom.', venue: 'UW Ingraham Hall' })).toEqual({ dropped: 'filler' });
    // Near miss: a Zoom meeting is still a meeting.
    expect(v({ title: 'Board Meeting', description: 'RSVP for Zoom option.', venue: 'UW Ingraham Hall' })).toEqual({ dropped: 'filler' });
  });

  it('knows a kind of thing by the other words listings use for it', () => {
    const o = (over: Partial<RawEvent>) => toOption(raw(over), venues, city.center);
    expect(o({ title: 'UW Blue Note Ensemble', description: 'Free.', venue: 'UW Memorial Union - Der Rathskeller' })).toMatchObject({ category: 'music' });
    expect(o({ title: 'Syntopia', description: 'Fashion show hosted by The Vault, 1 & 3 pm. Free.', venue: 'UW Discovery Building' })).toMatchObject({ category: 'show' });
    expect(o({ title: 'Uncle Eddie & Friends reception', description: 'Works by 14 local artists.', venue: 'Madison Enterprise Center-Common Wealth Gallery' })).toMatchObject({ category: 'museum', what: expect.stringMatching(/^Art opening/), dropIn: true });
    expect(o({ title: 'Bird & Nature Adventure', description: 'All-ages outing with Friends of Urban Nature.', venue: 'Tenney Park' })).toMatchObject({ category: 'trail', setting: 'out' });
    // Near miss: a concert with a reception after is still a concert.
    expect(o({ title: 'Wisconsin Baroque Ensemble', description: 'Chamber music. Reception follows.', venue: 'Cafe Coda' })).toMatchObject({ category: 'music' });
  });

  it("judges a film's filler on its title, not its plot, and still drops a meeting or a staff screening", () => {
    const v = (title: string, description: string, tags?: string[]) => judge(raw({ title, description, venue: 'Union South', tags }), venues, city.center);
    const plot = 'South Korea | 132 min | R | "Greed and class discrimination threaten the Park family."';
    expect(v('WUD Film Presents: Parasite (2019)', plot, ['film'])).toHaveProperty('option');
    // Near misses: filler in the title still counts, so does a screening for staff only, and without the calendar's "film" the blurb is read whole.
    expect(v('WUD Film Committee Weekly Meeting', 'Students who love movies.', ['film'])).toEqual({ dropped: 'filler' });
    expect(v('Coded Bias documentary screening for IT staff', 'A film about bias.', ['film'])).toEqual({ dropped: 'filler' });
    expect(v('Parasite', plot)).toEqual({ dropped: 'filler' });
  });

  it('does not call a show put on for children a date, and leaves a show for grown-ups alone', () => {
    const o = (title: string, description: string) => toOption(raw({ title, description, venue: 'Overture Center-Capitol Theater' }), venues, city.center)!;
    const kidsShow = o('The Pigeon Gets A Big Time Holiday Extravaganza!', "Children's Theater of Madison musical based on Mo Willems characters.");
    expect(kidsShow).toMatchObject({ kids: 2, moods: { kids: 1 } });
    expect(kidsShow.moods.date).toBeUndefined();
    expect(o('Gaslight', 'A thriller. Theater.').moods.date).toBe(0.6);
  });

  it('knows the in-town halls and coffeehouses added from the venues report', () => {
    expect(findVenue("Mother Fool's Coffeehouse", venues)?.hood).toBe('Willy Street');
    expect(findVenue('Forward Club', venues)?.hood).toBe('Tenney-Lapham');
    // Near miss: churches and schools stay out, by the standing rule in venues.ts.
    expect(findVenue('East High School', venues)).toBeUndefined();
  });

  it('does not call a film rated R fine for children, and leaves a PG one alone', () => {
    const film = (rating: string) => toOption(raw({ title: 'WUD Film Presents: A Film', description: `USA | 122 min | ${rating} | Dir: Someone`, venue: 'Union South', tags: ['film'] }), venues, city.center)!;
    expect(film('R').kids).toBe(0);
    expect(film('PG').kids).toBe(1);
  });

  it("reads what a children's program is about instead of calling every one cozy", () => {
    const preset = { label: 'Kids’ program', category: 'play' as const, moods: { kids: 1, cozy: 0.6 }, kids: 2 as const, price: 2 as const };
    const program = (title: string, description: string) => toOption(raw({ source: 'mcm', title, description, venue: "Madison Children's Museum", end: at(2026, 11, 12, 20), preset }), venues, city.center)!.moods;
    expect(program("Let's Move!", 'Movement games, obstacle courses and dances.')).toEqual({ kids: 1, move: 0.6 });
    expect(program('Music Time', 'Tim leads children in singing and other musical activities.')).toEqual({ kids: 1, lively: 0.6 });
    expect(program('Dairy Air', 'Explore the science of breathing.')).toEqual({ kids: 1, learn: 0.6 });
    expect(program('Stories Across Generations', 'A storytime with beloved picture books.')).toEqual({ kids: 1, cozy: 0.6 });
    // Near miss: art that says none of these is for kids, and nothing more.
    expect(program('Messy Art', 'Young children freely explore art materials. Come make a beautiful mess!')).toEqual({ kids: 1 });
  });

  it('cleans markup and double-encoded entities', () => {
    expect(clean('7 &amp;amp; 9 pm. <b>$20</b>&nbsp;adv.')).toBe('7 & 9 pm. $20 adv.');
  });

  it('refuses a stale or malformed events file instead of showing it', () => {
    const now = at(2026, 11, 11, 12);
    const good = toOption(raw({}), venues, city.center)!;
    const over = toOption(raw({ start: at(2026, 11, 10, 19) }), venues, city.center)!;
    expect(loadEvents({ generatedAt: now - HOUR, events: [good, over, { id: 'broken' }, null] }, now)).toEqual([good]);
    expect(loadEvents({ generatedAt: now - STALE_AFTER - 1, events: [good] }, now)).toEqual([]);
    expect(loadEvents(null, now)).toEqual([]);
    expect(loadEvents({ events: 'nope' }, now)).toEqual([]);
  });

  it('says why a listing was dropped', () => {
    const why = (over: Partial<RawEvent>) => { const v = judge(raw(over), venues, city.center); return 'dropped' in v ? v.dropped : 'kept'; };
    expect(why({})).toBe('kept');
    expect(why({ venue: 'Nowhere Hall' })).toBe('unknown venue');
    expect(why({ venue: 'Fiserv Forum', lat: 43.045, lng: -87.917 })).toBe('out of town');
    expect(why({ title: 'Budget Workshop' })).toBe('filler');
    expect(why({ title: 'Big Band (cancelled)' })).toBe('sold out or cancelled');
  });

  it('accepts a venue it has no record of when the feed gives coordinates in town', () => {
    const o = toOption(raw({ venue: 'Hamel Something Hall', title: 'Faculty Recital', lat: 43.0735, lng: -89.398 }), venues, city.center)!;
    expect(o).toMatchObject({ category: 'music', hood: 'Campus', lat: 43.0735 });
  });

  it('treats the same show from two calendars as one, keeping the first', () => {
    const a = toOption(raw({ source: 'isthmus', title: 'Everclear', venue: 'The Sylvee' }), venues, city.center)!;
    const b = toOption(raw({ source: 'madtown', title: 'Everclear at The Sylvee', venue: 'The Sylvee', description: 'concert' }), venues, city.center)!;
    const c = toOption(raw({ title: 'Later Show', venue: 'The Sylvee', start: at(2026, 11, 12, 22) }), venues, city.center)!;
    expect(dedupe([a, b, c]).map((o) => o.source + o.name)).toEqual(['isthmusEverclear', 'testLater Show']);
  });
});

describe('calendar parsers', () => {
  it('reads Isthmus RSS items', () => {
    const xml = '<rss><channel><item><title>Salsa Dance - Nov 10, 2026 7:30 PM - 10:30 PM @ Cafe Coda</title><description>Lesson 7:30 pm. $10.</description><link>https://isthmus.com/events/salsa/</link></item><item><title>Not an event</title><link>https://x</link></item></channel></rss>';
    expect(parseIsthmus(xml, TZ)).toEqual([{ source: 'isthmus', title: 'Salsa Dance', venue: 'Cafe Coda', start: at(2026, 11, 10, 19, 30), end: at(2026, 11, 10, 22, 30), description: 'Lesson 7:30 pm. $10.', url: 'https://isthmus.com/events/salsa/' }]);
  });

  it('reads UW events as true instants with building coordinates, skipping all-day and placeless ones', () => {
    const json = [
      { id: 7, title: 'WUD Film Presents: La Haine', description: 'Free.', startDateUnix: 1794616200, endDateUnix: null, allDayEvent: false, tags: ['film'], location: 'The Marquee', building: { name: 'Union South', latlng: [43.0717, -89.4078] } },
      { id: 8, title: 'Exhibition', startDateUnix: 1794376800, allDayEvent: true, building: { name: 'Art Lofts', latlng: [43.07, -89.4] } },
      { id: 9, title: 'Online talk', startDateUnix: 1794616200, allDayEvent: false, building: null },
    ];
    const [e, ...rest] = parseUw(json);
    expect(rest).toEqual([]);
    expect(e).toMatchObject({ source: 'uw', venue: 'Union South', start: 1794616200000, end: undefined, lat: 43.0717, lng: -89.4078, url: 'https://today.wisc.edu/events/view/7' });
    expect(toOption(e!, venues, city.center)).toMatchObject({ category: 'show', what: 'Film at Union South', price: 0 });
    expect(parseUw({ error: true })).toEqual([]);
  });

  it('reads Events Calendar sites from their UTC fields, not the zoneless local ones', () => {
    const json = { events: [
      { title: 'Music Time with Tim', description: '<p>Songs.</p>', url: 'https://m/e', all_day: false, start_date: '2026-11-11 11:00:00', utc_start_date: '2026-11-11 17:00:00', utc_end_date: '2026-11-11 17:30:00', venue: [], categories: [{ name: 'All ages' }] },
      { title: 'Veterans Day', all_day: true, utc_start_date: '2026-11-11 06:00:00', venue: [] },
      { title: 'Everclear at The Sylvee', url: 'https://t/e', all_day: false, utc_start_date: '2026-11-15 01:00:00', utc_end_date: '2026-11-15 01:00:00', venue: { venue: 'The Sylvee', city: 'Madison' }, categories: [{ name: 'Concerts' }] },
    ] };
    const preset = { label: 'Kids’ program', category: 'play' as const, moods: { kids: 1 }, kids: 2 as const, price: 2 as const };
    const mcm = parseTribe(json, 'mcm', { venue: "Madison Children's Museum", preset });
    expect(mcm).toHaveLength(2);
    expect(mcm[0]).toMatchObject({ start: at(2026, 11, 11, 11), end: at(2026, 11, 11, 11, 30), venue: "Madison Children's Museum" });
    expect(toOption(mcm[0]!, venues, city.center)).toMatchObject({ category: 'play', kids: 2, price: 2, placeId: 'childrens-museum', what: 'Kids’ program at Madison Children\'s Museum' });
    // Without a fixed venue, an event with no venue is skipped; an equal end time means "unknown".
    const open = parseTribe(json, 'madtown');
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ venue: 'The Sylvee', start: at(2026, 11, 14, 19), end: undefined });
    expect(parseTribe(null, 'x')).toEqual([]);
    // A museum 'event' that lasts all day is a notice, not a program.
    const notice = { ...mcm[0]!, end: mcm[0]!.start + 7 * HOUR };
    expect(judge(notice, venues, city.center)).toEqual({ dropped: 'all-day listing' });
  });

  it("reads a place's own calendar by its titles, and puts every listing at that place", () => {
    const at7 = (title: string, description: string) => ({ title, description, url: 'https://a/e', all_day: false, utc_start_date: '2027-01-17 00:00:00', utc_end_date: '2027-01-17 02:00:00', venue: { venue: 'Monona Campus' } });
    const json = { events: [
      at7('Candlelight Hike', 'Lights along the trails and a bonfire. Indoor restrooms. Bring your own snowshoes; no registration needed.'),
      at7('Curious Critters Storytime', 'Stories and a live animal.'),
    ] };
    const here = { venue: 'Aldo Leopold Nature Center', lat: 43.0545, lng: -89.3209, hood: 'Monona', placeId: 'aldo-leopold-nature-center' };
    const [hike, story] = parseTribe(json, 'alnc', here);
    expect(hike).toMatchObject({ own: true, venue: 'Aldo Leopold Nature Center', lat: 43.0545 });
    // "Bring your own" and "registration" would mark a class on a city-wide calendar. Here only the title is read for that,
    // and "indoor restrooms" doesn't move a hike inside.
    expect(toOption(hike!, venues, city.center)).toMatchObject({ category: 'trail', setting: 'out', hood: 'Monona', placeId: 'aldo-leopold-nature-center' });
    expect(judge(story!, venues, city.center)).toEqual({ dropped: 'filler' });
    // The same listing on a city-wide calendar is still read whole.
    expect(judge({ ...hike!, own: undefined }, venues, city.center)).toEqual({ dropped: 'filler' });
  });
});

describe('finding a venue', () => {
  const list = [
    { match: 'communication', exact: true, lat: 1, lng: 1, hood: 'A' },
    { match: 'union south', lat: 2, lng: 2, hood: 'B' },
  ];

  it('matches a fragment anywhere in the name', () => {
    expect(findVenue('UW Union South-The Marquee', list)?.hood).toBe('B');
  });

  it('needs the whole name when the entry says so', () => {
    expect(findVenue('Communication', list)?.hood).toBe('A');
    expect(findVenue('UW Vilas Communication Hall', list)).toBeUndefined();
  });
});

describe('the buildings in the model', () => {
  // Every building, park and landmark drawn by name, and what the listings call it. An empty list means it has no
  // public events of its own: homes, offices, dorms, a power plant, Epic's private campus, and a church (by the
  // standing rule in venues.ts that churches stay out).
  const LISTED: Record<string, string[]> = {
    'Wisconsin State Capitol': ['Capitol', 'State Capitol', 'Capitol Rotunda', 'Wisconsin State Capitol'],
    'Orpheum Theater': ['Orpheum Theater'], 'Overture Center for the Arts': ['Overture Center-Capitol Theater', 'Overture Center-Playhouse'],
    'Camp Randall Stadium': ['Camp Randall Stadium', 'UW Camp Randall Stadium'], 'Kohl Center': ['UW Kohl Center'],
    'Alliant Energy Center': ['Alliant Energy Center-Exhibition Hall', 'Veterans Memorial Coliseum'], 'Monona Terrace': ['Monona Terrace'],
    'Memorial Union Terrace': ['UW Memorial Union-Terrace', 'UW Memorial Union-Play Circle', 'Shannon Hall'], 'Bascom Hill': ['UW Bascom Hill'],
    'Olbrich Gardens': ['Olbrich Botanical Gardens'], 'Dane County Regional Airport': ['Dane County Regional Airport'], 'Henry Vilas Zoo': ['Henry Vilas Zoo'],
    'First Unitarian Meeting House': ['First Unitarian Society'], 'Breese Stevens Field': ['Breese Stevens Field'], 'Warner Park Duck Pond': ['Warner Park-Duck Pond'],
    'West Towne Mall': ['West Towne Mall'], 'East Towne Mall': ['East Towne Mall'], 'Greenway Station': ['Greenway Station, Middleton'], Hilldale: ['Hilldale', 'Hilldale Shopping Center'],
    'National Mustard Museum': ['National Mustard Museum, Middleton'], 'Capital Brewery': ['Capital Brewery, Middleton'], 'Garver Feed Mill': ['Garver Feed Mill'], 'UW Field House': ['UW Field House'], Promega: ['Promega, Fitchburg'],
    'Pheasant Branch Conservancy': ['Pheasant Branch Conservancy, Middleton'], 'McKee Farms Park': ['McKee Farms Park, Fitchburg'], 'Winnequah Park': ['Winnequah Park, Monona'],
    'San Damiano Park': ['San Damiano Park, Monona'], 'Turville Point': ['Turville Point Conservation Park'], 'Capital Springs': ['Capital Springs Recreation Area', 'Lake Farm County Park'],
    'Governor Nelson State Park': ['Governor Nelson State Park, Waunakee'], 'Elver Park': ['Elver Park'], 'Vilas Park': ['Vilas Park'], 'UW Arboretum': ['UW Arboretum', 'UW Arboretum Visitor Center'],
    'Picnic Point': ['Picnic Point'], 'Lakeshore Preserve': ['UW Lakeshore Nature Preserve'], 'Tenney Park': ['Tenney Park'], 'Olin Park': ['Olin Park'], 'Owen Conservation Park': ['Owen Conservation Park'],
    'Cherokee Marsh': ['Cherokee Marsh'], 'Warner Park': ['Warner Park'], 'Hoyt Park': ['Hoyt Park'], 'Edna Taylor Conservation Park': ['Edna Taylor Conservation Park'],
    'Madison Concourse Hotel': ['Concourse Hotel'], 'The Edgewater': ['The Edgewater', 'Edgewater Hotel'], 'Hilton Monona Terrace': ['Hilton Hotel Monona Terrace'],
    'State Street Brats': ['State Street Brats'], 'Memorial Library': ['UW Memorial Library'], 'The Red Gym': ['UW Red Gym'], 'Madison Museum of Contemporary Art': ['Madison Museum of Contemporary Art'],
    'Barrymore Theatre': ['Barrymore Theatre'], 'Harmony Bar': ['Harmony Bar'], "Mickey's Tavern": ["Mickey's Tavern"],
    // Somewhere to eat, shop or rent a canoe on any day, without a program of events.
    'Machinery Row': [], 'Weary Traveler': [], 'Willy Street Co-op': [], "Monty's Blue Plate Diner": [], 'Mickies Dairy Bar': [], 'Pizza Brutta': [], 'Bloom Bake Shop': [], "Trader Joe's": [], 'Monroe Street': [], 'Wingra Boats': [],
    // Its own calendar is read, and carries its place.
    'Aldo Leopold Nature Center': [],
    'Middleton Airport, Morey Field': [], Epic: [], 'Nevin State Fish Hatchery': [], 'Quarry Ridge': [], 'State Office Building': [], 'City-County Building': [], 'Anchor Bank Building': [], 'Block 100': [],
    'US Bank Plaza': [], 'GEF state offices': [], 'Capitol Point': [], 'Lake Terrace': [], '100 Wisconsin Avenue': [], 'Verex Plaza': [], 'Blount Street power plant': [], 'The Constellation': [], 'The Galaxie': [],
    'The Hub': [], 'The James': [], 'Witte Hall': [], 'Sellery Hall': [], 'Ogg Hall': [], 'Van Hise Hall': [], 'Engineering Hall': [], 'WARF Building': [], 'UW Hospital': [], 'American Family Insurance': [], 'Pres House': [],
  };
  const street = shape.promenade!;
  const drawn = [{ name: 'Wisconsin State Capitol', east: 0, north: 0 }, ...street.stops!.map((s) => ({ name: s.name, ...stopAt(street, s) })), ...shape.landmarks, ...shape.buildings!, ...shape.mainStreets!.flatMap((m) => m.stops ?? [])]
    .map(({ name, east, north }) => ({ name, east, north }));
  // Parks are wide and a listing gives one gate of them; a building has to be hit.
  const WIDE = /Park|Marsh|Preserve|Conservancy|Arboretum|Point|Springs|Zoo/;

  it('says of each one whether it has events', () => {
    expect([...new Set(drawn.map((d) => d.name))].filter((n) => !(n in LISTED))).toEqual([]);
  });

  it.each(Object.entries(LISTED).filter(([, names]) => names.length))('puts a listing at %s where it is drawn', (name, names) => {
    const spots = drawn.filter((d) => d.name === name);
    expect(spots.length, 'is in the model').toBeGreaterThan(0);
    for (const n of names) {
      const venue = findVenue(n, venues);
      expect(venue, n).toBeDefined();
      const at = offsetMiles(city.center, venue!);
      const [east, north] = drawnAt(street, at.east, at.north);
      expect(Math.min(...spots.map((s) => Math.hypot(s.east - east, s.north - north))), n).toBeLessThan(WIDE.test(name) ? 1.2 : 0.2);
    }
  });

  it("keeps Olbrich's train show, which runs all day, and a guided walk at the Arboretum", () => {
    const train = toOption(raw({ title: 'Holiday Express', description: 'Annual flower & model train show, 10 am-4 pm, through 1/3, Olbrich Gardens. $10 ($6 ages 6-12).', venue: 'Olbrich Gardens', start: at(2026, 12, 28, 10), end: at(2026, 12, 28, 16) }), venues, city.center)!;
    expect(train).toMatchObject({ category: 'museum', setting: 'in', dropIn: true, placeId: 'olbrich-gardens' });
    const walk = toOption(raw({ title: 'Scenic Stroll', description: 'All-ages walk. Free.', venue: 'UW Arboretum Visitor Center', start: at(2026, 12, 27, 13) }), venues, city.center)!;
    expect(walk).toMatchObject({ category: 'trail', setting: 'out', placeId: 'arboretum' });
  });

  it("doesn't take one town's children's museum for another's", () => {
    expect(findVenue("Black Earth Children's Museum, Black Earth", venues)).toBeUndefined();
    expect(findVenue("Madison Children's Museum", venues)?.placeId).toBe('childrens-museum');
  });
});
