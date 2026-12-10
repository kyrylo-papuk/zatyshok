import type { AvatarNet, Dir, Pose, Status } from '../game/types';
import { cleanInterests } from '../social/interests';

/**
 * Chat safety for young users. Nothing here is perfect — it is a first line of defence:
 * links, phone numbers and @handles are hidden, common swear words are masked, messages are short.
 */
export const MAX_CHAT = 200;
export const MAX_NICK = 16;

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

export function cleanText(raw: unknown, max = MAX_CHAT): Cleaned {
  let text = typeof raw === 'string' ? raw : '';
  // strip control characters and collapse whitespace
  text = text.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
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
  const sayText = say ? cleanText(say.t).text : '';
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
