/**
 * Colour presets. The furniture pack is drawn with one small palette, so a piece can be repainted
 * by swapping exact colours: four wood tones and three fabric tones (dark → light).
 */
export interface Preset<N extends number = number> {
  id: string;
  /** [Ukrainian, English] */
  name: [string, string];
  ramp: string[] & { length: N };
}

export const WOODS: Preset<4>[] = [
  { id: 'oak', name: ['Світлий дуб', 'Light oak'], ramp: ['#5b4636', '#8a6a4a', '#b08a5e', '#d2ad7c'] },
  { id: 'white', name: ['Білий', 'White'], ramp: ['#7d7a86', '#b9b4bd', '#dcd8dc', '#f4f1ee'] },
  { id: 'honey', name: ['Медовий', 'Honey'], ramp: ['#4c3d2e', '#724b2c', '#855f39', '#b47538'] },
  { id: 'walnut', name: ['Горіх', 'Walnut'], ramp: ['#3a2a26', '#553b30', '#6f4d3a', '#946a48'] },
  { id: 'charcoal', name: ['Графіт', 'Charcoal'], ramp: ['#1e1b26', '#2f2b3a', '#433e52', '#5d5670'] },
  { id: 'blush', name: ['Рожевий', 'Blush'], ramp: ['#7a4a56', '#b9828c', '#dcaeb4', '#f3d3d3'] },
  { id: 'sky', name: ['Небесний', 'Sky'], ramp: ['#4a5f7a', '#7f9fbe', '#abc8e0', '#d6e8f5'] },
];

export const FABRICS: Preset<3>[] = [
  { id: 'lavender', name: ['Лаванда', 'Lavender'], ramp: ['#4d4470', '#7b6fa8', '#b0a4d8'] },
  { id: 'rose', name: ['Троянда', 'Rose'], ramp: ['#7a3f55', '#c06a82', '#eea4b0'] },
  { id: 'mustard', name: ['Гірчиця', 'Mustard'], ramp: ['#7a5a22', '#c8963a', '#eec66a'] },
  { id: 'sage', name: ['Шавлія', 'Sage'], ramp: ['#4a5b44', '#7b9670', '#b3cba2'] },
  { id: 'teal', name: ['Бірюза', 'Teal'], ramp: ['#465456', '#64878c', '#8ac4c3'] },
  { id: 'navy', name: ['Синій', 'Navy'], ramp: ['#27324f', '#3f5486', '#6f8fc4'] },
  { id: 'terra', name: ['Теракота', 'Terracotta'], ramp: ['#6e3524', '#b5573a', '#e08e63'] },
  { id: 'cream', name: ['Вершки', 'Cream'], ramp: ['#8a7f72', '#d5c9b4', '#f3ead8'] },
  { id: 'grey', name: ['Сірий', 'Grey'], ramp: ['#3f3f4a', '#6e6e7c', '#a9a9b8'] },
];

export const WOOD: Record<string, Preset<4>> = Object.fromEntries(WOODS.map((p) => [p.id, p]));
export const FABRIC: Record<string, Preset<3>> = Object.fromEntries(FABRICS.map((p) => [p.id, p]));

/** Colours as they are in the source sheets (see tools/build-atlas.py). */
export const SRC = {
  wood: ['#4c3d2e', '#724b2c', '#855f39', '#b47538'],
  /** Extra-dark wood used only by the doors. */
  woodDeep: '#452a1b',
  fabric: ['#465456', '#64878c', '#8ac4c3'],
  pot: ['#673931', '#b05b2c', '#e88a36'],
  /** Lampshades: shadow, body, highlight. */
  shade: ['#e2b27e', '#f6d896', '#fcf7be'],
};
/** A lamp that is switched off. */
export const SHADE_OFF = ['#8f867f', '#b5aca3', '#cfc8c0'];

export type RGB = [number, number, number];
export function hexRGB(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const css = (c: RGB, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export function shadeHex(hex: string, k: number): string {
  const [r, g, b] = hexRGB(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + [f(r), f(g), f(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
