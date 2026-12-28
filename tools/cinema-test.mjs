// The cinema, end to end (?net=local: same-browser channel; YouTube's frame is replaced by a stand-in that
// speaks the same messages, so nothing leaves the computer).
//   node tools/cinema-test.mjs [--url=http://localhost:5173/] [--phone]
// Anya opens the cinema, Bohdan comes by her invite; she puts on a video; the remote is hers alone until she lets
// everybody use it; then he pauses it (a double click is one press), she seeks, he plays;
// he leaves and comes back in the middle; they see each other's pointers; a video the browser will not start
// with sound starts silent; the screen fills the room, the whole window, and shrinks; both show their screens (a stand-in picture:
// between two tabs only the word about a shown screen travels, not the picture); the video is switched off; she
// goes home.
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const phone = process.argv.includes('--phone');
const run = Date.now();
const q = (p) => `?net=local&profile=cin-${p}-${run}`;
const seed = (p, nick, avatar) => [`zatyshok:v1:cin-${p}-${run}`, JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true, interests: [] }, lightMode: 'day', lang: 'uk', autoLife: false, kindness: false }, version: 3 })];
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

// what stands in for YouTube's frame: it keeps time, obeys play / pause / seek / mute and reports like the real one
const PLAYER = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#234"><script>
const q = new URLSearchParams(location.search);
const blocked = location.pathname.includes('BLOCKED');
let t = Number(q.get('start') || 0), state = q.get('autoplay') === '1' && !blocked ? 1 : 5, muted = false, volume = 100, last = Date.now(), listening = false;
const log = [];
const info = () => ({ currentTime: t, playerState: state, duration: 600, muted });
const send = (event, i) => parent.postMessage(JSON.stringify({ event, info: i, id: 1 }), '*');
setInterval(() => { const now = Date.now(); if (state === 1) t += (now - last) / 1000; last = now; if (listening) send('infoDelivery', info()); }, 200);
addEventListener('message', (e) => {
  let d; try { d = JSON.parse(e.data); } catch { return; }
  if (d.event === 'listening') { if (!listening) { listening = true; send('initialDelivery', info()); send('onReady', null); } return; }
  if (d.event !== 'command') return;
  log.push(d.func);
  if (d.func === 'playVideo' && (!blocked || muted)) state = 1;
  if (d.func === 'pauseVideo') state = 2;
  if (d.func === 'seekTo') t = d.args[0];
  if (d.func === 'mute') muted = true;
  if (d.func === 'unMute') muted = false;
  if (d.func === 'setVolume') volume = d.args[0];
});
window.__player = () => ({ t, state, muted, volume, log, q: location.search });
</script>`;

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({
  viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 },
  ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  locale: 'uk-UA',
});
const errors = [];
const outside = [];
const toasts = { A: [], B: [] };
const pages = {};
await ctx.route('https://www.youtube-nocookie.com/embed/**', (r) => r.fulfill({ contentType: 'text/html', body: PLAYER }));
for (const [tag, p, nick, avatar] of [
  ['A', 'a', 'Аня', 'mia'],
  ['B', 'b', 'Богдан', 'dan'],
]) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket/.test(m.text()) && (errors.push(m.text()), console.log(`[${tag} error]`, m.text().slice(0, 200))));
  page.on('request', (r) => !r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && outside.push({ tag, url: r.url(), at: Date.now() }));
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), seed(p, nick, avatar));
  await page.exposeFunction('__toast', (text) => toasts[tag].push(text));
  // what stands in for the browser's "choose what to share" window: a small moving picture
  await page.addInitScript((none) => {
    if (none) return void (navigator.mediaDevices.getDisplayMedia = undefined);
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      const g = c.getContext('2d');
      let i = 0;
      setInterval(() => ((g.fillStyle = `hsl(${(i += 20) % 360} 80% 50%)`), g.fillRect(0, 0, 320, 180)), 100);
      return (window.__shown = c.captureStream(10));
    };
  }, phone && tag === 'B');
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
const press = (loc) => (phone ? loc.tap() : loc.click());
/** The stand-in player of a page: where it is, whether it plays, what it was told. */
const player = async (p) => {
  const f = p.frames().find((x) => x.url().startsWith('https://www.youtube-nocookie.com/embed/'));
  return f ? f.evaluate(() => window.__player?.()).catch(() => null) : null;
};
const pos = (p) => p.evaluate(() => window.__tv.tvPos(window.__stores.live.getState().tv));

// ======================================================================== the way there
console.log('the cinema');
await a.goto(base + q('a'));
await a.waitForSelector('.dock');
await a.waitForFunction(() => window.__places && window.__game?.engine && window.__tv);
const links = await a.evaluate(() => {
  const y = window.__tv.parseYouTube;
  return {
    watch: y('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=90s'),
    short: y('youtu.be/aqz-KE-bpKQ?t=1m30s'),
    shorts: y('https://m.youtube.com/shorts/aqz-KE-bpKQ'),
    embed: y('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?start=12'),
    bare: y('aqz-KE-bpKQ'),
    other: y('https://example.com/watch?v=aqz-KE-bpKQ'),
    list: y('https://www.youtube.com/playlist?list=PL123'),
    junk: y('javascript:alert(1)'),
  };
});
check('a YouTube link is understood in all its usual forms', links.watch?.id === 'aqz-KE-bpKQ' && links.watch.t === 90 && links.short?.t === 90 && links.shorts?.id === 'aqz-KE-bpKQ' && links.embed?.t === 12 && links.bare?.t === 0, JSON.stringify(links.watch));
check('…and anything else is refused', links.other === null && links.list === null && links.junk === null);

const cinemaBtn = a.locator('.top-btn.is-cinema');
check('the top bar has a way to the cinema', (await cinemaBtn.getAttribute('title'))?.includes('кінозал'));
await press(cinemaBtn);
check('Anya is in the cinema, open to friends', await until(async () => (await live(a, 'live.place')) === 'cinema' && (await live(a, 'live.net.status')) === 'open'));
check('…the room shows it, with its own cat', await until(async () => (await probe(a, 'e.room.place')) === 'cinema' && (await probe(a, 'Object.keys(e.pets).join()')) === 'cinema-cat-1'));
check('…and the top bar says so, with one way home', (await until(async () => /Кінозал/.test((await a.locator('.brand').textContent().catch(() => '')) ?? ''))) && (await a.locator('.top-btn.is-home').count()) === 1);
check('the screen is there, empty, with a button for YouTube', (await a.locator('.tv .tv-idle').count()) === 1 && (await a.locator('.tv iframe').count()) === 0);
const seats = await a.evaluate(() => {
  const e = window.__game.engine;
  const room = window.__places.placeLayout('cinema');
  const of = (kind) => room.items.filter((i) => i.kind === kind).map((i) => e.seatSpot(i.id, 0)?.dir);
  return { pouf: of('pouf'), bag: of('beanbag'), sofa: [...of('sofa_three'), ...of('sofa_two')], n: room.items.filter((i) => ['pouf', 'beanbag'].includes(i.kind)).length };
});
check('twelve seats face the screen; the sofas face the room', seats.n === 12 && [...seats.pouf, ...seats.bag].every((d) => d === 'N') && seats.sofa.every((d) => d === 'S'), JSON.stringify(seats));
const pic = await a.evaluate(() => fetch('assets/presets/cinema.png').then((r) => r.ok).catch(() => false));
check('the cinema has its picture for the friends panel', pic);
check('nothing outside the site was asked for so far', outside.length === 0, outside.map((o) => o.url).join(' '));

// ======================================================================== a friend comes
const code = await live(a, 'live.net.code');
await b.goto(base + q('b') + '#/r/' + encodeURIComponent(code));
check('Bohdan comes in by the invite and sees the cinema', await until(async () => (await live(b, 'live.guestRoom?.place')) === 'cinema' && (await b.locator('.tv').count()) === 1, 9000));
check('…and is welcomed there', await toasted('B', /кінозал/));
check('…Anya is told he came', await until(async () => (await live(a, 'live.chat.some((m) => m.system && /Богдан заходить в кінозал/.test(m.text))'))));

// ======================================================================== one video for both
console.log('watching together');
await press(a.locator('.tv-idle .tv-btn.is-main'));
await a.locator('.tv-form input').fill('https://example.com/video');
await a.locator('.tv-form input').press('Enter');
check('a link that is not YouTube is refused with a word', (await a.locator('.tv-bad').count()) === 1 && (await live(a, 'live.tv')) === null);
await a.locator('.tv-form input').fill('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=90');
await a.locator('.tv-form input').press('Enter');
check('Anya puts on a video: it starts for her from the chosen second', await until(async () => (await player(a))?.state === 1 && /start=90/.test((await player(a)).q)), JSON.stringify(await player(a)));
check('…and for Bohdan, the same video', await until(async () => (await live(b, 'live.tv?.v')) === 'aqz-KE-bpKQ' && (await player(b))?.state === 1), JSON.stringify(await player(b)));
const frame = await b.locator('.tv iframe').evaluate((f) => ({ src: f.src, sandbox: f.getAttribute('sandbox'), ref: f.referrerPolicy, events: getComputedStyle(f).pointerEvents }));
check('…in YouTube’s cookie-less frame, which cannot open windows or take clicks', frame.src.startsWith('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?') && !/allow-popups|allow-top-navigation/.test(frame.sandbox) && frame.events === 'none' && frame.ref === 'strict-origin-when-cross-origin', JSON.stringify(frame));
await a.waitForTimeout(1500);
const together = async () => Math.abs((await player(a)).t - (await player(b)).t);
check('…at the same place in it', (await together()) < 1.5, (await together()).toFixed(2) + ' s apart');
check('nothing but YouTube’s frame was asked for from outside', outside.every((o) => o.url.startsWith('https://www.youtube-nocookie.com/embed/')), [...new Set(outside.map((o) => new URL(o.url).host))].join(' '));

// ---- whose remote it is
console.log('whose remote');
const mainB = b.locator('.tv-bar .tv-btn.is-main');
check('the remote is the owner’s: Bohdan’s buttons are switched off, with a word why', (await mainB.isDisabled()) && (await b.locator('.tv-bar .tv-seek').isDisabled()) && (await b.locator('.tv-bar .tv-owner').count()) === 1 && /господар/.test((await b.locator('.tv-bar .tv-owner').getAttribute('title')) ?? ''));
check('…Anya’s work, and she has the switch that lets everybody', !(await a.locator('.tv-bar .tv-btn.is-main').isDisabled()) && (await a.locator('.tv-bar .tv-open').getAttribute('aria-pressed')) === 'false' && (await b.locator('.tv-open').count()) === 0);
await press(b.locator('.tv-tile.is-video'));
const refused = await b.evaluate(() => window.__tv.tvSet({ playing: false }));
await b.waitForTimeout(700);
check('…a press on the picture or the remote does nothing for Bohdan but tell him why', (await toasted('B', /керує господар/)) && refused === false && (await live(a, 'live.tv.playing')) === true && (await live(b, 'live.tv.playing')) === true && (await player(a)).state === 1);
// a made-up message past the buttons: "switch the video off", with a high counter
const nBefore = await live(a, 'live.tv.n');
await b.evaluate((n) => window.__tv.send('tv', JSON.stringify(['', 0, 0, n + 50, 1])), nBefore);
check('…a change that slips past the buttons is ignored, and the owner says the true state over it', (await until(async () => (await live(a, 'live.tv.n')) === nBefore + 1 && (await live(b, 'live.tv?.n')) === nBefore + 1)) && (await live(a, 'live.tv.v')) === 'aqz-KE-bpKQ' && (await live(b, 'live.tv.v')) === 'aqz-KE-bpKQ' && (await live(b, 'live.tv.open')) !== true && (await player(a)).state === 1);
await press(a.locator('.tv-bar .tv-open'));
check('Anya lets everybody use the remote: Bohdan’s buttons come alive', await until(async () => (await live(b, 'live.tv.open')) === true && !(await mainB.isDisabled()) && (await b.locator('.tv-owner').count()) === 0) && (await a.locator('.tv-bar .tv-open').getAttribute('aria-pressed')) === 'true');
const nOpen = await live(a, 'live.tv.n');
if (phone) {
  await mainB.tap();
  await mainB.tap();
} else await mainB.dblclick();
check('Bohdan presses pause twice in a hurry: it is one press, it stops for Anya too', await until(async () => (await player(a))?.state === 2 && (await player(b))?.state === 2 && (await live(a, 'live.tv.playing')) === false));
await b.waitForTimeout(700);
check('…and stays stopped', (await live(a, 'live.tv.playing')) === false && (await live(b, 'live.tv.playing')) === false && (await live(a, 'live.tv.n')) === nOpen + 1, `${nOpen} → ${await live(a, 'live.tv.n')}`);
check('…and she sees who pressed', (await live(a, 'live.tv.by')) === 'Богдан');
await a.evaluate(() => window.__tv.tvSet({ t: 300 }));
check('Anya moves to minute five: Bohdan’s video goes there, still paused', await until(async () => Math.abs((await player(b)).t - 300) < 1 && (await player(b)).state === 2), JSON.stringify(await player(b)));
// (a guest's remote answers once a second)
await b.waitForTimeout(1100);
await press(b.locator('.tv-bar .tv-btn.is-main'));
check('Bohdan presses play: it goes on for both', await until(async () => (await player(a))?.state === 1 && (await player(b))?.state === 1));
await a.waitForTimeout(1200);
check('…together', (await together()) < 1.5, (await together()).toFixed(2) + ' s apart');
if (!phone) {
  await a.locator('.tv-bar .tv-skip').nth(1).click();
  check('the +10 button jumps ahead for both', await until(async () => (await pos(a)) > 309 && Math.abs((await player(b)).t - (await player(a)).t) < 1.5), `${(await pos(a)).toFixed(1)}`);
}

await press(a.locator('.tv-tile.is-video'));
check('a press on the picture itself is the pause button: it stops for both', await until(async () => (await player(a))?.state === 2 && (await player(b))?.state === 2 && (await live(b, 'live.tv.playing')) === false));
await b.waitForTimeout(1100);
await press(b.locator('.tv-tile.is-video'));
check('…and the next press goes on, for both', await until(async () => (await player(a))?.state === 1 && (await player(b))?.state === 1 && (await live(a, 'live.tv.by')) === 'Богдан'));

// ======================================================================== coming late
console.log('coming late');
await press(b.locator('.top-btn.is-place'));
check('Bohdan goes home', await until(async () => (await live(b, 'live.net.status')) === 'off' && (await live(b, 'live.tv')) === null));
await b.goto(base + q('b') + '#/r/' + encodeURIComponent(code));
check('he comes back in the middle of the video and it is on for him', await until(async () => (await live(b, 'live.tv?.v')) === 'aqz-KE-bpKQ' && (await player(b))?.state === 1, 10000));
await b.waitForTimeout(1500);
check('…at the place where Anya is', (await together()) < 2.5, (await together()).toFixed(2) + ' s apart');
check('…and he learns that everybody may use the remote', await until(async () => (await live(b, 'live.tv.open')) === true && !(await b.locator('.tv-bar .tv-btn.is-main').isDisabled())));

// ======================================================================== pointers
console.log('pointers');
const point = async (p, sel, fx, fy) => {
  const r = await p.locator(sel).first().boundingBox();
  const x = r.x + r.width * fx;
  const y = r.y + r.height * fy;
  if (phone) await p.touchscreen.tap(x, y);
  else {
    await p.mouse.move(x - 30, y - 20);
    await p.mouse.move(x, y, { steps: 6 });
  }
};
// on a phone a tap on the floor also sends the avatar walking, which is fine: the pointer is shown all the same
await point(a, '.room canvas', 0.5, 0.92);
/** Where Bohdan sees the pointer inside `sel`, once it has come to rest near (x, y) per cent. */
const seen = async (sel, x, y) => {
  let at = null;
  await until(async () => {
    at = await b.locator(sel).evaluateAll((els) => (els.length === 1 ? { left: parseFloat(els[0].style.left), top: parseFloat(els[0].style.top), nick: els[0].textContent } : null));
    return !!at && Math.abs(at.left - x) < 2 && Math.abs(at.top - y) < 2;
  }, 4000);
  return at;
};
if (phone) {
  await point(a, '.tv-screen', 0.25, 0.4);
  await b.waitForTimeout(600);
  check('a finger on a phone is not a pointer: nothing is shown to the others', (await b.locator('.cur').count()) === 0);
} else {
  const where = await seen('.cur-layer > .cur', 50, 92);
  check('Bohdan sees Anya’s pointer on the floor, with her name', !!where && Math.abs(where.left - 50) < 2 && Math.abs(where.top - 92) < 2 && where.nick === 'Аня', JSON.stringify(where));
  await point(a, '.tv-screen', 0.25, 0.4);
  const onScreen = await seen('.tv-screen > .cur', 25, 40);
  check('…and over the video, at the same spot of the picture', !!onScreen && Math.abs(onScreen.left - 25) < 2 && Math.abs(onScreen.top - 40) < 2 && (await b.locator('.cur').count()) === 1, JSON.stringify(onScreen));
  check('Anya does not see a pointer of her own', (await a.locator('.cur').count()) === 0 || !(await a.locator('.cur').first().textContent()).includes('Аня'));
  check('a pointer that stands still is taken away after a few seconds', await until(async () => (await b.locator('.cur').count()) === 0, 7000));
}

// ======================================================================== walking looks even
console.log('walking');
await a.evaluate(() => window.__game.engine.standUp?.());
const cross = async () => {
  const idB = await b.evaluate(() => Object.keys(window.__stores.live.getState().peers)[0]);
  // Anya walks from one side of the hall to the other; Bohdan's picture of her is sampled every frame
  await a.evaluate(() => {
    const e = window.__game.engine;
    e.walkTo({ x: 120, y: 440 });
  });
  await until(async () => (await probe(a, 'e.self.pose')) === 'stand' && Math.abs((await probe(a, 'e.self.x')) - 120) < 2, 9000);
  // …and has come to rest on Bohdan's screen too
  await until(async () => Math.abs((await b.evaluate((id) => window.__game.engine.probe().remotes[id]?.rx, idB)) - 120) < 0.5, 4000);
  await b.waitForTimeout(300);
  await b.evaluate((id) => {
    window.__walk = [];
    const tick = () => {
      const r = window.__game.engine?.probe().remotes[id];
      if (r) window.__walk.push([performance.now(), r.rx, r.pose]);
      if (window.__walk.length < 2400) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, idB);
  await a.evaluate(() => window.__game.engine.walkTo({ x: 840, y: 440 }));
  await until(async () => (await probe(a, 'e.self.pose')) === 'stand' && Math.abs((await probe(a, 'e.self.x')) - 840) < 2, 9000);
  await b.waitForTimeout(900);
  const s = await b.evaluate(() => window.__walk);
  const first = s.findIndex((p, i) => i > 0 && p[1] - s[i - 1][1] > 0.2);
  let lastMove = first;
  for (let i = first; i < s.length; i++) if (i > 0 && s[i][1] - s[i - 1][1] > 0.05) lastMove = i;
  let stall = 0;
  let back = 0;
  let still = 0;
  let idle = 0;
  let where = null;
  // (she was not seen to move at all: the crossing counts as uneven, and is tried once more)
  if (first < 0) return { n: s.length, first };
  for (let i = first + 1; i <= lastMove; i++) {
    const d = s[i][1] - s[i - 1][1];
    if (d < -0.5) back++;
    if (d < 0.05) {
      still += s[i][0] - s[i - 1][0];
      idle += s[i][0] - s[i - 1][0];
      if (still > stall) {
        stall = still;
        where = [i, Math.round(s[i][1]), s[i][2]];
      }
    } else still = 0;
  }
  return { n: s.length, first, lastMove, where, stall: Math.round(stall), idle: Math.round(idle), back, end: s[s.length - 1]?.[1], took: Math.round(s[lastMove][0] - s[first][0]) };
};
const even = (w) => w.first > 0 && w.stall < 250 && w.idle < w.took * 0.08 && w.back === 0 && Math.abs(w.end - 840) < 2;
let walk = await cross();
// a rare half-second hiccup of the test browser itself (seen about once in ten runs, never twice in a row):
// one more crossing tells it from a walk that really stops and starts
if (!even(walk)) {
  console.log('  (once more; the first crossing: ' + JSON.stringify(walk) + ')');
  walk = await cross();
}
// one late message while the tests run four at a time makes a short pause; the old stop-and-go walk stood
// still for a large share of the way, which `idle` catches
check('Bohdan sees Anya cross the hall in one even walk: no stops, no steps back', even(walk), JSON.stringify(walk));

// ======================================================================== a video that will not start with sound
console.log('sound');
// (a tap on the picture in the pointer part paused the video on a phone; the next video starts playing anyway)
if (phone) check('a phone has no volume slider (its own buttons do that), the sound on/off button stays', !(await a.locator('.tv-vol').isVisible()) && (await a.locator('.tv-mute').isVisible()));
else {
  await a.locator('.tv-vol').fill('40');
  check('the volume slider turns the video down for this viewer only', await until(async () => (await player(a)).volume === 40) && (await player(b)).volume === 100, `${(await player(a)).volume} / ${(await player(b)).volume}`);
  await press(a.locator('.tv-mute'));
  check('…and the sound button still switches it off and on', await until(async () => (await player(a)).muted === true));
  await press(a.locator('.tv-mute'));
  await until(async () => (await player(a)).muted === false);
}
await a.evaluate(() => window.__tv.tvSet({ v: 'BLOCKED0000' }));
check('a video the browser will not start with sound starts silent', await until(async () => (await player(a))?.state === 1 && (await player(a)).muted && (await player(b))?.state === 1, 9000), JSON.stringify(await player(a)));
check('…with a button to turn the sound on', await until(async () => (await a.locator('.tv-chip').count()) === 1));
await press(a.locator('.tv-chip'));
check('…which turns it on, for this viewer only', await until(async () => (await player(a)).muted === false && (await a.locator('.tv-chip').count()) === 0) && (await player(b)).muted === true);
if (!phone) check('the chosen volume is kept for the next video', (await player(a)).volume === 40 && (await a.locator('.tv-vol').inputValue()) === '40', String((await player(a)).volume));

// ======================================================================== the screen grows and shrinks
console.log('the screen');
const room = await a.locator('.room-wrap').boundingBox();
const small = await a.locator('.tv').boundingBox();
const bar = await a.locator('.tv-bar').boundingBox();
const vp = a.viewportSize();
/** Is the chat (open or folded) clear of the remote? */
const clear = async (p) => {
  const bar = await p.locator('.tv-bar').boundingBox();
  const chat = await p.locator('.room-wrap .chat, .room-wrap .chat-fab').first().boundingBox();
  return !!bar && !!chat && (chat.y + chat.height <= bar.y + 1 || chat.y >= bar.y + bar.height - 1 || chat.x >= bar.x + bar.width - 1 || chat.x + chat.width <= bar.x + 1);
};
check('the remote fits on the screen', bar.x >= -1 && bar.x + bar.width <= vp.width + 1 && bar.height < (phone ? 100 : 60), `${Math.round(bar.x)}..${Math.round(bar.x + bar.width)} of ${vp.width}, ${Math.round(bar.height)} high`);
if (phone) {
  // the room is wider than a phone, so there the screen is docked at the top from the start
  check('on a phone the screen is docked at the top, as wide as the display, with the room below', Math.abs(small.x - room.x) < 2 && Math.abs(small.width - room.width) < 2 && Math.abs(small.y - room.y) < 2 && small.height >= (small.width * 9) / 16 && small.height < room.height * 0.7, `${Math.round(small.width)}×${Math.round(small.height)} of ${Math.round(room.width)}×${Math.round(room.height)}`);
  check('…and the chat is not on the remote', await clear(a));
  await press(a.locator('.tv-bar .tv-big'));
  check('…the button puts it back on the wall of the hall', await until(async () => (await a.locator('.tv').boundingBox()).width > vp.width + 50));
  await a.screenshot({ path: 'shots/cinema/test-phone-wall.png' }).catch(() => {});
  await press(a.locator('.tv-bar .tv-big'));
  check('…and docks it again', await until(async () => Math.abs((await a.locator('.tv').boundingBox()).width - small.width) < 2));
} else {
  await press(a.locator('.tv-bar .tv-big'));
  const big = await a.locator('.tv').boundingBox();
  check('“fill the room” spreads the screen over the whole room view', Math.abs(big.x - room.x) < 2 && Math.abs(big.width - room.width) < 2 && Math.abs(big.height - room.height) < 2 && big.width * big.height > small.width * small.height * 1.3, `${Math.round(small.width)}×${Math.round(small.height)} → ${Math.round(big.width)}×${Math.round(big.height)}`);
  check('…for Anya alone', !(await b.locator('.tv.is-big').count()));
  check('…the folded chat stands above the remote, not on the pause button', await until(async () => (await a.locator('.chat-fab').count()) === 1 && (await clear(a))));
  await a.locator('.chat-fab').click();
  check('…and so does the open chat', (await a.locator('.room-wrap .chat').count()) === 1 && (await clear(a)));
  await a.keyboard.press('Escape');
  await a.screenshot({ path: 'shots/cinema/test-big.png' }).catch(() => {});
  await press(a.locator('.tv-bar .tv-big'));
  check('…and back', await until(async () => Math.abs((await a.locator('.tv').boundingBox()).width - small.width) < 2));
}
await a.screenshot({ path: `shots/cinema/test${phone ? '-phone' : ''}.png` }).catch(() => {});

// ---- the whole window, without the menus
console.log('full screen');
const shownMenus = async (p) => (await p.locator('.top').isVisible()) && (await p.locator('.dock').isVisible());
await press(a.locator('.tv-bar .tv-fs'));
let fsBox = null;
check('“full screen” spreads the screen over the whole window', await until(async () => (fsBox = await a.locator('.tv').boundingBox()) && fsBox.x < 2 && fsBox.y < 2 && Math.abs(fsBox.width - vp.width) < 2 && Math.abs(fsBox.height - vp.height) < 2), JSON.stringify(fsBox));
check('…and puts the app’s menus away', !(await a.locator('.top').isVisible()) && !(await a.locator('.dock').isVisible()) && (await a.locator('.room-fab:visible').count()) === 0);
check('…for Anya alone', (await shownMenus(b)) && !(await b.locator('.tv.is-fs').count()));
check('…the chat stays within reach, clear of the remote', (await a.locator('.room-wrap .chat, .room-wrap .chat-fab').first().isVisible()) && (await until(() => clear(a), 2000)));
check('…the remote still works there', !(await a.locator('.tv-bar .tv-btn.is-main').isDisabled()) && (await a.locator('.tv-bar .tv-big').count()) === 0);
await a.screenshot({ path: `shots/cinema/test-full${phone ? '-phone' : ''}.png` }).catch(() => {});
if (phone) await press(a.locator('.tv-bar .tv-fs'));
else await a.keyboard.press('Escape');
check(`${phone ? 'the same button' : 'Esc'} brings everything back`, await until(async () => (await shownMenus(a)) && !(await a.locator('.tv.is-fs').count()) && Math.abs((await a.locator('.tv').boundingBox()).width - small.width) < 2));

// ======================================================================== showing screens
console.log('screens');
const tiles = (p) =>
  p.locator('.tv-screen > .tv-tile').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      const v = e.querySelector('video');
      return { share: e.classList.contains('is-share'), who: e.querySelector('.tv-who')?.textContent ?? '', wait: !!e.querySelector('.tv-wait'), picture: !!v && v.videoWidth > 0, muted: v?.muted, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
await press(a.locator('.tv-bar .tv-share'));
let ta = [];
check('Anya shows her screen: it stands beside the video, with her name, silent for herself', await until(async () => (ta = await tiles(a)).length === 2 && ta[1].share && ta[1].picture && ta[1].muted && ta[1].who === 'Аня' && !ta[1].wait), JSON.stringify(ta));
check('…the two halves share the screen side by side', Math.abs(ta[0].y - ta[1].y) < 2 && Math.abs(ta[0].w - ta[1].w) < 4 && ta[1].x > ta[0].x + ta[0].w - 2 && (await player(a))?.state === 1, JSON.stringify(ta.map((t) => [t.x, t.y, t.w, t.h])));
let tb = [];
check('Bohdan sees a tile for her screen at once (between two tabs the picture itself does not travel)', await until(async () => (tb = await tiles(b)).length === 2 && tb[1].share && tb[1].who === 'Аня' && tb[1].wait), JSON.stringify(tb));
if (phone) check('a phone has no button to show its screen, but watches', (await b.locator('.tv-share').count()) === 0);
else {
  await b.locator('.tv-bar .tv-share').click();
  check('Bohdan shows his too: three pictures stand as two by two, hers first for both', await until(async () => (ta = await tiles(a)).length === 3 && (tb = await tiles(b)).length === 3 && ta[1].who === 'Аня' && ta[2].who === 'Богдан' && tb[1].who === 'Аня' && tb[2].picture && ta[2].y > ta[0].y + 10 && Math.abs(ta[2].x - ta[0].x) < 2), JSON.stringify(ta.map((t) => [t.who, t.x, t.y])));
  await a.screenshot({ path: 'shots/cinema/test-screens.png' }).catch(() => {});
  // three more people "show" theirs: only four screens stand, the same four for everybody
  const many = await a.evaluate(() => {
    const { live } = window.__stores;
    const peers = live.getState().peers;
    const one = Object.values(peers)[0];
    live.setState({ peers: { ...peers, f1: { ...one, nick: 'Віка' }, f2: { ...one, nick: 'Гліб' }, f3: { ...one, nick: 'Дана' } } });
    const now = Date.now();
    ['f1', 'f2', 'f3'].forEach((id, i) => window.__tv.heardExtra('scr', id, JSON.stringify([1, now + i])));
    return window.__tv.shares().map((s) => s.id);
  });
  check('…never more than four screens at once', many.length === 4 && many.includes('') && many.includes('f2') && !many.includes('f3'), many.join());
  const fifth = await b.evaluate(async () => {
    const { live } = window.__stores;
    const peers = live.getState().peers;
    const one = Object.values(peers)[0];
    window.__tv.stopShare();
    live.setState({ peers: { ...peers, f1: one, f2: one, f3: one } });
    ['f1', 'f2', 'f3'].forEach((id, i) => window.__tv.heardExtra('scr', id, JSON.stringify([1, 1000 + i])));
    const ok = await window.__tv.startShare();
    return { ok, mine: window.__tv.shares().some((s) => !s.id), n: window.__tv.shares().length };
  });
  check('…a fifth person is told calmly that four are shown already', fifth.ok === false && !fifth.mine && fifth.n === 4 && (await toasted('B', /чотири екрани/)), JSON.stringify(fifth));
  // the made-up people "leave the room"
  for (const p of [a, b]) await p.evaluate(() => window.__stores.live.setState((s) => ({ peers: Object.fromEntries(Object.entries(s.peers).filter(([id]) => !/^f\d$/.test(id))) })));
  check('the screen of somebody who left the room drops off by itself', await until(async () => (await tiles(b)).length === 2 && (await tiles(a)).length === 2, 8000), `${(await tiles(a)).length} / ${(await tiles(b)).length}`);
  await b.locator('.tv-bar .tv-share').click();
  await until(async () => (await tiles(a)).length === 3);
  await b.evaluate(() => window.__shown.getVideoTracks()[0].dispatchEvent(new Event('ended')));
  check('the browser’s own “stop sharing” ends Bohdan’s show for both', await until(async () => (await tiles(a)).length === 2 && (await tiles(b)).length === 2 && (await b.locator('.tv-share.is-on').count()) === 0));
  // the owner takes the remote back while a guest shows a screen
  await b.locator('.tv-bar .tv-share').click();
  await until(async () => (await tiles(a)).length === 3);
  await a.locator('.tv-bar .tv-open').click();
  check('Anya takes the remote back: Bohdan’s show ends for both and he is told why', (await until(async () => (await tiles(a)).length === 2 && (await tiles(b)).length === 2)) && (await toasted('B', /лише господар/)) && (await b.evaluate(() => window.__shown.getTracks().every((t) => t.readyState === 'ended'))));
  const again = await b.evaluate(() => window.__tv.startShare());
  check('…and he cannot start another', again === false && (await b.locator('.tv-bar .tv-share').isDisabled()) && (await tiles(a)).length === 2);
  await a.locator('.tv-bar .tv-open').click();
  await until(async () => (await live(b, 'live.tv.open')) === true);
}
await press(a.locator('.tv-unshare'));
check('Anya stops hers with the cross on her tile: the video has the screen to itself again, the capture is ended', await until(async () => (await tiles(a)).length === 1 && (await tiles(b)).length === 1) && (await a.evaluate(() => window.__shown.getTracks().every((t) => t.readyState === 'ended'))));

// ======================================================================== whose cinema it is
console.log('whose cinema');
check('Bohdan cannot rearrange it', await b.locator('.dock .dock-btn').first().isDisabled());
await press(a.locator('.tv-bar .tv-open'));
check('the switch off again: the remote is Anya’s alone', await until(async () => (await live(b, 'live.tv.open')) === false && (await b.locator('.tv-bar .tv-btn.is-main').isDisabled()) && (await b.locator('.tv-bar .tv-btn').last().isDisabled())));
await press(a.locator('.tv-bar .tv-open'));
check('…and on: everybody’s', await until(async () => (await live(b, 'live.tv.open')) === true && !(await b.locator('.tv-bar .tv-btn').last().isDisabled())));
await press(a.locator('.dock .dock-btn').first());
check('Anya can: the panel is called “My cinema”', await until(async () => /Мій кінозал/.test((await a.locator('.side .panel-head').textContent().catch(() => '')) ?? '')));
await a.evaluate(() => window.__stores.live.setState({ panel: null }));

// ======================================================================== switching off, going home
console.log('the end');
await press(b.locator('.tv-bar .tv-btn').last());
check('Bohdan switches the screen off: it goes dark for both', await until(async () => (await a.locator('.tv iframe').count()) === 0 && (await b.locator('.tv iframe').count()) === 0 && (await a.locator('.tv-idle').count()) === 1));
await press(a.locator('.tv-idle .tv-share'));
check('a screen can be shown without any video: it fills the cinema screen, the remote keeps only what fits it', await until(async () => (await tiles(a)).length === 1 && (await tiles(a))[0].picture && (await tiles(b)).length === 1) && (await a.locator('.tv-bar .tv-btn.is-main').count()) === 0 && (await a.locator('.tv-bar .tv-share.is-on').count()) === 1);
await a.evaluate(() => window.__tv.tvSet({ v: 'aqz-KE-bpKQ' }));
await until(async () => (await player(b))?.state === 1);
await press(a.locator('.top-btn.is-place'));
// (whoever is in the cinema comes along into her room; places-test looks at that journey itself)
check('Anya goes home: nobody is left in the cinema', await until(async () => (await live(a, 'live.place')) === null && !(await live(b, 'live.guestRoom?.place')) && (await a.locator('.tv').count()) === 0 && (await b.locator('.tv').count()) === 0));
check('…nothing of the video is left on either side', await until(async () => !(await live(a, 'live.tv?.v')) && !(await live(b, 'live.tv?.v'))));
check('…and Anya’s screen is no longer captured', await a.evaluate(() => window.__shown.getTracks().every((t) => t.readyState === 'ended') && window.__tv.shares().length === 0));
check('no script errors on the pages', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
