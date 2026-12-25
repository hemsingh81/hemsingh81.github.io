---
title: Ch 13 · The way in, from DNS to private networks
track: Why This Service?
date: 2026-12-25
summary: How a request finds your app and how you keep everybody else out. Front Door, Application Gateway, Load Balancer and Traffic Manager side by side, WAF and DDoS, NSG or Firewall, private endpoint or service endpoint, peering, VPN or ExpressRoute, and the twins on AWS.
---

Network questions scare many developers. But there are only two ideas behind them: how does the right traffic come in, and how does the wrong traffic stay out? This page gives each service one job, and shows with numbers why you'd take one and not the other.

## Learning objectives

After reading this page, you'll be able to:

- Follow a request from the name in the browser to the database, step by step
- Choose between Front Door, Application Gateway, Load Balancer and Traffic Manager
- Explain layer 4 and layer 7 with an example, not with a definition
- Decide between a network security group, a firewall and a web application firewall
- Defend private endpoints against service endpoints and against "the firewall rule is enough"
- Connect networks with peering, VPN or ExpressRoute, and name the AWS twins

## In short

**The choice:** for a public web shop, use **Azure Front Door** with a web application firewall (WAF) as the only public entry. Behind it, keep apps and data on **private endpoints** inside a virtual network.

**Not when:** Front Door only speaks HTTP and HTTPS. For other traffic, such as a game server or a database protocol, use **Load Balancer**. For web apps that only your own staff reach through a private network, use **Application Gateway**.

One question sorts the four entry services: *does this service look into the web request, and does it work in one region or worldwide?* Front Door: looks in, worldwide. Application Gateway: looks in, one region. Load Balancer: doesn't look in, mostly one region. Traffic Manager: only answers DNS questions, worldwide.

## The story

Tuesday, 09:15, Mango Basket. Shweta from security puts a laptop on the table. It's connected to a small virtual machine that Shweta rented with a private Azure account.

"What do you see, Rohan?"

"A login prompt." Rohan looks closer. "That's our orders database. From a machine that isn't ours?"

"From every machine in Azure," says Shweta. "Everybody who rents one gets as far as the password."

"But we have firewall rules on the SQL server," says Rohan. "I set them myself. Only our office. And the switch *Allow Azure services*, because the app needs it."

"Which Azure services?" asks Kavita.

"Ours."

"No. All of them, from all customers. Also this one, rented five minutes ago."

Rohan gets a little pale. "So I need a firewall. Azure Firewall? Or a security group? Or a gateway?" Rohan opens the list of network services and scrolls. "Front Door, Application Gateway, Load Balancer, Traffic Manager, Private Link, Firewall, WAF..."

"We could take all of them," says Rohan at last. "Then nothing is missing."

"Then each request passes six boxes," says Ritu, "and at night I'm the one who searches in six logs."

Kavita gives Rohan a pen. "Draw one order. From the phone of the customer to this database. And at each box you tell me: why this one, and why not the one next to it?"

## What it is

A **virtual network** (VNet) is your own private address area in the cloud. Things inside can talk to each other. Things outside can't come in unless you open a way. You cut it into **subnets**, smaller parts for things with the same rules.

Think of a company building. The street is the internet. The reception is the public entry. Floors are subnets, and doors with rules are security groups. A tunnel to the building of a partner is a VPN.

The comparison stops fitting with cloud services. Azure SQL or Blob Storage aren't in your building by default. They stand on the street with their own door. A **private endpoint** gives them a door *inside* your building, and then you close the one on the street.

This is one order at Mango Basket.

```mermaid
flowchart TB
  D["DNS<br/>name to address"] -.-> C["Phone of the customer"]
  C -->|"HTTPS"| F["Front Door Premium<br/>WAF, cache, TLS"]
  F -->|"Private Link"| W["Shop and order app<br/>no public access"]
  subgraph V["Virtual network"]
    I["Subnet for apps<br/>outbound"]
    P["Subnet for private endpoints<br/>SQL, Redis, Storage"]
    N["NAT Gateway<br/>fixed public address"]
  end
  W --> I
  I --> P
  I --> N
  N -->|"HTTPS"| B["Payment partner"]
```

Count the ways in: one. Count the ways out to the internet: one, with a fixed address that the payment partner can allow.

## Words you need

| Word | Simple meaning |
|---|---|
| DNS | The phone book: turns a name into an address |
| TTL | How long a DNS answer may be remembered |
| Layer 4 | Sees addresses and ports, not the content |
| Layer 7 | Reads the web request: host, path, headers |
| CDN | Copies of files close to the users |
| Edge location | A small Microsoft or AWS site near users, the first contact |
| Origin | Your real server behind Front Door or CloudFront |
| WAF | Web application firewall: stops typical attacks inside web requests |
| DDoS | Very much traffic from many places to make you unreachable |
| NSG | Network security group: allow and deny rules by address and port |
| Private endpoint | A private address in your subnet for one cloud service |
| SNAT | Many private addresses share one public address on the way out |
| Peering | A direct connection of two virtual networks |
| CIDR | The way to write an address range, for example 10.20.0.0/24 |

## The parts and settings

Names and limits are as of December 2026. They change, so check them before the design is final.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Address plan | The range of the VNet | One plan for the whole company. Two networks with the same range can't be peered |
| Subnet size | How many addresses. Azure keeps 5 of each subnet | /24 = 256 − 5 = 251 usable. For the App Service subnet at least double the planned servers |
| Front Door tier | Standard: own WAF rules. Premium: managed rules, bot rules, Private Link to the origin | Premium, because the origin should be private |
| WAF mode | Detection only writes a log. Prevention blocks | Two weeks detection on real traffic, then prevention |
| Public access of data services | On, limited or off | Off for SQL, Redis, Storage with invoices |
| Private DNS zone | Makes the normal name lead to the private address | One central set of zones, linked to each VNet |
| NAT Gateway | One fixed way out | StandardV2, because it covers all zones |
| Health check | Which address says "I'm well" | `/health/ready`: the app has started and can work. It doesn't test the shared database |
| VNet flow logs (the older NSG flow logs retire in 2027) | Who talked to whom | On. Without it, a blocked connection leaves no trace |

**VNet integration or private endpoint?** This pair is a favourite question. **VNet integration** is for the way *out* of App Service: the app can reach things in the network. A **private endpoint** is for the way *in*: somebody in the network can reach the service. An app that reads a private database needs integration for itself and a private endpoint for the database.

## The screens you should know

Four pages come back in every project: the origin group of Front Door, the rules of a security group, the DNS part of a private endpoint and the effective routes.
<!-- shots:start -->

**Front Door.** Create a Front Door profile form.

<img src="shots/frontdoor-create.webp" width="716" height="966" loading="lazy" alt="Front Door: Create a Front Door profile form.">

- **Tier**: Premium adds managed WAF rules and Private Link.
- **Origin host name**: the backend that serves the requests.
- **WAF policy**: blocks attacks at the edge.
- **Enable caching**: answers from the edge, less load behind.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/create-front-door-portal/front-door-quick-create-2.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Front Door.** Add a route and origin group panels side by side.

<img src="shots/frontdoor-route-origin-group.webp" width="800" height="629" loading="lazy" alt="Front Door: Add a route and origin group panels side by side.">

- **Patterns to match**: URL paths that use this route.
- **Priority**: lower number is used first, for failover.
- **Weight**: share of traffic between origins of equal priority.
- **Enable health probes**: stops sending traffic to a failed origin.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/create-front-door-portal/add-route-page.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Front Door.** Add an origin panel.

<img src="shots/frontdoor-origin.webp" width="625" height="815" loading="lazy" alt="Front Door: Add an origin panel.">

- **Origin host header**: host name the backend sees.
- **Priority**: backup origins get a higher number.
- **Enable private link service**: reach the origin without a public address.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/how-to-configure-origin/add-origin.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Front Door.** Route settings with caching turned on.

<img src="shots/frontdoor-caching.webp" width="600" height="803" loading="lazy" alt="Front Door: Route settings with caching turned on.">

- **Enable caching**: keeps copies at the edge.
- **Query string caching behavior**: decides if the query changes the cache key.
- **Redirect all traffic to use HTTPS**: no plain HTTP reaches the app.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/frontdoor/media/how-to-configure-caching/update-route.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Application Gateway.** Basics tab of the Create application gateway form.

<img src="shots/appgw-create.webp" width="1142" height="1426" loading="lazy" alt="Application Gateway: Basics tab of the Create application gateway form.">

- **Tier**: Standard V2, or choose the WAF tier for protection.
- **Enable autoscaling**: number of instances follows the traffic.
- **Availability zone**: spread over zones for resilience.
- **Virtual network**: the gateway needs its own subnet.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/application-gateway/media/application-gateway-create-gateway-portal/application-gateway-create-basics.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Application Gateway.** Add a routing rule panel with the listener.

<img src="shots/appgw-listener-rule.webp" width="1265" height="928" loading="lazy" alt="Application Gateway: Add a routing rule panel with the listener.">

- **Priority**: order in which rules are checked.
- **Protocol**: HTTPS here lets the gateway end TLS.
- **Listener type**: Multi site routes by host name.
- **Backend targets**: where matching requests are sent.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/application-gateway/media/application-gateway-create-gateway-portal/application-gateway-create-rule-listener.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Application Gateway.** Add health probe panel.

<img src="shots/appgw-health-probe.webp" width="1400" height="841" loading="lazy" alt="Application Gateway: Add health probe panel.">

- **Path**: URL used to check each backend.
- **Interval (seconds)**: how often the check runs.
- **Unhealthy threshold**: failures before a server gets no traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/application-gateway/media/application-gateway-create-probe-portal/figure4.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Web Application Firewall.** Overview of a Front Door WAF policy in detection mode.

<img src="shots/waf-policy-mode.webp" width="800" height="257" loading="lazy" alt="Web Application Firewall: Overview of a Front Door WAF policy in detection mode.">

- **Policy mode**: Detection only logs, it does not block.
- **Switch to prevention mode**: starts blocking after you checked the logs.
- **Tier**: the Front Door tier the policy belongs to.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/web-application-firewall/media/waf-front-door-rate-limit-configure/waf-policy-mode.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Web Application Firewall.** Panel that assigns managed rule sets.

<img src="shots/waf-managed-rules.webp" width="941" height="632" loading="lazy" alt="Web Application Firewall: Panel that assigns managed rule sets.">

- **Default ruleset**: ready rules against common web attacks, OWASP.
- **Bot Management ruleset**: rules that spot and block bad bots.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/web-application-firewall/media/bot-protection/managed-rule-sets.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Web Application Firewall.** Add custom rule panel with a rate limit.

<img src="shots/waf-rate-limit-rule.webp" width="600" height="1182" loading="lazy" alt="Web Application Firewall: Add custom rule panel with a rate limit.">

- **Rule type**: Rate limit counts requests from a client.
- **Rate limit threshold (requests)**: calls allowed within the duration.
- **Priority**: lower number is checked first.
- **Then**: what to do, here Deny traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/web-application-firewall/media/waf-front-door-rate-limit-configure/custom-rule.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Load Balancer.** Basics tab of the Create load balancer form.

<img src="shots/loadbalancer-create.webp" width="914" height="794" loading="lazy" alt="Load Balancer: Basics tab of the Create load balancer form.">

- **SKU**: Standard is the choice for production.
- **Type**: Public faces the internet, Internal stays in network.
- **Tier**: Global balances across regions, Regional inside one.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/load-balancer/media/quickstart-load-balancer-standard-public-portal/create-standard-load-balancer.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Load Balancer.** Add load balancing rule form.

<img src="shots/loadbalancer-rule.webp" width="1154" height="1330" loading="lazy" alt="Load Balancer: Add load balancing rule form.">

- **Backend port**: port on the servers behind.
- **Health probe**: only healthy servers get new connections.
- **Session persistence**: keeps one client on the same server.
- **Floating IP**: needed for some database clusters.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/load-balancer/media/manage/load-balancing-rule.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Load Balancer.** Add health probe form of a load balancer.

<img src="shots/loadbalancer-health-probe.webp" width="1200" height="799" loading="lazy" alt="Load Balancer: Add health probe form of a load balancer.">

- **Protocol**: TCP checks the port, HTTP checks an answer.
- **Interval**: number of seconds between two checks.
- **Unhealthy threshold**: failed checks before a server is removed.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/load-balancer/media/manage/health-probe.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Network security group.** Panel that adds an inbound security rule.

<img src="shots/nsg-add-rule.webp" width="1200" height="1181" loading="lazy" alt="Network security group: Panel that adds an inbound security rule.">

- **Priority**: lower number wins, first match ends checking.
- **Source**: who may connect, avoid Any.
- **Destination port ranges**: which ports the rule opens or blocks.
- **Action**: the rule will Allow or Deny traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/virtual-network/media/manage-network-security-group/add-security-rule.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Network security group.** Inbound security rules with the default rules.

<img src="shots/nsg-rules.webp" width="1200" height="435" loading="lazy" alt="Network security group: Inbound security rules with the default rules.">

- **DenyAllInBound**: everything else is blocked by default.
- **AllowVnetInBound**: traffic inside the virtual network is allowed.
- **Port**: 3389 open to Any is a security risk.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/virtual-network/media/manage-network-security-group/view-security-rules.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Private endpoint.** Virtual Network step when creating a private endpoint.

<img src="shots/private-endpoint-subnet.webp" width="1400" height="1201" loading="lazy" alt="Private endpoint: Virtual Network step when creating a private endpoint.">

- **Subnet**: where the endpoint gets its private IP.
- **Dynamically allocate IP address**: Azure picks the address for you.
- **DNS**: next step, name must resolve to private IP.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/private-link/media/create-private-endpoint-portal/dynamic-ip-address.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure Firewall.** Add an application rule panel.

<img src="shots/firewall-application-rule.webp" width="613" height="1145" loading="lazy" alt="Azure Firewall: Add an application rule panel.">

- **Destination Type**: allow by name or web category, not IP.
- **TLS inspection**: firewall reads encrypted traffic, Premium only.
- **Source IP Addresses**: which machines the rule covers.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/firewall/media/premium-portal/premium-application-rule.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Azure Firewall.** Overview of a Premium firewall policy.

<img src="shots/firewall-policy.webp" width="1196" height="661" loading="lazy" alt="Azure Firewall: Overview of a Premium firewall policy.">

- **Policy tier**: Premium adds TLS inspection and IDPS.
- **IDPS**: finds and can block known attacks.
- **Parent Policy**: shared base rules for many firewalls.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/firewall/media/premium-portal/premium-policy.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Amazon CloudFront.** This form serves your content from locations close to users.

<img src="shots/aws-cloudfront-create.svg" width="760" height="982" loading="lazy" alt="Amazon CloudFront: This form serves your content from locations close to users.">

- **Origin access**: only CloudFront can read the private bucket.
- **Viewer protocol policy**: users are moved to safe HTTPS.
- **Default TTL**: how long copies stay in the cache.
- **AWS WAF security protections**: blocks harmful web requests early.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/distribution-web-creating-console.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## The way of one request

A user enters the address of the shop. How does the request reach the application? This is the most useful network answer that you can practise.

```mermaid
sequenceDiagram
  participant C as Customer
  participant D as DNS
  participant F as Front Door, near the user
  participant W as Shop app, private
  participant S as Azure SQL, private endpoint
  C->>D: Where is shop.mangobasket.example?
  D->>C: Address of Front Door
  C->>F: TCP and TLS connection
  C->>F: GET /orders/4711
  F->>F: WAF rules, then cache lookup
  F->>W: Request over Private Link, new TLS
  W->>W: Check login and rights
  W->>S: Query over a private address
  S->>W: Rows
  W->>F: Answer
  F->>C: Answer, maybe kept in the cache
```

Six facts that interviewers like to hear:

- DNS is only asked once in a while. The answer is remembered for the TTL.
- TLS ends at Front Door. Front Door opens a second TLS connection to the origin.
- The WAF runs before the cache and before your app.
- Product photos never reach the app. They come from the cache.
- The app checks the login again. The network is no proof.
- The database has no public address that answers.

> **Mini-challenge:** a customer is far away. One round trip to your region takes 180 milliseconds, one to the nearest edge location takes 15. A new HTTPS connection needs 2 round trips before the request. How long until the first answer arrives, with and without Front Door? Leave out the work of the app.

<details><summary>Answer</summary>

Without: 3 round trips × 180 = **540 milliseconds**. With: 2 × 15 = 30 for the connection. Then the request goes to the edge (15) and on to the region (about 165), over a connection that is already open.

Together about **210 milliseconds**. If the answer is in the cache: 3 × 15 = **45 milliseconds**. So Front Door helps even when nothing is cached. But if all customers live near the region, the gain is small.

</details>

## Why this one, and not that one

These four services all "spread traffic", and that's why people mix them.

| Data point | Front Door | Application Gateway v2 | Load Balancer (Standard) | Traffic Manager |
|---|---|---|---|---|
| Works at | Layer 7, worldwide | Layer 7, one region | Layer 4, one region, with a global option | DNS, worldwide |
| Traffic | HTTP, HTTPS | HTTP, HTTPS, also TCP and TLS | All TCP and UDP | Any, it only answers the name |
| Sees the path `/cart` | Yes | Yes | No | No |
| Is the traffic passing through it? | Yes | Yes | Yes, but unchanged | **No** |
| Web application firewall | Yes, managed rules in Premium | Yes, in the WAF tier | No | No |
| Cache for files | Yes | No | No | No |
| Stands in your VNet | No, but reaches private origins (Premium) | Yes, in its own subnet | Yes | No |
| When a target is sick | Next request goes elsewhere | Next request goes elsewhere | New connections go elsewhere | Clients wait for the DNS answer to expire |
| What you pay for | Base per month, requests, traffic | Hours and capacity units | Rules and data | DNS questions and health checks |

### Layer 4 or layer 7?

Layer 4 is like a post office that reads only the address on the envelope. Layer 7 opens the letter and reads it.

- **Layer 4:** IP address, port, TCP or UDP. Very fast, any protocol. It can't send `/pay` and `/photos` to different places.
- **Layer 7:** host name, path, headers, cookies. It can route by path, end TLS, and stop an SQL injection. It costs more work for each request.

Azure Load Balancer is layer 4. Application Gateway and Front Door are layer 7. In App Service you don't see any of them: the platform spreads the requests over your instances by itself.

### Front Door or Application Gateway?

**Choice for the shop:** Front Door Premium.

- Customers sit in 11 cities, and 60,000 product photos are asked for all day. The cache at the edge takes this load away.
- The plan for a region failure needs an entry *outside* of the region. An Application Gateway in the failed region fails with it.
- The origin can stay private, because Premium uses Private Link.

**What you pay:** a base price for each month, plus requests and traffic. And you give the first contact to a worldwide service: if it has a problem, you can't repair it. For very critical systems, plan a second way in.

**I'd change my mind when** the app is only for staff over a private network. Or when a rule says that TLS may only end inside our own network. Then I take Application Gateway, because it stands in our VNet.

**Do you need both?** Mostly not. Two WAFs mean two sets of rules and two places for false alarms. Use both when the regional gateway has a job that Front Door can't do, for example a check of client certificates near the app. More in [load balancing](#az-load-balancing).

### Front Door or Traffic Manager?

**Choice:** Front Door, because it's a website.

Traffic Manager gives the client an address and is then out of the game. The client connects directly to your server. So it can't cache, can't stop attacks, and can't change its mind for a client that already has an answer.

Calculate the wait when a region fails. With the default settings, a check comes every 30 seconds, and it takes 3 more failed tries with a timeout of 10 seconds. In the worst case that's 30 + 90 + 10 = 130 seconds. Then add the TTL, for example 60 seconds: about **3 minutes**.

**What you pay:** little, and that's its strength.

**I'd change my mind when** the traffic isn't HTTP, for example a mail or game server in two regions. Then Traffic Manager works for any protocol. It's also useful as a simple switch in front of Front Door for an emergency.

### Load Balancer or Application Gateway?

**Choice for web traffic:** Application Gateway. For everything else: Load Balancer.

We'd use Load Balancer in three cases. For virtual machines with their own TCP protocol. When the encrypted bytes must arrive untouched, so TLS ends only on the server. And inside AKS, where it brings traffic to the cluster while the ingress reads the paths.

**What you pay:** Load Balancer is cheap and adds very little time. But a sick app that still accepts connections looks healthy, if you only check the port.

**I'd change my mind when** one address must serve many hosts and paths. That's layer 7.

### NSG, Azure Firewall or WAF?

They look at different things, so they don't replace each other.

| | NSG | Azure Firewall | WAF |
|---|---|---|---|
| Looks at | Address, port, protocol | Also names such as `api.partner.example`, known bad addresses | The content of web requests |
| Direction | In and out of a subnet or network card | Mostly the way out, and between networks | Only the way in |
| Good for | "Only the app subnet may reach port 1433" | "This server may call these 5 websites, nothing else" | "Stop SQL injection and bad bots" |
| Place | On each subnet | One central place in the hub | At Front Door or Application Gateway |
| What you pay for | Nothing extra | Hours and data | Part of the gateway price |

**Choice for Mango Basket:** NSG on each subnet, WAF at Front Door, no Azure Firewall at the start. We have few ways out, and a NAT Gateway gives them one address.

**I'd change my mind when** an auditor asks "Show me all the websites that your servers can call", or when many teams have their own networks. Then a central firewall in a [hub and spoke](#az-hub-spoke) pays off.

### Private endpoint or service endpoint?

**Choice for SQL, Redis and invoices:** private endpoint.

Both keep traffic on the Microsoft network. The difference is the address.

- A **service endpoint** opens the *public* door of the service for one subnet. The database still has a public address. It doesn't work from your own data centre.
- A **private endpoint** puts one address of your subnet in front of one database. It works from peered networks, over VPN and ExpressRoute. Then you can switch the public access off.

**What you pay:** a service endpoint is free and needs no DNS. A private endpoint costs per hour and data, takes one address and needs correct DNS. DNS is the most common failure.

One warning: creating a private endpoint doesn't close the public door. You must switch it off yourself. Rohan's database had this problem in another form.

**I'd change my mind when** a large amount of unimportant data flows from one subnet to Storage, and nobody needs access from outside Azure. Then a service endpoint is simple and good enough.

> **Mini-challenge:** Rohan creates a private endpoint for the database and switches public access off. Now the app says "connection refused, public access is disabled". What did Rohan forget, and what do you check first?

<details><summary>Answer</summary>

DNS. The app still asks for the normal name and gets the public address. Run a name lookup *from the app*, not from your laptop. It must return an address of your subnet, such as 10.20.3.4.

If not: does the private DNS zone exist, does it have the record, and is it linked to the VNet of the app? Then check if the app sends its DNS questions into the VNet.

</details>

### Peering, VPN or ExpressRoute?

First ask what you connect: two Azure networks, or Azure and your own building?

| Data point | VNet peering | VPN Gateway | ExpressRoute |
|---|---|---|---|
| Connects | Two Azure networks, also across regions | Azure and a data centre or office | Azure and a data centre |
| Way | Microsoft network | Encrypted tunnel over the internet | Private line of a provider |
| Speed | As fast as the machines allow, no gateway | Up to 10 Gbps for the largest size | 50 Mbps to 10 Gbps, up to 400 Gbps with Direct ports |
| Encrypted by itself | No | Yes, IPsec | **No.** Add encryption if you need it |
| Time to build | Minutes | Minutes to hours, if both sides are ready | Much longer: a provider must build the line. Ask for a date early |
| What you pay for | Data in both directions | Gateway hours and data | Line, gateway, provider |

**Choice for Mango Basket:** peering between our networks, and a VPN to the old accounting server in the office. It gets a few megabytes in the night.

**I'd change my mind when** large amounts flow every day, or when a stable response time matters. An example: the tills in 300 shops ask a server in Azure. Then ExpressRoute, with a VPN as the spare way.

Peering has a trap: it isn't transitive. If A is connected with B, and B with C, then A still can't reach C. You need a direct peering, or a router in the middle.

### NAT Gateway, or no plan for the way out?

**Choice:** NAT Gateway on the app subnet.

In new networks that you create in the portal or with the current API, subnets are private by default. A machine there has no way to the internet until you give it one. The older automatic way had an address that could change at any time.

NAT Gateway gives a fixed address for the list of the payment partner. And it has 64,512 ports for each public address. That matters, because each open connection to the same target needs its own port.

**I'd change my mind when** all traffic must be checked and logged by name. Then send it through Azure Firewall.

## The same job on AWS

An AWS interview uses other names for nearly the same picture.

| Azure | AWS | Same | Different |
|---|---|---|---|
| Azure DNS and Traffic Manager | Route 53 | Names, health checks, choice of region | Route 53 does both jobs: DNS and routing by delay, place, weight or failover |
| Front Door | CloudFront + AWS WAF | Edge, cache, TLS, WAF | CloudFront is mostly a CDN. For the choice of region you add Route 53 |
| – | Global Accelerator | Fast way over the provider's network | Two fixed addresses for any TCP or UDP service |
| Application Gateway | Application Load Balancer (ALB) | Layer 7, path and host rules | ALB can also call a Lambda function |
| Load Balancer | Network Load Balancer (NLB) | Layer 4 | NLB gives a fixed address for each zone |
| NSG | Security group | Remembers connections | A security group has only *allow* rules. The network ACL of a subnet has deny rules, but doesn't remember connections |
| Private endpoint | Interface endpoint (PrivateLink) | A private address for a service | S3 and DynamoDB also have a **gateway endpoint** without extra charge |
| VNet peering | VPC peering | Direct, not transitive | – |
| Hub with firewall, Virtual WAN | Transit Gateway | One centre for many networks | A ready service, not a pattern to build |
| ExpressRoute | Direct Connect | A private line | Also not a replacement for encryption |

The surprise: in Azure, a subnet covers all zones of a region. In AWS, **a subnet lives in exactly one zone**. So an AWS network for three zones has at least three private and three public subnets. "Public" in AWS only means that the route table points to an internet gateway.

**ALB, NLB or API Gateway?** ALB for web apps and containers. NLB for TCP, UDP or a fixed address. API Gateway for APIs with keys, limits and Lambda.

**VPC peering or Transit Gateway?** Three networks need 3 peerings, ten need 45 (10 × 9 ÷ 2). So take peering for a few networks, and Transit Gateway when the number grows or an office must reach all of them.

## When it breaks

**What if users get a 502 or 503 from Front Door, but the app works?**
- First look: the health of the origins. Then call the health address in the same way as Front Door does.
- Typical causes: the health page needs a login, the certificate name doesn't match, or the private connection was never approved.
- First action: if a release caused it, go back. Lasting repair: a health page without login, and an alert before the *last* origin is sick.

**What if the WAF blocks real customers?**
- First look: the WAF log with the rule number. A product name such as "Drop & Select" can look like SQL.
- First action: an exception for this rule and this field only. Never switch off the WAF.
- Lasting repair: test new rule sets in detection mode with real traffic.

**What if we're under a DDoS attack?**
- First look: is it a flood of packets, or many valid-looking web requests? These are two different problems.
- Packet floods at layers 3 and 4: the platform protects itself always. Azure DDoS Protection adds rules tuned to your public addresses.
- Web floods at layer 7: rate limits and bot rules in the WAF, and more from the cache.
- Lasting repair: no other public address besides the edge. Who can be reached directly can be attacked directly.

**What if outgoing calls fail at random, and the CPU is low?**
- First look: number of open outgoing connections. This is typical when the SNAT ports run out.
- First action: NAT Gateway on the subnet. Lasting repair: reuse connections in the code with `IHttpClientFactory`.

**What if two networks can't be connected because their ranges are the same?**
- Peering refuses overlapping ranges. This happens when each team takes the default range.
- First action: publish only the needed service with Private Link. It works with overlapping ranges.
- Lasting repair: one address plan and new networks from a pipeline.

**What if a region is down?**
- Front Door stops sending traffic there after failed health checks. But the entry is only half of the story.
- First look: is the database in the second region ready and fresh? See [staying up](#why-recovery).

## Questions they really ask

### Azure basics that decide the round

**What is an Azure Virtual Network, and does it make everything private?**
<details><summary>Answer</summary>

It's a private address area with subnets, routes and rules. It doesn't make everything private by itself. A machine in it can still have a public address.

And services such as Azure SQL or Storage stand outside until you add a private endpoint and close their public access. So "it's in a VNet" isn't the end of the answer. Say which doors are closed.

</details>

**What is the difference between a public IP and a private IP?**
<details><summary>Answer</summary>

A public address can be reached from the internet, if rules allow it. A private address, for example 10.20.3.4, only works inside your networks and connected ones. Many private addresses can share one public address on the way out. In my designs only the edge has a public address. Servers and databases have private ones only.

</details>

**What is the difference between VNet peering and VPN Gateway?**
<details><summary>Answer</summary>

Peering connects two Azure networks directly. No gateway, low delay, minutes to set up. A VPN Gateway builds an encrypted tunnel, usually between Azure and a data centre, over the internet.

For two Azure networks, I take peering. A VPN between them makes sense only if a rule asks for this encryption. For an office, I take VPN first, and ExpressRoute if speed or stability isn't enough.

</details>

**Is ExpressRoute encrypted?**
<details><summary>Answer</summary>

Not by default. It's private, which means that it doesn't cross the public internet. Private and encrypted are two different things. If a rule asks for encryption, use TLS in the applications, an IPsec VPN over ExpressRoute, or MACsec on ExpressRoute Direct ports. Many candidates miss this point, so it's worth one sentence in the interview.

</details>

**Why do we need a load balancer at all?**
<details><summary>Answer</summary>

For three reasons. More capacity: several servers share the work. Fewer failures: a sick server gets no traffic, because the health check fails. And quiet releases: you take one server out, update it and put it back.

It only works well if the servers are stateless, which means that no server keeps the basket in its own memory. Then it doesn't matter where the next request goes.

</details>

**What is the difference between a load balancer and an API gateway?**
<details><summary>Answer</summary>

A load balancer asks: which healthy server takes this request? An API gateway asks: who is calling, may they, how often, and which version? A load balancer works at layer 4 or 7 and is about capacity.

The gateway works at layer 7 and is about rules. Large systems have both. A single web app needs only the first one. Details in [API Management](#why-apim).

</details>

### Protecting the edge

**How would you protect a web application from common web attacks?**
<details><summary>Answer</summary>

The first protection is the code: SQL parameters, encoded output, checks of rights, updated packages. A WAF comes on top. It stops known patterns and gives us time when a new hole is found in a library.

I start in detection mode, look at false alarms, then block. In addition: limits for login and search, and no way around the edge. A WAF doesn't find the error "user A sees the order of user B".

</details>

**How do you make sure that nobody goes around Front Door?**
<details><summary>Answer</summary>

Best: the origin has no public access, and Front Door Premium reaches it over Private Link. If this isn't possible: allow only the service tag of Front Door *and* check the header X-Azure-FDID for our own profile number.

The tag alone isn't enough, because each Azure customer can create a Front Door. Then test it: call the origin address directly and expect a refusal.

</details>

**Is a private network enough protection?**
<details><summary>Answer</summary>

No. The network reduces who can try. It doesn't prove who somebody is. If one server inside is taken over, it can reach its neighbours. So each service checks identity and rights again, subnets have small rules, and we log what happens. The network and [identity](#why-identity) are two locks on one door.

</details>

### The AWS round

**A user enters shop.example.com. How does the request reach your AWS application?**
<details><summary>Answer</summary>

Route 53 answers with the address of CloudFront. The browser opens TLS to the nearest edge location. AWS WAF checks the request. Static files come from the cache, filled from S3.

Other requests go to an Application Load Balancer in two or more zones. It picks a healthy container in a private subnet. The container asks the database, also private. Then I name one failure: if a zone fails, the load balancer uses the others.

</details>

**Users are located around the world. How can you improve application performance?**
<details><summary>Answer</summary>

First measure where the time goes. Files: CloudFront or Front Door, with long cache times and version numbers in file names. Connections: the edge also shortens the TLS start. Data: this is the hard part.

Reads can come from a cache or a read copy in the second region. Writes are harder, because two regions must agree. So I start with the edge, and add a region only if the numbers ask for it.

</details>

**Why use Route 53, and why CloudFront?**
<details><summary>Answer</summary>

They answer two questions. Route 53: *where* is the application? It turns the name into an address and can choose a healthy or near region. CloudFront: *how fast and safe* does the content arrive? It keeps copies near the users and ends TLS at the edge. Route 53 never sees the web request. CloudFront sees each one.

</details>

**How do two private VPCs communicate?**
<details><summary>Answer</summary>

If the ranges don't overlap: VPC peering, in the same Region or across Regions. Then routes on both sides and security groups that allow the port. For many VPCs: Transit Gateway.

If only one service should be visible, not the whole network: PrivateLink. That's also the answer when ranges overlap. I choose the smallest opening that does the job, so PrivateLink comes more often than people expect.

</details>

**How do services communicate across different AWS Regions?**
<details><summary>Answer</summary>

First I ask if they must talk live. If not, let the data services copy: S3 replication, DynamoDB global tables, an Aurora global database, or events through EventBridge. That survives a broken connection.

If they must talk live: peering between regions, or two connected Transit Gateways. Plan timeouts, because each call now takes many milliseconds more. A region that needs the other one for each request isn't a spare region.

</details>

**How does AWS communicate with on-premises?**
<details><summary>Answer</summary>

Site-to-Site VPN or Direct Connect. The VPN is encrypted, goes over the internet and is ready quickly. A standard tunnel has up to 1.25 Gbps. Direct Connect is a private line with steady speed, but it isn't encrypted by itself and takes longer. AWS alone can need 72 business hours for the port, then a provider must connect you.

Many companies start with the VPN and keep it later as the spare way. Both end at a virtual private gateway for one VPC, or at a Transit Gateway for many.

</details>

**How does an application in a private subnet access the internet?**
<details><summary>Answer</summary>

Through a NAT gateway. The private subnet has a route to it, and the NAT gateway has a way to the internet. Answers come back, but nobody outside can start a connection.

Use one in each zone, or one *regional* NAT gateway that covers the zones by itself. Then a zone failure doesn't cut the others. For S3 and DynamoDB, take a gateway endpoint: the traffic doesn't need the NAT gateway and has no extra charge.

</details>

**How would you secure CloudFront, and what stands behind it?**
<details><summary>Answer</summary>

HTTPS only, and AWS WAF in front with managed rules and rate limits. The S3 bucket stays closed. Only CloudFront may read it, through origin access control.

The load balancer can stay in a private subnet, with a VPC origin. For paid or personal files, I use signed links that expire. The aim is the same as with Front Door: one entry, and no way around it.

</details>

**You have the application in two AWS Regions, and one Region fails. How do users get redirected?**
<details><summary>Answer</summary>

Route 53 checks the health of both entries. With failover routing, it answers with the second Region when the first one is sick. With latency routing and health checks, both work every day, and the sick one drops out.

Clients follow when the old DNS answer expires, so I keep the TTL short. The harder question is the data. The second Region needs a fresh copy, and we must know how many seconds of orders we can lose.

</details>

### Traffic and failures

**What if traffic suddenly increases?**
<details><summary>Answer</summary>

Let the outside take the first hit: the cache for photos and product pages, and limits for bots. The app scales out, on requests or on a schedule before the sale. Orders go through a queue, so the database sees an even load.

The first thing that breaks is usually the database, not the network. So I test the peak of 6,000 requests a second before the festival, and I know which functions we switch off first.

</details>

**Where does TLS end, and why is it asked so often?**
<details><summary>Answer</summary>

Because it shows where data is readable. With Front Door or CloudFront, TLS ends at the edge, and a second TLS connection goes to the app. The edge must read the request to use the WAF and the cache.

With a layer 4 load balancer, TLS can pass through to the server, but then nothing on the way can check the content. My standard: end it at the edge, encrypt again, never plain text on the last part.

</details>

**HTTPS: can someone on the way read the communication?**
<details><summary>Answer</summary>

They can see which server you talk to and how much data flows, but not the content. TLS encrypts it, and the certificate proves that the server is the right one.

HTTPS doesn't say who the user is, and it doesn't stop an attack inside the request. For that you need a token and a WAF. For calls between services, both sides can show a certificate. That's called mutual TLS.

</details>

**What if one server is unhealthy? How do users not reach it?**
<details><summary>Answer</summary>

The load balancer calls a health address every few seconds. After some failures, it sends no new requests to this server. A good health page checks that the app is *ready*, not only that the process runs.

But don't check the shared database there: if it's slow, all servers become "sick" at the same time, and the site is completely down. For such cases use an alert, not the load balancer.

</details>

## Say it in an interview

**"Why Front Door, and not Application Gateway?"**

"Our shop is public, customers are in 11 cities, and we plan a second region. So I need an entry outside of any single region, a cache for photos and a firewall for web attacks. Front Door does these three. Application Gateway reads web requests too, but it lives in one region and has no cache.

If the region fails, the gateway fails with it. I take the Premium tier, because the app behind it can then stay private. I pay a base price, and I depend on a worldwide service that I can't repair. For an app that only our staff use over the private network, I'd choose Application Gateway, because it stands inside our VNet."

**"Your database has a firewall rule. Why do you also want a private endpoint?"**

"The firewall rule leaves the public door in place and only checks the address of the caller. One wrong rule, and the world can try passwords. In our case, the switch for Azure services allowed every Azure customer. With a private endpoint, the database gets an address in our network, and I switch public access off.

Then a wrong rule can't open it to the internet. I pay for the endpoint, and I need correct DNS, which is where most problems happen. The login still matters: we use managed identity, no password. For unimportant bulk data in one subnet, a service endpoint would be enough."

**"You have 12 virtual networks and one office. How do you connect them?"**

"With full peering I'd need 66 connections, 12 times 11 divided by 2. Nobody can keep that clean. So I build a hub: one network in the middle with the VPN gateway and shared DNS, and each other network is connected only to the hub.

If teams must reach each other, traffic goes through a firewall in the hub. That also gives one place for logs. The hub is now critical, so it uses all zones. If we had only two or three networks, I'd use simple peering. On AWS, I'd take a Transit Gateway for the same job."

## Check your understanding

**1. An internal HR website is used by 400 staff in the office over a VPN. Somebody proposes Front Door. What do you choose?**
<details><summary>Answer</summary>

Application Gateway with a private address, or simply a private endpoint on App Service if one app with one host name is enough. Front Door is made for the public internet, and here nobody comes from there. The smaller solution wins, if a WAF isn't required.

</details>

**2. 9,000 rider phones send their place every 5 seconds to Event Hubs. Do you put Front Door in front?**
<details><summary>Answer</summary>

No. Event Hubs has its own public entry with sign-in and is built for this. 1,800 small events a second don't need a cache or path rules, and the AMQP protocol doesn't pass Front Door. Protect it with short-lived tokens for each phone, and see [events](#why-events).

</details>

**3. The payment partner only accepts calls from known addresses. Your app runs on App Service and scales between 3 and 20 servers. What do you build?**
<details><summary>Answer</summary>

VNet integration for the app, with all outgoing traffic routed into the network, and a NAT Gateway with a fixed public address on this subnet. The partner allows this one address. The number of servers doesn't matter then. Without it, the app shares outgoing addresses with other customers.

</details>

**4. Shweta wants to be sure that the order servers can call only the payment partner and Microsoft services, by name. NSG or Azure Firewall?**
<details><summary>Answer</summary>

Azure Firewall. An NSG only knows addresses and ports. The address of a partner can change, and many services share one address. The firewall allows by name and writes a log. The price is an hourly cost and one more place that must stay healthy.

</details>

**5. On AWS, three VPCs need access to one shared "stock" service. Two of them have the same address range. Peering, Transit Gateway or PrivateLink?**
<details><summary>Answer</summary>

PrivateLink. Peering refuses overlapping ranges, and Transit Gateway can't route correctly to two equal ranges. PrivateLink puts an address for the stock service into each VPC. It also opens only this one service, not the whole network.

</details>

## Key takeaways

- **One way in:** Front Door with WAF. Everything behind it is private.
- Layer 7 reads the request, layer 4 reads only the address. Traffic Manager only answers **DNS**.
- NSG for ports, Firewall for names on the way out, WAF for attacks in web requests.
- A private endpoint needs **DNS** and a closed public door. Check both.
- ExpressRoute is private, but **not encrypted**. Peering isn't transitive.
- The network is one lock. **Identity** is the other one.

## What next?

- Who may enter, after the network let them in: [Identity](#why-identity)
- Rules for APIs behind the edge: [API Management](#why-apim)
- What happens when a zone or region fails: [Staying up](#why-recovery)
- Every network service in depth: [Network services](#azs-networking) and [private endpoints and DNS](#az-private-endpoints-dns)
- The whole AWS side: [AWS for people who know Azure](#why-aws)

## Sources

- Microsoft Learn, [Load balancing options](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/load-balancing-overview): worldwide or regional, HTTP or not
- Microsoft Learn, [Front Door overview](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-overview) and [tier comparison](https://learn.microsoft.com/en-us/azure/frontdoor/standard-premium/tier-comparison): edge, Private Link and managed rules in Premium
- Microsoft Learn, [Secure traffic to Front Door origins](https://learn.microsoft.com/en-us/azure/frontdoor/origin-security): service tag and X-Azure-FDID header
- Microsoft Learn, [WAF on Front Door](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/afds-overview): detection and prevention
- Microsoft Learn, [Application Gateway v2](https://learn.microsoft.com/en-us/azure/application-gateway/overview-v2) and [Load Balancer overview](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-overview): zones, layers, protocols
- Microsoft Learn, [How Traffic Manager works](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-how-it-works) and [endpoint monitoring](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring): DNS only, 30 seconds, 10 seconds, 3 more tries
- Microsoft Learn, [Network security groups](https://learn.microsoft.com/en-us/azure/virtual-network/network-security-groups-overview) and [Azure Firewall](https://learn.microsoft.com/en-us/azure/firewall/overview): what each one filters
- Microsoft Learn, [DDoS Protection](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-protection-overview): layers 3 and 4, WAF for layer 7
- Microsoft Learn, [Private endpoints](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-overview) and [service endpoints](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-service-endpoints-overview): address, DNS, public access, no access from on-premises
- Microsoft Learn, [App Service VNet integration](https://learn.microsoft.com/en-us/azure/app-service/overview-vnet-integration): only outgoing traffic, subnet size
- Microsoft Learn, [Azure SQL network access](https://learn.microsoft.com/en-us/azure/azure-sql/database/network-access-controls-overview): what "Allow Azure services" really allows
- Microsoft Learn, [Default outbound access](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access) and [NAT Gateway](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-resource): private subnets, zones, ports
- Microsoft Learn, [VNet peering](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-peering-overview), [VPN Gateway sizes](https://learn.microsoft.com/en-us/azure/vpn-gateway/about-gateway-skus), [ExpressRoute](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-introduction) and [its encryption](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-about-encryption): speeds, not encrypted by default
- Microsoft Learn, [Virtual network FAQ](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-faq): 5 reserved addresses, no overlapping ranges
- AWS, [Subnets](https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html) and [Global Accelerator](https://docs.aws.amazon.com/global-accelerator/latest/dg/what-is-global-accelerator.html): one zone for each subnet, two fixed addresses
- AWS, [Route 53 routing policies](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html) and [CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html): choice of region, edge
- AWS, [Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html) and [Network Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html): layers, Lambda, fixed addresses
- AWS, [VPC peering](https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html), [Transit Gateway](https://docs.aws.amazon.com/vpc/latest/tgw/what-is-transit-gateway.html), [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html), [regional NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateways-regional.html) and [gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html): not transitive, no overlap, no extra charge
- AWS, [VPC origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html) and [origin access control](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html): private servers and buckets behind CloudFront
- AWS, [Security groups and network ACLs](https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html) and [VPN limits](https://docs.aws.amazon.com/vpn/latest/s2svpn/vpn-limits.html): who remembers connections, 1.25 Gbps
- AWS, [Direct Connect dedicated connections](https://docs.aws.amazon.com/directconnect/latest/UserGuide/dedicated_connection.html): up to 72 business hours for a port
- Microsoft Learn, [NSG flow logs](https://learn.microsoft.com/en-us/azure/network-watcher/nsg-flow-logs-overview): retirement on 30 September 2027
