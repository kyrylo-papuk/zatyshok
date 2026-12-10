/**
 * Ready-made rooms for different kinds of people: a student picks one as a start (at the welcome screen or
 * in "My room") and changes it further as they like. A preset sets the walls, floor, window, view and the
 * furniture; the cats and the weather stay the student's own.
 *
 * Positions are written in art pixels (×3 = room units), as in defaultRoom: x is the left edge, y the line a
 * thing stands on (rows `back`…`front`, `sill`, or `on(host, row)` for things standing on furniture), and
 * for things on the wall or the ceiling their top edge.
 */
import { ATLAS } from './atlas';
import { defaultRoom, newId, ROWS, SILL, U, WIN } from './catalog';
import type { Pet, PlacedItem, RoomState } from './types';

export const it = (kind: string, x: number, y: number, more: Partial<PlacedItem> = {}): PlacedItem => ({ id: newId(), kind, x: Math.round(x * U), y: Math.round(y * U), ...more });
export const [back, second, third, front] = ROWS.map((r) => r / U);
export const sill = SILL.y / U;
/** The line things stand on when they are on top of `host`, which itself stands on `row`. */
export const on = (host: string, row: number) => row - ((ATLAS[host].h - 1) * ATLAS[host].k) / U;
/** Where a string of lights hangs over the window. */
export const overWindow: [number, number] = [(WIN.x - 12) / U, (WIN.y - 6) / U];

type Look = Pick<RoomState, 'wall' | 'wallStyle' | 'floor' | 'window' | 'curtains' | 'view'>;

export interface Preset {
  id: string;
  /** [Ukrainian, English] */
  name: [string, string];
  /** Who it is for, in a few words. */
  who: [string, string];
  make(pets: Pet[]): RoomState;
}

const room = (look: Look, items: () => PlacedItem[]) => (pets: Pet[]): RoomState => ({ v: 2, ...look, pets, items: items() });

export const PRESETS: Preset[] = [
  {
    id: 'classic',
    name: ['Затишна', 'Cozy'],
    who: ['Кімната, з якої все починається', 'The room everyone starts with'],
    make: (pets) => defaultRoom(pets),
  },
  {
    id: 'gamer',
    name: ['Геймерська', 'Gamer'],
    who: ['Для тих, хто любить ігри й неон', 'For gamers who love neon lights'],
    make: room({ wall: 'slate', wallStyle: 'panels', floor: 'grey', window: 'dark', curtains: 'none', view: 'cyberpunk' }, () => [
      it('garland_color_l', ...overWindow),
      it('lamp_sconce', 44, 40, { on: true }),
      it('clock_square', 284, 22),
      it('arcade', 4, back, { on: true }),
      it('speaker_tall', 32, back),
      it('pc_tower', 84, back),
      it('desk_simple', 95, back, { wood: 'charcoal' }),
      it('monitor_big', 100, on('desk_simple', back), { on: true }),
      it('chair_office_b', 126, back, { fabric: 'navy' }),
      it('tv_stand', 176, back, { wood: 'charcoal' }),
      it('tv', 177, on('tv_stand', back), { on: true }),
      it('speaker', 210, back),
      it('lamp_floor_e', 232, back, { on: true }),
      it('bed_day', 262, back, { fabric: 'navy', wood: 'charcoal' }),
      it('rug_rect_l', 150, 152, { fabric: 'navy' }),
      it('beanbag', 180, third, { fabric: 'teal' }),
      it('plant_snake', 296, front),
      it('cactus_small', 78, sill),
      it('plant_small_c', 226, sill),
    ]),
  },
  {
    id: 'reader',
    name: ['Книжкова', 'Reader'],
    who: ['Для тих, хто любить читати', 'For book lovers'],
    make: room({ wall: 'pine', wallStyle: 'panels', floor: 'walnut', window: 'wood', curtains: 'mustard', view: 'forest' }, () => [
      it('pendant_lantern', 186, 0, { on: true }),
      it('paint_mountains', 6, 18),
      it('clock_cuckoo', 26, 40),
      it('bed_poster', 2, back, { fabric: 'sage', wood: 'walnut' }),
      it('nightstand', 58, back, { wood: 'walnut' }),
      it('lamp_table_c', 59, on('nightstand', back), { on: true }),
      it('desk_drawers', 104, back, { wood: 'walnut' }),
      it('lamp_desk_a', 106, on('desk_drawers', back), { on: true }),
      it('laptop_dark', 119, on('desk_drawers', back)),
      it('chair_wood_side', 133, back, { wood: 'walnut' }),
      it('clock_grand', 158, back),
      it('lamp_floor_b', 212, back, { on: true }),
      it('books_tall_a', 254, back),
      it('books_tall_b', 276, back),
      it('books_tall_a', 298, back),
      it('armchair_tufted', 222, second, { fabric: 'terra', wood: 'walnut' }),
      it('chair_rocking', 268, third, { wood: 'walnut' }),
      it('rug_oval_l', 118, 152, { fabric: 'terra' }),
      it('table_coffee', 160, front, { wood: 'walnut' }),
      it('cup', 163, on('table_coffee', front)),
      it('flower_peony', 170, on('table_coffee', front)),
      it('plant_small_a', 80, sill),
      it('flower_violets', 176, sill),
      it('plant_small_d', 224, sill),
    ]),
  },
  {
    id: 'artist',
    name: ['Майстерня', 'Studio'],
    who: ['Для тих, хто малює й творить', 'For artists and makers'],
    make: room({ wall: 'white', wallStyle: 'boards', floor: 'whitewash', window: 'white', curtains: 'none', view: 'sea' }, () => [
      it('pendant_bulb', 20, 0, { on: true }),
      it('pendant_bulb_long', 304, 0, { on: true }),
      it('paint_flowers', 4, 16),
      it('paint_daisies', 26, 20),
      it('photo_3', 50, 24),
      it('paint_blossom', 6, 48),
      it('paint_beach', 36, 50),
      it('paint_orange', 256, 16),
      it('paint_sea', 286, 18),
      it('paint_starry', 262, 42),
      it('paint_still', 288, 44),
      it('table_console', 6, back, { wood: 'white' }),
      it('sewing', 8, on('table_console', back)),
      it('flower_tulips', 34, back),
      it('table_long', 104, back, { wood: 'white' }),
      it('lamp_desk_c', 106, on('table_long', back), { on: true }),
      it('flower_mix', 126, on('table_long', back)),
      it('cup', 140, on('table_long', back)),
      it('chair_wood_side', 149, back, { wood: 'white' }),
      it('plant_tall', 230, back),
      it('bed_day', 262, back, { fabric: 'rose', wood: 'white' }),
      it('flower_box', 60, second),
      it('beanbag', 196, third, { fabric: 'mustard' }),
      it('rug_rect_l', 40, 152, { fabric: 'rose' }),
      it('plant_wide', 292, front),
      it('flower_red', 92, sill),
      it('flower_yellow', 150, sill),
      it('flower_blue', 206, sill),
    ]),
  },
  {
    id: 'music',
    name: ['Музична', 'Music'],
    who: ['Для тих, хто живе музикою', 'For music lovers'],
    make: room({ wall: 'rose', wallStyle: 'stripes', floor: 'honey', window: 'wood', curtains: 'lavender', view: 'skyline' }, () => [
      it('garland_color_l', ...overWindow),
      it('lamp_track', 14, 34, { on: true }),
      it('photo_1', 256, 22),
      it('photo_2', 270, 26),
      it('photo_4', 284, 22),
      it('clock_round', 300, 24),
      it('bed_single', 2, back, { fabric: 'lavender' }),
      it('nightstand', 55, back),
      it('radio', 56, on('nightstand', back)),
      it('speaker_tall', 92, back),
      it('desk_simple', 106, back),
      it('mic', 110, on('desk_simple', back)),
      it('laptop_silver', 120, on('desk_simple', back)),
      it('chair_office', 136, back, { fabric: 'mustard' }),
      it('speaker_tall', 158, back),
      it('drawers_low', 196, back),
      it('tv_retro', 202, on('drawers_low', back), { on: true }),
      it('lamp_torch', 232, back, { on: true }),
      it('books_low_b', 262, back),
      it('plant_snake', 290, back),
      it('sofa_love', 212, third, { fabric: 'mustard' }),
      it('camera', 270, third),
      it('rug_rect_s', 40, 150, { fabric: 'navy' }),
      it('beanbag', 48, front, { fabric: 'lavender' }),
      it('plant_small_b', 78, sill),
      it('cactus_small_b', 236, sill),
    ]),
  },
  {
    id: 'garden',
    name: ['Зелена', 'Garden'],
    who: ['Для тих, хто любить рослини', 'For plant lovers'],
    make: room({ wall: 'sage', wallStyle: 'plain', floor: 'oak', window: 'white', curtains: 'cream', view: 'village' }, () => [
      it('plant_hang_a', 6, 8),
      it('plant_hang_c', 36, 4),
      it('plant_hang_b', 296, 4),
      it('paint_daisies', 262, 30),
      it('plant_tree', 2, back),
      it('plant_box', 26, back),
      it('plant_snake', 50, back),
      it('desk_small', 120, back),
      it('lamp_desk_b', 122, on('desk_small', back), { on: true }),
      it('cup', 134, on('desk_small', back)),
      it('chair_wood_side', 142, back),
      it('cactus_tall', 168, back),
      it('plant_spiky', 230, back),
      it('bed_single', 266, back, { fabric: 'sage' }),
      it('chair_rocking', 74, second),
      it('plant_fern', 196, second),
      it('armchair_modern', 216, third, { fabric: 'sage' }),
      it('flower_tulips', 250, third),
      it('rug_oval_l', 90, 152, { fabric: 'sage' }),
      it('plant_wide', 2, front),
      it('plant_palm', 300, front),
      it('plant_small_a', 72, sill),
      it('flower_roses', 90, sill),
      it('cactus_small', 108, sill),
      it('flower_violets', 128, sill),
      it('plant_small_c', 152, sill),
      it('flower_peony', 174, sill),
      it('cactus_pot', 196, sill),
      it('flower_white', 214, sill),
      it('plant_small_e', 228, sill),
    ]),
  },
  {
    id: 'sport',
    name: ['Спортивна', 'Sporty'],
    who: ['Для тих, хто любить рух', 'For those who love to move'],
    make: room({ wall: 'sky', wallStyle: 'stripes', floor: 'grey', window: 'white', curtains: 'none', view: 'mountains' }, () => [
      it('fan_ceiling', 142, 0),
      it('clock_square', 26, 24),
      it('paint_mountains', 258, 20),
      it('bed_single', 2, back, { fabric: 'navy' }),
      it('nightstand', 55, back),
      it('alarm', 58, on('nightstand', back)),
      it('desk_simple', 100, back),
      it('lamp_desk_c', 102, on('desk_simple', back), { on: true }),
      it('laptop_silver', 114, on('desk_simple', back)),
      it('chair_office_b', 130, back, { fabric: 'teal' }),
      it('treadmill', 176, back),
      it('bike', 212, back),
      it('fan_desk', 244, back),
      it('cabinet_low', 268, back),
      it('plant_small_d', 270, on('cabinet_low', back)),
      it('plant_tall', 298, back),
      it('beanbag', 272, third, { fabric: 'teal' }),
      it('rug_rect_l', 120, 152, { fabric: 'teal' }),
      it('plant_small_b', 80, sill),
      it('cactus_small', 236, sill),
    ]),
  },
  {
    id: 'space',
    name: ['Космічна', 'Space'],
    who: ['Для тих, хто мріє й любить зорі', 'For dreamers and stargazers'],
    make: room({ wall: 'navy', wallStyle: 'stars', floor: 'carpet_blue', window: 'dark', curtains: 'navy', view: 'space' }, () => [
      it('pendant_globe', 24, 0, { on: true }),
      it('pendant_globe', 292, 0, { on: true }),
      it('garland_warm_l', ...overWindow),
      it('paint_starry', 8, 24),
      it('photo_4', 34, 30),
      it('table_console', 4, back),
      it('projector', 7, on('table_console', back)),
      it('lamp_small', 18, on('table_console', back), { on: true }),
      it('desk_simple', 104, back, { wood: 'charcoal' }),
      it('lamp_desk_a', 106, on('desk_simple', back), { on: true }),
      it('laptop_dark', 118, on('desk_simple', back)),
      it('chair_office', 134, back, { fabric: 'lavender' }),
      it('lamp_floor_d', 236, back, { on: true }),
      it('bed_big', 266, back, { fabric: 'navy' }),
      it('chair_egg', 200, second, { fabric: 'lavender' }),
      it('rug_oval_l', 60, 152, { fabric: 'lavender' }),
      it('beanbag', 80, front, { fabric: 'navy' }),
      it('cactus_small', 78, sill),
      it('lamp_small', 230, sill, { on: true }),
    ]),
  },
  {
    id: 'chef',
    name: ['Кухня-студія', 'Little chef'],
    who: ['Для тих, хто любить готувати', 'For those who love to cook'],
    make: room({ wall: 'butter', wallStyle: 'panels', floor: 'tiles', window: 'white', curtains: 'rose', view: 'village' }, () => [
      it('clock_round', 40, 18),
      it('lamp_track', 34, 42, { on: true }),
      it('fridge', 2, back),
      it('counter', 30, back, { wood: 'honey' }),
      it('mixer', 32, on('counter', back)),
      it('toaster', 54, on('counter', back)),
      it('coffee_maker', 70, on('counter', back)),
      it('stove', 90, back),
      it('nightstand', 246, back),
      it('lamp_table_a', 247, on('nightstand', back), { on: true, fabric: 'rose' }),
      it('bed_day', 266, back, { fabric: 'rose' }),
      it('chair_wood_side', 150, third, { flip: true }),
      it('table_dining', 170, third),
      it('flower_mix', 176, on('table_dining', third)),
      it('cup', 194, on('table_dining', third)),
      it('chair_wood_side', 207, third),
      it('plant_fern', 292, front),
      it('flower_pot_a', 120, sill),
      it('plant_small_e', 160, sill),
      it('flower_red', 220, sill),
    ]),
  },
  {
    id: 'minimal',
    name: ['Мінімалізм', 'Minimal'],
    who: ['Для тих, хто любить простір і світло', 'For those who love space and light'],
    make: room({ wall: 'white', wallStyle: 'plain', floor: 'whitewash', window: 'white', curtains: 'none', view: 'mountains' }, () => [
      it('paint_ice', 18, 28),
      it('bed_double', 2, back, { fabric: 'cream', wood: 'white' }),
      it('nightstand_b', 52, back, { wood: 'white' }),
      it('lamp_table_b', 56, on('nightstand_b', back), { on: true }),
      it('desk_simple', 120, back, { wood: 'white' }),
      it('laptop_silver', 134, on('desk_simple', back)),
      it('chair_soft_side', 150, back, { fabric: 'grey', wood: 'white' }),
      it('lamp_arc', 234, back, { on: true }),
      it('plant_tree', 296, back),
      it('chair_egg', 262, third, { fabric: 'cream' }),
      it('rug_oval_s', 246, 150, { fabric: 'cream' }),
      it('plant_small_b', 150, sill),
    ]),
  },
];

export const PRESET: Record<string, Preset> = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

/** A ready-made room, keeping the student's cats and their choice of weather. */
export function presetRoom(id: string, current: RoomState): RoomState {
  const p = PRESET[id] ?? PRESETS[0];
  const r = p.make(current.pets ?? []);
  return current.weather ? { ...r, weather: current.weather } : r;
}

export const presetPic = (id: string) => `assets/presets/${id}.png`;
