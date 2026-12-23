// The land beyond the lawns: farm fields in contour strips, prairies that go to gold, marshes with water standing in
// the reeds, and the hills to the west where the flat country ends.

import * as THREE from 'three';
import type { CityShape } from '../core/types';

/** Tall grass and reeds by month. */
const PRAIRIE: Record<number, string> = { 1: '#b8a273', 2: '#b3a075', 3: '#a99a6b', 4: '#8f9f58', 5: '#83a453', 6: '#8fa354', 7: '#a6a455', 8: '#b9a552', 9: '#cda046', 10: '#c98f45', 11: '#bf9a5e', 12: '#b8a273' };
const MARSH: Record<number, string> = { 1: '#a89a78', 2: '#a4987a', 3: '#9c9670', 4: '#8a9a5c', 5: '#6f9a56', 6: '#5f9152', 7: '#649250', 8: '#7d9650', 9: '#a09a52', 10: '#b08e4e', 11: '#ab9260', 12: '#a89a78' };

/** How high the hills stand here: 0 on the flat. */
export function hillAt(shape: CityShape, east: number, north: number): number {
  let y = 0;
  for (const h of shape.hills ?? []) {
    const d = Math.hypot(east - h.east, north - h.north) / h.radius;
    if (d < 1) y = Math.max(y, h.height * (0.5 + 0.5 * Math.cos(d * Math.PI)));
  }
  return y;
}

/** The prairie or marsh here, if any; `reach` is how much of its radius counts. */
export const groundAt = (shape: CityShape, east: number, north: number, reach = 1) =>
  shape.grounds?.find((g) => Math.hypot(east - g.east, north - g.north) < g.radius * reach);

export function createLand(shape: CityShape, country: (east: number, north: number) => boolean, dry: (east: number, north: number) => boolean, rand: () => number, thrifty: boolean) {
  // A map of what grows where, for the land's shader: farmland in red, prairie in green, marsh in blue.
  const N = thrifty ? 224 : 320;
  const SPAN = 30;
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const east = ((i + 0.5) / N - 0.5) * SPAN;
      const north = -((j + 0.5) / N - 0.5) * SPAN;
      if (country(east, north)) data[(j * N + i) * 4] = 255;
    }
  }
  const map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const grounds = shape.grounds ?? [];
  const uniforms = {
    farmland: { value: map }, farmSpan: { value: SPAN },
    wilds: { value: grounds.length ? grounds.map((g) => new THREE.Vector4(g.east, -g.north, g.radius, g.kind === 'marsh' ? 1 : 0)) : [new THREE.Vector4(0, 0, 0, 0)] },
    prairieTint: { value: new THREE.Color() }, marshTint: { value: new THREE.Color() }, pool: { value: new THREE.Color('#5b93ad') },
  };
  /** For the land's fragment shader, before the snow: `at` is where, in miles. It may use snowNoise and snowHash. */
  const head = `uniform sampler2D farmland; uniform float farmSpan; uniform vec4 wilds[${Math.max(1, grounds.length)}]; uniform vec3 prairieTint; uniform vec3 marshTint; uniform vec3 pool;
  vec3 dressLand(vec3 c, vec2 at){
    float far = smoothstep(0.35, 0.65, texture2D(farmland, at / farmSpan + 0.5).r) * step(max(abs(at.x), abs(at.y)), farmSpan * 0.49);
    if (far > 0.0) {
      // Contour strips: crop, hay, crop, following a slope. Each field has its own; some are left whole.
      vec2 lot = floor(at / vec2(1.6, 0.8));
      float h = snowHash(lot);
      if (h > 0.34) {
        vec2 mid = (lot + 0.5) * vec2(1.6, 0.8);
        float a = snowHash(lot + 7.3) * 6.2832;
        vec2 from = at - mid - vec2(cos(a), sin(a)) * (0.7 + h);
        float s = length(from * vec2(1.0, 1.25)) + 0.05 * sin(atan(from.y, from.x) * 9.0 + h * 40.0);
        float band = sin(s * 6.2832 / 0.17);
        float wide = fwidth(s);
        float show = far * (1.0 - smoothstep(0.03, 0.1, wide));
        c *= mix(vec3(1.0), mix(vec3(0.84, 0.97, 0.8), vec3(1.2, 1.12, 0.78), smoothstep(-0.25, 0.25, band)), show * 0.75);
      }
    }
    for (int i = 0; i < ${Math.max(1, grounds.length)}; i++) {
      vec4 w = wilds[i];
      float d = distance(at, w.xy) / max(w.z, 0.001);
      if (d > 1.3 || w.z == 0.0) continue;
      float rag = snowNoise(at * 14.0) * 0.5 + snowNoise(at * 37.0) * 0.3;
      float in1 = 1.0 - smoothstep(0.62, 0.98, d + (rag - 0.4) * 0.6);
      float blade = 0.86 + 0.28 * snowNoise(at * vec2(150.0, 95.0));
      vec3 grass = mix(prairieTint, marshTint, w.w) * blade * mix(vec3(1.0), vec3(1.12, 1.0, 0.8), snowNoise(at * 23.0) * 0.6);
      // Water stands in the low places of a marsh.
      float wet = w.w * smoothstep(0.6, 0.68, snowNoise(at * 16.0 + 3.0)) * (1.0 - smoothstep(0.5, 0.8, d));
      c = mix(c, mix(grass, pool, wet * 0.85), in1);
    }
    return c;
  }`;

  // The hills: a few rings of facets each, sunk a little so the edge is lost in the grass.
  let hills: THREE.BufferGeometry | null = null;
  if (shape.hills?.length) {
    const pos: number[] = [];
    const col: number[] = [];
    for (const h of shape.hills) {
      const RINGS = 7;
      const SIDES = 22;
      const grid = Array.from({ length: RINGS + 1 }, (_, r) => Array.from({ length: SIDES }, (_, s) => {
        const a = ((s + (r % 2) * 0.5) / SIDES) * Math.PI * 2;
        const d = (r / RINGS) * h.radius;
        const [e, n] = [h.east + Math.cos(a) * d, h.north + Math.sin(a) * d];
        const y = h.height * (0.5 + 0.5 * Math.cos((r / RINGS) * Math.PI));
        return [e, r === RINGS ? -0.02 : y * (r ? 0.9 + rand() * 0.2 : 1), -n] as const;
      }));
      for (let r = 0; r < RINGS; r++) {
        for (let s = 0; s < SIDES; s++) {
          const t = (s + 1) % SIDES;
          const [a, b, c, d] = [grid[r]![s]!, grid[r]![t]!, grid[r + 1]![s]!, grid[r + 1]![t]!];
          const faces = r % 2 ? [[a, c, d], [a, d, b]] : [[a, c, b], [b, c, d]];
          for (const f of faces) {
            if (r === 0 && f[0] === a && f[2] === b) continue; // the top is a point
            // Pasture low down, woods toward the top, as it is out there.
            const wood = r < 3 ? 0.62 + rand() * 0.14 : 0.9 + rand() * 0.16;
            for (const p of f) {
              pos.push(...p!);
              col.push(wood * 0.95, wood, wood * 0.9);
            }
          }
        }
      }
    }
    hills = new THREE.BufferGeometry();
    hills.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hills.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    hills.computeVertexNormals();
  }

  // Tufts: grass that stands up, thickest in the middle of each prairie and marsh.
  const spots: { x: number; z: number; s: number; marsh: boolean; roll: number }[] = [];
  for (const g of grounds) {
    const want = Math.round(g.radius ** 2 * (thrifty ? 900 : 1700));
    for (let i = 0; i < want; i++) {
      const d = Math.sqrt(rand()) * g.radius * 0.8;
      const a = rand() * Math.PI * 2;
      if (!dry(g.east + Math.cos(a) * d, g.north + Math.sin(a) * d)) continue;
      spots.push({ x: g.east + Math.cos(a) * d, z: -(g.north + Math.sin(a) * d), s: 0.7 + rand() * 0.8, marsh: g.kind === 'marsh', roll: rand() });
    }
  }
  const tuft = new THREE.ConeGeometry(0.0075, 0.024, 4).translate(0, 0.012, 0);
  const tuftMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
  const tufts = new THREE.InstancedMesh(tuft, tuftMat, Math.max(1, spots.length));
  const o = new THREE.Object3D();
  spots.forEach((t, i) => {
    o.position.set(t.x, 0, t.z);
    o.scale.set(t.s, t.s * (t.marsh ? 1.35 : 1), t.s);
    o.rotation.set(0, t.roll * 6, 0);
    o.updateMatrix();
    tufts.setMatrixAt(i, o.matrix);
  });
  tufts.count = spots.length;

  const tint = new THREE.Color();
  const white = new THREE.Color('#eef2f4');
  return {
    uniforms, head, hills, tufts, tuftMat,
    /** The month, and inches of snow: the grass turns with one and is bent under the other. */
    dress(month: number, inches: number) {
      uniforms.prairieTint.value.set(PRAIRIE[month] ?? PRAIRIE[7]!);
      uniforms.marshTint.value.set(MARSH[month] ?? MARSH[7]!);
      uniforms.pool.value.set(month >= 12 || month <= 2 ? '#c3d3da' : '#5b93ad');
      const flowers = month >= 6 && month <= 9 ? ['#e6c13c', '#b583b0', '#f0e6c8'] : [];
      spots.forEach((t, i) => {
        tint.set(t.marsh ? MARSH[month]! : PRAIRIE[month]!).multiplyScalar(0.92 + t.roll * 0.3);
        if (!t.marsh && t.roll < 0.24 && flowers.length) tint.set(flowers[Math.floor(t.roll * 100) % flowers.length]!);
        tufts.setColorAt(i, tint.lerp(white, 0.75 * (1 - Math.exp(-inches / 4))));
      });
      if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
      tufts.visible = spots.length > 0 && inches < 9;
    },
  };
}
