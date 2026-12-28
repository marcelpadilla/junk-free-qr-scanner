from bench import *
V=lambda q:q.evaluate("VERSION"); STATE=lambda q:q.evaluate("document.getElementById('version').innerText+' '+document.getElementById('state').innerText").strip()
def same(pg): # every stored file equals the released one, byte for byte
    return pg.evaluate("""async()=>{const bad=[];for(const n of await caches.keys()){const c=await caches.open(n);for(const r of await c.keys()){const a=await (await c.match(r)).text();const u=new URL(r.url);const b=await (await fetch('/junk-free-qr-scanner/'+u.pathname.split('/junk-free-qr-scanner/')[1]+'?check='+Math.random(),{cache:'no-store',headers:{}})).text();if(a!==b)bad.push(u.pathname+u.search)}}return bad}""")
prof='main'
c,pg=ctx(profile=prof); pg.goto(url); check('first visit: stored on the device',wait(pg,"navigator.serviceWorker.controller&&app&&app.active")>=0); pg.wait_for_timeout(700)
check('  page not reloaded',len(pg.loads)==1); check('  scanner engine downloaded once',site.count('app/qr-reader-3.js')==1,str([r[0] for r in site.log if 'qr-reader' in r[0]])); print('     first visit in total',site.bytes(),'bytes in',len(site.log),'requests')
pg.click('#info'); check('  info says latest',wait(pg,"document.getElementById('state').innerText=='· Latest'")>=0 and not vis(pg,'update'),STATE(pg)); shot(pg,'info-latest'); pg.click('#back'); pg.evaluate("remember('kept');save('autocopy',false)")
# a new release
site.version('2027.1.5'); n=len(site.log); pg.goto(url); check('start with a new version online: old one runs on',wait(pg,"app.waiting")>=0 and V(pg)=='2026.12.26'); pg.wait_for_timeout(2500); check('  no reload, camera runs',len(pg.loads)==2 and pg.evaluate(RUN),str(len(pg.loads))+pg.evaluate(INFO)); print('     update downloaded',site.bytes(n),'bytes'); check('  engine not downloaded again',site.count('app/qr-reader-3.js',n)==0)
pg.click('#info'); check('  info: update available, button',STATE(pg)=='Version 2026.12.26 · Update available' and vis(pg,'update'),STATE(pg)); shot(pg,'info-update'); pg.click('#back')
pg.close(); time.sleep(.6); pg=c.new_page(); pg.goto(url); check('closed and opened again: new version',V(pg)=='2027.1.5',V(pg)); wait(pg,"app&&app.active"); pg.wait_for_timeout(500); check('  at once, without a reload',len(pg.loads)==1); check('  camera runs',wait(pg,RUN)>=0,pg.evaluate(INFO)); check('  old copy removed',pg.evaluate("caches.keys()")==['junk-free-qr-scanner 2027.1.5'],str(pg.evaluate("caches.keys()"))); b=same(pg); check('  all files from the new release',b==[],str(b))
check('  settings and history kept',pg.evaluate("history500()[0].text==='kept'&&!document.getElementById('autocopy').checked"))
errs=[e for e in pg.errs if 'Clipboard is not' not in e]; check('no errors',errs==[],str(errs[:3]))
c.close(); done()
