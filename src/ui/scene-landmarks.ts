// The smaller landmarks: the places outside downtown that people would look for. Each is a toy of the thing, a few
// simple solids drawn larger than life, and all of them together are one mesh with its colours painted on, so a dozen
// more cost a phone nothing. Buildings with windows go through the town's own `block`, and light up and take snow with it.
//
// In each builder x runs along the landmark's own front and z to its left (north, if it isn't turned), in miles.

import * as THREE from 'three';
import type { Landmark } from '../core/types';
import { drawCampus } from './scene-campus';
import { drawGardens, GARDEN_TREES, GARDENS } from './scene-marquee';

export interface Kit {
  /** A building with windows and a flat roof, unless it is to have another kind (`roofed` false). */
  block(x: number, z: number, w: number, d: number, h: number, color: string, y0?: number, plain?: boolean, roofed?: boolean): void;
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, turn?: number): void;
  /** `r1` at the top, `r0` at the foot, `sides` around. y is the foot. */
  drum(x: number, y: number, z: number, r1: number, r0: number, h: number, color: string, sides?: number, turn?: number): void;
  ball(x: number, y: number, z: number, r: number, color: string, stretch?: [number, number, number]): void;
  /** Flat on the ground: an oval, or with four sides a rectangle. */
  patch(x: number, z: number, w: number, d: number, color: string, y?: number, sides?: number): void;
  /** A gabled roof: its ridge runs along x. */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, color: string, turn?: number): void;
  /** Anything else, as triangles. */
  solid(triangles: number[], color: string): void;
  /** A light at night. */
  lamp(x: number, y: number, z: number, color?: string, size?: number): void;
}

interface Site {
  /** How far it reaches from its middle, in miles: nothing else is built or planted inside. */
  reach: number;
  /** How far its own buildings do, if that is less: a named neighbour may stand as near as this. */
  solid?: number;
  /** How high its name floats. */
  tall: number;
  /** Trees of its own, which turn with the season like all the rest: x, z, size, and 1 for an evergreen. */
  trees?: [x: number, z: number, s: number, evergreen?: 1][];
  /** `stand` gives a kit for one part of it, set down x and z miles from its middle and turned. */
  draw(k: Kit, m: Landmark, stand: (part: { x: number; z: number; turn?: number }) => Kit): void;
}

const GRASS = '#6fa35c';
const PAVING = '#cfc8b8';
const TARMAC = '#7d7f80';
const WATER = '#4f9cc4';
const TIMBER = '#8a6a48';

/** A long-legged, long-necked one. */
function giraffe(k: Kit, x: number, z: number, s: number, way: number) {
  const hide = '#dba552';
  for (const [a, b] of [[-0.011, -0.004], [-0.011, 0.004], [0.011, -0.004], [0.011, 0.004]] as const) k.box(x + a * s * way, 0.016 * s, z + b * s, 0.0036 * s, 0.032 * s, 0.0036 * s, hide);
  k.box(x, 0.039 * s, z, 0.032 * s, 0.015 * s, 0.013 * s, hide);
  k.box(x + 0.0195 * s * way, 0.062 * s, z, 0.0062 * s, 0.05 * s, 0.006 * s, hide, 0);
  k.box(x + 0.0245 * s * way, 0.088 * s, z, 0.0165 * s, 0.0075 * s, 0.007 * s, hide);
  for (const [a, y, b] of [[-0.008, 0.041, 0.0068], [0.004, 0.036, 0.0068], [0.006, 0.043, -0.0068], [-0.006, 0.037, -0.0068]] as const) k.box(x + a * s, y * s, z + b * s, 0.007 * s, 0.006 * s, 0.0006 * s, '#8f5a2a');
}

/** A four-legged one, seen from far enough off that this will do. */
function beast(k: Kit, x: number, z: number, s: number, color: string, turn = 0) {
  k.ball(x, 0.012 * s, z, 0.01 * s, color, [1.7, 0.85, 0.9]);
  k.ball(x + Math.cos(turn) * 0.017 * s, 0.017 * s, z + Math.sin(turn) * 0.017 * s, 0.0062 * s, color);
  for (const [a, b] of [[-0.009, -0.005], [-0.009, 0.005], [0.009, -0.005], [0.009, 0.005]] as const) k.box(x + a * s, 0.004 * s, z + b * s, 0.005 * s, 0.008 * s, 0.005 * s, color);
}

const STORES = ['#d9b98c', '#b9694a', '#e6dcc6', '#a8876a', '#c9cdb8', '#8f4a3a'];
const AWNINGS = ['#3f7f6a', '#b8453a', '#e0a83a', '#3f6f9a', '#7a4a6e'];

/** Slides, a climbing tower, and a splash pad with its hoops. */
function playground(k: Kit, x: number, z: number) {
  k.patch(x, z, 0.12, 0.1, '#d9b98c', 0.012, 24);
  for (const [i, c] of ['#d9483b', '#3d8fe0'].entries()) {
    k.box(x - 0.03 + i * 0.034, 0.024, z + 0.012, 0.016, 0.048, 0.016, '#c79a5a');
    k.drum(x - 0.03 + i * 0.034, 0.048, z + 0.012, 0, 0.015, 0.018, c, 4, Math.PI / 4);
  }
  k.box(x - 0.013, 0.034, z + 0.012, 0.024, 0.004, 0.008, TIMBER);
  k.solid([x + 0.012, 0.036, z + 0.004, x + 0.012, 0.036, z + 0.018, x + 0.045, 0.014, z + 0.018, x + 0.012, 0.036, z + 0.004, x + 0.045, 0.014, z + 0.018, x + 0.045, 0.014, z + 0.004], '#f2c230');
}

export const SITES: Partial<Record<Landmark['kind'], Site>> = {
  // Glass, gold and flower beds on both banks of a creek (scene-marquee.ts).
  glasshouse: { ...GARDENS, trees: GARDEN_TREES, draw: drawGardens },
  // Paths round a pond, a giraffe looking over its fence, bears on their rocks, a carousel, and the gate.
  zoo: {
    reach: 0.17, tall: 0.17,
    draw(k) {
      k.patch(0, 0, 0.32, 0.27, '#7fae66', 0.008, 28);
      k.patch(0, 0, 0.25, 0.2, PAVING, 0.01, 28);
      k.patch(0, 0, 0.2, 0.15, '#7fae66', 0.012, 28);
      k.patch(0, 0, 0.29, 0.022, PAVING, 0.0135, 4);
      k.patch(-0.055, 0.078, 0.1, 0.07, '#cdb27a', 0.014, 14);
      giraffe(k, -0.078, 0.076, 1.25, -1);
      giraffe(k, -0.034, 0.084, 0.95, 1);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        k.box(-0.055 + Math.cos(a) * 0.052, 0.018, 0.078 + Math.sin(a) * 0.037, 0.003, 0.012, 0.003, TIMBER);
      }
      // The Arctic: pale rock, a pool, two white bears.
      k.patch(0.075, 0.07, 0.1, 0.075, '#dfe3e2', 0.014, 12);
      k.patch(0.09, 0.056, 0.055, 0.036, WATER, 0.0155, 12);
      k.ball(0.052, 0.012, 0.088, 0.02, '#cfd4d3', [1.3, 1, 0.9]);
      k.ball(0.078, 0.012, 0.096, 0.015, '#dfe4e4', [1.2, 1.2, 0.9]);
      beast(k, 0.057, 0.063, 1.15, '#fbfbf6', -0.6);
      beast(k, 0.083, 0.081, 0.95, '#fbfbf6', 2.6);
      // The big cats' and the bison's side of the path.
      k.patch(0.08, -0.07, 0.085, 0.06, '#b9a56a', 0.014, 12);
      beast(k, 0.065, -0.07, 1.1, '#c98a3a', 0.4);
      k.ball(0.065 + Math.cos(0.4) * 0.0145, 0.0185, -0.07 + Math.sin(0.4) * 0.0145, 0.0082, '#7d4a22', [0.7, 1, 1]);
      beast(k, 0.096, -0.064, 1, '#c98a3a', 2.2);
      k.patch(-0.02, -0.07, 0.07, 0.055, WATER, 0.014, 16);
      for (const [x, z] of [[-0.03, -0.066], [-0.012, -0.076], [-0.018, -0.06]] as const) k.ball(x, 0.022, z, 0.0055, '#f08a9a', [1.4, 0.9, 0.8]);
      // The carousel.
      k.drum(-0.095, 0.012, -0.058, 0.025, 0.025, 0.004, '#e9e2d0', 12);
      for (let i = 0; i < 6; i++) k.box(-0.095 + Math.cos(i * 1.047) * 0.02, 0.025, -0.058 + Math.sin(i * 1.047) * 0.02, 0.0025, 0.022, 0.0025, '#f4efe4');
      k.drum(-0.095, 0.036, -0.058, 0.004, 0.03, 0.02, '#d9483b', 12);
      k.drum(-0.095, 0.036, -0.058, 0.029, 0.031, 0.006, '#f6d15a', 12);
      // The gate, toward the park.
      for (const x of [-0.022, 0.022]) k.box(x, 0.024, -0.13, 0.01, 0.048, 0.01, '#b9694a');
      k.box(0, 0.05, -0.13, 0.064, 0.01, 0.008, '#2f6b4a');
      k.block(0.125, -0.02, 0.034, 0.05, 0.026, '#c9a37a');
      for (const [x, z] of [[-0.095, -0.058], [0, -0.13], [0.05, 0.02], [-0.05, 0.02]] as const) k.lamp(x, 0.05, z);
    },
  },
  // A boathouse by the water: a timber shed under a green roof, a rack of canoes, and a dock with more tied up beside
  // it, all empty. x runs along the shore and the lake is on the right.
  boathouse: {
    reach: 0.055, tall: 0.06,
    draw(k) {
      const HULLS = ['#d9483b', '#f2c230', '#3d8fe0', '#3f9a4a', '#f08a3a'];
      const canoe = (x: number, y: number, z: number, color: string, turn: number) => k.ball(x, y, z, 0.0042, color, turn ? [0.62, 0.5, 2.6] : [2.6, 0.5, 0.62]);
      k.patch(0, 0.004, 0.1, 0.07, '#d8c79c', 0.0085, 18);
      k.block(-0.014, 0.012, 0.044, 0.028, 0.017, '#a9825a');
      k.gable(-0.014, 0.0168, 0.012, 0.049, 0.0135, 0.034, '#3f6f52');
      k.box(-0.014, 0.0075, -0.0026, 0.024, 0.0125, 0.0016, '#f3ecdc');
      for (const x of [0.018, 0.036]) k.box(x, 0.0125, 0.012, 0.0018, 0.025, 0.016, TIMBER);
      for (let i = 0; i < 3; i++) canoe(0.027, 0.0095 + i * 0.0078, 0.0085, HULLS[i]!, 0);
      k.box(0.006, 0.0165, -0.056, 0.0085, 0.0026, 0.076, '#b08c62');
      k.box(0.006, 0.0163, -0.093, 0.036, 0.0026, 0.0085, '#b08c62');
      for (const [i, z] of [-0.05, -0.064, -0.078].entries()) for (const way of [-1, 1]) if (i !== 1 || way > 0) canoe(0.006 + way * 0.0092, 0.0152, z, HULLS[(i * 2 + way + 1) % 5]!, 1);
      k.lamp(-0.014, 0.022, -0.006);
      k.lamp(0.006, 0.026, -0.09);
    },
  },
  // An outdoor shopping street: two rows of shopfronts with awnings, a plaza with a fountain, cars at the back.
  shops: {
    reach: 0.2, tall: 0.14,
    draw(k) {
      k.patch(0, 0, 0.36, 0.3, TARMAC, 0.008, 4);
      k.patch(0, 0, 0.36, 0.09, PAVING, 0.0105, 4);
      let n = 0;
      for (const row of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          if (row === 1 && i === 2) continue; // the plaza opens here
          const x = -0.145 + i * 0.058;
          const h = 0.022 + ((i * 7 + (row + 1) * 2) % 4) * 0.005;
          k.block(x, row * 0.078, 0.054, 0.05, h, STORES[n % STORES.length]!);
          k.box(x, 0.0135, row * 0.0485, 0.042, 0.003, 0.012, AWNINGS[n++ % AWNINGS.length]!);
          if (i % 2 === 0) k.lamp(x, 0.03, row * 0.035);
        }
      }
      k.patch(-0.029, 0.085, 0.05, 0.05, PAVING, 0.0105, 4);
      k.drum(-0.029, 0.0105, 0.075, 0.016, 0.017, 0.005, '#e6e2d6', 16);
      k.patch(-0.029, 0.075, 0.027, 0.027, WATER, 0.016, 16);
      k.drum(-0.029, 0.016, 0.075, 0.001, 0.004, 0.016, '#eaf6fb', 8);
      // The clock tower at the end of the street.
      k.box(0.172, 0.034, 0, 0.018, 0.068, 0.018, '#b9694a');
      k.box(0.172, 0.057, 0, 0.0186, 0.011, 0.0186, '#f4efe4');
      k.drum(0.172, 0.068, 0, 0, 0.0155, 0.018, '#3f6b5a', 4, Math.PI / 4);
      parked(k, 0.33, -0.128);
      parked(k, 0.33, 0.128);
      for (let i = 0; i < 5; i++) k.ball(-0.13 + i * 0.062, 0.024, 0.0, 0.0095, '#5a9450');
    },
  },
  // An enclosed mall: one long low roof, a department store at each end, and a lot of parking.
  mall: {
    reach: 0.26, tall: 0.14,
    draw(k) {
      k.patch(0, 0, 0.48, 0.36, TARMAC, 0.008, 4);
      k.block(0, 0, 0.3, 0.075, 0.03, '#d9cbb0', 0, true);
      k.block(-0.17, 0.01, 0.08, 0.11, 0.042, '#c9b48f', 0, true);
      k.block(0.17, -0.01, 0.08, 0.11, 0.042, '#cfc6b8', 0, true);
      k.block(0.02, 0.065, 0.085, 0.07, 0.038, '#b9b6ad', 0, true);
      k.gable(0, 0.03, 0, 0.21, 0.013, 0.024, '#a9d6e2');
      k.box(0.0, 0.018, -0.043, 0.036, 0.036, 0.014, '#8f4a3a');
      for (const z of [-0.085, -0.12, -0.155, 0.13, 0.16]) parked(k, 0.44, z);
      for (const x of [-0.18, -0.06, 0.06, 0.18]) for (const z of [-0.12, 0.145]) k.lamp(x, 0.045, z);
    },
  },
  // A shopfront the colour of what's inside, with a jar of it on the roof.
  mustard: {
    reach: 0.06, tall: 0.16, trees: [[-0.052, 0.012, 0.15], [0.056, 0.03, 0.17], [0.058, -0.03, 0.13], [-0.056, -0.036, 0.13]],
    draw(k) {
      k.patch(0, -0.036, 0.1, 0.024, PAVING, 0.0095, 4);
      k.block(0, 0, 0.075, 0.05, 0.034, '#a8553f');
      k.box(0, 0.0345, 0, 0.078, 0.0024, 0.053, '#efe4cc');
      k.box(0, 0.0405, -0.0252, 0.0715, 0.012, 0.0016, '#5b2a1c');
      // Shop windows either side of the door, a striped awning over each, and mustard on the step. (Its sign goes up with
      // the other lettering, in scene.ts.)
      k.box(0, 0.0085, -0.0256, 0.0085, 0.017, 0.0012, '#5b2a1c');
      for (const s of [-1, 1]) {
        k.box(s * 0.0205, 0.0092, -0.0256, 0.0245, 0.0115, 0.0012, '#f7e3a0');
        for (let i = 0; i < 6; i++) {
          const x = s * 0.0205 - 0.0137 + i * 0.00457;
          k.solid([x, 0.0195, -0.0252, x + 0.00457, 0.0195, -0.0252, x + 0.00457, 0.0148, -0.0345, x, 0.0195, -0.0252, x + 0.00457, 0.0148, -0.0345, x, 0.0148, -0.0345], i % 2 ? '#fbf6e6' : '#f2b91e');
        }
        k.drum(s * 0.0425, 0.0095, -0.034, 0.0034, 0.0038, 0.0095, '#f2b91e', 10);
        k.drum(s * 0.0425, 0.019, -0.034, 0.0004, 0.0024, 0.006, '#c0392b', 10);
      }
      k.drum(0, 0.034, 0.002, 0.0155, 0.0155, 0.034, '#e2a81e', 14);
      k.drum(0, 0.043, 0.002, 0.0161, 0.0161, 0.015, '#fbf6e6', 14);
      k.drum(0, 0.068, 0.002, 0.0125, 0.0155, 0.004, '#e2a81e', 14);
      k.drum(0, 0.072, 0.002, 0.0135, 0.0135, 0.009, '#b8352b', 14);
      k.lamp(0, 0.03, -0.035);
    },
  },
  // The brewhouse, its tanks and stack, and the beer garden under strings of lights.
  brewery: {
    reach: 0.1, tall: 0.15,
    draw(k) {
      k.block(0.02, 0.03, 0.1, 0.05, 0.04, '#b86b4a');
      k.block(-0.04, 0.03, 0.03, 0.045, 0.056, '#a8553f');
      for (let i = 0; i < 3; i++) {
        k.drum(-0.01 + i * 0.024, 0, 0.068, 0.0095, 0.0095, 0.05, '#dfe3e4', 12);
        k.drum(-0.01 + i * 0.024, 0.05, 0.068, 0.001, 0.0095, 0.008, '#c9ced0', 12);
      }
      k.drum(0.055, 0.04, 0.04, 0.004, 0.005, 0.045, '#8f4a3a', 8);
      k.patch(0.005, -0.045, 0.13, 0.075, '#c9b48a', 0.01, 4);
      for (let i = 0; i < 8; i++) k.box(-0.045 + (i % 4) * 0.032, 0.0145, -0.062 + Math.floor(i / 4) * 0.033, 0.019, 0.004, 0.009, i % 3 ? TIMBER : '#3f7f4a');
      for (const x of [-0.055, 0.065]) for (const z of [-0.078, -0.012]) k.box(x, 0.022, z, 0.003, 0.028, 0.003, TIMBER);
      for (let i = 0; i <= 6; i++) for (const z of [-0.078, -0.045, -0.012]) k.lamp(-0.055 + i * 0.02, 0.033 - Math.sin((i / 6) * Math.PI) * 0.006, z, '#ffd27a', 0.016);
    },
  },
  // Rows of long narrow ponds with a walk between them, and the hatch house.
  hatchery: {
    reach: 0.15, tall: 0.12,
    draw(k) {
      k.patch(0, 0, 0.27, 0.2, GRASS, 0.008, 4);
      for (let i = 0; i < 5; i++) {
        k.patch(0.03, -0.075 + i * 0.034, 0.18, 0.025, PAVING, 0.01, 4);
        k.patch(0.03, -0.075 + i * 0.034, 0.17, 0.017, WATER, 0.0115, 4);
      }
      k.block(-0.095, 0.005, 0.04, 0.09, 0.022, '#cfd8d4', 0, true);
      k.gable(-0.095, 0.022, 0.005, 0.095, 0.018, 0.045, '#4a6b5a', Math.PI / 2);
    },
  },
  // Low white wings round a glass hall, with grass on the roof.
  lab: {
    reach: 0.14, tall: 0.14,
    draw(k) {
      k.patch(0, 0, 0.26, 0.19, GRASS, 0.008, 24);
      k.block(-0.055, 0.03, 0.09, 0.042, 0.042, '#eceae2');
      k.block(0.055, 0.03, 0.09, 0.042, 0.034, '#d8cbb2');
      k.block(0.09, -0.03, 0.036, 0.075, 0.034, '#eceae2');
      k.box(0.0, 0.03, 0.022, 0.045, 0.06, 0.045, '#8fc3d4');
      k.box(0.055, 0.035, 0.03, 0.082, 0.003, 0.035, GRASS);
      k.drum(-0.045, 0.008, -0.04, 0.03, 0.03, 0.004, PAVING, 20);
      k.patch(-0.045, -0.04, 0.04, 0.04, WATER, 0.0135, 20);
      k.lamp(0, 0.045, -0.005, '#dff4ff', 0.05);
    },
  },
  playground: {
    reach: 0.13, tall: 0.13,
    draw(k) {
      k.patch(0, 0, 0.25, 0.2, GRASS, 0.008, 26);
      k.patch(0, 0, 0.23, 0.012, PAVING, 0.0095, 4);
      playground(k, -0.045, 0.045);
      k.patch(0.055, 0.045, 0.065, 0.06, '#a9d3e0', 0.0115, 22);
      for (const [i, c] of ['#e0567a', '#f2c230', '#3f9a4a'].entries()) {
        const x = 0.036 + i * 0.019;
        for (const z of [0.033, 0.057]) k.box(x, 0.023, z, 0.0028, 0.024, 0.0028, c);
        k.box(x, 0.035, 0.045, 0.0028, 0.0028, 0.027, c);
      }
      // A shelter, and a pond with a footbridge.
      k.gable(-0.06, 0.022, -0.045, 0.05, 0.014, 0.036, '#7a5a4a');
      for (const x of [-0.08, -0.04]) for (const z of [-0.058, -0.032]) k.box(x, 0.015, z, 0.003, 0.016, 0.003, TIMBER);
      k.patch(0.045, -0.048, 0.1, 0.05, WATER, 0.0115, 20);
      k.box(0.045, 0.0175, -0.048, 0.011, 0.003, 0.064, TIMBER);
    },
  },
  // A timber lodge at the edge of a prairie, with a boardwalk over the pond.
  lodge: {
    reach: 0.12, tall: 0.12,
    draw(k) {
      k.patch(0, 0, 0.24, 0.19, '#a8a65a', 0.008, 26);
      k.patch(-0.045, -0.03, 0.1, 0.07, WATER, 0.0105, 18);
      k.box(-0.045, 0.0145, -0.03, 0.115, 0.003, 0.008, '#b08a5a');
      k.block(0.045, 0.035, 0.07, 0.036, 0.02, '#9a6f45');
      k.gable(0.045, 0.02, 0.035, 0.078, 0.02, 0.044, '#4f6b52');
      k.box(0.07, 0.024, 0.053, 0.008, 0.048, 0.008, '#b9b0a0');
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4;
        const r = 0.05 + ((i * 37) % 50) / 1000;
        const [x, z] = [Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.85];
        if (Math.hypot(x - 0.045, z - 0.035) < 0.05 || Math.hypot((x + 0.045) / 1.3, z + 0.03) < 0.042) continue;
        k.drum(x, 0.008, z, 0.0008, 0.003, 0.013, ['#d9b23a', '#b07aa0', '#8f9a4a'][i % 3]!, 4);
      }
    },
  },
  // A church like the bow of a ship: a green copper roof that rises to a point over a wall of glass.
  prow: {
    reach: 0.08, tall: 0.16,
    draw(k) {
      k.block(-0.045, 0, 0.06, 0.045, 0.018, '#c2ad8a');
      const [nose, back, wide, low, high] = [0.062, -0.03, 0.034, 0.012, 0.074];
      for (const s of [-1, 1]) {
        // Each side of the roof, from low eaves at the back up along the ridge to the tip; the glass under the tip; the stone wall.
        k.solid([back, 0.036, 0, back, low, s * wide, nose, high, 0, nose, high, 0, back, low, s * wide, 0.034, low, s * 0.016], '#6f9f8c');
        k.solid([0.034, low, s * 0.016, 0.05, 0, 0, nose, high, 0, 0.034, low, s * 0.016, 0.034, 0, s * 0.016, 0.05, 0, 0], '#bfe0e8');
        k.solid([back, 0, s * wide, 0.034, 0, s * 0.016, 0.034, low, s * 0.016, back, 0, s * wide, 0.034, low, s * 0.016, back, low, s * wide], '#c2ad8a');
      }
      k.lamp(0.052, 0.035, 0, '#ffe2a8', 0.05);
    },
  },
  // A ballpark: the diamond, stands behind the plate, a scoreboard, and lights on poles.
  ballpark: {
    reach: 0.14, tall: 0.16,
    draw(k) {
      k.patch(0, 0.01, 0.23, 0.21, '#5fa052', 0.009, 26);
      k.patch(0, -0.045, 0.085, 0.085, '#c08a55', 0.011, 18);
      k.patch(0, -0.045, 0.042, 0.042, '#5fa052', 0.0125, 4);
      for (const [x, z] of [[0, -0.072], [0.027, -0.045], [0, -0.018], [-0.027, -0.045]] as const) k.box(x, 0.0145, z, 0.005, 0.002, 0.005, '#ffffff');
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(s * (0.042 + i * 0.009), 0.012 + i * 0.006, -0.085 - i * 0.004, 0.06, 0.012, 0.01, i % 2 ? '#f2c230' : '#2f6b4a', s * 0.75);
      k.block(0, -0.112, 0.055, 0.018, 0.032, '#cfc6b8');
      k.box(0.045, 0.034, 0.112, 0.06, 0.028, 0.006, '#22362c');
      for (const x of [0.02, 0.07]) k.box(x, 0.012, 0.112, 0.004, 0.024, 0.004, '#555b60');
      for (const [x, z] of [[-0.105, -0.05], [0.105, -0.05], [-0.095, 0.07], [0.1, 0.07]] as const) {
        k.box(x, 0.04, z, 0.0032, 0.08, 0.0032, '#aab0b4');
        k.box(x, 0.082, z, 0.018, 0.008, 0.003, '#f4f6f4', x < 0 ? 0.7 : -0.7);
        k.lamp(x, 0.084, z, '#f4f8ff', 0.05);
      }
    },
  },
  // A walled city ground: a striped pitch inside pale stone.
  ground: {
    reach: 0.09, tall: 0.12,
    draw(k) {
      for (let i = 0; i < 6; i++) k.patch(-0.0525 + i * 0.021, 0, 0.021, 0.086, i % 2 ? '#5fa052' : '#53944a', 0.011, 4);
      k.box(0, 0.0125, 0, 0.0012, 0.0008, 0.084, '#ffffff');
      for (const s of [-1, 1]) {
        k.box(0, 0.013, s * 0.056, 0.146, 0.026, 0.006, '#cdbd9c');
        k.box(s * 0.072, 0.013, 0, 0.006, 0.026, 0.112, '#cdbd9c');
        for (const x of [-0.06, 0.06]) {
          k.box(x, 0.036, s * 0.054, 0.0028, 0.072, 0.0028, '#aab0b4');
          k.lamp(x, 0.074, s * 0.054, '#f4f8ff', 0.045);
        }
      }
      k.box(0, 0.017, 0.046, 0.11, 0.018, 0.012, '#7f98ad');
      k.block(-0.066, -0.05, 0.022, 0.022, 0.034, '#cdbd9c', 0, true);
    },
  },
  // Dozens of buildings, each its own story: they have a file to themselves.
  campus: { reach: 0.57, tall: 0.2, draw: (k, m, stand) => drawCampus(m, k, stand) },
  // One runway, a few hangars, a few light planes.
  airstrip: {
    reach: 0.12, tall: 0.12,
    draw(k) {
      k.patch(0, 0, 0.96, 0.05, '#8fa668', 0.007, 4);
      k.patch(0, 0, 0.95, 0.028, '#55585b', 0.0095, 4);
      for (let i = -9; i <= 9; i++) k.box(i * 0.048, 0.0105, 0, 0.022, 0.0008, 0.003, '#eef0ea');
      k.patch(0.1, -0.06, 0.2, 0.045, '#b9b8b0', 0.0095, 4);
      for (let i = 0; i < 4; i++) {
        k.box(0.03 + i * 0.048, 0.011, -0.1, 0.04, 0.022, 0.03, '#d5dadb');
        k.gable(0.03 + i * 0.048, 0.022, -0.1, 0.032, 0.009, 0.042, '#8f9aa0', Math.PI / 2);
      }
      for (let i = 0; i < 3; i++) {
        k.box(0.045 + i * 0.055, 0.017, -0.06, 0.0045, 0.005, 0.026, '#f4f4f0');
        k.box(0.045 + i * 0.055, 0.02, -0.056, 0.034, 0.0016, 0.006, ['#d9483b', '#f4f4f0', '#3d6fa8'][i]!);
        k.box(0.045 + i * 0.055, 0.019, -0.071, 0.012, 0.0016, 0.004, '#f4f4f0');
      }
      for (let i = -9; i <= 9; i++) for (const z of [-0.018, 0.018]) k.lamp(i * 0.052, 0.018, z, '#f4f8ff', 0.02);
    },
  },
};

/** A row of parked cars. */
function parked(k: Kit, w: number, z: number) {
  const paints = ['#c9ced2', '#3b4652', '#a8352b', '#f1f1ee', '#5a6f86', '#7d7f80', '#d8d3c6'];
  const n = Math.floor(w / 0.013);
  for (let i = 0; i < n; i++) {
    if ((i * 13 + Math.round(Math.abs(z) * 1000)) % 5 < 2) continue; // spaces
    k.box(-w / 2 + (i + 0.5) * 0.013, 0.0115, z, 0.006, 0.006, 0.0125, paints[(i * 7 + Math.round(Math.abs(z) * 300)) % paints.length]!);
  }
}

/** What a kit needs of the town: its own way with windowed buildings, and its lamps. */
export interface Town {
  block(east: number, north: number, w: number, d: number, h: number, turn: number, color: string, y0: number, plain: boolean, roofed: boolean): void;
  lamp(east: number, y: number, north: number, color: string, size: number): void;
}

/** Draws every landmark that has a site here, as one mesh in `mat`, which takes its colours from the vertices and must be two-sided. */
export function addSites(landmarks: Landmark[], mat: THREE.Material, town: Town): THREE.Mesh | null {
  const paint = createKit(town);
  for (const m of landmarks) SITES[m.kind]?.draw(paint.at(m.east, m.north, m.turn), m, (p) => paint.at(m.east + p.x, m.north + p.z, p.turn));
  return paint.mesh(mat);
}

/** A box of solids to draw with, wherever you stand it (`at`). Everything drawn comes out as one mesh. */
export function createKit(town: Partial<Town> = {}): { at(east: number, north: number, turn?: number, y?: number): Kit; mesh(mat: THREE.Material): THREE.Mesh | null } {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const tint = new THREE.Color();
  const v = new THREE.Vector3();
  const unit = { box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), ball: new THREE.IcosahedronGeometry(1, 1) };
  const at = (east: number, north: number, turn = 0, up = 0): Kit => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const world = new THREE.Matrix4().makeRotationY(turn).setPosition(east, up, -north);
    /** `local` places the geometry on the site; z runs to the left of x there, so it is turned over on the way into the scene. */
    const put = (g: THREE.BufferGeometry, local: THREE.Matrix4, color: string) => {
      const flat = g.index ? g.toNonIndexed() : g;
      const p = flat.attributes.position!;
      const all = new THREE.Matrix4().multiplyMatrices(world, local);
      tint.set(color);
      const from = pos.length;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(all);
        pos.push(v.x, v.y, v.z);
        col.push(tint.r, tint.g, tint.b);
      }
      const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
      for (let i = from; i < pos.length; i += 9) {
        a.set(pos[i + 3]! - pos[i]!, pos[i + 4]! - pos[i + 1]!, pos[i + 5]! - pos[i + 2]!);
        b.set(pos[i + 6]! - pos[i]!, pos[i + 7]! - pos[i + 1]!, pos[i + 8]! - pos[i + 2]!);
        a.cross(b).normalize();
        for (let k = 0; k < 3; k++) nor.push(a.x, a.y, a.z);
      }
    };
    const placed = (x: number, y: number, z: number, about = 0, w = 1, h = 1, d = 1) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, -z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), about), new THREE.Vector3(w, h, d));
    return {
      block: (x, z, w, d, h, color, y0 = 0, plain = false, roofed = true) => town.block?.(east + x * c - z * s, north + x * s + z * c, w, d, h, turn, color, up + y0, plain, roofed),
      box: (x, y, z, w, h, d, color, about = 0) => put(unit.box, placed(x, y, z, about, w, h, d), color),
      drum: (x, y, z, r1, r0, h, color, sides = 10, about = 0) => put(new THREE.CylinderGeometry(r1, r0, h, sides), placed(x, y + h / 2, z, about), color),
      ball: (x, y, z, r, color, stretch = [1, 1, 1]) => put(unit.ball, placed(x, y, z, 0, r * stretch[0], r * stretch[1], r * stretch[2]), color),
      patch: (x, z, w, d, color, y = 0.01, sides = 24) => {
        const g = sides === 4 ? new THREE.PlaneGeometry(w, d) : new THREE.CircleGeometry(0.5, sides).scale(w, d, 1);
        put(g.rotateX(-Math.PI / 2), placed(x, y, z), color);
      },
      gable: (x, y, z, w, h, d, color, about = 0) => {
        const [a, b] = [w / 2, d / 2];
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
          -a, 0, b, a, 0, b, a, h, 0, -a, 0, b, a, h, 0, -a, h, 0, a, 0, -b, -a, 0, -b, -a, h, 0, a, 0, -b, -a, h, 0, a, h, 0, a, 0, b, a, 0, -b, a, h, 0, -a, 0, -b, -a, 0, b, -a, h, 0], 3));
        put(g, placed(x, y, z, about), color);
      },
      solid: (t, color) => put(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(t.map((n, i) => (i % 3 === 2 ? -n : n)), 3)), new THREE.Matrix4(), color),
      lamp: (x, y, z, color = '#ffcf8a', size = 0.035) => town.lamp?.(east + x * c - z * s, up + y, north + x * s + z * c, color, size),
    };
  };
  const mesh = (mat: THREE.Material) => {
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return new THREE.Mesh(g, mat);
  };
  return { at, mesh };
}
