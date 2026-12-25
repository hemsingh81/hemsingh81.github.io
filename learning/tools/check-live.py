#!/usr/bin/env python3
"""After publish.sh: wait until GitHub Pages shows the new version, then compare files of the last commit with the live site, byte for byte.
  learning/tools/check-live.py [most files, default 300]"""
import concurrent.futures as cf, os, re, subprocess, sys, time, urllib.request
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); U = "https://hemsingh81.github.io/"; most = int(sys.argv[1]) if len(sys.argv) > 1 else 300
def live(f):
    for n in range(4):
        try: return urllib.request.urlopen(U + f + f"?check={time.time()}", timeout=60).read()
        except Exception: time.sleep(3 * n + 1)
want = re.search(r'V = "(\w+)"', open(R + "/learning/index.html").read())[1]; t = time.time()
while f'V = "{want}"'.encode() not in (live("learning/index.html") or b""):
    if time.time() - t > 1500: sys.exit(f"version {want} is not live after 25 minutes")
    time.sleep(20)
fs = [f for f in subprocess.run(["git", "-C", R, "diff", "--name-only", "--diff-filter=d", "HEAD~1", "HEAD"], capture_output=True, text=True).stdout.split("\n") if f.startswith("learning/") and "/tools/" not in f]
fs.sort(key=lambda f: (not re.search(r"\.(html|js|css|bin)$|index", f), f)); fs = fs[:most]
same = lambda f: live(f) == subprocess.run(["git", "-C", R, "show", "HEAD:" + f], capture_output=True).stdout
with cf.ThreadPoolExecutor(8) as ex: bad = [f for f, ok in zip(fs, ex.map(same, fs)) if not ok]
print(f"version {want} live after {time.time() - t:.0f} s;", len(fs), "compared,", len(bad), "different", *bad[:9]); sys.exit(bool(bad))
