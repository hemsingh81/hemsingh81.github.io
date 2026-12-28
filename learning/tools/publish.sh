#!/bin/sh
# Checks the Learning Lab, gives it a new version number, commits it and pushes it to origin main (GitHub Pages publishes it)
#   learning/tools/publish.sh "what changed"
cd "$(dirname "$0")/../.." || exit 1
[ -n "$1" ] || { echo 'say what changed: publish.sh "message"'; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo "not on main"; exit 1; }
# New files are named, because all of them go to a public site. The open CV and unknown kinds of files stop here
# One CSV is allowed by name (invented data, the owner said yes on 2026-12-29); every other CSV still stops
NEW=$(git ls-files --others --exclude-standard learning README.md docs); [ -n "$NEW" ] && printf 'new files:\n%s\n' "$NEW"
BAD=$(printf '%s\n' "$NEW" | grep -E '(^|/)cv-[^/]*$|(^|/)\.' ; printf '%s\n' "$NEW" | grep -vE '\.(json|md|js|mjs|css|html|webp|svg|txt|xlsx|bin|py|sh)$|^learning/files/thandi-gali-sunday\.csv$|^$')
[ -z "$BAD" ] || { printf 'should these be public? Nothing was published:\n%s\n' "$BAD"; exit 1; }
python3 - <<'PY' || exit 1
import glob, json, sys
bad = []
for f in glob.glob('learning/**/*.json', recursive=True):
    try: json.load(open(f, encoding='utf-8'))
    except ValueError as e: bad.append(f'{f}: {e}')
sys.exit('\n'.join(bad) or 0)
PY
python3 learning/tools/build-practice-index.py || exit 1
python3 learning/tools/build-lessons.py > /dev/null || exit 1        # half a minute
for f in learning/js/*/*.js; do node --check --input-type=module < "$f" || { echo "$f"; exit 1; }; done
node learning/tools/check-commands.mjs || exit 1
node learning/tools/ask-site.mjs || exit 1
python3 learning/tools/check-paths.py || exit 1        # every page is in a learning path, no step is missing
python3 learning/tools/build-search-index.py || exit 1
PY=.claude/meaning-venv/bin/python; [ -x $PY ] || PY=python3        # without it new sections are found by their words only
$PY learning/tools/build-meaning.py || exit 1
python3 learning/tools/build-pictures.py || exit 1
python3 learning/tools/build-imports.py --new || exit 1
git add learning README.md docs && git commit -qm "$1" && git push -q origin main && git log --oneline -1 && git status -sb | head -1
