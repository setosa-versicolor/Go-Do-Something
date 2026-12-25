// The diorama: a small low-poly city under the real sky. The city center sits
// at the origin; one unit is one mile, +x is east, -z is north, so a place's
// latitude and longitude drop straight onto the model. The shorelines, roads
// and landmarks come from the city's shape file; nothing here knows Madison.
//
// Everything here is decoration except three things that talk back to the app:
// tapping a beacon (a pick), tapping the balloon ("surprise me"), and the
// first interaction (to retire the hint). Loaded lazily; if WebGL isn't there
// the page simply keeps its painted sky.

import * as THREE from 'three';
import { createDrift, createFish, type Drift } from './scene-ice';
import { edgeDistance } from '../core/geo';
import type { CityShape, FlyScene, Landmark } from '../core/types';
import { Crowd, cutMesh } from './scene-tiles';
import { createBridge, drawTrack, railTop, trackBeside, type Bridge } from './scene-bridge';
import { createLand, groundAt, hillAt } from './scene-land';
import { addSecrets } from './scene-secrets';
import { addMainStreets, besideMain, FLOOR, HEIGHT, planMain } from './scene-main';
import { drawArena, drawBascom, drawColiseumGlass, drawExhibitionGlass, drawMeetingGlass, drawTerminal, drawWing, EXHIBITION, HILL, KOHL, LOOKS, MALL_SIGN, riseAt, TERMINAL } from './scene-civic';
import { addPromenade, alongStreet, drawnAt, hang, onStreet, SHOPS, STANDS, stopAt, TALL } from './scene-street';
import { HALL_TALL } from './scene-campus';
import { addSites, createKit, SITES, type Kit } from './scene-landmarks';
import { airliner, drawFlowers, drawGlass, drawGold, drawMoored, drawStadium, drawTerrace, drawUnion, sloop } from './scene-marquee';
import { addLife } from './scene-life';
import { addMarks } from './scene-events';
import type { Look as EventLook, Sport } from '../core/key';
import { createRipples, RING_SPEED, type Dab } from './scene-water';

export interface SkyInput {
  time: number;
  sunrise: number;
  sunset: number;
  /** 0 clear … 1 pouring. */
  wet: number;
  /** 0 clear … 1 thick fog. */
  fog: number;
  snowing: boolean;
  /** Thunder and lightning. */
  storm: boolean;
  /** Snow on the ground, inches. */
  snowIn: number;
  /** The lakes under ice, by name (src/core/lakes.ts). Each freezes on its own; the rivers once every lake has. */
  frozen: readonly string[];
  /** 1-12, for the color of the trees. */
  month: number;
  // Everything below is optional: the small details that follow the real day. See scene-life.ts.
  /** Steady wind, mph, and the compass bearing it blows from (270 = out of the west). */
  windMph?: number;
  windFrom?: number;
  /** Air temperature: chimneys smoke at freezing and below. */
  tempF?: number;
  /** 0 … 1: how much of a show the forecast gives tonight's sunset. */
  sunsetGlow?: number;
  /** 0 new … 0.5 full … 1 new. */
  moonPhase?: number;
  /** The northern lights may be out. */
  aurora?: boolean;
  /** A meteor shower's peak night, under an open sky: now and then a streak. */
  meteors?: boolean;
  /** A storm warning is in force: a shelf cloud stands in the west. */
  shelf?: boolean;
  /** The weekly market is set up on the square. */
  market?: boolean;
  /** Names of stadiums and arenas with something on now. */
  busy?: string[];
  /** Coloured lights are up. */
  holiday?: boolean;
}

export interface GlowSpot { x: number; y: number; z: number; color: string; size: number }
export type Glow = ReturnType<typeof glowPoints>;

export interface Pin {
  /** Miles east and north of the city center. */
  east: number;
  north: number;
  color: string;
  /** One-way travel time, to pace the little traveller on its route. */
  minutes?: number;
}

/** One of the day's key events: a little scene of its kind over its venue on the opening view. */
export interface Live {
  east: number;
  north: number;
  /** Over it while it's chosen. */
  label: string;
  color: string;
  look: EventLook;
  sport?: Sport;
  /** How high the ground stands under it, and how far above that its mark hangs, to clear the trees; the model fills these in. */
  up?: number;
  lift?: number;
}

/**
 * A free camera, for looking closely at one part of the model while working on it (the design studio: `?studio`,
 * scripts/studio.ts). Nothing in the app itself uses it.
 */
export interface View {
  /** What the camera looks at: miles east and north of the center, and how high off the ground. */
  east: number;
  north: number;
  up?: number;
  /** The compass bearing the camera faces, degrees: 0 looks north, 90 east. */
  bearing: number;
  /** Degrees it looks down: 0 is level with the ground, 90 straight down like a map. */
  tilt: number;
  /** How far away it stands. */
  miles: number;
}

/** One scene of the flyover (src/ui/tour.tsx): one of the city's own, or slowly round one of the key events (its index), under its label. */
export type Shot = FlyScene | { live: number; seconds?: number };

export type Pose = 'mood' | 'time' | 'thinking' | 'results' | 'intro';

/** How long a scene of the flyover is held when it doesn't say, in seconds. */
const SHOT = 9;
/** How long the introduction's flyover takes, in seconds. The words over it are paced to match. */
export const FLYOVER = 27;

export interface Diorama {
  setSky(input: SkyInput): void;
  setPose(pose: Pose): void;
  setPins(pins: Pin[]): void;
  /** Where the person is starting from, for the routes out to each pick. */
  setHome(home: { east: number; north: number } | null): void;
  setLive(spots: Live[]): void;
  /** One of the key events was chosen (in the row under the map, or by tapping it): go and look, name it. Null to come back. */
  chooseLive(index: number | null): void;
  focus(index: number | null): void;
  /** Fly over to a spot (miles east and north of the center) for a few seconds, as tapping a landmark does. */
  visit(east: number, north: number, seconds?: number): void;
  /** Put the camera anywhere and hold it there: no lens blur, no drift, no haze, nothing flying past. Null gives it back. */
  look(view: View | null): void;
  /**
   * Film these, one dissolving into the next, and come back to the opening view after the last. Null comes back now.
   * `onShot` says which it is on, and null when the opening view is back.
   */
  tour(shots: Shot[] | null): void;
  /** Where that camera is now, after any dragging. Null when it isn't in use. */
  view(): View | null;
  /** Step the zoom: below 1 moves in, above 1 moves out. */
  zoom(factor: number): void;
  dispose(): void;
}

interface Callbacks {
  onPin(index: number): void;
  /** A key event was tapped on the model. */
  onLive(index: number): void;
  onBalloon(): void;
  onTouch(): void;
  /** The flyover has reached this one (`on`: the lake it is on, if it keeps with a boat or an ice shanty); null once it is over and the opening view is back. */
  onShot?(index: number | null, on?: { lake: string; ice: boolean }): void;
  /** The first frames are on screen: shaders compiled, the town drawn. */
  onReady?(): void;
}

/** Labels sit on their own layer, drawn after the lens blur so they are always sharp. */
const LABELS = 1;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ---------------------------------------------------------------- the sky, as numbers

interface Look {
  top: THREE.Color;
  horizon: THREE.Color;
  light: THREE.Color;
  sun: number; // directional intensity
  ambient: number;
  stars: number;
  glow: number; // lit windows
}

const KEYS: [number, string, string, string, number, number, number, number][] = [
  // elevation, top, horizon, light, sun, ambient, stars, glow
  [-1.0, '#050919', '#18214e', '#8fa3ff', 0.3, 0.34, 1, 1],
  [-0.35, '#121844', '#5d3a70', '#b9a4e8', 0.4, 0.42, 0.6, 1],
  [0.0, '#2b4374', '#f08a4b', '#ffab6b', 1.1, 0.7, 0.1, 0.7],
  [0.25, '#4a82c4', '#f7cf95', '#ffe2b5', 1.7, 0.9, 0, 0.1],
  [0.6, '#3d8dd8', '#cfe6f2', '#ffffff', 2.1, 1.1, 0, 0],
];

/** -1 (deep night) … 0 (horizon) … 1 (high noon), plus progress across the daylight arc. */
export function elevation(time: number, sunrise: number, sunset: number): { e: number; p: number } {
  const t = sunrise + ((((time - sunrise) % DAY) + DAY) % DAY);
  if (t <= sunset) {
    const p = (t - sunrise) / (sunset - sunrise);
    return { e: Math.sin(Math.PI * p), p };
  }
  const sinceSet = t - sunset;
  const untilRise = sunrise + DAY - t;
  return { e: -Math.min(1, Math.min(sinceSet, untilRise) / (1.5 * HOUR)), p: sinceSet < untilRise ? 1 : 0 };
}

function lookAt(e: number, wet: number, storm = 0, fog = 0): Look {
  let i = 0;
  while (i < KEYS.length - 2 && e > KEYS[i + 1]![0]) i++;
  const a = KEYS[i]!;
  const b = KEYS[i + 1]!;
  const k = Math.min(1, Math.max(0, (e - a[0]) / (b[0] - a[0])));
  const mix = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), k);
  const num = (x: number, y: number) => x + (y - x) * k;
  const look: Look = {
    top: mix(a[1], b[1]), horizon: mix(a[2], b[2]), light: mix(a[3], b[3]),
    sun: num(a[4], b[4]), ambient: num(a[5], b[5]), stars: num(a[6], b[6]), glow: num(a[7], b[7]),
  };
  if (wet > 0) {
    // Overcast: the color drains out and the light flattens.
    const grey = new THREE.Color(e > 0 ? '#9aa3aa' : '#1c2030');
    look.top.lerp(grey, wet * 0.75);
    look.horizon.lerp(grey.clone().multiplyScalar(1.15), wet * 0.75);
    look.sun *= 1 - wet * 0.55;
    look.stars *= 1 - wet;
  }
  if (storm > 0) {
    // A thunderstorm: the sky goes to slate and the afternoon to dusk.
    const slate = new THREE.Color(e > 0 ? '#4d555f' : '#12151f');
    look.top.lerp(slate, storm * 0.7);
    look.horizon.lerp(slate.clone().multiplyScalar(1.3), storm * 0.6);
    look.sun *= 1 - storm * 0.45;
    look.ambient *= 1 - storm * 0.3;
    look.glow = Math.max(look.glow, storm * 0.45);
  }
  if (fog > 0) {
    // Fog: sky and horizon become the same pale wall, the sun a dim disc behind it, and the lamps stay on.
    const mist = new THREE.Color(e > 0.25 ? '#cfd3d4' : e > -0.1 ? '#b9b3ad' : '#232733');
    look.top.lerp(mist.clone().multiplyScalar(0.94), fog * 0.85);
    look.horizon.lerp(mist, fog * 0.92);
    look.sun *= 1 - fog * 0.6;
    look.stars *= 1 - fog;
    look.glow = Math.max(look.glow, fog * 0.3);
  }
  return look;
}

// ---------------------------------------------------------------- helpers

/** Deterministic scatter, so the town looks the same on every visit. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const flat = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const unseen = () => new THREE.MeshBasicMaterial({ visible: false });

/**
 * Flat strips along polylines given as [east, north, …]: roads, shores, the river.
 * Each line is one piece: its sides turn the corner together at every bend, so a
 * curve reads as a curve and not as a row of overlapping planks.
 */
/** The same line with its corners cut, three times over, until it bends instead of turning. */
function rounded(pts: number[]): number[] {
  for (let pass = 0; pass < 3 && pts.length >= 6; pass++) {
    const out = [pts[0]!, pts[1]!];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const [ax, ay, bx, by] = [pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!];
      out.push(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25, ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75);
    }
    out.push(pts[pts.length - 2]!, pts[pts.length - 1]!);
    pts = out;
  }
  return pts;
}

function ribbons(lines: { points: number[]; width: number }[], y: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const { points, width } of lines) {
    // Drop repeated points, then work in the scene's x and z.
    const xs: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i + 1 < points.length; i += 2) {
      const x = points[i]!;
      const z = -points[i + 1]!;
      const n = xs.length;
      if (n && Math.hypot(x - xs[n - 1]!, z - zs[n - 1]!) < 1e-4) continue;
      xs.push(x);
      zs.push(z);
    }
    const n = xs.length;
    if (n < 2) continue;
    const h = width / 2;
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < n; i++) {
      // The directions of the segments into and out of this point.
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const inLen = Math.hypot(xs[i]! - xs[a]!, zs[i]! - zs[a]!) || 1;
      const outLen = Math.hypot(xs[b]! - xs[i]!, zs[b]! - zs[i]!) || 1;
      const ix = i === 0 ? (xs[b]! - xs[i]!) / outLen : (xs[i]! - xs[a]!) / inLen;
      const iz = i === 0 ? (zs[b]! - zs[i]!) / outLen : (zs[i]! - zs[a]!) / inLen;
      const ox = i === n - 1 ? ix : (xs[b]! - xs[i]!) / outLen;
      const oz = i === n - 1 ? iz : (zs[b]! - zs[i]!) / outLen;
      // The side vector halfway between the two, lengthened so the strip keeps its width round the bend.
      let mx = -(iz + oz);
      let mz = ix + ox;
      const ml = Math.hypot(mx, mz) || 1;
      mx /= ml;
      mz /= ml;
      const reach = h / Math.max(0.5, mx * -iz + mz * ix);
      // Run a little past each end so pieces that meet at a junction don't show gaps.
      const px = xs[i]! + (i === 0 ? -ix * h : i === n - 1 ? ox * h : 0);
      const pz = zs[i]! + (i === 0 ? -iz * h : i === n - 1 ? oz * h : 0);
      left.push(px + mx * reach, pz + mz * reach);
      right.push(px - mx * reach, pz - mz * reach);
    }
    for (let i = 0; i + 1 < n; i++) {
      const [lx, lz, mx, mz] = [left[i * 2]!, left[i * 2 + 1]!, left[i * 2 + 2]!, left[i * 2 + 3]!];
      const [rx, rz, sx, sz] = [right[i * 2]!, right[i * 2 + 1]!, right[i * 2 + 2]!, right[i * 2 + 3]!];
      pos.push(lx, y, lz, mx, y, mz, rx, y, rz, mx, y, mz, sx, y, sz, rx, y, rz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Soft round points that can twinkle: stars, street lights, headlights, fireflies. */
function glowPoints(spots: GlowSpot[], opt: { attenuate: boolean; twinkle: number; speed: number; sharp: number; blend?: 'add' | 'normal' }) {
  const n = spots.length;
  const pos = new Float32Array(n * 3);
  const tint = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const phase = new Float32Array(n);
  const fade = new Float32Array(n).fill(1);
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    pos.set([s.x, s.y, s.z], i * 3);
    c.set(s.color);
    tint.set([c.r, c.g, c.b], i * 3);
    size[i] = s.size;
    phase[i] = (i * 0.618034) % 1;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('fade', new THREE.BufferAttribute(fade, 1));
  const uniforms = { time: { value: 0 }, opacity: { value: 0 }, scale: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: opt.blend === 'normal' ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: `attribute vec3 tint; attribute float size; attribute float phase; attribute float fade; uniform float time; uniform float scale; varying vec3 vTint; varying float vA;
      void main(){ vTint = tint;
        float w = 0.5 + 0.5 * sin(time * ${opt.speed.toFixed(2)} + phase * 6.2832);
        vA = mix(1.0, pow(w, ${opt.sharp.toFixed(1)}), ${opt.twinkle.toFixed(2)}) * fade;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = ${opt.attenuate ? 'max(1.5, size * scale / -mv.z)' : 'size * scale'};
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float opacity; varying vec3 vTint; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(vTint, a * vA * opacity); }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, uniforms, pos, size, fade, geo, attenuate: opt.attenuate };
}

/** A line of text on a pill, as a sprite. */
function textSprite(): { sprite: THREE.Sprite; write(text: string): void } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false, transparent: true, opacity: 0 }));
  sprite.renderOrder = 10;
  sprite.layers.set(LABELS);
  return {
    sprite,
    write(text) {
      const x = c.getContext('2d')!;
      x.clearRect(0, 0, 512, 96);
      x.font = `600 ${text.length > 22 ? 30 : 40}px Georgia, serif`;
      const w = Math.min(492, x.measureText(text).width + 56);
      x.fillStyle = 'rgba(16, 22, 34, 0.78)';
      x.beginPath();
      x.roundRect((512 - w) / 2, 12, w, 72, 36);
      x.fill();
      x.fillStyle = '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(text, 256, 50, 440);
      tex.needsUpdate = true;
    },
  };
}

// Leaves by month. Bare months get bark and a little left-over russet.
const LEAVES: Record<string, string[]> = {
  summer: ['#3f7a48', '#4a8a4e', '#35703f', '#5a9450', '#447f45'],
  spring: ['#7fae5a', '#8dbb62', '#6f9a4c', '#9cc46a', '#f0bfd0'],
  early: ['#4a8a4e', '#5a9450', '#3f7a48', '#a9b04a', '#d9b23a'],
  fall: ['#c8552b', '#d98a2b', '#e0b33a', '#a8402a', '#7d8f3e', '#e8a03a'],
  late: ['#9a5f36', '#7a6a52', '#b07a3a', '#6d6455', '#a2552f'],
  bare: ['#8a7d6c', '#96897a', '#7d7264'],
};
const leavesFor = (month: number) =>
  LEAVES[month >= 6 && month <= 8 ? 'summer' : month === 4 || month === 5 ? 'spring' : month === 9 ? 'early' : month === 10 ? 'fall' : month === 11 ? 'late' : 'bare']!;
const GROUND: Record<number, string> = { 1: '#8f8b70', 2: '#8f8b70', 3: '#8e9063', 4: '#84a25c', 5: '#6f9f58', 6: '#689a54', 7: '#6c9a55', 8: '#779a55', 9: '#85994f', 10: '#97964f', 11: '#99905f', 12: '#8f8b70' };

// ---------------------------------------------------------------- build

export function createDiorama(canvas: HTMLCanvasElement, shape: CityShape, cb: Callbacks, calm: boolean): Diorama {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  // Resolution follows what the device can keep up with. It starts at the screen's own (up to 2x) and, if frames
  // keep coming slowly, steps down once or twice: a slightly softer model beats a juddering one and a hot phone.
  // Only when clearly struggling (under about 25 frames a second), so a phone holding itself to 30 is left alone.
  const fullRatio = Math.min(window.devicePixelRatio || 1, 2);
  const ratios = [fullRatio, Math.min(fullRatio, 1.5), Math.min(fullRatio, 1)].filter((r, i, all) => all.indexOf(r) === i);
  let ratioStep = 0;
  const gaps: number[] = [];
  let paceFrom = 0;
  renderer.setPixelRatio(fullRatio);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.25, 220);
  scene.fog = new THREE.Fog('#cfe6f2', 11, 44);

  // The lens. The scene is drawn off-screen, then shown through a tilt-shift
  // blur: sharp across the middle, soft toward the top and bottom, which is
  // what makes a real city photographed from above look like a toy. If the
  // off-screen buffer doesn't work on a device, we fall back to drawing direct.
  const target = new THREE.WebGLRenderTarget(4, 4, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const lens = { map: { value: target.texture }, px: { value: new THREE.Vector2(1, 1) }, focus: { value: 0.4 }, strength: { value: 1 } };
  const lensScene = new THREE.Scene();
  const lensCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  lensScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: lens, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 px; uniform float focus; uniform float strength; varying vec2 vUv;
      void main(){
        float amt = smoothstep(0.1, 0.52, abs(vUv.y - focus)) * strength;
        vec2 r = px * amt;
        vec3 c = texture2D(map, vUv).rgb;
        c += texture2D(map, vUv + r * vec2(0.0, 1.0)).rgb + texture2D(map, vUv + r * vec2(0.87, 0.5)).rgb + texture2D(map, vUv + r * vec2(0.87, -0.5)).rgb;
        c += texture2D(map, vUv + r * vec2(0.0, -1.0)).rgb + texture2D(map, vUv + r * vec2(-0.87, -0.5)).rgb + texture2D(map, vUv + r * vec2(-0.87, 0.5)).rgb;
        c += texture2D(map, vUv + r * vec2(0.5, 0.0)).rgb + texture2D(map, vUv + r * vec2(-0.5, 0.0)).rgb + texture2D(map, vUv + r * vec2(0.0, 0.5)).rgb + texture2D(map, vUv + r * vec2(0.0, -0.5)).rgb;
        c /= 11.0;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, 1.14);
        c *= mix(0.8, 1.0, smoothstep(1.05, 0.35, length(vUv - 0.5)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })));
  let useLens = true;
  let frames = 0;

  const hemi = new THREE.HemisphereLight('#ffffff', '#9a9c86', 1);
  const sunLight = new THREE.DirectionalLight('#ffffff', 2);
  scene.add(hemi, sunLight, sunLight.target);

  // Shadows. The sun (or the moon) throws real ones: long at either end of the day, short at noon.
  // One shadow map follows the camera and covers only what is in view, so a house is still a
  // dozen texels across. A device short on memory goes without and keeps the old soft discs.
  const lowMemory = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  const shadowed = !lowMemory;
  const SHADOW_MAP = window.innerWidth < 900 ? 1024 : 2048;
  if (shadowed) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Drawn once a frame, by hand: the scene is rendered twice (the town, then its labels).
    renderer.shadowMap.autoUpdate = false;
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    sunLight.shadow.bias = -0.00012;
    sunLight.shadow.normalBias = 0.004;
    sunLight.shadow.intensity = 0.92;
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 36;
  }
  let shadowSpan = 0;
  /** How much of the old sky light is kept when the sun throws shadows; the rest goes to the sun. */
  const SKY_SHARE = 0.95;
  const lightDir = new THREE.Vector3(3, 6, 6).normalize();
  const lightRight = new THREE.Vector3();
  const lightUp = new THREE.Vector3();
  const lightAt = new THREE.Vector3();

  const rand = seeded(608);
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)]!;
  const dummy = new THREE.Object3D();
  const tmp = new THREE.Color();
  /** Materials whose windows come on at night, with how brightly. */
  const lit: { m: THREE.MeshLambertMaterial; k: number }[] = [];

  // Water, by the numbers: is this spot in (or within `pad` miles of) a lake?
  const lakeBox = shape.lakes.map((l) => {
    const xs = l.outline.filter((_, i) => i % 2 === 0);
    const ys = l.outline.filter((_, i) => i % 2 === 1);
    return { l, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  const inLake = (b: (typeof lakeBox)[number], east: number, north: number, pad: number) =>
    east > b.x0 - pad && east < b.x1 + pad && north > b.y0 - pad && north < b.y1 + pad && edgeDistance(b.l.outline, east, north) < pad;
  const wet = (east: number, north: number, pad = 0) => lakeBox.some((b) => inLake(b, east, north, pad));
  /** The same, on a lake that's under ice. */
  const onIce = (east: number, north: number, pad = 0) => lakeBox.some((b, i) => iceOn[i] && inLake(b, east, north, pad));
  // The airfield, when we have its real layout: nothing is built or planted inside the box around its runways.
  const field = shape.airfield;
  const fieldBox = field ? field.runways.reduce((b, r) => ({
    x0: Math.min(b.x0, r.line[0]!, r.line[2]!) - 0.14, x1: Math.max(b.x1, r.line[0]!, r.line[2]!) + 0.14,
    y0: Math.min(b.y0, r.line[1]!, r.line[3]!) - 0.14, y1: Math.max(b.y1, r.line[1]!, r.line[3]!) + 0.14,
  }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }) : null;
  const inField = (east: number, north: number) => Boolean(fieldBox && east > fieldBox.x0 && east < fieldBox.x1 && north > fieldBox.y0 && north < fieldBox.y1);
  // How far the solid landmarks reach from their centers, east-west and north-south before any turn, in miles.
  const FOOT: Partial<Record<Landmark['kind'], readonly [number, number]>> = { stadium: [0.122, 0.196], arena: [0.115, 0.15] };
  const kept = shape.landmarks.filter((m) => m.kind === 'woods' || m.kind === 'airport' || m.kind === 'stadium');
  const quiet = (east: number, north: number) =>
    inField(east, north) || Boolean(groundAt(shape, east, north, 0.95)) || shape.landmarks.some((m) => Math.hypot(east - m.east, north - m.north) < (SITES[m.kind]?.reach ?? 0) + 0.03) || kept.some((m) => Math.hypot(east - m.east, north - m.north) < (m.kind === 'woods' ? m.radius ?? 0.3 : m.kind === 'airport' ? (field ? 0 : 0.8) : 0.22));

  // Where people live, from the map if we have it: 0 is open country, 1 a full city neighborhood.
  const town = shape.town;
  const settled = (east: number, north: number) => {
    if (!town) return Math.hypot(east, north) < shape.urbanRadius ? 0.6 : 0;
    const digit = town.rows[Math.floor((north - town.north) / town.cell)]?.[Math.floor((east - town.east) / town.cell)];
    return digit ? Number(digit) / 9 : 0;
  };
  /** The same over the half mile or so around, which is what tells the edge of town from a farm on a road. */
  const around = (east: number, north: number) => {
    let sum = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) sum += settled(east + i * 0.25, north + j * 0.25);
    return sum / 25;
  };
  const country = (east: number, north: number) => (town ? around(east, north) < 0.13 && Math.hypot(east, north) > 1.8 : Math.hypot(east, north) > shape.urbanRadius + 0.4);

  // Sky dome: a gradient we repaint every frame, with a glow around the sun or moon.
  const skyUniforms = {
    top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    body: { value: new THREE.Vector3(0, 1, 0) }, bodyColor: { value: new THREE.Color() }, bodyGlow: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(100, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
      vertexShader: 'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 body; uniform vec3 bodyColor; uniform float bodyGlow; varying vec3 dir;
        void main(){ vec3 d = normalize(dir); float k = smoothstep(-0.02, 0.45, d.y);
          vec3 c = mix(horizon, top, k);
          float s = max(dot(d, body), 0.0);
          c += bodyColor * (pow(s, 40.0) * 0.5 + pow(s, 6.0) * 0.22) * bodyGlow * (1.0 - k * 0.45);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  scene.add(dome);

  // Stars.
  const starSpots = [];
  for (let i = 0; i < 420; i++) {
    const u = rand() * Math.PI * 2;
    const v = 0.08 + rand() * 0.9;
    const r = Math.sqrt(1 - v * v) * 90;
    starSpots.push({ x: Math.cos(u) * r, y: v * 90, z: Math.sin(u) * r, color: pick(['#ffffff', '#ffffff', '#cfe0ff', '#ffe9c4']), size: 1.2 + rand() ** 3 * 2.6 });
  }
  const stars = glowPoints(starSpots, { attenuate: false, twinkle: 0.55, speed: 1.6, sharp: 1 });
  scene.add(stars.points);

  // Sun and moon. Both tappable: they run the day forward.
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 14), new THREE.MeshBasicMaterial({ color: '#ffe9a8', fog: false }));
  // The moon keeps its real phase: the lit side is worked out from where the sun would be, the rest is left to the sky.
  const moonUniforms = { phase: { value: 0.5 }, opacity: { value: 0 } };
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 14), new THREE.ShaderMaterial({
    uniforms: moonUniforms, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float phase; uniform float opacity; varying vec3 vN;
      void main(){ float a = phase * 6.2832; vec3 sun = vec3(sin(a), 0.0, -cos(a));
        float lit = smoothstep(-0.04, 0.08, dot(normalize(vN), sun));
        gl_FragColor = vec4(vec3(0.933, 0.918, 0.859) * (0.1 + 0.9 * lit), opacity * (0.07 + 0.93 * lit));
        #include <colorspace_fragment>
      }`,
  }));
  moon.position.set(-22, 26, -52);
  scene.add(sunDisc, moon);

  // Land: a patchwork. Lawn in town, fields beyond it, all tinted by one seasonal color.
  // Snow on the ground, by depth. A dusting settles in patches with the grass showing between them; an inch or
  // two closes the gaps; from there the fields are one white, edge to edge. The patches come from a little noise
  // over the land, so they are finer than the fields and the same from one frame to the next.
  const snowUniforms = { snowCover: { value: 0 }, snowTint: { value: new THREE.Color('#e9eef1') } };
  const snowable = <M extends THREE.Material>(mat: M, dressed?: { uniforms: Record<string, THREE.IUniform>; head: string }): M => {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, snowUniforms, dressed?.uniforms);
      shader.vertexShader = 'varying vec2 vSnowAt;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vSnowAt = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = `uniform float snowCover; uniform vec3 snowTint; varying vec2 vSnowAt;
        float snowHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float snowNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), f.x), mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), f.x), f.y); }
        ${dressed?.head ?? ''}
        ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        ${dressed ? 'diffuseColor.rgb = dressLand(diffuseColor.rgb, vSnowAt);' : ''}
        if (snowCover > 0.001) {
          float snowLie = 0.5 * snowNoise(vSnowAt * 5.0) + 0.3 * snowNoise(vSnowAt * 17.0) + 0.2 * snowNoise(vSnowAt * 61.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowTint, clamp((snowCover * 1.5 - snowLie * 0.95) / 0.3, 0.0, 1.0));
        }`);
    };
    return mat;
  };
  const land = createLand(shape, country, (east, north) => !wet(east, north, 0.03), seeded(1836), lowMemory);
  /** Land that is more than lawn: its fields, prairies and marshes are painted in the shader, under the snow (scene-land.ts). */
  const landMat = snowable(new THREE.MeshLambertMaterial({ color: '#6f9a5b', vertexColors: true }), land);
  const landGeo = new THREE.PlaneGeometry(48, 48, 60, 60).toNonIndexed();
  landGeo.rotateX(-Math.PI / 2);
  {
    const p = landGeo.attributes.position!;
    const col = new Float32Array(p.count * 3);
    const FIELDS = [[1, 1, 1], [1.12, 1.06, 0.74], [0.86, 0.95, 0.82], [1.06, 1.1, 0.86], [0.94, 0.88, 0.7], [0.9, 1.02, 0.9]];
    for (let f = 0; f < p.count; f += 3) {
      const cx = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3;
      const cz = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3;
      const far = country(cx, -cz);
      // Fields come in long lots; hash the lot, not the triangle.
      const lot = Math.sin(Math.floor(cx / 1.6) * 127.1 + Math.floor(cz / 0.8) * 311.7) * 43758.5453;
      const tone = far ? FIELDS[Math.floor((lot - Math.floor(lot)) * FIELDS.length)]! : [1, 1, 1];
      const grain = 0.96 + (Math.sin(cx * 12.9898 + cz * 78.233) * 0.5 + 0.5) * 0.08;
      for (let v = 0; v < 3; v++) col.set([tone[0]! * grain, tone[1]! * grain, tone[2]! * grain], (f + v) * 3);
    }
    landGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  scene.add(new THREE.Mesh(landGeo, landMat));
  const rimMat = snowable(flat('#6f9a5b'));
  const rim = new THREE.Mesh(new THREE.CircleGeometry(90, 40), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = -0.02;
  scene.add(rim);
  const hillMat = snowable(flat('#6f9a5b', { vertexColors: true }));
  if (land.hills) scene.add(new THREE.Mesh(land.hills, hillMat));
  scene.add(land.tufts);

  // Lakes, on their real shorelines. The water is its own small shader: it
  // mirrors the sky, ripples, and catches the sun.
  const waterUniforms = {
    time: { value: 0 }, snowy: { value: 0 }, buried: { value: 0 }, chop: { value: 0 }, glint: { value: 1 }, sheen: { value: 0 }, iceLight: { value: 1 }, deepSnow: { value: 0 },
    // The snow on the ice, as pushed about (scene-ice.ts): depths, where the grid lies, one cell of it, and whether there is one.
    drift: { value: null as THREE.Texture | null }, driftBox: { value: new THREE.Vector4(0, 0, 1, 1) }, driftPx: { value: new THREE.Vector2(1, 1) }, driftOn: { value: 0 },
    keyLight: { value: new THREE.Vector3(0, 1, 0) },
    deep: { value: new THREE.Color('#2a78a8') }, skyTop: { value: new THREE.Color() }, skyHorizon: { value: new THREE.Color() },
    body: { value: new THREE.Vector3(0, 1, 0) }, bodyColor: { value: new THREE.Color('#fff3c4') },
    // The simulated ripples (scene-water.ts): heights, how far the grid reaches, one cell of it, and how strongly they show.
    waves: { value: null as THREE.Texture | null }, waveSpan: { value: 1 }, waveCell: { value: 0 }, waveGain: { value: 0 },
    // The chart (see below): how deep the water is here, and how much lamplight stands on the shore nearby.
    chart: { value: null as THREE.Texture | null }, chartSpan: { value: 1 }, night: { value: 0 },
  };
  // Everything but `frozen` and `shore` is shared, so each lake can freeze on its own.
  const makeWater = () => new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...waterUniforms, frozen: { value: 0 }, shore: { value: 0 } }, fog: true,
    vertexShader: `varying vec3 wp;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); wp = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time; uniform float frozen; uniform float shore; uniform float snowy; uniform float buried; uniform float chop; uniform float glint; uniform float sheen; uniform float iceLight; uniform float deepSnow; uniform sampler2D drift; uniform vec4 driftBox; uniform vec2 driftPx; uniform float driftOn; uniform vec3 keyLight; uniform vec3 deep; uniform vec3 skyTop; uniform vec3 skyHorizon; uniform vec3 body; uniform vec3 bodyColor; uniform sampler2D waves; uniform float waveSpan; uniform float waveCell; uniform float waveGain; uniform sampler2D chart; uniform float chartSpan; uniform float night; varying vec3 wp;
      #include <fog_pars_fragment>
      void main(){ vec2 p = wp.xz;
        // How far this spot is from the shore: 0 at the waterline, 1 half a mile out.
        vec2 cuv = p / chartSpan + 0.5;
        float depth = (texture2D(chart, cuv).r - 0.2) / 0.8;
        // Shore ice: a ragged band from the waterline out, reaching further as the shore value grows. Bays, being near shore all round, go first.
        float rag = sin(p.x * 23.0 + sin(p.y * 17.0) * 1.5) * sin(p.y * 19.0 + sin(p.x * 13.0) * 1.5) * 0.03;
        float reach = shore * 0.22;
        float iced = max(frozen, (1.0 - smoothstep(reach - 0.02, reach + 0.01, depth + rag)) * clamp(shore * 6.0, 0.0, 1.0));
        float lamps = night * (1.0 - iced * 0.75); float amp = 0.0034 * (1.0 + chop * 1.6) * (1.0 - iced) * clamp(3.5 / length(cameraPosition - wp), 0.12, 1.0);
        float a = p.x * 9.0 + time * 1.1; float b = p.y * 11.0 - time * 0.9; float c2 = (p.x + p.y) * 17.0 + time * 1.7; float d2 = (p.x - p.y) * 31.0 - time * 2.3;
        // Real ripples: the slope of the simulated surface here, from the heights either side.
        vec2 wuv = p / waveSpan + 0.5;
        float hE = dot(texture2D(waves, wuv + vec2(waveCell, 0.0)).rb, vec2(1.0));
        float hW = dot(texture2D(waves, wuv - vec2(waveCell, 0.0)).rb, vec2(1.0));
        float hS = dot(texture2D(waves, wuv + vec2(0.0, waveCell)).rb, vec2(1.0));
        float hN = dot(texture2D(waves, wuv - vec2(0.0, waveCell)).rb, vec2(1.0));
        // Far away a ripple is smaller than a pixel and would only shimmer, so it fades with distance.
        vec2 slope = vec2(hE - hW, hS - hN) * waveGain * (1.0 - iced) * clamp(9.0 / length(cameraPosition - wp), 0.0, 1.0);
        vec3 n = normalize(vec3((cos(a) * 9.0 + cos(c2) * 8.5 + cos(d2) * 5.0) * amp - slope.x, 1.0, (cos(b) * 11.0 + cos(c2) * 8.5 - cos(d2) * 5.0) * amp - slope.y));
        vec3 v = normalize(cameraPosition - wp);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(skyHorizon, skyTop, smoothstep(0.0, 0.5, r.y));
        // Shallows: toward the shore the bottom shows through, paler and greener, and a thin line of foam laps at the edge.
        float shallow = 1.0 - smoothstep(0.0, 0.5, depth);
        vec3 bed = deep * vec3(1.35, 1.9, 1.6) + vec3(0.02, 0.07, 0.06) * dot(deep, vec3(1.6));
        // (By day. At night the bottom is as dark as the rest.)
        vec3 col = mix(mix(deep, bed, shallow * 0.62 * (1.0 - lamps * 0.85)), sky, 0.16 + fres * 0.5);
        float lap = depth + sin(time * 0.9 + p.x * 9.0 + p.y * 7.0) * 0.012 + sin(time * 0.6 - p.x * 4.0 + p.y * 11.0) * 0.008;
        col += vec3(0.55, 0.6, 0.6) * dot(skyHorizon, vec3(0.34)) * smoothstep(0.075, 0.02, lap) * smoothstep(-0.03, 0.01, lap) * (0.5 + chop * 0.5) * (1.0 - lamps * 0.6);
        // The face of a wave that tips toward the sky is lighter, the far side darker: what makes a ripple read at all.
        col *= 1.0 + clamp(slope.y * 0.9 - slope.x * 0.35, -0.22, 0.3);
        float s = max(dot(r, body), 0.0);
        col += bodyColor * (pow(s, 120.0) * 1.1 + pow(s, 14.0) * 0.09) * glint * (1.0 - iced * 0.7);
        // After dark the town's lights lie on the water: each one drawn out toward whoever is looking,
        // and broken up by whatever waves are passing.
        if (lamps > 0.01) {
          vec2 away = normalize(wp.xz - cameraPosition.xz) / chartSpan;
          vec2 wob = (n.xz * 2.2 + slope * 0.5) / chartSpan;
          float lampLight = 0.0;
          for (int i = 1; i <= 7; i++) {
            float fi = float(i);
            lampLight += texture2D(chart, cuv + away * fi * 0.055 + wob * (0.35 + fi * 0.2)).g * (1.0 - fi / 8.5);
          }
          // A lamp on rippled water is a column of dashes, not a smear: columns across the line of sight, dashes along it.
          vec2 aw = away * chartSpan;
          float along = dot(p, aw);
          float across = dot(p, vec2(-aw.y, aw.x));
          // No two columns alike: each has its own brightness, and its dashes their own spacing and pace.
          // No two streaks alike: each has its own brightness, and shivers at its own pace.
          float lane = across * 19.0 + sin(along * 7.0 + time * 0.5) * 0.3 + n.x * 6.0;
          float own = fract(sin(floor(lane) * 127.1) * 43758.5453);
          float next = fract(sin((floor(lane) + 1.0) * 127.1) * 43758.5453);
          float streak = mix(own, next, smoothstep(0.25, 0.75, fract(lane)));
          float shiver = 0.72 + 0.28 * sin(along * (46.0 + own * 30.0) - time * (1.2 + own) + own * 40.0);
          float grain = mix((0.2 + 0.8 * streak * streak) * shiver, 0.4, smoothstep(5.0, 13.0, length(cameraPosition - wp)));
          col += vec3(1.0, 0.4, 0.09) * min(lampLight, 1.6) * grain * lamps * 1.25 * (0.5 + fres);
        }
        float crack = smoothstep(0.96, 1.0, sin(p.x * 3.1 + sin(p.y * 2.3) * 2.0) * sin(p.y * 2.7 + sin(p.x * 1.9) * 2.0));
        vec3 ice = mix(vec3(0.78, 0.86, 0.9), sky, 0.3) + crack * 0.08;
        // How much snow is here, as it lies (1) or as someone has pushed it about: 0 where it was cleared, more on a heap.
        vec2 duv = (wp.xz - driftBox.xy) * driftBox.zw;
        float inDrift = driftOn * step(0.0, duv.x) * step(duv.x, 1.0) * step(0.0, duv.y) * step(duv.y, 1.0);
        float here = mix(1.0, texture2D(drift, duv).r * 3.0, inDrift);
        vec2 heap = vec2(texture2D(drift, duv + vec2(driftPx.x, 0.0)).r - texture2D(drift, duv - vec2(driftPx.x, 0.0)).r,
                         texture2D(drift, duv + vec2(0.0, driftPx.y)).r - texture2D(drift, duv - vec2(0.0, driftPx.y)).r) * 3.0 * inDrift;
        float lying = clamp(snowy * here, 0.0, 1.0);
        // Snow lies on ice: whiter, with the wind-swept cracks still showing through.
        // Under deep snow even the cracks are gone.
        ice = mix(ice, mix(vec3(0.85, 0.91, 0.96), sky, 0.12) - crack * 0.05 * (1.0 - buried * min(here, 1.0)), lying);
        // A heap is lit on the side toward the light and shaded on the other.
        ice *= 1.0 + clamp(-dot(heap, normalize(keyLight.xz + vec2(1e-4))) * 0.55 * snowy, -0.3, 0.18) + clamp(here - 1.0, 0.0, 1.0) * 0.04 * snowy;
        // Ice has no light of its own: after dark it goes as grey-blue as the snow on the land.
        ice *= iceLight * mix(vec3(1.0), vec3(0.76, 0.84, 1.3), clamp((1.0 - iceLight) / 0.75, 0.0, 1.0));
        // Bare ice shines, a little. It is flat but not polished, so it doesn't sparkle the way open water does:
        // the sun or the moon lies on it as one soft glare, drawn out toward whoever is looking, and seen from
        // low down it takes on the sky. Snow dulls it, and snow on a lake is blown into patches with bare ice between.
        float blown = 0.5 + 0.5 * sin(p.x * 1.7 + sin(p.y * 1.3) * 1.8) * sin(p.y * 2.1 + sin(p.x * 0.9) * 1.6);
        float bare = clamp(1.0 - snowy * here * (0.7 + 0.6 * blown), 0.0, 1.0) * (1.0 - deepSnow * min(here, 1.0)) * sheen;
        // Its surface heaves gently, so the glare is mottled rather than a clean disc.
        vec2 heave = vec2(sin(p.x * 5.3 + p.y * 2.1) + sin(p.x * 11.7 - p.y * 7.9) * 0.5, sin(p.y * 6.1 - p.x * 1.7) + sin(p.y * 13.3 + p.x * 8.3) * 0.5);
        vec3 rough = normalize(vec3(heave.x * 0.006, 1.0, heave.y * 0.006));
        float shine = max(dot(rough, normalize(v + body)), 0.0);
        ice = mix(ice, sky, fres * 0.45 * min(bare, 1.0));
        ice += bodyColor * (pow(shine, 700.0) * 0.4 + pow(shine, 60.0) * 0.14) * bare * (1.0 - crack * 0.5);
        col = mix(col, ice, iced);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  /** The rivers' water; the settings every water shares are set through it. */
  const waterMat = makeWater();
  /** Each lake's own water, in the order of shape.lakes. */
  const lakeMats = shape.lakes.map(() => makeWater());
  const shoreMat = flat('#d8c9a2');
  scene.add(new THREE.Mesh(ribbons(shape.lakes.map((l) => ({ points: [...l.outline, l.outline[0]!, l.outline[1]!], width: 0.09 })), 0.006), shoreMat));
  const lakes: THREE.Mesh[] = shape.lakes.map((l, li) => {
    const s = new THREE.Shape();
    for (let i = 0; i < l.outline.length; i += 2) (i === 0 ? s.moveTo : s.lineTo).call(s, l.outline[i]!, l.outline[i + 1]!);
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, lakeMats[li]!);
    m.position.y = 0.012;
    m.userData.name = l.name;
    scene.add(m);
    return m;
  });
  scene.add(new THREE.Mesh(ribbons([...shape.rivers.map((points) => ({ points, width: 0.045 })), ...(shape.creeks ?? []).map((points) => ({ points: rounded(points), width: 0.028 }))], 0.011), waterMat));
  // The ripple simulation covers the middle twelve miles: a finer grid on a big screen, a coarser one on a phone,
  // where the lakes are small on screen anyway. With reduced motion it is off, and the water is as it was.
  let water: ReturnType<typeof createRipples> = null;
  try {
    water = calm ? null : createRipples(renderer, shape.lakes.map((l) => l.outline), 12.4, lowMemory || window.innerWidth < 900 ? 512 : 1024);
  } catch {
    water = null; // the lakes simply stay as they were
  }
  if (water) {
    waterMat.uniforms.waves!.value = water.texture;
    waterMat.uniforms.waveSpan!.value = water.span;
    waterMat.uniforms.waveCell!.value = water.cell;
  }
  /** Cells in the grid per mile: a dab the same size on the lake needs more cells on a finer grid. */
  const cellsPerMile = water ? 1 / (water.cell * water.span) : 0;

  // The square in the middle is drawn twice its real size, so the building on it can be seen; the streets around it
  // are drawn to match, and a road that would have run in under the lawn stops at them instead.
  const CAP = 0.6;
  const LAWN = 0.25 * CAP;
  const RING = LAWN + 0.05;
  /** The Capitol stands on a hill, the top of the isthmus: its lawn is this far above the streets, down a grass bank. */
  const KNOLL = shape.square ? 0.045 : 0;
  const BANK = 0.022;
  /** Where a spot is on the square's own axes. */
  const onGrid = (east: number, north: number): [number, number] => [east * Math.cos(shape.gridTurn) + north * Math.sin(shape.gridTurn), north * Math.cos(shape.gridTurn) - east * Math.sin(shape.gridTurn)];
  const offGrid = (u: number, v: number): [number, number] => [u * Math.cos(shape.gridTurn) - v * Math.sin(shape.gridTurn), u * Math.sin(shape.gridTurn) + v * Math.cos(shape.gridTurn)];
  const outsideSquare = (line: number[]): number[][] => {
    if (!shape.square) return [line];
    const runs: number[][] = [];
    let run: number[] = [];
    const inside = (x: number, y: number) => Math.max(...onGrid(x, y).map(Math.abs)) < RING;
    for (let i = 0; i + 1 < line.length; i += 2) {
      const [x, y] = [line[i]!, line[i + 1]!];
      if (i === 0) {
        if (!inside(x, y)) run.push(x, y);
        continue;
      }
      // Walk each length in small steps, and cut it where it crosses the ring.
      const [px, py] = [line[i - 2]!, line[i - 1]!];
      const n = Math.hypot(px, py) < 3 || Math.hypot(x, y) < 3 ? Math.ceil(Math.hypot(x - px, y - py) / 0.01) : 1;
      let was = inside(px, py);
      for (let k = 1; k <= n; k++) {
        const [cx, cy] = [px + ((x - px) * k) / n, py + ((y - py) * k) / n];
        const now = inside(cx, cy);
        if (now !== was) {
          run.push(cx, cy);
          if (now) {
            runs.push(run);
            run = [];
          }
        }
        was = now;
      }
      if (!was) run.push(x, y);
    }
    runs.push(run);
    // A few yards left over on the far side of the square lead nowhere.
    const long = (r: number[]) => r.reduce((sum, _, i) => (i % 2 || i < 2 ? sum : sum + Math.hypot(r[i]! - r[i - 2]!, r[i + 1]! - r[i - 1]!)), 0);
    return runs.filter((r) => r.length >= 4 && (runs.length === 1 || long(r) > 0.1));
  };
  /** The walking street and its buildings were moved to make room for the square, so a road that would now run through the back of them goes round. */
  const roundTheWalk = (line: number[]): number[] => {
    const p = shape.promenade;
    if (!p) return line;
    const CLEAR = SHOPS + 0.04;
    const out: number[] = [];
    for (let i = 0; i + 1 < line.length; i += 2) {
      const [x, y] = [line[i]!, line[i + 1]!];
      const [px, py] = i ? [line[i - 2]!, line[i - 1]!] : [x, y];
      const n = Math.min(Math.hypot(x, y), Math.hypot(px, py)) < 1.5 ? Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 0.03)) : 1;
      for (let k = i ? 1 : n; k <= n; k++) {
        const [e, m] = [px + ((x - px) * k) / n, py + ((y - py) * k) / n];
        const at = alongStreet(p, e, m);
        const hit = at.x > 0.012 && at.x < at.length + (p.mall ?? 0) && Math.abs(at.z) < CLEAR && Math.max(...onGrid(e, m).map(Math.abs)) > RING;
        if (hit) out.push(...onStreet(p, at.x, at.z < 0 ? -CLEAR : CLEAR));
        else if (k === n || n > 1) out.push(e, m);
      }
    }
    return out;
  };
  // Roads: pale by day, amber threads at night.
  // Round the corners off the simplified road lines (three passes of corner-cutting), so a causeway curves instead of kinking.
  // The map hands a road over in short pieces. Join the pieces end to end first,
  // wherever exactly two of the same kind meet, so the rounding carries through the joins.
  const ways = shape.roads.flatMap((r) => outsideSquare(roundTheWalk(r.slice(1))).map((pts) => ({ kind: r[0]!, pts, gone: false })));
  const tip = (w: { pts: number[] }, tail: boolean): [number, number] => (tail ? [w.pts[w.pts.length - 2]!, w.pts[w.pts.length - 1]!] : [w.pts[0]!, w.pts[1]!]);
  const flip = (pts: number[]) => {
    const out: number[] = [];
    for (let i = pts.length - 2; i >= 0; i -= 2) out.push(pts[i]!, pts[i + 1]!);
    return out;
  };
  for (const w of ways) {
    for (let tail = 0; tail < 2; tail++) {
      for (let guard = 0; guard < 400 && !w.gone; guard++) {
        const [x, y] = tip(w, tail === 1);
        // Every other end that arrives at this spot.
        const here: { o: (typeof ways)[number]; tail: boolean }[] = [];
        for (const o of ways) {
          if (o === w || o.gone) continue;
          for (const t of [false, true]) {
            const [ox, oy] = tip(o, t);
            if (Math.hypot(ox - x, oy - y) < 0.015) here.push({ o, tail: t });
          }
        }
        if (here.length !== 1 || here[0]!.o.kind !== w.kind) break;
        const { o, tail: oTail } = here[0]!;
        // Line the other piece up so it carries on from this end, and drop its first point: it is this one.
        const more = (tail === 1) === oTail ? flip(o.pts) : o.pts;
        w.pts = tail === 1 ? [...w.pts, ...more.slice(2)] : [...more.slice(0, -2), ...w.pts];
        o.gone = true;
      }
    }
  }
  const roads = ways.filter((w) => !w.gone).map((w) => {
    // The stadium is drawn larger than life, so a street that passes it would run in at one gate and out at another.
    // It goes round.
    const pts: number[] = [];
    for (let i = 0; i < w.pts.length; i += 2) {
      const [ax, ay, bx, by] = [w.pts[i]!, w.pts[i + 1]!, w.pts[i + 2] ?? w.pts[i]!, w.pts[i + 3] ?? w.pts[i + 1]!];
      const near = shape.landmarks.find((m) => m.kind === 'stadium' && Math.hypot(ax - m.east, ay - m.north) + Math.hypot(bx - m.east, by - m.north) < Math.hypot(bx - ax, by - ay) + 0.5);
      const n = near ? Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.03)) : 1;
      for (let s = 0; s < n; s++) {
        let [e, y] = [ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n];
        if (near) {
          const k = Math.hypot((e - near.east) / (FOOT.stadium![0] + 0.036), (y - near.north) / (FOOT.stadium![1] + 0.036));
          if (k < 1 && k > 0) [e, y] = [near.east + (e - near.east) / k, near.north + (y - near.north) / k];
        }
        pts.push(e, y);
      }
    }
    return [w.kind, ...rounded(pts)];
  });
  if (shape.square) {
    // Round the square, starting partway down a side so the ends don't meet where another road comes in.
    const b = RING - 0.03;
    const ring: [number, number][] = [[RING, -0.1], [RING, b], [RING - 0.009, RING - 0.009], [b, RING], [-b, RING], [-RING + 0.009, RING - 0.009], [-RING, b], [-RING, -b], [-RING + 0.009, -RING + 0.009], [-b, -RING], [b, -RING], [RING - 0.009, -RING + 0.009], [RING, -b], [RING, -0.1]];
    roads.push([1, ...ring.flatMap(([u, v]) => offGrid(u, v))]);
  }
  // Where a road crosses open water it rides a causeway: a low bank of fill
  // with the road on top, clear of the surface.
  const roadMat = new THREE.MeshBasicMaterial({ color: '#d9d0bd', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const bankMat = flat('#cbbf9f', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const onLand: { points: number[]; width: number }[] = [];
  const onWater: { points: number[]; width: number }[] = [];
  // The road with the longest run over open water crosses it on one long bridge (scene-bridge.ts), and the freight line follows it.
  let rail: number[] | null = null;
  let bridge: Bridge | null = null;
  const stoneMat = flat('#e2dccd', { side: THREE.DoubleSide });
  const trackMat = flat('#6b625a');
  const pathMat = new THREE.MeshBasicMaterial({ color: '#b98f6a' });
  {
    let longest = 0.3;
    const found: { line: number[]; from: number; to: number }[] = [];
    for (const r of roads) {
      const line = r.slice(1);
      let at = 0;
      let from = -1;
      let to = -1;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const len = Math.hypot(line[i + 2]! - line[i]!, line[i + 3]! - line[i + 1]!);
        const steps = Math.max(1, Math.ceil(len / 0.02));
        for (let k = 0; k < steps; k++) {
          const f = (k + 0.5) / steps;
          const d = at + len * f;
          if (!wet(line[i]! + (line[i + 2]! - line[i]!) * f, line[i + 1]! + (line[i + 3]! - line[i + 1]!) * f, -0.012)) continue;
          // A few yards of shore between two stretches of water don't end a bridge.
          if (from < 0 || d - to > 0.12) from = d;
          to = d;
          if (to - from > longest) {
            longest = to - from;
            found[0] = { line, from, to };
          }
        }
        at += len;
      }
      if (found[0]?.line !== line) continue;
      // It starts and lands on dry ground, a little way back from the water.
      found[0].from = Math.max(0, found[0].from - 0.11);
      found[0].to = Math.min(at, found[0].to + 0.11);
    }
    if (found[0]) {
      const { line, from, to } = found[0];
      bridge = createBridge(line, from, to, { road: roadMat, stone: stoneMat, path: pathMat, track: trackMat });
      scene.add(bridge.group);
      // The crossing and a mile and a bit of the approach on each side: the train comes from somewhere, but not from the next county.
      const keep: number[] = [];
      let at = 0;
      for (let i = 0; i + 1 < line.length; i += 2) {
        if (i > 0) at += Math.hypot(line[i]! - line[i - 2]!, line[i + 1]! - line[i - 1]!);
        // …and not through the middle of downtown either.
        if (at > from - 1.3 && at < to + 1.3 && Math.hypot(line[i]!, line[i + 1]!) > 0.42) keep.push(line[i]!, line[i + 1]!);
      }
      rail = keep;
    }
  }
  for (const r of roads) {
    const width = r[0] === 2 ? 0.05 : 0.032;
    // One strip for each unbroken stretch over land or over water, not one for each short step.
    let run: number[] = [];
    let afloat = false;
    const close = () => {
      if (run.length >= 4) (afloat ? onWater : onLand).push({ points: run, width });
    };
    for (let i = 1; i + 3 < r.length; i += 2) {
      const ax = r[i]!;
      const ay = r[i + 1]!;
      const bx = r[i + 2]!;
      const by = r[i + 3]!;
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.06));
      for (let k = 0; k < steps; k++) {
        const p = [ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps, ax + ((bx - ax) * (k + 1)) / steps, ay + ((by - ay) * (k + 1)) / steps];
        const [me, mn] = [(p[0]! + p[2]!) / 2, (p[1]! + p[3]!) / 2];
        // The bridge brings its own road.
        if (bridge && bridge.height(me, mn) > 0.021 && Math.hypot(p[2]! - p[0]!, p[3]! - p[1]!) > 0) {
          close();
          run = [];
          continue;
        }
        const over = wet(me, mn, -0.012);
        if (run.length && over !== afloat) {
          close();
          run = [];
        }
        if (!run.length) run.push(p[0]!, p[1]!);
        run.push(p[2]!, p[3]!);
        afloat = over;
      }
    }
    close();
  }
  scene.add(new THREE.Mesh(ribbons(onLand, 0.02), roadMat));
  // What the ploughs leave: a grey-white bank down each side of every road, once there is enough snow to push.
  const ploughMat = new THREE.MeshLambertMaterial({ color: '#c2ccd6', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const ploughed = new THREE.Mesh(ribbons(onLand.map((w) => ({ points: w.points, width: w.width + 0.03 })), 0.014), ploughMat);
  ploughed.visible = false;
  scene.add(ploughed);
  scene.add(new THREE.Mesh(ribbons(onWater.map((w) => ({ points: w.points, width: w.width + 0.035 })), 0.026), bankMat));
  scene.add(new THREE.Mesh(ribbons(onWater, 0.034), roadMat));

  // Where the roads are, for keeping buildings and trees off them: points along each, by the tenth of a mile.
  const beside = (lines: number[][]) => {
    const near = new Map<string, number[]>();
    for (const r of lines) {
      for (let i = 0; i + 3 < r.length; i += 2) {
        const len = Math.hypot(r[i + 2]! - r[i]!, r[i + 3]! - r[i + 1]!);
        for (let d = 0; d < len; d += 0.02) {
          const [e, n] = [r[i]! + ((r[i + 2]! - r[i]!) * d) / len, r[i + 1]! + ((r[i + 3]! - r[i + 1]!) * d) / len];
          const key = `${Math.floor(e * 10)},${Math.floor(n * 10)}`;
          const list = near.get(key);
          if (list) list.push(e, n);
          else near.set(key, [e, n]);
        }
      }
    }
    return (east: number, north: number, pad: number) => {
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          const list = near.get(`${Math.floor(east * 10) + i},${Math.floor(north * 10) + j}`);
          if (list) for (let k = 0; k < list.length; k += 2) if ((list[k]! - east) ** 2 + (list[k + 1]! - north) ** 2 < pad * pad) return true;
        }
      }
      return false;
    };
  };
  const onRoad = beside(roads.map((r) => r.slice(1)));
  /** The railroad, which runs beside its road and needs its own room. */
  const track = rail && rail.length >= 8 ? trackBeside(rail) : [];
  const onTrack = beside([track.flatMap((p) => [p.east, p.north])]);
  /** The rivers are drawn apart from the lakes, so keeping out of the lakes doesn't keep a house out of them. */
  const onRiver = beside([...shape.rivers, ...(shape.creeks ?? [])]);

  // The building at the center: for Madison, the Capitol. Four wings to the
  // compass points, a drum, a ribbed dome, a lantern, and the gilt lady on top.
  const marble = new THREE.MeshLambertMaterial({ color: '#f1ece0', flatShading: true, emissive: '#ffe7b8', emissiveIntensity: 0, side: THREE.DoubleSide });
  const stepMat = flat('#e9e2d0');
  /** The walls behind the columns, a shade down, so the columns stand out by day and when it is all lit up. */
  const inShade = new THREE.MeshLambertMaterial({ color: '#cfc7b4', flatShading: true, emissive: '#d9a860', emissiveIntensity: 0, side: THREE.DoubleSide });
  /** Its windows: grey by day, so that the stone stays white from afar, and warm at night. */
  const capitolGlass = new THREE.MeshLambertMaterial({ color: '#7d8d9c', side: THREE.DoubleSide, emissive: '#ffb950', emissiveIntensity: 0 });
  const capitol = new THREE.Group();
  const lawnMat = flat('#5c9153');
  {
    // The hill: level under the building and its lawn, then a bank down to the pavement on all four sides.
    const bank = new THREE.Mesh(new THREE.CylinderGeometry(LAWN * Math.SQRT2, (LAWN + (KNOLL ? BANK : 0)) * Math.SQRT2, KNOLL + 0.012, 4, 1), lawnMat);
    bank.rotation.y = shape.gridTurn + Math.PI / 4;
    bank.position.y = (KNOLL + 0.012) / 2;
    scene.add(bank);
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.1, 8), marble);
  base.position.y = 0.07;
  capitol.add(base);
  /** Columns: round the drum under the dome, and across the end of each wing. */
  const columns: [x: number, y: number, z: number, h: number][] = [];
  for (let i = 0; i < 24; i++) columns.push([Math.cos((i / 24) * Math.PI * 2) * 0.096, 0.215, Math.sin((i / 24) * Math.PI * 2) * 0.096, 0.115]);
  // The wings and the steps are many small solids, drawn as one of each stone.
  const [halls, doors, stairs, windows] = [createKit(), createKit(), createKit(), createKit()];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const k = halls.at(0, 0, a);
    k.box(0.19, 0.07, 0, 0.2, 0.1, 0.11, '#ffffff');
    // A pitched roof, brought forward over the columns as a pediment.
    k.gable(0.2, 0.124, 0, 0.234, 0.034, 0.122, '#ffffff');
    k.box(0.3, 0.12, 0, 0.03, 0.012, 0.114, '#ffffff');
    k.box(0.302, 0.03, 0, 0.034, 0.03, 0.114, '#ffffff');
    doors.at(0, 0, a).box(0.2905, 0.08, 0, 0.002, 0.076, 0.1, '#ffffff');
    for (let c = 0; c < 6; c++) {
      const [x, z] = [0.31, (c / 5 - 0.5) * 0.1];
      columns.push([x * Math.cos(a) + z * Math.sin(a), 0.08, z * Math.cos(a) - x * Math.sin(a), 0.072]);
    }
    for (const [x, y, z, h] of drawWing(k, doors.at(0, 0, a), windows.at(0, 0, a))) columns.push([x * Math.cos(a) - z * Math.sin(a), y, -x * Math.sin(a) - z * Math.cos(a), h]);
    // A small dome in each angle between the wings.
    k.drum(0.086, 0.12, 0.086, 0.02, 0.022, 0.05, '#ffffff', 10);
    k.ball(0.086, 0.17, 0.086, 0.021, '#ffffff');
    // And the long steps down the hill to each corner of the square, one of them to the head of the street.
    const flight = stairs.at(0, 0, a);
    for (let n = 0; n < 7; n++) {
      const h = Math.max(0.006, KNOLL + 0.0185 - n * 0.0093);
      flight.box(LAWN * Math.SQRT2 - 0.002 + n * 0.0085, h / 2, 0, 0.0088, h, 0.058, '#ffffff');
    }
  }
  capitol.add(halls.mesh(marble)!, doors.mesh(inShade)!, windows.mesh(capitolGlass)!);
  scene.add(stairs.mesh(stepMat)!);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.082, 0.17, 16), inShade);
  drum.position.y = 0.2;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.112, 0.045, 16), marble);
  plinth.position.y = 0.138;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.02, 16), marble);
  collar.position.y = 0.282;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), marble);
  cap.scale.y = 1.4;
  cap.position.y = 0.29;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.07, 8), marble);
  lantern.position.y = 0.44;
  const gilt = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.07, 6), new THREE.MeshLambertMaterial({ color: '#e7b93e', emissive: '#e7b93e', emissiveIntensity: 0.6 }));
  gilt.position.y = 0.51;
  const colonnade = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0062, 0.0068, 1, 6), marble, columns.length);
  columns.forEach(([x, y, z, h], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    colonnade.setMatrixAt(i, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  capitol.add(drum, plinth, collar, cap, lantern, gilt, colonnade);
  // A little taller for its width than it was: what it gives up in ground it keeps in height.
  capitol.scale.set(CAP, CAP * 1.14, CAP);
  capitol.position.y = KNOLL;
  scene.add(capitol);
  const DOME = KNOLL + 0.545 * CAP * 1.14;
  /**
   * Where something at a real address goes in the model, and how high the ground is there. An address on the walking
   * street moves with its building; one on the square is lifted to the top of the hill, or it would be buried in it.
   */
  const stand = (east: number, north: number) => {
    const [e, n] = drawnAt(shape.promenade, east, north);
    return { east: e, north: n, up: shape.square && Math.max(...onGrid(e, n).map(Math.abs)) < RING ? KNOLL : 0 };
  };

  // Downtown. Seen from across the lake, Madison is broad slabs of nearly even
  // height (cream, brick, grey stone, a little glass) with the dome just clear
  // of them, because nothing within a mile may stand taller than its base.
  // Every building is a box with real windows: one small texture tiled across
  // the walls by day, and a second that lights some of them after dark.
  const lamps: { x: number; y: number; z: number; color: string; size: number }[] = [];
  const WINDOW = ['#ffcf8a', '#ffd9a0', '#fff1d0', '#ffc070'];
  const tile = (size: number, paint: (x: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    paint(c.getContext('2d')!);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  const wallMap = tile(32, (x) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 32, 32);
    x.fillStyle = '#56636e';
    x.fillRect(7, 8, 18, 15);
  });
  const glowMap = tile(128, (x) => {
    x.fillStyle = '#000000';
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 16; i++) {
      if (rand() < 0.42) continue;
      x.fillStyle = pick(WINDOW);
      x.fillRect((i % 4) * 32 + 7, Math.floor(i / 4) * 32 + 9, 18, 15);
    }
  });
  glowMap.repeat.set(0.25, 0.25);
  const towerMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: wallMap, emissive: '#ffffff', emissiveMap: glowMap, emissiveIntensity: 0, side: THREE.DoubleSide });
  lit.push({ m: towerMat, k: 0.95 });
  const roofTopMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const wall = { pos: [] as number[], uv: [] as number[], col: [] as number[], nor: [] as number[] };
  const top = { pos: [] as number[], col: [] as number[], nor: [] as number[] };
  /** The snow that lies on each flat roof: its top and its four edges, with which corners rise as it deepens. */
  const roofCap = { pos: [] as number[], rise: [] as number[] };
  const roofTone = new THREE.Color();
  /** Pitched and hipped roofs, which take the snow themselves: triangles, with a colour each. */
  const pitched = createKit();
  /** Rolls the dice for a building without putting it up, where something else now stands in its place. */
  let ghost = false;
  /** Which dice pick the windows: a part of town added later brings its own. */
  let panes = rand;
  /** One box: walls with windows (or plain), and a flat roof a shade darker. */
  const box = (east: number, north: number, w: number, d: number, h: number, turn: number, color: string, y0 = 0, plain = false, roofed = true) => {
    const c = Math.cos(turn);
    const sn = Math.sin(turn);
    const corner = (x: number, z: number) => [east + x * c - z * sn, -(north + x * sn + z * c)] as const;
    const cs = [corner(-w / 2, -d / 2), corner(w / 2, -d / 2), corner(w / 2, d / 2), corner(-w / 2, d / 2)];
    tmp.set(color);
    const shade = [1, 0.9, 0.82, 0.93];
    const u0 = Math.floor(panes() * 4);
    const v0 = Math.floor(panes() * 4);
    if (ghost) return;
    for (let i = 0; i < 4; i++) {
      const [ax, az] = cs[i]!;
      const [bx, bz] = cs[(i + 1) % 4]!;
      const len = Math.hypot(bx - ax, bz - az);
      const cols = plain ? 0 : Math.max(1, Math.round(len / 0.021));
      const rows = plain ? 0 : Math.max(1, Math.round(h / 0.019));
      // The wall's normal points away from the middle of the building, whichever way the corners wind.
      let nx = (bz - az) / len;
      let nz = -(bx - ax) / len;
      if (nx * ((ax + bx) / 2 - east) + nz * ((az + bz) / 2 + north) < 0) {
        nx = -nx;
        nz = -nz;
      }
      const quad = [[ax, y0, az, 0, 0], [bx, y0, bz, cols, 0], [bx, y0 + h, bz, cols, rows], [ax, y0, az, 0, 0], [bx, y0 + h, bz, cols, rows], [ax, y0 + h, az, 0, rows]];
      for (const [x, y, z, u, v] of quad) {
        wall.pos.push(x!, y!, z!);
        wall.uv.push(plain ? 0.05 : u! + u0, plain ? 0.05 : v! + v0);
        wall.col.push(tmp.r * shade[i]!, tmp.g * shade[i]!, tmp.b * shade[i]!);
        wall.nor.push(nx, 0, nz);
      }
    }
    if (!roofed) return;
    // From above, the roof is most of what you see of a building: gravel and pale membrane, warmed by the walls' own colour.
    roofTone.set(plain ? color : '#cbc4b5').lerp(tmp, 0.38).multiplyScalar(0.86);
    // (Wound to face up: seen from its back, a two-sided surface is lit from below, and every roof in town was nearly black.)
    for (const i of [0, 1, 2, 0, 2, 3]) {
      top.pos.push(cs[i]![0], y0 + h, cs[i]![1]);
      top.col.push(roofTone.r, roofTone.g, roofTone.b);
      top.nor.push(0, 1, 0);
    }
    for (const i of [0, 2, 1, 0, 3, 2]) {
      roofCap.pos.push(cs[i]![0], y0 + h, cs[i]![1]);
      roofCap.rise.push(1);
    }
    for (let i = 0; i < 4; i++) {
      const [ax, az] = cs[i]!;
      const [bx, bz] = cs[(i + 1) % 4]!;
      for (const [x, z, up] of [[ax, az, 0], [bx, bz, 0], [bx, bz, 1], [ax, az, 0], [bx, bz, 1], [ax, az, 1]]) {
        roofCap.pos.push(x!, y0 + h, z!);
        roofCap.rise.push(up!);
      }
    }
  };
  /** Those with a pitched roof of red tile, which goes on once there is something to draw it with. */
  const tiled: [east: number, north: number, w: number, d: number, h: number, turn: number, color: string][] = [];
  /** A building: the main slab, usually with something on the roof. */
  const raise = (east: number, north: number, w: number, d: number, h: number, turn: number, color: string, style: string = 'slab') => {
    if (style === 'stepped') {
      box(east, north, w, d, h * 0.62, turn, color);
      box(east, north, w * 0.5, d * 0.85, h * 0.38, turn, color, h * 0.62);
      return;
    }
    box(east, north, w, d, h, turn, color);
    if (style === 'tiled') tiled.push([east, north, w, d, h, turn, color]);
    if (style === 'stacks') {
      for (let i = 0; i < 4; i++) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.16, 8), flat('#e3ddd0'));
        stack.position.set(east + (i - 1.5) * 0.02 * Math.cos(turn), h + 0.08, -(north + (i - 1.5) * 0.02 * Math.sin(turn)));
        scene.add(stack);
      }
    } else if (style === 'dome') {
      const cupola = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#a9d6e2', flatShading: true, transparent: true, opacity: 0.85 }));
      cupola.position.set(east, h, -north);
      scene.add(cupola);
    } else if (h > 0.06 && rand() < 0.6) {
      box(east + (rand() - 0.5) * w * 0.3, north + (rand() - 0.5) * d * 0.3, w * (0.25 + rand() * 0.2), d * (0.35 + rand() * 0.2), 0.012 + rand() * 0.012, turn, color, h, true);
    }
  };

  /** Whether a building's rectangle touches a landmark's oval footprint, with a little air around it. */
  const overlaps = (m: Landmark, foot: readonly [number, number], east: number, north: number, w: number, d: number, turn: number) => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const mc = Math.cos(m.turn ?? 0);
    const ms = Math.sin(m.turn ?? 0);
    // Walk the rectangle's edge; the footprints are far bigger than any building, so none can hide inside one untouched.
    for (let i = 0; i < 16; i++) {
      const t = (i % 4) / 4 - 0.5;
      const side = i >> 2;
      const u = (side === 0 ? t : side === 1 ? 0.5 : side === 2 ? -t : -0.5) * w;
      const v = (side === 0 ? -0.5 : side === 1 ? t : side === 2 ? 0.5 : -t) * d;
      const pe = east + u * c - v * s - m.east;
      const pn = north + u * s + v * c - m.north;
      if (Math.hypot((pe * mc + pn * ms) / (foot[0] + 0.02), (pn * mc - pe * ms) / (foot[1] + 0.02)) < 1) return true;
    }
    return false;
  };

  // First the ones people would recognise, where they really stand. Anything
  // closer to the center than the Capitol model's own footprint is nudged out
  // to the edge of the square along the same bearing.
  const SQUARE = 0.3 * CAP + 0.06;
  const named: { name: string; east: number; north: number; h: number; w: number; d: number; turn: number }[] = [];
  const inFull: { look: keyof typeof LOOKS; east: number; north: number; w: number; d: number; h: number; turn: number }[] = [];
  const walk = shape.promenade;
  for (const b of shape.buildings ?? []) {
    const r = Math.hypot(b.east, b.north);
    let k = r < 0.25 && r > 0 ? (SQUARE + r * 0.5) / r : 1;
    // The isthmus is narrow: if the nudge put it in the lake, walk it back to dry land.
    while (k > 0.3 && wet(b.east * k, b.north * k, 0.06)) k -= 0.04;
    let east = b.east * k;
    let north = b.north * k;
    const turn = b.turn ?? (r < 1.3 ? shape.gridTurn : 0);
    let w = b.w * 1.15;
    let d = b.d * 1.15;
    // The stadium and the arenas are drawn larger than life too, so a real
    // neighbour can land inside one. Step it straight away until it stands clear.
    for (const m of shape.landmarks) {
      const reach = SITES[m.kind]?.solid ?? SITES[m.kind]?.reach;
      const foot = FOOT[m.kind] ?? (reach ? ([reach, reach] as const) : undefined);
      if (!foot) continue;
      const far = Math.hypot(east - m.east, north - m.north) || 1;
      const de = (east - m.east) / far;
      const dn = (north - m.north) / far;
      for (let n = 0; n < 60 && overlaps(m, foot, east, north, w, d, turn); n++) {
        east += de * 0.01;
        north += dn * 0.01;
      }
    }
    if (shape.square && b.turn === undefined && Math.hypot(east, north) < 0.6) {
      // Clear of the streets round the square.
      for (let n = 0; n < 12; n++) {
        const [u, v] = onGrid(east, north);
        const over = Math.min(RING + 0.024 - (Math.abs(u) - w / 2), RING + 0.024 - (Math.abs(v) - d / 2));
        if (over <= 0) break;
        const [e, m] = Math.abs(u) - w / 2 > Math.abs(v) - d / 2 ? offGrid(Math.sign(u) * 0.01, 0) : offGrid(0, Math.sign(v) * 0.01);
        if (wet(east + e, north + m, 0.035)) {
          // No room between the street and the lake: a shallower building, then.
          if (Math.abs(e * Math.cos(turn) + m * Math.sin(turn)) > 0.005) w -= Math.min(over * 2, w * 0.4);
          else d -= Math.min(over * 2, d * 0.4);
          break;
        }
        east += e;
        north += m;
      }
    }
    if (walk) {
      // And of the walking street: back it off until its nearest corner is behind the shops.
      for (let n = 0; n < 30; n++) {
        const at = alongStreet(walk, east, north);
        const a = turn - at.turn;
        const deep = (Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * d) / 2;
        if (at.x < -0.06 || at.x > at.length + (walk.mall ?? 0) || Math.abs(at.z) - deep > SHOPS + 0.006) break;
        const s = at.z < 0 ? 0.01 : -0.01;
        east += Math.sin(at.turn) * s;
        north -= Math.cos(at.turn) * s;
      }
    }
    // Nothing beside the square may stand up into the dome's part of the sky.
    const h = b.h * (Math.hypot(east, north) < 0.5 ? 0.84 : 0.95);
    // One that is drawn in full later throws its dice all the same, unseen: the rest of the town then stays where it was.
    ghost = Boolean(b.look);
    raise(east, north, w, d, h, turn, b.color, b.style);
    ghost = false;
    if (b.look) inFull.push({ look: b.look, east, north, w, d, h, turn });
    named.push({ name: b.name, east, north, h, w, d, turn });
  }
  const stops = (walk?.stops ?? []).map((s) => ({ ...s, ...stopAt(walk!, s) }));
  const taken = (east: number, north: number, pad: number) =>
    stops.some((s) => Math.hypot(s.east - east, s.north - north) < Math.max(s.w, s.depth) / 2 + 0.045) || named.some((b) => Math.hypot(b.east - east, b.north - north) < pad) || shape.landmarks.some((m) => m.kind !== 'woods' && Math.hypot(m.east - east, m.north - north) < Math.max(SITES[m.kind]?.reach ?? pad + 0.06, pad));

  /** Is this spot within `pad` of a named building's own walls? */
  const against = (east: number, north: number, pad: number) => named.some((b) => {
    const [e, n] = [east - b.east, north - b.north];
    const [c, s] = [Math.cos(b.turn), Math.sin(b.turn)];
    return Math.abs(e * c + n * s) < b.w / 2 + pad && Math.abs(n * c - e * s) < b.d / 2 + pad;
  });
  /** Is it on the street everyone walks, or where its shops and its green are? */
  const onWalk = (east: number, north: number, pad: number) => {
    if (!walk) return false;
    const { x, z, length } = alongStreet(walk, east, north);
    return x > -0.04 && x < length + (walk.mall ?? 0) + pad && Math.abs(z) < (x < length ? SHOPS : 0.05) + pad;
  };
  // The neighbourhoods' shopping streets (scene-main.ts), and the houses that stand among their shops. Their own dice, as
  // with everything added since: the rest of the town stays where it was.
  const mains = (shape.mainStreets ?? []).map((m, i) => planMain(m, roads.map((r) => r.slice(1)), (east, north) =>
    !wet(east, north, 0.012) && !onRiver(east, north, 0.052) && !quiet(east, north) && !against(east, north, 0.03) && !onRoad(east, north, 0.036), seeded(1846 + i)));
  const onMain = besideMain(mains);
  const quarterAt = (east: number, north: number) => shape.quarters?.find((q) => {
    for (let i = 0; i + 3 < q.line.length; i += 2) {
      const [ax, ay, bx, by] = [q.line[i]!, q.line[i + 1]!, q.line[i + 2]!, q.line[i + 3]!];
      const t = Math.max(0, Math.min(1, ((east - ax) * (bx - ax) + (north - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      if (Math.hypot(ax + (bx - ax) * t - east, ay + (by - ay) * t - north) < q.reach) return true;
    }
    return false;
  })?.style;
  /** A long building under a hipped roof of red tile, as the older half of the campus has. */
  const hall = (east: number, north: number, w: number, d: number, h: number, turn: number, color: string, tile: string, y0 = 0, plain = false) => {
    box(east, north, w, d, h, turn, color, y0, plain, false);
    const [a, b, up, ridge] = [w / 2 + 0.003, d / 2 + 0.003, Math.min(w, d) * 0.36, Math.max(0, (w - d) / 2)];
    const k = pitched.at(east, north, turn, y0 + h);
    const [A, B, C, D, P, Q] = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-ridge, up, 0], [ridge, up, 0]];
    const deep = w >= d;
    if (!deep) [P![0], P![2], Q![0], Q![2]] = [0, -(d - w) / 2, 0, (d - w) / 2];
    k.solid((deep ? [A, B, Q, A, Q, P, C, D, P, C, P, Q, B, C, Q, D, A, P] : [A, B, P, B, C, Q, B, Q, P, C, D, Q, D, A, P, D, P, Q]).flatMap((p) => p!), tile);
  };
  for (const [east, north, w, d, h, turn] of tiled) {
    const k = pitched.at(east, north, turn, h);
    k.gable(0, 0, 0, Math.max(w, d) + 0.006, Math.min(w, d) * 0.3, Math.min(w, d) + 0.008, '#b9553c', d > w ? Math.PI / 2 : 0);
  }
  /** Houses that belong to a neighbourhood with a look of its own: taller, painted, with a porch. */
  const painted: { east: number; north: number; turn: number }[] = [];

  // Then everything else, on the street grid, block after block from shore to
  // shore: mid-rises packed around the square, three and four stories beyond
  // them, and low roofs out to where the houses take over. From the air,
  // downtown Madison has no gaps, so neither does this.
  const gc = Math.cos(shape.gridTurn);
  const gs = Math.sin(shape.gridTurn);
  const TONES = ['#d9cbb0', '#c9b48f', '#cfc6b8', '#b9b6ad', '#e3ddd0', '#8f4a3a', '#7d3f33', '#d39a78', '#8fa3b3', '#b7a58c', '#e0d6c2', '#c7b8a2'];
  const BRICK = ['#a8553f', '#b86b4a', '#c9a889', '#d9cfc0', '#8f4a3a', '#c2a184'];
  const SANDSTONE = ['#e2cfa6', '#d3bb8e', '#ead9b8', '#c9a982', '#dcc49a'];
  const TILE = ['#b9553c', '#c4644a', '#a84a35', '#bf6a4c'];
  const WAREHOUSE = ['#b5614a', '#c47a58', '#a3503d', '#d0a07c', '#bd7050'];
  /** Where each of these stands, so the houses further out don't land on them. */
  const built: [number, number][] = [];
  /** And of those, the ones that were really put up: the rest are gaps for a house to fill. */
  const stood: [number, number][] = [];
  const STEP = 0.082;
  const EDGE = 1.75;
  for (let u = -EDGE; u <= EDGE; u += STEP) {
    for (let v = -EDGE; v <= EDGE; v += STEP) {
      const east = u * gc - v * gs + (rand() - 0.5) * 0.012;
      const north = u * gs + v * gc + (rand() - 0.5) * 0.012;
      const d = Math.hypot(east, north);
      const ring = Math.max(Math.abs(u), Math.abs(v));
      if (ring < SQUARE + 0.01 || d > EDGE || wet(east, north, 0.05) || quiet(east, north) || taken(east, north, 0.085) || onRoad(east, north, 0.045) || onRiver(east, north, 0.055) || onWalk(east, north, 0.034)) continue;
      const quarter = quarterAt(east, north);
      ghost = onMain(east, north, 0.048) || onTrack(east, north, 0.056);
      if (quarter === 'painted' && d > 0.7) {
        if (wet(east, north, 0.085)) continue; // a strip of beach
        // Porches face the street, so they all look the same way or straight back at it.
        if (rand() > 0.05) painted.push({ east, north, turn: shape.gridTurn + (rand() < 0.5 ? 0 : Math.PI) });
        continue;
      }
      built.push([east, north]);
      // Thin out only toward the edge, where yards and trees start to show between the roofs.
      if (rand() < 0.04 + Math.max(0, d - 0.9) * 0.45) continue;
      const core = d < 0.62;
      const h = core ? (rand() < 0.45 ? 0.07 + rand() * 0.06 : 0.035 + rand() * 0.04) : d < 1.05 ? 0.025 + rand() * 0.045 + (rand() < 0.12 ? 0.04 : 0) : 0.016 + rand() * 0.026;
      const long = 0.052 + rand() * 0.02;
      const short = 0.04 + rand() * 0.022;
      const along = rand() < 0.5;
      if (quarter === 'campus' && rand() < 0.72) {
        const [w, dd, hh] = [0.064 + rand() * 0.012, 0.036 + rand() * 0.008, 0.026 + rand() * 0.024];
        hall(east, north, along ? w : dd, along ? dd : w, hh, shape.gridTurn, pick(SANDSTONE), pick(TILE));
        if (!ghost) stood.push([east, north]);
        continue;
      }
      if (!ghost) stood.push([east, north]);
      if (quarter === 'warehouse' && rand() < 0.78) {
        // Brick, broad and low, with a row of skylights standing up along the roof.
        const hh = 0.03 + rand() * 0.016;
        const [w, dd] = [0.074, 0.056 + rand() * 0.01];
        box(east, north, along ? w : dd, along ? dd : w, hh, shape.gridTurn, pick(WAREHOUSE));
        box(east, north, along ? w * 0.7 : 0.014, along ? 0.014 : w * 0.7, 0.009, shape.gridTurn, '#c9d6da', hh, true);
        continue;
      }
      raise(east, north, along ? long : short, along ? short : long, h, shape.gridTurn, pick(quarter === 'campus' ? BRICK : TONES), core && h > 0.1 && rand() < 0.2 ? 'stepped' : 'slab');
    }
  }
  ghost = false;
  // The middles of the towns around, the same way: a few blocks of low storefronts.
  const districts = shape.districts ?? [];
  for (const t of districts) {
    const turn = t.turn ?? 0;
    const lot = t.lot ?? 0.074;
    const n = Math.floor(t.radius / lot);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const [u, v] = [i * lot, j * lot];
        const east = t.east + u * Math.cos(turn) - v * Math.sin(turn);
        const north = t.north + u * Math.sin(turn) + v * Math.cos(turn);
        const d = Math.hypot(u, v) / t.radius;
        if (d > 1 || wet(east, north, 0.05) || quiet(east, north) || taken(east, north, 0.07) || onRoad(east, north, 0.012 + lot * 0.45) || rand() < d * 0.3) continue;
        const h = t.h[0] + (t.h[1] - t.h[0]) * (1 - d * 0.6) * (0.35 + rand() * 0.65);
        raise(east, north, lot * (0.6 + rand() * 0.24), lot * (0.54 + rand() * 0.24), h, turn, pick(t.colors ?? TONES));
      }
    }
  }
  const inDistrict = (east: number, north: number) => districts.some((t) => Math.hypot(east - t.east, north - t.north) < t.radius + 0.03);

  // The smaller landmarks (scene-landmarks.ts). Whatever of them faces the sky takes the snow.
  const siteMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  siteMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, snowUniforms);
    shader.vertexShader = 'varying float vSky;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSky = abs(normal.y);');
    shader.fragmentShader = 'uniform float snowCover; uniform vec3 snowTint; varying float vSky;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, snowTint, snowCover * 0.88 * smoothstep(0.35, 0.75, vSky));`);
  };
  const townKit = {
    block: (east: number, north: number, w: number, d: number, h: number, turn: number, color: string, y0: number, plain: boolean, roofed: boolean) => box(east, north, w, d, h, turn, color, y0, plain, roofed),
    lamp: (east: number, y: number, north: number, color: string, size: number) => { lamps.push({ x: east, y, z: -north, color, size }); },
  };
  const sites = addSites(shape.landmarks, siteMat, townKit);
  if (sites) scene.add(sites);
  panes = seeded(1901);
  addMainStreets({ scene, plans: mains, mat: siteMat, town: townKit, rand: seeded(1893), lit });
  panes = rand;
  if (walk) addPromenade({ scene, walk, mat: siteMat, town: townKit, rand, lit, free: (east, north) => !against(east, north, 0.021) && !onRoad(east, north, 0.036) });
  for (const m of shape.landmarks) {
    // The hall on the lake, buff stone and red tile. (Bascom, at the top of its hill, is in scene-civic.ts.)
    if (m.kind === 'union') {
      const [c, sn] = [Math.cos(m.turn ?? 0), Math.sin(m.turn ?? 0)];
      const off = (x: number, z: number): [number, number] => [m.east + x * c + z * sn, m.north + x * sn - z * c];
      hall(...off(-0.05, 0), 0.056, 0.13, 0.046, m.turn ?? 0, '#e6d3ab', '#b9553c', 0, true); // (their windows are its own: scene-marquee.ts)
      hall(...off(-0.036, 0), 0.05, 0.05, 0.056, m.turn ?? 0, '#ecdcb8', '#b9553c', 0, true);
    } else if (m.kind === 'hall') for (let i = 0; i < 2; i++) panes(); // (its walls used to throw these dice: thrown still, so that all the rest stays where it was)
  }
  drawTrack(pitched.at(0, 0), track, (east, north) => !bridge?.on(east, north), (east, north) => railTop(bridge?.height(east, north) ?? 0, wet(east, north, 0.02)));
  const pitches = pitched.mesh(siteMat);
  if (pitches) scene.add(pitches);

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wall.pos, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wall.uv, 2));
  wallGeo.setAttribute('color', new THREE.Float32BufferAttribute(wall.col, 3));
  wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wall.nor, 3));
  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(top.pos, 3));
  topGeo.setAttribute('color', new THREE.Float32BufferAttribute(top.col, 3));
  topGeo.setAttribute('normal', new THREE.Float32BufferAttribute(top.nor, 3));
  scene.add(new THREE.Mesh(wallGeo, towerMat), new THREE.Mesh(topGeo, roofTopMat));
  // The same roofs again, a hair higher and white: shown when there is snow on them.
  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofCap.pos.slice(), 3));
  {
    // The top is the brightest part of a slab of snow and its edges a shade under it. Left to the light alone, a low
    // sun makes the sunward edge brighter than the top, and the roof reads as a bowl with a rim.
    const tone = new Float32Array(roofCap.rise.length * 3);
    for (let v = 0; v < roofCap.rise.length; v += 6) tone.fill(v % 30 === 0 ? 1 : 0.7, v * 3, (v + 6) * 3);
    capGeo.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  }
  const snowCaps = new THREE.Mesh(capGeo, flat('#ffffff', { vertexColors: true, emissive: '#aab4c0', emissiveIntensity: 0.22, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  snowCaps.position.y = 0.0015;
  snowCaps.visible = false;
  scene.add(snowCaps);
  let placed = 0;

  // Neighborhoods: small houses with pitched roofs, thinning toward the edge of town.
  // Two windows to a wall, lit after dark.
  const homeMap = tile(64, (x) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#6a7884';
    for (const at of [10, 40]) x.fillRect(at, 16, 14, 26);
  });
  const homeGlow = tile(64, (x) => {
    x.fillStyle = '#2b1d0c';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#ffd08a';
    for (const at of [10, 40]) x.fillRect(at, 16, 14, 26);
  });
  const houseMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true, map: homeMap, emissive: '#ffffff', emissiveMap: homeGlow, emissiveIntensity: 0 });
  lit.push({ m: houseMat, k: 0.8 });
  const roofMat = flat('#ffffff');
  const HOUSES = painted.length + (lowMemory ? 2000 : 3400);
  // The neighbourhoods near the middle are filled in besides (below), up to this many more.
  const MORE = !mains.length ? 0 : lowMemory ? 900 : 2400;
  const houses = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.03, 0.038), houseMat, HOUSES + MORE);
  const roofGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.052, 3, 1);
  roofGeo.rotateZ(Math.PI / 2);
  roofGeo.scale(1, 0.55, 1);
  const roofs = new THREE.InstancedMesh(roofGeo, roofMat, HOUSES + MORE);
  const roofTints: string[] = [];
  const chimneys: { x: number; z: number }[] = [];
  placed = 0;
  // With the map's count of streets, each square gets its share: a neighborhood fills up, a farm road gets a house or two.
  const squares: { east: number; north: number; upTo: number }[] = [];
  let shares = 0;
  town?.rows.forEach((row, r) => [...row].forEach((digit, c) => {
    const [east, north] = [town.east + c * town.cell, town.north + r * town.cell];
    // Beyond ten miles or so nobody sees them, and a road with three houses on it isn't a neighborhood.
    if (Number(digit) < 1 || Math.hypot(east, north) > 11.6) return;
    squares.push({ east, north, upTo: (shares += Number(digit) < 3 ? 0.35 : Number(digit)) });
  }));
  const lots = new Map<string, [number, number]>();
  const LOT = 0.075;
  /** Whether a house already stands within a lot's width. */
  const crowded = (east: number, north: number) => {
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const o = lots.get(`${Math.floor(east / LOT) + i},${Math.floor(north / LOT) + j}`);
        if (o && Math.hypot(o[0] - east, o[1] - north) < LOT) return true;
      }
    }
    return false;
  };
  const PAINT = ['#e8b84a', '#6f9fb5', '#d9785a', '#8fb58a', '#a98bb5', '#f0e2c0', '#5f8f8a', '#e59a8a', '#c9d3a0', '#7f8fc0', '#f4ead8'];
  const porches: THREE.Matrix4[] = [];
  let homes = 0;
  /** Is it within `pad` of a building that is drawn in full? */
  const within = (east: number, north: number, pad: number) => inFull.some((b) => {
    const [e, n, c, sn] = [east - b.east, north - b.north, Math.cos(b.turn), Math.sin(b.turn)];
    return Math.abs(e * c + n * sn) < b.w / 2 + pad && Math.abs(n * c - e * sn) < b.d / 2 + pad;
  });
  const hemmed = (east: number, north: number) => within(east, north, 0.045) || onTrack(east, north, 0.05) || shape.landmarks.some((m) => m.kind === 'ground' && Math.hypot(east - m.east, north - m.north) < 0.14);
  /** One house. `tall` stretches it upward; the painted ones have a porch across the front. */
  const settle = (east: number, north: number, turn: number, s: number, tall: number, color: string, roof: string, porch: boolean, dice = rand) => {
    placed++;
    const glow = dice() < 0.55 ? WINDOW[Math.floor(dice() * WINDOW.length)]! : null;
    // Where a shopping street has since been built, the house that stood there is gone (but the dice were rolled for it).
    if (dice === rand && onMain(east, north, 0.048)) return;
    // The same for the ones that would stand against a building drawn in full, the wall of the city ground, or on the railroad.
    if (hemmed(east, north)) return;
    dummy.position.set(east, 0.015 * s * tall, -north);
    dummy.scale.set(s, s * tall, s);
    dummy.rotation.set(0, turn, 0);
    dummy.updateMatrix();
    houses.setMatrixAt(homes, dummy.matrix);
    houses.setColorAt(homes, tmp.set(color));
    dummy.position.y = (0.03 * tall + 0.007 * tall) * s;
    dummy.updateMatrix();
    roofs.setMatrixAt(homes, dummy.matrix);
    if (porch) {
      dummy.position.y = 0;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      porches.push(dummy.matrix.clone());
    }
    roofTints.push(roof);
    chimneys.push({ x: east, z: -north });
    roofs.setColorAt(homes, tmp.set(roof));
    if (glow) lamps.push({ x: east, y: 0.03, z: -north, color: glow, size: 0.03 });
    stood.push([east, north]);
    homes++;
  };
  const SHINGLE = ['#94705c', '#757d85', '#a5604c', '#857b6e'];
  for (const [e, n] of [...built, ...painted.map((h) => [h.east, h.north] as [number, number])]) lots.set(`${Math.floor(e / LOT)},${Math.floor(n / LOT)}`, [e, n]);
  for (const h of painted) settle(h.east, h.north, h.turn, 1.08 + rand() * 0.2, 1.3, pick(PAINT), pick(SHINGLE), true);
  for (let tries = 0; placed < HOUSES && tries < HOUSES * 10; tries++) {
    let east: number;
    let north: number;
    if (squares.length) {
      const at = rand() * shares;
      let [lo, hi] = [0, squares.length - 1];
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (squares[mid]!.upTo < at) lo = mid + 1;
        else hi = mid;
      }
      east = squares[lo]!.east + rand() * town!.cell;
      north = squares[lo]!.north + rand() * town!.cell;
    } else {
      const far = Math.sqrt(rand()) * shape.urbanRadius;
      const a = rand() * Math.PI * 2;
      if (rand() < (far / shape.urbanRadius) ** 2 * 0.7) continue;
      east = Math.cos(a) * far;
      north = Math.sin(a) * far;
    }
    const r = Math.hypot(east, north);
    if (r < 1.25 || crowded(east, north) || wet(east, north, 0.07) || quiet(east, north) || onRoad(east, north, 0.045) || onRiver(east, north, 0.055) || inDistrict(east, north) || taken(east, north, 0.12)) continue;
    lots.set(`${Math.floor(east / LOT)},${Math.floor(north / LOT)}`, [east, north]);
    const turn = (r < 2.6 ? shape.gridTurn : 0) + (rand() < 0.5 ? 0 : Math.PI / 2);
    const old = quarterAt(east, north) === 'painted';
    const s = 0.9 + rand() * (old ? 0.25 : 0.5); // (a porch takes room too)
    settle(east, north, turn, s, old ? 1.3 : 1, pick(old ? PAINT : ['#e8dfd0', '#d8c7a8', '#c9d3d8', '#e3c9b0', '#b9c4a8', '#d6b8a0', '#f0ead8']), pick(SHINGLE), old);
  }
  if (mains.length) {
    // That spreads the houses over eleven miles, which leaves the old neighbourhoods near the middle, where they stand
    // closest, looking half empty. So those are filled in: rows along the street grid, two back to back and then a
    // street, as thick as the map says and thinning into the scatter further out.
    const dice = seeded(1856);
    const one = <T,>(list: T[]): T => list[Math.floor(dice() * list.length)]!;
    const yards = new Map<string, [number, number][]>();
    const key = (e: number, n: number) => `${Math.floor(e / 0.08)},${Math.floor(n / 0.08)}`;
    const claim = (e: number, n: number) => { const k = key(e, n); const l = yards.get(k); if (l) l.push([e, n]); else yards.set(k, [[e, n]]); };
    const near = (e: number, n: number) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (yards.get(key(e + i * 0.08, n + j * 0.08))?.some((o) => Math.hypot(o[0] - e, o[1] - n) < 0.063)) return true;
      return false;
    };
    for (const at of stood) claim(...at);
    for (const m of mains) for (const h of m.homes) {
      settle(h.east, h.north, h.turn, 1.02 + dice() * 0.1, 1.3, one(PAINT), one(SHINGLE), true, dice);
      claim(h.east, h.north);
    }
    const FAR = lowMemory ? 3.2 : 4.4;
    const spots: { east: number; north: number; turn: number; r: number }[] = [];
    // Downtown's grid runs with the isthmus; a couple of miles out the streets square up to the compass.
    for (const turn of [shape.gridTurn, 0]) {
      const [c, sn] = [Math.cos(turn), Math.sin(turn)];
      for (let row = -Math.ceil(FAR / 0.1025); row <= FAR / 0.1025; row++) {
        for (let u = -FAR; u <= FAR; u += 0.076) {
          const v = row * 0.1025 + (row % 2 ? -0.009 : 0.009);
          const [east, north] = [u * c - v * sn + (dice() - 0.5) * 0.01, u * sn + v * c + (dice() - 0.5) * 0.01];
          const r = Math.hypot(east, north);
          if (r > FAR || (r < 2.6) !== (turn !== 0)) continue;
          // Every house faces its street, and the row behind it faces the next one.
          spots.push({ east, north, turn: turn + (row % 2 ? 0 : Math.PI), r });
        }
      }
    }
    // The map counts streets, and an old neighbourhood of long blocks is as full of houses as one of short ones.
    const thick = (digit: number) => (digit < 0.2 ? digit : Math.min(0.94, digit ** 0.55 * 1.02));
    // Nearest first, so that if they run out it is at the edge.
    for (const { east, north, turn, r } of spots.sort((a, b) => a.r - b.r)) {
      if (homes >= HOUSES + MORE) break;
      const quarter = quarterAt(east, north);
      const roll = dice();
      if (r < 0.9 || quarter === 'campus' || (quarter === 'warehouse' && r < 1.5)) continue;
      if (roll > thick(settled(east, north)) * Math.min(1, Math.max(0.12, (FAR - r) / 1.5))) continue;
      if (near(east, north) || onMain(east, north, 0.028) || wet(east, north, 0.07) || quiet(east, north) || onRoad(east, north, 0.045) || onRiver(east, north, 0.055) || onWalk(east, north, 0.05) || inDistrict(east, north) || taken(east, north, 0.11)) continue;
      const old = quarter === 'painted';
      settle(east, north, turn, old ? 0.98 + dice() * 0.16 : 0.9 + dice() * 0.2, old ? 1.3 : 1.08, one(old ? PAINT : ['#e8dfd0', '#d8c7a8', '#c9d3d8', '#e3c9b0', '#b9c4a8', '#d6b8a0', '#f0ead8', '#a9bcc6', '#d9b98c']), one(SHINGLE), old, dice);
      claim(east, north);
    }
  }
  houses.count = roofs.count = placed = homes;
  scene.add(houses, roofs);
  if (porches.length) {
    // A deck, a roof over it, and three white posts between.
    const paint = createKit();
    const k = paint.at(0, 0);
    k.box(0, 0.0035, -0.0255, 0.046, 0.002, 0.013, '#e9e2d2');
    k.box(0, 0.0195, -0.0258, 0.049, 0.0022, 0.0145, '#f6f1e6');
    for (const x of [-0.021, 0, 0.021]) k.box(x, 0.0115, -0.0306, 0.0022, 0.016, 0.0022, '#fbf8f0');
    const one = paint.mesh(siteMat)!;
    const row = new THREE.InstancedMesh(one.geometry, siteMat, porches.length);
    porches.forEach((m, i) => row.setMatrixAt(i, m));
    scene.add(row);
  }
  // Snow on the roofs, as a thing with thickness: the same roof again in white, a little wider so it overhangs the
  // eaves, and lifted by however much has fallen, so the roof's own colour shows as a band beneath it.
  const roofSnow = new THREE.InstancedMesh(roofGeo, flat('#f1f4f6'), placed);
  {
    const wider = new THREE.Matrix4().makeScale(1.07, 1, 1.14);
    const at = new THREE.Matrix4();
    for (let i = 0; i < placed; i++) {
      roofs.getMatrixAt(i, at);
      roofSnow.setMatrixAt(i, at.multiply(wider));
    }
  }
  roofSnow.visible = false;
  scene.add(roofSnow);

  // Out past the edge of town: red barns and silos. It is Wisconsin.
  const barnMat = flat('#a63a2e');
  const barns = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.07, 0.08), barnMat, 26);
  const barnRoofGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.125, 3, 1);
  barnRoofGeo.rotateZ(Math.PI / 2);
  barnRoofGeo.scale(1, 0.6, 1);
  const barnRoofMat = flat('#5b5f66');
  const barnRoofs = new THREE.InstancedMesh(barnRoofGeo, barnRoofMat, 26);
  const silos = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 8), flat('#d9dcd6'), 26);
  placed = 0;
  for (let tries = 0; placed < 26 && tries < 900; tries++) {
    const r = (town ? 3.5 : shape.urbanRadius + 0.8) + rand() * (town ? 9 : 7);
    const a = rand() * Math.PI * 2;
    const east = Math.cos(a) * r;
    const north = Math.sin(a) * r;
    if (wet(east, north, 0.2) || quiet(east, north) || !country(east, north) || hillAt(shape, east, north) > 0.02 || onRoad(east, north, 0.12) || inDistrict(east, north)) continue;
    dummy.position.set(east, 0.035, -north);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, rand() * 3, 0);
    dummy.updateMatrix();
    barns.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = 0.088;
    dummy.updateMatrix();
    barnRoofs.setMatrixAt(placed, dummy.matrix);
    dummy.position.set(east + 0.09, 0.065, -north + 0.03);
    dummy.updateMatrix();
    silos.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  barns.count = barnRoofs.count = silos.count = placed;
  scene.add(barns, barnRoofs, silos);

  // Trees: thick in the parks and preserves, along the streets, and in woodlots beyond.
  interface Tree { east: number; north: number; s: number; conifer: boolean; roll: number; up?: number }
  const forest: Tree[] = [];
  const plant = (east: number, north: number, conifers = 0.16) => {
    // Not in the water, not on the airfield, and not inside a stadium or on top of a named building.
    if (wet(east, north, 0.03) || inField(east, north) || taken(east, north, 0.14) || onRoad(east, north, 0.05) || onWalk(east, north, 0.05) || inDistrict(east, north)) return;
    // A prairie is a place without trees, give or take one.
    if (groundAt(shape, east, north, 0.9) && rand() < 0.95) return;
    // Beside a small landmark the trees are small too, and stand back from it, or nobody would find it.
    const beside = shape.landmarks.reduce((near, m) => (SITES[m.kind] ? Math.min(near, Math.hypot(m.east - east, m.north - north) - SITES[m.kind]!.reach) : near), Infinity);
    if (beside < 0.035) return;
    // Nor over the roofs downtown: there the buildings are the tall things.
    const amongRoofs = Math.min(1, 0.62 + Math.max(0, Math.hypot(east, north) - 1.1) * 0.35);
    forest.push({ east, north, s: (0.7 + rand() * 0.8) * (beside < 0.3 ? 0.42 : amongRoofs), conifer: rand() < conifers, roll: rand() });
  };
  for (const m of shape.landmarks) {
    if (m.kind !== 'woods') continue;
    const r = m.radius ?? 0.3;
    for (let i = 0; i < Math.round((r * r * 300 + 8) * (m.trees ?? 1)); i++) {
      const d = Math.sqrt(rand()) * r;
      const a = rand() * Math.PI * 2;
      plant(m.east + Math.cos(a) * d, m.north + Math.sin(a) * d, 0.22);
    }
  }
  for (let i = 0; i < 24; i++) {
    // Old trees along the four sides of the square's lawn, clear of the wings at its corners.
    const side = i % 4;
    const t = (Math.floor(i / 4) - 2.5) * 0.036;
    const r = 0.212 * CAP;
    const [east, north] = offGrid(side === 0 ? r : side === 1 ? -r : t, side === 2 ? r : side === 3 ? -r : t);
    forest.push({ east, north, s: 0.25, conifer: false, roll: rand(), up: KNOLL });
  }
  for (let i = 0; i < (town ? 1500 : 700); i++) {
    const r = 0.45 + Math.sqrt(rand()) * (town ? 9.5 : shape.urbanRadius + 0.6);
    const a = rand() * Math.PI * 2;
    if (r < 1.3 && rand() < 0.6) continue;
    if (town && country(Math.cos(a) * r, Math.sin(a) * r)) continue;
    plant(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let lot = 0; lot < (town ? 90 : 60); lot++) {
    const r = (town ? 3.5 : shape.urbanRadius + 0.5) + rand() * (town ? 14 : 12);
    const a = rand() * Math.PI * 2;
    if (!country(Math.cos(a) * r, Math.sin(a) * r)) continue;
    for (let i = 0; i < 8 + rand() * 14; i++) plant(Math.cos(a) * r + (rand() - 0.5) * 1.1, Math.sin(a) * r + (rand() - 0.5) * 0.7, 0.3);
  }
  for (const h of shape.hills ?? []) {
    // Oaks on the shoulders of the hills.
    for (let i = 0; i < Math.round(h.radius * (lowMemory ? 6 : 10)); i++) {
      const d = (0.05 + Math.sqrt(rand()) * 0.5) * h.radius;
      const a = rand() * Math.PI * 2;
      forest.push({ east: h.east + Math.cos(a) * d, north: h.north + Math.sin(a) * d, s: 0.6 + rand() * 0.5, conifer: rand() < 0.2, roll: rand() });
    }
  }
  if (mains.length) {
    // Among the houses near the middle the trees come down to a size to stand in a yard, and there are more of them.
    const parks = shape.landmarks.filter((m) => m.kind === 'woods');
    const yard = (east: number, north: number) => Math.hypot(east, north) < 4.4 && settled(east, north) > 0.25 && !parks.some((m) => Math.hypot(m.east - east, m.north - north) < (m.radius ?? 0.3) + 0.03);
    for (const t of forest) if (!t.up && yard(t.east, t.north) && Math.hypot(t.east, t.north) > 1) t.s *= 0.62;
    const dice = seeded(1872);
    for (let i = 0; i < (lowMemory ? 500 : 1100); i++) {
      const [r, a] = [0.9 + Math.sqrt(dice()) * 3.3, dice() * Math.PI * 2];
      const [east, north] = [Math.cos(a) * r, Math.sin(a) * r];
      const tree = { east, north, s: 0.24 + dice() * 0.2, conifer: dice() < 0.12, roll: dice() };
      if (!yard(east, north) || wet(east, north, 0.05) || quiet(east, north) || onRoad(east, north, 0.045) || onRiver(east, north, 0.04) || inDistrict(east, north) || taken(east, north, 0.1) || stood.some((o) => Math.abs(o[0] - east) < 0.047 && Math.abs(o[1] - north) < 0.047 && Math.hypot(o[0] - east, o[1] - north) < 0.047)) continue;
      forest.push(tree);
    }
  }
  // None over the shopping streets, which get small ones of their own, and none up through a roof.
  for (let i = forest.length - 1; i >= 0; i--) if (onMain(forest[i]!.east, forest[i]!.north, 0.045) || within(forest[i]!.east, forest[i]!.north, 0.02) || onTrack(forest[i]!.east, forest[i]!.north, 0.045)) forest.splice(i, 1);
  for (const m of mains) for (const [i, h] of m.homes.entries()) {
    // One at the kerb by each house. (It is on the house's right, a little out from its porch.)
    const [c, sn] = [Math.cos(h.turn), Math.sin(h.turn)];
    forest.push({ east: h.east + 0.032 * c + 0.031 * sn, north: h.north + 0.032 * sn - 0.031 * c, s: 0.17, conifer: false, roll: (i * 0.37) % 1 });
  }
  for (const m of shape.landmarks) for (const [i, [x, z, s, evergreen]] of (SITES[m.kind]?.trees ?? []).entries()) forest.push({ east: m.east + x, north: m.north + z, s, conifer: Boolean(evergreen), roll: (i * 0.37) % 1 });
  const leafMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true, emissive: '#1f3a24', emissiveIntensity: 0.25 });
  const pineMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true, emissive: '#16301f', emissiveIntensity: 0.3 });
  // Trees lean with the real wind, and gusts cross the woods as bands, the way they cross a field of wheat.
  // The bend is applied after each tree is set in its place, so it is the same wind for every one of them;
  // the shadow pass gets the same bend, so a tree and its shadow move together.
  const swayUniforms = { swayTime: { value: 0 }, swayWind: { value: new THREE.Vector3(1, 0, 0) } };
  const sway = <M extends THREE.Material>(mat: M): M => {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, swayUniforms);
      shader.vertexShader = 'uniform float swayTime; uniform vec3 swayWind;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          float swayGust = sin(dot(mvPosition.xz, swayWind.xy) * 2.1 - swayTime * 1.7 + sin(mvPosition.x * 0.7 + mvPosition.z * 0.9) * 2.0) * 0.5 + 0.5;
          float swayFlutter = sin(swayTime * 3.3 + instanceMatrix[3].x * 23.0 + instanceMatrix[3].z * 17.0);
          float swayBend = mvPosition.y * mvPosition.y * 6.0 * swayWind.z * (0.3 + 0.7 * swayGust + 0.22 * swayFlutter);
          mvPosition.xz += swayWind.xy * swayBend;
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    return mat;
  };
  sway(leafMat);
  sway(pineMat);
  const swayDepth = sway(new THREE.MeshDepthMaterial());
  const broad = forest.filter((t) => !t.conifer);
  const pines = forest.filter((t) => t.conifer);
  const crownGeo = new THREE.IcosahedronGeometry(0.075, 0);
  crownGeo.scale(1, 1.15, 1);
  const crowns = new THREE.InstancedMesh(crownGeo, leafMat, broad.length);
  const firs = new THREE.InstancedMesh(new THREE.ConeGeometry(0.06, 0.22, 5), pineMat, pines.length);
  broad.forEach((t, i) => {
    dummy.position.set(t.east, 0.075 * t.s + (t.up ?? hillAt(shape, t.east, t.north) * 0.94), -t.north);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.rotation.set(0, t.roll * 6, 0);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  pines.forEach((t, i) => {
    dummy.position.set(t.east, 0.11 * t.s + hillAt(shape, t.east, t.north) * 0.94, -t.north);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.rotation.set(0, t.roll * 6, 0);
    dummy.updateMatrix();
    firs.setMatrixAt(i, dummy.matrix);
  });
  crowns.customDepthMaterial = firs.customDepthMaterial = swayDepth;
  scene.add(crowns, firs);
  let dressedFor = '';
  /** `snow` is inches on the ground: a little whitens the crowns a little, a lot loads the conifers. */
  const dress = (month: number, snow: number) => {
    const key = `${month}/${snow}`;
    if (key === dressedFor) return;
    dressedFor = key;
    // Bare branches: thinner, see-through crowns from November to March.
    const bare = month >= 11 || month <= 3;
    leafMat.transparent = bare;
    leafMat.opacity = bare ? (month === 11 ? 0.8 : 0.5) : 1;
    leafMat.depthWrite = !bare;
    leafMat.needsUpdate = true;
    const palette = leavesFor(month);
    const white = new THREE.Color('#f2f5f6');
    broad.forEach((t, i) => {
      tmp.set(palette[Math.floor(t.roll * palette.length)]!);
      tmp.lerp(white, 0.6 * (1 - Math.exp(-snow / 3.5)));
      crowns.setColorAt(i, tmp);
    });
    pines.forEach((t, i) => {
      tmp.set(t.roll < 0.5 ? '#2f5d3f' : '#356848');
      tmp.lerp(white, 0.72 * (1 - Math.exp(-snow / 4.5)));
      firs.setColorAt(i, tmp);
    });
  };
  dress(7, 0);

  // ------------------------------------------------------------ things you can touch

  const tappable: THREE.Object3D[] = [];
  const pinHits: THREE.Object3D[] = [];
  let visit: { x: number; z: number; until: number } | null = null;
  const nameTag = textSprite();
  scene.add(nameTag.sprite);
  let nameLife = 0;
  const say = (text: string, at: THREE.Vector3) => {
    nameTag.write(text);
    nameTag.sprite.position.copy(at);
    nameLife = 2.6;
  };
  const touchable = (name: string, east: number, north: number, radius: number, height: number, also?: () => void) => {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), unseen());
    hit.position.set(east, height * 0.5, -north);
    hit.userData.tap = () => {
      say(name, new THREE.Vector3(east, height + 0.22, -north));
      // Go and have a look: the camera visits for a few seconds, then returns to where it was.
      visit = { x: east, z: -north, until: clock + 6.5 };
      also?.();
    };
    tappable.push(hit);
    scene.add(hit);
    return hit;
  };

  // Landmarks.
  const concrete = flat('#cfcac0');
  const pale = new THREE.MeshLambertMaterial({ color: '#ece8de', flatShading: true, emissive: '#ffe7b8', emissiveIntensity: 0 });
  const glass = new THREE.MeshLambertMaterial({ color: '#a9d6e2', flatShading: true, transparent: true, opacity: 0.85, emissive: '#ffe9b0', emissiveIntensity: 0 });
  const gold = new THREE.MeshLambertMaterial({ color: '#e7b93e', flatShading: true, emissive: '#e7b93e', emissiveIntensity: 0.4 });
  lit.push({ m: pale, k: 0.45 }, { m: glass, k: 0.9 });
  const pitchMat = flat('#4f9a4a');
  const infieldMat = flat('#7fa466', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: '#58f08a', fog: false }));
  // Painted all over, and lit up at night: whatever flies.
  const aircraftMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffe7b8', emissiveIntensity: 0 });
  lit.push({ m: aircraftMat, k: 0.22 });
  const airlinerGeo = airliner();
  const aircraft = (scale: number) => {
    const g = new THREE.Mesh(airlinerGeo, aircraftMat);
    g.scale.setScalar(scale);
    return g;
  };
  /** Glass that lights up from inside at night, for the landmarks that draw their own windows. */
  const paneMat = new THREE.MeshLambertMaterial({ color: '#3d6f96', side: THREE.DoubleSide, emissive: '#ffd08a', emissiveIntensity: 0 });
  lit.push({ m: paneMat, k: 0.9 });
  /** Draws a landmark where its builder put it, as one mesh of painted solids and one of windows. */
  const detailed = (g: THREE.Group, turn: number, draw: (k: Kit, panes: Kit) => void, up = 0) => {
    const [solids, panes] = [createKit(townKit), createKit()];
    draw(solids.at(g.position.x, -g.position.z, turn, up), panes.at(g.position.x, -g.position.z, turn, up));
    for (const m of [solids.mesh(siteMat), panes.mesh(paneMat)]) if (m) scene.add(m);
  };
  let airport: Landmark | undefined;
  const terraceChairs = new THREE.Group();
  /** What is out only from April to October, and never under snow. */
  const inSeason: THREE.Mesh[] = [];
  const build: Partial<Record<Landmark['kind'], (g: THREE.Group, m: Landmark) => number>> = {
    stadium(g, m) {
      detailed(g, m.turn ?? 0, (k, panes) => drawStadium(k, panes, FOOT.stadium![0], FOOT.stadium![1]));
      return 0.25;
    },
    arena(g, m) {
      detailed(g, m.turn ?? 0, drawArena, KOHL.up);
      scene.add(hang({ text: 'KOHL CENTER', upright: false, x: 0, y: KOHL.up + KOHL.sign, z: 0, facing: [0, 1], w: 0.05, h: 0.0085, board: '#e6e8e6', edge: '#e6e8e6', ink: '#c5050c' }, [m.east, m.north + KOHL.nose + 0.0008], m.turn ?? 0, lit));
      return 0.2;
    },
    coliseum(g, m) {
      detailed(g, m.turn ?? 0, (_k, panes) => drawColiseumGlass(panes));
      const across = new THREE.Group();
      across.position.set(m.east + EXHIBITION.x, 0, -(m.north + EXHIBITION.z));
      detailed(across, EXHIBITION.turn, (_k, panes) => drawExhibitionGlass(panes));
      return 0;
    },
    prow(g, m) {
      detailed(g, m.turn ?? 0, (_k, panes) => drawMeetingGlass(panes));
      return 0;
    },
    terrace(g, m) {
      // It belongs on the shore, so slide it along its bearing from the center until it meets the water.
      const far = Math.hypot(m.east, m.north) || 1;
      let r = SQUARE + 0.08;
      while (r < 0.9 && !wet((m.east / far) * r, (m.north / far) * r, 0.0)) r += 0.02;
      g.position.set((m.east / far) * (r - 0.03), 0, -(m.north / far) * (r - 0.03));
      detailed(g, m.turn ?? 0, drawTerrace);
      return 0.15;
    },
    union(g, m) {
      const patio = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.008, 0.19), concrete);
      patio.position.set(0.04, 0.018, 0);
      g.add(patio); // (the hall's walls and roof are drawn with the town's buildings)
      detailed(g, m.turn ?? 0, drawUnion);
      const moored = createKit();
      drawMoored(moored.at(m.east, m.north, m.turn));
      const boats = moored.mesh(siteMat)!;
      scene.add(boats);
      inSeason.push(boats);
      // The sunburst chairs: green, yellow, orange. A round back on a small seat, in loose rings
      // around tables, all turned more or less toward the water. They go indoors for the winter.
      const seat = new THREE.BoxGeometry(0.0075, 0.003, 0.0075);
      const back = new THREE.CylinderGeometry(0.0052, 0.0052, 0.0014, 10);
      back.rotateZ(Math.PI / 2);
      const paints = ['#3f9a4a', '#f2c230', '#ee7a2a'].map((c) => flat(c, { emissive: c, emissiveIntensity: 0.3 }));
      const tableMat = flat('#e9e6dc');
      const rand = seeded(1907); // its own dice, so the rest of the town stays where it was
      for (let t = 0; t < 12; t++) {
        const tx = 0.012 + (t % 3) * 0.03 + rand() * 0.008;
        const tz = -0.082 + Math.floor(t / 3) * 0.05 + rand() * 0.01;
        const table = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 8), tableMat);
        table.position.set(tx, 0.026, tz);
        terraceChairs.add(table);
        const around = 3 + Math.floor(rand() * 2);
        for (let k = 0; k < around; k++) {
          const a = Math.PI * 0.55 + (k / around) * Math.PI * 1.4 + rand() * 0.3;
          const paint = paints[Math.floor(rand() * 3)]!;
          const chair = new THREE.Group();
          const s = new THREE.Mesh(seat, paint);
          s.position.y = 0.004;
          const b = new THREE.Mesh(back, paint);
          b.position.set(-0.0042, 0.0092, 0);
          chair.add(s, b);
          chair.position.set(tx + Math.cos(a) * 0.012, 0.022, tz + Math.sin(a) * 0.012);
          chair.rotation.y = -a + Math.PI + (rand() - 0.5) * 0.5;
          terraceChairs.add(chair);
        }
      }
      g.add(terraceChairs);
      return 0.2;
    },
    hall(g, m) {
      const rise = new THREE.Mesh(new THREE.CylinderGeometry(HILL.level, HILL.reach, riseAt(0), 22), lawnMat);
      rise.position.y = riseAt(0) / 2;
      g.add(rise);
      detailed(g, m.turn ?? 0, drawBascom);
      return 0.1;
    },
    tower(g) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.045), flat('#c9bca8'));
      t.position.y = 0.15;
      g.add(t);
      return 0.16;
    },
    glasshouse(_g, m) {
      // (The grounds are drawn with the other small landmarks.) The glass is thin enough to see the palms through.
      const pane = new THREE.MeshLambertMaterial({ color: '#b4dfe8', flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.38, depthWrite: false, emissive: '#e9f0b0', emissiveIntensity: 0 });
      lit.push({ m: pane, k: 0.7 });
      const [panes, gilt, flowers] = [createKit(), createKit(), createKit()];
      drawGlass(panes.at(m.east, m.north, m.turn));
      drawGold(gilt.at(m.east, m.north, m.turn));
      drawFlowers(flowers.at(m.east, m.north, m.turn));
      const gilding = gold.clone();
      gilding.side = THREE.DoubleSide;
      const roof = panes.mesh(pane)!;
      roof.userData.clear = true; // the sun comes through it
      scene.add(roof, gilt.mesh(gilding)!);
      const beds = flowers.mesh(siteMat)!;
      scene.add(beds);
      inSeason.push(beds);
      return 0;
    },
    airport(g, m) {
      airport = m;
      if (!field) {
        // No layout on file: two crossed strips stand in.
        const tarmac = flat('#5a5d62');
        for (const [turn, len] of [[0, 1.5], [1.05, 1.2]] as const) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.006, 0.06), tarmac);
          strip.rotation.y = turn;
          strip.position.y = 0.006;
          g.add(strip);
        }
        return 0.5;
      }
      // The real thing, in world coordinates: mown infield, aprons, taxiways, runways with their markings, the terminal and its tower.
      const lift = (y: number, extra: THREE.MeshLambertMaterialParameters = {}) => ({ polygonOffset: true, polygonOffsetFactor: -y, polygonOffsetUnits: -y, ...extra });
      const area = (ring: number[], y: number, mat: THREE.Material) => {
        const sh = new THREE.Shape();
        for (let i = 0; i < ring.length; i += 2) (i === 0 ? sh.moveTo : sh.lineTo).call(sh, ring[i]!, ring[i + 1]!);
        const geo = new THREE.ShapeGeometry(sh);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = y;
        scene.add(mesh);
      };
      const b = fieldBox!;
      area([b.x0, b.y0, b.x1, b.y0, b.x1, b.y1, b.x0, b.y1], 0.006, infieldMat);
      const concrete2 = flat('#b9b8b0', lift(2));
      for (const ring of field.aprons) area(ring, 0.009, concrete2);
      scene.add(new THREE.Mesh(ribbons(field.taxiways.map((points) => ({ points, width: 0.022 })), 0.012), flat('#8f918d', lift(3))));
      scene.add(new THREE.Mesh(ribbons(field.runways.map((r) => ({ points: r.line, width: 0.062 })), 0.015), flat('#3d4044', lift(4))));
      // Paint: a dashed centerline and the bars at each threshold.
      const paint: { points: number[]; width: number }[] = [];
      for (const r of field.runways) {
        const [ax, ay, bx, by] = r.line as [number, number, number, number];
        const len = Math.hypot(bx - ax, by - ay);
        const ux = (bx - ax) / len;
        const uy = (by - ay) / len;
        for (let d = 0.12; d < len - 0.12; d += 0.07) paint.push({ points: [ax + ux * d, ay + uy * d, ax + ux * (d + 0.03), ay + uy * (d + 0.03)], width: 0.005 });
        for (const end of [0.02, len - 0.045]) {
          for (let k = -2; k <= 2; k++) {
            const ox = -uy * k * 0.011;
            const oy = ux * k * 0.011;
            paint.push({ points: [ax + ux * end + ox, ay + uy * end + oy, ax + ux * (end + 0.025) + ox, ay + uy * (end + 0.025) + oy], width: 0.005 });
          }
        }
        // Edge lights, white down the sides and green across the ends.
        for (let d = 0; d <= len; d += 0.055) {
          for (const side of [-1, 1]) lamps.push({ x: ax + ux * d - uy * side * 0.036, y: 0.03, z: -(ay + uy * d + ux * side * 0.036), color: '#f4f8ff', size: 0.026 });
        }
        for (const end of [0, len]) for (let k = -2; k <= 2; k++) lamps.push({ x: ax + ux * end - uy * k * 0.014, y: 0.03, z: -(ay + uy * end + ux * k * 0.014), color: '#58f08a', size: 0.03 });
      }
      scene.add(new THREE.Mesh(ribbons(paint, 0.018), new THREE.MeshBasicMaterial({ color: '#eef0ea', polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })));
      for (const t of field.taxiways) for (let i = 0; i + 1 < t.length; i += 2) lamps.push({ x: t[i]!, y: 0.025, z: -t[i + 1]!, color: '#5a8cff', size: 0.022 });
      // The terminal, on its own footprint, with the tower beside it.
      const siteFlat = flat('#e4e6e2');
      const gates: { from: [number, number]; to: [number, number] }[] = [];
      let tx = m.east;
      let tn = m.north;
      for (const ring of field.terminals) {
        const sh = new THREE.Shape();
        for (let i = 0; i < ring.length; i += 2) (i === 0 ? sh.moveTo : sh.lineTo).call(sh, ring[i]!, ring[i + 1]!);
        const roofGeo = new THREE.ShapeGeometry(sh);
        roofGeo.rotateX(-Math.PI / 2);
        const roof = new THREE.Mesh(roofGeo, siteFlat);
        roof.position.y = TERMINAL;
        scene.add(roof);
        tx = ring.filter((_, i) => i % 2 === 0).reduce((a, v) => a + v, 0) / (ring.length / 2);
        tn = ring.filter((_, i) => i % 2 === 1).reduce((a, v) => a + v, 0) / (ring.length / 2);
      }
      const tower = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.2, 8), pale);
      shaft.position.y = 0.1;
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.035, 8), glass);
      cab.position.y = 0.215;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.032, 0.012, 8), pale);
      lid.position.y = 0.24;
      beacon.position.y = 0.26;
      tower.add(shaft, cab, lid, beacon);
      tower.position.set(tx + 0.1, 0, -(tn + 0.16));
      scene.add(tower);
      // A few aircraft at the gates, along the walls that face the runways.
      field.terminals[0]?.forEach((e, i, ring) => {
        if (i % 2) return;
        const [n, e2, n2] = [ring[i + 1]!, ring[(i + 2) % ring.length]!, ring[(i + 3) % ring.length]!];
        const len = Math.hypot(e2 - e, n2 - n);
        if (len < 0.08 || (e + e2) / 2 < tx) return;
        const many = Math.floor(len / 0.078);
        for (let j = 0; j < many; j++) {
          const from: [number, number] = [e + ((e2 - e) * (j + 0.5)) / many, n + ((n2 - n) * (j + 0.5)) / many];
          const to: [number, number] = [from[0] + 0.062, from[1]];
          const parked = aircraft(0.38);
          parked.position.set(to[0], 0.03, -to[1]);
          parked.rotation.y = Math.PI / 2; // nose in
          scene.add(parked);
          gates.push({ from, to });
        }
      });
      // Its name over the doors on the side toward town.
      const [ring] = field.terminals;
      const front = ring ? Array.from({ length: ring.length / 2 }, (_, i) => [0, 1, 2, 3].map((q) => ring[(i * 2 + q) % ring.length]!) as [number, number, number, number]).filter(([e, , e2]) => (e + e2) / 2 < tx).sort((a, b) => Math.hypot(b[2] - b[0], b[3] - b[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]))[0] : undefined;
      if (front) {
        const [e, n, e2, n2] = front;
        scene.add(hang({ text: 'DANE COUNTY REGIONAL AIRPORT', upright: false, x: 0, y: TERMINAL + 0.0085, z: 0, facing: [-1, 0], w: 0.086, h: 0.0095, board: '#21403f', edge: '#21403f', ink: '#f4f6f2' }, [(e + e2) / 2 - 0.006, (n + n2) / 2], 0, lit));
      }
      const whole = new THREE.Group();
      detailed(whole, 0, (k, panes) => field.terminals.forEach((ring, i) => drawTerminal(k, panes, ring, i ? [] : gates)));
      g.position.set(tx, 0, -tn);
      return 0.35;
    },
    woods: (_g, m) => (m.radius ?? 0.3) * 0.8,
  };
  for (const b of inFull) {
    const g = new THREE.Group();
    g.position.set(b.east, 0, -b.north);
    detailed(g, b.turn, (k, panes) => LOOKS[b.look](k, panes, b.w, b.d, b.h));
    if (b.look === 'openmall') {
      const [x, z] = [b.w / 2 - MALL_SIGN.x, MALL_SIGN.z - b.d / 2];
      const [c, sn] = [Math.cos(b.turn), Math.sin(b.turn)];
      scene.add(hang({ text: 'HILLDALE', upright: false, x: 0, y: MALL_SIGN.y, z: 0, facing: [Math.SQRT1_2, -Math.SQRT1_2], w: MALL_SIGN.w, h: MALL_SIGN.h, board: '#17384a', edge: '#e0b84a', ink: '#ffffff' }, [b.east + x * c - z * sn, b.north + x * sn + z * c], b.turn, lit));
    }
  }
  for (const b of named) touchable(b.name, b.east, b.north, 0.07, b.h);
  for (const t of districts) touchable(t.name, t.east, t.north, t.radius * 0.7, 0.08);
  for (const t of stops) touchable(t.name, t.east, t.north, Math.max(t.w, t.depth) * 0.56, TALL[t.kind] + STANDS[t.kind]);
  for (const m of mains) {
    for (const t of m.stops) touchable(t.name, ...t.middle, Math.max(0.026, t.w * 0.5), HEIGHT[t.kind] + FLOOR);
    // The street answers to its own name between them.
    const mid = m.path[Math.floor(m.path.length / 2)];
    if (mid) touchable(m.street.name, mid.east, mid.north, 0.03, 0.055);
  }
  if (walk) touchable(walk.name, (walk.from[0] + walk.to[0]) / 2, (walk.from[1] + walk.to[1]) / 2, 0.032, 0.05);
  const seenNames = new Set<string>();
  for (const m of shape.landmarks) {
    const site = SITES[m.kind];
    if (m.halls) {
      // A campus answers wherever its ground is touched, and each of its buildings to its own name.
      const all = touchable(m.name, m.east, m.north, site?.reach ?? 0.3, 0.02);
      all.scale.y = 0.01;
      for (const h of m.halls) touchable(`${h.name} at ${m.name}`, m.east + h.x, m.north + h.z, h.w * 0.55, HALL_TALL[h.kind]);
    } else if (site) touchable(m.name, m.east, m.north, site.reach, site.tall);
    if (m.kind === 'mustard') scene.add(hang({ text: 'MUSTARD MUSEUM', upright: false, x: 0, y: 0.0405, z: 0, facing: [0, -1], w: 0.07, h: 0.0105, board: '#f2c230', ink: '#5b2a1c' }, [m.east, m.north - 0.0262], 0, lit));
    const builder = build[m.kind];
    if (!builder) continue;
    const g = new THREE.Group();
    g.position.set(m.east, 0, -m.north);
    g.rotation.y = m.turn ?? 0;
    const reach = builder(g, m);
    // A builder may move itself (the terrace finds the shore); name it where it ended up.
    const spot = { east: g.position.x, north: -g.position.z };
    scene.add(g);
    if (!reach || (m.kind === 'woods' && (seenNames.has(m.name) || reach < 0.2))) continue;
    seenNames.add(m.name);
    touchable(m.name, m.kind === 'terrace' ? spot.east : m.east, m.kind === 'terrace' ? spot.north : m.north, reach, m.kind === 'woods' ? 0.2 : m.kind === 'tower' ? 0.34 : 0.14);
  }

  // Night: windows, porch lights, and lamps along the big roads.
  for (const r of roads) {
    let carry = 0;
    for (let i = 1; i + 3 < r.length; i += 2) {
      const len = Math.hypot(r[i + 2]! - r[i]!, r[i + 3]! - r[i + 1]!);
      for (let d = carry; d < len; d += 0.2) {
        const k = d / len;
        if (bridge?.height(r[i]! + (r[i + 2]! - r[i]!) * k, r[i + 1]! + (r[i + 3]! - r[i + 1]!) * k)) continue; // it has its own
        lamps.push({ x: r[i]! + (r[i + 2]! - r[i]!) * k, y: 0.04, z: -(r[i + 1]! + (r[i + 3]! - r[i + 1]!) * k), color: '#ffb866', size: r[0] === 2 ? 0.045 : 0.036 });
      }
      carry = (carry - len) % 0.2;
      if (carry < 0) carry += 0.2;
    }
  }
  for (const l of bridge?.lamps ?? []) lamps.push({ ...l, color: '#ffc98a', size: 0.036 });
  const secrets = addSecrets({
    scene, shape, mat: siteMat, rand: seeded(1979), calm, touchable,
    rise: (east, north) => shape.landmarks.reduce((y, m) => (m.kind === 'hall' ? Math.max(y, riseAt(Math.hypot(east - m.east, north - m.north))) : y), 0),
  });
  const cityLights = glowPoints(lamps, { attenuate: true, twinkle: 0.25, speed: 1.1, sharp: 1 });
  scene.add(cityLights.points);

  // The chart: the lakes seen from straight above, worked out once. Red is how far each spot of
  // water is from its shore (0.2 at the waterline, 1 half a mile out), which the water's shader
  // reads as depth. Green is lamplight: every window and street lamp, spread a little, so the
  // water can find the lights that stand along its shore and reflect them.
  {
    const N = lowMemory ? 192 : 320;
    const SPAN = 12.4;
    const data = new Uint8Array(N * N * 4);
    const cellMiles = SPAN / N;
    for (const b of lakeBox) {
      const i0 = Math.max(0, Math.floor((b.x0 / SPAN + 0.5) * N) - 2);
      const i1 = Math.min(N - 1, Math.ceil((b.x1 / SPAN + 0.5) * N) + 2);
      const j0 = Math.max(0, Math.floor((-b.y1 / SPAN + 0.5) * N) - 2);
      const j1 = Math.min(N - 1, Math.ceil((-b.y0 / SPAN + 0.5) * N) + 2);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = -edgeDistance(b.l.outline, ((i + 0.5) / N - 0.5) * SPAN, -((j + 0.5) / N - 0.5) * SPAN);
          const v = Math.round(Math.max(0, Math.min(1, 0.2 + d * 1.6)) * 255);
          if (v > data[(j * N + i) * 4]!) data[(j * N + i) * 4] = v;
        }
      }
    }
    const light = new Float32Array(N * N);
    const R = Math.ceil(0.21 / cellMiles);
    for (const l of lamps) {
      const fx = (l.x / SPAN + 0.5) * N - 0.5;
      const fy = (l.z / SPAN + 0.5) * N - 0.5;
      const ci = Math.round(fx);
      const cj = Math.round(fy);
      if (ci < R || cj < R || ci >= N - R || cj >= N - R) continue;
      for (let j = cj - R; j <= cj + R; j++) {
        for (let i = ci - R; i <= ci + R; i++) {
          const q = ((i - fx) ** 2 + (j - fy) ** 2) * cellMiles * cellMiles;
          light[j * N + i] = light[j * N + i]! + Math.exp(-q / 0.011) * l.size * 12;
        }
      }
    }
    // Packed downtown would otherwise burn out: a soft shoulder keeps a single porch light and the whole Square both readable.
    for (let k = 0; k < N * N; k++) data[k * 4 + 1] = Math.round(255 * (1 - Math.exp(-light[k]! * 0.6)));
    const chart = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    chart.minFilter = chart.magFilter = THREE.LinearFilter;
    chart.needsUpdate = true;
    waterUniforms.chart.value = chart;
    waterUniforms.chartSpan.value = SPAN;
    waterMat.uniforms.chart!.value = chart;
    waterMat.uniforms.chartSpan!.value = SPAN;
  }

  // Traffic: a few dozen headlights that follow the real roads. (Not round the square: on market mornings it's shut.)
  const routes = (shape.square ? roads.slice(0, -1) : roads).filter((r) => r.length >= 7).map((r) => {
    const pts = r.slice(1);
    const cum = [0];
    for (let i = 0; i + 3 < pts.length; i += 2) cum.push(cum[cum.length - 1]! + Math.hypot(pts[i + 2]! - pts[i]!, pts[i + 3]! - pts[i + 1]!));
    return { pts, cum, len: cum[cum.length - 1]!, highway: r[0] === 2, bridged: Boolean(bridge && pts.some((_, i) => i % 2 === 0 && bridge.height(pts[i]!, pts[i + 1]!) > 0)) };
  }).filter((r) => r.len > 0.5);
  // Highways move fast; city streets about a third as quick, and slower again in the middle of town.
  const cars = Array.from({ length: routes.length ? 70 : 0 }, () => {
    const route = pick(routes);
    return { route, d: rand(), speed: (route.highway ? 0.18 + rand() * 0.2 : 0.06 + rand() * 0.05) * (rand() < 0.5 ? 1 : -1) };
  });
  const traffic = glowPoints(cars.map(() => ({ x: 0, y: 0.05, z: 0, color: '#fff6dd', size: 0.03 })), { attenuate: true, twinkle: 0, speed: 0, sharp: 1 });
  scene.add(traffic.points);

  // Fireflies, on warm summer nights.
  const fireflies = glowPoints(Array.from({ length: 70 }, () => ({ x: (rand() - 0.5) * 3.4, y: 0.03 + rand() * 0.3, z: (rand() - 0.5) * 3.4, color: '#d8ff6a', size: 0.03 })), { attenuate: true, twinkle: 1, speed: 2.2, sharp: 6 });
  scene.add(fireflies.points);

  // Clouds: soft clumps that drift, thicker when the forecast says so.
  const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true, transparent: true, opacity: 0.9 });
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(rand() * 4);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45 + rand() * 0.55, 1), cloudMat);
      puff.position.set((j - n / 2) * 0.55 + rand() * 0.2, rand() * 0.3, (rand() - 0.5) * 0.7);
      puff.scale.y = 0.5;
      g.add(puff);
    }
    g.position.set(-18 + rand() * 36, 4.8 + rand() * 2.2, -20 + rand() * 20);
    g.userData.speed = 0.07 + rand() * 0.1;
    clouds.push(g);
    scene.add(g);
  }

  // On the ice: fish out of the shanties, and snow that can be pushed about (scene-ice.ts). The snow's grid is
  // only made the first time the lakes freeze.
  const fish = createFish(scene);
  let snowField: Drift | null = null;
  const ensureDrift = () => {
    if (snowField) return snowField;
    try {
      snowField = createDrift(shape.lakes.map((l) => l.outline), 6.6, lowMemory);
    } catch {
      snowField = null;
    }
    if (snowField) {
      waterUniforms.drift.value = snowField.texture;
      waterUniforms.driftBox.value.copy(snowField.box);
      waterUniforms.driftPx.value.copy(snowField.px);
      waterUniforms.driftOn.value = 1;
    }
    return snowField;
  };
  /** Is there snow enough on the ice to push about? */
  const plowable = () => isFrozen && snowNow > 0.2 && snowField !== null;
  /** A narrow brush, a bit under a fingertip across, wherever on the ice it is. */
  const brushAt = (p: THREE.Vector3) => Math.max(0.02, Math.min(0.1, camera.position.distanceTo(p) * 0.011));

  // Sailboats on the lakes (ice shanties when they freeze).
  const hullMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const rig0 = sloop();
  const shantyMat = flat('#ffffff', { vertexColors: true, side: THREE.DoubleSide });
  // A boat is a small weight on springs: it rolls, pitches and heaves when a wave gets to it, and settles again.
  interface Boat { g: THREE.Group; sail: THREE.Mesh; shanty: THREE.Mesh; hull: THREE.Mesh; hit: THREE.Mesh; lake: number; angle: number; radius: number; pace: number; speed: number; spin: number; cx: number; cz: number;
    roll: number; rollV: number; pitch: number; pitchV: number; heave: number; heaveV: number; pushX: number; pushZ: number; pushVX: number; pushVZ: number }
  /** Rings on their way out from a tap: where, when, how hard, and which boats they have already reached. */
  const rings: { x: number; z: number; born: number; strength: number; met: Set<Boat> }[] = [];
  const boats: Boat[] = [];
  // One shape for every shanty, coloured by its corners: red boards on runners, a pitched roof, a door, a window lit
  // from inside, and a stovepipe. Small things from across town, but the flyover goes and stands beside one.
  const shantyGeo = (() => {
    const pos: number[] = [];
    const col: number[] = [];
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, color: string) => {
      const flatG = g.index ? g.toNonIndexed() : g;
      const p = flatG.translate(x, y, z).attributes.position!;
      const c = new THREE.Color(color);
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        col.push(c.r, c.g, c.b);
      }
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => add(new THREE.BoxGeometry(w, h, d), x, y, z, color);
    box(0.09, 0.062, 0.076, 0, -0.003, 0, '#b5452f');
    for (const s of [-1, 1]) {
      box(0.108, 0.007, 0.007, 0, -0.0375, s * 0.03, '#6b4a34'); // the runners
      // Each side of the roof, a slab leaning in to the ridge.
      add(new THREE.BoxGeometry(0.102, 0.005, 0.054).rotateX(s * 0.62), 0, 0.041, s * 0.021, '#4a4f58');
    }
    // The boards of the ends, up under the ridge.
    const gable = new THREE.BufferGeometry();
    gable.setAttribute('position', new THREE.Float32BufferAttribute([-1, 1].flatMap((e) => [e * 0.045, 0.028, -0.038 * e, e * 0.045, 0.028, 0.038 * e, e * 0.045, 0.055, 0]), 3));
    add(gable, 0, 0, 0, '#b5452f');
    box(0.002, 0.042, 0.022, 0.0455, -0.012, 0.014, '#f1e3c6'); // the door
    box(0.002, 0.016, 0.018, 0.0455, 0.006, -0.018, '#ffd98a');
    box(0.024, 0.018, 0.002, 0, 0.004, 0.0385, '#ffd98a');
    box(0.024, 0.018, 0.002, 0, 0.004, -0.0385, '#ffd98a');
    box(0.008, 0.034, 0.008, -0.024, 0.062, 0.016, '#2f3338');
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  })();
  const SAILS = ['#ffffff', '#ffffff', '#f6d15a', '#e2574c', '#ffffff', '#7fc4e8'];
  lakeBox.forEach((b, li) => {
    const want = Math.min(5, Math.round(((b.x1 - b.x0) * (b.y1 - b.y0)) / 4.5));
    for (let i = 0, tries = 0; i < want && tries < 200; tries++) {
      const east = b.x0 + rand() * (b.x1 - b.x0);
      const north = b.y0 + rand() * (b.y1 - b.y0);
      if (edgeDistance(b.l.outline, east, north) > -0.42 || Math.hypot(east, north) > 6 || shape.secrets?.some((s) => Math.hypot(east - s.east, north - s.north) < 0.65)) continue;
      i++;
      const g = new THREE.Group();
      const hull = new THREE.Mesh(rig0.hull, hullMat);
      const sail = new THREE.Mesh(rig0.sails, new THREE.MeshLambertMaterial({ color: SAILS[(boats.length + li) % SAILS.length]!, side: THREE.DoubleSide }));
      sail.userData.thin = true;
      const shanty = new THREE.Mesh(shantyGeo, shantyMat);
      shanty.position.y = 0.05;
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 4), unseen());
      g.add(hull, sail, shanty, hit);
      const pace = 0.12 + rand() * 0.1;
      const boat: Boat = { g, sail, shanty, hull, hit, lake: li, angle: rand() * 6, radius: 0.18 + rand() * 0.2, pace, speed: pace, spin: 0, cx: east, cz: -north,
        roll: 0, rollV: 0, pitch: 0, pitchV: 0, heave: 0, heaveV: 0, pushX: 0, pushZ: 0, pushVX: 0, pushVZ: 0 };
      hit.userData.tap = () => {
        if (!iceOn[boat.lake]) { boat.spin = 1; boat.heaveV += 0.16; return; }
        // A shanty rocks on its runners and lets out a few fish.
        boat.rollV += (Math.random() < 0.5 ? -1 : 1) * 2.4;
        boat.heaveV += 0.1;
        fish.launch(boat.g.position.x, boat.g.position.z);
      };
      tappable.push(hit);
      boats.push(boat);
      g.scale.setScalar(0.82);
      scene.add(g);
    }
  });

  // The balloon: tap it and you're asking for a surprise.
  const balloon = new THREE.Group();
  const envGeo = new THREE.SphereGeometry(0.34, 16, 10).toNonIndexed();
  {
    const p = envGeo.attributes.position!;
    const col = new Float32Array(p.count * 3);
    const stripes = [new THREE.Color('#e2574c'), new THREE.Color('#f6e7c8'), new THREE.Color('#f6b53a'), new THREE.Color('#f6e7c8')];
    for (let f = 0; f < p.count; f += 3) {
      const a = Math.atan2((p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3, (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3);
      const c = stripes[Math.floor(((a + Math.PI) / (Math.PI * 2)) * 16 + 16) % 4]!;
      for (let v = 0; v < 3; v++) col.set([c.r, c.g, c.b], (f + v) * 3);
    }
    envGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    envGeo.computeVertexNormals();
  }
  const envelope = new THREE.Mesh(envGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#70362a', emissiveIntensity: 0.5 }));
  envelope.scale.y = 1.2;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.07, 0.18, 12, 1, true), flat('#e2574c', { emissive: '#ffb04a', emissiveIntensity: 0.4, side: THREE.DoubleSide }));
  skirt.position.y = -0.41;
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.09), flat('#7a5230'));
  basket.position.y = -0.6;
  const balloonHit = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), unseen());
  balloon.add(envelope, skirt, basket, balloonHit);
  let lift = 0;
  balloonHit.userData.tap = () => { lift = 1; cb.onBalloon(); };
  tappable.push(balloonHit);
  scene.add(balloon);

  // A small plane that takes off down the long runway, circles the city, and comes back in to land.
  const plane = new THREE.Group();
  let roll = 0;
  let flight: THREE.CatmullRomCurve3 | null = null;
  /** How far round its circuit the plane is, 0 to 1 and round again; and where on it the last ten seconds before touching down begin. */
  let flightShift = 0.02;
  const planeAt = () => (((clock / 95 + flightShift) % 1) + 1) % 1;
  const LANDING = 0.9;
  if (airport) {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 4), unseen());
    const name = airport.name;
    hit.userData.tap = () => {
      roll = 1;
      say(`Out of ${name.replace(/ (Regional |International )?Airport$/, '')}`, plane.position.clone().add(new THREE.Vector3(0, 0.4, 0)));
    };
    tappable.push(hit);
    plane.add(aircraft(1), hit);
    scene.add(plane);
    const long = field?.runways.slice().sort((p, q) => Math.hypot(q.line[2]! - q.line[0]!, q.line[3]! - q.line[1]!) - Math.hypot(p.line[2]! - p.line[0]!, p.line[3]! - p.line[1]!))[0];
    if (long) {
      const [ax, ay, bx, by] = long.line as [number, number, number, number];
      const len = Math.hypot(bx - ax, by - ay);
      const ux = (bx - ax) / len;
      const uy = (by - ay) / len;
      const at = (e: number, n: number, y: number) => new THREE.Vector3(e, y, -n);
      const pts = [at(ax, ay, 0.035), at(ax + ux * len * 0.5, ay + uy * len * 0.5, 0.035), at(bx, by, 0.14), at(bx + ux * 1.3, by + uy * 1.3, 0.9)];
      // Round the city: start from where the climb-out leaves off and sweep most of a circle back to the approach.
      const from = Math.atan2(by + uy * 1.3, bx + ux * 1.3);
      const to = Math.atan2(ay - uy * 2.6, ax - ux * 2.6);
      let sweep = to - from;
      while (sweep <= 0.6) sweep += Math.PI * 2;
      for (let k = 1; k <= 6; k++) {
        const a2 = from + (sweep * k) / 7;
        pts.push(at(Math.cos(a2) * 5.4, Math.sin(a2) * 5.4, 1.5 + Math.sin((k / 7) * Math.PI) * 0.8));
      }
      pts.push(at(ax - ux * 2.6, ay - uy * 2.6, 0.75), at(ax - ux * 0.9, ay - uy * 0.9, 0.24));
      flight = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    }
  }

  // Birds.
  const birdMat = new THREE.MeshBasicMaterial({ color: '#1d2a33', side: THREE.DoubleSide });
  const flock = new THREE.Group();
  const wings: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const bird = new THREE.Group();
    for (const side of [-1, 1]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, side * 0.09, 0, -0.03, side * 0.09, 0, 0.03], 3));
      const w = new THREE.Mesh(g, birdMat);
      w.userData.side = side;
      wings.push(w);
      bird.add(w);
    }
    // A loose V.
    const rank = Math.ceil(i / 2);
    bird.position.set((i % 2 ? 1 : -1) * rank * 0.16, (rand() - 0.5) * 0.05, rank * 0.2);
    flock.add(bird);
  }
  scene.add(flock);

  // Weather: one cloud of particles, drawn as flakes for snow and as slanting streaks for rain.
  const drops = 1400;
  const dropPos = new Float32Array(drops * 3);
  for (let i = 0; i < drops; i++) {
    dropPos[i * 3] = (rand() - 0.5) * 14;
    dropPos[i * 3 + 1] = rand() * 6;
    dropPos[i * 3 + 2] = (rand() - 0.5) * 14;
  }
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const dropMat = new THREE.PointsMaterial({ color: '#dfe8ef', size: 2, sizeAttenuation: false, transparent: true, opacity: 0 });
  const weather = new THREE.Points(dropGeo, dropMat);
  weather.frustumCulled = false;
  const streakPos = new Float32Array(drops * 6);
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const streakMat = new THREE.LineBasicMaterial({ color: '#c9d6e0', transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(streakGeo, streakMat);
  rain.frustumCulled = false;
  scene.add(weather, rain);

  // Lightning: one bolt, redrawn somewhere new for each strike, and the flash it throws over the town.
  const boltMat = new THREE.MeshBasicMaterial({ color: '#f4f1ff', fog: false, transparent: true, opacity: 0 });
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMat);
  bolt.frustumCulled = false;
  bolt.visible = false;
  scene.add(bolt);
  let flash = 0;
  let nextStrike = 2.5;
  const strike = (x: number, z: number) => {
    // A crooked path from the cloud base to the ground, wandering less as it comes down.
    const path: THREE.Vector3[] = [];
    let px = x + (Math.random() - 0.5) * 1.6;
    let pz = z + (Math.random() - 0.5) * 1.6;
    for (let i = 0; i <= 9; i++) {
      const y = 4.6 * (1 - i / 9);
      path.push(new THREE.Vector3(px, y, pz));
      px += (x - px) * 0.3 + (Math.random() - 0.5) * 0.8;
      pz += (z - pz) * 0.3 + (Math.random() - 0.5) * 0.8;
    }
    bolt.geometry.dispose();
    bolt.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, 'catmullrom', 0.05), 36, 0.022, 4);
    flash = 1;
  };

  // Tapping the center throws a little confetti.
  const sparkN = 120;
  const sparkPos = new Float32Array(sparkN * 3);
  const sparkVel = new Float32Array(sparkN * 3);
  const sparkCol = new Float32Array(sparkN * 3);
  for (let i = 0; i < sparkN; i++) {
    tmp.set(pick(['#ffd76a', '#ff7a6a', '#7fd0ff', '#ffffff', '#9fe08a']));
    sparkCol.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkMat = new THREE.PointsMaterial({ vertexColors: true, size: 4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);
  let sparkLife = 0;
  let capitolPulse = 0;
  touchable(shape.centerLabel, 0, 0, 0.36 * CAP, DOME, () => {
    capitolPulse = 1;
    sparkLife = 1;
    for (let i = 0; i < sparkN; i++) {
      sparkPos.set([0, DOME, 0], i * 3);
      const a = Math.random() * Math.PI * 2;
      const up = 0.9 + Math.random() * 1.4;
      const out = 0.2 + Math.random() * 0.7;
      sparkVel.set([Math.cos(a) * out, up, Math.sin(a) * out], i * 3);
    }
  });

  // Ripples where you touch the water, and the lake's name.
  const ripples: { m: THREE.Mesh; life: number }[] = [];
  /** Which lakes are under ice, in the order of shape.lakes, and whether any is. */
  let iceOn: boolean[] = shape.lakes.map(() => false);
  let isFrozen = false;
  /** How far each open lake's shore ice reaches, 0 to 1 (see setSky). */
  let shoreTo: number[] = shape.lakes.map(() => 0);
  const lakeArea = shape.lakes.map((l) => {
    let a = 0;
    for (let i = 0; i < l.outline.length; i += 2) {
      const j = (i + 2) % l.outline.length;
      a += l.outline[i]! * l.outline[j + 1]! - l.outline[j]! * l.outline[i + 1]!;
    }
    return Math.abs(a) / 2;
  });
  // Snow, as drawn: inches on the ground, eased toward what the forecast says so it builds and melts rather than
  // snapping, and the last depth everything was coloured for.
  let snowNow = -1;
  let snowDrawn = -1;
  let monthNow = 7;
  for (const lake of lakes) {
    lake.userData.tap = (p: THREE.Vector3) => {
      say(lake.userData.name as string, new THREE.Vector3(p.x, 0.3, p.z));
      if (iceOn[lakes.indexOf(lake)]) {
        // On snow, a tap leaves a dent with its snow heaped round it: a hint that it can be pushed about.
        if (plowable()) snowField!.plow(p.x, p.z, p.x, p.z, brushAt(p) * 0.7);
        return;
      }
      if (!calm) rings.push({ x: p.x, z: p.z, born: clock, strength: 1, met: new Set() });
      if (water) return water.drop(p.x, p.z, 1.6);
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(p.x, 0.02, p.z);
        scene.add(m);
        ripples.push({ m, life: 1 + k * 0.35 });
      }
    };
    tappable.push(lake);
  }

  // The small things: wind, smoke, wakes, a train, market tents, a full stadium, the northern lights.
  const life = addLife({
    scene, shape, rand: seeded(1848), calm, glowPoints, wet, chimneys, rail, deck: (east, north) => bridge?.height(east, north) ?? 0,
    lawn: LAWN, knoll: KNOLL, centerHeight: DOME, fliers: shadowed ? [] : [plane, balloon], stadiumFoot: FOOT.stadium!, sharpLayer: LABELS,
  });
  for (const holiday of shape.holidayLights ?? []) touchable(holiday.name, holiday.east, holiday.north, holiday.radius, 0.1);

  // The sun runs the day forward when tapped.
  let lapse = 0; // hours still to play
  const lapseTap = () => { if (!calm) lapse = 24; };
  sunDisc.userData.tap = lapseTap;
  moon.userData.tap = lapseTap;
  tappable.push(sunDisc, moon);

  // Beacons for the picks.
  interface Beacon { g: THREE.Group; beam: THREE.Mesh; ring: THREE.Mesh; label: THREE.Sprite; pos: THREE.Vector3; born: number }
  let beacons: Beacon[] = [];
  let focused: number | null = null;
  /** Seconds left looking at the whole spread before closing in on the chosen pick. */
  let hop = 0;
  let fresh = false;
  const label = (n: number, color: string) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = color;
    x.beginPath();
    x.arc(64, 64, 56, 0, Math.PI * 2);
    x.fill();
    x.lineWidth = 8;
    x.strokeStyle = '#ffffff';
    x.stroke();
    x.fillStyle = '#ffffff';
    x.font = '600 76px Georgia, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(n), 64, 70);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false, transparent: true }));
    tag.layers.set(LABELS);
    return tag;
  };

  // Routes: from where you're starting, an arc out to each pick, with a small traveller on it.
  let home: THREE.Vector3 | null = null;
  let lastPins: (Pin & { up: number })[] = [];
  interface Route { tube: THREE.Mesh; dot: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; total: number; period: number; born: number }
  let trips: Route[] = [];
  const youTag = textSprite();
  youTag.write('You');
  youTag.sprite.material.opacity = 1;
  const you = new THREE.Group();
  const youRing = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  youRing.rotation.x = -Math.PI / 2;
  youRing.position.y = 0.03;
  const youDot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
  youDot.position.y = 0.09;
  youTag.sprite.position.y = 0.42;
  you.add(youRing, youDot, youTag.sprite);
  you.visible = false;
  scene.add(you);
  const dotGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const layRoutes = () => {
    for (const r of trips) {
      scene.remove(r.tube, r.dot);
      r.tube.geometry.dispose();
    }
    trips = [];
    you.visible = Boolean(home) && lastPins.length > 0;
    if (!home || !you.visible) return;
    you.position.copy(home);
    lastPins.forEach((p, i) => {
      const end = new THREE.Vector3(p.east, p.up + 0.03, -p.north);
      const start = home!.clone().setY(home!.y + 0.06);
      const far = start.distanceTo(end);
      if (far < 0.12) return;
      const mid = start.clone().add(end).multiplyScalar(0.5).setY(Math.min(2.4, Math.max(0.3, far * 0.24)));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const geo = new THREE.TubeGeometry(curve, 48, Math.min(0.05, Math.max(0.018, far * 0.006)), 6);
      const tube = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).lerp(new THREE.Color('#ffffff'), 0.35), transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
      const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
      scene.add(tube, dot);
      trips.push({ tube, dot, curve, total: geo.index!.count, period: Math.min(9, Math.max(2.5, (p.minutes ?? 10) / 4)), born: clock + 0.6 + i * 0.3 });
    });
  };

  // The day's key events, each a small scene of its kind.
  const marks = addMarks(scene, calm);
  let lives: Live[] = [];
  let liveChosen: number | null = null;
  /** The flyover, while it lasts: which shot it is on and since when (real seconds). */
  let touring: { shots: Shot[]; i: number; since: number; over: boolean; boat?: Boat; fish: number } | null = null;
  const lasts = () => shotNow()?.seconds ?? SHOT;
  const shotNow = () => touring?.shots[touring.i];
  const liveNow = () => {
    const s = shotNow();
    return s && 'live' in s ? s.live : null;
  };
  const marksShown = () => touring ? liveNow() !== null : pose === 'mood' || pose === 'time' || pose === 'intro';

  // ------------------------------------------------------------ camera rig

  interface Rig { tx: number; ty: number; tz: number; theta: number; phi: number; r: number }
  const POSES: Record<Pose, Rig> = {
    // The target sits above the town, so the model rides low in the frame and the sky gets the top.
    mood: { tx: 0, ty: 1.25, tz: -0.25, theta: 0.72, phi: 1.36, r: 7.2 },
    time: { tx: 0, ty: 0.75, tz: 0, theta: 0.3, phi: 1.36, r: 3.7 },
    thinking: { tx: 0, ty: 1.0, tz: 0, theta: 2.4, phi: 1.1, r: 11 },
    results: { tx: 0, ty: 1.0, tz: 0, theta: 0.5, phi: 0.98, r: 9 },
    intro: { tx: 0, ty: 1.25, tz: -0.25, theta: 0.72, phi: 1.36, r: 7.2 },
  };  // The flyover's waypoints. The last is the opening view, so the handover is seamless.
  const FLIGHT: Rig[] = [
    { tx: -1.9, ty: 1.5, tz: 0.5, theta: -1.7, phi: 1.3, r: 8.4 },
    { tx: -1.0, ty: 1.15, tz: 0.75, theta: -1.0, phi: 1.33, r: 6.4 },
    { tx: -0.25, ty: 0.85, tz: 0.5, theta: -0.35, phi: 1.38, r: 4.6 },
    { tx: 0.05, ty: 0.6, tz: 0.1, theta: 0.22, phi: 1.44, r: 3.2 },
    { tx: 0, ty: 1.25, tz: -0.25, theta: 0.72, phi: 1.36, r: 7.2 },
  ];
  let introFrom = 0;

  let pose: Pose = 'mood';
  let goal: Rig = { ...POSES.mood };
  const rig: Rig = { ...POSES.mood };
  const user = { theta: 0, phi: 0, zoom: 1 };
  let zoomNow = 1;
  /** The studio's camera, when it has one. Its limits are only those of the ground and the sky. */
  let studio: View | null = null;
  const clampZoom = (z: number) => (studio ? Math.max(0.02, Math.min(40, z)) : Math.max(0.28, Math.min(2.4, z)));
  const clampPhi = (phi: number) => (studio ? Math.max(-1.6, Math.min(1.6, phi)) : Math.max(-0.45, Math.min(0.2, phi)));
  /** How far the camera really is from what it's looking at. */
  const reach = () => Math.max(studio || touring ? 0.05 : 1.7, rig.r * zoomNow);

  const fitPins = (): Rig => {
    if (beacons.length === 0) return { ...POSES.results };
    // Frame the picks and where you're starting from together.
    const pts = [...beacons.map((b) => b.pos), ...(home ? [home] : [])];
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
    const spread = Math.max(...pts.map((p) => Math.hypot(p.x - cx, p.z - cz)));
    const all = Math.min(28, Math.max(8, 6 + spread * 3.4));
    const one = focused === null ? undefined : beacons[focused];
    if (!one) return { tx: cx, ty: all * 0.1, tz: cz, theta: 0.5, phi: 1.0, r: all };
    // Changing picks: pull back until all three are in view, then come down on the new one.
    if (hop > 0) return { tx: cx, ty: all * 0.1, tz: cz, theta: 0.5, phi: 1.0, r: all };
    return { tx: one.pos.x, ty: 1.05, tz: one.pos.z, theta: 0.5, phi: 1.05, r: 4.4 };
  };

  // ------------------------------------------------------------ the flyover's camera

  /** The boat a scene keeps with: the nearest to town that is out, or failing that a shanty on the ice. */
  const boatFor = () => {
    const near = (all: Boat[]) => all.sort((a, b) => Math.hypot(a.cx, a.cz) - Math.hypot(b.cx, b.cz))[0];
    return near(boats.filter((b) => b.hull.visible)) ?? near(boats.filter((b) => iceOn[b.lake]));
  };
  /** Whether there is anything to film: no boats in a storm or on a lake about to freeze, no train where no track runs. */
  const canShoot = (s: Shot) => 'live' in s ? Boolean(lives[s.live]) : !('follow' in s) ? true
    : s.follow === 'boat' ? Boolean(boatFor()) : s.follow === 'train' ? Boolean(life.train) : s.follow === 'plane' ? Boolean(flight) : true;
  const RAD = Math.PI / 180;
  /** From one number to another, or by the same step in proportion each moment: how a distance or a lens has to change to look steady. */
  const mix = (a: number, b: number, u: number) => a + (b - a) * u;
  const zoomed = (a: number, b: number, u: number) => a * (b / a) ** u;
  /** How long the lens is: 1 but in the flyover. */
  let lensLength = 1;
  const setLens = (k: number) => {
    lensLength = k; // `resize` sees that it has changed
  };
  const seen = new THREE.Vector3();

  /** Where the camera is, this far through a shot. */
  const flyTo = (s: Shot, u: number): Rig => {
    let lens = 1;
    let to: Rig;
    if ('live' in s) {
      // Round an event, looking toward the middle of town from outside it, so there is a skyline behind; and from
      // high enough up that a wood or a row of houses doesn't stand in front of it.
      const at = lives[s.live] ?? { east: 0, north: 0, up: 0, lift: 0 };
      const out = Math.hypot(at.east, at.north);
      // (The Kohl Center has its back to the outside, all blank wall: that one is seen from its glass side, with the bay behind.)
      const faced = shape.landmarks.some((m) => m.kind === 'arena' && Math.hypot(at.east - m.east, at.north - m.north) < 0.2);
      const bearing = faced ? 205 : out > 0.08 ? Math.atan2(-at.east, -at.north) / RAD : 20;
      to = { tx: at.east, ty: (at.up ?? 0) + (at.lift ?? 0) + 0.06, tz: -at.north, theta: -mix(bearing - 16, bearing + 16, u) * RAD, phi: (90 - mix(36, 31, u)) * RAD, r: zoomed(1.1, 0.85, u) };
    } else if ('stand' in s) {
      const [east, north, up] = s.stand;
      const b = mix(s.from[0], s.to[0], u) * RAD;
      const down = mix(s.from[1], s.to[1], u) * RAD;
      const r = s.focus ?? 1;
      lens = zoomed(s.from[2], s.to[2], u);
      to = { tx: east + Math.sin(b) * Math.cos(down) * r, ty: up - Math.sin(down) * r, tz: -north - Math.cos(b) * Math.cos(down) * r, theta: -b, phi: Math.PI / 2 - down, r };
    } else if ('follow' in s) {
      let heading = 0;
      let nearer = 1;
      if (s.follow === 'boat') {
        const b = touring?.boat ?? boats[0]!;
        seen.copy(b.g.position).setY(0.1);
        heading = Math.PI + b.angle; // the way it sails, less any spin
        if (iceOn[b.lake]) {
          // A shanty isn't going anywhere: with town behind it, then. And it is smaller than a boat.
          heading = Math.atan2(-b.cx, b.cz) - ((s.from[0] + s.to[0]) / 2) * RAD;
          nearer = 0.7;
        }
      } else if (s.follow === 'plane' && flight) {
        seen.copy(plane.position);
        const next = flight.getPointAt((planeAt() + 0.01) % 1);
        heading = Math.atan2(next.x - seen.x, -(next.z - seen.z));
      } else if (s.follow === 'balloon') {
        seen.copy(balloon.position);
        heading = Math.atan2(-seen.x, seen.z);
      } else if (life.train) seen.copy(life.train.position);
      to = { tx: seen.x, ty: seen.y + mix(s.from[3] ?? 0, s.to[3] ?? 0, u), tz: seen.z, theta: -heading - mix(s.from[0], s.to[0], u) * RAD, phi: (90 - mix(s.from[1], s.to[1], u)) * RAD, r: zoomed(s.from[2], s.to[2], u) * nearer };
    } else {
      const k = (i: number) => mix(s.from[i] ?? 0, s.to[i] ?? 0, u);
      to = { tx: k(0), ty: k(5), tz: -k(1), theta: -k(2) * RAD, phi: (90 - k(3)) * RAD, r: zoomed(s.from[4], s.to[4], u) };
    }
    setLens(lens);
    return to;
  };
  // Between shots the last picture of one lies over the next and fades. It never leaves the graphics chip: fetching it
  // from there to the page stops everything for a moment.
  const FADE = 1600;
  const held = new THREE.WebGLRenderTarget(4, 4);
  held.texture.colorSpace = THREE.SRGBColorSpace;
  /** When the fade began, or 0. */
  let fadeFrom = 0;
  const over = { map: { value: held.texture }, opacity: { value: 0 } };
  const overScene = new THREE.Scene();
  overScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: over, depthTest: false, depthWrite: false, transparent: true,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(map, vUv).rgb, opacity);
        #include <colorspace_fragment>
      }`,
  })));
  // The way back to the opening screen is the exception: the model changes its size and place on the page, so there the
  // last picture does lie over the page.
  const veil = document.createElement('canvas');
  veil.className = 'veil';
  veil.hidden = true;
  let lifting: Animation | null = null;
  /** Only straight after drawing: the canvas is empty again once the frame has gone to the screen. */
  const dissolve = (ms: number) => {
    if (!veil.isConnected) document.body.append(veil);
    [veil.width, veil.height] = [canvas.width, canvas.height];
    veil.getContext('2d')!.drawImage(canvas, 0, 0);
    veil.hidden = false;
    lifting?.cancel();
    lifting = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
    lifting.onfinish = () => {
      veil.hidden = true;
      if (!touring) veil.width = veil.height = 0; // a screenful of memory, given back
    };
  };
  /** On to the first scene from `i` on that can be filmed. False if none is left. */
  const nextShot = (i: number): boolean => {
    while (touring!.shots[i] && !canShoot(touring!.shots[i]!)) i++;
    const shot = touring!.shots[i];
    if (!shot) return false;
    touring!.i = i;
    // Nobody sees the change from one scene to the next, so what moves can be where the scene needs it.
    const boat = 'follow' in shot && shot.follow === 'boat' ? boatFor() : undefined;
    touring!.boat = boat;
    touring!.fish = 0;
    // A boat crossing right in front of the lens is only a sheet of white: those that would come that near sit this one out.
    for (const b of boats) {
      b.g.visible = b === boat || 'live' in shot || 'follow' in shot || [0, 0.5, 1].every((u) => {
        const r = flyTo(shot, u);
        const flatOut = r.r * Math.sin(r.phi);
        return Math.hypot(r.tx + flatOut * Math.sin(r.theta) - b.cx, r.tz + flatOut * Math.cos(r.theta) - b.cz) > b.radius + 0.4;
      });
    }
    if (boat && 'follow' in shot && !iceOn[boat.lake]) {
      // It sails in a circle, so it starts where the middle of the scene will have town behind it. (Anywhere else, the
      // camera could be over the Square, with the flag across its lens.)
      const halfway = (boat.speed * (shot.seconds ?? SHOT)) / 2;
      boat.angle = Math.atan2(-boat.cx, boat.cz) - Math.PI - ((shot.from[0] + shot.to[0]) / 2) * RAD - halfway;
      boat.g.position.set(boat.cx + Math.cos(boat.angle) * boat.radius, 0.012, boat.cz + Math.sin(boat.angle) * boat.radius * 0.7);
    }
    if ('follow' in shot && shot.follow === 'train') life.cue(0.34);
    if ('follow' in shot && shot.follow === 'plane') flightShift += LANDING - planeAt();
    touring!.since = performance.now() / 1000;
    nameLife = 0;
    const s = liveNow();
    marks.choose(s);
    if (s !== null && lives[s]) {
      say(lives[s]!.label, new THREE.Vector3(lives[s]!.east, 0.6, -lives[s]!.north));
      nameLife = Infinity;
    }
    cb.onShot?.(i, boat && { lake: shape.lakes[boat.lake]!.name, ice: iceOn[boat.lake]! });
    return true;
  };
  const endTour = () => {
    touring = null;
    fadeFrom = 0;
    held.dispose(); // a screenful of memory, given back
    for (const b of boats) b.g.visible = true;
    nameLife = 0;
    marks.choose(null);
    Object.assign(rig, goal);
    camera.near = 0.25;
    setLens(1);
    resize();
    camera.updateProjectionMatrix();
    balloon.visible = pose === 'mood' || pose === 'time' || pose === 'intro';
    cb.onShot?.(null);
  };

  // ------------------------------------------------------------ pointer

  const ray = new THREE.Raycaster();
  let down: { x: number; y: number; moved: boolean; at: number } | null = null;
  // A flick keeps the camera turning after the finger lifts, and friction brings it to rest.
  const fling = { theta: 0, phi: 0 };
  // Two fingers pinch to zoom; one drags to look around.
  const fingers = new Map<number, { x: number; y: number }>();
  let pinch: { gap: number; zoom: number } | null = null;
  const gap = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  // Snow on the ice is pushed about by pressing on it, holding still a moment, then dragging. A quick drag still
  // turns the view (or, up and down on a phone, scrolls the page), so the hold is what tells them apart.
  const HOLD_MS = 260;
  const tmpV = new THREE.Vector3();
  let plowing: { x: number; z: number; r: number; since: number; fromX: number; fromY: number; pushed: boolean } | null = null;
  let holding = 0;
  const iceFlat = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.012);
  const aim = (x: number, y: number) => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1), camera);
  };
  const stopPlow = () => {
    clearTimeout(holding);
    holding = 0;
    plowing = null;
    canvas.style.cursor = '';
  };
  const onDown = (e: PointerEvent) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      stopPlow();
      pinch = { gap: gap(), zoom: user.zoom };
      down = null;
      cb.onTouch();
    } else {
      down = { x: e.clientX, y: e.clientY, moved: false, at: e.timeStamp };
      fling.theta = fling.phi = 0; // a finger down catches it
      if (plowable()) {
        aim(e.clientX, e.clientY);
        const ice = ray.intersectObjects(lakes.filter((_, i) => iceOn[i]), false)[0];
        const first = ray.intersectObjects(pinHits, false)[0] ?? ray.intersectObjects(tappable, false)[0];
        // Things on the ice have tap targets bigger than they are; only a press right on one is for it.
        const onSomething = first && !lakes.includes(first.object as THREE.Mesh) &&
          (pinHits.includes(first.object) || !ice || Math.hypot(first.object.getWorldPosition(tmpV).x - ice.point.x, tmpV.z - ice.point.z) < 0.09);
        if (ice && !onSomething) {
          const at = ice.point.clone();
          const held = down;
          holding = window.setTimeout(() => {
            holding = 0;
            if (down !== held || held.moved || !plowable()) return;
            // Taken: from here this finger is a plough, not a drag or a tap.
            held.moved = true;
            plowing = { x: at.x, z: at.z, r: brushAt(at), since: performance.now(), fromX: held.x, fromY: held.y, pushed: false };
            canvas.style.cursor = 'grabbing';
            navigator.vibrate?.(8);
            cb.onTouch();
          }, HOLD_MS);
        }
      }
    }
  };
  const onMove = (e: PointerEvent) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (plowing && e.timeStamp < plowing.since && Math.hypot(e.clientX - plowing.fromX, e.clientY - plowing.fromY) >= 6) {
      // A busy page can run the hold's timer before it gets to moves that came first: the finger never held still.
      // It was a drag all along.
      plowing = null;
      canvas.style.cursor = '';
    }
    if (plowing) {
      plowing.pushed = true;
      aim(e.clientX, e.clientY);
      const p = ray.ray.intersectPlane(iceFlat, new THREE.Vector3());
      if (p && snowField) {
        snowField.plow(plowing.x, plowing.z, p.x, p.z, plowing.r);
        plowing.x = p.x;
        plowing.z = p.z;
      }
      return;
    }
    if (pinch && fingers.size === 2) {
      const now = gap();
      if (now > 0 && pinch.gap > 0) user.zoom = clampZoom((pinch.zoom * pinch.gap) / now);
      return;
    }
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (!down.moved && Math.hypot(dx, dy) < 6) return;
    clearTimeout(holding); // moved before the hold: an ordinary drag
    if (!down.moved) cb.onTouch();
    down.moved = true;
    if (studio && e.shiftKey) {
      // The studio's pan: shift and drag slides the ground under the camera.
      const step = reach() / canvas.clientHeight;
      const th = rig.theta + user.theta;
      studio.east -= (dx * Math.cos(th) + dy * Math.sin(th)) * step;
      studio.north -= (dx * Math.sin(th) - dy * Math.cos(th)) * step;
      down.x = e.clientX;
      down.y = e.clientY;
      return;
    }
    user.theta -= dx * 0.006;
    user.phi = clampPhi(user.phi - dy * 0.004);
    // The speed of the drag, smoothed over the last few moves, in radians a second.
    const took = Math.max(4, e.timeStamp - down.at) / 1000;
    fling.theta += ((-dx * 0.006) / took - fling.theta) * 0.45;
    fling.phi += ((-dy * 0.004) / took - fling.phi) * 0.45;
    down.x = e.clientX;
    down.y = e.clientY;
    down.at = e.timeStamp;
  };
  const onUp = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (plowing) {
      // Held and let go without moving: a dent, as a tap makes.
      if (!plowing.pushed) snowField?.plow(plowing.x, plowing.z, plowing.x, plowing.z, plowing.r * 0.7);
      stopPlow();
      down = null;
      fling.theta = fling.phi = 0;
      return;
    }
    stopPlow();
    if (pinch) {
      // Lifting one finger of a pinch is not a tap, and the other finger doesn't start a drag.
      if (fingers.size === 0) pinch = null;
      down = null;
      return;
    }
    const wasTap = down && !down.moved;
    // Held still before letting go: no throw.
    if (calm || !down || !down.moved || e.timeStamp - down.at > 90) fling.theta = fling.phi = 0;
    fling.theta = Math.max(-5, Math.min(5, fling.theta));
    fling.phi = Math.max(-2, Math.min(2, fling.phi));
    down = null;
    if (!wasTap) return;
    // A key event first: found by how near it is on screen, not by hitting its shape.
    const live = marksShown() ? marks.pick(e.clientX, e.clientY, canvas, camera) : null;
    if (live !== null) {
      cb.onTouch();
      cb.onLive(live);
      return;
    }
    aim(e.clientX, e.clientY);
    const hit = ray.intersectObjects(pinHits, false)[0] ?? ray.intersectObjects(tappable, false)[0];
    if (!hit) return;
    cb.onTouch();
    (hit.object.userData.tap as (p: THREE.Vector3) => void)(hit.point);
  };
  const onLeave = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    stopPlow();
    if (fingers.size === 0) pinch = null;
    down = null;
    fling.theta = fling.phi = 0;
  };
  // A trackpad pinch arrives as a wheel with ctrl held; so does ctrl or ⌘ + scroll. A plain scroll still scrolls the page.
  const onWheel = (e: WheelEvent) => {
    if (!studio && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    user.zoom = clampZoom(user.zoom * Math.exp(e.deltaY * (studio ? 0.002 : 0.01)));
    cb.onTouch();
  };
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  // The page scrolls under a finger dragged up or down; while it is pushing snow, it mustn't.
  const onTouchMove = (e: TouchEvent) => { if (plowing) e.preventDefault(); };
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onLeave);
  canvas.addEventListener('pointerleave', onLeave);

  // ------------------------------------------------------------ snow, by the inch
  // Everything that snow changes, for a given depth on the ground. Roofs whiten before the grass is covered, the
  // ground goes from patches to one white by about two inches, trees take longer and conifers hold the most, and
  // from four inches the ploughs have left banks along the roads.
  const snowWhite = new THREE.Color('#f3f5f7');
  // Drifts: low mounds scattered over the open ground, which is how deep snow shows from the air. They are there
  // from a couple of inches and grow with the depth, wider and taller, and they take the light and the shadows
  // like everything else. None on the water, the airfield or a road (the ploughs have been).
  const driftSpots: { x: number; z: number; r: number; turn: number }[] = [];
  {
    const cell = (east: number, north: number) => `${Math.round(east / 0.09)},${Math.round(north / 0.09)}`;
    const paved = new Set<string>();
    for (const w of onLand) {
      for (let i = 0; i + 3 < w.points.length; i += 2) {
        const len = Math.hypot(w.points[i + 2]! - w.points[i]!, w.points[i + 3]! - w.points[i + 1]!);
        for (let d = 0; d <= len; d += 0.045) {
          const k = len ? d / len : 0;
          paved.add(cell(w.points[i]! + (w.points[i + 2]! - w.points[i]!) * k, w.points[i + 1]! + (w.points[i + 3]! - w.points[i + 1]!) * k));
        }
      }
    }
    const scatter = seeded(1906);
    for (let i = 0; i < 2600 && driftSpots.length < (lowMemory ? 500 : 1100); i++) {
      // Thick near town, where there is something to see them against, thinning out over the fields.
      const far = 0.5 + scatter() ** 1.6 * 11;
      const a = scatter() * Math.PI * 2;
      const east = Math.cos(a) * far;
      const north = Math.sin(a) * far;
      const r = 0.05 + scatter() * 0.09 + (far > shape.urbanRadius ? 0.06 : 0);
      const turn = scatter() * Math.PI;
      if (wet(east, north, 0.12) || inField(east, north) || taken(east, north, 0.2)) continue;
      let clear = true;
      for (let dx = -1; dx <= 1 && clear; dx++) for (let dy = -1; dy <= 1; dy++) if (paved.has(cell(east + dx * 0.09, north + dy * 0.09))) { clear = false; break; }
      if (clear) driftSpots.push({ x: east, z: -north, r, turn });
    }
  }
  const driftMat = new THREE.MeshLambertMaterial({ color: '#e9eef1' });
  const drifts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), driftMat, driftSpots.length);
  drifts.visible = false;
  drifts.frustumCulled = false;
  scene.add(drifts);
  const laySnow = (inches: number, month: number) => {
    const ground = 1 - Math.exp(-inches * 1.3);
    const roof = 1 - Math.exp(-inches * 1.8);
    const green = month >= 4 && month <= 10;
    snowUniforms.snowCover.value = ground;
    // Up to an inch the roofs are only frosted. Beyond that the snow lies on them as a layer, thicker by the inch
    // (and thicker than life, or it couldn't be seen), and the roof beneath goes back toward its own colour.
    const lying = Math.min(1, Math.max(0, (inches - 0.75) / 13));
    const loft = lying > 0 ? 0.0014 + 0.0085 * Math.sqrt(lying) : 0;
    snowCrowd.group.visible = lying > 0;
    snowCrowd.group.position.y = loft;
    {
      // Downtown's flat roofs carry it as a slab: the top rises and the edges stand under it.
      const at = capGeo.attributes.position!;
      const deep = loft * 1.25;
      for (let i = 0; i < roofCap.rise.length; i++) at.setY(i, roofCap.pos[i * 3 + 1]! + roofCap.rise[i]! * deep);
      at.needsUpdate = true;
      capGeo.computeBoundingSphere();
    }
    roofTints.forEach((c, i) => roofs.setColorAt(i, tmp.set(c).lerp(snowWhite, 0.82 * roof * (1 - 0.6 * Math.min(1, lying * 5)))));
    roofCrowd.recolour();
    snowCaps.visible = roof > 0.02;
    // A frost fades in; a slab is solid. (Solid also means it is drawn in depth order: see-through, its far edges
    // were painted over its own top, and every roof was a bowl.)
    const capMat = snowCaps.material as THREE.Material;
    const frost = inches <= 0.75;
    if (capMat.transparent !== frost) {
      capMat.transparent = frost;
      capMat.depthWrite = !frost;
      capMat.needsUpdate = true;
    }
    capMat.opacity = frost ? roof : 1;
    barnRoofMat.color.set('#5b5f66').lerp(tmp.set('#eef1f3'), roof);
    bankMat.color.set('#cbbf9f').lerp(tmp.set('#eef2f4'), ground);
    stoneMat.color.set('#e2dccd').lerp(tmp.set('#eef2f4'), ground * 0.6);
    landMat.color.set(GROUND[month] ?? '#6f9a5b');
    rimMat.color.copy(landMat.color);
    hillMat.color.copy(landMat.color);
    land.dress(month, inches);
    lawnMat.color.set(green ? '#5c9153' : '#8a8f62').lerp(tmp.set('#eef2f4'), ground);
    pitchMat.color.set('#4f9a4a').lerp(tmp.set('#e3ebe6'), ground);
    infieldMat.color.set(green ? '#7fa466' : '#9a9a6c').lerp(tmp.set('#e6ecea'), ground);
    shoreMat.color.set('#d8c9a2').lerp(tmp.set('#f4f7f9'), ground);
    dress(month, Math.round(inches * 2) / 2);
    for (const c of treeCrowds) c.recolour();
    terraceChairs.visible = green && inches < 1;
    for (const m of inSeason) m.visible = green && inches < 0.5;
    ploughMat.opacity = Math.min(1, Math.max(0, (inches - 3) / 4)) * 0.9;
    ploughed.visible = ploughMat.opacity > 0.02;
    const piled = Math.min(1, Math.max(0, (inches - 1.5) / 12));
    drifts.visible = piled > 0;
    if (drifts.visible) {
      driftSpots.forEach((d, i) => {
        const r = d.r * (0.4 + 0.6 * Math.sqrt(piled));
        dummy.position.set(d.x, 0, d.z);
        dummy.rotation.set(0, d.turn, 0);
        // Long across the wind, short along it, and never more than a low swell.
        dummy.scale.set(r * 1.6, r * (0.07 + 0.14 * piled), r * 0.85);
        dummy.updateMatrix();
        drifts.setMatrixAt(i, dummy.matrix);
      });
      drifts.instanceMatrix.needsUpdate = true;
    }
  };

  // ------------------------------------------------------------ who throws a shadow
  // Everything solid and lit does, and everything lit can be fallen on. What lies flat on the
  // ground (lawns, roads, runways, the land itself) only receives; clouds are too high and too soft.
  if (shadowed) {
    const size = new THREE.Vector3();
    const bounds = new THREE.Box3();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material;
      if (Array.isArray(mat) || !(mat as THREE.MeshLambertMaterial).isMeshLambertMaterial || mat === cloudMat || !mat.visible) return;
      m.receiveShadow = !m.userData.thin; // (a sail would lie half in its own)
      bounds.setFromObject(m).getSize(size);
      m.castShadow = !m.userData.clear && size.y > 0.012 && mat.blending === THREE.NormalBlending;
    });
    drifts.receiveShadow = true;
    drifts.castShadow = false;
  }

  // ------------------------------------------------------------ the big things, in pieces
  // (scene-tiles.ts: a camera down in the street then draws the street, not the county.)
  const inPieces = (whole: THREE.Mesh, pieces: THREE.Object3D, parts: THREE.Mesh[]) => {
    for (const m of parts) Object.assign(m, { castShadow: whole.castShadow, receiveShadow: whole.receiveShadow, renderOrder: whole.renderOrder });
    pieces.visible = whole.visible;
    scene.remove(whole);
    scene.add(pieces);
  };
  const crowd = (whole: THREE.InstancedMesh) => {
    const c = new Crowd(whole, 260);
    inPieces(whole, c.group, c.tiles);
    return c;
  };
  crowd(houses);
  const roofCrowd = crowd(roofs);
  const snowCrowd = crowd(roofSnow);
  const treeCrowds = [crowd(crowns), crowd(firs)];
  for (const o of [...scene.children]) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.geometry.index || inSeason.includes(m)) continue;
    if (!([siteMat, towerMat, roofTopMat, roadMat] as THREE.Material[]).includes(m.material as THREE.Material) || m.geometry.attributes.position!.count < 3 * 2500) continue;
    m.geometry.computeBoundingSphere();
    if (m.geometry.boundingSphere!.radius < 0.8) continue;
    const parts = cutMesh(m, 2500);
    inPieces(m, new THREE.Group().add(...parts), parts);
  }

  // ------------------------------------------------------------ frame loop

  let sky: SkyInput | null = null;
  const look: Look = lookAt(0.6, 0);
  let wetNow = 0;
  let stormNow = 0;
  let fogNow = 0;
  let blazeNow = 0;
  let elevationNow = 0.6;
  let last = performance.now();
  let clock = 0;
  let raf = 0;
  let spinning = 0;
  const white = new THREE.Color('#ffffff');
  const probe = new THREE.Vector3();

  // Keyed on the ratio too: setPixelRatio resizes the canvas itself, which would otherwise look like no change.
  let sizedFor = '';
  let canvasFor = '';
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const size = `${w}x${h}@${renderer.getPixelRatio()}`;
    // Lamps are drawn with a halo sized for the view from across town. From down in the street that is a fog of light.
    const halo = touring ? 0.5 : 1;
    const key = `${size}x${lensLength}x${halo}`;
    if (sizedFor !== key) {
      // A longer lens is only a change to the camera: sizing the canvas again would empty it.
      if (canvasFor !== size) {
        canvasFor = size;
        renderer.setSize(w, h, false);
        const pr = renderer.getPixelRatio();
        target.setSize(Math.round(w * pr), Math.round(h * pr));
      }
      sizedFor = key;
      lens.px.value.set(6 / w, 6 / h);
      camera.aspect = w / h;
      // Keep the town in frame on a tall phone and a wide desktop alike.
      camera.fov = w / h < 1 ? 52 : w / h < 1.8 ? 42 : 32;
      camera.fov = (2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) / lensLength) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      const px = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      for (const p of [stars, cityLights, traffic, fireflies, ...life.points]) p.uniforms.scale.value = (p.attenuate ? px : renderer.getPixelRatio()) * (p === cityLights || p === traffic ? halo : 1);
    }
  };

  /** The rest of a picture, once the scene itself is drawn: the lens, then the labels. To the screen, or to be kept. */
  const finish = (to: THREE.WebGLRenderTarget | null) => {
    renderer.setRenderTarget(to);
    if (useLens) {
      renderer.render(lensScene, lensCamera);
      // One check, early: a device that can't fill the buffer shows pure black. Draw direct from then on.
      if (!to && ++frames === 4) {
        const gl = renderer.getContext();
        const px = new Uint8Array(4);
        let lit = 0;
        for (const [fx, fy] of [[0.5, 0.9], [0.2, 0.6], [0.8, 0.3], [0.5, 0.5]]) {
          gl.readPixels(Math.floor(gl.drawingBufferWidth * fx!), Math.floor(gl.drawingBufferHeight * fy!), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          lit += px[0]! + px[1]! + px[2]!;
        }
        if (lit === 0) useLens = false;
      }
      // Then the labels, on top and in focus.
      camera.layers.set(LABELS);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = true;
    } else {
      camera.layers.enableAll();
      renderer.render(scene, camera);
    }
    renderer.setRenderTarget(null);
  };
  const layOver = (opacity: number) => {
    over.opacity.value = opacity;
    renderer.autoClear = false;
    renderer.render(overScene, lensCamera);
    renderer.autoClear = true;
  };
  // A phone readies each thing the first time it is drawn, and that takes a moment. So while the page is still loading
  // everything is drawn once, in view or not, and so is everything only the flyover uses: nothing is left to stop for later.
  const unseenYet: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (o.frustumCulled) unseenYet.push(o);
    o.frustumCulled = false;
  });
  const rehearse = () => {
    for (const o of unseenYet) o.frustumCulled = true;
    unseenYet.length = 0;
    nameTag.sprite.visible = true;
    nameTag.sprite.material.opacity = 0;
    finish(null);
    finish(held);
    layOver(0);
    nameTag.sprite.visible = false;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // Nothing is drawn while the tab is hidden or the model is scrolled out of view.
    if (document.hidden || !inView) return;
    const gap = now - last;
    const dt = Math.min(0.05, gap / 1000);
    last = now;
    // Judge the pace over a few seconds of frames actually drawn, once the first draw's shader compiles are behind
    // us. (Coming back to the tab or scrolling the model into view restarts the clock, so that gap isn't counted.)
    if (drawn > 8 && ratioStep < ratios.length - 1) {
      if (gaps.length === 0) paceFrom = now;
      gaps.push(gap);
      if (gaps.length >= 10 && now - paceFrom > 3000) {
        const median = gaps.sort((a, b) => a - b)[gaps.length >> 1]!;
        gaps.length = 0;
        if (median > 40) renderer.setPixelRatio(ratios[++ratioStep]!);
      }
    }
    clock += dt;
    resize();
    const ease = calm ? 1 : 1 - Math.exp(-dt * 2.4);

    // Sky.
    if (sky) {
      let t = sky.time;
      if (lapse > 0) {
        lapse = Math.max(0, lapse - dt * 6); // a day in four seconds
        t += (24 - lapse) * HOUR;
      }
      const { e, p } = elevation(t, sky.sunrise, sky.sunset);
      elevationNow = e;
      wetNow += (sky.wet - wetNow) * ease;
      stormNow += ((sky.storm ? 1 : 0) - stormNow) * ease;
      fogNow += ((sky.fog ?? 0) - fogNow) * ease;
      // Snow: what is lying, plus what a fall in progress adds. Flurries leave a dusting; snow in earnest whitens the
      // ground within a quarter of a minute even if the forecast's depth hasn't caught up. It starts at the
      // real depth and builds from there, and melts the same way when the picture changes.
      const snowWant = Math.max(sky.snowIn, sky.snowing ? (sky.wet > 0.6 ? 1.6 : 0.25) : 0);
      snowNow = snowNow < 0 ? (calm ? snowWant : sky.snowIn) : calm ? snowWant : snowNow + (snowWant - snowNow) * (1 - Math.exp(-dt * 0.14));
      const snowStep = Math.min(16, Math.round(snowNow * 8) / 8);
      if (snowStep !== snowDrawn || sky.month !== monthNow) {
        snowDrawn = snowStep;
        monthNow = sky.month;
        laySnow(snowStep, sky.month);
      }
      const snowGround = snowUniforms.snowCover.value;
      const want = lookAt(e, wetNow, stormNow, fogNow);
      // An evening the forecast gives a show to: the horizon burns and the sky above it goes to plum.
      const blaze = p > 0.5 ? (sky.sunsetGlow ?? 0) * Math.max(0, 1 - Math.abs(e - 0.04) / 0.34) * (1 - wetNow) * (1 - fogNow) : 0;
      if (blaze > 0) {
        want.horizon.lerp(tmp.set('#ff5d3a'), blaze * 0.62);
        want.top.lerp(tmp.set('#6b4189'), blaze * 0.5);
        want.light.lerp(tmp.set('#ff9a6a'), blaze * 0.5);
      }
      blazeNow = blaze;
      const k = lapse > 0 ? 1 : ease;
      look.top.lerp(want.top, k);
      look.horizon.lerp(want.horizon, k);
      look.light.lerp(want.light, k);
      look.sun += (want.sun - look.sun) * k;
      look.ambient += (want.ambient - look.ambient) * k;
      look.stars += (want.stars - look.stars) * k;
      look.glow += (want.glow - look.glow) * k;

      skyUniforms.top.value.copy(look.top);
      skyUniforms.horizon.value.copy(look.horizon);
      (scene.fog as THREE.Fog).color.copy(look.horizon);
      // In fog the haze that normally starts miles off closes in: downtown stays, the far shores go.
      (scene.fog as THREE.Fog).near = 11 - fogNow * 8;
      (scene.fog as THREE.Fog).far = 44 - fogNow * 22;
      // Rain, as far as the ground is concerned: wet streets and a roughened lake. Snow is neither.
      const raining = sky.snowing ? 0 : Math.max(0, Math.min(1, (wetNow - 0.3) / 0.5));
      waterUniforms.chop.value = Math.max(raining * (0.5 + stormNow * 0.5), Math.min(1, life.wind.mph / 24) * 0.9) - (life.wind.mph < 4 ? 0.55 : 0);
      hemi.intensity = look.ambient * (shadowed ? SKY_SHARE : 1.7);
      hemi.color.copy(look.top).lerp(white, 0.55 - look.glow * 0.25);
      hemi.groundColor.set('#9a9c86').lerp(tmp.set('#2a3560'), look.glow * 0.8);
      sunLight.color.copy(look.light);
      stars.uniforms.opacity.value = look.stars;
      for (const l of lit) l.m.emissiveIntensity = look.glow * l.k;
      marble.emissiveIntensity = look.glow * 0.5 + capitolPulse * 1.2;
      inShade.emissiveIntensity = look.glow * 0.36 + capitolPulse;
      capitolGlass.emissiveIntensity = look.glow * 0.85 + capitolPulse;
      cityLights.uniforms.opacity.value = look.glow * (1 - wetNow * 0.3);
      traffic.uniforms.opacity.value = 0.35 + look.glow * 0.65;
      roadMat.color.set('#d9d0bd').lerp(tmp.set('#a9afb4'), snowGround).lerp(tmp.set('#d3d9df'), Math.min(1, Math.max(0, (snowNow - 9) / 7)) * 0.7).lerp(tmp.set('#8d8a84'), raining * 0.75).multiplyScalar(0.3 + 0.7 * Math.min(1, look.ambient)).lerp(tmp.set('#6b4a2c'), look.glow * 0.8);
      cloudMat.color.copy(look.horizon).lerp(white, (e > 0.2 ? 0.75 : 0.25) * (1 - stormNow * 0.8)).lerp(tmp.set('#ff8d78'), blazeNow * 0.7);

      // The sun crosses the far (north-western) sky so it sets where Madison watches it set: over the big lake.
      const up = e > -0.08;
      sunDisc.visible = up;
      const a = Math.PI * p;
      sunDisc.position.set(Math.cos(a) * 46 - 8, Math.sin(a) * 30 + 0.5, -52 + Math.sin(a) * 6);
      // Stylized: the key light never comes from in front, so the town is never a silhouette. It rises in the
      // east behind the viewer's right shoulder, swings round through the south, and by evening rakes in low
      // from the west, the viewer's left, which is what draws the shadows out across the streets. After dark
      // it becomes the moon: higher, from the same side, and still, so the night's faint shadows hold.
      const dark = Math.min(1, Math.max(0, -e * 3));
      const day = 1 - dark;
      lightDir.set((Math.cos(a) * 8 - Math.sin(a) * 3) * day - 5 * dark, 3 + Math.max(0, e) * 6 + dark * 2.6, 2 + Math.sin(a) * 3 * day + dark).normalize();
      // With real shadows, light is moved from the sky to the sun, or a shadow is only a hint: open ground stays
      // exactly as bright as it was, and what the sky gave up is what a shadow now takes away.
      sunLight.intensity = shadowed ? Math.min(look.sun * 2.6, (look.sun * 0.51 + look.ambient * (1.7 - SKY_SHARE)) / Math.max(0.2, lightDir.y)) : look.sun;
      // Under cloud or in fog the light comes from everywhere, and shadows all but go.
      sunLight.shadow.intensity = 0.92 * (1 - wetNow * 0.85) * (1 - fogNow * 0.9);
      waterUniforms.night.value = look.glow * (1 - wetNow * 0.3) * (1 - fogNow * 0.6);
      const sunColor = (sunDisc.material as THREE.MeshBasicMaterial).color.set('#ff9a52').lerp(tmp.set('#fff3c4'), Math.min(1, Math.max(0, e * 2.2)));
      moonUniforms.opacity.value = Math.min(1, Math.max(0, -e * 3)) * (1 - wetNow * 0.8);
      moonUniforms.phase.value = sky.moonPhase ?? 0.5;
      // How much of it is lit: a new moon lays no path on the water.
      const moonLit = (1 - Math.cos((sky.moonPhase ?? 0.5) * Math.PI * 2)) / 2;
      moon.visible = e < 0;

      // Whichever is up lights the sky around it and lays a path on the water.
      const body = up ? sunDisc : moon;
      const dry = 1 - wetNow * 0.85;
      skyUniforms.body.value.copy(body.position).sub(camera.position).normalize();
      skyUniforms.bodyColor.value.copy(up ? sunColor : tmp.set('#aab6e8'));
      skyUniforms.bodyGlow.value = (up ? 0.55 + (1 - Math.max(0, e)) * 0.6 : 0.3 * moonUniforms.opacity.value * (0.2 + 0.8 * moonLit)) * dry * (1 - fogNow * 0.7);
      waterUniforms.body.value.copy(skyUniforms.body.value);
      waterUniforms.bodyColor.value.copy(skyUniforms.bodyColor.value);
      waterUniforms.glint.value = (up ? 1 : 0.12 + 0.6 * moonLit) * dry * (1 - fogNow * 0.8);
      // The same light on ice, while the ice is bare enough to show it: gone by about three inches of snow.
      waterUniforms.sheen.value = (up ? 1 : 0.12 + 0.6 * moonLit) * dry * (1 - fogNow * 0.8);
      // (Except where someone has cleared it.)
      waterUniforms.deepSnow.value = Math.min(1, Math.max(0, (snowNow - 0.75) / 2.5));
      waterUniforms.keyLight.value.copy(lightDir);
      waterUniforms.iceLight.value = Math.min(1, 0.25 + Math.max(0, e + 0.1) * 2.4);
      waterUniforms.skyTop.value.copy(look.top);
      waterUniforms.skyHorizon.value.copy(look.horizon);
      waterUniforms.deep.value.set('#2a78a8').multiplyScalar(Math.min(1, 0.16 + Math.max(0, e + 0.15) * 1.6)).lerp(tmp.set('#5d6f78'), wetNow * 0.5);
      // Each lake freezes and thaws on its own; the rivers once every lake has.
      lakeMats.forEach((m, i) => {
        const f = m.uniforms.frozen!;
        f.value += ((iceOn[i] ? 1 : 0) - f.value) * ease;
        const sh = m.uniforms.shore!;
        sh.value += (shoreTo[i]! - sh.value) * ease;
      });
      const rf = waterMat.uniforms.frozen!;
      rf.value += ((iceOn.every(Boolean) ? 1 : 0) - rf.value) * ease;
      waterUniforms.snowy.value = snowGround;
      waterUniforms.buried.value = Math.min(1, Math.max(0, (snowNow - 4) / 6));

      // Fireflies: June to August, after dark, when it isn't raining.
      const summer = sky.month >= 6 && sky.month <= 8 && lapse === 0;
      fireflies.uniforms.opacity.value += ((summer && e < -0.15 && sky.wet < 0.3 ? 0.9 : 0) - fireflies.uniforms.opacity.value) * ease;

      // Weather. Snow drifts down as flakes; rain comes as streaks, more of them and more aslant the harder it blows.
      const falling = sky.wet > 0.3;
      dropMat.opacity += ((falling && sky.snowing ? 0.75 : 0) - dropMat.opacity) * ease;
      streakMat.opacity += ((falling && !sky.snowing ? 0.3 + sky.wet * 0.25 : 0) - streakMat.opacity) * ease;
      // Flurries are a few flakes; snow in earnest fills the air.
      const live = sky.snowing ? (sky.wet > 0.6 ? 1250 : 380) : Math.round(drops * (sky.storm ? 1 : sky.wet > 0.6 ? 0.65 : 0.3));
      const snowOn = dropMat.opacity > 0.02;
      const rainOn = streakMat.opacity > 0.02;
      weather.visible = snowOn;
      rain.visible = rainOn;
      if (snowOn || rainOn) {
        const fall = sky.snowing ? 0.9 : 7 + stormNow * 3;
        const wind = sky.snowing ? 0 : (0.06 + Math.min(0.3, life.wind.mph * 0.012) + stormNow * 0.2) * (life.wind.x < 0 ? -1 : 1);
        const len = 0.16 + stormNow * 0.1;
        for (let i = 0; i < live; i++) {
          let x = dropPos[i * 3]! + (sky.snowing ? Math.sin(clock * 1.3 + i) * 0.25 : wind * fall) * dt;
          let y = dropPos[i * 3 + 1]! - fall * dt;
          if (y < 0) y = 6;
          if (x > 7) x -= 14;
          if (x < -7) x += 14;
          dropPos[i * 3] = x;
          dropPos[i * 3 + 1] = y;
          if (rainOn) {
            const z = dropPos[i * 3 + 2]!;
            streakPos.set([x, y, z, x - wind * len, y + len, z], i * 6);
          }
        }
        if (snowOn) {
          dropGeo.setDrawRange(0, live);
          dropGeo.attributes.position!.needsUpdate = true;
          dropMat.size = 3;
          weather.position.set(rig.tx, 0, rig.tz);
        }
        if (rainOn) {
          streakGeo.setDrawRange(0, live * 2);
          streakGeo.attributes.position!.needsUpdate = true;
          rain.position.set(rig.tx, 0, rig.tz);
        }
      }

      // Lightning, every several seconds while it storms: a bolt somewhere over town and one soft
      // flash that fades in under half a second. With reduced motion there is none.
      if (sky.storm && !calm && lapse === 0) {
        nextStrike -= dt;
        if (nextStrike <= 0) {
          nextStrike = 5 + Math.random() * 8;
          const a = Math.random() * Math.PI * 2;
          const r = 1.5 + Math.random() * 4;
          strike(rig.tx + Math.cos(a) * r, rig.tz - 1.5 + Math.sin(a) * r);
        }
      }
      flash = flash > 0.01 ? flash * Math.exp(-dt * 7) : 0;
      bolt.visible = flash > 0.25;
      boltMat.opacity = Math.min(1, flash * 1.6);
      if (flash > 0) {
        const pale = tmp.set('#c9cff0');
        hemi.intensity += flash * 0.9;
        skyUniforms.top.value.lerp(pale, flash * 0.35);
        skyUniforms.horizon.value.lerp(pale, flash * 0.45);
        (scene.fog as THREE.Fog).color.lerp(pale, flash * 0.45);
        cloudMat.color.lerp(pale, flash * 0.5);
      }
    }

    // Clouds drift; more of them show when it's grey.
    clouds.forEach((c, i) => {
      // They ride the real wind: its bearing, and faster the harder it blows.
      const push = (c.userData.speed as number) * dt * (calm ? 0 : 1) * (0.35 + life.wind.mph / 9);
      c.position.x += life.wind.x * push;
      c.position.z += life.wind.z * push;
      if (c.position.x > 18) c.position.x = -18;
      if (c.position.x < -18) c.position.x = 18;
      if (c.position.z > 2) c.position.z = -20;
      if (c.position.z < -20) c.position.z = 2;
      // Never fly through one: a cloud close to the camera is just a grey wall. A good sunset wants a few to light up.
      c.visible = i < Math.max(4 + Math.round(wetNow * 8), blazeNow > 0.15 ? 8 : 0) && fogNow < 0.5 && c.position.distanceTo(camera.position) > 6;
    });
    cloudMat.opacity = 0.6 + wetNow * 0.35;

    // Everything that keeps its own time.
    waterUniforms.time.value = clock;
    for (const p of [stars, cityLights, fireflies]) p.uniforms.time.value = clock;
    fireflies.points.position.set(rig.tx, 0, rig.tz);

    // Traffic.
    cars.forEach((c, i) => {
      const r = c.route;
      // Where it is now decides how fast it goes next: within a mile or so of the Capitol, a city car crawls.
      const want = c.d * r.len;
      let k = 1;
      while (k < r.cum.length - 1 && r.cum[k]! < want) k++;
      const f = (want - r.cum[k - 1]!) / Math.max(1e-6, r.cum[k]! - r.cum[k - 1]!);
      const j = (k - 1) * 2;
      const fromCenter = Math.hypot(r.pts[j]!, r.pts[j + 1]!);
      const crawl = r.highway ? 1 : 0.45 + 0.55 * Math.min(1, Math.max(0, (fromCenter - 0.8) / 2));
      c.d = (((c.d + (c.speed * crawl * dt * (calm ? 0 : 1)) / r.len) % 1) + 1) % 1;
      traffic.pos[i * 3] = r.pts[j]! + (r.pts[j + 2]! - r.pts[j]!) * f;
      traffic.pos[i * 3 + 2] = -(r.pts[j + 1]! + (r.pts[j + 3]! - r.pts[j + 1]!) * f);
      traffic.pos[i * 3 + 1] = r.bridged ? Math.max(0.05, bridge!.height(traffic.pos[i * 3]!, -traffic.pos[i * 3 + 2]!) + 0.014) : 0.05;
    });
    traffic.geo.attributes.position!.needsUpdate = true;

    // The plane: along its flight path if it has one, otherwise a plain loop.
    if (airport) {
      roll = Math.max(0, roll - dt * 0.8);
      if (flight) {
        const t = planeAt();
        const here2 = flight.getPointAt(t);
        const next = flight.getPointAt((t + 0.004) % 1);
        const after = flight.getPointAt((t + 0.02) % 1);
        plane.position.copy(here2);
        plane.lookAt(next);
        plane.rotateY(Math.PI); // the model's nose points down -z
        // Bank into the turn.
        const h1 = Math.atan2(next.x - here2.x, next.z - here2.z);
        const h2 = Math.atan2(after.x - next.x, after.z - next.z);
        let turn = h2 - h1;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        plane.rotateZ(Math.max(-0.5, Math.min(0.5, turn * 4)) + (roll > 0 ? (1 - roll) * Math.PI * 2 : 0));
      } else {
        const pa = clock * 0.085 + 2;
        plane.position.set(Math.cos(pa) * 4.6 + airport.east * 0.35, 2.1 + Math.sin(clock * 0.3) * 0.15, Math.sin(pa) * 3.6 - airport.north * 0.35);
        plane.rotation.set(0, -pa + Math.PI, 0);
        plane.rotateZ(-0.25 + (1 - roll) * Math.PI * 2 * (roll > 0 ? 1 : 0));
      }
      // The tower's beacon turns: green, then white.
      (beacon.material as THREE.MeshBasicMaterial).color.set(Math.floor(clock * 1.2) % 2 ? '#58f08a' : '#ffffff');
    }

    life.tick({ dt, clock, glow: look.glow, e: elevationNow, wet: wetNow, camera });

    // Names fade.
    nameLife = Math.max(0, nameLife - dt);
    nameTag.sprite.material.opacity = Math.min(1, nameLife * 2.5);
    nameTag.sprite.visible = nameLife > 0;
    if (nameLife > 0) {
      const far = camera.position.distanceTo(nameTag.sprite.position) * 0.05;
      nameTag.sprite.scale.set(far * 5.33, far, 1);
    }

    // Boats sail lazy circles; a tapped one spins like it caught a gust.
    const dabs: Dab[] = [];
    for (const b of boats) {
      const was = { x: b.g.position.x, z: b.g.position.z, turn: b.g.rotation.y };
      b.angle += b.speed * dt * (1 + b.spin * 5) * (calm ? 0 : 1);
      b.spin = Math.max(0, b.spin - dt * 0.7);
      const heading = -b.angle + b.spin * 9;
      // A ring from a tap, when it arrives: a shove away from where it came from, a lift, and a roll or a
      // pitch depending on whether it took the boat on the beam or the bow. Weaker the farther it has come.
      for (const ring of rings) {
        if (ring.met.has(b) || !b.hull.visible) continue;
        const dx = b.g.position.x - ring.x;
        const dz = b.g.position.z - ring.z;
        const far = Math.hypot(dx, dz);
        if (far > (clock - ring.born) * RING_SPEED) continue;
        ring.met.add(b);
        const hit = ring.strength / (1 + far * far * 1.6);
        const ux = dx / (far || 1);
        const uz = dz / (far || 1);
        // The boat's own axes on the water: forward, and to starboard.
        const fx = Math.sin(heading);
        const fz = Math.cos(heading);
        b.rollV += (ux * fz - uz * fx) * hit * 3.4;
        b.pitchV -= (ux * fx + uz * fz) * hit * 2.2;
        b.heaveV += hit * 0.2;
        b.pushVX += ux * hit * 0.1;
        b.pushVZ += uz * hit * 0.1;
      }
      // The springs, stepped small enough to stay stable on a slow frame.
      for (let left = dt; left > 1e-5; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        b.rollV += (-b.roll * 46 - b.rollV * 1.5) * h;
        b.roll += b.rollV * h;
        b.pitchV += (-b.pitch * 60 - b.pitchV * 2.4) * h;
        b.pitch += b.pitchV * h;
        b.heaveV += (-b.heave * 90 - b.heaveV * 3.2) * h;
        b.heave += b.heaveV * h;
        b.pushVX += (-b.pushX * 1.6 - b.pushVX * 1.9) * h;
        b.pushVZ += (-b.pushZ * 1.6 - b.pushVZ * 1.9) * h;
        b.pushX += b.pushVX * h;
        b.pushZ += b.pushVZ * h;
      }
      b.g.position.set(b.cx + Math.cos(b.angle) * b.radius + b.pushX, 0.012 + Math.max(-0.012, b.heave), b.cz + Math.sin(b.angle) * b.radius * 0.7 + b.pushZ);
      b.g.rotation.y = heading;
      b.g.rotation.x = Math.max(-0.5, Math.min(0.5, b.pitch));
      b.g.rotation.z = Math.sin(clock * 1.7 + b.angle) * 0.07 + b.spin * 0.35 + Math.min(0.32, life.wind.mph * 0.013) * Math.sin(b.angle + Math.atan2(life.wind.z, life.wind.x)) + Math.max(-0.7, Math.min(0.7, b.roll));
      // What the hull does to the water: it lifts it at the bow and lets it fall at the stern, in proportion to its
      // way through the water (the wake), and its two ends sweep round when it spins (the rings).
      if (water && b.hull.visible && b.g.visible && dt > 0 && clock > 0.5) {
        const way = Math.min(0.6, Math.hypot(b.g.position.x - was.x, b.g.position.z - was.z) / dt);
        const sweep = Math.min(9, Math.abs(b.g.rotation.y - was.turn) / dt);
        const fx = Math.sin(b.g.rotation.y);
        const fz = Math.cos(b.g.rotation.y);
        const slow = way * 0.36;
        const fast = sweep * 0.011;
        dabs.push({ x: b.g.position.x + fx * 0.1, z: b.g.position.z + fz * 0.1, slow, fast, cells: 0.03 * cellsPerMile });
        dabs.push({ x: b.g.position.x - fx * 0.1, z: b.g.position.z - fz * 0.1, slow: -slow * 0.85, fast: -fast, cells: 0.03 * cellsPerMile });
      }
    }
    for (let i = rings.length - 1; i >= 0; i--) if (clock - rings[i]!.born > 14) rings.splice(i, 1);
    if (water && sky) {
      // Rain: drops land where you're looking, more of them the harder it comes down.
      const raining = sky.snowing || iceOn.every(Boolean) ? 0 : Math.max(0, Math.min(1, (wetNow - 0.3) / 0.5));
      for (let i = Math.random() < raining * 14 * dt ? Math.ceil(raining * 5) : 0; i > 0; i--) {
        water.drop(rig.tx + (Math.random() - 0.5) * 2.6, rig.tz + (Math.random() - 0.5) * 2.6, 0.9 + Math.random() * 0.8);
      }
      // Only a boat under sail makes a wake, and none sails on ice.
      water.step(dt, dabs);
      waterUniforms.waves.value = water.texture;
      // Per mile, not per cell, so a finer grid shows the same wave the same way. (Ice has none: each water sees to that.)
      waterUniforms.waveGain.value = 0.027 * cellsPerMile;
    }

    // On the ice: the snow settles after a push, and the fish skid, flop and go home.
    if (isFrozen && sky) {
      snowField?.step(dt, sky.snowing);
      fish.step(dt, {
        onIce: (x, z) => onIce(x, -z, -0.025),
        snowAt: (x, z) => (snowNow > 0.2 ? waterUniforms.snowy.value * (snowField ? snowField.at(x, z) : 1) : 0),
        plow: (ax, az, bx, bz, r) => { if (snowField && snowNow > 0.2) snowField.plow(ax, az, bx, bz, r); },
        shanties: boats.filter((b) => iceOn[b.lake]).map((b) => ({ x: b.g.position.x, z: b.g.position.z })),
      });
    }

    secrets.step(clock, dt, (x, z, strength) => water?.drop(x, z, strength));

    // Balloon.
    lift = Math.max(0, lift - dt * 0.5);
    const ba = clock * 0.07 + 1.2;
    balloon.position.set(Math.cos(ba) * 2.6 - 1.2, 1.6 + Math.sin(clock * 0.5) * 0.08 + Math.sin(lift * Math.PI) * 1.1, Math.sin(ba) * 1.4 - 1.6);
    balloon.rotation.y = clock * 0.2 + lift * 6;

    // Birds.
    const fa = clock * 0.22;
    flock.position.set(Math.cos(fa) * 3.2 + 0.8, 1.15 + Math.sin(clock * 0.4) * 0.15, Math.sin(fa) * 2.2 + 0.6);
    flock.rotation.y = -fa;
    for (const w of wings) w.rotation.z = Math.sin(clock * 9) * 0.6 * (w.userData.side as number);

    // Confetti.
    capitolPulse = Math.max(0, capitolPulse - dt * 1.4);
    if (sparkLife > 0) {
      sparkLife = Math.max(0, sparkLife - dt * 0.6);
      for (let i = 0; i < sparkN; i++) {
        sparkVel[i * 3 + 1] = sparkVel[i * 3 + 1]! - 2.6 * dt;
        for (let k = 0; k < 3; k++) sparkPos[i * 3 + k] = sparkPos[i * 3 + k]! + sparkVel[i * 3 + k]! * dt;
      }
      sparkGeo.attributes.position!.needsUpdate = true;
      sparkMat.opacity = sparkLife;
    }

    // Ripples.
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i]!;
      rp.life -= dt * 0.9;
      const s = (1 - rp.life) * 0.7 + 0.05;
      rp.m.scale.set(s, s, s);
      (rp.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, rp.life) * 0.8;
      if (rp.life <= 0) {
        scene.remove(rp.m);
        rp.m.geometry.dispose();
        ripples.splice(i, 1);
      }
    }

    hop = Math.max(0, hop - dt);

    // Routes draw themselves out, then a traveller runs each one, slower for the longer trips.
    for (const r of trips) {
      const grown = Math.min(1, Math.max(0, (clock - r.born) * 0.9));
      r.tube.geometry.setDrawRange(0, Math.floor((r.total * grown) / 3) * 3);
      const t = ((clock - r.born) / r.period) % 1.25;
      r.dot.visible = grown >= 1 && t <= 1 && !calm;
      if (r.dot.visible) {
        r.dot.position.copy(r.curve.getPoint(t));
        r.dot.scale.setScalar(Math.max(1, reach() / 7));
      }
    }
    const beat = 1 + ((clock * 0.7) % 1) * 1.8;
    youRing.scale.set(beat, beat, beat);
    (youRing.material as THREE.MeshBasicMaterial).opacity = 1 - ((clock * 0.7) % 1);
    const youSize = reach() * 0.05;
    youTag.sprite.scale.set(youSize * 5.33, youSize, 1);

    // The key events: notes rise, wheels turn, balloons bob. They keep their size on screen as the camera moves.
    marks.tick({ dt, clock, glow: look.glow, camera, size: Math.max(touring ? 0.4 : 0.9, Math.min(3.6, reach() / 3.6)), shown: marksShown() });
    const named = touring ? liveNow() : liveChosen;
    if (named !== null) {
      const top = marks.top(named);
      if (top) nameTag.sprite.position.copy(top);
    }

    // Beacons rise, breathe, and the chosen one stands taller.
    beacons.forEach((b, i) => {
      const grown = Math.min(1, (clock - b.born) * 1.6);
      const chosen = focused === null || focused === i;
      const h = (chosen ? 1 : 0.55) * grown;
      b.beam.scale.set(1, Math.max(0.001, h), 1);
      b.beam.position.y = h * 0.6;
      (b.beam.material as THREE.MeshBasicMaterial).opacity = chosen ? 0.75 : 0.35;
      const pulse = 1 + ((clock * 0.8 + i * 0.3) % 1) * 1.6;
      b.ring.scale.set(pulse, pulse, pulse);
      (b.ring.material as THREE.MeshBasicMaterial).opacity = (1 - ((clock * 0.8 + i * 0.3) % 1)) * 0.7 * grown;
      b.label.position.y = h * 1.2 + 0.26;
      const size = (focused === i ? 0.62 : 0.46) * (reach() / 9) * grown;
      b.label.scale.set(size, size, size);
    });

    // Camera: ease toward the pose, plus whatever the person has dragged.
    if (pose === 'thinking' && !calm) spinning += dt * 0.9;
    if (pose === 'intro' && !calm) {
      // The introduction: one slow, scripted pass. In from the west, round past the causeway, low
      // by the Capitol from across Lake Monona, then up and back to where the opening view rests.
      // Real seconds, not animation ticks: on a slow phone the flight must still keep pace with the words.
      const raw = Math.min(1, (now / 1000 - introFrom) / FLYOVER);
      const t = raw * raw * (3 - 2 * raw); // ease in and out
      const seg = Math.min(FLIGHT.length - 2, Math.floor(t * (FLIGHT.length - 1)));
      const u = t * (FLIGHT.length - 1) - seg;
      const key = (i: number) => FLIGHT[Math.max(0, Math.min(FLIGHT.length - 1, i))]!;
      const along = (pick: (k: Rig) => number) => {
        const [p0, p1, p2, p3] = [pick(key(seg - 1)), pick(key(seg)), pick(key(seg + 1)), pick(key(seg + 2))];
        return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
      };
      rig.tx = along((k) => k.tx);
      rig.ty = along((k) => k.ty);
      rig.tz = along((k) => k.tz);
      rig.theta = along((k) => k.theta);
      rig.phi = along((k) => k.phi);
      rig.r = along((k) => k.r);
    }
    const base = pose === 'results' ? fitPins() : goal;
    const g = visit && clock < visit.until && pose !== 'thinking' ? { ...base, tx: visit.x, tz: visit.z, ty: 0.55, r: 3.4, phi: 1.12 } : base;
    const glide = pose === 'intro' && !calm ? 0 : ease;
    rig.tx += (g.tx - rig.tx) * glide;
    rig.ty += (g.ty - rig.ty) * glide;
    rig.tz += (g.tz - rig.tz) * glide;
    rig.r += (g.r - rig.r) * glide;
    rig.phi += (g.phi - rig.phi) * glide;
    rig.theta += (g.theta + (pose === 'thinking' ? spinning : 0) - rig.theta) * glide;
    if (!down && (fling.theta !== 0 || fling.phi !== 0)) {
      user.theta += fling.theta * dt;
      user.phi = clampPhi(user.phi + fling.phi * dt);
      const rub = Math.exp(-dt * 2.6);
      fling.theta = Math.abs(fling.theta) < 0.01 ? 0 : fling.theta * rub;
      fling.phi = Math.abs(fling.phi) < 0.01 ? 0 : fling.phi * rub;
    }
    if (studio) Object.assign(rig, { tx: studio.east, ty: studio.up ?? 0, tz: -studio.north, theta: (-studio.bearing * Math.PI) / 180, phi: ((90 - studio.tilt) * Math.PI) / 180, r: studio.miles });
    if (touring) {
      const u = Math.min(1, Math.max(0, now / 1000 - touring.since) / lasts());
      Object.assign(rig, flyTo(shotNow()!, u));
      resize(); // for the lens, if it has changed
      const b = touring.boat;
      if (b && iceOn[b.lake] && touring.fish < 2 && u > [0.14, 0.5][touring.fish]!) {
        // Out on the ice, something ought to happen.
        touring.fish++;
        b.rollV += 2.4;
        b.heaveV += 0.1;
        fish.launch(b.g.position.x, b.g.position.z);
      }
    }
    /** The camera goes where it is told, near or far. */
    const free = Boolean(studio || touring);
    const drift = calm || free ? 0 : Math.sin(clock * 0.12) * 0.07;
    const th = rig.theta + user.theta + drift;
    const ph = free ? Math.max(0.001, Math.min(touring ? 2 : 1.57, rig.phi + user.phi)) : Math.max(0.35, Math.min(1.5, rig.phi + user.phi));
    zoomNow += (user.zoom - zoomNow) * (calm ? 1 : 1 - Math.exp(-dt * 9));
    const far = reach();
    // Closer in, look lower: the target drops toward the ground so the town doesn't slide off the bottom.
    const ty = free ? rig.ty : rig.ty * Math.min(1, far / rig.r);
    if (studio) {
      // Near enough to look at one bridge pier, or far enough for the whole county, with no haze in the way unless there's fog.
      camera.near = Math.min(0.25, far * 0.05);
      camera.updateProjectionMatrix();
      const haze = scene.fog as THREE.Fog;
      if (fogNow < 0.05) haze.near = far * 3;
      if (fogNow < 0.05) haze.far = far * 3 + 60;
      for (const g of [balloon, plane, flock, ...clouds]) g.visible = false;
    }
    if (touring) {
      camera.near = Math.min(0.25, far * 0.05);
      camera.updateProjectionMatrix();
      const s = shotNow()!;
      balloon.visible = 'follow' in s && s.follow === 'balloon';
      if ('follow' in s) {
        // Where a following camera will go isn't known beforehand, so a boat that it comes up against leaves then.
        probe.set(rig.tx + far * Math.sin(ph) * Math.sin(th), 0, rig.tz + far * Math.sin(ph) * Math.cos(th));
        for (const b of boats) if (b !== touring.boat && Math.hypot(b.g.position.x - probe.x, b.g.position.z - probe.z) < 0.5) b.g.visible = false;
      }
    }
    camera.position.set(rig.tx + far * Math.sin(ph) * Math.sin(th), ty + far * Math.cos(ph), rig.tz + far * Math.sin(ph) * Math.cos(th));
    camera.lookAt(rig.tx, ty, rig.tz);
    dome.position.copy(camera.position);
    stars.points.position.copy(camera.position);

    swayUniforms.swayTime.value = calm ? 0 : clock;
    swayUniforms.swayWind.value.set(life.wind.x, life.wind.z, calm ? 0 : 0.0016 + Math.min(1, life.wind.mph / 26) * 0.011);

    // The light, and the square of ground its shadow map covers: centred a little beyond what the camera
    // is looking at, sized to the view, and moved only in whole texels so the shadows' edges don't crawl.
    {
      const want = Math.min(16, Math.max(studio ? 0.5 : touring ? 1.6 : 3.2, far * 1.25));
      // Resize in steps, not continuously: every change of size re-cuts every edge.
      if (shadowSpan === 0 || want > shadowSpan * 1.02 || want < shadowSpan * 0.7) shadowSpan = want * 1.18;
      lightRight.crossVectors(lightUp.set(0, 1, 0), lightDir).normalize();
      lightUp.crossVectors(lightDir, lightRight);
      const ahead = shadowSpan * 0.16 * (free ? Math.sin(ph) : 1);
      lightAt.set(rig.tx - Math.sin(th) * ahead, 0, rig.tz - Math.cos(th) * ahead);
      const texel = shadowSpan / SHADOW_MAP;
      const rx = lightAt.dot(lightRight);
      const ry = lightAt.dot(lightUp);
      lightAt.addScaledVector(lightRight, Math.round(rx / texel) * texel - rx).addScaledVector(lightUp, Math.round(ry / texel) * texel - ry);
      sunLight.target.position.copy(lightAt);
      sunLight.position.copy(lightAt).addScaledVector(lightDir, 20);
      if (shadowed) {
        const cam = sunLight.shadow.camera;
        if (cam.right !== shadowSpan / 2) {
          cam.left = cam.bottom = -shadowSpan / 2;
          cam.right = cam.top = shadowSpan / 2;
          cam.updateProjectionMatrix();
        }
        renderer.shadowMap.needsUpdate = true;
      }
    }

    if (useLens) {
      lens.focus.value = probe.set(rig.tx, touring ? Math.max(0.03, rig.ty) : 0.15, rig.tz).project(camera).y * 0.5 + 0.5;
      // The wider the view, the gentler the blur: a whole county shouldn't go soft.
      lens.strength.value = studio ? 0 : touring ? 0.4 : Math.min(1, Math.max(0.3, 8 / reach()));
      camera.layers.set(0);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    }
    finish(null);
    if (fadeFrom) {
      const gone = Math.min(1, (now - fadeFrom) / FADE);
      if (gone < 1) layOver(1 - gone * gone * (3 - 2 * gone));
      else fadeFrom = 0;
    }
    if (drawn === 1) rehearse();
    if (touring) {
      // This picture is the last of its shot: keep it, to fade over the next.
      const done = now / 1000 - touring.since >= lasts();
      if (touring.over) {
        dissolve(550);
        endTour();
      } else if (done) {
        held.setSize(target.width, target.height);
        finish(held);
        if (nextShot(touring.i + 1)) fadeFrom = now;
        else {
          dissolve(1600);
          endTour();
        }
      }
    }
    // A few frames in, the expensive first draw (shader compiles, uploads) is behind us.
    if (++drawn === 4) cb.onReady?.();
  };
  let drawn = 0;
  let inView = true;
  const watcher = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
    inView = entries.some((en) => en.isIntersecting);
    if (inView) last = performance.now();
  });
  watcher?.observe(canvas);
  const onVisible = () => { if (!document.hidden) last = performance.now(); };
  document.addEventListener('visibilitychange', onVisible);
  raf = requestAnimationFrame(frame);

  // ------------------------------------------------------------ the handle

  return {
    setSky(input) {
      sky = input;
      // The snow itself is laid in the frame loop, where it can build and melt (see `laySnow`).
      life.set(input);
      const was = iceOn;
      iceOn = shape.lakes.map((l) => input.frozen.includes(l.name));
      isFrozen = iceOn.some(Boolean);
      if (isFrozen) ensureDrift();
      // A thaw takes the fish and the pushed-about snow with it; the next freeze starts smooth.
      if (!isFrozen) {
        fish.clear();
        snowField?.reset();
      } else if (was.some((f, i) => f && !iceOn[i])) fish.clear();
      secrets.set({ month: input.month, frozen: (east, north) => onIce(east, north), rough: input.storm || isFrozen });
      // Nobody sails on ice, or under lightning; nor on open water once any lake has frozen or the air is at freezing.
      const noSail = isFrozen || input.storm || (input.tempF !== undefined && input.tempF <= 32);
      for (const b of boats) {
        const ice = iceOn[b.lake]!;
        b.sail.visible = b.hull.visible = !ice && !noSail;
        b.shanty.visible = ice;
        b.speed = ice || noSail ? 0 : b.pace;
        // With nothing there to tap, the lake under it takes the tap.
        if (b.hull.visible || ice) b.hit.layers.set(0);
        else b.hit.layers.disableAll();
      }
      // An open lake grows ice along its shore while the smaller lakes are frozen over: more of them, further out.
      shoreTo = lakeArea.map((a, i) => {
        if (iceOn[i]) return 0;
        const smaller = lakeArea.flatMap((o, j) => (o < a ? [j] : []));
        return smaller.length ? smaller.filter((j) => iceOn[j]).length / smaller.length : 0;
      });
    },
    setPose(next) {
      if (next === pose) return;
      pose = next;
      goal = { ...POSES[next] };
      user.theta = 0;
      user.phi = 0;
      user.zoom = 1;
      fling.theta = fling.phi = 0;
      visit = null;
      if (next !== 'thinking') {
        // Don't unwind the spin: carry on from wherever the camera ended up.
        rig.theta = ((rig.theta + Math.PI) % (Math.PI * 2)) - Math.PI;
        spinning = 0;
      }
      balloon.visible = next === 'mood' || next === 'time' || next === 'intro';
      if (next === 'intro') introFrom = performance.now() / 1000;
    },
    setPins(picks) {
      const pins = picks.map((p) => ({ ...p, ...stand(p.east, p.north) }));
      for (const b of beacons) {
        scene.remove(b.g);
      }
      focused = null;
      pinHits.length = 0;
      fresh = true;
      lastPins = pins;
      beacons = pins.map((p, i) => {
        const g = new THREE.Group();
        const pos = new THREE.Vector3(p.east, p.up, -p.north);
        g.position.copy(pos);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 1.2, 10, 1, true), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.75, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 28), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        const tag = label(i + 1, p.color);
        const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2, 8), new THREE.MeshBasicMaterial({ visible: false }));
        hit.position.y = 0.9;
        hit.userData.tap = () => cb.onPin(i);
        g.userData.hit = hit;
        g.add(beam, ring, tag, hit);
        pinHits.push(hit);
        scene.add(g);
        return { g, beam, ring, label: tag, pos, born: clock + i * 0.25 };
      });
      layRoutes();
    },
    setHome(next) {
      const at = next && stand(next.east, next.north);
      home = at ? new THREE.Vector3(at.east, at.up, -at.north) : null;
      layRoutes();
    },
    setLive(spots) {
      const inWood = (east: number, north: number) => shape.landmarks.some((m) => m.kind === 'woods' && Math.hypot(east - m.east, north - m.north) < (m.radius ?? 0) + 0.05);
      lives = spots.map((s) => ({ ...s, ...stand(s.east, s.north), lift: inWood(s.east, s.north) ? 0.14 : 0 }));
      marks.set(lives);
      if (liveChosen !== null) {
        liveChosen = null;
        visit = null;
        nameLife = Math.min(nameLife, 0.4);
      }
    },
    chooseLive(index) {
      const s = index === null ? undefined : lives[index];
      marks.choose(s ? index : null);
      if (s) {
        liveChosen = index;
        visit = { x: s.east, z: -s.north, until: Infinity };
        say(s.label, marks.top(index!) ?? new THREE.Vector3(s.east, 0.6, -s.north));
        nameLife = Infinity;
      } else if (liveChosen !== null) {
        liveChosen = null;
        visit = null;
        nameLife = Math.min(nameLife, 0.4);
      }
    },
    visit(east, north, seconds = 6.5) {
      const at = stand(east, north);
      visit = { x: at.east, z: -at.north, until: clock + seconds };
    },
    look(view) {
      studio = view && { ...view };
      user.theta = user.phi = fling.theta = fling.phi = 0;
      user.zoom = zoomNow = 1;
      visit = null;
      if (studio) return;
      camera.near = 0.25;
      camera.updateProjectionMatrix();
      for (const g of [plane, flock, ...clouds]) g.visible = true;
      balloon.visible = pose === 'mood' || pose === 'time' || pose === 'intro';
    },
    tour(shots) {
      if (!shots?.length) {
        if (touring) touring.over = true; // it goes at the end of the next frame, when there is a picture to fade from
        return;
      }
      user.theta = user.phi = fling.theta = fling.phi = 0;
      user.zoom = zoomNow = 1;
      visit = null;
      touring = { shots, i: 0, since: 0, over: false, fish: 0 };
      if (!nextShot(0)) endTour();
    },
    view() {
      if (!studio) return null;
      const deg = 180 / Math.PI;
      return {
        east: studio.east, north: studio.north, up: studio.up ?? 0, bearing: (((studio.bearing - user.theta * deg) % 360) + 360) % 360,
        tilt: Math.max(0, Math.min(90, studio.tilt - user.phi * deg)), miles: studio.miles * user.zoom,
      };
    },
    zoom(factor) {
      user.zoom = clampZoom(user.zoom * factor);
    },
    focus(index) {
      if (index !== null && index !== focused && !calm) {
        // A new deal gets a longer look at the whole map; a swipe gets a quick one.
        hop = fresh ? 2.6 : 1.0;
        fresh = false;
      }
      focused = index;
    },
    dispose() {
      cancelAnimationFrame(raf);
      marks.dispose();
      lifting?.cancel();
      veil.remove();
      watcher?.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('touchmove', onTouchMove);
      stopPlow();
      fish.clear();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onLeave);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) x.dispose();
      });
      target.dispose();
      held.dispose();
      water?.dispose();
      renderer.dispose();
    },
  };
}
