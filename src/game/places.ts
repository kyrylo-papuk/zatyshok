/**
 * Places away from home where friends meet. For now there is one: a cat café with a counter of cocoa and
 * tea, a long table to study at together, little tables for two, a book corner with a sofa, and four cats
 * who live there. Its sign and menu are painted by the shell (paintPlace). Nobody can rearrange it.
 *
 * Why a café with books and cats: teenagers name cafés, libraries and youth spaces as the "third places"
 * where they meet friends outside home and school; a few minutes with an animal is known to calm people
 * down. Whoever goes there opens it for their friends, the same way they open their own room.
 */
import type { Lang } from '../state/store';
import { back, front, it, on, overWindow, second, sill, third } from './presets';
import type { Pet, RoomState } from './types';

const CATS: { fur: Pet['fur']; name: [string, string] }[] = [
  { fur: 'cream', name: ['Булочка', 'Bun'] },
  { fur: 'grey', name: ['Хмаринка', 'Cloud'] },
  { fur: 'orange', name: ['Мармелад', 'Marmalade'] },
  { fur: 'black', name: ['Ніч', 'Midnight'] },
];

export function cafeRoom(lang: Lang): RoomState {
  const wood = { wood: 'walnut' };
  const k = lang === 'uk' ? 0 : 1;
  return {
    v: 2,
    place: 'cafe',
    wall: 'terracotta',
    wallStyle: 'brick',
    floor: 'tiles',
    window: 'dark',
    curtains: 'none',
    view: 'city',
    weather: 'auto',
    pets: CATS.map((c, i) => ({ id: `cafe-cat-${i + 1}`, fur: c.fur, name: c.name[k] })),
    items: [
      // light: a lantern over the counter, lamps over the tables, a string of lights over the window
      it('pendant_lantern', 28, 0, { on: true }),
      it('garland_warm_l', ...overWindow),
      it('pendant_dome', 101, 0, { on: true }),
      it('pendant_dome', 146, 0, { on: true }),
      it('pendant_globe', 221, 0, { on: true }),
      it('clock_round', 300, 18),
      it('photo_1', 258, 24),
      it('photo_3', 274, 28),
      // the counter: cocoa, tea, a flower; stools in front of it
      it('counter', 4, back, wood),
      it('coffee_machine', 8, on('counter', back)),
      it('cup', 31, on('counter', back)),
      it('cup', 39, on('counter', back)),
      it('flower_pot_c', 48, on('counter', back)),
      it('stool_bar', 12, second, { ...wood, fabric: 'terra' }),
      it('stool_bar', 30, second, { ...wood, fabric: 'terra' }),
      it('stool_bar', 48, second, { ...wood, fabric: 'terra' }),
      it('plant_snake', 66, back),
      // a long table under the window to study at together: four chairs, a laptop or a mug in front of
      // each (centred on where the sitter's body is), and a small lamp between the middle two
      it('chair_spindle', 92, back, wood),
      it('chair_spindle', 114, back, wood),
      it('chair_spindle', 136, back, wood),
      it('chair_spindle', 158, back, wood),
      it('table_long', 88, second, wood),
      it('table_long', 132, second, wood),
      it('laptop_silver', 90, on('table_long', second), { view: 3 }),
      it('cup', 117, on('table_long', second)),
      it('lamp_small', 127, on('table_long', second), { on: true }),
      it('laptop_dark', 135, on('table_long', second), { view: 3 }),
      it('cup', 161, on('table_long', second)),
      it('plant_fern', 182, second),
      // little tables for two
      it('chair_wood_side', 196, third, { ...wood, flip: true }),
      it('table_round', 216, third, wood),
      it('cup', 219, on('table_round', third)),
      it('cup', 227, on('table_round', third)),
      it('chair_wood_side', 237, third, wood),
      it('pouf', 62, front, { fabric: 'mustard' }),
      it('table_low', 76, front, wood),
      it('cup', 82, on('table_low', front)),
      it('pouf', 99, front, { fabric: 'mustard' }),
      // the book corner: shelves, a sofa, a lamp, a tea table
      it('books_tall_a', 254, back),
      it('books_tall_b', 276, back),
      it('plant_tree', 298, back),
      it('sofa_camel', 256, third, { ...wood, fabric: 'terra' }),
      it('lamp_floor_b', 306, third, { on: true }),
      it('table_coffee', 262, front, wood),
      it('cup', 266, on('table_coffee', front)),
      it('flower_peony', 274, on('table_coffee', front)),
      // on the sill
      it('plant_small_a', 74, sill),
      it('cactus_small', 236, sill),
    ],
  };
}
