from bench import *
site.rate=30000; c,pg=ctx(args=CODES); t=time.time(); pg.goto(url); check('slow line (30 KB/s): says it is loading',wait(pg,"document.getElementById('headline').innerText=='Loading the scanner'",12000)>=0 or pg.evaluate("ready")); wait(pg,RUN); shot(pg,'loading'); check('  ready in the end',wait(pg,"ready",60000)>=0,'%.0f s'%(time.time()-t)); check('  engine downloaded once, not restarted',site.count('app/zxing-3.1.9.wasm')==1,str(site.count('app/zxing-3.1.9.wasm'))); check('  heading back',txt(pg,'headline')=='Show your QR code to the camera!'); check('  scans',wait(pg,FOUND,16000)>=0); check('  stored for offline',wait(pg,"app&&app.active",30000)>=0); check('  no errors',pg.errs==[],str(pg.errs[:3])); c.close(); site.rate=None
for name in('app/zxing-3.1.9.wasm','app/zxing-3.1.9.js','app/worker.js'):
    site.fail={name}; c,pg=ctx(args=CODES); pg.goto(url); check(name+' does not arrive: explained',wait(pg,"document.getElementById('headline').innerText.startsWith('Cannot load')")>=0,txt(pg,'headline')); wait(pg,RUN); check('  camera shows',vis(pg,'video')); 
    if name.endswith('wasm'): shot(pg,'noreader')
    site.fail=set(); check('  recovers by itself',wait(pg,"ready",9000)>=0 and txt(pg,'headline').startswith('Show')); check('  scans',wait(pg,FOUND,16000)>=0); c.close()
done()
