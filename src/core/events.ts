// Turning raw listings from public calendars into options worth recommending.
// The filter is strict on purpose: an event gets through only if we know the
// venue, can tell what kind of thing it is, and it isn't calendar filler.
// Used by the fetch script (build time) and by the app (to validate the file).

import { miles, type LatLng } from './geo';
import { getLang, N, t } from './i18n';
import { fromLocal, DAY, MIN } from './time';
import type { Category, Mood, Option } from './types';

export interface RawEvent {
  source: string;
  title: string;
  description: string;
  start: number;
  end?: number;
  venue: string;
  url: string;
  /** Coordinates from the feed itself, for venues we don't have on file. */
  lat?: number;
  lng?: number;
  tags?: string[];
  /** The neighbourhood, when the coordinates came from somewhere that also knows it. */
  hood?: string;
  /** The place on our list it happens at, when the calendar is that place's own. */
  placeId?: string;
  /**
   * Set by a source whose every listing is a known kind of thing at a known
   * place (a museum's own program calendar). Skips the guesswork, not the checks.
   */
  preset?: Pick<Option, 'category' | 'moods' | 'kids' | 'price'> & { label: string };
  /**
   * From the venue's own calendar, where everything listed is its own program. Only the title is read for
   * filler: its descriptions say "no registration needed", "tickets online" and "bring your own flashlight"
   * about real events, where on a city-wide calendar the same words mark a class or a meeting.
   */
  own?: boolean;
  /** The street address, where the calendar gives one and no coordinates. The fetch script looks it up. */
  address?: string;
  /** See Option.everyday, Option.picked and Option.signUp. */
  everyday?: boolean;
  picked?: boolean;
  signUp?: boolean;
}

/** Human names for the calendars we read, shown on the link back to them. */
export const SOURCES: Record<string, string> = {
  isthmus: 'Isthmus',
  uw: 'UW–Madison',
  mcm: "Madison Children's Museum",
  osm: 'OpenStreetMap',
  alnc: 'Aldo Leopold Nature Center',
  cinematheque: 'UW Cinematheque',
  parks: 'Madison Parks',
  groundswell: 'Groundswell Conservancy',
  willy: 'Willy Street Co-op',
  danebuylocal: 'Dane Buy Local',
  middleton: 'Visit Middleton',
  mpl: 'Madison Public Library',
  citycast: 'City Cast Madison',
};

/** The calendars the day's events come from, each linked where people can read it, for the thanks at the foot of every page. */
export const CALENDARS: { source: string; name: string; url: string }[] = [
  { source: 'isthmus', name: 'Isthmus', url: 'https://isthmus.com/search/event/calendar-of-events/' },
  { source: 'uw', name: 'UW–Madison', url: 'https://today.wisc.edu/events' },
  { source: 'mcm', name: N('the Madison Children’s Museum'), url: 'https://madisonchildrensmuseum.org/events/' },
  { source: 'alnc', name: N('the Aldo Leopold Nature Center'), url: 'https://aldoleopoldnaturecenter.org/events-calendar/' },
  { source: 'cinematheque', name: N('the UW Cinematheque'), url: 'https://cinema.wisc.edu/calendar/' },
  { source: 'parks', name: 'Madison Parks', url: 'https://www.cityofmadison.com/parks/events' },
  { source: 'groundswell', name: 'Groundswell Conservancy', url: 'https://groundswellconservancy.org/events/' },
  { source: 'willy', name: 'Willy Street Co-op', url: 'https://www.willystreet.coop/events/' },
  { source: 'danebuylocal', name: 'Dane Buy Local', url: 'https://danebuylocal.com/events/' },
  { source: 'middleton', name: 'Visit Middleton', url: 'https://visitmiddleton.com/events/' },
  { source: 'mpl', name: 'Madison Public Library', url: 'https://www.madisonpubliclibrary.org/spaces/events' },
  { source: 'citycast', name: 'City Cast Madison', url: 'https://madison.citycast.fm/events' },
];

/**
 * The thanks, as words and links, so the app and the plain pages say the same thing. Every listing of
 * what's on is someone else's work: finding the events, checking them, keeping them current.
 */
export function thanks(): (string | { name: string; url: string })[] {
  const names = CALENDARS.flatMap((c, i) => [i === 0 ? '' : i === CALENDARS.length - 1 ? t(' and ') : t(', '), { name: t(c.name), url: c.url }]).filter((x) => x !== '');
  return [
    t('Events come from the calendars of '),
    ...names,
    t('. Thank you to the people who keep them. We couldn’t do this without you.'),
  ];
}

/** How far from the city centre an event with only raw coordinates may be. */
const MAX_MILES = 12;

export interface Venue {
  /** Lowercase fragment matched against the venue name. */
  match: string;
  /** The whole name must equal `match`. For short names that are also ordinary words. */
  exact?: boolean;
  lat: number;
  lng: number;
  hood: string;
  /** What usually happens here, when the listing itself doesn't say. */
  usual?: Category;
  /** A bar: fine for a date, not for kids. */
  bar?: boolean;
  /** What happens here happens outdoors, April to October. 'summer' for a place with a shorter season (May to September). */
  outdoor?: boolean | 'summer';
  /** The curated place at this venue, so the event can borrow its nudge. */
  placeId?: string;
}

const FILLER =
  /\b(class(es)?|workshop|meeting|support group|webinar|virtual|zoom|online|info(rmation)? session|training|registration|fundrais\w+|yoga|meditation|advising|seminar|colloquium|grand rounds|drop-in|office hours|careers?|club|rehearsal|auditions?|blood drive|volunteer\w*|story ?time|worship|bingo|trivia|karaoke|watch part(?:y|ies)|game day|happy hour|open house|tour|chess|game night|puzzle|stitch\S*|knitting|bring your own|clean-?up|adoptions?|one-on-one|run club|practice|clinic|staff only|members only|for (\w+ )?staff)\b/i;
/** "RSVP for Zoom option": an event in a room, also streamed. Not an online event. */
const ONLINE_OPTION = /\b(zoom|virtual|online|livestream) (option|link|stream)\b/gi;
/** The film calendars tag a screening "film". A film's blurb is its plot ("class" in Parasite, a "volunteer" in 12 Monkeys), so only its title can make it filler. */
const CALENDAR_SAYS_FILM = (raw: RawEvent) => (raw.tags ?? []).some((t) => /^film$/i.test(t));

// How a listing tells us it is outdoors or meant for families. These are read from the listing's own
// words, so they are kept strict: a film *about* a parade, or a play with children in it, is neither.
/** Says so outright. Trusted for any kind of event. */
const OUTDOORS = /\b(outdoors?|open[- ]air|al fresco|on the (capitol )?square|in the park|at the park|on the lawn|on the terrace|on the lake|rain or shine|weather permitting|bring (a |your )?(lawn )?(chair|blanket)s?)\b/i;
/** Things that only happen outside. Not trusted for films, plays, talks and readings, whose titles borrow these words. */
const OUTDOOR_THINGS = /\b(block party|street (fair|festival|party|dance)|parade|5k|10k|fun run|bike ride|hike|nature walk|birding|bird (walk|hike|count)|stargaz\w+|bonfire|fireworks|sledding|ice skating|snowshoe\w*|paddle|regatta)\b/i;
/** Says it is inside: the winter farmers' market, a rain location. That settles it. "Indoor restrooms" at a hike doesn't. */
const INDOORS = /\b(indoors?(?! (rest ?rooms?|bathrooms?|toilets?))|inside the|moved inside|rain location)\b/i;
/** Meant for children or for families, in so many words. */
const FOR_FAMILIES = /\b(family[- ]friendly|kid[- ]friendly|for (the whole |all )?(kids|children|families|family)|famil(y|ies) (show|concert|fun|day|night|event|matinee|dance|festival|program)|(kids'?|children'?s) (show|concert|matinee|program|theat(er|re)|festival|day|music|dance)|all[- ]ages (welcome|show|event)|fun for all ages|bring the kids|puppet show)\b/i;
const ALL_AGES = /\ball[- ]ages\b/i;
const ADULTS_ONLY = /\b(21\+|21 ?(and|&) ?(over|up|older)\b|18\+|18 ?(and|&) ?(over|up|older)\b|adults only\b|ages 21\b)/i;
/** A film rated R or NC-17, as the film calendars print it ("132 min | R | Dir. …") or say it. Not one to take the children to. */
const RATED_FOR_ADULTS = /(\|\s*(R|NC-17)\s*\||\brated (R|NC-17)\b)/;

const CANT_GO = /\b(sold out|cancel(l)?ed|postponed)\b/i;
/** "May be canceled if the ice is thin": a rink being careful, not an event called off. */
const MIGHT_BE_OFF = /\b((may|might|could|can) be (cancel(l)?ed|postponed)|(cancel(l)?ed|postponed) (if|in case|in the event))\b/gi;
/** You have to put your name down first. "No registration required" says the opposite, so that is taken out before looking. */
const SIGN_UP = /\b((registration|reservations?|rsvps?) (is |are )?(required|needed)|(?<!to )register (for this event|in advance|ahead|online|here|now)|(please|must) (pre-?)?register)\b/i;
const NO_SIGN_UP = /\bno (\w+ )?(registration|reservations?|rsvps?|pre-?registration)\b[^.]*/gi;
/** A bar by its name, for one we have no record of. */
const BAR_NAME = /\b(bar|pub|tavern|tap ?(room|house)|brew(ery|ing|pub)|distill(ery|ing)|winery|cidery|saloon|beer|casino|ho-chunk)\b/i;

// A social dance is something you do, not a show you watch. It says so by naming a dance people join in
// (a contra dance, a milonga, a swing dance) or by the "open dance" that follows the lesson. A dance form on
// its own is not enough: "Tango Fire" at Overture is a show.
/** The old folk forms: the whole room dances, a caller or a teacher walks you through it, and few would have thought of it. */
const FOLK_DANCE = /\b(contra ?danc\w*|english country danc\w*|folk danc\w*|square danc\w*|barn dance|c[eè]ilidh|polka (club|dance|party|lesson))\b/i;
const SOCIAL_DANCE = /\b(open danc(e|ing)|social danc(e|ing)|dance lessons?|no partner needed|milonga|(swing|salsa|tango|bachata|ballroom|lindy|two-step|line) (danc\w*|club|night|social|lessons?)|west coast swing|lindy hop)\b/i;
/** Words that are filler for most listings but, at a social dance, are the dance: the swing club's weekly night, the "lesson/practice" before the open dance. */
const DANCE_WORDS_NOT_FILLER = /\b(club|practice)\b/gi;

// What a children's program is about, read from its own description. A children's calendar presets one set of
// moods for everything it lists; a program about moving, music, science or stories says which it is.
const PROGRAM_CUES: [Mood, RegExp][] = [
  ['move', /\b(move|moving|movement|dances?|dancing|obstacle course|balance)\b/i],
  ['lively', /\b(music|musical|sing|singing|songs?|rhythm)\b/i],
  ['learn', /\b(science|scientists?|learn about)\b/i],
  ['cozy', /\b(stor(y|ies)|storytime|read-aloud|picture books?)\b/i],
];

// Classical music, from what the listing names: the form, the ensemble, the instrument, or the music school putting it on.
// "Quartet" or "trio" alone is not enough: the Russ Johnson Quartet is a jazz band in a bar.
const CLASSICAL = /\b(recitals?|chamber (music|orchestra|ensemble)|baroque|string (quartets?|quintets?|trios?|orchestra|ensemble|concerts?)|candlelight concerts?|piano trio|symphon(y|ic)|philharmonic|orchestra|concertos?|sonatas?|cantatas?|oratorio|violin|viola|cello|cellist|harpsichord|school of music|faculty artist)\b/i;
/** Live music you could talk over: one player and a guitar, a harp, a choir. A band is lively; this is only a little. */
const GENTLE = /\b(acoustic|unplugged|solo (piano|guitar|harp|set)|harp(ist)?|mellow|listening (room|session)|songwriters?.? circle|jazz (piano|guitar) (duo|trio)|choirs?|choral|chorale|a cappella)\b/i;
/** Piano at a restaurant is background to dinner. At a bar it is the night's entertainment, with singing along. */
const PIANO = /\b(piano|pianist)\b/i;
const NOT_GENTLE = /\b(sing-?along|dueling|dance party|rock|punk|metal|funk|djs?|party)\b/i;
/** A documentary film: something to learn from as well as think about. */
const DOCUMENTARY = /\bdocumentar(y|ies)\b/i;
// A dinner or a brunch put on as the evening's event: the meal is the thing, booked for a seating. Read from the title
// only, because a show's blurb mentions "dinner" in passing ("dinner available", "before dinner").
const DINNER = /\b(dinner|feast|supper)\b/i;
const BRUNCH = /\bbrunch\b/i;
/** The wine is part of the dinner: a pairing, or "the wine will be flowing". */
const WITH_DRINKS = /\b(wine|cocktails?|champagne|bubbly|beer pairing)\b/i;
// The tunes everyone plays together: a bluegrass or old-time jam, a song circle, a hootenanny, a shanty sing. Come when
// you like, bring an instrument or just listen; a room of strangers playing, not a date, and few would have thought of it.
// Folk forms only: a jazz jam at a bookstore bar is still a band to sit and listen to.
const JOIN_IN = /\b(song circle|hootenann(y|ies)|(sea )?shanty sing\w*|(irish|celtic) session|slow (irish |celtic )?session|(bluegrass|old[- ]time|fiddle|folk|celtic|irish)\b[^.]{0,40}?\bjams?)\b/i;

const KINDS: { category: Category; label: string; re: RegExp; moods: Partial<Record<Mood, number>>; dropIn?: boolean; outdoor?: boolean; title?: boolean }[] = [
  { category: 'market', label: 'Market', re: /\b(market|fair|festival|bazaar)\b/i, moods: { lively: 1, showoff: 0.6, eat: 0.6 }, dropIn: true },
  { category: 'talk', label: 'Reading', re: /\b(reading|author|poet(ry)?|book (launch|signing)|in conversation|storytelling)\b/i, moods: { learn: 1, think: 0.6, date: 0.6 } },
  { category: 'talk', label: 'Talk', re: /\b(lecture|talk|panel)\b/i, moods: { learn: 1, think: 0.6 } },
  { category: 'show', label: 'Game', re: /\b(hockey|basketball|football|volleyball|soccer|baseball|roller derby|wrestling)\b/i, moods: { lively: 1, showoff: 0.6, kids: 0.6 } },
  // A film is something to sit with and think about afterwards. A documentary is also something you learn from (see DOCUMENTARY).
  { category: 'show', label: 'Film', re: /\b(film|screening|cinema|movie)\b/i, moods: { date: 0.6, cozy: 0.6, think: 0.6 } },
  // Before shows, so that a contra dance or a tango night is something you do, not something you watch.
  { category: 'play', label: 'Folk dance', re: FOLK_DANCE, moods: { move: 1, lively: 0.6, odd: 0.6, date: 0.6 }, dropIn: true },
  { category: 'play', label: 'Social dance', re: SOCIAL_DANCE, moods: { move: 1, lively: 0.6, date: 0.6 }, dropIn: true },
  // Before classical, shows and live music: the Frosty Feast's carollers and a jazz brunch's trio come with the meal.
  { category: 'food', label: 'Dinner', re: DINNER, moods: { eat: 1, date: 0.6 }, title: true },
  { category: 'food', label: 'Brunch', re: BRUNCH, moods: { eat: 1, date: 0.6 }, title: true },
  // Before open mics and live music, so that a bluegrass jam isn't a band to sit and listen to.
  { category: 'music', label: 'Jam', re: JOIN_IN, moods: { lively: 1, odd: 0.6 }, dropIn: true },
  // Classical music is listened to seated and quiet, from the first note: a date, warm and thoughtful, never "lively".
  // Before shows and live music, so that a recital, a chamber orchestra or a string quartet isn't treated like a band.
  { category: 'music', label: 'Classical concert', re: CLASSICAL, moods: { date: 0.6, cozy: 0.6, think: 0.6 } },
  { category: 'show', label: 'Show', re: /\b(comedy|stand-?up|improv|theat(er|re)|dance|ballet|opera|burlesque|drag|fashion show)\b/i, moods: { lively: 1, date: 0.6 } },
  // Nobody waits for the first act of an open mic or a jam: you turn up when you like. It's a room of strangers taking turns, not a date.
  { category: 'music', label: 'Open mic', re: /\b(open mic|open[- ]mike|open jam|open stage|jam session|bluegrass jam|song circle)\b/i, moods: { lively: 1 }, dropIn: true },
  { category: 'music', label: 'DJ night', re: /\bdjs?\b/i, moods: { lively: 1 }, dropIn: true },
  { category: 'music', label: 'Live music', re: /\b(concert|band|jazz|blues|quartet|trio|ensemble|songwriter|choir|bluegrass|folk)\b/i, moods: { lively: 1, date: 0.6 } },
  // Last, so that a film or a play with one of these words in its title is still a film or a play.
  { category: 'trail', label: 'Outing', re: /\b(hike|nature (walks?|outings?|adventures?)|scenic strolls?|guided (walk|hike|stroll)s?|birding|bird (walk|hike|count)|ski|snowshoe\w*|ice skating|skating party|sledding|stargaz\w+|paddle|bike ride|full moon walk|candlelight)\b/i, moods: { nature: 1, move: 0.6 }, outdoor: true },
  // An art opening: the evening a gallery show opens, wine and the artists in the room. Last but one, so that a concert with a "reception after" is still a concert.
  { category: 'museum', label: 'Art opening', re: /\b(opening reception|artists?'? reception|reception|exhibition opening|gallery opening|art opening)\b/i, moods: { think: 0.6, date: 0.6 }, dropIn: true },
  // A conservatory's seasonal show (Olbrich's Holiday Express): flowers and model trains, open all day, walk through when you like.
  { category: 'museum', label: 'Garden show', re: /\b(flower (&|and) model train show|model train show|flower show|orchid show)\b/i, moods: { showoff: 0.6, kids: 0.6, cozy: 0.6, date: 0.6 }, dropIn: true },
  { category: 'view', label: 'Outdoor event', re: /\b(fireworks|parade|bonfire|tree lighting|lantern)\b/i, moods: { showoff: 1, lively: 0.6, nature: 0.6, kids: 0.6 }, dropIn: true, outdoor: true },
];

export function clean(html: string): string {
  return html
    .replace(/&amp;/g, '&').replace(/&amp;/g, '&') // feeds double-encode
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .replace(/^@ /, '')
    .trim();
}

/** The first sentence or two, never cut mid-word. */
function blurb(text: string, max = 220): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return stop > 60 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

function priceOf(text: string): Option['price'] {
  const dollars = /\$\s?(\d+)/.exec(text);
  if (dollars) return Number(dollars[1]) <= 15 ? 1 : Number(dollars[1]) <= 40 ? 2 : 3;
  // "Feel free to bring a friend" and "gluten-free" are not the price.
  return /(?<!\bfeel )(?<!-)\bfree\b(?! (parking|wi-?fi|refills))/i.test(text) ? 0 : 1;
}

export function findVenue(name: string, venues: Venue[]): Venue | undefined {
  // "Cargo Coffee – East" on one calendar is "Cargo Coffee-East" on another.
  const n = clean(name).toLowerCase().replace(/\s*[–—]\s*/g, '-');
  return venues.find((v) => (v.exact ? n === v.match : n.includes(v.match)));
}

export type Verdict = { option: Option } | { dropped: string };

/**
 * Judge one listing. It becomes a recommendable option only if we know where
 * it is, can tell what kind of thing it is, and it isn't calendar filler.
 * Otherwise it's dropped, with the reason, so the fetch log can be read.
 */
export function judge(raw: RawEvent, venues: Venue[], center: LatLng): Verdict {
  const title = clean(raw.title);
  const description = clean(raw.description);
  if (!title || !Number.isFinite(raw.start)) return { dropped: 'malformed' };
  const venue = findVenue(raw.venue, venues);
  const here = venue ?? (raw.lat !== undefined && raw.lng !== undefined ? { lat: raw.lat, lng: raw.lng, hood: raw.hood ?? 'Campus' } : null);
  if (!here) return { dropped: 'unknown venue' };
  if (miles(here, center) > MAX_MILES) return { dropped: 'out of town' };
  const text = `${title} ${description} ${(raw.tags ?? []).join(' ')}`;
  if (CANT_GO.test(text.replace(MIGHT_BE_OFF, ''))) return { dropped: 'sold out or cancelled' };
  const dance = FOLK_DANCE.test(text) || SOCIAL_DANCE.test(text);
  // A lecture "with a Zoom option" happens in a room: the option is not the event.
  const inPerson = text.replace(ONLINE_OPTION, '');
  // A place's own calendar, and a listing the calendar tags "film", are judged for filler on the title alone.
  const read = raw.own || CALENDAR_SAYS_FILM(raw) ? title : inPerson;
  if (!raw.preset && FILLER.test(dance ? read.replace(DANCE_WORDS_NOT_FILLER, '') : read)) return { dropped: 'filler' };
  // Fall back on what the venue is known for, using the plainest label for it.
  // A cinema or a club is known for what it does: a title with "parade" in it there is still a film, not a parade.
  const kind = raw.preset ?? KINDS.find((k) => k.re.test(k.title ? title : text) && !(k.outdoor && venue?.usual)) ?? [...KINDS].reverse().find((k) => k.category === venue?.usual);
  if (!kind) return { dropped: "can't tell what it is" };
  const end = raw.end && raw.end > raw.start ? raw.end : raw.start + (kind.category === 'music' ? 120 : 90) * MIN;
  const length = Math.round((end - raw.start) / MIN);
  // A venue's own program that runs for hours is a notice ("open late today"), not a thing to turn up for.
  if (length > 8 * 60 || (raw.preset?.kids === 2 && length > 180)) return { dropped: 'all-day listing' };
  const venueName = clean(raw.venue);
  // Outdoors: the venue is (a park, the square; the Terrace in summer), or the listing says so.
  const month = new Date(raw.start).getUTCMonth() + 1;
  // A park is where things happen outdoors from April to October. In the cold months what's listed there is as
  // likely in the shelter or the pavilion, so then the listing has to say it's outside (sledding, skating, a bonfire).
  const venueOut = (venue?.outdoor === true && month >= 4 && month <= 10) || (venue?.outdoor === 'summer' && month >= 5 && month <= 9);
  const staged = kind.label === 'Film' || kind.label === 'Show' || kind.label === 'Talk' || kind.label === 'Reading' || kind.label === 'Classical concert';
  const outdoors = !raw.preset && !INDOORS.test(text) && (venueOut || Boolean('outdoor' in kind && kind.outdoor) || OUTDOORS.test(text) || (!staged && OUTDOOR_THINGS.test(text)));
  // For families: the listing says so. For adults only: it says that, or it's a bar and says nothing.
  const adults = ADULTS_ONLY.test(text) || RATED_FOR_ADULTS.test(text);
  const families = !adults && FOR_FAMILIES.test(text);
  const bar = venue ? venue.bar : BAR_NAME.test(venueName);
  const kids: Option['kids'] = raw.preset?.kids ?? (adults ? 0 : families ? 2 : ALL_AGES.test(text) ? 1 : bar ? 0 : 1);
  // A children's program: kids, plus what its description says it is about, rather than the calendar's one guess for all.
  const kindMoods = raw.preset?.kids === 2
    ? { kids: raw.preset.moods.kids ?? 1, ...Object.fromEntries(PROGRAM_CUES.filter(([, re]) => re.test(description)).map(([m]) => [m, 0.6])) }
    : kind.label === 'Film' && DOCUMENTARY.test(text) ? { ...kind.moods, learn: 0.6 }
    : kind.category === 'food' && !raw.preset && WITH_DRINKS.test(text) ? { ...kind.moods, drink: 0.6 }
    : kind.label === 'Live music' && !NOT_GENTLE.test(text) && (GENTLE.test(text) || (!bar && PIANO.test(text))) ? { ...kind.moods, lively: 0.6, cozy: 0.6 }
    : kind.moods;
  // A band in a bar plays for a couple of hours to whoever walks in; a concert hall wants you in your seat at the start.
  const dropIn = ('dropIn' in kind ? kind.dropIn ?? false : false) || (kind.category === 'music' && Boolean(bar) && length >= 90);
  // Something you drop in on at a bar comes with a drink: the band, the DJ, the polka night, the board games. Elsewhere it doesn't.
  const atTheBar = Boolean(bar) && dropIn;
  // An outdoor event is also an answer to "outside"; a family one to "kids". A family one is no longer a date, whatever
  // kind of show it is: nobody takes a date to the Children's Theater. Nothing else is taken away from what it was.
  // An orchestra on the lawn is a crowd on blankets with a picnic, not a hushed hall: outdoors, classical is lively too.
  const { date: _date, ...notDate } = kindMoods as Partial<Record<Mood, number>>;
  const moods = {
    ...(families ? notDate : kindMoods), ...(outdoors && kind.label === 'Classical concert' ? { lively: 1 } : {}), ...(outdoors ? { nature: Math.max(kindMoods.nature ?? 0, 0.6) } : {}), ...(families ? { kids: 1 } : {}),
    ...(atTheBar ? { drink: Math.max(kindMoods.drink ?? 0, 0.6) } : {}),
  };
  return {
    option: {
      id: `${raw.source}:${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}:${raw.start / MIN}`,
      kind: 'event', name: title, what: `${kind.label} at ${venueName}`, category: kind.category, hood: here.hood,
      lat: here.lat, lng: here.lng,
      story: description ? blurb(description) : `${kind.label} at ${venueName}.`,
      price: raw.preset?.price ?? priceOf(description), setting: outdoors ? 'out' : 'in', minutes: [Math.min(45, length), length],
      kids,
      // A fair or a festival is worth more of a detour than a Tuesday gig.
      moods, gem: kind.category === 'market' ? 0.6 : 0.4, when: { start: raw.start, end },
      dropIn,
      hoursTrust: 'solid', url: raw.url, source: raw.source, venue: venueName, placeId: venue?.placeId ?? raw.placeId,
      ...(bar ? { atBar: true } : {}),
      ...(raw.everyday ? { everyday: true } : {}),
      ...(raw.picked ? { picked: true } : {}),
      ...(raw.signUp || SIGN_UP.test(description.replace(NO_SIGN_UP, '')) ? { signUp: true } : {}),
    },
  };
}

/** `judge`, for callers that only want the option. */
export function toOption(raw: RawEvent, venues: Venue[], center: LatLng): Option | null {
  const v = judge(raw, venues, center);
  return 'option' in v ? v.option : null;
}

/** The words of a name that tell it from another: "New Year's Eve w/ Gimme Gimme Disco" → year, gimme, disco. */
const telling = (name: string) => new Set(name.toLowerCase().match(/[a-z]{4,}/g)?.filter((w) => !/^(with|from|night|live|music|show|presents|free|event|madison)$/.test(w)) ?? []);

/**
 * One calendar gives when the doors open and another when the band does: the same spot within the hour, under much the
 * same name. Or they agree on the hour and pin the meeting place a few blocks apart, as for a walk through a park.
 */
function sameNight(a: Option, b: Option): boolean {
  if (a.source === b.source || Math.abs(a.when!.start - b.when!.start) > 60 * MIN || miles(a, b) >= (a.when!.start === b.when!.start ? 0.6 : 0.06)) return false;
  const [x, y] = [telling(a.name), telling(b.name)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared >= 2 && shared >= 0.6 * Math.min(x.size, y.size);
}

/**
 * The same show from two calendars is one show: same start, same spot.
 * Earlier sources win, so list the best-written calendar first.
 */
export function dedupe(options: Option[]): Option[] {
  const kept: Option[] = [];
  for (const o of options) {
    const twin = kept.findIndex((k) => {
      if (sameNight(k, o)) return true;
      if (k.when!.start !== o.when!.start) return false;
      if (k.name.toLowerCase() === o.name.toLowerCase()) return true;
      // One library runs a storytime and a chess club at the same hour, in different rooms.
      return miles(k, o) < 0.06 && !(k.everyday && o.everyday && k.source === o.source);
    });
    if (twin < 0) kept.push(o);
    // The copy goes, but not what it told us: a newsroom picked this one.
    else if (o.picked && !kept[twin]!.picked) kept[twin] = { ...kept[twin]!, picked: true };
  }
  return kept;
}

const sameThing = (title: string, venue: string) => `${clean(title).toLowerCase()}|${clean(venue).toLowerCase()}`;

/**
 * Mark what is on once and once only. `listings` is everything the calendars
 * show, including the days past what we publish: a play on five nights is a
 * run, a jam every Tuesday turns up again next week, and neither is a one-off.
 * What is left is the thing that happens on a single day and then is gone.
 */
export function markOneOffs(options: Option[], listings: RawEvent[]): Option[] {
  const days = new Map<string, Set<number>>();
  for (const l of listings) {
    const key = sameThing(l.title, l.venue);
    days.set(key, (days.get(key) ?? new Set()).add(Math.floor((l.start - 6 * 3_600_000) / 86_400_000)));
  }
  // Something everyday is never "for one day only", even in a week when its title turns up once: next week's storytime has another name.
  return options.map((o) => (!o.everyday && (days.get(sameThing(o.name, o.venue ?? ''))?.size ?? 0) === 1 ? { ...o, oneOff: true } : o));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function clock12(s: string): number {
  const m = /(\d{1,2}):(\d{2}) ([AP])M/.exec(s)!;
  return (Number(m[1]) % 12) * 60 + Number(m[2]) + (m[3] === 'P' ? 720 : 0);
}

/**
 * Isthmus puts everything in the title:
 * "Salsa Dance - Nov 10, 2026 7:30 PM - 10:30 PM @ Cafe Coda".
 * Times are city wall time, so they're resolved in the city's zone.
 */
export function parseIsthmusTitle(title: string, tz: string): Pick<RawEvent, 'title' | 'start' | 'end' | 'venue'> | null {
  const m = /^(.*) - ([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) (\d{1,2}:\d{2} [AP]M)(?: - (\d{1,2}:\d{2} [AP]M))? @ (.+)$/.exec(clean(title));
  if (!m) return null;
  const mo = MONTHS.indexOf(m[2]!.toLowerCase()) + 1;
  if (mo === 0) return null;
  const startMin = clock12(m[5]!);
  const start = fromLocal(Number(m[4]), mo, Number(m[3]), startMin, tz);
  let end: number | undefined;
  if (m[6]) {
    let endMin = clock12(m[6]);
    if (endMin <= startMin) endMin += 1440; // ends after midnight
    end = fromLocal(Number(m[4]), mo, Number(m[3]), endMin, tz);
  }
  return { title: m[1]!, start, end, venue: m[7]! };
}

export interface EventFile {
  generatedAt: number;
  sources: Record<string, number>;
  events: Option[];
}

export const STALE_AFTER = 4 * DAY;

/**
 * Validate the fetched events file on the device. A file too old to trust, or
 * an entry that's malformed or already over, is dropped rather than shown.
 */
export function loadEvents(json: unknown, now: number): Option[] {
  const file = json as Partial<EventFile> | null;
  if (!file || typeof file.generatedAt !== 'number' || !Array.isArray(file.events)) return [];
  if (now - file.generatedAt > STALE_AFTER) return [];
  const events = file.events.filter(
    (e) =>
      e && e.kind === 'event' && typeof e.id === 'string' && typeof e.name === 'string' && typeof e.story === 'string' &&
      typeof e.lat === 'number' && typeof e.lng === 'number' && Array.isArray(e.minutes) && e.moods && typeof e.moods === 'object' &&
      e.when && typeof e.when.start === 'number' && typeof e.when.end === 'number' && e.when.end > now,
  );
  return getLang() === 'en' ? events : events.map(sayKind);
}

/** The words the build writes in English for an event: "Film at Union South". Its name and its blurb are the calendar's. */
const KIND_LABELS: Record<string, string> = Object.fromEntries([
  N('Market'), N('Reading'), N('Talk'), N('Game'), N('Film'), N('Folk dance'), N('Social dance'), N('Classical concert'), N('Show'),
  N('Open mic'), N('DJ night'), N('Live music'), N('Outing'), N('Art opening'), N('Garden show'), N('Outdoor event'), N('Kids’ program'),
  N('Cooking class'), N('Kids’ cooking class'),
].map((l) => [l, l]));

/** "Film at Union South" in the page's language, where we wrote it; the calendar's own words stay as they are. */
function sayKind(e: Option): Option {
  const said = (text: string, end: string) => {
    const label = e.venue && text.endsWith(` at ${e.venue}${end}`) ? text.slice(0, -(` at ${e.venue}${end}`.length)) : null;
    return label && KIND_LABELS[label] ? `${t('{kind} at {venue}', { kind: t(label), venue: e.venue! })}${end}` : null;
  };
  const what = said(e.what, '');
  const story = said(e.story, '.');
  return what || story ? { ...e, ...(what ? { what } : {}), ...(story ? { story } : {}) } : e;
}
