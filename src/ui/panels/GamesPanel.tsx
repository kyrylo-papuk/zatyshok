import { useLang, useTr } from '../../i18n';
import { sendChat } from '../../net';
import { useLive } from '../../state/store';
import '../../styles/panels.css';
import { Btn, Card, Panel } from '../kit';

/**
 * Games to play together, opened by a tap on the arcade machine. The app does not run the games: each one
 * opens on its own site in a new tab; "to the chat" tells the friends in the room which game (the chat carries
 * no links, so everyone opens it from their own arcade machine).
 */
const GAMES = [
  { name: 'skribbl.io', url: 'https://skribbl.io/', uk: 'Малюй і вгадуй слова. Кімната за посиланням, без реєстрації.', en: 'Draw and guess words. A private room by link, no sign-up.' },
  { name: 'Gartic Phone', url: 'https://garticphone.com/', uk: '«Зіпсований телефон» із малюнками — багато сміху.', en: 'The telephone game with drawings. Lots of laughs.' },
  { name: 'Codenames', url: 'https://codenames.game/', uk: 'Командна гра в слова й асоціації.', en: 'A team game of words and associations.' },
  { name: 'Lichess', url: 'https://lichess.org/', uk: 'Шахи з друзями, безкоштовно й без реклами.', en: 'Chess with friends, free and without ads.' },
  { name: 'Board Game Arena', url: 'https://boardgamearena.com/', uk: 'Сотні настільних ігор онлайн.', en: 'Hundreds of board games online.' },
];
const STEAM = [
  { url: 'https://store.steampowered.com/explore/new/', uk: 'Новинки та популярне', en: 'New and trending' },
  { url: 'https://store.steampowered.com/genre/Free%20to%20Play/', uk: 'Безкоштовні ігри', en: 'Free to play' },
  { url: 'https://store.steampowered.com/category/multiplayer_coop/', uk: 'Ігри для компанії', en: 'Co-op games' },
];

const L = {
  uk: {
    title: 'Пограти разом',
    lead: 'Обери гру, поклич друзів і грайте разом. Гра відкриється в новій вкладці, а «Затишок» залишиться тут.',
    browser: 'У браузері, без встановлення',
    open: 'Відкрити',
    toChat: 'У чат',
    sent: 'Запрошення надіслано в чат',
    invite: (name: string) => `Граймо разом у ${name}? Відкрий ігровий автомат 🕹️`,
    steam: 'Steam',
    steamLead: 'Тут видно, що нового вийшло і в що можна пограти компанією. Зважай на вікові позначки ігор.',
    safe: 'У чужих іграх теж діє просте правило: не називай незнайомим людям свою адресу, школу й номер телефону.',
  },
  en: {
    title: 'Play together',
    lead: 'Pick a game, call your friends and play together. The game opens in a new tab; Zatyshok stays here.',
    browser: 'In the browser, nothing to install',
    open: 'Open',
    toChat: 'To the chat',
    sent: 'The invitation went to the chat',
    invite: (name: string) => `Shall we play ${name}? Open the arcade machine 🕹️`,
    steam: 'Steam',
    steamLead: 'See what is new and what can be played together. Mind the age ratings of the games.',
    safe: 'One simple rule works in other games too: do not tell strangers your address, school or phone number.',
  },
};

export function GamesPanel() {
  const t = useTr(L);
  const lang = useLang();
  const together = useLive((s) => s.net.status === 'open' && Object.keys(s.peers).length > 0);
  return (
    <Panel title={t.title} icon="gamepad">
      <p className="small">{t.lead}</p>
      <Card title={t.browser}>
        <div className="col">
          {GAMES.map((g) => (
            <div className="row game-row" key={g.name}>
              <span className="grow small">
                <b>{g.name}</b>
                <br />
                {g[lang]}
              </span>
              {together && (
                <Btn
                  small
                  icon="message"
                  onClick={() => {
                    if (sendChat(t.invite(g.name.replace(/\.\w+$/, ''))) === 'ok') useLive.getState().showToast(t.sent);
                  }}
                >
                  {t.toChat}
                </Btn>
              )}
              <a className="nes-btn is-small is-primary" href={g.url} target="_blank" rel="noopener noreferrer">
                {t.open}
              </a>
            </div>
          ))}
        </div>
      </Card>
      <Card title={t.steam}>
        <div className="col">
          <span className="muted small">{t.steamLead}</span>
          {STEAM.map((s) => (
            <a className="nes-btn is-small" key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">
              {s[lang]}
            </a>
          ))}
        </div>
      </Card>
      <p className="muted small">{t.safe}</p>
    </Panel>
  );
}
