// Care and content: the age groups, the focus rounds of the youngest, the language button, hidden tracks and
// the disco tune, the notification switches, the tips of the calm exercises, the warm card of the diary,
// phone numbers on a computer and on a phone, Google on the first screen.
//   node tools/care-test.mjs [--url=http://localhost:5173/] [--phone]
// Google is played by the test itself; nothing leaves the computer.
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const phone = process.argv.includes('--phone');
const own = new URL(base).origin;
const run = Date.now().toString(36);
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

// Google's sign-in script as the test plays it: a token at once
const GSI = `
window.__gsi = { asked: [] };
window.google = { accounts: { oauth2: {
  initTokenClient(cfg) {
    return { requestAccessToken() {
      window.__gsi.asked.push(cfg.scope);
      setTimeout(() => cfg.callback({ access_token: 'test-token-1', expires_in: 3599, token_type: 'Bearer', scope: cfg.scope + ' openid' }), 30);
    } };
  },
  revoke() {},
} } };`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

const browser = await chromium.launch({ channel: 'msedge', headless: true });
/** A fresh browser profile. `state`: what is already saved (none: a newcomer); `gcid`: the site has Google set up. */
async function open(profile, { state, gcid = false } = {}) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 800 } : { width: 1280, height: 800 }, locale: 'uk-UA', hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  const seen = { outside: [], errors: [] };
  page.on('pageerror', (e) => seen.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && seen.errors.push(m.text()));
  page.on('request', (r) => {
    const u = r.url();
    if (!/^(data|blob):/.test(u) && new URL(u).origin !== own) seen.outside.push(u);
  });
  await ctx.route('https://accounts.google.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: GSI }));
  await ctx.route(/^https:\/\/[^/]*googleapis\.com\//, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ name: 'Марія Коваль', picture: '' }) }),
  );
  if (state) {
    const full = { profile: { nick: 'Оля', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk', autoLife: false, kindness: false, ...state };
    await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state: full, version: 3 })]);
  }
  if (gcid) await page.addInitScript(() => (window.__ZATYSHOK_GCID = 'test-client.apps.googleusercontent.com'));
  await page.goto(`${base}?net=local&profile=${profile}`);
  await page.waitForSelector(state ? '.dock' : '.welcome-card');
  await page.waitForTimeout(400);
  return { page, seen, close: () => ctx.close() };
}
const app = (page, f) => page.evaluate((src) => new Function('app', `return (${src})`)(window.__stores.app.getState()), f);
const dockBtn = (page, name) => page.locator('.dock .dock-btn', { hasText: name }).click();
const settings = (page) => page.locator('.top-btn[aria-label="Налаштування"]').click();
const closePanel = (page) => page.locator('.panel-x').click();

// ======================================================================== the first screen: ages, Google
console.log('first screen');
{
  const { page, close } = await open('c-new-' + run, { gcid: true });
  const ages = await page.getByRole('radio').evaluateAll((r) => r.map((x) => (x.getAttribute('aria-label') || x.textContent || x.parentElement?.textContent || '').trim()));
  const card = await page.locator('.welcome-card').innerText();
  check('the first screen offers the ages 11–13, 14–15 and 16–17', ['11–13', '14–15', '16–17'].every((a) => card.includes(a)), ages.join(' | '));
  check('…and no «18+» or «до 13»', !card.includes('18+') && !card.includes('до 13'));
  check('the language button shows the current language (UA)', (await page.locator('.welcome-card h1 + .nes-btn').innerText()).trim() === 'UA');
  check('with Google set up there is a «Увійти через Google» button', (await page.locator('.welcome-google-btn').count()) === 1);
  await page.locator('.welcome-google-btn').click();
  check('…it puts the first name from the account into the nickname field', await until(async () => (await page.locator('#nick').inputValue()) === 'Марія'), await page.locator('#nick').inputValue());
  check('…asking Google only for the name', (await page.evaluate(() => window.__gsi.asked.join(' '))).trim() === 'https://www.googleapis.com/auth/userinfo.profile', await page.evaluate(() => window.__gsi.asked.join(' ')));
  await page.getByRole('radio', { name: '11–13' }).click();
  await page.getByRole('button', { name: 'Зайти в кімнату' }).click();
  await page.waitForSelector('.dock');
  check('picking 11–13 is saved as the youngest group', (await app(page, 'app.profile.age')) === 'kid' && (await app(page, 'app.profile.nick')) === 'Марія');
  await close();
}
{
  const { page, close } = await open('c-new2-' + run);
  if (await page.evaluate(() => !!window.__google?.configured?.())) check('without a client ID there is no Google button (SKIPPED: this site has a client ID of its own)', true);
  else check('without a client ID there is no Google button, and the form works as before', (await page.locator('.welcome-google-btn').count()) === 0 && (await page.locator('#nick').count()) === 1);
  await close();
}

// ======================================================================== focus rounds by age
console.log('focus');
{
  const { page, close } = await open('c-kid-' + run, { state: { profile: { nick: 'Оля', avatar: 'mia', age: 'kid', onboarded: true }, focusMin: 60 } });
  await dockBtn(page, 'Фокус');
  const opts = await page.locator('.panel .card').first().getByRole('radio').allTextContents();
  check('11–13: the focus rounds are 15, 25 and 45 (no 60)', opts.slice(0, 3).join() === '15,25,45' && !opts.slice(0, 4).includes('60'), opts.join());
  check('…a saved 60 is shown as 45', (await page.locator('.panel .big-num').first().innerText()).trim() === '45:00');
  await page.getByRole('button', { name: 'Почати фокус' }).click();
  check('…and runs as 45 minutes', (await app(page, 'app.timer && app.timer.minutes')) === 45);
  await close();
}
{
  const { page, close } = await open('c-teen-' + run, { state: {} });
  await dockBtn(page, 'Фокус');
  const opts = await page.locator('.panel .card').first().getByRole('radio').allTextContents();
  check('14–15: the 60-minute round is there', opts.includes('60'), opts.join());
  await closePanel(page);

  // ---------------------------------------------------------------- language button
  const lang = page.locator('.top .top-btn', { hasText: /^(UA|EN)$/ });
  check('the language button shows the current language', (await lang.innerText()).trim() === 'UA' && ((await lang.getAttribute('aria-label')) ?? '').includes('English'), await lang.getAttribute('aria-label'));
  await lang.click();
  check('…pressing it switches, and it shows the new one', (await app(page, 'app.lang')) === 'en' && (await lang.innerText()).trim() === 'EN');
  await lang.click();

  // ---------------------------------------------------------------- music
  console.log('music');
  await dockBtn(page, 'Музика');
  const list = await page.locator('.track-title').allTextContents();
  check('the playlist has no «Cat Caffe» and has the two new calm tracks', !list.join().includes('Cat') && list.includes('Vaporware (Calm Piano)') && list.includes('November Snow'), list.join(' | '));
  const files = await page.evaluate(async () => {
    const out = [];
    for (const f of ['vaporware.mp3', 'november-snow.mp3', 'disco.mp3', 'cat-cafe.mp3']) out.push((await fetch(`audio/music/${f}`, { method: 'HEAD' })).headers.get('content-type')?.startsWith('audio') ?? false);
    return out;
  });
  check('the new files are served, the removed one is not', files.join() === 'true,true,true,false', files.join());
  await page.locator('.track-row').nth(0).locator('.track-play').click();
  await page.locator('.track-row').nth(1).locator('.track-hide').click();
  check('«Не грати» is remembered by the file of the track', (await app(page, 'app.music.hidden.join()')) === 'vaporware.mp3' && (await page.locator('.track-row.is-hidden').count()) === 1);
  await page.evaluate(() => window.__player.next());
  check('“next” skips the hidden track', (await page.evaluate(() => window.__player.state.index)) === 2, String(await page.evaluate(() => window.__player.state.index)));
  await page.evaluate(() => window.__player.prev());
  check('…and so does “previous”', (await page.evaluate(() => window.__player.state.index)) === 0);
  check('a hidden track cannot be started by a press', await page.locator('.track-row').nth(1).locator('.track-play').isDisabled());
  const n = list.length;
  for (let i = 2; i < n; i++) await page.locator('.track-row').nth(i).locator('.track-hide').click();
  check('the last track left cannot be hidden', (await app(page, 'app.music.hidden.length')) === n - 1 && (await page.locator('.track-row').nth(0).locator('.track-hide').isDisabled()));
  for (let i = 1; i < n; i++) await page.locator('.track-row').nth(i).locator('.track-hide').click();
  check('«Грати знову» brings them back', (await app(page, 'app.music.hidden.length')) === 0);
  await page.evaluate(() => window.__player.pause());

  const disco = () => page.evaluate(() => (window.__player.disco ? window.__player.disco.src.split('/').pop() : ''));
  await page.evaluate(() => window.__stores.live.setState({ disco: { on: true, n: 1 } }));
  check('a disco ball that is on somewhere else plays nothing at home', (await disco()) === '');
  await page.evaluate(() => window.__stores.live.setState({ place: 'cinema' }));
  check('in the cinema with the ball on, the disco tune plays (at the music volume)', (await disco()) === 'disco.mp3' && (await page.evaluate(() => window.__player.disco.volume === window.__stores.app.getState().music.volume && window.__player.disco.loop)));
  await page.evaluate(() => window.__stores.live.setState({ disco: { on: false, n: 2 } }));
  check('…and stops when the ball is switched off', (await disco()) === '');
  await page.evaluate(() => window.__stores.live.setState({ place: null }));
  await page.waitForSelector('.dock');
  await closePanel(page).catch(() => {});

  // ---------------------------------------------------------------- notifications
  console.log('notifications');
  await settings(page);
  const box = (cls) => page.locator(`.check-row.${cls} input`);
  check('Settings has a «Сповіщення» card with five switches and a quiet mode', (await page.locator('.card', { hasText: 'Сповіщення' }).locator('input[type=checkbox]').count()) === 6);
  await page.locator('.check-row.notify-lessons').click();
  check('one switch turns one kind off', (await app(page, 'JSON.stringify(app.notify)')) === JSON.stringify({ lessons: false, lines: true, friends: true, chat: true }), await app(page, 'JSON.stringify(app.notify)'));
  await page.locator('.check-row.notify-quiet').click();
  check('«Тихий режим» turns everything off', (await app(page, '!app.kindness && Object.values(app.notify).every((v) => !v)')) && (await box('notify-quiet').isChecked()));
  await page.locator('.check-row.notify-quiet').click();
  check('…and switching it off brings everything back', await app(page, 'app.kindness && Object.values(app.notify).every((v) => v)'));
  await closePanel(page);

  // a lesson three minutes from now: a reminder appears, unless reminders are switched off
  const soon = await page.evaluate(() => {
    const d = new Date(Date.now() + 3 * 60_000);
    const e = new Date(Date.now() + 40 * 60_000);
    const hm = (x) => String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0');
    return { day: (new Date().getDay() + 6) % 7, start: hm(d), end: hm(e), sameDay: d.getDate() === new Date().getDate() && e.getDate() === d.getDate() };
  });
  if (!soon.sameDay) check('lesson reminders follow their switch (SKIPPED: too close to midnight)', true);
  else {
    await page.evaluate(() => window.__stores.app.getState().setNotify({ lessons: false }));
    await page.evaluate((l) => window.__stores.app.getState().addLesson({ day: l.day, start: l.start, end: l.end, title: 'Алгебра' }), soon);
    await page.waitForTimeout(1500);
    check('with lesson reminders off, a lesson that is about to start shows nothing', (await page.locator('.toast').count()) === 0);
    await page.evaluate(() => window.__stores.app.getState().setNotify({ lessons: true }));
    check('with them on, the reminder comes', await until(async () => ((await page.locator('.toast').textContent()) ?? '').includes('Алгебра'), 3000));
  }
  await close();
}

// ======================================================================== calm: the tips stand out
console.log('calm');
{
  const { page, seen, close } = await open('c-calm-' + run, { state: {} });
  await dockBtn(page, 'Спокій');
  await page.locator('.ex-card', { hasText: 'Повільний видих' }).click();
  const note = page.locator('.panel .callout');
  check('the safety note of a breathing exercise is a callout card', (await note.count()) === 1 && ((await note.innerText()) ?? '').includes('астма') && (await note.evaluate((el) => parseFloat(getComputedStyle(el).borderLeftWidth) >= 6)));
  await page.getByRole('button', { name: 'Назад' }).click();
  await page.locator('.ex-card', { hasText: 'Заземлення тілом' }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Далі' }).click();
  const step = page.locator('.panel .step-card');
  check('the key word of a step is accented («повільніший»)', (await step.locator('strong.accent').allTextContents()).join() === 'повільніший' && (await step.innerText()).trim() === 'Зроби один повільніший видих.', await step.innerText());
  check('…and no markup stars are left in the text', !(await page.locator('.panel').innerText()).includes('*'));
  await page.getByRole('button', { name: 'Мені зараз дуже погано' }).click();
  await page.locator('.panel', { hasText: 'Де шукати допомоги' }).waitFor();
  check('«Мені зараз дуже погано» opens Help with the crisis card already open', (await page.locator('.help-crisis button').getAttribute('aria-expanded')) === 'true' && (await page.locator('.panel .card-warm').count()) === 1);

  // ---------------------------------------------------------------- help: numbers and badges
  console.log('help');
  const links = await page.locator('.panel a[href^="tel:"]').count();
  if (phone) check('on a phone the numbers are buttons that ring', links >= 5 && (await page.locator('.panel .tel-pc').count()) === 0, `${links} tel links`);
  else {
    check('on a computer there are no buttons that cannot ring: the numbers are shown to dial on a phone', links === 0 && (await page.locator('.panel .tel-num').count()) >= 4 && ((await page.locator('.panel .tel-pc').first().innerText()) ?? '').includes('Набери з телефона'), `${links} tel links`);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.locator('.panel .card-warm .tel-pc button').click();
    check('…«Скопіювати» copies the number', await until(async () => ((await page.locator('.toast').textContent()) ?? '').includes('скопійовано'), 3000));
  }
  const badge = page.locator('.panel .badge').first();
  check('a fact about a service («анонімно») does not look like a button: no frame, no fill', await badge.evaluate((el) => { const s = getComputedStyle(el); return s.borderTopWidth === '0px' && s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.cursor !== 'pointer'; }));
  await closePanel(page);

  // ---------------------------------------------------------------- diary: heavy words, emoji
  console.log('diary');
  await dockBtn(page, 'Щоденник');
  const area = page.locator('.diary-text');
  await area.fill('Сьогодні був звичайний день, трохи втомилась.');
  check('an ordinary entry shows no card', (await page.locator('.diary-care').count()) === 0);
  await page.locator('.diary-emoji .emoji-picker-btn').click();
  await page.locator('.diary-emoji .emoji-picker-grid button').first().click();
  check('an emoji from the picker goes into the text', (await area.inputValue()).includes('😊'), await area.inputValue());
  await page.keyboard.press('Escape');
  for (const [words, name] of [['Мені здається, що я не хочу жити', 'Ukrainian'], ['иногда думаю про суицид', 'Russian'], ['i want to kill myself', 'English']]) {
    await page.locator('.diary-new').click().catch(() => {});
    await area.fill(words);
    check(`heavy words (${name}) bring the warm card at once`, await until(async () => (await page.locator('.diary-care').count()) === 1, 2000));
  }
  const care = await page.locator('.diary-care').innerText();
  check('the card has kind words, the child helpline and 112', care.includes('важлива людина') && care.includes('116 111') && care.includes('112'), care.replace(/\n+/g, ' | ').slice(0, 160));
  await area.pressSequentially(' але я тримаюсь');
  check('…and does not stop the writing', (await area.inputValue()).endsWith('але я тримаюсь') && (await page.locator('.diary-care').count()) === 1);
  const stored = await page.evaluate(() => Object.keys(localStorage).map((k) => k + '=' + localStorage.getItem(k)).join('\n'));
  check('nothing about the card is stored or sent', !/care|crisis|heavy/i.test(stored.replace(/"text":"[^"]*"/g, '')) && !seen.outside.length, seen.outside.join(' '));
  await page.locator('.diary-care-help').click();
  await page.locator('.panel', { hasText: 'Де шукати допомоги' }).waitFor();
  const inView = await page.locator('.help-crisis').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const b = el.closest('.panel-body').getBoundingClientRect();
    return r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
  });
  check('its button opens Help scrolled to the crisis part, already open', inView && (await page.locator('.help-crisis button').getAttribute('aria-expanded')) === 'true');
  check('no errors on the page', !seen.errors.length, seen.errors.join(' | ').slice(0, 300));
  await close();
}

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
