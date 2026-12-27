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
c,pg=opened(); wait(pg,"app&&app.active"); c.close()
# after a release the network still sends old copies of some files: the update has to wait, nothing may mix
for k,old in enumerate([True,{'app/app.js'},{'index.html'},{'app/worker.js','app/app.css'}]):
    site.stale=old; release('2027.%d.1'%(k+1)); c,pg=opened(); wait(pg,'app',40000); pg.evaluate('lookForUpdate().then(()=>0,()=>0)'); wait(pg,'!app.installing',60000); pg.wait_for_timeout(700)
    check('old copies of %s: old version runs on'%('all files' if old is True else ', '.join(sorted(old))),V(pg)==A and pg.evaluate("!app.waiting") and COPIES(pg)==['junk-free-qr-scanner '+A] and pg.evaluate(MIX)==[],V(pg)+str(COPIES(pg))+str(pg.evaluate(MIX)))
    if k==0:
        pg.click('#info'); wait(pg,"document.getElementById('state').innerText.includes('available')",3000); pg.click('#update'); check('  update now says it failed',wait(pg,"document.getElementById('state').innerText.includes('failed')")>=0,STATE(pg)); shot(pg,'info-later'); pg.click('#back')
    c.close()
site.stale=False; c,pg=opened(); check('fresh copies again: the update comes',wait(pg,"app.waiting")>=0); c.close(); c,pg=opened(); check('  after closing: new version, nothing mixed',V(pg)=='2027.4.1' and COPIES(pg)==['junk-free-qr-scanner 2027.4.1'] and pg.evaluate(MIX)==[],V(pg)+str(COPIES(pg))+str(pg.evaluate(MIX))); c.close(); done()
