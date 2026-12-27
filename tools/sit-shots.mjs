// Pictures of the avatar on every seat of the catalog, for checking by eye that they sit on the cushion.
//   node tools/sit-shots.mjs [--url=http://localhost:5173/] [--out=shots/sit] [--flip] [--only=kind,kind] [--tag=-a]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? `--${n}=${d}`).slice(n.length + 3);
const url = arg('url', 'http://localhost:5173/');
const out = arg('out', 'shots/sit');
const flip = process.argv.includes('--flip');
const only = arg('only', '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, locale: 'uk-UA' })).newPage();
const profile = 'sit' + Date.now();
const room = { wall: 'cream', wallStyle: 'plain', floor: 'oak', window: 'white', curtains: 'none', view: 'skyline', cat: 'none', items: [] };
const state = { profile: { nick: 'Оля', avatar: 'olya', age: 'teen', onboarded: true }, lightMode: 'day', lang: 'uk', room, autoLife: false, kindness: false };
await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 3 })]);
await page.goto(`${url}?profile=${profile}`);
await page.waitForSelector('.dock');
await page.waitForTimeout(1200);
const kinds = (await page.evaluate(() => import('/src/game/catalog.ts').then((m) => Object.entries(m.CATALOG).filter(([, d]) => d.seat).map(([k, d]) => [k, d.seat.slots.length])))).filter(([k]) => !only.length || only.includes(k));
for (const [kind, slots] of kinds) {
  for (let idx = 0; idx < slots; idx++) {
    const box = await page.evaluate(
      ([kind, idx, flip]) => {
        const e = window.__game.engine;
        const item = { id: 's', kind, x: 420, y: 405, flip };
        e.standUp();
        const app = window.__stores.app;
        app.setState({ room: { ...app.getState().room, items: [item] } });
        e.syncRoom(true);
        e.applyUse(item, idx, false);
        const r = document.querySelector('.room').getBoundingClientRect();
        const k = r.width / 960;
        return { x: r.left + 330 * k, y: r.top + 270 * k, width: 300 * k, height: 190 * k };
      },
      [kind, idx, flip],
    );
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${kind}-${idx}${flip ? '-flip' : ''}${arg('tag', '')}.png`, clip: box });
  }
}
await browser.close();
console.log('saved', kinds.length, 'kinds to', out);
