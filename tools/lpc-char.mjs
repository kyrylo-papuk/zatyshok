// Builds the premade avatars with the official Universal LPC Spritesheet Character Generator
// (https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) and saves,
// for each one, a compact sprite sheet plus the generator's own credits file.
//
// Usage: node tools/lpc-char.mjs [id ...]
//
// Compact sheet layout (64x64 frames, 9 columns):
//   rows 0-3   walk  (9 frames)  directions: N, W, S, E
//   rows 4-7   idle  (2 frames)
//   rows 8-11  sit   (3 frames)
//   rows 12-15 emote (3 frames)
//   row  16    hurt  (6 frames)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GEN = 'https://liberatedpixelcup.github.io/Universal-LPC-Spritesheet-Character-Generator/';
const OUT_PNG = resolve(ROOT, 'public/assets/chars');
const OUT_CREDITS = resolve(ROOT, 'art-src/credits/chars');

export const CHARS = {
  mia: 'sex=teen&body=Body_Color_light&head=Human_Female_light&expression=Neutral_light&hair=Bob_chestnut&clothes=Cardigan_teal&legs=Pants_navy&shoes=Basic_Shoes_brown',
  dan: 'sex=teen&body=Body_Color_light&head=Human_Male_light&expression=Neutral_light&hair=Messy1_dark_brown&clothes=Longsleeve_2_maroon&legs=Pants_charcoal&shoes=Basic_Shoes_black',
  olya: 'sex=teen&body=Body_Color_amber&head=Human_Female_amber&expression=Neutral_amber&hair=High_ponytail_blonde&clothes=Longsleeve_2_Scoop_lavender&legs=Leggings_slate&shoes=Basic_Shoes_white',
  taras: 'sex=teen&body=Body_Color_olive&head=Human_Male_olive&expression=Neutral_olive&hair=Curtains_black&clothes=Longsleeve_Polo_blue&legs=Pants_brown&shoes=Basic_Shoes_charcoal',
  ivy: 'sex=teen&body=Body_Color_bronze&head=Human_Female_bronze&expression=Neutral_bronze&hair=Curly_short_black&clothes=Cardigan_yellow&legs=Pants_slate&shoes=Basic_Shoes_brown',
  max: 'sex=teen&body=Body_Color_light&head=Human_Male_light&expression=Neutral_light&hair=Bedhead_ginger&clothes=TShirt_green&legs=Pants_navy&shoes=Basic_Shoes_gray',
};

// [source row in the universal sheet, frame count] per block
const BLOCKS = [
  { rows: [8, 9, 10, 11], frames: 9 }, // walk
  { rows: [22, 23, 24, 25], frames: 2 }, // idle
  { rows: [30, 31, 32, 33], frames: 3 }, // sit
  { rows: [34, 35, 36, 37], frames: 3 }, // emote
  { rows: [20], frames: 6 }, // hurt
];

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CHARS);
mkdirSync(OUT_PNG, { recursive: true });
mkdirSync(OUT_CREDITS, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const id of ids) {
  const hash = CHARS[id];
  if (!hash) throw new Error('unknown character ' + id);
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 }, acceptDownloads: true });
  await page.goto(GEN + '#' + hash, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(7000);
  // the preview paints a grey checkerboard behind the sprites unless this box is unticked
  const grid = page.getByLabel('Show transparency grid');
  if (await grid.isChecked()) await grid.uncheck();
  await page.waitForTimeout(1500);
  const result = await page.evaluate((blocks) => {
    const src = document.getElementById('spritesheet-preview');
    if (src.getContext('2d').getImageData(2, 2, 1, 1).data[3] !== 0) throw new Error('background is not transparent');
    const out = document.createElement('canvas');
    out.width = 9 * 64;
    out.height = blocks.reduce((n, b) => n + b.rows.length, 0) * 64;
    const ctx = out.getContext('2d');
    let y = 0;
    for (const b of blocks) {
      for (const r of b.rows) {
        ctx.drawImage(src, 0, r * 64, b.frames * 64, 64, 0, y, b.frames * 64, 64);
        y += 64;
      }
    }
    return { png: out.toDataURL('image/png'), hash: location.hash, srcSize: [src.width, src.height] };
  }, BLOCKS);
  writeFileSync(resolve(OUT_PNG, id + '.png'), Buffer.from(result.png.split(',')[1], 'base64'));
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.getByRole('button', { name: 'Credits (TXT)' }).click(),
  ]);
  await dl.saveAs(resolve(OUT_CREDITS, id + '.txt'));
  writeFileSync(resolve(OUT_CREDITS, id + '.url.txt'), GEN + result.hash + '\n');
  console.log(id, 'ok', result.srcSize.join('x'), 'kept hash:', result.hash);
  await page.close();
}
await browser.close();
