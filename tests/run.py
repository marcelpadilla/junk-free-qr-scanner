# Tests the web app with Chrome and Edge. Needs: pip install playwright (no extra browsers).
#   python run.py          the essentials and difficult cases, before every release: about two and a half minutes, no internet
#   python run.py live     after a push: waits for the new version, then tries the live page (about 0.5 MB)
#   python run.py rare     29 rare cases, about ten minutes: only after big changes to the camera or the updates
#   python run.py plug     one of them
import sys, os, glob, time, subprocess, re, tempfile, shutil
from concurrent.futures import ThreadPoolExecutor
here = os.path.dirname(os.path.abspath(__file__))
rare = sorted(os.path.basename(f)[:-3] for f in glob.glob(here + '/rare/*.py'))
names = sys.argv[1:] or ['essentials', 'hard']
if names == ['rare']: names = rare
env = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONDONTWRITEBYTECODE': '1', 'PYTHONPATH': here, 'CDN': 'real'}
if names == ['live']: env['LIVE'] = 'https://marcelpadilla.com/junk-free-qr-scanner/'

def run(job, again=False): # a busy computer can make a test too slow: what fails is repeated once, and the output says so
    name, browser = job; start = time.time()
    p = subprocess.run([sys.executable, f"{here}/{'rare/' if name in rare else ''}{name}.py", name, browser], capture_output=True, text=True, encoding='utf8', errors='replace', env=env)
    good, bad = re.findall('^PASS ([^\t\n]*)', p.stdout, re.M), re.findall('^FAIL.*', p.stdout, re.M)
    if 'DONE 0 failed' not in p.stdout and not bad: bad = ['did not finish: ' + (p.stderr or p.stdout)[-300:]]
    print(f"{'ok    ' if not bad else 'FAILED'} {name} {browser}: {len(good)} passed, {time.time() - start:.0f} s{' (repeated)' if again else ''}", *(good if name not in rare else []), *bad, sep='\n       ', flush=True)
    return not bad or (not again and run(job, True))

with ThreadPoolExecutor(2) as pool: results = list(pool.map(run, [(n, b) for n in names for b in (('chrome',) if n == 'live' else ('chrome', 'msedge'))]))
for d in glob.glob(tempfile.gettempdir() + '/qr-tests/*_*'): shutil.rmtree(d, ignore_errors=True)
print(f'{sum(results)} of {len(results)} runs passed')
sys.exit(not all(results))
