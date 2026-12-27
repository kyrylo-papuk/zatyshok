import { ATLAS } from './atlas';
import type { Fur, Layer, Pet, PlacedItem, RoomState } from './types';

// ------------------------------------------------------------------ the room, seen from the side
/** Room units per art pixel of the furniture pack. Characters and LPC decor use 2 units per pixel. */
export const U = 3;
export const ROOM_W = 960;
export const ROOM_H = 480;
/** Where the wall meets the floor. */
export const FLOOR_Y = 318;
/** Lines furniture stands on in the ready-made rooms, from the wall towards the viewer. */
export const ROWS = [327, 366, 405, 444];
/** While arranging, the floor is a grid of squares: this wide (room units)… */
export const CELL = 12;
/** …and this deep. A thing can be put on any of these lines (each third one is one of ROWS). */
export const CELL_D = 13;
export const FLOOR_ROWS = Array.from({ length: 12 }, (_, i) => ROWS[0] + i * CELL_D);
/** Where feet may stand. */
export const WALK = { x0: 22, x1: 938, y0: 338, y1: 472 };
/** The window opening. Small things can stand on its sill. */
export const WIN = { x: 216, y: 42, w: 528, h: 210 };
export const SILL = { x0: WIN.x - 12, x1: WIN.x + WIN.w + 12, y: WIN.y + WIN.h };

// ------------------------------------------------------------------ furniture
export type Group = 'beds' | 'desks' | 'seats' | 'storage' | 'lights' | 'tech' | 'hobby' | 'kitchen' | 'plants' | 'wall' | 'rugs';

/** Where somebody sits. Numbers are art pixels measured on the sprite, from its left edge. */
export interface SeatSpec {
  /** Which way the sitter looks: at the viewer, or along the room. */
  face: 'front' | 'left' | 'right';
  /** Centre of each place. */
  slots: number[];
  /** How far the feet are below (+) or above (−) the line the furniture stands on. */
  dy?: number;
}
export type BedSpec =
  /** Seen from the foot end: head on a pillow, the body under the blanket from row `cover` down. */
  | { face: 'front'; slots: number[]; cover: number }
  /**
   * Seen from the side, headboard on the left: the head lies on its side on the pillow, the top of the
   * hair at column `x` and the lower cheek on row `rest`; the body is under the blanket, whose box is
   * [x0, x1, y0, y1] (y1 = its bottom outline). The blanket is drawn again a little higher over the
   * body, so it bulges.
   */
  | { face: 'side'; x: number; rest: number; blanket: [number, number, number, number] };

/** How a rug is woven (see rugCanvas in shell.ts); none is a plain one with a border. */
export type RugPattern = 'stripes' | 'check' | 'kilim' | 'rings' | 'shag';

export interface ItemDef {
  kind: string;
  group: Group;
  layer: Layer;
  /** [Ukrainian, English] */
  name: [string, string];
  /** Sprite names; more than one = views the item can be turned through. */
  views: string[];
  /** The sprite comes as an "_on" / "_off" pair. */
  onOff?: boolean;
  /** Default colours (see palette.ts). */
  wood?: string;
  fabric?: string;
  /** Small things may stand on top of it. */
  top?: boolean;
  /** A desk or table: sitting at it counts as studying. */
  desk?: boolean;
  seat?: SeatSpec;
  bed?: BedSpec;
  /** A lamp: radius of the pool of light, and where the bulb is if the sprite has no cream shade. */
  light?: { r: number; at?: [number, number] };
  /** A screen that can glow: [x, y, w, h] on the sprite. */
  screen?: [number, number, number, number];
  /** A thing of the `top` layer that may also stand on the floor. */
  floorOk?: boolean;
  /** A wall thing that reaches down to the floor (a door). */
  toFloor?: boolean;
  /** Drawn by code instead of a sprite: size in room units. */
  rug?: { w: number; h: number; shape: 'oval' | 'rect'; pattern?: RugPattern };
  /** A string of small lights, drawn by code: width in room units, warm white or coloured bulbs. */
  garland?: { w: number; colors: boolean };
}

/** Height of a string of lights, room units. */
export const GARLAND_H = 36;

export const GROUPS: { id: Group; name: [string, string] }[] = [
  { id: 'beds', name: ['Ліжка', 'Beds'] },
  { id: 'desks', name: ['Столи', 'Desks'] },
  { id: 'seats', name: ['Сидіння', 'Seats'] },
  { id: 'storage', name: ['Шафи', 'Storage'] },
  { id: 'lights', name: ['Світло', 'Lights'] },
  { id: 'tech', name: ['Дрібниці', 'Bits & tech'] },
  { id: 'hobby', name: ['Хобі', 'Hobbies'] },
  { id: 'kitchen', name: ['Кухня', 'Kitchen'] },
  { id: 'plants', name: ['Рослини', 'Plants'] },
  { id: 'wall', name: ['На стіну', 'Wall'] },
  { id: 'rugs', name: ['Килими', 'Rugs'] },
];

const defs: ItemDef[] = [];
type Extra = Partial<Omit<ItemDef, 'kind' | 'group' | 'layer' | 'name'>>;
const add = (group: Group, layer: Layer, kind: string, uk: string, en: string, extra: Extra = {}) => defs.push({ kind, group, layer, name: [uk, en], views: [kind], ...extra });
const nth = (uk: string, en: string, i: number): [string, string] => (i ? [`${uk} ${i + 1}`, `${en} ${i + 1}`] : [uk, en]);

// beds
add('beds', 'floor', 'bed_single', 'Ліжко', 'Bed', { bed: { face: 'side', x: 7, rest: 16, blanket: [16, 51, 8, 16] } });
add('beds', 'floor', 'bed_day', 'Ліжко-кушетка', 'Daybed', { bed: { face: 'side', x: 10, rest: 15, blanket: [9, 48, 9, 17] } });
add('beds', 'floor', 'bed_double', 'Двоспальне ліжко', 'Double bed', { bed: { face: 'front', slots: [13.5, 34], cover: 9 } });
add('beds', 'floor', 'bed_big', 'Велике ліжко', 'Big bed', { bed: { face: 'front', slots: [16, 31], cover: 14 } });
add('beds', 'floor', 'bed_poster', 'Ліжко з високою спинкою', 'Bed with a tall headboard', { bed: { face: 'front', slots: [18, 37], cover: 22 } });

// desks and tables
const table = (kind: string, uk: string, en: string) => add('desks', 'floor', kind, uk, en, { top: true, desk: true });
table('desk_drawers', 'Стіл із шухлядами', 'Desk with drawers');
table('desk_simple', 'Письмовий стіл', 'Writing desk');
table('desk_small', 'Маленький стіл', 'Small desk');
table('table_long', 'Довгий стіл', 'Long table');
table('desk_wide', 'Широкий стіл на три монітори', 'Wide desk for three monitors');
table('table_dining', 'Обідній стіл', 'Dining table');
table('table_round', 'Круглий столик', 'Round table');
table('table_bistro', 'Високий столик', 'Bistro table');
table('table_console', 'Консольний столик', 'Console table');
table('table_fold', 'Складаний стіл', 'Folding table');
table('table_coffee', 'Журнальний столик', 'Coffee table');
table('table_low', 'Низький столик', 'Low table');

/** Seats without a back: in the cinema whoever sits on one faces the screen, away from the viewer. */
export const BACKLESS = new Set(['pouf', 'beanbag', 'ottoman', 'stool', 'stool_bar', 'stool_thin', 'bench']);
/** Chairs drawn from the front whose picture also passes for the view from behind: the sitter can face away, hidden up to the shoulders by the back. */
export const BACKED = new Set(['chair_office_front', 'chair_boss', 'chair_round', 'chair_wood_front', 'chair_soft_front', 'chair_spindle']);

// seats
const seat = (kind: string, uk: string, en: string, face: SeatSpec['face'], slots: number[], dy = 0) => add('seats', 'floor', kind, uk, en, { seat: { face, slots, dy } });
seat('chair_office', 'Офісне крісло', 'Office chair', 'left', [9], -4.5);
seat('chair_office_b', 'Крісло на колесах', 'Swivel chair', 'left', [9.5], -4.5);
seat('chair_office_front', 'Офісне крісло (спереду)', 'Office chair (front)', 'front', [8], -1.5);
seat('chair_boss', 'Геймерське крісло', 'Gaming chair', 'front', [10], -3.5);
seat('chair_round', 'Крісло з круглою спинкою', 'Round-back chair', 'front', [9], -4.5);
seat('chair_wood_side', 'Стілець (збоку)', 'Chair (side)', 'left', [9], -5.5);
seat('chair_soft_side', 'М’який стілець (збоку)', 'Padded chair (side)', 'left', [9], -5.5);
seat('chair_wood_front', 'Стілець', 'Chair', 'front', [9.5], -3.5);
seat('chair_soft_front', 'М’який стілець', 'Padded chair', 'front', [8], -2.5);
seat('chair_spindle', 'Віденський стілець', 'Spindle chair', 'front', [7.5], -1.5);
seat('stool', 'Табурет', 'Stool', 'front', [5.5], -8);
seat('stool_bar', 'Барний стілець', 'Bar stool', 'front', [5.5], -8);
seat('stool_thin', 'Високий табурет', 'Tall stool', 'front', [6], -8);
seat('pouf', 'Пуф', 'Pouf', 'front', [6], -1);
seat('ottoman', 'Банкетка', 'Ottoman', 'front', [10.5], -1);
seat('bench', 'Лавка', 'Bench', 'front', [8.5, 21.5], 0);
seat('armchair_modern', 'Крісло', 'Armchair', 'front', [15], -3);
seat('armchair_club', 'М’яке крісло', 'Club armchair', 'front', [16], -1);
seat('armchair_tufted', 'Крісло з ґудзиками', 'Tufted armchair', 'front', [13.5], -1);
seat('chair_egg', 'Крісло-кокон', 'Egg chair', 'front', [10.5], -7);
seat('chair_scoop', 'Крісло-раковина', 'Scoop chair', 'right', [12], -1.5);
seat('chair_rocking', 'Крісло-гойдалка', 'Rocking chair', 'left', [15], -6.5);
seat('sofa_three', 'Диван', 'Sofa', 'front', [13, 28, 43], -3);
seat('sofa_two', 'Диван на двох', 'Two-seat sofa', 'front', [16.5, 32.5], -3.5);
seat('sofa_love', 'Маленький диван', 'Loveseat', 'front', [13, 28], -1);
seat('sofa_camel', 'Диван із вигнутою спинкою', 'Camelback sofa', 'front', [16, 32], -1.5);
seat('chaise', 'Кушетка', 'Chaise longue', 'front', [22, 36], -2.5);
seat('beanbag', 'Крісло-мішок', 'Bean bag', 'front', [14], -1.5);

// storage
add('storage', 'floor', 'books_tall_a', 'Книжкова шафа', 'Bookcase');
add('storage', 'floor', 'books_tall_b', 'Книжкова шафа 2', 'Bookcase 2');
add('storage', 'floor', 'books_low_a', 'Полиця з книжками', 'Low bookshelf', { top: true });
add('storage', 'floor', 'books_low_b', 'Полиця з книжками 2', 'Low bookshelf 2', { top: true });
add('storage', 'floor', 'wardrobe', 'Шафа', 'Wardrobe');
add('storage', 'floor', 'hutch', 'Сервант', 'Hutch');
add('storage', 'floor', 'cabinet', 'Шафка з полицями', 'Cabinet with shelves');
add('storage', 'floor', 'bookcase_open', 'Відкритий стелаж', 'Open shelf unit', { top: true });
add('storage', 'floor', 'shelf_narrow', 'Вузький стелаж', 'Narrow shelf');
add('storage', 'floor', 'cubby', 'Комод-органайзер', 'Cubby cabinet', { top: true });
add('storage', 'floor', 'chest', 'Комод', 'Chest of drawers', { top: true });
add('storage', 'floor', 'chest_tall', 'Високий комод', 'Tall chest', { top: true });
add('storage', 'floor', 'chest_small', 'Малий комод', 'Small chest', { top: true });
add('storage', 'floor', 'nightstand', 'Тумбочка', 'Nightstand', { top: true });
add('storage', 'floor', 'nightstand_b', 'Тумбочка з шухлядами', 'Nightstand with drawers', { top: true });
add('storage', 'floor', 'cabinet_low', 'Низька тумба', 'Low cabinet', { top: true });
add('storage', 'floor', 'sideboard', 'Довга тумба', 'Sideboard', { top: true });
add('storage', 'floor', 'drawers_low', 'Низький комод', 'Low drawers', { top: true });
add('storage', 'floor', 'tv_stand', 'Тумба під телевізор', 'TV stand', { top: true });
add('storage', 'floor', 'filing', 'Шафка для паперів', 'Filing cabinet', { top: true });
add('storage', 'floor', 'vanity', 'Туалетний столик', 'Dressing table');
add('storage', 'floor', 'vanity_mirror', 'Комод із дзеркалом', 'Dresser with a mirror');
add('storage', 'floor', 'clock_grand', 'Підлоговий годинник', 'Grandfather clock');

// lights
['a', 'b', 'c', 'd', 'e'].forEach((s, i) => add('lights', 'floor', `lamp_floor_${s}`, ...nth('Торшер', 'Floor lamp', i), { light: { r: 170 } }));
add('lights', 'floor', 'lamp_torch', 'Торшер-чаша', 'Torchiere', { light: { r: 170 } });
add('lights', 'floor', 'lamp_arc', 'Дугова лампа', 'Arc lamp', { light: { r: 150, at: [4, 8] } });
['a', 'b', 'c', 'd', 'e', 'f'].forEach((s, i) => add('lights', 'top', `lamp_table_${s}`, ...nth('Настільна лампа', 'Table lamp', i), { light: { r: 120, ...(s === 'e' ? { at: [7, 5] as [number, number] } : {}) } }));
add('lights', 'top', 'lamp_small', 'Нічник', 'Night light', { light: { r: 100 } });
add('lights', 'top', 'lamp_desk_a', 'Лампа для навчання', 'Study lamp', { light: { r: 110, at: [3, 7] } });
add('lights', 'top', 'lamp_desk_b', 'Лампа для навчання 2', 'Study lamp 2', { light: { r: 110 } });
add('lights', 'top', 'lamp_desk_c', 'Лампа для навчання 3', 'Study lamp 3', { light: { r: 110 } });
add('lights', 'ceil', 'pendant_cone', 'Підвісна лампа', 'Pendant lamp', { light: { r: 160 } });
add('lights', 'ceil', 'pendant_wide', 'Широка підвісна лампа', 'Wide pendant lamp', { light: { r: 170, at: [10.5, 18] } });
add('lights', 'ceil', 'pendant_dome', 'Лампа-купол', 'Dome pendant', { light: { r: 160 } });
add('lights', 'ceil', 'pendant_tri', 'Лампа-конус', 'Cone pendant', { light: { r: 160 } });
add('lights', 'ceil', 'pendant_globe', 'Лампа-куля', 'Globe lamp', { light: { r: 150 } });
add('lights', 'ceil', 'pendant_lantern', 'Підвісний ліхтар', 'Hanging lantern', { light: { r: 140 } });
add('lights', 'ceil', 'pendant_bulb', 'Лампочка', 'Bare bulb', { light: { r: 130 } });
add('lights', 'ceil', 'pendant_bulb_long', 'Лампочка на довгому шнурі', 'Bulb on a long cord', { light: { r: 130 } });
add('lights', 'ceil', 'chandelier', 'Люстра', 'Chandelier', { light: { r: 190 } });
add('lights', 'wall', 'lamp_track', 'Світильник на три лампи', 'Triple wall light', { light: { r: 150 } });
add('lights', 'wall', 'lamp_sconce', 'Бра', 'Wall sconce', { light: { r: 110 } });
add('lights', 'wall', 'lamp_lantern', 'Настінний ліхтар', 'Wall lantern', { light: { r: 120 } });
const garland = (kind: string, uk: string, en: string, w: number, colors: boolean) => add('lights', 'wall', kind, uk, en, { views: [], garland: { w, colors }, light: { r: 46 } });
garland('garland_warm_l', 'Довга гірлянда', 'Long string lights', 552, false);
garland('garland_warm_s', 'Гірлянда', 'String lights', 240, false);
garland('garland_color_l', 'Довга кольорова гірлянда', 'Long coloured lights', 552, true);
garland('garland_color_s', 'Кольорова гірлянда', 'Coloured lights', 240, true);

// tech and small things
for (const [c, uk, en] of [['silver', 'Ноутбук', 'Laptop'], ['dark', 'Темний ноутбук', 'Dark laptop']] as const)
  add('tech', 'top', `laptop_${c}`, uk, en, { views: ['E', 'S', 'W', 'N'].map((d) => `laptop_${c}_${d}`), onOff: true });
add('tech', 'top', 'monitor', 'Монітор', 'Monitor', { screen: [2, 2, 13, 7] });
add('tech', 'top', 'monitor_big', 'Великий монітор', 'Big monitor', { screen: [2, 2, 15, 10] });
add('tech', 'top', 'pc_tower', 'Системний блок', 'PC tower', { floorOk: true });
add('tech', 'top', 'tv', 'Телевізор', 'TV', { screen: [2, 2, 24, 14] });
add('tech', 'top', 'tv_retro', 'Старий телевізор', 'Retro TV', { screen: [2, 7, 11, 7] });
add('tech', 'floor', 'arcade', 'Ігровий автомат', 'Arcade machine', { screen: [6, 9, 13, 11] });
add('tech', 'top', 'radio', 'Радіо', 'Radio');
add('tech', 'top', 'projector', 'Проєктор', 'Projector');
add('tech', 'top', 'speaker', 'Колонка', 'Speaker', { floorOk: true });
add('tech', 'floor', 'speaker_tall', 'Висока колонка', 'Tall speaker');
add('tech', 'top', 'fan_desk', 'Вентилятор', 'Fan', { floorOk: true });
add('tech', 'top', 'cup', 'Горнятко', 'Mug');
add('tech', 'top', 'alarm', 'Будильник', 'Alarm clock');
add('tech', 'top', 'alarm_b', 'Будильник 2', 'Alarm clock 2');
add('tech', 'top', 'clock_mantel', 'Настільний годинник', 'Mantel clock');
add('tech', 'top', 'phone', 'Телефон', 'Telephone');
add('tech', 'top', 'printer', 'Принтер', 'Printer');
add('tech', 'top', 'mic', 'Мікрофон', 'Microphone');
add('tech', 'top', 'sewing', 'Швейна машинка', 'Sewing machine');
add('tech', 'floor', 'camera', 'Кінокамера', 'Film camera');
add('tech', 'floor', 'bike', 'Велотренажер', 'Exercise bike');
add('tech', 'floor', 'treadmill', 'Бігова доріжка', 'Treadmill');
add('tech', 'ceil', 'fan_ceiling', 'Стельовий вентилятор', 'Ceiling fan');

// hobbies: a gamer's corner, a little laboratory, music
add('hobby', 'top', 'monitor_small', 'Малий монітор', 'Small monitor', { screen: [2, 2, 15, 9] });
add('hobby', 'top', 'monitor_mid', 'Середній монітор', 'Medium monitor', { screen: [2, 2, 16, 11] });
add('hobby', 'top', 'monitor_wide', 'Широкий монітор', 'Wide monitor', { screen: [2, 2, 21, 11] });
add('hobby', 'top', 'tv_wall', 'Великий телевізор', 'Big TV', { screen: [3, 3, 35, 20], floorOk: true });
add('hobby', 'top', 'tv_old', 'Телевізор з антеною', 'TV with an aerial', { screen: [3, 10, 12, 8] });
add('hobby', 'top', 'pc_gamer', 'Ігровий ПК з підсвіткою', 'Gaming PC with lights', { onOff: true, floorOk: true });
add('hobby', 'top', 'pc_mini', 'Малий системний блок', 'Small PC', { floorOk: true });
add('hobby', 'top', 'server', 'Сервер', 'Server', { floorOk: true });
add('hobby', 'top', 'router', 'Роутер', 'Router');
add('hobby', 'top', 'gamepad', 'Геймпад', 'Gamepad');
add('hobby', 'top', 'headphones', 'Навушники', 'Headphones');
add('hobby', 'top', 'fan_box', 'Вентилятор-куб', 'Box fan', { floorOk: true });
add('hobby', 'top', 'microscope', 'Мікроскоп', 'Microscope');
add('hobby', 'top', 'flask_cone', 'Колба', 'Flask');
add('hobby', 'top', 'flask_round', 'Кругла колба', 'Round flask');
add('hobby', 'top', 'tubes', 'Пробірки', 'Test tubes');
add('hobby', 'top', 'globe', 'Глобус', 'Globe');
add('hobby', 'floor', 'cabinet_lab', 'Шафка з колбами', 'Cabinet with flasks', { top: true });
add('hobby', 'floor', 'guitar', 'Гітара', 'Guitar');
add('hobby', 'floor', 'keyboard', 'Синтезатор', 'Keyboard');

// kitchen and café
add('kitchen', 'floor', 'counter', 'Барна стійка', 'Counter', { top: true });
add('kitchen', 'floor', 'fridge', 'Холодильник', 'Fridge');
add('kitchen', 'floor', 'stove', 'Плита', 'Stove', { top: true });
add('kitchen', 'top', 'coffee_machine', 'Кавомашина', 'Espresso machine');
add('kitchen', 'top', 'coffee_maker', 'Кавоварка', 'Coffee maker');
add('kitchen', 'top', 'mixer', 'Міксер', 'Stand mixer');
add('kitchen', 'top', 'blender', 'Блендер', 'Blender');
add('kitchen', 'top', 'microwave', 'Мікрохвильовка', 'Microwave');
add('kitchen', 'top', 'toaster', 'Тостер', 'Toaster');

// plants
const pot = (kind: string, uk: string, en: string) => add('plants', 'top', kind, uk, en, { floorOk: true });
pot('plant_fern', 'Папороть', 'Fern');
pot('plant_snake', 'Сансев’єрія', 'Snake plant');
pot('plant_spiky', 'Алое', 'Aloe');
pot('plant_grass', 'Трава у вазоні', 'Potted grass');
pot('plant_bush', 'Кущик', 'Bushy plant');
pot('plant_palm', 'Пальмочка', 'Little palm');
pot('plant_sprout', 'Паросток', 'Sapling');
pot('plant_wide', 'Розлога рослина', 'Wide plant');
pot('plant_tall', 'Висока трава', 'Tall grass');
add('plants', 'floor', 'plant_tree', 'Деревце у вазі', 'Tree in a vase');
add('plants', 'floor', 'plant_box', 'Папороть у ящику', 'Fern in a box');
pot('cactus_tall', 'Високий кактус', 'Tall cactus');
pot('cactus_arm', 'Кактус', 'Cactus');
pot('cactus_round', 'Опунція', 'Prickly pear');
['a', 'b', 'c', 'd', 'e'].forEach((s, i) => pot(`plant_small_${s}`, ...nth('Вазонок', 'Little plant', i)));
pot('cactus_small', 'Кактусик', 'Little cactus');
pot('cactus_small_b', 'Кактусик 2', 'Little cactus 2');
pot('cactus_pot', 'Кактус у горщику', 'Potted cactus');
pot('flower_white', 'Біла квітка', 'White flower');
pot('flower_roses', 'Троянди', 'Roses');
pot('flower_red', 'Червоні квіти', 'Red flowers');
pot('flower_blue', 'Сині квіти', 'Blue flowers');
pot('flower_peony', 'Півонії', 'Peonies');
pot('flower_mix', 'Букет', 'Bouquet');
pot('flower_yellow', 'Жовті квіти', 'Yellow flowers');
pot('flower_violets', 'Фіалки', 'Violets');
pot('flower_tulips', 'Тюльпани', 'Tulips');
pot('flower_box', 'Ящик із квітами', 'Flower box');
['a', 'b', 'c', 'd'].forEach((s, i) => pot(`flower_pot_${s}`, ...nth('Квітка у горщику', 'Potted flower', i)));
add('plants', 'wall', 'plant_hang_a', 'Підвісний вазон', 'Hanging plant');
add('plants', 'wall', 'plant_hang_b', 'Підвісний горщик', 'Hanging pot');
add('plants', 'wall', 'plant_hang_c', 'Підвісний горщик 2', 'Hanging pot 2');

// wall
add('wall', 'wall', 'clock_round', 'Годинник', 'Wall clock');
add('wall', 'wall', 'clock_square', 'Квадратний годинник', 'Square clock');
add('wall', 'wall', 'clock_cuckoo', 'Годинник із зозулею', 'Cuckoo clock');
for (const [k, uk, en] of [
  ['blossom', 'Картина «Цвіт»', 'Painting: Blossom'],
  ['starry', 'Картина «Зоряна ніч»', 'Painting: Starry night'],
  ['mountains', 'Картина «Гори»', 'Painting: Mountains'],
  ['sea', 'Картина «Море»', 'Painting: Sea'],
  ['waterfall', 'Картина «Водоспад»', 'Painting: Waterfall'],
  ['flowers', 'Картина «Квіти»', 'Painting: Flowers'],
  ['barn', 'Картина «Степ»', 'Painting: Steppe'],
  ['orange', 'Картина «Тепло»', 'Painting: Warmth'],
  ['ice', 'Картина «Хвиля»', 'Painting: Wave'],
  ['still', 'Натюрморт', 'Still life'],
  ['beach', 'Картина «Берег»', 'Painting: Shore'],
  ['daisies', 'Картина «Ромашки»', 'Painting: Daisies'],
] as const)
  add('wall', 'wall', `paint_${k}`, uk, en);
for (const i of [1, 2, 3, 4]) add('wall', 'wall', `photo_${i}`, `Фото ${i}`, `Photo ${i}`);
add('wall', 'wall', 'door_panel', 'Двері', 'Door', { toFloor: true });
add('wall', 'wall', 'door_glass', 'Двері зі склом', 'Glass door', { toFloor: true });
add('wall', 'wall', 'door_windows', 'Двері з віконцями', 'Door with windows', { toFloor: true });

// rugs (flat shapes painted by the game in the fabric colours)
const rug = (kind: string, uk: string, en: string, w: number, h: number, shape: 'oval' | 'rect', pattern?: RugPattern) => add('rugs', 'rug', kind, uk, en, { views: [], rug: { w, h, shape, pattern } });
rug('rug_oval_l', 'Великий овальний килим', 'Big oval rug', 336, 69, 'oval');
rug('rug_oval_s', 'Овальний килимок', 'Oval rug', 186, 45, 'oval');
rug('rug_rect_l', 'Великий килим', 'Big rug', 300, 63, 'rect');
rug('rug_rect_s', 'Килимок', 'Small rug', 150, 42, 'rect');
rug('rug_runner', 'Доріжка', 'Runner', 420, 33, 'rect');
rug('rug_kilim', 'Килим з ромбами', 'Rug with diamonds', 330, 66, 'rect', 'kilim');
rug('rug_kilim_s', 'Килимок з ромбами', 'Small rug with diamonds', 180, 45, 'rect', 'kilim');
rug('rug_stripe', 'Смугастий килим', 'Striped rug', 300, 63, 'rect', 'stripes');
rug('rug_stripe_runner', 'Смугаста доріжка', 'Striped runner', 420, 33, 'rect', 'stripes');
rug('rug_check', 'Килим у клітинку', 'Checked rug', 240, 60, 'rect', 'check');
rug('rug_rings', 'Круглий килим', 'Round rug', 204, 60, 'oval', 'rings');
rug('rug_rings_s', 'Круглий килимок', 'Small round rug', 132, 45, 'oval', 'rings');
rug('rug_shag', 'Пухнастий килим', 'Fluffy rug', 234, 57, 'oval', 'shag');

export const CATALOG: Record<string, ItemDef> = Object.fromEntries(defs.map((d) => [d.kind, d]));
export const CATALOG_LIST: ItemDef[] = defs;

export const DEFAULT_WOOD = 'oak';
export const DEFAULT_FABRIC = 'lavender';

/** Name of the sprite an item shows right now. `lit`: the screen is on (laptops have their own lit sprite). */
export function spriteOf(def: ItemDef, item: Pick<PlacedItem, 'view'>, lit = false): string {
  const base = def.views[(item.view ?? 0) % Math.max(1, def.views.length)] ?? '';
  return def.onOff ? `${base}_${lit ? 'on' : 'off'}` : base;
}

/** Size on screen, in room units. */
export function sizeOf(def: ItemDef, item: Pick<PlacedItem, 'view'> = {}): [number, number] {
  if (def.rug) return [def.rug.w, def.rug.h];
  if (def.garland) return [def.garland.w, GARLAND_H];
  const s = ATLAS[spriteOf(def, item)];
  return s ? [s.w * s.k, s.h * s.k] : [0, 0];
}

/** Units per art pixel of the item's sprite (positions snap to it). */
export function gridOf(def: ItemDef): number {
  return def.rug || def.garland ? U : (ATLAS[spriteOf(def, {})]?.k ?? U);
}

/** Can be switched on and off by hand. */
export const hasSwitch = (def: ItemDef) => !!(def.light || def.screen || def.onOff);
/** Turning does something visible: another view, or a mirror image that differs. */
export const canTurn = (def: ItemDef) => def.views.length > 1 || (!def.rug && !def.garland && !ATLAS[def.views[0]]?.sym);
export const hasWood = (def: ItemDef) => !!ATLAS[def.views[0]]?.wood;
export const hasFabric = (def: ItemDef) => !!def.rug || !!ATLAS[def.views[0]]?.fabric || !!ATLAS[def.views[0]]?.pot;
/** Pots keep their terracotta unless a colour is chosen; everything else has a default. */
export const fabricOf = (def: ItemDef, item: Pick<PlacedItem, 'fabric'>) => item.fabric ?? def.fabric ?? (ATLAS[def.views[0]]?.pot && !ATLAS[def.views[0]]?.fabric ? undefined : DEFAULT_FABRIC);
export const woodOf = (def: ItemDef, item: Pick<PlacedItem, 'wood'>) => item.wood ?? def.wood ?? DEFAULT_WOOD;

// ------------------------------------------------------------------ walls, floor, window
export interface WallColor {
  id: string;
  name: [string, string];
  base: string;
  shade: string;
}
export const WALLS: WallColor[] = [
  { id: 'lilac', name: ['Бузковий', 'Lilac'], base: '#ded3ea', shade: '#cfc2df' },
  { id: 'cream', name: ['Вершковий', 'Cream'], base: '#f3e9d8', shade: '#e6d8bf' },
  { id: 'peach', name: ['Персиковий', 'Peach'], base: '#f6dccb', shade: '#ebc8b1' },
  { id: 'rose', name: ['Рожевий', 'Rose'], base: '#f2d5dc', shade: '#e6c0cb' },
  { id: 'butter', name: ['Сонячний', 'Butter'], base: '#f6ecc2', shade: '#ebdda4' },
  { id: 'sage', name: ['Шавлія', 'Sage'], base: '#d5e2cf', shade: '#c2d3ba' },
  { id: 'mint', name: ['М’ята', 'Mint'], base: '#cfe8e0', shade: '#b8d8ce' },
  { id: 'sky', name: ['Небесний', 'Sky'], base: '#d3e3f0', shade: '#bdd3e6' },
  { id: 'white', name: ['Білий', 'White'], base: '#f4f1ee', shade: '#e4dfdb' },
  { id: 'terracotta', name: ['Теракота', 'Terracotta'], base: '#d69a7e', shade: '#bf8168' },
  { id: 'slate', name: ['Графіт', 'Slate'], base: '#5d5775', shade: '#504a67' },
  { id: 'navy', name: ['Нічне небо', 'Night sky'], base: '#3b4470', shade: '#323a62' },
  { id: 'pine', name: ['Темна хвоя', 'Pine'], base: '#44615f', shade: '#3a5553' },
];
export const WALL_STYLES: { id: string; name: [string, string] }[] = [
  { id: 'plain', name: ['Гладка', 'Plain'] },
  { id: 'boards', name: ['Дошки', 'Boards'] },
  { id: 'stripes', name: ['Смужки', 'Stripes'] },
  { id: 'dots', name: ['Горошок', 'Dots'] },
  { id: 'panels', name: ['Панелі', 'Panels'] },
  { id: 'brick', name: ['Цегла', 'Brick'] },
  { id: 'stars', name: ['Зірочки', 'Stars'] },
];

export interface FloorKind {
  id: string;
  name: [string, string];
  /** Tiles: a chequerboard of the first two colours. */
  kind: 'planks' | 'carpet' | 'tiles';
  /** Base, line, edge. */
  c: [string, string, string];
}
export const FLOORS: FloorKind[] = [
  { id: 'oak', name: ['Світлий дуб', 'Light oak'], kind: 'planks', c: ['#d3b188', '#bf9c72', '#a98659'] },
  { id: 'honey', name: ['Медова дошка', 'Honey planks'], kind: 'planks', c: ['#d9a868', '#c48f4e', '#a8733a'] },
  { id: 'whitewash', name: ['Вибілена дошка', 'Whitewashed'], kind: 'planks', c: ['#e8dfd0', '#d5c9b6', '#bbad96'] },
  { id: 'grey', name: ['Сіра дошка', 'Grey planks'], kind: 'planks', c: ['#bdb7b4', '#a7a09c', '#8d8682'] },
  { id: 'walnut', name: ['Горіх', 'Walnut'], kind: 'planks', c: ['#8f684c', '#79553d', '#614330'] },
  { id: 'carpet_lilac', name: ['Бузковий ковролін', 'Lilac carpet'], kind: 'carpet', c: ['#b9aede', '#a79ad0', '#8f82bb'] },
  { id: 'carpet_cream', name: ['Світлий ковролін', 'Cream carpet'], kind: 'carpet', c: ['#eadfc9', '#dccfb5', '#c4b598'] },
  { id: 'carpet_sage', name: ['Зелений ковролін', 'Sage carpet'], kind: 'carpet', c: ['#b5caa6', '#a2b993', '#889f7a'] },
  { id: 'carpet_blue', name: ['Синій ковролін', 'Blue carpet'], kind: 'carpet', c: ['#8fa6cf', '#7c93bf', '#647ba8'] },
  { id: 'tiles', name: ['Плитка', 'Tiles'], kind: 'tiles', c: ['#efe3cc', '#cfa682', '#b48a68'] },
  { id: 'tiles_mono', name: ['Шахова плитка', 'Chequered tiles'], kind: 'tiles', c: ['#ece8e4', '#5f5a72', '#4b465c'] },
];

export interface FrameColor {
  id: string;
  name: [string, string];
  c: [string, string];
}
export const WINDOWS: FrameColor[] = [
  { id: 'white', name: ['Біла рама', 'White frame'], c: ['#f6f1ee', '#cfc6d4'] },
  { id: 'wood', name: ['Дерев’яна рама', 'Wooden frame'], c: ['#b08a5e', '#8a6a4a'] },
  { id: 'dark', name: ['Темна рама', 'Dark frame'], c: ['#4b4463', '#352f49'] },
];

export const MAX_PETS = 4;
/**
 * The coats, in the order of the colour buttons: `pet` is the name a cat of that coat is called by until
 * it gets its own, `c` the light tone of the fur (for the buttons), `at` where the coat starts on the cat
 * sheet [column, row] (the last four are repainted from the white cat by tools/build-atlas.py).
 */
export const FURS: { id: Fur; name: [string, string]; pet: [string, string]; c: string; at: [number, number] }[] = [
  { id: 'orange', name: ['Рудий', 'Ginger'], pet: ['Рудик', 'Ginger'], c: '#d9b75c', at: [4, 0] },
  { id: 'white', name: ['Білий', 'White'], pet: ['Сніжок', 'Snowy'], c: '#efe9e7', at: [0, 0] },
  { id: 'grey', name: ['Сірий', 'Grey'], pet: ['Сірко', 'Misty'], c: '#aaaab2', at: [0, 5] },
  { id: 'black', name: ['Чорний', 'Black'], pet: ['Вуглик', 'Shadow'], c: '#4b444c', at: [12, 0] },
  { id: 'brown', name: ['Шоколадний', 'Chocolate'], pet: ['Шоколадка', 'Cocoa'], c: '#8f4426', at: [8, 0] },
  { id: 'cream', name: ['Кремовий', 'Cream'], pet: ['Ваніль', 'Vanilla'], c: '#f6e2be', at: [4, 5] },
  { id: 'smoky', name: ['Димчастий', 'Smoky blue'], pet: ['Димок', 'Smoky'], c: '#a4b4cc', at: [8, 5] },
  { id: 'lilac', name: ['Бузковий', 'Lilac'], pet: ['Лаванда', 'Lavender'], c: '#d6c0ec', at: [12, 5] },
];
export const FUR: Record<Fur, (typeof FURS)[number]> = Object.fromEntries(FURS.map((f) => [f.id, f])) as Record<Fur, (typeof FURS)[number]>;
export const MAX_PET_NAME = 16;

/** The name a cat is shown by. */
export const petName = (p: Pet, lang: 'uk' | 'en') => p.name || FUR[p.fur].pet[lang === 'uk' ? 0 : 1];

/** A new cat with a coat nobody in the room has yet, if there is one. */
export function newPet(pets: Pet[]): Pet {
  const fur = FURS.find((f) => !pets.some((p) => p.fur === f.id))?.id ?? 'orange';
  return { id: newId(), fur, name: '' };
}

let seq = 0;
export function newId(): string {
  seq += 1;
  return `${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/** The room every student starts with. Positions are written in art pixels (×3) to keep them readable. */
export function defaultRoom(pets: Pet[] = [{ id: 'cat-1', fur: 'orange', name: '' }]): RoomState {
  const it = (kind: string, x: number, y: number, more: Partial<PlacedItem> = {}): PlacedItem => ({ id: newId(), kind, x: Math.round(x * U), y: Math.round(y * U), ...more });
  const [back, , third, front] = ROWS.map((r) => r / U);
  const sill = SILL.y / U;
  /** The line things stand on when they are on top of `host`, which itself stands on `row`. */
  const on = (host: string, row: number) => row - ((ATLAS[host].h - 1) * ATLAS[host].k) / U;
  const [, second] = ROWS.map((r) => r / U);
  return {
    v: 2,
    wall: 'peach',
    wallStyle: 'boards',
    floor: 'oak',
    window: 'white',
    curtains: 'cream',
    view: 'city',
    pets,
    items: [
      // on the wall and the ceiling
      it('paint_blossom', 12, 46),
      it('photo_1', 44, 50),
      it('plant_hang_a', 270, 12),
      it('clock_round', 298, 30),
      it('pendant_cone', 30, 0, { on: true }),
      it('garland_warm_l', (WIN.x - 12) / U, (WIN.y - 6) / U),
      // sleeping corner, the pictures above the bed
      it('bed_single', 4, back, { fabric: 'rose' }),
      it('nightstand', 57, back),
      it('lamp_table_a', 59, on('nightstand', back), { on: true, fabric: 'rose' }),
      // study corner in the middle, under the window: shelf, desk, chair
      it('books_low_a', 96, back),
      it('radio', 99, on('books_low_a', back)),
      it('desk_drawers', 128, back),
      it('lamp_desk_b', 129, on('desk_drawers', back), { on: true }),
      it('laptop_silver', 145, on('desk_drawers', back), { on: false }),
      it('chair_office', 157, back, { fabric: 'mustard' }),
      it('plant_small_a', 80, sill),
      it('flower_white', 112, sill),
      it('plant_small_b', 190, sill),
      it('cactus_small', 212, sill),
      // reading nook on the right: lamp, armchair, bookcase, a tree
      it('lamp_floor_a', 224, back, { on: true }),
      it('armchair_club', 206, second, { fabric: 'terra' }),
      it('books_tall_a', 250, back),
      it('plant_tree', 293, back),
      it('plant_fern', 270, third),
      // sofa and tea table on a rug
      it('rug_kilim', 24, 152, { fabric: 'lavender' }),
      it('sofa_three', 8, front, { fabric: 'sage' }),
      it('table_coffee', 68, front),
      it('flower_roses', 73, on('table_coffee', front)),
      it('cup', 84, on('table_coffee', front)),
    ],
  };
}
