// Renders layout.html to the two finished images. `node marketing/seasons-image/render.cjs` (needs Python with Pillow to resize).
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 });
  await p.goto('file://' + path.join(__dirname, 'layout.html'));
  await p.waitForTimeout(500);
  const big = path.join(__dirname, 'do-something-madison-seasons@2x.jpg');
  await p.screenshot({ path: big, type: 'jpeg', quality: 86 });
  await b.close();
  execFileSync('python3', ['-c', `from PIL import Image; Image.open(${JSON.stringify(big)}).resize((1200, 800), Image.LANCZOS).save(${JSON.stringify(path.join(__dirname, 'do-something-madison-seasons.jpg'))}, quality=86, optimize=True, progressive=True)`]);
})();
