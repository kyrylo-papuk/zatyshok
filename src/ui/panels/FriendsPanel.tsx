import { useState } from 'react';
import { pick, useLang, useTr } from '../../i18n';
import { goCafe, inviteLink, kick, leaveCafe, leaveRoom, newInvite, openRoom, setVoice, visit } from '../../net';
import { isDiscordHook, postToDiscord, voiceLink, VOICE_NAMES } from '../../net/links';
import { MAX_PEOPLE } from '../../net/trystero';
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
    tabCafe: 'Котокафе',
    cafeLead:
      'Котокафе — місце поза домом, де можна побути з друзями: какао й чай, великий стіл, щоб учитися разом, книжковий куточок і четверо котиків. Котокафе відчиняється для друзів так само, як твоя кімната.',
    cafeGo: 'Піти в котокафе',
    cafeVisitNote: 'Зараз ти в гостях: щоб піти в котокафе, спершу повернешся додому.',
    cafeHere: 'Ти в котокафе 🐈',
    cafeHostNote: 'Друзі бачать, що ти в котокафе, і можуть приєднатися. Ще можна надіслати їм посилання.',
    cafeGuestNote: 'Тут можна вчитися за спільним столом, читати чи просто погладити котиків.',
    cafeHome: 'Додому',
    cafeArrange: 'Облаштувати котокафе',
    cafeArrangeNote: 'Це твоє котокафе: столи, стільці й усе інше тут переставляєш тільки ти.',
    cafeGuestRule: 'Меблі тут переставляє тільки той, хто відкрив котокафе.',
    extras: 'Голос і Discord',
    voiceLabel: 'Посилання на голосовий чат',
    voiceHint: `Підійде ${VOICE_NAMES.join(', ')}. Усі, хто в кімнаті чи котокафе, побачать кнопку «Голос».`,
    voiceSave: 'Зберегти',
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
    hookNeedsOpen: 'Запрошення можна надіслати, коли кімнату чи котокафе відкрито.',
    hookOk: 'Запрошення надіслано в Discord.',
    hookMaybe: 'Запрошення відправлено, але Discord не відповів. Перевір канал.',
    hookFailed: 'Не вдалося надіслати в Discord. Перевір вебхук.',
    inviteRoom: (n: string, link: string) => `${n} кличе до своєї кімнати в «Затишку» — повчимося разом? ${link}`,
    inviteCafe: (n: string, link: string) => `${n} кличе в котокафе в «Затишку» ☕ ${link}`,
    cafeFriends: 'Друзі в котокафе',
    cafeNobody: 'Зараз нікого з друзів у котокафе немає. Відчини його — друзі побачать це й зможуть прийти.',
    cafeJoin: 'Приєднатися',
    cafeThere: 'ти тут',
    cafeSafe: 'Котокафе бачать тільки твої друзі, клуби, які ти покличеш, і ті, кому ти надішлеш посилання, — так само, як твою кімнату.',
    cafeLink: 'Запрошення в котокафе',
    cafeWho: (n: number) => `Зараз у котокафе: ${n} з ${MAX_PEOPLE}`,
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
      'Зайти можуть тільки друзі, ті, хто має посилання, і клуби, які господар сам покликав, — загального списку кімнат немає.',
      'У чаті можна писати що завгодно й надсилати файли. Файл відкривай, тільки якщо знаєш, що це і від кого.',
      'Хочеш, щоб посилання, телефони й лайка ховалися? Увімкни «Безпечний чат» у налаштуваннях.',
      'Листування й файли ніде не зберігаються й зникають, щойно кімнату зачинено.',
      'Якщо хтось поводиться погано — попроси його вийти й розкажи дорослому, якому довіряєш.',
    ],
    safeTitle: 'Безпека',
  },
  en: {
    title: 'Friends',
    tabFriends: 'Friends',
    tabVisits: 'Room',
    tabClubs: 'Clubs',
    tabCafe: 'Cat café',
    cafeLead:
      'The cat café is a place outside home to spend time with friends: cocoa and tea, a big table to study together, a book corner and four cats. It opens for friends the same way your room does.',
    cafeGo: 'Go to the cat café',
    cafeVisitNote: 'You are visiting someone now: going to the café takes you home first.',
    cafeHere: 'You are in the cat café 🐈',
    cafeHostNote: 'Friends see that you are in the café and can join. You can also send them the link.',
    cafeGuestNote: 'Study at the big table, read, or just stroke the cats.',
    cafeHome: 'Go home',
    cafeArrange: 'Arrange the café',
    cafeArrangeNote: 'This is your café: only you move the tables, chairs and everything else here.',
    cafeGuestRule: 'Only the one who opened the café moves the furniture here.',
    extras: 'Voice & Discord',
    voiceLabel: 'Link to a voice chat',
    voiceHint: `${VOICE_NAMES.join(', ')} will do. Everybody in the room or café gets a “Voice” button.`,
    voiceSave: 'Save',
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
    hookNeedsOpen: 'The invitation can be sent while the room or the café is open.',
    hookOk: 'The invitation was posted to Discord.',
    hookMaybe: 'The invitation was sent, but Discord did not answer. Check the channel.',
    hookFailed: 'Could not post to Discord. Check the webhook.',
    inviteRoom: (n: string, link: string) => `${n} invites you to their room in Zatyshok — shall we study together? ${link}`,
    inviteCafe: (n: string, link: string) => `${n} invites you to the cat café in Zatyshok ☕ ${link}`,
    cafeFriends: 'Friends in the café',
    cafeNobody: 'None of your friends are in the café right now. Open it and friends will see and can come.',
    cafeJoin: 'Join',
    cafeThere: 'you are here',
    cafeSafe: 'Only your friends, clubs you invite and people you send the link to can see the café, just like your room.',
    cafeLink: 'Café invite',
    cafeWho: (n: number) => `In the café now: ${n} of ${MAX_PEOPLE}`,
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
      'Only friends, people with the link and clubs the owner invited can come in — there is no public list of rooms.',
      'You can write anything in the chat and send files. Open a file only if you know what it is and who sent it.',
      'Want links, phone numbers and swear words hidden? Switch on “Safe chat” in the settings.',
      'Messages and files are not stored anywhere and vanish once the room is closed.',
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

export function FriendsPanel() {
  const t = useTr(L);
  const tab = useLive((s) => s.friendsTab);
  return (
    <Panel title={t.title} icon="users">
      <Seg
        value={tab}
        onChange={(friendsTab) => useLive.setState({ friendsTab })}
        options={[
          { value: 'friends' as const, label: t.tabFriends },
          { value: 'room' as const, label: t.tabVisits },
          { value: 'cafe' as const, label: t.tabCafe },
          { value: 'clubs' as const, label: t.tabClubs },
        ]}
      />
      {tab === 'clubs' ? <ClubsSection /> : tab === 'room' ? <Visits /> : tab === 'cafe' ? <Cafe /> : <FriendsSection />}
    </Panel>
  );
}

/** Friends and club members who opened the café, one row per café. */
function useCafes(): ClubMember[] {
  const friends = useLive((s) => s.friendsOnline);
  const clubs = useLive((s) => s.clubPeople);
  const seen = new Set<string>();
  const out: ClubMember[] = [];
  for (const m of [...Object.values(friends), ...Object.values(clubs).flatMap((c) => Object.values(c))]) {
    if (m.place !== 'cafe' || !m.room || seen.has(m.room)) continue;
    seen.add(m.room);
    out.push(m);
  }
  return out;
}

/** The cat café: go there, see which friends are there, and join them. */
function Cafe() {
  const t = useTr(L);
  const net = useLive((s) => s.net);
  const place = useLive((s) => s.place);
  const guestCafe = useLive((s) => s.guestRoom?.place === 'cafe');
  const cafes = useCafes();
  const here = place === 'cafe' || (net.role === 'guest' && guestCafe);
  const visiting = net.role === 'guest' && !guestCafe;
  return (
    <>
      <img className="cafe-pic" src={import.meta.env.BASE_URL + 'assets/presets/cafe.png'} alt="" width={320} height={160} />
      {here ? (
        <>
          <p className="muted">{place === 'cafe' ? t.cafeHostNote : t.cafeGuestNote}</p>
          {place === 'cafe' ? (
            <Card tone="good">
              <p style={{ marginTop: 0 }}>{t.cafeArrangeNote}</p>
              <Btn small icon="sofa" onClick={() => useLive.getState().openPanel('edit')}>
                {t.cafeArrange}
              </Btn>
            </Card>
          ) : (
            <p className="muted small">{t.cafeGuestRule}</p>
          )}
          <Visits />
        </>
      ) : (
        <>
          <p>{t.cafeLead}</p>
          <Btn kind="primary" icon="coffee" block onClick={goCafe}>
            {t.cafeGo}
          </Btn>
          {visiting && <p className="muted small">{t.cafeVisitNote}</p>}
        </>
      )}
      {!here && (
        <Card title={t.cafeFriends}>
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
                  <Btn small kind="primary" icon="coffee" onClick={() => visit(m.room)}>
                    {t.cafeJoin}
                  </Btn>
                )}
              </div>
            ))}
            {!cafes.length && <span className="muted small">{t.cafeNobody}</span>}
          </div>
        </Card>
      )}
      {!here && (
        <div className="row nowrap small" style={{ alignItems: 'flex-start' }}>
          <Icon name="shield" />
          <span className="grow muted">{t.cafeSafe}</span>
        </div>
      )}
    </>
  );
}

/**
 * For the owner of a room: a link to a voice call (everybody in the room gets a button for it) and a Discord
 * webhook to post the invitation with. `link` is the invitation while the room is open, else ''.
 */
function Extras({ link, cafe }: { link: string; cafe: boolean }) {
  const t = useTr(L);
  const nick = useApp((s) => s.profile.nick);
  const voice = voiceLink(useApp((s) => s.voiceLink));
  const hook = useApp((s) => s.discordHook);
  const [v, setV] = useState('');
  const [h, setH] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useLive.getState().showToast;
  const post = async () => {
    setBusy(true);
    const how = await postToDiscord(hook, (cafe ? t.inviteCafe : t.inviteRoom)(nick, link));
    setBusy(false);
    toast(how === 'ok' ? t.hookOk : how === 'sent' ? t.hookMaybe : t.hookFailed);
  };
  return (
    <Card title={t.extras}>
      <div className="col">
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
        <span className="muted small">{t.voiceHint}</span>

        <b className="small" style={{ marginTop: 6 }}>
          {t.hookLabel}
        </b>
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
  const guestCafe = useLive((s) => s.guestRoom?.place === 'cafe');
  const cafe = place === 'cafe' || (net.role === 'guest' && guestCafe);
  const link = net.role === 'host' && net.code ? inviteLink(net.code) : '';
  const ids = Object.keys(peers);

  const copy = async () => {
    if (await copyText(link)) toast(t.copied);
    else (document.getElementById('invite-link') as HTMLInputElement | null)?.select();
  };
  const send = () => void share({ title: 'Затишок', text: (cafe ? t.inviteCafe : t.inviteRoom)(me.nick, '').trim(), url: link });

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
          <Extras link="" cafe={false} />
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
            <Card title={cafe ? t.cafeLink : t.yourLink} tone="warm">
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
              <b>{cafe ? t.cafeHere : t.visiting}</b>
            </Card>
          )}

          {net.role === 'host' && <Extras link={link} cafe={!!cafe} />}

          <Card title={cafe ? t.cafeWho(ids.length + 1) : t.who(ids.length + 1)}>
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

          {net.role === 'host' && place === 'cafe' ? (
            <Btn kind="primary" icon="home" block onClick={leaveCafe}>
              {t.cafeHome}
            </Btn>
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
              <p className="muted small">{t.freshHint}</p>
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
