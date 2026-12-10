// The room's own life: the avatar keeps busy by itself, thinks about the next lesson, and little warm
// surprises come (a plane with a banner, a cat that comes to be stroked, kind words).
//   node tools/life-test.mjs [--phone] [--url=http://localhost:5173/]
// --phone: a 390×844 touch screen.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const phone = process.argv.includes('--phone');
const tag = phone ? '-phone' : '';
const out = 'shots/test';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext(
  phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'uk-UA' } : { viewport: { width: 1280, height: 800 }, locale: 'uk-UA' },
);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('[pageerror]', e.message);
});

const profile = 'life' + Date.now();
const key = 'zatyshok:v1:' + profile;
const state = { profile: { nick: 'Оля', avatar: 'olya', age: 'teen', onboarded: true }, lightMode: 'day', lang: 'uk' };
await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), [key, JSON.stringify({ state, version: 1 })]);
await page.goto(`${url}?profile=${profile}`);
await page.waitForSelector('.dock');
await page.waitForFunction(() => window.__game?.engine && window.__life);
// a clear sky: no plane flies in rain or snow, and the weather "changes by itself" with the real date and time
await page.evaluate(() => {
  const app = window.__stores.app.getState();
  app.setRoom({ ...app.room, weather: 'clear' });
});
await page.waitForTimeout(1200);

const probe = () => page.evaluate(() => window.__game.engine.probe());
const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const press = (loc) => (phone ? loc.tap() : loc.click());
const act = (kind) => page.evaluate((k) => window.__game.engine.act(k), kind);
const surprise = (kind) => page.evaluate((k) => window.__life.surprise(k), kind);
/** Waits until the probe passes `test` (a function source run in the page), or the time runs out. */
const until = (test, ms = 12000) =>
  page
    .waitForFunction((src) => new Function('p', 'return ' + src)(window.__game.engine.probe()), test, { timeout: ms, polling: 100 })
    .then(() => true)
    .catch(() => false);
/** Pixels of the banner's cream colour seen in the window. */
const bannerPixels = () =>
  page.evaluate(() => {
    const c = document.querySelector('.room canvas');
    const k = c.width / 960;
    const d = c.getContext('2d').getImageData(216 * k, 42 * k, 528 * k, 210 * k).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 255) < 4 && Math.abs(d[i + 1] - 244) < 4 && Math.abs(d[i + 2] - 220) < 4) n++;
    return n;
  });

// ---- settings ---------------------------------------------------------------------------------
await press(page.locator('.top-btn[aria-label="Налаштування"]'));
const lifeCard = page.locator('.card', { hasText: 'Жива кімната' });
const boxes = lifeCard.locator('input[type="checkbox"]');
check('settings have a «Жива кімната» card with both switches on', (await boxes.count()) === 2 && (await boxes.nth(0).isChecked()) && (await boxes.nth(1).isChecked()));
await press(lifeCard.locator('label').nth(0));
await page.waitForTimeout(200);
check('switching the own life off reaches the room and is saved', (await page.evaluate(() => window.__game.engine.autopilot)) === false && (await saved()).state.autoLife === false);
await press(lifeCard.locator('label').nth(1));
await page.waitForTimeout(200);
check('the surprises can be switched off', (await saved()).state.kindness === false);
await page.screenshot({ path: `${out}/life${tag}-1-settings.png` });
await press(lifeCard.locator('label').nth(0));
await press(lifeCard.locator('label').nth(1));
await page.waitForTimeout(200);
check('…and on again', (await page.evaluate(() => window.__game.engine.autopilot)) === true && (await saved()).state.autoLife === true && (await saved()).state.kindness === true);
await press(page.locator('.panel-x'));
await page.waitForTimeout(500);

// ---- the avatar keeps itself busy -------------------------------------------------------------------
await page.evaluate(() => (window.__game.engine.idleAfter = 1));
const busy = await until('p.own.on && !!p.own.last', 6000);
const after = await probe();
check('with nothing pressed for a while the avatar finds itself something to do', busy, `${after.own.last}, ${after.self.pose}`);
await page.evaluate(() => (window.__game.engine.idleAfter = 600));
// a click on the floor: the student takes over
const floor = await page.evaluate(() => {
  const c = document.querySelector('.room canvas').getBoundingClientRect();
  return [c.x, c.y, c.width, c.height];
});
await page.locator('.room-scroll').evaluate((sc) => (sc.scrollLeft = (sc.scrollWidth - sc.clientWidth) / 2));
const fx = await page.evaluate(() => {
  const c = document.querySelector('.room canvas').getBoundingClientRect();
  return [c.x + c.width * (480 / 960), c.y + c.height * (420 / 480)];
});
if (phone) await page.touchscreen.tap(fx[0], fx[1]);
else await page.mouse.click(fx[0], fx[1]);
await page.waitForTimeout(300);
check('a click on the floor gives the avatar back to the student', !(await probe()).own.on, `canvas ${floor.map((v) => v.toFixed(0)).join(',')}`);

check('it sits down to play a game: status «грає»', (await act('play')) === 'play' && (await until("p.self.status === 'play'")));
const statusText = await page.locator('.who-self .who-status').textContent();
// the own avatar speaks of itself in the first person
check('…the tag over its head says so', statusText.includes('граю'), statusText);
const note = await page.locator('.who-self .who-say.is-note').textContent().catch(() => '');
check('what it thinks shows in a dashed bubble', note.length > 2, note);
check('…and is not sent to the others in the room', !(await probe()).self.say);
await page.screenshot({ path: `${out}/life${tag}-2-play.png` });
check('from playing to studying at the same desk: status «вчиться»', (await act('study')) === 'study' && (await until("p.self.status === 'study'", 3000)));
check('it goes to look out of the window', (await act('window')) === 'window' && (await until("p.self.dir === 'N' && p.self.pose === 'stand'")));
check('it goes to a cat, sits down and strokes it', (await act('cat')) === 'cat' && (await until("p.self.pose === 'floorsit' && Object.values(p.pets).some((c) => c.look)")));
check('it waters a plant', (await act('plant')) === 'plant' && (await until('p.own.water')));
check('it dances', (await act('dance')) === 'dance' && (await until('p.own.dance', 2000)));
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/life${tag}-3-dance.png` });

// ---- lesson reminders --------------------------------------------------------------------------
const now = new Date();
const startMin = now.getHours() * 60 + now.getMinutes() + 9;
if (startMin + 40 < 24 * 60) {
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  await page.evaluate(([start, end]) => window.__stores.app.getState().addLesson({ day: (new Date().getDay() + 6) % 7, start, end, title: 'Фізика' }), [hm(startMin), hm(startMin + 40)]);
  const thought = await until("(p.note || '').includes('Фізика')", 3000);
  check('the avatar thinks aloud about the next lesson', thought, (await probe()).note ?? '');
} else check('the avatar thinks aloud about the next lesson (skipped: too close to midnight)', true);

// ---- surprises --------------------------------------------------------------------------------
await page.evaluate(() => window.__stores.app.getState().setLightMode('day'));
await page.waitForTimeout(400);
const clear = await bannerPixels();
check('a plane flies past the window in the daytime', (await surprise('plane')) === 'plane' && !!(await probe()).plane?.text, (await probe()).plane?.text);
await page.waitForTimeout(6500);
const flying = await bannerPixels();
check('…towing a banner that can be seen', flying > clear + 300, `cream pixels ${clear} → ${flying}`);
await page.screenshot({ path: `${out}/life${tag}-4-plane.png` });

const word = await surprise('kind');
const card = page.locator('.moment');
check('a kind word comes up over the room', word === 'kind' && (await card.count()) === 1 && (await card.textContent()).length > 3, await card.textContent());
const box = await card.boundingBox();
const vw = phone ? 390 : 1280;
check('…inside the screen', !!box && box.x >= 0 && box.x + box.width <= vw && box.y >= 0, box ? `${box.x.toFixed(0)}..${(box.x + box.width).toFixed(0)} of ${vw}` : 'none');
const gone = await card
  .waitFor({ state: 'detached', timeout: 9000 })
  .then(() => true)
  .catch(() => false);
check('…and fades away by itself', gone);

await page.evaluate(() => window.__game.engine.standUp());
check('a cat comes over to be stroked', (await surprise('cat')) === 'cat' && (await until('Object.values(p.pets).some((c) => c.visit)', 2000)));
const purr = await page
  .locator('.moment', { hasText: 'муркоче' })
  .waitFor({ timeout: 20000 })
  .then(() => true)
  .catch(() => false);
const p = await probe();
check('…and purrs a kind word, while the avatar sits down to stroke it', purr && p.self.pose === 'floorsit' && Object.values(p.pets).some((c) => c.look), await page.locator('.moment').first().textContent().catch(() => ''));
const purrBox = await page.locator('.moment').first().boundingBox();
check('…in a card that fits on the screen', !!purrBox && purrBox.x >= 0 && purrBox.x + purrBox.width <= vw, purrBox ? `${purrBox.x.toFixed(0)}..${(purrBox.x + purrBox.width).toFixed(0)} of ${vw}` : 'none');
await page.screenshot({ path: `${out}/life${tag}-5-cat.png` });

check('the avatar cheers itself on', (await surprise('self')) === 'self' && !!(await probe()).note);

const landed = await until('!p.plane', 30000);
await page.evaluate(() => window.__stores.app.getState().setLightMode('night'));
await page.waitForTimeout(400);
const atNight = await surprise('plane');
check('at night there is no plane, but a kind word comes instead', landed && atNight === 'kind' && !(await probe()).plane, `first plane gone: ${landed}, got ${atNight}`);

// ---- a switched-off life stays still ----------------------------------------------------------------
await page.evaluate(() => {
  window.__stores.app.getState().setAutoLife(false);
  window.__game.engine.standUp();
  window.__game.engine.idleAfter = 1;
});
const last = (await probe()).own.last;
await page.waitForTimeout(3000);
const still = await probe();
check('with the own life off the avatar stays where it is', still.own.last === last && still.self.pose === 'stand' && !still.self.emote, `${still.own.last}, ${still.self.pose}`);

check('no script errors on the page', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
