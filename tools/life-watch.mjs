// Watches what the avatar does by itself when nobody presses anything: opens the room with a fresh profile and
// prints a timeline (one line each time something changes), then a summary.
//   node tools/life-watch.mjs [--seconds=90] [--hour=15] [--phone] [--shots] [--url=http://localhost:5173/]
// --hour: pretend it is this hour of the day (late in the evening the avatar goes to bed after a few quiet things).
// --shots: a picture every 15 seconds into shots/life-watch/.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const url = arg('url', 'http://localhost:5173/');
const seconds = Number(arg('seconds', '90'));
const hour = arg('hour', '');
const phone = process.argv.includes('--phone');
const shots = process.argv.includes('--shots');
const out = 'shots/life-watch';
if (shots) mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext(
  phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'uk-UA' } : { viewport: { width: 1280, height: 800 }, locale: 'uk-UA' },
);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));

if (hour !== '') {
  // the page's clock is shifted so that it is `hour` o'clock now; time then runs as usual
  const now = new Date();
  const shift = (Number(hour) - now.getHours()) * 3600_000 - now.getMinutes() * 60_000;
  await page.addInitScript((ms) => {
    const Real = Date;
    class Shifted extends Real {
      constructor(...a) {
        if (a.length) super(...a);
        else super(Real.now() + ms);
      }
      static now() {
        return Real.now() + ms;
      }
    }
    window.Date = Shifted;
  }, shift);
}

const profile = 'watch' + Date.now();
const state = { profile: { nick: 'Оля', avatar: 'olya', age: 'teen', onboarded: true }, lang: 'uk' };
await page.addInitScript(([k, v]) => !localStorage.getItem(k) && localStorage.setItem(k, v), ['zatyshok:v1:' + profile, JSON.stringify({ state, version: 1 })]);
await page.goto(`${url}?profile=${profile}`);
await page.waitForFunction(() => window.__game?.engine);
const t0 = Date.now();

const sample = () =>
  page.evaluate(() => {
    const p = window.__game.engine.probe();
    return { pose: p.self.pose, x: Math.round(p.self.x), y: Math.round(p.self.y), status: p.self.status, own: p.own.on, last: p.own.last, dance: p.own.dance, water: p.own.water, note: p.note };
  });

console.log(`watching for ${seconds} s${hour !== '' ? `, as if it were ${hour}:00` : ''}${phone ? ', on a phone screen' : ''} — nothing is pressed\n`);
let prev = null;
let walked = 0;
let firstMove = null;
let still = 0;
let longestStill = 0;
const things = [];
let shot = 0;
while (Date.now() - t0 < seconds * 1000) {
  const s = await sample();
  const t = (Date.now() - t0) / 1000;
  if (prev) {
    const d = Math.hypot(s.x - prev.x, s.y - prev.y);
    walked += d;
    if (d > 0 && firstMove === null) firstMove = t;
    still = d > 0 ? 0 : still + 0.5;
    longestStill = Math.max(longestStill, still);
  }
  if (s.last && s.last !== things[things.length - 1]) things.push(s.last);
  const doing = s.dance ? 'dances' : s.water ? 'waters a plant' : s.pose;
  const line = `${doing.padEnd(15)} ${String(s.x).padStart(4)},${s.y}  ${(s.own ? 'by itself: ' + s.last : 'waiting').padEnd(20)} ${s.status}${s.note ? '   « ' + s.note + ' »' : ''}`;
  const key = `${doing}|${s.last}|${s.own}|${s.status}|${s.note}`;
  if (!prev || key !== prev.key) console.log(`${t.toFixed(0).padStart(4)} s  ${line}`);
  prev = { ...s, key };
  if (shots && t >= shot * 15) await page.screenshot({ path: `${out}/${String(shot++ * 15).padStart(3, '0')}s${phone ? '-phone' : ''}.png` });
  await page.waitForTimeout(500);
}

console.log(`\nfirst steps after ${firstMove === null ? '—' : firstMove.toFixed(1) + ' s'}; ${things.length} things done: ${things.join(' → ')}`);
console.log(`walked ${Math.round(walked)} room units (the room is 960 wide); longest time in one spot ${longestStill.toFixed(0)} s`);
await browser.close();
