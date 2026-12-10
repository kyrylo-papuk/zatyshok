import { useId, useState } from 'react';
import { SLEEP_TIPS } from '../../content/sleep';
import { dayName, useLang, useTr, weekday } from '../../i18n';
import { dayKey, lastDays, SLEEP_NORM, sleepHours, useApp, useLive, type AgeGroup } from '../../state/store';
import '../../styles/panels.css';
import { Btn, Card, cx, Icon, Panel } from '../kit';

const L = {
  uk: {
    title: 'Сон',
    log: 'Записати ніч',
    date: 'Ранок, коли прокидаєшся',
    bed: 'Час засинання',
    wake: 'Час підйому',
    slept: 'Виспано',
    save: 'Записати',
    saved: 'Ніч записано',
    needDate: 'Обери дату.',
    balance: 'Баланс за тиждень',
    chartLabel: 'Скільки годин сну за останні 7 днів',
    empty: 'Запиши хоча б дві ночі, і тут зʼявиться твій баланс сну. Це просто допомагає придивитись до свого ритму.',
    avg: 'У середньому',
    balLine: 'Баланс сну за тиждень',
    balHint: 'Мінус означає, що сну трохи не вистачило. Це можна надолужити.',
    norm: 'Скільки сну потрібно',
    normText: (a: AgeGroup): string => (a === 'kid' ? '9–12 год (6–12 років)' : a === 'teen' ? '8–10 год (13–17 років)' : '7 год і більше (18+)'),
    source: 'Джерело: CDC (cdc.gov/sleep)',
    tips: 'Що допомагає',
    air: 'Ночі з повітряними тривогами ламають сон, і ти в цьому не винен/не винна. Надолужуй, коли зможеш: лягай трохи раніше або подрімай удень.',
    nights: 'Записані ночі',
    del: 'Видалити запис',
    removed: 'Запис видалено',
    advice: 'Якщо погано спиш кілька тижнів поспіль — розкажи дорослому, якому довіряєш, або лікарю.',
    h: 'год',
  },
  en: {
    title: 'Sleep',
    log: 'Log a night',
    date: 'Morning you woke up',
    bed: 'Fell asleep at',
    wake: 'Woke up at',
    slept: 'Slept',
    save: 'Save',
    saved: 'Night saved',
    needDate: 'Pick a date.',
    balance: 'Weekly balance',
    chartLabel: 'Hours of sleep over the last 7 days',
    empty: 'Log at least two nights and your sleep balance will show up here. It just helps you notice your own rhythm.',
    avg: 'Average',
    balLine: 'Sleep balance this week',
    balHint: 'A minus means you got a bit less sleep than you need. You can catch up.',
    norm: 'How much sleep you need',
    normText: (a: AgeGroup): string => (a === 'kid' ? '9–12 h (ages 6–12)' : a === 'teen' ? '8–10 h (ages 13–17)' : '7 h or more (18+)'),
    source: 'Source: CDC (cdc.gov/sleep)',
    tips: 'What helps',
    air: 'Nights with air-raid alerts break sleep, and that is not your fault. Catch up when you can: go to bed a little earlier or take a short nap in the day.',
    nights: 'Logged nights',
    del: 'Delete entry',
    removed: 'Entry deleted',
    advice: 'If you sleep badly for several weeks in a row, tell an adult you trust or a doctor.',
    h: 'h',
  },
};

const MAX_H = 14;

function fmt(n: number, lang: string, sign = false): string {
  const r = Math.round(n * 10) / 10;
  const s = Math.abs(r).toFixed(1).replace('.', lang === 'uk' ? ',' : '.');
  if (!sign) return s;
  return (r < 0 ? '−' : r > 0 ? '+' : '') + s;
}

export function SleepPanel() {
  const t = useTr(L);
  const lang = useLang();
  const uid = useId();
  const sleep = useApp((s) => s.sleep);
  const age = useApp((s) => s.profile.age);
  const [date, setDate] = useState(dayKey());
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('07:30');

  const hours = sleepHours({ bed, wake });
  const days = lastDays(7);
  const byDate = new Map(sleep.map((e) => [e.date, e]));
  const week = days.map((k) => ({ k, e: byDate.get(k) }));
  const logged = week.flatMap((w) => (w.e ? [sleepHours(w.e)] : []));
  const [lo, hi] = SLEEP_NORM[age];
  const bandHi = age === 'adult' ? MAX_H : hi;
  const avg = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0;
  const bal = logged.reduce((a, h) => a + (h - lo), 0);
  const recent = [...sleep].reverse().slice(0, 10);

  const save = () => {
    if (!date) return useLive.getState().showToast(t.needDate);
    useApp.getState().setSleep({ date, bed, wake });
    useLive.getState().showToast(t.saved);
  };
  const dateLabel = (k: string) => {
    const d = new Date(k + 'T00:00:00');
    return `${dayName(weekday(d), lang)}, ${k.slice(8)}.${k.slice(5, 7)}`;
  };

  return (
    <Panel title={t.title} icon="moon">
      <Card title={t.log} tone="cool">
        <div className="field">
          <label className="flabel" htmlFor={uid + 'd'}>
            {t.date}
          </label>
          <input id={uid + 'd'} type="date" className="nes-input" value={date} max={dayKey()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="row nowrap">
          <div className="field grow">
            <label className="flabel" htmlFor={uid + 'b'}>
              {t.bed}
            </label>
            <input id={uid + 'b'} type="time" className="nes-input" value={bed} onChange={(e) => setBed(e.target.value || '23:00')} />
          </div>
          <div className="field grow">
            <label className="flabel" htmlFor={uid + 'w'}>
              {t.wake}
            </label>
            <input id={uid + 'w'} type="time" className="nes-input" value={wake} onChange={(e) => setWake(e.target.value || '07:30')} />
          </div>
        </div>
        <p style={{ margin: '4px 0 10px', fontWeight: 800 }}>
          {t.slept}: {fmt(hours, lang)} {t.h}
        </p>
        <Btn kind="primary" icon="check" block onClick={save}>
          {t.save}
        </Btn>
      </Card>

      <Card title={t.balance}>
        {logged.length < 2 ? (
          <div className="empty">{t.empty}</div>
        ) : (
          <>
            <div className="bars" role="img" aria-label={t.chartLabel}>
              <div className="bars-band" style={{ bottom: `${(lo / MAX_H) * 100}%`, height: `${((bandHi - lo) / MAX_H) * 100}%` }} />
              {week.map(({ k, e }) => (
                <div className="bar-col" key={k}>
                  {e ? <div className={cx('bar', k === dayKey() && 'is-today')} style={{ height: `${(Math.min(sleepHours(e), MAX_H) / MAX_H) * 100}%` }} title={`${fmt(sleepHours(e), lang)} ${t.h}`} /> : <div className="bar-slot" />}
                </div>
              ))}
            </div>
            <div className="bar-labels">
              {week.map(({ k }) => (
                <span key={k} className={cx(k === dayKey() && 'is-today')}>
                  {dayName(weekday(new Date(k + 'T00:00:00')), lang)}
                </span>
              ))}
            </div>
            <p style={{ margin: '10px 0 2px' }}>
              {t.avg}: <b>{fmt(avg, lang)}</b> {t.h}
            </p>
            <p className={bal < 0 ? 'bad-text' : 'ok-text'} style={{ margin: 0, fontWeight: 800 }}>
              {t.balLine}: {fmt(bal, lang, true)} {t.h}
            </p>
            {bal < 0 && <p className="muted small">{t.balHint}</p>}
          </>
        )}
      </Card>

      <Card title={t.norm}>
        <p style={{ margin: '0 0 4px', fontWeight: 800 }}>{t.normText(age)}</p>
        <p className="muted small">{t.source}</p>
      </Card>

      <Card title={t.tips} tone="good">
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {SLEEP_TIPS[lang].map((s) => (
            <li key={s} style={{ marginBottom: 6 }}>
              {s}
            </li>
          ))}
        </ul>
        <p style={{ marginTop: 8 }}>{t.air}</p>
      </Card>

      {recent.length > 0 && (
        <Card title={t.nights}>
          <div className="col">
            {recent.map((e) => (
              <div className="row nowrap" key={e.date}>
                <div className="grow">
                  <b>{dateLabel(e.date)}</b>
                  <div className="muted small">
                    {e.bed} → {e.wake} · {fmt(sleepHours(e), lang)} {t.h}
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`${t.del}: ${dateLabel(e.date)}`}
                  onClick={() => {
                    useApp.getState().removeSleep(e.date);
                    useLive.getState().showToast(t.removed);
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <p className="muted small">{t.advice}</p>
    </Panel>
  );
}
