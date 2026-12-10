import { chromium } from 'playwright-core';
const GEN = 'https://liberatedpixelcup.github.io/Universal-LPC-Spritesheet-Character-Generator/';
const hash = 'sex=teen&body=Body_Color_light&head=Human_Female_light&expression=Neutral_light&hair=Bob_chestnut&clothes=Cardigan_teal&legs=Pants_navy&shoes=Basic_Shoes_brown';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 1100 }, acceptDownloads: true });
await page.goto(GEN + '#' + hash, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForTimeout(7000);
const info = await page.evaluate(() => {
  const canv = [...document.querySelectorAll('canvas')].map((c) => {
    let a = null;
    try { a = [...c.getContext('2d').getImageData(2, 2, 1, 1).data]; } catch (e) { a = String(e).slice(0, 60); }
    return { id: c.id, cls: c.className, w: c.width, h: c.height, px: a, bg: getComputedStyle(c).backgroundImage.slice(0, 60) };
  });
  const btn = [...document.querySelectorAll('button, a.button, input[type=button]')].map((b) => (b.textContent || b.value || '').trim().replace(/\s+/g, ' ')).filter((t) => t && t.length < 50);
  const globals = Object.keys(window).filter((k) => { try { return window[k] instanceof HTMLCanvasElement || (window[k] && window[k].canvas instanceof HTMLCanvasElement); } catch { return false; } });
  const checks = [...document.querySelectorAll('input[type=checkbox]')].map((c) => (c.id || c.name) + ':' + c.checked + ':' + (c.closest('label')?.textContent || '').trim().slice(0, 40));
  return { canv, btn: [...new Set(btn)].slice(0, 60), globals, checks: checks.filter((c) => /transp|grid|check|backg/i.test(c)) };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
