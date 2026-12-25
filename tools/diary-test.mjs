// The private diary: writing, editing and deleting entries, what is stored in the browser, the password
// (the entries are stored encrypted, a reload locks the diary), saving to a file.
//   node tools/diary-test.mjs [--url=http://localhost:5173/] [--phone]
// Nothing leaves the computer: the test also checks that the diary talks to no server.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const phone = process.argv.includes('--phone');
const results = [];
const check = (name, ok, extra = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const until = async (f, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (await f().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 800 } : { width: 1280, height: 800 }, locale: 'uk-UA', hasTouch: phone, isMobile: phone, acceptDownloads: true });
const foreign = [];
let answer = true;
async function open(profile) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('[console error]', m.text()));
  page.on('request', (r) => !r.url().startsWith(new URL(base).origin) && !/^(data|blob):/.test(r.url()) && foreign.push(r.url()));
  page.on('dialog', (d) => (answer ? d.accept() : d.dismiss()));
  const state = { profile: { nick: 'Оля', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk' };
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
  await page.goto(`${base}?net=local&profile=${profile}`);
  await page.waitForSelector('.dock');
  await page.waitForTimeout(500);
  return page;
}
const openDiary = async (p) => {
  if (!(await p.locator('.panel', { hasText: 'Особистий щоденник' }).count())) await p.locator('.dock .dock-btn', { hasText: 'Щоденник' }).click();
  await p.locator('.panel', { hasText: 'Особистий щоденник' }).waitFor();
};
const closePanel = (p) => p.locator('.panel-x').click();
const raw = (p, profile) => p.evaluate((k) => localStorage.getItem(k), 'zatyshok:diary:v1:' + profile);
const saved = async (p, profile) => JSON.parse((await raw(p, profile)) ?? '{}');
const texts = (p) => p.locator('.diary-preview').allTextContents();
const area = (p) => p.locator('.diary-text');
const unlock = async (p, pass) => {
  await p.locator('.diary-unlock input').fill(pass);
  await p.locator('.diary-unlock button[type=submit]').click();
};

const FIRST = 'Сьогодні була важка контрольна, але я впоралась.';
const SECOND = 'Хочу навчитися грати на гітарі.';

// ======================================================================== writing
console.log('writing');
let a = await open('d1');
await openDiary(a);
check('the diary opens from the dock, empty at first', (await a.locator('.diary-none').count()) === 1 && (await raw(a, 'd1')) === null);
await area(a).fill(FIRST);
check('what is typed is stored by itself', await until(async () => (await saved(a, 'd1')).entries?.[0]?.text === FIRST));
check('…and shows in the list', (await texts(a)).join('|') === FIRST);
await a.locator('.diary-mood').nth(0).click();
check('a mood is kept with the entry', await until(async () => (await saved(a, 'd1')).entries?.[0]?.mood === '😊'));
const firstAt = (await saved(a, 'd1')).entries[0].at;

await a.locator('.diary-new').click();
check('“New entry” gives an empty page', (await area(a).inputValue()) === '');
await area(a).fill(SECOND);
check('a second entry comes first in the list', await until(async () => (await texts(a)).join('|') === `${SECOND}|${FIRST}`));

await a.locator('.diary-open').nth(1).click();
check('an entry opens for editing', (await area(a).inputValue()) === FIRST);
await area(a).fill(FIRST + ' Молодець я.');
check('the edit is stored in the same entry', await until(async () => {
  const e = (await saved(a, 'd1')).entries;
  return e.length === 2 && e[1].text === FIRST + ' Молодець я.' && e[1].at === firstAt && e[1].mood === '😊';
}));

// closing the panel right after the last key must not lose the text
await a.locator('.diary-new').click();
await area(a).pressSequentially('Швидка думка');
await closePanel(a);
check('text typed just before the panel is closed is not lost', await until(async () => (await saved(a, 'd1')).entries?.[0]?.text === 'Швидка думка', 2000));

await openDiary(a);
await a.locator('.diary-mood').nth(3).click();
await closePanel(a);
await a.waitForTimeout(500);
check('an entry left without a word is not kept', (await saved(a, 'd1')).entries.length === 3);

await openDiary(a);
answer = false;
await a.locator('.diary-del').nth(0).click();
await a.waitForTimeout(300);
check('deleting asks first: “no” keeps the entry', (await texts(a)).length === 3);
answer = true;
await a.locator('.diary-del').nth(0).click();
check('…“yes” deletes it', await until(async () => (await texts(a)).length === 2 && (await saved(a, 'd1')).entries.length === 2));

await a.reload();
await a.waitForSelector('.dock');
await openDiary(a);
check('after a reload the entries are still there', (await texts(a)).join('|') === `${SECOND}|${FIRST} Молодець я.`);

const b = await open('d2');
await openDiary(b);
check('another profile in the same browser has its own empty diary', (await b.locator('.diary-none').count()) === 1 && (await raw(b, 'd2')) === null);
await b.close();

if (phone) {
  const fits = await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll('.diary-text, .diary-entry, .diary-moods')].every((e) => e.getBoundingClientRect().right <= window.innerWidth));
  check('phone: the diary fits the screen', fits);
}

// ======================================================================== saving to a file
console.log('file');
const [download] = await Promise.all([a.waitForEvent('download'), a.locator('.diary-file').click()]);
const fileText = readFileSync(await download.path(), 'utf8');
check('“Save to a file” gives a text file with every entry', download.suggestedFilename() === 'zatyshok-shchodennyk.txt' && fileText.includes(SECOND) && fileText.includes(FIRST) && fileText.startsWith('Мій щоденник'), download.suggestedFilename());

// ======================================================================== the password
console.log('password');
check('without a password the note says who could open the diary', (await a.locator('.diary-state').innerText()).includes('Без пароля'));
await a.locator('.diary-set').click();
await a.locator('.diary-pass-next').fill('abc');
await a.locator('.diary-pass-again').fill('abc');
await a.locator('.diary-pass button[type=submit]').click();
check('a password that is too short is refused', (await a.locator('.diary-note.is-bad').innerText()).includes('4 символи'));
await a.locator('.diary-pass-next').fill('sova-2026');
await a.locator('.diary-pass-again').fill('sova-2027');
await a.locator('.diary-pass button[type=submit]').click();
check('two different passwords are refused', (await a.locator('.diary-note.is-bad').innerText()).includes('не збігаються'));
check('…with a warning that a forgotten password cannot be restored', (await a.locator('.diary-warn').innerText()).includes('відновити записи не вдасться'));
await a.locator('.diary-pass-again').fill('sova-2026');
await a.locator('.diary-pass button[type=submit]').click();
check('the password is set', await until(async () => (await a.locator('.diary-lock').count()) === 1));
let sealed = await saved(a, 'd1');
let text = (await raw(a, 'd1')) ?? '';
check('the stored diary is encrypted: no entry can be read in the browser storage', !!sealed.salt && !!sealed.iv && !!sealed.data && !sealed.entries && !text.includes('гітар') && !text.includes('контрольна') && !text.includes('sova'), text.slice(0, 60));
check('the open diary still shows the entries', (await texts(a)).length === 2);

await area(a).fill('Таємна думка');
check('a new entry is stored encrypted too, with a fresh IV', await until(async () => {
  const s = await saved(a, 'd1');
  return s.iv !== sealed.iv && s.salt === sealed.salt && s.data !== sealed.data && !(await raw(a, 'd1')).includes('Таємна');
}));

await a.reload();
await a.waitForSelector('.dock');
await openDiary(a);
check('after a reload the diary is locked and shows nothing', (await a.locator('.diary-unlock').count()) === 1 && (await texts(a)).length === 0 && !(await a.locator('.panel').innerText()).includes('гітар'));
await unlock(a, 'sova-2020');
check('a locked diary offers a way out for a forgotten password', (await a.locator('.diary-forgot').count()) === 1);
check('a wrong password is refused calmly', await until(async () => (await a.locator('.diary-note.is-bad').innerText()).includes('не підходить')) && (await texts(a)).length === 0);
await unlock(a, 'sova-2026');
check('the right password opens the entries', await until(async () => (await texts(a)).join('|') === `Таємна думка|${SECOND}|${FIRST} Молодець я.`));

await a.locator('.diary-lock').click();
check('“Lock” closes the diary at once', await until(async () => (await a.locator('.diary-unlock').count()) === 1 && (await texts(a)).length === 0));
await unlock(a, 'sova-2026');
await a.locator('.diary-change').waitFor();

await a.locator('.diary-change').click();
await a.locator('.diary-pass-current').fill('wrong-one');
await a.locator('.diary-pass-next').fill('kit-murkit');
await a.locator('.diary-pass-again').fill('kit-murkit');
await a.locator('.diary-pass button[type=submit]').click();
check('changing the password needs the current one', await until(async () => (await a.locator('.diary-note.is-bad').innerText()).includes('не підходить')));
sealed = await saved(a, 'd1');
await a.locator('.diary-pass-current').fill('sova-2026');
await a.locator('.diary-pass button[type=submit]').click();
check('the password is changed (a new salt)', await until(async () => (await a.locator('.diary-pass').count()) === 0 && (await saved(a, 'd1')).salt !== sealed.salt));
await a.reload();
await a.waitForSelector('.dock');
await openDiary(a);
await unlock(a, 'sova-2026');
check('the old password no longer opens the diary', await until(async () => (await a.locator('.diary-note.is-bad').count()) === 1) && (await texts(a)).length === 0);
await unlock(a, 'kit-murkit');
check('the new one does', await until(async () => (await texts(a)).length === 3));

await a.locator('.diary-unset').click();
await a.locator('.diary-pass-current').fill('kit-murkit');
await a.locator('.diary-pass button[type=submit]').click();
check('the password is removed: the diary is stored as before', await until(async () => (await saved(a, 'd1')).entries?.length === 3 && (await a.locator('.diary-set').count()) === 1));
await a.reload();
await a.waitForSelector('.dock');
await openDiary(a);
check('…and opens without a password after a reload', (await texts(a)).length === 3);

// a forgotten password: the locked entries go, a new diary begins
await a.locator('.diary-set').click();
await a.locator('.diary-pass-next').fill('zabudu-1');
await a.locator('.diary-pass-again').fill('zabudu-1');
await a.locator('.diary-pass button[type=submit]').click();
await until(async () => (await a.locator('.diary-lock').count()) === 1);
await a.locator('.diary-lock').click();
await a.locator('.diary-forgot').waitFor();
answer = false;
await a.locator('.diary-forgot').click();
check('“I do not remember the password” asks before erasing', (await a.locator('.diary-forgot').count()) === 1 && !!(await saved(a, 'd1')).data);
answer = true;
await a.locator('.diary-forgot').click();
check('…and then starts an empty, unlocked diary', await until(async () => (await a.locator('.diary-forgot').count()) === 0 && (await texts(a)).length === 0 && (await raw(a, 'd1')) === null));

check('the diary talked to no server', foreign.length === 0, foreign.slice(0, 3).join(' '));

console.log(results.every(Boolean) ? `ALL ${results.length} CHECKS PASSED` : `${results.filter((x) => !x).length} of ${results.length} CHECKS FAILED`);
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
