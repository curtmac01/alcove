"""Combines two made-up libraries through stand-ins for the apps' database, Keychain and iCloud folder.
Real encryption is used throughout. Run: python tools/check-combine.py
"""
import json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1] / 'Alcove/web'
BRIDGE = '''
window.disk = window.fixture || {meta:{}, records:{}, key:null};   // this device, which outlives the page
window.icloud = window.remote || null; window.calls = []; window.staged = {}; window.fail = ''; window.log = [];
const boom = at => { if (fail === at) { fail = ''; throw Error('Test stopped at ' + at); } };
window.webkit = {messageHandlers:{
  folioDevice:{postMessage: async ({op, key, presence}) => {
    if (op === 'status') return {available:true, canPresence:true, stored:!!disk.key, presence:!!disk.key};
    if (op === 'save') { boom('save'); disk.key = key; return true; }
    if (op === 'load') return disk.key;
  }},
  folioBio:{postMessage: async () => ({available:true})},
  folioStore:{postMessage: async ({op, k, v, id, rec, ids}) => {
    if (op === 'setMeta') { disk.meta[k] = v; return null; }
    if (op === 'getMeta') return disk.meta[k] ?? null;
    if (op === 'put') { disk.records[id] = rec; return null; }
    if (op === 'del') { delete disk.records[id]; return null; }
    if (op === 'ids') return Object.keys(disk.records);
    if (op === 'some') return ids.map(i => disk.records[i] ?? null);
    if (op === 'stageClear') { staged = {}; return null; }
    if (op === 'stage') { boom('stage'); if (window.onStage) { const f = onStage; onStage = null; await f(); } staged[id] = rec; return null; }
    throw Error('Unknown store call: ' + op);
  }},
  folioSync:{postMessage: async m => {
    const status = () => ({cloudSetup:true, cloudAvailable:true, cloudPending:false, cloudEnabled:!!disk.enabled, on:!!window.on, folder:'iCloud Drive/Alcove', waiting:window.waiting || 0, last:Date.now(), ...(window.problem ? {error:window.problem} : {})});
    if (m.op === 'status') return status();
    calls.push(m.op);
    if (m.op === 'cloudEnroll') { if (icloud && icloud.key !== m.key) return {other:true}; disk.enabled = window.on = true; return status(); }
    if (m.op === 'cloudJoin') { boom('join'); return {key:icloud.key, ring:icloud.meta.keyring, token:'t', ids:Object.keys(icloud.records)}; }
    if (m.op === 'cloudRecords') { boom('records'); return m.ids.slice(0, 3).map(i => icloud.records[i]); }
    if (m.op === 'cloudCommit') {
      boom('commit');
      if (!m.unlock || Object.keys(staged).length !== m.staged || Object.keys(staged).some(i => i in icloud.records)) throw Error('Bad commit');
      disk.records = {...icloud.records, ...staged}; disk.meta.keyring = icloud.meta.keyring; delete disk.meta.lazyIndex; disk.meta['combine.key'] = m.unlock; staged = {}; disk.enabled = true; return true;
    }
    if (m.op === 'cloudResume') { if (m.key !== icloud.key) throw Error('Wrong key'); window.on = true; return status(); }
    if (m.op === 'cloudBackup') return 'Alcove 2026-01-02 03.04.05';
    if (m.op === 'now') return status();
    if (m.op === 'off') { disk.enabled = window.on = false; return status(); }
    throw Error('Unexpected ' + m.op);
  }}
}};
'''
API = '''
window.qa = {C, items, all, notes, save, removeItem, flush, blankNote, addFileRecord, fileTag, fullItem, select, openSettings, tagByName, snapshot, lock, ready: () => !!cipher,
  seal: n => sealNote(n,n,vaultC),
  vault: async () => { const v = await C.createVault('Vault-Example-456'); save({id:C.uid(), type:'vault', ...v.meta}); vaultC = v.cipher; }};
'''


def until(p, expr, seconds=15):
    end = time.time() + seconds
    while not p.evaluate(expr):
        if time.time() > end:
            raise AssertionError('Timed out waiting for ' + expr + ' / ' + p.evaluate('document.body.innerText')[-600:])
        p.wait_for_timeout(40)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    errors = []

    def start(disk=None, remote=None, phone=False):
        p = browser.new_page(viewport=dict(width=390 if phone else 1280, height=844), has_touch=phone)
        p.set_default_timeout(8000)
        p.on('pageerror', lambda e: errors.append(str(e)))

        def serve(r):
            name = r.request.url.split('alcove.localhost/')[1].split('?')[0] or 'index.html'
            if name == 'app.js':
                return r.fulfill(body=(WEB / name).read_text() + API, content_type='text/javascript')
            return r.fulfill(path=WEB / name) if (WEB / name).is_file() else r.fulfill(status=404, body='')
        p.route('http://alcove.localhost/**', serve)
        p.add_init_script(f'window.fixture={json.dumps(disk)};window.remote={json.dumps(remote)};' + BRIDGE + ("window.folioPlatform='ios';" if phone else ''))
        p.goto('http://alcove.localhost/')
        return p

    def library(names, extra=''):
        """A made-up library, made by the app itself with no iCloud."""
        p = start()
        p.evaluate("""() => { const h = webkit.messageHandlers.folioSync, real = h.postMessage; h.postMessage = async m => m.op === 'status' ? {on:false} : real(m); }""")
        p.click('#go')
        until(p, 'window.qa && qa.ready()')
        p.evaluate("""async names => { const nb = {id:qa.C.uid(), type:'notebook', title:'Garden', parentId:null, createdAt:1}; qa.save(nb); const tag = qa.tagByName('plants');
          for (const n of names) { const f = qa.addFileRecord(n + '.pdf', 'application/pdf', new TextEncoder().encode('file of ' + n)); const x = qa.blankNote({title:n, html:'<p>text of ' + n + '</p>' + qa.fileTag(f), text:n, notebooks:[nb.id], tags:[tag.id]}); qa.save(x); }
          await qa.flush(); }""", names)
        if extra:
            p.evaluate(extra)
        p.evaluate('qa.flush()')
        d = p.evaluate('disk')
        p.close()
        return d

    def connect(p):
        until(p, 'window.qa && qa.ready()')
        p.wait_for_selector('#cloudNotice:has-text("Not syncing")', state='attached')
        assert p.evaluate("!!document.querySelector('#side #cloudNotice') && !document.querySelector('#ed #cloudNotice')")
        p.evaluate("document.querySelector('#cloudNotice').click()")
        p.click('#s_cloud')
        p.click('.dlg .btn.primary')
        p.wait_for_selector('text=Bring Your Notes Together?')

    titles = "qa.notes().filter(n => !n.example).map(n => n.title).filter(t => /^(mac|phone|both)/.test(t)).sort()"
    phone_lib = library(['phone one', 'phone two'])
    mac_lib = library(['mac one', 'mac two', 'mac three'], "(async () => { const n = qa.notes().find(n => n.title === 'mac one'); qa.snapshot(n, true); })()")
    assert phone_lib['key'] != mac_lib['key']

    for phone in (False, True):
        p = start(mac_lib, phone_lib, phone)
        connect(p)
        p.click('.dlg .btn.primary')
        until(p, "calls.includes('cloudResume')")
        assert p.evaluate(titles) == ['mac one', 'mac three', 'mac two', 'phone one', 'phone two'], p.evaluate(titles)
        # One notebook and one tag, attachments readable, and every record opens with the iCloud key.
        assert p.evaluate("[qa.all('notebook').filter(n => n.title === 'Garden').length, qa.all('tag').filter(n => n.title === 'plants').length, qa.all('settings').length]") == [1, 1, 1]
        assert p.evaluate("""async () => { const out = []; for (const n of qa.notes().filter(n => /^(mac|phone)/.test(n.title))) { const f = await qa.fullItem(n.html.match(/data-file="([^"]+)/)[1]); out.push(atob(f.data) === 'file of ' + n.title && n.notebooks.every(b => qa.items.get(b)?.title === 'Garden') && n.tags.every(t => qa.items.get(t)?.title === 'plants')); } return out; }""") == [True] * 5
        assert p.evaluate("qa.flush().then(() => disk.key === icloud.key && JSON.parse(disk.meta['combine.key']) === '')")
        d = p.evaluate('disk')
        p.close()
        # Closed and opened again.
        p = start(d, phone_lib, phone)
        until(p, 'window.qa && qa.ready()')
        assert len(p.evaluate(titles)) == 5
        assert p.locator('text=failed integrity').count() == 0
        until(p, 'window.on === true')
        # A quiet label says when everything is saved, and when it isn't yet.
        label = "document.querySelector('#cloudNotice').textContent"
        until(p, label + " === 'Synced'")
        # The app looks every few seconds. Coming back online makes it look now.
        look = "dispatchEvent(new Event('online'))"
        for change, shown in (("window.waiting = 2", 'Syncing…'), ("window.waiting = 0", 'Synced'),
                              ("window.problem = 'Waiting for remaining iCloud records.'", 'Syncing…'),
                              ("window.problem = 'Different library detected.'", 'Sync paused'), ("window.problem = ''", 'Synced')):
            p.evaluate(change + '; ' + look)
            until(p, label + f" === '{shown}'")
            p.evaluate('id => qa.select(id)', p.evaluate('qa.notes()[0].id'))
            if 'Waiting for' in change:
                # If it never finishes, it stops looking routine.
                p.evaluate("window.realNow = Date.now; Date.now = () => realNow() + 16 * 60000; dispatchEvent(new Event('pointermove')); " + look)
                until(p, label + " === 'Sync paused'")
                p.evaluate("Date.now = realNow; window.problem = ''; " + look)
                until(p, label + " === 'Synced'")
                continue
            foot = 'Saved' if not phone else 'Saved · Sync paused' if shown == 'Sync paused' else shown
            until(p, f"document.querySelector('#savestate').textContent === '{foot}'")
        # Leaving an edited note sends it at once, already saved. Reading one sends nothing.
        ids = p.evaluate("qa.notes().filter(n => /^(mac|phone)/.test(n.title)).map(n => n.id)")
        sent = "calls.filter(c => c === 'now').length"
        p.evaluate('id => qa.select(id)', ids[0])
        p.wait_for_timeout(300)
        before = p.evaluate(sent)
        p.evaluate('id => qa.select(id)', ids[1])
        p.wait_for_timeout(300)
        assert p.evaluate(sent) == before
        was = p.evaluate('id => disk.records[id]', ids[1])
        p.evaluate("window.states = []; new MutationObserver(() => { const s = document.querySelector('#savestate')?.textContent; if (s && states.at(-1) !== s) states.push(s); }).observe(document.querySelector('#edfoot'), {childList:true, subtree:true, characterData:true})")
        p.click('#body')
        p.keyboard.type('fresh words')
        # The iPhone says it under the note. The Mac says it beside Settings, and only Saved under the note.
        want = ['Saving…', 'Syncing…', 'Synced'] if phone else ['Saving…', 'Saved']
        until(p, f"states.at(-1) === '{want[-1]}'", 8)
        seen = p.evaluate('states')
        assert set(seen) == set(want) and seen[-len(want):] == want, seen
        until(p, label + " === 'Synced'", 8)
        if os.environ.get('SHOTS'):
            p.screenshot(path=os.environ['SHOTS'] + ('/phone' if phone else '/mac') + '-note-synced.png')
        p.keyboard.type(' and more')
        if phone:
            p.tap('#back')
        else:
            p.evaluate('id => qa.select(id)', ids[2])
        until(p, sent + f' === {before + 1}', 1)
        assert p.evaluate('id => disk.records[id]', ids[1]) != was
        if os.environ.get('SHOTS'):
            if phone:
                p.evaluate("document.querySelector('#app').classList.remove('editing')")
                p.tap('#menu')
                p.wait_for_timeout(400)
            p.screenshot(path=os.environ['SHOTS'] + ('/phone' if phone else '/mac') + '-synced.png')
        p.evaluate("qa.openSettings('data')")
        p.wait_for_selector('text=all saved to iCloud Drive/Alcove')
        p.evaluate('window.waiting = 1234')
        p.wait_for_selector('text=1,234 items left')
        if os.environ.get('SHOTS'):
            p.evaluate('window.waiting = 0')
            p.wait_for_selector('text=all saved to iCloud Drive/Alcove')
            p.screenshot(path=os.environ['SHOTS'] + ('/phone' if phone else '/mac') + '-data.png')
        p.click('#s_cloudbk')
        until(p, "calls.includes('cloudBackup')")
        p.close()
    print('ok both libraries on the Mac and the phone')

    # Quitting right after the swap, before the new key is saved: the old key still opens everything.
    p = start(mac_lib, phone_lib)
    connect(p)
    p.evaluate("fail = 'save'")
    p.click('.dlg .btn.primary')
    p.wait_for_selector('text=Close Alcove and open it again')
    d = p.evaluate('disk')
    assert d['key'] == mac_lib['key'] and d['meta']['keyring'] == phone_lib['meta']['keyring']
    p.close()
    p = start(d, phone_lib)
    until(p, 'window.qa && qa.ready()')
    assert len(p.evaluate(titles)) == 5
    until(p, "disk.key === icloud.key && JSON.parse(disk.meta['combine.key']) === '' && window.on === true")
    p.close()
    print('ok interrupted after the swap')

    # Anything going wrong before the swap leaves the library exactly as it was, still usable.
    for at in ('join', 'records', 'stage', 'commit', 'edit', 'damaged', 'stop'):
        remote = json.loads(json.dumps(phone_lib))
        if at == 'damaged':
            k = sorted(remote['records'])[0]
            r = json.loads(remote['records'][k]); r['c'] = ('A' if r['c'][0] != 'A' else 'B') + r['c'][1:]
            remote['records'][k] = json.dumps(r)
        p = start(mac_lib, remote)
        connect(p)
        before = p.evaluate('Object.keys(disk.records).sort()')
        p.evaluate("at => { fail = at; if (at === 'edit') window.onStage = async () => { const n = qa.notes().find(n => n.title === 'mac two'); n.title = 'mac edited'; qa.save(n); await qa.flush(); }; if (at === 'stop') window.onStage = async () => { document.querySelector('.dlg [data-x]').click(); }; }", at)
        p.click('.dlg .btn.primary')
        p.wait_for_selector("text=Couldn't Combine Notes")
        d = p.evaluate('disk')
        assert d['key'] == mac_lib['key'] and d['meta']['keyring'] == mac_lib['meta']['keyring'] and sorted(d['records']) == before, at
        assert 'cloudResume' not in p.evaluate('calls') and p.evaluate('Object.keys(staged).length') == 0
        p.close()
        p = start(d, remote)
        until(p, 'window.qa && qa.ready()')
        assert len(p.evaluate(titles)) == 3, at
        p.close()
    print('ok nothing changes when it fails, is stopped, or a note is edited')

    # Libraries that share some ids: the same note is kept once, a note edited on both is kept twice.
    fork = p = start(phone_lib, None)
    until(p, 'window.qa && qa.ready()')
    shared = p.evaluate("""async () => { const c = await qa.C.createDeviceKeyring(), out = {meta:{keyring:JSON.stringify(c.keyring)}, records:{}, key:qa.C.b64e(c.cipher.exportRaw())};
      for (const id of Object.keys(disk.records)) { const o = structuredClone(await qa.fullItem(id)); if (o.title === 'phone two') o.html = o.html.replace('text of', 'other text of'); out.records[id] = JSON.stringify({id, ...await qa.C.sealJSON(c.cipher, o, qa.C.itemAD(id))}); } return out; }""")
    p.close()
    p = start(shared, phone_lib)
    connect(p)
    p.click('.dlg .btn.primary')
    until(p, "calls.includes('cloudResume')")
    assert p.evaluate(titles) == ['phone one', 'phone two', 'phone two'], p.evaluate(titles)
    p.close()
    print('ok shared notes kept once, edited ones kept twice')

    # Two private vaults can't be merged without their passwords, so it stops and says what to do.
    vaulted = library(['mac one'], "(async () => { await qa.vault(); const n = qa.blankNote({title:'mac secret', locked:true, lockbox:{n:'a', c:'b'}}); qa.save(n); })()")
    other = library(['phone one'], '(async () => { await qa.vault(); })()')
    p = start(vaulted, other)
    connect(p)
    p.click('.dlg .btn.primary')
    p.wait_for_selector('text=Both devices have a private vault')
    assert p.evaluate('disk.key') == vaulted['key']
    p.click('.dlg .btn.primary')
    p.close()
    print('ok two vaults')
    local=library([], """(async()=>{await qa.vault();const n=qa.blankNote({title:'Collision',html:'<p>Unique local body</p>',text:'Unique local body'});qa.save(n);await qa.seal(n);qa.save(qa.blankNote({title:'Identical',html:'<p>Hello</p>',favorite:true}));})()""")
    remote=library([], """(()=>{qa.save(qa.blankNote({title:'Collision',html:''}));qa.save(qa.blankNote({title:'Identical',html:'<p>Hello</p>',favorite:false}));})()""")
    p=start(local,remote)
    connect(p)
    expr="qa.notes().filter(n=>['Collision','Identical'].includes(n.title)).map(n=>[n.title,n.locked,n.favorite])"
    before = p.evaluate(expr)
    p.click('.dlg .btn.primary')
    until(p, "calls.includes('cloudResume')")
    after = p.evaluate(expr)
    assert len(after) == 4 and all(row in after for row in before), after
    assert ['Collision',False,False] in after and ['Identical',False,False] in after
    print('ok locked and favorite notes survive matching titles and bodies')
    browser.close()
    assert not errors, errors
