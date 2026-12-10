import { player } from '../audio/player';
import { getLang } from '../i18n';
import { useApp, useLive } from '../state/store';
import type { RoomEngine } from './engine';
import type { AvatarNet, Status } from './types';

/** The running room, for panels that need to talk to it. */
export const game: { engine: RoomEngine | null } = { engine: null };
// handles for automated browser tests (tools/*.mjs): the room, and the app's state
(window as unknown as { __game: typeof game }).__game = game;
(window as unknown as { __stores: object }).__stores = { app: useApp, live: useLive };

const STATUS: Record<'uk' | 'en', Record<Status, string>> = {
  uk: { study: 'навчаюсь', rest: 'відпочиваю', break: 'перерва', sleep: 'сплю', play: 'граю', idle: '' },
  en: { study: 'studying', rest: 'resting', break: 'on a break', sleep: 'sleeping', play: 'playing', idle: '' },
};

export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Text of the little status bubble above an avatar. */
export function statusText(net: AvatarNet): string {
  const label = STATUS[getLang()][net.status] ?? '';
  if (!label) return '';
  const left = net.until ? net.until - Date.now() : 0;
  return left > 0 && (net.status === 'study' || net.status === 'break') ? `${label} ${fmtClock(left)}` : label;
}

const MSG = {
  uk: {
    focusDone: (m: number) => `Готово! ${m} хв фокусу. Час на перерву?`,
    breakDone: 'Перерва закінчилась. Продовжуємо?',
    noSeat: 'У кімнаті немає вільного стільця — таймер іде і так.',
  },
  en: {
    focusDone: (m: number) => `Done! ${m} min of focus. Time for a break?`,
    breakDone: 'Break is over. Ready to go on?',
    noSeat: 'No free seat in the room — the timer runs anyway.',
  },
};

export function startFocus(minutes: number) {
  useApp.getState().startTimer('focus', minutes);
  const e = game.engine;
  if (!e) return;
  e.setTimer(useApp.getState().timer!.until, 'study');
  if (!e.goSit(true)) useLive.getState().showToast(MSG[getLang()].noSeat);
}

export function startBreak(minutes: number) {
  useApp.getState().startTimer('break', minutes);
  const e = game.engine;
  if (!e) return;
  e.setTimer(useApp.getState().timer!.until, 'break');
  e.goSit(false);
}

export function cancelTimer() {
  useApp.getState().stopTimer();
  game.engine?.setTimer(undefined);
}

/** Put a freshly created room in step with a timer that is already running (after a reload). */
export function resumeTimer() {
  const t = useApp.getState().timer;
  const e = game.engine;
  if (!t || !e || t.until <= Date.now()) return;
  e.setTimer(t.until, t.kind === 'focus' ? 'study' : 'break');
  e.goSit(t.kind === 'focus');
}

/** Called a few times per second: finishes the timer when its time is up. */
export function tickTimer() {
  const t = useApp.getState().timer;
  if (!t || Date.now() < t.until) return;
  useApp.getState().finishTimer();
  game.engine?.setTimer(undefined);
  player.chime();
  const m = MSG[getLang()];
  if (t.kind === 'focus') {
    game.engine?.cheer();
    useLive.getState().showToast(m.focusDone(t.minutes));
    useLive.getState().openPanel('focus');
  } else useLive.getState().showToast(m.breakDone);
}
