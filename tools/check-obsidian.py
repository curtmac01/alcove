"""Imports a made-up Obsidian vault, then exports, edits and pastes the formatting it brings in.
Run: python tools/check-obsidian.py
"""
import base64, io, os, re, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1] / 'Alcove/web'
PIC = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
API = '''
window.qa = {C, items, notes, clean, htmlText, toMD, mdToHTML, portableZip, runImport, flush, ready: () => !!store && hasSodium,
  async start() { const r = await C.createKeyring('Test-Example-456'); cipher = r.cipher; keyring = r.keyring; await store.setMeta('keyring', keyring); await loadAll(); enterApp(); await flush(); },
  open: id => { sel = id; loadedId = null; openLocked = null; renderAll(); }, commitBody,
};
window.saved = [];
window.webkit = {messageHandlers:{folioSave:{postMessage: async m => { saved.push(m); return true; }}}};
'''
PICTURE, FILE = '<img data-file alt="pic one.png">', '<a class="attach" data-file>{}</a>&nbsp;'
LINK = '<a class="wikilink" data-note>{}</a>'
TABLE = '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr>{}</tr></tbody></table><p><br></p>'
# name: (Markdown, the note it should become)
CASES = {
    'embed': ('![[pic one.png]]', f'<p>{PICTURE}</p>'),
    'embed size': ('![[pic one.png|300]]', f'<p>{PICTURE}</p>'),
    'embed path': ('![[Files/pic one.png]]', f'<p>{PICTURE}</p>'),
    'embed pdf': ('![[doc.pdf]]', f'<p>{FILE.format("doc.pdf")}</p>'),
    'link file': ('[[doc.pdf]]', f'<p>{FILE.format("doc.pdf")}</p>'),
    'embed note': ('before ![[Other]] after', f'<p>before {LINK.format("Other")} after</p>'),
    'link': ('[[Other]]', f'<p>{LINK.format("Other")}</p>'),
    'alias': ('[[Other|see this]]', f'<p>{LINK.format("see this")}</p>'),
    'heading link': ('[[Other#Part]]', f'<p>{LINK.format("Other &gt; Part")}</p>'),
    'own heading': ('[[#Part]]', '<p>Part</p>'),
    'path link': ('[[Folder/Other]]', f'<p>{LINK.format("Other")}</p>'),
    'md link': ('[there](Folder/Other.md)', f'<p>{LINK.format("there")}</p>'),
    'md link spaces': ('[there](Folder/my_note_a.md#x)', f'<p>{LINK.format("there")}</p>'),
    'web md link': ('[there](https://example.org/a.md)', None),
    'underscores': ('[[my_note_a]] and [[my_note_a]]', f'<p>{LINK.format("my_note_a")} and {LINK.format("my_note_a")}</p>'),
    'missing link': ('[[Nope]]', '<p>Nope</p>'),
    'link in code': ('`[[Other]] ==x==`', '<p><code>[[Other]] ==x==</code></p>'),
    'callout': ('> [!note] My title\n> body', '<blockquote><p><b>My title</b></p><p>body</p></blockquote>'),
    'callout plain': ('> [!WARNING]-\n> body', '<blockquote><p><b>Warning</b></p><p>body</p></blockquote>'),
    'highlight': ('a ==marked== b', '<p>a <mark>marked</mark> b</p>'),
    'equals': ('if a == b and c == d', '<p>if a == b and c == d</p>'),
    'comment': ('a %%hidden%% b', '<p>a <i>hidden</i> b</p>'),
    'comment block': ('one\n\n%%\nkept\n%%\n\ntwo', '<p>one</p><p>kept</p><p>two</p>'),
    'percent': ('50% of 20%', '<p>50% of 20%</p>'),
    'block id': ('para ^abc123', '<p>para</p>'),
    'footnote': ('word[^1]\n\n[^1]: the note', '<p>word[1]</p><hr><p>[1] the note</p>'),
    'table': ('| a | b |\n|---|:-:|\n| 1 | 2 |', TABLE.format('<td>1</td><td>2</td>')),
    'table bare': ('a | b\n--- | ---\n1 | 2', TABLE.format('<td>1</td><td>2</td>')),
    'table after text': ('intro\n| a | b |\n|---|---|\n| 1 |', '<p>intro</p>' + TABLE.format('<td>1</td><td><br></td>')),
    'table pipes': ('| a | b |\n|---|---|\n| [[Other\\|x]] | p \\| q |', TABLE.format(f'<td>{LINK.format("x")}</td><td>p | q</td>')),
    'not a table': ('a | b\n\n---\n\nc', '<p>a | b</p><hr><p>c</p>'),
    'task': ('- [ ] open\n- [x] done', '<ul class="checklist"><li data-checked="false">open</li><li data-checked="true">done</li></ul>'),
}
TAGS = {'tag': ('text #proj/sub and #two.', ['proj/sub', 'two']), 'not tags': ('#12 is #a1b2c3 or x#y, `#code` https://example.org/#frag', []),
        'both': ('---\ntags: [One]\n---\nagain #one #new', ['one', 'new'])}


def vault(files):
    o = io.BytesIO()
    with zipfile.ZipFile(o, 'w') as z:
        for name, data in files.items():
            z.writestr(name, data)
    return dict(name='v.zip', mimeType='application/zip', buffer=o.getvalue())


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    p, errors = browser.new_page(viewport=dict(width=1440, height=900)), []
    p.set_default_timeout(15000)
    p.on('pageerror', lambda e: errors.append(str(e)))

    def serve(r):
        name = r.request.url.split('alcove.localhost/')[1].split('?')[0] or 'index.html'
        if name == 'app.js':
            return r.fulfill(body=(WEB / name).read_text() + API, content_type='text/javascript')
        return r.fulfill(path=WEB / name) if (WEB / name).is_file() else r.fulfill(status=404, body='')
    p.route('http://alcove.localhost/**', serve)
    p.goto('http://alcove.localhost/')
    for _ in range(300):
        if p.evaluate('!!window.qa && qa.ready()'):
            break
        p.wait_for_timeout(50)
    p.evaluate('qa.start()')
    p.evaluate("document.body.insertAdjacentHTML('beforeend', '<input type=file id=fx>')")

    def bring(files):
        p.set_input_files('#fx', vault(files))
        r = p.evaluate("qa.runImport(document.querySelector('#fx').files).then(r => ({notes:r.notes, missing:r.missing}))")
        rows = p.evaluate('qa.notes().filter(n => n.importPath).map(n => [n.title, n.html, n.tags.map(t => qa.items.get(t).title), n.id])')
        return r, {t: (re.sub(r' data-(file|note)="[^"]+"', r' data-\1', h), tags, i) for t, h, tags, i in rows}

    # A folder of Markdown that isn't from Obsidian keeps # as text.
    _, plain = bring({'Plain/loose.md': 'text #proj here'})
    assert plain['loose'][1] == [], plain

    files = {'Vault/.obsidian/app.json': '{}', 'Vault/Files/pic one.png': base64.b64decode(PIC), 'Vault/Files/doc.pdf': b'%PDF',
             'Vault/Folder/Other.md': 'other text', 'Vault/Folder/my_note_a.md': 'a'}
    files.update({f'Vault/{k}.md': v[0] for k, v in {**CASES, **TAGS}.items()})
    r, got = bring(files)
    bad = [(k, got.get(k, ['nothing'])[0], want) for k, (_, want) in CASES.items() if want and got.get(k, ['nothing'])[0] != want]
    bad += [(k, got[k][1], want) for k, (_, want) in TAGS.items() if sorted(got[k][1]) != sorted(want)]
    assert not bad, '\n'.join(map(str, bad))
    assert 'data-note' not in got['web md link'][0] and 'https://example.org/a.md' in got['web md link'][0], got['web md link']
    assert r['missing'] == 0 and r['notes'] == len(CASES) + len(TAGS) + 2, r
    print('ok', len(CASES) + len(TAGS), 'kinds of Obsidian formatting')

    # Links lead to the right note, including when two notes share a name.
    r, got = bring({'V2/.obsidian/app.json': '{}', 'V2/A/Same.md': 'first', 'V2/B/Same.md': 'second', 'V2/pick.md': '[[B/Same]]'})
    to = p.evaluate("() => { const n = qa.notes().find(n => n.title === 'pick'); return qa.items.get(n.html.match(/data-note=\"([^\"]+)/)[1]).html; }")
    assert to == '<p>second</p>', to
    print('ok links by folder')

    # Out and back in again.
    md = '| a | b |\n| --- | --- |\n| p \\| q | ==hot== **x** |'
    out = p.evaluate('md => qa.toMD(qa.clean(qa.mdToHTML(md)))', md)
    assert md in out, out
    text = p.evaluate('md => qa.htmlText(qa.mdToHTML(md))', md)
    assert 'a' in text.split() and 'b' in text.split() and 'ab' not in text, repr(text)
    # The editor keeps tables and highlights through an edit.
    note = p.evaluate("() => qa.notes().find(n => n.title === 'table').id")
    p.evaluate('id => qa.open(id)', note)
    p.click('#body td')
    p.keyboard.type('Z')
    p.evaluate('qa.commitBody()')
    html = p.evaluate('id => qa.items.get(id).html', note)
    assert '<table>' in html and 'Z' in html, html
    print('ok export and editing')

    # Pasted: a real table stays, a layout table becomes text.
    def paste(html):
        p.evaluate('''html => { const b = document.querySelector('#body'); b.innerHTML = '<p><br></p>'; b.focus(); getSelection().selectAllChildren(b.firstChild);
          const d = new DataTransfer(); d.setData('text/html', html); b.dispatchEvent(new ClipboardEvent('paste', {clipboardData:d, bubbles:true, cancelable:true})); }''', html)
        return p.evaluate("document.querySelector('#body').innerHTML")
    a, b = paste('<table class="x"><tr><th>h</th></tr><tr><td>v</td></tr></table>'), paste('<table><tr><td>left</td><td>right</td></tr></table>')
    assert '<table' in a and 'class="x"' not in a, a
    assert '<table' not in b and 'left' in b and 'right' in b, b
    print('ok pasting')
    # Long odd lines must not stall the import.
    ms = p.evaluate("() => { const t = performance.now(); for (const s of ['|-', '| - ', '[[', '%%a', '==a', '`', '- | ', '[^']) qa.mdToHTML(s.repeat(20000) + 'x\\n' + s.repeat(20000)); return performance.now() - t; }")
    assert ms < 8000, ms
    print('ok long lines', round(ms), 'ms')
    browser.close()
    assert not errors, errors
