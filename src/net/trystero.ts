import type { AvatarNet, RoomState } from '../game/types';
import { sanitizeNet, type FileMeta } from './safety';
import { EXTRA_KINDS, STREAM_KINDS, type CloseReason, type ExtraKind, type SessionFactory, type StreamKind } from './session';

/**
 * Real visits: browsers connect to each other directly (WebRTC). Public Nostr relays are used only
 * to find each other; the room, positions and chat never pass through or get stored on a server.
 *
 * The owner joins with the `roles` plugin as the verified admin: only they can write the layout and
 * remove people, and the code they share ("name~key") lets guests check that it really is them.
 */
const APP_ID = 'zatyshok-cozy-study-room-v1';
export const MAX_PEOPLE = 12;
const SEND_EVERY = 140;

/**
 * A TURN relay for people whose networks do not let two browsers reach each other directly (mobile internet,
 * strict school or home routers). None by default: the site owner sets VITE_TURN_URLS (comma-separated),
 * VITE_TURN_USER and VITE_TURN_PASS at build time, see ARCHITECTURE.md. What passes through a relay stays
 * encrypted between the two browsers.
 */
const turnUrls = String(import.meta.env.VITE_TURN_URLS ?? '').split(',').map((s) => s.trim()).filter((s) => /^turns?:/.test(s));
export const TURN = turnUrls.length ? { turnConfig: [{ urls: turnUrls, username: String(import.meta.env.VITE_TURN_USER ?? ''), credential: String(import.meta.env.VITE_TURN_PASS ?? '') }] } : {};

export const createTrysteroSession: SessionFactory = (role, code, ev) => {
  const peers: Record<string, AvatarNet> = {};
  let hostId: string | null = null;
  let done = false;
  let opened = false;
  let self: AvatarNet | null = null;
  let layout: RoomState | null = null;
  let leaveRoom: (() => void) | null = null;
  let sendSelf: ((target?: string) => void) | null = null;
  let writeLayout: (() => void) | null = null;
  let sendChat: ((text: string) => void) | null = null;
  let sendFile: ((data: ArrayBuffer, meta: FileMeta, onProgress?: (progress: number) => void) => Promise<void>) | null = null;
  let sendExtra: ((kind: ExtraKind, data: string) => void) | null = null;
  const extras: Partial<Record<ExtraKind, (data: string) => void>> = {};
  const shown: Partial<Record<StreamKind, MediaStream>> = {};
  let setStream: ((kind: StreamKind, stream: MediaStream | null) => void) | null = null;
  let ban: ((id: string) => void) | null = null;
  let timer = 0;
  let lastSent = 0;
  let beat = 0;
  let wait = 0;

  const end = (reason: CloseReason | null) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearInterval(beat);
    clearTimeout(wait);
    window.removeEventListener('pagehide', onHide);
    leaveRoom?.();
    if (reason) ev.closed(reason);
  };
  const onHide = () => end(null);
  window.addEventListener('pagehide', onHide);

  void (async () => {
    const { joinRoom, roles } = await import('trystero');
    if (done) return;
    const room = joinRoom({ appId: APP_ID, maxUsers: MAX_PEOPLE, identity: 'local', ...TURN, use: [roles(role === 'host' ? { selfAsAdmin: true } : undefined)] }, code);
    leaveRoom = () => void room.leave().catch(() => undefined);
    if (done) return leaveRoom();

    room.onError((e) => {
      console.warn('[zatyshok] room error:', e.code, e.message);
      if (e.code === 'room-full') end('full');
      else if (e.code === 'banned') end('kicked');
      else if (e.code === 'peer-connect-failed' || e.code === 'handshake-failed') ev.peerFailed();
      else if (e.code === 'relay-failed' || e.code === 'identity-failed' || e.code === 'plugin-failed') end('error');
    });

    const me = room.makeAction<string>('me');
    const chat = room.makeAction<string>('chat');
    const shared = room.makeState('layout', '', { maxBytes: 65_536 }); // the library's upper limit; a full room is about 5 KB

    sendSelf = (target) => {
      if (self) void me.send(JSON.stringify(self), target ? { target } : undefined).catch(() => undefined);
    };
    sendChat = (text) => void chat.send(text).catch(() => undefined);
    // files go in pieces straight to each person; the least advanced of them is the progress shown
    const file = room.makeAction<ArrayBuffer>('file');
    sendFile = (data, meta, onProgress) => {
      const sent = new Map<string, number>();
      return file.send(data, {
        metadata: { ...meta },
        onProgress: (p, ctx) => {
          sent.set(ctx.peerId, p);
          onProgress?.(Math.min(...sent.values()));
        },
      });
    };
    // the chat is text only now: a file somebody still sends (an older version of the app) is refused before it starts to arrive
    file.onReceive(() => false);
    file.onReceiveProgress((p, ctx) => ev.fileProgress(ctx.userId, ctx.metadata, p));
    file.onMessage((data, ctx) => ev.file(ctx.userId, data, ctx.metadata));
    writeLayout = () => {
      if (role === 'host' && layout) void shared.set(JSON.stringify(layout)).catch(() => undefined);
    };
    ban = (id) => void room.ban(id, { reason: 'removed by the room owner' }).catch(() => undefined);

    me.onMessage((data, ctx) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(data);
      } catch {
        return;
      }
      const n = sanitizeNet(parsed);
      if (!n) return;
      peers[ctx.userId] = n;
      ev.peers({ ...peers }, hostId);
    });
    chat.onMessage((data, ctx) => ev.chat(ctx.userId, data));
    for (const k of EXTRA_KINDS) {
      const action = room.makeAction<string>(k);
      action.onMessage((data, ctx) => ev.extra(k, ctx.userId, data));
      extras[k] = (data) => void action.send(data).catch(() => undefined);
    }
    sendExtra = (k, data) => extras[k]?.(data);
    // a shown screen, a voice, a camera: each goes to everybody here, and to each person who comes in later
    setStream = (kind, stream) => {
      const old = shown[kind];
      if (old && old !== stream) room.removeStream(old);
      if (stream) shown[kind] = stream;
      else delete shown[kind];
      if (stream && stream !== old) void room.addStream(stream, { metadata: { k: kind } }).catch(() => undefined);
    };
    room.onUserJoin((ctx) => {
      for (const k of STREAM_KINDS) if (shown[k]) void room.addStream(shown[k], { target: ctx.userId, metadata: { k } }).catch(() => undefined);
    });
    room.onPeerStream((stream, ctx) => {
      // a stream without a label comes from an older version of the app, which could only show screens
      const k = (ctx.metadata as { k?: unknown } | undefined)?.k;
      ev.stream(ctx.userId, stream, STREAM_KINDS.includes(k as StreamKind) ? (k as StreamKind) : 'scr');
    });
    room.onPeerJoin((ctx) => sendSelf?.(ctx.peerId), { replay: true });
    room.onPeerLeave((ctx) => {
      // the same person may still be here from another tab
      if (Object.values(room.getPeers()).some((p) => p.userId === ctx.userId)) return;
      delete peers[ctx.userId];
      ev.peers({ ...peers }, hostId);
      if (role === 'guest' && ctx.userId === hostId) end('host-left');
    });

    const info = await room.getSelf();
    if (done) return;
    if (role === 'host') {
      hostId = info.userId;
      opened = true;
      ev.open(info.roomId);
      writeLayout();
    } else {
      // only the verified owner can write the layout, so whoever wrote it is the owner
      shared.onChange(
        (value, ctx) => {
          if (!value) return;
          let parsed: unknown;
          try {
            parsed = JSON.parse(value);
          } catch {
            return;
          }
          hostId = ctx.userId;
          if (!opened) {
            opened = true;
            clearTimeout(wait);
            ev.open(code);
          }
          ev.layout(parsed);
          ev.peers({ ...peers }, hostId);
        },
        { replay: true },
      );
      wait = window.setTimeout(() => !opened && end('no-host'), 22_000);
    }
    sendSelf();
    // a slow heartbeat lets everyone converge even if a message was lost
    beat = window.setInterval(() => sendSelf?.(), 4000);
  })().catch((e) => {
    console.warn('[zatyshok] connection failed', e);
    end('error');
  });

  return {
    role,
    setSelf(n) {
      self = n;
      const due = SEND_EVERY - (Date.now() - lastSent);
      clearTimeout(timer);
      if (due <= 0) {
        lastSent = Date.now();
        sendSelf?.();
      } else
        timer = window.setTimeout(() => {
          lastSent = Date.now();
          sendSelf?.();
        }, due);
    },
    setLayout(room) {
      layout = room;
      writeLayout?.();
    },
    sendChat: (text) => sendChat?.(text),
    sendFile: (data, meta, onProgress) => (sendFile ? sendFile(data, meta, onProgress) : Promise.reject(new Error('not connected yet'))),
    sendExtra: (k, d) => sendExtra?.(k, d),
    setStream: (k, s) => setStream?.(k, s),
    kick: (id) => ban?.(id),
    leave: () => end(null),
  };
};
