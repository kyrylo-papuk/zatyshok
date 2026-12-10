// Development check of the side-view editor: catalog thumbnails, selecting, repainting, turning, placing.
//   node tools/side-check.mjs [outDir]
import { chromium } from 'playwright-core';

const dir = process.argv[2] ?? 'shots/side';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: 'uk-UA' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
const state = { profile: { nick: 'Мія', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: 'day', lang: 'uk' };
await page.addInitScript((v) => !localStorage.getItem('zatyshok:v1') && localStorage.setItem('zatyshok:v1', v), JSON.stringify({ state, version: 1 }));
await page.goto('http://localhost:5173/');
await page.waitForTimeout(1500);
await page.locator('.dock .dock-btn').first().click();
await page.waitForTimeout(400);

const probe = () => page.evaluate(() => window.__game.engine.probe());
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem('zatyshok:v1')).state.room);
/** Room units -> page pixels. */
async function at(x, y) {
  const b = await page.locator('.room canvas').boundingBox();
  return { x: b.x + (x / 960) * b.width, y: b.y + (y / 480) * b.height };
}
const panel = page.locator('.panel');

for (const tab of ['Ліжка', 'Сидіння', 'Світло', 'Рослини']) {
  await panel.locator('.seg-opt', { hasText: tab }).click();
  await page.waitForTimeout(300);
  await panel.screenshot({ path: `${dir}/edit-tab-${tab}.png` });
}

// select the sofa by clicking it, then repaint it and turn it
const r0 = await room();
const sofa = r0.items.find((i) => i.kind === 'sofa_three');
const sb = (await probe()).boxes[sofa.id];
let p = await at(sb.x + sb.w / 2, sb.y + sb.h / 2);
await page.mouse.click(p.x, p.y);
await page.waitForTimeout(300);
console.log('selected', (await probe()).selected === sofa.id);
await panel.locator('.paint-row').nth(1).locator('.swatch').nth(2).click(); // mustard
await page.waitForTimeout(200);
await panel.locator('.paint-row').nth(0).locator('.swatch').nth(3).click(); // walnut
await page.waitForTimeout(300);
const r1 = await room();
console.log('sofa paint', JSON.stringify(r1.items.find((i) => i.id === sofa.id)));
await panel.screenshot({ path: `${dir}/edit-selected.png` });

// drag the sofa one row back
const from = await at(sb.x + sb.w / 2, sb.y + sb.h - 10);
const to = await at(sb.x + sb.w / 2 + 120, sb.y + sb.h - 10 - 39);
await page.mouse.move(from.x, from.y);
await page.mouse.down();
await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
await page.mouse.move(to.x, to.y, { steps: 4 });
await page.waitForTimeout(150);
console.log('ghost while dragging', JSON.stringify((await probe()).ghost));
await page.mouse.up();
await page.waitForTimeout(300);
console.log('sofa after drag', JSON.stringify((await room()).items.find((i) => i.id === sofa.id)));

// place a double bed from the catalog on the back row, right side
await panel.locator('.seg-opt', { hasText: 'Ліжка' }).click();
await page.waitForTimeout(200);
await panel.locator('.tile').nth(2).click();
await page.waitForTimeout(200);
console.log('placing', (await probe()).placing);
p = await at(640, 300);
await page.mouse.move(p.x, p.y, { steps: 3 });
await page.waitForTimeout(150);
console.log('ghost', JSON.stringify((await probe()).ghost));
await page.mouse.click(p.x, p.y);
await page.waitForTimeout(300);
const r2 = await room();
console.log('items', r1.items.length, '->', r2.items.length, 'new:', JSON.stringify(r2.items.filter((i) => !r1.items.some((o) => o.id === i.id))));

// a pendant lamp on the ceiling and a painting on the wall
await panel.locator('.seg-opt', { hasText: 'Світло' }).click();
await page.waitForTimeout(200);
const lights = await panel.locator('.tile > span:not(.sprite)').allTextContents();
const pend = lights.findIndex((t) => /Підвісн|Люстра/.test(t));
await panel.locator('.tile').nth(pend).click();
p = await at(820, 40);
await page.mouse.move(p.x, p.y, { steps: 2 });
await page.mouse.click(p.x, p.y);
await page.waitForTimeout(300);
console.log('after pendant', (await room()).items.length);

await page.locator('.room').screenshot({ path: `${dir}/edit-room-after.png` });
console.log('errors', errors.length ? errors : 'none');
await browser.close();
