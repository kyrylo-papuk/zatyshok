// Pictures of the ready-made rooms and of the café for the panels: public/assets/presets/<id>.png, 320×160,
// one picture pixel per art pixel (each 3×3 block of room units is averaged).
//   node tools/preset-shots.mjs [--url=http://localhost:5173/] [--light=day] [--only=gamer,cafe] [--out=public/assets/presets]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const url = args.url ?? 'http://localhost:5173/';
const outDir = args.out ?? 'public/assets/presets';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('[error]', m.text()));

const state = { profile: { nick: 'Мія', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: args.light ?? 'day', lang: 'uk' };
await page.addInitScript((v) => !localStorage.getItem('zatyshok:v1') && localStorage.setItem('zatyshok:v1', v), JSON.stringify({ state, version: 1 }));
await page.goto(url);
await page.waitForFunction(() => window.__stores && window.__places);
// clear skies for every picture: set once, then start the room afresh so that no rain or snow is left over
await page.evaluate(() => {
  const app = window.__stores.app.getState();
  app.setRoom({ ...app.room, weather: 'clear' });
});
await page.reload();
await page.waitForFunction(() => window.__places && window.__game?.engine);
await page.waitForTimeout(800);

const ids = args.only ? args.only.split(',') : [...(await page.evaluate(() => window.__places.presets)), 'cafe', 'cinema'];
for (const id of ids) {
  await page.evaluate((id) => {
    const app = window.__stores.app.getState();
    const room = id === 'cafe' || id === 'cinema' ? window.__places.placeLayout(id) : window.__places.presetRoom(id, app.room);
    app.setRoom({ ...room, weather: 'clear' });
  }, id);
  await page.waitForTimeout(Number(args.wait ?? 1500));
  const data = await page.evaluate(() => {
    const c = document.querySelector('.room canvas');
    const k = Math.round((c.width / 960) * 3);
    const src = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const W = 320;
    const H = 160;
    const out = new ImageData(W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let j = 0; j < k; j++)
          for (let i = 0; i < k; i++) {
            const o = ((y * k + j) * c.width + (x * k + i)) * 4;
            r += src[o];
            g += src[o + 1];
            b += src[o + 2];
          }
        const n = k * k;
        const o = (y * W + x) * 4;
        out.data[o] = r / n;
        out.data[o + 1] = g / n;
        out.data[o + 2] = b / n;
        out.data[o + 3] = 255;
      }
    const t = document.createElement('canvas');
    t.width = W;
    t.height = H;
    t.getContext('2d').putImageData(out, 0, 0);
    return t.toDataURL('image/png');
  });
  const file = `${outDir}/${id}.png`;
  writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  console.log('saved', file);
}
await browser.close();
