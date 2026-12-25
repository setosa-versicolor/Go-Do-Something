// The places the flyover goes right up to (src/ui/tour.tsx), drawn well enough to bear it: Olbrich's gardens, the
// stadium, Monona Terrace, the Union and its pier, and the three things a camera follows, a sailboat, an airliner and a
// freight train. Laid out from the aerial photographs (`npm run studio -- … --map`), and as everywhere in the model a few
// simple solids each, larger than life, with their colours painted on, so that each place is one or two meshes.
//
// In each of these x runs along the thing's own front and z to its left (north, if it isn't turned), in miles.

import * as THREE from 'three';
import { createKit, type Kit } from './scene-landmarks';

export type P3 = readonly [x: number, y: number, z: number];

const STONE = '#efe9dc';
const PAVING = '#d3cbb9';
const TIMBER = '#8a6a48';
const PLANK = '#b08c62';
const WATER = '#4f9cc4';
const HEDGE = '#4c8347';
const SOIL = '#8c7355';
const RED = '#c5050c';

/** A thin bar from one point to another: two strips crossed, which from any side looks solid. */
export function beam(k: Kit, a: P3, b: P3, t: number, color: string) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new THREE.Vector3(0, 1, 0).cross(d);
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
  u.normalize().multiplyScalar(t / 2);
  const v = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(t / 2);
  k.solid([u, v].flatMap((o) => {
    const [p, q, r, s] = [[a[0] + o.x, a[1] + o.y, a[2] + o.z], [a[0] - o.x, a[1] - o.y, a[2] - o.z], [b[0] - o.x, b[1] - o.y, b[2] - o.z], [b[0] + o.x, b[1] + o.y, b[2] + o.z]];
    return [...p, ...q, ...r, ...p, ...r, ...s];
  }), color);
}

/** A strip laid on the ground along [x, z, …]. */
function trail(k: Kit, line: number[], w: number, y: number, color: string) {
  const at = Array.from({ length: line.length / 2 }, (_, i) => [line[i * 2]!, line[i * 2 + 1]!] as const);
  const sides = at.map(([x, z], i) => {
    const [a, b] = [at[Math.max(0, i - 1)]!, at[Math.min(at.length - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [(-(b[1] - a[1]) / l) * (w / 2), ((b[0] - a[0]) / l) * (w / 2)];
    return [[x + nx, y, z + nz], [x - nx, y, z - nz]] as const;
  });
  k.solid(sides.slice(1).flatMap(([c, d], i) => { const [a, b] = sides[i]!; return [...a, ...b, ...d, ...a, ...d, ...c]; }), color);
}

/** Part of an oval bowl or drum, from one rim [across, along, height] up to another, between two angles. */
export function band(k: Kit, low: P3, high: P3, from: number, to: number, n: number, color: string, every = 1) {
  const t: number[] = [];
  for (let i = 0; i < n; i += every) {
    const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
    const [p, q] = [low, high].map((r) => [[Math.cos(a) * r[0], r[2], Math.sin(a) * r[1]], [Math.cos(b) * r[0], r[2], Math.sin(b) * r[1]]]);
    t.push(...p![0]!, ...p![1]!, ...q![1]!, ...p![0]!, ...q![1]!, ...q![0]!);
  }
  k.solid(t, color);
}

/** Something long and round along x, given as slices: how far along, how high its middle is, how tall and how wide it is from there. */
function tube(k: Kit, slices: [x: number, y: number, up: number, across: number][], sides: number, color: string, over: { z?: number; from?: number; to?: number } = {}) {
  const { z = 0, from = 0, to = Math.PI * 2 } = over;
  const ring = ([x, y, h, w]: [number, number, number, number]) => Array.from({ length: sides + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / sides;
    return [x, y + Math.sin(a) * h, z + Math.cos(a) * w];
  });
  const t: number[] = [];
  for (let s = 0; s + 1 < slices.length; s++) {
    const [p, q] = [ring(slices[s]!), ring(slices[s + 1]!)];
    for (let i = 0; i < sides; i++) t.push(...p[i]!, ...p[i + 1]!, ...q[i + 1]!, ...p[i]!, ...q[i + 1]!, ...q[i]!);
  }
  k.solid(t, color);
}

/** A window with a round head, flat against a wall: `at` is the middle of its sill, `way` the direction along the wall. */
export function arch(k: Kit, at: P3, way: readonly [x: number, z: number], w: number, h: number, color: string) {
  const top: number[][] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI;
    top.push([Math.cos(a) * (w / 2), h - w / 2 + Math.sin(a) * (w / 2)]);
  }
  const edge = [[-w / 2, 0], [w / 2, 0], ...top].map(([u, y]) => [at[0] + way[0] * u!, at[1] + y!, at[2] + way[1] * u!]);
  k.solid(edge.slice(2).flatMap((p, i) => [...edge[0]!, ...edge[i + 1]!, ...p]), color);
}

/** The block W, as strokes from [-1, 0] to [1, 1], handed to `put` corner by corner. */
export function blockW(put: (u: number, v: number) => number[], thick = 0.2): number[] {
  const bones = [[-0.92, 1], [-0.5, 0], [0, 0.72], [0.5, 0], [0.92, 1]] as const;
  return bones.slice(1).flatMap(([u1, v1], i) => {
    const [u0, v0] = bones[i]!;
    const [a, b, c, d] = [put(u0 - thick, v0), put(u0 + thick, v0), put(u1 + thick, v1), put(u1 - thick, v1)];
    return [...a, ...b, ...c, ...a, ...c, ...d];
  });
}

// ------------------------------------------------------------ Olbrich Botanical Gardens

/** Where its glass pyramid stands, how wide it is and how high. */
const PYRAMID = { x: -0.112, z: -0.012, half: 0.06, foot: 0.008, h: 0.098 };
const SALA = { x: 0.176, z: 0.052 };
export const GARDENS = { reach: 0.215, solid: 0.13, tall: 0.12 };

/** The trees among the beds and down the creek's banks: x, z, size, and 1 for an evergreen. */
export const GARDEN_TREES: [x: number, z: number, s: number, evergreen?: 1][] = [
  [-0.02, 0.09, 0.26], [0.012, 0.122, 0.26], [0.055, 0.15, 0.24, 1], [0.005, 0.15, 0.24], [0.085, 0.1, 0.24], [0.04, 0.19, 0.3], [0.09, 0.165, 0.28], [-0.185, 0.085, 0.24, 1],
  [0.098, 0.062, 0.2], [0.096, -0.005, 0.16], [0.088, -0.165, 0.26], [0.04, -0.178, 0.24], [-0.045, -0.15, 0.22], [-0.185, 0.05, 0.26], [-0.19, -0.01, 0.24], [-0.17, 0.11, 0.3], [-0.05, 0.055, 0.17],
  [0.15, 0.125, 0.26, 1], [0.182, 0.115, 0.3], [0.208, 0.085, 0.24, 1], [0.212, 0.02, 0.24], [0.2, -0.03, 0.2, 1], [0.17, -0.085, 0.26], [0.145, -0.135, 0.28], [0.195, -0.11, 0.24],
];

const PETALS = ['#e8557a', '#f7a8b8', '#d92b3f', '#fff3ea', '#f6c445', '#f28a4b'];
const MEADOW = ['#8a5fc0', '#f6c445', '#e8557a', '#5f7fd6', '#fff3ea', '#e2703a'];

/** Everything at the gardens but the glass, the gold and the flowers. */
export function drawGardens(k: Kit) {
  const { x, z, half } = PYRAMID;
  // The conservatory's plinth and its white bones: the hips, and on each face the bars up and across.
  k.box(x, 0.006, z, half * 2 + 0.014, 0.012, half * 2 + 0.014, STONE);
  const [y0, top] = [PYRAMID.foot + 0.004, PYRAMID.foot + PYRAMID.h];
  const on = (side: number, u: number, v: number): P3 => {
    const r = half * (1 - v);
    const [a, b] = [r, u * r];
    const [dx, dz] = side === 0 ? [a, b] : side === 1 ? [-b, a] : side === 2 ? [-a, -b] : [b, -a];
    return [x + dx, y0 + (top - y0) * v, z + dz];
  };
  for (let side = 0; side < 4; side++) {
    beam(k, on(side, -1, 0), on(side, -1, 1), 0.0024, '#f7f6f0');
    for (const v of [0.02, 0.25, 0.48, 0.7]) beam(k, on(side, -1, v), on(side, 1, v), 0.0013, '#f0f2ee');
    // Up the face, parallel to its middle, until each meets the hip.
    for (const u of [-0.66, -0.33, 0, 0.33, 0.66]) beam(k, on(side, u, 0), on(side, u ? Math.sign(u) : 0, u ? 1 - Math.abs(u) : 1), 0.0013, '#f0f2ee');
  }
  k.drum(x, top - 0.002, z, 0, 0.0035, 0.01, '#f7f6f0', 4, Math.PI / 4);
  // What it's for: palms under the glass, over a tangle of leaves, and the waterfall on its rock.
  for (const [px, pz, h] of [[-0.004, 0.006, 0.062], [0.022, -0.016, 0.043], [-0.026, -0.012, 0.045], [0.014, 0.026, 0.038], [-0.02, 0.026, 0.034]] as const) {
    k.drum(x + px, 0.012, z + pz, 0.0014, 0.0022, h, '#8d6f4c', 5);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + px * 90;
      const [c, s, l] = [Math.cos(a), Math.sin(a), 0.017 + (i % 3) * 0.002];
      const [ox, oy, oz] = [x + px, 0.012 + h, z + pz];
      k.solid([ox, oy, oz, ox + c * l * 0.55 - s * 0.0042, oy + 0.004, oz + s * l * 0.55 + c * 0.0042, ox + c * l, oy - 0.009, oz + s * l, ox, oy, oz, ox + c * l * 0.55 + s * 0.0042, oy + 0.004, oz + s * l * 0.55 - c * 0.0042, ox + c * l, oy - 0.009, oz + s * l], i % 2 ? '#3f8a4a' : '#56a356');
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const r = 0.014 + (i % 4) * 0.0095;
    k.ball(x + Math.cos(a) * r, 0.015, z + Math.sin(a) * r, 0.0085, ['#3f7f45', '#58984c', '#2f6b3d'][i % 3]!, [1, 1.1, 1]);
  }
  k.ball(x + 0.034, 0.014, z + 0.008, 0.012, '#9a9384', [1, 1.3, 1]);

  // The visitor centre alongside, stepping down to the lawn, and the growing houses behind (their glass is with the pyramid's).
  k.block(x + 0.092, z + 0.002, 0.036, 0.085, 0.022, '#d5c3a0');
  k.block(x + 0.116, z + 0.012, 0.022, 0.05, 0.014, '#c9b48f');
  k.box(x + 0.0665, 0.009, z - 0.02, 0.014, 0.018, 0.03, '#b9ab98');
  for (let i = 0; i < 3; i++) k.box(x - 0.004, 0.0055, z + 0.094 + i * 0.022, 0.082, 0.011, 0.0205, '#e4e2d8');

  // The Great Lawn, round, with its walk; the paths go off from it to everything else.
  const lawn = { x: 0.048, z: 0.012, r: 0.04 };
  k.patch(lawn.x, lawn.z, 0.098, 0.098, PAVING, 0.0095, 28);
  k.patch(lawn.x, lawn.z, lawn.r * 2, lawn.r * 2, '#7fb763', 0.0108, 28);
  for (let i = 0; i < 14; i++) {
    const a = 0.5 + (i / 14) * Math.PI * 1.5;
    k.ball(lawn.x + Math.cos(a) * 0.054, 0.011, lawn.z + Math.sin(a) * 0.054, 0.0055, HEDGE, [1.15, 0.9, 1.15]);
  }
  trail(k, [-0.112, -0.135, -0.09, -0.108, -0.055, -0.096, -0.02, -0.066, 0.01, -0.03], 0.011, 0.0088, PAVING);
  trail(k, [0.018, 0.05, 0.006, 0.078, -0.012, 0.106, -0.05, 0.12, -0.062, 0.1], 0.0075, 0.0088, PAVING);
  trail(k, [0.062, 0.058, 0.066, 0.09, 0.048, 0.118, 0.016, 0.112, 0.002, 0.086], 0.0075, 0.0089, PAVING);
  trail(k, [0.048, -0.036, 0.052, -0.058, 0.062, -0.074], 0.0085, 0.0088, PAVING);
  trail(k, [0.09, 0.03, 0.094, 0.034], 0.011, 0.009, PAVING);

  // The Sunken Garden: limestone walls round a long still pool, with beds down both sides.
  const sunk = { x: -0.004, z: -0.112 };
  k.patch(sunk.x, sunk.z, 0.056, 0.078, PAVING, 0.0095, 4);
  for (const s of [-1, 1]) {
    k.box(sunk.x + s * 0.028, 0.0095, sunk.z, 0.0035, 0.011, 0.08, '#cdbf9f');
    k.box(sunk.x + s * 0.0165, 0.0095, sunk.z + 0.0395, 0.0235, 0.011, 0.0035, '#cdbf9f');
    k.box(sunk.x + s * 0.0165, 0.0095, sunk.z - 0.0395, 0.0235, 0.011, 0.0035, '#cdbf9f');
    k.box(sunk.x + s * 0.0195, 0.0108, sunk.z, 0.0085, 0.003, 0.064, SOIL);
    k.box(sunk.x + s * 0.0245, 0.0125, sunk.z, 0.0022, 0.006, 0.066, HEDGE);
    for (const e of [-1, 1]) { k.drum(sunk.x + s * 0.0105, 0.0095, sunk.z + e * 0.031, 0.0032, 0.002, 0.0055, '#e8dfca', 8); k.ball(sunk.x + s * 0.0105, 0.017, sunk.z + e * 0.031, 0.0035, HEDGE); }
  }
  k.box(sunk.x, 0.0108, sunk.z, 0.0155, 0.0026, 0.054, '#e8dfca');
  k.patch(sunk.x, sunk.z, 0.012, 0.0505, WATER, 0.0126, 4);

  // The Rose Garden: rings of beds round a small pool, and the stone tower you climb to look down on them.
  const rose = ROSE;
  k.patch(rose.x, rose.z, 0.082, 0.082, PAVING, 0.0092, 28);
  for (const [r0, r1, n] of ROSE_BEDS) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [((i + 0.12) / n) * Math.PI * 2, ((i + 0.88) / n) * Math.PI * 2];
      const t: number[] = [];
      for (let s = 0; s < 3; s++) {
        const [p, q] = [a + ((b - a) * s) / 3, a + ((b - a) * (s + 1)) / 3];
        const at = (g: number, r: number) => [rose.x + Math.cos(g) * r, 0.0112, rose.z + Math.sin(g) * r];
        t.push(...at(p, r0), ...at(q, r0), ...at(q, r1), ...at(p, r0), ...at(q, r1), ...at(p, r1));
      }
      k.solid(t, '#5f8f4e');
    }
  }
  k.drum(rose.x, 0.009, rose.z, 0.0075, 0.008, 0.0045, '#e8dfca', 14);
  k.patch(rose.x, rose.z, 0.0125, 0.0125, WATER, 0.0138, 14);
  const [tx, tz] = [0.018, -0.066];
  k.box(tx, 0.017, tz, 0.019, 0.034, 0.019, '#c9b894');
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) k.box(tx + a * 0.0078, 0.0415, tz + b * 0.0078, 0.0036, 0.015, 0.0036, '#c9b894');
  k.box(tx, 0.0352, tz, 0.0215, 0.0025, 0.0215, '#ded1b3');
  k.drum(tx, 0.0485, tz, 0, 0.0165, 0.0135, '#6d5f58', 4, Math.PI / 4);
  for (const [a, b] of [[0.0097, 0], [-0.0097, 0]] as const) k.box(tx + a, 0.015, tz + b, 0.0006, 0.012, 0.0055, '#4a4038');
  for (let i = 0; i < 6; i++) k.box(tx + 0.0125 + i * 0.0024, (0.0345 - i * 0.0052) / 2, tz + 0.006, 0.0026, 0.0345 - i * 0.0052, 0.006, '#bfae8a');

  // The herb, rock and wildflower gardens to the north, winding round a small pond.
  k.patch(0.034, 0.088, 0.03, 0.02, WATER, 0.0095, 14);
  for (const [bx, bz, w, d] of WILD) { k.patch(bx, bz, w, d, SOIL, 0.0092, 12); k.patch(bx, bz, w * 0.86, d * 0.82, '#659a52', 0.0104, 12); }
  for (const [bx, bz] of [[0.016, 0.092], [0.053, 0.082], [0.049, 0.098], [0.024, 0.076]] as const) k.ball(bx, 0.009, bz, 0.0045, '#b3ab9a', [1.2, 0.8, 1]);
  // A pergola where two of the paths meet.
  for (const i of [-1, 0, 1]) { for (const s of [-1, 1]) k.box(-0.022 + i * 0.011, 0.017, 0.113 + s * 0.0052, 0.0016, 0.018, 0.0016, TIMBER); k.box(-0.022 + i * 0.011, 0.0265, 0.113, 0.0016, 0.0014, 0.017, TIMBER); }
  for (const s of [-1, 1]) k.box(-0.022, 0.0252, 0.113 + s * 0.0052, 0.03, 0.0014, 0.0016, TIMBER);

  // The footbridge arching over Starkweather Creek to the far bank.
  const [from, to] = [[0.093, 0.034], [0.158, 0.05]] as const;
  const step = (i: number): P3 => { const t = i / 12; return [from[0] + (to[0] - from[0]) * t, 0.0125 + Math.sin(t * Math.PI) * 0.017, from[1] + (to[1] - from[1]) * t]; };
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [nx, nz] = [-(to[1] - from[1]) / long, (to[0] - from[0]) / long];
  const off = ([a, y, b]: P3, s: number, up = 0): P3 => [a + nx * s, y + up, b + nz * s];
  for (let i = 0; i < 12; i++) {
    const [a, b] = [step(i), step(i + 1)];
    k.solid([...off(a, 0.0055), ...off(a, -0.0055), ...off(b, -0.0055), ...off(a, 0.0055), ...off(b, -0.0055), ...off(b, 0.0055)], i % 2 ? '#c79f6b' : '#bb9462');
    for (const s of [-1, 1]) {
      beam(k, off(a, s * 0.0058, -0.0012), off(b, s * 0.0058, -0.0012), 0.0032, '#8d3b2c');
      beam(k, off(a, s * 0.0058, 0.0085), off(b, s * 0.0058, 0.0085), 0.0018, '#8d3b2c');
      if (i % 2 === 0) beam(k, off(a, s * 0.0058), off(a, s * 0.0058, 0.0095), 0.0014, '#8d3b2c');
    }
  }

  // The far bank: a pale terrace in the shape of a cross, steps on each side, and the shallow pool it looks into.
  const { x: px, z: pz } = SALA;
  k.patch(px - 0.004, pz - 0.05, 0.06, 0.03, '#e8dfca', 0.0098, 4);
  k.patch(px - 0.004, pz - 0.05, 0.054, 0.024, WATER, 0.0112, 4);
  k.box(px, 0.0075, pz, 0.074, 0.007, 0.046, '#f1ecdf');
  k.box(px, 0.0075, pz, 0.05, 0.007, 0.066, '#f1ecdf');
  k.box(px, 0.0125, pz, 0.06, 0.005, 0.036, '#e6ddc8');
  for (const s of [-1, 1]) { k.box(px, 0.0045, pz + s * 0.0355, 0.02, 0.005, 0.006, '#e6ddc8'); k.box(px + s * 0.0395, 0.0045, pz, 0.006, 0.005, 0.016, '#e6ddc8'); }
  for (const [a, b] of [[-0.034, -0.02], [0.034, -0.02], [-0.034, 0.02], [0.034, 0.02]] as const) k.ball(px + a, 0.014, pz + b, 0.0042, HEDGE);
  // Under the gold: the deep eaves' shadowed ceiling, and the glazed tiles.
  k.box(px, 0.0425, pz, 0.056, 0.0016, 0.034, '#7a2f22');
  for (const [w, d, y, h] of ROOFS) k.gable(px, y, pz, w, h, d, '#c9762e');
  for (const [a, b] of [[-0.112, -0.09], [0.018, -0.045], [0.05, 0.066], [0.126, 0.05]] as const) k.lamp(a, 0.02, b);
  for (const [a, b] of [[-0.03, 0], [0.03, 0], [0, -0.03]] as const) k.lamp(px + a, 0.018, pz + b, '#ffd27a', 0.045);
  k.lamp(x, 0.03, z, '#cfe8b0', 0.09);
}

/** The pavilion's roofs, one set back above another: how long, how deep, from what height, and how steep. */
const ROOFS: [w: number, d: number, y: number, h: number][] = [[0.066, 0.048, 0.042, 0.017], [0.052, 0.034, 0.0525, 0.019], [0.037, 0.0225, 0.0645, 0.018]];

/** The gilding: the pavilion's columns, its carved gable ends and eaves, and the finials like horns at every peak. */
export function drawGold(k: Kit) {
  const { x, z } = SALA;
  for (const i of [-1.5, -0.5, 0.5, 1.5]) for (const s of [-1, 1]) {
    k.box(x + i * 0.0165, 0.0285, z + s * 0.0148, 0.0027, 0.028, 0.0027, '#ffffff');
    k.box(x + i * 0.0165, 0.0165, z + s * 0.0148, 0.0044, 0.003, 0.0044, '#ffffff');
  }
  for (const s of [-1, 1]) k.box(x, 0.0195, z + s * 0.0148, 0.05, 0.0014, 0.0014, '#ffffff');
  for (const [w, d, y, h] of ROOFS) for (const s of [-1, 1]) {
    const e = x + s * (w / 2 + 0.0006);
    // The gable's face, inside its barge boards.
    k.solid([e, y + 0.001, z - d * 0.42, e, y + 0.001, z + d * 0.42, e, y + h * 0.86, z], '#ffffff');
    for (const f of [-1, 1]) {
      beam(k, [e + s * 0.0012, y - 0.0008, z + (f * d) / 2], [e + s * 0.0012, y + h, z], 0.0026, '#ffffff');
      // Where each board ends it curls up and out.
      beam(k, [e + s * 0.0012, y - 0.0008, z + (f * d) / 2], [e + s * 0.0025, y + 0.0042, z + f * (d / 2 + 0.0034)], 0.0018, '#ffffff');
      beam(k, [x - w / 2, y, z + (f * d) / 2], [x + w / 2, y, z + (f * d) / 2], 0.0016, '#ffffff');
    }
    beam(k, [e, y + h - 0.0005, z], [e + s * 0.0045, y + h + 0.0085, z], 0.0021, '#ffffff');
  }
  const [w, , y, h] = ROOFS[2]!;
  beam(k, [x - w / 2, y + h, z], [x + w / 2, y + h, z], 0.0018, '#ffffff');
}

/** The glass: the pyramid, and the three ridges of the growing houses. */
export function drawGlass(k: Kit) {
  const { x, z, half: r, foot, h } = PYRAMID;
  const c = [[-r, -r], [r, -r], [r, r], [-r, r]] as const;
  k.solid(c.flatMap(([a, b], i) => { const [d, e] = c[(i + 1) % 4]!; return [x + a, foot, z + b, x + d, foot, z + e, x, foot + h, z]; }), '#ffffff');
  for (let i = 0; i < 3; i++) k.gable(x - 0.004, 0.011, z + 0.094 + i * 0.022, 0.082, 0.011, 0.0205, '#ffffff');
}

const ROSE = { x: 0.062, z: -0.108 };
const ROSE_BEDS: [r0: number, r1: number, n: number][] = [[0.0125, 0.0215, 6], [0.0275, 0.0375, 10]];
const WILD: [x: number, z: number, w: number, d: number][] = [[-0.03, 0.078, 0.028, 0.02], [0.03, 0.064, 0.026, 0.014], [0.078, 0.075, 0.016, 0.026], [0.03, 0.134, 0.034, 0.018], [-0.03, 0.134, 0.034, 0.016], [-0.045, -0.118, 0.022, 0.03]];

/** What is in flower, from April to October. */
export function drawFlowers(k: Kit) {
  for (const [r0, r1, n] of ROSE_BEDS) for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) {
    const a = ((i + 0.22 + j * 0.14) / n) * Math.PI * 2;
    const r = j % 2 ? r0 + (r1 - r0) * 0.3 : r0 + (r1 - r0) * 0.72;
    k.drum(ROSE.x + Math.cos(a) * r, 0.0112, ROSE.z + Math.sin(a) * r, 0.0016, 0.0027, 0.0028, PETALS[(i + n) % PETALS.length]!, 5);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.drum(-0.004 + s * (0.018 + (i % 2) * 0.0028), 0.0122, -0.112 + (i - 5.5) * 0.0052, 0.0014, 0.0025, 0.003, MEADOW[(i + (s > 0 ? 2 : 0)) % 6]!, 5);
  for (const [n, [x, z, w, d]] of WILD.entries()) for (let i = 0; i < 12; i++) {
    const [a, r] = [i * 2.4, Math.sqrt((i + 0.5) / 12) * 0.4];
    k.drum(x + Math.cos(a) * r * w, 0.0102, z + Math.sin(a) * r * d, 0.0014, 0.0026, 0.0028 + (i % 3) * 0.001, MEADOW[(i + n) % 6]!, 5);
  }
  for (let i = 0; i < 9; i++) {
    const a = 0.65 + (i / 9) * Math.PI * 1.45;
    k.ball(0.048 + Math.cos(a) * 0.0605, 0.0105, 0.012 + Math.sin(a) * 0.0605, 0.0034, PETALS[i % 6]!, [1.2, 0.8, 1.2]);
  }
}

// ------------------------------------------------------------ Camp Randall

/** The bowl, `across` and `along` from its middle to its rim. */
export function drawStadium(k: Kit, panes: Kit, across: number, along: number) {
  const rim = (r: number, y: number): P3 => [(across * r) / 0.17, (along * r) / 0.17, y];
  const round = Math.PI * 2;
  const seat = (r: number) => ((r - 0.122) / 0.048) * 0.071 + 0.004;
  // The outside wall, with its row of openings.
  band(k, rim(0.158, 0), rim(0.172, 0.0765), 0, round, 44, '#d6d0c4');
  band(k, rim(0.1612, 0.012), rim(0.1655, 0.034), 0, round, 88, '#75726b', 2);
  band(k, rim(0.1705, 0.0765), rim(0.1735, 0.0765), 0, round, 44, '#efeae0');
  // Two rings of benches with a walk between, and the aisles down through them.
  band(k, rim(0.122, seat(0.122)), rim(0.143, seat(0.143)), 0, round, 44, '#c8080f');
  band(k, rim(0.143, seat(0.143)), rim(0.1465, seat(0.143)), 0, round, 44, '#d9d4ca');
  band(k, rim(0.1465, seat(0.143)), rim(0.1705, 0.0765), 0, round, 44, '#b3050b');
  for (let i = 0; i < 36; i++) {
    const a = ((i + 0.5) / 36) * round;
    for (const [r0, y0, r1, y1] of [[0.122, seat(0.122), 0.143, seat(0.143)], [0.1465, seat(0.143), 0.1705, 0.0765]] as const) band(k, rim(r0, y0 + 0.0006), rim(r1, y1 + 0.0006), a, a + 0.016, 1, '#e3ded3');
  }
  // The upper deck along the west side, with the press box on top of it.
  const [w0, w1] = [Math.PI * 0.7, Math.PI * 1.3];
  band(k, rim(0.166, 0.083), rim(0.192, 0.116), w0, w1, 18, '#c8080f');
  band(k, rim(0.166, 0.0775), rim(0.166, 0.083), w0, w1, 18, '#efeae0');
  band(k, rim(0.166, 0.0775), rim(0.188, 0.1), w0, w1, 18, '#a8a296');
  band(k, rim(0.176, 0), rim(0.193, 0.116), w0, w1, 36, '#c9c3b6', 2);
  band(k, rim(0.186, 0.096), rim(0.193, 0.116), w0, w1, 18, '#d6d0c4');
  // Its two ends, closed.
  for (const a of [w0, w1]) {
    const [p, q, r, s] = ([[0.166, 0.0775], [0.166, 0.083], [0.192, 0.116], [0.188, 0.1]] as const).map(([d, y]) => { const e = rim(d, y); return [Math.cos(a) * e[0], y, Math.sin(a) * e[1]]; });
    k.solid([...p!, ...q!, ...r!, ...p!, ...r!, ...s!], '#c9c3b6');
  }
  for (let i = 1; i < 12; i++) { const a = w0 + ((w1 - w0) * i) / 12; band(k, rim(0.166, 0.0836), rim(0.192, 0.1166), a, a + 0.014, 1, '#e3ded3'); }
  const [p0, p1] = [Math.PI * 0.86, Math.PI * 1.14];
  band(k, rim(0.187, 0.112), rim(0.187, 0.119), p0, p1, 8, '#f3efe6');
  band(panes, rim(0.187, 0.119), rim(0.185, 0.127), p0, p1, 8, '#ffffff');
  band(k, rim(0.2, 0.108), rim(0.2, 0.13), p0, p1, 8, '#e4dfd3');
  band(k, rim(0.183, 0.13), rim(0.202, 0.131), p0, p1, 8, '#f3efe6');
  // The suites along the east, a dark glass storey round the rim under a pale roof.
  band(panes, rim(0.1695, 0.0775), rim(0.1695, 0.0895), -0.95, 0.95, 16, '#ffffff');
  band(k, rim(0.178, 0.06), rim(0.178, 0.0905), -0.95, 0.95, 16, '#8f4a3a');
  band(k, rim(0.166, 0.0905), rim(0.1795, 0.0915), -0.95, 0.95, 16, '#efeae0');
  // The W in the seats of the east stand, to be read from across the field.
  k.solid(blockW((u, v) => {
    const r = 0.1475 + v * 0.0205;
    const a = -u * 0.24;
    const [x, z, y] = rim(r, seat(0.143) + ((r - 0.1465) / 0.024) * (0.0765 - seat(0.143)) + 0.0011);
    return [Math.cos(a) * x, y, Math.sin(a) * z];
  }, 0.17), '#fbf8f1');

  // The field: mown in bands, lined every ten yards, with red ends and a W in the middle.
  const [fw, ten] = [0.047, 0.0176];
  k.patch(0, 0, ((across * 0.122) / 0.17) * 2, ((along * 0.122) / 0.17) * 2, '#4a9146', 0.0055, 36);
  for (let i = 0; i < 10; i++) k.patch(0, (i - 4.5) * ten, fw * 2, ten, i % 2 ? '#4f9d4a' : '#5cab55', 0.0068, 4);
  for (const s of [-1, 1]) {
    k.patch(0, s * ten * 5.5, fw * 2, ten, RED, 0.0068, 4);
    k.patch(0, s * ten * 6.03, fw * 2 + 0.004, 0.002, '#ffffff', 0.0078, 4);
    k.patch(s * (fw + 0.001), 0, 0.002, ten * 12.1, '#ffffff', 0.0078, 4);
    for (const h of [-1, 1]) for (let i = 0; i < 20; i++) if (i % 2) k.patch(h * 0.0155, s * (i + 0.5) * ten * 0.25, 0.003, 0.0008, '#eef3ea', 0.0078, 4);
    // The goal, yellow, on its one post.
    const z = s * ten * 6.03;
    beam(k, [0, 0.0055, z + s * 0.002], [0, 0.0125, z + s * 0.002], 0.0018, '#f6d13a');
    beam(k, [-0.0068, 0.0125, z], [0.0068, 0.0125, z], 0.0015, '#f6d13a');
    for (const e of [-1, 1]) beam(k, [e * 0.0068, 0.0125, z], [e * 0.0068, 0.029, z], 0.0013, '#f6d13a');
  }
  for (let i = 0; i <= 10; i++) k.patch(0, (i - 5) * ten, fw * 2, i % 5 ? 0.0011 : 0.0019, '#ffffff', 0.0078, 4);
  for (const [s, y, c] of [[1.22, 0.0084, '#ffffff'], [1, 0.0091, RED]] as const) k.solid(blockW((u, v) => [(v - 0.5) * 0.021 * s, y, -u * 0.0125 * s], 0.2), c);
  // The scoreboard over the north end, and flags round the rim.
  for (const s of [-1, 1]) k.box(s * 0.024, 0.086, along * 1.02, 0.004, 0.05, 0.004, '#8d9296');
  k.box(0, 0.113, along * 1.02, 0.07, 0.034, 0.007, '#23282d');
  k.box(0, 0.1345, along * 1.02, 0.072, 0.009, 0.0085, RED);
  panes.box(0, 0.1115, along * 1.02 - 0.004, 0.06, 0.024, 0.0006, '#ffffff');
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 0.32 + (i / 13) * -Math.PI * 1.5;
    if (Math.abs(a) < 1 || i % 7 === 6) continue;
    const [x, z] = [Math.cos(a) * across * 1.01, Math.sin(a) * along * 1.01];
    beam(k, [x, 0.0765, z], [x, 0.1, z], 0.001, '#e9e6dc');
    k.solid([x, 0.1, z, x, 0.0925, z, x + 0.011, 0.0962, z], i % 2 ? RED : '#fbf8f1');
  }
}

// ------------------------------------------------------------ Monona Terrace

/** Wright's crescent on the lake: x runs out over the water. Seven tall round-headed windows of blue glass in a white wall, a garden on the roof, and a round tower at each end where the ramps wind down. */
export function drawTerrace(k: Kit, panes: Kit) {
  const [half, WHITE] = [Math.PI / 2, '#f5f2ea'];
  const R = 0.108;
  const r = (q: number, y: number): P3 => [q, q, y];
  band(k, r(0.113, 0), r(0.113, 0.013), -half, half, 28, '#d8d3c7');
  band(k, r(0.1132, 0.003), r(0.1132, 0.0095), -half * 0.94, half * 0.94, 42, '#5d6a72', 2);
  band(k, r(0.1, 0.013), r(0.117, 0.013), -half, half, 28, WHITE);
  band(k, r(0.117, 0.013), r(0.117, 0.0165), -half, half, 28, WHITE);
  band(k, r(R, 0.013), r(R, 0.054), -half, half, 28, WHITE);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.345;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (d: number, y: number): P3 => [c * d, y, s * d];
    // A pale surround, the glass a little in front of it, and its bars.
    arch(k, at(R + 0.0012, 0.0145), [-s, c], 0.031, 0.0375, '#ffffff');
    arch(panes, at(R + 0.002, 0.0155), [-s, c], 0.0265, 0.034, '#ffffff');
    for (const u of [-0.0055, 0.0055]) beam(k, [c * (R + 0.0025) - s * u, 0.0155, s * (R + 0.0025) + c * u], [c * (R + 0.0025) - s * u, 0.0475, s * (R + 0.0025) + c * u], 0.001, WHITE);
    const m = a + 0.1725;
    if (i < 6) k.box(Math.cos(m) * (R + 0.002), 0.034, Math.sin(m) * (R + 0.002), 0.008, 0.042, 0.0075, WHITE, m);
  }
  // The roof: a broad brim, then the garden, its beds in curves round a dome and a fountain.
  band(k, r(0.1165, 0.054), r(0.1165, 0.0585), -half, half, 28, WHITE);
  band(k, r(R, 0.054), r(0.1165, 0.054), -half, half, 28, '#e4dfd3');
  band(k, r(0.111, 0.0585), r(0.1165, 0.0585), -half, half, 28, WHITE);
  band(k, r(0, 0.0555), r(0.112, 0.0555), -half, half, 28, '#ddd4c2');
  for (const [q, n] of [[0.094, 5], [0.075, 4], [0.056, 3]] as const) for (let i = 0; i < n; i++) {
    const [a, b] = [-half + ((i + 0.14) / n) * Math.PI, -half + ((i + 0.86) / n) * Math.PI];
    band(k, r(q - 0.005, 0.0585), r(q + 0.005, 0.0585), a, b, 6, '#6fa85a');
    for (const e of [-0.005, 0.005]) band(k, r(q + e, 0.0555), r(q + e, 0.0587), a, b, 6, WHITE);
    for (let j = 0; j < 3; j++) { const g = a + ((b - a) * (j + 0.5)) / 3; k.ball(Math.cos(g) * q, 0.0615, Math.sin(g) * q, 0.0042, j % 2 ? '#4f8f49' : '#5fa153'); }
  }
  k.drum(0.024, 0.0555, 0, 0.0145, 0.0155, 0.0035, WHITE, 20);
  k.patch(0.024, 0, 0.025, 0.025, WATER, 0.0594, 20);
  k.drum(0.024, 0.059, 0, 0.001, 0.0022, 0.009, '#dff1f6', 6);
  k.ball(0.004, 0.0555, 0, 0.013, '#dfe3e2', [0.8, 0.75, 1]);
  for (const s of [-1, 1]) {
    // The ramps, as a stack of rings.
    for (let i = 0; i < 4; i++) { k.drum(0.001, i * 0.0125, s * 0.117, 0.0165, 0.0165, 0.0055, '#7e8a90', 16); k.drum(0.001, i * 0.0125 + 0.0055, s * 0.117, 0.0195, 0.0195, 0.007, WHITE, 16); }
    k.ball(0.001, 0.05, s * 0.117, 0.0165, '#eceae2', [1, 0.55, 1]);
    k.lamp(0.09, 0.063, s * 0.062);
  }
  k.lamp(0.112, 0.063, 0);
}

// ------------------------------------------------------------ the Memorial Union, from the lake

/** The front of its two halls (`face` and `bay`: how far out each stands, how wide, how high), and what is between it and the water. x runs out to the lake. */
export function drawUnion(k: Kit, panes: Kit) {
  const TRIM = '#f6ecd4';
  // The middle, three tall round-headed windows over three doors; the wings, a row of arches with small windows above.
  const [bay, face] = [-0.0105, -0.0215];
  k.box(bay + 0.0006, 0.0275, 0, 0.0014, 0.0022, 0.051, TRIM);
  k.box(bay + 0.0006, 0.0552, 0, 0.0022, 0.0022, 0.053, TRIM);
  for (const i of [-1, 0, 1]) {
    arch(k, [bay + 0.0005, 0.0298, i * 0.0145], [0, 1], 0.0108, 0.0232, TRIM);
    arch(panes, [bay + 0.0011, 0.0308, i * 0.0145], [0, 1], 0.0086, 0.0212, '#ffffff');
    arch(k, [bay + 0.0005, 0.0125, i * 0.0145], [0, 1], 0.0112, 0.0138, TRIM);
    arch(panes, [bay + 0.0011, 0.0125, i * 0.0145], [0, 1], 0.0088, 0.0124, '#ffffff');
  }
  for (const s of [-1, 1]) {
    k.box(face + 0.0006, 0.0312, s * 0.0455, 0.0014, 0.0018, 0.039, TRIM);
    k.box(face + 0.0006, 0.045, s * 0.0455, 0.0022, 0.002, 0.039, TRIM);
    for (const i of [0, 1, 2]) {
      const z = s * (0.0325 + i * 0.0123);
      arch(k, [face + 0.0005, 0.0125, z], [0, 1], 0.0102, 0.0172, TRIM);
      arch(panes, [face + 0.0011, 0.0125, z], [0, 1], 0.008, 0.0156, '#ffffff');
      panes.box(face + 0.0011, 0.0383, z, 0.0006, 0.0072, 0.0052, '#ffffff');
    }
  }
  // Broad steps from the terrace down into the lake.
  for (let i = 0; i < 3; i++) k.box(0.0925 + i * 0.0062, 0.0085 - i * 0.0028, 0, 0.0064, 0.017 - i * 0.0055, 0.19 - i * 0.004, i % 2 ? '#d9d2c2' : '#cbc4b4');
  // The stage at the west end, under its curved shell.
  const [sx, sz] = [0.062, 0.079];
  k.box(sx, 0.0245, sz, 0.034, 0.005, 0.024, TIMBER);
  for (let i = 0; i < 6; i++) {
    const at = (j: number, d: number): P3 => { const a = (j / 6) * Math.PI; return [sx + Math.cos(a) * 0.0185 * (1 - d * 0.18), 0.026 + Math.sin(a) * 0.0235 * (1 - d * 0.22), sz - 0.009 + d * 0.021]; };
    k.solid([...at(i, 0), ...at(i + 1, 0), ...at(i + 1, 1), ...at(i, 0), ...at(i + 1, 1), ...at(i, 1)], i % 2 ? '#f4efe4' : '#e9dfc9');
  }
  k.lamp(sx, 0.036, sz - 0.004, '#ffdba0', 0.05);
  // Lamps on posts along the edge, with the bulbs strung between them.
  const post = (i: number): P3 => [0.087, 0.05, -0.088 + i * 0.0352];
  for (let i = 0; i < 6; i++) {
    const [a, b] = [post(i), post(i + 1)];
    beam(k, [a[0], 0.02, a[2]], a, 0.0013, '#3d4a44');
    k.ball(a[0], 0.0512, a[2], 0.0023, '#fff2cf');
    if (i % 2 === 0) k.lamp(a[0], 0.0512, a[2]);
    if (i === 5) break;
    for (let j = 0; j < 4; j++) {
      const p = (t: number): P3 => [a[0], a[1] - Math.sin(t * Math.PI) * 0.0055, a[2] + (b[2] - a[2]) * t];
      beam(k, p(j / 4), p((j + 1) / 4), 0.0005, '#3d4a44');
      if (j) k.ball(...p(j / 4), 0.0011, '#ffe9a8');
    }
  }
  // The pier: planks on posts, and a wider end to jump from.
  pier(k, 0.11, -0.05, 0.12, 0.0125);
  pier(k, 0.224, -0.05, 0.026, 0.044);
  beam(k, [0.234, 0.031, -0.0665], [0.234, 0.044, -0.0665], 0.0013, '#3d4a44');
  k.lamp(0.234, 0.045, -0.0665);
}

/** The sailing club's boats, tied up along the pier until they come out for the winter. */
export function drawMoored(k: Kit) {
  for (const [x, s, c] of [[0.14, -1, '#f4efe4'], [0.172, -1, '#d9483b'], [0.155, 1, '#3d8fe0'], [0.192, 1, '#f4efe4']] as const) dinghy(k, x, -0.05 + s * 0.0175, c);
}

function pier(k: Kit, x: number, z: number, long: number, wide: number) {
  const n = Math.round(long / 0.0045);
  for (let i = 0; i < n; i++) k.box(x + (i + 0.5) * (long / n), 0.0292, z, (long / n) * 0.86, 0.002, wide, i % 3 ? PLANK : '#a27f57');
  for (const s of [-1, 1]) {
    k.box(x + long / 2, 0.0272, z + s * (wide / 2 - 0.001), long, 0.0024, 0.0016, TIMBER);
    for (let i = 0; i <= Math.round(long / 0.024); i++) k.drum(x + Math.min(long - 0.001, i * 0.024 + 0.001), 0, z + s * (wide / 2), 0.0013, 0.0013, 0.034, '#6d5238', 6);
  }
}

/** A small sailing boat tied up, its sail rolled along the boom. */
function dinghy(k: Kit, x: number, z: number, color: string) {
  const hull = ([[-0.0125, 0.0165, 0.0042, 0.0038], [-0.004, 0.0165, 0.0048, 0.0052], [0.006, 0.0168, 0.0046, 0.004], [0.0145, 0.0178, 0.0022, 0.0003]] as [number, number, number, number][]).map(([a, ...r]): [number, number, number, number] => [x + a, ...r]);
  tube(k, hull, 6, color, { z, from: Math.PI, to: Math.PI * 2 });
  tube(k, hull.map(([a, y, , w]) => [a, y, 0.0004, w]), 2, '#e9dcc0', { z, from: 0, to: Math.PI });
  beam(k, [x + 0.003, 0.0165, z], [x + 0.003, 0.054, z], 0.001, '#e9e6dc');
  beam(k, [x + 0.003, 0.022, z], [x - 0.0115, 0.0225, z], 0.0026, '#fbf8f1');
}

// ------------------------------------------------------------ things a camera follows

const own = (draw: (k: Kit) => void): THREE.BufferGeometry => {
  const kit = createKit();
  draw(kit.at(0, 0));
  return kit.mesh(new THREE.MeshBasicMaterial())!.geometry;
};

/** A sloop's hull, deck, mast and boom, bow toward +z in the scene; and its two sails, filled from one side. */
export function sloop(): { hull: THREE.BufferGeometry; sails: THREE.BufferGeometry } {
  const line: [number, number, number, number][] = [[-0.102, 0.05, 0.026, 0.023], [-0.05, 0.048, 0.034, 0.033], [0.01, 0.048, 0.036, 0.034], [0.065, 0.051, 0.03, 0.021], [0.122, 0.058, 0.007, 0.0008]];
  const hull = own((k) => {
    tube(k, line, 8, '#f7f3ea', { from: Math.PI, to: Math.PI * 2 });
    tube(k, line.map(([x, y, h, w]) => [x, y - 0.002, h * 0.28, w * 1.015]), 8, '#2f5d8a', { from: Math.PI, to: Math.PI * 2 });
    tube(k, line.map(([x, y, , w]) => [x, y, 0.001, w]), 2, '#d8b888', { from: 0, to: Math.PI });
    k.solid([-0.102, 0.05, -0.023, -0.102, 0.05, 0.023, -0.102, 0.024, 0], '#e6e0d2');
    // The cabin forward of the well, with its windows, and the well itself.
    tube(k, [[0.002, 0.05, 0.014, 0.019], [0.034, 0.051, 0.0135, 0.015], [0.052, 0.052, 0.002, 0.008]], 4, '#fbf8f1', { from: 0, to: Math.PI });
    k.solid([0.002, 0.05, -0.019, 0.002, 0.05, 0.019, 0.002, 0.064, 0], '#c9b48f');
    for (const s of [-1, 1]) k.box(0.02, 0.0562, s * 0.0166, 0.02, 0.0042, 0.0012, '#3b4a57');
    k.box(-0.048, 0.0515, 0, 0.07, 0.0016, 0.034, '#9c7748');
    beam(k, [-0.085, 0.053, 0], [-0.06, 0.064, 0], 0.003, '#7a5230');
    beam(k, [0.02, 0.05, 0], [0.016, 0.345, 0], 0.0048, '#e9e6dc');
    beam(k, [0.02, 0.078, 0], [-0.092, 0.08, 0.016], 0.0046, '#c79a5a');
    beam(k, [0.119, 0.06, 0], [0.0165, 0.29, 0], 0.0011, '#8d9296');
    beam(k, [-0.1, 0.052, 0], [0.016, 0.343, 0], 0.0009, '#8d9296');
  });
  // Each sail in strips, bellied out to leeward.
  const cloth = (t: number[], a: P3, b: P3, c: P3, belly: number) => {
    const n = 6;
    const at = (u: number, v: number) => {
      const w = 1 - u - v;
      return [a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v + belly * 4 * v * (1 - v) * (1 - u) * (u + 0.35)];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      const [u, v, s] = [i / n, j / n, 1 / n];
      t.push(...at(u, v), ...at(u + s, v), ...at(u, v + s));
      if (i + j < n - 1) t.push(...at(u + s, v), ...at(u + s, v + s), ...at(u, v + s));
    }
  };
  const sails = own((k) => {
    const t: number[] = [];
    cloth(t, [0.016, 0.084, 0], [0.0135, 0.335, 0], [-0.092, 0.084, 0.016], 0.026);
    cloth(t, [0.114, 0.068, 0], [0.0185, 0.278, 0], [0.004, 0.074, 0.02], 0.02);
    k.solid(t, '#ffffff');
  });
  // They were drawn with x forward; in the scene a boat heads toward z.
  return { hull: hull.rotateY(-Math.PI / 2), sails: sails.rotateY(-Math.PI / 2) };
}

/** A small airliner, nose toward -z in the scene. */
export function airliner(): THREE.BufferGeometry {
  return own((k) => {
    const body: [number, number, number, number][] = [[0.13, 0.001, 0.0015, 0.0015], [0.124, 0.002, 0.0075, 0.0075], [0.11, 0.0035, 0.013, 0.013], [0.09, 0.004, 0.016, 0.016], [-0.05, 0.004, 0.016, 0.016], [-0.09, 0.007, 0.0115, 0.011], [-0.125, 0.012, 0.004, 0.0035]];
    tube(k, body, 10, '#f4f3ee');
    tube(k, body.slice(2, 6).map(([x, y, h, w]) => [x, y - 0.0003, h * 1.01, w * 1.01]), 4, '#c9cdd0', { from: Math.PI * 1.15, to: Math.PI * 1.85 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 17; i++) k.box(0.082 - i * 0.0087, 0.0085, s * 0.0155, 0.0042, 0.0036, 0.0012, '#3b4a57');
      k.solid([0.119, 0.0085, 0, 0.1065, 0.0152, 0, 0.112, 0.0092, s * 0.0112, 0.119, 0.0085, 0, 0.112, 0.0092, s * 0.0112, 0.119, 0.0065, s * 0.0076], '#2b3640');
      // Swept wings with a little lift to them, turned up at the tips, and an engine under each.
      const wing = (y: number): number[] => [0.034, y - 0.002, s * 0.012, -0.022, y - 0.002, s * 0.012, -0.05, y + 0.01, s * 0.155, 0.034, y - 0.002, s * 0.012, -0.05, y + 0.01, s * 0.155, -0.034, y + 0.01, s * 0.155];
      k.solid(wing(-0.003), '#e2e4e4');
      k.solid(wing(-0.0065), '#b9bec1');
      k.solid([0.034, -0.005, s * 0.012, 0.034, -0.0085, s * 0.012, -0.034, 0.0035, s * 0.155, 0.034, -0.005, s * 0.012, -0.034, 0.0035, s * 0.155, -0.034, 0.007, s * 0.155], '#cfd3d5');
      k.solid([-0.034, 0.007, s * 0.155, -0.05, 0.007, s * 0.155, -0.053, 0.021, s * 0.161, -0.034, 0.007, s * 0.155, -0.053, 0.021, s * 0.161, -0.045, 0.021, s * 0.161], RED);
      tube(k, [[0.031, -0.0115, 0.0075, 0.0075], [0.022, -0.0115, 0.0088, 0.0088], [0.002, -0.0112, 0.007, 0.007], [-0.01, -0.011, 0.004, 0.004]], 8, '#dcdedd', { z: s * 0.052 });
      tube(k, [[0.0312, -0.0115, 0.0072, 0.0072], [0.0315, -0.0115, 0.0002, 0.0002]], 8, '#2b3640', { z: s * 0.052 });
      k.solid([-0.09, 0.0105, s * 0.006, -0.119, 0.0125, s * 0.003, -0.128, 0.016, s * 0.052, -0.09, 0.0105, s * 0.006, -0.128, 0.016, s * 0.052, -0.117, 0.016, s * 0.052], '#e2e4e4');
    }
    for (const z of [-0.0012, 0.0012]) k.solid([-0.078, 0.016, z, -0.12, 0.014, z, -0.135, 0.061, 0, -0.078, 0.016, z, -0.135, 0.061, 0, -0.119, 0.061, 0], RED);
  }).rotateY(Math.PI / 2);
}

/** What goes over the causeway, each to be coupled behind the last: an engine, and four kinds of wagon. Forward is +z in the scene. */
export function rollingStock(): { engine: THREE.BufferGeometry; cars: THREE.BufferGeometry[] } {
  const trucks = (k: Kit) => {
    k.box(0, -0.0068, 0, 0.055, 0.0018, 0.0125, '#2b2d30');
    for (const s of [-1, 1]) {
      k.box(s * 0.0185, -0.009, 0, 0.0125, 0.0026, 0.0135, '#3a3d41');
      for (const w of [-0.0036, 0.0036]) for (const e of [-1, 1]) k.box(s * 0.0185 + w, -0.0096, e * 0.0066, 0.0042, 0.0042, 0.001, '#17181a');
      k.box(s * 0.0288, -0.0066, 0, 0.0026, 0.0016, 0.002, '#2b2d30');
    }
  };
  const car = (draw: (k: Kit) => void) => own((k) => { trucks(k); draw(k); }).rotateY(-Math.PI / 2);
  return {
    // A long hood with its grilles, the cab, a short nose, and handrails down both sides.
    engine: car((k) => {
      k.box(0, -0.0048, 0, 0.0565, 0.0026, 0.0175, '#d8d9d6');
      k.box(-0.0085, 0.0035, 0, 0.0375, 0.0145, 0.0115, RED);
      k.box(-0.0085, 0.0113, 0, 0.0375, 0.0012, 0.0095, '#3a3d41');
      k.box(0.0148, 0.0052, 0, 0.0095, 0.0178, 0.0165, RED);
      k.box(0.0148, 0.0146, 0, 0.0108, 0.0012, 0.0175, '#d8d9d6');
      k.box(0.0232, 0.0008, 0, 0.0075, 0.009, 0.0115, RED);
      k.box(0.0197, 0.0098, 0, 0.0006, 0.0048, 0.0135, '#26323b');
      for (const s of [-1, 1]) {
        k.box(0.0148, 0.0098, s * 0.0084, 0.006, 0.0046, 0.0006, '#26323b');
        for (const x of [-0.0215, -0.0125, -0.0035]) k.box(x, 0.0055, s * 0.006, 0.0066, 0.0058, 0.0006, '#8f0a0e');
        k.box(-0.0085, -0.0008, s * 0.0061, 0.0378, 0.0022, 0.0006, '#e9e9e6');
        beam(k, [-0.0275, 0.0018, s * 0.0083], [0.0095, 0.0018, s * 0.0083], 0.0006, '#f4f3ee');
      }
      for (const x of [-0.0205, -0.0105]) k.drum(x, 0.0118, 0, 0.0036, 0.0036, 0.0012, '#26282b', 10);
      k.box(0.0272, 0.0052, 0, 0.0008, 0.0022, 0.0036, '#fff6d8');
    }),
    cars: [
      // A boxcar, with ribs and a door.
      ...([['#7b3b2c', '#5d2c21'], ['#3f5b4a', '#304839']] as const).map(([c, door]) => car((k) => {
        k.box(0, 0.0035, 0, 0.0545, 0.0185, 0.0165, c);
        k.box(0, 0.0132, 0, 0.0555, 0.0012, 0.0172, '#a9a8a2');
        for (const s of [-1, 1]) { k.box(0, 0.003, s * 0.0085, 0.0135, 0.0162, 0.0008, door); for (const x of [-0.0225, -0.0165, -0.0105, 0.0105, 0.0165, 0.0225]) k.box(x, 0.0035, s * 0.0084, 0.001, 0.0175, 0.0006, '#d8c9b8'); }
      })),
      // A covered hopper for grain: sloped at the bottom, hatches along the top.
      car((k) => {
        k.box(0, 0.0058, 0, 0.0545, 0.013, 0.0165, '#c9c6bb');
        for (const x of [-0.017, 0, 0.017]) k.drum(x, -0.006, 0, 0.0108, 0.0035, 0.0056, '#b3b0a5', 4, Math.PI / 4);
        for (let i = 0; i < 5; i++) k.box(-0.0205 + i * 0.01025, 0.013, 0, 0.0066, 0.0012, 0.0066, '#8f8c83');
        for (const s of [-1, 1]) for (let i = 0; i < 9; i++) k.box(-0.0245 + i * 0.0061, 0.0058, s * 0.0084, 0.0009, 0.0128, 0.0006, '#a5a297');
      }),
      // A tank car.
      car((k) => {
        tube(k, [[-0.0272, 0.0028, 0.001, 0.001], [-0.0262, 0.0028, 0.0068, 0.0068], [-0.0235, 0.0028, 0.0084, 0.0084], [0.0235, 0.0028, 0.0084, 0.0084], [0.0262, 0.0028, 0.0068, 0.0068], [0.0272, 0.0028, 0.001, 0.001]], 12, '#2d3135');
        k.drum(0, 0.0108, 0, 0.0036, 0.0036, 0.0028, '#4a4f55', 10);
        for (const s of [-1, 1]) k.box(0, 0.0036, s * 0.0084, 0.012, 0.005, 0.0006, '#e9e6dc');
      }),
    ],
  };
}
