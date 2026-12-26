import { useEffect, useState } from 'react';
import { AVATARS } from '../game/atlas';
import { PRESETS, presetPic, presetRoom } from '../game/presets';
import { configured, preload, signIn, useGoogle, whyOf } from '../google';
import { pick, useLang, useTr } from '../i18n';
import { cleanNick, MAX_NICK } from '../net/safety';
import { CLUBS, parseFriendLink } from '../net/social';
import { useApp, type AgeGroup } from '../state/store';
import { AvatarPic, Btn, cx, Icon, Seg } from './kit';

const L = {
  uk: {
    title: 'Затишок',
    lead: 'Твоя затишна кімната для навчання: обстав її як хочеш, вмикай тиху музику, клич друзів повчитися разом.',
    invited: 'Тебе запросили в гості! Спершу обери, як ти виглядатимеш.',
    befriend: (n: string) => `«${n}» запрошує тебе в друзі! Спершу обери, як ти виглядатимеш.`,
    club: 'Тебе запросили в клуб за інтересами! Спершу обери, як ти виглядатимеш.',
    nick: 'Як тебе називати?',
    nickHint: 'Вигадай нікнейм. Не пиши справжнє імʼя та прізвище.',
    nickPh: 'наприклад, Сонечко',
    avatar: 'Обери персонажа',
    room: 'Обери кімнату',
    roomHint: 'Потім у ній можна змінити все: меблі, стіни, підлогу й вид з вікна.',
    age: 'Скільки тобі років?',
    ageHint: 'Потрібно для підказок про сон і тривалості фокусу.',
    ages: { kid: '11–13', teen: '14–15', adult: '16–17' } as Record<AgeGroup, string>,
    google: 'Увійти через Google',
    googleHint: 'Необовʼязково. Імʼя з акаунта підставиться в поле нижче — його можна змінити.',
    googleFail: { blocked: 'Браузер не дав відкрити вікно Google. Натисни кнопку ще раз.', offline: 'Не вдалося звʼязатися з Google. Перевір інтернет і спробуй ще раз.', other: 'Вхід через Google не завершився. Можна спробувати ще раз або зайти без нього.' },
    rules: [
      'Усе зберігається тільки в цьому браузері. Пошта й телефон не потрібні.',
      'У гості й у друзі можна потрапити лише за посиланням. Не ділися посиланнями з незнайомцями.',
      'Не пиши нікому адресу, телефон, школу чи паролі.',
    ],
    go: 'Зайти в кімнату',
    lang: 'UA',
    langSwitch: 'Мова: українська. Натисни, щоб перемкнути на English',
  },
  en: {
    title: 'Zatyshok',
    lead: 'Your cozy room for studying: furnish it your way, play quiet music, invite friends to study together.',
    invited: 'You have been invited to visit! First choose how you will look.',
    befriend: (n: string) => `“${n}” invites you to be friends! First choose how you will look.`,
    club: 'You have been invited to an interest club! First choose how you will look.',
    nick: 'What should we call you?',
    nickHint: 'Make up a nickname. Do not use your real full name.',
    nickPh: 'for example, Sunny',
    avatar: 'Pick a character',
    room: 'Pick a room',
    roomHint: 'You can change everything in it later: furniture, walls, floor and the view.',
    age: 'How old are you?',
    ageHint: 'Used for sleep tips and the length of focus rounds.',
    ages: { kid: '11–13', teen: '14–15', adult: '16–17' } as Record<AgeGroup, string>,
    google: 'Sign in with Google',
    googleHint: 'Optional. The name from the account goes into the field below — you can change it.',
    googleFail: { blocked: 'The browser did not let Google’s window open. Press the button again.', offline: 'Could not reach Google. Check the internet and try again.', other: 'The Google sign-in did not finish. You can try again or enter without it.' },
    rules: [
      'Everything is saved only in this browser. No email or phone needed.',
      'Visits and friendships start only with a link. Do not share links with strangers.',
      'Never send anyone your address, phone, school or passwords.',
    ],
    go: 'Enter the room',
    lang: 'EN',
    langSwitch: 'Language: English. Press to switch to Українська',
  },
};

export function Onboarding() {
  const t = useTr(L);
  const lang = useLang();
  const saved = useApp((s) => s.profile);
  const [nick, setNick] = useState(saved.nick);
  const [avatar, setAvatar] = useState(saved.avatar);
  const [age, setAge] = useState<AgeGroup>(saved.age);
  // a ready-made room to start in; until one is picked the room stays as it is (for a newcomer: the cozy one)
  const [preset, setPreset] = useState<string | null>(null);
  const clean = cleanNick(nick);
  const ok = nick.trim().length >= 2 && clean.length >= 2;
  const friend = parseFriendLink(location.hash);
  const lead = location.hash.startsWith('#/r/') ? t.invited : friend ? t.befriend(friend.nick) : CLUBS && location.hash.startsWith('#/c/') ? t.club : t.lead;

  // Google's window must open straight from the press (phones block it otherwise): have its script ready
  const [gNote, setGNote] = useState('');
  useEffect(preload, []);
  const google = () => {
    setGNote('');
    signIn().then(
      () => {
        const first = cleanNick((useGoogle.getState().user?.name ?? '').trim().split(/\s+/)[0] ?? '');
        if (first.length >= 2) setNick(first);
      },
      (e) => {
        const why = whyOf(e);
        setGNote(why === 'blocked' ? t.googleFail.blocked : why === 'offline' ? t.googleFail.offline : t.googleFail.other);
      },
    );
  };

  const enter = () => {
    if (!ok) return;
    const app = useApp.getState();
    if (preset) app.setRoom(presetRoom(preset, app.room));
    app.setProfile({ nick: clean, avatar, age, onboarded: true });
  };

  return (
    <div className="welcome">
      <form
        className="welcome-card"
        onSubmit={(e) => {
          e.preventDefault();
          enter();
        }}
      >
        <div className="row nowrap">
          <h1 className="grow">
            <Icon name="home" /> {t.title}
          </h1>
          <Btn small icon="globe" title={t.langSwitch} aria-label={t.langSwitch} onClick={() => useApp.getState().setLang(lang === 'uk' ? 'en' : 'uk')}>
            {t.lang}
          </Btn>
        </div>
        <p>{lead}</p>

        {configured() && (
          <div className="welcome-google">
            <Btn icon="human" block className="welcome-google-btn" onClick={google}>
              {t.google}
            </Btn>
            <div className="muted small" role="status">
              {gNote || t.googleHint}
            </div>
          </div>
        )}

        <div>
          <label className="label" htmlFor="nick">
            {t.nick}
          </label>
          <input id="nick" className="nes-input" value={nick} maxLength={MAX_NICK} placeholder={t.nickPh} autoComplete="off" autoFocus onChange={(e) => setNick(e.target.value)} />
          <div className="muted small">{t.nickHint}</div>
        </div>

        <div>
          <span className="label">{t.avatar}</span>
          <div className="avatar-row">
            {AVATARS.map((id) => (
              <button type="button" key={id} className={cx('avatar-opt', avatar === id && 'on')} aria-pressed={avatar === id} aria-label={id} onClick={() => setAvatar(id)}>
                <AvatarPic id={id} size={64} />
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="label">{t.room}</span>
          <div className="preset-strip">
            {PRESETS.map((p) => {
              const on = (preset ?? 'classic') === p.id;
              return (
                <button type="button" key={p.id} className={cx('preset-opt', on && 'on')} aria-pressed={on} onClick={() => setPreset(p.id)}>
                  <img src={import.meta.env.BASE_URL + presetPic(p.id)} alt="" width={320} height={160} loading="lazy" />
                  <span>{pick(p.name, lang)}</span>
                </button>
              );
            })}
          </div>
          <div className="muted small">{t.roomHint}</div>
        </div>

        <div>
          <span className="label">{t.age}</span>
          <Seg value={age} onChange={setAge} options={(['kid', 'teen', 'adult'] as AgeGroup[]).map((a) => ({ value: a, label: t.ages[a] }))} />
          <div className="muted small">{t.ageHint}</div>
        </div>

        <div className="card card-cool">
          {t.rules.map((r) => (
            <div className="row nowrap small" key={r} style={{ alignItems: 'flex-start', marginBottom: 4 }}>
              <Icon name="shield" />
              <span className="grow">{r}</span>
            </div>
          ))}
        </div>

        <Btn kind="primary" type="submit" disabled={!ok} block icon="door">
          {t.go}
        </Btn>
      </form>
    </div>
  );
}
