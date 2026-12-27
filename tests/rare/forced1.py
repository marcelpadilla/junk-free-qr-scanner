from bench import *
# note every end of the camera signal and every error, and how long the picture was away
SPY="""{const g=MediaDevices.prototype.getUserMedia;window.__log=[];const T=()=>Math.round(performance.now());MediaDevices.prototype.getUserMedia=async function(c){const t=T();try{const s=await g.call(this,c);__log.push('got '+t+'-'+T());s.getTracks().forEach(k=>k.addEventListener('ended',()=>__log.push('ENDED '+T())));return s}catch(e){__log.push('error '+T()+' '+e.name+' '+e.message);throw e}}}"""
n=0; hits=[]; end=time.time()+42; force=mode.startswith('forced')
c,pg=ctx(init=STUB+SPY,profile='f'); pg.goto(url); wait(pg,"app&&app.active")
while time.time()<end:
    n+=1; pg.goto(url); wait(pg,RUN)
    if force:
        # exactly what a pulled plug looks like to the page: the track stops and says so
        pg.wait_for_timeout(1200); pg.evaluate("(()=>{const t=stream.getVideoTracks()[0];window.__t0=now();t.stop();t.dispatchEvent(new Event('ended'));window.__old=t})()"); t=wait(pg,"stream&&stream.getVideoTracks()[0]!==__old&&stream.active&&"+RUN+"&&video.readyState>2",12000); hits.append(t)
    else:
        pg.wait_for_timeout(6500); l=pg.evaluate("__log")
        if any('ENDED' in x or 'error' in x for x in l): t=wait(pg,"stream&&stream.active&&"+RUN,15000); hits.append(t); print('  ',l,'running again after',t,pg.evaluate("__log")[-1],flush=True)
if force: check('camera pulled %d times: back by itself'%n,all(0<=t<4500 for t in hits),str(hits)+' ms')
else: check('%d starts watched for 6.5 s each'%n,all(t>=0 for t in hits),'%d signals ended by the browser'%len(hits))
c.close(); done()
