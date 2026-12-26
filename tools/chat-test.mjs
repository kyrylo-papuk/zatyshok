// The chat between friends, end to end (?net=local: same-browser channel, offline): text and emoji only, the
// filter that is always on (links, phone numbers, swear words; also for what a changed client sends raw),
// copying, no files, the voice-call link, and the invitation in Discord.
//   node tools/chat-test.mjs [--phone] [--url=http://localhost:5173/]
// Nothing is sent to Discord: requests to it are caught here and answered by the test itself.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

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
/** What a changed client could send: straight into the connection, past this app's own cleaning. */
const raw = (p, text) => p.evaluate((t) => window.__places.net.session.sendChat(t), text);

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

await b.goto(base + q(pages.B.profile) + '#/r/' + encodeURIComponent(code));
await b.locator('.banner').waitFor({ timeout: 8000 });
check('Taras comes in', await until(async () => Object.keys(await live(a, 'live.peers')).length === 1 && Object.keys(await live(b, 'live.peers')).length === 1));

// ---------------------------------------------------------------- text, copying
const LONG = 'Дивись, це довге повідомлення: ' + 'конспект з історії '.repeat(30).trim();
await say(a, 'Мій номер 093 123 45 67, пиши. Ось сайт: https://example.com/page?x=1 і ще example.org.');
await say(a, LONG);
await openChat(b);
check('a phone number and links are hidden on the way', await until(async () => /Мій номер •••.*Ось сайт: •••/.test(await log(b))) && !(await log(b)).includes('093') && !/example/.test(await log(b)), (await log(b)).split('\n').slice(-2)[0]);
check('…the writer sees the same and is told why', /Мій номер •••/.test(await log(a)) && !/example/.test(await log(a)) && /номери телефонів у чаті ховаються/.test(await log(a)));
check('…and nothing in the chat is a link', (await b.locator('.chat-log a').count()) === 0 && (await a.locator('.chat-log a').count()) === 0);
check('a long message arrives whole', (await live(b, 'live.chat.map((m) => m.text)')).includes(LONG), `${LONG.length} characters`);
check('…and the bubble over the avatar is a short one', await until(async () => (await a.locator('.who-say').allTextContents()).some((t) => t.length > 0 && t.length <= 141)));
await say(a, '<img src=x onerror="window.__xss=1"> <b>жирно</b> javascript:alert(1)');
check('markup in a message stays plain text', (await until(async () => (await log(b)).includes('<img src=x'))) && (await b.locator('.chat-log img').count()) === 0 && (await b.evaluate(() => window.__xss)) === undefined && (await b.locator('.chat-log a').count()) === 0);

await say(b, 'Привіт! Тримай конспект з історії 📚');
await until(async () => (await log(a)).includes('Тримай'));
const mine = a.locator('.chat-msg', { hasText: 'Тримай' });
await press(mine.locator('.chat-copy'));
check('a message can be copied', (await toasted('A', /Скопійовано/)) && (await a.evaluate(() => navigator.clipboard.readText())) === 'Привіт! Тримай конспект з історії 📚');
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
check('…also where the browser has no clipboard for pages', oldWay === 'copy:Привіт! Тримай конспект з історії 📚', oldWay);

// ---------------------------------------------------------------- the filter is always on
await press(b.locator('.top-btn[aria-label="Налаштування"]'));
await b.locator('.side .panel').waitFor();
check('the settings have no switch for it: it cannot be turned off', (await b.locator('.side', { hasText: 'Безпечний чат' }).count()) === 0 && (await live(b, 'app.chatSafe')) === undefined);
await closePanel(b);
await b.waitForTimeout(1200); // (a few messages in a row, then about one a second)
await say(b, 'мій телеграм https://t.me/taras і номер 0671234567, а ти с у к а і fuuuck');
check('what Taras writes goes out already cleaned', await until(async () => /мій телеграм ••• і номер •••, а ти \*\*\* і \*\*\*/.test(await log(a))), (await log(a)).split('\n').slice(-1)[0]);
check('…and he is told kindly that rude words are hidden', /Грубі слова в чаті ховаються/.test(await log(b)));
// a changed client that sends its words uncleaned gets them cleaned by everybody else
await a.waitForTimeout(1200);
await raw(a, 'сирий текст: сука, cyka, sh1t, https://evil.example.com/x та 0931234567 📎');
check('words sent past the filter are cleaned by the one who gets them', await until(async () => /сирий текст: \*\*\*, \*\*\*, \*\*\*, ••• та •••\s?📎/.test(await log(b))), (await log(b)).split('\n').slice(-1)[0]);
await a.evaluate(() => {
  const n = window.__places.net;
  n.session.setSelf({ ...n.self, say: { t: 'ти сука, глянь evil.example.com', at: Date.now() } });
});
check('…and so is a speech bubble', await until(async () => (await b.locator('.who-say').allTextContents()).some((t) => /ти \*\*\*, глянь •••/.test(t))), (await b.locator('.who-say').allTextContents()).join(' | '));
await a.waitForTimeout(1200);
await say(a, 'класно 👨‍👩‍👧 ❤️ ✌️ 🏳️‍🌈');
check('emoji pass untouched', await until(async () => (await live(b, 'live.chat.map((m) => m.text)')).includes('класно 👨‍👩‍👧 ❤️ ✌️ 🏳️‍🌈')));

// ---------------------------------------------------------------- emoji while typing
await openChat(b);
await b.locator('.chat-text').fill('Дякую');
await press(b.locator('.chat-form .emoji-picker-btn'));
check('the chat has an emoji button that opens a set of emoji', (await b.locator('.chat-form .emoji-picker-grid button').count()) >= 40);
await press(b.locator('.chat-form .emoji-picker-grid button', { hasText: '🎉' }));
check('a chosen emoji goes into the message being written', (await b.locator('.chat-text').inputValue()) === 'Дякую🎉');
if (phone) {
  const grid = await b.evaluate(() => {
    const g = document.querySelector('.chat-form .emoji-picker-grid').getBoundingClientRect();
    const c = document.querySelector('.chat').getBoundingClientRect();
    const k = document.querySelector('.chat-form .emoji-picker-grid button').getBoundingClientRect();
    return { inside: g.left >= c.left - 1 && g.right <= c.right + 1 && g.top >= c.top - 1, key: Math.min(k.width, k.height), page: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  });
  check('phone: the emoji open inside the chat, big enough for a finger', grid.inside && grid.key >= 30 && grid.page, JSON.stringify(grid));
}
await b.locator('.chat-text').press('Enter');
check('…and arrives', await until(async () => (await live(a, 'live.chat.map((m) => m.text)')).includes('Дякую🎉')));

// ---------------------------------------------------------------- no files, pictures or GIFs
check('the chat has no way to attach a file', (await a.locator('.chat-attach, .chat-picker, .chat input[type=file]').count()) === 0);
const n0 = await live(b, 'live.chat.length');
await b.evaluate(() => {
  const dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'знімок.png', { type: 'image/png' }));
  document.querySelector('.chat-text').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  const el = document.querySelector('.chat');
  el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
  el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
});
// a changed client pushes a picture into the connection anyway
await b.evaluate(() => window.__places.net.session.sendFile(new Uint8Array([71, 73, 70, 56, 57, 97]).buffer, { name: 'cat.gif', type: 'image/gif', size: 6 }).catch(() => undefined));
await a.waitForTimeout(900);
check('a pasted or dropped picture is not sent', (await live(b, 'live.chat.length')) === n0 && (await live(b, 'live.chat.some((m) => m.file)')) === false);
check('…and a file pushed in by a changed client is dropped by the one who gets it', (await live(a, 'live.chat.some((m) => m.file)')) === false && (await a.locator('.chat-log img, .chat-file').count()) === 0);

mkdirSync('shots/test', { recursive: true });
await a.screenshot({ path: `shots/test/chat-${phone ? 'phone' : 'desktop'}-owner.png` });
await b.screenshot({ path: `shots/test/chat-${phone ? 'phone' : 'desktop'}-guest.png` });
if (phone) {
  const fit = await b.evaluate(() => {
    const c = document.querySelector('.chat').getBoundingClientRect();
    const emoji = document.querySelector('.chat-form .emoji-picker-btn').getBoundingClientRect();
    return { inside: c.left >= 0 && c.right <= window.innerWidth + 1, emoji: Math.min(emoji.width, emoji.height), page: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  });
  check('phone: the chat and its buttons fit the screen', fit.inside && fit.page && fit.emoji >= 36, JSON.stringify(fit));
}

// ---------------------------------------------------------------- the voice-call link
await press(a.locator('.dock .dock-btn').nth(7));
await press(a.locator('.side').getByRole('radio', { name: 'Кімната', exact: true }));
// (voice is inside the app now; the link to an outside call is there only in a build made with VITE_VOICE_LINK=1)
const voice = (p) => p.locator('.banner .voice-btn, .voice-float .voice-btn');
const voiceUi = (await a.locator('#voice-link').count()) > 0;
if (!voiceUi) {
  check('no link to an outside voice call is offered', (await a.locator('.voice-btn').count()) === 0 && (await b.locator('.voice-btn').count()) === 0 && (await a.locator('.side .card', { hasText: 'Запрошення в Discord' }).count()) === 1);
  await closePanel(a);
} else {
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
  await a.locator('#hook-set').scrollIntoViewIfNeeded();
  await a.waitForTimeout(300);
  await a.screenshot({ path: 'shots/test/chat-phone-extras.png' });
  const card = await a.evaluate(() => {
    const el = [...document.querySelectorAll('.side .card')].find((c) => c.textContent.includes('Discord'));
    return [...el.querySelectorAll('button, a, input')].every((x) => x.getBoundingClientRect().right <= window.innerWidth + 1 && x.getBoundingClientRect().left >= 0);
  });
  check('phone: every control of the Discord card is on the screen', card);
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
if (voiceUi) {
  await press(a.locator('#voice-set').getByRole('button', { name: 'Прибрати' }));
  await closePanel(a);
  check('removing the link takes the button away from everybody', await until(async () => (await voice(a).count()) === 0 && (await voice(b).count()) === 0));
}

const others = [...new Set(outside.filter((u) => !/discord\.com\/api\/webhooks/.test(u)).map((u) => new URL(u).host))];
check('nothing but the caught Discord requests left the browser', others.length === 0, others.join(', '));
check('no errors on the pages', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
