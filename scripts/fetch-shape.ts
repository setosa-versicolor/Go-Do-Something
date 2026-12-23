// Rebuilds the roads, the river and the lie of the houses in src/cities/madison/shape.json from OpenStreetMap
// (© OpenStreetMap contributors, ODbL). Run by hand (npm run shape); the lakes and the airfield are left as they are.
//
// The map holds a road as hundreds of short pieces, two of each where it is divided. Rather than stitch those, each road
// below is named with a few points along it, and the shortest way through the map's own junctions between them, keeping
// to that road, is its line. So a road is one unbroken line from end to end, whatever the pieces were.
//
// `--cache <folder>` keeps what the map servers sent, and uses it next time.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { city } from '../src/cities/madison/city';
import { offsetMiles } from '../src/core/geo';

const FILE = 'src/cities/madison/shape.json';
const BOX = '42.93,-89.62,43.22,-89.14';
const HOSTS = ['overpass-api.de/api', 'maps.mail.ru/osm/tools/overpass/api', 'overpass.kumi.systems/api', 'overpass.private.coffee/api'];

interface Way { type: string; id: number; nodes?: number[]; geometry: { lat: number; lon: number }[]; tags?: Record<string, string> }
type Pt = [number, number];

const at = process.argv.indexOf('--cache');
const cache = at > 0 ? process.argv[at + 1] : undefined;

async function overpass(name: string, query: string): Promise<Way[]> {
  const kept = cache && join(cache, `${name}.json`);
  if (kept && existsSync(kept)) return JSON.parse(readFileSync(kept, 'utf8')).elements;
  for (const host of HOSTS) {
    try {
      const res = await fetch(`https://${host}/interpreter`, {
        method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:60];${query}` }), signal: AbortSignal.timeout(100_000),
        headers: { 'user-agent': 'do-something-madison shape build' },
      });
      const text = await res.text();
      const elements = res.ok ? (JSON.parse(text).elements as Way[]) : [];
      if (!elements.length) throw new Error(`${res.status}, nothing in it`);
      if (kept) writeFileSync(kept, text);
      return elements;
    } catch (e) {
      console.warn(`${host}: ${(e as Error).message.slice(0, 120)}`);
    }
  }
  throw new Error(`no map server answered for ${name}; try again later`);
}

const miles = (p: { lat: number; lon: number }): Pt => {
  const { east, north } = offsetMiles(city.center, { lat: p.lat, lng: p.lon });
  return [east, north];
};
const gap = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Drop the points a line can do without: none it loses was further than `slack` miles from what is left. */
function simplify(pts: Pt[], slack: number): Pt[] {
  if (pts.length < 3) return pts;
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const len = gap(a, b);
  let far = 0;
  let where = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len ** 2)) : 0;
    const d = gap(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    if (d > far) [far, where] = [d, i];
  }
  if (far <= slack) return [a, b];
  return [...simplify(pts.slice(0, where + 1), slack).slice(0, -1), ...simplify(pts.slice(where), slack)];
}
const flat = (pts: Pt[]) => pts.flatMap((p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]);

// ---------------------------------------------------------------- the roads

/** Weight (2 is a highway), what the map calls it, and a few points along it as latitude, longitude. */
const ROADS: [weight: 1 | 2, name: string, is: RegExp, along: Pt[]][] = [
  [2, 'The Beltline', /\bUS 12\b/, [[43.215, -89.587], [43.046, -89.3], [43.035, -89.15]]],
  [2, 'I-39/90', /\bI 90\b/, [[43.215, -89.31], [42.98, -89.14]]],
  [2, 'Highway 30 and I-94', /\bWI 30\b|\bI 94\b/, [[43.106, -89.343], [43.103, -89.3], [43.102, -89.26], [43.105, -89.15]]],
  [2, 'US 14 south', /\bUS 14\b/, [[43.036, -89.39], [42.94, -89.39]]],
  [2, 'Verona Road', /\bUS (18|151)\b|Verona Road/, [[43.044, -89.4525], [42.985, -89.6]]],
  [2, 'US 151 north', /\bUS 151\b/, [[43.135, -89.292], [43.205, -89.185]]],
  // The bridge: down Blair Street to the lake, along it, and over Monona Bay to the Beltline.
  [1, 'John Nolen Drive', /John Nolen|Blair Street/, [[43.0805, -89.3755], [43.0716, -89.3795], [43.062, -89.3855], [43.0535, -89.379], [43.0465, -89.3695]]],
  [1, 'East Washington Avenue', /East Washington/, [[43.0765, -89.382], [43.1, -89.351], [43.135, -89.292]]],
  [1, 'West Washington Avenue', /West Washington/, [[43.073, -89.386], [43.0675, -89.3935], [43.0665, -89.4]]],
  [1, 'Proudfit and North Shore', /Proudfit|North Shore/, [[43.0668, -89.3945], [43.0645, -89.39], [43.0675, -89.384]]],
  [1, 'University Avenue', /University Avenue|Campus Drive|\bUS 14\b/, [[43.0733, -89.396], [43.0735, -89.42], [43.0765, -89.46], [43.094, -89.505], [43.0945, -89.53], [43.0935, -89.6]]],
  [1, 'Park Street', /Park Street/, [[43.0733, -89.4005], [43.055, -89.398], [43.036, -89.392]]],
  [1, 'Regent and Monroe', /Regent Street|Monroe Street|Nakoma/, [[43.0672, -89.4], [43.0655, -89.4165], [43.054, -89.43], [43.045, -89.4505]]],
  [1, 'East Johnson Street', /Johnson Street/, [[43.0725, -89.396], [43.0775, -89.3835], [43.095, -89.36], [43.104, -89.3545]]],
  [1, 'Packers and Northport', /Packers|Northport|\bWI 113\b/, [[43.103, -89.354], [43.125, -89.352], [43.138, -89.38], [43.18, -89.4]]],
  [1, 'Stoughton Road', /Stoughton Road|\bUS 51\b/, [[43.21, -89.325], [43.047, -89.304], [42.95, -89.27]]],
  [1, 'Atwood Avenue', /Atwood|Winnebago|Williamson/, [[43.0768, -89.376], [43.09, -89.355], [43.093, -89.343], [43.0895, -89.327]]],
  [1, 'Monona Drive', /Monona Drive/, [[43.0895, -89.327], [43.07, -89.325], [43.046, -89.325]]],
  [1, 'Cottage Grove Road', /Cottage Grove/, [[43.0855, -89.326], [43.087, -89.29], [43.088, -89.24]]],
  [1, 'Fish Hatchery Road', /Fish Hatchery/, [[43.059, -89.4], [43.036, -89.411], [43.0, -89.425], [42.95, -89.43]]],
  [1, 'Rimrock Road', /Rimrock|County Road MM|\bCTH MM\b/, [[43.051, -89.377], [43.03, -89.383]]],
  [1, 'Mineral Point Road', /Mineral Point/, [[43.065, -89.447], [43.0605, -89.5], [43.06, -89.56]]],
  [1, 'Midvale Boulevard', /Midvale/, [[43.0757, -89.451], [43.045, -89.453]]],
  [1, 'Whitney Way', /Whitney Way/, [[43.0775, -89.474], [43.04, -89.474]]],
  [1, 'Gammon Road', /Gammon/, [[43.078, -89.501], [43.045, -89.5]]],
  [1, 'McKee Road', /McKee|County Road PD|\bCTH PD\b/, [[43.0165, -89.424], [43.0165, -89.47], [43.016, -89.53]]],
  [1, 'Allen and Century', /Allen Boulevard|Century Avenue|County Road M\b|\bCTH M\b/, [[43.0865, -89.4865], [43.103, -89.488], [43.108, -89.512], [43.108, -89.525]]],
  [1, 'Around Mendota', /County Road (M|Q)\b|\bCTH M\b|Century|Willow/, [[43.105, -89.488], [43.122, -89.46], [43.148, -89.43], [43.146, -89.4]]],
  [1, 'Parmenter Street', /Parmenter/, [[43.0945, -89.5125], [43.108, -89.513]]],
  [1, 'Verona Avenue', /Verona Avenue|Main Street/, [[42.994, -89.52], [42.99, -89.54], [42.9875, -89.565]]],
  [1, 'Main Street, Sun Prairie', /Main Street|\bWI 19\b/, [[43.183, -89.255], [43.183, -89.213], [43.183, -89.18]]],
];

const ways = await overpass('roads', `way(${BOX})[highway~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"];out body geom qt;`);
const place = new Map<number, Pt>();
const links = new Map<number, { to: number; far: number; way: Way }[]>();
for (const w of ways) {
  w.nodes!.forEach((n, i) => {
    place.set(n, miles(w.geometry[i]!));
    if (i === 0) return;
    const p = w.nodes![i - 1]!;
    const far = gap(place.get(p)!, place.get(n)!);
    for (const [a, b] of [[p, n], [n, p]] as const) links.set(a, [...(links.get(a) ?? []), { to: b, far, way: w }]);
  });
}

/** Whether this piece is the road we're following. Its ramps carry its number too, and aren't. */
const on = (is: RegExp, w: Way) => !/_link/.test(w.tags!.highway!) && is.test(`${w.tags!.name ?? ''} ; ${w.tags!.ref ?? ''}`);

/** A divided road is two lines a few yards apart: from each point of a road, the points of it just across the median. */
function across(own: number[]): Map<number, number[]> {
  const cell = (p: Pt, dx = 0, dy = 0) => `${Math.floor(p[0] / 0.03) + dx},${Math.floor(p[1] / 0.03) + dy}`;
  const grid = new Map<string, number[]>();
  for (const n of own) grid.set(cell(place.get(n)!), [...(grid.get(cell(place.get(n)!)) ?? []), n]);
  return new Map(own.map((n) => {
    const p = place.get(n)!;
    const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => grid.get(cell(p, dx, dy)) ?? []));
    return [n, near.filter((o) => o !== n && gap(place.get(o)!, p) < 0.03)];
  }));
}

/**
 * The way from one junction to another, strongly preferring the road itself: leaving it costs eight times the distance.
 * Stepping over the median is allowed, at the price of a third of a mile, so it happens once if it must and not to cut corners.
 */
function follow(from: number, to: number, is: RegExp, over: Map<number, number[]>): number[] {
  const best = new Map([[from, 0]]);
  const back = new Map<number, number>();
  const done = new Set<number>();
  const open: [number, number][] = [[0, from]];
  while (open.length) {
    open.sort((a, b) => b[0] - a[0]);
    const [cost, n] = open.pop()!;
    if (done.has(n)) continue;
    done.add(n);
    if (n === to) break;
    const next = [...(links.get(n) ?? []).map((l) => [l.to, l.far * (on(is, l.way) ? 1 : 8)] as const), ...(over.get(n) ?? []).map((o) => [o, 0.33] as const)];
    for (const [o, price] of next) {
      if (cost + price >= (best.get(o) ?? Infinity)) continue;
      best.set(o, cost + price);
      back.set(o, n);
      open.push([cost + price, o]);
    }
  }
  if (to !== from && !back.has(to)) throw new Error('no way through');
  const path = [to];
  while (path[0] !== from) path.unshift(back.get(path[0]!)!);
  return path;
}

const roads: number[][] = [];
for (const [weight, name, is, along] of ROADS) {
  const own = new Set(ways.filter((w) => on(is, w)).flatMap((w) => w.nodes!));
  const stops = along.map(([lat, lng]) => {
    const p = miles({ lat, lon: lng });
    let best = -1;
    for (const n of own) if (best < 0 || gap(place.get(n)!, p) < gap(place.get(best)!, p)) best = n;
    if (best < 0) throw new Error(`${name}: nothing on the map is called that`);
    const off = gap(place.get(best)!, p);
    if (off > 0.35) console.warn(`${name}: ${lat}, ${lng} is ${off.toFixed(2)} miles off the road`);
    return best;
  });
  const over = across([...own]);
  const path = stops.slice(1).flatMap((s, i) => follow(stops[i]!, s, is, over).slice(i ? 1 : 0));
  const pts = simplify(path.map((n) => place.get(n)!), 0.006);
  const long = path.slice(1).reduce((sum, n, i) => sum + gap(place.get(path[i]!)!, place.get(n)!), 0);
  let off = 0;
  path.slice(1).forEach((n, i) => {
    const hop = links.get(path[i]!)!.filter((l) => l.to === n);
    if (hop.length && !hop.some((l) => on(is, l.way))) off += hop[0]!.far;
  });
  console.log(`${name}: ${long.toFixed(1)} miles, ${pts.length} points${off > 0.05 ? `, ${off.toFixed(2)} of them on other roads` : ''}`);
  roads.push([weight, ...flat(pts)]);
}

// A side road often stops at the ramps or the far carriageway of the one it runs into, a hair short of its line here.
// Carry each loose end on to the nearest road, if there is one close by.
for (const r of roads) {
  for (const tail of [false, true]) {
    const i = tail ? r.length - 2 : 1;
    const end: Pt = [r[i]!, r[i + 1]!];
    let best: Pt = end;
    let near = Infinity;
    for (const o of roads) {
      if (o === r) continue;
      for (let k = 1; k + 3 < o.length; k += 2) {
        const [ax, ay, bx, by] = [o[k]!, o[k + 1]!, o[k + 2]!, o[k + 3]!];
        const len = (bx - ax) ** 2 + (by - ay) ** 2;
        const t = len ? Math.max(0, Math.min(1, ((end[0] - ax) * (bx - ax) + (end[1] - ay) * (by - ay)) / len)) : 0;
        const p: Pt = [ax + (bx - ax) * t, ay + (by - ay) * t];
        if (gap(p, end) < near) [near, best] = [gap(p, end), p];
      }
    }
    if (near > 0.004 && near < 0.3) r.splice(tail ? r.length : 1, 0, ...flat([best]));
  }
}

// ---------------------------------------------------------------- the river

const river = await overpass('river', `way(${BOX})[waterway=river][name="Yahara River"];out body geom qt;`);
/** End to end, in whatever order they come. */
const chains: Pt[][] = river.map((w) => w.geometry.map(miles));
for (let i = 0; i < chains.length; i++) {
  for (let j = i + 1; j < chains.length; j++) {
    const [a, b] = [chains[i]!, chains[j]!];
    const joined = gap(a[a.length - 1]!, b[0]!) < 0.002 ? [...a, ...b.slice(1)] : gap(b[b.length - 1]!, a[0]!) < 0.002 ? [...b, ...a.slice(1)] : null;
    if (!joined) continue;
    chains[i] = joined;
    chains.splice(j, 1);
    j = i; // start again: the longer piece may meet one already passed over
  }
}
const rivers = chains.map((c) => flat(simplify(c, 0.01)));

// ---------------------------------------------------------------- where the houses are

const CELL = 0.25;
const X0 = -11;
const Y0 = -9;
const COLS = 88;
const ROWS = 72;
const streets = await overpass('streets', `way(${BOX})[highway~"^(residential|living_street)$"];out ids geom qt;`);
const length = new Float64Array(COLS * ROWS);
for (const s of streets) {
  const pts = s.geometry.map(miles);
  pts.slice(1).forEach((b, i) => {
    const a = pts[i]!;
    const steps = Math.ceil(gap(a, b) / 0.03);
    for (let k = 0; k < steps; k++) {
      const c = Math.floor((a[0] + ((b[0] - a[0]) * (k + 0.5)) / steps - X0) / CELL);
      const r = Math.floor((a[1] + ((b[1] - a[1]) * (k + 0.5)) / steps - Y0) / CELL);
      if (c >= 0 && r >= 0 && c < COLS && r < ROWS) length[r * COLS + c]! += gap(a, b) / steps;
    }
  });
}
// A full city neighborhood has about a mile and a quarter of side street to the quarter-mile square: that's a 9.
const rows = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => Math.min(9, Math.round((length[r * COLS + c]! / 1.25) * 9))).join(''));

const shape = JSON.parse(readFileSync(FILE, 'utf8'));
writeFileSync(FILE, JSON.stringify({ ...shape, rivers, roads, town: { east: X0, north: Y0, cell: CELL, rows } }));
console.log(`${roads.length} roads, ${rivers.length} pieces of river, ${rows.join('').replace(/0/g, '').length} quarter-mile squares with houses in them`);
