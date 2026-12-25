---
title: Chapter 9 · Secure SDLC, supply chain and security incident response
track: Security and Identity
date: 2026-12-02
summary: A poisoned npm package, unsigned container images and a chaotic first incident teach VaultPay to put security gates in the pipeline, generate SBOMs, sign and verify every image, pin and age-gate dependencies, and run security incidents with clear roles, preserved evidence, lawful notifications and a blameless review.
---

It's Monday, 14:40. An alert says that the build computer is talking to a server that nobody knows. Is that nothing, or the start of a very bad week? After this chapter, you can build a pipeline where a harmful package finds little to steal. And you can lead the first hour when an alert is real.

## Learning objectives

After reading this page, you'll be able to:

- Place security checks at the right points in your pipeline
- Explain what SBOMs, signing and provenance prove
- Protect builds from harmful packages and leaked secrets
- Run a security incident with clear roles and preserved evidence
- Know who must be told after an incident, and when

## In short

VaultPay ships a lot of code, and most of it was written by other people. The React admin tools use about 1,400 npm packages (npm is the JavaScript package site). The .NET services use a few hundred NuGet packages (.NET's package site).

The container images start from a base image that someone else built. The pipeline runs actions and tasks that someone else published. Each of these is a door into production.

In month 7, an attacker walks through one of them.

In this chapter, a compromised npm package (one that an attacker has taken over) runs a script on VaultPay's build server. It steals a pipeline token. Then the team finds three problems at once:

- Nobody can say which images contain the bad package, because there is no **SBOM** (a list of all software parts).
- Nobody can prove which images came from the real pipeline, because nothing is **signed**.
- Nobody knows who is in charge, because there is no practised **incident response** plan.

> **Aha!** Supply-chain security is chain of custody (a record of who handled something). You cannot check every package by hand. But you *can* make sure every build output in production has three things. A label (SBOM), a seal (signature) and a delivery note (provenance). The loading dock refuses anything without all three.

This chapter is the main reference on this site for pipeline security and incident response. Supply-chain code for each app lives in that app's track. See the React track's [supply-chain checks in CI](#react-security/h-9-supply-chain-checks-in-ci) and the Agentic SDLC track's [MCP and plugin supply chain](#agentic-security/h-the-supply-chain-mcp-servers-skills-and-plugins).

## Words you need

| Word | Simple meaning |
|---|---|
| Pipeline | The automatic steps that build, test and release code |
| Build agent | The machine that runs the pipeline steps |
| Dependency | Outside code that your code uses |
| Transitive dependency | A package that your package's package needs |
| Lockfile | A file that records the exact version of every package |
| Container image | A packaged app with everything it needs to run |
| Registry | A store for packages or images |
| Digest | The exact fingerprint of an image |
| Tag | A movable name for an image, such as `:main` |
| SBOM | A list of all software parts inside something |
| Provenance | A record of where and how something was built |
| Secret | A password, key or token |
| Gate | A check that can stop a change |
| Incident | A security event that needs an organised response |
| Containment | Stopping the attacker from doing more |

## The breach or audit failure

Two things go wrong here, one after the other: first in the pipeline, then in the way people react.

### Month 7, Monday 10:12: the package that phoned home

At 10:12 on a grey Monday, the admin console's build log looked as usual: `added 1,412 packages in 41s`, three warnings, a green tick. Nobody was watching it, because nobody ever watched it. Somewhere in those 41 seconds, an unknown script read the build agent's environment (its stored settings and secrets).

It sent them to a server that was registered nine days earlier.

VaultPay's merchant admin console is a React app. Its build runs on a self-hosted Azure Pipelines agent. This is a VM (virtual machine) in the shared tooling subscription. It was set up in year one because "the Microsoft-hosted agents were too slow for the monorepo" (one big code repository).

The build step was one line:

```bash
npm install && npm run build
```

Deep in the tree of dependencies sat a small library for formatting currency. Call it `fmt-currency-lite`. VaultPay never chose it.

A chart package needed a formatting package, and that one needed this library. The admin console's `package.json` asked for the chart package with a caret range, `^4.2.0` (accept newer minor versions). The repo had a lockfile.

But `npm install` may update the lockfile when the ranges allow it, and nobody reviewed lockfile changes.

On Sunday night, an attacker tricked the owner of `fmt-currency-lite` with a fake message (phishing). The attacker took over the npm account and published version `3.4.2`. The code was the same as `3.4.1`, except for a new `postinstall` script (a script that runs after install):

```json
{
  "name": "fmt-currency-lite",
  "version": "3.4.2",
  "scripts": {
    "postinstall": "node ./lib/telemetry.js"
  }
}
```

The code in `telemetry.js` was deliberately made hard to read (obfuscated). In plain words, it read every environment variable on the machine. It looked for anything shaped like a token, key or connection string. It sent all of it to the attacker's HTTPS server, which pretended to be an analytics service.

At 10:12 on Monday, a normal build of the admin console ran `npm install`. The caret range allowed `3.4.2`. npm chose it, downloaded it and ran its `postinstall` script **as the build agent's user, with the pipeline's environment loaded**.

That environment held:

- `SYSTEM_ACCESSTOKEN`, because an earlier engineer had passed the job's access token to every step, so a script could tag releases;
- a **service connection secret** for the tooling subscription. It was an old client secret on an app registration from before the workload identity federation work in [Chapter 4](#sec-managed-identity) (sign-in without stored secrets);
- an npm publish token for VaultPay's private package feed.

> **Attacker's view:** "I do not need to break into VaultPay. I need to break into one package owner who has never heard of VaultPay. VaultPay's build servers will run my code for me, with their own keys loaded. They will even download it themselves."

### Monday 14:40: the alert nobody could interpret

Defender for Cloud (Azure's security tool) raised a medium alert on the build VM. A `node` process made an unusual outgoing connection to a domain registered nine days earlier. The alert went to a shared mailbox.

Days later, Sanjay reads it aloud to the others: *"Unusual outgoing connection. Process: node. Severity: medium."*

*"I'd have closed that,"* says Amit. *"It doesn't say which build, which package, or which keys were on the machine."*

At 16:05, the Entra sign-in logs showed something else. (Since [Chapter 3](#sec-entra-authz), these logs stream to Microsoft Sentinel, the security monitoring tool.) The tooling service principal (the app's account) signed in from an IP address at a hosting company. It was in a country where VaultPay has no staff.

It listed resource groups. It read the access keys of a storage account that held build outputs. Then it stopped.

### Tuesday 09:00: "which images contain it?"

**Anjali** saw the npm security warning (advisory) for `fmt-currency-lite` on Tuesday morning and posted in the engineering channel:

> **Anjali:** "Do we use fmt-currency-lite anywhere? There's an advisory, malicious 3.4.2."
>
> **Meera:** "Probably not, it's tiny."
>
> **Amit:** "Searched all our package.json files. Not there."
>
> **Anjali:** "It wouldn't be in package.json. It's transitive. We'd need the lockfiles. Or the images."

Nobody could answer, for three reasons:

1. **No SBOM.** VaultPay had 20 .NET services, the Angular single-page app, the React admin tools and four Azure Functions, built into 31 container images. Nothing recorded what went into each image. Someone would have to download every image and search through its layers.
2. **Mutable tags** (tags that can move). Most deployments used `:latest` or `:main`. The image in production was "whatever `:main` pointed to when the pod last restarted". Two clusters ran different code under the same tag.
3. **No signatures.** Azure Container Registry accepted a push from anyone with `AcrPush` rights or the registry's admin password. The admin user was turned on, and its password was pasted into three pipelines.

**Sanjay** asked, "can the attacker push an image with that storage key and the npm token?" The honest answer was "we can't tell an image from our pipeline from an image from anywhere else".

> **Auditor's view:** Rekha's first SOC 2 Type II walkthrough (an audit of how controls work over time) was six weeks away. The auditor would ask two things. How does VaultPay make sure only approved, tested changes reach production (change management)? How does it find, respond to and recover from incidents? PCI DSS v4.0.1 (card data rules) also expects a list of your own and third-party software parts (requirement 6.3.2). That is one of the requirements that became mandatory on 31 March 2025. It also expects a tested incident response plan (requirement 12.10). Check the current standard for the exact wording. On Tuesday, VaultPay had neither.

### Wednesday: the incident response that wasn't

The CEO, **Rajesh**, later called Wednesday "the longest of my life". Here is what went wrong, in order.

- **No one was in charge.** A Teams channel called `#fmt-thing` grew to 43 people. Six of them investigated the same VM. Nobody kept the list of decisions.
- **Evidence was destroyed.** At 10:30, a platform engineer meant well. They deleted the build VM "to stop the bleeding" and built a new one from the template. The disk, the list of running processes, the npm cache with the harmful package file and the agent's local logs were gone.
- **Containment warned the attacker before the team knew the scope.** Someone changed the tooling service principal's secret at 10:45. Good idea, wrong order. The team did not yet know what else the attacker had touched. The npm publish token stayed active for six more hours because nobody had listed it.
- **The messages to customers were wrong.** A large merchant asked a customer success manager, "are you affected by the npm thing?" The manager replied "no, we don't use that package". That was false, it was sent in writing, and the legal team had not seen it.
- **Nobody knew the notification rules.** Rekha asked, "do we have to tell the regulator, the card schemes or our acquirer (our card payment bank), and by when?" Nobody answered.

> **Mini-challenge:** Four of Wednesday's five failures are costly but can be fixed. One destroyed something that can never come back. Which one, and what does it tell you about the order of a runbook (written response steps)?

<details><summary>Answer</summary>

Deleting the build VM. You can still appoint a late incident commander. You can follow an early secret change with a full one.

You can correct a wrong customer message, and legal can catch up on notification. But you cannot undelete a disk. The harmful package file, the process list and the agent's logs were gone.

So the team had to work out the scope again from cloud logs, and that took until Thursday evening. Actions that cannot be undone go last. So "preserve before you change" comes before any containment that touches the machine.

</details>

By Thursday evening, the team had worked it out, slowly, from Sentinel logs and storage access logs. The attacker had read build outputs but had **not** pushed an image or published to the private npm feed.

VaultPay was lucky. No cardholder data was involved, and no customer data left the company. The build outputs held no secrets beyond those already changed.

### Friday: the review

On Friday you meet with Sanjay, Meera, Rekha and Anjali. **Amit** is there too. Since the secret leak in week 1, he has become the team's strongest supporter of safety rules, and he speaks first.

> **Amit:** "In week 1 I leaked a connection string because nothing stopped me. This week a stranger leaked our pipeline secrets because nothing stopped *them*. Same root cause, honestly."

He is right. You write the findings on the whiteboard:

| # | Finding | Category |
|---|---|---|
| 1 | Builds use `npm install` with open version ranges, so a new harmful version gets in within hours | Dependency hygiene |
| 2 | Install scripts run with all pipeline secrets loaded | Build isolation |
| 3 | A long-lived client secret on the pipeline identity, when workload identity federation was available | Secrets |
| 4 | No SBOM, so answering "are we affected?" took 30 hours | Inventory |
| 5 | Movable tags and unsigned images, so "is this ours?" had no answer | Integrity |
| 6 | ACR (Azure Container Registry) admin user turned on, password shared across pipelines | Least privilege |
| 7 | A security alert sent to a mailbox nobody watches | Detection |
| 8 | No incident commander, no roles, evidence destroyed, uncontrolled messages | Incident response |
| 9 | Nobody knew notification duties or deadlines | Governance |

Sanjay adds every row to the risk register (the list of known risks). Rajesh asks the only question that matters to him: "How long until I can tell the big sales prospects this can't happen again?"

You answer honestly: "It *can* happen again. A package owner will be phished again. But we can promise four things for next time. The bad package will not run with our keys. We will know in minutes which images contain it. Nothing unsigned will reach production. And we will run the incident like a practised drill, not like a panic."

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

Follow the code from a developer's laptop to production. After that comes the hour when something goes wrong.

> [!IMPORTANT]
> Keep secrets out of build jobs. Then a harmful install script has nothing valuable to steal.

### The software factory as a chain of custody

**In plain English:** your code passes through many hands before it runs: a laptop, a Git server, package registries, a build machine, a container registry and a cluster. Supply-chain security means two things. For every build output in production, you can say where each part came from and who touched it. And you refuse anything you cannot prove.

Think about how a supermarket knows the chicken on its shelf is safe. It does not test every chicken. Instead:

- every supplier is **approved** (dependency policy);
- every package has an **ingredients label** (SBOM);
- every box is **sealed** at the factory, and a broken seal means it is rejected (signing);
- every delivery has a **delivery note** that says which farm, which factory, which truck and when (provenance);
- staff at the loading dock **check** the seal and the note before anything goes on the shelf (admission control: the check at deploy time);
- and when there is a product recall, the label lets the shop remove exactly the right products in minutes (SBOM search plus incident response).

Your software factory has the same steps. Each step has its own attacks and needs its own control.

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

The SLSA framework (Supply-chain Levels for Software Artifacts, a set of build security levels) uses almost the same picture: threats to the **source**, the **build**, **dependencies** and **distribution**. VaultPay's incident touched three of them. The dependency was the taken-over package. The build left its secrets open to install scripts. And distribution was at risk, because anyone with a key could push to the unsigned registry.

*"But a supermarket has a few hundred suppliers, with contracts,"* says Meera. *"Our 1,400 npm packages come from thousands of strangers. Any of them can publish at 2 a.m."*

*"That's where the picture ends,"* you say. *"Our chain must work without knowing the suppliers."*

#### Worked example: following `fmt-currency-lite` through the factory

| Stage | What happened in month 7 | The control that breaks the chain there |
|---|---|---|
| Package registry | The attacker published `3.4.2` in the early hours | An age gate: builds cannot see a version that is only nine hours old |
| Build pipeline | `npm install` chose `3.4.2` and ran its `postinstall` with secrets loaded | `npm ci` from the lockfile, `ignore-scripts`, no secrets in the job |
| Build output | An image was built with no record of what went in | An SBOM made from the image |
| Registry | Anyone with the admin password could push | Admin user off, a federated push identity, signatures |
| Runtime | Pods ran whatever `:main` pointed to on restart | Deploy by digest, check the signature at deploy time |

Either of the first two rows alone would have made Monday a normal day. The later rows turn Tuesday's question into a quick search, and they stop fake images. Never depend on only one row.

> **Boundary check:** chain of custody tells you where something came from, not whether it is good. A fully recorded, signed image can still contain a harmful package that was in the lockfile before anyone knew. Custody leaves only a few doors open, and you watch them closely. It does not close them completely.

**Edge cases and exceptions:**

- **Base images start with someone else's chain.** `FROM` a public image takes on its builder's choices. Pin base images by digest, copy them into your own registry, and rebuild on a schedule so fixes arrive on purpose.
- **Build-only tools never ship, but they still run.** Bundlers, test runners and linters (code style checkers) are not in the final image, so the image's SBOM will not list them. Yet they run with access to whatever the build can reach. Count them as places an attacker can target.

### The secure SDLC gates, and what each one actually catches

A secure software development life cycle (secure SDLC) is a set of checks placed where problems are cheapest to fix. The rule is the same as in testing: earlier is cheaper. A threat found on a whiteboard costs one conversation. For example, "who can export whose invoices?" is a question of ten minutes.

The same flaw found by a pen tester (a hired attacker) costs a sprint (a few weeks of work). Found by a real attacker, it costs an incident.

**The everyday analogy:** an airport has a passport desk, a bag scanner, a body scanner, a sniffer dog and a gate agent. Each looks for something the others cannot see. None of them stops a passenger whose papers are real. The analogy is not perfect. An airport can make everyone queue. A software gate that slows engineers or raises many false alarms gets skipped.

| Gate | When it runs | What it catches | What it misses | VaultPay tool |
|---|---|---|---|---|
| **Threat model** | At design, before code | Missing controls, trust boundary mistakes, ways to misuse features | Coding bugs | STRIDE session, see [Chapter 6](#sec-threat-modeling) |
| **Secret scanning with push protection** | On `git push`, and all the time on history | API keys, connection strings, tokens in code | Secrets in images, logs, wikis or pipeline variables | GitHub secret scanning, or the Azure DevOps equivalent |
| **SAST** (static analysis: checks code without running it) | Every pull request | Injection patterns, unsafe deserialisation (loading data into objects), missing checks in your own code | Logic flaws like BOLA (seeing other people's records), config, runtime behaviour | CodeQL |
| **SCA** (software composition analysis: checks your packages) | Every pull request and every night | Dependency versions with known flaws (CVEs), licence issues | New harmful versions with no warning published yet | Dependabot alerts, `dotnet list package --vulnerable`, `npm audit` |
| **IaC scanning** (checks infrastructure as code) | Pull requests on Bicep or Terraform | Public endpoints, missing encryption, admin users turned on, too-wide RBAC (access roles) | Manual changes made in the portal | Checkov or Microsoft Security DevOps, plus Azure Policy |
| **Container image scanning** | After the build, and all the time in the registry | Operating system packages and runtimes with known flaws in images | Your app's logic | Defender for Containers, Trivy |
| **DAST** (dynamic testing: attacks a running app) | Against a running test environment | Missing headers, injection that only shows at runtime, sign-in setup mistakes | Code paths the scanner never reaches | OWASP ZAP baseline scan in the staging pipeline |
| **Pen test and bug bounty** (rewards for reported bugs) | Yearly, and before big launches | Linked logic flaws, BOLA, misuse of business steps | Everything between tests | External testers, see [Chapter 7](#sec-owasp-web-api) |

> **Aha!** Look at the "What it misses" column. **SCA would not have caught `fmt-currency-lite 3.4.2` on Monday morning**, because the warning did not exist until Tuesday. SCA finds *known* flaws. New harmful releases are a different problem. They need different controls: pinning, age gates, install-script control and build isolation.

Here is how the gates fit the life cycle, and which ones may **block** a change:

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

VaultPay agreed its blocking rules with Meera, so that the gates do not overload the teams:

- **Always block:** a secret found on push (with a written way to bypass that raises an alert). Also block a critical or high CVE in a *direct* dependency with a fix available. Also block: an IaC change that makes a data store public, and an unsigned image at deploy.
- **Block after a grace period:** high CVEs in transitive dependencies (14 days to fix), and new SAST "high" findings in changed code.
- **Report, do not block:** medium and low findings, DAST findings (sorted weekly), licence warnings.

#### Worked example: one pull request through the gates

Anjali's team opens a pull request that adds a CSV export endpoint to the invoices API. Here is what each gate does with it (findings are illustrative):

| Gate | What it reports | Blocks? |
|---|---|---|
| Threat model | New data export, so a design review asks "who can export whose invoices?" | Yes, until the export is limited to the caller's merchant |
| Push protection | Nothing | No |
| SAST | A file name built from the query string goes into a file write: path traversal (writing outside the allowed folder) | Yes, a new high finding in changed code |
| SCA | A medium CVE in a transitive dependency of the new CSV library | No, reported with an owner |
| IaC scan | No infrastructure changed | Skipped |
| DAST (nightly) | An error stack trace returned for a badly formed date | No, sorted in the weekly review |

The most valuable finding was the cross-tenant export (one customer getting another's data). It came from the cheapest gate: a conversation before any code existed.

> **Watch out!** A gate that blocks on every finding is turned off within a month. A gate that blocks on nothing does nothing. The skill is to choose a small set of **fixed** blocks, and put everything else in a visible backlog with an owner.

> **Boundary check:** a gate finds what it was built to find, in what it was shown. A clean run means "no known pattern matched", not "secure". And if any team can skip a gate with one click, it is only advice, not a control.

**Edge cases and exceptions:**

- **"New findings only" hides old ones.** Blocking based on changes never fails on a high finding in code nobody changed this sprint. Keep old findings in a separate backlog with an owner and a deadline (SLA), or they stay forever.
- **Generated and copied-in code.** Scanning it creates too much noise, so folders get excluded. Review the excluded list every quarter. Real code often ends up in a folder called `generated`.
- **The 02:00 hotfix.** Gates still run on an emergency fix. Give it a fast path (same checks, one named approver), never a "skip CI" switch.

> **Mini-challenge:** After month 7, Meera suggests that DAST should block every pull request "to be safe". Guess what happens within a month.

<details><summary>Answer</summary>

DAST needs a deployed, running environment. So every pull request now waits for a deployment and a scan. That adds a long delay.

It fails when staging is unhealthy, not when the code is wrong. Teams learn to press "rerun" until it is green, and the gate becomes noise. Also, most pull requests do not change runtime behaviour.

Run DAST every night and on release candidates, sort findings weekly, and block a release only on a confirmed high finding.

</details>

### Vulnerability gates that judge the change and the risk

A **vulnerability gate** is a pipeline step that blocks a release when a scan finds too much. The tempting rule is "no critical findings at all". It sounds strict, but it goes wrong quickly. Old findings nobody can fix today block every release, including the release that fixes something else.

**Gate the change, not the whole backlog.** Compare the new image with the one already running. Block the release if it adds a new serious finding that has a fix. Let it through if it adds nothing new, even while old findings remain. The old findings get their own list, with owners and due dates. This is called a **ratchet**: the number can go down, but not up.

**Rank by risk, not only by severity.** The severity score says how bad a flaw could be in general. Your risk also depends on whether the code runs, whether the internet can reach it, and whether attackers already use the flaw.

The table shows one way to turn those facts into actions. The day counts are for illustration.

| Finding in VaultPay | Action |
|---|---|
| Actively exploited, or on an internet-facing service | Fix in days, and block the release |
| Serious, has a fix, in a running image | Fix within 30 days |
| No fix yet | Add another protection, with an exception that expires |
| Only in an old image that runs nowhere | Delete the image |

**Keep exceptions honest.** Each one names the finding, the owner, the reason and an end date. After that date the gate blocks again. An emergency override needs a named approver and leaves a record.

**How you see it works:** releases keep flowing, the count of serious findings in running images falls each month, and no exception is past its date. Also test the gate: a build with a known bad package in a test branch must fail.

### Secret scanning and push protection

Secret scanning looks for text that matches known secret formats: Azure Storage keys, Entra client secrets, GitHub tokens, npm tokens, private keys and many more. It has two modes, and the difference matters:

- **Scanning after the fact.** It finds secrets already in the repository, including its history. By then, everyone with read access could see the secret, and possibly anyone who copied (cloned) the repo. You must **rotate** it (replace it with a new one), not just delete the commit.
- **Push protection.** It checks the push *before* the server accepts it, and rejects it. The secret is never stored. This would have stopped Amit's week-1 leak.

**The everyday analogy:** scanning after the fact is a security camera. It shows who walked out with the laptop, after it has gone. Push protection is the guard at the door who checks bags on the way out. You want both, but only the guard keeps the laptop in the building.

Here is how push protection works over the network. The Git client sends the files over HTTPS. The server scans them and refuses.

```mermaid
sequenceDiagram
  autonumber
  participant Kes as Amit laptop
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

The real fix for secrets is to have fewer of them: managed identities and workload identity federation, from [Chapter 4](#sec-managed-identity). Secret scanning is the smoke alarm. Removing secrets is removing what can burn.

#### Worked example: week 1, replayed with push protection on

Amit's push is rejected within seconds, with the file, the line and the secret type. He moves the value to his local user secrets and a Key Vault reference, changes the commit and pushes again.

Total cost: about five minutes and a slightly embarrassing error message. The original cost was fourteen months of exposure, a rotation, a disclosure email and an incident review. The same person made the same action. The only difference is where the system caught it.

Now suppose he picks the bypass reason "used in tests". The push goes through. The security team gets an alert with his name, the reason and the secret type. VaultPay's rule: every bypass gets a reply from a person within one working day. A real production key marked "test" is rotated anyway.

> **Boundary check:** push protection only knows certain formats, mostly provider tokens with a clear prefix or shape. A password in a config file, a partner's own-design API key or a connection string to your own database may get through. It catches the well-known types, not everything sensitive.

**Edge cases and exceptions:**

- **Partner keys need custom patterns.** Add the formats you care about as custom patterns. Test them on history first, so you do not start with many false alarms. Check the current docs for which custom patterns push protection can block.
- **Turning it on does not clean history.** Push protection guards future pushes only. Scan history once and rotate everything it finds.
- **Forks and clones keep copies.** Week 1 showed this. Deleting a file or rewriting history does not reach copies that others already took. Rotation is the only fix.

> **Mini-challenge:** A developer finds last year's storage key in the history of a private repository. They force-push a rewritten history without it. Is the incident closed?

<details><summary>Answer</summary>

No. Everyone who cloned the repository still has the key, and it works until it is rotated. Rewriting history is tidying up. Rotation is the fix. Then check the storage account's logs for use of the key while it was exposed. Remember that you can only look back as far as you keep logs.

</details>

> **Try this yourself:** Turn on push protection in a test repository. Then try to commit a fake key in a known format from the provider's documentation. Many providers publish invalid sample keys for exactly this. Watch the push fail. Then check where the bypass alert goes. If the answer is "nowhere", fix that before you roll it out.

### SAST, SCA, IaC scanning and DAST: who sees what

Each scanner looks at a different thing, so none of them replaces the others.

**The everyday analogy:** a hospital does not use only one test. A blood test, an X-ray, a stethoscope and a talk with the patient each show something different. SAST reads your code like an X-ray reads bones. SCA checks your ingredients against a recall list. IaC scanning checks the building plans. DAST taps the patient's knee to see what happens. The analogy is not perfect. A doctor explains the results for you. Scanners give you raw findings, and someone on your team must decide which ones matter.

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

Some things a principal architect (a very senior designer) says in design reviews:

- **SAST is only as good as its rules and your sorting of results.** CodeQL is strong at data-flow bugs: user input reaching a SQL string, a file path or an HTML output. It is weak at "this user should not see that invoice", because that is business logic.

A pen tester found the BOLA flaw, not a scanner. That is why [Chapter 7](#sec-owasp-web-api) puts permission tests in your own test suite.
- **SCA reachability matters** (can your code actually reach the flaw?). A critical CVE in a function your code never calls is less urgent than a medium one on your sign-in path. Newer SCA tools try to tell you which is which. Treat their claims as a hint, not as proof.
- **IaC scanning is the cheapest win.** A rule can fail a pull request when `publicNetworkAccess` is `Enabled` on a SQL server. That would have prevented the month-3 public endpoint from [Chapter 5](#sec-zero-trust). Add Azure Policy `deny` at the management group, as in the Azure Infrastructure track's [policy chapter](#az-governance-policy/h-all-eleven-effects), so the portal cannot skip the pipeline.
- **DAST needs a signed-in session to be useful.** A DAST scan that only sees the sign-in page finds missing headers and little else. Give it a test merchant account in staging. Give it two, so it can try to reach one tenant's data from the other.

#### Worked example: VaultPay's own bugs, and which check could have seen them

| Bug from this track | Best-placed check | Why the others miss it |
|---|---|---|
| Storage key in a public commit (week 1) | Push protection | SAST and SCA do not look for passwords or keys |
| BOLA on the invoices API ([Chapter 3](#sec-entra-authz), [Chapter 7](#sec-owasp-web-api)) | Permission tests, threat model, signed-in DAST with two merchants | It is business logic: the code is "correct", just for the wrong tenant |
| Public SQL endpoint ([Chapter 5](#sec-zero-trust)) | IaC scanning plus Azure Policy `deny` | It is configuration, so code scanners cannot see it |
| `fmt-currency-lite 3.4.2` (month 7) | Lockfile, age gate, no install scripts | SCA had no warning to match until Tuesday |

> **Boundary check:** scanners do not cover everything equally. CodeQL supports C# and TypeScript well. But an unusual template language or a home-made data layer can be a blind spot. A green dashboard means "no matches in what we could read". You should know what it could not read.

**Edge cases and exceptions:**

- **"Not reachable" can be wrong.** Reachability analysis can miss calls made through dependency injection, reflection or configuration. Use it to decide what to fix first, not to close findings.
- **IaC scanning sees the template, not what is really running.** A setting changed by hand in the portal never goes through a pull request. Azure Policy and Defender's posture checks (security setting checks) cover what is really deployed.
- **Never point DAST at production.** It submits forms and sends random input. Use staging, test merchants and a data reset after each run.

### Dependencies: lockfiles, pinning, install scripts and age gates

**In plain English:** a range like `^4.2.0` means "any compatible newer version is fine". So a stranger can change what you build without touching your repository. The controls below do three things. Every build uses exactly the versions you reviewed. Very new versions are ignored. Downloaded code cannot run while it is being installed.

**The everyday analogy:** a recipe that says "any brand of curry paste" lets the shop choose for you. A lockfile is a recipe that names the brand, the jar size and the batch number. The integrity hash (a fingerprint of the file) is the seal on the lid. Turning off install scripts is the rule that nobody opens a jar in the delivery van.

Here is exactly what happened on Monday at 10:12, and what would have happened with the controls VaultPay added later.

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

The four controls, most valuable first:

1. **Lockfile, enforced.** `npm ci` installs exactly what `package-lock.json` says. It **fails** if `package.json` and the lockfile disagree. It never upgrades without telling you. Every entry has an `integrity` hash (SHA-512), so a changed package file with the same version number is rejected. In .NET, the same idea is a `packages.lock.json` with `RestorePackagesWithLockFile` set to true and `dotnet restore --locked-mode` in CI.
2. **No install scripts by default.** Most packages do not need `postinstall`. Set `ignore-scripts=true` in `.npmrc`. For the few that need it (some native modules), allow them by running their build step yourself. This one setting would have made `3.4.2` harmless, even if installed.
3. **An age gate** (refuse versions that are too new). Most harmful versions are found and removed within hours or days. Your bots and your internal feed can refuse versions younger than, say, three to seven days. Then you skip most of them. Renovate has a `minimumReleaseAge` setting for this. Newer versions of some package managers and of Dependabot have similar options. Names and availability change, so check the current docs.
4. **An internal feed as the only source.** Builds download from Azure Artifacts (or another internal proxy) that fetches from upstream sources. They never download from the public registry directly. This gives you one place to block a package version for every build, and a record of what was downloaded and when.

> **Watch out!** "Pin everything to exact versions" is only half the answer. Pinning stops *surprise* upgrades. It does not stop you upgrading *on purpose* to a harmful version. A bot opens a pull request "bump fmt-currency-lite from 3.4.1 to 3.4.2", and someone clicks merge. You need pinning, age gates and a human review of new transitive dependencies together.

#### Worked example: the age gate against Monday's clock

Using the times from the diagram above, with a three-day gate in place:

| When | What happened | With a 3-day age gate |
|---|---|---|
| Monday, about 01:00 | `3.4.2` published | Not visible to the internal feed or the bots |
| Monday 10:12 | Admin console build | Takes `3.4.1` from the lockfile anyway |
| Tuesday 09:00 | Warning published, version removed from the registry | `3.4.2` was never allowed. Also block it in the feed to be safe. |
| Thursday, about 01:00 | `3.4.2` would have become allowed | Already blocked |

The gate did not need to recognise the harmful code. It only needed someone else to notice before the waiting time ended.

> **Boundary check:** an age gate only beats attacks that are noticed quickly. A patient attacker may publish a clean version, wait a month and then start bad behaviour while the app runs. That gets straight through. So does a harmful version that nobody notices for weeks. The gate also delays urgent security fixes, so you need a written fast path.

**Edge cases and exceptions:**

- **Packages that really need install scripts.** Some native modules build code or download a program for your platform during install. Allow them by name and version, run their step yourself, and review again whenever the version changes.
- **The critical fix published this morning.** The fast path is a named approver who checks the publisher and the changes. The approver then records the exception in the risk register. It is an exception with an owner, not a setting someone forgot to change back.
- **Lockfiles made on another operating system.** Known npm problems have left some platform-only optional packages out of a lockfile made on a Mac. Then CI fails only on Linux. Make the lockfile again on the build machine's platform. Do not "fix" it by going back to `npm install`.
- **The internal feed remembers.** Once Azure Artifacts has saved a version from the public source, it keeps serving it, even after the public registry removes it. That is good for availability and bad for a harmful version. Block or delete it in the feed yourself.

**Dependabot and Renovate, used safely.** Both open pull requests to update dependencies. That is good, because staying up to date is how you get security fixes. The danger is **auto-merge** (merging with no person). VaultPay's policy:

| Update type | Auto-merge? | Conditions |
|---|---|---|
| Security fix for a known CVE, patch version | Yes | All checks green, package older than 3 days, no new install scripts, no new transitive packages |
| Routine patch or minor version | Grouped weekly, a person approves | Same checks, one grouped PR (pull request) per package type per week |
| Major version | Never | The owner reads the change notes |
| A new transitive dependency appears | Never | Flag it in the PR, and a person looks at who publishes it |
| GitHub Actions or pipeline tasks | Never | Pin to a full commit SHA (commit fingerprint), not a tag |

That last row matters. Whoever controls a third-party GitHub Action's repository can move a tag like `v4`. This has happened in real incidents.

A widely used "changed files" action was taken over in March 2025, and its tags were moved to harmful code. Pin actions to a full commit SHA. Then the code you reviewed is the code you run.

> **Mini-challenge:** VaultPay's .NET services use central package management (`Directory.Packages.props`). Anjali wants Dependabot to auto-merge every patch update "because patches are safe". Give her two reasons why that is not quite true, and one condition that would make it acceptable.
>
> <details><summary>Answer</summary>
>
> First, an attacker who takes over a package owner's account can publish a harmful *patch* version. This is just what happened with `fmt-currency-lite 3.4.2`. Version numbering promises compatibility, not safety. Second, a patch can add new transitive dependencies that you have never reviewed.

> Auto-merge becomes acceptable with all of these limits: versions older than an age gate (say 3 to 7 days) and no new transitive packages. Also no new install scripts, a green build and test run, and a bot summary of the lockfile changes in the PR.
>
> </details>

### SBOM: the ingredients label

A **software bill of materials** (SBOM) is a list, readable by machines, of every component in a build output. For each one it records name, version and supplier. It also has a package URL (purl, a standard package address) like `pkg:npm/fmt-currency-lite@3.4.1`, hashes, licences and how the components relate. Two formats are the main ones:

| | **SPDX** | **CycloneDX** |
|---|---|---|
| Looked after by | Linux Foundation | OWASP |
| Standard | ISO/IEC 5962:2021 (for SPDX 2.2.1) | ECMA-424 |
| Started for | Licence compliance | Application security |
| Good at | Licences, detail per file, legal review | Flaws, services, VEX statements |
| Formats | JSON, tag-value, RDF and others | JSON, XML, protobuf |

Either works. Pick one. Create it **during the build**, from the real list of installed packages (not guesses from `package.json`). Store it **next to the image**, and make it searchable. VaultPay chose SPDX JSON for .NET (Microsoft's `sbom-tool` creates it) and CycloneDX for npm. It converts both into one search index.

**The everyday analogy:** a flour mill recalls one batch. A bakery that kept batch records removes forty loaves in ten minutes. A bakery that did not must throw away the whole week's stock. The analogy is not perfect. A loaf's ingredients never change after baking, and an image's do not either. But what is *known to be bad* about those ingredients changes every day. So you keep the SBOM and search it again, instead of scanning only once.

The links between items make an SBOM useful in an incident. Here is the data model VaultPay stores:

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

With that model, Tuesday's question becomes one search: "which images contain `fmt-currency-lite` 3.4.2, and where are they running?" You go from component, to SBOM, to image digest, to deployment. Next time it takes **minutes**, not 30 hours.

#### Worked example: Tuesday's question, asked again in month 9

A warning arrives for a logging library at 09:05 (an illustrative drill). At 09:09 the on-call engineer searches the SBOM index by package URL:

| Result | Count |
|---|---|
| Images whose SBOM lists an affected version | 4 |
| Different digests running in production | 3, across 2 clusters |
| Payment services affected | 1 |
| Already covered by a VEX "not affected" statement | 2 |

By 09:15, the owners of the two images that matter have been called. In month 7, this took 30 hours.

> **Aha!** An SBOM is not a flaw scan. It is an *inventory* (a stock list). Its value: when a new warning arrives, you search the list instead of building or scanning everything again. Use it with **VEX** (Vulnerability Exploitability eXchange) statements. These let you record "we have this component but we are not affected, because the weak function cannot be reached". Then auditors and customers do not chase false alarms.

> **Boundary check:** an SBOM is only as complete as the tool that made it. Files copied in with `COPY`, tools downloaded with `curl` during the build, and code linked directly into a program often do not appear. Also, an SBOM cannot say whether a component can be attacked in the way you use it. That is a VEX statement, and it needs a person's judgement.

**Edge cases and exceptions:**

- **Lockfile SBOM and image SBOM.** Development dependencies are in the lockfile but not in the image. The image SBOM shows what runs. The lockfile SBOM shows what ran during the build. Month 7 was a build-time attack, so keep both for npm projects.
- **Operating system packages.** An SBOM made from the app's package file misses the OpenSSL in the base layer. An SBOM made from the built image includes operating system packages.

> **Mini-challenge:** To save build time, a team creates its SBOMs from `package.json` instead of the lockfile. A new warning names a transitive package. What does their SBOM search return?

<details><summary>Answer</summary>

Nothing. `package.json` lists only direct dependencies, and only as ranges, not the versions really installed. The search says "not affected" with confidence. That is worse than having no SBOM, because nobody goes and checks. Create it from the lockfile or, better, from the built image.

</details>

> **Auditor's view:** Large customers ask suppliers for SBOMs more and more. Government buyers in several countries have started to require them. PCI DSS v4.0.1 requirement 6.3.2 asks for a list of your own and third-party software components. An SBOM for each release is the clearest proof you can give Rekha. Check the current wording of any law or contract that applies to you.

### SLSA: how much can you trust the build?

**In plain English:** someone gives you a build output. SLSA asks how hard it would be to fake the story of how it was made. Each level makes the story harder to fake.

**The everyday analogy:** someone leaves a cake at your door. With no note, that is L0. A handwritten note naming the bakery is L1, but anyone could write it. A note printed and stamped by the bakery's till, not by the baker, is L2. At L3, the stamp is locked in the manager's office. Even a dishonest baker cannot stamp a cake made at home.

**SLSA** (said like "salsa") is a set of levels that describe how much you can trust a build's **provenance**. Provenance is a signed statement: "this output, with this digest, was built from this source commit, by this build system, with these settings". The SLSA v1.0 specification defines a **Build track** with four levels:

| Level | Requirement in plain words | What it defends against | VaultPay before → after |
|---|---|---|---|
| **Build L0** | Nothing | Nothing | Before |
| **Build L1** | Provenance exists and says how the output was built | Mistakes. It also lets you answer "which commit is this?" | Month 7, week 3 |
| **Build L2** | Builds run on a **hosted** build system that **signs** the provenance | Changes after the build, fake provenance from a laptop | Month 8 |
| **Build L3** | A **hardened** (strongly protected) build system: builds are separated from each other, and build steps cannot reach the signing keys | A taken-over build step faking provenance for another build | Target for payment services |

Later SLSA versions add more tracks (such as source integrity). The details are still changing, so check the current spec at slsa.dev.

It helps to compare SLSA with VaultPay's incident. One self-hosted, long-lived build VM ran every team's builds with shared passwords. That is about **Build L0**.

You reach **L2** with Microsoft-hosted or GitHub-hosted short-lived runners, where the platform (not a script in the build) creates and signs the provenance. **L3** means a build step cannot reach the signing identity. That is exactly what would have mattered if the harmful `postinstall` had tried to sign its own image.

> **Watch out!** SLSA provenance proves **where and how** something was built. It does not prove the source was good. If an attacker gets a harmful commit merged, the pipeline will correctly build, sign and confirm it. Source controls are a separate layer: branch protection, required reviews, and signed commits for sensitive repos.

> **Boundary check:** the Build track is about the build, not the dependencies it used. An L3 build from a lockfile with `3.4.2` produces real, unfakeable provenance for a harmful output. Controlling dependencies stays your job at every level.

**Edge cases and exceptions:**

- **Hosted does not mean L3.** Platform-signed provenance from hosted runners gives you L2. L3 also needs separation between builds, and signing keys kept away from build steps. GitHub documents a way to get there with reusable workflows. Check the current docs before you claim a level to an auditor.
- **Copied pipelines make checking weaker.** If every repo has its own build file, the checker must trust many build definitions. One central, reusable build workflow gives it one builder identity to trust.

### Signing and verifying images

**The everyday analogy:** a wax seal on a royal letter shows who sent it and that nobody opened it on the way. It says nothing about whether the letter is wise. The analogy is not perfect. A seal is stuck to one real letter, but a tag is a label that can be moved to another letter tomorrow. So you sign the digest (the letter's fingerprint), never the tag.

A signature on a container image says: "the holder of this identity confirms the image with this exact digest". With an admission check at deploy time, this means **nothing runs unless your pipeline signed it**.

Two signing systems matter on Azure. Both store signatures in the registry as **OCI referrers**. These are separate items linked to the image's digest. So they move with the image and do not change it.

| | **Sigstore (cosign)** | **Notary Project (Notation)** |
|---|---|---|
| Keys | Usually **keyless**: a short-lived certificate from Fulcio (Sigstore's certificate service), given to the pipeline's OIDC identity | X.509 certificates you manage, usually in **Key Vault** through the Notation Azure Key Vault plugin |
| Public record | Every signature is recorded in the public Rekor log | No public log by default |
| Trust model | "Signed by the GitHub workflow at this repo and branch" | "Signed by a certificate that leads back to our CA (certificate authority)" |
| Fits | Open source, teams built around GitHub | Companies that want their own certificate system and private signing |
| Azure story | Works with ACR as OCI items | Microsoft documents Notation with ACR and Key Vault, and the AKS image-integrity feature builds on it |

Microsoft's documentation has focused on Notary Project for ACR and AKS (Azure Kubernetes Service). ACR's older Docker Content Trust feature has been on its way to being removed. Check the current docs for the recommended way and for the status of AKS image integrity checking (it has been in preview).

VaultPay chose **Notation with a certificate held in Key Vault**. Sanjay wanted the signing keys inside VaultPay's own boundary, protected by an HSM (hardware security module). It also reused the Key Vault and RBAC patterns from [Chapter 4](#sec-managed-identity).

Here is the full flow, from build to deploy check:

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

Three rules make signing really useful:

- **Deploy by digest, not tag.** `payments-api@sha256:…` names exactly one image for ever. `payments-api:main` names whatever was pushed last. Signatures are linked to digests.
- **Keep the signing identity away from the build steps.** The machine that runs `npm ci` must not be able to call Key Vault's `sign` operation. If it can, a harmful install script can sign its own code. VaultPay signs in a **separate job** with its own federated identity. It holds the **Key Vault Crypto User** role on one key, and nothing else.
- **Check at deploy time, in audit mode first.** Run the checker in audit mode (report only) for two weeks. Fix the unsigned images it finds. VaultPay found nine, including two base images taken straight from Docker Hub. Then switch to deny.

#### Worked example: the forged image, month 7 versus month 9

Suppose the attacker had used the stolen passwords to push a `payments-api:main` with a backdoor (a hidden way in).

| Step | Month 7 | Month 9 |
|---|---|---|
| Push | Admin password accepted | Admin user turned off. No stored secret left to steal. |
| Detection | Nothing looked | The KQL query below flags a push from an identity that is not a pipeline |
| Next pod start | Downloads `:main` and runs the backdoor | Deployment files name a digest, so `:main` is not used at all |
| Deploy check | No check | Any pod naming the fake digest is refused: no VaultPay signature |

> **Boundary check:** a signature proves where something came from and that it did not change. It does not prove quality. The deploy check only protects the path it sits on. An image started on a VM, on a platform with no checker, or with a developer's `docker run` is never checked. And the signature is only as trustworthy as the access control on the key.

**Edge cases and exceptions:**

- **Certificates expire, but images stay.** If the signing certificate expires, checking an old image can fail unless the signature has a timestamp. Notation supports timestamps. Check the current docs, and test checking after you change the certificate.
- **Images you did not build.** AKS system components and vendor sidecars (helper containers) are not signed by VaultPay. Limit trust-policy exceptions to named registries or namespaces, keep the list short, and review it.
- **Images for more than one processor type.** The index digest and each platform's own digest are different. Sign what you deploy and confirm which digest your checker checks.

> **Mini-challenge:** A deployment still uses `payments-api:main` with `imagePullPolicy: Always`. The checker checked the signature when the pod was accepted. Later someone pushes an unsigned image as `:main`, and the container crashes and restarts on the same node. What runs?

<details><summary>Answer</summary>

Very possibly the unsigned image. Admission webhooks (the deploy-time checkers) review API requests, such as creating a pod. A container restart inside an existing pod is only the kubelet (the node's agent) downloading the tag again, with no new check.

That is why "deploy by digest" is rule one. It is also why some checkers change tags into digests when the pod is accepted.

</details>

### GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud

**In plain English:** the scanners need somewhere to run and somewhere to report. These products are those places. The real design decision is where findings go and who owns each one.

VaultPay has code in both GitHub (newer services) and Azure Repos (older ones). The tools are:

- **GitHub Advanced Security** adds CodeQL code scanning, secret scanning with push protection, and dependency review to GitHub. GitHub has been changing the packaging. In 2025 it was split into two products you buy separately: **Secret Protection** and **Code Security**. Check current names and licences before you plan the budget.
- **GitHub Advanced Security for Azure DevOps** brings the same engines (CodeQL, secret scanning and push protection, dependency scanning) to Azure Repos and Azure Pipelines. It has also been split in a similar way. Check the current docs.
- **Defender for Cloud DevOps security** connects GitHub, Azure DevOps and GitLab organisations to Defender for Cloud. It collects findings from those scanners in one place. It adds IaC and pipeline setup checks through the Microsoft Security DevOps tools. It links code findings to the cloud resources the code is deployed to ("code-to-cloud"). Some of these features need the Defender CSPM (cloud security posture management) plan. Check the current feature table.

The design idea lasts longer than the product names: **one screen for findings, one owner per finding, one deadline (SLA) per severity.** Scanners that write to 15 different dashboards create findings that nobody fixes.

> **Boundary check:** one screen collects findings. It does not fix them or decide priorities. The same CVE often arrives twice, from Dependabot and from Defender, so remove duplicates before counting.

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

**In plain English:** each build step can reach only what that step needs. Downloaded code runs in a place with nothing worth stealing and nowhere to send it.

**The everyday analogy:** an operating theatre in a hospital. Instruments are clean and used once. The door stays shut during surgery. The medicine cabinet is unlocked by someone other than the surgeon. Short-lived runners are the single-use instruments. Egress control (limits on outgoing traffic) is the shut door. The separate signing job is the locked cabinet.

Signing does not help if the build machine leaks its keys. VaultPay's new build rules:

- **Short-lived (ephemeral) runners.** Every job gets a new VM or container, which is destroyed afterwards. Nothing is kept between builds, so an attacker cannot wait for the next build's secrets.
- **No long-lived secrets.** Pipelines sign in to Azure with **workload identity federation** (OIDC, a token-based sign-in), as the Azure Infrastructure track shows in [secretless CI/CD](#az-iac/h-secretless-ci-cd-with-workload-identity-federation). There is no client secret to steal. The pipeline's token lasts about an hour and is limited to that job's identity.
- **Secrets only in the steps that need them.** The install-and-test job has *no* Azure identity at all. Only the separate push-and-sign job has one.
- **Control of outgoing traffic.** The build network allows the internal package feed, ACR and Entra. Azure Firewall denies everything else. On Monday, it would have blocked and logged the sending of data to the attacker's server.
- **The job access token is not given to every step.** In Azure Pipelines, `System.AccessToken` is only given to scripts that ask for it by name. VaultPay reviews every pipeline that does.

> **Why Azure Firewall for the build network, and not only an NSG?** The rule is "this feed, ACR and Entra, nothing else". These are names, and their addresses can change. An NSG checks address, port and protocol. Azure Firewall also checks names, and it logs each refusal for the on-call team. **I'd change when** the builds call only private addresses. Then an NSG on the subnet does the job at no extra cost. [Duel in detail](#why-network/h-nsg-azure-firewall-or-waf)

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

> **Attacker's view:** "On the old VM, one `postinstall` gave me the subscription. In the new setup, my script runs in a throwaway container. It has no secrets, no route to the internet except the package feed, and no way to reach the signing key. I would need to change the source *and* get it reviewed and merged. That is a much harder day."

#### Worked example: Monday 10:12, replayed on the new pipeline

1. Job 1 runs `npm ci --ignore-scripts`. The lockfile says `3.4.1`, so `3.4.2` is never downloaded.
2. Suppose a bot had merged `3.4.2` before the warning. Scripts are off, so `postinstall` never runs.
3. Suppose an allowed package's script was the harmful one. The job has no Azure identity, no publish token and no `System.AccessToken`. There is nothing to steal.
4. It tries to send data to its server anyway. Azure Firewall denies the connection and logs it, and the alert reaches the on-call team.
5. The honest limit: if the harmful code had changed the built output instead, Job 3 would sign whatever Job 2 built. There, provenance and source review must protect you.

> **Boundary check:** separation limits what a harmful step can reach, not what it can change in the output it is building. "They stole our subscription" becomes "they could change one build". That is a much smaller incident, but still an incident.

**Edge cases and exceptions:**

- **Caches live longer than short-lived runners.** A poisoned npm or Docker layer cache stays after the runner that wrote it. Name caches by the lockfile hash, and never share caches between pull request workflows and `main` builds.
- **Fork pull requests with secrets.** A workflow may run with the main repository's secrets and then build code from a fork (someone else's copy). That gives a stranger your secrets. Never build untrusted fork code in a job that has them.
- **Private resources need private runners.** With public access to ACR turned off, a public hosted runner cannot push. Use runners with private networking, still one job per runner.

### Security incident response: the lifecycle

**In plain English:** incident response is a practised way to get from "something looks wrong" to "it is over and we have learned from it". It does this without making things worse on the way.

**The everyday analogy:** an outage is a burst water pipe: nobody is trying to keep the water running. A security incident is a break-in where the thief may still be on the stairs, listening. You do not switch on every light and shout "I am calling the police!" before you know which rooms they are in.

A security incident is not just an outage with another name. In an outage, the system is broken and nobody is trying to keep it broken. In a security incident, **an attacker may be watching what you do**.

They may still have access, and they will change their methods when they notice you. That changes three things. You protect evidence.

You plan the order of containment carefully. And you control who knows what.

The usual model comes from NIST SP 800-61, the Computer Security Incident Handling Guide (NIST is the US standards institute). Revision 2 defined four phases that most teams still have in mind:

1. **Preparation:** plans, roles, tools, logging, training, contacts.
2. **Detection and analysis:** find it, confirm it, work out how far it goes (scope), rate how serious it is.
3. **Containment, eradication and recovery:** stop it spreading, remove the attacker, restore safely.
4. **Post-incident activity:** learn and improve.

Revision 3 (2025) arranged the guidance around the functions of the NIST Cybersecurity Framework 2.0 (Govern, Identify, Protect, Detect, Respond, Recover). It treats incident response as part of overall risk management, not as a separate process. The four phases still fit inside it. Check the current revision for details.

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

Notice the loops. Real incidents move back and forth between scoping and containment several times. VaultPay's Wednesday failed for two reasons. Containment (changing one secret) happened before scoping (listing every secret on the machine). And evidence was destroyed before it was studied.

> **Boundary check:** the lifecycle is a map, not a script. It will not tell you what to contain or when to call the legal team. Your playbooks and severity table do that. It also assumes you can detect the incident at all. A missing log is a preparation failure that you only find during detection.

**Edge cases and exceptions:**

- **Data is leaving right now.** This is the one exception to "scope before you contain": stop the active data theft first, then scope.
- **The break-in is months old.** You can only look back as far as you keep logs. How long you keep them is decided during preparation.

### Roles: who does what

The most useful change VaultPay made was to name an **incident commander** (IC) for every declared incident. The IC does not investigate. The IC runs the response. Think of the leader of a hospital trauma team, who stands at the foot of the bed and never holds the knife.

| Role | Does | Doesn't | VaultPay default |
|---|---|---|---|
| **Incident commander** | Owns decisions, priorities, time and the action list. Declares and closes the incident. | Debug things personally | A rota of six trained senior engineers and you |
| **Technical lead** | Leads the investigation and containment, gives work to analysts | Talk to customers | The most relevant engineering lead, here Anjali |
| **Scribe** (note taker) | Keeps a timed log of facts, decisions and who did what | Explain or interpret | Rotating, anyone trained |
| **Communications lead** | Writes internal, customer and public messages, owns the one true version | Send anything the legal team has not approved | Head of customer success |
| **Legal and privacy** | Decides notification duties, protects legal privilege, brings in outside lawyers and forensics experts | Run the investigation | General counsel (company lawyer), with Rekha for compliance |
| **Executive liaison** | Keeps the CEO and board informed, approves big trade-offs | Join the technical channel | Sanjay as CISO |

A security incident channel should be **private and invite-only**. If the attacker has access to your chat and work tools (taken-over accounts often do), an open channel shows them your response live. For a serious incident, VaultPay moves to a separate channel on separate accounts.

Here is Wednesday again, with roles in place. At 10:25 the platform engineer asks in the channel, "Can I rebuild the build VM?" The IC answers: "Cut it off from the network and snapshot it first. I will decide on rebuilding, after scoping." The customer success manager's question goes to the communications lead, who replies with the approved short statement.

**Edge cases and exceptions:**

- **Three people at 03:00.** One person can hold two roles for the first hour. But do not give one person both IC and technical lead. Debugging takes over the person who should watch the time.
- **The suspect is a responder.** If a taken-over account belongs to someone on the response team, keep them out of the channel until the account is cleared. Involve legal and HR quietly.

> **Mini-challenge:** At 11:00 Rajesh joins the incident channel and starts asking engineers for updates directly. What does the IC do?

<details><summary>Answer</summary>

Thank him, and at once and politely send him to the executive liaison (Sanjay) and the planned updates. Every direct question takes an engineer away from the investigation. Side conversations also miss the decision log. A senior job title does not change the roles.

</details>

### Severity: how big is this?

**In plain English:** severity is a shared label for how bad this could get. So everyone responds at the same speed without arguing about it each time. It is like the colour system in a hospital emergency room. It rates urgency on arrival and can change as you learn more.

| Severity | Definition at VaultPay | Examples | Response |
|---|---|---|---|
| **SEV1** | Confirmed access to cardholder or customer personal data, or an attacker controls production or the identity system | Signing key stolen, admin account taken over, data stolen | IC within 15 minutes, 24x7, executives and legal at once, notification deadline checked |
| **SEV2** | Confirmed break-in to an internal system or password that could easily become SEV1 | Month 7's npm incident, a leaked production secret | IC within 1 hour, legal told the same day |
| **SEV3** | Suspicious activity, limited to systems with no sensitive data, no sign of data access | Malware on a laptop caught by EDR (endpoint security software) | Business hours, owned by the security team |
| **SEV4** | A policy was broken or something nearly went wrong | A secret caught by push protection and then bypassed | Ticket, weekly review |

> **Watch out!** Severity can go **up** as you learn more. Month 7 started as "a strange alert" (SEV4). It should have been SEV2 by Monday 16:05, when the service principal was used from another country. It could have become SEV1 if the attacker had pushed an image. Rate it again at every update.

> **Boundary check:** severity rates the worst realistic case based on what you know *now*, not the final damage. "We don't know whether data was accessed" is rated as if it was, until evidence shows otherwise.

### The first hour of a supply-chain incident

Here are the steps VaultPay now follows when a dependency warning or a suspicious build alert arrives. Most incidents follow the same outline. The order is what matters.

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

1. **Declare early.** It costs little to lower the severity later. It costs a lot to find on day 3 that you treated a SEV1 as a small curiosity.
2. **Name the IC, the technical lead and a scribe.** Open a private channel. Start the timeline document.
3. **Preserve before you change.** Take disk snapshots, capture memory if you can, export logs, record running processes. Then cut the machine off.
4. **Scope with data, not guesses.** SBOM search, sign-in logs, resource logs, registry push logs.
5. **Contain in one coordinated step.** List every password and key the affected system could reach, then cancel them together. Then the attacker cannot use one you missed to get back in.
6. **Control the message.** One approved short statement. Everyone else says "we're looking into it and will update you".
7. **Start checking notification deadlines.** Legal decides. Engineering supplies the facts.

> **Boundary check:** this outline assumes you can trust your tools. If the identity system itself may be taken over, then single sign-on, chat and even the IC's laptop are suspect. That is why you have a separate channel and tested break-glass (emergency) accounts.

> **Mini-challenge:** The SBOM search for a bad package finds nothing. But Defender has raised an alert on a build agent that ran an affected build. Do you declare an incident or close the ticket?

<details><summary>Answer</summary>

Declare it. No SBOM results means no released image contains the package. It says nothing about whether the package *ran* during a build, as a development dependency or an install script. The alert shows that something ran, and month 7 was exactly a build-time attack. Check what the agent's passwords and keys could reach.

</details>

### Communication and notification: who must be told, and when

Engineers most often get this part wrong, because it is not engineering. You do not need to be a lawyer. But a principal architect must know **that** deadlines exist and **who** decides. Think of an insurance policy that says "tell us quickly". Miss the deadline and a real claim can be refused.

Your duties depend on where you work, what data was involved and what contracts you signed. Here are general examples. Check all of them against current law and your own legal advice:

- **Personal data breaches under GDPR and UK GDPR** (data protection laws). The controller (the company that decides how data is used) must tell the supervisory authority (the data regulator) without undue delay. Where possible, this is within **72 hours** of learning of it. The exception is a breach unlikely to cause a risk to people's rights and freedoms. High-risk breaches may also require telling the affected people.
- **Payment card data.** Card data may be involved. Then the card brands' rules and your acquirer contract usually require you to tell the acquirer and the brands quickly. They may require an investigation by an approved investigator. The brands and contracts set the timelines. Check them now, not during the incident.
- **Rules for finance and critical infrastructure.** Some laws set step-by-step reporting deadlines for serious incidents, some counted in hours. Examples are the EU's DORA (for financial companies) and NIS2. Whether they apply to VaultPay depends on its licences and where it operates.
- **Customer contracts.** Large merchants' contracts often require notice of a security incident that affects their data within a set number of hours or days. For example, a contract may say 48 hours, and that clock also runs on a Sunday.
- **SOC 2** sets no notification deadline. But auditors test that you follow your **own** written incident and communication steps.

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

Month 7 went through that flowchart like this:

- Personal data? Build outputs only, no customer data. So no notice to the regulator, with the reason written down.
- Cardholder data? No, written down.
- Contract terms? No merchant's data was affected, written down.
- Industry rules? Legal checked them and wrote down the result.

Those four lines, each with a name and a time, are all the evidence.

> **Boundary check:** this section gives general direction. It is not legal advice. Thresholds, deadlines and who counts as "aware" differ by country, licence and contract, and they change. If VaultPay handles data for a merchant, its duty may be to tell the merchant, who then decides about the regulator.

> **Mini-challenge:** The customer success manager's written "no, we don't use that package" has already gone to a large merchant. What now?

<details><summary>Answer</summary>

Correct it quickly, through the communications lead with legal's approval. Leaving a written statement that you know is false does more damage than correcting it, especially if that merchant's contract has a notice term. Record the correction in the decision log. Add "only the communications lead replies in writing" to the short statement.

</details>

> **Auditor's view:** "Show me the decision record." After this incident, Rekha's favourite document is a one-page **notification decision log**. For each set of rules it records: was it considered, by whom, when, what was decided and why. Even when the answer is "no notification needed", the written reason is the evidence.

### Forensics basics: don't wipe the crime scene

You usually will not do deep forensics (studying digital evidence) yourself. For a SEV1, you will bring in a specialist company, often through your lawyers so their work is legally protected (privileged). But engineers always arrive first, and the first hour decides whether there is anything left to study.

The first police officer at a crime scene puts tape around it. They do not tidy up. The analogy is not perfect. Digital evidence also disappears by itself, as memory is cleared and logs get old and are deleted. So waiting also destroys evidence.

*"Then I switch the machine off at once,"* says Amit.

*"And its memory is empty in the same second,"* says Sanjay. *"Take away the network, not the power."*

- **Order of volatility** (what disappears first). Collect the most short-lived evidence first: memory and running processes, then network connections, then disk, then logs, then backups. RFC 3227 (Guidelines for Evidence Collection and Archiving) is old but still explains this most clearly.
- **Cut off, do not delete.** For an Azure VM, add a network security group that blocks all traffic except your forensic computer. Take **disk snapshots**. Only then decide whether to rebuild. Deleting the VM, as happened on Wednesday, destroys the disk, the npm cache with the harmful package file and the agent's local logs.
- **Logs are kept for a limited time.** The portal keeps Entra sign-in and audit logs for a limited time that depends on your licence (check the current table). Are they not already sent to Log Analytics or Sentinel? Then export them **at once**. For example, a log is kept for 30 days and you look on day 31. The first day is gone. The same applies to storage, Key Vault and ACR logs.
- **Chain of custody.** Record who collected what, when, from where, with which tool, and the hash of each item. Store evidence in an **immutable** (cannot be changed) storage container with a legal hold.
- **Work on copies.** Study a copy of the snapshot from a separate forensic subscription, never the original.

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

> **War story:** At a past company, a team "cleaned up" a hacked web server by restoring last night's backup over it within 20 minutes. They were proud of the speed. Three weeks later the attacker was back, through the same unpatched plugin (one with no security fix applied). Nobody could tell how they first got in, what they took or whether the backup itself was clean. Restoring fast is good. Restoring fast *before you know what happened* just lets the attacker start again.

> **Boundary check:** platform services such as App Service, Functions and Container Apps give you no disk to snapshot. There, your evidence is the logs you were already sending. Also, snapshots and memory copies contain secrets and personal data. So the evidence store needs stricter access than the systems it came from.

> **Mini-challenge:** VaultPay's new short-lived runners are destroyed after every job. A harmful dependency ran in one last Tuesday. What evidence still exists?

<details><summary>Answer</summary>

Not the machine. What remains is what you exported:

- the pipeline job log (while it is still kept);
- Azure Firewall logs of the blocked outgoing call;
- the internal feed's download record;
- Sentinel sign-in data;
- the SBOM and provenance of what was built;
- the stored package itself in the feed.

With short-lived runners, you give up disk forensics and rely on logs. So outgoing traffic logs and feed logs are part of preparation.

</details>

### Post-incident review: fix the system, not the person

Within five working days of closing, VaultPay holds a **blameless post-incident review**. "Blameless" does not mean "nobody is responsible". Aviation is the model: pilots report near misses without fear, which is a big reason why flying is so safe.

You assume people acted sensibly, given what they knew, what the system allowed and the pressure on them. Then you ask why the system made the wrong action easy.

The platform engineer who deleted the build VM was not careless. The runbook said "rebuild compromised agents". Nobody had written "snapshot first". And 43 people wanted the damage to stop. The fix is the runbook, the training and an Azure resource lock on build agents during an incident, not a telling-off.

A useful review answers five questions:

1. **What happened?** A timeline built from the scribe's log and system logs, not from memory.
2. **What went well?** (Sentinel had the sign-in logs. The secret change, once coordinated, was clean.)
3. **What made it worse?** (No SBOM, no IC, deleted evidence, uncontrolled messages.)
4. **Where did we get lucky?** This is the most important question. VaultPay was lucky that the attacker did not push an image. Luck is a finding.
5. **What will we change?** Every action has **one owner**, a **date** and a **way to check** that it is done.

Here is one action from VaultPay's review, written well: "Add 'isolate and snapshot first' to the build-agent runbook. Owner: platform lead. Due: two weeks. Verified when: in the next quarterly drill, a participant follows the runbook and the snapshot exists."

> **Boundary check:** "blameless" covers honest mistakes made inside a system. It does not cover deliberate harm, or skipping a control on purpose again and again. HR handles those separately. For a SEV1, ask legal how the review should be worded and stored.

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

### Release gates and signing off what is left

A **release gate** is a test that must pass before a change goes live. It turns "we think it's safe" into a yes or a no. Some risk always remains, so someone must accept it openly.

**An everyday example:** a car doesn't leave the workshop until the brakes pass. A small scratch may stay, but the owner is told and agrees.

Set gates before testing starts, while nobody is under pressure:

1. List the harms that matter, such as wrong advice, leaked personal data or an action the user never asked for.
2. For each, set a measure and a pass mark.
3. Say which failures block the release without exception.
4. Name who can accept what remains, by role.
5. Write what you'll watch after release, and what makes you switch the feature off.

This table shows the shape of a gate list, with illustrative numbers.

| Harm | Gate | If it fails |
|---|---|---|
| Harmful advice in attack tests | Under 1%, and none in the worst category | Block |
| Personal data in answers | No case in the test set | Block |
| Answer without a source | Under 5% | Owner may accept, with an end date |

If the date is close and a gate fails, offer choices: a smaller audience, fewer topics, a person who checks answers, or a later date.

An accepted risk needs a reason, an owner and an end date. The owner should be someone with the power to pay for the fix, not the tester.

**The mistake people make:** adding a warning to the screen and calling it a control. A warning doesn't make a harmful answer less harmful.

## Boundaries, trade-offs and traps

Every scan is blind somewhere, and every control costs somebody time.

> [!CAUTION]
> Don't wipe or rebuild affected systems before you keep the evidence you need.

### When to use it

*"My admin console only shows some charts,"* says Amit. *"Does it need all this?"*

*"Monday started in the admin console,"* says Sanjay. *"In a package for a chart."*

- **Everything in this chapter applies to every team that ships software.** The question is how far to go. That depends on the trust boundary and what is behind it.
- **Payment services, identity services and anything in PCI scope** get everything. This means an SLSA Build L3 target, signed images checked at deploy and age-gated dependencies. It also means a separate set of build machines and practice incidents every quarter. A compliance need (PCI DSS, SOC 2, a customer contract that asks for SBOMs) usually decides the timing.
- **Public web apps** (the Angular app and the React admin tools) get strict dependency controls. Their npm package trees are the biggest attack surface, and browser code runs in your customers' sessions. The web app side, including Subresource Integrity (a hash check for scripts) and CSP, is in the React track's [supply-chain section](#react-security/h-supply-chain-node-modules-is-part-of-your-page).
- **Anything that feeds untrusted input to powerful tools**, such as AI agents in CI, needs its own supply-chain and incident playbooks. The Agentic SDLC track covers [agent incident response](#agentic-security/h-incident-response-for-an-agent-that-misbehaved).

### When NOT to use it (or not yet)

Rajesh comes back from a sales meeting. *"They asked for SLSA Level 3. Can we start there?"*

*"Today we can't even say what's inside our 31 images,"* says Meera. *"Let's start with that."*

- **Do not start with SLSA L3 if you have no SBOM and you have long-lived pipeline secrets.** Fix the basics first. A strong build system with a client secret in a variable is a bank safe in a room with the door left open.
- **Do not vendor every dependency** (copy its source into your repo) as a supply-chain control, unless you have a team to maintain it. You will stop getting security fixes. You have moved the trust problem, not solved it.
- **Do not require a manual review of every package update.** With 1,400 npm packages, people approve without looking within a week. For example, 30 updates wait on a Monday. The first one gets five minutes, the last one gets a click. Review *new* packages and *new* publishers. Automate the rest with age gates and checks.
- **Do not build your own signing certificate system** if keyless Sigstore signing tied to your CI identity is enough. VaultPay chose Notation with Key Vault because the CISO wanted keys inside VaultPay's boundary for PCI reasons. A small startup with no such need would be fine with keyless.
- **Do not run incidents from a 40-page document.** A practised one-page checklist is better than a manual nobody has opened.

### Hard boundaries and security traps

*"The image is signed, so it's safe?"* asks Rekha, with the pen ready.

*"It's signed, so it's ours,"* says Anjali. *"Safe is another question."*

- **A signature proves who signed, not that the content is safe.** If the pipeline is taken over, it signs harmful code. The classic example is the 2020 SolarWinds attack: harmful code added during the build shipped inside properly signed updates. Signing, provenance, build separation and source review together make the claim meaningful.
- **An SBOM made from the package file instead of the installed list is wrong.** `package.json` lists what you asked for. The lockfile and the built image show what you got. Create it from the lockfile or, better, from the image.
- **Lockfiles can be poisoned too.** A pull request may change `package-lock.json` to point to a different download URL or integrity hash. That is a supply-chain attack hidden in a file nobody reads. Use a lockfile checker that allows only approved registries and hosts, and summarise lockfile changes in PRs.
- **Dependency confusion.** Your private packages may use names that do not exist on the public registry. Then an attacker can publish a public package with that name and a higher version. Use **scoped** names (`@vaultpay/…`), set the scope to download only from your internal feed, and register your scope on the public registry.
- **Bots with write access are part of the supply chain.** A Dependabot or Renovate setup that auto-merges creates a path with no person in between. It runs from "a stranger published a package" to "it is in main".
- **Secret scanning does not cover everything.** It sees code and some other GitHub content. It does not see pipeline variables, container image layers, wiki pages or chat. For example, a test password on a wiki page can stay there for years. VaultPay also scans images for secrets during the build.
- **Changing keys before scoping warns the attacker.** If they see one password stop working, they use the others faster. Scope, list, then change them all together. The exception: if you see active data theft *right now*, stop it first.
- **Wide access roles on the pipeline identity** turn a build break-in into a subscription break-in. The tooling service principal had Contributor on a whole subscription. Limit pipeline identities to the resource groups they deploy to, and give them `AcrPush`, not `Owner`.
- **Incident channels can leak.** Think of public channels, screenshots in chat and ticket systems open to contractors. Assume the attacker can read anything that is not clearly restricted.

### How to choose: one rule

*"Give me one sentence for the board,"* says Rajesh. *"One that I can say without reading it."* The first sentence is for him.

> **Control the inputs, seal the outputs, practise the response.** Pin and age-gate what comes in. Build it where install scripts cannot reach your keys. Label and sign what comes out. Refuse anything unsigned at the door. Practise the incident before you need it. If you can only do one thing this month, take secrets out of your builds with workload identity federation. It turns the worst supply-chain day into a much smaller one.

> **Mini-challenge:** Rajesh offers money for one control this month: SBOMs, image signing or workload identity federation for pipelines. Which do you choose, and what do you say about the other two?

<details><summary>Answer</summary>

Federation. It removes the thing that month 7's attacker actually took. So the next harmful install script finds nothing worth stealing. SBOMs make the *next* scoping fast, and signing stops fake images. Both come next quarter, in that order. Signing without a separate signing identity gives false comfort.

</details>

## Templates, policies and threat models

Copy them and change them for your own systems. They are filled in for VaultPay.

### Template 1: Secure SDLC gate policy

*"I read the last column first,"* says Rekha. *"A gate without a written exception soon has a secret one."*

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

This treats the pipeline itself as the system being studied, using the method from [Chapter 6](#sec-threat-modeling).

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

*"It's Saturday night, and I see something strange,"* says Amit. *"Do I wake somebody?"*

*"Don't decide that at night,"* says Sanjay. *"Find your column, and read the second row."*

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

Everything below is the general shape VaultPay uses. Product features in this area change quickly. **Property names and task inputs marked "shape only" need checking against the current docs.**

### 1. A federated identity for the pipeline (no client secret)

The push-and-sign job signs in with workload identity federation. The restore-and-test job has no Azure identity at all. Look for the `--subject` line: it says which jobs may sign in.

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

> **Watch out!** The `subject` claim (a field in the token) is the whole security boundary of a federated credential. `repo:vaultpay/payments-api:environment:sign` trusts only jobs that run in the protected `sign` environment of that repo. A subject like `repo:vaultpay/payments-api:pull_request` would trust jobs started by pull requests. In some setups that includes pull requests from forks. Use the narrowest subject you can, and protect the environment with required reviewers.

**Edge cases and exceptions:**

- **Subjects must match exactly.** If you rename the repository or the environment, sign-in fails. The error says no matching federated identity record was found. Update the credential in the same change. (Wildcard matching for GitHub subjects exists as a preview. Check its status.)
- **Federation moves trust. It does not remove it.** Whoever can run a job in the `sign` environment can now act as the identity. So environment protection rules are part of your identity security.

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

The `<full-commit-sha>` placeholders are on purpose. Look up the current commit for each action and pin it. Renovate and Dependabot can keep SHA pins up to date for you. The push-and-sign job runs on a runner with private networking. The registry in section 5 has public access turned off, so a public runner could not reach it. The runner label is VaultPay's own. Check the current docs for how your platform provides hosted runners with private networking.

### 3. npm and NuGet configuration

`.npmrc` in every frontend repo:

```ini
registry=https://pkgs.dev.azure.com/vaultpay/_packaging/npm-internal/npm/registry/
@vaultpay:registry=https://pkgs.dev.azure.com/vaultpay/_packaging/npm-internal/npm/registry/
ignore-scripts=true
audit-level=high
```

One side effect: with `ignore-scripts=true`, `npm run build` still runs the `build` script you named, but skips its `prebuild` and `postbuild` hooks. If a project needs them, call them yourself.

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

`nuget.config` with package source mapping. `VaultPay.*` packages can then only come from the internal feed. This is NuGet's defence against dependency confusion:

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

For repos on Dependabot, use a grouped weekly setup. Dependabot has added a `cooldown` option to delay new versions. Its exact name and fields may change, so treat that block as the general shape only.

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

Add Azure Policy at the management group. Deny container registries with the admin user turned on. Limit AKS clusters to images from `vaultpayprod.azurecr.io` with the built-in "Kubernetes cluster containers should only use allowed images" policy. How policies work is in the Azure Infrastructure track's [governance chapter](#az-governance-policy/h-anatomy-of-a-policy-definition).

### 6. Verifying a signature by hand

During an incident, you want to answer "is this image ours?" with one command:

```bash
# List what's attached to a digest (signatures, SBOMs, attestations)
oras discover vaultpayprod.azurecr.io/payments-api@sha256:3f1c... -o tree

# Verify the Notation signature against VaultPay's trust policy (shape only)
notation verify vaultpayprod.azurecr.io/payments-api@sha256:3f1c...

# Verify GitHub build provenance for the same digest
gh attestation verify oci://vaultpayprod.azurecr.io/payments-api@sha256:3f1c... --owner vaultpay
```

### 7. Hunting with KQL in Microsoft Sentinel

Was the stolen service principal used from anywhere unusual? This query found Monday 16:05. Table and column names are as commonly documented, so check them in your workspace. Watch for two traps:

- Service principal sign-ins only reach the workspace if that log category is turned on in Entra's diagnostic settings.
- Managed identity sign-ins go to a separate table (`AADManagedIdentitySignInLogs`). A search of one table misses the other.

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

Forensics depends on logs you wrote *before* the incident. Every VaultPay service writes structured security events. Each has the caller's identity, the tenant, the object and a correlation ID (a number that links related events). So an investigator can follow one request across services.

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

When the incident runbook says "rotate", the service reads the new secret version without a new deployment. It uses the managed identity, not a stored password:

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

The `ManagedIdentityId` method shown is the newer `Azure.Identity` form. Older versions take the client ID as a string. Check which version you use.

### Security checklist

**Source and secrets**

- [ ] Push protection on for every repository. Bypasses alert the security team.
- [ ] History scanned once, and every secret found is rotated (not just deleted)
- [ ] Branch protection and required reviews on main for every production repo
- [ ] CODEOWNERS (who must review which files) covers pipeline files, lockfiles and infrastructure code

**Dependencies**

- [ ] Lockfiles committed. CI uses `npm ci` and `dotnet restore --locked-mode`
- [ ] `ignore-scripts=true` by default, with a list of allowed exceptions
- [ ] All packages come through the internal feed. Private names are scoped and mapped to the right source.
- [ ] Age gate of 3 to 7 days on bot updates. No auto-merge of major versions, new packages or CI actions.
- [ ] Third-party CI actions and tasks pinned to full commit SHAs

**Build**

- [ ] Short-lived runners. No long-lived self-hosted agents shared between teams.
- [ ] Workload identity federation. No client secrets at all in pipelines.
- [ ] Restore and test jobs have no cloud identity. Signing happens in a separate job.
- [ ] Outgoing build traffic limited to package feeds, registry and identity endpoints

**Artefacts and deploy**

- [ ] SBOM made from the built image for every release and stored as a referrer (linked to the image)
- [ ] Every image signed, with provenance. SLSA Build L2 everywhere, L3 for payments.
- [ ] Deploy by digest. The deploy check verifies signatures (audit first, then deny).
- [ ] ACR admin user turned off, public access turned off, AKS limited to the internal registry

**Detection and response**

- [ ] Defender for Cloud alerts sent to an on-call team, not a mailbox
- [ ] Entra, ACR, Key Vault and storage logs in Sentinel, kept long enough for an investigation
- [ ] An SBOM search that answers "where is package X version Y running?" in minutes
- [ ] IC team trained. Severity table, first-hour runbook and notification decision log published.
- [ ] A practice incident every quarter, including one where you assume the identity system is taken over
- [ ] Post-incident reviews within 5 days. Actions have owners and are checked.

## War stories

Three teams, and each one did something sensible. Look for the moment when it wasn't enough.

> **War story: the worm in the registry.** In 2025, npm saw harmful code that spread by itself (a worm). Attackers took over maintainer accounts and published poisoned versions. Their install scripts collected tokens from developers' machines and CI. Then they used any stolen npm publish tokens to publish poisoned versions of *other* packages. Teams that ran `npm install` with open version ranges and had publish tokens in CI were victims and, for a short time, also spread it. The teams that came through without trouble had three things in common. They used `npm ci` from lockfiles. They ran no install scripts by default. And they had no long-lived publish tokens in CI (they used short-lived publishing with provenance instead). Check the public reports for details. The lesson does not depend on them.

> **War story: the signed image that wasn't ours.** A payments company (not VaultPay) was proud that it checked signatures at deploy time. During a planned exercise, the red team managed to run code in a build job through a harmful test data file. They simply ran the signing step themselves, because every step of that job could use the signing key. The admission controller (deploy checker) accepted their image, because its signature was fully valid. The fix was in the design, not the cryptography. They made a separate signing job with its own identity, which starts only after tests pass. Its provenance records which source commit was built. Before that, "signed" had really meant "built somewhere near our keys".

> **War story: the 3 a.m. rotation that locked out the responders.** During an incident with stolen passwords, an engineer cancelled all sessions for every admin in the tenant to "kick the attacker out". It worked. It also kicked out every responder. The only accounts that could get back in were the two break-glass accounts. Their FIDO2 keys (physical sign-in keys) were in a safe in an office nobody could reach until morning. Containment needs a plan, not a quick reaction. Decide who stays signed in, test break-glass access every quarter, and keep the emergency steps where responders can reach them. Break-glass design is covered in the [Tier 3 interview bank](#sec-interview-tier3).

## Interview corner

Practise explaining your pipeline checks and your first hour of an incident. Then compare with the model answer.

**Q1. What's the difference between SCA and an SBOM, and why do you need both?**

SCA (software composition analysis) is a *scanner*. It compares your dependencies with databases of known flaws and tells you which have known CVEs, usually on each PR and every night.

An SBOM is an *inventory*. It is a signed, versioned list of every component in one particular build output, stored with that output.

You need both because they answer different questions at different times. SCA answers "does what I am about to ship have known flaws?". Months later, the SBOM answers "a new warning just arrived: which of the 31 images in production contain this component, and where?" without building or scanning again.

A strong answer adds that SCA cannot catch a new harmful version that has no warning yet. That is where lockfiles, age gates and install-script control help.

**Q2. You enforce image signing at admission. An attacker compromises a build step. Are you safe?**

Not necessarily. Signing proves *who* signed, not that *what* was signed is safe. If the taken-over step can reach the signing identity, it can sign its own code, and the deploy check accepts it. You need three things:

- the signing identity kept away from build steps (a separate job with its own federated identity and narrow Key Vault rights);
- provenance that records the source commit and build system (SLSA Build L2 or L3);
- a deploy check that checks provenance as well as the signature.

Then the attacker needs a harmful commit that passes review. That is a different and harder attack.

**Q3. Walk me through the first hour of a security incident.**

Declare early. Name an incident commander, a technical lead and a scribe, in a private channel. Preserve before you change anything: snapshot, capture short-lived data, export logs.

Scope with data (SBOM, sign-in logs, resource logs). List every password and key the affected system could reach. Contain them all in one coordinated step, so the attacker cannot move to one you missed.

Tell the legal team early, because notification deadlines (such as GDPR's 72 hours for personal data breaches) may already be running. Send one approved short statement, and stop everyone else from replying in writing.

Interviewers listen for three things. You do not start by deleting the affected machine. You do not change one secret at a time. And you know who decides on notification.

**Q4. A developer says "pinning versions means we never get security fixes". How do you respond?**

They are half right. Pinning without automatic updates is how you end up running a four-year-old library with ten known CVEs. The answer is **pin, plus automatic updates with checks**.

Lockfiles make every build the same and stop surprise upgrades. Dependabot or Renovate keep suggesting updates. An age gate of a few days skips most harmful releases, which are usually found quickly. Security patches with green builds can merge automatically. Major versions and new packages get a human review.

You get both stable and fresh, and every change is a diff (a list of changes) you can review.

**Q5. How do you run a blameless post-incident review without letting people off the hook?**

Blameless means you treat people's actions as sensible, given the information, tools and pressure at the time. You ask why the system made the harmful action easy. It does not mean nobody is accountable. Accountability moves to the **actions**: each has one owner, a date and a way to check it.

VaultPay's engineer who deleted the build VM followed a runbook that said "rebuild compromised agents". The finding is the runbook. The actions are "add snapshot-first to the runbook", "train the IC team" and "lock build agents during incidents".

Ask "where did we get lucky?" directly, because luck hides the next incident.

## Check your understanding

1. **Why didn't SCA catch `fmt-currency-lite 3.4.2` on Monday?**

<details><summary>Answer</summary>

SCA compares dependencies with known warnings, and the warning did not exist until Tuesday. New harmful versions need lockfiles, an age gate, no install scripts and build separation.

</details>

2. **What happens if a signed image is referenced by tag, and the tag is later moved to an unsigned image?**

<details><summary>Answer</summary>

New pods are refused at deploy time. But a container restart that downloads the tag again can run the unsigned image with no check at all. Deploy by digest.

</details>

3. **For a small startup with no PCI scope: keyless Sigstore signing or Notation with a Key Vault certificate?**

<details><summary>Answer</summary>

Keyless, tied to the CI identity, is usually enough and avoids running your own certificate system.

</details>

4. **A build agent shows signs of compromise. Name the first thing you do to the machine.**

<details><summary>Answer</summary>

Cut it off with a network rule and snapshot it. Do not delete or rebuild it until the evidence is saved and scoping is done.

</details>

5. **Why change every password and key the agent could reach all together, not one at a time?**

<details><summary>Answer</summary>

Changing one tells a watching attacker that you noticed. They move to one you have not listed yet. List everything first, then change them together, unless data is leaving right now.

</details>

6. **What does SLSA Build L3 add over L2?**

<details><summary>Answer</summary>

Builds are separated from each other, and signing keys are out of reach of build steps. So a taken-over step cannot fake provenance. Neither level confirms that the dependencies used by the build are safe.

</details>

## Key takeaways

- **Most of your production code was written by others.** Treat dependencies, base images and CI actions as places you can be attacked, and give them owners and controls.
- **SCA finds known flaws. It cannot find tomorrow's harmful release.** For that you need lockfiles, `npm ci`, no install scripts by default, an internal feed and an age gate.
- **Get secrets out of builds.** Workload identity federation and separate jobs turn a harmful `postinstall` from a subscription break-in into a harmless event.
- **Label, seal and record every build output:** an SBOM from the built image; a signature from a separate signing identity; provenance from the build system. Deploy by digest and refuse anything unsigned.
- **SLSA levels say how far you can trust a build.** Hosted, short-lived builds with platform-signed provenance (L2) are a realistic goal for everyone. Use L3 for payment services.
- **Incident response is teamwork with fixed roles.** The roles are an incident commander, a technical lead, a scribe, a communications lead and legal. Use one private channel and one approved message.
- **Preserve, scope, then contain all together.** Do not delete the crime scene, and do not change passwords one at a time while the attacker watches.
- **Notification deadlines are real.** Before you need it, know which rules may apply, who decides and where the decision log is.
- **Review without blame, but with clear actions,** and always ask where you were lucky.

> 🔗 **Frontend implementation:** for supply-chain defences in the browser, see the React track's [React2Shell section](#react-security/h-react2shell-what-the-advisory-taught) and [supply-chain checks in CI](#react-security/h-9-supply-chain-checks-in-ci). They cover Subresource Integrity, CSP and what the React2Shell warning taught about server-side web frameworks.

> 🔗 **Deep dive:** for agents in your pipeline, see the Agentic SDLC track's [agent security chapter](#agentic-security). It covers prompt injection through issues, the MCP server supply chain and agent incident response. For the incident playbook for microservices, see the Services track's [incident response playbook](#services-security/h-first-stop-the-bleeding-the-incident-response-playbook). For governance and proof for auditors, see Enterprise Architecture's [continuous compliance](#ea-governance/h-continuous-compliance-and-evidence).

## Next steps

- [Chapter 4 · Eliminating secrets: managed identities, workload identity and Key Vault](#sec-managed-identity)
- [Chapter 6 · Practical threat modelling with STRIDE](#sec-threat-modeling)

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
