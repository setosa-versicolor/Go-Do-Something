// Takes the four phone screenshots in screens/. Run `npx vite --port 5199` from the repo root first, then
// `node marketing/seasons-image/capture.cjs`. The app reads the season from the date, so each shot shifts the
// browser's clock. The dates must be later than today: the app refuses data reviewed "in the future".
const { chromium, devices } = require('playwright');
const path = require('path');
const shots = [
  // name, local time in Madison, ?weather= preview, ?scene= details
  ['summer', '2027-07-18T15:00:00-05:00', 'clear', 'market'],
  ['fall', '2027-10-17T16:30:00-05:00', 'clear', ''],
  ['winter', '2027-01-24T12:00:00-06:00', 'snow', ''],
  ['spring', '2027-05-09T20:00:00-05:00', 'clear', 'sunset'],
];
(async () => {
  const b = await chromium.launch();
  for (const [name, at, weather, scene] of shots) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await p.addInitScript((target) => {
      const R = Date; const shift = new R(target).getTime() - R.now();
      function D(...a) { if (!new.target) return new R(R.now() + shift).toString(); return a.length ? new R(...a) : new R(R.now() + shift); }
      D.prototype = R.prototype; D.now = () => R.now() + shift; D.UTC = R.UTC; D.parse = R.parse;
      globalThis.Date = D;
    }, at);
    await p.addInitScript(() => localStorage.setItem('gds:intro', 'true')); // skip the introduction
    p.on('pageerror', (e) => console.log(name, e.message));
    await p.goto(`http://localhost:5199/?weather=${weather}${scene ? '&scene=' + scene : ''}`);
    await p.waitForTimeout(15000); // let the 3D model draw
    await p.screenshot({ path: path.join(__dirname, 'screens', `${name}.jpg`), type: 'jpeg', quality: 92 });
    await ctx.close();
  }
  await b.close();
})();
