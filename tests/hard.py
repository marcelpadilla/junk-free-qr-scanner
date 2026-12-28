# Difficult pictures for the reader, then what happens around a found code: under two minutes, no internet.
from bench import *
for f in ('pictures.js', 'codes.json'): shutil.copy(os.path.join(here, f), root + '/site/')
reader = next(f for f in os.listdir(root + '/site/app') if f.startswith('qr-reader'))
open(root + '/site/hard.html', 'w').write(f'<!doctype html><meta charset="utf-8"><script src="pictures.js"></script><script src="app/{reader}"></script>')

# ---- the reader alone: how many of 6 pictures of each kind it must read at least, one or two fewer than it does ----
LEAST = {'very far': 4, 'dark, noisy': 2, 'all at once': 2, 'no code': 0}
c, pg = ctx(args=[]); pg.goto(url + 'hard.html'); pg.evaluate('loadCodes()'); got, weak, wrong = {}, [], 0
for kind in pg.evaluate('Object.keys(KINDS)'):
    right, false = pg.evaluate("""kind => { let right = 0, wrong = 0; for (let i = 0; i < 6; i++) { const { image, text } = drawPicture(kind, i);
        for (let look = 0; look < 27; look++) { const r = readQR(image); if (r) { if (r.text.trim() === text) right++; else wrong++; break; } } } return [right, wrong]; }""", kind)
    got[kind] = right; wrong += false; weak += [kind] * (right < LEAST.get(kind, 5))
check('Difficult pictures are read', weak == [], f'{sum(got.values())} of {6 * len(got) - 6}, too few: {weak}, {got}'); check('Nothing is read wrongly', wrong == 0, str(wrong)); c.close()

# ---- the app, with a camera that shows what the test wants ----
CAMERA = """window.__draw = () => { };
if (window.MediaDevices) { MediaDevices.prototype.enumerateDevices = async () => [{ kind: 'videoinput', deviceId: 'a', label: 'Camera' }];
MediaDevices.prototype.getUserMedia = async c => { if (c.video.facingMode) throw new DOMException('', 'OverconstrainedError');
  const k = document.createElement('canvas'); k.width = 1280; k.height = 720; const p = k.getContext('2d'), s = k.captureStream(30); let n = 0;
  setInterval(() => { p.fillStyle = '#787878'; p.fillRect(0, 0, 1280, 720); __draw(p); p.fillStyle = `rgba(${n++ % 2 ? '255,255,255' : '0,0,0'},.02)`; p.fillRect(0, 0, 1280, 720); }, 33);
  s.getVideoTracks()[0].getSettings = () => ({ deviceId: 'a' }); return s; }; }
window.put = (p, code, x, y, px) => code.bits.forEach((row, j) => { if (!j) { p.fillStyle = '#fff'; p.fillRect(x - 4 * px, y - 4 * px, (code.size + 8) * px, (code.size + 8) * px); p.fillStyle = '#000'; } [...row].forEach((v, i) => { if (v === '1') p.fillRect(x + i * px, y + j * px, px, px); }); });"""
def open_app(**k):
    c, pg = ctx(init=STUB + CAMERA, **k); pg.goto(url); wait(pg, 'ready&&' + RUN); pg.add_script_tag(url=url + 'pictures.js'); pg.evaluate('loadCodes()'); return c, pg
camera = lambda js: pg.evaluate("void(__draw=p=>{" + js + "})") # what the camera sees
SHOWS = "found!==null"; HISTORY = "history500().map(h=>h.text)"
c, pg = open_app()
camera('put(p,codes[0],150,250,7);put(p,codes[1],800,250,7)'); wait(pg, SHOWS); one = pg.evaluate('found'); pg.wait_for_timeout(4000)
check('Two codes in view: the box stays with the first', pg.evaluate('found') == one and pg.evaluate('history500().length') == 1 and pg.evaluate('__c.length') == 1)
check('  screen readers are told', txt(pg, 'spoken').startswith('QR code found: ') and 'example.org' in txt(pg, 'spoken'), txt(pg, 'spoken'))
pg.click('#close'); wait(pg, SHOWS); two = pg.evaluate('found'); pg.click('#close'); check('  closed: the other one, then none of them again', two not in (None, one) and wait(pg, SHOWS, 5000) == -1, str([one, two, pg.evaluate('found')]))
camera(''); pg.wait_for_timeout(3500); camera('put(p,codes[0],150,250,7)'); check('  taken away and shown again: found again', wait(pg, SHOWS) >= 0 and pg.evaluate('found') == 'https://example.org/')

# tiny and difficult codes are not seen in every look, but must not come back while they stay in view
back = []
for kind, number in (('very far', 0), ('very far', 3), ('white, far', 200), ('white, far', 202), ('dark, noisy', 200), ('dark, noisy', 206)):
    camera(''); pg.wait_for_timeout(600); pg.evaluate("hideResult();known.clear();extra=0"); pg.evaluate("([k,n])=>{const c=drawPicture(k,n).canvas;__draw=p=>p.drawImage(c,0,0)}", [kind, number])
    if wait(pg, SHOWS, 12000) < 0: back.append(kind + ' not found'); continue
    pg.click('#close')
    if wait(pg, SHOWS, 6000) >= 0: back.append(kind + ' came back')
check('A closed box stays closed, also with tiny codes', back == [], str(back))

# the clipboard gets the original
pg.evaluate("void(__draw=()=>{});hideResult();__c.length=0"); pg.evaluate("showResult('https://müller.example/größe')"); link = pg.evaluate("[found,heading.textContent,document.getElementById('open').href]"); pg.evaluate("hideResult();showResult(clean('01ABC\\u001d17\\u0007\\u202e'))")
check('Copies the original text, shows the true address', pg.evaluate('__c') == ['https://müller.example/größe', '01ABC\x1d17\u202e'] and link[1:] == ['xn--mller-kva.example', 'https://xn--mller-kva.example/gr%C3%B6%C3%9Fe'] and txt(pg, 'content') == '01ABC17', str([pg.evaluate('__c'), link, txt(pg, 'content')]))
pg.evaluate("""hideResult();__c.length=0;window.__front=false;Document.prototype.hasFocus=()=>__front;const w=Clipboard.prototype.writeText;Clipboard.prototype.writeText=t=>__front?w(t):Promise.reject(new DOMException('','NotAllowedError'));showResult('while away')"""); pg.wait_for_timeout(200)
before = [txt(pg, 'copy'), pg.evaluate('__c.length'), vis(pg, 'auto')]; pg.evaluate("__front=true;dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(200); pg.evaluate("dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(200)
check('Another window was in front: copied on return, once', before == ['Copy', 0, True] and pg.evaluate('__c') == ['while away'] and txt(pg, 'copy') == 'Copied', str([before, pg.evaluate('__c'), txt(pg, 'copy')]))

# ---- the history ----
pg.evaluate("hideResult();save('history',[]);known.clear();__c.length=0"); camera('put(p,codes[0],150,250,7)'); wait(pg, SHOWS); pg.click('#history')
check('History: opens over a found code, which is in it', vis(pg, 'past') and not vis(pg, 'found') and pg.locator('#rows li').count() == 1)
camera('put(p,codes[1],800,250,7)'); pg.wait_for_timeout(1500); check('  nothing is scanned under it', pg.evaluate('history500().length') == 1 and not vis(pg, 'found'))
pg.click('#history'); check('  closed: scans on at once', not vis(pg, 'past') and wait(pg, SHOWS, 3000) >= 0); camera(''); pg.click('#close')
for i in range(21): pg.click('#history')
check('  pressed 21 times quickly: open', vis(pg, 'past') and pg.get_attribute('#history', 'aria-expanded') == 'true'); rows = pg.locator('#rows .text').all_text_contents(); check('  newest first', rows == ['https://www.example.org/menu/table/12?lang=de&src=qr', 'https://example.org/'], str(rows))
pg.evaluate('__c.length=0'); pg.locator('#rows li').nth(1).locator('button').click(); pg.wait_for_timeout(100); check('  copy button of a row copies that row', pg.evaluate('__c') == ['https://example.org/'] and pg.locator('#rows button.green').count() == 1)
check('  open button of a row opens that row', [a.get_attribute('href') for a in pg.locator('#rows a').all()] == rows)
pg.click('#info'); pg.click('#back'); check('  info page and back: camera, history closed', not vis(pg, 'past') and not vis(pg, 'about') and pg.get_attribute('#history', 'aria-expanded') == 'false' and 'green' not in (pg.get_attribute('#history', 'class') or ''))
pg.click('#history'); pg.keyboard.press('Escape'); closed = not vis(pg, 'past'); pg.click('#history'); pg.click('.switch:has(#record)'); pg.click('#history'); pg.evaluate('known.clear()'); camera('put(p,codes[5],300,250,8)'); wait(pg, SHOWS); check('  Escape closes it; saving switched off: nothing is added', closed and pg.evaluate('history500().length') == 2)
pg.reload(); wait(pg, 'ready&&' + RUN); pg.click('#history'); check('  the same after a new start', pg.locator('#rows .text').all_text_contents() == rows and not pg.evaluate("document.getElementById('record').checked")); pg.click('.switch:has(#record)')
pg.evaluate("save('history',[null,5,{text:7},{text:'no time'},{time:'x',text:'odd time'}])"); pg.click('#history'); pg.click('#history'); check('  survives damaged entries', pg.locator('#rows .text').all_text_contents() == ['no time', 'odd time'])
pg.evaluate("save('history',Array.from({length:500},(_,i)=>({time:Date.now()-i*1e7,text:'https://example.org/'+i+'?'+'x'.repeat(i%300)})))"); pg.click('#history'); ms = pg.evaluate("(()=>{const t=performance.now();$('history').click();document.body.offsetHeight;return performance.now()-t})()"); check('  500 entries open quickly', ms < 400 and pg.locator('#rows li').count() == 500, f'{ms:.0f} ms')
pg.click('#clear'); pg.click('#delete'); check('  cleared', pg.locator('#rows li').count() == 0 and vis(pg, 'nothing') and pg.evaluate('history500().length') == 0)
wait(pg, 'navigator.serviceWorker.controller&&app&&app.active', 20000); errors = [e for e in pg.errs if 'Clipboard is not' not in e]; check('No error messages', errors == [], str(errors[:3])); site.down(); pg.goto(url + 'index.html'); check('Address with index.html works offline', wait(pg, 'ready&&' + RUN) >= 0); c.close()
site2 = Site(root + '/site'); url = site2.url; c, pg = open_app(reduced_motion='reduce'); pg.evaluate("showResult('x')"); check('Reduced motion: no falling confetti', pg.evaluate("[...sky.children].every(s=>!s.getAnimations().length)") and vis(pg, 'found')); c.close(); done()
