// Runs Alcove's interface in an ordinary web browser, for trying a change before it ships.
//
//   node tools/preview.mjs            then open http://localhost:4173
//   node tools/preview.mjs 8080       on another port
//
// Outside the Mac and iPhone apps the interface keeps its notes in the browser's own storage
// (IndexedDB), so nothing here touches your real notes, your device key or iCloud Drive.
// Touch ID, sync, sharing and updates are app features and stay off in the browser.
// Use made-up notes only: anything typed here stays in that browser until you clear its site data.
// For a big library to try, run node tools/test-notes.mjs and import the zip it makes (Settings > Data > Import).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../Alcove/web/', import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm'
};

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw Object.assign(new Error('outside'), { code: 'ENOENT' });
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 500, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Alcove preview: http://localhost:${port}  (Ctrl+C to stop)`));
