from bench import *
V=lambda q:q.evaluate("VERSION"); STATE=lambda q:q.evaluate("document.getElementById('version').innerText+' '+document.getElementById('state').innerText").strip()
COPIES=lambda q:sorted(q.evaluate("caches.keys()"))
def opened(prof='main'):
    c,pg=ctx(profile=prof); pg.goto(url); wait(pg,RUN); return c,pg
def release(v): # a real one: the code changes too
    for f in ('app/app.js','app/worker.js','app/app.css'): open(root+'/site/'+f,'a',encoding='utf8',newline='\n').write('\n/* %s */'%v)
    site.version(v)
MIX="""async()=>{const r=[];for(const n of await caches.keys()){const v=n.split(' ')[1],c=await caches.open(n);for(const f of ['./','app/app.js','app/app.css','app/worker.js']){const t=await (await c.match(f,{ignoreSearch:true})).text();const seen=[...t.matchAll(f==='./'?/app\\.js\\?v=([\\d.]+)/g:/\\/\\* ([\\d.]+) \\*\\//g)].pop();if((seen?seen[1]:'2026.12.26')!==v)r.push(n+' has '+f+' of '+(seen&&seen[1]))}}return r}""" # stored files that belong to another version
A='2026.12.26'
# a first visitor in those minutes
site.stale=True; c,pg=opened('x'); wait(pg,"app&&app.active"); c.close(); release('2027.6.1'); c,pg=opened('new'); pg.wait_for_timeout(2500); check('first visitor meanwhile: scanner works',pg.evaluate(RUN)); check('  nothing mixed is stored',COPIES(pg)==[] or pg.evaluate(MIX)==[],str(COPIES(pg))); pg.click('#info'); pg.wait_for_timeout(1000); check('  info: only the version',STATE(pg)=='Version '+V(pg),STATE(pg)); print('     messages in the console:',[e[:90] for e in pg.errs][:3]); pg.click('#back'); site.stale=False; pg.reload(); check('  later visit: stored',wait(pg,"app&&app.active",15000)>=0 and pg.evaluate(MIX)==[],str(COPIES(pg))); c.close()
# a virus scanner adds a script to every page
site.alter={'index.html':lambda b:b.replace(b'<body>',b'<body><script>window.__added=1</script>')}; c,pg=opened('scan'); check('page changed by a virus scanner: stored all the same',wait(pg,"app&&app.active")>=0); check('  the added script does not run',pg.evaluate("window.__added")is None); site.down(); pg.goto(url); check('  works offline',wait(pg,RUN)>=0); c.close(); done()
