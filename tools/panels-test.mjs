// Scenario test for the content panels (schedule, sleep, calm, help, week) and the focus timer.
//   node tools/panels-test.mjs [--slow]      --slow also waits through one whole breathing exercise (~66 s)
// Needs the dev server on http://localhost:5173/.
import { chromium } from 'playwright-core';

const slow = process.argv.includes('--slow');
const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });

async function open(profile, { clock = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('[console error]', m.text()));
  const state = { profile: { nick: 'Оля', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk' };
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
  if (clock) await page.clock.install();
  await page.goto(`${base}?profile=${profile}`);
  await page.waitForSelector('.dock');
  await page.waitForTimeout(600);
  return page;
}
const dock = (page, i) => page.locator('.dock .dock-btn').nth(i).click();
const pad = (n) => String(n).padStart(2, '0');
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// ---------------------------------------------------------------- schedule
const page = await open('ptest' + Date.now());
await dock(page, 3);
await page.getByRole('button', { name: 'Додати урок' }).click();
const now = new Date();
const from = new Date(now.getTime() - 10 * 60_000);
const to = new Date(now.getTime() + 30 * 60_000);
const sameDay = from.getDate() === now.getDate() && to.getDate() === now.getDate();
await page.getByLabel('Назва уроку').fill('Алгебра');
await page.getByLabel('Початок').fill(sameDay ? hm(from) : '00:01');
await page.getByLabel('Кінець').fill(sameDay ? hm(to) : '23:58');
await page.getByLabel(/Посилання на урок/).fill('meet.google.com/abc-defg-hij');
await page.getByRole('button', { name: 'Зберегти', exact: true }).click();
await page.waitForTimeout(300);
check('schedule: lesson is listed', (await page.locator('.lesson').count()) === 1);
check('schedule: the running lesson is marked "now"', (await page.locator('.lesson.is-now').count()) === 1);
const join = page.locator('.lesson a', { hasText: 'Зайти' });
check('schedule: link got https:// and a Join button', (await join.getAttribute('href')) === 'https://meet.google.com/abc-defg-hij');
const chip = page.locator('.top .chip.is-now');
check('top bar: lesson chip shows the running lesson', (await chip.count()) === 1 && (await chip.innerText()).includes('Алгебра'), (await chip.count()) ? await chip.innerText() : 'no chip');

await page.getByRole('button', { name: 'Додати урок' }).click();
await page.getByLabel('Назва уроку').fill('Щось');
await page.getByLabel(/Посилання на урок/).fill('javascript:alert(1)');
await page.getByRole('button', { name: 'Зберегти', exact: true }).click();
check('schedule: a javascript: link is refused', (await page.locator('.err').count()) === 1 && (await page.locator('.lesson').count()) === 1);
await page.getByLabel(/Посилання на урок/).fill('');
await page.getByRole('button', { name: 'Зберегти', exact: true }).click();
await page.waitForTimeout(200);
check('schedule: empty link is allowed', (await page.locator('.lesson').count()) === 2);

await page.getByRole('button', { name: 'Додати урок' }).click();
await page.getByLabel('Назва уроку').fill('Історія');
const toggles = page.locator('.day-toggle:not([disabled])');
await toggles.nth(0).click();
await toggles.nth(1).click();
await page.getByRole('button', { name: 'Зберегти', exact: true }).click();
await page.waitForTimeout(200);
check('schedule: repeat on other days adds three lessons', (await page.locator('.toast').innerText().catch(() => '')).includes('3'), await page.locator('.toast').innerText().catch(() => 'no toast'));
await page.locator('.lesson .icon-btn[aria-label^="Видалити"]').nth(1).click();
await page.waitForTimeout(200);
check('schedule: delete removes a lesson', (await page.locator('.lesson').count()) === 2);
await page.screenshot({ path: 'shots/t-schedule.png' });

// ---------------------------------------------------------------- sleep
await dock(page, 4);
await page.getByRole('button', { name: 'Записати' }).click();
await page.waitForTimeout(200);
const yesterday = new Date(now.getTime() - 86_400_000);
await page.locator('input[type=date]').fill(ymd(yesterday));
await page.getByLabel(/^Час засинання|^Заснув/).fill('01:00');
await page.getByLabel(/^Час підйому|^Прокинувся/).fill('07:00');
await page.getByRole('button', { name: 'Записати' }).click();
await page.waitForTimeout(300);
check('sleep: two nights give a chart with two bars', (await page.locator('.bars .bar').count()) === 2);
const sleepText = await page.locator('.panel-body').innerText();
check('sleep: average 7,3 h and a negative balance (teen norm from 8 h)', sleepText.includes('7,3') && sleepText.includes('−1,5'), (sleepText.match(/У середньому[^\n]*/) ?? [''])[0] + ' | ' + (sleepText.match(/Баланс сну[^\n]*/) ?? [''])[0]);
await page.screenshot({ path: 'shots/t-sleep.png' });

// ---------------------------------------------------------------- calm
await dock(page, 5);
await page.locator('.ex-card').nth(2).click();
for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Далі' }).click();
await page.screenshot({ path: 'shots/t-calm-steps.png' });
await page.getByRole('button', { name: 'Готово' }).click();
check('calm: 5-4-3-2-1 reaches the kind closing card', (await page.locator('.panel .card-good').count()) === 1);
await page.getByRole('button', { name: 'До вправ' }).click();
await page.locator('.ex-card').nth(0).click();
await page.getByRole('button', { name: 'Почати' }).click();
await page.waitForTimeout(1500);
const word = await page.locator('.phase-word').innerText();
check('calm: breathing starts with "Вдих" and a countdown', word === 'Вдих' && (await page.locator('.panel .big-num').count()) === 1, word);
await page.screenshot({ path: 'shots/t-calm-breath.png' });
if (slow) {
  await page.waitForTimeout(65_000);
  check('calm: a full breathing exercise ends with the closing card', (await page.locator('.panel .card-good').count()) === 1);
  await page.getByRole('button', { name: 'До вправ' }).click();
} else {
  await page.getByRole('button', { name: 'Зупинити' }).click();
  check('calm: Stop returns to the start state', (await page.locator('.phase-word').innerText()).includes('Почати'));
}

// ---------------------------------------------------------------- help
await dock(page, 6);
// a phone gets buttons that ring; a computer cannot ring, so it shows the numbers to dial on a phone
const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
const tels = touch ? await page.locator('.panel a[href^="tel:"]').evaluateAll((a) => a.map((x) => x.getAttribute('href').slice(4))) : await page.locator('.panel .sos-btn b').allTextContents();
check('help: 112 and 103 are always visible', tels.includes('112') && tels.includes('103'), tels.join(' '));
if (!touch) check('help: on a computer the numbers are not links that cannot ring', (await page.locator('.panel a[href^="tel:"]').count()) === 0 && ((await page.locator('.panel .tel-note').textContent()) ?? '').includes('на телефоні'));
await page.getByRole('button', { name: 'Мені зараз дуже погано' }).click();
check('help: "I feel really bad" opens a card with the child helpline', (await page.locator(touch ? '.panel .card-warm a[href="tel:116111"]' : '.panel .card-warm .tel-num').count()) === 1);
await page.screenshot({ path: 'shots/t-help-bad.png' });
const outLinks = await page.locator('.panel a[target=_blank]').evaluateAll((a) => a.map((x) => [x.getAttribute('href'), x.getAttribute('rel')]));
check('help: outside links are https and open safely', outLinks.length > 0 && outLinks.every(([h, r]) => h.startsWith('https://') && r === 'noopener noreferrer'), `${outLinks.length} links`);
await page.locator('.panel-body').evaluate((el) => (el.scrollTop = el.scrollHeight));
await page.waitForTimeout(150);
await page.screenshot({ path: 'shots/t-help-end.png' });
await page.locator('.panel-body').evaluate((el) => (el.scrollTop = 0));
await page.getByRole('button', { name: 'Спробувати дихальну вправу' }).click();
await page.waitForTimeout(200);
check('help: "try a breathing exercise" opens Calm', (await page.locator('.panel-head h2').innerText()) === 'Спокій');
await page.getByRole('button', { name: 'Мені зараз дуже погано' }).click();
await page.waitForTimeout(200);
check('calm: the red button leads back to Help', (await page.locator('.panel-head h2').innerText()) === 'Де шукати допомоги');

// ---------------------------------------------------------------- week
await dock(page, 8);
const week = await page.locator('.panel-body').innerText();
check('week: counts calm exercises, lessons and nights', week.includes('Записано ночей: 2') && new RegExp(`^${slow ? 2 : 1}\\s*\\nСпокій`, 'm').test(week) && /^4\s*\nУроків/m.test(week), week.replace(/\n+/g, ' | ').slice(0, 260));
await page.screenshot({ path: 'shots/t-week.png' });

// ---------------------------------------------------------------- reload keeps everything
await page.reload();
await page.waitForSelector('.dock');
await dock(page, 3);
check('reload: lessons are still there', (await page.locator('.lesson').count()) >= 1);
await page.context().close();

// ---------------------------------------------------------------- focus timer (fake clock)
const p2 = await open('pfocus' + Date.now(), { clock: true });
await dock(p2, 1);
await p2.getByRole('button', { name: 'Почати фокус' }).click();
await p2.clock.runFor(6000);
await p2.waitForTimeout(300);
const st = await p2.evaluate(() => window.__game?.engine?.probe().self.status ?? null);
const running = await p2.locator('.panel .big-num').innerText();
check('focus: the timer counts down', /^24:5\d$/.test(running), running);
await p2.screenshot({ path: 'shots/t-focus-running.png' });
await p2.clock.fastForward(25 * 60_000);
await p2.clock.runFor(1500);
await p2.waitForTimeout(300);
const after = await p2.locator('.panel-body').innerText();
check('focus: finishing a session records 25 min and 1 session', after.includes('Сьогодні: 25 хв фокусу, сесій: 1'), (after.match(/Сьогодні[^\n]*/) ?? ['(no line)'])[0]);
check('focus: the tab title goes back to the app name', (await p2.title()) === 'Затишок', await p2.title());
await p2.screenshot({ path: 'shots/t-focus-done.png' });
await dock(p2, 8);
const w2 = await p2.locator('.panel-body').innerText();
check('week: shows the finished focus session', w2.includes('25 хв') && /^1\s*\nсесій/m.test(w2), w2.replace(/\n+/g, ' | ').slice(0, 160));
void st;
await p2.context().close();

// ---------------------------------------------------------------- lesson reminder
{
  const start = new Date(Date.now() + 3 * 60_000);
  const end = new Date(Date.now() + 48 * 60_000);
  if (end.getDate() !== new Date().getDate()) {
    console.log('note  lesson reminder skipped: the test lesson would run past midnight');
  } else {
    const profile = 'premind' + Date.now();
    const lessons = [{ id: 'l1', day: (start.getDay() + 6) % 7, start: hm(start), end: hm(end), title: 'Алгебра' }];
    const state = { profile: { nick: 'Оля', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk', lessons };
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA' });
    const p3 = await ctx.newPage();
    await p3.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
    await p3.goto(`${base}?profile=${profile}`);
    await p3.waitForSelector('.dock');
    const toast = p3.locator('.toast').filter({ hasText: 'Алгебра' });
    const text = await toast
      .waitFor({ timeout: 8000 })
      .then(() => toast.innerText())
      .catch(() => '');
    check('schedule: a reminder appears a few minutes before a lesson', /Через [1-5] хв: Алгебра/.test(text), text || 'no reminder');
    await ctx.close();
  }
}

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
