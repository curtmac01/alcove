"""Attachments and versions stay on disk until needed. Uses made-up notes and a stand-in for the apps' SQLite store.
Run: python tools/check-on-demand.py [stubs] [sync] [backup] [import] [snapshot] [speed]
"""
import base64, hashlib, io, json, os, sys, tempfile, time, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

WEB = Path(os.environ.get('WEB') or Path(__file__).resolve().parents[1] / 'Alcove/web')
PARTS = sys.argv[1:] or ['stubs', 'sync', 'backup', 'import', 'snapshot', 'speed']
PIC = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
# Records are kept as text by id, like the database. `reads` lists ids whose contents were read; `biggest` is the largest answer.
BRIDGE = '''
window.db = {meta:{}, items:new Map(), reads:[], biggest:0, puts:[], failPut:null};
window.saved = []; window.cloud = {}; let part = null;
window.webkit = {messageHandlers:{
  folioStore:{postMessage: async m => {
    switch (m.op) {
      case 'getMeta': return db.meta[m.k] ?? null;
      case 'setMeta': db.meta[m.k] = m.v; return null;
      case 'all': if (window.oldApp) return [...db.items.values()]; throw Error('The whole library was read at once');
      case 'ids': if (window.oldApp) throw Error('Unknown store call: ids'); return [...db.items.keys()];
      case 'some': { const out = []; let n = 0; for (const id of m.ids) { const r = db.items.get(id) ?? null; db.reads.push(id); out.push(r); n += r?.length || 0; if (n >= 8388608) break; }
        db.biggest = Math.max(db.biggest, n); return out; }
      case 'replaceLocked': {
        if (JSON.parse(db.items.get(m.id)).n !== m.nonce) throw Error('stale note');
        const next = new Map(db.items);
        for (const row of m.rows) {
          if (db.failPut?.(row)) throw Error('disk full');
          next.set(row.id, row.rec);
        }
        db.items = next;
        return true;
      }
      case 'put': if (db.failPut?.(m)) throw Error('disk full'); db.items.set(m.id, m.rec); db.puts.push(m.id); return null;
      case 'del': db.items.delete(m.id); return null;
    }
    throw Error('Unknown store call: ' + m.op);
  }},
  folioSave:{postMessage: async m => {
    if (m.op === 'begin') part = [];
    else if (m.op === 'write') part.push(m.text != null ? m.text : Uint8Array.from(atob(m.b64), c => c.charCodeAt(0)));
    else if (m.op === 'end') { saved.push(new File(part, m.name)); part = null; }
    else if (m.op === 'cancel') { part = null; saved.push(null); }
    else saved.push(new File([m.text ?? Uint8Array.from(atob(m.b64), c => c.charCodeAt(0))], m.name));
    return true;
  }}
}};
'''
API = '''
window.qa = {C, items, all, notes, save, removeItem, flush, saveIndex, blankNote, addFileRecord, fileTag, fullItem, loadAll, go, renderAll, lock, touch,
  snapshot, versionsOf, showHistory, sealNote, unsealNote, lockMenu, exportBackup, openBackup, backupChecker, restoreBackup, portableZip, exportNote, runImport, gcFiles, cloudHistory, commitBody,
  ready: () => !!store && hasSodium, lastActive: () => lastActive,
  async start() { const r = await C.createKeyring('Test-Example-456'); cipher = r.cipher; keyring = r.keyring; await store.setMeta('keyring', keyring); await loadAll(); enterApp(); await flush(); },
  open: id => { sel = id; loadedId = null; openLocked = null; renderAll(); },
  setVault: async () => { const v = await C.createVault('Vault-Example-456'); save({id:C.uid(), type:'vault', ...v.meta}); vaultC = v.cipher; },
  // Close and open again: memory is emptied, storage is all that's left.
  async reopen() { await saveIndex(); db.reads = []; db.biggest = 0; await loadAll(); return db.reads.length; },
  held: () => [...items.values()].reduce((n, o) => n + (o.data || o.type === 'version' && o.html || '').length, 0),
  other: (o) => C.sealJSON(cipher, o, C.itemAD(o.id)).then(b => JSON.stringify({id:o.id, ...b})),
  vault: () => vaultC, openLocked: () => openLocked, waitPictures: () => hydrate(), sel: () => sel,
};
'''


def until(p, expr, seconds=30):
    end = time.time() + seconds
    while not p.evaluate(expr):
        if time.time() > end:
            raise AssertionError('Timed out waiting for ' + expr + ' / ' + str(p.evaluate("document.querySelector('#toasts')?.textContent")))
        p.wait_for_timeout(50)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    errors = []

    def start(old=False, make=True):
        p = browser.new_page(viewport=dict(width=1440, height=900))
        p.set_default_timeout(15000)
        p.on('pageerror', lambda e: errors.append(str(e)))

        def serve(r):
            name = r.request.url.split('alcove.localhost/')[1].split('?')[0] or 'index.html'
            if name == 'app.js':
                return r.fulfill(body=(WEB / name).read_text() + API, content_type='text/javascript')
            r.fulfill(path=WEB / name)
        p.route('**/*', serve)
        p.add_init_script(BRIDGE + ('window.oldApp=true;' if old else ''))
        p.goto('http://alcove.localhost/')
        until(p, 'window.qa?.ready()')
        if make:
            p.evaluate('qa.start()')
        return p

    def seed(p, files=3, size=300000):
        return p.evaluate('''async ([count, size]) => { const out = [];
          for (let i = 0; i < count; i++) {
            const u = new Uint8Array(size); for (let k = 0; k < size; k += 65536) crypto.getRandomValues(u.subarray(k, k + 65536));
            const f = qa.addFileRecord('doc' + i + '.pdf', 'application/pdf', u), n = qa.blankNote({title:'With file ' + i, html:'<p>text ' + i + '</p>' + qa.fileTag(f), text:'text ' + i});
            qa.save(n); out.push([n.id, f.id, f.data.slice(0, 60)]);
          }
          await qa.flush(); return out; }''', [files, size])

    def stubs():
        p = start()
        d = seed(p)
        assert p.evaluate('qa.held()') == 0, 'saved attachments stayed in memory'
        before = p.evaluate('Object.fromEntries(db.items)')
        # An update from an older version: no index yet. Everything is read once and nothing is rewritten.
        p.evaluate('delete db.meta.lazyIndex; db.puts = []; undefined')
        assert p.evaluate('qa.loadAll().then(() => db.reads.length)') >= len(before)
        assert p.evaluate('Object.fromEntries(db.items)') == before and p.evaluate('db.puts.length') == 0
        reads = p.evaluate('qa.reopen()')
        assert reads == len(before) - 3, (reads, len(before))
        assert 'doc0' not in p.evaluate('JSON.stringify(db.meta)'), 'index is readable'
        # Whole attachments come back intact on demand, and a stub never overwrites one.
        for n, f, head in d:
            assert p.evaluate('id => qa.items.get(id).stub && !qa.items.get(id).data', f)
            assert p.evaluate('id => qa.fullItem(id).then(f => f.data.slice(0, 60))', f) == head
        p.evaluate('async () => { for (const f of qa.all("file")) qa.save(f); await qa.flush(); }')
        assert p.evaluate('Object.fromEntries(db.items)') == before, 'a stub was written over an attachment'
        # Interrupted first start, a missing index entry, a deleted record and a damaged index all mend themselves.
        p.evaluate('''async id => { let n = 0; const h = webkit.messageHandlers.folioStore, real = h.postMessage; delete db.meta.lazyIndex;
          h.postMessage = m => { if (m.op === 'some' && n++) throw Error('closed'); return real(m); };
          const w = db.items; db.items = new Map([...w, ...Array.from({length:3}, (_, i) => ['x' + i, 'y'.repeat(5e6)])].map(x => x));
          await qa.loadAll().catch(() => {}); h.postMessage = real; db.items = w; await qa.loadAll(); }''', d[0][1])
        assert p.evaluate('[qa.all("file").length, qa.notes().filter(n => n.title.startsWith("With file")).length]') == [3, 3]
        p.evaluate('db.items.delete(%s)' % json.dumps(d[2][1]))
        p.evaluate('qa.reopen()')
        assert p.evaluate('qa.all("file").length') == 2
        p.evaluate('''db.meta.lazyIndex = '{"n":"AAAA","c":"AAAA"}'; undefined''')
        p.evaluate('qa.loadAll()')
        assert p.evaluate('qa.all("file").length') == 2
        # A save that fails keeps the data until it works.
        r = p.evaluate('''async () => { db.failPut = m => m.rec.length > 100000; const f = qa.addFileRecord('late.pdf', 'application/pdf', new Uint8Array(200000).fill(7));
          const first = await qa.flush(), kept = !!qa.items.get(f.id).data; db.failPut = null; const second = await qa.flush();
          return [first, kept, second, !!qa.items.get(f.id).stub, (await qa.fullItem(f.id)).data.length]; }''')
        assert r == [False, True, True, True, 266668], r
        # A picture shows when its note opens.
        p.evaluate('''async pic => { const f = qa.addFileRecord('a.png', 'image/png', Uint8Array.from(atob(pic), c => c.charCodeAt(0))), n = qa.blankNote({title:'Pic', html:'<p>p</p>' + qa.fileTag(f), text:'p'});
          qa.save(n); await qa.flush(); await qa.reopen(); window.picNote = n.id; qa.open(n.id); }''', PIC)
        until(p, "document.querySelector('#body img')?.naturalWidth === 1")
        # Versions: loaded only when opened, not duplicated, restored with the right text.
        r = p.evaluate('''async () => { const n = qa.blankNote({title:'V', html:'<p>first words</p>', text:'first words'}); qa.save(n); qa.snapshot(n, true); await qa.flush();
          const v = qa.versionsOf(n.id)[0]; qa.snapshot(n, true); const same = qa.versionsOf(n.id).length; n.html = '<p>second</p>'; qa.touch(n); qa.snapshot(n, true); await qa.flush();
          await qa.reopen(); window.vn = n.id; qa.open(n.id); return [!!v.stub, v.html ?? null, v.words, same, qa.versionsOf(n.id).length]; }''')
        assert r == [True, None, 2, 1, 2], r
        p.evaluate('void qa.showHistory(qa.items.get(vn))')
        p.wait_for_selector('.vh-list [data-v]')
        p.click('.vh-list [data-v]:has-text("2 words")')
        until(p, "document.querySelector('.vh-body').textContent === 'first words'")
        p.click('.dlg .btn.primary')
        until(p, "qa.items.get(vn).html === '<p>first words</p>'")
        # Locking a note takes its files into the vault and out of the ordinary records, and unlocking brings them back.
        r = p.evaluate('''async id => { await qa.setVault(); await qa.reopen(); const n = qa.items.get(id[0]); qa.open(id[0]); await qa.sealNote(n, n, qa.vault());
          const gone = !qa.items.has(id[1]) && !db.items.has(id[1]); return [n.locked, gone]; }''', d[0])
        assert r == [True, True], r
        for fail_note in [False, True]:
            assert p.evaluate('''async ([id,failNote]) => {
              await qa.flush();
              const n = qa.items.get(id), box = n.lockbox, before = JSON.stringify([...db.items]);
              db.failPut = row => (row.id === id) === failNote;
              try { await qa.unsealNote(n); return false; }
              catch { return n.locked && box === n.lockbox && before === JSON.stringify([...db.items]); }
              finally { db.failPut = null; }
            }''', [d[0][0], fail_note])
        p.evaluate('id => { qa.open(id); void qa.lockMenu(document.querySelector("#edicons") || document.body, qa.items.get(id)); }', d[0][0])
        p.click('text=Remove Lock')
        until(p, '!qa.items.get(%s).locked' % json.dumps(d[0][0]))
        r = p.evaluate('''async id => { await qa.flush(); const n = qa.items.get(id), f = n.html.match(/data-file="([^"]+)"/)[1]; return (await qa.fullItem(f)).data.slice(0, 60); }''', d[0][0])
        assert r == d[0][2]
        # Files used only by an earlier version are kept.
        r = p.evaluate('''async () => { const f = qa.addFileRecord('v.pdf','application/pdf',new Uint8Array(9)), g = qa.addFileRecord('w.pdf','application/pdf',new Uint8Array(9)), n = qa.blankNote({title:'Old file', html:qa.fileTag(f), text:''});
          qa.save(n); qa.snapshot(n, true); n.html = '<p>none</p>'; qa.save(n); await qa.flush(); await qa.reopen(); db.meta.gcUnused = JSON.stringify(JSON.stringify({[f.id]:1,[g.id]:1})); await qa.gcFiles(); return [qa.items.has(f.id), qa.items.has(g.id)]; }''')
        assert r == [True, False], r
        # An app from before this version still works, with everything in memory.
        o = start(old=True)
        seed(o, 1, 1000)
        assert o.evaluate('qa.held()') > 1000
        o.evaluate('qa.loadAll()')
        assert o.evaluate('qa.all("file").length') == 1 and o.evaluate('qa.held()') > 1000
        print('ok on demand: index, versions, vault, interrupted start, old apps')

    def sync():
        p = start()
        d = seed(p, 3, 200000)
        # Another device changes one note and adds a note with a file. Only those records are read.
        r = p.evaluate('''async id => { const n = {...qa.items.get(id), title:'Changed there', updatedAt:Date.now()}, f = {id:'newfile', type:'file', name:'n.pdf', mime:'application/pdf', size:3, data:'AQID', createdAt:1},
            m = {...n, id:'newnote', title:'New there', html:'<a class="attach" data-file="newfile">n.pdf</a>'};
          for (const o of [n, f, m]) db.items.set(o.id, await qa.other(o)); db.items.delete('nothere'); db.reads = [];
          await folioSyncChanged([id, 'newfile', 'newnote', 'nothere'], false, []);
          return [db.reads.length, qa.items.get(id).title, qa.items.get('newnote').title, qa.items.get('newfile').stub, (await qa.fullItem('newfile')).data]; }''', d[0][0])
        assert r == [4, 'Changed there', 'New there', True, 'AQID'], r
        # Typing that isn't saved yet, or was saved while the change was being read, is never replaced by the older copy.
        r = p.evaluate('''async id => { const n = qa.items.get(id); const there = await qa.other({...n, title:'Older copy'});
          const h = webkit.messageHandlers.folioStore, real = h.postMessage; let mode = 0;
          h.postMessage = async m => { if (m.op === 'some' && mode) { mode = 0; const mine = db.items.get(id); const r = [there]; n.title = 'Typed here'; qa.save(n); await qa.flush(); return r; } return real(m); };
          mode = 1; await folioSyncChanged([id], false, []); const a = qa.items.get(id).title;
          n.title = 'Unsaved'; qa.save(n); await folioSyncChanged([id], false, []); h.postMessage = real; await qa.flush(); return [a, qa.items.get(id).title]; }''', d[1][0])
        assert r == ['Typed here', 'Unsaved'], r
        # Both devices changed it: the other copy is offered.
        r = p.evaluate('''async id => { const n = qa.items.get(id); const rec = await qa.other({...n, html:'<p>rival</p>', title:'Rival'}); await folioSyncChanged([], false, [{id, rec}]); return qa.items.get(id).syncOthers.map(o => o.title); }''', d[2][0])
        assert r == ['Rival'], r
        r = p.evaluate('''async id => { db.items.delete(id); await folioSyncChanged([id], false, []); return qa.items.has(id); }''', d[2][1])
        assert r is False
        print('ok sync reads only what changed')

    def backup():
        p = start()
        d = seed(p, 6, 3000000)
        p.evaluate('qa.reopen()')
        p.evaluate('void qa.exportBackup()')
        until(p, 'saved.length === 1')
        assert p.evaluate('db.biggest') < 14e6, p.evaluate('db.biggest')
        raw = bytes(p.evaluate('saved[0].arrayBuffer().then(b => new TextDecoder().decode(b))'), 'utf8')
        b = json.loads(raw)
        assert b['v'] == 2 and list(b) == ['format', 'v', 'exportedAt', 'keyring', 'items', 'manifest']
        assert len(b['items']) == p.evaluate('qa.items.size')
        # The digest inside is still over the plain list, so older versions of Alcove can check it.
        r = p.evaluate('''async () => { const b = JSON.parse(await saved[0].text()), k = await qa.C.openKeyring(b.keyring, 'Test-Example-456'), m = await qa.C.openJSON(k, b.manifest, new TextEncoder().encode('alcove:backup:2'));
          return m.digest === String(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(b.items))))); }''')
        assert r is True
        with tempfile.TemporaryDirectory() as tmp:
            good, short, odd = (Path(tmp) / n for n in ('good.json', 'short.json', 'pretty.json'))
            good.write_bytes(raw)
            short.write_text(json.dumps({**b, 'items': b['items'][:-1]}, separators=(',', ':')))
            odd.write_text(json.dumps({k: b[k] for k in ('items', 'manifest', 'keyring', 'format', 'v')}, indent=1))
            for path, works in ((short, False), (good, True), (odd, True)):
                q = start(make=False)
                with q.expect_file_chooser() as fc:
                    q.click('#restore')
                fc.value.set_files(str(path))
                q.fill('[name=pw]', 'Test-Example-456')
                q.click('.dlg .btn.primary')
                if not works:
                    until(q, "/verification failed/.test(document.querySelector('#lockmsg').textContent)")
                    assert q.evaluate('db.items.size') == 0
                else:
                    until(q, '!!qa.items.size && !document.querySelector("#app").classList.contains("hidden")')
                    assert q.evaluate('id => qa.fullItem(id).then(f => f.data.slice(0, 60))', d[5][1]) == d[5][2]
                    assert q.evaluate('qa.held()') == 0
                q.close()
            # Merging into a library that already has notes keeps memory small too.
            q = start()
            n = q.evaluate('qa.items.size')
            with q.expect_file_chooser() as fc:
                q.evaluate('void qa.restoreBackup()')
            fc.value.set_files(str(good))
            q.fill('[name=pw]', 'Test-Example-456')
            q.click('.dlg .btn.primary')
            until(q, "qa.all('file').length === 6 && qa.all('file').every(f => f.stub)")
            assert q.evaluate('qa.items.size') > n and q.evaluate('id => qa.fullItem(id).then(f => f.data.slice(0, 60))', d[0][1]) == d[0][2]
        # A readable ZIP is written a file at a time and opens in ordinary tools.
        p.evaluate('void qa.portableZip(qa.notes().filter(n => !n.locked && n.title.startsWith("With file")))')
        until(p, 'saved.length === 2')
        data = base64.b64decode(p.evaluate('new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(",")[1]); f.readAsDataURL(saved[1]); })'))
        z = zipfile.ZipFile(io.BytesIO(data))
        assert z.testzip() is None and sum(i.file_size == 3000000 for i in z.infolist()) == 6 and sum(i.filename.endswith('.md') for i in z.infolist()) == 6
        # A damaged attachment stops a backup rather than leaving it out.
        p.evaluate('id => { db.items.set(id, db.items.get(id).replace(/"c":"..../, \'"c":"AAAA\')); void qa.exportBackup(); }', d[0][1])
        until(p, 'saved.length === 3')
        assert p.evaluate('saved[2]') is None
        print('ok backup, restore and ZIP in pieces')

    def imports():
        p = start()
        p.evaluate("document.body.insertAdjacentHTML('beforeend','<input type=file id=fx>')")
        with tempfile.TemporaryDirectory() as tmp:
            path, sums, MB = Path(tmp) / 'big.zip', {}, 1024 * 1024
            # 620 MB of attachments in one archive, mostly recordings, more than Alcove used to accept.
            with zipfile.ZipFile(path, 'w', zipfile.ZIP_STORED) as z:
                for i in range(31):
                    data = os.urandom(MB) * 20
                    sums[f'r{i}.m4a'] = hashlib.sha256(data).hexdigest()
                    z.writestr(f'Book/a/r{i}.m4a', data)
                    z.writestr(f'Book/Note {i}.md', f'---\ntitle: Note {i}\n---\n\n[r{i}.m4a](a/r{i}.m4a)\n')
            p.set_input_files('#fx', str(path))
            # Only hashes are kept by the stand-in, so the check itself doesn't fill memory.
            p.evaluate('''() => { window.sums = {}; window.peak = 0; const h = webkit.messageHandlers.folioStore, real = h.postMessage;
              h.postMessage = async m => { if (m.op === 'put' && m.rec.length > 1e6) { peak = Math.max(peak, qa.held()); sums[m.id] = m.rec.length; m = {...m, rec: 'gone'}; } return real(m); };
              window.result = null; void qa.runImport(document.querySelector('#fx').files).then(r => window.result = r, e => window.result = {error: e.message}); }''')
            p.wait_for_selector('[name=media]', timeout=30000)
            assert p.input_value('[name=media]') == 'all'
            p.click('.dlg .btn.primary')
            until(p, '!!window.result', 70)
            r = p.evaluate('window.result')
            assert (r.get('notes'), r.get('files'), r.get('missing'), r.get('large')) == (31, 31, 0, 0), r
            assert p.evaluate('qa.flush()') and p.evaluate('qa.held()') == 0
            assert p.evaluate('peak') <= 60 * MB, p.evaluate('peak')
            assert p.evaluate('Object.keys(sums).length') == 31
        print('ok 620 MB import, at most', round(p.evaluate('peak') / 1e6), 'MB of attachments in memory')

        # Contents survive exactly, the same export is recognised again, and a damaged one adds nothing.
        q = start()
        q.evaluate("document.body.insertAdjacentHTML('beforeend','<input type=file id=fx>')")
        payload = os.urandom(5000000)

        def archive(broken=False):
            out = io.BytesIO()
            with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
                z.writestr('B/One.md', '[a.pdf](x/a.pdf) and [b.pdf](x/b.pdf)')
                z.writestr('B/x/a.pdf', payload)
                z.writestr('B/x/b.pdf', b'small')
            raw = bytearray(out.getvalue())
            if broken:
                raw[len(raw) // 2] ^= 1
            return bytes(raw)
        run = "qa.runImport(document.querySelector('#fx').files).then(r => [r.notes, r.files, !!r.duplicate], e => e.message)"
        size = q.evaluate('qa.items.size')
        q.set_input_files('#fx', dict(name='b.zip', mimeType='application/zip', buffer=archive(True)))
        assert isinstance(q.evaluate(run), str) and q.evaluate('qa.items.size') == size
        q.set_input_files('#fx', dict(name='b.zip', mimeType='application/zip', buffer=archive()))
        assert q.evaluate(run) == [1, 2, False]
        assert q.evaluate(run) == [0, 0, True]
        got = q.evaluate('''async () => { await qa.flush(); await qa.reopen(); const f = await qa.fullItem(qa.all('file').find(f => f.name === 'a.pdf').id), u = Uint8Array.from(atob(f.data), c => c.charCodeAt(0));
          return [...new Uint8Array(await crypto.subtle.digest('SHA-256', u))].map(x => x.toString(16).padStart(2, '0')).join(''); }''')
        assert got == hashlib.sha256(payload).hexdigest()
        # Day One: photos are found by checksum name and saved after the notes that use them.
        day = io.BytesIO()
        with zipfile.ZipFile(day, 'w') as z:
            z.writestr('Journal.json', json.dumps({'entries': [{'creationDate': '2024-01-02T03:04:05Z', 'text': 'Hi ![](dayone-moment://P1)', 'photos': [{'identifier': 'P1', 'md5': 'abc'}]}]}))
            z.writestr('photos/abc.png', base64.b64decode(PIC))
        q.set_input_files('#fx', dict(name='d.zip', mimeType='application/zip', buffer=day.getvalue()))
        assert q.evaluate(run) == [1, 1, False]
        assert q.evaluate("qa.flush().then(async () => (await qa.fullItem(qa.all('file').find(f => f.name === 'abc.png').id)).data)") == PIC
        # Storage filling up stops the import with a clear message.
        q.evaluate('db.failPut = m => m.rec.length > 100000; undefined')
        full = io.BytesIO()
        with zipfile.ZipFile(full, 'w') as z:
            z.writestr('C/Two.md', '[a.pdf](x/a.pdf) [b.pdf](x/b.pdf) [c.pdf](x/c.pdf) [d.pdf](x/d.pdf)')
            for n in 'abcd':
                z.writestr(f'C/x/{n}.pdf', os.urandom(6000000))
        q.set_input_files('#fx', dict(name='c.zip', mimeType='application/zip', buffer=full.getvalue()))
        assert 'free storage' in q.evaluate(run)
        print('ok import contents, duplicates, damage, Day One and full storage')

    def snapshot():
        p = start()
        d = seed(p, 2, 400000)
        # A backup lists its attachment by fingerprint. The note and file are then deleted here.
        p.evaluate('''async ([note, file]) => { await qa.flush(); const items = [], shared = [], files = {};
          for (const [id, r] of db.items) if (r.length < 262144) items.push(JSON.parse(r)); else { shared.push({id, h:'h' + shared.length}); files['h' + (shared.length - 1)] = r; }
          window.asked = []; webkit.messageHandlers.folioSync = {postMessage: async m => { if (m.op === 'status') return {on:false}; asked.push(m.file || m.name || 'list'); if (m.file) return files[m.file]; return m.name ? {v:2, items, shared} : ['Alcove 2026-01-02 03.04.05', 'daily/20000']; }};
          qa.removeItem(note); qa.removeItem(file); await qa.flush(); asked = []; void qa.cloudHistory(); }''', d[0][:2])
        p.wait_for_selector('[name=name]')
        assert '(older daily snapshot)' in p.inner_text('[name=name]')
        p.click('.dlg .btn.primary')
        p.wait_for_selector('[name=note]')
        assert len(p.evaluate('asked')) == 3, p.evaluate('asked')  # the list, the backup, and only the attachment this library lost
        p.select_option('[name=note]', d[0][0])
        p.click('.dlg .btn.primary')
        until(p, "qa.notes().some(n => n.title === 'With file 0 copy')")
        until(p, 'qa.items.get(%s)?.stub' % json.dumps(d[0][1]))
        assert p.evaluate('id => qa.fullItem(id).then(f => f.data.slice(0, 60))', d[0][1]) == d[0][2]
        print('ok backup brings back a deleted note with its attachment')

    def speed():
        """Opening 5,590 made-up notes with 500 attachments (about 100 MB) and 2,000 versions."""
        p = start()
        p.evaluate('''async () => { const words = 'river stone quiet morning letter window garden paper silver thought '.split(' ');
          for (let i = 0; i < 5590; i++) { let t = ''; for (let k = 0; k < 180; k++) t += words[(i * 7 + k * 13) % 10] + ' '; qa.save(qa.blankNote({title:'Note ' + i, html:'<p>' + t + '</p>', text:t})); }
          for (let i = 0; i < 2000; i++) qa.save({id:qa.C.uid(), type:'version', noteId:'n' + i % 300, title:'x', html:'<p>' + words.join(' ').repeat(40) + '</p>', at:i, savedAt:i});
          const u = new Uint8Array(200000); crypto.getRandomValues(u.subarray(0, 65536));
          for (let i = 0; i < 500; i++) { qa.addFileRecord('f' + i, 'application/pdf', u); if (i % 50 === 49) await qa.flush(); }
          await qa.flush(); if (qa.saveIndex) await qa.saveIndex(); }''')
        first = p.evaluate('async () => { delete db.meta.lazyIndex; const t = performance.now(); await qa.loadAll(); return performance.now() - t; }')
        times = p.evaluate('async () => { const out = []; for (let i = 0; i < 3; i++) { const t = performance.now(); await qa.loadAll(); out.push(performance.now() - t); } return out; }')
        print('ok opening 5,590 notes: first start', round(first), 'ms, then', [round(t) for t in times], 'ms, attachments in memory', p.evaluate('qa.held()'))

    for name in PARTS:
        dict(stubs=stubs, sync=sync, backup=backup, snapshot=snapshot, speed=speed, **{'import': imports})[name]()
    browser.close()
    assert not errors, errors
