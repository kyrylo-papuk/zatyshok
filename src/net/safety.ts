import type { AvatarNet, Dir, Pose, Status } from '../game/types';
import { cleanInterests } from '../social/interests';

/**
 * What comes from other browsers is never trusted: text is tidied, avatars are rebuilt from checked fields only.
 *
 * The chat is text only, and it is always cleaned, both in what a device sends and in what it shows: links,
 * @handles and phone numbers are hidden, swear words and their forms are masked. Names (of people and cats)
 * are cleaned the same way. Files, pictures and GIFs do not go through the chat at all.
 */
export const MAX_CHAT = 2000;
/** The speech bubble over an avatar shows the start of a long message. */
export const MAX_SAY = 140;
export const MAX_NICK = 24;
/** The biggest file the transport would carry (the chat itself takes no files). */
export const MAX_FILE = 10 * 1024 * 1024;

const TLD =
  'com|net|org|ua|ru|me|gg|io|ly|app|link|xyz|info|biz|tv|cc|co|su|dev|site|online|store|shop|club|top|live|pro|fun|games|edu|gov|eu|uk|de|pl|by|kz|fm|ai|gl|sh|pw|tk|page|gd|cloud|space|website|tech|world|today|bio|mobi|icu|xxx';
const LINK = new RegExp(
  [
    '(?:https?:\\/\\/|www\\.)\\S+',
    // name.tld, also written name[.]tld or name(.)tld
    `\\b(?:[\\w-]+\\.)*[\\w-]+(?:\\s?\\[\\.\\]\\s?|\\s?\\(\\.\\)\\s?|\\.)(?:${TLD})\\b(?:\\/\\S*)?`,
    // name . com, with spaces round the dot (only the endings that are not also words)
    '\\b[\\w-]{2,}\\s\\.\\s?(?:com|net|org|ua|ru|io|gg)\\b',
    '\\byoutu\\.be\\/\\S*',
    '\\bt\\.me\\/\\S+',
    '[\\p{L}\\p{N}-]+\\.(?:укр|рф)(?![\\p{L}])(?:\\/\\S*)?',
    '\\b\\d{1,3}(?:\\.\\d{1,3}){3}\\b(?::\\d+)?(?:\\/\\S*)?',
    '(?<![\\p{L}\\p{N}])@[\\w.]{3,}',
  ].join('|'),
  'giu',
);
// a Ukrainian number (0XX and seven more digits, however they are split up) or one with a + and a country code;
// not any long run of digits: a date with a time or a sum must stay readable
const PHONE = /(?<![\d.,\/])(?:\+?3[\s\-]?8[\s\-(]*)?0(?:[\s\-().,_]{0,2}\d){9}(?!\d)|\+\d(?:[\s\-().]{0,2}\d){8,14}(?!\d)/g;

const bad = (stems: string[]) => new RegExp('(?<![\\p{L}])(?:' + stems.join('|') + ')', 'giu');
const END = '(?![\\p{L}])';
/** Looked for in the text with Latin look-alikes and digits read as Cyrillic letters. */
const BAD_CYR = bad([
  '(?:на|по|за|до|вы|ви|у|при|от|від|об|роз|раз|недо|не|ни|ні|о|а|про|пере|рас|рос|с|вс|ис|из|съ|отъ|разъ|объ|подъ)?(?:ху[йяеёєюії]|пизд|пізд|йоб|[её]бл)\\p{L}*',
  // (not Ебола, Еберт, ебоніт; and no "с" in front, or "себе" would be a swear word)
  '(?:на|по|за|до|вы|ви|у|при|от|від|об|роз|раз|недо|не|ни|ні|о|про|пере|съ|отъ|разъ|объ|подъ)?(?!ебол|еберт|ебіг|ебон)[еёєї]б[аилуеі]\\p{L}*',
  '[её]бош\\p{L}*',
  '(?:вы|ви|у)?бля[дт]\\p{L}*',
  'бля+' + END,
  'сук[аиіуо]+' + END,
  'сучк\\p{L}*',
  'сучар\\p{L}*',
  'муда[кч]\\p{L}*',
  'мудил\\p{L}*',
  'г[аоі]вн[оюаі]\\p{L}*',
  'гандон\\p{L}*',
  'гондон\\p{L}*',
  'залуп\\p{L}*',
  'шлюх\\p{L}*',
  'шалав\\p{L}*',
  'курв\\p{L}*',
  // ("підорати" is to plough a little)
  'п[иі]д[оа]р(?:ас\\p{L}*|к\\p{L}*|ск\\p{L}*|ськ\\p{L}*|ам\\p{L}*|ов|ів|[иіаеуыо])?' + END,
  'п[иі]др+' + END,
  'педик\\p{L}*',
  'мраз[ьіиео]\\p{L}*',
  'ублюд\\p{L}*',
  'чмо' + END,
  'чмошн\\p{L}*',
  'дебіл\\p{L}*',
  'дебил\\p{L}*',
  'довб[ао]й\\p{L}*',
  'долб[ао][её]\\p{L}*',
  'лайно+' + END,
  'срак\\p{L}*',
  'сра[нт]\\p{L}*',
  'жоп\\p{L}*',
  'дроч\\p{L}*',
  'порн\\p{L}*',
  // (not Нігерія)
  'н[иі]г+ер(?:ам\\p{L}*|ом|ов|ів|[аыиуіо])?' + END,
  // wishing someone harm (said to somebody: "Ромео вбив себе" is a book)
  '[ув]бий\\s+себе',
  'убей\\s+себя',
  '[ув]б[ие]йся' + END,
  'пов[іе]сься' + END,
  '[сз]дохни\\p{L}*',
]);
/** Looked for in the text with Cyrillic look-alikes and digits read as Latin letters. */
const BAD_LAT = bad([
  '(?:mother)?fuck\\p{L}*',
  '(?:bull)?shit(?!ake)\\p{L}*',
  'bitch\\p{L}*',
  'cunt\\p{L}*',
  'as+hole\\p{L}*',
  'whore\\p{L}*',
  'slut\\p{L}*',
  'nigg\\p{L}*',
  'fag+ot\\p{L}*',
  'retard\\p{L}*',
  'bastard\\p{L}*',
  'pussy(?!cat|willow)\\p{L}*',
  'dick+(?:head\\p{L}*)?' + END,
  'cock+(?:suck\\p{L}*)?' + END,
  'wank\\p{L}*',
  'twat\\p{L}*',
  'porn\\p{L}*',
  'kys+' + END,
  'kill\\s+your\\s*self',
  // transliteration
  'bl[yi][ae][dt]\\p{L}*',
  'blya+' + END,
  'suka+' + END,
  'cyka+' + END,
  'pi[zs]d\\p{L}*',
  'pid[oa]?r(?:as\\p{L}*|y|i)?' + END,
  '(?:na|po|ni|o|a)?hu[iy]+(?:a|na|nya|n[ia]\\p{L}*|ya|e\\p{L}*)?' + END,
  'ebat\\p{L}*',
  'ebal\\p{L}*',
  'eblan\\p{L}*',
  '(?:za|na|po|do|vy|ot|raz|pro|ob|u|dolbo)[jy]?[ey]b(?:[aiuln])\\p{L}*',
  'dolbo[ey]b\\p{L}*',
  'mudak\\p{L}*',
  'govn\\p{L}*',
  'debil\\p{L}*',
  'zhop\\p{L}*',
  'shl[yi]?u[hx]\\p{L}*',
]);

/** Latin letters and digits that are typed in place of Cyrillic ones ("cyka", "6ля"), and the other way round ("fuсk", "sh1t"). */
const AS_CYR: Record<string, string> = { a: 'а', c: 'с', s: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', u: 'у', k: 'к', m: 'м', h: 'н', t: 'т', i: 'і', z: 'з', d: 'д', n: 'п', '0': 'о', '1': 'і', '3': 'з', '4': 'ч', '6': 'б', '@': 'а', $: 'с' };
const AS_LAT: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', к: 'k', '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '@': 'a', $: 's' };
const LETTER = /\p{L}/u;
/** Single letters written apart, with anything at all between them: "х у й", "f.u.c.k", "с,у,к,а", "f😀u😀c😀k". */
const SPACED = /(?<![\p{L}\p{N}])\p{L}(?:[^\p{L}\p{N}]{1,3}\p{L}(?![\p{L}])){2,}/gu;
const DIGIT = /\d/;
/** Marks that are drawn on or after a letter without being one: accents put on top, the emoji-style mark. */
const MARK = /[\p{M}\ufe0f]/u;
/** The longest swear word looked for among letters written apart (and the most work one such run may cost). */
const LONGEST = 14;

/**
 * Where the swear words are, as [from, to) places in `text`. The text is read the way a person reads it:
 * look-alike letters and digits count as the letters they stand for, letters stretched out ("сууука") count
 * once, and dots or stars put between the letters are skipped; single letters written apart are read together.
 */
function badSpans(text: string, as: Record<string, string>, re: RegExp): [number, number][] {
  const n = Array.from({ length: text.length }, (_, i) => {
    const c = text[i].toLowerCase();
    // a digit stands for a letter only in front of one ("sh1t", "6ля"): "5-hit" and "сука3" keep their digits
    if (DIGIT.test(c) && !LETTER.test(text[i + 1] ?? '')) return c;
    return as[c] ?? (c.length === 1 ? c : text[i]);
  });
  const letter = n.map((c) => LETTER.test(c));
  const skip = new Array<boolean>(n.length).fill(false);
  for (let i = 0; i < n.length; i++)
    if (MARK.test(n[i]) || (i > 0 && i < n.length - 1 && !letter[i] && ".*_-'’·\u200d".includes(n[i]) && letter[i - 1] && letter[i + 1])) skip[i] = true;
  const out: [number, number][] = [];
  // read twice: with a doubled letter kept ("asshole") and with it counted once ("ссука", "fuuck")
  for (const keep of [2, 1]) {
    const drop = skip.slice();
    for (let i = 0; i < n.length; ) {
      let j = i + 1;
      while (j < n.length && letter[i] && (n[j] === n[i] || skip[j])) j++;
      let kept = 0;
      for (let k = i; k < j; k++) if (!skip[k] && ++kept > keep) drop[k] = true;
      i = j;
    }
    const map: number[] = [];
    let s = '';
    n.forEach((c, i) => {
      if (drop[i]) return;
      map.push(i);
      s += c;
    });
    for (const m of s.matchAll(re)) {
      if (!m[0]) continue;
      // the letters left out after the last one ("сукааа") belong to the word too
      let end = map[m.index + m[0].length - 1] + 1;
      while (end < n.length && drop[end]) end++;
      out.push([map[m.index], end]);
    }
  }
  // letters written apart: the shortest stretch of them that makes up a whole swear word ("ти с у к а і…")
  for (const run of n.join('').matchAll(SPACED)) {
    const at: number[] = [];
    for (let i = run.index; i < run.index + run[0].length; i++) if (letter[i]) at.push(i);
    for (let i = 0; i < at.length; i++)
      for (let j = i + 3; j <= Math.min(at.length, i + LONGEST); j++) {
        const word = at.slice(i, j).map((k) => n[k]).join('');
        const m = word.match(re);
        if (m?.[0] !== word) continue;
        out.push([at[i], at[j - 1] + 1]);
        i = j - 1;
        break;
      }
  }
  return out;
}

// control characters become a space; characters that take no room at all (zero-width ones, text-direction
// marks, the soft hyphen) are taken out, so that they cannot split a word in two (the joiner inside emoji stays)
const CONTROL = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029]', 'g');
const INVISIBLE = new RegExp('[\\u00ad\\u200b\\u200c\\u200e\\u200f\\u202a-\\u202e\\u2060-\\u2064\\ufeff]', 'g');
const JOINER_IN_WORD = /(?<=\p{L})\u200d|\u200d(?=\p{L})/gu;

export interface Cleaned {
  text: string;
  /** Something was hidden: a link or a phone number. */
  hidPrivate: boolean;
  hidBad: boolean;
}

/** Text without control characters, with single spaces, no longer than `max`. */
export function tidy(raw: unknown, max = MAX_CHAT): string {
  // (cut before anything else: nobody gets to make this device work through a megabyte; NFKC turns
  // fancy letters — ｆｕｌｌ ｗｉｄｔｈ, 𝐛𝐨𝐥𝐝 — into the plain ones they are read as)
  return (typeof raw === 'string' ? raw.slice(0, max * 2) : '').normalize('NFKC').replace(CONTROL, ' ').replace(INVISIBLE, '').replace(JOINER_IN_WORD, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** The start of a message for the bubble over the avatar. */
export const forBubble = (text: string) => (text.length > MAX_SAY ? text.slice(0, MAX_SAY - 1).trimEnd() + '…' : text);

/** Text as it may be sent and shown: no links, @handles or phone numbers, swear words masked. Emoji stay. */
export function cleanText(raw: unknown, max = MAX_SAY): Cleaned {
  let text = tidy(raw, max);
  let hidPrivate = false;
  text = text.replace(LINK, () => ((hidPrivate = true), '•••'));
  text = text.replace(PHONE, () => ((hidPrivate = true), '•••'));
  const spans = [...badSpans(text, AS_CYR, BAD_CYR), ...badSpans(text, AS_LAT, BAD_LAT)].sort((a, b) => a[0] - b[0]);
  let out = '';
  let at = 0;
  for (const [from, to] of spans) {
    // a word found twice (by both readings) is masked once
    if (from >= at) out += text.slice(at, from) + '***';
    at = Math.max(at, to);
  }
  return { text: out + text.slice(at), hidPrivate, hidBad: spans.length > 0 };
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
  const sayText = say ? cleanText(say.t, MAX_SAY).text : '';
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
    dance: typeof r.dance === 'number' ? Math.round(num(r.dance, 0, 5, 0)) || undefined : undefined,
    sat: typeof r.sat === 'number' ? num(r.sat, 0, Date.now() + 60_000, 0) || undefined : undefined,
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
