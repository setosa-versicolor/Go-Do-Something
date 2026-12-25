// The design studio: pictures of the 3D model from anywhere, at any angle, to see how one part of it came out.
//
//   npm run studio -- nolen                                    a saved view (VIEWS, below)
//   npm run studio -- nolen middleton zoo                      several; one browser takes them all
//   npm run studio -- 0.05,-0.8,300,20,0.9                     east,north,bearing,tilt,miles[,up]
//   npm run studio -- pier=43.0635,-89.3850,60,8,0.3           a name for the file; latitude and longitude work too
//   npm run studio -- nolen --around 4                         the same spot from 4 sides
//   npm run studio -- nolen --map                              and the aerial photograph of what it's looking at
//
// bearing is the way the camera faces (0 north, 90 east), tilt how far it looks down (90 is a map), miles how far off
// it stands. Also: --date 2027-01-24T12:00 (season and light), --weather clear|snow|ice|rain|storm|fog,
// --scene holiday,market…, --size 1400x900, --out <folder>,
// --streets (the model being tried out, as with ?streets). To find a view by hand, open /?studio in a browser: drag to
// turn, shift-drag to move, scroll to zoom, and copy the numbers from the corner.
//
// Needs Playwright, which isn't one of this project's own dependencies (npm i -g playwright).

import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { city } from '../src/cities/madison/city';
import { offsetMiles } from '../src/core/geo';

/** Views worth coming back to: [east, north, bearing, tilt, miles, up?]. */
const VIEWS: Record<string, number[]> = {
  city: [0, 0, 0, 50, 15],
  plan: [-0.5, 0, 0, 90, 20],
  square: [0, 0, 315, 30, 1.6],
  nolen: [0, -0.8, 320, 28, 1.6],
  'nolen-top': [0, -0.8, 0, 90, 1.8],
  'nolen-low': [-0.05, -0.8, 285, 7, 0.6],
  state: [-0.42, 0.02, 95, 17, 0.5],
  'state-side': [-0.42, 0.02, 0, 34, 0.7],
  orpheum: [-0.375, 0.03, 20, 34, 0.34],
  capitol: [0, 0, 20, 20, 0.95],
  bascom: [-0.93, 0.04, 285, 24, 0.3],
  willy: [0.95, 0.45, 330, 30, 0.8],
  prairie: [-3.17, 3.4, 330, 22, 0.7],
  marsh: [0.35, 5.4, 20, 32, 1.4],
  hills: [-8, 0, 262, 9, 5],
  liberty: [-0.86, 0.36, 330, 16, 0.4],
  serpent: [-1.12, 1.25, 330, 14, 0.6],
  middleton: [-6.6, 1.4, 340, 35, 2.4],
  'downtown-middleton': [-6.45, 1.44, 330, 28, 0.9],
  greenway: [-7.23, 1.25, 300, 30, 0.8],
  epic: [-9.15, -5.4, 0, 48, 1.15],
  storybook: [-8.97, -5.25, 350, 32, 0.5],
  wizards: [-9.17, -5.07, 330, 32, 0.42],
  zoo: [-1.33, -1.03, 330, 32, 0.6],
  fitchburg: [-2.1, -4.6, 330, 35, 2.2],
  monona: [2.6, -0.8, 320, 35, 2.4],
};

const args = process.argv.slice(2);
const flag = (name: string, other: string) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? other : (args.splice(i, 2)[1] ?? other);
};
const date = flag('date', '');
const weather = flag('weather', 'clear');
const scene = flag('scene', '');
const out = resolve(flag('out', 'studio'));
const around = Math.max(1, Number(flag('around', '1')));
const [width, height] = flag('size', '1200x800').split('x').map(Number) as [number, number];
const trial = args.includes('--streets') && Boolean(args.splice(args.indexOf('--streets'), 1));
const map = args.includes('--map') && Boolean(args.splice(args.indexOf('--map'), 1));

const shots = (args.length ? args : ['city']).flatMap((arg) => {
  const [label, spec] = arg.includes('=') ? (arg.split('=') as [string, string]) : [arg, arg];
  let v = VIEWS[spec] ?? spec.split(',').map(Number);
  if (v.length < 2 || v.some((n) => !Number.isFinite(n))) throw new Error(`"${arg}" is neither a saved view (${Object.keys(VIEWS).join(', ')}) nor east,north,bearing,tilt,miles`);
  // Nothing on the model is 20 miles out, so numbers that big are a latitude and a longitude.
  if (Math.abs(v[0]!) > 20) {
    const o = offsetMiles(city.center, { lat: v[0]!, lng: v[1]! });
    v = [o.east, o.north, ...v.slice(2)];
  }
  const [east, north, bearing = 0, tilt = 35, miles = 2, up = 0] = v as [number, number, ...number[]];
  const name = (label === spec && !VIEWS[spec] ? spec.replace(/,/g, '_') : label).replace(/[^\w.-]/g, '-');
  return Array.from({ length: around }, (_, i) => ({ name: around > 1 ? `${name}-${i + 1}` : name, view: { east, north, up, bearing: bearing + (360 * i) / around, tilt, miles } }));
});

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  throw new Error('The studio needs Playwright: npm i -g playwright && npx playwright install chromium, then NODE_PATH=$(npm root -g)');
}

mkdirSync(out, { recursive: true });
const server = await createServer({ logLevel: 'error', server: { port: 5210, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
// The graphics card is software here, so a machine without one takes the same pictures.
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  // Reduced motion: no wind, no waves, and the light goes straight to where it's going.
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  page.on('pageerror', (e: Error) => { console.error(e.message); process.exitCode = 1; });
  if (date) {
    // The season and the light follow the clock, so shift the browser's.
    // (As text: a function handed over from here arrives with the compiler's own helpers missing.)
    await page.addInitScript(`{
      const R = Date, shift = new R(${JSON.stringify(date)}).getTime() - R.now();
      const D = function (...a) { return new.target ? (a.length ? new R(...a) : new R(R.now() + shift)) : new R(R.now() + shift).toString(); };
      D.prototype = R.prototype;
      Object.assign(D, { now: () => R.now() + shift, UTC: R.UTC, parse: R.parse });
      globalThis.Date = D;
    }`);
  }
  await page.goto(`${server.resolvedUrls!.local[0]}?studio${trial ? '&streets' : ''}&weather=${weather}${scene ? `&scene=${scene}` : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.studio-view', { timeout: 90_000 });
  await page.addStyleTag({ content: '.studio-view { display: none }' });
  await page.waitForTimeout(1500); // the forecast, or its absence
  for (const { name, view } of shots) {
    await page.evaluate(async (v: typeof view) => {
      (window as unknown as { model: { look(v: unknown): void } }).model.look(v);
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    }, view);
    const file = join(out, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(file);
    if (map) {
      // Straight down, centred on the same spot, about as wide as the picture.
      const half = view.miles * 0.4;
      const k = 1.609344 * 1000;
      const lat = city.center.lat + view.north / 69.05;
      const lng = city.center.lng + view.east / (69.17 * Math.cos((city.center.lat * Math.PI) / 180));
      const x = (lng * 20037508.34) / 180;
      const y = (Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / Math.PI) * 20037508.34;
      const m = (half * k) / Math.cos((lat * Math.PI) / 180);
      const res = await fetch(`https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox=${x - m * 1.5},${y - m},${x + m * 1.5},${y + m}&bboxSR=3857&imageSR=3857&size=1200,800&format=jpg&f=image`);
      if (res.ok) writeFileSync(join(out, `${name}-map.jpg`), Buffer.from(await res.arrayBuffer()));
      else console.error(`no aerial for ${name}: ${res.status}`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
