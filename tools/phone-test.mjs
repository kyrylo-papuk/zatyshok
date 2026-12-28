// One phone-size check of the side-view room: it fills the height and scrolls sideways, a tap walks, the view
// follows a walk to the far side, a swipe on the floor scrolls, dragging the avatar does not, panels open as bottom sheets.
//   node tools/phone-test.mjs [--url=http://localhost:5173/]
// Screenshots go to shots/test/.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const out = 'shots/test';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'uk-UA' });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('[pageerror]', e.message);
});
const profile = 'phone' + Date.now();
const state = { profile: { nick: 'Оля', avatar: 'olya', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk' };
await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
await page.goto(`${url}?profile=${profile}&net=local`); // net=local: same-browser test channel, no real network
await page.waitForSelector('.dock');
await page.waitForTimeout(1200);

const vw = 390;
const vh = 844;
const probe = () => page.evaluate(() => window.__game.engine.probe());
const self = async () => (await probe()).self;
const scroll = () => page.locator('.room-scroll').evaluate((sc) => ({ left: sc.scrollLeft, max: sc.scrollWidth - sc.clientWidth, sw: sc.scrollWidth, cw: sc.clientWidth, wide: sc.classList.contains('is-wide') }));
/** Room units -> page pixels, measured now. */
const toPage = async (x, y) => {
  const b = await page.locator('.room canvas').first().boundingBox();
  return [b.x + (x / 960) * b.width, b.y + (y / 480) * b.height];
};
/** Waits until the own avatar has stopped walking. */
const settle = async (ms = 8000) => {
  const end = Date.now() + ms;
  let a = await self();
  while (Date.now() < end) {
    await page.waitForTimeout(300);
    const b = await self();
    if (b.pose !== 'walk' && Math.abs(b.x - a.x) < 0.5 && Math.abs(b.y - a.y) < 0.5) return b;
    a = b;
  }
  return a;
};
/** One finger from a to b (page pixels); `mid` runs while the finger is still down. */
const finger = async (a, b, mid) => {
  const steps = 8;
  const pt = (i) => [{ x: Math.round(a[0] + ((b[0] - a[0]) * i) / steps), y: Math.round(a[1] + ((b[1] - a[1]) * i) / steps) }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0) });
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(30);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(i) });
  }
  await page.waitForTimeout(80);
  const r = mid ? await mid() : undefined;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return r;
};
const pose = async () => {
  const s = await self();
  return `${s.pose}/${s.status}`;
};
const waitPose = async (want, ms = 9000) => {
  const end = Date.now() + ms;
  let p = '';
  while (Date.now() < end) {
    p = await pose();
    if (p.startsWith(want)) return p;
    await page.waitForTimeout(250);
  }
  return p;
};

// ---- size ------------------------------------------------------------------------------------
const box = await page.locator('.room canvas').first().boundingBox();
const fitted = vw / 2; // the height the 2:1 room would have if it were fitted to the width
const frame = (await page.locator('.room-scroll').boundingBox()).height;
check('the room fills the height: taller than when fitted to the width', box.height > fitted * 1.3, `${box.width.toFixed(0)}×${box.height.toFixed(0)} in a ${frame.toFixed(0)} px tall frame; fitted to the width it would be ${vw}×${fitted}`);
let s = await scroll();
check('the room scrolls sideways', s.wide && s.sw > s.cw, `scrollWidth ${s.sw} > clientWidth ${s.cw}, is-wide ${s.wide}`);
const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.documentElement.scrollHeight <= window.innerHeight);
check('page itself does not scroll', noScroll);
const dockBox = await page.locator('.dock').boundingBox();
check('dock is on screen', dockBox.y + dockBox.height <= vh + 0.5, `bottom ${(dockBox.y + dockBox.height).toFixed(0)} of ${vh}`);
const dockScroll = await page.locator('.dock').evaluate((d) => [d.scrollWidth, d.clientWidth, getComputedStyle(d).overflowX]);
check('all dock buttons are reachable (fit or scroll sideways)', dockScroll[0] <= dockScroll[1] || ['auto', 'scroll'].includes(dockScroll[2]), `content ${dockScroll[0]} / visible ${dockScroll[1]}, overflow-x ${dockScroll[2]}`);
let me = await self();
let [mx] = await toPage(me.x, me.y);
check('the own avatar starts in view', mx > 0 && mx < vw, `avatar at ${mx.toFixed(0)} px of ${vw}`);
await page.screenshot({ path: `${out}/phone-1-room.png` });

// ---- a tap walks -------------------------------------------------------------------------------
{
  const from = await self();
  await page.touchscreen.tap(...(await toPage(from.x + 70, 458)));
  await page.waitForTimeout(1200);
  const to = await self();
  check('a tap on the floor walks there', Math.hypot(to.x - from.x, to.y - from.y) > 20, `${Math.round(from.x)},${Math.round(from.y)} → ${Math.round(to.x)},${Math.round(to.y)} (${to.pose})`);
}

// ---- dragging the avatar does not scroll ----------------------------------------------------------
{
  const from = await settle();
  const s0 = (await scroll()).left;
  const a = await toPage(from.x, from.y - 30);
  const b = [a[0] + (a[0] > vw / 2 ? -70 : 70), a[1]];
  const s1 = await finger(a, b, async () => (await scroll()).left);
  await page.waitForTimeout(400);
  const to = await self();
  check('dragging the avatar does not scroll the room', Math.abs(s1 - s0) <= 1, `scrollLeft ${s0.toFixed(0)} → ${s1.toFixed(0)} during the drag`);
  check('…and the avatar is put down where it was dragged', Math.abs(to.x - from.x) > 30, `x ${Math.round(from.x)} → ${Math.round(to.x)}`);
}

// ---- walking to the far side: the view follows -------------------------------------------------
{
  await settle();
  const s0 = await scroll();
  const dir = s0.left < s0.max / 2 ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    const [, py] = await toPage(0, 465);
    await page.touchscreen.tap(dir > 0 ? vw - 20 : 20, py);
    await page.waitForTimeout(400);
    await settle();
    if ((dir > 0 && (await scroll()).left >= s0.max - 1) || (dir < 0 && (await scroll()).left <= 1)) break;
  }
  const s1 = await scroll();
  me = await self();
  [mx] = await toPage(me.x, me.y);
  check(`walking to the ${dir > 0 ? 'right' : 'left'} side scrolls the view along`, (s1.left - s0.left) * dir > 40, `scrollLeft ${s0.left.toFixed(0)} → ${s1.left.toFixed(0)} of ${s0.max}, avatar x ${Math.round(me.x)}`);
  check('the avatar stays in view while walking', mx > 0 && mx < vw, `avatar at ${mx.toFixed(0)} px of ${vw}`);
  await page.screenshot({ path: `${out}/phone-2-walked.png` });

  // ---- a sideways swipe on the floor (not on the avatar) scrolls the room back
  const before = await self();
  const [, py] = await toPage(0, 350); // the floor in front of the back row, above the avatar's head
  const a = dir > 0 ? [60, py] : [vw - 60, py];
  const b = dir > 0 ? [vw - 60, py] : [60, py];
  await finger(a, b);
  await page.waitForTimeout(600);
  const s2 = await scroll();
  const after = await self();
  check('a sideways swipe on the floor scrolls the room', (s1.left - s2.left) * dir > 50, `scrollLeft ${s1.left.toFixed(0)} → ${s2.left.toFixed(0)}`);
  check('…and does not send the avatar walking', Math.hypot(after.x - before.x, after.y - before.y) < 2 && after.pose !== 'walk', `${after.pose} at ${Math.round(after.x)},${Math.round(after.y)}`);
  await page.screenshot({ path: `${out}/phone-3-swiped.png` });
}

// ---- panels ----------------------------------------------------------------------------------
await page.locator('.dock .dock-btn').nth(1).tap();
await page.waitForTimeout(500);
const side = await page.locator('.side').boundingBox();
const canvasNow = await page.locator('.room canvas').first().boundingBox();
check('panel opens as a bottom sheet', side.width >= vw - 1 && side.y > vh * 0.3, `top ${side.y.toFixed(0)}, height ${side.height.toFixed(0)}`);
check('room stays visible above the sheet', canvasNow.height >= 150 && canvasNow.y + canvasNow.height <= side.y + 1, `room height ${canvasNow.height.toFixed(0)}`);
await page.screenshot({ path: `${out}/phone-4-panel.png` });
await page.getByRole('button', { name: 'Почати фокус' }).tap();
let p = await waitPose('sit', 12000);
check('start focus by touch: the character sits at the desk and studies', p === 'sit/study', p);
await page.locator('.panel-x').tap();
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/phone-5-study.png` });

// the chat exists only while the room is open to friends
await page.locator('.dock').evaluate((d) => (d.scrollLeft = d.scrollWidth));
await page.locator('.dock .dock-btn').nth(7).tap();
await page.getByRole('radio', { name: 'Кімната', exact: true }).tap();
await page.getByRole('button', { name: 'Відкрити кімнату для друзів' }).tap();
await page.waitForSelector('.panel input[readonly], .panel .invite, .panel code', { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(600);
await page.locator('.panel-x').tap();
await page.waitForTimeout(300);
await page.locator('.chat-fab').tap();
await page.waitForTimeout(300);
const chat = await page.locator('.chat').boundingBox();
check('chat opens inside the screen', chat.x >= 0 && chat.x + chat.width <= vw + 0.5 && chat.y + chat.height <= vh + 0.5, `${chat.width.toFixed(0)}×${chat.height.toFixed(0)}`);
await page.screenshot({ path: `${out}/phone-6-chat.png` });

await page.locator('.chat-head').tap();
await page.locator('.dock .dock-btn').nth(6).tap();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/phone-7-help.png` });
// the phone is turned sideways, in the cinema: the room has the height, the menu is a rail of icons at the left,
// nothing lies over the room, and the empty screen stays inside the room with its buttons inside it
await page.locator('.panel-x').tap();
await page.setViewportSize({ width: 800, height: 330 });
await page.evaluate(() => window.__places.goPlace('cinema'));
await page.waitForSelector('.tv .tv-idle');
await page.waitForTimeout(800);
const turned = await page.evaluate(() => {
  const box = (s) => document.querySelector(s).getBoundingClientRect();
  const room = box('.room');
  const tv = box('.tv');
  const inTv = [...document.querySelectorAll('.tv-idle .tv-btn')].map((b) => b.getBoundingClientRect());
  const btns = [...document.querySelectorAll('.dock .dock-btn')].map((b) => b.getBoundingClientRect());
  return {
    room: Math.round(room.height),
    dockRight: Math.round(box('.dock').right),
    wrapLeft: Math.round(box('.room-wrap').left),
    seen: btns.filter((b) => b.top >= 0 && b.bottom <= innerHeight && b.width >= 40 && b.height >= 40).length,
    over: document.querySelectorAll('.room-wrap .banner, .room-wrap .nes-btn').length,
    home: document.querySelectorAll('.top-btn.is-home').length,
    where: document.querySelector('.brand').textContent.trim(),
    tvInRoom: tv.left >= room.left && tv.right <= room.right && tv.bottom <= room.bottom,
    btnsInTv: inTv.length > 0 && inTv.every((b) => b.left >= tv.left - 1 && b.right <= tv.right + 1 && b.top >= tv.top - 1 && b.bottom <= tv.bottom + 1),
  };
});
check('sideways: the room takes most of the height', turned.room >= 330 * 0.8, JSON.stringify(turned));
check('sideways: all ten menu buttons stand at the left of the room, finger-sized, none hidden', turned.seen === 10 && turned.dockRight <= turned.wrapLeft + 1);
check('sideways: nothing lies over the room; the top bar says where one is and has the one way home', turned.over === 0 && turned.home === 1 && turned.where === 'Кінозал');
check('sideways: the empty cinema screen and its buttons stay inside the room', turned.tvInRoom && turned.btnsInTv);
await page.screenshot({ path: `${out}/phone-8-sideways.png` });
check('no script errors on the page', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
