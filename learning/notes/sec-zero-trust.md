---
title: Chapter 5 · Zero Trust network and application architecture
track: Security and Identity
date: 2026-12-02
summary: How VaultPay went from a flat network with a public SQL endpoint and IP-trusted "internal" services to a Zero Trust design where every request carries a verified identity, every data store sits behind a Private Endpoint, and the edge, the gateway, the network and the humans each enforce their own layer.
---

## In short

Zero Trust is one sentence: **never trust a request because of where it came from; trust it only because of what it can prove.** A packet from `10.0.4.17` proves nothing. A token signed by Microsoft Entra ID, issued to a known workload, for this exact API, with this exact role, that hasn't expired, proves a great deal.

The old model was a castle: a hard wall on the outside, and soft trust on the inside. Once you were "in the network", you were a friend. That model fails the moment one thing inside is compromised: a developer laptop on the VPN, a dependency with a backdoor, a VM with RDP open to the internet. The attacker is now a "friend".

Zero Trust replaces the wall with three principles:

1. **Verify explicitly.** Authenticate and authorise every request, using every signal you have: user identity, workload identity, device health, location, risk.
2. **Use least-privilege access.** Give each identity the smallest permission for the shortest time. Just-in-time and just-enough access beat standing access.
3. **Assume breach.** Design as if the attacker is already inside. Segment so one compromise can't spread, encrypt everything, and log so you can see them.

On Azure, those principles turn into a stack of concrete controls. Each one does a different job, and none of them replaces the others:

| Layer | Azure control | Its one job |
|---|---|---|
| Edge | **Azure Front Door** with **WAF (DRS 2.2)**, plus **DDoS Protection** | Absorb volume, block known-bad requests, hide origins |
| Gateway | **Azure API Management** with `validate-jwt` or `validate-azure-ad-token`, rate limits | Reject unauthenticated and abusive calls before they reach code |
| Service | **Microsoft.Identity.Web** in every API, **Managed Identity** for every caller | Check the token again, and check this user may touch this object |
| Network | **Private Endpoint**, VNet integration, **NSGs**, **Azure Firewall** | Take data stores off the internet, segment, and control egress |
| Humans | **PIM**, Conditional Access, **Azure Bastion**, JIT | No standing admin, no public management ports |

This chapter takes VaultPay from "the network is the security" to "the network is one layer of five". You'll see the exact HTTP requests at each hop, the APIM policies, the Bicep for Private Endpoints, NSGs and a Front Door WAF policy, and an honest answer to the question everyone asks: **do we need mTLS everywhere?** (Usually not.)

> 🔗 **Deep dive:** the platform side of networking lives in the Azure Infrastructure track. For DNS for Private Endpoints, see [Azure Infrastructure Chapter 4](#az-private-endpoints-dns). For hub-and-spoke, firewall and NSG mechanics, see [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) and [NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke). This chapter is the security architect's view: which control stops which attack, and how they fit together.

## The breach or audit failure

### Month 3, Monday 08:50: the report nobody wanted

By month 3, VaultPay has fixed a lot. Chapter 2 moved the mobile app off ROPC and the Angular SPA behind a BFF. Chapter 3 split merchants into an Entra External ID tenant. Chapter 4 replaced 140 pipeline secrets with managed identities and workload identity federation. Mukund Saran, the CISO, decides it's time for a readiness penetration test before the SOC 2 Type II window opens.

He hires an external penetration tester and gives them one week. The first email arrives on Monday morning, after four hours of work. It has four findings. The subject line is "Interim findings, day 1: please read before your 09:00". The first attachment is a screenshot of a SQL login prompt for VaultPay's payments database, taken from a laptop in a café. Mukund reads it on the train, and is at your desk at 08:50 with his coat still on.

**Finding 1: the payments database is on the internet.** The Azure SQL logical server `vaultpay-sql.database.windows.net` answers on port 1433 from anywhere. Its firewall has two rules: the office IP, and the checkbox **"Allow Azure services and resources to access this server"**. SQL authentication is still enabled, with a login called `payouts_svc`. The tester didn't try to guess the password. They didn't need to: the point was made.

> **Attacker's view:** "Allow Azure services" doesn't mean "allow *your* Azure services". It adds a rule that admits connections from Azure's IP space, which includes every VM anyone can rent with a credit card. I spin up a VM in my own subscription, and I'm now on your allow list.

**Finding 2: the "internal" admin API trusts the network.** VaultPay's `payouts-admin` service lets operations staff raise a merchant's payout limit. Revati Dixit's team built it as "internal only". Its App Service access restrictions allow the office IP and the **`AzureCloud` service tag**, so that other VaultPay services can call it. Inside, the code checks one thing: a header called `X-Internal-Caller: true`.

The tester rents a VM in their own Azure subscription, sends `GET /internal/merchants/m_1042/limits` with that header, and gets `200 OK` with a JSON body. They then send a `PUT`. They stop before it lands, and write: "I could have raised any merchant's payout limit."

**Finding 3: the origin is reachable without the WAF.** VaultPay has Azure Front Door with a WAF policy, but the policy is in **Detection** mode, still on DRS 1.1, and the App Service origins have public hostnames that accept traffic from anyone. The tester sends a SQL-injection probe straight to `vaultpay-api.azurewebsites.net`. The WAF never sees it.

**Finding 4: the jump box.** A Windows VM called `vm-jump-01` has a public IP with RDP (TCP 3389) open to `0.0.0.0/0`. It has been there "temporarily" for eleven months. Its local admin password is in a shared password manager vault that 31 people can open.

```mermaid
flowchart LR
  Net["Internet"] --> AFD["Azure Front Door<br/>WAF in Detection, DRS 1.1"]
  AFD --> App["App Service<br/>public payouts API"]
  Net -->|"bypass"| App
  Net -->|"1433 open"| SQL["Azure SQL<br/>allow Azure services"]
  Rent["Attacker VM in<br/>any Azure subscription"] -->|"AzureCloud tag allowed"| Admin["App Service<br/>payouts-admin"]
  Net -->|"RDP 3389"| Jump["Jump box VM<br/>public IP"]
  App --> SQL
  Admin --> SQL
  Jump --> SQL
```

### Tuesday: "but nothing happened"

Shobha Venkat, the CTO, asks the reasonable question first: has anyone actually exploited this? The honest answer is "we can't tell". Diagnostic logs on the SQL server were sent to a storage account with 30-day retention. App Service HTTP logs weren't enabled on `payouts-admin` at all. The jump box has Windows Security events, but nobody has looked at them since it was built.

Brijesh Talwar, the CEO, asks the second question: does this stop the enterprise deals? Usha Raman, the compliance and audit manager, answers it with the auditors' lens.

> **Auditor's view:** A QSA scoping PCI DSS asks one early question: "Show me how the systems that store, process or transmit cardholder data, or that can affect their security, are segmented from everything else." If the answer is "it's one flat network", everything on it is in scope. PCI DSS v4.0.1 also expects segmentation controls, where you rely on them, to be confirmed by penetration testing (requirement 11.4.5, and more often for service providers; check the current standard). A SOC 2 auditor will ask the same thing in different words: how do you restrict logical access to production data (CC6.1 and CC6.6 in the common criteria)?

VaultPay uses a payment processor that tokenises card numbers, so its card data environment is small. But payouts move real money to real bank accounts, the ledger holds merchant balances, and the admin API can change payout limits. Those are the crown jewels, and they share a network, a database server and a trust model with everything else.

### Wednesday: what you write on the whiteboard

You get the room: Mukund, Shobha, Revati, Aniket Pawar from identity and Keshav Nanda, who has volunteered to own the network backlog. You write three lines on the whiteboard and leave them there for the rest of the quarter:

1. **No network location is trusted.** An IP address, a VNet or a service tag is a *filter*, never an *identity*.
2. **Every call carries an identity we verify.** Users carry Entra tokens. Services carry managed identity tokens. Partners carry certificates or tokens, and preferably both.
3. **Nothing that holds data has a public endpoint.** Data stores are reached through Private Endpoints only, and egress is allow-listed.

Then you say the sentence that makes Revati relax: "None of this is about blame. The platform let us build it this way. We're changing the platform so the safe way is the easy way."

## The protocol and mechanism, step by step

### Never trust, always verify: the hotel keycard

Think of an old office building. You show your badge at reception once, and after that every door inside is open. If someone tailgates you through the front door, they can walk into the server room.

Now think of a modern hotel. The lobby is open to anyone. But your keycard is checked at the lift, at your floor and at your door. It opens *your* room, not the one next door. It stops working at checkout. If you lose it, reception cancels it and the next tap fails. Nobody at the door asks "are you in the building?"; the lock asks "is this card valid, for this door, right now?"

That's Zero Trust. Each door is a **policy enforcement point**. The card is a **token**. Reception is the **identity provider**. The rule book behind the desk is the **policy decision point**. NIST SP 800-207 uses exactly those terms.

Where the analogy breaks: a hotel has one front desk. VaultPay has two identity providers (workforce and External ID), a payout partner with its own certificates, and 20 services that are both guests and doors. Zero Trust doesn't need one desk; it needs every door to know which desks it trusts.

**A worked example: Finding 2, before and after.** The tester's rented VM sends `PUT /internal/merchants/m_1042/limits` with `X-Internal-Caller: true`.

| Check | Old model | Zero Trust model |
|---|---|---|
| Where is the caller? | In Azure's IP range, so allowed | Irrelevant: APIM and the service don't ask |
| Who is the caller? | Never asked | No token, so 401 at APIM |
| What may they do? | Anything the header implies | Needs `Payouts.Limits.Write`, recent phishing-resistant MFA and an ops console client ID |
| Outcome | 200 OK | 401, logged with the source IP |

> **Boundary check:** Zero Trust decides **who** may do **what**. It doesn't make a valid user honest. A phished ops admin with a fresh MFA prompt still gets through every door; that's why PIM, approvals and alerts sit on top. And "never trust" never means "never cache": a verified token is reused for its lifetime, which is the window you accept.

**Edge cases and exceptions:**

- **Health probes and platform callers.** Load balancer probes and platform agents can't carry user tokens. Give them a separate, unauthenticated endpoint that returns nothing sensitive, rather than an exception on the real API.
- **Break-glass accounts.** Emergency admin accounts are deliberately excluded from some Conditional Access policies so a misconfiguration can't lock everyone out. Keep two, with long random credentials stored offline, and alert on every sign-in.
- **Legacy systems that can't present a token.** Put them behind a gateway or adapter that authenticates them another way (a certificate, a private link) and issues nothing more than they need.

> **Aha!** Zero Trust doesn't mean "no network controls". It means network controls are **one layer**, not the source of trust. You still use Private Endpoints and NSGs. You just never let them be the *only* thing between an attacker and the data.

### The three principles, mapped to controls

**In plain English:** the three principles are three habits. Check every request properly. Give everyone the least they need, for the shortest time. And build as if someone bad is already inside, so one break doesn't become a disaster.

**The everyday analogy:** a bank branch. The cashier checks your ID even though you got through the front door (verify explicitly). Each cashier's drawer opens with their own key and holds only their float (least privilege). The vault is on a time lock, the cameras record everything, and a robber who gets one drawer doesn't get the vault (assume breach).

```mermaid
mindmap
  root((Zero Trust at VaultPay))
    Verify explicitly
      Entra tokens on every call
      APIM token validation
      Service checks again
      Conditional Access and device signals
      Certificates for partners
    Least privilege
      App roles per API
      Data plane RBAC not Owner
      PIM for admins
      JIT for machines
      Egress allow list
    Assume breach
      Private Endpoints only
      Segmented spokes
      Default deny NSGs
      WAF and DDoS at the edge
      Logs to Sentinel
```

Each principle answers a different attacker move:

- **Verify explicitly** answers "I'll pretend to be someone I'm not." Spoofing.
- **Least privilege** answers "Once I'm someone, I'll do more than they should." Elevation of privilege.
- **Assume breach** answers "Once I'm in, I'll move sideways and take the data out." Lateral movement and exfiltration.

You'll meet these attacker moves again, formally, as STRIDE in [Chapter 6](#sec-threat-modeling).

**A worked example: the four findings, by the principle each broke.**

| Finding | Principle broken | What the fix looks like |
|---|---|---|
| 1. Public SQL with "Allow Azure services" | Assume breach, verify explicitly | Private Endpoint, public access disabled, Entra-only auth |
| 2. Admin API trusts an IP range and a header | Verify explicitly | Token validation with an app role, header stripped |
| 3. Origin reachable without the WAF | Assume breach | Origin locked to VaultPay's Front Door profile |
| 4. Public RDP to a shared-password jump box | Least privilege, assume breach | Bastion, PIM, the VM deleted |

> **Boundary check:** the principles are a direction, not a finish line. No estate verifies **every** signal on **every** request; the CISA maturity model exists because organisations move through stages. Pick the crown jewels (payouts, the ledger, admin) and get them to the strict end first.

### Identity is the perimeter

In the castle model, the perimeter was the firewall. In Zero Trust, the perimeter is the **identity on each request**, and there are three kinds:

| Identity | Who has it | How it's proven at VaultPay | Chapter |
|---|---|---|---|
| **User** | Merchants, staff | Entra External ID token for merchants, Entra ID workforce token for staff, with MFA and Conditional Access | [Chapter 3](#sec-entra-authz) |
| **Workload** | The 20 .NET services, pipelines | Managed identity tokens, workload identity federation for GitHub Actions | [Chapter 4](#sec-managed-identity) |
| **Device** | Staff laptops, admin workstations | Intune compliance, used as a Conditional Access condition | This chapter, for admin access |

The network still matters, but it moves from "the thing that grants trust" to "the thing that limits blast radius". That's a smaller, more honest job.

**The everyday analogy:** at an airport, being in the terminal proves nothing. The gate checks your boarding pass and passport, and the crew door needs a crew badge. Being "inside" was never the point; the document is.

**A worked example: three identities on one action.** When an ops user raises a merchant's payout limit, three identities are checked. The **user** (an ops staff member, workforce tenant, with the `Payouts.Limits.Write` role activated through PIM). The **device** (an Intune-compliant laptop, required by Conditional Access for that authentication context). And the **workload** (the `payouts-admin` service's managed identity, which the Ledger API checks for its own role). Remove any one and the action fails.

**Edge cases and exceptions:**

- **Devices you don't manage.** Merchants use their own phones and laptops, so device compliance isn't available for them. Lean on risk signals, MFA strength and step-up for sensitive actions instead.
- **Shared accounts.** A login used by three people is no identity at all: you can't tell who did what. Replace it with named accounts, or with a workload identity if it's really a machine.
- **Identities that outlive their purpose.** An app registration for a retired service still holds roles. Review workload identities in access reviews, not only people.

> **Boundary check:** if the identity provider is wrong, everything downstream is wrong. A compromised Entra admin can mint access for anyone. Protect identity administration more tightly than anything it guards: PIM, phishing-resistant MFA and a small number of admins.

### The request path, hop by hop

Here is what a merchant's "pay out my balance now" request looks like after the redesign. Read it slowly: each hop checks something different, and each check would catch a different attack.

```mermaid
sequenceDiagram
  autonumber
  participant B as Merchant browser via BFF
  participant FD as Azure Front Door WAF
  participant AP as Azure API Management
  participant PA as Payouts API
  participant MI as Managed Identity endpoint
  participant SQL as Azure SQL via Private Endpoint
  B->>FD: POST /api/payouts, Authorization Bearer eyJ..., Idempotency-Key 7f3c
  FD->>FD: DRS 2.2 anomaly score under threshold, rate rule under 60 per minute
  FD->>AP: POST /payouts, adds X-Azure-FDID, X-Azure-ClientIP, X-Forwarded-For
  AP->>AP: check X-Azure-FDID equals our profile ID
  AP->>AP: validate-jwt issuer, aud api://vaultpay-payouts, scp Payouts.Request
  AP->>AP: rate-limit-by-key on the oid claim, 10 per minute
  AP->>PA: POST /payouts over private network, same bearer token
  PA->>PA: JwtBearer validates again, policy checks merchant owns the account
  PA->>MI: GET token for resource database.windows.net
  MI-->>PA: 200 access_token, aud database.windows.net
  PA->>SQL: TDS login with Entra token to vaultpay-sql.privatelink.database.windows.net
  SQL-->>PA: balance row, reservation inserted
  PA-->>AP: 202 Accepted, Location /payouts/po_8812
  AP-->>FD: 202 Accepted
  FD-->>B: 202 Accepted
```

Why does the Payouts API validate the token again if APIM already did? Because APIM is a **filter**, not a **guarantee**. If someone misconfigures a route, deploys a new API without the policy, or finds a way to reach the service privately, the service must still say no. Defence in depth means each layer is correct on its own.

**A worked example: which hop stops which attack.**

| Attack | Stopped at | How |
|---|---|---|
| A flood of payout requests from a botnet | Front Door | Rate rule and platform DDoS protection |
| A SQL-injection probe in the JSON body | Front Door | DRS 2.2 anomaly score |
| A call that skips Front Door | APIM | `X-Azure-FDID` doesn't match |
| A token for the Ledger API | APIM, then the Payouts API | Audience check |
| Merchant A's token asking about Merchant B's account | Payouts API | Ownership check in code |
| A stolen connection string | Azure SQL | No SQL logins; Entra-only authentication |

**Edge cases and exceptions:**

- **`X-Forwarded-For` is a list, and the left end is the client's say-so.** Anyone can send their own value, which proxies then append to. Trust only the entry your own edge added, or Front Door's `X-Azure-ClientIP`.
- **Timeouts must nest.** Each hop has its own clock: Front Door, APIM, App Service. If an outer one is shorter, the merchant sees an error while the payout carries on. The idempotency key is what makes a retry safe.
- **One hop forgets to log.** If APIM logs the caller and the service doesn't, an investigation can't join them. Pass a correlation ID through every hop.

> **Boundary check:** more hops means more latency and more places to misconfigure. Each layer must do a **different** job; two layers doing the same check is cost, not depth.

> **Watch out!** Forwarding the merchant's token from APIM to the Payouts API is fine: the token's audience *is* the Payouts API. What isn't fine is the Payouts API forwarding that same token on to the Ledger API, whose audience is different. That's the "passing the user's token straight through" problem from [Chapter 2](#sec-oauth-flows). Downstream calls use the service's own managed identity, or On-Behalf-Of when the user's identity genuinely matters.

### The edge: Front Door, WAF DRS 2.2 and DDoS Protection

The edge has three jobs, and only three.

**1. Absorb volume.** Azure Front Door is a global edge network. Since May 2026 it uses unicast routing: DNS steers each user to a nearby point of presence, chosen from the client's (or their resolver's) IP. A request from Leeds lands on a Microsoft edge site near Leeds, and a flood from a botnet is spread across the many sites its machines resolve to. Front Door's platform includes infrastructure-level DDoS protection for the traffic it fronts. For public IPs that *aren't* behind Front Door (Azure Firewall's public IPs, a VNet-injected APIM's public IP), you buy **Azure DDoS Protection**: either **DDoS Network Protection** (a plan attached to VNets, covering their public IPs, with rapid-response support and cost protection) or **DDoS IP Protection** (per public IP, cheaper for a handful of IPs). Network Protection carries a fixed monthly fee in the low thousands of pounds, so check the pricing page before you put it in a business case.

**2. Block known-bad requests.** The WAF policy runs Microsoft's **Default Rule Set**. **DRS 2.2** is GA on Front Door (since 17 March 2026) and on Application Gateway (February 2026). It's based on OWASP CRS 3.3.4 plus Microsoft Threat Intelligence rules, at paranoia level 1 by default. DRS 2.x uses **anomaly scoring**: each matching rule adds points, and the request is blocked only when the total crosses the threshold. Add **custom rules** for things the managed set can't know: rate limits on sensitive paths, geo restrictions if your licence allows only UK and EU merchants, and blocks on headers your app never uses.

**3. Hide the origin.** A WAF you can walk around is decoration. The origin must accept traffic *only* from your Front Door profile:

- **Best:** Front Door Premium with a **Private Link origin**. The origin has no public endpoint at all. Check the current list of supported origin types for your backend.
- **Good:** the origin allows only the `AzureFrontDoor.Backend` service tag **and** checks the `X-Azure-FDID` header against your profile's ID. The service tag alone isn't enough: it covers every Front Door profile in Azure, including an attacker's.

> **Watch out!** Behind Front Door, the client IP your app sees is Front Door's. If you rate-limit by `context.Request.IpAddress` in APIM, every merchant shares one bucket per edge node. Rate-limit by the token's identity, or by `X-Azure-ClientIP` (which Front Door sets), never by a header a client could set on its own.

**The everyday analogy:** a football stadium. Stewards on the approach roads spread the crowd across many gates (absorb volume), the turnstiles search bags for known banned items (block known-bad), and nobody gets in through the players' entrance round the back (hide the origin). Where the analogy breaks: stewards can't check every ticket's seat number. The edge doesn't know who owns which payout; that's the service's job.

**A worked example: the tester's probe, after the fix.** The tester sends the same SQL-injection probe two ways. Straight to `vaultpay-api.azurewebsites.net`: the origin now has no public endpoint, so the connection fails. Through Front Door: the probe matches several SQL-injection rules, the anomaly score crosses the threshold, and the WAF, now in Prevention mode, returns 403. The WAF log records the rule IDs, which become evidence for Usha.

**Edge cases and exceptions:**

- **Many merchants behind one IP.** An accounting firm's office, or a mobile carrier's NAT, puts hundreds of users behind one address. A per-IP rate rule of 60 a minute can block them all. Keep edge limits coarse and put the real per-user limit in APIM.
- **Very large bodies.** WAF body inspection has size limits, and receipt uploads can exceed them. Check the current limits, and route large uploads straight to storage with a short-lived, narrowly scoped upload URL rather than through the WAF.
- **An attacker pins one edge address.** With unicast routing, a botnet can aim at one point of presence instead of letting DNS spread it. Front Door's platform protection still applies, but don't assume the spreading is automatic.

> **Boundary check:** the WAF blocks **known shapes** of attack. It can't see business logic: a perfectly formed request for someone else's payout passes every rule. And a WAF is only as good as its tuning; too many exclusions and it's back to decoration.

> 🔗 **Deep dive:** the rule-set mechanics, anomaly thresholds and exclusion tuning are in [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score). The full Front Door Premium Bicep with a Private Link origin is in [Front Door Premium with a WAF policy and a Private Link origin](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep).

### The gateway: APIM as a policy enforcement point

**The everyday analogy:** the reception desk of an office building. The receptionist checks your visitor pass against today's list, sends away anyone without one, and peels off the "VIP" sticker you wrote yourself before you go up.

Azure API Management is the second door. It's where you reject requests that are well-formed HTTP but have no business reaching your code. APIM has two token-validation policies:

| Policy | Use it for | Notes |
|---|---|---|
| `validate-azure-ad-token` | Tokens from a **Microsoft Entra ID** workforce tenant: staff tools, service-to-service calls | Simpler: you give the tenant ID, audiences, allowed client app IDs and required claims |
| `validate-jwt` | Tokens from **any** OpenID Connect issuer: Entra External ID, partners, other IdPs | You give the `openid-config` URL, issuers, audiences and claims |

VaultPay uses both: `validate-jwt` for merchant traffic (tokens from the External ID tenant, whose issuer is on a `ciamlogin.com` host) and `validate-azure-ad-token` for the admin API and internal callers (tokens from the workforce tenant).

Here's what the gateway does with three bad requests and one good one:

```mermaid
sequenceDiagram
  participant C as Caller
  participant AP as Azure API Management
  participant E as Microsoft Entra ID
  participant PA as Payouts API
  C->>AP: POST /payouts, no Authorization header
  AP-->>C: 401 Unauthorized, WWW-Authenticate Bearer
  C->>AP: POST /payouts, Bearer token with aud api://vaultpay-ledger
  AP->>E: GET openid-configuration and JWKS, cached after first call
  AP-->>C: 401 Unauthorized, audience not allowed
  C->>AP: POST /payouts, valid token, eleventh call this minute
  AP-->>C: 429 Too Many Requests, Retry-After 34
  C->>AP: POST /payouts, valid token, scp Payouts.Request
  AP->>PA: POST /payouts, X-Internal-Caller header stripped
  PA-->>AP: 202 Accepted
  AP-->>C: 202 Accepted
```

Notice the last hop: APIM **strips** any header the backend treats as meaningful, such as the old `X-Internal-Caller`. A gateway that passes client-supplied trust headers through is a gateway that lets clients vote on their own trust.

> **Aha!** A rate limit isn't only a DoS control. On a payouts API it's a **fraud** control. A stolen session that can request 10 payouts a minute does less damage than one that can request 10,000. Put limits on sensitive business flows (OWASP API6:2023), not just on raw volume.

**Edge cases and exceptions:**

- **A new API without the policy.** Someone publishes an API and forgets the token fragment. Put the validation in a policy at the product or all-APIs scope, and test every API for "no token gives 401" in the pipeline (ZT-02).
- **App-only tokens have no user.** Keying a rate limit on `oid` works for merchants; for app-only callers, key on the client ID (`azp` or `appid`) instead, or all apps share one bucket.
- **The JWKS fetch fails.** APIM caches signing keys. If Entra's metadata is unreachable for a while, cached keys keep working; a brand-new gateway unit without a cache can't validate. Know which behaviour your tier has, and check the docs.

> **Boundary check:** APIM sees the token and the request, not your data. It can enforce "this caller has `Payouts.Request`", never "this merchant owns account 1042". And it's on the hot path for every call, so complex policy logic costs latency for everyone.

> 🔗 **Deep dive:** the gateway as an architectural pattern is in Design Patterns: [Pattern: Gatekeeper](#dp-ops-security/h-pattern-gatekeeper). APIM's broader role (routing, versioning, products) is in Services: [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk) and [Tokens in every service](#services-gateways/h-tokens-in-every-service).

### Private Endpoints and VNet integration

**The everyday analogy:** a company's internal phone extension. Outsiders call the public switchboard number; staff dial 4412 and go straight through. Disable the switchboard and only extensions work. But the staff phone book (DNS) must list the extension, or people keep dialling the switchboard and getting no answer.

A **Private Endpoint** is a network interface in *your* subnet, with a private IP from *your* address space, that connects to one specific PaaS resource (one SQL server, one storage account, one key vault) over **Private Link**. Traffic never touches the public internet, and once you set the resource's **public network access** to Disabled, the public endpoint stops accepting connections at all.

The trick is DNS. Your connection string still says `vaultpay-sql.database.windows.net`, and the TLS certificate is still issued for that name. Azure makes it work with a CNAME chain and a **private DNS zone**:

```mermaid
sequenceDiagram
  participant PA as Payouts API in spoke
  participant DNS as Azure DNS 168.63.129.16
  participant PZ as Private DNS zone privatelink.database.windows.net
  participant PE as Private Endpoint 10.20.3.4
  participant SQL as Azure SQL logical server
  PA->>DNS: A query for vaultpay-sql.database.windows.net
  DNS->>DNS: public answer is CNAME vaultpay-sql.privatelink.database.windows.net
  DNS->>PZ: zone linked to this VNet, look up vaultpay-sql
  PZ-->>DNS: A record 10.20.3.4
  DNS-->>PA: CNAME chain, then A 10.20.3.4
  PA->>PE: TCP 1433 to 10.20.3.4, TLS with SNI vaultpay-sql.database.windows.net
  PE->>SQL: Private Link carries the connection
  SQL-->>PA: TLS server certificate for database.windows.net names, login proceeds
```

If the zone isn't linked, or a custom DNS server doesn't forward to Azure DNS, the name resolves to the **public** IP, the connection hits a disabled public endpoint, and you get a confusing "deny public network access" error. That's the single most common Private Endpoint failure, and it's why the Azure Infrastructure track gives it a whole chapter.

> 🔗 **Deep dive:** private DNS zones, the DNS Private Resolver and hybrid name resolution are covered in [Azure Infrastructure Chapter 4](#az-private-endpoints-dns). The Services track walks through the same move for a smaller estate in [Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet).

**VNet integration** is the other half for App Service and similar platforms. A Private Endpoint gives a resource a private *inbound* address. **VNet integration** gives an App Service a private *outbound* path: its calls leave from a delegated subnet in your VNet, so they can reach Private Endpoints, and (with all outbound traffic routed through the VNet) they hit your UDRs and your firewall. VaultPay's services use both: a Private Endpoint so APIM can reach them privately, and VNet integration so they can reach SQL, Key Vault and Service Bus privately and so their egress is controlled.

> **Watch out!** By default, NSGs and UDRs **don't apply** to Private Endpoint traffic. To make them apply, set the subnet's `privateEndpointNetworkPolicies` to `NetworkSecurityGroupEnabled`, `RouteTableEnabled` or `Enabled`. And a UDR must be at least as broad as the VNet prefix to override a Private Endpoint's /32 route; `0.0.0.0/0` won't do it.

**A worked example: the SQL cutover, in the safe order.**

1. Create the Private Endpoint and its DNS zone group. Public access is still on, so nothing changes yet.
2. From the Payouts API's integration subnet, resolve `vaultpay-sql.database.windows.net`. It must return 10.20.3.4, the private IP.
3. Watch a day of SQL audit logs: every login should now arrive from the private range.
4. Only then set public network access to Disabled.

Keshav skipped steps 2 and 3 for Key Vault on a Friday afternoon; that's [the war story below](#h-the-private-endpoint-that-resolved-publicly).

**Edge cases and exceptions:**

- **A Private Endpoint can reach anyone's resource.** Nothing stops a workload creating a Private Endpoint to a storage account in an **attacker's** subscription and copying data to it privately. Restrict who can create Private Endpoints, and use Azure Policy to limit which resources they may target.
- **One service, several sub-resources.** A storage account has separate endpoints for blob, file, queue, table and Data Lake (`dfs`). A blob Private Endpoint doesn't cover `dfs`. Create one per sub-resource you use.
- **Two zones with the same name.** If two VNets each link their own `privatelink.database.windows.net` zone, a resource registered in one is invisible from the other. Keep one zone per name, linked from the hub.

> **Boundary check:** a Private Endpoint is a network path, not an authentication. Anything that can reach the private IP can still try to log in, which is why Entra-only authentication and least-privilege database roles stay on. It also says nothing about **outbound** data; that's egress control.

### NSGs, ASGs and segmentation

Segmentation answers "assume breach": if the merchant-portal service is compromised, what can it reach? In a flat network, everything. In a segmented one, only what it needs.

**The everyday analogy:** fire doors in a hospital. A fire in one ward is held there long enough for everyone else to carry on. The doors don't stop the fire starting; they stop it becoming the whole building.

VaultPay moves to a hub-and-spoke layout with four spokes, each in its own subscription under the Corp landing zone:

```mermaid
flowchart TB
  Hub["Azure Firewall<br/>hub, east-west and egress"]
  Edge["Edge spoke<br/>Azure API Management"]
  Merch["Merchant spoke<br/>portal, invoices, expenses"]
  Pay["Payments spoke<br/>payouts, ledger, bank accounts"]
  Data["Data spoke<br/>reporting, exports"]
  Bastion["Azure Bastion<br/>in hub"]
  Edge -->|"443 to service PEs only"| Merch
  Edge -->|"443 to service PEs only"| Pay
  Merch -->|"via firewall, ledger read API only"| Hub
  Hub -->|"443 allowed"| Pay
  Data -->|"denied by default"| Hub
  Bastion -->|"RDP and SSH to admin subnet only"| Pay
  Pay -->|"egress allow list"| Hub
```

The rules that make it work:

- **Default deny** inside each NSG, with explicit allows. Azure's default NSG rules allow all traffic *within* the VirtualNetwork tag, which includes peered VNets, so "default deny" means adding your own deny-all rule above the defaults.
- **Spoke-to-spoke traffic goes through the firewall.** Peering is non-transitive, so spokes can't talk directly unless you peer them. Don't. Route spoke traffic to the hub firewall with UDRs, and allow only named flows.
- **NSG rules by subnet for App Service.** ASGs attach to NICs, so they're great for VMs but don't apply to App Service VNet integration. Write those rules by the integration subnet's prefix.
- **Never use `AzureCloud` as a source.** It's every Azure IP in the region or world, including attackers'. It's the service-tag version of "Allow Azure services".

> **Attacker's view:** In a flat network, my first compromised foothold is my last hard step. I enumerate, I find the database, I find the admin API, I move sideways with whatever credentials are lying around. In a segmented network with identity on every call, my foothold can reach three things, each of which asks me for a token I don't have. I have to start again, noisily.

**A worked example: a compromised merchant portal, before and after.**

| The attacker tries to reach | Flat network in month 3 | Segmented, month 4 |
|---|---|---|
| Azure SQL for payouts | Port 1433 open, SQL login available | No route from the merchant spoke; Entra-only auth anyway |
| The Ledger API | Reachable, trusted by IP | Through the firewall to the read API only, and it wants a role the portal doesn't have |
| The payout partner | Outbound internet open | Firewall denies: the FQDN is allowed for the payments spoke only |
| Other merchants' invoices | Same database | Still reachable through the portal's own API, so object-level checks still matter |

**Edge cases and exceptions:**

- **Peered VNets count as "VirtualNetwork".** The default `AllowVnetInBound` rule admits peered spokes too. Your own deny rule must sit above it.
- **Platform services need their own rules.** Some Azure services need specific inbound or outbound tags (APIM's management endpoint, for example). A blanket deny-all breaks them; check each service's documented requirements.
- **Rules by IP drift.** When a subnet is resized or an app moves, IP-based rules quietly go stale. Review the segmentation matrix whenever the address plan changes.

> **Boundary check:** segmentation limits **where** an attacker can go, not **what** they can do once there. The last row of the table is the point: the portal's own legitimate path to invoices is still open, so BOLA checks inside the API remain essential.

> 🔗 **Deep dive:** the packet-level mechanics (system routes, UDRs, effective routes) are in [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes).

### Azure Firewall and egress control

Most teams think about inbound traffic and forget outbound. But outbound is where data leaves, where malware calls home, and where SSRF bugs reach things they shouldn't. In month 5 (Chapter 7), the penetration tester will find an SSRF bug in VaultPay's receipt-image fetcher. Egress control decides whether that bug can fetch `http://attacker.example/` or not.

```mermaid
sequenceDiagram
  participant PO as Payout adapter in payments spoke
  participant RF as Receipt fetcher in merchant spoke
  participant FW as Azure Firewall
  participant PT as Payout partner API
  participant X as Unknown internet host
  PO->>FW: CONNECT api.payout-partner.example 443, SNI api.payout-partner.example
  FW->>FW: application rule allows payments spoke to this FQDN
  FW->>PT: TLS forwarded
  PT-->>PO: 201 Created
  RF->>FW: GET http://x.attacker.example/collect
  FW->>FW: no rule matches, default deny, log to Sentinel
  FW-->>RF: connection reset
```

**The everyday analogy:** a company post room that only sends parcels to addresses on an approved list. A parcel addressed anywhere else comes back, and the post room notes who tried to send it.

Azure Firewall SKUs, in one line each:

- **Basic:** about 250 Mbps, fixed two instances, threat intel in alert mode only. Fine for a tiny estate.
- **Standard:** L3 to L7, FQDN application rules, web categories, autoscale to about 30 Gbps. VaultPay's choice.
- **Premium:** adds TLS inspection, signature-based IDPS and URL filtering. Worth it when you must inspect payloads (regulated egress, malware hunting). It's not a substitute for token validation.

> **Aha!** Since 31 March 2026, new VNets default to **private subnets** with no implicit outbound internet access. That's a gift for Zero Trust: egress becomes something you design (through a firewall, NAT Gateway or explicit public IP) rather than something you forget. Details are in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

**Edge cases and exceptions:**

- **Wildcards that include strangers.** An application rule for `*.blob.core.windows.net` lets a compromised service upload to **any** storage account in Azure, including an attacker's. Allow the exact account names you use.
- **Non-HTTP traffic.** Application rules work on HTTP and TLS host names. For other protocols, FQDN network rules need the firewall's DNS proxy, so the firewall and the client resolve names the same way.
- **Shared partner addresses.** A partner behind a CDN shares IPs with thousands of other sites, so an IP rule admits them all. Use FQDN rules for anything behind a CDN.

> **Boundary check:** an egress allow list stops traffic to **unknown** places. It can't stop data leaving to an **allowed** place: if the receipt fetcher may reach a storage account, a bug can still copy data into it. Keep each spoke's list short and owned.

### Service-to-service authentication

Inside the estate, how does the Ledger API know a call really came from the Payouts API? Not by IP. By token. The Payouts API's managed identity gets an Entra token for the Ledger API's audience, with an **app role** the Ledger API defined, and the Ledger API validates it exactly as it would a user token.

```mermaid
sequenceDiagram
  participant PA as Payouts API
  participant MI as Managed Identity endpoint
  participant E as Microsoft Entra ID
  participant LG as Ledger API
  PA->>MI: GET IDENTITY_ENDPOINT, resource api://vaultpay-ledger, header X-IDENTITY-HEADER
  MI->>E: client credentials for the managed identity, no secret leaves the platform
  E-->>MI: access token, aud api://vaultpay-ledger, roles Ledger.Reserve, idtyp app
  MI-->>PA: 200 access_token, expires_on
  PA->>LG: POST /reservations, Authorization Bearer token
  LG->>LG: check iss, aud, signature, roles contains Ledger.Reserve
  LG-->>PA: 201 Created, Location /reservations/r_552
```

Three details make this secure rather than decorative:

1. **The Ledger API defines app roles** (`Ledger.Reserve`, `Ledger.Read`) and has **assignment required** turned on. Only identities an admin has assigned can get a token with those roles. A token with no roles, from some other identity in the tenant, is refused.
2. **The Ledger API checks `roles`, not just "is it a valid token".** A valid token proves who's calling. It doesn't prove they're allowed.
3. **The audience is exact.** A token for `api://vaultpay-payouts` must not work at the Ledger API. That stops confused-deputy attacks where a service replays a token it received.

**The everyday analogy:** a staff ID badge that opens only the doors on your list. The badge proves who you are; the door's list decides whether you're allowed in. A badge with no list entry is a nice photo and nothing more.

**Edge cases and exceptions:**

- **Role changes aren't instant.** Managed identity tokens are cached by the platform, and a removed role can linger until the cached token expires, which can take hours. Check the current docs, and for an urgent cut-off, block at the network or disable the identity's assignment and restart.
- **A system-assigned identity is recreated.** Delete and redeploy an app, and its system-assigned identity gets a new object ID, so role assignments silently stop matching. Prefer user-assigned identities for anything with assignments elsewhere.
- **Several apps share one user-assigned identity.** Convenient, but every app now holds every role. Use one identity per workload that needs different permissions.

> **Boundary check:** a valid workload token proves **which service** is calling, not that the service is behaving. A compromised Payouts API still holds `Ledger.Reserve`. Keep each role as narrow as the operation, and log calls by `appid` so misuse is visible.

> 🔗 **Deep dive:** creating the identities, assigning app roles and removing secrets are covered in [Chapter 4](#sec-managed-identity). The SwiftBite version of the same pattern is in [Step 5: services prove who they are to each other](#services-security/h-step-5-services-prove-who-they-are-to-each-other).

### mTLS: when it beats managed identity, and when it's overkill

**Mutual TLS** means both sides present a certificate during the TLS handshake. The server proves its name to the client (normal TLS), and the client proves its identity to the server.

```mermaid
sequenceDiagram
  participant PO as Payout adapter
  participant BK as Payout partner gateway
  PO->>BK: ClientHello, SNI api.payout-partner.example
  BK-->>PO: ServerHello, server certificate, CertificateRequest listing accepted CAs
  PO->>PO: verify server chain and name
  PO->>BK: client certificate chain, CertificateVerify signed with the private key
  BK->>BK: chain to the CA pinned for VaultPay, EKU clientAuth, not revoked
  BK->>BK: map certificate subject to partner account VaultPay
  BK-->>PO: Finished, channel established
  PO->>BK: POST /v1/payouts, Authorization Bearer token bound to cert thumbprint
  BK-->>PO: 201 Created
```

**The everyday analogy:** at a border, both travellers show passports to each other before talking business. Normal TLS is only the border guard showing a badge to you; mTLS is you showing yours back.

mTLS is strong. It's also operationally heavy: you run (or rent) a CA, issue certificates, rotate them before expiry, handle revocation, and debug handshakes that fail with unhelpful errors at 02:00. So the question isn't "is mTLS secure?". It's "what does it add over what I already have?"

```mermaid
flowchart TD
  Q1{"Do both ends live in<br/>your own tenant?"}
  Q2{"Does a regulator or partner<br/>require certificate auth?"}
  Q3{"Is the client unable to<br/>get an OAuth token?"}
  Q4{"Do you need tokens that are<br/>useless if stolen?"}
  MI["Managed identity token<br/>plus normal TLS"]
  MT["mTLS at the boundary"]
  BOTH["mTLS plus a<br/>certificate-bound token"]
  DP["DPoP or mTLS-bound tokens<br/>on that flow only"]
  Q1 -->|"Yes"| Q4
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| BOTH
  Q2 -->|"No"| Q3
  Q3 -->|"Yes"| MT
  Q3 -->|"No"| BOTH
  Q4 -->|"No"| MI
  Q4 -->|"Yes"| DP
```

**mTLS beats managed identity when:**

- **The other side isn't in your Entra tenant**, and can't use workload identity federation: a bank's payout rail, a card network, an on-premises HSM. VaultPay's payout partner requires mTLS. That's not a choice; it's the contract.
- **A standard requires it.** Open-banking style profiles (FAPI) require sender-constrained tokens, and RFC 8705 defines how to bind an access token to a client certificate so a stolen token is useless without the private key.
- **The client can't do OAuth.** Some devices and legacy systems can hold a certificate but can't run a token flow.
- **You receive webhooks.** VaultPay's partner calls *back* with status updates. mTLS on the webhook endpoint (plus a signature on the payload) proves the caller is the partner, not someone who guessed the URL.

**mTLS is overkill when:**

- **Both ends are your own services in Azure.** A managed identity token over TLS already gives you strong workload identity, short-lived credentials (rotated by the platform), per-API audiences and per-operation roles. mTLS on top adds a certificate lifecycle and gives you very little extra.
- **You're adopting a service mesh *only* to get mTLS.** A mesh is a big platform decision. If your real need is "services authenticate each other", tokens do it with less machinery. (Meshes earn their place for traffic policy and observability; that's a story for the Kubernetes track.)
- **TLS is terminated before your code sees it.** On App Service, the platform terminates TLS and forwards the client certificate in the `X-ARR-ClientCert` header. That's fine, but if anyone can reach your app another way and set that header, your "mTLS" is a header check. Make sure the only path in is the platform front end.

> **Aha!** mTLS proves which *machine* is calling. A token proves which *workload* is calling, with which *permissions*, for which *API*. For your own services, the token is the richer proof. For partners outside your trust domain, mTLS is often the only proof you can share.

**Edge cases and exceptions:**

- **The certificate expires on a bank holiday.** The most common mTLS outage. Alert at 30 and 7 days before expiry, keep the next certificate pinned alongside the current one, and rehearse rotation with the partner.
- **Revocation checks fail.** With online revocation checking, an unreachable revocation server can make every handshake fail, or be silently skipped. Decide which, and test it.
- **TLS ends before your code.** Wherever TLS terminates (Application Gateway, App Service), the certificate arrives as a header. The header is only trustworthy if that front end is the **only** way in.

> **Mini-challenge:** the payout partner offers VaultPay a choice for webhooks: mTLS only, or a signed payload (HMAC) only. Which do you pick, and why isn't either enough on its own?
>
> <details><summary>Answer</summary>
>
> Ask for both, and if you must choose one, take the signed payload: it protects the content even through proxies and is easier to rotate, while mTLS alone proves the caller but not that the body arrived unchanged after TLS ended. Neither stops a **replay** of a genuine message, or a genuine but wrong status. That's why VaultPay adds a timestamp, event-ID dedupe and a re-fetch from the partner's API ([Chapter 6](#sec-threat-modeling/h-mitigation-t02-verifying-the-partner-webhook)).
>
> </details>

### Just-in-time access and PIM

The last layer is humans. In month 3, 14 people have the Owner role on the production subscription, permanently. Every one of those accounts is a way in, and every one is a password-plus-phone away from being phished.

**Privileged Identity Management (PIM)** changes "Owner on payroll" into "Owner on request". People are **eligible** for a role, not **active** in it. To use it, they activate: with MFA, a justification, sometimes an approval, for a limited time. Then it lapses.

```mermaid
stateDiagram-v2
  [*] --> Eligible: assigned through an access package
  Eligible --> PendingApproval: activate with MFA and justification
  PendingApproval --> Active: approver accepts
  PendingApproval --> Eligible: denied or expired
  Eligible --> Active: self-activate, low-risk roles only
  Active --> Eligible: duration ends, at most 4 hours
  Active --> Eligible: user deactivates early
  Eligible --> Removed: quarterly access review says no
  Removed --> [*]
```

PIM covers Entra roles, Azure resource roles and group membership (PIM for Groups, useful when access is granted through a group). It needs Entra ID P2 or Entra ID Governance licences for the people who use it. Think of a hotel safe-deposit box: the key is handed over at the desk with a signature, for the time you need it, and then it goes back on the hook. Pair it with:

- **Conditional Access authentication context**, so activating a sensitive role demands phishing-resistant MFA from a compliant device;
- **Azure Bastion**, so nobody needs a public IP or an open RDP or SSH port to reach a VM;
- **JIT VM access** in Defender for Cloud (a Defender for Servers feature; check which plan includes it), which opens a management port for one source IP for a few hours, if you can't remove the port entirely.

**A worked example: Keshav's Friday fix, under PIM.** At 16:40 Keshav needs to change the hub's DNS forwarding. He opens PIM, activates Network Contributor on the connectivity subscription for two hours, writes "Private DNS forwarding for the Key Vault zone", and completes phishing-resistant MFA on his compliant laptop. The activation is logged with his justification. At 18:40 the role lapses on its own. An auditor sampling the change later finds a named person, a reason, a time window and the change itself.

**Edge cases and exceptions:**

- **Access through a group.** If a group is permanently assigned Owner, PIM on the role does nothing for its members. Put the **group membership** under PIM for Groups, or assign the role to the group as eligible.
- **The approver is on holiday.** A single approver turns an emergency into an outage. Name at least two approvers per sensitive role.
- **Break-glass accounts.** Keep two permanently active emergency accounts outside PIM, monitored by an alert on every sign-in. They're the exception that makes the rule safe.

> **Boundary check:** PIM shortens **how long** privilege exists, not **what** an admin can do while it's active. A phished admin who activates a role is still an admin for those two hours. Pair it with phishing-resistant MFA and alerts on sensitive activations.

> 🔗 **Deep dive:** the governance side of PIM (role settings, approval chains, access reviews) is in [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll). Bastion's design is in [Bastion: nobody needs a public IP to log in](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in).

### VaultPay after: the whole picture

```mermaid
flowchart LR
  Users["Merchants and staff"] --> AFD["Azure Front Door<br/>WAF DRS 2.2, Prevention"]
  AFD --> APIM["Azure API Management<br/>token validation, rate limits"]
  APIM --> PE1["Private Endpoint<br/>Payouts API"]
  PE1 --> App["App Service<br/>Payouts API"]
  App -->|"managed identity token"| Ledger["App Service<br/>Ledger API"]
  App --> PE2["Private Endpoint<br/>Azure SQL"]
  App --> PE3["Private Endpoint<br/>Key Vault"]
  App -->|"egress"| FW["Azure Firewall<br/>FQDN allow list"]
  FW -->|"mTLS"| Partner["Payout partner"]
  Entra["Microsoft Entra ID"] -.->|"tokens"| APIM
  Entra -.->|"tokens"| App
  Def["Defender for Cloud"] -.->|"posture and alerts"| App
```

And the order you did it in, because Zero Trust is a journey, not a big-bang release:

```mermaid
timeline
  title VaultPay Zero Trust rollout
  Month 3 week 1 : SQL public access disabled, Entra-only auth : AzureCloud allow rule removed : Jump box deleted, Bastion added
  Month 3 week 2 : Private Endpoints for SQL, Key Vault, Storage, Service Bus : Private DNS zones linked from the hub
  Month 3 week 3 : Front Door origins locked, FDID check in APIM : WAF to Prevention on DRS 2.2
  Month 3 week 4 : APIM token validation on every API : App roles on internal APIs
  Month 4 : Spokes split, firewall egress allow list : PIM for every Owner and Contributor
  Month 5 : mTLS to payout partner and webhooks : Policy denies public endpoints by default
```

## Boundaries, trade-offs and traps

### When to use it

- **Client type: anything that calls an API.** Every browser, mobile app, service and partner gets an identity and a token. There are no exceptions for "internal".
- **Trust boundary: every hop that crosses one.** Internet to edge, edge to gateway, gateway to service, service to service, service to data, and service to the outside world (egress). Each crossing gets a check.
- **Compliance trigger: PCI DSS, SOC 2, ISO 27001, or any regulator that asks about segmentation.** Segmenting the systems that touch money or card data shrinks your audit scope. It's cheaper to defend a small, well-segmented zone than a large flat one.
- **Data stores: always.** Private Endpoints and disabled public access for SQL, Storage, Key Vault, Cosmos DB, Service Bus and AI services handling sensitive data.
- **Privileged humans: always.** PIM for every role that can change production or read sensitive data.

### When NOT to use it (or not yet)

- **Don't use IP allow lists as authentication.** Use them as a *filter* in addition to identity, never as the identity. "Only from our office IP" is how Finding 2 happened.
- **Don't put mTLS everywhere "for Zero Trust".** For your own Azure services, managed identity tokens already give you workload identity. mTLS everywhere adds a certificate estate and outages from expired certificates, for little extra protection. Use mTLS at boundaries where tokens can't reach.
- **Don't double-WAF.** One WAF at the edge, tuned and in Prevention mode, beats two WAFs in Detection mode tuned by two people. Add a regional Application Gateway WAF only when traffic reaches the region *without* going through Front Door.
- **Don't buy DDoS Network Protection for an estate whose only public entry point is Front Door.** Front Door already absorbs volumetric attacks for the traffic it fronts. Buy it when you have other public IPs that matter.
- **Don't run Azure Firewall Premium TLS inspection on traffic you already authenticate end to end** unless a requirement needs payload inspection. It adds latency, certificate management and a place where plaintext exists.
- **Don't move a three-service startup to four spokes and a hub on day one.** Start with Private Endpoints, token validation and PIM. Add spokes when the estate and the audit scope justify them.

### Hard boundaries and security traps

- **"Allow Azure services and resources to access this server".** Admits any Azure customer's IPs. Turn it off. Use Private Endpoints and disable public network access.
- **The `AzureCloud` service tag as a source.** Same problem at the NSG or access-restriction level.
- **The `AzureFrontDoor.Backend` tag without the FDID check.** Admits *every* Front Door profile in Azure, including one an attacker can create cheaply on their own subscription.
- **Trust headers from clients.** `X-Internal-Caller`, `X-Forwarded-For`, `X-ARR-ClientCert`, `X-User-Id`. If a client can set it, a client can lie with it. Strip them at the gateway and only trust values your platform sets.
- **Private Endpoint without DNS.** The name resolves publicly, the app fails, someone re-enables public access "just for now". Fix the DNS instead.
- **`validate-jwt` without an audience.** It accepts any valid token from your tenant, for any API, including tokens issued to other apps. Always pin the audience, the issuer and, for internal APIs, the allowed client app IDs.
- **Token replay.** A bearer token works for whoever holds it until it expires. Short lifetimes, exact audiences and (for the highest-risk flows) sender-constrained tokens with DPoP or mTLS binding limit the damage.
- **Broad RBAC on managed identities.** A service with Contributor on its subscription is one SSRF away from deleting it. Give data-plane roles on the specific resource: "Key Vault Secrets User" on one vault, "Azure Service Bus Data Sender" on one queue.
- **Token bloat.** Putting every group in the token makes headers huge (some proxies reject large headers) and leaks your org chart. Use app roles per API, and the groups overage mechanism if you must use groups.
- **Rate-limiting by IP behind a proxy.** Covered above: you're limiting Front Door, not the attacker.
- **NSGs that apply to nothing.** An NSG on a Private Endpoint subnet does nothing unless network policies are enabled for that subnet.
- **Detection mode forever.** A WAF in Detection mode is a log generator. Set a date to switch to Prevention, tune exclusions narrowly, and go.

```mermaid
quadrantChart
  title VaultPay Zero Trust controls by effort and risk reduction
  x-axis Low effort --> High effort
  y-axis Low risk reduction --> High risk reduction
  quadrant-1 Plan and fund
  quadrant-2 Do this week
  quadrant-3 Nice to have
  quadrant-4 Question the value
  Disable public SQL: [0.15, 0.92]
  PIM for Owner roles: [0.22, 0.86]
  APIM token validation: [0.3, 0.8]
  Lock origin to Front Door: [0.28, 0.7]
  WAF to Prevention DRS 2.2: [0.35, 0.6]
  Private Endpoints everywhere: [0.6, 0.84]
  Egress allow list: [0.68, 0.72]
  DDoS Network Protection: [0.45, 0.35]
  mTLS on internal calls: [0.85, 0.25]
  Service mesh for mTLS only: [0.93, 0.2]
```

### How to choose: one rule

**Put an identity check at every trust boundary and a network control behind it; if you can only afford one, pick the identity check.** Network controls limit where an attacker can go. Identity checks decide what they can do when they get there. You need both, but a perfect network with no identity is a castle, and a perfect identity layer with a flat network is still defensible.

> **Mini-challenge:** Brijesh asks for the one thing to do this week, with two days of engineering time. Options: (a) DDoS Network Protection, (b) disabling public access on the payments SQL server, (c) mTLS between the 20 internal services. Which, and why not the others?
>
> <details><summary>Answer</summary>
>
> (b). It removes Finding 1, the highest-impact, lowest-effort item on the quadrant chart, and Entra-only authentication comes with it. (a) protects public IPs VaultPay mostly doesn't expose outside Front Door, which already absorbs volume. (c) adds a certificate estate for little gain over the managed identity tokens the services already use. The two days also need a slice for the DNS proof first, or (b) becomes the Friday war story.
>
> </details>

## Templates, policies and threat models

### Template 1: VaultPay's Zero Trust rulebook

Copy this into your architecture standards. Each rule has a test, so it can be checked by a pipeline or a policy, not just by a reviewer's memory.

| # | Rule | How it's enforced | How it's tested |
|---|---|---|---|
| ZT-01 | No data store has public network access | Azure Policy deny on `publicNetworkAccess` for SQL, Storage, Key Vault, Cosmos DB, Service Bus | Resource Graph query in the weekly compliance job |
| ZT-02 | Every API validates tokens in APIM **and** in code | APIM policy fragment required on every API, `AddMicrosoftIdentityWebApi` in the service template | Pipeline test calls each API with no token, wrong audience, expired token; expects 401 |
| ZT-03 | No IP-based trust | Access restrictions may filter, never authorise; no `AzureCloud` source in any NSG | Policy audit on NSG rules, code search for IP checks |
| ZT-04 | Origins accept only our Front Door | Private Link origin, or `AzureFrontDoor.Backend` tag plus FDID check | Direct call to origin hostname from outside must fail |
| ZT-05 | Service-to-service calls use managed identity tokens with app roles | App role assignment required on every internal API | Call with a token lacking the role; expect 403 |
| ZT-06 | Egress is allow-listed per spoke | UDR to Azure Firewall, application rules by FQDN | Firewall deny logs reviewed weekly; canary call to unknown host must fail |
| ZT-07 | WAF in Prevention on DRS 2.2 | Policy `mode` parameter in Bicep, reviewed exclusions only | Monthly WAF test suite with known-bad payload shapes |
| ZT-08 | No standing privileged access | PIM eligible only for Owner, Contributor, User Access Administrator, Key Vault Administrator | Access review quarterly, alert on any permanent active assignment |
| ZT-09 | No public management ports | Bastion only, policy deny on NSG rules allowing 22 or 3389 from the internet | Defender for Cloud recommendation count is zero |
| ZT-10 | Partner connections use mTLS plus a signed payload or bound token | Partner adapter template | Handshake test with an unknown client cert must fail |

### Template 2: segmentation matrix

Fill in one row per allowed flow. If a flow isn't in this table, it's denied.

| Source | Destination | Port | Path | Identity proof | Owner |
|---|---|---|---|---|---|
| Internet | Azure Front Door | 443 | Public | None at edge; token at APIM | Platform |
| Azure Front Door | Azure API Management | 443 | Front Door backend, FDID checked | Entra token (merchant or staff) | Platform |
| APIM subnet | Payouts API Private Endpoint | 443 | Edge spoke to payments spoke via firewall | Merchant token, aud payouts | Revati Dixit |
| Payouts API integration subnet | Ledger API Private Endpoint | 443 | Same spoke | Managed identity, role `Ledger.Reserve` | Revati Dixit |
| Payouts API integration subnet | Azure SQL Private Endpoint | 1433 | Same spoke | Managed identity, Entra-only auth | Revati Dixit |
| Payouts API integration subnet | Key Vault Private Endpoint | 443 | Same spoke | Managed identity, Key Vault Secrets User | Aniket Pawar |
| Payout adapter | Payout partner API | 443 | Via Azure Firewall, FQDN rule | mTLS plus bound token | Revati Dixit |
| Payout partner | Webhook receiver via Application Gateway | 443 | Public, mutual authentication at the gateway | mTLS plus HMAC signature | Revati Dixit |
| Azure Bastion | Admin subnet VMs | 22, 3389 | Hub to spoke | PIM-activated role, Conditional Access | Mukund Saran |
| Merchant spoke | Payments spoke | Any | Any | **Denied** | Mukund Saran |

### Template 3: STRIDE at the edge, filled in

A quick STRIDE pass on just the edge and gateway. [Chapter 6](#sec-threat-modeling) shows how to do this properly for a whole feature.

| Element | STRIDE | Threat | Control | Status |
|---|---|---|---|---|
| Front Door to origin | Spoofing | Attacker calls origin directly, skipping WAF | Private Link origin or FDID check | Done |
| APIM | Spoofing | Token for another API accepted | Audience and client app ID pinned | Done |
| APIM | Tampering | Client sets `X-Internal-Caller` | Header stripped in inbound policy | Done |
| APIM | Denial of service | Credential stuffing floods token endpoint | Front Door rate rule, External ID protections | Done |
| Payouts API | Elevation | Viewer role requests payout | Scope and role check in code | Done |
| SQL | Information disclosure | Public endpoint scanned | Public access disabled | Done |
| Egress | Information disclosure | SSRF exfiltrates to attacker host | Firewall default deny | Done |
| Admin | Elevation | Phished admin with standing Owner | PIM, phishing-resistant MFA | Month 4 |

### Template 4: Zero Trust readiness checklist for a new service

- [ ] Has its own user-assigned managed identity; no client secrets.
- [ ] Exposes app roles for every operation callers need; assignment required is on.
- [ ] Validates issuer, audience, signature, lifetime and roles in code.
- [ ] Is published through APIM with the standard token policy fragment.
- [ ] Inbound only through a Private Endpoint; public network access disabled.
- [ ] VNet-integrated with all outbound routed through the VNet.
- [ ] Every dependency it calls is listed in the segmentation matrix.
- [ ] Every external FQDN it calls is in the firewall allow list, with an owner.
- [ ] Logs requests with caller identity (the `oid` or `appid`), not tokens.
- [ ] Has a threat model from [Chapter 6](#sec-threat-modeling), reviewed in the last 12 months.

## Microsoft Entra and Azure implementation

### APIM: merchant API with `validate-jwt`

This policy sits on the Payouts API product. Merchant tokens come from VaultPay's External ID tenant. Named values (in double braces) hold the IDs so the policy has no hard-coded secrets. Shape only: check the docs for the exact External ID issuer format for your tenant.

```xml
<policies>
  <inbound>
    <base />
    <!-- 1. Only our Front Door profile may call this gateway -->
    <check-header name="X-Azure-FDID" failed-check-httpcode="403"
                  failed-check-error-message="Forbidden" ignore-case="true">
      <value>{{frontdoor-profile-id}}</value>
    </check-header>

    <!-- 2. Strip headers a client must never be able to set -->
    <set-header name="X-Internal-Caller" exists-action="delete" />
    <set-header name="X-User-Id" exists-action="delete" />

    <!-- 3. Validate the merchant token from the External ID tenant -->
    <validate-jwt header-name="Authorization" require-scheme="Bearer"
                  failed-validation-httpcode="401"
                  failed-validation-error-message="Unauthorized"
                  require-expiration-time="true" require-signed-tokens="true"
                  clock-skew="60" output-token-variable-name="jwt">
      <openid-config url="https://{{ciam-subdomain}}.ciamlogin.com/{{ciam-tenant-id}}/v2.0/.well-known/openid-configuration" />
      <audiences>
        <audience>{{payouts-api-client-id}}</audience>
      </audiences>
      <issuers>
        <issuer>https://{{ciam-tenant-id}}.ciamlogin.com/{{ciam-tenant-id}}/v2.0</issuer>
      </issuers>
      <required-claims>
        <claim name="scp" match="any" separator=" ">
          <value>Payouts.Request</value>
        </claim>
      </required-claims>
    </validate-jwt>

    <!-- 4. Rate limit per merchant user, not per IP -->
    <rate-limit-by-key calls="10" renewal-period="60"
        counter-key="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("oid", "anonymous"))"
        increment-condition="@(context.Response.StatusCode != 429)"
        retry-after-header-name="Retry-After" />

    <!-- 5. Daily cap on the sensitive business flow -->
    <quota-by-key calls="50" renewal-period="86400"
        counter-key="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("oid", "anonymous"))" />
  </inbound>
  <backend>
    <base />
  </backend>
  <outbound>
    <base />
    <!-- Don't leak backend details -->
    <set-header name="X-Powered-By" exists-action="delete" />
    <set-header name="Server" exists-action="delete" />
  </outbound>
  <on-error>
    <base />
  </on-error>
</policies>
```

**Edge cases and exceptions:**

- **The `anonymous` bucket.** If a token reached step 4 without an `oid`, every such caller would share one counter. Here `scp` is required, so only user tokens pass, and they always carry `oid`. If you ever relax the claim check, key on `azp` for app tokens.
- **Rate limits count per gateway.** In a multi-region APIM deployment, check whether counters are shared across regions or per region, so a limit of 10 isn't really 20. Check the current docs for your tier.

### APIM: internal and admin APIs with `validate-azure-ad-token`

The admin API (staff, workforce tenant) and internal service routes use the simpler policy. Allowed client application IDs stop a token issued to some other app in the tenant from working here.

```xml
<inbound>
  <base />
  <validate-azure-ad-token tenant-id="{{workforce-tenant-id}}"
      header-name="Authorization"
      failed-validation-httpcode="401"
      failed-validation-error-message="Unauthorized"
      output-token-variable-name="jwt">
    <client-application-ids>
      <application-id>{{ops-console-client-id}}</application-id>
    </client-application-ids>
    <audiences>
      <audience>api://vaultpay-payouts-admin</audience>
    </audiences>
    <required-claims>
      <claim name="roles" match="any">
        <value>Payouts.Limits.Write</value>
      </claim>
      <!-- Conditional Access auth context c1 = phishing-resistant MFA -->
      <claim name="acrs" match="any">
        <value>c1</value>
      </claim>
    </required-claims>
  </validate-azure-ad-token>
</inbound>
```

> **Try this yourself:** In a test APIM instance, put this policy on an echo API. Get a token for a *different* API in the same tenant (for example with `az account get-access-token --resource api://some-other-app`) and call the echo API with it. You should get `401`. Then remove the `audiences` block and try again. Watching it succeed is the fastest way to remember why the audience matters.

### Bicep: spoke subnet, NSG and a Private Endpoint for Azure SQL

This module creates the data subnet with NSG enforcement on Private Endpoints, a default-deny NSG, an Entra-only SQL server with public access disabled, and the Private Endpoint with its DNS zone group. The private DNS zone lives in the connectivity subscription and is passed in by ID. API versions are ones known to work at the time of writing; check the docs for the current ones.

```bicep
@description('Name prefix, for example pay-prod')
param prefix string
param location string = resourceGroup().location
param vnetName string
param dataSubnetPrefix string = '10.20.3.0/27'
param appIntegrationSubnetPrefix string = '10.20.2.0/26'
@description('Resource ID of privatelink.database.windows.net in the hub')
param sqlPrivateDnsZoneId string
@description('Entra group that administers the SQL server')
param sqlAdminGroupName string
param sqlAdminGroupObjectId string

resource vnet 'Microsoft.Network/virtualNetworks@2024-05-01' existing = {
  name: vnetName
}

resource nsgData 'Microsoft.Network/networkSecurityGroups@2024-05-01' = {
  name: 'nsg-${prefix}-data'
  location: location
  properties: {
    securityRules: [
      {
        name: 'Allow-App-To-Sql'
        properties: {
          priority: 100
          direction: 'Inbound'
          access: 'Allow'
          protocol: 'Tcp'
          sourceAddressPrefix: appIntegrationSubnetPrefix   // App Service: rules by subnet, not ASG
          sourcePortRange: '*'
          destinationAddressPrefix: dataSubnetPrefix
          destinationPortRange: '1433'
        }
      }
      {
        name: 'Deny-All-Inbound'                            // sits above the default AllowVnetInBound
        properties: {
          priority: 4000
          direction: 'Inbound'
          access: 'Deny'
          protocol: '*'
          sourceAddressPrefix: '*'
          sourcePortRange: '*'
          destinationAddressPrefix: '*'
          destinationPortRange: '*'
        }
      }
    ]
  }
}

resource dataSubnet 'Microsoft.Network/virtualNetworks/subnets@2024-05-01' = {
  parent: vnet
  name: 'snet-data'
  properties: {
    addressPrefix: dataSubnetPrefix
    networkSecurityGroup: { id: nsgData.id }
    privateEndpointNetworkPolicies: 'NetworkSecurityGroupEnabled'  // otherwise the NSG is ignored for PEs
    defaultOutboundAccess: false                                    // private subnet
  }
}

resource sql 'Microsoft.Sql/servers@2023-08-01' = {
  name: 'sql-${prefix}'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    publicNetworkAccess: 'Disabled'
    minimalTlsVersion: '1.2'
    administrators: {
      administratorType: 'ActiveDirectory'
      azureADOnlyAuthentication: true      // no SQL logins, no passwords
      principalType: 'Group'
      login: sqlAdminGroupName
      sid: sqlAdminGroupObjectId
      tenantId: subscription().tenantId
    }
  }
}

resource peSql 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: 'pe-${prefix}-sql'
  location: location
  properties: {
    subnet: { id: dataSubnet.id }
    privateLinkServiceConnections: [
      {
        name: 'sql'
        properties: {
          privateLinkServiceId: sql.id
          groupIds: [ 'sqlServer' ]
        }
      }
    ]
  }
}

resource peSqlDns 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: peSql
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'privatelink-database'
        properties: { privateDnsZoneId: sqlPrivateDnsZoneId }
      }
    ]
  }
}

output sqlFqdn string = sql.properties.fullyQualifiedDomainName
```

> **Watch out!** Setting `publicNetworkAccess: 'Disabled'` before the Private Endpoint and DNS are working will break every app at once. Deploy the Private Endpoint first, prove resolution from the app's subnet returns the private IP, *then* disable public access. Keshav learned this in month 3, week 2, at 16:55 on a Friday, which is why the rollout timeline says "week 2" for Private Endpoints and "week 1" only for the servers nobody used.

### Bicep: Front Door WAF policy on DRS 2.2 with a payouts rate rule

Custom rules run before managed rules. This one caps payout calls per client IP at the edge, as a coarse first layer; APIM's per-user limit is the fine one. The `groupBy` shape for rate-limit grouping varies by API version, so it's left out here; check the docs.

```bicep
param wafName string
@allowed([ 'Detection', 'Prevention' ])
param mode string = 'Prevention'

resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: wafName
  location: 'Global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: mode
      requestBodyCheck: 'Enabled'
      customBlockResponseStatusCode: 403
    }
    customRules: {
      rules: [
        {
          name: 'RateLimitPayouts'
          priority: 100
          enabledState: 'Enabled'
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold: 60
          matchConditions: [
            {
              matchVariable: 'RequestUri'
              operator: 'Contains'
              negateCondition: false
              matchValue: [ '/api/payouts' ]
              transforms: [ 'Lowercase' ]
            }
          ]
          action: 'Block'
        }
        {
          name: 'BlockInternalHeaders'
          priority: 110
          enabledState: 'Enabled'
          ruleType: 'MatchRule'
          matchConditions: [
            {
              matchVariable: 'RequestHeader'
              selector: 'X-Internal-Caller'
              operator: 'Any'
              negateCondition: false
              matchValue: []
            }
          ]
          action: 'Block'
        }
      ]
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType: 'Microsoft_DefaultRuleSet'
          ruleSetVersion: '2.2'
          ruleSetAction: 'Block'
          exclusions: []            // narrow, reviewed exclusions only, each with a ticket
        }
        {
          ruleSetType: 'Microsoft_BotManagerRuleSet'
          ruleSetVersion: '1.1'     // check the current bot rule set version
        }
      ]
    }
  }
}
```

> **Boundary check:** this per-IP rule is coarse on purpose. Behind a busy office or mobile network, one IP is many merchants, so the threshold is set high and the per-user limit lives in APIM. It slows a crude flood; it doesn't identify anyone.

### ASP.NET Core: the Ledger API checks the service's role

The receiving side of service-to-service calls. `Microsoft.Identity.Web` 4.x validates issuer, signature, lifetime and audience. The policy checks the role.

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "<workforce-tenant-id>",
    "ClientId": "<ledger-api-client-id>",
    "Audience": "api://vaultpay-ledger"
  }
}
```

```csharp
using Microsoft.Identity.Web;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddAuthentication()
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("CanReserve", p => p
        .RequireAuthenticatedUser()
        .RequireRole("Ledger.Reserve")                 // app role in the token's roles claim
        .RequireClaim("idtyp", "app"));                // app-only token, not a user token

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();

app.MapPost("/reservations", (ReservationRequest req) => Results.Created($"/reservations/{Guid.NewGuid()}", null))
   .RequireAuthorization("CanReserve");

app.Run();

record ReservationRequest(string MerchantId, decimal Amount, string Currency);
```

The `idtyp` claim only appears in app-only tokens if the API's app registration requests it as an optional claim; if you don't configure it, check for the absence of `scp` instead. Shape only: check the docs.

### ASP.NET Core: the Payouts API calls the Ledger API with its managed identity

```csharp
using Azure.Core;
using Azure.Identity;

var builder = WebApplication.CreateBuilder(args);

// In production, name the identity explicitly. DefaultAzureCredential is for local dev.
TokenCredential credential = builder.Environment.IsDevelopment()
    ? new DefaultAzureCredential()
    : new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["PayoutsIdentityClientId"]!));

builder.Services.AddSingleton(credential);
builder.Services.AddTransient<LedgerTokenHandler>();
builder.Services.AddHttpClient("ledger", c => c.BaseAddress = new Uri(builder.Configuration["LedgerBaseUrl"]!))
    .AddHttpMessageHandler<LedgerTokenHandler>();

var app = builder.Build();
app.Run();

sealed class LedgerTokenHandler(TokenCredential credential) : DelegatingHandler
{
    private static readonly TokenRequestContext Ctx = new(["api://vaultpay-ledger/.default"]);

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        // Azure.Identity caches tokens; this does not call Entra on every request.
        AccessToken token = await credential.GetTokenAsync(Ctx, ct);
        request.Headers.Authorization = new("Bearer", token.Token);
        return await base.SendAsync(request, ct);
    }
}
```

`ManagedIdentityId` is in recent `Azure.Identity` versions; older versions take the client ID as a constructor string. Check your package version.

### ASP.NET Core: an mTLS sketch for the partner webhook

VaultPay's payout partner calls a webhook with status updates. The endpoint requires a client certificate that chains to the partner's CA, maps the certificate to a known partner, and *still* verifies the payload signature (covered in [Chapter 6](#sec-threat-modeling)). This sketch runs on Kestrel directly (for example in a container); on App Service, see the note after it.

> **Watch out!** Front Door terminates TLS at the edge, so a client certificate never reaches your origin through it. For partner mTLS, terminate on something that validates client certificates: Application Gateway v2's **mutual authentication** (it checks the chain against a trusted client CA and can pass certificate details to the backend in a header), or the app itself behind a Layer 4 path. Check the current Front Door docs before assuming otherwise. VaultPay sends partner webhooks to a small Application Gateway with WAF and mutual authentication, and keeps Front Door for merchants.

```csharp
using System.Security.Claims;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using Microsoft.AspNetCore.Authentication.Certificate;
using Microsoft.AspNetCore.Server.Kestrel.Https;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(k => k.ConfigureHttpsDefaults(https =>
{
    https.ClientCertificateMode = ClientCertificateMode.RequireCertificate;
}));

// The partner's issuing CA, shipped with the app or loaded from Key Vault at start-up (.NET 9+ loader)
var partnerRoot = X509CertificateLoader.LoadCertificateFromFile("certs/payout-partner-root.cer");

builder.Services.AddSingleton<IPartnerRegistry, PartnerRegistry>();

builder.Services.AddAuthentication(CertificateAuthenticationDefaults.AuthenticationScheme)
    .AddCertificate(o =>
    {
        o.AllowedCertificateTypes = CertificateTypes.Chained;
        o.ChainTrustValidationMode = X509ChainTrustMode.CustomRootTrust;  // trust only the partner CA
        o.CustomTrustStore = new X509Certificate2Collection { partnerRoot };
        o.RevocationMode = X509RevocationMode.Online;
        o.ValidateCertificateUse = true;        // EKU must include client authentication
        o.ValidateValidityPeriod = true;
        o.Events = new CertificateAuthenticationEvents
        {
            OnCertificateValidated = ctx =>
            {
                var registry = ctx.HttpContext.RequestServices.GetRequiredService<IPartnerRegistry>();
                var thumb = ctx.ClientCertificate.GetCertHashString(HashAlgorithmName.SHA256);
                var partner = registry.FindByThumbprint(thumb);   // pinned list, rotated with the partner
                if (partner is null)
                {
                    ctx.Fail("Unknown client certificate");
                    return Task.CompletedTask;
                }
                ctx.Principal = new ClaimsPrincipal(new ClaimsIdentity(
                [
                    new Claim("partner_id", partner.Id),
                    new Claim(ClaimTypes.Role, "Webhook.Deliver")
                ], ctx.Scheme.Name));
                ctx.Success();
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();
var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();

app.MapPost("/webhooks/payout-status", (HttpContext http) =>
{
    // Next: verify the HMAC signature and timestamp, then re-fetch status from the partner API.
    return Results.Accepted();
}).RequireAuthorization(p => p.RequireRole("Webhook.Deliver"));

app.Run();

public interface IPartnerRegistry { Partner? FindByThumbprint(string sha256Thumbprint); }
public sealed record Partner(string Id);
public sealed class PartnerRegistry : IPartnerRegistry
{
    // Load pinned thumbprints from configuration; keep the current and next cert during rotation.
    public Partner? FindByThumbprint(string t) => null;
}
```

**On App Service**, the platform terminates TLS. Turn on client certificates for the app (`clientCertEnabled: true`, `clientCertMode: 'Required'`), then add `builder.Services.AddCertificateForwarding(o => o.CertificateHeader = "X-ARR-ClientCert")` and `app.UseCertificateForwarding()` before authentication. Only do this if the app is reachable *solely* through the App Service front end; otherwise anyone can send that header.

The outbound side (the adapter presenting VaultPay's certificate to the partner) loads the certificate from Key Vault with the service's managed identity and attaches it to a `SocketsHttpHandler`:

```csharp
using Azure.Security.KeyVault.Certificates;

var certClient = new CertificateClient(new Uri(builder.Configuration["KeyVaultUri"]!), credential);
X509Certificate2 clientCert = (await certClient.DownloadCertificateAsync("payout-partner-mtls")).Value;

builder.Services.AddHttpClient("partner")
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
    {
        SslOptions = { ClientCertificates = new X509CertificateCollection { clientCert } },
        PooledConnectionLifetime = TimeSpan.FromMinutes(15)   // pick up rotated certs
    });
```

The managed identity needs **Key Vault Secrets User** on the vault (downloading a certificate with its private key reads the backing secret), and the vault needs **Key Vault Certificates Officer** only for whoever renews it. Check the docs for the exact roles for your rotation flow.

### az CLI: find and close the gaps

```bash
# 1. Every resource with public network access still enabled
az graph query -q "resources
  | where properties.publicNetworkAccess =~ 'Enabled'
  | project name, type, resourceGroup, subscriptionId" -o table

# 2. SQL firewall rules, including the 0.0.0.0 'Allow Azure services' rule
az sql server firewall-rule list -g rg-pay-prod -s sql-pay-prod -o table

# 3. Close the public endpoint once the Private Endpoint and DNS are proven
az sql server update -g rg-pay-prod -n sql-pay-prod --enable-public-network false

# 4. Check an App Service's access restrictions for AzureCloud or 0.0.0.0/0
az webapp config access-restriction show -g rg-pay-prod -n app-payouts-admin

# 5. Prove DNS resolves privately from inside the spoke (run from a Bastion-reached VM)
nslookup sql-pay-prod.database.windows.net

# 6. Find permanent Owner assignments that should be PIM-eligible instead
az role assignment list --all --role Owner \
  --query "[].{who:principalName, type:principalType, scope:scope}" -o table

# 7. NSG rules that allow SSH or RDP from anywhere
az graph query -q "resources
  | where type =~ 'microsoft.network/networksecuritygroups'
  | mv-expand r = properties.securityRules
  | where r.properties.access =~ 'Allow' and r.properties.direction =~ 'Inbound'
  | where r.properties.sourceAddressPrefix in ('*', 'Internet', '0.0.0.0/0')
  | where r.properties.destinationPortRange in ('22', '3389', '*')
  | project nsg = name, rule = r.name, resourceGroup" -o table
```

Turn the first and last queries into Azure Policy assignments with **deny** effects (built-in definitions exist for "public network access should be disabled" on most PaaS services) so the gap can't reopen. The mechanics are in [Azure Infrastructure Chapter 2](#az-governance-policy).

**Edge cases and exceptions:**

- **Query 1 misses resources where the property is empty.** Some resource types leave `publicNetworkAccess` unset, which often means enabled. Add `or isnull(properties.publicNetworkAccess)` and check each type's default.
- **Query 7 misses port ranges and lists.** A rule allowing `3000-4000` or using `destinationPortRanges` slips past an exact match. Treat the query as a first sweep, and let Defender for Cloud's recommendations catch the rest.

> **Mini-challenge:** VaultPay's reporting service runs in the data spoke and reads from a read replica in the payments spoke. Someone proposes allowing the whole data spoke CIDR to reach the payments spoke on 1433 "because it's simpler". What do you propose instead, and what two controls make it safe?
>
> <details><summary>Answer</summary>
>
> Give the reporting service its own managed identity with a read-only database role on the replica only, and allow only the reporting service's integration subnet (not the whole spoke) to the replica's Private Endpoint on 1433, via the hub firewall with a logged network rule. The two controls are identity (Entra-only auth with a least-privilege role, so even a reachable database refuses other identities) and segmentation (a narrow network rule, so other services in the data spoke can't even attempt a connection). Better still, publish a reporting extract to the data spoke so it never touches the payments database at all.
>
> </details>

### Security checklist

- [ ] No PaaS data store has public network access enabled; Azure Policy denies it.
- [ ] "Allow Azure services and resources to access this server" is off on every SQL server.
- [ ] No NSG or access restriction uses `AzureCloud` or `0.0.0.0/0` as an allowed source for management or data ports.
- [ ] Every origin is reachable only through Front Door: Private Link origin, or service tag plus FDID check.
- [ ] Front Door WAF is in Prevention mode on DRS 2.2, with every exclusion ticketed.
- [ ] Public IPs outside Front Door are covered by DDoS Network or IP Protection, or there's a written decision not to.
- [ ] APIM validates issuer, audience, signature, lifetime and scope or role on every API, and strips client-supplied trust headers.
- [ ] Each service validates tokens again in code and checks object-level access.
- [ ] Service-to-service calls use managed identity tokens with app roles and assignment required.
- [ ] mTLS is used at partner boundaries and webhook receivers, with certificate rotation tested.
- [ ] Every Private Endpoint name resolves to a private IP from every consuming subnet.
- [ ] Private Endpoint subnets have network policies enabled where NSGs must apply.
- [ ] Egress from every spoke goes through Azure Firewall with an FQDN allow list; denies are logged and reviewed.
- [ ] No standing Owner, Contributor or User Access Administrator; PIM with MFA and justification.
- [ ] No public management ports; Bastion for VM access.
- [ ] WAF, firewall, APIM and Entra sign-in logs flow to Microsoft Sentinel with at least the retention the audit requires.

## War stories

### The Private Endpoint that resolved publicly

In month 3, week 2, Keshav adds a Private Endpoint for the Key Vault and disables its public access. Ten minutes later, every service in the payments spoke fails to start: "Public network access is disabled and request is not from a trusted service nor via an approved private link."

The Private Endpoint was fine. The **private DNS zone** `privatelink.vaultcore.azure.net` had been created in the payments subscription and linked to the payments VNet. But the payments VNet used custom DNS servers in the hub (for on-premises name resolution), and those servers forwarded Azure names to a public resolver rather than to Azure DNS through the DNS Private Resolver. So the name resolved publicly, the connection went to the public endpoint, and the vault refused it, exactly as configured.

Keshav re-enabled public access to stop the outage, which was the right call at 16:55 on a Friday. On Monday, the zone moved to the connectivity subscription, linked to the hub, and the hub's DNS forwarded `privatelink.*` zones through the DNS Private Resolver. The lesson VaultPay wrote into its runbook: **prove resolution from the consuming subnet before you disable public access.** The full story of why this happens is in [Azure Infrastructure Chapter 4](#az-private-endpoints-dns).

### The WAF that blocked the payouts it was meant to protect

In month 3, week 3, the Front Door WAF moves from Detection to Prevention on DRS 2.2. Within an hour, Sonal Gokhale's mobile team reports that payout requests from Android fail with 403. The WAF log shows an SQL-injection rule matching the `reference` field in the JSON body: merchants were typing payment references like `INV-0042 OR 0043`.

The tempting fix is to disable the rule. The right fix is a **narrow exclusion**: exclude the JSON body field `reference` from that one rule, on that one path, with a ticket that names Revati as owner. The Payouts API already uses parameterised queries, so the field was never injectable; the WAF was the second line, not the first. VaultPay also changed the rollout procedure: run Prevention mode for one route at a time, starting with the least critical, and review a week of Detection logs first.

> **War story:** A team elsewhere "fixed" a similar false positive by switching the whole policy back to Detection "for a few days". It stayed there for fourteen months, until a penetration tester noticed. A WAF switch-back needs an expiry date, just like a risk exception.

### The service mesh that wasn't needed

In month 4, a well-meaning proposal arrives: put all 20 services on a service mesh to get mTLS between them, "because Zero Trust requires mTLS". You ask one question: what attack does it stop that managed identity tokens with app roles don't?

The honest answer is "an attacker on the network reading traffic between services", and that's already handled: every call is TLS to a Private Endpoint, and the network is segmented. The mesh would add a control plane, sidecars, certificate rotation and a new outage mode. VaultPay put the time into egress control and PIM instead, which closed two real findings. The mesh conversation will come back when the platform moves to containers at scale, for traffic management and observability reasons, and that's the right time to have it.

## Interview corner

**Q1. What is Zero Trust, in one sentence, and what are its three principles?**

Never grant trust based on network location; authenticate and authorise every request using all available signals. The three principles are verify explicitly (identity, device, location, risk on every request), use least-privilege access (just-in-time and just-enough), and assume breach (segment, encrypt, monitor, minimise blast radius). A strong answer adds that network controls don't disappear; they become one layer instead of the source of trust.

**Q2. Your APIM gateway validates JWTs. Why should the backend API validate them again?**

Because the gateway is a filter, not a guarantee. Routes get added without policies, APIs get reached by other paths (a Private Endpoint, a misconfigured origin, another internal caller), and the gateway can't know object-level rules like "this merchant owns this payout". The service validates the token (issuer, audience, signature, lifetime) and then does the authorisation that only it can do. Defence in depth means each layer is correct on its own.

**Q3. When would you choose mTLS over managed identity for service-to-service authentication?**

When the other side isn't in your Entra trust domain and can't use workload identity federation (a bank or payment partner), when a standard or contract requires certificate-based auth or certificate-bound tokens (RFC 8705, FAPI-style profiles), when the client can't run an OAuth flow, or for inbound webhooks from partners. Inside your own Azure estate, managed identity tokens with app roles give stronger, richer proof (audience, role, short lifetime, platform-rotated credentials) with far less operational cost. mTLS everywhere is usually overkill.

**Q4. A Private Endpoint is configured, but the app still connects to the public IP. What's wrong, and how do you prove it?**

DNS. Either the private DNS zone isn't linked to the VNet the app resolves from, or a custom DNS server isn't forwarding the `privatelink` zone to Azure DNS (directly or through a DNS Private Resolver). Prove it by resolving the resource's normal FQDN from the app's subnet (from a VM there, or the App Service console) and checking whether you get the private IP. Fix DNS before disabling public access, and never "fix" it by re-enabling public access permanently.

**Q5. Front Door sits in front of your App Service with a WAF. A penetration tester still reaches the App Service directly. How do you close it, and what's the trap?**

Best: use a Front Door Premium Private Link origin and disable the App Service's public access, so there's no public path. Otherwise: restrict access to the `AzureFrontDoor.Backend` service tag **and** check the `X-Azure-FDID` header equals your profile's ID. The trap is using the service tag alone: it covers every Front Door profile in Azure, so an attacker can create their own profile and point it at your origin.

## Check your understanding

1. Why isn't the `AzureFrontDoor.Backend` service tag enough to lock an origin?

<details><summary>Answer</summary>

It covers every Front Door profile in Azure, including one an attacker creates. Add the `X-Azure-FDID` check, or better, use a Private Link origin with no public endpoint.

</details>

2. APIM validates the token. Why does the Payouts API validate it again?

<details><summary>Answer</summary>

Because APIM is a filter, not a guarantee. A route without the policy, a private path or a second gateway would bypass it, and only the service can check that the merchant owns the account.

</details>

3. What happens if you disable public access on Key Vault before the private DNS zone resolves from the app's subnet?

<details><summary>Answer</summary>

The name resolves to the public IP, the connection hits a disabled public endpoint, and every service that needs the vault fails. Prove private resolution first.

</details>

4. For calls between two of VaultPay's own services in Azure, would you choose mTLS or managed identity tokens?

<details><summary>Answer</summary>

Managed identity tokens with app roles and exact audiences. They prove the workload and its permissions, rotate automatically, and need no certificate estate. Keep mTLS for partners outside the tenant.

</details>

5. The firewall allows `*.blob.core.windows.net` from the merchant spoke. What's the risk?

<details><summary>Answer</summary>

A compromised service can copy data to any storage account in Azure, including an attacker's. Allow only the exact account names you use.

</details>

6. Which Zero Trust principle does PIM mainly serve, and what does it not stop?

<details><summary>Answer</summary>

Least privilege: privilege exists only when activated, for a short time. It doesn't stop a phished admin from abusing a role during an activation, so pair it with phishing-resistant MFA and alerts.

</details>

## Key takeaways

- **An IP address is a filter, not an identity.** Every request carries a token you verify; network rules limit blast radius.
- **Verify explicitly, use least privilege, assume breach.** Each principle answers a different attacker move: spoofing, elevation and lateral movement.
- **Each layer does one job.** Front Door absorbs and filters, APIM rejects the unauthenticated and abusive, the service authorises objects, the network segments and controls egress, PIM controls humans.
- **Private Endpoints are a DNS project.** Prove private resolution from the consuming subnet before disabling public access.
- **Lock the origin to your Front Door.** Private Link origin, or the service tag plus the FDID header; never the tag alone.
- **Pin the audience everywhere.** In APIM and in code. A token for another API must fail.
- **Use managed identity tokens with app roles inside, mTLS at partner boundaries.** mTLS everywhere is cost without matching benefit.
- **Egress control turns an SSRF bug from a breach into a log line.**
- **No standing admin.** PIM, phishing-resistant MFA and Bastion close the doors attackers use most.

## Sources

- NIST SP 800-207, *Zero Trust Architecture* (August 2020): https://csrc.nist.gov/pubs/sp/800/207/final
- CISA, *Zero Trust Maturity Model* version 2.0: https://www.cisa.gov/zero-trust-maturity-model
- Microsoft Learn, Zero Trust guidance centre: https://learn.microsoft.com/security/zero-trust/
- Microsoft Learn, What is a private endpoint?: https://learn.microsoft.com/azure/private-link/private-endpoint-overview
- Microsoft Learn, Manage network policies for private endpoints: https://learn.microsoft.com/azure/private-link/disable-private-endpoint-network-policy
- Microsoft Learn, Azure Private Endpoint DNS configuration: https://learn.microsoft.com/azure/private-link/private-endpoint-dns
- Microsoft Learn, API Management `validate-jwt` policy: https://learn.microsoft.com/azure/api-management/validate-jwt-policy
- Microsoft Learn, API Management `validate-azure-ad-token` policy: https://learn.microsoft.com/azure/api-management/validate-azure-ad-token-policy
- Microsoft Learn, API Management `rate-limit-by-key` policy: https://learn.microsoft.com/azure/api-management/rate-limit-by-key-policy
- Microsoft Learn, Azure WAF DRS rule sets and support policy: https://learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy
- Microsoft Learn, Secure traffic to Azure Front Door origins: https://learn.microsoft.com/azure/frontdoor/origin-security
- Microsoft Learn, Azure DDoS Protection overview: https://learn.microsoft.com/azure/ddos-protection/ddos-protection-overview
- Microsoft Learn, Choose the right Azure Firewall SKU: https://learn.microsoft.com/azure/firewall/choose-firewall-sku
- Microsoft Learn, Default outbound access in Azure: https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access
- Microsoft Learn, What is Microsoft Entra Privileged Identity Management?: https://learn.microsoft.com/entra/id-governance/privileged-identity-management/pim-configure
- Microsoft Learn, Configure certificate authentication in ASP.NET Core: https://learn.microsoft.com/aspnet/core/security/authentication/certauth
- Microsoft Learn, Managed identities for App Service: https://learn.microsoft.com/azure/app-service/overview-managed-identity
- RFC 8705, OAuth 2.0 Mutual-TLS Client Authentication and Certificate-Bound Access Tokens: https://datatracker.ietf.org/doc/html/rfc8705
- RFC 9449, OAuth 2.0 Demonstrating Proof of Possession (DPoP): https://datatracker.ietf.org/doc/html/rfc9449
- RFC 9700, Best Current Practice for OAuth 2.0 Security: https://datatracker.ietf.org/doc/html/rfc9700
- RFC 8446, The Transport Layer Security (TLS) Protocol Version 1.3: https://datatracker.ietf.org/doc/html/rfc8446
- OWASP API Security Top 10 2023: https://owasp.org/API-Security/editions/2023/en/0x11-t10/
- MITRE ATT&CK, T1190 Exploit Public-Facing Application, T1021 Remote Services, T1078 Valid Accounts: https://attack.mitre.org/
- PCI Security Standards Council, PCI DSS v4.0.1: https://www.pcisecuritystandards.org/
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
