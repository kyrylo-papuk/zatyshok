import { dayName, useLang, useTr, weekday } from '../../i18n';
import { dayKey, lastDays, SLEEP_NORM, sleepHours, useApp, useLive } from '../../state/store';
import '../../styles/panels.css';
import { AvatarPic, Btn, Card, cx, Panel } from '../kit';

const L = {
  uk: {
    title: 'Мій тиждень',
    focus: 'Фокус',
    total: 'усього',
    sessions: 'сесій',
    sleep: 'Сон',
    calm: 'Спокій',
    calmUnit: 'вправ',
    lessons: 'Уроків у розкладі',
    nights: (n: number) => `Записано ночей: ${n}`,
    avg: (h: string, a: number, b: number) => `У середньому ${h} год (норма ${a}–${b} год)`,
    ok: 'у нормі',
    low: 'трохи замало',
    few: 'даних ще мало',
    hm: (h: number, m: number) => (h ? `${h} год ${m} хв` : `${m} хв`),
    chart: 'Хвилини фокусу по днях',
    nobody: 'Без імені',
    start: 'Почни з малого: 15 хвилин фокусу.',
    streak: (n: number) => `Фокус ${n} ${n < 5 ? 'дні' : 'днів'} поспіль. Так тримати!`,
    some: (m: string) => `Цього тижня вже ${m} фокусу. Гарний початок!`,
    calmOnly: 'Ти знаходиш час і для спокою, а це теж важлива робота.',
    go: 'Перейти',
    focusBtn: 'Фокус',
    sleepBtn: 'Сон',
    calmBtn: 'Спокій',
  },
  en: {
    title: 'My week',
    focus: 'Focus',
    total: 'in total',
    sessions: 'sessions',
    sleep: 'Sleep',
    calm: 'Calm',
    calmUnit: 'exercises',
    lessons: 'Lessons in the schedule',
    nights: (n: number) => `Nights logged: ${n}`,
    avg: (h: string, a: number, b: number) => `Average ${h} h (recommended ${a}–${b} h)`,
    ok: 'on track',
    low: 'a bit short',
    few: 'not enough data yet',
    hm: (h: number, m: number) => (h ? `${h} h ${m} min` : `${m} min`),
    chart: 'Focus minutes per day',
    nobody: 'No name',
    start: 'Start small: 15 minutes of focus.',
    streak: (n: number) => `${n} days in a row with focus. Keep it up!`,
    some: (m: string) => `${m} of focus this week already. A good start!`,
    calmOnly: 'You make time for calm too, and that is important work.',
    go: 'Go to',
    focusBtn: 'Focus',
    sleepBtn: 'Sleep',
    calmBtn: 'Calm',
  },
};

export function WeekPanel() {
  const t = useTr(L);
  const lang = useLang();
  const profile = useApp((s) => s.profile);
  const stats = useApp((s) => s.stats);
  const sleep = useApp((s) => s.sleep);
  const lessons = useApp((s) => s.lessons);
  const open = useLive.getState().openPanel;

  const days = lastDays(7);
  const today = dayKey();
  const mins = days.map((k) => stats[k]?.focusMin ?? 0);
  const total = mins.reduce((a, b) => a + b, 0);
  const sessions = days.reduce((a, k) => a + (stats[k]?.sessions ?? 0), 0);
  const calm = days.reduce((a, k) => a + (stats[k]?.calm ?? 0), 0);
  const maxMin = Math.max(...mins, 1);

  const nights = sleep.filter((e) => days.includes(e.date));
  const avg = nights.length ? nights.reduce((a, e) => a + sleepHours(e), 0) / nights.length : 0;
  const [lo, hi] = SLEEP_NORM[profile.age];
  const status = nights.length < 2 ? t.few : avg >= lo ? t.ok : t.low;

  // Days in a row with focus, counting back from today (today may still be empty).
  let streak = 0;
  for (let i = mins.length - 1; i >= 0; i--) {
    if (mins[i] > 0) streak++;
    else if (i !== mins.length - 1) break;
  }

  const totalText = t.hm(Math.floor(total / 60), total % 60);
  const closing = streak >= 3 ? t.streak(streak) : total > 0 ? t.some(totalText) : calm > 0 ? t.calmOnly : t.start;

  const fmtDay = (k: string) => `${k.slice(8)}.${k.slice(5, 7)}`;

  return (
    <Panel title={t.title} icon="chart">
      <Card tone="warm">
        <div className="week-head">
          <AvatarPic id={profile.avatar} size={64} />
          <div>
            <div className="week-nick">{profile.nick || t.nobody}</div>
            <div className="muted">
              {fmtDay(days[0])} – {fmtDay(days[6])}
            </div>
          </div>
        </div>
      </Card>

      <Card title={t.focus}>
        <div className="stat-row" style={{ marginBottom: 12 }}>
          <div className="stat-box">
            <b style={{ fontSize: 12 }}>{totalText}</b>
            <span>{t.total}</span>
          </div>
          <div className="stat-box">
            <b>{sessions}</b>
            <span>{t.sessions}</span>
          </div>
        </div>
        <div className="bars" role="img" aria-label={t.chart}>
          {days.map((k, i) => (
            <div className="bar-col" key={k}>
              {mins[i] > 0 ? (
                <div className={cx('bar', k === today && 'is-today')} style={{ height: `${Math.max(6, (mins[i] / maxMin) * 100)}%` }} title={t.hm(Math.floor(mins[i] / 60), mins[i] % 60)} />
              ) : (
                <div className="bar-slot" />
              )}
            </div>
          ))}
        </div>
        <div className="bar-labels">
          {days.map((k) => (
            <span key={k} className={cx(k === today && 'is-today')}>
              {dayName(weekday(new Date(k + 'T00:00:00')), lang)}
            </span>
          ))}
        </div>
      </Card>

      <Card title={t.sleep} tone="cool">
        <p style={{ margin: '0 0 4px' }}>{t.nights(nights.length)}</p>
        {nights.length > 0 && (
          <p style={{ margin: '0 0 6px' }}>{t.avg(avg.toFixed(1).replace('.', lang === 'uk' ? ',' : '.'), lo, profile.age === 'adult' ? 9 : hi)}</p>
        )}
        <span className="status-word">{status}</span>
      </Card>

      <div className="stat-row">
        <div className="stat-box">
          <b>{calm}</b>
          <span>
            {t.calm}: {t.calmUnit}
          </span>
        </div>
        <div className="stat-box">
          <b>{lessons.length}</b>
          <span>{t.lessons}</span>
        </div>
      </div>

      <Card tone="good">
        <p className="center" style={{ margin: 0, fontWeight: 800 }}>
          {closing}
        </p>
      </Card>

      <div className="row">
        <Btn small icon="hourglass" className="grow" onClick={() => open('focus')}>
          {t.focusBtn}
        </Btn>
        <Btn small icon="moon" className="grow" onClick={() => open('sleep')}>
          {t.sleepBtn}
        </Btn>
        <Btn small icon="leaf" className="grow" onClick={() => open('calm')}>
          {t.calmBtn}
        </Btn>
      </div>
    </Panel>
  );
}
