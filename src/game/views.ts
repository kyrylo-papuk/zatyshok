/**
 * What can be seen through the window. The pictures are cut by tools/build-atlas.py into
 * public/assets/views/<id>-<part>.png; views.json lists which parts each view has:
 *   sky, land               by day (land: what stands in front of the sky, transparent around it)
 *   night-sky, night-land   the pack's own night version; without them the game darkens the day pictures
 */
import PARTS from './views.json';

export interface ViewDef {
  id: string;
  /** [Ukrainian, English] */
  name: [string, string];
  /** Looks the same at any hour (no sunset, no darkening): space, a sunset, under water. */
  timeless?: boolean;
}

export const VIEWS: ViewDef[] = [
  { id: 'city', name: ['Місто', 'City'] },
  { id: 'skyline', name: ['Мегаполіс', 'Big city'] },
  { id: 'village', name: ['Село', 'Village'] },
  { id: 'mountains', name: ['Гори', 'Mountains'] },
  { id: 'forest', name: ['Ліс', 'Forest'] },
  { id: 'river', name: ['Гірська річка', 'Mountain river'] },
  { id: 'fields', name: ['Поле', 'Fields'] },
  { id: 'sea', name: ['Море', 'Sea'] },
  { id: 'winter', name: ['Зима', 'Winter'] },
  { id: 'desert', name: ['Пустеля', 'Desert'] },
  { id: 'dusk', name: ['Захід сонця', 'Sunset'], timeless: true },
  { id: 'space', name: ['Космос', 'Space'], timeless: true },
  { id: 'underwater', name: ['Під водою', 'Under water'], timeless: true },
];

export const VIEW: Record<string, ViewDef> = Object.fromEntries(VIEWS.map((v) => [v.id, v]));
export const DEFAULT_VIEW = 'city';
/** The view a room shows: its own, or the usual one when it names a view that is no longer there. */
export const viewOf = (id: string | undefined) => (id && VIEW[id] ? id : DEFAULT_VIEW);

export type ViewPart = 'sky' | 'land' | 'night-sky' | 'night-land';
export const viewParts = (id: string): ViewPart[] => ((PARTS as Record<string, string[]>)[id] ?? []) as ViewPart[];
export const viewFile = (id: string, part: ViewPart) => `assets/views/${id}-${part}.png`;
