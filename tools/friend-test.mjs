// Friends by link, end to end, with three people in one browser (?net=local: same-browser channel, offline).
//   node tools/friend-test.mjs [--url=http://localhost:5173/]
// Anya makes a friend link; Bohdan opens it and they become friends; Anya opens her room and Bohdan visits
// her from the friends list; Vira gets hold of the same link but cannot use it; the friendship survives a
// reload; Anya removes Bohdan and her room moves to a new code.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const out = 'shots/test';
mkdirSync(out, { recursive: true });
const run = Date.now();
const q = (p) => `?net=local&profile=friend-${p}-${run}`;
const seed = (p, nick, avatar, interests) => [
  `zatyshok:v1:friend-${p}-${run}`,
  JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true, interests }, lightMode: 'evening', lang: 'uk' }, version: 2 }),
];
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(ok ? '  ok  ' : '  FAIL', name, extra);
};
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'uk-UA' });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
const errors = [];
const toasts = { A: [], B: [], C: [] };
const pages = {};
for (const [tag, p, nick, avatar, likes] of [
  ['A', 'a', 'Аня', 'mia', ['art', 'music']],
  ['B', 'b', 'Богдан', 'dan', ['art', 'games']],
  ['C', 'c', 'Віра', 'mia', ['books']],
]) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed(p, nick, avatar, likes));
  // every toast the page shows, for the checks below
  await page.exposeFunction('__toast', (text) => toasts[tag].push(text));
  await page.addInitScript(() => {
    const hook = () => {
      const s = window.__stores;
      if (!s) return setTimeout(hook, 50);
      s.live.subscribe((n, o) => n.toast && n.toast !== o.toast && window.__toast(n.toast.text));
    };
    hook();
  });
  pages[tag] = page;
}
const { A: a, B: b, C: c } = pages;
// reads the app's own state through the test handle (an import() here could load a second copy of the store)
const live = (p, f) => p.evaluate((src) => {
  const { app, live } = window.__stores;
  return new Function('live', 'app', `return (${src})`)(live.getState(), app.getState());
}, f);
const toasted = (tag, re) => until(async () => toasts[tag].some((t) => re.test(t)));

// ---- Anya makes a friend link
await a.goto(base + q('a'));
await a.waitForSelector('.dock');
await a.locator('.dock .dock-btn').nth(7).click();
check('the friends tab opens first', (await a.getByRole('radio', { name: 'Друзі', exact: true }).getAttribute('aria-checked')) === 'true');
await a.getByRole('button', { name: 'Створити посилання' }).click();
const inv = await live(a, 'app.friends[0]');
check('a one-time invite waits on her list', inv?.mine === true && inv?.peer === null, JSON.stringify(inv));
const link = await a.evaluate(() => navigator.clipboard.readText());
check('its link is copied, with her nickname', link.includes('#/f/' + inv?.code + '/') && decodeURIComponent(link).endsWith('/Аня'), link.split('#')[1]);
check('the link stays on show', (await a.locator('#friend-link').inputValue()) === link);

// ---- Bohdan opens it
await b.goto(base + q('b') + '#' + link.split('#')[1]);
await b.waitForSelector('.dock');
check('the link adds Anya to his list', await until(async () => (await live(b, 'app.friends.length')) === 1));
check('the link is taken off the address bar', !(await b.evaluate(() => location.hash)));
const paired = await until(async () => {
  const fa = await live(a, 'app.friends[0]');
  const fb = await live(b, 'app.friends[0]');
  return !!fa?.peer && !!fb?.peer;
});
check('they become friends once both are online', paired);
const fa = await live(a, 'app.friends[0]');
const fb = await live(b, 'app.friends[0]');
check('Anya’s list shows Bohdan with his character', fa?.nick === 'Богдан' && fa?.avatar === 'dan', JSON.stringify(fa));
check('Bohdan’s list shows Anya with hers', fb?.nick === 'Аня' && fb?.avatar === 'mia' && fb?.mine === false, JSON.stringify(fb));
check('Anya is told', await toasted('A', /Богдан тепер у твоїх друзях/));
check('both see each other online', await until(async () => !!(await live(a, `live.friendsOnline['${inv.code}']`)) && !!(await live(b, `live.friendsOnline['${inv.code}']`))));
const bSeesA = await live(b, `live.friendsOnline['${inv.code}']`);
check('with interests and what they are doing, but no room yet', bSeesA?.interests.join() === 'art,music' && bSeesA?.status && bSeesA?.room === '', JSON.stringify(bSeesA));
await a.waitForTimeout(300);
check('the invite link is gone from her card', (await a.locator('#friend-link').count()) === 0);

// ---- Anya opens her room; Bohdan visits from the friends list
await a.getByRole('button', { name: 'Відчинити кімнату' }).click();
check('her room opens', await until(async () => (await live(a, 'live.net.status')) === 'open'));
const roomA = await live(a, 'live.net.code');
check('Bohdan gets her room, and only that', await until(async () => (await live(b, `live.friendsOnline['${inv.code}']?.room`)) === roomA));
check('…and is told it is open', await toasted('B', /Аня відчиняє кімнату/));
// the link already opened his friends panel
check('his friends panel is open', (await live(b, 'live.panel')) === 'friends');
await b.getByRole('button', { name: 'У гості' }).click();
check('Bohdan visits Anya', await until(async () => (await live(b, 'live.net.role')) === 'guest' && (await live(b, 'live.net.code')) === roomA));
check('Anya has him in her room', await until(async () => (await live(a, 'Object.values(live.peers).map((p) => p.nick)')).includes('Богдан')));
await b.waitForTimeout(500);
await b.getByRole('radio', { name: 'Друзі', exact: true }).click();
await b.waitForTimeout(300);
await b.screenshot({ path: `${out}/friend-1-visit.png` });

// ---- Vira got hold of the same link
await c.goto(base + q('c') + '#' + link.split('#')[1]);
await c.waitForSelector('.dock');
check('a used link is turned down for anyone else', await toasted('C', /вже використали/));
check('…and leaves nothing on her list', await until(async () => (await live(c, 'app.friends.length')) === 0));
check('she never learns the room', !(await live(c, `live.friendsOnline['${inv.code}']`)));
check('Anya’s friend is still Bohdan', (await live(a, 'app.friends.map((f) => f.nick).join()')) === 'Богдан');

// ---- the friendship is kept: a reload
await b.getByRole('radio', { name: 'Кімната', exact: true }).click();
await b.getByRole('button', { name: 'Піти додому' }).click();
await b.reload();
await b.waitForSelector('.dock');
check('after a reload Bohdan still has Anya', (await live(b, 'app.friends[0]?.nick')) === 'Аня');
check('…and sees her online again, room and all', await until(async () => (await live(b, `live.friendsOnline['${inv.code}']?.room`)) === roomA));

// ---- Anya removes Bohdan
await a.locator('.panel').getByRole('radio', { name: 'Друзі', exact: true }).click();
await a.getByRole('button', { name: 'Прибрати з друзів' }).click();
check('he is off her list', await until(async () => (await live(a, 'app.friends.length')) === 0));
check('her room moves to a new code', await until(async () => (await live(a, 'live.net.status')) === 'open' && (await live(a, 'live.net.code')) !== roomA));
check('Bohdan no longer sees her', await until(async () => !(await live(b, `live.friendsOnline['${inv.code}']`))));

// ---- odd links
await a.evaluate(() => (location.hash = '#/f/zz'));
await a.waitForTimeout(300);
check('a broken friend link adds nothing', (await live(a, 'app.friends.length')) === 0);
await a.getByRole('button', { name: 'Створити посилання' }).click();
const own = await a.evaluate(() => navigator.clipboard.readText());
await a.evaluate((h) => (location.hash = h), '#' + own.split('#')[1]);
check('opening one’s own link only says so', (await toasted('A', /твоє власне запрошення/)) && (await live(a, 'app.friends.length')) === 1);
check('no script errors', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} OF ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
