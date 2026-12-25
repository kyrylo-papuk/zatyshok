import { useEffect, useId, useRef, useState } from 'react';
import { exportIcs, gcalLink, MAX_ICS, MAX_IMPORT, parseIcs } from '../../content/ics';
import { dayName, useLang, useTr, weekday } from '../../i18n';
import { lessonNow, safeUrl, useApp, useLive, type Lesson } from '../../state/store';
import '../../styles/panels.css';
import { Btn, Card, cx, Icon, Panel, Seg } from '../kit';
import { DIARIES, DIARY } from '../../content/diaries';
import { GoogleScheduleCard } from './GoogleCards';

const L = {
  uk: {
    title: 'Розклад',
    add: 'Додати урок',
    edit: 'Змінити урок',
    join: 'Зайти',
    empty: 'У цей день уроків ще немає. Додай перший, і він зʼявиться вгорі екрана.',
    name: 'Назва уроку',
    day: 'День',
    start: 'Початок',
    end: 'Кінець',
    link: 'Посилання на урок — Google Meet, Zoom…',
    repeat: 'Повторити в інші дні',
    save: 'Зберегти',
    cancel: 'Скасувати',
    needTitle: 'Напиши назву уроку.',
    needTimes: 'Кінець має бути пізніше за початок.',
    badLink: 'Це не схоже на веб-посилання. Перевір, будь ласка.',
    added: 'Урок додано',
    addedMany: (n: number) => `Додано уроків: ${n}`,
    saved: 'Збережено',
    removed: 'Урок видалено',
    editLbl: 'Змінити',
    delLbl: 'Видалити урок',
    now: 'зараз',
    hint: 'За 5 хвилин до уроку зʼявиться нагадування, а найближчий урок видно у верхній панелі.',
    calTitle: 'Google Календар',
    calText: 'Розклад можна перенести зі свого календаря сюди і звідси назад у календар — файлом .ics.',
    calName: 'Затишок — розклад',
    icsIn: 'Взяти з файлу',
    icsOut: 'Зберегти у файл',
    icsBad: 'Це не схоже на файл календаря. Потрібен файл .ics.',
    icsBig: 'Файл завеликий: можна до 8 МБ.',
    icsEmpty: 'У цьому файлі немає подій.',
    icsNone: 'У файлі немає щотижневих подій і подій на найближчі 7 днів.',
    icsKnown: 'Усі уроки з цього файлу вже є в розкладі.',
    icsWere: (n: number) => `Уже були в розкладі: ${n}.`,
    icsSkipped: (n: number) => `Пропущено подій: ${n}.`,
    icsMore: (n: number) => `Узято перші ${n} уроків.`,
    icsSaved: 'Файл zatyshok-rozklad.ics збережено. Тепер його можна імпортувати в календар.',
    how: 'Як це зробити?',
    howIn: 'З Google Календаря сюди: на компʼютері відкрий calendar.google.com → «Налаштування» → «Імпорт і експорт» → «Експортувати». Розпакуй архів і вибери тут файл .ics.',
    howOut: 'Звідси в Google Календар: збережи файл, а в календарі відкрий «Налаштування» → «Імпорт і експорт» → «Імпортувати».',
    howOne: 'Один урок можна додати і з телефона: натисни олівець біля уроку, а потім «Додати в Google Календар».',
    howWhat: 'З файлу беремо події, які повторюються щотижня й зараз тривають, і події найближчих 7 днів. Події на весь день пропускаємо.',
    howPrivate: 'Файл читається тільки на цьому пристрої й нікуди не надсилається.',
    toGcal: 'Додати в Google Календар',
    today: 'сьогодні',
  },
  en: {
    title: 'Schedule',
    add: 'Add a lesson',
    edit: 'Edit lesson',
    join: 'Join',
    empty: 'No lessons on this day yet. Add the first one and it will show at the top of the screen.',
    name: 'Lesson name',
    day: 'Day',
    start: 'Start',
    end: 'End',
    link: 'Lesson link — Google Meet, Zoom…',
    repeat: 'Repeat on other days',
    save: 'Save',
    cancel: 'Cancel',
    needTitle: 'Please write a name for the lesson.',
    needTimes: 'The end must be later than the start.',
    badLink: 'That does not look like a web link. Please check it.',
    added: 'Lesson added',
    addedMany: (n: number) => `Lessons added: ${n}`,
    saved: 'Saved',
    removed: 'Lesson removed',
    editLbl: 'Edit',
    delLbl: 'Delete lesson',
    now: 'now',
    hint: 'A reminder appears 5 minutes before a lesson, and the next lesson shows in the top bar.',
    calTitle: 'Google Calendar',
    calText: 'You can bring your schedule in from your calendar and take it back out, as an .ics file.',
    calName: 'Zatyshok — schedule',
    icsIn: 'Take from a file',
    icsOut: 'Save to a file',
    icsBad: 'That does not look like a calendar file. An .ics file is needed.',
    icsBig: 'The file is too big: up to 8 MB is fine.',
    icsEmpty: 'There are no events in this file.',
    icsNone: 'The file has no weekly events and no events in the coming 7 days.',
    icsKnown: 'All the lessons from this file are already in the schedule.',
    icsWere: (n: number) => `Already in the schedule: ${n}.`,
    icsSkipped: (n: number) => `Events left out: ${n}.`,
    icsMore: (n: number) => `The first ${n} lessons were taken.`,
    icsSaved: 'The file zatyshok-rozklad.ics is saved. Now you can import it into your calendar.',
    how: 'How do I do that?',
    howIn: 'From Google Calendar to here: on a computer open calendar.google.com → Settings → Import & export → Export. Unpack the archive and pick the .ics file here.',
    howOut: 'From here to Google Calendar: save the file, then in the calendar open Settings → Import & export → Import.',
    howOne: 'One lesson can be added from a phone too: press the pencil next to the lesson, then “Add to Google Calendar”.',
    howWhat: 'From the file we take events that repeat every week and are going on now, and events of the coming 7 days. All-day events are left out.',
    howPrivate: 'The file is read only on this device and is sent nowhere.',
    toGcal: 'Add to Google Calendar',
    today: 'today',
  },
};

const DAYS = [0, 1, 2, 3, 4, 5, 6];

function LessonForm({ initial, day, onDone }: { initial: Lesson | null; day: number; onDone(): void }) {
  const t = useTr(L);
  const lang = useLang();
  const uid = useId();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [d, setD] = useState(initial?.day ?? day);
  const [start, setStart] = useState(initial?.start ?? '09:00');
  const [end, setEnd] = useState(initial?.end ?? '09:45');
  const [link, setLink] = useState(initial?.link ?? '');
  const [more, setMore] = useState<number[]>([]);
  const [err, setErr] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = title.trim().slice(0, 40);
    if (!name) return setErr(t.needTitle);
    if (!start || !end || end <= start) return setErr(t.needTimes);
    let url: string | undefined;
    const raw = link.trim();
    if (raw) {
      const fixed = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
      const ok = safeUrl(fixed);
      if (!ok) return setErr(t.badLink);
      url = ok;
    }
    const st = useApp.getState();
    const toast = useLive.getState().showToast;
    if (initial) {
      st.updateLesson(initial.id, { title: name, day: d, start, end, link: url });
      toast(t.saved);
    } else {
      const days = [d, ...more.filter((x) => x !== d)];
      days.forEach((x) => st.addLesson({ day: x, start, end, title: name, link: url }));
      toast(days.length > 1 ? t.addedMany(days.length) : t.added);
    }
    onDone();
  };

  return (
    <Card title={initial ? t.edit : t.add} tone="warm">
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label className="flabel" htmlFor={uid + 't'}>
            {t.name}
          </label>
          <input id={uid + 't'} className="nes-input" maxLength={40} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <span className="flabel">{t.day}</span>
          <Seg value={d} onChange={setD} options={DAYS.map((x) => ({ value: x, label: dayName(x, lang) }))} />
        </div>
        <div className="row nowrap">
          <div className="field grow">
            <label className="flabel" htmlFor={uid + 's'}>
              {t.start}
            </label>
            <input id={uid + 's'} type="time" className="nes-input" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className="field grow">
            <label className="flabel" htmlFor={uid + 'e'}>
              {t.end}
            </label>
            <input id={uid + 'e'} type="time" className="nes-input" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label className="flabel" htmlFor={uid + 'l'}>
            {t.link}
          </label>
          <input id={uid + 'l'} type="url" inputMode="url" className="nes-input" value={link} onChange={(e) => setLink(e.target.value)} />
        </div>
        {!initial && (
          <div className="field">
            <span className="flabel">{t.repeat}</span>
            <div className="day-toggles">
              {DAYS.map((x) => (
                <button
                  type="button"
                  key={x}
                  className={cx('day-toggle', (x === d || more.includes(x)) && 'on')}
                  aria-pressed={x === d || more.includes(x)}
                  disabled={x === d}
                  onClick={() => setMore(more.includes(x) ? more.filter((y) => y !== x) : [...more, x])}
                >
                  {dayName(x, lang)}
                </button>
              ))}
            </div>
          </div>
        )}
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        <div className="row">
          <Btn kind="primary" icon="check" type="submit" className="grow">
            {t.save}
          </Btn>
          <Btn onClick={onDone}>{t.cancel}</Btn>
        </div>
        {initial && start && end && end > start && (
          <a
            className="gcal-link"
            href={gcalLink({ ...initial, title: title.trim() || initial.title, day: d, start, end, link: link.trim() || undefined })}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="externalLink" />
            <span>{t.toGcal}</span>
          </a>
        )}
      </form>
    </Card>
  );
}

/** The schedule comes in from a calendar file and goes back out; the file is read on the device and sent nowhere. */
const D = {
  uk: {
    title: 'Шкільний щоденник',
    pick: 'Обери свій шкільний щоденник',
    none: 'не обрано',
    open: 'Відкрити щоденник',
    note: 'Щоденники не дають іншим застосункам читати оцінки й розклад, тому «Затишок» лише відкриває твій щоденник у новій вкладці. Розклад можна перенести файлом календаря або з Google Календаря — картки вище.',
  },
  en: {
    title: 'School diary',
    pick: 'Choose your school diary',
    none: 'not chosen',
    open: 'Open the diary',
    note: 'School diaries do not let other apps read marks or the timetable, so Zatyshok only opens your diary in a new tab. The timetable can be brought over with a calendar file or from Google Calendar — the cards above.',
  },
};

/** A shortcut to the student's own school diary. */
function DiaryCard() {
  const t = useTr(D);
  const id = useApp((s) => s.diary);
  const d = DIARY[id];
  return (
    <Card title={t.title}>
      <div className="col">
        <select className="club-select" value={d ? id : ''} aria-label={t.pick} onChange={(e) => useApp.getState().setDiary(e.target.value)}>
          <option value="">{t.pick}: {t.none}</option>
          {DIARIES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        {d && (
          <a className="nes-btn is-primary diary-open" href={d.url} target="_blank" rel="noopener noreferrer">
            {t.open}: {d.name}
          </a>
        )}
        <span className="muted small">{t.note}</span>
      </div>
    </Card>
  );
}

function CalendarCard() {
  const t = useTr(L);
  const lang = useLang();
  const count = useApp((s) => s.lessons.length);
  const picker = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    const say = (text: string, bad = true) => setNote({ text, bad });
    if (file.size > MAX_ICS) return say(t.icsBig);
    let text = '';
    try {
      text = await file.text();
    } catch {
      return say(t.icsBad);
    }
    const res = parseIcs(text, { lang });
    if (!res.calendar) return say(t.icsBad);
    if (!res.lessons.length) return say(res.events ? t.icsNone : t.icsEmpty);
    const added = useApp.getState().addLessons(res.lessons);
    const parts = [added ? t.addedMany(added) + '.' : t.icsKnown];
    if (added && added < res.lessons.length) parts.push(t.icsWere(res.lessons.length - added));
    if (res.skipped) parts.push(t.icsSkipped(res.skipped));
    if (res.more) parts.push(t.icsMore(MAX_IMPORT));
    say(parts.join(' '), false);
    if (added) useLive.getState().showToast(t.addedMany(added));
  };

  const save = () => {
    const blob = new Blob([exportIcs(useApp.getState().lessons, { name: t.calName })], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zatyshok-rozklad.ics';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setNote({ text: t.icsSaved, bad: false });
  };

  return (
    <Card title={t.calTitle}>
      <p className="small">{t.calText}</p>
      <div className="row">
        <Btn icon="upload" className="grow ics-in" onClick={() => picker.current?.click()}>
          {t.icsIn}
        </Btn>
        <Btn icon="download" className="grow ics-out" disabled={!count} onClick={save}>
          {t.icsOut}
        </Btn>
      </div>
      <input
        ref={picker}
        className="ics-picker"
        type="file"
        accept=".ics,.ical,text/calendar"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void read(f);
        }}
      />
      {note && (
        <p className={cx('small ics-note', note.bad ? 'bad-text' : 'ok-text')} role="status">
          {note.text}
        </p>
      )}
      <details className="how">
        <summary>{t.how}</summary>
        <ul>
          <li>{t.howIn}</li>
          <li>{t.howOut}</li>
          <li>{t.howOne}</li>
          <li>{t.howWhat}</li>
          <li>{t.howPrivate}</li>
        </ul>
      </details>
    </Card>
  );
}

export function SchedulePanel() {
  const t = useTr(L);
  const lang = useLang();
  const lessons = useApp((s) => s.lessons);
  const todayIdx = weekday();
  const [day, setDay] = useState(todayIdx);
  const [form, setForm] = useState<Lesson | 'new' | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const current = lessonNow(lessons);
  const nowId = current?.now ? current.lesson.id : null;
  const list = lessons.filter((l) => l.day === day).sort((a, b) => a.start.localeCompare(b.start));

  const remove = (id: string) => {
    useApp.getState().removeLesson(id);
    useLive.getState().showToast(t.removed);
    if (typeof form === 'object' && form?.id === id) setForm(null);
  };

  return (
    <Panel title={t.title} icon="calendar">
      <Seg value={day} onChange={setDay} options={DAYS.map((x) => ({ value: x, label: x === todayIdx ? `${dayName(x, lang)} •` : dayName(x, lang) }))} />
      {day === todayIdx && <span className="muted small">• {t.today}</span>}

      {list.length === 0 ? (
        <div className="empty">{t.empty}</div>
      ) : (
        <div className="col">
          {list.map((l) => {
            const url = safeUrl(l.link);
            return (
              <div key={l.id} className={cx('lesson', l.id === nowId && 'is-now')}>
                <div className="lesson-time">
                  {l.start}
                  <br />
                  {l.end}
                </div>
                <div className="grow">
                  <div className="lesson-title">{l.title}</div>
                  {l.id === nowId && <span className="muted small">{t.now}</span>}
                </div>
                {url && (
                  <a className="nes-btn is-success is-small" style={{ width: 'auto' }} href={url} target="_blank" rel="noopener noreferrer">
                    {t.join}
                  </a>
                )}
                <button type="button" className="icon-btn" aria-label={`${t.editLbl}: ${l.title}`} onClick={() => setForm(l)}>
                  <Icon name="pencil" />
                </button>
                <button type="button" className="icon-btn" aria-label={`${t.delLbl}: ${l.title}`} onClick={() => remove(l.id)}>
                  <Icon name="trash" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {form ? (
        <LessonForm key={form === 'new' ? 'new' : form.id} initial={form === 'new' ? null : form} day={day} onDone={() => setForm(null)} />
      ) : (
        <Btn kind="primary" icon="plus" onClick={() => setForm('new')}>
          {t.add}
        </Btn>
      )}

      <p className="muted small">{t.hint}</p>
      <CalendarCard />
      <GoogleScheduleCard />
      <DiaryCard />
    </Panel>
  );
}
