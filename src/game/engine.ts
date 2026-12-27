import { ATLAS, loadChar, loadImage, loadSheets, sheetsReady, spriteCanvas } from './atlas';
import { BACKED, BACKLESS, CATALOG, CELL, CELL_D, FLOOR_ROWS, FLOOR_Y, FUR, ROOM_H, ROOM_W, SILL, U, WALK, WIN, canTurn, fabricOf, gridOf, hasSwitch, newId, petName, sizeOf, spriteOf, woodOf, type ItemDef } from './catalog';
import { getLang } from '../i18n';
import { LINES, pickOne } from './lines';
import { css, hexRGB, lerp, mixRGB, type RGB } from './palette';
import { cutGlass, dropShellCaches, GARLAND_WARM, garlandBulbs, garlandCanvas, paintCurtains, paintFloor, paintPlace, paintWall, paintWindowFrame, PANES, pixelFontReady, rugCanvas } from './shell';
import type { AvatarNet, Dir, LightMode, PlacedItem, RoomState } from './types';
import { VIEW, viewFile, viewOf, viewParts, type ViewPart } from './views';
import { weatherOf, type WeatherKind } from './weather';

/** The pictures of one window view; the dark ones are made from the day ones when the pack has no night. */
type ViewPics = Partial<Record<ViewPart | 'dark-sky' | 'dark-land', CanvasImageSource>>;

/** Room units per pixel of the character and cat sheets. */
const C = 2;
const WALK_SPEED = 150; // units per second, at full pace
const ROW: Record<Dir, number> = { N: 0, W: 1, S: 2, E: 3 };
/** How long the avatar keeps at each of its own activities once there, in seconds: least and most. */
/** A bubble that holds nothing but an emoji (a quick reaction) is shown bigger. */
const onlyEmoji = (s: string) => s.length > 0 && s.length <= 8 && /^\p{Extended_Pictographic}/u.test(s) && !/[\p{L}\p{N}]/u.test(s);

const STAY: Record<string, [number, number]> = {
  wander: [3, 7],
  stretch: [3, 5],
  plant: [6, 8],
  window: [7, 12],
  dance: [8, 9],
  cat: [9, 14],
  floor: [12, 22],
  rest: [15, 28],
  play: [18, 32],
  study: [25, 45],
  bed: [60, 60],
};
/** One cat on this screen (every screen moves its own cats). */
interface PetState {
  x: number;
  y: number;
  dir: 'W' | 'E';
  state: 'sit' | 'walk' | 'lie';
  tx: number;
  ty: number;
  until: number;
  /** Looks up at you until then (just stroked). */
  look: number;
  /** Coming over to the avatar to be stroked; the kind word it "purrs" when it gets there. */
  visit?: string;
}
/** Window views a plane does not fly across. */
const NO_PLANE = new Set(['space', 'underwater']);
/** Left edge of each plane in the plane sheet (16 x 16, noses to the left; frames 2-5 turn the propeller). */
const PLANE_X = [0, 17, 34, 51, 67, 84];

/** The banner a plane tows: a cream strip with a rose border, the words in the pixel font, a little heart; twice the size of its pixels. */
function bannerCanvas(text: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = '8px "Press Start 2P", monospace';
  g.font = font;
  const tw = Math.ceil(g.measureText(text).width);
  c.width = tw + 30;
  c.height = 18;
  g.fillStyle = '#e2879d';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff4dc';
  g.fillRect(2, 2, c.width - 4, c.height - 4);
  g.font = font;
  g.textBaseline = 'top';
  g.fillStyle = '#5b3247';
  g.fillText(text, 7, 5);
  // a pixel heart at the end
  g.fillStyle = '#e84860';
  const hx = tw + 13;
  for (const [x, y, w] of [[0, 0, 2], [3, 0, 2], [0, 1, 5], [0, 2, 5], [1, 3, 3], [2, 4, 1]]) g.fillRect(hx + x * 2, 4 + y * 2, w * 2, 2);
  const big = document.createElement('canvas');
  big.width = c.width * 2;
  big.height = c.height * 2;
  const bg = big.getContext('2d')!;
  bg.imageSmoothingEnabled = false;
  bg.drawImage(c, 0, 0, big.width, big.height);
  return big;
}
let frost: HTMLCanvasElement | null = null;
/** Frost in the corners of the window panes (white specks, thicker towards the bottom corners), made once. */
function frostCanvas(): HTMLCanvasElement {
  if (frost) return frost;
  const c = document.createElement('canvas');
  c.width = ROOM_W;
  c.height = ROOM_H;
  const g = c.getContext('2d')!;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [px, py, pw, ph] of PANES)
    for (const [cx, cy] of [[px, py + ph], [px + pw, py + ph], [px, py], [px + pw, py]]) {
      const low = cy > py;
      for (let i = 0; i < (low ? 80 : 28); i++) {
        const d = Math.pow(rnd(), 1.7) * (low ? 34 : 20);
        const ang = (rnd() * Math.PI) / 2;
        const fx = Math.round((cx + Math.cos(ang) * d * (cx > px ? -1 : 1)) / 3) * 3;
        const fy = Math.round((cy + Math.sin(ang) * d * (low ? -1 : 1)) / 3) * 3;
        g.fillStyle = rnd() < 0.3 ? 'rgba(255,255,255,0.95)' : 'rgba(226,238,255,0.7)';
        g.fillRect(fx, fy, 3, 3);
      }
    }
  frost = c;
  return c;
}

/** A person standing behind a piece of furniture keeps this far from the line it stands on. */
const DEPTH = 26;

type Pt = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };

export interface EngineHooks {
  room(): RoomState;
  /** May this client change the room (the own room, or the café this client opened)? */
  editable(): boolean;
  /** Is this the own room at home? Only there the avatar lives a life of its own and the surprises come. */
  home(): boolean;
  commit(room: RoomState): void;
  selfChanged(net: AvatarNet): void;
  selected(id: string | null): void;
  placingDone(): void;
  statusText(net: AvatarNet): string;
  /** Is music playing (an idle avatar may dance)? */
  music?(): boolean;
  /** The arcade machine was tapped. */
  arcade?(): void;
  /** Somebody else in the room was pressed on; x, y are where on the page (CSS px). */
  person?(id: string, x: number, y: number): void;
  /** The disco ball was tapped. */
  disco?(): void;
  /** Esc was pressed while arranging the room with nothing picked up: the student is done. */
  editDone?(): void;
  /** A friend's parcel was opened. */
  giftOpened?(id: string): void;
}

interface Actor {
  id: string;
  net: AvatarNet;
  /** Rendered position: eases towards net.x/net.y for remote avatars. */
  rx: number;
  ry: number;
  moving: boolean;
  walkT: number;
}

interface Surface {
  y: number;
  x0: number;
  x1: number;
  host: PlacedItem | null;
}
interface Support {
  host: PlacedItem | null;
  sill: boolean;
  floor: boolean;
}

interface Ghost {
  item: PlacedItem;
  ok: boolean;
  movingId?: string;
}

interface Particle {
  kind: 'z' | 'heart' | 'steam' | 'drop' | 'note' | 'spark' | 'coin' | 'food';
  /** Sideways drift, units per second. */
  vx?: number;
  x: number;
  y: number;
  age: number;
  life: number;
  seed: number;
}

interface Drawable {
  key: number;
  item?: PlacedItem;
  actor?: Actor;
  /** A cat, by id. */
  pet?: string;
  parcel?: true;
}

/** The cinema's disco ball hangs here (room units: the middle of the ball). */
const DISCO = { x: 852, y: 66, r: 15 };
const DISCO_COLOURS = ['255,92,170', '90,220,255', '255,226,110', '170,130,255', '120,255,170'];
/** A place puts itself together: the wall takes this long (s) to slide down, then the things fall in. */
const INTRO_WALL = 0.4;
const INTRO_FALL = 0.26;
const INTRO_HOP = 0.2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** How many dances there are. */
export const DANCES = 5;
/**
 * One moment of a dance: the frame of the character sheet (row, column) and how far the figure is from its
 * place (dx sideways, dy up is negative), in room units. `t` is seconds; a beat is 0.45 s.
 */
function danceMove(style: number, t: number): { row: number; col: number; dx: number; dy: number } {
  const b = t / 0.45;
  const hop = Math.abs(Math.sin(Math.PI * b));
  switch (style) {
    case 2: {
      // a turn on the spot with little hops
      const dir = (['S', 'W', 'N', 'E'] as const)[Math.floor(b * 2) % 4];
      return { row: 4 + ROW[dir], col: 0, dx: 0, dy: Math.round(-hop * 6) };
    }
    case 3:
      // steps from side to side
      return { row: ROW.S, col: 1 + (Math.floor(t * 10) % 8), dx: Math.round(Math.sin((Math.PI * b) / 2) * 16), dy: 0 };
    case 4:
      // jumps with the arms up
      return { row: 12 + ROW.S, col: hop > 0.3 ? 2 : 1, dx: 0, dy: Math.round(-hop * 18) };
    case 5: {
      // waves to one side, then to the other
      const dir = Math.floor(b / 2) % 2 ? 'W' : 'E';
      return { row: 12 + ROW[dir], col: [0, 1, 2, 1][Math.floor(b * 2) % 4], dx: Math.round(Math.sin(Math.PI * b) * 6), dy: 0 };
    }
    default: {
      // arms up, a look to one side, arms up, a look to the other
      const phase = Math.floor(b) % 4;
      if (phase % 2 === 0) return { row: 12 + ROW.S, col: Math.floor(t * 5) % 2 === 0 ? 2 : 1, dx: 0, dy: 0 };
      return { row: 4 + ROW[phase === 1 ? 'W' : 'E'], col: 0, dx: 0, dy: 0 };
    }
  }
}

/** A night version of a day picture: the sky turns deep blue, the land a dark silhouette that keeps a little of its colour. */
function dimmed(img: HTMLImageElement, land: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  if (land) {
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(22,24,58,0.74)';
  } else {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgb(46,56,112)';
  }
  g.fillRect(0, 0, c.width, c.height);
  return c;
}
const overlap = (a0: number, aw: number, b0: number, bw: number) => Math.min(a0 + aw, b0 + bw) - Math.max(a0, b0);

function keyed<V>(frames: [number, V][], hour: number, mix: (a: V, b: V, t: number) => V): V {
  for (let i = 0; i < frames.length - 1; i++) {
    const [h0, v0] = frames[i];
    const [h1, v1] = frames[i + 1];
    if (hour >= h0 && hour <= h1) return mix(v0, v1, h1 === h0 ? 0 : (hour - h0) / (h1 - h0));
  }
  return frames[0][1];
}

/** Night inside: dim, only a little blue, so the lamps can make it warm. */
const NIGHT: RGB = [112, 100, 130];
/** Colour the whole room is multiplied by. */
const AMBIENT: [number, RGB][] = [
  [0, NIGHT], [5, NIGHT], [6.5, [190, 168, 178]], [8, [255, 247, 238]], [10, [255, 255, 255]], [16, [255, 255, 255]],
  [17.5, [255, 236, 212]], [19, [236, 186, 164]], [20.5, [160, 132, 160]], [22, NIGHT], [24, NIGHT],
];
/** 1 = the day view is seen through the window, 0 = the night view. */
const DAYLIGHT: [number, number][] = [[0, 0], [5.2, 0], [6.6, 0.55], [8, 1], [16.5, 1], [18, 0.62], [19.2, 0.2], [20.6, 0], [24, 0]];
/** Warm glow low in the sky at dawn and dusk. */
const DUSK: [number, number][] = [[0, 0], [5, 0], [6.4, 0.75], [8, 0], [16.5, 0], [18.4, 0.8], [19.4, 0.55], [20.8, 0], [24, 0]];

export function hourFor(mode: LightMode): number {
  if (mode === 'day') return 12;
  if (mode === 'evening') return 19.1;
  if (mode === 'night') return 23;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

export class RoomEngine {
  /** Everything inside the room, with holes where the window glass is. */
  private scene: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mask: HTMLCanvasElement;
  private mctx: CanvasRenderingContext2D;
  private light: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  /** The finished picture at one unit per pixel; copied enlarged onto the visible `view`. */
  private out: HTMLCanvasElement;
  private octx: CanvasRenderingContext2D;
  private vctx: CanvasRenderingContext2D;
  private pixelScale = 1;
  private shell: HTMLCanvasElement;
  private shellKey = '';
  private drapes: HTMLCanvasElement;
  private drapesKey = '';
  private views = new Map<string, ViewPics>();
  private chars = new Map<string, HTMLImageElement>();
  private raf = 0;
  private last = 0;
  private time = 0;
  private dead = false;

  private room!: RoomState;
  /** The room as the hooks gave it (this.room drops things this version does not know). */
  private roomSrc: RoomState | null = null;
  private boxes = new Map<string, Box>();
  private support = new Map<string, Support>();

  private self: Actor;
  /** Where the own avatar is walking to, and the corners on the way there round the furniture. */
  private goal: Pt | null = null;
  private path: Pt[] = [];
  private get target(): Pt | null {
    return this.goal;
  }
  private set target(p: Pt | null) {
    this.goal = p;
    this.path = p ? this.route(p) : [];
  }
  private after: (() => void) | null = null;
  private lastSent = 0;
  private remotes = new Map<string, Actor>();
  private timerKind: 'study' | 'break' = 'study';

  private pets = new Map<string, PetState>();
  private particles: Particle[] = [];
  private spawnT = 0;
  private fxT = 0;

  /** The avatar lives a life of its own (a setting): it walks about the room and finds itself things to do. */
  autopilot = true;
  /** It may think aloud about what it is doing (a setting). */
  talkative = true;
  /** Seconds after a press anywhere on the page before it goes on by itself (tests change it). */
  idleAfter = 5;
  /** Seconds it waits where the student sent it before it goes on by itself (tests change it). */
  holdAfter = 40;
  /** Multiplies how long it keeps at each of its own activities (tests shorten it). */
  stayFactor = 1;
  /** this.time of the last key or pointer press anywhere on the page. */
  /** How fast the own avatar is walking right now. */
  private pace = 0;
  private lastTouch = -1e9;
  /** this.time when the student last moved the avatar, sat it down or got it up. */
  private lastCommand = -1e9;
  /** No own activity before this time: the first one comes a few seconds after the room opens. */
  private nextOwn = 2.5 + Math.random() * 1.5;
  /** How long it keeps at the current own activity once there, in seconds. */
  private stay = 0;
  /** Own activities since the room opened or the student last moved the avatar. */
  private ownCount = 0;
  /** Late in the evening it potters about quietly this many times, then goes to bed. */
  private bedAfter = 4 + Math.floor(Math.random() * 3);
  /** True while the engine itself (not the student) moves the avatar. */
  private auto = false;
  /** The avatar is where it is by its own choice, so it may get up again by itself. */
  private ownPose = false;
  /** Playing a game at the desk rather than studying there. */
  private activity: 'play' | null = null;
  /** The last own activity. */
  private lastOwn = '';
  /** The last few own activities, newest first: the next one is something else. */
  private recent: string[] = [];
  private danceUntil = 0;
  private dancePhase = -1;
  /** A place puts itself together when you walk in: seconds since it began, -1 once it stands. */
  private intro = -1;
  private introOrder = new Map<string, number>();
  private introGap = 0;
  /** The cinema's disco ball is on (everybody in the hall sees the same). */
  disco = false;
  /** A parcel left by the door, waiting to be opened. */
  private gift: { x: number; y: number; text: string; born: number; from?: { id: string; kind: 'hearts' | 'money' | 'food' } } | null = null;
  /** Watering a plant: drops fall on it until then. */
  private water: { x: number; y: number; until: number } | null = null;
  /** A thought only this screen shows (lesson reminders, what the avatar is up to). */
  private note: { t: string; at: number } | null = null;
  /** Daylight outside in the last frame: 0 night … 1 day. */
  private dayNow = 1;
  /** A little plane crossing the window with a banner. */
  private plane: { t0: number; dur: number; dir: 1 | -1; row: number; y: number; text: string; banner: HTMLCanvasElement } | null = null;
  /** Warm words shown over the room. */
  private moments: HTMLDivElement[] = [];
  /** The weather being shown: what falls and how much (0…1). One kind fades out before the next fades in. */
  private wx: { kind: WeatherKind; amount: number } = { kind: 'clear', amount: 0 };
  /** Snow lying on the ledge outside the window, 0…1: it builds up while it snows and melts slowly after. */
  private snowPile = 0;

  editMode = false;
  lightMode: LightMode = 'auto';
  rain = false;
  private placing: { kind: string; flip: boolean; view: number } | null = null;
  private ghost: Ghost | null = null;
  private selectedId: string | null = null;
  private drag: null | { type: 'avatar' | 'item' | 'tap'; id?: string; sx: number; sy: number; moved: boolean; px: number; py: number; gx: number; gy: number } = null;
  private bubbles = new Map<string, HTMLDivElement>();
  private faces: Record<string, HTMLElement> = {};
  private bubbleT = 0;

  constructor(
    private view: HTMLCanvasElement,
    private overlay: HTMLDivElement,
    private hooks: EngineHooks,
    profile: { nick: string; avatar: string },
  ) {
    const make = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
      const c = document.createElement('canvas');
      c.width = ROOM_W;
      c.height = ROOM_H;
      return [c, c.getContext('2d')!];
    };
    [this.scene, this.ctx] = make();
    [this.mask, this.mctx] = make();
    [this.light, this.lctx] = make();
    [this.out, this.octx] = make();
    [this.shell] = make();
    [this.drapes] = make();
    // a browser may empty canvases while the tab is out of sight or when its graphics process restarts
    for (const c of [this.shell, this.drapes, this.scene, this.out, view]) c.addEventListener('contextrestored', this.repaint);
    document.addEventListener('visibilitychange', this.repaint);
    this.vctx = view.getContext('2d')!;
    this.self = {
      id: 'self',
      net: { nick: profile.nick, avatar: profile.avatar, x: ROOM_W / 2, y: 392, dir: 'S', pose: 'stand', status: 'idle' },
      rx: ROOM_W / 2,
      ry: 392,
      moving: false,
      walkT: 0,
    };
    this.syncRoom(true);
    if (this.room.place && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // left to right; whatever stands on a table falls together with it
      const order = [...this.room.items].sort((a, b) => a.x - b.x);
      order.forEach((item, i) => this.introOrder.set(item.id, i));
      for (const item of order) {
        const host = this.support.get(item.id)?.host;
        if (host) this.introOrder.set(item.id, this.introOrder.get(host.id) ?? 0);
      }
      this.introGap = Math.min(0.07, 1.2 / Math.max(1, order.length));
      this.intro = 0;
    }
    // the weather is already there when the room opens, and so is some snow on the ledge
    const wk = this.weatherWanted();
    this.wx = { kind: wk, amount: wk === 'clear' ? 0 : 1 };
    this.snowPile = wk === 'snow' ? 0.55 : 0;
    // at home you start in the middle; a guest a little to one side, so as not to land on the owner
    const side = hooks.home() ? 0 : (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 80);
    const start = this.freeSpot(ROOM_W / 2 + side, 392);
    this.self.net.x = this.self.rx = start.x;
    this.self.net.y = this.self.ry = start.y;
    this.ensureChar(profile.avatar);
    void loadSheets();
    this.viewPics(viewOf(this.room.view));
    this.setPixelScale(1);
    view.addEventListener('pointerdown', this.onDown);
    view.addEventListener('pointermove', this.onMove);
    view.addEventListener('pointerup', this.onUp);
    view.addEventListener('pointercancel', this.onCancel);
    view.addEventListener('pointerleave', this.onLeave);
    view.addEventListener('touchstart', this.onTouchStart, { passive: false });
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.touch, true);
    window.addEventListener('keydown', this.touch, true);
    this.raf = requestAnimationFrame(this.frame);
    this.emitSelf(true);
  }

  /** Paint the kept pictures (walls and floor, curtains, rugs, night views) again: the browser may have emptied them. */
  private repaint = () => {
    this.shellKey = '';
    this.drapesKey = '\0';
    frost = null;
    dropShellCaches();
    for (const [id, pics] of this.views) {
      const parts = viewParts(id);
      if (pics.sky instanceof HTMLImageElement && !parts.includes('night-sky')) pics['dark-sky'] = dimmed(pics.sky, false);
      if (pics.land instanceof HTMLImageElement && !parts.includes('night-land')) pics['dark-land'] = dimmed(pics.land, true);
    }
  };

  destroy() {
    this.dead = true;
    document.removeEventListener('visibilitychange', this.repaint);
    cancelAnimationFrame(this.raf);
    const c = this.view;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onCancel);
    c.removeEventListener('pointerleave', this.onLeave);
    c.removeEventListener('touchstart', this.onTouchStart);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.touch, true);
    window.removeEventListener('keydown', this.touch, true);
    this.overlay.replaceChildren();
    this.moments = [];
  }

  // ---------------------------------------------------------------- public API

  get logicalSize(): [number, number] {
    return [ROOM_W, ROOM_H];
  }

  /**
   * A picture of the room as it is this moment, `k` pixels to a room unit (a whole number, so the pixels stay
   * even), without the furnishing marks. Null while the graphics are still loading.
   */
  photo(k = 2): HTMLCanvasElement | null {
    if (!sheetsReady()) return null;
    const edit = this.editMode;
    const ghost = this.ghost;
    this.editMode = false;
    this.ghost = null;
    this.draw();
    const c = document.createElement('canvas');
    c.width = ROOM_W * k;
    c.height = ROOM_H * k;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.out, 0, 0, c.width, c.height);
    this.editMode = edit;
    this.ghost = ghost;
    this.draw();
    return c;
  }

  /** How many screen pixels one room unit is painted with (whole number); CSS then fits the view to the page. */
  setPixelScale(k: number) {
    this.pixelScale = clamp(Math.round(k), 1, 4);
    if (this.view.width !== ROOM_W * this.pixelScale || this.view.height !== ROOM_H * this.pixelScale) {
      this.view.width = ROOM_W * this.pixelScale;
      this.view.height = ROOM_H * this.pixelScale;
    }
  }

  /** Where the own avatar is, left to right, 0…1 (the page scrolls a wide room to keep it in sight). */
  get selfAcross(): number {
    return clamp(this.self.rx / ROOM_W, 0, 1);
  }

  setProfile(nick: string, avatar: string) {
    this.self.net.nick = nick;
    this.self.net.avatar = avatar;
    this.ensureChar(avatar);
    this.emitSelf(true);
  }

  setRemotes(all: Record<string, AvatarNet>) {
    for (const id of [...this.remotes.keys()]) if (!all[id]) this.remotes.delete(id);
    for (const [id, net] of Object.entries(all)) {
      const a = this.remotes.get(id);
      if (a) a.net = net;
      else this.remotes.set(id, { id, net, rx: net.x, ry: net.y, moving: false, walkT: 0 });
      this.ensureChar(net.avatar);
    }
  }

  setEditMode(on: boolean) {
    this.editMode = on;
    if (!on) {
      this.placing = null;
      this.ghost = null;
      this.select(null);
    }
  }

  startPlacing(kind: string | null) {
    this.placing = kind && CATALOG[kind] ? { kind, flip: false, view: 0 } : null;
    this.ghost = null;
    if (kind) this.select(null);
  }

  /** Turn the thing being placed or the selected thing: its next view, or its mirror image. */
  rotateSelection() {
    if (this.placing) {
      const def = CATALOG[this.placing.kind];
      if (def.views.length > 1) this.placing.view = (this.placing.view + 1) % def.views.length;
      else this.placing.flip = !this.placing.flip;
      if (this.ghost) this.ghost = this.aim({ ...this.ghost.item, flip: this.placing.flip, view: this.placing.view }, { x: this.ghost.item.x, y: this.ghost.item.y }, { x: 0, y: this.heightOf(this.ghost.item) }, new Set());
      return;
    }
    const item = this.room.items.find((i) => i.id === this.selectedId);
    if (!item) return;
    const def = CATALOG[item.kind];
    if (!canTurn(def)) return;
    const next: PlacedItem = def.views.length > 1 ? { ...item, view: ((item.view ?? 0) + 1) % def.views.length } : { ...item, flip: !item.flip };
    // a view of another width keeps the thing centred where it was
    const g = gridOf(def);
    const dw = sizeOf(def, item)[0] - sizeOf(def, next)[0];
    next.x = clamp(Math.round((item.x + dw / 2) / g) * g, 0, ROOM_W - sizeOf(def, next)[0]);
    this.commit(this.room.items.map((i) => (i.id === item.id ? next : i)));
  }

  removeSelection() {
    const item = this.room.items.find((i) => i.id === this.selectedId);
    if (!item) return;
    const gone = new Set([item.id, ...this.topsOn(item).map((i) => i.id)]);
    this.commit(this.room.items.filter((i) => !gone.has(i.id)));
    this.select(null);
  }

  /** Timer shown in the status bubble: `until` is the end time in ms, or undefined when stopped. */
  setTimer(until: number | undefined, kind: 'study' | 'break' = 'study') {
    this.self.net.until = until;
    this.timerKind = kind;
    this.resolveStatus();
    this.emitSelf(true);
  }

  /** What the avatar is doing follows from where it is: in bed, at a desk, on the sofa… */
  private resolveStatus() {
    const n = this.self.net;
    if (n.pose === 'sleep') n.status = 'sleep';
    else if (n.until && n.until > Date.now()) n.status = this.timerKind;
    else if (n.pose === 'sit') {
      const item = this.room.items.find((i) => i.id === n.item);
      n.status = item && this.deskFor(item, n.seat ?? 0) ? (this.activity === 'play' ? 'play' : 'study') : 'rest';
    } else if (n.pose === 'floorsit') n.status = 'rest';
    else n.status = 'idle';
  }

  cheer() {
    this.mine();
    if (this.self.net.pose === 'sit' || this.self.net.pose === 'floorsit' || this.self.net.pose === 'sleep') this.standUp();
    this.self.net.emote = Date.now();
    this.emitSelf(true);
  }

  say(text: string) {
    this.self.net.say = { t: text, at: Date.now() };
    this.emitSelf(true);
  }

  /** Walk to a seat and sit down: at a desk to study, away from one to rest. Returns false when the room has no free seat. */
  goSit(atDesk: boolean): boolean {
    this.mine();
    if (this.seatedAt(atDesk)) return true;
    const spot = this.seatFor(atDesk);
    if (!spot) return false;
    this.goUse(spot.item, spot.idx);
    return true;
  }

  /** Already sitting at a desk (or, with false, sitting away from one)? */
  private seatedAt(atDesk: boolean): boolean {
    const n = this.self.net;
    const cur = n.pose === 'sit' && n.item ? this.room.items.find((i) => i.id === n.item) : undefined;
    return !!cur && !!CATALOG[cur.kind]?.seat && !!this.deskFor(cur, n.seat ?? 0) === atDesk;
  }

  /** The nearest free seat at a desk (or away from one); with `strict`, only that kind. */
  private seatFor(atDesk: boolean, strict = false): { item: PlacedItem; idx: number } | null {
    const n = this.self.net;
    let best: { item: PlacedItem; idx: number; score: number } | null = null;
    for (const item of this.room.items) {
      const def = CATALOG[item.kind];
      if (!def?.seat) continue;
      for (let idx = 0; idx < def.seat.slots.length; idx++) {
        if (this.seatTaken(item.id, idx)) continue;
        if (n.item === item.id && n.seat === idx) continue;
        const s = this.seatPos(item, idx)!;
        const desk = !!this.deskFor(item, idx);
        if (strict && desk !== atDesk) continue;
        const score = (desk === atDesk ? 0 : 100) + Math.hypot(s.x - n.x, s.y - n.y) / 300;
        if (!best || score < best.score) best = { item, idx, score };
      }
    }
    return best;
  }

  goSleep(): boolean {
    this.mine();
    const bed = this.freeBed();
    if (bed) this.goUse(bed.item, bed.idx);
    return !!bed;
  }

  /** A bed (and the place in it) nobody is lying in. */
  private freeBed(): { item: PlacedItem; idx: number } | null {
    for (const item of this.room.items) {
      const def = CATALOG[item.kind];
      if (!def?.bed) continue;
      for (let idx = 0; idx < this.slotCount(def); idx++) if (!this.seatTaken(item.id, idx)) return { item, idx };
    }
    return null;
  }

  /** Where an avatar sits or lies when using an item (also handy for tests). */
  seatSpot(itemId: string, idx = 0): { x: number; y: number; dir: Dir } | null {
    const item = this.room.items.find((i) => i.id === itemId);
    return item ? this.seatPos(item, idx) : null;
  }

  /** For automated tests: where things are right now, in room units. */
  probe() {
    return {
      self: { ...this.self.net },
      /** Other people in the room: what they reported, and where they are drawn right now. */
      remotes: Object.fromEntries([...this.remotes].map(([id, a]) => [id, { ...a.net, rx: a.rx, ry: a.ry }])),
      /** The room being shown (a guest sees the owner's). */
      room: this.room,
      pets: Object.fromEntries([...this.pets].map(([id, c]) => [id, { x: c.x, y: c.y, state: c.state, look: c.look > this.time, visit: !!c.visit }])),
      /** What the avatar does by itself. */
      own: { on: this.ownPose, last: this.lastOwn, activity: this.activity, dance: this.danceUntil > this.time, water: !!this.water, idle: this.time - this.lastTouch, next: this.nextOwn - this.time },
      note: this.note && Date.now() - this.note.at < 6500 ? this.note.t : null,
      plane: this.plane ? { text: this.plane.text, dir: this.plane.dir } : null,
      gift: this.gift ? { x: this.gift.x, y: this.gift.y, text: this.gift.text } : null,
      intro: this.intro,
      disco: this.disco,
      weather: { kind: this.wx.kind, amount: this.wx.amount, pile: this.snowPile },
      moments: this.moments.map((m) => m.textContent ?? ''),
      boxes: Object.fromEntries(this.boxes),
      placing: this.placing?.kind ?? null,
      selected: this.selectedId,
      ghost: this.ghost ? { ok: this.ghost.ok, x: this.ghost.item.x, y: this.ghost.item.y } : null,
    };
  }

  standUp() {
    this.mine();
    const n = this.self.net;
    if (n.pose === 'stand' || n.pose === 'walk') {
      // the student stops it on its way somewhere
      if (!this.auto && this.target) {
        this.target = null;
        this.after = null;
        n.pose = 'stand';
        this.resolveStatus();
        this.emitSelf(true);
      }
      return;
    }
    const item = n.item ? this.room.items.find((i) => i.id === n.item) : undefined;
    const p = this.freeSpot(n.x, item ? item.y + 12 : n.y);
    n.x = this.self.rx = p.x;
    n.y = this.self.ry = p.y;
    n.pose = 'stand';
    n.dir = 'S';
    n.item = undefined;
    n.seat = undefined;
    n.sat = undefined;
    this.activity = null;
    this.resolveStatus();
    this.target = null;
    this.after = null;
    this.emitSelf(true);
  }

  // ---------------------------------------------------------------- a life of its own

  /** A key or a pointer was pressed anywhere on the page: the student is here. */
  private touch = () => {
    this.lastTouch = this.time;
  };

  /** The student moved the avatar: what it does now is their choice, not its own. */
  private mine() {
    if (this.auto) return;
    this.lastCommand = this.time;
    this.nextOwn = 0;
    this.ownCount = 0;
    this.ownPose = false;
    this.activity = null;
    this.stopDance();
    this.water = null;
  }

  /** The dance is cut short: the arms come down. */
  private stopDance() {
    if (!this.danceUntil) return;
    this.danceUntil = 0;
    this.self.net.emote = undefined;
    this.self.net.dance = undefined;
  }

  /** Runs `f` as the avatar's own doing. */
  private asOwn<T>(f: () => T): T {
    this.auto = true;
    try {
      return f();
    } finally {
      this.auto = false;
    }
  }

  /** A remark of the avatar's own, unless they were switched off. */
  private mutter(text: string) {
    if (this.talkative) this.think(text);
  }

  /** A thought in the avatar's bubble that only this screen shows. */
  think(text: string) {
    this.note = { t: text, at: Date.now() };
  }

  /**
   * The avatar's own life: a few seconds after the room opens it goes off to do something, keeps at it for a
   * while (a short look out of the window, a longer stretch at the desk) and then finds the next thing.
   * A press anywhere on the page pauses it for a few seconds; where the student sends it, it waits longer;
   * where the student sits it down, it stays until they get it up.
   */
  private autoTick() {
    if (!this.autopilot || !this.hooks.home() || this.editMode || this.drag || this.danceUntil === Infinity) return;
    const n = this.self.net;
    if (this.target) {
      // on its way somewhere by itself: the stay there counts from arrival
      if (this.ownPose) this.nextOwn = Math.max(this.nextOwn, this.time + this.stay);
      return;
    }
    if (this.time < this.nextOwn) return;
    // the student is busy on the page, or has just moved the avatar: wait a little
    if (this.time - this.lastTouch < this.idleAfter || this.time - this.lastCommand < this.holdAfter) return;
    // a focus timer is running, or the student put the avatar somewhere: leave it be
    if ((n.until && n.until > Date.now()) || (n.pose !== 'stand' && !this.ownPose)) return;
    if (n.pose === 'sleep') {
      this.nextOwn = this.time + 60 * this.stayFactor;
      // it went to bed by itself: in the morning it gets up by itself
      const h = new Date().getHours();
      if (h >= 7 && h < 22) {
        this.asOwn(() => this.standUp());
        this.mutter(pickOne(LINES[getLang()].morning));
        this.nextOwn = this.time + 4;
      }
      return;
    }
    // nothing it could do right now (no free seat…): look again in a moment
    this.nextOwn = this.time + 2;
    this.act();
  }

  /** A lesson starts in a few minutes (or now): an idle avatar sits down at the desk and stays there `seconds`. */
  lessonSoon(seconds = 300) {
    const n = this.self.net;
    if (!this.autopilot || !this.hooks.home() || this.editMode || (n.until && n.until > Date.now())) return;
    if ((n.pose === 'stand' || this.ownPose) && this.act('study', false)) {
      this.stay = seconds;
      this.nextOwn = this.time + seconds;
    }
  }

  /** The avatar is where it is, or on its way there, by its own choice (a wide room then follows it only while it is in sight). */
  get onItsOwn(): boolean {
    return this.ownPose;
  }

  /**
   * Does one thing by itself: sits down to study or to play a game, rests, looks out of the window, strokes a
   * cat, waters a plant, stretches, dances to the music, wanders, sits on the rug, or goes to bed late at
   * night. `kind` asks for one of them (tests use it). Returns what it started, or '' when it could not.
   */
  act(kind?: string, talk = true): string {
    const lang = getLang();
    const L = LINES[lang];
    const n = this.self.net;
    const hour = new Date().getHours() + new Date().getMinutes() / 60;
    const late = hour >= 22.5 || hour < 5;
    const cats = [...this.pets.keys()];
    const plants = this.room.items.filter((i) => CATALOG[i.kind]?.group === 'plants' && this.boxes.has(i.id));
    const rugs = this.room.items.filter((i) => CATALOG[i.kind]?.layer === 'rug' && this.boxes.has(i.id));
    let pick = kind;
    if (!pick) {
      const weights: [string, number][] = late
        ? this.ownCount >= this.bedAfter && this.freeBed()
          ? [['bed', 6], ['window', 1]]
          : [
              // late in the evening: a few quiet things first, then to bed
              ['window', 2],
              ['cat', cats.length ? 2 : 0],
              ['rest', 2],
              ['floor', 1.5],
              ['wander', 1.5],
              ['plant', plants.length ? 1 : 0],
              ['stretch', 1],
            ]
        : [
            ['study', 3],
            ['play', 2],
            ['rest', 2],
            ['window', 2],
            ['cat', cats.length ? 2 : 0],
            ['plant', plants.length ? 1.5 : 0],
            ['stretch', 1],
            ['dance', this.hooks.music?.() ? 2.5 : 0],
            ['wander', 2],
            ['floor', 1],
          ];
      // not what it did the last few times, and the first thing after the room opens is a walk somewhere
      const desk = (k: string) => k === 'study' || k === 'play';
      const can = weights.filter(([k, w]) => w > 0 && !(this.ownCount === 0 && k === 'stretch') && !(desk(k) && desk(this.lastOwn)));
      const fresh = can.filter(([k]) => !this.recent.includes(k));
      const list = fresh.length ? fresh : can.filter(([k]) => k !== this.lastOwn);
      let r = Math.random() * list.reduce((sum, [, w]) => sum + w, 0);
      pick = list.find(([, w]) => (r -= w) < 0)?.[0] ?? 'wander';
    }
    // it changes what it does every half a minute or so: a thought about it now and then, not every time
    const say = (lines: readonly string[]) => {
      if (talk && (kind || Math.random() < 0.35)) this.mutter(pickOne(lines));
    };
    /** Walk somewhere, then do `then` on arrival. */
    const go = (x: number, y: number, then: () => void) => {
      this.asOwn(() => this.walkTo({ x, y }));
      this.after = then;
    };
    const face = (dir: Dir, pose: AvatarNet['pose'] = 'stand') => {
      n.dir = dir;
      n.pose = pose;
      this.resolveStatus();
      this.emitSelf(true);
    };
    this.stopDance();
    this.water = null;
    switch (pick) {
      case 'bed':
        if (!this.asOwn(() => this.goSleep())) return '';
        if (talk) this.mutter(pickOne(L.bed));
        break;
      case 'study':
      case 'play': {
        const activity = pick === 'play' ? 'play' : null;
        if (this.seatedAt(true)) {
          this.activity = activity;
          this.resolveStatus();
          this.emitSelf(true);
        } else {
          const spot = this.seatFor(true, true);
          if (!spot) return '';
          this.asOwn(() => this.goUse(spot.item, spot.idx));
          const sit = this.after;
          this.after = () => {
            sit?.();
            this.activity = activity;
            this.resolveStatus();
            this.emitSelf(true);
          };
        }
        say(pick === 'play' ? L.play : L.study);
        break;
      }
      case 'rest': {
        if (this.seatedAt(false)) return '';
        const spot = this.seatFor(false, true);
        if (!spot) return '';
        this.asOwn(() => this.goUse(spot.item, spot.idx));
        say(L.rest);
        break;
      }
      case 'window':
        go(WIN.x + 60 + Math.random() * (WIN.w - 120), WALK.y0 + 6, () => face('N'));
        say(this.dayNow < 0.3 ? L.windowNight : L.window);
        break;
      case 'cat': {
        if (!cats.length) return '';
        const id = pickOne(cats);
        const c = this.pets.get(id)!;
        // the cat waits for you (the walk over and the stroking)
        c.state = c.state === 'walk' ? 'sit' : c.state;
        c.tx = c.x;
        c.ty = c.y;
        c.until = this.time + 22;
        const side = n.x < c.x ? -1 : 1;
        go(c.x + side * 40, c.y + 2, () => {
          const cat = this.pets.get(id);
          if (!cat) return;
          face(cat.x > n.x ? 'E' : 'W', 'floorsit');
          this.petCat(id);
        });
        const def = this.room.pets.find((p) => p.id === id);
        say(L.cat(def ? petName(def, lang) : ''));
        break;
      }
      case 'plant': {
        if (!plants.length) return '';
        const item = pickOne(plants);
        const b = this.boxes.get(item.id)!;
        const cx = b.x + b.w / 2;
        const side = n.x < cx ? -1 : 1;
        go(cx + side * (b.w / 2 + 22), item.y + 8, () => {
          face(cx > n.x ? 'E' : 'W');
          this.water = { x: cx, y: b.y, until: this.time + 4 };
        });
        say(L.plant);
        break;
      }
      case 'stretch':
        this.asOwn(() => this.cheer());
        say(L.stretch);
        break;
      case 'dance':
        if (n.pose !== 'stand') this.asOwn(() => this.standUp());
        this.danceUntil = this.time + 7;
        this.dancePhase = -1;
        n.dance = 1 + Math.floor(Math.random() * DANCES);
        this.emitSelf(true);
        say(L.dance);
        break;
      case 'floor': {
        const rug = rugs.length ? this.boxes.get(pickOne(rugs).id)! : null;
        const x = rug ? rug.x + rug.w * (0.3 + Math.random() * 0.4) : WALK.x0 + 60 + Math.random() * (WALK.x1 - WALK.x0 - 120);
        const y = rug ? rug.y + rug.h / 2 : WALK.y0 + 30 + Math.random() * (WALK.y1 - WALK.y0 - 30);
        go(x, y, () => face('S', 'floorsit'));
        say(L.floor);
        break;
      }
      default:
        pick = 'wander';
        go(WALK.x0 + 40 + Math.random() * (WALK.x1 - WALK.x0 - 80), WALK.y0 + 20 + Math.random() * (WALK.y1 - WALK.y0 - 20), () => face('S'));
    }
    this.ownPose = true;
    this.lastOwn = pick;
    this.recent = [pick, ...this.recent].slice(0, 3);
    this.ownCount++;
    const [least, most] = STAY[pick] ?? [5, 10];
    this.stay = (least + Math.random() * (most - least)) * this.stayFactor;
    this.nextOwn = this.time + this.stay;
    return pick;
  }

  /** Dancing: arms up, a turn to one side, arms up, a turn to the other, with notes in the air. */
  private danceStep() {
    const n = this.self.net;
    if (n.pose !== 'stand' || this.target || this.danceUntil <= this.time) {
      if (this.danceUntil) {
        this.danceUntil = 0;
        n.emote = undefined;
        n.dance = undefined;
        n.dir = 'S';
        this.emitSelf(true);
      }
      return;
    }
    const phase = Math.floor(this.time / 0.45) % 4;
    if (phase === this.dancePhase) return;
    this.dancePhase = phase;
    // the moves themselves are drawn from `net.dance` (danceMove), the same on every screen
    if (phase % 2 === 0) {
      const h = this.headOf(this.self);
      this.particles.push({ kind: 'note', x: h.x + (Math.random() - 0.5) * 50, y: h.y + 12, age: 0, life: 1.7, seed: Math.floor(Math.random() * 3) });
    }
  }

  /**
   * The dance button: each press starts the next of the dances; a press after the last one stops. A dance also
   * ends with the next step somewhere. Returns the number of the dance going on now (0: not dancing).
   */
  dance(): number {
    const n = this.self.net;
    const next = this.danceUntil > this.time ? (n.dance ?? 1) + 1 : 1;
    if (next > DANCES) {
      this.stopDance();
      n.dir = 'S';
      this.emitSelf(true);
      return 0;
    }
    this.mine();
    if (n.pose !== 'stand' && n.pose !== 'walk') this.standUp();
    this.target = null;
    this.after = null;
    n.pose = 'stand';
    n.dir = 'S';
    n.emote = undefined;
    n.dance = next;
    this.danceUntil = Infinity;
    this.dancePhase = -1;
    this.emitSelf(true);
    return next;
  }
  /** The number of the dance going on (0: not dancing). */
  get danceNow(): number {
    return this.danceUntil > this.time ? (this.self.net.dance ?? 1) : 0;
  }
  get dancing(): boolean {
    return this.danceUntil > this.time;
  }

  /** How far above its place a thing is `u` seconds after it began to fall (0 once it stands); null before. */
  private fall(u: number): number | null {
    if (u < 0) return null;
    if (u < INTRO_FALL) return -(ROOM_H + 40) * (1 - (u / INTRO_FALL) ** 2);
    const q = (u - INTRO_FALL) / INTRO_HOP;
    return q < 1 ? -12 * Math.sin(Math.PI * q) : 0;
  }
  /** While a place puts itself together: an item's height above its place, or null while it is not there yet. */
  private drop(item: PlacedItem): number | null {
    if (this.intro < 0) return 0;
    const i = this.introOrder.get(item.id);
    return i === undefined ? 0 : this.fall(this.intro - INTRO_WALL - i * this.introGap);
  }

  /**
   * A parcel is left by the door with a kind word inside (own room only; one at a time). One sent by a friend
   * says `from`: its id in the list of waiting parcels and what flies out of it when it is opened.
   */
  leaveGift(text: string, from?: { id: string; kind: 'hearts' | 'money' | 'food' }): boolean {
    if (this.gift || !this.canMoment()) return false;
    const door = this.room.items.find((i) => i.kind.startsWith('door') && this.boxes.has(i.id));
    const b = door ? this.boxes.get(door.id)! : null;
    const spot = this.freeSpot(b ? b.x + b.w / 2 : WALK.x0 + 34, WALK.y0 + 12);
    this.gift = { x: spot.x, y: spot.y, text, born: this.time, from };
    return true;
  }
  get giftWaiting(): boolean {
    return !!this.gift;
  }
  private openGift() {
    const g = this.gift;
    if (!g) return;
    this.gift = null;
    if (g.from) {
      // a friend's parcel: a little fountain of what they chose
      const kind = g.from.kind === 'money' ? 'coin' : g.from.kind === 'food' ? 'food' : 'heart';
      for (let i = 0; i < 16; i++) this.particles.push({ kind, x: g.x + (Math.random() - 0.5) * 16, y: g.y - 26, vx: (i - 7.5) * 9 + (Math.random() - 0.5) * 8, age: -i * 0.06, life: 1.9, seed: i });
      this.hooks.giftOpened?.(g.from.id);
    } else for (let i = 0; i < 5; i++) this.particles.push({ kind: i % 2 ? 'spark' : 'heart', x: g.x + (i - 2) * 13, y: g.y - 30 - (i % 2) * 10, age: -i * 0.07, life: 1.4, seed: i });
    this.moment(g.text);
  }

  // ---------------------------------------------------------------- little surprises

  /** The weather this room should show now. */
  private weatherWanted(): WeatherKind {
    return weatherOf(this.room.weather, viewOf(this.room.view), Date.now(), this.rain);
  }

  /** How grey the sky is, 0…1 (rain or snow falling). */
  private overcast(): number {
    return this.wx.kind === 'clear' ? 0 : this.wx.amount;
  }

  /** May a surprise be shown now (own room, not editing, nothing held)? */
  canMoment(): boolean {
    return this.hooks.home() && !this.editMode && !this.drag && !this.placing;
  }

  get hasPets(): boolean {
    return this.pets.size > 0;
  }

  /** A little plane crosses the window towing a banner. False when it would not be seen (night, space, under water). */
  flyBy(text: string): boolean {
    const id = viewOf(this.room.view);
    if (this.plane || NO_PLANE.has(id) || (!VIEW[id]?.timeless && this.dayNow < 0.3) || this.overcast() > 0.3) return false;
    this.plane = { t0: this.time, dur: 16, dir: Math.random() < 0.5 ? 1 : -1, row: Math.floor(Math.random() * 4), y: WIN.y + 88 + Math.round(Math.random() * 16), text, banner: bannerCanvas(text) };
    return true;
  }

  /** A cat comes over to the avatar to be stroked and "purrs" a kind word. False without cats. */
  catVisit(word: string): boolean {
    if (!this.pets.size || [...this.pets.values()].some((c) => c.visit)) return false;
    const id = pickOne([...this.pets.keys()]);
    const c = this.pets.get(id)!;
    const n = this.self.net;
    const side = c.x < n.x ? -1 : 1;
    c.tx = clamp(n.x + side * 40, WALK.x0 + 20, WALK.x1 - 20);
    c.ty = clamp(n.y + 4, WALK.y0 + 14, WALK.y1);
    c.state = 'walk';
    c.visit = word;
    return true;
  }

  /** The cat has come: it sits by the avatar, which sits down to stroke it (when standing), and purrs. */
  private catArrived(id: string, c: PetState) {
    const word = c.visit ?? '';
    c.visit = undefined;
    const n = this.self.net;
    c.state = 'sit';
    c.dir = n.x < c.x ? 'W' : 'E';
    c.until = this.time + 10;
    this.petCat(id);
    if (n.pose === 'stand' && !this.target) {
      n.pose = 'floorsit';
      n.dir = c.x > n.x ? 'E' : 'W';
      this.ownPose = true;
      this.resolveStatus();
      this.emitSelf(true);
    }
    const lang = getLang();
    const def = this.room.pets.find((p) => p.id === id);
    this.moment(LINES[lang].purrs(def ? petName(def, lang) : '', word));
  }

  /** Warm words in a card over the room, with a few sparkles round the avatar; only this screen sees them. */
  moment(text: string) {
    const el = document.createElement('div');
    el.className = 'moment';
    el.setAttribute('role', 'status');
    el.textContent = text;
    this.overlay.appendChild(el);
    this.moments.push(el);
    const drop = () => {
      el.remove();
      this.moments = this.moments.filter((m) => m !== el);
    };
    setTimeout(() => el.classList.add('is-out'), 5600);
    setTimeout(drop, 6400);
    const h = this.headOf(this.self);
    for (let i = 0; i < 7; i++) this.particles.push({ kind: 'spark', x: h.x + (i - 3) * 13, y: h.y - 4 - (i % 2) * 12, age: -i * 0.09, life: 1.5, seed: i });
    this.placeMoments();
  }

  // ---------------------------------------------------------------- room model

  private syncRoom(force = false) {
    const src = this.hooks.room();
    if (!force && src === this.roomSrc) return;
    this.roomSrc = src;
    const r: RoomState = src.items.every((i) => CATALOG[i.kind]) ? src : { ...src, items: src.items.filter((i) => CATALOG[i.kind]) };
    this.room = r;
    this.boxes.clear();
    this.support.clear();
    const surfaces = this.surfaces();
    for (const item of r.items) {
      const b = this.boxOf(item);
      if (!b) continue;
      this.boxes.set(item.id, b);
      if (CATALOG[item.kind].layer === 'top') this.support.set(item.id, this.supportOf(item, surfaces));
    }
    // the seat or bed in use may have been moved or removed
    const n = this.self?.net;
    if (n?.item) {
      const item = r.items.find((i) => i.id === n.item);
      if (!item || !this.seatPos(item, n.seat ?? 0)) this.standUp();
      else this.applyUse(item, n.seat ?? 0, false);
    }
    if (this.selectedId && !r.items.some((i) => i.id === this.selectedId)) this.select(null);
  }

  private commit(items: PlacedItem[]) {
    if (!this.hooks.editable()) return;
    this.hooks.commit({ ...this.room, items });
    this.syncRoom();
  }

  private heightOf(item: PlacedItem): number {
    return sizeOf(CATALOG[item.kind], item)[1];
  }

  /** The rectangle an item is painted in. */
  private boxOf(item: PlacedItem): Box | null {
    const def = CATALOG[item.kind];
    if (!def) return null;
    const [w, h] = sizeOf(def, item);
    if (!w) return null;
    if (def.layer === 'wall' || def.layer === 'ceil') return { x: item.x, y: def.toFloor ? FLOOR_Y - h : item.y, w, h };
    return { x: item.x, y: item.y - h, w, h };
  }

  /** Flat tops that small things can stand on: the window sill and the tops of tables, chests… */
  private surfaces(ignore?: Set<string>): Surface[] {
    const out: Surface[] = [{ y: SILL.y, x0: SILL.x0, x1: SILL.x1, host: null }];
    for (const it of this.room.items) {
      if (ignore?.has(it.id)) continue;
      const def = CATALOG[it.kind];
      if (!def?.top || def.layer !== 'floor') continue;
      const s = ATLAS[spriteOf(def, it)];
      if (!s) continue;
      const [t0, t1] = s.top;
      out.push({ y: it.y - (s.h - 1) * s.k, x0: it.x + (it.flip ? s.w - t1 : t0) * s.k, x1: it.x + (it.flip ? s.w - t0 : t1) * s.k, host: it });
    }
    return out;
  }

  private supportOf(item: PlacedItem, surfaces: Surface[]): Support {
    const cx = item.x + sizeOf(CATALOG[item.kind], item)[0] / 2;
    for (const s of surfaces) if (Math.abs(s.y - item.y) <= 2 && cx >= s.x0 - 1 && cx <= s.x1 + 1) return { host: s.host, sill: !s.host, floor: false };
    return { host: null, sill: false, floor: true };
  }

  private topsOn(host: PlacedItem): PlacedItem[] {
    return this.room.items.filter((i) => this.support.get(i.id)?.host?.id === host.id);
  }

  /** Does something else already stand on this line of the floor, in the same place? */
  private rowClash(c: PlacedItem, w: number, ignore: Set<string>): boolean {
    for (const o of this.room.items) {
      if (ignore.has(o.id) || o.y !== c.y) continue;
      const od = CATALOG[o.kind];
      if (!od || (od.layer !== 'floor' && !(od.layer === 'top' && this.support.get(o.id)?.floor))) continue;
      if (overlap(o.x, sizeOf(od, o)[0], c.x, w) > 6) return true;
    }
    return false;
  }

  private canPlace(c: PlacedItem, ignore: Set<string>): boolean {
    const def = CATALOG[c.kind];
    if (!def) return false;
    const [w, h] = sizeOf(def, c);
    if (c.x < 0 || c.x + w > ROOM_W) return false;
    if (def.layer === 'ceil') return true;
    if (def.layer === 'wall') return !!def.toFloor || (c.y >= 15 && c.y + h <= FLOOR_Y - 21);
    if (def.layer === 'rug') return c.y - h >= FLOOR_Y + 3 && c.y <= ROOM_H - 3;
    if (def.layer === 'floor') return FLOOR_ROWS.includes(c.y) && !this.rowClash(c, w, ignore);
    const sup = this.supportOf(c, this.surfaces(ignore));
    if (sup.floor) return !!def.floorOk && FLOOR_ROWS.includes(c.y) && !this.rowClash(c, w, ignore);
    return !this.room.items.some((o) => !ignore.has(o.id) && CATALOG[o.kind]?.layer === 'top' && Math.abs(o.y - c.y) <= 2 && overlap(o.x, sizeOf(CATALOG[o.kind], o)[0], c.x, w) > 3);
  }

  /** Where a thing would land if it were let go with the pointer at `p`, holding it at `grab` (from its top-left corner). */
  private aim(base: PlacedItem, p: Pt, grab: Pt, ignore: Set<string>, movingId?: string): Ghost {
    const def = CATALOG[base.kind];
    const g = gridOf(def);
    const [w, h] = sizeOf(def, base);
    const snap = (v: number) => Math.round(v / g) * g;
    // furniture on the floor goes square by square; things on the wall and on tables, pixel by pixel
    const gx = def.layer === 'floor' ? CELL : g;
    const x = clamp(Math.round((p.x - grab.x) / gx) * gx, 0, ROOM_W - w);
    const bottom = p.y - grab.y + h;
    let y: number;
    if (def.layer === 'wall') y = def.toFloor ? FLOOR_Y - h : clamp(snap(p.y - grab.y), 15, FLOOR_Y - 21 - h);
    else if (def.layer === 'ceil') y = 0;
    else if (def.layer === 'rug') y = clamp(snap(bottom), FLOOR_Y + 3 + h, ROOM_H - 3);
    else {
      const row = FLOOR_ROWS.reduce((a, b) => (Math.abs(b - bottom) < Math.abs(a - bottom) ? b : a));
      y = row;
      if (def.layer === 'top') {
        const cx = x + w / 2;
        let best = def.floorOk ? Math.abs(row - bottom) : Infinity;
        for (const s of this.surfaces(ignore)) {
          if (cx < s.x0 || cx > s.x1) continue;
          const d = Math.abs(s.y - bottom) - 6;
          if (d < best && d < 90) {
            best = d;
            y = s.y;
          }
        }
        if (best === Infinity) y = Math.round(bottom);
      }
    }
    const item = { ...base, x, y };
    return { item, ok: this.canPlace(item, ignore), movingId };
  }

  private aimNew(p: Pt): Ghost {
    const pl = this.placing!;
    const def = CATALOG[pl.kind];
    const base: PlacedItem = { id: '__ghost', kind: pl.kind, x: 0, y: 0, ...(pl.flip ? { flip: true } : {}), ...(pl.view ? { view: pl.view } : {}), ...(hasSwitch(def) ? { on: !!def.light } : {}) };
    const [w, h] = sizeOf(def, base);
    const grabY = def.layer === 'wall' || def.layer === 'rug' ? h / 2 : def.layer === 'top' ? h : h - Math.min(h / 2, 24);
    return this.aim(base, p, { x: w / 2, y: grabY }, new Set());
  }

  // ---------------------------------------------------------------- avatar actions

  private slotCount(def: ItemDef): number {
    if (def.seat) return def.seat.slots.length;
    if (def.bed) return def.bed.face === 'front' ? def.bed.slots.length : 1;
    return 0;
  }

  /** Feet position and facing of somebody using a seat; for beds, the point the avatar is reported at. */
  private seatPos(item: PlacedItem, idx: number): { x: number; y: number; dir: Dir } | null {
    const def = CATALOG[item.kind];
    const s = def && ATLAS[spriteOf(def, item)];
    if (!def || !s || idx >= this.slotCount(def)) return null;
    const at = (sx: number) => item.x + (item.flip ? s.w - sx : sx) * s.k;
    if (def.seat) {
      const face = def.seat.face;
      const x = Math.round(at(def.seat.slots[idx]));
      // back to the viewer: in the cinema, and at a desk that stands behind the chair (by the wall, under the window)
      const canTurn = BACKLESS.has(item.kind) || BACKED.has(item.kind);
      const turned = face === 'front' && canTurn && (this.room.place === 'cinema' ? BACKLESS.has(item.kind) : !this.deskBy(item, x, false) && !!this.deskBy(item, x, true));
      const dir: Dir = face === 'front' ? (turned ? 'N' : 'S') : (face === 'left') !== !!item.flip ? 'W' : 'E';
      // seen from behind there are no shins in the picture, so the body sits 8 higher to rest on the cushion
      return { x, y: Math.round(item.y + (def.seat.dy ?? 0) * s.k) - (turned ? 8 : 0), dir };
    }
    if (def.bed?.face === 'front') return { x: Math.round(at(def.bed.slots[idx])), y: item.y, dir: 'S' };
    if (def.bed) return { x: Math.round(at(def.bed.x + 17)), y: item.y, dir: item.flip ? 'W' : 'E' };
    return null;
  }

  /** The desk or table somebody on this seat is sitting at, if any. */
  private deskFor(item: PlacedItem, idx: number): PlacedItem | null {
    const def = CATALOG[item.kind];
    const s = this.seatPos(item, idx);
    if (!def?.seat || !s) return null;
    if (def.seat.face === 'front') return this.deskBy(item, s.x, false) ?? (s.dir === 'N' ? this.deskBy(item, s.x, true) : null);
    for (const o of this.room.items) {
      const od = CATALOG[o.kind];
      if (!od?.desk || o.id === item.id) continue;
      const w = sizeOf(od, o)[0];
      if (Math.abs(o.y - item.y) <= CELL_D) {
        const gap = s.dir === 'W' ? s.x - (o.x + w) : o.x - s.x;
        if (gap >= -30 && gap <= 48) return o;
      }
    }
    return null;
  }

  /** A table close to a seat that faces the viewer: a little nearer than it (in front of the knees) or, with `far`, a little further (behind its back). */
  private deskBy(item: PlacedItem, x: number, far: boolean): PlacedItem | null {
    for (const o of this.room.items) {
      const od = CATALOG[o.kind];
      if (!od?.desk || o.id === item.id) continue;
      const gap = far ? item.y - o.y : o.y - item.y;
      if (gap > 0 && gap <= 3 * CELL_D && x >= o.x - 6 && x <= o.x + sizeOf(od, o)[0] + 6) return o;
    }
    return null;
  }

  private seatTaken(itemId: string, idx: number) {
    for (const a of this.remotes.values()) if (a.net.item === itemId && (a.net.seat ?? 0) === idx) return true;
    return false;
  }

  private applyUse(item: PlacedItem, idx: number, announce = true) {
    const def = CATALOG[item.kind];
    const s = this.seatPos(item, idx);
    if (!s) return;
    const n = this.self.net;
    n.x = this.self.rx = s.x;
    n.y = this.self.ry = s.y;
    n.dir = s.dir;
    if (n.item !== item.id || n.seat !== idx || !n.sat) n.sat = Date.now();
    n.item = item.id;
    n.seat = idx;
    n.pose = def.bed ? 'sleep' : 'sit';
    this.activity = null;
    this.resolveStatus();
    this.target = null;
    this.after = null;
    if (announce) this.emitSelf(true);
  }

  private goUse(item: PlacedItem, idx: number) {
    const n = this.self.net;
    if (this.seatTaken(item.id, idx) || (n.item === item.id && n.seat === idx)) return;
    const s = this.seatPos(item, idx);
    if (!s) return;
    if (n.pose !== 'stand' && n.pose !== 'walk') this.standUp();
    this.target = { x: clamp(s.x, WALK.x0, WALK.x1), y: clamp(item.y + 10, WALK.y0, WALK.y1) };
    this.after = () => this.applyUse(item, idx);
  }

  private walkTo(p: Pt) {
    const n = this.self.net;
    if (n.pose !== 'stand' && n.pose !== 'walk') this.standUp();
    this.target = this.freeSpot(p.x, p.y);
    this.after = null;
  }

  /** Is this spot of the floor taken by a thing that stands there (with a little room for the shoulders)? */
  private blocked(x: number, y: number): boolean {
    for (const item of this.room.items) {
      const def = CATALOG[item.kind];
      if (!def || !(def.layer === 'floor' || (def.layer === 'top' && this.support.get(item.id)?.floor))) continue;
      const b = this.boxes.get(item.id);
      if (b && x > b.x - 8 && x < b.x + b.w + 8 && y > item.y - DEPTH + 4 && y < item.y + 4) return true;
    }
    return false;
  }

  /** Can one walk straight from a to b without going through furniture? */
  private clearWay(a: Pt, b: Pt): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
    for (let i = 1; i < steps; i++) if (this.blocked(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) return false;
    return true;
  }

  /**
   * The corners to walk through on the way from where the avatar stands to `to`, round the furniture
   * (empty when the straight way is free). When there is no way round, or the place itself is taken,
   * it is empty too: then the avatar simply goes straight through.
   */
  private route(to: Pt): Pt[] {
    const n = this.self?.net;
    if (!n || !this.room) return [];
    const from = { x: n.x, y: n.y };
    if (this.clearWay(from, to) || this.blocked(to.x, to.y)) return [];
    // the floor as squares; a search for the shortest way over the free ones
    const cols = Math.ceil((WALK.x1 - WALK.x0) / CELL) + 1;
    const rows = Math.ceil((WALK.y1 - WALK.y0) / CELL_D) + 1;
    const at = (c: number, r: number): Pt => ({ x: Math.min(WALK.x1, WALK.x0 + c * CELL), y: Math.min(WALK.y1, WALK.y0 + r * CELL_D) });
    const cellOf = (p: Pt) => clamp(Math.round((p.y - WALK.y0) / CELL_D), 0, rows - 1) * cols + clamp(Math.round((p.x - WALK.x0) / CELL), 0, cols - 1);
    const free = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) free[r * cols + c] = this.blocked(at(c, r).x, at(c, r).y) ? 0 : 1;
    const start = cellOf(from);
    const end = cellOf(to);
    free[start] = 1;
    if (!free[end]) return [];
    const cost = new Float32Array(cols * rows).fill(Infinity);
    const prev = new Int32Array(cols * rows).fill(-1);
    const open = [start];
    cost[start] = 0;
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[bi]]) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === end) break;
      const cc = cur % cols;
      const cr = (cur - cc) / cols;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const c = cc + dc;
          const r = cr + dr;
          if ((!dr && !dc) || c < 0 || r < 0 || c >= cols || r >= rows || !free[r * cols + c]) continue;
          // no cutting the corner of a thing
          if (dr && dc && (!free[cr * cols + c] || !free[r * cols + cc])) continue;
          const next = r * cols + c;
          const d = cost[cur] + Math.hypot(dc * CELL, dr * CELL_D);
          if (d < cost[next]) {
            if (cost[next] === Infinity) open.push(next);
            cost[next] = d;
            prev[next] = cur;
          }
        }
    }
    if (prev[end] < 0) return [];
    const cells: Pt[] = [];
    for (let c = prev[end]; c >= 0 && c !== start; c = prev[c]) cells.unshift(at(c % cols, Math.floor(c / cols)));
    // keep only the corners: from each point, go on to the farthest one that can be seen
    const out: Pt[] = [];
    let here = from;
    let i = 0;
    while (i < cells.length) {
      if (this.clearWay(here, to)) break;
      let far = i;
      for (let j = cells.length - 1; j > i; j--)
        if (this.clearWay(here, cells[j])) {
          far = j;
          break;
        }
      out.push(cells[far]);
      here = cells[far];
      i = far + 1;
    }
    return out;
  }

  /** A place to stand near (x, y): inside the floor, and not hidden behind tall furniture. */
  private freeSpot(x: number, y: number): Pt {
    x = clamp(x, WALK.x0, WALK.x1);
    y = clamp(y, WALK.y0, WALK.y1);
    for (const item of this.room?.items ?? []) {
      const def = CATALOG[item.kind];
      if (!def || def.layer !== 'floor' || def.seat) continue;
      const b = this.boxes.get(item.id);
      if (!b || b.h < 60) continue;
      if (x > b.x - 8 && x < b.x + b.w + 8 && y > item.y - DEPTH && y <= item.y + 2) y = Math.min(WALK.y1, item.y + 8);
    }
    // not on top of somebody who stands there: a step to the side (away from them, or back in from the wall)
    for (let tries = 0; tries < 6; tries++) {
      const o = [...this.remotes.values()].find((a) => (a.net.pose === 'stand' || a.net.pose === 'floorsit') && Math.abs(a.net.x - x) < 30 && Math.abs(a.net.y - y) < 12);
      if (!o) break;
      const side = x === o.net.x ? (tries % 2 ? -1 : 1) : Math.sign(x - o.net.x);
      const nx = o.net.x + side * 34;
      x = nx < WALK.x0 || nx > WALK.x1 ? o.net.x - side * 34 : nx;
    }
    return { x: Math.round(x), y: Math.round(y) };
  }

  private emitSelf(force = false) {
    const now = performance.now();
    if (!force && now - this.lastSent < 110) return;
    this.lastSent = now;
    const n = this.self.net;
    this.hooks.selfChanged({ ...n, x: Math.round(n.x), y: Math.round(n.y) });
  }

  // ---------------------------------------------------------------- pointing at things

  private toLogical(e: { clientX: number; clientY: number }): Pt {
    const r = this.view.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * ROOM_W, y: ((e.clientY - r.top) / r.height) * ROOM_H };
  }

  /** Order things are painted in; the last one is on top. */
  private zOf(item: PlacedItem): number {
    const def = CATALOG[item.kind];
    if (def.layer === 'wall') return def.toFloor ? 0 : 1;
    if (def.layer === 'ceil') return 3;
    if (def.layer === 'rug') return 4;
    return 10 + this.keyOf(item);
  }

  private keyOf(item: PlacedItem): number {
    const sup = this.support.get(item.id);
    if (!sup || sup.floor) return item.y + (sup ? 0.1 : 0);
    if (sup.sill) return -8;
    return sup.host!.y + 0.3 + item.x * 1e-4;
  }

  /** Topmost item under a point. */
  private hitItem(p: Pt, pred?: (d: ItemDef) => boolean): PlacedItem | null {
    let best: PlacedItem | null = null;
    let bestZ = -Infinity;
    for (const item of this.room.items) {
      const def = CATALOG[item.kind];
      const b = this.boxes.get(item.id);
      if (!def || !b || (pred && !pred(def))) continue;
      if (p.x < b.x - 2 || p.x > b.x + b.w + 2 || p.y < b.y - 2 || p.y > b.y + b.h + 2) continue;
      const z = this.zOf(item);
      if (z >= bestZ) {
        bestZ = z;
        best = item;
      }
    }
    return best;
  }

  private hitSelf(p: Pt) {
    const a = this.headOf(this.self);
    const n = this.self.net;
    if (n.pose === 'sleep') return Math.abs(p.x - a.x) < 50 && p.y > a.y - 4 && p.y < a.y + 60;
    return Math.abs(p.x - this.self.rx) < 26 && p.y > a.y - 4 && p.y < this.self.ry + 6;
  }

  /** Somebody else under the pointer (the front one when two overlap). */
  private hitOther(p: Pt): Actor | null {
    let hit: Actor | null = null;
    for (const a of this.remotes.values()) {
      const h = this.headOf(a);
      if (Math.abs(p.x - a.rx) < 24 && p.y > h.y - 6 && p.y < Math.max(a.ry, h.y + 40) + 6 && (!hit || a.ry > hit.ry)) hit = a;
    }
    return hit;
  }

  /** The cat under the pointer (the front one when two overlap). */
  private hitPet(p: Pt): string | null {
    let hit: string | null = null;
    let front = -Infinity;
    for (const [id, c] of this.pets)
      if (Math.abs(p.x - c.x) < 28 && p.y > c.y - 48 && p.y < c.y + 8 && c.y > front) {
        hit = id;
        front = c.y;
      }
    return hit;
  }

  /** A cat was stroked: it stops, looks up, purrs a few hearts and its name shows. */
  petCat(id: string) {
    const c = this.pets.get(id);
    if (!c) return;
    c.look = this.time + 2.4;
    if (c.state === 'walk') {
      c.state = 'sit';
      c.until = this.time + 5;
    }
    for (let i = 0; i < 3; i++) this.particles.push({ kind: 'heart', x: c.x + (i - 1) * 14, y: c.y - 46 - i * 6, age: -i * 0.12, life: 1.3, seed: i });
  }

  private slotAt(item: PlacedItem, p: Pt): number {
    const n = this.slotCount(CATALOG[item.kind]);
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(this.seatPos(item, i)!.x - p.x);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  private select(id: string | null) {
    if (this.selectedId === id) return;
    this.selectedId = id;
    this.hooks.selected(id);
  }

  // ---------------------------------------------------------------- input

  /** A wide room on a phone scrolls sideways under the finger, except when the finger starts on something that can be dragged. */
  private onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t || e.touches.length > 1) return;
    const p = this.toLogical(t);
    const editing = this.editMode && this.hooks.editable();
    if (editing ? !!this.placing || !!this.hitItem(p) : this.hitSelf(p)) e.preventDefault();
  };

  private onDown = (e: PointerEvent) => {
    const p = this.toLogical(e);
    try {
      this.view.setPointerCapture?.(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    const d = { sx: p.x, sy: p.y, moved: false, px: p.x, py: p.y, gx: 0, gy: 0 };
    if (this.editMode && this.hooks.editable()) {
      if (this.placing) {
        this.ghost = this.aimNew(p);
        this.drag = { type: 'tap', ...d };
        return;
      }
      const hit = this.hitItem(p);
      this.select(hit?.id ?? null);
      const b = hit ? this.boxes.get(hit.id) : undefined;
      this.drag = hit && b ? { type: 'item', id: hit.id, ...d, gx: p.x - b.x, gy: p.y - b.y } : null;
      return;
    }
    this.drag = { type: this.hitSelf(p) ? 'avatar' : 'tap', ...d };
  };

  private onMove = (e: PointerEvent) => {
    const p = this.toLogical(e);
    if (this.drag) {
      this.drag.px = p.x;
      this.drag.py = p.y;
      if (!this.drag.moved && Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > 9) this.drag.moved = true;
    }
    if (this.editMode && this.placing) {
      this.ghost = this.aimNew(p);
      return;
    }
    if (this.drag?.type === 'item' && this.drag.moved) {
      const item = this.room.items.find((i) => i.id === this.drag!.id);
      if (item) this.ghost = this.aim(item, p, { x: this.drag.gx, y: this.drag.gy }, new Set([item.id, ...this.topsOn(item).map((i) => i.id)]), item.id);
    }
    this.view.style.cursor = this.cursorFor(p);
  };

  private cursorFor(p: Pt): string {
    if (this.drag?.moved) return 'grabbing';
    if (this.editMode) return this.hitItem(p) ? 'grab' : 'default';
    if (this.hitSelf(p)) return 'grab';
    if (this.hitPet(p) || (this.hooks.person && this.hitOther(p))) return 'pointer';
    const def = this.liveHit(p)?.def;
    return def ? 'pointer' : 'default';
  }

  /** Something that reacts to a tap while living in the room: a seat, a bed, a switch. */
  private liveHit(p: Pt): { item: PlacedItem; def: ItemDef } | null {
    const canSwitch = this.hooks.editable();
    const item = this.hitItem(p, (d) => !!d.seat || !!d.bed || (canSwitch && hasSwitch(d)));
    return item ? { item, def: CATALOG[item.kind] } : null;
  }

  private onUp = (e: PointerEvent) => {
    const p = this.toLogical(e);
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    if (this.editMode && this.hooks.editable()) {
      if (this.placing) {
        const g = this.aimNew(p);
        if (g.ok) {
          const item: PlacedItem = { ...g.item, id: newId() };
          this.commit([...this.room.items, item]);
          this.placing = null;
          this.ghost = null;
          this.select(item.id);
          this.hooks.placingDone();
        } else this.ghost = g;
        return;
      }
      const g = this.ghost;
      if (drag.type === 'item' && drag.moved && g?.ok && g.movingId) {
        const item = this.room.items.find((i) => i.id === g.movingId);
        if (item) {
          const dx = g.item.x - item.x;
          const dy = g.item.y - item.y;
          const carried = new Set(this.topsOn(item).map((i) => i.id));
          this.commit(this.room.items.map((i) => (i.id === item.id || carried.has(i.id) ? { ...i, x: i.x + dx, y: i.y + dy } : i)));
        }
      }
      this.ghost = null;
      return;
    }
    // living in the room
    const n = this.self.net;
    if (drag.type === 'avatar') {
      this.mine();
      if (!drag.moved) {
        // a tap on yourself: get up, or sit down right here
        if (n.pose !== 'stand' && n.pose !== 'walk') this.standUp();
        else if (!this.target) {
          n.pose = 'floorsit';
          n.dir = this.room.place === 'cinema' ? 'N' : 'S';
          this.resolveStatus();
          this.emitSelf(true);
        }
        return;
      }
      const hit = this.hitItem(p, (d) => !!d.seat || !!d.bed);
      if (hit) {
        const idx = this.slotAt(hit, p);
        if (!this.seatTaken(hit.id, idx)) {
          this.applyUse(hit, idx);
          return;
        }
      }
      const spot = this.freeSpot(p.x, p.y + 40);
      n.x = this.self.rx = spot.x;
      n.y = this.self.ry = spot.y;
      n.pose = 'stand';
      n.item = undefined;
      n.seat = undefined;
      n.sat = undefined;
      this.resolveStatus();
      this.target = null;
      this.after = null;
      this.emitSelf(true);
      return;
    }
    if (drag.moved) return;
    const other = this.hooks.person ? this.hitOther(p) : null;
    if (other) {
      this.hooks.person!(other.id, e.clientX, e.clientY);
      return;
    }
    if (this.gift && Math.abs(p.x - this.gift.x) < 26 && p.y > this.gift.y - 40 && p.y < this.gift.y + 8) {
      this.openGift();
      return;
    }
    if (this.room.place === 'cinema' && Math.abs(p.x - DISCO.x) < DISCO.r + 10 && p.y < DISCO.y + DISCO.r + 10) {
      this.hooks.disco?.();
      return;
    }
    if (this.hooks.arcade && this.hitItem(p)?.kind === 'arcade') {
      this.hooks.arcade();
      return;
    }
    const cat = this.hitPet(p);
    if (cat) {
      this.petCat(cat);
      return;
    }
    const hit = this.liveHit(p);
    if (hit) {
      if (hit.def.seat || hit.def.bed) {
        this.mine();
        this.goUse(hit.item, this.slotAt(hit.item, p));
        return;
      }
      this.commit(this.room.items.map((i) => (i.id === hit.item.id ? { ...i, on: !(i.on ?? !!hit.def.light) } : i)));
      return;
    }
    this.mine();
    this.walkTo({ x: p.x, y: p.y < FLOOR_Y ? n.y : p.y });
  };

  private onCancel = () => {
    this.drag = null;
    if (!this.placing) this.ghost = null;
  };

  private onLeave = () => {
    if (this.placing && !this.drag) this.ghost = null;
  };

  private onKey = (e: KeyboardEvent) => {
    if (!this.editMode) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') this.rotateSelection();
    else if (e.key === 'Delete' || e.key === 'Backspace') this.removeSelection();
    else if (e.key === 'Escape') {
      if (this.placing) {
        this.startPlacing(null);
        this.hooks.placingDone();
      } else if (this.selectedId) this.select(null);
      else this.hooks.editDone?.();
    }
  };

  // ---------------------------------------------------------------- simulation

  private ensureChar(id: string) {
    if (this.chars.has(id)) return;
    loadChar(id)
      .then((img) => this.chars.set(id, img))
      .catch(() => undefined);
  }

  private dragging(a: Actor) {
    return a === this.self && this.drag?.type === 'avatar' && this.drag.moved;
  }

  private update(dt: number) {
    const n = this.self.net;
    if (this.dragging(this.self)) {
      this.self.rx = clamp(this.drag!.px, 16, ROOM_W - 16);
      this.self.ry = clamp(this.drag!.py + 44, 110, ROOM_H - 4);
      this.self.moving = false;
    } else if (this.target) {
      // towards the next corner of the way round the furniture, or straight to the place itself
      const via = this.path[0] ?? this.target;
      const dx = via.x - n.x;
      const dy = via.y - n.y;
      const dist = Math.hypot(dx, dy);
      let left = dist;
      for (let i = 0; i < this.path.length; i++) {
        const to = this.path[i + 1] ?? this.target;
        left += Math.hypot(to.x - this.path[i].x, to.y - this.path[i].y);
      }
      // it sets off gently and slows down over the last steps
      this.pace = Math.min(WALK_SPEED, 45 + left * 5, this.pace + 900 * dt);
      const step = this.pace * dt;
      n.pose = 'walk';
      if (Math.abs(dx) >= Math.abs(dy) * 0.7) n.dir = dx > 0 ? 'E' : 'W';
      else if (dist > 0.01) n.dir = dy > 0 ? 'S' : 'N';
      if (dist <= step && this.path.length) {
        n.x = via.x;
        n.y = via.y;
        this.path.shift();
      } else if (dist <= step) {
        n.x = this.target.x;
        n.y = this.target.y;
        this.target = null;
        n.pose = 'stand';
        const then = this.after;
        this.after = null;
        if (then) then();
        this.emitSelf(true);
      } else {
        n.x += (dx / dist) * step;
        n.y += (dy / dist) * step;
      }
      this.self.rx = n.x;
      this.self.ry = n.y;
      this.self.moving = n.pose === 'walk';
      this.self.walkT += dt;
      this.emitSelf();
    } else {
      this.pace = 0;
      this.self.rx = n.x;
      this.self.ry = n.y;
      this.self.moving = false;
      if (n.pose === 'walk') n.pose = 'stand';
    }
    // two took the same seat at the same moment: the one who sat down later gets up again
    if (n.item && (n.pose === 'sit' || n.pose === 'sleep')) {
      const mine = n.sat ?? 0;
      for (const a of this.remotes.values()) {
        if (a.net.item !== n.item || (a.net.seat ?? 0) !== (n.seat ?? 0) || (a.net.pose !== 'sit' && a.net.pose !== 'sleep')) continue;
        const theirs = a.net.sat ?? 0;
        if (theirs < mine || (theirs === mine && a.net.nick < n.nick)) {
          this.asOwn(() => this.standUp());
          break;
        }
      }
    }
    // other people: ease to their reported position
    for (const a of this.remotes.values()) {
      const dx = a.net.x - a.rx;
      const dy = a.net.y - a.ry;
      const dist = Math.hypot(dx, dy);
      if (dist > 420 || a.net.pose === 'sit' || a.net.pose === 'sleep' || a.net.pose === 'floorsit') {
        a.rx = a.net.x;
        a.ry = a.net.y;
        a.moving = false;
      } else if (dist > 0.5) {
        // while they walk, stay about 30 units (0.2 s) behind the last word from them: slower when close to it,
        // faster when far, so a late message slows the walk instead of stopping it; once they stand, ease into the spot
        const pace = a.net.pose === 'walk' ? WALK_SPEED * clamp(0.25 + dist / 40, 0.25, 1.7) : Math.min(WALK_SPEED * 1.15, 45 + dist * 6);
        const step = Math.min(dist, pace * dt);
        a.rx += (dx / dist) * step;
        a.ry += (dy / dist) * step;
        a.moving = true;
        a.walkT += dt;
      } else {
        a.moving = a.net.pose === 'walk';
        if (a.moving) a.walkT += dt;
      }
    }
    this.updatePets(dt);
    this.autoTick();
    this.danceStep();
    // the weather: the old kind fades out, then the new one fades in; snow settles and melts slowly
    const want = this.weatherWanted();
    if (want === this.wx.kind) this.wx.amount = Math.min(1, this.wx.amount + dt / 6);
    else if (this.wx.kind !== 'clear' && this.wx.amount > 0) this.wx.amount = Math.max(0, this.wx.amount - dt / 4);
    else this.wx = { kind: want, amount: 0 };
    this.snowPile = clamp(this.snowPile + (this.wx.kind === 'snow' ? (this.wx.amount * dt) / 120 : -dt / 300), 0, 1);
    this.fxT += dt;
    if (this.fxT > 0.14) {
      this.fxT = 0;
      if (this.water && this.time < this.water.until) this.particles.push({ kind: 'drop', x: this.water.x + (Math.random() - 0.5) * 18, y: this.water.y - 18, age: 0, life: 0.42, seed: 0 });
      else this.water = null;
      // a game at the desk: little sparks jump off the screen now and then
      if (n.status === 'play' && Math.random() < 0.3) {
        const h = this.headOf(this.self);
        const ahead = n.dir === 'E' ? 30 : n.dir === 'W' ? -30 : 0;
        this.particles.push({ kind: 'spark', x: h.x + ahead + (Math.random() - 0.5) * 16, y: h.y + 36, age: 0, life: 0.9, seed: Math.floor(Math.random() * 7) });
      }
    }
    // particles
    this.spawnT += dt;
    if (this.spawnT > 0.55) {
      this.spawnT = 0;
      for (const item of this.room.items) {
        if (item.kind !== 'cup') continue;
        const b = this.boxes.get(item.id);
        if (b) this.particles.push({ kind: 'steam', x: b.x + 6 + Math.random() * 6, y: b.y - 2, age: 0, life: 1.6, seed: Math.random() * 6 });
      }
      for (const a of [this.self, ...this.remotes.values()])
        if (a.net.pose === 'sleep' && Math.random() < 0.6) {
          const h = this.headOf(a);
          this.particles.push({ kind: 'z', x: h.x + 16, y: h.y + 6, age: 0, life: 2.2, seed: Math.random() * 6 });
        }
      for (const c of this.pets.values())
        if (c.state === 'lie' && Math.random() < 0.3) this.particles.push({ kind: 'z', x: c.x + (c.dir === 'W' ? -16 : 12), y: c.y - 40, age: 0, life: 2, seed: Math.random() * 6 });
    }
    for (const p of this.particles) p.age += dt;
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  /** Keep one moving cat for each cat of the room. */
  private updatePets(dt: number) {
    const want = this.room.pets ?? [];
    for (const id of [...this.pets.keys()]) if (!want.some((p) => p.id === id)) this.pets.delete(id);
    want.forEach((p, i) => {
      let c = this.pets.get(p.id);
      if (!c) {
        // a new cat sits down somewhere along the front of the room, away from the others
        const x = clamp(ROOM_W * (0.62 + 0.13 * i * (i % 2 ? -1 : 1)), WALK.x0 + 30, WALK.x1 - 30);
        const y = 430 - (i % 2) * 24;
        c = { x, y, dir: i % 2 ? 'E' : 'W', state: 'sit', tx: x, ty: y, until: this.time + 4 + i * 3, look: 0 };
        this.pets.set(p.id, c);
      }
      this.updatePet(p.id, c, dt);
    });
  }

  private updatePet(id: string, pet: PetState, dt: number) {
    if (pet.state === 'walk') {
      const dx = pet.tx - pet.x;
      const dy = pet.ty - pet.y;
      const dist = Math.hypot(dx, dy);
      const step = 70 * dt;
      if (Math.abs(dx) > 1) pet.dir = dx > 0 ? 'E' : 'W';
      if (dist <= step) {
        pet.x = pet.tx;
        pet.y = pet.ty;
        if (pet.visit !== undefined) {
          this.catArrived(id, pet);
          return;
        }
        pet.state = Math.random() < 0.5 ? 'lie' : 'sit';
        pet.until = this.time + 8 + Math.random() * 16;
      } else {
        pet.x += (dx / dist) * step;
        pet.y += (dy / dist) * step;
      }
    } else if (this.time > pet.until) {
      if (Math.random() < 0.65) {
        // cats cross the room in long, flat lines
        pet.tx = WALK.x0 + 30 + Math.random() * (WALK.x1 - WALK.x0 - 60);
        pet.ty = clamp(pet.y + (Math.random() - 0.5) * 70, WALK.y0 + 14, WALK.y1);
        pet.state = 'walk';
        return;
      }
      pet.state = pet.state === 'lie' ? 'sit' : 'lie';
      pet.until = this.time + 8 + Math.random() * 16;
    }
  }

  // ---------------------------------------------------------------- drawing

  private frame = (ts: number) => {
    if (this.dead) return;
    const dt = Math.min(0.05, (ts - this.last) / 1000 || 0);
    this.last = ts;
    this.time += dt;
    this.syncRoom();
    this.update(dt);
    if (this.intro >= 0 && sheetsReady() && (this.intro += dt) > INTRO_WALL + (this.introOrder.size + 1) * this.introGap + INTRO_FALL + INTRO_HOP) this.intro = -1;
    if (sheetsReady()) this.draw();
    this.bubbleT += dt;
    if (this.bubbleT > 0.05) {
      this.bubbleT = 0;
      this.layoutBubbles();
    }
    // every frame, so they keep up with a room that scrolls under them
    if (this.moments.length) this.placeMoments();
    this.raf = requestAnimationFrame(this.frame);
  };

  /** Paints an item's sprite (or rug) into its box. */
  private drawItem(ctx: CanvasRenderingContext2D, item: PlacedItem, b: Box, lit: boolean) {
    const def = CATALOG[item.kind];
    if (def.rug) {
      ctx.drawImage(rugCanvas(def.rug.w, def.rug.h, def.rug.shape, fabricOf(def, item) ?? 'lavender', def.rug.pattern), b.x, b.y, b.w, b.h);
      return;
    }
    const on = item.on ?? !!def.light;
    if (def.garland) {
      ctx.drawImage(garlandCanvas(def.garland.w, def.garland.colors, on), b.x, b.y, b.w, b.h);
      return;
    }
    const img = spriteCanvas(spriteOf(def, item, def.onOff ? lit : false), { wood: woodOf(def, item), fabric: fabricOf(def, item), off: !!def.light && !on });
    if (!img) return;
    if (item.flip) {
      ctx.save();
      ctx.translate(b.x + b.w, b.y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, b.w, b.h);
      ctx.restore();
    } else ctx.drawImage(img, b.x, b.y, b.w, b.h);
    if (def.screen && lit) {
      const s = ATLAS[spriteOf(def, item)];
      const [sx, sy, sw, sh] = def.screen;
      const x = b.x + (item.flip ? s.w - sx - sw : sx) * s.k;
      const y = b.y + sy * s.k;
      ctx.fillStyle = '#bfe3ff';
      ctx.fillRect(x, y, sw * s.k, sh * s.k);
      ctx.fillStyle = '#e9f6ff';
      ctx.fillRect(x + s.k, y + s.k, sw * s.k - 2 * s.k, s.k);
      ctx.fillStyle = '#8fc4f0';
      ctx.fillRect(x + s.k, y + 3 * s.k, Math.round(sw * 0.55) * s.k, s.k);
      if (sh > 6) ctx.fillRect(x + s.k, y + 5 * s.k, Math.round(sw * 0.35) * s.k, s.k);
    }
  }

  /** Where a lamp's light comes from. */
  private bulbOf(item: PlacedItem, b: Box): Pt {
    const def = CATALOG[item.kind];
    const s = ATLAS[spriteOf(def, item)];
    const [gx, gy] = def.light?.at ?? s.glow ?? [s.w / 2, 4];
    return { x: b.x + (item.flip ? s.w - gx : gx) * s.k, y: b.y + gy * s.k };
  }

  private draw() {
    const ctx = this.ctx;
    const r = this.room;
    // the lights are low in the cinema, whatever the hour
    const hour = hourFor(r.place === 'cinema' ? 'evening' : this.lightMode);
    // under a grey sky the room is a little dimmer and cooler, so the lamps glow warmer
    const clearAmbient = keyed(AMBIENT, hour, mixRGB);
    const ambient = mixRGB(clearAmbient, [clearAmbient[0] * 0.8, clearAmbient[1] * 0.83, clearAmbient[2] * 0.9], this.overcast());
    const dark = 1 - (ambient[0] * 0.3 + ambient[1] * 0.5 + ambient[2] * 0.2) / 255;
    ctx.imageSmoothingEnabled = false;

    // walls, floor and window frame change rarely: keep them painted (a place's sign waits for its font)
    const shellKey = `${r.wall}|${r.wallStyle}|${r.floor}|${r.window}` + (r.place ? `|${r.place}|${getLang()}|${pixelFontReady()}` : '');
    if (shellKey !== this.shellKey) {
      const s = this.shell.getContext('2d')!;
      s.clearRect(0, 0, ROOM_W, ROOM_H);
      paintWall(s, r);
      paintPlace(s, r, getLang());
      paintFloor(s, r);
      cutGlass(s);
      paintWindowFrame(s, r);
      this.shellKey = shellKey;
    }
    if (r.curtains !== this.drapesKey) {
      const s = this.drapes.getContext('2d')!;
      s.clearRect(0, 0, ROOM_W, ROOM_H);
      paintCurtains(s, r);
      this.drapesKey = r.curtains;
    }
    ctx.clearRect(0, 0, ROOM_W, ROOM_H);
    // a place puts itself together: the wall slides down from above, then the things fall in one by one
    const wallY = this.intro >= 0 && this.intro < INTRO_WALL ? -ROOM_H * (1 - this.intro / INTRO_WALL) ** 3 : 0;
    ctx.drawImage(this.shell, 0, wallY);

    // who is studying at which screen
    const actors = [this.self, ...this.remotes.values()];
    const lit = new Set<string>();
    for (const a of actors) {
      if (a.net.pose !== 'sit' || a.net.status !== 'study' || !a.net.item) continue;
      const seat = r.items.find((i) => i.id === a.net.item);
      const desk = seat ? this.deskFor(seat, a.net.seat ?? 0) : null;
      if (desk) for (const t of this.topsOn(desk)) if (CATALOG[t.kind].onOff || CATALOG[t.kind].screen) lit.add(t.id);
    }
    const isLit = (item: PlacedItem) => {
      const def = CATALOG[item.kind];
      return def.onOff || def.screen ? (item.on ?? false) || lit.has(item.id) : false;
    };
    const moving = this.ghost?.movingId;
    const carried = new Set<string>();
    if (moving) {
      carried.add(moving);
      const host = r.items.find((i) => i.id === moving);
      if (host) for (const t of this.topsOn(host)) carried.add(t.id);
    }
    const paint = (item: PlacedItem) => {
      const b = this.boxes.get(item.id);
      if (!b) return;
      const up = this.drop(item);
      if (up === null) return;
      if (carried.has(item.id)) ctx.globalAlpha = 0.3;
      this.drawItem(ctx, item, up ? { ...b, y: b.y + up } : b, isLit(item));
      ctx.globalAlpha = 1;
    };

    // on the wall, the curtains, on the sill, from the ceiling
    const layerOf = (i: PlacedItem) => CATALOG[i.kind]?.layer;
    for (const item of r.items) if (layerOf(item) === 'wall' && CATALOG[item.kind].toFloor) paint(item);
    for (const item of r.items) if (layerOf(item) === 'wall' && !CATALOG[item.kind].toFloor) paint(item);
    // curtains hang behind whatever stands on the sill, so the plants stay in sight
    if (r.curtains !== 'none') ctx.drawImage(this.drapes, 0, wallY);
    for (const item of r.items) if (this.support.get(item.id)?.sill) paint(item);
    for (const item of r.items) if (layerOf(item) === 'ceil') paint(item);
    if (r.place === 'cinema') this.drawDisco(ctx);
    for (const item of r.items) if (layerOf(item) === 'rug') paint(item);

    // a soft shadow on the floor under everything that stands there
    ctx.fillStyle = 'rgba(46,30,52,0.2)';
    for (const item of r.items) {
      const l = layerOf(item);
      const sup = this.support.get(item.id);
      if (carried.has(item.id) || !(l === 'floor' || (l === 'top' && sup?.floor)) || this.drop(item) !== 0) continue;
      const b = this.boxes.get(item.id);
      if (!b) continue;
      ctx.beginPath();
      ctx.ellipse(b.x + b.w / 2, item.y - 2, b.w * 0.46, clamp(b.w * 0.05, 4, 8), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // everything that stands on the floor, far to near
    const list: Drawable[] = [];
    for (const item of r.items) {
      const l = layerOf(item);
      if ((l !== 'floor' && l !== 'top') || this.support.get(item.id)?.sill) continue;
      list.push({ key: this.keyOf(item), item });
    }
    for (const a of actors) {
      let key = a.ry + 0.2;
      const seat = a.net.item ? r.items.find((i) => i.id === a.net.item) : undefined;
      // on a chair turned away the back of the chair is in front of the sitter
      if (seat && a.net.pose !== 'stand' && a.net.pose !== 'walk') key = seat.y + (a.net.dir === 'N' && BACKED.has(seat.kind) ? -0.5 : 0.5);
      if (this.dragging(a)) key = 1e6;
      list.push({ key, actor: a });
    }
    for (const [id, c] of this.pets) list.push({ key: c.y + 0.15, pet: id });
    if (this.gift) list.push({ key: this.gift.y, parcel: true });
    list.sort((a, b) => a.key - b.key);
    for (const d of list) {
      if (d.parcel) this.drawGift(ctx);
      else if (d.item) paint(d.item);
      else if (d.actor) this.drawActor(ctx, d.actor);
      else if (d.pet) this.drawPet(ctx, d.pet);
    }

    // light: the room is multiplied by the colour of the hour, lamps paint warm pools into it
    const L = this.lctx;
    L.globalCompositeOperation = 'source-over';
    L.fillStyle = css(ambient);
    L.fillRect(0, 0, ROOM_W, ROOM_H);
    /**
     * Light sources: where, how far the light reaches, how strong (0…1), for small coloured bulbs their
     * colour, and for lamps the floor line under them (the light pools there).
     */
    const bulbs: { p: Pt; r: number; a: number; c?: string; fy?: number }[] = [];
    for (const item of r.items) {
      const def = CATALOG[item.kind];
      const b = this.boxes.get(item.id);
      if (!def?.light || !b || !(item.on ?? true) || carried.has(item.id) || this.drop(item) !== 0) continue;
      if (def.garland) {
        for (const g of garlandBulbs(def.garland.w, def.garland.colors)) bulbs.push({ p: { x: b.x + g.x, y: b.y + g.y }, r: def.light.r, a: 0.34, c: g.c });
        continue;
      }
      const sup = this.support.get(item.id);
      const fy =
        def.layer === 'ceil' ? FLOOR_Y + 26
        : def.layer === 'wall' ? FLOOR_Y + 14
        : sup?.sill ? FLOOR_Y + 8
        : sup?.host ? sup.host.y
        : item.y;
      bulbs.push({ p: this.bulbOf(item, b), r: def.light.r, a: 1, fy });
    }
    const strength = lerp(0.1, 1, clamp(dark / 0.55, 0, 1));
    for (const { p, r: rad, a } of bulbs) {
      const s = strength * a;
      const g = L.createRadialGradient(p.x, p.y, 3, p.x, p.y, rad);
      g.addColorStop(0, `rgba(255,224,170,${0.98 * s})`);
      g.addColorStop(0.3, `rgba(255,198,128,${0.7 * s})`);
      g.addColorStop(0.65, `rgba(255,170,104,${0.28 * s})`);
      g.addColorStop(1, 'rgba(255,160,96,0)');
      L.fillStyle = g;
      L.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2);
    }
    // each lamp leaves a flat warm oval on the floor under it
    L.save();
    L.beginPath();
    L.rect(0, FLOOR_Y, ROOM_W, ROOM_H - FLOOR_Y);
    L.clip();
    for (const { p, r: rad, a, fy } of bulbs) {
      if (fy === undefined) continue;
      const s = strength * a;
      const R = rad * 0.8;
      L.save();
      L.translate(p.x, fy + 4);
      L.scale(1, 0.3);
      const g = L.createRadialGradient(0, 0, 4, 0, 0, R);
      g.addColorStop(0, `rgba(255,212,150,${0.6 * s})`);
      g.addColorStop(0.55, `rgba(255,190,120,${0.28 * s})`);
      g.addColorStop(1, 'rgba(255,180,110,0)');
      L.fillStyle = g;
      L.fillRect(-R, -R, R * 2, R * 2);
      L.restore();
    }
    L.restore();
    for (const item of r.items) {
      if (!isLit(item)) continue;
      const b = this.boxes.get(item.id);
      if (!b) continue;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const g = L.createRadialGradient(cx, cy, 2, cx, cy, 70);
      g.addColorStop(0, `rgba(190,224,255,${0.75 * strength})`);
      g.addColorStop(1, 'rgba(160,205,255,0)');
      L.fillStyle = g;
      L.fillRect(cx - 70, cy - 70, 140, 140);
    }
    // a little of the sky falls onto the floor under the window
    const day = keyed(DAYLIGHT, hour, lerp);
    this.dayNow = day;
    {
      const px = WIN.x + WIN.w / 2;
      const py = FLOOR_Y + 40;
      L.save();
      L.translate(px, py);
      L.scale(1, 0.32);
      const g = L.createRadialGradient(0, 0, 10, 0, 0, WIN.w * 0.62);
      const c: RGB = day > 0.5 ? [255, 250, 232] : [150, 176, 255];
      g.addColorStop(0, css(c, day > 0.5 ? 0.0 : 0.3 * dark + 0.05));
      g.addColorStop(1, css(c, 0));
      L.fillStyle = g;
      L.fillRect(-WIN.w, -WIN.w, WIN.w * 2, WIN.w * 2);
      L.restore();
    }
    this.mctx.globalCompositeOperation = 'copy';
    this.mctx.drawImage(this.scene, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.light, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(this.mask, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    // the finished picture: the view outside, the room over it, glow, sparks, editing marks
    const o = this.octx;
    o.imageSmoothingEnabled = false;
    o.globalCompositeOperation = 'source-over';
    // never paint over the last frame: whatever is missing must not leave trails
    o.clearRect(0, 0, ROOM_W, ROOM_H);
    this.drawView(o, hour, day);
    o.drawImage(this.scene, 0, 0);
    o.globalCompositeOperation = 'lighter';
    // on a clear day the sun comes in through the window and lies on the floor in a slanted patch
    const sun = clamp((day - 0.6) / 0.4, 0, 1) * (1 - keyed(DUSK, hour, lerp)) * (1 - this.overcast());
    if (sun > 0) {
      const x0 = WIN.x + 18;
      const x1 = WIN.x + WIN.w - 18;
      for (const [grow, alpha] of [[0, 0.035], [14, 0.03], [28, 0.025]] as const) {
        o.fillStyle = `rgba(255,214,150,${alpha * sun})`;
        o.beginPath();
        o.moveTo(x0 + grow, FLOOR_Y + 2);
        o.lineTo(x1 - grow, FLOOR_Y + 2);
        o.lineTo(x1 + 110 - grow, ROOM_H - 30);
        o.lineTo(x0 + 110 + grow, ROOM_H - 30);
        o.closePath();
        o.fill();
      }
    }
    for (const { p, r: rad, a, c } of bulbs) {
      const g = o.createRadialGradient(p.x, p.y, 1, p.x, p.y, c ? rad * 0.38 : rad * 0.5);
      if (c) {
        // a small bulb of a string: a tight halo, amber for the warm ones, else its own colour
        const [cr, cg, cb] = c === GARLAND_WARM ? [255, 156, 60] : hexRGB(c);
        g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.36 * strength + 0.04) * a * 2})`);
        g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      } else {
        g.addColorStop(0, `rgba(255,196,120,${0.3 * strength + 0.04})`);
        g.addColorStop(1, 'rgba(255,170,90,0)');
      }
      o.fillStyle = g;
      o.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2);
    }
    if (this.disco && r.place === 'cinema' && this.intro < 0) {
      // the ball turns: spots of colour run over the walls and the floor
      for (let i = 0; i < 18; i++) {
        const a = this.time * 0.7 + (i * Math.PI * 2) / 18;
        const front = Math.cos(a);
        if (front <= 0) continue;
        const x = ROOM_W / 2 + Math.sin(a) * 520;
        const y = [96, 214, 404][i % 3] + Math.sin(i * 1.7) * 34;
        const g = o.createRadialGradient(x, y, 1, x, y, 22);
        g.addColorStop(0, `rgba(${DISCO_COLOURS[i % DISCO_COLOURS.length]},${0.55 * front})`);
        g.addColorStop(1, `rgba(${DISCO_COLOURS[i % DISCO_COLOURS.length]},0)`);
        o.fillStyle = g;
        o.fillRect(x - 22, y - 22, 44, 44);
      }
    }
    o.globalCompositeOperation = 'source-over';
    this.drawParticles(o);
    if (this.editMode) this.drawEdit(o);

    this.vctx.imageSmoothingEnabled = false;
    this.vctx.drawImage(this.out, 0, 0, this.view.width, this.view.height);
  }

  /** The cinema's disco ball on its cord: mirror tiles, which glitter and turn when it is on. */
  private drawDisco(ctx: CanvasRenderingContext2D) {
    const up = this.intro < 0 ? 0 : this.fall(this.intro - INTRO_WALL - this.introOrder.size * this.introGap);
    if (up === null) return;
    const turn = this.disco ? Math.floor(this.time * 6) : 0;
    const R = DISCO.r / U;
    ctx.fillStyle = '#2b2440';
    ctx.fillRect(DISCO.x - 1, up, 3, DISCO.y - DISCO.r);
    for (let ty = -R; ty <= R; ty++)
      for (let tx = -R; tx <= R; tx++) {
        const d = tx * tx + ty * ty;
        if (d > R * R + 1) continue;
        const glint = this.disco && (tx * 7 + ty * 13 + turn * 3 + 400) % 9 === 0;
        ctx.fillStyle = glint ? `rgb(${DISCO_COLOURS[(tx + ty + turn + 40) % DISCO_COLOURS.length]})` : d > R * R - 6 ? '#6b7391' : (tx + ty + turn + 40) % 2 ? '#cfd6e6' : '#9aa3bd';
        ctx.fillRect(DISCO.x + tx * U - 1, DISCO.y + ty * U - 1 + up, U, U);
      }
  }

  /** The parcel by the door: it falls in, then hops now and then so that it is noticed. */
  private drawGift(ctx: CanvasRenderingContext2D) {
    const g = this.gift!;
    const age = this.time - g.born;
    const hop = age % 3.2;
    const up = this.fall(age) ?? 0;
    const y = g.y + up - (age > 1 && hop < 0.3 ? 8 * Math.sin((Math.PI * hop) / 0.3) : 0);
    ctx.fillStyle = 'rgba(46,30,52,0.2)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y - 1, 17, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    const box = (c: string, x: number, top: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(g.x + x * U, y + top * U, w * U, h * U);
    };
    box('#b98350', -5, -8, 10, 8);
    box('#9a6a3c', -5, -2, 10, 2);
    box('#d6a46b', -6, -10, 12, 3);
    box('#e0506e', -1, -10, 2, 10);
    box('#e0506e', -6, -9, 12, 1);
    // a bow on top
    box('#f27a93', -3, -12, 2, 2);
    box('#f27a93', 1, -12, 2, 2);
    box('#e0506e', -1, -11, 2, 1);
  }

  /** The city outside: night and day pictures cross-fade with the hour; rain is drawn over them. */
  private drawView(ctx: CanvasRenderingContext2D, hour: number, day: number) {
    const { x, y, w, h } = WIN;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = '#16204a';
    ctx.fillRect(x, y, w, h);
    const id = viewOf(this.room.view);
    const v = this.viewPics(id);
    const timeless = !!VIEW[id]?.timeless;
    if (timeless) day = 1;
    const nightSky = v['night-sky'] ?? v['dark-sky'];
    const nightLand = v['night-land'] ?? v['dark-land'];
    if (nightSky && day < 1) ctx.drawImage(nightSky, x, y, w, h);
    if (v.sky && day > 0) {
      ctx.globalAlpha = day;
      ctx.drawImage(v.sky, x, y, w, h);
      ctx.globalAlpha = 1;
    }
    if (this.overcast() < 0.3 && day < 0.2 && !timeless) {
      // a few stars twinkle (behind whatever stands in front of the sky)
      for (let i = 0; i < 14; i++) {
        const tw = 0.5 + 0.5 * Math.sin(this.time * 1.4 + i * 1.9);
        ctx.fillStyle = `rgba(255,250,224,${(1 - day * 5) * tw * 0.9})`;
        ctx.fillRect(x + ((i * 139) % (w - 8)) + 4, y + ((i * 47) % 70) + 4, 2, 2);
      }
    }
    const dusk = timeless ? 0 : keyed(DUSK, hour, lerp);
    if (dusk > 0) {
      // sunset: violet high up, pink and gold towards the horizon
      const g = ctx.createLinearGradient(0, y, 0, y + h * 0.78);
      g.addColorStop(0, `rgba(120,92,176,${0.35 * dusk})`);
      g.addColorStop(0.35, `rgba(226,128,150,${0.62 * dusk})`);
      g.addColorStop(0.7, `rgba(255,164,112,${0.86 * dusk})`);
      g.addColorStop(1, `rgba(255,206,128,${0.95 * dusk})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    }
    const landDay = clamp((day - 0.4) / 0.2, 0, 1);
    if (nightLand && landDay < 1) {
      ctx.globalAlpha = 1 - landDay;
      ctx.drawImage(nightLand, x, y, w, h);
    }
    if (v.land && landDay > 0) {
      ctx.globalAlpha = landDay;
      ctx.drawImage(v.land, x, y, w, h);
    }
    ctx.globalAlpha = 1;
    this.drawWeather(ctx, day);
    if (this.plane) this.drawPlane(ctx);
    ctx.restore();
  }

  /** Rain or snow over the view (three depths), drops running down the glass, frost, snow on the ledge outside. */
  private drawWeather(ctx: CanvasRenderingContext2D, day: number) {
    const { x, y, w, h } = WIN;
    const t = this.time;
    const a = this.overcast();
    if (this.snowPile > 0.01) {
      // a little drift along the bottom of the lower panes, lumpy on top
      const top = mixRGB([96, 106, 150], [250, 251, 255], day);
      const low = mixRGB([74, 82, 124], [214, 224, 244], day);
      for (const [px, py, pw, ph] of PANES.slice(3))
        for (let sx = px; sx < px + pw; sx += 3) {
          const i = sx / 3;
          const bump = Math.sin(i * 0.9) + Math.sin(i * 0.37 + 1.3);
          const hh = Math.max(0, Math.round(this.snowPile * (5 + bump))) * 3;
          if (!hh) continue;
          ctx.fillStyle = css(top);
          ctx.fillRect(sx, py + ph - hh, 3, hh);
          ctx.fillStyle = css(low);
          ctx.fillRect(sx, py + ph - Math.min(hh, 3), 3, Math.min(hh, 3));
        }
    }
    if (a <= 0) return;
    if (this.wx.kind === 'rain') {
      ctx.fillStyle = day > 0.5 ? `rgba(112,126,152,${0.4 * a})` : `rgba(18,24,52,${0.32 * a})`;
      ctx.fillRect(x, y, w, h);
      const [r, g, b] = day > 0.5 ? [228, 238, 252] : [170, 196, 246];
      for (let i = 0, n = Math.round(96 * a); i < n; i++) {
        const layer = i % 3; // far, middle, near
        const speed = [420, 560, 720][layer] + (i % 5) * 24;
        const len = [9, 15, 21][layer];
        const span = h + len + 24;
        const travel = t * speed + i * 137.7;
        const fall = travel % span;
        const lap = Math.floor(travel / span);
        const rx = x - 24 + ((i * 71 + lap * 53) % (w + 48)) - fall * 0.16;
        ctx.fillStyle = `rgba(${r},${g},${b},${[0.35, 0.55, 0.75][layer]})`;
        ctx.fillRect(Math.round(rx), Math.round(y + fall - len), layer === 2 ? 3 : 2, len);
      }
      // drops on the glass slide down slowly, leaving a faint trail
      for (let i = 0; i < PANES.length * 3; i++) {
        const [px, py, pw, ph] = PANES[Math.floor(i / 3)];
        const pos = (t * (12 + ((i * 7) % 11)) + i * 53.1) % (ph + 36);
        const dx = Math.round((px + 6 + ((i * 37) % Math.max(1, pw - 12))) / 3) * 3;
        const dy = Math.round((py + pos - 18) / 3) * 3;
        if (dy < py + 6 || dy > py + ph - 9) continue;
        ctx.fillStyle = `rgba(214,232,255,${0.22 * a})`;
        ctx.fillRect(dx, Math.max(py, dy - 15), 3, Math.min(15, dy - py));
        ctx.fillStyle = `rgba(226,240,255,${0.6 * a})`;
        ctx.fillRect(dx, dy, 3, 6);
      }
    } else if (this.wx.kind === 'snow') {
      ctx.fillStyle = day > 0.5 ? `rgba(232,236,248,${0.3 * a})` : `rgba(40,48,86,${0.26 * a})`;
      ctx.fillRect(x, y, w, h);
      const c = mixRGB([128, 140, 186], [252, 252, 255], day);
      for (let i = 0, n = Math.round(120 * a); i < n; i++) {
        const layer = i % 3;
        const speed = [22, 34, 52][layer] + (i % 7) * 3;
        const span = h + 24;
        const travel = t * speed + i * 97.3;
        const fall = travel % span;
        const lap = Math.floor(travel / span);
        const sway = Math.sin(t * (0.7 + layer * 0.3) + i * 1.7) * (5 + layer * 5);
        const fx = Math.round((x - 12 + ((i * 89 + lap * 41) % (w + 24)) + sway) / 3) * 3;
        const fy = Math.round((y + fall - 12) / 3) * 3;
        ctx.fillStyle = css(c, [0.55, 0.75, 0.95][layer]);
        if (layer === 2) {
          ctx.fillRect(fx - 3, fy, 9, 3);
          ctx.fillRect(fx, fy - 3, 3, 9);
        } else ctx.fillRect(fx, fy, 3, 3);
      }
      ctx.globalAlpha = 0.55 * a;
      ctx.drawImage(frostCanvas(), 0, 0);
      ctx.globalAlpha = 1;
    }
  }

  /** The little plane and its waving banner, drawn over the view (the window frame is painted over them). */
  private drawPlane(ctx: CanvasRenderingContext2D) {
    const p = this.plane!;
    const t = (this.time - p.t0) / p.dur;
    if (t >= 1) {
      this.plane = null;
      return;
    }
    const img = spriteCanvas('plane_sheet');
    if (!img) return;
    const S = 48; // the plane is drawn 48 units wide (3 units a pixel)
    const rope = 20;
    const bw = p.banner.width;
    const bh = p.banner.height;
    const travel = WIN.w + S + rope + bw + 8;
    const nose = Math.round(p.dir > 0 ? WIN.x - 2 + t * travel : WIN.x + WIN.w + 2 - t * travel);
    const y = Math.round(p.y + Math.sin(this.time * 2.2) * 2);
    const frame = PLANE_X[2 + (Math.floor(this.time * 14) % 4)];
    ctx.save();
    if (p.dir > 0) {
      ctx.translate(nose, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, frame, p.row * 16, 16, 16, 0, y - S / 2, S, S);
    } else ctx.drawImage(img, frame, p.row * 16, 16, 16, nose, y - S / 2, S, S);
    ctx.restore();
    const tail = p.dir > 0 ? nose - S + 4 : nose + S - 4;
    const front = p.dir > 0 ? tail - rope : tail + rope;
    ctx.fillStyle = '#4a3a44';
    ctx.fillRect(Math.min(tail, front), y + 2, rope, 2);
    const bx = p.dir > 0 ? front - bw : front;
    const by = y + 2 - Math.round(bh / 2);
    // the banner waves more the further it is from the rope
    for (let sx = 0; sx < bw; sx += 3) {
      const from = p.dir > 0 ? bw - sx : sx;
      const dy = Math.round(Math.sin(this.time * 6 - from * 0.05) * (0.5 + (2.5 * from) / bw));
      ctx.drawImage(p.banner, sx, 0, Math.min(3, bw - sx), bh, bx + sx, by + dy, Math.min(3, bw - sx), bh);
    }
  }

  /** The pictures of a window view, loading them the first time they are asked for. */
  private viewPics(id: string): ViewPics {
    let v = this.views.get(id);
    if (v) return v;
    const pics: ViewPics = {};
    this.views.set(id, pics);
    const parts = viewParts(id);
    for (const part of parts)
      loadImage(viewFile(id, part))
        .then((img) => {
          pics[part] = img;
          // no night pictures in the pack: the day ones, dimmed to a dark blue
          if (part === 'sky' && !parts.includes('night-sky')) pics['dark-sky'] = dimmed(img, false);
          if (part === 'land' && !parts.includes('night-land')) pics['dark-land'] = dimmed(img, true);
        })
        .catch(() => undefined);
    return pics;
  }

  private drawActor(ctx: CanvasRenderingContext2D, a: Actor) {
    const img = this.chars.get(a.net.avatar);
    if (!img) return;
    const n = a.net;
    const cx = Math.round(a.rx);
    const fy = Math.round(a.ry);
    const dragging = this.dragging(a);
    if (n.pose === 'sleep' && !dragging && this.drawSleeper(ctx, a, img)) return;
    let row: number;
    let col: number;
    let anchor = 62;
    let sway = 0;
    let lift = 0;
    const walking = dragging ? false : a.moving;
    if (dragging) {
      row = 12 + ROW.S;
      col = 1;
      anchor = 68;
    } else if (n.pose === 'sit') {
      row = 8 + ROW[n.dir];
      col = 2;
      anchor = 60;
    } else if (n.pose === 'floorsit') {
      row = 8 + ROW[n.dir];
      col = 0;
      anchor = 58;
    } else if (walking) {
      row = ROW[n.dir];
      col = 1 + (Math.floor(a.walkT * 10) % 8);
    } else if (n.dance && n.pose === 'stand') {
      const m = danceMove(n.dance, this.time);
      row = m.row;
      col = m.col;
      sway = m.dx;
      lift = m.dy;
    } else if (n.emote && Date.now() - n.emote < 1700) {
      row = 12 + ROW.S;
      col = Math.floor(this.time * 5) % 2 === 0 ? 2 : 1;
    } else {
      row = 4 + ROW[n.dir];
      col = Math.floor(this.time / 0.8) % 2;
    }
    if (n.pose === 'stand' || n.pose === 'walk' || n.pose === 'floorsit' || dragging) {
      ctx.fillStyle = 'rgba(40,24,50,0.2)';
      ctx.beginPath();
      ctx.ellipse(cx + sway, fy + (dragging ? 4 : 0), dragging ? 15 : 20 + lift / 3, dragging ? 5 : 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(img, col * 64, row * 64, 64, 64, cx + sway - 32 * C, fy + lift - anchor * C, 64 * C, 64 * C);
  }

  /** Somebody in bed. Returns false when the bed cannot be found (then the caller draws them standing). */
  private drawSleeper(ctx: CanvasRenderingContext2D, a: Actor, img: HTMLImageElement): boolean {
    const item = a.net.item ? this.room.items.find((i) => i.id === a.net.item) : undefined;
    const def = item && CATALOG[item.kind];
    const b = item && this.boxes.get(item.id);
    if (!item || !def?.bed || !b) return false;
    const s = ATLAS[spriteOf(def, item)];
    const at = (sx: number) => b.x + (item.flip ? s.w - sx : sx) * s.k;
    if (def.bed.face === 'front') {
      // head on the pillow, then the blanket is painted again over the rest
      const cx = Math.round(at(def.bed.slots[a.net.seat ?? 0] ?? def.bed.slots[0]));
      const line = b.y + def.bed.cover * s.k;
      ctx.drawImage(img, 0, (4 + ROW.S) * 64, 64, 44, cx - 32 * C, line + 4 - 35 * C, 64 * C, 44 * C);
      const bed = spriteCanvas(spriteOf(def, item), { wood: woodOf(def, item), fabric: fabricOf(def, item) });
      if (bed) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x, line, b.w, b.h - def.bed.cover * s.k);
        ctx.clip();
        this.drawItem(ctx, item, b, false);
        ctx.restore();
      }
      return true;
    }
    // seen from the side: head and shoulders of the figure that faces us, laid on its side so the face
    // shows on the pillow (frame row v goes along the bed, column u goes up); the body is under the
    // blanket, which is drawn again a little higher. A mirrored bed mirrors the whole figure.
    const { x: hx, rest, blanket } = def.bed;
    const k = s.k;
    const restY = Math.round(b.y + rest * k);
    const headX = Math.round(at(hx));
    const V0 = 12; // rows of the frame that are drawn: top of the hair … shoulders
    const V1 = 40;
    const U0 = 19; // the frame column that rests on the pillow
    const T = 15; // the frame row of the top of the hair
    ctx.save();
    if (item.flip) ctx.transform(0, -1, -1, 0, headX + T * C, restY + U0 * C);
    else ctx.transform(0, -1, 1, 0, headX - T * C, restY + U0 * C);
    ctx.drawImage(img, 0, (4 + ROW.S) * 64 + V0, 64, V1 - V0, 0, V0 * C, 64 * C, (V1 - V0) * C);
    ctx.restore();
    const bedImg = spriteCanvas(spriteOf(def, item), { wood: woodOf(def, item), fabric: fabricOf(def, item) });
    if (bedImg) {
      const [, x1, y0, y1] = blanket;
      const neck = hx + 14;
      const lift = 3;
      const w = x1 - neck + 1;
      const dx = item.flip ? b.x + (s.w - neck - w) * k : b.x + neck * k;
      ctx.save();
      if (item.flip) {
        ctx.translate(dx + w * k, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(bedImg, neck, y0, w, y1 - y0, 0, b.y + (y0 - lift) * k, w * k, (y1 - y0) * k);
      } else ctx.drawImage(bedImg, neck, y0, w, y1 - y0, dx, b.y + (y0 - lift) * k, w * k, (y1 - y0) * k);
      ctx.restore();
      // the fold of the blanket at the neck
      ctx.fillStyle = '#2b2233';
      ctx.fillRect(item.flip ? b.x + (s.w - neck - 1) * k : b.x + neck * k, b.y + (y0 - lift) * k, k, (lift + 1) * k);
    }
    return true;
  }

  /** Top of an avatar's head (name tags and z's go there). */
  private headOf(a: Actor): Pt {
    const n = a.net;
    if (n.pose === 'sleep' && !this.dragging(a)) {
      const item = n.item ? this.room.items.find((i) => i.id === n.item) : undefined;
      const def = item && CATALOG[item.kind];
      const b = item && this.boxes.get(item.id);
      if (item && def?.bed && b) {
        const s = ATLAS[spriteOf(def, item)];
        const at = (sx: number) => b.x + (item.flip ? s.w - sx : sx) * s.k;
        if (def.bed.face === 'front') return { x: at(def.bed.slots[n.seat ?? 0] ?? def.bed.slots[0]), y: b.y + def.bed.cover * s.k - 50 };
        return { x: at(def.bed.x + 6), y: b.y + def.bed.rest * s.k - 46 };
      }
    }
    const tall = this.dragging(a) ? 116 : n.pose === 'sit' ? 100 : n.pose === 'floorsit' ? 92 : 104;
    return { x: a.rx, y: a.ry - tall };
  }

  private drawPet(ctx: CanvasRenderingContext2D, id: string) {
    const sheet = ATLAS.cat_sheet;
    const img = spriteCanvas('cat_sheet');
    const pet = this.pets.get(id);
    const def = this.room.pets.find((p) => p.id === id);
    if (!sheet || !img || !pet || !def) return;
    const [base, band] = (FUR[def.fur] ?? FUR.orange).at;
    let row: number;
    let col: number;
    if (pet.state === 'walk') {
      row = pet.dir === 'E' ? 0 : 3;
      col = Math.floor(this.time * 7) % 3;
    } else if (pet.state === 'lie') {
      row = pet.dir === 'W' ? 3 : 0;
      col = 3;
    } else if (this.time < pet.look) {
      // just been petted: looks up at you and blinks
      row = 4;
      col = Math.floor(this.time * 2.5) % 4 === 0 ? 1 : 0;
    } else {
      row = pet.dir === 'W' ? 3 : 0;
      col = 1;
    }
    const x = Math.round(pet.x);
    const y = Math.round(pet.y);
    ctx.fillStyle = 'rgba(40,24,50,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(img, (base + col) * 32, (band + row) * 32, 32, 32, x - 16 * C, y - 27 * C, 32 * C, 32 * C);
  }

  private drawParticles(ctx: CanvasRenderingContext2D) {
    const px = (x: number, y: number, w: number, h: number) => ctx.fillRect(Math.round(x), Math.round(y), w * 2, h * 2);
    for (const p of this.particles) {
      if (p.age < 0) continue;
      const t = p.age / p.life;
      const a = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      if (p.kind === 'steam') {
        ctx.fillStyle = `rgba(255,255,255,${0.55 * a})`;
        px(p.x + Math.sin(p.age * 3 + p.seed) * 3, p.y - p.age * 14, 1, 2);
      } else if (p.kind === 'z') {
        const x = Math.round(p.x + Math.sin(p.age * 2 + p.seed) * 4 + p.age * 6);
        const y = Math.round(p.y - p.age * 18);
        ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`;
        px(x, y, 4, 1);
        px(x + 4, y + 2, 1, 1);
        px(x + 2, y + 4, 1, 1);
        px(x, y + 6, 4, 1);
      } else if (p.kind === 'drop') {
        ctx.fillStyle = `rgba(120,186,255,${0.9 * a})`;
        px(p.x, p.y + p.age * 50, 1, 2);
      } else if (p.kind === 'note') {
        const x = Math.round(p.x + Math.sin(p.age * 3 + p.seed) * 6);
        const y = Math.round(p.y - p.age * 24);
        ctx.fillStyle = ['rgba(255,209,102,', 'rgba(255,143,171,', 'rgba(155,208,255,'][p.seed % 3] + a + ')';
        px(x, y + 6, 2, 2);
        px(x + 2, y, 1, 4);
        px(x + 4, y, 1, 1);
        px(x + 6, y + 2, 1, 1);
      } else if (p.kind === 'coin' || p.kind === 'food') {
        // thrown up out of a parcel: up, over and down again
        const x = Math.round(p.x + (p.vx ?? 0) * p.age);
        const y = Math.round(p.y - 150 * p.age + 110 * p.age * p.age);
        ctx.globalAlpha = Math.min(1, a * 2.5);
        if (p.kind === 'coin') {
          const thin = Math.abs(Math.sin(p.age * 9 + p.seed)) < 0.35;
          ctx.fillStyle = '#b97a14';
          px(x + (thin ? 2 : 0), y, thin ? 2 : 6, 6);
          ctx.fillStyle = '#ffd04a';
          px(x + (thin ? 2 : 1), y + 1, thin ? 1 : 4, 4);
          ctx.fillStyle = '#fff3b0';
          px(x + 2, y + 1, 1, 2);
        } else if (p.seed % 3 === 0) {
          // a cookie
          ctx.fillStyle = '#9a6234';
          px(x + 1, y, 4, 6);
          px(x, y + 1, 6, 4);
          ctx.fillStyle = '#d9a25c';
          px(x + 1, y + 1, 4, 4);
          ctx.fillStyle = '#5a3418';
          px(x + 1, y + 1, 1, 1);
          px(x + 3, y + 2, 1, 1);
          px(x + 2, y + 4, 1, 1);
        } else if (p.seed % 3 === 1) {
          // an apple
          ctx.fillStyle = '#b3243c';
          px(x, y + 1, 6, 4);
          px(x + 1, y + 5, 4, 1);
          ctx.fillStyle = '#ee4b5f';
          px(x + 1, y + 1, 4, 3);
          ctx.fillStyle = '#4f8a3a';
          px(x + 3, y - 1, 2, 1);
          ctx.fillStyle = '#5a3418';
          px(x + 2, y, 1, 1);
        } else {
          // a sweet in a wrapper
          ctx.fillStyle = '#f39ac0';
          px(x + 2, y + 1, 4, 4);
          ctx.fillStyle = '#ffd6e8';
          px(x + 3, y + 2, 1, 1);
          ctx.fillStyle = '#c9609a';
          px(x, y + 2, 2, 2);
          px(x + 6, y + 2, 2, 2);
        }
        ctx.globalAlpha = 1;
      } else if (p.kind === 'spark') {
        const x = Math.round(p.x);
        const y = Math.round(p.y - p.age * 12);
        const tw = 0.6 + 0.4 * Math.sin(p.age * 14 + p.seed);
        ctx.fillStyle = ['rgba(255,236,150,', 'rgba(255,190,220,', 'rgba(180,230,255,'][p.seed % 3] + a * tw + ')';
        px(x, y - 2, 1, 3);
        px(x - 2, y, 3, 1);
      } else {
        const x = Math.round(p.x + (p.vx ?? 0) * p.age * 0.6);
        const y = Math.round(p.y - p.age * (p.vx === undefined ? 28 : 44));
        ctx.fillStyle = `rgba(232,72,96,${a})`;
        px(x, y, 2, 2);
        px(x + 6, y, 2, 2);
        px(x, y + 2, 5, 2);
        px(x + 2, y + 6, 3, 1);
        px(x + 4, y + 8, 1, 1);
      }
    }
  }

  private drawEdit(ctx: CanvasRenderingContext2D) {
    const corners = (b: Box, color: string) => {
      ctx.fillStyle = color;
      const Lc = 12;
      const t = 3;
      const x0 = b.x - 5;
      const y0 = b.y - 5;
      const x1 = b.x + b.w + 5;
      const y1 = b.y + b.h + 5;
      for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
        ctx.fillRect(sx > 0 ? cx : cx - Lc, sy > 0 ? cy : cy - t, Lc, t);
        ctx.fillRect(sx > 0 ? cx : cx - t, sy > 0 ? cy : cy - Lc, t, Lc);
      }
    };
    const g = this.ghost;
    const sel = this.room.items.find((i) => i.id === this.selectedId);
    if (sel && g?.movingId !== sel.id) {
      const b = this.boxes.get(sel.id);
      if (b) corners(b, '#fff6c8');
    }
    if (!g) return;
    const def = CATALOG[g.item.kind];
    const b = this.boxOf(g.item);
    if (!b) return;
    if (def.layer === 'floor' || (def.layer === 'top' && FLOOR_ROWS.includes(g.item.y))) {
      // the squares of the floor, and in colour those the thing would stand on
      const top = FLOOR_ROWS[0] - CELL_D;
      const bottom = FLOOR_ROWS[FLOOR_ROWS.length - 1];
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let y = top; y <= bottom; y += CELL_D) ctx.fillRect(0, y, ROOM_W, 1);
      for (let x = 0; x <= ROOM_W; x += CELL) ctx.fillRect(x, top, 1, bottom - top);
      ctx.fillStyle = g.ok ? 'rgba(126,214,140,0.55)' : 'rgba(240,110,110,0.55)';
      const x0 = Math.floor(b.x / CELL) * CELL;
      for (let x = x0; x < b.x + b.w; x += CELL) ctx.fillRect(x + 1, g.item.y - CELL_D + 1, CELL - 1, CELL_D - 1);
    }
    ctx.globalAlpha = g.ok ? 0.85 : 0.5;
    this.drawItem(ctx, g.item, b, false);
    if (g.movingId) {
      const host = this.room.items.find((i) => i.id === g.movingId);
      if (host)
        for (const t of this.topsOn(host)) {
          const tb = this.boxes.get(t.id);
          if (tb) this.drawItem(ctx, t, { ...tb, x: tb.x + g.item.x - host.x, y: tb.y + g.item.y - host.y }, false);
        }
    }
    ctx.globalAlpha = 1;
    corners(b, g.ok ? '#9be7a8' : '#ff8d8d');
  }

  // ---------------------------------------------------------------- name tags

  /**
   * Small pictures to show over people's heads (webcams): network id → element; the own one is 'self'.
   * The engine puts each on top of that person's name tag and takes it away when it is no longer in the list.
   */
  setFaces(faces: Record<string, HTMLElement>) {
    for (const [id, el] of Object.entries(this.faces)) if (faces[id] !== el) el.remove();
    this.faces = faces;
  }

  private layoutBubbles() {
    const scale = this.view.clientWidth / ROOM_W;
    const seen = new Set<string>();
    const now = Date.now();
    const actors = [this.self, ...this.remotes.values()];
    // tags of people standing or sitting close together go one above the other instead of on top of each other
    const heads = new Map<Actor, Pt>();
    const placed: Pt[] = [];
    for (const a of [...actors].sort((p, q) => this.headOf(p).x - this.headOf(q).x)) {
      const h = { ...this.headOf(a) };
      while (placed.some((p) => Math.abs(p.x - h.x) < 64 && Math.abs(p.y - h.y) < 20)) h.y -= 22;
      placed.push(h);
      heads.set(a, h);
    }
    for (const a of actors) {
      seen.add(a.id);
      let el = this.bubbles.get(a.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'who' + (a === this.self ? ' who-self' : '');
        el.dataset.id = a.id;
        el.innerHTML = '<div class="who-say"></div><div class="who-status"></div><div class="who-nick"></div>';
        this.overlay.appendChild(el);
        this.bubbles.set(a.id, el);
      }
      const face = this.faces[a.id];
      if (face && face.parentElement !== el) {
        face.classList.add('who-face');
        el.prepend(face);
      }
      const say = el.querySelector('.who-say') as HTMLDivElement;
      const status = el.querySelector('.who-status') as HTMLDivElement;
      const nick = el.querySelector('.who-nick') as HTMLDivElement;
      const said = a.net.say && now - a.net.say.at < 6500 ? a.net.say : null;
      const note = a === this.self && this.note && now - this.note.at < 6500 ? this.note : null;
      const cur = note && (!said || note.at >= said.at) ? note : said;
      const sayText = cur?.t ?? '';
      if (say.textContent !== sayText) say.textContent = sayText;
      say.style.display = sayText ? '' : 'none';
      say.classList.toggle('is-note', !!cur && cur === note);
      say.classList.toggle('is-emoji', onlyEmoji(sayText));
      const st = this.hooks.statusText(a.net);
      if (status.textContent !== st) status.textContent = st;
      status.style.display = st ? '' : 'none';
      status.dataset.s = a.net.status;
      if (nick.textContent !== a.net.nick) nick.textContent = a.net.nick;
      const h = heads.get(a)!;
      el.style.transform = `translate(${Math.round(h.x * scale)}px, ${Math.round((h.y - 6) * scale)}px) translate(-50%, -100%)`;
    }
    // a cat that is being stroked shows its name
    for (const [id, c] of this.pets) {
      const def = this.room.pets.find((p) => p.id === id);
      if (!def || this.time >= c.look) continue;
      const key = 'pet:' + id;
      seen.add(key);
      let el = this.bubbles.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = 'who who-pet';
        el.innerHTML = '<div class="who-nick"></div>';
        this.overlay.appendChild(el);
        this.bubbles.set(key, el);
      }
      const name = '♥ ' + petName(def, getLang());
      if (el.textContent !== name) el.children[0].textContent = name;
      el.style.transform = `translate(${Math.round(c.x * scale)}px, ${Math.round((c.y - 27 * C - 8) * scale)}px) translate(-50%, -100%)`;
    }
    for (const [id, el] of this.bubbles)
      if (!seen.has(id)) {
        el.remove();
        this.bubbles.delete(id);
      }
  }

  /** Warm words float high over the room above the avatar, kept on the screen (a phone shows only part of the room). */
  private placeMoments() {
    const scale = this.view.clientWidth / ROOM_W;
    const sc = this.overlay.closest('.room-scroll') as HTMLElement | null;
    const holder = this.overlay.parentElement;
    let lo = 0;
    let hi = this.view.clientWidth;
    if (sc && holder) {
      lo = Math.max(lo, sc.scrollLeft - holder.offsetLeft);
      hi = Math.min(hi, sc.scrollLeft - holder.offsetLeft + sc.clientWidth);
    }
    const halves = this.moments.map((el) => el.offsetWidth / 2 + 8);
    this.moments.forEach((el, i) => {
      const half = halves[i];
      const x = hi - lo > half * 2 ? clamp(this.self.rx * scale, lo + half, hi - half) : (lo + hi) / 2;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round((14 + i * 40) * scale)}px) translate(-50%, 0)`;
    });
  }
}
