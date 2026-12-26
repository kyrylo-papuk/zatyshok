/**
 * The parts of the room that are painted by code rather than taken from an art pack:
 * wall, floor, the window frame, curtains, rugs and string lights. They are flat shapes on the same 3-unit
 * pixel grid as the furniture, so that they sit quietly behind it.
 */
import { FLOORS, FLOOR_Y, ROOM_H, ROOM_W, U, WALLS, WIN, WINDOWS, type RugPattern } from './catalog';
import { FABRIC, shadeHex } from './palette';
import type { RoomState } from './types';

type Ctx = CanvasRenderingContext2D;
const W = ROOM_W / U;
const H = ROOM_H / U;
const FL = FLOOR_Y / U;
const WX = WIN.x / U;
const WY = WIN.y / U;
const WW = WIN.w / U;
const WH = WIN.h / U;
const TRIM = '#f6f1ee';
const INK = '#2b2233';

/** Rectangle in art pixels; x1 and y1 are exclusive. */
function R(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x0 * U, y0 * U, (x1 - x0) * U, (y1 - y0) * U);
}

/** The six panes of glass: [x, y, w, h] in room units. */
export const PANES: [number, number, number, number][] = (() => {
  const out: [number, number, number, number][] = [];
  const cols = [WX, WX + Math.round(WW / 3) + 1, WX + Math.round((WW * 2) / 3) + 1, WX + WW];
  const rows = [WY, WY + 20, WY + WH];
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++) {
      const x0 = cols[c];
      const x1 = cols[c + 1] - (c < 2 ? 2 : 0);
      const y0 = rows[r] + (r ? 0 : 0);
      const y1 = rows[r + 1] - (r ? 0 : 2);
      out.push([x0 * U, y0 * U, (x1 - x0) * U, (y1 - y0) * U]);
    }
  return out;
})();

export function paintWall(ctx: Ctx, room: RoomState) {
  const wall = WALLS.find((w) => w.id === room.wall) ?? WALLS[0];
  R(ctx, 0, 0, W, FL, wall.base);
  const top = 5;
  const bottom = FL - 8;
  if (room.wallStyle === 'boards') {
    for (let x = 12; x < W; x += 22) R(ctx, x, top, x + 1, bottom, wall.shade);
  } else if (room.wallStyle === 'stripes') {
    for (let x = 0; x < W; x += 20) R(ctx, x, top, x + 10, bottom, wall.shade);
  } else if (room.wallStyle === 'dots') {
    for (let y = top + 5, i = 0; y < bottom - 2; y += 9, i++) for (let x = i % 2 ? 11 : 4; x < W; x += 14) R(ctx, x, y, x + 1, y + 1, wall.shade);
  } else if (room.wallStyle === 'brick') {
    // bricks in the wall colour, a few a shade darker or lighter, on slightly lighter mortar
    R(ctx, 0, top, W, bottom, shadeHex(wall.base, 0.2));
    for (let y = top, row = 0; y < bottom; y += 5, row++) {
      const off = row % 2 ? 7 : 0;
      for (let x = -off, i = 0; x < W; x += 14, i++) {
        const h = (row * 7 + i * 13) % 5;
        const face = h === 0 ? wall.shade : h === 3 ? shadeHex(wall.base, 0.08) : wall.base;
        R(ctx, Math.max(0, x), y, Math.min(W, x + 13), Math.min(bottom, y + 4), face);
      }
    }
  } else if (room.wallStyle === 'stars') {
    // little stars: single dots and a few crosses, lighter than the wall
    const star = shadeHex(wall.base, 0.55);
    for (let y = top + 6, i = 0; y < bottom - 3; y += 13, i++)
      for (let x = (i % 2 ? 14 : 4) + ((i * 5) % 7); x < W - 2; x += 21) {
        R(ctx, x, y, x + 1, y + 1, star);
        if ((x * 7 + y * 3) % 3 === 0) {
          R(ctx, x - 1, y, x + 2, y + 1, star);
          R(ctx, x, y - 1, x + 1, y + 2, star);
        }
      }
  } else if (room.wallStyle === 'panels') {
    const rail = FL - 24;
    R(ctx, 0, rail, W, bottom, shadeHex(wall.base, 0.45));
    R(ctx, 0, rail, W, rail + 1, wall.shade);
    R(ctx, 0, rail + 1, W, rail + 2, TRIM);
    for (let x = 6; x < W; x += 26) {
      R(ctx, x, rail + 5, x + 20, rail + 6, wall.shade);
      R(ctx, x, rail + 5, x + 1, bottom - 3, wall.shade);
      R(ctx, x + 19, rail + 5, x + 20, bottom - 3, wall.shade);
      R(ctx, x, bottom - 4, x + 20, bottom - 3, wall.shade);
    }
  }
  // cornice and skirting board
  R(ctx, 0, 0, W, 4, TRIM);
  R(ctx, 0, 4, W, 5, wall.shade);
  R(ctx, 0, bottom, W, bottom + 1, wall.shade);
  R(ctx, 0, bottom + 1, W, FL, TRIM);
}

export function paintFloor(ctx: Ctx, room: RoomState) {
  const f = FLOORS.find((x) => x.id === room.floor) ?? FLOORS[0];
  const [base, line, edge] = f.c;
  R(ctx, 0, FL, W, H, base);
  if (f.kind === 'carpet') {
    for (let y = FL + 3, i = 0; y < H; y += 4, i++) for (let x = (i * 5) % 9; x < W; x += 9) R(ctx, x, y, x + 1, y + 1, line);
    R(ctx, 0, FL, W, FL + 1, edge);
    return;
  }
  // the rows of boards (and of tiles) get deeper towards the viewer
  const ys = [0, 4, 10, 18, 29, 42];
  if (f.kind === 'tiles') {
    // a chequerboard whose columns meet far behind the wall, so the floor seems to lie flat
    // (painted line by line, so that the joints between the columns run as straight slanted lines)
    const horizon = FL - 140;
    const T = 30;
    let band = 0;
    for (let y = FL; y < H; y++) {
      while (band + 1 < ys.length && y >= FL + ys[band + 1]) band++;
      const tw = (T * (y + 0.5 - horizon)) / (H - horizon);
      for (let k = Math.floor(-W / 2 / tw) - 1; W / 2 + k * tw < W; k++) {
        if (Math.abs(k + band) % 2 === 0) continue;
        const x0 = Math.round(W / 2 + k * tw);
        const x1 = Math.round(W / 2 + (k + 1) * tw);
        if (x1 > 0) R(ctx, Math.max(0, x0), y, Math.min(W, x1), y + 1, line);
      }
    }
    R(ctx, 0, FL, W, FL + 1, edge);
    return;
  }
  // floorboards run along the wall and get wider towards the viewer
  ys.forEach((dy, i) => {
    const y = FL + dy;
    const next = i + 1 < ys.length ? FL + ys[i + 1] : H;
    R(ctx, 0, y, W, y + 1, i ? line : edge);
    const step = 46 + i * 10;
    for (let x = (i * 23) % step; x < W; x += step) R(ctx, x, y + 1, x + 1, next, line);
  });
}

/** Cuts the glass out of whatever is on the canvas, so the view can show through. */
export function cutGlass(ctx: Ctx) {
  for (const [x, y, w, h] of PANES) ctx.clearRect(x, y, w, h);
}

export function paintWindowFrame(ctx: Ctx, room: RoomState) {
  const fr = WINDOWS.find((x) => x.id === room.window) ?? WINDOWS[0];
  const [c, sh] = fr.c;
  // outer frame
  R(ctx, WX - 3, WY - 3, WX + WW + 3, WY, c);
  R(ctx, WX - 3, WY - 3, WX, WY + WH, c);
  R(ctx, WX + WW, WY - 3, WX + WW + 3, WY + WH, c);
  R(ctx, WX - 3, WY - 4, WX + WW + 3, WY - 3, sh);
  R(ctx, WX - 4, WY - 3, WX - 3, WY + WH, sh);
  R(ctx, WX + WW + 3, WY - 3, WX + WW + 4, WY + WH, sh);
  // bars: everything between the panes
  ctx.save();
  ctx.beginPath();
  ctx.rect(WIN.x, WIN.y, WIN.w, WIN.h);
  for (const [x, y, w, h] of PANES) ctx.rect(x, y, w, h);
  ctx.clip('evenodd');
  ctx.fillStyle = c;
  ctx.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
  ctx.restore();
  // sill
  R(ctx, WX - 6, WY + WH, WX + WW + 6, WY + WH + 4, c);
  R(ctx, WX - 6, WY + WH + 4, WX + WW + 6, WY + WH + 5, sh);
  R(ctx, WX - 6, WY + WH, WX + WW + 6, WY + WH + 1, shadeHex(c, 0.35));
}

export function paintCurtains(ctx: Ctx, room: RoomState) {
  const fab = FABRIC[room.curtains];
  if (!fab) return;
  const [d, m, l] = fab.ramp;
  const top = WY - 7;
  const bottom = WY + WH + 15;
  const panel = (x0: number, x1: number) => {
    R(ctx, x0 - 1, top, x1 + 1, bottom + 1, INK);
    R(ctx, x0, top, x1, bottom, m);
    // pleats: a light ridge and a dark fold, a little irregular
    for (let x = x0 + 2, i = 0; x < x1 - 1; x += i % 2 ? 4 : 5, i++) {
      R(ctx, x, top + 2, x + 1, bottom, l);
      R(ctx, x + 2, top + 2, x + 3, bottom, d);
    }
    R(ctx, x0, top, x1, top + 2, d);
    R(ctx, x0, bottom - 1, x1, bottom, d);
  };
  panel(WX - 14, WX + 13);
  panel(WX + WW - 13, WX + WW + 14);
  // rod
  R(ctx, WX - 20, top - 3, WX + WW + 20, top, '#6f4d3a');
  R(ctx, WX - 20, top - 1, WX + WW + 20, top, '#553b30');
  R(ctx, WX - 22, top - 4, WX - 19, top + 1, '#553b30');
  R(ctx, WX + WW + 19, top - 4, WX + WW + 22, top + 1, '#553b30');
}

// ------------------------------------------------------------------ the café's sign and menu
const FONT = '8px "Press Start 2P"';
let fontOk = false;
let fontAsked = false;
/** The pixel font has loaded (until then the sign waits, then it is painted once more). */
export function pixelFontReady(): boolean {
  if (fontOk || typeof document === 'undefined' || !document.fonts) return (fontOk = true);
  fontOk = document.fonts.check(FONT);
  if (!fontOk && !fontAsked) {
    fontAsked = true;
    void document.fonts.load(FONT).catch(() => undefined);
  }
  return fontOk;
}

/**
 * Lines of text in the pixel font, centred, as hard pixels: one canvas pixel per font pixel, cropped to the ink.
 * The text is drawn 8 times larger and each font pixel is read at its middle, so that letters with one-pixel
 * gaps (М, Ф, Ю, и) stay crisp instead of running together at the soft edges of small text.
 */
function pixelText(lines: string[], color: string, gap = 3): HTMLCanvasElement {
  const S = 8;
  const big = document.createElement('canvas');
  const b = big.getContext('2d', { willReadFrequently: true })!;
  b.font = `${8 * S}px "Press Start 2P"`;
  const cols = (l: string) => Math.round(b.measureText(l).width / S);
  const w = Math.max(1, ...lines.map(cols));
  // two spare font pixels above each line for accents (й, ї) and two below for tails
  const pitch = 8 + gap;
  const rows = lines.length * pitch + 4;
  big.width = w * S;
  big.height = rows * S;
  b.font = `${8 * S}px "Press Start 2P"`;
  b.textBaseline = 'alphabetic';
  b.fillStyle = '#000';
  lines.forEach((l, i) => b.fillText(l, Math.floor((w - cols(l)) / 2) * S, (2 + i * pitch + 7) * S));
  const src = b.getImageData(0, 0, big.width, big.height).data;
  const ink = (x: number, y: number) => src[((y * S + S / 2) * big.width + x * S + S / 2) * 4 + 3] > 127;
  let top = rows;
  let bottom = -1;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < w; x++)
      if (ink(x, y)) {
        top = Math.min(top, y);
        bottom = y;
        break;
      }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = Math.max(1, bottom - top + 1);
  const g = c.getContext('2d')!;
  const d = g.createImageData(c.width, c.height);
  const n = parseInt(color.slice(1), 16);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < w; x++)
      if (ink(x, y + top)) {
        const o = (y * w + x) * 4;
        d.data[o] = n >> 16;
        d.data[o + 1] = (n >> 8) & 255;
        d.data[o + 2] = n & 255;
        d.data[o + 3] = 255;
      }
  g.putImageData(d, 0, 0);
  return c;
}

/** A small pixel heart, `s` room units a pixel. */
function heart(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  ctx.fillStyle = fill;
  for (const [hx, hy, hw] of [[0, 0, 2], [3, 0, 2], [0, 1, 5], [0, 2, 5], [1, 3, 3], [2, 4, 1]]) ctx.fillRect(x + hx * s, y + hy * s, hw * s, s);
}

const PLACE_TEXT = {
  uk: { sign: 'КОТОКАФЕ', cinema: 'КІНОЗАЛ', menu: ['МЕНЮ', 'какао', 'чай', 'обійми'] },
  en: { sign: 'CAT CAFE', cinema: 'CINEMA', menu: ['MENU', 'cocoa', 'tea', 'hugs'] },
};

/** What belongs to a meeting place itself: the café's sign with cat ears and a chalk menu, the cinema's sign in a row of bulbs. */
export function paintPlace(ctx: Ctx, room: RoomState, lang: 'uk' | 'en') {
  if (!room.place) return;
  const cafe = room.place === 'cafe';
  const t = PLACE_TEXT[lang];
  const font = pixelFontReady();
  // the sign: a wooden board with two cat ears, the name in cream letters (2 units a letter pixel)
  const sx0 = 5;
  const sx1 = 63;
  const sy0 = 18;
  const sy1 = 29;
  for (const ex of cafe ? [sx0 + 4, sx1 - 9] : []) {
    R(ctx, ex + 2, sy0 - 4, ex + 3, sy0 - 3, INK);
    R(ctx, ex + 1, sy0 - 3, ex + 4, sy0 - 2, INK);
    R(ctx, ex + 2, sy0 - 3, ex + 3, sy0 - 2, '#e8a0ac');
    R(ctx, ex, sy0 - 2, ex + 5, sy0 - 1, INK);
    R(ctx, ex + 1, sy0 - 2, ex + 4, sy0 - 1, '#e8a0ac');
  }
  R(ctx, sx0 - 1, sy0 - 1, sx1 + 1, sy1 + 1, INK);
  R(ctx, sx0, sy0, sx1, sy1, '#8a5a3c');
  R(ctx, sx0, sy0, sx1, sy0 + 1, '#a8714c');
  R(ctx, sx0, sy1 - 1, sx1, sy1, '#6f4630');
  ctx.imageSmoothingEnabled = false;
  if (font) {
    const txt = pixelText([cafe ? t.sign : t.cinema], '#fff1d6');
    const tw = txt.width * 2;
    const th = txt.height * 2;
    ctx.drawImage(txt, Math.round(((sx0 + sx1) * U) / 2 - tw / 2), Math.round(((sy0 + sy1) * U) / 2 - th / 2), tw, th);
  }
  if (!cafe) {
    // the cinema: warm bulbs along the top and the bottom of the sign
    for (let x = sx0 + 2; x < sx1 - 1; x += 5) for (const y of [sy0 - 3, sy1 + 1]) {
      R(ctx, x, y, x + 2, y + 2, INK);
      R(ctx, x, y, x + 1, y + 1, '#ffd98a');
    }
    return;
  }
  // the menu: a chalkboard in a wooden frame, high enough for the coffee machine on the counter below
  const mx0 = 10;
  const mx1 = 58;
  const my0 = 33;
  const my1 = 64;
  R(ctx, mx0 - 1, my0 - 1, mx1 + 1, my1 + 1, INK);
  R(ctx, mx0, my0, mx1, my1, '#9b6c48');
  R(ctx, mx0 + 2, my0 + 2, mx1 - 2, my1 - 2, '#34493f');
  R(ctx, mx0 + 2, my0 + 2, mx1 - 2, my0 + 3, '#2a3c34');
  if (font) {
    const title = pixelText([t.menu[0]], '#eef2e6');
    const items = pixelText(t.menu.slice(1), '#eef2e6', 3);
    const y0 = (my0 + 3) * U;
    const ty = y0 + title.height * 2;
    ctx.drawImage(title, Math.round(((mx0 + mx1) * U) / 2 - title.width), y0, title.width * 2, title.height * 2);
    // a chalk line under the title
    ctx.fillStyle = '#eef2e6';
    ctx.fillRect((mx0 + 8) * U, ty + 3, (mx1 - mx0 - 16) * U, 2);
    const iw = items.width * 2;
    const ix = Math.round(((mx0 + mx1) * U) / 2 - iw / 2);
    const iy = ty + 9;
    ctx.drawImage(items, ix, iy, iw, items.height * 2);
    // a heart for the price of hugs, after the last line
    heart(ctx, ix + iw + 5, iy + items.height * 2 - 10, 2, '#ff9cb0');
  }
}

// ------------------------------------------------------------------ string lights
const GARLAND_COLORS = ['#ff6f8e', '#ffd25e', '#6fe3a0', '#73b7ff', '#c493ff'];
const WARM = '#ffcf6e';
/** The bulb colour of warm (single-colour) string lights. */
export const GARLAND_WARM = WARM;

/** The wire's height (art pixels from the top) at x: shallow swags between nails. */
function wireOf(aw: number) {
  const n = Math.max(1, Math.round(aw / 46));
  const sw = aw / n;
  const y = (x: number) => {
    const t = (x % sw) / sw;
    return 1 + 5 * 4 * t * (1 - t);
  };
  return { n, sw, y };
}

/** Bulbs of a string of lights `w` units wide: centre (room units from the top-left corner) and colour. */
export function garlandBulbs(w: number, colors: boolean): { x: number; y: number; c: string }[] {
  const aw = Math.round(w / U);
  const { sw, y } = wireOf(aw);
  const out: { x: number; y: number; c: string }[] = [];
  for (let bx = 3, i = 0; bx < aw - 3; bx += 6) {
    const k = bx % sw;
    if (k < 2 || k > sw - 3) continue;
    out.push({ x: (bx + 1) * U, y: (Math.round(y(bx + 1)) + 3) * U, c: colors ? GARLAND_COLORS[i++ % GARLAND_COLORS.length] : WARM });
  }
  return out;
}

const garlandCache = new Map<string, HTMLCanvasElement>();
/** The browser emptied the canvases it kept (the tab was away): make the cached pictures again when asked. */
export function dropShellCaches() {
  garlandCache.clear();
  rugCache.clear();
}
/** A string of lights in art pixels (draw it enlarged U times). */
export function garlandCanvas(w: number, colors: boolean, lit: boolean): HTMLCanvasElement {
  const id = `${w}|${colors}|${lit}`;
  let c = garlandCache.get(id);
  if (c) return c;
  c = document.createElement('canvas');
  const aw = (c.width = Math.round(w / U));
  c.height = 12;
  const ctx = c.getContext('2d')!;
  const px = (x: number, y: number, w1: number, h1: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w1, h1);
  };
  const { n, sw, y } = wireOf(aw);
  let prev = Math.round(y(0));
  for (let x = 0; x < aw; x++) {
    const wy = Math.round(y(x + 0.5));
    const lo = Math.min(prev, wy);
    px(x, lo, 1, Math.abs(wy - prev) + 1, '#3d3446');
    prev = wy;
  }
  for (let k = 0; k <= n; k++) px(Math.min(aw - 1, Math.round(k * sw)), 0, 1, 2, '#5a5063');
  for (const b of garlandBulbs(w, colors)) {
    const bx = b.x / U - 1;
    const top = b.y / U - 3;
    const glass = lit ? b.c : shadeHex(b.c, -0.35);
    px(bx, top + 1, 2, 1, '#5a5063');
    px(bx, top + 2, 2, 2, glass);
    px(bx, top + 2, 1, 1, lit ? shadeHex(b.c, 0.6) : shadeHex(b.c, -0.15));
  }
  garlandCache.set(id, c);
  return c;
}

const rugCache = new Map<string, HTMLCanvasElement>();
/** A flat rug in art pixels (draw it enlarged U times): plain with a border, or woven in a pattern. */
export function rugCanvas(w: number, h: number, shape: 'oval' | 'rect', fabric: string, pattern?: RugPattern): HTMLCanvasElement {
  const id = `${w}x${h}${shape}${fabric}${pattern ?? ''}`;
  let c = rugCache.get(id);
  if (c) return c;
  const [d, m, l] = (FABRIC[fabric] ?? FABRIC.lavender).ramp;
  const cream = fabric === 'cream' ? '#b9ad98' : '#f3ead8';
  c = document.createElement('canvas');
  const aw = (c.width = Math.round(w / U));
  const ah = (c.height = Math.round(h / U));
  const ctx = c.getContext('2d')!;
  /** Is the pixel inside the rug, `inset` pixels in from its edge? */
  const inside = (x: number, y: number, inset: number) => {
    if (shape === 'rect') return x >= inset && x < aw - inset && y >= inset && y < ah - inset;
    const ry = ah / 2 - inset;
    const rx = aw / 2 - inset * 2.4;
    if (ry <= 0 || rx <= 0) return false;
    const t = (y + 0.5 - ah / 2) / ry;
    return Math.abs(t) < 1 && Math.abs(x + 0.5 - aw / 2) <= Math.round(Math.sqrt(1 - t * t) * rx);
  };
  const speck = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  const cy = (ah - 1) / 2;
  for (let y = 0; y < ah; y++)
    for (let x = 0; x < aw; x++) {
      if (!inside(x, y, 0)) continue;
      let col: string;
      if (pattern === 'shag') {
        // long soft pile: a ragged edge and tufts lighter and darker
        if (!inside(x, y, 1) && speck(x, y) % 3 === 0) continue;
        const s = speck(x, y) % 9;
        col = !inside(x, y, 1) ? d : s < 2 ? l : s === 8 ? d : m;
      } else if (!inside(x, y, 1)) col = d;
      else if (pattern === 'stripes') col = !inside(x, y, 2) ? m : Math.floor(x / 5) % 2 ? cream : Math.floor(x / 5) % 4 === 0 ? m : l;
      else if (pattern === 'check') col = !inside(x, y, 2) ? l : (Math.floor(x / 4) + Math.floor((y - 2) / 3)) % 2 ? m : cream;
      else if (pattern === 'rings') {
        let ring = 1;
        while (ring < 12 && inside(x, y, ring + 1)) ring++;
        col = ring % 3 === 2 ? cream : ring % 3 === 0 ? l : m;
      } else if (pattern === 'kilim') {
        // a border line, then a row of diamonds along the middle with dots between them
        const dx = Math.abs(((x + 4) % 10) - 5);
        const dy = Math.abs(y - cy);
        if (!inside(x, y, 2)) col = m;
        else if (!inside(x, y, 3)) col = cream;
        else if (dx + dy * 1.5 <= 4.2) col = dx + dy * 1.5 <= 1.6 ? d : cream;
        else if (!inside(x, y, 5) && (x + y) % 2 === 0) col = l;
        else col = m;
      } else col = !inside(x, y, 3) ? m : !inside(x, y, 4) ? l : m;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  if (shape === 'rect') {
    // fringe on the short ends
    ctx.fillStyle = l;
    for (let y = 1; y < ah - 1; y += 2) {
      ctx.fillRect(0, y, 1, 1);
      ctx.fillRect(aw - 1, y, 1, 1);
    }
  }
  rugCache.set(id, c);
  return c;
}
