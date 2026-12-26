import { useEffect, useRef, useState } from 'react';
import { player } from '../audio/player';
import { fmtClock, game, tickTimer } from '../game/controller';
import { DANCES } from '../game/engine';
import { tickLife } from '../game/life';
import { useLang, useTr } from '../i18n';
import { PLACES } from '../game/places';
import { PLACE_IDS } from '../game/types';
import { goPlace, leavePlace, leaveRoom, parseCode, visit } from '../net';
import { toggleDisco } from '../net/disco';
import { startSocial } from '../net/social';
import { dayKey, lessonNow, safeUrl, useApp, useLive, type PanelId } from '../state/store';
import { Chat, VoiceButton } from './Chat';
import type { IconName } from './icons';
import { Btn, cx, Icon, Toast } from './kit';
import { Onboarding } from './Onboarding';
import { takePhoto } from './photo';
import { CalmPanel } from './panels/CalmPanel';
import { DiaryPanel } from './panels/DiaryPanel';
import { GamesPanel } from './panels/GamesPanel';
import { EditPanel } from './panels/EditPanel';
import { FocusPanel } from './panels/FocusPanel';
import { joinClubLink } from './panels/ClubsSection';
import { FriendsPanel } from './panels/FriendsPanel';
import { joinFriendLink } from './panels/FriendsSection';
import { HelpPanel } from './panels/HelpPanel';
import { MusicPanel } from './panels/MusicPanel';
import { SchedulePanel } from './panels/SchedulePanel';
import { SettingsPanel } from './panels/SettingsPanel';
import { SleepPanel } from './panels/SleepPanel';
import { WeekPanel } from './panels/WeekPanel';
import { VoiceBar } from './RoomExtras';
import { RoomView } from './RoomView';
import { watchWake } from './wake';

/** The older way to talk, a link to a call somewhere else: voice is inside the app now (net/voice.ts). */
const VOICE_LINK = import.meta.env.VITE_VOICE_LINK === '1';

const L = {
  uk: {
    brand: 'Затишок',
    dock: { edit: 'Кімната', focus: 'Фокус', music: 'Музика', schedule: 'Розклад', sleep: 'Сон', calm: 'Спокій', help: 'Допомога', friends: 'Друзі', week: 'Тиждень', diary: 'Щоденник' } as Record<string, string>,
    now: 'Зараз',
    till: 'до',
    next: 'Далі',
    settings: 'Налаштування',
    visiting: (n: string) => `Ти в гостях у ${n}`,
    visitingSomeone: 'Ти в гостях',
    placeHost: (at: string, n: number) => (n ? `Ти ${at} · друзів тут: ${n}` : `Ти ${at} · друзі бачать, що ти тут, і можуть прийти`),
    placeGuest: (at: string, n: string) => `Ти ${at} · тут ${n}`,
    dockPlace: { cafe: 'Кафе', cinema: 'Зал' },
    goHome: 'Додому',
    connecting: 'Заходимо в кімнату…',
    connectingNote: 'Зʼєднуємо твій браузер із браузером друга. Зазвичай це кілька секунд. Господар кімнати має бути в мережі.',
    cancel: 'Скасувати',
    soon: (title: string, m: number) => `Через ${m} хв: ${title}`,
    ownLink: 'Це запрошення у твою власну кімнату 🙂',
    hintLive: 'Натисни на підлогу, стілець чи ліжко · персонажа можна перетягувати',
    photo: 'Сфотографувати кімнату',
    dance: 'Танцювати',
    disco: 'Диско-куля',
    photoSaved: 'Фото кімнати збережено 📸',
    photoFailed: 'Не вдалося зробити фото. Спробуй ще раз.',
    hintEdit: 'Обери предмет і клацни в кімнаті · R — повернути · Del — прибрати',
    lang: 'UA',
    langSwitch: 'Мова: українська. Натисни, щоб перемкнути на English',
  },
  en: {
    brand: 'Zatyshok',
    dock: { edit: 'Room', focus: 'Focus', music: 'Music', schedule: 'Schedule', sleep: 'Sleep', calm: 'Calm', help: 'Help', friends: 'Friends', week: 'My week', diary: 'Diary' } as Record<string, string>,
    now: 'Now',
    till: 'until',
    next: 'Next',
    settings: 'Settings',
    visiting: (n: string) => `You are visiting ${n}`,
    visitingSomeone: 'You are visiting',
    placeHost: (at: string, n: number) => (n ? `You are ${at} · friends here: ${n}` : `You are ${at} · your friends see you are here and can come`),
    placeGuest: (at: string, n: string) => `You are ${at} · ${n} is here`,
    dockPlace: { cafe: 'Café', cinema: 'Cinema' },
    goHome: 'Go home',
    connecting: 'Entering the room…',
    connectingNote: 'Connecting your browser to your friend’s browser. It usually takes a few seconds. The room owner has to be online.',
    cancel: 'Cancel',
    soon: (title: string, m: number) => `In ${m} min: ${title}`,
    ownLink: 'This is an invite to your own room 🙂',
    hintLive: 'Tap the floor, a chair or the bed · you can drag your character',
    photo: 'Take a photo of the room',
    dance: 'Dance',
    disco: 'Disco ball',
    photoSaved: 'The photo of the room is saved 📸',
    photoFailed: 'Could not take the photo. Try again.',
    hintEdit: 'Pick an item, then click in the room · R rotates · Del removes',
    lang: 'EN',
    langSwitch: 'Language: English. Press to switch to Українська',
  },
};

const DOCK: { id: PanelId; icon: IconName }[] = [
  { id: 'edit', icon: 'sofa' },
  { id: 'focus', icon: 'hourglass' },
  { id: 'music', icon: 'headphone' },
  { id: 'schedule', icon: 'calendar' },
  { id: 'sleep', icon: 'moon' },
  { id: 'calm', icon: 'leaf' },
  { id: 'help', icon: 'heart' },
  { id: 'friends', icon: 'users' },
  { id: 'week', icon: 'chart' },
  { id: 'diary', icon: 'bookOpen' },
];

const PANELS: Record<PanelId, () => React.JSX.Element> = {
  edit: EditPanel,
  focus: FocusPanel,
  music: MusicPanel,
  schedule: SchedulePanel,
  sleep: SleepPanel,
  calm: CalmPanel,
  help: HelpPanel,
  friends: FriendsPanel,
  week: WeekPanel,
  diary: DiaryPanel,
  settings: SettingsPanel,
  games: GamesPanel,
};

/** Re-render the calling component every `ms`. */
function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

function Clock() {
  useTick(10_000);
  const lang = useLang();
  const d = new Date();
  const time = d.toLocaleTimeString(lang === 'uk' ? 'uk-UA' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const date = d.toLocaleDateString(lang === 'uk' ? 'uk-UA' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <span className="chip is-clock">
      <Icon name="clock" /> {time} · {date}
    </span>
  );
}

function LessonChip() {
  useTick(15_000);
  const t = useTr(L);
  const lessons = useApp((s) => s.lessons);
  const cur = lessonNow(lessons);
  if (!cur) return null;
  const url = safeUrl(cur.lesson.link);
  // the time first: on a narrow screen the end of the line is cut off, and the time matters most
  const text = `${cur.now ? t.now : t.next} · ${cur.now ? t.till + ' ' + cur.lesson.end : cur.lesson.start} · ${cur.lesson.title}`;
  return url ? (
    <a className={cx('chip', cur.now && 'is-now')} href={url} target="_blank" rel="noopener noreferrer">
      <Icon name="bookOpen" /> <span className="chip-text">{text}</span> <Icon name="externalLink" />
    </a>
  ) : (
    <button type="button" className={cx('chip', cur.now && 'is-now')} title={text} onClick={() => useLive.getState().openPanel('schedule')}>
      <Icon name="bookOpen" /> <span className="chip-text">{text}</span>
    </button>
  );
}

function FocusLabel({ fallback }: { fallback: string }) {
  useTick(500);
  const timer = useApp((s) => s.timer);
  return <>{timer ? fmtClock(timer.until - Date.now()) : fallback}</>;
}

function Dock({ visiting }: { visiting: boolean }) {
  const away = useLive((s) => s.place);
  const t = useTr(L);
  const panel = useLive((s) => s.panel);
  const guests = useLive((s) => Object.keys(s.peers).length);
  const timer = useApp((s) => !!s.timer);
  const ref = useRef<HTMLElement>(null);
  // on a phone the dock scrolls sideways while a panel is open: keep the active button in view
  useEffect(() => {
    ref.current?.querySelector('.dock-btn.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [panel]);
  return (
    <nav className="dock" ref={ref}>
      {DOCK.map((d) => (
        <button
          key={d.id}
          type="button"
          className={cx('dock-btn', panel === d.id && 'on', d.id === 'help' && 'is-help')}
          disabled={d.id === 'edit' && visiting}
          onClick={() => useLive.getState().togglePanel(d.id)}
        >
          <Icon name={d.icon} />
          <span>{d.id === 'focus' && timer ? <FocusLabel fallback={t.dock.focus} /> : d.id === 'edit' && away ? t.dockPlace[away] : t.dock[d.id]}</span>
          {d.id === 'friends' && guests > 0 && <span className="dock-badge">{guests + 1}</span>}
        </button>
      ))}
    </nav>
  );
}

const reminded = new Set<string>();

/** A camera in the corner of the room: saves a picture of it (on a phone, opens the share sheet). */
function PhotoButton() {
  const t = useTr(L);
  const [flash, setFlash] = useState(false);
  const snap = async () => {
    setFlash(true);
    setTimeout(() => setFlash(false), 400);
    const how = await takePhoto();
    if (how === 'saved') useLive.getState().showToast(t.photoSaved);
    else if (how === 'failed') useLive.getState().showToast(t.photoFailed);
  };
  return (
    <>
      <button type="button" className="photo-fab" aria-label={t.photo} title={t.photo} onClick={() => void snap()}>
        <Icon name="camera" />
      </button>
      {flash && <div className="photo-flash" aria-hidden />}
    </>
  );
}

/** The avatar dances until the next step somewhere, or until the button is pressed again. */
function DanceButton() {
  const t = useTr(L);
  // which of the dances is going on (0: none); each press starts the next one, a press after the last stops
  const [on, setOn] = useState(0);
  // the dance also ends by itself (a step, a seat): keep the button in step with the avatar
  useEffect(() => {
    const id = setInterval(() => setOn(game.engine?.danceNow ?? 0), 400);
    return () => clearInterval(id);
  }, []);
  const label = on ? `${t.dance} ${on}/${DANCES}` : t.dance;
  return (
    <button type="button" className={cx('room-fab', 'dance-fab', on > 0 && 'on')} aria-label={label} title={label} aria-pressed={on > 0} data-dance={on || undefined} onClick={() => setOn(game.engine?.dance() ?? 0)}>
      <Icon name="dance" />
      {on > 0 && <span className="fab-count">{on}</span>}
    </button>
  );
}

/** The cinema's disco ball, for everybody in the hall (a tap on the ball itself does the same). */
function DiscoButton() {
  const t = useTr(L);
  const on = useLive((s) => s.disco.on);
  return (
    <button type="button" className={cx('room-fab', 'disco-fab', on && 'on')} aria-label={t.disco} title={t.disco} aria-pressed={on} onClick={toggleDisco}>
      <Icon name="sparkles" />
    </button>
  );
}

export function App() {
  const t = useTr(L);
  const lang = useLang();
  const onboarded = useApp((s) => s.profile.onboarded);
  const panel = useLive((s) => s.panel);
  const net = useLive((s) => s.net);
  const hostNick = useLive((s) => (s.hostId ? s.peers[s.hostId]?.nick : undefined));
  const hasGuestRoom = useLive((s) => !!s.guestRoom);
  const guestPlace = useLive((s) => s.guestRoom?.place ?? null);
  const place = useLive((s) => s.place);
  const guests = useLive((s) => Object.keys(s.peers).length);
  const visiting = net.role === 'guest';
  /** The meeting place one is in, as its owner or as a guest. */
  const where = place ?? (visiting ? guestPlace : null);
  const P = where ? PLACES[where][lang] : null;

  // one heartbeat for the timer, the tab title and lesson reminders
  useEffect(() => {
    const id = setInterval(() => {
      tickTimer();
      tickLife();
      const s = useApp.getState();
      const brand = L[s.lang].brand;
      document.title = s.timer ? `${fmtClock(s.timer.until - Date.now())} · ${brand}` : brand;
      const cur = lessonNow(s.lessons);
      if (cur && !cur.now && s.notify.lessons) {
        const [h, m] = cur.lesson.start.split(':').map(Number);
        const now = new Date();
        const mins = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
        const key = cur.lesson.id + dayKey();
        if (mins > 0 && mins <= 5 && !reminded.has(key)) {
          reminded.add(key);
          useLive.getState().showToast(L[s.lang].soon(cur.lesson.title, mins));
          player.chime();
        }
      }
    }, 500);
    return () => clearInterval(id);
  }, []);

  // invite links look like …/#/r/<code>; club links …/#/c/<code>/<interest>/<name>; friend links …/#/f/<code>/<nick>
  useEffect(() => {
    if (!onboarded) return;
    startSocial();
    watchWake();
    const go = () => {
      const social = location.hash.startsWith('#/c/') ? joinClubLink : location.hash.startsWith('#/f/') ? joinFriendLink : null;
      if (social) {
        social(location.hash, useApp.getState().lang);
        history.replaceState(null, '', location.pathname + location.search);
        return;
      }
      if (!location.hash.startsWith('#/r/')) return;
      const code = parseCode(location.hash);
      const cur = useLive.getState().net;
      if (!code || cur.code === code) {
        if (cur.role === 'host' && cur.code === code) useLive.getState().showToast(L[useApp.getState().lang].ownLink);
        return;
      }
      visit(code);
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [onboarded]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // a short "how to move" hint for the first seconds in the room
  const [firstSeconds, setFirstSeconds] = useState(true);
  const chatOpen = useLive((s) => s.chatOpen);
  useEffect(() => {
    if (!onboarded) return;
    const id = setTimeout(() => setFirstSeconds(false), 9000);
    return () => clearTimeout(id);
  }, [onboarded]);

  if (!onboarded) return <Onboarding />;

  const Body = panel ? PANELS[panel] : null;
  const waiting = visiting && !hasGuestRoom;
  return (
    <div className={cx('app', panel && 'has-panel')}>
      <header className="top">
        <div className="brand">
          <Icon name="home" /> {t.brand}
        </div>
        <div className="top-mid">
          <Clock />
          <LessonChip />
        </div>
        {where && (
          <button type="button" className="top-btn is-place" onClick={place ? leavePlace : leaveRoom} title={t.goHome}>
            <Icon name="home" size={20} /> <span className="top-btn-label">{t.goHome}</span>
          </button>
        )}
        {/* from home to a place, and from one own place straight to the other */}
        {(!where || place) &&
          PLACE_IDS.filter((p) => p !== place).map((p) => (
            <button type="button" key={p} className={cx('top-btn', p === 'cafe' && !place ? 'is-place' : 'is-' + p)} onClick={() => goPlace(p)} title={PLACES[p][lang].title}>
              <Icon name={PLACES[p].icon} size={20} /> <span className="top-btn-label">{PLACES[p][lang].name}</span>
            </button>
          ))}
        <button type="button" className="top-btn" onClick={() => useApp.getState().setLang(lang === 'uk' ? 'en' : 'uk')} aria-label={t.langSwitch} title={t.langSwitch}>
          {t.lang}
        </button>
        <button type="button" className="top-btn" onClick={() => useLive.getState().togglePanel('settings')} aria-label={t.settings} title={t.settings}>
          <Icon name="sliders" />
        </button>
      </header>

      <main className="stage">
        <div className="room-wrap">
          <RoomView key={visiting ? 'visit:' + net.code + ':' + (guestPlace ?? 'home') : place ? 'place:' + place : 'home'} visiting={visiting} place={visiting ? null : place} />
          {waiting && (
            <div className="room-note">
              <h2>{t.connecting}</h2>
              <p>{t.connectingNote}</p>
              <Btn onClick={leaveRoom}>{t.cancel}</Btn>
            </div>
          )}
          {((visiting && !waiting) || place) && (
            <div className="banner">
              <Icon name={where ? PLACES[where].icon : 'door'} />
              <span>{P ? (place ? t.placeHost(P.at, guests) : hostNick ? t.placeGuest(P.at, hostNick) : P.name) : hostNick ? t.visiting(hostNick) : t.visitingSomeone}</span>
              {VOICE_LINK && <VoiceButton />}
              <Btn small kind="primary" icon="home" onClick={place ? leavePlace : leaveRoom}>
                {t.goHome}
              </Btn>
            </div>
          )}
          {!waiting && <PhotoButton />}
          {!waiting && <DanceButton />}
          {!waiting && where === 'cinema' && <DiscoButton />}
          {/* at home with the room open there is no banner: the voice button stands on its own */}
          {!waiting && <VoiceBar />}
          {VOICE_LINK && !waiting && !visiting && !place && (
            <div className="voice-float">
              <VoiceButton />
            </div>
          )}
          {!waiting && panel === 'edit' && !visiting && <div className="hint">{t.hintEdit}</div>}
          {!waiting && !panel && firstSeconds && !chatOpen && <div className="hint">{t.hintLive}</div>}
          {!waiting && <Chat />}
          <Toast />
        </div>
        {Body && (
          <aside className="side">
            <Body />
          </aside>
        )}
      </main>

      <Dock visiting={visiting} />
    </div>
  );
}
