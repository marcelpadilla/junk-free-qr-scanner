from bench import *
want={'iphone':['Add to Home Screen','online'],'iphone chrome':['next to the address','Add to Home Screen'],'iphone firefox':['next to the address'],'iphone instagram':['Safari','Copy address'],'android chrome':['browser menu','Home screen'],'android firefox':['browser menu'],'android samsung':['browser menu'],'android facebook':['Chrome','Copy address'],'mac safari':['Add to Dock'],'mac safari 16':['Chrome or Edge','Copy address'],'mac firefox':['Chrome or Edge','Copy address'],'linux firefox':['Chrome or Edge','Copy address'],'windows firefox':['web apps symbol'],'windows chrome':['Install page as app'],'windows edge':['Install this site as an app']}
half=list(want)[::2] if mode=='texts1' else list(want)[1::2]
for k in half:
    phone='iphone' in k or 'android' in k
    c,pg=ctx(init=STUB+NOASK,user_agent=UA[k],viewport={'width':390,'height':760} if phone else {'width':900,'height':680}); pg.goto(url); wait(pg,RUN); b=pg.evaluate("[install.getBoundingClientRect().left<30,info.getBoundingClientRect().right>innerWidth-30]"); ok=b==[True,True] and not vis(pg,'quit') and txt(pg,'install').strip()=='Install for offline use'
    pg.click('#install'); s=txt(pg,'how').replace('\n',' | '); check(k,ok and all(w in s for w in want[k]),s); shot(pg,'how-'+k.replace(' ','-'))
    if 'Copy address' in want[k]: pg.click('#go'); pg.wait_for_timeout(100); check('  address copied',pg.evaluate('__c')==[site.url] and txt(pg,'go')=='Copied',str(pg.evaluate('__c')))
    pg.click('#gotit'); check('  closes',not pg.evaluate("how.open")); e=[x for x in pg.errs]; 
    if e: check('  no errors',False,str(e[:3]))
    c.close()
if mode=='texts1': # the browser's own question, simulated
    c,pg=ctx(init=STUB+NOASK,viewport={'width':900,'height':680}); pg.goto(url); wait(pg,RUN)
    ask="(r=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{window.__asked=(window.__asked||0)+1};e.userChoice=Promise.resolve({outcome:r});offer=e;if(how.open)explainInstall()})"
    pg.click('#install'); check('steps first',vis(pg,'steps') and not vis(pg,'go')); pg.evaluate(ask+"('dismissed')"); check('question arrives: install button appears',vis(pg,'go') and txt(pg,'go')=='Install' and not vis(pg,'steps')); shot(pg,'how-direct'); pg.click('#go'); pg.wait_for_timeout(200); check('  asked once, declined: button stays',pg.evaluate('__asked')==1 and vis(pg,'install') and not pg.evaluate('how.open')); pg.evaluate(ask+"('accepted')"); pg.click('#install'); pg.click('#go'); pg.wait_for_timeout(200); check('  accepted: button gone',pg.evaluate('__asked')==2 and not vis(pg,'install')); pg.evaluate("show('install',true);how.showModal();dispatchEvent(new Event('appinstalled'))"); check('  installed another way: window closes',not pg.evaluate('how.open') and not vis(pg,'install')); c.close()
done()
