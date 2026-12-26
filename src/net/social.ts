import { PLACES } from '../game/places';
import { PLACE_IDS, type Place, type Status } from '../game/types';
import { getLang } from '../i18n';
import { cleanInterests, INTEREST, INTERESTS } from '../social/interests';
import { dayKey, MAX_PENDING, useApp, useLive, type Club, type ClubMember, type Friend, type GiftKind } from '../state/store';
import { AVATARS, cleanNick, cleanText, RateLimit, STATUSES } from './safety';
import { TURN } from './trystero';

/**
 * Friends and clubs. Each friendship and each club has its own small meeting place ("lobby") that only
 * people with its link know about. Whoever has the app open sits in the lobbies of all their friends and
 * clubs and says there who they are: nickname, character, interests, what they are doing and, when their
 * room is open, its invite code. Nothing else is sent and nothing is stored anywhere: the lobbies use the
 * same direct browser connections as visits (Trystero); public relays only help browsers find each other.
 *
 *   friend  one-time link …/#/f/<code>/<nick>. The one who invited waits in the pair's lobby for someone
 *           who came by the link, and that person waits for the one who invited; each keeps the other's
 *           verified identity from then on and ignores anyone else who found the link. Friends see each
 *           other's open room by themselves, and the invite code goes to that one friend only.
 *   club    link …/#/c/<code>/<interest>/<name>, for any number of people; members see each other online,
 *           and the own open room only after inviting the club.
 *
 * `?net=local` swaps the network for a same-browser channel (automated tests).
 */
/** Clubs are kept out of the release: a build made with VITE_CLUBS=1 has them. Off, nothing of them is shown or connects. */
export const CLUBS = import.meta.env.VITE_CLUBS === '1';
export const GIFT_KINDS: readonly GiftKind[] = ['hearts', 'money', 'food'];

const PARAMS = new URLSearchParams(location.search);
const LOCAL = PARAMS.get('net') === 'local';
const APP_ID = 'zatyshok-clubs-v1';
const BEAT = 15_000;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const ROOM_CODE = /^[\w~.\-+=]{6,200}$/;

type Kind = 'friend' | 'club';

/** What is said in a lobby: the person, and in a friend's lobby who invited whom. */
interface Wire extends ClubMember {
  /** This one made the friend link. */
  inv?: boolean;
  /** The friend link already went to somebody else. */
  used?: boolean;
}

interface Lobby {
  /** Say who we are again, to everyone there. */
  announce(): void;
  /** Hand a parcel to the friend of this lobby; false when the friend is not there. */
  gift(kind: GiftKind): boolean;
  leave(): void;
}

const lobbies = new Map<string, Lobby>(); // key: kind + ':' + code
let status: Status = 'idle';
let started = false;

const friendOf = (code: string) => useApp.getState().friends.find((f) => f.code === code);

function cleanWire(raw: unknown): Wire | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return {
    nick: cleanNick(r.nick),
    avatar: typeof r.avatar === 'string' && AVATARS.includes(r.avatar) ? r.avatar : 'mia',
    interests: cleanInterests(r.interests),
    status: STATUSES.includes(r.status as Status) ? (r.status as Status) : 'idle',
    room: typeof r.room === 'string' && ROOM_CODE.test(r.room) ? r.room : '',
    ...(PLACE_IDS.includes(r.place as Place) ? { place: r.place as Place } : {}),
    inv: r.inv === true,
    used: r.used === true,
  };
}

/** What the own browser says about itself in one lobby, to one person there (by verified identity). */
function presence(kind: Kind, code: string, to: string): Wire {
  const { profile } = useApp.getState();
  const live = useLive.getState();
  const open = live.net.role === 'host' && live.net.status === 'open';
  const me: Wire = { nick: profile.nick, avatar: profile.avatar, interests: profile.interests ?? [], status, room: '' };
  const where = () => {
    if (me.room && live.place) me.place = live.place;
    return me;
  };
  if (kind === 'club') {
    if (open && live.clubShared.includes(code)) me.room = live.net.code;
    return where();
  }
  const f = friendOf(code);
  if (!f) return me;
  me.inv = f.mine;
  // the room goes to the friend alone, never to someone else who found the link
  if (open && f.peer === to) me.room = live.net.code;
  if (f.mine && f.peer && f.peer !== to) me.used = true;
  return where();
}

const TXT = {
  uk: {
    friends: (n: string) => `${n} тепер у твоїх друзях 🙂`,
    opened: (n: string) => `${n} відчиняє кімнату — можна зайти в гості`,
    place: (n: string, p: Place) => `${n} ${PLACES[p].uk.at} — приєднуйся ${PLACES[p].uk.emoji}`,
    used: 'Це запрошення в друзі вже використали. Попроси нове посилання.',
    gift: (n: string) => `${n} надсилає тобі подарунок 🎁 Він чекає біля дверей удома.`,
  },
  en: {
    friends: (n: string) => `${n} is now your friend 🙂`,
    opened: (n: string) => `${n} opened their room — you can visit`,
    place: (n: string, p: Place) => `${n} is ${PLACES[p].en.at} — come along ${PLACES[p].en.emoji}`,
    used: 'This friend invite has already been used. Ask for a new link.',
    gift: (n: string) => `${n} sent you a parcel 🎁 It waits by the door at home.`,
  },
};

/** Someone in a lobby said who they are. Returns true when that someone just became the friend. */
function heard(kind: Kind, code: string, who: string, w: Wire): boolean {
  const { inv, used, ...m } = w;
  const live = useLive.getState();
  if (kind === 'club') {
    useLive.setState({ clubPeople: { ...live.clubPeople, [code]: { ...(live.clubPeople[code] ?? {}), [who]: m } } });
    return false;
  }
  const f = friendOf(code);
  if (!f || (f.peer && f.peer !== who)) return false;
  // the one who invited waits for someone who came by the link, and the other way round
  if (!!inv === f.mine) return false;
  const t = TXT[getLang()];
  if (used) {
    // the one who invited is already friends with somebody else through this link
    useApp.getState().removeFriend(code);
    live.showToast(t.used);
    return false;
  }
  let fixed = false;
  if (!f.peer) {
    useApp.getState().updateFriend(code, { peer: who, nick: m.nick, avatar: m.avatar });
    live.showToast(t.friends(m.nick));
    fixed = true;
  } else if (f.nick !== m.nick || f.avatar !== m.avatar) useApp.getState().updateFriend(code, { nick: m.nick, avatar: m.avatar });
  const before = live.friendsOnline[code];
  if (m.room && (m.room !== before?.room || m.place !== before?.place) && useApp.getState().notify.friends) live.showToast(m.place ? t.place(m.nick, m.place) : t.opened(m.nick));
  useLive.setState({ friendsOnline: { ...useLive.getState().friendsOnline, [code]: m } });
  return fixed;
}

/** A parcel came through a friend's lobby: only from that friend, of a known kind, and one a day. */
function gotGift(code: string, who: string, kind: unknown) {
  const app = useApp.getState();
  const f = friendOf(code);
  if (!f?.peer || f.peer !== who || !GIFT_KINDS.includes(kind as GiftKind) || app.giftDays['g:' + code] === dayKey()) return;
  app.setGiftDay('g:' + code);
  app.addGift({ from: f.nick, kind: kind as GiftKind });
  if (app.notify.friends) useLive.getState().showToast(TXT[getLang()].gift(f.nick));
}

/** Send a friend today's parcel. 'offline': the friend is not there now; 'today': one went out already today. */
export function sendGift(code: string, kind: GiftKind): 'ok' | 'offline' | 'today' {
  const app = useApp.getState();
  if (app.giftDays['s:' + code] === dayKey()) return 'today';
  if (!GIFT_KINDS.includes(kind) || !useLive.getState().friendsOnline[code] || !lobbies.get('friend:' + code)?.gift(kind)) return 'offline';
  // shortcut: counted as sent once handed to the connection, not when the friend's browser confirms; add a receipt if parcels get lost
  app.setGiftDay('s:' + code);
  return 'ok';
}

function gone(kind: Kind, code: string, who: string) {
  const live = useLive.getState();
  if (kind === 'club') {
    if (!live.clubPeople[code]?.[who]) return;
    const club = { ...live.clubPeople[code] };
    delete club[who];
    useLive.setState({ clubPeople: { ...live.clubPeople, [code]: club } });
  } else if (friendOf(code)?.peer === who && live.friendsOnline[code]) {
    const online = { ...live.friendsOnline };
    delete online[code];
    useLive.setState({ friendsOnline: online });
  }
}

function trysteroLobby(kind: Kind, code: string): Lobby {
  let done = false;
  let leaveRoom: (() => void) | null = null;
  let announce: (() => void) | null = null;
  let gift: ((k: GiftKind) => boolean) | null = null;
  let beat = 0;
  const limits = new Map<string, RateLimit>();
  void (async () => {
    const { joinRoom } = await import('trystero');
    if (done) return;
    const room = joinRoom({ appId: APP_ID, maxUsers: kind === 'club' ? 30 : 6, identity: 'local', ...TURN }, (kind === 'club' ? 'club-' : 'pair-') + code);
    leaveRoom = () => void room.leave().catch(() => undefined);
    if (done) return leaveRoom();
    room.onError((e) => console.warn('[zatyshok] lobby:', e.code, e.message));
    const hi = room.makeAction<string>('hi');
    const parcel = room.makeAction<string>('gift');
    parcel.onMessage((data, ctx) => kind === 'friend' && gotGift(code, ctx.userId, data));
    gift = (k) => {
      const to = Object.entries(room.getPeers()).filter(([, info]) => info.userId === friendOf(code)?.peer);
      for (const [peerId] of to) void parcel.send(k, { target: peerId }).catch(() => undefined);
      return to.length > 0;
    };
    const sendTo = (peerId: string, userId: string) => void hi.send(JSON.stringify(presence(kind, code, userId)), { target: peerId }).catch(() => undefined);
    announce = () => {
      for (const [peerId, info] of Object.entries(room.getPeers())) sendTo(peerId, info.userId);
    };
    hi.onMessage((data, ctx) => {
      let rl = limits.get(ctx.userId);
      if (!rl) limits.set(ctx.userId, (rl = new RateLimit(5, 10_000)));
      if (!rl.ok() || typeof data !== 'string' || data.length > 2000) return;
      let w: Wire | null = null;
      try {
        w = cleanWire(JSON.parse(data));
      } catch {
        return;
      }
      // a friend just recognised hears from us again, now with the room
      if (w && heard(kind, code, ctx.userId, w)) sendTo(ctx.peerId, ctx.userId);
    });
    room.onPeerJoin((ctx) => sendTo(ctx.peerId, ctx.userId), { replay: true });
    room.onPeerLeave((ctx) => {
      // the same person may still be here from another tab
      if (Object.values(room.getPeers()).some((p) => p.userId === ctx.userId)) return;
      gone(kind, code, ctx.userId);
    });
    beat = window.setInterval(() => announce?.(), BEAT);
  })().catch((e) => console.warn('[zatyshok] lobby connection failed', e));
  return {
    announce: () => announce?.(),
    gift: (k) => kind === 'friend' && !!gift?.(k),
    leave() {
      done = true;
      clearInterval(beat);
      leaveRoom?.();
    },
  };
}

/** The same-browser stand-in for a person's verified identity: one per test profile. */
const localId = (() => {
  if (!LOCAL) return '';
  const k = 'zatyshok:test-id:' + (PARAMS.get('profile') ?? '');
  let v = localStorage.getItem(k);
  if (!v) localStorage.setItem(k, (v = Math.random().toString(36).slice(2, 10)));
  return v;
})();

function localLobby(kind: Kind, code: string): Lobby {
  const tab = Math.random().toString(36).slice(2, 10);
  const ch = new BroadcastChannel(`zatyshok-${kind}:${code}`);
  const known = new Map<string, string>(); // tab → identity
  let done = false;
  const post = (m: Record<string, unknown>) => !done && ch.postMessage({ ...m, from: tab, id: localId });
  const sendTo = (toTab: string, id: string) => post({ t: 'hi', p: presence(kind, code, id), to: toTab });
  ch.onmessage = (e) => {
    const m = e.data as { t: string; from: string; id: string; to?: string; p?: unknown };
    if (done || !m || m.from === tab || (m.to && m.to !== tab)) return;
    if (m.t === 'gift') return void (kind === 'friend' && gotGift(code, m.id, m.p));
    if (m.t === 'bye') {
      known.delete(m.from);
      if (![...known.values()].includes(m.id)) gone(kind, code, m.id);
      return;
    }
    // on first contact both sides say who they are, as they do when browsers meet over the network
    const first = !known.has(m.from);
    known.set(m.from, m.id);
    if (m.t === 'hello') sendTo(m.from, m.id);
    else if (m.t === 'hi') {
      const w = cleanWire(m.p);
      const fixed = !!w && heard(kind, code, m.id, w);
      if (first || fixed) sendTo(m.from, m.id);
    }
  };
  const leave = () => {
    if (done) return;
    post({ t: 'bye' });
    done = true;
    ch.close();
    window.removeEventListener('pagehide', leave);
  };
  window.addEventListener('pagehide', leave);
  setTimeout(() => post({ t: 'hello' }), 0);
  return {
    announce: () => {
      for (const [t, id] of known) sendTo(t, id);
    },
    gift(k) {
      const to = [...known].filter(([, id]) => kind === 'friend' && id === friendOf(code)?.peer);
      for (const [t] of to) post({ t: 'gift', p: k, to: t });
      return to.length > 0;
    },
    leave,
  };
}

/** Sit in the lobbies of the friends and clubs on the lists; leave those no longer there. */
function sync() {
  const { friends, clubs } = useApp.getState();
  const want = new Map<string, [Kind, string]>();
  for (const f of friends) want.set('friend:' + f.code, ['friend', f.code]);
  if (CLUBS) for (const c of clubs) want.set('club:' + c.code, ['club', c.code]);
  for (const [key, l] of lobbies) {
    if (want.has(key)) continue;
    l.leave();
    lobbies.delete(key);
    const [kind, code] = key.split(':') as [Kind, string];
    const live = useLive.getState();
    if (kind === 'club') {
      const people = { ...live.clubPeople };
      delete people[code];
      useLive.setState({ clubPeople: people, clubShared: live.clubShared.filter((c) => c !== code) });
    } else {
      const online = { ...live.friendsOnline };
      delete online[code];
      useLive.setState({ friendsOnline: online });
    }
  }
  for (const [key, [kind, code]] of want) if (!lobbies.has(key)) lobbies.set(key, (LOCAL ? localLobby : trysteroLobby)(kind, code));
}

let due = 0;
/** Tell everyone the news about oneself, a moment later so that several changes go out together. */
function announceAll() {
  clearTimeout(due);
  due = window.setTimeout(() => {
    for (const l of lobbies.values()) l.announce();
  }, 150);
}

const codes = (list: { code: string }[]) => list.map((x) => x.code).join();

/** Keep the friends and clubs connected from now on (called once, after the welcome screen). */
export function startSocial() {
  if (started) return;
  started = true;
  sync();
  useApp.subscribe((s, prev) => {
    if (codes(s.clubs) !== codes(prev.clubs) || codes(s.friends) !== codes(prev.friends)) sync();
    if (s.profile !== prev.profile) announceAll();
  });
  useLive.subscribe((s, prev) => {
    if (s.net !== prev.net || s.clubShared !== prev.clubShared || s.place !== prev.place) announceAll();
  });
}

/** The own avatar started doing something else (studying, resting, sleeping…). */
export function socialStatus(s: Status) {
  if (s === status) return;
  status = s;
  announceAll();
}

/** Let a club see the own open room, or stop that. Opening the room is up to the caller. */
export function shareRoomWith(code: string, on: boolean) {
  const cur = useLive.getState().clubShared;
  useLive.setState({ clubShared: on ? [...new Set([...cur, code])] : cur.filter((c) => c !== code) });
}

const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ALPHABET[b % ALPHABET.length]).join('');
const base = () => location.origin + location.pathname + location.search;

function decoded(s: string | undefined): string {
  try {
    return decodeURIComponent(s ?? '');
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------- clubs

export function newClub(interest: string, name: string): Club {
  return { code: randomCode(), interest: INTEREST[interest] ? interest : INTERESTS[0].id, name: cleanClubName(name) };
}

export function cleanClubName(raw: unknown): string {
  return cleanText(raw, 32).text.trim();
}

/** …/#/c/<code>/<interest>/<name>: name and interest travel in the link, so a new member knows the club at once. */
export function clubLink(c: Club): string {
  return base() + '#/c/' + [c.code, c.interest, encodeURIComponent(c.name)].join('/');
}

export function parseClubLink(input: string): Club | null {
  const m = input.trim().match(/#\/c\/([a-z0-9]{8,24})\/([a-z]+)(?:\/([^\s?#]*))?/);
  if (!m) return null;
  return { code: m[1], interest: INTEREST[m[2]] ? m[2] : INTERESTS[0].id, name: cleanClubName(decoded(m[3])) };
}

// ---------------------------------------------------------------- friends

/** A new one-time friend invite: it waits on the list until someone opens the link. Null when too many wait. */
export function newFriendInvite(): Friend | null {
  const app = useApp.getState();
  if (app.friends.filter((f) => f.mine && !f.peer).length >= MAX_PENDING) return null;
  const f: Friend = { code: randomCode(), nick: '', avatar: 'mia', peer: null, mine: true, since: Date.now() };
  return app.addFriend(f) ? f : null;
}

/** …/#/f/<code>/<nick of who invites>. */
export function friendLink(f: Friend): string {
  return base() + '#/f/' + f.code + '/' + encodeURIComponent(useApp.getState().profile.nick);
}

export function parseFriendLink(input: string): Friend | null {
  const m = input.trim().match(/#\/f\/([a-z0-9]{8,24})(?:\/([^\s?#]*))?/);
  if (!m) return null;
  return { code: m[1], nick: cleanNick(decoded(m[2])), avatar: 'mia', peer: null, mine: false, since: Date.now() };
}
