// The main streets of the neighbourhoods: for Madison, Willy Street, Atwood Avenue and Monroe Street. Each follows its
// real road. Down both sides stand a few shops wall to wall, then a porch or two, then shops again, the way those
// streets go, and the buildings people know (`stops`) stand at their own addresses, on their own side of the road.
//
// The plan (`planMain`) is worked out apart from the drawing, so a test can walk it.

import * as THREE from 'three';
import type { CityShape } from '../core/types';
import { createKit, type Kit, type Town } from './scene-landmarks';
import { afterDark, atDoor, hang, KERB, shopfront, umbrella, type Paints } from './scene-street';

type MainStreet = NonNullable<CityShape['mainStreets']>[number];
type Stop = NonNullable<MainStreet['stops']>[number];
interface Spot { east: number; north: number; turn: number }
type OnSide = Spot & { side: 1 | -1 };

export interface MainPlan {
  street: MainStreet;
  /** The stretch of road it follows, a point every hundredth of a mile. */
  path: Spot[];
  /** Everything stands on the middle of the road, at its own point along it, and reaches back from there to its `side`. */
  stops: (Stop & OnSide & { middle: [east: number, north: number] })[];
  shops: (OnSide & { lot: number; n: number })[];
  /** Houses between the shops, facing the road. */
  homes: Spot[];
}

/** The city less what is only being tried out: the main streets, and the landmarks that came with them. */
export const withoutTrials = ({ mainStreets: _, ...shape }: CityShape): CityShape => ({ ...shape, landmarks: shape.landmarks.filter((m) => !m.trial) });

/** How far the buildings reach back from the middle of the road. */
export const BACK = 0.074;
const STEP = 0.01;
/** The top of the pavement, a kerb above the road (which lies at 0.02). Floors are level with it, or the road would hide the doors. */
export const FLOOR = 0.0215;
const DEEP: Record<Stop['kind'], number> = { cinema: 0.062, turret: 0.046, diner: 0.046, row: 0.029, grocer: 0.046, bar: 0.042, dairy: 0.044, mural: 0.044, cottage: 0.046, arched: 0.044, columns: 0.05, tavern: 0.046 };
/** How high each stands above the pavement, for its name to float over. */
export const HEIGHT: Record<Stop['kind'], number> = { cinema: 0.1, turret: 0.066, diner: 0.05, row: 0.058, grocer: 0.045, bar: 0.052, dairy: 0.054, mural: 0.056, cottage: 0.052, arched: 0.062, columns: 0.09, tavern: 0.054 };

/** The part of a road between the two ends of the street, evenly stepped. */
function follow(roads: number[][], from: readonly [number, number], to: readonly [number, number]): Spot[] {
  let best: { miss: number; pts: [number, number][] } | null = null;
  for (const line of roads) {
    const pts: [number, number][] = [];
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, ay, bx, by] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (STEP / 4)));
      for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
    if (pts.length < 8) continue;
    const near = (p: readonly [number, number]) => pts.reduce((m, q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d < m.d ? { d, i } : m; }, { d: Infinity, i: 0 });
    const [a, b] = [near(from), near(to)];
    if (best && a.d + b.d >= best.miss) continue;
    best = { miss: a.d + b.d, pts: a.i <= b.i ? pts.slice(a.i, b.i + 1) : pts.slice(b.i, a.i + 1).reverse() };
  }
  if (!best || best.miss > 0.15) return [];
  const even: [number, number][] = [];
  let run = STEP;
  best.pts.forEach((p, i) => {
    if (i) run += Math.hypot(p[0] - best!.pts[i - 1]![0], p[1] - best!.pts[i - 1]![1]);
    if (run < STEP) return;
    run -= STEP;
    even.push(p);
  });
  // Which way it runs is taken over a building's width, so that a bend turns the shops with it little by little.
  return even.map(([east, north], i) => {
    const [a, b] = [even[Math.max(0, i - 3)]!, even[Math.min(even.length - 1, i + 3)]!];
    return { east, north, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  });
}

/** The spot this far back from a point on the road. */
export const back = (s: OnSide, z: number): [east: number, north: number] => [s.east - Math.sin(s.turn) * z * s.side, s.north + Math.cos(s.turn) * z * s.side];

/** Where everything on a main street stands. `free` says whether there is room for a building at a spot. */
export function planMain(street: MainStreet, roads: number[][], free: (east: number, north: number) => boolean, rand: () => number): MainPlan {
  const path = follow(roads, street.from, street.to);
  const plan: MainPlan = { street, path, stops: [], shops: [], homes: [] };
  if (path.length < 8) return plan;
  /** Between two points of the path, not at the nearer one: walls that are meant to stand a hair apart must. */
  const at = (d: number): Spot => {
    const i = Math.max(0, Math.min(path.length - 2, Math.floor(d / STEP)));
    const [a, b, f] = [path[i]!, path[i + 1]!, d / STEP - i];
    const bend = Math.atan2(Math.sin(b.turn - a.turn), Math.cos(b.turn - a.turn));
    return { east: a.east + (b.east - a.east) * f, north: a.north + (b.north - a.north) * f, turn: a.turn + bend * f };
  };
  const taken: Record<1 | -1, [number, number][]> = { 1: [], [-1]: [] };
  const placed = (street.stops ?? []).map((s) => {
    const i = path.reduce((m, p, k) => (Math.hypot(p.east - s.east, p.north - s.north) < Math.hypot(path[m]!.east - s.east, path[m]!.north - s.north) ? k : m), 0);
    const p = path[i]!;
    const side: 1 | -1 = s.side ?? ((s.north - p.north) * Math.cos(p.turn) - (s.east - p.east) * Math.sin(p.turn) >= 0 ? 1 : -1);
    return { s, side, d: i * STEP };
  });
  // They are drawn larger than life, so near neighbours shuffle along, half each, until there is room, and stay in order.
  for (const side of [1, -1] as const) {
    const row = placed.filter((p) => p.side === side).sort((a, b) => a.d - b.d);
    for (let pass = 0; pass < 40; pass++) {
      for (let i = 0; i + 1 < row.length; i++) {
        const [a, b] = [row[i]!, row[i + 1]!];
        const over = (a.s.w + b.s.w) / 2 + 0.004 - (b.d - a.d);
        if (over > 0) [a.d, b.d] = [a.d - over / 2, b.d + over / 2];
      }
    }
  }
  for (const { s, side, d } of placed) {
    const spot = { ...at(d), side };
    taken[side].push([d - s.w / 2, d + s.w / 2]);
    plan.stops.push({ ...s, ...spot, middle: back(spot, KERB + DEEP[s.kind] / 2) });
  }
  const long = (path.length - 1) * STEP;
  let n = 0;
  for (const side of [1, -1] as const) {
    let last: { rear: [number, number]; w: number } | null = null;
    let left = 2 + Math.floor(rand() * 3);
    /** Room for something this wide starting here, or how far to go to get past what's in the way. */
    const blocked = (d: number, w: number) => taken[side].find(([a, b]) => d < b + 0.003 && d + w > a - 0.003);
    for (let d = 0.01; d < long - 0.02;) {
      const lot = 0.037 + rand() * 0.007;
      const home = left <= 0;
      const w = home ? 0.068 : lot;
      const stop = blocked(d, w);
      if (stop) {
        // A sliver before a building people know is its yard.
        d = Math.max(d + 0.004, stop[1] + 0.004);
        continue;
      }
      const spot = { ...at(d + w / 2), side };
      const rear = back(spot, BACK);
      // On the inside of a bend the backs would run into one another: move along until they don't.
      const close = (o: [number, number], room: number) => Math.hypot(rear[0] - o[0], rear[1] - o[1]) < room;
      const pinched = (last && close(last.rear, (w + last.w) / 2 - 0.0002)) || plan.stops.some((s) => s.side === side && close(back(s, BACK), (w + s.w) / 2));
      if (pinched) {
        d += 0.002;
        continue;
      }
      if (d + w > long || !free(...back(spot, KERB + 0.024)) || !free(...rear)) {
        d += 0.02;
        continue;
      }
      last = { rear, w };
      if (home) {
        const [east, north] = back(spot, KERB + 0.037);
        // The porch is on a house's right as it lies along the road, so across the road it is turned about.
        plan.homes.push({ east, north, turn: spot.turn + (side === 1 ? 0 : Math.PI) });
        if (--left < -Math.floor(rand() * 2)) left = 3 + Math.floor(rand() * 3);
        d += w;
      } else {
        plan.shops.push({ ...spot, lot, n: n++ });
        d += lot;
        // After the last of a few shops a side street comes in.
        if (--left <= 0) d += 0.012;
      }
    }
  }
  return plan;
}

/** Whether a spot is within `pad` of what stands on one of these streets. */
export const besideMain = (plans: MainPlan[]) => {
  // Asked of every house and tree in the city, nearly all of them nowhere near: a street's outer limits settle those.
  const streets = plans.filter((p) => p.path.length).map(({ path }) => {
    const [e, n] = [path.map((q) => q.east), path.map((q) => q.north)];
    return { path, west: Math.min(...e), east: Math.max(...e), south: Math.min(...n), north: Math.max(...n) };
  });
  return (east: number, north: number, pad: number) => {
    const reach = BACK + pad;
    return streets.some((s) => east > s.west - reach && east < s.east + reach && north > s.south - reach && north < s.north + reach
      && s.path.some((q) => (q.east - east) ** 2 + (q.north - north) ** 2 < reach * reach));
  };
};

const TRIM = '#f6f0e2';
const PANE = '#54697a';

/** A butterfly flat on a wall: two wings a side, and a body. */
function butterfly(p: Paints, x: number, y: number, z: number, s: number, upper: string, lower: string) {
  for (const way of [-1, 1]) {
    const w = way * s;
    p.k.solid([x, y, z, x + w, y + s * 0.95, z, x + w * 1.1, y + s * 0.1, z], upper);
    p.k.solid([x, y, z, x + w * 0.85, y - s * 0.05, z, x + w * 0.62, y - s * 0.8, z], lower);
  }
  p.k.box(x, y, z, s * 0.16, s * 1.15, 0.0009, '#2b2430');
}

/**
 * Each builder's x runs along the road from the building's middle, d back from the edge of the pavement, and y up from it.
 * To someone across the road, looking at the building, +x is to the right on side 1 and to the left on side −1.
 */
const BUILD: Record<Stop['kind'], (p: Paints, s: Stop & OnSide) => void> = {
  // The Barrymore: buff brick under a green octagonal dome, a tall arched window over a white marquee, a low wing of
  // shops to each side under green tile, and the hall behind.
  cinema(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, buff, tile] = [s.w, '#c6a57a', '#2f9c86'];
    f.block(0, 0.0435, w * 0.8, 0.036, 0.043, '#b28f66');
    for (const way of [-1, 1]) {
      const x = way * w * 0.335;
      f.block(x, 0.013, w * 0.32, 0.024, 0.0265, buff);
      f.glass(x, 0.0105, 0.0005, w * 0.26, 0.013, 0.002, PANE);
      const [a, b] = [x - w * 0.155, x + w * 0.155];
      p.k.solid([a, 0.0262, f.z(0.0006), b, 0.0262, f.z(0.0006), b, 0.0188, f.z(-0.0068), a, 0.0262, f.z(0.0006), b, 0.0188, f.z(-0.0068), a, 0.0188, f.z(-0.0068)], tile);
      f.box(x, 0.0275, 0.0014, w * 0.33, 0.0026, 0.0034, '#e6d3ab');
    }
    // The tower.
    f.box(0, 0.0355, 0.0125, 0.0262, 0.071, 0.0262, buff);
    f.box(0, 0.0716, 0.0125, 0.0292, 0.0028, 0.0292, '#e6d3ab');
    f.glass(0, 0.0545, -0.0012, 0.0082, 0.024, 0.0014, PANE);
    p.glass.drum(0, 0.0655, f.z(-0.0005), 0.0041, 0.0041, 0.0016, PANE, 10);
    for (const x of [-0.0062, 0.0062]) f.box(x, 0.0535, -0.0012, 0.0019, 0.03, 0.0026, '#ecdcb8');
    for (const [y, r1, r0, h, c] of [[0.073, 0.0138, 0.0138, 0.0045, buff], [0.0775, 0.0128, 0.0148, 0.0055, tile], [0.083, 0.0084, 0.0128, 0.0052, tile], [0.0882, 0.0008, 0.0084, 0.0033, tile]] as const) p.k.drum(0, y, f.z(0.0125), r1, r0, h, c, 8, Math.PI / 8);
    f.box(0, 0.098, 0.0125, 0.001, 0.014, 0.001, '#5b5f66');
    // The marquee, its name below it, and bulbs round the edge.
    f.box(0, 0.029, -0.0066, 0.042, 0.0098, 0.0112, '#f7f3e8');
    f.box(0, 0.0212, -0.0066, 0.045, 0.0058, 0.0124, '#6b1f3a');
    f.neon(0, 0.0345, -0.0066, 0.0436, 0.0013, 0.0126, '#ffc94d');
    f.box(0, 0.0358, -0.0066, 0.0424, 0.0014, 0.0116, '#e9e2d0');
    f.glass(0, 0.0092, -0.0014, 0.021, 0.0175, 0.0016, PANE);
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x: 0, y: 0.0212, z: f.z(-0.0134), facing: [0, -s.side], w: 0.0436, h: 0.0056, board: '#6b1f3a', edge: '#6b1f3a', ink: '#ffffff' });
    for (let i = 0; i <= 6; i++) p.k.lamp((i / 6 - 0.5) * 0.042, 0.0178, f.z(-0.0125), '#ffd98a', 0.011);
  },
  // Mickey's: two floors of cream brick, and at the corner a round tower under a grey cone, with its name in green light.
  turret(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, cream] = [s.w, '#cdb685'];
    p.k.block(0, f.z(0.0245), w, 0.043, 0.035, cream, 0, true);
    for (const u of [-0.34, -0.06]) f.glass(w * u, 0.0258, 0.0024, 0.0082, 0.009, 0.0014, PANE);
    f.box(0, 0.0362, 0.0245, w * 1.04, 0.0042, 0.0455, '#4d4f4c');
    const x = w / 2 - 0.0065;
    p.k.drum(x, 0, f.z(0.0045), 0.0088, 0.0088, 0.043, '#d8c494', 10);
    p.glass.drum(x, 0.0255, f.z(0.0045), 0.0094, 0.0094, 0.0085, '#4a3a38', 10);
    p.k.drum(x, 0.0148, f.z(0.0045), 0.0101, 0.0101, 0.0062, '#1d2a22', 10);
    p.k.drum(x, 0.043, f.z(0.0045), 0.0118, 0.0112, 0.0024, '#4d4f4c', 10);
    p.k.drum(x, 0.0454, f.z(0.0045), 0.0003, 0.0114, 0.017, '#8a9296', 10);
    for (const u of [-0.36, -0.2, -0.04, 0.12]) f.glass(w * u, 0.0098, 0.0024, 0.0048, 0.0105, 0.0014, '#7c2f2a');
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x, y: 0.0179, z: f.z(-0.0063), facing: [0, -s.side], w: 0.0185, h: 0.0052, board: '#1d2a22', edge: '#1d2a22', ink: '#49f59a' });
  },
  // Monty's: a filling station once. Two white boxes, the taller to the left, belted in blue with white pinstripes; between
  // them a chrome fin with blue light down it; the round sign over a door set in steps of glass brick; a big gridded
  // window; blue umbrellas on the terrace, and the old pump still out front.
  diner(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, right] = [s.w, s.side];
    const [white, blue, chrome, brick] = ['#f7f5ef', '#1f4f9c', '#b9bec4', '#bcd2c8'];
    /** A place across the front, from −0.5 at its left end to 0.5 at its right. */
    const u = (t: number) => right * w * t;
    const [face, deep] = [0.0145, 0.031];
    const [tall, low] = [{ x: u(-0.29), w: w * 0.42, h: 0.0355 }, { x: u(0.21), w: w * 0.58, h: 0.0265 }];
    for (const b of [tall, low]) p.k.block(b.x, f.z(face + deep / 2), b.w, deep, b.h, white, 0, true);
    // The belts, and the pinstripes that run on from them toward the outside corners.
    const belt = (x: number, wide: number, y: number) => f.box(x, y, face + deep / 2, wide + 0.0008, 0.0034, deep + 0.0008, blue);
    belt(tall.x, tall.w, 0.0325);
    belt(tall.x, tall.w, 0.0182);
    belt(low.x, low.w, 0.0182);
    for (const [x, y] of [[-0.42, 0.0325], [-0.42, 0.0182], [0.42, 0.0182]] as const) for (const dy of [-0.0006, 0.0008]) f.box(u(x), y + dy, face - 0.0005, w * 0.14, 0.0005, 0.0006, white);
    // Windows: one up, one down, and the big one in its white grid.
    f.glass(u(-0.38), 0.0252, face - 0.0001, w * 0.17, 0.0068, 0.0012, PANE);
    f.glass(u(-0.36), 0.0092, face - 0.0001, w * 0.2, 0.0088, 0.0012, PANE);
    f.neon(u(-0.36), 0.0112, face - 0.0009, w * 0.1, 0.0009, 0.0006, '#6cc4ff');
    f.glass(u(0.33), 0.0098, face - 0.0001, w * 0.29, 0.0112, 0.0012, PANE);
    for (const t of [-0.145, -0.0725, 0, 0.0725, 0.145]) f.box(u(0.33 + t), 0.0098, face - 0.0006, 0.0007, 0.0118, 0.0012, white);
    for (const y of [0.0042, 0.0079, 0.0117, 0.0154]) f.box(u(0.33), y, face - 0.0008, w * 0.3, 0.0007, 0.0012, white);
    // The door, and the glass brick stepping in toward it.
    f.box(u(0.045), 0.0068, face - 0.0002, 0.0072, 0.0136, 0.0012, white);
    f.glass(u(0.045), 0.0066, face - 0.0008, 0.0056, 0.012, 0.0008, PANE);
    for (const way of [-1, 1]) for (const [i, y] of [0.0024, 0.0072, 0.012].entries()) p.glass.box(u(0.045) + way * (0.0036 + (0.0016 + i * 0.0009) / 2), y, f.z(face - 0.0006 - i * 0.0001), 0.0016 + i * 0.0009, 0.0047, 0.0014, brick);
    // The sign: a blue plate with a white rim, and its name across it in light.
    f.box(u(0.045), 0.0182, face - 0.0012, 0.0225, 0.0022, 0.0014, chrome);
    p.k.ball(u(0.045), 0.0188, f.z(face - 0.0018), 0.0068, white, [1, 1, 0.2]);
    p.neon.ball(u(0.045), 0.0188, f.z(face - 0.0026), 0.0061, '#2f6fd8', [1, 1, 0.2]);
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x: u(0.045), y: 0.0188, z: f.z(face - 0.0045), facing: [0, -s.side], w: 0.0148, h: 0.0038, board: blue, edge: blue, ink: '#d8f0ff' });
    // The fin.
    f.box(u(-0.085), 0.0305, face - 0.0016, 0.0032, 0.0245, 0.0046, chrome);
    p.k.drum(u(-0.085), 0.0428, f.z(face - 0.0016), 0.0004, 0.0021, 0.0024, chrome, 8);
    f.neon(u(-0.085), 0.0332, face - 0.0042, 0.0013, 0.0175, 0.0007, '#5aa8ff');
    // The terrace, behind boxes of flowers.
    for (const [i, t] of [-0.43, -0.29, -0.15].entries()) umbrella(p.k, u(t), f.z(i % 2 ? 0.0086 : 0.0062), '#2463ad', 0.92, 0.0143);
    for (const t of [-0.41, -0.26]) {
      f.box(u(t), 0.0022, -0.0012, w * 0.13, 0.0044, 0.0022, white);
      for (const [i, c] of ['#e0609a', '#f7f3ee', '#d8437f'].entries()) p.k.ball(u(t + (i - 1) * 0.042), 0.005, f.z(-0.0012), 0.0015, c, [1.3, 0.8, 0.8]);
    }
    // The pump.
    const pump = u(0.44);
    f.box(pump, 0.0022, 0.0042, 0.0044, 0.0044, 0.0036, blue);
    f.box(pump, 0.0068, 0.0042, 0.0042, 0.0048, 0.0034, white);
    f.box(pump, 0.0076, 0.0023, 0.0026, 0.0018, 0.0006, '#2b2f36');
    p.glass.ball(pump, 0.0112, f.z(0.0042), 0.0022, '#f4c93a', [1, 1, 0.6]);
  },
  // Machinery Row: a long block of cream brick on an orange stone foot, arched windows above and shop windows below,
  // and at the end toward the Capitol a round tower with battlements.
  row(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, cream, rust] = [s.w, '#d9bf86', '#b9603a'];
    p.k.block(0.004, f.z(0.0165), w - 0.008, 0.027, 0.034, cream, 0, true);
    f.box(0.004, 0.0033, 0.0165, w - 0.0064, 0.0066, 0.0288, '#c98a55');
    f.box(0.004, 0.0353, 0.0165, w - 0.0056, 0.0034, 0.0296, rust);
    f.box(0.004, 0.0198, 0.0165, w - 0.0068, 0.0016, 0.0284, '#c4a468');
    const bays = Math.round(w / 0.0135);
    for (let i = 1; i < bays; i++) {
      const x = -w / 2 + 0.0085 + ((w - 0.012) * i) / bays;
      f.glass(x, 0.0126, 0.0024, 0.0082, 0.0104, 0.0013, '#3c4a4a');
      f.glass(x, 0.0256, 0.0024, 0.0058, 0.0064, 0.0013, '#3c4a4a');
      p.glass.drum(x, 0.0281, f.z(0.0027), 0.0029, 0.0029, 0.0014, '#3c4a4a', 8);
    }
    const x = -w / 2 + 0.0075;
    p.k.drum(x, 0, f.z(0.0115), 0.0122, 0.0128, 0.0068, '#c98a55', 14);
    p.k.drum(x, 0.0068, f.z(0.0115), 0.0118, 0.0118, 0.0292, cream, 14);
    p.k.drum(x, 0.036, f.z(0.0115), 0.0134, 0.0121, 0.0034, rust, 14);
    p.k.drum(x, 0.0394, f.z(0.0115), 0.0118, 0.0118, 0.0112, cream, 14);
    for (let i = 0; i < 9; i++) p.k.box(x + Math.cos((i / 9) * 6.283) * 0.0106, 0.0522, f.z(0.0115) + Math.sin((i / 9) * 6.283) * 0.0106, 0.0036, 0.0036, 0.0036, rust);
    for (const [y, h] of [[0.0092, 0.0088], [0.0228, 0.0088]] as const) p.glass.drum(x, y, f.z(0.0115), 0.0121, 0.0121, h, '#3c4a4a', 14);
    for (let i = 0; i < 7; i++) p.k.box(x + Math.cos((i / 7) * 6.283) * 0.0119, 0.0202, f.z(0.0115) + Math.sin((i / 7) * 6.283) * 0.0119, 0.0046, 0.0268, 0.0046, cream);
  },
  // A neighbourhood grocery: wide and low, a green awning, and crates of fruit out front.
  grocer(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const w = s.w;
    f.block(0, 0.0245, w, 0.043, 0.0225, '#e4d8bd');
    f.glass(0, 0.0095, 0.0024, w * 0.88, 0.0125, 0.0015, PANE);
    p.k.solid([-w * 0.47, 0.0186, f.z(0.0024), w * 0.47, 0.0186, f.z(0.0024), w * 0.47, 0.0146, f.z(-0.0075), -w * 0.47, 0.0186, f.z(0.0024), w * 0.47, 0.0146, f.z(-0.0075), -w * 0.47, 0.0146, f.z(-0.0075)], '#3f8f5a');
    f.box(0, 0.0258, 0.0032, w * 0.72, 0.0086, 0.0026, '#2f6b4a');
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x: 0, y: 0.0258, z: f.z(0.0015), facing: [0, -s.side], w: w * 0.7, h: 0.008, board: '#2f6b4a', edge: '#e9e4c8', ink: '#fbf8ea' });
    for (const [i, c] of ['#d9483b', '#f2a530', '#7fae3f', '#8a4fa0', '#f2d13c'].entries()) {
      const x = w * (-0.36 + i * 0.18);
      f.box(x, 0.0021, -0.0042, 0.0074, 0.0042, 0.0042, '#a97b4c');
      p.k.ball(x, 0.0046, f.z(-0.0042), 0.0031, c, [1.05, 0.55, 0.6]);
    }
  },
  // A corner bar or a lunch counter: brick, red-framed windows, and its name over the door.
  bar(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const w = s.w;
    f.block(0, 0.0225, w, 0.039, 0.039, s.color ?? '#a8553f');
    f.box(0, 0.0398, 0.0037, w * 1.02, 0.0044, 0.0044, TRIM);
    f.box(0, 0.0104, 0.0022, w * 0.9, 0.0138, 0.0012, '#a5322b');
    f.glass(0, 0.0104, 0.0012, w * 0.83, 0.0112, 0.0014, PANE);
    f.box(0, 0.0104, 0.0004, 0.0062, 0.0126, 0.0012, '#a5322b');
    f.box(0, 0.0216, 0.0014, w * 0.92, 0.0066, 0.0022, '#2b2f36');
    f.neon(0, 0.0259, 0.0008, w * 0.92, 0.0011, 0.0014, '#ff8a5a');
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x: 0, y: 0.0216, z: f.z(0.0001), facing: [0, -s.side], w: w * 0.9, h: 0.0062, board: '#2b2f36', edge: '#2b2f36', ink: '#fff2cf' });
  },
  // Mickies: dark brick over a red shopfront, a white door to the flat upstairs, and the long white sign.
  dairy(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, right] = [s.w, s.side];
    f.block(0, 0.0235, w, 0.041, 0.041, '#6d4a3a');
    f.box(0, 0.0418, 0.0045, w * 1.02, 0.0034, 0.0044, '#d9ccb4');
    f.box(0, 0.0086, 0.0022, w * 0.97, 0.0172, 0.0016, '#c8323f');
    for (const x of [-0.2, 0.28]) f.glass(right * w * x, 0.0094, 0.0011, w * 0.31, 0.0108, 0.0012, PANE);
    f.glass(right * w * 0.04, 0.0082, 0.0013, w * 0.1, 0.0148, 0.0008, PANE);
    f.box(-right * w * 0.425, 0.0078, 0.0011, w * 0.08, 0.0142, 0.0012, '#f4f1e8');
    f.neon(right * w * 0.31, 0.0122, 0.0003, w * 0.17, 0.0014, 0.0008, '#ff5a4a');
    f.box(0, 0.0208, 0.0008, w * 0.99, 0.0072, 0.003, '#f7f3e8');
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x: 0, y: 0.0208, z: f.z(-0.0009), facing: [0, -s.side], w: w * 0.96, h: 0.0064, board: '#f7f3e8', edge: '#f7f3e8', ink: '#1d1a1a' });
  },
  // Bloom: a pink wall painted with butterflies over a black and white striped awning.
  mural(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const w = s.w;
    p.k.block(0, f.z(0.0235), w, 0.041, 0.043, '#e09aa4', 0, true);
    f.box(0, 0.0436, 0.0235, w * 1.02, 0.0026, 0.0422, '#2b2f36');
    f.glass(0, 0.0088, 0.0024, w * 0.8, 0.0146, 0.0012, PANE);
    for (const x of [-0.27, 0.27]) f.glass(w * x, 0.0335, 0.0024, w * 0.25, 0.0088, 0.0012, PANE);
    const n = 13;
    for (let i = 0; i < n; i++) {
      const [a, b] = [w * 0.92 * (i / n - 0.5), w * 0.92 * ((i + 1) / n - 0.5)];
      p.k.solid([a, 0.0228, f.z(0.0024), b, 0.0228, f.z(0.0024), b, 0.0172, f.z(-0.0078), a, 0.0228, f.z(0.0024), b, 0.0172, f.z(-0.0078), a, 0.0172, f.z(-0.0078)], i % 2 ? '#f7f4ec' : '#22242a');
    }
    const wall = f.z(0.0021);
    // Leaves up from the awning and down the sides, then the butterflies over them.
    for (const [i, x] of [-0.46, -0.13, 0.12, 0.45].entries()) p.k.solid([w * x - 0.0011, 0.0238, wall, w * x + 0.0011, 0.0238, wall, w * x + (i % 2 ? 0.0012 : -0.0012), 0.0305, wall], '#3f7f5a');
    for (const x of [-0.45, 0.45]) p.k.solid([w * x - 0.0014, 0.0012, wall, w * x + 0.0014, 0.0012, wall, w * x, 0.0125, wall], '#3f7f5a');
    const over = f.z(0.0016);
    butterfly(p, 0, 0.0345, over, 0.0054, '#ef8a35', '#3f6fae');
    butterfly(p, -w * 0.44, 0.0385, over, 0.0021, '#f2b63a', '#b8453a');
    butterfly(p, w * 0.45, 0.0375, over, 0.0023, '#4fb3b0', '#2f7f8a');
    butterfly(p, w * 0.3, 0.0262, over, 0.0021, '#c0559a', '#8a4fa0');
    butterfly(p, -w * 0.29, 0.0262, over, 0.0021, '#f0a53a', '#e0672f');
  },
  // Pizza Brutta: a fieldstone cottage under a steep roof of red and green tile, its door in a pointed gable; and at the
  // end of the row the big square clock on its dark red post.
  cottage(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, right] = [s.w, s.side];
    const [mid, wide] = [-right * w * 0.11, w * 0.76];
    f.block(mid, 0.0245, wide, 0.041, 0.0165, '#94836c', false);
    p.k.gable(mid, 0.0163, f.z(0.0245), wide * 0.93, 0.0215, 0.0465, '#8f4b45');
    // Stone ends standing up past the tiles, and green ones here and there among the red.
    for (const way of [-1, 1]) p.k.gable(mid + way * wide * 0.485, 0.0161, f.z(0.0245), wide * 0.055, 0.0245, 0.0445, '#7d6f5d');
    for (const [u, up] of [[-0.36, 0.2], [-0.1, 0.12], [-0.24, 0.4], [0.04, 0.34], [-0.38, 0.62], [-0.08, 0.6], [0.2, 0.7], [0.36, 0.46]] as const) {
      f.box(mid + right * wide * u, 0.0163 + 0.0215 * up + 0.0003, 0.0245 - 0.02325 * (1 - up), wide * 0.11, 0.0022, 0.0022, '#4f7a62');
    }
    f.glass(mid - right * wide * 0.14, 0.0085, 0.0032, wide * 0.46, 0.0125, 0.0014, PANE);
    const [a, b] = [mid - right * wide * 0.39, mid + right * wide * 0.11];
    p.k.solid([a, 0.0176, f.z(0.0032), b, 0.0176, f.z(0.0032), b, 0.0128, f.z(-0.0062), a, 0.0176, f.z(0.0032), b, 0.0128, f.z(-0.0062), a, 0.0128, f.z(-0.0062)], '#26262b');
    p.k.ball(mid - right * wide * 0.14, 0.0158, f.z(-0.0018), 0.0027, '#e0608a', [1.2, 0.7, 0.7]);
    const door = mid + right * wide * 0.3;
    p.k.gable(door, 0.0172, f.z(0.0068), 0.0125, 0.0125, 0.0118, '#efe6d4', Math.PI / 2);
    f.box(door, 0.0086, 0.0066, 0.0116, 0.0172, 0.0112, '#a08d74');
    f.box(door, 0.0066, 0.0007, 0.0056, 0.0128, 0.0012, '#5a3a2c');
    p.k.drum(door, 0.0112, f.z(0.0028), 0.0028, 0.0028, 0.0024, '#5a3a2c', 10);
    // The clock.
    const post = right * (w / 2 - 0.0062);
    f.box(post, 0.0165, 0.0075, 0.0052, 0.033, 0.0065, '#7a2a33');
    f.box(post, 0.0405, 0.0068, 0.0124, 0.0124, 0.0082, '#7a2a33');
    p.glass.box(post, 0.0405, f.z(0.0023), 0.0098, 0.0098, 0.0012, '#f2efe6');
    p.k.box(post + right * 0.0011, 0.0412, f.z(0.0014), 0.003, 0.0009, 0.0008, '#1d1a1a', 0);
    p.k.box(post, 0.0422, f.z(0.0012), 0.0008, 0.0036, 0.0008, '#1d1a1a');
  },
  // Brick piers with a long bowed gable between them, a curved row of windows under it, yellow below, and a yellow awning.
  arched(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, right] = [s.w, s.side];
    f.block(0, 0.0245, w * 0.98, 0.041, 0.04, '#a8704e');
    for (const x of [-0.46, 0.46]) f.box(w * x, 0.0235, 0.0036, w * 0.085, 0.047, 0.0052, '#9c6140');
    const rise = (t: number) => 0.0415 + Math.cos(t * Math.PI * 0.5) * 0.0085;
    const wall = f.z(0.0028);
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const [t, u] = [(i / steps) * 2 - 1, ((i + 1) / steps) * 2 - 1];
      const [a, b] = [t * w * 0.417, u * w * 0.417];
      p.k.solid([a, 0.0238, wall, b, 0.0238, wall, b, rise(u), wall, a, 0.0238, wall, b, rise(u), wall, a, rise(t), wall], '#c9ab84');
      // The coping follows the bow: a face and a top for each step of it.
      const [front, rear] = [f.z(0.0019), f.z(0.0055)];
      p.k.solid([a, rise(t) - 0.0008, front, b, rise(u) - 0.0008, front, b, rise(u) + 0.0014, front, a, rise(t) - 0.0008, front, b, rise(u) + 0.0014, front, a, rise(t) + 0.0014, front,
        a, rise(t) + 0.0014, front, b, rise(u) + 0.0014, front, b, rise(u) + 0.0014, rear, a, rise(t) + 0.0014, front, b, rise(u) + 0.0014, rear, a, rise(t) + 0.0014, rear], '#4a3230');
      const top = (rise(t) + rise(u)) / 2 - 0.0092;
      f.glass((a + b) / 2, top - 0.0022, 0.0022, (b - a) * 0.76, 0.0072, 0.0008, '#3a2c33');
    }
    f.box(0, 0.0208, 0.0026, w * 0.834, 0.0062, 0.0014, '#e8b244');
    f.glass(0, 0.009, 0.0026, w * 0.8, 0.0142, 0.0012, PANE);
    const [a, b] = [right * w * 0.02, right * w * 0.41];
    p.k.solid([a, 0.0205, f.z(0.0017), b, 0.0205, f.z(0.0017), b, 0.0138, f.z(-0.0074), a, 0.0205, f.z(0.0017), b, 0.0138, f.z(-0.0074), a, 0.0138, f.z(-0.0074)], '#f2b81f');
  },
  // Trader Joe's: flats of red brick over a grocery, whose corner is a round porch on pale columns with its name in red.
  columns(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, left] = [s.w, -s.side];
    f.block(-left * 0.003, 0.0275, w - 0.006, 0.045, 0.07, '#8f4538');
    f.box(-left * 0.003, 0.0712, 0.0275, w - 0.0035, 0.0032, 0.0475, '#d9ccb4');
    f.box(-left * 0.003, 0.0188, 0.0275, w - 0.0046, 0.0024, 0.0466, '#d9ccb4');
    f.glass(-left * w * 0.14, 0.0088, 0.0046, w * 0.6, 0.0128, 0.0014, PANE);
    const [x, d] = [left * (w / 2 - 0.0125), 0.0118];
    p.k.drum(x, 0.0202, f.z(d), 0.0108, 0.0108, 0.0545, '#9c4c3e', 14);
    p.k.drum(x, 0.0747, f.z(d), 0.0116, 0.0112, 0.0026, '#d9ccb4', 14);
    for (const y of [0.0295, 0.0435, 0.0575]) p.glass.drum(x, y, f.z(d), 0.0113, 0.0113, 0.0072, PANE, 14);
    for (let i = 0; i < 10; i++) p.k.box(x + Math.cos((i / 10) * 6.283) * 0.0109, 0.0475, f.z(d) + Math.sin((i / 10) * 6.283) * 0.0109, 0.0026, 0.054, 0.0026, '#9c4c3e', -(i / 10) * 6.283);
    p.glass.drum(x, 0, f.z(d), 0.0086, 0.0086, 0.0152, PANE, 12);
    p.k.drum(x, 0.0152, f.z(d), 0.0128, 0.0128, 0.0062, '#e6dcc6', 16);
    for (let i = 0; i < 9; i++) p.k.drum(x + Math.cos((i / 9) * 6.283) * 0.0113, 0, f.z(d) + Math.sin((i / 9) * 6.283) * 0.0113, 0.0011, 0.0012, 0.0154, '#f3ecdc', 7);
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x, y: 0.0183, z: f.z(d - 0.0134), facing: [0, -s.side], w: 0.0215, h: 0.0046, board: '#e6dcc6', edge: '#e6dcc6', ink: '#d9261c' });
  },
  // The Harmony: two floors of grey siding with a bay window out over the corner, brick piers and a green copper band
  // along the front, a low brick wing, and the yellow sign.
  tavern(p, s) {
    const f = atDoor(p, { x: 0, side: s.side });
    const [w, right] = [s.w, s.side];
    const [grey, brick, white] = ['#8b867d', '#a9724c', '#f4f1e8'];
    const [mid, wide] = [right * w * 0.14, w * 0.72];
    p.k.block(mid, f.z(0.0255), wide, 0.037, 0.0385, grey, 0, true);
    f.box(mid, 0.0392, 0.0255, wide * 1.03, 0.0022, 0.0384, white);
    f.box(mid, 0.0394, 0.0255, wide * 0.97, 0.0026, 0.0362, '#a09b91');
    for (const u of [-0.12, 0.1, 0.33]) {
      f.box(mid - right * wide * u, 0.0312, 0.0066, 0.0058, 0.0094, 0.0012, white);
      f.glass(mid - right * wide * u, 0.0312, 0.0058, 0.0042, 0.0078, 0.0012, PANE);
    }
    // The front, a step out from the floor above it.
    f.box(mid, 0.0082, 0.0043, wide * 0.98, 0.0164, 0.0058, grey);
    for (const u of [-0.45, 0.45]) f.box(mid - right * wide * u, 0.0102, 0.0034, wide * 0.09, 0.0204, 0.0062, brick);
    const [a, b] = [mid - wide * 0.4, mid + wide * 0.4];
    p.k.solid([a, 0.0226, f.z(0.0066), b, 0.0226, f.z(0.0066), b, 0.0166, f.z(0.0002), a, 0.0226, f.z(0.0066), b, 0.0166, f.z(0.0002), a, 0.0166, f.z(0.0002)], '#4f8a78');
    for (const [u, y] of [[-0.29, 0.0098], [0.02, 0.0074], [0.25, 0.0098]] as const) {
      const door = u === 0.02;
      f.box(mid - right * wide * u, y, 0.0011, door ? 0.0056 : 0.0072, door ? 0.0142 : 0.0062, 0.0008, white);
      f.glass(mid - right * wide * u, y, 0.0005, door ? 0.0042 : 0.0058, door ? 0.0128 : 0.0048, 0.0008, door ? '#2f6b5a' : PANE);
    }
    // The bay at the corner.
    const bay = mid + right * wide * 0.42;
    p.k.drum(bay, 0.0208, f.z(0.0085), 0.0074, 0.0066, 0.019, '#837e75', 8, Math.PI / 8);
    p.k.drum(bay, 0.0398, f.z(0.0085), 0.0082, 0.008, 0.0024, white, 8, Math.PI / 8);
    p.glass.drum(bay, 0.0272, f.z(0.0085), 0.0076, 0.0075, 0.0078, PANE, 8, Math.PI / 8);
    // The brick wing.
    const wing = -right * w * 0.365;
    f.block(wing, 0.0185, w * 0.262, 0.033, 0.0185, brick, false);
    f.box(wing, 0.0194, 0.0185, w * 0.268, 0.0018, 0.0342, '#4f7a6a');
    f.box(wing - w * 0.03, 0.0096, 0.0015, w * 0.15, 0.0078, 0.0012, white);
    f.glass(wing - w * 0.03, 0.0096, 0.0008, w * 0.132, 0.0062, 0.0011, PANE);
    f.box(mid - right * wide * 0.12, 0.0214, -0.0008, 0.0186, 0.0088, 0.0018, '#f2c81e');
    if (s.sign) p.letters.push({ text: s.sign, upright: false, x: mid - right * wide * 0.12, y: 0.0214, z: f.z(-0.0019), facing: [0, -s.side], w: 0.0182, h: 0.0084, board: '#f2c81e', edge: '#f2c81e', ink: '#17150f' });
  },
};

export interface MainContext {
  scene: THREE.Scene;
  plans: MainPlan[];
  mat: THREE.Material;
  town: Town;
  rand: () => number;
  lit: { m: THREE.MeshLambertMaterial; k: number }[];
}

/** Draws them all: three meshes between them, and a sign for each building that has one. */
export function addMainStreets({ scene, plans, mat, town, rand, lit }: MainContext) {
  const [plain, panes, tubes] = [createKit(town), createKit(town), createKit(town)];
  const { glassMat, neonMat } = afterDark(lit);
  for (const { street, stops, shops } of plans) {
    const on = (s: Spot): Paints => {
      const [k, glass, neon] = [plain, panes, tubes].map((kit) => kit.at(s.east, s.north, s.turn, FLOOR)) as [Kit, Kit, Kit];
      return { k, glass, neon, letters: [] };
    };
    /** The pavement in front, a kerb above the road, and the ground made up behind it to the same height for the building to stand on. */
    const walkway = (p: Paints, side: number, w: number, deep: number, foot = '#b3a78f') => {
      p.k.box(0, -FLOOR / 2, side * 0.0219, w, FLOOR, 0.0098, '#d9ceb8');
      p.k.box(0, -0.0001 - FLOOR / 2, side * (0.0268 + deep / 2), w * 0.94, FLOOR, deep, foot);
    };
    for (const s of shops) {
      const p = on(s);
      const paint = street.colors[(s.n * 5 + Math.floor(rand() * 2)) % street.colors.length]!;
      // From behind, where the ground is lower, the shop's own wall goes on down.
      walkway(p, s.side, s.lot * 1.02, 0.045, paint);
      // Two floors at least, or the houses behind would look down on them.
      const h = 0.0325 + Math.floor(rand() * 3) * 0.0075;
      if (s.n % 3 === 0) {
        // An old-fashioned street lamp: a dark green post and a white globe.
        const [x, z] = [s.lot * 0.47, s.side * 0.0188];
        p.k.drum(x, 0, z, 0.0007, 0.0012, 0.017, '#2f4f3f', 6);
        p.glass.ball(x, 0.019, z, 0.0024, '#f6f4ec', [1, 1.2, 1]);
      }
      shopfront(p, { x: 0, side: s.side, lot: s.lot, h, paint, n: s.n + 1, level: true });
    }
    for (const s of stops) {
      const p = on(s);
      walkway(p, s.side, s.w * 1.02, DEEP[s.kind]);
      BUILD[s.kind](p, s);
      for (const l of p.letters) scene.add(hang({ ...l, y: l.y + FLOOR }, [s.east + l.x * Math.cos(s.turn) - l.z * Math.sin(s.turn), s.north + l.x * Math.sin(s.turn) + l.z * Math.cos(s.turn)], s.turn, lit));
    }
  }
  for (const m of [plain.mesh(mat), panes.mesh(glassMat), tubes.mesh(neonMat)]) if (m) scene.add(m);
}
