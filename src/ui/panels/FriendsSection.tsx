import { useState } from 'react';
import { PLACES } from '../../game/places';
import { useLang, useTr } from '../../i18n';
import { newInvite, openRoom, visit } from '../../net';
import { CLUBS, friendLink, GIFT_KINDS, newFriendInvite, parseFriendLink, sendGift } from '../../net/social';
import { configured as googleReady } from '../../google';
import { dayKey, MAX_FRIENDS, MAX_PENDING, useApp, useLive, type Friend, type GiftKind } from '../../state/store';
import { AvatarPic, Btn, Card, cx, Icon } from '../kit';
import { canShare, copyText as copy, share } from '../share';
import { InterestDots, Interests, statusText } from './ClubsSection';
import { GoogleClassesCard } from './GoogleCards';

const L = {
  uk: {
    lead: 'Друзі — це ті, з ким ви обмінялися посиланням. Тут видно, чим друзі зараз зайняті, а коли чиясь кімната відчинена, до неї можна піти в гості.',
    inviteTitle: 'Запросити друга',
    inviteHint: 'Створи посилання й надішли його одній людині, яку знаєш. Воно спрацює один раз.',
    make: 'Створити посилання',
    copy: 'Скопіювати',
    shareLink: 'Надіслати в месенджер',
    shareText: 'Додай мене в друзі в «Затишку» 🙂',
    copied: 'Скопійовано! Надішли посилання другові.',
    tooMany: `Уже ${MAX_PENDING} запрошень чекають. Скасуй якесь, щоб створити нове.`,
    fullList: `У списку вже ${MAX_FRIENDS} друзів і запрошень.`,
    list: (n: number) => `Мої друзі: ${n}`,
    none: 'Поки що друзів немає. Створи посилання або встав те, що надіслали тобі.',
    offline: 'не в мережі',
    visit: 'У гості',
    join: 'Приєднатися',
    there: 'ти тут',
    remove: 'Прибрати з друзів',
    gift: 'Надіслати подарунок',
    giftPick: 'Що покласти в подарунок?',
    giftKinds: { hearts: '💛 Сердечка', money: '🪙 Монетки', food: '🍪 Смаколики' },
    giftSent: (n: string) => `Подарунок для ${n} уже в дорозі 🎁`,
    giftToday: (n: string) => `Сьогодні подарунок для ${n} уже надіслано. Завтра можна ще один 🙂`,
    giftOffline: (n: string) => `${n} зараз не в мережі. Подарунок можна надіслати, коли ви обоє онлайн.`,
    removeAsk: (n: string) => `Прибрати «${n}» з друзів?`,
    removeAskOpen: (n: string) =>
      `Прибрати «${n}» з друзів?\n\nТвоя кімната відчиниться наново з новим посиланням, щоб ця людина більше не змогла зайти. Гості, які зараз у тебе, вийдуть, а друзі зможуть зайти знову.`,
    rotated: 'Кімнату відчинено наново з новим посиланням.',
    pending: 'Чекають',
    waiting: 'Запрошення ще ніхто не відкрив',
    waitingThem: 'чекаємо, поки ви обоє будете онлайн',
    cancel: 'Скасувати',
    roomOpen: 'Твоя кімната відчинена — друзі бачать це й можуть зайти.',
    placeOpen: (at: string) => `Ти ${at} — друзі бачать це й можуть приєднатися.`,
    roomClosed: 'Твоя кімната зачинена. Відчини її, і друзі зможуть зайти.',
    open: 'Відчинити кімнату',
    addTitle: 'Мені надіслали посилання',
    addPh: 'посилання в друзі',
    add: 'Додати',
    bad: 'Це не схоже на запрошення в друзі. Скопіюй посилання повністю.',
    own: 'Це твоє власне запрошення — надішли його другові.',
    already: 'Це запрошення вже є у твоєму списку.',
    adding: (n: string) => `Запрошення від «${n}» прийнято. Ви станете друзями, щойно обоє будете онлайн.`,
    safeTitle: 'Безпека з друзями',
    safe: [
      'Додавай у друзі тільки тих, кого знаєш у житті: однокласників, друзів, родичів.',
      'Посилання в друзі спрацьовує один раз. Якщо в списку з’явився хтось незнайомий — прибери цю людину й зроби нове посилання.',
      'Друзі бачать тільки нікнейм, персонажа, інтереси, що ти зараз робиш і чи відчинена твоя кімната.',
      'Якщо хтось поводиться погано — прибери цю людину з друзів і розкажи дорослому, якому довіряєш.',
    ],
  },
  en: {
    lead: 'Friends are people you swapped a link with. Here you see what your friends are doing, and when someone’s room is open you can visit.',
    inviteTitle: 'Invite a friend',
    inviteHint: 'Make a link and send it to one person you know. It works once.',
    make: 'Make a link',
    copy: 'Copy',
    shareLink: 'Send in a messenger',
    shareText: 'Add me as a friend in Zatyshok 🙂',
    copied: 'Copied! Send the link to your friend.',
    tooMany: `${MAX_PENDING} invites are already waiting. Cancel one to make a new one.`,
    fullList: `Your list already has ${MAX_FRIENDS} friends and invites.`,
    list: (n: number) => `My friends: ${n}`,
    none: 'No friends yet. Make a link, or paste one somebody sent you.',
    offline: 'offline',
    visit: 'Visit',
    join: 'Join',
    there: 'you are here',
    remove: 'Remove from friends',
    gift: 'Send a parcel',
    giftPick: 'What goes into the parcel?',
    giftKinds: { hearts: '💛 Hearts', money: '🪙 Coins', food: '🍪 Treats' },
    giftSent: (n: string) => `A parcel for ${n} is on its way 🎁`,
    giftToday: (n: string) => `Today’s parcel for ${n} has already gone. Another one tomorrow 🙂`,
    giftOffline: (n: string) => `${n} is offline now. A parcel can be sent when you are both online.`,
    removeAsk: (n: string) => `Remove “${n}” from your friends?`,
    removeAskOpen: (n: string) =>
      `Remove “${n}” from your friends?\n\nYour room will reopen with a new link so that this person cannot come in. Guests who are with you now will leave, and friends can come back in.`,
    rotated: 'Your room reopened with a new link.',
    pending: 'Waiting',
    waiting: 'Nobody has opened this invite yet',
    waitingThem: 'waiting until you are both online',
    cancel: 'Cancel',
    roomOpen: 'Your room is open — friends can see it and come in.',
    placeOpen: (at: string) => `You are ${at} — friends can see it and join you.`,
    roomClosed: 'Your room is closed. Open it and friends can come in.',
    open: 'Open my room',
    addTitle: 'Somebody sent me a link',
    addPh: 'friend link',
    add: 'Add',
    bad: 'That does not look like a friend invite. Copy the whole link.',
    own: 'This is your own invite — send it to a friend.',
    already: 'This invite is already on your list.',
    adding: (n: string) => `Invite from “${n}” accepted. You become friends as soon as you are both online.`,
    safeTitle: 'Staying safe with friends',
    safe: [
      'Only add people you know in real life: classmates, friends, family.',
      'A friend link works once. If a stranger shows up on your list, remove them and make a new link.',
      'Friends only see your nickname, character, interests, what you are doing and whether your room is open.',
      'If someone behaves badly, remove them from your friends and tell an adult you trust.',
    ],
  },
};

/** Accept a friend invite from its link; says how it went. */
export function joinFriendLink(input: string, lang: 'uk' | 'en'): boolean {
  const t = L[lang];
  const toast = useLive.getState().showToast;
  const f = parseFriendLink(input);
  if (!f) {
    toast(t.bad);
    return false;
  }
  const app = useApp.getState();
  const had = app.friends.find((x) => x.code === f.code);
  let ok = true;
  if (had?.mine) toast(t.own);
  else if (had) toast(t.already);
  else if (!app.addFriend(f)) {
    toast(t.fullList);
    ok = false;
  } else toast(t.adding(f.nick));
  useLive.setState({ panel: 'friends', friendsTab: 'friends' });
  return ok;
}

async function copyText(text: string, done: string, label: string) {
  if (await copy(text)) useLive.getState().showToast(done);
  else window.prompt(label, text);
}

function FriendRow({ f }: { f: Friend }) {
  const t = useTr(L);
  const lang = useLang();
  const on = useLive((s) => s.friendsOnline[f.code]);
  const net = useLive((s) => s.net);
  const mine = useApp((s) => s.profile.interests) ?? [];
  const here = !!on?.room && net.role === 'guest' && net.code === on.room;
  const sentToday = useApp((s) => s.giftDays['s:' + f.code] === dayKey());
  const [picking, setPicking] = useState(false);
  const toast = useLive.getState().showToast;

  // one parcel a day for each friend, and only while the friend is online: there is nowhere to keep it meanwhile
  const gift = () => {
    if (sentToday) toast(t.giftToday(f.nick));
    else if (!on) toast(t.giftOffline(f.nick));
    else setPicking(!picking);
  };
  const give = (kind: GiftKind) => {
    const how = sendGift(f.code, kind);
    toast(how === 'ok' ? t.giftSent(f.nick) : how === 'today' ? t.giftToday(f.nick) : t.giftOffline(f.nick));
    setPicking(false);
  };

  const remove = () => {
    const live = useLive.getState();
    const open = live.net.role === 'host' && live.net.status !== 'off';
    if (!window.confirm(open ? t.removeAskOpen(f.nick) : t.removeAsk(f.nick))) return;
    useApp.getState().removeFriend(f.code);
    // the removed friend may know the current room code: the room gets a new one
    if (open) {
      newInvite();
      live.showToast(t.rotated);
    }
  };

  return (
    <>
    <div className={cx('row nowrap club-member', !on && 'is-away')}>
      <AvatarPic id={f.avatar} size={40} />
      <div className="grow">
        <b>{f.nick}</b>{' '}
        <span className="muted small">
          · {on ? statusText(on.status, lang) : t.offline}
          {on?.room && on.place ? ` · ${PLACES[on.place][lang].at} ${PLACES[on.place][lang].emoji}` : ''}
        </span>
        {on && <InterestDots ids={on.interests} mine={mine} />}
      </div>
      {on?.room &&
        (here ? (
          <span className="muted small">{t.there}</span>
        ) : (
          <Btn small kind="primary" icon={on.place ? PLACES[on.place].icon : 'door'} onClick={() => visit(on.room)}>
            {on.place ? t.join : t.visit}
          </Btn>
        ))}
      <Btn small icon="gift" className={cx('gift-btn', sentToday && 'is-done')} aria-label={t.gift} title={t.gift} aria-expanded={picking} onClick={gift} />
      <Btn small icon="close" aria-label={t.remove} title={t.remove} onClick={remove} />
    </div>
    {picking && (
      <div className="gift-pick" role="group" aria-label={t.giftPick}>
        <span className="small">{t.giftPick}</span>
        {GIFT_KINDS.map((k) => (
          <Btn small key={k} className={'gift-' + k} onClick={() => give(k)}>
            {t.giftKinds[k]}
          </Btn>
        ))}
      </div>
    )}
    </>
  );
}

function PendingRow({ f }: { f: Friend }) {
  const t = useTr(L);
  return (
    <div className="row nowrap club-member">
      <Icon name={f.mine ? 'link' : 'hourglass'} />
      <span className="grow small">{f.mine ? t.waiting : `${f.nick} — ${t.waitingThem}`}</span>
      {f.mine && <Btn small icon="copy" aria-label={t.copy} title={t.copy} onClick={() => copyText(friendLink(f), t.copied, t.inviteTitle)} />}
      <Btn small onClick={() => useApp.getState().removeFriend(f.code)}>
        {t.cancel}
      </Btn>
    </div>
  );
}

export function FriendsSection() {
  const t = useTr(L);
  const lang = useLang();
  const friends = useApp((s) => s.friends);
  const online = useLive((s) => s.friendsOnline);
  const net = useLive((s) => s.net);
  const [fresh, setFresh] = useState<Friend | null>(null);
  const [link, setLink] = useState('');
  const toast = useLive.getState().showToast;

  // the link just made stays on show until somebody opens it
  const shown = fresh && friends.some((f) => f.code === fresh.code && !f.peer) ? fresh : null;
  const confirmed = friends.filter((f) => f.peer);
  const rank = (f: Friend) => (online[f.code]?.room ? 0 : online[f.code] ? 1 : 2);
  confirmed.sort((a, b) => rank(a) - rank(b) || a.nick.localeCompare(b.nick));
  const waiting = friends.filter((f) => !f.peer && f.code !== shown?.code);
  const hosting = net.role === 'host' && net.status !== 'off';
  const place = useLive((s) => s.place);

  const make = () => {
    const pending = friends.filter((f) => f.mine && !f.peer).length;
    const f = newFriendInvite();
    if (!f) return toast(pending >= MAX_PENDING ? t.tooMany : t.fullList);
    setFresh(f);
    void copyText(friendLink(f), t.copied, t.inviteTitle);
  };

  return (
    <>
      <p>{t.lead}</p>

      <Card title={t.list(confirmed.length)}>
        <div className="col">
          {confirmed.length ? confirmed.map((f) => <FriendRow key={f.code} f={f} />) : <span className="muted">{t.none}</span>}
          {net.role !== 'guest' && (
            <div className="row nowrap small" style={{ marginTop: 4 }}>
              <Icon name={place ? PLACES[place].icon : 'door'} />
              <span className="grow">{place ? t.placeOpen(PLACES[place][lang].at) : hosting ? t.roomOpen : t.roomClosed}</span>
              {!hosting && (
                <Btn small kind="primary" onClick={openRoom}>
                  {t.open}
                </Btn>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card title={t.inviteTitle} tone="warm">
        <p className="muted small">{t.inviteHint}</p>
        {shown ? (
          <div className="row nowrap">
            <input id="friend-link" className="nes-input grow" readOnly value={friendLink(shown)} onFocus={(e) => e.target.select()} aria-label={t.inviteTitle} />
            <Btn kind="primary" icon="copy" onClick={() => copyText(friendLink(shown), t.copied, t.inviteTitle)}>
              {t.copy}
            </Btn>
          </div>
        ) : (
          <Btn kind="primary" icon="userPlus" block onClick={make}>
            {t.make}
          </Btn>
        )}
        {shown && canShare() && (
          <Btn icon="share" block className="share-btn" onClick={() => void share({ title: 'Затишок', text: t.shareText, url: friendLink(shown) })}>
            {t.shareLink}
          </Btn>
        )}
        {waiting.length > 0 && (
          <div className="col" style={{ marginTop: 8 }}>
            <span className="muted small">{t.pending}</span>
            {waiting.map((f) => (
              <PendingRow key={f.code} f={f} />
            ))}
          </div>
        )}
      </Card>

      <Card title={t.addTitle}>
        <form
          className="row nowrap"
          onSubmit={(e) => {
            e.preventDefault();
            if (joinFriendLink(link, lang)) setLink('');
          }}
        >
          <input className="nes-input grow" value={link} placeholder={t.addPh} aria-label={t.addTitle} onChange={(e) => setLink(e.target.value)} />
          <Btn type="submit" disabled={!link.trim()}>
            {t.add}
          </Btn>
        </form>
      </Card>

      <Interests />
      {!CLUBS && googleReady() && <GoogleClassesCard />}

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
