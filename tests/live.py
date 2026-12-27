# After a push: waits until the live page has the version in web/, then tries it like a first visitor. About 0.5 MB.
from bench import *
import urllib.request
def online(file, sign): # GitHub needs a minute or two, and can send old copies for up to ten
    start = time.time()
    while time.time() - start < 900:
        try:
            if sign in urllib.request.urlopen(url + file, timeout=20).read().decode(): return True
        except OSError: pass
        time.sleep(20)
version = re.search(r"VERSION = '([\d.]+)'", open(here + '/../web/sw.js', encoding='utf8').read())[1]
check('Version %s is online' % version, online('sw.js', "'%s'" % version) and online('', 'app.js?v=%s"' % version))
c, pg = ctx(args=CODES, viewport={'width': 900, 'height': 680}); hosts = set(); c.on('request', lambda r: hosts.add(r.url.split('/')[2])); pg.goto(url)
check('Camera shows a picture', wait(pg, RUN, 20000) >= 0)
check('QR code is found and copied by itself', wait(pg, FOUND + '&&__c[0]===found', 30000) >= 0); shot(pg, 'live')
check('Stored for offline use, all checksums right', wait(pg, 'navigator.serviceWorker.controller&&app&&app.active', 60000) >= 0)
pg.click('#info'); check('Info page says latest', wait(pg, "document.getElementById('state').innerText=='· Latest'") >= 0 and pg.evaluate('VERSION') == version, pg.evaluate('VERSION')); shot(pg, 'live-info')
check('No error messages, no other servers', pg.errs == [] and hosts == {url.split('/')[2]}, str(pg.errs[:3]) + str(hosts))
c.set_offline(True); reload(pg); check('Starts and scans without internet', wait(pg, RUN) >= 0 and wait(pg, FOUND, 15000) >= 0); c.close(); done()
