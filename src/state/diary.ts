/**
 * The private diary: the student's own thoughts.
 *
 * It lives in this browser only, under its own key, and nothing here is ever sent anywhere: the net code never
 * reads this module. With a password the entries are stored encrypted (PBKDF2 → AES-GCM); the password and the
 * key are never stored, so a reload locks the diary again and a forgotten password cannot be restored.
 */
import { create } from 'zustand';

export interface DiaryEntry {
  id: string;
  /** When it was started, ms since epoch. */
  at: number;
  text: string;
  mood?: string;
}
export const MAX_TEXT = 4000;
export const MOODS = ['😊', '😌', '😐', '😔', '😠', '😴'];

// the same `?profile=` suffix as the main save (state/store.ts), so two people on one computer keep two diaries
const PROFILE = new URLSearchParams(location.search).get('profile');
export const DIARY_KEY = 'zatyshok:diary:v1' + (PROFILE ? ':' + PROFILE : '');
const ITERATIONS = 250_000;

interface DiaryState {
  entries: DiaryEntry[];
  /** A password is set. */
  secret: boolean;
  /** A password is set and has not been entered since the page was opened. */
  locked: boolean;
  /** The browser refused to store the diary (no room left). */
  full: boolean;
}

const enc = new TextEncoder();
const b64 = (u: Uint8Array) => {
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Can this page encrypt at all? (Not on a plain http address other than localhost.) */
export const canLock = () => !!globalThis.crypto?.subtle;

let key: CryptoKey | null = null;
let salt: Uint8Array<ArrayBuffer> | null = null;

async function derive(password: string, s: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: s, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

const clean = (list: unknown): DiaryEntry[] =>
  (Array.isArray(list) ? list : [])
    .filter((e): e is DiaryEntry => !!e && typeof e.id === 'string' && typeof e.at === 'number' && typeof e.text === 'string')
    .map((e) => ({ id: e.id, at: e.at, text: e.text.slice(0, MAX_TEXT), ...(typeof e.mood === 'string' && MOODS.includes(e.mood) ? { mood: e.mood } : {}) }));

interface Sealed {
  salt: string;
  iv: string;
  data: string;
}
function read(): { entries?: unknown; sealed?: Sealed } {
  try {
    const raw = JSON.parse(localStorage.getItem(DIARY_KEY) ?? 'null') as Record<string, unknown> | null;
    if (raw && typeof raw.salt === 'string' && typeof raw.iv === 'string' && typeof raw.data === 'string') return { sealed: raw as unknown as Sealed };
    return { entries: raw?.entries };
  } catch {
    return {};
  }
}

const first = read();
export const useDiary = create<DiaryState>(() => ({ entries: first.sealed ? [] : clean(first.entries), secret: !!first.sealed, locked: !!first.sealed, full: false }));

async function open(password: string, sealed: Sealed): Promise<{ k: CryptoKey; s: Uint8Array<ArrayBuffer>; entries: DiaryEntry[] } | null> {
  try {
    const s = unb64(sealed.salt);
    const k = await derive(password, s);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, k, unb64(sealed.data));
    return { k, s, entries: clean(JSON.parse(new TextDecoder().decode(plain))) };
  } catch {
    // a wrong password fails the AES-GCM check
    return null;
  }
}

// writes go one after another, so a slow encrypted save can never land after a newer one
let queue: Promise<void> = Promise.resolve();
let timer = 0;

async function write() {
  const st = useDiary.getState();
  // never write while locked: the entries are not in memory then
  if (st.locked) return;
  let raw: string;
  if (key && salt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(st.entries)));
    raw = JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) });
  } else raw = JSON.stringify({ v: 1, entries: st.entries });
  try {
    localStorage.setItem(DIARY_KEY, raw);
    if (st.full) useDiary.setState({ full: false });
  } catch {
    useDiary.setState({ full: true });
  }
}

/** The password is forgotten: the locked entries cannot be opened by anybody, so they go and a new diary begins. */
export function eraseDiary() {
  key = null;
  salt = null;
  localStorage.removeItem(DIARY_KEY);
  useDiary.setState({ entries: [], secret: false, locked: false, full: false });
}

/** Saves now (what is typed is kept in memory at once and written a moment later; this does not wait). */
export function flush(): Promise<void> {
  return timer ? now() : queue;
}
function later() {
  clearTimeout(timer);
  timer = window.setTimeout(() => void now(), 300);
}
function now() {
  clearTimeout(timer);
  timer = 0;
  queue = queue.then(write, write);
  return queue;
}
// shortcut: with a password the last 0.3 s of typing can miss a suddenly closed tab (encrypting is not instant), save on every key if that is ever reported
window.addEventListener('pagehide', () => void flush());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flush());
// shortcut: two tabs of the same profile overwrite each other's diary (as with the room and the schedule), merge on the `storage` event if it happens to people

/** Writes or changes an entry; `id` empty starts a new one. Returns its id. */
export function saveEntry(id: string, text: string, mood?: string): string {
  const t = text.slice(0, MAX_TEXT);
  const { entries } = useDiary.getState();
  const old = entries.find((e) => e.id === id);
  const entry: DiaryEntry = { id: old?.id ?? crypto.randomUUID(), at: old?.at ?? Date.now(), text: t, ...(mood ? { mood } : {}) };
  useDiary.setState({ entries: old ? entries.map((e) => (e === old ? entry : e)) : [entry, ...entries] });
  later();
  return entry.id;
}

export function removeEntry(id: string) {
  useDiary.setState({ entries: useDiary.getState().entries.filter((e) => e.id !== id) });
  void now();
}

/** Entries left without a word are not kept (`keep`: the one being written now). */
export function dropEmpty(keep = '') {
  const { entries } = useDiary.getState();
  const rest = entries.filter((e) => e.text.trim() || e.id === keep);
  if (rest.length === entries.length) return;
  useDiary.setState({ entries: rest });
  void now();
}

/** Opens a locked diary; false when the password is wrong. */
export async function unlock(password: string): Promise<boolean> {
  const { sealed } = read();
  const got = sealed && (await open(password, sealed));
  if (!got) return false;
  key = got.k;
  salt = got.s;
  useDiary.setState({ entries: got.entries, locked: false, secret: true });
  return true;
}

/** Locks the diary until the password is entered again. */
export async function lock() {
  if (!key) return;
  await now();
  // what could not be stored must stay in sight
  if (useDiary.getState().full) return;
  key = null;
  useDiary.setState({ entries: [], locked: true });
}

/** Is this the diary's password? */
export async function rightPassword(password: string): Promise<boolean> {
  const { sealed } = read();
  return !!sealed && !!(await open(password, sealed));
}

/** Sets or changes the password (an open diary only); `null` removes it and stores the entries as plain text. */
export async function setPassword(password: string | null) {
  if (useDiary.getState().locked) return;
  if (password) {
    salt = crypto.getRandomValues(new Uint8Array(16));
    key = await derive(password, salt);
  } else key = salt = null;
  useDiary.setState({ secret: !!password });
  await now();
}

/** The whole diary as plain text, newest first. */
export function diaryText(title: string, locale: string): string {
  const when = (at: number) => new Date(at).toLocaleString(locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [title, ...useDiary.getState().entries.map((e) => `${when(e.at)}${e.mood ? ' ' + e.mood : ''}\n${e.text}`)].join('\n\n') + '\n';
}
