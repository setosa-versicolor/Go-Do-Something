// The day's key events on the model, each a small scene of its own kind, so you can tell from across town
// what's on: notes rise and dance over a concert, striped tents stand where there's a market, a Ferris wheel
// turns for a fair, balloons bob for something put on for children, searchlights cross over a show, a speech
// bubble talks over a reading, a pennant flies over something outdoors.
//
// They are toys, drawn far bigger than the buildings so they read from the opening view, and kept the same
// size on screen as the camera moves in. A ring on the ground marks the exact spot. Tapping finds the nearest
// one on screen, within a fingertip, so nobody has to hit something small on a map that won't hold still.

import * as THREE from 'three';
import type { Look } from '../core/key';

export interface Mark {
  /** Miles east and north of the city center. */
  east: number;
  north: number;
  look: Look;
  /** The ring on the ground. */
  color: string;
}

export interface MarksFrame {
  dt: number;
  clock: number;
  /** 0 by day … 1 at night. */
  glow: number;
  camera: THREE.Camera;
  /** World size of the toys: 1 from the opening view, less as the camera closes in, so they keep their size on screen. */
  size: number;
  shown: boolean;
}

export interface Marks {
  set(marks: Mark[]): void;
  /** The chosen one stands taller. */
  choose(index: number | null): void;
  tick(f: MarksFrame): void;
  /** The mark under a point on the page (client pixels), within a fingertip, or null. */
  pick(x: number, y: number, canvas: HTMLCanvasElement, camera: THREE.Camera): number | null;
  /** Just above a mark, for its name. */
  top(index: number): THREE.Vector3 | null;
  dispose(): void;
}

/** Where each toy is, from the ground up, at size 1: a tap is matched to that, not to the empty air above a tent. */
const EXTENT: Record<Look, [number, number]> = {
  music: [0.04, 0.55], market: [0, 0.2], fair: [0, 0.42], show: [0.1, 0.48], kids: [0.1, 0.5], talk: [0.2, 0.42], outdoors: [0, 0.45], other: [0.18, 0.42],
};
/** How near a tap must land, in CSS pixels. */
const REACH_PX = 30;
const DARK = 'rgba(18, 22, 30, 0.9)';
const NOTE_COLORS = ['#ff6fae', '#ffd23f', '#5fd4ff', '#ffffff', '#9dff8a'];
const BALLOON_COLORS = ['#ff4d5e', '#ffd23f', '#3d8fe0', '#ff8a3d', '#b46be0'];
const STRIPES = ['#d9483b', '#3d6fa8', '#3f8a5a', '#e0a020'];

const texture = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.lineJoin = 'round';
  x.lineCap = 'round';
  draw(x);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** A white shape with a dark edge: tinted by the sprite's colour, and legible on grass, water or sky. */
const outlined = (x: CanvasRenderingContext2D, path: Path2D, fill = '#ffffff', edge = 10) => {
  x.strokeStyle = DARK;
  x.lineWidth = edge;
  x.stroke(path);
  x.fillStyle = fill;
  x.fill(path);
};

function noteTexture(beamed: boolean) {
  return texture(128, 128, (x) => {
    const p = new Path2D();
    if (beamed) {
      p.ellipse(34, 98, 19, 14, -0.4, 0, Math.PI * 2);
      p.ellipse(94, 86, 19, 14, -0.4, 0, Math.PI * 2);
      p.rect(45, 30, 8, 66);
      p.rect(105, 18, 8, 66);
      p.moveTo(45, 28);
      p.lineTo(113, 14);
      p.lineTo(113, 32);
      p.lineTo(45, 46);
      p.closePath();
    } else {
      p.ellipse(50, 94, 22, 16, -0.4, 0, Math.PI * 2);
      p.rect(64, 20, 9, 74);
      p.moveTo(64, 20);
      p.bezierCurveTo(82, 38, 106, 46, 98, 82);
      p.bezierCurveTo(96, 62, 84, 54, 72, 52);
      p.closePath();
    }
    outlined(x, p);
  });
}

function masksTexture() {
  return texture(128, 128, (x) => {
    const face = (cx: number, cy: number, turn: number, fill: string, happy: boolean) => {
      x.save();
      x.translate(cx, cy);
      x.rotate(turn);
      const p = new Path2D();
      p.moveTo(-30, -34);
      p.quadraticCurveTo(0, -46, 30, -34);
      p.quadraticCurveTo(36, 12, 0, 40);
      p.quadraticCurveTo(-36, 12, -30, -34);
      p.closePath();
      outlined(x, p, fill, 8);
      x.fillStyle = DARK;
      for (const s of [-1, 1]) {
        x.beginPath();
        x.ellipse(s * 12, -10, 7, 5, s * (happy ? -0.35 : 0.35), 0, Math.PI * 2);
        x.fill();
      }
      x.beginPath();
      if (happy) x.arc(0, 4, 14, 0.15 * Math.PI, 0.85 * Math.PI);
      else x.arc(0, 28, 14, 1.15 * Math.PI, 1.85 * Math.PI);
      x.lineWidth = 6;
      x.strokeStyle = DARK;
      x.stroke();
      x.restore();
    };
    face(80, 58, 0.28, '#f0c33c', false);
    face(48, 68, -0.22, '#ffffff', true);
  });
}

/** A speech bubble with three dots, the `lit` one raised: three frames make it look like talking. */
function bubbleTexture(lit: number) {
  return texture(128, 112, (x) => {
    const p = new Path2D();
    p.roundRect(10, 10, 108, 68, 30);
    p.moveTo(38, 74);
    p.lineTo(28, 102);
    p.lineTo(62, 76);
    p.closePath();
    outlined(x, p);
    x.fillStyle = DARK;
    for (let i = 0; i < 3; i++) {
      x.beginPath();
      x.arc(40 + i * 24, i === lit ? 38 : 46, 8, 0, Math.PI * 2);
      x.fill();
    }
  });
}

function starTexture() {
  return texture(128, 128, (x) => {
    const p = new Path2D();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 22 : 54;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) p.moveTo(64 + r * Math.cos(a), 68 + r * Math.sin(a));
      else p.lineTo(64 + r * Math.cos(a), 68 + r * Math.sin(a));
    }
    p.closePath();
    outlined(x, p, '#ffd23f');
  });
}

/** Stripes running down from the peak of a tent: the cone's u runs round it. */
function stripeTexture(color: string) {
  const t = texture(64, 8, (x) => {
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#fbfaf5' : color;
      x.fillRect(i * 8, 0, 8, 8);
    }
  });
  t.magFilter = THREE.NearestFilter;
  return t;
}

interface Built {
  g: THREE.Group;
  /** Run each frame, with the mark's own seconds. */
  move(t: number, f: MarksFrame): void;
}

export function addMarks(scene: THREE.Scene, calm: boolean): Marks {
  const notes = [noteTexture(false), noteTexture(true)];
  const masks = masksTexture();
  const bubbles = [0, 1, 2].map(bubbleTexture);
  const star = starTexture();
  const stripes = STRIPES.map(stripeTexture);
  const shared = [...notes, masks, ...bubbles, star, ...stripes];

  const toy = (color: string) => new THREE.MeshLambertMaterial({ color, flatShading: true, fog: false, emissive: color, emissiveIntensity: 0 });
  /** Toys glow a little after dark, so they read like the lit windows do. */
  let lit: THREE.MeshLambertMaterial[] = [];
  const glowing = (m: THREE.MeshLambertMaterial) => {
    lit.push(m);
    return m;
  };
  const sprite = (map: THREE.Texture, color = '#ffffff') => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, fog: false, transparent: true, depthWrite: false }));
    s.renderOrder = 5;
    return s;
  };

  const build: Record<Look, (g: THREE.Group, seed: number) => Built['move']> = {
    music(g, seed) {
      const flock = Array.from({ length: 5 }, (_, i) => {
        const s = sprite(notes[i % 2]!, NOTE_COLORS[(i + seed) % NOTE_COLORS.length]);
        g.add(s);
        return s;
      });
      return (t) => {
        flock.forEach((s, i) => {
          // Each note rises, swaying, wiggling like it's dancing, and fades at the top; then another.
          const u = calm ? (i + 0.5) / flock.length : (t / 3.4 + i / flock.length) % 1;
          const hop = calm ? 0 : Math.abs(Math.sin(t * 5 + i * 1.3)) * 0.02;
          s.position.set(Math.sin(u * Math.PI * 2.4 + i * 2) * 0.08, 0.07 + u * 0.46 + hop, Math.cos(u * Math.PI * 1.7 + i) * 0.03);
          s.material.rotation = calm ? 0 : Math.sin(t * 4 + i * 1.7) * 0.45;
          const k = 0.15 * (0.75 + 0.25 * Math.sin(Math.PI * u));
          s.scale.set(k, k, 1);
          s.material.opacity = calm ? 1 : Math.min(1, Math.sin(Math.PI * u) * 2.2);
        });
      };
    },
    market(g, seed) {
      const spots: [number, number][] = [[-0.09, 0.03], [0.07, 0.06], [0.0, -0.08]];
      spots.forEach(([x, z], i) => {
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.1), toy('#efe9dc'));
        base.position.set(x, 0.0225, z);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.075, 4, 1), new THREE.MeshLambertMaterial({ map: stripes[(i + seed) % stripes.length], flatShading: true, fog: false }));
        roof.position.set(x, 0.045 + 0.0375, z);
        roof.rotation.y = Math.PI / 4;
        g.add(base, roof);
      });
      // A pennant on the middle tent, and shoppers going round.
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 3), glowing(toy('#ffd23f')));
      flag.rotation.z = -Math.PI / 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 4), toy('#5a4a3a'));
      pole.position.set(0, 0.16, -0.08);
      flag.position.set(0.03, 0.185, -0.08);
      g.add(pole, flag);
      const people = Array.from({ length: 7 }, (_, i) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), toy(['#2f4858', '#b6452c', '#3e6b4f', '#d9a441', '#6b4a6e'][i % 5]!));
        g.add(m);
        return m;
      });
      return (t) => {
        flag.scale.set(1, 1 + (calm ? 0 : Math.sin(t * 7) * 0.15), 1);
        flag.rotation.x = calm ? 0 : Math.sin(t * 5) * 0.4;
        people.forEach((m, i) => {
          const a = (calm ? 0 : t * 0.25) + (i / people.length) * Math.PI * 2;
          const r = 0.17 + Math.sin(i * 3.1) * 0.02;
          m.position.set(Math.cos(a) * r, 0.014 + (calm ? 0 : Math.abs(Math.sin(t * 6 + i)) * 0.006), Math.sin(a) * r);
        });
      };
    },
    fair(g, seed) {
      // A Ferris wheel, turned to face you, and a tent beside it.
      const face = new THREE.Group();
      const R = 0.17;
      const hub = 0.22;
      const steel = toy('#f4f1ea');
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.25, 0.008), steel);
        leg.position.set(s * 0.05, hub / 2, 0);
        leg.rotation.z = s * 0.22;
        face.add(leg);
      }
      const wheel = new THREE.Group();
      wheel.position.y = hub;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.007, 6, 36), glowing(toy('#ff5f8a')));
      wheel.add(rim);
      for (let i = 0; i < 8; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.004, R * 2, 0.004), steel);
        spoke.rotation.z = (i * Math.PI) / 8;
        wheel.add(spoke);
      }
      const bulbs = new THREE.MeshBasicMaterial({ color: '#fff2b0', fog: false });
      for (let i = 0; i < 16; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 4), bulbs);
        b.position.set(Math.cos((i * Math.PI) / 8) * R, Math.sin((i * Math.PI) / 8) * R, 0);
        wheel.add(b);
      }
      const cars = Array.from({ length: 8 }, (_, i) => {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.03), glowing(toy(BALLOON_COLORS[(i + seed) % BALLOON_COLORS.length]!)));
        face.add(c);
        return c;
      });
      face.add(wheel);
      g.add(face);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.09), toy('#efe9dc'));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.07, 4, 1), new THREE.MeshLambertMaterial({ map: stripes[0], flatShading: true, fog: false }));
      base.position.set(0.2, 0.02, 0.06);
      roof.position.set(0.2, 0.075, 0.06);
      roof.rotation.y = Math.PI / 4;
      g.add(base, roof);
      let turn = 0;
      const at = new THREE.Vector3();
      return (t, f) => {
        if (!calm) turn += f.dt * 0.45;
        wheel.rotation.z = turn;
        cars.forEach((c, i) => {
          const a = turn + (i * Math.PI) / 4;
          c.position.set(Math.cos(a) * R, hub + Math.sin(a) * R - 0.022, 0);
        });
        bulbs.color.set(f.glow > 0.3 && !calm && Math.floor(t * 3) % 2 ? '#ffd86b' : '#fff2b0');
        g.getWorldPosition(at);
        face.rotation.y = Math.atan2(f.camera.position.x - at.x, f.camera.position.z - at.z);
      };
    },
    show(g) {
      const mask = sprite(masks);
      mask.position.y = 0.36;
      mask.scale.set(0.22, 0.22, 1);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.25, 4), toy('#3a3a44'));
      pole.position.y = 0.125;
      const geo = new THREE.CylinderGeometry(0.03, 0.004, 0.8, 10, 1, true);
      geo.translate(0, 0.4, 0);
      const beams = [-1, 1].map(() => {
        const b = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#fff2cc', transparent: true, opacity: 0.1, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        g.add(b);
        return b;
      });
      g.add(pole, mask);
      return (t, f) => {
        mask.material.rotation = calm ? 0 : Math.sin(t * 1.3) * 0.16;
        mask.position.y = 0.36 + (calm ? 0 : Math.sin(t * 2) * 0.012);
        beams.forEach((b, i) => {
          const s = i ? 1 : -1;
          b.rotation.set(calm ? 0 : Math.sin(t * 0.6 + i) * 0.18, 0, s * (0.3 + (calm ? 0 : Math.sin(t * 0.8) * 0.25)));
          (b.material as THREE.MeshBasicMaterial).opacity = 0.03 + f.glow * 0.13;
        });
      };
    },
    kids(g, seed) {
      const spots: [number, number, number][] = [[-0.05, 0.36, 0.01], [0.045, 0.42, 0.02], [0.005, 0.31, -0.05]];
      const strings = new THREE.LineBasicMaterial({ color: '#f4f1ea', fog: false });
      const bunch = spots.map(([x, y, z], i) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 9), glowing(toy(BALLOON_COLORS[(i + seed) % BALLOON_COLORS.length]!)));
        b.scale.set(1, 1.18, 1);
        b.position.set(x, y, z);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(x, y - 0.06, z)]), strings);
        g.add(b, line);
        return { b, line, x, y, z };
      });
      return (t) => {
        for (const [i, k] of bunch.entries()) {
          const x = k.x + (calm ? 0 : Math.sin(t * 0.9 + i * 2) * 0.015);
          const y = k.y + (calm ? 0 : Math.sin(t * 1.6 + i) * 0.02);
          k.b.position.set(x, y, k.z);
          const pos = k.line.geometry.attributes.position as THREE.BufferAttribute;
          pos.setXYZ(1, x, y - 0.06, k.z);
          pos.needsUpdate = true;
        }
      };
    },
    talk(g) {
      const s = sprite(bubbles[0]!);
      s.scale.set(0.22, 0.19, 1);
      g.add(s);
      return (t) => {
        s.position.y = 0.32 + (calm ? 0 : Math.sin(t * 1.8) * 0.015);
        s.material.map = bubbles[calm ? 1 : Math.floor(t / 0.32) % 3]!;
      };
    },
    outdoors(g, seed) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.4, 5), toy('#5a4a3a'));
      pole.position.y = 0.2;
      const shape = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.16, -0.045, 0), new THREE.Vector3(0, -0.09, 0)]);
      shape.computeVertexNormals();
      const flag = new THREE.Mesh(shape, glowing(new THREE.MeshLambertMaterial({ color: STRIPES[(seed + 2) % STRIPES.length], side: THREE.DoubleSide, fog: false, emissive: STRIPES[(seed + 2) % STRIPES.length], emissiveIntensity: 0 })));
      flag.position.y = 0.4;
      g.add(pole, flag);
      return (t) => {
        flag.rotation.y = calm ? 0 : Math.sin(t * 3) * 0.35;
        flag.scale.set(1 + (calm ? 0 : Math.sin(t * 5.3) * 0.07), 1, 1);
      };
    },
    other(g) {
      const s = sprite(star);
      g.add(s);
      return (t) => {
        s.position.y = 0.3 + (calm ? 0 : Math.sin(t * 1.5) * 0.015);
        s.material.rotation = calm ? 0 : t * 0.7;
        const k = 0.2 * (1 + (calm ? 0 : Math.sin(t * 3) * 0.06));
        s.scale.set(k, k, 1);
      };
    },
  };

  interface Placed { g: THREE.Group; toy: THREE.Group; ring: THREE.Mesh; dot: THREE.Mesh; move: Built['move']; seed: number; look: Look }
  let placed: Placed[] = [];
  let chosen: number | null = null;
  const ringGeo = new THREE.RingGeometry(0.05, 0.068, 28);
  const dotGeo = new THREE.CircleGeometry(0.03, 18);

  const clear = () => {
    for (const p of placed) {
      scene.remove(p.g);
      p.g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && m.geometry !== ringGeo && m.geometry !== dotGeo) m.geometry.dispose();
        const mat = m.material as THREE.Material | undefined;
        mat?.dispose();
      });
    }
    placed = [];
    lit = [];
  };

  const tmp = new THREE.Vector3();
  const low = new THREE.Vector3();
  const high = new THREE.Vector3();

  return {
    set(marks) {
      clear();
      chosen = null;
      placed = marks.map((m, i) => {
        const g = new THREE.Group();
        g.position.set(m.east, 0, -m.north);
        const ringMat = new THREE.MeshBasicMaterial({ color: m.color, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.02;
        const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: m.color, fog: false }));
        dot.rotation.x = -Math.PI / 2;
        dot.position.y = 0.021;
        const holder = new THREE.Group();
        holder.scale.setScalar(calm ? 1 : 0.001); // grows in
        const move = build[m.look](holder, i);
        g.add(ring, dot, holder);
        scene.add(g);
        return { g, toy: holder, ring, dot, move, seed: i * 1.37, look: m.look };
      });
    },
    choose(index) {
      chosen = index;
    },
    tick(f) {
      for (const l of lit) l.emissiveIntensity = 0.12 + f.glow * 0.5;
      placed.forEach((p, i) => {
        p.g.visible = f.shown;
        if (!f.shown) return;
        const k = f.size * (chosen === i ? 1.35 : 1);
        const cur = p.toy.scale.x;
        const next = cur + (k - cur) * Math.min(1, f.dt * 8);
        p.toy.scale.setScalar(calm ? k : next);
        p.dot.scale.setScalar(f.size);
        const phase = ((f.clock * 0.8 + i * 0.3) % 1);
        const pulse = f.size * (1 + phase * 1.6);
        p.ring.scale.set(pulse, pulse, pulse);
        (p.ring.material as THREE.MeshBasicMaterial).opacity = calm ? 0.8 : (1 - phase) * 0.85;
        p.move(f.clock + p.seed, f);
      });
    },
    pick(x, y, canvas, camera) {
      const box = canvas.getBoundingClientRect();
      const screen = (v: THREE.Vector3) => {
        v.project(camera);
        return { x: box.left + ((v.x + 1) / 2) * box.width, y: box.top + ((1 - v.y) / 2) * box.height, front: v.z < 1 };
      };
      let best: number | null = null;
      let bestGap = REACH_PX;
      placed.forEach((p, i) => {
        if (!p.g.visible) return;
        // The mark is a column from the foot of its toy to the top: the nearest point on that, on screen.
        const [from, to] = EXTENT[p.look];
        const a = screen(low.copy(p.g.position).setY(from * p.toy.scale.y));
        const b = screen(high.copy(p.g.position).setY(to * p.toy.scale.y));
        if (!a.front || !b.front) return;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / Math.max(1, dx * dx + dy * dy)));
        const gap = Math.hypot(x - (a.x + u * dx), y - (a.y + u * dy));
        if (gap < bestGap) {
          bestGap = gap;
          best = i;
        }
      });
      return best;
    },
    top(index) {
      const p = placed[index];
      if (!p) return null;
      return tmp.copy(p.g.position).setY(EXTENT[p.look][1] * p.toy.scale.y + 0.12);
    },
    dispose() {
      clear();
      ringGeo.dispose();
      dotGeo.dispose();
      for (const t of shared) t.dispose();
    },
  };
}
