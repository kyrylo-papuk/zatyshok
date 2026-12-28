// First visit: the welcome screen, on a computer and on a phone, and the most common real path —
// a student whose very first contact with the app is an invite link from a friend.
//   node tools/firstrun-test.mjs [--url=http://localhost:5173/]
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const run = Date.now();
const browser = await chromium.launch({ channel: 'msedge', headless: true });

// ---------------------------------------------------------------- computer, plain first visit
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto(`${base}?net=local&profile=first-${run}`);
await p.waitForSelector('.welcome-card');
check('first visit shows the welcome screen, not the room', (await p.locator('.dock').count()) === 0);
check('cannot enter without a nickname', await p.getByRole('button', { name: 'Зайти в кімнату' }).isDisabled());
await p.screenshot({ path: 'shots/first-1-welcome.png' });
await p.locator('#nick').fill('Сонечко');
await p.locator('.avatar-opt').nth(2).click();
await p.getByRole('radio', { name: '11–13' }).click();
await p.getByRole('button', { name: 'Зайти в кімнату' }).click();
await p.waitForSelector('.dock');
await p.waitForTimeout(1200);
check('after the welcome screen the room opens with the chosen nickname', (await p.locator('.who .who-nick').allTextContents()).includes('Сонечко'));
check('the movement hint is shown at first', (await p.locator('.hint').count()) === 1);
await p.screenshot({ path: 'shots/first-2-room.png' });
await p.reload();
await p.waitForSelector('.dock');
check('second visit goes straight to the room', (await p.locator('.welcome-card').count()) === 0);

// the owner opens the room for the invite test below
await p.locator('.dock .dock-btn').nth(7).click();
await p.getByRole('radio', { name: 'Кімната', exact: true }).click();
await p.getByRole('button', { name: 'Відкрити кімнату для друзів' }).click();
await p.locator('#invite-link').waitFor({ timeout: 8000 });
const link = await p.locator('#invite-link').inputValue();
const hash = '#/r/' + link.split('#/r/')[1];
check('invite link points at this site', link.startsWith(base), link.slice(0, 60));

// ---------------------------------------------------------------- a friend's first contact is the invite link
const g = await ctx.newPage();
g.on('pageerror', (e) => console.log('[guest pageerror]', e.message));
await g.goto(`${base}?net=local&profile=guest-${run}${hash}`);
await g.waitForSelector('.welcome-card');
check('invited newcomer sees the welcome screen with the invite text', (await g.locator('.welcome-card').innerText()).includes('Тебе запросили в гості'));
await g.locator('#nick').fill('Гість');
await g.getByRole('button', { name: 'Зайти в кімнату' }).click();
await g.locator('.top-btn.is-home').waitFor({ timeout: 10000 }).catch(() => {});
check('…and lands in the friend’s room right after it', (await g.locator('.top-btn.is-home').count()) === 1 && /У гостях/.test(await g.locator('.brand').innerText()), await g.locator('.brand').innerText());
await g.waitForTimeout(800);
check('owner sees the newcomer', (await p.locator('.who .who-nick').allTextContents()).includes('Гість'));
await g.screenshot({ path: 'shots/first-3-invited.png' });
await g.getByRole('button', { name: 'Додому' }).click();
await g.waitForTimeout(800);
check('"Home" brings the newcomer to their own new room', (await g.locator('.top-btn.is-home').count()) === 0 && (await g.locator('.brand').innerText()).trim() === 'Затишок' && (await g.locator('.dock').count()) === 1);
await ctx.close();

// ---------------------------------------------------------------- phones: the welcome card must be usable
for (const [w, h] of [[390, 844], [360, 640]]) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'uk-UA' });
  const m = await c.newPage();
  await m.goto(`${base}?net=local&profile=firstm-${w}-${run}`);
  await m.waitForSelector('.welcome-card');
  const card = await m.locator('.welcome-card').boundingBox();
  check(`${w}×${h}: welcome card fits the width`, card.x >= 0 && card.x + card.width <= w + 0.5, `x ${card.x.toFixed(0)}…${(card.x + card.width).toFixed(0)}`);
  await m.screenshot({ path: `shots/first-phone-${w}.png` });
  await m.locator('#nick').fill('Зірка');
  const btn = m.getByRole('button', { name: 'Зайти в кімнату' });
  await btn.scrollIntoViewIfNeeded();
  const bb = await btn.boundingBox();
  check(`${w}×${h}: the Enter button can be reached`, bb.y >= 0 && bb.y + bb.height <= h + 0.5, `y ${bb.y.toFixed(0)}…${(bb.y + bb.height).toFixed(0)} of ${h}`);
  await btn.tap();
  await m.waitForSelector('.dock');
  await m.waitForTimeout(900);
  // a phone shows the side-view room at full height, wider than the screen, in a frame that scrolls sideways
  const room = await m.locator('.room canvas').first().boundingBox();
  const view = await m.locator('.room-scroll').boundingBox();
  const dock = await m.locator('.dock').boundingBox();
  const pageFits = await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check(
    `${w}×${h}: room and all buttons fit on screen`,
    pageFits && view.x >= 0 && view.x + view.width <= w + 0.5 && dock.y + dock.height <= h + 0.5 && room.y + room.height <= dock.y + 1,
    `room ${room.width.toFixed(0)}×${room.height.toFixed(0)} in a ${view.width.toFixed(0)} px frame, dock bottom ${(dock.y + dock.height).toFixed(0)}`,
  );
  await m.screenshot({ path: `shots/first-phone-${w}-room.png` });
  await c.close();
}

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
