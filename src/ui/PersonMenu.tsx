import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTr } from '../i18n';
import { kick, setMuted } from '../net';
import { useLive } from '../state/store';
import { Icon } from './kit';

const L = {
  uk: {
    title: (n: string) => `Що зробити: ${n}`,
    mute: 'Не бачити повідомлень',
    unmute: 'Знову бачити повідомлення',
    muteNote: 'Сховає те, що ця людина пише в чат і каже над головою. Вона про це не дізнається.',
    muted: (n: string) => `Повідомлення від ${n} приховано. Повернути можна так само — натисни на персонажа.`,
    unmuted: (n: string) => `Повідомлення від ${n} знову видно.`,
    kick: 'Попросити вийти',
    close: 'Закрити',
  },
  en: {
    title: (n: string) => `What to do: ${n}`,
    mute: 'Stop seeing messages',
    unmute: 'See messages again',
    muteNote: 'Hides what this person writes in the chat and says over their head. They are not told.',
    muted: (n: string) => `Messages from ${n} are hidden. Press on their character to bring them back.`,
    unmuted: (n: string) => `Messages from ${n} are shown again.`,
    kick: 'Ask to leave',
    close: 'Close',
  },
};

const W = 248;

/** What one can do with a person in the room: opens where they were pressed on (in the room or on their name in the chat). */
export function PersonMenu() {
  const t = useTr(L);
  const at = useLive((s) => s.personMenu);
  const peer = useLive((s) => (at ? s.peers[at.id] : undefined));
  // somebody who has left is still known by their last message
  const said = useLive((s) => (at ? s.chat.filter((m) => m.from === at.id).pop()?.nick : undefined));
  const muted = useLive((s) => !!at && !!s.muted[at.id]);
  const host = useLive((s) => s.net.role === 'host');
  const box = useRef<HTMLDivElement>(null);
  const nick = peer?.nick ?? said;
  const close = () => useLive.setState({ personMenu: null });

  useEffect(() => {
    if (!at) return;
    if (!nick) return close();
    box.current?.querySelector('button')?.focus();
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', esc);
    };
  }, [at, nick]);

  if (!at || !nick) return null;
  const toast = useLive.getState().showToast;
  const left = Math.max(8, Math.min(at.x - W / 2, window.innerWidth - W - 8));
  const top = Math.max(8, Math.min(at.y + 8, window.innerHeight - 190));
  return createPortal(
    <div className="person-menu" role="menu" aria-label={t.title(nick)} ref={box} style={{ left, top, width: W }}>
      <div className="person-menu-head">
        <b>{nick}</b>
        <button type="button" className="person-menu-x" aria-label={t.close} onClick={close}>
          <Icon name="close" size={16} />
        </button>
      </div>
      <button
        type="button"
        role="menuitem"
        className="nes-btn is-small person-mute"
        onClick={() => {
          setMuted(at.id, !muted);
          toast(muted ? t.unmuted(nick) : t.muted(nick));
          close();
        }}
      >
        {muted ? t.unmute : t.mute}
      </button>
      {!muted && <p className="muted small">{t.muteNote}</p>}
      {host && peer && (
        <button
          type="button"
          role="menuitem"
          className="nes-btn is-small is-error person-kick"
          onClick={() => {
            kick(at.id);
            close();
          }}
        >
          {t.kick}
        </button>
      )}
    </div>,
    document.body,
  );
}
