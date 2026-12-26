import { useEffect, useState } from 'react';
import { cancelTimer, fmtClock, game, startBreak, startFocus } from '../../game/controller';
import { useTr } from '../../i18n';
import { dayKey, useApp, useLive } from '../../state/store';
import { Btn, Card, Panel, Seg } from '../kit';

const L = {
  uk: {
    title: 'Фокус',
    focus: 'Навчання',
    break: 'Перерва',
    min: 'хв',
    startFocus: 'Почати фокус',
    startBreak: 'Перерва',
    stop: 'Зупинити',
    running: { focus: 'Час зосередитись', break: 'Відпочинь трохи' },
    today: (m: number, n: number) => `Сьогодні: ${m} хв фокусу, сесій: ${n}`,
    how: 'Обери час і натисни «Почати»: персонаж сяде за стіл, а над ним зʼявиться таймер. Друзі в кімнаті побачать, що ти зайнятий/зайнята.',
    char: 'Що робить персонаж',
    desk: 'За стіл',
    rest: 'Відпочити',
    sleep: 'Спати',
    up: 'Встати',
    charHint: 'Можна й просто клацнути на стілець чи ліжко або перетягнути персонажа мишкою.',
    noBed: 'У кімнаті немає вільного ліжка.',
    noSeat: 'У кімнаті немає вільного місця, щоб сісти.',
    tip: 'Порада: 25 хвилин навчання і 5 хвилин перерви — добрий ритм. Після чотирьох кіл зроби довшу перерву.',
  },
  en: {
    title: 'Focus',
    focus: 'Study',
    break: 'Break',
    min: 'min',
    startFocus: 'Start focus',
    startBreak: 'Break',
    stop: 'Stop',
    running: { focus: 'Time to focus', break: 'Rest a little' },
    today: (m: number, n: number) => `Today: ${m} min of focus, sessions: ${n}`,
    how: 'Pick a time and press Start: your character sits down at the desk with a timer above. Friends in the room will see you are busy.',
    char: 'What your character does',
    desk: 'To the desk',
    rest: 'Rest',
    sleep: 'Sleep',
    up: 'Stand up',
    charHint: 'You can also just click a chair or the bed, or drag your character with the mouse.',
    noBed: 'There is no free bed in the room.',
    noSeat: 'There is no free place to sit in the room.',
    tip: 'Tip: 25 minutes of study and 5 minutes of rest is a good rhythm. After four rounds take a longer break.',
  },
};

export function FocusPanel() {
  const t = useTr(L);
  const timer = useApp((s) => s.timer);
  // the youngest group (11–13) has no 60-minute round; a saved 60 counts as 45 for them
  const kid = useApp((s) => s.profile.age === 'kid');
  const focusMin = useApp((s) => (kid ? Math.min(45, s.focusMin) : s.focusMin));
  const breakMin = useApp((s) => s.breakMin);
  const today = useApp((s) => s.stats[dayKey()]);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, []);

  const toast = useLive.getState().showToast;
  const left = timer ? timer.until - Date.now() : 0;

  return (
    <Panel title={t.title} icon="hourglass">
      {timer ? (
        <Card tone={timer.kind === 'focus' ? 'warm' : 'good'}>
          <div className="center">
            <span className="label">{t.running[timer.kind]}</span>
            <div className="big-num">{fmtClock(left)}</div>
          </div>
          <progress className={'nes-progress' + (timer.kind === 'break' ? ' is-success' : '')} value={timer.minutes * 60_000 - left} max={timer.minutes * 60_000} />
          <div className="center" style={{ marginTop: 8 }}>
            <Btn kind="error" onClick={cancelTimer}>
              {t.stop}
            </Btn>
          </div>
        </Card>
      ) : (
        <Card tone="warm">
          <div className="center big-num" style={{ marginBottom: 10 }}>
            {focusMin}:00
          </div>
          <span className="label">
            {t.focus}, {t.min}
          </span>
          <Seg value={focusMin} onChange={(v) => useApp.getState().setDurations(v, breakMin)} options={(kid ? [15, 25, 45] : [15, 25, 45, 60]).map((v) => ({ value: v, label: v }))} />
          <span className="label" style={{ marginTop: 10 }}>
            {t.break}, {t.min}
          </span>
          <Seg value={breakMin} onChange={(v) => useApp.getState().setDurations(focusMin, v)} options={[5, 10, 15].map((v) => ({ value: v, label: v }))} />
          <div className="row" style={{ marginTop: 12 }}>
            <Btn kind="primary" icon="play" className="grow" onClick={() => startFocus(focusMin)}>
              {t.startFocus}
            </Btn>
            <Btn kind="success" icon="coffee" onClick={() => startBreak(breakMin)}>
              {t.startBreak}
            </Btn>
          </div>
        </Card>
      )}

      <p className="muted">{today ? t.today(today.focusMin, today.sessions) : t.how}</p>

      <Card title={t.char}>
        <div className="row">
          <Btn small icon="bookOpen" onClick={() => game.engine?.goSit(true) || toast(t.noSeat)}>
            {t.desk}
          </Btn>
          <Btn small icon="sofa" onClick={() => game.engine?.goSit(false) || toast(t.noSeat)}>
            {t.rest}
          </Btn>
          <Btn small icon="bed" onClick={() => game.engine?.goSleep() || toast(t.noBed)}>
            {t.sleep}
          </Btn>
          <Btn small icon="human" onClick={() => game.engine?.standUp()}>
            {t.up}
          </Btn>
        </div>
        <p className="muted small" style={{ marginTop: 8 }}>
          {t.charHint}
        </p>
      </Card>

      <p className="muted small">{t.tip}</p>
    </Panel>
  );
}
