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
    if(op==='load') return local.key;
    throw Error('Unexpected device request');
  }},
  folioBio:{postMessage:async()=>({available:true})},
  folioStore:{postMessage:async ({op,k,v,id,rec})=>{
    if(op==='setMeta') {local.meta[k]=v;return;}
    if(op==='getMeta') return local.meta[k];
    if(op==='put') {local.records[id]=rec;return;}
    if(op==='all') return Object.values(local.records);
    throw Error('Unexpected database request: '+op);
  }},
  folioSync:{postMessage: async ({op,key,automatic,token})=>{
    const status=()=>({last:local.on?Date.now():null,cloudSetup:true,cloudAvailable:true,cloudPending:local.meta['cloud.pending']==='true',
                     cloudEnabled:!!local.enabled,on:!!local.on});
    if(op==='status') return status();
    calls.push(op);
    if(op==='cloudProbe') {
      window.probeAlert = document.querySelector('#lockmsg').textContent;
      return scenario;
    }
    if(op==='cloudEnroll') {
      if(!automatic || !online || local.key!==key || !status().cloudPending) throw Error('Unexpected upload');
      if(window.collision) throw Error('Another iCloud library was found.');
      local.enabled=local.on=true; local.meta['cloud.pending']='false';
      return status();
    }
    if(op==='cloudRestore') {
      if(!window.remote) throw Error('Waiting for iCloud Keychain.');
      const records=Object.entries(remote.records).map(([id,record])=>({id,record}));
      return {key:remote.key,ring:remote.meta.keyring,records,count:records.length,token:'restore'};
    }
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
        t.add_init_script('window.fixture=' + json.dumps(existing) + ';' + bridge + ("window.folioPlatform='ios';window.folioBioName='Face ID';" if phone else ""))
        t.goto('http://localhost.alcove.test/')
        t.evaluate('s=>window.scenario=s', scenario)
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
    assert second.evaluate('probeAlert') == ''
    assert second.evaluate('calls') == ['cloudProbe','cloudRestore','cloudCommit','cloudResume']
    assert set(second.evaluate('Object.keys(local.records)')) == set(library['records'])
    assert second.is_visible('#app')
    print('New device enrolled, second recovered the same inventory without seeding.')

    for device, label in [(first, 'Show in Finder'), (second, 'Browse in Files')]:
        if device is second:
            device.click('#back')
            device.click('#menu')
        device.click('#setbtn')
        device.click('.setnav [data-pane=data]')
        device.wait_for_selector('#s_drive')
        assert device.inner_text('#s_drive') == label
        assert 'iCloud Drive / Alcove' in device.inner_text('.setdlg')
        assert device.inner_text('#s_synctext') == 'Last synced just now'
    print('Both Data panes show the drive location and last successful sync.')

    for state in ['conflict','restore']:
        t = setup(state)
        t.click('#go')
        t.wait_for_function("!document.querySelector('#lockfields').inert && document.querySelector('#lockmsg').textContent.length>0")
        assert not t.evaluate('local.key || local.meta.keyring || Object.keys(local.records).length')
        assert 'cloudEnroll' not in t.evaluate('calls')
    print('Ambiguity and delayed Keychain stop fresh setup.')

    for collision in [False,True]:
        t = setup('unavailable', True)
        t.evaluate('window.online=false')
        t.click('#go')
        t.wait_for_selector('#cloudNotice')
        assert t.evaluate('calls') == ['cloudProbe']
        t.evaluate("flag=>{window.collision=flag; window.online=true;dispatchEvent(new Event('online'))}", collision)
        t.wait_for_function("calls.includes('cloudEnroll')")
        if collision:
            t.wait_for_selector('#cloudNotice:text("Another iCloud library")')
            assert not t.evaluate('local.on') and t.input_value('#title') == 'A Private Place to Think'
        else:
            t.wait_for_function('local.on')
            t.wait_for_selector('#cloudNotice',state='hidden')
        t.evaluate("window.online=false;dispatchEvent(new Event('offline'))")
        t.click('#cloudNotice')
        t.click('#s_syncoff')
        t.click('.dlg .primary')
        t.wait_for_function("calls.includes('off')")
        t.evaluate("window.online=true;dispatchEvent(new Event('online'))")
        t.wait_for_timeout(250)
        assert t.evaluate("calls.at(-1)==='off' && !local.on && local.meta['cloud.pending']==='false'")
    assert not errors, errors
    print('Offline retry, conflicting library, active and pending opt-out passed.')
    browser.close()
