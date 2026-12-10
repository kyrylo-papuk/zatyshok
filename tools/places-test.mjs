// Ready-made rooms, the weather and the cat café, end to end (?net=local: same-browser channel, offline).
//   node tools/places-test.mjs [--url=http://localhost:5173/] [--phone]
// Anya tries the ready-made rooms and the weather; Anya and Bohdan become friends; Anya goes to the café,
// Bohdan sees it in his friends list and joins her there; she goes home and the café closes; then she opens
// her room, he visits, and he follows her to the café and back; at last he opens a café of his own.
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const phone = process.argv.includes('--phone');
const run = Date.now();
const q = (p) => `?net=local&profile=place-${p}-${run}`;
const seed = (p, nick, avatar, interests) => [
  `zatyshok:v1:place-${p}-${run}`,
  JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true, interests }, lightMode: 'evening', lang: 'uk' }, version: 3 }),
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
  ['B', 'b', 'Богдан', 'dan', ['art', 'games']],
]) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket/.test(m.text()) && (errors.push(m.text()), console.log(`[${tag} error]`, m.text().slice(0, 200))));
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
const probe = (p, f) => p.evaluate((src) => new Function('e', `return (${src})`)(window.__game.engine?.probe()), f);
const toasted = (tag, re) => until(async () => toasts[tag].some((t) => re.test(t)));
const dock = (p, i) => p.locator('.dock .dock-btn').nth(i);
const openFriends = async (p, tab) => {
  if ((await live(p, 'live.panel')) !== 'friends') await dock(p, 7).click();
  if (tab) await p.locator('.side').getByRole('radio', { name: tab, exact: true }).click();
};
const closePanel = (p) => p.evaluate(() => window.__stores.live.setState({ panel: null }));

// ======================================================================== ready-made rooms
console.log('ready-made rooms');
await a.goto(base + q('a'));
await a.waitForSelector('.dock');
await a.waitForFunction(() => window.__places && window.__game?.engine);
const info = await a.evaluate(() => {
  const { presets, presetRoom, kinds } = window.__places;
  const app = window.__stores.app.getState();
  const known = new Set(kinds);
  return presets.map((id) => {
    const r = presetRoom(id, { ...app.room, pets: [{ id: 'p1', fur: 'ginger', name: 'Рудик' }], weather: 'snow' });
    return {
      id,
      n: r.items.length,
      unknown: r.items.filter((i) => !known.has(i.kind)).map((i) => i.kind),
      outside: r.items.filter((i) => !(i.x >= 0 && i.x <= 950 && i.y >= 0 && i.y <= 480)).map((i) => `${i.kind}@${i.x},${i.y}`),
      ids: new Set(r.items.map((i) => i.id)).size === r.items.length,
      pets: r.pets?.[0]?.name === 'Рудик',
      weather: r.weather === 'snow',
    };
  });
});
check('ten ready-made rooms', info.length === 10, info.map((p) => `${p.id}:${p.n}`).join(' '));
check('every thing in them is in the catalogue', info.every((p) => !p.unknown.length), info.flatMap((p) => p.unknown).join(','));
check('…stands inside the room', info.every((p) => !p.outside.length), info.flatMap((p) => p.outside).join(','));
check('…and has its own id', info.every((p) => p.ids));
check('the own cats and weather stay', info.every((p) => p.pets && p.weather));
// each one is shown, and the character finds a desk to study at
const desks = [];
for (const { id } of info) {
  await a.evaluate((id) => {
    const app = window.__stores.app.getState();
    app.setRoom(window.__places.presetRoom(id, app.room));
  }, id);
  await a.waitForTimeout(250);
  const shown = await probe(a, 'e.room.items.length');
  const desk = await a.evaluate(() => window.__game.engine.goSit(true));
  if (!desk || !shown) desks.push(id);
}
check('every one is shown and has a desk to study at', !desks.length, desks.join(','));
// the picture of each one in the panel
const pics = await a.evaluate(async (ids) => {
  const bad = [];
  for (const id of ids) {
    const r = await fetch(`assets/presets/${id}.png`).catch(() => null);
    if (!r?.ok) bad.push(id);
  }
  return bad;
}, [...info.map((p) => p.id), 'cafe']);
check('every one has a picture', !pics.length, pics.join(','));

// choosing one in the panel, and taking it back
await a.evaluate(() => {
  const app = window.__stores.app.getState();
  app.setRoom({ ...app.room, wall: 'cream', items: app.room.items.slice(0, 5) });
});
const before = await live(a, 'JSON.stringify(app.room.items.map((i) => i.kind))');
await dock(a, 0).click();
await a.locator('.side').getByRole('radio', { name: 'Готові', exact: true }).click();
check('the “ready-made” tab shows ten pictures', (await a.locator('.preset-tile').count()) === 10);
await a.locator('.preset-tile', { hasText: 'Космічна' }).click();
check('the space room is put in', await until(async () => (await live(a, 'app.room.view')) === 'space' && (await live(a, 'app.room.wall')) === 'navy'));
check('…and the room shows it', await until(async () => (await probe(a, 'e.room.wallStyle')) === 'stars' && (await probe(a, 'e.room.view')) === 'space'), await probe(a, 'e.room.wallStyle + "/" + e.room.view'));
check('…with a word about it', await toasted('A', /Космічна/));
await a.getByRole('button', { name: 'Повернути попередню кімнату' }).click();
check('the previous room comes back', await until(async () => (await live(a, 'JSON.stringify(app.room.items.map((i) => i.kind))')) === before));

// ======================================================================== weather
console.log('weather');
const setWeather = async (weather, view = 'city') => {
  await a.evaluate(([weather, view]) => {
    const app = window.__stores.app.getState();
    app.setRoom({ ...app.room, weather, view });
  }, [weather, view]);
  await a.reload();
  await a.waitForFunction(() => window.__game?.engine);
  await a.waitForTimeout(400);
  return probe(a, 'e.weather');
};
let w = await setWeather('rain');
check('rain falls', w.kind === 'rain' && w.amount > 0.99, JSON.stringify(w));
w = await setWeather('snow');
check('snow falls, and some lies on the ledge', w.kind === 'snow' && w.amount > 0.99 && w.pile > 0.3, JSON.stringify(w));
w = await setWeather('clear');
check('a clear sky', w.kind === 'clear', JSON.stringify(w));
w = await setWeather('snow', 'space');
check('no weather in space', w.kind === 'clear', JSON.stringify(w));
w = await setWeather('rain', 'underwater');
check('…or under water', w.kind === 'clear', JSON.stringify(w));
const auto = await a.evaluate(() => {
  const { autoWeather, weatherOf } = window.__weather;
  const count = (month, view) => {
    const n = { clear: 0, rain: 0, snow: 0 };
    for (let i = 0; i < 300; i++) n[autoWeather(Date.UTC(2026, month, 1) + i * 20 * 60000, view)]++;
    return n;
  };
  const t = Date.UTC(2026, 11, 10, 12);
  return {
    dec: count(11, 'city'),
    jul: count(6, 'city'),
    winter: count(6, 'winter'),
    desert: count(0, 'desert'),
    same: autoWeather(t, 'city') === autoWeather(t + 60000, 'city') && autoWeather(t, 'city') === weatherOf('auto', 'city', t),
    sound: weatherOf('clear', 'city', t, true) === 'rain' && weatherOf('snow', 'city', t, true) === 'snow' && weatherOf('clear', 'space', t, true) === 'clear',
  };
});
check('“changes by itself”: December brings snow and rain, and clear spells', auto.dec.snow > 30 && auto.dec.rain > 10 && auto.dec.clear > 60, JSON.stringify(auto.dec));
check('…July brings no snow', auto.jul.snow === 0 && auto.jul.rain > 30, JSON.stringify(auto.jul));
check('…a winter view never rains', auto.winter.rain === 0 && auto.winter.snow > 30, JSON.stringify(auto.winter));
check('…the desert never snows', auto.desert.snow === 0, JSON.stringify(auto.desert));
check('…and the same for everyone at the same time (it holds for a while)', auto.same);
check('the rain sound brings rain, unless it snows (or there is no sky)', auto.sound);
await setWeather('auto');

// ======================================================================== friends, then the café
console.log('the cat café');
await openFriends(a, 'Друзі');
await a.getByRole('button', { name: 'Створити посилання' }).click();
const inv = await live(a, 'app.friends[0]');
const link = await a.evaluate(() => navigator.clipboard.readText());
await b.goto(base + q('b') + '#' + link.split('#')[1]);
await b.waitForSelector('.dock');
check('Anya and Bohdan become friends', await until(async () => !!(await live(a, 'app.friends[0]?.peer')) && !!(await live(b, 'app.friends[0]?.peer')), 8000));
check('…and see each other online', await until(async () => !!(await live(b, `live.friendsOnline['${inv.code}']`))));
await closePanel(a);
await closePanel(b);

// Anya goes to the café from the top bar
const cafeBtn = (p) => p.locator('.top-btn.is-place');
check('the top bar has a way to the café', (await cafeBtn(a).getAttribute('title'))?.includes('котокафе'));
await cafeBtn(a).click();
check('Anya is in the café', await until(async () => (await live(a, 'live.place')) === 'cafe' && (await live(a, 'live.net.status')) === 'open'));
check('…the room shows the café', await until(async () => (await probe(a, 'e.room.place')) === 'cafe'));
const cats = await probe(a, 'Object.keys(e.pets)');
check('…with its four cats (and not her own)', cats.length === 4 && cats.every((id) => id.startsWith('cafe-cat')), cats.join(','));
check('…a banner says so', (await a.locator('.banner').innerText()).includes('котокафе'));
check('…the café cannot be rearranged', await dock(a, 0).isDisabled());
check('…the top bar now leads home', (await cafeBtn(a).getAttribute('title')) === 'Додому');
const deskInCafe = await a.evaluate(() => window.__game.engine.goSit(true));
check('…she can sit down to study at the long table', deskInCafe && (await until(async () => (await probe(a, 'e.self.pose')) === 'sit', 9000)));
const cafeCode = await live(a, 'live.net.code');

// Bohdan sees it among his friends and joins
check('Bohdan is told Anya is in the café', await toasted('B', /Аня у котокафе/));
check('…his friends list knows where she is', await until(async () => (await live(b, `live.friendsOnline['${inv.code}']?.place`)) === 'cafe' && (await live(b, `live.friendsOnline['${inv.code}']?.room`)) === cafeCode));
await openFriends(b, 'Котокафе');
check('…the café tab lists her', (await b.locator('.side .club-member', { hasText: 'Аня' }).count()) === 1);
await b.locator('.side .club-member', { hasText: 'Аня' }).getByRole('button', { name: 'Приєднатися' }).click();
check('Bohdan comes into the café', await until(async () => (await live(b, 'live.guestRoom?.place')) === 'cafe', 8000));
check('…sees the café', await until(async () => (await probe(b, 'e.room.place')) === 'cafe'));
check('…its cats', await until(async () => (await probe(b, 'Object.keys(e.pets).length')) === 4));
check('…is welcomed', await toasted('B', /Ласкаво просимо в котокафе! Тут Аня/));
check('…the banner says where he is', await until(async () => (await b.locator('.banner').innerText()).includes('котокафе')));
check('…and they see each other', await until(async () => (await b.locator('.who .who-nick').allTextContents()).includes('Аня') && (await a.locator('.who .who-nick').allTextContents()).includes('Богдан')));
check('Anya hears he came in', await until(async () => (await live(a, 'live.chat.map((m) => m.text).join("|")')).includes('Богдан заходить у котокафе')));
check('…and her café tab counts two', await (async () => {
  await openFriends(a, 'Котокафе');
  return until(async () => (await a.locator('.side').innerText()).includes('Зараз у котокафе: 2'));
})());

// chat in the café
await b.evaluate(() => window.__stores.live.setState({ panel: null }));
if (!(await b.locator('.chat-form input').count())) await b.locator('.chat-fab').click();
await b.locator('.chat-form input').fill('Какао?');
await b.locator('.chat-form input').press('Enter');
check('they can chat there', await until(async () => (await live(a, 'live.chat.map((m) => m.text).join("|")')).includes('Какао?')));

// Anya goes home: the café was opened only for this, so it closes
await cafeBtn(a).click();
check('Anya is home again', await until(async () => (await live(a, 'live.place')) === null && (await live(a, 'live.net.status')) === 'off'));
check('…in her own room', await until(async () => (await probe(a, 'e.room.place ?? null')) === null));
check('Bohdan is told the café closed', await toasted('B', /Котокафе зачинилося/));
check('…and is home too', await until(async () => (await live(b, 'live.net.status')) === 'off' && (await probe(b, 'e.room.place ?? null')) === null));

// Anya opens her room; Bohdan visits; she takes everyone to the café and back
await openFriends(a, 'Друзі');
await a.getByRole('button', { name: 'Відчинити кімнату' }).click();
check('Anya opens her room', await until(async () => (await live(a, 'live.net.status')) === 'open'));
const roomCode = await live(a, 'live.net.code');
check('…Bohdan sees it', await until(async () => (await live(b, `live.friendsOnline['${inv.code}']?.room`)) === roomCode && !(await live(b, `live.friendsOnline['${inv.code}']?.place`))));
await openFriends(b, 'Друзі');
await b.getByRole('button', { name: 'У гості' }).click();
check('…and visits', await until(async () => (await live(b, 'live.net.status')) === 'open' && !!(await live(b, 'live.guestRoom')), 8000));
check('…her room, not the café', (await probe(b, 'e.room.place ?? null')) === null);
await closePanel(a);
await cafeBtn(a).click();
check('she goes to the café and he comes along', await until(async () => (await live(b, 'live.guestRoom?.place')) === 'cafe' && (await probe(b, 'e.room.place')) === 'cafe'));
check('…the same session: nobody had to reconnect', (await live(a, 'live.net.code')) === roomCode && (await live(b, 'live.net.status')) === 'open');
check('…friends see her in the café', await until(async () => (await live(b, `live.friendsOnline['${inv.code}']?.place`)) === 'cafe'));
await cafeBtn(a).click();
check('back home, he follows her into her room', await until(async () => (await live(b, 'live.guestRoom?.place ?? null')) === null && (await probe(b, 'e.room.place ?? null')) === null));
check('…and her room stays open', (await live(a, 'live.net.status')) === 'open' && (await live(b, 'live.net.status')) === 'open');
check('…she can rearrange it again', !(await dock(a, 0).isDisabled()));

// Bohdan, a guest, goes to a café of his own: he leaves her room first
await closePanel(b);
await cafeBtn(b).click();
check('Bohdan opens a café of his own', await until(async () => (await live(b, 'live.place')) === 'cafe' && (await live(b, 'live.net.role')) === 'host' && (await live(b, 'live.net.status')) === 'open', 8000));
check('…having left her room', await until(async () => Object.keys(await live(a, 'live.peers')).length === 0));
check('…and Anya sees him there', await until(async () => (await live(a, `live.friendsOnline['${inv.code}']?.place`)) === 'cafe'));

if (phone) {
  // on a narrow screen the café button keeps just its icon, and the top bar still fits
  const fits = await a.evaluate(() => document.querySelector('.top').scrollWidth <= document.querySelector('.top').clientWidth + 1);
  check('the top bar fits on a phone', fits);
  check('…the café button shows only its icon', !(await a.locator('.top-btn.is-place .top-btn-label').isVisible()) && (await a.locator('.top-btn.is-place .ico').isVisible()));
}

check('no errors on the pages', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nall ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
