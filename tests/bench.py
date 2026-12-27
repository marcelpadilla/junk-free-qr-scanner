# Shared by all tests: a copy of web/ on a small local server, a browser without internet, and a drawn camera.
import sys,os,shutil,time,re,tempfile
from playwright.sync_api import sync_playwright
from site_server import Site,stamp
mode=sys.argv[1]; channel=sys.argv[2] if len(sys.argv)>2 else 'chrome'
here=os.path.dirname(os.path.abspath(__file__)); work=os.path.join(tempfile.gettempdir(),'qr-tests'); root=os.path.join(work,mode+'_'+channel); shutil.rmtree(root,ignore_errors=True); shutil.copytree(os.path.join(here,'../web'),root+'/site')
for f in ('index.html','sw.js'): # like release.ps1, but always the same version: the update tests count up from it
    x=open(root+'/site/'+f,encoding='utf8').read(); x=re.sub(r"(?<=app\.css\?v=)[\d.]+|(?<=app\.js\?v=)[\d.]+|(?<=const VERSION = ')[\d.]+",'2026.12.26',x); open(root+'/site/'+f,'w',encoding='utf8',newline='').write(x)
stamp(root+'/site')
shots=os.path.join(work,'pictures'); os.makedirs(shots,exist_ok=True)
fails=0
def check(n,ok,extra=''):
    global fails; fails+=not ok; print(('PASS ' if ok else 'FAIL ')+n+('\t'+extra if extra else ''),flush=True)
CAM=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream=device-count=2']; CODES=CAM+['--codes'] # the drawn camera shows a QR code
STUB="window.__c=[]; if(window.Clipboard)Clipboard.prototype.writeText=async t=>{window.__c.push(t)};"
ALONE="{const m=window.matchMedia;window.matchMedia=q=>q.includes('standalone')?{matches:true}:m.call(window,q)};window.close=()=>{window.__closed=1};"
NOASK="addEventListener('beforeinstallprompt',e=>e.stopImmediatePropagation(),true);"
UA={'iphone':'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1',
 'iphone chrome':'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0.7000.50 Mobile/15E148 Safari/604.1',
 'iphone firefox':'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/150.0 Mobile/15E148 Safari/605.1.15',
 'iphone instagram':'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/23C55 Instagram 410.0.0.0 (iPhone15,2; iOS 26_2; de_DE)',
 'android chrome':'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
 'android firefox':'Mozilla/5.0 (Android 15; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0',
 'android samsung':'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36',
 'android facebook':'Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/X; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/159.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A]',
 'mac safari':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15',
 'mac safari 16':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
 'mac firefox':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:150.0) Gecko/20100101 Firefox/150.0',
 'linux firefox':'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0',
 'windows firefox':'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0',
 'windows chrome':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
 'windows edge':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0'}
p=sync_playwright().start(); LIVE=os.environ.get('LIVE'); site=Site(root+'/site'); url=LIVE or site.url
DRAWN=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'drawn.js'),encoding='utf8').read()
OFFGRID=['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE marcelpadilla.com'] if LIVE else ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'] # tests never reach the internet
def ctx(args=CAM,init=STUB,profile=None,**k):
    if any('fake-ui' in a for a in args): init=DRAWN.replace('CODES_ON','true' if args is CODES else 'false')+init
    c=p.chromium.launch_persistent_context(root+'/'+(profile or 'p%d'%(time.time()*1000)),channel=channel,headless=True,args=list(args)+OFFGRID,**k); c.add_init_script(init)
    def watch(pg):
        pg.errs=[]; pg.loads=[]; pg.on('pageerror',lambda e:pg.errs.append(str(e))); pg.on('console',lambda m:pg.errs.append(m.text) if m.type in('error','warning') else None); pg.on('load',lambda *_:pg.loads.append(1))
    c.on('page',watch); watch(c.pages[0]); return c,c.pages[0]
vis=lambda pg,i:pg.evaluate("i=>{const e=document.getElementById(i);return !!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!='hidden'}",i)
txt=lambda pg,i:pg.evaluate("i=>document.getElementById(i).innerText",i)
def wait(pg,js,ms=9000):
    t=time.time()
    while time.time()-t<ms/1000:
        try:
            if pg.evaluate("()=>{try{return !!("+js+")}catch{return false}}"): return int((time.time()-t)*1000)
        except Exception: pass
        pg.wait_for_timeout(40)
    return -1
def waita(pg,js,ms=9000): # for promises
    t=time.time()
    while time.time()-t<ms/1000:
        try:
            if pg.evaluate("async()=>{try{return !!(await ("+js+"))}catch{return false}}"): return int((time.time()-t)*1000)
        except Exception: pass
        pg.wait_for_timeout(40)
    return -1
RUN="document.getElementById('notice').hidden"
INFO="""()=>JSON.stringify({v:VERSION,msg:message.innerText,detail:detail.innerText,notice:!notice.hidden,vis:document.visibilityState,focus:document.hasFocus(),starting,denied,latest,stream:stream&&stream.getVideoTracks().map(t=>[t.readyState,t.muted,t.enabled,t.label]),ready:video.readyState,paused:video.paused,blank:video.className,since:Math.round(now()-lastFrame),app:!!app,waiting:!!(app&&app.waiting),t:Math.round(now()),about:!about.hidden,past:!past.hidden})"""
def reload(pg): # without internet a broken app ends in an error page: the next check says so
    try: pg.reload()
    except Exception: pass
FOUND="!document.getElementById('found').hidden"
shot=lambda pg,n:pg.screenshot(path=shots+'/%s-%s.png'%(channel,n))
def done():
    try: p.stop()
    except Exception: pass
    print('DONE',fails,'failed'); sys.stdout.flush(); os._exit(0)
