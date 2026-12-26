import { Fragment, useEffect, useRef, useState } from 'react';
import { BREATH_NOTE, EXERCISES, type BreathExercise, type Exercise, type StepsExercise } from '../../content/exercises';
import { useLang, useTr } from '../../i18n';
import { useApp } from '../../state/store';
import '../../styles/panels.css';
import { Btn, Card, cx, Icon, Panel } from '../kit';
import { openHelp } from './HelpPanel';

const L = {
  uk: {
    title: 'Спокій',
    top: 'Це вправи для самодопомоги, а не лікування. Обирай ту, що зараз до душі.',
    back: 'Назад',
    start: 'Почати',
    stop: 'Зупинити',
    next: 'Далі',
    finish: 'Готово',
    round: 'Коло',
    sec: 'с',
    again: 'Ще раз',
    toList: 'До вправ',
    done: 'Ти знайшов/знайшла хвилину для себе, і це дуже добре. Повертайся до вправи, коли захочеш.',
    bad: 'Мені зараз дуже погано',
    badText: 'Якщо тобі зараз дуже важко, ти не мусиш справлятись сам/сама. Тут зібрано, куди можна звернутись по допомогу.',
    ready: 'Натисни «Почати»',
    care: 'Важливо',
  },
  en: {
    title: 'Calm',
    top: 'These are self-help exercises, not treatment. Choose whichever feels right today.',
    back: 'Back',
    start: 'Start',
    stop: 'Stop',
    next: 'Next',
    finish: 'Done',
    round: 'Round',
    sec: 's',
    again: 'Again',
    toList: 'All exercises',
    done: 'You took a minute for yourself, and that is a good thing. Come back to this whenever you like.',
    bad: 'I feel really bad right now',
    badText: 'If things are very hard right now, you do not have to cope alone. Here is where you can find help.',
    ready: 'Press “Start”',
    care: 'Important',
  },
};

/** Text with *key words* between stars: those words are shown in the accent colour. */
const accent = (text: string) => text.split('*').map((part, i) => (i % 2 ? <strong key={i} className="accent">{part}</strong> : <Fragment key={i}>{part}</Fragment>));

interface Run {
  status: 'idle' | 'run' | 'done';
  phase: number;
  left: number;
  round: number;
}

const IDLE: Run = { status: 'idle', phase: 0, left: 0, round: 1 };

function Done({ onAgain, onList }: { onAgain(): void; onList(): void }) {
  const t = useTr(L);
  return (
    <Card tone="good">
      <p className="center" style={{ fontWeight: 800 }}>
        {t.done}
      </p>
      <div className="row">
        <Btn className="grow" onClick={onAgain}>
          {t.again}
        </Btn>
        <Btn kind="primary" className="grow" onClick={onList}>
          {t.toList}
        </Btn>
      </div>
    </Card>
  );
}

function Breath({ ex, onList }: { ex: BreathExercise; onList(): void }) {
  const t = useTr(L);
  const lang = useLang();
  const [run, setRun] = useState<Run>(IDLE);
  const logged = useRef(false);
  const running = run.status === 'run';

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setRun((r) => {
        if (r.status !== 'run') return r;
        if (r.left > 1) return { ...r, left: r.left - 1 };
        const next = r.phase + 1;
        if (next < ex.phases.length) return { ...r, phase: next, left: ex.phases[next].seconds };
        if (r.round >= ex.rounds) return { ...r, status: 'done' };
        return { status: 'run', phase: 0, left: ex.phases[0].seconds, round: r.round + 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, ex]);

  useEffect(() => {
    if (run.status === 'done' && !logged.current) {
      logged.current = true;
      useApp.getState().logCalm();
    }
  }, [run.status]);

  const begin = () => {
    logged.current = false;
    setRun({ status: 'run', phase: 0, left: ex.phases[0].seconds, round: 1 });
  };

  // Size follows the most recent inhale (big) or exhale (small), also through pauses.
  let scale = 0.5;
  if (running) {
    for (let i = run.phase; i >= 0 && scale === 0.5; i--) {
      const m = ex.phases[i].move;
      if (m === 'grow') scale = 1;
      else if (m === 'shrink') break;
    }
  }
  const ph = ex.phases[run.phase];

  if (run.status === 'done') return <Done onAgain={begin} onList={onList} />;

  return (
    <>
      <p>{accent(ex.intro[lang])}</p>
      <Card tone="cool">
        <div className="breath-stage" aria-hidden>
          <div
            className={cx('breath-shape', ex.id === 'exhale' && 'is-round')}
            style={{ transform: `scale(${scale})`, transition: running ? `transform ${ph.seconds}s linear` : 'none' }}
          />
        </div>
        <div className="center" aria-live="polite">
          <div className="phase-word">{running ? ph.word[lang] : t.ready}</div>
          {running && (
            <>
              <div className="big-num">
                {run.left}
                <span className="muted small"> {t.sec}</span>
              </div>
              <div className="muted">
                {t.round} {run.round}/{ex.rounds}
              </div>
            </>
          )}
        </div>
        <div className="center" style={{ marginTop: 10 }}>
          {running ? (
            <Btn kind="error" onClick={() => setRun(IDLE)}>
              {t.stop}
            </Btn>
          ) : (
            <Btn kind="primary" icon="play" onClick={begin}>
              {t.start}
            </Btn>
          )}
        </div>
      </Card>
      <div className="callout" role="note">
        <Icon name="info" />
        <div>
          <b>{t.care}</b>
          <p>{BREATH_NOTE[lang]}</p>
        </div>
      </div>
    </>
  );
}

function Steps({ ex, onList }: { ex: StepsExercise; onList(): void }) {
  const t = useTr(L);
  const lang = useLang();
  const [i, setI] = useState(0);
  const [done, setDone] = useState(false);
  if (done)
    return (
      <Done
        onAgain={() => {
          setI(0);
          setDone(false);
        }}
        onList={onList}
      />
    );
  const last = i === ex.steps.length - 1;
  return (
    <>
      <p>{accent(ex.intro[lang])}</p>
      <Card tone="warm">
        <div className="dots" aria-hidden style={{ marginBottom: 8 }}>
          {ex.steps.map((_, n) => (
            <span key={n} className={cx('dot', n <= i && 'on')} />
          ))}
        </div>
        <div className="step-card" aria-live="polite">
          {accent(ex.steps[i][lang])}
        </div>
        <Btn
          kind="primary"
          block
          onClick={() => {
            if (!last) return setI(i + 1);
            useApp.getState().logCalm();
            setDone(true);
          }}
        >
          {last ? t.finish : t.next}
        </Btn>
      </Card>
    </>
  );
}

export function CalmPanel() {
  const t = useTr(L);
  const lang = useLang();
  const [open, setOpen] = useState<Exercise | null>(null);

  return (
    <Panel title={t.title} icon="leaf">
      {open ? (
        <>
          <div className="row">
            <Btn small icon="arrowLeft" onClick={() => setOpen(null)}>
              {t.back}
            </Btn>
            <h3 className="grow" style={{ margin: 0, fontSize: 12 }}>
              {open.title[lang]}
            </h3>
          </div>
          {open.kind === 'breath' ? <Breath key={open.id} ex={open} onList={() => setOpen(null)} /> : <Steps key={open.id} ex={open} onList={() => setOpen(null)} />}
        </>
      ) : (
        <>
          <p className="muted">{t.top}</p>
          {EXERCISES.map((e) => (
            <button type="button" key={e.id} className="ex-card" onClick={() => setOpen(e)}>
              <strong>{e.title[lang]}</strong>
              <span>{e.blurb[lang]}</span>
            </button>
          ))}
        </>
      )}
      <Card tone="alert">
        <p style={{ marginTop: 0 }}>{t.badText}</p>
        <Btn kind="error" icon="heart" block onClick={() => openHelp('crisis')}>
          {t.bad}
        </Btn>
      </Card>
    </Panel>
  );
}
