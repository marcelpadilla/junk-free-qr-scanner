# What every visitor needs, in one walk through the app: about 20 seconds, no internet.
from bench import *
STORED = "navigator.serviceWorker.controller&&app&&app.active"
STATE = "document.getElementById('state').innerText"
LOCK = "{const g=MediaDevices.prototype.getUserMedia;MediaDevices.prototype.getUserMedia=function(c){return window.__lock?Promise.reject(new DOMException('','NotAllowedError')):g.call(this,c)}};"
# names every visible element that leaves the screen or lies on top of another one
MISFITS = """s=>{const r=[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!='hidden').map(e=>[e.id||e.textContent.trim().slice(0,20),e.getBoundingClientRect()]);
const bad=[];for(const[a,x]of r){if(x.left<-1||x.right>innerWidth+1||x.top<-1||x.bottom>innerHeight+1)bad.push(a+' outside');for(const[b,y]of r)if(a<b&&x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)bad.push(a+' on '+b)}return bad}"""

# ---- on a computer ----
c, pg = ctx(args=CODES, viewport={'width': 900, 'height': 680})
hosts, errors = set(), []
c.on('request', lambda r: hosts.add(r.url.split('/')[2]))
c.on('weberror', lambda e: errors.append(str(e.error)))
c.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') else None)
pg.goto(url)
check('Camera shows a picture', wait(pg, RUN) >= 0)
check('QR code is found and copied by itself', wait(pg, FOUND + "&&__c[0]===found", 15000) >= 0)
scan = pg.evaluate('found')
bad = pg.evaluate("['javascript:alert(1)','file:///C:/x','ms-settings:privacy','data:text/html,x','https:example.com'].filter(webLink)")
check('Only real web links can be opened', bad == [] and pg.evaluate("webLink('https://paypal.com@evil.example/x').hostname") == 'evil.example', str(bad))

first = pg.evaluate('current().deviceId'); pg.click('#flip')
switched = wait(pg, "stream&&current().deviceId&&current().deviceId!=='%s'&&" % first + RUN) >= 0; second = pg.evaluate('current().deviceId')
pg.reload(); check('Switching the camera works and is remembered', switched and wait(pg, "current().deviceId==='%s'&&" % second + RUN) >= 0)

pg.evaluate("remember('<img src=x onerror=alert(1)>')"); pg.click('#history'); rows = pg.locator('#rows').text_content()
check('History lists the scans, strange text stays text', scan[:20] in rows and '<img' in rows and pg.locator('#rows img').count() == 0, rows)
pg.click('#clear'); asks = pg.evaluate("document.getElementById('confirm').open"); pg.click('#keep'); kept = pg.evaluate('history500().length') >= 2; pg.click('#clear'); pg.click('#delete')
check('Clear history asks first, then clears', asks and kept and pg.evaluate('history500().length') == 0)
pg.evaluate("window.__s=stream"); pg.click('#history'); instant = pg.evaluate('stream===__s&&stream.active&&!video.paused&&' + RUN); pg.click('#info'); pg.wait_for_timeout(300); pg.click('#back')
check('Closing history and info page: the picture is there at once', instant and pg.evaluate('stream===__s&&stream.active&&!video.paused&&' + RUN))
HIDE = "h=>{Object.defineProperty(document,'hidden',{get:()=>h,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
pg.evaluate(HIDE, True); off = wait(pg, 'stream===null') >= 0 and pg.evaluate("__s.getTracks().every(t=>t.readyState==='ended')") and txt(pg, 'message') == 'Waking up the camera'
pg.evaluate(HIDE, False); check('Out of sight the camera is off, then it wakes up again', off and wait(pg, 'stream&&' + RUN) >= 0, txt(pg, 'message'))

wait(pg, STORED)
problems = [e for e in c.new_cdp_session(pg).send('Page.getInstallabilityErrors')['installabilityErrors'] if e['errorId'] != 'in-incognito']
check('Browser accepts it as installable', problems == [], str(problems))

pg.evaluate("save('autocopy',false)"); site.version('2027.1.1'); pg.click('#info')
offered = wait(pg, STATE + "=='· Update available'&&app.waiting") >= 0 and pg.evaluate('VERSION') == '2026.12.26'
pg.close(); time.sleep(.6); pg = c.new_page(); pg.goto(url)
check('New version comes when the app is closed, settings stay', offered and wait(pg, "VERSION==='2027.1.1'&&!document.getElementById('autocopy').checked&&" + RUN) >= 0, pg.evaluate('VERSION'))
site.version('2027.2.1'); wait(pg, STORED); pg.click('#info'); wait(pg, STATE + "=='· Update available'"); pg.click('#update')
check('"Update now" works', wait(pg, "VERSION==='2027.2.1'&&" + STATE + "=='· Latest'") >= 0, pg.evaluate('VERSION')); pg.click('#back')
check('No error messages, no other servers', errors == [] and hosts == {url.split('/')[2]}, str(errors[:3]) + str(hosts))
site.down(); reload(pg); check('Starts and scans without internet', wait(pg, "VERSION==='2027.2.1'&&" + RUN) >= 0 and wait(pg, FOUND, 15000) >= 0); c.close(); site.up()

# ---- on a small phone in the browser, and as an installed app ----
PHONE = dict(user_agent=UA['iphone'], has_touch=True, is_mobile=True)
c, pg = ctx(init=STUB + NOASK, viewport={'width': 320, 'height': 568}, **PHONE); pg.goto(url); wait(pg, RUN); bad = []
fits = lambda s: bad.extend(pg.evaluate(MISFITS, s))
pg.evaluate("showResult('https://example.com/menu/table-12')"); pg.wait_for_timeout(350); fits('#auto,#noauto,#history,#flip,#choose,#info,#install,header h1,#card'); fits('#copy,#open'); shot(pg, 'phone')
pg.evaluate('hideResult()'); pg.click('#history'); fits('.bar h2,.bar .switch,#clear,#history'); fits('#rows .acts > *,#rows time'); pg.click('#info'); bad += ['info page too wide'] * pg.evaluate('about.scrollWidth>innerWidth'); shot(pg, 'phone-info'); pg.click('#back')
# whatever the headline says: one line, nothing cut off, between the two round buttons
LINE = "()=>{const a=install.getBoundingClientRect(),h=headline.getBoundingClientRect(),b=info.getBoundingClientRect();return h.height<30&&headline.scrollWidth<=headline.clientWidth&&a.right<=h.left&&h.right<=b.left&&Math.abs(a.top-b.top)<1&&a.width===b.width}"
texts = pg.evaluate("async()=>{const t=await (await fetch('app/app.js')).text();return [HINT,...t.matchAll(/\\$\\('headline'\\)\\.textContent = (.*)/g)].flatMap(m=>typeof m==='string'?m:[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]))}")
cut = [t for t in texts if not pg.evaluate('t=>{headline.textContent=t;return (' + LINE + ')()}', t)]
check('Top is always one line: install, headline, info', len(texts) == 3 and cut == [], str(texts) + str(cut)); pg.evaluate('headline.textContent=HINT')
pg.click('#info'); pg.click('#get'); fits('#how'); again = 'Add to Home Screen' in txt(pg, 'how'); pg.click('#gotit'); pg.click('#back')
pg.click('#install'); fits('#how'); check('Everything fits on a small phone', bad == [] and again and 'Add to Home Screen' in txt(pg, 'how'), str(bad)); c.close()

c, pg = ctx(init=STUB + ALONE + NOASK + LOCK, viewport={'width': 390, 'height': 760}, **PHONE); pg.goto(url); wait(pg, RUN)
pg.evaluate('window.__lock=1;restart(true)'); check('Blocked camera is explained', wait(pg, "!document.getElementById('retry').hidden") >= 0 and 'swiping it away' in txt(pg, 'detail'), txt(pg, 'detail')); c.close()
done()
