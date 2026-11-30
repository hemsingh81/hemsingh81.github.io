# theHemSingh: Personal Site Requirements

Status: v1 draft, 30 Nov 2026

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
- **FR-1 Hero.** Name, title, rotating focus areas, photo, primary calls to action (LinkedIn, email, GitHub).
- **FR-2 Impact stats.** Animated counters: 19+ years, 60% manual effort cut, 25% fewer errors, 2× faster releases.
- **FR-3 Key achievements.** The four headline achievements from the CV.
- **FR-4 Signature architecture.** An animated diagram of the TCW investment-reporting and RAG platform.
- **FR-5 Experience timeline.** Every role from 2006 to now: client, location, stack, highlights.
- **FR-6 Skills.** Grouped by Architecture, Azure, Backend, Data & Orchestration, AI & LLM, Frontend, Platforms.
- **FR-7 Domains & geography.** Industries and client locations (US, UK, Kazakhstan, Canada).
- **FR-8 Beyond work.** Personal projects (AI Astrologer), linked to GitHub.
- **FR-9 Education.**
- **FR-10 Contact.** Email and LinkedIn. **The phone number is deliberately left off** the public site.

### 3.2 Learning section (`/learning/`)
- **FR-11** Reached only by typing the URL. **No link, button or menu entry on the home page.**
- **FR-12** `noindex, nofollow` meta so search engines don't list it. (It is not secret: anyone with the URL can open it, and the source is in a public repo.)
- **FR-13** Tracks (e.g. RAG & LLM apps, Azure data engineering, architecture patterns) with topic cards and status (planned / in progress / done).
- **FR-14** New topics are added by editing one data list in `learning/learning.js`, with no other code changes.
- **FR-15** A link from the learning page back to home is fine (only the reverse is hidden).

## 4. Non-functional requirements
- **NFR-1 Hosting.** GitHub Pages from this repository (`main` branch, root). No servers, no build step.
- **NFR-2 Tech.** Plain HTML, CSS and JavaScript; no framework, so it's easy to edit by hand.
- **NFR-3 Look.** Dark, high-end, "highly graphical": animated particle network, gradients, glass cards, scroll-reveal motion, an animated architecture diagram.
- **NFR-4 Responsive.** Works on phone, tablet and desktop.
- **NFR-5 Accessibility.** Respects `prefers-reduced-motion`, semantic headings, alt text, keyboard-reachable links.
- **NFR-6 Performance.** No heavy libraries; one photo (WebP, ~30 KB); fonts from Google Fonts.
- **NFR-7 Privacy.** No phone number, no CV PDF (it contains the phone number), no tracking scripts.
- **NFR-8 SEO / sharing.** Title, description and Open Graph tags on the home page.

## 5. URLs
| Page | URL |
|---|---|
| Home | https://hemsingh81.github.io/theHemSingh/ |
| Learning (hidden) | https://hemsingh81.github.io/theHemSingh/learning/ |

To serve at the shorter `https://hemsingh81.github.io/`, the repo would have to be renamed `hemsingh81.github.io`. A custom domain (e.g. `thehemsingh.com`) can be added later with a `CNAME` file.

## 6. Out of scope for v1 (candidates for later)
- Blog / articles with Markdown rendering
- Password-protecting `/learning` (GitHub Pages can't do real auth; would need a different host)
- Custom domain
- Analytics
- Contact form (needs a third-party form service)
