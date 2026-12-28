// Small things that make the app nicer, mostly on phones (?net=local, offline): a photo of the room, quick
// reactions, the screen kept on during focus, the home-screen icon, sharing through the phone's own sheet,
// a phone held sideways, no pull-to-refresh.
//   node tools/extras-test.mjs [--url=http://localhost:5173/]
// The phone's share sheet and screen lock do not exist in a headless browser: the test puts stand-ins in their
// place and checks what the app asks of them.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const run = Date.now();
const results = [];
const check = (name, ok, extra = '') => {
  results.push(!!ok);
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
const seed = (profile, nick, avatar) => [
  'zatyshok:v1:' + profile,
  JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk', autoLife: false, kindness: false }, version: 1 }),
];
const errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });

/** Stand-ins for what only a real phone has: the screen lock and the share sheet. They note what was asked. */
const standIns = () => {
  window.__wake = [];
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async (type) => {
        window.__wake.push('request:' + type);
        const lock = { release: async () => (window.__wake.push('release'), lock.gone?.()), addEventListener: (_t, fn) => (lock.gone = fn) };
        return lock;
      },
    },
  });
  window.__shared = [];
  navigator.canShare = () => true;
  navigator.share = async (data) => {
    window.__shared.push({ title: data.title ?? '', text: data.text ?? '', url: data.url ?? '', files: (data.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size })) });
  };
};
async function context(opts, { share = false } = {}) {
  const ctx = await browser.newContext({ locale: 'uk-UA', ...opts });
  await ctx.addInitScript(standIns);
  if (!share)
    await ctx.addInitScript(() => {
      delete navigator.share;
      delete navigator.canShare;
    });
  return ctx;
}
async function open(ctx, profile, nick, avatar, hash = '') {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log('[pageerror]', e.message)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket|Failed to load resource/.test(m.text()) && (errors.push(m.text()), console.log('[error]', m.text().slice(0, 200))));
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed(profile, nick, avatar));
  await page.goto(`${base}?net=local&profile=${profile}${hash}`);
  await page.waitForSelector('.dock');
  await page.waitForTimeout(900);
  return page;
}
const live = (p, f) =>
  p.evaluate((src) => {
    const { app, live } = window.__stores;
    return new Function('live', 'app', `return (${src})`)(live.getState(), app.getState());
  }, f);
const closePanel = (p) => p.evaluate(() => window.__stores.live.setState({ panel: null }));
const wake = (p) => p.evaluate(() => window.__wake.join(','));
/** Width and height written in a PNG file. */
const pngSize = (buf) => (buf.subarray(1, 4).toString() === 'PNG' ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : [0, 0]);

// ================================================================ a computer
const desk = await context({ viewport: { width: 1280, height: 860 } });
const a = await open(desk, 'xa' + run, 'Оля', 'olya');
mkdirSync('shots/test', { recursive: true });

// ---- a photo of the room
check('the room has a camera button', (await a.locator('.photo-fab').count()) === 1 && (await a.locator('.photo-fab').getAttribute('aria-label')) === 'Сфотографувати кімнату');
const [download] = await Promise.all([a.waitForEvent('download', { timeout: 8000 }), a.locator('.photo-fab').click()]);
const said = await until(async () => ((await live(a, 'live.toast?.text')) ?? '').includes('Фото кімнати збережено'), 4000);
const photo = readFileSync(await download.path());
writeFileSync('shots/test/extras-photo.png', photo);
const [pw, ph] = pngSize(photo);
check('it saves a PNG picture of the room', download.suggestedFilename() === 'zatyshok-kimnata.png' && pw === 960 * 2 + 48 && ph === 480 * 2 + 100, `${pw}×${ph}, ${Math.round(photo.length / 1024)} KB`);
const colours = await a.evaluate(async (bytes) => {
  const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d');
  g.drawImage(bmp, 0, 0);
  const seen = new Set();
  for (let y = 40; y < bmp.height - 110; y += 23) for (let x = 40; x < bmp.width - 40; x += 29) seen.add(g.getImageData(x, y, 1, 1).data.slice(0, 3).join());
  // the strip under the picture carries the name of the app: some of its pixels are the brand's light colour
  const foot = g.getImageData(24, bmp.height - 70, 260, 60).data;
  let name = 0;
  for (let i = 0; i < foot.length; i += 4) if (foot[i] > 200 && foot[i + 1] > 180 && foot[i + 2] > 120) name++;
  return { room: seen.size, name };
}, [...photo]);
check('…with the room in it and the name of the app under it', colours.room > 40 && colours.name > 200, JSON.stringify(colours));
check('…and says so', said);
await a.locator('.dock .dock-btn').nth(0).click();
await a.waitForTimeout(400);
const [inEdit] = await Promise.all([a.waitForEvent('download', { timeout: 8000 }), a.locator('.photo-fab').click()]);
check('a photo can be taken while furnishing too', pngSize(readFileSync(await inEdit.path()))[0] === pw && (await a.evaluate(() => window.__game.engine.probe().editMode ?? true)) !== false);
await closePanel(a);

// ---- the screen stays on while it matters
check('nothing keeps the screen on while nothing is going on', (await wake(a)) === '');
await a.evaluate(() => window.__stores.app.getState().startTimer('focus', 25));
check('a focus timer asks to keep the screen on', await until(async () => (await wake(a)) === 'request:screen'), await wake(a));
await a.evaluate(() => window.__stores.app.getState().stopTimer());
check('…and lets go when the timer stops', await until(async () => (await wake(a)) === 'request:screen,release'), await wake(a));
await a.locator('.top-btn[aria-label="Налаштування"]').click();
const sw = a.locator('.side label.check-row', { hasText: 'Не гасити екран' });
await sw.scrollIntoViewIfNeeded();
await sw.click();
check('the settings have a switch for it', await until(async () => (await live(a, 'app.keepAwake')) === false));
await a.evaluate(() => window.__stores.app.getState().startTimer('focus', 25));
await a.waitForTimeout(700);
check('with the switch off the screen is left alone', (await wake(a)) === 'request:screen,release', await wake(a));
await sw.click();
check('switching it on in the middle of a timer keeps the screen on at once', await until(async () => (await wake(a)) === 'request:screen,release,request:screen'), await wake(a));
await a.evaluate(() => window.__stores.app.getState().stopTimer());
await until(async () => (await wake(a)).endsWith('release'));
await closePanel(a);

// ---- quick reactions, with a friend in the room
await a.locator('.dock .dock-btn').nth(7).click();
await a.locator('.side').getByRole('radio', { name: 'Кімната', exact: true }).click();
await a.getByRole('button', { name: 'Відкрити кімнату для друзів' }).click();
await a.locator('#invite-link').waitFor({ timeout: 6000 });
const code = decodeURIComponent((await a.locator('#invite-link').inputValue()).split('#/r/')[1]);
check('an open room keeps the screen on too', await until(async () => (await wake(a)).endsWith('request:screen')), await wake(a));
check('a computer without a share sheet shows no "send in a messenger" button', (await a.locator('.share-btn').count()) === 0);
await closePanel(a);
const b = await open(desk, 'xb' + run, 'Тарас', 'taras', '#/r/' + encodeURIComponent(code));
await b.locator('.top-btn.is-home').waitFor({ timeout: 8000 });
await until(async () => Object.keys(await live(a, 'live.peers')).length === 1);
await a.locator('.chat-fab').click();
const reactions = a.locator('.chat-react button');
check('the chat has a row of quick reactions', (await reactions.count()) === 7 && (await reactions.first().innerText()) === '👋');
const logBefore = await live(a, 'live.chat.length');
await reactions.first().click();
check('a tap shows the emoji over the avatar', await until(async () => (await a.locator('.who-say.is-emoji').allTextContents()).includes('👋')));
check('…the friend sees it too, big', await until(async () => (await b.locator('.who-say.is-emoji').allTextContents()).includes('👋')) && (await b.locator('.who-say.is-emoji').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))) >= 24);
await a.waitForTimeout(400);
check('…and nothing is written into the chat', (await live(a, 'live.chat.length')) === logBefore && !(await live(b, 'live.chat.map((m) => m.text).join("")')).includes('👋'));
for (let i = 0; i < 12; i++) await reactions.nth(i % 7).click();
await a.waitForTimeout(300);
check('a burst of reactions does no harm', !errors.length && (await a.locator('.who-say').count()) >= 1);
await b.locator('.chat-fab').click();
await b.locator('.chat-text').fill('Привіт');
await b.locator('.chat-text').press('Enter');
check('an ordinary message keeps its ordinary bubble', await until(async () => (await a.locator('.who-say:not(.is-emoji)').allTextContents()).includes('Привіт')));
await a.screenshot({ path: 'shots/test/extras-reactions.png' });

// ---- the home-screen icon, no pull-to-refresh
const site = await a.evaluate(async () => {
  const link = document.querySelector('link[rel="manifest"]');
  const m = await (await fetch(link.href)).json();
  const icons = [];
  for (const i of m.icons) {
    const r = await fetch(new URL(i.src, link.href));
    icons.push(`${r.ok}|${r.headers.get('content-type')}|${i.sizes}`);
  }
  const touch = await fetch(document.querySelector('link[rel="apple-touch-icon"]').href);
  return { name: m.short_name, display: m.display, icons, touch: `${touch.ok}|${touch.headers.get('content-type')}`, pull: getComputedStyle(document.documentElement).overscrollBehaviorY };
});
check('the site has a name and icons for the home screen', site.name === 'Затишок' && site.icons.join() === 'true|image/png|192x192,true|image/png|512x512' && site.touch === 'true|image/png', JSON.stringify(site));
check('…and opens as an ordinary browser page, so the room saved in the browser is the one that is shown', site.display === 'browser');
check('pulling the page down does not reload it', site.pull === 'none', site.pull);
await desk.close();

// ================================================================ a phone, upright
const phone = await context({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, { share: true });
const p = await open(phone, 'xp' + run, 'Мія', 'mia');
let downloads = 0;
p.on('download', () => downloads++);
await p.locator('.photo-fab').tap();
check('phone: the camera opens the share sheet with the picture', await until(async () => (await p.evaluate(() => window.__shared.length)) === 1));
const shared = await p.evaluate(() => window.__shared[0]);
check('…a PNG file of the room, and no file is dropped into downloads', shared.files.length === 1 && shared.files[0].name === 'zatyshok-kimnata.png' && shared.files[0].type === 'image/png' && shared.files[0].size > 10_000 && downloads === 0, JSON.stringify(shared.files));
const fab = await p.evaluate(() => {
  const r = document.querySelector('.photo-fab').getBoundingClientRect();
  return { size: Math.min(r.width, r.height), inside: r.right <= window.innerWidth && r.left >= 0 };
});
check('…the button is finger-sized and on the screen', fab.size >= 40 && fab.inside, JSON.stringify(fab));
await p.locator('.dock .dock-btn').nth(7).tap();
await p.locator('.side').getByRole('radio', { name: 'Друзі', exact: true }).tap();
await p.getByRole('button', { name: 'Створити посилання' }).tap();
const shareFriend = p.locator('.side .share-btn');
await shareFriend.scrollIntoViewIfNeeded();
await shareFriend.tap();
check('phone: a friend link goes to the share sheet', await until(async () => (await p.evaluate(() => window.__shared.length)) === 2) && (await p.evaluate(() => window.__shared[1].url)).includes('#/f/'), await p.evaluate(() => JSON.stringify(window.__shared[1] ?? {})));
await p.locator('.side').getByRole('radio', { name: 'Кімната', exact: true }).tap();
await p.getByRole('button', { name: 'Відкрити кімнату для друзів' }).tap();
await p.locator('#invite-link').waitFor({ timeout: 6000 });
await p.locator('.side .share-btn').tap();
const roomShare = await p.evaluate(() => window.__shared[2] ?? {});
check('phone: so does the invitation to the room, with a line of text', (roomShare.url ?? '').includes('#/r/') && /Мія кличе до своєї кімнати/.test(roomShare.text ?? ''), JSON.stringify(roomShare));
await closePanel(p);
await p.locator('.chat-fab').tap();
const row = await p.evaluate(() => {
  const r = [...document.querySelectorAll('.chat-react button')].map((el) => el.getBoundingClientRect());
  return { tall: Math.min(...r.map((x) => x.height)), inside: r.every((x) => x.right <= window.innerWidth && x.left >= 0), page: document.documentElement.scrollWidth <= window.innerWidth + 1 };
});
check('phone: the reactions are finger-sized and fit', row.tall >= 36 && row.inside && row.page, JSON.stringify(row));
await p.screenshot({ path: 'shots/test/extras-phone.png' });
await phone.close();

// ================================================================ a phone held sideways
for (const [w, h] of [[844, 390], [667, 375]]) {
  const side = await context({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const s = await open(side, `xs${w}` + run, 'Дан', 'dan');
  await s.locator('.dock .dock-btn').nth(3).tap();
  await s.waitForTimeout(500);
  const lay = await s.evaluate(() => {
    // (the room may be wider than its place and scroll sideways there: what counts is the part that shows)
    const place = document.querySelector('.room-wrap').getBoundingClientRect();
    const canvas = document.querySelector('.room canvas').getBoundingClientRect();
    const room = [Math.round(Math.min(place.right, canvas.right) - Math.max(place.left, canvas.left)), Math.round(Math.min(place.bottom, canvas.bottom) - Math.max(place.top, canvas.top))];
    const panel = document.querySelector('.side').getBoundingClientRect();
    const btns = [...document.querySelectorAll('.dock .dock-btn')].map((el) => el.getBoundingClientRect());
    return { room, beside: panel.left >= place.right - 2 && panel.right <= window.innerWidth + 1, panel: Math.round(panel.height), rail: document.querySelector('.dock').getBoundingClientRect().right <= place.left + 1 && btns.every((b) => b.top >= 0 && b.bottom <= window.innerHeight && b.width >= 40 && b.height >= 40), page: document.documentElement.scrollWidth <= window.innerWidth + 1 && document.documentElement.scrollHeight <= window.innerHeight + 1 };
  });
  check(`sideways ${w}×${h}: the panel stands beside the room, which stays in view, the menu is a rail of finger-sized icons at the left`, lay.beside && lay.room[0] >= 250 && lay.room[1] >= 150 && lay.panel >= 180 && lay.rail && lay.page, JSON.stringify(lay));
  if (w === 844) await s.screenshot({ path: 'shots/test/extras-sideways.png' });
  await side.close();
}

check('no errors on the pages', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
