import { useSyncExternalStore } from 'react';
import { useApp, useLive } from '../state/store';

/** Music shipped with the app. All tracks are CC0 (public domain) — see public/audio/CREDITS.txt. */
export interface Track {
  file: string;
  title: string;
  by: string;
}
export const TRACKS: Track[] = [
  { file: 'a-cup-of-tea.mp3', title: 'A Cup of Tea', by: 'TAD' },
  { file: 'vaporware.mp3', title: 'Vaporware (Calm Piano)', by: 'The Cynic Project' },
  { file: 'chill-lofi.mp3', title: 'Chill Lofi Inspired', by: 'omfgdude' },
  { file: 'florist.mp3', title: 'Florist', by: 'TAD' },
  { file: 'countryside.mp3', title: 'Countryside', by: 'TAD' },
  { file: 'morning-rain.mp3', title: 'Morning Rain', by: 'TAD' },
  { file: 'oceanside.mp3', title: 'Oceanside', by: 'TAD' },
  { file: 'rainy-forest.mp3', title: 'Rainy Forest', by: 'TAD' },
  { file: 'november-snow.mp3', title: 'November Snow', by: 'The Cynic Project' },
];
/** Plays in a cinema while its disco ball is on. */
const DISCO = 'disco.mp3';

/** Is this track one the student asked not to hear? */
export const isHidden = (file: string) => (useApp.getState().music.hidden ?? []).includes(file);
/** Hide a track or bring it back; the last track left cannot be hidden. */
export function setHidden(file: string, hide: boolean) {
  const now = (useApp.getState().music.hidden ?? []).filter((f) => f !== file && TRACKS.some((t) => t.file === f));
  if (hide && now.length >= TRACKS.length - 1) return;
  useApp.getState().setMusic({ hidden: hide ? [...now, file] : now });
  if (hide && player.state.playing && TRACKS[player.state.index].file === file) player.next();
}

export type AmbientId = 'rain' | 'fire' | 'night';
export const AMBIENT: { id: AmbientId; file: string; name: [string, string] }[] = [
  { id: 'rain', file: 'rain.mp3', name: ['Дощ за вікном', 'Rain outside'] },
  { id: 'fire', file: 'fire.wav', name: ['Камін', 'Fireplace'] },
  { id: 'night', file: 'night.mp3', name: ['Нічні цвіркуни', 'Night crickets'] },
];

const base = import.meta.env.BASE_URL + 'audio/';
const XFADE = 1.6; // seconds of overlap that hides the seam of a loop

export interface PlayerState {
  playing: boolean;
  index: number;
  ambient: Record<AmbientId, number>;
}

class LoopSound {
  private out: GainNode;
  private buffer: AudioBuffer | null = null;
  private timer = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private loading = false;
  private running = false;

  constructor(private ctx: AudioContext, private file: string, dest: AudioNode) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
  }

  setVolume(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.15);
    if (v > 0 && !this.running) this.start();
    if (v <= 0 && this.running) this.stop();
  }

  private async start() {
    this.running = true;
    if (!this.buffer && !this.loading) {
      this.loading = true;
      try {
        const data = await (await fetch(base + 'ambient/' + this.file)).arrayBuffer();
        this.buffer = await this.ctx.decodeAudioData(data);
      } catch {
        this.running = false;
      }
      this.loading = false;
    }
    if (this.buffer && this.running && !this.sources.size) this.schedule(this.ctx.currentTime + 0.05);
  }

  /** Each pass fades in and out and overlaps the next one, so the loop point cannot be heard. */
  private schedule(at: number) {
    const buf = this.buffer!;
    const x = Math.min(XFADE, buf.duration / 4);
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(1, at + x);
    g.gain.setValueAtTime(1, at + buf.duration - x);
    g.gain.linearRampToValueAtTime(0, at + buf.duration);
    src.connect(g).connect(this.out);
    src.start(at);
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
    const next = at + buf.duration - x;
    // book the next pass well ahead: timers are slow in background tabs, the audio clock is not
    this.timer = window.setTimeout(() => this.running && this.schedule(next), Math.max(0, (next - this.ctx.currentTime) * 500));
  }

  private stop() {
    this.running = false;
    clearTimeout(this.timer);
    const srcs = [...this.sources];
    this.sources.clear();
    setTimeout(() => srcs.forEach((s) => s.stop()), 600);
  }
}

class Player {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private loops = new Map<AmbientId, LoopSound>();
  private listeners = new Set<() => void>();
  private failed = 0;
  private disco: HTMLAudioElement | null = null;
  /** The lofi was playing when the disco began: it comes back after. */
  private resume = false;
  state: PlayerState = { playing: false, index: 0, ambient: { rain: 0, fire: 0, night: 0 } };

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.state;
  private set(p: Partial<PlayerState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((fn) => fn());
  }

  private el(): HTMLAudioElement {
    if (!this.audio) {
      const a = new Audio();
      a.preload = 'none';
      a.volume = useApp.getState().music.volume;
      a.addEventListener('ended', () => this.next());
      a.addEventListener('playing', () => (this.failed = 0));
      a.addEventListener('error', () => {
        // a broken or unsupported file: try the next one, but not forever
        if (this.state.playing && ++this.failed < TRACKS.length) this.next();
        else this.set({ playing: false });
      });
      this.audio = a;
      this.state.index = Math.min(TRACKS.length - 1, Math.max(0, useApp.getState().music.track));
    }
    return this.audio;
  }

  private load(index: number) {
    const a = this.el();
    const i = ((index % TRACKS.length) + TRACKS.length) % TRACKS.length;
    a.src = base + 'music/' + TRACKS[i].file;
    useApp.getState().setMusic({ track: i });
    this.set({ index: i });
  }

  play(index?: number) {
    const a = this.el();
    const i = index ?? this.shown(this.state.index, 1);
    if (index !== undefined || !a.src || i !== this.state.index) this.load(i);
    this.set({ playing: true });
    // while the disco track is on, the chosen one waits for it to end
    if (this.disco) this.resume = true;
    else a.play().catch(() => this.set({ playing: false }));
  }
  pause() {
    this.audio?.pause();
    this.set({ playing: false });
  }
  toggle() {
    if (this.state.playing) this.pause();
    else this.play();
  }
  /** The nearest track from `index` on (`step` 1 forward, -1 back) that is not hidden. */
  private shown(index: number, step: 1 | -1): number {
    const n = TRACKS.length;
    let i = ((index % n) + n) % n;
    for (let k = 0; k < n && isHidden(TRACKS[i].file); k++) i = (i + step + n) % n;
    return i;
  }
  next() {
    this.play(this.shown(this.state.index + 1, 1));
  }
  prev() {
    this.play(this.shown(this.state.index - 1, -1));
  }
  setVolume(v: number) {
    useApp.getState().setMusic({ volume: v });
    if (this.audio) this.audio.volume = v;
    if (this.disco) this.disco.volume = v;
  }

  /** The disco ball of the cinema one is in went on or off: its own track plays instead of the lofi. */
  setDisco(on: boolean) {
    if (on === !!this.disco) return;
    if (on) {
      this.resume = this.state.playing;
      this.audio?.pause();
      const a = new Audio(base + 'music/' + DISCO);
      a.loop = true;
      a.volume = useApp.getState().music.volume;
      this.disco = a;
      // a browser may refuse sound before the first press on the page: then the ball just turns in silence
      a.play().catch(() => undefined);
    } else {
      this.disco?.pause();
      this.disco = null;
      if (this.resume && this.state.playing) this.audio?.play().catch(() => this.set({ playing: false }));
    }
  }

  private context(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setAmbient(id: AmbientId, v: number) {
    const ctx = this.context();
    let loop = this.loops.get(id);
    if (!loop) {
      loop = new LoopSound(ctx, AMBIENT.find((a) => a.id === id)!.file, ctx.destination);
      this.loops.set(id, loop);
    }
    loop.setVolume(v);
    this.set({ ambient: { ...this.state.ambient, [id]: v } });
  }

  /** A soft three-note chime when a timer ends. */
  chime() {
    try {
      const ctx = this.context();
      [523.25, 659.25, 783.99].forEach((f, i) => {
        const t = ctx.currentTime + 0.05 + i * 0.16;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        osc.connect(g).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 1);
      });
    } catch {
      /* sound is optional */
    }
  }
}

export const player = new Player();
(window as unknown as { __player: Player }).__player = player;

const inCinema = (s: ReturnType<typeof useLive.getState>) => s.disco.on && (s.place === 'cinema' || s.guestRoom?.place === 'cinema');
useLive.subscribe((s) => player.setDisco(inCinema(s)));
export function usePlayer(): PlayerState {
  return useSyncExternalStore(player.subscribe, player.getState);
}
