// The chat between friends, end to end (?net=local: same-browser channel, offline): free text, links, copying,
// the safe-chat switch, files and pictures, the voice-call link, and the invitation in Discord.
//   node tools/chat-test.mjs [--phone] [--url=http://localhost:5173/]
// Nothing is sent to Discord: requests to it are caught here and answered by the test itself.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const phone = process.argv.includes('--phone');
const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const q = (profile) => `?net=local&profile=${profile}`;
const run = Date.now();
const seed = (profile, nick, avatar) => [
  'zatyshok:v1:' + profile,
  JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true }, lightMode: 'evening', lang: 'uk', autoLife: false, kindness: false }, version: 1 }),
];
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

/** A real little PNG picture, w × h, one colour. */
function png(w, h, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3).map((_, i) => [r, g, b][i % 3])]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({
  viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 },
  ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  locale: 'uk-UA',
});
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});

// Discord is never reached: what would go to it is kept here
const discord = [];
let discordAnswer = 'ok';
await ctx.route(/^https:\/\/(?:[\w-]+\.)?discord(?:app)?\.com\//, async (route) => {
  const req = route.request();
  discord.push({ url: req.url(), method: req.method(), body: req.postData() ?? '', type: req.headers()['content-type'] ?? '' });
  if (discordAnswer === 'down') return route.abort();
  await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' });
});
const outside = [];
ctx.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith(base) && !u.startsWith('blob:') && !u.startsWith('data:')) outside.push(u);
});

const errors = [];
const toasts = { A: [], B: [] };
const pages = {};
for (const [tag, p, nick, avatar] of [
  ['A', 'ca' + run, 'Оля', 'olya'],
  ['B', 'cb' + run, 'Тарас', 'taras'],
]) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket|Failed to load resource/.test(m.text()) && (errors.push(m.text()), console.log(`[${tag} error]`, m.text().slice(0, 200))));
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed(p, nick, avatar));
  await page.exposeFunction('__toast', (text) => toasts[tag].push(text));
  await page.addInitScript(() => {
    const hook = () => {
      const s = window.__stores;
      if (!s) return setTimeout(hook, 50);
      s.live.subscribe((n, o) => n.toast && n.toast !== o.toast && window.__toast(n.toast.text));
    };
    hook();
  });
  pages[tag] = { page, profile: p };
}
const a = pages.A.page;
const b = pages.B.page;
const toasted = (tag, re) => until(async () => toasts[tag].some((t) => re.test(t)));
const press = (loc) => (phone ? loc.tap() : loc.click());
const live = (p, f) =>
  p.evaluate((src) => {
    const { app, live } = window.__stores;
    return new Function('live', 'app', `return (${src})`)(live.getState(), app.getState());
  }, f);
const closePanel = (p) => p.evaluate(() => window.__stores.live.setState({ panel: null }));
const openChat = async (p) => {
  if (!(await p.locator('.chat-form').count())) await press(p.locator('.chat-fab'));
  await p.locator('.chat-form').waitFor();
};
const say = async (p, text) => {
  await openChat(p);
  await p.locator('.chat-text').fill(text);
  await p.locator('.chat-text').press('Enter');
};
const log = (p) => p.locator('.chat-log').innerText();
const pick = (p, files) => p.locator('.chat-picker').setInputFiles(files);

// ---------------------------------------------------------------- Olya opens her room
await a.goto(base + q(pages.A.profile));
await a.waitForSelector('.dock');
await a.waitForTimeout(800);
await press(a.locator('.dock .dock-btn').nth(7));
await press(a.locator('.side').getByRole('radio', { name: 'Кімната', exact: true }));
await press(a.getByRole('button', { name: 'Відкрити кімнату для друзів' }));
await a.locator('#invite-link').waitFor({ timeout: 6000 });
const link = await a.locator('#invite-link').inputValue();
const code = decodeURIComponent(link.split('#/r/')[1]);
if (phone) {
  // (a headless desktop browser has no share sheet; the phone-shaped one is given a stand-in to see what would be shared)
  check('phone: a "send in a messenger" button is offered only where the device can share', (await a.locator('.share-btn').count()) === (await a.evaluate(() => typeof navigator.share === 'function') ? 1 : 0));
}
await closePanel(a);

// alone in the room: a file has nobody to go to
await openChat(a);
await pick(a, { name: 'alone.txt', mimeType: 'text/plain', buffer: Buffer.from('сам') });
check('alone in the room, a file is not sent and a hint explains why', (await toasted('A', /нема кому отримати/)) && (await live(a, 'live.chat.filter((m) => m.file).length')) === 0);

await b.goto(base + q(pages.B.profile) + '#/r/' + encodeURIComponent(code));
await b.locator('.banner').waitFor({ timeout: 8000 });
check('Taras comes in', await until(async () => Object.keys(await live(a, 'live.peers')).length === 1 && Object.keys(await live(b, 'live.peers')).length === 1));

// ---------------------------------------------------------------- free text, links, copying
const LONG = 'Дивись, це довге повідомлення: ' + 'конспект з історії '.repeat(30).trim();
await say(a, 'Мій номер 093 123 45 67, пиши. Ось сайт: https://example.com/page?x=1.');
await say(a, LONG);
await openChat(b);
check('a phone number and a link arrive as written', await until(async () => (await log(b)).includes('093 123 45 67') && (await log(b)).includes('https://example.com/page?x=1')));
const anchor = b.locator('.chat-log a[href="https://example.com/page?x=1"]');
check('…the address is a link that opens in a new tab', (await anchor.count()) === 1 && (await anchor.getAttribute('target')) === '_blank' && /noopener/.test((await anchor.getAttribute('rel')) ?? '') && (await anchor.innerText()) === 'https://example.com/page?x=1');
check('a long message arrives whole', (await live(b, 'live.chat.map((m) => m.text)')).includes(LONG), `${LONG.length} characters`);
check('…and the bubble over the avatar is a short one', await until(async () => (await a.locator('.who-say').allTextContents()).some((t) => t.length > 0 && t.length <= 141)));
await say(a, '<img src=x onerror="window.__xss=1"> <b>жирно</b> javascript:alert(1)');
check('markup in a message stays plain text', (await until(async () => (await log(b)).includes('<img src=x'))) && (await b.locator('.chat-log img').count()) === 0 && (await b.evaluate(() => window.__xss)) === undefined && (await b.locator('.chat-log a[href^="javascript"]').count()) === 0);

await say(b, 'Привіт! Тримай: https://meet.google.com/abc-defg-hij');
await until(async () => (await log(a)).includes('Тримай'));
const mine = a.locator('.chat-msg', { hasText: 'Тримай' });
await press(mine.locator('.chat-copy'));
check('a message can be copied', (await toasted('A', /Скопійовано/)) && (await a.evaluate(() => navigator.clipboard.readText())) === 'Привіт! Тримай: https://meet.google.com/abc-defg-hij');
// without the clipboard of a secure page (plain http on the home network), the old way still copies
const oldWay = await a.evaluate(async () => {
  const real = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  let asked = '';
  const exec = document.execCommand.bind(document);
  document.execCommand = (cmd) => ((asked = cmd + ':' + (document.activeElement?.value ?? '')), exec(cmd));
  [...document.querySelectorAll('.chat-msg')].find((el) => el.textContent.includes('Тримай')).querySelector('.chat-copy').click();
  await new Promise((r) => setTimeout(r, 200));
  delete navigator.clipboard;
  if (real) Object.defineProperty(Navigator.prototype, 'clipboard', real);
  document.execCommand = exec;
  return asked;
});
check('…also where the browser has no clipboard for pages', oldWay === 'copy:Привіт! Тримай: https://meet.google.com/abc-defg-hij', oldWay);

// ---------------------------------------------------------------- the safe chat is a switch
await press(b.locator('.top-btn[aria-label="Налаштування"]'));
const safeSwitch = b.locator('.side label.check-row', { hasText: 'Безпечний чат' });
await safeSwitch.scrollIntoViewIfNeeded();
await press(safeSwitch);
check('the safe chat is switched on in the settings', await until(async () => (await live(b, 'app.chatSafe')) === true));
await closePanel(b);
await say(a, 'подзвони 093 123 45 67 або глянь https://example.org/secret');
await openChat(b);
check('with the safe chat on, a number and a link written to Taras are hidden', await until(async () => /подзвони •••.*•••/.test(await log(b)) && !(await log(b)).includes('example.org')), (await log(b)).split('\n').slice(-1)[0]);
check('…Olya, who has it off, still sees her own words', (await log(a)).includes('https://example.org/secret'));
await say(b, 'мій телеграм https://t.me/taras і номер 0671234567');
check('…and what Taras writes goes out already hidden', await until(async () => /мій телеграм •••/.test(await log(a)) && !(await log(a)).includes('t.me/taras') && !(await log(a)).includes('0671234567')), (await log(a)).split('\n').slice(-1)[0]);
await b.evaluate(() => window.__stores.app.getState().setChatSafe(false));

// ---------------------------------------------------------------- files
const photo = png(64, 40, [240, 160, 60]);
const before = await live(a, 'live.chat.length');
await openChat(b);
await pick(b, { name: 'котик.png', mimeType: 'image/png', buffer: photo });
const pic = a.locator('.chat-file', { hasText: 'котик.png' });
check('a picture sent by Taras shows up at Olya\'s', await until(async () => (await pic.locator('img.chat-pic').count()) === 1 && (await pic.locator('img.chat-pic').evaluate((el) => el.complete && el.naturalWidth)) === 64), `${await live(a, 'live.chat.length')} messages (was ${before})`);
check('…with a way to save it under its name', (await pic.locator('a.chat-save').getAttribute('download')) === 'котик.png' && ((await pic.locator('a.chat-save').getAttribute('href')) ?? '').startsWith('blob:'));
check('…and Taras sees his own picture too', await until(async () => (await b.locator('.chat-file.me', { hasText: 'котик.png' }).locator('img.chat-pic').count()) === 1));
const same = await a.evaluate(async () => {
  const f = window.__stores.live.getState().chat.find((m) => m.file?.name === 'котик.png').file;
  const buf = new Uint8Array(await (await fetch(f.url)).arrayBuffer());
  return [buf.length, buf[0], buf[1], buf[2], buf[3], f.size, f.picture].join();
});
check('…byte for byte', same === [photo.length, 0x89, 0x50, 0x4e, 0x47, photo.length, true].join(), same);

const notes = 'Конспект: Хмельниччина 1648–1657.\n'.repeat(60);
await pick(a, { name: 'Конспект з історії.txt', mimeType: 'text/plain', buffer: Buffer.from(notes, 'utf8') });
const doc = b.locator('.chat-file', { hasText: 'Конспект з історії.txt' });
check('a document sent by Olya reaches Taras', await until(async () => (await doc.locator('a.chat-save').count()) === 1) && (await doc.locator('img').count()) === 0 && /KB/.test(await doc.innerText()), await doc.innerText().catch(() => ''));
const got = await b.evaluate(async () => {
  const f = window.__stores.live.getState().chat.find((m) => m.file?.name === 'Конспект з історії.txt').file;
  return (await fetch(f.url)).text();
});
check('…with the same text inside', got === notes);

// a web page or an SVG sent as a file must not run or draw as one
await pick(a, [
  { name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('<script>window.opener && (window.opener.__owned = 1)</script><h1>hi</h1>') },
  { name: 'art.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="window.__svg=1"><rect width="9" height="9"/></svg>') },
]);
const kinds = async () =>
  b.evaluate(async () => {
    const out = {};
    for (const m of window.__stores.live.getState().chat) if (m.file?.url && /page\.html|art\.svg/.test(m.file.name)) out[m.file.name] = `${(await (await fetch(m.file.url)).blob()).type}|${m.file.picture}`;
    return out;
  });
check('a web page and an SVG arrive as plain downloads', await until(async () => JSON.stringify(await kinds()) === JSON.stringify({ 'page.html': 'application/octet-stream|false', 'art.svg': 'application/octet-stream|false' })), JSON.stringify(await kinds()));
check('…and are not drawn in the chat', (await b.locator('.chat-file', { hasText: 'art.svg' }).locator('img').count()) === 0 && (await b.evaluate(() => window.__svg)) === undefined);

// too big, and several megabytes that do fit
const n0 = await live(b, 'live.chat.length');
await pick(b, { name: 'фільм.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
check('a file over 10 MB is refused with a hint', (await toasted('B', /до 10 МБ/)) && (await live(b, 'live.chat.length')) === n0);
const big = Buffer.alloc(3 * 1024 * 1024, 7);
await pick(b, { name: 'презентація.pdf', mimeType: 'application/pdf', buffer: big });
check('a 3 MB file goes through', await until(async () => (await live(a, 'live.chat.find((m) => m.file?.name === "презентація.pdf")?.file.url ?? ""')).startsWith('blob:'), 20000));
const bigSize = await a.evaluate(async () => (await (await fetch(window.__stores.live.getState().chat.find((m) => m.file?.name === 'презентація.pdf').file.url)).arrayBuffer()).byteLength);
check('…whole', bigSize === big.length, String(bigSize));

// pasting a screenshot and dropping a file send them too
await b.evaluate((bytes) => {
  const dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array(bytes)], 'знімок.png', { type: 'image/png' }));
  document.querySelector('.chat-text').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, [...photo]);
check('a pasted screenshot is sent as a picture', await until(async () => (await a.locator('.chat-file', { hasText: 'знімок.png' }).locator('img.chat-pic').count()) === 1));
if (!phone) {
  // (the limit on files in a row is 4 per half a minute; Olya has sent three so far)
  await a.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['домашнє завдання'], 'домашка.txt', { type: 'text/plain' }));
    const el = document.querySelector('.chat');
    el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  check('a file dropped onto the chat is sent', await until(async () => (await b.locator('.chat-file', { hasText: 'домашка.txt' }).locator('a.chat-save').count()) === 1));
}
// one more from Olya in the same half a minute is one too many
for (let i = 0; i < 3; i++) await pick(a, { name: `ще-${i}.txt`, mimeType: 'text/plain', buffer: Buffer.from('x') });
check('too many files in a row are held back kindly', await toasted('A', /Забагато файлів поспіль/));

mkdirSync('shots/test', { recursive: true });
await a.screenshot({ path: `shots/test/chat-${phone ? 'phone' : 'desktop'}-owner.png` });
await b.screenshot({ path: `shots/test/chat-${phone ? 'phone' : 'desktop'}-guest.png` });
if (phone) {
  const fit = await b.evaluate(() => {
    const c = document.querySelector('.chat').getBoundingClientRect();
    const pics = [...document.querySelectorAll('.chat-pic')].every((el) => el.getBoundingClientRect().right <= c.right + 1);
    const attach = document.querySelector('.chat-attach').getBoundingClientRect();
    return { inside: c.left >= 0 && c.right <= window.innerWidth + 1, pics, attach: Math.min(attach.width, attach.height), page: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  });
  check('phone: the chat, its pictures and its buttons fit the screen', fit.inside && fit.pics && fit.page && fit.attach >= 36, JSON.stringify(fit));
}

// ---------------------------------------------------------------- the voice-call link
await press(a.locator('.dock .dock-btn').nth(7));
await press(a.locator('.side').getByRole('radio', { name: 'Кімната', exact: true }));
const extras = a.locator('.side .card', { hasText: 'Голос і Discord' });
await extras.scrollIntoViewIfNeeded();
check('the owner has a "Voice & Discord" card', (await extras.count()) === 1);
for (const bad of ['https://evil.example.com/voice', 'javascript:alert(1)', 'http://discord.gg/abc', 'https://discord.gg.evil.com/x', 'https://user:pw@zoom.us/j/1']) {
  await a.locator('#voice-link').fill(bad);
  await a.locator('#voice-link').press('Enter');
}
check('links of other sites are refused', (await a.locator('#voice-set').count()) === 0 && (await live(a, 'app.voiceLink')) === '' && toasts.A.filter((t) => /не схоже на посилання/.test(t)).length >= 5, String(toasts.A.filter((t) => /не схоже на посилання/.test(t)).length));
await a.locator('#voice-link').fill('discord.gg/zatyshok');
await a.locator('#voice-link').press('Enter');
check('a Discord invitation is taken', await until(async () => (await a.locator('#voice-set').count()) === 1 && (await live(a, 'app.voiceLink')) === 'https://discord.gg/zatyshok'));
await closePanel(a);
const voice = (p) => p.locator('.banner .voice-btn, .voice-float .voice-btn');
check('the owner\'s banner gets the voice button', await until(async () => (await voice(a).count()) === 1 && (await voice(a).getAttribute('href')) === 'https://discord.gg/zatyshok'));
check('…and so does the guest\'s', await until(async () => (await voice(b).count()) === 1 && (await voice(b).getAttribute('href')) === 'https://discord.gg/zatyshok' && (await voice(b).getAttribute('target')) === '_blank'), await voice(b).innerText().catch(() => 'no button'));
await openChat(b);
check('…and the chat header', (await b.locator('.chat-head .voice-btn').getAttribute('href')) === 'https://discord.gg/zatyshok');
await b.evaluate(() => window.__stores.app.getState().setVoiceLink('https://zoom.us/j/999'));
await b.waitForTimeout(600);
check('a guest\'s own link does not replace the owner\'s', (await voice(a).getAttribute('href')) === 'https://discord.gg/zatyshok' && (await voice(b).getAttribute('href')) === 'https://discord.gg/zatyshok');
if (phone) {
  const bar = await b.evaluate(() => {
    const el = document.querySelector('.banner');
    return { fits: el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= window.innerWidth + 1, page: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  });
  check('phone: the banner with the voice button fits', bar.fits && bar.page, JSON.stringify(bar));
  toasts.B.length = 0;
  await b.waitForTimeout(4500); // the last toast has gone: a clean picture of the banner
  await b.screenshot({ path: 'shots/test/chat-phone-voice.png' });
  const tap = await b.evaluate(() => {
    const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    return { copy: Math.min(r('.chat-copy')?.width ?? 0, r('.chat-copy')?.height ?? 0), field: parseFloat(getComputedStyle(document.querySelector('.chat-text')).fontSize), send: Math.min(r('.chat-form button[type=submit]').width, r('.chat-form button[type=submit]').height) };
  });
  check('phone: the copy and send buttons are finger-sized and the field does not make an iPhone zoom in', tap.copy >= 28 && tap.send >= 40 && tap.field >= 16, JSON.stringify(tap));
}

// ---------------------------------------------------------------- the invitation in Discord
await press(a.locator('.dock .dock-btn').nth(7));
await press(a.locator('.side').getByRole('radio', { name: 'Кімната', exact: true }));
await a.locator('#discord-hook').scrollIntoViewIfNeeded();
await a.locator('#discord-hook').fill('https://example.com/api/webhooks/123456789012345678/' + 'a'.repeat(60));
await a.locator('#discord-hook').press('Enter');
check('an address that is not a Discord webhook is refused', (await toasted('A', /не схоже на вебхук/)) && (await live(a, 'app.discordHook')) === '');
const HOOK = 'https://discord.com/api/webhooks/123456789012345678/' + 'Abc-123_xyz'.repeat(6);
await a.locator('#discord-hook').fill(HOOK);
await a.locator('#discord-hook').press('Enter');
check('a webhook is saved on the device', await until(async () => (await a.locator('#hook-set').count()) === 1 && (await live(a, 'app.discordHook')) === HOOK));
check('…and nothing has gone to Discord yet', discord.length === 0);
if (phone) {
  await a.locator('#voice-set').scrollIntoViewIfNeeded();
  await a.waitForTimeout(300);
  await a.screenshot({ path: 'shots/test/chat-phone-extras.png' });
  const card = await a.evaluate(() => {
    const el = [...document.querySelectorAll('.side .card')].find((c) => c.textContent.includes('Discord'));
    return [...el.querySelectorAll('button, a, input')].every((x) => x.getBoundingClientRect().right <= window.innerWidth + 1 && x.getBoundingClientRect().left >= 0);
  });
  check('phone: every control of the voice and Discord card is on the screen', card);
}
await press(a.locator('#hook-set').getByRole('button', { name: 'Покликати в Discord' }));
check('the button posts the invitation', (await toasted('A', /Запрошення надіслано в Discord/)) && discord.filter((r) => r.method === 'POST').length === 1);
const sent = discord.find((r) => r.method === 'POST');
let body = {};
try {
  body = JSON.parse(sent?.body ?? '{}');
} catch {
  body = {};
}
check('…to that webhook, with the room link and the name, and without mentions', sent?.url === HOOK && /Оля кличе до своєї кімнати/.test(body.content ?? '') && (body.content ?? '').includes(link) && JSON.stringify(body.allowed_mentions) === '{"parse":[]}' && body.username === 'Затишок', (body.content ?? '').slice(0, 90));
discordAnswer = 'down';
toasts.A.length = 0;
await press(a.locator('#hook-set').getByRole('button', { name: 'Покликати в Discord' }));
check('when Discord cannot be reached, the student is told', await toasted('A', /Не вдалося надіслати в Discord/));
check('the webhook is never shown to the guest', !JSON.stringify(await live(b, '[live.guestRoom, live.peers, live.chat.map((m) => m.text)]')).includes('webhooks'));

// the owner takes the voice link away
await press(a.locator('#voice-set').getByRole('button', { name: 'Прибрати' }));
await closePanel(a);
check('removing the link takes the button away from everybody', await until(async () => (await voice(a).count()) === 0 && (await voice(b).count()) === 0));

const others = [...new Set(outside.filter((u) => !/discord\.com\/api\/webhooks/.test(u)).map((u) => new URL(u).host))];
check('nothing but the caught Discord requests left the browser', others.length === 0, others.join(', '));
check('no errors on the pages', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
