import { useEffect, useRef, useState } from 'react';
import { HELP_CHECKED, HELP_SERVICES } from '../../content/help';
import { useLang, useTr } from '../../i18n';
import { useLive } from '../../state/store';
import '../../styles/panels.css';
import { Btn, Card, Icon, Panel } from '../kit';
import { copyText } from '../share';

const L = {
  uk: {
    title: 'Де шукати допомоги',
    danger: 'Якщо тобі чи комусь поруч загрожує небезпека — дзвони:',
    emergency: 'екстрена допомога',
    ambulance: 'швидка',
    bad: 'Мені зараз дуже погано',
    badText: 'Ти не сам/сама. Спершу зроби кілька повільних видихів. Потім можна зателефонувати на дитячу гарячу лінію 116 111 — цілодобово, безкоштовно й анонімно. Якщо тобі чи комусь поруч загрожує небезпека, дзвони 112.',
    call: 'Зателефонувати',
    copy: 'Скопіювати',
    copied: 'Номер скопійовано',
    fromPhone: 'Набери з телефона',
    fromPhoneLong: 'З компʼютера подзвонити не вийде: набери номер на телефоні.',
    breathe: 'Спробувати дихальну вправу',
    services: 'Гарячі лінії та підтримка',
    free: 'безкоштовно',
    anon: 'анонімно',
    site: 'Сайт',
    hours: 'Години',
    checked: 'Перевірено',
    source: 'джерела',
    adultTitle: 'Поговори з дорослим, якому довіряєш',
    adult: 'Це можуть бути батьки, вчитель, шкільний психолог, тренер чи старший брат або сестра. Просити про допомогу — нормально, і ти на неї заслуговуєш.',
    disclaimer: 'Цей застосунок не замінює допомогу психолога, лікаря чи кризової служби. Якщо тобі дуже важко або ти в небезпеці, звернись до фахівців: гарячі лінії зібрано на цій сторінці.',
  },
  en: {
    title: 'Where to find help',
    danger: 'If you or someone nearby is in danger, call:',
    emergency: 'emergency',
    ambulance: 'ambulance',
    bad: 'I feel really bad right now',
    badText: 'You are not alone. First take a few slow breaths out. Then you can call the children’s helpline 116 111 — 24/7, free and anonymous. If you or someone nearby is in danger, call 112.',
    call: 'Call',
    copy: 'Copy',
    copied: 'The number is copied',
    fromPhone: 'Dial it on a phone',
    fromPhoneLong: 'A computer cannot make the call: dial the number on a phone.',
    breathe: 'Try a breathing exercise',
    services: 'Helplines and support',
    free: 'free',
    anon: 'anonymous',
    site: 'Website',
    hours: 'Hours',
    checked: 'Checked',
    source: 'sources',
    adultTitle: 'Talk to an adult you trust',
    adult: 'This could be a parent, a teacher, the school psychologist, a coach or an older brother or sister. It is okay to ask for help, and you deserve it.',
    disclaimer: 'This app does not replace the help of a psychologist, a doctor or a crisis service. If things are very hard or you are in danger, reach out to professionals: the helplines are collected on this page.',
  },
};

/** 'https://www.kmu.gov.ua/news/…' → 'kmu.gov.ua' */
const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');
const checkedOn = HELP_CHECKED.split('-').reverse().join('.');

/** A device one can ring from: a touch screen (a phone or a tablet). A computer shows the number to dial instead. */
const canCall = () => window.matchMedia('(pointer: coarse)').matches;

let want = '';
/** Open Help, scrolled straight to one part of it ('crisis': the «I feel really bad» card, already open). */
export function openHelp(at: 'crisis' | '' = '') {
  want = at;
  useLive.getState().openPanel('help');
}

/** A phone number: a button that rings it on a phone; on a computer the number itself, large, with «Copy». */
export function Tel({ tel, text, label }: { tel: string; text: string; label?: string }) {
  const t = useTr(L);
  if (canCall())
    return (
      <a className="tel-btn" href={tel}>
        <Icon name="phone" />
        {label ? `${label} ${text}` : text}
      </a>
    );
  return (
    <span className="tel-pc">
      <b className="tel-num">{text}</b>
      <Btn small icon="copy" onClick={() => void copyText(text.replace(/\s/g, '')).then((ok) => ok && useLive.getState().showToast(t.copied))}>
        {t.copy}
      </Btn>
      <span className="tel-hint">
        <Icon name="phone" size={12} /> {t.fromPhone}
      </span>
    </span>
  );
}

export function HelpPanel() {
  const t = useTr(L);
  const lang = useLang();
  const [open, setOpen] = useState(want === 'crisis');
  const crisis = useRef<HTMLDivElement>(null);
  const phone = canCall();
  useEffect(() => {
    if (want === 'crisis') crisis.current?.scrollIntoView({ block: 'start' });
    want = '';
  }, []);

  return (
    <Panel title={t.title} icon="heart">
      <Card tone="alert">
        <p style={{ marginTop: 0, fontWeight: 800 }}>{t.danger}</p>
        <div className="row nowrap">
          {(
            [
              ['112', t.emergency],
              ['103', t.ambulance],
            ] as const
          ).map(([n, what]) =>
            phone ? (
              <a className="sos-btn grow" href={'tel:' + n} key={n}>
                <b>{n}</b>
                <span>{what}</span>
              </a>
            ) : (
              <div className="sos-btn is-flat grow" key={n}>
                <b>{n}</b>
                <span>{what}</span>
              </div>
            ),
          )}
        </div>
        {!phone && <p className="small tel-note">{t.fromPhoneLong}</p>}
      </Card>

      <div ref={crisis} className="help-crisis">
        <Btn kind="primary" icon="heart" block aria-expanded={open} onClick={() => setOpen(!open)}>
          {t.bad}
        </Btn>
      </div>
      {open && (
        <Card tone="warm">
          <p style={{ marginTop: 0, fontSize: 16 }}>{t.badText}</p>
          <div className="col">
            <Tel tel="tel:116111" text="116 111" label={t.call} />
            <Btn icon="leaf" onClick={() => useLive.getState().openPanel('calm')}>
              {t.breathe}
            </Btn>
          </div>
        </Card>
      )}

      <h3 style={{ margin: '4px 0 0', fontSize: 11, fontFamily: 'var(--px)', color: '#7a4a22' }}>{t.services}</h3>
      {HELP_SERVICES.map((s) => (
        <Card key={s.id}>
          <h4 style={{ margin: '0 0 4px', fontSize: 16, overflowWrap: 'anywhere' }}>{s.name[lang]}</h4>
          <p style={{ margin: '0 0 8px' }}>{s.forWhat[lang]}</p>
          {s.phones.length > 0 && (
            <div className="col" style={{ marginBottom: 8 }}>
              {s.phones.map((p) => (
                <div key={p.tel} className="tel-row">
                  <Tel tel={p.tel} text={p.text} />
                  {p.note && <span className="small">{p.note[lang]}</span>}
                </div>
              ))}
            </div>
          )}
          <p className="small" style={{ margin: '0 0 6px' }}>
            {s.url && (
              <>
                {t.site}:{' '}
                <a className="plain-link" href={s.url} target="_blank" rel="noopener noreferrer">
                  {host(s.url)}
                </a>
                {'  '}
              </>
            )}
            {s.extraUrl && (
              <a className="plain-link" href={s.extraUrl.href} target="_blank" rel="noopener noreferrer">
                {s.extraUrl.label}
              </a>
            )}
          </p>
          {s.hours[lang] && (
            <p className="small" style={{ margin: '0 0 6px' }}>
              {t.hours}: {s.hours[lang]}
            </p>
          )}
          {(s.free || s.anonymous) && (
            <div className="row" style={{ marginBottom: 6 }}>
              {s.free && (
                <span className="badge">
                  <Icon name="check" size={12} /> {t.free}
                </span>
              )}
              {s.anonymous && (
                <span className="badge">
                  <Icon name="check" size={12} /> {t.anon}
                </span>
              )}
            </div>
          )}
          <p className="muted small" style={{ margin: 0 }}>
            {t.checked} {checkedOn} · {t.source}:{' '}
            {s.sources.map((u, i) => (
              <span key={u}>
                {i > 0 && ', '}
                <a className="plain-link" href={u} target="_blank" rel="noopener noreferrer">
                  {host(u)}
                </a>
              </span>
            ))}
          </p>
        </Card>
      ))}

      <Card title={t.adultTitle} tone="good">
        <p style={{ margin: 0 }}>{t.adult}</p>
      </Card>

      <p className="muted small">{t.disclaimer}</p>
    </Panel>
  );
}
