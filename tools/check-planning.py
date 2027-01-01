"""Exercise the real guide links, starter pages, template migration and keyboard navigation."""
from pathlib import Path
exec(Path('tools/check-navigation.py').read_text().split('def run():')[0].replace('2200','5000').replace('window.qa={','window.qa={newNote,newFromTemplate,openNoteInNotebook,firstExamples,planBody,setupPlanning,periodKey,PLAN_FIRST,'))
playwright = p
try:
    for phone in (False,True):
        page(390 if phone else 1440,844,phone)
        def guide(p):
            t.evaluate("p=>qa.openNoteInNotebook(qa.all('note').find(n=>n.id.endsWith('-'+p+'-guide')).id)",p)
        def snap(name):
            t.wait_for_timeout(160)
            t.locator('#ed').screenshot(path='/tmp/plan-'+name+('-phone' if phone else '-mac')+'.png')
        expect(t.evaluate("qa.all('note').some(n=>n.title==='A Quick Tour' && n.text.includes('Open the calendar.'))"), 'walkthrough kept')
        for i,p in enumerate(['day','week','month','quarter','year']):
            guide(p)
            ids=t.locator('#listbody .row').evaluate_all("rows=>rows.map(r=>r.dataset.id)")
            expect(len(ids)==3 and ids[0].endswith('-'+p+'-guide') and any(i.endswith('-'+p+'-sample') for i in ids),p+' three starter notes with guide first '+str(ids))
            expect(t.locator('#body a.wikilink:not(.broken)').count()==4,p+' links')
            if p=='day': snap('guide')
            c('#body a.wikilink')
            expect(t.input_value('#title').endswith(' Example') and t.locator('#body ol li').count()==3,p+' filled example')
            if p=='week':
                expect(t.input_value('#title').endswith('Weekly Example'),'week title')
                goals=t.locator('#body ol.checklist > li')
                for j in range(2):
                    goals.nth(j).click(position={'x':8,'y':10})
                expect(goals.first.evaluate("n=>n.dataset.checked==='true' && getComputedStyle(n).textDecorationLine==='none' && getComputedStyle(n).color===getComputedStyle(n.parentNode).color"),'completed goals stay legible')
                snap('example')
            guide(p)
            c('#body [data-note=alcove-now-'+p+']')
            t.wait_for_selector('#body a[data-note=alcove-templates]',state='detached')
            title=t.input_value('#title')
            expect(t.evaluate("""([p,title])=>qa.all('note').filter(n=>n.title===title && (p==='day' ? n.daily===qa.dayKey(new Date()) : n.period===p && n.pkey===qa.periodKey(p,new Date()))).length===1""",[p,title]),p+' live page')
            if p=='day':
                expect(not t.inner_text('#body').strip(),'blank daily page')
            else:
                expect(t.locator('#body ol li').count()==3 and not t.inner_text('#body ol').strip(),p+' open writing slots')
            if p=='week':
                expect(t.locator('#body h2').all_text_contents()==['Monday Vision','Friday Reflection'],'weekly rhythm')
                snap('weekly')
                row=t.locator('#body ol.checklist > li').first
                row.click(position={'x':8,'y':10})
                expect(row.get_attribute('data-checked')=='true','check a goal')
                guide(p)
                c('#body [data-note=alcove-now-week]')
                t.wait_for_selector('#body ol.checklist li[data-checked=true]')
                expect(row.get_attribute('data-checked')=='true','goal saved after reopening')
            if i < 4:
                guide(p)
                t.keyboard.press('Meta+'+str(i+1))
                t.wait_for_selector('#body a[data-note=alcove-templates]',state='detached')
                expect(t.input_value('#title')==title,p+' key opens same page')
        guide('day')
        c('#body [data-note=alcove-daily-settings]')
        t.wait_for_selector('#s_tpl')
        titles=t.locator('[data-note-title] option:checked').all_text_contents()
        expect(len(titles)==5 and titles[1].startswith('Week of ') and titles[3].startswith('Q') and all('YYYY' not in x and ' · ' not in x for x in titles),'plain title examples '+str(titles))
        expect(not t.input_value('#s_tpl'),'daily defaults to blank')
        for kind in ['week','month','quarter','year']:
            expect(t.locator('#s_pt_'+kind+' option:checked').inner_text()==kind.title()+'ly Note',kind+' settings')
        t.keyboard.press('Escape')
        c('#body [data-note=alcove-templates]')
        expect(t.is_visible('#listtitle') and t.inner_text('#listtitle')=='Templates','templates link')
        expect(t.evaluate("qa.all('note').find(n=>n.title==='Daily Note').html.match(/<p>/g).length===2"), 'two daily prompts')
        js("""const s=settings(), notes=qa.all('note'), old=notes.find(n=>n.title==='Weekly Note'), edited=notes.find(n=>n.title==='Monthly Note');
            old.html=qa.PLAN_FIRST.find(([name])=>name===old.title)[1];save(old);
            edited.html='<p>My own plan</p>';save(edited);delete s.planningV1;save(s);qa.setupPlanning();await flush()""")
        expect(t.evaluate("qa.all('note').find(n=>n.title==='Weekly Note').html.includes('Monday Vision') && qa.all('note').find(n=>n.title==='Monthly Note').html==='<p>My own plan</p>'"),'only untouched starters migrate')
        js("""const s=settings(), notes=qa.all('note');
            for (const p of ['week','year']) {
                const n=notes.find(n=>n.id.endsWith('-'+p+'-sample')), prior=qa.firstExamples[p];
                const guide=notes.find(n=>n.id.endsWith('-'+p+'-guide'));
                guide.html=guide.html.replace(n.title,'Example · '+prior.sample);save(guide);
                n.title='Example · '+prior.sample;
                n.html=qa.planBody(p,true,prior,true)+(p==='year'?'<p>My goal</p>':'');save(n);
            }
            delete s.planningExamplesV4;save(s);qa.setupPlanning();await flush()""")
        expect(t.evaluate("""qa.all('note').some(n=>n.id.endsWith('-week-guide') && n.html.includes('Weekly Example')) &&
            qa.all('note').some(n=>n.id.endsWith('-year-sample') && n.html.includes('My goal'))"""),'refresh sample links and preserve edits')
        t.reload()
        t.wait_for_selector('#app:not(.hidden)')
        expect(t.evaluate("qa.all('note').filter(n=>n.id.endsWith('-guide')).length===5"),'no duplicates')
        t.clock.set_fixed_time('2032-06-16T17:00:00Z')
        for index,kind in enumerate(['day','week','month','quarter'],1):
            guide(kind)
            c('#body [data-note=alcove-now-'+kind+']')
            t.wait_for_selector('#body a[data-note=alcove-templates]',state='detached')
            title=t.input_value('#title')
            expect(t.evaluate('''([kind,title])=>qa.all("note").some(n=>n.title===title &&
                (kind==="day"?n.daily===qa.dayKey(new Date()):n.period===kind&&n.pkey===qa.periodKey(kind,new Date())))''',[kind,title]),kind+' date rollover')
            guide(kind)
            t.keyboard.press('Meta+'+str(index))
            t.wait_for_selector('#body a[data-note=alcove-templates]',state='detached')
            expect(t.input_value('#title')==title,'shortcut matches live link after rollover')
        t.evaluate('''localStorage.setItem('alcove.keyboard.v1',JSON.stringify({search:['⌘1']}));
            localStorage.removeItem('alcove.planningKeys.v1')''')
        t.reload()
        t.wait_for_selector('#app:not(.hidden)')
        t.keyboard.press('Meta+1')
        expect(t.evaluate("document.activeElement.id==='q'"),'custom shortcut wins over new default')
        js("""const s=settings(), guide=qa.all('note').find(n=>n.id.endsWith('-week-guide'));
            guide.pinned=false;save(guide);delete s.planningGuidesPinned;save(s);qa.setupPlanning();
            if(!guide.pinned) throw Error('existing guide not pinned');
            guide.pinned=false;save(guide);qa.setupPlanning();await flush()""")
        expect(t.evaluate("qa.all('note').some(n=>n.id.endsWith('-week-guide')&&!n.pinned)"),'manual unpin respected')
        t.clock.set_fixed_time('2034-03-15T17:00:00Z')
        for kind in ['day','week','month','quarter','year']:
            guide(kind)
            t.evaluate('qa.newNote()')
            first=t.input_value('#title')
            expected={'day':'Wednesday, March 15, 2034','month':'March 2034','quarter':'Q1 2034','year':'2034'}
            expect(first.startswith('Week of March ') if kind=='week' else first==expected[kind],kind+' automatic title '+first)
            t.evaluate('qa.newNote()')
            expect(t.input_value('#title')==first+' (2)',kind+' extra page')
            guide(kind)
            c('#body [data-note=alcove-now-'+kind+']')
            expect(t.input_value('#title')==first,kind+' original calendar page')
            if kind=='month':
                expect(t.inner_text('#body').strip()=='My own plan','edited monthly template')
            else:
                expect(t.locator('#body ol.checklist li').count()==(0 if kind=='day' else 3),kind+' manual template')
        guide('week')
        t.evaluate("qa.newFromTemplate(qa.all('note').find(n=>n.title==='Daily Note').id)")
        expect(t.input_value('#title').startswith('Week of March '),'explicit template gets notebook title')
        expect('Worth remembering' in t.inner_text('#body') and 'Monday Vision' not in t.inner_text('#body'),'explicit template replaces default')
        guide('week')
        c('#body [data-note=alcove-daily-settings]')
        t.select_option('#s_df',value='YYYY-MM-DD')
        t.select_option('#s_ps_week',value='[Week] w, gggg')
        t.select_option('#s_pt_week',value='')
        t.select_option('#s_pt_quarter',label='Monthly Note')
        t.keyboard.press('Escape')
        js('await flush()')
        t.reload()
        t.wait_for_selector('#app:not(.hidden)')
        guide('week')
        t.evaluate('qa.newNote()')
        expect(t.input_value('#title').startswith('Week ' ) and 'of' not in t.input_value('#title'),'weekly title preference survives restart')
        expect(not t.inner_text('#body').strip(),'None survives restart')
        guide('quarter')
        t.evaluate('qa.newNote()')
        expect(t.inner_text('#body').strip()=='My own plan','template choice survives restart')
        t.close()
    expect(not errors,'no page errors')
finally:
    b.close()
    playwright.stop()
    server.shutdown()
