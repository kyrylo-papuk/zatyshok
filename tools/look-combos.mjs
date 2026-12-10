// Development helper: screenshots of the default room in several wall / floor / window / curtain combinations.
//   node tools/look-combos.mjs [outDir] [--light=evening]
import { chromium } from 'playwright-core';

const dir = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'shots/side';
const light = (process.argv.find((a) => a.startsWith('--light=')) ?? '--light=day').split('=')[1];
const COMBOS = [
  { name: 'modern', wall: 'white', wallStyle: 'plain', floor: 'grey', window: 'dark', curtains: 'none' },
  { name: 'sage', wall: 'sage', wallStyle: 'panels', floor: 'whitewash', window: 'wood', curtains: 'cream' },
  { name: 'night-owl', wall: 'slate', wallStyle: 'stripes', floor: 'walnut', window: 'dark', curtains: 'navy' },
  { name: 'peach', wall: 'peach', wallStyle: 'dots', floor: 'carpet_cream', window: 'white', curtains: 'rose' },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const c of COMBOS) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, locale: 'uk-UA' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto('http://localhost:5173/');
  // start from the app's own default room, then change only the look
  const room = await page.evaluate(async () => (await import('/src/game/catalog.ts')).defaultRoom('orange'));
  Object.assign(room, { wall: c.wall, wallStyle: c.wallStyle, floor: c.floor, window: c.window, curtains: c.curtains });
  const state = { profile: { nick: 'Мія', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: light, lang: 'uk', room };
  await page.evaluate((v) => localStorage.setItem('zatyshok:v1', v), JSON.stringify({ state, version: 2 }));
  await page.reload();
  await page.waitForTimeout(1800);
  await page.locator('.room').screenshot({ path: `${dir}/look-${c.name}-${light}.png` });
  console.log('saved', c.name);
  await ctx.close();
}
await browser.close();
