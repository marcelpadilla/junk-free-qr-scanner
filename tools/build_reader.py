# Writes web/app/qr-reader-<n>.js: the needed parts of @forgesworn/qr 0.3.22 and search.js, as one file.
# Usage:  npm pack @forgesworn/qr@0.3.22, unpack it, then:  python build_reader.py <unpacked>/package/dist
# The app keeps a reader it already has, so a changed reader needs a new number (NAME here, sw.js, worker.js).
import sys, os, re
NAME = 'qr-reader-1.js'
here = os.path.dirname(os.path.abspath(__file__))
package = sys.argv[1]
done, parts = [], []

def add(file):
    if file in done:
        return
    path = os.path.join(here if file == 'search.js' else package, file)
    text = open(path, encoding='utf8').read()
    text = re.sub(r'/\*\*[\s\S]*?\*/', '', re.sub(r'(?m)^\s*//.*\n', '', text))
    head = ''
    for names, other in re.findall(r"import \{([^}]*)\} from '\./([\w-]+)\.js';", text):
        add(other + '.js')
        head += 'const {%s} = M.%s;\n' % (names.replace(' as ', ':'), other)
    text = re.sub(r"(?m)^(import|export) \{[^}]*\} from .*$", '', text)
    exports = []
    text = re.sub(r'(?m)^export \{([^}]*)\};', lambda m: exports.extend(x.strip() for x in m[1].split(',') if x.strip()) or '', text)
    exports += re.findall(r'(?m)^export (?:async )?(?:function\*?|const|let|class) (\w+)', text)
    text = re.sub(r'\n\s*', '\n', re.sub(r'(?m)^export ', '', text)).strip()
    done.append(file)
    parts.append('M.%s = (() => {\n%s%s\nreturn { %s };\n})();' % (file[:-3], head, text, ', '.join(exports)))

add('search.js')
with open(os.path.join(here, '../web/app', NAME), 'w', encoding='utf8', newline='\n') as out:
    out.write('// Made by tools/build_reader.py from @forgesworn/qr 0.3.22 (MIT) and tools/search.js. Do not edit.\n')
    out.write('self.readQR = (() => { "use strict"; const M = {};\n' + '\n'.join(parts) + '\nreturn M.search.readQR; })();\n')
print(NAME, 'written from', len(done), 'files')
