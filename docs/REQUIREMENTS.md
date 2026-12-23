# theHemSingh: Personal Site Requirements

Status: v1, updated 30 Nov 2026

## 1. Purpose
A professional, visually rich personal site for Hem Singh (Solution Architect, Azure & .NET, Data Platforms & AI). It has two jobs:

1. **Public profile.** Share experience, achievements and skills with recruiters, clients and peers.
2. **Private learning space.** Keep learning notes and tracks that can only be reached by URL.

## 2. Audiences
| Audience | What they need |
|---|---|
| Recruiters / hiring managers | Role, years, stack, achievements, contact in under 30 seconds |
| Clients / architects | Evidence of architecture depth: signature solutions, domains |
| Hem (self) | A learning area to grow over time, not advertised on the home page |

## 3. Functional requirements

### 3.1 Home page (`/`)
- **FR-1 Hero.** "Now" pill linking to the current role, name, title, rotating focus areas, photo, calls to action (Let's talk, CV, LinkedIn, GitHub), light/dark theme toggle.
- **FR-2 Impact stats.** Animated counters: 20+ years, 60% manual effort cut, 25% fewer errors, 2× faster releases.
- **FR-3 Key achievements.** The four headline achievements from the CV.
- **FR-4 Signature work.** Tabbed case studies (3Pillar clinical AI engine, TCW data platform, TCW AI/RAG platform, TengizChevroil completion platform), each with challenge, design, outcomes, stack and its own architecture diagram.
- **FR-4a Leadership.** Hiring across accounts, AI-SDLC across projects (with a loop diagram), knowledge sharing, mentoring, governance and stakeholder work.
- **FR-5 Experience timeline.** Every role from 2006 to now: client, location, stack, highlights.
- **FR-6 Skills.** Grouped by Architecture, Azure, Backend, Data & Orchestration, AI & LLM, Frontend, Platforms.
- **FR-7 Domains & geography.** Industries and client locations (US, UK, Kazakhstan, Canada).
- **FR-8 Beyond work.** Personal projects (AI Astrologer), linked to GitHub.
- **FR-9 Education.**
- **FR-10 Contact.** Email, LinkedIn and a CV PDF locked with a password. **The phone number is deliberately left off** the public site and the PDF.
- **FR-10a 404 page.** Styled "page not found" with links home and to contact.

### 3.2 Learning section (`/learning/`)
- **FR-11** Reached only by typing the URL. **No link, button or menu entry on the home page.**
- **FR-12** `noindex, nofollow` meta so search engines don't list it. (It is not secret: anyone with the URL can open it, and the source is in a public repo.)
- **FR-13** Full-screen layout: fixed header with topic search, a left panel listing tracks and their topics (with status: planned / in progress / done), and a right panel showing the selected topic. Notes are Markdown files rendered in the right panel (`learning/#<slug>`).
- **FR-14** New topics are added by editing one data list in `learning/js/data/courses.js`, with no other code changes.
- **FR-15** A link from the learning page back to home is fine (only the reverse is hidden).

## 4. Non-functional requirements
- **NFR-1 Hosting.** GitHub Pages from this repository (`main` branch, root). No servers, no build step.
- **NFR-2 Tech.** Plain HTML, CSS and JavaScript; no framework, so it's easy to edit by hand.
- **NFR-3 Look.** Dark, high-end, "highly graphical": animated particle network, gradients, glass cards, scroll-reveal motion, an animated architecture diagram.
- **NFR-4 Responsive.** Works on phone, tablet and desktop.
- **NFR-5 Accessibility.** Respects `prefers-reduced-motion`, semantic headings, alt text, visible keyboard focus, WCAG AA text contrast in both themes, and content stays visible if JavaScript fails.
- **NFR-6 Performance.** No heavy libraries; small WebP photo; fonts from Google Fonts; the background animation starts after load, uses fewer particles on phones and pauses in hidden tabs.
- **NFR-7 Privacy.** No phone number anywhere. The original CV PDF is not published; the CV on the site is encrypted with a password (`cv.html`, `assets/lock-cv.mjs`) and has no phone number. Client names and internal details of current work are not published. Analytics (GoatCounter, cookie-free) is off until configured.
- **NFR-8 SEO / sharing.** Title, description, canonical, Open Graph/Twitter tags with a 1200×630 share image, Person JSON-LD, `sitemap.xml` and `robots.txt` (neither mentions `/learning`).

## 5. URLs
| Page | URL |
|---|---|
| Home | https://hemsingh81.github.io/ |

The repo is named `hemsingh81.github.io`, so GitHub serves it at the root of that domain. A custom domain (e.g. `thehemsingh.com`) can be added later with a `CNAME` file.

## 6. Out of scope for v1 (candidates for later)
- Public articles / case-study write-ups (Markdown rendering already exists in the learning notes)
- Password-protecting `/learning` (GitHub Pages can't do real auth; would need a different host)
- Custom domain
- Analytics (wired, needs a GoatCounter code)
- Contact form (needs a third-party form service)
