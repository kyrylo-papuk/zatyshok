// The schedule and calendar files (.ics): reading a Google-style export, time zones, saving the schedule back
// to a file, the "add to Google Calendar" link.
//   node tools/calendar-test.mjs [--url=http://localhost:5173/]
// Nothing leaves the computer: the files are made here and read by the page itself.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const results = [];
const check = (name, ok, extra = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const pad = (n) => String(n).padStart(2, '0');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
async function open(profile, { zone = 'Europe/Kyiv', phone = false, lessons = [] } = {}) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 800 } : { width: 1280, height: 800 }, locale: 'uk-UA', timezoneId: zone, hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('[console error]', m.text()));
  const state = { profile: { nick: 'Оля', avatar: 'mia', age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk', lessons };
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
  await page.goto(`${base}?profile=${profile}`);
  await page.waitForSelector('.dock');
  await page.waitForTimeout(600);
  return page;
}
const dock = (page, i) => page.locator('.dock .dock-btn').nth(i).click();
const stored = (page) => page.evaluate(() => window.__stores.app.getState().lessons.map(({ day, start, end, title, link }) => ({ day, start, end, title, link })));
const key = (l) => `${l.day} ${l.start}-${l.end} ${l.title}${l.link ? ' ' + l.link : ''}`;

// ---------------------------------------------------------------- a file as Google Calendar writes it
const GOOGLE = [
  'BEGIN:VCALENDAR',
  'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
  'VERSION:2.0',
  'CALSCALE:GREGORIAN',
  'METHOD:PUBLISH',
  'X-WR-CALNAME:Школа',
  'X-WR-TIMEZONE:Europe/Kiev',
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Kiev',
  'X-LIC-LOCATION:Europe/Kiev',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0300',
  'TZNAME:EEST',
  'DTSTART:19700329T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0300',
  'TZOFFSETTO:+0200',
  'TZNAME:EET',
  'DTSTART:19701025T040000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
  // 1: every Monday, Wednesday and Friday since September, a Meet link, an alarm with its own description
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20260902T083000',
  'DTEND;TZID=Europe/Kiev:20260902T091500',
  'RRULE:FREQ=WEEKLY;WKST=MO;BYDAY=MO,WE,FR',
  'DTSTAMP:20261209T100000Z',
  'UID:aaa@google.com',
  'SUMMARY:Алгебра\\, 9-Б',
  'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij',
  'DESCRIPTION:Домашнє: https://docs.google.com/document/d/1',
  'BEGIN:VALARM',
  'ACTION:DISPLAY',
  'DESCRIPTION:This is an event reminder',
  'TRIGGER:-P0DT0H10M0S',
  'END:VALARM',
  'END:VEVENT',
  // 2: every Tuesday, the link sits in a description that is folded over two lines
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20260901T100000',
  'DTEND;TZID=Europe/Kiev:20260901T104500',
  'RRULE:FREQ=WEEKLY',
  'SUMMARY:Історія України',
  'DESCRIPTION:Приєднатися: https://us04web.zoom.us/j/1234567890?pwd=abc',
  ' DEF\\nДо зустрічі!',
  'END:VEVENT',
  // 3: a series that ended in May
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20260112T090000',
  'DTEND;TZID=Europe/Kiev:20260112T094500',
  'RRULE:FREQ=WEEKLY;UNTIL=20260529T205959Z;BYDAY=MO',
  'SUMMARY:Старий урок',
  'END:VEVENT',
  // 4: an all-day event
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261210',
  'DTEND;VALUE=DATE:20261211',
  'SUMMARY:День народження',
  'END:VEVENT',
  // 5: a one-time event tomorrow, written in UTC, the link is its place
  'BEGIN:VEVENT',
  'DTSTART:20261210T130000Z',
  'DTEND:20261210T143000Z',
  'SUMMARY:Контрольна з фізики',
  'LOCATION:https://example.org/room/7',
  'END:VEVENT',
  // 6: a one-time event in a month
  'BEGIN:VEVENT',
  'DTSTART:20270115T080000Z',
  'DTEND:20270115T090000Z',
  'SUMMARY:Олімпіада',
  'END:VEVENT',
  // 7: a cancelled event
  'BEGIN:VEVENT',
  'DTSTART:20261211T080000Z',
  'DTEND:20261211T090000Z',
  'STATUS:CANCELLED',
  'SUMMARY:Скасовано',
  'END:VEVENT',
  // 8: one moved day of series 1
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20261211T120000',
  'DTEND;TZID=Europe/Kiev:20261211T124500',
  'RECURRENCE-ID;TZID=Europe/Kiev:20261211T083000',
  'UID:aaa@google.com',
  'SUMMARY:Алгебра\\, 9-Б',
  'END:VEVENT',
  // 9: every second Thursday, with a length instead of an end
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20261001T140000',
  'DURATION:PT1H30M',
  'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TH',
  'SUMMARY:Гурток робототехніки',
  'END:VEVENT',
  // 10: four lessons in March
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20260303T160000',
  'DTEND;TZID=Europe/Kiev:20260303T170000',
  'RRULE:FREQ=WEEKLY;COUNT=4',
  'SUMMARY:Курс що закінчився',
  'END:VEVENT',
  // 11: a series that starts in January
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20270112T090000',
  'DTEND;TZID=Europe/Kiev:20270112T094500',
  'RRULE:FREQ=WEEKLY',
  'SUMMARY:Наступний семестр',
  'END:VEVENT',
  // 12: once a year
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Kiev:20260520T100000',
  'DTEND;TZID=Europe/Kiev:20260520T110000',
  'RRULE:FREQ=YEARLY',
  'SUMMARY:Щорічна подія',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const kyiv = await open('cal' + Date.now());
// Wednesday 9 December 2026, noon, by the page's own clock
const parse = (page, text, at = [2026, 11, 9, 12, 0]) => page.evaluate(([t, a]) => window.__ics.parseIcs(t, { now: new Date(...a) }), [text, at]);

let r = await parse(kyiv, GOOGLE);
const want = [
  '0 08:30-09:15 Алгебра, 9-Б https://meet.google.com/abc-defg-hij',
  '1 10:00-10:45 Історія України https://us04web.zoom.us/j/1234567890?pwd=abcDEF',
  '2 08:30-09:15 Алгебра, 9-Б https://meet.google.com/abc-defg-hij',
  '3 14:00-15:30 Гурток робототехніки (раз на 2 тиж.)',
  '3 15:00-16:30 Контрольна з фізики https://example.org/room/7',
  '4 08:30-09:15 Алгебра, 9-Б https://meet.google.com/abc-defg-hij',
];
check('google file: the right six lessons come out', JSON.stringify(r.lessons.map(key)) === JSON.stringify(want), r.lessons.map(key).join(' | '));
check('google file: 11 events seen, 7 left out', r.calendar && r.events === 11 && r.skipped === 7, `events ${r.events}, skipped ${r.skipped}`);
r = await parse(kyiv, GOOGLE.replace(/\r\n/g, '\n'));
check('google file: plain line ends read the same', r.lessons.length === 6 && r.skipped === 7);

const berlin = await open('calb' + Date.now(), { zone: 'Europe/Berlin' });
r = await parse(berlin, GOOGLE);
check(
  'another time zone: Kyiv lessons are an hour earlier in Berlin',
  JSON.stringify(r.lessons.map((l) => `${l.day} ${l.start}-${l.end}`)) === JSON.stringify(['0 07:30-08:15', '1 09:00-09:45', '2 07:30-08:15', '3 13:00-14:30', '3 14:00-15:30', '4 07:30-08:15']),
  r.lessons.map((l) => `${l.day} ${l.start}`).join(' | '),
);

const event = (...lines) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
const ny = event('DTSTART;TZID=America/New_York:20260105T090000', 'DTEND;TZID=America/New_York:20260105T100000', 'RRULE:FREQ=WEEKLY;BYDAY=MO', 'SUMMARY:English club');
r = await parse(kyiv, ny);
const winter = r.lessons.map(key).join();
r = await parse(kyiv, ny, [2026, 2, 18, 12, 0]); // 18 March: America has already moved its clocks, Europe has not
check('clock change: the hour is counted for the coming date', winter === '0 16:00-17:00 English club' && r.lessons.map(key).join() === '0 15:00-16:00 English club', `${winter} / ${r.lessons.map(key).join()}`);
r = await parse(kyiv, event('DTSTART;TZID=America/New_York:20260105T233000', 'DTEND;TZID=America/New_York:20260106T001500', 'RRULE:FREQ=WEEKLY;BYDAY=MO', 'SUMMARY:Late'));
check('a late Monday lesson far away lands on Tuesday morning here', r.lessons.map(key).join() === '1 06:30-07:15 Late', r.lessons.map(key).join());
r = await parse(kyiv, event('DTSTART;TZID="(UTC+02:00) Kyiv: Helsinki":20261207T110000', 'DTEND;TZID="(UTC+02:00) Kyiv: Helsinki":20261207T114500', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Outlook'));
check('an unknown zone name is read as the device\'s own time', r.lessons.map(key).join() === '0 11:00-11:45 Outlook', r.lessons.map(key).join());
r = await parse(kyiv, event('DTSTART:20261207T120000', 'RRULE:FREQ=DAILY', 'SUMMARY:Щодня'));
check('a daily event without an end gives seven 45-minute lessons', r.lessons.length === 7 && r.lessons.every((l) => l.start === '12:00' && l.end === '12:45'), r.lessons.map(key).join(' | '));
r = await parse(kyiv, event('DTSTART:20261212T233000', 'DTEND:20261213T003000', 'SUMMARY:Пізно'));
check('an event that runs past midnight ends at 23:59', r.lessons.map(key).join() === '5 23:30-23:59 Пізно', r.lessons.map(key).join());
r = await parse(kyiv, event('DTSTART:20261212T100000', 'DTEND:20261212T110000', 'SUMMARY:' + 'Дуже довга назва уроку '.repeat(5)));
check('a long name is cut to 40 characters', r.lessons.length === 1 && r.lessons[0].title.length <= 40 && r.lessons[0].title.startsWith('Дуже довга назва'), r.lessons[0]?.title);
r = await parse(kyiv, event('DTSTART:20261212T100000', 'DTEND:20261212T110000', 'SUMMARY:Сайт', 'URL:javascript:alert(1)', 'LOCATION:javascript:alert(2)', 'DESCRIPTION:ftp://example.org/x'));
check('only ordinary web links are taken', r.lessons.length === 1 && r.lessons[0].link === undefined, String(r.lessons[0]?.link));
r = await parse(kyiv, 'Привіт, це просто текст');
check('plain text is not a calendar', r.calendar === false && r.lessons.length === 0);
r = await parse(kyiv, 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR');
check('an empty calendar has no events', r.calendar === true && r.events === 0 && r.lessons.length === 0);
const many = ['BEGIN:VCALENDAR'];
for (let i = 0; i < 400; i++) many.push('BEGIN:VEVENT', `DTSTART:202612${pad(9 + (i % 7))}T${pad(8 + (i % 10))}${pad(i % 60)}00`, 'DURATION:PT20M', `SUMMARY:Подія ${i}`, 'END:VEVENT');
many.push('END:VCALENDAR');
r = await parse(kyiv, many.join('\n'));
check('no more than 150 lessons come from one file', r.lessons.length === 150 && r.more === true, `${r.lessons.length}, more ${r.more}`);

// ---------------------------------------------------------------- the schedule as a file
const mine = [
  { id: 'l1', day: 0, start: '09:00', end: '09:45', title: 'Алгебра, 9-Б; група\\2', link: 'https://meet.google.com/abc-defg-hij' },
  { id: 'l2', day: 2, start: '13:10', end: '13:55', title: 'Дуже довга назва уроку аж на сорок букв!' },
  { id: 'l3', day: 6, start: '18:00', end: '19:30', title: 'Гітара' },
];
const out = await kyiv.evaluate((ls) => window.__ics.exportIcs(ls, { now: new Date(2026, 11, 9, 12, 0), name: 'Затишок — розклад' }), mine);
const lines = out.split('\r\n');
check('file: a calendar with three weekly events', lines[0] === 'BEGIN:VCALENDAR' && out.endsWith('END:VCALENDAR\r\n') && (out.match(/BEGIN:VEVENT/g) ?? []).length === 3 && (out.match(/RRULE:FREQ=WEEKLY/g) ?? []).length === 3);
check('file: lessons start on their next dates, in the device\'s time zone', /DTSTART;TZID=Europe\/(Kyiv|Kiev):20261214T090000\r\n/.test(out) && /DTSTART;TZID=Europe\/(Kyiv|Kiev):20261209T131000\r\n/.test(out) && /DTEND;TZID=Europe\/(Kyiv|Kiev):20261213T193000\r\n/.test(out), lines.filter((l) => l.startsWith('DT') && !l.startsWith('DTSTAMP')).join(' '));
check('file: commas, semicolons and backslashes in a name are escaped', out.includes('SUMMARY:Алгебра\\, 9-Б\\; група\\\\2'));
check('file: no line is longer than 75 bytes', lines.every((l) => Buffer.byteLength(l) <= 75), String(Math.max(...lines.map((l) => Buffer.byteLength(l)))));
check('file: the lesson link is written', out.includes('URL:https://meet.google.com/abc-defg-hij') && out.includes('DESCRIPTION:https://meet.google.com/abc-defg-hij'));
r = await parse(kyiv, out);
check('file: reading it back gives the same schedule', JSON.stringify(r.lessons.map(key)) === JSON.stringify(mine.map(key)), r.lessons.map(key).join(' | '));
r = await parse(berlin, out);
check('file: in another time zone the lessons move by the difference', r.lessons.map((l) => `${l.day} ${l.start}`).join() === '0 08:00,2 12:10,6 17:00', r.lessons.map((l) => `${l.day} ${l.start}`).join());
const utc = await kyiv.evaluate((ls) => window.__ics.exportIcs(ls, { now: new Date(2026, 11, 9, 12, 0), zone: 'UTC' }), mine);
check('file: on a device set to UTC the times are written as UTC', utc.includes('DTSTART:20261214T090000Z') && !utc.includes('TZID'));

const g = new URL(await kyiv.evaluate((l) => window.__ics.gcalLink(l, { now: new Date(2026, 11, 9, 12, 0) }), mine[0]));
check(
  'google link: opens a filled-in weekly event',
  g.origin === 'https://calendar.google.com' && g.pathname === '/calendar/render' && g.searchParams.get('action') === 'TEMPLATE' && g.searchParams.get('text') === mine[0].title && g.searchParams.get('dates') === '20261214T090000/20261214T094500' && g.searchParams.get('recur') === 'RRULE:FREQ=WEEKLY' && g.searchParams.get('details') === mine[0].link && /^Europe\/(Kyiv|Kiev)$/.test(g.searchParams.get('ctz') ?? ''),
  g.search.slice(0, 200),
);

// ---------------------------------------------------------------- in the app
// dates around the page's real "today"
const today = await kyiv.evaluate(() => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth(), d.getDate()];
});
const at = (plus) => new Date(today[0], today[1], today[2] + plus);
const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const dayOf = (d) => (d.getDay() + 6) % 7;
const live = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  `DTSTART;TZID=Europe/Kiev:${ymd(at(-91))}T083000`,
  `DTEND;TZID=Europe/Kiev:${ymd(at(-91))}T091500`,
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',
  'SUMMARY:Алгебра',
  'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij',
  'END:VEVENT',
  'BEGIN:VEVENT',
  `DTSTART;TZID=Europe/Kiev:${ymd(at(1))}T150000`,
  `DTEND;TZID=Europe/Kiev:${ymd(at(1))}T160000`,
  'SUMMARY:Контрольна',
  'END:VEVENT',
  'BEGIN:VEVENT',
  `DTSTART;VALUE=DATE:${ymd(at(2))}`,
  'SUMMARY:Свято',
  'END:VEVENT',
  'BEGIN:VEVENT',
  `DTSTART;TZID=Europe/Kiev:${ymd(at(-200))}T100000`,
  `DTEND;TZID=Europe/Kiev:${ymd(at(-200))}T110000`,
  `RRULE:FREQ=WEEKLY;UNTIL=${ymd(at(-60))}T215959Z`,
  'SUMMARY:Минулий курс',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');
const file = (name, text) => ({ name, mimeType: 'text/calendar', buffer: Buffer.from(text, 'utf8') });

await dock(kyiv, 3);
const card = kyiv.locator('.card', { has: kyiv.locator('.ics-out') });
await kyiv.locator('.card', { hasText: 'Шкільний щоденник' }).locator('select').selectOption('eschool');
check('panel: a chosen school diary gets a button that opens it', (await kyiv.locator('.diary-open').getAttribute('href')) === 'https://eschool-ua.com/login');
check('panel: the calendar card is there, saving is off while the schedule is empty', (await card.count()) === 1 && (await kyiv.locator('.ics-out').isDisabled()));
await kyiv.locator('.ics-picker').setInputFiles(file('school.ics', live));
await kyiv.locator('.ics-note').waitFor({ timeout: 4000 }).catch(() => {});
let note = await kyiv.locator('.ics-note').innerText().catch(() => '');
let have = await stored(kyiv);
check('panel: four lessons come from the file, two events are left out', have.length === 4 && note.includes('Додано уроків: 4') && note.includes('Пропущено подій: 2'), `${have.length} | ${note}`);
check('panel: the one-time lesson is on tomorrow\'s day', have.some((l) => l.title === 'Контрольна' && l.day === dayOf(at(1)) && l.start === '15:00' && l.end === '16:00'), have.map(key).join(' | '));
await kyiv.locator('.seg .seg-opt').nth(0).click();
const monday = kyiv.locator('.lesson', { hasText: 'Алгебра' });
check('panel: Monday shows the lesson with its time and a Join button', (await monday.count()) === 1 && (await monday.innerText()).includes('08:30') && (await monday.locator('a').getAttribute('href')) === 'https://meet.google.com/abc-defg-hij', await monday.innerText().catch(() => 'none'));
mkdirSync('shots/test', { recursive: true });
await kyiv.screenshot({ path: 'shots/test/calendar-panel.png' });

await kyiv.locator('.ics-picker').setInputFiles(file('school.ics', live));
await kyiv.waitForFunction(() => document.querySelector('.ics-note')?.textContent?.includes('вже є'), null, { timeout: 4000 }).catch(() => {});
note = await kyiv.locator('.ics-note').innerText().catch(() => '');
check('panel: the same file again adds nothing', (await stored(kyiv)).length === 4 && note.includes('вже є в розкладі'), note);
await kyiv.locator('.ics-picker').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Привіт, це не календар') });
await kyiv.waitForFunction(() => document.querySelector('.ics-note')?.textContent?.includes('не схоже'), null, { timeout: 4000 }).catch(() => {});
note = await kyiv.locator('.ics-note').innerText().catch(() => '');
check('panel: a file that is not a calendar is refused kindly', (await stored(kyiv)).length === 4 && note.includes('не схоже на файл календаря') && (await kyiv.locator('.ics-note.bad-text').count()) === 1, note);

const [download] = await Promise.all([kyiv.waitForEvent('download', { timeout: 8000 }), kyiv.locator('.ics-out').click()]);
const saved = readFileSync(await download.path(), 'utf8');
check('panel: the schedule is saved as zatyshok-rozklad.ics with four weekly events', download.suggestedFilename() === 'zatyshok-rozklad.ics' && (saved.match(/BEGIN:VEVENT/g) ?? []).length === 4 && (saved.match(/RRULE:FREQ=WEEKLY/g) ?? []).length === 4 && saved.includes('X-WR-CALNAME:Затишок — розклад'), download.suggestedFilename());

// someone else takes the saved file
const other = await open('calo' + Date.now(), { phone: true });
await dock(other, 3);
await other.locator('.ics-picker').setInputFiles(file('zatyshok-rozklad.ics', saved));
await other.locator('.ics-note').waitFor({ timeout: 4000 }).catch(() => {});
const theirs = await stored(other);
check('panel: the saved file opens on another device with the same lessons', JSON.stringify(theirs.map(key).sort()) === JSON.stringify(have.map(key).sort()), theirs.map(key).join(' | '));
await other.locator('.how summary').click();
await other.locator('.how').scrollIntoViewIfNeeded();
await other.waitForTimeout(200);
const wide = await other.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check('phone: the card and the how-to fit the screen', !wide && (await other.locator('.how li').count()) === 5);
await other.screenshot({ path: 'shots/test/calendar-phone.png' });

// the link to Google Calendar in the lesson form
await kyiv.locator('.lesson .icon-btn[aria-label^="Змінити"]').first().click();
const gl = kyiv.locator('a.gcal-link');
const href = (await gl.count()) ? new URL(await gl.getAttribute('href')) : null;
check(
  'panel: an open lesson has the "add to Google Calendar" link',
  !!href && href.origin === 'https://calendar.google.com' && href.searchParams.get('text') === 'Алгебра' && /^\d{8}T083000\/\d{8}T091500$/.test(href.searchParams.get('dates') ?? '') && href.searchParams.get('recur') === 'RRULE:FREQ=WEEKLY' && (await gl.getAttribute('target')) === '_blank' && (await gl.getAttribute('rel')).includes('noopener'),
  href ? href.search.slice(0, 160) : 'no link',
);
await kyiv.getByLabel('Початок').fill('10:15');
await kyiv.getByLabel('Кінець').fill('11:00');
const moved = (await gl.count()) ? new URL(await gl.getAttribute('href')).searchParams.get('dates') : '';
check('panel: the link follows the time typed in the form', /T101500\/\d{8}T110000$/.test(moved ?? ''), moved ?? '');

// a Kyiv schedule opened in Berlin
await dock(berlin, 3);
await berlin.locator('.ics-picker').setInputFiles(file('school.ics', live));
await berlin.locator('.ics-note').waitFor({ timeout: 4000 }).catch(() => {});
const there = await stored(berlin);
check('panel: in Berlin the same file gives lessons an hour earlier', there.length === 4 && there.filter((l) => l.title === 'Алгебра').every((l) => l.start === '07:30' && l.end === '08:15'), there.map(key).join(' | '));

console.log(results.every(Boolean) ? `ALL ${results.length} CHECKS PASSED` : `${results.filter((x) => !x).length} of ${results.length} CHECKS FAILED`);
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
