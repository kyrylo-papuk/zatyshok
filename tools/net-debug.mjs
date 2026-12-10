// Opens the own room over the real network and prints everything the page logs (diagnostics).
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage();
p.on('console', (m) => console.log(`[${m.type()}]`, m.text().slice(0, 400)));
p.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 400)));
p.on('websocket', (ws) => { console.log('[ws open]', ws.url()); ws.on('close', () => console.log('[ws close]', ws.url())); ws.on('socketerror', (e) => console.log('[ws error]', ws.url(), String(e).slice(0, 120))); });
await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ['zatyshok:v1:dbg', JSON.stringify({ state: { profile: { nick: 'Тест', avatar: 'mia', age: 'teen', onboarded: true } }, version: 1 })]);
await p.goto('http://localhost:5173/?profile=dbg');
await p.waitForTimeout(1200);
await p.locator('.dock .dock-btn').nth(7).click();
await p.getByRole('radio', { name: 'Кімната', exact: true }).click();
await p.getByRole('button', { name: 'Відкрити кімнату для друзів' }).click();
for (let i = 0; i < 12; i++) {
  await p.waitForTimeout(2500);
  const st = await p.evaluate(() => ({ link: document.querySelector('#invite-link')?.value ?? null, toast: document.querySelector('.toast')?.textContent ?? null }));
  console.log(`t=${(i + 1) * 2.5}s`, JSON.stringify(st));
  if (st.link) break;
}
await browser.close();
