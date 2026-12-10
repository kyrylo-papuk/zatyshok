// One-off probe of the hosted LPC character generator: lists canvases and buttons
// so that tools/lpc-char.mjs knows what to grab. Usage: node tools/lpc-probe.mjs "<hash>" [out.png]
import { chromium } from 'playwright-core';

const GEN = 'https://liberatedpixelcup.github.io/Universal-LPC-Spritesheet-Character-Generator/';
const hash = process.argv[2] ?? 'sex=teen&body=Body_Color_light&head=Human_Female_light';
const out = process.argv[3];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('[page error]', m.text().slice(0, 200)); });
await page.goto(GEN + '#' + hash, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForTimeout(6000);
const info = await page.evaluate(() => ({
  hash: location.hash,
  canvases: [...document.querySelectorAll('canvas')].map((c) => ({ id: c.id, cls: c.className, w: c.width, h: c.height })),
  buttons: [...document.querySelectorAll('button')].map((b) => b.textContent.trim().replace(/\s+/g, ' ').slice(0, 50)).filter(Boolean).slice(0, 60),
}));
console.log(JSON.stringify(info, null, 1));
if (out) await page.screenshot({ path: out, fullPage: false });
await browser.close();
