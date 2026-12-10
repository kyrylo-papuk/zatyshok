// Makes the screenshots for the fellowship report and the Instagram post:
// studying at the desk, sleeping, three friends in one room, a plane with a kind banner outside the window,
// a cat that comes to be stroked, and three friends in the cat café.
//   node tools/final-shots.mjs [--url=http://localhost:5173/] [--out=shots/final] [--only=study,sleep,friends,plane,cat,cafe]
// Each scene is saved four times: the whole screen, the room alone (2:1), a 4:5 portrait crop for Instagram
// and a 1:1 crop, both the full height of the room and centred on the people in it.
// The friends scene also keeps one whole screen with the chat open (3-friends-chat.png).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const arg = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${def}`).slice(name.length + 3);
const base = arg('url', 'http://localhost:5173/');
const out = arg('out', 'shots/final');
const only = arg('only', '').split(',').filter(Boolean);
const want = (scene) => !only.length || only.includes(scene);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
// 3 device pixels per CSS pixel: the 4:5 crop comes out larger than Instagram's 1080×1350
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 3, locale: 'uk-UA' });
const run = Date.now();

async function open(tag, nick, avatar, light, extra = '') {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${tag} pageerror]`, e.message));
  const profile = `final-${tag}-${run}`;
  const state = { profile: { nick, avatar, age: 'teen', onboarded: true }, lightMode: light, lang: 'uk' };
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
  await page.goto(`${base}?net=local&profile=${profile}${extra}`);
  await page.waitForSelector('.dock');
  return page;
}
const pose = (page) => page.evaluate(() => window.__game.engine.probe().self.pose);
async function until(page, want, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await pose(page)) === want) return true;
    await page.waitForTimeout(250);
  }
  console.log(`  (!) pose is ${await pose(page)}, wanted ${want}`);
  return false;
}
/** `hide`: parts of the screen left out of the room pictures (the whole-screen one keeps them). */
async function save(page, name, hide = []) {
  await page.screenshot({ path: `${out}/${name}.png` });
  if (hide.length) await page.addStyleTag({ content: `${hide.join(',')} { visibility: hidden !important; }` });
  const box = await page.locator('.room').boundingBox();
  await page.screenshot({ path: `${out}/${name}-room.png`, clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 } });
  // the action: the middle of everybody in the room, in room units
  const xs = await page.evaluate(() => {
    const p = window.__game.engine.probe();
    return [p.self.x, ...Object.values(p.remotes).map((r) => r.rx)];
  });
  const mid = box.x + (((Math.min(...xs) + Math.max(...xs)) / 2) / 960) * box.width;
  for (const [tag, ratio] of [['4x5', 4 / 5], ['1x1', 1]]) {
    const width = Math.min(box.width, Math.round(box.height * ratio));
    const x = Math.min(Math.max(mid - width / 2, box.x), box.x + box.width - width);
    await page.screenshot({ path: `${out}/${name}-${tag}.png`, clip: { x, y: box.y, width, height: box.height } });
  }
  console.log('saved', `${out}/${name}.png`, 'and', `${name}-room.png, ${name}-4x5.png, ${name}-1x1.png`);
}

// ------------------------------------------------------------ 1. studying
if (want('study')) {
  const p = await open('study', 'Оля', 'olya', 'evening');
  await p.locator('.dock .dock-btn').nth(1).click();
  await p.getByRole('button', { name: 'Почати фокус' }).click();
  await until(p, 'sit');
  await p.locator('.panel-x').click();
  await p.waitForTimeout(9500); // the first-seconds hint has gone
  await save(p, '1-study');
  await p.close();
}

// ------------------------------------------------------------ 2. sleeping
if (want('sleep')) {
  const p = await open('sleep', 'Мія', 'mia', 'night');
  await p.waitForTimeout(800);
  await p.evaluate(() => window.__game.engine.goSleep());
  await until(p, 'sleep');
  await p.waitForTimeout(9500);
  await save(p, '2-sleep');
  await p.close();
}

// ------------------------------------------------------------ 3. three friends in one room
if (want('friends')) {
  const a = await open('host', 'Оля', 'olya', 'evening');
  await a.waitForTimeout(800);
  await a.locator('.dock .dock-btn').nth(7).click();
  await a.getByRole('radio', { name: 'Кімната', exact: true }).click();
  await a.getByRole('button', { name: 'Відкрити кімнату для друзів' }).click();
  const input = a.locator('#invite-link');
  await input.waitFor({ timeout: 8000 });
  const hash = '#/r/' + (await input.inputValue()).split('#/r/')[1];
  await a.locator('.panel-x').click();

  const b = await open('g1', 'Тарас', 'taras', 'evening', hash);
  await b.locator('.banner').waitFor({ timeout: 10000 });
  const c = await open('g2', 'Мія', 'mia', 'evening', hash);
  await c.locator('.banner').waitFor({ timeout: 10000 });
  await a.waitForTimeout(1500);

  const say = async (page, text) => {
    if (!(await page.locator('.chat-form input').count())) await page.locator('.chat-fab').click();
    await page.locator('.chat-form input').fill(text);
    await page.locator('.chat-form input').press('Enter');
    await page.waitForTimeout(700);
  };

  // Taras studies at the desk with a timer, Mia rests, Olya sits down nearby
  await b.locator('.dock .dock-btn').nth(1).click();
  await b.getByRole('button', { name: 'Почати фокус' }).click();
  await until(b, 'sit');
  await c.evaluate(() => window.__game.engine.goSit(false));
  await until(c, 'sit');
  await a.waitForTimeout(800);
  await a.evaluate(() => window.__game.engine.goSit(false));
  await until(a, 'sit');

  await say(c, 'Привіт! Можна з вами?');
  await say(a, 'Звісно! Вчимося 25 хвилин, потім чай');
  await say(b, 'Я вже за алгеброю');
  await a.waitForTimeout(1200);
  await say(c, 'Тоді я теж сідаю читати');
  await a.waitForTimeout(900);
  // the open chat covers the sofa corner of the side-view room: one full screen with it, then fold it away
  await a.screenshot({ path: `${out}/3-friends-chat.png` });
  console.log('saved', `${out}/3-friends-chat.png`);
  await a.locator('.chat-head').click();
  await a.waitForTimeout(400);
  await save(a, '3-friends');
  await a.close();
  await b.close();
  await c.close();
}

// ------------------------------------------------------------ 4. a plane with a kind banner
if (want('plane')) {
  const p = await open('plane', 'Мія', 'mia', 'day');
  await p.evaluate(() => {
    const app = window.__stores.app.getState();
    app.setAutoLife(false); // the scene is set by hand
    // a clear sky: no plane flies in rain or snow
    app.setRoom({ ...app.room, view: 'village', weather: 'clear', pets: [...app.room.pets, { id: 'cat-2', fur: 'grey', name: '' }] });
  });
  // the room starts afresh under the clear sky (instead of waiting for rain or snow to pass)
  await p.reload();
  await p.waitForSelector('.dock');
  await p.waitForTimeout(800);
  await p.evaluate(() => window.__game.engine.act('window', false));
  await p.waitForTimeout(9500);
  await p.evaluate(() => window.__game.engine.flyBy('Ти найкраща людина!'));
  // halfway across, the whole banner is inside the window (the engine's clock, read from outside)
  await p.waitForFunction(() => {
    const e = window.__game.engine;
    return !e.plane || (e.time - e.plane.t0) / e.plane.dur >= 0.47;
  });
  await save(p, '4-plane');
  await p.close();
}

// ------------------------------------------------------------ 5. a cat comes to be stroked
if (want('cat')) {
  const p = await open('cat', 'Оля', 'olya', 'evening');
  await p.evaluate(() => window.__stores.app.getState().setAutoLife(false));
  await p.waitForTimeout(9500);
  await p.evaluate(() => window.__game.engine.catVisit('Ти важлива людина 💛'));
  await p.locator('.moment').waitFor({ timeout: 20000 });
  await p.waitForTimeout(900);
  await save(p, '5-cat');
  await p.close();
}

// ------------------------------------------------------------ 6. three friends in the cat café
if (want('cafe')) {
  const a = await open('cafe-host', 'Оля', 'olya', 'evening');
  await a.waitForTimeout(800);
  await a.locator('.top-btn.is-place').click();
  await a.locator('.dock .dock-btn').nth(7).click();
  await a.getByRole('radio', { name: 'Котокафе', exact: true }).click();
  const input = a.locator('#invite-link');
  await input.waitFor({ timeout: 8000 });
  const hash = '#/r/' + (await input.inputValue()).split('#/r/')[1];
  await a.locator('.panel-x').click();
  // snow outside for the picture (the café's own weather "changes by itself")
  await a.evaluate(() => (window.__places.cafeLayout().weather = 'snow'));

  const b = await open('cafe-g1', 'Тарас', 'taras', 'evening', hash);
  await b.locator('.banner').waitFor({ timeout: 10000 });
  const c = await open('cafe-g2', 'Мія', 'mia', 'evening', hash);
  await c.locator('.banner').waitFor({ timeout: 10000 });
  await a.waitForTimeout(1500);

  // Olya and Taras study at the long table, Mia sits down with a cat
  await a.evaluate(() => window.__game.engine.goSit(true));
  await until(a, 'sit');
  await b.evaluate(() => window.__game.engine.goSit(true));
  await until(b, 'sit');
  await c.evaluate(() => window.__game.engine.goSit(false));
  await until(c, 'sit');
  await a.waitForTimeout(9500); // the first-seconds hint has gone, and the snow has come
  // the banner ("you are in the café · friends here: 2") would cover the string of lights over the window
  await save(a, '6-cafe', ['.banner']);
  await a.close();
  await b.close();
  await c.close();
}
await browser.close();
