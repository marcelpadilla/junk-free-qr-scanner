from bench import *
# the browser never answers the request for the camera
HANG="MediaDevices.prototype.getUserMedia=()=>new Promise(()=>{});"
c,pg=ctx(init=STUB+HANG); pg.goto(url); pg.wait_for_timeout(3000); check('no answer: no button at first',not vis(pg,'retry') and txt(pg,'message')=='Starting camera'); ms=wait(pg,"document.getElementById('retry').getClientRects().length>0",15000); check('  then a clear message',ms>=0 and txt(pg,'message')=='The camera does not answer','after %d ms: %s | %s'%(ms+3000,txt(pg,'message'),txt(pg,'detail')))
n=len(pg.loads); shot(pg,'noanswer'); pg.click('#retry'); pg.wait_for_timeout(1500); check('  the button starts the page again',len(pg.loads)>n); check('  no page errors',pg.errs==[],str(pg.errs[:3])); c.close()
# its question stays open
c,pg=ctx(init=STUB+HANG+"{const q=Permissions.prototype.query;Permissions.prototype.query=function(d){return d.name==='camera'?Promise.resolve(Object.assign(new EventTarget(),{state:'prompt'})):q.call(this,d)}}"); pg.goto(url); wait(pg,"document.getElementById('retry').getClientRects().length>0",15000); check('question open: the text stays',txt(pg,'message')=='Allow the camera' and vis(pg,'retry'),txt(pg,'message')); c.close(); done()
