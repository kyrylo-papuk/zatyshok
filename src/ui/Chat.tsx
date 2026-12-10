import { useEffect, useRef, useState } from 'react';
import { useTr } from '../i18n';
import { sendChat } from '../net';
import { MAX_CHAT } from '../net/safety';
import { useLive } from '../state/store';
import { cx, Icon } from './kit';

const L = {
  uk: { title: 'Чат', ph: 'Напиши щось добре…', empty: 'Тут поки тихо. Привітайся!', rule: 'Будь добрим і не ділися особистим.' },
  en: { title: 'Chat', ph: 'Write something kind…', empty: 'Quiet so far. Say hi!', rule: 'Be kind and keep personal details private.' },
};

/** Text chat with the people in the room. Shown only while a shared room is open. */
export function Chat() {
  const t = useTr(L);
  const status = useLive((s) => s.net.status);
  const chat = useLive((s) => s.chat);
  const open = useLive((s) => s.chatOpen);
  const unread = useLive((s) => s.unread);
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [chat, open]);

  if (status !== 'open') return null;
  const setOpen = useLive.getState().setChatOpen;

  if (!open)
    return (
      <button type="button" className="dock-btn chat-fab" onClick={() => setOpen(true)}>
        <Icon name="message" />
        <span>{t.title}</span>
        {unread > 0 && <span className="dock-badge">{unread}</span>}
      </button>
    );

  return (
    <div className="chat">
      <div className="chat-head" onClick={() => setOpen(false)}>
        <Icon name="message" />
        <span className="grow">{t.title}</span>
        <Icon name="minus" />
      </div>
      <div className="chat-log" ref={log}>
        <p className="sys">{chat.length ? t.rule : t.empty}</p>
        {chat.map((m) =>
          m.system ? (
            <p key={m.id} className="sys">
              {m.text}
            </p>
          ) : (
            <p key={m.id} className={cx(m.self && 'me')}>
              <b>{m.nick}:</b> {m.text}
            </p>
          ),
        )}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (sendChat(text) !== 'slow') setText('');
        }}
      >
        <input value={text} maxLength={MAX_CHAT} placeholder={t.ph} aria-label={t.title} onChange={(e) => setText(e.target.value)} />
        <button type="submit" aria-label="Send">
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}
