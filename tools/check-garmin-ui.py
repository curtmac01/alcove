"""Exercise the personal bridge with synthetic metrics only."""
from pathlib import Path
exec(Path('tools/check-navigation.py').read_text().split('def run():')[0].replace('2200','6500').replace('window.qa={','window.qa={openSettings,'))
try:
    for phone in [False,True]:
        page(390 if phone else 1300,800,phone)
        t.evaluate("qa.openDaily(qa.dayKey(new Date()))")
        t.evaluate("qa.openSettings('data')")
        expect(not t.query_selector('#s_garmin'),'no Garmin controls without native bridge')
        t.keyboard.press('Escape')
        t.evaluate("""window.connected=false;window.calls=[];window.webkit={messageHandlers:{folioGarmin:{postMessage:async m=>{
          calls.push(m);
          if(m.op==='connect')window.connected=true;
          if(m.op==='disconnect')window.connected=false;
          return m.op==='day'?{metrics:{Sleep:27240,Steps:4703,Workouts:0,"Sleep score":71,"Body Battery at wake":85,"Resting heart rate":55,"Overnight HRV":38,"Average stress":21,privateField:999}}:window.connected
        }}}}""")
        t.evaluate("qa.openSettings('data')")
        expect(t.evaluate("""() => {
          const nodes = [...document.querySelectorAll('.set h3, #s_garmin, #s_oura, #s_wipe, #s_nn')];
          const order = nodes.map(n=>n.id||n.textContent);
          return order.join('|').includes('s_nn|Integrations|s_garmin|s_oura|Danger Zone|s_wipe');
        }"""),'integrations grouped below imports and before erase')
        expect(t.locator('#s_garmin').count()==1,'one Garmin control')
        t.evaluate("window.realBridge=window.webkit.messageHandlers.folioGarmin;window.webkit.messageHandlers.folioGarmin={postMessage:async()=>({error:'storage'})}")
        c('#s_garmin:has-text("Connect")')
        t.wait_for_selector('#garminStatus:has-text("Keychain")')
        t.evaluate("window.webkit.messageHandlers.folioGarmin=window.realBridge")
        c('#s_garmin:has-text("Connect")')
        t.wait_for_selector('#s_garmin:has-text("Disconnect")')
        t.keyboard.press('Escape')
        c('#meta button:has-text("Garmin")')
        t.wait_for_selector('#scrim:has-text("7h 34m")')
        y,m,d=t.evaluate("calls.at(-1).date").split('-')
        expect(t.inner_text('#scrim h2')==f'Garmin · {m}-{d}-{y}', 'US date without changing request')
        expect(t.evaluate("""() => {
          const rows = [...document.querySelectorAll('.garminStats>div')];
          return rows.length===8 && rows.every(row=>{
            const [a,b]=[...row.children].map(n=>n.getBoundingClientRect());
            return b.left-a.right>=15 && Math.abs(b.right-row.getBoundingClientRect().right)<1;
          });
        }"""),'aligned values with spacing')
        t.locator('#scrim .dlg').screenshot(path='/tmp/garmin-'+('phone' if phone else 'mac')+'.png')
        expect('999' not in t.inner_text('#scrim'),'unknown fields excluded')
        expect(t.evaluate('calls.every(m=>m.library && !m.key)'),'library only')
        c('#scrim .primary')
        t.evaluate("qa.openSettings('data')")
        c('#s_garmin:has-text("Disconnect")')
        t.keyboard.press('Escape')
        expect(not t.is_visible('#meta button:has-text("Garmin")'),'hidden after disconnect')
        t.close()
    expect(not errors,'no page errors')
finally:
    b.close()
    p.stop()
    server.shutdown()
