import { useEffect, useRef } from 'react';
import { useTr } from '../i18n';
import { onPointers, pointers, sendPointer } from '../net/tv';
import { canVoice, setVoiceVolume, toggleCam, toggleMic, unblockVoices, useVoice } from '../net/voice';
import { useLive } from '../state/store';
import { cx, Icon } from './kit';
import { PersonMenu } from './PersonMenu';

const hue = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
/** A pointer that has not moved for this long is taken away. */
const STILL = 4000;

/**
 * Other people's mouse pointers over the room (and over the cinema screen, when there is one), moved by hand:
 * no re-render for each of the moves. Each glides to the next reported spot (the CSS transition), so it runs
 * smoothly a moment behind the hand that moves it.
 */
function usePointers(room: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const els = new Map<string, HTMLDivElement>();
    const screen = () => document.querySelector<HTMLElement>('.tv-screen');
    const draw = () => {
      const { peers, muted } = useLive.getState();
      const now = Date.now();
      const shown = (id: string) => !!peers[id] && !muted[id] && now - (pointers.get(id)?.at ?? 0) < STILL;
      for (const [id, el] of els) {
        if (shown(id)) continue;
        el.remove();
        els.delete(id);
      }
      for (const [id, p] of pointers) {
        const host = p.onScreen ? screen() : room.current;
        if (!host || !shown(id)) continue;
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
    const sweep = setInterval(draw, 1000);
    // only a mouse has a pointer worth showing: a finger on a phone is not one
    const mine = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const s = screen()?.getBoundingClientRect();
      const r = room.current?.getBoundingClientRect();
      if (s && e.clientX >= s.left && e.clientX <= s.right && e.clientY >= s.top && e.clientY <= s.bottom) sendPointer(true, ((e.clientX - s.left) / s.width) * 1000, ((e.clientY - s.top) / s.height) * 1000);
      else if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) sendPointer(false, ((e.clientX - r.left) / r.width) * 960, ((e.clientY - r.top) / r.height) * 480);
    };
    window.addEventListener('pointermove', mine);
    return () => {
      onPointers(null);
      clearInterval(sweep);
      window.removeEventListener('pointermove', mine);
      for (const el of els.values()) el.remove();
    };
  }, [room]);
}

/** Things laid over the room that are not part of the picture: the menu of a pressed-on person, pointers. */
export function RoomExtras() {
  const layer = useRef<HTMLDivElement>(null);
  usePointers(layer);
  return (
    <>
      <div className="cur-layer" ref={layer} />
      <PersonMenu />
    </>
  );
}

const V = {
  uk: {
    micOn: 'Увімкнути мікрофон — почують лише ті, хто в цій кімнаті',
    micOff: 'Вимкнути мікрофон',
    camOn: 'Увімкнути камеру — побачать лише ті, хто в цій кімнаті',
    camOff: 'Вимкнути камеру',
    vol: 'Гучність голосів у себе',
    unblock: 'Увімкнути голоси',
    mic: 'Мікрофон увімкнено. Тебе чують лише ті, хто зараз у цій кімнаті. Нічого не записується.',
    cam: 'Камеру ввімкнено. Тебе бачать лише ті, хто зараз у цій кімнаті. Нічого не записується.',
    both: 'Мікрофон і камеру ввімкнено. Тебе чують і бачать лише ті, хто зараз у цій кімнаті. Нічого не записується.',
  },
  en: {
    micOn: 'Turn the microphone on — only the people in this room will hear',
    micOff: 'Turn the microphone off',
    camOn: 'Turn the camera on — only the people in this room will see',
    camOff: 'Turn the camera off',
    vol: 'How loud the voices are for you',
    unblock: 'Turn the voices on',
    mic: 'The microphone is on. Only the people in this room now hear you. Nothing is recorded.',
    cam: 'The camera is on. Only the people in this room now see you. Nothing is recorded.',
    both: 'The microphone and camera are on. Only the people in this room now hear and see you. Nothing is recorded.',
  },
};

/** Voice and camera of a shared room: both off until pressed (net/voice.ts). Shown wherever a room is open to others. */
export function VoiceBar() {
  const t = useTr(V);
  const open = useLive((s) => s.net.status === 'open');
  const { mic, cam, vol, voices, blocked } = useVoice();
  // a browser without a microphone to offer still plays the others: it keeps the volume and the "turn the voices on" button
  const can = canVoice();
  if (!open || (!can && !voices && !blocked)) return null;
  return (
    <div className={cx('voice-bar', (mic || cam) && 'is-live')}>
      <div className="voice-bar-row">
        {can && (
          <>
        <button type="button" className={cx('voice-tgl is-mic', mic && 'is-on')} aria-pressed={mic} aria-label={mic ? t.micOff : t.micOn} title={mic ? t.micOff : t.micOn} onClick={() => void toggleMic()}>
          <Icon name={mic ? 'mic' : 'micOff'} size={20} />
        </button>
        <button type="button" className={cx('voice-tgl is-cam', cam && 'is-on')} aria-pressed={cam} aria-label={cam ? t.camOff : t.camOn} title={cam ? t.camOff : t.camOn} onClick={() => void toggleCam()}>
          <Icon name="webcam" size={20} />
        </button>
          </>
        )}
        {voices > 0 && <input className="voice-vol" type="range" min={0} max={100} step={5} value={Math.round(vol * 100)} aria-label={t.vol} title={t.vol} onChange={(e) => setVoiceVolume(Number(e.target.value) / 100)} />}
        {blocked && (
          <button type="button" className="voice-unblock" onClick={unblockVoices}>
            <Icon name="volumeOff" size={18} /> {t.unblock}
          </button>
        )}
      </div>
      {(mic || cam) && (
        <p className="voice-note" role="status">
          {mic && cam ? t.both : mic ? t.mic : t.cam}
        </p>
      )}
    </div>
  );
}
