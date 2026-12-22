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
const packet = {key,ring,token:'once',count:1,records:[{id:rec.id,record:JSON.stringify(rec)}]};
const run = Function('C','response','existing','verifiedBackupItems','fault',`
  let keyring, cipher, saved = false, entered = false, calls = [], lockMode = 'setup';
  const field = {}, button = {dataset:{}, innerHTML:'Get Started'};
  const $ = selector => selector === '#go' ? button : field;
  ${section('function busy(on, label)', 'async function loadAll')}
  const store = {getMeta: async () => existing, all: async () => []};
  const syncH = () => ({postMessage: async ({op,token}) => {
    calls.push(op);
    if (op === 'cloudRestore') return response;
    if (op !== 'cloudCommit' || token !== 'once' || fault === 'commit') throw Error('interrupted');
    saved = true; return true;
  }});
  const devH = () => ({postMessage: async msg => { calls.push(msg.op); return msg.presence && fault !== 'device'; }});
  const devStatus = async () => {}, loadAll = async () => {}, enterApp = () => {entered = true;};
  ${section('const cloudCall =', 'async function cloudHistory')}
  return recoverLibrary().then(() => ({calls, saved, entered}));
`);
const success = {calls:['cloudRestore','save','cloudCommit'],saved:true,entered:true};
assert.deepEqual(await run(C,packet,false,verify),success);
for (const patch of [{count:2},{ring:'{}'},{ring:JSON.stringify(other.keyring)},{ring:'bad'},
  {count:0,records:[]},{token:null},{records:[{id:'other',record:JSON.stringify(rec)}]},
  {records:[{id:rec.id,record:JSON.stringify({...rec,c:'AAAA'})}]},
  {count:2,records:[...packet.records,...packet.records]}]) {
  assert.deepEqual(await run(C,{...packet,...patch},false,verify), {calls:['cloudRestore'],saved:false,entered:false});
}
assert.deepEqual(await run(C,packet,true,verify),{calls:['cloudRestore'],saved:false,entered:false});
for (const fault of ['device','commit']) {
  const result = await run(C,packet,false,verify,fault);
  assert(!result.entered && !result.saved);
}
console.log('Recovery rejects incomplete, damaged, duplicate, mismatched and interrupted imports.');
