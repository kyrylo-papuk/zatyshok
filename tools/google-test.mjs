// Google for school: sign-in, lessons from Google Calendar, homework and classes from Classroom, a Meet link.
//   node tools/google-test.mjs [--phone] [--url=http://localhost:5173/]
// Nothing reaches Google: its sign-in script and every request to its servers are caught here and answered
// by the test itself (?net=local keeps the clubs off the network too).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const phone = process.argv.includes('--phone');
const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const own = new URL(base).origin;
const run = Date.now();
const results = [];
const check = (name, ok, extra = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
mkdirSync('shots/test', { recursive: true });

// the browser lives in UTC, so "tomorrow 08:30" means the same here and there
const day = (plus) => new Date(Date.now() + plus * 86_400_000).toISOString().slice(0, 10);
const tomorrow = day(1);
const weekdayOf = (iso) => (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7;
const due = new Date(Date.now() + 3 * 86_400_000);
const past = new Date(Date.now() - 3 * 86_400_000);
const ymd = (d) => ({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });

const MEET = 'https://meet.google.com/abc-defg-hij';
const FIXTURES = [
  [/\/oauth2\/v3\/userinfo/, { name: 'Оля Тестова', picture: 'https://lh3.googleusercontent.com/a/me' }],
  [
    /classroom\.googleapis\.com\/v1\/courses\?/,
    {
      courses: [
        { id: '111', name: '9-Б Алгебра', section: '2026', alternateLink: 'https://classroom.google.com/c/MTEx', calendarId: 'class111@group.calendar.google.com', courseState: 'ACTIVE' },
        { id: '222', name: 'Фізика', alternateLink: 'https://classroom.google.com/c/MjIy', courseState: 'ACTIVE' },
      ],
    },
  ],
  [/courses\/111\/students/, { students: [{ userId: '1', profile: { name: { fullName: 'Аня Коваль' }, photoUrl: '//lh3.googleusercontent.com/a/anya' } }, { userId: '2', profile: { name: { fullName: 'Богдан Шевчук' } } }] }],
  [/courses\/222\/students/, 403],
  [
    /courses\/111\/courseWork/,
    {
      courseWork: [
        { id: 'w1', title: 'Квадратні рівняння, №12–18', alternateLink: 'https://classroom.google.com/c/MTEx/a/dzE', dueDate: ymd(due), dueTime: { hours: 15, minutes: 30 }, state: 'PUBLISHED' },
        { id: 'w2', title: 'Старе завдання', alternateLink: 'https://classroom.google.com/c/MTEx/a/dzI', dueDate: ymd(past), dueTime: { hours: 8 }, state: 'PUBLISHED' },
        { id: 'w3', title: 'Без терміну', alternateLink: 'https://classroom.google.com/c/MTEx/a/dzM', state: 'PUBLISHED' },
      ],
    },
  ],
  [/courses\/222\/courseWork/, 403],
  [
    /calendars\/primary\/events/,
    {
      items: [
        { summary: 'Алгебра', status: 'confirmed', start: { dateTime: `${tomorrow}T08:30:00Z` }, end: { dateTime: `${tomorrow}T09:15:00Z` }, hangoutLink: MEET },
        { summary: 'Канікули', status: 'confirmed', start: { date: tomorrow }, end: { date: day(2) } },
        { summary: 'Скасований урок', status: 'cancelled', start: { dateTime: `${tomorrow}T12:00:00Z` }, end: { dateTime: `${tomorrow}T12:45:00Z` } },
      ],
    },
  ],
  [
    /calendars\/class111%40group\.calendar\.google\.com\/events/,
    {
      items: [
        { summary: 'Геометрія', status: 'confirmed', start: { dateTime: `${tomorrow}T10:00:00Z` }, end: { dateTime: `${tomorrow}T10:45:00Z` } },
        { summary: 'Алгебра', status: 'confirmed', start: { dateTime: `${tomorrow}T08:30:00Z` }, end: { dateTime: `${tomorrow}T09:15:00Z` } },
      ],
    },
  ],
  [/meet\.googleapis\.com\/v2\/spaces/, { name: 'spaces/abc', meetingUri: MEET }],
];

// Google's sign-in script as the test plays it: a token at once, or a window that the person closed
const GSI = `
window.__gsi = { asked: [], revoked: [], mode: 'ok' };
window.google = { accounts: { oauth2: {
  initTokenClient(cfg) {
    return { requestAccessToken() {
      window.__gsi.asked.push(cfg.scope);
      setTimeout(() => window.__gsi.mode === 'closed' ? cfg.error_callback({ type: 'popup_closed' }) : cfg.callback({ access_token: 'test-token-' + window.__gsi.asked.length, expires_in: 3599, token_type: 'Bearer', scope: cfg.scope + ' openid' }), 30);
    } };
  },
  revoke(token, done) { window.__gsi.revoked.push(token); done && done({ successful: true }); },
} } };`;

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

async function open(profile, { gcid = true } = {}) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 800 } : { width: 1280, height: 800 }, locale: 'uk-UA', timezoneId: 'UTC', hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  const seen = { outside: [], scripts: 0, api: [], unsigned: [], errors: [] };
  page.on('pageerror', (e) => seen.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/403/.test(m.text()) && seen.errors.push(m.text()));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== own) seen.outside.push(u);
  });
  await ctx.route('https://accounts.google.com/**', (route) => {
    seen.scripts++;
    return route.fulfill({ contentType: 'text/javascript', body: GSI });
  });
  await ctx.route(/^https:\/\/[^/]*googleusercontent\.com\//, (route) => route.fulfill({ contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') }));
  await ctx.route(/^https:\/\/[^/]*googleapis\.com\//, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const u = req.url();
    seen.api.push(`${req.method()} ${u}`);
    if (!/^Bearer test-token-\d+$/.test(req.headers().authorization ?? '')) seen.unsigned.push(u);
    const hit = FIXTURES.find(([re]) => re.test(u));
    if (!hit) return route.fulfill({ status: 404, headers: CORS, contentType: 'application/json', body: '{}' });
    return typeof hit[1] === 'number' ? route.fulfill({ status: hit[1], headers: CORS, contentType: 'application/json', body: '{"error":{}}' }) : route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(hit[1]) });
  });
  const state = { profile: { nick: 'Оля', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk', autoLife: false, kindness: false };
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
  if (gcid) await page.addInitScript(() => (window.__ZATYSHOK_GCID = 'test-client.apps.googleusercontent.com'));
  await page.goto(`${base}?net=local&profile=${profile}`);
  await page.waitForSelector('.dock');
  await page.waitForTimeout(500);
  return { page, seen };
}
const dock = (page, i) => page.locator('.dock .dock-btn').nth(i).click();
/** Does this build have the clubs tab? (`open`: look with the friends panel opened for it, then closed again.) */
const clubsTab = async (page, open = false) => {
  if (open) await dock(page, 7);
  const n = await page.getByRole('radio', { name: 'Клуби', exact: true }).count();
  if (open) await page.locator('.panel-x').click();
  return n > 0;
};
const settings = (page) => page.locator('.top-btn[aria-label="Налаштування"]').click();
const app = (page, f) => page.evaluate((src) => new Function('app', `return (${src})`)(window.__stores.app.getState()), f);
const asked = (page) => page.evaluate(() => window.__gsi?.asked ?? []);
const visible = (loc, ms = 4000) => loc.first().waitFor({ timeout: ms }).then(() => true, () => false);

// ---------------------------------------------------------------- not set up
{
  const { page, seen } = await open('g0' + run, { gcid: false });
  await settings(page);
  if (await page.evaluate(() => window.__google.configured())) check('without a client ID the card says so (SKIPPED: this site has a client ID of its own)', true);
  else {
    const note = (await page.locator('.g-off').first().textContent().catch(() => '')) ?? '';
    check('without a client ID the settings card calmly says Google is not set up', note.includes('ще не налаштовано') && note.includes('GOOGLE.md') && !(await page.locator('.g-in').count()), note);
    await dock(page, 3);
    const inSchedule = await page.locator('.g-off').count();
    await dock(page, 7);
    // clubs are out of the release (VITE_CLUBS=1 brings them back): then the friends tab simply has no Google card
    const clubs = await clubsTab(page);
    if (clubs) await page.getByRole('radio', { name: 'Клуби', exact: true }).click();
    check('…and so does the schedule (and the clubs, when the build has them), with no Google button anywhere', inSchedule === 1 && (await page.locator('.g-off').count()) === (clubs ? 1 : 0) && !(await page.locator('.g-cal, .g-classes').count()));
    check('…createMeet() gives null and nothing leaves the page', (await page.evaluate(() => window.__google.createMeet())) === null && !seen.outside.length, seen.outside.join(' '));
  }
  await page.context().close();
}

// ---------------------------------------------------------------- sign in
const { page, seen } = await open('g1' + run);
await settings(page);
await dock(page, 3);
await dock(page, 7);
await settings(page);
check('before a Google button is pressed nothing leaves the page', !seen.outside.length && !seen.scripts, seen.outside.join(' '));
await page.locator('.g-in').click();
const named = await visible(page.locator('.g-user b'));
check('signing in shows the name of the account', named && (await page.locator('.g-user b').textContent()) === 'Оля Тестова' && (await page.locator('.g-user img.g-pic').count()) === 1);
const first = await asked(page);
check("…Google's script was loaded once, and only the name and picture were asked for", seen.scripts === 1 && first.length === 1 && first[0] === 'https://www.googleapis.com/auth/userinfo.profile', first.join(' | '));
await page.screenshot({ path: `shots/test/google${phone ? '-phone' : ''}-1-account.png` });

// ---------------------------------------------------------------- calendar → schedule
await dock(page, 3);
await page.locator('.g-cal').click();
await visible(page.locator('.g-note'));
const lessons = await app(page, 'app.lessons.map(({ day, start, end, title, link }) => ({ day, start, end, title, link }))');
const alg = lessons.find((l) => l.title === 'Алгебра');
const geo = lessons.find((l) => l.title === 'Геометрія');
check(
  'the calendar button adds the lessons of the own calendar and of the class calendar',
  lessons.length === 2 && alg?.start === '08:30' && alg.end === '09:15' && alg.day === weekdayOf(tomorrow) && geo?.start === '10:00' && geo.end === '10:45',
  lessons.map((l) => `${l.day} ${l.start}-${l.end} ${l.title}`).join(' | '),
);
check('…the Meet link of the event becomes the link of the lesson', alg?.link === MEET && !geo?.link, String(alg?.link));
const calNote = (await page.locator('.g-note').first().textContent()) ?? '';
check('…and says what happened: added, and the all-day and cancelled ones left out', calNote.includes('Додано уроків: 2') && calNote.includes('Пропущено подій: 2'), calNote);
const second = await asked(page);
check('…asking Google only for the calendar and the list of courses', second.length === 2 && second[1].includes('calendar.events.readonly') && second[1].includes('classroom.courses.readonly') && !second[1].includes('rosters') && !second[1].includes('meetings'), second[1]);
await page.locator('.g-cal').click();
await page.waitForFunction(() => document.querySelector('.g-note')?.textContent?.includes('вже є'), null, { timeout: 4000 }).catch(() => {});
check('pressing it again adds nothing twice', (await app(page, 'app.lessons.length')) === 2 && ((await page.locator('.g-note').first().textContent()) ?? '').includes('вже є'));

// ---------------------------------------------------------------- homework
await page.locator('.g-hw').click();
await visible(page.locator('.g-work'));
const tasks = await page.locator('.g-task').allTextContents();
const taskLink = await page.locator('.g-task a').first().getAttribute('href').catch(() => null);
check('homework: only the task with a deadline ahead is listed, with its course', tasks.length === 1 && tasks[0].includes('Квадратні рівняння') && tasks[0].includes('9-Б Алгебра') && tasks[0].includes('до'), tasks.join(' | '));
check('…with a link that opens it in Classroom in a new tab', taskLink === 'https://classroom.google.com/c/MTEx/a/dzE' && (await page.locator('.g-task a').first().getAttribute('target')) === '_blank' && ((await page.locator('.g-task a').first().getAttribute('rel')) ?? '').includes('noopener'), String(taskLink));
await page.locator('.g-work').scrollIntoViewIfNeeded();
await page.screenshot({ path: `shots/test/google${phone ? '-phone' : ''}-2-schedule.png` });

// ---------------------------------------------------------------- classes → clubs
// (clubs are out of the release: without them the classes card is on the friends tab and only lists classmates)
const withClubs = await clubsTab(page, true);
const makeClassClub = async (p) => {
  await dock(p, 7);
  if (withClubs) await p.getByRole('radio', { name: 'Клуби', exact: true }).click();
  await p.locator('.g-classes').click();
  await visible(p.locator('.g-class'));
  if (!withClubs) return [];
  await p.locator('.g-class').first().locator('.g-club').click();
  await p.waitForTimeout(300);
  return app(p, 'app.clubs.map(({ code, interest, name }) => ({ code, interest, name }))');
};
const clubs = await makeClassClub(page);
check('classes: both courses are listed', (await page.locator('.g-class').count()) === 2 && ((await page.locator('.g-class').first().textContent()) ?? '').includes('9-Б Алгебра'));
if (withClubs) {
  check('"make a class club" adds a club named after the course', clubs.length === 1 && /^[a-z0-9]{8,24}$/.test(clubs[0].code) && clubs[0].name === '9-Б Алгебра', JSON.stringify(clubs));
  check('…it shows among the clubs, and the button turns into "the club is there"', (await page.locator('.card h3', { hasText: '9-Б Алгебра' }).count()) === 1 && ((await page.locator('.g-class').first().textContent()) ?? '').includes('вже є') && (await page.locator('.g-class').first().locator('.g-club').count()) === 0);
} else check('without clubs in the build, a class offers no club button and no club is made', !(await page.locator('.g-club:visible').count()) && (await app(page, 'app.clubs.length')) === 0);
await page.locator('.g-class').first().locator('summary').click();
await visible(page.locator('.g-mate'));
const mates = await page.locator('.g-class').first().locator('.g-mate').allTextContents();
check('the classmates of the course are listed by name', mates.length === 2 && mates[0].includes('Аня Коваль') && mates[1].includes('Богдан Шевчук'), mates.join(' | '));
await page.locator('.g-class').nth(1).locator('summary').click();
await page.waitForFunction(() => document.querySelectorAll('.g-class')[1]?.textContent?.includes('не показує'), null, { timeout: 4000 }).catch(() => {});
check('a course whose list the school hides gets a calm note instead of an error', ((await page.locator('.g-class').nth(1).textContent()) ?? '').includes('Школа не показує учням список класу'));
await page.locator('.g-class').first().scrollIntoViewIfNeeded();
await page.screenshot({ path: `shots/test/google${phone ? '-phone' : ''}-3-classes.png` });
const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check('the cards fit the screen', !wide);

if (withClubs) {
  const two = await open('g2' + run);
  const clubs2 = await makeClassClub(two.page);
  check('a classmate who does the same on another device lands in the same club', clubs2.length === 1 && clubs2[0].code === clubs[0].code, `${clubs[0]?.code} / ${clubs2[0]?.code}`);
  await two.page.context().close();
}

// ---------------------------------------------------------------- Meet
const meet = await page.evaluate(() => window.__google.createMeet());
const afterMeet = await asked(page);
check('createMeet() gives the link of a new call', meet === MEET && seen.api.some((u) => u === 'POST https://meet.googleapis.com/v2/spaces'), String(meet));
check('…asking only then for the permission to create calls', afterMeet.at(-1).includes('meetings.space.created') && afterMeet.slice(0, -1).every((s) => !s.includes('meetings')), afterMeet.at(-1));

// ---------------------------------------------------------------- the token
const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);
check('every request to Google carried the token, and the token is saved nowhere', seen.api.length >= 8 && !seen.unsigned.length && !kept.includes('test-token'), `${seen.api.length} requests, ${seen.unsigned.length} without a token`);
const strangers = seen.outside.filter((u) => !/^https:\/\/(accounts\.google\.com|[^/]*\.googleapis\.com|[^/]*\.googleusercontent\.com)\//.test(u));
check('with Google in use the page talks only to its own site and to Google', !strangers.length, strangers.join(' '));

// ---------------------------------------------------------------- sign out
await settings(page);
await page.locator('.g-out').click();
const out = await visible(page.locator('.g-in'));
const revoked = await page.evaluate(() => window.__gsi.revoked);
check('signing out takes the permissions back and forgets the account', out && revoked.length === 1 && /^test-token-/.test(revoked[0]) && !(await page.locator('.g-user').count()), revoked.join(' '));
const n = (await asked(page)).length;
await page.evaluate(() => window.__google.createMeet());
check('…the next Google action asks to sign in again', (await asked(page)).length === n + 1);
await page.locator('.g-out').click({ timeout: 3000 }).catch(() => {});

// a Google window that the person closes
await page.evaluate(() => (window.__gsi.mode = 'closed'));
await page.locator('.g-in').click();
await visible(page.locator('.g-note.bad-text'));
const closed = (await page.locator('.g-note').first().textContent().catch(() => '')) ?? '';
check('closing the Google window leaves a readable note and a working button', closed.includes('Вікно Google закрилося') && (await page.locator('.g-in').isEnabled()), closed);

check('no script errors on the page', !seen.errors.length, seen.errors.slice(0, 3).join(' | '));

console.log(results.every(Boolean) ? `ALL ${results.length} CHECKS PASSED` : `${results.filter((x) => !x).length} of ${results.length} CHECKS FAILED`);
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
