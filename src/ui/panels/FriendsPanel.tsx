import { useState } from 'react';
import { pick, useLang, useTr } from '../../i18n';
import { PLACES, type PlaceText } from '../../game/places';
import type { Place } from '../../game/types';
import { goPlace, inviteLink, kick, leavePlace, leaveRoom, newInvite, openRoom, setVoice, visit } from '../../net';
import { isDiscordHook, postToDiscord, VOICE_LINK, voiceLink, VOICE_NAMES } from '../../net/links';
import { CLUBS } from '../../net/social';
import { MAX_PEOPLE } from '../../net/trystero';
import { configured as googleReady, createMeet } from '../../google';
import { INTEREST } from '../../social/interests';
import { useApp, useLive, type ClubMember } from '../../state/store';
import { AvatarPic, Btn, Card, Icon, Panel, Seg } from '../kit';
import { canShare, copyText, share } from '../share';
import { ClubsSection } from './ClubsSection';
import { FriendsSection } from './FriendsSection';

const L = {
  uk: {
    title: 'Друзі',
    tabFriends: 'Друзі',
    tabVisits: 'Кімната',
    tabClubs: 'Клуби',
    placeGo: (p: PlaceText) => `Піти ${p.to}`,
    placeVisitNote: (p: PlaceText) => `Зараз ти в гостях: щоб піти ${p.to}, спершу повернешся додому.`,
    placeHere: (p: PlaceText) => `Ти ${p.at} ${p.emoji}`,
    placeHostNote: (p: PlaceText) => `Друзі бачать, що ти ${p.at}, і можуть приєднатися. Ще можна надіслати їм посилання.`,
    cafeHome: 'Додому',
    homeHint: 'Друзі, які зараз тут, перейдуть до твоєї кімнати разом із тобою.',
    closePlace: (p: PlaceText) => `Зачинити ${p.name.toLowerCase()}`,
    closeHint: 'Коли зачиняєш, усі гості повертаються до себе додому.',
    placeArrange: (p: PlaceText) => `Облаштувати ${p.name.toLowerCase()}`,
    placeGuestRule: (p: PlaceText) => `Меблі тут переставляє тільки той, хто відкрив ${p.name.toLowerCase()}.`,
    extras: 'Голос і Discord',
    voiceLabel: 'Посилання на голосовий чат',
    voiceHint: `Підійде ${VOICE_NAMES.join(', ')}. Усі, хто в кімнаті, котокафе чи кінозалі, побачать кнопку «Голос».`,
    voiceSave: 'Зберегти',
    meetNew: 'Створити зустріч Google Meet',
    meetFailed: 'Не вдалося створити зустріч. Можна створити її на meet.google.com і вставити посилання сюди.',
    voiceBad: 'Це не схоже на посилання одного з цих сервісів.',
    voiceSaved: (n: string) => `Готово: у кімнаті зʼявилася кнопка «Голос у ${n}».`,
    voiceOpen: 'Відкрити',
    remove2: 'Прибрати',
    voiceRemoved: 'Кнопку голосового чату прибрано.',
    hookLabel: 'Запрошення в Discord',
    hookHint: 'Встав вебхук свого каналу (у Discord: налаштування каналу → Інтеграції → Вебхуки). Він зберігається тільки на цьому пристрої й нікому не надсилається.',
    hookBad: 'Це не схоже на вебхук Discord.',
    hookSaved: 'Вебхук збережено ✓',
    hookSend: 'Покликати в Discord',
    hookNeedsOpen: 'Запрошення можна надіслати, коли кімнату, котокафе чи кінозал відкрито.',
    hookOk: 'Запрошення надіслано в Discord.',
    hookMaybe: 'Запрошення відправлено, але Discord не відповів. Перевір канал.',
    hookFailed: 'Не вдалося надіслати в Discord. Перевір вебхук.',
    inviteRoom: (n: string, link: string) => `${n} кличе до своєї кімнати в «Затишку» — повчимося разом? ${link}`,
    invitePlace: (p: PlaceText, n: string, link: string) => `${n} кличе ${p.to} в «Затишку» ${p.emoji} ${link}`,
    placeFriends: (p: PlaceText) => `Друзі ${p.at}`,
    placeNobody: (p: PlaceText) => `Зараз нікого з друзів ${p.at} немає. Відчини його — друзі побачать це й зможуть прийти.`,
    cafeJoin: 'Приєднатися',
    cafeThere: 'ти тут',
    placeSafe: (p: PlaceText) => `${p.name} бачать тільки твої друзі й ті, кому ти надішлеш посилання, — так само, як твою кімнату.`,
    placeLink: (p: PlaceText) => `Запрошення ${p.to}`,
    placeWho: (p: PlaceText, n: number) => `Зараз ${p.at}: ${n} з ${MAX_PEOPLE}`,
    lead: 'Поклич друзів у свою кімнату, щоб повчитися чи відпочити разом. Усі бачать персонажів одне одного й можуть писати в чат.',
    open: 'Відкрити кімнату для друзів',
    visitTitle: 'Зайти до друга',
    visitHint: 'Встав посилання, яке тобі надіслали.',
    visitPh: 'посилання-запрошення',
    go: 'Зайти',
    bad: 'Це не схоже на запрошення. Скопіюй посилання повністю.',
    connecting: 'Відчиняємо двері…',
    yourLink: 'Твоє запрошення',
    copy: 'Скопіювати',
    shareLink: 'Надіслати в месенджер',
    copied: 'Скопійовано! Надішли посилання другові.',
    linkHint: 'Посилання працює, поки ця вкладка відкрита. Надсилай його тільки тим, кого знаєш.',
    who: (n: number) => `Зараз у кімнаті: ${n} з ${MAX_PEOPLE}`,
    you: 'ти',
    owner: 'господар',
    remove: 'Попросити вийти',
    nobody: 'Поки що нікого. Надішли запрошення другові.',
    fresh: 'Нове запрошення',
    freshHint: 'Старе посилання перестане працювати, а всі гості вийдуть.',
    close: 'Зачинити кімнату',
    leave: 'Піти додому',
    visiting: 'Ти в гостях',
    safe: [
      'Зайти можуть тільки друзі й ті, хто має посилання, — загального списку кімнат немає.',
      'У чаті тільки текст і смайлики: посилання, номери телефонів і грубі слова ховаються самі.',
      'Не хочеш бачити чиїсь повідомлення? Натисни на персонажа або на імʼя в чаті й обери «Не бачити повідомлень».',
      'Листування ніде не зберігається й зникає, щойно кімнату зачинено.',
      'Якщо хтось поводиться погано — попроси цю людину вийти й розкажи дорослому, якому довіряєш.',
    ],
    safeTitle: 'Безпека',
  },
  en: {
    title: 'Friends',
    tabFriends: 'Friends',
    tabVisits: 'Room',
    tabClubs: 'Clubs',
    placeGo: (p: PlaceText) => `Go ${p.to}`,
    placeVisitNote: (p: PlaceText) => `You are visiting someone now: going ${p.to} takes you home first.`,
    placeHere: (p: PlaceText) => `You are ${p.at} ${p.emoji}`,
    placeHostNote: (p: PlaceText) => `Friends see that you are ${p.at} and can join. You can also send them the link.`,
    cafeHome: 'Go home',
    homeHint: 'Friends who are here come along into your room.',
    closePlace: (p: PlaceText) => `Close the ${p.name.toLowerCase()}`,
    closeHint: 'When you close it, all guests go back to their own homes.',
    placeArrange: (p: PlaceText) => `Arrange the ${p.name.toLowerCase()}`,
    placeGuestRule: (p: PlaceText) => `Only the one who opened the ${p.name.toLowerCase()} moves the furniture here.`,
    extras: 'Voice & Discord',
    voiceLabel: 'Link to a voice chat',
    voiceHint: `${VOICE_NAMES.join(', ')} will do. Everybody in the room, café or cinema gets a “Voice” button.`,
    voiceSave: 'Save',
    meetNew: 'Create a Google Meet call',
    meetFailed: 'Could not create the call. You can create one at meet.google.com and paste its link here.',
    voiceBad: 'That does not look like a link of one of these services.',
    voiceSaved: (n: string) => `Done: the room now has a “Voice in ${n}” button.`,
    voiceOpen: 'Open',
    remove2: 'Remove',
    voiceRemoved: 'The voice chat button is gone.',
    hookLabel: 'Invitation in Discord',
    hookHint: 'Paste the webhook of your channel (in Discord: channel settings → Integrations → Webhooks). It is kept on this device only and sent to nobody.',
    hookBad: 'That does not look like a Discord webhook.',
    hookSaved: 'Webhook saved ✓',
    hookSend: 'Invite in Discord',
    hookNeedsOpen: 'The invitation can be sent while the room, the café or the cinema is open.',
    hookOk: 'The invitation was posted to Discord.',
    hookMaybe: 'The invitation was sent, but Discord did not answer. Check the channel.',
    hookFailed: 'Could not post to Discord. Check the webhook.',
    inviteRoom: (n: string, link: string) => `${n} invites you to their room in Zatyshok — shall we study together? ${link}`,
    invitePlace: (p: PlaceText, n: string, link: string) => `${n} invites you ${p.to} in Zatyshok ${p.emoji} ${link}`,
    placeFriends: (p: PlaceText) => `Friends ${p.at}`,
    placeNobody: (p: PlaceText) => `None of your friends are ${p.at} right now. Open it and friends will see and can come.`,
    cafeJoin: 'Join',
    cafeThere: 'you are here',
    placeSafe: (p: PlaceText) => `Only your friends and people you send the link to can see the ${p.name.toLowerCase()}, just like your room.`,
    placeLink: (p: PlaceText) => `Invite ${p.to}`,
    placeWho: (p: PlaceText, n: number) => `${p.at[0].toUpperCase() + p.at.slice(1)} now: ${n} of ${MAX_PEOPLE}`,
    lead: 'Invite friends to your room to study or rest together. Everyone sees each other’s characters and can use the chat.',
    open: 'Open my room to friends',
    visitTitle: 'Visit a friend',
    visitHint: 'Paste the link you were sent.',
    visitPh: 'invite link',
    go: 'Enter',
    bad: 'That does not look like an invite. Copy the whole link.',
    connecting: 'Opening the door…',
    yourLink: 'Your invite',
    copy: 'Copy',
    shareLink: 'Send in a messenger',
    copied: 'Copied! Send the link to your friend.',
    linkHint: 'The link works while this tab stays open. Send it only to people you know.',
    who: (n: number) => `In the room now: ${n} of ${MAX_PEOPLE}`,
    you: 'you',
    owner: 'owner',
    remove: 'Ask to leave',
    nobody: 'Nobody yet. Send the invite to a friend.',
    fresh: 'New invite',
    freshHint: 'The old link stops working and all guests leave.',
    close: 'Close the room',
    leave: 'Go home',
    visiting: 'You are visiting',
    safe: [
      'Only friends and people with the link can come in — there is no public list of rooms.',
      'The chat is text and emoji only: links, phone numbers and rude words are hidden by themselves.',
      'Do not want to see someone’s messages? Press on their character or on their name in the chat and choose “Stop seeing messages”.',
      'Messages are not stored anywhere and vanish once the room is closed.',
      'If someone behaves badly, ask them to leave and tell an adult you trust.',
    ],
    safeTitle: 'Safety',
  },
};

/** A few small emoji of what someone likes. */
function Likes({ ids }: { ids?: string[] }) {
  const lang = useLang();
  if (!ids?.length) return null;
  return (
    <span className="small" aria-label={ids.map((i) => pick(INTEREST[i].name, lang)).join(', ')}>
      {ids.map((i) => (
        <span key={i} className="interest-dot" title={pick(INTEREST[i].name, lang)}>
          {INTEREST[i].emoji}
        </span>
      ))}
    </span>
  );
}

const PLACE_TABS: Place[] = ['cafe', 'cinema'];

export function FriendsPanel() {
  const t = useTr(L);
  const lang = useLang();
  const tab = useLive((s) => s.friendsTab);
  return (
    <Panel title={t.title} icon="users">
      <Seg
        value={tab}
        onChange={(friendsTab) => useLive.setState({ friendsTab })}
        options={[
          { value: 'friends' as const, label: t.tabFriends },
          { value: 'room' as const, label: t.tabVisits },
          ...PLACE_TABS.map((p) => ({ value: p, label: PLACES[p][lang].name })),
          ...(CLUBS ? [{ value: 'clubs' as const, label: t.tabClubs }] : []),
        ]}
      />
      {tab === 'clubs' && CLUBS ? <ClubsSection /> : tab === 'room' ? <Visits /> : tab === 'cafe' || tab === 'cinema' ? <PlaceTab id={tab} key={tab} /> : <FriendsSection />}
    </Panel>
  );
}

/** Friends and club members who opened this place, one row for each. */
function usePlaces(id: Place): ClubMember[] {
  const friends = useLive((s) => s.friendsOnline);
  const clubs = useLive((s) => s.clubPeople);
  const seen = new Set<string>();
  const out: ClubMember[] = [];
  for (const m of [...Object.values(friends), ...Object.values(clubs).flatMap((c) => Object.values(c))]) {
    if (m.place !== id || !m.room || seen.has(m.room)) continue;
    seen.add(m.room);
    out.push(m);
  }
  return out;
}

/** A meeting place (the cat café, the cinema): go there, see which friends are there, and join them. */
function PlaceTab({ id }: { id: Place }) {
  const t = useTr(L);
  const P = PLACES[id][useLang()];
  const icon = PLACES[id].icon;
  const net = useLive((s) => s.net);
  const place = useLive((s) => s.place);
  const guestHere = useLive((s) => s.guestRoom?.place === id);
  const cafes = usePlaces(id);
  const here = place === id || (net.role === 'guest' && guestHere);
  const visiting = net.role === 'guest' && !guestHere;
  return (
    <>
      <img className="cafe-pic" src={import.meta.env.BASE_URL + `assets/presets/${id}.png`} alt="" width={320} height={160} />
      {here ? (
        <>
          <p className="muted">{place === id ? t.placeHostNote(P) : P.guestNote}</p>
          {place === id ? (
            <Card tone="good">
              <p style={{ marginTop: 0 }}>{P.mine}</p>
              <Btn small icon="sofa" onClick={() => useLive.getState().openPanel('edit')}>
                {t.placeArrange(P)}
              </Btn>
            </Card>
          ) : (
            <p className="muted small">{t.placeGuestRule(P)}</p>
          )}
          <Visits />
        </>
      ) : (
        <>
          <p>{P.lead}</p>
          <Btn kind="primary" icon={icon} block onClick={() => goPlace(id)}>
            {t.placeGo(P)}
          </Btn>
          {visiting && <p className="muted small">{t.placeVisitNote(P)}</p>}
        </>
      )}
      {!here && (
        <Card title={t.placeFriends(P)}>
          <div className="col">
            {cafes.map((m) => (
              <div className="row nowrap club-member" key={m.room}>
                <AvatarPic id={m.avatar} size={40} />
                <span className="grow">
                  <b>{m.nick}</b> <Likes ids={m.interests} />
                </span>
                {net.role === 'guest' && net.code === m.room ? (
                  <span className="muted small">{t.cafeThere}</span>
                ) : (
                  <Btn small kind="primary" icon={icon} onClick={() => visit(m.room)}>
                    {t.cafeJoin}
                  </Btn>
                )}
              </div>
            ))}
            {!cafes.length && <span className="muted small">{t.placeNobody(P)}</span>}
          </div>
        </Card>
      )}
      {!here && (
        <div className="row nowrap small" style={{ alignItems: 'flex-start' }}>
          <Icon name="shield" />
          <span className="grow muted">{t.placeSafe(P)}</span>
        </div>
      )}
    </>
  );
}

/**
 * For the owner of a room: a link to a voice call (everybody in the room gets a button for it) and a Discord
 * webhook to post the invitation with. `link` is the invitation while the room is open, else ''.
 */
function Extras({ link, place }: { link: string; place: Place | null }) {
  const t = useTr(L);
  const lang = useLang();
  const nick = useApp((s) => s.profile.nick);
  const voice = voiceLink(useApp((s) => s.voiceLink));
  const hook = useApp((s) => s.discordHook);
  const [v, setV] = useState('');
  const [h, setH] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useLive.getState().showToast;
  const newMeet = async () => {
    const url = await createMeet();
    if (url && setVoice(url)) toast(t.voiceSaved('Google Meet'));
    else toast(t.meetFailed);
  };
  const post = async () => {
    setBusy(true);
    const how = await postToDiscord(hook, place ? t.invitePlace(PLACES[place][lang], nick, link) : t.inviteRoom(nick, link));
    setBusy(false);
    toast(how === 'ok' ? t.hookOk : how === 'sent' ? t.hookMaybe : t.hookFailed);
  };
  return (
    <Card title={VOICE_LINK ? t.extras : t.hookLabel}>
      <div className="col">
        {VOICE_LINK && (
          <>
        <b className="small">{t.voiceLabel}</b>
        {voice ? (
          <div className="row" id="voice-set">
            <span className="grow small" style={{ overflowWrap: 'anywhere' }}>
              <Icon name="headphone" /> {voice.name} · {voice.url.replace(/^https:\/\//, '')}
            </span>
            <a className="nes-btn is-small" href={voice.url} target="_blank" rel="noopener noreferrer">
              {t.voiceOpen}
            </a>
            <Btn
              small
              onClick={() => {
                setVoice('');
                toast(t.voiceRemoved);
              }}
            >
              {t.remove2}
            </Btn>
          </div>
        ) : (
          <form
            className="row nowrap"
            onSubmit={(e) => {
              e.preventDefault();
              if (!setVoice(v)) return toast(t.voiceBad);
              toast(t.voiceSaved(voiceLink(v)?.name ?? ''));
              setV('');
            }}
          >
            <input id="voice-link" className="nes-input grow" value={v} placeholder="https://discord.gg/…" aria-label={t.voiceLabel} autoComplete="off" onChange={(e) => setV(e.target.value)} />
            <Btn type="submit" disabled={!v.trim()}>
              {t.voiceSave}
            </Btn>
          </form>
        )}
        {!voice && googleReady() && (
          <Btn small icon="video" className="meet-new" onClick={() => void newMeet()}>
            {t.meetNew}
          </Btn>
        )}
        <span className="muted small">{t.voiceHint}</span>

        <b className="small" style={{ marginTop: 6 }}>
          {t.hookLabel}
        </b>
          </>
        )}
        {hook ? (
          <div className="row" id="hook-set">
            <span className="grow small">{t.hookSaved}</span>
            <Btn small kind="primary" icon="send" disabled={!link || busy} onClick={() => void post()}>
              {t.hookSend}
            </Btn>
            <Btn small onClick={() => useApp.getState().setDiscordHook('')}>
              {t.remove2}
            </Btn>
          </div>
        ) : (
          <form
            className="row nowrap"
            onSubmit={(e) => {
              e.preventDefault();
              if (!isDiscordHook(h)) return toast(t.hookBad);
              useApp.getState().setDiscordHook(h.trim());
              setH('');
            }}
          >
            <input id="discord-hook" className="nes-input grow" value={h} placeholder="https://discord.com/api/webhooks/…" aria-label={t.hookLabel} autoComplete="off" onChange={(e) => setH(e.target.value)} />
            <Btn type="submit" disabled={!h.trim()}>
              {t.voiceSave}
            </Btn>
          </form>
        )}
        <span className="muted small">{hook && !link ? t.hookNeedsOpen : t.hookHint}</span>
      </div>
    </Card>
  );
}

function Visits() {
  const t = useTr(L);
  const net = useLive((s) => s.net);
  const peers = useLive((s) => s.peers);
  const hostId = useLive((s) => s.hostId);
  const me = useApp((s) => s.profile);
  const [code, setCode] = useState('');
  const toast = useLive.getState().showToast;
  const place = useLive((s) => s.place);
  const guestPlace = useLive((s) => s.guestRoom?.place ?? null);
  const where = place ?? (net.role === 'guest' ? guestPlace : null);
  const P = where ? PLACES[where][useLang()] : null;
  const link = net.role === 'host' && net.code ? inviteLink(net.code) : '';
  const ids = Object.keys(peers);

  const copy = async () => {
    if (await copyText(link)) toast(t.copied);
    else (document.getElementById('invite-link') as HTMLInputElement | null)?.select();
  };
  const send = () => void share({ title: 'Затишок', text: (P ? t.invitePlace(P, me.nick, '') : t.inviteRoom(me.nick, '')).trim(), url: link });

  return (
    <>
      {net.status === 'off' && (
        <>
          <p>{t.lead}</p>
          <Btn kind="primary" icon="door" block onClick={openRoom}>
            {t.open}
          </Btn>
          <Card title={t.visitTitle}>
            <p className="muted">{t.visitHint}</p>
            <form
              className="row nowrap"
              onSubmit={(e) => {
                e.preventDefault();
                if (!visit(code)) toast(t.bad);
              }}
            >
              <input className="nes-input grow" value={code} placeholder={t.visitPh} aria-label={t.visitTitle} onChange={(e) => setCode(e.target.value)} />
              <Btn type="submit" disabled={!code.trim()}>
                {t.go}
              </Btn>
            </form>
          </Card>
          <Extras link="" place={null} />
        </>
      )}

      {net.status === 'connecting' && (
        <Card tone="warm">
          <p>{t.connecting}</p>
          <Btn onClick={leaveRoom}>{net.role === 'host' ? t.close : t.leave}</Btn>
        </Card>
      )}

      {net.status === 'open' && (
        <>
          {net.role === 'host' ? (
            <Card title={P ? t.placeLink(P) : t.yourLink} tone="warm">
              <div className="row nowrap">
                <input id="invite-link" className="nes-input grow" readOnly value={link} onFocus={(e) => e.target.select()} />
                <Btn kind="primary" icon="copy" onClick={copy}>
                  {t.copy}
                </Btn>
              </div>
              {canShare() && (
                <Btn icon="share" block className="share-btn" onClick={send}>
                  {t.shareLink}
                </Btn>
              )}
              <p className="muted small" style={{ marginTop: 6 }}>
                {t.linkHint}
              </p>
            </Card>
          ) : (
            <Card tone="warm">
              <b>{P ? t.placeHere(P) : t.visiting}</b>
            </Card>
          )}

          {net.role === 'host' && <Extras link={link} place={where} />}

          <Card title={P ? t.placeWho(P, ids.length + 1) : t.who(ids.length + 1)}>
            <div className="col">
              <div className="row nowrap">
                <AvatarPic id={me.avatar} size={40} />
                <span className="grow">
                  <b>{me.nick}</b> <Likes ids={me.interests} />
                </span>
                <span className="muted small">
                  {t.you}
                  {net.role === 'host' ? ', ' + t.owner : ''}
                </span>
              </div>
              {ids.map((id) => (
                <div className="row nowrap" key={id}>
                  <AvatarPic id={peers[id].avatar} size={40} />
                  <span className="grow">
                    <b>{peers[id].nick}</b> <Likes ids={peers[id].interests} />
                  </span>
                  {id === hostId && (
                    <span className="muted small">
                      <Icon name="star" /> {t.owner}
                    </span>
                  )}
                  {net.role === 'host' && (
                    <Btn small kind="error" onClick={() => kick(id)}>
                      {t.remove}
                    </Btn>
                  )}
                </div>
              ))}
              {!ids.length && <span className="muted">{t.nobody}</span>}
            </div>
          </Card>

          {net.role === 'host' && place && P ? (
            <>
              <div className="row">
                <Btn kind="primary" icon="home" onClick={leavePlace}>
                  {t.cafeHome}
                </Btn>
                <Btn kind="error" icon="logout" className="close-place" onClick={leaveRoom}>
                  {t.closePlace(P)}
                </Btn>
              </div>
              <p className="muted small">
                {ids.length ? t.homeHint + ' ' : ''}
                {t.closeHint}
              </p>
            </>
          ) : net.role === 'host' ? (
            <>
              <div className="row">
                <Btn icon="reload" onClick={newInvite}>
                  {t.fresh}
                </Btn>
                <Btn kind="error" icon="logout" onClick={leaveRoom}>
                  {t.close}
                </Btn>
              </div>
              <p className="muted small">
                {t.freshHint} {t.closeHint}
              </p>
            </>
          ) : (
            <Btn kind="primary" icon="home" block onClick={leaveRoom}>
              {t.leave}
            </Btn>
          )}
        </>
      )}

      <Card title={t.safeTitle} tone="cool">
        {t.safe.map((s) => (
          <div className="row nowrap small" key={s} style={{ alignItems: 'flex-start', marginBottom: 4 }}>
            <Icon name="shield" />
            <span className="grow">{s}</span>
          </div>
        ))}
      </Card>
    </>
  );
}
