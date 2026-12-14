---
title: Chapter 16 · Deploying Angular to Azure
track: Angular
date: 2026-12-01
summary: How QuickCart replaced hand-built, per-environment deploys with one immutable build promoted through GitHub Actions to Static Web Apps and Container Apps behind Azure Front Door, with runtime config, chunk-error recovery, safe rollbacks and real-user monitoring.
---

## In short

A deploy should be a **boring button**, not a 14-step wiki page. In this chapter QuickCart stops building on a laptop, stops baking API URLs into bundles, and stops finding out about browser failures from support tickets. You'll learn what `ng build` really produces, where each kind of Angular app belongs on Azure (Static Web Apps for the Admin SPA; App Service or Container Apps for the SSR storefront), how Azure Front Door caches it, why old tabs throw chunk-load errors and how to stop them, how to **build once and deploy many**, and how to see what real users experience with Application Insights.

## The crisis

**Year 4, week 30. Thursday, 15:30. Release day.**

Manav has two monitors and a cold cup of chai. The left one shows the runbook; the right one shows four terminal tabs with almost identical prompts. Behind him, Tarun's team is waiting for a refunds fix that support has been chasing for a week. Nothing about this afternoon feels risky. That's the risk.

Manav opens the wiki page "Storefront and Admin deploy runbook (v7)". It has **14 steps**. Step 3 says "build each environment separately". Every environment needs its own build because the API URLs live in `environment.staging.ts`, `environment.prod-eu.ts`, `environment.prod-us.ts` and `environment.prod-apac.ts`, and the CLI swaps them in at build time.

So Manav runs `ng build` four times on his laptop. Six minutes each. Then he zips each output and uploads it, deleting the old files first "to keep things clean".

**16:40.** Production EU is live. Manav moves on to US.

**16:52.** At a fulfilment centre, Gopal clicks **Refunds** in QuickCart Admin. His tab has been open since 07:00. Nothing happens. He clicks again. Nothing. The browser console, which Gopal never opens, says:

```text
TypeError: Failed to fetch dynamically imported module:
https://admin.quickcart.example/chunk-7QF3K2LM.js
```

Gopal's tab is still running **this morning's** `main.js`, which knows the refunds code lives in `chunk-7QF3K2LM.js`. That file was deleted at 16:40. Some other users see an even stranger error. The server's SPA fallback answered the missing `.js` request with `index.html`, so the browser complains that it expected a JavaScript module but got `text/html`.

**17:05.** Production US goes live. Manav uploaded the build from the wrong terminal tab: the **staging** build.

**17:31.** Hema, the CFO, messages Naina: "US sales stopped at 17:05. Is something wrong?" US shoppers have been placing orders against the **staging API** for 26 minutes. 58 of them got a green "Order confirmed" page.

> **Pallavi:** Were any of them charged?
>
> **Vivek:** No. Staging talks to PayGate's sandbox, so no real money moved. But 58 customers think they've ordered, and nothing will ship.
>
> **Pallavi:** At least nobody was charged twice. Or once.

Support spends the evening emailing 58 apologies. Meanwhile, 37 tickets arrive from Admin users: "Refunds button does nothing", "page goes blank when I click Orders".

**18:10.** Post-incident call.

> **Chetan:** How many users hit those chunk errors?
>
> **Manav:** I don't know. The API dashboards were green the whole time. The errors happen in browsers, and we don't collect anything from browsers.
>
> **Naina:** So the honest answer to "what happens at 3 a.m.?" is "we find out from support tickets at 9 a.m."
>
> **Manav:** And rolling back means rebuilding last week's commit four times. About 40 minutes.

You write five problems on the whiteboard:

| # | Problem | Today |
|---|---|---|
| 1 | Deploys are manual and built on a laptop | 14 steps, about 2 hours, one tired human |
| 2 | Old tabs break after every deploy | 37 tickets this time; real number unknown |
| 3 | Config is baked into the bundle | 4 builds per release; the artefact tested in staging isn't the one in production |
| 4 | No real-user monitoring | Browser failures are invisible |
| 5 | Rollback means rebuilding | About 40 minutes |

> **Aha!** None of these is an Angular bug. They're all **delivery** bugs. The fix is a pipeline that builds **one** artefact, promotes it through environments with config injected at the edge of runtime, keeps old files around long enough for old tabs, and reports what browsers actually experience.

## How it works in plain English

### What `ng build` actually produces

**In plain English:** a production build turns your TypeScript into a folder of plain files that any web server can hand out. Knowing which of those files change every release, and which never change, decides every caching and deployment rule in this chapter.

Run a production build and look in `dist/`. For a client-rendered app like QuickCart Admin you get a `browser` folder. For the server-rendered storefront ([Chapter 12](#ng-ssr)) you also get a `server` folder:

```text
dist/apps/storefront-shell/
+- browser/
|  +- index.html          not hashed: the table of contents
|  +- main-4FJ2KQ7A.js    hashed: new content, new name
|  +- chunk-7QF3K2LM.js   lazy routes and @defer blocks
|  +- chunk-PX93DD1T.js
|  +- styles-H6TRM2QB.css
|  +- media/              hashed images and fonts from CSS
|  +- favicon.ico         copied from public/
|  +- config.json         copied from public/, then
|  |                      overwritten per environment
|  +- products/
|     +- index.html       a prerendered route, if any
+- server/
   +- server.mjs          the Node SSR server, plus chunks
```

The exact file names and extras (for example a client-only shell for client-rendered routes, or a list of prerendered routes) vary between versions. Look at your own output once; it's worth five minutes.

Two kinds of files matter:

- **Hashed files** (`main-4FJ2KQ7A.js`). The hash is a fingerprint of the content. If one character changes, the name changes. So a given name **always** means the same bytes, and it's safe to cache it **forever**.
- **Unhashed files** (`index.html`, `config.json`, `ngsw.json`, `federation.manifest.json`). Same name, new content every release. These must **never** be cached for long.

Think of a library. Books are never edited in place: a new edition gets a new catalogue number (hashed files). The **card catalogue** (`index.html`) is rewritten every day to point at the current editions. You can photocopy a book and keep it forever. You must never photocopy the catalogue and trust it next month. Where the analogy breaks: a library keeps every old edition on the shelf. A web host only keeps what you deployed last, unless you make it keep more.

```mermaid
flowchart LR
  IDX["index.html<br/>no-cache"] --> MAIN["main-HASH.js<br/>cache forever"]
  MAIN --> C1["chunk-HASH.js<br/>cache forever"]
  MAIN --> C2["chunk-HASH.js<br/>cache forever"]
  IDX --> CSS["styles-HASH.css<br/>cache forever"]
  MAIN -.->|"fetched at startup"| CFG["config.json<br/>no-cache"]
```

**A worked example: a one-line fix to refunds.** Tarun's team changes one line in the refunds screen. Here's what the next build renames:

| File | New name? | Why |
|---|---|---|
| The refunds chunk | Yes | Its content changed |
| `main-*.js` | Yes | It contains the refunds chunk's *name*, which changed |
| `index.html` | Same name, new content | It points at the new `main` |
| The other 40 chunks and `styles-*.css` | No | Not a byte changed |

A returning user downloads two small files and gets everything else from cache. The flip side: Gopal's open tab still holds the old `main`, which still asks for the old refunds chunk.

> **Boundary check:** a hash only proves "same bytes", not "same behaviour". Upgrading Angular or the build tool renames almost every file, so the release after an upgrade is the one that hurts old tabs and cold caches most.

**Edge cases and exceptions:**

- **Files in `public/`** are copied as they are, with **no** hash. A `public/logo.svg` behind a one-year cache rule keeps the old logo for a year. Reference images from CSS or components if you want them hashed, or give `public/` files a short cache.
- **`outputHashing` switched off** in some configuration means every file is "unhashed". Check `angular.json` for each configuration you deploy.

### Two kinds of apps, two kinds of hosting

QuickCart has two very different frontends:

- **QuickCart Admin** is a pure single-page app (SPA). After the build it's **just files**. Any static host can serve it.
- **QuickCart Storefront** is server-rendered. Every page request runs Angular in a **Node.js process** to produce HTML. It needs a place that runs a server.

**The everyday analogy:** a sandwich shop that sells pre-packed sandwiches from a fridge (the SPA: any shelf will do) versus a kitchen that makes each order fresh (SSR: you need cooks on shift). Where the analogy breaks: prerendering is a kitchen that makes every sandwich at 6 a.m. and puts them in the fridge, which works until the price on the label changes at noon.

| Option | Serves | Runs Node SSR? | Best for |
|---|---|---|---|
| **Azure Static Web Apps** | Static files, globally | No (not for Angular SSR) | SPAs and fully prerendered sites: QuickCart Admin |
| **Blob Storage static website + Front Door** | Static files | No | Static files you want full control over, such as micro-frontend remotes |
| **App Service (Linux, Node)** | A Node process | Yes | SSR with the simplest operational model, slots for swap and rollback |
| **Azure Container Apps** | A container | Yes | SSR with revisions, traffic splitting and fine-grained scale rules |

> **Watch out!** Azure Static Web Apps is **not** the place for Angular SSR. It's a supported host for SPAs and prerendered output, but server-side rendering of Angular isn't a supported SWA scenario. Run the SSR server on **App Service (Linux, Node)** or **Azure Container Apps**.

The same choice as a decision, one question at a time:

```mermaid
flowchart TB
  q1{"Does every page request<br/>need Node to render HTML?"}
  q1 -->|"no, it is just files"| q2{"Must the files outlive<br/>a release?"}
  q2 -->|"yes, remotes and element bundles"| blob["Blob Storage<br/>behind Front Door"]
  q2 -->|"no, an SPA or prerendered site"| swa["Static Web Apps"]
  q1 -->|"yes, Angular SSR"| q3{"What matters most?"}
  q3 -->|"simplest platform with slots"| app["App Service"]
  q3 -->|"revisions, traffic splits, scale-out"| aca["Container Apps"]
```

> **Boundary check:** "SSR or not" is decided per route, not per app. A storefront can prerender its static help pages, server-render product pages and client-render the account area, and still needs a Node host for the routes that render per request.

### Azure Static Web Apps for the Admin SPA

**Azure Static Web Apps** (SWA) hosts static files on a global network and adds the things an SPA always needs. All of it is configured in one file, `staticwebapp.config.json`, placed in the root of your build output (in an Angular project, put it in `public/` and the build copies it there).

- **`navigationFallback`.** Angular's router lives in the browser. When someone opens `https://admin.quickcart.example/orders/QC-20417` directly, there's no file at that path. The fallback rule says "for unknown paths, serve `/index.html`" and Angular's router takes it from there. It's like a hotel receptionist: "Room 417? There's no door with that name out here. Come in through the lobby and the lift will take you."
- **`exclude`** in that fallback is just as important. Requests for `.js`, `.css`, images and fonts must **never** fall back to `index.html`. Otherwise a missing chunk returns HTML with a 200 status, and you get the MIME-type error from the crisis instead of an honest 404.
- **`routes`** add per-path rules: required roles, redirects, rewrites and response headers.
- **`globalHeaders`** add headers to every response: security headers like CSP and HSTS.
- **Built-in authentication.** SWA can sign users in with **Microsoft Entra ID** at `/.auth/login/aad` and exposes the signed-in user at `/.auth/me`. Routes can require roles such as `authenticated` or custom roles you assign. For Admin, that means no anonymous request ever reaches the app's files.
- **Preview environments.** Every pull request gets its own temporary URL with that PR's build. Radhika can click through a new refunds screen before it merges.
- **Linked backends.** SWA can proxy `/api/*` to an Azure Functions app, App Service, Container Apps or API Management, so the SPA and its API share an origin. Check which plans support it.

**A worked example: four requests to Admin, after the fix.**

| Request | What SWA does | Result |
|---|---|---|
| `/orders/QC-20417`, a deep link | No file there, so the navigation fallback serves `/index.html` | 200, Angular's router shows the order |
| `/chunk-OLD12345.js`, deleted | Excluded from the fallback | An honest 404, so the error handler can prompt a reload |
| `/.auth/login/aad` | Built-in authentication | Redirect to Microsoft Entra ID |
| `/api/refunds` | Linked backend | Proxied to the BFF on the same origin |

> **Watch out!** SWA route rules protect what the **server sends**. Once Angular is loaded, client-side navigation never asks the server. So you still need route guards ([Chapter 7](#ng-routing)) for the UI and, above all, role checks in the **API**. A role rule on `/refunds/*` is a nice extra, not your security boundary.

> **Boundary check:** SWA replaces the whole site on every deploy, has a maximum app size per plan, and offers fewer cache and routing knobs than Front Door. That's the price of zero-ops hosting; check the plan's quotas before you archive months of old chunks into it.

### Blob static website, and why it's handy for remotes

An Azure Storage account can serve a container named `$web` as a **static website**. It's simple and flexible, but bare: no SPA fallback beyond an "error document" (which returns your `index.html` with a **404 status**, confusing crawlers and monitoring), no auth, and you need Front Door for a custom domain with HTTPS and for caching.

Its superpower is that uploads are **additive**. Upload release 42 and release 41's chunks are still there unless you delete them. That makes Blob a great home for files that must outlive a release, like the Checkout and Catalog **micro-frontend remotes** from [Chapter 15](#ng-micro-frontends).

**The everyday analogy:** a self-storage unit. You keep adding boxes, and nothing is thrown away unless you do it. Where the analogy breaks: storage units have a fixed size; a container just grows, so give it a lifecycle rule that deletes hashed files older than your longest-lived tab.

> **Boundary check:** additive uploads protect *old* tabs. They don't make a release atomic: while a large upload is in progress, a new `remoteEntry.json` can briefly point at chunks that haven't finished uploading. Upload hashed files first and the unhashed entry files last.

### App Service (Linux, Node) for the SSR storefront

**In plain English:** App Service is a managed place to run one Node process per instance, with health checks and a spare copy (the slot) you can swap in.

**App Service** runs your Node server with very little ceremony:

- The **startup command** is `node dist/apps/storefront-shell/server/server.mjs` (adjust to your output path).
- App Service tells your app which port to listen on through the **`PORT`** environment variable. The CLI-generated `server.ts` already reads `process.env['PORT']`.
- The **health check** setting pings a path such as `/healthz` and stops sending traffic to instances that fail.
- **Deployment slots** (Standard tier and up; check your plan) give you a `staging` copy of the app with its own URL. Deploy there, warm it up, test it, then **swap**. If something's wrong, swap back in seconds. Settings marked as **slot settings** stay with the slot, so staging keeps staging's config through a swap.
- **Key Vault references** let an app setting point at a secret, such as `@Microsoft.KeyVault(SecretUri=...)`, resolved through the app's managed identity.

**A worked example: a slot swap.** At 10:00 the pipeline deploys release 42 to `staging`. At 10:02 it warms `/healthz` and three product pages. At 10:04 it swaps: production now runs 42, and `staging` holds 41. At 10:20 an error spike appears, and swapping back takes seconds, because 41 is still running and warm.

> **Boundary check:** a swap moves code and any setting **not** marked as a slot setting. If `QC_REGION` isn't a slot setting, staging's value travels into production with the swap. Slots also share the plan's instances, so warming a busy staging slot steals CPU from production.

### Azure Container Apps for the SSR storefront

**Azure Container Apps** (ACA) runs containers without you managing Kubernetes. For an SSR storefront it adds three useful things:

- **Revisions.** Every deploy creates an immutable **revision**. In *multiple-revision mode*, several revisions run side by side.
- **Traffic splitting and labels.** Send 90% of traffic to revision 41 and 10% to revision 42. Give revision 42 a **label** like `green`, and it gets its own URL for smoke tests before any customer sees it. Rollback means moving the weight back.
- **Scale rules.** An **HTTP scale rule** adds replicas when concurrent requests per replica pass a threshold. Keep **minimum replicas** at 1 or more so the first shopper of the morning doesn't wait for a cold start.

**A worked example: sizing the scale rule.** Concurrency is requests per second times seconds per request (Little's Law). With illustrative numbers: a normal Tuesday brings 600 requests per second at 150 ms each, so about 90 requests are in flight; at 60 per replica, that's 2 replicas. Black Friday is about twelve times busier: 7,200 requests per second, about 1,080 in flight, 18 replicas. The `--max-replicas 40` ceiling leaves headroom for slower responses under load.

**Edge cases and exceptions:**

- **Traffic splits are per request, not per shopper.** HTML rendered by revision 42 can ask for a chunk that only revision 42 has, and the next request may land on revision 41. Serve hashed files from a store every revision can read (Blob behind Front Door, uploaded before traffic moves), and check the docs before relying on session affinity with multiple revisions.
- **Cold replicas.** A new replica must start Node and load the server bundle before it's useful. Scale out early (a lower concurrency threshold) rather than late.

QuickCart chose Container Apps for the storefront because Black Friday needs aggressive scale-out and because revision-based canaries fit how Tarun's team wants to release. App Service with slots is an equally sound choice. The comparison table in the trade-offs section shows when each wins.

### Azure Front Door: one front door for everything

**The everyday analogy:** a chain of local post-office counters. You hand your parcel to the counter nearest you; popular items are kept in stock at the counter; everything else travels on the company's own vans to the right depot. Where the analogy breaks: each counter keeps its own stock, so the first shopper to ask a given edge location for a new `main` file waits for the trip to the origin.

**Azure Front Door** (Standard or Premium) is a global entry point. DNS steers each shopper to a nearby Microsoft edge location (a point of presence); Front Door terminates TLS there, serves cached files from the edge, and forwards the rest to your origins over Microsoft's network. It adds:

- **Caching** at the edge, controlled per route and by rule sets.
- **Compression** of text responses (HTML, JS, CSS, JSON, SVG) when enabled on the route.
- **Path-based routing**: `/api/*` to the BFF on App Service, `/remotes/*` to Blob, everything else to the SSR storefront on Container Apps. A separate hostname, `admin.quickcart.example`, goes to Static Web Apps.
- **WAF** (web application firewall) policies. Managed rule sets and bot protection need the **Premium** tier; check the tier comparison for the current split.
- **Health probes** and failover between origins in different regions.

> **Watch out!** **Azure Front Door (classic) retires on 31 March 2027.** If you still run a classic profile, plan the migration to Standard or Premium now. Some older Azure CDN offerings are being retired too; check Microsoft Learn for dates. For example, classic Front Door and Azure CDN Standard from Microsoft (classic) have accepted no new profiles since 15 August 2025, and that CDN offering retires on 30 September 2027.

The caching rules that matter for Angular fit in one table:

| What | Cache-Control | Why |
|---|---|---|
| Hashed `*.js`, `*.css`, `media/*` | `public, max-age=31536000, immutable` | A name always means the same bytes |
| `index.html` and SSR HTML | `no-cache` | It points at the current release |
| `config.json`, `ngsw.json`, `federation.manifest.json`, `remoteEntry.json` | `no-cache` | Same name, new content every release |
| `ngsw-worker.js` and any unhashed loader script | `no-cache` | Unhashed, even though it's `.js` |
| `/api/*` | not cached at the edge | Personal, dynamic data |

`no-cache` doesn't mean "don't store". It means "check with the server before using it". With an `ETag`, that check is a tiny 304 response.

**Edge cases and exceptions:**

- **The resolver decides the edge.** Front Door picks the point of presence from the shopper's IP, or from their DNS resolver's IP when the resolver doesn't pass a client subnet. A shopper in Singapore using a distant public resolver can be steered far away. If APAC latency looks odd in RUM, check resolvers before blaming the origin.
- **Query strings split the cache.** With `UseQueryString`, `main-4FJ2KQ7A.js?v=1` and `?v=2` are two cache entries. Hashed files don't need query strings; ignore them for those paths.

Lock your origins so they only accept traffic **from your Front Door**: App Service access restrictions with the `AzureFrontDoor.Backend` service tag plus a check of the `X-Azure-FDID` header, and equivalent ingress restrictions on Container Apps and SWA (check each service's current guidance). Otherwise attackers simply skip your WAF. For the networking background, see [Networking, DNS, CDNs and the edge](#sd-networking) and [Gateways, APIs and discovery](#services-gateways).

### Why old tabs break after a deploy

Here's Gopal's afternoon as a sequence:

```mermaid
sequenceDiagram
  participant G as Gopal's tab
  participant H as Host
  Note over G,H: 07:00 release 41 is live
  G->>H: GET index.html and main-41.js
  H-->>G: release 41, knows chunk-7QF3K2LM.js
  Note over G,H: 16:40 release 42 deployed, old files deleted
  G->>H: click Refunds, import chunk-7QF3K2LM.js
  H-->>G: 404, or index.html via SPA fallback
  G->>G: router navigation fails, nothing happens
```

Browsers word the error differently: Chromium says "Failed to fetch dynamically imported module", Firefox "error loading dynamically imported module", Safari "Importing a module script failed". Same cause every time: **the tab is older than the files on the server**.

**The everyday analogy:** an old printed restaurant menu that a regular kept in his pocket. He orders "dish 42", but the kitchen took it off the menu last week. The kitchen isn't broken and neither is he; they're just from different weeks.

Three layers of defence, from server to browser:

1. **Keep old assets for a while.** Don't delete the previous releases' hashed files on deploy. Hashed names can't collide, so keeping the last few releases (or the last 14 days) costs a little storage and saves every old tab. On Blob, simply never delete. On hosts that replace the whole site atomically, such as SWA or a new container image, **merge** recent releases' hashed files into the new artefact before you deploy.
2. **Recover in the app.** Catch chunk-load failures in the router with `withNavigationErrorHandler`, and in `@defer` with an `@error` block. Don't reload silently (Radhika might have 40 minutes of unsaved edits, [Chapter 7](#ng-routing)); show "A new version is available. Reload to continue." Guard against reload loops.
3. **Pin each tab to a version with a service worker.** `@angular/service-worker` downloads **all** files of a version up front and serves them from its cache, so an old tab keeps working on its old version. `SwUpdate` tells you when a new version is ready, so you can prompt the user, and `unrecoverable` tells you when a tab can't continue.

The service worker is perfect for **QuickCart Admin**: Gopal's 10-hour tabs are exactly its use case. For the **SSR storefront**, be careful: a service worker that answers navigations from its cache serves the client-side shell instead of fresh server-rendered HTML. Read the service worker guide's navigation section before adding one to an SSR app. QuickCart uses layers 1 and 2 for the storefront and all three for Admin.

> **Boundary check:** "keep old assets" only works for as long as you keep them. Laptops sleep with tabs open for weeks, so no retention period covers everyone. Layer 2 is the safety net that makes the retention period a cost decision rather than a correctness one.

> **Mini-challenge:** Admin keeps 14 days of old hashed files. A support agent comes back from a three-week holiday, wakes her laptop, and clicks **Orders** in a tab from before the break. What happens, layer by layer?

<details><summary>Answer</summary>

Layer 1 can't help: her chunk was deleted after 14 days. If the service worker (layer 3) still has her old version cached, it serves the chunk and she carries on, then sees the "new version" prompt. If the browser evicted that cache, the worker reports `unrecoverable` or the import fails, and layer 2 shows "QuickCart has been updated. Reload to continue". In every case she gets a prompt, never a silent dead button.

</details>

> **Try this yourself:** Open your app, then deploy a change that alters a lazy route. Without reloading, click into that route. If you see a blank area or a console error, you've reproduced the crisis. Now add layer 1 and try again.

### Build once, deploy many

The wrong-API incident happened because **every environment had its own build**. That's three problems in one:
- the artefact tested in staging is **not** the artefact in production;
- every release takes N builds;
- one wrong terminal tab ships the wrong config.

The fix: build **once**, then inject environment-specific config at **deploy time** or **run time**.

**The everyday analogy:** a restaurant chain prints one menu for every branch and puts the day's specials on a chalkboard by the door. Nobody reprints the menu because the Leeds branch has run out of soup.

```mermaid
flowchart LR
  B["One build<br/>commit 8f3c2a1"] --> A["Artefact<br/>browser files or image"]
  A --> S["Staging<br/>config A"]
  A --> EU["Production EU<br/>config B"]
  A --> US["Production US<br/>config C"]
  A --> AP["Production APAC<br/>config D"]
```

How config reaches the app depends on the host:

- **SPA on Static Web Apps.** The pipeline writes `config.json` into the artefact right before uploading it to each environment. The JavaScript is byte-for-byte identical; only one small JSON file differs. The app loads it with `provideAppInitializer` **before** anything else runs.
- **SSR on App Service or Container Apps.** The server reads **environment variables** (app settings or container env). It serves them at `/config.json` for the browser, provides them to the server-side render through dependency injection, and transfers them to the client with `TransferState` so the browser doesn't fetch them twice.

**A worked example: crisis day, replayed.** Before: 4 builds of about 6 minutes each, 24 minutes of laptop time, and 4 artefacts that were never compared. After: 1 build in CI, then 4 deploys that each write a small `config.json` in seconds. The staging artefact and the US artefact are now byte-for-byte the same JavaScript; only the JSON differs, and the pipeline writes it from the GitHub environment, not from a terminal tab.

What may go in that config? Only things that are **public anyway**: API base URLs, the Application Insights connection string, the build version, region, and already-evaluated feature flags. Anything shipped to a browser is readable by anyone with DevTools.

**Edge cases and exceptions:**

- **Reading config too early.** A provider factory or a service constructor that reads `RuntimeConfig.value` before the app initializer finishes will throw. Read config lazily, at the point of use.
- **Things that must be compiled out.** Debug tools and mock data you never want in production belong to build-time configuration, because runtime config can't tree-shake code away.

> **Watch out!** **Secrets never go in the bundle**, nor in `config.json`. A PayGate API key in `environment.prod.ts` is a public PayGate API key. Secrets live in **Key Vault** and are used only on servers (the SSR server or the .NET BFF), through a **managed identity**: Key Vault references in App Service app settings, or Key Vault-backed secrets in Container Apps. More in [Security, secrets and governance](#services-security).

### CI/CD with GitHub Actions and OIDC

The pipeline replaces the wiki page. It does the same thing every time, on a clean machine, with logs.

**The everyday analogy:** a visitor badge printed at reception, valid for one building and one day, instead of a copy of the master key kept in someone's drawer.

```mermaid
flowchart LR
  PR["Pull request"] --> CI["Lint, unit tests,<br/>build, E2E"]
  CI --> PREV["Preview environment<br/>per PR"]
  M["Merge to main"] --> ART["One artefact<br/>versioned by commit"]
  ART --> STG["Staging"]
  STG --> GATE["Approval"]
  GATE --> PROD["Production<br/>canary then 100 percent"]
```

Key ideas:

- **OIDC federated credentials.** Instead of storing a long-lived Azure secret in GitHub, the workflow asks GitHub for a short-lived **OpenID Connect token** and exchanges it for an Azure token. In Microsoft Entra ID, you add a **federated credential** to an app registration or user-assigned managed identity that trusts only a specific repo and **environment** (for example `repo:quickcart/frontend:environment:storefront-production`). No secret to leak, rotate or forget. The workflow needs `permissions: id-token: write`.
- **Environments and approvals.** GitHub environments (`storefront-staging`, `storefront-production`) hold their own variables and secrets and can require reviewers. Chetan's team approves production; nobody approves staging.
- **The SWA deploy action** (`Azure/static-web-apps-deploy`) uploads a folder you've already built (`skip_app_build: true`), creates preview environments for PRs and closes them when the PR closes. It authenticates with the SWA **deployment token** stored as a secret; newer setups can use a GitHub-based deployment authorisation policy instead (check the SWA docs).
- **Azure DevOps** works the same way: multi-stage YAML pipelines, **environments** with approvals and checks, and service connections that use **workload identity federation** (the same OIDC idea).

> **Boundary check:** OIDC is only as tight as the subject you trust. A federated credential for `repo:quickcart/frontend:*` lets any branch or workflow in the repo deploy to production. Trust specific environments, and protect those environments with reviewers.

**Edge cases and exceptions:**

- **Environments change the subject.** When a job declares `environment: storefront-production`, the token's subject names the environment, not the branch. A credential written for `ref:refs/heads/main` won't match, and login fails.
- **Forks.** Workflows run for pull requests from forks can't request an OIDC token by default, which is exactly what you want: preview deploys from forks need a separate, deliberately limited path.

### Blue-green and rollback, per host

**The everyday analogy:** an understudy waiting in the wings in full costume. If the lead loses their voice, the swap takes one cue, not a new rehearsal.

| Host | Release safely | Roll back |
|---|---|---|
| Static Web Apps | Test on the PR preview environment, then deploy the same artefact to production | Redeploy the previous artefact (keep artefacts for 30 days or more) |
| App Service | Deploy to the `staging` slot, warm up, swap | Swap back: seconds |
| Container Apps | New revision at 0%, smoke-test its label URL, shift 10% then 100% | Move traffic back to the previous revision: seconds |
| Front Door | Two origins with weights, for whole-stack blue-green | Change the weights back |

Code rollback is instant on slots and revisions. Data isn't: if a release changes an API contract or a database schema, the old frontend must still work with it. That's the expand-and-contract discipline in [Zero-downtime deployments](#services-deployments).

> **Boundary check:** a rollback is a deploy too. Redeploying release 41 to SWA replaces the site, so tabs already running release 42 lose *their* chunks. Keep the newest release's hashed files in the archive as well, so rolling back doesn't break the shoppers who moved forward. The general strategies are in [Services · Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green).

### Real-user monitoring with Application Insights

Server-side monitoring saw nothing on crisis day because **nothing failed on a server**. The failures happened in Gopal's browser. **Real-user monitoring** (RUM) means the app itself reports what users experience.

**The everyday analogy:** server monitoring is the kitchen's thermometer; RUM is asking the diners whether the soup arrived cold. The kitchen can be at the perfect temperature while every bowl crosses a draughty corridor.

The **Application Insights JavaScript SDK** (the npm package `@microsoft/applicationinsights-web`; there's also an Angular plugin, so check the docs for the current package names) collects, from real browsers:
- **page views** and route changes;
- **exceptions**, including unhandled promise rejections such as chunk-load errors;
- **dependency calls**: every `fetch` or XHR with duration and status;
- **custom events and metrics**: "chunk_load_error", "refund_submitted", Core Web Vitals.

**Correlation** is the magic. With W3C trace context enabled, the SDK adds a `traceparent` header to calls to your API. The ASP.NET Core BFF (instrumented with OpenTelemetry, see [Observability and correlation IDs](#services-observability)) continues the same trace. In Application Insights you can then follow one click on **Refund** from Gopal's browser, through the BFF, to the payments API and Service Bus, as **one** end-to-end transaction.

```mermaid
sequenceDiagram
  participant B as Browser with App Insights SDK
  participant F as Front Door
  participant A as BFF on App Service
  participant P as Payments API
  B->>F: POST /api/refunds with traceparent 00-4bf9...-01
  F->>A: forward, headers intact
  A->>P: call with the same trace id
  P-->>A: 200
  A-->>B: 200
  Note over B,P: one operation id links browser, BFF and API telemetry
```

**A worked example: the refund that "did nothing".** With RUM on, Gopal's click on **Refund** becomes one operation in Application Insights:

| Step | Recorded by | Duration | Outcome |
|---|---|---|---|
| Page view `/refunds/QC-20417` | Browser SDK | n/a | Release 43, region EU |
| `POST /api/refunds` | Browser SDK, dependency | 2.4 s | 504 |
| BFF request | OpenTelemetry in the BFF | 2.3 s | Timed out calling payments |
| Payments API call | OpenTelemetry | 2.0 s | Slow database query |

Before RUM, that was a support ticket saying "Refund button broken". Now it's a slow query with a trace ID, found in minutes.

Three things to get right:
- **CORS.** For cross-origin APIs, the API must allow the correlation headers (`traceparent`, `tracestate`, and the SDK's legacy `Request-Id` and `Request-Context` if you keep them) in its CORS policy.
- **Third parties.** Never send correlation headers to domains you don't own. PayGate's API will reject the unexpected header in its CORS preflight. Exclude those domains explicitly.
- **Core Web Vitals.** The `web-vitals` library reports LCP, INP and CLS from real users. Send each as a metric with the route and rating, and you can finally see Asha's actual LCP on a budget Android phone, not your laptop's ([Chapter 12](#ng-ssr)).

> **Aha!** The connection string in the browser isn't a secret: it identifies where telemetry goes, and it's public by design. That also means anyone can send junk telemetry to it. Use connection strings (the older instrumentation-key ingestion is retired), sample sensibly, and treat browser telemetry as untrusted input.

Telemetry volume costs money, so use **sampling** and avoid logging every mouse move. Load the SDK **after** first render so it never competes with LCP, and never initialise it on the server.

> **Boundary check:** RUM only hears from browsers that loaded and ran the SDK. Ad blockers drop some telemetry, a crash before first render is never reported, and sampled data shows rates, not exact counts. Treat RUM as a strong signal and support tickets as a second, slower one.

### Feature flags with Azure App Configuration

Feature flags separate **deploy** (code is on the servers) from **release** (users see it). It's a light switch on the wall instead of rewiring the house every time you want the lights on. Catalog's half-finished filter panel from [Chapter 15](#ng-micro-frontends) could have shipped dark behind a flag instead of blocking the train.

**Azure App Configuration** stores feature flags centrally, with filters for percentage rollouts, targeting specific users or groups, and time windows. The question for a frontend is **where to evaluate** them:

- **On the server or BFF (recommended).** The SSR server or the .NET BFF reads flags with a managed identity, evaluates them for the current user, and sends the browser only the **results** (`{ "newRefundFlow": true }`), in `config.json`, an `/api/features` endpoint or transfer state. Credentials and targeting rules never leave the server.
- **In a Node server with the JavaScript provider.** App Configuration has a JavaScript configuration provider and a feature-management library that run in Node. Check their current package names and APIs in the docs.
- **Directly from the browser.** Possible, but the browser would need credentials and would see all your targeting rules. Avoid it for public apps.

**A worked example: the new refund flow, rolled out by flag.** Release 44 ships `newRefundFlow` switched off for everyone. On Monday the BFF turns it on for Gopal's fulfilment centre only (a targeting filter on a group). On Wednesday it goes to 25% of Admin users, and the refund error rate is compared between the two groups. On Friday it's 100%. No deploy happened after Monday, and switching it off again would take one click, not a rollback.

> **Boundary check:** a per-user flag baked into server-rendered HTML makes that HTML personal. If Front Door caches it, one shopper's flags are served to the next. Either keep flag-dependent HTML uncached, or evaluate per-user flags in the browser after hydration from a small uncached endpoint.

Release strategy (canaries, ring deployments, kill switches) is covered in depth in [Zero-downtime deployments](#services-deployments), with flags in [Strategy 5: Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code).

### Security headers at the edge

Security headers tell the browser how strictly to treat your app. Think of them as house rules pinned inside the front door, which every guest (browser) agrees to follow:

| Header | What it does |
|---|---|
| `Content-Security-Policy` | Which sources may run scripts, load styles, connect, frame you. Your strongest XSS mitigation. |
| `Strict-Transport-Security` (HSTS) | "Only ever talk to me over HTTPS" for a period of time. |
| `X-Content-Type-Options: nosniff` | Don't guess MIME types (stops some script-injection tricks). |
| `Referrer-Policy` | How much of the URL leaks to other sites. |
| `Permissions-Policy` | Turn off camera, microphone, geolocation if you don't use them. |
| `frame-ancestors` (a CSP directive) | Who may put your app in an iframe. Clickjacking protection. |

Where to set them:
- **Admin on SWA:** `globalHeaders` in `staticwebapp.config.json`.
- **Storefront SSR:** in the Node server, which can also generate a per-request CSP **nonce** for Angular (Angular supports nonces through the `ngCspNonce` attribute or the `CSP_NONCE` token; see [Chapter 9](#ng-http) and the Angular security guide).
- **Anything behind Front Door:** a rule set with "modify response header" actions, useful as a consistent safety net across origins.

**A worked example: the storefront's first CSP week.** In report-only mode, the first week's reports showed three violations that enforcement would have turned into outages: the Application Insights ingestion endpoint missing from `connect-src`, PayGate's card frame missing from `frame-src`, and an inline `style` attribute written by CarouselKit. All three were fixed or allowed explicitly, a second quiet week followed, and only then did the header switch to enforcing.

Roll out CSP in **report-only** mode first, watch the reports, then enforce. Be careful with HSTS: once browsers have seen a long `max-age`, you can't take it back quickly.

> **Boundary check:** a CSP nonce must be new for every response. If Front Door caches SSR HTML, every shopper receives the same nonce, and an attacker who reads it once can reuse it. Nonce-based CSP and edge-cached HTML don't mix; use hashes for cached pages. And headers protect browsers that obey them; they don't replace input validation on the API.

### QuickCart's final deployment shape

```mermaid
flowchart TB
  U["Shoppers"] --> AFD["Azure Front Door<br/>WAF, caching, compression"]
  STAFF["Staff browsers"] --> SWA["Static Web Apps<br/>QuickCart Admin SPA"]
  AFD -->|"/*"| ACA["Container Apps<br/>Storefront SSR"]
  AFD -->|"/remotes/*"| BLOB["Blob Storage<br/>federation remotes"]
  AFD -->|"/api/*"| APP["App Service<br/>ASP.NET Core BFF"]
  SWA -->|"/api/*"| APP
  ACR["Container Registry"] -.->|"image"| ACA
  ACA -.->|"secrets"| KV["Key Vault"]
  APP -.->|"secrets"| KV
  APP -.->|"flags"| APPCFG["App Configuration"]
  ACA -.->|"telemetry"| AI["Application Insights"]
  SWA -.->|"browser RUM"| AI
```

| Metric | Week 30 | Week 38 |
|---|---|---|
| Time from merge to production | about 2 hours, manual | 18 minutes, plus one approval |
| Builds per release | 4, on a laptop | 1, in CI |
| Chunk-load errors after a deploy | unknown | measured, near zero |
| Rollback | about 40 minutes | under a minute |
| Browser errors visible to on-call | no | yes, alerting on spikes |
| Preview environment per PR | no | yes |

> **Mini-challenge:** After the new pipeline goes live, Manav notices that Front Door is caching `config.json` for days, so a config change takes ages to reach users. The origin sends `Cache-Control: no-cache`. What are two likely causes, and how do you fix them?

<details><summary>Answer</summary>

1. **A Front Door rule overrides the origin.** A rule set or route cache setting with "override always" for `*.json` (or for everything) ignores the origin's header. Fix: limit the long-cache override to **hashed** file names (match the hash pattern on the file name, not the extension), and let `config.json` honour the origin.
2. **The rule matches by extension and forgets unhashed files.** The same problem hits `ngsw.json`, `federation.manifest.json` and `remoteEntry.json`. Fix: an explicit `no-cache` rule for those names, ordered after the long-cache rule.

Then purge the edge cache once (`az afd endpoint purge` with the affected paths), and add a post-deploy check in the pipeline that requests `config.json` through Front Door and asserts the `Cache-Control` header.

</details>

## Modern vs legacy, and the trade-offs

### Hosting options

| | Static Web Apps | Blob static website + Front Door | App Service (Linux, Node) | Container Apps |
|---|---|---|---|---|
| **Why** | Zero-ops SPA hosting with auth, previews and fallbacks | Cheapest, most controllable static hosting | Simplest way to run an SSR Node server | SSR with revisions, traffic splitting and scale rules |
| **When to use** | Admin-style SPAs, prerendered sites | Remotes, element bundles, asset archives | SSR when you want slots and a managed platform | SSR with spiky load (Black Friday) or container-first teams |
| **When NOT to use** | Angular SSR (not supported); you need per-file deploy control | Apps needing auth or SPA fallback without extra rules | Heavy custom OS needs; per-request scale to zero matters | Tiny apps where a container pipeline is overkill |
| **Pros** | Built-in Entra auth, PR previews, config file, linked APIs | Additive uploads keep old chunks; very simple | Slots, swap, health check, Key Vault references | Revisions, labels, weighted traffic, HTTP scale rules |
| **Cons** | Whole-site atomic deploys drop old chunks unless you merge them | No auth; error-document fallback returns 404 | Coarser scaling; slots depend on tier | You own the Dockerfile and image hygiene |

### Build-time environment files vs runtime config

| | Legacy: `environment.*.ts` + `fileReplacements` | Modern: one build + runtime `config.json` |
|---|---|---|
| **Builds per release** | One per environment | One |
| **What you test** | A different artefact from production | The exact artefact production runs |
| **Change a URL** | Rebuild and redeploy | Change config, redeploy or restart |
| **Startup cost** | None | One small request, or zero with SSR transfer state |
| **Risk** | Wrong build to wrong place | Config must be validated at startup |

> **Legacy vs modern:** `environment.ts` is still fine for **build-time** facts (such as "is this a production build?"). It's the wrong place for anything that differs between deployed environments. The legacy app initializer was the `APP_INITIALIZER` multi-provider; modern code uses `provideAppInitializer(() => ...)` with `inject()` inside.

### Deploy mechanics

| | Legacy | Modern |
|---|---|---|
| **Who builds** | A person's laptop | A clean CI runner, every time |
| **Credentials** | Publish profiles, FTP passwords, long-lived service principal secrets | OIDC federated credentials, no stored secret |
| **Approvals** | "Ask in chat" | GitHub or Azure DevOps environments with required reviewers |
| **Rollback** | Rebuild an old commit | Swap a slot, move revision traffic, or redeploy a kept artefact |
| **Edge** | Front Door (classic) or older CDN offerings | Front Door Standard or Premium with rule sets and WAF |

### Keeping old tabs alive

| | Keep old assets | Router and `@defer` recovery | Service worker + `SwUpdate` |
|---|---|---|---|
| **Why** | Old tabs can still fetch their chunks | Graceful prompt when a chunk is gone anyway | Each tab pinned to a complete cached version |
| **When to use** | Always | Always | Long-lived tabs, offline-tolerant SPAs (Admin) |
| **When NOT to use** | Never skip it | Never skip it | SSR pages where navigations must hit the server, unless configured carefully |
| **Pros** | Invisible to users | Cheap; works on every host | Strongest guarantee; enables update prompts |
| **Cons** | Storage grows; needs a retention rule | Users still see a prompt | Cache-invalidation mistakes are painful; must serve `ngsw.json` uncached |

Here's Gopal's afternoon again, this time with layers 1 and 3 in place on Admin:

```mermaid
sequenceDiagram
  participant G as Gopal's tab
  participant SW as Service worker
  participant H as Static Web Apps
  Note over G,H: 07:00 release 41 is live, and the service worker has cached every chunk
  Note over H: 16:40 release 42 deployed, release 41 hashed files merged back in
  SW->>H: periodic check for updates
  H-->>SW: ngsw.json lists release 42
  SW->>SW: download and cache release 42
  SW-->>G: VERSION_READY
  G->>G: banner offers Reload or Later
  G->>SW: click Refunds, import chunk-7QF3K2LM.js
  SW-->>G: served from the release 41 cache
  Note over G: Gopal reloads when it suits him and moves to release 42
```

**Compared with other ecosystems:** Next.js, Nuxt and SvelteKit ship host-specific adapters, and some hosts bundle "skew protection" that pins a client to its deployment's assets. Angular's SSR output is a plain Node server (Express by default), so it runs on any Node host, and you assemble the same protections yourself from the three layers above. React and Vue SPAs hit exactly the same chunk-load errors; the fixes are identical.

> **How to choose:** Pure SPA → **Static Web Apps**. SSR → **App Service** if you want the simplest platform with slots, **Container Apps** if you want revisions, traffic splitting and aggressive scale-out. Static files that must outlive releases → **Blob** behind Front Door. Put **Front Door Standard or Premium** in front of anything public. Always: build once, config at runtime, secrets only on servers, old assets kept, chunk errors handled, RUM on.

> **Mini-challenge:** Marketing wants a Black Friday microsite: twelve pages, prerendered, updated twice a week, no sign-in, and it must survive a link in a national newspaper. Where do you host it, and what's the one header rule you check first?

<details><summary>Answer</summary>

Static Web Apps (or Blob behind Front Door): it's just files, so there's no reason to run Node. Put Front Door in front for the newspaper spike. Check first that `index.html` and every prerendered page are `no-cache`, while hashed files are `immutable`, or the twice-weekly update won't reach readers.

</details>

## The production code

Everything targets Angular 22 and uses the CLI's v20+ file naming (`runtime-config.ts`, not `runtime-config.service.ts`; older projects use suffixes like `.service.ts` and `.component.ts`). In QuickCart's Nx workspace, `RuntimeConfig`, `Telemetry`, `UpdateNotice` and `UpdateBanner` live in one shared library used by both apps; the paths below are flattened for readability. Azure resource definitions are **shape only**: check the Bicep and CLI references for current property names and API versions.

### 1. `staticwebapp.config.json` for QuickCart Admin

**apps/admin/public/staticwebapp.config.json**

```json
{
  "navigationFallback": {
    "rewrite": "/index.html",
    "exclude": [
      "/*.{js,mjs,css,map,json,txt,ico,png,jpg,jpeg,svg,webp,avif,woff,woff2,webmanifest}",
      "/media/*",
      "/.auth/*",
      "/api/*"
    ]
  },
  "routes": [
    { "route": "/.auth/login/github", "statusCode": 404 },
    { "route": "/login", "rewrite": "/.auth/login/aad" },
    { "route": "/logout", "redirect": "/.auth/logout?post_logout_redirect_uri=/" },
    { "route": "/index.html", "headers": { "cache-control": "no-cache" } },
    { "route": "/config.json", "headers": { "cache-control": "no-cache" } },
    { "route": "/ngsw.json", "headers": { "cache-control": "no-cache" } },
    { "route": "/ngsw-worker.js", "headers": { "cache-control": "no-cache" } },
    { "route": "/refunds/*", "allowedRoles": ["ops", "support"] },
    { "route": "/*", "allowedRoles": ["authenticated"] }
  ],
  "responseOverrides": {
    "401": { "statusCode": 302, "redirect": "/.auth/login/aad?post_login_redirect_uri=.referrer" },
    "403": { "rewrite": "/forbidden.html" }
  },
  "globalHeaders": {
    "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://images.quickcart.example; connect-src 'self' https://*.in.applicationinsights.azure.com https://*.applicationinsights.azure.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()"
  },
  "mimeTypes": {
    ".webmanifest": "application/manifest+json"
  },
  "auth": {
    "identityProviders": {
      "azureActiveDirectory": {
        "registration": {
          "openIdIssuer": "https://login.microsoftonline.com/<TENANT_ID>/v2.0",
          "clientIdSettingName": "AAD_CLIENT_ID",
          "clientSecretSettingName": "AAD_CLIENT_SECRET"
        }
      }
    }
  }
}
```

Notes on the choices:
- The fallback **excludes** every static file type, `/.auth/*` and `/api/*`. A missing chunk becomes an honest 404, never HTML.
- `clientIdSettingName` and `clientSecretSettingName` name **app settings** on the SWA resource; the values never appear in the repo. Custom Entra registration and custom roles depend on your SWA plan; check the auth docs.
- Route header rules for `/index.html` and friends are there to be explicit. Verify what SWA actually sends (including for fallback-rewritten requests) with `curl -I` against a preview environment, and let Front Door's rules enforce the same policy if you put it in front.
- `style-src 'unsafe-inline'` is a pragmatic compromise for Angular's inlined critical CSS and component styles. Tightening it with nonces or hashes is covered in [Chapter 9](#ng-http) and the Angular security guide. The `connect-src` hosts for Application Insights depend on your region and connection string; copy them from the ingestion endpoint you actually use.
- To accept traffic only from your Front Door profile, SWA has a `forwardingGateway` setting (required `X-Azure-FDID` header and allowed forwarded hosts). Check its plan requirements before relying on it.

### 2. The SSR server with health check, cache headers and runtime config

**apps/storefront-shell/src/public-config.server.ts**

```ts
import { PublicConfig } from './app/config/public-config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

/** Built from environment variables at startup. Public values only: this goes to browsers. */
export function readPublicConfig(): PublicConfig {
  const environment = required('QC_ENVIRONMENT');
  if (environment !== 'staging' && environment !== 'production') {
    throw new Error(`Unexpected QC_ENVIRONMENT "${environment}"`);
  }
  const region = required('QC_REGION');
  if (region !== 'eu' && region !== 'us' && region !== 'apac') {
    throw new Error(`Unexpected QC_REGION "${region}"`);
  }
  return {
    environment,
    region,
    apiBaseUrl: required('QC_API_BASE_URL'),
    appInsightsConnectionString: process.env['QC_APPINSIGHTS_CONNECTION_STRING'] ?? '',
    buildVersion: process.env['QC_BUILD_VERSION'] ?? 'dev',
    features: {},
  };
}
```

**apps/storefront-shell/src/server.ts** (based on the CLI-generated file; shape may differ slightly by version)

```ts
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join, sep } from 'node:path';
import { readPublicConfig } from './public-config.server';

const browserDistFolder = join(import.meta.dirname, '../browser');
const publicConfig = readPublicConfig(); // fail fast at startup if config is wrong

const app = express();
const angularApp = new AngularNodeAppEngine();

app.disable('x-powered-by');

// Health endpoint for App Service health check, Container Apps probes and Front Door probes
app.get('/healthz', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ status: 'ok', version: publicConfig.buildVersion });
});

// Runtime config for the browser: same artefact everywhere, different env vars
app.get('/config.json', (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json(publicConfig);
});

// The CLI's default hashed names look like main-4FJ2KQ7A.js; check your own output
const HASHED_FILE = /-[A-Z0-9]{8}\.(?:js|css)$/;

app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, filePath) => {
      if (HASHED_FILE.test(filePath) || filePath.includes(`${sep}media${sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

// Everything else is rendered by Angular
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => {
      if (!response) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      return writeResponseToNodeResponse(response, res);
    })
    .catch(next);
});

if (isMainModule(import.meta.url)) {
  const port = Number(process.env['PORT'] ?? 4000);
  app.listen(port, () => {
    console.log(`Storefront SSR listening on ${port}, version ${publicConfig.buildVersion}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
```

> **Watch out!** Recent Angular SSR versions validate the incoming `Host` header against a list of allowed hosts, to stop request-forgery tricks. Add your Front Door hostname and your origin hostnames to that list. Check the SSR guide for your exact version to see where the setting lives.

> **Boundary check:** `/healthz` here is a *liveness* check: "this process can answer". It deliberately doesn't call the API, because a BFF outage would then mark every storefront replica unhealthy and Front Door would have nowhere to send anyone. A separate readiness or synthetic check watches dependencies.

### 3. Multi-stage Dockerfile for Container Apps

**apps/storefront-shell/Dockerfile**

```bash
# syntax=docker/dockerfile:1
# Pick a Node LTS version that Angular 22 supports: check the version compatibility table on angular.dev
ARG NODE_VERSION=24

# ---------- Build stage: full toolchain, never shipped ----------
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG BUILD_VERSION=dev
RUN npx nx build storefront-shell --configuration=production

# ---------- Runtime stage: just Node and the build output ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app
# The application builder bundles server code. If you mark packages as external,
# also copy production node_modules into this stage.
COPY --from=build --chown=node:node /src/dist/apps/storefront-shell ./dist
ARG BUILD_VERSION=dev
ENV QC_BUILD_VERSION=${BUILD_VERSION}
USER node
EXPOSE 8080
CMD ["node", "dist/server/server.mjs"]
```

Pair it with a `.dockerignore` that excludes `node_modules`, `dist`, `.git` and local env files. The environment-specific values (`QC_ENVIRONMENT`, `QC_REGION`, `QC_API_BASE_URL`, the App Insights connection string) are **not** in the image. They're set on the Container App, so the same image runs in staging and every production region.

Useful Container Apps settings (flags differ between CLI versions; check `az containerapp --help`):

```bash
# Run several revisions side by side so we can split traffic
az containerapp revision set-mode -n ca-storefront -g rg-quickcart-storefront-prod --mode multiple

# Never scale to zero for the storefront; add replicas when concurrency rises
az containerapp update -n ca-storefront -g rg-quickcart-storefront-prod \
  --min-replicas 2 --max-replicas 40 \
  --scale-rule-name http-concurrency --scale-rule-type http \
  --scale-rule-http-concurrency 60
```

The App Service equivalent, if you choose it instead:

```bash
# Prebuilt output: don't let App Service run a build on deploy
az webapp config appsettings set -g rg-quickcart-storefront-prod -n app-storefront --slot staging \
  --settings SCM_DO_BUILD_DURING_DEPLOYMENT=false QC_ENVIRONMENT=production QC_REGION=eu

az webapp config set -g rg-quickcart-storefront-prod -n app-storefront --slot staging \
  --startup-file "node dist/apps/storefront-shell/server/server.mjs"

# Deploy to staging, smoke-test it, then swap into production (swap back to roll back)
az webapp deploy -g rg-quickcart-storefront-prod -n app-storefront --slot staging \
  --src-path storefront.zip --type zip
az webapp deployment slot swap -g rg-quickcart-storefront-prod -n app-storefront \
  --slot staging --target-slot production
```

Set the **health check path** to `/healthz` in the portal or through the site's `healthCheckPath` setting, and mark environment-specific app settings as **slot settings** so they don't travel during a swap.

### 4. The runtime config loader

**apps/storefront-shell/src/app/config/public-config.ts**

```ts
export interface PublicConfig {
  readonly environment: 'staging' | 'production';
  readonly region: 'eu' | 'us' | 'apac';
  readonly apiBaseUrl: string;
  readonly appInsightsConnectionString: string;
  readonly buildVersion: string;
  readonly features: Readonly<Record<string, boolean>>;
}

export function isPublicConfig(value: unknown): value is PublicConfig {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    (candidate['environment'] === 'staging' || candidate['environment'] === 'production') &&
    typeof candidate['region'] === 'string' &&
    typeof candidate['apiBaseUrl'] === 'string' &&
    typeof candidate['appInsightsConnectionString'] === 'string' &&
    typeof candidate['buildVersion'] === 'string' &&
    typeof candidate['features'] === 'object' &&
    candidate['features'] !== null
  );
}
```

**apps/storefront-shell/src/app/config/runtime-config.ts**

```ts
import { Injectable, InjectionToken, TransferState, inject, makeStateKey, signal } from '@angular/core';
import { PublicConfig, isPublicConfig } from './public-config';

/** Provided only in app.config.server.ts, from environment variables. */
export const SERVER_PUBLIC_CONFIG = new InjectionToken<PublicConfig>('SERVER_PUBLIC_CONFIG');

const CONFIG_STATE_KEY = makeStateKey<PublicConfig>('qc-public-config');

@Injectable({ providedIn: 'root' })
export class RuntimeConfig {
  readonly #transferState = inject(TransferState);
  readonly #serverConfig = inject(SERVER_PUBLIC_CONFIG, { optional: true });
  readonly #config = signal<PublicConfig | null>(null);

  /** Read-only signal for templates and computed values. */
  readonly config = this.#config.asReadonly();

  /** Synchronous access after startup. Throws if read before load() finished. */
  get value(): PublicConfig {
    const config = this.#config();
    if (!config) {
      throw new Error('RuntimeConfig was read before it finished loading');
    }
    return config;
  }

  async load(): Promise<void> {
    // 1. On the server: take it from DI and hand it to the browser through TransferState
    if (this.#serverConfig) {
      this.#transferState.set(CONFIG_STATE_KEY, this.#serverConfig);
      this.#config.set(this.#serverConfig);
      return;
    }

    // 2. In the browser after SSR: already transferred, no extra request
    const transferred = this.#transferState.get(CONFIG_STATE_KEY, null);
    if (transferred) {
      this.#config.set(transferred);
      return;
    }

    // 3. Pure SPA (Admin on SWA): fetch the file the pipeline wrote.
    // Plain fetch, not HttpClient, so interceptors that need the config can't recurse.
    const response = await fetch('/config.json', { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`config.json returned ${response.status}`);
    }
    const json: unknown = await response.json();
    if (!isPublicConfig(json)) {
      throw new Error('config.json is missing required fields');
    }
    this.#config.set(json);
  }
}
```

**apps/storefront-shell/src/app/config/api-base-url.interceptor.ts**

```ts
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { RuntimeConfig } from './runtime-config';

/** Code calls http.get('/api/products'); this prefixes the environment's API origin. */
export const apiBaseUrlInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  const { apiBaseUrl } = inject(RuntimeConfig).value;
  return next(req.clone({ url: `${apiBaseUrl}${req.url}` }));
};
```

**apps/storefront-shell/src/app/app.config.ts**

```ts
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withNavigationErrorHandler } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideClientHydration } from '@angular/platform-browser';
import { routes } from './app.routes';
import { RuntimeConfig } from './config/runtime-config';
import { apiBaseUrlInterceptor } from './config/api-base-url.interceptor';
import { AppErrorHandler, handleChunkNavigationError } from './release/chunk-load-recovery';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Nothing else starts until config is loaded and validated
    provideAppInitializer(() => inject(RuntimeConfig).load()),
    provideRouter(routes, withComponentInputBinding(), withNavigationErrorHandler(handleChunkNavigationError)),
    provideHttpClient(withInterceptors([apiBaseUrlInterceptor])),
    // Incremental hydration and event replay are on by default in v22
    provideClientHydration(),
    { provide: ErrorHandler, useClass: AppErrorHandler },
  ],
};
```

**apps/storefront-shell/src/app/app.config.server.ts**

```ts
import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { SERVER_PUBLIC_CONFIG } from './config/runtime-config';
import { readPublicConfig } from '../public-config.server';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    { provide: SERVER_PUBLIC_CONFIG, useFactory: readPublicConfig },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
```

The server-rendering providers are **shape only**; match them to what `ng add @angular/ssr` generated for your version. The pattern is what matters: the server gets config from DI, the browser gets it from transfer state, and a pure SPA fetches it once.

Here are those three paths through `load()`:

```mermaid
flowchart TB
  s1["RuntimeConfig.load"] --> q1{"Running on the server?"}
  q1 -->|"yes"| a1["Take the config from DI<br/>built from env vars"]
  a1 --> a2["Put it in TransferState<br/>for the browser"]
  q1 -->|"no"| q2{"Config already in<br/>TransferState?"}
  q2 -->|"yes, after SSR"| b1["Use it, no request"]
  q2 -->|"no, a pure SPA"| c1["fetch /config.json<br/>with no-cache"]
  c1 --> q3{"Required fields valid?"}
  q3 -->|"yes"| c2["Set the config signal"]
  q3 -->|"no"| c3["Throw, so startup fails loudly"]
```

### 5. Chunk-load error recovery

**apps/storefront-shell/src/app/release/update-notice.ts**

```ts
import { Injectable, signal } from '@angular/core';

export type UpdateReason = 'chunk-error' | 'new-version' | 'unrecoverable';

/** One place that decides whether to show the "new version" banner. */
@Injectable({ providedIn: 'root' })
export class UpdateNotice {
  readonly #reason = signal<UpdateReason | null>(null);
  readonly #targetUrl = signal<string | null>(null);

  readonly reason = this.#reason.asReadonly();

  offerReload(reason: UpdateReason, targetUrl?: string): void {
    this.#reason.set(reason);
    this.#targetUrl.set(targetUrl ?? null);
  }

  dismiss(): void {
    this.#reason.set(null);
  }

  reloadNow(): void {
    const target = this.#targetUrl();
    if (target) {
      // A full navigation to where the user was going: fresh index.html, fresh chunks
      window.location.assign(target);
    } else {
      window.location.reload();
    }
  }
}
```

**apps/storefront-shell/src/app/release/chunk-load-recovery.ts**

```ts
import { ErrorHandler, Injectable, inject } from '@angular/core';
import { NavigationError } from '@angular/router';
import { Telemetry } from '../telemetry/telemetry';
import { UpdateNotice } from './update-notice';

// Chromium, Firefox and Safari word the same failure differently
const CHUNK_LOAD_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

export function isChunkLoadError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return CHUNK_LOAD_ERROR.test(text);
}

/** Passed to withNavigationErrorHandler. It runs in the app's injection context. */
export function handleChunkNavigationError(event: NavigationError): void {
  if (!isChunkLoadError(event.error)) {
    return;
  }
  inject(Telemetry).trackEvent('chunk_load_error', { url: event.url, source: 'router' });
  inject(UpdateNotice).offerReload('chunk-error', event.url);
}

/** Catches chunk failures that don't go through the router, plus everything else. */
@Injectable()
export class AppErrorHandler extends ErrorHandler {
  readonly #telemetry = inject(Telemetry);
  readonly #notice = inject(UpdateNotice);

  override handleError(error: unknown): void {
    if (isChunkLoadError(error)) {
      this.#telemetry.trackEvent('chunk_load_error', { source: 'error-handler' });
      this.#notice.offerReload('chunk-error');
      return;
    }
    this.#telemetry.trackException(error);
    super.handleError(error);
  }
}
```

**apps/storefront-shell/src/app/release/update-banner.ts**

```ts
import { Component, computed, inject } from '@angular/core';
import { UpdateNotice } from './update-notice';

@Component({
  selector: 'qc-update-banner',
  template: `
    @if (notice.reason(); as reason) {
      <div class="update-banner" role="alert">
        <p>{{ message() }}</p>
        <button type="button" (click)="notice.reloadNow()">Reload</button>
        @if (reason === 'new-version') {
          <button type="button" (click)="notice.dismiss()">Later</button>
        }
      </div>
    }
  `,
})
export class UpdateBanner {
  protected readonly notice = inject(UpdateNotice);

  protected readonly message = computed(() =>
    this.notice.reason() === 'new-version'
      ? 'A new version of QuickCart is ready.'
      : 'QuickCart has been updated. Reload to continue where you were going.',
  );
}
```

For `@defer` blocks, give each one an `@error` sub-block (for example "This section couldn't load. Reload the page.") so a missing deferred chunk degrades gracefully instead of leaving a hole.

### 6. Service worker updates for QuickCart Admin

**apps/admin/ngsw-config.json**

```json
{
  "$schema": "../../node_modules/@angular/service-worker/config/schema.json",
  "index": "/index.html",
  "assetGroups": [
    {
      "name": "app",
      "installMode": "prefetch",
      "resources": {
        "files": ["/favicon.ico", "/index.html", "/manifest.webmanifest", "/*.css", "/*.js"]
      }
    },
    {
      "name": "assets",
      "installMode": "lazy",
      "updateMode": "prefetch",
      "resources": {
        "files": ["/media/**", "/**/*.(svg|png|jpg|jpeg|webp|avif|woff|woff2)"]
      }
    }
  ],
  "navigationUrls": ["/**", "!/**/*.*", "!/**/*__*", "!/**/*__*/**", "!/.auth/**", "!/api/**"]
}
```

`installMode: "prefetch"` for the `app` group downloads **every** chunk of a version, so Gopal's tab never asks the server for a chunk that's gone. The two extra `navigationUrls` exclusions matter on SWA: without them, the service worker would answer `/.auth/login/aad` with the cached `index.html`, and sign-in would silently break. `config.json` isn't listed, so it always goes to the network.

**apps/admin/src/app/release/app-updates.ts**

```ts
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { interval } from 'rxjs';
import { Telemetry } from '../telemetry/telemetry';
import { UpdateNotice } from './update-notice';

const CHECK_EVERY_MS = 30 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class AppUpdates {
  readonly #swUpdate = inject(SwUpdate);
  readonly #notice = inject(UpdateNotice);
  readonly #telemetry = inject(Telemetry);
  readonly #destroyRef = inject(DestroyRef);

  /** Call once, in the browser, after the first render. */
  start(): void {
    if (!this.#swUpdate.isEnabled) {
      return;
    }

    this.#swUpdate.versionUpdates.pipe(takeUntilDestroyed(this.#destroyRef)).subscribe((event) => {
      switch (event.type) {
        case 'VERSION_DETECTED':
          this.#telemetry.trackEvent('sw_version_detected', { hash: event.version.hash });
          break;
        case 'VERSION_READY':
          // The new version is downloaded and cached. Ask; never yank the page away.
          this.#notice.offerReload('new-version');
          break;
        case 'VERSION_INSTALLATION_FAILED':
          this.#telemetry.trackEvent('sw_install_failed', { error: event.error });
          break;
        default:
          break;
      }
    });

    // The service worker can't serve a file this tab needs, and the server no longer has it
    this.#swUpdate.unrecoverable.pipe(takeUntilDestroyed(this.#destroyRef)).subscribe((event) => {
      this.#telemetry.trackEvent('sw_unrecoverable', { reason: event.reason });
      this.#notice.offerReload('unrecoverable');
    });

    // Gopal keeps his tab open for 10 hours: check periodically, not just at startup
    interval(CHECK_EVERY_MS)
      .pipe(takeUntilDestroyed(this.#destroyRef))
      .subscribe(() => {
        void this.#swUpdate.checkForUpdate();
      });
  }
}
```

When the user clicks **Reload** on a `new-version` notice, the reload picks up the new version: the service worker has already cached it. If you prefer to switch without a full reload, `SwUpdate.activateUpdate()` exists, but lazy chunks of the old version can then mismatch the new one; a reload is the safe default.

**apps/admin/src/app/app.config.ts** (the relevant lines)

```ts
import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';

export const swProviders: ApplicationConfig['providers'] = [
  provideServiceWorker('ngsw-worker.js', {
    enabled: !isDevMode(),
    registrationStrategy: 'registerWhenStable:30000',
  }),
];
```

**apps/admin/src/app/app.ts**

```ts
import { Component, afterNextRender, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppUpdates } from './release/app-updates';
import { UpdateBanner } from './release/update-banner';
import { Telemetry } from './telemetry/telemetry';

@Component({
  selector: 'qc-root',
  imports: [RouterOutlet, UpdateBanner],
  template: `
    <qc-update-banner />
    <router-outlet />
  `,
})
export class App {
  constructor() {
    const updates = inject(AppUpdates);
    const telemetry = inject(Telemetry);
    // Browser-only, after first paint: never competes with LCP, never runs on the server
    afterNextRender(() => {
      void telemetry.start();
      updates.start();
    });
  }
}
```

### 7. Application Insights and Core Web Vitals

**apps/storefront-shell/src/app/telemetry/telemetry.ts** (SDK option names: shape only, check the Application Insights JavaScript SDK docs)

```ts
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import type { ApplicationInsights } from '@microsoft/applicationinsights-web';
import type { Metric } from 'web-vitals';
import { RuntimeConfig } from '../config/runtime-config';

type Properties = Record<string, string | number | boolean>;
type PendingCall = (ai: ApplicationInsights) => void;

@Injectable({ providedIn: 'root' })
export class Telemetry {
  readonly #config = inject(RuntimeConfig);
  readonly #router = inject(Router);
  readonly #destroyRef = inject(DestroyRef);
  readonly #pending: PendingCall[] = [];
  #ai: ApplicationInsights | null = null;
  #starting = false;

  /** Lazy-loads the SDK so it never sits in the main bundle. Browser only. */
  async start(): Promise<void> {
    const { appInsightsConnectionString, buildVersion, region, environment } = this.#config.value;
    if (!appInsightsConnectionString || this.#starting) {
      return;
    }
    this.#starting = true;

    const { ApplicationInsights, DistributedTracingModes } = await import('@microsoft/applicationinsights-web');
    const ai = new ApplicationInsights({
      config: {
        connectionString: appInsightsConnectionString,
        // We track Angular route changes ourselves, below
        enableAutoRouteTracking: false,
        // W3C traceparent on calls to our own APIs
        distributedTracingMode: DistributedTracingModes.W3C,
        enableCorsCorrelation: true,
        // Never send correlation headers to third parties: PayGate rejects them
        correlationHeaderExcludedDomains: ['*.paygate.example'],
        enableUnhandledPromiseRejectionTracking: true,
        samplingPercentage: environment === 'production' ? 25 : 100,
      },
    });
    ai.loadAppInsights();
    ai.addTelemetryInitializer((item) => {
      item.data = { ...item.data, buildVersion, region };
    });

    this.#ai = ai;
    this.#pending.splice(0).forEach((call) => call(ai));
    this.#trackRoutes();
    await this.#trackWebVitals();
  }

  trackEvent(name: string, properties: Properties = {}): void {
    this.#run((ai) => ai.trackEvent({ name }, properties));
  }

  trackException(error: unknown): void {
    const exception = error instanceof Error ? error : new Error(String(error));
    this.#run((ai) => ai.trackException({ exception }));
  }

  #run(call: PendingCall): void {
    if (this.#ai) {
      call(this.#ai);
    } else if (this.#pending.length < 100) {
      this.#pending.push(call); // buffer early events, but never grow without bound
    }
  }

  #trackRoutes(): void {
    this.#router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.#destroyRef),
      )
      .subscribe((event) => {
        this.#run((ai) => ai.trackPageView({ name: document.title, uri: event.urlAfterRedirects }));
      });
  }

  async #trackWebVitals(): Promise<void> {
    const { onCLS, onINP, onLCP } = await import('web-vitals');
    const send = (metric: Metric): void => {
      this.#run((ai) =>
        ai.trackMetric(
          { name: `webvitals.${metric.name}`, average: metric.value },
          { rating: metric.rating, navigationType: metric.navigationType, route: location.pathname },
        ),
      );
    };
    onLCP(send);
    onINP(send);
    onCLS(send);
  }
}
```

On the API side, the CORS policy must allow `traceparent` and `tracestate` (and `Request-Id`, `Request-Context` if the SDK sends them) from the storefront and Admin origins. A first KQL query for the on-call dashboard:

```text
customEvents
| where name == "chunk_load_error"
| extend buildVersion =
    tostring(customDimensions.buildVersion)
| summarize errors = sum(itemCount)
    by buildVersion, bin(timestamp, 15m)
| order by timestamp desc
```

A spike right after a deploy means layer 1 (keeping old assets) isn't working. Alert on it. The query sums `itemCount` rather than counting rows: with 25% sampling in production, each stored event stands for about four real ones, and `count()` would report a quarter of the truth.

### 8. Workflow: QuickCart Admin to Static Web Apps

**.github/workflows/admin-swa.yml**

```yaml
name: admin-swa
on:
  pull_request:
    types: [opened, synchronize, reopened, closed]
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write        # OIDC for the asset-archive steps
  pull-requests: write   # the SWA action comments the preview URL on the PR

concurrency:
  group: admin-swa-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  build:
    if: github.event_name == 'push' || github.event.action != 'closed'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - uses: nrwl/nx-set-shas@v4
      - run: npx nx affected -t lint test --parallel=3
      - run: npx nx build admin --configuration=production
      - run: npx playwright install --with-deps chromium
      - run: npx nx e2e admin-e2e
      - uses: actions/upload-artifact@v4
        with:
          name: admin-browser
          path: dist/apps/admin/browser
          retention-days: 30   # keep old artefacts: rollback = redeploy one

  preview:
    if: github.event_name == 'pull_request' && github.event.action != 'closed'
    needs: build
    runs-on: ubuntu-latest
    environment: admin-preview
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: admin-browser
          path: site
      - name: Write runtime config
        run: |
          jq -n \
            --arg api "${{ vars.API_BASE_URL }}" \
            --arg ai "${{ vars.APPINSIGHTS_CONNECTION_STRING }}" \
            --arg ver "${{ github.sha }}" \
            '{environment:"staging", region:"eu", apiBaseUrl:$api, appInsightsConnectionString:$ai, buildVersion:$ver, features:{}}' \
            > site/config.json
      - uses: Azure/static-web-apps-deploy@v1
        with:
          azure_static_web_apps_api_token: ${{ secrets.SWA_ADMIN_DEPLOY_TOKEN }}
          repo_token: ${{ secrets.GITHUB_TOKEN }}
          action: upload
          app_location: site
          skip_app_build: true
          skip_api_build: true

  close-preview:
    if: github.event_name == 'pull_request' && github.event.action == 'closed'
    runs-on: ubuntu-latest
    steps:
      - uses: Azure/static-web-apps-deploy@v1
        with:
          azure_static_web_apps_api_token: ${{ secrets.SWA_ADMIN_DEPLOY_TOKEN }}
          action: close

  production:
    if: github.event_name == 'push'
    needs: build
    runs-on: ubuntu-latest
    environment: admin-production   # required reviewers live here
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: admin-browser
          path: site

      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}

      # Layer 1 of chunk-error defence: SWA replaces the whole site on deploy,
      # so merge recent releases' hashed files back in. A lifecycle rule on the
      # container deletes archived files after 14 days.
      - name: Merge recent hashed assets
        run: |
          mkdir -p archive
          az storage blob download-batch --auth-mode login \
            --account-name "${{ vars.ASSET_ARCHIVE_ACCOUNT }}" --source admin-assets \
            --destination archive --pattern '*-????????.*' --output none
          cp -rn archive/. site/
      - name: Write runtime config
        run: |
          jq -n \
            --arg api "${{ vars.API_BASE_URL }}" \
            --arg ai "${{ vars.APPINSIGHTS_CONNECTION_STRING }}" \
            --arg ver "${{ github.sha }}" \
            '{environment:"production", region:"eu", apiBaseUrl:$api, appInsightsConnectionString:$ai, buildVersion:$ver, features:{}}' \
            > site/config.json

      - uses: Azure/static-web-apps-deploy@v1
        with:
          azure_static_web_apps_api_token: ${{ secrets.SWA_ADMIN_DEPLOY_TOKEN }}
          action: upload
          app_location: site
          skip_app_build: true
          skip_api_build: true

      - name: Archive this release's hashed assets
        run: |
          az storage blob upload-batch --auth-mode login \
            --account-name "${{ vars.ASSET_ARCHIVE_ACCOUNT }}" --destination admin-assets \
            --source site --pattern '*-????????.*' --overwrite false --output none

      - name: Smoke test
        run: |
          # Anonymous visitors must be sent to sign-in, never served the app
          code=$(curl --silent --output /dev/null --write-out '%{http_code}' https://admin.quickcart.example/)
          test "$code" = "302"
```

SWA has a maximum app size per plan, which is one more reason to cap the archive by age. Because Admin requires sign-in for everything, the anonymous smoke test only proves that auth is on; header checks for `index.html` and `config.json` run in a separate scheduled job that signs in with a test account from the project's test fixtures.

### 9. Workflow: storefront to Container Apps with a canary

**.github/workflows/storefront-aca.yml**

```yaml
name: storefront-aca
on:
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write   # OIDC: no Azure secret stored in GitHub

env:
  RESOURCE_GROUP: rg-quickcart-storefront-prod
  APP_NAME: ca-storefront
  ACR_NAME: qcstorefrontacr
  IMAGE: storefront:${{ github.sha }}

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - uses: nrwl/nx-set-shas@v4
      - run: npx nx affected -t lint test --parallel=3
      - run: npx playwright install --with-deps chromium
      - run: npx nx e2e storefront-e2e

  image:
    needs: verify
    runs-on: ubuntu-latest
    environment: storefront-build
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      # Build once, in Azure, tagged by commit. Every environment runs this exact image.
      - run: |
          az acr build --registry "$ACR_NAME" --image "$IMAGE" \
            --build-arg BUILD_VERSION=${{ github.sha }} \
            --file apps/storefront-shell/Dockerfile .

  canary:
    needs: image
    runs-on: ubuntu-latest
    environment: storefront-production   # required reviewers: Chetan's team
    steps:
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Create the new revision with no traffic
        run: |
          SUFFIX="r${GITHUB_SHA::7}"
          echo "NEW_REVISION=${APP_NAME}--${SUFFIX}" >> "$GITHUB_ENV"
          OLD=$(az containerapp ingress traffic show -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --query '[?weight==`100`].revisionName | [0]' -o tsv)
          echo "OLD_REVISION=${OLD}" >> "$GITHUB_ENV"
          az containerapp update -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --image "${ACR_NAME}.azurecr.io/${IMAGE}" --revision-suffix "$SUFFIX"
          # Traffic rules point at named revisions, so the new one starts at 0%
          az containerapp ingress traffic set -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --revision-weight "${OLD}=100" "${APP_NAME}--${SUFFIX}=0"
          az containerapp revision label add -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --label green --revision "${APP_NAME}--${SUFFIX}" --no-prompt
      - name: Smoke-test the green label URL
        run: |
          FQDN=$(az containerapp show -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --query properties.configuration.ingress.fqdn -o tsv)
          GREEN="https://${APP_NAME}---green.${FQDN#*.}"
          curl --fail --silent "$GREEN/healthz" | grep -q "${GITHUB_SHA}"
          curl --fail --silent --dump-header - --output /dev/null "$GREEN/products/headphones-x200" \
            | grep -qi 'cache-control: no-cache'
      - name: Send 10% of shoppers to the new revision
        run: |
          az containerapp ingress traffic set -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --revision-weight "${OLD_REVISION}=90" "${NEW_REVISION}=10"

  promote:
    needs: canary
    runs-on: ubuntu-latest
    environment: storefront-production-promote   # second approval after watching the dashboards
    steps:
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Move all traffic to the new revision
        run: |
          NEW="${APP_NAME}--r${GITHUB_SHA::7}"
          # Name every other revision that has traffic and set it to 0 explicitly,
          # rather than relying on how the CLI treats revisions you leave out.
          OLD=$(az containerapp ingress traffic show -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --query "[?weight > \`0\` && revisionName != '${NEW}'].revisionName" -o tsv)
          WEIGHTS="${NEW}=100"
          for r in $OLD; do WEIGHTS="$WEIGHTS ${r}=0"; done
          az containerapp ingress traffic set -n "$APP_NAME" -g "$RESOURCE_GROUP" \
            --revision-weight $WEIGHTS
          echo "Rollback target: $OLD"
          # Keep the old revision running for an hour so rollback is instant:
          # az containerapp ingress traffic set ... --revision-weight "<old>=100" "${NEW}=0"
```

Between `canary` and `promote`, the approver watches Application Insights: failure rate, chunk-load errors, LCP and INP for the new `buildVersion` versus the old one. The label URL format and CLI flags can change; check the Container Apps docs and `az containerapp --help` for your CLI version.

Here's the life of one storefront release through that workflow:

```mermaid
stateDiagram-v2
  state "Image built, tagged by commit" as Built
  state "New revision at 0 percent, label green" as Dark
  state "10 percent of shoppers" as Canary
  state "100 percent of shoppers" as Live
  state "Old revision serves 100 percent" as Old
  [*] --> Built: verify job passes
  Built --> Dark: first approval
  Dark --> Canary: green URL smoke test passes
  Dark --> Old: smoke test fails, no shopper ever saw it
  Canary --> Live: second approval after watching the dashboards
  Canary --> Old: errors rise, move the weight back
  Live --> Old: rollback while the old revision is still running
  Live --> [*]
```

**The Azure DevOps alternative** (the same shape for Admin; task versions are shape only):

```yaml
trigger:
  branches:
    include: [main]

stages:
  - stage: Build
    jobs:
      - job: build
        pool:
          vmImage: ubuntu-latest
        steps:
          - task: UseNode@1
            inputs:
              version: '24.x'
          - script: npm ci && npx nx run-many -t lint test build -p admin
            displayName: Lint, test, build
          - publish: dist/apps/admin/browser
            artifact: admin-browser

  - stage: Production
    dependsOn: Build
    jobs:
      - deployment: deploy_admin
        environment: admin-production   # approvals and checks are configured on the environment
        pool:
          vmImage: ubuntu-latest
        strategy:
          runOnce:
            deploy:
              steps:
                - download: current
                  artifact: admin-browser
                - script: ./tools/write-config.sh "$(Pipeline.Workspace)/admin-browser" production
                  displayName: Write runtime config
                - task: AzureStaticWebApp@0
                  inputs:
                    workingDirectory: $(Pipeline.Workspace)
                    app_location: admin-browser
                    skip_app_build: true
                    skip_api_build: true
                    azure_static_web_apps_api_token: $(SWA_ADMIN_DEPLOY_TOKEN)
```

### 10. Front Door routes and caching in Bicep (shape only)

**infra/front-door.bicep** (property names and API versions: check the Bicep reference for `Microsoft.Cdn/profiles`)

```ts
param storefrontOriginHost string   // Container Apps ingress FQDN
param apiOriginHost string          // App Service default host name of the BFF
param remotesOriginHost string      // Blob static website host for federation remotes

resource profile 'Microsoft.Cdn/profiles@2024-02-01' = {
  name: 'afd-quickcart'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }   // Premium for managed WAF rules and Private Link
}

resource endpoint 'Microsoft.Cdn/profiles/afdEndpoints@2024-02-01' = {
  parent: profile
  name: 'www-quickcart'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}

resource storefrontGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  parent: profile
  name: 'storefront-ssr'
  properties: {
    loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 3, additionalLatencyInMilliseconds: 50 }
    healthProbeSettings: { probePath: '/healthz', probeRequestType: 'GET', probeProtocol: 'Https', probeIntervalInSeconds: 30 }
  }
}

resource storefrontOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: storefrontGroup
  name: 'container-apps-primary'
  properties: {
    hostName: storefrontOriginHost
    originHostHeader: storefrontOriginHost
    httpsPort: 443
    priority: 1
    weight: 1000
    enabledState: 'Enabled'
  }
}

// apiGroup and remotesGroup (with their origins) follow the same pattern: omitted for brevity

resource angularCaching 'Microsoft.Cdn/profiles/ruleSets@2024-02-01' = {
  parent: profile
  name: 'AngularCaching'
}

// Only HASHED file names get a one-year immutable cache. config.json, ngsw.json,
// ngsw-worker.js and remoteEntry.json don't match and keep the origin's no-cache.
resource hashedAssets 'Microsoft.Cdn/profiles/ruleSets/rules@2024-02-01' = {
  parent: angularCaching
  name: 'HashedAssetsImmutable'
  properties: {
    order: 1
    conditions: [
      {
        name: 'UrlFileName'
        parameters: {
          typeName: 'DeliveryRuleUrlFilenameConditionParameters'
          operator: 'RegEx'
          matchValues: ['-[A-Z0-9]{8}\\.(js|css|woff2)$']
          negateCondition: false
        }
      }
    ]
    actions: [
      {
        name: 'RouteConfigurationOverride'
        parameters: {
          typeName: 'DeliveryRuleRouteConfigurationOverrideActionParameters'
          cacheConfiguration: {
            queryStringCachingBehavior: 'IgnoreQueryString'
            cacheBehavior: 'OverrideAlways'
            cacheDuration: '365.00:00:00'
            isCompressionEnabled: 'Enabled'
          }
        }
      }
      {
        name: 'ModifyResponseHeader'
        parameters: {
          typeName: 'DeliveryRuleHeaderActionParameters'
          headerAction: 'Overwrite'
          headerName: 'Cache-Control'
          value: 'public, max-age=31536000, immutable'
        }
      }
    ]
    matchProcessingBehavior: 'Continue'
  }
}

resource storefrontRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  parent: endpoint
  name: 'storefront'
  dependsOn: [storefrontOrigin]
  properties: {
    originGroup: { id: storefrontGroup.id }
    patternsToMatch: ['/*']
    supportedProtocols: ['Http', 'Https']
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    ruleSets: [{ id: angularCaching.id }]
    cacheConfiguration: {
      // Default: honour the origin's Cache-Control (SSR HTML says no-cache)
      queryStringCachingBehavior: 'UseQueryString'
      compressionSettings: {
        isCompressionEnabled: true
        contentTypesToCompress: ['text/html', 'text/css', 'application/javascript', 'application/json', 'image/svg+xml']
      }
    }
  }
}

// The /api/* route points at the BFF origin group with NO cacheConfiguration (caching off).
// The /remotes/* route points at the Blob origin group with the same rule set.
// A securityPolicies resource attaches the WAF policy to the endpoint.
```

The most specific pattern wins in Front Door routing, so `/api/*` and `/remotes/*` beat `/*`. After each deploy of unhashed files, either rely on `no-cache` revalidation or purge just those paths: `az afd endpoint purge` with `--content-paths '/config.json' '/federation.manifest.json'`.

### Production guardrails

- [ ] **One build per commit.** The same browser folder or image goes to every environment; nothing environment-specific is compiled in.
- [ ] `config.json` (or the SSR server's env vars) is **validated at startup**; a missing or wrong value fails fast and loudly.
- [ ] **No secrets in the bundle or in `config.json`.** Server secrets live in Key Vault, accessed by managed identity.
- [ ] CI authenticates to Azure with **OIDC federated credentials** scoped to specific environments; no long-lived Azure secrets in GitHub.
- [ ] Production deploys need an **approval** in a GitHub or Azure DevOps environment.
- [ ] Hashed files: `public, max-age=31536000, immutable`. `index.html`, SSR HTML, `config.json`, `ngsw.json`, `ngsw-worker.js`, manifests and `remoteEntry.json`: `no-cache`. Verified by a post-deploy `curl -I` through Front Door.
- [ ] The SPA fallback **excludes** static file types, `/.auth/*` and `/api/*`; a missing chunk returns 404, not HTML.
- [ ] Recent releases' hashed assets stay available (additive uploads or merged archive) for at least as long as your longest-lived tab.
- [ ] Router chunk errors and `@defer` failures show a **reload prompt** with a loop guard; unsaved work is never discarded silently.
- [ ] Admin uses `@angular/service-worker` with `SwUpdate` prompts and `unrecoverable` handling; `navigationUrls` excludes `/.auth/**` and `/api/**`.
- [ ] Angular SSR is **not** on Static Web Apps; it runs on App Service (Linux, Node) or Container Apps, with `/healthz`, minimum replicas or Always On, and the allowed-hosts setting configured.
- [ ] Rollback is rehearsed: slot swap back, revision traffic back, or redeploy of a kept artefact, each in under a minute.
- [ ] Origins accept traffic **only from your Front Door** profile; WAF policy attached; classic Front Door migration planned before 31 March 2027.
- [ ] The Application Insights SDK loads after first render, in the browser only, with sampling, `buildVersion` on every item, and correlation headers **excluded** for third-party domains.
- [ ] LCP, INP and CLS from real users are tracked per route and per release; alerts fire on chunk-load error spikes.
- [ ] Feature flags are evaluated on the server or BFF; the browser receives results, not rules or credentials.
- [ ] CSP, HSTS, `nosniff`, `Referrer-Policy` and `Permissions-Policy` are set; CSP went through report-only first.
- [ ] PR preview environments are protected (auth or equivalent) and marked `noindex`; they never point at production data.

## War stories

> **Production war story:** **The header PayGate didn't expect.** A week after RUM went live, Pallavi's dashboard showed card payments failing for every shopper in the 25% sample, and only for them. The Application Insights SDK was adding correlation headers to **every** cross-origin `fetch`, including PayGate's tokenisation endpoint. PayGate's CORS preflight didn't allow `traceparent` or `Request-Id`, so the browser blocked the request before it left. Sampling made it look random. Fix: `correlationHeaderExcludedDomains` for PayGate's domains (and, more strictly, enabling correlation only for QuickCart's own API hosts), plus a contract test that runs the payment step with telemetry **on**. Lesson: telemetry is code that runs in production; test it like code.

> **Production war story:** **The index.html that was cached for a year (a well-known public pattern).** A common mistake across the industry: a CDN rule says "cache `/*` for one year, immutable" because the hashed files deserve it, and `index.html` gets swept up in it. After the next deploy, returning visitors keep loading the old `index.html` from their **browser** cache, pointing at old chunks that are eventually deleted. Purging the CDN doesn't help, because the stale copy lives in millions of browsers you can't reach. Teams end up waiting out the cache or shipping workarounds on a different URL. The fix is preventive only: never put a long `max-age` on unhashed files, and assert the header in the pipeline.

> **Production war story:** **The preview environment Google found.** QuickCart's first SWA preview environments were public by default, and one PR's preview linked to itself from a test page. Weeks later a search for "QuickCart refunds" showed a preview URL in the results, complete with a staging banner. No customer data leaked, because previews only ever point at staging, but Chetan made three rules that day: previews require sign-in, every preview response carries `X-Robots-Tag: noindex`, and preview builds can never receive production config.

## Interview corner

**Q: Where would you host an Angular SPA and an Angular SSR app on Azure, and why?**
SPA: Azure Static Web Apps (navigation fallback, Entra ID auth, PR previews, linked APIs). SSR: App Service (Linux, Node) or Azure Container Apps, because SWA doesn't support Angular SSR. Put Front Door Standard or Premium in front for caching, compression and WAF. More in [Interview bank, Tier 3](#ng-interview-tier3).

**Q: Users get "Failed to fetch dynamically imported module" after every deploy. Explain and fix.**
Their tab runs an older `main.js` that references chunks the deploy deleted. Keep recent releases' hashed assets, make the SPA fallback exclude static files so misses are honest 404s, catch the error with `withNavigationErrorHandler` and `@defer @error` to prompt a reload, and for long-lived tabs use the service worker with `SwUpdate`. Measure it with RUM. Practise the debugging story in [Live coding, debugging and frontend system design](#ng-interview-practical).

**Q: What does "build once, deploy many" mean for an Angular app?**
One artefact per commit, promoted through environments; environment-specific values come from `config.json` written at deploy time (loaded with `provideAppInitializer`) or from server env vars transferred with `TransferState`. Only public values go to the browser. More in [Tier 2](#ng-interview-tier2).

**Q: How do you correlate a browser click with a backend failure?**
The Application Insights JS SDK in W3C mode sends `traceparent` on API calls; the backend's OpenTelemetry continues the trace, so one operation ID spans browser, BFF and APIs. Allow the headers in CORS and exclude third-party domains. More in [Tier 3](#ng-interview-tier3).

**Q: Which cache headers do Angular build outputs need?**
Hashed JS, CSS and media: one year, `immutable`. `index.html`, SSR HTML, `config.json`, `ngsw.json`, the service worker script and federation manifests: `no-cache`. APIs: not cached at the edge. More in [Tier 1](#ng-interview-tier1).

## Check your understanding

1. Which two files in `dist/` must never be cached for a year, and why is `main-4FJ2KQ7A.js` safe to cache forever?

<details><summary>Answer</summary>

`index.html` and `config.json` (also `ngsw.json` and federation manifests): same name, new content every release. `main-4FJ2KQ7A.js` is named after its content, so that name always means the same bytes.

</details>

2. Where would you run the server-rendered storefront: Static Web Apps, App Service or Container Apps?

<details><summary>Answer</summary>

App Service (Linux, Node) or Container Apps. Static Web Apps doesn't support Angular SSR. QuickCart picked Container Apps for revisions, traffic splits and Black Friday scale-out.

</details>

3. A missing chunk returns `index.html` with status 200. What does the user see, and what's the fix?

<details><summary>Answer</summary>

A MIME-type error ("expected a JavaScript module") and a dead button. Exclude static file types from the SPA fallback so it's an honest 404, keep old hashed files, and catch the error with a reload prompt.

</details>

4. Why is "one build per environment" dangerous even when every build succeeds?

<details><summary>Answer</summary>

The artefact tested in staging isn't the one in production, and a human picks which artefact goes where. Build once and inject config at deploy or run time.

</details>

5. Your chunk-error query uses `count()` and shows 50 errors after a deploy, with 25% sampling. Roughly how many happened?

<details><summary>Answer</summary>

About 200. Each stored event stands for about four. Sum `itemCount` instead of counting rows.

</details>

6. During a 90/10 canary, a shopper's page from the new revision fails to load one chunk. Why, and what fixes it?

<details><summary>Answer</summary>

Traffic is split per request, so the chunk request landed on the old revision, which doesn't have the new file. Serve hashed files from shared storage that both revisions' pages can reach, uploaded before traffic shifts.

</details>

## Key takeaways

- `ng build` produces **hashed files** (cache forever) and **unhashed files** (never cache long). Every caching rule follows from that.
- **Static Web Apps** for SPAs and prerendered sites; **App Service (Linux, Node)** or **Container Apps** for Angular SSR. SWA isn't the place for Angular SSR.
- Put **Azure Front Door Standard or Premium** in front: caching rules, compression, WAF, path-based routing. Classic retires on 31 March 2027.
- Old tabs break because their chunks are gone: **keep old assets, catch chunk errors with a reload prompt, and use `SwUpdate` for long-lived tabs**.
- **Build once, deploy many**: runtime `config.json` or server env vars, validated at startup. Secrets stay in Key Vault, on servers.
- CI/CD with **GitHub Actions and OIDC** (or Azure DevOps with workload identity federation), PR preview environments and approvals.
- Rollback in seconds with **slots**, **revisions and traffic splitting**, or a **kept artefact**.
- **Real-user monitoring** with the Application Insights browser SDK, correlated with backend traces, plus Core Web Vitals from real phones like Asha's.
- Evaluate **feature flags** from App Configuration on the server; send results, not rules.
- Set **CSP, HSTS** and friends in SWA config, the SSR server or Front Door rules.

## Sources

- Angular, Deployment guide: https://angular.dev/tools/cli/deployment
- Angular, Server-side and hybrid rendering guide: https://angular.dev/guide/ssr
- Angular, Service workers guide (including communicating with the service worker, `SwUpdate`): https://angular.dev/ecosystem/service-workers
- Angular, Security guide (CSP and nonces): https://angular.dev/best-practices/security
- Angular, Routing guide (lazy loading and navigation errors): https://angular.dev/guide/routing
- Microsoft Learn, Azure Static Web Apps documentation (configuration, authentication, preview environments, APIs): https://learn.microsoft.com/azure/static-web-apps/
- Microsoft Learn, Configure Azure Static Web Apps: https://learn.microsoft.com/azure/static-web-apps/configuration
- Microsoft Learn, Azure Front Door documentation (routes, rule sets, caching, WAF, classic retirement): https://learn.microsoft.com/azure/frontdoor/
- Microsoft Learn, Configure a Node.js app for Azure App Service: https://learn.microsoft.com/azure/app-service/configure-language-nodejs
- Microsoft Learn, Set up staging environments (deployment slots) in Azure App Service: https://learn.microsoft.com/azure/app-service/deploy-staging-slots
- Microsoft Learn, Use Key Vault references in App Service: https://learn.microsoft.com/azure/app-service/app-service-key-vault-references
- Microsoft Learn, Azure Container Apps documentation (revisions, traffic splitting, scale rules): https://learn.microsoft.com/azure/container-apps/
- Microsoft Learn, Revisions in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/revisions
- Microsoft Learn, Azure Monitor and Application Insights (JavaScript SDK for browsers): https://learn.microsoft.com/azure/azure-monitor/
- Microsoft Learn, Azure App Configuration (feature flags, JavaScript provider): https://learn.microsoft.com/azure/azure-app-configuration/
- Microsoft Learn, Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Microsoft Learn, Azure Pipelines documentation (environments, approvals, workload identity federation): https://learn.microsoft.com/azure/devops/pipelines/
- GitHub Docs, GitHub Actions (OpenID Connect, environments and deployment protection rules): https://docs.github.com/actions
- web.dev, Web Vitals: https://web.dev/articles/vitals
- GoogleChrome `web-vitals` library: https://github.com/GoogleChrome/web-vitals
- MDN, Content Security Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
- MDN, `Strict-Transport-Security`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security
- MDN, `Cache-Control`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Cache-Control
- W3C, Trace Context: https://www.w3.org/TR/trace-context/
