# hemsingh81.github.io

Personal site of Hem Singh, Solution Architect (Azure, .NET, Data & AI).

- Live site: https://hemsingh81.github.io/
- Requirements: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

Plain HTML/CSS/JS, no build step. GitHub Pages serves the `main` branch root.

## Preview locally

```bash
python3 -m http.server 8765
```

## Common edits

| To change | Edit | Then run |
|---|---|---|
| Home page content | `index.html` | (nothing) |
| CV, locked with a password (no phone number) | `cv/` (only on my computer, not in git) | `./cv/build.sh`, then `node assets/lock-cv.mjs` → `assets/cv.lock` and `learning/notes/cv.lock`; opened by `cv.html` and the Learning Lab |
| Link-preview image | `og/index.html` | `./og/build.sh` → `assets/img/og-card.jpg` |
| Icons | `assets/img/icons.svg` | (nothing) |
| Visitor counter | `GOATCOUNTER_CODE` in `assets/js/main.js` | (nothing) |

Both build scripts use Google Chrome (headless); the OG script also needs Python with Pillow.

## Notes

Notes are Markdown files rendered in the browser. Copy `learning/notes/TEMPLATE.md` to start one; the template explains how to wire it into the topic list in `learning/js/data/courses.js`.

After adding or changing any note, rebuild the search index (headings, summaries and technical terms of every section, loaded the first time someone searches):

```bash
python3 learning/tools/build-search-index.py
python3 learning/tools/build-lessons.py      # cuts every chapter into lessons of 10 to 15 minutes
```

Then, for the search by meaning ("stop charging twice" finds idempotency), `learning/meaning.bin` (once: see the top of the script for its Python folder):

```bash
.claude/meaning-venv/bin/python learning/tools/build-meaning.py
```

`learning/tools/publish.sh` runs both.

Search results live at `learning/#search/<words>`, so a result can be opened and Back returns to the list.

To publish the Learning Lab with a new version number: `learning/tools/publish.sh "what changed"`.

After changing any other CSS or JS file, bump the `?v=` tag on its `<link>`/`<script>` in the HTML pages so visitors don't get a stale cached copy (GitHub Pages caches files for 10 minutes).
