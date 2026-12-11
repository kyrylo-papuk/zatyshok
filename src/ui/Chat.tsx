import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react';
import { useTr } from '../i18n';
import { react, REACTIONS, sendChat, sendFile } from '../net';
import { voiceLink } from '../net/links';
import { MAX_CHAT } from '../net/safety';
import { useApp, useLive, type ChatFile, type ChatMsg } from '../state/store';
import { cx, Icon } from './kit';
import { copyText } from './share';

const L = {
  uk: {
    title: 'Чат',
    ph: 'Напиши повідомлення…',
    empty: 'Тут поки тихо. Привітайся!',
    rule: 'Пиши вільно й надсилай файли (до 10 МБ). Чат ніде не зберігається. Будьмо добрими одне до одного 🙂',
    ruleSafe: 'Безпечний чат увімкнено: посилання, телефони й лайка ховаються. Будьмо добрими одне до одного 🙂',
    send: 'Надіслати',
    attach: 'Надіслати файл',
    react: 'Швидка реакція',
    copy: 'Скопіювати повідомлення',
    copied: 'Скопійовано',
    save: 'Зберегти',
    open: 'Відкрити',
    sending: (p: number) => `надсилається… ${p}%`,
    getting: (p: number) => `отримується… ${p}%`,
    failed: 'не вдалося передати',
    drop: 'Відпусти файл тут, щоб надіслати',
    voice: (n: string) => `Голос у ${n}`,
    voiceTitle: (n: string) => `Відкрити голосовий чат у ${n} (нова вкладка)`,
  },
  en: {
    title: 'Chat',
    ph: 'Write a message…',
    empty: 'Quiet so far. Say hi!',
    rule: 'Write freely and send files (up to 10 MB). The chat is kept nowhere. Let us be kind to each other 🙂',
    ruleSafe: 'Safe chat is on: links, phone numbers and swear words are hidden. Let us be kind to each other 🙂',
    send: 'Send',
    attach: 'Send a file',
    react: 'Quick reaction',
    copy: 'Copy the message',
    copied: 'Copied',
    save: 'Save',
    open: 'Open',
    sending: (p: number) => `sending… ${p}%`,
    getting: (p: number) => `receiving… ${p}%`,
    failed: 'could not be sent',
    drop: 'Drop the file here to send it',
    voice: (n: string) => `Voice in ${n}`,
    voiceTitle: (n: string) => `Open the voice chat in ${n} (new tab)`,
  },
};

const size = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Web addresses in a message become links that open in a new tab. */
function linked(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\bhttps?:\/\/[^\s<>"']+/gi;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    // a full stop or bracket right after an address belongs to the sentence
    const url = m[0].replace(/[.,;:!?)\]]+$/, '');
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <a key={m.index} href={url} target="_blank" rel="noopener noreferrer nofollow">
        {url}
      </a>,
    );
    last = m.index + url.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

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

function FileLine({ m, f }: { m: ChatMsg; f: ChatFile }) {
  const t = useTr(L);
  const busy = f.progress !== undefined && !f.failed;
  const pct = Math.round((f.progress ?? 0) * 100);
  return (
    <div className={cx('chat-file', m.self && 'me')}>
      <b>{m.nick}:</b>
      {f.picture && f.url && (
        <a href={f.url} target="_blank" rel="noopener noreferrer" title={t.open}>
          <img className="chat-pic" src={f.url} alt={f.name} />
        </a>
      )}
      <span className="chat-file-row">
        <Icon name={f.picture ? 'image' : 'file'} size={16} />
        <span className="chat-file-name">{f.name}</span>
        <span className="muted small">{size(f.size)}</span>
        {f.url && !busy && !f.failed && (
          <a className="chat-save" href={f.url} download={f.name} title={t.save} aria-label={`${t.save}: ${f.name}`}>
            <Icon name="download" size={16} />
          </a>
        )}
      </span>
      {busy && <span className="muted small">{m.self ? t.sending(pct) : t.getting(pct)}</span>}
      {f.failed && <span className="chat-failed small">{t.failed}</span>}
    </div>
  );
}

/** Chat with the people in the room: text, links and files. Shown only while a shared room is open. */
export function Chat() {
  const t = useTr(L);
  const status = useLive((s) => s.net.status);
  const chat = useLive((s) => s.chat);
  const open = useLive((s) => s.chatOpen);
  const unread = useLive((s) => s.unread);
  const safe = useApp((s) => s.chatSafe);
  const [text, setText] = useState('');
  const [over, setOver] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);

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

  const sendFiles = (files: FileList | File[] | null | undefined) => {
    for (const f of Array.from(files ?? []).slice(0, 4)) sendFile(f);
  };
  const copy = (m: ChatMsg) => {
    void copyText(m.text).then((ok) => ok && useLive.getState().showToast(t.copied));
  };
  // a picture or a file pasted from the clipboard is sent as a file; pasted text goes into the field as usual
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    if (!e.clipboardData.files.length) return;
    e.preventDefault();
    sendFiles(e.clipboardData.files);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    sendFiles(e.dataTransfer.files);
  };

  return (
    <div
      className={cx('chat', over && 'is-drop')}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <div className="chat-head" onClick={() => setOpen(false)}>
        <Icon name="message" />
        <span className="grow">{t.title}</span>
        <VoiceButton compact />
        <Icon name="minus" />
      </div>
      <div className="chat-log" ref={log}>
        <p className="sys">{over ? t.drop : chat.length ? (safe ? t.ruleSafe : t.rule) : t.empty}</p>
        {chat.map((m) =>
          m.system ? (
            <p key={m.id} className="sys">
              {m.text}
            </p>
          ) : m.file ? (
            <FileLine key={m.id} m={m} f={m.file} />
          ) : (
            <p key={m.id} className={cx('chat-msg', m.self && 'me')}>
              <b>{m.nick}:</b> {linked(m.text)}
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
      {/* outside the form, so that the form holds one field: the text */}
      <input
        ref={picker}
        className="chat-picker"
        type="file"
        multiple
        hidden
        onChange={(e) => {
          sendFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (sendChat(text) !== 'slow') setText('');
        }}
      >
        <button type="button" className="chat-attach" title={t.attach} aria-label={t.attach} onClick={() => picker.current?.click()}>
          <Icon name="attachment" />
        </button>
        <input className="chat-text" value={text} maxLength={MAX_CHAT} placeholder={t.ph} aria-label={t.title} onChange={(e) => setText(e.target.value)} onPaste={onPaste} />
        <button type="submit" aria-label={t.send} title={t.send}>
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}
