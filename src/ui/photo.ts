// A picture of the room, to keep or to send to friends.
import { game } from '../game/controller';
import { share } from './share';

export const PHOTO_NAME = 'zatyshok-kimnata.png';

/**
 * The room as a PNG picture: the room itself at twice its size, on a dark card with the name of the app
 * under it. Name tags, speech bubbles and the furnishing marks are not in it — only the room and who is in it.
 */
export async function roomPhoto(): Promise<Blob | null> {
  const shot = game.engine?.photo(2);
  if (!shot) return null;
  const pad = 24;
  const foot = 76;
  const c = document.createElement('canvas');
  c.width = shot.width + pad * 2;
  c.height = shot.height + pad + foot;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#231c2e';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#3a2d47';
  g.fillRect(pad - 6, pad - 6, shot.width + 12, shot.height + 12);
  g.imageSmoothingEnabled = false;
  g.drawImage(shot, pad, pad);
  const y = pad + shot.height + foot / 2 + 4;
  g.textBaseline = 'middle';
  g.fillStyle = '#ffdca6';
  g.font = '30px "Press Start 2P", monospace';
  g.fillText('Затишок', pad, y);
  // where to find the app, when it lives on a real site
  const host = location.hostname;
  if (host && host !== 'localhost' && !/^[\d.:[\]]+$/.test(host)) {
    g.textAlign = 'right';
    g.fillStyle = '#cdbfae';
    g.font = '700 26px Nunito, sans-serif';
    g.fillText((location.host + location.pathname).replace(/\/$/, ''), c.width - pad, y);
  }
  return new Promise((done) => c.toBlob(done, 'image/png'));
}

/** Takes the picture and hands it over: the phone's share sheet where there is one, a saved file otherwise. */
export async function takePhoto(): Promise<'shared' | 'saved' | 'closed' | 'failed'> {
  const blob = await roomPhoto();
  if (!blob) return 'failed';
  // on a touch screen: the share sheet; anywhere else (or when the sheet cannot take a file): a saved file
  const how = await share({ files: [new File([blob], PHOTO_NAME, { type: 'image/png' })], title: 'Затишок' });
  if (how !== 'none') return how;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = PHOTO_NAME;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'saved';
}
