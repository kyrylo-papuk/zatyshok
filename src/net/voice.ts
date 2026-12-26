/**
 * Voice and cameras inside a shared room (the own room with guests, a visit, the café, the cinema).
 *
 * Both are off until the person presses the button, and stop when it is pressed again, when the room is left
 * and when the tab is closed. Sound and picture go straight from browser to browser, to the people in this room
 * only; nothing is recorded or stored anywhere. Who has what switched on is said in a small message (repeated
 * every few seconds, for those who come late); the media itself comes as a stream labelled 'mic' or 'cam'.
 *
 * Each listener sets how loud the voices are, and hears and sees nothing of the people they muted.
 * At most six cameras are shown in a room: the six that were switched on first.
 */
import { create } from 'zustand';
import { game } from '../game/controller';
import { getLang } from '../i18n';
import { useLive } from '../state/store';
import { net } from './index';
import { RateLimit } from './safety';

export const MAX_CAMS = 6;

const TXT = {
  uk: {
    noMic: 'Браузер не дав доступу до мікрофона. Дозволь його в налаштуваннях сайту й спробуй ще раз.',
    noCam: 'Браузер не дав доступу до камери. Дозволь її в налаштуваннях сайту й спробуй ще раз.',
    full: `У кімнаті вже ${MAX_CAMS} камер. Спробуй, коли хтось вимкне свою.`,
  },
  en: {
    noMic: 'The browser did not allow the microphone. Allow it in the site settings and try again.',
    noCam: 'The browser did not allow the camera. Allow it in the site settings and try again.',
    full: `${MAX_CAMS} cameras are on in this room already. Try again when somebody switches theirs off.`,
  },
};
const toast = (k: keyof (typeof TXT)['uk']) => useLive.getState().showToast(TXT[getLang()][k]);

interface VoiceState {
  /** The own microphone and camera. */
  mic: boolean;
  cam: boolean;
  /** How loud the others' voices are here, 0…1. */
  vol: number;
  /** How many other people have their microphone on. */
  voices: number;
  /** The browser would not start the voices by itself: one press anywhere starts them. */
  blocked: boolean;
}
export const useVoice = create<VoiceState>(() => ({ mic: false, cam: false, vol: 1, voices: 0, blocked: false }));

/** Can this browser use a microphone or camera here (it needs a secure page)? */
export const canVoice = () => !!navigator.mediaDevices?.getUserMedia;

let mic: MediaStream | null = null;
let cam: { stream: MediaStream; since: number; el: HTMLVideoElement } | null = null;
/** What the others said about themselves: microphone on, when the camera was switched on (0 = off), when they said it. */
const said = new Map<string, { mic: boolean; cam: number; at: number }>();
const streams = { mic: new Map<string, MediaStream>(), cam: new Map<string, MediaStream>() };
const audios = new Map<string, HTMLAudioElement>();
const videos = new Map<string, HTMLVideoElement>();
const limits = new Map<string, RateLimit>();

const tell = () => net.session?.sendExtra('av', JSON.stringify([mic ? 1 : 0, cam?.since ?? 0]));
const stop = (s: MediaStream | null | undefined) => s?.getTracks().forEach((t) => t.stop());

function videoOf(stream: MediaStream, own: boolean): HTMLVideoElement {
  const v = document.createElement('video');
  v.muted = true;
  v.autoplay = true;
  v.playsInline = true;
  v.srcObject = stream;
  if (own) v.style.transform = 'scaleX(-1)';
  return v;
}

// ---------------------------------------------------------------- who is speaking

let actx: AudioContext | null = null;
const meters = new Map<string, { stream: MediaStream; node: MediaStreamAudioSourceNode; an: AnalyserNode }>();
const wave = new Uint8Array(512);
function meter(id: string, stream: MediaStream | null) {
  const cur = meters.get(id);
  if (cur?.stream === stream) return;
  cur?.node.disconnect();
  meters.delete(id);
  document.querySelector(`.who[data-id="${CSS.escape(id)}"]`)?.classList.remove('is-speaking');
  if (!stream) return;
  try {
    actx ??= new AudioContext();
    void actx.resume();
    const node = actx.createMediaStreamSource(stream);
    const an = actx.createAnalyser();
    an.fftSize = 512;
    node.connect(an);
    meters.set(id, { stream, node, an });
  } catch {
    // no sound analysis in this browser: the voice still plays, only the mark over the head is missing
  }
}
setInterval(() => {
  for (const [id, m] of meters) {
    m.an.getByteTimeDomainData(wave);
    let peak = 0;
    for (const b of wave) peak = Math.max(peak, Math.abs(b - 128));
    document.querySelector(`.who[data-id="${CSS.escape(id)}"]`)?.classList.toggle('is-speaking', peak > 10);
  }
}, 160);

// ---------------------------------------------------------------- what is heard and seen here

/** Works out again whose voice plays and whose camera is shown: people who left, fell silent or were muted drop off. */
function refresh() {
  const live = useLive.getState();
  const now = Date.now();
  for (const [id, s] of said) {
    if (live.peers[id] && now - s.at < 10_000) continue;
    said.delete(id);
    streams.mic.delete(id);
    streams.cam.delete(id);
  }
  const vol = useVoice.getState().vol;
  let voices = 0;
  for (const id of new Set([...said.keys(), ...audios.keys()])) {
    const s = said.get(id);
    const stream = s?.mic && !live.muted[id] ? streams.mic.get(id) : undefined;
    if (s?.mic) voices++;
    let a = audios.get(id);
    if (!stream) {
      if (a) {
        a.srcObject = null;
        audios.delete(id);
      }
      meter(id, null);
      continue;
    }
    if (!a) audios.set(id, (a = new Audio()));
    a.volume = vol;
    if (a.srcObject !== stream) {
      a.srcObject = stream;
      void a.play().catch(() => useVoice.setState({ blocked: true }));
    }
    meter(id, stream);
  }
  meter('self', mic);

  // cameras: the earliest six, the own one among them
  const cams = [...said].filter(([id, s]) => s.cam && !live.muted[id] && streams.cam.has(id)).map(([id, s]) => ({ id, since: s.cam }));
  if (cam) cams.push({ id: '', since: cam.since });
  cams.sort((a, b) => a.since - b.since || a.id.localeCompare(b.id));
  // two people switched on at the same moment and this one came seventh: it gives way, the same on every screen
  if (cam && cams.findIndex((c) => !c.id) >= MAX_CAMS) {
    stopCam();
    return toast('full');
  }
  const faces: Record<string, HTMLElement> = {};
  for (const { id } of cams.slice(0, MAX_CAMS)) {
    if (!id) {
      faces.self = cam!.el;
      continue;
    }
    const stream = streams.cam.get(id)!;
    let v = videos.get(id);
    if (!v || v.srcObject !== stream) videos.set(id, (v = videoOf(stream, false)));
    faces[id] = v;
  }
  for (const id of [...videos.keys()]) if (!faces[id]) videos.delete(id);
  // (said again each time: the room's picture is built anew when one goes from room to room)
  game.engine?.setFaces(faces);
  for (const el of Object.values(faces)) if ((el as HTMLVideoElement).paused) void (el as HTMLVideoElement).play().catch(() => undefined);
  if (useVoice.getState().voices !== voices) useVoice.setState({ voices });
}

/** How many cameras are on in the room, the own one too. */
const camCount = () => [...said.values()].filter((s) => s.cam).length + (cam ? 1 : 0);

// ---------------------------------------------------------------- the own microphone and camera

/** Switch the own microphone on or off. Call it from a button press: the browser asks for permission. */
export async function toggleMic(): Promise<boolean> {
  if (mic) {
    stop(mic);
    mic = null;
    net.session?.setStream('mic', null);
  } else {
    const session = net.session;
    if (!session || !canVoice()) return false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return toast('noMic'), false;
    }
    // the room was left, or the button was pressed twice, while the browser was asking
    if (net.session !== session || mic) return stop(stream), !!mic;
    mic = stream;
    session.setStream('mic', stream);
  }
  useVoice.setState({ mic: !!mic });
  tell();
  refresh();
  return !!mic;
}

function stopCam() {
  if (!cam) return;
  stop(cam.stream);
  cam = null;
  net.session?.setStream('cam', null);
  useVoice.setState({ cam: false });
  tell();
  refresh();
}

/** Switch the own camera on or off: a small picture over the own character, for everybody in the room. */
export async function toggleCam(): Promise<boolean> {
  if (cam) return stopCam(), false;
  const session = net.session;
  if (!session || !canVoice()) return false;
  if (camCount() >= MAX_CAMS) return toast('full'), false;
  let stream: MediaStream;
  try {
    // a small picture is all that is shown, so a small one is all that is sent
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 240 }, height: { ideal: 180 }, frameRate: { max: 15 }, facingMode: 'user' } });
  } catch {
    return toast('noCam'), false;
  }
  if (net.session !== session || cam) return stop(stream), !!cam;
  if (camCount() >= MAX_CAMS) return stop(stream), toast('full'), false;
  cam = { stream, since: Date.now(), el: videoOf(stream, true) };
  session.setStream('cam', stream);
  useVoice.setState({ cam: true });
  tell();
  refresh();
  return true;
}

export function setVoiceVolume(vol: number) {
  vol = Math.max(0, Math.min(1, vol));
  useVoice.setState({ vol });
  for (const a of audios.values()) a.volume = vol;
}

/** The browser held the voices back until the person pressed something: start them now. */
export function unblockVoices() {
  useVoice.setState({ blocked: false });
  void actx?.resume();
  for (const a of audios.values()) void a.play().catch(() => useVoice.setState({ blocked: true }));
}

// ---------------------------------------------------------------- what comes from the others

export function heardAv(from: string, raw: unknown) {
  let rl = limits.get(from);
  if (!rl) limits.set(from, (rl = new RateLimit(8, 5000)));
  if (!rl.ok() || typeof raw !== 'string' || raw.length > 40) return;
  let a: unknown;
  try {
    a = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(a) || !useLive.getState().peers[from]) return;
  const [m, c] = a as unknown[];
  if (typeof c !== 'number' || !(c >= 0)) return;
  const now = Date.now();
  const cur = said.get(from);
  // the first word about when the camera was switched on stands, and nobody starts ahead of now
  said.set(from, { mic: m === 1, cam: c ? (cur?.cam || Math.min(c, now)) : 0, at: now });
  refresh();
}

/** Somebody's voice or camera picture has come (or come again). */
export function heardMedia(from: string, stream: MediaStream, kind: 'mic' | 'cam') {
  if (!(stream instanceof MediaStream) || (!streams[kind].has(from) && streams[kind].size >= 16)) return;
  streams[kind].set(from, stream);
  refresh();
}

/** A room was left or closed: the own microphone and camera stop, nothing of the others' stays. */
export function forgetVoice() {
  stop(mic);
  stop(cam?.stream);
  mic = null;
  cam = null;
  said.clear();
  streams.mic.clear();
  streams.cam.clear();
  limits.clear();
  refresh();
  useVoice.setState({ mic: false, cam: false, blocked: false });
}

// people leave, fall silent, get muted or unmuted; and whoever has something on says so again for those who came late
let beat = 0;
setInterval(() => {
  if (!mic && !cam && !said.size && !audios.size) return;
  if ((mic || cam) && ++beat % 3 === 0) tell();
  refresh();
}, 1000);
useLive.subscribe((s, old) => s.muted !== old.muted && refresh());

// handles for automated browser tests (tools/voice-test.mjs)
(window as unknown as { __voice: object }).__voice = {
  toggleMic,
  toggleCam,
  heardAv,
  heardMedia,
  state: () => ({ ...useVoice.getState(), said: Object.fromEntries(said), audios: [...audios.keys()], faces: [...videos.keys()], ownTracks: [...(mic?.getTracks() ?? []), ...(cam?.stream.getTracks() ?? [])].map((t) => t.kind + ':' + t.readyState) }),
};
