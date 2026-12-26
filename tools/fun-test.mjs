// The playful bits, end to end (?net=local: same-browser channel, nothing leaves the computer).
//   node tools/fun-test.mjs [--url=http://localhost:5173/] [--phone]
// At home the surprises come by the clock (a minute in, then every five minutes) and a parcel waits by the
// door until it is opened. Anya goes to the cinema: it puts itself together, she dances, switches the disco
// ball on; Bohdan comes late and sees the ball on and her dancing; the arcade machine offers games and drops
// a link into the chat; she hops straight to the café and he follows.
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const phone = process.argv.includes('--phone');
const run = Date.now();
const q = (p) => `?net=local&profile=fun-${p}-${run}`;
const seed = (p, nick, avatar) => [`zatyshok:v1:fun-${p}-${run}`, JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true, interests: [] }, lightMode: 'day', lang: 'uk', autoLife: false, kindness: true }, version: 3 })];
const results = [];
const check = (name, ok, extra = '') => {
  results.push(!!ok);
  console.log(ok ? '  ok  ' : '  FAIL', name, extra === '' ? '' : ' — ' + extra);
};
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const options = { viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}), locale: 'uk-UA' };
const ctx = await browser.newContext(options);
const errors = [];
const open = async (context, tag, p, nick, avatar) => {
  const page = await context.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket/.test(m.text()) && (errors.push(m.text()), console.log(`[${tag} error]`, m.text().slice(0, 200))));
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed(p, nick, avatar));
  return page;
};
const a = await open(ctx, 'A', 'a', 'Аня', 'mia');
const b = await open(ctx, 'B', 'b', 'Богдан', 'dan');
const live = (p, f) =>
  p.evaluate((src) => {
    const { app, live } = window.__stores;
    return new Function('live', 'app', `return (${src})`)(live.getState(), app.getState());
  }, f);
const probe = (p, f) => p.evaluate((src) => new Function('e', `return (${src})`)(window.__game.engine?.probe()), f);
const press = (loc) => (phone ? loc.tap() : loc.click());
/** A tap on a spot of the room (room units), scrolled into sight first. */
const tapRoom = async (p, x, y) => {
  const at = await p.evaluate(
    ([x, y]) => {
      const c = document.querySelector('.room canvas');
      const sc = c.closest('.room-scroll');
      if (sc) sc.scrollLeft = (c.clientWidth * x) / 960 - sc.clientWidth / 2;
      const r = c.getBoundingClientRect();
      return [r.left + (r.width * x) / 960, r.top + (r.height * y) / 480];
    },
    [x, y],
  );
  await p.waitForTimeout(80);
  await (phone ? p.touchscreen.tap(at[0], at[1]) : p.mouse.click(at[0], at[1]));
};

// ======================================================================== surprises by the clock
console.log('surprises');
await a.clock.install();
await a.goto(base + q('a'));
await a.waitForSelector('.dock');
await a.waitForFunction(() => window.__life && window.__game?.engine);
const shown = () => a.evaluate(() => window.__life.shown.length);
// the room's life ticks twice a second: let it tick once, so that the minute starts counting
await a.clock.runFor(1000);
await a.clock.fastForward(50_000);
await a.waitForTimeout(300);
check('no surprise in the first fifty seconds', (await shown()) === 0);
await a.clock.fastForward(12_000);
check('the first surprise comes a minute after the room opens', await until(async () => (await shown()) === 1, 3000), String(await shown()));
await a.clock.fastForward(4 * 60_000);
await a.waitForTimeout(300);
check('…the next one not before five minutes', (await shown()) === 1);
await a.clock.fastForward(62_000);
check('…and then it comes', await until(async () => (await shown()) === 2, 3000), String(await shown()));

// a parcel by the door (one of the two surprises above may already have been a parcel)
const had = await probe(a, 'e.gift');
check('a parcel can be left by the door', !!had || (await a.evaluate(() => window.__life.surprise('parcel'))) === 'parcel');
const gift = await probe(a, 'e.gift');
check('the parcel stands on the floor with a kind word inside', !!gift && gift.y > 330 && gift.text.length > 8, JSON.stringify(gift));
const more = await a.evaluate(() => [window.__life.surprise('parcel'), ...Array.from({ length: 12 }, () => window.__life.surprise())]);
check('while it waits no second parcel comes; other surprises still do', !more.includes('parcel') && more.every(Boolean) && (await probe(a, 'e.gift.text')) === gift.text, more.join(' '));
await tapRoom(a, gift.x, gift.y - 14);
check('a tap opens it: the word floats up and the parcel is gone', await until(async () => (await probe(a, 'e.gift')) === null && (await probe(a, 'e.moments')).includes(gift.text)), JSON.stringify(await probe(a, 'e.moments')));
check('a new parcel may come after that', (await a.evaluate(() => window.__life.surprise('parcel'))) === 'parcel');

// ======================================================================== the cinema puts itself together
console.log('the cinema');
await press(a.locator('.top-btn.is-cinema'));
await a.waitForFunction(() => window.__game?.engine?.probe().room.place === 'cinema');
const early = await probe(a, 'e.intro');
check('the cinema puts itself together when one walks in', early >= 0 && early < 1.5, String(early));
check('…and stands within a few seconds', await until(async () => (await probe(a, 'e.intro')) === -1, 5000));

await press(a.locator('.dance-fab'));
check('the dance button: the avatar dances', await until(async () => (await probe(a, 'e.own.dance')) === true && (await a.locator('.dance-fab').getAttribute('aria-pressed')) === 'true'));
for (let k = 2; k <= 5; k++) {
  await press(a.locator('.dance-fab'));
  await until(async () => (await probe(a, 'e.self.dance')) === k);
}
check('each press starts the next dance, five in all', (await probe(a, 'e.self.dance')) === 5 && (await until(async () => (await a.locator('.dance-fab').getAttribute('data-dance')) === '5')));
await press(a.locator('.dance-fab'));
check('a press after the fifth dance stops', await until(async () => (await probe(a, 'e.own.dance')) === false && !(await probe(a, 'e.self.dance'))));
await press(a.locator('.dance-fab'));
await until(async () => (await probe(a, 'e.self.dance')) === 1);
// (on a phone the docked screen covers the ball: there the button next to the dance button does it)
await (phone ? a.locator('.disco-fab').tap() : tapRoom(a, 852, 66));
check('a tap on the disco ball switches it on', await until(async () => (await probe(a, 'e.disco')) === true && (await live(a, 'live.disco.n')) === 1));

// ======================================================================== a friend comes late
const code = await live(a, 'live.net.code');
await b.goto(base + q('b') + '#/r/' + encodeURIComponent(code));
check('Bohdan comes in and the cinema puts itself together for him too', await until(async () => (await live(b, 'live.guestRoom?.place')) === 'cinema' && (await probe(b, 'e?.intro')) !== undefined, 9000));
check('…he finds the ball already on', await until(async () => (await probe(b, 'e.disco')) === true, 7000));
check('…and sees Anya dancing', await until(async () => Object.values(await probe(b, 'e.remotes')).some((r) => r.dance === 1 && r.pose === 'stand'), 5000));
await until(async () => (await probe(b, 'e.intro')) === -1, 5000);
await press(b.locator('.disco-fab'));
check('Bohdan presses the disco button: it goes off for both', await until(async () => (await probe(a, 'e.disco')) === false && (await probe(b, 'e.disco')) === false));
await a.evaluate(() => window.__game.engine.walkTo({ x: 300, y: 440 }));
check('a step somewhere ends the dance', await until(async () => (await probe(a, 'e.own.dance')) === false && (await a.locator('.dance-fab').getAttribute('aria-pressed')) === 'false'));

// ======================================================================== the arcade machine
console.log('the arcade');
// (the screen of a phone follows a walking avatar: let her arrive first)
await until(async () => (await probe(a, 'e.self.pose')) === 'stand' && Math.abs((await probe(a, 'e.self.x')) - 300) < 3, 8000);
const arcade = await a.evaluate(() => {
  const e = window.__game.engine.probe();
  const box = e.boxes[e.room.items.find((i) => i.kind === 'arcade').id];
  return [box.x + box.w / 2, box.y + box.h / 2];
});
await tapRoom(a, ...arcade);
check('a tap on the arcade machine opens “play together”', await until(async () => (await live(a, 'live.panel')) === 'games' && (await a.locator('.side .game-row').count()) === 5));
const links = await a.locator('.side a[href]').evaluateAll((l) => l.map((x) => [x.href, x.target, x.rel]));
check('…games and Steam open on their own sites, in a new tab', links.length === 8 && links.every(([h, t, r]) => h.startsWith('https://') && t === '_blank' && /noopener/.test(r)) && links.filter(([h]) => h.startsWith('https://store.steampowered.com/')).length === 3, String(links.length));
await press(a.locator('.side .game-row').first().getByRole('button'));
check('“to the chat” calls the friend to the game by name (the chat carries no links)', await until(async () => await live(b, 'live.chat.some((m) => /skribbl/i.test(m.text) && !/skribbl\\.io/.test(m.text) && m.nick === "Аня")')));
await a.evaluate(() => window.__stores.live.setState({ panel: null }));

// ======================================================================== straight from place to place
console.log('place to place');
check('in the own cinema the top bar leads home and straight to the café', (await a.locator('.top-btn.is-place').count()) === 1 && (await a.locator('.top-btn.is-cafe').count()) === 1 && (await b.locator('.top-btn.is-cafe').count()) === 0);
await press(a.locator('.top-btn.is-cafe'));
check('one press and Anya is in the café', await until(async () => (await live(a, 'live.place')) === 'cafe' && (await probe(a, 'e.room.place')) === 'cafe'));
check('…Bohdan goes with her', await until(async () => (await live(b, 'live.guestRoom?.place')) === 'cafe' && (await probe(b, 'e.room.place')) === 'cafe', 8000));
check('…and from the café there is a way straight back', (await a.locator('.top-btn.is-cinema').count()) === 1);
const fits = await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll('.top .top-btn')].every((x) => x.getBoundingClientRect().right <= window.innerWidth + 1));
check('the top bar fits the screen', fits);
await press(a.locator('.top-btn.is-place'));
check('home again', await until(async () => (await live(a, 'live.place')) === null && (await probe(a, 'e.room.place')) === undefined));

// ======================================================================== no animation for those who asked for less motion
const calm = await browser.newContext({ ...options, reducedMotion: 'reduce' });
const c = await open(calm, 'C', 'c', 'Соня', 'olya');
await c.goto(base + q('c'));
await c.waitForFunction(() => window.__game?.engine);
await press(c.locator('.top-btn.is-cinema'));
await c.waitForFunction(() => window.__game?.engine?.probe().room.place === 'cinema');
check('with “reduce motion” set on the device the cinema just stands there', (await probe(c, 'e.intro')) === -1);
check('no script errors on the pages', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
