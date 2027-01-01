"""Exercise first launch with real Alcove encryption and isolated, in-memory Apple bridges."""
import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

web = Path(__file__).resolve().parents[1] / 'Alcove/web'
bridge = """
window.calls = [];
window.local = window.fixture || {meta:{}, records:{}};
window.online = true;
Object.defineProperty(navigator,'onLine',{get:()=>online});
window.webkit = {messageHandlers:{
  folioDevice:{postMessage: async ({op,key,presence})=>{
    if(op==='status') return {available:true,canPresence:true,stored:!!local.key,presence:!!local.key};
    if(op==='save' && presence) {local.key=key;return true;}
    if(op==='forget') {delete local.key;return true;}
    if(op==='load') return local.key;
    throw Error('Unexpected device request');
  }},
  folioBio:{postMessage:async()=>({available:true})},
  folioStore:{postMessage:async ({op,k,v,id,rec,ids})=>{
    if(op==='wipe') {local.on=local.enabled=false;local.meta={};local.records={};return;}
    if(op==='setMeta') {local.meta[k]=v;return;}
    if(op==='getMeta') return local.meta[k];
    if(op==='put') {local.records[id]=rec;return;}
    if(op==='ids') return Object.keys(local.records);
    if(op==='some') return ids.map(i=>local.records[i]??null);
    throw Error('Unexpected database request: '+op);
  }},
  folioSync:{postMessage: async ({op,key,automatic,token,ids})=>{
    const status=()=>({cloudSetup:true,cloudAvailable:true,cloudPending:local.meta['cloud.pending']==='true',
                     cloudEnabled:!!local.enabled,on:!!local.on});
    if(op==='status') return status();
    calls.push(op);
    if(op==='cloudErase') {
      if(!window.remote || key!==remote.key || window.cancelErase) throw Error('Cancelled');
      window.remote=null;window.scenario='empty';return true;
    }
    if(op==='cloudProbe') return scenario;
    if(op==='cloudEnroll') {
      if(!automatic || !online || local.key!==key || !status().cloudPending) throw Error('Unexpected upload');
      if(window.collision) throw Error('Another iCloud library was found.');
      local.enabled=local.on=true; local.meta['cloud.pending']='false';
      return status();
    }
    if(op==='cloudRestore') {
      if(!window.remote) throw Error('Waiting for iCloud Keychain.');
      return {key:remote.key,ring:remote.meta.keyring,ids:Object.keys(remote.records),token:'restore'};
    }
    if(op==='cloudRecords' && token==='restore') return ids.slice(0,2).map(i=>remote.records[i]); // a small batch each time
    if(op==='cloudCommit' && token==='restore' && local.key===remote.key) {
      local.records=remote.records;local.meta.keyring=remote.meta.keyring;local.enabled=true;return true;
    }
    if(op==='cloudResume' && key===local.key && local.enabled) {local.on=true;return status();}
    if(op==='off') {local.enabled=local.on=false;local.meta['cloud.pending']='false';return status();}
    throw Error('Unexpected sync request: '+op);
  }}
}};
"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    errors = []

    def setup(scenario, phone=False, existing=None):
        t = browser.new_page(viewport=dict(width=390 if phone else 1440, height=844), has_touch=phone)
        t.set_default_timeout(8000)
        t.on('pageerror', lambda e: errors.append(str(e)))
        t.route('**/*', lambda r: r.fulfill(path=web / (r.request.url.split('alcove.test/')[1].split('?')[0] or 'index.html')))
        t.route('**/app.js', lambda r: r.fulfill(content_type='text/javascript',body=(web/'app.js').read_text()+'\nwindow.testSettings=()=>openSettings("data");'))
        t.add_init_script('window.fixture=' + json.dumps(existing) + ';' + bridge + ("window.folioPlatform='ios';window.folioBioName='Face ID';" if phone else ""))
        t.add_init_script('window.scenario='+json.dumps(scenario))
        t.goto('http://localhost.alcove.test/')
        t.wait_for_selector('#go' if not existing else '#app:not(.hidden)')
        return t

    first = setup('empty')
    first.click('#go')
    first.wait_for_function('local.on')
    assert first.input_value('#title') == 'A Private Place to Think'
    assert first.evaluate('calls') == ['cloudProbe','cloudEnroll']
    library = first.evaluate('local')
    assert library['records'] and all('Getting Started' not in r for r in library['records'].values())
    # Older installations have neither the opt-in flag nor an active cloud library.
    old = dict(library, meta={'keyring':library['meta']['keyring']}, enabled=False, on=False)
    previous = setup('empty', existing=old)
    previous.evaluate("dispatchEvent(new Event('online'))")
    previous.wait_for_timeout(300)
    assert previous.evaluate('calls') == []
    assert set(previous.evaluate('Object.keys(local.records)')) == set(library['records'])
    print('Existing local library stays local after update.')
    second = setup('restore', True)
    second.evaluate('data=>{window.remote=data}', library)
    second.click('#go')
    second.wait_for_function('local.on')
    steps = second.evaluate('calls')
    assert steps.count('cloudRecords') == (len(library['records']) + 1) // 2
    assert [c for c in steps if c != 'cloudRecords'] == ['cloudProbe','cloudRestore','cloudCommit','cloudResume']
    assert set(second.evaluate('Object.keys(local.records)')) == set(library['records'])
    assert second.is_visible('#app')
    print('New device enrolled, second recovered the same inventory without seeding.')

    for state in ['conflict','restore']:
        t = setup(state)
        t.click('#go')
        t.wait_for_function("!document.querySelector('#lockfields').inert && document.querySelector('#lockmsg').textContent.length>0")
        assert not t.evaluate('local.key || local.meta.keyring || Object.keys(local.records).length')
        # Text on this screen is the same grey as the text above it, never red.
        assert t.evaluate("getComputedStyle(document.querySelector('#lockmsg')).color === getComputedStyle(document.querySelector('.tagline')).color")
        assert 'cloudEnroll' not in t.evaluate('calls')
    # Notes edited elsewhere while they load: nothing is kept, it says what to do, and trying again works.
    t = setup('restore', True)
    t.evaluate('''data => { window.remote = data; const h = webkit.messageHandlers.folioSync, real = h.postMessage.bind(h); window.moving = true;
      h.postMessage = async m => { if (window.moving && m.op === 'cloudRecords') { window.moving = false; throw Error('iCloud is still updating. Retry recovery shortly.'); } return real(m); }; }''', library)
    t.click('#go')
    t.wait_for_function("/Choose Recover from iCloud again/.test(document.querySelector('#lockmsg').textContent)")
    assert not t.evaluate('local.key || local.meta.keyring || Object.keys(local.records).length')
    t.click('#go')
    t.wait_for_function('local.on')
    assert set(t.evaluate('Object.keys(local.records)')) == set(library['records'])
    print('Notes changing during setup are explained, and trying again works.')
    print('Ambiguity and delayed Keychain stop fresh setup.')

    for collision in [False,True]:
        t = setup('unavailable', True)
        t.wait_for_selector('#go:has-text("Retry")')
        assert t.is_visible('#localStart')
        assert not t.evaluate('local.key')
        t.evaluate("window.scenario='empty'")
        t.click('#go')
        t.wait_for_selector('#go:has-text("Get Started")')
        t.evaluate('window.online=false')
        t.click('#go')
        t.wait_for_selector('#cloudNotice:text("Offline")', state='attached')
        assert t.evaluate('calls') == ['cloudProbe','cloudProbe']
        t.evaluate("flag=>{window.collision=flag; window.online=true;dispatchEvent(new Event('online'))}", collision)
        t.wait_for_function("calls.includes('cloudEnroll')")
        if collision:
            t.wait_for_selector('#cloudNotice[title*="Another iCloud library"]', state='attached')
            assert not t.evaluate('local.on') and t.input_value('#title') == 'A Private Place to Think'
        else:
            t.wait_for_function('local.on')
            t.wait_for_selector('#cloudNotice:text("Sync")',state='attached')
        t.evaluate("window.online=false;dispatchEvent(new Event('offline'))")
        t.evaluate("document.querySelector('#cloudNotice').click()")
        t.click('.dlg .primary:has-text("Data Settings")')
        t.click('#s_syncoff')
        t.click('.dlg .primary')
        t.wait_for_function("calls.includes('off')")
        t.evaluate("window.online=true;dispatchEvent(new Event('online'))")
        t.wait_for_timeout(250)
        assert t.evaluate("calls.at(-1)==='off' && !local.on && local.meta['cloud.pending']==='false'")
    for phone in (False,True):
        t=setup('empty',phone)
        t.click('#go')
        t.wait_for_function('local.on')
        original=t.evaluate("Object.keys(local.records).sort()")
        t.evaluate("window.remote=structuredClone(local);window.scenario='restore';calls.length=0")
        t.evaluate('testSettings()')
        t.click('#s_wipe')
        warning=t.inner_text('.dlg')
        assert ('this iPhone' if phone else 'this Mac') in warning and 'Erase Everything' in warning and 'browser' not in warning
        t.click('.dlg [data-x]')
        assert t.evaluate('Object.keys(local.records).sort()')==original and t.evaluate('local.on')
        t.evaluate('testSettings()')
        t.click('#s_wipe')
        t.click('#localOnly')
        t.click('.dlg .danger')
        t.wait_for_selector('#go')
        assert t.evaluate('!local.key&&!local.meta.keyring&&!Object.keys(local.records).length&&!local.on')
        t.wait_for_selector('#go:has-text("Recover from iCloud")')
        assert t.evaluate('calls')==['cloudProbe']
        t.click('#go')
        t.wait_for_function('local.on')
        assert t.evaluate('Object.keys(local.records).sort()')==original
        assert t.evaluate("calls.includes('cloudRestore')&&!calls.includes('cloudEnroll')")
        print('Recovered original library after local erase on', 'iPhone' if phone else 'Mac')
        for cancel in (True,False):
            t.evaluate('flag=>{window.cancelErase=flag;testSettings()}',cancel)
            t.click('#s_wipe')
            t.click('#eraseAll')
            assert t.is_visible('#backupFirst')
            t.click('.dlg .danger')
            if cancel:
                t.click('.dlg .primary')
                assert t.evaluate('local.key && remote && local.on')
        t.wait_for_selector('#go:has-text("Get Started")')
        assert t.evaluate('!remote&&!local.key&&!Object.keys(local.records).length')
        t.click('#go')
        t.wait_for_function('local.on')
        assert t.input_value('#title')=='A Private Place to Think'
        assert t.evaluate('local.key')!=library['key']
        print('Fresh start and cancellation passed')
        t.close()
    for phone in (False,True):
        # No iCloud account, or iCloud Drive off: a new library can still start on this device only.
        t=setup('unavailable',phone)
        t.wait_for_selector('#go:has-text("Retry")')
        t.click('#localStart')
        t.wait_for_selector('#app:not(.hidden)')
        t.wait_for_function('local.key && local.meta.keyring')
        assert t.evaluate("!local.on && !calls.includes('cloudEnroll') && local.meta['cloud.pending']!=='true'")
        assert t.input_value('#title')=='A Private Place to Think'
        print('Local-only start without iCloud passed on', 'iPhone' if phone else 'Mac')
        t.close()
    assert not errors, errors
    print('Offline retry, conflicting library, active and pending opt-out passed.')
    browser.close()
