// Small things to come across: local jokes and neighbours, none of them announced. Each belongs to a season or a state
// of the lake, and each does something small when tapped. There are no people among them, on purpose: the model leaves
// people out. (Lady Liberty is the crown and the torch, which is all the ice showed of her anyway.)

import * as THREE from 'three';
import type { CityShape } from '../core/types';
import { createKit, type Kit } from './scene-landmarks';

export interface SecretsContext {
  scene: THREE.Scene;
  shape: CityShape;
  mat: THREE.Material;
  rand: () => number;
  calm: boolean;
  /** How high the ground is here. */
  rise(east: number, north: number): number;
  /** Something to tap, with its name over it. Returns the thing that catches the tap. */
  touchable(name: string, east: number, north: number, radius: number, height: number, also?: () => void): THREE.Object3D;
}

export interface Secrets {
  set(input: { month: number; frozen: (east: number, north: number) => boolean; rough: boolean }): void;
  /** `splash` disturbs the water at a spot in the scene. */
  step(clock: number, dt: number, splash: (x: number, z: number, strength: number) => void): void;
}

const catches = (o: THREE.Object3D, on: boolean) => (on ? o.layers.set(0) : o.layers.disableAll());

function flamingo(k: Kit, x: number, y: number, z: number, way: number) {
  const pink = '#ff6f9c';
  k.box(x, y + 0.0045, z, 0.0009, 0.009, 0.0009, '#5a5f63');
  k.ball(x, y + 0.011, z, 0.0032, pink, [1.6, 0.95, 0.8]);
  k.box(x + way * 0.0047, y + 0.0148, z, 0.0013, 0.0085, 0.0013, pink);
  k.box(x + way * 0.0058, y + 0.0187, z, 0.0032, 0.0018, 0.0017, pink);
  k.box(x + way * 0.0078, y + 0.018, z, 0.0016, 0.0014, 0.0013, '#33302e');
}

function crane(k: Kit) {
  const grey = '#a7a9a4';
  for (const z of [-0.003, 0.003]) k.box(0, 0.013, z, 0.0014, 0.026, 0.0014, '#4a4a46');
  k.ball(-0.002, 0.031, 0, 0.0088, grey, [1.7, 0.85, 0.8]);
  k.ball(-0.0165, 0.029, 0, 0.005, '#8a8b84', [1.3, 1, 0.8]); // the bustle
  k.box(0.013, 0.045, 0, 0.0032, 0.028, 0.0032, grey);
  k.box(0.0155, 0.06, 0, 0.0085, 0.0048, 0.0044, '#c9cac4');
  k.box(0.0155, 0.0632, 0, 0.0062, 0.002, 0.004, '#c8322b');
  k.box(0.0235, 0.0592, 0, 0.0095, 0.0014, 0.0016, '#3f3f3b');
}

export function addSecrets(ctx: SecretsContext): Secrets {
  const { scene, mat, rand, calm } = ctx;
  const setters: Secrets['set'][] = [];
  const steps: Secrets['step'][] = [];

  for (const s of ctx.shape.secrets ?? []) {
    const turn = s.turn ?? 0;
    if (s.kind === 'flamingos') {
      const paint = createKit();
      for (let i = 0; i < 26; i++) {
        const [e, n] = [s.east + (rand() - 0.5) * 0.07, s.north + (rand() - 0.5) * 0.11];
        flamingo(paint.at(e, n, rand() * 6.3), 0, ctx.rise(e, n) - 0.001, 0, rand() < 0.5 ? 1 : -1);
      }
      const flock = paint.mesh(mat);
      if (flock) scene.add(flock);
      ctx.touchable(s.name, s.east, s.north, 0.055, 0.09);
    } else if (s.kind === 'cranes') {
      // A pair and this year's young one, in from April to November. Cranes dance, so a tap sets them dancing.
      const birds = [[0, 0, 1], [0.055, 0.02, 0.94], [0.02, -0.05, 0.7]].map(([x, z, size], i) => {
        const paint = createKit();
        crane(paint.at(0, 0));
        const m = paint.mesh(mat)!;
        m.position.set(s.east + x!, 0, -s.north + z!);
        m.scale.setScalar(size!);
        m.rotation.y = turn + i * 2.1;
        scene.add(m);
        return m;
      });
      let dance = 0;
      const hit = ctx.touchable(s.name, s.east + 0.02, s.north, 0.1, 0.1, () => { dance = 1; });
      setters.push(({ month }) => {
        const home = month >= 4 && month <= 11;
        for (const b of birds) b.visible = home;
        catches(hit, home);
      });
      steps.push((clock, dt) => {
        if (calm || !birds[0]!.visible) return;
        dance = Math.max(0, dance - dt * 0.28);
        birds.forEach((b, i) => {
          b.position.y = Math.abs(Math.sin(clock * 5.2 + i * 1.3)) * 0.035 * Math.min(1, dance * 3);
          b.rotation.y = turn + i * 2.1 + Math.sin(clock * 2.6 + i) * 0.9 * Math.min(1, dance * 3);
          // Otherwise they stoop now and then to see what's in the grass.
          b.rotation.z = dance > 0 ? 0 : -0.5 * Math.max(0, Math.sin(clock * 0.45 + i * 2.2) - 0.72) / 0.28;
        });
      });
    } else if (s.kind === 'liberty') {
      const paint = createKit();
      const k = paint.at(0, 0, turn);
      const green = '#7fb5a0';
      k.ball(0, 0.008, 0, 0.034, '#6fa592', [1, 0.72, 1.05]);
      k.drum(0, 0.018, 0, 0.037, 0.035, 0.012, green, 14);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i / 6) * Math.PI;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        // Each ray of the crown leans out from the band.
        k.solid([c * 0.034 - d * 0.004, 0.028, d * 0.034 + c * 0.004, c * 0.034 + d * 0.004, 0.028, d * 0.034 - c * 0.004, c * 0.062, 0.066, d * 0.062], green);
        k.solid([c * 0.029, 0.029, d * 0.029, c * 0.036 + d * 0.004, 0.028, d * 0.036 - c * 0.004, c * 0.062, 0.066, d * 0.062], '#6fa592');
      }
      k.drum(0.01, 0, 0.085, 0.0075, 0.0095, 0.055, green, 8);
      k.drum(0.01, 0.055, 0.085, 0.017, 0.008, 0.012, '#6fa592', 10);
      k.drum(0.01, 0.067, 0.085, 0.001, 0.012, 0.028, '#f2b93c', 7);
      const m = paint.mesh(mat);
      if (!m) continue;
      m.position.set(s.east, 0, -s.north);
      m.scale.setScalar(0.78);
      scene.add(m);
      const hit = ctx.touchable(s.name, s.east, s.north, 0.09, 0.1);
      setters.push(({ frozen }) => {
        m.visible = frozen(s.east, s.north);
        catches(hit, m.visible);
      });
    } else {
      // Three humps and a head, up for a look about once a minute while the lake is open and not too rough.
      const beast = new THREE.Group();
      const skin = '#3f8068';
      const paint = createKit();
      const k = paint.at(0, 0);
      const arch = (x: number, r: number) => {
        const N = 9;
        for (let i = 0; i < N; i++) {
          const a = (i / (N - 1)) * Math.PI;
          k.ball(x - Math.cos(a) * r, Math.sin(a) * r * 0.95 - 0.008, 0, 0.0125 * (r / 0.036), skin, [1.15, 1.15, 1]);
        }
        k.drum(x, r * 0.95, 0, 0, 0.008, 0.013, '#e0b24a', 4);
      };
      arch(-0.085, 0.024);
      arch(-0.015, 0.032);
      arch(0.066, 0.036);
      for (let i = 0; i < 7; i++) k.ball(0.138 + Math.sin(i * 0.5) * 0.008, i * 0.0125 - 0.006, 0, 0.0128 - i * 0.0005, skin, [1, 1.1, 1]);
      k.ball(0.156, 0.082, 0, 0.0145, skin, [1.6, 0.85, 1]);
      for (const z of [-0.008, 0.008]) {
        k.ball(0.152, 0.093, z, 0.0042, '#fbf8ec');
        k.ball(0.1552, 0.0938, z * 1.1, 0.002, '#20231f');
        k.box(0.142, 0.098, z * 0.7, 0.002, 0.01, 0.002, '#e0b24a');
      }
      const m = paint.mesh(mat)!;
      beast.add(m);
      beast.position.set(s.east, -0.14, -s.north);
      beast.rotation.y = turn;
      scene.add(beast);
      let open = true;
      let up = 0;
      let from = 14; // when it next comes up
      const STAY = 13;
      const hit = ctx.touchable(s.name, s.east, s.north, 0.17, 0.12, () => { from = Math.min(from, -STAY + 1.6); });
      setters.push(({ frozen, rough }) => { open = !rough && !frozen(s.east, s.north); });
      steps.push((clock, dt, splash) => {
        from -= dt;
        if (from < -STAY) from = 42 + rand() * 25;
        const want = open && (calm || from < 0) ? 1 : 0;
        const was = up;
        up = calm ? want : up + (want - up) * (1 - Math.exp(-dt * 1.6));
        beast.visible = up > 0.03;
        catches(hit, up > 0.4);
        if (!beast.visible) return;
        beast.position.y = -0.14 * (1 - up) + 0.012 + (calm ? 0 : Math.sin(clock * 1.7) * 0.004);
        beast.rotation.z = calm ? 0 : Math.sin(clock * 1.1) * 0.03;
        if (!calm && (was < 0.3 && up >= 0.3 || rand() < dt * 1.5)) splash(beast.position.x + Math.cos(turn) * 0.1, beast.position.z - Math.sin(turn) * 0.1, was < 0.3 ? 1.2 : 0.5);
      });
    }
  }
  return {
    set: (input) => { for (const f of setters) f(input); },
    step: (clock, dt, splash) => { for (const f of steps) f(clock, dt, splash); },
  };
}
