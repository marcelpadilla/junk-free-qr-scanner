from bench import *
# the whole page stands still for a while (overloaded computer), the camera itself is fine: it must be left alone
SPY="{const g=MediaDevices.prototype.getUserMedia;window.__log=[];MediaDevices.prototype.getUserMedia=async function(c){const s=await g.call(this,c);__log.push(Math.round(performance.now()));return s}};"
c,pg=ctx(init=STUB+SPY); pg.goto(url); check('camera runs',wait(pg,RUN,15000)>=0); pg.wait_for_timeout(1500); n=pg.evaluate('__log.length')
for s in (9,10,13):
    pg.evaluate("s=>new Promise(r=>setTimeout(()=>{const e=performance.now()+s*1000;while(performance.now()<e);r()},0))",s); pg.wait_for_timeout(3000); m=pg.evaluate('__log.length'); check('page stood still for %d s: camera left alone'%s,m==n and pg.evaluate("()=>!!("+RUN+")"),'%d restarts'%(m-n)); n=m
c.close(); done()
