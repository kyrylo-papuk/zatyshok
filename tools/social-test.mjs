// Being together safely, end to end, with two people in one browser (?net=local: same-browser channel, offline):
// the limits (a name up to 24 letters, up to 8 interests), the chat filter that reads words the way a person
// does, the menu of a person pressed on (stop seeing their messages; the owner can ask them to leave), and
// one parcel a day for a friend.
//   node tools/social-test.mjs [--phone] [--url=http://localhost:5173/]
// (Travelling together between places is in places-test.mjs, the chat itself in chat-test.mjs.)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const phone = process.argv.includes('--phone');
const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const out = 'shots/test';
mkdirSync(out, { recursive: true });
const run = Date.now();
const q = (p) => `?net=local&profile=social-${p}-${run}`;
const seed = (p, nick, avatar, interests) => [
  `zatyshok:v1:social-${p}-${run}`,
  JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true, interests }, lightMode: 'evening', lang: 'uk', autoLife: false, kindness: false }, version: 3 }),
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

const LONG_NICK = 'Богдан-Ярослав Хмельниченко'; // 27 letters: the others see the first 24
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({
  viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 },
  ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  locale: 'uk-UA',
});
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
const errors = [];
const toasts = { A: [], B: [] };
const pages = {};
for (const [tag, p, nick, avatar, likes] of [
  ['A', 'a', 'Аня', 'mia', ['art', 'music']],
  ['B', 'b', LONG_NICK, 'dan', ['art', 'games']],
]) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket|Failed to load resource/.test(m.text()) && (errors.push(m.text()), console.log(`[${tag} error]`, m.text().slice(0, 200))));
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed(p, nick, avatar, likes));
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
const { A: a, B: b } = pages;
const live = (p, f) =>
  p.evaluate((src) => {
    const { app, live } = window.__stores;
    return new Function('live', 'app', `return (${src})`)(live.getState(), app.getState());
  }, f);
const toasted = (tag, re) => until(async () => toasts[tag].some((t) => re.test(t)));
const press = (loc) => (phone ? loc.tap() : loc.click());
const dock = (p, i) => p.locator('.dock .dock-btn').nth(i);
const openFriends = async (p, tab) => {
  if ((await live(p, 'live.panel')) !== 'friends') await press(dock(p, 7));
  if (tab) await press(p.locator('.side').getByRole('radio', { name: tab, exact: true }));
};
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
const texts = (p) => p.locator('.chat-log .chat-msg').allInnerTexts();

await a.goto(base + q('a'));
await a.waitForSelector('.dock');
await a.waitForFunction(() => window.__places && window.__game?.engine);

// ======================================================================== the filter reads like a person
console.log('the chat filter');
const CASES = [
  ['Привіт, як справи? 🙂', 'Привіт, як справи? 🙂'],
  ['ти сука', 'ти ***'], ['СУКА!', '***!'], ['сууукаа', '***'], ['ти с у к а і все', 'ти *** і все'], ['cyka blyat', '*** ***'], ['сyка', '***'],
  ['х.у.й', '***'], ['х у й тобі', '*** тобі'], ['нахуй іди', '*** іди'], ['пішов на хуй', 'пішов на ***'], ['6ля', '***'], ['бляха', 'бляха'],
  ['fuck you', '*** you'], ['f u c k', '***'], ['fuuuuck', '***'], ['fu.ck', '***'], ['sh1t', '***'], ['fuсk', '***'], ['a$$hole', '***'],
  ['shiitake night class assess', 'shiitake night class assess'], ['скучно, сукня, книга, команда', 'скучно, сукня, книга, команда'],
  ['а я й у школі, їх у нас багато', 'а я й у школі, їх у нас багато'], ['страховка і стратегія', 'страховка і стратегія'],
  ['хліб, небо, себе, тебе, ребус', 'хліб, небо, себе, тебе, ребус'], ['мандарин і команда', 'мандарин і команда'],
  ['глянь https://example.com/x?y=1 тут', 'глянь ••• тут'], ['example.com', '•••'], ['sub.example.org/path', '•••'], ['example[.]com', '•••'],
  ['заходь на discord.gg/abc', 'заходь на •••'], ['youtu.be/abc123', '•••'], ['мій тг @taras_k', 'мій тг •••'], ['сайт.укр', '•••'],
  ['номер 093 123 45 67', 'номер •••'], ['1.2.3.4:8080', '•••'], ['о 15.30 урок. Потім їмо', 'о 15.30 урок. Потім їмо'],
  ['👨‍👩‍👧 ❤️ ✌️ 🏳️‍🌈 👍🏽', '👨‍👩‍👧 ❤️ ✌️ 🏳️‍🌈 👍🏽'], ['f\u200duck', '***'], ['kill yourself', '***'], ['вбий себе', '***'],
  ['Я з 9-Б, мені 13', 'Я з 9-Б, мені 13'], ['e.g. this is ok. Then go', 'e.g. this is ok. Then go'],
  // the ways round it that a schoolchild finds first
  ['ссука', '***'], ['суука', '***'], ['fuuck', '***'], ['пиззда', '***'], ['нихуя собі', '*** собі'], ['ніхуя', '***'], ['охуеть', '***'], ['ахуенно', '***'],
  ['проебал', '***'], ['съебись', '***'], ['спиздил', '***'], ['распиздяй', '***'], ['хуєвий день', '*** день'],
  ['с,у,к,а', '***'], ['f/u/c/k', '***'], ['f😀u😀c😀k', '***'], ['sука', '***'], ['$ука', '***'], ['п1зда', '***'], ['пizда', '***'], ['сука3', '***3'], ['dick1', '***1'],
  ['су\u00adка', '***'], ['су\u200bка', '***'], ['ｆｕｃｋ', '***'], ['blya', '***'], ['mudak', '***'], ['govno', '***'], ['zaebal', '***'], ['dolboeb', '***'], ['huinya', '***'], ['nahuya', '***'],
  ['pidr', '***'], ['debil', '***'], ['zhopa', '***'], ['ти мразь', 'ти ***'], ['ублюдок', '***'], ['чмо', '***'], ['убейся', '***'], ['повесься', '***'], ['вбий себе', '***'],
  ['example . com', '•••'], ['site.xxx', '•••'], ['0,9,7,1,2,3,4,5,6,7', '•••'], ['+380 (97) 123-45-67', '•••'], ['0971234567', '•••'],
  // …and the school words that must stay
  ['столиця Нігерії', 'столиця Нігерії'], ['вірус Ебола', 'вірус Ебола'], ['Ебігейл і Еберт', 'Ебігейл і Еберт'], ['Ромео вбив себе', 'Ромео вбив себе'], ['треба підорати город', 'треба підорати город'],
  ['pussycat', 'pussycat'], ['5-hit combo', '5-hit combo'], ['26.12.2025 15:30', '26.12.2025 15:30'], ['x = 123456789', 'x = 123456789'], ['1000000 - 999999 = 1', '1000000 - 999999 = 1'],
  ['себе, собі, зебра, небеса, перебіг, проблема, оберіг', 'себе, собі, зебра, небеса, перебіг, проблема, оберіг'], ['подебатувати про ebook і debate', 'подебатувати про ebook і debate'],
  ['психуй, страхуй, художник, схуднути', 'психуй, страхуй, художник, схуднути'], ['hello, book, class, kiss, noob, Mississippi', 'hello, book, class, kiss, noob, Mississippi'],
  ['Анна, ванна, субота, піддон, ссавці', 'Анна, ванна, субота, піддон, ссавці'], ['на уроці о 9.00, кабінет 12, тел. не дам', 'на уроці о 9.00, кабінет 12, тел. не дам'],
];
const got = await a.evaluate((list) => list.map(([input]) => window.__places.clean(input, 2000).text), CASES);
const wrong = CASES.map(([input, want], i) => (got[i] === want ? '' : `${JSON.stringify(input)} → ${JSON.stringify(got[i])}, not ${JSON.stringify(want)}`)).filter(Boolean);
check(`${CASES.length} sentences: swear words (stretched, spaced out, with look-alike letters), links and numbers are hidden; ordinary words and emoji are not`, !wrong.length, wrong.join(' ; '));
// the longest message there can be, made of letters written apart, must not hold the page up
const slow = await a.evaluate(() => {
  const text = Array.from({ length: 1000 }, (_, i) => 'qwrtzlpsdfghjkxcvbnm'[i % 20]).join(' ');
  const t0 = performance.now();
  window.__places.clean(text, 2000);
  return performance.now() - t0;
});
check('2000 letters written apart are read in a blink (they used to freeze every tab in the room)', slow < 250, `${slow.toFixed(0)} ms`);

// ======================================================================== limits
console.log('limits');
await openFriends(a, 'Друзі');
check('no clubs tab in this release', (await a.locator('.side').getByRole('radio', { name: 'Клуби', exact: true }).count()) === (await a.evaluate(() => (window.__places.clubs ? 1 : 0))));
const card = a.locator('.side .card', { hasText: 'Мої інтереси' });
await card.scrollIntoViewIfNeeded();
check('the interests are still there, in the friends tab', (await card.count()) === 1 && (await card.locator('.interest.on').count()) === 2);
await press(card.getByRole('button', { name: 'Змінити' }));
check('…the hint says up to 8', /Обери до 8/.test(await card.innerText()));
const free = card.locator('.interest:not(.on)');
for (let i = 0; i < 6; i++) await press(free.first());
check('eight interests can be chosen', (await live(a, 'app.profile.interests.length')) === 8 && (await card.locator('.interest.on').count()) === 8);
check('…and a ninth cannot', (await free.first().isDisabled()) && (await live(a, 'app.profile.interests.length')) === 8);
await press(card.getByRole('button', { name: 'Готово' }));

// ======================================================================== friends, a room, a long name
await a.getByRole('button', { name: 'Створити посилання' }).scrollIntoViewIfNeeded();
await press(a.getByRole('button', { name: 'Створити посилання' }));
const inv = await live(a, 'app.friends[0]');
const link = await a.evaluate(() => navigator.clipboard.readText());
await b.goto(base + q('b') + '#' + link.split('#')[1]);
await b.waitForSelector('.dock');
check('Anya and Bohdan become friends', await until(async () => !!(await live(a, 'app.friends[0]?.peer')) && !!(await live(b, 'app.friends[0]?.peer')), 8000));
const shortNick = LONG_NICK.slice(0, 24).trim();
check('a name longer than 24 letters reaches the friend as its first 24', await until(async () => (await live(a, 'app.friends[0]?.nick')) === shortNick), await live(a, 'app.friends[0]?.nick'));
check('…and all eight interests reach him', await until(async () => (await live(b, `live.friendsOnline['${inv.code}']?.interests.length`)) === 8));

// ======================================================================== a parcel a day
console.log('a parcel for a friend');
await openFriends(a, 'Друзі');
const rowA = a.locator('.side .club-member', { hasText: shortNick });
await rowA.locator('.gift-btn').scrollIntoViewIfNeeded();
await press(rowA.locator('.gift-btn'));
check('the gift button offers hearts, coins or treats', (await a.locator('.gift-pick .nes-btn').count()) === 3 && /Сердечка[\s\S]*Монетки[\s\S]*Смаколики/.test(await a.locator('.gift-pick').innerText()));
if (phone) {
  const fits = await a.evaluate(() => [...document.querySelectorAll('.gift-pick .nes-btn, .club-member .nes-btn')].every((el) => el.getBoundingClientRect().right <= window.innerWidth + 1) && document.documentElement.scrollWidth <= window.innerWidth + 1);
  check('phone: the friend row with a long name and the parcel choice fit the screen', fits);
}
await a.screenshot({ path: `${out}/social-${phone ? 'phone-' : ''}1-gift.png` });
await press(a.locator('.gift-pick .gift-money'));
check('Anya is told it is on its way', await toasted('A', /Подарунок для .* уже в дорозі/));
check('Bohdan gets the parcel: from Anya, with coins', await until(async () => JSON.stringify((await live(b, 'app.gifts')).map((g) => [g.from, g.kind])) === '[["Аня","money"]]'), JSON.stringify(await live(b, 'app.gifts')));
check('…and is told', await toasted('B', /Аня надсилає тобі подарунок/));
toasts.A.length = 0;
await press(rowA.locator('.gift-btn'));
check('a second one the same day is not offered, with a kind word why', (await toasted('A', /Сьогодні подарунок для .* уже надіслано/)) && (await a.locator('.gift-pick').count()) === 0);
// a changed client that forgets it has sent one today: the friend still takes only one a day
await a.evaluate(() => window.__stores.app.setState({ giftDays: {} }));
await press(rowA.locator('.gift-btn'));
await press(a.locator('.gift-pick .gift-hearts'));
await a.waitForTimeout(700);
check('…and one who sends again anyway is not let through twice', (await live(b, 'app.gifts.length')) === 1);
// the other way, with the notes about friends switched off
await a.evaluate(() => window.__stores.app.getState().setNotify({ friends: false }));
toasts.A.length = 0;
await openFriends(b, 'Друзі');
await b.locator('.side .club-member', { hasText: 'Аня' }).locator('.gift-btn').scrollIntoViewIfNeeded();
await press(b.locator('.side .club-member', { hasText: 'Аня' }).locator('.gift-btn'));
await press(b.locator('.gift-pick .gift-food'));
check('Bohdan sends treats back', await until(async () => JSON.stringify((await live(a, 'app.gifts')).map((g) => [g.from, g.kind])) === JSON.stringify([[shortNick, 'food']])), JSON.stringify(await live(a, 'app.gifts')));
check('…quietly, since Anya switched the notes about friends off', !toasts.A.some((t) => /подарунок/.test(t)));
await a.evaluate(() => window.__stores.app.getState().setNotify({ friends: true }));

// ======================================================================== a room; the menu of a person
console.log('the menu of a person');
await openFriends(a, 'Кімната');
await press(a.getByRole('button', { name: 'Відкрити кімнату для друзів' }));
await a.locator('#invite-link').waitFor({ timeout: 6000 });
check('the safety notes speak of the filter and of hiding somebody’s messages', /тільки текст і смайлики/.test(await a.locator('.side').innerText()) && /Не бачити повідомлень/.test(await a.locator('.side').innerText()) && !/файл/i.test(await a.locator('.side .card', { hasText: 'Безпека' }).innerText()));
await closePanel(a);
await openFriends(b, 'Друзі');
await press(b.locator('.side').getByRole('button', { name: 'У гості' }));
check('Bohdan visits Anya', await until(async () => Object.keys(await live(a, 'live.peers')).length === 1 && Object.keys(await live(b, 'live.peers')).length === 1 && !!(await live(b, 'live.guestRoom')), 8000));
await closePanel(b);
await a.locator('.who:not(.who-self):not(.who-pet) .who-nick').first().waitFor({ timeout: 6000 });
await b.locator('.who:not(.who-self):not(.who-pet) .who-nick').first().waitFor({ timeout: 6000 });
const tag = await a.evaluate(() => {
  const el = [...document.querySelectorAll('.who:not(.who-self):not(.who-pet) .who-nick')][0];
  const r = el.getBoundingClientRect();
  return { text: el.textContent, w: r.width, clipped: el.scrollWidth > el.clientWidth };
});
check('his name tag shows all 24 letters and stays a sensible width', tag.text === shortNick && !tag.clipped && tag.w <= 215, JSON.stringify(tag));

await say(a, 'Привіт, Богдане!');
await openChat(b);
check('Bohdan reads Anya', await until(async () => (await texts(b)).some((t) => t.includes('Привіт, Богдане!'))));
// pressing on Anya in the room opens her menu
// (on a phone the screen follows Bohdan while he walks in, and the open chat covers a part of the room:
// wait until he stands, then scroll the room until Anya is somewhere the chat does not cover)
await until(async () => (await b.evaluate(() => window.__game.engine.probe().self.pose)) !== 'walk', 8000);
let spot;
for (const at of [0.5, 0.85, 0.15]) {
  await b.evaluate((at) => {
    const sc = document.querySelector('.room-scroll');
    const r = document.querySelector('.who:not(.who-self):not(.who-pet)').getBoundingClientRect();
    if (sc && sc.scrollWidth > sc.clientWidth + 1) sc.scrollLeft += r.left + r.width / 2 - innerWidth * at;
  }, at);
  await b.waitForTimeout(400);
  spot = await b.evaluate(() => {
    const r = document.querySelector('.who:not(.who-self):not(.who-pet)').getBoundingClientRect();
    const p = { x: r.left + r.width / 2, y: r.bottom + 34 };
    return { ...p, under: document.elementFromPoint(p.x, p.y)?.tagName };
  });
  if (spot.under === 'CANVAS') break;
}
await (phone ? b.touchscreen.tap(spot.x, spot.y) : b.mouse.click(spot.x, spot.y));
const menu = b.locator('.person-menu');
check('pressing on a person in the room opens their menu', await until(async () => (await menu.count()) === 1 && (await menu.innerText()).includes('Аня')), JSON.stringify(spot));
const box = await menu.boundingBox().catch(() => null);
const view = b.viewportSize();
check('…inside the screen', !!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width + 1 && box.y + box.height <= view.height + 1, JSON.stringify(box));
check('…a guest is not offered to send anybody away', (await menu.locator('.person-kick').count()) === 0 && (await menu.locator('.person-mute').innerText()) === 'Не бачити повідомлень');
await b.screenshot({ path: `${out}/social-${phone ? 'phone-' : ''}2-menu.png` });
await b.keyboard.press('Escape');
check('Esc closes it', await until(async () => (await menu.count()) === 0));
// …and so does pressing on her name in the chat
await press(b.locator('.chat-log .chat-nick', { hasText: 'Аня' }).first());
check('pressing on a name in the chat opens the same menu', await until(async () => (await menu.count()) === 1));
await press(menu.locator('.person-mute'));
check('“stop seeing messages” hides what she has written', (await until(async () => !(await texts(b)).some((t) => t.includes('Привіт, Богдане!')))) && (await toasted('B', /Повідомлення від Аня приховано/)));
await a.waitForTimeout(1200);
await say(a, 'Ти мене чуєш?');
await a.waitForTimeout(900);
check('…what she writes next does not appear or count as unread', !(await texts(b)).some((t) => t.includes('чуєш')) && (await live(b, 'live.chat.some((m) => m.text.includes("чуєш"))')) === false);
check('…nor is it shown over her head', !(await b.locator('.who:not(.who-self) .who-say').allTextContents()).some((t) => t.includes('чуєш')));
check('…Anya is not told anything', !toasts.A.some((t) => /прихован/.test(t)) && (await texts(a)).some((t) => t.includes('чуєш')));
check('the chat says somebody is hidden and offers to show them again', /Приховано повідомлення від 1 людини/.test(await b.locator('.chat-log').innerText()));
await press(b.locator('.chat-unmute'));
check('“show again” brings her earlier words back', await until(async () => (await texts(b)).some((t) => t.includes('Привіт, Богдане!')) && Object.keys(await live(b, 'live.muted')).length === 0));
await a.waitForTimeout(1200);
await say(a, 'А тепер?');
check('…and the new ones arrive', await until(async () => (await texts(b)).some((t) => t.includes('А тепер?'))));
// the choice is kept on the device
await b.evaluate(() => window.__stores.live.setState({ personMenu: { id: Object.keys(window.__stores.live.getState().peers)[0], x: 99999, y: 99999 } }));
await menu.waitFor();
const far = await menu.boundingBox();
check('a menu asked for at the very edge still opens inside the screen', far.x + far.width <= view.width + 1 && far.y + far.height <= view.height + 1, JSON.stringify(far));
await press(menu.locator('.person-mute'));
check('the choice is kept on the device', await until(async () => b.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').length === 1, 'zatyshok:muted' + `social-b-${run}`)));
await b.evaluate(() => window.__stores.live.setState({ personMenu: { id: Object.keys(window.__stores.live.getState().peers)[0], x: 200, y: 200 } }));
await press(menu.locator('.person-mute'));

// the owner's menu can ask a guest to leave
await openChat(b);
await b.waitForTimeout(1200);
await say(b, 'Я тут');
await openChat(a);
await until(async () => (await texts(a)).some((t) => t.includes('Я тут')));
await press(a.locator('.chat-log .chat-nick').first());
const menuA = a.locator('.person-menu');
check('the owner’s menu also has “ask to leave”', await until(async () => (await menuA.locator('.person-kick').count()) === 1));
await press(menuA.locator('.person-kick'));
check('…which sends the guest home with a note', (await toasted('B', /завершив твій візит/)) && (await until(async () => (await live(b, 'live.net.status')) === 'off')));

// ======================================================================== a friend who is not online
await b.close();
await openFriends(a, 'Друзі');
check('Bohdan goes offline', await until(async () => !(await live(a, `live.friendsOnline['${inv.code}']`))));
await a.evaluate(() => window.__stores.app.setState({ giftDays: {} }));
toasts.A.length = 0;
await rowA.locator('.gift-btn').scrollIntoViewIfNeeded();
await press(rowA.locator('.gift-btn'));
check('a parcel for a friend who is offline: the button explains when it can go', (await toasted('A', /зараз не в мережі/)) && (await a.locator('.gift-pick').count()) === 0);

check('no errors on the pages', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
