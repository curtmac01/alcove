// Run with Node 22+ from the repository root. Exercise real crypto and mock only the native bridge.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = path => readFileSync(new URL('../Alcove/web/' + path, import.meta.url), 'utf8');
const C = await import('data:text/javascript;base64,' + Buffer.from(source('crypto.js')).toString('base64'));
const app = source('app.js');
const section = (a,b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
const library = await C.createDeviceKeyring();
const other = await C.createDeviceKeyring();
const key = C.b64e(library.cipher.exportRaw());
const ring = JSON.stringify(library.keyring);
const note = { id: 'test', type: 'note', title: 'Private title' };
const rec = { id: note.id, ...await C.sealJSON(library.cipher, note, C.itemAD(note.id)) };
assert(!JSON.stringify(rec).includes(note.title));
const verify = Function('C', section('async function verifiedBackupItems', 'async function restoreFromStart') + 'return verifiedBackupItems')(C);
assert.deepEqual(await verify({v:1,items:[rec]}, library.cipher), [note]);
for (const items of [[], [rec,rec], [{...rec,id:'changed'}], [{...rec,c:'AAAA'}]]) {
  await assert.rejects(verify({v:1,items},library.cipher));
}
const run = Function('C','response','existing',`
  let keyring, cipher, saved = false, entered = false, calls = [], lockMode = 'setup';
  const field = {}, $ = () => field;
  const store = {getMeta: async () => existing, all: async () => saved ? [{}] : [],
    setMeta: async (_, kr) => { saved = !!kr; }};
  const syncH = () => ({postMessage: async ({op}) => { calls.push(op); return op === 'cloudRestore' ? response : {}; }});
  const devH = () => ({postMessage: async msg => { calls.push(msg.op); return msg.presence; }});
  const devStatus = async () => {}, loadAll = async () => {}, enterApp = () => {entered = true;};
  ${section('const cloudCall =', 'async function cloudHistory')}
  return recoverLibrary().then(() => ({calls, saved, entered}));
`);
assert.deepEqual(await run(C,{key,ring}), {calls:['cloudRestore','save','cloudEnroll'],saved:true,entered:true});
for (const [response, existing] of [[{key,ring},true],[{key,ring:'{}'}],[{key,ring:JSON.stringify(other.keyring)}],[{key,ring:'bad'}]]) {
  assert.deepEqual(await run(C,response,existing), {calls:['cloudRestore'],saved:false,entered:false});
}
console.log('Cloud recovery, wrong keys, occupied device, corrupt snapshots and duplicate record checks passed.');
