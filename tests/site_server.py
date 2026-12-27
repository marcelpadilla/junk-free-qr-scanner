# behaves like GitHub Pages: sub-folder, 10 min caching, gzip, a delivery network that keeps old copies; can be slow, broken or gone
import os,re,gzip,time,threading,http.server,mimetypes,hashlib,base64
REAL=os.environ.get('CDN')=='real' # GitHub's network ignores what follows the question mark (measured 26 December 2026)
http.server.ThreadingHTTPServer.handle_error=lambda *a:None
TYPES={'.wasm':'application/wasm','.webmanifest':'application/manifest+json','.js':'text/javascript','.svg':'image/svg+xml','.html':'text/html; charset=utf-8','.css':'text/css','.png':'image/png'}
class Site:
    def __init__(s,folder,port=0):
        s.folder=folder; s.log=[]; s.fail=set(); s.rate=None; s.slow={}; s.edge={}; s.stale=False; s.alter={}; s.dead=False; site=s
        class H(http.server.BaseHTTPRequestHandler):
            protocol_version='HTTP/1.1'
            def log_message(h,*a): pass
            def do_GET(h):
                if site.dead: h.close_connection=True; h.connection.close(); return
                path,_,query=h.path.partition('?')
                if not path.startswith('/junk-free-qr-scanner/'): h.send_error(404); return
                name=path[len('/junk-free-qr-scanner/'):] or 'index.html'; f=os.path.join(site.folder,name)
                if name in site.fail: site.log.append((name,query,503,0)); h.send_response(503); h.send_header('Content-Length','0'); h.end_headers(); return
                if not os.path.isfile(f): site.log.append((name,query,404,0)); h.send_error(404); return
                body=open(f,'rb').read()
                key=name if REAL else h.path
                if (name!='sw.js' if site.stale is True else name in (site.stale or ())) and key in site.edge: body=site.edge[key]
                else: site.edge[key]=body
                if name in site.alter: body=site.alter[name](body)
                tag='"'+hashlib.md5(body).hexdigest()+'"'; packed=gzip.compress(body,6) if not name.endswith('.png') else body
                h.send_response(304 if h.headers.get('If-None-Match')==tag else 200); same=h.headers.get('If-None-Match')==tag
                for k,v in(('Content-Type',TYPES[os.path.splitext(name)[1]]),('Cache-Control','max-age=600'),('ETag',tag),('Vary','Accept-Encoding'),('Access-Control-Allow-Origin','*')): h.send_header(k,v)
                if packed is not body: h.send_header('Content-Encoding','gzip')
                h.send_header('Content-Length','0' if same else str(len(packed))); h.end_headers()
                site.log.append((name,query,304 if same else 200,0 if same else len(packed)))
                if same: return
                rate=site.slow.get(name,site.rate)
                if not rate: h.wfile.write(packed); return
                for i in range(0,len(packed),2048): h.wfile.write(packed[i:i+2048]); time.sleep(2048/rate)
        s.srv=http.server.ThreadingHTTPServer(('127.0.0.1',port),H); s.srv.daemon_threads=True; s.port=s.srv.server_port; s.url='http://localhost:%d/junk-free-qr-scanner/'%s.port
        threading.Thread(target=s.srv.serve_forever,daemon=True).start(); s.handler=H
    def version(s,v): # what release.ps1 does
        for name,pat in(('index.html',r'(\?v=)[\d.]+'),('sw.js',r"(const VERSION = ')[\d.]+")):
            p=os.path.join(s.folder,name); t=open(p,encoding='utf8').read(); t,n=re.subn(pat,lambda m:m.group(1)+v,t); assert n; open(p,'w',encoding='utf8',newline='\n').write(t)
        stamp(s.folder)
    def down(s): s.dead=True; s.srv.shutdown(); s.srv.server_close()
    def up(s):
        s.dead=False
        s.srv=http.server.ThreadingHTTPServer(('127.0.0.1',s.port),s.handler); s.srv.daemon_threads=True; threading.Thread(target=s.srv.serve_forever,daemon=True).start()
    def count(s,name,since=0): return sum(1 for r in s.log[since:] if r[0]==name and r[2]==200)
    def bytes(s,since=0): return sum(r[3] for r in s.log[since:])

def stamp(folder): # the list of files with checksums, as release.ps1 writes it
    p=os.path.join(folder,'sw.js'); t=open(p,encoding='utf8').read()
    if 'const FILES = {' not in t: return
    row=lambda f:"  '%s': '%s'"%('./' if f=='index.html' else f,'sha256-'+base64.b64encode(hashlib.sha256(open(os.path.join(folder,f),'rb').read()).digest()).decode() if f.endswith(('.js','.css','.wasm','.svg','.png')) else '')
    t,n=re.subn(r'(?s)(const FILES = \{[^\n]*\n).*?(\n\};)',lambda m:m.group(1)+',\n'.join(row(f) for f in sorted(os.path.relpath(os.path.join(d,f),folder).replace(os.sep,'/') for d,_,names in os.walk(folder) for f in names) if f!='sw.js')+m.group(2),t); assert n==1; open(p,'w',encoding='utf8',newline='\n').write(t)
