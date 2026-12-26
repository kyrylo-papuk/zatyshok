import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { defaultRoom, FUR } from '../game/catalog';
import type { AvatarNet, Fur, LightMode, Pet, Place, RoomState, Status } from '../game/types';

export type Lang = 'uk' | 'en';
/**
 * Age group: 'kid' is 11–13, 'teen' 14–15, 'adult' 16–17 (the ids are older than the groups; they stay so
 * that saved profiles keep working). It picks the recommended sleep and the longest focus round.
 */
export type AgeGroup = 'kid' | 'teen' | 'adult';
export type PanelId = 'edit' | 'focus' | 'music' | 'schedule' | 'sleep' | 'calm' | 'help' | 'friends' | 'week' | 'diary' | 'settings' | 'games';

export interface Profile {
  nick: string;
  avatar: string;
  age: AgeGroup;
  onboarded: boolean;
  /** Up to eight interest ids (social/interests.ts). */
  interests?: string[];
}

/**
 * A club: friends who share an interest. It is entered only with its link (there is no list of clubs);
 * the members who are online see each other and can visit whoever has opened their room to the club.
 */
export interface Club {
  code: string;
  interest: string;
  name: string;
}

/**
 * A friend, added with a one-time link. `code` names the pair's own little meeting place; `peer` is the
 * friend's verified network identity, fixed the first time they meet there (until then the invite is
 * waiting): anyone else who got hold of the link is ignored.
 */
export interface Friend {
  code: string;
  nick: string;
  avatar: string;
  peer: string | null;
  /** This side made the invite. */
  mine: boolean;
  since: number;
}

/** Someone from a club who is online now, as they describe themselves. */
export interface ClubMember {
  nick: string;
  avatar: string;
  interests: string[];
  status: Status;
  /** Invite code of their room when they have opened it to the club, else ''. */
  room: string;
  /** They are in the café (and `room` is the café's code). */
  place?: Place;
}

/** A weekly lesson. `day`: 0 = Monday … 6 = Sunday. Times are 'HH:MM'. */
export interface Lesson {
  id: string;
  day: number;
  start: string;
  end: string;
  title: string;
  link?: string;
}

/** One night. `date` is the morning the person woke up ('YYYY-MM-DD'). */
export interface SleepEntry {
  date: string;
  bed: string;
  wake: string;
}

export interface DayStat {
  focusMin: number;
  sessions: number;
  calm: number;
}

/** The app's own messages, each of which can be switched off. */
export interface Notify {
  /** Reminders about the next lesson. */
  lessons: boolean;
  /** The avatar thinks and talks aloud by itself. */
  lines: boolean;
  /** Notes about friends: came online, came in, left. */
  friends: boolean;
  /** The count of unread chat messages and chat sounds. */
  chat: boolean;
}

/** What flies out of a parcel a friend sent. */
export type GiftKind = 'hearts' | 'money' | 'food';
/** A parcel from a friend, waiting by the door at home until it is opened. */
export interface GiftIn {
  id: string;
  from: string;
  kind: GiftKind;
}

export interface TimerState {
  kind: 'focus' | 'break';
  until: number;
  minutes: number;
}

export interface MusicPrefs {
  track: number;
  volume: number;
  /** Files of the tracks the student does not want to hear: they are skipped. */
  hidden?: string[];
}

const pad = (n: number) => String(n).padStart(2, '0');
export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Keys of the last `n` days, oldest first, ending today. */
export function lastDays(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  d.setDate(d.getDate() - (n - 1));
  for (let i = 0; i < n; i++) {
    out.push(dayKey(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}
/** Hours slept between 'HH:MM' bedtime and 'HH:MM' wake-up (crossing midnight when needed). */
export function sleepHours(e: Pick<SleepEntry, 'bed' | 'wake'>): number {
  const [bh, bm] = e.bed.split(':').map(Number);
  const [wh, wm] = e.wake.split(':').map(Number);
  let min = wh * 60 + wm - (bh * 60 + bm);
  if (min <= 0) min += 24 * 60;
  return min / 60;
}
/** The lesson going on right now, or else the next one later today. `day` 0 = Monday. */
export function lessonNow(lessons: Lesson[], at: Date = new Date()): { lesson: Lesson; now: boolean } | null {
  const day = (at.getDay() + 6) % 7;
  const hm = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  const today = lessons.filter((l) => l.day === day).sort((a, b) => a.start.localeCompare(b.start));
  const cur = today.find((l) => l.start <= hm && hm < l.end);
  if (cur) return { lesson: cur, now: true };
  const next = today.find((l) => l.start > hm);
  return next ? { lesson: next, now: false } : null;
}
/** Only ordinary web links may be opened from the schedule. */
export function safeUrl(link: string | undefined): string | null {
  if (!link) return null;
  try {
    const u = new URL(link.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}
/** Recommended sleep per night, hours [from, to]. Source: CDC, cdc.gov/sleep/about (6–12 years: 9–12 h; 13–17: 8–10 h). */
export const SLEEP_NORM: Record<AgeGroup, [number, number]> = { kid: [9, 12], teen: [8, 10], adult: [8, 10] };

const uid = () => Math.random().toString(36).slice(2, 10);
const emptyDay = (): DayStat => ({ focusMin: 0, sessions: 0, calm: 0 });

interface AppState {
  lang: Lang;
  profile: Profile;
  room: RoomState;
  /** The room as it was before a ready-made one replaced it, so it can be brought back. */
  prevRoom: RoomState | null;
  lightMode: LightMode;
  focusMin: number;
  breakMin: number;
  timer: TimerState | null;
  stats: Record<string, DayStat>;
  lessons: Lesson[];
  sleep: SleepEntry[];
  music: MusicPrefs;
  roomName: string;
  clubs: Club[];
  friends: Friend[];
  /** The avatar keeps itself busy when nobody presses anything, and thinks aloud about the next lesson. */
  autoLife: boolean;
  /** Little warm surprises: a plane with a banner, a cat that comes to be stroked, kind words. */
  kindness: boolean;
  /** The own cat café as its owner last arranged it; null is the standard one. */
  cafe: RoomState | null;
  /** The own cinema, the same way. */
  cinema: RoomState | null;
  /** Keep the screen on while a focus timer runs or the room is open to friends. */
  keepAwake: boolean;
  /** A voice call the people in the own room are invited to (Discord, Google Meet, Zoom…); '' is none. */
  voiceLink: string;
  /** A Discord webhook of the student's own server, to post the invitation there; kept on this device only. */
  discordHook: string;
  /** The school diary the student uses (an id from content/diaries.ts); '' is none chosen. */
  diary: string;
  /** Which of the app's own messages may appear (Settings); surprises have their own switch, `kindness`. */
  notify: Notify;
  setNotify(patch: Partial<Notify>): void;
  /** The day ('YYYY-MM-DD') a parcel last went to a friend ('s:' + friend code) or came from one ('g:' + code): one a day each way. */
  giftDays: Record<string, string>;
  setGiftDay(key: string): void;
  /** Parcels friends sent that were not opened yet (oldest first). */
  gifts: GiftIn[];
  /** A friend's parcel arrived: it waits by the door at home. */
  addGift(g: Omit<GiftIn, 'id'>): void;
  /** The parcel with this id was opened. */
  takeGift(id: string): void;

  /** Keep the own café or cinema as it was arranged; null brings the standard one back. */
  setPlaceRoom(place: Place, room: RoomState | null): void;
  setKeepAwake(on: boolean): void;
  setVoiceLink(link: string): void;
  setDiscordHook(url: string): void;
  setDiary(id: string): void;
  /** Add several lessons at once (from a calendar file); those already in the schedule are left out. Returns how many were added. */
  addLessons(list: Omit<Lesson, 'id'>[]): number;
  setLang(lang: Lang): void;
  setProfile(p: Partial<Profile>): void;
  setRoom(room: RoomState): void;
  /** Replace the room with a ready-made one, keeping the old one to bring back. */
  replaceRoom(room: RoomState): void;
  /** Bring back the room that was there before the ready-made one (and keep that one in its place). */
  undoReplace(): void;
  resetRoom(): void;
  setLightMode(m: LightMode): void;
  setAutoLife(on: boolean): void;
  setKindness(on: boolean): void;
  setDurations(focusMin: number, breakMin: number): void;
  startTimer(kind: TimerState['kind'], minutes: number): void;
  /** Stop early; focus time already spent is still counted (whole minutes). */
  stopTimer(): void;
  /** Called when the timer runs out. */
  finishTimer(): void;
  addLesson(l: Omit<Lesson, 'id'>): void;
  updateLesson(id: string, l: Partial<Omit<Lesson, 'id'>>): void;
  removeLesson(id: string): void;
  setSleep(e: SleepEntry): void;
  removeSleep(date: string): void;
  logCalm(): void;
  setMusic(m: Partial<MusicPrefs>): void;
  setRoomName(name: string): void;
  /** False when the club is already on the list or the list is full. */
  addClub(c: Club): boolean;
  removeClub(code: string): void;
  /** False when the friend is already on the list or the list is full. */
  addFriend(f: Friend): boolean;
  updateFriend(code: string, patch: Partial<Friend>): void;
  removeFriend(code: string): void;
  resetAll(): void;
}

export const MAX_CLUBS = 6;
export const MAX_FRIENDS = 24;
/** Friend invites that nobody has opened yet. */
export const MAX_PENDING = 5;

const params = new URLSearchParams(location.search);
/** `?profile=2` keeps a separate save, so two "people" can be tested in one browser. */
const PROFILE_KEY = params.get('profile');
const STORAGE_KEY = 'zatyshok:v1' + (PROFILE_KEY ? ':' + PROFILE_KEY : '');

const initial = () => ({
  lang: 'uk' as Lang,
  profile: { nick: '', avatar: 'mia', age: 'teen' as AgeGroup, onboarded: false },
  room: defaultRoom(),
  prevRoom: null as RoomState | null,
  lightMode: 'auto' as LightMode,
  focusMin: 25,
  breakMin: 5,
  timer: null as TimerState | null,
  stats: {} as Record<string, DayStat>,
  lessons: [] as Lesson[],
  sleep: [] as SleepEntry[],
  /** Name of the own room on the network; a new one makes old invite links stop working. */
  roomName: '',
  music: { track: 0, volume: 0.6 } as MusicPrefs,
  clubs: [] as Club[],
  friends: [] as Friend[],
  autoLife: true,
  kindness: true,
  cafe: null as RoomState | null,
  cinema: null as RoomState | null,
  keepAwake: true,
  voiceLink: '',
  discordHook: '',
  diary: '',
  gifts: [] as GiftIn[],
  giftDays: {} as Record<string, string>,
  notify: { lessons: true, lines: true, friends: true, chat: true } as Notify,
});

function addFocus(stats: Record<string, DayStat>, minutes: number, session: boolean): Record<string, DayStat> {
  if (minutes <= 0 && !session) return stats;
  const k = dayKey();
  const d = stats[k] ?? emptyDay();
  return { ...stats, [k]: { ...d, focusMin: d.focusMin + minutes, sessions: d.sessions + (session ? 1 : 0) } };
}

/** The cats of a room saved when it had one cat ('none' or a coat). */
function catsOf(pet: unknown): Pet[] {
  if (pet === 'none') return [];
  return [{ id: 'cat-1', fur: typeof pet === 'string' && pet in FUR ? (pet as Fur) : 'orange', name: '' }];
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial(),
      setLang: (lang) => set({ lang }),
      setProfile: (p) => set({ profile: { ...get().profile, ...p } }),
      setRoom: (room) => set({ room }),
      replaceRoom: (room) => set({ room, prevRoom: get().room }),
      undoReplace: () => {
        const prev = get().prevRoom;
        if (prev) set({ room: prev, prevRoom: get().room });
      },
      resetRoom: () => set({ room: defaultRoom(get().room.pets) }),
      setLightMode: (lightMode) => set({ lightMode }),
      setAutoLife: (autoLife) => set({ autoLife }),
      setKindness: (kindness) => set({ kindness }),
      setPlaceRoom: (place, room) => set({ [place]: room }),
      setKeepAwake: (keepAwake) => set({ keepAwake }),
      setVoiceLink: (voiceLink) => set({ voiceLink }),
      setDiscordHook: (discordHook) => set({ discordHook }),
      setDiary: (diary) => set({ diary }),
      setNotify: (patch) => set({ notify: { ...get().notify, ...patch } }),
      setGiftDay: (key) => set({ giftDays: { ...get().giftDays, [key]: dayKey() } }),
      addGift: (g) => set({ gifts: [...get().gifts, { ...g, id: uid() }].slice(-12) }),
      takeGift: (id) => set({ gifts: get().gifts.filter((g) => g.id !== id) }),
      addLessons: (list) => {
        const have = new Set(get().lessons.map((l) => `${l.day}|${l.start}|${l.title.toLowerCase()}`));
        const fresh = list.filter((l) => {
          const k = `${l.day}|${l.start}|${l.title.toLowerCase()}`;
          return !have.has(k) && !!have.add(k);
        });
        set({ lessons: [...get().lessons, ...fresh.map((l) => ({ ...l, id: uid() }))] });
        return fresh.length;
      },
      setDurations: (focusMin, breakMin) => set({ focusMin, breakMin }),
      startTimer: (kind, minutes) => set({ timer: { kind, minutes, until: Date.now() + minutes * 60_000 } }),
      stopTimer: () => {
        const t = get().timer;
        if (!t) return;
        const spent = Math.floor(t.minutes - Math.max(0, t.until - Date.now()) / 60_000);
        set({ timer: null, stats: t.kind === 'focus' ? addFocus(get().stats, spent, false) : get().stats });
      },
      finishTimer: () => {
        const t = get().timer;
        if (!t) return;
        set({ timer: null, stats: t.kind === 'focus' ? addFocus(get().stats, t.minutes, true) : get().stats });
      },
      addLesson: (l) => set({ lessons: [...get().lessons, { ...l, id: uid() }] }),
      updateLesson: (id, l) => set({ lessons: get().lessons.map((x) => (x.id === id ? { ...x, ...l } : x)) }),
      removeLesson: (id) => set({ lessons: get().lessons.filter((x) => x.id !== id) }),
      setSleep: (e) => set({ sleep: [...get().sleep.filter((x) => x.date !== e.date), e].sort((a, b) => a.date.localeCompare(b.date)).slice(-120) }),
      removeSleep: (date) => set({ sleep: get().sleep.filter((x) => x.date !== date) }),
      logCalm: () => {
        const k = dayKey();
        const d = get().stats[k] ?? emptyDay();
        set({ stats: { ...get().stats, [k]: { ...d, calm: d.calm + 1 } } });
      },
      setMusic: (m) => set({ music: { ...get().music, ...m } }),
      setRoomName: (roomName) => set({ roomName }),
      addClub: (c) => {
        const clubs = get().clubs;
        if (clubs.some((x) => x.code === c.code) || clubs.length >= MAX_CLUBS) return false;
        set({ clubs: [...clubs, c] });
        return true;
      },
      removeClub: (code) => set({ clubs: get().clubs.filter((c) => c.code !== code) }),
      addFriend: (f) => {
        const friends = get().friends;
        if (friends.some((x) => x.code === f.code) || friends.length >= MAX_FRIENDS) return false;
        set({ friends: [...friends, f] });
        return true;
      },
      updateFriend: (code, patch) => set({ friends: get().friends.map((f) => (f.code === code ? { ...f, ...patch } : f)) }),
      removeFriend: (code) => set({ friends: get().friends.filter((f) => f.code !== code) }),
      resetAll: () => set({ ...initial(), lang: get().lang }),
    }),
    {
      name: STORAGE_KEY,
      version: 3,
      // v2: the room is seen from the side. A top-down room cannot be carried over, so only the room
      // starts afresh (keeping the cat); the schedule, sleep log, stats and everything else stay.
      // v3: a room can have several cats.
      migrate: (old, version) => {
        const s = { ...((old ?? {}) as Record<string, unknown>) };
        const room = s.room as (Partial<RoomState> & { pet?: unknown }) | undefined;
        const pets = catsOf(room?.pet);
        if (version < 2) s.room = defaultRoom(pets);
        else if (version < 3 && room) {
          const { pet: _, ...rest } = room;
          s.room = { ...rest, pets };
        }
        return s as unknown as AppState;
      },
    },
  ),
);

// ------------------------------------------------------------------ things that are not saved

export interface ChatMsg {
  id: string;
  from: string;
  nick: string;
  text: string;
  at: number;
  /** A note from the app itself (someone joined, a message was hidden…). */
  system?: boolean;
  self?: boolean;
  /** A file sent through the chat. It lives in this tab's memory only: `url` points at it until the room is left. */
  file?: ChatFile;
}

export interface ChatFile {
  name: string;
  type: string;
  size: number;
  /** A picture is shown right in the chat. */
  picture: boolean;
  /** Missing while the file is still arriving. */
  url?: string;
  /** 0…1 while it is being sent or received; missing when done. */
  progress?: number;
  failed?: boolean;
}

export type NetStatus = 'off' | 'connecting' | 'open' | 'closed' | 'kicked' | 'full' | 'error';

interface LiveState {
  panel: PanelId | null;
  selectedItem: string | null;
  placing: string | null;
  toast: { id: number; text: string } | null;
  net: { status: NetStatus; role: 'host' | 'guest' | null; code: string };
  peers: Record<string, AvatarNet>;
  /** Network id of the person whose room this is (null in the own room). */
  hostId: string | null;
  /** The room being visited (guests only). */
  guestRoom: RoomState | null;
  chat: ChatMsg[];
  unread: number;
  chatOpen: boolean;
  /** Club code → network id → who is online there now. */
  clubPeople: Record<string, Record<string, ClubMember>>;
  /** Codes of the clubs that may see the own open room (and come in). */
  clubShared: string[];
  /** Friend code → how that friend describes themselves while online. */
  friendsOnline: Record<string, ClubMember>;
  friendsTab: 'friends' | 'room' | Place | 'clubs';
  /** What is on the big screen of the cinema one is in; null when nothing was ever put on. */
  tv: TvState | null;
  /** The cinema's disco ball: on or off, and how many times it was flipped (the higher count wins). */
  disco: { on: boolean; n: number };
  /** The own avatar is out at a meeting place (it opened the café for friends); null at home. */
  place: Place | null;
  /** Somebody in the room was pressed on: their network id and where on the page (CSS px) the menu goes. */
  personMenu: { id: string; x: number; y: number } | null;
  /** Network ids of people whose messages, speech bubbles, voice and camera this person chose not to get. */
  muted: Record<string, true>;

  openPanel(p: PanelId | null): void;
  togglePanel(p: PanelId): void;
  showToast(text: string): void;
  pushChat(m: ChatMsg): void;
  /** Change the file of a chat message (its progress, its address once it has arrived). */
  patchFile(id: string, patch: Partial<ChatFile>): void;
  setChatOpen(open: boolean): void;
}

/** The video on the cinema screen, the same for everybody there. */
export interface TvState {
  /** YouTube video id; '' is an empty screen. */
  v: string;
  playing: boolean;
  /** Seconds into the video at the moment `at` (this device's clock, ms). */
  t: number;
  at: number;
  /** Counts the changes: the higher one wins. */
  n: number;
  /** Who changed it last. */
  by: string;
  /** The owner of the room lets everybody use the remote and show their screens (else only the owner may). */
  open?: boolean;
}

/** Files of messages that are gone no longer take up memory. */
export function forgetFiles(list: ChatMsg[]) {
  for (const m of list) if (m.file?.url) URL.revokeObjectURL(m.file.url);
}

let toastSeq = 0;
export const useLive = create<LiveState>()((set, get) => ({
  panel: null,
  selectedItem: null,
  placing: null,
  toast: null,
  net: { status: 'off', role: null, code: '' },
  peers: {},
  hostId: null,
  guestRoom: null,
  chat: [],
  unread: 0,
  chatOpen: false,
  clubPeople: {},
  clubShared: [],
  friendsOnline: {},
  friendsTab: 'friends',
  tv: null,
  disco: { on: false, n: 0 },
  place: null,
  personMenu: null,
  muted: {},

  openPanel: (panel) => set({ panel }),
  togglePanel: (p) => set({ panel: get().panel === p ? null : p }),
  showToast: (text) => {
    const id = ++toastSeq;
    set({ toast: { id, text } });
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 4200);
  },
  pushChat: (m) => {
    const all = [...get().chat, m];
    forgetFiles(all.slice(0, -80));
    set({ chat: all.slice(-80), unread: get().chatOpen || m.self ? get().unread : get().unread + 1 });
  },
  patchFile: (id, patch) => set({ chat: get().chat.map((m) => (m.id === id && m.file ? { ...m, file: { ...m.file, ...patch } } : m)) }),
  setChatOpen: (chatOpen) => set({ chatOpen, unread: chatOpen ? 0 : get().unread }),
}));
