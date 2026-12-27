from bench import *
SIZES={'phone1':(('phone',390,844),('small',320,568)),'phone2':(('land',844,390),('android',360,740)),'phone3':(('tablet',820,1180),('pc',1280,720),('narrowpc',700,500))}[mode]
OVER="""s=>{const r=[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!='hidden').map(e=>[e.id||e.textContent.trim().slice(0,20),e.getBoundingClientRect()]);const bad=[];for(const[a,x]of r){if(x.left<-1||x.right>innerWidth+1||x.top<-1||x.bottom>innerHeight+1)bad.push(a+' outside');for(const[b,y]of r)if(a<b&&x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)bad.push(a+' x '+b)}return bad}"""
for n,w,h in SIZES:
    touch=n not in('pc','narrowpc')
    for inst in(0,1):
        c,pg=ctx(args=CODES,init=STUB+NOASK+(ALONE if inst else ''),viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=2 if touch else 1,**({'user_agent':UA['iphone' if n in('phone','small','land') else 'android chrome']} if touch else {})); over=lambda s:pg.evaluate(OVER,s)
        pg.goto(url); wait(pg,RUN); pg.wait_for_timeout(200); pg.evaluate("document.getElementById('cameras').classList.remove('none')"); t=n+(' installed' if inst else ''); shot(pg,'%s%s-start'%(n,inst))
        pg.evaluate("showResult('https://example.com/menu/table-12')"); pg.wait_for_timeout(900 if inst else 350); b=over('#auto,#noauto,#history,#flip,#choose,#info,#install,header h1,#card')+over('#copy,#open')+over('#auto span,#history')+pg.evaluate("(()=>{const c=card.getBoundingClientRect(),p=picture.getBoundingClientRect(),o=document.getElementById('open').getBoundingClientRect();return [o.right>c.right-8&&'open leaves card',c.top<p.top&&'card above picture'].filter(Boolean)})()"); check(t+' main fits',b==[],str(b)); shot(pg,'%s%s-found'%(n,inst))
        pg.evaluate("hideResult();save('history',[{time:Date.now(),text:'https://example.com/menu/table-12'},{time:Date.now()-9e6,text:'WIFI:T:WPA;S:Guest;P:hello;;'},{time:Date.now()-9e7,text:'https://www.example.org/a/very/long/path/that/goes/on/and/on?with=parameters&and=more&until=it&does=not&fit=into&one=line'}])"); pg.click('#history'); pg.wait_for_timeout(150); b=over('.bar h2,.bar .switch,#clear,#history')+over('#rows .acts > *, #rows time'); check(t+' history fits',b==[],str(b)); 
        if not inst: shot(pg,n+'-history')
        pg.click('#info'); wait(pg,"document.getElementById('state').innerText=='· Latest'"); pg.evaluate("tellVersion('· Update available',true)"); b=pg.evaluate("document.getElementById('about').scrollWidth>innerWidth"); check(t+' info fits',not b); 
        if not inst: shot(pg,n+'-info')
        pg.click('#back'); wait(pg,RUN)
        if inst and n!='pc' and touch: pg.click('#info'); pg.click('#uninstall'); pg.click('#leave'); wait(pg,"!document.getElementById('closed').hidden"); shot(pg,n+'-closed'); check(t+' last page after uninstalling fits',over('#closed strong,#closed p')==[])
        else:
            if not inst: pg.click('#install'); pg.wait_for_timeout(150); check(t+' install window fits',over('#how')==[]); shot(pg,n+'-how')
        c.close()
done()
