#!/bin/sh
# Checks the Learning Lab, gives it a new version number, commits it and pushes it to origin main (GitHub Pages publishes it)
#   learning/tools/publish.sh "what changed"
cd "$(dirname "$0")/../.." || exit 1
[ -n "$1" ] || { echo 'say what changed: publish.sh "message"'; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo "not on main"; exit 1; }
python3 -c "import json,glob;[json.load(open(f)) for f in glob.glob('learning/explain/*.json')+glob.glob('learning/lessons/*.json')]" || exit 1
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
