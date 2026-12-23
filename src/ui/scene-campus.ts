// A company campus built like a shelf of storybooks: an emerald city, a chocolate factory, a castle round a court, a
// barn, a hall under a hill, all joined by glass skyways over the lawns. Where each stands, and which way it faces, is
// in the city's shape (`halls`); this file only knows how each kind is built. Sizes are true, near enough. Heights and
// anything that makes a building itself are drawn larger.
//
// In each builder x runs along the hall's long side, `w` miles of it, and z to its left.

import * as THREE from 'three';
import type { Landmark } from '../core/types';
import type { Kit } from './scene-landmarks';

export type Hall = NonNullable<Landmark['halls']>[number];

const LAWN = '#7cb064';
const PATH = '#c9a58c';
const ROAD = '#d9ceb8';
const WATER = '#4f9cc4';
const GLASS = '#8fc3d4';
const SLATE = '#6f7f92';

/** A roof that slopes in from all four sides. */
function hip(k: Kit, x: number, y: number, z: number, w: number, d: number, h: number, color: string) {
  const [a, b] = [w / 2 + 0.002, d / 2 + 0.002];
  const [ra, rb] = w >= d ? [a - b * 0.9, 0] : [0, b - a * 0.9];
  const [p, q, r, s] = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]] as const;
  const [m, n] = [[x - ra, y + h, z - rb], [x + ra, y + h, z + rb]] as const;
  k.solid(w >= d ? [...p, ...q, ...n, ...p, ...n, ...m, ...r, ...s, ...m, ...r, ...m, ...n, ...q, ...r, ...n, ...s, ...p, ...m]
    : [...q, ...r, ...n, ...q, ...n, ...m, ...s, ...p, ...m, ...s, ...m, ...n, ...p, ...q, ...m, ...r, ...s, ...n], color);
}

/** One wing: walls with windows, and a roof that slopes. */
function wing(k: Kit, x: number, z: number, w: number, d: number, h: number, wall: string, roof: string, rise = 0.012) {
  k.block(x, z, w, d, h, wall, 0, false, false);
  hip(k, x, h, z, w, d, rise, roof);
}

/** A round tower, plain or with battlements, under a pointed roof or none. */
function tower(k: Kit, x: number, z: number, r: number, h: number, wall: string, roof?: string, rise = r * 2.6) {
  k.drum(x, 0, z, r, r * 1.06, h, wall, 10);
  if (roof) k.drum(x, h, z, 0, r * 1.28, rise, roof, 10);
  else {
    k.drum(x, h - 0.004, z, r * 1.16, r * 1.16, 0.004, wall, 10);
    for (let i = 0; i < 5; i++) k.box(x + Math.cos(i * 1.257) * r, h + 0.002, z + Math.sin(i * 1.257) * r, r * 0.5, 0.005, r * 0.5, wall);
  }
}

/** An onion dome on a neck, with its spike. */
function onion(k: Kit, x: number, y: number, z: number, r: number, color: string, spike = '#f0c84a') {
  k.drum(x, y, z, r * 0.8, r * 0.9, r * 0.5, color, 12);
  k.ball(x, y + r * 1.15, z, r, color, [1, 1.05, 1]);
  k.drum(x, y + r * 1.75, z, 0, r * 0.62, r * 1.3, color, 10);
  k.box(x, y + r * 3.1, z, r * 0.12, r * 0.7, r * 0.12, spike);
}

function tree(k: Kit, x: number, z: number, s: number, pine = false) {
  k.box(x, 0.005 * s, z, 0.0018 * s, 0.01 * s, 0.0018 * s, '#7a5f45');
  if (pine) k.drum(x, 0.006 * s, z, 0, 0.0085 * s, 0.03 * s, '#3f7550', 7);
  else k.ball(x, 0.0165 * s, z, 0.0088 * s, '#5a9450', [1, 1.1, 1]);
}

const CASTLE = '#a79a86';

/** How tall each kind stands, for its name to float over. */
export const HALL_TALL: Record<Hall['kind'], number> = {
  prairie: 0.05, learning: 0.05, buried: 0.04, burrow: 0.04, barn: 0.075, stable: 0.05, treehouse: 0.07, station: 0.08, castle: 0.09, keep: 0.09, dome: 0.075,
  great: 0.09, emerald: 0.09, onion: 0.1, factory: 0.085, timber: 0.075, cards: 0.07, moated: 0.06, desert: 0.05, island: 0.05, saucer: 0.05,
};

const HALLS: Record<Hall['kind'], (k: Kit, w: number, h: Hall) => void> = {
  // The first ones: long low wings under sloping roofs, set at angles round a garden.
  prairie(k, w, h) {
    const wall = h.color ?? '#c79c76';
    const roof = h.roof ?? SLATE;
    wing(k, 0, 0.004, w, 0.02, 0.028, wall, roof);
    wing(k, w * 0.26, -0.009, 0.02, 0.026, 0.028, wall, roof);
    k.box(-w * 0.1, 0.016, -0.0065, 0.012, 0.032, 0.004, GLASS);
    k.lamp(0, 0.03, -0.014);
  },
  // A long curve of classrooms running into a drum of a theatre, its flat white roof the biggest there is.
  learning(k) {
    const RIB = 15;
    for (let i = 0; i < RIB; i++) {
      // From the top of the curve round its far side and back along the bottom.
      const [a, b] = [i, i + 1].map((n) => Math.PI * (0.42 + (n / RIB) * 1.12)) as [number, number];
      const at = (r: number, t: number) => [-0.011 + Math.cos(t) * r, -0.049 + Math.sin(t) * r] as const;
      const [p, q, r, s] = [at(0.044, a), at(0.075, a), at(0.075, b), at(0.044, b)];
      const H = 0.03;
      k.solid([p[0], H, p[1], q[0], H + 0.004, q[1], r[0], H + 0.004, r[1], p[0], H, p[1], r[0], H + 0.004, r[1], s[0], H, s[1]], '#b4bcc3');
      for (const [[x0, z0], [x1, z1], low, high, c] of [[q, r, 0, H + 0.004, '#d3c4a8'], [p, s, 0, H, '#d3c4a8'], [p, s, 0.006, 0.013, '#4d6472'], [p, s, 0.018, 0.025, '#4d6472'], [q, r, 0.016, 0.024, '#4d6472']] as const) {
        // The glass a hair proud of the wall it is in.
        const out = low ? (x0 === q[0] ? 1.006 : 0.99) : 1;
        const [u0, v0, u1, v1] = [-0.011 + (x0 + 0.011) * out, -0.049 + (z0 + 0.049) * out, -0.011 + (x1 + 0.011) * out, -0.049 + (z1 + 0.049) * out];
        k.solid([u0, low, v0, u1, low, v1, u1, high, v1, u0, low, v0, u1, high, v1, u0, high, v0], c);
      }
    }
    k.block(0.022, -0.115, 0.032, 0.034, 0.028, '#c9b896');
    k.drum(0, 0, 0.03, 0.055, 0.055, 0.036, '#d3c4a8', 28);
    k.drum(0, 0.02, 0.03, 0.0556, 0.0556, 0.01, '#4d6472', 28);
    k.drum(0, 0.036, 0.03, 0.056, 0.057, 0.004, '#9aa4ad', 28);
    k.drum(0, 0.0402, 0.03, 0.044, 0.044, 0.001, '#f2f2ee', 28);
    k.box(0.05, 0.012, 0.008, 0.022, 0.024, 0.022, '#a8453f', -0.6);
    k.patch(0.012, -0.05, 0.05, 0.02, WATER, 0.0115, 16);
    for (let i = 0; i < 7; i++) k.lamp(-0.011 + Math.cos(1.6 + i * 0.5) * 0.04, 0.02, -0.049 + Math.sin(1.6 + i * 0.5) * 0.04);
  },
  // The great auditorium is underground: a meadow on the roof, and a rock face down one side.
  buried(k, w) {
    k.drum(0, 0, 0, w * 0.27, w * 0.4, 0.014, LAWN, 20);
    k.drum(w * 0.14, 0, 0, w * 0.24, w * 0.36, 0.0135, LAWN, 20);
    k.drum(-w * 0.16, 0, 0, w * 0.22, w * 0.33, 0.0132, LAWN, 20);
    for (let i = 0; i < 11; i++) {
      const a = 0.62 + (i / 10) * 1.9;
      k.box(Math.cos(a) * w * 0.47, 0.008, Math.sin(a) * w * 0.36, 0.019, 0.016 + (i % 3) * 0.002, 0.008, i % 2 ? '#a5764f' : '#b98a5e', a + Math.PI / 2);
    }
    for (let i = 0; i < 26; i++) {
      const [a, r] = [i * 2.4, w * 0.3 * Math.sqrt(i / 26)];
      k.drum(Math.cos(a) * r * 1.25, 0.013, Math.sin(a) * r * 0.75, 0, 0.0026, 0.007, ['#d98bb0', '#e3c04a', '#a97fc0', '#9fbf62'][i % 4]!, 5);
    }
    // The way in.
    k.box(w * 0.46, 0.011, -0.012, 0.012, 0.022, 0.026, GLASS);
    k.lamp(w * 0.47, 0.018, -0.012);
  },
  // Rooms dug into a hillside, grass over them and round doors along the front.
  burrow(k, w) {
    k.drum(0, 0, 0.004, w * 0.26, w * 0.52, 0.021, LAWN, 16);
    k.drum(w * 0.3, 0, 0.006, w * 0.14, w * 0.32, 0.014, LAWN, 14);
    for (const [i, c] of ['#3f7f5a', '#e0b23a', '#b8453a', '#3f6f9a', '#3f7f5a'].entries()) {
      const a = -Math.PI / 2 + (i - 2) * 0.42;
      const [x, z] = [Math.cos(a) * w * 0.43, 0.004 + Math.sin(a) * w * 0.43];
      k.ball(x, 0.006, z, 0.0062, '#8f7a5a');
      k.ball(x + Math.cos(a) * 0.0028, 0.006, z + Math.sin(a) * 0.0028, 0.0045, c);
      k.lamp(x + Math.cos(a) * 0.006, 0.01, z + Math.sin(a) * 0.006, '#ffd98a', 0.02);
    }
    for (const x of [-0.008, 0.01]) k.drum(x, 0.018, 0.006, 0.0014, 0.0018, 0.01, '#9a6a4a', 6);
  },
  barn(k, w) {
    k.block(0, 0.006, w, 0.026, 0.028, '#b2382e', 0, false, false);
    // The roof breaks halfway, as a barn's does.
    for (const s of [-1, 1]) {
      const [eave, knee] = [0.006 + s * 0.0155, 0.006 + s * 0.0095];
      const [a, b] = [-w / 2 - 0.002, w / 2 + 0.002];
      k.solid([a, 0.027, eave, b, 0.027, eave, b, 0.04, knee, a, 0.027, eave, b, 0.04, knee, a, 0.04, knee, a, 0.04, knee, b, 0.04, knee, b, 0.046, 0.006, a, 0.04, knee, b, 0.046, 0.006, a, 0.046, 0.006], '#8f9aa0');
      const e = s * w / 2;
      k.solid([e, 0.028, 0.006 - 0.013, e, 0.028, 0.006 + 0.013, e, 0.04, 0.006 + 0.0095, e, 0.028, 0.006 - 0.013, e, 0.04, 0.006 + 0.0095, e, 0.04, 0.006 - 0.0095, e, 0.04, 0.006 - 0.0095, e, 0.04, 0.006 + 0.0095, e, 0.046, 0.006], '#b2382e');
    }
    k.box(-w * 0.1, 0.01, -0.0075, 0.013, 0.02, 0.001, '#f4efe4');
    k.box(-w * 0.1, 0.01, -0.0082, 0.0105, 0.017, 0.001, '#8f2b24');
    k.box(0, 0.049, 0.006, 0.006, 0.008, 0.006, '#f4efe4');
    for (const [x, h] of [[w * 0.62, 0.052], [w * 0.62 + 0.015, 0.042]] as const) {
      k.drum(x, 0, 0.01, 0.0068, 0.0068, h, '#dfe3e4', 12);
      k.ball(x, h, 0.01, 0.0068, '#b9c4ca', [1, 0.8, 1]);
    }
    // A few cows out in front.
    for (const [x, z, c] of [[-0.03, -0.034, '#f4f1ea'], [-0.012, -0.043, '#3d3a38'], [0.012, -0.036, '#f4f1ea']] as const) {
      k.ball(x, 0.0055, z, 0.004, c, [1.6, 0.9, 0.8]);
      k.ball(x + 0.0066, 0.0072, z, 0.0022, c);
      for (const [a, b] of [[-0.004, -0.0018], [-0.004, 0.0018], [0.004, -0.0018], [0.004, 0.0018]] as const) k.box(x + a, 0.0016, z + b, 0.0012, 0.0036, 0.0012, c);
    }
  },
  stable(k, w, h) {
    k.block(0, 0, w, 0.02, 0.022, h.color ?? '#b2382e', 0, false, false);
    k.gable(0, 0.022, 0, w + 0.004, 0.013, 0.025, '#8f9aa0');
    k.block(w * 0.3, -0.012, 0.018, 0.018, 0.022, h.color ?? '#b2382e', 0, false, false);
    k.gable(w * 0.3, 0.022, -0.012, 0.022, 0.011, 0.02, '#8f9aa0', Math.PI / 2);
    for (const x of [-w * 0.25, 0.004]) k.box(x, 0.036, 0, 0.005, 0.007, 0.005, '#f4efe4');
    k.lamp(0, 0.02, -0.014);
  },
  // A meeting room up in the trees.
  treehouse(k) {
    for (const [x, z] of [[-0.006, -0.005], [0.006, 0.005]] as const) k.drum(x, 0, z, 0.0016, 0.0024, 0.034, '#7a5f45', 6);
    k.box(0, 0.027, 0, 0.026, 0.002, 0.022, '#a67c4f');
    k.box(0, 0.0345, 0, 0.018, 0.013, 0.015, '#9a6f45');
    k.gable(0, 0.041, 0, 0.024, 0.011, 0.021, '#6b5a3f');
    k.box(0.004, 0.035, -0.0078, 0.005, 0.006, 0.0006, '#ffe2a0');
    k.lamp(0.004, 0.036, -0.01, '#ffd98a', 0.03);
  },
  station(k, w) {
    k.block(0, 0, w, 0.022, 0.026, '#a8553f', 0, false, false);
    k.gable(0, 0.026, 0, w + 0.003, 0.012, 0.025, GLASS);
    k.box(-w * 0.62, 0.027, 0, 0.0115, 0.054, 0.0115, '#b86b4a');
    k.box(-w * 0.62, 0.046, 0, 0.0122, 0.0085, 0.0122, '#f7f2e4');
    k.drum(-w * 0.62, 0.054, 0, 0, 0.0095, 0.014, '#3f5a52', 4, Math.PI / 4);
    k.lamp(-w * 0.62, 0.046, -0.008, '#fff0c8', 0.03);
  },
  // The castle's ranges: old stone, steep slate, a tower at the corner.
  castle(k, w, h) {
    const roof = h.roof ?? '#4f5661';
    k.block(0, 0, w, 0.019, 0.032, CASTLE, 0, false, false);
    k.gable(0, 0.032, 0, w + 0.003, 0.016, 0.022, roof);
    k.block(w * 0.3, 0, 0.02, 0.03, 0.036, '#9b8d78', 0, false, false);
    k.gable(w * 0.3, 0.036, 0, 0.034, 0.016, 0.023, roof, Math.PI / 2);
    tower(k, -w * 0.48, 0.009, 0.0072, 0.05, '#b0a28c', roof, 0.022);
    k.lamp(0, 0.026, -0.014);
  },
  keep(k, w) {
    k.block(0, 0, w, 0.02, 0.034, '#94897a', 0, false, false);
    k.box(0, 0.035, 0, w + 0.001, 0.002, 0.0212, '#8a7f71');
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box((i / 8 - 0.5) * (w - 0.004), 0.0375, s * 0.009, 0.0036, 0.005, 0.002, '#94897a');
    tower(k, -w * 0.5, -0.008, 0.0088, 0.05, '#9b907f');
    tower(k, w * 0.5, -0.008, 0.0088, 0.05, '#9b907f');
    tower(k, w * 0.1, 0.012, 0.0095, 0.068, '#9b907f', '#4f5661', 0.022);
    k.lamp(0, 0.028, -0.014);
  },
  // The observatory, with its dome.
  dome(k, w) {
    k.block(0, 0, w, 0.019, 0.032, CASTLE, 0, false, false);
    k.gable(0, 0.032, 0, w + 0.003, 0.015, 0.022, '#4f5661');
    k.drum(w * 0.46, 0, 0, 0.0125, 0.0132, 0.044, '#b0a28c', 14);
    k.ball(w * 0.46, 0.044, 0, 0.0122, '#6f9f8c');
    k.box(w * 0.46 + 0.004, 0.0535, 0, 0.004, 0.007, 0.003, '#22362c', 0.4);
    k.lamp(w * 0.46, 0.05, -0.012, '#cfe4ff', 0.03);
  },
  // The great hall: red sandstone and a crowd of unmatched towers.
  great(k, w) {
    const RED = '#a5614c';
    k.block(0, 0, w, 0.018, 0.034, RED, 0, false, false);
    k.gable(0, 0.034, 0, w + 0.003, 0.017, 0.021, '#56505a');
    tower(k, -w * 0.12, -0.011, 0.0068, 0.062, '#b06b54', '#56505a', 0.024);
    tower(k, w * 0.12, -0.011, 0.0055, 0.05, '#b06b54', '#56505a', 0.02);
    tower(k, w * 0.48, 0.006, 0.0062, 0.046, '#b06b54');
    k.box(-w * 0.46, 0.029, 0.004, 0.012, 0.058, 0.012, '#b06b54');
    k.drum(-w * 0.46, 0.058, 0.004, 0, 0.0098, 0.018, '#56505a', 4, Math.PI / 4);
    k.lamp(0, 0.028, -0.016);
  },
  // Green tile below, mint above, green domes at every corner, and poppies up to the door.
  emerald(k, w) {
    const [TILE, MINT, DOME] = ['#1f8f5f', '#cfe8cf', '#189a5e'];
    k.block(0, 0, w, 0.026, 0.018, TILE);
    k.block(0, 0.003, w * 0.96, 0.018, 0.034, MINT);
    for (let i = 0; i < 6; i++) k.ball(-w * 0.4 + i * w * 0.16, 0.034, -0.006, 0.0042, MINT, [1, 1, 0.35]);
    k.box(w * 0.22, 0.026, -0.013, 0.0165, 0.052, 0.0165, TILE);
    k.box(w * 0.22, 0.026, -0.0216, 0.0075, 0.036, 0.001, '#e6f4e4');
    k.ball(w * 0.22, 0.052, -0.013, 0.0078, DOME, [1, 1.1, 1]);
    k.drum(w * 0.22, 0.058, -0.013, 0, 0.0024, 0.018, DOME, 6);
    for (const [x, z, h] of [[-w * 0.5, -0.013, 0.03], [w * 0.5, -0.013, 0.03], [-w * 0.5, 0.013, 0.036], [w * 0.5, 0.013, 0.036], [-w * 0.12, -0.012, 0.038]] as const) {
      k.drum(x, 0, z, 0.0052, 0.0052, h, TILE, 10);
      k.ball(x, h, z, 0.0056, DOME, [1, 1.1, 1]);
      k.drum(x, h + 0.004, z, 0, 0.002, 0.014, DOME, 6);
    }
    for (let i = 0; i < 40; i++) {
      const [a, b] = [((i * 37) % 40) / 40, ((i * 17) % 40) / 40];
      k.ball(-w * 0.5 + a * w * 1.1, 0.0035, -0.03 - b * 0.016, 0.0017, i % 6 ? '#dc2f2a' : '#8fc46a');
    }
    k.lamp(w * 0.22, 0.03, -0.024, '#a8ffcf', 0.045);
    k.lamp(-w * 0.2, 0.018, -0.016, '#a8ffcf', 0.03);
  },
  // Round the world in a brick palace: terracotta, blue tile, and onion domes on striped towers.
  onion(k, w) {
    k.block(0, 0, w, 0.024, 0.024, '#d98a52');
    k.block(0, 0, w * 0.98, 0.021, 0.036, '#86b9dc');
    for (const s of [-1, 1]) for (let i = 0; i < 15; i++) k.drum((i / 14 - 0.5) * w * 0.94, 0.036, s * 0.0098, 0, 0.0021, 0.007, '#2f55b0', 4);
    for (const [x, z] of [[-w * 0.5, -0.008], [w * 0.5, -0.008], [w * 0.08, -0.014]] as const) {
      k.drum(x, 0, z, 0.0066, 0.007, 0.03, '#c9744a', 8);
      k.drum(x, 0.03, z, 0.0062, 0.0062, 0.014, '#2f55b0', 8);
      k.drum(x, 0.044, z, 0.0076, 0.0066, 0.003, '#e6b36a', 8);
      onion(k, x, 0.047, z, 0.0082, '#9c2f45');
    }
    // The pool, and what lives in it.
    k.patch(-w * 0.2, -0.032, 0.034, 0.02, '#3f86c8', 0.0115, 16);
    for (let i = 0; i < 5; i++) k.drum(-w * 0.2 + Math.cos(i * 1.257) * 0.0085, 0.011, -0.032 + Math.sin(i * 1.257) * 0.005, 0.0004, 0.0016, 0.009 + (i % 2) * 0.004, '#c65a7a', 6);
    k.ball(-w * 0.2, 0.013, -0.032, 0.0036, '#c65a7a', [1, 1.3, 1]);
    k.lamp(w * 0.08, 0.05, -0.024, '#ffd27a', 0.04);
    k.lamp(-w * 0.3, 0.02, -0.016, '#ffd27a', 0.03);
  },
  // Brick, a stack, a tank, and a front of black iron and glass over a red door.
  factory(k, w) {
    k.block(-w * 0.12, 0.002, w * 0.76, 0.024, 0.03, '#a5553f');
    k.block(w * 0.36, -0.002, w * 0.26, 0.03, 0.036, '#94493a');
    k.box(w * 0.08, 0.024, -0.0125, 0.017, 0.048, 0.013, '#3a4650');
    for (let i = 0; i < 4; i++) k.box(w * 0.08, 0.012 + i * 0.0095, -0.0192, 0.0148, 0.0066, 0.0006, i % 2 ? '#a9d3e0' : '#8fc3d4');
    k.gable(w * 0.08, 0.048, -0.0125, 0.017, 0.007, 0.019, '#2c353d', Math.PI / 2);
    k.box(w * 0.08, 0.0035, -0.0196, 0.004, 0.007, 0.0008, '#d0332b');
    for (const [x, h] of [[-w * 0.4, 0.078], [-w * 0.28, 0.068]] as const) {
      k.drum(x, 0, 0.018, 0.0034, 0.0046, h, '#b0604a', 10);
      k.drum(x, h - 0.007, 0.018, 0.0039, 0.0039, 0.003, '#f4efe4', 10);
      k.drum(x, h - 0.002, 0.018, 0.0042, 0.0042, 0.003, '#5a3a2c', 10);
    }
    for (const [i, c] of ['#d0332b', '#3d7fd0', '#e8b93a'].entries()) {
      k.drum(w * (0.27 + i * 0.09), 0.036, 0.004, 0.0044, 0.0044, 0.011, c, 12);
      k.drum(w * (0.27 + i * 0.09), 0.047, 0.004, 0, 0.0048, 0.004, i === 1 ? '#d0332b' : '#3d7fd0', 12);
    }
    // Lollipops in the flower beds.
    for (const [i, c] of ['#e0567a', '#7a5ac0', '#f2c230', '#3fae9a', '#e8703a'].entries()) {
      const [x, z] = [-w * 0.42 + i * 0.0095, -0.026 - (i % 2) * 0.007];
      k.box(x, 0.006, z, 0.0009, 0.012, 0.0009, '#f7f2e4');
      k.ball(x, 0.0145, z, 0.0036, c, [1, 1, 0.55]);
    }
    k.lamp(w * 0.08, 0.026, -0.022, '#ffd6a0', 0.045);
  },
  // A house from the old tales: white below, dark timber above, a great steep roof, and a gingerbread cottage by the door.
  timber(k, w) {
    k.block(0, 0, w, 0.024, 0.018, '#f1ece0', 0, false, false);
    k.box(0, 0.021, 0, w + 0.002, 0.007, 0.0255, '#7a5238');
    k.gable(0, 0.0245, 0, w + 0.006, 0.026, 0.031, '#5b4438');
    k.box(w * 0.18, 0.019, -0.006, 0.026, 0.038, 0.024, '#8a5d3e');
    k.gable(w * 0.18, 0.034, -0.006, 0.03, 0.028, 0.034, '#5b4438', Math.PI / 2);
    for (const x of [-0.006, 0, 0.006]) k.box(w * 0.18 + x, 0.031, -0.0184, 0.0034, 0.005, 0.0006, '#ffe2a0');
    for (const x of [-w * 0.36, -w * 0.18]) k.gable(x, 0.033, -0.009, 0.013, 0.008, 0.009, '#6d5142', Math.PI / 2);
    k.box(-w * 0.02, 0.031, -0.0145, 0.006, 0.062, 0.006, '#9b958c');
    // The cottage: brown, with icing.
    k.box(-w * 0.34, 0.006, -0.029, 0.014, 0.012, 0.012, '#a8683c');
    k.gable(-w * 0.34, 0.012, -0.029, 0.017, 0.0105, 0.016, '#7f4a2c');
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.ball(-w * 0.34 - 0.0078 + i * 0.0031, 0.0125, -0.029 + s * 0.008, 0.0014, i % 2 ? '#f7a8c0' : '#ffffff');
    k.box(-w * 0.34 + 0.004, 0.022, -0.029, 0.0032, 0.009, 0.0032, '#f2c9d6');
    // A ring of toadstools.
    for (let i = 0; i < 7; i++) {
      const [x, z] = [w * 0.24 + Math.cos(i * 0.9) * 0.0105, -0.038 + Math.sin(i * 0.9) * 0.0075];
      k.box(x, 0.0025, z, 0.0012, 0.005, 0.0012, '#f7f2e4');
      k.ball(x, 0.0055, z, 0.0026, '#d0332b', [1, 0.6, 1]);
    }
    k.lamp(w * 0.18, 0.012, -0.022);
    k.lamp(-w * 0.34, 0.008, -0.038, '#ffd27a', 0.022);
  },
  // Brick under wavy slate, playing cards round the door, and a croquet lawn.
  cards(k, w) {
    wing(k, 0, 0, w, 0.022, 0.026, '#a8644c', '#6a6f78', 0.018);
    wing(k, -w * 0.32, -0.01, 0.021, 0.024, 0.026, '#a8644c', '#6a6f78', 0.018);
    k.box(w * 0.08, 0.02, -0.011, 0.014, 0.04, 0.01, '#f7f4ec');
    for (const [i, c] of ['#d0332b', '#2c2c30', '#2c2c30', '#d0332b'].entries()) k.ball(w * 0.08 - 0.0033 + (i % 2) * 0.0066, 0.022 + Math.floor(i / 2) * 0.0085, -0.0162, 0.0019, c, [1, 1.2, 0.3]);
    k.drum(w * 0.08, 0.04, -0.011, 0.004, 0.0112, 0.014, '#3b4048', 4, Math.PI / 4);
    k.box(w * 0.08, 0.0045, -0.0164, 0.005, 0.009, 0.0008, '#c22f3a');
    k.patch(w * 0.2, -0.04, 0.036, 0.022, '#8cc56e', 0.0113, 4);
    // Hoops, balls, and hearts on poles.
    for (let i = 0; i < 4; i++) {
      const x = w * 0.2 - 0.012 + i * 0.008;
      for (const s of [-1, 1]) k.box(x, 0.0025, -0.04 + s * 0.0016, 0.0006, 0.005, 0.0006, '#f7f4ec');
      k.box(x, 0.0052, -0.04, 0.0006, 0.0006, 0.0038, '#f7f4ec');
      k.ball(x + 0.004, 0.0023, -0.036, 0.0015, ['#d0332b', '#3d7fd0', '#f2c230', '#3f9a4a'][i]!);
    }
    for (const x of [w * 0.08 - 0.0125, w * 0.08 + 0.0125]) {
      k.box(x, 0.008, -0.021, 0.0009, 0.016, 0.0009, '#3b4048');
      for (const s of [-1, 1]) k.ball(x + s * 0.0017, 0.0185, -0.021, 0.0022, '#d0332b', [1, 1, 0.5]);
      k.drum(x, 0.0135, -0.021, 0.0034, 0, 0.0045, '#d0332b', 6);
    }
    k.lamp(w * 0.08, 0.014, -0.02);
  },
  // Two grey halls with a bridge between, a moat, and the dragon in it.
  moated(k, w) {
    for (const z of [-0.0145, 0.0145]) {
      k.block(0, z, w, 0.015, 0.03, '#9a8f86', 0, false, false);
      k.gable(0, 0.03, z, w + 0.003, 0.011, 0.018, '#54525c');
    }
    k.box(-w * 0.1, 0.02, 0, 0.007, 0.012, 0.018, '#8a8078');
    tower(k, w * 0.5, -0.0145, 0.0072, 0.044, '#a59a90', '#54525c', 0.018);
    k.patch(w * 0.72, 0.006, 0.013, 0.05, WATER, 0.0115, 14);
    for (const [i, s] of [-1, 0, 1].entries()) {
      for (let n = 0; n < 4; n++) k.ball(w * 0.72 + s * 0.0007 * n * n, 0.006 + n * 0.0032, 0.004 + s * 0.003 + s * n * 0.0011, 0.0023 - n * 0.00025, '#4f8a4a');
      k.box(w * 0.72 + 0.002 + s * 0.006, 0.0185 - (i % 2 ? 0 : 0.001), 0.004 + s * 0.0065, 0.0056, 0.0026, 0.003, '#5f9a52');
    }
    k.lamp(0, 0.022, -0.026);
  },
  // Red gravel and stone out of the west, with a few horses made of iron.
  desert(k, w) {
    k.patch(0, -0.024, w * 1.05, 0.026, '#c0704c', 0.0112, 14);
    k.block(0, 0, w, 0.021, 0.028, '#cf9468');
    k.box(-w * 0.32, 0.018, -0.004, 0.017, 0.036, 0.026, '#b9744e');
    for (const [x, z] of [[-0.02, -0.024], [-0.003, -0.029], [0.015, -0.022]] as const) {
      k.ball(x, 0.0085, z, 0.0034, '#7a4430', [1.7, 0.85, 0.8]);
      k.box(x + 0.0058, 0.0125, z, 0.002, 0.0075, 0.0018, '#7a4430', 0);
      k.box(x + 0.0075, 0.0157, z, 0.0046, 0.002, 0.0018, '#7a4430');
      for (const [a, b] of [[-0.0044, -0.0014], [-0.0044, 0.0014], [0.0042, -0.0014], [0.0042, 0.0014]] as const) k.box(x + a, 0.0034, z + b, 0.001, 0.0068, 0.001, '#7a4430');
    }
    for (const [x, z] of [[-0.03, -0.031], [0.029, -0.029], [0.006, -0.018]] as const) k.ball(x, 0.002, z, 0.0042, '#a8553c', [1.2, 0.9, 1]);
    k.lamp(0, 0.024, -0.014);
  },
  // On an island in a lagoon, with sand and palms.
  island(k, w) {
    k.patch(0, 0, w * 2.3, w * 1.8, WATER, 0.0108, 26);
    k.patch(0, 0, w * 1.5, w * 1.02, '#e3cf9c', 0.0125, 22);
    wing(k, 0, 0, w, 0.018, 0.024, '#c79a62', '#b08a4a', 0.015);
    wing(k, -w * 0.28, 0, 0.019, 0.032, 0.022, '#c79a62', '#b08a4a', 0.014);
    for (const [x, z] of [[0.034, 0.011], [0.036, -0.01], [0.012, -0.021], [-0.034, 0.018], [0.01, 0.02]] as const) {
      k.drum(x, 0.011, z, 0.0009, 0.0014, 0.02, '#9a7a52', 5);
      for (let i = 0; i < 5; i++) {
        const [c, s] = [Math.cos(i * 1.257 + x * 90), Math.sin(i * 1.257 + x * 90)];
        k.solid([x, 0.0322, z, x + c * 0.005 - s * 0.0017, 0.0325, z + s * 0.005 + c * 0.0017, x + c * 0.0095, 0.0275, z + s * 0.0095, x, 0.0322, z, x + c * 0.0095, 0.0275, z + s * 0.0095, x + c * 0.005 + s * 0.0017, 0.0325, z + s * 0.005 - c * 0.0017], '#4f9a4a');
      }
    }
    k.lamp(0.02, 0.016, -0.014, '#ffd27a', 0.03);
  },
  // Pale panels and a ring of glass: something that landed.
  saucer(k, w) {
    k.block(0, 0, w, 0.021, 0.028, '#dfe3e6');
    k.drum(-w * 0.36, 0, 0, 0.015, 0.016, 0.024, '#c9d2d8', 16);
    k.drum(-w * 0.36, 0.024, 0, 0.022, 0.015, 0.005, '#e9edf0', 18);
    k.drum(-w * 0.36, 0.029, 0, 0.011, 0.022, 0.006, '#cfd8de', 18);
    k.ball(-w * 0.36, 0.034, 0, 0.0085, GLASS, [1, 0.75, 1]);
    for (let i = 0; i < 6; i++) k.lamp(-w * 0.36 + Math.cos(i * 1.047) * 0.021, 0.027, Math.sin(i * 1.047) * 0.021, '#a8e8ff', 0.014);
  },
};

/** A strip along a smooth line through these points, flat on the ground; `round` narrows it to nothing at both ends, for a pond. */
function strip(k: Kit, points: number[], width: number, color: string, y: number, round = false) {
  const line = new THREE.CatmullRomCurve3(Array.from({ length: points.length / 2 }, (_, i) => new THREE.Vector3(points[i * 2]!, 0, points[i * 2 + 1]!)), false, 'centripetal').getSpacedPoints(points.length * (round ? 2 : 4));
  const edge = line.map((p, i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const n = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const half = width * 0.5 * (round ? Math.sqrt(Math.sin((i / (line.length - 1)) * Math.PI)) * (0.9 + 0.14 * Math.sin(i * 1.9)) : 1);
    const [ox, oz] = [(-(b.z - a.z) / n) * half, ((b.x - a.x) / n) * half];
    return [p.x + ox, y, p.z + oz, p.x - ox, y, p.z - oz] as const;
  });
  for (let i = 1; i < edge.length; i++) {
    const [a, b] = [edge[i - 1]!, edge[i]!];
    k.solid([a[0], y, a[2], a[3], y, a[5], b[3], y, b[5], a[0], y, a[2], b[3], y, b[5], b[0], y, b[2]], color);
  }
}

/** The whole campus. `ground` draws from its middle, `stand` from the middle of one hall, turned to face as it does. */
export function drawCampus(m: Landmark, ground: Kit, stand: (h: Hall) => Kit) {
  const halls = m.halls ?? [];
  for (const g of m.grounds ?? []) {
    if (g.kind === 'road') strip(ground, g.line, 0.017, ROAD, 0.0065);
    else if (g.kind === 'path') strip(ground, g.line, 0.0062, g.color ?? PATH, g.color ? 0.0078 : 0.0072);
    else if (g.kind === 'water') strip(ground, g.line, g.w ?? 0.03, WATER, 0.007, true);
    else if (g.kind === 'trees') {
      const [x0, z0, x1, z1] = g.line as [number, number, number, number];
      const across = Math.max(1, Math.round(Math.abs(x1 - x0) / 0.017));
      const deep = Math.max(1, Math.round(Math.abs(z1 - z0) / 0.017));
      for (let i = 0; i <= across; i++) {
        for (let j = 0; j <= deep; j++) {
          const jog = ((i * 37 + j * 71) % 11) / 11 - 0.5;
          const [x, z] = [x0 + ((x1 - x0) * i) / across + jog * 0.009, z0 + ((z1 - z0) * j) / deep + (((i * 53 + j * 29) % 13) / 13 - 0.5) * 0.009];
          if (halls.some((h) => Math.hypot(h.x - x, h.z - z) < (h.kind === 'treehouse' ? 0.019 : h.w * 0.62))) continue;
          tree(ground, x, z, 0.95 + jog * 0.5, (i + j * 2) % 3 === 0);
        }
      }
    } else {
      // Parking, under a roof of solar panels.
      const [x0, z0, x1, z1] = g.line as [number, number, number, number];
      ground.patch((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + 0.01, z1 - z0 + 0.008, '#9b9d9c', 0.0105, 4);
      for (let z = z0; z <= z1; z += 0.0105) {
        ground.solid([x0, 0.0165, z, x1, 0.0165, z, x1, 0.0205, z + 0.0075, x0, 0.0165, z, x1, 0.0205, z + 0.0075, x0, 0.0205, z + 0.0075], '#34507c');
        for (const x of [x0 + 0.004, (x0 + x1) / 2, x1 - 0.004]) ground.box(x, 0.0135, z + 0.004, 0.0009, 0.009, 0.0009, '#c9ced2');
      }
    }
  }
  // Glass skyways, so nobody needs a coat.
  for (const [a, b] of m.links ?? []) {
    const [p, q] = [halls.find((h) => h.name === a), halls.find((h) => h.name === b)];
    if (!p || !q) continue;
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    ground.box((p.x + q.x) / 2, 0.0175, (p.z + q.z) / 2, Math.hypot(dx, dz), 0.0065, 0.0048, '#a9c9d4', Math.atan2(dz, dx));
    ground.box((p.x + q.x) / 2, 0.0213, (p.z + q.z) / 2, Math.hypot(dx, dz), 0.0012, 0.0058, '#6f7f8a', Math.atan2(dz, dx));
  }
  for (const h of halls) HALLS[h.kind](stand(h), h.w, h);
}
