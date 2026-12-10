/**
 * The weather outside the window. A room can have it fixed (clear, rain, snow) or let it change by itself.
 * The changing weather depends only on the clock, the month and the view, so everybody in the same room
 * (the owner and the guests) sees the same rain or snow without anything being sent between them.
 */
import type { Weather } from './types';

export type WeatherKind = 'clear' | 'rain' | 'snow';

export const WEATHERS: { id: Weather; name: [string, string]; icon: string }[] = [
  { id: 'auto', name: ['Сама змінюється', 'Changes by itself'], icon: '🌦️' },
  { id: 'clear', name: ['Ясно', 'Clear'], icon: '☀️' },
  { id: 'rain', name: ['Дощ', 'Rain'], icon: '🌧️' },
  { id: 'snow', name: ['Сніг', 'Snow'], icon: '❄️' },
];

export const WEATHER_NAME: Record<WeatherKind, [string, string]> = {
  clear: ['ясно', 'clear'],
  rain: ['дощ', 'rain'],
  snow: ['сніг', 'snow'],
};

/** Views with no sky of ours: nothing falls there. */
export const NO_WEATHER = new Set(['space', 'underwater']);

/** How long one spell of weather lasts. */
const SPELL = 20 * 60_000;

/** A number 0…1 that looks random but is the same for the same `n` on every computer. */
function hash01(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** What the weather does by itself at `now` (ms) outside a window with `view`. */
export function autoWeather(now: number, view: string): WeatherKind {
  if (NO_WEATHER.has(view)) return 'clear';
  const r = hash01(Math.floor(now / SPELL));
  const month = new Date(now).getMonth(); // 0 = January
  const winter = month === 11 || month <= 1;
  const between = month === 2 || month === 10;
  let snow = winter ? 0.4 : between ? 0.15 : 0;
  let rain = winter ? 0.15 : 0.3;
  // a snowy land never gets rain; a desert hardly any, and no snow
  if (view === 'winter') {
    snow += rain;
    rain = 0;
  }
  if (view === 'desert') {
    snow = 0;
    rain *= 0.4;
  }
  return r < snow ? 'snow' : r < snow + rain ? 'rain' : 'clear';
}

/** The weather a room shows: its own choice, or the changing one. `rainSound`: the rain sound is playing. */
export function weatherOf(mode: Weather | undefined, view: string, now: number, rainSound = false): WeatherKind {
  if (NO_WEATHER.has(view)) return 'clear';
  const m = mode ?? 'auto';
  // the rain one listens to is also seen, unless snow was asked for
  if (rainSound && m !== 'snow') return 'rain';
  return m === 'auto' ? autoWeather(now, view) : m;
}

// a handle for automated browser tests (tools/*.mjs)
if (typeof window !== 'undefined') (window as unknown as { __weather: object }).__weather = { weatherOf, autoWeather };
