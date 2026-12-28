// Two people in one room, end to end.
//   node tools/duo-test.mjs            same-browser channel (?net=local), fast and offline
//   node tools/duo-test.mjs --real     the real peer-to-peer network (two separate browser profiles)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const real = process.argv.includes('--real');
const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const q = (profile) => (real ? `?profile=${profile}` : `?net=local&profile=${profile}`);
const seed = (profile, nick, avatar) => [
  'zatyshok:v1:' + profile,
  JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk' }, version: 1 }),
];
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(ok ? '  ok  ' : '  FAIL', name, extra);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
const ctxB = real ? await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' }) : ctxA;
await ctxA.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
const a = await ctxA.newPage();
const b = await ctxB.newPage();
for (const [p, tag] of [[a, 'A'], [b, 'B']]) {
  p.on('pageerror', (e) => console.log(`[${tag} pageerror]`, e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket/.test(m.text()) && console.log(`[${tag} error]`, m.text().slice(0, 200)));
}
await a.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed('a', 'Оля', 'olya'));
await b.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed('b', 'Тарас', 'taras'));

// --- A opens the room
await a.goto(base + q('a'));
await a.waitForTimeout(1200);
await a.locator('.dock .dock-btn').nth(7).click();
await a.getByRole('radio', { name: 'Кімната', exact: true }).click();
await a.getByRole('button', { name: 'Відкрити кімнату для друзів' }).click();
const linkInput = a.locator('#invite-link');
await linkInput.waitFor({ timeout: real ? 60000 : 5000 });
const link = await linkInput.inputValue();
const code = decodeURIComponent(link.split('#/r/')[1]);
check('owner gets an invite link', link.includes('#/r/') && code.length >= 6, code.slice(0, 40));

// --- B follows the link
const t0 = Date.now();
await b.goto(base + q('b') + '#/r/' + encodeURIComponent(code));
await b.locator('.top-btn.is-home').waitFor({ timeout: real ? 90000 : 8000 });
check('guest enters the room', true, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
await b.waitForTimeout(real ? 4000 : 1200);
const tags = async (p) => p.locator('.who .who-nick').allTextContents();
check('guest sees the owner', (await tags(b)).includes('Оля'), JSON.stringify(await tags(b)));
check('owner sees the guest', (await tags(a)).includes('Тарас'), JSON.stringify(await tags(a)));
const roomSig = (p) => p.evaluate(() => {
  const r = window.__game.engine.probe().room;
  return `${r.wall}/${r.floor}/${r.items.map((i) => `${i.kind}@${i.x},${i.y}`).sort().join(' ')}`;
});
check('guest got the owner\'s room', (await roomSig(b)) === (await roomSig(a)), `${(await roomSig(b)).split(' ').length} items`);
check('guest cannot edit', await b.locator('.dock .dock-btn').nth(0).isDisabled());

// --- chat both ways; friends write freely (the safe chat is a switch, see chat-test)
const say = async (p, text) => {
  if (!(await p.locator('.chat-form input').count())) await p.locator('.chat-fab').click();
  await p.locator('.chat-form input').fill(text);
  await p.locator('.chat-form input').press('Enter');
};
await say(b, 'Привіт! Повчимось разом?');
await a.waitForTimeout(real ? 1500 : 500);
await say(a, 'Так! Мій номер 093 123 45 67, пиши на www.example.com');
await b.waitForTimeout(real ? 1500 : 500);
if (!(await a.locator('.chat-log').count())) await a.locator('.chat-fab').click();
const logA = await a.locator('.chat-log').innerText();
const logB = await b.locator('.chat-log').innerText();
check('owner reads the guest\'s message', logA.includes('Повчимось разом'));
check('guest reads the owner\'s message', logB.includes('Так!'));
check('the phone number and the link are hidden on the way', !logB.includes('093 123') && !logB.includes('example.com') && logB.includes('•••'), logB.split('\n').slice(-2).join(' | '));
check('speech bubble shows over the avatar', (await a.locator('.who-say').allTextContents()).some((t) => t.includes('Повчимось')));

// --- the guest sits down; the owner sees it
await b.evaluate(() => window.__game.engine.goSit(true));
await b.waitForTimeout(6000);
const guestOnA = await a.evaluate(() => Object.values(window.__game.engine.probe().remotes).map((r) => r.pose + ':' + r.status));
check('owner sees the guest studying', guestOnA.some((s) => s === 'sit:study'), JSON.stringify(guestOnA));

// --- the owner changes the room; the guest sees it
const before = await b.evaluate(() => window.__game.engine.probe().room.wall);
await a.locator('.dock .dock-btn').nth(0).click();
await a.getByRole('radio', { name: 'Стіни й підлога' }).click();
await a.locator('.swatch').nth(1).click();
await b.waitForTimeout(real ? 2500 : 800);
const after = await b.evaluate(() => window.__game.engine.probe().room.wall);
check('room changes reach the guest', before !== after, `${before} -> ${after}`);

mkdirSync('shots/test', { recursive: true });
await a.screenshot({ path: `shots/test/duo-${real ? 'real' : 'local'}-owner.png` });
await b.screenshot({ path: `shots/test/duo-${real ? 'real' : 'local'}-guest.png` });

// --- the owner asks the guest to leave
await a.locator('.dock .dock-btn').nth(7).click();
await a.getByRole('button', { name: 'Попросити вийти' }).first().click();
await b.locator('.top-btn.is-home').waitFor({ state: 'detached', timeout: real ? 30000 : 5000 }).catch(() => {});
check('removed guest is back home', (await b.locator('.top-btn.is-home').count()) === 0 && !(await b.evaluate(() => location.hash)).includes('/r/'));
// (the news that the guest left can take a moment longer when several tests run at once)
const gone = await a
  .waitForFunction(() => ![...document.querySelectorAll('.who .who-nick')].some((el) => el.textContent === 'Тарас'), null, { timeout: real ? 15000 : 5000 })
  .then(() => true)
  .catch(() => false);
check('owner no longer sees the guest', gone, JSON.stringify(await tags(a)));

console.log(results.every(Boolean) ? `ALL ${results.length} CHECKS PASSED` : `${results.filter((r) => !r).length} of ${results.length} CHECKS FAILED`);
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
