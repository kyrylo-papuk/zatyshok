import { useSyncExternalStore } from 'react';
import { useApp } from '../state/store';

/** Music shipped with the app. All tracks are CC0 (public domain) — see public/audio/CREDITS.txt. */
export interface Track {
  file: string;
  title: string;
  by: string;
}
export const TRACKS: Track[] = [
  { file: 'a-cup-of-tea.mp3', title: 'A Cup of Tea', by: 'TAD' },
  { file: 'cat-cafe.mp3', title: 'Cat Caffe', by: 'TAD' },
  { file: 'chill-lofi.mp3', title: 'Chill Lofi Inspired', by: 'omfgdude' },
  { file: 'florist.mp3', title: 'Florist', by: 'TAD' },
  { file: 'countryside.mp3', title: 'Countryside', by: 'TAD' },
  { file: 'morning-rain.mp3', title: 'Morning Rain', by: 'TAD' },
  { file: 'oceanside.mp3', title: 'Oceanside', by: 'TAD' },
  { file: 'rainy-forest.mp3', title: 'Rainy Forest', by: 'TAD' },
];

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
    if (index !== undefined || !a.src) this.load(index ?? this.state.index);
    this.set({ playing: true });
    a.play().catch(() => this.set({ playing: false }));
  }
  pause() {
    this.audio?.pause();
    this.set({ playing: false });
  }
  toggle() {
    if (this.state.playing) this.pause();
    else this.play();
  }
  next() {
    this.play(this.state.index + 1);
  }
  prev() {
    this.play(this.state.index - 1);
  }
  setVolume(v: number) {
    useApp.getState().setMusic({ volume: v });
    if (this.audio) this.audio.volume = v;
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
export function usePlayer(): PlayerState {
  return useSyncExternalStore(player.subscribe, player.getState);
}
