"""Run at repo root with Python Playwright and Chromium installed. Uses temporary browser data."""

from playwright.sync_api import sync_playwright
import os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread

server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="Alcove/web")
)
Thread(target=server.serve_forever, daemon=True).start()
p = sync_playwright().start()
b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
errors = []


def page(w=1440, h=875, phone=False, theme="dark"):
    global t, c
    t = b.new_page(
        viewport=dict(width=w, height=h),
        has_touch=phone,
        locale="en-US",
        color_scheme=theme,
    )
    t.set_default_timeout(2200)
    t.on(
        "pageerror",
        lambda e: (print("PAGE ERROR", e, e.stack[:240]), errors.append(str(e))),
    )
    t.add_init_script(
        "Object.defineProperty(navigator,'platform',{value:'MacIntel'});"
        + ("window.folioPlatform='ios';" if phone else "")
    )
    t.route(
        "**/app.js",
        lambda r: r.fulfill(
            content_type="text/javascript",
            body=open("Alcove/web/app.js").read()
            + "\nwindow.qa={curNote,trashNote,newNote,slashTime,items,settings,all,save,renderAll,openDaily,blankNote,dayKey,flashbackGroups,shiftBack,fbBase,toggleShortcut,pins,flush,lock,go};",
        ),
    )
    t.goto(f"http://127.0.0.1:{server.server_port}")
    c = t.tap if phone else t.click
    c("#go")
    t.wait_for_timeout(650)


def expect(ok, msg):
    assert ok, msg
    print("ok", msg, flush=True)


def js(code):
    return t.evaluate(
        "async()=>{const {items,settings,save,renderAll,blankNote,dayKey,shiftBack,fbBase,flush}=qa;"
        + code
        + "}"
    )


def seed():
    js("""let d=fbBase();for(let i=1;i<=20;i++){
 let k=dayKey(shiftBack(d,i,'year')); save(blankNote({daily:k,title:i===2?'Snow at the cabin':'Entry '+i,text:'Winter walk '+i,html:'<p>Winter walk '+i+'</p>'}))}
 save(blankNote({title:'Secret title',locked:true,text:'SECRET TEXT',createdAt:shiftBack(d,1,'year').getTime()}))
 save(blankNote({title:'Six months earlier',createdAt:shiftBack(d,6,'month').getTime()}))
 for(let i=0;i<25;i++)save({id:'test'+i,type:'notebook',title:'Travel '+i})
 renderAll();await flush()""")


def verify():
    expect(
        t.locator(".memory").count() == 22,
        "20 years and multiple entries including interval",
    )
    expect(
        "SECRET" not in t.inner_html("#flash")
        and "Secret title" not in t.inner_html("#flash"),
        "locked preview redacted",
    )
    expect(
        t.eval_on_selector(".memories", "e=>e.scrollHeight>e.clientHeight"),
        "independent history scroll",
    )


def caltest():
    old = t.input_value("#title")
    c('.memory:has-text("Snow at the cabin")')
    t.wait_for_timeout(130)
    expect(t.input_value("#title") == "Snow at the cabin", "open past note")
    expect(t.locator(".memory").count() == 22, "history anchor")
    c('#periodBar button:has-text("Return")')
    t.wait_for_timeout(130)
    expect(t.input_value("#title") == old, "return to original note")


def undo_checks():
    for width in (320, 375, 430):
        page(width, 520, True)
        t.evaluate("qa.newNote()")
        t.fill("#body", "Last words 🦉")
        note_id = t.evaluate("qa.curNote().id")
        # Exercise the path where no menu moves focus away from the keyboard.
        t.evaluate("qa.trashNote(qa.curNote())")
        expect(t.evaluate("document.activeElement.id === 'body'"), "editor retains focus")
        c(".toast button:has-text('Undo')")
        t.evaluate("qa.flush()")
        t.reload()
        t.wait_for_selector("#app:not(.hidden)")
        expect(t.evaluate("""id => {
            const note = qa.items.get(id);
            return note && !note.deletedAt && note.text === 'Last words 🦉';
        }""", note_id), f"Undo restores the complete note after reload at {width}px")
        t.close()


def writing_checks():
    for phone in (False, True):
        page(375 if phone else 1350, 812, phone)
        t.evaluate("qa.newNote()")
        expect(t.evaluate("[0,12,19].map(h=>qa.slashTime(new Date(2026,1,1,h,h===19?57:5)))") ==
               ["12:05 AM", "12:05 PM", "7:57 PM"], "local 12-hour clock with a space")
        if not phone:
            expect(not t.is_visible("#tb"), "Mac title stays clear of formatting")
            t.focus("#body")
            bar, footer = (t.locator(s).bounding_box() for s in ("#tb", "#edfoot"))
            expect(abs(bar["x"] + bar["width"]/2 - footer["x"] - footer["width"]/2) < 1
                   and 0 < footer["y"] - bar["y"] - bar["height"] < 24, "toolbar centered above footer")
            t.keyboard.press("Escape")
            expect(not t.is_visible("#tb"), "Escape returns to reading")
            t.eval_on_selector("#body", "e => e.innerHTML = '<p>Long note line</p>'.repeat(100)")
            t.eval_on_selector("#edscroll", "e => e.scrollTop = 800")
            def reading_position():
                return t.eval_on_selector("#edscroll", "e => [e.scrollTop, e.clientHeight, e.querySelector('p').getBoundingClientRect().top]")
            before = reading_position()
            area = t.locator("#edscroll").bounding_box()
            for offset in (260, 40):
                t.mouse.click(area["x"] + area["width"]/2, area["y"] + area["height"] - offset)
                t.wait_for_timeout(100)
                expect(t.is_visible("#tb") and reading_position() == before, "editing keeps scrolled note stationary")
                expect(t.evaluate("""() => {
                    const caret = getSelection().getRangeAt(0).getBoundingClientRect();
                    const bar = document.querySelector('#tb').getBoundingClientRect();
                    return caret.bottom <= bar.top || caret.top >= bar.bottom;
                }"""), "toolbar clears insertion line")
                t.keyboard.press("Escape")
                expect(reading_position() == before, "reading keeps scrolled note stationary")
            t.eval_on_selector("#body", "e => e.replaceChildren()")
            t.focus("#body")
            c("#writingFocus")
            expect(not any(t.is_visible(i) for i in ["#tb", "#side", "#list", "#rside"]), "quiet editor")
            t.keyboard.press("Escape")
        else:
            expect(not t.is_visible("#writingFocus"), "no writing focus on iPhone")
            t.focus("#body")
        expect(t.is_visible("#tb"), "restore formatting")
        c("#body")
        t.keyboard.type("https://example.org/a /time")
        expect(t.is_visible("#slashMenu"), "time command")
        if phone:
            c("#slashMenu button")
        else:
            t.keyboard.press("Enter")
        expect(t.inner_text("#body").strip().endswith((" AM", " PM")) and
               t.inner_text("#body").startswith("https://example.org/a "), "insert time, preserve URL")
        t.keyboard.press("Enter")
        c("#tb [data-overflow]")
        t.locator(".pop").get_by_text("Goal Checklist",exact=True).click()
        expect(t.locator("#body ol.checklist > li").count()==3 and t.inner_text("#body").startswith("https://"), "toolbar adds goals and preserves text")
        for name, selector in [("goal","ol.checklist"), ("heading","h2"), ("checklist","ul.checklist"), ("divider","hr"), ("template",None)]:
            t.evaluate("qa.newNote()")
            t.focus("#body")
            t.keyboard.type("/" + name)
            t.keyboard.press("Enter")
            if selector:
                expect(t.locator("#body " + selector).count() > 0, name)
                if name=="checklist":
                    row=t.locator("#body ul.checklist > li").first
                    row.click(position={"x":7,"y":9})
                    expect(row.evaluate("""n=>getComputedStyle(n,'::before').backgroundColor==='rgb(113, 114, 125)' &&
                        getComputedStyle(n).textDecorationLine==='line-through'"""),"ordinary checklist stays gray with strikethrough")
                if name=="goal":
                    rows=t.locator("#body ol.checklist > li")
                    expect(rows.count()==3,"three goals")
                    t.keyboard.type("Read")
                    expect(rows.first.inner_text()=="Read","ready to write in first goal")
                    for index,label in [(1,"Walk"),(2,"Write")]:
                        rows.nth(index).click()
                        t.keyboard.type(label)
                    for index in [1,0,2]:
                        rows.nth(index).click(position={"x":7,"y":9})
                        expect(t.locator(".goalFX i").count()==(12 if index==2 else 0),"sparks only on completion")
                    expect(not t.locator("#body .goalFX").count(),"effects outside editor")
                    rows.last.click(position={"x":7,"y":9})
                    expect(not t.locator(".goalFX i").count(),"undo clears sparks")
                    rows.last.click(position={"x":7,"y":9})
                    rows.last.click()
                    t.keyboard.press("End")
                    for label in ["Call","Run"]:
                        t.keyboard.press("Enter")
                        t.keyboard.type(label)
                        expect(rows.last.get_attribute("data-checked")=="false","new goal starts unchecked")
                    expect(rows.count()==5 and rows.nth(2).get_attribute("data-checked")=="true","extend completed list to five")
                    rows.last.click(position={"x":7,"y":9})
                    expect(not t.locator(".goalFX i").count(),"fifth row is not the last unfinished goal")
                    rows.nth(3).click(position={"x":7,"y":9})
                    expect(t.locator(".goalFX i").count()==12,"celebrate final outstanding goal")
            else:
                c("#slashMenu button:has-text('Packing')")
                expect("/template" not in t.inner_text("#body"), name)
                expect(len(t.inner_text("#body").strip()) > 12, "template content")
        t.evaluate("qa.flush()")
        t.evaluate("""window.webkit={messageHandlers:{folioSync:{postMessage:async()=>window.mockStatus}}}""")
        for patch,state in [({}, "done"), ({"busy":True},"busy"), ({"queued":True},"busy"),
                            ({"skipped":1},"warning"), ({"error":"Failed"},"warning"), ({"last":None},"idle")]:
            t.evaluate("async patch=>{window.mockStatus={on:true,cloudEnabled:true,last:Date.now(),...patch};await folioSyncStatusChanged()}",patch)
            expect(t.get_attribute("#syncBadge","data-state")==state, "sync " + state)
        t.context.set_offline(True)
        t.wait_for_selector("#syncBadge[data-state=offline]", state="attached" if phone else "visible")
        t.context.set_offline(False)
        t.close()


def run():
    page()
    expect(t.input_value("#title") == "A Private Place to Think", "first-launch introduction")
    intro = "A Private Place to Think"

    def active(label):
        labels = t.locator("#sidescroll .nav.on .lbl").all_text_contents()
        expect(labels == [label], f"expected only {label} active, got {labels}")

    active(intro)
    expect(t.inner_text("#listtitle") == "Getting Started", "first launch opens Getting Started")

    def shortcut():
        c('.nav[data-kind=file]:has-text("A Private Place to Think")')
        active(intro)
        expect(t.inner_text("#listtitle") == "Getting Started" and t.input_value("#title") == intro, "shortcut opens owning notebook")

    shortcut()
    c('.nav[data-kind=reminders]:not([data-pin])')
    active("Reminders")
    shortcut()
    c('.nav[data-kind=notebook]:has-text("Getting Started")')
    active("Getting Started")
    c('.nav[data-kind=daily]:not([data-pin])')
    active("Today")
    shortcut()
    c("#body a.wikilink")
    active("Today")
    expect(t.inner_text("#listtitle") == "Daily", "intro link opens Daily")
    c("#cal .cday.today")
    t.wait_for_function("() => document.querySelector('#title').value !== 'A Private Place to Think' && !document.querySelector('#body').innerText.trim()")
    seed()
    verify()
    t.hover('.memory:has-text("Snow at the cabin")')
    expect(t.is_visible('.memory:has-text("Snow at the cabin") small'), "hover preview")

    caltest()
    expect(t.locator("#cal .wk").count() == 0, "week numbers hidden by default on Mac")
    c("#setbtn")
    c(".setnav [data-pane=calendar]")
    c("#s_sw + span")
    t.keyboard.press("Escape")
    expect(t.is_visible("#cal .wk"), "week numbers available on request")
    for sel in ["[data-week]", "[data-per=month]", "[data-per=year]"]:
        c("#cal " + sel)
        t.wait_for_selector('.dlg .primary, #periodBar button:has-text("Return")')
        if t.is_visible(".dlg .primary"):
            c(".dlg .primary")
        t.wait_for_timeout(160)
        expect(
            t.inner_text("#listtitle") == "Daily Notes"
            and t.is_visible('#periodBar button:has-text("Return")'),
            "calendar context " + sel,
        )
        c('#periodBar button:has-text("Return")')
    expect(not t.is_visible('#periodBar'), "no date picker on Mac")
    for offset in [-1,1]:
        key = js(f"let d=new Date(); d.setDate(d.getDate()+({offset}));return dayKey(d)")
        c(f'#cal [data-day="{key}"]')
        if t.is_visible('.dlg .primary'):
            c(".dlg .primary")
        t.wait_for_timeout(200)
        expect(js(f"return qa.all('note').some(n=>n.daily==='{key}' && n.title===document.querySelector('#title').value)"), "calendar day "+key)
        c('.nav[data-kind=daily]')
    c("[data-tab=notebooks]")
    expect(t.locator(".nav[data-kind=notebook]").count() >= 25, "large notebook library")
    c('[data-id=test21] [data-more]')
    c('.pop :text("Add to Shortcuts")')
    c("[data-tab=home]")
    expect(t.is_visible("[data-pin=test21]"), "pin notebook")
    t.locator("[data-pin=test21]").drag_to(t.locator("[data-pin]").first)
    expect(js("return qa.pins()[0].id") == "test21", "drag pin to top")
    c("[data-pin=test21]")
    c("#createFirst")
    t.fill("#title", "UI check")
    c("#newnote")
    expect(t.inner_text("#listtitle") == "Travel 21", "compose in selected notebook")
    c("[data-tab=tags]")
    c(".nav[data-kind=tag] [data-more]")
    c('.pop :text("Add to Shortcuts")')
    c("[data-tab=home]")
    expect(t.locator("[data-pin][data-kind=tag]").count() == 1, "pin tag")
    c("[data-act=addsc]")
    t.fill("#palscrim input","Travel 22")
    c('#palscrim :text("Travel 22")')
    expect(t.is_visible('[data-pin=test22]'), "find and add shortcut")
    c("[data-kind=notes]")
    c("#modeb")
    expect(t.locator(".row.compact").count() > 0, "switch list density")
    c("#viewOptions")
    c('.pop :text-is("Title")')
    expect(js("return settings().sort") == "title", "sort")
    c("#newnote")
    t.fill("#title", "Persist me")
    t.locator("#body").fill("A private body")
    c("#edicons [data-act=fav]")
    expect(t.is_visible('[data-pin]:has-text("Persist me")'), "pin individual note")
    t.click('[data-pin]:has-text("Persist me")',button="right")
    c('.pop :text("Remove Shortcut")')
    expect(not t.locator('[data-pin]:has-text("Persist me")').count(), "unpin note")
    expect(t.is_visible('.nav[data-kind=reminders] + .nav[data-kind=trash]'), "Trash follows Reminders")
    c(".nav[data-kind=trash]")
    expect(t.inner_text("#listtitle") == "Trash", "trash")
    c("#setbtn")
    c(".setnav [data-pane=flashback]")
    expect(t.is_visible("#s_fbsel"), "flashback settings")
    t.keyboard.press("Escape")
    c(".flashToggle")
    js("await flush()")
    t.reload()
    t.wait_for_timeout(850)
    expect(
        t.get_attribute(".flashToggle", "aria-expanded") == "false", "persist collapse"
    )
    expect(js("return qa.pins()[0].id") == "test21", "pin order on relaunch")
    c(".flashToggle")
    c("[data-kind=notes]")
    t.fill("#q", "Persist me")
    c("#listbody .row")
    expect(t.inner_text("#body") == "A private body", "body saved through reload")
    t.fill("#q", "")
    c(".nav[data-kind=daily]:not([data-pin])")
    t.wait_for_timeout(250)
    # The calendar uses an independent column even at the minimum Mac width.
    if t.get_attribute('#calbtn','aria-expanded') == 'true':
        c('#calbtn')
    for w in [760, 1000, 1001, 1100, 1240, 1280, 1366, 1440]:
        t.set_viewport_size(dict(width=w, height=805))
        width = t.eval_on_selector(
            "#edwrap", "e=>e.clientWidth-parseFloat(getComputedStyle(e).paddingLeft)*2"
        )
        expect(width >= 380, "editor at " + str(w) + " = " + str(width))
    page(390, 844, True)
    c("#body a.wikilink")
    t.wait_for_function("() => document.querySelector('#title').value !== 'A Private Place to Think' && !document.querySelector('#body').innerText.trim()")
    expect(t.evaluate("!document.activeElement.isContentEditable") and not t.is_visible("#tb"), "link opens in reading mode")
    c("#title")
    t.set_viewport_size(dict(width=390, height=480))
    t.evaluate("document.documentElement.classList.add('native')")
    expect(t.evaluate("getComputedStyle(document.querySelector('#ed')).paddingTop") == "0px", "no Mac title bar on phone")
    for field in ["#title", "#body"]:
        t.focus(field)
        expect(not t.is_visible("#edfoot"), "no save footer jump from " + field)
        bar = t.locator("#tb").bounding_box()
        expect(bar and 0 < bar["y"] and bar["y"] + bar["height"] <= 481, "format bar visible from " + field)
    expect(t.evaluate("getComputedStyle(document.querySelector('#body')).fontSize") == "15px", "phone body size")
    c("#tb [data-kb]")
    expect(not t.is_visible("#tb"), "dismiss keyboard and toolbar")
    t.set_viewport_size(dict(width=390, height=844))
    seed()
    expect(t.is_visible("#phcrumb") and "Daily" in t.inner_text("#phcrumb"), "daily notebook path")
    expect(not t.is_visible("#phedpal") and not t.is_visible("#periodBar"), "quiet phone draft")
    touch = t.context.new_cdp_session(t)
    for event, x in [("touchStart", 386), ("touchMove", 285), ("touchEnd", None)]:
        touch.send("Input.dispatchTouchEvent", dict(type=event, touchPoints=[] if x is None else [dict(x=x, y=410)]))
    t.wait_for_timeout(300)
    verify()
    caltest()
    c("#back")
    c("#menu")
    c("#setbtn")
    c(".setnav [data-pane=security]")
    expect(t.is_visible("section[data-pane=security]"), "iPhone settings")
    t.keyboard.press("Escape")
    page(375, 812, True, "light")
    c("#back")
    expect(t.inner_text("#listtitle") == "Getting Started", "back to introductory notebook")
    c("#menu")
    c(".nav[data-kind=notes]:not([data-pin])")
    c("#phoneCalendar")
    t.wait_for_timeout(300)
    expect(t.is_visible("#cal"), "light phone calendar")
    expect(t.locator("#cal .wk").count() == 0, "week numbers hidden by default on iPhone")
    for phone in (True, False):
        page(375 if phone else 1050, 667, phone)
        if phone:
            c("#back")
        c("#fabnew" if phone else "#newnote")
        title = "A long note title about a weekend in the mountains with friends"
        t.fill("#title", title)
        expect(t.eval_on_selector("#title", "e=>e.scrollWidth<=e.clientWidth+1 && e.scrollHeight<=e.clientHeight+1"), "title wraps")
        t.press("#title", "Enter")
        expect(t.evaluate("document.activeElement.id==='body'") and t.input_value("#title")==title, "Return edits body")
        if phone:
            c("#back")
        t.fill("#q", "no such result here")
        expect(t.inner_text("#listsub") == "0 results", "compact result count")
        c("#searchAll")
        expect(t.input_value("#q") == "no such result here" and t.inner_text("#listtitle") == "Notes", "widen search without losing query")
        c("#clearResults")
        expect(t.input_value("#q") == "" and t.locator("#listbody .row").count(), "clear search restores notes")
        js("""save({id:'emptyTravel',type:'notebook',title:'Travel'});
              await qa.go({kind:'notebook',id:'emptyTravel'})""")
        expect(t.inner_text(".listPrompt strong") == "Start something here", "guided notebook")
        c("#chooseFirst")
        c('.pop :text-is("Packing List")')
        t.wait_for_selector('#body :text("Destination")')
        expect(t.inner_text("#listtitle") == "Travel", "template in selected notebook")
        t.focus("#body")
        if phone:
            t.set_viewport_size(dict(width=375, height=480))
        for width in ([320, 390, 430] if phone else [280, 340, 475]):
            if phone:
                t.set_viewport_size(dict(width=width, height=480))
            else:
                t.eval_on_selector("#tb", "(e,w)=>e.style.width=w+'px'", width)
            t.wait_for_function("""() => {
                const bar=document.querySelector('#tb');
                return bar.scrollWidth <= bar.clientWidth && bar.clientWidth > 0;
            }""")
            t.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))")
            expect(t.eval_on_selector("#tb", """e=>e.scrollWidth<=e.clientWidth &&
              [...e.querySelectorAll('button:not([hidden])')].every(x=>{
                const r=x.getBoundingClientRect(), b=e.querySelector('button:not([hidden])').getBoundingClientRect();
                return Math.abs(r.y+r.height/2-b.y-b.height/2)<2;
              })"""), f"one toolbar row at {width}")
            if width in [280, 475]:
                expect(t.is_visible('[data-cmd="strikeThrough"]') == (width == 475), "overflow reverses on resize")
        t.evaluate("""() => {
            const range = document.createRange();
            range.selectNodeContents(document.querySelector('#body b'));
            getSelection().removeAllRanges(); getSelection().addRange(range);
        }""")
        c("#tb [data-overflow]")
        c('.pop :text-is("Heading 3")')
        expect(t.is_visible('#body h3:has-text("Destination")'), "overflow acts on selected text")

    for width, height, phone in [(320, 568, True), (760, 560, False)]:
        page(width, height, phone, "light")
        t.evaluate("document.documentElement.classList.add('native')")
        if phone:
            c("#back")
        js("""save({id:'long-code',type:'reminder',title:'Confirm reservation ' + 'A'.repeat(64),
              at:Date.now()+3600000,repeat:'weekly',done:false}); await qa.go({kind:'reminders'})""")
        expect(t.eval_on_selector("#listbody", "e=>e.scrollWidth<=e.clientWidth"), "long reminder wraps")
        c('[data-id="long-code"] .remTitle')
        expect(t.is_visible("#f_at"), "standalone reminder opens editor")
        t.keyboard.press("Escape")
        trip = '.rem:has-text("Pack for the weekend")'
        expect("Weekend Away" in t.inner_text(trip), "linked note name in Reminders")
        c(trip + " .remTitle")
        expect(t.input_value("#title") == "Weekend Away" and not t.is_visible("#scrim"), "open linked note")
        c("#meta .remTime")
        expect(t.input_value("#f_title") == "Pack for the weekend", "edit attached reminder from note")
        t.fill("#f_at", "2020-01-02T09:00")
        c(".dlg .primary")
        t.wait_for_selector("#meta .remTime.due")
        if phone:
            c("#back")
        c(trip + " .remTime.due")
        t.fill("#f_at", "2099-01-02T09:00")
        c(".dlg .primary")
        t.wait_for_selector(trip + " .remTime:not(.due)")
        expect(t.locator("#meta .remTime:not(.due)").count() == 1, "reschedule updates original reminder")
        c(trip + " .cb")
        expect(not t.locator("#meta .remTime").count(), "completed reminder removed from note")
        c(trip + " .cb")
        expect(t.locator("#meta .remTime").count() == 1, "reopened reminder returns to note")
        c(trip + " .remTitle")
        c("#meta .remTime")
        c(".removeReminder")
        expect(not t.locator("#meta .remTime").count() and not t.locator(trip).count()
               and t.input_value("#title") == "Weekend Away", "remove only the linked reminder")
        js("await flush()")
        c('.toast:has-text("Reminder removed") button')
        expect(t.locator("#meta .remTime").count() == 1 and t.locator(trip).count() == 1,
               "undo restores reminder and its note link")
        if phone:
            c("#back")
        c('[data-id="long-code"] .remTitle')
        c(".removeReminder")
        expect(js("return !items.has('long-code')"), "remove standalone repeating reminder")
        c("#fabnew" if phone else "#newrem")
        expect(not t.locator(".removeReminder").count(), "new reminder has no remove action")
        t.keyboard.press("Escape")
        if phone:
            expect(t.locator("#listmore").bounding_box()["x"] > width * .7, "reminder menu stays on right")
        c("#menu")
        expect(t.evaluate("""() => {
            const size = kind => getComputedStyle(document.querySelector('.nav[data-kind=' + kind + '] .lbl')).fontSize;
            return size('file') === size('notebook');
        }"""), "note and notebook shortcuts match")
        c("#setbtn")
        for pane in ("general", "toolbar", "daily", "advanced"):
            c(f".setnav [data-pane={pane}]")
            if pane == "general":
                expect(t.eval_on_selector("section[data-pane=general] select", """e =>
                    getComputedStyle(e).fontSize === getComputedStyle(e.closest('.line').firstElementChild).fontSize
                """), "dropdown matches its label")
            expect(t.eval_on_selector(".setdlg", """f=>{
              const d=f.querySelector('.acts button').getBoundingClientRect();
              return d.bottom<=f.getBoundingClientRect().bottom && f.scrollHeight<=f.clientHeight+1;
            }"""), "Done stays visible in " + pane)
            if phone:
                t.eval_on_selector(".set", "e=>e.scrollTop=e.scrollHeight")
                expect(t.locator(".setback").bounding_box()["y"] > 0, "settings back stays visible")
                c(".setback")
        c(".setdlg .acts [data-x]")
        expect(not t.is_visible(".setdlg"), "Done dismisses settings")
    writing_checks()
    undo_checks()
    expect(not errors, "no page errors")


try:
    run()
finally:
    b.close()
    p.stop()
    server.shutdown()
