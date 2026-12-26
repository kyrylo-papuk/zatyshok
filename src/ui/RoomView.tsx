import { useCallback, useEffect, useRef } from 'react';
import { getLang } from '../i18n';
import { player } from '../audio/player';
import { game, resumeTimer, statusText } from '../game/controller';
import { RoomEngine } from '../game/engine';
import type { Place } from '../game/types';
import { placeLayout, pushSelf, saveRoom } from '../net';
import { toggleDisco } from '../net/disco';
import { useApp, useLive } from '../state/store';
import { RoomExtras } from './RoomExtras';
import { Tv } from './Tv';

/**
 * The room itself: a canvas driven by RoomEngine, with name tags laid over it.
 * On a phone held upright the whole room would be tiny, so there it fills the height and scrolls sideways,
 * following the own avatar as it walks.
 */
export function RoomView({ visiting, place }: { visiting: boolean; place: Place | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const hasGuestRoom = useLive((s) => !!s.guestRoom);
  const cinema = useLive((s) => (visiting ? s.guestRoom?.place : place) === 'cinema');
  const shown = !visiting || hasGuestRoom;
  const peers = useLive((s) => s.peers);
  const disco = useLive((s) => s.disco.on);
  const panel = useLive((s) => s.panel);
  const lightMode = useApp((s) => s.lightMode);
  const lang = useApp((s) => s.lang);
  const editing = !visiting && panel === 'edit';
  const nick = useApp((s) => s.profile.nick);
  const avatar = useApp((s) => s.profile.avatar);

  /** Make the room as big as the free space allows; the engine paints at a whole-number zoom so pixels stay even. */
  const fit = useCallback(() => {
    const e = game.engine;
    const sc = scroller.current;
    const el = holder.current;
    if (!e || !sc || !el || !canvas.current) return;
    const [lw, lh] = e.logicalSize;
    const aw = sc.clientWidth;
    const ah = sc.clientHeight;
    if (!aw || !ah) return;
    const whole = Math.min(aw / lw, ah / lh);
    // on a narrow (phone) screen the room fills the height and scrolls sideways, up to about three screens wide
    const scale = Math.max(0.3, Math.min(4, aw < 700 ? Math.max(whole, Math.min(ah / lh, (aw * 3.4) / lw)) : whole));
    const dpr = window.devicePixelRatio || 1;
    const k = Math.min(6, Math.max(1, Math.ceil(scale * dpr - 0.01)));
    e.setPixelScale(k);
    const w = Math.floor(lw * scale);
    el.style.width = w + 'px';
    el.style.height = Math.floor(lh * scale) + 'px';
    sc.classList.toggle('is-wide', w > aw + 1);
    canvas.current.style.imageRendering = k >= scale * dpr - 0.01 ? 'auto' : 'pixelated';
  }, []);

  useEffect(() => {
    if (!shown || !canvas.current || !overlay.current) return;
    const profile = useApp.getState().profile;
    // a visit can end a moment before this view is taken down: keep showing the last room until then
    const current = () => (visiting ? useLive.getState().guestRoom : place ? placeLayout(place) : useApp.getState().room);
    let last = current()!;
    const engine = new RoomEngine(
      canvas.current,
      overlay.current,
      {
        room: () => (last = current() ?? last),
        // the own room and the café this student opened can be rearranged; somebody else's room or café cannot
        editable: () => !visiting,
        home: () => !visiting && !place,
        commit: saveRoom,
        selfChanged: pushSelf,
        selected: (id) => useLive.setState({ selectedItem: id }),
        placingDone: () => useLive.setState({ placing: null }),
        statusText,
        music: () => player.state.playing,
        arcade: () => useLive.getState().openPanel('games'),
        disco: toggleDisco,
        person: (id, x, y) => useLive.setState({ personMenu: { id, x, y } }),
        editDone: () => useLive.getState().openPanel(null),
        giftOpened: (id) => useApp.getState().takeGift(id),
      },
      { nick: profile.nick, avatar: profile.avatar },
    );
    game.engine = engine;
    engine.lightMode = useApp.getState().lightMode;
    engine.autopilot = useApp.getState().autoLife;
    engine.talkative = useApp.getState().notify.lines;
    const offLife = useApp.subscribe((s) => {
      engine.autopilot = s.autoLife;
      engine.talkative = s.notify.lines;
    });
    // a friend's parcel waits by the door at home until it is opened (one at a time; the engine says no while busy)
    const gifts = setInterval(() => {
      const g = useApp.getState().gifts[0];
      if (!g || visiting || place || engine.giftWaiting) return;
      engine.leaveGift(getLang() === 'uk' ? `Подарунок від ${g.from} 💛` : `A gift from ${g.from} 💛`, { id: g.id, kind: g.kind });
    }, 1500);
    engine.rain = player.state.ambient.rain > 0;
    engine.disco = useLive.getState().disco.on;
    engine.setRemotes(useLive.getState().peers);
    engine.setEditMode(!visiting && useLive.getState().panel === 'edit');
    resumeTimer();
    fit();
    const ro = new ResizeObserver(fit);
    if (scroller.current) ro.observe(scroller.current);
    window.addEventListener('resize', fit);
    return () => {
      offLife();
      clearInterval(gifts);
      ro.disconnect();
      window.removeEventListener('resize', fit);
      engine.destroy();
      if (game.engine === engine) game.engine = null;
      useLive.setState({ selectedItem: null, placing: null });
    };
    // the engine is rebuilt only when the room itself is swapped (own room <-> a visit <-> the café)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visiting, shown, place]);

  // keep the own avatar in sight when the room is wider than the screen
  useEffect(() => {
    let raf = 0;
    let last = -1;
    let lastW = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const e = game.engine;
      const sc = scroller.current;
      const el = holder.current;
      if (!e || !sc || !el) return;
      if (sc.scrollWidth <= sc.clientWidth + 1) {
        last = -1;
        return;
      }
      // the room was made bigger or smaller (a panel opened or closed): find the avatar again
      if (el.clientWidth !== lastW) {
        lastW = el.clientWidth;
        last = -1;
      }
      const a = e.selfAcross;
      if (last >= 0 && Math.abs(a - last) < 1e-4) return;
      const first = last < 0;
      const w = sc.clientWidth;
      // it walks off by itself while the student looks at another part of the room: leave the view there
      const was = el.offsetLeft + last * el.clientWidth;
      const seen = was >= sc.scrollLeft && was <= sc.scrollLeft + w;
      last = a;
      if (!first && !seen && e.onItsOwn) return;
      const x = el.offsetLeft + a * el.clientWidth;
      const lo = first ? 0.5 : 0.3;
      const hi = first ? 0.5 : 0.7;
      if (x < sc.scrollLeft + w * lo) sc.scrollLeft = x - w * lo;
      else if (x > sc.scrollLeft + w * hi) sc.scrollLeft = x - w * hi;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => game.engine?.setRemotes(peers), [peers]);
  useEffect(() => {
    if (game.engine) game.engine.disco = disco;
  }, [disco]);
  useEffect(() => game.engine?.setEditMode(!visiting && panel === 'edit'), [panel, visiting, place]);
  useEffect(() => {
    if (game.engine) game.engine.lightMode = lightMode;
  }, [lightMode]);
  useEffect(() => game.engine?.setProfile(nick, avatar), [nick, avatar]);

  return (
    <>
      <div className="room-scroll" ref={scroller} style={shown ? undefined : { display: 'none' }}>
        <div className="room" ref={holder}>
          <canvas ref={canvas} />
          <div className="overlay" ref={overlay} />
          {cinema && shown && <Tv />}
          {shown && <RoomExtras />}
        </div>
      </div>
      {editing && shown && (
        <button type="button" className="nes-btn is-success room-done" onClick={() => useLive.getState().openPanel(null)}>
          {lang === 'uk' ? 'Готово' : 'Done'}
        </button>
      )}
    </>
  );
}
