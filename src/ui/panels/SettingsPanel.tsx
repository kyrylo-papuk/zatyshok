import { useState } from 'react';
import { AVATARS } from '../../game/atlas';
import { useLang, useTr } from '../../i18n';
import { leaveRoom, pushLayout } from '../../net';
import { cleanNick, MAX_NICK } from '../../net/safety';
import { useApp, useLive, type AgeGroup } from '../../state/store';
import { AvatarPic, Btn, Card, cx, Panel, Seg } from '../kit';
import { GoogleAccountCard } from './GoogleCards';

const L = {
  uk: {
    title: 'Налаштування',
    me: 'Мій персонаж',
    nick: 'Нікнейм',
    save: 'Зберегти',
    saved: 'Збережено',
    age: 'Вік (для порад про сон і тривалості фокусу)',
    ages: { kid: '11–13', teen: '14–15', adult: '16–17' } as Record<AgeGroup, string>,
    notify: 'Сповіщення',
    quiet: 'Тихий режим: вимкнути всі сповіщення',
    nLessons: 'Нагадування про уроки',
    nLines: 'Репліки персонажа: він думає й говорить сам',
    nFriends: 'Повідомлення про друзів: хто зʼявився, зайшов чи вийшов',
    nChat: 'Лічильник і звук нових повідомлень у чаті',
    notifyHint: 'Кожне можна вимкнути окремо. Таймер фокусу, який ти вмикаєш самостійно, усе одно скаже, коли час вийшов.',
    lang: 'Мова',
    life: 'Жива кімната',
    autoLife: 'Персонаж сам ходить кімнатою й чимось займається',
    kindness: 'Теплі сюрпризи: літачок за вікном, котик, посилка, добрі слова',
    lifeHint: 'Якщо посадиш персонажа сам, він сидітиме, поки не піднімеш. Друзі в гостях бачать, куди він іде, але не бачать його думок і сюрпризів.',
    screen: 'Екран',
    keepAwake: 'Не гасити екран, поки йде фокус або кімната відкрита для друзів',
    awakeHint: 'Коли телефон гасить екран, сторінка засинає: таймер не видно, а друзі втрачають звʼязок із кімнатою. Працює не в усіх браузерах.',
    chat: 'Чат',
    chatHint: 'У чаті — лише текст і смайлики. Лайка, посилання й номери телефонів ховаються самі: і в тому, що ти пишеш, і в тому, що пишуть тобі.',
    data: 'Мої дані',
    dataText: 'Кімната, розклад, сон і статистика зберігаються тільки в цьому браузері на цьому пристрої. Ми нічого не збираємо і не бачимо. Якщо очистити дані браузера, вони зникнуть.',
    resetRoom: 'Повернути стандартну кімнату',
    resetRoomAsk: 'Прибрати всі зміни в кімнаті й повернути стандартну?',
    resetAll: 'Стерти все й почати спочатку',
    resetAllAsk: 'Стерти кімнату, розклад, сон і статистику на цьому пристрої? Це не можна скасувати. Особистий щоденник залишиться: записи видаляються в ньому самому.',
    about: 'Про «Затишок»',
    aboutText: 'Затишна кімната для навчання, зроблена для українських школярів і студентів, які вчаться дистанційно. Соціальний проєкт у межах Brave Generation Fellowship.',
    notMedical: 'Застосунок не замінює допомогу психолога, лікаря чи кризової служби.',
    credits: 'Подяки авторам',
    creditsText:
      'Меблі, лампи й рослини — набір pH64 від Stacy Kendra Love (Narcissist Interactive), CC-BY 4.0. Персонажі, котики, картини, книжкові шафи й ноутбук — спільнота Liberated Pixel Cup (CC-BY-SA 3.0/4.0, CC-BY 3.0, OGA-BY 3.0). Краєвиди за вікном — CraftPix.net (OGA-BY 3.0), Luis Zuno і FabinhoSC (CC0), Vircon32 (CC-BY 4.0); літачок — zwonky (CC0). Уся графіка — з OpenGameArt.org. Музика та звуки — CC0. Шрифти Press Start 2P і Nunito — SIL OFL. Інтерфейс: NES.css і pixelarticons (MIT).',
    artFile: 'Усі автори графіки',
    audioFile: 'Автори музики та звуків',
  },
  en: {
    title: 'Settings',
    me: 'My character',
    nick: 'Nickname',
    save: 'Save',
    saved: 'Saved',
    age: 'Age (for sleep tips and the length of focus rounds)',
    ages: { kid: '11–13', teen: '14–15', adult: '16–17' } as Record<AgeGroup, string>,
    notify: 'Notifications',
    quiet: 'Quiet mode: switch every notification off',
    nLessons: 'Lesson reminders',
    nLines: 'My character’s remarks: it thinks and talks by itself',
    nFriends: 'Notes about friends: who came online, came in or left',
    nChat: 'The count and sound of new chat messages',
    notifyHint: 'Each one can be switched off on its own. A focus timer you start yourself still tells you when the time is up.',
    lang: 'Language',
    life: 'A living room',
    autoLife: 'My character walks about the room and keeps busy',
    kindness: 'Warm surprises: a plane outside, a cat, a parcel, kind words',
    lifeHint: 'If you sit your character down yourself, it stays there until you get it up. Friends who visit see where it goes, but not its thoughts or the surprises.',
    screen: 'Screen',
    keepAwake: 'Keep the screen on while a focus timer runs or the room is open to friends',
    awakeHint: 'When a phone turns its screen off, the page goes to sleep: the timer is out of sight and friends lose the connection to the room. Not every browser supports this.',
    chat: 'Chat',
    chatHint: 'The chat is text and emoji only. Swear words, links and phone numbers are hidden by themselves, both in what you write and in what is written to you.',
    data: 'My data',
    dataText: 'Your room, schedule, sleep log and statistics are kept only in this browser on this device. We collect and see nothing. Clearing the browser data removes them.',
    resetRoom: 'Restore the default room',
    resetRoomAsk: 'Undo every change in the room and restore the default one?',
    resetAll: 'Erase everything and start over',
    resetAllAsk: 'Erase the room, schedule, sleep log and statistics on this device? This cannot be undone. Your personal diary stays: its entries are deleted in the diary itself.',
    about: 'About Zatyshok',
    aboutText: 'A cozy study room made for Ukrainian school and university students who study remotely. A social impact project within the Brave Generation Fellowship.',
    notMedical: 'The app does not replace the help of a psychologist, a doctor or a crisis service.',
    credits: 'Credits',
    creditsText:
      'Furniture, lamps and plants: the pH64 pack by Stacy Kendra Love (Narcissist Interactive), CC-BY 4.0. Characters, the cats, paintings, bookcases and the laptop: the Liberated Pixel Cup community (CC-BY-SA 3.0/4.0, CC-BY 3.0, OGA-BY 3.0). Views from the window: CraftPix.net (OGA-BY 3.0), Luis Zuno and FabinhoSC (CC0), Vircon32 (CC-BY 4.0); the little plane: zwonky (CC0). All art from OpenGameArt.org. Music and sounds: CC0. Fonts Press Start 2P and Nunito: SIL OFL. Interface: NES.css and pixelarticons (MIT).',
    artFile: 'All art authors',
    audioFile: 'Music and sound authors',
  },
};

const base = import.meta.env.BASE_URL;

export function SettingsPanel() {
  const t = useTr(L);
  const lang = useLang();
  const profile = useApp((s) => s.profile);
  const autoLife = useApp((s) => s.autoLife);
  const kindness = useApp((s) => s.kindness);
  const notify = useApp((s) => s.notify);
  const quiet = !kindness && !notify.lessons && !notify.lines && !notify.friends && !notify.chat;
  const setAll = (on: boolean) => {
    useApp.getState().setKindness(on);
    useApp.getState().setNotify({ lessons: on, lines: on, friends: on, chat: on });
  };
  const keepAwake = useApp((s) => s.keepAwake);
  const [nick, setNick] = useState(profile.nick);
  const toast = useLive.getState().showToast;
  const clean = cleanNick(nick);
  const canSave = nick.trim().length >= 2 && clean.length >= 2 && clean !== profile.nick;

  return (
    <Panel title={t.title} icon="sliders">
      <Card title={t.me}>
        <span className="label">{t.nick}</span>
        <form
          className="row nowrap"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSave) return;
            useApp.getState().setProfile({ nick: clean });
            setNick(clean);
            toast(t.saved);
          }}
        >
          <input className="nes-input grow" value={nick} maxLength={MAX_NICK} aria-label={t.nick} onChange={(e) => setNick(e.target.value)} />
          <Btn type="submit" disabled={!canSave}>
            {t.save}
          </Btn>
        </form>
        <div className="avatar-row" style={{ marginTop: 10 }}>
          {AVATARS.map((id) => (
            <button type="button" key={id} className={cx('avatar-opt', profile.avatar === id && 'on')} aria-pressed={profile.avatar === id} aria-label={id} onClick={() => useApp.getState().setProfile({ avatar: id })}>
              <AvatarPic id={id} size={48} />
            </button>
          ))}
        </div>
        <span className="label" style={{ marginTop: 12 }}>
          {t.age}
        </span>
        <Seg value={profile.age} onChange={(age) => useApp.getState().setProfile({ age })} options={(['kid', 'teen', 'adult'] as AgeGroup[]).map((a) => ({ value: a, label: t.ages[a] }))} />
      </Card>

      <Card title={t.lang}>
        <Seg
          value={lang}
          onChange={(l) => useApp.getState().setLang(l)}
          options={[
            { value: 'uk', label: 'Українська' },
            { value: 'en', label: 'English' },
          ]}
        />
      </Card>

      <GoogleAccountCard />

      <Card title={t.life}>
        <label className="check-row">
          <input type="checkbox" className="nes-checkbox" checked={autoLife} onChange={(e) => useApp.getState().setAutoLife(e.target.checked)} />
          <span>{t.autoLife}</span>
        </label>
        <p className="small muted">{t.lifeHint}</p>
      </Card>

      <Card title={t.notify}>
        <label className="check-row notify-quiet">
          <input type="checkbox" className="nes-checkbox" checked={quiet} onChange={(e) => setAll(!e.target.checked)} />
          <span>{t.quiet}</span>
        </label>
        <label className="check-row notify-lessons">
          <input type="checkbox" className="nes-checkbox" checked={notify.lessons} onChange={(e) => useApp.getState().setNotify({ lessons: e.target.checked })} />
          <span>{t.nLessons}</span>
        </label>
        <label className="check-row notify-kindness">
          <input type="checkbox" className="nes-checkbox" checked={kindness} onChange={(e) => useApp.getState().setKindness(e.target.checked)} />
          <span>{t.kindness}</span>
        </label>
        <label className="check-row notify-lines">
          <input type="checkbox" className="nes-checkbox" checked={notify.lines} onChange={(e) => useApp.getState().setNotify({ lines: e.target.checked })} />
          <span>{t.nLines}</span>
        </label>
        <label className="check-row notify-friends">
          <input type="checkbox" className="nes-checkbox" checked={notify.friends} onChange={(e) => useApp.getState().setNotify({ friends: e.target.checked })} />
          <span>{t.nFriends}</span>
        </label>
        <label className="check-row notify-chat">
          <input type="checkbox" className="nes-checkbox" checked={notify.chat} onChange={(e) => useApp.getState().setNotify({ chat: e.target.checked })} />
          <span>{t.nChat}</span>
        </label>
        <p className="small muted">{t.notifyHint}</p>
      </Card>

      <Card title={t.chat}>
        <p className="small" style={{ margin: 0 }}>
          {t.chatHint}
        </p>
      </Card>

      <Card title={t.screen}>
        <label className="check-row">
          <input type="checkbox" className="nes-checkbox" checked={keepAwake} onChange={(e) => useApp.getState().setKeepAwake(e.target.checked)} />
          <span>{t.keepAwake}</span>
        </label>
        <p className="small muted">{t.awakeHint}</p>
      </Card>

      <Card title={t.data} tone="cool">
        <p>{t.dataText}</p>
        <div className="col">
          <Btn
            small
            icon="reload"
            onClick={() => {
              if (!confirm(t.resetRoomAsk)) return;
              useApp.getState().resetRoom();
              pushLayout(useApp.getState().room);
            }}
          >
            {t.resetRoom}
          </Btn>
          <Btn
            small
            kind="error"
            icon="trash"
            onClick={() => {
              if (!confirm(t.resetAllAsk)) return;
              leaveRoom();
              useLive.getState().openPanel(null);
              useApp.getState().resetAll();
            }}
          >
            {t.resetAll}
          </Btn>
        </div>
      </Card>

      <Card title={t.about}>
        <p>{t.aboutText}</p>
        <p className="muted">{t.notMedical}</p>
      </Card>

      <Card title={t.credits}>
        <p className="small">{t.creditsText}</p>
        <div className="col small">
          <a href={base + 'credits/ART-CREDITS.txt'} target="_blank" rel="noopener noreferrer">
            {t.artFile}
          </a>
          <a href={base + 'audio/CREDITS.txt'} target="_blank" rel="noopener noreferrer">
            {t.audioFile}
          </a>
        </div>
      </Card>
    </Panel>
  );
}
