from bench import *
V=lambda q:q.evaluate("VERSION"); STATE=lambda q:q.evaluate("document.getElementById('version').innerText+' '+document.getElementById('state').innerText").strip()
def same(pg): # every stored file equals the released one, byte for byte
    return pg.evaluate("""async()=>{const bad=[];for(const n of await caches.keys()){const c=await caches.open(n);for(const r of await c.keys()){const a=await (await c.match(r)).text();const u=new URL(r.url);const b=await (await fetch('/junk-free-qr-scanner/'+u.pathname.split('/junk-free-qr-scanner/')[1]+'?check='+Math.random(),{cache:'no-store',headers:{}})).text();if(a!==b)bad.push(u.pathname+u.search)}}return bad}""")
prof='main'
c,pg=ctx(profile=prof); pg.goto(url); wait(pg,"navigator.serviceWorker.controller&&app&&app.active")
# update now
site.version('2027.2.1'); pg.click('#info'); check('found while the info page opens',wait(pg,"document.getElementById('state').innerText.includes('available')")>=0); t=time.time(); pg.click('#update'); check('update now',wait(pg,"VERSION=='2027.2.1'")>=0,'%d ms'%((time.time()-t)*1000)); check('  info open again, latest',wait(pg,"document.getElementById('state').innerText=='· Latest'")>=0 and vis(pg,'about') and not vis(pg,'update'),STATE(pg)); check('  camera runs already',wait(pg,"stream&&stream.active")>=0); pg.click('#back'); check('  back to camera',wait(pg,RUN+"&&stream")>=0); pg.goto(url); wait(pg,RUN); check('  next start shows the camera',not vis(pg,'about'))
# two windows
two=c.new_page(); two.goto(url); wait(two,"app&&app.active"); site.version('2027.3.1'); pg.bring_to_front(); pg.click('#info'); wait(pg,"document.getElementById('state').innerText.includes('available')"); pg.click('#update'); wait(pg,"VERSION=='2027.3.1'"); two.bring_to_front(); two.wait_for_timeout(1200); check('second window is not disturbed',V(two)=='2027.2.1' and wait(two,RUN)>=0); two.click('#info'); check('  it offers the update too',wait(two,"document.getElementById('state').innerText.includes('available')")>=0); two.click('#update'); check('  and takes it',wait(two,"VERSION=='2027.3.1'&&!document.getElementById('about').hidden")>=0); two.close(); pg.bring_to_front(); pg.click('#back')
errs=[e for e in pg.errs]; check('no errors',errs==[],str(errs[:3]))
c.close(); done()
