---
title: Chapter 1 · Networking, DNS, CDNs and the edge
track: System Design
date: 2026-12-01
summary: How a request really travels from a phone to your server (DNS, anycast, TCP, TLS, HTTP/2 and HTTP/3), how to push live updates to a browser, and how CDNs and Azure Front Door make a one-region app feel local everywhere.
---

## In short

Before you scale anything, learn the road your requests travel. Every click goes through a DNS lookup, a TCP handshake, a TLS handshake and an HTTP request, and **each step costs round trips**. On a phone in São Paulo talking to a server in Pune, each round trip is around a quarter of a second. Most "our app is slow" problems at small scale are really **distance and round-trip** problems, and the fix is the edge: DNS done right, a CDN, and a global front door. This chapter follows PulseStream from 100 to 1,000 users and makes the network visible.

> **Related tracks:** [Azure Infrastructure: Ch 3 · Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity](#az-hub-spoke); [Azure Infrastructure: Ch 4 · Private endpoints, Private Link and the split-horizon DNS trap](#az-private-endpoints-dns); [Azure Services Field Guide: Ch 2 · Core networking, load balancing and hybrid connectivity](#azs-networking).

## The scaling crisis

**Launch week. 100 users.**

PulseStream is one virtual machine in Azure's **Central India** region, in Pune. Ira Deshpande, co-founder and CTO, picked it because she lives twenty minutes from the data centre and "it feels safer". Sid Nair, backend engineer #1, deployed an ASP.NET Core app, a PostgreSQL database and the video files on the same VM. Kunal, a college student in Pune and one of the first hundred users, says the app is "insanely fast".

Then Ishaan Kapoor, co-founder and CEO, does what CEOs do.

**Month 2, Tuesday, 21:40 IST.** Ishaan's friend, a creator in São Paulo with a few thousand followers, posts a PulseStream link. By 22:10 there are **400 new users from Brazil, Portugal and the US**. The support inbox fills with one sentence in four languages: *"Is this app broken? It takes forever to load."*

At 22:15 Ishaan forwards one of them to the team chat with a single word: "Why??" Sid opens the dashboard on his phone. CPU 6%, every request served in single-digit milliseconds. "The server's bored," he types. "It's not us." He's right that it isn't the server. He's wrong that it isn't them.

Gauri Patil, who joined last week as network and edge engineer, opens a browser in a São Paulo test location and records a waterfall:

```text
DNS lookup ............  180 ms
TCP connect ...........  320 ms
TLS handshake .........  330 ms
Request + first byte ..  340 ms
HTML + 38 small files over HTTP/1.1 ... 2.4 s
------------------------------------------------
First meaningful paint  ~ 3.6 s
```

"Nothing is broken," Gauri says. "The server answers in 9 milliseconds. Everything else is the **road**. Pune to São Paulo and back takes about 330 milliseconds. We pay that again and again, before the server does any work at all."

**Month 3, Friday, 18:00.** Sid moves PulseStream to a bigger VM with a new public IP address. He updates the DNS A record and goes to dinner. The record's TTL is **86,400 seconds: 24 hours**. For the next day, **about half of all users keep hitting the old server**, which Sid had already stopped. Kunal's app shows a blank feed all Saturday morning.

**Month 4, Sunday, 20:00.** Anushka Rathore, a fast-growing creator with 50,000 followers on other apps, does PulseStream's first live stream. The live-comments panel was built quickly: every viewer's browser asks "any new comments?" **once a second**. 900 viewers means **900 requests per second** of nearly empty answers. The VM's CPU hits 100%, the database connection pool runs out, and the stream itself starts stuttering for everyone.

Ira gathers you, Sid and Gauri:

> "Three bad weeks. Slow for anyone outside India, a migration that stranded half our users, and a live stream that DDoSed ourselves. What do we not understand?"

Gauri draws one line on the whiteboard, phone on the left, server on the right, and says: "Everything that happens on this line."

That's this chapter.

## The core mechanism in plain English

### The journey of one request

**In plain English:** before your server does any work, the browser must find it, open a line to it and agree a secret code with it. Each is a message there and back, paying the full distance every time.

**The everyday analogy:** ordering a book by post from another city. A letter to directory enquiries for the address (DNS), "are you open?" (TCP), sealed envelopes to agree a code (TLS), and only then "one copy, please" (HTTP). Where the analogy breaks: these letters take milliseconds, but the **count** matters just as much, because no step can start until the previous answer arrives.

Kunal's cousin in London opens `https://pulsestream.com`. Here's what really happens before a single byte of the home page arrives:

```mermaid
sequenceDiagram
  participant B as Browser in London
  participant R as Recursive resolver
  participant A as Authoritative DNS
  participant E as Edge server
  participant O as Origin in Pune
  B->>R: Where is pulsestream.com?
  R->>A: Asks root, then .com, then our name servers
  A-->>R: Answer plus a TTL
  R-->>B: An IP address, cached for TTL seconds
  B->>E: TCP SYN
  E-->>B: SYN-ACK
  B->>E: ACK plus TLS ClientHello
  E-->>B: ServerHello, certificate, keys
  B->>E: HTTP GET / over the encrypted connection
  E->>O: Only if the edge does not have it cached
  O-->>E: HTML
  E-->>B: HTML, first byte arrives
```

Count the **round trips** (one message there and its answer back):

| Step | Round trips (typical, first visit) | Why |
|---|---|---|
| DNS lookup | 0–several | 0 if cached; otherwise the resolver may walk root → TLD → authoritative |
| TCP handshake | 1 | SYN, SYN-ACK, ACK |
| TLS 1.3 handshake | 1 | ClientHello, ServerHello + finished |
| HTTP request | 1 | GET, response |
| **Total before the first byte** | **3 or more** | |

Each round trip costs the **distance** between the two ends, at roughly two-thirds of the speed of light in fibre, plus routing detours. London to Pune is about 7,000 km in a straight line, so a round trip is rarely below 120–150 ms in practice. Three round trips is half a second before anything happens.

> **Aha!** You can't make light faster. You can only **make the far end closer** (the edge), **remove round trips** (connection reuse, TLS 1.3, HTTP/2 and HTTP/3) or **send fewer requests** (bundling, caching). Every trick in this chapter is one of those three.

#### Worked example: the cousin's first visit and second click

Take a London to Pune round trip of 140 ms (illustrative). The cousin's first visit pays for everything. Her second click, a minute later in the same tab, reuses almost all of it:

| Step | First visit, cold | Second click, same tab |
|---|---|---|
| DNS | ~140 ms or more | 0: cached for its TTL |
| TCP handshake | 140 ms | 0: keep-alive |
| TLS handshake | 140 ms | 0: same connection |
| HTTP request | 140 ms | 140 ms |
| **Before the first byte** | **~560 ms** | **~140 ms** |

> **Boundary check:** round trips explain latency only when the server is fast. If the origin takes 2 seconds to build the page, shaving 300 ms of handshakes polishes the wrong thing. Measure server time first.

**Edge cases and exceptions:**

- **Your own tests lie.** A developer re-testing in the same browser has cached DNS and an open connection; real first visitors have neither. Test from a fresh browser profile, or a synthetic probe in the far region.
- **Redirects are whole extra trips.** `http://` to `https://` to `www.` can cost two extra requests, each perhaps on a new connection. Link to the final URL and use HSTS so browsers skip the plain-HTTP hop.

> **Mini-challenge:** the cousin's DNS is cached and the London to Pune round trip is 140 ms. She types `pulsestream.com`, which redirects from plain HTTP to HTTPS, and the server only speaks TLS 1.2. How long before the first byte of the real page? What would HSTS plus TLS 1.3 save?

<details><summary>Answer</summary>

Plain HTTP: TCP plus the redirecting GET = 2 round trips. HTTPS: TCP (1), TLS 1.2 (2), GET (1) = 4 more. Six × 140 ms ≈ **840 ms**. With HSTS and TLS 1.3: TCP, TLS, GET = 3 × 140 ≈ **420 ms**. Half the wait, no new hardware.

</details>

### DNS: the internet's phone book

DNS turns a name (`pulsestream.com`) into an address (`20.193.12.45`). It's a **distributed, cached, hierarchical** database, and its caching is both its superpower and the reason Sid's migration hurt.

**In plain English:** computers find each other by number, people by name. DNS is the worldwide system that turns one into the other, and it stays fast because everyone along the way remembers recent answers for a while.

**The everyday analogy:** a receptionist with sticky notes. Asked for a number she doesn't have, she rings head office, gets it with "good for a day", writes it on a note, and reads it to everyone for the next 24 hours, even if the number changed at lunchtime. Where the analogy breaks: there are millions of receptionists, you don't know who they are, and you can't ring any of them to tear up their notes.

**Step by step, the first time anyone asks:**

1. The browser checks its own cache. Then the operating system's **stub resolver** checks its cache.
2. If nothing is cached, the stub asks a **recursive resolver**: usually your ISP's, your company's, or a public one.
3. The recursive resolver, if it has nothing cached, asks a **root server**: "Who handles `.com`?" There are 13 named root server identities, each served by many machines worldwide.
4. The root replies with the addresses of the **TLD (top-level domain) servers** for `.com`.
5. The resolver asks a `.com` TLD server: "Who handles `pulsestream.com`?" The TLD replies with our **NS records**, the names of our **authoritative** servers.
6. The resolver asks our authoritative server: "What's the A record for `pulsestream.com`?" It gets an answer **and a TTL**.
7. The resolver caches the answer for TTL seconds and returns it. Every later question from anyone using that resolver is answered from cache, instantly.

```mermaid
flowchart TB
  B["Browser and OS cache"] --> R["Recursive resolver<br/>ISP, company or public"]
  R -->|"1 who handles .com"| ROOT["Root servers"]
  R -->|"2 who handles pulsestream.com"| TLD[".com TLD servers"]
  R -->|"3 what is the A record"| AUTH["Our authoritative servers<br/>Azure DNS"]
  AUTH -->|"answer plus TTL"| R
  R -->|"cached for TTL seconds"| B
```

**TTL is a promise.** A TTL of 86,400 tells every resolver in the world: "This answer is good for a day; don't ask me again." When Sid changed the IP, resolvers that had cached the old answer kept using it until their copy expired, up to 24 hours later. Some resolvers also cache longer than they should. You can't recall a DNS answer once it's out.

> **Aha!** DNS changes are **not** instant, and you don't control the caches. You control only the TTL you published **before** the change.

**The low-TTL-before-migration playbook:**

1. **Two days before** (at least one old TTL earlier), lower the TTL to 60–300 seconds.
2. Wait for the old TTL to expire everywhere. Now every resolver re-asks every few minutes.
3. Make the change. Keep the **old server running and serving** (or forwarding) during the overlap.
4. Watch traffic move. Once the old server gets almost nothing, stop it.
5. Raise the TTL again (to an hour or more) so resolvers don't hammer your DNS.

#### Worked example: Sid's migration, replayed with the playbook

Month 3 again, done the boring way, starting at least one old TTL early:

| When | Action | What the world's resolvers do |
|---|---|---|
| Wednesday 18:00 | Lower the TTL from 86,400 to 300 | Copies cached on Tuesday keep their old 24-hour TTL |
| Thursday 18:00 | Nothing: wait out one old TTL | Every cached copy is now at most 5 minutes old |
| Friday 18:00 | Point the A record at the new VM; the old one keeps serving | Most move within 5 minutes |
| Saturday 18:00 | Old server near zero: stop it, raise the TTL to 3,600 | Nobody notices. Kunal's feed loads on Saturday morning |

> **Boundary check:** a TTL bounds well-behaved resolvers, not browser caches, runtime caches or pooled connections that never re-resolve. And a very short TTL multiplies DNS queries and lets a DNS provider outage reach users within a minute.

**Edge cases and exceptions:**

- **Negative caching.** If someone looks up a name before you create it, the "no such name" answer is cached too, for a time set by the zone's SOA record. Create records before you announce them.
- **Apps that resolve once.** Some runtimes and long-lived connection pools resolve at start-up and never again (the `PooledConnectionLifetime` fix below). Recycle them as part of the move.

> **Mini-challenge:** at 10:00 Gauri lowers a record's TTL from 3,600 to 60 seconds. At 10:30 she changes the IP and stops the old server. Is anyone stranded, and until when?

<details><summary>Answer</summary>

Yes. Resolvers that fetched between 09:00 and 10:00 hold the old answer for up to an hour, so some users hit the old IP until about **11:00**. She should wait one full old TTL before changing, and keep the old server up until then.

</details>

**The record types you'll actually use:**

| Record | What it maps | PulseStream example | Notes |
|---|---|---|---|
| **A** | Name → IPv4 address | `api.pulsestream.com → 20.193.12.45` | The basic one |
| **AAAA** | Name → IPv6 address | `api.pulsestream.com → 2603:…` | Serve IPv6; many mobile networks prefer it |
| **CNAME** | Name → another name | `www → pulsestream.azurefd.net` | Not allowed at the zone apex (`pulsestream.com` itself) by the DNS standard |
| **ALIAS / ANAME / Azure alias record** | Apex name → an Azure resource | `pulsestream.com → Front Door endpoint` | Provider-specific way to point the apex at a changing target |
| **NS** | Zone → its authoritative servers | `pulsestream.com → ns1-01.azure-dns.com` | Set at your registrar |
| **TXT** | Name → free text | Domain verification, SPF for email | Also used to prove you own a domain for certificates |
| **MX** | Domain → mail servers | Email | Not for web traffic |
| **CAA** | Which CAs may issue certificates | Only your chosen CA | Small but valuable security control |

**DNS-based load balancing and failover.** An authoritative server can give **different answers** to different askers: several A records (the client picks one), answers weighted by percentage, answers based on the asker's location, or answers that skip an unhealthy endpoint. That's how Azure **Traffic Manager** works. It's cheap and global, but it's only as fast as the TTL: clients that cached the old answer keep using it until it expires, and some clients ignore TTLs entirely.

> **Watch out!** DNS failover is "eventually" failover. With a 60-second TTL most users move within a minute or two, but a stubborn few take much longer. For HTTP traffic, a **global proxy** (Front Door) moves traffic between origins in seconds, because the client keeps talking to the same edge and only the edge's choice of origin changes.

### Anycast vs unicast: one address, many doors

**In plain English:** normally an internet address belongs to one place. Anycast lets many places share one address, and the internet's own routing sends you to the closest one. It's how global services feel local without you choosing a server.

**Unicast** is the normal case: one IP address belongs to one place. If your server is in Pune, every packet to its IP travels to Pune.

**Anycast** announces **the same IP address from many locations** at once. Internet routing (BGP) naturally sends each packet to the **nearest** location announcing that address, measured by network hops and policy rather than kilometres, but usually close.

**The everyday analogy:** a national helpline number. You dial the same number from anywhere, and the phone network connects you to the nearest call centre. You don't need to know where it is. Where the analogy breaks: the phone network picks by geography, but internet routing picks by **paths and business agreements** between networks, so "nearest" is usually close, and occasionally surprising.

| | Unicast | Anycast |
|---|---|---|
| One IP is served from | One place | Many places at once |
| Who picks the location | Nobody: there's only one | Internet routing, automatically |
| Good for | Origins, databases, anything stateful | DNS servers, CDN edges, global front doors |
| Failover | Change DNS (slow) | Stop announcing from a broken site; routing moves traffic away |
| Watch out | Distance is fixed | A routing change mid-connection can move a long-lived TCP session to another site; providers design around this |

DNS root servers, big public resolvers, Azure DNS name servers and Azure's cross-region Load Balancer all use anycast. Azure Front Door used anycast too, until May 2026; it now uses **unicast routing**, where its DNS hands each user the address of a nearby point of presence, chosen from the client's IP (or the resolver's, when no client subnet is sent). Either way, a London user's TCP and TLS handshakes with Front Door happen in London, not Pune.

**A worked example from PulseStream's own setup.** Kunal in Pune and a viewer in São Paulo both send their DNS query to the same Azure DNS name-server address, `ns1-01.azure-dns.com`. Kunal's is answered by a site in Asia, the São Paulo one by a site in South America (illustrative). Same address, two buildings, each a few milliseconds away. The answers then point both at Front Door, where DNS hands each of them a **different** nearby edge address instead.

> **Boundary check:** anycast picks the nearest site by routing policy, not by load or health behind it. It suits stateless front ends; it can't make a single-primary database global.

**Edge cases and exceptions:**

- **Nearest isn't always near.** One ISP's peering can send a Lisbon user to an edge in Frankfurt. Measure edge latency by country; don't trust the map.
- **DNS-steered edges follow the resolver.** With Front Door's unicast routing, a user whose resolver sends no client subnet is steered by the **resolver's** location. A user in Pune using a public resolver that answers from Singapore may land on a Singapore edge.

The difference in one picture:

```mermaid
flowchart TB
  subgraph UNI["Unicast: one IP, one place"]
    U1["User in London"] -->|"every packet crosses to Pune"| O1["Server in Pune"]
  end
  subgraph ANY["Anycast: one IP, many doors"]
    U2["User in London"] -->|"routing picks the nearest"| E1["Edge in London"]
    U3["User in São Paulo"] -->|"routing picks the nearest"| E2["Edge in São Paulo"]
    E1 -->|"warm backbone connection"| O2["Origin in Pune"]
    E2 -->|"warm backbone connection"| O2
  end
```

### TCP: the reliable, slightly fussy courier

**TCP** turns the unreliable internet (packets get lost, duplicated, reordered) into a reliable, ordered byte stream. The cost is a little ceremony.

**In plain English:** the internet only promises to try. TCP adds the promises your app needs (every byte, once, in order) and pays with a handshake, a cautious start and waiting whenever something goes missing.

**The everyday analogy:** a courier who insists on signed receipts. He phones to check you're in (the handshake), brings a few parcels at first and more per trip once you've signed (slow start), and holds back later parcels until a lost one is redelivered (head-of-line blocking). Where the analogy breaks: TCP can't tell a busy road from a bad radio, so it slows down on **any** loss, even when the loss was a flaky Wi-Fi link, not congestion.

**The three-way handshake:**

1. Client: **SYN** ("I want to talk; my starting sequence number is X").
2. Server: **SYN-ACK** ("OK; I got X; mine is Y").
3. Client: **ACK** ("I got Y"). The client can send data with or right after this.

One full round trip before any data. On a 330 ms path, that's a third of a second of nothing.

**Slow start.** A new TCP connection doesn't know how fast the path is, so it starts cautiously: it sends a small **congestion window** (on modern systems usually 10 packets, about 14 KB), then roughly **doubles** it every round trip while acknowledgements come back. A 1 MB response on a fresh connection needs several round trips just to ramp up. A **warm, reused** connection already has a large window.

> **Aha!** That's why connection **reuse** matters so much. A new connection pays the handshake **and** a slow ramp-up. A reused one pays neither.

**Head-of-line blocking.** TCP delivers bytes **in order**. If one packet is lost, every byte after it waits in the receiver's buffer until the lost one is resent, even if those later bytes belong to a completely different image. On a lossy mobile network, one lost packet stalls everything on that connection.

#### Worked example: one 1 MB image, fresh connection vs warm

A São Paulo phone fetches a 1 MB image from the Pune origin, 330 ms away, on a brand-new connection. Idealised slow start, no loss, TLS ignored:

```text
Initial window: 10 packets (~14 KB), doubling per round trip
RTT 1:  14 KB   (total  14 KB)
RTT 2:  28 KB   (total  42 KB)
RTT 3:  56 KB   (total  98 KB)
RTT 4: 112 KB   (total 210 KB)
RTT 5: 224 KB   (total 434 KB)
RTT 6: 448 KB   (total 882 KB)
RTT 7: the last ~118 KB
Fresh: 1 handshake + 7 data RTTs = 8 x 330 ms ~ 2.6 s
Warm, window already large: ~1-2 RTTs ~ 0.3-0.7 s
```

Same bytes, same cable, four times slower, purely because the connection was new. Real stacks differ in detail; the shape doesn't.

> **Boundary check:** slow start and handshakes dominate **short transfers over long paths**. Inside a datacentre the same ramp-up takes milliseconds, and for huge transfers bandwidth, not round trips, is the limit.

**Edge cases and exceptions:**

- **One loss cuts the pace.** Classic congestion control shrinks the window sharply after a loss, so lossy mobile links deliver a fraction of their nominal speed. Newer algorithms such as BBR model bandwidth and delay instead; which one you get depends on the sender's operating system settings.
- **Idle connections cool down.** Many stacks shrink the window after a connection sits idle, so a "warm" pooled connection that waited a while can start slowly again.

### TLS 1.3: the secure handshake

**In plain English:** TLS is how two strangers on a public network agree a secret code nobody else can read, and how the browser checks it's talking to the real PulseStream rather than an impostor.

**TLS** encrypts the connection and proves the server is really `pulsestream.com` (via its certificate). Older **TLS 1.2** needed **two** round trips to set up. **TLS 1.3** needs **one**:

1. **ClientHello**: the client says which ciphers it supports and **guesses the key exchange**, sending its key share up front.
2. **ServerHello + certificate + Finished**: the server picks, sends its key share and certificate, and both sides can now compute the shared keys.
3. The client checks the certificate and sends its first encrypted HTTP request immediately.

**Session resumption.** If the client talked to this server recently, it can resume with a ticket and skip the certificate exchange, which is cheaper and faster.

**0-RTT (early data).** On resumption, TLS 1.3 even lets the client send its first request **inside the very first flight**. Zero extra round trips. The catch: an attacker who captured that first flight can **replay** it. So 0-RTT is only safe for requests that are harmless to repeat (a GET of the home page), never for "place an order".

**The everyday analogy:** a members' club door. TLS 1.2: show your card, wait for the list check, *then* agree a password. TLS 1.3: card and your half of the password together. 0-RTT is the regular shouting his drink order from the door: fine for "a glass of water", dangerous for "a bottle on my tab", because anyone who heard can shout it again in his voice.

A first visit and a resumed visit, compared:

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  Note over C,S: First visit, TLS 1.3, one round trip
  C->>S: ClientHello with a key share
  S-->>C: ServerHello, certificate, Finished
  C->>S: First encrypted HTTP request
  S-->>C: Response
  Note over C,S: Resumed visit with 0-RTT early data
  C->>S: ClientHello, resumption ticket and GET home page as early data
  S-->>C: ServerHello, Finished and the response
  Note over C,S: Early data can be replayed, so only harmless requests go in it
```

> **Watch out!** If your edge enables 0-RTT, make sure non-idempotent requests (POST, PUT, DELETE) aren't accepted as early data. Good CDNs and front doors handle this for you, but know it exists. It ties directly to idempotency in [Services Ch 5](#services-resilience).

**Worked example: the São Paulo handshake bill.** On Gauri's 330 ms path, TCP costs one round trip whichever TLS version you use. The TLS part costs:

| Setup | TLS round trips | Time on a 330 ms path |
|---|---|---|
| TLS 1.2, full handshake | 2 | ~660 ms |
| TLS 1.3, full handshake | 1 | ~330 ms (what the waterfall shows) |
| TLS 1.3, 0-RTT early data | 0 for the first request | ~0 ms, for harmless GETs only |

> **Boundary check:** TLS 1.3 removes a round trip from TLS; it doesn't remove TCP's. Only QUIC (HTTP/3) merges the two. And 0-RTT has no built-in protection against replay, so it's a speed-up only for requests that are safe to run twice.

**Edge cases and exceptions:**

- **A fat certificate chain costs a round trip.** If the server's handshake messages don't fit in TCP's initial window (about 14 KB), it must wait for an acknowledgement mid-handshake. Keep chains short; smaller ECDSA certificates help where your platform supports them.

### HTTP/1.1, HTTP/2 and HTTP/3

**In plain English:** the three versions say the same things (GET this, here it is) but differ in how many conversations can share one connection, and in what happens when a packet goes missing.

**The everyday analogy:** a supermarket. HTTP/1.1 is six tills, one customer each. HTTP/2 is one fast till scanning every basket in turn off a single conveyor belt: if the belt jams, everyone waits. HTTP/3 gives each basket its own belt.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | **QUIC over UDP** |
| Requests per connection | One at a time (pipelining exists but is broken in practice) | **Many at once (multiplexed streams)** | Many at once |
| Typical browser connections per host | About 6 | 1 | 1 |
| Header format | Plain text, repeated on every request | Compressed (HPACK) | Compressed (QPACK) |
| Head-of-line blocking | At the HTTP level (one slow response blocks the next) | Fixed at the HTTP level, **still present at the TCP level** | **Gone**: a lost packet stalls only its own stream |
| Handshake to first request | TCP + TLS: 2 round trips | TCP + TLS: 2 round trips | QUIC + TLS combined: **1 round trip**, 0 on resumption |
| Survives a network change (Wi-Fi to 4G) | No: new connection | No: new connection | **Yes: connection migration by connection ID** |
| Where it shines | Simple tools, debugging | Desktop and good networks | Mobile, lossy and changing networks |

**Why this mattered for PulseStream:** the São Paulo waterfall loaded 38 small files over HTTP/1.1. With about 6 connections per host, the browser fetched them in roughly 7 waves, each wave at least one round trip. Over HTTP/2 they all go at once on one connection. Over HTTP/3 a lost packet on a bad mobile network stalls just one file, not all 38.

In numbers: 38 files ÷ 6 connections ≈ 7 waves, and 7 waves × 330 ms ≈ 2.3 seconds, almost exactly the 2.4 s Gauri measured. Over HTTP/2, all 38 leave in the first wave, limited only by slow start.

> **Boundary check:** HTTP/2 and HTTP/3 make **many small requests** cheap. They don't shrink payloads or speed up a slow server, and they help only the hop that speaks them.

**Edge cases and exceptions:**

- **UDP is blocked.** Some corporate and public networks block or throttle UDP. Browsers try HTTP/3 and fall back to HTTP/2 quietly, so never make HTTP/3 the only path.
- **Lossy links can flip the winner.** With noticeable packet loss, one HTTP/2 connection can do worse than six HTTP/1.1 ones, because one loss stalls every stream. That's precisely the case HTTP/3 was built for.

> **Aha!** HTTP/2 fixed the queue **inside** HTTP. HTTP/3 fixed the queue **inside TCP** by not using TCP. Same goal, one layer deeper.

### Keep-alive and connection pooling

**In plain English:** opening a connection is the expensive part, so don't throw it away after one request. Keep it open, and share a few open connections between all the requests going the same way.

**The everyday analogy:** a taxi rank. A fresh cab for every trip means waiting every time; cabs waiting on the rank mean you just get in. Where the analogy breaks: a cab that sits on the rank forever never hears that the road has moved, and a pooled connection never hears that DNS has changed (hence the lifetime setting below).

Every new connection pays DNS (maybe), TCP, TLS and slow start. So we **reuse** connections:

- **Keep-alive** (default in HTTP/1.1 and later): the connection stays open after a response so the next request skips the handshakes.
- **Connection pooling**: a client keeps a pool of open connections per destination and hands them out.

This applies **inside your system too**: your API calling the database, Redis or another service. In .NET, the classic bug is `new HttpClient()` per request. Each one opens new connections, and under load you exhaust the machine's ports (socket exhaustion). The fix is `IHttpClientFactory` or one long-lived `HttpClient` with a connection lifetime, so pooled connections are refreshed and pick up DNS changes.

> **Watch out!** A connection pooled **forever** never re-resolves DNS. If a downstream service moves IP (as Sid's VM did), the old connections keep going to the old place. Set `PooledConnectionLifetime` (code below) so connections are recycled every few minutes.

**Worked example: how `new HttpClient()` per call takes the feed service down.** Suppose the feed service calls payments 500 times a second and creates a new client each time. Every closed connection lingers in the TIME_WAIT state on the side that closed it, for 60 seconds on Linux (Windows uses a different default; check your OS):

```text
500 new connections/s x 60 s in TIME_WAIT
  = 30,000 sockets waiting to die
Default Linux ephemeral port range: about 28,000 ports
Result: "address already in use" within a minute,
  with CPU at 20% and no obvious cause
Pooled HttpClient: a few dozen connections, reused
```

> **Boundary check:** pooling only pays when you call the same destination often, and a pool is finite: if the dependency slows, connections stay busy longer and the pool runs dry. Size it with [Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week).

**Edge cases and exceptions:**

- **The silent idle drop.** Load balancers and NAT devices cut flows that go quiet (Azure Load Balancer defaults to 4 minutes). A pooled connection idle longer than that is dead, and the next request on it fails. Keep `PooledConnectionIdleTimeout` below the shortest idle timeout on the path.
- **SNAT port exhaustion on Azure.** Outbound connections from App Service or VMs to public addresses share a limited pool of SNAT ports. Reuse connections first; then consider NAT Gateway or private endpoints. Check current allocations in the docs.

### Real-time: polling, long polling, SSE, WebSockets and WebTransport

Anushka's live stream needed **live comments**. The server has news, but HTTP is "client asks, server answers". How does the server talk first?

**The everyday analogy:** a long car journey. "Are we there yet?" every minute is short polling; asking once and hearing back on arrival is long polling; a parent announcing each town is SSE; a real two-way chat is a WebSocket. Where the analogy breaks: Anushka's stream has 900 children, and every open conversation costs memory even in silence.

**1. Short polling.** The client asks every N seconds: "anything new?" Usually the answer is "no".

- Plain-English cost: requests per second = viewers ÷ interval. 900 viewers polling every second is 900 requests per second, almost all empty. That's what melted the VM.

**2. Long polling.** The client asks, and the server **holds the request open** until there's news (or a timeout, say 30 seconds). The client immediately asks again.

- Far fewer empty answers, but each viewer ties up a waiting request, and every message means a full new request cycle.

**3. Server-Sent Events (SSE).** The client opens one HTTP request; the server keeps the response **open forever** and writes events down it as text lines (`data: {...}`). It's **one-way**: server to client. Browsers reconnect automatically and send the last event ID so the server can resume.

- Plain HTTP, so it works through most proxies, and it's simple. Over HTTP/1.1 browsers limit open connections per domain (about 6), so many SSE tabs can starve a page; over HTTP/2 or HTTP/3 they share one connection.

**4. WebSockets.** The client sends an HTTP request asking to **upgrade**; the server agrees, and the connection becomes a **two-way, full-duplex** channel of messages. Low overhead per message, both sides can talk any time.

- Every client holds a long-lived connection to one specific server, which matters a lot for load balancing ([Chapter 2](#sd-load-balancing)) and scaling ([Chapter 3](#sd-scaling)).

**5. WebTransport** (newer). Runs over HTTP/3 and QUIC: multiple streams and unreliable datagrams, without TCP's head-of-line blocking. Promising for games and media; browser and server support is still uneven, so treat it as "watch this space".

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  Note over C,S: Short polling
  C->>S: Anything new?
  S-->>C: No
  C->>S: Anything new?
  S-->>C: No
  Note over C,S: Long polling
  C->>S: Anything new? I can wait
  S-->>C: Yes, after 12 seconds
  Note over C,S: SSE
  C->>S: Open the event stream
  S-->>C: event 1
  S-->>C: event 2
  Note over C,S: WebSocket
  C->>S: Upgrade to WebSocket
  S-->>C: 101 Switching Protocols
  C->>S: message
  S-->>C: message
```

**What PulseStream uses for what:**

| Feature | Needs | Choice | Why |
|---|---|---|---|
| Drop countdown timer | One number that rarely changes; the clock can run locally | **Fetch once, count down in the browser**, plus SSE for "Drop is live" | Polling a countdown is a classic self-inflicted DDoS |
| Notification badge | Server-to-client, a few per hour | **SSE** (or mobile push when the app is closed) | One-way, simple, auto-reconnect |
| Live comments | Server-to-many-clients, high fan-out, low latency; client posts occasionally | **WebSockets via a managed service** (Azure Web PubSub or SignalR Service) | Fan-out to thousands is the hard part; let a managed service hold the sockets |
| Live chat in DMs | Two-way, low latency | **WebSockets** | Both sides talk ([Case study 4](#sd-case-chat)) |
| Order status after checkout | One update in the next minute | **Long polling or SSE** | Not worth a socket |
| Back-office dashboards | Refresh every 30–60 seconds is fine | **Short polling** | Simplest thing that works |

#### Worked example: Anushka's 900 viewers, four ways

Live comments arrive at about 4 a second. Here's what each transport costs the server:

| Transport | Requests per second | Open connections | Delay before a viewer sees a comment |
|---|---|---|---|
| Short poll every 1 s | 900, almost all empty | Brief, one per request | Up to 1 s |
| Long poll, 30 s timeout | Up to 3,600, **worse** than polling: each comment completes all 900 held requests, and all 900 ask again | 900 held | About one round trip |
| SSE or WebSocket | Almost none; 3,600 small pushes a second down open connections | 900 | About half a round trip |

> **Boundary check:** push removes empty requests; it doesn't remove **fan-out**. 900 viewers × 4 comments is 3,600 deliveries a second on any transport. At 2 million viewers the maths forces sampling and batching, as [Numbers · Worked estimate 3](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections) shows.

**Edge cases and exceptions:**

- **Reconnect storms.** A deploy that drops 50,000 sockets gets 50,000 reconnects in the same second. Add random jitter to client reconnect delays and drain instances gradually ([Ch 3 · Scaling WebSockets](#sd-scaling/h-scaling-websockets-the-connection-is-state)).
- **Phones in pockets.** Mobile operating systems suspend background apps and close their sockets. For "tell me when the Drop starts", use platform push notifications, not a socket.

### CDNs and the edge: bringing the far end closer

A **CDN** (content delivery network) is a fleet of servers in hundreds of cities. You put it **in front of** your origin. Users talk to the nearest edge; the edge serves from its cache or fetches from your origin once and keeps a copy.

**The everyday analogy:** a bakery in Pune shipping fresh bread worldwide. Every order flies from Pune. A CDN is opening **bread lockers in every city**: the first customer in London waits for the delivery, and everyone after them collects from the local locker. Where the analogy breaks: a locker keeps yesterday's loaf until its use-by date even if the recipe changed (staleness), and it can't hold an order baked for one particular customer (personalised responses).

**How edge caching works, step by step:**

1. The user's request reaches the nearest edge (thanks to anycast or DNS).
2. The edge builds a **cache key** from the request: usually the host, the path and (depending on rules) the query string.
3. If it has a **fresh** copy under that key: **cache hit**, served from the edge in milliseconds.
4. If not: **cache miss**. The edge fetches from the origin (possibly through a regional mid-tier cache), returns it to the user, and stores it for as long as the caching rules allow.
5. When the copy expires, the next request **revalidates** with the origin (`If-None-Match` with an ETag). If unchanged, the origin replies `304 Not Modified` (tiny), and the copy is fresh again.

The same steps as a flowchart:

```mermaid
flowchart TB
  R["Request reaches the nearest edge"] --> K["Build the cache key<br/>host, path, chosen query parameters"]
  K --> F{"Copy under that key?"}
  F -->|"fresh"| HIT["Cache hit<br/>served from the edge in milliseconds"]
  F -->|"expired"| RV["Revalidate with the origin<br/>If-None-Match with the ETag"]
  RV -->|"304 Not Modified"| HIT
  RV -->|"200 with a new body"| STORE["Store the new copy<br/>for as long as the rules allow"]
  F -->|"none"| MID["Regional mid-tier cache"]
  MID -->|"also a miss"| O["Origin"]
  MID -->|"has it"| STORE
  O --> STORE
  STORE --> SERVE["Serve the user"]
```

**Cache-Control headers** are how your origin tells every cache what to do:

| Header | Meaning | PulseStream use |
|---|---|---|
| `Cache-Control: public, max-age=31536000, immutable` | Cache everywhere for a year; it never changes | Versioned JS and CSS files like `app.3f9a2c.js` |
| `Cache-Control: public, max-age=60, s-maxage=300` | Browsers keep 1 minute; shared caches (CDN) keep 5 minutes | Public creator profile pages |
| `Cache-Control: public, max-age=0, s-maxage=30, stale-while-revalidate=60` | CDN serves a slightly stale copy while it fetches a fresh one in the background | Trending page |
| `Cache-Control: private, no-store` | Never store in a shared cache | Anything personal: the user's feed, cart, settings |
| `ETag` / `Last-Modified` | Lets caches revalidate cheaply | Most cacheable responses |
| `Vary: Accept-Encoding` | Keep separate copies per compression | Compressed responses |

**Purge and invalidation.** When content changes before its TTL ends, you **purge** it from the edge. Purges take time to spread to every edge, so the cleaner pattern for assets is **versioned file names**: a new build produces `app.7c21e0.js`, so there's nothing to purge. Keep purges for HTML and data.

**Cache hit ratio** is the share of requests served from the edge. Every miss goes to the origin, so a hit ratio of 95% means the origin sees 1 in 20 requests; 99% means 1 in 100. That last 4% is a **5× difference** in origin load.

> **Watch out!** The most common reason for a bad hit ratio is a **bad cache key**. If marketing links add `?utm_source=...` and the cache key includes the full query string, every campaign link is a different key, so every one is a miss. Ignore tracking parameters in the cache key.

#### Worked example: one thumbnail's first hour

At 19:00 Anushka posts a video. Its 40 KB thumbnail is viewed 50,000 times in the first hour, from users reaching 30 different edge sites (illustrative):

| | Without a CDN | With edge caching |
|---|---|---|
| Requests reaching the Pune origin | 50,000 | About 30: one miss per edge, then hits |
| Bytes leaving the origin | ~2 GB | ~1.2 MB |
| Hit ratio | n/a | ~99.9% |

> **Boundary check:** a CDN only helps responses that are **the same for many users**; a personalised feed gets only the connection benefits below. Anything cached can be stale for up to its TTL, and purges aren't instant.

**Edge cases and exceptions:**

- **`Set-Cookie` on a public page.** Many CDNs refuse to cache it, and the hit ratio quietly falls. A misconfigured one caches it and hands one user's session cookie to strangers. Strip cookies on public routes.
- **`Vary: User-Agent`.** Thousands of user-agent strings mean thousands of copies of each page, and a terrible hit ratio. Vary only on what really changes the response.

**Origin shield (a mid-tier cache).** With hundreds of edges, a popular new file causes hundreds of misses at once, one per edge, all hitting your origin. An origin shield is a **regional cache layer** between edges and origin: edges miss to the shield, and only the shield misses to the origin. Front Door's architecture includes regional caching layers that help with this; check the current docs for how it behaves for your configuration.

**Dynamic site acceleration.** Not everything is cacheable: the personal feed, the checkout API. The edge still helps:

- **Split TCP/TLS**: the user's handshakes happen with the nearby edge (fast). The edge keeps **warm, pooled** connections to your origin over the provider's private backbone, so the expensive long-haul handshakes are paid once and reused for thousands of users.
- **Route optimisation**: the provider's backbone often has better paths than the public internet.

That alone took PulseStream's São Paulo "first byte" from about 1.2 seconds (the waterfall above, DNS included; about 1.0 s once DNS is cached) to under 0.5 seconds before any caching.

**Edge compute.** Some logic can run **at** the edge: redirects, header rewrites, A/B routing, blocking bad bots, even small functions. Keep it to **request shaping**; business logic at the edge is hard to test and debug.

## Trade-offs and alternatives

### DNS TTL choices

| | Short TTL (30–300 s) | Long TTL (1 hour to 1 day) |
|---|---|---|
| **Why** | Changes and failover take effect fast | Fewer DNS queries, faster lookups from cache |
| **When to use** | Before migrations; records used for DNS failover | Stable records: NS, MX, verification TXT |
| **When NOT to use** | Records that never change (wasted queries) | Anything you might need to move in an emergency |
| **Advantages** | Agility | Speed, lower DNS bills, resilience if your DNS provider has a blip |
| **Disadvantages** | More queries; a DNS outage hurts sooner | Slow, unrecallable changes |
| **Hidden costs** | Some resolvers clamp very low TTLs upward anyway | Migrations must be planned a TTL in advance |

**How to choose:** keep the apex and `www` pointing at a **global front door** (an alias or CNAME to the Front Door endpoint, so your record never changes) with a TTL around an hour, and do your moves **behind** the front door. Then DNS rarely has to change at all.

### Real-time delivery options

| | Short polling | Long polling | SSE | WebSockets | WebTransport |
|---|---|---|---|---|---|
| **Direction** | Client asks | Client asks, server waits | Server → client | Both ways | Both ways, multi-stream |
| **When to use** | Rare updates, dashboards | Occasional updates, old clients | Notifications, live scores, feeds of events | Chat, live comments, collaboration | Games, media, experiments |
| **When NOT to use** | Anything "live" at scale | Very high message rates | Client needs to send a lot | Simple one-way updates | When you need broad support today |
| **Advantages** | Trivial, works everywhere, stateless | Fewer empty responses | Plain HTTP, auto-reconnect, resume by event ID | Lowest latency and overhead per message | No TCP head-of-line blocking |
| **Disadvantages** | Wasteful, latency up to the interval | Ties up a request per client, reconnect churn | One-way, text only | Stateful connections, harder to scale and load balance | Uneven support |
| **Hidden costs** | Load grows linearly with users ÷ interval | Proxy timeouts kill held requests | Connection limits over HTTP/1.1; proxies that buffer | Sticky connections, reconnect storms on deploys, memory per socket | Immature tooling |

**How to choose:** if only the server talks, use **SSE**. If both talk, or the fan-out is huge, use **WebSockets through a managed service**. Poll only when "a minute late" is fine.

### CDN and edge

| | Static caching | Dynamic acceleration (no caching) | Edge compute |
|---|---|---|---|
| **Why** | Serve bytes from next door | Faster handshakes and better routes for uncacheable traffic | Shape requests before they reach you |
| **When to use** | Images, video segments, JS, CSS, public pages | APIs, personalised pages, checkout | Redirects, header rules, geo rules, bot blocking |
| **When NOT to use** | Personal or sensitive responses | Traffic that never leaves one region | Business logic |
| **Advantages** | Massive origin offload, lower egress cost, better latency | Big latency wins with zero app changes | Logic near users |
| **Disadvantages** | Staleness, purge delays | Still one origin round trip per request | Harder to test and observe |
| **Hidden costs** | One wrong `Cache-Control` can leak a private page to the world | Front-door pricing per request and per GB | Vendor lock-in |

> **Watch out!** The scariest CDN bug isn't a slow page. It's **caching a personal response** (someone's account page) and serving it to everyone. Default to `private, no-store` for anything behind a login, and add explicit public caching only where you've thought about it.

### HTTP versions

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| **When to use** | Internal tools, legacy clients | Default between browsers and edge; gRPC between services | Mobile-heavy audiences; enable at the edge |
| **When NOT to use** | Many small files to browsers | Very lossy networks (TCP head-of-line blocking) | Networks that block UDP (fallback to HTTP/2 happens automatically) |
| **Hidden costs** | Domain sharding hacks that hurt HTTP/2 later | Bad prioritisation can make it slower than expected | UDP is sometimes rate-limited by middleboxes; more CPU for encryption in user space |

**How to choose:** let the **edge** speak HTTP/2 and HTTP/3 to users, and keep HTTP/1.1 or HTTP/2 from edge to origin. You get the benefits without touching your app.

> **Mini-challenge:** five million people await Anushka's 20:00 Drop. Sid proposes every app polls `GET /drop/status` each second from 19:55. What would you build instead?

<details><summary>Answer</summary>

Fetch the start time once and count down **in the app**. Push one "it's live" event (SSE, or platform push for closed apps), then add 0–3 seconds of random jitter before each client loads the Drop page, served from the edge. Polling every second would be 5 million requests a second of "not yet": month 4's mistake, a thousand times bigger. The admission side is in [Case 2 · Admission and inventory](#sd-case-flash-sale/h-admission-and-inventory).

</details>

## The Azure blueprint and code

Here's what PulseStream built in month 5, at about 1,000 users:

```mermaid
flowchart TB
  U["Users worldwide"] --> DNS["Azure DNS<br/>pulsestream.com zone<br/>alias record at the apex"]
  DNS --> FD["Azure Front Door Premium<br/>global edge, TLS, HTTP/2 and 3, WAF"]
  subgraph EDGE["Front Door rules"]
    R1["/assets/* and /thumbs/*<br/>cache 1 year, ignore query string"]
    R2["/p/* creator pages<br/>cache 5 min, stale-while-revalidate"]
    R3["/api/*<br/>no cache, dynamic acceleration"]
  end
  FD --> EDGE
  R1 --> BLOB["Blob Storage<br/>static assets and thumbnails"]
  R2 --> APP["App Service in Central India<br/>Private Link origin"]
  R3 --> APP
  U -.->|"live comments over WebSocket"| WPS["Azure Web PubSub"]
  APP -->|"publish comment events"| WPS
```

### Azure DNS

- Host the `pulsestream.com` zone in **Azure DNS**: anycast name servers, alias records and Azure RBAC on records.
- Use an **alias record** at the apex (`pulsestream.com`) pointing at the **Front Door endpoint**. A plain CNAME isn't allowed at the apex; an alias record follows the resource even if its IPs change.
- Use **private DNS zones** for internal names (`db.internal`), linked to your VNets.

```bash
# Create the zone, then delegate it at your registrar using the NS records it prints
az network dns zone create -g rg-edge -n pulsestream.com

# Lower the TTL before any migration (here: www to 300 seconds)
az network dns record-set cname set-record -g rg-edge -z pulsestream.com \
  -n www -c pulsestream-abc123.z01.azurefd.net --ttl 300
```

### Azure Front Door (Standard or Premium)

What it gives you:

- **Global edge entry**: DNS steers each user to a nearby point of presence among Microsoft's edge locations (unicast routing since May 2026; it used to be anycast); TLS terminates there.
- **HTTP/2 and HTTP/3** to clients, with keep-alive pools to your origins over Microsoft's backbone.
- **Origin groups** with health probes and priority/weight, so traffic moves between regions in seconds ([Chapter 11](#sd-multi-region)).
- **Caching** per route: query-string behaviour (ignore, use, include or ignore specific parameters), compression, cache-duration override, purge.
- **Rules engine**: rewrite URLs, set headers, redirect, route by path, device or country.
- **WAF**: managed rule sets, bot protection (Premium), custom rules and rate-limit rules.
- **Private Link origins** (Premium): your App Service or storage has **no public endpoint** at all; Front Door reaches it privately.

> **Watch out!** **Front Door (classic)** retires on **31 March 2027**, and **Azure CDN Standard from Microsoft (classic)** on **30 September 2027**. Azure CDN from Edgio has already been retired. New work should use **Front Door Standard or Premium**. Since 15 August 2025, neither classic offering accepts new profiles or domains.

> **Boundary check:** Front Door handles HTTP(S) only and adds a hop, so for users and origin in one city it adds cost for little speed. Its WAF protects only traffic that goes **through** it: lock the origin down or attackers walk round it.

**Bicep for a Front Door profile with a caching rule** (shape only: check the API version and property names for the version you deploy):

```bicep
param originHost string = 'app-pulsestream-cin.azurewebsites.net'

resource fd 'Microsoft.Cdn/profiles@2024-02-01' = {
  name: 'fd-pulsestream'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
}

resource ep 'Microsoft.Cdn/profiles/afdEndpoints@2024-02-01' = {
  parent: fd
  name: 'pulsestream'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}

resource og 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  parent: fd
  name: 'app-origins'
  properties: {
    loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 3, additionalLatencyInMilliseconds: 50 }
    healthProbeSettings: { probePath: '/health/ready', probeProtocol: 'Https', probeRequestType: 'GET', probeIntervalInSeconds: 30 }
  }
}

resource origin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: og
  name: 'central-india'
  properties: {
    hostName: originHost
    originHostHeader: originHost
    httpsPort: 443
    priority: 1
    weight: 1000
  }
}

// Static assets: cache hard, ignore tracking query strings, compress
resource assets 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  parent: ep
  name: 'assets'
  dependsOn: [ origin ]
  properties: {
    originGroup: { id: og.id }
    patternsToMatch: [ '/assets/*', '/thumbs/*' ]
    supportedProtocols: [ 'Https' ]
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    cacheConfiguration: {
      queryStringCachingBehavior: 'IgnoreQueryString'
      compressionSettings: {
        isCompressionEnabled: true
        contentTypesToCompress: [ 'text/css', 'application/javascript', 'image/svg+xml' ]
      }
    }
  }
}
```

Purge HTML after a deploy (versioned assets need no purge):

```bash
az afd endpoint purge -g rg-edge --profile-name fd-pulsestream \
  --endpoint-name pulsestream --content-paths "/" "/p/*"
```

### Traffic Manager vs Front Door

| | Traffic Manager | Front Door Standard/Premium |
|---|---|---|
| How it routes | **DNS**: returns a different answer | **Proxy**: a nearby edge, chosen by DNS, terminates the connection |
| Protocols | Anything (it's just DNS) | HTTP and HTTPS |
| Failover speed | Bound by DNS TTL and client caching | Seconds (health probes; the client keeps talking to the same edge) |
| Caching, WAF, TLS offload | None | Yes |
| Sees the request | No | Yes: path, headers, cookies |
| Good for | Non-HTTP endpoints, simple global DNS routing, a "front door for front doors" | Everything web and API |

Here's what a client sees when origin A fails, with each one:

```mermaid
sequenceDiagram
  participant C as Client
  participant TM as Traffic Manager DNS
  participant FD as Front Door edge
  participant A as Origin A
  participant B as Origin B
  Note over C,B: DNS failover with Traffic Manager
  C->>TM: Where is api.pulsestream.com?
  TM-->>C: Origin A, cache it for the TTL
  C-xA: Origin A is down, requests fail
  Note over C: Keeps using the cached answer until the TTL ends
  C->>TM: Ask again after the TTL
  TM-->>C: Origin B
  C->>B: Request
  Note over C,B: Proxy failover with Front Door
  FD-xA: Health probes fail
  C->>FD: Request to the same edge address as always
  FD->>B: Forward to the healthy origin
  B-->>FD: Response
  FD-->>C: Response, with no DNS change
```

**How to choose:** HTTP traffic goes through **Front Door**. Non-HTTP global routing (game servers, MQTT, SMTP) uses **Traffic Manager** or the **cross-region load balancer** ([Chapter 2](#sd-load-balancing)).

> **Mini-challenge:** PulseStream's new creator ring light reports stream health over MQTT (plain TCP) to two regions. Ishaan asks, "Can't Front Door just do it?" What do you answer?

<details><summary>Answer</summary>

No: Front Door only proxies HTTP(S). Use the **cross-region load balancer** (a static anycast IP over regional load balancers, so failover doesn't wait for DNS), or **Traffic Manager** if TTL-bound failover is acceptable.

</details>

### Real-time on Azure: Web PubSub vs SignalR Service

| | Azure Web PubSub | Azure SignalR Service |
|---|---|---|
| Client protocol | Raw WebSockets (any language), plus a Socket.IO-compatible option | SignalR clients (.NET, JS, Java, Swift…) |
| Server model | Your server publishes over a REST API or SDK; event handlers via webhooks | Your ASP.NET Core SignalR hub, with the service holding the connections |
| Best for | Polyglot clients, IoT-style messaging, serverless with Functions | Teams already using ASP.NET Core SignalR |
| Scaling | The service holds connections; scale by units | Same |
| Watch out | You design your own message format | Tied to the SignalR protocol |

Both move the hardest part, **holding hundreds of thousands of open sockets and fanning out**, off your web servers. Your app instances stay stateless ([Chapter 3](#sd-scaling)).

> **Watch out!** Check whether your Front Door configuration supports the WebSocket traffic you need before routing sockets through it. Many teams connect clients **directly** to the Web PubSub or SignalR endpoint (which is already global-friendly and built for sockets) and keep Front Door for HTTP.

### Code: SSE in ASP.NET Core

**The algorithm in plain English:**

1. The client opens `GET /api/notifications/stream` with `Accept: text/event-stream`.
2. The server sets `Content-Type: text/event-stream`, disables buffering, and keeps the response open.
3. For each new notification, the server writes `id:`, `event:` and `data:` lines followed by a blank line, then flushes.
4. Every 15–25 seconds with no events, it writes a comment line (`: ping`) so proxies don't close an idle connection.
5. If the client reconnects, it sends `Last-Event-ID`; the server resumes after that ID.
6. When the client disconnects, the request's cancellation token fires and the loop ends.

```csharp
// Shape only — check names against the package version you install.
// .NET 8+ minimal API. (.NET 10 adds a built-in ServerSentEvents result; check your version.)
app.MapGet("/api/notifications/stream", async (
    HttpContext ctx,
    INotificationFeed feed,            // your source: e.g. a Redis or Web PubSub subscription
    CancellationToken ct) =>
{
    var userId = ctx.User.GetUserId();
    ctx.Response.Headers.ContentType = "text/event-stream";
    ctx.Response.Headers.CacheControl = "no-store";            // never cache a personal stream
    ctx.Response.Headers["X-Accel-Buffering"] = "no";          // ask proxies not to buffer
    ctx.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();

    string? lastId = ctx.Request.Headers["Last-Event-ID"];
    await foreach (var n in feed.ReadAsync(userId, after: lastId, heartbeatEvery: TimeSpan.FromSeconds(20), ct))
    {
        if (n is null)                                          // heartbeat tick
        {
            await ctx.Response.WriteAsync(": ping\n\n", ct);
        }
        else
        {
            await ctx.Response.WriteAsync($"id: {n.Id}\nevent: {n.Type}\ndata: {n.JsonPayload}\n\n", ct);
        }
        await ctx.Response.Body.FlushAsync(ct);
    }
}).RequireAuthorization();
```

The browser side is four lines:

```javascript
const es = new EventSource("/api/notifications/stream", { withCredentials: true });
es.addEventListener("drop-live", e => showBanner(JSON.parse(e.data)));
es.addEventListener("new-follower", e => bumpBadge(JSON.parse(e.data)));
// Reconnects automatically and sends Last-Event-ID for you.
```

### Code: live comments with SignalR on Azure SignalR Service

**The algorithm in plain English:**

1. Viewers connect to the hub and **join a group** named after the stream (`stream:{id}`).
2. When a viewer posts a comment, the hub **validates and rate-limits** it ([Chapter 8](#sd-resilience)), saves it, then **broadcasts** to the group.
3. Azure SignalR Service holds every client connection; your app instances only hold a few connections to the service. Any instance can handle any message, so instances stay stateless.
4. Viewers who reconnect fetch the last few comments over HTTP, then rejoin the group.

Here's one comment's journey through those steps:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant SIG as Azure SignalR Service
  participant APP as Any app instance
  participant DB as Comment store
  participant V as Other viewers in the group
  K->>SIG: JoinStream, join the stream's group
  K->>SIG: PostComment
  SIG->>APP: Hub call
  APP->>APP: Validate and rate-limit
  APP->>DB: Save the comment
  APP->>SIG: Send to the stream's group
  SIG-->>V: comment
  SIG-->>K: comment
```

```csharp
// Shape only — check names against the package version you install.
// Program.cs
builder.Services.AddSignalR()
       .AddAzureSignalR(o => o.ConnectionString = builder.Configuration["Azure:SignalR:ConnectionString"]);
       // Prefer an identity-based connection string (AuthType=azure.msi) over access keys; check the current format.

app.MapHub<LiveHub>("/hubs/live");

// LiveHub.cs
[Authorize]
public sealed class LiveHub(ICommentStore store, ICommentRateLimiter limiter) : Hub
{
    public Task JoinStream(string streamId) =>
        Groups.AddToGroupAsync(Context.ConnectionId, $"stream:{streamId}");

    public Task LeaveStream(string streamId) =>
        Groups.RemoveFromGroupAsync(Context.ConnectionId, $"stream:{streamId}");

    public async Task PostComment(string streamId, string text)
    {
        var userId = Context.UserIdentifier!;
        if (!await limiter.TryAcquireAsync(userId))                 // e.g. 1 comment per 2 s per user
            throw new HubException("Slow down a little.");

        var trimmed = text.Trim();                                     // slice the trimmed text, not the original
        var comment = await store.AddAsync(streamId, userId, trimmed[..Math.Min(trimmed.Length, 300)]);
        await Clients.Group($"stream:{streamId}").SendAsync("comment", comment);
    }
}
```

### Code: HttpClient connection pooling that respects DNS

```csharp
// Shape only — check names against the package version you install.
builder.Services.AddHttpClient("payments", c =>
{
    c.BaseAddress = new Uri("https://payments.internal.pulsestream.com/");
    c.DefaultRequestVersion = HttpVersion.Version20;                 // HTTP/2 to the service
    c.DefaultVersionPolicy = HttpVersionPolicy.RequestVersionOrLower;
})
.ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
{
    PooledConnectionLifetime = TimeSpan.FromMinutes(5),             // recycle: picks up DNS changes
    PooledConnectionIdleTimeout = TimeSpan.FromMinutes(1),
    MaxConnectionsPerServer = 200,
    EnableMultipleHttp2Connections = true                           // don't funnel everything into one HTTP/2 connection
});
// Never `new HttpClient()` per request: it exhausts sockets under load.
```

### Code: telling caches what to do

```csharp
// Shape only — check names against the package version you install.
// Versioned static files: cache for a year, immutable
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
        ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable"
});

// Public creator page: short browser cache, longer shared cache, serve stale while refreshing
app.MapGet("/p/{handle}", async (string handle, HttpContext ctx, ICreatorPages pages) =>
{
    var page = await pages.GetPublicAsync(handle);
    if (page is null) return Results.NotFound();
    ctx.Response.Headers.CacheControl = "public, max-age=60, s-maxage=300, stale-while-revalidate=60";
    ctx.Response.Headers.ETag = $"\"{page.Version}\"";
    return Results.Content(page.Html, "text/html");
});

// Anything personal: never in a shared cache
app.MapGet("/api/me/feed", (HttpContext ctx) =>
{
    ctx.Response.Headers.CacheControl = "private, no-store";
    /* ... */
}).RequireAuthorization();
```

### Production guardrails

- [ ] The apex and `www` point at Front Door through **alias/CNAME** records; origins can move without DNS changes.
- [ ] Before any DNS change, the TTL was **lowered at least one old-TTL earlier**, and the old target keeps serving during the overlap.
- [ ] `CAA` records restrict which certificate authorities can issue for your domain.
- [ ] **Every** authenticated response sends `Cache-Control: private, no-store` (enforced by middleware, tested in CI).
- [ ] Static assets have **versioned file names** and `immutable` caching; HTML is short-TTL or purged on deploy.
- [ ] Cache keys **ignore tracking parameters** (`utm_*`, `fbclid`, `gclid`).
- [ ] Front Door has **WAF** in prevention mode with managed rules, and origins **only accept traffic from Front Door** (Private Link, or header plus service tag checks).
- [ ] HTTP/2 and HTTP/3 are enabled at the edge; TLS 1.2 is the minimum, TLS 1.3 preferred.
- [ ] Real-time sockets are held by **Web PubSub or SignalR Service**, not your app instances.
- [ ] No polling faster than the business actually needs; every poller has **jitter** so clients don't sync up.
- [ ] `HttpClient` comes from `IHttpClientFactory` with a **pooled connection lifetime**.
- [ ] You monitor **cache hit ratio**, origin requests per second, edge latency by country and TLS errors.

## Back-of-the-envelope

**1. What polling cost PulseStream (Month 4).**

```text
requests/sec = viewers / poll_interval
900 viewers / 1 s  = 900 req/s
  (almost all "nothing new")
At 100M DAU, if 2% watch something live at peak:
  2,000,000 viewers
2,000,000 / 1 s    = 2,000,000 req/s of empty answers
With WebSockets: 2,000,000 open connections,
  and traffic only when there IS a comment.
```

**2. Edge offload and egress for images.** Suppose that at 1M DAU, each user views 60 thumbnails a day at 40 KB each.

```text
daily image bytes = 1,000,000 x 60 x 40 KB = 2.4 TB/day
average = 2.4 TB / 86,400 s ~ 28 MB/s ~ 220 Mbit/s
peak factor ~3x -> peak ~ 660 Mbit/s
origin traffic at 90% hit ratio = 10% of 2.4 TB
                                = 240 GB/day
origin traffic at 99% hit ratio = 1% = 24 GB/day
                                  (10x less)
```

Then multiply each by your **current** per-GB prices for edge delivery and origin egress from the Azure pricing page. The lesson doesn't need prices: moving from 90% to 99% hits cuts origin load and origin egress **tenfold**.

**3. Round trips saved.** For a São Paulo user hitting Pune directly (RTT ≈ 330 ms) versus a São Paulo edge (RTT ≈ 15 ms) with a warm backbone connection to Pune:

```text
Direct:   DNS (cached) + TCP 330 + TLS 330
          + request 330 ~ 1.0 s before first byte
Via edge: TCP 15 + TLS 15 + request 15
          + edge->origin 300 (warm, no handshakes)
          ~ 0.35 s
Cached at the edge: TCP 15 + TLS 15 + request 15
          ~ 0.05 s
```

## Production war stories

**1. The 24-hour TTL (PulseStream, month 3).** Covered above: half the users stranded for a day. The fix became a rule in the deploy checklist: "TTL ≤ 300 s, 48 hours before any DNS change, and the old target stays up until traffic is near zero." After Front Door went in, the rule mostly stopped mattering, because origin moves happen behind Front Door and DNS never changes.

**2. The campaign that destroyed the hit ratio (PulseStream, month 6).** Ishaan's marketing team launched a campaign with links like `/p/anushka?utm_source=insta&utm_campaign=drop1&uid=83742`. The `uid` was unique per recipient. The cache key used the full query string, so **every single click was a cache miss**. The hit ratio on creator pages fell from 96% to 4%, and the origin CPU went to 100% at 7 p.m. Gauri changed the route to ignore all query parameters except a small allow-list. Ten minutes later the hit ratio was back to 95%.

**3. When DNS itself becomes unreachable (public, 2021).** In October 2021, a large social network went offline for about six hours. A configuration change during routine maintenance cut its data centres off from the rest of its network, and its DNS servers were designed to **withdraw their BGP routes** when they couldn't reach the data centres. With no route to the authoritative DNS, resolvers worldwide couldn't resolve any of its names, and even internal tools needed to fix the problem depended on the same systems. The lessons apply at any size: **your DNS is a single point of failure**, your emergency access must not depend on the system that's broken, and health checks that withdraw routes can amplify an outage.

## Interview corner

**Q: What happens when you type a URL and press Enter?**
DNS lookup (cache, then recursive resolver walking root → TLD → authoritative), TCP handshake, TLS handshake, HTTP request, then the edge or origin responds; mention anycast, CDNs, HTTP/2/3 and where each round trip goes. → [Tier 1](#sd-interview-tier1)

**Q: SSE or WebSockets for notifications?**
SSE if only the server talks: simpler, plain HTTP, auto-reconnect. WebSockets when both sides talk or fan-out is huge, ideally via a managed service. Follow-up: "how do you scale WebSockets?" leads to [Chapter 2](#sd-load-balancing) and [Chapter 3](#sd-scaling).

**Q: Why is HTTP/3 built on UDP?**
To escape TCP's in-order delivery (head-of-line blocking) and to combine the transport and TLS handshakes; QUIC rebuilds reliability per stream on top of UDP, and connection IDs let a connection survive a network change.

**Q: How would you migrate a site to a new IP with zero downtime?**
Put a global front door in front (Front Door, reached through an alias or CNAME record) so your public DNS record never changes. If you must change DNS: lower the TTL in advance, keep both targets serving through the overlap, then raise the TTL. → [Tier 2](#sd-interview-tier2)

**Q: Your CDN hit ratio suddenly drops. Where do you look first?**
The cache key (query strings, cookies, `Vary` headers), `Cache-Control` from the origin after a deploy, and purges. Then origin errors (errors are usually not cached).

## Check your understanding

**1. Name the three ways to make a far-away server feel faster.**

<details><summary>Answer</summary>

Bring the far end closer (an edge or CDN), remove round trips (connection reuse, TLS 1.3, HTTP/2 and HTTP/3), and send fewer requests (bundling, caching). Light won't go faster.

</details>
**2. Why can a fresh connection make a 1 MB download four times slower than a warm one on the same link?**

<details><summary>Answer</summary>

It pays the handshakes, then slow start: the window starts near 14 KB and doubles per round trip, so 1 MB takes about seven round trips. A warm connection already has a big window.

</details>

**3. Live comments arrive four times a second to 900 viewers. Long polling or SSE?**

<details><summary>Answer</summary>

SSE (or WebSockets). Each comment would complete all 900 held long polls and trigger 900 new requests: up to 3,600 a second.

</details>

**4. The hit ratio on creator pages drops from 96% to 4% after a campaign. What do you check first?**

<details><summary>Answer</summary>

The cache key: unique query parameters (`utm_*`, per-recipient IDs) make every link a different key. Then `Vary` and `Cache-Control` from recent deploys.

</details>

**5. Front Door or Traffic Manager for a global HTTP API, and why?**

<details><summary>Answer</summary>

Front Door. As a proxy it terminates TLS near users, caches, runs the WAF and fails over between origins in seconds. Traffic Manager only changes DNS answers, so failover waits for TTLs. Keep it for non-HTTP traffic.

</details>

## Key takeaways

- Latency at small scale is mostly **round trips × distance**. Bring the far end closer, remove round trips, send fewer requests.
- **DNS caches are out of your control.** You control only the TTL you published before the change. Put a global front door in front so DNS rarely changes.
- **TLS 1.3 and HTTP/3** cut handshakes; **connection reuse** cuts both handshakes and slow start, inside your system too.
- Pick real-time transports by **who talks** and **how many listen**: SSE for one-way, WebSockets for two-way or huge fan-out, and let a managed service hold the sockets.
- A CDN's value is its **hit ratio**, and the hit ratio is decided by your **cache keys and Cache-Control headers**. Never let a personal response be cached publicly.
- On Azure: **Azure DNS + Front Door Standard/Premium (+ WAF) + Web PubSub or SignalR Service**, with origins locked to Front Door.

## Sources

- Jeff Dean, "Numbers Everyone Should Know" (latency figures), and the updated "Latency numbers every programmer should know" tables.
- Ilya Grigorik, *High Performance Browser Networking* (O'Reilly, free online): TCP, TLS, HTTP/2, WebSockets and SSE in depth.
- RFC 8446 (TLS 1.3), RFC 9000 (QUIC), RFC 9114 (HTTP/3), RFC 9113 (HTTP/2), RFC 6455 (WebSockets), the WHATWG HTML standard (Server-Sent Events), RFC 6928 (initial congestion window), RFC 9111 (HTTP caching).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly).
- Alex Xu, *System Design Interview*, volumes 1 and 2.
- Microsoft Learn: "What is Azure DNS?", "Alias records overview", "What is Azure Front Door?", "Caching with Azure Front Door", "Azure Front Door (classic) retirement FAQ", "Traffic Manager routing methods", "What is Azure Web PubSub service?", "What is Azure SignalR Service?", "Use IHttpClientFactory to implement resilient HTTP requests".
- Azure Architecture Center: "Load-balancing options" and "Choose a real-time messaging service".
