// Runs every automated test, a few at a time, and prints one summary.
//   npm test                                   (start the app first in another terminal: npm run dev)
//   node tools/test-all.mjs [--url=http://localhost:5173/] [--jobs=4] [--only=room,places]
// Each test opens its own headless Edge and passes when it exits with code 0. The full output of each test
// goes to shots/logs/<test>.log. The real-network variant of the duo test (--real) is not run here: it
// needs the internet and takes minutes; run it by hand (see README).
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync } from 'node:fs';

const arg = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${def}`).slice(name.length + 3);
const url = arg('url', 'http://localhost:5173/');
const jobs = Math.max(1, Number(arg('jobs', '4')));
const only = arg('only', '').split(',').filter(Boolean);

const TESTS = [
  ['room', 'room-test.mjs'],
  ['room-phone', 'room-test.mjs', '--phone'],
  ['life', 'life-test.mjs'],
  ['life-phone', 'life-test.mjs', '--phone'],
  ['panels', 'panels-test.mjs'],
  ['phone', 'phone-test.mjs'],
  ['seats', 'seats-test.mjs'],
  ['duo', 'duo-test.mjs'],
  ['friend', 'friend-test.mjs'],
  ['club', 'club-test.mjs'],
  ['places', 'places-test.mjs'],
  ['places-phone', 'places-test.mjs', '--phone'],
  ['chat', 'chat-test.mjs'],
  ['chat-phone', 'chat-test.mjs', '--phone'],
  ['calendar', 'calendar-test.mjs'],
  ['cinema', 'cinema-test.mjs'],
  ['cinema-phone', 'cinema-test.mjs', '--phone'],
  ['google', 'google-test.mjs'],
  ['extras', 'extras-test.mjs'],
  ['firstrun', 'firstrun-test.mjs'],
  ['requests', 'requests-check.mjs'],
  ['fun', 'fun-test.mjs'],
  ['fun-phone', 'fun-test.mjs', '--phone'],
  ['diary', 'diary-test.mjs'],
  ['diary-phone', 'diary-test.mjs', '--phone'],
  ['engine', 'engine-test.mjs'],
  ['hard', 'hard-test.mjs'],
  ['care', 'care-test.mjs'],
  ['care-phone', 'care-test.mjs', '--phone'],
  ['social', 'social-test.mjs'],
  ['social-phone', 'social-test.mjs', '--phone'],
  ['voice', 'voice-test.mjs'],
  ['voice-phone', 'voice-test.mjs', '--phone'],
].filter(([name]) => !only.length || only.some((o) => name === o || name.startsWith(o + '-')));

// the app has to be running at the address
try {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
} catch {
  console.log(`The app does not answer at ${url}. Start it first in another terminal: npm run dev`);
  process.exit(1);
}

mkdirSync('shots/logs', { recursive: true });
const t0 = Date.now();
const results = [];
const run = ([name, file, ...extra]) =>
  new Promise((done) => {
    const started = Date.now();
    const log = createWriteStream(`shots/logs/${name}.log`);
    let tail = '';
    const child = spawn(process.execPath, [`tools/${file}`, ...extra, `--url=${url}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    const keep = (chunk) => {
      log.write(chunk);
      tail = (tail + chunk.toString()).slice(-4000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('close', (code) => {
      log.end();
      const lines = tail.split(/\r?\n/).filter(Boolean);
      const summary = [...lines].reverse().find((l) => /checks|CHECKS|contacts no server|^ok\b/.test(l)) ?? lines.at(-1) ?? '';
      const failed = lines.filter((l) => /^\s*FAIL\b/.test(l)).slice(0, 5);
      results.push({ name, ok: code === 0, secs: Math.round((Date.now() - started) / 1000), summary: summary.trim(), failed });
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'}  ${name.padEnd(13)} ${summary.trim()}`);
      done();
    });
  });

console.log(`running ${TESTS.length} tests against ${url}, ${jobs} at a time…\n`);
const queue = [...TESTS];
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
  while (queue.length) await run(queue.shift());
}));

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} tests passed in ${Math.round((Date.now() - t0) / 1000)} s.`);
for (const r of bad) {
  console.log(`\n${r.name} failed (full output: shots/logs/${r.name}.log)`);
  for (const f of r.failed) console.log('  ' + f.trim());
}
process.exit(bad.length ? 1 : 0);
