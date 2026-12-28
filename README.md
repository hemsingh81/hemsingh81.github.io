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

After any change in `learning/`, one command does the rest:

```bash
learning/tools/publish.sh "what changed"
```

It stops if something is wrong, and then nothing is published. In this order it:

1. names every new file (they all go to a public site) and stops at the open CV or an unknown kind of file;
2. checks every JSON and JavaScript file, the labs and interviews, the voice commands and the learning paths;
3. cuts the chapters into lessons, and builds the search index, the search by meaning ("stop charging twice" finds idempotency) and the bundle of the first page;
4. gives a new version number, commits, and pushes to `origin main`.

The search by meaning needs its own Python folder once: see the top of `learning/tools/build-meaning.py`. When GitHub Pages is ready, `python3 learning/tools/check-live.py` compares the live files with the commit.

`learning/js/first.js` and `learning/css/first.css` are written by `build-imports.py`. Edit the separate files in `learning/js/` and `learning/css/` instead. On localhost those are used directly; add `?live=1` to the address to see the bundle.

Search results live at `learning/#search/<words>`, so a result can be opened and Back returns to the list.

After changing a CSS or JS file of the main site, bump the `?v=` tag on its `<link>`/`<script>` in the HTML pages so visitors don't get a stale cached copy (GitHub Pages caches files for 10 minutes).
