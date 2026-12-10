import meta from './atlas.json';
import { FABRIC, SHADE_OFF, SRC, WOOD, hexRGB, shadeHex } from './palette';

/** One sprite, as written by tools/build-atlas.py. Sizes are in art pixels. */
export interface SpriteInfo {
  /** Sheet: 0 = assets/atlas.png (side-view furniture, can be recoloured), 1 = assets/lpc.png. */
  s: 0 | 1;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Room units per art pixel. */
  k: number;
  wood?: 1;
  fabric?: 1;
  pot?: 1;
  /** Centre of the lampshade. */
  glow?: [number, number];
  /** How far the flat top reaches, left and right. */
  top: [number, number];
  /** The sprite is its own mirror image. */
  sym?: 1;
}

export const ATLAS = meta as unknown as Record<string, SpriteInfo>;

const cache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(path: string): Promise<HTMLImageElement> {
  let p = cache.get(path);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Cannot load ' + path));
      img.src = import.meta.env.BASE_URL + path;
    });
    cache.set(path, p);
  }
  return p;
}

let sheets: [HTMLImageElement, HTMLImageElement] | null = null;
let sheetsPromise: Promise<void> | null = null;
/** Both sprite sheets; after this resolves, spriteCanvas() works. */
export function loadSheets(): Promise<void> {
  sheetsPromise ??= Promise.all([loadImage('assets/atlas.png'), loadImage('assets/lpc.png')]).then((imgs) => {
    sheets = imgs as [HTMLImageElement, HTMLImageElement];
  });
  return sheetsPromise;
}
export const sheetsReady = () => !!sheets;

export const loadChar = (id: string) => loadImage(`assets/chars/${id}.png`);
export const AVATARS = ['mia', 'dan', 'olya', 'taras', 'ivy', 'max'] as const;
export type AvatarId = (typeof AVATARS)[number];

export interface Paint {
  wood?: string;
  fabric?: string;
  /** A lamp that is switched off: the shade goes grey. */
  off?: boolean;
}

const variants = new Map<string, HTMLCanvasElement>();
const key = (c: [number, number, number]) => (c[0] << 16) | (c[1] << 8) | c[2];

/**
 * The sprite as a small canvas (art pixels, not enlarged), repainted with the chosen colours.
 * Returns null until loadSheets() has finished.
 */
export function spriteCanvas(name: string, paint: Paint = {}): HTMLCanvasElement | null {
  const info = ATLAS[name];
  if (!info || !sheets) return null;
  const wood = info.wood && paint.wood && WOOD[paint.wood] ? paint.wood : '';
  const fabric = (info.fabric || info.pot) && paint.fabric && FABRIC[paint.fabric] ? paint.fabric : '';
  const off = !!paint.off && info.s === 0;
  const id = `${name}|${wood}|${fabric}|${off ? 1 : 0}`;
  let c = variants.get(id);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = info.w;
  c.height = info.h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sheets[info.s], info.x, info.y, info.w, info.h, 0, 0, info.w, info.h);
  if (wood || fabric || off) {
    const swap = new Map<number, [number, number, number]>();
    if (wood) {
      const ramp = WOOD[wood].ramp;
      SRC.wood.forEach((s, i) => swap.set(key(hexRGB(s)), hexRGB(ramp[i])));
      swap.set(key(hexRGB(SRC.woodDeep)), hexRGB(shadeHex(ramp[0], -0.2)));
    }
    if (fabric) {
      const ramp = FABRIC[fabric].ramp;
      if (info.fabric) SRC.fabric.forEach((s, i) => swap.set(key(hexRGB(s)), hexRGB(ramp[i])));
      if (info.pot) SRC.pot.forEach((s, i) => swap.set(key(hexRGB(s)), hexRGB(ramp[i])));
    }
    if (off) SRC.shade.forEach((s, i) => swap.set(key(hexRGB(s)), hexRGB(SHADE_OFF[i])));
    const data = ctx.getImageData(0, 0, info.w, info.h);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const to = swap.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      if (to) {
        d[i] = to[0];
        d[i + 1] = to[1];
        d[i + 2] = to[2];
      }
    }
    ctx.putImageData(data, 0, 0);
  }
  variants.set(id, c);
  return c;
}
