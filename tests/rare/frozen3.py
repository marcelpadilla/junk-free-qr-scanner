from bench import *
# a camera made of a drawing: it can freeze while its signal stays alive, like a phone camera that comes back black
FAKE="""{window.__starts=0;MediaDevices.prototype.getUserMedia=async()=>{__starts++;const c=document.createElement('canvas');c.width=640;c.height=480;const p=c.getContext('2d');let n=0;const s=c.captureStream(30);const k=setInterval(()=>{if(window.__freeze===__starts||window.__still)return;p.fillStyle='hsl('+(n++*7%360)+',50%,50%)';p.fillRect(0,0,640,480)},33);p.fillRect(0,0,640,480);return s};MediaDevices.prototype.enumerateDevices=async()=>[]}"""
no={'frozen2':"delete HTMLVideoElement.prototype.requestVideoFrameCallback;",'frozen3':''}.get(mode,'')
if mode!='frozen3':
    c,pg=ctx(init=STUB+no+FAKE); pg.goto(url); wait(pg,RUN); pg.wait_for_timeout(9500); check('lively camera is left alone',pg.evaluate('__starts')==1,str(pg.evaluate('__starts'))+' starts')
    pg.evaluate("__freeze=1"); t=wait(pg,"__starts===2&&"+RUN,14000); check('frozen camera is started again'+(' (browser that cannot count pictures)' if no else ''),7000<t<11500,'after %d ms'%t); pg.wait_for_timeout(3000); check('  once',pg.evaluate('__starts')==2); check('no errors',pg.errs==[],str(pg.errs[:3])); c.close()
else: # no false alarm with a card, a window or a menu over the picture; the real fake camera
    COUNT="{const g=MediaDevices.prototype.getUserMedia;window.__starts=0;MediaDevices.prototype.getUserMedia=async function(c){const s=await g.call(this,c);__starts++;return s}}"
    c,pg=ctx(init=STUB+COUNT); pg.goto(url); wait(pg,RUN); pg.evaluate("showResult('https://example.com/')"); pg.wait_for_timeout(11000); check('card open 11 s: camera left alone',pg.evaluate('__starts')==1); pg.click('#close'); pg.click('#install'); pg.wait_for_timeout(11000); check('install window open 11 s: camera left alone',pg.evaluate('__starts')==1); pg.click('#gotit'); pg.click('#choose'); pg.set_viewport_size({'width':500,'height':400}); pg.wait_for_timeout(9000); check('menu open, window resized: camera left alone',pg.evaluate('__starts')==1); c.close()
done()
