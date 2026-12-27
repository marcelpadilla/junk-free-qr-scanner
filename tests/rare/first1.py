from bench import *
# the camera opens but never sends a first picture; the second attempt works
SILENT="{let n=0;const g=MediaDevices.prototype.getUserMedia;window.__n=()=>n;MediaDevices.prototype.getUserMedia=function(q){n++;if(n===1){const c=document.createElement('canvas');c.width=640;c.height=480;return Promise.resolve(c.captureStream(0));}return g.call(this,q)}};"
c,pg=ctx(init=STUB+SILENT); pg.goto(url); t=time.time(); ms=wait(pg,RUN,30000); check('no first picture: starts again by itself',ms>=0,'after %d ms, attempts %s'%(ms,pg.evaluate('__n()'))); print(pg.evaluate(INFO)) if ms<0 else None; check('  no page errors',pg.errs==[],str(pg.errs[:3])); c.close(); done()
