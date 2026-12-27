from bench import *
V=lambda q:q.evaluate("VERSION"); STATE=lambda q:q.evaluate("document.getElementById('version').innerText+' '+document.getElementById('state').innerText").strip()
def same(pg): # every stored file equals the released one, byte for byte
    return pg.evaluate("""async()=>{const bad=[];for(const n of await caches.keys()){const c=await caches.open(n);for(const r of await c.keys()){const a=await (await c.match(r)).text();const u=new URL(r.url);const b=await (await fetch('/junk-free-qr-scanner/'+u.pathname.split('/junk-free-qr-scanner/')[1]+'?check='+Math.random(),{cache:'no-store',headers:{}})).text();if(a!==b)bad.push(u.pathname+u.search)}}return bad}""")
prof='main'
c,pg=ctx(profile=prof); pg.goto(url); wait(pg,"navigator.serviceWorker.controller&&app&&app.active")
# restart of the whole browser
site.version('2027.6.1'); wait(pg,"app&&app.active"); wait(pg,"app",40000); pg.evaluate("lookForUpdate().then(()=>0)"); wait(pg,"app.waiting"); c.close(); c,pg=ctx(profile=prof); pg.goto(url); check('browser closed: new version at the next start',V(pg)=='2027.6.1',V(pg)); wait(pg,RUN)
errs=[e for e in pg.errs]; check('no errors',errs==[],str(errs[:3]))
# offline
site.down(); pg.reload(); check('offline: starts',wait(pg,"VERSION=='2027.6.1'&&"+RUN)>=0); pg.click('#info'); pg.wait_for_timeout(800); check('  claims nothing about the version',STATE(pg)=='Version 2027.6.1' and not vis(pg,'update'),STATE(pg)); check('  no errors',[e for e in pg.errs if 'ERR_' not in e and 'fetch' not in e]==[],str(pg.errs[:3])); c.close(); site.up()
# the red cross on an iPhone
c,pg=ctx(user_agent=UA['iphone'],init=STUB+ALONE+NOASK,viewport={'width':390,'height':760}); pg.goto(url); wait(pg,"app&&app.active"); site.version('2027.7.1'); wait(pg,"app",40000); pg.evaluate("lookForUpdate().then(()=>0)"); wait(pg,"app.waiting"); pg.click('#quit'); check('red cross on iPhone: update taken',waita(pg,"outdated()")>=0 and wait(pg,"!document.getElementById('closed').hidden")>=0); pg.wait_for_timeout(300); check('  page stays quiet',V(pg)=='2027.6.1' and vis(pg,'closed')); pg.click('#reopen'); check('  back: new version, camera runs',wait(pg,"VERSION=='2027.7.1'&&"+RUN)>=0); c.close()

# the browser still remembers the old page (10 minutes) and stores the new version for offline use
site.fail={'sw.js'}; c,pg=ctx(profile='mem'); pg.goto(url); wait(pg,RUN); old=V(pg); c.close(); site.fail=set(); site.version('2027.8.1'); c,pg=ctx(profile='mem'); pg.goto(url); wait(pg,"app&&app.active"); check('old page from the memory of the browser, new copy stored',V(pg)==old,V(pg)); pg.click('#info'); check('  does not claim to be the latest',wait(pg,"document.getElementById('state').innerText.includes('available')")>=0,STATE(pg)); pg.click('#update'); check('  update now gives the new one',wait(pg,"VERSION=='2027.8.1'&&!document.getElementById('about').hidden")>=0); c.close()
done()
