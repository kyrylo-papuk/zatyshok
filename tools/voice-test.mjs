// Voice, cameras and pointers in a shared room, end to end (?net=local: same-browser channel; Edge's stand-in
// microphone and camera, so nothing real is captured and nothing leaves the computer).
//   node tools/voice-test.mjs [--url=http://localhost:5173/] [--phone]
// Anya opens the café, Bohdan comes by her invite. Nothing is on until pressed. They see each other's mouse
// pointers. She switches the microphone on, then the camera; he hears about both, sets the volume, mutes her,
// and is refused when six cameras are on already or when the browser says no. He goes home with his camera on,
// she switches off and closes the café: nothing is captured any more. Between two tabs only the word about voice and camera travels, not the media
// itself, so the test hands Bohdan a stand-in stream where the picture or sound itself matters.
import { chromium } from 'playwright-core';

const base = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173/').slice(6);
const phone = process.argv.includes('--phone');
const run = Date.now();
const q = (p) => `?net=local&profile=voice-${p}-${run}`;
const seed = (p, nick, avatar) => [`zatyshok:v1:voice-${p}-${run}`, JSON.stringify({ state: { profile: { nick, avatar, age: 'teen', onboarded: true, interests: [] }, lightMode: 'day', lang: 'uk', autoLife: false, kindness: false }, version: 3 })];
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

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({
  viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 },
  ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  locale: 'uk-UA',
});
await ctx.grantPermissions(['microphone', 'camera']).catch(() => {});
const errors = [];
const outside = [];
const toasts = { A: [], B: [] };
const pages = {};
for (const [tag, p, nick, avatar] of [
  ['A', 'a', 'Аня', 'mia'],
  ['B', 'b', 'Богдан', 'dan'],
]) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => (errors.push(e.message), console.log(`[${tag} pageerror]`, e.message)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|WebSocket/.test(m.text()) && (errors.push(m.text()), console.log(`[${tag} error]`, m.text().slice(0, 200))));
  page.on('request', (r) => !r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && outside.push(r.url()));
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
  pages[tag] = page;
}
const { A: a, B: b } = pages;
const live = (p, f) =>
  p.evaluate((src) => {
    const { app, live } = window.__stores;
    return new Function('live', 'app', `return (${src})`)(live.getState(), app.getState());
  }, f);
const voice = (p) => p.evaluate(() => window.__voice.state());
const toasted = (tag, re) => until(async () => toasts[tag].some((t) => re.test(t)));
const press = (loc) => (phone ? loc.tap() : loc.click());
const pressed = (p, sel) => p.locator(sel).getAttribute('aria-pressed');

// ======================================================================== nothing is on until pressed
console.log('a shared room');
await a.goto(base + q('a'));
await a.waitForSelector('.dock');
await a.waitForFunction(() => window.__places && window.__game?.engine && window.__voice);
check('alone at home there are no voice buttons', (await a.locator('.voice-bar').count()) === 0);
await a.evaluate(() => window.__places.goPlace('cafe'));
check('Anya opens the café: the microphone and camera buttons are there, both off', (await until(async () => (await a.locator('.voice-bar .voice-tgl').count()) === 2)) && (await pressed(a, '.voice-tgl.is-mic')) === 'false' && (await pressed(a, '.voice-tgl.is-cam')) === 'false');
check('…nothing is captured, and no word about it is shown', (await voice(a)).ownTracks.length === 0 && (await a.locator('.voice-note').count()) === 0);
check('…the button says who will hear', /лише ті, хто в цій кімнаті/.test((await a.locator('.voice-tgl.is-mic').getAttribute('title')) ?? ''));
const code = await live(a, 'live.net.code');
await b.goto(base + q('b') + '#/r/' + encodeURIComponent(code));
check('Bohdan comes in and has the same two buttons, off', (await until(async () => (await live(b, 'live.guestRoom?.place')) === 'cafe' && (await b.locator('.voice-bar .voice-tgl').count()) === 2, 9000)) && (await voice(b)).ownTracks.length === 0);
const idA = await b.evaluate(() => Object.keys(window.__stores.live.getState().peers)[0]);
const box = await a.locator('.voice-bar').boundingBox();
const vp = a.viewportSize();
const home = await a.locator('.banner').boundingBox().catch(() => null);
check('the buttons fit on the screen and do not cover the note with the way home', box.x >= 0 && box.x + box.width <= vp.width && (!home || box.x + box.width <= home.x || box.y >= home.y + home.height || box.y + box.height <= home.y), JSON.stringify([box, home]));
check('the older link to a call somewhere else is not offered', (await a.locator('.voice-btn').count()) === 0 && (await b.locator('.voice-btn').count()) === 0);

// ======================================================================== pointers, in any room
if (!phone) {
  console.log('pointers');
  const r = await a.locator('.room canvas').boundingBox();
  await a.mouse.move(r.x + r.width * 0.3 - 30, r.y + r.height * 0.8 - 20);
  await a.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.8, { steps: 6 });
  let at = null;
  await until(async () => {
    at = await b.locator('.cur-layer > .cur').evaluateAll((els) => (els.length === 1 ? { left: parseFloat(els[0].style.left), top: parseFloat(els[0].style.top), nick: els[0].textContent, glide: getComputedStyle(els[0]).transitionDuration } : null));
    return !!at && Math.abs(at.left - 30) < 2 && Math.abs(at.top - 80) < 2;
  }, 4000);
  check('in the café too Bohdan sees Anya’s pointer, with her name', !!at && Math.abs(at.left - 30) < 2 && Math.abs(at.top - 80) < 2 && at.nick === 'Аня', JSON.stringify(at));
  check('…it glides a moment behind her hand', !!at && /0\.1[5-9]s/.test(at.glide), at?.glide);
  const sent = await a.evaluate(async () => {
    // how often the pointer is told to the others while it keeps moving for a second
    let n = 0;
    const send = window.__places.net.session.sendExtra;
    window.__places.net.session.sendExtra = (k, d) => (k === 'cur' && n++, send(k, d));
    const el = document.querySelector('.room canvas');
    const r = el.getBoundingClientRect();
    const t0 = performance.now();
    while (performance.now() - t0 < 1000) {
      const f = (performance.now() - t0) / 1000;
      window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: r.left + r.width * (0.2 + 0.5 * f), clientY: r.top + r.height * 0.85 }));
      await new Promise((res) => setTimeout(res, 8));
    }
    window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: r.left + 5, clientY: r.top + 5 }));
    await new Promise((res) => setTimeout(res, 250));
    window.__places.net.session.sendExtra = send;
    return n;
  });
  check('…told about eight to ten times a second, and a finger is not told at all', sent >= 7 && sent <= 11, String(sent));
  await b.evaluate((id) => window.__stores.live.setState({ muted: { [id]: true } }), idA);
  check('…the pointer of somebody Bohdan muted is not shown', await until(async () => (await b.locator('.cur').count()) === 0, 3000));
  await b.evaluate(() => window.__stores.live.setState({ muted: {} }));
}

// ======================================================================== the microphone
console.log('the microphone');
await press(a.locator('.voice-tgl.is-mic'));
check('Anya presses the microphone: it is on, clearly', (await until(async () => (await pressed(a, '.voice-tgl.is-mic')) === 'true' && (await a.locator('.voice-tgl.is-mic.is-on').count()) === 1)) && (await voice(a)).ownTracks.join() === 'audio:live', JSON.stringify((await voice(a)).ownTracks));
check('…with a word about who hears and that nothing is recorded', /чують лише ті, хто зараз у цій кімнаті/.test((await a.locator('.voice-note').textContent()) ?? '') && /не записується/.test((await a.locator('.voice-note').textContent()) ?? ''));
check('…Bohdan learns that her microphone is on, and gets a volume slider', await until(async () => (await voice(b)).said[idA]?.mic === true && (await voice(b)).voices === 1 && (await b.locator('.voice-vol').count()) === 1));
check('…Anya herself has no slider (nobody else is speaking)', (await a.locator('.voice-vol').count()) === 0);
check('…while she makes a sound, her name tag shows it', await until(async () => a.evaluate(() => !!document.querySelector('.who[data-id="self"].is-speaking')), 8000));
// (the sound itself does not travel between two tabs: a stand-in tone takes its place for Bohdan)
await b.evaluate((id) => {
  const ac = new AudioContext();
  const osc = ac.createOscillator();
  const out = ac.createMediaStreamDestination();
  osc.connect(out);
  osc.start();
  window.__tone = out.stream;
  window.__voice.heardMedia(id, out.stream, 'mic');
}, idA);
check('her voice plays for Bohdan, and her name tag shows that she speaks', (await until(async () => (await voice(b)).audios.includes(idA))) && (await until(async () => b.evaluate((id) => !!document.querySelector(`.who[data-id="${id}"].is-speaking`), idA), 6000)));
await b.locator('.voice-vol').fill('40');
check('Bohdan turns the voices down, for himself only', (await voice(b)).vol === 0.4 && (await voice(a)).vol === 1);
await b.evaluate((id) => window.__stores.live.setState({ muted: { [id]: true } }), idA);
check('he mutes her: her voice no longer plays for him and the mark is gone', await until(async () => (await voice(b)).audios.length === 0 && !(await b.evaluate((id) => !!document.querySelector(`.who[data-id="${id}"].is-speaking`), idA))));
await b.evaluate(() => window.__stores.live.setState({ muted: {} }));
check('…and plays again when he unmutes her', await until(async () => (await voice(b)).audios.includes(idA)));

// ======================================================================== the camera
console.log('the camera');
await press(a.locator('.voice-tgl.is-cam'));
check('Anya presses the camera: it is on', (await until(async () => (await pressed(a, '.voice-tgl.is-cam')) === 'true')) && (await voice(a)).ownTracks.includes('video:live'));
const own = async () => a.evaluate(() => {
  const v = document.querySelector('.who.who-self video.who-face');
  return v ? { w: v.videoWidth, mirror: v.style.transform, muted: v.muted, box: v.getBoundingClientRect().width } : null;
});
let me = null;
check('…a small live picture stands over her own character, mirrored', await until(async () => (me = await own()) && me.w > 0 && me.mirror === 'scaleX(-1)' && me.muted && me.box > 30 && me.box < 90), JSON.stringify(me));
check('…the word under the buttons now speaks of both', /чують і бачать/.test((await a.locator('.voice-note').textContent()) ?? ''));
check('…Bohdan learns that her camera is on', await until(async () => (await voice(b)).said[idA]?.cam > 0));
await b.evaluate((id) => {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 120;
  const g = c.getContext('2d');
  let i = 0;
  setInterval(() => ((g.fillStyle = `hsl(${(i += 20) % 360} 80% 50%)`), g.fillRect(0, 0, 160, 120)), 100);
  window.__voice.heardMedia(id, c.captureStream(10), 'cam');
}, idA);
const face = async () => b.evaluate((id) => {
  const v = document.querySelector(`.who[data-id="${id}"] video.who-face`);
  return v ? { w: v.videoWidth, mirror: v.style.transform, n: document.querySelectorAll('video.who-face').length } : null;
}, idA);
let hers = null;
check('her picture stands over her character for Bohdan (not mirrored)', await until(async () => (hers = await face()) && hers.w > 0 && !hers.mirror && hers.n === 1), JSON.stringify(hers));
await a.screenshot({ path: `shots/voice${phone ? '-phone' : ''}-a.png` }).catch(() => {});
await b.screenshot({ path: `shots/voice${phone ? '-phone' : ''}-b.png` }).catch(() => {});
await b.evaluate((id) => window.__stores.live.setState({ muted: { [id]: true } }), idA);
check('…and is taken away when he mutes her', await until(async () => (await face()) === null));
await b.evaluate(() => window.__stores.live.setState({ muted: {} }));
check('…and comes back when he unmutes her', await until(async () => (await face())?.w > 0));

// ======================================================================== limits and refusals
console.log('limits');
const many = await b.evaluate(async (id) => {
  const { live } = window.__stores;
  const peers = live.getState().peers;
  const one = peers[id];
  const fake = Object.fromEntries(['f1', 'f2', 'f3', 'f4', 'f5'].map((f, i) => [f, { ...one, nick: 'Гість ' + (i + 1) }]));
  live.setState({ peers: { ...peers, ...fake } });
  Object.keys(fake).forEach((f, i) => window.__voice.heardAv(f, JSON.stringify([0, Date.now() - 1000 + i])));
  const ok = await window.__voice.toggleCam();
  const s = window.__voice.state();
  live.setState({ peers });
  return { ok, cam: s.cam, tracks: s.ownTracks.length };
}, idA);
check('with six cameras on already a seventh person is told calmly to wait', many.ok === false && many.cam === false && many.tracks === 0 && (await toasted('B', /вже 6 камер/)), JSON.stringify(many));
await until(async () => Object.keys((await voice(b)).said).length === 1, 4000);
await b.evaluate(() => {
  window.__gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
});
await press(b.locator('.voice-tgl.is-mic'));
check('when the browser says no to the microphone, Bohdan is told what to do and nothing is on', (await toasted('B', /не дав доступу до мікрофона/)) && (await pressed(b, '.voice-tgl.is-mic')) === 'false' && (await voice(b)).mic === false);
const junk = await b.evaluate((id) => {
  const before = JSON.stringify(window.__voice.state().said);
  for (const raw of ['x', '[1]', '[1,-5]', '{"mic":1}', JSON.stringify([1, 'now']), 'a'.repeat(60)]) window.__voice.heardAv(id, raw);
  window.__voice.heardAv('nobody', '[1,0]');
  return before === JSON.stringify(window.__voice.state().said) || Object.keys(window.__voice.state().said).join();
}, idA);
check('nonsense about voice and camera, or a word from somebody who is not in the room, changes nothing', junk === true || junk === idA, String(junk));

// ======================================================================== switching off, going away
console.log('off');
await press(a.locator('.voice-tgl.is-mic'));
check('Anya presses the microphone again: it is off and no longer captured', (await until(async () => (await pressed(a, '.voice-tgl.is-mic')) === 'false')) && !(await voice(a)).ownTracks.some((t) => t.startsWith('audio')));
check('…Bohdan no longer hears her and his slider is gone', await until(async () => (await voice(b)).said[idA]?.mic === false && (await voice(b)).audios.length === 0 && (await b.locator('.voice-vol').count()) === 0));
check('…her camera is still on', (await pressed(a, '.voice-tgl.is-cam')) === 'true' && (await voice(a)).ownTracks.join() === 'video:live');
const ownTrack = (p) => p.evaluateHandle(() => document.querySelector('.who.who-self video.who-face').srcObject.getTracks()[0]);
await b.evaluate(() => (navigator.mediaDevices.getUserMedia = window.__gum));
await press(b.locator('.voice-tgl.is-cam'));
const idB = await a.evaluate(() => Object.keys(window.__stores.live.getState().peers)[0]);
check('Bohdan switches his camera on: Anya learns of it', (await until(async () => (await pressed(b, '.voice-tgl.is-cam')) === 'true' && (await voice(a)).said[idB]?.cam > 0 && (await b.locator('.who.who-self video.who-face').count()) === 1, 12000)));
const trackB = await ownTrack(b);
await press(b.locator('.top-btn.is-place'));
check('he goes home with the camera on: it stops by itself, the buttons are gone', (await until(async () => (await live(b, 'live.net.status')) === 'off' && (await b.locator('.voice-bar').count()) === 0)) && (await trackB.evaluate((t) => t.readyState)) === 'ended' && (await voice(b)).ownTracks.length === 0 && (await voice(b)).cam === false);
check('…no picture is left over anybody in his room, nothing of Anya’s camera stays with him', (await b.locator('video.who-face').count()) === 0 && Object.keys((await voice(b)).said).length === 0 && (await voice(b)).faces.length === 0);
check('…and nothing of his stays with Anya', await until(async () => Object.keys((await voice(a)).said).length === 0));
const trackA = await ownTrack(a);
await a.evaluate(() => window.__places.leavePlace());
check('Anya closes the café with her camera on: it stops too', (await until(async () => (await live(a, 'live.net.status')) === 'off' && (await a.locator('.voice-bar').count()) === 0)) && (await trackA.evaluate((t) => t.readyState)) === 'ended' && (await voice(a)).ownTracks.length === 0 && (await a.locator('video.who-face').count()) === 0);
check('nothing outside the site was asked for', outside.length === 0, outside.slice(0, 3).join(' '));
check('no script errors on the pages', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(failed ? `\n${failed} of ${results.length} CHECKS FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failed ? 1 : 0);
