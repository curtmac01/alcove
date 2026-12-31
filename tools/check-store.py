"""Check privacy access with a disposable library and optionally capture listing drafts."""
from pathlib import Path
import os
exec(Path('tools/check-navigation.py').read_text().split('def run():')[0].replace('2200','5000').replace('window.qa={','window.qa={openSettings,openNoteInNotebook,').replace('has_touch=phone,','has_touch=phone,device_scale_factor=3 if phone else 1,'))
dest=os.environ.get('ALCOVE_DRAFTS')
try:
    for phone in (False,True):
        page(440 if phone else 1440,956 if phone else 900,phone)
        def capture(name):
            if dest:
                t.wait_for_timeout(900)
                t.screenshot(path=str(Path(dest)/(('iphone-' if phone else 'mac-')+name+'.png')))
        for title,slug in [('Weekly Example','weekly'),('Weekend Away','travel'),('Reading List','reading')]:
            t.evaluate("title=>qa.openNoteInNotebook(qa.all('note').find(n=>n.title===title).id)",title)
            if slug=='weekly':
                t.locator('#body ol.checklist li').first.click(position={'x':8,'y':9})
                t.evaluate('document.activeElement.blur();getSelection().removeAllRanges()')
                t.wait_for_function("!document.querySelector('#savestate').textContent.includes('Saving')")
            capture(slug)
        t.evaluate("qa.openSettings('data')")
        c('#s_privacy summary')
        expect(t.locator('#s_privacy p:visible').count()==7,'privacy sections visible')
        expect(t.locator('#s_privacy').evaluate('n=>n.scrollWidth<=n.clientWidth+1'),'policy fits width')
        t.locator('#s_privacy p').last.scroll_into_view_if_needed()
        expect(t.locator('#s_privacy p').last.evaluate('el=>el.getBoundingClientRect().bottom<=innerHeight'),'last section accessible')
        c('#s_privacy summary')
        expect(t.locator('#s_privacy p:visible').count()==0,'policy closes')
        t.close()
    expect(not errors,'no page errors')
finally:
    b.close()
    p.stop()
    server.shutdown()
