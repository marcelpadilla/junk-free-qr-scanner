# Writes web/app/qr-reader-<n>.js: search.js and the parts of @forgesworn/qr 0.3.22 it needs, compressed into one file.
# Needs the unpacked npm packages @forgesworn/qr@0.3.22 and terser@5.51.4, and Playwright with Chrome to run terser.
# Usage:  python build_reader.py <qr>/package/dist <terser>/package/dist/bundle.min.js
# The app keeps a reader it already has, so a changed reader needs a new number: here, in worker.js, sw.js and the tests.
import sys, os, re
from playwright.sync_api import sync_playwright
NAME = 'qr-reader-2.js'
here = os.path.dirname(os.path.abspath(__file__))
package, terser = sys.argv[1:3]
read = lambda path: open(path, encoding='utf8').read()
done, parts, seen = [], [], set()

def add(file): # what a file imports comes before it
    if file in done:
        return
    done.append(file)
    text = read(os.path.join(here if file == 'search.js' else package, file))
    for names, other in re.findall(r"(?m)^import \{([^}]*)\} from '\./([\w-]+)\.js';", text):
        assert ' as ' not in names
        add(other + '.js')
    text = re.sub(r"(?m)^(import|export) \{[^}]*\}.*$", '', text)
    text = re.sub(r'(?m)^export ', '', text)
    assert not re.search(r'(?m)^(import|export)\b', text), file
    for name in re.findall(r'(?m)^(?:async )?(?:function\*?|const|let|class) (\w+)', text): # all files share one scope
        assert name not in seen, name
        seen.add(name)
    parts.append(text)

add('search.js')
code = 'self.readQR = (() => { "use strict";\n' + '\n'.join(parts) + '\nreturn readQR; })();'
with sync_playwright() as p:
    page = p.chromium.launch(channel='chrome').new_page()
    page.add_script_tag(content='self.sourceMap = {};' + read(terser))
    small = page.evaluate('code => Terser.minify(code, { ecma: 2020, compress: { passes: 3 }, format: { comments: false } }).then(r => r.code)', code)
with open(os.path.join(here, '../web/app', NAME), 'w', encoding='utf8', newline='\n') as out:
    out.write('// @forgesworn/qr 0.3.22 (MIT) with tools/search.js, compressed by tools/build_reader.py\n' + small + '\n')
print(NAME, 'written from', len(done), 'files')
