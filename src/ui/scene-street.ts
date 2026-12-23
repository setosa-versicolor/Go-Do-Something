// The street everyone walks. For Madison that is State Street: brick from the Square's corner to Library Mall, small
// bright shopfronts shoulder to shoulder down both sides, and lights strung back and forth above it after dark.

import type { CityShape } from '../core/types';
import type { Kit } from './scene-landmarks';

type Promenade = NonNullable<CityShape['promenade']>;

/** Half the paved width, and how far back the shops reach from the middle of the street. */
export const KERB = 0.027;
export const SHOPS = 0.074;

/** Where the street is: how far along it (0 at the start) and how far to its left a spot lies, and how long it is. */
export function alongStreet(p: Promenade, east: number, north: number) {
  const [dx, dy] = [p.to[0] - p.from[0], p.to[1] - p.from[1]];
  const length = Math.hypot(dx, dy);
  const [e, n] = [east - p.from[0], north - p.from[1]];
  return { x: (e * dx + n * dy) / length, z: (n * dx - e * dy) / length, length, turn: Math.atan2(dy, dx) };
}

const AWNINGS = ['#b8453a', '#3f7f6a', '#f4efe4', '#3f6f9a', '#e0a83a', '#7a4a6e'];

/** `k` stands at the start of the street, facing along it. `free` says whether a shop may stand here, in the street's own terms. */
export function drawPromenade(k: Kit, p: Promenade, rand: () => number, free: (x: number, z: number) => boolean) {
  const { length } = alongStreet(p, ...p.to);
  const mall = p.mall ?? 0;
  k.patch(length / 2, 0, length, KERB * 2, '#d9ceb8', 0.0225, 4);
  k.patch(length / 2, 0, length, 0.03, '#b9765a', 0.0245, 4);
  // Bands across the brick, so it reads as laid rather than poured.
  for (let x = 0.02; x < length; x += 0.03) k.patch(x, 0, 0.003, 0.03, '#d3a487', 0.0258, 4);

  // The shops: each its own colour and height, a cornice along the top, an awning over the door.
  const LOT = 0.0425;
  let n = 0;
  for (let x = 0.03; x < length - 0.015; x += LOT) {
    for (const side of [-1, 1]) {
      const z = side * (KERB + 0.022);
      n++;
      if (!free(x, z)) continue;
      const h = 0.03 + Math.floor(rand() * 3) * 0.0095;
      const paint = p.colors[(n * 5 + Math.floor(rand() * 2)) % p.colors.length]!;
      k.block(x, z, LOT * 0.95, 0.042, h, paint);
      k.box(x, h + 0.001, side * (KERB + 0.0015), LOT * 0.97, 0.004, 0.004, '#f6f0e2');
      const [a, b, out] = [x - LOT * 0.38, x + LOT * 0.38, side * (KERB - 0.0095)];
      k.solid([a, 0.0385, side * (KERB + 0.0005), b, 0.0385, side * (KERB + 0.0005), b, 0.0335, out, a, 0.0385, side * (KERB + 0.0005), b, 0.0335, out, a, 0.0335, out], AWNINGS[(n * 7) % AWNINGS.length]!);
    }
  }
  // Young trees in a row down each side.
  for (let x = 0.05, i = 0; x < length; x += 0.058, i++) {
    const z = (i % 2 ? 1 : -1) * 0.018;
    k.box(x, 0.029, z, 0.0016, 0.012, 0.0016, '#7a5f45');
    k.ball(x, 0.039, z, 0.0072, '#5f9a50', [1, 1.15, 1]);
  }
  // The lights, zigzagging from cornice to cornice, sagging a little between.
  const SWING = 0.05;
  for (let x = 0.015; x < length; x += 0.0085) {
    const t = ((x / SWING) % 2 + 2) % 2;
    const across = t < 1 ? t : 2 - t;
    k.lamp(x, 0.05 - Math.sin(across * Math.PI) * 0.007, (across * 2 - 1) * (KERB + 0.002), '#ffdf9e', 0.013);
  }

  if (!mall) return;
  // The green at the far end: lawn, crossing paths, a fountain, and a rack of bicycles.
  const mid = length + mall / 2;
  k.patch(mid, 0, mall, 0.1, '#d9ceb8', 0.0125, 4);
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.patch(mid + s * mall * 0.26, t * 0.029, mall * 0.4, 0.032, '#6fa35c', 0.0145, 4);
  k.drum(mid, 0.0125, 0, 0.0165, 0.0175, 0.006, '#e9e4d8', 14);
  k.patch(mid, 0, 0.027, 0.027, '#5aa7cc', 0.0192, 14);
  k.drum(mid, 0.018, 0, 0.001, 0.0045, 0.018, '#eaf6fb', 7);
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    k.lamp(mid + s * 0.03, 0.034, t * 0.012, '#ffdf9e', 0.022);
    k.ball(mid + s * mall * 0.36, 0.034, t * 0.036, 0.013, '#5a9450', [1, 1.2, 1]);
  }
  for (let i = 0; i < 6; i++) bicycle(k, length + 0.012, -0.012 + i * 0.0048, ['#d9483b', '#3d8fe0', '#f2c230', '#3f9a4a', '#f4f4f0', '#7a4a6e'][i]!);
}

/** A parked bicycle, side on: two wheels and a frame. */
function bicycle(k: Kit, x: number, z: number, color: string) {
  const R = 0.0034;
  for (const wx of [-0.0046, 0.0046]) {
    const rim: number[] = [];
    for (let i = 0; i < 8; i++) {
      const [a, b] = [(i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2];
      const at = (t: number, r: number) => [x + wx + Math.cos(t) * r, 0.018 + Math.sin(t) * r, z];
      rim.push(...at(a, R), ...at(b, R), ...at(b, R * 0.72), ...at(a, R), ...at(b, R * 0.72), ...at(a, R * 0.72));
    }
    k.solid(rim, '#3a3f44');
  }
  k.box(x, 0.0225, z, 0.007, 0.0009, 0.0009, color);
  k.box(x + 0.0036, 0.0235, z, 0.0009, 0.0045, 0.0009, color);
  k.box(x - 0.0026, 0.0232, z, 0.0009, 0.004, 0.0009, color);
  k.box(x + 0.0036, 0.026, z, 0.0009, 0.0008, 0.0042, '#3a3f44');
}
