// The buildings that stand for the city and its university, drawn from photographs so that they bear a close look: the
// Capitol's wings, the Kohl Center, the Coliseum, Bascom Hall and the Unitarian Meeting House. As everywhere in the model
// they are a few simple solids larger than life, with their colours painted on. What is glass goes in a kit of its own
// (`panes`), which lights up at night.
//
// In each of these x runs along the building's own front and z to its left (north, if it isn't turned), in miles.

import type { Kit } from './scene-landmarks';
import { arch, band, beam, blockW, type P3 } from './scene-marquee';

const RED = '#c5050c';
const PANE = '#ffffff';

/** Part of a shell: triangles turned to face away from a point inside it. (One seen from its back lies in its own shadow.) */
function shell(k: Kit, t: number[], color: string, [hx, hy, hz]: P3) {
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number];
    const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
    const away = (uy * vz - uz * vy) * (ax - hx) + (uz * vx - ux * vz) * (ay - hy) + (ux * vy - uy * vx) * (az - hz);
    // (z runs the other way in the scene, which turns every triangle over.)
    out.push(...(away < 0 ? [ax, ay, az, bx, by, bz, cx, cy, cz] : [ax, ay, az, cx, cy, cz, bx, by, bz]));
  }
  k.solid(out, color);
}

/** A wall standing on a line of [x, z] points, from one height to another, its face away from `heart`. */
function wall(k: Kit, line: (readonly [x: number, z: number])[], y0: number, y1: number, color: string, heart: P3 = [0, 0.02, 0]) {
  shell(k, line.slice(1).flatMap(([x1, z1], i) => {
    const [x0, z0] = line[i]!;
    return [x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0];
  }), color, heart);
}

const quad = (a: P3, b: P3, c: P3, d: P3) => [...a, ...b, ...c, ...a, ...c, ...d];
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------ the Capitol

/** A column, for the caller to stand with all the others: its middle and its height. */
type Column = [x: number, y: number, z: number, h: number];

/**
 * A quarter of what is on the Capitol's walls, in the model's own units before it is scaled: one wing (x runs out along
 * it), the round porch in the angle to its left, and a quarter of the dome. `shade` is stone a tone down.
 */
export function drawWing(k: Kit, shade: Kit, panes: Kit): Column[] {
  // A rusticated ground floor, two storeys of windows between pilasters, and a cornice.
  k.box(0.19, 0.035, 0, 0.206, 0.03, 0.118, '#ffffff');
  k.box(0.19, 0.0512, 0, 0.21, 0.003, 0.122, '#ffffff');
  k.box(0.19, 0.1205, 0, 0.21, 0.007, 0.123, '#ffffff');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) k.box(0.1455 + i * 0.0225, 0.085, s * 0.0555, 0.0052, 0.066, 0.0032, '#ffffff');
    for (let i = 0; i < 6; i++) {
      const x = 0.1567 + i * 0.0225;
      panes.box(x, 0.0355, s * 0.0594, 0.0095, 0.0145, 0.0008, PANE);
      arch(panes, [x, 0.057, s * 0.0558], [1, 0], 0.0112, 0.0315, PANE);
      panes.box(x, 0.1035, s * 0.0555, 0.0092, 0.0125, 0.0012, PANE);
    }
  }
  // Under the columns at its end, three doors; behind them, tall windows; in the pediment over them, a field for its figures.
  for (const z of [-0.031, 0, 0.031]) arch(panes, [0.3196, 0.0215, z], [0, 1], 0.0125, 0.0205, PANE);
  for (let i = 0; i < 5; i++) {
    const z = ((i + 0.5) / 5 - 0.5) * 0.1;
    panes.box(0.292, 0.0715, z, 0.0012, 0.034, 0.0088, PANE);
    panes.box(0.292, 0.1035, z, 0.0012, 0.0125, 0.0088, PANE);
  }
  shade.solid([0.3177, 0.1285, -0.044, 0.3177, 0.1285, 0.044, 0.3177, 0.1522, 0], '#ffffff');
  // The porch in the angle: a round floor, a ring of columns, and a ring of stone on top.
  const columns: Column[] = [];
  const q = 0.108;
  k.drum(q, 0.02, q, 0.051, 0.052, 0.031, '#ffffff', 22);
  shade.drum(q, 0.05, q, 0.0375, 0.0375, 0.052, '#ffffff', 22);
  k.drum(q, 0.1015, q, 0.0505, 0.0505, 0.0125, '#ffffff', 22);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI / 4 + (i - 3) * 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    columns.push([q + c * 0.0455, 0.0765, q + s * 0.0455, 0.052]);
    if (i === 6) break;
    const m = a + 0.2;
    arch(panes, [q + Math.cos(m) * 0.0382, 0.054, q + Math.sin(m) * 0.0382], [-Math.sin(m), Math.cos(m)], 0.0098, 0.036, PANE);
    arch(panes, [q + Math.cos(m) * 0.0526, 0.026, q + Math.sin(m) * 0.0526], [-Math.sin(m), Math.cos(m)], 0.0092, 0.0165, PANE);
  }
  // The tall windows round the drum, one between each two columns, and the ribs of the dome.
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    arch(panes, [Math.cos(a) * 0.0832, 0.176, Math.sin(a) * 0.0832], [-Math.sin(a), Math.cos(a)], 0.0118, 0.072, PANE);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 16) * Math.PI * 2;
    const at = (j: number): P3 => { const up = (j / 7) * 1.36; return [Math.cos(a) * 0.0912 * Math.cos(up), 0.29 + 0.1277 * Math.sin(up), Math.sin(a) * 0.0912 * Math.cos(up)]; };
    for (let j = 0; j < 7; j++) beam(k, at(j), at(j + 1), 0.0042, '#ffffff');
  }
  return columns;
}

// ------------------------------------------------------------ the Kohl Center

/** How far in front of its middle the curve of glass comes, how high its name is, and how far it is all lifted, to clear the grass. */
export const KOHL = { nose: 0.0895, sign: 0.0512, up: 0.0085 };

/** A plain grey box of a hall behind a great curve of glass, with red doors along its foot. It faces north, across its lawn. */
export function drawArena(k: Kit, panes: Kit) {
  const [GREY, PALE, DARK] = ['#c6cacb', '#e6e8e6', '#a9afb1'];
  // The hall, the taller roof over the seats, and the lower wall that wraps its west side.
  k.box(0, 0.028, -0.014, 0.148, 0.056, 0.132, GREY);
  k.box(0, 0.0567, -0.014, 0.151, 0.0024, 0.135, PALE);
  k.box(0, 0.0675, -0.02, 0.126, 0.022, 0.11, DARK);
  for (const y of [0.063, 0.0685, 0.074]) k.box(0, y, -0.02, 0.1272, 0.0011, 0.1112, PALE);
  k.box(0, 0.0793, -0.02, 0.13, 0.0022, 0.114, PALE);
  k.box(-0.0765, 0.022, -0.024, 0.012, 0.044, 0.1, DARK);
  for (const x of [-0.045, 0, 0.045]) k.box(x, 0.0818, -0.03, 0.016, 0.004, 0.02, '#8f9698');
  // The curve.
  const [r, mid, reach] = [0.0684, KOHL.nose - 0.0684, 1.1];
  const N = 20;
  const at = (i: number, more = 0): [number, number] => { const a = (i / N - 0.5) * 2 * reach; return [Math.sin(a) * (r + more), mid + Math.cos(a) * (r + more)]; };
  const line = (more = 0) => Array.from({ length: N + 1 }, (_, i) => at(i, more));
  wall(panes, line(-0.001), 0.001, 0.0465, PANE);
  wall(k, line(), 0.0455, 0.0568, PALE);
  shell(k, line().slice(1).flatMap(([x, z], i) => [0, 0.0566, 0.03, ...[line()[i]![0], 0.0566, line()[i]![1]], x, 0.0566, z]), PALE, [0, 0, 0]);
  for (let i = 0; i <= N; i++) { const [x, z] = at(i); beam(k, [x, 0, z], [x, 0.0465, z], i % 4 ? 0.0008 : 0.0016, PALE); }
  for (const y of [0.0245, 0.031, 0.0385]) wall(k, line(0.0003), y, y + 0.0009, PALE);
  // The canopy over the doors, and the doors.
  shell(k, line().slice(1).flatMap((_, i) => { const [a, b, c, d] = [at(i), at(i + 1), at(i + 1, 0.006), at(i, 0.006)]; return quad([a[0], 0.0165, a[1]], [b[0], 0.0165, b[1]], [c[0], 0.0165, c[1]], [d[0], 0.0165, d[1]]); }), '#f4f5f2', [0, 0, 0]);
  wall(k, line(0.006), 0.0148, 0.0166, '#f4f5f2');
  for (let i = 3; i < N - 3; i++) {
    const [a, b] = [at(i + 0.14, 0.0006), at(i + 0.86, 0.0006)];
    wall(k, [a, b], 0.0008, 0.0112, RED);
    wall(panes, [at(i + 0.24, 0.0012), at(i + 0.76, 0.0012)], 0.0028, 0.0102, PANE);
  }
  // On the plain wall to the left of the glass as you come up to it, the crest.
  const [cx, cz] = [0.067, 0.0524];
  k.solid([cx - 0.0056, 0.045, cz, cx + 0.0056, 0.045, cz, cx + 0.0056, 0.034, cz, cx - 0.0056, 0.045, cz, cx + 0.0056, 0.034, cz, cx - 0.0056, 0.034, cz, cx - 0.0056, 0.034, cz, cx + 0.0056, 0.034, cz, cx, 0.0275, cz], RED);
  k.solid(blockW((u, v) => [cx - u * 0.0036, 0.0345 + v * 0.0075, cz + 0.0005], 0.24), '#ffffff');
  k.patch(0, 0.088, 0.12, 0.05, '#d3d0c8', 0.0012, 24);
  for (const x of [-0.045, -0.015, 0.015, 0.045]) k.lamp(x, 0.018, 0.09 - Math.abs(x) * 0.5, '#fff1d0', 0.045);
}

// ------------------------------------------------------------ the Coliseum, at the Alliant Energy Center

/** How many folds its roof has. */
const FOLDS = 28;
export const COLISEUM = { reach: 0.225, solid: 0.13, tall: 0.15 };
/** The Exhibition Hall, south of it, its door to the east. */
export const EXHIBITION = { x: 0.01, z: -0.172, turn: -Math.PI / 2 };

/** A white folded roof like a pie crust on leaning piers, a red band under its eaves. */
export function drawColiseum(k: Kit) {
  const [WHITE, SHADE] = ['#fbfaf5', '#eeeee8'];
  const n = FOLDS * 2;
  // From the eaves up to the crown: how far out, how high, and how deep the folds are there.
  const rings: [r: number, y: number, fold: number][] = [[0.118, 0.0505, 0.0052], [0.092, 0.068, 0.003], [0.062, 0.08, 0.0017], [0.03, 0.0868, 0.0007], [0.006, 0.0885, 0]];
  const at = (ring: number, i: number): P3 => {
    const [r, y, fold] = rings[ring]!;
    const a = (i / n) * Math.PI * 2;
    const q = r * (ring === 0 && i % 2 ? 1.035 : 1);
    return [Math.cos(a) * q, y + (i % 2 ? fold : -fold), Math.sin(a) * q];
  };
  for (const odd of [0, 1]) {
    const t: number[] = [];
    for (let g = 0; g + 1 < rings.length; g++) for (let i = odd; i < n; i += 2) t.push(...quad(at(g, i), at(g, i + 1), at(g + 1, i + 1), at(g + 1, i)));
    shell(k, t, odd ? SHADE : WHITE, [0, -0.2, 0]);
  }
  k.drum(0, 0.0885, 0, 0.0055, 0.0065, 0.002, WHITE, 14);
  band(k, [0.106, 0.106, 0.0365], [0.107, 0.107, 0.0452], 0, Math.PI * 2, FOLDS * 2, '#b3131b');
  band(k, [0.108, 0.108, 0], [0.108, 0.108, 0.006], 0, Math.PI * 2, FOLDS, '#c9c5ba');
  band(k, [0.1075, 0.1075, 0.0125], [0.1075, 0.1075, 0.0155], 0, Math.PI * 2, FOLDS * 2, '#b3131b');
  for (let i = 0; i < FOLDS; i++) {
    const a = (i / FOLDS) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    beam(k, [c * 0.111, 0, s * 0.111], [c * 0.1155, 0.0445, s * 0.1155], 0.0046, '#d8d4c9');
    const m = a + Math.PI / FOLDS;
    for (const d of [-0.045, 0, 0.045]) beam(k, [Math.cos(m + d) * 0.107, 0.0155, Math.sin(m + d) * 0.107], [Math.cos(m + d) * 0.107, 0.0365, Math.sin(m + d) * 0.107], 0.0012, '#e9e6dc');
  }
  // A white canopy over each way in, on two posts.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    k.box(c * 0.122, 0.0185, s * 0.122, 0.024, 0.0022, 0.03, WHITE, a);
    for (const e of [-1, 1]) k.box(c * 0.131 - s * e * 0.012, 0.009, s * 0.131 + c * e * 0.012, 0.0018, 0.018, 0.0018, '#c9c5ba');
    k.lamp(c * 0.122, 0.015, s * 0.122, '#fff1d0', 0.045);
  }
}

/** Brown stone, a tall square frame for its door, a leaning wall of glass, and its row of flags. */
export function drawExhibition(k: Kit) {
  k.box(0, 0.0125, -0.004, 0.12, 0.025, 0.05, '#d9d2c4');
  k.box(0, 0.0257, -0.004, 0.122, 0.0018, 0.052, '#efeae0');
  k.box(0.028, 0.0205, 0.02, 0.034, 0.041, 0.018, '#a98468');
  k.box(-0.004, 0.0165, 0.022, 0.03, 0.033, 0.016, '#c29a72');
  k.box(-0.032, 0.019, 0.02, 0.026, 0.038, 0.018, '#a98468');
  k.box(0.028, 0.0015, 0.036, 0.05, 0.003, 0.014, '#cfc8b8');
  for (let i = 0; i < 5; i++) {
    const x = -0.012 + i * 0.013;
    const z = 0.045;
    beam(k, [x, 0, z], [x, 0.047 + (i === 2 ? 0.008 : 0), z], 0.0011, '#eceae2');
    k.solid([x + 0.0007, 0.047, z + 0.0002, x + 0.0007, 0.0405, z + 0.0002, x + 0.0105, 0.044, z + 0.0002], [RED, '#2f5f9f', '#fbf8f1', '#2f5f9f', RED][i]!);
  }
  k.lamp(0.028, 0.012, 0.036, '#ffe2a8', 0.045);
}

/** Its glass: the tall lights between the Coliseum's piers, and its lower doors. */
export function drawColiseumGlass(panes: Kit) {
  band(panes, [0.106, 0.106, 0.0155], [0.106, 0.106, 0.0365], 0, Math.PI * 2, FOLDS * 2, PANE);
  band(panes, [0.1062, 0.1062, 0.006], [0.1062, 0.1062, 0.0125], 0, Math.PI * 2, FOLDS * 2, PANE);
  }

/** The Exhibition Hall's front. */
export function drawExhibitionGlass(panes: Kit) {
  panes.box(0.028, 0.0165, 0.0293, 0.021, 0.029, 0.0008, PANE);
  panes.solid(quad([-0.043, 0.012, 0.0294], [-0.0255, 0.004, 0.0294], [-0.0215, 0.035, 0.0294], [-0.043, 0.035, 0.0294]), PANE);
  panes.box(-0.005, 0.021, 0.0303, 0.021, 0.0065, 0.0008, PANE);
  panes.box(-0.005, 0.0075, 0.0303, 0.021, 0.0095, 0.0008, PANE);
}

// ------------------------------------------------------------ Bascom Hall

/** Its hill: how far it spreads, how high it would be if it came to a point, and how much of the top is level for the hall. */
export const HILL = { reach: 0.2, peak: 0.07, level: 0.088 };
/** How high the hill is this far from its middle. */
export const riseAt = (d: number) => Math.max(0, Math.min(HILL.peak * (1 - HILL.level / HILL.reach), HILL.peak * (1 - d / HILL.reach)));

/** Yellow sandstone at the top of the hill, looking down it (x is out toward the Capitol): a long front with a white portico, columns over arches. */
export function drawBascom(k: Kit, panes: Kit) {
  const [STONE, WHITE, WARM] = ['#e3cb98', '#fbf7ec', '#d5b981'];
  const y = riseAt(0);
  const slab = (x0: number, x1: number, z0: number, z1: number, h: number) => {
    const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, Math.abs(z1 - z0)];
    k.box(x, y - 0.006 + (h + 0.006) / 2, z, w, h + 0.006, d, STONE);
    k.box(x, y + 0.0195, z, w + 0.0016, 0.0016, d + 0.0016, WARM);
    k.box(x, y + h, z, w + 0.005, 0.003, d + 0.005, WHITE);
    k.box(x, y + h + 0.0032, z, w + 0.001, 0.0034, d + 0.001, WHITE);
    k.box(x, y + h + 0.0052, z, w - 0.004, 0.0008, d - 0.004, '#b7ab94');
  };
  /** Three storeys of windows on one wall: `at` turns how far along it into a place. */
  const front = (at: (u: number) => readonly [x: number, z: number], way: readonly [number, number], from: number, to: number, n: number, h: number) => {
    for (let i = 0; i < n; i++) {
      const [x, z] = at(from + ((to - from) * (i + 0.5)) / n);
      const [w, d] = way[0] ? [0.0042, 0.0008] : [0.0008, 0.0042];
      arch(panes, [x, y + 0.004, z], way, 0.0046, 0.0125, PANE);
      panes.box(x, y + 0.0295, z, w, 0.0112, d, PANE);
      k.box(x, y + 0.0362, z, w * 1.5, 0.0012, d * 1.5, WHITE);
      panes.box(x, y + (h > 0.06 ? 0.0495 : 0.0445), z, w, 0.0072, d, PANE);
    }
  };
  slab(-0.036, 0.013, -0.0265, 0.0265, 0.064);
  for (const s of [-1, 1]) {
    slab(-0.03, 0.006, s * 0.0265, s * 0.059, 0.053);
    slab(-0.038, 0.012, s * 0.059, s * 0.081, 0.054);
    front((u) => [0.0066, u], [0, 1], s * 0.0275, s * 0.058, 5, 0.053);
    front((u) => [-0.0306, u], [0, 1], s * 0.0275, s * 0.058, 5, 0.053);
    front((u) => [0.0126, u], [0, 1], s * 0.0595, s * 0.0805, 3, 0.054);
    front((u) => [-0.0386, u], [0, 1], s * 0.0595, s * 0.0805, 3, 0.054);
    front((u) => [u, s * 0.0816], [1, 0], -0.036, 0.01, 6, 0.054);
    // A white doorway in each wing.
    k.box(0.0085, y + 0.0065, s * 0.043, 0.005, 0.013, 0.0085, WHITE);
    k.gable(0.0085, y + 0.013, s * 0.043, 0.006, 0.003, 0.0105, WHITE);
    panes.box(0.0113, y + 0.0055, s * 0.043, 0.0006, 0.0095, 0.0045, PANE);
  }
  front((u) => [-0.0366, u], [0, 1], -0.025, 0.025, 7, 0.064);
  front((u) => [0.0136, u], [0, 1], -0.0245, 0.0245, 6, 0.064);
  // The portico: a storey of stone with three arches, six white columns on it, and a pediment that looks down the hill.
  const face = 0.0325;
  k.box(0.0225, y + 0.0095 - 0.003, 0, 0.02, 0.025, 0.049, STONE);
  k.box(0.0225, y + 0.0195, 0, 0.0225, 0.0022, 0.0515, WHITE);
  for (const i of [-1, 0, 1]) {
    arch(k, [face + 0.0003, y, i * 0.0148], [0, 1], 0.0118, 0.0168, WARM);
    arch(panes, [face + 0.0008, y, i * 0.0148], [0, 1], 0.0092, 0.0152, PANE);
  }
  for (let i = 0; i < 6; i++) k.drum(0.0295, y + 0.0205, (i - 2.5) * 0.0088, 0.0017, 0.002, 0.034, WHITE, 8);
  for (let i = 0; i < 5; i++) k.box(0.0315, y + 0.0235, (i - 2) * 0.0088, 0.001, 0.0046, 0.0062, WHITE);
  k.box(0.0225, y + 0.057, 0, 0.0225, 0.0052, 0.051, WHITE);
  k.gable(0.0225, y + 0.0595, 0, 0.0245, 0.0125, 0.054, WHITE);
  k.solid([face + 0.0026, y + 0.0612, -0.0185, face + 0.0026, y + 0.0612, 0.0185, face + 0.0026, y + 0.0697, 0], '#e9dfc6');
  k.ball(face + 0.0024, y + 0.0645, 0, 0.0019, '#7a8794', [0.4, 1, 1]);
  // The steps, the terrace they come down to, and its low wall.
  k.patch(0.055, 0, 0.05, 0.085, '#d3cbb9', y + 0.0012, 4);
  for (let i = 0; i < 3; i++) k.box(face + 0.0025 + i * 0.0042, y + 0.0022 - i * 0.0008, 0, 0.0044, 0.0046 - i * 0.0012, 0.056 + i * 0.004, '#e4dccb');
  for (const s of [-1, 1]) {
    k.box(0.0795, y + 0.001, s * 0.03, 0.0028, 0.0085, 0.026, STONE);
    for (let i = 0; i < 4; i++) k.ball(0.0175 + (i % 2) * 0.002, y + 0.003, s * (0.0335 + i * 0.0065), 0.0036, i % 2 ? '#4f8f49' : '#5fa153');
    k.lamp(0.0795, y + 0.013, s * 0.017);
    beam(k, [0.0795, y + 0.004, s * 0.017], [0.0795, y + 0.013, s * 0.017], 0.0012, '#3d4a44');
  }
  beam(k, [-0.012, y + 0.068, 0], [-0.012, y + 0.098, 0], 0.0013, '#e9e6dc');
  k.solid([-0.0128, y + 0.098, 0.0002, -0.0128, y + 0.089, 0.0002, -0.026, y + 0.0935, 0.0002], RED);
}

// ------------------------------------------------------------ the First Unitarian Meeting House

export const MEETING = { reach: 0.105, tall: 0.15 };
/** Where the great room stands beside its long wing, and the points of its glass: the tip of the V, and where each side of it starts. */
const ROOM = { z: -0.05, tip: 0.055, side: 0.026, wide: 0.0235 };

/**
 * Frank Lloyd Wright's church, like hands put together: a green copper roof folded along a ridge that climbs to a point
 * over a wall of glass, standing on courses of rough limestone; and behind it a long low wing. x is where it points.
 */
export function drawMeeting(k: Kit) {
  const COPPER = ['#79ab97', '#6a9c89'];
  const LIME = ['#cdb68d', '#dac7a2', '#bfa77d'];
  const { z, tip, side, wide } = ROOM;
  const p = (x: number, y: number, dz: number): P3 => [x, y, z + dz];
  /** Rough stone: a wall in courses. */
  const stone = (line: [number, number][], top: number) => {
    for (let i = 0; i < 4; i++) wall(k, line.map(([x, dz]) => [x + (i % 2 ? 0.0005 : 0), z + dz] as const), (top * i) / 4, (top * (i + 1)) / 4, LIME[(i * 2) % 3]!, p(0, 0.005, 0));
  };
  const [crown, nose] = [p(-0.046, 0.034, 0), p(0.084, 0.092, 0)];
  for (const s of [-1, 1]) {
    const [back, eave] = [p(-0.044, 0.0135, s * 0.034), p(0.024, 0.0135, s * 0.0425)];
    // The roof, laid in strips from the eaves up to the ridge, with a dark edge along the rake.
    for (let i = 0; i < 9; i++) shell(k, quad(mix(back, crown, i / 9), mix(eave, nose, i / 9), mix(eave, nose, (i + 1) / 9), mix(back, crown, (i + 1) / 9)), COPPER[i % 2]!, p(0, -0.1, 0));
    beam(k, eave, nose, 0.0022, '#54786b');
    beam(k, back, eave, 0.0018, '#54786b');
    // Its underside, pale, from the rake in to the glass.
    const [inner, peak] = [p(side, 0.031, s * wide), p(tip, 0.07, 0)];
    k.solid(quad(p(0.0238, 0.0125, s * 0.0415), p(0.0825, 0.0895, 0), peak, inner), '#efe3c8');
    // The stone: along the side, round to the glass, and the low bow in front that comes to a point.
    stone([[-0.043, s * 0.029], [0.018, s * 0.0355], [side, s * wide]], 0.0135);
    stone([[side - 0.004, s * 0.031], [0.0765, 0]], 0.0125);
    k.solid([...p(side - 0.004, 0.0125, s * 0.031), ...p(0.0765, 0.0125, 0), ...p(side, 0.0125, 0)], LIME[1]!);
    // Two stone piers that stand up through the glass, and the slats across it.
    const pier = (t: number, y: number): P3 => [side + (tip - side) * t + 0.0006, y, z + s * wide * (1 - t) * 1.03];
    beam(k, pier(0.42, 0.0125), pier(0.42, 0.049), 0.0042, LIME[1]!);
    for (let i = 1; i < 9; i++) {
      const y = 0.0125 + i * 0.0062;
      const from = Math.max(0, (y - 0.031) / 0.039);
      if (from < 0.96) beam(k, pier(from, y), pier(1, y), 0.0008, '#7a5a3c');
    }
    beam(k, pier(1, 0.0125), pier(1, 0.07), 0.0013, '#7a5a3c');
  }
  stone([[-0.043, -0.029], [-0.043, 0.029]], 0.0135);
  k.solid([...p(-0.044, 0.0135, -0.034), ...p(-0.044, 0.0135, 0.034), ...crown], '#dac7a2');
  // The long wing to the left, all windows under a low roof, and the room with a hearth at its end.
  const [wx, from, to] = [-0.026, z + 0.03, 0.074];
  const [mid, long] = [(from + to) / 2, to - from];
  k.box(wx, 0.0022, mid, 0.024, 0.0044, long, LIME[0]!);
  k.box(wx - 0.004, 0.006, mid, 0.014, 0.012, long, LIME[1]!);
  for (let i = 0; i <= 7; i++) k.box(wx + 0.0112, 0.006, from + 0.01 + (i / 7) * (long - 0.012), 0.0026, 0.012, 0.0032, LIME[(i % 2) + 1]!);
  k.gable(wx, 0.012, mid, long + 0.006, 0.0095, 0.036, COPPER[0]!, Math.PI / 2);
  k.drum(wx - 0.002, 0, 0.082, 0.0185, 0.0185, 0.012, LIME[0]!, 6);
  k.drum(wx - 0.002, 0.012, 0.082, 0.002, 0.0255, 0.0115, COPPER[1]!, 6);
  k.box(wx - 0.008, 0.013, 0.076, 0.006, 0.026, 0.008, LIME[2]!);
  k.lamp(0.058, 0.03, z, '#ffe2a8', 0.05);
  k.lamp(wx + 0.018, 0.008, mid, '#ffd9a0', 0.035);
}

/** Its glass, which at night is what you see of it. */
export function drawMeetingGlass(panes: Kit) {
  const { z, tip, side, wide } = ROOM;
  for (const s of [-1, 1]) panes.solid(quad([side, 0.0125, z + s * wide], [tip, 0.0125, z], [tip, 0.07, z], [side, 0.031, z + s * wide]), PANE);
  const [from, to] = [z + 0.036, 0.07];
  panes.box(-0.0155, 0.0082, (from + to) / 2, 0.0012, 0.0072, to - from, PANE);
  for (const a of [0, 1, 5]) { const m = (a + 0.5) * (Math.PI / 3); panes.box(-0.028 + Math.cos(m) * 0.0163, 0.0075, 0.082 + Math.sin(m) * 0.0163, 0.0008, 0.0055, 0.0115, PANE, m); }
}

// ------------------------------------------------------------ Breese Stevens Field

/** The line its grandstand stands on, bent twice round one end of the pitch, moved in by so much. */
const standAt = (inset: number): [x: number, z: number][] => {
  const [c, s] = [0.735, 0.678];
  const x = -0.07 + inset;
  // Where the slanting piece, moved in, meets the straight one.
  const z = 0.03 - (inset * (1 - c)) / s;
  const end: [number, number] = [-0.046 + inset * c, 0.056 - inset * s];
  return [end, [x, z], [x, -z], [end[0], -end[1]]];
};

/** A ballpark of the twenties, now for soccer: a covered stand of brick bent round one end, long rows of seats, and a rough stone wall round it all. */
export function drawGround(k: Kit) {
  const [BRICK, SAND, SANDY, TILE, IRON] = ['#c79a6c', '#c9b083', '#b99d6e', '#a4513c', '#3b332f'];
  const heart: P3 = [0, 0.01, 0];
  // Paving under it all, cut off at the corners where the stand is.
  const floor = [...standAt(0.001), [0.0745, -0.055], [0.0745, 0.055]] as const;
  k.solid(floor.slice(1).flatMap(([x, z], i) => [0.02, 0.0085, 0, floor[i]![0], 0.0085, floor[i]![1], x, 0.0085, z]).concat([0.02, 0.0085, 0, 0.0745, 0.0085, 0.055, floor[0]![0], 0.0085, floor[0]![1]]), '#cfc8ba');
  for (let i = 0; i < 8; i++) k.patch(-0.0385 + i * 0.013, -0.004, 0.013, 0.07, i % 2 ? '#5fa052' : '#53944a', 0.0105, 4);
  // The lines: round the edge, halfway, the middle circle, and the two boxes with their goals.
  const [y, cx, cz, hw, hd] = [0.0112, 0.007, -0.004, 0.049, 0.032];
  const line = (x: number, z: number, w: number, d: number) => k.box(x, y, z, w, 0.0006, d, '#ffffff');
  for (const s of [-1, 1]) {
    line(cx, cz + s * hd, hw * 2, 0.0008);
    line(cx + s * hw, cz, 0.0008, hd * 2);
    line(cx + s * (hw - 0.014), cz, 0.0008, 0.032);
    for (const e of [-1, 1]) line(cx + s * (hw - 0.007), cz + e * 0.016, 0.014, 0.0008);
    for (const e of [-1, 1]) k.box(cx + s * (hw + 0.0006), 0.0145, cz + e * 0.0045, 0.0009, 0.0066, 0.0009, '#ffffff');
    k.box(cx + s * (hw + 0.0006), 0.0181, cz, 0.0009, 0.0009, 0.0099, '#ffffff');
  }
  line(cx, cz, 0.0008, hd * 2);
  for (let i = 0; i < 16; i++) {
    const at = (j: number): P3 => [cx + Math.cos((j / 16) * Math.PI * 2) * 0.0095, y, cz + Math.sin((j / 16) * Math.PI * 2) * 0.0095];
    beam(k, at(i), at(i + 1), 0.0008, '#ffffff');
  }
  // The wall, in two courses of stone with piers.
  const stone = (x: number, z: number, w: number, d: number) => {
    k.box(x, 0.006, z, w, 0.012, d, SANDY);
    k.box(x, 0.0145, z, w * 0.999, 0.005, d * 0.999, SAND);
  };
  for (const s of [-1, 1]) stone(0.0145, s * 0.0565, 0.121, 0.0042);
  stone(0.0755, 0, 0.0042, 0.117);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(-0.044 + i * 0.0236, 0.0095, s * 0.0567, 0.006, 0.019, 0.0056, SANDY);
  // The open rows along one side, behind a pale blue wall, and the shorter ones along the other.
  for (let i = 0; i < 5; i++) {
    k.box(0.018, 0.007 + i * 0.0014, 0.0385 + i * 0.0032, 0.102, 0.014 + i * 0.0028, 0.0032, '#ddd5c6');
    k.box(0.018, 0.0146 + i * 0.0028, 0.039 + i * 0.0032, 0.101, 0.0012, 0.0014, '#c0705f');
  }
  k.box(0.018, 0.0075, 0.0361, 0.103, 0.015, 0.0012, '#c5d9e6');
  for (let i = 0; i < 2; i++) k.box(0.006, 0.0075 + i * 0.0015, -0.0445 - i * 0.004, 0.062, 0.013 + i * 0.003, 0.004, i ? '#e58fb0' : '#d9668f');
  k.box(0.006, 0.024, -0.0535, 0.018, 0.013, 0.006, '#5b6d79');
  k.box(0.006, 0.0312, -0.0535, 0.021, 0.0016, 0.009, '#e6e8e6');
  // The stand: its brick outside with a tiled edge, its seats going down to the grass, and its roof on iron posts.
  const [out, top] = [standAt(0), 0.0245];
  wall(k, out, 0, top, BRICK, heart);
  const cap = standAt(-0.0012);
  wall(k, cap, top - 0.001, top + 0.0018, TILE, heart);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [standAt(0.002 + i * 0.0045), standAt(0.002 + (i + 1) * 0.0045)];
    const h = 0.0225 - i * 0.0034;
    for (let j = 0; j < 3; j++) shell(k, quad([a[j]![0], h, a[j]![1]], [a[j + 1]![0], h, a[j + 1]![1]], [b[j + 1]![0], h, b[j + 1]![1]], [b[j]![0], h, b[j]![1]]), i % 2 ? '#c8bfae' : '#b8574a', [0, -1, 0]);
    // (Risers face the pitch, away from a point behind the stand.)
    for (let j = 0; j < 3; j++) wall(k, [b[j]!, b[j + 1]!], h - 0.0034, h, '#d8cfbd', [b[j]![0] * 3, 0, b[j]![1] * 3]);
  }
  const roof: [number, number][] = [[-0.004, 0.0365], [0.007, 0.0445], [0.021, 0.0385]];
  for (let r = 0; r < 2; r++) {
    const [[d0, y0], [d1, y1]] = [roof[r]!, roof[r + 1]!];
    const [a, b] = [standAt(d0), standAt(d1)];
    for (let j = 0; j < 3; j++) shell(k, quad([a[j]![0], y0, a[j]![1]], [a[j + 1]![0], y0, a[j + 1]![1]], [b[j + 1]![0], y1, b[j + 1]![1]], [b[j]![0], y1, b[j]![1]]), r ? '#7d4b3b' : '#6b3f32', [0, -1, 0]);
  }
  for (let j = 0; j < 3; j++) {
    const n = j === 1 ? 5 : 3;
    const [front, back, eave] = [standAt(0.0185), standAt(0.0008), standAt(0.0205)];
    for (let i = 0; i <= n; i++) {
      const on = (l: [number, number][]) => [l[j]![0] + ((l[j + 1]![0] - l[j]![0]) * i) / n, l[j]![1] + ((l[j + 1]![1] - l[j]![1]) * i) / n] as const;
      const [f, b, e] = [on(front), on(back), on(eave)];
      beam(k, [f[0], 0.0085, f[1]], [f[0], 0.0385, f[1]], 0.0012, IRON);
      beam(k, [b[0], top, b[1]], [b[0], 0.0375, b[1]], 0.0012, IRON);
      beam(k, [b[0], 0.0365, b[1]], [e[0], 0.0378, e[1]], 0.0009, IRON);
    }
    // Pale arches over the doors in its outside wall, and windows between them.
    const [a, b] = [standAt(-0.0004)[j]!, standAt(-0.0004)[j + 1]!];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const way = [(b[0] - a[0]) / len, (b[1] - a[1]) / len] as const;
    const off = (t: number, more: number): P3 => { const q = [standAt(-0.0004 - more)[j]!, standAt(-0.0004 - more)[j + 1]!]; return [q[0]![0] + (q[1]![0] - q[0]![0]) * t, 0, q[0]![1] + (q[1]![1] - q[0]![1]) * t]; };
    for (const t of j === 1 ? [0.18, 0.5, 0.82] : [0.5]) {
      arch(k, off(t, 0), way, 0.0088, 0.0165, '#efe5cd');
      arch(k, off(t, 0.0005), way, 0.0058, 0.0138, '#4a3b45');
    }
    for (const t of j === 1 ? [0.34, 0.66] : [0.2, 0.8]) { const [x, , z] = off(t, 0); k.solid(quad([x - way[0] * 0.0026, 0.009, z - way[1] * 0.0026], [x + way[0] * 0.0026, 0.009, z + way[1] * 0.0026], [x + way[0] * 0.0026, 0.0155, z + way[1] * 0.0026], [x - way[0] * 0.0026, 0.0155, z - way[1] * 0.0026]), '#4d6473'); }
  }
  k.box(-0.0722, 0.021, 0.0065, 0.004, 0.042, 0.005, BRICK);
  // Tall lights, and the team's pink over the wall.
  for (const x of [-0.022, 0.018, 0.058]) for (const s of [-1, 1]) {
    k.box(x, 0.036, s * 0.0545, 0.0018, 0.072, 0.0018, '#aab0b4');
    k.box(x, 0.073, s * 0.0545, 0.009, 0.0042, 0.0024, '#dfe5e8');
    k.lamp(x, 0.074, s * 0.0535, '#f4f8ff', 0.045);
  }
  for (const z of [-0.036, -0.012, 0.012, 0.036]) {
    beam(k, [0.0755, 0.016, z], [0.0755, 0.036, z], 0.001, '#e9e6dc');
    k.solid([0.0762, 0.036, z + 0.0004, 0.0762, 0.028, z + 0.0004, 0.0875, 0.032, z + 0.0004], z > 0 === Math.abs(z) > 0.02 ? '#f27fae' : '#9fd0ea');
  }
}

// ------------------------------------------------------------ buildings from the skyline list that are drawn in full

/** For these the size is what was made room for: `w` along x, `d` along z, `h` high. */
type Look = (k: Kit, panes: Kit, w: number, d: number, h: number) => void;

/** A long feed mill of pale orange brick: arches below, windows above, a dark flat roof, and a black canopy over its door. The front is at -z. */
const drawMill: Look = (k, panes, w, d, h) => {
  const [BRICK, TRIM, ROOF] = ['#cf9a68', '#e2b88a', '#474d55'];
  const [r, b] = [w / 2, d / 2];
  const part = (x0: number, x1: number, z0: number, z1: number, top: number) => {
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    k.box(x, top / 2, z, x1 - x0, top, z1 - z0, BRICK);
    k.box(x, top - 0.0012, z, x1 - x0 + 0.0016, 0.0024, z1 - z0 + 0.0016, TRIM);
    k.box(x, 0.0205, z, x1 - x0 + 0.001, 0.0011, z1 - z0 + 0.001, TRIM);
    k.box(x, top + 0.0002, z, x1 - x0 - 0.0026, 0.0008, z1 - z0 - 0.0026, ROOF);
  };
  /** Its windows on a wall that faces out along z. */
  const lights = (x0: number, x1: number, z: number, n: number, out: number) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
      arch(k, [x, 0.0035, z + out * 0.0004], [1, 0], 0.0064, 0.0138, TRIM);
      arch(panes, [x, 0.0042, z + out * 0.0008], [1, 0], 0.0047, 0.0122, PANE);
      arch(panes, [x, 0.0232, z + out * 0.0005], [1, 0], 0.0036, 0.0088, PANE);
    }
  };
  const low = h * 0.88;
  part(-r + 0.03, r - 0.012, -b + 0.0075, b - 0.012, low);
  part(-r, -r + 0.034, -b + 0.002, b, low * 0.985);
  part(0.0005, 0.0195, -b + 0.0025, 0, h);
  part(r - 0.0185, r, -b + 0.0045, b - 0.006, h * 0.95);
  part(0.012, r - 0.022, b - 0.013, b, h * 0.62);
  lights(-r + 0.001, -r + 0.033, -b + 0.002, 4, -1);
  lights(-r + 0.0465, 0, -b + 0.0075, 2, -1);
  lights(0.0015, 0.0185, -b + 0.0025, 2, -1);
  lights(0.02, r - 0.019, -b + 0.0075, 3, -1);
  lights(r - 0.018, r - 0.0005, -b + 0.0045, 2, -1);
  lights(-r + 0.001, -r + 0.033, b, 4, 1);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = -b + 0.0125 + i * 0.0105;
    if (s > 0 && z > b - 0.01) continue;
    arch(panes, [s * (r + 0.0006), 0.0042, z], [0, 1], 0.0047, 0.0122, PANE);
    arch(panes, [s * (r + 0.0006), 0.0232, z], [0, 1], 0.0036, 0.0085, PANE);
  }
  // The way in.
  const [dx, dz] = [-r + 0.0395, -b + 0.0075];
  panes.box(dx, 0.0105, dz - 0.0006, 0.009, 0.013, 0.0008, PANE);
  k.box(dx, 0.0178, dz - 0.0045, 0.014, 0.0014, 0.009, '#2b2e33');
  for (const s of [-1, 1]) beam(k, [dx + s * 0.0062, 0.0178, dz - 0.0084], [dx + s * 0.0062, 0.003, dz - 0.0084], 0.0008, '#2b2e33');
  for (let i = 0; i < 3; i++) k.box(dx, 0.0036 - i * 0.0011, dz - 0.005 - i * 0.0028, 0.0125, 0.0024, 0.0098 - i * 0.002, '#d6d0c4');
  k.lamp(dx, 0.013, dz - 0.007, '#ffd9a0', 0.03);
  // What stands on the roof, and a patio in the notch at the back.
  for (const [x, z] of [[-0.044, -0.008], [-0.036, 0.012], [-0.016, 0.002], [-0.004, 0.008], [0.026, -0.006], [0.034, 0.006]] as const) k.box(x, low + 0.0022, z, 0.0055, 0.0034, 0.0038, '#d5dadb');
  for (const x of [-0.008, 0.028]) panes.box(x, low + 0.0016, -0.0075, 0.01, 0.0024, 0.004, PANE);
  k.patch(-0.006, b - 0.0055, 0.03, 0.012, '#d3cbb9', 0.0085, 4);
  for (const x of [-0.015, -0.006, 0.003]) { beam(k, [x, 0.008, b - 0.0055], [x, 0.0175, b - 0.0055], 0.0007, '#e9e6dc'); k.drum(x, 0.0165, b - 0.0055, 0.0004, 0.0044, 0.0028, '#e8c77a', 8); }
  for (const [x, z] of [[-0.022, -0.036], [0.009, -0.0365], [0.03, -0.035], [0.05, -0.036]] as const) {
    k.drum(x, 0.004, z, 0.0009, 0.0012, 0.008, '#6b5138', 5);
    k.ball(x, 0.0195, z, 0.0062, '#4f8f49', [0.8, 1.4, 0.8]);
  }
};

/** The same kit, with its middle somewhere else. */
const shift = (k: Kit, dx: number, dz: number): Kit => ({
  block: (x, z, ...rest) => k.block(x + dx, z + dz, ...rest),
  box: (x, y, z, ...rest) => k.box(x + dx, y, z + dz, ...rest),
  drum: (x, y, z, ...rest) => k.drum(x + dx, y, z + dz, ...rest),
  ball: (x, y, z, ...rest) => k.ball(x + dx, y, z + dz, ...rest),
  patch: (x, z, ...rest) => k.patch(x + dx, z + dz, ...rest),
  gable: (x, y, z, ...rest) => k.gable(x + dx, y, z + dz, ...rest),
  solid: (t, color) => k.solid(t.map((v, i) => v + [dx, 0, dz][i % 3]!), color),
  lamp: (x, y, z, ...rest) => k.lamp(x + dx, y, z + dz, ...rest),
});

/** Where the shopping street's sign stands, by the pond at the corner of the lot: out along x, and to the right. */
export const MALL_SIGN = { x: 0.0085, z: 0.0085, y: 0.0165, w: 0.036, h: 0.015 };

/**
 * All of Hilldale: the street of shops at one end; at the other a car park with the sign at its corner and a big red
 * bullseye behind it; and past those the hotel and the apartment towers, which are what you see from afar. x is north.
 */
const drawOpenMall: Look = (k, panes, w, d, h) => {
  const [r, b] = [w / 2, d / 2];
  const TAR = '#8b8f93';
  const [long, deep] = [w * 0.66, d * 0.7];
  drawShops(shift(k, -r + long / 2, -b + deep / 2), shift(panes, -r + long / 2, -b + deep / 2), long, deep, h);
  /** Tarmac with rows of parked cars, and a tree at the end of each. */
  const lot = (x0: number, x1: number, z0: number, z1: number, rows: number) => {
    k.patch((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, TAR, 0.0088, 4);
    const CARS = ['#f4f4f0', '#3b4650', '#b8bec2', '#a83232', '#4f7396', '#d9d2c4', '#22262a'];
    for (let i = 0; i < rows; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / rows;
      const n = Math.floor((z1 - z0 - 0.014) / 0.0066);
      for (let j = 0; j < n; j++) {
        if ((i * 7 + j * 5) % 6 === 0) continue;
        const z = z0 + 0.0105 + j * 0.0066;
        const color = CARS[(i * 3 + j * 4) % 7]!;
        k.box(x, 0.0115, z, 0.0092, 0.0032, 0.0042, color);
        k.box(x - 0.0006, 0.0139, z, 0.005, 0.0022, 0.0036, '#6d7d8a');
      }
      for (const z of [z0 + 0.0038, z1 - 0.0038]) { k.drum(x, 0.0125, z, 0.0006, 0.0008, 0.0075, '#6b5138', 5); k.ball(x, 0.0195, z, 0.0047, i % 2 ? '#4f8f49' : '#5fa153'); }
    }
  };
  /** A tower with windows all round, `n` along x and `m` along z. */
  const tower = (x: number, z: number, tw: number, td: number, y0: number, y1: number, n: number, m: number, floors: number, color: string, warm?: string) => {
    k.box(x, (y0 + y1) / 2, z, tw, y1 - y0, td, color);
    k.box(x, y1 + 0.0004, z, tw + 0.001, 0.0016, td + 0.001, '#d8dadb');
    const [fx, fz, fy] = [tw / n, td / m, (y1 - y0 - 0.003) / floors];
    for (const s of [-1, 1]) {
      if (warm) {
        for (let i = 0; i < n; i++) k.box(x + (i - (n - 1) / 2) * fx + fx * 0.32, (y0 + y1) / 2, z + s * (td / 2 + 0.0001), fx * 0.16, y1 - y0 - 0.004, 0.0009, warm);
        for (let i = 0; i < m; i++) k.box(x + s * (tw / 2 + 0.0001), (y0 + y1) / 2, z + (i - (m - 1) / 2) * fz + fz * 0.32, 0.0009, y1 - y0 - 0.004, fz * 0.16, warm);
      }
      for (let f = 0; f < floors; f++) {
        const y = y0 + 0.0008 + fy * (f + 0.5);
        for (let i = 0; i < n; i++) panes.box(x + (i - (n - 1) / 2) * fx - (warm ? fx * 0.08 : 0), y, z + s * (td / 2 + 0.0002), fx * 0.56, fy * 0.56, 0.001, PANE);
        for (let i = 0; i < m; i++) panes.box(x + s * (tw / 2 + 0.0002), y, z + (i - (m - 1) / 2) * fz - (warm ? fz * 0.08 : 0), 0.001, fy * 0.56, fz * 0.56, PANE);
      }
    }
  };
  // The car park at the corner, its low pale wall, the pond in front, and the sign (its lettering is hung in scene.ts).
  const [px, pz] = [-r + long + 0.014, -b + 0.083];
  lot(px, r - 0.026, -b + 0.004, pz, 4);
  k.patch(r - 0.0095, -b + 0.045, 0.017, 0.058, '#7fb7cf', 0.0092, 18);
  k.box(r - 0.0215, 0.011, -b + 0.047, 0.0024, 0.009, 0.066, '#c7d1d8');
  const [sx, sz] = [r - MALL_SIGN.x, -b + MALL_SIGN.z];
  k.box(sx - 0.0014, MALL_SIGN.y - 0.004, sz + 0.0014, MALL_SIGN.w * 0.94, MALL_SIGN.y * 1.2, 0.0022, '#c7d1d8', Math.PI / 4);
  for (let i = 0; i < 5; i++) { const t = (i - 2) * 0.006; k.ball(sx + 0.0042 + t, 0.0095, sz - 0.0042 + t, 0.0028, i % 2 ? '#8fb65a' : '#6fa153', [1, 0.8, 1]); }
  // The big store, brick below and tan above, with its bullseye toward the cars.
  const [tz0, tz1, tx0, tx1] = [pz + 0.012, pz + 0.112, px + 0.006, r - 0.012];
  const [tx, tz, tw, td] = [(tx0 + tx1) / 2, (tz0 + tz1) / 2, tx1 - tx0, tz1 - tz0];
  k.box(tx, h * 0.52, tz, tw, h * 1.04, td, '#dcc39c');
  k.box(tx, h * 0.24, tz, tw + 0.0014, h * 0.48, td + 0.0014, '#9a4f3f');
  k.box(tx, h * 1.045, tz, tw + 0.0012, 0.0016, td + 0.0012, '#f1ede2');
  for (const [x, z] of [[-0.2, -0.2], [-0.2, 0.2], [0.2, -0.2], [0.2, 0.2]] as const) k.box(tx + tw * x, h * 1.05 + 0.001, tz + td * z, tw * 0.28, 0.0018, td * 0.26, '#5c7a94');
  k.box(tx - tw * 0.18, h * 0.3, tz0 - 0.001, tw * 0.3, h * 0.6, 0.0036, '#dcc39c');
  panes.box(tx - tw * 0.18, h * 0.17, tz0 - 0.0031, tw * 0.24, h * 0.3, 0.0009, PANE);
  const disc = (rad: number, out: number, color: string) => k.solid(Array.from({ length: 18 }, (_, i) => {
    const at = (j: number): P3 => { const a = (j / 18) * Math.PI * 2; return [tx - tw * 0.18 + Math.cos(a) * rad, h * 0.79 + Math.sin(a) * rad, tz0 - 0.0006 - out]; };
    return [tx - tw * 0.18, h * 0.79, tz0 - 0.0006 - out, ...at(i), ...at(i + 1)];
  }).flat(), color);
  disc(0.0066, 0, '#cc1f2f');
  disc(0.0044, 0.0003, '#ffffff');
  disc(0.0022, 0.0006, '#cc1f2f');
  // Past the store, apartments: brick up to the third floor, glass and grey above, and a glazed top set back under a flat roof.
  const flats = (x: number, z: number, fw: number, fd: number, top: number, n: number, m: number) => {
    tower(x, z, fw, fd, 0, top * 0.36, n, m, 3, '#c0764c');
    tower(x, z, fw - 0.0035, fd - 0.0035, top * 0.36 + 0.0012, top * 0.88, n, m, 5, '#a9b6bf');
    for (const s of [-1, 1]) for (const e of [-1, 1]) k.box(x + s * (fw / 2 - 0.003), top * 0.62, z + e * (fd / 2 - 0.003), 0.0058, top * 0.52, 0.0058, '#8d9aa4');
    panes.box(x, top * 0.88 + 0.0058, z, fw - 0.013, 0.0092, fd - 0.013, PANE);
    k.box(x, top * 0.88 + 0.0112, z, fw - 0.004, 0.0018, fd - 0.004, '#e4e8ea');
  };
  const west = tz1 + 0.012;
  flats(tx + 0.006, west + 0.021, tw - 0.022, 0.04, 0.094, 7, 4);
  // The hotel: a tall pale slab, the biggest thing for a mile, side on to the street behind the store.
  const hx = tx0 - 0.03;
  const [hz0, hz1] = [-b + deep + 0.018, b - 0.004];
  tower(hx, (hz0 + hz1) / 2, 0.027, hz1 - hz0, 0, 0.112, 3, 9, 11, '#c2c9d2', '#dcc88e');
  k.box(hx, 0.115, (hz0 + hz1) / 2 + 0.008, 0.015, 0.005, 0.022, '#a9b2bc');
  k.box(hx, 0.066, hz0 - 0.0004, 0.003, 0.086, 0.0022, '#4a545e');
  k.box(hx - 0.017, 0.0125, (hz0 + hz1) / 2, 0.012, 0.0018, 0.02, '#4a545e');
  // And another tower of flats, a low row round a green, and the rest of the parking behind the shops.
  flats(hx - 0.052, b - 0.022, 0.04, 0.036, 0.08, 5, 4);
  tower(hx - 0.05, hz0 + 0.014, 0.046, 0.02, 0, 0.036, 6, 3, 3, '#b5674a');
  for (const [x, z] of [[-0.03, 0.036], [-0.045, 0.041], [-0.06, 0.036]] as const) { k.drum(hx + x, 0.004, hz0 + z, 0.0009, 0.0012, 0.008, '#6b5138', 5); k.ball(hx + x, 0.0165, hz0 + z, 0.0066, '#4f8f49'); }
  lot(-r + 0.006, hx - 0.082, hz0 - 0.006, b - 0.012, 4);
};

/** An open-air street of white shopfronts with black awnings, planters and strings of lights. The street runs along x; the big block is on its left. */
const drawShops: Look = (k, panes, w, d, h) => {
  const [r, b] = [w / 2, d / 2];
  const [near, far] = [b * 0.12, -b * 0.2]; // where its two rows of fronts stand
  const FRONTS = ['#fbf9f3', '#f1ede2', '#e4e6e6', '#fbf9f3', '#d9a874', '#f5f1e8', '#cfd4d6', '#a8553f'];
  k.patch(0, (near + far) / 2, w + 0.01, near - far + 0.004, '#d8cfc0', 0.0088, 4);
  k.patch(0, (near + far) / 2, w, 0.007, '#bfae98', 0.0098, 4);
  const row = (z: number, side: number, deep: number, n: number, gap: number, first: number) => {
    const wide = w / n;
    for (let i = 0; i < n; i++) {
      if (i === gap) continue;
      const x = -r + (i + 0.5) * wide;
      const tall = h * (0.78 + ((i * 5 + first) % 4) * 0.13);
      const color = FRONTS[(i + first) % FRONTS.length]!;
      const step = ((i + first) % 3) * 0.0012;
      const face = z + side * step;
      k.box(x, tall / 2, face + (side * deep) / 2, wide - 0.0008, tall, deep, color);
      k.box(x, tall + 0.0004, face + (side * deep) / 2, wide + 0.0006, 0.0018, deep + 0.0016, '#c9c4b8');
      panes.box(x, 0.0085, face - side * 0.0005, wide * 0.8, 0.0125, 0.0008, PANE);
      for (const u of [-0.4, -0.13, 0.13, 0.4]) k.box(x + u * wide, 0.0085, face - side * 0.0009, 0.0009, 0.0135, 0.0009, '#f4f2ea');
      k.box(x, tall * 0.79, face - side * 0.0005, wide * 0.34, 0.0024, 0.001, ['#3b3f45', '#c79a3e', '#7a8794'][(i + first) % 3]!);
      if ((i + first) % 2) k.solid(quad([x - wide * 0.4, 0.0185, face - side * 0.001], [x + wide * 0.4, 0.0185, face - side * 0.001], [x + wide * 0.4, 0.0145, face - side * 0.0062], [x - wide * 0.4, 0.0145, face - side * 0.0062]), '#2b2e33');
      else k.box(x, 0.0168, face - side * 0.0026, wide * 0.84, 0.0012, 0.005, '#f4f2ea');
    }
  };
  row(near, 1, b * 0.24, 8, 5, 0);
  row(far, -1, b * 0.24, 8, 3, 3);
  // Behind them: the big store, and across a lane the parking deck with flats along it.
  const back = near + b * 0.24 + 0.002;
  k.box(-r * 0.42, h * 0.39, (back + b) / 2, r * 1.1, h * 0.78, b - back, '#e2d8c4');
  k.box(-r * 0.42, h * 0.79, (back + b) / 2, r * 1.06, 0.0016, b - back - 0.004, '#b9b3a7');
  k.box(r * 0.52, h * 0.5, (back + b) / 2 - 0.004, r * 0.74, h, b - back - 0.008, '#d3bfa2');
  k.box(r * 0.52, h * 1.01, (back + b) / 2 - 0.004, r * 0.7, 0.0016, b - back - 0.012, '#b07c60');
  for (const [x, z] of [[-0.6, 0.4], [-0.3, 0.7], [-0.05, 0.35]] as const) k.box(r * x, h * 0.79 + 0.003, back + (b - back) * z, 0.009, 0.005, 0.007, '#d5dadb');
  for (const [x, z] of [[0.35, 0.3], [0.7, 0.6]] as const) k.box(r * x, h + 0.003, back + (b - back) * z, 0.009, 0.005, 0.007, '#d5dadb');
  const deck = -b * 0.78;
  for (const s of [-1, 1]) {
    const [x, z, tall] = [s * r * 0.5, -b * 0.93, h * 1.2];
    k.box(x, tall / 2, z, r * 0.9, tall, b * 0.14, s > 0 ? '#c9a889' : '#a8553f');
    k.box(x, tall, z, r * 0.92, 0.0018, b * 0.16, '#d8d2c4');
    for (let f = 0; f < 3; f++) for (let i = 0; i < 9; i++) for (const e of [-1, 1]) panes.box(x + ((i - 4) * r * 0.9) / 9.4, 0.0085 + f * 0.0125, z + e * (b * 0.07 + 0.0002), 0.0068, 0.0062, 0.0009, PANE);
    for (let i = 0; i < 3; i++) k.box(s * r * 0.5, 0.004 + i * 0.0085, deck + b * 0.045, r * 0.86, 0.0036, b * 0.2, '#cfcbc0');
    k.box(s * r * 0.5, 0.0115, deck + b * 0.045, r * 0.82, 0.021, b * 0.17, '#8d8f8e');
  }
  // Down the middle: planters, small trees, and the lights strung over.
  for (let i = 0; i < 9; i++) {
    const x = -r + ((i + 0.5) * w) / 9;
    const mid = (near + far) / 2;
    const z = mid + (i % 2 ? 0.0052 : -0.0052);
    k.box(x, 0.011, z, 0.0066, 0.0048, 0.0046, '#a59885');
    k.ball(x, 0.0142, z, 0.0031, ['#d8488c', '#8a5cc2', '#e0567a'][i % 3]!, [1.1, 0.6, 0.8]);
    if (i % 2) { k.drum(x, 0.012, z, 0.0006, 0.0008, 0.009, '#6b5138', 5); k.ball(x, 0.0232, z, 0.0044, '#5fa153'); }
    const [a, c]: [P3, P3] = [[x, 0.0268, near + 0.001], [x + w / 18, 0.0268, far - 0.001]];
    const sag = mix(a, c, 0.5);
    const low: P3 = [sag[0], 0.0232, sag[2]];
    beam(k, a, low, 0.0005, '#5a544c');
    beam(k, low, c, 0.0005, '#5a544c');
    for (const p of [mix(a, low, 0.5), low, mix(low, c, 0.5)]) { k.ball(p[0], p[1] - 0.0007, p[2], 0.0009, '#fff3cf'); k.lamp(p[0], p[1], p[2], '#ffdf9a', 0.014); }
  }
};

/**
 * A lakeside hotel in two parts, with a terrace between them: the old cream tower, a glass room under a white brim on its
 * roof; and the new one with a round glass end. The lake is at +z.
 */
const drawLakeHotel: Look = (k, panes, w, d, h) => {
  const [CREAM, PALE, NEW] = ['#ecdcb4', '#f8f1de', '#e2cf9f'];
  const [r, b] = [w / 2, d / 2];
  /** Rows of windows on one wall. `flat` when it faces along z. */
  const rows = (flat: boolean, at: number, from: number, to: number, n: number, y0: number, y1: number, floors: number, wide: number) => {
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const u = from + ((to - from) * (i + 0.5)) / n;
      const y = y0 + ((y1 - y0) * (f + 0.5)) / floors;
      const tall = ((y1 - y0) / floors) * 0.5;
      if (flat) panes.box(u, y, at, wide, tall, 0.001, PANE); else panes.box(at, y, u, 0.001, tall, wide, PANE);
    }
  };
  // The old tower, end-on to the water.
  const [ox, ow, oh] = [-r + 0.0185, 0.034, h * 0.8];
  k.box(ox, oh / 2, 0, ow, oh, d - 0.004, CREAM);
  for (const s of [-1, 1]) {
    const z = s * (b - 0.002);
    rows(true, z + s * 0.0003, ox - ow / 2 + 0.001, ox + ow / 2 - 0.001, 4, 0.016, oh - 0.002, 7, 0.0056);
    rows(false, ox + s * (ow / 2 + 0.0003), -b + 0.004, b - 0.004, 6, 0.016, oh - 0.002, 7, 0.0052);
    for (let f = 0; f < 8; f++) k.box(ox, 0.0155 + ((oh - 0.018) * f) / 7, 0, ow + 0.0012, 0.0008, d - 0.0028, PALE);
  }
  k.box(ox, oh + 0.0006, 0, ow - 0.003, 0.0014, d - 0.007, '#b7ab94');
  panes.box(ox, oh + 0.0045, 0.004, ow - 0.012, 0.0075, d * 0.56, PANE);
  k.drum(ox, oh + 0.0085, b * 0.42, ow * 0.52, ow * 0.52, 0.0022, '#ffffff', 18);
  k.box(ox, oh + 0.0094, -0.001, ow * 0.86, 0.0018, d * 0.56, '#ffffff');
  // A glazed ground floor toward the lake, with a brim, and red umbrellas on the boards outside.
  panes.box(ox, 0.0085, b + 0.0012, ow + 0.002, 0.011, 0.0064, PANE);
  k.box(ox, 0.0148, b + 0.002, ow + 0.006, 0.0018, 0.011, '#ffffff');
  // The new one, and its round end.
  const [nx, nw] = [r - 0.0265, 0.034];
  k.box(nx, h * 0.45, -0.005, nw, h * 0.9, d - 0.016, NEW);
  k.box(nx, h * 0.475, -0.009, nw - 0.009, h * 0.95, d - 0.03, NEW);
  k.box(nx, h * 0.952, -0.009, nw - 0.0115, 0.0012, d - 0.0325, '#b7ab94');
  for (const s of [-1, 1]) rows(false, nx + s * (nw / 2 + 0.0003), -b + 0.0045, b - 0.0145, 5, 0.03, h * 0.88, 6, 0.0052);
  rows(true, -b + 0.0027, nx - nw / 2 + 0.001, nx + nw / 2 - 0.001, 4, 0.004, h * 0.88, 8, 0.0056);
  const [cz, cr] = [b - 0.0135, 0.0132];
  panes.drum(nx, 0.03, cz, cr, cr, h * 0.92 - 0.03, PANE, 18);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; const [x, z] = [nx + Math.cos(a) * cr, cz + Math.sin(a) * cr]; beam(k, [x, 0.03, z], [x, h * 0.92, z], 0.0009, NEW); }
  for (let f = 0; f <= 6; f++) k.drum(nx, 0.03 + ((h * 0.92 - 0.03) * f) / 6, cz, cr + 0.0009, cr + 0.0009, f === 6 ? 0.0035 : 0.0018, NEW, 18);
  // The long low part on the shore; its roof is the terrace, level with the street behind.
  const [x0, x1, deck] = [ox + ow / 2 + 0.004, r, 0.03];
  k.box((x0 + x1) / 2, deck / 2, b - 0.012, x1 - x0, deck, 0.024, CREAM);
  k.box((x0 + x1) / 2, deck / 2 - 0.0008, -0.013, x1 - x0, deck - 0.0016, d - 0.026, '#d3cbb9');
  k.box((x0 + x1) / 2, deck + 0.0004, b - 0.012, x1 - x0 + 0.002, 0.0018, 0.026, PALE);
  k.box((x0 + x1) / 2, deck + 0.0026, b - 0.0002, x1 - x0, 0.0026, 0.0009, PALE);
  rows(true, b + 0.0004, x0 + 0.001, x1 - 0.001, 11, 0.002, deck - 0.0025, 3, 0.0044);
  rows(false, r + 0.0004, b - 0.023, b - 0.001, 3, 0.002, deck - 0.0025, 3, 0.0044);
  for (let i = 0; i < 4; i++) {
    const x = x0 + 0.006 + i * 0.0105;
    const z = b - 0.007;
    beam(k, [x, deck, z], [x, deck + 0.0095, z], 0.0007, '#e9e6dc');
    k.drum(x, deck + 0.0078, z, 0.0004, 0.0046, 0.0028, i % 2 ? '#c5050c' : '#ffffff', 8);
    k.ball(x, deck + 0.0034, -0.012, 0.0048, i % 2 ? '#4f8f49' : '#5fa153');
  }
  k.lamp((x0 + nx) / 2 - 0.004, deck + 0.01, 0.006, '#ffe2a8', 0.045);
  k.lamp(ox, 0.012, b + 0.008, '#ffe2a8', 0.04);
};

/** Those buildings, by the look the city gives them. */
export const LOOKS: Record<'mill' | 'openmall' | 'lakehotel', Look> = { mill: drawMill, openmall: drawOpenMall, lakehotel: drawLakeHotel };

// ------------------------------------------------------------ the airport's terminal

export const TERMINAL = 0.05;

/** A terminal on its real outline (a closed ring of east and north): banded brick, long glass, broad flat eaves, and a bridge to each parked plane. */
export function drawTerminal(k: Kit, panes: Kit, ring: number[], gates: { from: [number, number]; to: [number, number] }[]) {
  const pts = Array.from({ length: ring.length / 2 }, (_, i) => [ring[i * 2]!, ring[i * 2 + 1]!] as const);
  const round = pts.reduce((s, [x, z], i) => { const [u, v] = pts[(i + 1) % pts.length]!; return s + x * v - u * z; }, 0) > 0 ? 1 : -1;
  const [BRICK, BAND, WHITE] = ['#dcbd95', '#b98f66', '#f1f2ee'];
  pts.forEach(([ax, az], i) => {
    const [bx, bz] = pts[(i + 1) % pts.length]!;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.001) return;
    const [ux, uz] = [(bx - ax) / len, (bz - az) / len];
    const [nx, nz] = [uz * round, -ux * round]; // straight out of this wall
    const inside: P3 = [(ax + bx) / 2 - nx, 0, (az + bz) / 2 - nz];
    for (let c = 0; c < 7; c++) wall(k, [[ax, az], [bx, bz]], (TERMINAL * c) / 7, (TERMINAL * (c + 1)) / 7, c % 2 ? BAND : BRICK, inside);
    const turn = Math.atan2(bz - az, bx - ax);
    k.box((ax + bx) / 2 + nx * 0.002, TERMINAL + 0.0008, (az + bz) / 2 + nz * 0.002, len + 0.008, 0.0034, 0.013, WHITE, turn);
    if (len < 0.018) return;
    // Glass between two piers of brick, with its bars.
    const at = (u: number, out: number): readonly [number, number] => [ax + ux * u + nx * out, az + uz * u + nz * out];
    const edge = Math.min(0.012, len * 0.16);
    wall(panes, [at(edge, 0.0008), at(len - edge, 0.0008)], 0.013, 0.0425, PANE, inside);
    const bars = Math.max(2, Math.round((len - edge * 2) / 0.0085));
    for (let j = 0; j <= bars; j++) { const [x, z] = at(edge + ((len - edge * 2) * j) / bars, 0.001); beam(k, [x, 0.013, z], [x, 0.0425, z], 0.0011, WHITE); }
    wall(k, [at(edge, 0.0014), at(len - edge, 0.0014)], 0.0275, 0.0288, WHITE, inside);
    // On the town's side, the doors at the kerb under a long canopy.
    if (nx > -0.8 || len < 0.05) return;
    const [cx, cz] = at(len / 2, 0.009);
    wall(panes, [at(edge, 0.001), at(len - edge, 0.001)], 0.001, 0.0105, PANE, inside);
    k.box(cx, 0.0122, cz, len * 0.92, 0.0018, 0.019, WHITE, turn);
    for (let j = 0; j <= 5; j++) { const [x, z] = at(len * (0.08 + 0.168 * j), 0.0165); k.box(x, 0.006, z, 0.0016, 0.012, 0.0016, '#b9bfc2'); k.lamp(x, 0.0105, z, '#fff1d0', 0.03); }
  });
  for (const { from: [ax, az], to: [bx, bz] } of gates) {
    const [px, pz] = [ax + (bx - ax) * 0.62, az + (bz - az) * 0.62];
    k.box((ax + px) / 2, 0.026, (az + pz) / 2, Math.hypot(px - ax, pz - az), 0.0085, 0.0085, '#d5dadb', Math.atan2(pz - az, px - ax));
    k.box(px, 0.0255, pz, 0.0125, 0.011, 0.0125, '#a9b2b6', Math.atan2(pz - az, px - ax));
    k.box(px, 0.01, pz, 0.003, 0.02, 0.003, '#7d868a');
  }
}
