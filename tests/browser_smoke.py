"""Exercise the built site under its deployment subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import csv
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(browser, url, shots):
    page = browser.new_page(viewport={'width':1280,'height':1024})
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('**/assets/tool-metrics.js',lambda route: route.fulfill(content_type='text/javascript', body=''))
    page.goto(url)
    elem = page.locator
    expect(elem('#headline')).to_have_text('Pasteurized Milk Cheese')
    expect(elem('#base')).to_contain_text('2,179 results')
    expect(elem('#status-1 b')).to_have_text('20')
    page.screenshot(path=shots/'desktop.png')
    elem('#tests button').filter(has_text='E. coli count').click()
    expect(elem('#base')).to_contain_text('538 results')
    elem('#status-1').click()
    expect(elem('#recordTitle')).to_contain_text('15')
    elem('#list summary').first.click()
    expect(elem('#list dl').first).to_contain_text('Method')
    elem('#next').click()
    expect(elem('#range')).to_have_text('9–15 of 15')
    elem('#prev').click()
    with page.expect_download() as download:
        elem('#csv').click()
    with download.value.path().open(encoding='utf-8-sig', newline='') as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 15 and all(x['Analysis Assessment'].startswith('Unsatisfactory') for x in rows)
    assert all(x['Analysis Description'].startswith('E. coli count') for x in rows)
    page.reload()
    expect(elem('#recordTitle')).to_contain_text('15')
    elem('#reset').click()
    expect(elem('#base')).to_contain_text('18,541')
    page.go_back()
    expect(elem('#recordTitle')).to_contain_text('15')
    elem('#group').select_option('meat')
    expect(elem('#base')).to_contain_text('7,087')
    expect(elem('#subject')).to_have_text('Sampling plan')
    elem('#choice').select_option(index=1)
    expect(elem('#note')).to_contain_text('omits product')
    elem('#kind').select_option('Environmental')
    expect(elem('#base')).to_contain_text('1,945')
    elem('#group').select_option('meat')
    expect(elem('#base')).to_contain_text('1,183')
    page.set_viewport_size({'width':390,'height':844})
    page.goto(url+'#food=Lettuce')
    expect(elem('#base')).to_contain_text('659 results')
    page.evaluate('scrollTo(0,0)')
    page.screenshot(path=shots/'mobile.png')
    elem('[data-food="Oyster"]').click()
    expect(elem('#base')).to_contain_text('1,270 results')
    elem('#origin').select_option(index=1)
    assert elem('#origin').input_value() in elem('#headline').inner_text()
    for width in [320,360,390,510,740,950,1280]:
        page.set_viewport_size({'width':width,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), width
    page.goto(url+'#food=%3Cimg%3E')
    expect(elem('#warning')).to_be_visible()
    assert elem('img').count() == 0
    elem('.lab-tabs a[href="./authenticity/"]').click()
    expect(elem('#base')).to_contain_text('7 of 70')
    elem('#province').select_option('Ontario')
    elem('#keys [data-code="U-I"]').click()
    expect(elem('#list details')).to_have_count(4)
    elem('#search').fill('snapper')
    expect(elem('#list')).to_contain_text('Red snapper')
    elem('#list summary').first.click()
    expect(elem('#list dl').first).to_contain_text('2024FFI-0000028346-4')
    page.reload()
    expect(elem('#province')).to_have_value('Ontario')
    expect(elem('#search')).to_have_value('snapper')
    elem('#reset').click()
    elem('#keys [data-code="U-I"]').click()
    with page.expect_download() as download:
        elem('#csv').click()
    with download.value.path().open(encoding='utf-8-sig', newline='') as f:
        cases = list(csv.DictReader(f))
    assert len(cases) == 7 and all(x['Sample assessment'] == 'U-I' for x in cases)
    elem('#foods button').filter(has_text='Maple syrup').click()
    expect(elem('#base')).to_contain_text('0 of 43')
    expect(elem('#csv')).to_be_hidden()
    expect(elem('#list details')).to_have_count(0)
    page.go_back()
    expect(elem('#list details')).to_have_count(7)
    for width in [320,390,730,800,1280]:
        page.set_viewport_size({'width':width,'height':940})
        for food in ['juice','cheese','olive-oil','fish']:
            page.goto(url+'authenticity/?food='+food)
            expect(elem('#interactive')).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), (width,food)
        if width in (390,1280):
            page.screenshot(path=shots/f'fish{width}.png')
    page.goto(url+'#food=Lettuce')
    expect(elem('#base')).to_contain_text('659 results')
    page.route('**/ledger.json',lambda route: route.fulfill(body='{}',content_type='application/json'))
    page.reload()
    expect(elem('#loading')).to_contain_text('Couldn’t load')
    expect(elem('#explorer')).to_be_hidden()
    assert not errors, errors


def main():
    shots = ROOT / 'browser-checks'
    shots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        shutil.copytree(ROOT/'dist',Path(folder)/'foodlabledger')
        server = ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=folder))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
                exercise(browser,f'http://127.0.0.1:{server.server_port}/foodlabledger/',shots)
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
    print('Food Lab Ledger browser checks passed.')


if __name__ == '__main__':
    main()
