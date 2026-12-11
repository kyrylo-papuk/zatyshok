// Keeps the screen on while it matters. A phone that dims and locks puts the page to sleep: the focus timer
// is out of sight and friends lose the connection to the room. The browser lets go of the screen by itself
// when the page is hidden; it is asked again when the page comes back.
import { useApp, useLive } from '../state/store';

interface Sentinel {
  release(): Promise<void>;
  addEventListener(type: 'release', fn: () => void): void;
}
type WakeNavigator = Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } };

let lock: Sentinel | null = null;
let asking = false;

/** A focus timer is running or the room is open to friends, the page is on the screen, and the switch is on. */
function needed(): boolean {
  const app = useApp.getState();
  if (!app.keepAwake || document.visibilityState !== 'visible') return false;
  return (!!app.timer && app.timer.until > Date.now()) || useLive.getState().net.status === 'open';
}

async function letGo() {
  const held = lock;
  lock = null;
  try {
    await held?.release();
  } catch {
    // already let go
  }
}

async function check() {
  const api = (navigator as WakeNavigator).wakeLock;
  if (!api) return;
  const want = needed();
  if (!want && lock) return letGo();
  if (!want || lock || asking) return;
  asking = true;
  try {
    const got = await api.request('screen');
    got.addEventListener('release', () => {
      if (lock === got) lock = null;
    });
    lock = got;
  } catch {
    // the browser said no (a battery saver, for one): the screen simply behaves as usual
  }
  asking = false;
  if (lock && !needed()) void letGo(); // things changed while the browser was answering
}

let started = false;
export function watchWake() {
  if (started || typeof document === 'undefined') return;
  started = true;
  let was = '';
  const maybe = () => {
    // the stores change many times a second; only a change in what matters here is acted on
    const app = useApp.getState();
    const now = `${app.keepAwake}|${app.timer?.until ?? 0}|${useLive.getState().net.status}|${document.visibilityState}`;
    if (now === was) return;
    was = now;
    void check();
  };
  useApp.subscribe(maybe);
  useLive.subscribe(maybe);
  document.addEventListener('visibilitychange', maybe);
  setInterval(() => void check(), 30_000); // a timer runs out without any of the above changing
  maybe();
}
