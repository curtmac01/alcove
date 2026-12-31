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
            + "\nwindow.qa={items,settings,all,save,renderAll,openDaily,blankNote,dayKey,flashbackGroups,shiftBack,fbBase,toggleShortcut,pins,flush,lock,go};",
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


def run():
    page()
    expect(t.input_value("#title") == "A Private Place to Think", "first-launch introduction")
    intro = "A Private Place to Think"
    def layout_is(mode):
        t.wait_for_function("""mode => {
            const app = document.querySelector('#app')
            return app.dataset.layout === mode && !app.classList.contains('sliding') &&
                app.getAnimations().every(a=>a.playState !== 'running')
        }""", arg=mode)
        assert t.get_attribute("#app", "data-layout") == mode
        left, notes, right = t.evaluate("""['side','list','rside'].map(id =>
            document.getElementById(id).getBoundingClientRect().width)""")
        assert (left > 1) == (mode == 'standard'), (mode, left)
        assert (notes > 1) == (mode != 'focus'), (mode, notes)
        assert (right > 1) == t.evaluate("document.querySelector('#app').classList.contains('calopen')")
    layout_is('standard')
    t.focus("#body")
    c("#layoutToggle")
    expect(t.evaluate("document.getElementById('app').getAnimations().length > 0"), "slide on layout change")
    layout_is('focus')
    expect(t.input_value("#title") == intro and t.evaluate("document.activeElement.id==='body'"), "focus keeps editor active")
    expect(t.is_visible("#cal"), "calendar stays open in Focus")
    c("#calbtn")
    layout_is('focus')
    expect(not t.evaluate("document.getElementById('app').classList.contains('calopen')"), "calendar toggles independently")
    t.keyboard.press("Escape")
    layout_is('standard')
    t.click("#layoutToggle", button="right")
    c('.pop button:has-text("Compact")')
    layout_is('compact')
    t.keyboard.press("Meta+Shift+f")
    layout_is('focus')
    t.click("#layoutToggle", button="right")
    t.keyboard.press("Escape")
    layout_is('focus')
    t.reload()
    t.wait_for_timeout(850)
    layout_is('focus')
    c("#layoutToggle")
    layout_is('compact')
    expect(t.get_attribute("#layoutToggle", "aria-pressed") == "false", "relaunch restores Focus and preceding layout")
    t.emulate_media(reduced_motion="reduce")
    expect(t.evaluate("folioRun('focus-mode') && !document.getElementById('app').getAnimations().length"), "View command respects Reduce Motion")
    layout_is('focus')
    t.keyboard.press("Meta+f")
    layout_is('compact')
    expect(t.evaluate("document.activeElement.id==='q'"), "search reveals note list")
    c("#menu")
    layout_is('standard')
    c("#calbtn")
    t.emulate_media(reduced_motion="no-preference")
    t.close()
    page()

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
    t.wait_for_selector("#listtitle:text-is('Daily Notes')")
    expect(not t.locator('#tools #newnote, #tools #viewOptions').count(), 'no redundant daily controls')
    prior = t.input_value('#title')
    for width in [1440,1100,920,760,1440]:
        t.set_viewport_size(dict(width=width,height=875))
        for _ in range(2):
            was_open = t.get_attribute('#calbtn','aria-expanded')=='true'
            c('#calbtn')
            t.wait_for_timeout(300)
            expect((t.locator('#rside').bounding_box()['width']>10) != was_open, f'calendar toggles at {width}')
            expect(t.input_value('#title')==prior,'calendar preserves daily note')
    c('#modeb')
    expect(t.is_visible('.row.compact') and not t.is_visible('.pop'), 'daily one tap list')
    c('#modeb')
    expect(not t.is_visible('.row.compact'),'daily one tap cards')
    c("#cal .cday.today")
    t.wait_for_function("() => document.querySelector('#title').value !== 'A Private Place to Think' && !document.querySelector('#body').innerText.trim()")
    expect(t.inner_text("#flash").strip() == "No memories for this date yet.", "quiet empty Flashback")
    seed()
    verify()
    t.hover('.memory:has-text("Snow at the cabin")')
    expect(t.is_visible('.memory:has-text("Snow at the cabin") small'), "hover preview")

    caltest()
    expect(t.locator("#cal .wk").count() == 0, "week numbers hidden by default")
    c("#setbtn")
    c(".setnav [data-pane=calendar]")
    c("#s_sw + span")
    t.keyboard.press("Escape")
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
    expect(not t.is_visible("#layoutToggle"), "Mac layout switch hidden on phone")
    c("#body a.wikilink")
    t.wait_for_function("() => document.querySelector('#title').value !== 'A Private Place to Think' && !document.querySelector('#body').innerText.trim()")
    seed()
    expect(t.is_visible("#phcrumb") and "Daily" in t.inner_text("#phcrumb"), "daily notebook path")
    expect(not t.is_visible("#phedpal") and not t.is_visible("#periodBar"), "quiet phone draft")
    t.set_viewport_size(dict(width=390, height=494))
    t.focus("#body")
    t.evaluate("document.documentElement.classList.add('kbfloat')")
    def bottom(selector):
        return t.eval_on_selector(selector, "el => parseFloat(getComputedStyle(el).paddingBottom)")
    gap = t.eval_on_selector("#tb button", "el => innerHeight - 30 - el.getBoundingClientRect().bottom")
    expect(4 <= gap <= 12, f"toolbar above simulated 30px overlap ({gap}px clear)")
    t.evaluate("document.querySelector('#app').classList.add('sideopen')")
    expect(bottom("#sidefoot") == 70, "floating accessory clears sidebar")
    t.evaluate("document.activeElement.blur()")
    expect(bottom("#sidefoot") == 10, "normal sidebar after dismissal")
    t.evaluate("document.querySelector('#app').classList.remove('sideopen')")
    t.wait_for_timeout(300)
    t.set_viewport_size(dict(width=390, height=844))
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
    c("#modeb")
    expect(t.is_visible('.row.compact'), 'phone one tap list')
    c("#modeb")
    expect(not t.is_visible('.row.compact'), 'phone one tap cards')
    c("#phoneCalendar")
    t.wait_for_timeout(300)
    expect(t.is_visible("#cal"), "light phone calendar")
    expect(not errors, "no page errors")


try:
    run()
finally:
    b.close()
    p.stop()
    server.shutdown()
