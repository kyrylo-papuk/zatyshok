import { CATALOG, FLOORS, FUR, MAX_PET_NAME, MAX_PETS, ROOM_H, ROOM_W, WALL_STYLES, WALLS, WINDOWS } from '../game/catalog';
import { game } from '../game/controller';
import { PLACES, placeRoom } from '../game/places';
import { PRESETS, presetRoom } from '../game/presets';
import { FABRIC, WOOD } from '../game/palette';
import { DEFAULT_VIEW, VIEWS } from '../game/views';
import { WEATHERS } from '../game/weather';
import { PLACE_IDS, type AvatarNet, type Fur, type Pet, type Place, type PlacedItem, type RoomState, type Weather } from '../game/types';
import { getLang } from '../i18n';
import { forgetFiles, useApp, useLive, type ChatMsg } from '../state/store';
import { voiceLink } from './links';
import { socialStatus } from './social';
import { chatText, cleanFileMeta, cleanText, forBubble, isPicture, MAX_FILE, RateLimit, type FileMeta } from './safety';
import { createLocalSession, type CloseReason, type Session, type SessionEvents } from './session';
import { createTrysteroSession, MAX_PEOPLE } from './trystero';
import { forgetDisco, heardDisco } from './disco';
import { forgetTv, heardExtra, heardStream, tvSet } from './tv';

/** `?net=local` swaps the real network for a same-browser channel (automated tests). */
const LOCAL = new URLSearchParams(location.search).get('net') === 'local';

export const net: { session: Session | null; self: AvatarNet | null } = { session: null, self: null };

const TXT = {
  uk: {
    joined: (n: string) => `${n} заходить у кімнату`,
    left: (n: string) => `${n} виходить`,
    hidden: 'У тебе ввімкнено безпечний чат: посилання, нікнейми з @ та номери телефонів ховаються.',
    slow: 'Трохи повільніше 🙂',
    fileBig: 'Файл завеликий: у чат проходять файли до 10 МБ.',
    fileSlow: 'Забагато файлів поспіль. Зачекай трохи 🙂',
    fileAlone: 'У кімнаті поки нікого немає — файл нема кому отримати.',
    fileFailed: (n: string) => `Не вдалося надіслати «${n}».`,
    kicked: 'Господар кімнати завершив твій візит.',
    full: `У кімнаті вже немає місця (до ${MAX_PEOPLE} людей).`,
    hostLeft: 'Господар вийшов, тож кімната зачинилась.',
    noHost: 'Не вдалося зайти. Господар має бути в мережі з відкритою кімнатою. Спробуй ще раз або попроси нове посилання.',
    error: 'Зʼєднання не вдалося. Перевір інтернет і спробуй ще раз.',
    peerFailed: 'З кимось не вдалося зʼєднатися — так буває через налаштування домашньої мережі.',
    welcome: (n: string) => `Ти в гостях у ${n}. Будь як удома 🙂`,
    otherVersion: 'Кімната друга відкрита в іншій версії Затишку. Оновіть сторінку обоє й спробуйте ще раз.',
  },
  en: {
    joined: (n: string) => `${n} comes in`,
    left: (n: string) => `${n} leaves`,
    hidden: 'Your safe chat is on: links, @nicknames and phone numbers are hidden.',
    slow: 'A little slower 🙂',
    fileBig: 'The file is too big: the chat takes files up to 10 MB.',
    fileSlow: 'Too many files in a row. Wait a little 🙂',
    fileAlone: 'Nobody else is in the room yet — there is no one to get the file.',
    fileFailed: (n: string) => `Could not send “${n}”.`,
    kicked: 'The room owner ended your visit.',
    full: `The room is full (up to ${MAX_PEOPLE} people).`,
    hostLeft: 'The owner left, so the room is closed.',
    noHost: 'Could not get in. The owner has to be online with the room open. Try again or ask for a new link.',
    error: 'Connection failed. Check your internet and try again.',
    peerFailed: 'Could not connect to someone — home network settings sometimes cause this.',
    welcome: (n: string) => `You are visiting ${n}. Make yourself at home 🙂`,
    otherVersion: 'Your friend’s room is open in another version of the app. Both of you, refresh the page and try again.',
  },
};
const t = () => TXT[getLang()];
const uid = () => Math.random().toString(36).slice(2);
const sys = (text: string): ChatMsg => ({ id: uid(), from: '', nick: '', text, at: Date.now(), system: true });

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
    ...(PLACE_IDS.includes(r.place as Place) ? { place: r.place as Place } : {}),
    // only a link to a known voice service gets through
    ...(voiceLink(r.voice) ? { voice: voiceLink(r.voice)!.url } : {}),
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
const reactLimit = new RateLimit(6, 5000);
/** Quick reactions: one tap shows the emoji over the avatar for everybody in the room. Nothing goes into the chat. */
export const REACTIONS = ['👋', '💛', '😂', '👍', '🎉', '🔥', '☕'];
const fileRecvLimits = new Map<string, RateLimit>();
const fileSendLimit = new RateLimit(4, 30_000);
/** Files on their way in: who + name + size → the chat message that shows the progress. */
const incoming = new Map<string, string>();
const fileKey = (from: string, m: FileMeta) => `${from}|${m.name}|${m.size}`;
/** Is the safe chat on (links, phone numbers and swear words hidden on this device)? */
const safe = () => useApp.getState().chatSafe;

/** The meeting place one is in now (as the one who opened it, or as a guest there); null in a room. */
const placeNow = (): Place | null => {
  const live = useLive.getState();
  return live.place ?? live.guestRoom?.place ?? null;
};
const placeText = (p: Place) => PLACES[p][getLang()];

const fresh: Partial<Record<Place, RoomState>> = {};
/** The session was opened only to go to a place, so going home closes it again. */
let placeOwn = false;
/**
 * A place as it is shown and sent while one is there: the own one as its owner last arranged it, or the
 * standard one (made afresh for each visit). Only the one who opened it can rearrange it.
 */
export function placeLayout(p: Place): RoomState {
  return useApp.getState()[p] ?? (fresh[p] ??= placeRoom(p, getLang()));
}
export const cafeLayout = () => placeLayout('cafe');

/** What the owner shows the guests: the own room, or the place they are at. */
const hostLayout = () => {
  const p = useLive.getState().place;
  return p ? placeLayout(p) : useApp.getState().room;
};

/** The room as it is sent: with the owner's voice-call link, when there is one. */
function withVoice(room: RoomState): RoomState {
  const { voice: _, ...rest } = room;
  const v = voiceLink(useApp.getState().voiceLink);
  return v ? { ...rest, voice: v.url } : rest;
}

/** Set (or with '' remove) the voice-call link of the own room. False when it is not a link of a known service. */
export function setVoice(raw: string): boolean {
  const v = raw.trim() ? voiceLink(raw) : null;
  if (raw.trim() && !v) return false;
  useApp.getState().setVoiceLink(v ? v.url : '');
  if (net.session?.role === 'host') net.session.setLayout(withVoice(hostLayout()));
  return true;
}

function start(role: 'host' | 'guest', code: string) {
  recvLimits.clear();
  fileRecvLimits.clear();
  incoming.clear();
  forgetFiles(useLive.getState().chat);
  forgetTv();
  forgetDisco();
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
    live.showToast(live.guestRoom.place ? placeText(live.guestRoom.place).welcome(host.nick) : t().welcome(host.nick));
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
      const p = placeNow();
      const came = p ? (n: string) => `${n} ${getLang() === 'uk' ? 'заходить' : 'comes'} ${placeText(p).to} ${placeText(p).emoji}` : t().joined;
      for (const id of Object.keys(peers)) if (!before[id]) live.pushChat(sys(came(peers[id].nick)));
      for (const id of Object.keys(before)) if (!peers[id]) live.pushChat(sys(t().left(before[id].nick)));
      // with the safe chat on, the bubbles over other people's heads are cleaned as well
      if (safe()) for (const p of Object.values(peers)) if (p.say) p.say = { ...p.say, t: cleanText(p.say.t).text };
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
      const c = chatText(raw, safe());
      if (!c.text) return;
      const nick = useLive.getState().peers[from]?.nick ?? '…';
      useLive.getState().pushChat({ id: uid(), from, nick, text: c.text, at: Date.now() });
    },
    fileProgress(from, raw, progress) {
      if (!mine()) return;
      const meta = cleanFileMeta(raw);
      const live = useLive.getState();
      if (!meta || !live.peers[from]) return;
      const key = fileKey(from, meta);
      let id = incoming.get(key);
      if (!id) {
        if (!fileAllowed(from)) return;
        incoming.set(key, (id = uid()));
        live.pushChat({ id, from, nick: live.peers[from].nick, text: '', at: Date.now(), file: { ...meta, picture: isPicture(meta.type), progress: 0 } });
      }
      live.patchFile(id, { progress: Math.max(0, Math.min(0.99, progress)) });
    },
    file(from, data, raw) {
      if (!mine()) return;
      const meta = cleanFileMeta(raw);
      const live = useLive.getState();
      if (!meta || !live.peers[from]) return;
      const key = fileKey(from, meta);
      const id = incoming.get(key);
      incoming.delete(key);
      const shown = !!id && live.chat.some((m) => m.id === id);
      const bytes = data instanceof ArrayBuffer || data instanceof Blob || ArrayBuffer.isView(data) ? (data as BlobPart) : null;
      // what the sender calls a picture is shown as one; everything else can only be saved
      const picture = isPicture(meta.type);
      const blob = bytes ? new Blob([bytes], { type: picture ? meta.type : 'application/octet-stream' }) : null;
      if (!blob || !blob.size || blob.size > MAX_FILE) {
        if (shown) live.patchFile(id, { progress: undefined, failed: true });
        return;
      }
      const file = { ...meta, size: blob.size, picture, url: URL.createObjectURL(blob), progress: undefined };
      if (shown) live.patchFile(id, file);
      else if (fileAllowed(from)) live.pushChat({ id: uid(), from, nick: live.peers[from].nick, text: '', at: Date.now(), file });
      else URL.revokeObjectURL(file.url);
    },
    extra(kind, from, data) {
      if (!mine()) return;
      if (kind === 'fx') heardDisco(from, data);
      else heardExtra(kind, from, data);
    },
    stream(from, stream) {
      if (mine()) heardStream(from, stream);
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
  if (role === 'host') session.setLayout(withVoice(hostLayout()));
  if (net.self) session.setSelf(net.self);
}

/** One person may send a few files in a row, then has to wait. */
function fileAllowed(from: string): boolean {
  let rl = fileRecvLimits.get(from);
  if (!rl) fileRecvLimits.set(from, (rl = new RateLimit(4, 30_000)));
  return rl.ok();
}

function finish(reason: CloseReason | null) {
  const wasGuest = useLive.getState().net.role === 'guest';
  const wasPlace = placeNow();
  // the files of the chat lived in this tab's memory: they go with the room
  forgetFiles(useLive.getState().chat);
  incoming.clear();
  forgetTv();
  forgetDisco();
  // a closed room is no longer offered to any club; whoever was in the café goes home
  useLive.setState({ net: { status: 'off', role: null, code: '' }, peers: {}, hostId: null, guestRoom: null, chat: [], unread: 0, chatOpen: false, clubShared: [], place: null });
  for (const p of PLACE_IDS) delete fresh[p];
  placeOwn = false;
  if (wasGuest && location.hash.startsWith('#/r/')) history.replaceState(null, '', location.pathname + location.search);
  if (!reason) return;
  const m = t();
  useLive.getState().showToast(reason === 'host-left' && wasPlace ? placeText(wasPlace).closed : { kicked: m.kicked, full: m.full, 'host-left': m.hostLeft, 'no-host': m.noHost, error: m.error }[reason]);
}

/**
 * Go to the cat café or the cinema. It opens for friends the way the own room does (friends see it at once,
 * clubs once invited), and anyone already visiting comes along. A visit somewhere else ends first.
 */
export function goPlace(p: Place) {
  const live = useLive.getState();
  if (live.place === p) return;
  if (live.net.role === 'guest') leaveRoom();
  delete fresh[p];
  // the screen of the cinema goes dark for everybody when its owner walks out
  if (live.place === 'cinema' && live.tv?.v) tvSet({ v: '' });
  // what was picked up in the own room stays there: the furniture panel closes on the way
  useLive.setState({ place: p, ...(live.panel === 'edit' ? { panel: null, selectedItem: null, placing: null } : {}) });
  if (net.session) pushLayout(placeLayout(p), true);
  else {
    placeOwn = true;
    openRoom();
  }
}
export const goCafe = () => goPlace('cafe');

/** Back home from a place: the guests follow into the own room if it was open before, else everyone leaves. */
export function leavePlace() {
  const live = useLive.getState();
  if (!live.place) return;
  if (placeOwn) {
    leaveRoom();
    return;
  }
  if (live.tv?.v) tvSet({ v: '' });
  delete fresh[live.place];
  useLive.setState({ place: null });
  pushLayout(useApp.getState().room);
}
export const leaveCafe = leavePlace;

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
  const c = chatText(raw, safe());
  if (!c.text) return 'empty';
  if (!sendLimit.ok()) {
    useLive.getState().showToast(t().slow);
    return 'slow';
  }
  net.session?.sendChat(c.text);
  game.engine?.say(forBubble(c.text));
  const live = useLive.getState();
  live.pushChat({ id: uid(), from: 'me', nick: useApp.getState().profile.nick, text: c.text, at: Date.now(), self: true });
  if (c.hidPrivate) live.pushChat(sys(t().hidden));
  return 'ok';
}

/** Show a quick reaction over the avatar. False when it is not one of the reactions or they come too fast. */
export function react(emoji: string): boolean {
  if (!REACTIONS.includes(emoji) || !reactLimit.ok()) return false;
  game.engine?.say(emoji);
  return true;
}

/**
 * Send a file to everybody in the room. It goes straight from this browser to theirs and is kept nowhere:
 * when the room is left, it is gone from the chat.
 */
export function sendFile(file: File): 'ok' | 'big' | 'empty' | 'slow' | 'alone' | 'off' {
  const session = net.session;
  const live = useLive.getState();
  if (!session || live.net.status !== 'open') return 'off';
  if (file.size > MAX_FILE) {
    live.showToast(t().fileBig);
    return 'big';
  }
  const meta = cleanFileMeta({ name: file.name, type: file.type, size: file.size });
  if (!meta) return 'empty';
  if (!Object.keys(live.peers).length) {
    live.showToast(t().fileAlone);
    return 'alone';
  }
  if (!fileSendLimit.ok()) {
    live.showToast(t().fileSlow);
    return 'slow';
  }
  const id = uid();
  const patch = (p: Parameters<typeof live.patchFile>[1]) => useLive.getState().patchFile(id, p);
  live.pushChat({ id, from: 'me', nick: useApp.getState().profile.nick, text: '', at: Date.now(), self: true, file: { ...meta, picture: isPicture(meta.type), url: URL.createObjectURL(file), progress: 0 } });
  game.engine?.say(forBubble('📎 ' + meta.name));
  file
    .arrayBuffer()
    .then((data) => session.sendFile(data, meta, (p) => patch({ progress: Math.max(0, Math.min(0.99, p)) })))
    .then(() => patch({ progress: undefined }))
    .catch(() => {
      patch({ progress: undefined, failed: true });
      useLive.getState().showToast(t().fileFailed(meta.name));
    });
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
  net.session.setLayout(withVoice(room));
}

/** Save a change to the room being arranged — the own room, or the own café while there — and show it to the guests. */
export function saveRoom(room: RoomState) {
  const place = useLive.getState().place;
  if (place) {
    const { voice: _, ...own } = { ...room, place };
    useApp.getState().setPlaceRoom(place, own);
    pushLayout(own, true);
    return;
  }
  useApp.getState().setRoom(room);
  pushLayout(room);
}

/** The own café or cinema goes back to how it comes. */
export function resetPlace(p: Place) {
  useApp.getState().setPlaceRoom(p, null);
  delete fresh[p];
  if (useLive.getState().place === p) pushLayout(placeLayout(p), true);
}
export const resetCafe = () => resetPlace('cafe');

// handles for automated browser tests (tools/*.mjs): the café and the ready-made rooms
(window as unknown as { __places: object }).__places = { goCafe, leaveCafe, goPlace, leavePlace, placeLayout, cafeLayout, resetCafe, setVoice, sendFile, presetRoom, presets: PRESETS.map((p) => p.id), kinds: Object.keys(CATALOG) };
