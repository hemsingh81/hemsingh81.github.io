---
title: Chapter 16 · Deploying Angular to Azure
track: Angular
date: 2026-12-01
summary: How QuickCart replaced hand-built, per-environment deploys with one immutable build promoted through GitHub Actions to Static Web Apps and Container Apps behind Azure Front Door, with runtime config, chunk-error recovery, safe rollbacks and real-user monitoring.
---

"Order confirmed", says the page, in a friendly green. The shopper closes the laptop and is happy. But nothing will ever ship. After this chapter, you can release an Angular app on Azure so that such a message is true. Old tabs keep working, and the way back is short.

## Learning objectives

After reading this page, you'll be able to:

- Choose where to host an Angular SPA and an SSR app on Azure
- Explain which files can be cached for a long time
- Build once and use the same build in every environment
- Recover when an old tab can't load a file
- Release safely and roll back quickly

## In short

Three habits change in this chapter. After them, a release should feel ordinary.

A deploy should be a **boring button**, not a 14-step wiki page. In this chapter QuickCart changes three things:

- It stops building on a laptop.
- It stops putting API URLs inside the bundles (the built JavaScript files).
- It stops learning about browser failures from support tickets.


## Words you need

| Word | Simple meaning |
|---|---|
| Deploy | Put a new version of the app on the servers |
| SPA | Single-page app. It runs fully in the browser |
| SSR | Server-side rendering. A server builds the HTML for each request |
| Bundle / chunk | A built JavaScript file. A chunk is one piece of the app |
| Hash | A short code made from a file's content |
| Cache | A saved copy, so you do not download it again |
| CDN / edge | Servers near the user that keep cached copies |
| Artefact | The output of a build, ready to deploy |
| Pipeline (CI/CD) | Automatic steps that build, test and deploy code |
| Rollback | Go back to the previous version |
| Secret | A password or key that nobody else may see |
| RUM | Real-user monitoring. The app reports what users experience |
| OIDC | A sign-in standard that uses short-lived tokens |
| Canary | Send a small part of the traffic to the new version first |
## The crisis

It is an ordinary release day. Manoj has a list, and he follows it step by step.

**Year 4, week 30. Thursday, 15:30. Release day.**

Manoj has two monitors and a cold cup of chai. The left one shows the runbook (the step-by-step guide). The right one shows four terminal tabs with almost the same prompts.

Amit's team is waiting for a refunds fix. Support has asked for it for a week. Nothing about this afternoon feels risky. That is the risk.

Manoj opens the wiki page "Storefront and Admin deploy runbook (v7)". It has **14 steps**. Step 3 says "build each environment separately". Every environment needs its own build. This is because the API URLs are in `environment.staging.ts`, `environment.prod-eu.ts`, `environment.prod-us.ts` and `environment.prod-apac.ts`. The CLI puts the right file in at build time.

So Manoj runs `ng build` four times on his laptop. Each build takes six minutes. Then he zips each output and uploads it. Before each upload, he deletes the old files "to keep things clean".

**16:40.** Production EU is live. Manoj moves on to the US.

**16:52.** At a fulfilment centre (a warehouse that packs orders), Pankaj clicks **Refunds** in QuickCart Admin. His tab has been open since 07:00. Nothing happens. He clicks again. Nothing. The browser console says this, but Pankaj never opens it:

```text
TypeError: Failed to fetch dynamically imported module:
https://admin.quickcart.example/chunk-7QF3K2LM.js
```

Pankaj's tab still runs **this morning's** `main.js`. That file knows that the refunds code is in `chunk-7QF3K2LM.js`. That chunk was deleted at 16:40.

Some other users see an even stranger error. The server has an SPA fallback: for a missing file, it sends `index.html`. So it answered the missing `.js` request with `index.html`.

The browser expected a JavaScript module but got `text/html`, and it complained.

**17:05.** Production US goes live. Manoj uploaded the build from the wrong terminal tab: the **staging** build.

**17:31.** Seema, the CFO, messages Meera: "US sales stopped at 17:05. Is something wrong?" For 26 minutes, US shoppers sent orders to the **staging API** (the test system). 58 of them saw a green "Order confirmed" page.

> **Anjali:** Were any of them charged?
>
> **Vivek:** No. Staging talks to PayGate's sandbox (test system), so no real money moved. But 58 customers think they have ordered, and nothing will ship.
>
> **Anjali:** At least nobody was charged twice. Or once.

Support spends the evening sending 58 apology emails. At the same time, 37 tickets arrive from Admin users: "Refunds button does nothing", "page goes blank when I click Orders".

**18:10.** Post-incident call.

> **Suresh:** How many users hit those chunk errors?
>
> **Manoj:** I don't know. The API dashboards were green the whole time. The errors happen in browsers, and we don't collect anything from browsers.
>
> **Meera:** So the honest answer to "what happens at 3 a.m.?" is "support tickets tell us at 9 a.m."
>
> **Manoj:** And rolling back means rebuilding last week's commit four times. About 40 minutes.

You write five problems on the whiteboard:

| # | Problem | Today |
|---|---|---|
| 1 | Deploys are manual and built on a laptop | 14 steps, about 2 hours, one tired human |
| 2 | Old tabs break after every deploy | 37 tickets this time; real number unknown |
| 3 | Config is baked into the bundle | 4 builds per release; the artefact tested in staging isn't the one in production |
| 4 | No real-user monitoring | Browser failures are invisible |
| 5 | Rollback means rebuilding | About 40 minutes |

> **Aha!** None of these is an Angular bug. They are all **delivery** bugs (bugs in how we ship the app). The fix is a pipeline that does four things:
>
> - It builds **one** artefact.
> - It moves that artefact through the environments, and adds the config when the app runs.
> - It keeps old files long enough for old tabs.
> - It reports what browsers really experience.

## How it works in plain English

First comes what a build produces. Then come hosting, caching, the pipeline and monitoring.

> [!IMPORTANT]
> Files with a hash in the name can be cached for a long time. Files that keep the same name, such as `index.html`, must not.

### What `ng build` actually produces

**In plain English:** a production build turns your TypeScript into a folder of plain files. Any web server can send these files. Some files change every release, and some never change. This decides every caching and deployment rule in this chapter.

Run a production build and look in `dist/`. A client-rendered app (the browser builds the page), like QuickCart Admin, gets a `browser` folder. The server-rendered storefront ([Chapter 12](#ng-ssr)) also gets a `server` folder:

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

The exact file names and extras change between versions. For example, you may see a client-only shell for client-rendered routes, or a list of prerendered routes. Look at your own output once. It is worth five minutes.

Two kinds of files matter:

- **Hashed files** (`main-4FJ2KQ7A.js`). The hash is a fingerprint of the content. If one character changes, the name changes. So one name **always** means the same bytes. It is safe to cache it **forever**.
- **Unhashed files** (`index.html`, `config.json`, `ngsw.json`, `federation.manifest.json`). The name stays the same, but the content changes every release. You must **never** cache these for long.

Think of a library. Nobody edits a book that is already there. A new edition gets a new catalogue number (hashed files).

The **card catalogue** (`index.html`) is rewritten every day to point to the current editions. You may copy a book and keep the copy forever. You must never copy the catalogue and trust it next month.

But a library keeps every old edition on the shelf. A web host keeps only your last deploy, unless you make it keep more.

```mermaid
flowchart LR
  IDX["index.html<br/>no-cache"] --> MAIN["main-HASH.js<br/>cache forever"]
  MAIN --> C1["chunk-HASH.js<br/>cache forever"]
  MAIN --> C2["chunk-HASH.js<br/>cache forever"]
  IDX --> CSS["styles-HASH.css<br/>cache forever"]
  MAIN -.->|"fetched at startup"| CFG["config.json<br/>no-cache"]
```

**A worked example: a one-line fix to refunds.** Amit's team changes one line in the refunds screen. This is what the next build renames:

| File | New name? | Why |
|---|---|---|
| The refunds chunk | Yes | Its content changed |
| `main-*.js` | Yes | It contains the refunds chunk's *name*, which changed |
| `index.html` | Same name, new content | It points at the new `main` |
| The other 40 chunks and `styles-*.css` | No | Not a byte changed |

A returning user downloads two small files and gets everything else from cache. The bad side: Pankaj's open tab still has the old `main`. It still asks for the old refunds chunk.

> **Boundary check:** a hash only proves "same bytes", not "same behaviour". An upgrade of Angular or the build tool renames almost every file. So the release after an upgrade hurts old tabs and cold (empty) caches the most.

**Edge cases and exceptions:**

- **Files in `public/`** are copied as they are, with **no** hash. Put a `public/logo.svg` behind a one-year cache rule, and users see the old logo for a year. If you want images hashed, reference them from CSS or components. Or give `public/` files a short cache.
- **`outputHashing` switched off** in some configuration means every file is "unhashed". Check `angular.json` for each configuration that you deploy.

### Two kinds of apps, two kinds of hosting

QuickCart has two very different frontends:

- **QuickCart Admin** is a pure single-page app (SPA). After the build it is **just files**. Any static host (a server that only sends files) can serve it.
- **QuickCart Storefront** is server-rendered. For every page request, Angular runs in a **Node.js process** and creates the HTML. It needs a place that runs a server.

**An everyday example:** one shop sells ready-made sandwiches from a fridge. This is the SPA: any shelf will do. A kitchen makes each order fresh.

This is SSR: you need cooks at work.

> **Vivek:** "And prerendering? Is that a fridge or a kitchen?"
>
> **You:** "Both. The kitchen makes every sandwich at 6 a.m. and puts them in the fridge. That works until the price on the label changes at noon."

| Option | Serves | Runs Node SSR? | Best for |
|---|---|---|---|
| **Azure Static Web Apps** | Static files, globally | No (not for Angular SSR) | SPAs and fully prerendered sites: QuickCart Admin |
| **Blob Storage static website + Front Door** | Static files | No | Static files you want full control over, such as micro-frontend remotes |
| **App Service (Linux, Node)** | A Node process | Yes | SSR with the simplest operational model, slots for swap and rollback |
| **Azure Container Apps** | A container | Yes | SSR with revisions, traffic splitting and fine-grained scale rules |

> **Watch out!** Azure Static Web Apps is **not** the place for Angular SSR. It supports SPAs and prerendered output. It does not support Angular server-side rendering. Run the SSR server on **App Service (Linux, Node)** or **Azure Container Apps**.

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

> **Boundary check:** you decide "SSR or not" for each route, not for the whole app. A storefront can prerender its static help pages, server-render product pages and client-render the account area. It still needs a Node host for the routes that render on each request.

### Azure Static Web Apps for the Admin SPA

**Azure Static Web Apps** (SWA) serves static files from a global network. It also adds the things that an SPA always needs. You set all of it in one file, `staticwebapp.config.json`, in the root of your build output. In an Angular project, put it in `public/` and the build copies it there.

- **`navigationFallback`.** Angular's router works in the browser. Someone may open `https://admin.quickcart.example/orders/QC-20417` directly. There is no file at that path. The fallback rule says "for unknown paths, send `/index.html`". Then Angular's router does the rest. It is like a hotel receptionist: "There is no outside door for room 417. Come in through the lobby and the lift will take you."
- **`exclude`** in that fallback is just as important. Requests for `.js`, `.css`, images and fonts must **never** fall back to `index.html`. If they do, a missing chunk returns HTML with a 200 status. Then you get the MIME-type (file type) error from the crisis, not an honest 404.
- **`routes`** add rules for each path: required roles, redirects, rewrites and response headers.
- **`globalHeaders`** add headers to every response: security headers such as CSP and HSTS.
- **Built-in authentication (sign-in).** SWA can sign users in with **Microsoft Entra ID** at `/.auth/login/aad`. It shows the signed-in user at `/.auth/me`. Routes can require roles such as `authenticated`, or custom roles that you assign. For Admin, no anonymous request ever reaches the app's files.
- **Preview environments.** Every pull request gets its own temporary URL with that PR's build. Divya can try a new refunds screen before it merges.
- **Linked backends.** SWA can forward `/api/*` to an Azure Functions app, App Service, Container Apps or API Management. Then the SPA and its API share an origin (same web address). Check which plans support it.

**A worked example: four requests to Admin, after the fix.**

| Request | What SWA does | Result |
|---|---|---|
| `/orders/QC-20417`, a deep link | No file there, so the navigation fallback serves `/index.html` | 200, Angular's router shows the order |
| `/chunk-OLD12345.js`, deleted | Excluded from the fallback | An honest 404, so the error handler can prompt a reload |
| `/.auth/login/aad` | Built-in authentication | Redirect to Microsoft Entra ID |
| `/api/refunds` | Linked backend | Proxied to the BFF on the same origin |

> **Watch out!** SWA route rules protect what the **server sends**. After Angular is loaded, moving between pages does not ask the server. So you still need route guards ([Chapter 7](#ng-routing)) for the UI. Above all, you need role checks in the **API**. A role rule on `/refunds/*` is a nice extra, but it is not your main security protection.

> **Boundary check:** SWA replaces the whole site on every deploy. Each plan has a maximum app size. SWA also has fewer cache and routing options than Front Door. That is the price of hosting with no operations work. Check your plan's limits before you store months of old chunks in it.

### Blob static website, and why it's handy for remotes

An Azure Storage account can serve a container named `$web` as a **static website**. It is simple and flexible, but it has few features:

- There is no SPA fallback, only an "error document". It returns your `index.html` with a **404 status**, which confuses crawlers (search robots) and monitoring.
- There is no sign-in.
- You need Front Door for a custom domain with HTTPS, and for caching.

Its big strength is that uploads **add** files. Upload release 42, and release 41's chunks are still there unless you delete them. So Blob is a great home for files that must live longer than one release. An example is the Checkout and Catalog **micro-frontend remotes** (separately deployed app parts) from [Chapter 15](#ng-micro-frontends).

**An everyday example:** a self-storage room. You keep adding boxes, and nothing is thrown away unless you do it. But a storage room has a fixed size, and a container just grows. So give it a lifecycle rule (automatic cleanup) that deletes hashed files older than your longest-open tab.

> **Boundary check:** adding files protects *old* tabs. It does not make a release atomic (all at once). During a large upload, a new `remoteEntry.json` can point to chunks that are not uploaded yet. Upload hashed files first and the unhashed entry files last.

### App Service (Linux, Node) for the SSR storefront

**In plain English:** App Service is a managed place to run one Node process per instance. It has health checks and a spare copy (the slot) that you can swap in.

**App Service** runs your Node server with very little setup:

- The **startup command** is `node dist/apps/storefront-shell/server/server.mjs` (adjust to your output path).
- App Service tells your app which port to listen on with the **`PORT`** environment variable. The `server.ts` file that the CLI creates already reads `process.env['PORT']`.
- The **health check** setting calls a path such as `/healthz`. It stops sending traffic to instances that fail.
- **Deployment slots** (Standard tier and up; check your plan) give you a `staging` copy of the app with its own URL. Deploy there, warm it up, test it, then **swap** it with production. If something is wrong, swap back in seconds. Settings marked as **slot settings** stay with the slot. So staging keeps staging's config after a swap.
- **Key Vault references** let an app setting point to a secret, such as `@Microsoft.KeyVault(SecretUri=...)`. The app's managed identity (an Azure identity with no password) reads it.

**A worked example: a slot swap.**

- At 10:00 the pipeline deploys release 42 to `staging`.
- At 10:02 it warms `/healthz` and three product pages.
- At 10:04 it swaps. Production now runs 42, and `staging` has 41.
- At 10:20 many errors appear. A swap back takes seconds, because 41 is still running and warm.

> **Boundary check:** a swap moves the code and every setting that is **not** marked as a slot setting. If `QC_REGION` is not a slot setting, staging's value goes into production with the swap. Slots also share the plan's servers. So when you warm a busy staging slot, you take CPU from production.

### Azure Container Apps for the SSR storefront

**Azure Container Apps** (ACA) runs containers, and you do not manage Kubernetes. For an SSR storefront it adds three useful things:

- **Revisions.** Every deploy creates a **revision** (a fixed version that never changes). In *multiple-revision mode*, several revisions run side by side.
- **Traffic splitting and labels.** Send 90% of traffic to revision 41 and 10% to revision 42. Give revision 42 a **label** such as `green`. Then it gets its own URL, so you can run quick tests before any customer sees it. To roll back, move the traffic back.
- **Scale rules.** An **HTTP scale rule** adds replicas (copies of the app) when one replica has too many requests at the same time. Keep **minimum replicas** at 1 or more. Then the first shopper of the morning does not wait for a cold start (slow first start).

**A worked example: sizing the scale rule.** Requests in progress = requests per second × seconds for each request (Little's Law). These numbers are illustrative.

On a normal Tuesday:

- There are 600 requests per second, at 150 ms each.
- So about 90 requests are in progress.
- At 60 for each replica, that is 2 replicas.

On Black Friday, traffic is about twelve times higher:

- There are 7,200 requests per second.
- About 1,080 are in progress.
- You need 18 replicas.

The `--max-replicas 40` limit leaves spare room for slower responses under load.

**Edge cases and exceptions:**

- **Traffic is split for each request, not for each shopper.** HTML from revision 42 can ask for a chunk that only revision 42 has. The next request may go to revision 41. Serve hashed files from a store that every revision can read (Blob behind Front Door, uploaded before traffic moves). Check the docs before you rely on session affinity (one user stays on one server) with multiple revisions.
- **Cold replicas.** A new replica must start Node and load the server bundle before it is useful. So add replicas early (use a lower limit), not late.

> **Meera:** "App Service or Container Apps. Which one is better?"
>
> **You:** "Both are good. We took Container Apps for two reasons. On Black Friday, we need many more copies quickly. And Amit's team wants to give a new version 10% of the traffic first."
>
> **Meera:** "And without these two reasons?"
>
> **You:** "Then App Service with slots is an equally good choice."

The comparison table in the trade-offs section shows when each one wins.

### Azure Front Door: one front door for everything

**An everyday example:** a chain of local post office counters. You give your parcel to the nearest counter. The counter keeps popular items in stock.

Everything else travels in the company's own vans to the right depot. But each counter keeps its own stock. So the first shopper who asks one edge location for a new `main` file must wait for the trip to the origin (your server).

**Azure Front Door** (Standard or Premium) is a global entry point. DNS sends each shopper to a nearby Microsoft edge location (a point of presence). Front Door ends the TLS (HTTPS) connection there. It serves cached files from the edge. It sends other requests to your origins over Microsoft's network. It adds:

- **Caching** at the edge, controlled per route and by rule sets.
- **Compression** of text responses (HTML, JS, CSS, JSON, SVG) when enabled on the route.
- **Path-based routing**: `/api/*` to the BFF on App Service, `/remotes/*` to Blob, everything else to the SSR storefront on Container Apps. A separate hostname, `admin.quickcart.example`, goes to Static Web Apps.
- **WAF** (web application firewall) policies. Managed rule sets and bot protection need the **Premium** tier; check the tier comparison for the current split.
- **Health probes** and failover between origins in different regions.

> **Watch out!** **Azure Front Door (classic) retires on 31 March 2027.** If you still run a classic profile, plan the move to Standard or Premium now. Some older Azure CDN offerings are being retired too; check Microsoft Learn for dates. For example, you can't create a new classic Front Door since 1 April 2025, or a new Azure CDN Standard from Microsoft (classic) since 15 August 2025. That CDN offering retires on 30 September 2027.

> **Why Front Door, and not Application Gateway?** QuickCart sells in several parts of the world. Front Door serves the hashed files from an edge near the shopper and can switch between regions. Application Gateway also routes by path and has a firewall, but it works in one region and has no worldwide cache. **I'd change when** only the Admin app is left, for staff inside a private network. [Duel in detail](#why-network/h-front-door-or-application-gateway)

The caching rules that matter for Angular fit in one table:

| What | Cache-Control | Why |
|---|---|---|
| Hashed `*.js`, `*.css`, `media/*` | `public, max-age=31536000, immutable` | A name always means the same bytes |
| `index.html` and SSR HTML | `no-cache` | It points at the current release |
| `config.json`, `ngsw.json`, `federation.manifest.json`, `remoteEntry.json` | `no-cache` | Same name, new content every release |
| `ngsw-worker.js` and any unhashed loader script | `no-cache` | Unhashed, even though it's `.js` |
| `/api/*` | not cached at the edge | Personal, dynamic data |

`no-cache` does not mean "don't store". It means "ask the server before you use it". With an `ETag` (a version tag), that check is a tiny 304 response ("not changed").

**Edge cases and exceptions:**

- **The DNS resolver affects which edge you get.** Front Door picks the edge from the shopper's IP address. If the resolver does not pass on part of that address, Front Door uses the resolver's IP. So a shopper in Singapore with a far-away public resolver can be sent to a far edge. If APAC speed looks strange in RUM, check resolvers before you blame your server.
- **Query strings split the cache.** With `UseQueryString`, `main-4FJ2KQ7A.js?v=1` and `?v=2` are two cache entries. Hashed files do not need query strings. Ignore them for those paths.

Lock your origins so that they accept traffic only **from your Front Door**:

- On App Service, use access restrictions with the `AzureFrontDoor.Backend` service tag, and check the `X-Azure-FDID` header.
- Use the same kind of incoming-traffic limits on Container Apps and SWA (check each service's current guidance).

If you do not, attackers simply go around your WAF. For the networking background, see [Networking, DNS, CDNs and the edge](#sd-networking) and [Gateways, APIs and discovery](#services-gateways).

### Why old tabs break after a deploy

This is Pankaj's afternoon as a sequence:

```mermaid
sequenceDiagram
  participant G as Pankaj's tab
  participant H as Host
  Note over G,H: 07:00 release 41 is live
  G->>H: GET index.html and main-41.js
  H-->>G: release 41, knows chunk-7QF3K2LM.js
  Note over G,H: 16:40 release 42 deployed, old files deleted
  G->>H: click Refunds, import chunk-7QF3K2LM.js
  H-->>G: 404, or index.html via SPA fallback
  G->>G: router navigation fails, nothing happens
```

Each browser words the error differently:

- Chromium says "Failed to fetch dynamically imported module".
- Firefox says "error loading dynamically imported module".
- Safari says "Importing a module script failed".

The cause is the same every time: **the tab is older than the files on the server**.

**An everyday example:** a regular customer keeps an old restaurant menu in his pocket. He orders "dish 42", but the kitchen removed it last week. The kitchen is not broken and he is not wrong. They are just from different weeks.

There are three layers of defence, from the server to the browser:

1. **Keep old files for a while.** Do not delete the old releases' hashed files when you deploy. Hashed names cannot clash. Keep the last few releases (or the last 14 days). This costs a little storage and saves every old tab. On Blob, simply never delete. Some hosts replace the whole site at once, such as SWA or a new container image. There, **merge** recent releases' hashed files into the new artefact before you deploy.
2. **Recover in the app.** Catch chunk-load failures in the router with `withNavigationErrorHandler`, and in `@defer` with an `@error` block. Do not reload without telling the user (Divya might have 40 minutes of unsaved edits, [Chapter 7](#ng-routing)). Show "A new version is available. Reload to continue." Stop endless reload loops.
3. **Keep each tab on one version with a service worker** (a browser script that can cache files). `@angular/service-worker` downloads **all** files of a version first and serves them from its cache. So an old tab keeps working on its old version. `SwUpdate` tells you when a new version is ready, so you can ask the user to reload. `unrecoverable` tells you when a tab cannot continue.

The service worker is perfect for **QuickCart Admin**: Pankaj's 10-hour tabs are exactly the case it is made for. Be careful with the **SSR storefront**. A service worker that answers page loads from its cache sends the client-side shell, not fresh server-rendered HTML.

Read the navigation section of the service worker guide before you add one to an SSR app. QuickCart uses layers 1 and 2 for the storefront and all three for Admin.

> **Boundary check:** "keep old files" only works as long as you keep them. Some laptops sleep with tabs open for weeks, so no time limit covers everyone. Layer 2 is the safety net. Because of it, how long you keep files is only a cost choice, not a question of correct behaviour.

> **Mini-challenge:** Admin keeps 14 days of old hashed files. A support agent comes back from a three-week holiday. She wakes her laptop and clicks **Orders** in a tab from before the break. What happens at each layer?

<details><summary>Answer</summary>

- Layer 1 cannot help: her chunk was deleted after 14 days.
- If the service worker (layer 3) still has her old version in cache, it serves the chunk. She continues, and then sees the "new version" message.
- If the browser removed that cache, the worker reports `unrecoverable` or the import fails. Then layer 2 shows "QuickCart has been updated. Reload to continue".

In every case she gets a message, never a silent button that does nothing.

</details>

> **Try this yourself:** Open your app. Then deploy a change that alters a lazy route (loaded only when needed). Without a reload, click into that route. If you see a blank area or a console error, you have repeated the crisis. Now add layer 1 and try again.

### Build once, deploy many

The wrong-API incident happened because **every environment had its own build**. That is three problems in one:
- the artefact tested in staging is **not** the artefact in production;
- every release needs several builds;
- one wrong terminal tab ships the wrong config.

> **Manoj:** "But we have four environments, and each one calls another API. How can that be one build?"
>
> **Vivek:** "Is anything different, except the address and a few settings?"
>
> **Manoj:** "No."
>
> **Vivek:** "Then take them out of the build. Put them in a small file next to it."

That is the fix: build **once**. Then add the config for each environment at **deploy time** or **run time**.

**An everyday example:** a restaurant chain prints one menu for every branch. Each branch writes the day's specials on a board by the door. Nobody prints the menu again because the Leeds branch has no more soup.

```mermaid
flowchart LR
  B["One build<br/>commit 8f3c2a1"] --> A["Artefact<br/>browser files or image"]
  A --> S["Staging<br/>config A"]
  A --> EU["Production EU<br/>config B"]
  A --> US["Production US<br/>config C"]
  A --> AP["Production APAC<br/>config D"]
```

How the config reaches the app depends on the host:

- **SPA on Static Web Apps.** The pipeline writes `config.json` into the artefact just before it uploads to each environment. The JavaScript is exactly the same everywhere. Only one small JSON file is different. The app loads it with `provideAppInitializer` **before** anything else runs.
- **SSR on App Service or Container Apps.** The server reads **environment variables** (app settings or container env). It does three things with them:
  - It serves them at `/config.json` for the browser.
  - It gives them to the server-side render through dependency injection.
  - It sends them to the client with `TransferState`, so the browser does not fetch them twice.

**A worked example: the crisis day again.**

- Before: 4 builds of about 6 minutes each. That is 24 minutes of laptop time. Nobody compared the 4 artefacts.
- After: 1 build in CI. Then 4 deploys, and each writes a small `config.json` in seconds.

Now the JavaScript in staging and in the US is exactly the same. Only the JSON is different. The pipeline writes it from the GitHub environment, not from a terminal tab.

What may go in that config? Only things that are **public anyway**: API base URLs, the Application Insights connection string, the build version, region, and feature flags that are already decided. Anyone with browser DevTools can read anything sent to a browser. For example, the address of the orders API may go in. The key for PayGate may not.

**Edge cases and exceptions:**

- **Reading config too early.** A provider factory or a service constructor that reads `RuntimeConfig.value` before the app initializer finishes will throw an error. Read config only when you need it.
- **Code that must be removed.** Some things, such as debug tools and fake data, must never be in production. Put these in build-time config. Runtime config cannot remove code from the bundle (tree-shaking).

> **Watch out!** **Secrets never go in the bundle**, and never in `config.json`. A PayGate API key in `environment.prod.ts` is a public PayGate API key. Keep secrets in **Key Vault**. Use them only on servers (the SSR server or the .NET BFF), through a **managed identity**. Use Key Vault references in App Service app settings, or Key Vault-backed secrets in Container Apps. More in [Security, secrets and governance](#services-security).

### CI/CD with GitHub Actions and OIDC

The pipeline replaces the wiki page. It does the same thing every time, on a clean machine, and keeps logs.

**An everyday example:** reception prints a visitor badge for one building and one day. That is much better than a copy of the master key in someone's drawer.

> **Manoj:** "So where do I store the password for Azure?"
>
> **Suresh:** "Nowhere. For each run, the workflow gets a badge that is valid for a short time. Then there's no password to steal, and none to forget."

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

- **OIDC federated credentials.** Do not store a long-lived Azure secret in GitHub. Instead, the workflow asks GitHub for a short-lived **OpenID Connect token** and exchanges it for an Azure token. In Microsoft Entra ID, add a **federated credential** (a trust rule) to an app registration or a user-assigned managed identity. It trusts only one repo and **environment** (for example `repo:quickcart/frontend:environment:storefront-production`). There is no secret to leak, rotate or forget. The workflow needs `permissions: id-token: write`.
- **Environments and approvals.** GitHub environments (`storefront-staging`, `storefront-production`) have their own variables and secrets. They can require reviewers. Suresh's team approves production. Nobody approves staging.
- **The SWA deploy action** (`Azure/static-web-apps-deploy`) uploads a folder that you already built (`skip_app_build: true`). It creates preview environments for PRs and closes them when the PR closes. It signs in with the SWA **deployment token** stored as a secret. Newer setups can use a GitHub-based deployment authorisation policy instead (check the SWA docs).
- **Azure DevOps** works the same way. It has multi-stage YAML pipelines and **environments** with approvals and checks. Its service connections use **workload identity federation** (the same OIDC idea).

> **Why GitHub Actions, and not Azure DevOps?** The frontend code is already on GitHub, so pull requests, checks and releases stay in one place. Safety doesn't decide here: both sign in to Azure without a stored password, and both can wait for a reviewer. Ready-made actions are foreign code, so fix them to one commit. **I'd change when** the company already runs 200 working pipelines in Azure DevOps. [Duel in detail](#why-monitor/h-github-actions-or-azure-devops)

> **Boundary check:** OIDC is only as safe as the identity you trust. A federated credential for `repo:quickcart/frontend:*` lets any branch or workflow in the repo deploy to production. Trust specific environments, and protect them with reviewers.

**Edge cases and exceptions:**

- **Environments change the token's subject (who it is for).** When a job declares `environment: storefront-production`, the subject names the environment, not the branch. A credential written for `ref:refs/heads/main` will not match, and login fails.
- **Forks (copies of a repo).** By default, workflows for pull requests from forks cannot request an OIDC token. That is exactly what you want. Preview deploys from forks need a separate path with strict limits.

### Blue-green and rollback, per host

**An everyday example:** a second actor waits beside the stage, already in costume. If the main actor loses their voice, they change in a moment. No new rehearsal is needed.

| Host | Release safely | Roll back |
|---|---|---|
| Static Web Apps | Test on the PR preview environment, then deploy the same artefact to production | Redeploy the previous artefact (keep artefacts for 30 days or more) |
| App Service | Deploy to the `staging` slot, warm up, swap | Swap back: seconds |
| Container Apps | New revision at 0%, smoke-test its label URL, shift 10% then 100% | Move traffic back to the previous revision: seconds |
| Front Door | Two origins with weights, for whole-stack blue-green | Change the weights back |

A code rollback is instant with slots and revisions. Data is not. A release may change an API contract or a database schema. Then the old frontend must still work with it. For example, release 42 uses a new name for a field in the refunds API. After the way back, release 41 asks for the old name again. So for a while, the API must know both names. This is called expand-and-contract (add the new first, remove the old later). See [Zero-downtime deployments](#services-deployments).

> **Boundary check:** a rollback is also a deploy. If you deploy release 41 to SWA again, it replaces the site. Then tabs that already run release 42 lose *their* chunks. So also keep the newest release's hashed files in your store. Then a rollback does not break shoppers who already have the new version. The general methods are in [Services · Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green).

### Real-user monitoring with Application Insights

Server monitoring saw nothing on crisis day, because **nothing failed on a server**. The failures happened in Pankaj's browser. **Real-user monitoring** (RUM) means the app itself reports what users experience.

**An everyday example:** server monitoring is the kitchen's thermometer. RUM is asking the guests if the soup was cold when it arrived. The kitchen can be at the perfect temperature while every bowl goes through a cold corridor.

The **Application Insights JavaScript SDK** (a code library; the npm package `@microsoft/applicationinsights-web`) collects data from real browsers. There is also an Angular plugin, so check the docs for the current package names. It collects:
- **page views** and route changes;
- **exceptions**, including unhandled promise rejections such as chunk-load errors;
- **dependency calls**: every `fetch` or XHR with duration and status;
- **custom events and metrics**: "chunk_load_error", "refund_submitted", Core Web Vitals.

**Correlation** (linking related events) is the magic. Turn on W3C trace context. Then the SDK adds a `traceparent` header to calls to your API.

The ASP.NET Core BFF (which uses OpenTelemetry, see [Observability and correlation IDs](#services-observability)) continues the same trace. In Application Insights you can then follow one click on **Refund** as **one** end-to-end operation. It goes from Pankaj's browser, through the BFF, to the payments API and Service Bus.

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

**A worked example: the refund that "did nothing".** With RUM on, Pankaj's click on **Refund** becomes one operation in Application Insights:

| Step | Recorded by | Duration | Outcome |
|---|---|---|---|
| Page view `/refunds/QC-20417` | Browser SDK | n/a | Release 43, region EU |
| `POST /api/refunds` | Browser SDK, dependency | 2.4 s | 504 |
| BFF request | OpenTelemetry in the BFF | 2.3 s | Timed out calling payments |
| Payments API call | OpenTelemetry | 2.0 s | Slow database query |

Before RUM, this was a support ticket that said "Refund button broken". Now it is a slow query with a trace ID, found in minutes.

Three things to get right:
- **CORS** (browser rules for calls between sites). For an API on another origin, its CORS policy must allow the correlation headers. These are `traceparent`, `tracestate`, and the SDK's older `Request-Id` and `Request-Context` if you keep them.
- **Third parties.** Never send correlation headers to domains that you do not own. PayGate's API will reject the unknown header in its CORS preflight (the check before the real call). Exclude those domains clearly.
- **Core Web Vitals** (Google's page speed measures). The `web-vitals` library reports LCP, INP and CLS from real users. Send each one as a metric with the route and rating. Then you can see Radha's real LCP on a cheap Android phone, not on your laptop ([Chapter 12](#ng-ssr)).

> **Aha!** The connection string in the browser is not a secret. It only says where telemetry (monitoring data) goes, and it is public by design. That also means anyone can send junk data to it. Use connection strings (the older instrumentation-key method is retired). Use sampling in a sensible way. Treat browser telemetry as input that you cannot trust.

Telemetry costs money for each item. So use **sampling** (keep only a part) and do not log every mouse move. Load the SDK **after** the first render, so it never slows down LCP. Never start it on the server.

> **Boundary check:** RUM only hears from browsers that loaded and ran the SDK. Ad blockers drop some data. A crash before the first render is never reported. Sampled data shows rates, not exact counts. Treat RUM as a strong signal, and support tickets as a second, slower one.

### Feature flags with Azure App Configuration

Feature flags (on/off switches in config) separate **deploy** (code is on the servers) from **release** (users see it). It is like a light switch on the wall, so you do not rewire the house each time.

Catalog's half-finished filter panel from [Chapter 15](#ng-micro-frontends) could have shipped hidden behind a flag. Then it would not have blocked the whole release.

**Azure App Configuration** stores feature flags in one place. It has filters for percentage rollouts, for chosen users or groups, and for time windows. For a frontend, the question is **where to check** the flags:

- **On the server or BFF (recommended).** The SSR server or the .NET BFF reads flags with a managed identity. It works them out for the current user. It sends the browser only the **results** (`{ "newRefundFlow": true }`), in `config.json`, an `/api/features` endpoint or transfer state. Credentials and targeting rules never leave the server.
- **In a Node server with the JavaScript provider.** App Configuration has a JavaScript configuration provider and a feature-management library that run in Node. Check their current package names and APIs in the docs.
- **Directly from the browser.** This is possible, but the browser would need credentials and would see all your targeting rules. Avoid it for public apps.

**A worked example: the new refund flow, released with a flag.**

- Release 44 ships `newRefundFlow` switched off for everyone.
- On Monday the BFF turns it on only for Pankaj's fulfilment centre (a filter on a group).
- On Wednesday it goes to 25% of Admin users. The team compares the refund error rate of the two groups.
- On Friday it is at 100%.

There was no deploy after Monday. To switch it off again takes one click, not a rollback.

> **Boundary check:** if a flag for one user changes server-rendered HTML, that HTML becomes personal. If Front Door caches it, the next shopper gets the first shopper's flags. So do not cache HTML that depends on flags. Or check user flags in the browser after hydration, from a small endpoint that is not cached.

[Zero-downtime deployments](#services-deployments) explains release methods (canaries, ring deployments, kill switches) in detail. For flags, see [Strategy 5: Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code).

### Security headers at the edge

Security headers tell the browser how strictly to treat your app. Think of them as house rules on the inside of the front door. Every guest (browser) agrees to follow them:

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
- **Storefront SSR:** this is in the Node server. The server can also generate a CSP **nonce** for Angular on each request. Angular supports nonces through the `ngCspNonce` attribute or the `CSP_NONCE` token. See [Chapter 9](#ng-http) and the Angular security guide.
- **Anything behind Front Door:** a rule set with "modify response header" actions, useful as a consistent safety net across origins.

**A worked example: the storefront's first CSP week.** CSP started in report-only mode (it reports problems but blocks nothing). The first week's reports showed three problems that would have broken the site if CSP had blocked them:

- the Application Insights ingestion endpoint was missing from `connect-src`;
- PayGate's card frame was missing from `frame-src`;
- CarouselKit wrote an inline `style` attribute.

The team fixed all three or allowed them clearly. A second week was quiet. Only then did the header start to block.

Start CSP in **report-only** mode, watch the reports, then enforce it. Be careful with HSTS. After browsers see a long `max-age`, you cannot take it back quickly.

> **Boundary check:** a CSP nonce (a one-time code) must be new for every response. If Front Door caches SSR HTML, every shopper gets the same nonce. An attacker who reads it once can use it again. So do not mix nonce-based CSP with edge-cached HTML. Use hashes for cached pages. Also, headers only protect browsers that obey them. They do not replace input checks on the API.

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

> **Mini-challenge:** The new pipeline is live. Manoj sees that Front Door caches `config.json` for days, so a config change takes very long to reach users. The origin sends `Cache-Control: no-cache`. What are two likely causes, and how do you fix them?

<details><summary>Answer</summary>

1. **A Front Door rule overrides the origin.** A rule set or route cache setting with "override always" for `*.json` (or for everything) ignores the origin's header. Fix: use the long-cache override only for **hashed** file names (match the hash pattern in the name, not the extension). Let `config.json` follow the origin.
2. **The rule matches by extension and forgets unhashed files.** The same problem affects `ngsw.json`, `federation.manifest.json` and `remoteEntry.json`. Fix: add a clear `no-cache` rule for those names, after the long-cache rule.

Then clear the edge cache once (`az afd endpoint purge` with the affected paths). Add a check to the pipeline after deploy. It asks for `config.json` through Front Door and tests the `Cache-Control` header.

</details>

## Modern vs legacy, and the trade-offs

There is more than one good answer here. Each table shows when an answer fits, and when it does not.

### Hosting options

Read the row "When NOT to use" first. For example, it rules out Static Web Apps for the storefront at once, because the storefront needs Angular SSR.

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

> **Legacy vs modern:** `environment.ts` is still fine for **build-time** facts (such as "is this a production build?"). It is the wrong place for anything that is different between deployed environments. The old app initializer was the `APP_INITIALIZER` multi-provider. Modern code uses `provideAppInitializer(() => ...)` with `inject()` inside.

### Deploy mechanics

> **Manoj:** "The left column is my Thursday."
>
> **Suresh:** "The left column is 14 steps and four builds for one person. Sooner or later, that goes wrong for everybody."

| | Legacy | Modern |
|---|---|---|
| **Who builds** | A person's laptop | A clean CI runner, every time |
| **Credentials** | Publish profiles, FTP passwords, long-lived service principal secrets | OIDC federated credentials, no stored secret |
| **Approvals** | "Ask in chat" | GitHub or Azure DevOps environments with required reviewers |
| **Rollback** | Rebuild an old commit | Swap a slot, move revision traffic, or redeploy a kept artefact |
| **Edge** | Front Door (classic) or older CDN offerings | Front Door Standard or Premium with rule sets and WAF |

### Keeping old tabs alive

You do not choose one of these. You add them up. For example, the storefront uses the first two. Admin uses all three, because Pankaj keeps one tab open for ten hours.

| | Keep old assets | Router and `@defer` recovery | Service worker + `SwUpdate` |
|---|---|---|---|
| **Why** | Old tabs can still fetch their chunks | Graceful prompt when a chunk is gone anyway | Each tab pinned to a complete cached version |
| **When to use** | Always | Always | Long-lived tabs, offline-tolerant SPAs (Admin) |
| **When NOT to use** | Never skip it | Never skip it | SSR pages where navigations must hit the server, unless configured carefully |
| **Pros** | Invisible to users | Cheap; works on every host | Strongest guarantee; enables update prompts |
| **Cons** | Storage grows; needs a retention rule | Users still see a prompt | Cache-invalidation mistakes are painful; must serve `ngsw.json` uncached |

This is Pankaj's afternoon again, now with layers 1 and 3 in place on Admin:

```mermaid
sequenceDiagram
  participant G as Pankaj's tab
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
  Note over G: Pankaj reloads when it suits him and moves to release 42
```

**Compared with other tools:** Next.js, Nuxt and SvelteKit have adapters for specific hosts. Some hosts include "skew protection", which keeps a client on the files of its own version. Angular's SSR output is a plain Node server (Express by default).

So it runs on any Node host, and you build the same protection yourself from the three layers above. React and Vue SPAs get exactly the same chunk-load errors, and the fixes are the same.

> **How to choose:**
>
> - Pure SPA: **Static Web Apps**.
> - SSR: **App Service** for the simplest platform with slots. **Container Apps** for revisions, traffic splitting and strong scale-out.
> - Static files that must live longer than a release: **Blob** behind Front Door.
> - Anything public: put **Front Door Standard or Premium** in front.
>
> Always do these: build once, set config at runtime, keep secrets only on servers, keep old files, handle chunk errors, turn RUM on.

> **Mini-challenge:** Marketing wants a small Black Friday site. It has twelve prerendered pages, changes twice a week, and needs no sign-in. It must survive a link in a national newspaper. Where do you host it, and which header rule do you check first?

<details><summary>Answer</summary>

Use Static Web Apps (or Blob behind Front Door). It is just files, so you do not need to run Node. Put Front Door in front for the large traffic from the newspaper.

First check that `index.html` and every prerendered page are `no-cache`, and hashed files are `immutable`. If not, readers will not get the twice-weekly update.

</details>

## The production code

Here are the config files, server code and pipelines. The Azure definitions are "shape only", so check the references.

> [!CAUTION]
> Old tabs may ask for files that the new release removed. Keep the old files and offer a reload.

All code targets Angular 22 and uses the CLI's v20+ file naming (`runtime-config.ts`, not `runtime-config.service.ts`; older projects use endings such as `.service.ts` and `.component.ts`). In QuickCart's Nx workspace, `RuntimeConfig`, `Telemetry`, `UpdateNotice` and `UpdateBanner` are in one shared library that both apps use.

The paths below are made shorter so they are easy to read. The Azure resource definitions are **shape only** (they show the structure): check the Bicep and CLI references for current property names and API versions.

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
- `clientIdSettingName` and `clientSecretSettingName` name **app settings** on the SWA resource. The values never appear in the repo. A custom Entra registration and custom roles depend on your SWA plan; check the auth docs.
- The route header rules for `/index.html` and similar files make the intent clear. Use `curl -I` against a preview environment to check what SWA really sends (also for requests rewritten by the fallback). If you put Front Door in front, let its rules apply the same policy.
- `style-src 'unsafe-inline'` is a practical compromise. Angular puts critical CSS and component styles inline. [Chapter 9](#ng-http) and the Angular security guide show how to make it stricter with nonces or hashes. The `connect-src` hosts for Application Insights depend on your region and connection string. Copy them from the ingestion endpoint you really use.
- To accept traffic only from your Front Door profile, SWA has a `forwardingGateway` setting (a required `X-Azure-FDID` header and allowed forwarded hosts). Check which plan it needs before you rely on it.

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

> **Watch out!** Recent Angular SSR versions check the incoming `Host` header against a list of allowed hosts. This stops request-forgery tricks (fake requests). Add your Front Door hostname and your origin hostnames to that list. Check the SSR guide for your exact version to find the setting.

> **Boundary check:** `/healthz` here is a *liveness* check: "this process can answer". It does not call the API, on purpose. If it did, a BFF outage would mark every storefront replica as unhealthy. Then Front Door would have nowhere to send anyone. A separate readiness check or test request watches the dependencies.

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

Use it with a `.dockerignore` file that excludes `node_modules`, `dist`, `.git` and local env files. The values for each environment (`QC_ENVIRONMENT`, `QC_REGION`, `QC_API_BASE_URL`, the App Insights connection string) are **not** in the image. You set them on the Container App. So the same image runs in staging and in every production region.

Useful Container Apps settings (flags are different between CLI versions; check `az containerapp --help`):

```bash
# Run several revisions side by side so we can split traffic
az containerapp revision set-mode -n ca-storefront -g rg-quickcart-storefront-prod --mode multiple

# Never scale to zero for the storefront; add replicas when concurrency rises
az containerapp update -n ca-storefront -g rg-quickcart-storefront-prod \
  --min-replicas 2 --max-replicas 40 \
  --scale-rule-name http-concurrency --scale-rule-type http \
  --scale-rule-http-concurrency 60
```

If you choose App Service, this is the same thing there:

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

Set the **health check path** to `/healthz` in the portal or with the site's `healthCheckPath` setting. Mark the app settings that differ per environment as **slot settings**, so they do not move during a swap.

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

The server-rendering providers are **shape only**. Match them to what `ng add @angular/ssr` created for your version. The pattern is what matters:

- The server gets config from DI.
- The browser gets it from transfer state.
- A pure SPA fetches it once.

These are the three paths through `load()`:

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

For `@defer` blocks, give each one an `@error` sub-block (for example "This section couldn't load. Reload the page."). Then a missing deferred chunk shows a message, not an empty space.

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

`installMode: "prefetch"` for the `app` group downloads **every** chunk of a version. So Pankaj's tab never asks the server for a chunk that is gone. The two extra `navigationUrls` exclusions are important on SWA.

Without them, the service worker would answer `/.auth/login/aad` with the cached `index.html`, and sign-in would break without any error. `config.json` is not listed, so it always comes from the network.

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

    // Pankaj keeps his tab open for 10 hours: check periodically, not just at startup
    interval(CHECK_EVERY_MS)
      .pipe(takeUntilDestroyed(this.#destroyRef))
      .subscribe(() => {
        void this.#swUpdate.checkForUpdate();
      });
  }
}
```

When the user clicks **Reload** on a `new-version` notice, the reload loads the new version. The service worker has already cached it. You can also switch without a full reload with `SwUpdate.activateUpdate()`. But then old lazy chunks may not match the new version. A reload is the safe default.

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

On the API side, the CORS policy must allow `traceparent` and `tracestate` (and `Request-Id`, `Request-Context` if the SDK sends them) from the storefront and Admin origins. This is a first KQL query (Azure's log query language) for the on-call dashboard:

```text
customEvents
| where name == "chunk_load_error"
| extend buildVersion =
    tostring(customDimensions.buildVersion)
| summarize errors = sum(itemCount)
    by buildVersion, bin(timestamp, 15m)
| order by timestamp desc
```

Many errors right after a deploy mean that layer 1 (keep old files) does not work. Set an alert for this. The query adds up `itemCount`, not rows. With 25% sampling in production, each stored event stands for about four real ones. So `count()` would show only a quarter of the real number.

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

SWA has a maximum app size per plan. That is one more reason to delete old archive files by age. Admin requires sign-in for everything.

So the anonymous quick test only proves that sign-in is on. A separate scheduled job checks the headers of `index.html` and `config.json`. It signs in with a test account from the project's test fixtures.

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
    environment: storefront-production   # required reviewers: Suresh's team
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

Between `canary` and `promote`, the approver watches Application Insights. They compare failure rate, chunk-load errors, LCP and INP for the new `buildVersion` and the old one. The label URL format and CLI flags can change. Check the Container Apps docs and `az containerapp --help` for your CLI version.

This is the life of one storefront release through that workflow:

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

**The Azure DevOps option** (the same shape for Admin; task versions are shape only):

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

In Front Door routing, the most exact pattern wins, so `/api/*` and `/remotes/*` beat `/*`. After each deploy of unhashed files, either rely on the `no-cache` check or clear only those paths: `az afd endpoint purge` with `--content-paths '/config.json' '/federation.manifest.json'`.

### Production guardrails

If this list is new for your team, start at the top. For example, the first line alone, one build per commit, would have saved the 58 orders of that Thursday.

- [ ] **One build per commit.** The same browser folder or image goes to every environment. Nothing specific to one environment is built in.
- [ ] `config.json` (or the SSR server's env vars) is **checked at startup**. A missing or wrong value fails fast and with a clear error.
- [ ] **No secrets in the bundle or in `config.json`.** Server secrets live in Key Vault, accessed by managed identity.
- [ ] CI authenticates to Azure with **OIDC federated credentials** scoped to specific environments; no long-lived Azure secrets in GitHub.
- [ ] Production deploys need an **approval** in a GitHub or Azure DevOps environment.
- [ ] Hashed files: `public, max-age=31536000, immutable`. `index.html`, SSR HTML, `config.json`, `ngsw.json`, `ngsw-worker.js`, manifests and `remoteEntry.json`: `no-cache`. Verified by a post-deploy `curl -I` through Front Door.
- [ ] The SPA fallback **excludes** static file types, `/.auth/*` and `/api/*`; a missing chunk returns 404, not HTML.
- [ ] Recent releases' hashed files stay available (added uploads or a merged archive) at least as long as your longest-open tab.
- [ ] Router chunk errors and `@defer` failures show a **reload message** with protection against loops. Unsaved work is never thrown away without telling the user.
- [ ] Admin uses `@angular/service-worker` with `SwUpdate` prompts and `unrecoverable` handling; `navigationUrls` excludes `/.auth/**` and `/api/**`.
- [ ] Angular SSR is **not** on Static Web Apps. It runs on App Service (Linux, Node) or Container Apps. It has `/healthz`, minimum replicas or Always On, and the allowed-hosts setting configured.
- [ ] The team has practised rollback: swap the slot back, move revision traffic back, or deploy a kept artefact again. Each takes under a minute.
- [ ] Origins accept traffic **only from your Front Door** profile; WAF policy attached; classic Front Door migration planned before 31 March 2027.
- [ ] The Application Insights SDK loads after first render, in the browser only, with sampling, `buildVersion` on every item, and correlation headers **excluded** for third-party domains.
- [ ] LCP, INP and CLS from real users are tracked per route and per release; alerts fire on chunk-load error spikes.
- [ ] Feature flags are evaluated on the server or BFF; the browser receives results, not rules or credentials.
- [ ] CSP, HSTS, `nosniff`, `Referrer-Policy` and `Permissions-Policy` are set; CSP went through report-only first.
- [ ] PR preview environments are protected (auth or equivalent) and marked `noindex`; they never point at production data.

## War stories

The first story begins on Anjali's dashboard. Payments fail for some shoppers, and never for the others.

> **Production war story:** **The header PayGate did not expect.** A week after RUM went live, Anjali's dashboard showed a problem. Card payments failed for every shopper in the 25% sample, and only for them. The Application Insights SDK added correlation headers to **every** call to another origin, including PayGate's tokenisation (card-to-token) endpoint. PayGate's CORS preflight did not allow `traceparent` or `Request-Id`. So the browser blocked the request before it left. Because of sampling, it looked random.
>
> Fix: `correlationHeaderExcludedDomains` for PayGate's domains. Even better, turn on correlation only for QuickCart's own API hosts. Also add a test that runs the payment step with telemetry **on**. Lesson: telemetry is code that runs in production. Test it like code.

> **Production war story:** **The index.html that was cached for a year (a well-known public pattern).** This mistake is common across the industry. A CDN rule says "cache `/*` for one year, immutable", because the hashed files should have that. But `index.html` is included too. After the next deploy, returning visitors still load the old `index.html` from their **browser** cache. It points to old chunks that are deleted later. Clearing the CDN does not help, because the old copy is in millions of browsers that you cannot reach. Teams must wait for the cache to end, or move to a different URL. You can only prevent it: never put a long `max-age` on unhashed files, and check the header in the pipeline.

> **Production war story:** **The preview environment that Google found.** QuickCart's first SWA preview environments were public by default. One PR's preview had a link to itself on a test page. Weeks later, a search for "QuickCart refunds" showed a preview URL, with a staging banner. No customer data leaked, because previews only use staging. But Suresh made three rules that day:
>
> - previews require sign-in;
> - every preview response has `X-Robots-Tag: noindex`;
> - preview builds can never get production config.

## Interview corner

Practise saying where each app should run and why.

**Q: Where would you host an Angular SPA and an Angular SSR app on Azure, and why?**
SPA: Azure Static Web Apps (navigation fallback, Entra ID sign-in, PR previews, linked APIs). SSR: App Service (Linux, Node) or Azure Container Apps, because SWA does not support Angular SSR. Put Front Door Standard or Premium in front for caching, compression and WAF. More in [Interview bank, Tier 3](#ng-interview-tier3).

**Q: Users get "Failed to fetch dynamically imported module" after every deploy. Explain and fix.**
Their tab runs an older `main.js`. It points to chunks that the deploy deleted. To fix it:

- Keep recent releases' hashed files.
- Make the SPA fallback exclude static files, so a missing file is an honest 404.
- Catch the error with `withNavigationErrorHandler` and `@defer @error`, and ask the user to reload.
- For tabs that stay open long, use the service worker with `SwUpdate`.
- Measure it with RUM.

Practise the debugging story in [Live coding, debugging and frontend system design](#ng-interview-practical).

**Q: What does "build once, deploy many" mean for an Angular app?**
Make one artefact per commit and move it through the environments. Values for each environment come from `config.json`, written at deploy time and loaded with `provideAppInitializer`. Or they come from server env vars, sent with `TransferState`. Only public values go to the browser. More in [Tier 2](#ng-interview-tier2).

**Q: How do you correlate a browser click with a backend failure?**
The Application Insights JS SDK in W3C mode sends `traceparent` on API calls. The backend's OpenTelemetry continues the trace. So one operation ID covers the browser, BFF and APIs. Allow the headers in CORS and exclude third-party domains. More in [Tier 3](#ng-interview-tier3).

**Q: Which cache headers do Angular build outputs need?**
Hashed JS, CSS and media: one year, `immutable`. `index.html`, SSR HTML, `config.json`, `ngsw.json`, the service worker script and federation manifests: `no-cache`. APIs: not cached at the edge. More in [Tier 1](#ng-interview-tier1).

## Check your understanding

1. Which two files in `dist/` must never be cached for a year, and why is `main-4FJ2KQ7A.js` safe to cache forever?

<details><summary>Answer</summary>

`index.html` and `config.json` (also `ngsw.json` and federation manifests): the name stays the same, but the content changes every release. `main-4FJ2KQ7A.js` is named after its content, so that name always means the same bytes.

</details>

2. Where would you run the server-rendered storefront: Static Web Apps, App Service or Container Apps?

<details><summary>Answer</summary>

App Service (Linux, Node) or Container Apps. Static Web Apps doesn't support Angular SSR. QuickCart picked Container Apps for revisions, traffic splits and Black Friday scale-out.

</details>

3. A missing chunk returns `index.html` with status 200. What does the user see, and what's the fix?

<details><summary>Answer</summary>

A MIME-type error ("expected a JavaScript module") and a button that does nothing. Exclude static file types from the SPA fallback, so it is an honest 404. Keep old hashed files, and catch the error with a reload message.

</details>

4. Why is "one build per environment" dangerous even when every build succeeds?

<details><summary>Answer</summary>

The artefact tested in staging is not the one in production, and a person chooses which artefact goes where. Build once, and add config at deploy or run time.

</details>

5. Your chunk-error query uses `count()` and shows 50 errors after a deploy, with 25% sampling. Roughly how many happened?

<details><summary>Answer</summary>

About 200. Each stored event stands for about four. Sum `itemCount` instead of counting rows.

</details>

6. During a 90/10 canary, a shopper's page from the new revision fails to load one chunk. Why, and what fixes it?

<details><summary>Answer</summary>

Traffic is split for each request. So the chunk request went to the old revision, which does not have the new file. Serve hashed files from shared storage that both revisions' pages can reach. Upload them before you move traffic.

</details>

## Key takeaways

- `ng build` produces **hashed files** (cache forever) and **unhashed files** (never cache long). Every caching rule follows from that.
- **Static Web Apps** for SPAs and prerendered sites; **App Service (Linux, Node)** or **Container Apps** for Angular SSR. SWA isn't the place for Angular SSR.
- Put **Azure Front Door Standard or Premium** in front: caching rules, compression, WAF, path-based routing. Classic retires on 31 March 2027.
- Old tabs break because their chunks are gone. So **keep old files, catch chunk errors with a reload message, and use `SwUpdate` for tabs that stay open long**.
- **Build once, deploy many**: runtime `config.json` or server env vars, validated at startup. Secrets stay in Key Vault, on servers.
- CI/CD with **GitHub Actions and OIDC** (or Azure DevOps with workload identity federation), PR preview environments and approvals.
- Rollback in seconds with **slots**, **revisions and traffic splitting**, or a **kept artefact**.
- **Real-user monitoring** with the Application Insights browser SDK, correlated with backend traces, plus Core Web Vitals from real phones like Radha's.
- Evaluate **feature flags** from App Configuration on the server; send results, not rules.
- Set **CSP, HSTS** and friends in SWA config, the SSR server or Front Door rules.

## Next steps

- [Chapter 17 · Migrating a legacy Angular app](#ng-migration)
- [Chapter 12 · SSR, hydration and Core Web Vitals](#ng-ssr)
- [Chapter 15 · Monorepos, micro-frontends and many teams](#ng-micro-frontends)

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
