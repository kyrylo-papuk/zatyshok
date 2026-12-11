import type { AvatarNet, Dir, Pose, Status } from '../game/types';
import { cleanInterests } from '../social/interests';

/**
 * What comes from other browsers is never trusted: text is tidied, avatars and files are rebuilt from checked
 * fields only.
 *
 * Chat between friends is free: any text, links, files. A student (or a parent) can switch the "safe chat" on
 * in the settings; then links, phone numbers and @handles are hidden and common swear words are masked on that
 * device, both in what it sends and in what it shows. Names (of people and cats) are always cleaned that way.
 */
export const MAX_CHAT = 2000;
/** The speech bubble over an avatar shows the start of a long message. */
export const MAX_SAY = 140;
export const MAX_NICK = 16;
/** The biggest file that goes through the chat: it travels straight between the browsers, to each person in the room. */
export const MAX_FILE = 10 * 1024 * 1024;

const LINK = /(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:com|net|org|ua|ru|me|gg|io|ly|app|link|xyz|info|biz|tv|cc|co|su)\b(?:\/\S*)?|\bt\.me\/\S+|(?<![\p{L}\p{N}])@[\w.]{3,}/giu;
const PHONE = /(?:\+?\d[\s\-().]*){9,}/g;
const BAD = new RegExp(
  '(?<![\\p{L}])(?:' +
    [
      // uk / ru
      '(?:на|по|за|до|вы|ви|у|при|от|від|об|роз|раз|недо|не)?(?:ху[йяеёюії]|пизд|пізд|[еёєї]б[аилуеіо]|йоб|[её]бл)\\p{L}*',
      'бля[дт]\\p{L}*',
      'бля(?![\\p{L}])',
      'сук[аиіуо](?![\\p{L}])',
      'сучк\\p{L}*',
      'сучар\\p{L}*',
      'муда[кч]\\p{L}*',
      'мудил\\p{L}*',
      'г[аоі]вн[оюаі]\\p{L}*',
      'гандон\\p{L}*',
      'гондон\\p{L}*',
      'залуп\\p{L}*',
      'шлюх\\p{L}*',
      'курв\\p{L}*',
      'пид[оа]р\\p{L}*',
      'під[оа]р\\p{L}*',
      'дебіл\\p{L}*',
      'дебил\\p{L}*',
      'довб[ао]й\\p{L}*',
      'долб[ао][её]\\p{L}*',
      'лайно(?![\\p{L}])',
      'срак\\p{L}*',
      // en and transliteration
      '(?:mother)?fuck\\p{L}*',
      '(?:bull)?shit\\p{L}*',
      'bitch\\p{L}*',
      'cunt\\p{L}*',
      'asshole\\p{L}*',
      'whore\\p{L}*',
      'slut\\p{L}*',
      'nigg\\p{L}*',
      'fagg?ot\\p{L}*',
      'retard\\p{L}*',
      'bly[ae][dt]\\p{L}*',
      'suka(?![\\p{L}])',
      'pi[zs]d\\p{L}*',
      'pid[oa]r\\p{L}*',
      '(?:na|po)?hu[iy](?![\\p{L}])',
      'ebat\\p{L}*',
      'eblan\\p{L}*',
    ].join('|') +
    ')',
  'giu',
);

// control characters, zero-width characters and text-direction marks
const INVISIBLE = new RegExp('[\\u0000-\\u001f\\u007f\\u200b-\\u200f\\u2028-\\u202e]', 'g');

export interface Cleaned {
  text: string;
  /** Something was hidden: a link or a phone number. */
  hidPrivate: boolean;
  hidBad: boolean;
}

/** Text without control characters, with single spaces, no longer than `max`. */
export function tidy(raw: unknown, max = MAX_CHAT): string {
  return (typeof raw === 'string' ? raw : '').replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** A chat message as it is sent and shown: tidied only, or with the safe chat on also cleaned. */
export function chatText(raw: unknown, safe: boolean, max = MAX_CHAT): Cleaned {
  return safe ? cleanText(raw, max) : { text: tidy(raw, max), hidPrivate: false, hidBad: false };
}

/** The start of a message for the bubble over the avatar. */
export const forBubble = (text: string) => (text.length > MAX_SAY ? text.slice(0, MAX_SAY - 1).trimEnd() + '…' : text);

export function cleanText(raw: unknown, max = MAX_SAY): Cleaned {
  let text = tidy(raw, max);
  let hidPrivate = false;
  let hidBad = false;
  text = text.replace(LINK, () => ((hidPrivate = true), '•••'));
  text = text.replace(PHONE, () => ((hidPrivate = true), '•••'));
  text = text.replace(BAD, () => ((hidBad = true), '***'));
  return { text, hidPrivate, hidBad };
}

export function cleanNick(raw: unknown): string {
  const c = cleanText(raw, MAX_NICK).text.replace(/[•*]/g, '').trim();
  return c || '…';
}

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const DIRS: readonly Dir[] = ['S', 'W', 'N', 'E'];
const POSES: readonly Pose[] = ['stand', 'walk', 'sit', 'floorsit', 'sleep'];
const STATUSES: readonly Status[] = ['idle', 'study', 'rest', 'break', 'sleep', 'play'];
const AVATARS = ['mia', 'dan', 'olya', 'taras', 'ivy', 'max'];

/** Never trust what arrives from another browser: rebuild the avatar from checked fields only. */
export function sanitizeNet(raw: unknown): AvatarNet | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const say = r.say && typeof r.say === 'object' ? (r.say as Record<string, unknown>) : null;
  const sayText = say ? tidy(say.t, MAX_SAY) : '';
  return {
    nick: cleanNick(r.nick),
    avatar: oneOf(r.avatar, AVATARS, 'mia'),
    x: num(r.x, 0, 2000, 16),
    y: num(r.y, 0, 2000, 24),
    dir: oneOf(r.dir, DIRS, 'S'),
    pose: oneOf(r.pose, POSES, 'stand'),
    status: oneOf(r.status, STATUSES, 'idle'),
    item: typeof r.item === 'string' ? r.item.slice(0, 24) : undefined,
    seat: typeof r.seat === 'number' ? num(r.seat, 0, 4, 0) : undefined,
    until: typeof r.until === 'number' ? num(r.until, 0, Date.now() + 6 * 3600_000, 0) || undefined : undefined,
    emote: typeof r.emote === 'number' ? num(r.emote, 0, Date.now() + 60_000, 0) || undefined : undefined,
    say: sayText ? { t: sayText, at: num(say!.at, 0, Date.now() + 60_000, Date.now()) } : undefined,
    interests: cleanInterests(r.interests),
  };
}

export { AVATARS, STATUSES };

export interface FileMeta {
  name: string;
  /** A MIME type; anything odd becomes 'application/octet-stream'. */
  type: string;
  size: number;
}
/** Pictures shown right in the chat; every other file is only offered for download. */
const PICTURES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
export const isPicture = (type: string) => PICTURES.includes(type);

/** What is said about a file (by the sender's browser) is rebuilt from checked fields; null when it cannot be a file. */
export function cleanFileMeta(raw: unknown): FileMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const size = typeof r.size === 'number' && Number.isFinite(r.size) ? Math.floor(r.size) : 0;
  if (size <= 0 || size > MAX_FILE) return null;
  // no folders, no characters a file name cannot have, no dots in front
  const name =
    (typeof r.name === 'string' ? r.name : '')
      .replace(INVISIBLE, '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/^\.+/, '')
      .trim()
      .slice(-80) || 'file';
  const type = typeof r.type === 'string' && /^[\w.+-]{1,40}\/[\w.+-]{1,60}$/.test(r.type) ? r.type.toLowerCase() : 'application/octet-stream';
  return { name, type, size };
}

/** Allows a short burst, then about one message per second. */
export class RateLimit {
  private stamps: number[] = [];
  constructor(private max = 4, private windowMs = 5000) {}
  ok(): boolean {
    const now = Date.now();
    this.stamps = this.stamps.filter((t) => now - t < this.windowMs);
    if (this.stamps.length >= this.max) return false;
    this.stamps.push(now);
    return true;
  }
}
