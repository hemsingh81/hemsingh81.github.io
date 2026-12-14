---
title: Chapter 16 · Deploying React and Next.js to Azure
track: React
date: 2026-12-01
summary: How Dhruv moved PulseStream Web off a preview hosting feature and stopped deploys from breaking open tabs, covering what Vite and Next.js builds produce, Static Web Apps, App Service, Container Apps and Front Door, version skew, runtime config, GitHub Actions with OIDC, slots and revisions, real-user monitoring and feature flags.
---

## In short

A React app isn't finished when the build passes. It's finished when real people on real phones load it, keep it open all afternoon, and survive your next deploy. In this chapter, Dhruv discovers PulseStream's checkout is running on a **preview** hosting feature, every deploy breaks tabs that are already open, environment variables are baked into the bundle (one of them a secret), and nobody knows how fast the app feels to real users. You'll learn what each build produces, which Azure service hosts what (**Static Web Apps** for the Vite SPA, **App Service** or **Container Apps** for Next.js, **Front Door** in front), how to build once and deploy many times, how to ship without breaking open tabs, and how to see what users actually experience.

## The crisis

**Year 4. Monday, 10:05.**

Dhruv's deploy of PulseStream Web fails. The log ends with one line: the app is larger than the **250 MB** maximum size for hybrid Next.js apps on Azure Static Web Apps.

Back in year 3, when PulseStream Web moved to Next.js ([Chapter 12](#react-server-components)), the team deployed it to Static Web Apps because PulseBoard already lived there. One workflow file, one click, done. Since then, the app has grown: image processing for creator banners, message bundles for three new languages, a PDF library for receipts.

Parth trims a dependency and gets under the limit by lunch. But Dhruv has now read the Microsoft Learn page from top to bottom, and the page title ends in **(Preview)**. The docs list features that aren't supported with hybrid Next.js: linked backends (the team wanted to link Sid's APIs), navigation fallback, and local emulation with the SWA CLI. There are no deployment slots to warm up and swap.

He posts in the platform channel: "Our checkout runs on a preview feature. After React2Shell, I want to own the Node runtime, patch it in minutes and swap with zero downtime. We can't do that here."

**Tuesday, 16:02.** PulseBoard, the creator dashboard, deploys a routine release.

**16:04.** Errors start arriving:

```
TypeError: Failed to fetch dynamically imported module:
https://board.pulsestream.example/assets/RevenuePage-8c1d2e7a.js
```

**16:30.** There have been 3,412 of them. Creators keep PulseBoard open all day. Their tabs still run the *morning's* JavaScript, which knows the *morning's* chunk names. The deploy replaced every file, so `RevenuePage-8c1d2e7a.js` is gone. Worse, the `navigationFallback` rule answers the missing file with `index.html` and a `200` status, so the browser gets HTML where it expected JavaScript.

Anushka's team is halfway through a Drop review when they click **Revenue** and get a white screen. Aarav forwards a screenshot with one word: "Again?"

**Wednesday, 09:30.** A security researcher sends a bug-bounty report. PulseBoard's main bundle contains a string that looks a lot like an API key, under the name `VITE_EXPORT_API_KEY`. Mihir had added it for the CSV-export feature, believing environment variables are secret. In a Vite app, anything prefixed `VITE_` is **copied into the JavaScript** at build time. It's as public as the logo.

**Wednesday, 15:10.** A hotfix build goes to production with `VITE_API_BASE_URL` taken from the wrong GitHub environment. For 18 minutes, PulseBoard production talks to the **staging** API, and creators see test data. Kriti is upset for a different reason: "My Playwright run tested the staging *build*. Production got a *different* build of the same commit. I tested a different binary than the one we shipped."

**Thursday, 14:00.** Anushka, on a call with Aarav: "PulseBoard is slow every afternoon. Like eight seconds to open Revenue."

Nikhil opens his dashboards. API p95 latency: 84 ms. Errors: zero. CPU: 30%. Everything is green.

"We monitor the kitchen," says Nikhil, "but nobody tastes the food." PulseStream has no **real-user monitoring (RUM)**. Nobody knows how long PulseBoard takes to load on a creator's phone over hotel Wi-Fi.

**Friday.** Nikhil writes four questions on the whiteboard:
1. Where should each app run, and why is checkout on a preview feature?
2. Why does deploying break the people who are already using the app?
3. Why is each build tied to one environment, and why is there a key in our JavaScript?
4. How do we know what users actually experience?

The week at a glance. Monday to Thursday each feed one of Nikhil's questions:

```mermaid
timeline
  title The deploy week
  Monday : Web deploy fails, over the 250 MB limit for hybrid Next.js : The hosting docs page says Preview
  Tuesday : 16.02 routine PulseBoard release : 3,412 chunk-load errors by 16.30
  Wednesday : 09.30 a bug bounty finds VITE_EXPORT_API_KEY in the bundle : 15.10 a hotfix built for the wrong environment talks to staging for 18 minutes
  Thursday : Revenue takes about eight seconds to open every afternoon : API dashboards are all green, and there is no RUM
  Friday : Nikhil writes four questions
```

> **Aha!** All four problems come from one mistake: treating a frontend deploy as "copy some files". A frontend deploy is a **distributed system**: thousands of browsers running different versions of your code, talking to servers and caches that change underneath them.

## How it works in plain English

### What a build actually produces

**In plain English:** a Vite build is a folder of files any web server can hand out. A Next.js build is a program that must keep running. Hosting is choosing where each kind lives.

Before you choose a host, look at what you're hosting.

**A Vite SPA** (PulseBoard) produces plain static files:

```text
dist/
  index.html       tiny; points at the hashed files;
                   must never be cached long
  assets/
    index-4f2a9c1e.js        entry chunk; name = hash
                             of the content
    RevenuePage-8c1d2e7a.js  a lazy-loaded route chunk
    index-b71c09d2.css
  config.json      written at deploy time
                   (runtime config, see below)
```

The hash in each filename changes whenever the file's content changes. That's what makes **immutable caching** possible: `RevenuePage-8c1d2e7a.js` will *always* contain exactly the same bytes, so a browser or CDN can keep it for a year. `index.html` has no hash. It's the one file that tells a browser which hashed files are current, so it must always be fresh.

**A Next.js app** (PulseStream Web) produces a **server**. With `output: "standalone"` in `next.config.ts`, the build traces exactly which files the server needs and copies them into a self-contained folder:

```text
.next/
  standalone/
    server.js      a minimal Node.js server:
                   run "node server.js"
    node_modules/  only the packages the server imports
    .next/         server bundles and manifests
  static/          hashed client assets:
                   copy to standalone/.next/static
public/            copy to standalone/public
```

Two folders aren't copied for you: `.next/static` and `public`. You copy them in your Dockerfile or deploy script. The Next.js docs say this is deliberate, so you can serve them from a CDN instead.

**The everyday analogy:** a Vite build is a **printed brochure**. Anyone can hand it out: a shelf, a post box, a CDN. A Next.js build is a **restaurant kitchen**. It needs staff (a Node.js process), power (CPU and memory), a health inspection (health checks) and a plan for busy nights (scaling).
Where the analogy breaks: a brochure's cover (`index.html`) is reprinted on every release, while readers halfway through still need the old inside pages. That's the whole version-skew story below.

**A real-life worked example: one changed line.** Mihir edits a label in `RevenuePage`. Its chunk gets a new hash; the entry chunk usually does too, because it contains the new chunk's file name; and `index.html` points at the new entry. Every other file keeps its name, so returning creators re-download two small files and reuse the rest from cache.

> **Boundary check:** hashing only helps if `index.html` is never cached for long. Standalone output only copies files the build can *trace*; a file read from a computed path at runtime is missed until you list it (Next.js has an `outputFileTracingIncludes` option; check its docs).

**Edge cases and exceptions:**

- **`public/` files have no hash.** A new `favicon.svg` keeps its old name, so give such files short cache lifetimes or rename them.
- **Native modules** (image processing, for one) must be built for the image's platform. Build inside the same base image you run, as the Dockerfile below does.

### The hosting menu on Azure

**In plain English:** Azure has several homes for a web app. The right one depends on one question first: does your app need a server running when a request arrives?

**The everyday analogy:** a market stall (static hosting: hand out what's printed), a leased restaurant with the landlord's kitchen (App Service) and your own fitted kitchen shipped in a container (Container Apps). Where the analogy breaks: with `output: "standalone"`, moving between the last two is days of work, not a refit.

| Option | Best for | What runs | PulseStream's use |
|---|---|---|---|
| **Azure Static Web Apps** | Static SPAs | Global static hosting, built-in auth, PR previews, linked backends | **PulseBoard** (Vite SPA) |
| **Static Web Apps, hybrid Next.js** | Small Next.js apps and demos | A managed Next.js backend, **in preview** | Retired for PulseStream Web |
| **App Service (Linux, Node)** | Next.js with a managed runtime | Your `server.js` on a managed Node runtime, with slots | The creator-onboarding microsite |
| **Azure Container Apps** | Next.js in containers | Your Docker image, with revisions and traffic splitting | **PulseStream Web** |
| **Blob static website + Front Door** | Static files with full cache control | Files in a storage container, served via Front Door | PulseBoard's **asset archive** |

```mermaid
flowchart TB
  Q1["Does the app need a server<br/>at request time?"] -->|"no: Vite SPA"| SWA["Static Web Apps"]
  Q1 -->|"yes: SSR, RSC, Server Actions"| Q2["Do you want containers<br/>and revisions?"]
  Q2 -->|"yes"| ACA["Container Apps"]
  Q2 -->|"no: a managed Node runtime"| APS["App Service<br/>Linux, Node"]
  SWA --> AFD["Azure Front Door"]
  ACA --> AFD
  APS --> AFD
```

And here's where PulseStream ends up:

```mermaid
flowchart LR
  U["Users"] --> AFD["Azure Front Door<br/>WAF, caching, routing"]
  subgraph Web["PulseStream Web"]
    ACA["Container Apps<br/>Next.js standalone"]
  end
  subgraph Board["PulseBoard"]
    SWA["Static Web Apps<br/>Vite SPA"]
    ARC["Blob static website<br/>asset archive"]
  end
  AFD -->|"www host"| ACA
  AFD -->|"board host"| SWA
  AFD -->|"board assets"| ARC
  ACA --> API["PulseStream APIs<br/>ASP.NET Core"]
  SWA -->|"linked backend"| API
  ACA -.-> KV["Key Vault"]
  ACA -.-> AC["App Configuration"]
  ACA -.-> AI["Application Insights"]
```

> **Boundary check:** the menu isn't exhaustive (AKS and Functions exist), and the best host is often the one your team can already operate at 03:00. Pick by runtime needs and operating skill, not by feature lists.

> **Mini-challenge:** Ishaan wants a public "Mega Drop countdown" page: no sign-in, content changes once a day, must survive a traffic spike. Which host?

<details><summary>Answer</summary>

Static: a static export (or a small Vite build) on Static Web Apps, or on a Blob static website, behind Front Door with the assets cached at the edge. No server is needed at request time, so App Service and Container Apps only add cost and moving parts. Hybrid Next.js on SWA would add a preview dependency for nothing.

</details>

### Static Web Apps for PulseBoard

**In plain English:** SWA hosts static files and adds sign-in, routing rules, headers and PR previews, all from one config file.

**The everyday analogy:** a hotel front desk working from one rulebook: who may go upstairs, where to send lost guests, which doors are staff-only. Where the analogy breaks: the rulebook is read top to bottom and the first matching rule wins, so a rule in the wrong place silently overrides every rule below it.

Static Web Apps (SWA) is built for exactly what PulseBoard is: a folder of static files plus a little platform glue. Everything is configured in one file, `staticwebapp.config.json`:

- **`navigationFallback`**: a client-side router needs every unknown path (`/drops/42/revenue`) to return `index.html` so React Router can take over. The **`exclude`** list matters as much as the rule: requests for missing `/assets/*` files must return a real **404**, not `index.html`. That was half of Tuesday's crisis.
- **`routes`**: per-path rules for headers, rewrites, redirects and **`allowedRoles`**. Rules are evaluated in order, and the first match wins.
- **`globalHeaders`**: security headers on every response, including the CSP from [Chapter 15](#react-security).
- **Built-in authentication**: SWA can sign users in with Microsoft Entra ID and keep the session in its own cookie. Your app reads `/.auth/me`, and a linked backend receives the user in the `x-ms-client-principal` header. **Watch out:** with the *preconfigured* providers, any user with a Microsoft account can sign in. Restrict access with roles, or register your own Entra app (custom authentication, Standard plan), which disables the preconfigured providers. For creators, PulseStream's accounts live in a **Microsoft Entra External ID** tenant (Entra's customer-identity offering); use the issuer URL its docs give you.
- **Preview environments per pull request**: every PR gets its own temporary URL with that PR's build. Kriti's Playwright tests run against it. Preview URLs are reachable by anyone who knows them unless you protect them; check the docs for password protection and per-plan quotas.
- **Linked backends** (Standard plan): requests to `/api/*` go to an App Service, Container Apps, API Management or Functions backend that you link. PulseBoard calls Sid's APIs as same-origin `/api/...` requests with SWA's session cookie, so **no token ever reaches JavaScript**. Lock the backend so only your static web app can reach it; check the linked-backend docs for how that works for each backend type.
- **`forwardingGateway`** (Standard plan): when Front Door sits in front, require the `X-Azure-FDID` header so nobody can bypass Front Door and its WAF by calling the SWA hostname directly.

Here's how a request for a path with no file behaves. On Tuesday the assets weren't on the exclude list, so a missing chunk took the `navigationFallback` branch and came back as `index.html`:

```mermaid
flowchart TB
  req["A request for a path<br/>on Static Web Apps"] --> file{"A file exists<br/>at that path?"}
  file -->|"yes"| serve["Serve it with<br/>globalHeaders"]
  file -->|"no"| ex{"Path matches the<br/>exclude list?"}
  ex -->|"yes, like a missing assets file"| nf["A real 404<br/>honest, and retry code can spot it"]
  ex -->|"no, like /drops/42/revenue"| idx["navigationFallback serves index.html<br/>React Router takes over"]
```

**A real-life worked example: three requests, after the fix.**

| Request | File? | Excluded? | Result |
|---|---|---|---|
| `/drops/42/revenue` | No | No | `index.html`; React Router renders Revenue |
| `/assets/RevenuePage-8c1d2e7a.js` (old) | No | Yes | A real 404, which the retry helper recognises |
| `/api/drops/42` | n/a | n/a | Linked backend, with the user in `x-ms-client-principal` |

> **Boundary check:** SWA is for static content plus glue. It runs no code of yours at request time, and several features (custom auth, linked backends, `forwardingGateway`) need the Standard plan.

**Edge cases and exceptions:**

- **The authenticated catch-all also covers `robots.txt` and `favicon.svg`**, so crawlers get a login redirect. For a private dashboard that's fine; for a public site, give those files anonymous routes.
- **A `401` override that redirects to `/login`** needs `/login` itself to be anonymous, or it loops. The config lists it before the catch-all for that reason.

### Next.js hybrid on Static Web Apps: the honest picture

**In plain English:** SWA can also run a Next.js server for you, but that feature is in preview with real limits.

**The everyday analogy:** a showroom demo car: lovely for a test drive, not what you put on the delivery round. Where the analogy breaks: preview features do graduate, so re-check the page rather than assuming it stays this way.

Microsoft Learn's page is titled "Deploy hybrid Next.js websites on Azure Static Web Apps (Preview)". At the time of writing (doc updated in January 2026), it says plainly:
- **It's in preview.**
- **The maximum app size is 250 MB.** The docs suggest `output: "standalone"` to shrink it, or static export if that's not enough.
- **Unsupported features include** linked APIs (Azure Functions, App Service, Container Apps, API Management), SWA CLI local emulation and deployment, and `navigationFallback`. ISR image caching isn't supported either.

It's genuinely handy for a small marketing site or a demo. For a revenue-critical app, you want a GA (generally available) service where you control the Node version, the instance count, health checks and zero-downtime swaps. Check the page again before you decide: preview features change.

> **Boundary check:** "preview" usually means no SLA and features that may change. Monday's 250 MB failure was the symptom; the real risk was running checkout where Dhruv couldn't pick the Node version or swap without downtime.

### App Service with standalone output

**In plain English:** App Service runs your Node.js server on machines Azure patches for you, with staging slots you can swap into production.

**The everyday analogy:** the leased restaurant from the hosting menu: the landlord services the ovens and the wiring; you bring the recipes.

**Azure App Service** on Linux with the Node runtime is the "managed kitchen". You hand it your built app, and it runs `node server.js` for you:

- **Startup command**: `node server.js`, set in the app's configuration.
- **`PORT`**: App Service tells your app which port to listen on through the `PORT` environment variable, and the standalone `server.js` reads it. Set `HOSTNAME=0.0.0.0` so the server listens on all interfaces.
- **Prebuilt deploys**: build in CI, zip the standalone folder (with `.next/static` and `public` copied in), and deploy the zip. Set `SCM_DO_BUILD_DURING_DEPLOYMENT=false` so App Service doesn't try to build again.
- **Health check**: point App Service's health check at `/api/health`. Unhealthy instances are taken out of the load balancer's rotation.
- **Deployment slots**: deploy to a `staging` slot, warm it up, test it, then **swap**. The swap is the release, and swapping back is the rollback. Mark environment-specific settings as **slot settings** ("sticky") so they stay with the slot instead of travelling with the code.

Where the analogy breaks: a kitchen swap is physical and obvious; a slot swap moves code *and* any non-sticky settings with it, silently, as the war story below shows.

**A real-life worked example: which settings travel?** For the onboarding microsite:

| Setting | Sticky? | Why |
|---|---|---|
| `PULSE_API_BASE_URL` | Yes | Staging must keep calling the staging API |
| Key Vault references for secrets | Yes | Each slot reads its own environment's secrets |
| `DEPLOYMENT_ID` | No | It belongs to the build, so it travels with the code |

```bash
# Package the standalone output (CI, after "npm run build")
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
(cd .next/standalone && zip -qr ../../web.zip .)

# Deploy to the staging slot, then swap it into production
az webapp deploy --resource-group rg-onboarding --name app-onboarding-web \
  --slot staging --src-path web.zip --type zip
az webapp config set --resource-group rg-onboarding --name app-onboarding-web \
  --slot staging --startup-file "node server.js"
az webapp deployment slot swap --resource-group rg-onboarding --name app-onboarding-web \
  --slot staging --target-slot production
```

> **Boundary check:** a swap moves everyone at once. App Service can route a percentage of production traffic to a slot, pinned per browser by a cookie, but it's coarser than Container Apps revisions; check the docs before relying on it for canaries.

**Edge cases and exceptions:**

- **Warm-up before swap.** App Service pings the slot before swapping; a custom warm-up path setting (`WEBSITE_SWAP_WARMUP_PING_PATH`, check the docs) lets you point it at `/api/health`.
- **A build on the server.** Forgetting `SCM_DO_BUILD_DURING_DEPLOYMENT=false` makes App Service run `npm install` against your prebuilt zip, slowly, and sometimes differently.

### Container Apps: the container route

**In plain English:** Container Apps runs your image, keeps each deploy as a numbered revision and lets you split traffic between revisions.

**The everyday analogy:** a shipping container: the same sealed box rides the ship, the train and the lorry, so what you inspected at the port is what arrives. Where the analogy breaks: the box is identical everywhere, but its environment variables and secrets are attached per revision, so "same image" isn't quite "same behaviour".

**Azure Container Apps (ACA)** runs your Docker image on a managed platform. PulseStream Web lives here because Dhruv wants three things:

- **One immutable artifact.** The image that Kriti tests is byte-for-byte the image that serves production.
- **Revisions.** Every deploy creates a new **revision** (an immutable snapshot of image plus configuration). In **multiple-revision mode**, several revisions run side by side, and you choose how traffic is split: 90% to the stable revision and 10% to the new one, for example. Rolling back means moving the weight back. You can also attach a **label** to a revision to get a stable URL for testing it before it receives any real traffic.
- **Scale rules.** Scale on HTTP concurrency (say, 50 concurrent requests per replica), with a minimum number of replicas so there's no cold start for the first viewer after a quiet night.

A **multi-stage Dockerfile** keeps the final image small: one stage installs dependencies, one builds, and the last stage copies only the standalone output into a slim Node.js image that runs as a non-root user. You'll see it in the production code.

**A real-life worked example: one canary** (illustrative numbers). Revision `r4e1d9c0` starts at 0%, gets the `candidate` label, passes `/api/health` and the Playwright smoke suite, then takes 10% of traffic. After 30 minutes its error rate matches the stable revision and INP p75 is unchanged, so the second approval promotes it to 100%. Had errors doubled, the rollback was the same command with the old revision at 100%.

> **Boundary check:** traffic splitting sends *requests*, not users, to revisions, so one viewer can hit both versions in a session. That's version skew by design, handled by `deploymentId` and kept assets (below). Containers also make you own the image: base-image patches are your job.

**Edge cases and exceptions:**

- **Re-running the workflow for the same commit** reuses the revision suffix `r<sha>`, and Container Apps rejects a duplicate. Add the run attempt to the suffix, or skip creation if the revision exists.
- **Minimum replicas of zero** saves money and gives the first viewer after a quiet night a cold start. Production keeps at least two.

### Blob static website plus Front Door

**In plain English:** a storage account can serve files directly. PulseStream uses one as a long-term shelf for old JavaScript files.

**The everyday analogy:** a library keeping last month's editions on a back shelf so readers halfway through can finish. Where the analogy breaks: a library knows who borrowed what; the archive keeps everything for 30 days because it can't know which tabs are still open.

Azure Storage can serve a container as a **static website**. On its own, it's bare: no auth, no PR previews, no routing rules. Behind Front Door, it becomes very useful for one job in particular: an **asset archive** that never deletes old files on deploy. A **lifecycle management** rule deletes them after N days instead. PulseStream uses exactly that for PulseBoard's `/assets/*`, as you'll see in the version-skew section.

**A real-life worked example: Tuesday, replayed.** At 16:02 the workflow uploads the new release's assets to the archive *before* the new `index.html` goes live. At 16:04 a morning tab asks for `RevenuePage-8c1d2e7a.js`; Front Door routes `/assets/*` to the archive, which still has it: `200`, and the creator never notices.

> **Boundary check:** the archive only holds what was uploaded, so the first release after setting it up has no history behind it. And a static website endpoint is public: put nothing there that isn't already in a public bundle.

### Azure Front Door in front of everything

**In plain English:** Front Door is the single public front of both apps: it terminates TLS, caches what's safe to share, filters attacks and sends each path to the right origin. Since May 2026 it uses unicast routing: DNS steers each user to a nearby point of presence.

**The everyday analogy:** a building's reception: a guard (the WAF), a cloakroom (the cache) and signs to each floor (routing). The cloakroom hands back identical coats freely but must never hand out someone's personal bag. Where the analogy breaks: a cloakroom attendant can see whose bag it is; a cache can't, unless headers tell it.

**Azure Front Door** (Standard or Premium) is the global entry point: TLS, caching at the edge, compression, a **web application firewall (WAF)** and path-based routing to different origins. Gauri owns it. For the networking fundamentals see [Networking](#sd-networking), and for how Front Door fits with API Management and the BFF see [Gateways and BFF](#services-gateways).

The tiers, briefly:
- **Standard**: custom WAF rules.
- **Premium**: adds Microsoft-managed WAF rule sets, bot protection and **Private Link** to origins.
- **Front Door (classic)** retires on **31 March 2027**. If anything still uses it, migrating is a deadline, not a nice-to-have.

The caching rules that matter for React apps:

| Path | `Cache-Control` | Why |
|---|---|---|
| `/assets/*` (Vite), `/_next/static/*` (Next.js) | `public, max-age=31536000, immutable` | Content-hashed: the name changes when the bytes change |
| `index.html`, SPA routes | `no-cache` (revalidate every time) | It's the pointer to the current release |
| `/config.json`, `/version.json` | `no-store` | Must reflect the current deployment immediately |
| Dynamic Next.js pages | Next.js sends `private, no-cache, no-store, max-age=0, must-revalidate` | User-specific HTML must never be shared |
| `/api/*`, `/api/bff/*` | `private, no-store` | Personal data |

Next.js sets the immutable header on its hashed assets itself, and the docs say it can't be overridden. In Front Door, **enable caching only on the asset routes**. Leave it off for HTML and APIs, even if they "look" static. Turn on **compression** for JavaScript, CSS, SVG and JSON.

**A real-life worked example: one PulseBoard load, after the fix.** The browser asks for `index.html`: not cached at the edge, revalidated at the origin, a few hundred bytes. It then needs roughly 41 hashed assets: a returning creator's browser already holds them as `immutable`, so it sends no requests at all for them. Before the fix, those 41 were conditional requests, each a round trip on hotel Wi-Fi.

> **Boundary check:** Front Door caches what its route and the origin's headers allow; it doesn't know which HTML is personal. Purging is per path and isn't instant, so a mistake in a caching rule can outlive its revert. The WAF also blocks legitimate traffic until tuned (the gift-message war story).

**Edge cases and exceptions:**

- **Query strings and the cache key.** Next.js adds `?dpl=` to asset URLs when `deploymentId` is set. Decide whether the route caches per query string, or two releases may share one entry.
- **Direct-to-origin traffic** skips the WAF entirely. Lock origins to Front Door (`X-Azure-FDID` on SWA, access restrictions or Private Link elsewhere).

> **Mini-challenge:** Under load during a Mega Drop, someone proposes enabling caching on `/*` in Front Door "for an hour, to protect the origin". What's the worst that can happen?

<details><summary>Answer</summary>

Personalised HTML gets cached and served to strangers: one creator's revenue page or account details shown to another, exactly the war story at the end of this chapter. Cache hashed assets only, scale the origin, and if you must cache HTML, cache only pages that are genuinely public and marked so by the origin.

</details>

> **Watch out!** Thursday's "slow every afternoon" turned out to be partly caching. A too-broad SWA route had put `Cache-Control: no-cache` on `/*`, *including* hashed assets. Every PulseBoard load sent 41 conditional requests to revalidate files that could never change. On a fast office connection that cost 200 ms. On a busy afternoon mobile network it cost seconds. Real-user monitoring found it in a day.

### Next.js caching when you run more than one instance

**In plain English:** each Next.js server keeps its own cache. Run three servers and you have three caches that can disagree.

**The everyday analogy:** three branch libraries, each with its own noticeboard. Pin an update in one branch and the other two still show last week's notice. Where the analogy breaks: library visitors stick to one branch; your viewers are spread across replicas request by request.

By default, Next.js keeps its server cache (ISR pages, cached data) **in memory and on the local disk of each instance**. That's fine for one instance. With three Container Apps replicas, each replica has its own copy. A `revalidateTag` call that lands on replica 1 doesn't clear replica 2's copy, so viewers see different versions of a creator profile depending on which replica serves them.

The Next.js self-hosting guide covers the fix: configure a **custom cache handler** that stores entries somewhere all instances can reach (such as Redis), disable the default in-memory cache, bound the store's size, serialise entries correctly, and keep a shared tag index so invalidation reaches every instance. For `"use cache"` (Cache Components), there's a separate `cacheHandlers` option. These APIs are evolving, so read the guide for your version before you build one.

Two more multi-instance settings from the same guide:
- **`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`**: Next.js encrypts Server Action closure variables with a per-build key. If different builds serve the same users at the same time (during a canary), set one stable key so an action encrypted by one build can be decrypted by another. Treat the key as a secret: never pass it as a Docker `ARG`, which is visible in image history.
- **`deploymentId`**: enables version-skew protection (next section).

For PulseStream's public pages, Gauri's view is simple: "Let Front Door cache what's public and hashed, keep HTML dynamic, and don't make Next.js instances agree with each other unless you have to."

**A real-life worked example: Anushka edits her bio.** The Server Action runs on replica 1 and calls `revalidateTag` for her profile. A viewer refreshes three times and lands on replicas 1, 2 and 3 in turn: new bio, old bio, old bio, until replicas 2 and 3 hit their own revalidation time. With a shared cache handler, all three read one entry and one tag index, so every refresh shows the new bio.

> **Boundary check:** a shared cache adds a network hop and a dependency: if Redis is slow, every cached read is slow. Only build one where replicas genuinely must agree.

**Edge cases and exceptions:**

- **Scale-out adds an empty replica.** Its first requests miss the cache and hit the APIs; minimum replicas and a warm-up path soften the spike.
- **`Map`-based state** (rate limits, sessions) has the same problem as the cache; move it to a shared store.

### Chunk-load errors and version skew

**In plain English:** open tabs keep running yesterday's code after you deploy today's. Everything that tab asks for must still make sense.

**The everyday analogy:** a restaurant reprints its menu mid-service. Diners holding the old menu order dish 14, which no longer exists. Where the analogy breaks: a waiter can explain and suggest dish 15; a browser just shows a white screen.

**Version skew** means a browser runs code from release N while the server has moved on to release N+1. Here's Tuesday's crisis, step by step:

```mermaid
sequenceDiagram
  participant T as Tab opened this morning
  participant S as Static Web Apps
  Note over T,S: the afternoon release replaces every file
  T->>S: GET /assets/RevenuePage-8c1d2e7a.js
  S-->>T: 200 with index.html, because of navigationFallback
  T->>T: the module import fails, wrong MIME type
  T->>T: the lazy route throws and the screen goes white
```

The defences, from cheapest to most complete:

1. **Return a real 404 for missing assets.** Exclude `/assets/*` from `navigationFallback`. The error becomes honest, and the next defences can recognise it.
2. **Keep previous assets.** Hashed files never collide, so keep old ones around for days. PulseStream uploads each release's `assets/` to a Blob static website with a 30-day lifecycle rule, and Front Door routes `/assets/*` there. An old tab's chunk request still succeeds after the deploy.
3. **Retry, then reload once.** Wrap `lazy()` imports: on a chunk-load error, retry once, then reload the page *once* (a flag in `sessionStorage` prevents a reload loop). The reload fetches the new `index.html` and the new chunk names. Vite also emits a **`vite:preloadError`** event on `window` when a dynamic import fails; you can listen for it and reload. Vite's docs note that some browsers cache a failed module import, so a plain retry may fail again, and that's why reload is the backstop.
4. **Tell users about new versions.** Poll `/version.json` every few minutes. When it changes, show a quiet "A new version of PulseBoard is available. Refresh" toast. Long-lived dashboards benefit most.

**Next.js has skew protection built in, if you configure it.** According to the self-hosting guide, when you set **`deploymentId`**, static asset URLs carry a `?dpl=` parameter, client navigations send an `x-deployment-id` header, and when the server sees a mismatch, Next.js does a **hard navigation** (a full page load) instead of a client-side navigation. Component state is lost on that reload, so keep important state in the URL ([Chapter 9](#react-routing)). The same guide notes that keeping immutable assets available across deployments removes most asset skew on its own. Check the guide for your version's details.

> **Aha!** During a canary, version skew isn't an accident. It's the plan: two versions serve traffic at the same time. Everything above (kept assets, `deploymentId`, retry-and-reload) is what makes canaries safe for frontends.

**A real-life worked example: one old tab, all four defences.** A creator's tab from 09:00 clicks Revenue at 16:10:

| Defence in place | What happens |
|---|---|
| None (Tuesday) | `index.html` comes back as "JavaScript"; white screen |
| Real 404 only | An honest error, still a broken screen |
| Plus kept assets | The old chunk loads from the archive; nobody notices |
| Plus retry and reload, for an asset older than 30 days | One retry fails, the page reloads once, the new release loads |
| Plus the version toast | The creator refreshes at a moment they choose |

> **Boundary check:** kept assets fix *file* skew, not *contract* skew. The morning's JavaScript still calls the API the morning way, so APIs must stay backward-compatible for at least as long as the asset retention window.

**Edge cases and exceptions:**

- **The reload loses unsaved work.** A creator halfway through a Drop form loses it; keep drafts in storage or the URL, and prefer the toast for long-lived pages.
- **A service worker** that caches `index.html` keeps serving the old release after every deploy. If you add one, version it and handle updates deliberately.

> **Mini-challenge:** A creator leaves a PulseBoard tab open on holiday for 35 days. The archive keeps assets for 30. They come back and click Audience. Trace what happens.

<details><summary>Answer</summary>

The Audience chunk has been deleted from the archive, so the request gets a real 404. `lazyWithRetry` sees a chunk-load error, retries once after 400 ms, fails again, and calls `reloadOnce()`. The page reloads, fetches the current `index.html` and loads the current Audience chunk. If it reloaded within the last minute already, the error boundary shows a Refresh button instead of looping.

</details>

### Runtime config: build once, deploy many

**In plain English:** build the app once, and tell it which environment it's in when it starts, not when it's compiled.

**The everyday analogy:** a touring theatre show: the same set travels to every city, and each venue prints its own programme insert with the local details. Where the analogy breaks: the insert is public, like the set, so it can carry addresses but never keys.

Here's the trap behind Wednesday's crises. In Vite, `import.meta.env.VITE_API_BASE_URL` isn't read at runtime. At build time, Vite **replaces it with the literal string**. So:
- Every environment needs its own build, which means the bytes you tested aren't the bytes you shipped.
- Anything in a `VITE_` variable is **public**: it's in the JavaScript file, readable by anyone with DevTools.

The same is true of Next.js `NEXT_PUBLIC_` variables: the Next.js docs say they're inlined into the JavaScript bundle during `next build`. **`VITE_` and `NEXT_PUBLIC_` variables are public by definition.** Never put a secret in one.

The fix is **runtime configuration**: one build artifact, configured per environment *at deploy time or run time*.

```mermaid
flowchart LR
  B["CI build<br/>one artifact"] --> P["PR preview<br/>config.json for preview"]
  B --> S["Staging<br/>config.json for staging"]
  S -->|"same bytes, tested by Playwright"| PR["Production<br/>config.json for production"]
  PR -.-> KV["Key Vault<br/>server secrets only"]
```

Ways to do it:

| Approach | How | Good for |
|---|---|---|
| **`config.json` written at deploy** | The deploy job writes `dist/config.json` before upload; the app fetches it before first render | Static SPAs on SWA or Blob (PulseBoard) |
| **Config endpoint** | The app fetches `/api/config` from its backend | SPAs with a backend that knows the environment |
| **Server-injected** | The server renders a JSON `<script type="application/json">` block into the HTML | Server-rendered apps (needs care with CSP and escaping) |
| **Server reads env at request time** | Server Components read `process.env` and pass values as props | Next.js: one image promoted through every environment |

For Next.js, the self-hosting guide shows that reading `process.env` during *dynamic* rendering evaluates the variable at runtime, which "allows you to use a singular Docker image that can be promoted through multiple environments". So PulseStream Web drops `NEXT_PUBLIC_` variables for anything that differs per environment, and passes values from Server Components instead.

**Secrets stay on servers.** API keys, client secrets and connection strings live in **Key Vault**. App Service exposes them through **Key Vault references** in app settings (`@Microsoft.KeyVault(SecretUri=...)`), and Container Apps through secrets that reference Key Vault via a managed identity. The CSV-export key moved behind Sid's API, and the bundle got a lint rule: no `import.meta.env` access except through the config module.

> **Watch out!** The Application Insights connection string ends up in the browser by design: the browser has to know where to send telemetry. Treat it as public. It lets someone send junk telemetry, not read your data. Real secrets never go near the browser.

> **Try this yourself:** Run `npx vite build`, then search the output: `grep -r "VITE_" dist/assets` won't find the variable *names*, because Vite replaces them. Search for a *value* you know instead. Every value you find, the whole internet can find too.

**A real-life worked example: commit `a1b2c3d` on its way to production.** One build produces `index-4f2a9c1e.js`. The preview job writes a preview `config.json` beside it; staging writes a staging one; production writes `{ "environment": "production", "apiBaseUrl": "/api", ... }`. Kriti's Playwright run and production both execute the same `index-4f2a9c1e.js`. Wednesday's 15:10 incident can't happen: there's no build that knows about an environment.

> **Boundary check:** `config.json` costs one request before first render, on every load (it's `no-store`). And it's exactly as public as the bundle: moving a key from `VITE_` into `config.json` hides nothing.

**Edge cases and exceptions:**

- **`config.json` fails to load or doesn't validate.** The bootstrap shows the crash screen rather than running against a guessed API; that's deliberate.
- **Build-time values are still right for some things**: values identical in every environment, or flags you want dead-code-eliminated. Keep them, and lint everything else through the config module.

### CI/CD with GitHub Actions and OIDC

**In plain English:** instead of storing a password for Azure in GitHub, the workflow proves who it is with a short-lived token that GitHub signs, and Azure trusts only that exact repository and environment.

**The everyday analogy:** a day visitor badge printed at reception for one named visitor and one floor, instead of a copied master key in someone's drawer. Where the analogy breaks: the badge is only as narrow as the rule you wrote; trust "any branch" and every branch gets a badge.

The old way to let a pipeline deploy to Azure was a **service principal secret** (or a publish profile) stored in GitHub. Secrets leak, expire at bad moments, and get copied into places nobody remembers.

The modern way is **OpenID Connect (OIDC) federation**:
1. In Entra ID, you create an app registration (or a user-assigned managed identity) with a **federated credential** that trusts tokens from GitHub for *this repository* and *this environment*.
2. The workflow asks GitHub for a short-lived OIDC token (`permissions: id-token: write`).
3. `azure/login` exchanges it for an Azure access token. There's no stored secret to steal.

Give each identity the **least privilege** it needs: "deploy to this Container App" is better than "Contributor on the subscription".

**A real-life worked example: who gets a token.** PulseBoard's production identity has one federated credential whose subject is the repository plus `environment:production` (the exact format is in the OIDC docs). The `production` job asks for a token and gets one. A pull-request job, running without that environment, asks too and is refused: its token's subject doesn't match. A leaked workflow log contains nothing reusable.

> **Boundary check:** OIDC removes stored secrets, not excess permission; an over-privileged identity is still dangerous for the minutes its token lives. And the SWA deployment token in this chapter's workflow is still a stored secret.

**Edge cases and exceptions:**

- **Subject formats differ** for environments, branches, tags and pull requests. A credential written for `ref:refs/heads/main` won't match a job that also declares an environment; test each one.
- **Third-party actions run with your token.** Pin them to commit SHAs, as the workflow comments say.

```mermaid
flowchart LR
  subgraph CI["GitHub Actions"]
    L["Lint, typecheck,<br/>unit tests"] --> BLD["Build once"]
    BLD --> PRV["PR preview<br/>Static Web Apps"]
    PRV --> E2E["Playwright<br/>against the preview"]
  end
  E2E --> APR["Approval<br/>production environment"]
  APR --> PROD["Production<br/>Static Web Apps"]
  ID["Entra ID<br/>federated credential"] -.->|"short-lived token"| PROD
```

**GitHub environments** (`staging`, `production`) carry their own variables and secrets, **required reviewers** (a human approval before production) and branch restrictions (only `main` deploys to production). The Static Web Apps deploy action authenticates with a **deployment token**, stored as an environment secret; check Microsoft Learn for the newer GitHub-based deployment authorization option.

**Azure DevOps alternative.** Azure Pipelines does the same with **workload identity federation** service connections (OIDC, no secrets), **environments** with approvals and checks, and multi-stage YAML pipelines. Choose whichever your organisation already runs. The principles (build once, OIDC, approvals, promote the same artifact) are identical.

### Zero-downtime: slots and revisions

**In plain English:** a deploy shouldn't interrupt anyone, and a rollback should be one quick, rehearsed step.

**The everyday analogy:** changing a train's locomotive at a station while passengers stay in their seats. Where the analogy breaks: on a canary, half the train briefly runs on the old engine and half on the new.

[Zero-downtime deployments](#services-deployments) covers the strategies in depth. For frontends:

| Platform | Mechanism | Release | Rollback |
|---|---|---|---|
| Static Web Apps | Atomic content swap, PR previews | Deploy to production | Redeploy the previous artifact |
| App Service | Deployment slots | Swap staging into production | Swap back |
| Container Apps | Revisions with traffic weights | Shift weight 0 → 10 → 100% | Shift the weight back to the old revision |

Frontend-specific rules:
- **Warm up before traffic.** A cold Next.js instance compiles nothing at runtime, but it still fills caches and opens connections. Slots warm up during the swap; revisions should pass readiness probes first.
- **Assets must outlive the release.** During a canary, both versions' assets must be available (see version skew).
- **Server Actions across versions.** An old page may call an action ID the new build doesn't know. `deploymentId` triggers a hard reload; a stable encryption key helps closures decrypt across builds.

**A real-life worked example: three rollbacks timed** (illustrative). Container Apps: shift the weight back, under a minute. App Service: swap back, a minute or two. Static Web Apps: redeploy the previous artifact, a few minutes, which is why PulseBoard keeps the last 30 days of build artifacts.

> **Boundary check:** the frontend can only roll back cleanly if the API and database still accept the old version's requests. Schema changes need the expand-then-contract pattern, or "rollback" breaks the data instead.

### Observability: real-user monitoring with Application Insights

**In plain English:** RUM measures what real users experience in their browsers, which server dashboards can't see.

**The everyday analogy:** server metrics tell you how fast the kitchen cooks. **Real-user monitoring** tells you how the meal arrived at the table: on Savita's budget phone, over patchy mobile data, at 4 pm.

The **Application Insights JavaScript SDK** runs in the browser and collects page views, `fetch`/XHR dependencies, exceptions and custom events and metrics. Microsoft's React plugin adds React-specific helpers: an error boundary that reports exceptions, a context provider and hooks like `useTrackEvent`. The packages documented on Microsoft Learn at the time of writing are `@microsoft/applicationinsights-web` and `@microsoft/applicationinsights-react-js`; check the current package names and versions before you install.

Three things turn telemetry into answers:

1. **Correlate browser and API.** In W3C mode, the SDK adds a `traceparent` header to outgoing requests, so a slow browser request links to the server spans that served it, end to end in one transaction view. Cross-origin requests need `enableCorsCorrelation` and an allow-list of domains, and your API's CORS policy must allow those headers. Same-origin calls (like PulseBoard's `/api/*`) need nothing extra.
2. **Send Core Web Vitals.** The SDK's page-view timings predate Core Web Vitals. Use the small `web-vitals` library to measure **LCP** (largest contentful paint), **INP** (interaction to next paint) and **CLS** (cumulative layout shift) the way Chrome does, and send them as metrics with the page and release attached. In Next.js, `useReportWebVitals` from `next/web-vitals` gives you the same numbers.
3. **Tag everything with the release.** A cloud role name (`pulseboard-web`) and the release version on every item let you compare "before and after the deploy" in one query.

```mermaid
flowchart LR
  Browser["Browser"] -->|"traceparent header"| AFD["Azure Front Door"]
  AFD --> ACA["Container Apps<br/>Next.js BFF"]
  ACA -->|"traceparent"| API["PulseStream APIs<br/>ASP.NET Core"]
  Browser -.->|"page views, Web Vitals, errors"| AI["Application Insights"]
  ACA -.->|"OpenTelemetry"| AI
  API -.->|"OpenTelemetry"| AI
```

On the server side, Next.js runs startup code from an `instrumentation.ts` file, which is where you register OpenTelemetry. Microsoft's **Azure Monitor OpenTelemetry Distro** for Node.js sends those traces to Application Insights (check the current package name and setup). For the full observability picture, see [Observability](#services-observability).

**Privacy and cost.** Browser telemetry is personal data in many jurisdictions. Disable SDK cookies until the user consents if your privacy rules require it, never log tokens or form contents, and **sample** (say, 25% of sessions in production) so the bill tracks what you actually need.

When RUM went live on PulseBoard, the first week's numbers told the whole Thursday story: LCP p75 was 1.9 s on desktop and 6.8 s on mobile, and 41 asset requests per load were revalidating with `304 Not Modified`. Fixing the cache headers brought mobile p75 under 2.5 s.

Where the analogy breaks: diners complain; most slow users just leave, which is why you measure instead of waiting for feedback.

> **Boundary check:** RUM sees only users whose browsers load the SDK and consent. Content blockers often block the telemetry endpoint, and sampling drops sessions by design. Treat RUM as a large sample, not a census.

**Edge cases and exceptions:**

- **LCP is measured on full page loads.** In an SPA, route changes after the first load don't produce a new LCP; track route timings with custom metrics, and rely on INP, which covers the whole visit.
- **Averages hide phones.** The mobile p75 of 6.8 s sat beside a desktop p75 of 1.9 s; always split by device class before deciding anything.

### Feature flags with Azure App Configuration

**Deploy isn't release** (see [Zero-downtime deployments](#services-deployments)). Feature flags let PulseStream deploy the new Revenue chart dark and release it to 5% of creators, then to Anushka's team, then to everyone. And it can be switched off in seconds without a deploy, like the bio kill switch from [Chapter 15](#react-security).

**In plain English:** a feature flag lets you ship code switched off, then turn it on for some users, then all, without another deploy.

**The everyday analogy:** a theatre lighting board: every scene is wired before opening night, and the operator brings each one up on cue, or dims it to 5%. Where the analogy breaks: lights don't leave wiring behind; stale flags do, so each one gets a removal date.

**Azure App Configuration** stores feature flags with targeting rules (percentages, users, groups) and time windows. The question for a frontend is *where to evaluate them*:

- **Don't ship the raw flag definitions to the browser.** Targeting rules reveal unreleased features, internal group names and sometimes lists of user IDs.
- **Evaluate on the server or in a BFF endpoint**, and send the browser only the results: `{ "newRevenueChart": true }`. PulseStream Web evaluates flags in Server Components. PulseBoard asks `/api/flags` (Sid's API evaluates them with the .NET feature-management library).

Where the rules live, and where they're evaluated, for both apps:

```mermaid
flowchart LR
  ac["Azure App Configuration<br/>flags and targeting rules"]
  subgraph SRV["Evaluated on a server"]
    sc["PulseStream Web<br/>Server Components"]
    api["Sid's API<br/>.NET feature management"]
  end
  subgraph BR["Browsers get results only"]
    w["PulseStream Web page<br/>newRevenueChart true"]
    pb["PulseBoard<br/>calls /api/flags"]
  end
  ac --> sc
  ac --> api
  sc -->|"rendered with the result"| w
  api -->|"JSON results"| pb
```

A shape-only sketch of the Next.js side; the package names and APIs below match Microsoft's JavaScript feature-management libraries at the time of writing, so check the current docs:

```ts
// lib/flags.ts  (shape only: check the App Configuration JavaScript provider and feature-management docs)
import "server-only";
import { load } from "@azure/app-configuration-provider";
import { DefaultAzureCredential } from "@azure/identity";
import { ConfigurationMapFeatureFlagProvider, FeatureManager } from "@microsoft/feature-management";

let manager: Promise<FeatureManager> | null = null;

function getManager(): Promise<FeatureManager> {
  manager ??= load(process.env.APP_CONFIG_ENDPOINT ?? "", new DefaultAzureCredential(), {
    featureFlagOptions: { enabled: true, refresh: { enabled: true } },
  }).then((settings) => new FeatureManager(new ConfigurationMapFeatureFlagProvider(settings)));
  return manager;
}

export async function isEnabled(flag: string, userId: string, groups: string[] = []): Promise<boolean> {
  const features = await getManager();
  return features.isEnabled(flag, { userId, groups });
}
```

**A real-life worked example: the new Revenue chart.** Week 1: 5% of creators, chosen by stable user-ID targeting so each creator sees the same chart on every visit. Week 2: plus Anushka's team as a named group. Week 3: everyone. On day 4 a rounding bug appears for euro creators; the flag goes to 0% in seconds, the fix ships, and the rollout resumes.

> **Boundary check:** flags evaluated on the server make that response user-specific, so it must never be cached at the edge. And every flag doubles a code path: remove it once the rollout is done.

**Edge cases and exceptions:**

- **App Configuration is unreachable.** Decide the default (usually "off") and make the provider fall back to it, rather than failing the page.
- **Refresh lag.** Providers refresh on an interval, so a kill switch takes effect within that interval, not instantly. Know the number before you need it.

### Cost thinking (without prices)

**In plain English:** you won't find prices here; you'll find what makes the bill grow.

**The everyday analogy:** household bills: standing charges you pay whether you use anything (always-on replicas) and metered usage (data transfer, telemetry). Where the analogy breaks: your meter readings are configurable, and a sampling setting can halve one bill overnight.

Prices change and depend on your agreement, so this chapter doesn't quote any. Instead, know what **drives** cost:
- **Always-on compute**: App Service plan size and instance count; Container Apps minimum replicas. A minimum of 2 replicas buys resilience and no cold starts, and it costs money every hour.
- **Static hosting plan**: SWA Free vs Standard. Custom auth, linked backends, `forwardingGateway` and networking features need Standard.
- **Front Door**: tier (Premium for managed WAF rules and Private Link), requests and data transfer. Good caching cuts origin load *and* cost.
- **Telemetry ingestion**: Application Insights bills by data volume. Sampling and dropping noisy telemetry matter more than any other setting.
- **Environments**: PR previews, staging slots and canary revisions are cheap insurance until there are 40 forgotten ones. Clean them up automatically.
- **CI minutes**: Playwright suites across browsers add up. Shard them, and run the full matrix only on `main`.

Ask "what does this cost per month at our traffic?" in the design review, then check with the Azure pricing calculator.

> **Boundary check:** the cheapest configuration is rarely the right one: minimum replicas of zero save money and cost the first viewer a cold start. Make each saving a decision with its trade-off written down.

## Trade-offs and anti-patterns

### Hosting options

| | Static Web Apps (SPA) | SWA hybrid Next.js | App Service (Linux, Node) | Container Apps | Blob static website + Front Door |
|---|---|---|---|---|---|
| **Why** | Purpose-built for static apps | One-click Next.js | Managed Node runtime | Containers, revisions, traffic split | Full control of static files and retention |
| **When to use** | Vite SPAs, docs sites | Prototypes, small sites | Next.js when the team prefers PaaS over containers | Next.js at scale, canaries, multiple services | Asset archives, simple public sites |
| **When NOT to use** | You need SSR | Revenue-critical apps, apps near 250 MB, apps needing linked APIs | You need per-revision traffic splitting | A tiny static site (overkill) | You need auth, PR previews or routing rules |
| **Pros** | Auth, previews, headers, linked backends, simple | Little setup | Slots, health checks, Key Vault references, familiar | Immutable images, revisions, labels, scale rules | Cheap, simple, lifecycle rules |
| **Cons** | Static only; some features need Standard | **Preview**, size limit, unsupported features | Slot swaps are all-or-nothing; zip deploys need care | You own the Dockerfile and image hygiene | No app features; Front Door required for a good setup |

### Runtime config approaches

| | Build-time env (`VITE_`, `NEXT_PUBLIC_`) | `config.json` at deploy | Config endpoint | Server reads env at request time |
|---|---|---|---|---|
| **Pros** | Zero runtime cost; dead-code elimination for flags | Build once; simple | Can vary per user or tenant | One image everywhere; no extra request |
| **Cons** | One build per environment; values are public | One extra request before render | Needs a backend | Only for server-rendered code |
| **Use for** | Values identical in every environment | SPAs on static hosts | SPAs with a BFF | Next.js Server Components |

### Version-skew defences

| | Real 404 for assets | Keep old assets | Retry + reload once | New-version toast | Next.js `deploymentId` |
|---|---|---|---|---|---|
| **Cost** | One config line | Storage + a Front Door route | A small helper | A polling hook | One config line |
| **Fixes** | Misleading HTML-for-JS errors | Most chunk-load errors | The rest, at the price of one reload | Long-lived tabs drifting | Asset, action and navigation skew |

### Common mistakes

- **Secrets in `VITE_` or `NEXT_PUBLIC_` variables.**
- **Building per environment**, so the tested artifact isn't the shipped one.
- **`navigationFallback` without `exclude`**, which turns missing JavaScript into HTML.
- **Deleting old assets on deploy** while tabs are open.
- **Caching HTML** at the edge, or caching `/api/*` because "the response looks static".
- **One `Cache-Control` rule for everything**, either too long (stale `index.html`) or too short (revalidating immutable files).
- **Running checkout on a preview feature** without knowing it's in preview.
- **Long-lived service principal secrets** in CI instead of OIDC.
- **Slot settings that aren't sticky**, so a swap carries staging's API URL into production.
- **`Map`-based caches, sessions or rate limits** in a multi-instance Next.js app.
- **No RUM**, so "it's fast on my machine" is the only performance data.
- **Shipping raw feature-flag definitions** to the browser.

> **Legacy vs modern:** Create React App used `REACT_APP_` variables (baked in at build time, exactly like `VITE_`) and served `build/` with `serve -s`. CRA is deprecated (February 2025); Vite is the usual replacement ([Chapter 17](#react-architecture) covers the migration). Next.js `next export` became `output: "export"`, and `middleware.ts` became `proxy.ts` in Next.js 16. On Azure, publish profiles and stored service principal secrets have given way to OIDC federation, and Front Door (classic) retires on 31 March 2027 in favour of Standard and Premium.

> **Legacy vs modern:** Coming from the Angular track? Angular's `environment.ts` file replacement is also a **build-time** mechanism: the same trap as `VITE_` variables, with the same fix (a `config.json` loaded before the app bootstraps). Nuxt, SvelteKit and Remix all separate public and private runtime config in similar ways.

**How to choose.** Static SPA → Static Web Apps, with real 404s for assets, immutable caching and a runtime `config.json`. Next.js with SSR, RSC or Server Actions → Container Apps (if you want containers, revisions and canaries) or App Service (if you want a managed Node runtime and slots), with `output: "standalone"`, `deploymentId` and secrets from Key Vault. Put Front Door (Standard or Premium) in front of both: cache only what's hashed, keep HTML and APIs uncached, and turn on the WAF. Deploy with GitHub Actions and OIDC, build once, test the exact artifact you ship, and watch real users with Application Insights.

## The production code

Everything below targets Vite 8 (PulseBoard), Next.js 16.4.x (PulseStream Web; use the latest patch) and React 19.3. Infrastructure snippets marked "shape only" show structure: check property names and versions against the current docs.

### 1. staticwebapp.config.json for PulseBoard

**public/staticwebapp.config.json** (Vite copies `public/` into `dist/`)

```json
{
  "navigationFallback": {
    "rewrite": "/index.html",
    "exclude": ["/assets/*", "/config.json", "/version.json", "/favicon.svg", "/robots.txt", "/forbidden.html"]
  },
  "routes": [
    {
      "route": "/assets/*",
      "headers": { "Cache-Control": "public, max-age=31536000, immutable" }
    },
    {
      "route": "/config.json",
      "headers": { "Cache-Control": "no-store" }
    },
    {
      "route": "/version.json",
      "headers": { "Cache-Control": "no-store" }
    },
    { "route": "/forbidden.html" },
    { "route": "/login", "rewrite": "/.auth/login/aad" },
    { "route": "/logout", "redirect": "/.auth/logout" },
    {
      "route": "/admin/*",
      "allowedRoles": ["staff"],
      "headers": { "Cache-Control": "no-store" }
    },
    {
      "route": "/api/*",
      "allowedRoles": ["authenticated"],
      "headers": { "Cache-Control": "private, no-store" }
    },
    {
      "route": "/*",
      "allowedRoles": ["authenticated"],
      "headers": { "Cache-Control": "no-cache" }
    }
  ],
  "responseOverrides": {
    "401": { "statusCode": 302, "redirect": "/login" },
    "403": { "rewrite": "/forbidden.html" }
  },
  "auth": {
    "identityProviders": {
      "azureActiveDirectory": {
        "registration": {
          "openIdIssuer": "https://login.microsoftonline.com/YOUR_TENANT_ID/v2.0",
          "clientIdSettingName": "ENTRA_CLIENT_ID",
          "clientSecretSettingName": "ENTRA_CLIENT_SECRET"
        }
      }
    }
  },
  "forwardingGateway": {
    "requiredHeaders": { "X-Azure-FDID": "YOUR_FRONT_DOOR_PROFILE_ID" },
    "allowedForwardedHosts": ["board.pulsestream.example"]
  },
  "globalHeaders": {
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://media.pulsestream.example; font-src 'self'; connect-src 'self' https://*.in.applicationinsights.azure.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
  },
  "mimeTypes": {
    ".json": "application/json"
  }
}
```

Notes:
- **Order matters**: the anonymous routes (`/assets/*`, `/config.json`, `/login`) come before the authenticated catch-all. The bundle is public anyway, which is one more reason it must never contain secrets.
- The client ID and secret are read from **app settings** whose *names* are listed here; the values never appear in source control.
- `/*` gets `no-cache`, but `/assets/*` matches first, so hashed files keep their year-long immutable caching. That ordering was Thursday's bug.
- For creators, replace the issuer with the one from PulseStream's Entra External ID tenant, and check Microsoft Learn for the right format.

### 2. next.config.ts for PulseStream Web

```ts
// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server in .next/standalone: run "node server.js".
  output: "standalone",

  // Version-skew protection: asset URLs and navigations carry this ID, and a mismatch
  // triggers a full page load. Set once per BUILD (the git SHA), not per environment.
  deploymentId: process.env.DEPLOYMENT_ID,

  reactCompiler: true,
  cacheComponents: true,
  poweredByHeader: false,

  images: {
    remotePatterns: [{ protocol: "https", hostname: "media.pulsestream.example" }],
  },

  experimental: {
    // Server Actions check Origin against Host or X-Forwarded-Host. Add the public host
    // in case a proxy rewrites them. Check the docs: this option may move out of experimental.
    serverActions: { allowedOrigins: ["www.pulsestream.example"] },
  },

  // With several instances, Next.js caches per instance by default. For a shared cache,
  // configure cacheHandler / cacheHandlers as described in the self-hosting guide.

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;
```

### 3. A health and version endpoint

```ts
// app/api/health/route.ts
import { connection } from "next/server";

// Liveness and readiness for Container Apps probes, App Service health checks and
// Front Door origin probes. Also answers "which build is live?" during an incident.
export async function GET() {
  await connection(); // render at request time, never at build time
  return Response.json(
    {
      status: "ok",
      deploymentId: process.env.DEPLOYMENT_ID ?? "local",
      node: process.version,
      uptimeSeconds: Math.round(process.uptime()),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
```

### 4. A multi-stage Dockerfile

```dockerfile
# syntax=docker/dockerfile:1
# Dockerfile  (PulseStream Web, Next.js 16 standalone). The syntax directive must stay on line 1.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Per-build identifiers only. Never pass secrets as ARG: they're visible in image history.
ARG DEPLOYMENT_ID=local
ENV DEPLOYMENT_ID=$DEPLOYMENT_ID \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs
# The standalone server, plus the two folders Next.js deliberately doesn't copy.
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
```

Next.js 16 needs Node.js 20.9 or later; PulseStream uses the current LTS image. Run `docker build --build-arg DEPLOYMENT_ID=$(git rev-parse --short HEAD) -t pulsestream-web .` locally to check that the image starts and `/api/health` answers.

### 5. GitHub Actions: PulseBoard to Static Web Apps

```yaml
# .github/workflows/pulseboard.yml
name: pulseboard

on:
  pull_request:
    types: [opened, synchronize, reopened, closed]
    paths: ["apps/pulseboard/**"]
  push:
    branches: [main]
    paths: ["apps/pulseboard/**"]

permissions:
  contents: read

defaults:
  run:
    working-directory: apps/pulseboard

jobs:
  build:
    if: github.event.action != 'closed'
    runs-on: ubuntu-latest
    steps:
      # In production, pin every action to a full commit SHA.
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: apps/pulseboard/package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npx vitest run
      # ONE build for every environment. No environment-specific VITE_ values.
      - run: npm run build
      - run: echo "{\"release\":\"${GITHUB_SHA::7}\"}" > dist/version.json
      - uses: actions/upload-artifact@v4
        with:
          name: pulseboard-dist
          path: apps/pulseboard/dist
          retention-days: 30

  preview:
    if: github.event_name == 'pull_request' && github.event.action != 'closed'
    needs: build
    runs-on: ubuntu-latest
    environment: preview
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/download-artifact@v4
        with:
          name: pulseboard-dist
          path: dist
      - name: Write runtime config for the preview environment
        working-directory: .
        run: |
          jq -n \
            --arg env "preview" \
            --arg api "/api" \
            --arg ai "${{ vars.APPINSIGHTS_CONNECTION_STRING }}" \
            --arg rel "pr-${{ github.event.number }}-${GITHUB_SHA::7}" \
            '{environment:$env, apiBaseUrl:$api, appInsightsConnectionString:$ai, release:$rel}' \
            > dist/config.json
      - name: Deploy to a PR preview environment
        id: deploy
        uses: Azure/static-web-apps-deploy@v1
        with:
          azure_static_web_apps_api_token: ${{ secrets.AZURE_STATIC_WEB_APPS_API_TOKEN }}
          repo_token: ${{ secrets.GITHUB_TOKEN }}
          action: upload
          app_location: dist
          skip_app_build: true
          skip_api_build: true
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - name: Playwright against the preview URL
        working-directory: apps/pulseboard
        env:
          BASE_URL: ${{ steps.deploy.outputs.static_web_app_url }}
        run: |
          npm ci
          npx playwright install --with-deps chromium
          npx playwright test --project=chromium

  close-preview:
    if: github.event_name == 'pull_request' && github.event.action == 'closed'
    runs-on: ubuntu-latest
    steps:
      - uses: Azure/static-web-apps-deploy@v1
        with:
          azure_static_web_apps_api_token: ${{ secrets.AZURE_STATIC_WEB_APPS_API_TOKEN }}
          action: close

  production:
    if: github.event_name == 'push'
    needs: build
    runs-on: ubuntu-latest
    environment: production # required reviewers + main-only rule live on this environment
    permissions:
      contents: read
      id-token: write # OIDC for azure/login
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: pulseboard-dist
          path: dist

      - name: Sign in to Azure with OIDC (no stored secret)
        uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}

      - name: Archive this release's hashed assets BEFORE the new index.html goes live
        working-directory: .
        run: |
          az storage blob upload-batch \
            --account-name "${{ vars.ASSET_ARCHIVE_ACCOUNT }}" \
            --destination '$web' --destination-path assets \
            --source dist/assets \
            --content-cache-control "public, max-age=31536000, immutable" \
            --overwrite true --auth-mode login

      - name: Write runtime config for production
        working-directory: .
        run: |
          jq -n \
            --arg env "production" \
            --arg api "/api" \
            --arg ai "${{ vars.APPINSIGHTS_CONNECTION_STRING }}" \
            --arg rel "${GITHUB_SHA::7}" \
            '{environment:$env, apiBaseUrl:$api, appInsightsConnectionString:$ai, release:$rel}' \
            > dist/config.json

      - name: Deploy to production
        uses: Azure/static-web-apps-deploy@v1
        with:
          azure_static_web_apps_api_token: ${{ secrets.AZURE_STATIC_WEB_APPS_API_TOKEN }}
          action: upload
          app_location: dist
          skip_app_build: true
          skip_api_build: true

      - name: Smoke test the live release
        working-directory: .
        run: |
          live=$(curl -fsS https://board.pulsestream.example/version.json | jq -r .release)
          test "$live" = "${GITHUB_SHA::7}" || { echo "Expected ${GITHUB_SHA::7}, got $live"; exit 1; }
```

The archive step uses the OIDC identity, which only needs the **Storage Blob Data Contributor** role on that one storage account. A lifecycle management rule on the account deletes archived assets after 30 days.

### 6. GitHub Actions: PulseStream Web to Container Apps with a canary

Here's the life of one revision through this workflow, with its two approvals:

```mermaid
stateDiagram-v2
  state "Image built once in the registry" as Built
  state "New revision at 0 percent" as Zero
  state "Labelled candidate" as Candidate
  state "Canary at 10 percent" as Canary
  state "Promoted to 100 percent" as Promoted
  state "Rolled back, stable at 100 percent" as RolledBack
  [*] --> Built: push to main, verify passes
  Built --> Zero: approval 1 starts the canary
  Zero --> Candidate: label added
  Candidate --> Canary: health check and Playwright smoke pass
  Canary --> Promoted: approval 2 after watching the dashboards
  Canary --> RolledBack: the dashboards look wrong
  Promoted --> [*]
  RolledBack --> [*]
```

```yaml
# .github/workflows/pulsestream-web.yml
name: pulsestream-web

on:
  push:
    branches: [main]
    paths: ["apps/web/**"]

permissions:
  contents: read

env:
  APP: ca-pulsestream-web
  RG: rg-pulsestream-web
  ACR: crpulsestream
  IMAGE: pulsestream-web

jobs:
  verify:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: apps/web
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: apps/web/package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npx vitest run

  image:
    needs: verify
    runs-on: ubuntu-latest
    environment: build
    permissions:
      contents: read
      id-token: write
    outputs:
      tag: ${{ steps.tag.outputs.tag }}
    steps:
      - uses: actions/checkout@v4
      - id: tag
        run: echo "tag=${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Build the image once, in Azure Container Registry
        run: |
          az acr build --registry "$ACR" \
            --image "$IMAGE:${{ steps.tag.outputs.tag }}" \
            --build-arg DEPLOYMENT_ID=${{ steps.tag.outputs.tag }} \
            apps/web

  canary:
    needs: image
    runs-on: ubuntu-latest
    environment: production # approval 1: start the canary
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}

      - name: Create a new revision with 0% traffic
        id: rev
        run: |
          TAG=${{ needs.image.outputs.tag }}
          STABLE=$(az containerapp ingress traffic show -n "$APP" -g "$RG" \
            --query "[?weight==\`100\`].revisionName | [0]" -o tsv)
          az containerapp update -n "$APP" -g "$RG" \
            --image "$ACR.azurecr.io/$IMAGE:$TAG" \
            --revision-suffix "r$TAG"
          echo "stable=$STABLE" >> "$GITHUB_OUTPUT"
          echo "candidate=$APP--r$TAG" >> "$GITHUB_OUTPUT"

      - name: Label the candidate and smoke-test it before any real traffic
        run: |
          az containerapp revision label add -n "$APP" -g "$RG" \
            --label candidate --revision "${{ steps.rev.outputs.candidate }}"
          FQDN=$(az containerapp show -n "$APP" -g "$RG" \
            --query properties.configuration.ingress.fqdn -o tsv)
          URL="https://$APP---candidate.${FQDN#*.}"
          curl -fsS "$URL/api/health" | jq -e '.deploymentId == "${{ needs.image.outputs.tag }}"'

      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - name: Playwright smoke suite against the candidate revision
        working-directory: apps/web
        run: |
          FQDN=$(az containerapp show -n "$APP" -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)
          export BASE_URL="https://$APP---candidate.${FQDN#*.}"
          npm ci
          npx playwright install --with-deps chromium
          npx playwright test --grep @smoke --project=chromium

      - name: Send 10% of traffic to the candidate
        run: |
          az containerapp ingress traffic set -n "$APP" -g "$RG" \
            --revision-weight "${{ steps.rev.outputs.stable }}=90" "${{ steps.rev.outputs.candidate }}=10"
    outputs:
      stable: ${{ steps.rev.outputs.stable }}
      candidate: ${{ steps.rev.outputs.candidate }}

  promote:
    needs: canary
    runs-on: ubuntu-latest
    environment: production-promote # approval 2: after watching the canary dashboards
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Promote to 100%
        run: |
          az containerapp ingress traffic set -n "$APP" -g "$RG" \
            --revision-weight "${{ needs.canary.outputs.candidate }}=100"
      # Rollback is the same command with the stable revision at 100%.
      # Keep the old revision active for a day before deactivating it.
```

Shape notes, all worth checking against the current `az containerapp` docs:
- The app runs in **multiple-revision mode** (`az containerapp revision set-mode --mode multiple`, set once), and traffic is pinned to named revisions. If the traffic table still says "latest revision, 100%", set an explicit weight on the current revision before the first canary, or the `STABLE` lookup finds nothing.
- Revision names follow the pattern `app--suffix`, and label URLs follow `app---label.environment-domain`.
- If ingress only accepts traffic from Front Door, run the smoke tests from inside the network instead of from a hosted runner.

### 7. Front Door routes and caching in Bicep (shape only)

```bicep
// infra/frontdoor.bicep  (shape only: check property names and use the latest API version)
param boardSwaHost string        // the Static Web Apps default host name
param boardAssetsHost string     // the Blob static website host of the asset archive
param webAppHost string          // the Container Apps ingress FQDN

resource profile 'Microsoft.Cdn/profiles@2025-06-01' = {
  name: 'afd-pulsestream'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' } // managed WAF rules, bot protection, Private Link
}

resource boardEndpoint 'Microsoft.Cdn/profiles/afdEndpoints@2025-06-01' = {
  parent: profile
  name: 'board'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}

resource webEndpoint 'Microsoft.Cdn/profiles/afdEndpoints@2025-06-01' = {
  parent: profile
  name: 'web'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}

var probe = { probeRequestType: 'HEAD', probeProtocol: 'Https', probeIntervalInSeconds: 60 }
var balancing = { sampleSize: 4, successfulSamplesRequired: 3, additionalLatencyInMilliseconds: 50 }

resource swaGroup 'Microsoft.Cdn/profiles/originGroups@2025-06-01' = {
  parent: profile
  name: 'pulseboard-swa'
  properties: { loadBalancingSettings: balancing, healthProbeSettings: union(probe, { probePath: '/version.json' }) }
}

resource swaOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2025-06-01' = {
  parent: swaGroup
  name: 'swa'
  properties: { hostName: boardSwaHost, originHostHeader: boardSwaHost, httpsPort: 443, priority: 1, weight: 1000, enforceCertificateNameCheck: true }
}

resource assetsGroup 'Microsoft.Cdn/profiles/originGroups@2025-06-01' = {
  parent: profile
  name: 'pulseboard-assets'
  properties: { loadBalancingSettings: balancing, healthProbeSettings: union(probe, { probePath: '/index.html' }) }
}

resource assetsOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2025-06-01' = {
  parent: assetsGroup
  name: 'archive'
  properties: { hostName: boardAssetsHost, originHostHeader: boardAssetsHost, httpsPort: 443, priority: 1, weight: 1000, enforceCertificateNameCheck: true }
}

resource webGroup 'Microsoft.Cdn/profiles/originGroups@2025-06-01' = {
  parent: profile
  name: 'pulsestream-web'
  properties: { loadBalancingSettings: balancing, healthProbeSettings: union(probe, { probePath: '/api/health' }) }
}

resource webOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2025-06-01' = {
  parent: webGroup
  name: 'aca'
  properties: { hostName: webAppHost, originHostHeader: webAppHost, httpsPort: 443, priority: 1, weight: 1000, enforceCertificateNameCheck: true }
}

var compression = {
  isCompressionEnabled: true
  contentTypesToCompress: [ 'application/javascript', 'text/javascript', 'text/css', 'image/svg+xml', 'application/json' ]
}

// PulseBoard: hashed assets come from the archive and are cached at the edge.
resource boardAssetsRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2025-06-01' = {
  parent: boardEndpoint
  name: 'assets'
  dependsOn: [ assetsOrigin ]
  properties: {
    originGroup: { id: assetsGroup.id }
    patternsToMatch: [ '/assets/*' ]
    supportedProtocols: [ 'Http', 'Https' ]
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    cacheConfiguration: { queryStringCachingBehavior: 'IgnoreQueryString', compressionSettings: compression }
  }
}

// PulseBoard: everything else goes to Static Web Apps, with NO edge caching.
resource boardAppRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2025-06-01' = {
  parent: boardEndpoint
  name: 'app'
  dependsOn: [ swaOrigin ]
  properties: {
    originGroup: { id: swaGroup.id }
    patternsToMatch: [ '/*' ]
    supportedProtocols: [ 'Http', 'Https' ]
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
  }
}

// PulseStream Web: Next.js hashed assets are cached (keep the query string: ?dpl= carries the deployment ID).
resource webStaticRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2025-06-01' = {
  parent: webEndpoint
  name: 'next-static'
  dependsOn: [ webOrigin ]
  properties: {
    originGroup: { id: webGroup.id }
    patternsToMatch: [ '/_next/static/*' ]
    supportedProtocols: [ 'Http', 'Https' ]
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    cacheConfiguration: { queryStringCachingBehavior: 'UseQueryString', compressionSettings: compression }
  }
}

// PulseStream Web: HTML, RSC payloads, Server Actions and APIs are never cached at the edge.
resource webAppRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2025-06-01' = {
  parent: webEndpoint
  name: 'app'
  dependsOn: [ webOrigin ]
  properties: {
    originGroup: { id: webGroup.id }
    patternsToMatch: [ '/*' ]
    supportedProtocols: [ 'Http', 'Https' ]
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
  }
}

resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'wafpulsestream'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: { enabledState: 'Enabled', mode: 'Detection' } // switch to Prevention after tuning
    managedRules: {
      managedRuleSets: [
        { ruleSetType: 'Microsoft_DefaultRuleSet', ruleSetVersion: '2.1', ruleSetAction: 'Block' }
        { ruleSetType: 'Microsoft_BotManagerRuleSet', ruleSetVersion: '1.1' }
      ]
    }
  }
}

resource securityPolicy 'Microsoft.Cdn/profiles/securityPolicies@2025-06-01' = {
  parent: profile
  name: 'waf'
  properties: {
    parameters: {
      type: 'WebApplicationFirewall'
      wafPolicy: { id: waf.id }
      associations: [
        { domains: [ { id: boardEndpoint.id }, { id: webEndpoint.id } ], patternsToMatch: [ '/*' ] }
      ]
    }
  }
}
```

Custom domains and certificates are left out to keep the sketch short. In the real template, each route lists its custom domain, and `linkToDefaultDomain` is usually disabled for production.

### 8. The runtime-config loader

```ts
// src/config/runtimeConfig.ts
import { z } from "zod";

const RuntimeConfigSchema = z.object({
  environment: z.enum(["local", "preview", "staging", "production"]),
  // "/api" (same origin via the SWA linked backend) or an absolute URL.
  apiBaseUrl: z.string().min(1),
  // Public by design: the browser must know where to send telemetry.
  appInsightsConnectionString: z.string().min(1),
  release: z.string().min(1),
});

export type RuntimeConfig = z.infer<typeof RuntimeConfigSchema>;

let current: RuntimeConfig | null = null;

export async function loadRuntimeConfig(signal?: AbortSignal): Promise<RuntimeConfig> {
  const response = await fetch("/config.json", { cache: "no-store", signal });
  if (!response.ok) throw new Error(`config.json returned HTTP ${response.status}`);
  const parsed = RuntimeConfigSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error(`config.json is invalid: ${z.prettifyError(parsed.error)}`);
  current = parsed.data;
  return current;
}

/** Synchronous access after bootstrap. Throws if called before loadRuntimeConfig. */
export function getRuntimeConfig(): RuntimeConfig {
  if (!current) throw new Error("Runtime config isn't loaded yet. Call loadRuntimeConfig() before rendering.");
  return current;
}
```

```tsx
// src/main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppInsightsContext, AppInsightsErrorBoundary } from "@microsoft/applicationinsights-react-js";
import { loadRuntimeConfig } from "./config/runtimeConfig";
import { initTelemetry, reactPlugin } from "./telemetry/appInsights";
import { reportWebVitals } from "./telemetry/webVitals";
import { installChunkErrorRecovery } from "./lib/lazyWithRetry";
import { App } from "./App";
import { CrashScreen } from "./CrashScreen";

installChunkErrorRecovery();

async function bootstrap(): Promise<void> {
  const container = document.getElementById("root");
  if (!container) throw new Error("Missing #root element in index.html");
  const root = createRoot(container);

  try {
    const config = await loadRuntimeConfig();
    const appInsights = initTelemetry(config);
    reportWebVitals(appInsights, config.release);

    root.render(
      <StrictMode>
        <AppInsightsContext value={reactPlugin}>
          <AppInsightsErrorBoundary appInsights={reactPlugin} onError={CrashScreen}>
            <App />
          </AppInsightsErrorBoundary>
        </AppInsightsContext>
      </StrictMode>,
    );
  } catch (error) {
    // No config means no app. Show a plain, accessible message instead of a white screen.
    root.render(<CrashScreen />);
    console.error(error);
  }
}

void bootstrap();
```

```tsx
// src/CrashScreen.tsx
export function CrashScreen() {
  return (
    <main role="alert" className="crash-screen">
      <h1>PulseBoard couldn't start</h1>
      <p>Please refresh the page. If this keeps happening, contact creator support.</p>
      <button type="button" onClick={() => window.location.reload()}>
        Refresh
      </button>
    </main>
  );
}
```

`AppInsightsContext` is a regular React context, so React 19's `<Context value>` provider syntax works. If your version of the plugin exports something else, use `AppInsightsContext.Provider` as Microsoft's docs show.

### 9. A lazy-import retry helper

What `lazyWithRetry` does when an import fails:

```mermaid
flowchart TB
  f["A lazy import fails"] --> ce{"A chunk-load error?"}
  ce -->|"no"| eb1["Throw to the<br/>error boundary"]
  ce -->|"yes"| left{"Retries left?"}
  left -->|"yes"| w["Short wait,<br/>then import again"]
  w --> f
  left -->|"no"| rec{"Reloaded in the last minute,<br/>or storage blocked?"}
  rec -->|"no"| rl["Note the time and reload once<br/>Suspense keeps showing"]
  rec -->|"yes"| eb2["Throw, and the error<br/>boundary offers Refresh"]
```

```ts
// src/lib/lazyWithRetry.ts
import { lazy, type ComponentType, type LazyExoticComponent } from "react";

const RELOAD_KEY = "pulseboard:chunk-reload-at";
const RELOAD_COOLDOWN_MS = 60_000;

const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message);
}

/** Reloads the page at most once per minute. Returns false if it didn't reload. */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? "0");
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage is blocked: we can't remember that we reloaded, so don't risk a reload loop.
    return false;
  }
  window.location.reload();
  return true;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Mirrors the constraint on React's own lazy() signature.
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 1,
): LazyExoticComponent<T> {
  return lazy(async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await importer();
      } catch (error) {
        if (!isChunkLoadError(error)) throw error;
        if (attempt < retries) {
          await wait(400 * (attempt + 1)); // a transient network blip often clears
          continue;
        }
        // New release: the old chunk is gone. Load the new index.html once.
        if (reloadOnce()) return new Promise<never>(() => {}); // keep Suspense showing while reloading
        throw error; // already reloaded recently: let the error boundary offer a Refresh button
      }
    }
  });
}

/** Vite fires this when a preload for a dynamic import fails (see Vite's build guide). */
export function installChunkErrorRecovery(): void {
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadOnce()) event.preventDefault();
  });
}
```

```tsx
// src/routes/lazyRoutes.ts
import { lazyWithRetry } from "../lib/lazyWithRetry";

export const RevenuePage = lazyWithRetry(() =>
  import("../features/revenue/RevenuePage").then((module) => ({ default: module.RevenuePage })),
);

export const AudiencePage = lazyWithRetry(() =>
  import("../features/audience/AudiencePage").then((module) => ({ default: module.AudiencePage })),
);
```

The `.then(...)` maps a **named** export to the `default` shape that `lazy()` expects, so feature modules keep named exports.

### 10. Application Insights in the browser

```ts
// src/telemetry/appInsights.ts  (check the current package names and options on Microsoft Learn)
import { ApplicationInsights, DistributedTracingModes } from "@microsoft/applicationinsights-web";
import { ReactPlugin } from "@microsoft/applicationinsights-react-js";
import type { RuntimeConfig } from "../config/runtimeConfig";

export const reactPlugin = new ReactPlugin();

let instance: ApplicationInsights | null = null;

export function initTelemetry(config: RuntimeConfig): ApplicationInsights {
  if (instance) return instance;

  const apiHost = config.apiBaseUrl.startsWith("http") ? new URL(config.apiBaseUrl).host : null;

  instance = new ApplicationInsights({
    config: {
      connectionString: config.appInsightsConnectionString,
      extensions: [reactPlugin],
      // Page views on client-side route changes. Don't ALSO pass a history object to the plugin.
      enableAutoRouteTracking: true,
      // W3C traceparent headers, so browser calls join the API's server-side traces.
      distributedTracingMode: DistributedTracingModes.W3C,
      // Only needed for cross-origin APIs; same-origin /api calls are correlated anyway.
      enableCorsCorrelation: apiHost !== null,
      correlationHeaderDomains: apiHost ? [apiHost] : [],
      // Cookies off until consent, if your privacy rules require it.
      disableCookiesUsage: true,
      samplingPercentage: config.environment === "production" ? 25 : 100,
      excludeRequestFromAutoTrackingPatterns: [/\/config\.json$/, /\/version\.json$/],
    },
  });

  instance.loadAppInsights();

  instance.addTelemetryInitializer((item) => {
    if (item.tags) item.tags["ai.cloud.role"] = "pulseboard-web";
    item.data = { ...item.data, release: config.release, environment: config.environment };
  });

  return instance;
}
```

```ts
// src/telemetry/webVitals.ts
import { onCLS, onINP, onLCP, onTTFB, type Metric } from "web-vitals";
import type { ApplicationInsights } from "@microsoft/applicationinsights-web";

export function reportWebVitals(appInsights: ApplicationInsights, release: string): void {
  const send = (metric: Metric) => {
    appInsights.trackMetric(
      { name: `webvitals.${metric.name}`, average: metric.value },
      {
        rating: metric.rating, // "good" | "needs-improvement" | "poor"
        navigationType: metric.navigationType,
        route: window.location.pathname.replace(/\/[0-9a-f-]{8,}/gi, "/:id"), // no raw IDs
        release,
      },
    );
  };

  onLCP(send);
  onINP(send);
  onCLS(send);
  onTTFB(send);
}
```

On PulseStream Web, the server side registers the Azure Monitor OpenTelemetry Distro in `instrumentation.ts`:

```ts
// instrumentation.ts  (PulseStream Web; shape only: check the Azure Monitor OpenTelemetry docs)
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
    const { useAzureMonitor } = await import("@azure/monitor-opentelemetry");
    useAzureMonitor(); // reads the connection string from the environment
  }
}
```

A Kusto query Nikhil pinned to the PulseBoard dashboard, comparing releases:

```kusto
customMetrics
| where name startswith "webvitals."
| extend release = tostring(customDimensions.release), route = tostring(customDimensions.route)
| summarize p75 = percentile(value, 75), samples = count() by name, release, route
| order by name asc, release desc
```

### Production guardrails

- [ ] **One build per commit**, promoted unchanged through preview, staging and production. Per-environment values come from `config.json` (SPA) or server environment variables (Next.js).
- [ ] **No secrets in `VITE_` or `NEXT_PUBLIC_` variables.** Lint blocks `import.meta.env` outside the config module; CI greps the built bundle for known secret patterns.
- [ ] Secrets live in **Key Vault**, reached through managed identities and Key Vault references.
- [ ] `navigationFallback` **excludes** `/assets/*`, `config.json` and `version.json`.
- [ ] Hashed assets: `public, max-age=31536000, immutable`. HTML: `no-cache`. Config, version and APIs: `no-store`. Front Door caches only the asset routes.
- [ ] **Old assets survive deploys** for at least 30 days (asset archive or equivalent).
- [ ] Every `lazy()` route uses `lazyWithRetry`; `vite:preloadError` is handled; long-lived dashboards show a "new version available" toast.
- [ ] Next.js sets `deploymentId` per build; multi-instance apps use a stable Server Actions encryption key and a shared cache handler where caching must agree.
- [ ] Production Next.js runs on **App Service or Container Apps** with `output: "standalone"`, a non-root image, health probes and at least two instances, not on a preview feature.
- [ ] **Front Door Standard or Premium** in front of both apps, with the WAF in Detection first, then Prevention after tuning. SWA requires the `X-Azure-FDID` header. Nothing uses Front Door (classic), which retires on 31 March 2027.
- [ ] CI signs in with **OIDC federated credentials** scoped to one environment and the least privilege; actions are pinned to commit SHAs.
- [ ] Production deploys need **required reviewers**; canaries shift 10% → 100% only after the dashboards look healthy; rollback is one command and is rehearsed.
- [ ] Slot settings that differ per environment are marked **sticky**.
- [ ] PR preview environments are closed automatically and protected if they show real data.
- [ ] **Application Insights** in the browser with the React plugin, W3C correlation, Web Vitals tagged with the release, sampling and consent-aware cookies.
- [ ] Feature flags are evaluated **on the server** (Server Components or a BFF endpoint); the browser receives only results.
- [ ] Every app exposes `/version.json` or `/api/health` with the live build ID.

## War stories

> **Production war story: the cache that showed strangers your account.** During a busy holiday sale a decade ago, a large online games store changed its caching configuration while it dealt with a traffic flood. For a short time, pages that should never have been cached, such as account pages, were cached and served to the wrong people, showing them other users' details. The pattern repeats every few years somewhere: a CDN rule is widened under pressure, and personalised HTML becomes shared HTML. PulseStream's rule is that Front Door caches **only** paths with hashed filenames, Next.js marks dynamic pages `private, no-store`, and Gauri's Bicep makes a cached `/*` route impossible to merge without a second reviewer.

> **Production war story: the swap that carried staging along.** Year 4, the creator-onboarding microsite on App Service. Its staging slot had `PULSE_API_BASE_URL` pointing at the staging API, and nobody had ticked "deployment slot setting". The swap moved the code *and* that setting into production. For 9 minutes, new creators signed up into the staging database. Rollback was a swap back, which took seconds, but cleaning up 212 half-created creator accounts took two days. Since then, Dhruv's Bicep marks every environment-specific setting as sticky, and the smoke test checks `/api/health` for the expected environment before the swap is considered done.

> **Production war story: the WAF that loved SQL.** The first morning the managed WAF rules ran in **Prevention** mode, checkout failure rates rose for a small group of viewers. All of them had typed a gift message with an apostrophe followed by a word like "or" ("it's or nothing!"). The SQL-injection rule saw an attack. The well-known lesson: run managed rules in **Detection** mode first, read the logs for a week, add narrow exclusions (here, the gift-message field on the checkout route), and only then switch to Prevention. Gauri now ships every WAF change through the same staged rollout as code.

## Interview corner

**Q: How do you avoid chunk-load errors after deploying a React SPA?**
A: Return a real 404 for missing assets (exclude them from the SPA fallback), keep previous hashed assets available for days, wrap `lazy()` imports to retry and then reload once, handle Vite's `vite:preloadError`, and tell long-lived tabs about new versions. For Next.js, set `deploymentId` so skew triggers a hard navigation. More in [Tier 2](#react-interview-tier2).

**Q: Why are `VITE_` and `NEXT_PUBLIC_` variables a problem for both security and deployment?**
A: They're inlined into the JavaScript at build time. So they're public (never secrets) and they tie a build to one environment, which means the artifact you tested isn't the one you ship. Use runtime config: `config.json` at deploy time for SPAs, server-side environment reads for Next.js. See [Tier 1](#react-interview-tier1).

**Q: Where would you host a Next.js App Router app on Azure, and why?**
A: App Service (Linux, Node) or Container Apps with `output: "standalone"`, behind Front Door Standard or Premium. Hybrid Next.js on Static Web Apps is in preview with a 250 MB size limit and unsupported features. Container Apps adds revisions and traffic splitting for canaries; App Service adds slots. Discuss caching across instances, the Server Actions encryption key and health probes. Practise it in [Tier 3](#react-interview-tier3).

**Q: Design the CI/CD pipeline for a React dashboard on Azure.**
A: Lint, typecheck and unit tests; one build; a PR preview environment with Playwright against it; a production environment with required reviewers; OIDC federated credentials instead of stored secrets; deploy the same artifact with per-environment `config.json`; smoke-test `/version.json`; keep old assets; Application Insights with release tags to compare before and after. This is a good [frontend system design](#react-interview-practical) warm-up.

**Q: Your API dashboards are green, but users say the app is slow. What do you do?**
A: Add real-user monitoring: Application Insights in the browser, Core Web Vitals via `web-vitals`, W3C trace correlation to the API, segmented by device, route and release. Then look at what servers can't see: caching headers, bundle size, chunk waterfalls, third-party scripts and slow networks.

## Check your understanding

1. Why must `index.html` never be cached for long, when hashed assets can be cached for a year?

<details><summary>Answer</summary>

It's the only file that says which hashed files are current. Cache it and browsers keep loading the old release; the hashed files never change, so caching them forever is safe.

</details>

2. A secret is moved from a `VITE_` variable into `config.json`. Is it safe now?

<details><summary>Answer</summary>

No. `config.json` is downloaded by every browser, exactly like the bundle. Secrets stay on servers, in Key Vault, behind an API.

</details>

3. What two settings make a missing chunk on Static Web Apps return a real 404?

<details><summary>Answer</summary>

`navigationFallback` must exist (for client routes) and its `exclude` list must cover `/assets/*`, so missing asset files aren't answered with `index.html`.

</details>

4. Three Next.js replicas, one `revalidateTag` call. Why do viewers still see stale content?

<details><summary>Answer</summary>

Each replica has its own in-memory and on-disk cache; the call cleared only the replica it ran on. A shared cache handler with a shared tag index fixes it.

</details>

5. PulseStream Web needs canaries with traffic splitting. App Service or Container Apps?

<details><summary>Answer</summary>

Container Apps: revisions with traffic weights and labels give a tested candidate, a 10% canary and a one-command rollback. App Service slots swap everyone at once.

</details>

6. Dashboards show API p95 at 84 ms, yet creators say Revenue takes eight seconds. What do you add first?

<details><summary>Answer</summary>

Real-user monitoring: the browser SDK with Core Web Vitals, W3C correlation and release tags, split by device. Server metrics can't see caching headers, bundle size or slow networks.

</details>

## Key takeaways

- Know what you're hosting: Vite builds **static files** with hashed names; Next.js with `output: "standalone"` builds a **Node.js server** (copy `.next/static` and `public` yourself).
- **Static Web Apps** fits the Vite SPA: `navigationFallback` (with `exclude`), routes, headers, roles, built-in Entra auth, PR previews and linked backends.
- **Next.js hybrid on Static Web Apps is in preview**, with a 250 MB limit and unsupported features. Run production Next.js on **App Service** or **Container Apps**.
- Put **Azure Front Door** (Standard or Premium) in front: cache hashed assets as immutable, never cache HTML or APIs, compress, and run the WAF. Front Door (classic) retires on 31 March 2027.
- Several Next.js instances need a shared cache handler where caching must agree, a stable Server Actions key across builds, and `deploymentId` for skew.
- Deploys break open tabs unless you keep old assets, return real 404s, retry and reload once, and tell users about new versions.
- **Build once, deploy many**: runtime config, not build-time env. `VITE_` and `NEXT_PUBLIC_` values are public by definition; secrets stay in Key Vault.
- **GitHub Actions with OIDC**, environments and approvals; zero downtime with slots or revisions; rollback in one command.
- **Measure real users**: Application Insights in the browser with the React plugin, W3C correlation and Core Web Vitals tagged by release.
- Evaluate **feature flags** on the server, and think about cost drivers before the bill arrives.

## Sources

- Microsoft Learn, "Configure Azure Static Web Apps": https://learn.microsoft.com/en-us/azure/static-web-apps/configuration
- Microsoft Learn, "Deploy hybrid Next.js websites on Azure Static Web Apps (Preview)": https://learn.microsoft.com/en-us/azure/static-web-apps/deploy-nextjs-hybrid
- Microsoft Learn, Static Web Apps authentication and authorization: https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-authorization
- Microsoft Learn, Static Web Apps custom authentication: https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom
- Microsoft Learn, "Configure a Node.js app for Azure App Service": https://learn.microsoft.com/en-us/azure/app-service/configure-language-nodejs
- Microsoft Learn, App Service deployment slots: https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots
- Microsoft Learn, Key Vault references in App Service: https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references
- Microsoft Learn, Container Apps revisions: https://learn.microsoft.com/en-us/azure/container-apps/revisions
- Microsoft Learn, Container Apps traffic splitting: https://learn.microsoft.com/en-us/azure/container-apps/traffic-splitting
- Microsoft Learn, Azure Front Door caching: https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching
- Microsoft Learn, Azure Front Door tier comparison: https://learn.microsoft.com/en-us/azure/frontdoor/standard-premium/tier-comparison
- Microsoft Learn, Azure Front Door (classic) retirement FAQ: https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq
- Microsoft Learn, Bicep reference for Front Door routes: https://learn.microsoft.com/en-us/azure/templates/microsoft.cdn/profiles/afdendpoints/routes
- Microsoft Learn, Application Insights JavaScript SDK configuration: https://learn.microsoft.com/en-us/azure/azure-monitor/app/javascript-sdk-configuration
- Microsoft Learn, Application Insights JavaScript framework extensions (React plugin): https://learn.microsoft.com/en-us/azure/azure-monitor/app/javascript-framework-extensions
- Microsoft Learn, Azure App Configuration feature management: https://learn.microsoft.com/en-us/azure/azure-app-configuration/
- Microsoft Learn, "Use GitHub Actions to connect to Azure" (OIDC): https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect
- Next.js docs, "How to self-host your Next.js application": https://nextjs.org/docs/app/guides/self-hosting
- Next.js docs, `output` configuration: https://nextjs.org/docs/app/api-reference/config/next-config-js/output
- Next.js docs, "How to think about data security" (Server Actions and allowed origins): https://nextjs.org/docs/app/guides/data-security
- Vite docs, "Building for Production" (load error handling, `vite:preloadError`): https://vite.dev/guide/build
- Vite docs, "Env Variables and Modes": https://vite.dev/guide/env-and-mode
- web.dev, "Web Vitals": https://web.dev/articles/vitals
- MDN, Cache-Control: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control
- GitHub docs, "Managing environments for deployment": https://docs.github.com/en/actions/deployment/targeting-different-environments/managing-environments-for-deployment
- Playwright docs: https://playwright.dev/docs/intro
