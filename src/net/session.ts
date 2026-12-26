import type { AvatarNet, RoomState } from '../game/types';
import { sanitizeNet, type FileMeta } from './safety';

/** Small extra messages of a shared place: the cinema screen and the pointers of the people there. */
export const EXTRA_KINDS = ['tv', 'cur', 'scr', 'fx', 'av'] as const;
/** tv: the cinema screen, cur: a pointer, scr: who shows their screen, fx: the disco ball, av: whose microphone and camera are on. */
export type ExtraKind = (typeof EXTRA_KINDS)[number];
/** What a media stream carries: a shown screen, a microphone, a camera. */
export const STREAM_KINDS = ['scr', 'mic', 'cam'] as const;
export type StreamKind = (typeof STREAM_KINDS)[number];
export type CloseReason = 'kicked' | 'full' | 'host-left' | 'no-host' | 'error';

export interface SessionEvents {
  /** Connected. For the owner `code` is the full code to share; for a guest it is the code they joined with. */
  open(code: string): void;
  peers(peers: Record<string, AvatarNet>, hostId: string | null): void;
  /** The owner's room layout (guests only). */
  layout(room: unknown): void;
  chat(from: string, text: unknown): void;
  /** A whole file has come from someone in the room; what it is called and how big it is comes unchecked. */
  file(from: string, data: unknown, meta: unknown): void;
  /** A file is on its way from someone: 0…1. */
  fileProgress(from: string, meta: unknown, progress: number): void;
  /** The cinema screen changed, or somebody moved their pointer; the text comes unchecked. */
  extra(kind: ExtraKind, from: string, data: unknown): void;
  /** Somebody's screen (a cinema), voice or camera. */
  stream(from: string, stream: MediaStream, kind: StreamKind): void;
  /** One other person could not be reached (usually a strict home router); the session goes on. */
  peerFailed(): void;
  closed(reason: CloseReason): void;
}

export interface Session {
  readonly role: 'host' | 'guest';
  setSelf(net: AvatarNet): void;
  setLayout(room: RoomState): void;
  sendChat(text: string): void;
  /** Send a file to everybody in the room, straight from browser to browser; `onProgress` gets 0…1. */
  sendFile(data: ArrayBuffer, meta: FileMeta, onProgress?: (progress: number) => void): Promise<void>;
  sendExtra(kind: ExtraKind, data: string): void;
  /** Send a screen, the microphone or the camera to everybody in the room, and to whoever comes later; `null` stops it. One of each kind at a time. */
  setStream(kind: StreamKind, stream: MediaStream | null): void;
  kick(id: string): void;
  leave(): void;
}

export type SessionFactory = (role: 'host' | 'guest', code: string, ev: SessionEvents) => Session;

/**
 * Same-browser transport over BroadcastChannel (`?net=local`).
 * It exists so two tabs can be tested together without any network; it is not used by real visitors.
 */
export const createLocalSession: SessionFactory = (role, code, ev) => {
  const id = Math.random().toString(36).slice(2, 10);
  const ch = new BroadcastChannel('zatyshok-room:' + code);
  const peers: Record<string, AvatarNet> = {};
  let hostId: string | null = role === 'host' ? null : null;
  let self: AvatarNet | null = null;
  let layout: RoomState | null = null;
  let done = false;
  let answered = role === 'host';
  const post = (m: Record<string, unknown>) => !done && ch.postMessage({ ...m, from: id });
  const end = (reason: CloseReason | null) => {
    if (done) return;
    post({ t: 'bye' });
    done = true;
    ch.close();
    window.removeEventListener('pagehide', onHide);
    if (reason) ev.closed(reason);
  };
  const onHide = () => end(null);
  window.addEventListener('pagehide', onHide);

  ch.onmessage = (e) => {
    const m = e.data as { t: string; from: string; to?: string; [k: string]: unknown };
    if (done || !m || m.from === id || (m.to && m.to !== id)) return;
    if (m.t === 'hello') {
      if (self) post({ t: 'me', net: self, host: role === 'host', to: m.from });
      if (role === 'host' && layout) post({ t: 'layout', room: layout, to: m.from });
    } else if (m.t === 'me') {
      const n = sanitizeNet(m.net);
      if (!n) return;
      peers[m.from] = n;
      if (m.host) hostId = m.from;
      ev.peers({ ...peers }, hostId);
    } else if (m.t === 'layout' && role === 'guest') {
      hostId = m.from;
      if (!answered) {
        answered = true;
        ev.open(code);
      }
      ev.layout(m.room);
    } else if (m.t === 'chat') ev.chat(m.from, m.text);
    else if (m.t === 'file') ev.file(m.from, m.data, m.meta);
    else if (m.t === 'x') ev.extra(m.k as ExtraKind, m.from, m.d);
    else if (m.t === 'bye') {
      delete peers[m.from];
      ev.peers({ ...peers }, hostId);
      if (role === 'guest' && m.from === hostId) end('host-left');
    } else if (m.t === 'kick' && m.target === id) end('kicked');
  };

  setTimeout(() => {
    if (done) return;
    if (role === 'host') ev.open(code);
    post({ t: 'hello' });
  }, 0);
  if (role === 'guest') setTimeout(() => !answered && end('no-host'), 2500);

  return {
    role,
    setSelf(n) {
      self = n;
      post({ t: 'me', net: n, host: role === 'host' });
    },
    setLayout(room) {
      layout = room;
      if (role === 'host') post({ t: 'layout', room });
    },
    sendChat: (text) => void post({ t: 'chat', text }),
    sendFile: async (data, meta, onProgress) => {
      post({ t: 'file', meta, data });
      onProgress?.(1);
    },
    sendExtra: (k, d) => void post({ t: 'x', k, d }),
    // pictures and sound cannot travel between two tabs this way: the others see only the word about them
    setStream: () => undefined,
    kick: (target) => void (role === 'host' && post({ t: 'kick', target })),
    leave: () => end(null),
  };
};
