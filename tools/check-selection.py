"""Run at repo root with Playwright and Chromium. Uses disposable data, a local server and a stand-in picture downloader.

Checks selecting several notes and notebooks, locking many at once, large exports, and downloading linked pictures.
Name parts to run only those, at the same time in separate shells if you like: mac phone large file pictures lock many.
"""
import base64
import io
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import time
import zipfile

from playwright.sync_api import sync_playwright

PIC = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
PARTS = sys.argv[1:] or ['mac', 'phone', 'large', 'file', 'pictures', 'lock', 'many']
SHOTS = os.environ.get('SHOTS')
API = '''
window.qa = {items, all, notes, save, renderAll, go, blankNote, flush, runImport, importFiles, importNotes, lock, filtered,
  picking: () => picking, sel: () => sel, C, tagByName, startPicking, addFileRecord, snapshot, lockVault, lockSeveral, openVaultBody, notebookMenu, vault: () => vaultC,
  async reload() { await flush(); await loadAll(); renderAll(); },
  // A file near the size limit is encrypted, saved, dropped from memory, read back and compared.
  // Records are kept as text here, as the apps' SQLite store does. Browsers cap one IndexedDB record at about 128 MB.
  async bigFile() {
    await flush(); const kept = new Map((await store.all()).map(r => [r.id, JSON.stringify(r)]));
    store.put = async r => { kept.set(r.id, JSON.stringify(r)); }; store.ids = async () => [...kept.keys()];
    store.some = async l => [JSON.parse(kept.get(l[0]))];
    const u8 = new Uint8Array(96 * 1024 * 1024); for (let i = 0; i < u8.length; i += 65536) crypto.getRandomValues(u8.subarray(i, i + 65536));
    const sum = zipCRC(u8), id = addFileRecord('talk.m4a', 'audio/mp4', u8).id;
    if (!await flush()) return 'not saved';
    await loadAll();
    if (!items.get(id)?.stub || items.get(id).data) return 'kept in memory';
    const f = await fullItem(id), parts = [], zip = f && zipWriter({limit:512 * 1024 * 1024, write:async x => parts.push(x)});
    if (f) { await zip.add('talk.m4a', fromB64(f.data)); await zip.finish(); }
    if (f && new Blob(parts).size < f.size) return 'export lost data';
    return f ? [f.size, zipCRC(fromB64(f.data)) === sum] : 'missing';
  },
  async seed() {
    await go({kind:'notes'});
    const nb = (title, parentId = null) => { const o = {id:C.uid(),type:'notebook',title,parentId,createdAt:1}; save(o); return o.id; };
    const a = nb('Alpha'), b = nb('Beta'), kid = nb('Kid', a);
    const ids = [];
    for (let i = 0; i < 6; i++) { const n = blankNote({title:'Note ' + i, html:'<p>x</p>', text:'x', notebooks:[i < 3 ? a : i === 3 ? kid : b]}); n.updatedAt = n.createdAt = 1700000000000 + i; save(n); ids.push(n.id); }
    settings().sort = 'title'; save(settings()); renderAll(); await flush();
    return {a, b, kid, ids};
  }};
'''


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory='Alcove/web'))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'
script = Path('Alcove/web/app.js').read_text() + API


def archive(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED, compresslevel=1) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buf.getvalue()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    errors = []

    def start(phone=False):
        page = browser.new_page(viewport=dict(width=390, height=844) if phone else dict(width=1280, height=820), has_touch=phone)
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        if phone:
            page.add_init_script("window.folioPlatform='ios'")
        # Every request that leaves the test server is a failure: the page must never load from the internet.
        page.route('https://**', lambda r: (errors.append('request ' + r.request.url), r.abort()))
        page.route('**/app.js', lambda r: r.fulfill(content_type='application/javascript', body=script))
        page.goto(url)
        page.click('#go')
        page.wait_for_selector('#lock', state='hidden')
        return page

    # The page's security policy blocks Playwright's own wait_for_function.
    def until(page, expression, seconds=5):
        end = time.time() + seconds
        while not page.evaluate(expression):
            assert time.time() < end, 'Timed out: ' + expression
            page.wait_for_timeout(50)

    def row(page, name):
        return page.locator('#listbody .row', has_text=name)

    def state(page, id):
        return page.evaluate('id => { const n = qa.items.get(id); return n && {nbs:n.notebooks, tags:n.tags.map(t => qa.items.get(t).title), trash:!!n.deletedAt, at:n.updatedAt}; }', id)

    # Select, tag, undo, move and delete on the Mac layout.
    def mac():
        p = start()
        d = p.evaluate('qa.seed()')
        p.click('#pickb')
        row(p, 'Note 0').click()
        row(p, 'Note 2').click(modifiers=['Shift'])
        assert p.evaluate('qa.picking().notes.size') == 3
        if SHOTS:
            p.screenshot(path=f'{SHOTS}/mac.png')
        p.click('[data-pick=tag]')
        p.fill('[name=tags]', 'Reading, #work')
        p.click('.dlg .btn.primary')
        p.wait_for_selector('#pickbar', state='detached')
        s = state(p, d['ids'][1])
        assert s['tags'] == ['reading', 'work'] and s['at'] == 1700000000001, s
        p.click('#toasts button')
        assert state(p, d['ids'][1])['tags'] == []
        print('ok range, tag, undo, dates kept')

        row(p, 'Note 4').click(modifiers=['Shift'])
        row(p, 'Note 5').click()
        p.click('[data-pick=move]')
        p.select_option('[name=to]', d['kid'])
        p.click('.dlg .btn.primary')
        p.wait_for_selector('#pickbar', state='detached')
        assert state(p, d['ids'][4])['nbs'] == state(p, d['ids'][5])['nbs'] == [d['kid']]
        print('ok move notes')

        # Searching while selecting drops notes that are no longer shown.
        p.click('#pickb')
        p.click('[data-pick=all]')
        p.fill('#q', 'Note 3')
        until(p, 'qa.picking().notes.size === 1')
        p.click('[data-pick=trash]')
        p.wait_for_selector('#pickbar', state='detached')
        p.fill('#q', '')
        assert [state(p, i)['trash'] for i in d['ids']] == [False, False, False, True, False, False]
        print('ok hidden notes are never deleted')

        # Notebooks: tagging reaches nested notes, moving can't nest inside itself, deleting keeps notes by default.
        p.click('[data-tab=notebooks]')
        p.click('[data-act=picknb]')
        p.click(f'#sidescroll .nav[data-id="{d["a"]}"] .lbl')
        p.click('[data-pick=tag]')
        p.fill('[name=tags]', 'deep')
        p.click('.dlg .btn.primary')
        p.wait_for_selector('#pickbar', state='detached')
        assert state(p, d['ids'][0])['tags'] == state(p, d['ids'][4])['tags'] == ['deep'] and state(p, d['ids'][3])['tags'] == []
        p.click('[data-act=picknb]')
        p.click(f'#sidescroll .nav[data-id="{d["a"]}"] .lbl')
        p.click('[data-pick=move]')
        options = p.eval_on_selector_all('[name=to] option', 'o => o.map(x => x.value)')
        assert d['a'] not in options and d['kid'] not in options and '' in options, options
        p.select_option('[name=to]', d['b'])
        p.click('.dlg .btn.primary')
        p.wait_for_selector('#pickbar', state='detached')
        assert p.evaluate('id => qa.items.get(id).parentId', d['a']) == d['b']
        p.evaluate('ids => { qa.startPicking(null, ids[0]); }', [d['a']])
        p.click('[data-pick=trash]')
        p.click('.dlg .btn.danger')
        p.wait_for_selector('#pickbar', state='detached')
        assert not p.evaluate('id => qa.items.has(id)', d['a']) and p.evaluate('id => qa.items.get(id).parentId', d['kid']) == d['b']
        assert state(p, d['ids'][0]) and not state(p, d['ids'][0])['trash']
        print('ok notebooks tag, move, delete')

        # Trash: restore and delete forever.
        p.evaluate("qa.go({kind:'trash'})")
        p.click('#pickb')
        p.click('[data-pick=all]')
        p.click('[data-pick=forever]')
        p.click('.dlg .btn.danger')
        p.wait_for_selector('#pickbar', state='detached')
        assert state(p, d['ids'][3]) is None
        p.close()
        print('ok delete forever')

    # iPhone layout, by touch.
    def phone():
        p = start(phone=True)
        d = p.evaluate('qa.seed()')
        p.evaluate("document.querySelector('#app').classList.remove('editing')")
        p.tap('#pickb')
        row(p, 'Note 1').tap()
        row(p, 'Note 2').tap()
        if SHOTS:
            p.screenshot(path=f'{SHOTS}/phone.png')
        assert not p.evaluate("document.querySelector('#app').classList.contains('editing')")
        p.tap('#menu')
        p.wait_for_timeout(300)
        p.tap('[data-tab=notebooks]')
        p.tap(f'#sidescroll .nav[data-id="{d["b"]}"] .lbl')
        if SHOTS:
            p.wait_for_timeout(300)
            p.screenshot(path=f'{SHOTS}/phone-notebooks.png')
        assert p.evaluate('[qa.picking().notes.size, qa.picking().nbs.size]') == [2, 1]
        p.tap('[data-pick=tag]')
        p.fill('[name=tags]', 'mix')
        p.tap('.dlg .btn.primary')
        p.wait_for_selector('#pickbar', state='detached')
        assert [state(p, i)['tags'] for i in d['ids']] == [[], ['mix'], ['mix'], [], ['mix'], ['mix']]
        p.close()
        print('ok phone, notes and notebooks together')

    # A large export: oversized attachments never count, and recordings can be left out.
    def large():
        mb = 1024 * 1024
        big = {'N/One.md': '![p](a/p.png) [rec](a/r0.m4a) [film](a/film.mp4)', 'N/a/p.png': base64.b64decode(PIC), 'N/a/film.mp4': bytes(110 * mb)}
        for i in range(18):
            big[f'N/a/r{i}.m4a'] = bytes(9 * mb)
        Path(os.environ.get('TMPDIR', '/tmp'), f'alcove-big-test-{os.getpid()}.zip').write_bytes(archive(big))
        zpath = str(Path(os.environ.get('TMPDIR', '/tmp'), f'alcove-big-test-{os.getpid()}.zip'))
        try:
            for choice in ('noav', 'all', None):
                p = start()
                p.evaluate("document.body.insertAdjacentHTML('beforeend','<input type=file id=fx>')")
                p.set_input_files('#fx', zpath)
                p.evaluate("window.result = null; void qa.runImport(document.querySelector('#fx').files).then(r => window.result = r, e => window.result = {error:e.message})")
                p.wait_for_selector('[name=media]', timeout=30000)
                if choice:
                    p.select_option('[name=media]', choice)
                    p.click('.dlg .btn.primary')
                else:
                    p.click('.dlg [data-x]')
                until(p, '!!window.result', 60)
                r = p.evaluate('window.result')
                if choice is None:
                    assert r['stopped'] and p.evaluate("qa.all('file').length") == 0, r
                else:
                    assert (r['notes'], r['files'], r['left'], r['large'], r['missing']) == ((1, 1, 1, 1, 0) if choice == 'noav' else (1, 2, 0, 1, 0)), r
                p.close()
        finally:
            os.unlink(zpath)
        print('ok large export')

    # One file near the size limit.
    def file():
        p = start()
        p.evaluate('window.result = null; void qa.bigFile().then(r => window.result = r, e => window.result = e.message)')
        until(p, '!!window.result', 60)
        assert p.evaluate('window.result') == [96 * 1024 * 1024, True], p.evaluate('window.result')
        p.close()
        print('ok 96 MB file')

    # Linked pictures: downloaded with the import unless switched off. Only pictures are kept and failures stay as links.
    def pictures():
        bring = "document.querySelector('.dlg input[type=file]')"
        left = "qa.notes().filter(n => n.html.includes('href=\"https://covers')).length"
        for phone in (False, True):
            p = start(phone=phone) if phone else start()
            p.evaluate("""pic => { window.asked = []; window.mode = ''; window.waiting = []; window.webkit = {messageHandlers:{folioFetch:{postMessage: async ({url}) => {
                asked.push(url); if (mode === 'hold') await new Promise((yes, no) => waiting.push({yes, no}));
                if (url.includes('fail') && mode !== 'fixed') throw Error('no'); return {mime: url.includes('page') ? 'text/html' : 'image/png', data: pic}; }}}}; }""", PIC)

            def run(tag, md, on=True):
                p.evaluate('qa.importNotes()')
                assert p.is_checked('#netPictures')
                if not on:
                    p.uncheck('#netPictures')
                p.set_input_files('.dlg input[type=file]', dict(name=tag + '.zip', mimeType='application/zip', buffer=archive(md)))
            books = lambda tag, names: {f'{tag}/{tag} {i}.md': f'![rw-book-cover](https://covers.example/{tag}/{x})\n\n[site](https://example.org/about)' for i, x in enumerate(names)}
            text = lambda: p.inner_text('.dlg')

            # On: one summary at the end, the reason for each file that wasn't found, and another try for failures.
            md = books('On', ['one', 'two.jpg', 'fail.png', 'page'])
            md.update({'On/Files.md': '![[gone.png]]\n\n![](same.png)\n\n[paper](https://example.org/a.pdf)', 'On/a/same.png': b'1', 'On/b/same.png': b'2'})
            run('on', md)
            p.wait_for_selector('text=Import Finished')
            t = text()
            assert '2 online pictures downloaded.' in t and "2 online pictures couldn't be downloaded and stay as links." in t and '1 other online picture or PDF stays as a link.' in t, t
            assert not p.locator('.toast', has_text='Importing').count()
            assert 'Nothing downloaded' not in t and "2 attachments couldn't be matched" in t, t
            p.click('.lost summary')
            t = text()
            assert 'gone.png: not in the export' in t and 'same.png: more than one file has this name' in t and 'Files' in t, t
            assert p.evaluate("(() => { const d = document.querySelector('.dlg'); return d.scrollWidth <= d.clientWidth; })()")
            r = p.evaluate("[asked.length, qa.all('file').length, qa.notes().filter(n => /<img data-file/.test(n.html)).length, " + left + ", qa.notes().filter(n => n.html.includes('example.org/about')).length]")
            assert r == [4, 2, 2, 2, 4], r
            if os.environ.get('SHOTS'):
                p.screenshot(path=os.environ['SHOTS'] + ('/phone' if phone else '/mac') + '-done.png')
            p.evaluate("mode = 'fixed'")
            p.click('[data-again]')
            p.wait_for_selector('text=3 online pictures downloaded.')
            assert "1 online picture couldn't be downloaded and stays as a link." in text(), text()
            assert p.evaluate('asked.length') == 6
            p.click('.dlg [data-x]')

            # Off: no site is contacted, and it can still be done from the summary.
            p.evaluate("mode = ''; asked.length = 0")
            run('off', books('Off', ['a', 'b']), on=False)
            p.wait_for_selector('text=Import Finished')
            assert '2 online pictures stay as links.' in text() and p.evaluate('asked.length') == 0, text()
            p.click('[data-again]')
            p.wait_for_selector('text=2 online pictures downloaded.')
            assert not p.locator('[data-again]').count()
            p.click('.dlg [data-x]')

            # Stop: Escape and a tap outside don't stop it, the button does, and what's left can be continued.
            p.evaluate("mode = 'hold'; asked.length = 0")
            run('stop', books('Stop', list('abcdef')))
            p.wait_for_selector('text=0 of 6')
            until(p, 'waiting.length === 4')
            p.keyboard.press('Escape')
            p.mouse.click(5, 5)
            assert p.locator('text=Downloading Pictures').count() == 1
            p.evaluate('waiting.shift().yes()')
            p.wait_for_selector('text=1 of 6')
            if os.environ.get('SHOTS'):
                p.screenshot(path=os.environ['SHOTS'] + ('/phone' if phone else '/mac') + '-progress.png')
            p.click('.dlg [data-x]')
            p.wait_for_selector("text=5 online pictures weren't downloaded and stay as links.")
            p.evaluate("mode = ''")
            p.click('[data-again]')
            p.wait_for_selector('text=6 online pictures downloaded.')
            p.click('.dlg [data-x]')

            # Leaving the app ends a download on an iPhone. It's tried again on return.
            p.evaluate("mode = 'hold'; waiting.length = 0; asked.length = 0; window.away = false; Object.defineProperty(document, 'hidden', {configurable:true, get: () => away})")
            run('away', books('Away', ['a']))
            until(p, 'waiting.length === 1')
            p.evaluate("away = true; document.dispatchEvent(new Event('visibilitychange')); waiting.shift().no(Error('lost'))")
            p.wait_for_timeout(400)
            assert p.evaluate('asked.length') == 1
            p.evaluate("mode = ''; away = false; document.dispatchEvent(new Event('visibilitychange'))")
            p.wait_for_selector('text=1 online picture downloaded.')
            assert p.evaluate('asked.length') == 2
            p.click('.dlg [data-x]')

            if not phone:
                # Later, from the selection bar.
                run('later', books('Later', ['a', 'b']), on=False)
                p.wait_for_selector('text=Import Finished')
                p.click('.dlg [data-x]')
                p.evaluate("qa.go({kind:'notes'}).then(() => qa.startPicking())")
                p.click('[data-pick=all]')
                p.click('[data-pick=pictures]')
                p.wait_for_selector('text=Download 3 Pictures?')
                p.click('.dlg .btn.primary')
                p.wait_for_selector("text=2 pictures downloaded. 1 couldn't be downloaded")

            # Locking part way leaves the note with its link and no summary behind the lock screen.
            p.evaluate("mode = 'hold'; waiting.length = 0")
            run('lock', books('Lock', ['a']))
            until(p, 'waiting.length === 1')
            p.evaluate('qa.lock(true)')
            p.evaluate('waiting.shift().yes()')
            p.wait_for_timeout(300)
            assert not p.locator('.dlg').count()
            p.close()
            print('ok online pictures', 'on the phone' if phone else 'on the Mac')

    # Locking and unlocking several notes with one password: pictures come along, dates stay, nothing readable is left.
    def lock():
        for phone in (False, True):
            p = start(phone=phone)
            tap = p.tap if phone else p.click
            touch = lambda r: r.tap() if phone else r.click()
            d = p.evaluate('qa.seed()')
            p.evaluate("""async ([ids, pic]) => { const f = qa.addFileRecord('p.png', 'image/png', Uint8Array.from(atob(pic), c => c.charCodeAt(0)));
                const n = qa.items.get(ids[0]); qa.snapshot(n); n.html = '<p>secret words</p><p><img data-file="' + f.id + '"></p>'; n.text = 'secret words'; qa.save(n); await qa.flush(); }""", [d['ids'], PIC])
            p.evaluate("document.querySelector('#app').classList.remove('editing')")
            locked = lambda: p.evaluate('ids => ids.map(i => +!!qa.items.get(i).locked).join("")', d['ids'])
            idle = lambda: until(p, "!document.querySelector('.dlg')")

            tap('#pickb')
            touch(row(p, 'Note 0'))
            touch(row(p, 'Note 1'))
            assert p.evaluate("[...document.querySelectorAll('#pickbar button')].every(b => b.scrollWidth <= b.clientWidth)")
            tap('[data-pick=lock]')
            p.wait_for_selector('text=Lock 2 Notes?')
            tap('.dlg .btn.primary')
            p.wait_for_selector('[name=a]')
            for box in p.locator('.dlg input[type=password]').all():
                box.fill('vault pass 123')
            tap('.dlg .btn.primary')
            p.wait_for_selector('text=Locked 2 notes.')
            idle()
            assert locked() == '110000'
            r = p.evaluate("([id]) => { const n = qa.items.get(id); return [n.html, n.text, n.updatedAt, !!n.fileRefs, qa.all('file').length, qa.all('version').length]; }", d['ids'])
            assert r == ['', '', 1700000000000, False, 0, 0], r
            p.evaluate('qa.reload()')
            assert p.evaluate("async id => { const b = await qa.openVaultBody(qa.vault(), id, qa.items.get(id).lockbox); return [b.text, b.files.length]; }", d['ids'][0]) == ['secret words', 1]

            # A mixed selection offers both. A wrong password or Cancel changes nothing.
            p.evaluate('qa.lockVault(true)')
            tap('#pickb')
            tap('[data-pick=all]')
            tap('[data-pick=lock]')
            rest = p.evaluate('qa.picking().notes.size') - 2
            assert p.locator(f'.pop >> text=Lock {rest} Notes…').count() == 1
            tap('.pop >> text=Remove Lock From 2 Notes…')
            p.wait_for_selector('text=Remove Lock From 2 Notes?')
            tap('.dlg .btn.primary')
            p.fill('.dlg input[type=password]', 'wrong')
            tap('.dlg .btn.primary')
            p.wait_for_timeout(1500)
            assert locked() == '110000' and p.locator('.dlg').count() == 1
            p.fill('.dlg input[type=password]', 'vault pass 123')
            tap('.dlg .btn.primary')
            p.wait_for_selector('text=Removed the lock from 2 notes.')
            idle()
            p.evaluate('qa.reload()')
            r = p.evaluate("([id]) => { const n = qa.items.get(id), f = qa.all('file'); return [n.text, n.updatedAt, 'lockbox' in n, f.length, n.html.includes(f[0]?.id)]; }", d['ids'])
            assert locked() == '000000' and r == ['secret words', 1700000000000, False, 1, True], r

            # A notebook locks everything inside it, nested notebooks too. A note sharing a file with another is left and named.
            p.evaluate("([a, b, id]) => { qa.items.get(b).html = qa.items.get(id).html; qa.save(qa.items.get(b)); qa.notebookMenu(document.querySelector('#list'), a); }", [d['a'], d['ids'][5], d['ids'][0]])
            tap('.pop >> text=Lock Notes…')
            p.wait_for_selector('text=Lock 4 Notes?')
            tap('.dlg .btn.primary')
            p.wait_for_selector("text=1 Note Couldn't Be Locked")
            t = p.inner_text('.dlg')
            assert 'Locked 3 notes.' in t and 'Note 0' in t, t
            tap('.dlg .btn')
            assert locked() == '011100' and p.evaluate('id => qa.items.get(id).text', d['ids'][0]) == 'secret words'

            # All locked: one tap goes straight to removing them.
            p.evaluate("id => qa.go({kind:'notebook', id}).then(() => qa.startPicking())", d['kid'])
            until(p, "!!document.querySelector('#pickbar')")
            tap('[data-pick=all]')
            tap('[data-pick=unlock]')
            p.wait_for_selector('text=Remove Lock From 1 Note?')
            tap('.dlg [data-x]')
            assert locked() == '011100'
            p.close()
            print('ok lock several notes', 'on the phone' if phone else 'on the Mac')

    # A large group: Stop keeps what's finished, and continuing does the rest.
    def many():
        p = start()
        p.evaluate("""async () => { for (let i = 0; i < 1000; i++) qa.save(qa.blankNote({title:'N' + i, html:'<p>' + 'words '.repeat(200) + '</p>', text:'words'})); await qa.flush(); qa.renderAll(); }""")
        go = "window.done = 0; const l = qa.notes().filter(n => /^N\\d/.test(n.title)); void qa.lockSeveral(l, LOCK).then(() => window.done = 1)"
        count = lambda: p.evaluate("qa.notes().filter(n => n.locked).length")
        p.evaluate('() => {' + go.replace('LOCK', 'true') + '}')
        p.click('.dlg .btn.primary')
        p.wait_for_selector('[name=a]')
        for box in p.locator('.dlg input[type=password]').all():
            box.fill('vault pass 123')
        p.click('.dlg .btn.primary')
        until(p, 'qa.notes().filter(n => n.locked).length > 20', 20)
        p.keyboard.press('Escape')
        assert p.locator('text=Locking Notes').count() == 1
        p.click('.dlg [data-x]')
        until(p, 'done')
        part = count()
        assert 20 < part < 1000, part
        for on, end in (('true', 1000), ('false', 0)):
            began = time.time()
            p.evaluate('() => {' + go.replace('LOCK', on) + '}')
            p.click('.dlg .btn.primary')
            until(p, 'done', 60)
            assert count() == end
            print(f'   {time.time() - began:.1f} s')
        p.evaluate('qa.reload()')
        assert count() == 0 and p.evaluate("qa.notes().filter(n => n.text === 'words').length") == 1000
        p.close()
        print('ok lock 1,000 notes, stop and continue')

    for part in PARTS:
        dict(mac=mac, phone=phone, large=large, file=file, pictures=pictures, lock=lock, many=many)[part]()
    browser.close()
    assert not errors, errors
server.shutdown()
