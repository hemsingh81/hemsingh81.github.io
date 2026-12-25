---
title: Chapter 16 · Deploying React and Next.js to Azure
track: React
date: 2026-12-01
summary: Manoj moves PulseStream Web off a preview hosting feature and stops deploys from breaking open tabs. Covers Vite and Next.js build output, Static Web Apps, App Service, Container Apps, Front Door, version skew, runtime config, GitHub Actions with OIDC, slots and revisions, real-user monitoring and feature flags.
---

The build is green. The release is green. Then Mohan sends a screenshot of a white page, with one word below it: "Again?" After this chapter, you can choose the right home on Azure for each app. You can release without hurting people who are in the middle of their work, and you can see what they really experience.

## Learning objectives

After reading this page, you'll be able to:

- Describe what a Vite build and a Next.js build produce.
- Choose an Azure hosting service for each kind of app.
- Release without breaking tabs that are already open.
- Build once and set the environment at run time.
- Measure real user experience with Application Insights.

## In short

A React app is not finished when the build passes. It is finished when real people load it on real phones. They keep it open all afternoon, and it must survive your next deploy.

In this chapter, Manoj finds four problems:

- PulseStream's checkout runs on a **preview** hosting feature.
- Every deploy breaks tabs that are already open.
- Environment variables are copied into the bundle at build time. One of them is a secret.
- Nobody knows how fast the app feels to real users.

## Words you need

| Word | Simple meaning |
|---|---|
| Deploy | Put a new version of the app on the servers |
| Bundle | The JavaScript files that the build produces |
| Chunk | One piece of the bundle, loaded only when needed |
| Hash | A short code made from a file's content |
| Cache | A saved copy, so it is not downloaded again |
| CDN | Servers around the world that keep copies of your files |
| Runtime | The time when the app is running, not being built |
| Container | The app and everything it needs, in one package |
| Slot | A second copy of an App Service app, used to test a release |
| Revision | One version of an app in Container Apps |
| Version skew | The browser and the server run different versions |
| OIDC | A way to sign in without storing a password |
| RUM | Measuring speed on real users' devices |
| Feature flag | A switch that turns a feature on or off without a deploy |

## The crisis

Five days, four problems. The first one looks like a small question of megabytes.

**Year 4. Monday, 10:05.**

Manoj's deploy of PulseStream Web fails. The last line of the log says the app is too big. Hybrid Next.js apps on Azure Static Web Apps can be **250 MB** at most.

In year 3, PulseStream Web moved to Next.js ([Chapter 12](#react-server-components)). The team deployed it to Static Web Apps, because PulseBoard was already there. One workflow file, one click, done.

Since then, the app has grown:

- image processing for creator banners;
- message files for three new languages;
- a PDF library for receipts.

By lunch, Vivek removes part of a dependency and gets under the limit. But Manoj has now read the whole Microsoft Learn page. The page title ends in **(Preview)**.

The docs list features that hybrid Next.js does not support:

- linked backends (the team wanted to link Amit's APIs);
- navigation fallback;
- local emulation with the SWA CLI.

There are also no deployment slots to warm up and swap.

He posts in the platform channel: "Our checkout runs on a preview feature. After React2Shell, I want to control the Node runtime. I want to patch it in minutes and swap with zero downtime. We cannot do that here."

**Tuesday, 16:02.** PulseBoard, the creator dashboard, deploys a normal release.

**16:04.** Errors start to arrive:

```
TypeError: Failed to fetch dynamically imported module:
https://board.pulsestream.example/assets/RevenuePage-8c1d2e7a.js
```

**16:30.** There are now 3,412 errors.

- Creators keep PulseBoard open all day.
- Their tabs still run the *morning's* JavaScript. It asks for the *morning's* chunk names.
- The deploy replaced every file, so `RevenuePage-8c1d2e7a.js` is gone.
- Worse, the `navigationFallback` rule answers the missing file with `index.html` and status `200`.
- So the browser expects JavaScript and gets HTML.

Priya's team is in the middle of a Drop review. They click **Revenue** and get a white screen. Mohan sends a screenshot with one word: "Again?"

**Wednesday, 09:30.** A security researcher sends a bug-bounty report (a paid report of a security problem).

- PulseBoard's main bundle contains a string that looks like an API key. Its name is `VITE_EXPORT_API_KEY`.
- Rohan added it for the CSV export feature. He believed environment variables are secret.
- In a Vite app, every variable that starts with `VITE_` is **copied into the JavaScript** at build time. Anyone can read it.

**Wednesday, 15:10.** A hotfix build goes to production. It takes `VITE_API_BASE_URL` from the wrong GitHub environment. For 18 minutes, PulseBoard production calls the **staging** API, and creators see test data.

Swati is upset for another reason: "My Playwright tests ran on the staging *build*. Production got a *different* build of the same commit. I did not test the files that we shipped."

**Thursday, 14:00.** Priya is on a call with Mohan: "PulseBoard is slow every afternoon. It takes about eight seconds to open Revenue."

Suresh opens his dashboards. API p95 latency (95 of 100 calls are faster) is 84 ms. Errors: zero. CPU: 30%. Everything is green.

"We watch the kitchen," says Suresh, "but nobody tastes the food." PulseStream has no **real-user monitoring (RUM)**. Nobody knows how long PulseBoard takes to load on a creator's phone on hotel Wi-Fi.

**Friday.** Suresh writes four questions on the whiteboard:
1. Where should each app run? Why is checkout on a preview feature?
2. Why does a deploy break the people who are already using the app?
3. Why does each build work in only one environment? Why is there a key in our JavaScript?
4. How do we know what users really experience?

The week in one picture. Monday to Thursday each lead to one of Suresh's questions:

```mermaid
timeline
  title The deploy week
  Monday : Web deploy fails, over the 250 MB limit for hybrid Next.js : The hosting docs page says Preview
  Tuesday : 16.02 routine PulseBoard release : 3,412 chunk-load errors by 16.30
  Wednesday : 09.30 a bug bounty finds VITE_EXPORT_API_KEY in the bundle : 15.10 a hotfix built for the wrong environment talks to staging for 18 minutes
  Thursday : Revenue takes about eight seconds to open every afternoon : API dashboards are all green, and there is no RUM
  Friday : Suresh writes four questions
```

> **Aha!** All four problems come from one mistake: thinking that a frontend deploy is only "copy some files". A frontend deploy is a **distributed system** (many parts on many machines). Thousands of browsers run different versions of your code. They talk to servers and caches that change while they are running.

## How it works in plain English

First look at what you hold in your hand after a build. Where it can run, and how it can break, follows from that.

**Think of it like this:** sending a parcel and running a shop. Static files are like parcels that any courier can deliver. A server app is like a shop that must stay open.

> [!IMPORTANT]
> Values that start with `VITE_` or `NEXT_PUBLIC_` are public. Never put a secret in them.

### What a build actually produces

**In plain English:** a Vite build is a folder of files that any web server can send out. A Next.js build is a program that must keep running. Hosting means choosing where each kind runs.

"Both apps are React," says Rohan. "Why can't they live in the same place?"

"Open the two build folders," says Manoj. "One is full of files. The other one has a `server.js` in it, and somebody must keep that running."

**A Vite SPA** (PulseBoard) produces simple static files:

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

The hash in each filename changes when the file's content changes. This makes **immutable caching** (keeping a file forever, because it never changes) possible:

- `RevenuePage-8c1d2e7a.js` will *always* have exactly the same bytes.
- So a browser or CDN can keep it for a year.
- `index.html` has no hash. It tells the browser which hashed files are current, so it must always be fresh.

**A Next.js app** (PulseStream Web) produces a **server**. You set `output: "standalone"` in `next.config.ts`. The build then finds exactly which files the server needs. It copies them into a folder that works on its own:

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

The build does not copy two folders for you: `.next/static` and `public`. You copy them in your Dockerfile or deploy script. The Next.js docs say this is on purpose, so you can serve them from a CDN.

**Everyday example:** a Vite build is a **printed brochure**. Anyone can hand it out: a shelf, a post box, a CDN. A Next.js build is a **restaurant kitchen**. It needs staff (a Node.js process), power (CPU and memory), a health inspection (health checks) and a plan for busy nights (scaling).
But the brochure's cover (`index.html`) is printed again on every release. Readers who are halfway through still need the old inside pages. That is version skew, explained below.

**A real example: one changed line.** Rohan edits a label in `RevenuePage`.

- Its chunk gets a new hash.
- The entry chunk usually gets one too, because it contains the new chunk's file name.
- `index.html` now points to the new entry.
- All other files keep their names.

So returning creators download only two small files again. They use the cache for the rest.

> **Limits:** hashing only helps if `index.html` is never cached for long. Standalone output copies only the files that the build can *find*. If your code reads a file from a path made at runtime, the build misses it. For example, the app opens a message file by the viewer's language, and no build can guess that name. You must list it yourself (Next.js has an `outputFileTracingIncludes` option; check its docs).

**Special cases:**

- **Files in `public/` have no hash.** A new `favicon.svg` keeps its old name. So give these files a short cache time, or rename them.
- **Native modules** (for example, image processing) must be built for the image's platform. Build inside the same base image that you run, as the Dockerfile below does.

### The hosting menu on Azure

**In plain English:** Azure has several places to host a web app. The first question is: does your app need a running server when a request arrives?

**Everyday example:**

- Static hosting is a market stall. You hand out what is already printed.
- App Service is a rented restaurant that uses the landlord's kitchen.
- Container Apps is your own kitchen, sent in a container.

But nobody has to build a new house to change. With `output: "standalone"`, moving between the last two takes a few days of work, not a full rebuild.

| Option | Best for | What runs | PulseStream's use |
|---|---|---|---|
| **Azure Static Web Apps** | Static SPAs | Global static hosting, built-in sign-in, PR previews, linked backends | **PulseBoard** (Vite SPA) |
| **Static Web Apps, hybrid Next.js** | Small Next.js apps and demos | A Next.js backend that Azure manages, **in preview** | No longer used for PulseStream Web |
| **App Service (Linux, Node)** | Next.js with a managed runtime | Your `server.js` on a Node runtime that Azure manages, with slots | The small creator sign-up site |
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

This is where PulseStream ends up:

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

> **Why Container Apps, and not AKS, for PulseStream Web?** PulseStream Web is one container that needs revisions, a traffic split and a scale rule. Container Apps has all three. AKS would add node pools, network rules and a new Kubernetes version about every four months. The same image runs on both, so a later move is possible. **I'd change when** the team needs operators or special nodes, and has people to run a cluster. [Duel in detail](#why-kubernetes/h-aks-or-container-apps)

> **Limits:** this list is not complete (AKS and Functions also exist). Often the best host is the one your team can already run at 03:00. Choose by what the app needs and what the team knows, not by feature lists.

> **Small challenge:** Rajesh wants a public "Mega Drop countdown" page. It has no sign-in. The content changes once a day. It must survive a sudden rush of visitors. Which host?

<details><summary>Answer</summary>

Use static hosting. Make a static export (or a small Vite build). Put it on Static Web Apps or on a Blob static website. Put Front Door in front, so copies of the files are kept close to users.

No server is needed at request time. App Service and Container Apps would only add cost and more parts. Hybrid Next.js on SWA would add a preview feature for no benefit.

</details>

### Static Web Apps for PulseBoard

**In plain English:** SWA hosts static files. It also adds sign-in, routing rules, headers and PR previews, all from one config file.

**Everyday example:** a hotel front desk that follows one rule book. It says who may go upstairs, where to send lost guests, and which doors are for staff only.

This desk never stops to think, though. It reads the rules from top to bottom, and the first matching rule wins. So a rule in the wrong place silently blocks the rules below it.

Static Web Apps (SWA) is made for what PulseBoard is: a folder of static files, plus a little help from the platform. You configure everything in one file, `staticwebapp.config.json`:

- **`navigationFallback`**: a client-side router needs every unknown path (`/drops/42/revenue`) to return `index.html`. Then React Router can take over. The **`exclude`** list is as important as the rule. A request for a missing `/assets/*` file must return a real **404**, not `index.html`. This was half of Tuesday's problem.
- **`routes`**: rules for each path: headers, rewrites, redirects and **`allowedRoles`**. SWA checks them in order, and the first match wins.
- **`globalHeaders`**: security headers on every response, including the CSP (rules for what a page may load) from [Chapter 15](#react-security).
- **Built-in sign-in**: SWA can sign users in with Microsoft Entra ID and keep the session in its own cookie. Your app reads `/.auth/me`. A linked backend receives the user in the `x-ms-client-principal` header.
  - **Watch out:** with the *preconfigured* providers, any user with a Microsoft account can sign in.
  - To limit access, use roles. Or register your own Entra app (custom authentication, Standard plan). This turns off the preconfigured providers.
  - PulseStream keeps creator accounts in a **Microsoft Entra External ID** tenant (Entra's service for customer accounts). Use the issuer URL from its docs.
- **Preview environments per pull request**: every PR gets its own temporary URL with that PR's build. Swati's Playwright tests run against it. Anyone who knows a preview URL can open it, unless you protect it. Check the docs for password protection and the limits of each plan.
- **Linked backends** (Standard plan): requests to `/api/*` go to a backend that you link: App Service, Container Apps, API Management or Functions.
  - PulseBoard calls Amit's APIs as `/api/...` requests on its own domain, with SWA's session cookie. So **no token ever reaches JavaScript**.
  - Lock the backend so only your static web app can reach it. Each backend type does this differently, so check the linked-backend docs.
- **`forwardingGateway`** (Standard plan): when Front Door is in front, require the `X-Azure-FDID` header. Then nobody can skip Front Door and its WAF (web firewall) by calling the SWA address directly.

Here is what happens when a request asks for a path with no file. On Tuesday, the assets were not on the exclude list. So a missing chunk followed the `navigationFallback` path and came back as `index.html`:

```mermaid
flowchart TB
  req["A request for a path<br/>on Static Web Apps"] --> file{"A file exists<br/>at that path?"}
  file -->|"yes"| serve["Serve it with<br/>globalHeaders"]
  file -->|"no"| ex{"Path matches the<br/>exclude list?"}
  ex -->|"yes, like a missing assets file"| nf["A real 404<br/>honest, and retry code can spot it"]
  ex -->|"no, like /drops/42/revenue"| idx["navigationFallback serves index.html<br/>React Router takes over"]
```

**A real example: three requests, after the fix.**

| Request | File? | Excluded? | Result |
|---|---|---|---|
| `/drops/42/revenue` | No | No | `index.html`; React Router renders Revenue |
| `/assets/RevenuePage-8c1d2e7a.js` (old) | No | Yes | A real 404, which the retry helper recognises |
| `/api/drops/42` | n/a | n/a | Goes to the linked backend, with the user in `x-ms-client-principal` |

> **Limits:** SWA is for static content plus a little platform help. It runs none of your code at request time. Some features need the Standard plan: custom sign-in, linked backends and `forwardingGateway`.

**Special cases:**

- **The "signed-in users only" catch-all rule also covers `robots.txt` and `favicon.svg`.** So search engine robots are sent to the login page. That is fine for a private dashboard. For a public site, let anyone read those files.
- **A `401` override that redirects to `/login`** needs `/login` to be open to everyone. If not, it redirects forever. So the config lists `/login` before the catch-all rule.

### Next.js hybrid on Static Web Apps: the honest picture

**In plain English:** SWA can also run a Next.js server for you. But that feature is in preview and has real limits.

**Everyday example:** a showroom demo car. It is nice for a test drive, but you do not use it for daily deliveries. But this car can be for sale next year: preview features can become fully released. So check the page again and do not assume it stays this way.

Microsoft Learn's page is titled "Deploy hybrid Next.js websites on Azure Static Web Apps (Preview)". When this was written (doc updated in January 2026), it said clearly:
- **It's in preview.**
- **The maximum app size is 250 MB.** The docs suggest `output: "standalone"` to make it smaller. If that is not enough, use static export.
- **Features not supported include** linked APIs (Azure Functions, App Service, Container Apps, API Management), SWA CLI local emulation and deployment, and `navigationFallback`. ISR image caching is not supported either.

It is really useful for a small marketing site or a demo. For an app that earns money, you want a GA (generally available, fully released) service. There you control the Node version, the number of instances, health checks and swaps with no downtime. Check the page again before you decide, because preview features change.

> **Limits:** "preview" usually means no SLA (service promise) and features that may change. Monday's 250 MB error was only the sign. The real risk was that checkout ran where Manoj could not choose the Node version or swap without downtime.

### App Service with standalone output

**In plain English:** App Service runs your Node.js server on machines that Azure updates for you. It has staging slots that you can swap into production.

**Everyday example:** the rented restaurant from the hosting list. The landlord looks after the ovens and the wiring. You bring the recipes.

**Azure App Service** on Linux with the Node runtime is the "managed kitchen". You give it your built app, and it runs `node server.js` for you:

- **Startup command**: `node server.js`, set in the app's configuration.
- **`PORT`**: App Service tells your app which port to use through the `PORT` environment variable. The standalone `server.js` reads it. Set `HOSTNAME=0.0.0.0` so the server listens on all network addresses.
- **Prebuilt deploys**: build in CI. Zip the standalone folder (with `.next/static` and `public` copied in) and deploy the zip. Set `SCM_DO_BUILD_DURING_DEPLOYMENT=false` so App Service does not build it again.
- **Health check**: point App Service's health check at `/api/health`. The load balancer stops sending traffic to unhealthy instances.
- **Deployment slots**:
  - Deploy to a `staging` slot, warm it up and test it, then **swap**.
  - The swap is the release. Swapping back is the rollback (undo).
  - Mark settings that belong to one environment as **slot settings** ("sticky"). Then they stay with the slot and do not move with the code.

When you swap real kitchens, everyone can see it. A slot swap is silent. It moves the code *and* all settings that are not sticky, as the war story below shows.

**A real example: which settings move?** For the small sign-up site:

| Setting | Sticky? | Why |
|---|---|---|
| `PULSE_API_BASE_URL` | Yes | Staging must keep calling the staging API |
| Key Vault references for secrets | Yes | Each slot reads the secrets of its own environment |
| `DEPLOYMENT_ID` | No | It belongs to the build, so it moves with the code |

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

> **Limits:** a swap moves all users at once. App Service can also send a percentage of production traffic to a slot. A cookie keeps each browser on one side. But it gives less control than Container Apps revisions. Check the docs before you use it for canaries (testing a release on a few users first).

**Special cases:**

- **Warm-up before swap.** App Service calls the slot before it swaps. A setting for a custom warm-up path (`WEBSITE_SWAP_WARMUP_PING_PATH`, check the docs) lets you point it at `/api/health`.
- **A build on the server.** If you forget `SCM_DO_BUILD_DURING_DEPLOYMENT=false`, App Service runs `npm install` on your prebuilt zip. This is slow and sometimes gives a different result.

### Container Apps: the container route

**In plain English:** Container Apps runs your image. It keeps each deploy as a numbered revision, and you can split traffic between revisions.

**Everyday example:** a shipping container. The same sealed box goes on the ship, the train and the lorry. So what you checked at the port is what arrives.

The box is the same everywhere, but the place where it lands is not. Each revision gets its own environment variables and secrets. So "same image" does not always mean "same behaviour".

**Azure Container Apps (ACA)** runs your Docker image on a platform that Azure manages. PulseStream Web runs here because Manoj wants three things:

- **One build that never changes.** The image that Swati tests is exactly the same, byte for byte, as the image in production.
- **Revisions.** Every deploy creates a new **revision** (a fixed copy of the image plus its configuration).
  - In **multiple-revision mode**, several revisions run side by side. You choose how to split traffic, for example 90% to the stable one and 10% to the new one.
  - To roll back, you move the traffic back.
  - You can also give a revision a **label**. This gives it a fixed URL, so you can test it before any real traffic reaches it.
- **Scale rules.** Add copies based on the number of HTTP requests at the same time (say, 50 per replica, where a replica is one running copy). Set a minimum number of replicas. Then the first viewer after a quiet night does not wait for a cold start.

A **multi-stage Dockerfile** keeps the final image small. One stage installs dependencies and one builds. The last stage copies only the standalone output into a small Node.js image. It runs as a user without admin rights. You will see it in the production code.

**A real example: one canary** (illustrative numbers).

1. Revision `r4e1d9c0` starts at 0% of traffic and gets the `candidate` label.
2. It passes `/api/health` and the basic Playwright tests.
3. Then it takes 10% of traffic.
4. After 30 minutes, its error rate is the same as the stable revision. INP p75 (a measure of how fast the page reacts) has not changed.
5. So a second approval moves it to 100%.

If errors had doubled, the rollback was the same command, with the old revision at 100%.

> **Limits:** traffic splitting sends *requests*, not users, to revisions. So one viewer can reach both versions in one visit. This is version skew on purpose. `deploymentId` and kept assets handle it (below). With containers, you also own the image, so updating the base image is your job.

**Special cases:**

- **If you run the workflow again for the same commit**, it uses the same revision suffix `r<sha>`, and Container Apps rejects the duplicate. Add the run attempt number to the suffix, or skip this step if the revision exists.
- **Zero minimum replicas** saves money, but the first viewer after a quiet night waits for a cold start. Production keeps at least two.

### Blob static website plus Front Door

**In plain English:** a storage account can send out files by itself. PulseStream uses one to keep old JavaScript files for a long time.

**Everyday example:** a library keeps last month's editions on a back shelf, so readers who are halfway through can finish. A library knows who borrowed what. The archive doesn't. It keeps everything for 30 days, because it cannot know which tabs are still open.

Azure Storage can serve a container (a folder of files) as a **static website**. Alone, it is very basic: no sign-in, no PR previews, no routing rules. But behind Front Door, it is very useful for one job: an **asset archive** that does not delete old files on deploy.

"So we keep 30 days of old files that nobody needs?" asks Mohan.

"Files that somebody may still have open," says Manoj. "On Tuesday, Priya's team needed exactly one of them."

A **lifecycle management** rule deletes them after N days. PulseStream uses this for PulseBoard's `/assets/*`, as the version-skew section shows.

**A real example: Tuesday again.**

- At 16:02 the workflow uploads the new assets to the archive *before* the new `index.html` goes live.
- At 16:04 a tab from the morning asks for `RevenuePage-8c1d2e7a.js`.
- Front Door sends `/assets/*` to the archive. The archive still has the file.
- The answer is `200`, and the creator notices nothing.

> **Limits:** the archive holds only what you uploaded. So the first release after you set it up has no old files behind it. Also, a static website address is public. Put nothing there that is not already in a public bundle.

### Azure Front Door in front of everything

**In plain English:** Front Door is the one public entrance to both apps. It handles TLS (encryption), keeps copies of files that are safe to share, blocks attacks and sends each path to the right server. Since May 2026 it uses unicast routing: DNS sends each user to a nearby Azure location.

**Everyday example:** the entrance of a building. There is a guard (the WAF), a cloakroom (the cache) and signs to each floor (routing). The cloakroom can freely give out identical coats.

It must never give out someone's personal bag. A cloakroom worker can see whose bag it is. A cache cannot, unless headers tell it.

**Azure Front Door** (Standard or Premium) is the global entry point. It does TLS, caching close to users, compression, a **web application firewall (WAF)** and routing by path to different origins (the servers behind it).

Ritu owns it. For network basics, see [Networking](#sd-networking). To see how Front Door works with API Management and the BFF, see [Gateways and BFF](#services-gateways).

The tiers, in short:
- **Standard**: custom WAF rules.
- **Premium**: adds Microsoft-managed WAF rule sets, bot protection and **Private Link** to origins.
- **Front Door (classic)** stops on **31 March 2027**. If anything still uses it, you must move before that date. It is not optional.

The caching rules that matter for React apps:

| Path | `Cache-Control` | Why |
|---|---|---|
| `/assets/*` (Vite), `/_next/static/*` (Next.js) | `public, max-age=31536000, immutable` | The name contains a content hash, so it changes when the content changes |
| `index.html`, SPA routes | `no-cache` (check with the server every time) | It points to the current release |
| `/config.json`, `/version.json` | `no-store` | Must show the current deployment at once |
| Dynamic Next.js pages | Next.js sends `private, no-cache, no-store, max-age=0, must-revalidate` | HTML made for one user must never be shared |
| `/api/*`, `/api/bff/*` | `private, no-store` | Personal data |

Next.js adds the immutable header to its hashed assets itself, and the docs say you cannot change it. In Front Door, **turn on caching only for the asset routes**. Keep it off for HTML and APIs, even if they "look" static. Turn on **compression** for JavaScript, CSS, SVG and JSON.

**A real example: one PulseBoard load, after the fix.**

- The browser asks for `index.html`. It is not cached close to the user. The server checks it, and it is only a few hundred bytes.
- Then it needs about 41 hashed assets. A returning creator's browser already has them as `immutable`. So it sends no requests for them.
- Before the fix, the browser sent 41 requests to ask "has this changed?". Each one was a full trip over hotel Wi-Fi.

> **Limits:** Front Door caches what its route and the server's headers allow. It does not know which HTML is personal. You clear the cache path by path, and it takes some time. So a mistake in a caching rule can continue after you undo it. The WAF also blocks real users until you tune it (the gift-message war story).

**Special cases:**

- **Query strings and the cache key.** When `deploymentId` is set, Next.js adds `?dpl=` to asset URLs. Decide if the route keeps a separate copy for each query string. If not, two releases may share one cached file.
- **Traffic sent directly to the server** skips the WAF completely. Let servers accept only Front Door traffic (`X-Azure-FDID` on SWA, access restrictions or Private Link elsewhere).

> **Small challenge:** During a busy Mega Drop, someone suggests turning on caching for `/*` in Front Door "for an hour, to protect the server". What is the worst that can happen?

<details><summary>Answer</summary>

Personal HTML gets cached and sent to strangers. One creator's revenue page or account details are shown to another person. This is exactly the war story at the end of this chapter.

Instead:

- Cache only hashed assets.
- Add more server capacity.
- If you must cache HTML, cache only pages that are really public, and the server must mark them as public.

</details>

> **Watch out!** Thursday's "slow every afternoon" was partly a caching problem. A SWA route that was too wide set `Cache-Control: no-cache` on `/*`, *including* hashed assets. So every PulseBoard load sent 41 requests to check files that could never change. On a fast office network this cost 200 ms. On a busy afternoon mobile network it cost seconds. Real-user monitoring found it in one day.

### Next.js caching when you run more than one instance

**In plain English:** each Next.js server keeps its own cache. With three servers, you have three caches, and they can disagree.

**Everyday example:** three branch libraries, each with its own notice board. You pin a new notice in one branch. The other two still show last week's notice. Library visitors usually go to one branch. But your viewers' requests go to different replicas each time.

By default, Next.js keeps its server cache (ISR pages, cached data) **in memory and on the local disk of each instance**. That is fine for one instance. With three Container Apps replicas, each one has its own copy.

A `revalidateTag` call (mark this data as old) on replica 1 does not clear the copy on replica 2. So viewers see different versions of a creator profile, depending on which replica answers.

The Next.js self-hosting guide explains the fix. You write a **custom cache handler** and:

- store entries where all instances can reach them (such as Redis);
- turn off the default in-memory cache;
- limit the size of the store;
- serialise (turn into storable text) entries correctly;
- keep one shared list of tags, so clearing reaches every instance.

For `"use cache"` (Cache Components), there is a separate `cacheHandlers` option. These APIs are still changing, so read the guide for your version before you build one.

Two more settings for many instances, from the same guide:
- **`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`**: Next.js encrypts the variables that a Server Action captures, with a different key for each build. During a canary, two builds serve the same users. So set one fixed key. Then one build can decrypt what the other encrypted. Treat the key as a secret. Never pass it as a Docker `ARG`, because anyone can see it in the image history.
- **`deploymentId`**: turns on version-skew protection (next section).

For PulseStream's public pages, Ritu's view is simple: "Let Front Door cache what is public and hashed. Keep HTML dynamic. Do not make Next.js instances agree with each other unless you must."

**A real example: Priya edits her bio.**

1. The Server Action runs on replica 1 and calls `revalidateTag` for her profile.
2. A viewer refreshes three times and reaches replicas 1, 2 and 3 in turn.
3. They see: new bio, old bio, old bio.
4. This lasts until replicas 2 and 3 reach their own refresh time.

With a shared cache handler, all three read one entry and one list of tags. So every refresh shows the new bio.

> **Limits:** a shared cache adds one more network call and one more thing that can fail. If Redis is slow, every cached read is slow. Build one only when replicas really must agree.

**Special cases:**

- **Adding a replica adds an empty cache.** Its first requests find nothing in the cache and call the APIs. A minimum number of replicas and a warm-up path make this spike smaller.
- **State kept in a `Map`** (rate limits, sessions) has the same problem as the cache. Move it to a shared store.

### Chunk-load errors and version skew

**In plain English:** open tabs keep running yesterday's code after you deploy today's code. Everything that old tab asks for must still work.

**Everyday example:** a restaurant prints a new menu during dinner. A guest with the old menu orders dish 14, which no longer exists. A waiter can explain and suggest dish 15. A browser only shows a white screen.

**Version skew** means the browser runs code from release N, but the server has moved to release N+1. Here is Tuesday's crisis, step by step:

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

The defences, from the cheapest to the most complete:

1. **Return a real 404 for missing assets.** Exclude `/assets/*` from `navigationFallback`. The error is now honest, and the next defences can recognise it.
2. **Keep old assets.** Two hashed files never have the same name, so keep old ones for some days. PulseStream uploads each release's `assets/` to a Blob static website with a 30-day lifecycle rule. Front Door sends `/assets/*` there. So an old tab can still load its chunk after the deploy.
3. **Retry, then reload once.** Wrap `lazy()` imports.
   - On a chunk-load error, retry once. Then reload the page *once*. A flag in `sessionStorage` stops an endless reload loop.
   - The reload gets the new `index.html` and the new chunk names.
   - Vite also sends a **`vite:preloadError`** event on `window` when a dynamic import fails. You can listen for it and reload.
   - Vite's docs say some browsers cache a failed import. So a simple retry may fail again. That is why reload is the last safety net.
4. **Tell users about new versions.** Check `/version.json` every few minutes. When it changes, show a small message: "A new version of PulseBoard is available. Refresh". This helps most on dashboards that stay open for a long time.

**Next.js has built-in skew protection, if you configure it.** The self-hosting guide says that when you set **`deploymentId`**:

- static asset URLs get a `?dpl=` parameter;
- page changes in the browser send an `x-deployment-id` header;
- when the server sees a different ID, Next.js does a **hard navigation** (a full page load) instead of changing pages inside the browser.

Component state is lost on that reload, so keep important state in the URL ([Chapter 9](#react-routing)). The same guide says that keeping old immutable assets available removes most asset skew by itself. Check the guide for the details of your version.

> **Aha!** During a canary, version skew is not an accident. It is the plan: two versions serve traffic at the same time. Everything above (kept assets, `deploymentId`, retry and reload) makes canaries safe for frontends.

**A real example: one old tab, all four defences.** A creator's tab from 09:00 clicks Revenue at 16:10:

| Defence in place | What happens |
|---|---|
| None (Tuesday) | `index.html` comes back as "JavaScript". White screen |
| Real 404 only | A correct error, but the screen is still broken |
| Plus kept assets | The old chunk loads from the archive. Nobody notices |
| Plus retry and reload, for an asset older than 30 days | One retry fails, the page reloads once, the new release loads |
| Plus the version message | The creator refreshes when they choose |

> **Limits:** kept assets fix *file* skew, not *contract* skew (the agreement between browser and API). The morning's JavaScript still calls the API in the morning way. For example, it still sends a field that Amit renamed at noon. So APIs must stay backward-compatible (still accept old calls) at least as long as you keep old assets.

**Special cases:**

- **The reload loses unsaved work.** A creator who is halfway through a Drop form loses it. Keep drafts in storage or the URL. For pages that stay open long, prefer the small message.
- **A service worker** that caches `index.html` keeps serving the old release after every deploy. If you add one, give it a version and plan how it updates.

> **Small challenge:** A creator goes on holiday and leaves a PulseBoard tab open for 35 days. The archive keeps assets for 30 days. They come back and click Audience. What happens, step by step?

<details><summary>Answer</summary>

1. The Audience chunk was deleted from the archive, so the request gets a real 404.
2. `lazyWithRetry` sees a chunk-load error. It retries once after 400 ms.
3. It fails again and calls `reloadOnce()`.
4. The page reloads, gets the current `index.html` and loads the current Audience chunk.

If the page already reloaded in the last minute, it does not loop. The error boundary shows a Refresh button.

</details>

### Runtime config: build once, deploy many

**In plain English:** build the app once. Tell it which environment it is in when it starts, not when it is built.

**Everyday example:** a theatre show on tour. The same set goes to every city. Each theatre prints its own extra sheet with local details. That sheet is as public as the set. So it can hold addresses, but never keys.

This is the trap behind Wednesday's problems. In Vite, `import.meta.env.VITE_API_BASE_URL` is not read while the app runs. At build time, Vite **replaces it with the text of the value**. So:
- Every environment needs its own build. So the files you tested are not the files you shipped.
- Anything in a `VITE_` variable is **public**. It is in the JavaScript file, and anyone with DevTools can read it.

Next.js `NEXT_PUBLIC_` variables work the same way. The Next.js docs say they are copied into the JavaScript bundle during `next build`. **`VITE_` and `NEXT_PUBLIC_` variables are always public.** Never put a secret in one.

The fix is **runtime configuration**: build once, then set the values for each environment *when you deploy or when the app runs*.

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
| **`config.json` written at deploy** | The deploy job writes `dist/config.json` before upload. The app loads it before it first draws the screen | Static SPAs on SWA or Blob (PulseBoard) |
| **Config endpoint** | The app asks its backend for `/api/config` | SPAs with a backend that knows the environment |
| **Server-injected** | The server adds a JSON `<script type="application/json">` block to the HTML | Server-rendered apps (take care with CSP and escaping) |
| **Server reads env at request time** | Server Components read `process.env` and pass values as props | Next.js: one image moves through every environment |

For Next.js, the self-hosting guide shows that reading `process.env` during *dynamic* rendering (drawing the page for each request) reads the variable at runtime. The guide says this "allows you to use a singular Docker image that can be promoted through multiple environments".

So PulseStream Web stops using `NEXT_PUBLIC_` variables for values that differ between environments. Server Components pass those values instead.

**Secrets stay on servers.** API keys, client secrets and connection strings are kept in **Key Vault** (Azure's secret store).

- App Service reads them through **Key Vault references** in app settings (`@Microsoft.KeyVault(SecretUri=...)`).
- Container Apps reads them through secrets that point to Key Vault, using a managed identity (an Azure account for the app, with no password).
- The CSV export key moved behind Amit's API.
- The bundle got a lint rule: only the config module may read `import.meta.env`.

> **Watch out!** The Application Insights connection string reaches the browser on purpose. The browser must know where to send telemetry (measurement data). Treat it as public. Someone could use it to send junk data, but not to read your data. Real secrets never go near the browser.

> **Try this yourself:** Run `npx vite build`, then search the output. `grep -r "VITE_" dist/assets` will not find the variable *names*, because Vite replaces them. Search for a *value* that you know instead. Anyone on the internet can find every value that you find.

**A real example: commit `a1b2c3d` on its way to production.**

- One build produces `index-4f2a9c1e.js`.
- The preview job writes a preview `config.json` next to it. Staging writes a staging one.
- Production writes `{ "environment": "production", "apiBaseUrl": "/api", ... }`.
- Swati's Playwright tests and production both run the same `index-4f2a9c1e.js`.

Wednesday's 15:10 problem cannot happen, because no build knows about any environment.

> **Limits:** `config.json` costs one extra request before the first screen, on every load (it is `no-store`). It is exactly as public as the bundle. Moving a key from `VITE_` into `config.json` hides nothing.

**Special cases:**

- **`config.json` fails to load or is not valid.** The startup code shows the crash screen and does not guess an API address. This is on purpose.
- **Build-time values are still right for some things**: values that are the same in every environment, or flags whose unused code you want removed from the build. Keep those. A lint rule sends everything else through the config module.

### CI/CD with GitHub Actions and OIDC

**In plain English:** GitHub does not store an Azure password. Instead, the workflow proves who it is with a short-lived token that GitHub signs. Azure trusts only that exact repository and environment.

**Everyday example:** a day visitor badge, printed for one named visitor and one floor. This is better than a copy of the master key in someone's drawer. But the badge is only as limited as the rule you write. If you trust "any branch", every branch gets a badge.

In the old way, a pipeline deployed to Azure with a stored secret. This was a **service principal secret** (the password of an app account) or a publish profile in GitHub. Secrets leak and expire at bad times. They also get copied to places that nobody remembers.

The modern way is **OpenID Connect (OIDC) federation**, where Azure trusts sign-in tokens from GitHub:
1. In Entra ID, you create an app registration (or a user-assigned managed identity) with a **federated credential**. It trusts tokens from GitHub for *this repository* and *this environment*.
2. The workflow asks GitHub for a short-lived OIDC token (`permissions: id-token: write`).
3. `azure/login` swaps it for an Azure access token. There is no stored secret to steal.

Give each identity the **least privilege** it needs (only the rights it must have). "Deploy to this Container App" is better than "Contributor on the subscription".

**A real example: who gets a token.**

- PulseBoard's production identity has one federated credential. Its subject (who it is for) is the repository plus `environment:production` (the exact format is in the OIDC docs).
- The `production` job asks for a token and gets one.
- A pull-request job runs without that environment. It asks too and is refused, because its token's subject does not match.
- A leaked workflow log contains nothing that anyone can use again.

> **Limits:** OIDC removes stored secrets, not extra rights. An identity with too many rights is still dangerous while its token lives. Also, the SWA deployment token in this chapter's workflow is still a stored secret.

**Special cases:**

- **Subject formats are different** for environments, branches, tags and pull requests. A credential written for `ref:refs/heads/main` will not match a job that also names an environment. Test each one.
- **Third-party actions run with your token.** Pin them to commit SHAs (the exact code version), as the workflow comments say.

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

**GitHub environments** (`staging`, `production`) have:

- their own variables and secrets;
- **required reviewers** (a person approves before production);
- branch rules (only `main` deploys to production).

The Static Web Apps deploy action signs in with a **deployment token**, stored as an environment secret. Check Microsoft Learn for the newer option that uses GitHub to authorise the deployment.

**Azure DevOps option.** Azure Pipelines does the same with:

- **workload identity federation** service connections (OIDC, no secrets);
- **environments** with approvals and checks;
- YAML pipelines with many stages.

Choose the one your company already uses. The rules are the same: build once, use OIDC, require approvals, and move the same build forward.

### Zero-downtime: slots and revisions

**In plain English:** a deploy should not interrupt anyone. A rollback should be one quick step that you have practised.

**Everyday example:** changing a train's engine at a station while passengers stay in their seats. During a canary, it looks stranger: for a short time, part of the train runs on the old engine and part on the new one.

"How do we undo it?" Suresh asks that before every release, not after it.

"For PulseBoard, I deploy the previous build again," says Manoj. "For PulseStream Web, I only move the traffic back."

[Zero-downtime deployments](#services-deployments) explains the methods in detail. For frontends, read the last column first:

| Platform | Mechanism | Release | Rollback |
|---|---|---|---|
| Static Web Apps | All content switches in one step, PR previews | Deploy to production | Deploy the previous build again |
| App Service | Deployment slots | Swap staging into production | Swap back |
| Container Apps | Revisions with traffic weights | Move traffic 0 → 10 → 100% | Move traffic back to the old revision |

Rules for frontends:
- **Warm up before traffic.** A production Next.js instance does not compile code while running. But a new one still has to fill caches and open connections. Slots warm up during the swap. Revisions should pass readiness checks first.
- **Assets must live longer than the release.** During a canary, the assets of both versions must be available (see version skew).
- **Server Actions across versions.** An old page may call an action ID that the new build does not know. `deploymentId` causes a full reload. A fixed encryption key helps different builds decrypt each other's data.

**A real example: three rollbacks, timed** (illustrative).

- Container Apps: move the traffic back, under a minute.
- App Service: swap back, one or two minutes.
- Static Web Apps: deploy the previous build again, a few minutes. So PulseBoard keeps the last 30 days of builds.

> **Limits:** the frontend can only roll back safely if the API and database still accept requests from the old version. Database changes must first add the new shape and remove the old one later (expand, then contract). If not, a rollback breaks the data. For example, the new release deletes a column, and the old release still looks for it.

### Observability: real-user monitoring with Application Insights

**In plain English:** RUM measures what real users experience in their browsers. Server dashboards cannot see this.

**Everyday example:** server metrics tell you how fast the kitchen cooks. **Real-user monitoring** tells you what the meal was like when it reached the table: on Geeta's cheap phone, on weak mobile data, at 4 pm.

The **Application Insights JavaScript SDK** (a ready-made library) runs in the browser. It collects page views, `fetch`/XHR calls, errors, and your own events and measurements. Microsoft's React plugin adds React helpers: an error boundary that reports errors, a context provider and hooks such as `useTrackEvent`.

When this was written, Microsoft Learn listed the packages `@microsoft/applicationinsights-web` and `@microsoft/applicationinsights-react-js`. Check the current names and versions before you install.

Three things turn this data into answers:

1. **Link browser and API calls.** In W3C mode, the SDK adds a `traceparent` header (a tracking ID) to requests. So you can follow a slow browser request into the server steps that handled it, all in one view.
   - Calls to another domain need `enableCorsCorrelation` and a list of allowed domains. Your API's CORS rules must also allow those headers.
   - Calls to the same domain (such as PulseBoard's `/api/*`) need nothing extra.
2. **Send Core Web Vitals.** The SDK's page timings are older than Core Web Vitals. Use the small `web-vitals` library to measure them the way Chrome does. Send them with the page and release attached:
   - **LCP** (largest contentful paint): when the biggest content appears;
   - **INP** (interaction to next paint): how fast the page reacts;
   - **CLS** (cumulative layout shift): how much things jump around.

   In Next.js, `useReportWebVitals` from `next/web-vitals` gives you the same numbers.
3. **Tag everything with the release.** Add a cloud role name (`pulseboard-web`) and the release version to every item. Then one query can compare "before and after the deploy".

```mermaid
flowchart LR
  Browser["Browser"] -->|"traceparent header"| AFD["Azure Front Door"]
  AFD --> ACA["Container Apps<br/>Next.js BFF"]
  ACA -->|"traceparent"| API["PulseStream APIs<br/>ASP.NET Core"]
  Browser -.->|"page views, Web Vitals, errors"| AI["Application Insights"]
  ACA -.->|"OpenTelemetry"| AI
  API -.->|"OpenTelemetry"| AI
```

On the server, Next.js runs startup code from an `instrumentation.ts` file. You set up OpenTelemetry (a standard for traces and metrics) there. Microsoft's **Azure Monitor OpenTelemetry Distro** for Node.js sends those traces to Application Insights (check the current package name and setup). For the full picture, see [Observability](#services-observability).

**Privacy and cost.** In many countries, browser telemetry is personal data.

- If your privacy rules require it, turn off SDK cookies until the user agrees.
- Never log tokens or what users type into forms.
- **Sample** (keep only a part, say 25% of sessions in production), so you pay only for what you need.

When RUM started on PulseBoard, the first week's numbers explained Thursday completely:

- LCP p75 was 1.9 s on desktop and 6.8 s on mobile.
- Each load asked about 41 assets again and got `304 Not Modified`.
- After the cache headers were fixed, mobile p75 was under 2.5 s.

Unhappy diners complain. Most users with a slow page just leave. So you must measure and not wait for complaints.

> **Limits:** RUM sees only users whose browsers load the SDK and who agree to it. Ad blockers often block the address that receives the data. Sampling drops some sessions on purpose. So RUM is a large sample, not a count of everyone. For example, a creator whose ad blocker stops the SDK is missing from every number.

**Special cases:**

- **LCP is measured only on full page loads.** In an SPA, moving to another page after the first load gives no new LCP. Measure page change times with your own metrics. Also use INP, which covers the whole visit.
- **Averages hide phones.** Mobile p75 was 6.8 s while desktop p75 was 1.9 s. Always split by device type before you decide anything.

### Feature flags with Azure App Configuration

**Deploy is not release** (see [Zero-downtime deployments](#services-deployments)). Feature flags let PulseStream deploy the new Revenue chart switched off. Then it releases it to 5% of creators, then to Priya's team, then to everyone. It can be switched off in seconds without a deploy, like the bio kill switch (emergency off switch) from [Chapter 15](#react-security).

**In plain English:** with a feature flag, you ship code that is switched off. Later you turn it on for some users, then for all, without another deploy.

**Everyday example:** the light control board in a theatre. All lights are wired before opening night. The operator turns each one on when needed, or sets it to 5%. An unused wire causes no harm, but an old flag does. So each flag gets a date to remove it.

**Azure App Configuration** stores feature flags with targeting rules (percentages, users, groups) and time windows. For a frontend, the question is *where to check them*:

- **Do not send the flag rules to the browser.** The rules show unreleased features, internal group names and sometimes lists of user IDs.
- **Check them on the server or in a BFF endpoint**, and send the browser only the results: `{ "newRevenueChart": true }`.
  - PulseStream Web checks flags in Server Components.
  - PulseBoard calls `/api/flags`. Amit's API checks them with the .NET feature-management library.

Where the rules are stored, and where they are checked, for both apps:

```mermaid
flowchart LR
  ac["Azure App Configuration<br/>flags and targeting rules"]
  subgraph SRV["Evaluated on a server"]
    sc["PulseStream Web<br/>Server Components"]
    api["Amit's API<br/>.NET feature management"]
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

This is only an outline of the Next.js side. The package names and APIs below matched Microsoft's JavaScript feature-management libraries when this was written, so check the current docs:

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

**A real example: the new Revenue chart.**

- Week 1: 5% of creators. They are chosen by user ID, so each creator sees the same chart on every visit.
- Week 2: also Priya's team, as a named group.
- Week 3: everyone.

On day 4, a rounding bug appears for creators who use euros. The flag goes to 0% in seconds, the fix ships, and the rollout continues.

> **Limits:** a flag checked on the server makes that response personal, so it must never be cached at the edge (close to users). For example, one cached answer for Priya's team would show the new chart to every creator. Every flag also creates two code paths. Remove it when the rollout is done.

**Special cases:**

- **App Configuration cannot be reached.** Decide the default (usually "off"). Make the provider use it, so the page does not fail.
- **Refresh delay.** Providers reload flags at a fixed interval. So a kill switch works within that interval, not at once. Know this number before you need it.

### Cost thinking (without prices)

**In plain English:** a cloud bill grows for a few simple reasons. If you know them, next month brings no surprise.

**Everyday example:** home bills. Some are fixed charges that you pay even if you use nothing (replicas that are always on). Others depend on use (data transfer, telemetry). And here you can even change the meter: one sampling setting can halve one bill overnight.

Prices change and depend on your contract, so this chapter gives none. Instead, know what **drives** cost:
- **Always-on servers**: App Service plan size and instance count, and Container Apps minimum replicas. A minimum of 2 replicas gives safety and no cold starts, and it costs money every hour.
- **Static hosting plan**: SWA Free or Standard. Custom sign-in, linked backends, `forwardingGateway` and network features need Standard.
- **Front Door**: the tier (Premium for managed WAF rules and Private Link), requests and data transfer. Good caching lowers the load on your servers *and* the cost.
- **Telemetry data**: Application Insights charges by data volume. Sampling and dropping useless data matter more than any other setting.
- **Environments**: PR previews, staging slots and canary revisions are cheap safety, until there are 40 forgotten ones. Delete them automatically.
- **CI minutes**: Playwright tests in several browsers add up. Split them into parallel parts, and run all browsers only on `main`.

In the design review, ask "what does this cost per month with our traffic?". Then check with the Azure pricing calculator.

> **Limits:** the cheapest setup is rarely the right one. Zero minimum replicas save money, but the first viewer waits for a cold start. Make each saving a clear decision, and write down what you lose.

## Trade-offs and anti-patterns

Every choice here was a good idea for somebody. The row *When NOT to use* says where it stops being one.

### Hosting options

"Container Apps can do the most," says Rohan. "So let's put PulseBoard there, too."

"Then somebody looks after a Dockerfile and an image, only to hand out a folder of files," says Manoj. "Find the row *When NOT to use*. It says: too much."
| | Static Web Apps (SPA) | SWA hybrid Next.js | App Service (Linux, Node) | Container Apps | Blob static website + Front Door |
|---|---|---|---|---|---|
| **Why** | Made for static apps | Next.js in one click | A Node runtime that Azure manages | Containers, revisions, traffic split | Full control of static files and how long you keep them |
| **When to use** | Vite SPAs, docs sites | Prototypes, small sites | Next.js when the team prefers PaaS (managed platform) to containers | Large Next.js apps, canaries, many services | Asset archives, simple public sites |
| **When NOT to use** | You need SSR | Apps that earn money, apps near 250 MB, apps that need linked APIs | You need to split traffic by revision | A tiny static site (too much) | You need sign-in, PR previews or routing rules |
| **Pros** | Sign-in, previews, headers, linked backends, simple | Little setup | Slots, health checks, Key Vault references, well known | Images that never change, revisions, labels, scale rules | Cheap, simple, lifecycle rules |
| **Cons** | Static only. Some features need Standard | **Preview**, size limit, missing features | A slot swap moves all users at once. Zip deploys need care | You must look after the Dockerfile and the image | No app features. Needs Front Door for a good setup |

### Runtime config approaches

"In which column do I test the same files that we ship?" asks Swati.

"In all of them, except the first," says Manoj.

"And where do I put the export key?" asks Rohan.

"In none of the first three. What the browser gets, everybody gets. A key stays on the server."
| | Build-time env (`VITE_`, `NEXT_PUBLIC_`) | `config.json` at deploy | Config endpoint | Server reads env at request time |
|---|---|---|---|---|
| **Pros** | No cost at runtime. Unused flag code is removed | Build once. Simple | Can be different for each user or customer | One image everywhere. No extra request |
| **Cons** | One build for each environment. Values are public | One extra request before the first screen | Needs a backend | Only for code that runs on the server |
| **Use for** | Values that are the same in every environment | SPAs on static hosts | SPAs with a BFF | Next.js Server Components |

### Version-skew defences

| | Real 404 for assets | Keep old assets | Retry + reload once | New-version message | Next.js `deploymentId` |
|---|---|---|---|---|---|
| **Cost** | One config line | Storage + a Front Door route | A small helper | A hook that checks on a timer | One config line |
| **Fixes** | The confusing "HTML instead of JavaScript" error | Most chunk-load errors | The rest, at the price of one reload | Tabs that stay open and get old | Skew in assets, actions and page changes |

### Common mistakes

- **Secrets in `VITE_` or `NEXT_PUBLIC_` variables.**
- **Building once for each environment**, so you do not ship what you tested.
- **`navigationFallback` without `exclude`**, which turns a missing JavaScript file into HTML.
- **Deleting old assets on deploy** while tabs are open.
- **Caching HTML** close to users, or caching `/api/*` because "the response looks static".
- **One `Cache-Control` rule for everything.** It is either too long (old `index.html`) or too short (files that never change get checked again).
- **Running checkout on a preview feature** without knowing that it is a preview.
- **Long-lived service principal secrets** in CI instead of OIDC.
- **Environment settings that are not sticky**, so a swap takes staging's API URL into production.
- **Caches, sessions or rate limits kept in a `Map`** in a Next.js app with many instances.
- **No RUM**, so "it is fast on my machine" is the only speed data.
- **Sending raw feature-flag rules** to the browser.

> **Legacy vs modern** (old way and new way):
>
> - Create React App used `REACT_APP_` variables. They were set at build time, exactly like `VITE_`. It served `build/` with `serve -s`. CRA is deprecated (no longer recommended, February 2025). Vite is the usual replacement ([Chapter 17](#react-architecture) covers the move).
> - Next.js `next export` became `output: "export"`. In Next.js 16, `middleware.ts` became `proxy.ts`.
> - On Azure, OIDC federation has replaced publish profiles and stored service principal secrets.
> - Front Door (classic) retires on 31 March 2027. Standard and Premium replace it.

> **Legacy vs modern:** Do you know Angular? Angular's `environment.ts` file replacement also happens at **build time**. It is the same trap as `VITE_` variables. The fix is also the same: a `config.json` loaded before the app starts. Nuxt, SvelteKit and Remix also keep public and private runtime config apart in similar ways.

**How to choose.**

- Static SPA: use Static Web Apps, with real 404s for assets, immutable caching and a runtime `config.json`.
- Next.js with SSR, RSC or Server Actions: use Container Apps (for containers, revisions and canaries) or App Service (for a managed Node runtime and slots). Use `output: "standalone"`, `deploymentId` and secrets from Key Vault.
- Put Front Door (Standard or Premium) in front of both. Cache only files with a hash in the name. Do not cache HTML or APIs. Turn on the WAF.
- Deploy with GitHub Actions and OIDC. Build once and test exactly what you ship.
- Watch real users with Application Insights.

## The production code

These are the files behind the chapter, from PulseBoard's rule book to the numbers from real phones.

> [!TIP]
> Practise a rollback before you need it. It should be one quick step.

All code is for Vite 8 (PulseBoard), Next.js 16.4.x (PulseStream Web, use the latest patch) and React 19.3. Where infrastructure code says "shape only", you see only the structure. Check property names and versions in the current docs.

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
- **Order matters**: the routes open to everyone (`/assets/*`, `/config.json`, `/login`) come before the catch-all that needs sign-in. The bundle is public anyway. That is one more reason it must never contain secrets.
- The client ID and secret are read from **app settings**. Only their *names* are listed here. The values are never in source control.
- `/*` gets `no-cache`. But `/assets/*` matches first, so hashed files keep their one-year immutable caching. The wrong order was Thursday's bug.
- For creators, use the issuer from PulseStream's Entra External ID tenant, and check Microsoft Learn for the right format.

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

Next.js 16 needs Node.js 20.9 or later. PulseStream uses the current LTS (long-term support) image. To check locally that the image starts and `/api/health` answers, run `docker build --build-arg DEPLOYMENT_ID=$(git rev-parse --short HEAD) -t pulsestream-web .`.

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

The archive step uses the OIDC identity. It needs only the **Storage Blob Data Contributor** role on that one storage account. A lifecycle management rule on the account deletes archived assets after 30 days.

### 6. GitHub Actions: PulseStream Web to Container Apps with a canary

Here is the life of one revision in this workflow, with its two approvals:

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

Notes on this outline. Check all of them in the current `az containerapp` docs:
- The app runs in **multiple-revision mode** (`az containerapp revision set-mode --mode multiple`, set once). Traffic is given to named revisions. If the traffic table still says "latest revision, 100%", set a fixed weight on the current revision before the first canary. If you do not, the `STABLE` lookup finds nothing.
- Revision names look like `app--suffix`, and label URLs look like `app---label.environment-domain`.
- If the app accepts traffic only from Front Door, run the basic tests from inside the network, not from a GitHub-hosted runner.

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

Custom domains and certificates are left out to keep the outline short. In the real template, each route lists its custom domain, and `linkToDefaultDomain` is usually turned off for production.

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

`AppInsightsContext` is a normal React context, so React 19's `<Context value>` syntax works. If your version of the plugin exports something else, use `AppInsightsContext.Provider` as Microsoft's docs show.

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

The `.then(...)` turns a **named** export into the `default` shape that `lazy()` expects. So feature modules can keep named exports.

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

On PulseStream Web, the server sets up the Azure Monitor OpenTelemetry Distro in `instrumentation.ts`:

```ts
// instrumentation.ts  (PulseStream Web; shape only: check the Azure Monitor OpenTelemetry docs)
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
    const { useAzureMonitor } = await import("@azure/monitor-opentelemetry");
    useAzureMonitor(); // reads the connection string from the environment
  }
}
```

A Kusto query (a query on the log data) that Suresh pinned to the PulseBoard dashboard. It compares releases:

```kusto
customMetrics
| where name startswith "webvitals."
| extend release = tostring(customDimensions.release), route = tostring(customDimensions.route)
| summarize p75 = percentile(value, 75), samples = count() by name, release, route
| order by name asc, release desc
```

### Production guardrails

- [ ] **One build per commit**, moved without changes through preview, staging and production. Values for each environment come from `config.json` (SPA) or server environment variables (Next.js).
- [ ] **No secrets in `VITE_` or `NEXT_PUBLIC_` variables.** A lint rule blocks `import.meta.env` outside the config module. CI searches the built bundle for known secret patterns.
- [ ] Secrets are kept in **Key Vault** and read through managed identities and Key Vault references.
- [ ] `navigationFallback` **excludes** `/assets/*`, `config.json` and `version.json`.
- [ ] Hashed assets: `public, max-age=31536000, immutable`. HTML: `no-cache`. Config, version and APIs: `no-store`. Front Door caches only the asset routes.
- [ ] **Old assets stay after a deploy** for at least 30 days (asset archive or similar).
- [ ] Every `lazy()` route uses `lazyWithRetry`. `vite:preloadError` is handled. Dashboards that stay open long show a "new version available" message.
- [ ] Next.js sets `deploymentId` for each build. Apps with many instances use one fixed Server Actions encryption key, and a shared cache handler where caches must agree.
- [ ] Production Next.js runs on **App Service or Container Apps**, not on a preview feature. It uses `output: "standalone"`, a non-root image (no admin rights), health checks and at least two instances.
- [ ] **Front Door Standard or Premium** is in front of both apps. The WAF starts in Detection (only logs), then moves to Prevention (blocks) after tuning. SWA requires the `X-Azure-FDID` header. Nothing uses Front Door (classic), which retires on 31 March 2027.
- [ ] CI signs in with **OIDC federated credentials**, limited to one environment and the least privilege. Actions are pinned to commit SHAs.
- [ ] Production deploys need **required reviewers**. Canaries move 10% → 100% only after the dashboards look healthy. Rollback is one command and has been practised.
- [ ] Slot settings that are different in each environment are marked **sticky**.
- [ ] PR preview environments are closed automatically, and protected if they show real data.
- [ ] **Application Insights** runs in the browser with the React plugin, W3C correlation, Web Vitals tagged with the release, sampling and cookies that respect consent.
- [ ] Feature flags are checked **on the server** (Server Components or a BFF endpoint). The browser gets only the results.
- [ ] Every app has `/version.json` or `/api/health`, which shows the live build ID.

## War stories

A cache rule, a box that nobody ticked, an apostrophe. None of the three looked dangerous.

> **Production war story: the cache that showed strangers your account.** Ten years ago, during a busy holiday sale, a large online games store changed its cache settings. It needed to handle a flood of traffic. For a short time, pages that should never be cached, such as account pages, were cached. Other people received them and saw users' details. This happens again every few years somewhere. A CDN rule is made wider under pressure, and personal HTML becomes shared HTML. PulseStream's rule: Front Door caches **only** paths with hashed filenames. Next.js marks dynamic pages `private, no-store`. Ritu's Bicep cannot be merged with a cached `/*` route unless a second person reviews it.

> **Production war story: the swap that took staging with it.** In year 4, the creator sign-up site ran on App Service. Its staging slot had `PULSE_API_BASE_URL` set to the staging API, and nobody had ticked "deployment slot setting". The swap moved the code *and* that setting into production. For 9 minutes, new creators signed up into the staging database. The rollback was a swap back and took seconds. Cleaning up 57 half-made creator accounts took two days. Since then, Manoj's Bicep marks every environment setting as sticky. The basic test also checks that `/api/health` shows the expected environment before the swap counts as done.

> **Production war story: the WAF that saw SQL everywhere.** It was the first morning with the managed WAF rules in **Prevention** mode. Checkout failed more often for a small group of viewers. All of them had typed a gift message with an apostrophe followed by a word like "or" ("it's or nothing!"). The SQL-injection rule (which looks for database attacks) thought it was an attack.
>
> The well-known lesson: run managed rules in **Detection** mode first. Read the logs for a week. Add small exceptions (here, the gift-message field on the checkout route). Only then switch to Prevention. Ritu now releases every WAF change in the same steps as code.

## Interview corner

You explain your release, and the interviewer nods. Then comes the real question: "And if it goes wrong?" So say in every answer how you would undo it.

**Q: How do you avoid chunk-load errors after deploying a React SPA?**
A:

- Return a real 404 for missing assets (leave them out of the SPA fallback).
- Keep old hashed assets for some days.
- Wrap `lazy()` imports: retry, then reload once.
- Handle Vite's `vite:preloadError`.
- Tell tabs that stay open about new versions.
- For Next.js, set `deploymentId`, so a version mismatch causes a full page load.

More in [Tier 2](#react-interview-tier2).

**Q: Why are `VITE_` and `NEXT_PUBLIC_` variables a problem for both security and deployment?**
A: Their values are copied into the JavaScript at build time. So they are public, and you must never put secrets in them. They also tie a build to one environment, so you do not ship what you tested. Use runtime config: `config.json` at deploy time for SPAs, and reading environment variables on the server for Next.js. See [Tier 1](#react-interview-tier1).

**Q: Where would you host a Next.js App Router app on Azure, and why?**
A: App Service (Linux, Node) or Container Apps with `output: "standalone"`, behind Front Door Standard or Premium. Hybrid Next.js on Static Web Apps is in preview. It has a 250 MB size limit and misses some features. Container Apps adds revisions and traffic splitting for canaries. App Service adds slots. Also talk about caching with many instances, the Server Actions encryption key and health checks. Practise this in [Tier 3](#react-interview-tier3).

**Q: Design the CI/CD pipeline for a React dashboard on Azure.**
A:

1. Lint, typecheck and unit tests.
2. One build.
3. A PR preview environment, with Playwright tests against it.
4. A production environment with required reviewers.
5. OIDC federated credentials instead of stored secrets.
6. Deploy the same build with a `config.json` for each environment.
7. Test `/version.json`.
8. Keep old assets.
9. Use Application Insights with release tags to compare before and after.

This is a good warm-up for [frontend system design](#react-interview-practical).

**Q: Your API dashboards are green, but users say the app is slow. What do you do?**
A: Add real-user monitoring: Application Insights in the browser, Core Web Vitals through `web-vitals`, and W3C trace links to the API. Split the data by device, page and release. Then check what servers cannot see: caching headers, bundle size, chunks that load one after another, third-party scripts and slow networks.

## Check your understanding

1. Why must `index.html` never be cached for long, when hashed assets can be cached for a year?

<details><summary>Answer</summary>

It is the only file that says which hashed files are current. If you cache it, browsers keep loading the old release. Hashed files never change, so caching them forever is safe.

</details>

2. A secret is moved from a `VITE_` variable into `config.json`. Is it safe now?

<details><summary>Answer</summary>

No. Every browser downloads `config.json`, just like the bundle. Secrets stay on servers, in Key Vault, behind an API.

</details>

3. What two settings make a missing chunk on Static Web Apps return a real 404?

<details><summary>Answer</summary>

`navigationFallback` must exist (for client routes), and its `exclude` list must include `/assets/*`. Then a missing asset file is not answered with `index.html`.

</details>

4. Three Next.js replicas, one `revalidateTag` call. Why do viewers still see old content?

<details><summary>Answer</summary>

Each replica has its own cache in memory and on disk. The call cleared only the replica it ran on. A shared cache handler with a shared list of tags fixes it.

</details>

5. PulseStream Web needs canaries with traffic splitting. App Service or Container Apps?

<details><summary>Answer</summary>

Container Apps. Revisions with traffic weights and labels give you a tested candidate, a 10% canary and a one-command rollback. App Service slots swap all users at once.

</details>

6. Dashboards show API p95 at 84 ms, yet creators say Revenue takes eight seconds. What do you add first?

<details><summary>Answer</summary>

Real-user monitoring: the browser SDK with Core Web Vitals, W3C correlation and release tags, split by device. Server metrics cannot see caching headers, bundle size or slow networks.

</details>

## Key takeaways

- Know what you are hosting. Vite builds **static files** with hashed names. Next.js with `output: "standalone"` builds a **Node.js server** (copy `.next/static` and `public` yourself).
- **Static Web Apps** fits the Vite SPA: `navigationFallback` (with `exclude`), routes, headers, roles, built-in Entra sign-in, PR previews and linked backends.
- **Next.js hybrid on Static Web Apps is in preview**, with a 250 MB limit and missing features. Run production Next.js on **App Service** or **Container Apps**.
- Put **Azure Front Door** (Standard or Premium) in front. Cache hashed assets as immutable. Never cache HTML or APIs. Compress, and run the WAF. Front Door (classic) retires on 31 March 2027.
- Several Next.js instances need a shared cache handler where caches must agree, one fixed Server Actions key across builds, and `deploymentId` for skew.
- A deploy breaks open tabs unless you keep old assets, return real 404s, retry and reload once, and tell users about new versions.
- **Build once, deploy many**: use runtime config, not build-time variables. `VITE_` and `NEXT_PUBLIC_` values are always public. Secrets stay in Key Vault.
- **GitHub Actions with OIDC**, environments and approvals. No downtime with slots or revisions. Rollback in one command.
- **Measure real users**: Application Insights in the browser with the React plugin, W3C correlation and Core Web Vitals tagged by release.
- Check **feature flags** on the server, and think about what drives cost before the bill arrives.

## Next steps

- [Chapter 17 · Architecture at scale and migrations](#react-architecture)
- [Chapter 15 · Frontend security](#react-security)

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
