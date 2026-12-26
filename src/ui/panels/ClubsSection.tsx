import { useState } from 'react';
import { PLACES } from '../../game/places';
import type { Status } from '../../game/types';
import { pick, useLang, useTr } from '../../i18n';
import { openRoom, refreshSelf, visit } from '../../net';
import { clubLink, CLUBS, newClub, parseClubLink, shareRoomWith } from '../../net/social';
import { INTEREST, INTERESTS, MAX_INTERESTS } from '../../social/interests';
import { MAX_CLUBS, useApp, useLive, type Club } from '../../state/store';
import { AvatarPic, Btn, Card, cx, Icon } from '../kit';
import { copyText } from '../share';
import { GoogleClassesCard } from './GoogleCards';

const L = {
  uk: {
    mine: 'Мої інтереси',
    mineHint: (n: number) => `Обери до ${n}. Їх бачать твої друзі й ті, з ким ви в одній кімнаті.`,
    change: 'Змінити',
    done: 'Готово',
    lead: 'Клуб — це друзі зі спільним інтересом. Тут видно, хто з клубу зараз онлайн, і можна піти до них у гості.',
    none: 'Ти ще не в жодному клубі. Створи свій або встав посилання від друга.',
    online: (n: number) => `Онлайн: ${n}`,
    nobody: 'Зараз нікого з клубу немає онлайн.',
    visit: 'У гості',
    joinCafe: 'Приєднатися',
    there: 'ти тут',
    share: 'Покликати клуб до себе',
    unshare: 'Більше не кликати',
    shared: 'Клуб бачить, що твоя кімната відчинена, і може зайти.',
    link: 'Посилання на клуб',
    copied: 'Скопійовано! Надішли посилання друзям, яким це теж цікаво.',
    leave: 'Вийти з клубу',
    create: 'Створити клуб',
    interest: 'Про що клуб',
    name: 'Назва (можна не писати)',
    make: 'Створити',
    made: 'Клуб створено! Скопіюй посилання й надішли друзям.',
    join: 'Приєднатися до клубу',
    joinPh: 'посилання на клуб',
    go: 'Приєднатися',
    bad: 'Це не схоже на посилання на клуб. Скопіюй його повністю.',
    already: 'Ти вже в цьому клубі.',
    full: `Можна бути щонайбільше в ${MAX_CLUBS} клубах. Вийди з якогось, щоб приєднатися до нового.`,
    status: { idle: 'вдома', study: 'навчається', rest: 'відпочиває', break: 'на перерві', sleep: 'спить', play: 'грає' } as Record<Status, string>,
    safeTitle: 'Безпека в клубах',
    safe: [
      'Клуби — для тих, кого ти знаєш: однокласників і друзів. Не викладай посилання у відкриті групи.',
      'У клубі видно тільки нікнейм, персонажа, інтереси й те, що ти зараз робиш. Ні імені, ні контактів.',
      'Твою кімнату клуб бачить, лише коли ти його покличеш. Зачинити кімнату можна будь-коли.',
      'Якщо хтось поводиться погано — попроси вийти, вийди з клубу й розкажи дорослому, якому довіряєш.',
    ],
  },
  en: {
    mine: 'My interests',
    mineHint: (n: number) => `Pick up to ${n}. Your friends and the people in the same room see them.`,
    change: 'Change',
    done: 'Done',
    lead: 'A club is friends who share an interest. Here you see who from the club is online, and you can visit them.',
    none: 'You are not in any club yet. Start one, or paste a link from a friend.',
    online: (n: number) => `Online: ${n}`,
    nobody: 'Nobody from the club is online right now.',
    visit: 'Visit',
    joinCafe: 'Join',
    there: 'you are here',
    share: 'Invite the club over',
    unshare: 'Stop inviting',
    shared: 'The club can see your room is open and can come in.',
    link: 'Club link',
    copied: 'Copied! Send the link to friends who like this too.',
    leave: 'Leave the club',
    create: 'Start a club',
    interest: 'What it is about',
    name: 'Name (optional)',
    make: 'Start',
    made: 'Club started! Copy the link and send it to friends.',
    join: 'Join a club',
    joinPh: 'club link',
    go: 'Join',
    bad: 'That does not look like a club link. Copy the whole link.',
    already: 'You are already in this club.',
    full: `You can be in at most ${MAX_CLUBS} clubs. Leave one to join a new one.`,
    status: { idle: 'at home', study: 'studying', rest: 'resting', break: 'on a break', sleep: 'asleep', play: 'playing' } as Record<Status, string>,
    safeTitle: 'Staying safe in clubs',
    safe: [
      'Clubs are for people you know: classmates and friends. Do not post the link in open groups.',
      'A club only shows your nickname, character, interests and what you are doing. No name, no contacts.',
      'The club sees your room only after you invite it. You can close your room at any time.',
      'If someone behaves badly, ask them to leave, leave the club and tell an adult you trust.',
    ],
  },
};

/** What someone is doing, in a couple of words. */
export const statusText = (s: Status, lang: 'uk' | 'en') => L[lang].status[s];

/** A few small emoji of what someone likes; the ones shared with me are marked. */
export function InterestDots({ ids, mine }: { ids: string[]; mine?: string[] }) {
  const lang = useLang();
  if (!ids.length) return null;
  return (
    <div className="small" aria-label={ids.map((i) => pick(INTEREST[i].name, lang)).join(', ')}>
      {ids.map((i) => (
        <span key={i} className={cx('interest-dot', mine?.includes(i) && 'is-shared')} title={pick(INTEREST[i].name, lang)}>
          {INTEREST[i].emoji}
        </span>
      ))}
    </div>
  );
}

/** The name a club is shown by: its own, or else the name of its interest. */
export function clubTitle(c: Club, lang: 'uk' | 'en'): string {
  const i = INTEREST[c.interest];
  return `${i?.emoji ?? '⭐'} ${c.name || (i ? pick(i.name, lang) : '')}`;
}

/** Join a club from its link; says how it went. */
export function joinClubLink(input: string, lang: 'uk' | 'en'): boolean {
  // clubs are not in this release: an old club link does nothing
  if (!CLUBS) return false;
  const t = L[lang];
  const toast = useLive.getState().showToast;
  const c = parseClubLink(input);
  if (!c) {
    toast(t.bad);
    return false;
  }
  const app = useApp.getState();
  if (app.clubs.some((x) => x.code === c.code)) toast(t.already);
  else if (!app.addClub(c)) {
    toast(t.full);
    return false;
  } else toast((lang === 'uk' ? 'Ти в клубі ' : 'You joined ') + clubTitle(c, lang) + ' 🙂');
  useLive.setState({ panel: 'friends', friendsTab: 'clubs' });
  return true;
}

export function Interests() {
  const t = useTr(L);
  const lang = useLang();
  const mine = useApp((s) => s.profile.interests) ?? [];
  // with some chosen, only those show until "change" is pressed
  const [editing, setEditing] = useState(mine.length === 0);
  const toggle = (id: string) => {
    const next = mine.includes(id) ? mine.filter((x) => x !== id) : mine.length < MAX_INTERESTS ? [...mine, id] : mine;
    useApp.getState().setProfile({ interests: next });
    refreshSelf();
  };
  const shown = editing ? INTERESTS : INTERESTS.filter((i) => mine.includes(i.id));
  return (
    <Card title={t.mine}>
      {editing && <p className="muted small">{t.mineHint(MAX_INTERESTS)}</p>}
      <div className="interest-grid">
        {shown.map((i) => {
          const on = mine.includes(i.id);
          return (
            <button type="button" key={i.id} className={cx('interest', on && 'on')} aria-pressed={on} disabled={!editing || (!on && mine.length >= MAX_INTERESTS)} onClick={() => toggle(i.id)}>
              <span aria-hidden>{i.emoji}</span> {pick(i.name, lang)}
            </button>
          );
        })}
        <Btn small onClick={() => setEditing(!editing)}>
          {editing ? t.done : t.change}
        </Btn>
      </div>
    </Card>
  );
}

function ClubCard({ club }: { club: Club }) {
  const t = useTr(L);
  const lang = useLang();
  const people = useLive((s) => s.clubPeople[club.code]) ?? {};
  const shared = useLive((s) => s.clubShared.includes(club.code));
  const net = useLive((s) => s.net);
  const mine = useApp((s) => s.profile.interests) ?? [];
  const ids = Object.keys(people);
  const toast = useLive.getState().showToast;
  const roomOpen = net.role === 'host' && net.status !== 'off';

  const copy = async () => {
    if (await copyText(clubLink(club))) toast(t.copied);
    else window.prompt(t.link, clubLink(club));
  };
  const invite = () => {
    if (!roomOpen) openRoom();
    shareRoomWith(club.code, true);
  };

  return (
    <Card title={clubTitle(club, lang)}>
      <div className="col">
        <span className="muted small">{ids.length ? t.online(ids.length) : t.nobody}</span>
        {ids.map((id) => {
          const m = people[id];
          const here = net.role === 'guest' && net.code === m.room;
          return (
            <div className="row nowrap club-member" key={id}>
              <AvatarPic id={m.avatar} size={40} />
              <div className="grow">
                <b>{m.nick}</b>{' '}
                <span className="muted small">
                  · {t.status[m.status]}
                  {m.room && m.place ? ` · ${PLACES[m.place][lang].at} ${PLACES[m.place][lang].emoji}` : ''}
                </span>
                <InterestDots ids={m.interests} mine={mine} />
              </div>
              {m.room &&
                (here ? (
                  <span className="muted small">{t.there}</span>
                ) : (
                  <Btn small kind="primary" icon={m.place ? PLACES[m.place].icon : 'door'} onClick={() => visit(m.room)}>
                    {m.place ? t.joinCafe : t.visit}
                  </Btn>
                ))}
            </div>
          );
        })}
        {shared && roomOpen ? (
          <div className="row nowrap small">
            <Icon name="door" />
            <span className="grow">{t.shared}</span>
            <Btn small onClick={() => shareRoomWith(club.code, false)}>
              {t.unshare}
            </Btn>
          </div>
        ) : (
          net.role !== 'guest' && (
            <Btn small icon="door" onClick={invite}>
              {t.share}
            </Btn>
          )
        )}
        <div className="row">
          <Btn small icon="copy" onClick={copy}>
            {t.link}
          </Btn>
          <Btn small kind="error" icon="logout" onClick={() => useApp.getState().removeClub(club.code)}>
            {t.leave}
          </Btn>
        </div>
      </div>
    </Card>
  );
}

export function ClubsSection() {
  const t = useTr(L);
  const lang = useLang();
  const clubs = useApp((s) => s.clubs);
  const mine = useApp((s) => s.profile.interests) ?? [];
  const [interest, setInterest] = useState(mine[0] ?? INTERESTS[0].id);
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const toast = useLive.getState().showToast;

  const create = () => {
    const c = newClub(interest, name);
    if (!useApp.getState().addClub(c)) return toast(t.full);
    setName('');
    toast(t.made);
  };

  return (
    <>
      <p>{t.lead}</p>
      {clubs.length ? clubs.map((c) => <ClubCard key={c.code} club={c} />) : <p className="muted">{t.none}</p>}
      <Interests />
      <GoogleClassesCard />
      <Card title={t.create}>
        <label className="label" htmlFor="club-interest">
          {t.interest}
        </label>
        <select id="club-interest" className="club-select" value={interest} onChange={(e) => setInterest(e.target.value)}>
          {INTERESTS.map((i) => (
            <option key={i.id} value={i.id}>
              {i.emoji} {pick(i.name, lang)}
            </option>
          ))}
        </select>
        <form
          className="row nowrap"
          style={{ marginTop: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <input className="nes-input grow" value={name} maxLength={32} placeholder={t.name} aria-label={t.name} onChange={(e) => setName(e.target.value)} />
          <Btn type="submit" kind="primary">
            {t.make}
          </Btn>
        </form>
      </Card>
      <Card title={t.join}>
        <form
          className="row nowrap"
          onSubmit={(e) => {
            e.preventDefault();
            if (joinClubLink(link, lang)) setLink('');
          }}
        >
          <input className="nes-input grow" value={link} placeholder={t.joinPh} aria-label={t.join} onChange={(e) => setLink(e.target.value)} />
          <Btn type="submit" disabled={!link.trim()}>
            {t.go}
          </Btn>
        </form>
      </Card>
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
