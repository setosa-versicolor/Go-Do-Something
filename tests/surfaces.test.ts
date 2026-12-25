import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { shape } from '../src/cities/madison';
import { drawArena, drawBascom, drawTerminal, drawWing, LOOKS } from '../src/ui/scene-civic';
import { addSites, createKit, type Kit } from '../src/ui/scene-landmarks';
import { addMainStreets, planMain } from '../src/ui/scene-main';
import { addPromenade } from '../src/ui/scene-street';

// Two surfaces in exactly the same place flicker: which of them is in front is down to rounding, and changes as the
// camera moves. This finds any that a person could see.

type V = [number, number, number];
interface Face { p: [V, V, V]; n: V; d: number; color: string; lo: V; hi: V }

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function face(a: V, b: V, c: V, color: string): Face | null {
  const n = cross(sub(b, a), sub(c, a));
  const l = Math.hypot(...n);
  if (l < 1e-9) return null;
  const u = n.map((x) => x / l) as V;
  return { p: [a, b, c], n: u, d: dot(u, a), color, lo: [0, 1, 2].map((i) => Math.min(a[i]!, b[i]!, c[i]!)) as V, hi: [0, 1, 2].map((i) => Math.max(a[i]!, b[i]!, c[i]!)) as V };
}

/** Where two triangles in one plane overlap: how much, and the middle of it. */
function overlap(a: Face, b: Face): { area: number; at: V } | null {
  const drop = [0, 1, 2].reduce((m, i) => (Math.abs(a.n[i]!) > Math.abs(a.n[m]!) ? i : m), 0);
  const [i, j] = [0, 1, 2].filter((k) => k !== drop) as [number, number];
  let poly = a.p.map((q) => [q[i]!, q[j]!] as const);
  const clip = b.p.map((q) => [q[i]!, q[j]!] as const);
  const turn = Math.sign((clip[1]![0] - clip[0]![0]) * (clip[2]![1] - clip[0]![1]) - (clip[1]![1] - clip[0]![1]) * (clip[2]![0] - clip[0]![0]));
  for (let e = 0; e < 3 && poly.length; e++) {
    const [s, t] = [clip[e]!, clip[(e + 1) % 3]!];
    const side = (q: readonly [number, number]) => turn * ((t[0] - s[0]) * (q[1] - s[1]) - (t[1] - s[1]) * (q[0] - s[0]));
    const next: (readonly [number, number])[] = [];
    poly.forEach((q, k) => {
      const r = poly[(k + 1) % poly.length]!;
      const [x, y] = [side(q), side(r)];
      if (x >= 0) next.push(q);
      if (x * y < 0) next.push([q[0] + ((r[0] - q[0]) * x) / (x - y), q[1] + ((r[1] - q[1]) * x) / (x - y)]);
    });
    poly = next;
  }
  if (poly.length < 3) return null;
  let area = 0;
  poly.forEach((q, k) => { const r = poly[(k + 1) % poly.length]!; area += q[0] * r[1] - r[0] * q[1]; });
  const at: V = [0, 0, 0];
  at[i] = poly.reduce((s, q) => s + q[0], 0) / poly.length;
  at[j] = poly.reduce((s, q) => s + q[1], 0) / poly.length;
  at[drop] = (a.d - a.n[i]! * at[i]! - a.n[j]! * at[j]!) / a.n[drop]!;
  return { area: Math.abs(area) / 2 / Math.abs(a.n[drop]!), at };
}

const hits = (o: V, dir: V, f: Face) => {
  const along = dot(dir, f.n);
  if (Math.abs(along) < 1e-9) return false;
  const t = (f.d - dot(o, f.n)) / along;
  if (t <= 0) return false;
  const q: V = [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t];
  const s = [0, 1, 2].map((k) => dot(cross(sub(f.p[(k + 1) % 3]!, f.p[k]!), sub(q, f.p[k]!)), f.n));
  return s.every((x) => x >= 0) || s.every((x) => x <= 0);
};

/** Everything drawn, as triangles in the scene, and the pairs of a different colour that lie in one plane in plain view. */
function fights(draw: (add: (o: THREE.Object3D) => void, block: (...a: [number, number, number, number, number, number, string, number, boolean, boolean]) => void) => void) {
  const faces: Face[] = [];
  const push = (a: V, b: V, c: V, color: string) => { const f = face(a, b, c, color); if (f) faces.push(f); };
  draw((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.attributes.color) return;
    const [p, c] = [o.geometry.attributes.position!, o.geometry.attributes.color];
    const kit = o.uuid;
    for (let i = 0; i < p.count; i += 3) push(...[0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V) as [V, V, V], `${kit} ${new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString()}`);
  }, (east, north, w, d, h, turn, color, y0, _plain, roofed) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (x: number, z: number, y: number): V => [east + x * c - z * s, y, -(north + x * s + z * c)];
    const r = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as const;
    r.forEach(([x, z], i) => {
      const [u, v] = r[(i + 1) % 4]!;
      push(at(x, z, y0), at(u, v, y0), at(u, v, y0 + h), `wall ${color}`);
      push(at(x, z, y0), at(u, v, y0 + h), at(x, z, y0 + h), `wall ${color}`);
    });
    if (roofed) for (const [i, j] of [[1, 2], [2, 3]] as const) push(at(...r[0], y0 + h), at(...r[i]!, y0 + h), at(...r[j]!, y0 + h), `roof ${color}`);
  });
  const CELL = 0.05;
  const cells = new Map<string, number[]>();
  const over = (f: Face, to: (key: string) => void) => {
    for (let x = Math.floor(f.lo[0] / CELL); x <= Math.floor(f.hi[0] / CELL); x++) for (let z = Math.floor(f.lo[2] / CELL); z <= Math.floor(f.hi[2] / CELL); z++) to(`${x},${z}`);
  };
  faces.forEach((f, i) => over(f, (key) => { const c = cells.get(key); if (c) c.push(i); else cells.set(key, [i]); }));
  const seen = new Set<string>();
  const found: { at: V; colors: string[]; area: number }[] = [];
  for (const list of cells.values()) {
    for (const [k, i] of list.entries()) {
      const a = faces[i]!;
      for (const j of list.slice(k + 1)) {
        const b = faces[j]!;
        if (a.color === b.color || Math.abs(dot(a.n, b.n)) < 0.99999 || b.p.some((q) => Math.abs(dot(a.n, q) - a.d) > 5e-5)) continue;
        if ([0, 1, 2].some((x) => a.lo[x]! > b.hi[x]! + 1e-6 || b.lo[x]! > a.hi[x]! + 1e-6) || seen.has(`${i} ${j}`)) continue;
        seen.add(`${i} ${j}`);
        const o = overlap(a, b);
        if (!o || o.area < 2e-6 || o.at[1] < 0.001) continue;
        // In plain view if, a step off the surface, there is a way out to the open sky.
        const near = new Set<number>();
        const box = face([o.at[0] - 0.1, 0, o.at[2] - 0.1], [o.at[0] + 0.1, 0, o.at[2] - 0.1], [o.at[0] + 0.1, 0, o.at[2] + 0.1], '')!;
        over(box, (key) => cells.get(key)?.forEach((n) => near.add(n)));
        const open = [-1, 1].some((way) => {
          const from = o.at.map((x, n) => x + a.n[n]! * way * 3e-4) as V;
          return [[0, 0], [0.5, 0.2], [-0.4, 0.5], [0.1, -0.6]].some(([u, v]) => {
            const dir: V = [a.n[0] * way + u! * 0.5, Math.max(0, a.n[1] * way) + 0.7, a.n[2] * way + v! * 0.5];
            for (const n of near) if (hits(from, dir, faces[n]!)) return false;
            return true;
          });
        });
        if (open) found.push({ at: o.at, colors: [a.color, b.color].map((c) => c.split(' ').slice(-1)[0]!), area: o.area });
      }
    }
  }
  return { faces: faces.length, found };
}

const say = (list: ReturnType<typeof fights>['found']) => [...new Set(list.map((f) => `east ${f.at[0].toFixed(3)} north ${(-f.at[2]).toFixed(3)} up ${f.at[1].toFixed(3)}: ${f.colors.join(' on ')}`))];

describe('the model has no two surfaces in one place', () => {
  /** Draws a street with a pretend canvas for its signs, and dice of its own. */
  const drawn = (draw: (scene: THREE.Scene, block: Parameters<Parameters<typeof fights>[0]>[1], rand: () => number) => void) => {
    const pen = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 10 }) : () => undefined), set: () => true });
    const before = globalThis.document;
    globalThis.document = { createElement: () => ({ getContext: () => pen, width: 0, height: 0, style: {} }) } as unknown as Document;
    let n = 7;
    const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const r = fights((add, block) => draw({ add: (...o: THREE.Object3D[]) => o.forEach(add) } as unknown as THREE.Scene, block, rand));
    globalThis.document = before;
    return r;
  };
  it('along State Street', () => {
    // The street lies at 0.0225. A wall that starts lower has its doors and shop windows buried behind it (all but the
    // library, which is on the green, and the Red Gym and the chapel, on the grass).
    const low = new Set<string>();
    const r = drawn((scene, into, rand) => {
      const block: typeof into = (e, n, w, d, h, turn, color, y0 = 0, ...rest) => {
        if (y0 < 0.0224) low.add(color);
        into(e, n, w, d, h, turn, color, y0, ...rest);
      };
      addPromenade({ scene, walk: shape.promenade!, mat: new THREE.MeshBasicMaterial(), town: { block, lamp: () => undefined }, rand, lit: [], free: () => true });
    });
    expect([...low].sort()).toEqual(['#b04a3c', '#d9d0bc', '#dccba8']);
    expect(r.faces).toBeGreaterThan(1000);
    expect(say(r.found)).toEqual([]);
  });
  it.each(shape.mainStreets!.map((m) => [m.name, m] as const))('along %s', (_name, m) => {
    let lowest = Infinity;
    const r = drawn((scene, block, rand) => {
      const plans = [planMain(m, shape.roads.map((x) => x.slice(1)), () => true, rand)];
      // The road lies at 0.02: a wall that starts lower has its doors and shop windows buried.
      const above: typeof block = (e, n, w, d, h, turn, color, y0 = 0, ...rest) => {
        lowest = Math.min(lowest, y0);
        block(e, n, w, d, h, turn, color, y0, ...rest);
      };
      addMainStreets({ scene, plans, mat: new THREE.MeshBasicMaterial(), town: { block: above, lamp: () => undefined }, rand, lit: [] });
    });
    expect(lowest).toBeGreaterThan(0.02);
    expect(r.faces).toBeGreaterThan(1000);
    expect(say(r.found)).toEqual([]);
  });
  it('at the smaller landmarks and on the campus', () => {
    const r = fights((add, block) => { const m = addSites(shape.landmarks, new THREE.MeshBasicMaterial(), { block, lamp: () => undefined }); if (m) add(m); });
    expect(r.faces).toBeGreaterThan(5000);
    expect(say(r.found)).toEqual([]);
  });
  it('on the buildings that are drawn in full', () => {
    const one = (draw: (k: Kit, panes: Kit) => void) => {
      const r = fights((add) => {
        const [k, panes] = [createKit(), createKit()];
        draw(k.at(0, 0), panes.at(0, 0));
        // (Glass is painted white and coloured by what it is made of, so here it only has to be a colour of its own.)
        for (const m of [k.mesh(new THREE.MeshBasicMaterial()), panes.mesh(new THREE.MeshBasicMaterial())]) if (m) add(m);
      });
      expect(r.faces).toBeGreaterThan(400);
      return say(r.found);
    };
    const looks = shape.buildings!.filter((b) => b.look);
    expect(looks).toHaveLength(3);
    for (const b of looks) expect(one((k, panes) => LOOKS[b.look!](k, panes, b.w * 1.15, b.d * 1.15, b.h * 0.9)), b.name).toEqual([]);
    expect(one(drawArena), 'the Kohl Center').toEqual([]);
    expect(one(drawBascom), 'Bascom Hall').toEqual([]);
    expect(one((k, panes) => drawWing(k, panes, panes)), 'the Capitol').toEqual([]);
    expect(one((k, panes) => drawTerminal(k, panes, shape.airfield!.terminals[0]!, [])), 'the airport').toEqual([]);
  });
});
