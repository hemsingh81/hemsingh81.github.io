---
title: Chapter 1 · Networking, DNS, CDNs and the edge
track: System Design
date: 2026-12-01
summary: How a request travels from a phone to your server (DNS, anycast, TCP, TLS, HTTP/2 and HTTP/3), how to send live updates to a browser, and how CDNs and Azure Front Door make a one-region app feel fast everywhere.
---

Here is a riddle. I answer every question in a few milliseconds, and I have almost nothing to do. Still, people write in four languages that I'm slow. Who am I? After this page, you can follow one click to the server and back, and say where the seconds go. And you can make your app feel fast for people who live far away.

## Learning objectives

After reading this page, you'll be able to:

- Explain the four steps a request goes through, from DNS to HTTP.
- Compare HTTP/1.1, HTTP/2 and HTTP/3.
- Choose a real-time method such as SSE or WebSockets.
- Use a CDN and a global front door without caching private data.

## In short

Before you make anything bigger, learn the path your requests travel.

Every click goes through four steps:

1. A DNS lookup (find the server's address).
2. A TCP handshake (open a connection).
3. A TLS handshake (make the connection secret).
4. An HTTP request (ask for the page).

**Each step costs round trips** (one message there and the answer back).

Take a phone in São Paulo and a server in Pune. Each round trip is about a quarter of a second.

At small scale, most "our app is slow" problems are really caused by **distance and round trips**. The fix is at the edge (servers close to the user):

- DNS set up correctly.
- A CDN (copies of your files in many cities).
- A global front door (one entry point close to every user).

This chapter follows PulseStream from 100 to 1,000 users. It shows you what happens on the network.

> **Related tracks:** [Azure Infrastructure: Ch 3 · Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity](#az-hub-spoke); [Azure Infrastructure: Ch 4 · Private endpoints, Private Link and the split-horizon DNS trap](#az-private-endpoints-dns); [Azure Services Field Guide: Ch 2 · Core networking, load balancing and hybrid connectivity](#azs-networking).

## Words you need

| Word | Simple meaning |
|---|---|
| Latency | How long you wait for a reply |
| Round trip (RTT) | One message there and its answer back |
| DNS | The system that turns a name into an IP address |
| TTL (time to live) | How long a copy may be kept before asking again |
| Handshake | Opening messages that two computers send before the real data |
| TCP | Rules that deliver data completely and in order |
| TLS | Rules that keep a connection secret |
| Origin | Your own main server |
| Edge | A server close to the user |
| CDN | Many edge servers that keep copies of your files |
| Cache | A saved copy, kept so you do not fetch it again |
| Cache hit / miss | The copy was there / was not there |
| Anycast | Many places share one IP address |
| Fan-out | One message sent to many people |
| WebSocket | An open connection where both sides can send messages |

## The scaling crisis

**Launch week. 100 users.**

PulseStream is one virtual machine (a rented server) in Azure's **Central India** region, in Pune.

- Meera, co-founder and CTO, picked this region. She lives twenty minutes from the data centre, and "it feels safer".
- Amit, backend engineer #1, put everything on that one machine: an ASP.NET Core app, a PostgreSQL database and the video files.
- Raju, a college student in Pune, is one of the first hundred users. He says the app is "insanely fast".

Then Rajesh, co-founder and CEO, promotes the app, as CEOs do.

**Month 2, Tuesday, 21:40 IST.** Rajesh's friend is a creator in São Paulo with a few thousand followers. He posts a PulseStream link.

By 22:10 there are **400 new users from Brazil, Portugal and the US**. Many messages in the support inbox say one thing, in four languages: *"Is this app broken? It takes forever to load."*

At 22:15 Rajesh sends one of these messages to the team chat with a single word: "Why??"

Amit opens the dashboard on his phone. CPU use is 6%. Every request is handled in a few milliseconds. "The server's bored," he types. "It's not us."

He's right, the server is not the problem. But in São Paulo, people are still waiting.

Ritu joined last week as network and edge engineer. She opens a browser in a test location in São Paulo. She records a waterfall (a list showing how long each loading step takes):

```text
DNS lookup ............  180 ms
TCP connect ...........  320 ms
TLS handshake .........  330 ms
Request + first byte ..  340 ms
HTML + 38 small files over HTTP/1.1 ... 2.4 s
------------------------------------------------
First meaningful paint  ~ 3.6 s
```

"Nothing is broken," Ritu says. "The server answers in 9 milliseconds. All the other time is the **road** (the network path). Pune to São Paulo and back takes about 330 milliseconds. We pay that again and again, before the server does any work."

**Month 3, Friday, 18:00.** Amit moves PulseStream to a bigger VM (virtual machine) with a new public IP address.

He updates the DNS A record (the entry that maps the name to the address). Then he goes to dinner.

The record's TTL (time to live) is **86,400 seconds: 24 hours**. For the next day, **about half of all users still go to the old server**. Amit had already stopped it. Raju's app shows an empty feed all Saturday morning.

**Month 4, Sunday, 20:00.** Priya is a fast-growing creator with 50,000 followers on other apps. She goes live, and this time most of her viewers use the new phone app.

The website has pushed its comments since launch week. But the comments in the phone app were built quickly. Every viewer's phone asks "any new comments?" **once a second**. 900 viewers means **900 requests per second**, and most answers are empty.

The VM's CPU reaches 100%. The database connection pool (the shared set of open database connections) runs out. The video stream starts to stop and start for everyone.

Meera calls you, Amit and Ritu together:

> "Three bad weeks. The app is slow for anyone outside India. A server move left half our users stuck. A live stream attacked our own server, like a DDoS (a flood of requests). What do we not understand?"

Ritu draws one line on the whiteboard, with a phone on the left and a server on the right. She says: "Everything that happens on this line."

This chapter is about that line.

## The core mechanism in plain English

Let's walk beside one request, from the name in the browser to the first byte of the answer.

> [!IMPORTANT]
> You can't control DNS caches that are already filled. Lower the TTL, which is the cache time, **before** you make a change.

### The journey of one request

**In plain English:** before your server does any work, the browser must do three things:

- find the server;
- open a connection to it;
- agree a secret code with it.

Each one is a message there and back. Each one travels the full distance every time.

**The everyday analogy:** ordering a book by post from another city.

1. You write to ask for the shop's address (DNS).
2. You write "are you open?" (TCP).
3. You exchange sealed envelopes to agree a code (TLS).
4. Only then you write "one copy, please" (HTTP).

Network messages take milliseconds, not days. But the **number** of messages still matters a lot. No step can start until the previous answer arrives.

Raju's cousin in London opens `https://pulsestream.com`. This is what happens before the first byte of the home page arrives:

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
| DNS lookup | 0–several | 0 if cached (already saved). If not, the resolver may ask the root, then TLD, then authoritative servers. |
| TCP handshake | 1 | SYN, SYN-ACK, ACK |
| TLS 1.3 handshake | 1 | ClientHello, ServerHello + finished |
| HTTP request | 1 | GET, response |
| **Total before the first byte** | **3 or more** | |

Each round trip costs the **distance** between the two ends.

- Signals in fibre cable travel at about two-thirds of the speed of light.
- The route is usually not a straight line, so it is longer.

London to Pune is about 7,000 km in a straight line. So in practice a round trip is rarely below 120–150 ms. Three round trips take half a second before anything happens.

> **Aha!** You cannot make light faster. You can only do three things:
>
> - **make the far end closer** (the edge);
> - **remove round trips** (reuse connections, TLS 1.3, HTTP/2 and HTTP/3);
> - **send fewer requests** (one bundle, not 38 small files; caching).
>
> Every method in this chapter is one of these three.

#### Worked example: the cousin's first visit and second click

Say a London to Pune round trip takes 140 ms (illustrative). The cousin's first visit pays for every step. A minute later, she clicks again in the same tab. This click reuses almost everything:

| Step | First visit, nothing saved | Second click, same tab |
|---|---|---|
| DNS | ~140 ms or more | 0: cached for its TTL |
| TCP handshake | 140 ms | 0: keep-alive |
| TLS handshake | 140 ms | 0: same connection |
| HTTP request | 140 ms | 140 ms |
| **Before the first byte** | **~560 ms** | **~140 ms** |

> **Boundary check:** round trips explain the delay only when the server is fast. Say your server takes 2 seconds to build the page. Then saving 300 ms of handshakes fixes the wrong thing. Measure server time first.

**Edge cases and exceptions:**

- **Your own tests can mislead you.** A developer who tests again in the same browser already has cached DNS and an open connection. Real first-time visitors have neither. Test with a fresh browser profile, or with an automated test from the far region.
- **Redirects add complete extra trips.** A redirect from `http://` to `https://` to `www.` can cost two extra requests. Each one may use a new connection. Link to the final URL. Also use HSTS (a setting that tells browsers to always use HTTPS), so they skip the plain HTTP step.

> **Mini-challenge:** the cousin's DNS is cached. The London to Pune round trip is 140 ms. She types `pulsestream.com`. It redirects from plain HTTP to HTTPS. The server only supports TLS 1.2. How long until the first byte of the real page arrives? How much would HSTS plus TLS 1.3 save?

<details><summary>Answer</summary>

Plain HTTP: TCP, then the GET that is redirected. That is 2 round trips.

HTTPS: TCP (1), TLS 1.2 (2), GET (1). That is 4 more.

Six × 140 ms ≈ **840 ms**.

With HSTS and TLS 1.3: TCP, TLS, GET = 3 × 140 ≈ **420 ms**. The wait is halved, with no new hardware.

</details>

### DNS: the internet's phone book

DNS turns a name (`pulsestream.com`) into an address (`20.193.12.45`). It is a database that is:

- **distributed** (spread over many servers);
- **cached** (answers are saved for a while);
- **hierarchical** (arranged in levels).

The caching makes DNS very fast. It is also the reason Amit's move went wrong.

**In plain English:** computers find each other by number. People use names. DNS is the worldwide system that turns a name into a number. It stays fast because every server on the way remembers recent answers for a while.

**The everyday analogy:** a receptionist with sticky notes.

- Someone asks for a number she does not have. She calls head office.
- Head office gives it and says "good for a day".
- She writes it on a note. For the next 24 hours she reads that note to everyone.
- She does this even if the number changed at lunchtime.

On the internet, there are millions of receptionists. You do not know who they are. You cannot ask them to throw away their notes.

**Step by step, the first time anyone asks:**

1. The browser checks its own cache. Then the operating system's **stub resolver** (its small built-in DNS client) checks its cache.
2. If nothing is saved, the stub asks a **recursive resolver** (a server that finds the answer for you). It usually belongs to your internet provider or your company, or it is a public one.
3. If the recursive resolver has nothing saved, it asks a **root server** (the top level of DNS): "Who handles `.com`?" There are 13 named root servers. Each one runs on many machines around the world.
4. The root replies with the addresses of the **TLD (top-level domain) servers** for `.com`.
5. The resolver asks a `.com` TLD server: "Who handles `pulsestream.com`?" The TLD server replies with our **NS records**. These name our **authoritative** servers (the ones that hold the real answer).
6. The resolver asks our authoritative server: "What is the A record for `pulsestream.com`?" It gets an answer **and a TTL**.
7. The resolver saves the answer for TTL seconds and returns it. Anyone using that resolver now gets the saved answer at once.

```mermaid
flowchart TB
  B["Browser and OS cache"] --> R["Recursive resolver<br/>ISP, company or public"]
  R -->|"1 who handles .com"| ROOT["Root servers"]
  R -->|"2 who handles pulsestream.com"| TLD[".com TLD servers"]
  R -->|"3 what is the A record"| AUTH["Our authoritative servers<br/>Azure DNS"]
  AUTH -->|"answer plus TTL"| R
  R -->|"cached for TTL seconds"| B
```

**TTL is a promise.** A TTL of 86,400 tells every resolver in the world: "This answer is good for a day. Do not ask me again."

When Amit changed the IP, some resolvers had already saved the old answer. They kept using it until their copy expired, up to 24 hours later. Some resolvers keep it even longer than they should. Once a DNS answer is sent out, you cannot take it back.

> **Aha!** DNS changes are **not** instant, and you do not control the caches. You control only the TTL you published **before** the change.

**The low-TTL-before-migration playbook** (lower the TTL before you move servers):

1. **Two days before** (at least one old TTL earlier), lower the TTL to 60–300 seconds.
2. Wait for the old TTL to expire everywhere. Now every resolver asks again every few minutes.
3. Make the change. Keep the **old server running and serving** (or forwarding requests) while both are in use.
4. Watch the users move. When the old server gets almost nothing, stop it.
5. Raise the TTL again (to an hour or more), so resolvers do not send too many questions to your DNS.

#### Worked example: Amit's migration, replayed with the playbook

Here is Month 3 again, done the careful way. You start at least one old TTL early:

| When | Action | What the world's resolvers do |
|---|---|---|
| Wednesday 18:00 | Lower the TTL from 86,400 to 300 | Copies saved on Tuesday still keep their old 24-hour TTL |
| Thursday 18:00 | Do nothing. Wait for one old TTL to pass. | Every saved copy now lasts at most 5 minutes |
| Friday 18:00 | Point the A record at the new VM. The old one keeps serving. | Most move within 5 minutes |
| Saturday 18:00 | The old server gets almost nothing. Stop it. Raise the TTL to 3,600. | Nobody notices. Raju's feed loads on Saturday morning. |

> **Boundary check:** a TTL limits only resolvers that follow the rules. It does not limit browser caches, caches inside your app's runtime, or open pooled connections that never look up the name again. A very short TTL also has costs. It creates many more DNS queries. And a DNS provider failure reaches your users within a minute.

**Edge cases and exceptions:**

- **Negative caching** (saving a "not found" answer). Someone may look up a name before you create it. Then the "no such name" answer is saved too. The zone's SOA record (its main settings record) sets how long. Create records before you announce them.
- **Apps that look up a name only once.** Some runtimes and long-lived connection pools find the address at start-up. They never look again (see the `PooledConnectionLifetime` fix below). Restart or refresh them as part of the move.

> **Mini-challenge:** at 10:00 Ritu lowers a record's TTL from 3,600 to 60 seconds. At 10:30 she changes the IP and stops the old server. Is anyone stuck, and until when?

<details><summary>Answer</summary>

Yes. Resolvers that asked between 09:00 and 10:00 keep the old answer for up to an hour. So some users go to the old IP until about **11:00**.

She should wait one full old TTL before the change. She should also keep the old server running until then.

</details>

**The record types you will really use:**

| Record | What it maps | PulseStream example | Notes |
|---|---|---|---|
| **A** | Name → IPv4 address | `api.pulsestream.com → 20.193.12.45` | The basic one |
| **AAAA** | Name → IPv6 address | `api.pulsestream.com → 2603:…` | Serve IPv6; many mobile networks prefer it |
| **CNAME** | Name → another name | `www → pulsestream.azurefd.net` | The DNS standard does not allow it at the zone apex (`pulsestream.com` itself, with nothing in front) |
| **ALIAS / ANAME / Azure alias record** | Apex name → an Azure resource | `pulsestream.com → Front Door endpoint` | A provider's own way to point the apex at a target whose address changes |
| **NS** | Zone → its authoritative servers | `pulsestream.com → ns1-01.azure-dns.com` | Set at your registrar |
| **TXT** | Name → free text | Domain verification, SPF for email | Also used to prove you own a domain for certificates |
| **MX** | Domain → mail servers | Email | Not for web traffic |
| **CAA** | Which CAs may issue certificates | Only your chosen CA | Small but valuable security control |

**DNS-based load balancing and failover.** An authoritative server can give **different answers** to different people:

- several A records (the client picks one);
- answers split by percentage;
- answers based on where the user is;
- answers that leave out a broken server.

Azure **Traffic Manager** works like this. It is cheap and works worldwide. But it is only as fast as the TTL. Users who saved the old answer keep using it until it expires. Some ignore TTLs completely.

> **Watch out!** DNS failover (switching to a backup) does happen, but slowly. With a 60-second TTL, most users move within a minute or two. A few take much longer.
>
> For HTTP traffic, use a **global proxy** (a middle server, such as Front Door). It moves traffic between origins (your servers) in seconds. The user keeps talking to the same edge. Only the edge changes which origin it uses.

### Anycast vs unicast: one address, many doors

**In plain English:** normally an internet address belongs to one place. With anycast, many places share one address. The internet's own routing sends you to the closest one. This is how global services feel nearby, without you choosing a server.

**Unicast** is the normal case: one IP address belongs to one place. If your server is in Pune, every packet (small piece of data) for its IP travels to Pune.

**Anycast** means **the same IP address is announced from many locations** at once. BGP (the system that chooses routes across the internet) sends each packet to the **nearest** location. "Nearest" is based on network steps and rules, not kilometres. But it is usually close.

"The same address in many cities?" Amit asks. "Then which one is the real one?"

"All of them," Ritu says. "It's like a national helpline. Everybody dials the same number, and the nearest call centre picks up."

"And nearest means kilometres?"

"For the helpline, yes. The internet chooses by **paths and business agreements** between networks. So "nearest" is usually close, but sometimes it is not."

| | Unicast | Anycast |
|---|---|---|
| One IP is served from | One place | Many places at once |
| Who picks the location | Nobody, because there is only one | Internet routing, automatically |
| Good for | Origins, databases, anything that keeps state (stored data) | DNS servers, CDN edges, global front doors |
| Failover | Change DNS (slow) | The broken site stops announcing the address. Routing moves traffic away. |
| Watch out | Distance is fixed | A routing change can move an open, long TCP session to another site. Providers design for this. |

Anycast is used by:

- DNS root servers;
- big public resolvers;
- Azure DNS name servers;
- Azure's cross-region Load Balancer.

Azure Front Door also used anycast, until May 2026. It now uses **unicast routing**. Its DNS gives each user the address of a nearby point of presence (a local Microsoft site). It chooses using the client's IP, or the resolver's IP when no client subnet is sent.

Either way, a London user's TCP and TLS handshakes with Front Door happen in London, not in Pune.

**A worked example from PulseStream's own setup.** Raju is in Pune and another viewer is in São Paulo.

- Both send their DNS question to the same Azure DNS name-server address, `ns1-01.azure-dns.com`.
- A site in Asia answers Raju. A site in South America answers the São Paulo viewer (illustrative).
- It is the same address in two buildings, each a few milliseconds away.
- Both answers point to Front Door. There, DNS gives each of them a **different** nearby edge address.

> **Boundary check:** anycast picks the nearest site by routing rules. It does not look at how busy or healthy the site is. It suits front ends that keep no state. It cannot make a database with one primary (one main copy) global. For example, an order from São Paulo still has to reach the one database in Pune.

**Edge cases and exceptions:**

- **Nearest is not always near.** Internet providers connect to each other in different ways. So a user in Lisbon can be sent to an edge in Frankfurt. Measure edge delay by country. Do not trust the map.
- **DNS-chosen edges depend on the resolver's location.** With Front Door's unicast routing, some resolvers send no client subnet. Then the user is sent to an edge near the **resolver**. A user in Pune with a public resolver that answers from Singapore may get a Singapore edge.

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

The internet loses, copies and reorders packets. **TCP** turns it into a reliable stream of bytes that arrive in order. The cost is some extra steps.

**In plain English:** the internet only promises to try. TCP adds the promises your app needs: every byte arrives, once, and in order. To do this it uses a handshake, starts slowly, and waits when something is missing.

**The everyday analogy:** a courier who always wants a signature.

- He calls to check you are at home (the handshake).
- He brings a few parcels first. After you sign, he brings more each trip (slow start).
- If one parcel is lost, he holds the later ones until it is sent again (head-of-line blocking).

But TCP never learns why a parcel was lost: a crowded network, or a weak radio signal. So it slows down after **any** loss, even when only the Wi-Fi was bad.

**The three-way handshake:**

1. Client: **SYN** ("I want to talk. My starting number is X.").
2. Server: **SYN-ACK** ("OK, I got X. My number is Y.").
3. Client: **ACK** ("I got Y."). The client can send data with this message or right after it.

This takes one full round trip before any data. On a 330 ms path, that is a third of a second with nothing to show.

**Slow start.** A new TCP connection does not know how fast the path is. So it starts carefully.

- It first sends a small **congestion window** (how much it sends before waiting for a reply). On modern systems this is usually 10 packets, about 14 KB.
- While replies keep coming back, it roughly **doubles** the window every round trip.

So a 1 MB reply on a new connection needs several round trips to reach full speed. A connection that is already **warm** (used before) has a large window.

> **Aha!** This is why **reusing** a connection matters so much. A new connection pays for the handshake **and** the slow start. A reused one pays for neither.

**Head-of-line blocking.** TCP hands over bytes **in order**. If one packet is lost, every byte after it must wait until that packet is sent again. This is true even if the later bytes belong to a completely different image. On a mobile network that loses packets, one lost packet stops everything on that connection.

#### Worked example: one 1 MB image, fresh connection vs warm

A phone in São Paulo downloads a 1 MB image from the Pune origin, 330 ms away, on a new connection. This is a simple model of slow start, with no loss and without TLS:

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

The data and the cable are the same. It is four times slower only because the connection was new. Real systems differ in detail, but the pattern is the same.

> **Boundary check:** slow start and handshakes matter most for **small downloads over long paths**. Inside a data centre, the same slow start takes milliseconds. For huge downloads, bandwidth (data per second) is the limit, not round trips.

**Edge cases and exceptions:**

- **One loss slows the connection.** Classic congestion control makes the window much smaller after a loss. So mobile links that lose packets give only a part of their top speed. Newer methods such as BBR measure bandwidth and delay instead. Which one you get depends on the sender's operating system settings.
- **Unused connections slow down again.** Many systems make the window smaller after a connection has been unused for a while. So a "warm" connection that waited can start slowly again.

### TLS 1.3: the secure handshake

**In plain English:** TLS is how two strangers on a public network agree a secret code that nobody else can read. It also lets the browser check that it is talking to the real PulseStream and not a fake.

**TLS** encrypts the connection (makes it secret). It also proves the server is really `pulsestream.com`, using its certificate (a digital identity card). The older **TLS 1.2** needed **two** round trips to set up. **TLS 1.3** needs **one**:

1. **ClientHello**: the client lists the encryption methods it supports. It also **guesses the key exchange** method and sends its part of the key at once.
2. **ServerHello + certificate + Finished**: the server picks a method and sends its key part and certificate. Now both sides can work out the shared keys.
3. The client checks the certificate and sends its first encrypted HTTP request at once.

**Session resumption.** If the client talked to this server recently, it can use a saved ticket. Then the certificate step is skipped, which is cheaper and faster.

**0-RTT (early data)** means zero extra round trips. When resuming, TLS 1.3 lets the client send its first request **in its very first message**.

The risk: an attacker who copied that first message can **replay** it (send it again). So use 0-RTT only for requests that are safe to repeat, such as a GET of the home page. Never use it for "place an order".

**The everyday analogy:** the door of a members' club.

- TLS 1.2: you show your card, wait while they check the list, *then* agree a password.
- TLS 1.3: you show your card and give your half of the password together.
- 0-RTT: a regular member shouts his drink order from the door. This is fine for "a glass of water". It is dangerous for "a bottle on my account", because anyone who heard it can shout it again in his voice.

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

> **Watch out!** Say your edge turns on 0-RTT. Make sure it does not accept non-idempotent requests (POST, PUT, DELETE) as early data. Non-idempotent means not safe to repeat. Good CDNs and front doors handle this for you, but you should know about it. It is closely linked to idempotency in [Services Ch 5](#services-resilience).

**Worked example: the São Paulo handshake cost.** On Ritu's 330 ms path, TCP costs one round trip with either TLS version. The TLS part costs:

| Setup | TLS round trips | Time on a 330 ms path |
|---|---|---|
| TLS 1.2, full handshake | 2 | ~660 ms |
| TLS 1.3, full handshake | 1 | ~330 ms (what the waterfall shows) |
| TLS 1.3, 0-RTT early data | 0 for the first request | ~0 ms, for harmless GETs only |

> **Boundary check:** TLS 1.3 removes one round trip from TLS. It does not remove TCP's round trip. Only QUIC (the transport under HTTP/3) joins the two. Also, 0-RTT has no built-in protection against replay. So use it only for requests that are safe to run twice.

**Edge cases and exceptions:**

- **A large certificate chain costs a round trip.** The server's handshake messages may not fit in TCP's first window (about 14 KB). Then it must wait for a reply in the middle of the handshake. Keep certificate chains short. Smaller ECDSA certificates help, if your platform supports them.

### Post-quantum key exchange makes handshakes bigger

A post-quantum method is designed to resist future quantum computers. A **hybrid** group uses an old and a new method together, so the connection stays safe if either one holds. The price is size. In the group X25519MLKEM768, the client sends a key share of 1,216 bytes and the server sends 1,120. Plain X25519 uses 32 bytes each.

So the client's first message, the client hello, no longer fits in one network packet. It now travels as two TCP segments, or two QUIC packets. That causes two different problems, so measure them separately.

First, some old firewalls, load balancers or TLS libraries expect the whole hello at once. The connection then fails completely: a reset or a timeout. Second, on weak mobile networks, two packets have about twice the chance that one is lost, so a few handshakes become much slower.

Roll it out in steps. Test every path with a client that sends the large hello, including partner links and old appliances. Turn it on for a small share of traffic first. Compare handshake failures and handshake time, split by network type and by the device in the middle. Fix or replace what breaks, and keep a switch to turn the group off for one route. Reusing connections and resuming sessions means fewer handshakes, so fewer people pay the extra cost.

### HTTP/1.1, HTTP/2 and HTTP/3

**In plain English:** the three versions say the same things ("GET this", "here it is"). They differ in two ways:

- how many requests can share one connection;
- what happens when a packet is lost.

**The everyday analogy:** a supermarket.

- HTTP/1.1 is six tills (checkout counters), with one customer at each.
- HTTP/2 is one fast till that takes items from all baskets in turn on one moving belt. If the belt jams, everyone waits.
- HTTP/3 gives each basket its own belt.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | **QUIC over UDP** |
| Requests per connection | One at a time (pipelining, sending many without waiting, exists but does not work in practice) | **Many at once (multiplexed streams)** | Many at once |
| Typical browser connections per host | About 6 | 1 | 1 |
| Header format | Plain text, sent again on every request | Compressed (HPACK) | Compressed (QPACK) |
| Head-of-line blocking | At the HTTP level (one slow response blocks the next) | Fixed at the HTTP level, **still there at the TCP level** | **Gone**: a lost packet stops only its own stream |
| Handshake to first request | TCP + TLS: 2 round trips | TCP + TLS: 2 round trips | QUIC + TLS combined: **1 round trip**, 0 on resumption |
| Survives a network change (Wi-Fi to 4G) | No: new connection | No: new connection | **Yes: connection migration by connection ID** |
| Where it works best | Simple tools, debugging | Desktop and good networks | Mobile networks, and networks that lose packets or change |

**Why this mattered for PulseStream:** the São Paulo page loaded 38 small files over HTTP/1.1.

- With about 6 connections per host, the browser got them in about 7 groups. Each group took at least one round trip.
- Over HTTP/2, they all go at once on one connection.
- Over HTTP/3, a lost packet on a bad mobile network stops only one file, not all 38.

In numbers:

- 38 files ÷ 6 connections ≈ 7 groups.
- 7 groups × 330 ms ≈ 2.3 seconds.

"That's almost exactly the 2.4 seconds that I measured," Ritu says.

"So HTTP/2 makes our files smaller?" Rajesh asks.

"No. They weigh the same. But all 38 requests leave in the first group, and nobody waits for a free connection. Then only slow start limits them."

> **Boundary check:** HTTP/2 and HTTP/3 make **many small requests** cheap. They do not make files smaller or make a slow server faster. They help only the part of the path that uses them.

**Edge cases and exceptions:**

- **UDP is blocked.** UDP (a simple way of sending packets, used by HTTP/3) is blocked or slowed on some company and public networks. Browsers try HTTP/3 and then use HTTP/2 without telling you. So never make HTTP/3 the only choice.
- **Networks that lose packets can change the winner.** With a lot of packet loss, one HTTP/2 connection can be worse than six HTTP/1.1 connections. One loss stops every stream. HTTP/3 was built for exactly this case.

> **Aha!** HTTP/2 removed the waiting line **inside** HTTP. HTTP/3 removed the waiting line **inside TCP** by not using TCP. It is the same goal, one layer lower.

### Keep-alive and connection pooling

**In plain English:** opening a connection is the expensive part. So do not close it after one request. Keep it open. Share a few open connections between all requests that go to the same place.

**The everyday analogy:** a taxi stand. If you call a new cab for every trip, you wait every time. If cabs wait at the stand, you just get in.

"Good. Then I never close them again," Amit says.

"And on the day when we move the server?" Ritu asks. "A cab that never leaves the stand doesn't learn that the roads have changed. An open connection doesn't learn that DNS has changed."

That is why the lifetime setting below exists.

Every new connection pays for DNS (maybe), TCP, TLS and slow start. So we **reuse** connections:

- **Keep-alive** (the default in HTTP/1.1 and later): the connection stays open after a reply, so the next request skips the handshakes.
- **Connection pooling**: a client keeps a set of open connections for each destination and hands them out when needed.

This applies **inside your system too**: your API calling the database, Redis (a fast in-memory store) or another service.

In .NET, a common bug is `new HttpClient()` for every request. Each one opens new connections. Under load, the machine runs out of ports (numbered doors for connections). This is called socket exhaustion.

The fix is `IHttpClientFactory`, or one long-lived `HttpClient` with a connection lifetime. Then pooled connections are replaced from time to time and notice DNS changes.

> **Watch out!** A connection that is pooled **forever** never looks up DNS again. If a service you call moves to a new IP (as Amit's VM did), the old connections still go to the old place. Set `PooledConnectionLifetime` (code below), so connections are replaced every few minutes.

**Worked example: how `new HttpClient()` for each call breaks the feed service.** Say the feed service calls payments 500 times a second and creates a new client each time. Each closed connection stays in the TIME_WAIT state (a waiting period after closing).

This happens on the side that closed it. On Linux it lasts 60 seconds. Windows uses a different default, so check your operating system:

```text
500 new connections/s x 60 s in TIME_WAIT
  = 30,000 sockets waiting to die
Default Linux ephemeral port range: about 28,000 ports
Result: "address already in use" within a minute,
  with CPU at 20% and no obvious cause
Pooled HttpClient: a few dozen connections, reused
```

> **Boundary check:** pooling helps only when you call the same destination often. A pool also has a limit. If the service you call slows down, connections stay busy longer and the pool runs out. Choose its size with [Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week).

**Edge cases and exceptions:**

- **Unused connections are closed silently.** Load balancers and NAT devices (which share one public address) close connections that send nothing. Azure Load Balancer does this after 4 minutes by default. A pooled connection that is unused for longer is dead, and the next request on it fails. Set `PooledConnectionIdleTimeout` below the shortest idle time limit on the path.
- **SNAT port exhaustion on Azure.** SNAT (sharing a public address for outgoing calls) uses a limited set of ports. Outgoing connections from App Service or VMs to public addresses share them. First, reuse connections. Then consider NAT Gateway or private endpoints. Check the current limits in the docs.

### Real-time: polling, long polling, SSE, WebSockets and WebTransport

Priya's live stream needed **live comments**. The server has new information. But in HTTP, the client asks and the server answers. So how can the server speak first?

**The everyday analogy:** a long car journey with children.

- "Are we there yet?" every minute is short polling.
- Asking once and getting an answer only on arrival is long polling.
- A parent who announces each town is SSE.
- A real two-way chat is a WebSocket.

Now put 900 children into the car. That's Priya's stream. Every open conversation uses memory, even when nobody speaks.

**1. Short polling.** The client asks every N seconds: "anything new?" Usually the answer is "no".

- The cost: requests per second = viewers ÷ seconds between questions. 900 viewers asking every second is 900 requests per second, almost all empty. That is what overloaded the VM.

**2. Long polling.** The client asks, and the server **keeps the request open** until there is news (or a time limit, for example 30 seconds). Then the client asks again at once.

- There are far fewer empty answers. But each viewer keeps one request waiting. Every message also needs a whole new request.

**3. Server-Sent Events (SSE).** The client opens one HTTP request. The server keeps the reply **open forever** and writes events into it as lines of text (`data: {...}`).

It is **one-way**: server to client. Browsers reconnect automatically. They send the last event ID, so the server can continue from there.

- It is plain HTTP, so it works through most proxies, and it is simple. Over HTTP/1.1, browsers allow only about 6 open connections per domain. So many SSE tabs can block a page. Over HTTP/2 or HTTP/3, they share one connection.

**4. WebSockets.** The client sends an HTTP request asking to **upgrade** (change the connection type). The server agrees. The connection becomes **two-way** (full-duplex) for messages. Each message costs very little, and both sides can send at any time.

- Every client keeps a long-lived connection to one particular server. This matters a lot for load balancing ([Chapter 2](#sd-load-balancing)) and scaling ([Chapter 3](#sd-scaling)).

**5. WebTransport** (newer). It runs over HTTP/3 and QUIC. It offers many streams, and datagrams (single messages that may be lost). It has no TCP head-of-line blocking. It looks useful for games and video. Not all browsers and servers support it yet, so just keep watching it.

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

**What PulseStream uses for each feature:**

| Feature | Needs | Choice | Why |
|---|---|---|---|
| Drop countdown timer (a Drop is a timed sale) | One number that rarely changes. The clock can run on the device. | **Fetch once, count down in the browser**, plus SSE for "Drop is live" | Polling for a countdown is a common way to flood your own server |
| Notification badge | Server to client, a few per hour | **SSE** (or mobile push when the app is closed) | One-way, simple, reconnects by itself |
| Live comments | One server to many clients, very large fan-out, small delay. Clients post sometimes. | **WebSockets through a managed service** (Azure Web PubSub or SignalR Service) | Sending to thousands is the hard part. Let a managed service hold the connections. |
| Live chat in DMs (direct messages) | Two-way, small delay | **WebSockets** | Both sides talk ([Case study 4](#sd-case-chat)) |
| Order status after checkout | One update in the next minute | **Long polling or SSE** | Not worth a WebSocket |
| Back-office dashboards | A refresh every 30–60 seconds is fine | **Short polling** | The simplest thing that works |

#### Worked example: Priya's 900 viewers, four ways

Live comments arrive at about 4 a second. This is what each method costs the server:

| Transport | Requests per second | Open connections | Delay before a viewer sees a comment |
|---|---|---|---|
| Short poll every 1 s | 900, almost all empty | Brief, one per request | Up to 1 s |
| Long poll, 30 s time limit | Up to 3,600, **worse** than short polling. Each comment finishes all 900 waiting requests, and all 900 ask again. | 900 held open | About one round trip |
| SSE or WebSocket | Almost none; 3,600 small pushes a second down open connections | 900 | About half a round trip |

> **Boundary check:** pushing removes empty requests. It does not remove **fan-out**. 900 viewers × 4 comments is 3,600 messages to deliver each second, with any method. At 2 million viewers, you must send only some comments, and send them in groups. See [Numbers · Worked estimate 3](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections).

**Edge cases and exceptions:**

- **Reconnect storms** (everyone reconnecting at once). A deploy that drops 50,000 connections gets 50,000 reconnects in the same second. Make each client wait a small random time before reconnecting (called jitter). Stop old servers slowly, a few connections at a time ([Ch 3 · Scaling WebSockets](#sd-scaling/h-scaling-websockets-the-connection-is-state)).
- **Phones in pockets.** Mobile systems pause background apps and close their connections. For "tell me when the Drop starts", use the phone's push notifications, not a WebSocket.

### CDNs and the edge: bringing the far end closer

A **CDN** (content delivery network) is a large group of servers in hundreds of cities. You put it **in front of** your origin (your main server). Users talk to the nearest edge. The edge sends its saved copy. If it has none, it gets the file from your origin once and keeps a copy.

**The everyday analogy:** a bakery in Pune that sends fresh bread all over the world.

- Without a CDN, every order is flown from Pune.
- A CDN is like putting **bread lockers in every city**. The first customer in London waits for the delivery. Everyone after that collects from the local locker.

But a locker keeps the old loaf until its use-by date, even if the recipe changed (this is called staleness). And a cake with one customer's name on it doesn't belong in a locker for everybody (a personal response).

**How edge caching works, step by step:**

1. The user's request reaches the nearest edge (using anycast or DNS).
2. The edge builds a **cache key** (the label used to find a saved copy) from the request. It usually uses the host, the path and, depending on the rules, the query string (the part after `?`).
3. If it has a **fresh** (not yet expired) copy with that key, this is a **cache hit**. The edge sends it in milliseconds.
4. If not, it is a **cache miss**. The edge gets the file from the origin, sometimes through a middle cache in the region. It sends it to the user and keeps it as long as the caching rules allow.
5. When the copy expires, the next request **revalidates** it (asks the origin if it changed). It sends `If-None-Match` with an ETag (a version label). If nothing changed, the origin replies `304 Not Modified`, which is tiny. The copy is fresh again.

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
| `Cache-Control: public, max-age=31536000, immutable` | Cache everywhere for a year. It never changes. | Versioned JS and CSS files like `app.3f9a2c.js` |
| `Cache-Control: public, max-age=60, s-maxage=300` | Browsers keep it 1 minute. Shared caches (CDN) keep it 5 minutes. | Public creator profile pages |
| `Cache-Control: public, max-age=0, s-maxage=30, stale-while-revalidate=60` | The CDN sends a slightly old copy while it gets a new one in the background | Trending page |
| `Cache-Control: private, no-store` | Never save it in a shared cache | Anything personal: the user's feed, cart, settings |
| `ETag` / `Last-Modified` | Lets caches check for changes cheaply | Most cacheable responses |
| `Vary: Accept-Encoding` | Keep a separate copy for each compression type | Compressed responses |

**Purge and invalidation.** Sometimes content changes before its TTL ends. For example, Priya changes the text on her creator page at noon. Then you **purge** the page (remove it from the edge). A purge takes time to reach every edge.

So for files such as JS and CSS, it is cleaner to use **versioned file names**. A new build creates `app.7c21e0.js`, so there is nothing to purge. Keep purges for HTML and data.

**Cache hit ratio** is the share of requests answered by the edge. Every miss goes to the origin.

- A hit ratio of 95% means the origin gets 1 in 20 requests.
- A hit ratio of 99% means it gets 1 in 100.

That last 4% makes a **5× difference** in the load on the origin.

> **Watch out!** The most common reason for a low hit ratio is a **bad cache key**. Marketing links often add `?utm_source=...`. If the cache key includes the whole query string, every campaign link gets a different key. So every one is a miss. For example, `/p/priya?utm_source=insta` is the same page as `/p/priya`, but the edge sees two pages. Leave tracking parameters out of the cache key.

#### Worked example: one thumbnail's first hour

At 19:00 Priya posts a video. Its thumbnail (small preview image) is 40 KB. It is viewed 50,000 times in the first hour, through 30 different edge sites (illustrative):

| | Without a CDN | With edge caching |
|---|---|---|
| Requests reaching the Pune origin | 50,000 | About 30: one miss per edge, then hits |
| Bytes leaving the origin | ~2 GB | ~1.2 MB |
| Hit ratio | n/a | ~99.9% |

> **Boundary check:** a CDN can cache only responses that are **the same for many users**. A personal feed gets only the connection benefits described below. Anything cached can be out of date for up to its TTL, and purges are not instant.

**Edge cases and exceptions:**

- **`Set-Cookie` on a public page.** Many CDNs refuse to cache such a page, and the hit ratio falls without any warning. A wrongly set up CDN caches it and gives one user's session cookie (login token) to strangers. Remove cookies on public pages.
- **`Vary: User-Agent`.** There are thousands of different user-agent texts (browser names). This creates thousands of copies of each page and a very low hit ratio. Use `Vary` only for things that really change the response.

**Origin shield (a middle cache).** With hundreds of edges, a popular new file is missed hundreds of times at once, once per edge. All those requests reach your origin.

An origin shield is a **cache layer for a region**, between the edges and the origin. Edges ask the shield, and only the shield asks the origin. Front Door includes regional cache layers that help with this. Check the current docs for how it behaves with your settings.

**Dynamic site acceleration** (speeding up content that cannot be cached). "So my feed comes out of a locker too?" Rajesh asks.

"No. Your feed belongs to you, and so does your checkout," Ritu says. "They come from Pune, every time. But the edge can still make that trip shorter."

It does that in two ways:

- **Split TCP/TLS**: the user's handshakes happen with the nearby edge, so they are fast. The edge keeps **warm, pooled** connections to your origin over the provider's private network. The expensive long-distance handshakes are paid once and reused for thousands of users.
- **Route optimisation**: the provider's private network often has better paths than the public internet.

This alone improved PulseStream's São Paulo "first byte", before any caching:

- From about 1.2 seconds (the waterfall above, DNS included). This is about 1.0 s once DNS is cached.
- To under 0.5 seconds.

**Edge compute** (running code at the edge). Some logic can run **at** the edge. Examples are redirects, header changes, blocking bad bots and even small functions. Another is A/B routing (sending some users to a test version). Use it only to **shape requests**. For example, the edge can send an old link to its new page. But "is this pair still free?" is a question for Pune, because business logic at the edge is hard to test and debug.

### Web cache deception: the edge reads URLs differently

Web cache deception tricks a cache into saving a private page. It works when the edge and your server read the same address in two ways. Suppose the edge has a rule "cache anything ending in `.jpg`". Someone sends a signed-in user a link like `/profile/me/photo.jpg`. Your router ignores the odd ending and builds the profile page. The edge sees `.jpg` and saves that private page. The sender then asks for the same address and gets the copy.

The defence has layers, and each one should work on its own:

- Send `Cache-Control: private, no-store` on every personal reply, by default for all signed-in routes.
- Make routing strict. An address that doesn't match exactly should return 404, not a page.
- Cache by path only where static files really live, such as `/static/`, not by file ending anywhere.
- Don't force caching over the origin's headers for dynamic routes. Know what your edge does when the origin sends no header.

To check it, add a test that signs in, requests a private route with a false ending, and then requests it again without signing in. The second reply must not contain private data. Also review logs for cache hits where the content type is HTML on a path that looks like a file. If you find a leak, purge the edge at once and then fix the headers.

### Stale replies and heavy payloads on weak networks

**Give each update a version number.** A user can get answers from different edge copies. Or two replies cross on a bad network, and the older one arrives last. A like count or live score then jumps backwards, although the database is right. So each published value carries a number that only goes up. The app remembers the highest one it has shown and ignores anything lower. Compare versions, not values, because a value may rightly fall, for example when a comment is removed. Send the full current value, not "plus one", so a lost or doubled message is repaired by the next one. Test by delivering replies out of order on purpose.

**Slim the payload first.** A large JSON reply is slow twice on a cheap phone: to download and to read. Most of its weight is often repetition and unused fields. Send each author once and refer to them by ID. Send only the image size this screen needs. Return fewer items per page, and load comment previews when the user scrolls to them. Let the client ask for the fields it needs, or make a lighter endpoint for mobile. Keep compression on, but remember that the phone still has to unpack and parse everything. A new data format comes last, since it saves only on what is left. Measure raw and compressed size, download time and parse time, split by network and phone class.

### A local read copy for data that lives far away

One screen can need many facts from a system far away. Each call pays for the trip and adds load on that system. A **local read copy** is a small copy of just those facts, kept close to the screen.

Think of a shop that keeps a printed price list at the till. Staff don't phone head office for every price, but someone must update the list.

This flow shows how the copy stays up to date and who reads it.

```mermaid
flowchart LR
  A[Core system] -->|change events| B[Queue]
  B --> C[Copy updater]
  C --> D[(Local read copy)]
  E[Mobile screen] --> D
```

1. The core system stays the owner. All writes still go there.
2. Each change is published as an event, and an updater applies it to the copy.
3. Screens read the copy in one short trip.
4. Each record carries a version number, so an older event can't overwrite a newer one.

The price is that **writes are multiplied**. Suppose, for illustration, 40 services each keep a copy of customer names. One changed name means 40 writes. A bulk correction of 2 million customers means 80 million writes. That can fill queues and slow the normal changes behind it.

So plan the copy with care:

- Copy only the fields you read, and only into services that read them often.
- Give bulk changes their own slower lane, with a rate limit, so urgent changes don't wait.
- Show how old the copy is, and alert when it falls behind.
- Keep a way to rebuild the copy from the owner.

Don't use a copy when the answer must be exactly current, such as a balance check before a payment. Ask the owner then. The common mistake is to count only the fast reads, and never the writes that keep every copy fresh.

### When the edge misses: find the reason first

The **hit ratio** is the share of requests that the edge answers from its own copy. A small change matters more than it looks. If it falls from 90% to 80%, your origin gets 20 requests in a hundred and not 10. That's double the load, and double the bytes you pay for there.

**Think of a village shop.** If customers leave without bread, a bigger bakery isn't the first answer. Look whether the shelf was empty, or whether people asked for forty different kinds.

This table shows the usual reasons.

| Reason | How you see it | What helps |
|---|---|---|
| Rarely used files | Popular files hit, the long tail misses | A shorter way to the origin, smaller files |
| One file under many names | Many different addresses for the same bytes | Remove tracking parameters from the cache key |
| Copies that live too short | The same file misses every few seconds | A longer lifetime, with a version in the file name |
| Many edges, each one empty | Each city misses once after a release | One more shared cache in front of the origin, often called an **origin shield** |
| A cookie or header splits the copy | One route misses, others are fine | Leave out what doesn't change the reply |

With a shield, a hundred edges that miss at the same moment meet at one place. It can join equal requests, so the origin answers once.

Split the numbers before you act: by site, by route and by region. Two sites with the same pages can differ only in one setting. Also look at real users' phones and networks, because a slow phone isn't a cache problem.

Before you change a rule or move to another CDN, take a day of real addresses. Run them through the new rule, and count how many different keys come out. If 5,000 files become 400,000 keys, you've found the fault before your users do.

**The mistake:** you compare CDN suppliers while your own rule is what splits the cache.

## Trade-offs and alternatives

Every method in the next four tables is right somewhere. So read the row "When NOT to use" first.

### DNS TTL choices

"After my Friday, I want 30 seconds," Amit says. "For every record."

"For the mail records too?" Ritu asks. "They stay the same for years. Then the whole world asks us the same question all day long. And if our DNS provider has a problem, we feel it at once."

| | Short TTL (30–300 s) | Long TTL (1 hour to 1 day) |
|---|---|---|
| **Why** | Changes and failover work quickly | Fewer DNS queries, faster answers from cache |
| **When to use** | Before moving servers. Records used for DNS failover. | Records that stay the same: NS, MX, verification TXT |
| **When NOT to use** | Records that never change (wasted queries) | Anything you might need to move in an emergency |
| **Advantages** | You can change things fast | Speed, lower DNS bills, survives a short DNS provider problem |
| **Disadvantages** | More queries. A DNS outage hurts sooner. | Changes are slow and cannot be taken back |
| **Hidden costs** | Some resolvers raise very low TTLs anyway | Server moves must be planned one TTL early |

**How to choose:**

- Point the apex and `www` at a **global front door** (an alias or CNAME to the Front Door endpoint). Then your record never changes.
- Give it a TTL of about an hour.
- Do your moves **behind** the front door.

Then DNS rarely needs to change at all.

### Real-time delivery options

| | Short polling | Long polling | SSE | WebSockets | WebTransport |
|---|---|---|---|---|---|
| **Direction** | Client asks | Client asks, server waits | Server → client | Both ways | Both ways, multi-stream |
| **When to use** | Rare updates, dashboards | Updates now and then, old clients | Notifications, live scores, lists of events | Chat, live comments, working together | Games, video and audio, experiments |
| **When NOT to use** | Anything "live" with many users | Very many messages | The client needs to send a lot | Simple one-way updates | When you need wide support today |
| **Advantages** | Very simple, works everywhere, keeps no state | Fewer empty responses | Plain HTTP, reconnects by itself, continues from the last event ID | Smallest delay and cost per message | No TCP head-of-line blocking |
| **Disadvantages** | Wasteful. Delay can be as long as the interval. | Keeps one request open per client. Constant reconnecting. | One-way, text only | Connections keep state, so scaling and load balancing are harder | Support is not complete |
| **Hidden costs** | Load grows with users ÷ interval | Proxy time limits close waiting requests | Connection limits over HTTP/1.1. Some proxies hold back data. | Sticky connections (same server each time), reconnect storms on deploys, memory per connection | Tools are still young |

**How to choose:**

- Only the server talks: use **SSE**.
- Both sides talk, or the fan-out is very large: use **WebSockets through a managed service**.
- Poll only when "a minute late" is fine.

### CDN and edge

First ask who gets the answer. For example, the thumbnail of Priya's video is the same for everybody. Raju's cart is only for Raju.

| | Static caching | Dynamic acceleration (no caching) | Edge compute |
|---|---|---|---|
| **Why** | Send files from close by | Faster handshakes and better routes for traffic that cannot be cached | Change requests before they reach you |
| **When to use** | Images, video pieces, JS, CSS, public pages | APIs, personal pages, checkout | Redirects, header rules, country rules, bot blocking |
| **When NOT to use** | Personal or sensitive responses | Traffic that never leaves one region | Business logic |
| **Advantages** | Much less load on the origin, lower outgoing data cost, less delay | Much less delay, with no app changes | Logic runs near users |
| **Disadvantages** | Old copies, slow purges | Still one trip to the origin for each request | Harder to test and watch |
| **Hidden costs** | One wrong `Cache-Control` can show a private page to everyone | Front door charges per request and per GB | Hard to move to another vendor |

> **Watch out!** The most serious CDN bug is not a slow page. It is **caching a personal response** (someone's account page) and showing it to everyone. Use `private, no-store` by default for anything behind a login. Add public caching only where you have thought about it.

### HTTP versions

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| **When to use** | Internal tools, old clients | The default between browsers and edge. gRPC (a fast service-to-service call style) between services. | Many mobile users. Turn it on at the edge. |
| **When NOT to use** | Many small files sent to browsers | Networks that lose many packets (TCP head-of-line blocking) | Networks that block UDP (the browser switches to HTTP/2 by itself) |
| **Hidden costs** | Tricks such as splitting files across many domains, which later hurt HTTP/2 | Bad priority settings can make it slower than expected | Some network devices limit UDP. Encryption uses more CPU. |

**How to choose:** let the **edge** use HTTP/2 and HTTP/3 with users. Keep HTTP/1.1 or HTTP/2 from the edge to the origin. You get the benefits without changing your app.

> **Mini-challenge:** five million people are waiting for Priya's 20:00 Drop. Amit suggests that every app asks `GET /drop/status` every second from 19:55. What would you build instead?

<details><summary>Answer</summary>

- Fetch the start time once and count down **in the app**.
- Send one "it's live" event (SSE, or a phone push for closed apps).
- Then make each client wait a random 0–3 seconds before loading the Drop page. The edge serves that page.

Asking every second would be 5 million requests a second, all answered "not yet". That is month 4's mistake, a thousand times bigger. How to let buyers in is covered in [Case 2 · Admission and inventory](#sd-case-flash-sale/h-admission-and-inventory).

</details>

## The Azure blueprint and code

> [!CAUTION]
> Never let a personal response be cached publicly. Another user could see it.

This is what PulseStream built in month 5, at about 1,000 users:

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

- Host the `pulsestream.com` zone (your domain's set of records) in **Azure DNS**. You get anycast name servers, alias records and Azure RBAC (role-based permissions) on records.
- Use an **alias record** at the apex (`pulsestream.com`) that points to the **Front Door endpoint**. A plain CNAME is not allowed at the apex. An alias record follows the resource, even if its IPs change.
- Use **private DNS zones** for internal names (`db.internal`), linked to your VNets (private networks in Azure).

```bash
# Create the zone, then delegate it at your registrar using the NS records it prints
az network dns zone create -g rg-edge -n pulsestream.com

# Lower the TTL before any migration (here: www to 300 seconds)
az network dns record-set cname set-record -g rg-edge -z pulsestream.com \
  -n www -c pulsestream-abc123.z01.azurefd.net --ttl 300
```

### Azure Front Door (Standard or Premium)

What it gives you:

- **A global entry point**: DNS sends each user to a nearby Microsoft edge location (unicast routing since May 2026; before that it was anycast). TLS ends there.
- **HTTP/2 and HTTP/3** to clients. It keeps open connections to your origins over Microsoft's own network.
- **Origin groups** (sets of your servers) with health probes (regular "are you OK?" checks) and priority/weight settings. Traffic can move between regions in seconds ([Chapter 11](#sd-multi-region)).
- **Caching** for each route: what to do with query strings (ignore, use, include or ignore chosen parameters), compression, your own cache time, and purge.
- **Rules engine**: rewrite URLs, set headers, redirect, and route by path, device or country.
- **WAF** (web application firewall, which blocks attacks): ready-made rule sets, bot protection (Premium), your own rules and rate limits.
- **Private Link origins** (Premium): your App Service or storage has **no public address** at all. Front Door reaches it privately.

> **Watch out!** **Front Door (classic)** retires on **31 March 2027**. **Azure CDN Standard from Microsoft (classic)** retires on **30 September 2027**. Azure CDN from Edgio has already been retired. Use **Front Door Standard or Premium** for new work. Since 15 August 2025, neither classic product accepts new profiles or domains.

> **Boundary check:** Front Door handles only HTTP(S), and it adds one extra step. If users and origin are in one city, it adds cost and little speed. Its WAF protects only traffic that goes **through** it. So block direct access to the origin, or attackers will go around it.

> **Why Front Door, and not Application Gateway?** One round trip from São Paulo to Pune takes about 330 ms. An Application Gateway stands in one region, so every new connection would still make this trip. Front Door answers near the user and keeps copies there. If a region fails, it's still alive. **I'd change when** the app is only for staff in a private network. [Duel in detail](#why-network/h-front-door-or-application-gateway)

**Bicep (Azure's language for describing resources) for a Front Door profile with a caching rule.** This shows the shape only. Check the API version and property names for the version you deploy:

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

After a deploy, purge the HTML (versioned files need no purge):

```bash
az afd endpoint purge -g rg-edge --profile-name fd-pulsestream \
  --endpoint-name pulsestream --content-paths "/" "/p/*"
```

### Traffic Manager vs Front Door

| | Traffic Manager | Front Door Standard/Premium |
|---|---|---|
| How it routes | **DNS**: returns a different answer | **Proxy** (middle server): a nearby edge, chosen by DNS, receives the connection |
| Protocols | Anything (it's just DNS) | HTTP and HTTPS |
| Failover speed | Limited by DNS TTL and client caching | Seconds (health probes; the client keeps talking to the same edge) |
| Caching, WAF, TLS offload (the edge handles encryption) | None | Yes |
| Sees the request | No | Yes: path, headers, cookies |
| Good for | Endpoints that are not HTTP, simple global DNS routing, a "front door for front doors" | Everything web and API |

This is what a client sees when origin A fails, with each one:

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

**How to choose:** send HTTP traffic through **Front Door**. For global routing of other traffic (game servers, MQTT, SMTP), use **Traffic Manager** or the **cross-region load balancer** ([Chapter 2](#sd-load-balancing)).

> **Mini-challenge:** PulseStream's new ring light for creators reports stream health over MQTT (a small message protocol on plain TCP) to two regions. Rajesh asks, "Can't Front Door just do it?" What do you answer?

<details><summary>Answer</summary>

No. Front Door only handles HTTP(S). Use the **cross-region load balancer**. It gives one fixed anycast IP in front of regional load balancers, so failover does not wait for DNS. **Traffic Manager** also works if failover at TTL speed is acceptable.

</details>

### Real-time on Azure: Web PubSub vs SignalR Service

| | Azure Web PubSub | Azure SignalR Service |
|---|---|---|
| Client protocol | Raw WebSockets (any language), plus an option that works with Socket.IO | SignalR clients (.NET, JS, Java, Swift…) |
| Server model | Your server sends messages through a REST API or SDK. Events come back by webhooks (calls to your server). | Your ASP.NET Core SignalR hub. The service holds the connections. |
| Best for | Clients in many languages, IoT (device) messaging, serverless with Functions | Teams already using ASP.NET Core SignalR |
| Scaling | The service holds connections; scale by units | Same |
| Watch out | You design your own message format | Tied to the SignalR protocol |

Both services do the hardest part for you: **holding hundreds of thousands of open connections and sending to all of them**. Your web servers do not have to. So your app servers stay stateless (they keep no user data in memory) ([Chapter 3](#sd-scaling)).

> **Watch out!** Before you send WebSockets through Front Door, check that your configuration supports the traffic you need. Many teams connect clients **directly** to the Web PubSub or SignalR address, which is already built for WebSockets and works well worldwide. They keep Front Door for HTTP.

### Code: SSE in ASP.NET Core

**The steps in plain English:**

1. The client opens `GET /api/notifications/stream` with `Accept: text/event-stream`.
2. The server sets `Content-Type: text/event-stream`, turns off buffering (holding data back), and keeps the reply open.
3. For each new notification, the server writes `id:`, `event:` and `data:` lines and then a blank line. Then it flushes (sends at once).
4. If there are no events, it writes a comment line (`: ping`) every 15–25 seconds. This stops proxies closing an unused connection.
5. If the client reconnects, it sends `Last-Event-ID`. The server continues after that ID.
6. When the client disconnects, the request's cancellation token (stop signal) is triggered and the loop ends.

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

The browser side needs only four lines:

```javascript
const es = new EventSource("/api/notifications/stream", { withCredentials: true });
es.addEventListener("drop-live", e => showBanner(JSON.parse(e.data)));
es.addEventListener("new-follower", e => bumpBadge(JSON.parse(e.data)));
// Reconnects automatically and sends Last-Event-ID for you.
```

### Code: live comments with SignalR on Azure SignalR Service

**The steps in plain English:**

1. Viewers connect to the hub (the server class that handles messages) and **join a group** named after the stream (`stream:{id}`).
2. When a viewer posts a comment, the hub **checks it and applies a rate limit** ([Chapter 8](#sd-resilience)). It saves the comment and then **sends it to everyone** in the group.
3. Azure SignalR Service holds every client connection. Your app servers keep only a few connections to the service. Any server can handle any message, so the servers stay stateless.
4. A viewer who reconnects gets the last few comments over HTTP, then joins the group again.

This is how one comment moves through those steps:

```mermaid
sequenceDiagram
  participant K as Raju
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

"Twelve points," Amit says. "Which one would you never leave out?"

"The fourth," Ritu says. "A slow page makes people angry. But if a stranger has seen your private page, no purge can take it back."

- [ ] The apex and `www` point at Front Door through **alias/CNAME** records, so origins can move without DNS changes.
- [ ] Before any DNS change, the TTL was **lowered at least one old TTL earlier**. The old server keeps serving while both are in use.
- [ ] `CAA` records limit which certificate authorities can issue certificates for your domain.
- [ ] **Every** logged-in response sends `Cache-Control: private, no-store`. Middleware (shared request code) enforces it, and CI (the automatic build) tests it.
- [ ] Static files have **versioned file names** and `immutable` caching. HTML has a short TTL or is purged on deploy.
- [ ] Cache keys **ignore tracking parameters** (`utm_*`, `fbclid`, `gclid`).
- [ ] Front Door has **WAF** in prevention mode (it blocks, not only reports) with ready-made rules. Origins **only accept traffic from Front Door** (Private Link, or a header plus service tag checks).
- [ ] HTTP/2 and HTTP/3 are turned on at the edge. TLS 1.2 is the minimum, and TLS 1.3 is preferred.
- [ ] **Web PubSub or SignalR Service** holds the live connections, not your app servers.
- [ ] Nothing polls more often than the business really needs. Every poller has **jitter** (random delay), so clients do not all ask at the same moment.
- [ ] `HttpClient` comes from `IHttpClientFactory` with a **pooled connection lifetime**.
- [ ] You watch **cache hit ratio**, origin requests per second, edge delay by country and TLS errors.

## Back-of-the-envelope

"What does it cost when we are ten times bigger?" Meera asks.

"With polling, every person who only watches costs you one request a second," you say. "Even when nobody writes a word."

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

**2. Edge offload and egress for images** (how much work and outgoing data the edge saves). Say there are 1M DAU (daily active users). Each user views 60 thumbnails a day, at 40 KB each.

```text
daily image bytes = 1,000,000 x 60 x 40 KB = 2.4 TB/day
average = 2.4 TB / 86,400 s ~ 28 MB/s ~ 220 Mbit/s
peak factor ~3x -> peak ~ 660 Mbit/s
origin traffic at 90% hit ratio = 10% of 2.4 TB
                                = 240 GB/day
origin traffic at 99% hit ratio = 1% = 24 GB/day
                                  (10x less)
```

Then multiply each number by your **current** price per GB for edge delivery and origin egress (data leaving Azure), from the Azure pricing page. The lesson does not need prices. Going from 90% to 99% hits makes origin load and origin egress **ten times smaller**.

**3. Round trips saved.** Compare two cases for a São Paulo user:

- Connecting directly to Pune (RTT ≈ 330 ms).
- Using a São Paulo edge (RTT ≈ 15 ms), which has a warm connection to Pune.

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

Three days on which nobody touched the app itself, and people still couldn't use it well.

**1. The 24-hour TTL (PulseStream, month 3).** We saw this above: half the users were stuck for a day.

The team added a rule to the deploy checklist: "TTL ≤ 300 s, 48 hours before any DNS change, and the old target stays up until traffic is near zero."

After Front Door was added, the rule rarely mattered. Servers now move behind Front Door, and DNS never changes.

**2. The campaign that destroyed the hit ratio (PulseStream, month 6).** Rajesh's marketing team started a campaign with links like `/p/priya?utm_source=insta&utm_campaign=drop1&uid=83742`.

- Each person got a different `uid`.
- The cache key used the whole query string.
- So **every click was a cache miss**.

The hit ratio on creator pages fell from 96% to 4%. The origin CPU reached 100% at 7 p.m.

Ritu changed the route to ignore all query parameters except a small allowed list. Ten minutes later, the hit ratio was back to 95%.

**3. When DNS itself cannot be reached (public, 2021).** In October 2021, a large social network was offline for about six hours.

- A configuration change during routine maintenance cut its data centres off from the rest of its network.
- Its DNS servers were designed to **withdraw their BGP routes** (stop announcing their address) if they could not reach the data centres.
- With no route to the authoritative DNS, resolvers everywhere could not find any of its names.
- Even the internal tools needed to fix the problem used the same systems.

The lessons apply at any size:

- **Your DNS is a single point of failure.**
- Your emergency access must not depend on the system that is broken.
- Health checks that withdraw routes can make an outage much bigger.

## Interview corner

Answer aloud first, then read the answer given.

**Q: What happens when you type a URL and press Enter?**
First a DNS lookup (cache, then a recursive resolver asking root → TLD → authoritative). Then a TCP handshake, a TLS handshake and an HTTP request. Then the edge or origin replies. Mention anycast, CDNs, HTTP/2/3 and where each round trip goes. → [Tier 1](#sd-interview-tier1)

**Q: SSE or WebSockets for notifications?**
Use SSE if only the server talks. It is simpler, plain HTTP, and reconnects by itself. Use WebSockets when both sides talk or the fan-out is very large, best through a managed service. The next question, "how do you scale WebSockets?", leads to [Chapter 2](#sd-load-balancing) and [Chapter 3](#sd-scaling).

**Q: Why is HTTP/3 built on UDP?**
To avoid TCP's in-order delivery (head-of-line blocking), and to join the transport and TLS handshakes into one. QUIC adds reliability again, separately for each stream, on top of UDP. Connection IDs let a connection continue after the network changes.

**Q: How would you migrate a site to a new IP with zero downtime?**
Put a global front door in front, so your public DNS record never changes. This is Front Door, reached through an alias or CNAME record. If you must change DNS:

1. Lower the TTL early.
2. Keep both servers running during the change.
3. Raise the TTL again.

→ [Tier 2](#sd-interview-tier2)

**Q: Your CDN hit ratio suddenly drops. Where do you look first?**
Check the cache key first (query strings, cookies, `Vary` headers). Then check `Cache-Control` from the origin after a deploy, and recent purges. Then check origin errors (errors are usually not cached).

## Check your understanding

**1. Name the three ways to make a far-away server feel faster.**

<details><summary>Answer</summary>

1. Bring the far end closer (an edge or CDN).
2. Remove round trips (reuse connections, TLS 1.3, HTTP/2 and HTTP/3).
3. Send fewer requests (bundling, caching).

Light will not go any faster.

</details>
**2. Why can a fresh connection make a 1 MB download four times slower than a warm one on the same link?**

<details><summary>Answer</summary>

It pays for the handshakes and then slow start. The window starts near 14 KB and doubles each round trip. So 1 MB takes about seven round trips. A warm connection already has a big window.

</details>

**3. Live comments arrive four times a second to 900 viewers. Long polling or SSE?**

<details><summary>Answer</summary>

SSE (or WebSockets). With long polling, each comment would finish all 900 waiting requests and start 900 new ones: up to 3,600 a second.

</details>

**4. The hit ratio on creator pages drops from 96% to 4% after a campaign. What do you check first?**

<details><summary>Answer</summary>

The cache key. Unique query parameters (`utm_*`, IDs for each person) give every link a different key. Then check `Vary` and `Cache-Control` from recent deploys.

</details>

**5. Front Door or Traffic Manager for a global HTTP API, and why?**

<details><summary>Answer</summary>

Front Door. It is a proxy, so it ends TLS near users, caches, runs the WAF and switches between origins in seconds. Traffic Manager only changes DNS answers, so failover waits for TTLs. Keep it for traffic that is not HTTP.

</details>

## Key takeaways

- At small scale, delay is mostly **round trips × distance**. Bring the far end closer, remove round trips, and send fewer requests.
- **You cannot control DNS caches.** You control only the TTL you published before the change. Put a global front door in front, so DNS rarely changes.
- **TLS 1.3 and HTTP/3** need fewer handshakes. **Reusing connections** avoids both handshakes and slow start, inside your system too.
- Choose a real-time method by **who talks** and **how many listen**. SSE for one-way. WebSockets for two-way or very large fan-out. Let a managed service hold the connections.
- A CDN is only as useful as its **hit ratio**. Your **cache keys and Cache-Control headers** decide the hit ratio. Never let a personal response be cached publicly.
- On Azure: **Azure DNS + Front Door Standard/Premium (+ WAF) + Web PubSub or SignalR Service**, with origins that accept traffic only from Front Door.

## Next steps

- [Chapter 2 · Load balancers, proxies and gateways](#sd-load-balancing)
- [Chapter 3 · Scaling out and statelessness](#sd-scaling)

## Sources

- Jeff Dean, "Numbers Everyone Should Know" (latency figures), and the updated "Latency numbers every programmer should know" tables.
- Ilya Grigorik, *High Performance Browser Networking* (O'Reilly, free online): TCP, TLS, HTTP/2, WebSockets and SSE in depth.
- RFC 8446 (TLS 1.3), RFC 9000 (QUIC), RFC 9114 (HTTP/3), RFC 9113 (HTTP/2), RFC 6455 (WebSockets).
  The WHATWG HTML standard (Server-Sent Events), RFC 6928 (initial congestion window), RFC 9111 (HTTP caching).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly).
- Alex Xu, *System Design Interview*, volumes 1 and 2.
- Microsoft Learn:
  "What is Azure DNS?", "Alias records overview", "What is Azure Front Door?", "Caching with Azure Front Door",
  "Azure Front Door (classic) retirement FAQ", "Traffic Manager routing methods",
  "What is Azure Web PubSub service?", "What is Azure SignalR Service?", "Use IHttpClientFactory to implement resilient HTTP requests".
- Azure Architecture Center: "Load-balancing options" and "Choose a real-time messaging service".
- Amazon CloudFront documentation: [Origin Shield](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html).

