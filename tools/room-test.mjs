// Furnishing the side-view room, light and music: put an armchair down from the catalog, turn it, drag it to
// another row, repaint its wood and colour, remove a second item; change the wall colour and pattern, floor,
// window frame, curtains, cat and light; reload and check it all stayed; then play music and rain.
//   node tools/room-test.mjs [--phone] [--url=http://localhost:5173/]
// --phone: a 390×844 touch screen; every action is a tap or a finger drag, not a mouse click.
// Screenshots go to shots/test/.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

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

// lines furniture stands on (catalog.ts ROWS), from the wall towards the viewer
const ROWS = [327, 366, 405, 444];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext(
  phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'uk-UA' } : { viewport: { width: 1280, height: 800 }, locale: 'uk-UA' },
);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('[pageerror]', e.message);
});
const sounds = [];
page.on('response', (r) => {
  const m = /([^/]+\.(mp3|wav|ogg))(\?|$)/.exec(r.url());
  if (m) sounds.push([m[1], r.status()]);
});

// a profile of the old format without a room: the app moves it to v2 and gives it the default room
const profile = 'room' + Date.now();
const key = 'zatyshok:v1:' + profile;
const state = { profile: { nick: 'Оля', avatar: 'olya', age: 'teen', onboarded: true }, lightMode: 'day', lang: 'uk' };
await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), [key, JSON.stringify({ state, version: 1 })]);
await page.goto(`${url}?profile=${profile}`);
await page.waitForSelector('.dock');
await page.waitForTimeout(1200);

const probe = () => page.evaluate(() => window.__game.engine.probe());
const room = async () => (await probe()).room;
const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const panel = page.locator('.panel');

/** On a phone the room is wider than the screen: scroll it so that room x is in the middle. */
const reveal = (x) =>
  page.locator('.room-scroll').evaluate((sc, x) => {
    const el = sc.querySelector('.room');
    if (sc.scrollWidth > sc.clientWidth + 1) sc.scrollLeft = el.offsetLeft + (x / 960) * el.clientWidth - sc.clientWidth / 2;
  }, x);
/** Room units -> page pixels, measured now (the room shrinks when a panel opens and scrolls on a phone). */
const toPage = async (x, y) => {
  const b = await page.locator('.room canvas').first().boundingBox();
  const [lw, lh] = await page.evaluate(() => window.__game.engine.logicalSize);
  return [b.x + (x / lw) * b.width, b.y + (y / lh) * b.height];
};
/** Click or tap a button. */
const press = (loc) => (phone ? loc.tap() : loc.click());
/** Click or tap a point of the room, given in room units. */
const pressAt = async (x, y) => {
  await reveal(x);
  const [px, py] = await toPage(x, y);
  if (phone) return page.touchscreen.tap(px, py);
  await page.mouse.move(px - 4, py - 4);
  await page.mouse.move(px, py);
  await page.mouse.click(px, py);
};
/** Drag with the mouse or with one finger, between two points in room units. */
const drag = async (x1, y1, x2, y2) => {
  await reveal((x1 + x2) / 2);
  const a = await toPage(x1, y1);
  const b = await toPage(x2, y2);
  const steps = 6;
  const at = (i) => [a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps];
  if (!phone) {
    await page.mouse.move(...a);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) await page.mouse.move(...at(i));
    await page.waitForTimeout(60);
    await page.mouse.up();
    return;
  }
  const pt = ([x, y]) => [{ x: Math.round(x), y: Math.round(y) }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(a) });
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(40);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(at(i)) });
  }
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
/** Middle of an item's hit box, in room units. */
const centre = async (id) => {
  const b = (await probe()).boxes[id];
  return [b.x + b.w / 2, b.y + b.h / 2];
};
/** Tries the spots one by one until the item being placed lands; returns the new item. */
const putDown = async (had, spots) => {
  for (const [x, y] of spots) {
    await pressAt(x, y);
    await page.waitForTimeout(300);
    const now = await room();
    if (now.items.length === had.items.length + 1) return now.items.find((i) => !had.items.some((b) => b.id === i.id));
  }
  return null;
};
/** Mean brightness of the whole room picture, read off the canvas. */
const brightness = () =>
  page.evaluate(() => {
    const c = document.querySelector('.room canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let s = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4 * 13) {
      s += d[i] * 0.3 + d[i + 1] * 0.5 + d[i + 2] * 0.2;
      n++;
    }
    return s / n;
  });
/** Mean colour of the middle of the window (room units 400…560 × 60…180), read off the canvas. */
const windowColour = () =>
  page.evaluate(() => {
    const c = document.querySelector('.room canvas');
    const k = c.width / 960;
    const d = c.getContext('2d').getImageData(Math.round(400 * k), Math.round(60 * k), Math.round(160 * k), Math.round(120 * k)).data;
    const m = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) m[j] += d[i + j];
    return m.map((v) => v / (d.length / 4));
  });
const blank = [600, 150]; // the middle of the window: no furniture there, a click drops the selection

// ---- the room panel -------------------------------------------------------------------------
check('an old profile without a room gets the default side-view room', (await room())?.v === 2 && (await saved()).version === 3, `version ${(await saved()).version}, ${(await room())?.items.length} items`);
await press(page.locator('.dock .dock-btn').nth(0));
await page.waitForSelector('[role="dialog"][aria-label="Моя кімната"]');
await page.waitForTimeout(500);
const firstTab = await panel.locator('.seg-opt[aria-checked="true"]').first().innerText();
check('room panel opens on «Стіни й підлога»', firstTab.trim() === 'Стіни й підлога', firstTab);
if (phone) {
  const canvas = await page.locator('.room canvas').first().boundingBox();
  const sheet = await page.locator('.side').boundingBox();
  check('the room stays in view above the editor', canvas.height >= 150 && canvas.y + canvas.height <= sheet.y + 1, `room ${canvas.width.toFixed(0)}×${canvas.height.toFixed(0)}, editor from ${sheet.y.toFixed(0)}`);
}

await press(panel.locator('.seg-opt', { hasText: 'Сидіння' }));
await page.waitForTimeout(250);
const tiles = await panel.locator('.tile').count();
check('the «Сидіння» tab shows seats to choose from', tiles > 0, `${tiles} items`);

const before = await room();
await press(panel.locator('.tile').filter({ hasText: /^Крісло$/ }));
await page.waitForTimeout(250);
check('picking an item asks where to put it', (await page.getByText('Клацни в кімнаті, щоб поставити').isVisible()) && (await probe()).placing === 'armchair_modern', (await probe()).placing);

// the second row is empty in the default room; aiming 24 units above a line puts a tall thing on it
const placed = await putDown(before, [[600, ROWS[1] - 24], [520, ROWS[1] - 24], [680, ROWS[1] - 24]]);
check(`a ${phone ? 'tap' : 'click'} in the room puts the armchair down on the second row`, placed?.kind === 'armchair_modern' && placed?.y === ROWS[1], placed ? `${placed.kind} at ${placed.x},${placed.y}` : 'nothing was placed');
if (!placed) {
  await page.screenshot({ path: `${out}/room${tag}-fail.png` });
  await browser.close();
  console.log('\nSTOPPED: nothing could be placed');
  process.exit(1);
}
check('the new item is saved in the browser', !!(await saved()).state.room?.items?.some((i) => i.id === placed.id));
await page.screenshot({ path: `${out}/room${tag}-1-placed.png` });

const item = async () => (await room()).items.find((i) => i.id === placed.id);
await pressAt(...blank);
await page.waitForTimeout(250);
const dropped = (await probe()).selected === null;
await pressAt(...(await centre(placed.id)));
await page.waitForTimeout(250);
check(`a ${phone ? 'tap' : 'click'} on the item selects it`, dropped && (await probe()).selected === placed.id && (await page.getByText('Вибрано').isVisible()), `selection dropped first: ${dropped}`);

await press(panel.getByRole('button', { name: 'Повернути' }));
await page.waitForTimeout(250);
let it = await item();
check('«Повернути» turns the item', !!it.flip !== !!placed.flip, `flip ${!!placed.flip} → ${!!it.flip}`);

{
  const from = await item();
  const [cx, cy] = await centre(from.id);
  await drag(cx, cy, cx + 30, cy + ROWS[2] - ROWS[1]);
  await page.waitForTimeout(300);
  it = await item();
  check('dragging moves the item to another row', it.y === ROWS[2] && it.x !== from.x, `${from.x},${from.y} → ${it.x},${it.y}`);
  check('the item stays selected after the drag', (await probe()).selected === placed.id);
}

{
  const from = await item();
  await press(panel.locator('.paint-row', { hasText: 'Дерево' }).locator('.swatch[aria-pressed="false"]').nth(2));
  await page.waitForTimeout(200);
  await press(panel.locator('.paint-row', { hasText: 'Колір' }).locator('.swatch[aria-pressed="false"]').nth(2));
  await page.waitForTimeout(250);
  it = await item();
  check('the wood can be repainted', !!it.wood && it.wood !== from.wood, `${from.wood ?? 'default'} → ${it.wood}`);
  check('the colour can be repainted', !!it.fabric && it.fabric !== from.fabric, `${from.fabric ?? 'default'} → ${it.fabric}`);
  const inStore = (await saved()).state.room.items.find((i) => i.id === placed.id);
  check('turn, move and paint are saved', !!inStore && inStore.y === it.y && inStore.x === it.x && !!inStore.flip === !!it.flip && inStore.wood === it.wood && inStore.fabric === it.fabric);
}
await page.screenshot({ path: `${out}/room${tag}-2-moved.png` });

// a second item, put down and taken away again
await press(panel.locator('.seg-opt', { hasText: 'Шафи' }));
await page.waitForTimeout(200);
const had = await room();
await press(panel.locator('.tile').filter({ hasText: /^Тумбочка$/ }));
await page.waitForTimeout(200);
const extra = await putDown(had, [[280, ROWS[1] - 24], [250, ROWS[1] - 24], [310, ROWS[1] - 24]]);
check('a second item (a nightstand) can be put down', extra?.kind === 'nightstand' && extra?.y === ROWS[1], extra ? `${extra.kind} at ${extra.x},${extra.y}` : 'nothing was placed');
if (extra) {
  await pressAt(...blank);
  await page.waitForTimeout(200);
  await pressAt(...(await centre(extra.id)));
  await page.waitForTimeout(250);
  const picked = (await probe()).selected === extra.id;
  await press(panel.getByRole('button', { name: 'Прибрати' }));
  await page.waitForTimeout(250);
  const now = await room();
  check('«Прибрати» takes the selected item away', picked && !now.items.some((i) => i.id === extra.id) && now.items.length === had.items.length, `selected first: ${picked}, ${had.items.length} → ${now.items.length} items`);
}

// ---- walls, pattern, floor, window, curtains, cat, light --------------------------------------
await press(panel.locator('.seg-opt', { hasText: 'Стіни й підлога' }));
await page.waitForTimeout(250);
const card = (title) => panel.locator('.card', { hasText: title });
const look = await room();
await press(card('Колір стін').locator('.swatch[aria-pressed="false"]').first());
await press(card('Візерунок на стінах').locator('.seg-opt[aria-checked="false"]').first());
await press(card('Підлога').locator('.swatch[aria-pressed="false"]').first());
await press(card('Рама вікна').locator('.swatch[aria-pressed="false"]').first());
// the first swatch not picked yet that is a fabric (not "no curtains")
await press(card('Штори').locator('.swatch[aria-pressed="false"]:not([aria-label="Без штор"])').first());
await page.waitForTimeout(250);
let now = await room();
check('wall colour changes', now.wall !== look.wall, `${look.wall} → ${now.wall}`);
check('wall pattern changes', now.wallStyle !== look.wallStyle, `${look.wallStyle} → ${now.wallStyle}`);
check('floor changes', now.floor !== look.floor, `${look.floor} → ${now.floor}`);
check('window frame changes', now.window !== look.window, `${look.window} → ${now.window}`);
check('curtains go up', now.curtains !== look.curtains && now.curtains !== 'none', `${look.curtains} → ${now.curtains}`);
// ---- cats: a second one, a coat, a name, stroking, taking one away
const cats = card('Котики');
const firstCat = look.pets[0];
check('the room starts with a cat', look.pets.length === 1, JSON.stringify(look.pets));
await press(cats.getByRole('button', { name: 'Додати котика' }));
await page.waitForTimeout(250);
now = await room();
check('a second cat comes, in another coat', now.pets.length === 2 && now.pets[1].fur !== firstCat.fur, now.pets.map((p) => p.fur).join(', '));
check('…and walks about the room too', await page.evaluate((id) => !!window.__game.engine.probe().pets[id], now.pets[1].id));
await press(cats.locator('.pet-row').first().getByRole('button', { name: 'Чорний' }));
await cats.locator('.pet-row').first().getByRole('textbox').fill('Мурчик');
await page.waitForTimeout(250);
now = await room();
check('the first cat gets a black coat and a name', now.pets[0].fur === 'black' && now.pets[0].name === 'Мурчик', JSON.stringify(now.pets[0]));
await press(cats.locator('.pet-row').first().getByRole('button', { name: 'Погладити' }));
await page.waitForTimeout(300);
const stroked = await page.evaluate((id) => window.__game.engine.probe().pets[id]?.look, now.pets[0].id);
const catTag = await page.locator('.who-pet').textContent().catch(() => '');
check('stroking it shows its name with a heart', stroked === true && catTag.includes('Мурчик'), catTag);
await press(cats.locator('.pet-row').nth(1).getByRole('button', { name: 'Прибрати котика' }));
await page.waitForTimeout(250);
now = await room();
check('a cat can be taken away again', now.pets.length === 1 && now.pets[0].name === 'Мурчик');

const day = await brightness();
await press(panel.getByRole('radio', { name: 'ніч', exact: true }));
await page.waitForTimeout(700);
const night = await brightness();
check('light switches to night: saved, and the room gets darker', (await saved()).state.lightMode === 'night' && night < day * 0.8, `brightness ${day.toFixed(0)} → ${night.toFixed(0)}`);
await page.screenshot({ path: `${out}/room${tag}-3-night.png` });
await press(panel.getByRole('radio', { name: 'вечір', exact: true }));
await page.waitForTimeout(700);
const evening = await brightness();
check('light switches to evening: saved, and brighter than night', (await saved()).state.lightMode === 'evening' && evening > night, `brightness ${evening.toFixed(0)}`);
await page.screenshot({ path: `${out}/room${tag}-4-evening.png` });

// ---- reload ---------------------------------------------------------------------------------
const want = await room();
const wantItem = want.items.find((i) => i.id === placed.id);
await page.reload();
await page.waitForSelector('.dock');
await page.waitForTimeout(1200);
now = await room();
const diff = ['wall', 'wallStyle', 'floor', 'window', 'curtains', 'pets'].filter((k) => JSON.stringify(now[k]) !== JSON.stringify(want[k]));
check('after a reload the walls, pattern, floor, window, curtains and cats are the same', diff.length === 0, diff.length ? `differs: ${diff.join(', ')}` : `${now.wall}, ${now.wallStyle}, ${now.floor}, ${now.window}, ${now.curtains}, cats ${now.pets.map((p) => p.name || p.fur).join(', ')}`);
const got = now.items.find((i) => i.id === placed.id);
check(
  'after a reload the furniture is the same, the turned, moved and repainted armchair included',
  now.items.length === want.items.length && !!got && got.x === wantItem.x && got.y === wantItem.y && !!got.flip === !!wantItem.flip && got.wood === wantItem.wood && got.fabric === wantItem.fabric,
  `${now.items.length} items; armchair ${got ? JSON.stringify({ x: got.x, y: got.y, flip: got.flip, wood: got.wood, fabric: got.fabric }) : 'missing'}`,
);
check('after a reload the light is still evening', (await saved()).state.lightMode === 'evening');

// ---- music ----------------------------------------------------------------------------------
await press(page.locator('.dock .dock-btn').nth(2));
await press(page.getByRole('button', { name: 'Play' }));
const playing = await page
  .getByRole('button', { name: 'Pause' })
  .waitFor({ timeout: 8000 })
  .then(() => true)
  .catch(() => false);
check('“Play” starts the music', playing);
await page.waitForTimeout(1500);
const tracks = () => sounds.filter(([n]) => !/^(rain|fire|night)\./.test(n));
check('the track file loads', tracks().some(([, s]) => s === 200 || s === 206), tracks().map(([n, s]) => `${n} ${s}`).join(', '));
const firstTrack = tracks().length;
await press(page.getByRole('button', { name: 'Next' }));
await page.waitForTimeout(1500);
check('“Next” loads another track', new Set(tracks().map(([n]) => n)).size >= 2 && tracks().length > firstTrack, [...new Set(tracks().map(([n]) => n))].join(', '));
check('music is still marked as playing', await page.getByRole('button', { name: 'Pause' }).isVisible());

// a clear sky first: the weather "changes by itself" with the real date and time, and may already be rain or snow
await page.evaluate(() => {
  const app = window.__stores.app.getState();
  app.setRoom({ ...app.room, weather: 'clear' });
});
await page.waitForTimeout(4500);
const dry = await windowColour();
await page.getByRole('slider', { name: 'Дощ' }).fill('0.5');
await page.waitForTimeout(1500);
check('rain sound loads', sounds.some(([n, s]) => n.startsWith('rain.') && (s === 200 || s === 206)));
const wet = await windowColour();
const change = dry.reduce((s, v, i) => s + Math.abs(v - wet[i]), 0);
check('it rains outside the window when the rain sound is on', change > 6, `window colour moved by ${change.toFixed(1)}`);
await press(page.locator('.panel-x'));
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/room${tag}-5-rain.png` });

check('no script errors on the page', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
