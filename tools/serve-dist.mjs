// Serves the built app (dist/) under a sub-path, the way GitHub Pages does: https://name.github.io/<repo>/
//   node tools/serve-dist.mjs [port=4174] [folder=zatyshok]     (folder name without slashes)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const port = Number(process.argv[2] ?? 4174);
const prefix = '/' + (process.argv[3] ?? 'zatyshok').replace(/^\/+|\/+$/g, '') + '/';
const root = join(import.meta.dirname, '..', 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith(prefix)) {
    res.writeHead(404).end('not under ' + prefix);
    return;
  }
  const rel = normalize(path.slice(prefix.length) || 'index.html');
  if (rel.startsWith('..')) {
    res.writeHead(403).end();
    return;
  }
  try {
    const data = await readFile(join(root, rel));
    res.writeHead(200, { 'content-type': types[extname(rel)] ?? 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(port, () => console.log(`dist is served at http://localhost:${port}${prefix}`));
