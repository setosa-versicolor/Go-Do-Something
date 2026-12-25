import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Crowd, cutMesh, neighbourhoods } from '../src/ui/scene-tiles';

const dice = (() => { let n = 7; return () => ((n = (n * 16807) % 2147483647) / 2147483647); })();

describe('the model in pieces', () => {
  it('puts every spot in one group, none too big, each near together', () => {
    const at = Array.from({ length: 2000 }, () => dice() * 10);
    const groups = neighbourhoods(at, 40);
    expect(groups.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 1000 }, (_, i) => i));
    for (const g of groups) {
      expect(g.length).toBeLessThanOrEqual(40);
      for (const k of [0, 1]) {
        const v = g.map((i) => at[i * 2 + k]!);
        expect(Math.max(...v) - Math.min(...v)).toBeLessThan(5);
      }
    }
    expect(neighbourhoods([], 40)).toEqual([]);
    expect(neighbourhoods(new Array(200).fill(1), 40).flat()).toHaveLength(100); // all on one spot
  });

  it('cuts a mesh without losing or changing a triangle', () => {
    const n = 300;
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'color']) g.setAttribute(name, new THREE.Float32BufferAttribute(Array.from({ length: n * 9 }, dice), 3));
    const says = (m: THREE.Mesh) => {
      const [p, c] = [m.geometry.attributes.position!.array, m.geometry.attributes.color!.array];
      return Array.from({ length: p.length / 9 }, (_, t) => [...p.slice(t * 9, t * 9 + 9), ...c.slice(t * 9, t * 9 + 9)].join());
    };
    const whole = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
    const parts = cutMesh(whole, 40);
    expect(parts.length).toBeGreaterThan(5);
    expect(parts.flatMap(says).sort()).toEqual(says(whole).sort());
  });

  it('keeps each one of a crowd where it stands, and its own colour when they change', () => {
    const whole = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 500);
    whole.count = 400; // (room was made for more than came)
    const m = new THREE.Matrix4();
    for (let i = 0; i < 400; i++) whole.setMatrixAt(i, m.makeTranslation(dice() * 9, i, dice() * 9));
    const paint = (k: number) => { for (let i = 0; i < 400; i++) whole.setColorAt(i, new THREE.Color(i / 400, k, 0)); };
    paint(0.25);
    const crowd = new Crowd(whole, 50);
    for (const k of [0.25, 0.75]) {
      paint(k);
      crowd.recolour();
      const seen = new Set<number>();
      for (const t of crowd.tiles) for (let i = 0; i < t.count; i++) {
        t.getMatrixAt(i, m);
        const who = m.elements[13]!;
        seen.add(who);
        const c = new THREE.Color();
        t.getColorAt(i, c);
        expect(c.r).toBeCloseTo(who / 400, 5);
        expect(c.g).toBeCloseTo(k, 5);
      }
      expect(seen.size).toBe(400);
    }
  });
});
