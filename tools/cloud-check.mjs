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
const line = a => app.slice(app.indexOf(a), app.indexOf('\n', app.indexOf(a)) + 1);
const checks = line('const b64Size =') + line('const fileRefsIn =') + section('function backupChecker(', 'async function restoreFromStart');
const verify = Function('C', checks + 'return verifiedBackupItems')(C);
assert.deepEqual(await verify({v:1,items:[rec]}, library.cipher), [note]);
for (const items of [[], [rec,rec], [{...rec,id:'changed'}], [{...rec,c:'AAAA'}]]) {
  await assert.rejects(verify({v:1,items},library.cipher));
}
const packet = {key,ring,token:'once',ids:[rec.id],records:[JSON.stringify(rec)]};
const run = Function('C','response','existing','fault',`
  let keyring, cipher, saved = false, entered = false, calls = [], lockMode = 'setup';
  const field = {dataset:{}}, $ = () => field;
  ${line("function busy(")}
  const store = {getMeta: async () => existing, ids: async () => []}, emptyStore = async () => !(await store.ids()).length;
  ${checks}
  const syncH = () => ({postMessage: async ({op,token,ids}) => {
    calls.push(op);
    if (op === 'cloudRestore') return response;
    if (op === 'cloudRecords') return response.records.slice(response.ids.indexOf(ids[0]), response.ids.indexOf(ids[0]) + 1);
    if (op !== 'cloudCommit' || token !== 'once' || fault === 'commit') throw Error('interrupted');
    saved = true; return true;
  }});
  const devH = () => ({postMessage: async msg => { calls.push(msg.op); return msg.presence && fault !== 'device'; }});
  const devStatus = async () => {}, loadAll = async () => {}, enterApp = () => {entered = true;};
  ${section('const cloudCall =', 'async function cloudHistory')}
  return recoverLibrary().then(() => ({calls, saved, entered}));
`);
const success = {calls:['cloudRestore','cloudRecords','save','cloudCommit'],saved:true,entered:true};
assert.deepEqual(await run(C,packet,false),success);
// Two records arrive in two batches, and a record deleted elsewhere is skipped.
const rec2 = { id: 'two', ...await C.sealJSON(library.cipher, {...note,id:'two'}, C.itemAD('two')) };
assert.deepEqual(await run(C,{...packet,ids:['test','gone','two'],records:[packet.records[0],null,JSON.stringify(rec2)]},false),
  {...success,calls:['cloudRestore','cloudRecords','cloudRecords','cloudRecords','save','cloudCommit']});
const refused = async (patch, existing) => { const r = await run(C,{...packet,...patch},existing); assert(!r.saved && !r.entered && !r.calls.includes('save'), JSON.stringify(patch)); };
for (const patch of [{ids:[]},{ids:null},{ring:'{}'},{ring:JSON.stringify(other.keyring)},{ring:'bad'},{token:null},{records:[]},
  {ids:['other']},{records:[JSON.stringify({...rec,c:'AAAA'})]},{records:[null]},
  {ids:['test','two'],records:[...packet.records,...packet.records]}]) await refused(patch,false);
await refused({},true);
for (const fault of ['device','commit']) {
  const result = await run(C,packet,false,fault);
  assert(!result.entered && !result.saved);
}
console.log('Recovery rejects incomplete, damaged, duplicate, mismatched and interrupted imports.');
