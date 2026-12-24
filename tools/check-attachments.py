"""Run at repo root with Playwright and Chromium. Uses disposable data and a local server."""
import base64
import io
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import zipfile

from playwright.sync_api import sync_playwright

pic = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
pdf = b'%PDF-1.4\nfixture\n%%EOF'
fixture = '''
window.checkImports = async () => {
  const result = await runImport(document.querySelector('#fixture').files);
  if (!await flush()) throw Error('Write failed');
  await loadAll();
  const note = notes().find(x => x.title === 'Sample');
  const div = document.createElement('div');
  div.innerHTML = note.html;
  await hydrate(div);
  const img = div.querySelector('img');
  if (img) await img.decode();
  return [result, div.innerHTML, await Promise.all(fileRefsIn(note.html).map(async id => (await fullItem(id)).data))];
};
'''

def archive(files, kind):
    buf = io.BytesIO()
    original = zipfile.ZIP64_LIMIT
    try:
        if kind == 'zip64':
            zipfile.ZIP64_LIMIT = 10
        method = zipfile.ZIP_STORED if kind == 'stored' else zipfile.ZIP_DEFLATED
        with zipfile.ZipFile(buf, 'w', method) as z:
            for name, data in files.items():
                z.writestr(name, data)
            if kind == 'comment':
                z.comment = b'PK\x05\x06' + bytes(30)
    finally:
        zipfile.ZIP64_LIMIT = original
    data = buf.getvalue()
    if kind == 'zip64':
        data = data[:-14] + b'\xff'*4 + data[-10:-6] + b'\xff'*4 + data[-2:]
    assert zipfile.ZipFile(io.BytesIO(data)).testzip() is None
    return data

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory='Alcove/web'))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'
script = Path('Alcove/web/app.js').read_text() + fixture
assets = {'Export/assets/cover one.png': base64.b64decode(pic), 'Export/files/Book (2).pdf': pdf}
md = '![rw-book-cover](../assets/cover%20one.png)\n[paper](<../files/Book (2).pdf>)'
html = '<img alt="rw-book-cover" src="../assets/cover%20one.png"><a href="../files/Book (2).pdf">paper</a>'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    def check(files, kind='deflate'):
        page = browser.new_page()
        requests = []
        page.route('https://**', lambda r: (requests.append(r.request.url), r.abort()))
        page.route('**/app.js', lambda r: r.fulfill(content_type='application/javascript', body=script))
        page.goto(url)
        page.click('#go')
        page.wait_for_selector('#lock', state='hidden', timeout=5000)
        page.evaluate("""document.body.insertAdjacentHTML('beforeend','<input type="file" id="fixture">')""")
        page.set_input_files('#fixture', dict(name='sample.zip', mimeType='application/zip', buffer=archive(files, kind)))
        result = page.evaluate('checkImports()')
        page.close()
        assert not requests
        return result

    for kind in ['stored', 'deflate', 'zip64', 'comment', 'html']:
        path = 'Export/Books/Sample.' + ('html' if kind == 'html' else 'md')
        r, body, files = check({path:html if kind == 'html' else md, **assets}, kind)
        assert r['notes'] == 1 and r['files'] == 2 and not r['missing'], (r,body)
        assert files == [pic, base64.b64encode(pdf).decode()], body
        print('ok',kind)
    r, body, files = check({'Sample.md':'![rw-book-cover](https://example.org/cover.jpg)\n![missing](missing.png)\n[paper](book.pdf)', 'a/book.pdf':pdf,'b/book.pdf':pdf})
    assert not files and r['remote']==1 and r['missing']==2 and 'href="https://example.org/cover.jpg"' in body, (r,body)
    print('ok remote, missing and ambiguous')
    r, body, files = check({'Sample.md':f'![rw-book-cover](data:image/png;base64,{pic})'})
    assert files == [pic], (r,body)
    print('ok embedded cover')
    batch = {f'Books/Group{i%3}/{"Sample" if not i else i}.md':
             f'![rw-book-cover](./assets/{i}.png)\n[paper](./assets/{i}.pdf)' for i in range(186)}
    for i in range(186):
        batch[f'Books/Group{i%3}/assets/{i}.png'] = base64.b64decode(pic)
        batch[f'Books/Group{i%3}/assets/{i}.pdf'] = pdf
    r, body, files = check(batch)
    assert r['notes'] == 186 and r['files'] == 372 and not r['missing'], r
    print('ok 186 notes, 372 attachments')
    browser.close()
server.shutdown()
