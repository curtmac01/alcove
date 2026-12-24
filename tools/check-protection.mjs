// Run with Node 22+ from the repository root.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../Alcove/web/crypto.js';
const src = readFileSync(new URL('../Alcove/web/app.js', import.meta.url), 'utf8');
function fn(name) {
  const start = src.indexOf('async function ' + name + '(');
  assert(start >= 0);
  return src.slice(start, src.indexOf('\n}', start) + 2);
}
const {cipher} = await C.createDeviceKeyring();
const record = async (id, value = id) => ({id, ...await C.sealJSON(cipher, {id:value,type:'note'}, C.itemAD(id))});
const a = await record('a'), b = await record('b');
// Everything a backup is read and checked with, up to the restore screen itself.
const checks = src.slice(src.indexOf('const b64Size ='), src.indexOf('\n', src.indexOf('const b64Size ='))) + '\n' +
  src.slice(src.indexOf('const fileRefsIn ='), src.indexOf('\n', src.indexOf('const fileRefsIn ='))) + '\n' +
  src.slice(src.indexOf('async function readBackup('), src.indexOf('async function restoreFromStart('));
const verify = Function('C', checks+';return verifiedBackupItems')(C);
const backup = items => ({v:1,items});
assert.equal((await verify(backup([a,b]),cipher)).length,2);
const wrong = (await C.createDeviceKeyring()).cipher;
await assert.rejects(verify(backup([a]),wrong));
wrong.wipe();
for (const items of [[], [null], [a,a], [a,{...b,c:'AAAA'}], [a,await record('b','x')]]) {
  await assert.rejects(verify(backup(items),cipher));
  let wiped = false; const field = {};
  const restore = Function('file','pickFile','dialog','C','store','$','hasSodium','busy',
    checks+fn('restoreFromStart')+';return restoreFromStart')(
    null,async()=>new File([JSON.stringify({format:'folio-backup',...{v:1},keyring:{wrap:{}},items})],'b.json'),async d=>{await d.fields.validate({pw:'test'});return true},
    {...C,openKeyring:async()=>({...cipher,wipe(){}})}, {wipe(){wiped=true}},()=>field,true,()=>{});
  await restore();
  assert.equal(wiped,false);
  assert.match(field.textContent,/verification failed/);
}
cipher.wipe();
for (const result of [true,false,'throw']) {
  const calls=[];
  const save=Function('dev','devSave',fn('saveProtectedDevice')+';return saveProtectedDevice')(
    {canPresence:true},async p=>{ calls.push(p); if(result==='throw')throw Error();return result; });
  assert.equal(await save(),result===true);
  assert.deepEqual(calls,[true]);
}
for (const name of ['startFresh','adoptDevice']) {
  assert.match(fn(name),/saveProtectedDevice/);
  assert.doesNotMatch(fn(name),/devSave\(false\)/);
}
console.log('Device protection and backup checks passed');
