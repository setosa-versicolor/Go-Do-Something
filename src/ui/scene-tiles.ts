// The model in pieces. A whole county of houses drawn as one thing is quick to ask for and slow to draw: if any of it is
// in view, all of it is worked out, every frame, twice (once more for the shadows). So the big things are cut into
// neighbourhoods, and the ones the camera can't see are passed over. Nothing about them looks any different.

import * as THREE from 'three';

/** Splits the spots `at` (x, z, x, z, …) into groups of at most `most`, each group near together. */
export function neighbourhoods(at: ArrayLike<number>, most: number): number[][] {
  const out: number[][] = [];
  const split = (group: number[]) => {
    if (group.length <= most) {
      if (group.length) out.push(group);
      return;
    }
    const [lo, hi] = [[Infinity, Infinity], [-Infinity, -Infinity]];
    for (const i of group) for (const k of [0, 1]) {
      lo[k] = Math.min(lo[k]!, at[i * 2 + k]!);
      hi[k] = Math.max(hi[k]!, at[i * 2 + k]!);
    }
    const k = hi[0]! - lo[0]! > hi[1]! - lo[1]! ? 0 : 1;
    group.sort((a, b) => at[a * 2 + k]! - at[b * 2 + k]! || a - b);
    const half = group.length >> 1;
    split(group.slice(0, half));
    split(group.slice(half));
  };
  split(Array.from({ length: at.length >> 1 }, (_, i) => i));
  return out;
}

/** One drawing of many triangles (without an index), as several. */
export function cutMesh(mesh: THREE.Mesh, most: number): THREE.Mesh[] {
  const from = mesh.geometry.attributes;
  const p = from.position!;
  const at = new Float32Array((p.count / 3) * 2);
  for (let i = 0; i < p.count; i += 3) {
    at[(i / 3) * 2] = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    at[(i / 3) * 2 + 1] = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
  }
  return neighbourhoods(at, most).map((group) => {
    group.sort((a, b) => a - b); // in the order they were drawn in
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(from)) {
      const size = a.itemSize * 3;
      const to = new Float32Array(group.length * size);
      group.forEach((t, i) => { for (let k = 0; k < size; k++) to[i * size + k] = a.array[t * size + k]!; });
      g.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize));
    }
    return new THREE.Mesh(g, mesh.material);
  });
}

/** Many copies of one thing, as several smaller crowds. `whole` keeps the list: colour it, then call `recolour`. */
export class Crowd {
  readonly group = new THREE.Group();
  readonly tiles: THREE.InstancedMesh[] = [];
  private readonly who: number[][];

  constructor(private readonly whole: THREE.InstancedMesh, most: number) {
    const m = whole.instanceMatrix.array;
    const at = new Float32Array(whole.count * 2);
    for (let i = 0; i < whole.count; i++) [at[i * 2], at[i * 2 + 1]] = [m[i * 16 + 12]!, m[i * 16 + 14]!];
    this.who = neighbourhoods(at, most);
    for (const group of this.who) {
      const t = new THREE.InstancedMesh(whole.geometry, whole.material, group.length);
      group.forEach((from, i) => { for (let k = 0; k < 16; k++) t.instanceMatrix.array[i * 16 + k] = m[from * 16 + k]!; });
      if (whole.customDepthMaterial) t.customDepthMaterial = whole.customDepthMaterial;
      t.computeBoundingSphere();
      this.tiles.push(t);
      this.group.add(t);
    }
    this.recolour();
  }

  recolour() {
    const from = this.whole.instanceColor?.array;
    if (!from) return;
    this.tiles.forEach((t, n) => {
      t.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(t.count * 3), 3);
      const to = t.instanceColor.array;
      this.who[n]!.forEach((who, i) => { for (let k = 0; k < 3; k++) to[i * 3 + k] = from[who * 3 + k]!; });
      t.instanceColor.needsUpdate = true;
    });
  }
}
