/**
 * Google for school: sign-in with a Google account, lessons from Google Calendar, homework and classes from
 * Google Classroom, a Google Meet link. See GOOGLE.md for how the site owner switches it on.
 *
 * Everything happens in the browser (Google Identity Services, the "token model"): there is no server of ours.
 * Google's script is loaded only when a Google button is pressed. The access token lives in this tab's memory:
 * it is never saved and never written to the console; a reload forgets it.
 */
import { create } from 'zustand';
import { MAX_IMPORT, type NewLesson } from '../content/ics';
import { cleanClubName } from '../net/social';
import type { Club } from '../state/store';

const S = 'https://www.googleapis.com/auth/';
/** What each button asks Google for; the name and picture come with every one of them. */
export const SCOPES = {
  profile: [S + 'userinfo.profile'],
  calendar: [S + 'calendar.events.readonly', S + 'classroom.courses.readonly'],
  homework: [S + 'classroom.courses.readonly', S + 'classroom.coursework.me.readonly'],
  classes: [S + 'classroom.courses.readonly', S + 'classroom.rosters.readonly', S + 'classroom.profile.photos'],
  meet: [S + 'meetings.space.created'],
};

/** Why something did not work, for a calm note on the screen. */
export type Fail = 'unconfigured' | 'closed' | 'blocked' | 'denied' | 'forbidden' | 'offline' | 'failed';
export class GoogleError extends Error {
  constructor(readonly why: Fail) {
    super(why);
  }
}
/** The reason out of anything thrown by the functions below. */
export const whyOf = (e: unknown): Fail => (e instanceof GoogleError ? e.why : 'failed');

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
}
interface Gsi {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    prompt?: string;
    callback(r: TokenResponse): void;
    error_callback?(e: { type?: string }): void;
  }): { requestAccessToken(): void };
  revoke(token: string, done?: () => void): void;
}
const gsi = () => (window as unknown as { google?: { accounts?: { oauth2?: Gsi } } }).google?.accounts?.oauth2;

/** The OAuth client ID of the site (GOOGLE.md); `window.__ZATYSHOK_GCID` is for the automated test. */
export const clientId = (): string => (window as unknown as { __ZATYSHOK_GCID?: string }).__ZATYSHOK_GCID || import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const configured = () => !!clientId();

export interface GoogleUser {
  name: string;
  picture: string;
}
/** Who is signed in (in this tab, until it is reloaded). */
export const useGoogle = create<{ user: GoogleUser | null }>(() => ({ user: null }));

let token = '';
let expires = 0;
let granted = new Set<string>();
let script: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (gsi()) return Promise.resolve();
  return (script ??= new Promise<void>((done, fail) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (gsi() ? done() : fail(new GoogleError('offline')));
    s.onerror = () => {
      script = null;
      s.remove();
      fail(new GoogleError('offline'));
    };
    document.head.append(s);
  }));
}

/** Only pictures from the web, over https (Classroom writes some addresses without the scheme). */
const httpsUrl = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  const s = raw.startsWith('//') ? 'https:' + raw : raw;
  return /^https:\/\/[^\s"'<>]+$/.test(s) ? s : '';
};

/** A token that covers `scopes`: the one in memory, or a new one (Google's window opens: call from a button press). */
async function ensure(scopes: string[]): Promise<string> {
  const id = clientId();
  if (!id) throw new GoogleError('unconfigured');
  if (token && Date.now() < expires && scopes.every((s) => granted.has(s))) return token;
  await loadScript();
  const want = [...new Set([...SCOPES.profile, ...scopes])];
  const r = await new Promise<TokenResponse>((done, fail) => {
    gsi()!
      .initTokenClient({
        client_id: id,
        scope: want.join(' '),
        // the account chooser the first time, afterwards only what Google still has to ask
        prompt: token ? '' : 'select_account',
        callback: done,
        error_callback: (e) => fail(new GoogleError(e?.type === 'popup_failed_to_open' ? 'blocked' : 'closed')),
      })
      .requestAccessToken();
  });
  if (r.error || !r.access_token) throw new GoogleError('denied');
  token = r.access_token;
  expires = Date.now() + (Number(r.expires_in) || 3000) * 1000 - 60_000;
  granted = new Set((r.scope ?? '').split(' '));
  // the person may untick a permission in Google's window
  if (!scopes.every((s) => granted.has(s))) throw new GoogleError('denied');
  // (only with the profile permission in hand: asking for it here again would open Google's window a second time)
  if (!useGoogle.getState().user && SCOPES.profile.every((s) => granted.has(s))) await whoAmI().catch(() => undefined);
  return token;
}

async function call<T>(url: string, scopes: string[], init?: RequestInit): Promise<T> {
  const t = await ensure(scopes);
  let r: Response;
  try {
    r = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + t, ...(init?.body ? { 'Content-Type': 'application/json' } : {}) }, referrerPolicy: 'no-referrer' });
  } catch {
    throw new GoogleError('offline');
  }
  if (r.status === 401) {
    token = '';
    throw new GoogleError('denied');
  }
  if (r.status === 403 || r.status === 404) throw new GoogleError('forbidden');
  if (!r.ok) throw new GoogleError('failed');
  return (await r.json().catch(() => ({}))) as T;
}

async function whoAmI() {
  const u = await call<{ name?: unknown; picture?: unknown }>('https://www.googleapis.com/oauth2/v3/userinfo', SCOPES.profile);
  useGoogle.setState({ user: { name: typeof u.name === 'string' ? u.name.slice(0, 60) : '', picture: httpsUrl(u.picture) } });
}

/**
 * Fetch Google's sign-in script ahead of the button press: a phone opens Google's window only when nothing
 * slow stands between the press and the window.
 */
export function preload() {
  if (configured()) void loadScript().catch(() => undefined);
}

/** Sign in with a Google account (the name and picture only). */
export async function signIn(): Promise<void> {
  await ensure(SCOPES.profile);
  if (!useGoogle.getState().user) await whoAmI();
}

/** Sign out: Google takes back every permission given to the site, the tab forgets the token. */
export function signOut() {
  if (token) gsi()?.revoke(token);
  token = '';
  expires = 0;
  granted = new Set();
  useGoogle.setState({ user: null });
}

// ---------------------------------------------------------------- Classroom

export interface Course {
  id: string;
  name: string;
  section: string;
  link: string;
  calendarId: string;
}
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

/** The active courses of the account (as a student or as a teacher). */
export async function listCourses(scopes: string[] = SCOPES.classes): Promise<Course[]> {
  const r = await call<{ courses?: Record<string, unknown>[] }>('https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=30', scopes);
  return (r.courses ?? [])
    .filter((c) => c && typeof c.id === 'string')
    .map((c) => ({ id: str(c.id, 40), name: str(c.name, 80), section: str(c.section, 40), link: httpsUrl(c.alternateLink), calendarId: str(c.calendarId) }));
}

export interface Classmate {
  name: string;
  photo: string;
}
/** Who studies in a course. Throws 'forbidden' when the school does not show the list to students. */
export async function listClassmates(courseId: string): Promise<Classmate[]> {
  const r = await call<{ students?: { profile?: { name?: { fullName?: unknown }; photoUrl?: unknown } }[] }>(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/students?pageSize=60`, SCOPES.classes);
  return (r.students ?? []).map((s) => ({ name: str(s?.profile?.name?.fullName, 60), photo: httpsUrl(s?.profile?.photoUrl) })).filter((s) => s.name);
}

/**
 * The club of a Classroom course. Its code is worked out from the course, so every classmate who presses the
 * same button lands in the same club without any link being passed around.
 * shortcut: whoever knows the course id can work the code out too (only people of the course see that id); move to a secret shared through Classroom if classes ever need to keep others out.
 */
export async function classClub(course: Course): Promise<Club> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('zatyshok-class-v1:' + course.id));
  const code = Array.from(new Uint8Array(hash).slice(0, 10), (b) => b.toString(16).padStart(2, '0')).join('');
  return { code, interest: 'books', name: cleanClubName(course.name) };
}

export interface Homework {
  id: string;
  title: string;
  course: string;
  /** ms since epoch */
  due: number;
  link: string;
}
/** Homework with a deadline still ahead, the nearest first. */
export async function listHomework(): Promise<Homework[]> {
  const courses = await listCourses(SCOPES.homework);
  const now = Date.now();
  const all = await Promise.all(
    courses.slice(0, 12).map(async (c) => {
      type Work = { id?: unknown; title?: unknown; alternateLink?: unknown; dueDate?: { year?: number; month?: number; day?: number }; dueTime?: { hours?: number; minutes?: number } };
      // a course that does not answer leaves the others on the list
      const r = await call<{ courseWork?: Work[] }>(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(c.id)}/courseWork?orderBy=dueDate%20asc&pageSize=30`, SCOPES.homework).catch((e) => {
        if (whyOf(e) === 'forbidden' || whyOf(e) === 'failed') return { courseWork: [] as Work[] };
        throw e;
      });
      return (r.courseWork ?? []).flatMap((w): Homework[] => {
        const d = w?.dueDate;
        if (!d?.year || !d.month || !d.day) return [];
        // Classroom gives the deadline in UTC; one without a time lasts to the end of that day
        const due = w.dueTime ? Date.UTC(d.year, d.month - 1, d.day, w.dueTime.hours ?? 0, w.dueTime.minutes ?? 0) : new Date(d.year, d.month - 1, d.day, 23, 59).getTime();
        return due > now ? [{ id: c.id + '/' + str(w.id, 40), title: str(w.title, 80), course: c.name, due, link: httpsUrl(w.alternateLink) }] : [];
      });
    }),
  );
  return all
    .flat()
    .sort((a, b) => a.due - b.due)
    .slice(0, 12);
}

// ---------------------------------------------------------------- Calendar

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The lessons of the coming seven days from the own Google Calendar and the calendars of the Classroom courses,
 * ready for the schedule (`addLessons`, the same way a calendar file comes in). All-day and day-long events are left out.
 */
export async function calendarLessons(nameless: string): Promise<{ lessons: NewLesson[]; skipped: number; more: boolean }> {
  // an account without Classroom still has its own calendar
  const courses = await listCourses(SCOPES.calendar).catch((e) => {
    if (whyOf(e) === 'forbidden' || whyOf(e) === 'failed') return [] as Course[];
    throw e;
  });
  const ids = [...new Set(['primary', ...courses.map((c) => c.calendarId).filter(Boolean)])];
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  const q = `?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(from.toISOString())}&timeMax=${encodeURIComponent(to.toISOString())}`;
  type Ev = { summary?: unknown; status?: unknown; hangoutLink?: unknown; start?: { dateTime?: string }; end?: { dateTime?: string } };
  const lists = await Promise.all(
    ids.map((id) =>
      call<{ items?: Ev[] }>(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events${q}`, SCOPES.calendar).catch((e) => {
        if (id !== 'primary' && (whyOf(e) === 'forbidden' || whyOf(e) === 'failed')) return { items: [] as Ev[] };
        throw e;
      }),
    ),
  );
  const seen = new Set<string>();
  const out: NewLesson[] = [];
  let skipped = 0;
  for (const ev of lists.flatMap((l) => l.items ?? [])) {
    const s = new Date(ev?.start?.dateTime ?? NaN);
    const e = new Date(ev?.end?.dateTime ?? NaN);
    const begin = s.getHours() * 60 + s.getMinutes();
    let minutes = Math.round((e.getTime() - s.getTime()) / 60_000);
    if (!(minutes >= 5)) minutes = 45;
    const end = Math.min(begin + minutes, 23 * 60 + 59);
    if (isNaN(s.getTime()) || ev.status === 'cancelled' || minutes >= 1440 || s < from || s >= to || end <= begin) {
      skipped++;
      continue;
    }
    const l: NewLesson = { day: (s.getDay() + 6) % 7, start: `${pad(s.getHours())}:${pad(s.getMinutes())}`, end: `${pad(Math.floor(end / 60))}:${pad(end % 60)}`, title: str(ev.summary).replace(/\s+/g, ' ').trim().slice(0, 40) || nameless };
    const link = httpsUrl(ev.hangoutLink);
    if (link) l.link = link;
    const key = `${l.day}|${l.start}|${l.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(l);
  }
  out.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  return { lessons: out.slice(0, MAX_IMPORT), skipped, more: out.length > MAX_IMPORT };
}

// ---------------------------------------------------------------- Meet

/**
 * A new Google Meet call; its link (https://meet.google.com/…), or null when it did not work out
 * (Google is not set up, the window was closed, the school does not allow it). Call it from a button press.
 */
export async function createMeet(): Promise<string | null> {
  try {
    const r = await call<{ meetingUri?: unknown }>('https://meet.googleapis.com/v2/spaces', SCOPES.meet, { method: 'POST', body: '{}' });
    const link = httpsUrl(r.meetingUri);
    return link.startsWith('https://meet.google.com/') ? link : null;
  } catch {
    return null;
  }
}

// a handle for the automated browser test (tools/google-test.mjs)
(window as unknown as { __google: object }).__google = { createMeet, classClub, configured };
