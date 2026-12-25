/**
 * The cinema screen and the pointers of the people in front of it.
 *
 * The screen has one state for everybody in the room: which YouTube video, playing or paused, and where in
 * it. Anybody may change it; a change carries a counter, and the higher counter wins. Every few seconds the
 * owner of the room says the state again, so that whoever comes late (or missed a message) catches up, and
 * two changes made at the same moment settle on the owner's.
 *
 * Screens: up to four people may show their own screen there at once. Who shows one is said in a small message
 * (repeated every few seconds, for those who come late); the picture itself goes as a media stream straight from
 * browser to browser.
 *
 * Pointers: while more than one person is in a cinema, each browser tells the others where its pointer is,
 * about twenty times a second, straight from browser to browser. Nothing of this is stored anywhere.
 */
import { create } from 'zustand';
import { useApp, useLive, type TvState } from '../state/store';
import { net } from './index';
import { RateLimit } from './safety';
import type { ExtraKind } from './session';

/** Seconds into the video right now. */
export const tvPos = (tv: TvState, now = Date.now()) => (tv.playing ? tv.t + (now - tv.at) / 1000 : tv.t);

const ID = /^[\w-]{11}$/;

/** The video id (and the second to start at) of a YouTube link; null when it is not one. */
export function parseYouTube(raw: string): { id: string; t: number } | null {
  let s = raw.trim();
  if (ID.test(s)) return { id: s, t: 0 };
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/);
    id = m ? m[1] : u.pathname === '/watch' ? (u.searchParams.get('v') ?? '') : '';
  }
  if (!ID.test(id)) return null;
  // "t=90", "t=90s", "t=1m30s", "start=90"
  const at = u.searchParams.get('t') ?? u.searchParams.get('start') ?? '';
  const m = at.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  const t = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
  return { id, t: Math.min(t, 86_400) };
}

const wire = (tv: TvState) => JSON.stringify([tv.v, tv.playing ? 1 : 0, Math.round(tvPos(tv) * 10) / 10, tv.n]);

/** Change what is on the screen, for everybody in the room. A new video starts playing from `t` (or the start). */
export function tvSet(p: { v?: string; playing?: boolean; t?: number }) {
  const cur = useLive.getState().tv;
  const fresh = p.v !== undefined && p.v !== (cur?.v ?? '');
  const next: TvState = {
    v: p.v ?? cur?.v ?? '',
    playing: fresh ? !!p.v : (p.playing ?? cur?.playing ?? false),
    t: Math.max(0, p.t ?? (fresh || !cur ? 0 : tvPos(cur))),
    at: Date.now(),
    n: (cur?.n ?? 0) + 1,
    by: useApp.getState().profile.nick,
  };
  useLive.setState({ tv: next });
  net.session?.sendExtra('tv', wire(next));
}

const tvLimits = new Map<string, RateLimit>();
const curLimits = new Map<string, RateLimit>();
const limit = (map: Map<string, RateLimit>, from: string, max: number, ms: number) => {
  let rl = map.get(from);
  if (!rl) map.set(from, (rl = new RateLimit(max, ms)));
  return rl.ok();
};

function heardTv(from: string, raw: unknown) {
  if (!limit(tvLimits, from, 12, 5000) || typeof raw !== 'string' || raw.length > 80) return;
  let a: unknown;
  try {
    a = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(a)) return;
  const [v, p, t, n] = a as unknown[];
  if (typeof v !== 'string' || (v && !ID.test(v)) || typeof t !== 'number' || !(t >= 0 && t <= 86_400) || !Number.isInteger(n) || (n as number) < 1) return;
  const live = useLive.getState();
  const who = live.peers[from];
  if (!who) return;
  const cur = live.tv;
  const next: TvState = { v, playing: p === 1 && !!v, t, at: Date.now(), n: n as number, by: who.nick };
  if (cur && next.n < cur.n) return;
  if (cur && next.n === cur.n) {
    // the same change counter: only the owner's word settles it, and only when it really differs
    const same = cur.v === next.v && cur.playing === next.playing && Math.abs(tvPos(cur) - next.t) < 2;
    if (from !== live.hostId || live.net.role === 'host' || same) return;
    next.by = cur.by;
  }
  useLive.setState({ tv: next });
}

/** Where somebody's pointer is: over the screen (0…1000 across and down it) or in the room (room units). */
export interface Pointer {
  onScreen: boolean;
  x: number;
  y: number;
  at: number;
}
export const pointers = new Map<string, Pointer>();
let pointerShown: (() => void) | null = null;
/** The view that draws the pointers asks to be told when one moved. */
export const onPointers = (f: (() => void) | null) => void (pointerShown = f);

function heardCur(from: string, raw: unknown) {
  if (!limit(curLimits, from, 40, 1000) || typeof raw !== 'string' || raw.length > 40) return;
  let a: unknown;
  try {
    a = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(a) || !useLive.getState().peers[from]) return;
  const [s, x, y] = a as unknown[];
  if (typeof x !== 'number' || typeof y !== 'number' || !(x >= 0 && x <= 1000) || !(y >= 0 && y <= 1000)) return;
  pointers.set(from, { onScreen: s === 1, x, y, at: Date.now() });
  pointerShown?.();
}

let curSent = 0;
let curTimer = 0;
let curNext = '';
/**
 * Tell the others where the own pointer is: at most twenty times a second, only when somebody is there, and
 * always the spot it came to rest at.
 */
export function sendPointer(onScreen: boolean, x: number, y: number) {
  if (!net.session || !Object.keys(useLive.getState().peers).length) return;
  curNext = JSON.stringify([onScreen ? 1 : 0, Math.round(x), Math.round(y)]);
  if (curTimer) return;
  curTimer = window.setTimeout(() => {
    curTimer = 0;
    curSent = performance.now();
    net.session?.sendExtra('cur', curNext);
  }, Math.max(0, 50 - (performance.now() - curSent)));
}

// ---------------------------------------------------------------- shown screens

/** A screen somebody shows; `id` is '' for the own one. The picture may come a moment after the word about it. */
export interface Share {
  id: string;
  since: number;
  stream: MediaStream | null;
}
export const MAX_SHARES = 4;
/** The screens on show, the earliest first. */
export const useShares = create<{ list: Share[] }>(() => ({ list: [] }));
/** Can this browser show its screen (phones cannot)? */
export const canShare = () => !!navigator.mediaDevices?.getDisplayMedia;

const FULL = { uk: 'Уже показують чотири екрани. Спробуй, коли хтось закінчить.', en: 'Four screens are shown already. Try again when somebody stops.' };
let mine: { stream: MediaStream; since: number } | null = null;
const said = new Map<string, { since: number; at: number }>();
const streams = new Map<string, MediaStream>();
const scrLimits = new Map<string, RateLimit>();
const tellFull = () => useLive.getState().showToast(FULL[useApp.getState().lang]);

/** Works the list out again: people who left or fell silent drop off; the earliest four stay. */
function publish() {
  const peers = useLive.getState().peers;
  const now = Date.now();
  const all: Share[] = [];
  for (const [id, s] of said) {
    if (peers[id] && now - s.at < 10_000) all.push({ id, since: s.since, stream: streams.get(id) ?? null });
    else {
      said.delete(id);
      streams.delete(id);
    }
  }
  if (mine) all.push({ id: '', since: mine.since, stream: mine.stream });
  all.sort((a, b) => a.since - b.since || a.id.localeCompare(b.id));
  // two people started at the same moment and this one came fifth: it gives way, the same on every screen
  if (mine && all.findIndex((s) => !s.id) >= MAX_SHARES) {
    stopShare();
    return tellFull();
  }
  const list = all.slice(0, MAX_SHARES);
  const cur = useShares.getState().list;
  if (list.length !== cur.length || list.some((s, i) => s.id !== cur[i].id || s.since !== cur[i].since || s.stream !== cur[i].stream)) useShares.setState({ list });
}

/** Show the own screen to everybody in the room. Call it from a button press: the browser asks what to show. */
export async function startShare(): Promise<boolean> {
  if (mine) return true;
  const full = () => useShares.getState().list.length >= MAX_SHARES;
  if (!canShare()) return false;
  if (full()) return tellFull(), false;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: { max: 1280 }, height: { max: 720 }, frameRate: { max: 15 } }, audio: true });
  } catch {
    // the person closed the browser's window, or the browser refused
    return false;
  }
  if (mine || full()) {
    stream.getTracks().forEach((t) => t.stop());
    if (!mine) tellFull();
    return !!mine;
  }
  mine = { stream, since: Date.now() };
  // the browser's own "stop sharing" bar
  stream.getVideoTracks()[0]?.addEventListener('ended', stopShare);
  net.session?.shareStream(stream);
  net.session?.sendExtra('scr', JSON.stringify([1, mine.since]));
  publish();
  return true;
}

export function stopShare() {
  if (!mine) return;
  const { stream } = mine;
  mine = null;
  stream.getTracks().forEach((t) => t.stop());
  net.session?.shareStream(null);
  net.session?.sendExtra('scr', '[0]');
  publish();
}

function heardScr(from: string, raw: unknown) {
  if (!limit(scrLimits, from, 8, 5000) || typeof raw !== 'string' || raw.length > 40) return;
  let a: unknown;
  try {
    a = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(a) || !useLive.getState().peers[from]) return;
  const [on, since] = a as unknown[];
  if (on !== 1) {
    if (said.delete(from)) {
      streams.delete(from);
      publish();
    }
    return;
  }
  if (typeof since !== 'number' || !(since > 0)) return;
  const now = Date.now();
  const cur = said.get(from);
  // the first word about when it started stands, and nobody starts ahead of now
  said.set(from, { since: cur?.since ?? Math.min(since, now), at: now });
  if (!cur) publish();
}

/** The picture of somebody's screen has come (or come again). */
export function heardStream(from: string, stream: MediaStream) {
  if (!(stream instanceof MediaStream) || (!streams.has(from) && streams.size >= 16)) return;
  streams.set(from, stream);
  publish();
}

export function heardExtra(kind: ExtraKind, from: string, data: unknown) {
  if (kind === 'tv') heardTv(from, data);
  else if (kind === 'cur') heardCur(from, data);
  else if (kind === 'scr') heardScr(from, data);
}

/** A room was left or closed: nothing of its screen or pointers stays. */
export function forgetTv() {
  tvLimits.clear();
  curLimits.clear();
  pointers.clear();
  pointerShown?.();
  stopShare();
  scrLimits.clear();
  said.clear();
  streams.clear();
  publish();
  if (useLive.getState().tv) useLive.setState({ tv: null });
}

// the owner says the state of the screen again every few seconds
setInterval(() => {
  const live = useLive.getState();
  if (net.session?.role === 'host' && live.net.status === 'open' && live.tv && Object.keys(live.peers).length) net.session.sendExtra('tv', wire(live.tv));
  // …and whoever shows a screen says so again
  if (mine) net.session?.sendExtra('scr', JSON.stringify([1, mine.since]));
  if (mine || said.size) publish();
}, 3000);

// handles for automated browser tests (tools/cinema-test.mjs)
(window as unknown as { __tv: object }).__tv = { tvSet, tvPos, parseYouTube, pointers, startShare, stopShare, heardExtra, shares: () => useShares.getState().list.map((s) => ({ id: s.id, since: s.since, picture: !!s.stream })) };
