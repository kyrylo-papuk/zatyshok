// Draws the home-screen icons (public/icons): the pixel house of the top bar on the app's dark background.
//   node tools/make-icons.mjs
// The house is the "home" icon of pixelarticons (MIT), the same one the tab icon uses. It sits inside the
// middle 60% of the square, so a round or rounded mask on a phone does not cut it.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const HOUSE = 'M4 20h16v2H4zm16-10h2v10h-2zM2 10h2v10H2zm2-2h2v2H4zm2-2h2v2H6zm2-2h2v2H8zm2-2h4v2h-4zm4 2h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zM8 14h2v6H8zm2-2h4v2h-4zm4 2h2v6h-2z';
const svg = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40" shape-rendering="crispEdges">
  <rect width="40" height="40" fill="#231a2f"/>
  <rect x="0" y="27" width="40" height="13" fill="#2f2440"/>
  <g transform="translate(8 8)">
    <path fill="#f4ab5e" d="${HOUSE}"/>
    <rect x="10" y="14" width="4" height="6" fill="#ffe7a8"/>
  </g>
</svg>`;

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<body style="margin:0;background:#231a2f">${svg(size)}</body>`);
  await page.screenshot({ path: `public/icons/${name}`, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log('saved public/icons/' + name);
}
await browser.close();
