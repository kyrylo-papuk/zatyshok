import { dayKey, lessonNow, useApp } from '../state/store';
import { game } from './controller';
import { LINES, pickOne } from './lines';

/**
 * The room's own little life, ticked twice a second from App.
 *
 * - The avatar thinks aloud about the next lesson: about half an hour before, ten minutes before, five minutes
 *   before and when it starts (at those two an idle avatar sits down at the desk and stays there until the
 *   lesson ends). Only this screen sees the thought.
 * - Now and then a warm surprise: a little plane crosses the window with a banner, a cat comes over to be
 *   stroked and "purrs" a kind word, a kind word floats over the room, the avatar cheers itself on,
 *   or a parcel is left by the door with something silly and warm inside (it waits until it is opened).
 *   The first one comes a minute after the room opens, then one every five minutes; never while a focus
 *   timer runs, while the room is being arranged, while visiting, or when the tab is hidden: then it
 *   waits for the next free moment.
 */
const thought = new Set<string>();
let nextSurprise = 0;

export type Surprise = 'plane' | 'cat' | 'kind' | 'self' | 'parcel';
const WEIGHTS: [Surprise, number][] = [['plane', 3], ['cat', 3], ['kind', 2], ['self', 1.5], ['parcel', 3]];
const FIRST = 60_000;
const EVERY = 5 * 60_000;

export function tickLife() {
  const e = game.engine;
  if (!e) return;
  const s = useApp.getState();
  const L = LINES[s.lang];
  if (s.autoLife && s.notify.lessons) {
    const cur = lessonNow(s.lessons);
    if (cur) {
      const [h, m] = cur.lesson.start.split(':').map(Number);
      const d = new Date();
      const mins = h * 60 + m - (d.getHours() * 60 + d.getMinutes());
      const mark = cur.now ? (mins >= -2 ? 'now' : '') : mins >= 26 && mins <= 30 ? '30' : mins >= 8 && mins <= 10 ? '10' : mins >= 1 && mins <= 5 ? '5' : '';
      const key = `${cur.lesson.id}|${dayKey()}|${mark}`;
      if (mark && !thought.has(key)) {
        thought.add(key);
        e.think(mark === 'now' ? L.now(cur.lesson.title) : L.soon(mins, cur.lesson.title));
        // five minutes before and at the start: an idle avatar goes to the desk and studies till the lesson ends
        if (mark === '5' || mark === 'now') {
          const [eh, em] = cur.lesson.end.split(':').map(Number);
          e.lessonSoon(Math.max(60, (eh * 60 + em - (d.getHours() * 60 + d.getMinutes())) * 60));
        }
      }
    }
  }
  if (!s.kindness) return;
  const now = Date.now();
  if (!nextSurprise) nextSurprise = now + FIRST;
  if (now < nextSurprise) return;
  if (document.visibilityState !== 'visible' || s.timer || !e.canMoment()) {
    nextSurprise = now + 15_000;
    return;
  }
  nextSurprise = now + EVERY;
  shown.push(surprise());
}

/** Shows one surprise (`kind` asks for one; tests use it). Returns the one shown. */
export function surprise(kind?: Surprise): Surprise | '' {
  const e = game.engine;
  if (!e) return '';
  const L = LINES[useApp.getState().lang];
  let first = kind;
  if (!first) {
    // a parcel that still waits by the door is not joined by a second one
    const list = WEIGHTS.filter(([k]) => (k !== 'cat' || e.hasPets) && (k !== 'parcel' || !e.giftWaiting));
    let r = Math.random() * list.reduce((sum, [, w]) => sum + w, 0);
    first = list.find(([, w]) => (r -= w) < 0)?.[0] ?? 'kind';
  }
  if (first === 'parcel' && e.leaveGift(pickOne(L.parcel))) return 'parcel';
  if (first === 'plane' && e.flyBy(pickOne(L.banner))) return 'plane';
  if (first === 'cat' && e.catVisit(pickOne(L.kind))) return 'cat';
  if (first === 'self') {
    e.think(pickOne(L.self));
    return 'self';
  }
  // the plane cannot be seen (night, space) or there is no cat: a kind word instead
  e.moment(pickOne(L.kind));
  return 'kind';
}

/** The surprises that came by the clock, for automated tests. */
const shown: string[] = [];
(window as unknown as { __life: unknown }).__life = { surprise, shown };
