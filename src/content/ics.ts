// Calendar files (.ics, RFC 5545): the schedule comes in from Google Calendar (or any other calendar)
// and goes back out. Everything happens on the device: the file is read here and is sent nowhere.
import type { Lesson } from '../state/store';

export type NewLesson = Omit<Lesson, 'id'>;

/** The largest calendar file that is read (a few years of a busy calendar fit). */
export const MAX_ICS = 8 * 1024 * 1024;
/** No more lessons than this are taken from one file. */
export const MAX_IMPORT = 150;

export interface IcsResult {
  /** false when the text is not a calendar at all */
  calendar: boolean;
  /** events found in the file (edited single days of a series are not counted) */
  events: number;
  lessons: NewLesson[];
  /** events left out: all-day ones, one-time events outside the coming week, series that are over, cancelled ones */
  skipped: number;
  /** true when the file had more lessons than MAX_IMPORT */
  more: boolean;
}

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}
/** A date and time as written in the file, in the zone it was written for. */
interface Wall {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  zone: string; // 'utc', 'local' (no zone given: the device's own time) or an IANA name
}

const pad = (n: number) => String(n).padStart(2, '0');
const DAY_MS = 86_400_000;
const BYDAY: Record<string, number> = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };
/** Services where lessons happen; a link to one of these is taken from anywhere in the event. */
const MEETING = /(^|\.)(meet\.google\.com|zoom\.us|zoom\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|meet\.jit\.si|whereby\.com|discord\.gg|discord\.com|classroom\.google\.com)$/i;

/** Long lines are folded in the file: a line that starts with a space or a tab continues the one before. */
function unfold(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r\n|\n|\r/)) {
    if ((raw.startsWith(' ') || raw.startsWith('\t')) && out.length) out[out.length - 1] += raw.slice(1);
    else out.push(raw);
  }
  return out;
}

/** NAME;PARAM=value;PARAM="quoted: value":VALUE */
function parseLine(line: string): Prop | null {
  let quoted = false;
  let cut = -1;
  const semis: number[] = [];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ';' && !quoted) semis.push(i);
    else if (c === ':' && !quoted) {
      cut = i;
      break;
    }
  }
  if (cut < 1) return null;
  const bounds = [...semis, cut];
  const params: Record<string, string> = {};
  for (let i = 0; i + 1 < bounds.length; i++) {
    const p = line.slice(bounds[i] + 1, bounds[i + 1]);
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: line.slice(0, bounds[0]).trim().toUpperCase(), params, value: line.slice(cut + 1) };
}

const unescapeText = (s: string) => s.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** One line of plain text: no control characters, single spaces. */
const oneLine = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function parseWall(p: Prop | undefined): Wall | 'day' | null {
  if (!p) return null;
  const v = p.value.trim();
  if (p.params.VALUE === 'DATE' || /^\d{8}$/.test(v)) return 'day';
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(v);
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5], zone: m[7] ? 'utc' : p.params.TZID || 'local' };
}

const formats = new Map<string, Intl.DateTimeFormat | null>();
/** How many minutes the zone is ahead of UTC at that moment; null when the zone's name is not known here. */
function zoneOffset(zone: string, at: number): number | null {
  let f = formats.get(zone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    } catch {
      f = null;
    }
    formats.set(zone, f);
  }
  if (!f) return null;
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(at))) if (x.type !== 'literal') p[x.type] = Number(x.value);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute);
  return Math.round((wall - Math.floor(at / 60_000) * 60_000) / 60_000);
}

/** The moment (ms) a date and time written for a zone stands for. */
function moment(w: Omit<Wall, 'zone'>, zone: string): number {
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  const here = () => new Date(w.y, w.mo - 1, w.d, w.h, w.mi).getTime();
  if (zone === 'utc') return asUtc;
  if (zone === 'local') return here();
  const off = zoneOffset(zone, asUtc);
  if (off === null) return here(); // a zone name this browser does not know: read it as the device's own time
  let t = asUtc - off * 60_000;
  const again = zoneOffset(zone, t);
  if (again !== null && again !== off) t = asUtc - again * 60_000; // the first guess fell on the other side of a clock change
  return t;
}

/** 'P1DT2H30M' and the like, in minutes. */
function duration(v: string | undefined): number | null {
  const m = v && /^[+-]?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(v.trim());
  if (!m) return null;
  return (+m[1] || 0) * 7 * 1440 + (+m[2] || 0) * 1440 + (+m[3] || 0) * 60 + (+m[4] || 0);
}

function rule(v: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const part of v.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) o[part.slice(0, i).trim().toUpperCase()] = part.slice(i + 1).trim().toUpperCase();
  }
  return o;
}

function links(text: string): string[] {
  return (text.match(/https?:\/\/[^\s<>"'\\]+/gi) ?? []).map((u) => u.replace(/[),.;!?]+$/, ''));
}
function webLink(raw: string): URL | null {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch {
    return null;
  }
}
/** The link to the lesson: a meeting service found anywhere in the event, else the event's own link, else a link written as its place. */
function lessonLink(ev: Map<string, Prop>): string | undefined {
  const text = (name: string) => unescapeText(ev.get(name)?.value ?? '');
  const all = [...links(text('X-GOOGLE-CONFERENCE')), ...links(text('URL')), ...links(text('LOCATION')), ...links(text('DESCRIPTION'))];
  const meeting = all.map(webLink).find((u) => u && MEETING.test(u.hostname));
  const own = [...links(text('URL')), ...links(text('LOCATION'))].map(webLink).find(Boolean);
  const pick = meeting ?? own;
  return pick && pick.href.length <= 500 ? pick.href : undefined;
}

const EVERY = {
  uk: (n: number) => ` (раз на ${n} тиж.)`,
  en: (n: number) => ` (every ${n} wks)`,
};
const NAMELESS = { uk: 'Урок', en: 'Lesson' };

/**
 * Lessons from a calendar file. Taken: events that repeat every week (or every day) and are going on now or start
 * within a week, and one-time events of the coming 7 days. Left out: all-day events, cancelled ones, series that
 * are over, events that repeat monthly or yearly. Times are turned into the device's own time.
 */
export function parseIcs(text: string, opts: { now?: Date; lang?: 'uk' | 'en' } = {}): IcsResult {
  const now = opts.now ?? new Date();
  const lang = opts.lang ?? 'uk';
  const res: IcsResult = { calendar: false, events: 0, lessons: [], skipped: 0, more: false };
  if (!/BEGIN:VCALENDAR/i.test(text)) return res;
  res.calendar = true;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = today.getTime();
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7).getTime();
  /** The coming seven dates by weekday (Monday first), to place a weekly lesson on a real date. */
  const coming: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    coming[(d.getDay() + 6) % 7] = d;
  }

  const seen = new Set<string>();
  const out: NewLesson[] = [];
  const add = (start: number, minutes: number, title: string, link: string | undefined) => {
    const s = new Date(start);
    const day = (s.getDay() + 6) % 7;
    const begin = s.getHours() * 60 + s.getMinutes();
    const end = Math.min(begin + minutes, 23 * 60 + 59);
    if (end <= begin) return;
    const l: NewLesson = { day, start: `${pad(s.getHours())}:${pad(s.getMinutes())}`, end: `${pad(Math.floor(end / 60))}:${pad(end % 60)}`, title };
    if (link) l.link = link;
    const key = `${l.day}|${l.start}|${l.title.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(l);
  };

  const take = (ev: Map<string, Prop>) => {
    if (ev.has('RECURRENCE-ID')) return; // one changed day of a series; the series itself is counted
    res.events++;
    const start = parseWall(ev.get('DTSTART'));
    if (!start || start === 'day' || (ev.get('STATUS')?.value ?? '').trim().toUpperCase() === 'CANCELLED') return void res.skipped++;
    const first = moment(start, start.zone);

    let minutes = 45;
    const end = parseWall(ev.get('DTEND'));
    if (end && end !== 'day') minutes = Math.round((moment(end, end.zone) - first) / 60_000);
    else minutes = duration(ev.get('DURATION')?.value) ?? 45;
    if (minutes >= 1440) return void res.skipped++; // a whole day or longer is not a lesson
    if (minutes < 5) minutes = 45;

    const r = ev.has('RRULE') ? rule(ev.get('RRULE')!.value) : null;
    const every = Math.max(1, Number(r?.INTERVAL) || 1);
    let title = oneLine(unescapeText(ev.get('SUMMARY')?.value ?? '')) || NAMELESS[lang];
    const mark = r && r.FREQ === 'WEEKLY' && every > 1 ? EVERY[lang](every) : '';
    title = title.slice(0, 40 - mark.length).trim() + mark;
    const link = lessonLink(ev);

    if (!r) {
      if (first < from || first >= to) return void res.skipped++;
      return add(first, minutes, title, link);
    }
    if (r.FREQ !== 'WEEKLY' && r.FREQ !== 'DAILY') {
      // monthly and yearly events are not a weekly timetable; one that happens to start this week is taken once
      if (first < from || first >= to) return void res.skipped++;
      return add(first, minutes, title, link);
    }
    // the weekdays of the series, in the zone the event was written for
    const startDay = (new Date(Date.UTC(start.y, start.mo - 1, start.d)).getUTCDay() + 6) % 7;
    const byday = (r.BYDAY ?? '')
      .split(',')
      .map((d) => BYDAY[d.replace(/^[+-]?\d+/, '')])
      .filter((d) => d !== undefined);
    const days = byday.length ? [...new Set(byday)] : r.FREQ === 'DAILY' ? [0, 1, 2, 3, 4, 5, 6] : [startDay];
    // is the series over, or does it start later than within a week?
    if (first >= to) return void res.skipped++;
    if (r.UNTIL) {
      const u = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(r.UNTIL);
      if (u) {
        const until = u[4] === undefined ? new Date(+u[1], +u[2] - 1, +u[3] + 1).getTime() : moment({ y: +u[1], mo: +u[2], d: +u[3], h: +u[4], mi: +u[5] }, u[7] ? 'utc' : start.zone);
        if (until < from) return void res.skipped++;
      }
    }
    const count = Number(r.COUNT) || 0;
    if (count > 0) {
      const span = r.FREQ === 'DAILY' && !byday.length ? count * every : Math.ceil(count / days.length) * 7 * every;
      if (first + span * DAY_MS < from) return void res.skipped++;
    }
    for (const day of days) {
      const date = coming[day];
      add(moment({ y: date.getFullYear(), mo: date.getMonth() + 1, d: date.getDate(), h: start.h, mi: start.mi }, start.zone), minutes, title, link);
    }
  };

  let ev: Map<string, Prop> | null = null;
  let inner = 0; // alarms and the like inside an event have their own DESCRIPTION; they are passed over
  for (const line of unfold(text)) {
    if (!line) continue;
    const up = line.trim().toUpperCase();
    if (up === 'BEGIN:VEVENT' && !ev) {
      ev = new Map();
      inner = 0;
    } else if (ev && up.startsWith('BEGIN:')) inner++;
    else if (ev && up.startsWith('END:') && inner > 0) inner--;
    else if (ev && up === 'END:VEVENT') {
      take(ev);
      ev = null;
    } else if (ev && !inner) {
      const p = parseLine(line);
      if (p && !ev.has(p.name)) ev.set(p.name, p);
    }
  }

  out.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  res.more = out.length > MAX_IMPORT;
  res.lessons = out.slice(0, MAX_IMPORT);
  return res;
}

/** The device's time zone by its IANA name ('Europe/Kyiv'), or '' when the browser does not tell. */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

/** The next date (today counts) that falls on the lesson's weekday. */
function nextDate(day: number, now: Date): Date {
  const today = (now.getDay() + 6) % 7;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((day - today + 7) % 7));
}
const stamp = (d: Date, hm: string) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${hm.replace(':', '')}00`;

/** A line may be at most 75 bytes long; the rest goes on the next lines, each starting with a space. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > 75) {
      out += '\r\n ';
      bytes = 1;
    }
    out += ch;
    bytes += n;
  }
  return out;
}

/**
 * The schedule as a calendar file: every lesson is an event that repeats each week, starting from its next date.
 * Times are written for the device's time zone, so the lesson keeps its hour when the clocks change.
 */
export function exportIcs(lessons: Lesson[], opts: { now?: Date; zone?: string; name?: string } = {}): string {
  const now = opts.now ?? new Date();
  const zone = opts.zone ?? deviceZone();
  const utc = /^(utc|etc\/utc|gmt|etc\/gmt)$/i.test(zone);
  const tz = zone && !utc && /^[\w+\-/]+$/.test(zone) ? `;TZID=${zone}` : '';
  const z = utc ? 'Z' : '';
  const made = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zatyshok//Schedule//UK', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (opts.name) lines.push('X-WR-CALNAME:' + escapeText(oneLine(opts.name)));
  if (tz) lines.push('X-WR-TIMEZONE:' + zone);
  const sorted = [...lessons].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  for (const l of sorted) {
    if (!/^\d\d:\d\d$/.test(l.start) || !/^\d\d:\d\d$/.test(l.end)) continue;
    const date = nextDate(l.day, now);
    const link = l.link ? webLink(l.link)?.href : undefined;
    lines.push('BEGIN:VEVENT', `UID:${l.id.replace(/[^\w-]/g, '')}@zatyshok`, `DTSTAMP:${made}`, `DTSTART${tz}:${stamp(date, l.start)}${z}`, `DTEND${tz}:${stamp(date, l.end)}${z}`, 'RRULE:FREQ=WEEKLY', 'SUMMARY:' + escapeText(oneLine(l.title)));
    if (link) lines.push('DESCRIPTION:' + escapeText(link), 'URL:' + link);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** A link that opens Google Calendar with this lesson filled in as a weekly event; the person only has to press Save there. */
export function gcalLink(l: Lesson, opts: { now?: Date; zone?: string } = {}): string {
  const date = nextDate(l.day, opts.now ?? new Date());
  const zone = opts.zone ?? deviceZone();
  const q = new URLSearchParams({ action: 'TEMPLATE', text: oneLine(l.title), dates: `${stamp(date, l.start)}/${stamp(date, l.end)}`, recur: 'RRULE:FREQ=WEEKLY' });
  const link = l.link ? webLink(l.link)?.href : undefined;
  if (link) {
    q.set('details', link);
    q.set('location', link);
  }
  if (zone) q.set('ctz', zone);
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}

if (typeof window !== 'undefined') (window as unknown as { __ics: object }).__ics = { parseIcs, exportIcs, gcalLink, deviceZone };
