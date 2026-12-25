import { useEffect, useMemo, useRef, useState } from 'react';
import { useTr } from '../i18n';
import { onPointers, parseYouTube, pointers, sendPointer, tvPos, tvSet } from '../net/tv';
import { useLive } from '../state/store';
import { VoiceButton } from './Chat';
import { cx, Icon } from './kit';

const L = {
  uk: {
    screen: 'Кіноекран',
    lead: 'Встав посилання на відео з YouTube — воно піде для всіх у залі одночасно. Пауза й перемотування теж спільні.',
    youtube: 'Увімкнути YouTube',
    call: 'Додати дзвінок',
    callNote: 'Discord, Google Meet, Zoom, Teams — щоб чути одне одного',
    ph: 'Посилання на відео YouTube',
    go: 'Дивитися',
    bad: 'Це не схоже на посилання на відео YouTube.',
    play: 'Грати',
    pause: 'Пауза',
    back: 'На 10 секунд назад',
    fwd: 'На 10 секунд вперед',
    seek: 'Місце у відео',
    mute: 'Вимкнути звук у себе',
    unmute: 'Увімкнути звук у себе',
    big: 'На весь зал',
    small: 'Зменшити екран',
    change: 'Інше відео',
    stop: 'Вимкнути екран',
    stopAsk: 'Вимкнути відео для всіх у залі?',
    silent: 'Увімкнути звук',
    error: 'Це відео не можна показати тут. Спробуй інше.',
    cancel: 'Скасувати',
    by: (n: string) => `останній натискав пульт: ${n}`,
  },
  en: {
    screen: 'Cinema screen',
    lead: 'Paste a link to a YouTube video — it plays for everybody here at the same moment. Pausing and seeking are shared too.',
    youtube: 'Put on YouTube',
    call: 'Add a call',
    callNote: 'Discord, Google Meet, Zoom, Teams — to hear each other',
    ph: 'Link to a YouTube video',
    go: 'Watch',
    bad: 'This does not look like a link to a YouTube video.',
    play: 'Play',
    pause: 'Pause',
    back: 'Back 10 seconds',
    fwd: 'Forward 10 seconds',
    seek: 'Position in the video',
    mute: 'Mute for yourself',
    unmute: 'Unmute for yourself',
    big: 'Fill the room',
    small: 'Make the screen smaller',
    change: 'Another video',
    stop: 'Switch the screen off',
    stopAsk: 'Switch the video off for everybody here?',
    silent: 'Turn the sound on',
    error: 'This video cannot be shown here. Try another one.',
    cancel: 'Cancel',
    by: (n: string) => `last to use the remote: ${n}`,
  },
};

const ORIGIN = 'https://www.youtube-nocookie.com';
const clock = (s: number) => {
  s = Math.max(0, Math.floor(s));
  const m = Math.floor(s / 60) % 60;
  const h = Math.floor(s / 3600);
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s % 60).padStart(2, '0');
};

/**
 * The YouTube player of the screen. The video sits in YouTube's own frame; this page tells it to play, pause
 * and seek by messages (the same ones YouTube's iframe_api script sends, so no script of theirs runs in this
 * page). The frame takes no clicks: the buttons under it are the app's own, so every press goes to everybody.
 * shortcut: the message format is not a documented contract; if YouTube changes it, load their iframe_api instead.
 */
function usePlayer(v: string, frame: React.RefObject<HTMLIFrameElement | null>) {
  const [ui, setUi] = useState({ pos: 0, duration: 0, muted: false, silent: false, error: false });
  const cmd = useRef<(func: string, args?: unknown[]) => void>(() => undefined);
  useEffect(() => {
    setUi({ pos: 0, duration: 0, muted: false, silent: false, error: false });
    if (!v) return;
    const I = { ready: false, time: 0, at: 0, state: -1, duration: 0, muted: false, error: false, silent: false };
    const win = () => frame.current?.contentWindow ?? null;
    const say = (m: object) => win()?.postMessage(JSON.stringify({ ...m, id: 1, channel: 'widget' }), ORIGIN);
    const post = (func: string, args: unknown[] = []) => say({ event: 'command', func, args });
    cmd.current = (func, args) => {
      if (func === 'unMute') I.silent = false;
      post(func, args);
    };
    const heard = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== win() || typeof e.data !== 'string') return;
      let d: { event?: string; info?: unknown };
      try {
        d = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!I.ready) {
        I.ready = true;
        post('addEventListener', ['onError']);
      }
      if (d.event === 'onError') I.error = true;
      const info = d.info && typeof d.info === 'object' ? (d.info as Record<string, unknown>) : null;
      if (!info || (d.event !== 'infoDelivery' && d.event !== 'initialDelivery')) return;
      if (typeof info.currentTime === 'number') {
        I.time = info.currentTime;
        I.at = Date.now();
      }
      if (typeof info.playerState === 'number') I.state = info.playerState;
      if (typeof info.duration === 'number' && info.duration > 0) I.duration = info.duration;
      if (typeof info.muted === 'boolean') I.muted = info.muted;
    };
    window.addEventListener('message', heard);
    // the frame answers nothing until it is told somebody listens
    const hello = setInterval(() => !I.ready && say({ event: 'listening' }), 250);
    let stuck = 0;
    let sought = 0;
    const tick = setInterval(() => {
      const tv = useLive.getState().tv;
      if (!tv || tv.v !== v || !I.ready) return;
      const now = Date.now();
      const going = I.state === 1 || I.state === 3;
      const cur = I.state === 1 ? I.time + (now - I.at) / 1000 : I.time;
      const want = tvPos(tv, now);
      const ended = !!I.duration && want >= I.duration - 0.5;
      const seek = (to: number, slack: number) => {
        if (Math.abs(cur - to) <= slack || now - sought < 1500) return;
        sought = now;
        post('seekTo', [to, true]);
        // a paused frame does not say where it is after a seek: take its word as given
        I.time = to;
        I.at = now;
      };
      if (tv.playing && !ended) {
        if (going) stuck = 0;
        else {
          post('playVideo');
          // the browser will not start a video with sound by itself: start it silent and offer the sound
          if (++stuck === 6 && !I.muted) {
            post('mute');
            I.silent = true;
          }
        }
        seek(want, 1.5);
      } else {
        stuck = 0;
        if (going && !ended) post('pauseVideo');
        if (!ended) seek(tv.t, 1);
      }
      const pos = tv.playing ? Math.min(want, I.duration || want) : tv.t;
      setUi((u) => (Math.abs(u.pos - pos) < 0.4 && u.duration === I.duration && u.muted === I.muted && u.silent === I.silent && u.error === I.error ? u : { pos, duration: I.duration, muted: I.muted, silent: I.silent, error: I.error }));
    }, 400);
    return () => {
      window.removeEventListener('message', heard);
      clearInterval(hello);
      clearInterval(tick);
      cmd.current = () => undefined;
    };
  }, [v, frame]);
  return { ui, cmd };
}

const narrow = () => window.innerWidth < 700;
const hue = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

/** Other people's pointers, moved by hand (no re-render for each of the twenty moves a second). */
function usePointers(room: React.RefObject<HTMLDivElement | null>, screen: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const els = new Map<string, HTMLDivElement>();
    const draw = () => {
      const peers = useLive.getState().peers;
      const now = Date.now();
      for (const [id, el] of els) {
        const p = pointers.get(id);
        if (p && peers[id] && now - p.at < 6000) continue;
        el.remove();
        els.delete(id);
      }
      for (const [id, p] of pointers) {
        const host = p.onScreen ? screen.current : room.current;
        if (!host || !peers[id] || now - p.at >= 6000) continue;
        let el = els.get(id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'cur';
          el.style.setProperty('--c', `hsl(${hue(id)} 90% 72%)`);
          el.innerHTML = '<svg viewBox="0 0 12 16" width="15" height="20" aria-hidden="true"><path d="M1 1v13l3.5-3 2.2 4.6 2-1-2.2-4.5H11z" fill="var(--c)" stroke="#1c1420" stroke-width="1.4" stroke-linejoin="round"/></svg><span></span>';
          els.set(id, el);
        }
        if (el.parentElement !== host) host.appendChild(el);
        el.lastElementChild!.textContent = peers[id].nick;
        el.style.left = (p.x / (p.onScreen ? 10 : 9.6)).toFixed(2) + '%';
        el.style.top = (p.y / (p.onScreen ? 10 : 4.8)).toFixed(2) + '%';
      }
    };
    onPointers(draw);
    const sweep = setInterval(draw, 1500);
    const mine = (e: PointerEvent) => {
      const s = screen.current?.getBoundingClientRect();
      const r = room.current?.getBoundingClientRect();
      if (s && e.clientX >= s.left && e.clientX <= s.right && e.clientY >= s.top && e.clientY <= s.bottom) sendPointer(true, ((e.clientX - s.left) / s.width) * 1000, ((e.clientY - s.top) / s.height) * 1000);
      else if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) sendPointer(false, ((e.clientX - r.left) / r.width) * 960, ((e.clientY - r.top) / r.height) * 480);
    };
    window.addEventListener('pointermove', mine);
    window.addEventListener('pointerdown', mine);
    return () => {
      onPointers(null);
      clearInterval(sweep);
      window.removeEventListener('pointermove', mine);
      window.removeEventListener('pointerdown', mine);
      for (const el of els.values()) el.remove();
    };
  }, [room, screen]);
}

/** The big screen of the cinema: one YouTube video for everybody in the room, with a shared remote. */
export function Tv() {
  const t = useTr(L);
  const tv = useLive((s) => s.tv);
  const host = useLive((s) => s.net.role === 'host');
  const v = tv?.v ?? '';
  // on a phone the room is wider than the display, so there the screen starts out docked at the top
  const [big, setBig] = useState(narrow);
  const [form, setForm] = useState(false);
  const [url, setUrl] = useState('');
  const [bad, setBad] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const { ui, cmd } = usePlayer(v, frame);
  // an empty screen is never left spread over the room
  useEffect(() => {
    if (!v && !narrow()) setBig(false);
  }, [v]);
  usePointers(layer, screen);

  // the address of the frame is made once for a video: where it starts, and whether it should play at once
  const src = useMemo(() => {
    const now = useLive.getState().tv;
    if (!v || !now) return '';
    const q = new URLSearchParams({ enablejsapi: '1', playsinline: '1', controls: '0', disablekb: '1', fs: '0', rel: '0', iv_load_policy: '3', origin: location.origin, start: String(Math.floor(tvPos(now))), autoplay: now.playing ? '1' : '0' });
    return `${ORIGIN}/embed/${v}?${q}`;
  }, [v]);

  // "fill the room": the screen covers the whole room view, wherever the room has been scrolled to;
  // on a phone it takes the top of it, as wide as the display, and the room stays in sight below
  useEffect(() => {
    const el = root.current;
    if (!el || !big) return;
    const fit = () => {
      const r = el.closest('.room-wrap')?.getBoundingClientRect();
      if (r) Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: (narrow() ? Math.min(r.height, Math.round((r.width * 9) / 16) + 46) : r.height) + 'px' });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      Object.assign(el.style, { left: '', top: '', width: '', height: '' });
    };
  }, [big]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const y = parseYouTube(url);
    setBad(!y);
    if (!y) return;
    tvSet({ v: y.id, t: y.t });
    setForm(false);
    setUrl('');
  };
  const pos = drag ?? ui.pos;
  const jump = (d: number) => tv && tvSet({ t: Math.max(0, Math.min(ui.duration || 86_400, tvPos(tv) + d)) });
  const commit = () => {
    if (drag !== null) tvSet({ t: drag });
    setDrag(null);
  };
  const openCall = () => {
    useLive.setState({ friendsTab: 'room' });
    useLive.getState().openPanel('friends');
  };

  return (
    <>
      <div className="cur-layer" ref={layer} />
      <div className={cx('tv', v && 'has-video', big && 'is-big')} ref={root} aria-label={t.screen}>
        <div className="tv-screen" ref={screen}>
          {v && <iframe ref={frame} key={v} src={src} title={t.screen} tabIndex={-1} allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" />}
          {v && ui.error && <p className="tv-note">{t.error}</p>}
          {v && ui.silent && !ui.error && (
            <button type="button" className="tv-chip" onClick={() => cmd.current('unMute')}>
              <Icon name="volumeOff" size={18} /> {t.silent}
            </button>
          )}
        </div>
        {form ? (
          <form className="tv-form" onSubmit={submit}>
            <input value={url} onChange={(e) => (setUrl(e.target.value), setBad(false))} placeholder={t.ph} aria-label={t.ph} autoFocus inputMode="url" maxLength={300} />
            <button type="submit" className="tv-btn is-main">
              <Icon name="play" size={18} /> <span>{t.go}</span>
            </button>
            <button type="button" className="tv-btn" aria-label={t.cancel} title={t.cancel} onClick={() => (setForm(false), setBad(false))}>
              <Icon name="close" size={18} />
            </button>
            {bad && <p className="tv-bad">{t.bad}</p>}
          </form>
        ) : v && tv ? (
          <div className="tv-bar">
            <button type="button" className="tv-btn is-main" aria-label={tv.playing ? t.pause : t.play} title={tv.playing ? t.pause : t.play} onClick={() => tvSet({ playing: !tv.playing })}>
              <Icon name={tv.playing ? 'pause' : 'play'} size={18} />
            </button>
            <button type="button" className="tv-btn tv-skip" aria-label={t.back} title={t.back} onClick={() => jump(-10)}>
              −10
            </button>
            <button type="button" className="tv-btn tv-skip" aria-label={t.fwd} title={t.fwd} onClick={() => jump(10)}>
              +10
            </button>
            <input
              className="tv-seek"
              type="range"
              min={0}
              max={Math.max(1, Math.floor(ui.duration))}
              step={1}
              value={Math.min(pos, ui.duration || pos)}
              disabled={!ui.duration}
              aria-label={t.seek}
              onChange={(e) => setDrag(Number(e.target.value))}
              onPointerUp={commit}
              onKeyUp={commit}
              onBlur={commit}
            />
            <span className="tv-time" title={t.by(tv.by)}>
              {clock(pos)}
              {ui.duration ? ' / ' + clock(ui.duration) : ''}
            </span>
            <button type="button" className="tv-btn" aria-label={ui.muted ? t.unmute : t.mute} title={ui.muted ? t.unmute : t.mute} onClick={() => cmd.current(ui.muted ? 'unMute' : 'mute')}>
              <Icon name={ui.muted ? 'volumeOff' : 'volume'} size={18} />
            </button>
            <button type="button" className="tv-btn" aria-label={big ? t.small : t.big} title={big ? t.small : t.big} aria-pressed={big} onClick={() => setBig(!big)}>
              <Icon name="scale" size={18} />
            </button>
            <button type="button" className="tv-btn" aria-label={t.change} title={t.change} onClick={() => setForm(true)}>
              <Icon name="link" size={18} />
            </button>
            <button type="button" className="tv-btn" aria-label={t.stop} title={t.stop} onClick={() => window.confirm(t.stopAsk) && (tvSet({ v: '' }), setBig(false))}>
              <Icon name="close" size={18} />
            </button>
          </div>
        ) : (
          <div className="tv-idle">
            <p>{t.lead}</p>
            <div className="tv-apps">
              <button type="button" className="tv-btn is-main" onClick={() => setForm(true)}>
                <Icon name="video" size={18} /> <span>{t.youtube}</span>
              </button>
              <VoiceButton />
              {host && (
                <button type="button" className="tv-btn" title={t.callNote} onClick={openCall}>
                  <Icon name="headphone" size={18} /> <span>{t.call}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
