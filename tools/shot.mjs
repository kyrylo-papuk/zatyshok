// Screenshot helper for development: opens the app in headless Edge with a ready-made profile.
//   node tools/shot.mjs <out.png> [--light=evening] [--w=1280] [--h=800] [--panel=edit] [--click=<button text>] [--do=sit|sleep|rest] [--profile=N] [--query=...] [--wait=ms] [--clip] [--fresh] [--view=village]
//     [--preset=gamer] [--weather=rain|snow|clear|auto] [--cafe] [--place=cinema]
import { chromium } from 'playwright-core';

const args = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const out = process.argv[2] ?? 'shots/room.png';
const base = args.url ?? 'http://localhost:5173/';
const query = new URLSearchParams(args.query ?? '');
if (args.profile) query.set('profile', args.profile);
const url = base + (query.size ? '?' + query : '') + (args.hash ?? '');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: Number(args.w ?? 1280), height: Number(args.h ?? 800) }, deviceScaleFactor: Number(args.dpr ?? 1), locale: 'uk-UA' });
const page = await ctx.newPage();
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log(`[${m.type()}]`, m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));

if (!args.fresh) {
  const state = { profile: { nick: args.nick ?? 'Мія', avatar: args.avatar ?? 'mia', age: 'teen', onboarded: true }, lightMode: args.light ?? 'day', lang: args.lang ?? 'uk' };
  const key = 'zatyshok:v1' + (args.profile ? ':' + args.profile : '');
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), [key, JSON.stringify({ state, version: 1 })]);
}
await page.goto(url);
if (args.view) {
  // the view through the window (see src/game/views.ts)
  await page.waitForFunction(() => window.__stores);
  await page.evaluate((view) => {
    const app = window.__stores.app.getState();
    app.setRoom({ ...app.room, view });
  }, args.view);
}
if (args.preset || args.weather) {
  // a ready-made room (see src/game/presets.ts) and/or the weather: clear, rain, snow or auto
  await page.waitForFunction(() => window.__stores && window.__places);
  await page.evaluate(([preset, weather]) => {
    const app = window.__stores.app.getState();
    const room = preset ? window.__places.presetRoom(preset, app.room) : app.room;
    app.setRoom({ ...room, ...(weather ? { weather } : {}) });
  }, [args.preset, args.weather]);
  if (args.weather) {
    // the room starts with the weather already there (instead of fading it in)
    await page.reload();
  }
}
if (args.place) {
  await page.waitForFunction(() => window.__places && window.__game?.engine);
  await page.evaluate((p) => window.__places.goPlace(p), args.place);
}
if (args.cafe) {
  // go to the cat café (best with --query=net=local, so that no real network is used)
  await page.waitForFunction(() => window.__places && window.__game?.engine);
  await page.evaluate(() => window.__places.goCafe());
}
await page.waitForTimeout(Number(args.wait ?? 1200));
if (args.panel) {
  await page.locator('.dock .dock-btn').nth(Number.isNaN(Number(args.panel)) ? ['edit', 'focus', 'music', 'schedule', 'sleep', 'calm', 'help', 'friends', 'week'].indexOf(args.panel) : Number(args.panel)).click();
  await page.waitForTimeout(400);
}
if (args.click) {
  // press a button in the open panel by its text, e.g. one of its tabs
  await page.locator('.side').getByRole(args.role ?? 'radio', { name: args.click, exact: true }).first().click();
  await page.waitForTimeout(400);
}
if (args.do) {
  // drive the room through the engine exposed for tests
  await page.evaluate((what) => {
    const e = window.__game?.engine;
    if (!e) return;
    if (what === 'sit') e.goSit(true);
    if (what === 'rest') e.goSit(false);
    if (what === 'sleep') e.goSleep();
  }, args.do);
  await page.waitForTimeout(Number(args.after ?? 4500));
}
if (args.clip) {
  const box = await page.locator('.room').boundingBox();
  await page.screenshot({ path: out, clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 } });
} else await page.screenshot({ path: out });
console.log('saved', out);
await browser.close();
