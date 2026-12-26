import { useEffect, useRef, useState, type FormEvent } from 'react';
import { crisisWords } from '../../content/help';
import { useLang, useTr } from '../../i18n';
import { canLock, diaryText, dropEmpty, eraseDiary, flush, lock, MAX_TEXT, MOODS, removeEntry, rightPassword, saveEntry, setPassword, unlock, useDiary, type DiaryEntry } from '../../state/diary';
import { useLive } from '../../state/store';
import '../../styles/panels.css';
import { EmojiPicker, insertAt } from '../EmojiPicker';
import { Btn, Card, cx, Icon, Panel } from '../kit';
import { openHelp, Tel } from './HelpPanel';

const L = {
  uk: {
    title: 'Особистий щоденник',
    lead: 'Тут можна писати все, що на думці. Це тільки твоє.',
    placeholder: 'Що в тебе сьогодні на думці?',
    write: 'Запис',
    mood: 'Настрій',
    moods: ['Радість', 'Спокій', 'Так собі', 'Сум', 'Злість', 'Втома'],
    autosave: 'Зберігається само, поки пишеш.',
    left: (n: number) => `Ще ${n} символів`,
    fresh: 'Новий запис',
    entries: 'Мої записи',
    none: 'Записів ще немає. Перший може бути зовсім коротким.',
    open: 'Відкрити запис',
    remove: 'Видалити запис',
    removeAsk: 'Видалити цей запис? Його не можна буде повернути.',
    help: 'Якщо на душі важко — у «Допомозі» є люди, з якими можна поговорити.',
    helpBtn: 'Допомога',
    careTitle: 'Схоже, тобі зараз дуже важко',
    careText: 'Добре, що ти про це пишеш. Ти важлива людина, і з цим не обовʼязково залишатися наодинці. Є люди, які вміють слухати й хочуть допомогти.',
    careLine: 'Дитяча гаряча лінія — цілодобово й анонімно, дзвінки безкоштовні:',
    careDanger: 'Якщо небезпека просто зараз:',
    careBtn: 'Відкрити «Допомогу»',
    carePrivate: 'Цю підказку бачиш тільки ти: вона зʼявилася на твоєму пристрої, і ніхто про неї не дізнається. Писати можна далі.',
    privacy: 'Приватність',
    privacyText: 'Щоденник зберігається тільки на цьому пристрої. Друзі й гості його не бачать, і він нікуди не надсилається.',
    noPass: 'Без пароля його може відкрити той, хто користується цим самим браузером.',
    withPass: 'Щоденник під паролем: після перезавантаження сторінки його треба ввести знову.',
    warn: 'Пароль ніде не зберігається. Якщо його забути, відновити записи не вдасться — запам’ятай його добре.',
    noCrypto: 'На цій адресі пароль поставити не можна: потрібне захищене з’єднання (https).',
    setPass: 'Поставити пароль',
    changePass: 'Змінити пароль',
    removePass: 'Прибрати пароль',
    lock: 'Замкнути',
    current: 'Теперішній пароль',
    next: 'Новий пароль',
    again: 'Новий пароль ще раз',
    ok: 'Готово',
    cancel: 'Скасувати',
    short: 'Пароль має бути не коротшим за 4 символи.',
    differ: 'Паролі не збігаються.',
    wrong: 'Пароль не підходить. Спробуй ще раз, поспішати нікуди.',
    passSet: 'Пароль поставлено. Щоденник тепер зашифрований.',
    passGone: 'Пароль прибрано.',
    lockedTitle: 'Щоденник замкнено',
    lockedLead: 'Введи пароль, щоб відкрити свої записи.',
    forgot: 'Не пам’ятаю пароль',
    forgotAsk: 'Без пароля ці записи не відкриє ніхто. Стерти їх і почати новий щоденник? Це не можна скасувати.',
    password: 'Пароль',
    unlock: 'Відкрити',
    file: 'Зберегти у файл',
    fileNote: 'Файл — це звичайний текст без пароля. Тримай його там, де його не прочитають інші.',
    fileTitle: 'Мій щоденник — Затишок',
    full: 'У браузері закінчилося місце, і останні зміни не збереглися. Збережи щоденник у файл і видали кілька старих записів.',
  },
  en: {
    title: 'Private diary',
    lead: 'Write anything that is on your mind here. It is yours alone.',
    placeholder: 'What is on your mind today?',
    write: 'Entry',
    mood: 'Mood',
    moods: ['Happy', 'Calm', 'So-so', 'Sad', 'Angry', 'Tired'],
    autosave: 'Saved by itself as you write.',
    left: (n: number) => `${n} characters left`,
    fresh: 'New entry',
    entries: 'My entries',
    none: 'No entries yet. The first one can be very short.',
    open: 'Open the entry',
    remove: 'Delete the entry',
    removeAsk: 'Delete this entry? It cannot be brought back.',
    help: 'If things feel heavy, “Help” lists people you can talk to.',
    helpBtn: 'Help',
    careTitle: 'It sounds like things are very hard right now',
    careText: 'It is good that you are writing about it. You matter, and you do not have to stay alone with this. There are people who know how to listen and want to help.',
    careLine: 'The children’s helpline — 24/7 and anonymous, calls are free:',
    careDanger: 'If you are in danger right now:',
    careBtn: 'Open “Help”',
    carePrivate: 'Only you see this note: it appeared on your device and nobody learns about it. You can go on writing.',
    privacy: 'Privacy',
    privacyText: 'The diary is kept on this device only. Friends and guests never see it, and it is not sent anywhere.',
    noPass: 'Without a password, someone who uses this same browser could open it.',
    withPass: 'The diary is under a password: after the page is reloaded it has to be entered again.',
    warn: 'The password is not stored anywhere. If you forget it, the entries cannot be restored — remember it well.',
    noCrypto: 'A password cannot be set at this address: a secure connection (https) is needed.',
    setPass: 'Set a password',
    changePass: 'Change the password',
    removePass: 'Remove the password',
    lock: 'Lock',
    current: 'Current password',
    next: 'New password',
    again: 'New password again',
    ok: 'Done',
    cancel: 'Cancel',
    short: 'The password must be at least 4 characters long.',
    differ: 'The passwords do not match.',
    wrong: 'That password does not fit. Try again, there is no hurry.',
    passSet: 'The password is set. The diary is encrypted now.',
    passGone: 'The password is removed.',
    lockedTitle: 'The diary is locked',
    lockedLead: 'Enter the password to open your entries.',
    forgot: 'I do not remember the password',
    forgotAsk: 'Without the password nobody can open these entries. Erase them and start a new diary? This cannot be undone.',
    password: 'Password',
    unlock: 'Open',
    file: 'Save to a file',
    fileNote: 'The file is plain text without a password. Keep it where others will not read it.',
    fileTitle: 'My diary — Zatyshok',
    full: 'The browser has run out of room and the last changes were not saved. Save the diary to a file and delete a few old entries.',
  },
};

/** The private diary: thoughts that stay on this device (state/diary.ts). */
export function DiaryPanel() {
  const t = useTr(L);
  const locked = useDiary((s) => s.locked);
  const full = useDiary((s) => s.full);
  // what is typed is in memory at once; leaving the panel writes it out and drops entries left empty
  useEffect(
    () => () => {
      dropEmpty();
      void flush();
    },
    [],
  );
  return (
    <Panel title={t.title} icon="bookOpen">
      {full && (
        <Card tone="alert">
          <p className="small diary-full">{t.full}</p>
        </Card>
      )}
      {locked ? <Locked /> : <Open />}
    </Panel>
  );
}

function Locked() {
  const t = useTr(L);
  const [pass, setPass] = useState('');
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await unlock(pass);
    setBusy(false);
    setBad(!ok);
    setPass('');
  };
  return (
    <Card title={t.lockedTitle}>
      <form className="col diary-unlock" onSubmit={(e) => void submit(e)}>
        <p className="small">
          <Icon name="lock" size={12} /> {t.lockedLead}
        </p>
        <input className="nes-input" type="password" value={pass} aria-label={t.password} placeholder={t.password} autoComplete="current-password" onChange={(e) => setPass(e.target.value)} />
        <Btn type="submit" kind="primary" icon="lock" disabled={!pass || busy}>
          {t.unlock}
        </Btn>
        {bad && (
          <span className="small diary-note is-bad" role="alert">
            {t.wrong}
          </span>
        )}
        <span className="muted small">{t.warn}</span>
        <Btn small className="diary-forgot" onClick={() => confirm(t.forgotAsk) && eraseDiary()}>
          {t.forgot}
        </Btn>
      </form>
    </Card>
  );
}

function Open() {
  const t = useTr(L);
  const locale = useLang() === 'uk' ? 'uk-UA' : 'en-GB';
  const entries = useDiary((s) => s.entries);
  const [openId, setOpenId] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const cur = entries.find((e) => e.id === openId);
  const text = cur?.text ?? '';
  // once the heavy words were seen the card stays, so it does not blink away while the entry is edited
  const [care, setCare] = useState(false);
  const heavy = care || crisisWords(text);
  useEffect(() => {
    if (heavy && !care) setCare(true);
  }, [heavy, care]);
  const show = (id: string) => {
    dropEmpty(id);
    setOpenId(id);
    setCare(false);
    area.current?.focus();
    area.current?.scrollIntoView({ block: 'nearest' });
  };
  const save = () => {
    const blob = new Blob([diaryText(t.fileTitle, locale)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zatyshok-shchodennyk.txt';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  const days: { day: string; list: DiaryEntry[] }[] = [];
  for (const e of entries) {
    if (!e.text.trim()) continue;
    const day = new Date(e.at).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (days[days.length - 1]?.day === day) days[days.length - 1].list.push(e);
    else days.push({ day, list: [e] });
  }

  return (
    <>
      <Card title={cur ? new Date(cur.at).toLocaleString(locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : t.fresh}>
        <div className="col">
          {!cur && <span className="small">{t.lead}</span>}
          <textarea
            ref={area}
            className="nes-textarea diary-text"
            value={text}
            maxLength={MAX_TEXT}
            placeholder={t.placeholder}
            aria-label={t.write}
            onChange={(e) => setOpenId(saveEntry(openId, e.target.value, cur?.mood))}
          />
          {heavy && (
            <div className="diary-care" role="status">
              <b>
                <Icon name="heart" /> {t.careTitle}
              </b>
              <p>{t.careText}</p>
              <p>{t.careLine}</p>
              <Tel tel="tel:116111" text="116 111" />
              <p>{t.careDanger}</p>
              <Tel tel="tel:112" text="112" />
              <Btn kind="primary" icon="heart" block className="diary-care-help" onClick={() => openHelp('crisis')}>
                {t.careBtn}
              </Btn>
              <p className="small">{t.carePrivate}</p>
            </div>
          )}
          <div className="diary-moods" role="group" aria-label={t.mood}>
            {MOODS.map((m, i) => (
              <button type="button" key={m} className={cx('diary-mood', cur?.mood === m && 'on')} aria-label={t.moods[i]} title={t.moods[i]} aria-pressed={cur?.mood === m} onClick={() => setOpenId(saveEntry(openId, text, cur?.mood === m ? undefined : m))}>
                {m}
              </button>
            ))}
          </div>
          <div className="row nowrap">
            <EmojiPicker className="diary-emoji" onPick={(e) => setOpenId(saveEntry(openId, insertAt(area.current, text, e).slice(0, MAX_TEXT), cur?.mood))} />
            <span className="muted small diary-saved grow">{text.length > MAX_TEXT - 300 ? t.left(MAX_TEXT - text.length) : t.autosave}</span>
          </div>
          {cur && (
            <div className="row">
              <Btn kind="primary" icon="plus" className="grow diary-new" onClick={() => show('')}>
                {t.fresh}
              </Btn>
            </div>
          )}
        </div>
      </Card>

      <Card title={t.entries}>
        {!days.length && <p className="muted small diary-none">{t.none}</p>}
        {days.map((d) => (
          <div key={d.day} className="diary-day">
            <b className="small">{d.day}</b>
            {d.list.map((e) => (
              <div key={e.id} className={cx('diary-entry', e.id === openId && 'on')}>
                <button type="button" className="diary-open" aria-label={t.open} onClick={() => show(e.id)}>
                  <span className="diary-time">
                    {new Date(e.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} {e.mood}
                  </span>
                  <span className="diary-preview">{e.text}</span>
                </button>
                <button
                  type="button"
                  className="diary-del"
                  aria-label={t.remove}
                  title={t.remove}
                  onClick={() => {
                    if (!window.confirm(t.removeAsk)) return;
                    removeEntry(e.id);
                    if (e.id === openId) setOpenId('');
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ))}
          </div>
        ))}
        <div className="row diary-help">
          <span className="muted small grow">{t.help}</span>
          <Btn small icon="heart" onClick={() => openHelp()}>
            {t.helpBtn}
          </Btn>
        </div>
      </Card>

      <Privacy onSave={save} can={entries.some((e) => e.text.trim())} />
    </>
  );
}

type Mode = '' | 'set' | 'change' | 'remove';

function Privacy({ onSave, can }: { onSave(): void; can: boolean }) {
  const t = useTr(L);
  const secret = useDiary((s) => s.secret);
  const [mode, setMode] = useState<Mode>('');
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useLive.getState().showToast;
  const start = (m: Mode) => {
    setMode(m);
    setF({ current: '', next: '', again: '' });
    setNote('');
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode !== 'remove' && f.next.length < 4) return setNote(t.short);
    if (mode !== 'remove' && f.next !== f.again) return setNote(t.differ);
    setBusy(true);
    const ok = mode === 'set' || (await rightPassword(f.current));
    if (ok) await setPassword(mode === 'remove' ? null : f.next);
    setBusy(false);
    if (!ok) return setNote(t.wrong);
    toast(mode === 'remove' ? t.passGone : t.passSet);
    start('');
  };
  const field = (k: keyof typeof f, label: string, auto: string) => (
    <input className={`nes-input diary-pass-${k}`} type="password" value={f[k]} aria-label={label} placeholder={label} autoComplete={auto} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  );
  return (
    <Card title={t.privacy}>
      <div className="col">
        <span className="small">{t.privacyText}</span>
        <span className="small diary-state">
          <Icon name="lock" size={12} /> {secret ? t.withPass : t.noPass}
        </span>
        {!canLock() ? (
          <span className="muted small">{t.noCrypto}</span>
        ) : mode ? (
          <form className="col diary-pass" onSubmit={(e) => void submit(e)}>
            {mode !== 'set' && field('current', t.current, 'current-password')}
            {mode !== 'remove' && field('next', t.next, 'new-password')}
            {mode !== 'remove' && field('again', t.again, 'new-password')}
            {mode !== 'remove' && <span className="small diary-warn">{t.warn}</span>}
            {note && (
              <span className="small diary-note is-bad" role="alert">
                {note}
              </span>
            )}
            <div className="row">
              <Btn type="submit" kind="primary" className="grow" disabled={busy}>
                {t.ok}
              </Btn>
              <Btn onClick={() => start('')}>{t.cancel}</Btn>
            </div>
          </form>
        ) : secret ? (
          <div className="row">
            <Btn icon="lock" className="diary-lock" onClick={() => void lock()}>
              {t.lock}
            </Btn>
            <Btn small className="diary-change" onClick={() => start('change')}>
              {t.changePass}
            </Btn>
            <Btn small className="diary-unset" onClick={() => start('remove')}>
              {t.removePass}
            </Btn>
          </div>
        ) : (
          <Btn icon="lock" className="diary-set" onClick={() => start('set')}>
            {t.setPass}
          </Btn>
        )}
        <Btn icon="save" className="diary-file" disabled={!can} onClick={onSave}>
          {t.file}
        </Btn>
        <span className="muted small">{t.fileNote}</span>
      </div>
    </Card>
  );
}
