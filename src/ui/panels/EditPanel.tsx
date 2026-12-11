import { useState, type CSSProperties } from 'react';
import { ATLAS } from '../../game/atlas';
import { CATALOG, CATALOG_LIST, FLOORS, FUR, FURS, GROUPS, MAX_PET_NAME, MAX_PETS, WALL_STYLES, WALLS, WINDOWS, canTurn, fabricOf, hasFabric, hasSwitch, hasWood, newPet, woodOf, type Group } from '../../game/catalog';
import { player } from '../../audio/player';
import { game } from '../../game/controller';
import { FABRICS, WOODS } from '../../game/palette';
import { PRESET, PRESETS, presetPic, presetRoom } from '../../game/presets';
import { DEFAULT_VIEW, VIEWS, viewFile, viewParts } from '../../game/views';
import { NO_WEATHER, WEATHER_NAME, WEATHERS, weatherOf } from '../../game/weather';
import type { Fur, LightMode, Pet, PlacedItem } from '../../game/types';
import { pick, useLang, useTr } from '../../i18n';
import { cafeLayout, pushLayout, resetCafe, saveRoom } from '../../net';
import { useApp, useLive } from '../../state/store';
import { Btn, Card, cx, ItemPic, Panel, Seg } from '../kit';

const L = {
  uk: {
    title: 'Моя кімната',
    titleCafe: 'Моє котокафе',
    cafeLead: 'Це твоє котокафе. Столи, стільці й усе інше тут переставляєш тільки ти — гості бачать зміни одразу, але самі нічого посунути не можуть.',
    cafeReset: 'Повернути стандартне котокафе',
    cafeResetAsk: 'Прибрати всі зміни й повернути котокафе таким, яким воно було спочатку?',
    cafeResetDone: 'Котокафе знову стандартне.',
    look: 'Стіни й підлога',
    how: 'Тут міняються стіни, підлога й вікно, а в інших вкладках є меблі: обери річ і клацни в кімнаті, куди її поставити. Те, що вже стоїть, можна перетягувати. Натисни на річ — і її можна перефарбувати чи повернути.',
    selected: 'Вибрано',
    turn: 'Повернути',
    remove: 'Прибрати',
    on: 'Увімкнути',
    off: 'Вимкнути',
    placing: 'Клацни в кімнаті, щоб поставити',
    placingNote: 'Зелена рамка — можна ставити, червона — тут не стане.',
    cancel: 'Скасувати',
    wood: 'Дерево',
    colour: 'Колір',
    pot: 'Горщик',
    wall: 'Колір стін',
    pattern: 'Візерунок на стінах',
    floor: 'Підлога',
    frame: 'Рама вікна',
    view: 'Вид з вікна',
    curtains: 'Штори',
    noCurtains: 'Без штор',
    pets: 'Котики',
    petName: 'Ім’я котика',
    petRemove: 'Прибрати котика',
    addPet: 'Додати котика',
    noPets: 'Котиків немає. Додай — вони гуляють кімнатою й люблять, коли їх гладять.',
    petHint: 'Натисни на котика в кімнаті (або на його портрет тут), щоб погладити.',
    stroke: 'Погладити',
    light: 'Світло',
    lights: { auto: 'як надворі', day: 'день', evening: 'вечір', night: 'ніч' } as Record<LightMode, string>,
    lightHint: '«Як надворі» змінює світло за твоїм годинником: уранці світанок, увечері лампи.',
    ready: 'Готові',
    readyLead: 'Обери готову кімнату як основу, а далі змінюй її як захочеш. Котики й погода залишаться твоїми.',
    readyAsk: (n: string) => `Поставити кімнату «${n}» замість твоєї? Твою теперішню кімнату можна буде повернути однією кнопкою.`,
    readyDone: (n: string) => `Тепер у тебе кімната «${n}». Її можна змінювати як завгодно.`,
    undo: 'Повернути попередню кімнату',
    undone: 'Попередню кімнату повернуто.',
    weather: 'Погода за вікном',
    weatherNow: (w: string) => `Зараз за вікном: ${w}.`,
    weatherHint: '«Сама змінюється»: ясно, дощ і сніг чергуються, як надворі (узимку частіше сніг). Друзі в гостях бачать ту саму погоду.',
    noWeather: 'У космосі й під водою погоди немає 🙂',
  },
  en: {
    title: 'My room',
    titleCafe: 'My cat café',
    cafeLead: 'This is your cat café. Only you move the tables, chairs and everything else here — guests see the changes at once but cannot move anything themselves.',
    cafeReset: 'Restore the standard café',
    cafeResetAsk: 'Remove all changes and bring the café back to how it was at first?',
    cafeResetDone: 'The café is standard again.',
    look: 'Walls & floor',
    how: 'Change the walls, floor and window here; the other tabs hold furniture: pick a thing, then click in the room to put it down. Things already in the room can be dragged. Click a thing to repaint or turn it.',
    selected: 'Selected',
    turn: 'Turn',
    remove: 'Remove',
    on: 'Switch on',
    off: 'Switch off',
    placing: 'Click in the room to place it',
    placingNote: 'Green frame: it fits there. Red: it does not.',
    cancel: 'Cancel',
    wood: 'Wood',
    colour: 'Colour',
    pot: 'Pot',
    wall: 'Wall colour',
    pattern: 'Wall pattern',
    floor: 'Floor',
    frame: 'Window frame',
    view: 'View from the window',
    curtains: 'Curtains',
    noCurtains: 'No curtains',
    pets: 'Cats',
    petName: 'Cat’s name',
    petRemove: 'Remove the cat',
    addPet: 'Add a cat',
    noPets: 'No cats. Add one — they stroll around the room and love being stroked.',
    petHint: 'Click a cat in the room (or its picture here) to stroke it.',
    stroke: 'Stroke',
    light: 'Light',
    lights: { auto: 'like outside', day: 'day', evening: 'evening', night: 'night' } as Record<LightMode, string>,
    lightHint: '“Like outside” follows your clock: dawn in the morning, lamps in the evening.',
    ready: 'Ready-made',
    readyLead: 'Pick a ready-made room to start from, then change it any way you like. Your cats and weather stay yours.',
    readyAsk: (n: string) => `Put the “${n}” room in place of yours? You can bring your current room back with one button.`,
    readyDone: (n: string) => `Your room is now “${n}”. Change it any way you like.`,
    undo: 'Bring back my previous room',
    undone: 'Your previous room is back.',
    weather: 'Weather outside',
    weatherNow: (w: string) => `Outside now: ${w}.`,
    weatherHint: '“Changes by itself”: clear skies, rain and snow take turns, as outside (more snow in winter). Friends visiting see the same weather.',
    noWeather: 'There is no weather in space or under water 🙂',
  },
};

/** Three bands of a colour ramp, light on top. */
const bands = (ramp: string[]) => {
  const c = ramp.slice(-3).reverse();
  return `linear-gradient(to bottom, ${c[0]} 0 34%, ${c[1]} 34% 67%, ${c[2]} 67% 100%)`;
};

/** A cat sitting and looking at you: the middle of its coat's frame on the cat sheet in lpc.png. */
function CatPic({ fur }: { fur: Fur }) {
  const s = ATLAS.cat_sheet;
  const [col, band] = FUR[fur].at;
  return (
    <span className="avatar-pic" style={{ width: 40, height: 40 }}>
      <i style={{ backgroundImage: `url(${import.meta.env.BASE_URL}assets/lpc.png)`, backgroundPosition: `-${s.x + col * 32 + 6}px -${s.y + (band + 4) * 32 + 8}px`, width: 20, height: 20, transform: 'scale(2)' }} />
    </span>
  );
}

function PetsCard() {
  const t = useTr(L);
  const lang = useLang();
  const room = useEditRoom();
  const pets = room.pets ?? [];
  const save = (next: Pet[]) => saveRoom({ ...room, pets: next });
  const change = (id: string, patch: Partial<Pet>) => save(pets.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  return (
    <Card title={t.pets}>
      <div className="col">
        {pets.map((p) => (
          <div className="col tight pet-row" key={p.id}>
            <div className="row nowrap">
              <button type="button" className="pet-pic" title={t.stroke} aria-label={t.stroke} onClick={() => game.engine?.petCat(p.id)}>
                <CatPic fur={p.fur} />
              </button>
              <input className="nes-input grow" value={p.name} maxLength={MAX_PET_NAME} placeholder={pick(FUR[p.fur].pet, lang)} aria-label={t.petName} onChange={(e) => change(p.id, { name: e.target.value })} />
              <Btn small icon="close" aria-label={t.petRemove} title={t.petRemove} onClick={() => save(pets.filter((x) => x.id !== p.id))} />
            </div>
            <div className="row tight">
              {FURS.map((f) => (
                <Swatch key={f.id} small on={p.fur === f.id} label={pick(f.name, lang)} look={{ background: f.c }} onClick={() => change(p.id, { fur: f.id })} />
              ))}
            </div>
          </div>
        ))}
        {!pets.length && <span className="muted small">{t.noPets}</span>}
        {pets.length < MAX_PETS && (
          <Btn small icon="plus" onClick={() => save([...pets, newPet(pets)])}>
            {t.addPet}
          </Btn>
        )}
        {pets.length > 0 && <span className="muted small">{t.petHint}</span>}
      </div>
    </Card>
  );
}

function Swatch({ on, label, look, small, onClick }: { on: boolean; label: string; look: CSSProperties; small?: boolean; onClick(): void }) {
  return <button type="button" className={cx('swatch', small && 'is-small', on && 'on')} title={label} aria-label={label} aria-pressed={on} style={look} onClick={onClick} />;
}

type Tab = Group | 'look' | 'ready';

/** The room being arranged: the own room at home, the own café while there. */
function useEditRoom() {
  const inCafe = useLive((s) => s.place === 'cafe');
  const own = useApp((s) => s.room);
  const cafe = useApp((s) => s.cafe);
  return inCafe ? (cafe ?? cafeLayout()) : own;
}

/** Ready-made rooms: a picture of each, and a way back to the room there was before. */
function ReadyRooms() {
  const t = useTr(L);
  const lang = useLang();
  const prev = useApp((s) => !!s.prevRoom);
  const choose = (id: string) => {
    const p = PRESET[id];
    if (!p || !window.confirm(t.readyAsk(pick(p.name, lang)))) return;
    const app = useApp.getState();
    app.replaceRoom(presetRoom(id, app.room));
    pushLayout(useApp.getState().room);
    useLive.getState().showToast(t.readyDone(pick(p.name, lang)));
  };
  const undo = () => {
    useApp.getState().undoReplace();
    pushLayout(useApp.getState().room);
    useLive.getState().showToast(t.undone);
  };
  return (
    <>
      <p className="muted">{t.readyLead}</p>
      {prev && (
        <Btn small icon="reload" onClick={undo}>
          {t.undo}
        </Btn>
      )}
      <div className="preset-grid">
        {PRESETS.map((p) => (
          <button type="button" key={p.id} className="tile preset-tile" onClick={() => choose(p.id)}>
            <img src={import.meta.env.BASE_URL + presetPic(p.id)} alt="" width={320} height={160} loading="lazy" />
            <b>{pick(p.name, lang)}</b>
            <span className="muted small">{pick(p.who, lang)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** The weather outside the window: fixed, or changing by itself. */
function WeatherCard() {
  const t = useTr(L);
  const lang = useLang();
  const room = useEditRoom();
  const mode = room.weather ?? 'auto';
  const view = room.view ?? DEFAULT_VIEW;
  const now = weatherOf(mode, view, Date.now(), player.state.ambient.rain > 0);
  return (
    <Card title={t.weather}>
      <Seg value={mode} onChange={(weather) => saveRoom({ ...room, weather })} options={WEATHERS.map((w) => ({ value: w.id, label: `${w.icon} ${pick(w.name, lang)}` }))} />
      <p className="muted small" style={{ marginTop: 8 }}>
        {NO_WEATHER.has(view) ? t.noWeather : mode === 'auto' ? `${t.weatherNow(pick(WEATHER_NAME[now], lang))} ${t.weatherHint}` : t.weatherHint}
      </p>
    </Card>
  );
}

export function EditPanel() {
  const t = useTr(L);
  const lang = useLang();
  const [tab, setTab] = useState<Tab>('look');
  const room = useEditRoom();
  const lightMode = useApp((s) => s.lightMode);
  const selectedId = useLive((s) => s.selectedItem);
  const placing = useLive((s) => s.placing);
  const inCafe = useLive((s) => s.place === 'cafe');
  const sel = room.items.find((i) => i.id === selectedId);
  const selDef = sel ? CATALOG[sel.kind] : undefined;

  const place = (kind: string | null) => {
    game.engine?.startPlacing(kind);
    useLive.setState({ placing: kind });
  };
  const setItem = (id: string, patch: Partial<PlacedItem>) => saveRoom({ ...room, items: room.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

  let top;
  if (placing && CATALOG[placing]) {
    top = (
      <Card tone="warm">
        <div className="row nowrap">
          <ItemPic kind={placing} box={48} />
          <div className="grow">
            <b>{pick(CATALOG[placing].name, lang)}</b>
            <div className="muted">{t.placing}</div>
            <div className="muted small">{t.placingNote}</div>
          </div>
          <Btn small onClick={() => place(null)}>
            {t.cancel}
          </Btn>
        </div>
      </Card>
    );
  } else if (sel && selDef) {
    const on = sel.on ?? !!selDef.light;
    const potOnly = !!ATLAS[selDef.views[0]]?.pot && !ATLAS[selDef.views[0]]?.fabric;
    const fabric = fabricOf(selDef, sel);
    const wood = woodOf(selDef, sel);
    top = (
      <Card tone="warm">
        <div className="row nowrap" style={{ marginBottom: 6 }}>
          <ItemPic kind={sel.kind} item={sel} box={56} />
          <div className="grow">
            <span className="label">{t.selected}</span>
            <b>{pick(selDef.name, lang)}</b>
          </div>
        </div>
        <div className="row">
          {canTurn(selDef) && (
            <Btn small icon="redo" onClick={() => game.engine?.rotateSelection()}>
              {t.turn}
            </Btn>
          )}
          {hasSwitch(selDef) && (
            <Btn small icon="lightbulb" onClick={() => setItem(sel.id, { on: !on })}>
              {on ? t.off : t.on}
            </Btn>
          )}
          <Btn small kind="error" icon="trash" onClick={() => game.engine?.removeSelection()}>
            {t.remove}
          </Btn>
        </div>
        {hasWood(selDef) && (
          <div className="paint-row">
            <span className="label">{t.wood}</span>
            <div className="row tight">
              {WOODS.map((w) => (
                <Swatch key={w.id} small on={wood === w.id} label={pick(w.name, lang)} look={{ background: bands(w.ramp) }} onClick={() => setItem(sel.id, { wood: w.id })} />
              ))}
            </div>
          </div>
        )}
        {hasFabric(selDef) && (
          <div className="paint-row">
            <span className="label">{potOnly ? t.pot : t.colour}</span>
            <div className="row tight">
              {FABRICS.map((f) => (
                <Swatch key={f.id} small on={fabric === f.id} label={pick(f.name, lang)} look={{ background: bands(f.ramp) }} onClick={() => setItem(sel.id, { fabric: f.id })} />
              ))}
            </div>
          </div>
        )}
      </Card>
    );
  } else top = <p className="muted">{t.how}</p>;

  return (
    <Panel title={inCafe ? t.titleCafe : t.title} icon={inCafe ? 'coffee' : 'sofa'}>
      {inCafe && !sel && !placing && (
        <Card>
          <p className="muted" style={{ marginTop: 0 }}>
            {t.cafeLead}
          </p>
          <Btn
            small
            icon="reload"
            onClick={() => {
              if (!window.confirm(t.cafeResetAsk)) return;
              resetCafe();
              useLive.getState().showToast(t.cafeResetDone);
            }}
          >
            {t.cafeReset}
          </Btn>
        </Card>
      )}
      {top}

      {/* ready-made rooms are for the own room; the café is arranged by hand */}
      <Seg value={tab} onChange={setTab} options={[...(inCafe ? [] : [{ value: 'ready' as Tab, label: t.ready }]), { value: 'look' as Tab, label: t.look }, ...GROUPS.map((g) => ({ value: g.id as Tab, label: pick(g.name, lang) }))]} />

      {tab === 'ready' ? (
        <ReadyRooms />
      ) : tab === 'look' ? (
        <>
          <Card title={t.wall}>
            <div className="row tight">
              {WALLS.map((w) => (
                <Swatch key={w.id} on={room.wall === w.id} label={pick(w.name, lang)} look={{ background: `linear-gradient(to bottom, ${w.base} 0 70%, ${w.shade} 70% 100%)` }} onClick={() => saveRoom({ ...room, wall: w.id })} />
              ))}
            </div>
          </Card>
          <Card title={t.pattern}>
            <Seg value={room.wallStyle} onChange={(wallStyle) => saveRoom({ ...room, wallStyle })} options={WALL_STYLES.map((s) => ({ value: s.id, label: pick(s.name, lang) }))} />
          </Card>
          <Card title={t.floor}>
            <div className="row tight">
              {FLOORS.map((f) => (
                <Swatch
                  key={f.id}
                  on={room.floor === f.id}
                  label={pick(f.name, lang)}
                  look={
                    f.kind === 'planks'
                      ? { background: `linear-gradient(to right, transparent 0 58%, ${f.c[2]} 58% 62%, transparent 62%) 0 0 / 100% 16px, repeating-linear-gradient(to bottom, ${f.c[0]} 0 13px, ${f.c[1]} 13px 16px)` }
                      : f.kind === 'tiles'
                        ? { background: `conic-gradient(${f.c[0]} 25%, ${f.c[1]} 0 50%, ${f.c[0]} 0 75%, ${f.c[1]} 0) 0 0 / 14px 14px` }
                        : { background: `radial-gradient(${f.c[1]} 1.5px, transparent 2px) 0 0 / 7px 7px, ${f.c[0]}` }
                  }
                  onClick={() => saveRoom({ ...room, floor: f.id })}
                />
              ))}
            </div>
          </Card>
          <Card title={t.view}>
            <div className="view-grid">
              {VIEWS.map((v) => {
                const parts = viewParts(v.id);
                const pics = (['land', 'sky'] as const).filter((p) => parts.includes(p)).map((p) => `url(${import.meta.env.BASE_URL}${viewFile(v.id, p)})`);
                const on = (room.view ?? DEFAULT_VIEW) === v.id;
                return (
                  <button type="button" key={v.id} className={cx('tile', on && 'on')} aria-pressed={on} onClick={() => saveRoom({ ...room, view: v.id })}>
                    <i className="view-pic" style={{ backgroundImage: pics.join(', ') }} />
                    <span>{pick(v.name, lang)}</span>
                  </button>
                );
              })}
            </div>
          </Card>
          <WeatherCard />
          <Card title={t.frame}>
            <div className="row tight">
              {WINDOWS.map((w) => (
                <Swatch key={w.id} on={room.window === w.id} label={pick(w.name, lang)} look={{ background: `linear-gradient(to right, transparent 0 46%, ${w.c[0]} 46% 54%, transparent 54%), #a9cbea`, boxShadow: `inset 0 0 0 7px ${w.c[0]}, inset 0 0 0 9px ${w.c[1]}` }} onClick={() => saveRoom({ ...room, window: w.id })} />
              ))}
            </div>
          </Card>
          <Card title={t.curtains}>
            <div className="row tight">
              <Swatch on={room.curtains === 'none'} label={t.noCurtains} look={{ background: 'linear-gradient(to top right, #fff 0 45%, #c0475c 45% 55%, #fff 55% 100%)' }} onClick={() => saveRoom({ ...room, curtains: 'none' })} />
              {FABRICS.map((f) => (
                <Swatch key={f.id} on={room.curtains === f.id} label={pick(f.name, lang)} look={{ background: `repeating-linear-gradient(to right, ${f.ramp[2]} 0 6px, ${f.ramp[1]} 6px 9px)` }} onClick={() => saveRoom({ ...room, curtains: f.id })} />
              ))}
            </div>
          </Card>
          <PetsCard />
          <Card title={t.light}>
            <Seg value={lightMode} onChange={(m) => useApp.getState().setLightMode(m)} options={(['auto', 'day', 'evening', 'night'] as LightMode[]).map((m) => ({ value: m, label: t.lights[m] }))} />
            <p className="muted small" style={{ marginTop: 8 }}>
              {t.lightHint}
            </p>
          </Card>
        </>
      ) : (
        <div className="tile-grid">
          {CATALOG_LIST.filter((d) => d.group === tab).map((d) => (
            <button type="button" key={d.kind} className={cx('tile', placing === d.kind && 'on')} onClick={() => place(placing === d.kind ? null : d.kind)}>
              <ItemPic kind={d.kind} box={56} />
              <span>{pick(d.name, lang)}</span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}
