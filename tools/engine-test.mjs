// The room engine's newer behaviour, driven through the engine itself: the room is painted again after the
// browser has emptied its canvases; furniture snaps to squares on twelve floor lines; the avatar walks round
// furniture (and straight through when there is no way round); two people never keep one seat or one spot;
// a friend's parcel throws out what the sender chose; a tap on another person opens their menu.
//   node tools/engine-test.mjs [--url=http://localhost:5173/]
import { chromium } from 'playwright-core';

const url = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('[pageerror]', e.message);
});
const profile = 'engine' + Date.now();
// an empty room with one sofa in the middle of the floor and a chair: easy to reason about
const items = [
  { id: 'sofa', kind: 'sofa_three', x: 396, y: 405 },
  { id: 'chair', kind: 'chair_wood_front', x: 150, y: 366 },
];
const room = { wall: 'cream', wallStyle: 'plain', floor: 'oak', window: 'white', curtains: 'none', view: 'cyberpunk', cat: 'none', items };
const state = { profile: { nick: 'Оля', avatar: 'olya', age: 'teen', onboarded: true }, lightMode: 'day', lang: 'uk', room, autoLife: false, kindness: false };
await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 3 })]);
await page.goto(`${url}?profile=${profile}`);
await page.waitForSelector('.dock');
await page.waitForTimeout(1500);
const E = (fn, arg) => page.evaluate(fn, arg);

// ---- a room saved with the view that is gone still has something outside the window --------------
const pixel = (x, y) => E(([x, y]) => [...window.__game.engine.out.getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);
const sky = await pixel(480, 150);
check('a room saved with the removed neon view shows the usual view instead', sky[3] === 255 && sky[0] + sky[1] + sky[2] > 60, sky.join(','));

// ---- the browser emptied the canvases while the tab was away ---------------------------------------
const wallBefore = await pixel(100, 60);
await E(() => {
  const e = window.__game.engine;
  e.shell.getContext('2d').clearRect(0, 0, e.shell.width, e.shell.height);
});
await page.waitForTimeout(300);
const wallLost = await pixel(100, 60);
await E(() => document.dispatchEvent(new Event('visibilitychange')));
await page.waitForTimeout(400);
const wallAfter = await pixel(100, 60);
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 6);
check('an emptied wall canvas is noticed in the picture (the test really blanks it)', !same(wallBefore, wallLost), `${wallBefore} → ${wallLost}`);
check('coming back to the tab paints the walls again', same(wallBefore, wallAfter), `${wallBefore} → ${wallAfter}`);

// ---- squares ---------------------------------------------------------------------------------------
const cat = await E(() => import('/src/game/catalog.ts').then((m) => ({ CELL: m.CELL, ROWS: m.ROWS, FLOOR_ROWS: m.FLOOR_ROWS }), () => null));
if (cat) {
  await E(() => {
    window.__stores.live.getState().setEditing?.(true);
    window.__game.engine.setEditing?.(true);
    window.__game.engine.startPlacing('pouf');
  });
  const ghosts = await E(() => [340, 352, 380, 420, 460].map((y) => window.__game.engine.aimNew({ x: 707, y }).item));
  const lines = [...new Set(ghosts.map((g) => g.y))];
  check('a thing on the floor snaps to a square across', ghosts.every((g) => g.x % cat.CELL === 0), ghosts.map((g) => g.x).join(','));
  check('…and to one of the twelve lines in depth, not only the old four', lines.every((y) => cat.FLOOR_ROWS.includes(y)) && lines.some((y) => !cat.ROWS.includes(y)) && lines.length >= 4, lines.join(','));
  await E(() => {
    window.__game.engine.startPlacing(null);
    window.__game.engine.setEditing?.(false);
    window.__stores.live.getState().setEditing?.(false);
  });
} else console.log('skip  squares: the catalog is read from the source, so this part needs the dev server');

// ---- walking round furniture -----------------------------------------------------------------------
const walk = await E(() => {
  const e = window.__game.engine;
  const n = e.self.net;
  n.pose = 'stand';
  n.item = undefined;
  n.x = e.self.rx = 300;
  n.y = e.self.ry = 392;
  const to = { x: 660, y: 392 };
  const way = e.route(to);
  const pts = [{ x: n.x, y: n.y }, ...way, to];
  let clear = true;
  for (let i = 1; i < pts.length; i++) clear = clear && e.clearWay(pts[i - 1], pts[i]);
  return { way, clear, straight: e.clearWay(pts[0], to), inside: e.route({ x: 480, y: 395 }).length, free: e.route({ x: 300, y: 460 }).length };
});
check('the straight way across the room goes through the sofa', walk.straight === false);
check('the route bends round it and every leg is free', walk.way.length >= 1 && walk.clear, JSON.stringify(walk.way));
check('no detour when the way is free, and none into a place that is taken (it walks straight through)', walk.free === 0 && walk.inside === 0);
await E(() => (window.__game.engine.target = { x: 660, y: 392 }));
let hit = false;
for (let i = 0; i < 60; i++) {
  const s = await E(() => {
    const e = window.__game.engine;
    return { x: e.self.net.x, y: e.self.net.y, in: e.blocked(e.self.net.x, e.self.net.y), done: !e.target };
  });
  hit = hit || s.in;
  if (s.done) break;
  await page.waitForTimeout(100);
}
const end = await E(() => ({ x: window.__game.engine.self.net.x, y: window.__game.engine.self.net.y }));
check('the avatar gets to the other side without stepping into the sofa', !hit && Math.abs(end.x - 660) < 4 && Math.abs(end.y - 392) < 4, JSON.stringify(end));

// ---- two people, one place -------------------------------------------------------------------------
const spot = await E(() => {
  const e = window.__game.engine;
  e.setRemotes({ friend: { nick: 'Аня', avatar: 'anya', x: 700, y: 440, dir: 'S', pose: 'stand' } });
  return e.freeSpot(700, 440);
});
check('a spot where a friend already stands is not given out again', Math.abs(spot.x - 700) >= 30 || Math.abs(spot.y - 440) >= 12, JSON.stringify(spot));
const seat = await E(async () => {
  const e = window.__game.engine;
  const chair = e.room.items.find((i) => i.id === 'chair');
  e.applyUse(chair, 0);
  const mine = { pose: e.self.net.pose, item: e.self.net.item, sat: e.self.net.sat };
  // the friend sat down on the same chair a moment earlier
  e.setRemotes({ friend: { nick: 'Аня', avatar: 'anya', x: e.self.net.x, y: e.self.net.y, dir: 'S', pose: 'sit', item: 'chair', sat: (mine.sat ?? Date.now()) - 500 } });
  await new Promise((r) => setTimeout(r, 400));
  return { mine, after: { pose: e.self.net.pose, item: e.self.net.item ?? null } };
});
check('sitting down marks when', seat.mine.pose === 'sit' && seat.mine.item === 'chair' && typeof seat.mine.sat === 'number', JSON.stringify(seat.mine));
check('when a friend was on that seat first, the avatar gets up', seat.after.pose !== 'sit' && seat.after.item === null, JSON.stringify(seat.after));

// ---- a tap on another person -----------------------------------------------------------------------
const tapAt = await E(() => {
  const e = window.__game.engine;
  // the menu only opens for somebody the room knows, so the friend goes in as a real visitor would
  window.__stores.live.setState({ peers: { friend: { nick: 'Аня', avatar: 'anya', x: 760, y: 430, dir: 'S', pose: 'stand' } } });
  const r = document.querySelector('.room').getBoundingClientRect();
  return { x: r.left + (760 / 960) * r.width, y: r.top + ((430 - 30) / 480) * r.height };
});
await page.waitForTimeout(500);
await page.mouse.click(tapAt.x, tapAt.y);
await page.waitForTimeout(300);
const menu = await E(() => window.__stores.live.getState().personMenu);
check('a tap on a friend asks for their menu instead of walking there', menu?.id === 'friend', JSON.stringify(menu));
await E(() => window.__stores.live.setState({ personMenu: null }));
await page.keyboard.press('Escape');

// ---- a parcel from a friend ------------------------------------------------------------------------
for (const [kind, particle] of [['money', 'coin'], ['food', 'food'], ['hearts', 'heart']]) {
  await E((kind) => window.__stores.app.getState().addGift({ id: 'g-' + kind, from: 'Аня', kind }), kind);
  await page.waitForFunction(() => !!window.__game.engine.probe().gift, null, { timeout: 8000 }).catch(() => {});
  const g = (await E(() => window.__game.engine.probe())).gift;
  const out = await E(() => {
    const e = window.__game.engine;
    e.particles.length = 0;
    e.openGift();
    return e.particles.map((p) => p.kind);
  });
  const left = await E(() => window.__stores.app.getState().gifts.length);
  check(`a «${kind}» parcel from a friend waits at the door, names them, and throws out ${particle}s`, !!g && g.text.includes('Аня') && out.filter((k) => k === particle).length >= 10 && left === 0, `${g?.text} · ${out.length} particles · ${left} left`);
  await page.waitForTimeout(300);
}

check('no script errors on the page', errors.length === 0, errors.join(' | '));
// ---- sitting: on the cushion, and facing a desk that stands by the wall ------------------------------
const sat = await E(() => {
  const e = window.__game.engine;
  const app = window.__stores.app;
  const sit = (items, id) => {
    app.setState({ room: { ...app.getState().room, items } });
    e.syncRoom(true);
    e.standUp();
    e.applyUse(items.find((i) => i.id === id), 0, false);
    const n = e.self.net;
    return { dir: n.dir, status: n.status, y: n.y };
  };
  const chair = { id: 'c', kind: 'chair_wood_front', x: 384, y: 392 };
  return {
    alone: sit([chair], 'c'),
    behind: sit([chair, { id: 'd', kind: 'desk_wide', x: 360, y: 366 }], 'c'),
    before: sit([chair, { id: 'd', kind: 'desk_wide', x: 360, y: 418 }], 'c'),
    both: sit([chair, { id: 'd', kind: 'desk_wide', x: 360, y: 366 }, { id: 'd2', kind: 'desk_wide', x: 360, y: 418 }], 'c'),
    sofa: sit([{ id: 's', kind: 'sofa_three', x: 384, y: 392 }, { id: 'd', kind: 'desk_wide', x: 360, y: 366 }], 's'),
    side: sit([{ id: 'o', kind: 'chair_office', x: 384, y: 392 }], 'o'),
  };
});
check('a chair with no desk near faces the viewer', sat.alone.dir === 'S' && sat.alone.status === 'rest', JSON.stringify(sat.alone));
check('a chair before a desk by the wall: the sitter studies with the back to the viewer', sat.behind.dir === 'N' && sat.behind.status === 'study', JSON.stringify(sat.behind));
check('a desk in front of the knees still wins, also when another stands behind', sat.before.dir === 'S' && sat.before.status === 'study' && sat.both.dir === 'S', JSON.stringify([sat.before, sat.both]));
check('a sofa never turns its sitter away', sat.sofa.dir === 'S', JSON.stringify(sat.sofa));
check('on a side chair the feet hang above the floor line: the body is on the cushion, not on the leg', sat.side.y <= 392 - 9, JSON.stringify(sat.side));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
