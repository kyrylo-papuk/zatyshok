// Visual check of every way to sit and sleep: seeds showrooms holding every seat and bed kind of the catalog
// (side-facing ones also mirrored, each with a desk on the side the sitter faces), fills every place with
// stand-in people (pose 'sit' on seats, 'sleep' in beds, placed with seatSpot) and saves one screenshot per showroom.
//   node tools/seats-test.mjs [outDir]        (default shots/test; files seats-1.png, seats-2.png, …)
// The numbers over the figures are listed in the console: number → item kind.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const dir = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'shots/test';
mkdirSync(dir, { recursive: true });
const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const run = Date.now();
const profile = { nick: 'Я', avatar: 'max', age: 'teen', onboarded: true };
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
// 2 device pixels per CSS pixel: sharp enough to zoom into the pictures
const ctx = await browser.newContext({ viewport: { width: 1400, height: 820 }, deviceScaleFactor: 2, locale: 'uk-UA' });
const errors = [];
async function open(tag, room) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('[pageerror]', e.message);
  });
  const key = `zatyshok:v1:seats-${tag}-${run}`;
  const value = room ? { state: { profile, lightMode: 'day', lang: 'uk', room }, version: 2 } : { state: { profile, lightMode: 'day', lang: 'uk' }, version: 1 };
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), [key, JSON.stringify(value)]);
  await page.goto(`${base}?profile=seats-${tag}-${run}`);
  await page.waitForSelector('.dock');
  await page.waitForTimeout(1200);
  return page;
}

// ---- plan the showrooms with the app's own catalog, as Vite serves it
const planner = await open('plan');
if (!(await planner.evaluate(() => import('/src/game/catalog.ts').then(() => true, () => false)))) {
  // the built site has no source files to read the catalog from
  console.log('SKIPPED: this test reads the furniture catalog from the source, so it needs the dev server (npm run dev)');
  await browser.close();
  process.exit(0);
}
const plan = await planner.evaluate(async () => {
  const { CATALOG, CATALOG_LIST, ROOM_W, ROWS, sizeOf } = await import('/src/game/catalog.ts');
  const desk = 'desk_simple';
  const dw = sizeOf(CATALOG[desk])[0];
  const tuck = 9; // a side chair stands this far under its desk
  const groups = [];
  for (const d of CATALOG_LIST) {
    if (!d.seat && !d.bed) continue;
    const [w] = sizeOf(d);
    const side = d.seat ? d.seat.face !== 'front' : d.bed.face === 'side';
    for (const flip of side ? [false, true] : [false]) {
      if (d.seat && side) {
        const facesLeft = (d.seat.face === 'left') !== flip;
        groups.push({
          w: dw + w - tuck,
          parts: facesLeft ? [{ kind: desk, dx: 0 }, { kind: d.kind, dx: dw - tuck, flip }] : [{ kind: d.kind, dx: 0, flip }, { kind: desk, dx: w - tuck }],
        });
      } else groups.push({ w, parts: [{ kind: d.kind, dx: 0, flip }] });
    }
  }
  // each room: the back line, then the front line (its right end stays free for the own avatar)
  const lines = [
    { y: ROWS[0], end: ROOM_W - 12 },
    { y: ROWS[3], end: ROOM_W - 96 },
  ];
  const rooms = [];
  let items;
  let line;
  let x;
  let n = 0;
  const newRoom = () => {
    items = [];
    rooms.push(items);
    line = 0;
    x = 12;
  };
  newRoom();
  for (const g of groups) {
    if (x + g.w > lines[line].end) {
      if (line === 0) {
        line = 1;
        x = 12;
      } else newRoom();
    }
    for (const p of g.parts) items.push({ id: `s${++n}`, kind: p.kind, x: Math.round((x + p.dx) / 3) * 3, y: lines[line].y, ...(p.flip ? { flip: true } : {}) });
    x += g.w + 21;
  }
  return {
    rooms,
    kinds: CATALOG_LIST.filter((d) => d.seat || d.bed).map((d) => d.kind),
    beds: CATALOG_LIST.filter((d) => d.bed).map((d) => d.kind),
  };
});
await planner.close();
const shown = new Set(plan.rooms.flat().map((i) => i.kind));
check('the showrooms hold every seat and bed kind of the catalog', plan.kinds.every((k) => shown.has(k)), `${plan.kinds.length} kinds in ${plan.rooms.length} rooms`);

// ---- each showroom, filled with people
let seated = 0;
for (const [i, items] of plan.rooms.entries()) {
  const room = { v: 2, wall: 'cream', wallStyle: 'plain', floor: 'oak', window: 'white', curtains: 'none', pet: 'none', items };
  const page = await open(`room${i + 1}`, room);
  const probe = () => page.evaluate(() => window.__game.engine.probe());
  check(`showroom ${i + 1} loads as seeded`, (await probe()).room.items.length === items.length);

  // the own avatar goes to the free right end of the front line, out of the way
  const toPage = async (x, y) => {
    const b = await page.locator('.room canvas').boundingBox();
    return [b.x + (x / 960) * b.width, b.y + (y / 480) * b.height];
  };
  const me = (await probe()).self;
  await page.mouse.move(...(await toPage(me.x, me.y - 30)));
  await page.mouse.down();
  await page.mouse.move(...(await toPage(me.x + 60, me.y)), { steps: 4 });
  await page.mouse.move(...(await toPage(925, 432)), { steps: 6 });
  await page.mouse.up();

  const legend = await page.evaluate((beds) => {
    const e = window.__game.engine;
    const avatars = ['mia', 'dan', 'olya', 'taras', 'ivy', 'max'];
    const peers = {};
    const legend = [];
    let k = 0;
    let n = 0;
    for (const it of e.probe().room.items) {
      const spots = [];
      for (let idx = 0; idx < 6; idx++) {
        const s = e.seatSpot(it.id, idx);
        if (!s) break;
        spots.push(s);
      }
      if (!spots.length) continue; // a desk
      n++;
      legend.push(`${n} ${it.kind}${it.flip ? ' (mirrored)' : ''}: ${spots.map((s) => `${s.x},${s.y} ${s.dir}`).join(' | ')}`);
      spots.forEach((s, idx) => {
        peers['p' + k] = { nick: String(n), avatar: avatars[k % avatars.length], x: s.x, y: s.y, dir: s.dir, pose: beds.includes(it.kind) ? 'sleep' : 'sit', item: it.id, seat: idx, status: 'idle' };
        k++;
      });
    }
    e.setRemotes(peers);
    return { legend, people: k };
  }, plan.beds);
  await page.waitForTimeout(800);
  const remotes = Object.keys((await probe()).remotes).length;
  check(`showroom ${i + 1}: every place has somebody in it`, remotes === legend.people, `${legend.people} people`);
  seated += legend.people;
  const self = (await probe()).self;
  console.log(`      own avatar at ${Math.round(self.x)},${Math.round(self.y)}`);
  for (const l of legend.legend) console.log('      ' + l);
  const box = await page.locator('.room').boundingBox();
  await page.screenshot({ path: `${dir}/seats-${i + 1}.png`, clip: { x: box.x, y: box.y, width: box.width, height: box.height } });
  console.log(`      saved ${dir}/seats-${i + 1}.png`);
  await page.close();
}
check('no script errors on the page', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${seated} people seated. ` + (failed ? `${failed} of ${results.length} CHECKS FAILED` : `ALL ${results.length} CHECKS PASSED`));
process.exit(failed ? 1 : 0);
