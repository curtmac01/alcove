"""Run from the repo root with Playwright. All data is synthetic and temporary."""
import json
import os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='Alcove/web'))
Thread(target=server.serve_forever, daemon=True).start()
errors = []

def page(phone=False, fail=False):
    t = browser.new_page(viewport=dict(width=390 if phone else 1440, height=844), has_touch=phone)
    t.set_default_timeout(8000)
    t.on('pageerror', lambda e: errors.append(str(e)))
    t.add_init_script("Object.defineProperty(navigator,'language',{value:'en-US@posix'});" +
                      ("window.folioPlatform='ios';" if phone else ""))
    src = open('Alcove/web/app.js').read()
    if fail:
        src = src.replace('function renderCal() {', "function renderCal() { if(!sessionStorage.failed){sessionStorage.failed='1';throw Error('test render failure')}")
    t.route('**/app.js', lambda r: r.fulfill(content_type='text/javascript', body=src+
            '\nwindow.qa={all,restoreBackup,flush,save,blankNote,dateLocale};'))
    t.goto(f'http://127.0.0.1:{server.server_port}')
    return t

def restore(t, data, merge=False):
    with t.expect_file_chooser() as chooser:
        if merge:
            t.evaluate('qa.restoreBackup()')
        else:
            t.click('#restore')
    chooser.value.set_files(dict(name='test.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    t.fill('.dlg input[type=password]', 'synthetic password')
    t.click('.dlg .primary')

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    for phone in (False, True):
        t = page(phone)
        t.click('#go')
        t.wait_for_selector('#app:not(.hidden)')
        assert t.evaluate("qa.dateLocale('%%%')==='en-US' && qa.dateLocale('fr_CA')==='fr-CA'")
        t.reload()
        t.wait_for_selector('#app:not(.hidden)')
        print('Passwordless reopen passed', phone)
    t = page(fail=True)
    t.click('#go')
    t.wait_for_selector('#lockmsg:has-text("interrupted")')
    t.reload()
    t.wait_for_selector('#app:not(.hidden)')
    print('Key retained after render failure')
    data = t.evaluate("""async()=>{
        const C=await import('./crypto.js');
        const {keyring,cipher}=await C.createKeyring('synthetic password');
        const items=[];
        for(const o of [qa.blankNote({title:'Recovery fixture'}),...qa.all('settings')])
            items.push({id:o.id,...await C.sealJSON(cipher,o,C.itemAD(o.id))});
        cipher.wipe();
        return {format:'folio-backup',v:1,keyring,items};
    }""")
    bad = dict(data, items=data['items']+[data['items'][0]])
    has_note = "()=>qa.all('note').some(n=>n.title==='Recovery fixture')"
    for merge in (False,True):
        t = page()
        if merge:
            t.click('#go')
            t.wait_for_selector('#app:not(.hidden)')
        restore(t,bad,merge)
        t.get_by_text('Backup verification failed.',exact=False).first.wait_for()
        assert not t.evaluate(has_note)
        restore(t,data,merge)
        t.wait_for_function(has_note)
        t.wait_for_selector('#app:not(.hidden)')
        t.wait_for_timeout(500)
        t.reload()
        t.wait_for_function(has_note)
        print('Invalid rejected, valid recovered after reopen. Merge mode',merge)
    assert not errors, errors
    browser.close()
server.shutdown()
