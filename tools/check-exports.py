from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from functools import partial
from pathlib import Path
import zipfile,base64,io,os
fixture = r'''window.testAPI = {
async start(password) {
const r=password?await C.createKeyring('Outer-Example-456'):await C.createDeviceKeyring();
cipher=r.cipher;keyring=r.keyring;await store.setMeta('keyring',keyring);
save({type:"settings", id:C.uid(),sort:"edited",vaultTimeout:10,trashDays:7,autolock:0});
window.captures=[];window.webkit={messageHandlers:{folioSave:{postMessage:async msg=>{captures.push(msg);return true}}}};
const tag=addFileRecord('photo.png','image/png',fromB64(window.picture)), pdf=addFileRecord('paper.pdf','application/pdf',fromB64(window.pdf)), txt=addFileRecord('vault.txt','text/plain',new TextEncoder().encode('SECRET-FILE-BYTES'));
const n=blankNote({title:'PlainTitle',html:'<p>VisibleMarker</p>'+fileTag(tag)+fileTag(pdf)});
save(n);
const l=blankNote({title:'PrivateTitle',html:'<p>HiddenMarker</p>'+fileTag(txt),text:'HiddenMarker'});
save(l);
const v=await C.createVault('Vault-Example-456');save({id:C.uid(),type:'vault',...v.meta});vaultC=v.cipher;
sel=l.id;renderEditor();
await lockMenu(null,l);
if (!l.locked || !openLocked || items.has(txt.id)) throw Error('Vault lock failed');
await flush();
const originalPut = IDBObjectStore.prototype.put, beforeUnlock = JSON.stringify(await store.all());
let interrupted = false;
try {
  IDBObjectStore.prototype.put = function(row,...args) {
    if (row.id === l.id) { interrupted = true; throw Error('disk full'); }
    return originalPut.call(this,row,...args);
  };
  await unsealNote(l);
  throw Error('Expected rollback');
} catch (e) { if (!interrupted || !l.locked || JSON.stringify(await store.all()) !== beforeUnlock) throw Error('Incomplete rollback'); }
finally { IDBObjectStore.prototype.put = originalPut; }
body.insertAdjacentHTML('beforeend','<p>Still private</p>');
await commitBody();
let blocked=false;
try { await leafletHTML(l,{pw:'',exp:0}); } catch { blocked=true; }
if (!blocked) throw Error('Unprotected vault export');
await exportNote(l,'md');
await flush(); await portableZip(alive().filter(n=>!n.locked));await exportNote(n,'html');await saveFile('pw.html',await leafletHTML(n,{pw:'Share-Example-456',exp:0}));await saveFile('pw-locked.html',await leafletHTML(l,{pw:'Share-Example-456',exp:0}));lockVault(true);
return [l.locked,n.id,l.id,keyring.suite]
},
async importPage(){
  return runImport([new File([captures[3].text],'protected.html'),new File(['Public companion'],'public.md')]);
},
async protectedRoundTrip(){
  const vaultNotes = notes().filter(n=>n.locked);
  if(vaultNotes.length!==2) throw Error('Missing protected page');
  const n=vaultNotes.at(-1), d=await openVaultBody(vaultC,n.id,n.lockbox);
  if(!d.html.includes('Still private') || atob(d.files[0].data)!=='SECRET-FILE-BYTES') throw Error('Page data lost');
  const file=(name,data)=>new File([data],name);
  const md=file('locked.md','---\nlocked: true\n---\nPrivateBody\n![cover](cover.png)');
  const img=file('cover.png',fromB64(window.picture));
  const a=await runImport([md,img]);
  if(a.secured!==1 || a.files!==1) throw Error('Locked Markdown import failed');
  const locked=notes().at(-1), bodyData=await openVaultBody(vaultC,locked.id,locked.lockbox);
  if(!bodyData.html.includes('PrivateBody') || bodyData.files[0].data!==window.picture || items.has(bodyData.files[0].id)) throw Error('Vault image escaped');
  const forced=await runImport([file('book.txt','ForcedPrivate')],true);
  if(forced.secured!==1) throw Error('Vault import option ignored');
  await flush();
  const unsealed=JSON.stringify(await verifiedBackupItems({v:1,items:await store.all()},cipher));
  if(['HiddenMarker','PrivateBody','ForcedPrivate','vault.txt',btoa('SECRET-FILE-BYTES')].some(v=>unsealed.includes(v))) throw Error('Vault data outside lockbox');
  const basic=await runImport([file('normal.html',captures[1].text)]);
  const names=fileRefsIn(notes().at(-1).html).map(id=>items.get(id).name);
  if(basic.files!==2 || names.join()!=='photo.png,paper.pdf') throw Error('Attachment names changed');
  const x=file('first.md','First version'), y=file('second.md','Second');
  await runImport([x,y]);
  const old=notes().at(-2); old.html='<p>Local edit</p>'; save(old);
  const changed=await runImport([x,file('second.md','Revision')]);
  if(changed.duplicates!==1 || changed.revisions!==1 || changed.notes!==1 || !old.html.includes('Local edit')) throw Error('Partial import overwrote edits');
  const partial=await runImport([x]);
  if(partial.notes || partial.duplicates!==1) throw Error('Duplicate subset');
  const mixed=await runImport([file('test.nnbackup',JSON.stringify([{id:'1',type:'note',title:'One',locked:true},{id:'2',type:'note',title:'Two',contentId:'3'},{id:'3',type:'content',data:'Readable'}]))]);
  if(mixed.notes!==1 || mixed.locked!==1) throw Error('Wrong protected Notesnook count');
  const encrypted=await runImport([file('notes.nnbackup','{"encrypted":true}')]);
  if(encrypted.notes || !encrypted.encrypted) throw Error('Encrypted backup accepted');
  const corrupted=fromB64(captures[0].b64); corrupted[55]^=1;
  let refused=false;
  try { await runImport([file('damaged.zip',corrupted)]); } catch { refused=true; }
  if(!refused) throw Error('Damaged ZIP accepted');
  lockVault();
  return !vaultC && !openLocked && !body.innerHTML;
},
async migration(){
  vaultC=await C.openVault(vaultMeta(),'Vault-Example-456');
  const f=addFileRecord('legacy.txt','text/plain',new Uint8Array([1,2,3]));
  const n=blankNote({locked:true,fileRefs:[f.id]});
  n.lockbox=await C.sealJSON(vaultC,{html:fileTag(f),text:'legacy'},C.lockAD(n.id));
  save(n); await flush(); sel=n.id;
  const del=store.del;
  store.del=async()=>{throw Error('disk full')};
  await openLockedNote(n);
  store.del=del;
  if (!n.fileRefs || !openLocked?.readOnly) throw Error('Interrupted migration');
  await openLockedNote(n);
  const d=await openVaultBody(vaultC,n.id,n.lockbox);
  if (d.files[0].data!==f.data || items.has(f.id) || n.fileRefs) throw Error('Migration failed');
  const shared=addFileRecord('shared.txt','text/plain',new Uint8Array([2]));
  const a=blankNote({html:fileTag(shared)}), b=blankNote({html:fileTag(shared)});
  save(a);save(b);await lockMenu(null,a);
  return !a.locked && items.has(shared.id);
},
async backup(){await exportBackup()},
async inspect(raw,pw){
const b=JSON.parse(raw),k=await C.openKeyring(b.keyring,pw);
const list=await verifiedBackupItems(b,k);
let rejected=false;
try{await verifiedBackupItems({...b,items:b.items.slice(1)},k)}catch{rejected=true}
if (!rejected) throw Error('Truncation accepted');
const locked=list.find(x=>x.locked), vm=list.find(x=>x.type==='vault');
let wrong=false;try{await C.openVault(vm,'incorrect')}catch{wrong=true}
return {wrong,bodyVisible:JSON.stringify(list).includes('HiddenMarker'),fileVisible:list.some(x=>x.type==='file'&&atob(x.data||'')==='SECRET-FILE-BYTES'),title:locked.title,refs:locked.fileRefs};
},
async restored(){
const vc=await C.openVault(vaultMeta(),'Vault-Example-456');
const l=notes().find(x=>x.locked), n=notes().find(x=>x.title==='PlainTitle'),d=await openVaultBody(vc,l.id,l.lockbox);
const whole=new Map();for(const id of fileRefsIn(n.html)) whole.set(id,await fullItem(id));
return [d.html,n.html,[...fileRefsIn(n.html),...fileRefsIn(d.html)].map(id=>[...(f=>[f.name,f.data])(d.files?.find(x=>x.id===id)||whole.get(id))])]
},
async testZip(){
const f=document.querySelector('#fixture').files[0];let r=await runImport([f]);return [r.notes,r.files,notes().filter(n=>n.title==='Notebook sample').map(n=>[n.tags.length,n.html])];
},
async failSave(){const fn=store.put;store.put=async()=>{throw Error('simulated storage failure')};save(blankNote({title:'PendingTest',html:'<p>Unsaved</p>'}));await exportBackup();store.put=fn;return [captures.length,dirty.size]},
ready:()=>!!store && hasSodium
};
'''
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='Alcove/web'))
Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/'%server.server_port
pic='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
pdf=base64.b64encode(b'%PDF-1.4\n'+bytes(range(256))*5000+b'\n%%EOF').decode()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 def page():
  p=b.new_page();p.set_default_timeout(6000);p.on('pageerror',lambda e:print('PAGE',str(e)[:140]))
  p.route('**/app.js',lambda r:r.fulfill(content_type='application/javascript',body=Path('Alcove/web/app.js').read_text()+'\n'+fixture))
  p.goto(url);p.wait_for_function('()=>window.testAPI?.ready() && document.querySelector("#go") !== null');return p
 for password in [True,False]:
  p=page();p.evaluate('args=>Object.assign(window,args)&&true',{'picture':pic,'pdf':pdf})
  print('started',p.evaluate('arg=>testAPI.start(arg)',password))
  if password:p.evaluate('testAPI.backup()')
  else:
   p.evaluate('void testAPI.backup()')
   for k in 'ab':p.locator('#f_'+k).fill('Outer-Example-456')
   p.locator('#scrim .primary').click()
  p.wait_for_function('()=>captures.length===5')
  messages=p.evaluate('captures')
  raw=base64.b64decode(messages[0]['b64'])
  z=zipfile.ZipFile(io.BytesIO(raw))
  assert not z.testzip() and len(z.namelist())==3
  assert z.read('assets/1/photo.png')==base64.b64decode(pic)
  assert z.read('assets/2/paper.pdf')==base64.b64decode(pdf)
  md=z.read('Notes/PlainTitle 1.md').decode()
  h,web,vweb,backup=[x['text'] for x in messages[1:]]
  assert pic in h and pdf in h
  p.evaluate('document.body.insertAdjacentHTML("beforeend",\'<input type="file" id="fixture">\')')
  p.set_input_files('#fixture',{'name':'notes.zip','mimeType':'application/zip','buffer':raw})
  assert p.evaluate('testAPI.testZip()')[:2]==[1,2]
  assert p.evaluate('testAPI.testZip()')[:2]==[0,0]
  assert 'VisibleMarker' in md and 'HiddenMarker' not in md and 'paper.pdf' in md and pdf not in md
  print('ZIP files verified, locked omitted. HTML embeds image?',pic in h,'includes PDF?',pdf in h)
  assert all(s not in backup for s in ['PlainTitle','HiddenMarker','PrivateTitle','vault.txt',pic,pdf,'Outer-Example-456'])
  result=p.evaluate('raw=>testAPI.inspect(raw,"Outer-Example-456")',backup)
  assert result['wrong'] and not result['fileVisible'] and not result['bodyVisible']
  for i,html in enumerate([web,vweb]):
   assert 'VisibleMarker' not in html and 'HiddenMarker' not in html
   w=b.new_page();w.set_default_timeout(4000);w.route('**/pw.html',lambda r:r.fulfill(body=html,content_type='text/html'));w.goto(url+'pw.html')
   w.fill('#p','wrong');w.click('button');w.wait_for_selector('#e:not(:empty)');assert not w.locator('article').count()
   w.fill('#p','Share-Example-456');w.click('button');w.wait_for_selector('article')
   assert w.locator('a[download]').get_attribute('href').split(',')[1]==(pdf if i==0 else base64.b64encode(b'SECRET-FILE-BYTES').decode())
   print('web',i,w.inner_text('article')[:100],w.locator('img').count());w.close()
  q=page()
  with q.expect_file_chooser() as chooser:q.click('#restore')
  chooser.value.set_files({'name':'backup.json','mimeType':'application/json','buffer':backup.encode()})
  q.fill('#f_pw','wrong');q.click('#scrim .primary');q.wait_for_function('()=>document.querySelector("[data-msg]").textContent.length>0')
  q.fill('#f_pw','Outer-Example-456');q.click('#scrim .primary');q.wait_for_selector('#lock',state='hidden')
  a,c,files=q.evaluate('testAPI.restored()')
  assert 'Still private' in a and 'HiddenMarker' in a and 'VisibleMarker' in c
  assert dict(files)=={'photo.png':pic,'paper.pdf':pdf,'vault.txt':base64.b64encode(b'SECRET-FILE-BYTES').decode()}
  print('RESTORE OK, exact files',[(n,len(base64.b64decode(v))) for n,v in files]);q.close()
  if password:
   p.evaluate('void (window.importResult=testAPI.importPage())')
   p.click('#scrim [data-x]')
   skipped=p.evaluate('window.importResult')
   assert skipped['notes']==1 and skipped['cancelled']==1
   p.evaluate('void (window.importResult=testAPI.importPage())')
   p.fill('#f_pagePassword','wrong')
   p.click('#scrim .primary')
   p.wait_for_function('()=>document.querySelector("[data-msg]").textContent.length>0')
   p.fill('#f_pagePassword','Share-Example-456')
   p.click('#scrim .primary')
   p.fill('#f_a','Outer-Example-456')
   p.click('#scrim .primary')
   p.wait_for_function('()=>document.querySelector("[data-msg]").textContent.length>0')
   p.fill('#f_a','Vault-Example-456')
   p.click('#scrim .primary')
   retried=p.evaluate('window.importResult')
   assert retried['secured']==1 and retried['duplicates']==1 and retried['notes']==1
   assert p.evaluate('testAPI.protectedRoundTrip()')
   print('Protected imports, attachment names, partial duplicates, Notesnook and CRC checks passed')
  assert p.evaluate('testAPI.migration()')
  if password: assert p.evaluate('testAPI.failSave()')[0]==5
  p.close()
