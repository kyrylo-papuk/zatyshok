/**
 * Places away from home where friends meet: a cat café and a cinema. The café has a counter of cocoa and
 * tea, a long table to study at together, little tables for two, a book corner with a sofa, and four cats
 * who live there. The cinema has a big screen where everybody watches the same video at the same moment
 * (ui/Tv.tsx), poufs and bean bags in front of it, and a sofa at each side for those who would rather talk.
 * The signs are painted by the shell (paintPlace). Only whoever opened a place can rearrange it.
 *
 * Why a café with books and cats: teenagers name cafés, libraries and youth spaces as the "third places"
 * where they meet friends outside home and school; a few minutes with an animal is known to calm people
 * down. Whoever goes there opens it for their friends, the same way they open their own room.
 */
import type { Lang } from '../state/store';
import { back, front, it, on, overWindow, second, sill, third } from './presets';
import type { Pet, Place, RoomState } from './types';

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

/**
 * The cinema: the window is the screen. With no video on, it shows the view chosen for it (space at first).
 * Poufs and bean bags have no back, so people on them sit facing the screen (engine: seatPos).
 */
export function cinemaRoom(lang: Lang): RoomState {
  const wood = { wood: 'walnut' };
  return {
    v: 2,
    place: 'cinema',
    wall: 'navy',
    wallStyle: 'stars',
    floor: 'carpet_lilac',
    window: 'dark',
    curtains: 'terra',
    view: 'space',
    weather: 'clear',
    pets: [{ id: 'cinema-cat-1', fur: 'orange', name: lang === 'uk' ? 'Попкорн' : 'Popcorn' }],
    items: [
      it('garland_warm_l', ...overWindow),
      it('speaker_tall', 54, back),
      it('speaker_tall', 254, back),
      it('rug_rect_l', 110, 152, { fabric: 'navy' }),
      // in front of the screen: five poufs, three bean bags, four more poufs
      ...[96, 122, 148, 174, 200].map((x) => it('pouf', x, second, { fabric: 'terra' })),
      ...[100, 147, 194].map((x, i) => it('beanbag', x, third, { fabric: ['mustard', 'rose', 'teal'][i] })),
      ...[109, 135, 173, 199].map((x) => it('pouf', x, front, { fabric: 'lavender' })),
      // at the sides: sofas to talk on, a low table with cocoa, a lamp, a tree, an arcade machine
      it('sofa_three', 4, third, { ...wood, fabric: 'terra' }),
      it('table_low', 24, front, wood),
      it('cup', 28, on('table_low', front)),
      it('cup', 36, on('table_low', front)),
      it('lamp_floor_b', 62, second, { on: true }),
      it('arcade', 268, back),
      it('plant_tree', 298, back),
      it('sofa_two', 266, third, { ...wood, fabric: 'terra' }),
    ],
  };
}

export const placeRoom = (place: Place, lang: Lang): RoomState => (place === 'cinema' ? cinemaRoom(lang) : cafeRoom(lang));

/** How a place is called in the texts of the app. */
export interface PlaceText {
  name: string;
  /** Title of the panel where its owner arranges it. */
  my: string;
  /** "…is ___" */
  at: string;
  /** "…goes ___" */
  to: string;
  emoji: string;
  /** Tooltip of the button that leads there. */
  title: string;
  lead: string;
  mine: string;
  guestNote: string;
  closed: string;
  welcome(n: string): string;
  standard: string;
  resetAsk: string;
  resetDone: string;
}

export const PLACES: Record<Place, { icon: 'coffee' | 'video'; uk: PlaceText; en: PlaceText }> = {
  cafe: {
    icon: 'coffee',
    uk: {
      name: 'Котокафе',
      my: 'Моє котокафе',
      at: 'у котокафе',
      to: 'в котокафе',
      emoji: '☕',
      title: 'Піти в котокафе — місце, де можна зустрітися з друзями',
      lead: 'Котокафе — місце поза домом, де можна побути разом із друзями: какао й чай, великий стіл, щоб учитися разом, куточок із книжками й четверо котиків. Воно відчиняється для друзів так само, як твоя кімната.',
      mine: 'Це твоє котокафе. Столи, стільці й усе інше тут переставляєш тільки ти — гості бачать зміни одразу, але самі нічого рухати не можуть.',
      guestNote: 'Тут можна вчитися за спільним столом, читати чи просто погладити котиків.',
      closed: 'Котокафе зачинилося — ти знову вдома.',
      welcome: (n) => `Ласкаво просимо в котокафе! Тут ${n} ☕ Котиків можна погладити.`,
      standard: 'Повернути стандартне котокафе',
      resetAsk: 'Прибрати всі зміни й повернути котокафе таким, яким воно було спочатку?',
      resetDone: 'Котокафе знову стандартне.',
    },
    en: {
      name: 'Cat café',
      my: 'My cat café',
      at: 'at the cat café',
      to: 'to the cat café',
      emoji: '☕',
      title: 'Go to the cat café — a place to meet your friends',
      lead: 'The cat café is a place outside home to spend time with friends: cocoa and tea, a big table to study together, a book corner and four cats. It opens for friends the same way your room does.',
      mine: 'This is your cat café. Only you move the tables, chairs and everything else here — guests see the changes at once but cannot move anything themselves.',
      guestNote: 'Study at the big table, read, or just stroke the cats.',
      closed: 'The cat café closed — you are back home.',
      welcome: (n) => `Welcome to the cat café! ${n} is here ☕ You can stroke the cats.`,
      standard: 'Restore the standard café',
      resetAsk: 'Remove all changes and bring the café back to how it was at first?',
      resetDone: 'The café is standard again.',
    },
  },
  cinema: {
    icon: 'video',
    uk: {
      name: 'Кінозал',
      my: 'Мій кінозал',
      at: 'у кінозалі',
      to: 'в кінозал',
      emoji: '🎬',
      title: 'Піти в кінозал — дивитися відео разом із друзями',
      lead: 'Кінозал — місце, де можна разом дивитися відео з YouTube на великому екрані: воно йде для всіх одночасно, а пауза й перемотування спільні. Сідайте на пуфи, пишіть у чат і вмикайте дзвінок, щоб чути одне одного.',
      mine: 'Це твій кінозал. Пуфи, дивани й усе інше тут переставляєш тільки ти — гості бачать зміни одразу, але самі нічого рухати не можуть.',
      guestNote: 'Сідай на пуф чи диван. Відео на екрані йде для всіх одночасно, і керувати ним можуть усі в залі.',
      closed: 'Кінозал зачинився — ти знову вдома.',
      welcome: (n) => `Ласкаво просимо в кінозал! Тут ${n} 🎬 Сідай на пуф — дивимося разом.`,
      standard: 'Повернути стандартний кінозал',
      resetAsk: 'Прибрати всі зміни й повернути кінозал таким, яким він був спочатку?',
      resetDone: 'Кінозал знову стандартний.',
    },
    en: {
      name: 'Cinema',
      my: 'My cinema',
      at: 'in the cinema',
      to: 'to the cinema',
      emoji: '🎬',
      title: 'Go to the cinema — watch videos together with friends',
      lead: 'The cinema is a place to watch YouTube videos together on a big screen: it plays for everybody at the same moment, and pausing and seeking are shared. Sit down on the poufs, write in the chat and start a call to hear each other.',
      mine: 'This is your cinema. Only you move the poufs, sofas and everything else here — guests see the changes at once but cannot move anything themselves.',
      guestNote: 'Sit down on a pouf or a sofa. The video plays for everybody at the same moment, and everybody here can control it.',
      closed: 'The cinema closed — you are back home.',
      welcome: (n) => `Welcome to the cinema! ${n} is here 🎬 Take a pouf — we watch together.`,
      standard: 'Restore the standard cinema',
      resetAsk: 'Remove all changes and bring the cinema back to how it was at first?',
      resetDone: 'The cinema is standard again.',
    },
  },
};
