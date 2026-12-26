// The Google cards of the panels: the account (settings), Calendar and Classroom homework (schedule),
// Classroom classes as clubs (friends → clubs). What they do lives in src/google.
import { useState } from 'react';
import { calendarLessons, classClub, configured, listClassmates, listCourses, listHomework, signIn, signOut, useGoogle, whyOf, type Classmate, type Course, type Fail, type Homework } from '../../google';
import { useLang, useTr } from '../../i18n';
import { CLUBS } from '../../net/social';
import { MAX_CLUBS, useApp, useLive, type Club } from '../../state/store';
import { Btn, Card, cx, Icon } from '../kit';

const L = {
  uk: {
    title: 'Google для навчання',
    notSet: 'Вхід через Google ще не налаштовано.',
    notSetOwner: 'Його вмикає власник сайту — як саме, написано у файлі GOOGLE.md.',
    lead: 'Зі шкільним акаунтом Google можна взяти розклад із Календаря, побачити завдання й класи з Classroom і створити зустріч у Meet.',
    signIn: 'Увійти через Google',
    signOut: 'Вийти',
    signedIn: 'Вхід через Google виконано',
    keep: 'Затишок нічого не зберігає на сервері: дані з Google читає тільки ця вкладка. Після перезавантаження сторінки треба увійти знову.',
    wait: 'Зачекай…',
    fails: {
      unconfigured: 'Вхід через Google ще не налаштовано.',
      closed: 'Вікно Google закрилося раніше, ніж вхід завершився. Спробуй ще раз.',
      blocked: 'Браузер не дав відкрити вікно Google. Натисни кнопку ще раз або дозволь спливні вікна для цього сайту.',
      denied: 'Google не дав доступу. Спробуй ще раз і дозволь те, що просить Затишок.',
      forbidden: 'Школа або акаунт не дозволяє це показувати. Запитай у вчителя чи адміністратора школи.',
      offline: 'Не вдалося звʼязатися з Google. Перевір інтернет і спробуй ще раз.',
      failed: 'Щось пішло не так. Спробуй трохи пізніше.',
    } as Record<Fail, string>,
    calTitle: 'Google Календар і Classroom',
    calText: 'Уроки на найближчі 7 днів із твого календаря й календарів класів додадуться в розклад.',
    calBtn: 'Взяти уроки з Google Календаря',
    calNone: 'На найближчі 7 днів у календарі немає подій із часом.',
    calAdded: (n: number) => `Додано уроків: ${n}.`,
    calKnown: 'Ці уроки вже є в розкладі.',
    calSkipped: (n: number) => `Пропущено подій: ${n} (на цілий день або скасовані).`,
    nameless: 'Подія',
    hwBtn: 'Показати завдання з Classroom',
    hwTitle: 'Завдання з Classroom',
    hwNone: 'Завдань із дедлайном попереду немає 🎉',
    due: 'до',
    open: 'Відкрити в Classroom',
    classesTitle: 'Класи з Google Classroom',
    classesPlain: 'Твої класи з Google Classroom і ті, хто в них навчається.',
    classesLead: 'Клуб класу показує, хто з однокласників зараз у Затишку. Усі, хто натисне цю кнопку у своєму Затишку, опиняться в одному клубі — посилання не потрібне.',
    classesBtn: 'Показати мої класи',
    classesNone: 'У цьому акаунті немає активних класів.',
    makeClub: 'Створити клуб класу',
    clubReady: 'Клуб класу вже є',
    clubMade: 'Клуб класу створено 🙂 Однокласники потраплять у нього, коли зроблять те саме.',
    clubFull: `Клубів може бути до ${MAX_CLUBS}. Вийди з якогось, щоб додати клуб класу.`,
    mates: 'Однокласники',
    matesNone: 'Список порожній.',
    matesHidden: 'Школа не показує учням список класу.',
  },
  en: {
    title: 'Google for school',
    notSet: 'Google sign-in is not set up yet.',
    notSetOwner: 'The site owner switches it on — the steps are in the GOOGLE.md file.',
    lead: 'With a school Google account you can take the schedule from Calendar, see homework and classes from Classroom and start a Meet call.',
    signIn: 'Sign in with Google',
    signOut: 'Sign out',
    signedIn: 'Signed in with Google',
    keep: 'Zatyshok keeps nothing on a server: only this tab reads the data from Google. After the page is reloaded you sign in again.',
    wait: 'One moment…',
    fails: {
      unconfigured: 'Google sign-in is not set up yet.',
      closed: 'The Google window closed before the sign-in finished. Try again.',
      blocked: 'The browser did not let the Google window open. Press the button again or allow pop-ups for this site.',
      denied: 'Google did not give access. Try again and allow what Zatyshok asks for.',
      forbidden: 'The school or the account does not allow this to be shown. Ask a teacher or the school administrator.',
      offline: 'Could not reach Google. Check your internet and try again.',
      failed: 'Something went wrong. Try a little later.',
    } as Record<Fail, string>,
    calTitle: 'Google Calendar and Classroom',
    calText: 'Lessons of the coming 7 days from your calendar and your class calendars are added to the schedule.',
    calBtn: 'Take lessons from Google Calendar',
    calNone: 'There are no timed events in the calendar for the coming 7 days.',
    calAdded: (n: number) => `Lessons added: ${n}.`,
    calKnown: 'These lessons are already in the schedule.',
    calSkipped: (n: number) => `Events left out: ${n} (all-day or cancelled).`,
    nameless: 'Event',
    hwBtn: 'Show homework from Classroom',
    hwTitle: 'Homework from Classroom',
    hwNone: 'No homework with a deadline ahead 🎉',
    due: 'due',
    open: 'Open in Classroom',
    classesTitle: 'Classes from Google Classroom',
    classesPlain: 'Your Google Classroom classes and who is in them.',
    classesLead: 'A class club shows which classmates are in Zatyshok right now. Everyone who presses this button in their own Zatyshok lands in the same club — no link needed.',
    classesBtn: 'Show my classes',
    classesNone: 'This account has no active classes.',
    makeClub: 'Make a class club',
    clubReady: 'The class club is there',
    clubMade: 'The class club is made 🙂 Classmates get into it when they do the same.',
    clubFull: `There can be up to ${MAX_CLUBS} clubs. Leave one to add the class club.`,
    mates: 'Classmates',
    matesNone: 'The list is empty.',
    matesHidden: 'The school does not show the class list to students.',
  },
};

function NotSetUp() {
  const t = useTr(L);
  return (
    <p className="small muted g-off">
      {t.notSet} {t.notSetOwner}
    </p>
  );
}

/** One thing at a time from a button: `busy` while it runs, a calm note when it does not work out. */
function useRun() {
  const t = useTr(L);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const run = async (job: () => Promise<string | void>) => {
    setBusy(true);
    setNote(null);
    try {
      const text = await job();
      if (text) setNote({ text, bad: false });
    } catch (e) {
      setNote({ text: t.fails[whyOf(e)], bad: true });
    } finally {
      setBusy(false);
    }
  };
  const said = note && (
    <p className={cx('small g-note', note.bad ? 'bad-text' : 'ok-text')} role="status">
      {note.text}
    </p>
  );
  return { busy, run, said };
}

const Pic = ({ src }: { src: string }) => (src ? <img className="g-pic" src={src} alt="" width={32} height={32} referrerPolicy="no-referrer" /> : <span className="g-pic" aria-hidden />);

/** Settings: who is signed in with Google, and the way out. */
export function GoogleAccountCard() {
  const t = useTr(L);
  const user = useGoogle((s) => s.user);
  const { busy, run, said } = useRun();
  return (
    <Card title={t.title}>
      {!configured() ? (
        <NotSetUp />
      ) : user ? (
        <div className="row nowrap g-user">
          <Pic src={user.picture} />
          <div className="grow">
            <b>{user.name}</b>
            <div className="small muted">{t.signedIn}</div>
          </div>
          <Btn small icon="logout" className="g-out" onClick={signOut}>
            {t.signOut}
          </Btn>
        </div>
      ) : (
        <>
          <p className="small">{t.lead}</p>
          <Btn icon="userPlus" block className="g-in" disabled={busy} onClick={() => void run(signIn)}>
            {busy ? t.wait : t.signIn}
          </Btn>
          {said}
          <p className="small muted">{t.keep}</p>
        </>
      )}
    </Card>
  );
}

/** Schedule: lessons from Google Calendar, homework from Classroom. */
export function GoogleScheduleCard() {
  const t = useTr(L);
  const lang = useLang();
  const cal = useRun();
  const hw = useRun();
  const [work, setWork] = useState<Homework[] | null>(null);

  const takeLessons = () =>
    cal.run(async () => {
      const res = await calendarLessons(t.nameless);
      if (!res.lessons.length) return t.calNone;
      const added = useApp.getState().addLessons(res.lessons);
      if (added) useLive.getState().showToast(t.calAdded(added));
      return [added ? t.calAdded(added) : t.calKnown, res.skipped ? t.calSkipped(res.skipped) : ''].filter(Boolean).join(' ');
    });
  const when = (ms: number) => new Date(ms).toLocaleString(lang === 'uk' ? 'uk-UA' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <Card title={t.calTitle}>
      {!configured() ? (
        <NotSetUp />
      ) : (
        <>
          <p className="small">{t.calText}</p>
          <div className="col">
            <Btn icon="calendar" className="g-cal" disabled={cal.busy} onClick={() => void takeLessons()}>
              {cal.busy ? t.wait : t.calBtn}
            </Btn>
            {cal.said}
            <Btn icon="bookOpen" className="g-hw" disabled={hw.busy} onClick={() => void hw.run(async () => setWork(await listHomework()))}>
              {hw.busy ? t.wait : t.hwBtn}
            </Btn>
            {hw.said}
          </div>
          {work && (
            <div className="col g-work" aria-label={t.hwTitle}>
              {!work.length && <span className="small muted">{t.hwNone}</span>}
              {work.map((w) => (
                <div className="g-task" key={w.id}>
                  <b>{w.title}</b>
                  <div className="small muted">
                    {w.course} · {t.due} {when(w.due)}
                  </div>
                  {w.link && (
                    <a className="small" href={w.link} target="_blank" rel="noopener noreferrer">
                      {t.open} <Icon name="externalLink" size={12} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

/** Friends → clubs: the Classroom classes, each with a club all its classmates land in. */
export function GoogleClassesCard() {
  const t = useTr(L);
  const clubs = useApp((s) => s.clubs);
  const { busy, run, said } = useRun();
  const [classes, setClasses] = useState<{ course: Course; club: Club }[] | null>(null);
  const [mates, setMates] = useState<Record<string, Classmate[] | 'hidden'>>({});
  const toast = useLive.getState().showToast;

  const load = () =>
    run(async () => {
      const courses = await listCourses();
      setClasses(await Promise.all(courses.map(async (course) => ({ course, club: await classClub(course) }))));
    });
  const showMates = (id: string) => {
    if (mates[id]) return;
    listClassmates(id).then(
      (list) => setMates((m) => ({ ...m, [id]: list })),
      () => setMates((m) => ({ ...m, [id]: 'hidden' })),
    );
  };

  return (
    <Card title={t.classesTitle}>
      {!configured() ? (
        <NotSetUp />
      ) : (
        <>
          <p className="small">{CLUBS ? t.classesLead : t.classesPlain}</p>
          {!classes && (
            <Btn icon="users" block className="g-classes" disabled={busy} onClick={() => void load()}>
              {busy ? t.wait : t.classesBtn}
            </Btn>
          )}
          {said}
          {classes && !classes.length && <p className="small muted">{t.classesNone}</p>}
          {classes?.map(({ course, club }) => {
            const list = mates[course.id];
            const has = clubs.some((c) => c.code === club.code);
            return (
              <div className="g-class" key={course.id}>
                <b>{course.name}</b> {course.section && <span className="small muted">· {course.section}</span>}
                <div className="row" style={{ marginTop: 6, display: CLUBS ? undefined : 'none' }}>
                  {has ? (
                    <span className="small ok-text">{t.clubReady} ✓</span>
                  ) : (
                    <Btn small kind="primary" icon="users" className="g-club" onClick={() => toast(useApp.getState().addClub(club) ? t.clubMade : t.clubFull)}>
                      {t.makeClub}
                    </Btn>
                  )}
                </div>
                <details className="how" onToggle={(e) => e.currentTarget.open && showMates(course.id)}>
                  <summary>{t.mates}</summary>
                  {!list ? (
                    <p className="small muted">{t.wait}</p>
                  ) : list === 'hidden' ? (
                    <p className="small muted">{t.matesHidden}</p>
                  ) : !list.length ? (
                    <p className="small muted">{t.matesNone}</p>
                  ) : (
                    <div className="g-mates">
                      {list.map((m, i) => (
                        <span className="g-mate" key={i}>
                          <Pic src={m.photo} /> {m.name}
                        </span>
                      ))}
                    </div>
                  )}
                </details>
              </div>
            );
          })}
        </>
      )}
    </Card>
  );
}
