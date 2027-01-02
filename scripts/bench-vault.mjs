// node scripts/bench-vault.mjs [1000 10000 100000]  (Node 22.12+)
// Synthetic ordinary notes only. No disk store, passwords, UI, sync or native bridge.
// Run each size in a separate process to isolate heap and search caches.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as C from '../Alcove/web/crypto.js';

const sizes = process.argv.slice(2);
if (!process.env.ALCOVE_BENCH_CHILD) {
  for (const size of sizes.length ? sizes : [1000, 10000, 100000]) {
    assert(Number.isSafeInteger(+size) && +size > 0 && +size <= 100000);
    execFileSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), String(+size)],
      { stdio: 'inherit', env: { ...process.env, ALCOVE_BENCH_CHILD: '1' } });
  }
  process.exit(0);
}
const count = Number(sizes[0]);
assert(await C.loadSodium(), 'Requires bundled libsodium');
const cipher = await C.makeCipher('xchacha20poly1305', C.rand(32));
const rows = new Map();
const store = {
  ids: async () => [...rows.keys()],
  some: async ids => ids.map(id => rows.get(id))
};

// Extract only the named top-level declarations to avoid booting the DOM app.
// Fail loudly if their layout changes. Never evaluate fixture content.
const source = readFileSync(new URL('../Alcove/web/app.js', import.meta.url), 'utf8');
function declaration(name) {
  const matches = [...source.matchAll(new RegExp('^(?:async )?(?:class|function) ' + name + '\\b[^]*?^}', 'gm'))];
  assert.equal(matches.length, 1, 'Check app.js declaration for ' + name);
  return matches[0][0];
}
const functions = ['ItemMap', 'eachRecord', 'slim', 'loadAll', 'haystack', 'filtered'];
const makeApp = new Function('C', 'cipher', 'store', functions.map(declaration).join('\n') + `
  const items = new ItemMap(), opened = new Map(), lastSave = new Map(), hayCache = new WeakMap();
  const notes = () => items.ofType('note'), settings = () => null, isTpl = () => false;
  const readIndex = async () => new Map(), view = {kind:'notes'};
  const toast = message => { throw Error(message); };
  let openedSize, lazy, q;
  return { loadAll, items, search(term) { q = term; return filtered(); } };
`);
const app = makeApp(C, cipher, store);
const ms = n => +n.toFixed(2);
try {
  for (let i = 0; i < count; i++) {
    const id = String(i);
    const text = 'Weekly planning and project updates. '.repeat(12) + (i % 100 === 0 ? 'orchid' : 'sage');
    const note = { id, type:'note', title:'Entry ' + i, text, html:'<p>' + text + '</p>', updatedAt:i };
    rows.set(id, await C.sealJSON(cipher, note, C.itemAD(id)));
  }
  global.gc();
  const before = process.memoryUsage().heapUsed;
  const start = performance.now();
  await app.loadAll();
  const loadMs = ms(performance.now() - start);
  assert.equal(app.items.size, count);
  global.gc();
  const loadedHeapDeltaMiB = ms((process.memoryUsage().heapUsed - before) / 1048576);
  function query(term, expected) {
    const t = performance.now();
    const hits = app.search(term);
    const elapsed = performance.now() - t;
    assert.equal(hits.length, expected);
    return elapsed;
  }
  const rare = Math.ceil(count / 100);
  const firstSearchMs = ms(query('ORCHID planning', rare));
  const warmMedianMs = {};
  for (const [term, hits] of [['orchid planning', rare], ['weekly', count], ['missing', 0]]) {
    const samples = Array.from({length:11}, () => query(term, hits));
    warmMedianMs[term] = ms(samples.sort((a,b) => a-b)[5]);
  }
  console.log(JSON.stringify({node:process.version, platform:process.platform, count,
    loadMs, loadedHeapDeltaMiB, firstSearchMs, warmMedianMs}));
} finally {
  cipher.wipe();
}
