// The long bridge: where the road with the longest run over open water crosses it, one deck from shore to shore. It
// climbs from the road at one end, runs level on a row of low arches, and comes down to the road at the other, with
// the lakeside path on one side and the railroad on the other. For Madison this is John Nolen Drive over Monona Bay.

import * as THREE from 'three';

/** How high the deck stands, and the road on dry land it climbs from. */
const DECK = 0.04;
const GROUND = 0.02;
/** How far it takes to climb: long for so low a deck, so the road eases on and off. */
const RAMP = 0.22;
/** Solid abutment at each end, before the first arch: mostly the part on dry land. */
const ABUTMENT = 0.128;
const SPAN = 0.105;
const PIER = 0.018;
/** Across the deck, from the road's middle: the path's edge, and the railroad's. (The train runs at 0.036: scene-life.ts.) */
const PATH_SIDE = -0.036;
const RAIL_SIDE = 0.052;

export interface Bridge {
  group: THREE.Group;
  /** How high a road's surface is here: the deck's height on the bridge, 0 anywhere else. */
  height(east: number, north: number): number;
  /** Lamps along both sides. */
  lamps: { x: number; y: number; z: number }[];
}

/** `line` is the road as [east, north, …]; `from` and `to` are how far along it the bridge starts and ends, in miles. */
export function createBridge(line: number[], from: number, to: number, mats: { road: THREE.Material; stone: THREE.Material; path: THREE.Material; track: THREE.Material }): Bridge {
  // Walk the line in even steps, so the curve, the arches and the climb all come out smooth.
  const steps = Math.ceil((to - from) / 0.007);
  const xs: number[] = [];
  const zs: number[] = [];
  {
    let seg = 0;
    let before = 0;
    for (let i = 0; i <= steps; i++) {
      const want = from + ((to - from) * i) / steps;
      let len = 0;
      for (;;) {
        len = Math.hypot(line[seg * 2 + 2]! - line[seg * 2]!, line[seg * 2 + 3]! - line[seg * 2 + 1]!);
        if (before + len >= want || seg * 2 + 5 >= line.length) break;
        before += len;
        seg++;
      }
      const f = len ? Math.min(1, (want - before) / len) : 0;
      xs.push(line[seg * 2]! + (line[seg * 2 + 2]! - line[seg * 2]!) * f);
      zs.push(-(line[seg * 2 + 1]! + (line[seg * 2 + 3]! - line[seg * 2 + 1]!) * f));
    }
  }
  const step = (to - from) / steps;
  const side = xs.map((_, i) => {
    const a = Math.max(0, i - 2);
    const b = Math.min(steps, i + 2);
    const dx = xs[b]! - xs[a]!;
    const dz = zs[b]! - zs[a]!;
    const l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l] as const;
  });
  const deck = xs.map((_, i) => {
    const k = Math.min(1, Math.min(i, steps - i) * step / RAMP);
    return GROUND + (DECK - GROUND) * k * k * (3 - 2 * k);
  });
  // The arches: whole spans of one width between the two abutments.
  const inner = to - from - ABUTMENT * 2;
  const spans = Math.max(1, Math.round(inner / SPAN));
  const under = (d: number, top: number) => {
    const u = ((d - ABUTMENT) / inner) * spans;
    if (u <= 0 || u >= spans) return 0;
    const width = inner / spans;
    const off = Math.abs((u % 1) - 0.5) * width; // from the middle of the span
    const half = (width - PIER) / 2;
    return off >= half ? 0 : (top - 0.013) * Math.sqrt(1 - (off / half) ** 2);
  };

  const group = new THREE.Group();
  /** A strip along the deck between two offsets, each with its own height. */
  const strip = (a: (i: number) => [number, number], b: (i: number) => [number, number], mat: THREE.Material) => {
    const pos: number[] = [];
    const at = (i: number, [off, y]: [number, number]) => [xs[i]! + side[i]![0] * off, y, zs[i]! + side[i]![1] * off];
    for (let i = 0; i < steps; i++) {
      const [p, q, r, s] = [at(i, a(i)), at(i + 1, a(i + 1)), at(i, b(i)), at(i + 1, b(i + 1))];
      pos.push(...p, ...q, ...r, ...q, ...s, ...r);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, mat));
  };
  const flatStrip = (a: number, b: number, lift: number, mat: THREE.Material) => strip((i) => [b, deck[i]! + lift], (i) => [a, deck[i]! + lift], mat);

  flatStrip(PATH_SIDE, RAIL_SIDE, -0.0015, mats.stone);
  flatStrip(-0.0215, 0.0215, 0.0005, mats.road);
  flatStrip(-0.0335, -0.0255, 0.0005, mats.path);
  flatStrip(0.029, 0.043, 0.0005, mats.track);
  // The faces: a low parapet above the deck, and below it the arches down to the water.
  const wall = (i: number) => 0.0055 * Math.min(1, (Math.min(i, steps - i) * step) / 0.05);
  for (const [off, inward] of [[PATH_SIDE, 0.003], [RAIL_SIDE, -0.003]] as const) {
    strip((i) => [off, deck[i]! + wall(i)], (i) => [off, under(i * step, deck[i]!)], mats.stone);
    strip((i) => [off + inward, deck[i]! + wall(i)], (i) => [off, deck[i]! + wall(i)], mats.stone);
    strip((i) => [off + inward, deck[i]! - 0.002], (i) => [off + inward, deck[i]! + wall(i)], mats.stone);
  }
  // The underside of the arches, so there is something to see through to.
  strip((i) => [PATH_SIDE, under(i * step, deck[i]!)], (i) => [RAIL_SIDE, under(i * step, deck[i]!)], mats.stone);

  const lamps: Bridge['lamps'] = [];
  for (let i = 0; i <= steps; i += 16) {
    for (const off of [PATH_SIDE, RAIL_SIDE]) lamps.push({ x: xs[i]! + side[i]![0] * off, y: deck[i]! + 0.02, z: zs[i]! + side[i]![1] * off });
  }
  return {
    group,
    lamps,
    height(east, north) {
      let best = 0.0036; // within 0.06 of its line
      let y = 0;
      for (let i = 0; i <= steps; i++) {
        const q = (xs[i]! - east) ** 2 + (zs[i]! + north) ** 2;
        if (q < best) [best, y] = [q, deck[i]!];
      }
      return y;
    },
  };
}
