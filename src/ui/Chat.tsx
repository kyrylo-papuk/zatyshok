import { useEffect, useRef, useState } from 'react';
import { useTr } from '../i18n';
import { react, REACTIONS, sendChat, setMuted } from '../net';
import { VOICE_LINK, voiceLink } from '../net/links';
import { MAX_CHAT } from '../net/safety';
import { useApp, useLive, type ChatMsg } from '../state/store';
import { EmojiPicker, insertAt } from './EmojiPicker';
import { cx, Icon } from './kit';
import { copyText } from './share';

const L = {
  uk: {
    title: 'Чат',
    ph: 'Напиши повідомлення…',
    empty: 'Тут поки тихо. Привітайся!',
    rule: 'Тут тільки текст і смайлики: посилання, телефони й грубі слова ховаються. Чат ніде не зберігається. Будьмо добрими одне до одного 🙂',
    send: 'Надіслати',
    who: (n: string) => `${n}: що можна зробити`,
    hiddenFrom: (n: number) => `Приховано повідомлення від ${n} ${n === 1 ? 'людини' : 'людей'}.`,
    unmute: 'Показувати знову',
    react: 'Швидка реакція',
    copy: 'Скопіювати повідомлення',
    copied: 'Скопійовано',
    voice: (n: string) => `Голос у ${n}`,
    voiceTitle: (n: string) => `Відкрити голосовий чат у ${n} (нова вкладка)`,
  },
  en: {
    title: 'Chat',
    ph: 'Write a message…',
    empty: 'Quiet so far. Say hi!',
    rule: 'Text and emoji only here: links, phone numbers and rude words are hidden. The chat is kept nowhere. Let us be kind to each other 🙂',
    send: 'Send',
    who: (n: string) => `${n}: what you can do`,
    hiddenFrom: (n: number) => `Messages from ${n} ${n === 1 ? 'person' : 'people'} are hidden.`,
    unmute: 'Show again',
    react: 'Quick reaction',
    copy: 'Copy the message',
    copied: 'Copied',
    voice: (n: string) => `Voice in ${n}`,
    voiceTitle: (n: string) => `Open the voice chat in ${n} (new tab)`,
  },
};

/** The voice call the owner of the room invites everybody to, when there is one. */
export function VoiceButton({ compact }: { compact?: boolean }) {
  const t = useTr(L);
  const role = useLive((s) => s.net.role);
  const guest = useLive((s) => s.guestRoom?.voice);
  const own = useApp((s) => s.voiceLink);
  const open = useLive((s) => s.net.status === 'open');
  const v = open ? voiceLink(role === 'guest' ? guest : own) : null;
  if (!v) return null;
  return (
    <a className={cx('voice-btn', compact && 'is-compact')} href={v.url} target="_blank" rel="noopener noreferrer" title={t.voiceTitle(v.name)} aria-label={t.voiceTitle(v.name)} onClick={(e) => e.stopPropagation()}>
      <Icon name="headphone" size={compact ? 16 : 18} /> <span>{compact ? v.name : t.voice(v.name)}</span>
    </a>
  );
}

/** Chat with the people in the room: text and emoji only, always cleaned (net/safety). Shown only while a shared room is open. */
export function Chat() {
  const t = useTr(L);
  const status = useLive((s) => s.net.status);
  const chat = useLive((s) => s.chat);
  const open = useLive((s) => s.chatOpen);
  const unread = useLive((s) => s.unread);
  const muted = useLive((s) => s.muted);
  const peers = useLive((s) => s.peers);
  const badge = useApp((s) => s.notify.chat);
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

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
        {badge && unread > 0 && <span className="dock-badge">{unread}</span>}
      </button>
    );

  const copy = (m: ChatMsg) => {
    void copyText(m.text).then((ok) => ok && useLive.getState().showToast(t.copied));
  };
  const shown = chat.filter((m) => !muted[m.from]);
  // people in the room now whose messages are hidden
  const hidden = Object.keys(muted).filter((id) => peers[id]);

  return (
    <div className="chat">
      <div className="chat-head" onClick={() => setOpen(false)}>
        <Icon name="message" />
        <span className="grow">{t.title}</span>
        {VOICE_LINK && <VoiceButton compact />}
        <Icon name="minus" />
      </div>
      <div className="chat-log" ref={log}>
        <p className="sys">{chat.length ? t.rule : t.empty}</p>
        {hidden.length > 0 && (
          <p className="sys chat-muted">
            {t.hiddenFrom(hidden.length)}{' '}
            <button type="button" className="chat-unmute" onClick={() => hidden.forEach((id) => setMuted(id, false))}>
              {t.unmute}
            </button>
          </p>
        )}
        {shown.map((m) =>
          m.system ? (
            <p key={m.id} className="sys">
              {m.text}
            </p>
          ) : (
            <p key={m.id} className={cx('chat-msg', m.self && 'me')}>
              {m.self ? (
                <b>{m.nick}:</b>
              ) : (
                <button type="button" className="chat-nick" title={t.who(m.nick)} aria-label={t.who(m.nick)} onClick={(e) => useLive.setState({ personMenu: { id: m.from, x: e.clientX, y: e.clientY } })}>
                  {m.nick}:
                </button>
              )}{' '}
              {m.text}
              <button type="button" className="chat-copy" title={t.copy} aria-label={t.copy} onClick={() => copy(m)}>
                <Icon name="copy" size={14} />
              </button>
            </p>
          ),
        )}
      </div>
      <div className="chat-react" role="group" aria-label={t.react}>
        {REACTIONS.map((e) => (
          <button type="button" key={e} aria-label={`${t.react}: ${e}`} onClick={() => react(e)}>
            {e}
          </button>
        ))}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (sendChat(text) !== 'slow') setText('');
        }}
      >
        <EmojiPicker
          className="chat-emoji"
          onPick={(e) => {
            setText(insertAt(field.current, text, e).slice(0, MAX_CHAT));
            field.current?.focus();
          }}
        />
        <input ref={field} className="chat-text" value={text} maxLength={MAX_CHAT} placeholder={t.ph} aria-label={t.title} onChange={(e) => setText(e.target.value)} />
        <button type="submit" aria-label={t.send} title={t.send}>
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}
