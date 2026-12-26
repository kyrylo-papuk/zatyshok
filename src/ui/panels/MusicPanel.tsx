import { AMBIENT, player, setHidden, TRACKS, usePlayer, type AmbientId } from '../../audio/player';
import { game } from '../../game/controller';
import { pick, useLang, useTr } from '../../i18n';
import { useApp } from '../../state/store';
import type { IconName } from '../icons';
import { Btn, Card, cx, Icon, Panel } from '../kit';

const L = {
  uk: {
    title: 'Музика',
    now: 'Зараз грає',
    paused: 'Музика на паузі',
    volume: 'Гучність',
    prev: 'Попередній трек',
    next: 'Наступний трек',
    play: 'Грати',
    pause: 'Пауза',
    tracks: 'Плейлист',
    hide: 'Не грати',
    unhide: 'Грати знову',
    hideHint: 'Трек, який не до душі, можна прибрати: «Не грати» — і він пропускатиметься. У кінозалі під диско-кулею грає окрема танцювальна мелодія з цією ж гучністю.',
    ambient: 'Звуки навколо',
    ambientHint: 'Додай дощ чи камін до музики або слухай їх окремо. Коли йде дощ, його видно у вікні.',
    credit: 'Уся музика й звуки — у суспільному надбанні (CC0), автори вказані в налаштуваннях.',
  },
  en: {
    title: 'Music',
    now: 'Now playing',
    paused: 'Music is paused',
    volume: 'Volume',
    prev: 'Previous track',
    next: 'Next track',
    play: 'Play',
    pause: 'Pause',
    tracks: 'Playlist',
    hide: 'Don’t play',
    unhide: 'Play again',
    hideHint: 'A track you do not like can be put away: “Don’t play”, and it is skipped. In the cinema a dance tune of its own plays under the disco ball, at this same volume.',
    ambient: 'Sounds around you',
    ambientHint: 'Add rain or a fireplace to the music, or listen to them alone. When it rains, you can see it in the window.',
    credit: 'All music and sounds are public domain (CC0); authors are listed in Settings.',
  },
};

const AMB_ICON: Record<AmbientId, IconName> = { rain: 'cloud', fire: 'fire', night: 'moon' };

export function MusicPanel() {
  const t = useTr(L);
  const lang = useLang();
  const st = usePlayer();
  const volume = useApp((s) => s.music.volume);
  const saved = useApp((s) => s.music.track);
  const hidden = useApp((s) => s.music.hidden) ?? [];
  const index = st.playing ? st.index : Math.min(TRACKS.length - 1, saved);
  const track = TRACKS[index];

  const setAmbient = (id: AmbientId, v: number) => {
    player.setAmbient(id, v);
    if (id === 'rain' && game.engine) game.engine.rain = v > 0;
  };

  return (
    <Panel title={t.title} icon="headphone">
      <Card tone="warm">
        <span className="label">{st.playing ? t.now : t.paused}</span>
        <div style={{ fontWeight: 800, fontSize: 18 }}>{track.title}</div>
        <div className="muted">{track.by}</div>
        <div className="row" style={{ justifyContent: 'center', margin: '10px 0 6px' }}>
          <Btn icon="chevronLeft" aria-label="Previous" title={t.prev} onClick={() => player.prev()} />
          <Btn kind="primary" icon={st.playing ? 'pause' : 'play'} aria-label={st.playing ? 'Pause' : 'Play'} title={st.playing ? t.pause : t.play} onClick={() => (st.playing ? player.pause() : player.play(index))} />
          <Btn icon="chevronRight" aria-label="Next" title={t.next} onClick={() => player.next()} />
        </div>
        <label className="row nowrap">
          <Icon name={volume > 0 ? 'volume' : 'volumeOff'} />
          <input type="range" min={0} max={1} step={0.02} value={volume} aria-label={t.volume} onChange={(e) => player.setVolume(Number(e.target.value))} />
        </label>
      </Card>

      <Card title={t.ambient}>
        {AMBIENT.map((a) => (
          <label className="row nowrap" key={a.id} style={{ marginBottom: 6 }}>
            <Icon name={AMB_ICON[a.id]} />
            <span style={{ width: 130, fontWeight: 700 }}>{pick(a.name, lang)}</span>
            <input type="range" min={0} max={1} step={0.02} value={st.ambient[a.id]} aria-label={pick(a.name, lang)} onChange={(e) => setAmbient(a.id, Number(e.target.value))} />
          </label>
        ))}
        <p className="muted small">{t.ambientHint}</p>
      </Card>

      <Card title={t.tracks}>
        <div className="col" style={{ gap: 2 }}>
          {TRACKS.map((tr, i) => {
            const off = hidden.includes(tr.file);
            return (
              <div key={tr.file} className={cx('track-row', off && 'is-hidden')}>
                <button type="button" className={cx('tile', 'track-play', i === index && st.playing && 'on')} disabled={off} onClick={() => player.play(i)}>
                  <Icon name={i === index && st.playing ? 'volume' : 'music'} />
                  <span className="grow track-title">{tr.title}</span>
                  <span className="muted small">{tr.by}</span>
                </button>
                <button type="button" className="track-hide" aria-pressed={off} disabled={!off && hidden.length >= TRACKS.length - 1} onClick={() => setHidden(tr.file, !off)}>
                  {off ? t.unhide : t.hide}
                </button>
              </div>
            );
          })}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {t.hideHint}
        </p>
      </Card>
      <p className="muted small">{t.credit}</p>
    </Panel>
  );
}
