---
title: The VaultPay story and cross-link map
track: Security and Identity
date: 2026-12-02
summary: The premise, cast, crisis map and identity estate behind a story-driven security and identity masterclass, plus a map of where every app-specific security topic lives on this site and what this track centralises.
---

## In short

This track teaches **security and identity architecture**: OAuth 2.0 and OpenID Connect, Microsoft Entra ID and Entra External ID, managed identities and workload identity federation, Key Vault, Zero Trust networking, STRIDE threat modelling, and the OWASP Top 10 lists for web, API and LLM applications. It's taught through one story. You're the new principal security and identity architect at **VaultPay**, a fintech that has just leaked a secret, leaked a merchant's invoices, and promised an auditor it will be ready in six months.

This track is the **single source of truth for security on the site**. Other tracks keep the code that belongs to their framework: the Angular interceptor, the React sanitiser, the APIM policy for an AI gateway. This page maps exactly where each of those lives, and what this track explains once so the others don't have to.

Every chapter follows the same loop: a breach or audit failure, the protocol step by step, the boundaries and traps, copy-paste templates, and the Entra and Azure implementation. You'll finish able to pick the right OAuth flow in ten seconds, run a threat model in an hour, and defend both in front of a QSA or an interview panel.

## Week 1: the email, the invoice and the clock

### Monday, 08:52: "I think this is yours"

You've been at VaultPay for exactly fifty-two minutes. Your laptop is still installing updates when Mukund Saran, the CISO, puts his phone face up on your desk.

The email is polite, which somehow makes it worse. A security researcher writes that while reviewing forks of VaultPay's public merchant SDK on GitHub, they found a file called `appsettings.Development.json` in an old commit. It contains a connection string for an Azure Storage account, account key included. They tested nothing beyond confirming the account name resolves. They'd like to know where to report it properly, and whether VaultPay has a disclosure policy.

"Does it work?" you ask.

Mukund has already checked. "It works. It's the receipts account. Every receipt image every merchant has ever uploaded. Names, addresses, card last-fours on the printed slips."

The commit is fourteen months old. Keshav Nanda, a backend developer, pushed it while testing the SDK's sample app against a real environment, noticed within an hour, and pushed a second commit deleting the file. The repository looked clean. But Git keeps history, and a community fork taken in that hour kept it too.

Keshav is in the room by 09:20, pale. You say the first useful thing of your tenure: "This isn't on you. A system where one keystroke can publish a production key to the internet is a system problem. We're going to fix the system."

Here's how a fourteen-month-old mistake survives a delete:

```mermaid
sequenceDiagram
  autonumber
  participant K as Keshav laptop
  participant GH as GitHub public SDK repo
  participant F as Community fork
  participant R as Researcher
  participant SA as Receipts storage account
  K->>GH: git push commit a1 adds appsettings.Development.json with AccountKey
  F->>GH: Fork taken within the hour, history copied
  K->>GH: git push commit a2 deletes the file
  Note over GH,F: The file is gone from main but commit a1 still exists in both histories
  R->>F: Reviews fork history months later
  R->>SA: HEAD request with the account name only
  SA-->>R: 200 OK, the account exists
  R->>K: Responsible disclosure email to security inbox
```

By 11:00 the key is rotated, and the logs show a single anonymous read in fourteen months. You'll learn later that "only one read we can see" is a sentence auditors hate, because it depends on how long you kept the logs.

### Wednesday, 15:30: the merchant who saw someone else's invoices

On Wednesday, support escalates a ticket with the subject line "Is this a joke?"

The finance manager at a regional chain of garden centres, one of VaultPay's merchants, opened an invoice in the web app, copied the link to send to a colleague, and mistyped one digit. The page loaded fine. It was an invoice. It just wasn't theirs. It belonged to a dental practice two hundred miles away: amounts, line items, the practice's bank details for remittance.

Revati Dixit's team owns the invoices API. She has the bug reproduced before you've finished reading the ticket.

```mermaid
sequenceDiagram
  autonumber
  participant B as Garden centre browser
  participant API as Invoices API
  participant DB as Invoices database
  B->>API: GET /api/v1/invoices/10442 with Authorization Bearer token for merchant 311
  API->>API: Validate token signature and expiry, OK
  API->>DB: SELECT invoice WHERE id is 10442
  DB-->>API: Invoice 10442 belongs to merchant 587
  API-->>B: 200 OK with the dental practice invoice
  Note over API: The token proved who the caller is. Nobody checked whether this invoice is theirs.
```

"We check the token on every call," Revati says, and she's right. Authentication was perfect. **Authorisation** was missing: nothing compared the invoice's merchant with the caller's merchant. It's the number one item on the OWASP API Security Top 10, **Broken Object Level Authorization (BOLA)**, and invoice IDs were sequential integers, which turned a typo into a walk through everyone's books.

Brijesh Talwar, the CEO, phones the dental practice himself that evening. They're gracious. The garden centre isn't: they'd like to know, in writing, what else VaultPay doesn't check.

### Thursday, 10:00: Usha's calendar

On Thursday, Usha Raman, the compliance and audit manager, books the boardroom for an hour and fills it with one slide.

"SOC 2 Type II fieldwork starts in six months," she says. "Type II means the auditor tests that our controls *operated* over a period, not that they exist on the day. Our observation window should have started already. And because we store and move card data for merchants, our QSA wants to scope a PCI DSS v4.0.1 assessment in the same quarter. The future-dated requirements in v4 have been mandatory since 31 March 2025, so there's no grace period left to lean on."

Brijesh doesn't need the detail. "Three enterprise deals are waiting on that SOC 2 report. One of them is the largest contract we've ever been offered. What do I tell them?"

Shobha Venkat, the CTO, answers before you can. "That we've hired someone to make identity boring." Everyone looks at you.

Here's the week as it'll be remembered:

```mermaid
timeline
  title Week 1 at VaultPay
  Monday : Researcher reports a storage key in a public SDK fork : Key rotated by 11.00
  Tuesday : Inventory starts, nobody knows how many secrets exist
  Wednesday : A merchant reads another merchant's invoice by changing one digit
  Thursday : SOC 2 Type II fieldwork in six months, PCI DSS scoping the same quarter
  Friday : Three rules on the whiteboard
```

### Friday: what you write on the whiteboard

On Friday afternoon you get everyone who matters into one room: Shobha, Mukund, Usha, Revati, Keshav, Aniket Pawar who owns Entra and every app registration, and Sonal Gokhale who leads the iOS and Android apps.

You draw VaultPay's estate as you understand it after four days. It takes the whole whiteboard, and half the arrows have question marks. Then you write three lines underneath.

> 1. **Identity, not secrets.** If a human can read a credential, assume it will leak. Services prove who they are with managed identities and federation, not keys in files.
> 2. **Authorise every object, not just every endpoint.** A valid token answers "who are you?". It never answers "may you see invoice 10442?". Code must ask that question every time.
> 3. **Evidence, not promises.** Every control we add must leave proof an auditor can test months later: a policy, a log, a pipeline gate.

Mukund adds a fourth in the corner, smaller: **Blameless, but not consequence-free.** "Keshav didn't cause this," he says. "We did, by letting it be possible. The consequence is that we make it impossible."

Aniket raises his hand. "Before we start: I've counted 63 app registrations. Eleven have secrets that never expire. Four belong to people who've left."

That's month 1's problem. You write it on the board and draw a box around it.

> **Aha!** Both week-1 incidents were *successful* authentications. The storage key authenticated perfectly; so did the garden centre's token. Most breaches don't break the lock. They use a key that should never have existed, or open a door the key was never meant to open.

## The premise

### What VaultPay is

VaultPay sells payments and expense management to small and medium-sized businesses: card acceptance, invoicing, expense cards for staff, receipt capture and payouts. It's six years old, profitable in two of its markets, and growing fast enough that security has been "next quarter's project" for three years.

| Part of the estate | What it is | Why it matters to security |
|---|---|---|
| **Merchant web app** | An Angular SPA used by merchants' finance teams | Where tokens lived in `localStorage` and the CSRF and XSS findings land |
| **Admin tools** | React apps for VaultPay's support, risk and finance staff | High-privilege users; staff and merchants shared one tenant |
| **Mobile apps** | iOS and Android apps for merchants' employees: expense cards, receipt photos | Used the password grant (ROPC) until month 2 |
| **Backend** | 20 .NET microservices on Azure: invoices, payouts, ledger, receipts, cards, notifications and more | Passed users' tokens straight through; 140 secrets in pipelines |
| **Data** | Azure SQL, Cosmos DB, Blob Storage for receipts, Service Bus between services | The SQL server had a public endpoint; the receipts key leaked |
| **AI expense assistant** | A chat assistant that reads receipts and answers spending questions | Arrives in month 6, and can issue refunds |
| **Card data** | Card numbers handled through a tokenising payment processor, with a few legacy flows | Drives the PCI DSS scope and the QSA's questions |

VaultPay's numbers, all illustrative:

| Measure | Value |
|---|---|
| Merchants | About 18,000 |
| Monthly active users | About 95,000 merchant staff, 400 VaultPay staff |
| Payments processed per month | About £600 million |
| Engineers | 70, in eight teams |
| Security team at the start | Mukund, one analyst, and now you |

### Why security needs one source of truth

Before this track, security on this site lived in a dozen places. The Angular track explains XSRF interceptors. The React track explains DOMPurify and the BFF. The Services track explains managed identity for a food-delivery start-up. The Azure Infrastructure track explains private endpoints and WAF rule sets. Each one is right for its context, and each one explains OAuth slightly differently.

That's what VaultPay's codebase looked like too: twenty services, twenty slightly different ideas of what a valid token is. The fix for both is the same. **Explain the protocol once, centrally, and let each implementation link to it.** This track owns the *why* and the *which*: which flow, which token, which identity, which threat. The other tracks own the *how* in their framework, and this page tells you where.

### What this track is not

- **Not a framework tutorial.** You won't find a full Angular interceptor or React sanitiser here. You'll find what they must achieve, and a link to the code.
- **Not a compliance manual.** SOC 2 and PCI DSS appear because they force decisions. Usha's world of evidence, scoping and control mapping gets its depth in the Enterprise Architecture track.
- **Not an attacker's handbook.** Exploits appear only as the vulnerable pattern, a simple payload shape and the fix. That's enough to recognise the bug and prove the repair.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Brijesh Talwar** | CEO | The week-1 phone call to the dental practice; the board update in month 7 | Three enterprise deals that depend on a clean SOC 2 Type II report |
| **Shobha Venkat** | CTO | Funding the identity programme; the "no exceptions" rule for new services (Ch 4) | Shipping features without a second week like week 1 |
| **Mukund Saran** | CISO; owns the audits and the risk register | The risk register (Ch 6), the pen-test readout (Ch 7), the incident commander seat (Ch 9) | Fewer risks he has to accept on paper, and evidence for the ones he does |
| **Keshav Nanda** | Backend developer | The leaked connection string (week 1, Ch 4); later the strongest advocate of push protection | Never being the person in that email again, and making sure nobody else is |
| **Revati Dixit** | API team lead; owns the invoices API | The BOLA fix (Ch 3, Ch 7), the SSRF fix in the receipt fetcher (Ch 7) | Authorisation that's impossible to forget, not just easy to remember |
| **Aniket Pawar** | Identity engineer; owns Entra, app registrations and External ID | The tenant split (Ch 3), workload identity federation (Ch 4), Conditional Access | Fewer app registrations, zero secrets that never expire, and no tokens without an owner |
| **Sonal Gokhale** | Mobile lead, iOS and Android | Retiring ROPC for auth code with PKCE (Ch 2) | Sign-in that's secure and doesn't drop half her users at the login screen |
| **Usha Raman** | Compliance and audit manager | The six-month clock; the SOC 2 and PCI evidence map (every chapter's "Auditor's view") | Controls that produce evidence on their own, without a spreadsheet the week before fieldwork |
| **You** | VaultPay's principal security and identity architect | Every chapter | Decisions that remove whole classes of bug, not one bug at a time |

And the people outside VaultPay, all described by role:

| Who | Role in the story |
|---|---|
| **A security researcher** | Finds the storage key in a public fork in week 1, and reports it responsibly |
| **The garden-centre finance manager** | Mistypes an invoice number and finds the BOLA bug for everyone |
| **An external penetration tester** | Arrives in month 5 with six findings and a polite, devastating report (Ch 7) |
| **The SOC 2 auditor** | Tests whether controls operated over the observation window, not whether they exist today |
| **The QSA** | PCI DSS Qualified Security Assessor; asks where card data flows and who can reach it |

> **Watch out!** Keshav appears in the first and fourth chapters because he made the commit. He doesn't appear as the villain. If your post-incident review produces a name instead of a control, you'll get the same incident again with a different name.

## The crisis map

Every chapter opens with a breach, a near miss or an audit failure. Here's the whole map, in story order:

| Ch | Stage | The breach or audit failure | What it forces |
|---|---|---|---|
| [1](#sec-tokens) | Week 1 | A developer pastes a token into jwt.io, sees the claims, and the service trusts them without validating the signature. A long-lived token for an employee who left can't be revoked. | JWT anatomy, signatures and JWKS, the validation checklist, short lifetimes and revocation |
| [2](#sec-oauth-flows) | Week 2 | Sonal's mobile app collects passwords and uses the password grant (ROPC). The Angular SPA keeps tokens in `localStorage`. Services pass the user's token straight to downstream services. | Authorisation code with PKCE, the BFF pattern, client credentials, on-behalf-of, device code, and which flows to retire |
| [3](#sec-entra-authz) | Month 1 | Merchants and staff share one tenant. A multi-tenant app doesn't validate `tid`. Roles explode to 212 app roles, and "can this user see this invoice?" needs fine-grained logic. | Workforce vs external tenants, Entra External ID, multi-tenant validation, app roles, Conditional Access, RBAC vs ABAC vs ReBAC |
| [4](#sec-managed-identity) | Month 2 | Keshav's leaked connection string turns out to be one of 140 secrets in pipelines, app settings and wikis. | Managed identities, workload identity federation for CI/CD, Key Vault with RBAC, rotation for the secrets that must remain |
| [5](#sec-zero-trust) | Month 3 | The network is flat. The SQL server has a public endpoint. "Internal" services trust each other by IP address. | Private endpoints, WAF at the edge, APIM token validation, segmentation, service-to-service identity and where mTLS is worth it |
| [6](#sec-threat-modeling) | Month 4 | Instant payouts is three weeks from launch, and nobody has asked how it could be abused. | A 60-minute STRIDE session, data flow diagrams, trust boundaries, and a complete filled-in model |
| [7](#sec-owasp-web-api) | Month 5 | The pen test: BOLA on invoices, SSRF in the receipt-image fetcher reaching the metadata endpoint, CSRF, stored XSS in merchant notes, a CORS wildcard, and MD5 password hashes in a legacy table. | The OWASP Top 10:2025 and API Security Top 10 2023, each with the exploit pattern and the fix |
| [8](#sec-owasp-llm) | Month 6 | The AI expense assistant is prompt-injected through text hidden in a receipt image. It has the tools to issue refunds. | The OWASP Top 10 for LLM Applications 2025, excessive agency, and an AI defence map |
| [9](#sec-devsecops) | Month 7 | A compromised npm package reaches a build. Container images are unsigned, there's no SBOM, and the incident response is chaos. | SBOM, SLSA, signing, secret scanning and push protection, dependency policy, incident response and breach communication |
| [I–III](#sec-interview-tier1) | Any time | The interview loop for VaultPay's next security hire, and for yours | Three tiers of questions with model answers and CISO follow-ups |

The same crises, laid out in time:

```mermaid
timeline
  title VaultPay's road to SOC 2 Type II and PCI DSS
  Week 1 : Storage key in a public fork : BOLA on invoices : Tokens trusted without signature checks
  Week 2 : Mobile ROPC and tokens in localStorage : User tokens forwarded between services
  Month 1 : One tenant for merchants and staff : 212 app roles and a missing tid check
  Month 2 : 140 secrets in pipelines
  Month 3 : Flat network and a public SQL endpoint
  Month 4 : Instant payouts with no threat model
  Month 5 : The pen-test report
  Month 6 : A receipt image injects the AI assistant
  Month 7 : A poisoned npm package and an incident without a commander
```

Mukund keeps a risk register, and in week 1 he plots every known issue on it. The axes are his estimates: how likely an attacker is to find it, and how bad it would be. Everything in the top-right quadrant gets fixed before fieldwork.

```mermaid
quadrantChart
  title VaultPay risk register in week 1, illustrative
  x-axis Hard to exploit --> Easy to exploit
  y-axis Low impact --> High impact
  quadrant-1 Fix before fieldwork
  quadrant-2 Plan and monitor
  quadrant-3 Accept with evidence
  quadrant-4 Quick wins
  BOLA on invoices: [0.92, 0.88]
  Leaked storage key: [0.75, 0.9]
  Public SQL endpoint: [0.55, 0.85]
  ROPC in mobile app: [0.45, 0.6]
  Tokens in localStorage: [0.5, 0.65]
  Secrets that never expire: [0.4, 0.75]
  MD5 password hashes: [0.3, 0.7]
  CORS wildcard: [0.7, 0.4]
  Missing security headers: [0.8, 0.25]
  Shared tenant for merchants: [0.35, 0.55]
```

> **Auditor's view:** A risk register isn't a list of things you're worried about. It's a record of decisions: who accepted which risk, until when, and with what compensating control. Usha's first request to Mukund is to add an owner and an expiry date to every row. The Enterprise Architecture track's [risk register template](#ea-governance/h-template-5-risk-register-entry) is the one VaultPay adopts.

## VaultPay's identity estate, before and after

This is the whiteboard from Friday of week 1, cleaned up. Every red flag on it becomes a chapter.

### Before: one tenant, many secrets, one flat network

```mermaid
flowchart LR
  subgraph clients["Clients"]
    spa["Angular SPA<br/>tokens in localStorage"]
    mob["Mobile apps<br/>password grant"]
    adm["React admin tools<br/>staff, no MFA policy"]
  end
  ten["Microsoft Entra ID<br/>one tenant for staff and merchant guests"]
  svc["Container Apps<br/>20 services, user token forwarded"]
  sql["Azure SQL<br/>public endpoint, SQL logins"]
  blob["Blob Storage receipts<br/>account key in Git history"]
  sb["Service Bus<br/>connection strings everywhere"]
  kv["Key Vault<br/>rarely used, access policies"]
  gha["GitHub Actions pipelines<br/>140 stored secrets"]
  spa --> ten
  mob -->|"username and password"| ten
  adm --> ten
  spa -->|"bearer token"| svc
  mob -->|"bearer token"| svc
  svc -->|"password in config"| sql
  svc -->|"account key"| blob
  svc -->|"shared access key"| sb
  gha -->|"client secret"| svc
  svc -.->|"sometimes"| kv
```

Read it as a list of findings:

| Finding | Where you can see it | Chapter |
|---|---|---|
| Tokens decoded and trusted without signature checks, no revocation plan | Inside the services | [Ch 1](#sec-tokens) |
| ROPC on mobile, tokens in `localStorage`, user tokens forwarded downstream | The client arrows and the service arrows | [Ch 2](#sec-oauth-flows) |
| Staff and merchants in one tenant, no `tid` validation, roles explode | The Entra box | [Ch 3](#sec-entra-authz) |
| Passwords, account keys and connection strings in config and pipelines | Every arrow labelled with a key | [Ch 4](#sec-managed-identity) |
| Public data endpoints, trust by network location | SQL, Blob Storage and the flat service tier | [Ch 5](#sec-zero-trust) |
| No threat model, no OWASP baseline, no AI controls, no supply-chain evidence | Not visible on the diagram at all, which is the point | [Ch 6](#sec-threat-modeling) to [Ch 9](#sec-devsecops) |

### After: two tenants, no secrets, private by default

By month 7, the same estate looks like this:

```mermaid
flowchart LR
  merch["Users<br/>merchant staff"]
  staff["VaultPay staff<br/>managed devices"]
  ext["Entra External ID<br/>external tenant for merchants"]
  wf["Microsoft Entra ID<br/>workforce tenant, Conditional Access, PIM"]
  fd["Azure Front Door<br/>WAF with DRS 2.2"]
  bff["Web BFF<br/>HttpOnly session cookie"]
  apim["Azure API Management<br/>validate-jwt, rate limits"]
  svc["Container Apps<br/>20 services, object-level checks"]
  mi["Managed Identity<br/>one per service"]
  kv["Key Vault<br/>Azure RBAC, private"]
  pe["Private Endpoint<br/>Azure SQL and Blob Storage"]
  gha["GitHub Actions<br/>workload identity federation"]
  def["Defender for Cloud<br/>posture and alerts"]
  merch -->|"sign in, auth code with PKCE"| ext
  staff -->|"sign in, phishing-resistant MFA"| wf
  merch --> fd
  fd --> bff
  fd --> apim
  bff --> apim
  apim --> svc
  svc --> mi
  mi -->|"token, no secret"| kv
  mi -->|"token, no secret"| pe
  gha -->|"federated token"| wf
  def -.->|"watches"| svc
```

The shape of the change, in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| Who signs in where | Staff and merchants in one tenant | Staff in the workforce tenant; merchants in an External ID external tenant | [Ch 3](#sec-entra-authz) |
| Browser tokens | Access tokens in `localStorage` | A BFF holds tokens server-side; the browser holds an `HttpOnly`, `Secure`, `SameSite` cookie | [Ch 2](#sec-oauth-flows) |
| Mobile sign-in | ROPC: the app collects the password | Authorisation code with PKCE in the system browser, through MSAL | [Ch 2](#sec-oauth-flows) |
| Service-to-service | User token forwarded everywhere | Each hop gets its own audience: OBO where the user matters, client credentials with managed identity where it doesn't | [Ch 2](#sec-oauth-flows), [Ch 4](#sec-managed-identity) |
| Secrets | 140 in pipelines and config | Managed identities and federation; Key Vault for the handful that must remain, rotated | [Ch 4](#sec-managed-identity) |
| Network | Flat, public SQL, trust by IP | Private endpoints, WAF at the edge, APIM validation, identity on every call | [Ch 5](#sec-zero-trust) |
| Object access | Endpoint-level checks only | Every query scoped by the caller's merchant; ReBAC for shared invoices | [Ch 3](#sec-entra-authz), [Ch 7](#sec-owasp-web-api) |
| New features | Ship, then hope | A STRIDE session before every high-risk change | [Ch 6](#sec-threat-modeling) |
| AI assistant | Can refund on request | Refunds need a human approval and a scoped tool identity | [Ch 8](#sec-owasp-llm) |
| Supply chain | Unsigned images, no SBOM | Signed images, SBOMs, push protection, dependency policy | [Ch 9](#sec-devsecops) |

### The identity model as data

Aniket's favourite whiteboard isn't the architecture. It's the model of who belongs where, because almost every authorisation bug at VaultPay was a mistake in one of these relationships.

```mermaid
erDiagram
  WORKFORCE_TENANT ||--o{ STAFF_USER : contains
  EXTERNAL_TENANT ||--o{ MERCHANT_USER : contains
  MERCHANT_ORG ||--o{ MERCHANT_USER : employs
  MERCHANT_ORG ||--o{ INVOICE : owns
  APP_REGISTRATION ||--o{ APP_ROLE : defines
  STAFF_USER }o--o{ APP_ROLE : "assigned"
  MERCHANT_USER }o--o{ APP_ROLE : "assigned"
  SERVICE ||--|| MANAGED_IDENTITY : "runs as"
  MANAGED_IDENTITY }o--o{ AZURE_ROLE : "granted"
  INVOICE {
    string invoiceId
    string merchantOrgId
    decimal amount
  }
  MERCHANT_USER {
    string objectId
    string merchantOrgId
  }
```

The BOLA bug is visible in this picture once you know where to look. An invoice belongs to a merchant organisation. A merchant user belongs to a merchant organisation. The API checked neither side of that join.

> **Aha!** App roles answer "what kind of thing may you do?" ("Finance approver"). They can't answer "which invoices?". That needs data: the relationship between the user, the organisation and the object. [Chapter 3](#sec-entra-authz) is where RBAC stops and ABAC or ReBAC starts.

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The breach or audit failure<br/>what went wrong, with numbers"]
  s2["2 · The protocol, step by step<br/>exact HTTP, analogies, diagrams"]
  s3["3 · Boundaries and traps<br/>when, when not, where it breaks"]
  s4["4 · Templates and threat models<br/>copy-paste, filled in for VaultPay"]
  s5["5 · Entra and Azure<br/>.NET, Bicep, APIM, az CLI"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next audit finding"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The breach or audit failure** | The breach or audit failure | Why would anyone need this? | A VaultPay incident with timestamps, numbers and dialogue |
| **2 · The protocol** | The protocol and mechanism, step by step | What actually goes over the wire? | Plain English, an analogy, and sequence diagrams that show real paths, parameters and headers |
| **3 · Boundaries** | Boundaries, trade-offs and traps | When should I use it, when not, and how does it fail? | Client type, trust boundary and compliance triggers; deprecated options; the traps that catch senior engineers; one "how to choose" rule |
| **4 · Templates** | Templates, policies and threat models | What can I paste into my own work on Monday? | STRIDE tables, validation checklists, role matrices and Zero Trust rules, filled in for VaultPay |
| **5 · Implementation** | Microsoft Entra and Azure implementation | How do I build it? | C# with `Microsoft.Identity.Web` 4.x and `Azure.Identity`, configuration, APIM policies, Bicep and az CLI |

Every chapter then closes with a security checklist, two or three war stories, an interview corner, key takeaways and sources.

Step 3 is where this track earns its keep. Most security guides tell you what a flow is. Interviews, design reviews and audits are won or lost on when you *shouldn't* use it, and on the trap you didn't see.

You'll meet these callouts throughout:

> 🔗 **Deep dive:** The topic is covered in depth on another track. This track explains how it fits the security picture, then links to the exact section.

> 🔗 **Frontend implementation:** The browser-side code lives in the Angular or React track. This track explains the protocol; that one shows the interceptor or the component.

> **Attacker's view:** How the weakness looks from outside, at the level you need to recognise it and test your fix.

> **Auditor's view:** What a SOC 2 auditor or a QSA asks about this control, and what evidence satisfies them.

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that catches experienced teams.

> **Try this yourself:** A small exercise for your own tenant or subscription.

> **Mini-challenge:** A design question, with the answer folded underneath.

> **War story:** A short incident and what it taught.

The VaultPay incidents are illustrative. They're the kinds of failure that happen on real systems, told through one company. The protocols, standards and Azure services are real. Standards and products move: RFC 9700 (the OAuth 2.0 Security Best Current Practice) was published in January 2025, the browser-based apps guidance became RFC 10017 in August 2026, and OAuth 2.1 is still an Internet-Draft at the time of writing. Check the current docs before you build.

## The cross-link map

This track has one rule above all others: **explain security once, here, and link to the code where it lives.** When a chapter touches something another track already implements, it does three things:

1. It explains the protocol, the threat and the decision.
2. It doesn't rebuild the framework code.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Frontend implementation:** The Angular interceptor that attaches the XSRF header is in [Angular Ch 9 · CSRF and XSRF tokens: the secret handshake](#ng-http/h-csrf-and-xsrf-tokens-the-secret-handshake).

Here's which tracks feed which parts of this one:

```mermaid
flowchart LR
  subgraph here["Security and Identity track"]
    c13["Chapters 1 to 3<br/>tokens, flows, Entra"]
    c45["Chapters 4 and 5<br/>secrets and Zero Trust"]
    c69["Chapters 6 to 9<br/>threats, OWASP, supply chain"]
  end
  ng["Angular track<br/>interceptors, XSRF, CSP"]
  re["React track<br/>XSS, CSP, BFF, React2Shell"]
  sv["Services track<br/>identity per service, gateways"]
  az["Azure Infrastructure track<br/>network, policy, WAF"]
  ag["Agentic SDLC and AI Playbook<br/>agents and LLM guards"]
  dp["Design Patterns and EA<br/>gatekeeper, governance"]
  ng -.->|"browser code"| c13
  re -.->|"browser code"| c13
  sv -.->|"service code"| c45
  az -.->|"infrastructure code"| c45
  ag -.->|"AI guard code"| c69
  re -.->|"supply-chain checks"| c69
  dp -.->|"patterns and evidence"| c69
```

The tables below list every topic this track links out to, the exact sections, and what this track centralises instead of repeating. If you've read the linked section, skip to the right-hand column in the chapter.

### Browser and frontend

| Topic | Where the app-specific code lives | What this track centralises |
|---|---|---|
| **Where tokens live; the BFF** | [Angular Ch 9 · Where tokens should live, and the BFF](#ng-http/h-where-tokens-should-live-and-the-bff); [React Ch 15 · Where tokens live: memory, localStorage or cookies](#react-security/h-where-tokens-live-memory-localstorage-or-cookies); [React Ch 15 · The BFF pattern: tokens never reach the browser](#react-security/h-the-bff-pattern-tokens-never-reach-the-browser) | Why RFC 10017 ranks the BFF first, the token-mediating backend second and the browser-only client last; the threat model behind that ranking; VaultPay's SPA migration ([Ch 2](#sec-oauth-flows)) |
| **OIDC with PKCE and MSAL in the browser** | [Angular Ch 9 · OIDC, PKCE, MSAL, CORS and the supply chain](#ng-http/h-oidc-pkce-msal-cors-and-the-supply-chain); [React Ch 15 · OIDC with PKCE, and where MSAL React fits](#react-security/h-oidc-with-pkce-and-where-msal-react-fits) | The protocol itself: every request and parameter, `state`, `nonce`, `code_challenge`, redirect URI matching ([Ch 2](#sec-oauth-flows)) |
| **Interceptors and token refresh** | [Angular Ch 9 · Interceptors: security lanes at the airport](#ng-http/h-interceptors-security-lanes-at-the-airport); [Angular Ch 9 · Single-flight token refresh](#ng-http/h-single-flight-token-refresh-one-person-goes-to-the-key-cutter) | Refresh-token rotation, reuse detection and lifetimes ([Ch 1](#sec-tokens), [cheat sheet](#sec-cheatsheet/h-token-types-and-lifetimes)) |
| **CSRF and XSRF** | [Angular Ch 9 · CSRF and XSRF tokens: the secret handshake](#ng-http/h-csrf-and-xsrf-tokens-the-secret-handshake); [React Ch 15 · CSRF, SameSite and Server Actions](#react-security/h-csrf-samesite-and-server-actions) | Why moving tokens into cookies brings CSRF back, what `SameSite` does and doesn't cover, the pen-test finding ([Ch 7](#sec-owasp-web-api)) |
| **XSS and sanitisation** | [Angular Ch 9 · Angular's XSS shield: escaping and sanitisation](#ng-http/h-angular-s-xss-shield-escaping-and-sanitisation); [React Ch 15 · XSS in three flavours](#react-security/h-xss-in-three-flavours); [React Ch 15 · Sanitising rich text with DOMPurify](#react-security/h-sanitising-rich-text-with-dompurify) | Stored XSS in merchant notes as an OWASP injection finding, the output-encoding rule across web, email and PDF ([Ch 7](#sec-owasp-web-api)) |
| **CSP and Trusted Types** | [Angular Ch 9 · Content Security Policy and Trusted Types](#ng-http/h-content-security-policy-and-trusted-types); [React Ch 15 · CSP: the bouncer at the door](#react-security/h-csp-the-bouncer-at-the-door) | The full security headers checklist and a report-only rollout plan ([cheat sheet](#sec-cheatsheet/h-security-headers-checklist), [Ch 5](#sec-zero-trust)) |
| **Other headers, clickjacking, open redirects** | [React Ch 15 · Clickjacking, open redirects and the other headers](#react-security/h-clickjacking-open-redirects-and-the-other-headers) | Open redirects as an OAuth risk: exact redirect URI matching under RFC 9700 ([Ch 2](#sec-oauth-flows)) |
| **React2Shell and server components** | [React Ch 15 · React2Shell: what the advisory taught](#react-security/h-react2shell-what-the-advisory-taught) | Treating a framework advisory as a security incident: triage, patch SLAs, evidence ([Ch 9](#sec-devsecops)) |
| **Frontend supply chain** | [React Ch 15 · Supply chain: node_modules is part of your page](#react-security/h-supply-chain-node-modules-is-part-of-your-page); [React Ch 15 · Supply-chain checks in CI](#react-security/h-9-supply-chain-checks-in-ci) | SBOM, SLSA provenance, signing and the compromised-package incident ([Ch 9](#sec-devsecops)) |

### Services, APIs and gateways

| Topic | Where the app-specific code lives | What this track centralises |
|---|---|---|
| **A managed identity for every service** | [Services Ch 10 · Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service); [Services Ch 10 · Step 2: no secrets in pipelines or Kubernetes either](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) | System-assigned vs user-assigned, the IMDS token request, federated identity credentials, the secret inventory and burn-down ([Ch 4](#sec-managed-identity)) |
| **Key Vault** | [Services Ch 10 · Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist); [Services interview · Q19 Key Vault](#services-interview-junior/h-q19-what-is-azure-key-vault-and-how-should-apps-use-it) | RBAC as the default for new vaults, rotation patterns, keys vs secrets vs certificates ([Ch 4](#sec-managed-identity)) |
| **Service-to-service identity** | [Services Ch 10 · Step 5: services prove who they are to each other](#services-security/h-step-5-services-prove-who-they-are-to-each-other); [Services Ch 7 · Tokens in every service](#services-gateways/h-tokens-in-every-service); [Services interview · Q39 JWT validation across many services](#services-interview-senior/h-q39-how-should-jwt-validation-work-across-many-services) | Pass-through vs on-behalf-of vs client credentials; audience per service; when mTLS is worth it ([Ch 2](#sec-oauth-flows), [Ch 5](#sec-zero-trust)) |
| **The API gateway** | [Services Ch 7 · Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk); [Services Ch 7 · What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do); [Design Patterns Ch 7 · The JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root) | Why `validate-jwt` at the gateway is coarse-grained, and why the service must still authorise each object ([Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api)) |
| **Rate limiting** | [Services Ch 7 · Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer); [System Design Ch 8 · Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) | API4 unrestricted resource consumption and API6 sensitive business flows: rate limits as a security control on payouts ([Ch 7](#sec-owasp-web-api)) |
| **Zero trust, first pass** | [Services Ch 10 · Zero trust in three principles](#services-security/h-zero-trust-in-three-principles); [Services Ch 10 · Defence in depth](#services-security/h-defence-in-depth-layers-not-a-single-wall) | The full Zero Trust architecture, principle by principle, mapped to Azure controls ([Ch 5](#sec-zero-trust), [cheat sheet](#sec-cheatsheet/h-zero-trust-principles-mapped-to-azure-controls)) |
| **Incident response, first pass** | [Services Ch 10 · First, stop the bleeding: the incident response playbook](#services-security/h-first-stop-the-bleeding-the-incident-response-playbook) | The full lifecycle, roles, evidence handling and breach communication ([Ch 9](#sec-devsecops)) |

### Azure infrastructure

| Topic | Where the app-specific code lives | What this track centralises |
|---|---|---|
| **Private endpoints and DNS** | [Azure Infrastructure Ch 4 · Private endpoints and the DNS trap](#az-private-endpoints-dns); [AZ-305 cheat sheet · Private endpoints vs service endpoints](#az-cheatsheet/h-private-endpoints-vs-service-endpoints) | Why a public SQL endpoint fails Zero Trust even with a firewall rule, and what "private" does and doesn't protect against ([Ch 5](#sec-zero-trust)) |
| **Hub-and-spoke, firewall and segmentation** | [Azure Infrastructure Ch 3 · Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop); [Ch 3 · NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke); [Ch 3 · Bastion: nobody needs a public IP to log in](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in) | Segmentation as one Zero Trust layer, never the only one; egress control as an SSRF defence ([Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api)) |
| **Azure RBAC, PIM and Policy** | [Azure Infrastructure Ch 2 · RBAC in one page](#az-governance-policy/h-rbac-in-one-page); [Ch 2 · PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll); [Ch 2 · Guardrails checklist](#az-governance-policy/h-guardrails-checklist) | Entra roles vs Azure roles vs app roles, access reviews, and which policy assignments become audit evidence ([Ch 3](#sec-entra-authz), [Ch 4](#sec-managed-identity)) |
| **Front Door WAF** | [Azure Infrastructure Ch 5 · WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score); [Ch 5 · Front Door Premium with a WAF policy and a Private Link origin](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep); [Ch 5 · TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) | What a WAF can't catch (BOLA, business logic, a valid token used wrongly), and where it sits in the Zero Trust stack ([Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api)) |
| **Secretless CI/CD** | [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) | Federated credential subjects, what the trust really binds to, and the traps in wildcard matching ([Ch 4](#sec-managed-identity), [Ch 9](#sec-devsecops)) |

### Agents and AI

| Topic | Where the app-specific code lives | What this track centralises |
|---|---|---|
| **Prompt injection and the lethal trifecta** | [Agentic SDLC Ch 11 · Prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions); [Agentic SDLC Ch 11 · The lethal trifecta](#agentic-security/h-the-lethal-trifecta) | The OWASP Top 10 for LLM Applications 2025 as one list, and the receipt-image injection against VaultPay's assistant ([Ch 8](#sec-owasp-llm)) |
| **Excessive agency** | [Agentic SDLC Ch 11 · Excessive agency](#agentic-security/h-excessive-agency); [Agentic SDLC Ch 11 · Where the human-in-the-loop boundaries sit](#agentic-security/h-where-the-human-in-the-loop-boundaries-sit) | Why an assistant that can refund needs a scoped identity, a spend limit and a human approval ([Ch 8](#sec-owasp-llm)) |
| **Coding agents and secrets** | [Agentic SDLC Ch 11 · Secrets exposure: where agents find keys](#agentic-security/h-secrets-exposure-where-agents-find-keys); [Agentic SDLC · A PreToolUse hook that blocks secrets](#agentic-what-is/h-3-a-pretooluse-hook-that-blocks-secrets); [Agentic SDLC · Security and secret scanning in the loop](#agentic-testing-review/h-security-and-secret-scanning-in-the-loop) | Organisation-wide secret scanning and push protection, so humans and agents hit the same wall ([Ch 9](#sec-devsecops)) |
| **Agent and MCP supply chain** | [Agentic SDLC Ch 11 · The supply chain: MCP servers, skills and plugins](#agentic-security/h-the-supply-chain-mcp-servers-skills-and-plugins) | The same supply-chain controls as npm and NuGet: inventory, pinning, provenance ([Ch 9](#sec-devsecops)) |
| **Guards for Azure AI apps** | [Azure AI Playbook Ch 6 · Guard 1: load the input yourself, by id](#azure-production/h-guard-1-load-the-input-yourself-by-id); [Guard 4: Prompt Shields, the injection bouncer](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer); [API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway) | Where each guard maps onto LLM01, LLM06 and LLM10, and why authorisation stays in code, not in the prompt ([Ch 8](#sec-owasp-llm)) |
| **Identity and network for AI** | [Azure AI Playbook Ch 6 · Identity: Microsoft Entra ID and managed identity](#azure-production/h-identity-microsoft-entra-id-and-managed-identity); [Network: private by default](#azure-production/h-network-private-by-default) | The same managed-identity and private-endpoint rules as every other VaultPay workload ([Ch 4](#sec-managed-identity), [Ch 5](#sec-zero-trust)) |

### Patterns and governance

| Topic | Where the app-specific code lives | What this track centralises |
|---|---|---|
| **Gatekeeper** | [Design Patterns Ch 12 · Pattern: Gatekeeper](#dp-ops-security/h-pattern-gatekeeper) | The gatekeeper as one Zero Trust control: what it validates, and what it must never be trusted to decide ([Ch 5](#sec-zero-trust)) |
| **Federated identity** | [Design Patterns Ch 12 · Pattern: Federated Identity](#dp-ops-security/h-pattern-federated-identity) | B2B vs External ID vs multi-tenant apps, and the `tid` and `iss` validation that federation requires ([Ch 3](#sec-entra-authz)) |
| **Quarantine for uploads** | [Design Patterns Ch 12 · Pattern: Quarantine](#dp-ops-security/h-pattern-quarantine) | Receipt uploads as untrusted input: malware scanning, the SSRF in the fetcher, and injected text in images ([Ch 7](#sec-owasp-web-api), [Ch 8](#sec-owasp-llm)) |
| **External configuration store** | [Design Patterns Ch 12 · Pattern: External Configuration Store](#dp-ops-security/h-pattern-external-configuration-store) | Configuration vs secrets: what goes in App Configuration and what must go in Key Vault ([Ch 4](#sec-managed-identity)) |
| **Compliance and evidence** | [Enterprise Architecture Ch 7 · Compliance frameworks in plain English](#ea-governance/h-compliance-frameworks-in-plain-english); [EA Ch 7 · Continuous compliance and evidence](#ea-governance/h-continuous-compliance-and-evidence); [EA Ch 7 · Template 6: compliance control mapping](#ea-governance/h-template-6-compliance-control-mapping) | Which technical controls produce which SOC 2 and PCI DSS evidence: every chapter's "Auditor's view" |
| **PCI scope and exceptions** | [EA Ch 7 · PCI scope reduction: don't protect card numbers you never touch](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch); [EA Ch 7 · Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date); [EA interview · Q38 GDPR, SOC 2 and PCI DSS scope](#ea-interview-tier2/h-q38-what-does-an-enterprise-architect-need-to-know-about-gdpr-soc-2-and-pci-dss-scope) | How tokenisation and network isolation shrink VaultPay's cardholder data environment ([Ch 5](#sec-zero-trust)) |

The [LLMOps](#llmops-story), [Databases](#db-story), [Kubernetes and AKS](#k8s-story) and [Observability and SRE](#sre-story) tracks build on this one: database encryption and auditing, AKS workload identity and admission control, and on-call incident practice all link back here for the identity and threat-model foundations.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The VaultPay story and cross-link map](#sec-story) | The premise, cast, crisis map, identity estate and every link out of this track (you are here) |
| — | [Security and identity cheat sheet](#sec-cheatsheet) | The OAuth flow decision matrix, token rules, STRIDE template, OWASP lists and rules of thumb on one page |
| 1 | [Authentication, authorisation and tokens under the hood](#sec-tokens) | JWT anatomy, signatures, JWKS, the validation checklist, lifetimes and the revocation problem |
| 2 | [OAuth 2.0 and OIDC flows: which flow when](#sec-oauth-flows) | Auth code with PKCE, the BFF, client credentials, on-behalf-of, device code, and retiring ROPC and implicit |
| 3 | [Entra ID, Entra External ID and authorisation models](#sec-entra-authz) | Tenants, multi-tenant SaaS, app roles, Conditional Access, and RBAC vs ABAC vs ReBAC |
| 4 | [Eliminating secrets: managed identities, workload identity and Key Vault](#sec-managed-identity) | From 140 secrets to a handful: managed identity, federation, Key Vault and rotation |
| 5 | [Zero Trust network and application architecture](#sec-zero-trust) | Private endpoints, WAF, APIM validation, segmentation and service identity |
| 6 | [Practical threat modelling with STRIDE](#sec-threat-modeling) | A 60-minute session on instant payouts, with a complete filled-in model |
| 7 | [OWASP Top 10 for web and APIs, with exploits and fixes](#sec-owasp-web-api) | BOLA, SSRF, CSRF, XSS, CORS and crypto failures from the pen test, each with its fix |
| 8 | [OWASP Top 10 for LLMs and securing AI systems](#sec-owasp-llm) | Prompt injection through a receipt, excessive agency and an AI defence map |
| 9 | [Secure SDLC, supply chain and security incident response](#sec-devsecops) | SBOM, signing, secret scanning, dependency policy and a calm incident response |
| I | [Interview bank · Tier 1](#sec-interview-tier1) | OAuth, JWTs, hashing and OWASP basics |
| II | [Interview bank · Tier 2](#sec-interview-tier2) | PKCE, BFF, Entra, managed identity, BOLA and SSRF |
| III | [Interview bank · Tier 3](#sec-interview-tier3) | Principal and architect scenarios |

The whole track on one page:

```mermaid
mindmap
  root((Security and Identity))
    Identity and tokens
      JWT validation
      OAuth and OIDC flows
      Entra ID and External ID
      RBAC ABAC ReBAC
    Zero-password cloud
      Managed identity
      Workload identity federation
      Key Vault
      Zero Trust network
    Threats and OWASP
      STRIDE threat models
      Web Top 10 2025
      API Top 10 2023
      LLM Top 10 2025
    Delivery and response
      SBOM and signing
      Secret scanning
      Incident response
      SOC 2 and PCI evidence
```

## Choose your reading path

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Developer<br/>1, 2, 7, cheat sheet,<br/>then 4 and 9"]
  p2["Architect<br/>story, 2, 3, 4, 5, 6,<br/>then cheat sheet"]
  p3["Security engineer<br/>6, 7, 8, 9,<br/>then 1 to 5 for depth"]
  p4["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I write the code"| p1
  q -->|"I design the system"| p2
  q -->|"I test and defend it"| p3
  q -->|"I have an interview"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **A developer** | This page → [1](#sec-tokens) → [2](#sec-oauth-flows) → [7](#sec-owasp-web-api) → [cheat sheet](#sec-cheatsheet) → [4](#sec-managed-identity) → [9](#sec-devsecops), then your framework's security chapter from the cross-link map | You validate tokens, call APIs and write the code where BOLA and XSS live. Start with what goes over the wire and what the pen tester will try. |
| **An architect** | This page → [2](#sec-oauth-flows) → [3](#sec-entra-authz) → [4](#sec-managed-identity) → [5](#sec-zero-trust) → [6](#sec-threat-modeling) → [cheat sheet](#sec-cheatsheet) → [Tier 3](#sec-interview-tier3) | You choose flows, tenants, identities and network shape. Each decision is expensive to reverse, so read the boundaries sections first. |
| **A security engineer** | [6](#sec-threat-modeling) → [7](#sec-owasp-web-api) → [8](#sec-owasp-llm) → [9](#sec-devsecops) → [1](#sec-tokens) to [5](#sec-zero-trust) for the identity depth | You run threat models, read pen-test reports and lead incidents. Then go deep on the identity layer most findings trace back to. |
| **Preparing for an interview** | [Cheat sheet](#sec-cheatsheet) → [Tier 1](#sec-interview-tier1) → [Tier 2](#sec-interview-tier2) → [Tier 3](#sec-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: authentication vs authorisation, ID token vs access token, PKCE vs client secret, BFF vs SPA, RBAC vs ReBAC. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's flow matrix | Pick the flow for an SPA, a mobile app, a daemon, a TV app and a service calling Graph, in under a minute |
| 2 | Chapter 1 | Recite the JWT validation checklist; explain why `alg: none` and key confusion are dangerous |
| 3 | Chapter 2 | Draw auth code with PKCE from memory, with every parameter; explain the BFF in two sentences |
| 4 | Chapter 3 | Explain why `tid` matters in a multi-tenant app; choose RBAC, ABAC or ReBAC for shared invoices |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 4 and 5 | Explain how a managed identity gets a token without a secret; defend private endpoints to a sceptic |
| 7 | Chapters 6 and 7 | Run STRIDE on a password reset flow; explain BOLA and SSRF with the fix |
| 8 | Tier 2 bank | Three minutes per answer, boundaries first |
| 9 | Chapters 8 and 9 | Explain indirect prompt injection and excessive agency; walk through the first hour of an incident |
| 10 | Tier 3 bank | One full scenario: VaultPay's six-month plan to SOC 2 Type II, as if presenting to Brijesh |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Authentication (AuthN)** | Proving who you are | [Ch 1](#sec-tokens) |
| **Authorisation (AuthZ)** | Deciding what you may do, to which object | [Ch 1](#sec-tokens), [Ch 3](#sec-entra-authz) |
| **OAuth 2.0** | A framework for delegated *authorisation*: an app gets limited access to an API on someone's behalf | [Ch 2](#sec-oauth-flows) |
| **OpenID Connect (OIDC)** | An identity layer on top of OAuth 2.0 that adds the ID token, so apps can sign users in | [Ch 2](#sec-oauth-flows) |
| **Authorisation server** | The service that issues tokens; at VaultPay, Microsoft Entra ID or the External ID tenant | [Ch 2](#sec-oauth-flows) |
| **Resource server** | The API that accepts access tokens, such as the invoices API | [Ch 2](#sec-oauth-flows) |
| **Public client** | An app that can't keep a secret: SPAs, mobile and desktop apps | [Ch 2](#sec-oauth-flows) |
| **Confidential client** | An app that can authenticate itself to the authorisation server: a web server, a BFF, a daemon | [Ch 2](#sec-oauth-flows) |
| **JWT** | JSON Web Token: a signed, base64url-encoded set of claims with a header, payload and signature | [Ch 1](#sec-tokens) |
| **Claim** | One fact inside a token, such as `sub`, `aud`, `tid` or `roles` | [Ch 1](#sec-tokens) |
| **ID token** | Tells the *client* who signed in. Never send it to an API. | [Ch 1](#sec-tokens) |
| **Access token** | Lets a client call an *API*. Its audience is the API, not the client. | [Ch 1](#sec-tokens) |
| **Refresh token** | A longer-lived credential the client swaps for new access tokens | [Ch 1](#sec-tokens) |
| **JWKS** | JSON Web Key Set: the authorisation server's published public keys, used to verify signatures | [Ch 1](#sec-tokens) |
| **Audience (`aud`)** | Which API a token is for. A token for one API must be rejected by another. | [Ch 1](#sec-tokens) |
| **Issuer (`iss`)** | Who issued the token. In multi-tenant apps, it varies by tenant and must be validated. | [Ch 1](#sec-tokens), [Ch 3](#sec-entra-authz) |
| **Tenant ID (`tid`)** | The Entra tenant a user or app belongs to | [Ch 3](#sec-entra-authz) |
| **Authorisation code flow** | The user signs in at the authorisation server, which returns a short-lived code the client swaps for tokens | [Ch 2](#sec-oauth-flows) |
| **PKCE** | Proof Key for Code Exchange (RFC 7636): binds the code to the client that asked for it, so a stolen code is useless | [Ch 2](#sec-oauth-flows) |
| **Implicit grant** | A legacy flow that returned tokens in the URL. RFC 9700: SHOULD NOT be used. | [Ch 2](#sec-oauth-flows) |
| **ROPC** | Resource Owner Password Credentials: the app collects the password. RFC 9700: MUST NOT be used. | [Ch 2](#sec-oauth-flows) |
| **Client credentials flow** | A service gets a token as itself, with no user present | [Ch 2](#sec-oauth-flows) |
| **On-behalf-of (OBO)** | Entra's flow for a middle-tier API to swap the user's token for a new one aimed at a downstream API | [Ch 2](#sec-oauth-flows) |
| **Device code flow** | Sign-in for devices without a browser or keyboard, completed on a second device | [Ch 2](#sec-oauth-flows) |
| **BFF (Backend for Frontend)** | A server-side component that runs the OAuth flow and keeps tokens away from the browser; RFC 10017's first choice for browser apps | [Ch 2](#sec-oauth-flows) |
| **Sender-constrained token** | A token bound to a key the client holds (DPoP or mutual TLS), so a stolen copy can't be replayed | [Ch 1](#sec-tokens), [Ch 2](#sec-oauth-flows) |
| **DPoP** | Demonstrating Proof of Possession (RFC 9449): the client signs each request with a key bound to the token | [Ch 2](#sec-oauth-flows) |
| **Workforce tenant** | The Entra tenant for employees and their apps | [Ch 3](#sec-entra-authz) |
| **Entra External ID** | Microsoft's customer identity (CIAM) offering, using an external tenant; the successor to Azure AD B2C | [Ch 3](#sec-entra-authz) |
| **App role** | A role defined on an app registration and emitted in the `roles` claim | [Ch 3](#sec-entra-authz) |
| **Conditional Access** | Entra policies that decide, at sign-in, whether to allow, block or require more (MFA, a compliant device) | [Ch 3](#sec-entra-authz) |
| **CAE** | Continuous Access Evaluation: lets supporting resources reject tokens in near real time after critical events | [Ch 1](#sec-tokens), [Ch 3](#sec-entra-authz) |
| **RBAC / ABAC / ReBAC** | Access by role / by attributes of user, resource and context / by the relationship between user and object | [Ch 3](#sec-entra-authz) |
| **Managed identity** | An Entra identity for an Azure resource, with credentials Azure manages and nobody can read | [Ch 4](#sec-managed-identity) |
| **Workload identity federation** | Trusting an external identity provider's token (GitHub Actions, Kubernetes) in place of a secret | [Ch 4](#sec-managed-identity) |
| **Federated identity credential (FIC)** | The trust record on an app or user-assigned managed identity that says which external tokens to accept | [Ch 4](#sec-managed-identity) |
| **IMDS** | The Azure Instance Metadata Service at `169.254.169.254`, where VMs fetch managed-identity tokens; a classic SSRF target | [Ch 4](#sec-managed-identity), [Ch 7](#sec-owasp-web-api) |
| **Zero Trust** | Verify explicitly, use least privilege, assume breach: no request is trusted because of where it comes from | [Ch 5](#sec-zero-trust) |
| **Private endpoint** | A private IP in your VNet for a PaaS service, so traffic never needs its public endpoint | [Ch 5](#sec-zero-trust) |
| **WAF** | Web Application Firewall: managed rules at the edge that block common attack patterns | [Ch 5](#sec-zero-trust) |
| **STRIDE** | Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege | [Ch 6](#sec-threat-modeling) |
| **Trust boundary** | A line on a data flow diagram where data or control passes between different levels of trust | [Ch 6](#sec-threat-modeling) |
| **BOLA** | Broken Object Level Authorization: reading or changing an object by changing its ID | [Ch 7](#sec-owasp-web-api) |
| **SSRF** | Server-Side Request Forgery: tricking a server into fetching a URL the attacker chooses | [Ch 7](#sec-owasp-web-api) |
| **CSRF** | Cross-Site Request Forgery: another site makes the browser send an authenticated request with its cookies | [Ch 7](#sec-owasp-web-api) |
| **XSS** | Cross-Site Scripting: attacker-controlled script runs in your page, with your user's session | [Ch 7](#sec-owasp-web-api) |
| **Prompt injection** | Text that an LLM treats as instructions; indirect when it arrives inside data, such as a receipt | [Ch 8](#sec-owasp-llm) |
| **Excessive agency** | An LLM system with more tools, permissions or autonomy than its task needs | [Ch 8](#sec-owasp-llm) |
| **SBOM** | Software Bill of Materials: a machine-readable list of every component in a build | [Ch 9](#sec-devsecops) |
| **SLSA** | Supply-chain Levels for Software Artifacts: a framework for build provenance and integrity | [Ch 9](#sec-devsecops) |
| **Push protection** | Secret scanning that blocks a push containing a secret, before it reaches the remote | [Ch 9](#sec-devsecops) |
| **SOC 2 Type II** | An audit report on whether security controls operated effectively over a period | Every chapter's "Auditor's view" |
| **PCI DSS** | The Payment Card Industry Data Security Standard; v4.0.1 is current | [Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api) |
| **QSA** | Qualified Security Assessor: the person who assesses PCI DSS compliance | Every chapter's "Auditor's view" |

## A promise before you begin

This track won't tell you that security is everyone's job and leave it there. It'll show you exactly which job is whose: what the protocol guarantees, what the platform does for you, and what your code must still do itself.

It also won't pretend VaultPay gets everything right. Aniket's first tenant design is wrong in month 1 and fixed in month 2. A firewall rule that looked sensible in month 3 blocks payouts for an hour. Mukund accepts two risks on paper, with expiry dates, because fixing them before fieldwork would have cost more than they were worth. That's not failure. That's what real security architecture looks like.

The goal isn't to memorise RFC numbers. It's to look at any design and ask, for each arrow on it: who is calling, how do they prove it, what may they touch, and what happens when the credential leaks?

Back to week 1. A storage key in a fork, an invoice one digit away, and three lines on a whiteboard. Let's start with the token everyone trusted without checking.

**Next:** [Chapter 1 · Authentication, authorisation and tokens under the hood](#sec-tokens)

## Sources

- IETF, RFC 6749, "The OAuth 2.0 Authorization Framework" (datatracker.ietf.org/doc/html/rfc6749).
- IETF, RFC 9700 / BCP 240, "Best Current Practice for OAuth 2.0 Security", January 2025 (rfc-editor.org/rfc/rfc9700).
- IETF, RFC 10017 / BCP 212, "OAuth 2.0 for Browser-Based Applications", August 2026 (rfc-editor.org/info/rfc10017).
- IETF, draft-ietf-oauth-v2-1, "The OAuth 2.1 Authorization Framework", still an Internet-Draft (datatracker.ietf.org/doc/draft-ietf-oauth-v2-1).
- IETF, RFC 7636 (PKCE), RFC 7519 (JWT), RFC 9068 (JWT profile for access tokens) and RFC 9449 (DPoP) (datatracker.ietf.org).
- OpenID Foundation, "OpenID Connect Core 1.0" (openid.net/specs/openid-connect-core-1_0.html).
- Microsoft Learn: Microsoft Entra ID, Entra External ID, managed identities, workload identity federation, Conditional Access and Continuous Access Evaluation (learn.microsoft.com/entra).
- Microsoft Learn: Azure AD B2C FAQ on end of sale and support (learn.microsoft.com/azure/active-directory-b2c/faq).
- Microsoft Learn: Azure Key Vault access control and the RBAC default (learn.microsoft.com/azure/key-vault/general/access-control-default).
- Microsoft Learn: Azure API Management policies and Azure Front Door WAF managed rule sets (learn.microsoft.com/azure/api-management, learn.microsoft.com/azure/web-application-firewall).
- Microsoft, Zero Trust guidance centre (learn.microsoft.com/security/zero-trust).
- OWASP Top 10:2025 (top10.owasp.org), OWASP API Security Top 10 2023 (owasp.org/API-Security) and OWASP Top 10 for LLM Applications 2025 (genai.owasp.org).
- NIST SP 800-63B-4, "Digital Identity Guidelines: Authentication and Authenticator Management" (pages.nist.gov/800-63-4).
- PCI Security Standards Council, PCI DSS v4.0.1 (pcisecuritystandards.org).
- AICPA, SOC 2 and the Trust Services Criteria (aicpa-cima.com).
- MITRE ATT&CK (attack.mitre.org).
- Microsoft Threat Modeling Tool (learn.microsoft.com/azure/security/develop/threat-modeling-tool).
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014).
