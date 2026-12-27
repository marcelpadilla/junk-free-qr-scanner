from bench import *
V=lambda q:q.evaluate("VERSION"); STATE=lambda q:q.evaluate("document.getElementById('version').innerText+' '+document.getElementById('state').innerText").strip()
def same(pg): # every stored file equals the released one, byte for byte
    return pg.evaluate("""async()=>{const bad=[];for(const n of await caches.keys()){const c=await caches.open(n);for(const r of await c.keys()){const a=await (await c.match(r)).text();const u=new URL(r.url);const b=await (await fetch('/junk-free-qr-scanner/'+u.pathname.split('/junk-free-qr-scanner/')[1]+'?check='+Math.random(),{cache:'no-store',headers:{}})).text();if(a!==b)bad.push(u.pathname+u.search)}}return bad}""")
prof='main'
c,pg=ctx(profile=prof); pg.goto(url); wait(pg,"navigator.serviceWorker.controller&&app&&app.active")
# broken release or connection
site.fail={'app/app.css'}; site.version('2027.4.1'); pg.goto(url); pg.wait_for_timeout(1500); check('half a release is ignored',V(pg)=='2026.12.26' and pg.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(0, 0, 0)' and wait(pg,RUN)>=0)
site.slow={'app/app.js':9000}; pg.click('#info'); wait(pg,"document.getElementById('state').innerText.includes('available')"); pg.click('#update'); check('  update now says it failed',wait(pg,"document.getElementById('state').innerText.includes('failed')")>=0 and not pg.evaluate("document.getElementById('update').disabled"),STATE(pg)); shot(pg,'info-failed'); check('  still the old version',V(pg)=='2026.12.26'); shot(pg,'info-failed'); site.fail=set(); site.slow={}; pg.click('#update'); check('  a later try works',wait(pg,"VERSION=='2027.4.1'")>=0)
# slow download, the user goes back to scanning
site.slow={'app/app.js':4000}; site.version('2027.5.1'); wait(pg,"app&&app.active"); pg.click('#back'); pg.click('#info'); wait(pg,"document.getElementById('state').innerText.includes('available')"); pg.click('#update'); pg.wait_for_timeout(200); check('slow update: says so',STATE(pg).endswith('Updating')); pg.click('#back'); wait(pg,RUN); l=len(pg.loads); check('  finishes in the background',waita(pg,"outdated()",15000)>=0); pg.wait_for_timeout(800); check('  does not interrupt scanning',len(pg.loads)==l and pg.evaluate(RUN)); pg.click('#info'); check('  offered again',vis(pg,'update')); site.slow={}; pg.click('#update'); check('  applied at once',wait(pg,"VERSION=='2027.5.1'")>=0)
c.close(); done()
