#!/usr/bin/env python3
"""Learning paths against chapters and questions: every step exists, every chapter is in a path, and a question page comes after the chapters that teach it.
Which chapter teaches a question: explain/teach/*.json (tools/build-teach.py). Exit code 1 when something is missing."""
import glob, json, os, re, subprocess, sys
L = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/..') + '/'
js = "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/^import .*$/gm,'').replace(/export const/g,'var');eval(s);console.log(JSON.stringify([PATHS,TRACKS.flatMap(t=>t.topics.filter(x=>x.md).map(x=>[x.md,t.id]))]))"
paths, notes = json.loads(subprocess.run(['node', '-e', js, L + 'js/data/courses.js'], capture_output=True, text=True, check=True).stdout)
Q = re.compile(r'-interview-(?!framework)|-interview$|^(sa|perf)-m|why-scenarios|(atl|lock)-scenarios|-cases$|why-half|why-short'); INDEX = re.compile(r'^cv|-index')
bad = []; known = {n for n, _ in notes}; inside = {x for p in paths for x in p['steps']}
for p in paths:
    st = p['steps']; bad += [f"{p['id']}: no chapter {x}" for x in st if x not in known] + [f"{p['id']}: {x} twice" for x in set(st) if st.count(x) > 1]
    if p.get('kind') == 'subject':
        q = [i for i, x in enumerate(st) if Q.search(x)]
        if q and any(not Q.search(x) for x in st[q[0]:]): bad.append(f"{p['id']}: a chapter stands after the questions")
alone = [n for n, t in notes if n not in inside and not INDEX.search(n)]
print(len(paths), 'paths,', len([x for x in inside if not INDEX.search(x)]), 'of', len([n for n in known if not INDEX.search(n)]), 'pages are in a path;', 'in none:', ' '.join(alone) or '-')
# How many questions of a page are taught by chapters that stand before it in its path, or by a short stop (one section, shown on the path page before the questions)
stops = json.load(open(L + 'explain/teach/paths.json'))
for p in paths:
    if p.get('kind') != 'subject': continue
    all_, ok, short, seen = 0, 0, 0, set()
    for i, x in enumerate(p['steps']):
        f = L + f'explain/teach/{x}.json'
        if not (Q.search(x) and os.path.exists(f)): continue
        seen |= {(a[0], a[1]) for a in stops.get(p['id'], {}).get(x, [])}
        for ls in filter(None, json.load(open(f)).get("q", {}).values()):
            all_ += 1
            if any(l[0] in p['steps'][:i] for l in ls): ok += 1
            elif any((l[0], l[1]) in seen for l in ls): short += 1
            else: bad.append(f"{p['id']}: nothing before {x} teaches a question ({ls[0][2]}); run build-teach.py")
    if all_: print(f"{p['id']:18} {ok} of {all_} questions are taught by chapters earlier in the path, {short} by short stops")
print('\n'.join(bad)); sys.exit(bool(bad or alone))
