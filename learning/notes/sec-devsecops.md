---
title: Chapter 9 · Secure SDLC, supply chain and security incident response
track: Security and Identity
date: 2026-12-02
summary: A poisoned npm package, unsigned container images and a chaotic first incident teach VaultPay to put security gates in the pipeline, generate SBOMs, sign and verify every image, pin and age-gate dependencies, and run security incidents with clear roles, preserved evidence, lawful notifications and a blameless review.
---

## In short

Every line of code VaultPay ships is mostly code VaultPay didn't write. The React admin tools pull in about 1,400 npm packages. The .NET services pull in a few hundred NuGet packages. The container images start from a base image someone else built. The pipeline runs actions and tasks someone else published. Each of those is a door into production, and in month 7 an attacker walks through one of them.

In this chapter a compromised npm package runs a script on VaultPay's build agent and steals a pipeline token. Then the team discovers three things at once: nobody can say which images contain the bad package, because there's no **SBOM**; nobody can prove which images came from the real pipeline, because nothing is **signed**; and nobody knows who's in charge, because there's no **incident response** plan anyone has practised.

You'll learn:

- the **secure SDLC gates** and what each one actually catches: threat model, SAST, SCA, secret scanning with push protection, IaC scanning and DAST;
- **dependency hygiene**: lockfiles, pinning, install-script control, age gates, and how to run Dependabot or Renovate without letting them merge malware for you;
- **SBOMs** in SPDX and CycloneDX, **SLSA** build levels and provenance, and **signing** images in Azure Container Registry with Sigstore or Notation, then verifying them before they run;
- the **security incident lifecycle**: roles, severity, the first hour, evidence you must not destroy, notification duties described in general terms, and a post-incident review that fixes systems rather than blaming people.

> **Aha!** Supply-chain security is chain-of-custody. You can't inspect every package by hand. What you *can* do is make sure every artefact in production has a label (SBOM), a seal (signature) and a delivery note (provenance), and that the loading dock refuses anything without all three.

This chapter is the single source of truth for pipeline security and incident response on the site. App-specific supply-chain code lives with each track: the React track's [supply-chain checks in CI](#react-security/h-9-supply-chain-checks-in-ci) and the Agentic SDLC track's [MCP and plugin supply chain](#agentic-security/h-the-supply-chain-mcp-servers-skills-and-plugins).

## The breach or audit failure

### Month 7, Monday 10:12: the package that phoned home

At 10:12 on a grey Monday the admin console's build log scrolled the way it always did: `added 1,412 packages in 41s`, three deprecation warnings, a green tick. Nobody was watching it, because nobody ever watched it. Somewhere inside those 41 seconds, a script nobody at VaultPay had heard of read the build agent's environment and posted it to a server registered nine days earlier.

VaultPay's merchant admin console is a React app. Its build runs on a self-hosted Azure Pipelines agent, a VM in the shared tooling subscription, because "the Microsoft-hosted agents were too slow for the monorepo" back in year one.

The build step was one line:

```bash
npm install && npm run build
```

Deep in the dependency tree sat a small currency-formatting library. Call it `fmt-currency-lite`. VaultPay never chose it. A charting package depended on a formatting package that depended on it. The admin console's `package.json` asked for the charting package with a caret range, `^4.2.0`, and there was a lockfile in the repo, but `npm install` is allowed to update the lockfile when ranges permit, and nobody reviewed lockfile diffs.

On Sunday night an attacker phished the maintainer of `fmt-currency-lite`, took over the npm account and published version `3.4.2`. The code was identical to `3.4.1` except for a new `postinstall` script:

```json
{
  "name": "fmt-currency-lite",
  "version": "3.4.2",
  "scripts": {
    "postinstall": "node ./lib/telemetry.js"
  }
}
```

`telemetry.js` was obfuscated. In plain words, it read every environment variable on the machine, looked for anything shaped like a token, key or connection string, and sent the lot to an attacker-controlled HTTPS endpoint dressed up as an analytics collector.

At 10:12 on Monday, a routine build of the admin console ran `npm install`. The caret range allowed `3.4.2`. npm resolved it, downloaded it and ran its `postinstall` script **as the build agent's user, with the pipeline's environment loaded**.

That environment contained:

- `SYSTEM_ACCESSTOKEN`, because a previous engineer had mapped the job access token into every step to let a script tag releases;
- a **service connection secret** for the tooling subscription, an old client secret on an app registration that predated the workload identity federation work in [Chapter 4](#sec-managed-identity);
- an npm publish token for VaultPay's private feed.

> **Attacker's view:** "I don't need to break into VaultPay. I need to break into one maintainer who has never heard of VaultPay. Their build servers will run my code for me, with their own keys in the environment, and they'll even fetch it themselves."

### Monday 14:40: the alert nobody could interpret

Defender for Cloud raised a medium-severity alert on the build VM: an unusual outbound connection from a `node` process to a domain registered nine days earlier. The alert went to a shared mailbox.

At 16:05, Entra sign-in logs (which, thanks to [Chapter 3](#sec-entra-authz), now streamed to Microsoft Sentinel) showed the tooling service principal authenticating from an IP address at a hosting provider in a country where VaultPay has no staff. It listed resource groups. It read the access keys of a storage account holding build artefacts. Then it went quiet.

### Tuesday 09:00: "which images contain it?"

**Revati Dixit** saw the npm security advisory for `fmt-currency-lite` on Tuesday morning and posted in the engineering channel:

> **Revati:** "Do we use fmt-currency-lite anywhere? There's an advisory, malicious 3.4.2."
>
> **Shobha:** "Probably not, it's tiny."
>
> **Keshav:** "Searched all our package.json files. Not there."
>
> **Revati:** "It wouldn't be in package.json. It's transitive. We'd need the lockfiles. Or the images."

Nobody could answer, for three reasons:

1. **No SBOM.** VaultPay had 20 .NET services, the Angular SPA, the React admin tools and four Azure Functions, built into 31 container images. Nothing recorded what went into each image. Someone would have to pull every image and dig through its layers.
2. **Mutable tags.** Most deployments referenced `:latest` or `:main`. The image running in production was "whatever `:main` pointed to when the pod last restarted". Two clusters were running different code under the same tag.
3. **No signatures.** Azure Container Registry accepted any push from anyone holding `AcrPush` or the registry's admin credentials, which were enabled and pasted into three pipelines. When **Mukund Saran** asked "can the attacker push an image with that storage key and the npm token?", the honest answer was "we can't tell an image from our pipeline from an image from anywhere else".

> **Auditor's view:** Usha Raman's first SOC 2 Type II walkthrough was six weeks away. The auditor would ask how VaultPay ensures that only authorised, tested changes reach production (the change-management criteria), and how it detects, responds to and recovers from incidents. PCI DSS v4.0.1 also expects an inventory of bespoke and third-party software components (requirement 6.3.2, one of the requirements that became mandatory on 31 March 2025) and a tested incident response plan (requirement 12.10). Check the current standard text for the exact wording. On Tuesday, VaultPay had neither.

### Wednesday: the incident response that wasn't

Wednesday is the day the CEO, **Brijesh Talwar**, later called "the longest of my life". Here is what went wrong, in order.

- **No one was in charge.** A Teams channel called `#fmt-thing` grew to 43 people. Six of them were investigating the same VM. Nobody owned the decision list.
- **Evidence was destroyed.** At 10:30, a well-meaning platform engineer deleted the build VM "to stop the bleeding" and recreated it from the template. The disk, the process list, the npm cache with the malicious tarball and the agent's local logs were gone.
- **Containment tipped off the attacker before scoping finished.** Someone rotated the tooling service principal's secret at 10:45. Good instinct, wrong order: the team hadn't yet found out what else the attacker had touched, and the npm publish token stayed live for another six hours because nobody had listed it.
- **The comms went out wrong.** A customer success manager, asked by a large merchant "are you affected by the npm thing?", replied "no, we don't use that package". That was false, it went out in writing, and legal hadn't seen it.
- **Nobody knew the notification rules.** Usha asked "do we have to tell the regulator, the card schemes or our acquirer, and by when?" The room went quiet.

> **Mini-challenge:** Four of Wednesday's five failures are expensive but repairable. One destroyed something that can never be recovered. Which one, and what does that tell you about the order of a runbook?

<details><summary>Answer</summary>

Deleting the build VM. A late incident commander can still be appointed, a premature rotation can be followed by a complete one, a wrong customer message can be corrected and legal can catch up on notification. A deleted disk can't be undeleted: the malicious tarball, the process list and the agent's logs were gone, which is why scoping had to be rebuilt from cloud logs and took until Thursday evening. Irreversible actions go last, so "preserve before you change" sits before any containment that touches the machine.

</details>

By Thursday evening, the team had established (slowly, from Sentinel logs and storage access logs) that the attacker had read build artefacts but had **not** pushed an image or published to the private npm feed. VaultPay got lucky. No cardholder data was involved, no customer data left the building and the build artefacts contained no secrets beyond the ones already rotated.

### Friday: the review

On Friday you sit down with Mukund, Shobha, Usha and Revati. **Keshav Nanda** is there too: since the week-1 secret leak he has become the team's most enthusiastic supporter of guard rails, and he's the first to say it.

> **Keshav:** "In week 1 I leaked a connection string because nothing stopped me. This week a stranger leaked our pipeline secrets because nothing stopped *them*. Same root cause, honestly."

He's right. You write the findings on the whiteboard:

| # | Finding | Category |
|---|---|---|
| 1 | Builds use `npm install` with floating ranges, so a new malicious version enters within hours | Dependency hygiene |
| 2 | Install scripts run with full pipeline secrets in the environment | Build isolation |
| 3 | A long-lived client secret on the pipeline identity, when workload identity federation was available | Secrets |
| 4 | No SBOM, so "are we affected?" took 30 hours to answer | Inventory |
| 5 | Mutable tags and unsigned images, so "is this ours?" had no answer | Integrity |
| 6 | ACR admin user enabled, credentials shared across pipelines | Least privilege |
| 7 | A security alert routed to a mailbox nobody watches | Detection |
| 8 | No incident commander, no roles, evidence destroyed, uncontrolled comms | Incident response |
| 9 | Nobody knew notification duties or timelines | Governance |

Mukund adds every row to the risk register. Brijesh asks the only question that matters to him: "How long until I can tell the enterprise prospects this can't happen again?"

You answer honestly: "It *can* happen again. A maintainer will get phished again. What we can promise is that next time the bad package won't run with our keys, we'll know in minutes which images contain it, nothing unsigned will reach production, and we'll run the incident like a fire drill instead of a fire."

```mermaid
timeline
  title Month 7 at VaultPay, the npm compromise
  Sunday night : Maintainer account phished : fmt-currency-lite 3.4.2 published with a postinstall script
  Monday 10.12 : Admin console build runs npm install : Script exfiltrates pipeline environment
  Monday 14.40 : Defender for Cloud alert on the build VM : Lands in an unwatched mailbox
  Monday 16.05 : Tooling service principal used from a foreign IP : Storage keys read
  Tuesday 09.00 : Advisory spotted : No SBOM, so scoping takes 30 hours
  Wednesday : 43 people, no commander : Build VM deleted, evidence lost
  Thursday : Scope confirmed from logs : No image pushed, no customer data
  Friday : Review and nine findings : The programme in this chapter begins
```

## The protocol and mechanism, step by step

### The software factory as a chain of custody

**In plain English:** your code passes through many hands before it runs: a laptop, a Git server, package registries, a build machine, a container registry and a cluster. Supply-chain security means that for every artefact in production you can say where each piece came from and who touched it, and you refuse anything you can't vouch for.

Think about how a supermarket knows the chicken on its shelf is safe. It doesn't test every chicken. Instead:

- every supplier is **approved** (dependency policy);
- every package carries an **ingredients label** (SBOM);
- every crate is **sealed** at the factory, and a broken seal means rejection (signing);
- every delivery comes with a **delivery note** saying which farm, which factory, which truck and when (provenance);
- the loading dock **checks** the seal and the note before anything goes on the shelf (admission control);
- and when a recall happens, the label lets the shop pull exactly the right products in minutes (SBOM search plus incident response).

Your software factory has the same stages. Each has its own attacks, and each needs its own control.

```mermaid
flowchart LR
  DEV["Developer laptop<br/>stolen creds, bad commit"] --> SRC["Source repo<br/>unreviewed change, secret in code"]
  DEP["Package registries<br/>typosquat, hijacked maintainer"] --> BLD
  SRC --> BLD["Build pipeline<br/>poisoned step, leaked token"]
  BLD --> ART["Artefact<br/>tampered image, no SBOM"]
  ART --> REG["Azure Container Registry<br/>rogue push, mutable tag"]
  REG --> RUN["AKS or Container Apps<br/>runs whatever it is given"]
  RUN --> PROD["Production data<br/>the attacker's real goal"]
```

The SLSA framework (Supply-chain Levels for Software Artifacts) uses almost exactly this picture: threats to the **source**, threats to the **build**, threats to **dependencies** and threats to **distribution**. VaultPay's incident hit three of them: a dependency (the hijacked package), the build (secrets exposed to install scripts) and potentially distribution (an unsigned registry anyone with a key could push to).

Where the supermarket analogy breaks: a supermarket has a few hundred suppliers under contract. VaultPay's 1,400 npm packages come from thousands of strangers, any of whom can publish at 2 a.m. Your chain of custody has to work *without* knowing the suppliers.

#### Worked example: following `fmt-currency-lite` through the factory

| Stage | What happened in month 7 | The control that breaks the chain there |
|---|---|---|
| Package registry | `3.4.2` published by the attacker in the small hours | An age gate: a nine-hour-old version is invisible to builds |
| Build pipeline | `npm install` resolved `3.4.2` and ran its `postinstall` with secrets loaded | `npm ci` from the lockfile, `ignore-scripts`, no secrets in the job |
| Artefact | An image built with no record of what went in | An SBOM generated from the image |
| Registry | Anyone holding the admin credentials could push | Admin user off, a federated push identity, signatures |
| Runtime | Pods ran whatever `:main` pointed to on restart | Deploy by digest, verify the signature at admission |

Either of the first two rows alone would have made Monday a non-event. The later rows make Tuesday's question a lookup and stop forged images. Never bet the company on one row.

> **Boundary check:** chain of custody tells you where something came from, not whether it's good. A fully documented, signed image can still contain a malicious package that was in the lockfile before anyone knew. Custody shrinks the attack to a few doors you watch closely; it doesn't brick them up.

**Edge cases and exceptions:**

- **Base images start someone else's chain.** `FROM` a public image inherits its builder's choices. Pin base images by digest, mirror them into your own registry, and rebuild on a schedule so fixes arrive deliberately.
- **Build-only tools never ship, but they still run.** Bundlers, test runners and linters aren't in the final image, so the image's SBOM won't list them, yet they execute with whatever the build can reach. Count them in the attack surface.

### The secure SDLC gates, and what each one actually catches

A secure software development life cycle (secure SDLC) is a set of checks placed where they're cheapest to act on. The rule of thumb is the same as in testing: the earlier, the cheaper. A threat found on a whiteboard costs a conversation. The same flaw found by a pen tester costs a sprint. Found by an attacker, it costs an incident.

**The everyday analogy:** an airport has a passport desk, a bag scanner, a body scanner, a sniffer dog and a gate agent. Each looks for something the others can't see, and none of them stops a passenger whose papers are genuine. Where the analogy breaks: an airport can make everyone queue. A gate that slows engineers down or cries wolf gets bypassed.

| Gate | When it runs | What it catches | What it misses | VaultPay tool |
|---|---|---|---|---|
| **Threat model** | Design, before code | Missing controls, trust-boundary mistakes, abuse cases | Implementation bugs | STRIDE session, see [Chapter 6](#sec-threat-modeling) |
| **Secret scanning with push protection** | On `git push`, and continuously on history | API keys, connection strings, tokens in code | Secrets in images, logs, wikis or pipeline variables | GitHub secret scanning, or the Azure DevOps equivalent |
| **SAST** (static analysis) | Every pull request | Injection patterns, unsafe deserialisation, missing validation in your own code | Logic flaws like BOLA, config, runtime behaviour | CodeQL |
| **SCA** (software composition analysis) | Every pull request and nightly | Known-vulnerable dependency versions (CVEs), licence issues | Brand-new malicious versions with no advisory yet | Dependabot alerts, `dotnet list package --vulnerable`, `npm audit` |
| **IaC scanning** | Pull requests on Bicep or Terraform | Public endpoints, missing encryption, admin users enabled, over-broad RBAC | Drift made by hand in the portal | Checkov or Microsoft Security DevOps, plus Azure Policy |
| **Container image scanning** | After build, and continuously in the registry | Vulnerable OS packages and runtimes in images | Your app's logic | Defender for Containers, Trivy |
| **DAST** (dynamic testing) | Against a running test environment | Missing headers, injection that only shows at runtime, auth misconfiguration | Code paths the scanner never reaches | OWASP ZAP baseline scan in the staging pipeline |
| **Pen test and bug bounty** | Yearly, and before big launches | Chained logic flaws, BOLA, business-flow abuse | Everything between tests | External testers, see [Chapter 7](#sec-owasp-web-api) |

> **Aha!** Notice the "What it misses" column. **SCA would not have caught `fmt-currency-lite 3.4.2` on Monday morning**, because the advisory didn't exist until Tuesday. SCA finds *known* vulnerabilities. Brand-new malicious releases are a different problem, and they need different controls: pinning, age gates, install-script control and build isolation.

Here's how the gates map to the life cycle, and which ones are allowed to **block** a change:

```mermaid
flowchart TB
  PLAN["Plan and design<br/>threat model, abuse cases"] --> CODE["Code<br/>IDE linting, pre-commit secret scan"]
  CODE --> PUSH["Push<br/>push protection blocks secrets"]
  PUSH --> PR["Pull request<br/>SAST, SCA, IaC scan, review"]
  PR --> BUILD["Build<br/>pinned deps, SBOM, sign, provenance"]
  BUILD --> REGISTRY["Azure Container Registry<br/>image scan, quarantine"]
  REGISTRY --> DEPLOY["Deploy<br/>verify signature and policy"]
  DEPLOY --> RUNTIME["Runtime<br/>DAST, Defender for Cloud, Sentinel"]
  RUNTIME --> RESPOND["Respond<br/>incident playbooks, SBOM search"]
  RESPOND --> PLAN
```

VaultPay's blocking rules, agreed with Shobha so that the gates don't drown the teams:

- **Always block:** a detected secret on push (with a documented bypass that raises an alert), a critical or high CVE in a *direct* dependency with a fix available, an IaC change that makes a data store public, and an unsigned image at deploy.
- **Block after a grace period:** high CVEs in transitive dependencies (14 days to fix), new SAST "high" findings in changed code.
- **Report, don't block:** medium and low findings, DAST findings (triaged weekly), licence warnings.

#### Worked example: one pull request through the gates

Revati's team opens a pull request adding a CSV export endpoint to the invoices API. Here is what each gate does with it (findings illustrative):

| Gate | What it reports | Blocks? |
|---|---|---|
| Threat model | New data export, so a design review asks "who can export whose invoices?" | Yes, until the export is scoped to the caller's merchant |
| Push protection | Nothing | No |
| SAST | A file name built from the query string flows into a file write: path traversal | Yes, a new high in changed code |
| SCA | A medium CVE in a transitive dependency of the new CSV library | No, reported with an owner |
| IaC scan | No infrastructure changed | Skipped |
| DAST (nightly) | A stack trace returned for a malformed date | No, triaged in the weekly review |

The most valuable finding, the cross-tenant export, came from the cheapest gate: a conversation before any code existed.

> **Watch out!** A gate that blocks on every finding gets disabled within a month. A gate that blocks on nothing is decoration. The skill is choosing a small set of **non-negotiable** blocks and making everything else a visible, owned backlog.

> **Boundary check:** a gate finds what it was built to find, in what it was shown. A clean run means "no known pattern matched", not "secure". And a gate any team can skip with one click is a recommendation, not a control.

**Edge cases and exceptions:**

- **"New findings only" hides old ones.** Diff-based blocking never fails on a high finding in code nobody touched this sprint. Keep existing findings in a separate, owned backlog with an SLA, or they live forever.
- **Generated and vendored code.** Scanning it drowns teams in noise, so folders get excluded. Review the exclusion list quarterly: real code has a way of ending up in a folder called `generated`.
- **The 02:00 hotfix.** Gates still run on an emergency fix. Give it an expedited path (same checks, one named approver), never a "skip CI" switch.

> **Mini-challenge:** After month 7, Shobha suggests making DAST block every pull request "to be safe". Predict what happens within a month.

<details><summary>Answer</summary>

DAST needs a deployed, running environment, so every pull request now waits for a deployment and a scan, adding a long delay and failing whenever staging is unhealthy rather than when the code is wrong. Teams learn to press "rerun" until it's green, and the gate becomes noise. Most pull requests don't change runtime behaviour anyway. Run DAST nightly and on release candidates, triage weekly, and block a release only on a confirmed high finding.

</details>

### Secret scanning and push protection

Secret scanning looks for strings that match known credential formats: Azure Storage keys, Entra client secrets, GitHub tokens, npm tokens, private keys, and many more. It has two modes, and the difference matters:

- **Scanning after the fact.** It finds secrets already in the repository, including in history. By then the secret is exposed to everyone with read access and possibly to anyone who cloned the repo. You must **rotate**, not just delete the commit.
- **Push protection.** It checks the push *before* the server accepts it, and rejects it. The secret never lands. This is what would have stopped Keshav's week-1 leak.

**The everyday analogy:** scanning after the fact is CCTV: it shows you who walked out with the laptop, once it's gone. Push protection is the guard at the door who checks bags on the way out. You want both, but only the guard keeps the laptop in the building.

Here is what push protection looks like on the wire. The Git client sends the pack over HTTPS. The server scans it and refuses.

```mermaid
sequenceDiagram
  autonumber
  participant Kes as Keshav laptop
  participant Git as git client
  participant GH as GitHub server
  participant Scan as Secret scanning engine
  participant Sec as Security team
  Kes->>Git: git push origin feature/payouts
  Git->>GH: POST /vaultpay/payouts-api.git/git-receive-pack with the pack file
  GH->>Scan: Scan new blobs against known secret patterns
  Scan-->>GH: Match, Azure Storage account key in appsettings.Development.json line 14
  GH-->>Git: Push rejected, remote reports push protection blocked a secret
  Git-->>Kes: Error with file, line, secret type and a bypass link
  alt Developer removes the secret
    Kes->>Git: Amend commit, move value to Key Vault reference
    Git->>GH: POST git-receive-pack again
    GH-->>Git: 200, push accepted
  else Developer bypasses with a reason
    Kes->>GH: Choose bypass reason such as false positive or used in tests
    GH->>Sec: Alert, bypass recorded with user, reason and secret type
  end
```

The real fix for secrets, of course, is having fewer of them: managed identities and workload identity federation, from [Chapter 4](#sec-managed-identity). Secret scanning is the smoke detector. Eliminating secrets is removing the fuel.

#### Worked example: week 1, replayed with push protection on

Keshav's push is rejected within seconds, with the file, the line and the secret type. He moves the value to his local user secrets and a Key Vault reference, amends the commit and pushes again. Total cost: about five minutes and a mildly embarrassing error message. The original cost was fourteen months of exposure, a rotation, a disclosure email and an incident review. Same person, same keystroke; the only difference is where the system caught it.

Now suppose he picks the bypass reason "used in tests". The push lands, and the security team gets an alert with his name, the reason and the secret type. VaultPay's rule: every bypass gets a human reply within one working day, and a real production key marked "test" is rotated anyway.

> **Boundary check:** push protection only recognises formats it knows, mostly provider tokens with a distinctive prefix or structure. A password in a config file, a partner's home-grown API key or a connection string to your own database may sail through. It's a net for well-known fish, not a filter for everything sensitive.

**Edge cases and exceptions:**

- **Partner keys need custom patterns.** Add the formats you care about as custom patterns, and test them against history first so you don't launch with a flood of false positives. Check the current docs for which custom patterns push protection can block.
- **Turning it on doesn't clean history.** Push protection guards future pushes only. Run a history scan once and rotate everything it finds.
- **Forks and clones keep copies.** As week 1 proved, deleting a file or rewriting history doesn't reach copies others already took. Rotation is the only remedy.

> **Mini-challenge:** A developer finds last year's storage key in the history of a private repository and force-pushes a rewritten history that removes it. Is the incident closed?

<details><summary>Answer</summary>

No. Everyone who cloned the repository still has the key, and it stays valid until it's rotated. Rewriting history is hygiene; rotation is the remedy. Then check the storage account's logs for use of the key during the exposure window, remembering that you can only see as far back as your log retention goes.

</details>

> **Try this yourself:** Turn on push protection in a test repository, then try to commit a fake key in a well-known format from the provider's documentation (many providers publish deliberately invalid sample keys for exactly this). Watch the push fail. Then check where the bypass alert goes. If the answer is "nowhere", fix that before you roll it out.

### SAST, SCA, IaC scanning and DAST: who sees what

Each scanner looks at a different thing, so none of them replaces the others.

**The everyday analogy:** a hospital doesn't diagnose with one test. A blood test, an X-ray, a stethoscope and a conversation each see something different. SAST reads your code the way an X-ray reads bones, SCA checks your ingredients against a recall list, IaC scanning checks the building plans and DAST taps the patient's knee to see what happens. Where the analogy breaks: a doctor interprets the results for you. Scanners hand you raw findings, and someone on your team has to decide which ones matter.

```mermaid
mindmap
  root((Secure SDLC scanners))
    SAST
      Your source code
      Data flow from input to sink
      CodeQL queries for C sharp and TypeScript
      Misses logic flaws like BOLA
    SCA
      Your dependency tree
      Known CVEs and licences
      Dependabot and npm audit
      Misses brand new malicious releases
    Secret scanning
      Credential patterns
      Push protection before merge
      History scanning after
    IaC scanning
      Bicep and Terraform
      Public endpoints and weak TLS
      Admin users and wide RBAC
    Container scanning
      OS packages in images
      Defender for Containers
    DAST
      Running app over HTTP
      Headers, cookies, injection
      OWASP ZAP baseline
```

A few things a principal architect says out loud in design reviews:

- **SAST is only as good as its queries and your triage.** CodeQL is strong at data-flow bugs: user input reaching a SQL string, a file path or an HTML sink. It is weak at "this user shouldn't see that invoice", because that's business logic. BOLA was found by a pen tester, not a scanner. That's why [Chapter 7](#sec-owasp-web-api) puts authorisation tests in your own test suite.
- **SCA reachability matters.** A critical CVE in a function your code never calls is less urgent than a medium one on your login path. Newer SCA tools try to tell you which is which. Treat their reachability claims as a hint, not a proof.
- **IaC scanning is the cheapest win.** A rule that fails the pull request when `publicNetworkAccess` is `Enabled` on a SQL server would have prevented the month-3 public endpoint from [Chapter 5](#sec-zero-trust). Pair it with Azure Policy `deny` at the management group, as in the Azure Infrastructure track's [policy chapter](#az-governance-policy/h-all-eleven-effects), so the portal can't bypass the pipeline.
- **DAST needs an authenticated session to be useful.** A DAST scan that only sees the login page finds missing headers and little else. Give it a test merchant account in staging, and give it two, so it can try cross-tenant access.

#### Worked example: VaultPay's own bugs, and which check could have seen them

| Bug from this track | Best-placed check | Why the others miss it |
|---|---|---|
| Storage key in a public commit (week 1) | Push protection | SAST and SCA don't look for credentials |
| BOLA on the invoices API ([Chapter 3](#sec-entra-authz), [Chapter 7](#sec-owasp-web-api)) | Authorisation tests, threat model, authenticated DAST with two merchants | It's business logic: the code is "correct", just for the wrong tenant |
| Public SQL endpoint ([Chapter 5](#sec-zero-trust)) | IaC scanning plus Azure Policy `deny` | It's configuration, invisible to code scanners |
| `fmt-currency-lite 3.4.2` (month 7) | Lockfile, age gate, no install scripts | SCA had no advisory to match until Tuesday |

> **Boundary check:** scanner coverage is uneven. CodeQL's C# and TypeScript support is strong, but a niche templating language or a home-grown data layer can be a blind spot. A green dashboard means "no matches in what we could parse", and you should know what it couldn't.

**Edge cases and exceptions:**

- **"Not reachable" can be wrong.** Reachability analysis can miss calls made through dependency injection, reflection or configuration. Use it to order the queue, not to close findings.
- **IaC scanning sees the template, not the estate.** A setting changed by hand in the portal never passes through a pull request. Azure Policy and Defender's posture checks cover what's actually deployed.
- **Never point DAST at production.** It submits forms and fuzzes inputs. Use staging, test merchants and a data reset after each run.

### Dependencies: lockfiles, pinning, install scripts and age gates

**In plain English:** a range like `^4.2.0` means "any compatible newer version will do", so a stranger can change what you build without touching your repository. The controls below make every build use exactly the versions you reviewed, ignore versions too new to trust, and stop downloaded code from running while it's being installed.

**The everyday analogy:** a recipe that says "any brand of curry paste" lets the shop choose for you. A lockfile is the recipe that names the brand, the jar size and the batch number, and the integrity hash is the tamper seal on the lid. Turning off install scripts is the rule that nobody opens a jar in the delivery van.

Here is exactly what happened on Monday at 10:12, and what would have happened with the controls VaultPay adopted afterwards.

```mermaid
sequenceDiagram
  autonumber
  participant Agent as Build agent
  participant Npm as npm CLI
  participant Reg as npm registry
  participant Evil as Attacker collector
  Note over Agent,Npm: Before, npm install with floating ranges
  Agent->>Npm: npm install
  Npm->>Reg: GET /fmt-currency-lite, which versions satisfy the range
  Reg-->>Npm: 200, versions list, latest is 3.4.2, published 9 hours ago
  Npm->>Reg: GET /fmt-currency-lite/-/fmt-currency-lite-3.4.2.tgz
  Reg-->>Npm: 200, tarball
  Npm->>Npm: Run postinstall script with the job environment
  Npm->>Evil: POST /collect with every env var shaped like a secret
  Evil-->>Npm: 204
  Note over Agent,Npm: After, npm ci with lockfile and no install scripts
  Agent->>Npm: npm ci --ignore-scripts
  Npm->>Npm: Read package-lock.json, version 3.4.1 with sha512 integrity hash
  Npm->>Reg: GET fmt-currency-lite-3.4.1.tgz from the internal feed
  Reg-->>Npm: 200, tarball
  Npm->>Npm: Integrity hash matches, no scripts run, no secrets in env
```

The four controls, in order of value:

1. **Lockfile, enforced.** `npm ci` installs exactly what `package-lock.json` says and **fails** if `package.json` and the lockfile disagree. It never silently upgrades. Every entry carries an `integrity` hash (SHA-512), so a tampered tarball with the same version number is rejected. The .NET equivalent is a `packages.lock.json` with `RestorePackagesWithLockFile` set to true and `dotnet restore --locked-mode` in CI.
2. **No install scripts by default.** Most packages don't need `postinstall`. Set `ignore-scripts=true` in `.npmrc` and allow-list the handful that do (some native modules) by running their build step explicitly. This single setting would have made `3.4.2` harmless even if it had been installed.
3. **An age gate.** Most malicious versions are spotted and pulled within hours or days. If your bots and your internal feed refuse versions younger than, say, three to seven days, you skip most of them. Renovate has a `minimumReleaseAge` setting for this. Newer versions of some package managers and of Dependabot have similar options, but the names and availability change: check the current docs.
4. **An internal feed as the only source.** Builds pull from Azure Artifacts (or another internal proxy) with upstream sources, never from the public registry directly. That gives you one place to block a package version across every build, and a record of what was pulled when.

> **Watch out!** "Pin everything to exact versions" is half the answer. Pinning stops *surprise* upgrades. It doesn't stop you *deliberately* upgrading to a malicious version when a bot opens a pull request titled "bump fmt-currency-lite from 3.4.1 to 3.4.2" and someone clicks merge. Pinning, age gates and human review of new transitive dependencies work together.

#### Worked example: the age gate against Monday's clock

Using the times from the diagram above, with a three-day gate in place:

| When | What happened | With a 3-day age gate |
|---|---|---|
| Monday, about 01:00 | `3.4.2` published | Invisible to the internal feed and the bots |
| Monday 10:12 | Admin console build | Resolves `3.4.1` from the lockfile anyway |
| Tuesday 09:00 | Advisory published, version pulled from the registry | `3.4.2` was never eligible; block it in the feed for good measure |
| Thursday, about 01:00 | `3.4.2` would have become eligible | Already blocked |

The gate didn't need to recognise the malware. It only needed the rest of the world to notice before VaultPay's clock ran out.

> **Boundary check:** an age gate only beats attacks that are noticed quickly. A patient attacker who publishes a clean version, waits a month and then triggers bad behaviour at runtime walks straight through it, and so does a malicious version nobody spots for weeks. It also delays urgent security fixes, so you need a documented fast lane.

**Edge cases and exceptions:**

- **Packages that genuinely need install scripts.** Some native modules compile code or download a platform binary on install. Allow-list them by name and version, run their step explicitly, and re-review whenever the version changes.
- **The critical fix published this morning.** The fast lane is a named approver who checks the publisher and the diff, then records the exception in the risk register. It's an exception with an owner, not a setting someone forgot to restore.
- **Lockfiles made on another operating system.** Known npm issues have left platform-specific optional packages out of a lockfile generated on a Mac, so CI fails only on Linux. Regenerate the lockfile on the runner's platform; don't "fix" it by switching CI back to `npm install`.
- **The internal feed remembers.** Once Azure Artifacts has saved a version from upstream, it keeps serving it even after the public registry removes it. That's great for availability and bad for a malicious version: block or delete it in the feed explicitly.

**Dependabot and Renovate, safely.** Both open pull requests to update dependencies. That's good: staying current is how you get security fixes. The trap is **auto-merge**. VaultPay's policy:

| Update type | Auto-merge? | Conditions |
|---|---|---|
| Security fix for a known CVE, patch version | Yes | All checks green, package older than 3 days, no new install scripts, no new transitive packages |
| Patch or minor version, routine | Grouped weekly, human approves | Same checks, one grouped PR per ecosystem per week |
| Major version | Never | Owner reviews the changelog |
| New transitive dependency appears | Never | Flag in the PR, a person looks at who publishes it |
| GitHub Actions or pipeline tasks | Never | Pin to a full commit SHA, not a tag |

That last row matters. A tag like `v4` on a third-party GitHub Action can be moved by whoever controls the action's repository, and that has happened in real incidents (a widely used changed-files action was compromised in March 2025 and its tags repointed to malicious code). Pinning actions to a full commit SHA means the code you reviewed is the code you run.

> **Mini-challenge:** VaultPay's .NET services use central package management (`Directory.Packages.props`). Revati wants Dependabot to auto-merge every patch update "because patches are safe". Give her two reasons that's not quite true and one condition that would make it acceptable.
>
> <details><summary>Answer</summary>
>
> First, a hijacked maintainer can publish a malicious *patch* version, exactly as happened with `fmt-currency-lite 3.4.2`; semantic versioning is a promise about compatibility, not about trustworthiness. Second, a patch can add new transitive dependencies you have never reviewed. It becomes acceptable when auto-merge is limited to versions older than an age gate (say 3 to 7 days), with no new transitive packages, no new install scripts, a green build and test run, and a lockfile diff that a bot summarises in the PR.
>
> </details>

### SBOM: the ingredients label

A **software bill of materials** (SBOM) is a machine-readable list of every component in an artefact: name, version, supplier, a package URL (purl) like `pkg:npm/fmt-currency-lite@3.4.1`, hashes, licences and how the components relate. Two formats dominate:

| | **SPDX** | **CycloneDX** |
|---|---|---|
| Steward | Linux Foundation | OWASP |
| Standard | ISO/IEC 5962:2021 (for SPDX 2.2.1) | ECMA-424 |
| Origin | Licence compliance | Application security |
| Good at | Licences, file-level detail, legal review | Vulnerabilities, services, VEX statements |
| Formats | JSON, tag-value, RDF and others | JSON, XML, protobuf |

Either works. Pick one, generate it **at build time** from the real resolved dependency graph (not from `package.json` guesses), store it **next to the image**, and make it searchable. VaultPay picked SPDX JSON for .NET (Microsoft's `sbom-tool` produces it) and CycloneDX for npm, and normalises both into one search index.

**The everyday analogy:** when a flour mill recalls one batch, a bakery that kept batch records pulls forty loaves in ten minutes. A bakery that didn't bins the whole week's stock. Where the analogy breaks: a loaf's ingredients never change after baking, and neither do an image's, but what's *known to be bad* about those ingredients changes every day. That's why you keep the SBOM and search it again, rather than scanning once.

The relationships are what make an SBOM useful in an incident. Here's the model VaultPay stores:

```mermaid
erDiagram
  IMAGE ||--|| SBOM : "described by"
  IMAGE ||--o{ SIGNATURE : "signed by"
  IMAGE ||--|| PROVENANCE : "built by"
  SBOM ||--|{ COMPONENT : lists
  COMPONENT }o--o{ VULNERABILITY : "affected by"
  PROVENANCE }o--|| PIPELINE_RUN : "records"
  PIPELINE_RUN }o--|| SOURCE_COMMIT : "builds"
  IMAGE ||--o{ DEPLOYMENT : "runs as"
  IMAGE {
    string digest
    string repository
  }
  COMPONENT {
    string purl
    string version
    string sha512
  }
  DEPLOYMENT {
    string cluster
    string namespace
  }
```

With that model, Tuesday's question "which images contain `fmt-currency-lite` 3.4.2, and where are they running?" becomes one query: component, then SBOM, then image digest, then deployment. Next time it takes **minutes**, not 30 hours.

#### Worked example: Tuesday's question, asked again in month 9

An advisory lands for a logging library at 09:05 (an illustrative drill). The on-call engineer searches the SBOM index by package URL at 09:09:

| Result | Count |
|---|---|
| Images whose SBOM lists an affected version | 4 |
| Distinct digests running in production | 3, across 2 clusters |
| Payment services affected | 1 |
| Already covered by a VEX "not affected" statement | 2 |

By 09:15 the owners of the two images that matter have been paged, against 30 hours in month 7.

> **Aha!** An SBOM is not a vulnerability scan. It's an *inventory*. Its value is that when a new advisory lands, you search the inventory instead of rebuilding or re-scanning everything. Pair it with **VEX** (Vulnerability Exploitability eXchange) statements, which let you record "we contain this component but we're not affected, because the vulnerable function isn't reachable", so auditors and customers don't chase false alarms.

> **Boundary check:** an SBOM is only as complete as the tool that made it. Binaries copied in with `COPY`, tools downloaded with `curl` during the build and statically linked code often don't appear. And an SBOM can't say whether a component is exploitable in your use. That's a VEX statement, and it needs a person's judgement.

**Edge cases and exceptions:**

- **Lockfile SBOM vs image SBOM.** Development dependencies appear in the lockfile but not in the image. The image SBOM is the truth for what runs; the lockfile SBOM is the truth for what ran during the build. Month 7 was a build-time attack, so keep both for npm projects.
- **Operating-system packages.** An SBOM from the app's manifest misses the OpenSSL in the base layer. Generating it from the built image includes OS packages.

> **Mini-challenge:** To save build time, a team generates its SBOMs from `package.json` instead of the lockfile. A new advisory names a transitive package. What does their SBOM search return?

<details><summary>Answer</summary>

Nothing. `package.json` lists only direct dependencies, and only as ranges, not the versions actually installed. The search confidently says "not affected", which is worse than having no SBOM, because nobody goes and checks. Generate from the lockfile or, better, from the built image.

</details>

> **Auditor's view:** Large customers increasingly ask suppliers for SBOMs, and public-sector buyers in several countries have started requiring them. PCI DSS v4.0.1 requirement 6.3.2 asks for an inventory of bespoke and third-party software components. An SBOM per release is the cleanest evidence you can hand Usha. Check the current wording of any regulation or contract that applies to you.

### SLSA: how much can you trust the build?

**In plain English:** when someone hands you an artefact, SLSA asks how hard it would be to fake the story of how it was made. Each level makes the story harder to forge.

**The everyday analogy:** a cake on your doorstep. With no note, that's L0. A handwritten note saying which bakery made it is L1, though anyone could write it. A note printed and stamped by the bakery's till, not by the baker, is L2. At L3 the stamp is locked in the manager's office, so even a rogue baker can't stamp a cake they made at home.

**SLSA** (pronounced "salsa") is a framework of levels that describe how trustworthy a build's **provenance** is. Provenance is a signed statement: "this artefact, with this digest, was built from this source commit, by this build platform, with these parameters". The SLSA v1.0 specification defines a **Build track** with four levels:

| Level | Requirement in plain words | What it defends against | VaultPay before → after |
|---|---|---|---|
| **Build L0** | Nothing | Nothing | Before |
| **Build L1** | Provenance exists, describing how the artefact was built | Mistakes, and lets you answer "which commit is this?" | Month 7, week 3 |
| **Build L2** | Builds run on a **hosted** build platform that **signs** the provenance | Tampering after the build, forged provenance from a laptop | Month 8 |
| **Build L3** | A **hardened** build platform: builds are isolated from each other, and the signing material is out of reach of the build steps themselves | A compromised build step forging provenance for another build | Target for payment services |

Later SLSA versions add further tracks (such as source integrity). The details are evolving: check the current spec at slsa.dev.

Mapping SLSA to VaultPay's incident is instructive. The self-hosted, long-lived build VM that ran every team's builds with shared credentials is roughly **Build L0**. Moving to Microsoft-hosted or GitHub-hosted ephemeral runners, with provenance generated and signed by the platform rather than by a script in the build, gets to **L2**. **L3** means a build step can't reach the signing identity, which is exactly the property that would have mattered if the malicious `postinstall` had tried to sign its own image.

> **Watch out!** SLSA provenance proves **where and how** something was built. It does not prove the source was good. If an attacker gets a malicious commit merged, the pipeline will faithfully build, sign and attest it. Source controls (branch protection, required reviews, signed commits for sensitive repos) are a separate layer.

> **Boundary check:** the Build track is about the build, not the dependencies it consumed. An L3 build of a lockfile containing `3.4.2` produces genuine, unforgeable provenance for a compromised artefact. Dependency controls stay your job at every level.

**Edge cases and exceptions:**

- **Hosted doesn't mean L3.** Platform-signed provenance from hosted runners gives you L2. L3 depends on isolation between builds and keeping signing material away from build steps; GitHub documents a reusable-workflow route towards it. Check the current docs before claiming a level to an auditor.
- **Copy-pasted pipelines weaken verification.** If every repo has its own build YAML, the verifier must trust dozens of build definitions. One central, reusable build workflow gives it one builder identity to trust.

### Signing and verifying images

**The everyday analogy:** a wax seal on a royal letter says who sent it and that nobody opened it on the way. It says nothing about whether the letter is wise. Where the analogy breaks: a seal is stuck to one physical letter, but a tag is a label that can be moved to a different letter tomorrow. That's why you sign the digest, the letter's fingerprint, and never the tag.

A signature on a container image says: "the holder of this identity vouches for the image with this exact digest". Combined with an admission check at deploy time, it means **nothing runs unless your pipeline signed it**.

Two signing ecosystems matter on Azure. Both store signatures in the registry as **OCI referrers**: separate artefacts attached to the image's digest, so they travel with the image and don't change it.

| | **Sigstore (cosign)** | **Notary Project (Notation)** |
|---|---|---|
| Keys | Usually **keyless**: a short-lived certificate from Fulcio, issued against the pipeline's OIDC identity | X.509 certificates you manage, typically in **Key Vault** via the Notation Azure Key Vault plugin |
| Transparency | Every signature is logged in the public Rekor transparency log | No public log by default |
| Trust model | "Signed by the GitHub workflow at this repo and ref" | "Signed by a certificate chaining to our CA" |
| Fits | Open source, GitHub-centric teams | Enterprises wanting their own PKI and private signing |
| Azure story | Works with ACR as OCI artefacts | Microsoft documents Notation with ACR and Key Vault, and the AKS image-integrity path builds on it |

Microsoft's documentation has centred on Notary Project for ACR and AKS, and ACR's older Docker Content Trust feature has been on a deprecation path. Check the current docs for the recommended path and for the status of AKS image integrity verification (it has been in preview). VaultPay chose **Notation with a Key Vault-held certificate**, because Mukund wanted signing keys inside VaultPay's own HSM-backed boundary, and because it reused the Key Vault and RBAC patterns from [Chapter 4](#sec-managed-identity).

Here is the full flow, from build to admission:

```mermaid
sequenceDiagram
  autonumber
  participant Pipe as Pipeline job
  participant Entra as Microsoft Entra ID
  participant ACR as Azure Container Registry
  participant KV as Key Vault
  participant AKS as AKS API server
  participant Gate as Admission verifier
  Pipe->>Entra: POST /tenant-id/oauth2/v2.0/token, grant client_credentials with a federated OIDC assertion
  Entra-->>Pipe: 200, access token for the pipeline identity
  Pipe->>ACR: PUT /v2/payments-api/manifests/sha256-digest
  ACR-->>Pipe: 201 Created, Docker-Content-Digest header
  Pipe->>KV: POST /keys/notation-signing/sign with the payload hash
  KV-->>Pipe: 200, signature bytes, private key never leaves Key Vault
  Pipe->>ACR: PUT signature, SBOM and provenance as referrers of the digest
  ACR-->>Pipe: 201 Created
  AKS->>Gate: AdmissionReview for a pod using payments-api at the digest
  Gate->>ACR: GET /v2/payments-api/referrers/sha256-digest
  ACR-->>Gate: 200, signature and attestations
  Gate->>Gate: Verify chain to trusted cert, check SBOM and provenance exist
  alt Valid and trusted
    Gate-->>AKS: allowed true
  else Missing or untrusted
    Gate-->>AKS: allowed false, image not signed by VaultPay
  end
```

Three rules make signing actually mean something:

- **Deploy by digest, not tag.** `payments-api@sha256:…` names exactly one image forever. `payments-api:main` names whatever was pushed last. Signatures attach to digests.
- **Separate the signing identity from the build steps.** If the same environment that runs `npm ci` can call Key Vault's `sign` operation, a malicious install script can sign its own payload. VaultPay signs in a **separate job** with its own federated identity that holds the **Key Vault Crypto User** role on one key, and nothing else.
- **Enforce at admission, in audit mode first.** Run the verifier in audit mode for two weeks, fix the unsigned images it finds (VaultPay found nine, including two base images pulled straight from Docker Hub), then switch to deny.

#### Worked example: the forged image, month 7 versus month 9

Suppose the attacker had used the stolen credentials to push a backdoored `payments-api:main`.

| Step | Month 7 | Month 9 |
|---|---|---|
| Push | Admin credentials accepted | Admin user disabled; no stored secret left to steal |
| Detection | Nothing looked | The KQL hunt below flags a push from an identity that isn't a pipeline |
| Next pod start | Pulls `:main` and runs the backdoor | Manifests name a digest, so `:main` isn't used at all |
| Admission | No check | Any pod naming the forged digest is refused: no VaultPay signature |

> **Boundary check:** a signature proves origin and integrity, not quality. Admission protects only the path it sits on: an image started on a VM, on a platform with no verifier wired in, or with a developer's `docker run` is never checked. And the signature is only as trustworthy as the access control on the key.

**Edge cases and exceptions:**

- **Certificates expire; images live on.** If the signing certificate expires, verifying an old image can fail unless the signature was timestamped. Notation supports timestamping; check the current docs and test verification after a certificate rollover.
- **Images you didn't build.** AKS system components and vendor sidecars aren't signed by VaultPay. Scope trust-policy exceptions to named registries or namespaces, keep the list short, and review it.
- **Multi-architecture images.** The index digest and each platform's manifest digest differ. Sign what you deploy and confirm which digest your verifier checks.

> **Mini-challenge:** A deployment still references `payments-api:main` with `imagePullPolicy: Always`. The verifier checked the signature when the pod was admitted. Later someone pushes an unsigned image under `:main`, and the container crashes and restarts on the same node. What runs?

<details><summary>Answer</summary>

Quite possibly the unsigned image. Admission webhooks review API requests such as creating a pod; a container restart inside an existing pod is the kubelet re-pulling the tag, with no new admission review. That's why "deploy by digest" is rule one, and why some verifiers rewrite tags to digests at admission.

</details>

### GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud

**In plain English:** the scanners need somewhere to run and somewhere to report. These products are those places; the real design decision is where findings land and who owns each one.

VaultPay has code in both GitHub (newer services) and Azure Repos (older ones). The tooling story is:

- **GitHub Advanced Security** brings CodeQL code scanning, secret scanning with push protection, and dependency review into GitHub. GitHub has been repackaging this: in 2025 it was split into separately purchasable **Secret Protection** and **Code Security** products. Check current names and licensing before you budget.
- **GitHub Advanced Security for Azure DevOps** brings the same engines (CodeQL, secret scanning and push protection, dependency scanning) to Azure Repos and Azure Pipelines. It has also been split along similar lines. Check the current docs.
- **Defender for Cloud DevOps security** connects GitHub, Azure DevOps and GitLab organisations to Defender for Cloud, pulls findings from those scanners into one place, adds IaC and pipeline-configuration checks through the Microsoft Security DevOps tooling, and links code findings to the cloud resources they deploy to ("code-to-cloud"). Some of these capabilities need the Defender CSPM plan. Check the current feature matrix.

The architectural point is more durable than the product names: **one pane for findings, one owner per finding, one SLA per severity.** Scanners that write to 15 different dashboards produce findings nobody fixes.

> **Boundary check:** a single pane collects findings; it doesn't fix them or set priorities. The same CVE often arrives twice, from Dependabot and from Defender, so deduplicate before counting.

```mermaid
flowchart LR
  GH["GitHub repos<br/>CodeQL, secret scanning"] --> DFC["Defender for Cloud<br/>DevOps security"]
  ADO["Azure Repos and Pipelines<br/>Advanced Security for Azure DevOps"] --> DFC
  IAC["Bicep and Terraform<br/>IaC scanning"] --> DFC
  ACR["Azure Container Registry<br/>image vulnerability scans"] --> DFC
  DFC --> SENT["Microsoft Sentinel<br/>correlate with sign-ins and runtime"]
  DFC --> BOARD["Owned backlog<br/>one owner, one SLA per finding"]
```

### Build isolation: the control that would have made Monday boring

**In plain English:** each build step can reach only what that step needs. Downloaded code runs somewhere with nothing worth stealing and nowhere to send it.

**The everyday analogy:** an operating theatre. Instruments are sterile and single-use, the door stays shut during surgery, and the drugs cabinet is unlocked by a different person from the one holding the scalpel. Ephemeral runners are the single-use instruments, egress control is the shut door and the separate signing job is the locked cabinet.

All the signing in the world doesn't help if the build machine leaks its keys. VaultPay's new build rules:

- **Ephemeral runners.** Every job gets a fresh VM or container, destroyed afterwards. Nothing persists between builds, so a compromise can't wait for the next build's secrets.
- **No long-lived secrets.** Pipelines authenticate to Azure with **workload identity federation** (OIDC), as the Azure Infrastructure track shows in [secretless CI/CD](#az-iac/h-secretless-ci-cd-with-workload-identity-federation). There's no client secret to steal; the token the pipeline gets lasts about an hour and is scoped to that job's identity.
- **Secrets only in the steps that need them.** The install-and-test job has *no* Azure identity at all. Only the separate push-and-sign job does.
- **Egress control.** The build network allows the internal package feed, ACR and Entra, and denies everything else through Azure Firewall. On Monday, the exfiltration POST to the attacker's collector would have been blocked and logged.
- **The job access token is not mapped into every step.** In Azure Pipelines, `System.AccessToken` is only exposed to scripts that explicitly map it. VaultPay reviews every pipeline that does.

```mermaid
flowchart TB
  TRIG["Pull request merged to main"] --> J1["Job 1 · Restore and test<br/>no Azure identity, no secrets"]
  J1 --> J2["Job 2 · Build image<br/>SBOM generated from lockfiles"]
  J2 --> J3["Job 3 · Push and sign<br/>federated identity, AcrPush only"]
  J3 --> KV["Key Vault<br/>sign operation on one key"]
  J3 --> ACR["Azure Container Registry<br/>image, signature, SBOM, provenance"]
  ACR --> J4["Job 4 · Deploy by digest<br/>separate identity per environment"]
  FW["Azure Firewall<br/>egress allow list"] --- J1
```

> **Attacker's view:** "On the old VM, one `postinstall` gave me the subscription. On the new setup, my script runs in a throwaway container with no secrets, no route to the internet except the package feed, and no way to reach the signing key. I'd need to compromise the source *and* get it reviewed and merged. That's a much harder day."

#### Worked example: Monday 10:12, replayed on the new pipeline

1. Job 1 runs `npm ci --ignore-scripts`. The lockfile says `3.4.1`, so `3.4.2` is never downloaded.
2. Suppose a bot had merged `3.4.2` before the advisory. Scripts are off, so `postinstall` never runs.
3. Suppose an allow-listed package's script was the malicious one. The job has no Azure identity, no publish token and no mapped `System.AccessToken`. There's nothing to steal.
4. It tries to post to its collector anyway. Azure Firewall denies the connection and logs it, and the alert reaches the on-call rota.
5. The honest limit: if the malicious code had changed the compiled output instead, Job 3 would sign whatever Job 2 built. That's where provenance and source review carry the weight.

> **Boundary check:** isolation limits what a malicious step can reach, not what it can change in the artefact it's building. It turns "they stole our subscription" into "they could tamper with one build", which is a much smaller incident, but still an incident.

**Edge cases and exceptions:**

- **Caches outlive ephemeral runners.** A poisoned npm or Docker layer cache survives the runner that wrote it. Key caches on the lockfile hash, and never share caches between pull-request workflows and `main` builds.
- **Fork pull requests with secrets.** A workflow that runs with the base repository's secrets and then builds a fork's code hands a stranger your secrets. Never build untrusted fork code in a job that has them.
- **Private resources need private runners.** With ACR's public access disabled, a public hosted runner can't push. Use runners with private networking, still one job per runner.

### Security incident response: the lifecycle

**In plain English:** incident response is a rehearsed way to get from "something looks wrong" to "it's over and we've learned from it" without making things worse on the way.

**The everyday analogy:** an outage is a burst pipe: nobody is trying to keep the water running. A security incident is a burglary where the burglar may still be on the stairs, listening. You don't switch on every light and shout "I'm calling the police!" before you know which rooms they're in.

A security incident is not an outage with a different label. In an outage, the system is broken and nobody is trying to keep it broken. In a security incident, **there may be an adversary who is watching you respond**, who may still have access, and who will change tactics when they notice you. That changes three things: you protect evidence, you sequence containment carefully, and you control who knows what.

The classic shape comes from NIST SP 800-61, the Computer Security Incident Handling Guide. Revision 2 defined four phases that most teams still use as their mental model:

1. **Preparation:** plans, roles, tools, logging, training, contacts.
2. **Detection and analysis:** spot it, confirm it, scope it, rate its severity.
3. **Containment, eradication and recovery:** stop the spread, remove the attacker, restore safely.
4. **Post-incident activity:** learn and improve.

Revision 3 (2025) reorganised the guidance around the NIST Cybersecurity Framework 2.0 functions (Govern, Identify, Protect, Detect, Respond, Recover), treating incident response as part of overall risk management rather than a standalone process. The four phases still fit inside it. Check the current revision for details.

```mermaid
stateDiagram-v2
  [*] --> Triage: Alert or report
  Triage --> Closed: False positive, documented
  Triage --> Declared: Confirmed or plausible incident
  Declared --> Scoping: IC appointed, channel opened
  Scoping --> Containment: Blast radius known enough to act
  Containment --> Scoping: New evidence widens scope
  Containment --> Eradication: Attacker access removed
  Eradication --> Recovery: Root cause fixed, systems rebuilt
  Recovery --> Monitoring: Services restored
  Monitoring --> Scoping: Attacker activity seen again
  Monitoring --> Review: Quiet for the agreed period
  Review --> Closed: Actions owned and dated
  Closed --> [*]
```

Notice the loops. Real incidents go back and forth between scoping and containment several times. VaultPay's Wednesday failed because containment (rotating one secret) happened before scoping (listing every secret on the box), and evidence was destroyed before analysis.

> **Boundary check:** the lifecycle is a map, not a script. It won't tell you what to contain or when to call legal; your playbooks and severity matrix do. It also assumes you can detect the incident at all: a missing log is a preparation failure that you only discover during detection.

**Edge cases and exceptions:**

- **Data is leaving right now.** The one exception to "scope before you contain": stop active exfiltration first, then scope.
- **The compromise is months old.** Scoping can only reach as far back as your log retention. Retention is a preparation decision.

### Roles: who does what

The single most effective change VaultPay made was appointing an **incident commander** (IC) on every declared incident. The IC doesn't investigate. The IC runs the room. Like a hospital trauma team leader, the IC stands at the foot of the bed and never holds the scalpel.

| Role | Does | Doesn't | VaultPay default |
|---|---|---|---|
| **Incident commander** | Owns decisions, priorities, the clock and the action list. Declares and closes. | Debug things personally | Rota of six trained senior engineers and you |
| **Technical lead** | Directs the investigation and containment, assigns analysts | Talk to customers | Most relevant engineering lead, here Revati |
| **Scribe** | Keeps a timestamped log of facts, decisions and who did what | Interpret | Rotating, anyone trained |
| **Communications lead** | Drafts internal, customer and public messages, owns the single source of truth | Send anything legal hasn't approved | Head of customer success |
| **Legal and privacy** | Decides notification duties, preserves privilege, engages outside counsel and forensics | Run the investigation | General counsel, with Usha Raman for compliance |
| **Executive liaison** | Keeps the CEO and board informed, approves big trade-offs | Join the technical channel | Mukund Saran as CISO |

A security incident channel should be **private and invite-only**. If the attacker has a foothold in your collaboration tools (and compromised identities often do), an open channel is a live feed of your response. For a severe incident, VaultPay switches to an out-of-band channel on separate accounts.

Replay Wednesday with roles in place. At 10:25 the platform engineer asks in the channel, "Can I rebuild the build VM?" The IC answers: "Isolate it and snapshot it first. Rebuilding is my call, after scoping." The customer success manager's question goes to the comms lead, who replies with the approved holding statement. 

**Edge cases and exceptions:**

- **Three people at 03:00.** One person can hold two roles for the first hour, but avoid pairing IC with technical lead: debugging swallows whoever should watch the clock.
- **The suspect is a responder.** If a compromised account belongs to someone on the response team, keep them out of the channel until it's cleared, and involve legal and HR quietly.

> **Mini-challenge:** At 11:00 Brijesh joins the incident channel and starts asking engineers directly for status. What does the IC do?

<details><summary>Answer</summary>

Thank him and redirect him, politely and immediately, to the executive liaison (Mukund) and the scheduled updates. Every direct question pulls an engineer off the investigation, and side conversations bypass the decision log. Rank doesn't change the roles.

</details>

### Severity: how big is this?

**In plain English:** severity is a shared label for how bad this could get, so everyone responds at the same speed without arguing about it each time. Like a hospital's triage colours, it rates urgency on arrival and can change as the picture changes.

| Severity | Definition at VaultPay | Examples | Response |
|---|---|---|---|
| **SEV1** | Confirmed access to cardholder or customer personal data, or attacker control of production or the identity plane | Signing key stolen, admin account takeover, data exfiltration | IC within 15 minutes, 24x7, exec and legal immediately, notification clock assessed |
| **SEV2** | Confirmed compromise of an internal system or credential with a plausible path to SEV1 | Month 7's npm incident, a leaked production secret | IC within 1 hour, legal informed same day |
| **SEV3** | Suspicious activity, contained to non-sensitive systems, no evidence of data access | Malware on a laptop caught by EDR | Business hours, security team owns |
| **SEV4** | Policy violation or near miss | A secret caught by push protection and bypassed | Ticket, weekly review |

> **Watch out!** Severity can go **up** as you learn more. Month 7 started as "a weird alert" (SEV4), should have been SEV2 by Monday 16:05 when the service principal was used from abroad, and could have become SEV1 if the attacker had pushed an image. Re-rate at every update.

> **Boundary check:** severity rates the plausible worst case on what you know *now*, not the final damage. "We don't know whether data was accessed" is rated as if it was, until evidence says otherwise.

### The first hour of a supply-chain incident

Here's the sequence VaultPay now runs when a dependency advisory or a suspicious build alert lands. It's the same skeleton for most incidents. The order is the point.

```mermaid
sequenceDiagram
  autonumber
  participant Det as Detection source
  participant OnCall as Security on-call
  participant IC as Incident commander
  participant Tech as Technical lead
  participant SBOM as SBOM index
  participant Legal as Legal and privacy
  participant Comms as Comms lead
  Det->>OnCall: Advisory or Defender alert on a build agent
  OnCall->>OnCall: Triage in 15 minutes, is this real and does it touch us
  OnCall->>IC: Declare SEV2, page the IC
  IC->>Tech: Open private channel, assign technical lead and scribe
  Tech->>SBOM: Query component fmt-currency-lite, versions 3.4.2
  SBOM-->>Tech: 3 images, 2 pipelines, 1 cluster, 0 in payment services
  Tech->>Tech: Snapshot build agent disk and memory before touching it
  Tech->>IC: Proposed containment list, block version in feed, isolate agent, list every secret it held
  IC->>Tech: Approve, rotate all listed secrets in one coordinated window
  IC->>Legal: Brief, what data could be in scope
  Legal-->>IC: Start notification assessment, preserve all logs
  IC->>Comms: Holding statement for customer success, approved by legal
  Comms-->>IC: Single approved answer, no one else replies in writing
```

The first-hour checklist, in order:

1. **Declare early.** It's cheap to downgrade. It's expensive to discover on day 3 that you've been running a SEV1 as a curiosity.
2. **Appoint the IC, the technical lead and a scribe.** Open a private channel. Start the timeline document.
3. **Preserve before you change.** Snapshot disks, capture memory if you can, export logs, record running processes. Then isolate.
4. **Scope with data, not guesses.** SBOM search, sign-in logs, resource logs, registry push logs.
5. **Contain as a coordinated batch.** List every credential the compromised system could reach, then revoke them together, so the attacker can't use one you missed to regain access.
6. **Control the message.** One approved holding statement. Everyone else says "we're looking into it and will update you".
7. **Start the notification clock assessment.** Legal decides; engineering supplies facts.

> **Boundary check:** this skeleton assumes your tools are trustworthy. If the identity plane itself may be compromised, your single sign-on, chat and even the IC's laptop are suspect. That's what the out-of-band channel and tested break-glass accounts are for.

> **Mini-challenge:** The SBOM search for a bad package returns zero hits, but Defender has raised an alert on a build agent that ran an affected build. Declare an incident or close the ticket?

<details><summary>Answer</summary>

Declare. Zero SBOM hits means no shipped image contains the package. It says nothing about whether the package *ran* during a build, as a development dependency or an install script. The alert is evidence of execution, and month 7 was exactly a build-time attack. Scope the agent's credentials.

</details>

### Communication and notification: who must be told, and when

This is the part engineers most often get wrong, because it isn't engineering. You don't need to be a lawyer, but a principal architect must know **that** clocks exist and **who** decides. Think of an insurance policy that says "tell us promptly": miss the window and a perfectly genuine claim can be refused.

Duties depend on where you operate, what data was involved and what contracts you've signed. General examples, all of which need checking against current law and your own legal advice:

- **Personal data breaches under GDPR and UK GDPR.** The controller must notify the supervisory authority without undue delay and, where feasible, within **72 hours** of becoming aware, unless the breach is unlikely to result in a risk to people's rights and freedoms. High-risk breaches may also require telling the affected individuals.
- **Payment card data.** If cardholder data may be involved, the card brands' rules and your acquirer agreement typically require prompt notification to the acquirer and the brands, and may require a forensic investigation by an approved investigator. The timelines are set by the brands and contracts. Check them now, not during the incident.
- **Financial-sector and critical-infrastructure regimes.** Rules such as the EU's DORA (for financial entities) and NIS2 set staged reporting deadlines for significant incidents, some measured in hours. Whether they apply to VaultPay depends on its licences and where it operates.
- **Customer contracts.** Enterprise merchants' contracts often require notice of a security incident affecting their data within a fixed number of hours or days. These clauses are easy to forget and expensive to breach.
- **SOC 2** doesn't set a notification deadline, but auditors test that you follow your **own** documented incident and communication procedures.

```mermaid
flowchart TB
  START["Incident confirmed"] --> PD{"Personal data<br/>possibly affected?"}
  PD -->|"Yes"| RISK{"Likely risk to<br/>individuals?"}
  PD -->|"No"| CARD{"Cardholder data<br/>possibly affected?"}
  RISK -->|"Yes"| REG["Legal prepares regulator<br/>notice, 72 hour clock"]
  RISK -->|"No"| LOG["Record the decision<br/>and reasoning"]
  REG --> CARD
  LOG --> CARD
  CARD -->|"Yes"| ACQ["Notify acquirer and brands<br/>per contract, engage forensics"]
  CARD -->|"No"| CON{"Customer contract<br/>notice clause?"}
  ACQ --> CON
  CON -->|"Yes"| CUST["Customer notices<br/>approved by legal"]
  CON -->|"No"| SECTOR["Check sector rules<br/>and record outcome"]
  CUST --> SECTOR
```

Month 7 through that flowchart: personal data? Build artefacts only, no customer data, so no regulator notice, with the reasoning recorded. Cardholder data? No, recorded. Contract clauses? No merchant's data was affected, recorded. Sector rules? Legal checked them and recorded the outcome. Four lines, each with a name and a time, are the whole evidence.

> **Boundary check:** this section is orientation, not legal advice. Thresholds, deadlines and who counts as "aware" differ by country, licence and contract, and they change. Where VaultPay processes data on a merchant's behalf, its duty may be to tell the merchant, who then decides on the regulator.

> **Mini-challenge:** The customer success manager's written "no, we don't use that package" has already gone to a large merchant. What now?

<details><summary>Answer</summary>

Correct it, promptly, through the comms lead with legal's approval. A known-false written statement left standing does more damage than the correction, especially if that merchant's contract has a notice clause. Record the correction in the decision log, and make "only the comms lead replies in writing" part of the holding statement.

</details>

> **Auditor's view:** "Show me the decision record." Usha's favourite artefact after this incident is a one-page **notification decision log**: for each regime, was it considered, by whom, when, what was decided and why. Even when the answer is "no notification required", the documented reasoning is the evidence.

### Forensics basics: don't wipe the crime scene

You won't usually do deep forensics yourself; for a SEV1 you'll bring in a specialist firm, often through legal counsel so their work is privileged. But engineers are always first on the scene, and the first hour decides whether there's anything left to analyse.

The first police officer at a crime scene puts tape around it; they don't tidy up. Where the analogy breaks: digital evidence also disappears on its own, as memory clears and logs age out, so waiting is a kind of destruction too.

- **Order of volatility.** Collect the most short-lived evidence first: memory and running processes, then network connections, then disk, then logs, then backups. RFC 3227 (Guidelines for Evidence Collection and Archiving) is old but still the clearest statement of this.
- **Isolate, don't delete.** For an Azure VM, apply a network security group that blocks all traffic except your forensic workstation, take **disk snapshots**, and only then decide whether to rebuild. Deleting the VM, as happened on Wednesday, destroys the disk, the npm cache with the malicious tarball and the local agent logs.
- **Logs have retention limits.** Entra sign-in and audit logs are kept in the portal for a limited time depending on licence (check the current retention table). If they aren't already streaming to Log Analytics or Sentinel, export them **immediately**. The same goes for storage, Key Vault and ACR diagnostic logs.
- **Chain of custody.** Record who collected what, when, from where, with what tool, and the hash of each item. Store evidence in an **immutable** storage container with a legal hold.
- **Work on copies.** Analyse a copy of the snapshot from an isolated forensic subscription, never the original.

```mermaid
sequenceDiagram
  autonumber
  participant Tech as Technical lead
  participant ARM as Azure Resource Manager
  participant VM as Build VM
  participant Snap as Snapshot
  participant Ev as Evidence storage
  participant LA as Log Analytics
  Tech->>ARM: PUT NSG rule on the VM NIC, deny all except forensic subnet
  ARM-->>Tech: 200, VM isolated but still running
  Tech->>VM: Run command, capture process list, connections and npm cache listing
  VM-->>Tech: Output saved with timestamps and hashes
  Tech->>ARM: PUT /snapshots/build-vm-os-incident-0412 from the OS disk
  ARM-->>Tech: 201, snapshot created
  Tech->>LA: Export sign-in, audit, ACR and Key Vault logs for the window
  LA-->>Tech: Query results saved
  Tech->>Ev: Upload artefacts with SHA-256 hashes to an immutable container with legal hold
  Ev-->>Tech: 201, retained and write-protected
  Tech->>Tech: Record chain-of-custody entry for every item
```

> **War story:** At a previous company, a team "cleaned up" a compromised web server by restoring last night's backup over it within 20 minutes. They were proud of the speed. Three weeks later the attacker was back, through the same unpatched plugin, and nobody could tell how they'd first got in, what they'd taken or whether the backup itself was clean. Speed of restore is good. Speed of restore *before you know what happened* just resets the clock for the attacker.

> **Boundary check:** platform services such as App Service, Functions and Container Apps give you no disk to snapshot. Your evidence there is the logs you were already shipping. And snapshots and memory images contain secrets and personal data, so the evidence store needs tighter access than the systems it came from.

> **Mini-challenge:** VaultPay's new ephemeral runners are destroyed after every job. A malicious dependency ran in one last Tuesday. What evidence still exists?

<details><summary>Answer</summary>

Not the machine. What's left is what you exported: the pipeline job log (within its retention), Azure Firewall logs of the blocked outbound call, the internal feed's download record, Sentinel sign-in data, the SBOM and provenance of what was built, and the cached package itself in the feed. Ephemeral runners trade disk forensics for logging, so egress and feed logs are part of preparation.

</details>

### Post-incident review: fix the system, not the person

Within five working days of closing, VaultPay holds a **blameless post-incident review**. "Blameless" doesn't mean "nobody is accountable". Aviation is the model: pilots report near misses without fear, which is a big part of why flying is so safe. It means you assume people acted reasonably given what they knew, what the system allowed and the pressure they were under, and you ask why the system made the wrong action easy.

The platform engineer who deleted the build VM wasn't careless. The runbook said "rebuild compromised agents", nobody had written "snapshot first", and 43 people were asking for the bleeding to stop. The fix is the runbook, the training and an Azure resource lock on build agents during an incident, not a reprimand.

A useful review answers five questions:

1. **What happened?** A timeline built from the scribe's log and system logs, not memory.
2. **What went well?** (Sentinel had the sign-in logs. The rotation, once coordinated, was clean.)
3. **What made it worse?** (No SBOM, no IC, deleted evidence, uncontrolled comms.)
4. **Where did we get lucky?** This is the most important question. VaultPay got lucky that the attacker didn't push an image. Luck is a finding.
5. **What will we change?** Every action has **one owner**, a **date** and a **way to verify** it's done.

One action from VaultPay's review, written properly: "Add 'isolate and snapshot first' to the build-agent runbook. Owner: platform lead. Due: two weeks. Verified when: in the next quarterly drill, a participant follows the runbook and the snapshot exists."

> **Boundary check:** blameless covers honest mistakes made inside a system, not deliberate malice or repeated, wilful bypass of a control. Those go through HR, separately. For a SEV1, ask legal how the review should be worded and stored.

```mermaid
quadrantChart
  title Supply-chain controls, effort vs risk reduction at VaultPay
  x-axis Low effort --> High effort
  y-axis Low risk reduction --> High risk reduction
  quadrant-1 Plan and fund
  quadrant-2 Do this month
  quadrant-3 Nice to have
  quadrant-4 Question the value
  npm ci and lockfiles: [0.15, 0.7]
  Ignore install scripts: [0.2, 0.75]
  Workload identity federation: [0.35, 0.85]
  Push protection: [0.2, 0.65]
  SBOM per image: [0.4, 0.7]
  Sign and verify images: [0.6, 0.8]
  SLSA Build L3: [0.85, 0.75]
  Egress allow list for builds: [0.5, 0.7]
  Manual review of every package: [0.95, 0.35]
  Vendor every dependency: [0.8, 0.4]
```

## Boundaries, trade-offs and traps

### When to use it

- **Everything in this chapter applies to every team that ships software.** The question is how far up the ladder to go, and that depends on the trust boundary and what's behind it.
- **Payment services, identity services and anything in PCI scope** get the full set: SLSA Build L3 target, signed images enforced at admission, age-gated dependencies, a dedicated build pool and quarterly incident exercises. A compliance trigger (PCI DSS, SOC 2, a customer contract asking for SBOMs) usually decides the timing.
- **Public-facing frontends** (the Angular SPA and the React admin tools) get strict dependency controls, because their npm trees are the biggest attack surface and because browser code runs in your customers' sessions. The frontend side, including Subresource Integrity and CSP, is in the React track's [supply-chain section](#react-security/h-supply-chain-node-modules-is-part-of-your-page).
- **Anything that runs untrusted input through powerful tools**, such as AI agents in CI, needs its own supply-chain and incident playbooks. The Agentic SDLC track covers [agent incident response](#agentic-security/h-incident-response-for-an-agent-that-misbehaved).

### When NOT to use it (or not yet)

- **Don't start with SLSA L3 if you have no SBOM and long-lived pipeline secrets.** Fix the basics first. A hardened build platform with a client secret in a variable is a bank vault with the door propped open.
- **Don't vendor every dependency** (copy the source into your repo) as a supply-chain control unless you have a team to maintain it. You'll stop getting security fixes, and you've moved the trust problem rather than solved it.
- **Don't mandate manual review of every package update.** At 1,400 npm packages, it becomes rubber-stamping within a week. Review *new* packages and *new* publishers; automate the rest with age gates and checks.
- **Don't build a custom signing PKI** if keyless Sigstore signing tied to your CI identity meets your needs. VaultPay chose Notation with Key Vault because the CISO wanted keys inside VaultPay's boundary for PCI reasons. A small startup with no such requirement would be fine with keyless.
- **Don't run your incident process from a 40-page document.** A one-page checklist that people have practised beats a manual nobody has opened.

### Hard boundaries and security traps

- **A signature proves who signed, not that the content is safe.** If the pipeline is compromised, it signs malware. The 2020 SolarWinds compromise is the classic example: malicious code inserted during the build shipped inside properly signed updates. Signing plus provenance plus build isolation plus source review together make the claim meaningful.
- **An SBOM generated from the manifest instead of the resolved graph lies.** `package.json` lists what you asked for. The lockfile and the built image contain what you got. Generate from the lockfile or, better, from the image.
- **Lockfiles can be poisoned too.** A pull request that changes `package-lock.json` to point at a different tarball URL or integrity hash is a supply-chain attack hiding in a file nobody reads. Use a lockfile linter that checks allowed registries and hosts, and summarise lockfile diffs in PRs.
- **Dependency confusion.** If your private packages use names that don't exist on the public registry, an attacker can publish a public package with that name and a higher version. Use **scoped** names (`@vaultpay/…`), configure the scope to resolve only from your internal feed, and claim your scope on the public registry.
- **Bots with write access are part of the supply chain.** A Dependabot or Renovate configuration that auto-merges is a path from "a stranger published a package" to "it's in main" with no human in between.
- **Secret scanning doesn't cover everything.** It sees code and some other GitHub content. It doesn't see pipeline variables, container image layers, wiki pages or chat. VaultPay scans images for secrets in the build too.
- **Rotating before scoping tips off the attacker.** If they see one credential die, they'll use the others faster. Scope, list, then rotate as one batch. The exception: if you see active data theft *right now*, stop the bleeding first.
- **Broad RBAC on the pipeline identity** turns a build compromise into a subscription compromise. The tooling service principal had Contributor on a whole subscription. Scope pipeline identities to the resource groups they deploy to, and give them `AcrPush`, not `Owner`.
- **Incident channels can leak.** Public channels, screenshots in chat, ticket systems open to contractors. Assume the attacker reads anything not explicitly restricted.

### How to choose: one rule

> **Control the inputs, seal the outputs, practise the response.** Pin and age-gate what comes in, build it where install scripts can't reach your keys, label and sign what comes out, refuse anything unsigned at the door, and rehearse the incident before you need it. If you can only do one thing this month, take secrets out of your builds with workload identity federation: it turns the worst supply-chain day into a much smaller one.

> **Mini-challenge:** Brijesh offers budget for one control this month: SBOMs, image signing or workload identity federation for pipelines. Which do you pick, and what do you say about the other two?

<details><summary>Answer</summary>

Federation. It removes the thing month 7's attacker actually took, so the next malicious install script finds nothing worth stealing. SBOMs make the *next* scoping fast and signing stops forged images; both are next quarter, in that order, because signing without isolated signing identities gives false comfort.

</details>

## Templates, policies and threat models

Copy these, then fill them in for your own estate. Each is filled in for VaultPay.

### Template 1: Secure SDLC gate policy

| Gate | Stage | Tool | Blocks? | Owner | Exception route |
|---|---|---|---|---|---|
| Threat model | Design review for any new external endpoint, payment flow or data store | STRIDE template from [Chapter 6](#sec-threat-modeling) | Yes, no design approval without it | Feature lead with security champion | CISO sign-off with an expiry |
| Push protection | `git push` | GitHub secret scanning or Advanced Security for Azure DevOps | Yes | Developer | Bypass with reason, alert to security |
| SAST | Pull request | CodeQL default plus VaultPay custom queries | New high or critical in changed code | Service team | Dismiss with reason, reviewed weekly |
| SCA | Pull request and nightly | Dependency review, Dependabot alerts | Critical or high in a direct dependency with a fix | Service team | 14-day waiver, risk register entry |
| IaC scan | Pull request on infra repos | Microsoft Security DevOps with Checkov rules | Public data store, admin user enabled, TLS below 1.2 | Platform team | Policy exemption with expiry |
| SBOM | Build | `sbom-tool` (.NET), CycloneDX (npm) | Yes, no SBOM means no push | Platform team | None |
| Sign and provenance | Build, separate job | Notation with Key Vault, build provenance attestation | Yes | Platform team | None |
| Admission verify | Deploy | Signature verification at AKS admission | Yes in prod, audit in dev | Platform team | Break-glass namespace, logged |
| Image scan | Registry, continuous | Defender for Containers | Critical with a fix blocks promotion | Service team | 7-day waiver |
| DAST | Staging nightly | OWASP ZAP baseline, authenticated as two test merchants | Report only, triaged weekly | Security team | Not applicable |

### Template 2: STRIDE threat model for the build pipeline

This is the pipeline itself as the system under analysis, using the method from [Chapter 6](#sec-threat-modeling).

| STRIDE | Threat to VaultPay's pipeline | Existing control (month 7) | New control | Residual risk |
|---|---|---|---|---|
| **Spoofing** | Attacker pushes an image to ACR using stolen credentials and it looks like ours | None, admin user enabled | Admin user disabled, pipeline identity via federation, signatures verified at admission | Low |
| **Tampering** | Malicious dependency version modifies build output | None | Lockfile with integrity hashes, `npm ci`, age gate, ignore scripts | Medium (a malicious version can still pass an age gate) |
| **Tampering** | Lockfile changed in a PR to point at a different tarball | Code review, rarely of lockfiles | Lockfile lint for allowed hosts, bot summary in PR | Low |
| **Repudiation** | "Who deployed this image?" can't be answered | Partial pipeline logs | Provenance attestation per image, deploy by digest, logs to Sentinel | Low |
| **Information disclosure** | Install script reads secrets from the build environment | None | No secrets in restore and test jobs, federation, egress allow list | Low |
| **Denial of service** | A yanked or deleted package breaks every build | None | Internal feed caches every version used | Low |
| **Elevation of privilege** | Pipeline identity with Contributor used to take over the subscription | None | Identities scoped per resource group and per environment, `AcrPush` only for the push job | Low |

### Template 3: Dependency policy (one page)

```text
VaultPay dependency policy, version 1.2
Owner: Platform team. Review: every 6 months.

1. Sources
   - All builds resolve packages only from the
     internal Azure Artifacts feeds.
   - Private packages use the @vaultpay scope (npm)
     or VaultPay.* prefix (NuGet), and those names
     resolve only from the internal feed.
2. Lockfiles
   - npm: package-lock.json committed, CI uses npm ci.
   - .NET: packages.lock.json committed, CI uses
     dotnet restore --locked-mode.
3. Install scripts
   - .npmrc sets ignore-scripts=true. Allow-listed
     packages run their build step explicitly.
4. Age gate
   - Bots do not propose versions younger than 3 days
     (7 days for packages in payment services).
5. New packages
   - A new direct dependency needs a short
     justification in the PR: maintainer activity,
     download trend, licence, install scripts, and
     whether we could avoid it.
6. Updates
   - Security patches: auto-merge allowed when all
     checks pass and no new transitive packages.
   - Routine updates: grouped weekly, human-approved.
   - Majors and CI actions: never auto-merged.
     Actions pinned to full commit SHA.
7. Removal
   - Unused dependencies are removed quarterly
     (a fewer-packages target per repo).
```

### Template 4: Incident severity and response matrix

| | SEV1 | SEV2 | SEV3 | SEV4 |
|---|---|---|---|---|
| **IC appointed within** | 15 min | 1 hour | Next business day | Not needed |
| **Hours** | 24x7 | 24x7 until contained | Business hours | Business hours |
| **Exec informed** | Immediately | Same day | Weekly summary | No |
| **Legal and privacy** | Immediately, outside counsel on standby | Same day | If personal data is possible | No |
| **Status updates** | Every 30 min internally | Every 2 hours | Daily | Not applicable |
| **Channel** | Out-of-band if identity plane may be compromised | Private invite-only | Ticket plus private channel | Ticket |
| **Review** | Full review within 5 days, board summary | Full review within 5 days | Light review | Weekly batch |

### Template 5: First-hour runbook for a compromised dependency

```text
Trigger: advisory for a package we might use,
or an alert on a build agent

[ ] 0-15 min  On-call triages. Query the SBOM index
              for the package and versions.
[ ] 15 min    If any hit, or any build agent alert:
              declare SEV2 or higher. Page the IC.
[ ] 20 min    IC opens a private channel, names
              technical lead and scribe.
[ ] 25 min    Block the bad versions in the internal
              feed (upstream filter).
[ ] 30 min    Pause pipelines that consumed the bad
              versions. Do NOT delete agents.
[ ] 30 min    For each affected agent: isolate with
              an NSG, snapshot disks, capture the
              process list.
[ ] 45 min    List every credential the affected
              jobs could reach (variables, service
              connections, mapped tokens, files on
              disk). Owner per credential.
[ ] 50 min    Export sign-in, audit, ACR, Key Vault
              and storage logs for the window.
[ ] 60 min    IC approves a coordinated rotation of
              every listed credential.
[ ] 60 min    Legal briefed. Comms lead issues one
              approved holding statement.
[ ] Then      Hunt: any use of those credentials
              from unknown IPs? Any registry pushes
              or feed publishes not from a known
              pipeline run? Any unsigned images?
[ ] Then      Rebuild affected images from
              known-good lockfiles. Redeploy by
              digest.
```

### Template 6: Post-incident review

```markdown
# Post-incident review: <incident id and short name>

Severity: SEV<n> (initial) -> SEV<n> (final)
Incident commander: <name>    Scribe: <name>    Date of review: <date>

## Summary (5 lines, plain English, no jargon)

## Impact
- Customers / data / money / systems affected:
- Duration (detection to containment, containment to recovery):

## Timeline (from the scribe's log and system logs, UTC)

## What went well

## What made it worse

## Where we got lucky

## Contributing factors (systems, not people)

## Actions
| # | Action | Owner | Due | How we verify |
|---|--------|-------|-----|---------------|

## Notification decisions (regime, considered by, decision, reasoning)
```

## Microsoft Entra and Azure implementation

Everything below is the shape VaultPay uses. Product features in this area change quickly: **property names and task inputs marked "shape only" need checking against the current docs.**

### 1. A federated identity for the pipeline (no client secret)

The push-and-sign job authenticates with workload identity federation. The restore-and-test job has no Azure identity at all.

```bash
# A user-assigned managed identity for the push-and-sign job only
az identity create \
  --name id-pipeline-payments-sign \
  --resource-group rg-platform-build \
  --location uksouth

# Trust GitHub's OIDC tokens, but only from the main branch's "sign" environment
az identity federated-credential create \
  --name gh-payments-api-sign \
  --identity-name id-pipeline-payments-sign \
  --resource-group rg-platform-build \
  --issuer https://token.actions.githubusercontent.com \
  --subject repo:vaultpay/payments-api:environment:sign \
  --audiences api://AzureADTokenExchange

# Least privilege: push to one registry, sign with one key
PRINCIPAL_ID=$(az identity show -n id-pipeline-payments-sign -g rg-platform-build --query principalId -o tsv)

az role assignment create --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role "AcrPush" \
  --scope "$(az acr show -n vaultpayprod --query id -o tsv)"

az role assignment create --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role "Key Vault Crypto User" \
  --scope "$(az keyvault show -n kv-vaultpay-signing --query id -o tsv)/keys/notation-signing"

# The Notation plugin also reads the signing certificate (and its chain),
# so it needs certificate read on that one certificate. Check the current
# Notation docs for the exact roles your setup needs.
az role assignment create --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role "Key Vault Certificate User" \
  --scope "$(az keyvault show -n kv-vaultpay-signing --query id -o tsv)/certificates/notation-signing"
```

> **Watch out!** The `subject` claim is the whole security boundary of a federated credential. `repo:vaultpay/payments-api:environment:sign` trusts only jobs that run in the protected `sign` environment of that repo. A subject like `repo:vaultpay/payments-api:pull_request` would trust jobs triggered by pull requests, including from forks in some configurations. Match the narrowest subject you can, and protect the environment with required reviewers.

**Edge cases and exceptions:**

- **Subjects match exactly.** Rename the repository or the environment and sign-in fails with an error saying no matching federated identity record was found. Update the credential in the same change. (Wildcard matching for GitHub subjects exists as a preview; check its status.)
- **Federation moves trust; it doesn't remove it.** Whoever can run a job in the `sign` environment can now act as the identity, so environment protection rules are part of your identity security.

### 2. The GitHub Actions workflow, split into isolated jobs

```yaml
name: payments-api build
on:
  push:
    branches: [main]

permissions:
  contents: read        # default for every job; jobs ask for more explicitly

jobs:
  test:
    runs-on: ubuntu-latest          # ephemeral, no Azure identity
    steps:
      - uses: actions/checkout@<full-commit-sha>        # pinned to a SHA, not a tag
      - uses: actions/setup-dotnet@<full-commit-sha>
        with: { dotnet-version: '10.0.x' }
      - run: dotnet restore --locked-mode
      - run: dotnet test --no-restore

  build:
    needs: test
    runs-on: ubuntu-latest
    outputs:
      digest: ${{ steps.push.outputs.digest }}
    steps:
      - uses: actions/checkout@<full-commit-sha>
      - run: docker build -t payments-api:${{ github.sha }} .
      - name: Generate SBOM from the built image (shape only)
        run: syft payments-api:${{ github.sha }} -o spdx-json > sbom.spdx.json
      - uses: actions/upload-artifact@<full-commit-sha>
        with: { name: sbom, path: sbom.spdx.json }
      # image saved as an artefact for the next job (omitted for brevity)

  push-and-sign:
    needs: build
    runs-on: vaultpay-private-linux    # hosted runner with private networking: ACR and Key Vault have no public access
    environment: sign                # protected environment, required reviewers
    permissions:
      id-token: write                # needed for the OIDC token, only in this job
      contents: read
      attestations: write
    steps:
      - uses: azure/login@<full-commit-sha>
        with:
          client-id: ${{ vars.SIGN_IDENTITY_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: az acr login -n vaultpayprod
      - id: push
        run: |
          docker push vaultpayprod.azurecr.io/payments-api:${{ github.sha }}
          echo "digest=$(docker inspect --format='{{index .RepoDigests 0}}' vaultpayprod.azurecr.io/payments-api:${{ github.sha }} | cut -d@ -f2)" >> "$GITHUB_OUTPUT"
      - name: Sign with Notation and the Key Vault plugin (shape only, check the docs)
        run: |
          notation sign \
            --plugin azure-kv \
            --id "https://kv-vaultpay-signing.vault.azure.net/keys/notation-signing/<version>" \
            vaultpayprod.azurecr.io/payments-api@${{ steps.push.outputs.digest }}
      - name: Attach the SBOM as a referrer (shape only)
        run: |
          oras attach vaultpayprod.azurecr.io/payments-api@${{ steps.push.outputs.digest }} \
            --artifact-type application/spdx+json sbom.spdx.json
      - uses: actions/attest-build-provenance@<full-commit-sha>
        with:
          subject-name: vaultpayprod.azurecr.io/payments-api
          subject-digest: ${{ steps.push.outputs.digest }}
          push-to-registry: true
```

The `<full-commit-sha>` placeholders are deliberate: look up the current commit for each action and pin it. Renovate and Dependabot can keep SHA pins updated for you. The push-and-sign job runs on a runner with private networking, because the registry in section 5 has public access disabled and a public runner couldn't reach it. The runner label is VaultPay's own; check the current docs for how your platform provides privately networked hosted runners.

### 3. npm and NuGet configuration

`.npmrc` in every frontend repo:

```ini
registry=https://pkgs.dev.azure.com/vaultpay/_packaging/npm-internal/npm/registry/
@vaultpay:registry=https://pkgs.dev.azure.com/vaultpay/_packaging/npm-internal/npm/registry/
ignore-scripts=true
audit-level=high
```

One side effect: with `ignore-scripts=true`, `npm run build` still runs the `build` script you named, but its `prebuild` and `postbuild` hooks are skipped. If a project relies on them, call them explicitly.

`Directory.Build.props` for the .NET services:

```xml
<Project>
  <PropertyGroup>
    <RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>
    <!-- CI runs: dotnet restore --locked-mode -->
    <NuGetAudit>true</NuGetAudit>
    <NuGetAuditMode>all</NuGetAuditMode>
    <NuGetAuditLevel>moderate</NuGetAuditLevel>
  </PropertyGroup>
</Project>
```

`nuget.config` with package source mapping, so `VaultPay.*` can only come from the internal feed (this is the NuGet defence against dependency confusion):

```xml
<configuration>
  <packageSources>
    <clear />
    <add key="internal" value="https://pkgs.dev.azure.com/vaultpay/_packaging/nuget-internal/nuget/v3/index.json" />
  </packageSources>
  <packageSourceMapping>
    <packageSource key="internal">
      <package pattern="VaultPay.*" />
      <package pattern="*" />
    </packageSource>
  </packageSourceMapping>
</configuration>
```

### 4. Renovate and Dependabot with age gates

`renovate.json`:

```json
{
  "extends": ["config:recommended", "helpers:pinGitHubActionDigests"],
  "minimumReleaseAge": "3 days",
  "packageRules": [
    {
      "matchFileNames": ["services/payments-*/**"],
      "minimumReleaseAge": "7 days"
    },
    {
      "matchUpdateTypes": ["patch"],
      "matchCurrentVersion": "!/^0/",
      "automerge": true,
      "automergeType": "pr",
      "prCreation": "not-pending"
    },
    {
      "matchUpdateTypes": ["major"],
      "automerge": false,
      "labels": ["needs-owner-review"]
    }
  ],
  "lockFileMaintenance": { "enabled": true, "schedule": ["before 6am on monday"] }
}
```

For repos on Dependabot, a grouped weekly configuration. Dependabot has added a `cooldown` option for delaying new versions; its exact name and fields may change, so treat that block as shape only.

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule: { interval: "weekly" }
    groups:
      routine:
        update-types: ["minor", "patch"]
    cooldown:                 # shape only, check the current docs
      default-days: 3
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule: { interval: "weekly" }
```

### 5. Azure Container Registry, locked down (Bicep)

```bicep
param location string = resourceGroup().location

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: 'vaultpayprod'
  location: location
  sku: { name: 'Premium' }                    // needed for private endpoints and some policies
  properties: {
    adminUserEnabled: false                   // finding 6: no shared admin credentials
    publicNetworkAccess: 'Disabled'           // reach it through a private endpoint only
    anonymousPullEnabled: false
    networkRuleBypassOptions: 'AzureServices'
    policies: {
      exportPolicy: { status: 'disabled' }    // shape only, check the docs: blocks export of images
      retentionPolicy: { days: 30, status: 'enabled' }
    }
  }
}

// AKS pulls with its kubelet identity, never with a password
param kubeletPrincipalId string
resource acrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, kubeletPrincipalId, 'AcrPull')
  scope: acr
  properties: {
    principalId: kubeletPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '7f951dda-4ed3-4680-a7ca-43fe172d538d') // AcrPull
  }
}
```

Pair this with Azure Policy at the management group: deny container registries with the admin user enabled, and restrict AKS clusters to images from `vaultpayprod.azurecr.io` using the built-in "Kubernetes cluster containers should only use allowed images" policy. The policy mechanics are in the Azure Infrastructure track's [governance chapter](#az-governance-policy/h-anatomy-of-a-policy-definition).

### 6. Verifying a signature by hand

During an incident, you want to answer "is this image ours?" in one command:

```bash
# List what's attached to a digest (signatures, SBOMs, attestations)
oras discover vaultpayprod.azurecr.io/payments-api@sha256:3f1c... -o tree

# Verify the Notation signature against VaultPay's trust policy (shape only)
notation verify vaultpayprod.azurecr.io/payments-api@sha256:3f1c...

# Verify GitHub build provenance for the same digest
gh attestation verify oci://vaultpayprod.azurecr.io/payments-api@sha256:3f1c... --owner vaultpay
```

### 7. Hunting with KQL in Microsoft Sentinel

Was the stolen service principal used from anywhere unusual? This is the query that found Monday 16:05. Table and column names are as commonly documented; check them in your workspace. Two traps: service principal sign-ins only reach the workspace if that log category is switched on in Entra's diagnostic settings, and managed identity sign-ins land in a separate table (`AADManagedIdentitySignInLogs`), so a hunt over one table misses the other.

```kusto
AADServicePrincipalSignInLogs
| where TimeGenerated > ago(14d)
| where ServicePrincipalName == "sp-tooling-legacy"
| summarize Attempts = count(), FirstSeen = min(TimeGenerated), LastSeen = max(TimeGenerated)
    by IPAddress, Location, ResultType
| order by FirstSeen asc
```

Were any images pushed to ACR outside a known pipeline identity?

```kusto
// shape only: check column names in your workspace
ContainerRegistryRepositoryEvents
| where TimeGenerated > ago(14d)
| where OperationName == "Push"
| where Identity !in ("id-pipeline-payments-sign", "id-pipeline-web-sign")
| project TimeGenerated, Repository, Tag, Digest = ArtifactDigest, Identity, CallerIpAddress
```

### 8. Incident-ready .NET: audit events you can actually use

Forensics depends on logs you wrote *before* the incident. Every VaultPay service emits structured security events with the caller's identity, the tenant, the object and a correlation ID, so an investigator can follow a request across services.

```csharp
using System.Diagnostics;
using System.Security.Claims;

public static class SecurityAudit
{
    // One event shape for every security-relevant action. No secrets, no card data, no tokens.
    public static void Record(ILogger logger, HttpContext ctx, string action, string objectType, string objectId, bool allowed)
    {
        var user = ctx.User;
        logger.LogInformation(
            "SecurityEvent {Action} {ObjectType} {ObjectId} allowed={Allowed} oid={Oid} tid={Tid} azp={Azp} ip={Ip} trace={TraceId}",
            action, objectType, objectId, allowed,
            user.FindFirstValue("oid"),
            user.FindFirstValue("tid"),
            user.FindFirstValue("azp"),          // which client app called us
            ctx.Connection.RemoteIpAddress?.ToString(),
            Activity.Current?.TraceId.ToString());
    }
}

// Usage inside the invoices endpoint from Chapter 7
// SecurityAudit.Record(logger, HttpContext, "invoice.read", "invoice", id, allowed: canRead);
```

And when the IR runbook says "rotate", the service reads the new secret version without a redeploy, using the managed identity rather than any stored credential:

```csharp
using Azure.Identity;
using Azure.Security.KeyVault.Secrets;

// In production, be explicit: user-assigned managed identity, no fallback chain.
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));

var secrets = new SecretClient(new Uri("https://kv-vaultpay-payments.vault.azure.net/"), credential);

// Read the latest version on a short cache, so a rotation takes effect within minutes.
KeyVaultSecret current = await secrets.GetSecretAsync("partner-webhook-signing");
```

The `ManagedIdentityId` factory shown is the newer `Azure.Identity` shape; older versions take the client ID as a string parameter. Check the version you're on.

### Security checklist

**Source and secrets**

- [ ] Push protection on for every repository; bypasses alert the security team
- [ ] History scanned once, and every found secret rotated (not just deleted)
- [ ] Branch protection and required reviews on main for every production repo
- [ ] CODEOWNERS covers pipeline files, lockfiles and infrastructure code

**Dependencies**

- [ ] Lockfiles committed; CI uses `npm ci` and `dotnet restore --locked-mode`
- [ ] `ignore-scripts=true` by default, with an allow list
- [ ] All packages resolve through the internal feed; private names scoped and source-mapped
- [ ] Age gate of 3 to 7 days on bot updates; no auto-merge of majors, new packages or CI actions
- [ ] Third-party CI actions and tasks pinned to full commit SHAs

**Build**

- [ ] Ephemeral runners; no long-lived self-hosted agents shared across teams
- [ ] Workload identity federation; zero client secrets in pipelines
- [ ] Restore and test jobs have no cloud identity; signing in a separate job
- [ ] Build egress restricted to package feeds, registry and identity endpoints

**Artefacts and deploy**

- [ ] SBOM generated from the built image for every release and stored as a referrer
- [ ] Every image signed; provenance attested; SLSA Build L2 everywhere, L3 for payments
- [ ] Deploy by digest; admission verifies signatures (audit first, then deny)
- [ ] ACR admin user disabled, public access disabled, AKS restricted to the internal registry

**Detection and response**

- [ ] Defender for Cloud alerts routed to an on-call rota, not a mailbox
- [ ] Entra, ACR, Key Vault and storage logs in Sentinel with retention that covers your investigation window
- [ ] An SBOM search that answers "where is package X version Y running?" in minutes
- [ ] IC rota trained; severity matrix, first-hour runbook and notification decision log published
- [ ] Incident exercise every quarter, including one where the identity plane is assumed compromised
- [ ] Post-incident reviews within 5 days, actions owned and verified

## War stories

> **War story: the worm in the registry.** In 2025 the npm ecosystem saw self-propagating malware: compromised maintainer accounts published poisoned versions whose install scripts harvested tokens from developer machines and CI, then used any stolen npm publish tokens to publish poisoned versions of *other* packages. Teams that ran `npm install` with floating ranges and publish tokens in CI were both victims and, briefly, distributors. The teams that came through quietly had three things in common: `npm ci` from lockfiles, no install scripts by default, and no long-lived publish tokens in CI (they used short-lived, provenance-backed publishing instead). Check the public post-mortems for the specifics; the lesson doesn't depend on them.

> **War story: the signed image that wasn't ours.** A payments company (not VaultPay) proudly enforced signature verification at admission. During an exercise, the red team got code execution in a build job through a malicious test fixture and simply called the signing step themselves, because the signing key was available to every step of the same job. The admission controller happily admitted the red team's image: it had a perfectly valid signature. The fix was structural, not cryptographic: a separate signing job with its own identity, triggered only after tests passed, with provenance that recorded which source commit it built. "Signed" had meant "built somewhere near our keys".

> **War story: the 3 a.m. rotation that locked out the responders.** During a credential-theft incident, an engineer revoked all sessions for every admin in the tenant to "kick the attacker out". It worked. It also kicked out every responder, and the only accounts that could get back in were the two break-glass accounts whose FIDO2 keys were in a safe in an office nobody could reach until morning. Containment is a plan, not a reflex: decide who stays signed in, test break-glass access quarterly, and keep the emergency procedure where responders can reach it. Break-glass design is covered in the [Tier 3 interview bank](#sec-interview-tier3).

## Interview corner

**Q1. What's the difference between SCA and an SBOM, and why do you need both?**

SCA (software composition analysis) is a *scanner*: it compares your dependencies against vulnerability databases and tells you which ones have known CVEs, usually on each PR and nightly. An SBOM is an *inventory*: a signed, versioned list of every component in a specific artefact, stored with that artefact. You need both because they answer different questions at different times. SCA answers "is what I'm about to ship known to be vulnerable?". The SBOM answers, months later, "a new advisory just landed: which of the 31 images running in production contain this component, and where?" without rebuilding or re-scanning anything. A strong answer adds that SCA can't catch a brand-new malicious version with no advisory, which is where lockfiles, age gates and install-script control come in.

**Q2. You enforce image signing at admission. An attacker compromises a build step. Are you safe?**

Not necessarily. Signing proves *who* signed, not *what* was signed is safe. If the compromised step can reach the signing identity, it can sign its own payload, and admission will accept it. You need the signing identity isolated from build steps (a separate job with its own federated identity and narrowly scoped Key Vault permissions), provenance that records the source commit and build platform (SLSA Build L2 or L3), and admission that checks provenance as well as signature. Then the attacker needs a malicious commit that passes review, which is a different and harder attack.

**Q3. Walk me through the first hour of a security incident.**

Declare early and appoint an incident commander, a technical lead and a scribe, in a private channel. Preserve before changing: snapshot, capture volatile data, export logs. Scope with data (SBOM, sign-in logs, resource logs) and list every credential the compromised system could reach. Contain as a coordinated batch, so the attacker can't pivot to a credential you missed. Brief legal early, because notification clocks (such as the 72 hours for GDPR personal-data breaches) may already be running. Issue one approved holding statement and stop everyone else from replying in writing. What interviewers listen for: you don't start by deleting the compromised machine, you don't rotate one secret at a time, and you know who decides on notification.

**Q4. A developer says "pinning versions means we never get security fixes". How do you respond?**

They're half right: pinning without automated updates is how you end up running a four-year-old library with ten known CVEs. The answer is **pin plus automated, gated updates**. Lockfiles make builds reproducible and stop surprise upgrades. Dependabot or Renovate propose updates continuously. An age gate of a few days skips most malicious releases, which tend to be caught quickly. Security patches with green builds can auto-merge; majors and new packages get human review. You get both stability and freshness, and every change is a reviewable diff.

**Q5. How do you run a blameless post-incident review without letting people off the hook?**

Blameless means you treat human actions as reasonable given the information, tools and pressure at the time, and you ask why the system made the harmful action easy. It doesn't mean no accountability: accountability moves to the **actions**, each with one owner, a date and a verification. VaultPay's engineer who deleted the build VM followed a runbook that said "rebuild compromised agents". The finding is the runbook, and the actions are "add snapshot-first to the runbook", "train the IC rota" and "lock build agents during incidents". Ask "where did we get lucky?" explicitly, because luck hides the next incident.

## Check your understanding

1. **Why didn't SCA catch `fmt-currency-lite 3.4.2` on Monday?**

<details><summary>Answer</summary>

SCA matches dependencies against known advisories, and the advisory didn't exist until Tuesday. Brand-new malicious versions need lockfiles, an age gate, no install scripts and build isolation.

</details>

2. **What happens if a signed image is referenced by tag, and the tag is later moved to an unsigned image?**

<details><summary>Answer</summary>

New pods are refused at admission, but a container restart that re-pulls the tag can run the unsigned image without any admission check. Deploy by digest.

</details>

3. **For a small startup with no PCI scope: keyless Sigstore signing or Notation with a Key Vault certificate?**

<details><summary>Answer</summary>

Keyless, tied to the CI identity, usually suffices and avoids running a PKI.

</details>

4. **A build agent shows signs of compromise. Name the first thing you do to the machine.**

<details><summary>Answer</summary>

Isolate it with a network rule and snapshot it. Don't delete or rebuild it until the evidence is preserved and scoping is done.

</details>

5. **Why rotate every credential the agent could reach in one batch rather than one at a time?**

<details><summary>Answer</summary>

Rotating one tells a watching attacker you've noticed, and they switch to a credential you haven't listed yet. List everything first, then rotate together, unless data is actively leaving.

</details>

6. **What does SLSA Build L3 add over L2?**

<details><summary>Answer</summary>

Builds isolated from each other, and signing material out of reach of the build steps, so a compromised step can't forge provenance. Neither level vouches for the dependencies the build consumed.

</details>

## Key takeaways

- **Most of your production code is someone else's.** Treat dependencies, base images and CI actions as part of your attack surface, with owners and controls.
- **SCA finds known vulnerabilities; it can't find tomorrow's malicious release.** For that you need lockfiles, `npm ci`, no install scripts by default, an internal feed and an age gate.
- **Get secrets out of builds.** Workload identity federation and job isolation turn a malicious `postinstall` from a subscription compromise into a non-event.
- **Label, seal and record every artefact:** SBOM from the built image, a signature from an isolated signing identity, provenance from the build platform. Deploy by digest and refuse anything unsigned.
- **SLSA levels describe how far you can trust a build.** Hosted, ephemeral builds with platform-signed provenance (L2) are a realistic target for everyone; L3 for payment services.
- **Incident response is a team sport with fixed positions.** An incident commander, a technical lead, a scribe, a comms lead and legal, with one private channel and one approved message.
- **Preserve, scope, then contain as a batch.** Don't delete the crime scene, and don't rotate credentials one at a time while the attacker watches.
- **Notification clocks are real.** Know which regimes may apply, who decides and where the decision log lives before you need it.
- **Review blamelessly, act accountably,** and always ask where you got lucky.

> 🔗 **Frontend implementation:** For browser-side supply-chain defences (Subresource Integrity, CSP, and what the React2Shell advisory taught about server-side frontend frameworks), see the React track's [React2Shell section](#react-security/h-react2shell-what-the-advisory-taught) and [supply-chain checks in CI](#react-security/h-9-supply-chain-checks-in-ci).

> 🔗 **Deep dive:** For agents in your pipeline (prompt injection through issues, MCP server supply chain and agent incident response), see the Agentic SDLC track's [agent security chapter](#agentic-security). For the incident playbook in a microservices context, see the Services track's [incident response playbook](#services-security/h-first-stop-the-bleeding-the-incident-response-playbook). For governance and evidence for auditors, see Enterprise Architecture's [continuous compliance](#ea-governance/h-continuous-compliance-and-evidence).

## Sources

- SLSA specification v1.0, Build track and levels: https://slsa.dev/spec/v1.0/levels
- SPDX specification and ISO/IEC 5962:2021: https://spdx.dev/ and https://www.iso.org/standard/81870.html
- CycloneDX specification (ECMA-424): https://cyclonedx.org/specification/overview/
- Sigstore documentation (cosign, Fulcio, Rekor): https://docs.sigstore.dev/
- Notary Project and Notation: https://notaryproject.dev/
- Microsoft Learn, sign container images with Notation and Azure Key Vault: https://learn.microsoft.com/azure/container-registry/container-registry-tutorial-sign-build-push
- Microsoft Learn, Azure Container Registry best practices and authentication: https://learn.microsoft.com/azure/container-registry/container-registry-best-practices
- Microsoft Learn, Defender for Cloud DevOps security overview: https://learn.microsoft.com/azure/defender-for-cloud/defender-for-devops-introduction
- Microsoft Learn, GitHub Advanced Security for Azure DevOps: https://learn.microsoft.com/azure/devops/repos/security/configure-github-advanced-security-features
- GitHub Docs, secret scanning and push protection: https://docs.github.com/code-security/secret-scanning
- GitHub Docs, Dependabot configuration options: https://docs.github.com/code-security/dependabot/working-with-dependabot/dependabot-options-reference
- GitHub Docs, artifact attestations and build provenance: https://docs.github.com/actions/security-for-github-actions/using-artifact-attestations
- Renovate documentation, minimumReleaseAge: https://docs.renovatebot.com/configuration-options/#minimumreleaseage
- npm Docs, `npm ci` and `ignore-scripts`: https://docs.npmjs.com/cli/commands/npm-ci
- Microsoft Learn, NuGet lock files and package source mapping: https://learn.microsoft.com/nuget/consume-packages/package-source-mapping
- Microsoft Learn, workload identity federation: https://learn.microsoft.com/entra/workload-id/workload-identity-federation
- OWASP Top 10:2025, A03 Software Supply Chain Failures: https://top10.owasp.org/2025/0x00_2025-Introduction
- OWASP Software Component Verification Standard and CycloneDX: https://owasp.org/www-project-software-component-verification-standard/
- NIST SP 800-61 Rev. 3, Incident Response Recommendations and Considerations for Cybersecurity Risk Management: https://csrc.nist.gov/pubs/sp/800/61/r3/final
- NIST SP 800-218, Secure Software Development Framework (SSDF): https://csrc.nist.gov/pubs/sp/800/218/final
- RFC 3227, Guidelines for Evidence Collection and Archiving: https://datatracker.ietf.org/doc/html/rfc3227
- GDPR Article 33, notification of a personal data breach: https://gdpr-info.eu/art-33-gdpr/
- PCI Security Standards Council, PCI DSS v4.0.1: https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1
- MITRE ATT&CK, T1195 Supply Chain Compromise: https://attack.mitre.org/techniques/T1195/
- Microsoft Threat Modeling Tool: https://learn.microsoft.com/azure/security/develop/threat-modeling-tool
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
