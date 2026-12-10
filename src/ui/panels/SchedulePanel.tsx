import { useEffect, useId, useState } from 'react';
import { dayName, useLang, useTr, weekday } from '../../i18n';
import { lessonNow, safeUrl, useApp, useLive, type Lesson } from '../../state/store';
import '../../styles/panels.css';
import { Btn, Card, cx, Icon, Panel, Seg } from '../kit';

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
    gcal: 'Імпорт із Google Календаря зʼявиться пізніше.',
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
    gcal: 'Google Calendar import is coming later.',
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
      </form>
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
      <p className="muted small">{t.gcal}</p>
    </Panel>
  );
}
