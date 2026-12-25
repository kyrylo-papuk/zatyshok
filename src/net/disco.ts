/**
 * The cinema's disco ball: one switch for everybody in the hall. Anybody may flip it; a flip carries a
 * counter and the higher counter wins. The owner of the room says the state again every few seconds, so
 * that whoever comes late catches up and two flips made at the same moment settle on the owner's.
 */
import { useLive } from '../state/store';
import { net } from './index';

const wire = () => {
  const d = useLive.getState().disco;
  return JSON.stringify([d.on ? 1 : 0, d.n]);
};

export function toggleDisco() {
  const d = useLive.getState().disco;
  useLive.setState({ disco: { on: !d.on, n: d.n + 1 } });
  net.session?.sendExtra('fx', wire());
}

const last = new Map<string, number>();

export function heardDisco(from: string, raw: unknown) {
  const now = Date.now();
  // nobody flips a switch more than a few times a second
  if (typeof raw !== 'string' || raw.length > 24 || now - (last.get(from) ?? 0) < 250) return;
  last.set(from, now);
  let a: unknown;
  try {
    a = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(a) || !Number.isInteger(a[1]) || a[1] < 1) return;
  const live = useLive.getState();
  if (!live.peers[from]) return;
  const on = a[0] === 1;
  const n = a[1] as number;
  // the same counter: only the owner's word settles it
  if (n < live.disco.n || (n === live.disco.n && (from !== live.hostId || live.net.role === 'host' || on === live.disco.on))) return;
  useLive.setState({ disco: { on, n } });
}

/** A room was left or closed: the ball is off again. */
export function forgetDisco() {
  last.clear();
  if (useLive.getState().disco.n) useLive.setState({ disco: { on: false, n: 0 } });
}

setInterval(() => {
  const live = useLive.getState();
  if (net.session?.role === 'host' && live.net.status === 'open' && live.disco.n && Object.keys(live.peers).length) net.session.sendExtra('fx', wire());
}, 3000);
