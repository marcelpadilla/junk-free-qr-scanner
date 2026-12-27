from bench import *
COUNT="{const g=MediaDevices.prototype.getUserMedia;window.__starts=0;MediaDevices.prototype.getUserMedia=async function(c){if(window.__lock)throw new DOMException('The request is not allowed by the user agent','NotAllowedError');const s=await g.call(this,c);__starts++;return s}};window.__h=false;Object.defineProperty(document,'hidden',{get:()=>window.__h});"
HIDE=lambda pg,h:pg.evaluate("h=>{window.__h=h;document.dispatchEvent(new Event('visibilitychange'))}",h)
c,pg=ctx(user_agent=UA['iphone'],init=STUB+ALONE+NOASK+COUNT,viewport={'width':390,'height':760}); pg.goto(url); wait(pg,RUN); check('iPhone installed: info right, no install button',not vis(pg,'install') and pg.evaluate("info.getBoundingClientRect().right>innerWidth-30"))
HIDE(pg,True); pg.wait_for_timeout(200); check('hidden: camera pauses',pg.evaluate("stream&&!stream.getTracks()[0].enabled")); HIDE(pg,False); pg.wait_for_timeout(300); check('  back: same camera, no new question',pg.evaluate("__starts===1&&stream.getTracks()[0].enabled")); pg.wait_for_timeout(6500); check('  stays without a restart',pg.evaluate("__starts")==1)
for i in range(6): pg.click('#history'); pg.click('#history'); pg.click('#info'); pg.click('#back')
pg.wait_for_timeout(300); check('opening pages asks nothing new',pg.evaluate("__starts")==1 and pg.evaluate(RUN+"&&stream.getTracks()[0].enabled"))
HIDE(pg,True); pg.evaluate("stream.getTracks().forEach(t=>t.stop())"); HIDE(pg,False); check('ended in the background: started again',wait(pg,"__starts===2&&stream.active&&"+RUN,6000)>=0)
HIDE(pg,True); pg.evaluate("stream.getTracks().forEach(t=>t.stop());window.__lock=1"); HIDE(pg,False); wait(pg,"document.getElementById('retry').hidden===false"); check('locked after a link (Safari bug 332895): told to swipe the app away','swiping it away' in txt(pg,'detail'),txt(pg,'detail')); pg.evaluate("window.__lock=0")
c.close(); done()
