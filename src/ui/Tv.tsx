import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTr } from '../i18n';
import { canShare, parseYouTube, startShare, stopShare, tvPos, tvSet, useShares, type Share } from '../net/tv';
import { useApp, useLive } from '../state/store';
import { VoiceButton } from './Chat';
import { cx, Icon } from './kit';

const L = {
  uk: {
    screen: 'Кіноекран',
    lead: 'Встав посилання на відео з YouTube — воно піде для всіх у залі одночасно. Пауза й перемотування теж спільні. А ще можна показати свій екран.',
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
    vol: 'Гучність у себе',
    share: 'Показати свій екран',
    unshare: 'Припинити показ екрана',
    wait: 'екран завантажується…',
    tap: 'Натисни на відео, щоб поставити на паузу або продовжити',
    big: 'На весь зал',
    small: 'Зменшити екран',
    fs: 'На весь екран, без меню',
    unfs: 'Вийти з повного екрана (Esc)',
    owner: 'Екраном керує господар залу',
    ownerShort: 'Керує господар',
    open: 'Дозволити всім керувати',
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
    lead: 'Paste a link to a YouTube video — it plays for everybody here at the same moment. Pausing and seeking are shared too. You can also share your screen.',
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
    vol: 'Volume for yourself',
    share: 'Share my screen',
    unshare: 'Stop sharing my screen',
    wait: 'the screen is loading…',
    tap: 'Press the video to pause it or go on',
    big: 'Fill the room',
    small: 'Make the screen smaller',
    fs: 'Full screen, without the menus',
    unfs: 'Leave full screen (Esc)',
    owner: 'The owner of the room uses the remote',
    ownerShort: 'Owner’s remote',
    open: 'Let everybody use the remote',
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
/** The older way to talk, a link to a call somewhere else: voice is inside the app now (net/voice.ts). */
const VOICE_LINK = import.meta.env.VITE_VOICE_LINK === '1';
/** How loud this viewer wants the screen, 0…100: remembered until the page is closed. */
let volume = 100;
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
        post('setVolume', [volume]);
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

/** A phone held sideways (the same sizes as the stylesheet's): the screen in the room is too low for a video with its remote. */
const low = () => window.innerHeight <= 520 && window.innerWidth >= 480 && window.innerWidth <= 960 && window.innerWidth > window.innerHeight;
/** A phone held upright: the screen is docked at the top of the room view. */
const narrow = () => window.innerWidth < 700 && !low();
/** Somebody's screen on the cinema screen; the own one is shown without sound. */
function ShareTile({ share, nick, muted, vol, wait, stop, onSilent }: { share: Share; nick: string; muted: boolean; vol: number; wait: string; stop: string; onSilent(): void }) {
  const el = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = el.current;
    if (!video || video.srcObject === share.stream) return;
    video.srcObject = share.stream;
    if (!share.stream) return;
    // the browser may not start somebody's screen with sound by itself: start it silent and offer the sound
    void video.play().catch(() => {
      video.muted = true;
      onSilent();
      void video.play().catch(() => undefined);
    });
  }, [share.stream, onSilent]);
  useEffect(() => {
    if (el.current) el.current.volume = vol / 100;
  }, [vol]);
  return (
    <div className="tv-tile is-share">
      <video ref={el} autoPlay playsInline muted={muted} />
      {!share.stream && <p className="tv-wait">{wait}</p>}
      <span className="tv-who">{nick}</span>
      {!share.id && (
        <button type="button" className="tv-btn tv-unshare" aria-label={stop} title={stop} onClick={stopShare}>
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}

/** The big screen of the cinema: one YouTube video for everybody in the room, with a shared remote. */
export function Tv() {
  const t = useTr(L);
  const tv = useLive((s) => s.tv);
  const host = useLive((s) => s.net.role === 'host');
  const open = !!tv?.open;
  // the remote is the owner's, unless the owner lets everybody use it
  const can = host || open;
  const v = tv?.v ?? '';
  const shares = useShares((s) => s.list);
  const sharing = shares.some((s) => !s.id);
  const me = useApp((s) => s.profile.nick);
  // (a text, so that the avatars' many messages a second do not draw the screen again)
  const nicks = useLive((s) => shares.map((x) => s.peers[x.id]?.nick ?? '').join('\n')).split('\n');
  const active = !!v || shares.length > 0;
  // on a phone the room is wider than the display, so there the screen starts out docked at the top
  const [big, setBig] = useState(narrow);
  // the whole window, with the app's menus put away
  const [fs, setFs] = useState(false);
  const wide = big || fs;
  // does the screen reach the bottom of the room view (then the chat moves up, off the remote)?
  const [full, setFull] = useState(false);
  const [vol, setVol] = useState(volume);
  const [off, setOff] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const silent = useCallback(() => setQuiet(true), []);
  const [form, setForm] = useState(false);
  const [url, setUrl] = useState('');
  const [bad, setBad] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const { ui, cmd } = usePlayer(v, frame);
  // an empty screen is never left spread over the room
  useEffect(() => {
    if (!active && !narrow()) setBig(false);
    if (!active) setFs(false);
    // …and on a phone held sideways a video starts over the whole room view (the button on the remote makes it small again)
    if (active && low()) setBig(true);
    // the phone is turned while the screen is empty: docked when upright, in the room when sideways
    const turn = () => !active && setBig(narrow());
    window.addEventListener('resize', turn);
    return () => window.removeEventListener('resize', turn);
  }, [active]);
  // leaving the cinema ends the own show
  useEffect(() => stopShare, []);
  useEffect(() => {
    if (!fs) return;
    const page = document.documentElement;
    page.classList.add('cinema-full');
    // where the browser has no full screen for a page (iPhone), the screen still fills the window
    void page.requestFullscreen?.()?.catch(() => undefined);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFs(false);
    // the browser's own way out of full screen ends it here too
    const left = () => !document.fullscreenElement && setFs(false);
    window.addEventListener('keydown', esc);
    document.addEventListener('fullscreenchange', left);
    return () => {
      page.classList.remove('cinema-full');
      window.removeEventListener('keydown', esc);
      document.removeEventListener('fullscreenchange', left);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [fs]);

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
    if (!el || !wide) return;
    const wrap = el.closest('.room-wrap');
    const fit = () => {
      const r = wrap?.getBoundingClientRect();
      if (!r) return;
      // (on a phone the remote is two rows high)
      const h = narrow() && !fs ? Math.min(r.height, Math.round((r.width * 9) / 16) + 84) : r.height;
      Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: h + 'px' });
      setFull(h >= r.height - 1);
    };
    fit();
    // the room view itself grows when the menus are put away
    const ro = new ResizeObserver(fit);
    if (wrap) ro.observe(wrap);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
      Object.assign(el.style, { left: '', top: '', width: '', height: '' });
      setFull(false);
    };
  }, [wide, fs]);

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
  const muted = v ? ui.muted : off;
  const mute = () => {
    setOff(!muted);
    setQuiet(false);
    cmd.current(muted ? 'unMute' : 'mute');
  };
  const loud = (n: number) => {
    volume = n;
    setVol(n);
    cmd.current('setVolume', [n]);
  };
  const unquiet = () => {
    setQuiet(false);
    cmd.current('unMute');
  };
  const tiles = (v ? 1 : 0) + shares.length;
  const openCall = () => {
    useLive.setState({ friendsTab: 'room' });
    useLive.getState().openPanel('friends');
  };

  return (
    <>
      <div className={cx('tv', active && 'has-video', wide && 'is-big', wide && full && 'is-full', fs && 'is-fs')} ref={root} aria-label={t.screen}>
        <div className={cx('tv-screen', tiles > 1 && 'is-split')} ref={screen} style={{ '--cols': tiles > 4 ? 3 : tiles > 1 ? 2 : 1 } as React.CSSProperties}>
          {v && (
            // a press on the picture is the pause button too (the frame itself takes no presses)
            <div className="tv-tile is-video" key="video" title={can ? t.tap : t.owner} onClick={() => (can ? tv && tvSet({ playing: !tv.playing }) : useLive.getState().showToast(t.owner))}>
              <iframe ref={frame} key={v} src={src} title={t.screen} tabIndex={-1} allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" />
              {ui.error && <p className="tv-note">{t.error}</p>}
            </div>
          )}
          {shares.map((s, i) => (
            <ShareTile key={s.id || 'me'} share={s} nick={s.id ? nicks[i] : me} muted={!s.id || off || quiet} vol={vol} wait={t.wait} stop={t.unshare} onSilent={silent} />
          ))}
          {((v && ui.silent && !ui.error) || quiet) && (
            <button type="button" className="tv-chip" onClick={unquiet}>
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
        ) : active ? (
          <div className="tv-bar">
            {v && tv ? (
              <>
                <button type="button" className="tv-btn is-main" disabled={!can} aria-label={tv.playing ? t.pause : t.play} title={tv.playing ? t.pause : t.play} onClick={() => tvSet({ playing: !tv.playing })}>
                  <Icon name={tv.playing ? 'pause' : 'play'} size={18} />
                </button>
                <button type="button" className="tv-btn tv-skip" disabled={!can} aria-label={t.back} title={t.back} onClick={() => jump(-10)}>
                  −10
                </button>
                <button type="button" className="tv-btn tv-skip" disabled={!can} aria-label={t.fwd} title={t.fwd} onClick={() => jump(10)}>
                  +10
                </button>
                <input
                  className="tv-seek"
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(ui.duration))}
                  step={1}
                  value={Math.min(pos, ui.duration || pos)}
                  disabled={!ui.duration || !can}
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
              </>
            ) : (
              <span className="tv-gap" />
            )}
            {!can && (
              <span className="tv-owner" role="note" title={t.owner}>
                <Icon name="lock" size={18} /> <span>{t.ownerShort}</span>
              </span>
            )}
            <button type="button" className="tv-btn tv-mute" aria-label={muted ? t.unmute : t.mute} title={muted ? t.unmute : t.mute} onClick={mute}>
              <Icon name={muted ? 'volumeOff' : 'volume'} size={18} />
            </button>
            <input className="tv-vol" type="range" min={0} max={100} step={5} value={vol} aria-label={t.vol} title={t.vol} onChange={(e) => loud(Number(e.target.value))} />
            {(sharing || canShare()) && (
              <button type="button" className={cx('tv-btn tv-share', sharing && 'is-on')} disabled={!can && !sharing} aria-label={sharing ? t.unshare : t.share} title={sharing ? t.unshare : t.share} onClick={() => (sharing ? stopShare() : void startShare())}>
                <Icon name="monitor" size={18} />
              </button>
            )}
            {!fs && (
              <button type="button" className="tv-btn tv-big" aria-label={big ? t.small : t.big} title={big ? t.small : t.big} aria-pressed={big} onClick={() => setBig(!big)}>
                <Icon name="scale" size={18} />
              </button>
            )}
            <button type="button" className="tv-btn tv-fs" aria-label={fs ? t.unfs : t.fs} title={fs ? t.unfs : t.fs} aria-pressed={fs} onClick={() => setFs(!fs)}>
              <Icon name={fs ? 'collapse' : 'expand'} size={18} />
            </button>
            {host && (
              <button type="button" className="tv-btn tv-open" aria-label={t.open} title={t.open} aria-pressed={open} onClick={() => tvSet({ open: !open })}>
                <Icon name={open ? 'unlock' : 'lock'} size={18} />
              </button>
            )}
            <button type="button" className="tv-btn" disabled={!can} aria-label={t.change} title={t.change} onClick={() => setForm(true)}>
              <Icon name="link" size={18} />
            </button>
            {v && (
              <button type="button" className="tv-btn" disabled={!can} aria-label={t.stop} title={t.stop} onClick={() => window.confirm(t.stopAsk) && (tvSet({ v: '' }), !shares.length && setBig(false))}>
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        ) : (
          <div className="tv-idle">
            <p>{t.lead}</p>
            {!can && (
              <p className="tv-owner" role="note">
                <Icon name="lock" size={18} /> <span>{t.owner}</span>
              </p>
            )}
            <div className="tv-apps">
              <button type="button" className="tv-btn is-main" disabled={!can} onClick={() => setForm(true)}>
                <Icon name="video" size={18} /> <span>{t.youtube}</span>
              </button>
              {canShare() && (
                <button type="button" className="tv-btn tv-share" disabled={!can} onClick={() => void startShare()}>
                  <Icon name="monitor" size={18} /> <span>{t.share}</span>
                </button>
              )}
              {host && (
                <button type="button" className="tv-btn tv-open" aria-pressed={open} onClick={() => tvSet({ open: !open })}>
                  <Icon name={open ? 'unlock' : 'lock'} size={18} /> <span>{t.open}</span>
                </button>
              )}
              {VOICE_LINK && <VoiceButton />}
              {VOICE_LINK && host && (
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
