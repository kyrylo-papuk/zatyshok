// Interest clubs, end to end, with two people in one browser (?net=local: same-browser channel, offline).
//   node tools/club-test.mjs [--url=http://localhost:5173/]
// Anya picks interests and starts a club; Bohdan opens the club link; both see each other online with their
// interests; Anya invites the club to her room; Bohdan visits her from the club; Anya leaves the club.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const out = 'shots/test';
mkdirSync(out, { recursive: true });
const run = Date.now();
const q = (p) => `?net=local&profile=club-${p}-${run}`;
const seed = (p, nick, avatar, interests) => [
  `zatyshok:v1:club-${p}-${run}`,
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
const a = await ctx.newPage();
const b = await ctx.newPage();
for (const [p, tag] of [[a, 'A'], [b, 'B']]) {
  p.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
}
await a.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed('a', 'Аня', 'mia', ['art', 'music']));
await b.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed('b', 'Богдан', 'dan', ['art', 'games']));
// reads the app's own state through the test handle (an import() here could load a second copy of the store)
const live = (p, f) => p.evaluate((src) => {
  const { app, live } = window.__stores;
  return new Function('live', 'app', `return (${src})`)(live.getState(), app.getState());
}, f);

// ---- Anya: the clubs tab, her interests, a new club
await a.goto(base + q('a'));
await a.waitForSelector('.dock');
// clubs are kept out of the release: they are there only in a build made with VITE_CLUBS=1
if (!(await a.evaluate(() => window.__places.clubs))) {
  const hasTab = await a.locator('.dock .dock-btn').nth(7).click().then(() => a.getByRole('radio', { name: 'Клуби', exact: true }).count());
  console.log(hasTab ? '  FAIL the clubs tab shows although clubs are off' : 'SKIP: clubs are not in this build (VITE_CLUBS=1 brings them back); no clubs tab is shown');
  await browser.close();
  process.exit(hasTab ? 1 : 0);
}
await a.locator('.dock .dock-btn').nth(7).click();
await a.getByRole('radio', { name: 'Клуби', exact: true }).click();
const onChips = await a.locator('.interest.on').count();
check('her saved interests are shown', onChips === 2 && (await a.locator('.interest').count()) === 2, `${onChips} ticked`);
await a.getByRole('button', { name: 'Змінити' }).click();
check('"change" shows them all', (await a.locator('.interest').count()) === 20);
await a.getByRole('button', { name: /Книжки/ }).click();
await a.getByRole('button', { name: 'Готово' }).click();
const mine = await live(a, 'app.profile.interests');
check('ticking one more adds it', JSON.stringify(mine) === '["art","music","books"]', JSON.stringify(mine));
await a.locator('#club-interest').selectOption('art');
await a.getByPlaceholder('Назва (можна не писати)').fill('Малюємо разом');
await a.getByRole('button', { name: 'Створити', exact: true }).click();
const club = await live(a, 'app.clubs[0]');
check('a club is started', club?.interest === 'art' && club?.name === 'Малюємо разом', JSON.stringify(club));
await a.getByRole('button', { name: 'Посилання на клуб' }).click();
const link = await a.evaluate(() => navigator.clipboard.readText());
check('its link is copied', link.includes('#/c/' + club?.code + '/art/'), link.split('#')[1]);

// ---- Bohdan opens the link
await b.goto(base + q('b') + '#' + link.split('#')[1]);
await b.waitForSelector('.dock');
check('the link adds the club', await until(async () => (await live(b, 'app.clubs.length')) === 1));
check('…and opens the clubs tab', await b.locator('.club-member, .side').first().isVisible().catch(() => false) && (await live(b, 'live.friendsTab')) === 'clubs');
check('the link is taken off the address bar', !(await b.evaluate(() => location.hash)));
const seen = await until(async () => {
  const pa = await live(a, `Object.values(live.clubPeople['${club.code}'] ?? {}).map((m) => m.nick)`);
  const pb = await live(b, `Object.values(live.clubPeople['${club.code}'] ?? {}).map((m) => m.nick)`);
  return pa.includes('Богдан') && pb.includes('Аня');
});
check('both see each other online in the club', seen);
const bSeesA = await live(b, `Object.values(live.clubPeople['${club.code}'])[0]`);
check('with nickname, character and interests', bSeesA?.avatar === 'mia' && bSeesA?.interests.join() === 'art,music,books', JSON.stringify(bSeesA));
check('the room is not offered before she invites', bSeesA?.room === '');
await b.locator('.club-member').first().waitFor({ timeout: 4000 });
check('Bohdan sees Anya in the list', (await b.locator('.club-member').first().textContent()).includes('Аня'));
check('the shared interest is marked', (await b.locator('.club-member .interest-dot.is-shared').count()) === 1);
await b.screenshot({ path: `${out}/club-1-member.png` });

// ---- Anya invites the club to her room
await a.getByRole('button', { name: 'Покликати клуб до себе' }).click();
check('her room opens', await until(async () => (await live(a, 'live.net.status')) === 'open' && (await live(a, 'live.net.role')) === 'host'));
check('the club sees her room is open', await until(async () => !!(await live(b, `Object.values(live.clubPeople['${club.code}'])[0]?.room`))));
await b.getByRole('button', { name: 'У гості' }).waitFor({ timeout: 4000 });
await b.getByRole('button', { name: 'У гості' }).click();
check('Bohdan visits Anya from the club', await until(async () => (await live(b, 'live.net.role')) === 'guest' && !!(await live(b, 'live.guestRoom'))));
const peersA = await until(async () => (await live(a, 'Object.values(live.peers).map((p) => p.nick)')).includes('Богдан'));
check('Anya has him in her room', peersA);
const hisLikes = await live(a, 'Object.values(live.peers)[0]?.interests');
check('…and sees his interests there', JSON.stringify(hisLikes) === '["art","games"]', JSON.stringify(hisLikes));
await b.waitForTimeout(600);
await b.screenshot({ path: `${out}/club-2-visit.png` });

// ---- the invitation ends with the room; leaving the club
await a.getByRole('radio', { name: 'Кімната', exact: true }).click();
await a.getByRole('button', { name: 'Зачинити кімнату' }).click();
await a.getByRole('radio', { name: 'Клуби', exact: true }).click();
check('closing the room takes it off the club', await until(async () => !(await live(b, `Object.values(live.clubPeople['${club.code}'])[0]?.room`))));
await a.getByRole('button', { name: 'Вийти з клубу' }).click();
check('when she leaves the club, Bohdan no longer sees her', await until(async () => Object.keys(await live(b, `live.clubPeople['${club.code}'] ?? {}`)).length === 0));

// ---- a broken link
await b.evaluate(() => (location.hash = '#/c/zz'));
await b.waitForTimeout(400);
check('a broken club link adds nothing', (await live(b, 'app.clubs.length')) === 1);
check('no script errors', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} OF ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
