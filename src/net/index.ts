import { CATALOG, FLOORS, FUR, MAX_PET_NAME, MAX_PETS, ROOM_H, ROOM_W, WALL_STYLES, WALLS, WINDOWS } from '../game/catalog';
import { game } from '../game/controller';
import { cafeRoom } from '../game/places';
import { PRESETS, presetRoom } from '../game/presets';
import { FABRIC, WOOD } from '../game/palette';
import { DEFAULT_VIEW, VIEWS } from '../game/views';
import { WEATHERS } from '../game/weather';
import type { AvatarNet, Fur, Pet, PlacedItem, RoomState, Weather } from '../game/types';
import { getLang } from '../i18n';
import { useApp, useLive, type ChatMsg } from '../state/store';
import { socialStatus } from './social';
import { cleanText, RateLimit } from './safety';
import { createLocalSession, type CloseReason, type Session, type SessionEvents } from './session';
import { createTrysteroSession } from './trystero';

/** `?net=local` swaps the real network for a same-browser channel (automated tests). */
const LOCAL = new URLSearchParams(location.search).get('net') === 'local';

export const net: { session: Session | null; self: AvatarNet | null } = { session: null, self: null };

const TXT = {
  uk: {
    joined: (n: string) => `${n} заходить у кімнату`,
    joinedCafe: (n: string) => `${n} заходить у котокафе ☕`,
    left: (n: string) => `${n} виходить`,
    cafeClosed: 'Котокафе зачинилося — ти знову вдома.',
    welcomeCafe: (n: string) => `Ласкаво просимо в котокафе! Тут ${n} ☕ Котиків можна погладити.`,
    hidden: 'Посилання, нікнейми з @ та номери телефонів у чаті ховаються — так безпечніше.',
    slow: 'Трохи повільніше 🙂',
    kicked: 'Господар кімнати завершив твій візит.',
    full: 'У кімнаті вже немає місця (до 6 людей).',
    hostLeft: 'Господар вийшов, тож кімната зачинилась.',
    noHost: 'Не вдалося зайти. Господар має бути в мережі з відкритою кімнатою. Спробуй ще раз або попроси нове посилання.',
    error: 'Зʼєднання не вдалося. Перевір інтернет і спробуй ще раз.',
    peerFailed: 'З кимось не вдалося зʼєднатися — так буває через налаштування домашньої мережі.',
    welcome: (n: string) => `Ти в гостях у ${n}. Будь як удома 🙂`,
    otherVersion: 'Кімната друга відкрита в іншій версії Затишку. Оновіть сторінку обоє й спробуйте ще раз.',
  },
  en: {
    joined: (n: string) => `${n} comes in`,
    joinedCafe: (n: string) => `${n} comes into the cat café ☕`,
    left: (n: string) => `${n} leaves`,
    cafeClosed: 'The cat café closed — you are back home.',
    welcomeCafe: (n: string) => `Welcome to the cat café! ${n} is here ☕ You can stroke the cats.`,
    hidden: 'Links, @nicknames and phone numbers are hidden in chat — it is safer that way.',
    slow: 'A little slower 🙂',
    kicked: 'The room owner ended your visit.',
    full: 'The room is full (up to 6 people).',
    hostLeft: 'The owner left, so the room is closed.',
    noHost: 'Could not get in. The owner has to be online with the room open. Try again or ask for a new link.',
    error: 'Connection failed. Check your internet and try again.',
    peerFailed: 'Could not connect to someone — home network settings sometimes cause this.',
    welcome: (n: string) => `You are visiting ${n}. Make yourself at home 🙂`,
    otherVersion: 'Your friend’s room is open in another version of the app. Both of you, refresh the page and try again.',
  },
};
const t = () => TXT[getLang()];
const sys = (text: string): ChatMsg => ({ id: Math.random().toString(36).slice(2), from: '', nick: '', text, at: Date.now(), system: true });

const lim = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const oneOf = (v: unknown, ids: readonly string[], d: string) => (typeof v === 'string' && ids.includes(v) ? v : d);

const WEATHER_IDS = WEATHERS.map((w) => w.id);

/** A room received from someone else is rebuilt from checked fields only. Null when it is not a room of this version. */
export function sanitizeRoom(raw: unknown): RoomState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 2 || !Array.isArray(r.items)) return null;
  const items: PlacedItem[] = [];
  for (const it of r.items.slice(0, 300) as Record<string, unknown>[]) {
    if (!it || typeof it !== 'object' || typeof it.kind !== 'string' || typeof it.id !== 'string') continue;
    const def = CATALOG[it.kind];
    if (!def) continue;
    const item: PlacedItem = { id: it.id.slice(0, 24), kind: it.kind, x: Math.round(lim(it.x, 0, ROOM_W, 0)), y: Math.round(lim(it.y, 0, ROOM_H, 0)) };
    if (it.flip === true) item.flip = true;
    const view = Math.round(lim(it.view, 0, Math.max(0, def.views.length - 1), 0));
    if (view) item.view = view;
    if (typeof it.on === 'boolean') item.on = it.on;
    if (typeof it.wood === 'string' && WOOD[it.wood]) item.wood = it.wood;
    if (typeof it.fabric === 'string' && FABRIC[it.fabric]) item.fabric = it.fabric;
    items.push(item);
  }
  return {
    v: 2,
    wall: oneOf(r.wall, WALLS.map((w) => w.id), WALLS[0].id),
    wallStyle: oneOf(r.wallStyle, WALL_STYLES.map((s) => s.id), 'plain'),
    floor: oneOf(r.floor, FLOORS.map((f) => f.id), FLOORS[0].id),
    window: oneOf(r.window, WINDOWS.map((w) => w.id), WINDOWS[0].id),
    curtains: oneOf(r.curtains, ['none', ...Object.keys(FABRIC)], 'none'),
    // a view this version does not know (sent by a newer one) shows the city
    view: oneOf(r.view, VIEWS.map((v) => v.id), DEFAULT_VIEW),
    weather: oneOf(r.weather, WEATHER_IDS, 'auto') as Weather,
    ...(r.place === 'cafe' ? { place: 'cafe' as const } : {}),
    pets: cleanPets(r.pets),
    items,
  };
}

function cleanPets(raw: unknown): Pet[] {
  if (!Array.isArray(raw)) return [];
  const pets: Pet[] = [];
  for (const p of raw.slice(0, MAX_PETS) as Record<string, unknown>[]) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || typeof p.fur !== 'string' || !(p.fur in FUR)) continue;
    pets.push({ id: p.id.slice(0, 24), fur: p.fur as Fur, name: cleanText(p.name, MAX_PET_NAME).text.trim() });
  }
  return pets;
}

const recvLimits = new Map<string, RateLimit>();
const sendLimit = new RateLimit(4, 5000);

/** In the café now (as the one who opened it, or as a guest there)? */
const inCafe = () => {
  const live = useLive.getState();
  return live.place === 'cafe' || live.guestRoom?.place === 'cafe';
};

let cafe: RoomState | null = null;
/** The session was opened only to go to the café, so going home closes it again. */
let cafeOwn = false;
/** The café as it is shown and sent while one is there (made afresh for each visit). */
export function cafeLayout(): RoomState {
  return (cafe ??= cafeRoom(getLang()));
}

/** What the owner shows the guests: the own room, or the café while there. */
const hostLayout = () => (useLive.getState().place === 'cafe' ? cafeLayout() : useApp.getState().room);

function start(role: 'host' | 'guest', code: string) {
  recvLimits.clear();
  useLive.setState({ net: { status: 'connecting', role, code: role === 'guest' ? code : '' }, peers: {}, hostId: null, guestRoom: null, chat: [], unread: 0 });
  let session: Session | null = null;
  let greeted = false;
  const mine = () => net.session === session;
  /** A guest is greeted once both the owner and the room (or café) are known. */
  const greet = () => {
    const live = useLive.getState();
    const host = live.hostId ? live.peers[live.hostId] : undefined;
    if (role !== 'guest' || greeted || !host || !live.guestRoom) return;
    greeted = true;
    live.showToast(live.guestRoom.place === 'cafe' ? t().welcomeCafe(host.nick) : t().welcome(host.nick));
  };
  const ev: SessionEvents = {
    open(full) {
      if (!mine()) return;
      useLive.setState({ net: { status: 'open', role, code: full } });
      if (net.self) session!.setSelf(net.self);
    },
    peers(peers, hostId) {
      if (!mine()) return;
      const before = useLive.getState().peers;
      const live = useLive.getState();
      const came = inCafe() ? t().joinedCafe : t().joined;
      for (const id of Object.keys(peers)) if (!before[id]) live.pushChat(sys(came(peers[id].nick)));
      for (const id of Object.keys(before)) if (!peers[id]) live.pushChat(sys(t().left(before[id].nick)));
      useLive.setState({ peers, hostId });
      greet();
    },
    layout(raw) {
      if (!mine() || role !== 'guest') return;
      if (raw && typeof raw === 'object' && (raw as { v?: unknown }).v !== 2) {
        // the owner runs an older or newer app: its room would not make sense here
        leaveRoom();
        useLive.getState().showToast(t().otherVersion);
        return;
      }
      const room = sanitizeRoom(raw);
      if (room) useLive.setState({ guestRoom: room });
      greet();
    },
    chat(from, raw) {
      if (!mine()) return;
      let rl = recvLimits.get(from);
      if (!rl) recvLimits.set(from, (rl = new RateLimit(6, 5000)));
      if (!rl.ok()) return;
      const c = cleanText(raw);
      if (!c.text) return;
      const nick = useLive.getState().peers[from]?.nick ?? '…';
      useLive.getState().pushChat({ id: Math.random().toString(36).slice(2), from, nick, text: c.text, at: Date.now() });
    },
    peerFailed() {
      if (mine()) useLive.getState().showToast(t().peerFailed);
    },
    closed(reason) {
      if (!mine()) return;
      net.session = null;
      finish(reason);
    },
  };
  session = (LOCAL ? createLocalSession : createTrysteroSession)(role, code, ev);
  net.session = session;
  if (role === 'host') session.setLayout(hostLayout());
  if (net.self) session.setSelf(net.self);
}

function finish(reason: CloseReason | null) {
  const wasGuest = useLive.getState().net.role === 'guest';
  const wasCafe = inCafe();
  // a closed room is no longer offered to any club; whoever was in the café goes home
  useLive.setState({ net: { status: 'off', role: null, code: '' }, peers: {}, hostId: null, guestRoom: null, chat: [], unread: 0, chatOpen: false, clubShared: [], place: null });
  cafe = null;
  cafeOwn = false;
  if (wasGuest && location.hash.startsWith('#/r/')) history.replaceState(null, '', location.pathname + location.search);
  if (!reason) return;
  const m = t();
  useLive.getState().showToast(reason === 'host-left' && wasCafe ? m.cafeClosed : { kicked: m.kicked, full: m.full, 'host-left': m.hostLeft, 'no-host': m.noHost, error: m.error }[reason]);
}

/**
 * Go to the cat café. It opens for friends the way the own room does (friends see it at once, clubs once
 * invited), and anyone already visiting comes along. A visit somewhere else ends first.
 */
export function goCafe() {
  const live = useLive.getState();
  if (live.place === 'cafe') return;
  if (live.net.role === 'guest') leaveRoom();
  cafe = null;
  // the café is not rearranged: the furniture panel closes
  useLive.setState({ place: 'cafe', ...(live.panel === 'edit' ? { panel: null, selectedItem: null, placing: null } : {}) });
  if (net.session) pushLayout(cafeLayout(), true);
  else {
    cafeOwn = true;
    openRoom();
  }
}

/** Back home from the café: the guests follow into the own room if it was open before, else everyone leaves. */
export function leaveCafe() {
  if (useLive.getState().place !== 'cafe') return;
  if (cafeOwn) {
    leaveRoom();
    return;
  }
  useLive.setState({ place: null });
  cafe = null;
  pushLayout(useApp.getState().room);
}

const randomName = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

/** Open the own room so friends with the link can come in. */
export function openRoom() {
  if (net.session) return;
  let name = useApp.getState().roomName;
  if (!name) useApp.getState().setRoomName((name = randomName()));
  start('host', name);
}

/** Make a fresh invite: everyone leaves and the old link stops working. */
export function newInvite() {
  leaveRoom();
  useApp.getState().setRoomName(randomName());
  openRoom();
}

/** Accepts a whole invite link or just the code. */
export function parseCode(input: string): string {
  const s = input.trim();
  const m = s.match(/#\/r\/([^\s?&]+)/);
  let code = m ? m[1] : s;
  try {
    code = decodeURIComponent(code);
  } catch {
    /* keep as typed */
  }
  return /^[\w~.\-+=]{6,200}$/.test(code) ? code : '';
}

export function visit(input: string): boolean {
  const code = parseCode(input);
  if (!code) return false;
  if (net.session) {
    net.session.leave();
    net.session = null;
  }
  start('guest', code);
  return true;
}

export function leaveRoom() {
  if (!net.session) return;
  net.session.leave();
  net.session = null;
  finish(null);
}

export function kick(id: string) {
  net.session?.kick(id);
}

export function inviteLink(code: string): string {
  return location.origin + location.pathname + location.search + '#/r/' + encodeURIComponent(code);
}

export function sendChat(raw: string): 'ok' | 'empty' | 'slow' {
  const c = cleanText(raw);
  if (!c.text) return 'empty';
  if (!sendLimit.ok()) {
    useLive.getState().showToast(t().slow);
    return 'slow';
  }
  net.session?.sendChat(c.text);
  game.engine?.say(c.text);
  const live = useLive.getState();
  live.pushChat({ id: Math.random().toString(36).slice(2), from: 'me', nick: useApp.getState().profile.nick, text: c.text, at: Date.now(), self: true });
  if (c.hidPrivate) live.pushChat(sys(t().hidden));
  return 'ok';
}

/** The room engine reports every change of the own avatar here. */
export function pushSelf(n: AvatarNet) {
  net.self = { ...n, interests: useApp.getState().profile.interests ?? [] };
  net.session?.setSelf(net.self);
  socialStatus(n.status);
}

/** Send the own avatar again (after the interests changed). */
export function refreshSelf() {
  if (net.self) pushSelf(net.self);
}

/** Show the guests a room. While in the café the own room is not sent (`force` sends the café itself). */
export function pushLayout(room: RoomState, force = false) {
  if (net.session?.role !== 'host') return;
  if (useLive.getState().place && !force) return;
  net.session.setLayout(room);
}

/** Save a change to the own room and show it to the guests. */
export function saveRoom(room: RoomState) {
  useApp.getState().setRoom(room);
  pushLayout(room);
}

// handles for automated browser tests (tools/*.mjs): the café and the ready-made rooms
(window as unknown as { __places: object }).__places = { goCafe, leaveCafe, cafeLayout, presetRoom, presets: PRESETS.map((p) => p.id), kinds: Object.keys(CATALOG) };
