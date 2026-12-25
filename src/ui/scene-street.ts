// The street everyone walks. For Madison that is State Street: from the Square's corner to Library Mall, small
// bright shopfronts shoulder to shoulder down both sides, and lights strung back and forth above it after dark. The
// buildings people would name (`stops`) stand along it in the order they really come: a theatre with its sign, the
// arts center across from it, a glass gallery, the library, the old red gym.

import * as THREE from 'three';
import type { CityShape } from '../core/types';
import { createKit, type Kit, type Town } from './scene-landmarks';

type Promenade = NonNullable<CityShape['promenade']>;
type Stop = NonNullable<Promenade['stops']>[number];

/** Half the paved width, and how far back the shops reach from the middle of the street. */
export const KERB = 0.026;
export const SHOPS = 0.074;
/** The top of the pavement. Floors are level with it, or the street would hide the doors and the shop windows. */
const FLOOR = 0.0225;
/** The same for each building: the library's steps come down to the green, and two stand back on the grass. */
export const STANDS: Record<Stop['kind'], number> = { theatre: FLOOR, arts: FLOOR, gallery: FLOOR, tavern: FLOOR, library: 0.0125, castle: 0, chapel: 0 };

/** Where the street is: how far along it (0 at the start) and how far to its left a spot lies, and how long it is. */
export function alongStreet(p: Pick<Promenade, 'from' | 'to'>, east: number, north: number) {
  const [dx, dy] = [p.to[0] - p.from[0], p.to[1] - p.from[1]];
  const length = Math.hypot(dx, dy);
  const [e, n] = [east - p.from[0], north - p.from[1]];
  return { x: (e * dx + n * dy) / length, z: (n * dx - e * dy) / length, length, turn: Math.atan2(dy, dx) };
}

/** The other way about: the spot that lies this far along the street and this far to its left. */
export function onStreet(p: Pick<Promenade, 'from' | 'to'>, x: number, z: number): [east: number, north: number] {
  const a = Math.atan2(p.to[1] - p.from[1], p.to[0] - p.from[0]);
  return [p.from[0] + x * Math.cos(a) - z * Math.sin(a), p.from[1] + x * Math.sin(a) + z * Math.cos(a)];
}

/**
 * The square is drawn larger than life and the street is moved along to make room, so an address on the real street
 * is not where that address is drawn. This finds where it is: the theatre's real door comes out at the theatre.
 */
export function drawnAt(p: Promenade | undefined, east: number, north: number): [east: number, north: number] {
  if (!p?.real) return [east, north];
  const at = alongStreet(p.real, east, north);
  if (at.x < -0.02 || at.x > at.length || Math.abs(at.z) > 0.06) return [east, north];
  return onStreet(p, Math.max(0.01, (at.x / at.length) * alongStreet(p, ...p.to).length), at.z);
}

/** Where a stop's middle is, and how much room it takes. */
export function stopAt(p: Promenade, s: Stop) {
  const depth = DEPTH[s.kind];
  const [east, north] = onStreet(p, s.x, s.side * (KERB + (s.back ?? 0) + depth / 2));
  return { east, north, depth };
}

const DEPTH: Record<Stop['kind'], number> = { theatre: 0.07, arts: 0.066, gallery: 0.05, library: 0.05, castle: 0.042, chapel: 0.034, tavern: 0.046 };
/** How high each stands, for its name to float over. */
export const TALL: Record<Stop['kind'], number> = { theatre: 0.115, arts: 0.07, gallery: 0.055, library: 0.055, castle: 0.065, chapel: 0.065, tavern: 0.045 };

const AWNINGS = ['#b8453a', '#3f7f6a', '#f4efe4', '#3f6f9a', '#e0a83a', '#7a4a6e'];
const SIGNS = ['#2f4858', '#8f2f2a', '#2f6b4a', '#f4efe4', '#3b3b52', '#e0a83a'];
const NEON = ['#ff6a5a', '#5ad0ff', '#ffd24d', '#7af0a0', '#ff8ad0'];
const STONE = '#efe7d6';

/** Lettering on a sign: where its middle is, which way it faces (along the street, and to its left), and its size. */
export interface Lettering { text: string; upright: boolean; x: number; y: number; z: number; facing: [number, number]; w: number; h: number; board?: string; ink?: string; edge?: string }

/** What the street is drawn with. `k` is plain, `glass` lights up warm after dark, and `neon` in its own colours. */
export interface Paints { k: Kit; glass: Kit; neon: Kit; letters: Lettering[] }

/** The same kits, standing at one building's door: x along its front, d back from the pavement's edge (less than 0 is out over it). */
export function atDoor(p: Paints, s: Pick<Stop, 'x' | 'side' | 'back'>) {
  const z = (d: number) => s.side * (KERB + (s.back ?? 0) + d);
  const box = (k: Kit) => (x: number, y: number, d: number, w: number, h: number, deep: number, color: string) => k.box(s.x + x, y, z(d), w, h, deep, color);
  return {
    z, box: box(p.k), glass: box(p.glass), neon: box(p.neon),
    block: (x: number, d: number, w: number, deep: number, h: number, color: string, roofed = true) => p.k.block(s.x + x, z(d), w, deep, h, color, 0, false, roofed),
    /** A flat-topped solid on any outline, given as x and d. */
    prism: (k: Kit, foot: [number, number][], y0: number, y1: number, color: string) => {
      const t: number[] = [];
      foot.forEach(([ax, ad], i) => {
        const [bx, bd] = foot[(i + 1) % foot.length]!;
        const [a, b] = [[s.x + ax, z(ad)], [s.x + bx, z(bd)]] as const;
        t.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]);
        if (i > 0 && i < foot.length - 1) t.push(s.x + foot[0]![0], y1, z(foot[0]![1]), a[0], y1, a[1], b[0], y1, b[1]);
      });
      k.solid(t, color);
    },
  };
}

const STOPS: Record<Stop['kind'], (p: Paints, s: Stop) => void> = {
  // A picture palace: a pale stone front with tall windows, a lit marquee over the doors, and a sign standing up past
  // the roof that can be read from either end of the street.
  theatre(p, s) {
    const f = atDoor(p, s);
    const w = s.w;
    f.block(0, 0.042, w * 0.97, 0.056, 0.058, '#b98a6c');
    f.box(0, 0.037, 0.0065, w, 0.074, 0.013, STONE);
    f.box(0, 0.0755, 0.0065, w * 0.6, 0.011, 0.013, STONE);
    f.box(0, 0.0825, 0.0065, w * 0.32, 0.005, 0.013, STONE);
    f.box(0, 0.0735, 0.0055, w * 1.02, 0.0025, 0.016, '#d9cba9');
    for (const x of [-0.46, -0.27, 0.27, 0.46]) f.box(w * x, 0.053, -0.0008, 0.0035, 0.036, 0.003, '#fbf5e6');
    for (const x of [-0.365, 0.365]) f.glass(w * x, 0.053, -0.0003, w * 0.12, 0.03, 0.002, '#54697a');
    f.glass(0, 0.0105, -0.0003, w * 0.7, 0.019, 0.002, '#54697a');
    for (const x of [-0.24, -0.08, 0.08, 0.24]) f.box(w * x, 0.0105, -0.001, 0.002, 0.019, 0.002, '#b8903f');
    // The marquee, with bulbs round its edge and light underneath.
    f.box(0, 0.0285, -0.008, w * 0.86, 0.011, 0.016, '#8f2f2a');
    f.neon(0, 0.0225, -0.008, w * 0.84, 0.0012, 0.015, '#fff0c8');
    for (const y of [0.0238, 0.0345]) f.neon(0, y, -0.0085, w * 0.88, 0.0014, 0.0175, '#ffc94d');
    for (let i = 0; i <= 8; i++) p.k.lamp(s.x + (i / 8 - 0.5) * w * 0.86, 0.0235, f.z(-0.0175), '#ffd98a', 0.011);
    if (!s.sign) return;
    p.letters.push({ text: s.sign, upright: false, x: s.x, y: 0.0291, z: f.z(-0.0166), facing: [0, -s.side], w: w * 0.8, h: 0.0085 });
    // The sign is a wedge, a face to each end of the street.
    const [half, out, foot, head] = [0.0125, 0.0145, 0.0385, 0.11];
    f.prism(p.k, [[-half, 0], [half, 0], [0, -out]], foot, head, '#8f2f2a');
    f.prism(p.neon, [[-half - 0.0012, 0.001], [half + 0.0012, 0.001], [0, -out - 0.0018]], head, head + 0.0022, '#ffc94d');
    f.prism(p.neon, [[-half - 0.0012, 0.001], [half + 0.0012, 0.001], [0, -out - 0.0018]], foot - 0.0022, foot, '#ffc94d');
    const across = Math.hypot(half, out);
    for (const way of [-1, 1]) {
      const [nx, nz] = [(way * out) / across, (-s.side * half) / across];
      p.letters.push({ text: s.sign, upright: true, x: s.x + (way * half) / 2 + nx * 0.0006, y: (foot + head) / 2, z: f.z(-out / 2) + nz * 0.0006, facing: [nx, nz], w: across * 0.96, h: head - foot - 0.003 });
    }
  },
  // Limestone and glass: a round glass lobby under a dome at the corner, a long glazed front behind white columns, the
  // front of the old picture house it grew out of, and the stage's high roof behind.
  arts(p, s) {
    const f = atDoor(p, s);
    const w = s.w;
    f.block(0, 0.037, w, 0.058, 0.04, '#e6dfcf');
    f.box(w * 0.12, 0.05, 0.045, w * 0.42, 0.02, 0.034, '#d8d0bd');
    f.glass(0.004, 0.0195, 0.0065, w * 0.54, 0.033, 0.004, '#7fa9b8');
    for (let i = 0; i <= 8; i++) f.box(0.004 + (i / 8 - 0.5) * w * 0.54, 0.0195, 0.0015, 0.0021, 0.035, 0.0021, '#fbf8ef');
    f.box(0.004, 0.0385, 0.002, w * 0.58, 0.003, 0.012, '#fbf8ef');
    const lobby = -w / 2 + 0.017;
    p.glass.drum(s.x + lobby, 0, f.z(0.016), 0.0175, 0.0175, 0.045, '#8fbccb', 16);
    for (const y of [0.0145, 0.03, 0.045]) p.k.drum(s.x + lobby, y, f.z(0.016), 0.0184, 0.0184, 0.0018, '#fbf8ef', 16);
    p.glass.ball(s.x + lobby, 0.0465, f.z(0.016), 0.0165, '#a9d3e0', [1, 0.86, 1]);
    p.k.drum(s.x + lobby, 0.06, f.z(0.016), 0.0008, 0.0026, 0.006, '#fbf8ef', 6);
    const old = w / 2 - 0.013;
    f.box(old, 0.025, 0.004, 0.0272, 0.05, 0.012, '#dcbf96');
    f.box(old, 0.051, 0.004, 0.028, 0.003, 0.014, '#f3e6cb');
    f.glass(old, 0.029, -0.0022, 0.013, 0.026, 0.002, '#54697a');
    f.neon(old, 0.0135, -0.006, 0.022, 0.003, 0.01, '#ffd98a');
    for (const [i, c] of ['#d9483b', '#3d8fe0', '#f2c230'].entries()) f.box(-0.014 + i * 0.018, 0.0225, -0.0012, 0.004, 0.02, 0.0009, c);
  },
  // A prow of glass where two streets meet at a sharp corner, with sculpture on its roof.
  gallery(p, s) {
    const f = atDoor(p, s);
    const [a, b] = [-s.w / 2, s.w / 2];
    const foot = (o: number): [number, number][] => [[a, 0.002 - o], [b + o * 2, 0.002 - o], [a, 0.05 + o]];
    f.prism(p.glass, foot(0), 0, 0.044, '#86b6c6');
    for (const y of [0.0135, 0.0285, 0.0435]) f.prism(p.k, foot(0.0012), y, y + 0.002, '#fbf8ef');
    // The stone stands a little proud of the glass it backs: flush with it, the two flicker.
    f.box(a + 0.0032, 0.024, 0.02725, 0.0096, 0.048, 0.0475, '#d8d0bd');
    p.k.ball(s.x + a + 0.0165, 0.0505, f.z(0.0135), 0.0048, '#e8553f');
    f.box(a + 0.027, 0.0495, 0.008, 0.0028, 0.0085, 0.0028, '#f2c230');
    f.box(a + 0.027, 0.0535, 0.008, 0.0085, 0.0022, 0.0028, '#f2c230');
  },
  // Pale stone, square and tall for its street, with fins between long windows and broad steps.
  library(p, s) {
    const f = atDoor(p, s);
    const w = s.w;
    f.block(0, 0.027, w, 0.045, 0.046, '#d9d0bc');
    f.box(0, 0.05, 0.027, w * 0.7, 0.009, 0.03, '#c9bfa8');
    f.glass(0, 0.024, 0.0038, w * 0.86, 0.034, 0.002, '#5f7480');
    for (let i = 0; i <= 9; i++) f.box((i / 9 - 0.5) * w * 0.9, 0.024, 0.002, 0.0026, 0.04, 0.0045, '#f3ecdc');
    f.box(0, 0.0455, 0.003, w * 1.02, 0.004, 0.008, '#f3ecdc');
    for (let i = 0; i < 3; i++) f.box(0, 0.0025 + i * 0.002, -0.001 - i * 0.0015 + 0.003, w * (0.5 - i * 0.06), 0.005 + i * 0.002, 0.006 - i * 0.0015, '#e2dac8');
  },
  // A red brick castle, turrets, battlements and all, built for the gymnasium.
  castle(p, s) {
    const f = atDoor(p, s);
    const [w, red, trim] = [s.w, '#b04a3c', '#c96a55'];
    const deep = DEPTH.castle;
    f.block(0, deep / 2, w * 0.92, deep * 0.86, 0.036, red, false);
    p.k.gable(s.x, 0.0355, f.z(deep / 2), w * 0.935, 0.012, deep * 0.86, '#6f5a52');
    const battlement = (x: number, d: number, r: number, h: number) => {
      p.k.drum(s.x + x, 0, f.z(d), r, r * 1.06, h, red, 10);
      p.k.drum(s.x + x, h - 0.004, f.z(d), r * 1.22, r, 0.0045, trim, 10);
      for (let i = 0; i < 5; i++) p.k.box(s.x + x + Math.cos((i / 5) * 6.283) * r * 0.95, h + 0.0018, f.z(d) + Math.sin((i / 5) * 6.283) * r * 0.95, 0.0032, 0.0038, 0.0032, trim);
      p.glass.box(s.x + x, h * 0.62, f.z(d), r * 2.05, 0.007, 0.0016, '#4a3a38');
      p.glass.box(s.x + x, h * 0.62, f.z(d), 0.0016, 0.007, r * 2.05, '#4a3a38');
    };
    for (const x of [-0.46, 0.46]) for (const d of [0.1, 0.9]) battlement(w * x, deep * d, 0.0058, 0.047);
    for (const x of [-0.15, 0.15]) battlement(w * x, 0.001, 0.0052, 0.057);
    f.box(0, 0.022, 0.001, w * 0.26, 0.044, 0.006, red);
    f.glass(0, 0.009, -0.0024, w * 0.13, 0.017, 0.002, '#4a3a38');
    for (const d of [0.1, 0.9]) for (let i = -3; i <= 3; i++) f.box(i * w * 0.115, 0.0378, deep * d, 0.0034, 0.0036, 0.0034, trim);
  },
  // A small stone chapel with a square tower.
  chapel(p, s) {
    const f = atDoor(p, s);
    const w = s.w;
    f.block(w * 0.12, 0.016, w * 0.76, 0.022, 0.019, '#dccba8', false);
    p.k.gable(s.x + w * 0.12, 0.019, f.z(0.016), w * 0.8, 0.013, 0.026, '#6d7780');
    f.box(-w * 0.34, 0.02, 0.015, 0.0125, 0.04, 0.0125, '#d3c09a');
    p.k.drum(s.x - w * 0.34, 0.04, f.z(0.015), 0, 0.0095, 0.02, '#6d7780', 4, Math.PI / 4);
    f.glass(-w * 0.34, 0.029, 0.0083, 0.0045, 0.012, 0.001, '#4f6fa3');
    for (let i = 0; i < 3; i++) f.glass(w * (-0.05 + i * 0.17), 0.0105, 0.0046, 0.0038, 0.0115, 0.001, '#4f6fa3');
  },
  // A brick tavern under a gable, with a yard of umbrellas beside it.
  tavern(p, s) {
    const f = atDoor(p, s);
    const w = s.w;
    f.block(-w * 0.16, 0.024, w * 0.66, 0.044, 0.03, '#a8493a');
    const [a, b] = [-w * 0.49, w * 0.17];
    f.prism(p.k, [[a, 0.001], [b, 0.001], [b, 0.0045], [a, 0.0045]], 0.03, 0.034, '#8f3a2e');
    p.k.gable(s.x - w * 0.16, 0.034, f.z(0.0028), w * 0.62, 0.011, 0.0036, '#8f3a2e');
    f.glass(-w * 0.16, 0.0105, 0.0012, w * 0.54, 0.011, 0.002, '#54697a');
    f.neon(-w * 0.16, 0.0235, 0.0005, w * 0.4, 0.0052, 0.0022, '#ffb03a');
    f.box(w * 0.34, 0.0045, 0.003, w * 0.3, 0.007, 0.0014, '#6b4a34');
    for (const [i, d] of [0.012, 0.026, 0.039].entries()) umbrella(p.k, s.x + w * (i % 2 ? 0.39 : 0.27), f.z(d), i % 2 ? '#f6f1e6' : '#d23b32', 1.12 + i * 0.03);
    p.k.lamp(s.x + w * 0.33, 0.021, f.z(0.02), '#ffcf8a', 0.03);
  },
};

/** A café table under its umbrella, standing at y = 0. */
export function umbrella(k: Kit, x: number, z: number, color: string, s = 1) {
  const down = 0.0155 * s;
  k.box(x, 0.0235 * s - down, z, 0.0009, 0.016 * s, 0.0009, '#8d8a80');
  k.drum(x, 0.0235 * s - down, z, 0.0032 * s, 0.0032 * s, 0.001, '#f1ede2', 8);
  k.drum(x, 0.0315 * s - down, z, 0, 0.0072 * s, 0.0036 * s, color, 8);
}

/** The gaps left along one side once the named buildings and the cross streets have taken their room. */
export function gaps(p: Promenade, side: 1 | -1): [from: number, to: number][] {
  const { length } = alongStreet(p, ...p.to);
  const used = [
    ...(p.stops ?? []).filter((s) => s.side === side && s.x - s.w / 2 < length).map((s) => [s.x - s.w / 2, s.x + s.w / 2] as [number, number]),
    ...(p.crossings ?? []).map((x) => [x - 0.0095, x + 0.0095] as [number, number]),
  ].sort((a, b) => a[0] - b[0]);
  const open: [number, number][] = [];
  let at = 0.008;
  for (const [a, b] of [...used, [length, length] as [number, number]]) {
    if (a - at > 0.022) open.push([at, a]);
    at = Math.max(at, b);
  }
  return open;
}

type Lit = { m: THREE.MeshLambertMaterial; k: number }[];

/** What windows and tube lights are made of: plain by day, and after dark one glows warm and the other in its own colours. */
export function afterDark(lit: Lit) {
  const glassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffc97e', emissiveIntensity: 0 });
  const neonMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0 });
  neonMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
  };
  lit.push({ m: glassMat, k: 0.85 }, { m: neonMat, k: 1.1 });
  return { glassMat, neonMat };
}

/** A sign with its lettering, at a spot on a street that runs `turn`. */
export function hang(l: Lettering, [e, n]: [east: number, north: number], turn: number, lit: Lit): THREE.Mesh {
  const [cw, ch] = l.upright ? [96, Math.round((96 * l.h) / l.w)] : [Math.round((72 * l.w) / l.h), 72];
  const c = document.createElement('canvas');
  [c.width, c.height] = [cw, ch];
  const x = c.getContext('2d')!;
  x.fillStyle = l.board ?? '#a3322b';
  x.fillRect(0, 0, cw, ch);
  x.strokeStyle = l.edge ?? '#ffcf5a';
  x.lineWidth = 5;
  x.strokeRect(5, 5, cw - 10, ch - 10);
  x.fillStyle = l.ink ?? '#fff6de';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  if (l.upright) {
    const step = (ch - 26) / l.text.length;
    x.font = `800 ${Math.min(74, Math.floor(step * 1.04))}px Arial, sans-serif`;
    [...l.text].forEach((letter, i) => x.fillText(letter, cw / 2, 13 + step * (i + 0.54)));
  } else {
    x.font = '800 50px Arial, sans-serif';
    x.fillText([...l.text].join('\u2009'), cw / 2, ch / 2 + 3, cw - 30);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const face = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 });
  lit.push({ m: face, k: 0.95 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(l.w, l.h), face);
  sign.position.set(e, l.y, -n);
  // The plane's own face looks along the scene's z; turn it to look the way the sign does.
  const [fe, fn] = [l.facing[0] * Math.cos(turn) - l.facing[1] * Math.sin(turn), l.facing[0] * Math.sin(turn) + l.facing[1] * Math.cos(turn)];
  sign.rotation.y = Math.atan2(fe, -fn);
  return sign;
}

export interface StreetContext {
  scene: THREE.Scene;
  walk: Promenade;
  /** Two-sided, coloured by its vertices, and takes the snow. */
  mat: THREE.Material;
  town: Town;
  rand: () => number;
  /** Whether a shop may stand here. */
  free: (east: number, north: number) => boolean;
  /** Materials that light up after dark, and how brightly. */
  lit: { m: THREE.MeshLambertMaterial; k: number }[];
}

export function addPromenade({ scene, walk: w, mat, town, rand, free, lit }: StreetContext) {
  const { turn, length } = alongStreet(w, ...w.to);
  const [plain, panes, tubes] = [createKit(town), createKit(town), createKit(town)];
  const paints: Paints = { k: plain.at(...w.from, turn), glass: panes.at(...w.from, turn), neon: tubes.at(...w.from, turn), letters: [] };
  /** The same, standing `up` off the ground. */
  const raised = (up: number): Paints => ({ k: plain.at(...w.from, turn, up), glass: panes.at(...w.from, turn, up), neon: tubes.at(...w.from, turn, up), letters: [] });
  drawStreet(paints, raised(FLOOR), w, length, rand, (x, z) => free(...onStreet(w, x, z)));
  for (const s of w.stops ?? []) {
    const up = STANDS[s.kind];
    const p = raised(up);
    STOPS[s.kind](p, s);
    if (up) footing(paints, s, up);
    paints.letters.push(...p.letters.map((l) => ({ ...l, y: l.y + up })));
  }

  const { glassMat, neonMat } = afterDark(lit);
  for (const m of [plain.mesh(mat), panes.mesh(glassMat), tubes.mesh(neonMat)]) if (m) scene.add(m);

  for (const l of paints.letters) scene.add(hang(l, onStreet(w, l.x, l.z), turn, lit));
}

/** One shop, wall to wall with the next: a lit window, a sign over it, an awning, and something along the roof. `n` is which it is, for the variety. */
export function shopfront({ k, glass, neon }: Omit<Paints, 'letters'>, { x, side, lot, h, paint, n }: { x: number; side: 1 | -1; lot: number; h: number; paint: string; n: number }) {
  const at = (d: number) => side * (KERB + d);
  k.block(x, at(0.0235), lot * 0.96, 0.045, h, paint);
  glass.box(x, 0.0095, at(0.0008), lot * 0.76, 0.013, 0.0016, '#54697a');
  k.box(x, 0.0095, at(0.0004), 0.0018, 0.013, 0.0028, '#f6f0e2');
  k.box(x, 0.0192, at(0), lot * 0.84, 0.0042, 0.0022, SIGNS[(n * 5) % SIGNS.length]!);
  const top = (n * 3) % 4;
  k.box(x, h + 0.0008, at(0.001), lot * 0.98, 0.0038, 0.0045, '#f6f0e2');
  if (top === 1) k.gable(x, h + 0.0025, at(0.0015), lot * 0.6, 0.0075, 0.0035, '#f6f0e2');
  if (top === 2) k.box(x, h + 0.0055, at(0.0015), lot * 0.42, 0.0065, 0.003, paint);
  const [a, b, out] = [x - lot * 0.4, x + lot * 0.4, at(-0.0085)];
  if (n % 3) k.solid([a, 0.0178, at(-0.0005), b, 0.0178, at(-0.0005), b, 0.0138, out, a, 0.0178, at(-0.0005), b, 0.0138, out, a, 0.0138, out], AWNINGS[(n * 7) % AWNINGS.length]!);
  else neon.box(x + lot * 0.3, 0.0265, at(-0.0045), 0.0014, 0.0085, 0.0075, NEON[n % NEON.length]!);
  // Tables out on the pavement here and there, with no one at them yet.
  if (n % 2) for (const dx of [-0.24, 0.24]) umbrella(k, x + lot * dx, at(-0.0068), AWNINGS[(n * 5 + 1) % AWNINGS.length]!, 0.88);
  else k.box(x - lot * 0.2, 0.002, at(-0.0065), 0.011, 0.004, 0.0035, '#a8705a'), k.ball(x - lot * 0.2, 0.005, at(-0.0065), 0.0028, ['#e8637a', '#f2c230', '#b06ac0'][n % 3]!, [1.9, 0.8, 0.8]);
}

/** What a building stands on: its walls, carried down behind the street to where the ground is. */
function footing(p: Paints, s: Stop, up: number) {
  const f = atDoor(p, s);
  const [y, h] = [up / 2 - 0.0001, up - 0.0002];
  const deep = DEPTH[s.kind];
  if (s.kind === 'gallery') return f.prism(p.k, [[-s.w / 2, 0.0015], [s.w / 2 + 0.001, 0.0015], [-s.w / 2, 0.0505]], 0, up - 0.0002, '#cfc6b2');
  if (s.kind === 'tavern') {
    f.box(-s.w * 0.16, y, deep / 2, s.w * 0.66, h, deep - 0.0005, '#a8493a');
    return f.box(s.w * 0.335, y, deep / 2, s.w * 0.33, h, deep - 0.0005, '#c2b59c');
  }
  f.box(0, y, deep / 2, s.w * 0.968, h, deep - 0.0005, s.kind === 'theatre' ? '#b98a6c' : '#d9d0bc');
}

/** The street itself, its shops (drawn with `up`, which stands on the pavement), and the green at its far end. */
function drawStreet({ k }: Paints, up: Paints, p: Promenade, length: number, rand: () => number, free: (x: number, z: number) => boolean) {
  const mall = p.mall ?? 0;
  const ROAD = 0.026;
  k.patch(length / 2, 0, length, KERB * 2, '#d9ceb8', 0.0225, 4);
  // Plain grey pavement between pale sidewalks: the colour on this street is in its shops.
  k.patch(length / 2, 0, length, ROAD, '#a5a39d', 0.0245, 4);
  // The streets that cross it, a block at a time.
  for (const x of p.crossings ?? []) {
    k.patch(x, 0, 0.0145, KERB * 2, '#a5a39d', 0.0252, 4);
    // Past the kerb it runs down between the shops to the level of the ground.
    for (const side of [-1, 1]) {
      const [l, r, near, far, hi, lo] = [x - 0.00725, x + 0.00725, side * KERB, side * (SHOPS + 0.012), 0.0252, 0.004];
      k.solid([l, hi, near, r, hi, near, r, lo, far, l, hi, near, r, lo, far, l, lo, far], '#a5a39d');
      for (const e of [l, r]) k.solid([e, hi, near, e, lo, far, e, 0, near, e, lo, far, e, 0, far, e, 0, near], '#a5a39d');
    }
    // A crosswalk over the street on each side of it.
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) k.patch(x + side * 0.0105, (i - 2.5) * 0.0042, 0.0062, 0.0021, '#fbf8ef', 0.0268, 4);
  }

  // The shops: each its own colour and height, a lit window, a sign over it, an awning, and something along the roof.
  let n = 0;
  for (const side of [-1, 1] as const) {
    for (const [from, to] of gaps(p, side)) {
      const count = Math.max(1, Math.round((to - from) / 0.037));
      const lot = (to - from) / count;
      for (let i = 0; i < count; i++) {
        const x = from + lot * (i + 0.5);
        n++;
        if (!free(x, side * (KERB + 0.024))) continue;
        // Lower on the left, which is the side most often looked over.
        const h = (side < 0 ? 0.031 : 0.0265) + Math.floor(rand() * 3) * 0.0075;
        const paint = p.colors[(n * 5 + Math.floor(rand() * 2)) % p.colors.length]!;
        shopfront(up, { x, side, lot, h, paint, n });
        k.box(x, FLOOR / 2 - 0.0001, side * (KERB + 0.0235), lot * 0.958, FLOOR - 0.0002, 0.0448, paint);
      }
    }
  }
  // Young trees in a row down each side, but not in front of the theatre's lights.
  for (let x = 0.03, i = 0; x < length; x += 0.036, i++) {
    const side = i % 2 ? 1 : -1;
    if (p.stops?.some((s) => s.side === side && s.kind !== 'library' && Math.abs(s.x - x) < s.w / 2 + 0.004) || p.crossings?.some((c) => Math.abs(c - x) < 0.013)) continue;
    k.box(x, 0.029, side * 0.0165, 0.0016, 0.012, 0.0016, '#7a5f45');
    k.ball(x, 0.0378, side * 0.0165, 0.0058, '#5f9a50', [1, 1.15, 1]);
  }
  // The lights, zigzagging from cornice to cornice, sagging a little between.
  const SWING = 0.05;
  for (let x = 0.015; x < length; x += 0.0085) {
    const t = ((x / SWING) % 2 + 2) % 2;
    const across = t < 1 ? t : 2 - t;
    k.lamp(x, 0.059 - Math.sin(across * Math.PI) * 0.007, (across * 2 - 1) * KERB, '#ffdf9e', 0.013);
  }

  if (!mall) return;
  // The green at the far end: lawn, crossing paths, a fountain, and a rack of bicycles.
  const mid = length + mall / 2;
  k.patch(mid, 0, mall, 0.084, '#d9ceb8', 0.0125, 4);
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.patch(mid + s * mall * 0.26, t * 0.0245, mall * 0.4, 0.027, '#6fa35c', 0.0145, 4);
  k.drum(mid, 0.0125, 0, 0.0165, 0.0175, 0.006, '#e9e4d8', 14);
  k.patch(mid, 0, 0.027, 0.027, '#5aa7cc', 0.0192, 14);
  k.drum(mid, 0.018, 0, 0.001, 0.0045, 0.018, '#eaf6fb', 7);
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    k.lamp(mid + s * 0.03, 0.034, t * 0.012, '#ffdf9e', 0.022);
    k.ball(mid + s * mall * 0.38, 0.03, t * 0.03, 0.011, '#5a9450', [1, 1.2, 1]);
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
