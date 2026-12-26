// Hard cases that the scenario tests do not walk through:
//   1. a save made by the version published before 26 December (a neon view, the "18+" age, clubs, "safe chat",
//      the removed track) opens without errors and every panel shows sensible text;
//   2. a desk for three monitors is put together by hand, and survives a reload;
//   3. an owner hops home → café → cinema → home several times in a row and the guest stays with them;
//   4. the cinema is painted again after the tab was away;
//   5. the window changes size from a computer to a phone and back.
//   node tools/hard-test.mjs [--url=http://localhost:5173/]
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const until = async (fn, ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};
const run = Date.now();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
const errors = [];
async function open(tag, saved, hash = '') {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text()) && errors.push(`${tag} console: ${m.text().slice(0, 160)}`));
  const profile = `hard-${tag}-${run}`;
  if (saved) await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify(saved)]);
  await page.goto(`${base}?profile=${profile}&net=local${hash}`);
  await page.waitForSelector('.dock');
  await page.waitForFunction(() => window.__game?.engine && window.__places);
  await page.waitForTimeout(1000);
  return page;
}
const me = (nick, avatar, more = {}) => ({ state: { profile: { nick, avatar, age: 'teen', onboarded: true }, lightMode: 'day', lang: 'uk', autoLife: false, kindness: false, ...more }, version: 3 });

// ---- 1. a save from the published version ----------------------------------------------------------
console.log('an old save');
const oldRoom = { wall: 'slate', wallStyle: 'panels', floor: 'grey', window: 'dark', curtains: 'none', view: 'cyberpunk', pets: [{ id: 'c1', fur: 'orange', name: 'Мурчик' }], items: [{ id: 'd', kind: 'desk_simple', x: 300, y: 327 }, { id: 'r', kind: 'rug_oval_l', x: 90, y: 444 }] };
const old = await open('old', {
  state: {
    lang: 'uk', profile: { nick: 'Старий', avatar: 'max', age: 'adult', onboarded: true, interests: ['music', 'games', 'books', 'art', 'code'] }, room: oldRoom, lightMode: 'night',
    focusMin: 60, breakMin: 5, music: { track: 1, volume: 0.6 }, chatSafe: true, keepAwake: true, voiceLink: 'https://meet.google.com/abc-defg-hij', discordHook: '',
    clubs: [{ code: 'abcdefgh1234', interest: 'music', name: 'Музика' }], friends: [], autoLife: true, kindness: true,
    stats: { '2026-12-24': { focusMin: 50, sessions: 2, calm: 1 } }, sleep: [{ date: '2026-12-24', bed: '23:30', wake: '07:10' }], lessons: [{ id: 'l1', day: 1, start: '09:00', end: '09:45', title: 'Алгебра', link: '' }],
  },
  version: 3,
});
const sky = await old.evaluate(() => [...window.__game.engine.out.getContext('2d').getImageData(480, 150, 1, 1).data]);
check('the room opens and the window shows a view', sky[3] === 255, sky.join(','));
const labels = await old.locator('.dock .dock-btn').allInnerTexts();
let bad = [];
for (let i = 0; i < labels.length; i++) {
  await old.locator('.dock .dock-btn').nth(i).click();
  await old.waitForTimeout(450);
  const text = (await old.locator('.panel, .side').first().innerText().catch(() => '')) ?? '';
  if (!text.trim() || /undefined|NaN|\[object|null/.test(text)) bad.push(`${labels[i]}: ${(/.{0,30}(undefined|NaN|\[object|null).{0,30}/.exec(text) ?? ['empty'])[0]}`);
  // every tab of a panel as well
  const tabs = old.locator('.panel [role="radio"], .side [role="radio"]');
  for (let k = 0; k < Math.min(await tabs.count(), 14); k++) {
    await tabs.nth(k).click({ timeout: 1500 }).catch(() => {});
    await old.waitForTimeout(120);
    const t = (await old.locator('.panel, .side').first().innerText().catch(() => '')) ?? '';
    if (/undefined|NaN|\[object/.test(t)) bad.push(`${labels[i]} tab ${k}: ${/.{0,30}(undefined|NaN|\[object).{0,30}/.exec(t)[0]}`);
  }
}
check(`all ${labels.length} panels and their tabs open with sensible text`, bad.length === 0 && labels.length >= 9, bad.join(' | ') || labels.join(', ').replace(/\n/g, ' '));
await old.locator('.top-btn[aria-label="Налаштування"]').click();
await old.waitForTimeout(400);
const settings = await old.locator('.panel, .side').first().innerText();
check('settings open too, with an age of 16–17 and no clubs or “safe chat” switch', /16.17/.test(settings) && !/undefined|NaN/.test(settings) && !/Клуб/.test(settings), settings.replace(/\s+/g, ' ').slice(0, 140));
const st = await old.evaluate(() => {
  const s = window.__stores.app.getState();
  return { focus: s.focusMin, notify: s.notify, gifts: s.gifts, hidden: s.music.hidden ?? null, track: s.music.track };
});
check('new settings got their defaults', st.notify?.lessons === true && Array.isArray(st.gifts), JSON.stringify(st));
await old.close();

// ---- 2. a desk for three monitors ------------------------------------------------------------------
console.log('the constructor');
const build = await open('build', me('Оля', 'olya', { room: { wall: 'cream', wallStyle: 'plain', floor: 'oak', window: 'white', curtains: 'none', view: 'city', pets: [], items: [] } }));
await build.locator('.dock .dock-btn').first().click();
const pick = async (tab, name) => {
  await build.locator('.panel [role="radio"], .side [role="radio"], .panel button, .side button').filter({ hasText: new RegExp(`^${tab}$`) }).first().click();
  await build.locator('.panel button, .side button').filter({ hasText: name }).first().click();
};
const roomBox = await build.locator('.room').boundingBox();
const at = (x, y) => [roomBox.x + (x / 960) * roomBox.width, roomBox.y + (y / 480) * roomBox.height];
const items = () => build.evaluate(() => window.__game.engine.probe().room.items.map((i) => ({ kind: i.kind, x: i.x, y: i.y })));
await pick('Столи', 'Широкий стіл');
await build.mouse.click(...at(480, 345));
await build.waitForTimeout(300);
const desk = (await items()).find((i) => i.kind === 'desk_wide');
check('the wide desk stands on the floor', !!desk, JSON.stringify(desk));
if (desk) {
  for (const [name, dx] of [['Малий монітор', 28], ['Широкий монітор', 100], ['Середній монітор', 170]]) {
    await pick('Хобі', name);
    await build.mouse.click(...at(desk.x + dx, desk.y - 62));
    await build.waitForTimeout(300);
  }
  await pick('Хобі', 'Ігровий ПК');
  await build.mouse.click(...at(desk.x - 30, 345));
  await build.waitForTimeout(300);
  const all = await items();
  const mons = all.filter((i) => i.kind.startsWith('monitor'));
  check('three monitors stand on the desk top, side by side', mons.length === 3 && mons.every((m) => m.y < desk.y - 40 && m.x >= desk.x - 6 && m.x <= desk.x + 200) && new Set(mons.map((m) => m.x)).size === 3, JSON.stringify(mons));
  check('a gaming PC stands next to it on the floor', all.some((i) => i.kind === 'pc_gamer' && i.x < desk.x && i.y >= 327), JSON.stringify(all.filter((i) => i.kind === 'pc_gamer')));
  await build.locator('.room-done').click();
  check('“Готово” leaves the arranging mode', await until(async () => (await build.locator('.room-done').count()) === 0 && (await build.evaluate(() => window.__stores.live.getState().panel)) === null));
  await build.waitForTimeout(600);
  await build.reload();
  await build.waitForSelector('.dock');
  await build.waitForFunction(() => window.__game?.engine);
  await build.waitForTimeout(800);
  const again = await items();
  check('after a reload the whole set is where it was', JSON.stringify(again) === JSON.stringify(all), `${again.length} of ${all.length}`);
}
await build.close();

// ---- 3. hopping between places with a guest --------------------------------------------------------
console.log('hopping');
const a = await open('a', me('Аня', 'anya'));
await a.evaluate(() => window.__places.goPlace('cafe'));
await until(async () => !!(await a.evaluate(() => window.__stores.live.getState().net.code)));
const code = await a.evaluate(() => window.__stores.live.getState().net.code);
const b = await open('b', me('Богдан', 'max'), '#/r/' + encodeURIComponent(code));
const sig = (p) => p.evaluate(() => {
  const r = window.__game.engine.probe().room;
  return `${r.wall}/${r.floor}/${r.items.length}`;
});
const together = async () => until(async () => (await sig(a)) === (await sig(b)) && Object.keys((await a.evaluate(() => window.__game.engine.probe())).remotes).length === 1 && Object.keys((await b.evaluate(() => window.__game.engine.probe())).remotes).length === 1);
check('the guest joins the café', await together(), await sig(b));
let lost = [];
for (let i = 0; i < 3; i++) {
  for (const hop of ['cinema', 'cafe', 'home', 'cafe']) {
    await a.evaluate((hop) => (hop === 'home' ? window.__places.leavePlace() : window.__places.goPlace(hop)), hop);
    await a.waitForTimeout(250);
  }
  if (!(await together())) lost.push(i);
}
check('twelve quick hops later they are still together in the same place', lost.length === 0, `${await sig(a)} / ${await sig(b)}; place ${await b.evaluate(() => window.__stores.live.getState().net.status)}`);
const copies = async () => [await a.locator('.who:not(.who-self):not(.who-pet)').count(), await b.locator('.who:not(.who-self):not(.who-pet)').count(), await b.locator('.who.who-self').count()];
check('…with one copy of each person, not more', await until(async () => (await copies()).join() === '1,1,1'), (await copies()).join());

// ---- 4. the cinema after the tab was away ----------------------------------------------------------
console.log('the cinema after a pause');
await a.evaluate(() => window.__places.goPlace('cinema'));
await together();
await a.waitForTimeout(3500); // the hall assembles itself
const px = (p, x, y) => p.evaluate(([x, y]) => [...window.__game.engine.out.getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);
const wall0 = await px(b, 40, 40);
await b.evaluate(() => {
  const e = window.__game.engine;
  for (const c of [e.shell, e.scene]) c.getContext('2d').clearRect(0, 0, c.width, c.height);
  document.dispatchEvent(new Event('visibilitychange'));
});
await b.waitForTimeout(600);
const wall1 = await px(b, 40, 40);
check('the walls of the cinema are back after the browser emptied them', wall1[3] === 255 && wall0.every((v, i) => Math.abs(v - wall1[i]) < 10), `${wall0} → ${wall1}`);
// nobody leaves a trail: where the guest stood a moment ago is plain floor again
// (the guest first comes to the very front of the hall, where no furniture can stand in front of them)
await b.evaluate(() => (window.__game.engine.target = { x: 480, y: 468 }));
await until(async () => b.evaluate(() => { const e = window.__game.engine; return !e.target && e.self.net.pose === 'stand' && Math.abs(e.self.rx - e.self.net.x) < 1; }), 9000);
await b.waitForTimeout(300);
const before = await b.evaluate(() => ({ x: window.__game.engine.self.rx, y: window.__game.engine.self.ry }));
const patch = (p) => p.evaluate(({ x, y }) => [...window.__game.engine.out.getContext('2d').getImageData(Math.round(x) - 8, Math.round(y) - 44, 16, 36).data], before);
const apart = (p, q) => p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / p.length;
const withGuest = await patch(b);
await b.evaluate(() => (window.__game.engine.target = { x: window.__game.engine.self.net.x > 480 ? 200 : 760, y: 440 }));
await until(async () => !(await b.evaluate(() => window.__game.engine.target)), 9000);
await b.waitForTimeout(400);
// (the owner's picture of the same patch is the reference: there the guest has walked away too. The lamps of
// the hall flicker, so the two pictures are never quite equal: what counts is that the patch is far closer
// to the owner's empty one than to itself with the guest still standing in it)
let ghost = 999;
let moved = 0;
await until(async () => {
  const [mine, theirs] = [await patch(b), await patch(a)];
  ghost = apart(mine, theirs);
  moved = apart(mine, withGuest);
  return ghost < moved / 3;
}, 6000);
check('the place the guest walked away from is empty (no second copy of them stays behind)', moved > 15 && ghost < moved / 3, `differs from the owner's picture by ${ghost.toFixed(1)} per channel, from the one with the guest in it by ${moved.toFixed(1)}`);

// ---- a made-up message must not jam the remote of the cinema ------------------------------------------
console.log('a forged remote');
const tv = (p) => p.evaluate(() => window.__stores.live.getState().tv);
await a.evaluate(() => window.__tv.tvSet({ v: 'dQw4w9WgXcQ', playing: true, t: 0 }));
await until(async () => (await tv(b))?.v === 'dQw4w9WgXcQ');
await a.evaluate(() => window.__tv.tvSet({ open: true }));
await until(async () => (await tv(b))?.open === true);
const n0 = (await tv(a)).n;
// the guest claims a change counter as big as a number can be, once with the remote open and once closed
await b.evaluate(() => window.__tv.send('tv', JSON.stringify(['', 0, 0, 9007199254740991, 0])));
await a.waitForTimeout(700);
check('a guest’s made-up giant counter is ignored by the owner', (await tv(a)).n <= n0 + 1 && (await tv(a)).v === 'dQw4w9WgXcQ', JSON.stringify(await tv(a)));
await b.waitForTimeout(1100);
check('…and the guest can still really use the open remote afterwards', (await b.evaluate(() => window.__tv.tvSet({ playing: false }))) && (await until(async () => (await tv(a))?.playing === false && (await tv(a)).n <= n0 + 3)), JSON.stringify(await tv(a)));
await a.evaluate(() => window.__tv.tvSet({ v: '' }));

// ---- 5. the window changes size --------------------------------------------------------------------
console.log('resizing');
for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
  await a.setViewportSize({ width: w, height: h });
  await a.waitForTimeout(500);
}
const fit = await a.evaluate(() => {
  const r = document.querySelector('.room').getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), over: document.documentElement.scrollWidth - innerWidth };
});
check('after phone → sideways → computer the room is drawn at full size and nothing sticks out', fit.w > 600 && fit.h > 300 && fit.over <= 1, JSON.stringify(fit));

check('no script errors and nothing in the console', errors.length === 0, errors.slice(0, 4).join(' | '));
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
