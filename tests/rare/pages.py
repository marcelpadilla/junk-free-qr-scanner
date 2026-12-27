from bench import *
# the two text pages: look, links, messages in the console, offline
c,pg=ctx(viewport={'width':390,'height':760}); pg.goto(url); wait(pg,"app&&app.active",15000)
for f in ('privacy.html','licenses.html'):
    pg.goto(url+f); pg.wait_for_timeout(700); check(f+': no messages',pg.errs==[],str(pg.errs[:3])); check('  styled',pg.evaluate("getComputedStyle(document.body).maxWidth")!='none'); check('  no sideways scrolling',pg.evaluate("document.documentElement.scrollWidth<=innerWidth")); shot(pg,f[:-5]); pg.click('text=Back to the scanner'); check('  back to the scanner',wait(pg,RUN)>=0)
site.down(); pg.goto(url+'privacy.html'); check('offline: privacy page',pg.title()=='Junk-Free QR Scanner: Privacy'); pg.goto(url+'licenses.html'); check('offline: licence page',pg.title()=='Junk-Free QR Scanner: Licences'); c.close(); done()
