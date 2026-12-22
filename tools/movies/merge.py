# Usage: python3 tools/movies/merge.py BATCH.js
# Replace old M(...) entries in ml.js with the F(...) entries from a batch file, keeping old spellings.
import re, sys
import os
ML = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'js', 'games', 'movies', 'ml.js')
src = open(ML).read().split('\n')
new = open(sys.argv[1]).read().split('\n')
STR = r"'((?:[^'\\]|\\.)*)'"

def entries(lines, kind):
    out, i = {}, 0
    while i < len(lines):
        m = re.match(r"  %s\('([^']+)'" % kind, lines[i])
        if m:
            j = i
            while not lines[j].startswith('  ]'):
                j += 1
            out[m.group(1)] = (i, j)
            i = j + 1
        else:
            i += 1
    return out

old, fresh = entries(src, 'M'), entries(new, 'F')
problems = 0
plan = []
for fid, (a, b) in fresh.items():
    if fid not in old:
        print('no old entry for', fid); problems += 1; continue
    i, j = old[fid]
    head_old = re.match(r"  M\('[^']+', %s, (\d{4}), (\d)" % STR, src[i])
    head_new = re.match(r"  F\('[^']+', %s, %s, (\d{4}), (\d)" % (STR, STR), new[a])
    if not head_new:
        print('bad head', fid); problems += 1; continue
    if head_old.group(1) != head_new.group(1) or head_old.group(2) != head_new.group(3):
        print('title/year differs', fid, head_old.groups(), head_new.groups()); problems += 1
    aka = re.findall(STR, new[b])
    for s in re.findall(STR, src[j]):
        if s not in aka:
            aka.append(s)
    block = new[a:b] + ['  ], [' + ', '.join("'%s'" % s for s in aka) + ']),' if aka else '  ]),']
    plan.append((i, j, block))
if problems:
    sys.exit('not merged')
for i, j, block in sorted(plan, reverse=True):
    src[i:j + 1] = block
open(ML, 'w').write('\n'.join(src))
print('merged', len(plan))
