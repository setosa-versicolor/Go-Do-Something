import type { LatLng } from './geo';

/** What a person might be after. Deliberately few: every one must be curatable by hand. */
export const MOODS = [
  'think', // quiet, alone with your head
  'date', // two people, room to talk
  'kids', // somewhere children are genuinely happy
  'showoff', // the city you want a visitor to remember
  'move', // legs, lungs, a little effort
  'eat',
  'drink',
  'learn', // leave knowing something
  'nature',
  'cozy', // shelter: warm, dry, unhurried
  'lively', // other people, noise, something happening
  'odd', // you wouldn't have thought of it
] as const;
export type Mood = (typeof MOODS)[number];

export const CATEGORIES = [
  'park', 'trail', 'water', 'garden', 'view',
  'cafe', 'bar', 'food', 'treat',
  'museum', 'bookstore', 'library', 'talk', 'oddity',
  'music', 'show', 'market', 'play',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Coarse families used to keep three picks from being three flavours of one thing. */
export const GROUP: Record<Category, 'outdoors' | 'consume' | 'mind' | 'lively'> = {
  park: 'outdoors', trail: 'outdoors', water: 'outdoors', garden: 'outdoors', view: 'outdoors',
  cafe: 'consume', bar: 'consume', food: 'consume', treat: 'consume',
  museum: 'mind', bookstore: 'mind', library: 'mind', talk: 'mind', oddity: 'mind',
  music: 'lively', show: 'lively', market: 'lively', play: 'lively',
};

/** Conditions an option cannot do without. */
export type Need = 'daylight' | 'mild' | 'warm' | 'snow';
/** Conditions under which an option is at its best. */
export type Best = 'sunset' | 'sunrise' | 'morning' | 'night' | 'snow' | 'hot';

/** One availability rule. The first rule whose season contains the date applies. */
export interface Rule {
  /** "MM-DD..MM-DD", inclusive, may wrap the new year. Omitted = all year. */
  season?: string;
  /** e.g. "mo-fr 07:00-18:00; sa,su 08:00-14:00". Close may pass midnight. */
  hours: string;
}

/** What a place has said about particular days: a winter break, or short hours on Christmas Eve. */
export interface Dated {
  /** "YYYY-MM-DD", or "YYYY-MM-DD..YYYY-MM-DD" inclusive. */
  on: string;
  /** In place of the usual hours, in the same syntax. Omitted = closed. */
  hours?: string;
}

export interface Option extends LatLng {
  id: string;
  kind: 'place' | 'event';
  name: string;
  /** What it is, in a few words. */
  what: string;
  category: Category;
  hood: string;
  /** Why it's special. */
  story: string;
  /** Exactly what to do there. Optional only for feed events. */
  nudge?: string;
  /** 0 free, 1 a few dollars, 2 a meal, 3 an occasion. */
  price: 0 | 1 | 2 | 3;
  setting: 'in' | 'out' | 'both';
  /** [least worth going for, ideal] minutes on site. */
  minutes: [number, number];
  /** 0 not for kids, 1 fine with kids, 2 kids will love it. */
  kids: 0 | 1 | 2;
  /** Mood → strength (1 = this is what it's for, 0.6 = also good for, 0.3 = somewhat). */
  moods: Partial<Record<Mood, number>>;
  /**
   * Why this place, in one sentence, for someone after that mood: the reason
   * shown on its card. About this place and no other, and claiming nothing the
   * story and nudge don't back. The first entry is the one used when nothing
   * in particular was asked for.
   */
  why?: Partial<Record<Mood, string>>;
  needs?: Need[];
  best?: Best[];
  /** Editorial weight 0..1: how strongly we'd vouch for it. Default 0.5. */
  gem?: number;
  /** Short seasonal windows worth going out of your way for. */
  moments?: { season: string; line: string }[];

  /** Recurring availability (places, weekly markets). */
  rules?: Rule[];
  /** Days that differ from the rules. */
  dates?: Dated[];
  /** One dated occurrence (events). Epoch ms. */
  when?: { start: number; end: number };
  /** Can you turn up any time it's on? False = be there at the start. */
  dropIn: boolean;
  /**
   * 'solid' only when the hours come from a rule we can stand behind (e.g. a
   * city ordinance) or were checked by hand on `checked`. Everything else is
   * presented to the user as "usually", never as fact.
   */
  hoursTrust: 'solid' | 'unverified';
  checked?: string;
  url?: string;
  source?: string;
  /** Feed events: on a single day in the two weeks the calendars show. Not a run, not a weekly night. How often it comes round beyond that we do not know. */
  oneOff?: boolean;
  /**
   * Feed events: part of the ordinary week somewhere (a library's storytime, a LEGO club, a cooking class). It is
   * offered like anything else that fits, but it never takes a key event's seat, and one for children comes up
   * only when children are coming.
   */
  everyday?: boolean;
  /** City Cast Madison, a local newsroom, picked it for its own list too. Weighs a little when the key events are chosen (key.ts). */
  picked?: boolean;
  /** Feed events: the calendar says to register, so you can't simply turn up. */
  signUp?: boolean;
  /** Feed events: where it is, and the curated place it's held at, if we know one. */
  venue?: string;
  placeId?: string;
  /** Feed events: held in a bar or a restaurant, not a concert hall or a theatre. Where local music lives. */
  atBar?: boolean;
}

/** A place's own words in another language (src/cities/<city>/<lang>.ts). Whatever is missing stays as written. */
export interface PlaceWords {
  what?: string;
  story?: string;
  nudge?: string;
  why?: Partial<Record<Mood, string>>;
  /** The lines of its moments, in order. */
  moments?: string[];
}

/** The place in those words. */
export function withWords(o: Option, w: PlaceWords | undefined): Option {
  if (!w) return o;
  return {
    ...o,
    ...(w.what ? { what: w.what } : {}),
    ...(w.story ? { story: w.story } : {}),
    ...(w.nudge && o.nudge ? { nudge: w.nudge } : {}),
    // Spread over the English, so the first mood stays first.
    ...(w.why && o.why ? { why: { ...o.why, ...w.why } } : {}),
    ...(w.moments && o.moments ? { moments: o.moments.map((m, i) => ({ ...m, line: w.moments![i] ?? m.line })) } : {}),
  };
}

export interface City {
  id: string;
  name: string;
  /** Appended to place names for map searches, e.g. "Madison, WI". */
  label: string;
  tz: string;
  center: LatLng;
  centerName: string;
  /** Other places to measure travel from, for people who'd rather not share a location. */
  starts: { name: string; lat: number; lng: number }[];
}

/** A landmark the model knows how to build. Positions are miles east and north of the center. */
export interface Landmark {
  name: string;
  kind:
    | 'stadium' | 'arena' | 'coliseum' | 'terrace' | 'union' | 'tower' | 'hall' | 'glasshouse' | 'airport' | 'woods'
    // The smaller ones (src/ui/scene-landmarks.ts).
    | 'zoo' | 'shops' | 'mall' | 'mustard' | 'brewery' | 'hatchery' | 'lab' | 'playground' | 'boathouse' | 'lodge' | 'prow' | 'ballpark' | 'ground' | 'airstrip'
    // And one that is a small town of its own (src/ui/scene-campus.ts).
    | 'campus';
  east: number;
  north: number;
  /** Radians, counter-clockwise from east, for things with a front. */
  turn?: number;
  /** Miles, for woods and anything else with an extent. */
  radius?: number;
  /** For woods that are mostly marsh or prairie: how much of a full stand of trees there is, 0 to 1. */
  trees?: number;
  /** For a campus: its buildings. x is miles east and z miles north of its middle, `w` how long the building is, `turn` as above. */
  halls?: {
    name: string; x: number; z: number; w: number; turn?: number; color?: string; roof?: string;
    kind: 'prairie' | 'learning' | 'buried' | 'burrow' | 'barn' | 'stable' | 'treehouse' | 'station' | 'castle' | 'keep' | 'dome' | 'great'
      | 'emerald' | 'onion' | 'factory' | 'timber' | 'cards' | 'moated' | 'desert' | 'island' | 'saucer';
  }[];
  /** Which of its buildings are joined by a glass skyway, by name. */
  links?: [string, string][];
  /** What lies between them: lines of [x, z, …], or for trees and solar panels the two corners of a rectangle. */
  grounds?: { kind: 'road' | 'path' | 'water' | 'trees' | 'solar'; line: number[]; w?: number; color?: string }[];
}

/**
 * The lay of the land, for the 3D model. Everything is in miles east and
 * north of the city center, as flat [east, north, east, north, …] lists.
 */
/** Where the camera looks (miles east and north), the bearing it faces, degrees it looks down, how many miles off it stands, and how high up it looks (0 if left out). */
export type FlyView = [east: number, north: number, bearing: number, tilt: number, miles: number, up?: number];

/**
 * One scene of the flyover (src/ui/tour.tsx): a place, the part of town it's in, how long it is held (seconds), and how
 * it is filmed. Whatever changes does so at one steady pace from `from` to `to`.
 * - `from`, `to`: the camera itself moves, from one view to another: a glide down a street, a push in, a rise, a turn round something.
 * - `stand`: the camera stays put at a spot (miles east and north, and how high) and turns its head or its lens: the bearing, the
 *   tilt, and how long the lens is (1 is the usual one, 3 brings things three times nearer). `focus` is how far off the subject is.
 * - `follow`: it keeps with something that moves: the way it faces, tilt, miles off, how far above. The way it faces is
 *   counted from the way the boat or the plane is heading and, for the balloon, from the way to the middle of town;
 *   for the train it is a compass bearing.
 *   With no name of its own, a boat's scene takes its lake's; on a frozen lake it is an ice shanty; with neither, it's left out.
 */
export type FlyScene = { name: string; area: string; seconds?: number } & (
  | { from: FlyView; to: FlyView }
  | { stand: [east: number, north: number, up: number]; from: FlyLook; to: FlyLook; focus?: number }
  | { follow: 'boat' | 'train' | 'plane' | 'balloon'; from: FlyChase; to: FlyChase }
);
export type FlyLook = [bearing: number, tilt: number, lens: number];
export type FlyChase = [bearing: number, tilt: number, miles: number, up?: number];

export interface CityShape {
  /** What the building at the center is called when tapped. */
  centerLabel: string;
  lakes: { name: string; outline: number[] }[];
  rivers: number[][];
  /** Smaller streams, drawn narrower. */
  creeks?: number[][];
  /** Each road is [weight, east, north, east, north, …]; weight 2 is a highway. */
  roads: number[][];
  landmarks: Landmark[];
  /**
   * Buildings worth recognising, placed by hand. Sizes are in model units
   * (miles across, and a stylised height), not surveyed. One with a `look`
   * is drawn in full (scene-civic.ts) instead of as a block.
   */
  buildings?: { name: string; east: number; north: number; turn?: number; w: number; d: number; h: number; color: string; style?: 'slab' | 'stepped' | 'glass' | 'stacks' | 'dome' | 'tiled'; look?: 'mill' | 'openmall' | 'lakehotel' }[];
  /** The middles of the towns and villages around the city: a few blocks of low buildings each. `h` is how low and how high; `lot` how far apart they stand (0.074). */
  districts?: { name: string; east: number; north: number; radius: number; turn?: number; h: [number, number]; lot?: number; colors?: string[] }[];
  /**
   * Where people live: a grid of squares `cell` miles across, rows from the south, columns from the west, starting at
   * `east`, `north`. Each digit is how thick the houses stand, 0 to 9. Without it they fill a circle (`urbanRadius`).
   */
  town?: { east: number; north: number; cell: number; rows: string[] };
  /** The airport's real layout, if the city has one worth drawing. Outlines are closed rings. */
  airfield?: { runways: { ref: string; line: number[] }[]; taxiways: number[][]; aprons: number[][]; terminals: number[][] };
  /** Places hung with coloured lights around the holidays, beyond the central square. */
  holidayLights?: { name: string; east: number; north: number; radius: number }[];
  /** Streets run round the central square, and the roads that arrive there end on them. */
  square?: boolean;
  /**
   * The street everyone walks: lined with small shops, lights strung across it. From the edge of the square
   * (or wherever `from` is) to `to`, with a green at the far end, `mall` miles long. `real` is where the map has its
   * two ends, if it had to be drawn elsewhere to make room for the square; pins for places on it follow it there.
   */
  promenade?: {
    name: string; from: [east: number, north: number]; to: [east: number, north: number]; mall?: number; colors: string[];
    real?: { from: [east: number, north: number]; to: [east: number, north: number] };
    /** Where other streets cross, in miles from its start. */
    crossings?: number[];
    /**
     * The buildings on it that people know by name. `x` is miles from its start to the middle of the building, `side`
     * 1 for the left going from `from` to `to`, `w` how wide its front is, and `back` how far behind the shops' line it stands.
     */
    stops?: { name: string; kind: 'theatre' | 'arts' | 'gallery' | 'library' | 'castle' | 'chapel' | 'tavern'; x: number; side: 1 | -1; w: number; back?: number; sign?: string }[];
  };
  /**
   * The neighbourhoods' own shopping streets. Each follows the road that passes nearest its two ends, with shops and a
   * few houses down both sides. The `stops` are buildings people know, at their real addresses: which point of the road
   * they stand at and on which side comes from there (or from `side`: 1 is the left going from `from` to `to`).
   * A city that has them also gets its near neighbourhoods filled in with more houses.
   */
  mainStreets?: {
    name: string; from: [east: number, north: number]; to: [east: number, north: number]; colors: string[];
    stops?: { name: string; kind: 'cinema' | 'turret' | 'diner' | 'row' | 'grocer' | 'bar' | 'dairy' | 'mural' | 'cottage' | 'arched' | 'columns' | 'tavern'; east: number; north: number; w: number; side?: 1 | -1; sign?: string; color?: string }[];
  }[];
  /** Parts of town that are built their own way. Each is everything within `reach` miles of a line. */
  quarters?: { name: string; style: 'painted' | 'campus' | 'warehouse'; line: number[]; reach: number }[];
  /** Open ground that isn't lawn: tall grass and flowers, or reeds and standing water. */
  grounds?: { name: string; kind: 'prairie' | 'marsh'; east: number; north: number; radius: number }[];
  /** High ground beyond the edge of town: how far across from the middle, and how high (drawn, not surveyed). */
  hills?: { east: number; north: number; radius: number; height: number }[];
  /** Small things to come across. No people among them: the model leaves people out on purpose. */
  secrets?: { kind: 'flamingos' | 'cranes' | 'liberty' | 'serpent'; name: string; east: number; north: number; turn?: number }[];
  /** The place (by id) whose opening hours say when the market is set up on the central square. */
  marketPlace?: string;
  /** What the camera goes to see when the opening screen is left alone: a few reels of scenes, one reel each time. */
  flyover?: FlyScene[][];
  /** The street grid's angle downtown, radians. */
  gridTurn: number;
  /** Roughly how far out the houses go. */
  urbanRadius: number;
}
