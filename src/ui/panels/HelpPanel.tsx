import { useState } from 'react';
import { HELP_CHECKED, HELP_SERVICES } from '../../content/help';
import { useLang, useTr } from '../../i18n';
import { useLive } from '../../state/store';
import '../../styles/panels.css';
import { Btn, Card, Icon, Panel } from '../kit';

const L = {
  uk: {
    title: 'Де шукати допомоги',
    danger: 'Якщо тобі чи комусь поруч загрожує небезпека — дзвони:',
    emergency: 'екстрена допомога',
    ambulance: 'швидка',
    bad: 'Мені зараз дуже погано',
    badText: 'Ти не сам/сама. Спершу зроби кілька повільних видихів. Потім можна зателефонувати на дитячу гарячу лінію 116 111 — цілодобово, безкоштовно й анонімно. Якщо тобі чи комусь поруч загрожує небезпека, дзвони 112.',
    call: 'Зателефонувати 116 111',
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
    call: 'Call 116 111',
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

export function HelpPanel() {
  const t = useTr(L);
  const lang = useLang();
  const [open, setOpen] = useState(false);

  return (
    <Panel title={t.title} icon="heart">
      <Card tone="alert">
        <p style={{ marginTop: 0, fontWeight: 800 }}>{t.danger}</p>
        <div className="row nowrap">
          <a className="sos-btn grow" href="tel:112">
            <b>112</b>
            <span>{t.emergency}</span>
          </a>
          <a className="sos-btn grow" href="tel:103">
            <b>103</b>
            <span>{t.ambulance}</span>
          </a>
        </div>
      </Card>

      <Btn kind="primary" icon="heart" block aria-expanded={open} onClick={() => setOpen(!open)}>
        {t.bad}
      </Btn>
      {open && (
        <Card tone="warm">
          <p style={{ marginTop: 0, fontSize: 16 }}>{t.badText}</p>
          <div className="col">
            <a className="tel-btn" href="tel:116111">
              <Icon name="phone" />
              {t.call}
            </a>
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
                  <a className="tel-btn" href={p.tel}>
                    <Icon name="phone" />
                    {p.text}
                  </a>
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
              {s.free && <span className="badge">{t.free}</span>}
              {s.anonymous && <span className="badge">{t.anon}</span>}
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
