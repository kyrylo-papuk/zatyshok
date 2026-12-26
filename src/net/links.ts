/**
 * Links to other services.
 *
 * - A voice call for the people in a room: the owner pastes a link to Discord, Google Meet, Zoom, Microsoft
 *   Teams, Telegram or Jitsi, and everybody in the room gets a button that opens it. Only links of these
 *   services are accepted, so the button cannot lead anywhere else.
 * - An invitation in Discord: the student pastes a webhook of their own server once; a button then posts the
 *   invitation to that channel. Nothing is sent to Discord unless the student presses that button.
 */
const SERVICES: { id: string; name: string; test: (u: URL) => boolean }[] = [
  { id: 'discord', name: 'Discord', test: (u) => u.hostname === 'discord.gg' || (/^(?:www\.|canary\.|ptb\.)?discord(?:app)?\.com$/.test(u.hostname) && /^\/(?:invite|channels)\//.test(u.pathname)) },
  { id: 'meet', name: 'Google Meet', test: (u) => u.hostname === 'meet.google.com' },
  { id: 'zoom', name: 'Zoom', test: (u) => u.hostname === 'zoom.us' || u.hostname.endsWith('.zoom.us') },
  { id: 'teams', name: 'Microsoft Teams', test: (u) => u.hostname === 'teams.microsoft.com' || u.hostname === 'teams.live.com' },
  { id: 'telegram', name: 'Telegram', test: (u) => u.hostname === 't.me' || u.hostname === 'telegram.me' },
  { id: 'jitsi', name: 'Jitsi', test: (u) => u.hostname === 'meet.jit.si' },
];
export const VOICE_NAMES = SERVICES.map((s) => s.name);
/** Voice is inside the app now (net/voice.ts); the link to an outside call is only in a build made with VITE_VOICE_LINK=1. */
export const VOICE_LINK = import.meta.env.VITE_VOICE_LINK === '1';

export interface VoiceLink {
  url: string;
  service: string;
  name: string;
}

/** The link as it is shown and opened, with the service it belongs to; null when it is not a link of a known service. */
export function voiceLink(raw: unknown): VoiceLink | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s || s.length > 300 || /\s/.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const svc = SERVICES.find((v) => v.test(u));
  return svc ? { url: u.href, service: svc.id, name: svc.name } : null;
}

const HOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,25}\/[\w-]{20,120}$/;
export const isDiscordHook = (raw: string) => HOOK.test(raw.trim());

/**
 * Posts a message to the student's own Discord channel through its webhook.
 * 'ok' — Discord took it; 'sent' — it was sent, but the answer could not be read; 'failed' — it did not go.
 */
export async function postToDiscord(hook: string, content: string): Promise<'ok' | 'sent' | 'failed'> {
  const url = hook.trim();
  if (!isDiscordHook(url)) return 'failed';
  // no @everyone or other mentions, whatever the text holds
  const body = JSON.stringify({ content: content.slice(0, 1800), username: 'Затишок', allowed_mentions: { parse: [] } });
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, referrerPolicy: 'no-referrer' });
    return r.ok ? 'ok' : 'failed';
  } catch {
    // the request was not let through (a strict browser or extension): the plain form, which Discord also takes
    try {
      const form = new FormData();
      form.append('payload_json', body);
      await fetch(url, { method: 'POST', body: form, mode: 'no-cors', referrerPolicy: 'no-referrer' });
      return 'sent';
    } catch {
      return 'failed';
    }
  }
}
