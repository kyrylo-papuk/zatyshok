// Which servers does the app talk to? Before a room is opened it must be only its own site.
//   node tools/requests-check.mjs [--url=http://localhost:5173/]
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const own = new URL(base).origin;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
const page = await ctx.newPage();
const outside = new Set();
const note = (url) => {
  if (url.startsWith('data:') || url.startsWith('blob:')) return;
  const o = new URL(url).origin;
  if (o !== own) outside.add(o);
};
page.on('request', (r) => note(r.url()));
page.on('websocket', (ws) => note(ws.url().replace(/^ws/, 'http')));

const profile = 'req' + Date.now();
const state = { profile: { nick: 'Оля', avatar: 'olya', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk' };
await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
await page.goto(`${base}?profile=${profile}`);
await page.waitForSelector('.dock');
for (let i = 0; i < 9; i++) {
  await page.locator('.dock .dock-btn').nth(i).click();
  await page.waitForTimeout(250);
}
await page.locator('.dock .dock-btn').nth(2).click(); // music
await page.locator('.panel button').first().click().catch(() => {});
await page.waitForTimeout(1500);
const before = [...outside];
console.log(before.length ? 'FAIL  outside servers contacted before a room was opened: ' + before.join(', ') : 'ok    using the app alone contacts no server except its own site');

await page.locator('.dock .dock-btn').nth(7).click();
await page.getByRole('radio', { name: 'Кімната', exact: true }).click();
await page.getByRole('button', { name: 'Відкрити кімнату для друзів' }).click();
await page.locator('#invite-link').waitFor({ timeout: 60000 }).catch(() => {});
await page.waitForTimeout(4000);
const relays = [...outside].filter((o) => !before.includes(o));
console.log(`info  opening a room for friends contacts ${relays.length} connection servers:`);
for (const r of relays) console.log('        ' + r.replace(/^http/, 'ws'));
await browser.close();
process.exit(before.length ? 1 : 0);
