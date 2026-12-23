/*
 * Learning Lab content.
 * To add a topic: add an object to a track's `topics` list.
 *   status: "planned" | "progress" | "done"
 *   md (optional): slug of a note in learning/notes/<slug>.md
 *                  (copy learning/notes/TEMPLATE.md to start one)
 * A topic opens at /learning/#<slug> (its md slug, or its title in kebab case).
 * To add a track: add a new object to TRACKS.
 */
const TRACKS = [
  {
    id: "daily",
    icon: "clock",
    shelf: "daily",
    title: "Daily",
    blurb: "A learning path for communication, leadership and client skills, with real case studies.",
    topics: [
      { group: "Get started", title: "Start here · learning path", desc: "The six-stage path, a 15-minute daily routine and progress tracking.", status: "done", md: "daily-start-here" },
      { group: "1 · Foundations", title: "Presence and personal habits", desc: "Listening, staying calm, body language and building trust.", status: "done", md: "daily-presence-habits" },
      { group: "1 · Foundations", title: "Introducing yourself", desc: "15-second, 60-second and 2-minute introductions for every situation.", status: "done", md: "daily-introduce-yourself" },
      { group: "2 · Speaking and writing", title: "Speaking clearly", desc: "BLUF, PREP, STAR and SCQA with before-and-after examples.", status: "done", md: "daily-speaking-clearly" },
      { group: "2 · Speaking and writing", title: "Articulate", desc: "Presenting, safe humour, small talk and polished phrases.", status: "done", md: "daily-articulate" },
      { group: "2 · Speaking and writing", title: "Daily jargon", desc: "Precise words for stand-ups, client meetings, architecture and AI.", status: "done", md: "daily-jargon" },
      { group: "2 · Speaking and writing", title: "Meetings, updates and emails", desc: "Running meetings, status updates and clear emails, with templates.", status: "done", md: "daily-meetings-updates" },
      { group: "3 · Leading the team", title: "Giving and receiving feedback", desc: "The SBI method, Radical Candor and taking criticism well.", status: "done", md: "daily-feedback" },
      { group: "3 · Leading the team", title: "Coaching and mentoring", desc: "GROW, situational leadership, delegation and knowledge sharing.", status: "done", md: "daily-coaching-mentoring" },
      { group: "3 · Leading the team", title: "Handling team conflict", desc: "A five-step method, conflict styles and real examples.", status: "done", md: "daily-team-conflict" },
      { group: "3 · Leading the team", title: "Introducing new things to the team", desc: "ADKAR, rollout plans and handling pushback.", status: "done", md: "daily-introduce-change-team" },
      { group: "4 · Clients and stakeholders", title: "Stakeholder management", desc: "Power–interest grid, RACI and handling difficult stakeholders.", status: "done", md: "daily-stakeholder-management" },
      { group: "4 · Clients and stakeholders", title: "Influencing and negotiation", desc: "Cialdini's principles, influence without authority and Getting to Yes.", status: "done", md: "daily-influence-negotiation" },
      { group: "4 · Clients and stakeholders", title: "Difficult conversations", desc: "Saying no, bad news, pushing back and escalating, with scripts.", status: "done", md: "daily-difficult-conversations" },
      { group: "4 · Clients and stakeholders", title: "Turning ideas into client projects", desc: "From spotting a client's pain to a funded project.", status: "done", md: "daily-client-ideas-to-projects" },
      { group: "5 · Case studies", title: "Real-world case studies", desc: "Google, GitLab, NASA, Knight Capital, Microsoft, Amazon and Pixar.", status: "done", md: "daily-case-studies-real-world" },
      { group: "5 · Case studies", title: "Architect case studies", desc: "Three end-to-end stories: a red project, a sceptical client, an AI practice.", status: "done", md: "daily-case-studies-architect" },
    ],
  },
  {
    id: "cv",
    icon: "building",
    shelf: "daily",
    title: "CV",
    blurb: "Every project in full. Locked with a password.",
    topics: [
      { title: "Career overview", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-career-overview" },
      { title: "3Pillar · AI clinical documentation engine", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-3pillar-clinical-ai" },
      { title: "TCW · Investment reporting & Aladdin data", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-tcw-reporting-platform" },
      { title: "TCW · RAG support assistant", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-tcw-rag-assistant" },
      { title: "TengizChevroil · Construction completion", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-tengizchevroil-completion" },
      { title: "AI Astrologer (personal)", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-ai-astrologer" },
      { title: "My work stories · how to use them", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-work-start" },
      { title: "Work story · Energy project with many vendors", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-work-energy" },
      { title: "Work story · Asset manager, two time zones", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-work-asset" },
      { title: "Work story · AI product for clinics", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-work-health" },
      { title: "Work story · How I find new work", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-work-opportunity" },
      { title: "Practice · an RFP and an estimate", desc: "Locked. It opens with the CV password.", status: "done", md: "cv-work-rfp" },
    ],
  },
  {
    id: "arch",
    icon: "arch",
    shelf: "foundations",
    level: "Beginner",
    title: "Architecture Patterns on Azure",
    blurb: "A beginner-friendly tour of the core architecture patterns, from the layered monolith to microservices, events, serverless, CQRS and resilience, told as one ticketing start-up grows on Azure.",
    topics: [
      { group: "Start here", title: "The MelaPass story and the pattern map", desc: "The premise, the cast, every pattern with an everyday analogy, and how each chapter works.", status: "done", md: "arch-story" },
      { group: "1 · The baseline and the split", title: "Ch 1 · Monolithic and layered (N-tier)", desc: "One kitchen that does everything: presentation, business and data layers on App Service and Azure SQL.", status: "done", md: "arch-monolith-layered" },
      { group: "1 · The baseline and the split", title: "Ch 2 · Microservices", desc: "A food court of independent stalls: service boundaries, data per service and Container Apps.", status: "done", md: "arch-microservices" },
      { group: "2 · Events and serverless", title: "Ch 3 · Event-driven, pub/sub and event sourcing", desc: "Broadcasting what happened with Service Bus, Event Grid and Event Hubs, and a seat ledger kept as events.", status: "done", md: "arch-event-driven" },
      { group: "2 · Events and serverless", title: "Ch 4 · Serverless", desc: "A taxi instead of owning a car: Azure Functions, Durable Functions, triggers and scale to zero.", status: "done", md: "arch-serverless" },
      { group: "3 · Reads, writes and the front door", title: "Ch 5 · CQRS", desc: "The order counter and the menu board: separate read and write models with Cosmos DB and Redis.", status: "done", md: "arch-cqrs" },
      { group: "3 · Reads, writes and the front door", title: "Ch 6 · API gateway and BFF", desc: "One reception desk and a personal shopper per client, with API Management and Front Door.", status: "done", md: "arch-gateway-bff" },
      { group: "4 · Staying up", title: "Ch 7 · Cloud resilience patterns", desc: "Retry, timeout, circuit breaker, bulkhead, sidecar and ambassador with .NET and Dapr.", status: "done", md: "arch-resilience" },
      { group: "5 · More cloud-native patterns", title: "Ch 8 · Saga, outbox, cache-aside and claim check", desc: "Multi-step bookings, reliable events, fast reads and large payloads.", status: "done", md: "arch-data-workflow-patterns" },
      { group: "5 · More cloud-native patterns", title: "Ch 9 · Strangler fig, load levelling and stamps", desc: "Retiring the old app, a virtual waiting room for ticket drops, and a second region.", status: "done", md: "arch-change-scale-patterns" },
      { group: "6 · Adding AI", title: "Ch 10 · AI integration reference architecture", desc: "An AI help assistant for MelaPass: the AI gateway, the orchestration layer, grounding, safety, async work and cost controls.", status: "done", md: "arch-ai-integration" },
      { group: "7 · Putting it together", title: "The decision matrix", desc: "Every pattern side by side on scalability, complexity, cost and the best Azure tools.", status: "done", md: "arch-decision-matrix" },
    ],
  },
  {
    id: "atlas",
    icon: "pin",
    shelf: "foundations",
    level: "Beginner to advanced",
    title: "The Architecture Atlas",
    blurb: "The common software architectures as case studies: one small practice, new clients, and in each chapter a problem to solve. Then 48 practice scenarios from shops, banks, games, factories, science and AI.",
    topics: [
      { group: "Start here", title: "The map: every shape on one page", desc: "One small architecture practice, nineteen chapters, twenty-four shapes. How to use the course, who's who, and a map from your problem to a shape.", status: "done", md: "atl-story" },
      { group: "1 · Think before you draw", title: "Ch 1 · The jar of it depends", desc: "Sixty-two libraries want a site that's fast, secure and scalable. So why is everybody unhappy? Quality attributes, scenarios with numbers, trade-offs and decision records.", status: "done", md: "atl-c01" },
      { group: "1 · Think before you draw", title: "Ch 2 · The drawing nobody could read", desc: "At 2 a.m., somebody restarts the wrong box. The C4 model, sequence and deployment diagrams, arc42, and drawings that stay true.", status: "done", md: "atl-c02" },
      { group: "2 · One application", title: "Ch 3 · One rule in four places", desc: "A small change in a late fee, and 1,260 students pay the wrong amount. Layered, hexagonal, clean and vertical slices, chosen module by module.", status: "done", md: "atl-c03" },
      { group: "2 · One application", title: "Ch 4 · The house with inner walls", desc: "Fourteen developers want microservices. Do they need them? Modular monolith, service-based architecture, and tests that guard the walls.", status: "done", md: "atl-c04" },
      { group: "2 · One application", title: "Ch 5 · The plug-in that ate the shop", desc: "Festival week, and the billing software freezes in one state only. Microkernel and plug-in architecture, contracts, isolation and permissions.", status: "done", md: "atl-c05" },
      { group: "2 · One application", title: "Ch 6 · Nine hundred films before Friday", desc: "Puppet films in eleven languages, and one very long queue. Pipelines, web-queue-worker, batch, big compute and serverless jobs.", status: "done", md: "atl-c06" },
      { group: "3 · Many parts", title: "Ch 7 · Forty services, eleven people", desc: "Every small feature needs six releases on the same evening. Microservices, SOA, the distributed monolith, and when to merge back.", status: "done", md: "atl-c07" },
      { group: "3 · Many parts", title: "Ch 8 · The parcel that heard everything", desc: "One customer gets fourteen messages, and one parcel waits for ever. Event-driven architecture, choreography, orchestration and the event that never came.", status: "done", md: "atl-c08" },
      { group: "3 · Many parts", title: "Ch 9 · The kite festival with a million strings", desc: "300,000 players and one very busy row. Space-based architecture, the actor model and state in memory.", status: "done", md: "atl-c09" },
      { group: "3 · Many parts", title: "Ch 10 · The ship with twelve rooms", desc: "Every server is doubled, and still the whole country goes silent. Cells, bulkheads, stamps, thin routers and regions.", status: "done", md: "atl-c10" },
      { group: "3 · Many parts", title: "Ch 11 · The noisy neighbour upstairs", desc: "On the last day of the month, 2,300 schools wait for one. Multi-tenant SaaS: silo, pool, bridge, fair queues and the cost of a tenant.", status: "done", md: "atl-c11" },
      { group: "3 · Many parts", title: "Ch 12 · Eighty systems, one Friday", desc: "A field gets a new name, and 23 systems stop on salary day. Integration styles, hubs, API layers, the mainframe and audit.", status: "done", md: "atl-c12" },
      { group: "4 · Close to the user", title: "Ch 13 · The page that woke up slowly", desc: "A beautiful new site, and the farmers go back to phoning. SPA, server rendering, static, islands, micro-frontends and speed budgets.", status: "done", md: "atl-c13" },
      { group: "4 · Close to the user", title: "Ch 14 · No signal in the valley", desc: "Two phones meet, and a day of work disappears. Offline-first, local-first, sync engines, conflict rules and CRDTs.", status: "done", md: "atl-c14" },
      { group: "4 · Close to the user", title: "Ch 15 · The milk that phoned home", desc: "Six hours without a network, and 31,000 litres turn sour. Edge and IoT, device twins, store and forward, and safe updates.", status: "done", md: "atl-c15" },
      { group: "5 · Data and AI", title: "Ch 16 · Two truths about Tuesday", desc: "Two dashboards, one Tuesday, two numbers. Warehouse, lakehouse, lambda, kappa, data mesh and data contracts.", status: "done", md: "atl-c16" },
      { group: "5 · Data and AI", title: "Ch 17 · Nine agents for one letter", desc: "A simple question takes 70 seconds and 41 model calls. RAG, fixed workflows, routers, agents, and when plain code is better.", status: "done", md: "atl-c17" },
      { group: "6 · Change and choose", title: "Ch 18 · Moving the temple stone by stone", desc: "The big rewrite is 19 months late. Strangler fig, parallel runs, fitness functions, Conway's law, and when to buy instead.", status: "done", md: "atl-c18" },
      { group: "6 · Change and choose", title: "Ch 19 · The morning of six clients", desc: "Six clients, one morning, and Rohan is alone. The whole method: forces, candidates, scores, a cheap test, a decision, and shapes that work together.", status: "done", md: "atl-c19" },
      { group: "7 · Practise", title: "The shape cards", desc: "Every architecture on one card: best for, avoid when, team, cost, the hard part, and the first sign that you've outgrown it.", status: "done", md: "atl-cards" },
      { group: "7 · Practise", title: "Scenario bank 1 · Business software", desc: "24 situations, from one clinic to a whole bank. Read, choose, then open the answer: the pick, the reason, the tempting mistake and the first step.", status: "done", md: "atl-scenarios-1" },
      { group: "7 · Practise", title: "Scenario bank 2 · Data, devices, games, tools and AI", desc: "24 more situations: smart meters, games, code editors, fraud checks, agents and more, each with a decision that you make first.", status: "done", md: "atl-scenarios-2" },
    ],
  },
  {
    id: "sysdesign",
    icon: "trending",
    shelf: "foundations",
    level: "Beginner to advanced",
    title: "System Design",
    blurb: "Every system design building block, told as one platform's growth from 100 users to 100 million, with Azure blueprints and an interview bank.",
    topics: [
      { group: "Start here", title: "The PulseStream story", desc: "The premise, the cast, 100 users to 100 million and the map of every chapter.", status: "done", md: "sd-story" },
      { group: "Start here", title: "Numbers every engineer should know", desc: "Latency numbers, powers of two and back-of-the-envelope estimation, worked.", status: "done", md: "sd-numbers" },
      { group: "1 · Front door and compute", title: "Ch 1 · Networking, DNS, CDNs and the edge", desc: "How a request travels: DNS, anycast, TCP/TLS, HTTP/2 and 3, WebSockets, SSE and caching at the edge.", status: "done", md: "sd-networking" },
      { group: "1 · Front door and compute", title: "Ch 2 · Load balancers, proxies and gateways", desc: "L4 vs L7, balancing algorithms, TLS termination, API gateways and BFFs.", status: "done", md: "sd-load-balancing" },
      { group: "1 · Front door and compute", title: "Ch 3 · Scaling out and statelessness", desc: "Vertical vs horizontal, moving state out, sticky sessions and autoscaling.", status: "done", md: "sd-scaling" },
      { group: "2 · Data at scale", title: "Ch 4 · Replication, partitioning and sharding", desc: "Leaders and followers, replication lag, shard keys, hotspots and consistent hashing.", status: "done", md: "sd-replication-sharding" },
      { group: "2 · Data at scale", title: "Ch 5 · SQL vs NoSQL and storage engines", desc: "Choosing a data model; B-trees vs LSM-trees, WAL, indexes and Bloom filters.", status: "done", md: "sd-storage-engines" },
      { group: "2 · Data at scale", title: "Ch 6 · Distributed caching", desc: "Cache patterns, stampedes, penetration, avalanches and eviction.", status: "done", md: "sd-caching" },
      { group: "3 · Distributed theory and reliability", title: "Ch 7 · CAP, PACELC and consistency models", desc: "Partitions, CP vs AP, the consistency spectrum and quorums.", status: "done", md: "sd-consistency" },
      { group: "3 · Distributed theory and reliability", title: "Ch 8 · Rate limiting and fault tolerance", desc: "Token and leaky buckets, sliding windows, timeouts, retries, breakers, bulkheads and load shedding.", status: "done", md: "sd-resilience" },
      { group: "3 · Distributed theory and reliability", title: "Ch 9 · IDs, locks, consensus and clocks", desc: "Snowflake and ULIDs, distributed locks and fencing, Raft and Paxos, Lamport and vector clocks.", status: "done", md: "sd-coordination" },
      { group: "4 · Advanced architectures", title: "Ch 10 · Blobs, search and data pipelines", desc: "Large uploads, inverted indexes, batch vs stream processing.", status: "done", md: "sd-data-pipelines" },
      { group: "4 · Advanced architectures", title: "Ch 11 · Multi-region and disaster recovery", desc: "RPO and RTO, active-passive vs active-active, conflict resolution and CRDTs.", status: "done", md: "sd-multi-region" },
      { group: "5 · Case studies", title: "Case 1 · URL shortener and rate limiter", desc: "Short links at 100M DAU, plus a distributed rate limiter.", status: "done", md: "sd-case-url-shortener" },
      { group: "5 · Case studies", title: "Case 2 · Flash-sale checkout", desc: "A global limited-edition drop without overselling or melting down.", status: "done", md: "sd-case-flash-sale" },
      { group: "5 · Case studies", title: "Case 3 · Notifications and news feed", desc: "Fan-out on write vs read, the celebrity problem and multi-channel delivery.", status: "done", md: "sd-case-news-feed" },
      { group: "5 · Case studies", title: "Case 4 · Chat and presence", desc: "Real-time messaging, delivery receipts, presence and group chats.", status: "done", md: "sd-case-chat" },
      { group: "5 · Case studies", title: "Case 5 · Video upload and streaming", desc: "Chunked uploads, transcoding pipelines, adaptive bitrate and CDN delivery.", status: "done", md: "sd-case-video" },
      { group: "5 · Case studies", title: "Case 6 · Proximity search", desc: "Nearby search with geohashes, quadtrees and geo-indexes.", status: "done", md: "sd-case-proximity" },
      { group: "6 · Interview bank", title: "The 45-minute interview framework", desc: "How to run a system design interview from requirements to deep dives.", status: "done", md: "sd-interview-framework" },
      { group: "6 · Interview bank", title: "Interview · Tier 1, core building blocks", desc: "18 questions with model answers and follow-ups.", status: "done", md: "sd-interview-tier1" },
      { group: "6 · Interview bank", title: "Interview · Tier 2, scaling and edge cases", desc: "22 questions with follow-ups.", status: "done", md: "sd-interview-tier2" },
      { group: "6 · Interview bank", title: "Interview · Tier 3, staff and principal", desc: "18 architecture and failure-scenario questions with follow-ups.", status: "done", md: "sd-interview-tier3" },
    ],
  },
  {
    id: "chronicles",
    icon: "megaphone",
    shelf: "foundations",
    level: "Intermediate to advanced",
    title: "The Scale Chronicles",
    blurb: "System design case studies told as stories: five companies grow from a 10-request-per-second MVP to millions of requests per second, with war rooms, red herrings, two-phase fixes and an interview guide in every chapter.",
    topics: [
      { group: "Start here", title: "Series map: five seasons, thirty chapters", desc: "The premise, the five companies and their casts, the six-rung scale ladder, how every chapter works, and where each idea appears.", status: "done", md: "sc-story" },
      { group: "Season 1 · Haat, flash-sale commerce", title: "Ch 1 · Two hundred pairs", desc: "Day 0 MVP: a lost update under READ COMMITTED and a payment call inside the transaction sell 263 pairs of 200. Little's law, conditional updates and reserve-then-pay.", status: "done", md: "sc-s1-c1" },
      { group: "Season 1 · Haat, flash-sale commerce", title: "Ch 2 · The replica remembers", desc: "First viral wave at about 4,000 RPS: replica lag sends shoppers to buy twice, a 41-query page, images from one disk. CDN, cache-aside, read-your-writes and queues.", status: "done", md: "sc-s1-c2" },
      { group: "Season 1 · Haat, flash-sale commerce", title: "Ch 3 · Midnight diyas", desc: "The Diwali sale at about 1M users: a cache stampede, connection-pool exhaustion and a hot inventory row. PgBouncer, coalescing, an atomic stock gate and new service boundaries.", status: "done", md: "sc-s1-c3" },
      { group: "Season 1 · Haat, flash-sale commerce", title: "Ch 4 · Twenty-seven times", desc: "Black Friday scale: a hot key slows one shard and three layers of retries multiply load 27 times. Retry budgets, sharding, Kafka with an outbox and a checkout saga.", status: "done", md: "sc-s1-c4" },
      { group: "Season 1 · Haat, flash-sale commerce", title: "Ch 5 · Two leaders, one warehouse", desc: "A global mega-sale at 100M+ users: split-brain in regional stock allocation. Escrow quotas, fencing tokens, cells, edge waiting rooms and a zero-downtime migration.", status: "done", md: "sc-s1-c5" },
      { group: "Season 1 · Haat, flash-sale commerce", title: "Ch 6 · The back door", desc: "Post-mortem and master blueprint: a game day finds a forgotten path that still writes stock, then the final architecture, principles and a 45-minute interview outline.", status: "done", md: "sc-s1-c6" },
      { group: "Season 2 · Chitra, video streaming", title: "Ch 1 · Fish curry in 4K", desc: "Day 0 MVP: ffmpeg inside the web worker and uploads to local disk; one 4 GB upload takes the site down. Direct-to-storage uploads, a job queue and HLS output.", status: "done", md: "sc-s2-c1" },
      { group: "Season 2 · Chitra, video streaming", title: "Ch 2 · The token that ate the cache", desc: "First viral wave: per-viewer tokens in the CDN cache key collapse the hit ratio and origin egress explodes. Cache keys, edge token checks, origin shield and segment TTLs.", status: "done", md: "sc-s2-c2" },
      { group: "Season 2 · Chitra, video streaming", title: "Ch 3 · Utsav, three times over", desc: "A creator festival: visibility timeouts shorter than transcodes triple fleet load, and a view counter becomes a hot row. Leases, DLQs, chunked parallel transcoding and sharded counters.", status: "done", md: "sc-s2-c3" },
      { group: "Season 2 · Chitra, video streaming", title: "Ch 4 · The partition that went viral", desc: "Hyper-growth: one mega-viral video makes one partition hot. Partition-key design, Kafka events, the recommendations pipeline and live chat over WebSockets.", status: "done", md: "sc-s2-c4" },
      { group: "Season 2 · Chitra, video streaming", title: "Ch 5 · Twenty-five million and one pause", desc: "The live final: a GC pause in the chat gateway triggers a reconnect storm. LL-HLS and CMAF, multi-CDN steering, ladder degradation, jittered reconnects and a live migration.", status: "done", md: "sc-s2-c5" },
      { group: "Season 2 · Chitra, video streaming", title: "Ch 6 · The path nobody owned", desc: "Post-mortem and master blueprint: the game day, the final video architecture, principles and a 45-minute interview outline.", status: "done", md: "sc-s2-c6" },
      { group: "Season 3 · Sangam, social network", title: "Ch 1 · The feed that read everything", desc: "Day 0 MVP: a feed join with the wrong index, OFFSET pagination and synchronous notifications. Composite indexes, building indexes concurrently and keyset pagination.", status: "done", md: "sc-s3-c1" },
      { group: "Season 3 · Sangam, social network", title: "Ch 2 · My post disappeared", desc: "First viral wave: replica lag makes posts vanish, so people post twice. Read-your-writes, a Redis timeline cache, fan-out on write and a CDN for images.", status: "done", md: "sc-s3-c2" },
      { group: "Season 3 · Sangam, social network", title: "Ch 3 · Five million doorbells", desc: "About 1M users: a celebrity fan-out exhausts the shared database pool. Bounded concurrency, hybrid push-pull feeds and graph, feed and notification services.", status: "done", md: "sc-s3-c3" },
      { group: "Season 3 · Sangam, social network", title: "Ch 4 · The block that didn't", desc: "Hyper-growth: an eventually consistent block list meets trust and safety. Strong versus eventual paths, graph sharding, stream-processed trending and hot counters.", status: "done", md: "sc-s3-c4" },
      { group: "Season 3 · Sangam, social network", title: "Ch 5 · Ninety million", desc: "Hyperscale: a 90-million-follower post on election night, a notification herd and cold caches. Paced push, pre-warming, edge caching, shedding and multi-region timelines.", status: "done", md: "sc-s3-c5" },
      { group: "Season 3 · Sangam, social network", title: "Ch 6 · The confluence", desc: "Post-mortem and master blueprint: the game day, the final social architecture, principles and a 45-minute interview outline.", status: "done", md: "sc-s3-c6" },
      { group: "Season 4 · Tvara Exchange, trading", title: "Ch 1 · The double fill", desc: "Day 0 MVP: two threads fill the same resting order. Price-time priority, a sequencer, a journal and a single-threaded deterministic matcher per shard.", status: "done", md: "sc-s4-c1" },
      { group: "Season 4 · Tvara Exchange, trading", title: "Ch 2 · The slow reader", desc: "First viral wave: REST polling melts the API, then one slow WebSocket client exhausts the gateway's memory. Bounded queues, conflation, snapshot plus delta and gap recovery.", status: "done", md: "sc-s4-c2" },
      { group: "Season 4 · Tvara Exchange, trading", title: "Ch 3 · Stop the world", desc: "A meme-stock frenzy: GC pauses spike p99 and pre-trade risk contends on account rows. Ring buffers, garbage-free code, low-pause GC and in-memory risk.", status: "done", md: "sc-s4-c3" },
      { group: "Season 4 · Tvara Exchange, trading", title: "Ch 4 · The hot core", desc: "Hyper-growth and 24/7 crypto: one meme coin pins one core, and cancels race fills. Cost-aware shard placement, sequence semantics, post-trade events, halts and kill switches.", status: "done", md: "sc-s4-c4" },
      { group: "Season 4 · Tvara Exchange, trading", title: "Ch 5 · Two kings", desc: "Hyperscale: a failover leaves two matchers live for about two seconds. Replicated logs, terms and fencing, market-data fan-out and an engine upgrade by replay.", status: "done", md: "sc-s4-c5" },
      { group: "Season 4 · Tvara Exchange, trading", title: "Ch 6 · The replay", desc: "Post-mortem and master blueprint: the game day, the final exchange architecture, principles and a 45-minute interview outline.", status: "done", md: "sc-s4-c6" },
      { group: "Season 5 · Kosh, banking ledger", title: "Ch 1 · Money from nowhere", desc: "Day 0 MVP: two updates with no transaction and a retry with no idempotency key. An immutable double-entry journal, idempotency keys and derived balances.", status: "done", md: "sc-s5-c1" },
      { group: "Season 5 · Kosh, banking ledger", title: "Ch 2 · The replica said yes", desc: "First viral wave: balance checks on a lagging replica allow overdrafts. Authoritative checks on the primary, replicas for statements and async notifications.", status: "done", md: "sc-s5-c2" },
      { group: "Season 5 · Kosh, banking ledger", title: "Ch 3 · Payday gridlock", desc: "Salary day at about 1M users: hot house accounts lock up the ledger and exhaust the pool. Sub-accounts, batching, append-only rollups and new service boundaries.", status: "done", md: "sc-s5-c3" },
      { group: "Season 5 · Kosh, banking ledger", title: "Ch 4 · Two wallets, one limit", desc: "Hyper-growth: write skew on a shared overdraft limit, and a partner retry that pays out twice. SERIALIZABLE, conflict rows, idempotent saga steps and reconciliation.", status: "done", md: "sc-s5-c4" },
      { group: "Season 5 · Kosh, banking ledger", title: "Ch 5 · Three seconds of money", desc: "Hyperscale: an asynchronous failover loses committed transfers. Consensus replication for RPO 0, card stand-in processing, shedding and a shadow-ledger migration.", status: "done", md: "sc-s5-c5" },
      { group: "Season 5 · Kosh, banking ledger", title: "Ch 6 · The books close", desc: "Series finale: the regulator-observed game day, the final ledger architecture, principles and a 45-minute interview outline.", status: "done", md: "sc-s5-c6" },
    ],
  },
  {
    id: "services",
    icon: "layers",
    shelf: "foundations",
    level: "Beginner to advanced",
    title: "Services",
    blurb: "Service-based architecture on Azure, told as one startup's journey from a monolith to microservices at 10 million users.",
    topics: [
      { group: "Start here", title: "The SwiftBite story", desc: "The premise, the cast, the growth timeline and the map of every chapter.", status: "done", md: "services-story" },
      { group: "1 · From monolith to services", title: "Ch 1 · The humble monolith", desc: "The MVP on App Service and Azure SQL, why a monolith is smart, and when it turns into a big ball of mud.", status: "done", md: "services-monolith" },
      { group: "1 · From monolith to services", title: "Ch 2 · Breaking the monolith", desc: "Modular monolith, SOA and microservices; DDD, bounded contexts and the Strangler Fig.", status: "done", md: "services-breaking-monolith" },
      { group: "1 · From monolith to services", title: "Ch 3 · Who owns the data?", desc: "Database per service, CQRS, read models, caching and polyglot persistence.", status: "done", md: "services-data" },
      { group: "2 · Making distributed work", title: "Ch 4 · Observability and correlation IDs", desc: "Distributed tracing with OpenTelemetry, Application Insights and Log Analytics.", status: "done", md: "services-observability" },
      { group: "2 · Making distributed work", title: "Ch 5 · Idempotency, retries and sagas", desc: "Surviving network failures: idempotency keys, Polly, circuit breakers, DLQs, sagas and the outbox.", status: "done", md: "services-resilience" },
      { group: "2 · Making distributed work", title: "Ch 6 · Messaging and events", desc: "Sync vs async, pub/sub, Service Bus vs Event Grid vs Event Hubs, and event design.", status: "done", md: "services-messaging" },
      { group: "2 · Making distributed work", title: "Ch 7 · Gateways, APIs and discovery", desc: "API gateway, BFF, rate limiting, auth, versioning and service discovery with APIM and Front Door.", status: "done", md: "services-gateways" },
      { group: "3 · Running on Azure", title: "Ch 8 · Where do services live?", desc: "App Service vs Functions vs Container Apps vs AKS: why, when and trade-offs.", status: "done", md: "services-compute" },
      { group: "3 · Running on Azure", title: "Ch 9 · Zero-downtime deployments", desc: "Recreate, rolling, blue-green, canary, feature flags, IaC and CI/CD with real rollbacks.", status: "done", md: "services-deployments" },
      { group: "3 · Running on Azure", title: "Ch 10 · Security, secrets and governance", desc: "Managed identities, Key Vault, private networking, zero trust and Azure Policy.", status: "done", md: "services-security" },
      { group: "3 · Running on Azure", title: "Ch 11 · Scale, reliability and cost", desc: "Autoscaling, caching, multi-region, SLOs, chaos testing and FinOps at 10 million users.", status: "done", md: "services-scale" },
      { group: "4 · Interview bank", title: "Interview · Junior and mid-level", desc: "Fundamentals questions with model answers and follow-ups.", status: "done", md: "services-interview-junior" },
      { group: "4 · Interview bank", title: "Interview · Senior", desc: "Design and trade-off questions with follow-ups.", status: "done", md: "services-interview-senior" },
      { group: "4 · Interview bank", title: "Interview · Principal and architect", desc: "Strategy, scenario and system-design questions with follow-ups.", status: "done", md: "services-interview-principal" },
    ],
  },
  {
    id: "patterns",
    icon: "landmark",
    shelf: "foundations",
    level: "Intermediate",
    title: "Design Patterns",
    blurb: "Architectural and distributed design patterns with strict boundaries, told as NexusCommerce grows from one process to many regions on Azure.",
    topics: [
      { group: "Start here", title: "The NexusCommerce story and cross-link map", desc: "The premise, the cast, the crisis map and every link into your other tracks.", status: "done", md: "dp-story" },
      { group: "Start here", title: "Pattern boundaries cheat sheet", desc: "Every pattern on one page: when to use it, when not to, and where it breaks.", status: "done", md: "dp-cheatsheet" },
      { group: "1 · Structuring the inside", title: "Ch 1 · Layered vs hexagonal vs clean", desc: "Keeping databases and SDKs out of business rules, and when simple CRUD wins.", status: "done", md: "dp-layered-hexagonal-clean" },
      { group: "1 · Structuring the inside", title: "Ch 2 · Modular monolith and DDD", desc: "Bounded contexts, aggregates, domain events, repositories and strict module boundaries.", status: "done", md: "dp-modular-monolith-ddd" },
      { group: "2 · Distributed data and transactions", title: "Ch 3 · Saga: choreography vs orchestration", desc: "Compensations, pivot transactions, semantic locks and Durable Functions.", status: "done", md: "dp-saga" },
      { group: "2 · Distributed data and transactions", title: "Ch 4 · CQRS and event sourcing", desc: "Read and write models, materialized views, event stores, snapshots and when not to.", status: "done", md: "dp-cqrs-event-sourcing" },
      { group: "2 · Distributed data and transactions", title: "Ch 5 · Sharding, index table and static content", desc: "Partition boundaries, lookup tables for other queries, and Blob plus Front Door.", status: "done", md: "dp-sharding-index-static" },
      { group: "3 · Integration and the edge", title: "Ch 6 · Strangler fig, branch by abstraction and ACL", desc: "Retiring legacy without a big-bang rewrite, behind a translation layer.", status: "done", md: "dp-strangler-acl" },
      { group: "3 · Integration and the edge", title: "Ch 7 · API gateway, BFF, aggregation and offloading", desc: "Fixing chatty clients and offloading auth, TLS and rate limits to API Management.", status: "done", md: "dp-gateway-bff" },
      { group: "3 · Integration and the edge", title: "Ch 8 · Sidecar, ambassador and consolidation", desc: "Cross-cutting concerns with Dapr on Container Apps, and packing compute wisely.", status: "done", md: "dp-sidecar-ambassador" },
      { group: "4 · Resilience and cloud-native", title: "Ch 9 · Circuit breaker, bulkhead, timeout and retry", desc: "Stopping cascading failures with Polly and .NET resilience pipelines.", status: "done", md: "dp-resilience" },
      { group: "4 · Resilience and cloud-native", title: "Ch 10 · Claim check, async request-reply and valet key", desc: "Large payloads, long-running jobs and direct uploads with SAS tokens.", status: "done", md: "dp-claim-check-async" },
      { group: "4 · Resilience and cloud-native", title: "Ch 11 · Geode, deployment stamps and active-active", desc: "Scale units, noisy neighbours and multi-region with Front Door and Cosmos DB.", status: "done", md: "dp-geode-stamps" },
      { group: "4 · Resilience and cloud-native", title: "Ch 12 · Gatekeeper, federated identity and health", desc: "Edge protection, partner sign-in, health endpoints, external config and quarantine.", status: "done", md: "dp-ops-security" },
      { group: "5 · Synthesis and interviews", title: "Ch 13 · The pattern selection matrix", desc: "Problem to pattern to cost to boundary to Azure service, plus the anti-pattern guide.", status: "done", md: "dp-selection-matrix" },
      { group: "5 · Synthesis and interviews", title: "Interview · Junior and mid-level", desc: "Foundation questions with model answers and follow-ups.", status: "done", md: "dp-interview-junior" },
      { group: "5 · Synthesis and interviews", title: "Interview · Senior", desc: "Boundary and trade-off questions with follow-ups.", status: "done", md: "dp-interview-senior" },
      { group: "5 · Synthesis and interviews", title: "Interview · Principal and architect", desc: "Composition, failure and architecture-review questions with follow-ups.", status: "done", md: "dp-interview-principal" },
    ],
  },
  {
    id: "messaging",
    icon: "mail",
    shelf: "foundations",
    level: "Intermediate",
    title: "Messaging",
    blurb: "Service Bus, Kafka, Event Hubs, RabbitMQ and Dapr, told as one retailer's journey to 100,000 events a second.",
    topics: [
      { group: "Start here", title: "The QuickCart story", desc: "The premise, the cast, the crises, the map and a hands-on lab setup.", status: "done", md: "messaging-story" },
      { group: "1 · Foundations", title: "Ch 1 · Why messaging?", desc: "From synchronous chaos to asynchronous decoupling: queues, topics and streams.", status: "done", md: "messaging-why" },
      { group: "1 · Foundations", title: "Ch 2 · Delivery, ordering and idempotency", desc: "At-most-once, at-least-once, the exactly-once myth, partition keys and correlation IDs.", status: "done", md: "messaging-delivery" },
      { group: "1 · Foundations", title: "Ch 3 · The dual-write trap and the outbox", desc: "Why 2PC fails, the transactional outbox, inbox and change data capture.", status: "done", md: "messaging-outbox" },
      { group: "2 · The brokers", title: "Ch 4 · Azure Service Bus", desc: "Queues, topics, filters, PeekLock, lock renewal, sessions, scheduling, TTL and geo-DR.", status: "done", md: "messaging-service-bus" },
      { group: "2 · The brokers", title: "Ch 5 · Kafka and Azure Event Hubs", desc: "Logs, partitions, consumer groups, offsets, rebalancing, retention and replay.", status: "done", md: "messaging-kafka" },
      { group: "2 · The brokers", title: "Ch 6 · RabbitMQ", desc: "Exchanges, bindings, quorum queues, prefetch and TTL retry loops.", status: "done", md: "messaging-rabbitmq" },
      { group: "2 · The brokers", title: "Ch 7 · Choosing a broker", desc: "Side by side, by workload, one problem three ways, hybrids and the cost truth.", status: "done", md: "messaging-choosing" },
      { group: "3 · Failure, scale and operations", title: "Ch 8 · Poison messages, DLQs and sagas", desc: "Backoff, circuit breakers, DLQ triage and replay, choreography vs orchestration.", status: "done", md: "messaging-failures" },
      { group: "3 · Failure, scale and operations", title: "Ch 9 · Dapr, KEDA and cloud-native consumers", desc: "Broker abstraction and its costs, scaling consumers from 0 to 1,000 on ACA and AKS.", status: "done", md: "messaging-dapr-keda" },
      { group: "3 · Failure, scale and operations", title: "Ch 10 · Schemas, testing and migration", desc: "Evolving messages without breaking consumers, testing, and moving between brokers.", status: "done", md: "messaging-schemas" },
      { group: "3 · Failure, scale and operations", title: "Ch 11 · Operations and 3 AM war stories", desc: "Consumer lag, DLQ alerts, runbooks, geo-DR and thirty real incident patterns.", status: "done", md: "messaging-operations" },
      { group: "4 · Interview bank", title: "Interview · Foundational", desc: "18 fundamentals questions with model answers and follow-ups.", status: "done", md: "messaging-interview-foundational" },
      { group: "4 · Interview bank", title: "Interview · Intermediate and production", desc: "22 production questions with follow-ups.", status: "done", md: "messaging-interview-production" },
      { group: "4 · Interview bank", title: "Interview · Principal and system design", desc: "18 principal questions and design scenarios with follow-ups.", status: "done", md: "messaging-interview-principal" },
    ],
  },
  {
    id: "azservices",
    icon: "grid",
    shelf: "azure",
    level: "Intermediate",
    title: "Azure Services Field Guide",
    blurb: "Every major Azure service: what it solves, when to pick it, and the production configuration people get wrong.",
    topics: [
      { group: "Start here", title: "The HorizonCloud story and Azure service map", desc: "The premise, cast, master quick-lookup matrix and links to every deep-dive track.", status: "done", md: "azs-story" },
      { group: "Start here", title: "Which Azure service should I pick?", desc: "45+ scenarios with the best service, the runner-up and why, plus decision flowcharts.", status: "done", md: "azs-chooser" },
      { group: "1 · Compute and networking", title: "Ch 1 · Azure compute", desc: "VMs and scale sets, App Service, Functions, Container Apps, AKS, ACI and ACR.", status: "done", md: "azs-compute" },
      { group: "1 · Compute and networking", title: "Ch 2 · Networking and connectivity", desc: "VNets, NSGs, NAT Gateway, Bastion, load balancers, Front Door, Firewall, Private Link, DNS, VPN and ExpressRoute.", status: "done", md: "azs-networking" },
      { group: "2 · Storage and data", title: "Ch 3 · Storage accounts and disks", desc: "Blob, Files, Queue and Table storage, and managed disks.", status: "done", md: "azs-storage" },
      { group: "2 · Storage and data", title: "Ch 4 · Databases and caching", desc: "Azure SQL, Managed Instance, PostgreSQL, MySQL, Cosmos DB and Azure Managed Redis.", status: "done", md: "azs-databases" },
      { group: "3 · Integration and security", title: "Ch 5 · Messaging, events, APIs and workflows", desc: "Service Bus, Event Grid, Event Hubs, API Management, Logic Apps and Data Factory.", status: "done", md: "azs-integration" },
      { group: "3 · Integration and security", title: "Ch 6 · Identity, secrets and governance", desc: "Entra ID and External ID, managed identities, Key Vault, Defender for Cloud, Policy and Purview.", status: "done", md: "azs-security" },
      { group: "4 · Operations and AI", title: "Ch 7 · Observability and DevOps services", desc: "Azure Monitor, Application Insights, Grafana, Chaos Studio, App Configuration and CI/CD.", status: "done", md: "azs-observability-devops" },
      { group: "4 · Operations and AI", title: "Ch 8 · AI and data analytics services", desc: "Microsoft Foundry, Azure OpenAI, AI Search, Content Safety, document AI, Fabric and Databricks.", status: "done", md: "azs-ai-data" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, core services and configuration", desc: "Core questions with follow-ups.", status: "done", md: "azs-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, comparisons and trade-offs", desc: "Networking, storage and messaging questions with follow-ups.", status: "done", md: "azs-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, multi-service production scenarios", desc: "Principal architect scenarios with follow-ups.", status: "done", md: "azs-interview-tier3" },
    ],
  },
  {
    id: "dotnet",
    icon: "code",
    shelf: "azure",
    level: "Intermediate",
    title: ".NET & Azure",
    blurb: "Modern C# and .NET 10 for services on Azure: async, ASP.NET Core, EF Core, resilience, passwordless identity, Native AOT, Aspire, Azure DevOps and testing, told as ParcelPath gets ready for peak season.",
    topics: [
      { group: "Start here", title: "The ParcelPath story and cross-link map", desc: "Peak season in two weeks, the week-one incidents, the cast and the reading paths.", status: "done", md: "net-story" },
      { group: "Start here", title: "Cheat sheet and .NET on Azure decision matrix", desc: "Support dates, DI lifetimes, query shapes, resilience defaults, hosting and diagnostics on one page.", status: "done", md: "net-cheatsheet" },
      { group: "1 · Modern .NET", title: "Ch 1 · What's new in .NET 10 and C# 14", desc: "Eleven services out of support: the LTS calendar, what C# 14 and .NET 10 give you and how to upgrade 40 services.", status: "done", md: "net-modern-dotnet" },
      { group: "1 · Modern .NET", title: "Ch 2 · Async, threads and memory", desc: "Sync-over-async starves the thread pool at peak: Task, ValueTask, cancellation, Span, pooling and GC in containers.", status: "done", md: "net-async-memory" },
      { group: "2 · Building APIs", title: "Ch 3 · ASP.NET Core minimal APIs, middleware and DI", desc: "A captured DbContext leaks data between requests: pipeline order, DI lifetimes, options, problem details and rate limits.", status: "done", md: "net-aspnetcore" },
      { group: "2 · Building APIs", title: "Ch 4 · EF Core 10 data access and performance", desc: "120 queries per page: N+1, cartesian explosions, split and compiled queries, bulk updates and migrations.", status: "done", md: "net-efcore" },
      { group: "2 · Building APIs", title: "Ch 5 · HttpClient, resilience and caching", desc: "A retry storm and socket exhaustion: IHttpClientFactory, the standard resilience handler, HybridCache and output caching.", status: "done", md: "net-http-resilience" },
      { group: "3 · .NET on Azure", title: "Ch 6 · The Azure SDK, passwordless identity and configuration", desc: "The wrong credential and a 40-second start: Azure SDK clients, credential chains, Key Vault and App Configuration.", status: "done", md: "net-azure-sdk-identity" },
      { group: "3 · .NET on Azure", title: "Ch 7 · Containers, Native AOT and where .NET runs", desc: "900 MB images and slow scale-out: chiseled images, trimming, Native AOT and choosing App Service, Container Apps, Functions or AKS.", status: "done", md: "net-hosting-aot" },
      { group: "3 · .NET on Azure", title: "Ch 8 · Aspire for local development and deployment", desc: "Three days to run the system locally: the app host, service defaults, integrations, the dashboard and azd.", status: "done", md: "net-aspire" },
      { group: "4 · Shipping safely", title: "Ch 9 · Azure DevOps multi-stage YAML pipelines", desc: "A hotfix skipped approval: multi-stage YAML, templates, environments, checks, workload identity federation and Managed DevOps Pools.", status: "done", md: "net-azure-devops" },
      { group: "4 · Shipping safely", title: "Ch 10 · Testing and quality gates for .NET services", desc: "2,000 mocked tests missed a real bug: WebApplicationFactory, Testcontainers, contract tests, flaky tests and gates.", status: "done", md: "net-testing" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, C#, async, ASP.NET Core and EF Core basics", desc: "Q1–Q18 with short and full answers, red flags and follow-ups.", status: "done", md: "net-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, performance, resilience, identity and pipelines", desc: "Q19–Q38: thread pools, query performance, retry storms, credentials, AOT and pipelines.", status: "done", md: "net-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, principal scenarios on .NET at scale", desc: "Q39–Q56: upgrades across 40 services, golden paths, tenancy, supply chain and peak readiness.", status: "done", md: "net-interview-tier3" },
    ],
  },
  {
    id: "azinfra",
    icon: "cloud",
    shelf: "azure",
    level: "Advanced",
    title: "Azure Infrastructure",
    blurb: "Landing zones, networking, private DNS, IaC, BCDR and cost: the Azure platform every workload stands on, and AZ-305 prep.",
    topics: [
      { group: "Start here", title: "The AetherCorp story and cross-link map", desc: "From a Wild West subscription to an enterprise landing zone, and links into every workload track.", status: "done", md: "az-story" },
      { group: "Start here", title: "AZ-305 decision cheat sheet", desc: "If the requirement says X, choose Y, and why Z fails, across every domain.", status: "done", md: "az-cheatsheet" },
      { group: "1 · Governance and landing zones", title: "Ch 1 · Hierarchy, management groups and landing zones", desc: "Scopes, inheritance, the ALZ reference architecture and subscription vending.", status: "done", md: "az-hierarchy-alz" },
      { group: "1 · Governance and landing zones", title: "Ch 2 · Azure Policy, RBAC and deployment stacks", desc: "Policy effects and remediation, locks, and life after Blueprints.", status: "done", md: "az-governance-policy" },
      { group: "2 · Networking", title: "Ch 3 · Hub-and-spoke, Virtual WAN and hybrid", desc: "CIDR planning, non-transitive peering, firewalls, VPN and ExpressRoute.", status: "done", md: "az-hub-spoke" },
      { group: "2 · Networking", title: "Ch 4 · Private endpoints and the DNS trap", desc: "Private DNS zones, DNS Private Resolver and hybrid name resolution.", status: "done", md: "az-private-endpoints-dns" },
      { group: "2 · Networking", title: "Ch 5 · Global and regional load balancing", desc: "Front Door vs Traffic Manager vs Application Gateway vs Load Balancer.", status: "done", md: "az-load-balancing" },
      { group: "3 · Infrastructure as code", title: "Ch 6 · Bicep vs Terraform", desc: "State, modules, Azure Verified Modules and OIDC pipelines.", status: "done", md: "az-iac" },
      { group: "4 · Resilience, cost and operations", title: "Ch 7 · Zones, BCDR and composite SLAs", desc: "RPO and RTO, Backup vs Site Recovery and storage redundancy.", status: "done", md: "az-bcdr" },
      { group: "4 · Resilience, cost and operations", title: "Ch 8 · Cost optimisation architecture", desc: "Data transfer, NAT, logs, orphans, reservations and savings plans.", status: "done", md: "az-cost" },
      { group: "4 · Resilience, cost and operations", title: "Ch 9 · Operations baseline and Azure Arc", desc: "Monitoring baseline, patching, backup governance and hybrid.", status: "done", md: "az-ops-hybrid" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, foundations", desc: "Hierarchy, networking, storage and IaC basics with follow-ups.", status: "done", md: "az-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, private endpoints, policy and SLAs", desc: "Design trade-off questions with follow-ups.", status: "done", md: "az-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, AZ-305 architect scenarios", desc: "Enterprise landing zone, hybrid and BCDR scenarios.", status: "done", md: "az-interview-tier3" },
    ],
  },
  {
    id: "security",
    icon: "lock",
    shelf: "azure",
    level: "Intermediate",
    title: "Security and Identity",
    blurb: "OAuth and OIDC, Entra, managed identity, Zero Trust, threat modelling and OWASP: the single source of truth for security on this site.",
    topics: [
      { group: "Start here", title: "The VaultPay story and cross-link map", desc: "A fintech's road to SOC 2 and PCI after a leaked secret and a BOLA leak.", status: "done", md: "sec-story" },
      { group: "Start here", title: "Cheat sheet and OAuth flow decision matrix", desc: "Which flow when, token rules, STRIDE template and OWASP lists on one page.", status: "done", md: "sec-cheatsheet" },
      { group: "1 · Identity, OAuth and OIDC", title: "Ch 1 · Tokens under the hood", desc: "JWT anatomy, signing, JWKS, validation and the revocation problem.", status: "done", md: "sec-tokens" },
      { group: "1 · Identity, OAuth and OIDC", title: "Ch 2 · OAuth 2.0 and OIDC flows", desc: "Code + PKCE, the BFF pattern, client credentials, OBO and device code.", status: "done", md: "sec-oauth-flows" },
      { group: "1 · Identity, OAuth and OIDC", title: "Ch 3 · Entra ID, External ID and authorisation", desc: "Tenants, multi-tenant SaaS, app roles, Conditional Access, RBAC vs ABAC vs ReBAC.", status: "done", md: "sec-entra-authz" },
      { group: "2 · Zero-password cloud and Zero Trust", title: "Ch 4 · Managed identities and Key Vault", desc: "Eliminating secrets, workload identity federation and rotation.", status: "done", md: "sec-managed-identity" },
      { group: "2 · Zero-password cloud and Zero Trust", title: "Ch 5 · Zero Trust architecture", desc: "Private endpoints, WAF, APIM validation, mTLS and segmentation.", status: "done", md: "sec-zero-trust" },
      { group: "3 · Threat modelling and OWASP", title: "Ch 6 · Threat modelling with STRIDE", desc: "Running a 60-minute session, with a complete filled-out model.", status: "done", md: "sec-threat-modeling" },
      { group: "3 · Threat modelling and OWASP", title: "Ch 7 · OWASP Top 10 for web and APIs", desc: "BOLA, injection, XSS, CSRF, CORS, SSRF and crypto failures, with fixes.", status: "done", md: "sec-owasp-web-api" },
      { group: "3 · Threat modelling and OWASP", title: "Ch 8 · OWASP Top 10 for LLMs", desc: "Prompt injection, excessive agency and an AI defence map.", status: "done", md: "sec-owasp-llm" },
      { group: "3 · Threat modelling and OWASP", title: "Ch 9 · Secure SDLC and incident response", desc: "SBOM, signing, secret scanning, supply chain and breach response.", status: "done", md: "sec-devsecops" },
      { group: "4 · Interview bank", title: "Interview · Tier 1, OAuth, JWTs and OWASP basics", desc: "Foundation questions with follow-ups.", status: "done", md: "sec-interview-tier1" },
      { group: "4 · Interview bank", title: "Interview · Tier 2, PKCE, BFF, Entra and SSRF", desc: "Applied questions with CISO follow-ups.", status: "done", md: "sec-interview-tier2" },
      { group: "4 · Interview bank", title: "Interview · Tier 3, principal scenarios", desc: "Architecture and breach scenarios with follow-ups.", status: "done", md: "sec-interview-tier3" },
    ],
  },
  {
    id: "casefiles",
    icon: "search",
    shelf: "azure",
    level: "Beginner to advanced",
    title: "The Security Case Files",
    blurb: "Security as detective stories: twelve cases about stolen logins, leaked keys, false invoices and locked files. Find what everybody trusted and nobody checked, then practise on 24 real-feeling situations.",
    topics: [
      { group: "Start here", title: "The map: twelve cases, one question", desc: "One small security practice above a locksmith's shop, twelve cases to solve, and the question that opens all of them.", status: "done", md: "lock-story" },
      { group: "1 · Getting in", title: "Case 1 · The login from two cities", desc: "Strong password, code on the phone, and 22 refunds still go to strangers. Second steps, passkeys, stolen sessions and the help desk.", status: "done", md: "lock-c01" },
      { group: "1 · Getting in", title: "Case 2 · The key nobody took back", desc: "A cloud bill triples in one weekend. Leaked keys, how to change them without a break, vaults, and work without stored secrets.", status: "done", md: "lock-c02" },
      { group: "1 · Getting in", title: "Case 3 · The invoice with the right logo", desc: "Three correct-looking payments go to the wrong bank. Mail checks and their limits, copied voices, and the first hour with the bank.", status: "done", md: "lock-c03" },
      { group: "2 · Inside the application", title: "Case 4 · The neighbour's report", desc: "A patient opens the link of their report and sees somebody else's. Who may see what, where to check it, and tests with two users.", status: "done", md: "lock-c04" },
      { group: "2 · Inside the application", title: "Case 5 · The search box that took orders", desc: "Books for 1 rupee and strange pop-ups. The whole injection family: SQL, web pages, server requests and AI prompts, with the fixes.", status: "done", md: "lock-c05" },
      { group: "2 · Inside the application", title: "Case 6 · The ticket anybody could print", desc: "212 people hold a good-looking ticket for a seat that's taken. Encoding, encryption, hashing and signing, at last told apart.", status: "done", md: "lock-c06" },
      { group: "3 · Cloud, code and people", title: "Case 7 · The package with the friendly name", desc: "One hour after a normal update, a stranger has the deploy key. Dependencies, build machines, pinned actions, SBOM and SLSA.", status: "done", md: "lock-c07" },
      { group: "3 · Cloud, code and people", title: "Case 8 · The cupboard on the pavement", desc: "A parent finds 61,000 school applications with a search engine. Sharing links, cloud settings, a map of your data, and deleting on time.", status: "done", md: "lock-c08" },
      { group: "3 · Cloud, code and people", title: "Case 9 · The colleague who left in March", desc: "In August, their account changes the stock at night. Accounts from first to last day, service accounts, admin rights for an hour, and fairness.", status: "done", md: "lock-c09" },
      { group: "4 · Noticing and recovering", title: "Case 10 · The alarm that rang four thousand times", desc: "The alarm worked, and somebody closed it after 11 seconds. Good logs, fewer and better alarms, and the maths behind false ones.", status: "done", md: "lock-c10" },
      { group: "4 · Noticing and recovering", title: "Case 11 · The morning every file had the same ending", desc: "Three weeks before school starts, nothing opens. The first hour of ransomware, backups that survive, and the order of coming back.", status: "done", md: "lock-c11" },
      { group: "4 · Noticing and recovering", title: "Case 12 · The man with four glasses of tea", desc: "34 weak points and time for 6. Threat modelling, ranking risks, a first 90-day plan, and a surprise at the practice's own door.", status: "done", md: "lock-c12" },
      { group: "5 · Practise", title: "The trick cards", desc: "24 common tricks, one card each: the first sign, how to stop it, notice it and limit the damage, and the cheapest first step.", status: "done", md: "lock-cards" },
      { group: "5 · Practise", title: "Scenario bank · What would you do?", desc: "24 situations: first hours, design choices, hard requests at work, money and people. Choose first, then open our answer.", status: "done", md: "lock-scenarios" },
    ],
  },
  {
    id: "kubernetes",
    icon: "server",
    shelf: "azure",
    level: "Intermediate",
    title: "Kubernetes and AKS",
    blurb: "Container internals, AKS networking, Gateway API, security, autoscaling, GitOps and AKS vs Container Apps.",
    topics: [
      { group: "Start here", title: "The CloudCart story and cross-link map", desc: "The premise, cast, crisis map and links to sibling tracks.", status: "done", md: "k8s-story" },
      { group: "Start here", title: "AKS and kubectl cheat sheet", desc: "Commands, pod status decoder, probes, CNI, ingress and autoscaler choosers.", status: "done", md: "k8s-cheatsheet" },
      { group: "1 · Containers and cluster architecture", title: "Ch 1 · What a container really is", desc: "Namespaces, cgroups, OverlayFS, chiseled images and ACR.", status: "done", md: "k8s-containers" },
      { group: "1 · Containers and cluster architecture", title: "Ch 2 · Control plane vs worker nodes", desc: "API server, etcd, scheduler, kubelet, node pools, taints and tiers.", status: "done", md: "k8s-control-plane" },
      { group: "1 · Containers and cluster architecture", title: "Ch 3 · Pod lifecycle mastery", desc: "Probes, graceful termination, PDBs, requests, limits and OOMKilled.", status: "done", md: "k8s-pod-lifecycle" },
      { group: "2 · Networking and ingress", title: "Ch 4 · Networking and Azure CNI", desc: "Services, CoreDNS, kubenet, CNI, Overlay and Cilium.", status: "done", md: "k8s-networking" },
      { group: "2 · Networking and ingress", title: "Ch 5 · Ingress, Gateway API and TLS", desc: "Leaving NGINX for Gateway API, AGC and cert-manager.", status: "done", md: "k8s-ingress-gateway" },
      { group: "3 · Config, state and security", title: "Ch 6 · ConfigMaps, Secrets and Key Vault", desc: "Why Secrets aren't encrypted, CSI driver and rotation.", status: "done", md: "k8s-secrets-config" },
      { group: "3 · Config, state and security", title: "Ch 7 · StatefulSets and storage", desc: "PVs, PVCs, StorageClasses, Azure Disks and Azure Files.", status: "done", md: "k8s-stateful-storage" },
      { group: "3 · Config, state and security", title: "Ch 8 · Zero Trust AKS security", desc: "Entra and RBAC, Workload ID, network policies and PSA.", status: "done", md: "k8s-security" },
      { group: "4 · Scaling, delivery and platform choice", title: "Ch 9 · Autoscaling pods, nodes and events", desc: "HPA, VPA, KEDA, cluster autoscaler and NAP.", status: "done", md: "k8s-autoscaling" },
      { group: "4 · Scaling, delivery and platform choice", title: "Ch 10 · GitOps with Flux and Argo CD", desc: "Pull-based delivery, Kustomize, Helm and canaries.", status: "done", md: "k8s-gitops" },
      { group: "4 · Scaling, delivery and platform choice", title: "Ch 11 · AKS vs Azure Container Apps", desc: "Twelve dimensions and a decision playbook.", status: "done", md: "k8s-aks-vs-aca" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, containers, pods and probes", desc: "Core Kubernetes questions with follow-ups.", status: "done", md: "k8s-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, CNI, Gateway API, KEDA and GitOps", desc: "Platform engineering questions with follow-ups.", status: "done", md: "k8s-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, forensics, upgrades and AKS vs ACA", desc: "Principal and architect scenarios with follow-ups.", status: "done", md: "k8s-interview-tier3" },
    ],
  },
  {
    id: "databases",
    icon: "database",
    shelf: "data",
    level: "Advanced",
    title: "Databases in Depth",
    blurb: "Storage engines, execution plans, PostgreSQL, Cosmos DB and zero-downtime migrations on Azure.",
    topics: [
      { group: "Start here", title: "The ShopScale story and cross-link map", desc: "The premise, cast, crisis map and links to sibling tracks.", status: "done", md: "db-story" },
      { group: "Start here", title: "Database internals and latency cheat sheet", desc: "Index, join, isolation, vacuum, partition key and consistency choosers.", status: "done", md: "db-cheatsheet" },
      { group: "1 · SQL Server and Azure SQL internals", title: "Ch 1 · How databases store data on disk and in memory", desc: "Pages, B+ trees, buffer pool, WAL and the Azure SQL deployment models.", status: "done", md: "db-storage-internals" },
      { group: "1 · SQL Server and Azure SQL internals", title: "Ch 2 · Indexing mastery", desc: "Clustered, non-clustered, covering, filtered and columnstore indexes.", status: "done", md: "db-indexing" },
      { group: "1 · SQL Server and Azure SQL internals", title: "Ch 3 · Reading execution plans", desc: "Seeks, scans, joins, parameter sniffing, PSP and Query Store.", status: "done", md: "db-execution-plans" },
      { group: "1 · SQL Server and Azure SQL internals", title: "Ch 4 · Concurrency, locking and deadlocks", desc: "Isolation levels, RCSI, optimized locking and deadlock graphs.", status: "done", md: "db-concurrency" },
      { group: "2 · PostgreSQL", title: "Ch 5 · PostgreSQL MVCC and vacuuming", desc: "Tuple versions, bloat, autovacuum and wraparound.", status: "done", md: "db-postgres-mvcc" },
      { group: "2 · PostgreSQL", title: "Ch 6 · PostgreSQL indexes, partitioning and pooling", desc: "GIN, GiST, BRIN, partitioning and PgBouncer on flexible server.", status: "done", md: "db-postgres-scale" },
      { group: "3 · Cosmos DB and NoSQL", title: "Ch 7 · Cosmos DB partitioning and RU economics", desc: "Partition keys, hot partitions, fan-out and the RU bill.", status: "done", md: "db-cosmos-partitioning" },
      { group: "3 · Cosmos DB and NoSQL", title: "Ch 8 · Cosmos DB modelling and consistency", desc: "Embedding, single-container models, change feed and five consistency levels.", status: "done", md: "db-cosmos-modeling" },
      { group: "4 · Zero-downtime migrations", title: "Ch 9 · Zero-downtime schema changes", desc: "Expand, dual-write, backfill and contract on billion-row tables.", status: "done", md: "db-schema-migrations" },
      { group: "4 · Zero-downtime migrations", title: "Ch 10 · Cross-engine and cloud migrations", desc: "To Hyperscale and to PostgreSQL with CDC, validation and rollback.", status: "done", md: "db-cloud-migrations" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, indexing, plans and isolation", desc: "Core database questions with follow-ups.", status: "done", md: "db-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, sniffing, MVCC and partition keys", desc: "Production tuning questions with follow-ups.", status: "done", md: "db-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, scale, forensics and migrations", desc: "Principal and architect scenarios with follow-ups.", status: "done", md: "db-interview-tier3" },
    ],
  },
  {
    id: "sre",
    icon: "activity",
    shelf: "azure",
    level: "Intermediate",
    title: "Observability and SRE",
    blurb: "OpenTelemetry, SLOs and burn-rate alerting, Azure Monitor and KQL, calm incident command, postmortems and chaos engineering.",
    topics: [
      { group: "Start here", title: "The PulsePay story and cross-link map", desc: "The premise, cast, crisis map and links to sibling tracks.", status: "done", md: "sre-story" },
      { group: "Start here", title: "SRE and KQL cheat sheet", desc: "Signals, cardinality, sampling, SLO and burn-rate maths, 30+ KQL snippets and incident roles.", status: "done", md: "sre-cheatsheet" },
      { group: "1 · Observability foundations", title: "Ch 1 · Logs, metrics, traces and profiles", desc: "Monitoring vs observability, when each signal shines, and the cardinality trap.", status: "done", md: "sre-pillars" },
      { group: "1 · Observability foundations", title: "Ch 2 · OpenTelemetry end to end", desc: "API, SDK, context propagation, the Collector and head vs tail sampling.", status: "done", md: "sre-otel" },
      { group: "1 · Observability foundations", title: "Ch 3 · Tracing across async boundaries", desc: "Context through HTTP, gRPC, Service Bus, Kafka, workers and databases.", status: "done", md: "sre-async-tracing" },
      { group: "2 · SLOs and alerting", title: "Ch 4 · SLIs, SLOs, SLAs and error budgets", desc: "Percentiles not averages, the cost of nines and budget-driven releases.", status: "done", md: "sre-slos" },
      { group: "2 · SLOs and alerting", title: "Ch 5 · Multi-window burn-rate alerting", desc: "Symptom alerts, burn-rate maths and a runbook on every page.", status: "done", md: "sre-burn-rate" },
      { group: "3 · Azure Monitor and KQL", title: "Ch 6 · Azure Monitor architecture and cost", desc: "Workspaces, DCRs, table plans and cutting ingestion cost safely.", status: "done", md: "sre-azure-monitor" },
      { group: "3 · Azure Monitor and KQL", title: "Ch 7 · KQL for production forensics", desc: "From where and summarize to make-series and anomaly detection, plus dashboards.", status: "done", md: "sre-kql" },
      { group: "4 · Incidents and resilience", title: "Ch 8 · Incident command and on-call", desc: "Severities, ICS roles, war-room etiquette, status updates and toil.", status: "done", md: "sre-incident-command" },
      { group: "4 · Incidents and resilience", title: "Ch 9 · Postmortems and chaos engineering", desc: "Blameless reviews, a filled-in template, GameDays and Chaos Studio.", status: "done", md: "sre-postmortems-chaos" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, signals, OpenTelemetry, SLOs and KQL", desc: "Core questions with follow-ups.", status: "done", md: "sre-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, sampling, burn rates, cost and incidents", desc: "Production questions with follow-ups.", status: "done", md: "sre-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, multi-region, chaos and live forensics", desc: "Principal and architect scenarios with follow-ups.", status: "done", md: "sre-interview-tier3" },
    ],
  },
  {
    id: "azure",
    icon: "cap",
    shelf: "ai",
    level: "Beginner",
    title: "Azure AI Playbook",
    blurb: "Build real AI on Microsoft Azure, from first prompt to production: Foundry, AI Search, agents, multimodal and safety.",
    topics: [
      { group: "Start here", title: "The big picture", desc: "Why AI on Azure is a superpower right now, and the map of the journey.", status: "done", md: "azure-big-picture" },
      { group: "Start here", title: "AI project types", desc: "Every kind of AI project, from chat and RAG to extraction and agents, with its Azure architecture.", status: "done", md: "azure-project-types" },
      { group: "1 · Foundations", title: "Ch 1 · How AI actually thinks", desc: "LLMs, tokens, prompts and embeddings with zero jargon.", status: "done", md: "azure-how-ai-thinks" },
      { group: "1 · Foundations", title: "Ch 2 · Your Azure AI workbench", desc: "Set up Microsoft Foundry, deploy a model and make your first call.", status: "done", md: "azure-workbench" },
      { group: "2 · Talking to models", title: "Calling the model: requests and responses", desc: "Chat Completions vs Responses API, every payload field, response anatomy, streaming, batch and errors.", status: "done", md: "azure-api-calls" },
      { group: "2 · Talking to models", title: "Prompt engineering and optimization", desc: "Every prompting technique, reasoning-model prompts, compression, versioning and eval-driven tuning.", status: "done", md: "azure-prompt-engineering" },
      { group: "2 · Talking to models", title: "Tokens and cost engineering", desc: "Token types, every pricing option, worked cost examples and the levers that cut the bill.", status: "done", md: "azure-tokens-cost" },
      { group: "2 · Talking to models", title: "Choosing and customising models", desc: "The Foundry model catalogue, deployment options, model router and every kind of fine-tuning.", status: "done", md: "azure-models" },
      { group: "3 · Your data", title: "Ch 3 · Giving AI your data (RAG)", desc: "Azure AI Search, chunking, embeddings, hybrid search and citations.", status: "done", md: "azure-rag-search" },
      { group: "3 · Your data", title: "Embeddings in depth", desc: "Embedding models, dimensions, similarity, compression, image embeddings and re-embedding.", status: "done", md: "azure-embeddings" },
      { group: "3 · Your data", title: "Semantic search and vector stores", desc: "Keyword, vector, hybrid and reranking, plus AI Search vs Cosmos DB vs PostgreSQL vs Azure SQL.", status: "done", md: "azure-semantic-search" },
      { group: "3 · Your data", title: "RAG patterns: every type", desc: "Naive, advanced, agentic, GraphRAG, multimodal, conversational and SQL RAG, and when to use each.", status: "done", md: "azure-rag-patterns" },
      { group: "4 · Agents and beyond text", title: "Ch 4 · Smart agents and workflows", desc: "Tools, Agent Framework, Semantic Kernel, Foundry Agent Service and Copilot Studio.", status: "done", md: "azure-agents" },
      { group: "4 · Agents and beyond text", title: "Ch 5 · Beyond text", desc: "Vision, speech, Document Intelligence and custom models with Azure ML.", status: "done", md: "azure-beyond-text" },
      { group: "5 · Ship", title: "Ch 6 · Production-ready and bulletproof", desc: "Content Safety, security, evaluation, cost control and scaling.", status: "done", md: "azure-production" },
      { group: "5 · Ship", title: "Final boss challenge", desc: "A capstone project, a 30-day plan and the one-page cheat sheet.", status: "done", md: "azure-capstone" },
    ],
  },
  {
    id: "ai",
    icon: "sparkles",
    shelf: "ai",
    level: "Intermediate",
    title: "RAG and LLM Applications",
    blurb: "Production RAG from first principles: parsing, chunking, embeddings, hybrid search, agents, tools, memory, security and latency on Azure.",
    topics: [
      { group: "Start here", title: "The DocuMind AI story and cross-link map", desc: "The premise, cast, crisis map and links to sibling tracks.", status: "done", md: "rag-story" },
      { group: "Start here", title: "RAG and LLM architecture cheat sheet", desc: "Decision tables, RRF, rerankers, chunking, vector stores, latency levers and current model facts.", status: "done", md: "rag-cheatsheet" },
      { group: "Start here", title: "RAG fundamentals, a quick primer", desc: "The end-to-end pipeline in one page.", status: "done", md: "rag-fundamentals" },
      { group: "1 · LLM foundations", title: "Ch 1 · How LLMs actually work", desc: "Tokens, attention, context windows, KV cache, lost in the middle, sampling and streaming.", status: "done", md: "rag-llm-internals" },
      { group: "1 · LLM foundations", title: "Ch 2 · RAG vs long context vs fine-tuning", desc: "The architect's decision framework: cost, latency, freshness, citations and access.", status: "done", md: "rag-vs-long-context" },
      { group: "1 · LLM foundations", title: "Ch 3 · Prompt and context engineering", desc: "Roles, delimiters, dynamic few-shot, reasoning models, structured outputs and grounding.", status: "done", md: "rag-context-engineering" },
      { group: "2 · Ingestion, chunking and embeddings", title: "Ch 4 · Ingestion and layout-aware parsing", desc: "Tables, columns, scans and charts with Document Intelligence and Content Understanding.", status: "done", md: "rag-ingestion" },
      { group: "2 · Ingestion, chunking and embeddings", title: "Ch 5 · Chunking and metadata", desc: "Fixed, recursive, structural, semantic, parent-child and contextual retrieval.", status: "done", md: "rag-chunking" },
      { group: "2 · Ingestion, chunking and embeddings", title: "Ch 6 · Embeddings and vector indexes", desc: "Dense and sparse vectors, HNSW, DiskANN, quantization and choosing a store.", status: "done", md: "rag-embeddings-indexes" },
      { group: "3 · Advanced retrieval", title: "Ch 7 · Hybrid search and reranking", desc: "BM25 plus vectors, RRF, HyDE, multi-query and cross-encoder reranking.", status: "done", md: "rag-hybrid-rerank" },
      { group: "3 · Advanced retrieval", title: "Ch 8 · Agentic RAG and GraphRAG", desc: "Routing, CRAG, Self-RAG and GraphRAG, and when not to use them.", status: "done", md: "rag-agentic-graphrag" },
      { group: "4 · Tools, memory and production", title: "Ch 9 · Tool calling and MCP", desc: "Schemas, parallel calls, error loops, MCP and safe text-to-SQL.", status: "done", md: "rag-tool-calling" },
      { group: "4 · Tools, memory and production", title: "Ch 10 · Memory and security-trimmed RAG", desc: "Short and long-term memory, multi-tenancy and document-level access control.", status: "done", md: "rag-memory-security" },
      { group: "4 · Tools, memory and production", title: "Ch 11 · Multimodal, latency and resilience", desc: "Visual retrieval, prompt and semantic caching, routing and 429 handling with APIM.", status: "done", md: "rag-multimodal-latency" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, tokens, embeddings and basic RAG", desc: "Core questions with follow-ups.", status: "done", md: "rag-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, hybrid search, reranking, tools and memory", desc: "Production questions with follow-ups.", status: "done", md: "rag-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, GraphRAG, security and system design", desc: "Principal and architect scenarios with follow-ups.", status: "done", md: "rag-interview-tier3" },
    ],
  },
  {
    id: "agentic",
    icon: "zap",
    shelf: "ai",
    level: "Intermediate",
    title: "Agentic SDLC",
    blurb: "Agentic software development with Claude and Azure, from a six-person startup to a 650-engineer bank.",
    topics: [
      { group: "Start here", title: "The SwiftLaunch and ApexBank story", desc: "Two organisations, one journey: the premise, the cast, the crisis map and the master contents.", status: "done", md: "agentic-story" },
      { group: "Start here", title: "Evaluation matrix and cheat sheet", desc: "The agentic stack scorecard, the options side by side and the one-page cheat sheet.", status: "done", md: "agentic-scorecard" },
      { group: "1 · Strategy and foundations", title: "Ch 1 · What is agentic development?", desc: "From autocomplete to autonomous agents, and the challenges teams hit when agents arrive.", status: "done", md: "agentic-what-is" },
      { group: "1 · Strategy and foundations", title: "Ch 2 · Choosing your Claude and Azure stack", desc: "Claude Code, MCP, the Agent SDK and Claude in Microsoft Foundry, with an evaluation scorecard.", status: "done", md: "agentic-stack" },
      { group: "2 · The agentic SDLC", title: "Ch 3 · Requirements and spec-driven development", desc: "From vague ideas to PRDs, stories, acceptance criteria and ADRs with Claude and Azure Boards.", status: "done", md: "agentic-requirements" },
      { group: "2 · The agentic SDLC", title: "Ch 4 · Context engineering and CLAUDE.md", desc: "Layered CLAUDE.md, rules, skills and grounding agents in internal docs with Foundry IQ.", status: "done", md: "agentic-context" },
      { group: "2 · The agentic SDLC", title: "Ch 5 · Agentic coding, multi-agent flows and MCP", desc: "MCP servers on Azure, parallel agents and Planner, Coder and Reviewer workflows.", status: "done", md: "agentic-coding" },
      { group: "2 · The agentic SDLC", title: "Ch 6 · Testing, self-healing builds and code review", desc: "Generated tests, Claude in GitHub Actions and Azure Pipelines, and safe self-healing CI.", status: "done", md: "agentic-testing-review" },
      { group: "2 · The agentic SDLC", title: "Ch 7 · Deployment, SRE and incident response", desc: "Bicep generation, canary checks and an on-call SRE agent on Azure Monitor.", status: "done", md: "agentic-deploy-sre" },
      { group: "3 · Scaling and governance", title: "Ch 8 · The small-team playbook", desc: "Day 1 to day 30: shared CLAUDE.md, budget caps, onboarding and DORA metrics.", status: "done", md: "agentic-small-team" },
      { group: "3 · Scaling and governance", title: "Ch 9 · The enterprise playbook", desc: "Zero trust on Azure, APIM as an AI gateway, sandboxes, managed settings and audit.", status: "done", md: "agentic-enterprise" },
      { group: "3 · Scaling and governance", title: "Ch 10 · Change management, ROI and anti-patterns", desc: "Developer resistance, review fatigue and measuring real return.", status: "done", md: "agentic-change-roi" },
      { group: "4 · Going deeper", title: "Ch 11 · Agent security and the threat model", desc: "Prompt injection, the lethal trifecta, MCP tool poisoning and supply-chain risk.", status: "done", md: "agentic-security" },
      { group: "4 · Going deeper", title: "Ch 12 · Evaluating agents and measuring quality", desc: "Eval suites from real PRs, golden tasks and regression tests for prompts and skills.", status: "done", md: "agentic-evals" },
      { group: "4 · Going deeper", title: "Ch 13 · Agents on legacy codebases", desc: "Comprehension, characterisation tests and strangler modernisation for old .NET and COBOL.", status: "done", md: "agentic-legacy" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, workflows, context and MCP", desc: "Foundation questions with model answers and follow-ups.", status: "done", md: "agentic-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, CI/CD, evaluation and rollout", desc: "Delivery and rollout questions with follow-ups.", status: "done", md: "agentic-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, enterprise platform and governance", desc: "Security, governance and cost-at-scale questions with CTO follow-ups.", status: "done", md: "agentic-interview-tier3" },
    ],
  },
  {
    id: "llmops",
    icon: "gauge",
    shelf: "ai",
    level: "Advanced",
    title: "LLMOps and AI Evaluation",
    blurb: "Evaluate, ship, monitor, secure and govern LLM apps and agents in production on Azure.",
    topics: [
      { group: "Start here", title: "The FinPulse AI story and cross-link map", desc: "The premise, cast, crisis map, lifecycle and links to sibling tracks.", status: "done", md: "llmops-story" },
      { group: "Start here", title: "LLMOps and AI evaluation cheat sheet", desc: "Every metric and formula, gates, judge biases, OTel attributes, guardrails and governance mapping.", status: "done", md: "llmops-cheatsheet" },
      { group: "1 · Foundations", title: "Ch 1 · Why DevOps and MLOps break for LLMs", desc: "Non-determinism, semantic correctness and the LLMOps lifecycle.", status: "done", md: "llmops-why" },
      { group: "1 · Foundations", title: "Ch 2 · Golden datasets and synthetic data", desc: "Curating golden, edge-case and adversarial sets, and avoiding contamination.", status: "done", md: "llmops-golden-datasets" },
      { group: "2 · Evaluation in depth", title: "Ch 3 · Evaluating RAG", desc: "Retriever vs generator failures, Recall@K, MRR, NDCG and the RAG triad.", status: "done", md: "llmops-rag-eval" },
      { group: "2 · Evaluation in depth", title: "Ch 4 · LLM-as-a-judge and calibration", desc: "Rubrics, pairwise comparison, judge biases and Cohen's kappa.", status: "done", md: "llmops-llm-judge" },
      { group: "2 · Evaluation in depth", title: "Ch 5 · Evaluating agents", desc: "Tool selection, argument accuracy, trajectories, loops and sandbox replay.", status: "done", md: "llmops-agent-eval" },
      { group: "3 · Delivery and observability", title: "Ch 6 · CI/CD eval gates and safe rollouts", desc: "Prompt and model registries, gates, shadow mode, A/B and canaries.", status: "done", md: "llmops-cicd-gates" },
      { group: "3 · Delivery and observability", title: "Ch 7 · Telemetry, tracing and drift", desc: "OpenTelemetry GenAI, TTFT, TPOT, online evaluation, feedback and drift.", status: "done", md: "llmops-telemetry" },
      { group: "4 · Safety, cost and governance", title: "Ch 8 · Guardrails and red teaming", desc: "Prompt Shields, injection defence, jailbreaks and automated red teaming.", status: "done", md: "llmops-guardrails" },
      { group: "4 · Safety, cost and governance", title: "Ch 9 · AI FinOps and semantic caching", desc: "Token budgets, routing, caching and APIM token limits per tenant.", status: "done", md: "llmops-finops" },
      { group: "4 · Safety, cost and governance", title: "Ch 10 · AI governance and compliance", desc: "NIST AI RMF, ISO 42001, the EU AI Act, risk tiers, PII and audit trails.", status: "done", md: "llmops-governance" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, metrics, RAG triad and versioning", desc: "Core questions with follow-ups.", status: "done", md: "llmops-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, judges, gates, tracing and caching", desc: "Production questions with follow-ups.", status: "done", md: "llmops-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, agents, red teaming, FinOps and compliance", desc: "Principal and architect scenarios with follow-ups.", status: "done", md: "llmops-interview-tier3" },
    ],
  },
  {
    id: "aichron",
    icon: "present",
    shelf: "ai",
    level: "Beginner to advanced",
    title: "The AI Chronicles",
    blurb: "Case studies told as stories: one small company, nine clients and a very confident assistant. Learn to scale, measure, train, guard and improve an AI project, and then to make it useful for real people, one disaster at a time.",
    topics: [
      { group: "Start here", title: "Series map: one company, nine clients, twenty-six chapters", desc: "The company, the cast, the nine clients in two seasons, how every chapter works, and where each idea appears.", status: "done", md: "aic-story" },
      { group: "Part 1 · Scale it: Baraat Brothers, weddings", title: "Ch 1 · The demo that danced", desc: "A perfect stage demo, then 40 real families. Choosing the use case, pilot against production, exit gates and handing over to a person.", status: "done", md: "aic-c01" },
      { group: "Part 1 · Scale it: Baraat Brothers, weddings", title: "Ch 2 · Eleven thousand weddings, one night", desc: "The busiest wedding night brings 429 errors and three layers of retries. Capacity in tokens, queues, prompt caching, model routing and safe cache keys.", status: "done", md: "aic-c02" },
      { group: "Part 1 · Scale it: Baraat Brothers, weddings", title: "Ch 3 · Fourteen bots, one bill", desc: "Every team built its own bot, and two of them argued all weekend. AI gateway, budgets, step limits, owners and cost per solved task.", status: "done", md: "aic-c03" },
      { group: "Part 2 · Measure it: Dabba Junction, meals", title: "Ch 4 · The bot that scored 96", desc: "Top marks in the test, angry customers in real life. Golden sets, slices, leaked questions, error analysis and how many cases you need.", status: "done", md: "aic-c04" },
      { group: "Part 2 · Measure it: Dabba Junction, meals", title: "Ch 5 · The judge who loved long answers", desc: "An AI judge gives higher marks each week, and customers give fewer stars. Rubrics, judge biases, checking against people and Cohen's kappa worked out.", status: "done", md: "aic-c05" },
      { group: "Part 2 · Measure it: Dabba Junction, meals", title: "Ch 6 · Green dashboard, cold food", desc: "82% solved on the screen, and cold lunches in real life. Online measures, metric trees, agent evaluation with pass^k, A/B tests and drift.", status: "done", md: "aic-c06" },
      { group: "Part 3 · Train and tune it: Hara Khet, farm advice", title: "Ch 7 · Don't teach the fertiliser", desc: "One advice sheet changes, and the model doesn't. The ladder from prompt to examples, search, tools and fine-tuning, and which need fits which step.", status: "done", md: "aic-c07" },
      { group: "Part 3 · Train and tune it: Hara Khet, farm advice", title: "Ch 8 · Three hundred good letters", desc: "40,000 old notes, 300 letters and one buffalo. Fine-tuning, LoRA, data cleaning, forgetting and adapters.", status: "done", md: "aic-c08" },
      { group: "Part 3 · Train and tune it: Hara Khet, farm advice", title: "Ch 9 · The student who pleased everyone", desc: "More thumbs-up than ever, and two brothers with opposite answers. DPO, reinforcement fine-tuning, reward hacking and small models.", status: "done", md: "aic-c09" },
      { group: "Part 4 · Guard it: Pathshala Plus, homework help", title: "Ch 10 · The seven gates", desc: "One polite line in the prompt was the only guard. Every type of AI guard, what it stops, what it costs and where it fails.", status: "done", md: "aic-c10" },
      { group: "Part 4 · Guard it: Pathshala Plus, homework help", title: "Ch 11 · The homework that gave orders", desc: "A happy blue camel in a lesson about rivers. Prompt injection, data against instructions, least privilege and containment.", status: "done", md: "aic-c11" },
      { group: "Part 4 · Guard it: Pathshala Plus, homework help", title: "Ch 12 · The bot with the red pen", desc: "312 marks change in one night, and a goat passes the exam. Tool permissions, limits in code, dry runs, approvals and undo.", status: "done", md: "aic-c12" },
      { group: "Part 5 · Tune the guards: Sakhi Line, health information", title: "Ch 13 · The guard that blocked the doctor", desc: "A proud, strict guard says no to a doctor on the radio. Precision, recall, base rates and choosing a threshold by the cost of each mistake.", status: "done", md: "aic-c13" },
      { group: "Part 5 · Tune the guards: Sakhi Line, health information", title: "Ch 14 · One guard, nine languages", desc: "The average looks fine, but some students are blocked again and again. Slices, fairness, guard cascades and a time budget.", status: "done", md: "aic-c14" },
      { group: "Part 5 · Tune the guards: Sakhi Line, health information", title: "Ch 15 · The guard that went stale", desc: "Every light is green, and one visitor asks when it was measured. Guard drift, red teaming, shadow mode, versions and expiry dates.", status: "done", md: "aic-c15" },
      { group: "Part 6 · Let it learn, heal and improve: Triveni Mela", title: "Ch 16 · The healer that hid the wound", desc: "5,644 repairs a day, and a grandmother on the wrong platform. The self-healing ladder, outside checks, heal budgets and circuit breakers.", status: "done", md: "aic-c16" },
      { group: "Part 6 · Let it learn, heal and improve: Triveni Mela", title: "Ch 17 · The rumour that became a fact", desc: "41,000 people walk around a bridge that is open. Safe feedback loops, memory, sources, quarantine, poisoned data and forgetting on purpose.", status: "done", md: "aic-c17" },
      { group: "Part 6 · Let it learn, heal and improve: Triveni Mela", title: "Ch 18 · The prompt that wrote itself", desc: "A record score, and two sisters who can't find each other. Prompt optimisation, held-out sets, the ladder of autonomy and the stop switch.", status: "done", md: "aic-c18" },
      { group: "Finale · Everything at once", title: "Ch 19 · The night of ten million", desc: "Game day, incident review, the master blueprint, a maturity ladder, checklists and a 45-minute interview outline.", status: "done", md: "aic-c19" },
      { group: "Season 2 · Part 7 · Help people decide: Gullak Bank", title: "Ch 20 · The green tick", desc: "41 wrong letters, all accepted by the most careful clerks in the bank. Trust and over-trust, calibration, showing the source, and screens that make people look.", status: "done", md: "aic-c20" },
      { group: "Season 2 · Part 7 · Help people decide: Gullak Bank", title: "Ch 21 · The parrot who said yes", desc: "Pension callers get wrong answers, and everybody suspects a parrot. Voice assistants, turn-taking, delays, word errors, read-back and safe confirmations.", status: "done", md: "aic-c21" },
      { group: "Season 2 · Part 7 · Help people decide: Gullak Bank", title: "Ch 22 · The no without a reason", desc: "One tailor, six letters and five different reasons. Honest explanations, decision records, consent, appeals and a simple map of the rules.", status: "done", md: "aic-c22" },
      { group: "Season 2 · Part 8 · Find it and change it: Dastavez Bhavan", title: "Ch 23 · The page that was almost right", desc: "An old record keeper races the search, with a stopwatch and a cat. Cutting documents well, filters, hybrid search, reranking, recall, MRR and nDCG.", status: "done", md: "aic-c23" },
      { group: "Season 2 · Part 8 · Find it and change it: Dastavez Bhavan", title: "Ch 24 · The new brain on Monday", desc: "The new model wins every test, and asks everybody the same question three times. Model retirement, prompt archaeology, contracts, shadow tests and an exit plan.", status: "done", md: "aic-c24" },
      { group: "Season 2 · Part 9 · Work together and prove it: Yatra Setu", title: "Ch 25 · Six helpers and sixty-four stairs", desc: "Six perfect agents plan one impossible holiday. When a team of agents pays, hand-offs, shared records, safe booking and MCP.", status: "done", md: "aic-c25" },
      { group: "Season 2 · Part 9 · Work together and prove it: Yatra Setu", title: "Ch 26 · Where did the hours go?", desc: "11,000 hours saved each month, and people still go home late. Baselines, fair comparisons, the slowest step, full cost, and when to stop a project.", status: "done", md: "aic-c26" },
    ],
  },
  {
    id: "data",
    icon: "flow",
    shelf: "data",
    level: "Intermediate",
    title: "Data Engineering and Data Platforms",
    blurb: "From fragile nightly scripts to idempotent ELT, CDC, the lakehouse, warehouses and vector pipelines on Azure.",
    topics: [
      { group: "Start here", title: "The OmniRetail Data story and cross-link map", desc: "The premise, cast, crisis map and links to sibling tracks.", status: "done", md: "de-story" },
      { group: "Start here", title: "Data orchestration and platform cheat sheet", desc: "Choosers, Spark killers, Delta commands, CDC, contracts, FinOps and the new product names.", status: "done", md: "de-cheatsheet" },
      { group: "1 · Foundations", title: "Ch 1 · ETL vs ELT and the medallion architecture", desc: "Batch vs streaming, bronze, silver and gold, SCD2 and idempotent pipelines.", status: "done", md: "de-elt-medallion" },
      { group: "1 · Foundations", title: "Ch 2 · Ingesting from operational databases", desc: "Watermarks, CDC, Change Tracking, logical replication and integration runtimes.", status: "done", md: "de-oltp-ingestion" },
      { group: "2 · Orchestration", title: "Ch 3 · Azure Data Factory and choosing an orchestrator", desc: "Metadata-driven pipelines, triggers, Fabric Data Factory, Airflow 3 and Databricks Jobs.", status: "done", md: "de-adf-orchestration" },
      { group: "3 · Lakehouse", title: "Ch 4 · Spark internals on Azure Databricks", desc: "Driver and executors, shuffle, Catalyst, skew, spill, OOM and small files.", status: "done", md: "de-spark-internals" },
      { group: "3 · Lakehouse", title: "Ch 5 · Delta Lake, Unity Catalog and streaming", desc: "ACID logs, liquid clustering, time travel, Lakeflow pipelines and governance.", status: "done", md: "de-delta-streaming" },
      { group: "4 · Warehousing", title: "Ch 6 · Snowflake, Databricks SQL and Fabric", desc: "Warehouse architectures, pruning, tuning, cost and the platform decision.", status: "done", md: "de-warehouse-showdown" },
      { group: "5 · AI data pipelines", title: "Ch 7 · Production vector data pipelines", desc: "Incremental change detection, embedding at scale, 429s, upserts and deletes.", status: "done", md: "de-vector-pipelines" },
      { group: "6 · Quality, governance and cost", title: "Ch 8 · Data contracts, quality, governance and FinOps", desc: "ODCS contracts, expectations, lineage and cutting compute cost.", status: "done", md: "de-quality-governance" },
      { group: "7 · Interview bank", title: "Interview · Tier 1, ELT, medallion, ADF and SCD", desc: "Core questions with follow-ups.", status: "done", md: "de-interview-tier1" },
      { group: "7 · Interview bank", title: "Interview · Tier 2, ADF at scale, Spark skew and warehouses", desc: "Production questions with follow-ups.", status: "done", md: "de-interview-tier2" },
      { group: "7 · Interview bank", title: "Interview · Tier 3, CDC, platforms, vector sync and FinOps", desc: "Principal and architect scenarios with follow-ups.", status: "done", md: "de-interview-tier3" },
    ],
  },
  {
    id: "angular",
    icon: "shield",
    shelf: "frontend",
    level: "Beginner to advanced",
    title: "Angular",
    blurb: "Modern Angular 22 from first component to enterprise scale, told as QuickCart's storefront and admin story.",
    topics: [
      { group: "Start here", title: "The QuickCart frontend story", desc: "The premise, the cast, the crisis map, what modern Angular means today and your lab kit.", status: "done", md: "ng-story" },
      { group: "Start here", title: "Modern Angular cheat sheet", desc: "Legacy to modern in one table, every core API in a line, decision trees and checklists.", status: "done", md: "ng-cheatsheet" },
      { group: "1 · Foundations and components", title: "Ch 1 · The modern Angular mental model", desc: "Standalone components, bootstrapApplication, project structure, strict mode and the CLI.", status: "done", md: "ng-mental-model" },
      { group: "1 · Foundations and components", title: "Ch 2 · Templates and component communication", desc: "@if, @for with track, @switch, @let, input(), output(), model(), projection and queries.", status: "done", md: "ng-templates" },
      { group: "1 · Foundations and components", title: "Ch 3 · Directives, pipes and safe DOM work", desc: "Attribute and structural directives, host, pure vs impure pipes, Renderer2 and afterNextRender.", status: "done", md: "ng-directives-pipes" },
      { group: "1 · Foundations and components", title: "Ch 4 · Dependency injection in depth", desc: "inject(), hierarchical injectors, tokens, multi providers and the injection context.", status: "done", md: "ng-di" },
      { group: "2 · Reactivity", title: "Ch 5 · Signals, the new reactive core", desc: "signal, computed, effect, linkedSignal, untracked and fine-grained reactivity.", status: "done", md: "ng-signals" },
      { group: "2 · Reactivity", title: "Ch 6 · RxJS mastery and signal interop", desc: "switchMap vs mergeMap vs concatMap vs exhaustMap, leaks, toSignal and resources.", status: "done", md: "ng-rxjs" },
      { group: "3 · Routing, forms, HTTP and state", title: "Ch 7 · Routing, guards and lazy loading", desc: "Functional guards, resolvers, input binding, preloading, @defer and view transitions.", status: "done", md: "ng-routing" },
      { group: "3 · Routing, forms, HTTP and state", title: "Ch 8 · Reactive forms and Signal Forms", desc: "Typed forms, async validators, ControlValueAccessor, dynamic forms and Signal Forms.", status: "done", md: "ng-forms" },
      { group: "3 · Routing, forms, HTTP and state", title: "Ch 9 · HTTP, interceptors and security", desc: "Functional interceptors, token refresh, retries, caching, XSS, CSRF, CSP and the BFF.", status: "done", md: "ng-http" },
      { group: "3 · Routing, forms, HTTP and state", title: "Ch 10 · State management architecture", desc: "Local state, service-with-a-signal, NgRx SignalStore and when you need NgRx Store.", status: "done", md: "ng-state" },
      { group: "4 · Performance, rendering and UX", title: "Ch 11 · Change detection and zoneless", desc: "Zone.js, OnPush by default, Eager, signals-driven refresh and going zoneless.", status: "done", md: "ng-change-detection" },
      { group: "4 · Performance, rendering and UX", title: "Ch 12 · SSR, hydration and Core Web Vitals", desc: "CSR vs SSR vs SSG, incremental hydration, NgOptimizedImage and bundle budgets.", status: "done", md: "ng-ssr" },
      { group: "4 · Performance, rendering and UX", title: "Ch 13 · Accessibility, i18n and design systems", desc: "ARIA and keyboard support, Angular Aria, the CDK, design tokens and localisation.", status: "done", md: "ng-a11y-i18n" },
      { group: "5 · Shipping at scale", title: "Ch 14 · Testing strategy", desc: "Vitest, Testing Library, harnesses, HTTP mocking, Playwright and a CI that stays green.", status: "done", md: "ng-testing" },
      { group: "5 · Shipping at scale", title: "Ch 15 · Monorepos and micro-frontends", desc: "Nx workspaces, module boundaries, Native Federation and when not to split.", status: "done", md: "ng-micro-frontends" },
      { group: "5 · Shipping at scale", title: "Ch 16 · Deploying Angular to Azure", desc: "Static Web Apps, App Service and Container Apps for SSR, Front Door and CI/CD.", status: "done", md: "ng-azure-deploy" },
      { group: "5 · Shipping at scale", title: "Ch 17 · Migrating a legacy Angular app", desc: "From Angular 8 to 22 one step at a time: schematics, standalone, signals and zoneless.", status: "done", md: "ng-migration" },
      { group: "6 · Interview bank", title: "Interview · Tier 1, core Angular and TypeScript", desc: "18 foundation questions with model answers and follow-ups.", status: "done", md: "ng-interview-tier1" },
      { group: "6 · Interview bank", title: "Interview · Tier 2, signals, RxJS, forms and performance", desc: "22 questions with follow-ups.", status: "done", md: "ng-interview-tier2" },
      { group: "6 · Interview bank", title: "Interview · Tier 3, principal and architect", desc: "18 internals, architecture and system design questions with follow-ups.", status: "done", md: "ng-interview-tier3" },
      { group: "6 · Interview bank", title: "Interview · Live coding and frontend system design", desc: "Ten coding drills, six debugging scenarios and three design rounds.", status: "done", md: "ng-interview-practical" },
    ],
  },
  {
    id: "react",
    icon: "cycle",
    shelf: "frontend",
    level: "Beginner to advanced",
    title: "React",
    blurb: "Modern React 19 from mental model to enterprise scale, told as PulseStream's web app and creator dashboard story.",
    topics: [
      { group: "Start here", title: "The PulseStream frontend story", desc: "The premise, the cast, the crisis map, what modern React means today and your lab kit.", status: "done", md: "react-story" },
      { group: "Start here", title: "Modern React cheat sheet", desc: "Legacy to modern in one table, every core API in a line, decision trees and checklists.", status: "done", md: "react-cheatsheet" },
      { group: "1 · The React mental model", title: "Ch 1 · Thinking in React and how it really works", desc: "Declarative UI, JSX, the virtual DOM, Fiber, reconciliation and why keys matter.", status: "done", md: "react-how-it-works" },
      { group: "1 · The React mental model", title: "Ch 2 · Components, composition and styling", desc: "Typed props, children, compound components, render props vs hooks, Tailwind v4 and CSS Modules.", status: "done", md: "react-components" },
      { group: "1 · The React mental model", title: "Ch 3 · State as a snapshot", desc: "useState, batching, functional updates, immutability and useReducer state machines.", status: "done", md: "react-state" },
      { group: "2 · Effects, refs and hooks", title: "Ch 4 · Refs and imperative interop", desc: "useRef, ref as a prop, useImperativeHandle, Fragment refs, portals and third-party widgets.", status: "done", md: "react-refs" },
      { group: "2 · Effects, refs and hooks", title: "Ch 5 · Mastering useEffect", desc: "Races, stale closures, cleanup, Strict Mode, useEffectEvent and when you don't need an effect.", status: "done", md: "react-effects" },
      { group: "2 · Effects, refs and hooks", title: "Ch 6 · Building reusable custom hooks", desc: "useDebounce, useLocalStorage, useIntersectionObserver, the rules of hooks and API design.", status: "done", md: "react-custom-hooks" },
      { group: "3 · State, data and routing", title: "Ch 7 · Context and client state", desc: "Prop drilling, Context done right, Zustand vs Redux Toolkit and where state belongs.", status: "done", md: "react-context-state" },
      { group: "3 · State, data and routing", title: "Ch 8 · Server state with TanStack Query", desc: "Caching, stale-while-revalidate, optimistic updates, infinite queries and correlation IDs.", status: "done", md: "react-server-state" },
      { group: "3 · State, data and routing", title: "Ch 9 · Routing and the URL as state", desc: "React Router v8 and TanStack Router, loaders, protected routes and search params.", status: "done", md: "react-routing" },
      { group: "3 · State, data and routing", title: "Ch 10 · Forms and validation", desc: "React Hook Form with Zod, field arrays, server errors and React 19 form Actions.", status: "done", md: "react-forms" },
      { group: "4 · Performance and React 19+", title: "Ch 11 · Performance and concurrent rendering", desc: "Profiling, memo and the React Compiler, transitions, deferred values, virtualisation and Activity.", status: "done", md: "react-performance" },
      { group: "4 · Performance and React 19+", title: "Ch 12 · SSR, Server Components and React 19", desc: "RSC vs client components, Server Actions, useOptimistic, use(), streaming and Next.js 16.", status: "done", md: "react-server-components" },
      { group: "4 · Performance and React 19+", title: "Ch 13 · Accessibility, design systems and i18n", desc: "ARIA and focus, headless components, Tailwind tokens and localisation.", status: "done", md: "react-a11y-design-system" },
      { group: "5 · Shipping at scale", title: "Ch 14 · Testing strategy", desc: "Vitest, React Testing Library, MSW, Playwright and tests that catch real bugs.", status: "done", md: "react-testing" },
      { group: "5 · Shipping at scale", title: "Ch 15 · Frontend security", desc: "XSS, sanitising, CSP, token storage, Server Function safety and the React2Shell lesson.", status: "done", md: "react-security" },
      { group: "5 · Shipping at scale", title: "Ch 16 · Deploying React and Next.js to Azure", desc: "Static Web Apps, App Service and Container Apps for Next.js, Front Door and CI/CD.", status: "done", md: "react-azure-deploy" },
      { group: "5 · Shipping at scale", title: "Ch 17 · Architecture at scale and migrations", desc: "Monorepos, micro-frontends, CRA to Vite, classes to hooks and React 18 to 19.", status: "done", md: "react-architecture" },
      { group: "6 · Interview bank", title: "Interview · Tier 1, core React, JSX and hooks", desc: "18 foundation questions with model answers and follow-ups.", status: "done", md: "react-interview-tier1" },
      { group: "6 · Interview bank", title: "Interview · Tier 2, closures, rendering, state and data", desc: "22 questions with follow-ups.", status: "done", md: "react-interview-tier2" },
      { group: "6 · Interview bank", title: "Interview · Tier 3, principal and architect", desc: "18 Fiber, concurrency, RSC and system design questions with follow-ups.", status: "done", md: "react-interview-tier3" },
      { group: "6 · Interview bank", title: "Interview · Live coding and frontend system design", desc: "Ten coding drills, six debugging scenarios and three design rounds.", status: "done", md: "react-interview-practical" },
    ],
  },
  {
    id: "ea",
    icon: "users",
    shelf: "lead",
    level: "Advanced",
    title: "Enterprise Architecture",
    blurb: "Enterprise architecture and technical leadership without the ivory tower, told as a new architect's first year at NexaCorp.",
    topics: [
      { group: "Start here", title: "The NexaCorp story and cross-link map", desc: "The premise, the cast, the crisis map and every link into your technical tracks.", status: "done", md: "ea-story" },
      { group: "Start here", title: "Architect and leader cheat sheet", desc: "Every framework in a line, decision trees, phrases that translate tech into business.", status: "done", md: "ea-cheatsheet" },
      { group: "Start here", title: "The template library", desc: "ADR, RFC, scorecards, TCO, roadmaps, FinOps reviews, memos and more, ready to copy.", status: "done", md: "ea-templates" },
      { group: "1 · EA foundations", title: "Ch 1 · What enterprise architecture actually is", desc: "Solution vs technical vs enterprise architect, and TOGAF without the bureaucracy.", status: "done", md: "ea-what-is" },
      { group: "1 · EA foundations", title: "Ch 2 · Capability maps and value streams", desc: "Speaking the board's language, heatmaps, Conway's law and Team Topologies.", status: "done", md: "ea-capabilities" },
      { group: "2 · Decisions, strategy and roadmaps", title: "Ch 3 · ADRs and RFC culture", desc: "Decision records, RFC workflows and review boards that unblock, with a full ADR.", status: "done", md: "ea-adr-rfc" },
      { group: "2 · Decisions, strategy and roadmaps", title: "Ch 4 · Build vs buy vs open source", desc: "Core vs context, Wardley thinking, five-year TCO and vendor exit plans.", status: "done", md: "ea-build-buy" },
      { group: "2 · Decisions, strategy and roadmaps", title: "Ch 5 · Tech strategy, tech radar and roadmaps", desc: "Standards without a cage, golden paths, modernisation waves and quarterly roadmaps.", status: "done", md: "ea-tech-strategy" },
      { group: "3 · Cloud economics, governance and risk", title: "Ch 6 · FinOps and cloud economics on Azure", desc: "Unit economics, tagging, showback, commitments and the architecture levers that cut the bill.", status: "done", md: "ea-finops" },
      { group: "3 · Cloud economics, governance and risk", title: "Ch 7 · Governance as code and tech debt", desc: "Landing zones, Azure Policy, compliance and a technical debt register.", status: "done", md: "ea-governance" },
      { group: "3 · Cloud economics, governance and risk", title: "Ch 8 · Data and AI governance", desc: "Data ownership, data contracts, AI risk tiers and the EU AI Act.", status: "done", md: "ea-data-ai" },
      { group: "4 · Communication and leadership", title: "Ch 9 · Writing and presenting for executives", desc: "BLUF, the one-page memo and turning tech risk into revenue, risk, speed and cost.", status: "done", md: "ea-exec-communication" },
      { group: "4 · Communication and leadership", title: "Ch 10 · Leading without authority", desc: "Influence, politics, mentoring architects and changing culture across teams.", status: "done", md: "ea-leading-influence" },
      { group: "5 · Interview bank", title: "Interview · Tier 1, ADRs, governance and TOGAF", desc: "Foundation questions with model answers and CTO follow-ups.", status: "done", md: "ea-interview-tier1" },
      { group: "5 · Interview bank", title: "Interview · Tier 2, FinOps, strategy and modernisation", desc: "Economics and strategy questions with follow-ups.", status: "done", md: "ea-interview-tier2" },
      { group: "5 · Interview bank", title: "Interview · Tier 3, executive scenarios", desc: "CTO-level case studies with follow-ups.", status: "done", md: "ea-interview-tier3" },
    ],
  },
  {
    id: "finance",
    icon: "banknote",
    shelf: "lead",
    level: "Beginner to advanced",
    title: "Finance Domain",
    blurb: "Payments, double-entry ledgers, asset management and trading platforms explained in plain English, built on Azure and .NET.",
    topics: [
      { group: "Start here", title: "The ApexWealth & Trade story and cross-link map", desc: "The premise, cast, crisis map and links to sibling tracks.", status: "done", md: "fin-story" },
      { group: "Start here", title: "Finance glossary and cheat sheet", desc: "120+ terms, money rules, formulas, FIX tables and settlement timelines.", status: "done", md: "fin-cheatsheet" },
      { group: "1 · FinTech core", title: "Ch 1 · How money actually moves", desc: "Authorisation, capture, clearing, settlement, card networks, ACH, UPI and reconciliation.", status: "done", md: "fin-payments" },
      { group: "1 · FinTech core", title: "Ch 2 · Double-entry and immutable ledgers", desc: "Debits, credits, holds, append-only entries, idempotent transfers and decimal money.", status: "done", md: "fin-ledger" },
      { group: "1 · FinTech core", title: "Ch 3 · Risk, fraud, KYC and AML", desc: "KYC, KYB, AML monitoring, sanctions, PCI DSS tokenisation and WORM audit logs.", status: "done", md: "fin-compliance" },
      { group: "2 · Asset management", title: "Ch 4 · Instruments and the security master", desc: "Equities, bonds, funds, derivatives, identifiers and corporate actions.", status: "done", md: "fin-security-master" },
      { group: "2 · Asset management", title: "Ch 5 · Portfolio accounting and NAV", desc: "Positions, tax lots, P&L, NAV pipelines, TWR and MWR.", status: "done", md: "fin-portfolio-nav" },
      { group: "2 · Asset management", title: "Ch 6 · Rebalancing and risk", desc: "Model portfolios, drift, tax-loss harvesting, pre-trade compliance, VaR and Sharpe.", status: "done", md: "fin-rebalancing-risk" },
      { group: "3 · Trading platforms", title: "Ch 7 · Anatomy of a trading platform", desc: "OMS, EMS, smart order routing, market data and the FIX lifecycle.", status: "done", md: "fin-trading-anatomy" },
      { group: "3 · Trading platforms", title: "Ch 8 · Order books and matching engines", desc: "Order types, price-time priority and single-threaded matching.", status: "done", md: "fin-matching-engine" },
      { group: "3 · Trading platforms", title: "Ch 9 · Pre-trade risk and T+1 settlement", desc: "Fat-finger and buying-power checks, circuit breakers, clearing and settlement fails.", status: "done", md: "fin-risk-settlement" },
      { group: "4 · Interview bank", title: "Interview · Tier 1, ledgers, payments and NAV basics", desc: "Core domain questions with follow-ups.", status: "done", md: "fin-interview-tier1" },
      { group: "4 · Interview bank", title: "Interview · Tier 2, wallets, tax lots, OMS and FIX", desc: "Production domain questions with follow-ups.", status: "done", md: "fin-interview-tier2" },
      { group: "4 · Interview bank", title: "Interview · Tier 3, matching, risk latency and settlement", desc: "Principal and architect scenarios with Chief Risk Officer follow-ups.", status: "done", md: "fin-interview-tier3" },
    ],
  },
  {
    id: "sa1000",
    icon: "book",
    shelf: "interview",
    level: "Advanced",
    title: "Solution Architect Interview Encyclopedia",
    blurb: "1,000 real production scenarios across 20 modules, from compute and AKS to GenAI, databases, identity and live debugging, each with an architectural answer and a bar-raiser follow-up.",
    topics: [
      { group: "Master index", title: "Index Part 1 · Modules 1–5 (Q1–Q250)", desc: "Compute and serverless, AKS, networking, edge and API gateways, and distributed system patterns.", status: "done", md: "sa-index-1" },
      { group: "Master index", title: "Index Part 2 · Modules 6–10 (Q251–Q500)", desc: "Messaging, GenAI and RAG, AI agents, .NET runtime internals and high-throughput .NET services.", status: "done", md: "sa-index-2" },
      { group: "Master index", title: "Index Part 3 · Modules 11–15 (Q501–Q750)", desc: "Caching, Azure SQL, PostgreSQL, Cosmos DB and NoSQL, and Snowflake and analytics.", status: "done", md: "sa-index-3" },
      { group: "Master index", title: "Index Part 4 · Modules 16–20 (Q751–Q1000)", desc: "Vector search, data engineering, identity protocols, zero-trust DevSecOps, and HA, observability and live debugging.", status: "done", md: "sa-index-4" },
      { group: "Answers", title: "Module 1 answers · Compute and serverless", desc: "App Service, Functions, Durable Functions, VMs, Spot and Batch. All 50 answers: Q1–Q50.", status: "done", md: "sa-m01" },
      { group: "Answers", title: "Module 2 answers · Kubernetes (AKS) and containers", desc: "Node pools, upgrades, disruption budgets, KEDA and NAP, pod networking, ingress and Container Apps. All 50 answers: Q51–Q100.", status: "done", md: "sa-m02" },
      { group: "Answers", title: "Module 3 answers · Cloud networking and hybrid", desc: "Hub-spoke and Virtual WAN, Private Link and DNS, ExpressRoute and VPN, NAT Gateway and SNAT, UDRs and Azure Firewall. All 50 answers: Q101–Q150.", status: "done", md: "sa-m03" },
      { group: "Answers", title: "Module 4 answers · Edge, load balancing and API gateways", desc: "Front Door routing, caching and Private Link origins, Application Gateway, Load Balancer, Traffic Manager, and API Management topology and policies. All 50 answers: Q151–Q200.", status: "done", md: "sa-m04" },
      { group: "Answers", title: "Module 5 answers · Microservices and distributed patterns", desc: "Sagas and compensation, outbox and idempotency, CQRS and event sourcing, decomposition and strangler fig, resilience patterns, and consensus, clocks and ordering. All 50 answers: Q201–Q250.", status: "done", md: "sa-m05" },
      { group: "Answers", title: "Module 6 answers · Messaging and event streaming", desc: "Service Bus sessions, locks, dead-lettering, duplicate detection and partitioning, Event Grid, Event Hubs, Kafka on Azure, and broker choice and ordering. All 50 answers: Q251–Q300.", status: "done", md: "sa-m06" },
      { group: "Answers", title: "Module 7 answers · GenAI, LLMs and RAG", desc: "Model and API migrations, deployment types and token throttling, multi-region routing, streaming and caching, RAG ingestion and retrieval, grounding, evaluation and fine-tuning vs RAG. All 50 answers: Q301–Q350.", status: "done", md: "sa-m07" },
      { group: "Answers", title: "Module 8 answers · AI agents and Responsible AI", desc: "Agent frameworks and platforms, multi-agent workflows and long-running agents, function calling and MCP, agent memory, prompt injection and agent identity, and AI FinOps and governance. All 50 answers: Q351–Q400.", status: "done", md: "sa-m08" },
      { group: "Answers", title: "Module 9 answers · .NET runtime and concurrency", desc: "Thread pool starvation and sync-over-async, async correctness and cancellation, memory leaks and disposal, GC modes and container memory limits, Span and ArrayPool on hot paths, and Channel and hosted-service lifetimes. All 50 answers: Q401–Q450.", status: "done", md: "sa-m09" },
      { group: "Answers", title: "Module 10 answers · .NET web APIs and data access", desc: "EF Core query shape and change tracking, connection pooling and DbContext lifetimes, outbound HttpClient, Dapper and EF Core 10 migrations, minimal APIs and Native AOT, versioning, output caching and rate limiting, gRPC and serialisation, and SignalR and long-running work. All 50 answers: Q451–Q500.", status: "done", md: "sa-m10" },
      { group: "Answers", title: "Module 11 answers · Caching and distributed state", desc: "Moving to Azure Managed Redis, clustering and persistence, eviction, hot and big keys, stampede, avalanche and penetration, write strategies and invalidation, locks and sessions, geo-replicated state and edge caching with Front Door. All 50 answers: Q501–Q550.", status: "done", md: "sa-m11" },
      { group: "Answers", title: "Module 12 answers · Azure SQL and SQL Server", desc: "Service tiers, elastic pools and serverless, Hyperscale and named replicas, Query Store and plan stability, indexes, statistics and tempdb, locking, version stores and partitioning, Always On, failover groups and data-tier compliance. All 50 answers: Q551–Q600.", status: "done", md: "sa-m12" },
      { group: "Answers", title: "Module 13 answers · PostgreSQL at scale", desc: "MVCC, HOT updates and bloat, autovacuum and transaction ID wraparound, connections, PgBouncer and access control, schema change, lock queues and partitioning, HA, replicas and upgrades, logical replication, CDC and Elastic clusters. All 50 answers: Q601–Q650.", status: "done", md: "sa-m13" },
      { group: "Answers", title: "Module 14 answers · NoSQL and distributed databases", desc: "Cosmos DB partition keys and hierarchical keys, RU/s and capacity models, modelling, indexing and query cost, consistency and multi-region writes, change feed, TTL and backup, Azure DocumentDB and Table Storage. All 50 answers: Q651–Q700.", status: "done", md: "sa-m14" },
      { group: "Answers", title: "Module 15 answers · Snowflake and analytics", desc: "Snowflake warehouses, concurrency and cost governance, clustering, Time Travel and cloning, Snowpipe, streams, tasks and Dynamic Tables, Private Link, Entra identity and sharing, Iceberg and OneLake interop, Synapse and the move to Fabric. All 50 answers: Q701–Q750.", status: "done", md: "sa-m15" },
      { group: "Answers", title: "Module 16 answers · Vector databases and hybrid search", desc: "HNSW, IVF-Flat, exhaustive KNN and DiskANN, quantisation, oversampling and memory sizing, BM25, vectors, RRF and semantic reranking, filtering and multi-tenancy, embedding migration and recall, choosing an engine. All 50 answers: Q751–Q800.", status: "done", md: "sa-m16" },
      { group: "Answers", title: "Module 17 answers · Data engineering and lakehouse pipelines", desc: "Data Factory runtimes, data flows and tumbling windows, Fabric Data Factory, OneLake and capacity, Delta Lake concurrency, clustering, deletion vectors and VACUUM, Spark at scale, CDC and streaming, governance and quality gates. All 50 answers: Q801–Q850.", status: "done", md: "sa-m17" },
      { group: "Answers", title: "Module 18 answers · Identity protocols", desc: "OAuth 2.0 and OIDC flows, PKCE, BFF and on-behalf-of, JWT validation, key rollover, caching and revocation, RBAC, ABAC and ReBAC, Conditional Access, token protection, consent and break-glass, SAML, External ID, B2B and SCIM, managed identities and workload identity federation. All 50 answers: Q851–Q900.", status: "done", md: "sa-m18" },
      { group: "Answers", title: "Module 19 answers · Zero Trust and DevSecOps", desc: "Key Vault, Managed HSM and secret rotation, customer-managed keys and confidential computing, WAF tuning and DDoS Protection, IaC drift and policy guardrails, supply chain, pipeline secrets and GitOps, canary, blue-green and expand-contract. All 50 answers: Q901–Q950.", status: "done", md: "sa-m19" },
      { group: "Answers", title: "Module 20 answers · HA, observability and live debugging", desc: "Multi-region DR and chaos engineering, OpenTelemetry sampling and telemetry cost, SLOs, burn-rate alerts and KQL, crash, hang and memory dumps, CPU traces, packet captures and SNAT triage, blocking chains, races, incident command and blameless post-mortems. All 50 answers: Q951–Q1000.", status: "done", md: "sa-m20" },
    ],
  },
  {
    id: "perf",
    icon: "zap",
    shelf: "interview",
    level: "Advanced",
    title: "Performance Engineering Interview",
    blurb: "500 performance and scalability scenarios for Solution Architect and Enterprise Architect loops, from hot partitions, flash-sale spikes and cold starts to GC pauses, LLM inference, live video and tail-latency forensics, plus a fundamentals module, trick questions and real-life war rooms, drawn from banking, e-commerce and social networks.",
    topics: [
      { group: "Master index", title: "Master index · all 500 titles (Q1–Q500)", desc: "Every scenario with its level and domain, the two levels compared, and how each answer is built.", status: "done", md: "perf-index" },
      { group: "Answers", title: "Module 1 answers · Data architecture performance", desc: "Sharding and partitioning, replication lag and consensus, hot accounts and contended stock, CQRS and projection lag, polyglot persistence, and global read and write locality. All 52 answers: Q1–Q52.", status: "done", md: "perf-m01" },
      { group: "Answers", title: "Module 2 answers · Distributed-systems performance", desc: "Sync versus async orchestration and latency budgets, backpressure and load shedding, timeouts, retries, breakers and bulkheads, multi-tier caching, serialisation and connections, and cascading failures. All 52 answers: Q53–Q104.", status: "done", md: "perf-m02" },
      { group: "Answers", title: "Module 3 answers · Cloud and infrastructure optimisation", desc: "Multi-region, edge and CDN topologies, cold starts versus provisioned capacity, autoscaling design, latency and egress across hybrid and multi-cloud paths, FinOps cost-to-performance, and modernisation bottlenecks. All 52 answers: Q105–Q156.", status: "done", md: "perf-m03" },
      { group: "Answers", title: "Module 4 answers · Observability, resilience and governance", desc: "Capacity modelling, load testing at enterprise scale, chaos and failover performance, performance baselines and SLOs, tail-latency diagnosis, and governance under regulation. All 52 answers: Q157–Q208.", status: "done", md: "perf-m04" },
      { group: "Answers", title: "Module 5 answers · Runtime, data-access and platform performance", desc: "Query plans and data access, connection and thread-pool starvation, memory and garbage collection, storage and log-write limits, Kubernetes platform performance, and search and vector retrieval. All 52 answers: Q209–Q260.", status: "done", md: "perf-m05" },
      { group: "Answers", title: "Module 6 answers · Data pipelines, AI inference and end-user performance", desc: "Stream processing and consumer lag, batch and warehouse workloads, AI and LLM inference, web and mobile front-end performance, API gateways and rate limiting, and regression gates in the delivery pipeline. All 52 answers: Q261–Q312.", status: "done", md: "perf-m06" },
      { group: "Answers", title: "Module 7 answers · Performance fundamentals through real incidents", desc: "The gentle on-ramp: percentiles and averages, Little's law and queues, latency budgets and the numbers to know, caching basics, throughput and Amdahl's law, and reading saturation signals. All 47 answers: Q313–Q359.", status: "done", md: "perf-m07" },
      { group: "Answers", title: "Module 8 answers · Real-time, multi-tenant and security-path performance", desc: "WebSockets and push, live video and chat, low-latency trading paths, multi-tenant noisy neighbours, TLS, WAF and token checks on the hot path, and login storms. All 47 answers: Q360–Q406.", status: "done", md: "perf-m08" },
      { group: "Answers", title: "Module 9 answers · Tricky and counter-intuitive questions", desc: "Every scenario hides a trap: scaling paradoxes, optimisations that backfire, measurement traps, cost traps, correctness traps under load, and bar-raiser curveballs. All 47 answers: Q407–Q453.", status: "done", md: "perf-m09" },
      { group: "Answers", title: "Module 10 answers · Real-life performance war rooms", desc: "Live incidents with a timeline: peak-day war rooms, recovery storms, slow-burn degradation, third-party slowdowns, release-day regressions, and proving the fix afterwards. All 47 answers: Q454–Q500.", status: "done", md: "perf-m10" },
    ],
  },
  {
    id: "delivery",
    icon: "cycle",
    shelf: "work",
    level: "All levels",
    title: "Running the project",
    blurb: "Methods, reviews, clients, teams and measures, told through one company and three very different clients.",
    topics: [
      { group: "Start here", title: "One company, three clients", desc: "The company, the people, the crisis of each chapter and the reading order.", status: "done", md: "dl-story" },
      { group: "1 · Ways of working", title: "Ch 1 · From first meeting to handover", desc: "The life of a project, and what the architect does in each phase.", status: "done", md: "dl-lifecycle" },
      { group: "1 · Ways of working", title: "Ch 2 · Which method fits?", desc: "Waterfall, Scrum, Kanban, hybrid and scaled agile, and how to choose.", status: "done", md: "dl-method" },
      { group: "1 · Ways of working", title: "Ch 3 · Scrum, one full sprint", desc: "Day by day: planning, daily, review, retrospective, and what the guide really says.", status: "done", md: "dl-scrum" },
      { group: "1 · Ways of working", title: "Ch 4 · Stories, slices, ready and done", desc: "Write a story, cut it small, and agree when it's finished.", status: "done", md: "dl-backlog" },
      { group: "1 · Ways of working", title: "Ch 5 · Kanban and flow", desc: "Support work beside project work, limits, and honest forecasts.", status: "done", md: "dl-flow" },
      { group: "1 · Ways of working", title: "Ch 6 · Teams far apart and many vendors", desc: "Time zones, handover notes, and one owner for each interface.", status: "done", md: "dl-distributed" },
      { group: "2 · Reviews and release", title: "Ch 7 · The code review cycle", desc: "Small changes, kind comments, fast answers, and code written by AI.", status: "done", md: "dl-code-review" },
      { group: "2 · Reviews and release", title: "Ch 8 · The architecture review", desc: "Decisions on paper, risks found early, and a board that doesn't block.", status: "done", md: "dl-arch-review" },
      { group: "2 · Reviews and release", title: "Ch 9 · The UI and UX review", desc: "Heuristics, tests with users, accessibility and a clean handoff.", status: "done", md: "dl-ux-review" },
      { group: "2 · Reviews and release", title: "Ch 10 · Quality gates, acceptance and release", desc: "From done to live, and the first weeks after it.", status: "done", md: "dl-release" },
      { group: "3 · Clients, plans and people", title: "Ch 11 · Twelve types of client", desc: "How to recognise each one, and how to work with them.", status: "done", md: "dl-clients" },
      { group: "3 · Clients, plans and people", title: "Ch 12 · Status, risks, steering and change requests", desc: "Honest status, a living risk list, and changes with a price.", status: "done", md: "dl-governance" },
      { group: "3 · Clients, plans and people", title: "Ch 13 · Build, lead and keep a team", desc: "First weeks, trust, feedback, skills and people who leave.", status: "done", md: "dl-team" },
      { group: "3 · Clients, plans and people", title: "Ch 14 · Measure performance without harm", desc: "DORA, flow, earned value and client satisfaction, and how numbers go wrong.", status: "done", md: "dl-measures" },
      { group: "4 · Case studies", title: "Ch 15 · Case study: the red project", desc: "A project in trouble, week by week, with three decisions for you.", status: "done", md: "dl-rescue" },
      { group: "4 · Case studies", title: "Ch 16 · Six short case studies", desc: "Two for each client: energy, investment and healthcare software.", status: "done", md: "dl-cases" },
      { group: "5 · Interview bank", title: "Interview · 40 questions on delivery and teams", desc: "Spoken answers, and the weak answer to avoid.", status: "done", md: "dl-interview" },
    ],
  },
  {
    id: "winning",
    icon: "trending",
    shelf: "work",
    level: "All levels",
    title: "Winning the work",
    blurb: "RFPs, estimates, prices and contracts, and how to notice new work at a client before anybody writes a request.",
    topics: [
      { group: "Start here", title: "How new work is won", desc: "The map of the track, from the first sign to the signed contract.", status: "done", md: "win-story" },
      { group: "1 · The request", title: "Ch 1 · RFI, RFP, RFQ and the papers after them", desc: "What each paper asks for, who writes it, and what comes next.", status: "done", md: "win-rfx" },
      { group: "1 · The request", title: "Ch 2 · Bid or no bid?", desc: "Decide with points, and say no in a good way.", status: "done", md: "win-qualify" },
      { group: "1 · The request", title: "Ch 3 · Answer an RFP, step by step", desc: "Questions, matrix, themes, reviews and the last day.", status: "done", md: "win-response" },
      { group: "1 · The request", title: "Ch 4 · The architect's part of a proposal", desc: "Solution, assumptions, exclusions, risks and proof.", status: "done", md: "win-architect" },
      { group: "2 · The numbers", title: "Ch 5 · Estimation: seven methods", desc: "From comparison to simulation, and when to use which.", status: "done", md: "win-estimate" },
      { group: "2 · The numbers", title: "Ch 6 · One estimate from start to end", desc: "A water company's portal: parts, ranges, risks, team and calendar.", status: "done", md: "win-estimate-case" },
      { group: "2 · The numbers", title: "Ch 7 · From effort to price", desc: "Team mix, rates, utilisation and margin.", status: "done", md: "win-pricing" },
      { group: "2 · The numbers", title: "Ch 8 · Contract models and change", desc: "Fixed price, time and materials, capacity and outcome: who carries the risk?", status: "done", md: "win-contracts" },
      { group: "2 · The numbers", title: "Ch 9 · Promises you can measure", desc: "SLA, SLO, KPI and service credits without traps.", status: "done", md: "win-promises" },
      { group: "3 · Win, start and grow", title: "Ch 10 · Present, prove and negotiate", desc: "The talk, the demo, and how to trade in place of giving away.", status: "done", md: "win-orals" },
      { group: "3 · Win, start and grow", title: "Ch 11 · From signature to a running team", desc: "Handover from sales, the first 90 days, and taking over from another vendor.", status: "done", md: "win-handover" },
      { group: "3 · Win, start and grow", title: "Ch 12 · Eyes and ears open", desc: "RADAR: a way to notice new work, with a log you can copy.", status: "done", md: "win-radar" },
      { group: "3 · Win, start and grow", title: "Ch 13 · From a small sign to a funded project", desc: "Size, value, one page, pilot and proof.", status: "done", md: "win-business-case" },
      { group: "3 · Win, start and grow", title: "Ch 14 · Grow an account in an honest way", desc: "Account plan, quarterly review, and the rules that protect trust.", status: "done", md: "win-account" },
      { group: "4 · Case studies", title: "Ch 15 · Eight case studies", desc: "Won, lost, refused and grown, and four public cases.", status: "done", md: "win-cases" },
      { group: "5 · Interview bank", title: "Interview · 40 questions on RFPs, estimates and growth", desc: "Spoken answers, and the weak answer to avoid.", status: "done", md: "win-interview" },
    ],
  },
];

/* Shelves group the tracks on the overview and in the left panel, in this order */
const SHELVES = [
  { id: "daily", title: "Daily practice and career", blurb: "Habits, communication and the CV behind them." },
  { id: "foundations", title: "Foundations: how systems are built", blurb: "Start with Architecture Patterns if you are new, then System Design." },
  { id: "azure", title: "Azure platform and engineering", blurb: "The services, the platform, security, operations and the .NET code that runs on them." },
  { id: "data", title: "Data", blurb: "How databases work inside, and how to build data pipelines, a lakehouse and warehouses." },
  { id: "ai", title: "AI", blurb: "From your first prompt to production RAG, agents and evaluation." },
  { id: "frontend", title: "Frontend", blurb: "Modern Angular and React, each told as one product's story." },
  { id: "work", title: "Projects, clients and new business", blurb: "Run the project, lead the team, work with the client, answer an RFP, estimate, and find the next project." },
  { id: "lead", title: "Leadership and domain", blurb: "Enterprise architecture, influence and the finance domain." },
  { id: "interview", title: "Interview prep", blurb: "1,500 production scenarios with architect-level answers, including a 500-question performance engineering bank." },
];

/* Reading paths: short, ordered routes across tracks. Each step is a note slug. */
const PATHS = [
  { id: "first-steps", icon: "arch", title: "New to architecture? Start here", blurb: "Eleven friendly chapters: every core pattern with an everyday analogy, then the numbers every engineer should know.",
    steps: ["arch-story", "arch-monolith-layered", "arch-microservices", "arch-event-driven", "arch-serverless", "arch-cqrs", "arch-gateway-bff", "arch-resilience", "arch-decision-matrix", "sd-story", "sd-numbers"] },
  { id: "dotnet", icon: "code", title: ".NET developer to cloud architect", blurb: "Modern .NET 10 on Azure, from async and EF Core to identity, AOT and pipelines, plus the tracing that proves it works.",
    steps: ["net-story", "net-modern-dotnet", "net-async-memory", "net-aspnetcore", "net-efcore", "net-http-resilience", "net-azure-sdk-identity", "net-hosting-aot", "net-azure-devops", "net-testing", "sre-otel", "net-cheatsheet"] },
  { id: "azure-architect", icon: "cloud", title: "Become an Azure solution architect", blurb: "Pick the right services, build the landing zone and network, secure it, keep it up and keep the bill sane.",
    steps: ["azs-story", "azs-chooser", "az-story", "az-hierarchy-alz", "az-hub-spoke", "az-private-endpoints-dns", "sec-story", "sec-managed-identity", "az-bcdr", "sre-slos", "az-cost", "az-cheatsheet"] },
  { id: "ai-apps", icon: "sparkles", title: "Build AI apps on Azure", blurb: "How models think, grounding them with your data, agents, a reference architecture, evaluation and safety.",
    steps: ["azure-big-picture", "azure-how-ai-thinks", "rag-fundamentals", "azure-rag-search", "rag-chunking", "rag-hybrid-rerank", "azure-agents", "arch-ai-integration", "llmops-why", "llmops-rag-eval", "sec-owasp-llm", "azure-production"] },
  { id: "ai-stories", icon: "present", title: "Run an AI project, told as stories", blurb: "Scale it, measure it, train it, guard it, let it improve itself and prove its value: twelve chapters from The AI Chronicles, each with the page that goes deeper.",
    steps: ["aic-story", "aic-c01", "aic-c02", "aic-c04", "llmops-golden-datasets", "aic-c06", "aic-c07", "aic-c10", "llmops-guardrails", "aic-c13", "aic-c16", "aic-c18", "aic-c19", "aic-c20", "aic-c24", "aic-c26"] },
  { id: "choose-architecture", icon: "pin", title: "Choose the right architecture", blurb: "Turn wishes into numbers, learn the main shapes through eleven case studies, then practise on 48 real situations.",
    steps: ["atl-story", "atl-c01", "atl-c02", "atl-c03", "atl-c04", "atl-c07", "atl-c08", "atl-c10", "atl-c13", "atl-c16", "atl-c18", "atl-c19", "atl-cards", "atl-scenarios-1", "atl-scenarios-2"] },
  { id: "security-stories", icon: "search", title: "Security for people who build", blurb: "Solve twelve cases, each about something that everybody trusted, and read the deeper page right after the case that needs it.",
    steps: ["lock-story", "lock-c01", "sec-oauth-flows", "lock-c02", "sec-managed-identity", "lock-c03", "lock-c04", "lock-c05", "sec-owasp-web-api", "lock-c06", "lock-c07", "sec-devsecops", "lock-c08", "lock-c09", "lock-c10", "lock-c11", "lock-c12", "sec-threat-modeling", "lock-cards", "lock-scenarios"] },
  { id: "distributed", icon: "flow", title: "Distributed systems that stay up", blurb: "Scaling, caching, consistency, reliable messaging, sagas, resilience and multi-region, in the order they bite.",
    steps: ["sd-scaling", "sd-caching", "sd-consistency", "messaging-delivery", "messaging-outbox", "dp-saga", "dp-resilience", "services-resilience", "sd-multi-region", "sre-burn-rate"] },
  { id: "interview-sprint", icon: "book", title: "Interview sprint: two weeks", blurb: "The 45-minute framework, the cheat sheets, the Tier 2 banks and the 1,000-question index.",
    steps: ["sd-interview-framework", "sd-numbers", "az-cheatsheet", "dp-cheatsheet", "sec-cheatsheet", "sre-cheatsheet", "net-cheatsheet", "sd-interview-tier2", "azs-interview-tier2", "sec-interview-tier2", "net-interview-tier2", "sa-index-1"] },
  { id: "run-project", icon: "cycle", title: "Run a client project well", blurb: "Methods, reviews, clients, teams and measures, then a red project to save.",
    steps: ["dl-story", "dl-lifecycle", "dl-method", "dl-scrum", "dl-flow", "dl-distributed", "dl-code-review", "dl-arch-review", "dl-ux-review", "dl-release", "dl-clients", "dl-governance", "daily-difficult-conversations", "dl-team", "dl-measures", "dl-rescue", "dl-cases"] },
  { id: "win-work", icon: "trending", title: "Win and grow client work", blurb: "Read an RFP, decide, estimate, price and present, then learn to notice the next project early.",
    steps: ["win-story", "win-rfx", "win-qualify", "win-response", "win-architect", "win-estimate", "win-estimate-case", "win-pricing", "win-contracts", "win-orals", "win-handover", "win-radar", "daily-client-ideas-to-projects", "win-business-case", "win-account", "win-cases"] },
  { id: "principal", icon: "users", title: "Lead as a principal architect", blurb: "What enterprise architecture really is, decisions on paper, strategy, executives, influence and calm incidents.",
    steps: ["ea-story", "ea-what-is", "ea-adr-rfc", "ea-tech-strategy", "ea-exec-communication", "ea-leading-influence", "dp-selection-matrix", "sre-incident-command", "sre-postmortems-chaos", "ea-interview-tier3"] },
];

/* The same topic taught at different depths in different tracks. Each note in a group
   shows the others under its title, so you can pick one level and skip the rest. */
const OVERLAPS = [
  ["Resilience: retries, timeouts and circuit breakers", "arch-resilience", "sd-resilience", "dp-resilience", "services-resilience", "net-http-resilience"],
  ["Sagas, outbox and reliable workflows", "arch-data-workflow-patterns", "dp-saga", "messaging-outbox", "messaging-failures"],
  ["API gateway and BFF", "arch-gateway-bff", "dp-gateway-bff", "services-gateways"],
  ["CQRS and event sourcing", "arch-cqrs", "dp-cqrs-event-sourcing"],
  ["Events and messaging basics", "arch-event-driven", "services-messaging", "messaging-why", "atl-c08"],
  ["Monoliths and microservices", "arch-monolith-layered", "arch-microservices", "services-monolith", "services-breaking-monolith", "dp-modular-monolith-ddd", "atl-c04", "atl-c07"],
  ["Strangler fig, load levelling and stamps", "arch-change-scale-patterns", "dp-strangler-acl", "dp-geode-stamps", "atl-c18"],
  ["Where your code runs on Azure", "azs-compute", "services-compute", "k8s-aks-vs-aca", "net-hosting-aot", "arch-serverless"],
  ["Azure networking", "azs-networking", "az-hub-spoke", "az-load-balancing", "sd-networking", "sd-load-balancing"],
  ["Embeddings and vector search", "azure-embeddings", "azure-semantic-search", "rag-embeddings-indexes"],
  ["RAG basics", "rag-fundamentals", "azure-rag-search", "azure-rag-patterns"],
  ["Observability and tracing", "services-observability", "sre-pillars", "sre-otel", "sre-async-tracing"],
  ["Identity, secrets and managed identity", "azs-security", "sec-managed-identity", "net-azure-sdk-identity", "services-security", "lock-c02"],
  ["Pipelines and safe deployments", "azs-observability-devops", "net-azure-devops", "sec-devsecops", "services-deployments", "k8s-gitops", "lock-c07"],
  ["Schema changes and migrations", "db-schema-migrations", "net-efcore", "messaging-schemas"],
  ["Sharding and partitioning", "sd-replication-sharding", "dp-sharding-index-static", "db-cosmos-partitioning"],
  ["Multi-region and disaster recovery", "sd-multi-region", "az-bcdr", "dp-geode-stamps", "atl-c10", "lock-c11"],
  ["Cloud and AI cost", "az-cost", "ea-finops", "llmops-finops", "aic-c03", "aic-c26"],
  ["Evaluating AI answers and agents", "aic-c04", "aic-c05", "aic-c06", "llmops-golden-datasets", "llmops-llm-judge", "llmops-agent-eval", "agentic-evals"],
  ["AI guards and prompt injection", "aic-c10", "aic-c11", "aic-c13", "llmops-guardrails", "agentic-security", "sec-owasp-llm", "lock-c05"],
  ["Fine-tuning and choosing a model", "aic-c07", "aic-c08", "aic-c09", "aic-c24", "azure-models", "rag-vs-long-context"],
  ["Sign-in, second steps and passkeys", "lock-c01", "sec-oauth-flows", "sec-entra-authz"],
  ["Who may see what: authorisation", "lock-c04", "sec-entra-authz", "sec-owasp-web-api", "atl-c11"],
  ["Tokens, signatures and encryption", "lock-c06", "sec-tokens"],
  ["Threat modelling", "lock-c12", "sec-threat-modeling"],
  ["Alarms that people trust", "lock-c10", "sre-burn-rate"],
  ["Caching", "sd-caching", "net-http-resilience", "arch-data-workflow-patterns"],
  ["Code structure inside one app", "atl-c03", "dp-layered-hexagonal-clean", "dp-modular-monolith-ddd"],
  ["Decision records", "atl-c01", "ea-adr-rfc", "ea-templates", "dl-arch-review"],
  ["Finding new work at a client", "win-radar", "daily-client-ideas-to-projects", "win-business-case", "win-account"],
  ["Working with clients and stakeholders", "dl-clients", "daily-stakeholder-management", "daily-difficult-conversations"],
  ["Leading a team", "dl-team", "daily-coaching-mentoring", "daily-team-conflict", "ea-leading-influence"],
  ["Batch, stream and lakehouse", "atl-c16", "de-elt-medallion", "sd-data-pipelines"],
  ["Web page rendering and micro-frontends", "atl-c13", "react-architecture", "ng-ssr"],
  ["Shapes of AI applications", "atl-c17", "azure-project-types", "arch-ai-integration", "aic-c25"],
  ["Choosing a pattern", "arch-decision-matrix", "dp-selection-matrix", "dp-cheatsheet", "atl-c19", "atl-cards"],
];

(() => {
  const V = "20261325a";
  const label = { done: "Done", progress: "In progress", planned: "Planned" };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const icon = (id) => `<svg width="18" height="18" class="ic" aria-hidden="true"><use href="/assets/img/icons.svg?v=${V}#${id}"/></svg>`;
  // Chapters with a short film (film.js and films/<slug>.js are loaded when you open one)
  const FILMS = { "atl-c08": "🐓", "atl-c09": "🪁", "atl-c10": "🚢", "atl-c14": "🐒", "atl-c16": "🦜", "lock-c01": "🚌", "lock-c03": "🧵", "lock-c08": "🗄️", "lock-c11": "🍪", "aic-c21": "🦜", "sc-s1-c1": "👟", "arch-cqrs": "🏟️", "sd-case-flash-sale": "🧥", "atl-c01": "🕰️", "atl-c02": "🧦", "atl-c03": "🐈", "atl-c04": "🚪", "atl-c05": "🍋", "atl-c06": "🐪", "atl-c07": "🔑", "atl-c11": "🪣", "atl-c12": "🖊️", "atl-c13": "🐓", "atl-c15": "🐃", "atl-c17": "📮", "atl-c18": "✂️", "atl-c19": "🐎", "lock-c02": "🥒", "lock-c04": "🗃️", "lock-c05": "🌶️", "lock-c06": "🐊", "lock-c07": "🐶", "lock-c09": "🦆", "lock-c10": "🔔", "lock-c12": "🐘", "aic-c01": "🎠", "aic-c02": "💒", "aic-c03": "🌼", "aic-c04": "🍱", "aic-c05": "⚖️", "aic-c06": "🥄", "aic-c07": "🚜", "aic-c08": "🐃", "aic-c09": "👍", "aic-c10": "🔐", "aic-c11": "🐫", "aic-c12": "🐐", "aic-c13": "🛡️", "aic-c14": "🗣️", "aic-c15": "🥛", "aic-c16": "🚉", "aic-c17": "☂️", "aic-c18": "🍬", "aic-c19": "🐴", "aic-c20": "🍱", "aic-c22": "✂️", "aic-c23": "🐈", "aic-c24": "🎀", "aic-c25": "🧳", "aic-c26": "🫙", "sc-s1-c2": "👟", "sc-s1-c3": "🪔", "sc-s1-c4": "☎️", "sc-s1-c5": "📦", "sc-s1-c6": "🗝️", "sc-s2-c1": "🍲", "sc-s2-c2": "🍃", "sc-s2-c3": "🎞️", "sc-s2-c4": "💬", "sc-s2-c5": "🏆", "sc-s2-c6": "🚪", "sd-case-url-shortener": "🧣", "sd-case-news-feed": "🧶", "sd-case-chat": "📬", "sd-case-video": "⏳", "sd-case-proximity": "📍", "sc-s3-c1": "🦆", "sc-s3-c2": "📸", "sc-s3-c3": "🔔", "sc-s3-c4": "💂", "sc-s3-c5": "💒", "sc-s3-c6": "🏞️", "arch-resilience": "👨‍🍳", "arch-data-workflow-patterns": "📮", "arch-change-scale-patterns": "🌳", "arch-ai-integration": "🍽️", "arch-monolith-layered": "🏠", "arch-microservices": "🏪", "arch-event-driven": "📣", "arch-serverless": "💡", "arch-gateway-bff": "💌", "sc-s4-c1": "🛏️", "sc-s4-c2": "🥡", "sc-s4-c3": "🍛", "sc-s4-c4": "🟠", "sc-s4-c5": "🏏", "sc-s4-c6": "📖", "sc-s5-c1": "💸", "sc-s5-c2": "🔢", "sc-s5-c3": "🪙", "sc-s5-c4": "🍚", "sc-s5-c5": "🚆", "sc-s5-c6": "🕛", "perf-m01-q20": "🏦 One cashier on salary day", "perf-m02-q102": "🛒 The till with the shortest queue", "perf-m03-q122": "🚧 Twenty booths, one small bridge", "perf-m04-q197": "🔔 The bell every sixty seconds", "perf-m05-q210": "🏨 Twenty-three books for one guest", "perf-m06-q283": "💊 The wrong answer card", "perf-m07-q325": "🛂 The queue that shrinks slowly", "perf-m07-q353": "🚪 The half-closed shop door", "perf-m08-q381": "⏱️ Finished before the start", "perf-m09-q407": "📖 One page, sixty-four guests", "perf-m09-q423": "☎️ The fastest sorry in town", "perf-m10-q458": "🔦 The room with 140 torches", "perf-m10-q496": "🏏 One stall for all the fans", "sa-m01-q4": "🍱 The label on the lunch box", "sa-m02-q66": "🎛️ Two hands on one fan", "sa-m03-q109": "🌉 Three villages, one bridge", "sa-m04-q183": "📒 The old order book is back", "sa-m05-q203": "🥟 Please give back the samosas", "sa-m06-q282": "🔖 The lost bookmark", "sa-m07-q333": "📌 The notice that wouldn't leave", "sa-m08-q362": "🎫 Next window, please", "sa-m09-q401": "🍽️ The kitchen full of waiters", "sa-m10-q487": "💈 Sixteen barbers, three queues", "sa-m11-q534": "🚉 The board that was right", "sa-m12-q584": "🙏 After you, please", "sa-m13-q628": "🎟️ Seventy days of numbers left", "sa-m14-q658": "🏫 One blackboard for 3,000 votes", "sa-m15-q714": "🎨 Every house is blue", "sa-m16-q786": "🗺️ Two maps, one ruler", "sa-m17-q808": "🕰️ The day with 23 hours", "sa-m18-q879": "🔑 The keys are inside the house", "sa-m19-q927": "🌱 The gardener who puts everything back", "sa-m20-q954": "🌀 The fan that still turns", "agentic-interview-tier3-q55": "📬 140 letters before breakfast", "az-interview-tier3-q52": "🏠 The spare house", "azs-interview-tier3-q45": "🔌 Lights on, nobody home", "db-interview-tier3-q45": "🛺 The driver with the new map", "de-interview-tier3-q55": "🗞️ The newspaper that came twice", "ea-interview-tier3-q43": "🍲 Two aunts, one dish", "fin-interview-tier3-q54": "🍭 Three zeros too many", "k8s-interview-tier3-q40": "🛄 The suitcase at midnight", "llmops-interview-tier3-q53": "🚕 The meter ran all weekend", "messaging-interview-principal-q46": "🚰 One full sink", "net-interview-tier3-q52": "🚑 The ambulance lane", "rag-interview-tier3-q46": "🧂 Nobody touched the salt", "sd-interview-tier3-q44": "🎭 The light goes out on one stage", "sec-interview-tier3-q56": "🌶️ The spice packet that was called back", "services-interview-principal-q49": "🎼 The conductor who plays everything", "sre-interview-tier3-q48": "💧 The tap that dripped for three days", "ng-interview-tier3-q55": "📜 The old menu card", "dp-interview-principal-q58": "💍 All the jewellery at once", "daily-case-studies-architect-case1": "🍉 Green outside, red inside", "daily-case-studies-architect-case2": "☕ The tea that got cold", "daily-case-studies-architect-case3": "🍅 One new knife, one rule", "daily-case-studies-real-world-case2": "🗝️ Many spare keys, one closed door", "daily-case-studies-real-world-case4": "💡 Eight lamps, one forgotten", "perf-m10-q464": "📦 The paper mountain", "agentic-deploy-sre-war2": "🔔 The storm that cost more than the outage", "agentic-small-team-war2": "🦜 The bot that called itself", "agentic-requirements-war1": "📖 The 40-page spec nobody read", "az-bcdr-war1": "🚌 The failover that worked and lost the morning", "az-cost-war1": "🪣 The NAT Gateway that paid twice", "az-load-balancing-war1": "🎂 The health probe that loved the homepage", "db-concurrency-war1": "🐐 The NOLOCK that counted twice", "db-postgres-mvcc-war1": "🧹 The cleanup job that made it worse", "db-cosmos-partitioning-war1": "🎫 The 18% that was 100%", "de-elt-medallion-war1": "🍲 Black Friday counted twice", "de-quality-governance-war1": "🐕 The gate that cried wolf", "de-spark-internals-war1": "💒 The guest who bought everything", "dp-gateway-bff-war1": "📞 The 27 calls", "dp-saga-war2": "📮 The release that arrived before the hold", "dp-modular-monolith-ddd-war1": "💌 The confirmation for an order that never existed", "ea-adr-rfc-war2": "🧲 Sixty ADRs in a month", "ea-finops-war1": "🏋️ The Reservation nobody could use", "ea-what-is-war2": "🚧 The review queue that created the risk", "fin-ledger-war1": "🐷 The yen customer who got rich", "fin-security-master-war1": "📬 The six-week warning nobody read", "fin-portfolio-nav-war2": "🟠 The lot that sold twice", "k8s-autoscaling-war1": "🚣 The HPA and the wrong pods", "k8s-pod-lifecycle-war1": "🏪 The readiness probe that stopped checkout", "k8s-networking-war1": "🏠 The service CIDR and the warehouses", "llmops-llm-judge-war1": "🍛 The judge that graded its own homework", "llmops-finops-war3": "📅 The prompt that stopped caching", "llmops-rag-eval-war1": "📋 Groundedness 4.8, customers furious", "messaging-delivery-war2": "🍳 60 pods, 8 sessions", "messaging-schemas-war1": "🚦 The enum that became free text", "messaging-choosing-war1": "🚕 The bill nobody saw coming", "net-http-resilience-war1": "🚪 The 64-fold evening", "net-async-memory-war1": "🍽️ The 14-second Tuesday", "net-testing-war4": "🐓 The clock change Sunday", "ng-forms-war1": "🪰 The German decimal point", "ng-state-war1": "🛗 The cart that cancelled itself", "ng-signals-war2": "🏏 The counter that stopped at 37", "rag-chunking-war1": "🧵 The price list with no prices", "rag-ingestion-war1": "🐘 The 6,800 invisible invoices", "rag-memory-security-war2": "💈 The cache that ignored the badge", "react-effects-war2": "⏰ Thirty timers", "react-forms-war2": "👶 Two Drops from one click", "react-performance-war1": "📻 The video that kept playing sound", "sd-multi-region-war2": "👟 The “last” sneakers, sold twice", "sd-scaling-war1": "🪟 The autoscale that flapped all night", "sd-coordination-war1": "👴 The machine that travelled back in time", "sec-managed-identity-war1": "🎨 The 403 that fixed itself", "sec-entra-authz-war1": "🪴 The admin who left, and the app that stayed", "sec-zero-trust-war2": "👰 The guard that blocked the payouts", "services-data-war1": "📰 The cache with yesterday's prices", "services-messaging-war1": "🌉 The message that froze one order", "services-observability-war3": "👕 The dashboard that everyone trusted", "sre-slos-war2": "🏞️ The average that hid a problem", "sre-incident-command-war1": "🎻 The leader who took the keyboard", "sre-pillars-war2": "👨‍🍳 The green CPU", "arch-decision-matrix": "🧰 2", "arch-story": "🎟️ 2", "az-cheatsheet": "🎫 2", "az-governance-policy": "🚚 2", "az-hierarchy-alz": "🚰 2", "az-hub-spoke": "🤝 2", "az-iac": "🧂 2", "az-interview-tier1": "🔑 2", "az-interview-tier2": "🛺 2", "az-ops-hybrid": "🪴 2", "az-private-endpoints-dns": "📒 2", "az-story": "🏏 2", "azs-ai-data": "🗝️ 2", "azs-chooser": "🛋️ 2", "azs-compute": "🏠 2", "azs-databases": "🧺 2", "azs-integration": "🔔 2", "azs-interview-tier1": "🪪 2", "azs-interview-tier2": "☎️ 2", "azs-networking": "🚪 2", "azs-observability-devops": "🧵 2", "azs-security": "🐕 2", "azs-storage": "🧥 2", "azs-story": "🫙 2", "sd-caching": "🥖 2", "sd-consistency": "👟 2", "sd-data-pipelines": "🧩 2", "sd-interview-framework": "✂️ 2", "sd-interview-tier1": "🏦 2", "sd-interview-tier2": "🔑 2", "sd-load-balancing": "🛒 2", "sd-networking": "🍪 2", "sd-numbers": "🚌 2", "sd-replication-sharding": "🎡 2", "sd-resilience": "📞 2", "sd-storage-engines": "🥛 2", "sd-story": "🍞 2", "dp-cheatsheet": "☂️ 2", "dp-claim-check-async": "🧥 2", "dp-cqrs-event-sourcing": "📒 2", "dp-geode-stamps": "🏦 2", "dp-interview-junior": "🍕 2", "dp-interview-senior": "🍱 2", "dp-layered-hexagonal-clean": "🔌 2", "dp-ops-security": "🛎️ 2", "dp-resilience": "☎️ 2", "dp-selection-matrix": "🎒 2", "dp-sharding-index-static": "📚 2", "dp-sidecar-ambassador": "🛵 2", "dp-story": "🍳 2", "dp-strangler-acl": "🌉 2", "rag-agentic-graphrag": "🚕 2", "rag-cheatsheet": "🍅 2", "rag-context-engineering": "👵 2", "rag-embeddings-indexes": "💺 2", "rag-fundamentals": "📖 2", "rag-hybrid-rerank": "💊 2", "rag-interview-tier1": "🧮 2", "rag-interview-tier2": "📬 2", "rag-llm-internals": "🎲 2", "rag-multimodal-latency": "🛗 2", "rag-story": "🍛 2", "rag-tool-calling": "🍽️ 2", "rag-vs-long-context": "📰 2", "db-cheatsheet": "👓 2", "db-cloud-migrations": "🐠 2", "db-cosmos-modeling": "🍱 2", "db-execution-plans": "🥚 2", "db-indexing": "📖 2", "db-interview-tier1": "🥭 2", "db-interview-tier2": "🎬 2", "db-postgres-scale": "🚲 2", "db-schema-migrations": "🪜 2", "db-storage-internals": "📷 2", "db-story": "🏟️ 2", "azure-agents": "💰 2", "azure-api-calls": "✉️ 2", "azure-beyond-text": "👓 2", "azure-big-picture": "🎂 2", "azure-capstone": "🏊 2", "azure-embeddings": "🗺️ 2", "azure-how-ai-thinks": "🦜 2", "azure-models": "🍲 2", "azure-production": "📝 2", "azure-project-types": "⛵ 2", "azure-prompt-engineering": "💇 2", "azure-rag-patterns": "🚲 2", "azure-rag-search": "📖 2", "azure-semantic-search": "🍅 2", "azure-tokens-cost": "🧳 2", "azure-workbench": "📱 2", "k8s-aks-vs-aca": "🍳 2", "k8s-cheatsheet": "🔦 2", "k8s-containers": "🎭 2", "k8s-control-plane": "🥁 2", "k8s-gitops": "🪑 2", "k8s-ingress-gateway": "🌉 2", "k8s-interview-tier1": "🚦 2", "k8s-interview-tier2": "🐈 2", "k8s-secrets-config": "🪞 2", "k8s-security": "🚢 2", "k8s-stateful-storage": "🏖️ 2", "k8s-story": "🐘 2", "messaging-dapr-keda": "🪣 2", "messaging-failures": "🧳 2", "messaging-interview-foundational": "✍️ 2", "messaging-interview-production": "🚲 2", "messaging-kafka": "🔖 2", "messaging-operations": "🛁 2", "messaging-outbox": "💌 2", "messaging-rabbitmq": "📮 2", "messaging-service-bus": "📕 2", "messaging-story": "💊 2", "messaging-why": "💈 2", "agentic-change-roi": "👕 2", "agentic-coding": "🪣 2", "agentic-context": "📌 2", "agentic-enterprise": "🕳️ 2", "agentic-evals": "🏀 2", "agentic-interview-tier1": "🎂 2", "agentic-interview-tier2": "📏 2", "agentic-legacy": "💡 2", "agentic-scorecard": "☂️ 2", "agentic-security": "💌 2", "agentic-stack": "🥪 2", "agentic-story": "🪁 2", "agentic-testing-review": "🪞 2", "agentic-what-is": "🚲 2", "services-breaking-monolith": "🧶 2", "services-compute": "🐄 2", "services-deployments": "🌶️ 2", "services-gateways": "🪧 2", "services-interview-junior": "📰 2", "services-interview-senior": "✉️ 2", "services-monolith": "🛁 2", "services-resilience": "🛗 2", "services-scale": "🥤 2", "services-security": "👛 2", "services-story": "👶 2", "net-aspire": "🎺 2", "net-aspnetcore": "🪥 2", "net-azure-devops": "💯 2", "net-azure-sdk-identity": "📣 2", "net-cheatsheet": "🧦 2", "net-efcore": "🥄 2", "net-hosting-aot": "🎹 2", "net-interview-tier1": "🛍️ 2", "net-interview-tier2": "♟️ 2", "net-modern-dotnet": "🏃 2", "net-story": "🦷 2", "sec-cheatsheet": "🥖 2", "sec-devsecops": "🥜 2", "sec-interview-tier1": "🌶️ 2", "sec-interview-tier2": "🎓 2", "sec-oauth-flows": "🏊 2", "sec-owasp-llm": "📝 2", "sec-owasp-web-api": "👔 2", "sec-story": "🪜 2", "sec-threat-modeling": "⛺ 2", "sec-tokens": "🎟️ 2", "react-a11y-design-system": "🚪 2", "react-architecture": "🧊 2", "react-azure-deploy": "🍽️ 2", "react-cheatsheet": "📏 2", "react-components": "💡 2", "react-context-state": "📢 2", "react-custom-hooks": "🍰 2", "react-how-it-works": "🚕 2", "react-interview-practical": "👩‍🍳 2", "react-interview-tier1": "🧥 2", "react-interview-tier2": "✉️ 2", "react-interview-tier3": "🥾 2", "react-refs": "📓 2", "react-routing": "🔖 2", "react-security": "🔑 2", "react-server-components": "🪑 2", "react-server-state": "🚆 2", "react-state": "📸 2", "react-story": "🎒 2", "react-testing": "🚨 2", "sre-async-tracing": "🧦 2", "sre-azure-monitor": "🔔 2", "sre-burn-rate": "🍬 2", "sre-cheatsheet": "⏳ 2", "sre-interview-tier1": "🌶️ 2", "sre-interview-tier2": "🔘 2", "sre-kql": "🍞 2", "sre-otel": "📹 2", "sre-postmortems-chaos": "🏺 2", "sre-story": "🏪 2", "llmops-agent-eval": "🌳 2", "llmops-cheatsheet": "⚖️ 2", "llmops-cicd-gates": "🎸 2", "llmops-golden-datasets": "🚘 2", "llmops-governance": "🥚 2", "llmops-guardrails": "👕 2", "llmops-interview-tier1": "🚆 2", "llmops-interview-tier2": "🎤 2", "llmops-story": "🕰️ 2", "llmops-telemetry": "🚿 2", "llmops-why": "💐 2", "de-adf-orchestration": "🚨 2", "de-cheatsheet": "🧂 2", "de-delta-streaming": "📒 2", "de-interview-tier1": "🥚 2", "de-interview-tier2": "📚 2", "de-oltp-ingestion": "🍽️ 2", "de-story": "🕰️ 2", "de-vector-pipelines": "🏷️ 2", "de-warehouse-showdown": "💡 2", "ng-a11y-i18n": "🚪 2", "ng-azure-deploy": "🚏 2", "ng-change-detection": "🐓 2", "ng-cheatsheet": "🌡️ 2", "ng-di": "🐷 2", "ng-directives-pipes": "🐟 2", "ng-http": "🧅 2", "ng-interview-practical": "📻 2", "ng-interview-tier1": "🐑 2", "ng-interview-tier2": "🏋️ 2", "ng-mental-model": "🩺 2", "ng-micro-frontends": "🧦 2", "ng-migration": "📺 2", "ng-routing": "🐈 2", "ng-rxjs": "🌳 2", "ng-ssr": "🪛 2", "ng-story": "👞 2", "ng-templates": "👔 2", "ng-testing": "🪂 2", "fin-cheatsheet": "🍪 2", "fin-compliance": "🏢 2", "fin-interview-tier1": "👛 2", "fin-interview-tier2": "🐷 2", "fin-matching-engine": "🎫 2", "fin-payments": "👦 2", "fin-rebalancing-risk": "🚿 2", "fin-risk-settlement": "🧅 2", "fin-story": "🥛 2", "fin-trading-anatomy": "🏔️ 2", "ea-build-buy": "🧊 2", "ea-capabilities": "🎂 2", "ea-cheatsheet": "🛂 2", "ea-data-ai": "🐕 2", "ea-exec-communication": "🚒 2", "ea-governance": "🏊 2", "ea-interview-tier1": "🪑 2", "ea-interview-tier2": "🍦 2", "ea-leading-influence": "🪟 2", "ea-story": "🌳 2", "ea-tech-strategy": "🎩 2", "ea-templates": "🐴 2", "daily-articulate": "🧸 2", "daily-client-ideas-to-projects": "🍨 2", "daily-coaching-mentoring": "👟 2", "daily-difficult-conversations": "👖 2", "daily-feedback": "🥬 2", "daily-influence-negotiation": "🍋 2", "daily-introduce-change-team": "🍳 2", "daily-introduce-yourself": "🎬 2", "daily-jargon": "🥔 2", "daily-meetings-updates": "🚌 2", "daily-presence-habits": "🥤 2", "daily-speaking-clearly": "⚽ 2", "daily-stakeholder-management": "🕺 2", "daily-start-here": "🥞 2", "daily-team-conflict": "🍉 2", "aic-story": "🎤 2", "sc-story": "🌳 2", "atl-scenarios-1": "🍬 2", "atl-scenarios-2": "🍚 2", "atl-story": "🐐 2", "lock-scenarios": "📔 2", "lock-story": "🔋 2", "rag-chunking": "😂 2", "rag-ingestion": "🐐 2", "rag-memory-security": "🎁 2", "react-effects": "🕯️ 2", "react-forms": "📝 2", "react-performance": "🍽️ 2", "sd-coordination": "⚓ 2", "sd-multi-region": "🧤 2", "sd-scaling": "⌚ 2", "sec-entra-authz": "🛁 2", "sec-managed-identity": "🐕 2", "sec-zero-trust": "📸 2", "services-data": "👗 2", "services-messaging": "📻 2", "services-observability": "🐜 2", "sre-incident-command": "🛋️ 2", "sre-pillars": "🐈 2", "sre-slos": "😴 2", "agentic-deploy-sre": "⛵ 2", "agentic-requirements": "🖌️ 2", "agentic-small-team": "🥗 2", "az-bcdr": "📞 2", "az-cost": "🚌 2", "az-load-balancing": "📒 2", "db-concurrency": "✏️ 2", "db-cosmos-partitioning": "👞 2", "db-postgres-mvcc": "📰 2", "de-elt-medallion": "👵 2", "de-quality-governance": "🥄 2", "de-spark-internals": "🎻 2", "dp-gateway-bff": "✉️ 2", "dp-modular-monolith-ddd": "🚪 2", "dp-saga": "💍 2", "ea-adr-rfc": "🛏️ 2", "ea-finops": "🥛 2", "ea-what-is": "🍎 2", "fin-ledger": "📒 2", "fin-portfolio-nav": "📸 2", "fin-security-master": "👶 2", "k8s-autoscaling": "🚌 2", "k8s-networking": "🛏️ 2", "k8s-pod-lifecycle": "💈 2", "llmops-finops": "👞 2", "llmops-llm-judge": "🐩 2", "llmops-rag-eval": "🎂 2", "messaging-choosing": "🎬 2", "messaging-delivery": "🐕 2", "messaging-schemas": "🍲 2", "net-async-memory": "📮 2", "net-http-resilience": "📱 2", "net-testing": "🧸 2", "ng-forms": "👩‍🏫 2", "ng-signals": "🎨 2", "ng-state": "👵 2", "dl-arch-review": "📐 2", "dl-backlog": "🍛 2", "dl-cases": "🔔 2", "dl-clients": "🪙 2", "dl-code-review": "💌 2", "dl-distributed": "🏃 2", "dl-flow": "🛵 2", "dl-governance": "🍉 2", "dl-interview": "🪑 2", "dl-lifecycle": "🚰 2", "dl-measures": "🍂 2", "dl-method": "💒 2", "dl-release": "🚙 2", "dl-rescue": "🧑‍🍳 2", "dl-scrum": "🍲 2", "dl-story": "🚌 2", "dl-team": "🍞 2", "dl-ux-review": "📺 2", "win-account": "🌿 2", "win-architect": "🎹 2", "win-business-case": "☕ 2", "win-cases": "💃 2", "win-contracts": "📸 2", "win-estimate-case": "🚌 2", "win-estimate": "🚗 2", "win-handover": "👩‍⚕️ 2", "win-interview": "🛺 2", "win-orals": "🍲 2", "win-pricing": "🎂 2", "win-promises": "🍞 2", "win-qualify": "🥾 2", "win-radar": "🗑️ 2", "win-response": "🫙 2", "win-rfx": "🌻 2", "win-story": "🍱 2" };
  // One film for a whole page ("atl-c08"), or for one question or case on it ("perf-m10-q464": "🚆 Title of the film")
  const films = () => Object.entries(FILMS).map(([id, v]) => {
    const part = bySlug.has(id) ? "" : (id.match(/-(q\d+|case\d+|war\d+)$/) || [""])[0], x = bySlug.get(part ? id.slice(0, -part.length) : id), n = part.replace(/\D/g, "");
    if (!x) return null;
    return { id, x, icon: v.split(" ")[0], title: part ? v.slice(v.indexOf(" ") + 1) : x.title.replace(/^(Ch(apter)?|Case( study)?) \d+ · /, ""), n: +n, min: part[1] === "w" || (!part && / 2$/.test(v)) ? 2 : 3, head: !part ? null : part[1] === "w" ? /^h-(production-)?war-stories/ : part[1] === "q" ? new RegExp(`^h-q${n}-`) : new RegExp(`^h-case-(study-)?${n}-`),
      small: part[1] === "w" ? "Story" : part ? (part[1] === "q" ? "Question " : "Case ") + n : (x.title.match(/^(Ch(apter)?|Case( study)?) \d+/) || ["Film"])[0].replace(/^Ch /, "Chapter "), tab: part[1] === "w" ? { id: "war", title: "War stories" } : part[1] === "q" ? { id: "interview", title: "Interview prep" } : x.track };
  }).filter(Boolean);
  // The row of films on the home page: one course at a time; the films of all interview pages share one tab
  const filmRow = (id) => {
    const xs = films(), at = (t) => t.id === "war" ? 100 : t.id === "interview" ? 99 : SHELVES.findIndex((s) => s.id === t.shelf) + TRACKS.indexOf(t) / 1000, ts = [...new Map(xs.map((f) => [f.tab.id, f.tab])).values()].sort((a, b) => at(a) - at(b)), on = ts.find((t) => t.id === id) || ts[0], name = (t) => esc(t.title.replace(/^The /, ""));
    return `<div class="film-tabs">${ts.map((t) => `<button type="button" data-films="${t.id}" aria-pressed="${t === on}">${name(t)} <em>${xs.filter((f) => f.tab.id === t.id).length}</em></button>`).join("")}</div>
          <div class="film-row" tabindex="0" role="region" aria-label="Short films: ${name(on)}">${xs.filter((f) => f.tab.id === on.id).sort((a, b) => TRACKS.indexOf(a.x.track) - TRACKS.indexOf(b.x.track) || a.x.track.topics.indexOf(a.x) - b.x.track.topics.indexOf(b.x) || a.n - b.n).map((f) => `<a class="film-card" href="#${f.x.slug}" data-film="${f.id}"><i aria-hidden="true">${f.icon}</i><b>${esc(f.title)}</b><small>▶ ${f.min} min · ${esc(on.id === "interview" || on.id === "war" ? f.x.track.title.replace(/^The /, "") : f.small)}</small></a>`).join("")}</div>`;
  };
  // "Watch the film": below the head of the page, or below the heading of its question
  const filmButtons = (x, pane, prose) => {
    films().filter((f) => f.x === x).forEach((f) => {
      const at = f.head ? [...prose.querySelectorAll("h2, h3")].find((h) => f.head.test(h.id)) : pane.querySelector(".note-head");
      if (at) at.insertAdjacentHTML("afterend", `<button type="button" class="film-btn" data-slug="${f.id}"><i aria-hidden="true">▶</i><b>Watch the film <em>${f.min} min</em></b><span>${f.min === 2 && !f.head ? "The idea of this chapter, told at the tea stall, with one decision for you." : f.min === 2 ? `“${esc(f.title)}”: one of these stories, told at the tea stall, with one decision for you.` : f.head ? `This ${f.small.split(" ")[0].toLowerCase()} as a short story, with one decision for you. It shows the answer.` : "The whole story, with one decision for you. It shows the ending."}</span></button>`);
    });
    const b = filmNext && pane.querySelector(`.film-btn[data-slug="${filmNext}"]`); filmNext = "";
    if (b) { b.scrollIntoView({ block: "center" }); b.click(); }
  };
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-films]"); if (b) { const s = b.closest("section"), h = s.querySelector("h2").outerHTML + s.querySelector(".ov-sub").outerHTML; s.innerHTML = h + filmRow(b.dataset.films); s.querySelector(`[data-films="${b.dataset.films}"]`).focus({ preventScroll: true }); } });
  let filmNext = "";                                   // a film card on the home page: open the chapter, then its film
  const script = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = `${src}?v=${V}`; s.onload = ok; s.onerror = no; document.head.append(s); });
  // Mock interviews and labs (practice.js) are loaded when a page needs them
  let practiceP = null;
  const practice = () => practiceP || (practiceP = (async () => {
    window.LabPracticeKit = { esc, icon, store, detail, bySlug, V, logDay, comeBack: (k) => { cards[k] = { b: 0, d: dayNo() + 1, t: Date.now() }; saveCards(); } };
    await script("practice.js"); return window.LabPractice;
  })().catch((e) => { practiceP = null; throw e; }));
  document.addEventListener("click", (e) => { const a = e.target.closest(".film-card"); if (a) filmNext = a.dataset.film; });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".film-btn"); if (!b || b.disabled) return;
    b.disabled = true;
    try { if (!window.LabFilm) await script("film.js"); if (!window.LabFilm.films[b.dataset.slug]) await script(`films/${b.dataset.slug}.js`); window.LabFilm.open(b.dataset.slug, (bySlug.get(b.dataset.slug) || films().find((f) => f.id === b.dataset.slug)).title); }
    catch (err) { b.querySelector("span").textContent = "The film couldn't be loaded. Please try again."; }
    b.disabled = false;
  });
  const kebab = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  // Index every topic by slug
  const bySlug = new Map();
  TRACKS.forEach((t) => t.topics.forEach((x) => {
    x.slug = x.md || kebab(x.title);
    x.track = t;
    bySlug.set(x.slug, x);
  }));
  const all = [...bySlug.values()];

  /* ---------- Your reading progress (kept in this browser only) ---------- */
  const store = {
    get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  let readSet = store.get("lab-read", {});        // slug -> time it was read
  let recent = store.get("lab-recent", []);       // [{ s: slug, p: 0..1 scrolled, t: time }]
  const isRead = (slug) => !!readSet[slug];       // "done": only ever set by you
  let pos = store.get("lab-pos", null);           // slug -> { p: 0..1, h: heading you stopped at, t: time }
  if (!pos) pos = Object.fromEntries(recent.map((r) => [r.s, { p: r.p, h: "", t: r.t }]));
  const chapters = (t) => t.topics.filter((z) => z.md);
  const doneIn = (t) => chapters(t).filter((z) => isRead(z.slug)).length;
  const paths = PATHS.map((p) => ({ ...p, steps: p.steps.filter((x) => bySlug.has(x)) })).filter((p) => p.steps.length);
  const pathById = new Map(paths.map((p) => [p.id, p]));
  const markTree = () => {
    tree.querySelectorAll("a[data-slug]").forEach((a) => a.classList.toggle("read", isRead(a.dataset.slug)));
    tree.querySelectorAll("[data-tick]").forEach((t) => {
      const on = isRead(t.dataset.tick);
      t.setAttribute("aria-pressed", on);
      t.title = on ? "Done. Click to mark as not done" : "Mark as done";
    });
    tree.querySelectorAll(".grp").forEach((g) => {
      const t = TRACKS.find((z) => z.id === g.dataset.track), r = doneIn(t);
      g.querySelector(":scope > summary em").textContent = r ? `${r}/${chapters(t).length}` : t.topics.length;
    });
  };
  // Keep every "done" button on the open page in step
  const syncDone = () => {
    if (!shown) return;
    const on = isRead(shown);
    document.querySelectorAll(".read-btn, .done-big").forEach((b) => {
      b.classList.toggle("on", on);
      b.textContent = on ? (b.classList.contains("done-big") ? "✓ Done · click to undo" : "✓ Done") : "Mark as done";
    });
  };
  const setRead = (slug, on) => {
    if (on) { readSet[slug] = Date.now(); logDay(slug); } else delete readSet[slug];
    store.set("lab-read", readSet);
    markTree();
    syncDone();
  };
  const touch = (slug, p, h, f) => {
    const t = Date.now();
    recent = [{ s: slug, p, t }, ...recent.filter((r) => r.s !== slug)].slice(0, 8);
    pos[slug] = { p, h, f, t };                   // f: how far down in the open part
    logDay(slug);
    store.set("lab-recent", recent);
    store.set("lab-pos", pos);
  };
  // The chapter you were on last and have not finished
  const lastOpen = () => Object.entries(pos).filter(([s, v]) => bySlug.has(s) && !isRead(s) && v.p > 0.02).sort((a, b) => b[1].t - a[1].t);
  const nextUnread = (p) => p.steps.find((x) => !isRead(x)) || p.steps[0];
  let resumeP = null;                             // set when "Resume" is clicked

  const tree = document.getElementById("tree");
  const detail = document.getElementById("detail");
  const q = document.getElementById("q");
  const empty = document.getElementById("empty");
  const body = document.body;
  const sideBtn = document.querySelector(".side-btn");

  /* ---------- Left panel: tracks and their topics ---------- */
  const item = (t, x) => `<li><a href="#${x.slug}" data-slug="${x.slug}" data-find="${esc((x.title + " " + x.desc + " " + (x.group || "") + " " + t.title).toLowerCase())}">
          <i class="dot-s ${x.status}" title="${label[x.status]}"></i>${esc(x.title)}</a>${x.md ? `<button type="button" class="tick" data-tick="${x.slug}" aria-label="Done: ${esc(x.title)}"></button>` : ""}</li>`;
  // Consecutive topics with the same group become one collapsible sub-section
  const items = (t) => {
    let html = "";
    for (let i = 0; i < t.topics.length; ) {
      const g = t.topics[i].group;
      if (!g) { html += item(t, t.topics[i++]); continue; }
      const run = [];
      while (i < t.topics.length && t.topics[i].group === g) run.push(t.topics[i++]);
      html += `<li class="sub"><details class="sub-grp">
        <summary><span>${esc(g)}</span><em>${run.length}</em></summary>
        <ul>${run.map((x) => item(t, x)).join("")}</ul></details></li>`;
    }
    return html;
  };
  const grp = (t) => `
    <details class="grp" data-track="${t.id}">
      <summary>${icon(t.icon)}<span>${esc(t.title)}</span><em>${t.topics.length}</em></summary>
      <ul>${items(t)}</ul>
    </details>`;
  tree.innerHTML = `<a class="home-link" href="#">${icon("layers")}Home · reading paths</a><a class="home-link me-link" href="#me">${icon("cap")}My learning<em id="me-badge"></em></a><a class="home-link prac-link" href="#practise">${icon("cycle")}Practise today<em id="prac-badge"></em></a><a class="home-link px-link" href="#mock">${icon("users")}Mock interviews</a><a class="home-link px-link" href="#labs">${icon("code")}Hands-on labs</a>` + SHELVES.map((sh) => {
    const ts = TRACKS.filter((t) => t.shelf === sh.id);
    return ts.length ? `<div class="shelf" data-shelf="${sh.id}"><p class="shelf-h">${esc(sh.title)}</p>${ts.map(grp).join("")}</div>` : "";
  }).join("") + TRACKS.filter((t) => !SHELVES.some((sh) => sh.id === t.shelf)).map(grp).join("");

  markTree();
  tree.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tick]");
    if (t) setRead(t.dataset.tick, !isRead(t.dataset.tick));
  });
  const setSide = (open) => {
    body.classList.toggle("side-open", open);
    sideBtn.setAttribute("aria-expanded", open);
  };
  sideBtn.addEventListener("click", () => setSide(!body.classList.contains("side-open")));
  document.querySelector(".scrim").addEventListener("click", () => setSide(false));

  /* ---------- Search ---------- */
  const filter = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    tree.querySelectorAll(".grp").forEach((g) => {
      let n = 0;
      g.querySelectorAll("li:not(.sub)").forEach((li) => {
        const a = li.firstElementChild;
        // While search results are showing, the tree also lists every page that has a result
        const hit = words.every((w) => a.dataset.find.includes(w)) || (!!hitPages && hitPages.q === q.value.trim() && hitPages.set.has(a.dataset.slug));
        li.hidden = !hit;
        if (hit) n++;
      });
      // A sub-section shows only while one of its topics is visible
      g.querySelectorAll("li.sub").forEach((s) => {
        const any = [...s.querySelectorAll("li")].some((li) => !li.hidden);
        s.hidden = !any;
        if (words.length && any) s.firstElementChild.open = true;
      });
      g.hidden = n === 0;
      if (words.length && n) g.open = true;
      // Clearing the search folds everything back, except the open page's own sections
      if (!words.length) {
        const active = g.querySelector("a.on");
        g.open = !!active;
        g.querySelectorAll(".sub-grp").forEach((d) => { d.open = !!(active && d.contains(active)); });
      }
      shown += n;
    });
    tree.querySelectorAll(".shelf").forEach((sh) => { sh.hidden = ![...sh.querySelectorAll(".grp")].some((g) => !g.hidden); });
    empty.hidden = shown > 0;
  };
  q.addEventListener("input", filter);
  q.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      // Enter opens the top result once results for these words are showing, otherwise searches now
      clearTimeout(typing);
      const top = detail.querySelector(".hit-link");
      const now = decodeURIComponent(location.hash.slice(8).replace(/\+/g, " "));
      if (top && location.hash.startsWith("#search/") && now === q.value.trim()) { pendingQ = top.dataset.q; top.click(); setSide(false); }
      else { goSearch(); setSide(false); }
    } else if (e.key === "ArrowDown") {
      const top = detail.querySelector(".hit-link");
      if (top) { e.preventDefault(); top.focus(); }
    } else if (e.key === "Escape") { q.value = ""; filter(); q.blur(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== q && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault(); q.focus();
    }
  });

  /* ---------- Right panel ---------- */
  const status = (s) => `<span class="status ${s}">${label[s]}</span>`;

  const share = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  const notes = all.filter((x) => x.md);
  const trackCard = (t) => {
    const ns = t.topics.filter((x) => x.md);
    const r = ns.filter((x) => isRead(x.slug)).length;
    const start = r && r < ns.length ? ns.find((x) => !isRead(x.slug)) : ns[0] || t.topics[0];
    return `<a class="ov-card" href="#${start.slug}">
            <div class="ov-top"><div class="ti">${icon(t.icon)}</div>${t.level ? `<span class="lvl">${esc(t.level)}</span>` : ""}</div>
            <h3>${esc(t.title)}</h3><p>${esc(t.blurb)}</p>
            <div class="bar"><span style="width:${share(r, ns.length)}%"></span></div>
            <small>${ns.length} pages${r ? ` · ${r} done` : ""}${r && r < ns.length ? ` · next: ${esc(start.title)}` : ""}</small></a>`;
  };
  const pathCard = (p) => {
    const r = p.steps.filter(isRead).length;
    const go = r === 0 ? "Start" : r === p.steps.length ? "Read again" : "Continue";
    return `<a class="path-card" href="#path/${p.id}">
        <div class="ov-top"><div class="ti">${icon(p.icon)}</div><span class="lvl">${p.steps.length} steps</span></div>
        <h3>${esc(p.title)}</h3><p>${esc(p.blurb)}</p>
        <div class="bar"><span style="width:${share(r, p.steps.length)}%"></span></div>
        <small>${r ? `${r} of ${p.steps.length} done · ` : ""}<b>${go} ›</b></small></a>`;
  };

  const overview = () => {
    document.title = "Learning Lab | Hem Singh";
    const read = notes.filter((x) => isRead(x.slug)).length;
    const cont = recent.filter((r) => bySlug.has(r.s) && !isRead(r.s)).slice(0, 3), last = store.get("lab-last", null);
    detail.innerHTML = `
      <div class="pane">
        <p class="kicker">Personal notebook</p>
        <h1>Learning <span class="grad">Lab</span></h1>
        <p class="lead">Every track is one company's story: a real-feeling crisis first, then how it works, the fix on Azure and the interview questions it prepares you for. Pick a reading path, or browse the shelves below.</p>
        <div class="lab-stats">
          <div><b>${TRACKS.length}</b>tracks</div><div><b>${notes.length}</b>pages</div>
          <div><b>${paths.length}</b>reading paths</div><a class="stat-link" href="#me"><b>${read}</b>chapters done ›</a>
        </div>
        ${last && last.h ? `<a class="resume-here" href="${esc(last.h)}">▶ Go on where you stopped: <b>${esc(last.t)}</b></a>` : ""}
        ${cont.length ? `<section class="ov-sec"><h2>Continue reading</h2><div class="cont-list">${cont.map((r) => {
          const x = bySlug.get(r.s);
          return `<a class="cont" href="#${x.slug}" data-resume="${r.p}"><span class="cont-t">${icon(x.track.icon)}<span><small>${esc(x.track.title)}</small>${esc(x.title)}</span></span>
            <span class="cont-p"><i style="width:${Math.round(r.p * 100)}%"></i></span><em>${Math.round(r.p * 100)}% · Resume ›</em></a>`;
        }).join("")}</div></section>` : ""}
        <section class="ov-sec"><h2>Speak and build</h2><p class="ov-sub">You remember what you say and do, not only what you read.</p>
          <div class="ov-grid px-two"><a class="px-card" href="#mock"><b>${icon("users")}Mock interviews</b><span>An interviewer asks, you answer aloud against the clock, then you compare with a good answer.</span></a>
            <a class="px-card" href="#labs"><b>${icon("code")}Hands-on labs</b><span>Repair real code, SQL and configuration in the browser. The page checks your work.</span></a></div></section>
        <section class="ov-sec"><h2>Short films</h2><p class="ov-sub">A whole story in three minutes, with voices and one decision for you.</p>
          ${filmRow()}</section>
        <section class="ov-sec"><h2>Not sure where to start? Follow a path</h2>
          <p class="ov-sub">Short routes across tracks, in reading order. Your place is remembered in this browser.</p>
          <div class="ov-grid">${paths.map(pathCard).join("")}</div></section>
        ${SHELVES.map((sh) => {
          const ts = TRACKS.filter((t) => t.shelf === sh.id);
          return ts.length ? `<section class="ov-sec"><h2>${esc(sh.title)}</h2><p class="ov-sub">${esc(sh.blurb)}</p>
            <div class="ov-grid">${ts.map(trackCard).join("")}</div></section>` : "";
        }).join("")}
        <p class="ov-foot">Tick a chapter as done from the left panel, the chapter page or My learning. Progress stays in this browser only.${read ? ` <button type="button" class="reset-read">Reset my progress</button>` : ""}</p>
      </div>`;
    detail.querySelectorAll("[data-resume]").forEach((a) => a.addEventListener("click", () => { resumeP = +a.dataset.resume; }));
    const rr = detail.querySelector(".reset-read");
    if (rr) rr.addEventListener("click", () => {
      if (!confirm("Clear the chapters you've marked as done and your reading history in this browser?")) return;
      readSet = {}; recent = []; pos = {}; store.set("lab-pos", pos); store.set("lab-read", readSet); store.set("lab-recent", recent); store.set("lab-path", null); picks = {}; store.set("lab-picks", picks);
      markTree(); overview();
    });
  };

  const showPath = (p) => {
    shown = null;
    document.title = `${p.title} | Learning Lab`;
    const r = p.steps.filter(isRead).length;
    const nx = nextUnread(p);
    detail.innerHTML = `
      <div class="pane">
        <p class="crumb">${icon(p.icon)}Reading path</p>
        <h1>${esc(p.title)}</h1>
        <p class="lead">${esc(p.blurb)}</p>
        <div class="path-head"><div class="bar"><span style="width:${share(r, p.steps.length)}%"></span></div>
          <small>${r} of ${p.steps.length} done</small>
          <a class="btn-go" href="#${nx}" data-path="${p.id}">${r === 0 ? "Start reading" : r === p.steps.length ? "Read again" : "Continue"} ›</a></div>
        <ol class="path-steps">${p.steps.map((sl, i) => {
          const x = bySlug.get(sl);
          return `<li class="${isRead(sl) ? "done" : ""}${sl === nx && r < p.steps.length ? " next" : ""}"><a href="#${sl}" data-path="${p.id}">
            <span class="n">${isRead(sl) ? "✓" : i + 1}</span>
            <span class="st"><small>${esc(x.track.title)}</small><b>${esc(x.title)}</b><em>${esc(x.desc)}</em></span></a></li>`;
        }).join("")}</ol>
        <p class="ov-foot"><a href="#">‹ All paths and tracks</a></p>
      </div>`;
    detail.querySelectorAll("[data-path]").forEach((a) => a.addEventListener("click", () => store.set("lab-path", p.id)));
  };

  /* ---------- Full-screen viewer for diagrams and images ---------- */
  const zoomIcon = `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;

  /* ---------- Official Azure icons inside flowchart diagrams ----------
     Any flowchart box whose label names an Azure service gets that service's
     official icon (Microsoft Azure architecture icons, see icons/azure/NOTICE.md)
     above the name. The earliest service named in a label wins. */
  const AZ_ICONS = [
    [/Foundry Agent Service|Agent Service/, "foundry-agent-service"],
    [/Foundry IQ/, "foundry-iq"],
    [/Foundry Models/, "foundry-models"],
    [/Azure OpenAI/, "azure-openai"],
    [/Foundry Local/, "foundry-local"],
    [/Microsoft Foundry|AI Foundry|\bFoundry\b(?! Tools| Local)/, "foundry"],
    [/Foundry Tools|AI Services|Cognitive Services/, "ai-services"],
    [/Content Safety|Prompt Shields/, "content-safety"],
    [/Document Intelligence|Content Understanding|Form Recognizer/, "document-intelligence"],
    [/AI Speech|Speech service|Speech SDK|Voice Live/, "speech"],
    [/AI Vision|Computer Vision/, "vision"],
    [/AI Language|Language service/, "language"],
    [/Translator/, "translator"],
    [/Video Indexer/, "video-indexer"],
    [/Azure Machine Learning|Azure ML\b/, "machine-learning"],
    [/AI Search|Cognitive Search/, "ai-search"],
    [/Bot Service/, "bot-service"],
    [/AI Gateway/, "ai-gateway"],
    [/Front Door/, "front-door"],
    [/Application Gateway for Containers/, "app-gateway-containers"],
    [/Application Gateway|App Gateway/, "app-gateway"],
    [/Traffic Manager/, "traffic-manager"],
    [/Azure DNS|DNS zone/, "dns"],
    [/Load Balancer/, "load-balancer"],
    [/Azure Firewall/, "firewall"],
    [/NAT Gateway/, "nat"],
    [/[Pp]rivate [Ee]ndpoint/, "private-endpoint"],
    [/Private Link/, "private-link"],
    [/\bVNet\b|Virtual Network/, "vnet"],
    [/\bWAF\b/, "waf"],
    [/API Management|\bAPIM\b/, "apim"],
    [/Web PubSub/, "web-pubsub"],
    [/SignalR/, "signalr"],
    [/Notification Hubs?/, "notification-hubs"],
    [/Communication Services/, "communication-services"],
    [/Container Apps?\b|\bACA\b/, "container-apps"],
    [/\bAKS\b|Kubernetes Service/, "aks"],
    [/Container Registry|\bACR\b/, "container-registry"],
    [/Container Instances|\bACI\b/, "container-instances"],
    [/Static Web Apps/, "static-web-apps"],
    [/App Service/, "app-service"],
    [/Azure Functions|Durable Functions|Function App|Flex Consumption/, "functions"],
    [/Logic Apps/, "logic-apps"],
    [/Azure Batch/, "batch"],
    [/VM Scale Sets?|Virtual Machine Scale Sets?|Scale Sets?|\bVMSS\b/, "vmss"],
    [/Virtual Machines?(?! Scale)|\bVMs?\b(?! Scale)/, "vm"],
    [/Service Bus/, "service-bus"],
    [/Event Hubs?/, "event-hubs"],
    [/Event Grid/, "event-grid"],
    [/Azure Storage Queues?|Storage Queues?|Queue Storage/, "storage-queue"],
    [/Cosmos DB/, "cosmos-db"],
    [/Azure SQL Managed Instance|SQL Managed Instance/, "sql-managed-instance"],
    [/Azure SQL|SQL Database|Hyperscale/, "sql-database"],
    [/PostgreSQL/, "postgresql"],
    [/Managed Instance for Apache Cassandra/, "cassandra"],
    [/Managed Redis|Cache for Redis|\bRedis\b/, "managed-redis"],
    [/Blob|ADLS|Data Lake Storage/, "blob"],
    [/Storage account|Azure Storage|Table Storage/, "storage"],
    [/Stream Analytics/, "stream-analytics"],
    [/Databricks/, "databricks"],
    [/Data Factory/, "data-factory"],
    [/Data Explorer|\bADX\b/, "data-explorer"],
    [/Synapse/, "synapse"],
    [/Key Vault/, "key-vault"],
    [/[Mm]anaged [Ii]dentit/, "managed-identity"],
    [/External ID/, "external-id"],
    [/Application Insights|App Insights/, "app-insights"],
    [/Log Analytics/, "log-analytics"],
    [/Azure Monitor/, "monitor"],
    [/Grafana/, "grafana"],
    [/App Configuration/, "app-configuration"],
    [/Azure Maps/, "maps"],
    [/Load Testing/, "load-testing"],
    [/Chaos Studio/, "chaos-studio"],
    [/Defender/, "defender"],
    [/Sentinel/, "sentinel"],
    [/Azure Policy/, "policy"],
    [/Cost Management/, "cost-management"],
    [/Site Recovery|Recovery Services/, "recovery-vault"],
    [/Azure DevOps/, "azure-devops"],
  ];
  const AZ_PEOPLE = [
    [/^(Users?|Customers?|Clients?|Shoppers|Viewers|Riders?|Creators?)$/i, "users"],
    [/^(Web browser|Browser)$/i, "browser"],
    [/^(Mobile apps?|Mobile)$/i, "mobile"],
  ];
  const azIconFor = (label) => {
    const plain = label.replace(/<[^>]+>/g, " ");
    const first = label.split(/<br\s*\/?>/i)[0].replace(/<[^>]+>/g, "").trim();
    for (const [re, slug] of AZ_PEOPLE) if (re.test(first)) return slug;
    let best = null;
    for (const [re, slug] of AZ_ICONS) {
      const m = re.exec(plain);
      if (m && (!best || m.index < best.at || (m.index === best.at && m[0].length > best.len))) best = { at: m.index, len: m[0].length, slug };
    }
    return best && best.slug;
  };
  const withAzureIcons = (src) => {
    if (!/^\s*(flowchart|graph)\b/.test(src)) return src;
    return src.split("\n").map((line) => {
      if (/^\s*(subgraph|classDef|class |style |click |linkStyle|%%)/.test(line)) return line;
      return line.replace(/(\b[\w-]+\s*)(\[\[|\[\(|\(\[|\(\(|\[\/|\[\\|\{\{|\[|\(|\{|>)"([^"]*)"/g, (all, id, open, label) => {
        if (/<img/i.test(label)) return all;
        const slug = azIconFor(label);
        if (!slug) return all;
        return `${id}${open}"<img src='icons/azure/${slug}.svg' width='40' height='40' alt=''/><br/>${label}"`;
      });
    }).join("\n");
  };

  function figure(name, onZoom) {
    const fig = document.createElement("div");
    fig.className = "figure";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "zoom-btn";
    btn.innerHTML = `${zoomIcon}Enlarge`;
    btn.setAttribute("aria-label", `Open "${name}" full screen`);
    btn.addEventListener("click", () => (onZoom ? onZoom() : openViewer(fig.querySelector("img, svg"), name)));
    fig.appendChild(btn);
    return fig;
  }

  const viewer = document.getElementById("viewer");
  const stage = viewer.querySelector(".viewer-stage");
  const inner = viewer.querySelector(".viewer-inner");
  const pct = viewer.querySelector(".pct");
  let scale = 1, natW = 0, natH = 0, lastFocus = null;

  const apply = () => {
    const el = inner.firstElementChild;
    if (!el) return;
    el.style.minWidth = 0;
    el.style.width = Math.round(natW * scale) + "px";
    el.style.height = Math.round(natH * scale) + "px";
    pct.textContent = Math.round(scale * 100) + "%";
  };
  const fit = () => {
    // Fit to the screen width so text stays readable; tall diagrams scroll down
    const w = stage.clientWidth - 48;
    scale = Math.max(0.2, Math.min(w / natW, 2.5));
    apply();
  };
  const zoom = (f) => { scale = Math.min(6, Math.max(0.2, scale * f)); apply(); };

  function openViewer(src, name) {
    if (!src) return;
    const copy = src.cloneNode(true);
    if (src.tagName.toLowerCase() === "svg") {
      const vb = src.viewBox && src.viewBox.baseVal;
      natW = vb && vb.width ? vb.width : src.getBoundingClientRect().width;
      natH = vb && vb.height ? vb.height : src.getBoundingClientRect().height;
      copy.removeAttribute("style");
      copy.removeAttribute("width");
      copy.removeAttribute("height");
    } else {
      natW = src.naturalWidth || src.width;
      natH = src.naturalHeight || src.height;
    }
    inner.replaceChildren(copy);
    viewer.querySelector(".title").textContent = name;
    lastFocus = document.activeElement;
    viewer.hidden = false;
    fit();
    viewer.querySelector("[data-z=close]").focus();
  }
  const closeViewer = () => {
    viewer.hidden = true;
    inner.replaceChildren();
    if (lastFocus) lastFocus.focus();
  };

  viewer.querySelector(".viewer-bar").addEventListener("click", (e) => {
    const z = e.target.closest("button")?.dataset.z;
    if (z === "in") zoom(1.25);
    else if (z === "out") zoom(0.8);
    else if (z === "fit") fit();
    else if (z === "real") { scale = 1; apply(); }
    else if (z === "close") closeViewer();
  });
  document.addEventListener("keydown", (e) => {
    if (viewer.hidden) return;
    if (e.key === "Escape") closeViewer();
    else if (e.key === "+" || e.key === "=") zoom(1.25);
    else if (e.key === "-") zoom(0.8);
    else if (e.key === "0") fit();
  });
  stage.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoom(e.deltaY < 0 ? 1.1 : 0.9);
  }, { passive: false });
  // Drag to move around a zoomed diagram
  let drag = null;
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") return;
    drag = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop };
    stage.classList.add("drag");
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    stage.scrollLeft = drag.l - (e.clientX - drag.x);
    stage.scrollTop = drag.t - (e.clientY - drag.y);
  });
  window.addEventListener("pointerup", () => { drag = null; stage.classList.remove("drag"); });
  window.addEventListener("resize", () => { if (!viewer.hidden) fit(); });

  let shown = null, hitPages = null;
  /* ---------- Keyword search across every note ----------
     search-index.json (built by build-search-index.py) holds every h2/h3 section of every
     note: its heading, a short summary and the technical terms it uses. It loads the first
     time someone searches. Results live at #search/<words>, so Back returns to them. */
  const enc = (s) => encodeURIComponent(s).replace(/%20/g, "+");
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const words = (s) => s.toLowerCase().replace(/[“”"]/g, " ").split(/\s+/).filter((w) => w.length > 1 || /\d/.test(w));
  const qNum = (s) => { const m = s.trim().match(/^q\s*(\d{1,4})$/i); return m ? +m[1] : null; };
  const markRe = (ws) => ws.length ? new RegExp(`(${ws.map(reEsc).sort((a, b) => b.length - a.length).join("|")})`, "gi") : null;
  const marked_ = (text, re) => re ? esc(text).replace(re, "<mark>$1</mark>") : esc(text);
  const shortHead = (h) => { const m = h.match(/^(Q\d+)\./); return m ? m[1] : (h.length > 34 ? h.slice(0, 32) + "…" : h); };

  let IDX = null;
  const loadIndex = () => IDX || (IDX = fetch(`search-index.json?v=${V}`).then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then((d) => {
    const rows = [];
    // Each page itself is searchable by its title and description
    all.forEach((x) => rows.push({ x, lvl: 1, h: x.title, sum: x.desc, terms: "", id: null }));
    d.s.forEach(([pi, lvl, h, sum, terms]) => {
      const x = bySlug.get(d.p[pi]);
      if (x) rows.push({ x, lvl, h, sum, terms, id: "h-" + (kebab(h) || "section") });
    });
    rows.forEach((r) => {
      r.lh = r.h.toLowerCase(); r.ls = r.sum.toLowerCase(); r.lt = r.terms.toLowerCase();
      r.lp = (r.x.title + " " + (r.x.group || "") + " " + r.x.track.title).toLowerCase();
    });
    return rows;
  }).catch((e) => { IDX = null; throw e; }));

  const find = (rows, query) => {
    const n = qNum(query);
    if (n != null) return rows.filter((r) => r.lvl > 1 && r.h.startsWith(`Q${n}.`)).map((r) => ({ r, score: 100 }));
    const ws = words(query);
    if (!ws.length) return [];
    const phrase = ws.length > 1 ? ws.join(" ") : null;
    const out = [];
    for (const r of rows) {
      let score = 0, ok = true;
      for (const w of ws) {
        let s = 0;
        if (r.lh.includes(w)) s += 10 + (new RegExp(`(^|[^a-z0-9])${reEsc(w)}`).test(r.lh) ? 4 : 0);
        if (r.lt.includes(w)) s += 4;
        if (r.ls.includes(w)) s += 3;
        if (!s && r.lp.includes(w)) s = 1;
        if (!s) { ok = false; break; }
        score += s;
      }
      if (!ok) continue;
      if (phrase && r.lh.includes(phrase)) score += 15;
      else if (phrase && r.ls.includes(phrase)) score += 6;
      if (r.lvl === 1) score += 3;
      out.push({ r, score });
    }
    return out.sort((a, b) => b.score - a.score);
  };

  // Group hits by page, best page first
  const groupHits = (hits) => {
    const groups = new Map();
    hits.forEach((h) => {
      const k = h.r.x.slug;
      if (!groups.has(k)) groups.set(k, { x: h.r.x, hits: [] });
      groups.get(k).hits.push(h);
    });
    return [...groups.values()];
  };

  const hitHtml = (r, re, ws, q) => {
    const href = r.id ? `#${r.x.slug}/${r.id}` : `#${r.x.slug}`;
    const why = r.terms ? r.terms.split(" ").filter((t) => ws.some((w) => t.toLowerCase().includes(w))).slice(0, 5) : [];
    return `<li><a class="hit-link" href="${href}" data-q="${esc(q)}">
      <span class="r-h">${r.lvl === 1 ? icon("book") : ""}${marked_(r.h, re)}</span>
      ${r.sum ? `<span class="r-s">${marked_(r.sum, re)}</span>` : ""}
      ${why.length ? `<span class="r-t">Mentions ${why.map((t) => `<code>${marked_(t, re)}</code>`).join(" ")}</span>` : ""}</a></li>`;
  };

  const PER = 4, PAGES = 30;
  const renderHits = (box, groups, q, limit) => {
    const ws = qNum(q) != null ? [] : words(q);
    const re = markRe(ws);
    box.innerHTML = groups.slice(0, limit).map((g, gi) => `
      <section class="rg">
        <a class="rg-head" href="#${g.x.slug}">${icon(g.x.track.icon)}<span>${esc(g.x.track.title)}</span><b>${esc(g.x.title)}</b><em>${g.hits.length}</em></a>
        <ol>${g.hits.slice(0, PER).map((h) => hitHtml(h.r, re, ws, q)).join("")}</ol>
        ${g.hits.length > PER ? `<button type="button" class="rg-more" data-g="${gi}">Show ${g.hits.length - PER} more on this page</button>` : ""}
      </section>`).join("")
      + (groups.length > limit ? `<button type="button" class="more-pages">Show more pages (${groups.length - limit} left)</button>` : "");
    box.querySelectorAll(".rg-more").forEach((b) => b.addEventListener("click", () => {
      b.previousElementSibling.innerHTML = groups[+b.dataset.g].hits.map((h) => hitHtml(h.r, re, ws, q)).join("");
      b.remove();
    }));
    const more = box.querySelector(".more-pages");
    if (more) more.addEventListener("click", () => renderHits(box, groups, q, limit + PAGES));
  };

  // Full-text pass: reads every note (or one track's notes) and finds sections the index missed
  const texts = new Map();
  const sectionsOf = (src) => {
    src = src.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").replace(/```mermaid[\s\S]*?```/g, "");
    const out = []; let cur = { h: null, lines: [] }, fence = false;
    src.split("\n").forEach((line) => {
      if (line.startsWith("```")) fence = !fence;
      const m = !fence && line.match(/^#{2,3} (.+)$/);
      if (m) { out.push(cur); cur = { h: m[1].replace(/`/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*/g, ""), lines: [] }; }
      else cur.lines.push(line);
    });
    out.push(cur);
    return out.map((s) => ({ h: s.h, text: s.lines.join(" ").replace(/`|\*\*|^>\s?/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim() }));
  };
  const deepSearch = async (q, track, seen, box, status) => {
    const ws = words(q);
    if (!ws.length) return;
    const re = markRe(ws);
    const pages = all.filter((x) => x.md && (!track || x.track.id === track));
    let done = 0, found = 0;
    const queue = [...pages];
    const worker = async () => {
      while (queue.length) {
        const x = queue.shift();
        let src = texts.get(x.md);
        if (src == null) {
          if (isCv(x)) src = "";                    // locked: not searched
          else try { const r = await fetch(`notes/${x.md}.md`); src = r.ok ? await r.text() : ""; } catch (e) { src = ""; }
          texts.set(x.md, src);
        }
        const hits = [];
        sectionsOf(src).forEach((s) => {
          const lt = s.text.toLowerCase();
          if (!ws.every((w) => lt.includes(w) || (s.h || "").toLowerCase().includes(w))) return;
          const id = s.h ? "h-" + (kebab(s.h) || "section") : null;
          if (seen.has(`${x.slug}/${id}`) || (s.h && /^(sources|how each answer is built)$/i.test(s.h))) return;
          const at = Math.max(0, lt.indexOf(ws[0]) - 80);
          const snip = (at ? "…" : "") + s.text.slice(at, at + 220) + "…";
          hits.push({ r: { x, lvl: s.h ? 3 : 1, h: s.h || x.title, sum: snip, terms: "", id } });
        });
        if (hits.length) {
          found += hits.length;
          box.insertAdjacentHTML("beforeend", `<section class="rg">
            <a class="rg-head" href="#${x.slug}">${icon(x.track.icon)}<span>${esc(x.track.title)}</span><b>${esc(x.title)}</b><em>${hits.length}</em></a>
            <ol>${hits.map((h) => hitHtml(h.r, re, ws, q)).join("")}</ol></section>`);
        }
        status.textContent = `Read ${++done} of ${pages.length} notes · ${found} more section${found === 1 ? "" : "s"} found`;
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    status.textContent = `Full text searched: ${pages.length} notes, ${found} more section${found === 1 ? "" : "s"} found.`;
  };

  const showSearch = async (query) => {
    shown = null;
    const st = history.state || {};
    document.title = `${query ? `Search: ${query}` : "Search"} | Learning Lab`;
    detail.innerHTML = `<div class="pane search-pane">
      <p class="kicker">Search</p>
      <h1>${query ? `Results for <span class="grad">${esc(query)}</span>` : "Search the Learning Lab"}</h1>
      <p class="lead" id="s-sum">${query ? "Searching…" : "Type a word, a phrase, a product or a question number (for example <code>HttpClient</code>, <code>split queries</code> or <code>Q457</code>). Every heading, summary and technical term in every note is searched."}</p>
      <div class="chips" id="s-chips"></div>
      <div class="results" id="s-res"></div>
      <div class="deep" id="s-deep" hidden><button type="button" class="deep-btn">Search the full text of every note</button><span class="deep-st"></span>
        <p class="deep-hint">Slower: it reads each note, so use it when the quick results above don't have what you need.</p></div>
      <div class="results" id="s-deep-res"></div>
    </div>`;
    if (!query) return;
    let rows;
    try { rows = await loadIndex(); } catch (e) {
      detail.querySelector("#s-sum").textContent = "The search index couldn't load. Check your connection and try again.";
      return;
    }
    if (location.hash.slice(1).split("/")[0] !== "search") return;
    const hits = find(rows, query);
    hitPages = { q: query, set: new Set(hits.map((h) => h.r.x.slug)) };
    if (q.value.trim() === query) filter();
    const sum = detail.querySelector("#s-sum"), chipsBox = detail.querySelector("#s-chips"), res = detail.querySelector("#s-res");
    const byTrack = new Map();
    hits.forEach((h) => byTrack.set(h.r.x.track.id, (byTrack.get(h.r.x.track.id) || 0) + 1));
    let track = st.t && byTrack.has(st.t) ? st.t : null;
    const draw = () => {
      const shownHits = track ? hits.filter((h) => h.r.x.track.id === track) : hits;
      const groups = groupHits(shownHits);
      sum.innerHTML = hits.length
        ? `${shownHits.length} section${shownHits.length === 1 ? "" : "s"} on ${groups.length} page${groups.length === 1 ? "" : "s"}. Open one, then use <b>Back to results</b> (or your browser's Back) to return here.`
        : `Nothing in the headings, summaries or terms matches <b>${esc(query)}</b>. Try fewer or different words, or search the full text below.`;
      chipsBox.innerHTML = byTrack.size > 1 ? [`<button type="button" data-t="" class="${track ? "" : "on"}">All <em>${hits.length}</em></button>`]
        .concat(TRACKS.filter((t) => byTrack.has(t.id)).map((t) => `<button type="button" data-t="${t.id}" class="${track === t.id ? "on" : ""}">${esc(t.title)} <em>${byTrack.get(t.id)}</em></button>`)).join("") : "";
      renderHits(res, groups, query, PAGES);
      const deep = detail.querySelector("#s-deep");
      deep.hidden = qNum(query) != null;
      detail.querySelector("#s-deep-res").innerHTML = "";
      deep.querySelector(".deep-st").textContent = "";
      const btn = deep.querySelector(".deep-btn");
      btn.disabled = false;
      btn.onclick = () => {
        btn.disabled = true;
        const seen = new Set(shownHits.map((h) => `${h.r.x.slug}/${h.r.id}`));
        deepSearch(query, track, seen, detail.querySelector("#s-deep-res"), deep.querySelector(".deep-st"));
      };
    };
    chipsBox.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-t]");
      if (!b) return;
      track = b.dataset.t || null;
      history.replaceState({ ...(history.state || {}), t: track, y: 0 }, "");
      draw();
    });
    draw();
    if (st.y != null) detail.scrollTop = st.y;
  };

  // Typing in the box shows results as you go; only the first keystroke adds a history entry
  let typing;
  const goSearch = () => {
    const query = q.value.trim();
    const onSearch = location.hash.startsWith("#search");
    if (!query && !onSearch) return;
    const hash = `#search/${enc(query)}`;
    if (onSearch) { history.replaceState({ t: (history.state || {}).t }, "", hash); showSearch(query); }
    else location.hash = hash;
  };
  q.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(goSearch, 220); loadIndex().catch(() => {}); });
  q.addEventListener("focus", () => { loadIndex().catch(() => {}); });

  // Opening a result remembers the words, so the note can highlight them
  let pendingQ = null;
  detail.addEventListener("click", (e) => {
    const a = e.target.closest("a.hit-link");
    if (a) pendingQ = a.dataset.q;
  });
  // Arrow keys move through results
  detail.addEventListener("keydown", (e) => {
    if (!/Arrow(Down|Up)/.test(e.key) || !e.target.matches(".hit-link")) return;
    const links = [...detail.querySelectorAll(".hit-link")];
    const i = links.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
    if (i < 0) { q.focus(); e.preventDefault(); return; }
    if (links[i]) { links[i].focus(); e.preventDefault(); }
  });

  /* ---------- Search words highlighted in the open note, with a bar back to the results ---------- */
  const unmark = (root) => root.querySelectorAll("mark.hit").forEach((m) => m.replaceWith(...m.childNodes));
  const highlight = (root, query, noPhrase) => {
    const ws = qNum(query) != null ? [] : words(query);
    let re = markRe(ws);
    if (!re) return [];
    // Several words that also appear together: highlight the phrase, not every single word
    let usedPhrase = false;
    if (ws.length > 1 && !noPhrase) {
      const phrase = new RegExp(`(${ws.map(reEsc).join("\\s+")})`, "gi");
      if (phrase.test(root.textContent)) { re = phrase; usedPhrase = true; }
      phrase.lastIndex = 0;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => n.parentElement.closest(".figure, .mermaid, .toc, mark, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => {
      if (!re.test(n.data)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      n.data.replace(re, (m, g, at) => {
        frag.append(n.data.slice(last, at));
        const mk = document.createElement("mark");
        mk.className = "hit";
        mk.textContent = m;
        frag.append(mk);
        last = at + m.length;
      });
      frag.append(n.data.slice(last));
      n.replaceWith(frag);
    });
    const marks = [...root.querySelectorAll("mark.hit")];
    // The phrase may only occur split across formatting; fall back to the single words
    return !marks.length && usedPhrase ? highlight(root, query, true) : marks;
  };

  const searchBar = (pane, prose, query, section) => {
    pane.querySelector(".sbar")?.remove();
    unmark(prose);
    pane.dataset.q = query || "";
    pane.classList.toggle("has-sbar", !!query);
    if (!query) return;
    const marks = highlight(prose, query);
    const bar = document.createElement("div");
    bar.className = "sbar";
    bar.innerHTML = `<button type="button" class="sb-back">${icon("arrow-left")}<span>Back to results</span></button>
      <span class="sb-q">“${esc(query)}”</span>
      <span class="sb-n"></span>
      <button type="button" class="sb-prev" aria-label="Previous match">‹</button>
      <button type="button" class="sb-next" aria-label="Next match">›</button>
      <button type="button" class="sb-x" aria-label="Clear highlights">✕</button>`;
    pane.prepend(bar);
    const n = bar.querySelector(".sb-n");
    // Opened at a section: the first match from that heading on is the current one
    let cur = -1;
    const h = section && document.getElementById(section);
    if (h) cur = marks.findIndex((m) => h.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (cur >= 0) marks[cur].classList.add("cur");
    const show = () => {
      n.textContent = !marks.length ? "no matches in the text" : cur >= 0 ? `${cur + 1} of ${marks.length}` : `${marks.length} match${marks.length === 1 ? "" : "es"}`;
    };
    const go = (d) => {
      if (!marks.length) return;
      marks[cur]?.classList.remove("cur");
      cur = (cur + d + marks.length) % marks.length;
      marks[cur].classList.add("cur");
      marks[cur].scrollIntoView({ block: "center" });
      show();
    };
    show();
    if (!marks.length) bar.querySelectorAll(".sb-n, .sb-prev, .sb-next").forEach((el) => el.remove());
    bar.querySelector(".sb-prev")?.addEventListener("click", () => go(-1));
    bar.querySelector(".sb-next")?.addEventListener("click", () => go(1));
    bar.querySelector(".sb-x").addEventListener("click", () => {
      history.replaceState({ ...(history.state || {}), q: null }, "");
      searchBar(pane, prose, null);
    });
    bar.querySelector(".sb-back").addEventListener("click", () => {
      if ((history.state || {}).fromSearch) history.back();
      else location.hash = `#search/${enc(query)}`;
    });
  };

  /* ---------- Finding your way around a long note: contents, previous / next, page links ---------- */
  const pageNav = (x, pane, prose) => {
    const heads = [...prose.querySelectorAll("h2, h3")].filter((h) => !/^(sources|how each answer is built)$/i.test(h.textContent.trim()));
    // Previous and next page in the same track (notes only)
    const list = x.track.topics.filter((t) => t.md);
    const i = list.indexOf(x);
    const prev = list[i - 1], next = list[i + 1];
    // Following a reading path: show where you are in it and the next step
    const ap = pathById.get(store.get("lab-path", null));
    const k = ap ? ap.steps.indexOf(x.slug) : -1;
    if (k >= 0) {
      const nx = ap.steps[k + 1] && bySlug.get(ap.steps[k + 1]);
      pane.insertAdjacentHTML("beforeend", `<div class="path-next"><p><a href="#path/${ap.id}">${icon(ap.icon)}${esc(ap.title)}</a><span>Step ${k + 1} of ${ap.steps.length}</span></p>
        ${nx ? `<a class="pn-go" href="#${nx.slug}"><small>Next in your path</small><span>${esc(nx.title)}</span><em>${esc(nx.track.title)}</em></a>` : `<a class="pn-go" href="#path/${ap.id}"><small>Path complete</small><span>Back to the path</span></a>`}</div>`);
    }
    pane.querySelector(".prose").insertAdjacentHTML("afterend", `<div class="done-box"><p><b>Finished this chapter?</b> Mark it done to track your progress.</p>
      <div><button type="button" class="done-big"></button>${next ? `<a class="done-next" href="#${next.slug}">Done, next chapter ›</a>` : ""}</div></div>`);
    pane.querySelector(".done-big").addEventListener("click", () => setRead(x.slug, !isRead(x.slug)));
    const dn = pane.querySelector(".done-next");
    if (dn) dn.addEventListener("click", () => setRead(x.slug, true));
    syncDone();
    if (prev || next) pane.insertAdjacentHTML("beforeend", `<nav class="pager" aria-label="Previous and next note">
      ${prev ? `<a class="pg-prev" href="#${prev.slug}"><small>Previous</small><span>${esc(prev.title)}</span></a>` : "<span></span>"}
      ${next ? `<a class="pg-next" href="#${next.slug}"><small>Next</small><span>${esc(next.title)}</span></a>` : ""}</nav>`);
    if (heads.length < 5) return;

    // Contents: h2 sections, each opening to its h3 entries
    const link = (h) => `<a href="#${x.slug}/${h.id}" data-id="${h.id}">${esc(h.textContent)}</a>`;
    let html = "", open = false;
    heads.forEach((h) => {
      if (h.tagName === "H2") { if (open) html += "</ul></li>"; html += `<li>${link(h)}<ul>`; open = true; }
      else html += open ? `<li>${link(h)}</li>` : `<li class="solo">${link(h)}</li>`;
    });
    if (open) html += "</ul></li>";
    html = html.replace(/<ul><\/ul>/g, "");
    const tocList = `<ul class="toc-list">${html}</ul>`;
    const toc = document.createElement("details");
    toc.className = "toc";
    toc.innerHTML = `<summary>On this page <em>${heads.length} sections</em></summary>${tocList}`;
    pane.querySelector(".note-head").after(toc);

    // Floating dock: previous / current / next section, and back to top
    const allSteps = heads.filter((h) => h.tagName === "H3").length >= 5 ? heads.filter((h) => h.tagName === "H3") : heads;
    let steps = allSteps;                          // story mode folds some of them away
    const onMode = () => { if (!pane.isConnected) return document.removeEventListener("lab-mode", onMode); steps = pane.matches(".story-mode, .st-on") ? heads.filter((h) => !hiddenNow(h)) : allSteps; onScroll(); };
    document.addEventListener("lab-mode", onMode);
    const dock = document.createElement("div");
    dock.className = "dock";
    dock.innerHTML = `<button type="button" class="dk-prev" aria-label="Previous section" title="Previous section (k)">‹</button>
      <button type="button" class="dk-cur" aria-haspopup="true" aria-expanded="false" title="Contents (c)">${icon("layers")}<span>Contents</span></button>
      <button type="button" class="dk-next" aria-label="Next section" title="Next section (j)">›</button>
      <button type="button" class="listen-btn dk-listen" aria-label="Listen from here" title="Listen from here">🎧</button>
      <button type="button" class="dk-zz" aria-label="I'm sleepy" title="I'm sleepy">😴</button>
      <button type="button" class="dk-top" aria-label="Back to top" title="Back to top">↑</button>
      <div class="toc-pop" hidden><p>On this page</p>${tocList}</div>`;
    pane.append(dock);
    const pop = dock.querySelector(".toc-pop"), cur = dock.querySelector(".dk-cur");
    const curLabel = cur.querySelector("span");
    const top = () => detail.getBoundingClientRect().top + (pane.classList.contains("has-sbar") ? 90 : 30);
    const at = () => { let k = -1; steps.forEach((h, j) => { if (h.getBoundingClientRect().top <= top() + 4) k = j; }); return k; };
    const setPop = (o) => {
      pop.hidden = !o; cur.setAttribute("aria-expanded", o);
      if (o) {
        const k = at(), id = k >= 0 ? steps[k].id : null;
        pop.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.id === id));
        pop.querySelector("a.on")?.scrollIntoView({ block: "center" });
      }
    };
    // Quick repeated clicks step from the last target, not from mid-scroll
    let target = -1, targetAt = 0;
    const step = (d) => {
      const k = Date.now() - targetAt < 800 ? target : at();
      target = Math.min(steps.length - 1, Math.max(0, k < 0 && d > 0 ? 0 : k + d));
      targetAt = Date.now();
      steps[target].scrollIntoView();
    };
    dock.querySelector(".dk-prev").addEventListener("click", () => step(-1));
    dock.querySelector(".dk-next").addEventListener("click", () => step(1));
    dock.querySelector(".dk-zz").addEventListener("click", () => LabStudy.sleepy());
    dock.querySelector(".dk-top").addEventListener("click", () => { detail.scrollTop = 0; });
    cur.addEventListener("click", () => setPop(pop.hidden));
    pop.addEventListener("click", (e) => { if (e.target.closest("a")) setPop(false); });
    document.addEventListener("click", (e) => { if (!pop.hidden && !dock.contains(e.target)) setPop(false); });
    let tick;
    const onScroll = () => {
      if (!dock.isConnected) return detail.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(tick);
      tick = requestAnimationFrame(() => {
        const k = at();
        curLabel.textContent = k >= 0 ? shortHead(steps[k].textContent) : "Contents";
        dock.classList.toggle("lifted", detail.scrollTop > 400);
      });
    };
    detail.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    dockKeys = { step, setPop, pop };
  };
  let dockKeys = null;
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey || !viewer.hidden) return;
    if (!dockKeys || !dockKeys.pop.isConnected) return;
    if (e.key === "j") dockKeys.step(1);
    else if (e.key === "k") dockKeys.step(-1);
    else if (e.key === "c") dockKeys.setPop(dockKeys.pop.hidden);
    else if (e.key === "Escape" && !dockKeys.pop.hidden) dockKeys.setPop(false);
  });

  /* ---------- Back and Forward come back to where you were reading ---------- */
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  let saveT;
  const saveY = () => { try { history.replaceState({ ...(history.state || {}), y: Math.round(detail.scrollTop), pt: window.LabStudy ? LabStudy.partNow() : null }, ""); } catch (e) { /* rate-limited */ } };
  detail.addEventListener("scroll", () => { clearTimeout(saveT); saveT = setTimeout(saveY, 250); }, { passive: true });
  // Reading progress: a thin bar under the top bar, "Continue reading" on the overview, and read at the end
  const rbar = document.createElement("div");
  rbar.className = "read-bar";
  rbar.innerHTML = "<span></span>";
  document.querySelector(".lab-top").append(rbar);
  let touchT, mark = () => {};
  const onRead = () => {
    const max = detail.scrollHeight - detail.clientHeight;
    const pn = shown && detail.querySelector(".pane"), in1 = shown && max > 200 ? Math.min(1, detail.scrollTop / max) : 0, p = pn && pn.through ? pn.through(in1) : in1;
    rbar.firstChild.style.width = `${Math.round(p * 100)}%`;
    if (!shown || !detail.querySelector(".prose svg, .prose p:not(.note-loading)")) return;
    const slug = shown;
    clearTimeout(touchT);
    mark = () => {
      mark = () => {}; clearTimeout(touchT);
      if (slug !== shown || p <= 0.02) return;
      const top = detail.getBoundingClientRect().top + 140;
      let h = "";
      for (const el of detail.querySelectorAll(".prose h2, .prose h3")) { if (el.getBoundingClientRect().top > top) break; h = el.textContent.trim(); }
      touch(slug, p, h, in1);
    };
    touchT = setTimeout(() => mark(), 400);
  };
  detail.addEventListener("scroll", onRead, { passive: true });
  window.addEventListener("hashchange", () => setTimeout(onRead, 50));
  document.addEventListener("click", (e) => { if (e.target.closest("a[href^='#']")) { clearTimeout(saveT); saveY(); } }, true);

  // You leave the tab, the app or the page: save the exact place now
  const keepNow = () => {
    clearTimeout(saveT); saveY(); onRead(); mark();
    try { sessionStorage.setItem("lab-y", JSON.stringify({ h: location.hash, y: history.state.y, pt: history.state.pt })); } catch (e) { /* private mode */ }
    if (/^#(mock|labs|practise)(\/|$)/.test(location.hash)) store.set("lab-last", { h: location.hash, t: document.title.split(" | ")[0], at: Date.now() });
    else if (shown) store.set("lab-last", null);
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) keepNow(); });
  window.addEventListener("pagehide", keepNow);

  let loadId = 0;
  /* ---------- Story chapters: an early guess, a decision to click, a closed ending and a short story mode ----------
     A chapter turns this on in its front matter: "guess: B" and "decide: A" name the right letters. */
  let picks = store.get("lab-picks", {});         // slug -> { d: letter, dr: 1 if right, g: letter, gr: 1 if right }
  const picked = (k) => Object.values(picks).filter((v) => v[k] != null);
  const IN_STORY = /^h-(previously-on-|[137]-|the-root-cause|phase-a-|saarthi-s-diary|key-takeaways)/;
  const hiddenNow = (el) => !!el.closest(".story-mode .prose > .long-only, .prose > .st-off");
  // A link or a search result can point into a part that is folded away
  const unfold = (el) => {
    const d = el.closest("details"); if (d) d.open = true;
    const pane = el.closest(".pane"); if (pane && pane.toPart) pane.toPart(el);
    if (pane && pane.setStory && hiddenNow(el)) pane.setStory(false);
  };
  const wordsIn = (el) => el.textContent.split(/\s+/).filter(Boolean).length;
  const choices = (x, prose, ul, kind, best, after) => {
    const letterOf = (el) => ((el.querySelector("strong") || el).textContent.trim().match(/^[ABC]\b/) || [""])[0];
    const lis = [...ul.children], msg = document.createElement("div");
    ul.classList.add("pick"); ul.dataset.kind = kind;
    msg.className = "pick-msg"; msg.setAttribute("role", "status");
    ul.after(msg);
    const textOf = (l) => { const c = lis.find((li) => letterOf(li) === l).cloneNode(true); c.querySelectorAll("button").forEach((b) => b.remove()); return c.textContent.trim().replace(/^[ABC]\.\s*/, ""); };
    const draw = () => {
      const p = (picks[x.slug] || {})[kind[0]];
      ul.classList.toggle("done", !!p);
      lis.forEach((li) => {
        const l = letterOf(li);
        li.classList.toggle("mine", l === p); li.classList.toggle("best", !!p && kind === "decide" && l === best);
      });
      const again = ` <button type="button" class="pick-again">Clear my choice</button>`;
      if (!p) msg.innerHTML = "";
      else if (kind === "guess") msg.innerHTML = `<p>Your guess is <b>${p}</b>. You'll see if you were right when the team finds the cause.${again}</p>`;
      else {
        const all = picked("d"), ok = all.filter((v) => v.dr).length;
        msg.innerHTML = `<p class="${p === best ? "ok" : "no"}">${p === best ? `<b>Good choice.</b> ${p} is the best one here.` : `You chose <b>${p}</b>. The best one here is <b>${best}</b>. The box below tells you why.`}${again}</p>
          <p class="pick-score">Your decisions so far: ${ok} of ${all.length} right</p>`;
      }
      after(p, textOf);
    };
    const choose = (l) => {
      const v = { ...(picks[x.slug] || {}) };
      if (l) { v[kind[0]] = l; v[kind[0] + "r"] = l === best ? 1 : 0; } else { delete v[kind[0]]; delete v[kind[0] + "r"]; }
      if (Object.keys(v).length) picks[x.slug] = v; else delete picks[x.slug];
      store.set("lab-picks", picks); if (l) logDay(x.slug); draw();
    };
    lis.forEach((li) => {
      const l = letterOf(li), b = document.createElement("button");
      b.type = "button"; b.className = "pick-btn"; b.textContent = `Choose ${l}`;
      const t = document.createElement("span"); t.className = "pick-text"; t.append(...li.childNodes);
      li.append(t, b);
      li.addEventListener("click", (e) => {
        if (ul.classList.contains("done") || e.target.closest("a") || String(getSelection())) return;
        choose(l); msg.querySelector("button").focus({ preventScroll: true });
        if (kind === "decide") { let d = msg; while (d && d.tagName !== "DETAILS") d = d.nextElementSibling; if (d) d.open = true; }
      });
    });
    msg.addEventListener("click", (e) => { if (e.target.closest(".pick-again")) { choose(null); lis[0].querySelector("button").focus({ preventScroll: true }); } });
    draw();
  };
  const storyTools = (x, pane, prose, meta, mins, direct) => {
    // The map of a series: the column that gives the causes away is closed, line by line
    prose.querySelectorAll("table").forEach((t) => {
      const c = [...t.querySelectorAll("thead th")].findIndex((h) => h.textContent.trim() === "What really happened");
      if (c >= 0) t.querySelectorAll("tbody tr").forEach((tr) => {
        const td = tr.cells[c], s = document.createElement("span"), b = document.createElement("button");
        s.className = "spoil"; s.hidden = true; s.append(...td.childNodes);
        b.type = "button"; b.className = "spoil-btn"; b.textContent = "Show the cause";
        b.addEventListener("click", () => { s.hidden = false; b.remove(); });
        td.append(b, s);
      });
    });
    if (!meta.decide) return;
    const nextUl = (el) => { while (el && el.tagName !== "UL") el = el.nextElementSibling; return el; };

    // 1. The ending: everything in "In short" before the case card
    const short = prose.querySelector("#h-in-short");
    if (short) {
      const els = [];
      for (let e = short.nextElementSibling; e && !/^(H2|TABLE)$/.test(e.tagName); e = e.nextElementSibling) if (!e.matches(".alert")) els.push(e);
      if (els.length && els[els.length - 1].tagName === "P" && /^This (card|table)/.test(els[els.length - 1].textContent)) els.pop();
      if (els.length) {
        const d = document.createElement("details");
        d.className = "reveal ending box box-short"; d.innerHTML = "<summary>Show the ending</summary>";
        const tip = [...prose.querySelectorAll(":scope > .box-short.alert")].pop();
        if (tip) tip.after(d); else els[0].before(d);
        d.append(...els);
        els.forEach((e) => e.classList.remove("box", "box-short", "box-last"));
        d.open = !!direct && !!d.querySelector("mark");
      }
    }

    // 2. The early guess, answered when the team finds the cause
    const gp = [...prose.querySelectorAll(":scope > p")].find((p) => /^Your guess\./.test(p.textContent)), cause = prose.querySelector("#h-the-root-cause");
    if (gp && cause) {
      const card = document.createElement("div"); card.className = "guess-card"; card.hidden = true;
      let end = cause; while (end.nextElementSibling && !/^H[23]$/.test(end.nextElementSibling.tagName)) end = end.nextElementSibling;
      end.after(card); gp.classList.add("guess-q");
      choices(x, prose, nextUl(gp), "guess", meta.guess, (p, textOf) => {
        card.hidden = !p;
        if (p) card.innerHTML = p === meta.guess ? `<b>🎯 You guessed it before the team did.</b> ${p}: ${esc(textOf(p))}`
          : `<b>Your guess at the start was ${p}:</b> ${esc(textOf(p))} <br><b>The real cause was ${meta.guess}:</b> ${esc(textOf(meta.guess))}`;
      });
    }

    // 3. The decision
    const dh = prose.querySelector("#h-you-decide"), dul = dh && nextUl(dh.nextElementSibling);
    if (dul) choices(x, prose, dul, "decide", meta.decide, (p) => {
      let e = dul; while (e && e.tagName !== "DETAILS") e = e.nextElementSibling;
      if (e) e.querySelectorAll(":scope > p").forEach((q) => {
        const s = q.firstElementChild, l = s && s.tagName === "STRONG" && (s.textContent.match(/^([ABC])[.,]/) || [])[1];
        if (l) { q.classList.toggle("mine", l === p); q.classList.toggle("best", !!p && l === meta.decide); }
      });
    });

    // 4. Story mode: the scene, the mystery, your decision, the cause, the first aid, the diary and the lesson
    let keep = true, h2 = true, n = 0, run = null; const runs = [];
    [...prose.children].forEach((e) => {
      if (e.tagName === "H2") keep = h2 = IN_STORY.test(e.id); else if (e.tagName === "H3") keep = h2 || IN_STORY.test(e.id);
      if (keep) { run = null; if (!e.matches(".guess-card")) n += wordsIn(e); return; }
      e.classList.add("long-only");
      if (!run) runs.push(run = { h: e, w: 0 });
      run.w += wordsIn(e);
    });
    runs.slice(1, -1).filter((r) => r.w > 80).forEach((r) => {
      const p = document.createElement("p"); p.className = "skipped";
      p.innerHTML = `<span>Left out here: <b>${esc(shortHead(r.h.textContent))}</b>${r.w > 330 ? ` and more, ${Math.round(r.w / 220)} min` : ""}</span> <button type="button">Read it</button>`;
      p.querySelector("button").addEventListener("click", () => { pane.setStory(false); r.h.scrollIntoView(); });
      r.h.before(p);
    });
    pane.querySelectorAll(".toc-list a").forEach((a) => { const h = document.getElementById(a.dataset.id); if (h && h.classList.contains("long-only")) a.classList.add("long-only"); });
    const bar = document.createElement("div");
    bar.className = "mode-bar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "How much to read");
    bar.innerHTML = `<button type="button" data-m="story">Story only <em>${Math.max(1, Math.round(n / 220))} min</em></button><button type="button" data-m="full">Full chapter <em>${mins} min</em></button>`;
    pane.querySelector(".note-head").after(bar);
    const show = (story) => {
      pane.classList.toggle("story-mode", story);
      bar.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.m === "story") === story));
      document.dispatchEvent(new Event("lab-mode"));
    };
    pane.showStory = show;
    pane.setStory = (story) => { store.set("lab-mode", story ? "story" : "full"); show(story); };
    bar.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pane.setStory(b.dataset.m === "story"); });
    show(!direct && store.get("lab-mode", "full") === "story");
  };

  const studyKit = { logDay, isRead: (s) => isRead(s), questionsOf: (s) => questionsOf(s), practice, films, comeBack: (k) => { cards[k] = { b: 0, d: dayNo() + 1, t: Date.now() }; saveCards(); },
    openFilm: (f) => { const b = detail.querySelector(`.film-btn[data-slug="${f.id}"]`); if (b) b.click(); } };
  /* ---------- The CV chapters are locked: notes/cv.lock holds them encrypted (assets/lock-cv.mjs makes it) ---------- */
  const isCv = (x) => x.md.startsWith("cv-");
  const cvNote = async (x, word) => {
    if (!window.CVLock) await script("../assets/js/lock.js");
    const b = await CVLock.open("notes/cv.lock", word);
    return b && JSON.parse(new TextDecoder().decode(b))[x.md];
  };
  const askCv = (x, then) => {
    const prose = detail.querySelector(".prose");
    prose.innerHTML = `<form class="cv-lock"><label for="cv-word">🔒 This page is locked. Password:</label><input id="cv-word" type="password" autocomplete="current-password" required><button class="btn-go">Open the CV</button><p role="alert"></p></form>`;
    const f = prose.firstChild, i = f.querySelector("input"), b = f.querySelector("button"), msg = f.querySelector("p"); i.focus({ preventScroll: true });
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); b.disabled = true; msg.textContent = "Opening…";
      let ok = null; try { ok = await cvNote(x, i.value); msg.textContent = "That password isn't right. Please try again."; } catch (err) { msg.textContent = "The CV couldn't be loaded. Check your connection and try again."; }
      if (ok) return then();
      b.disabled = false; i.select();
    });
  };
  const showTopic = async (x, section, y, query) => {
    const id = ++loadId;
    const rp = resumeP; resumeP = null;
    // Deep links (#slug/h-section) scroll to that heading once the note has rendered
    // Back/Forward restore the reading position (y); otherwise deep links scroll to their heading
    const jump = () => {
      if (id !== loadId) return;
      if (y != null) { detail.scrollTop = y; return; }
      if (rp != null) { goBack(rp); return; }
      const el = section && document.getElementById(section);
      if (el) { unfold(el); el.scrollIntoView(); }
    };
    const goBack = (p) => { const f = (pos[x.slug] || {}).f; detail.scrollTop = (detail.querySelector(".st-on") ? f || 0 : p) * (detail.scrollHeight - detail.clientHeight); };
    shown = null;
    document.title = `${x.title} | Learning Lab`;
    const head = `
      <p class="crumb">${icon(x.track.icon)}${esc(x.track.title)}</p>
      <h1>${esc(x.title)}</h1>
      <p class="lead">${esc(x.desc)}</p>
      <p class="note-meta">${x.track.level ? `<span class="lvl">${esc(x.track.level)}</span>` : ""}${x.status !== "done" ? status(x.status) : ""}<span id="meta-extra"></span>${x.md ? `<button type="button" class="listen-btn">🎧 Listen</button><button type="button" class="read-btn${isRead(x.slug) ? " on" : ""}">${isRead(x.slug) ? "✓ Done" : "Mark as done"}</button>` : ""}</p>`;

    // Same topic in other tracks, so you can choose your depth
    const also = [...new Set(OVERLAPS.filter((g) => g.includes(x.slug)).flatMap((g) => g.slice(1)))].filter((sl) => sl !== x.slug && bySlug.has(sl));
    const alsoHtml = also.length ? `<p class="also"><span>Same topic elsewhere</span>${also.map((sl) => {
      const o = bySlug.get(sl);
      return `<a href="#${sl}"${isRead(sl) ? ' class="read"' : ""}>${esc(o.title.replace(/^(Ch \d+|Case \d+) · /, ""))}<em>${esc(o.track.title)}${o.track.level ? " · " + esc(o.track.level) : ""}</em></a>`;
    }).join("")}</p>` : "";

    if (!x.md) {
      detail.innerHTML = `<div class="pane"><header class="note-head">${head}</header>
        <div class="soon">${icon("book")}<p>${x.status === "planned" ? "On the list. Notes will appear here once I start." : "Notes for this topic are being written."}</p></div></div>`;
      return;
    }

    detail.innerHTML = `<div class="pane"><header class="note-head">${head}${alsoHtml}</header><div class="prose"><p class="note-loading">Loading note…</p></div></div>`;
    detail.querySelector(".read-btn").addEventListener("click", () => setRead(x.slug, !isRead(x.slug)));
    let src;
    try {
      if (isCv(x)) { src = await cvNote(x); if (id === loadId && src == null) return askCv(x, () => { if (id === loadId) showTopic(x, section, y, query); }); }
      else {
        const res = await fetch(`notes/${x.md}.md`, { cache: "no-cache" });
        if (!res.ok) throw new Error(res.status);
        src = await res.text();
      }
    } catch (e) {
      if (id === loadId) detail.querySelector(".prose").innerHTML = `<p class="note-loading">Couldn't load this note.</p>`;
      return;
    }
    if (id !== loadId) return;

    // Front matter (title / date / summary override the list entry)
    const meta = {};
    const fm = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (fm) {
      fm[1].split(/\r?\n/).forEach((line) => {
        const m = line.match(/^(\w+):\s*(.*)$/);
        if (m) meta[m[1].toLowerCase()] = m[2].trim();
      });
      src = src.slice(fm[0].length);
    }
    if (isCv(x)) {
      detail.querySelector(".note-meta").insertAdjacentHTML("beforeend", `<button type="button" class="lock-btn" data-lock>🔒 Lock again</button>`);
      detail.querySelector("[data-lock]").addEventListener("click", () => { CVLock.shut(); showTopic(x); });
    }
    if (meta.title) detail.querySelector("h1").textContent = meta.title;
    if (meta.summary) detail.querySelector(".lead").textContent = meta.summary;
    const mins = Math.max(1, Math.round(src.split(/\s+/).filter(Boolean).length / 220));
    document.getElementById("meta-extra").textContent = `${meta.date ? " · " + meta.date : ""} · ${mins} min read`;

    const prose = detail.querySelector(".prose");
    prose.innerHTML = window.marked ? marked.parse(src, { gfm: true }) : `<pre>${esc(src)}</pre>`;
    prose.querySelectorAll("h2, h3").forEach((h) => { h.id = "h-" + (kebab(h.textContent) || "section"); });
    // In a story with a guess, a heading must not say that a clue is false
    if (meta.guess) prose.querySelectorAll("h3").forEach((h) => { if (h.firstChild && h.firstChild.nodeType === 3) h.firstChild.data = h.firstChild.data.replace(/^Red herring:/, "A clue to check:"); });
    shown = x.slug;
    jump();
    prose.querySelectorAll("a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
    if (window.hljs) prose.querySelectorAll("pre code:not(.language-mermaid)").forEach((c) => hljs.highlightElement(c));
    prose.querySelectorAll("img").forEach((img) => {
      const fig = figure(img.alt || "Image");
      img.replaceWith(fig);
      fig.appendChild(img);
      img.addEventListener("click", () => openViewer(img, img.alt || "Image"));
    });

    // Mermaid diagrams: loaded only when a note uses them, redrawn on theme change
    const blocks = [...prose.querySelectorAll("pre code.language-mermaid")];
    const diagrams = blocks.map((code) => {
      const div = document.createElement("div");
      div.className = "mermaid";
      div.dataset.src = withAzureIcons(code.textContent);
      div.textContent = div.dataset.src;
      // Name the diagram after the heading above it, for the full-screen view
      let h = code.parentElement.previousElementSibling;
      while (h && !/^H[23]$/.test(h.tagName)) h = h.previousElementSibling;
      const fig = figure(h ? h.textContent : "Diagram", () => openViewer(div.querySelector("svg"), h ? h.textContent : "Diagram"));
      code.parentElement.replaceWith(fig);
      fig.appendChild(div);
      return div;
    });
    const pane = detail.querySelector(".pane");
    pageNav(x, pane, prose);
    // Opened from the menu and left half way last time: offer to jump back
    const was = pos[x.slug];
    if (was && was.p > 0.05 && was.p < 0.97 && !isRead(x.slug) && y == null && rp == null && !section && !query) {
      pane.querySelector(".note-head").insertAdjacentHTML("afterend", `<button type="button" class="resume-here">↓ Continue where you stopped${was.h ? `: <b>${esc(was.h)}</b>` : ""} <em>${Math.round(was.p * 100)}%</em></button>`);
      pane.querySelector(".resume-here").addEventListener("click", (e) => { e.currentTarget.remove(); goBack(was.p); });
    }
    searchBar(pane, prose, query, section);
    colourSections(prose);
    callouts(prose);
    learnLayer(x, pane, prose);
    storyTools(x, pane, prose, meta, mins, section || query);
    jump();
    filmButtons(x, pane, prose);
    // Short parts with a question after each (study.js). Search results show the whole chapter
    if (window.LabStudy && LabStudy.start(studyKit, x, pane, prose, { whole: !!query, section, resume: rp, mins })) {
      if (pane.classList.contains("st-on")) { const r = pane.querySelector(".resume-here"); if (r) r.remove(); 
        // The same part is open again: go down to the line where you stopped
        if (section || y != null || rp != null) jump(); else if (was && !isRead(x.slug) && !query && was.f > 0.02 && Math.floor(was.p * LabStudy.now().n + 0.001) === LabStudy.partNow()) goBack(was.p); }
    }
    practice().then((p) => p.forChapter(x.slug)).then((h) => { if (h && id === loadId) pane.querySelector(".done-box").insertAdjacentHTML("beforebegin", h); }).catch(() => {});
    if (!blocks.length) return;
    try {
      const { default: mermaid } = await import("https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.esm.min.mjs");
      let line = Promise.resolve();                // one drawing at a time
      const draw = (again) => (line = line.then(async () => {
        if (!diagrams[0].isConnected) return;
        // A diagram folded away by story mode has no width: it's drawn when it comes into view
        if (again) diagrams.forEach((d) => { d.removeAttribute("data-processed"); d.textContent = d.dataset.src; });
        const nodes = diagrams.filter((d) => !d.hasAttribute("data-processed") && !hiddenNow(d));
        if (!nodes.length) return;
        const light = document.documentElement.dataset.theme === "light";
        mermaid.initialize({ startOnLoad: false, theme: "base", securityLevel: "strict", themeVariables: diagramColours(light), flowchart: { useMaxWidth: true, padding: 12 } });
        await mermaid.run({ nodes }).finally(() => nodes.filter(hiddenNow).forEach((d) => { d.removeAttribute("data-processed"); d.textContent = d.dataset.src; }));
        // Never smaller than about 11 px text: a wide drawing scrolls sideways inside its box
        nodes.forEach((d) => {
          const svg = d.querySelector("svg"); if (!svg) return;
          svg.style.minWidth = Math.round(svg.viewBox.baseVal.width * .7) + "px";
          d.classList.toggle("wide", d.scrollWidth > d.clientWidth + 4);
          if (d.classList.contains("wide")) d.tabIndex = 0;
        });
      }).catch(() => {}));
      await draw();
      jump();
      new MutationObserver(() => draw(true)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      const onMode = async () => {
        if (!pane.isConnected) return document.removeEventListener("lab-mode", onMode);
        await new Promise((ok) => { requestAnimationFrame(ok); setTimeout(ok, 150); });  // after the page has scrolled to its new place
        const top = detail.getBoundingClientRect().top, at = [...prose.children].find((e) => e.getBoundingClientRect().bottom > top + 90);
        const was = at && at.getBoundingClientRect().top;
        await draw();
        if (at && at.isConnected) detail.scrollTop += at.getBoundingClientRect().top - was;   // drawings above must not push the text away
      };
      document.addEventListener("lab-mode", onMode);
    } catch (e) { /* diagram source stays visible as text */ }
  };



  /* ---------- Callouts: give each kind of box its own look ----------
     Labels already used in the notes ("War story:", "Boundary check:", "Mini-challenge:"...) pick a family. */
  const CALLOUT = [
    ["story", "🔥", "Real story", /^(production )?war story|^real[- ]world (scenario|example)|^real[- ]life example|^the setting|^lesson\b|^what actually happened|example:$/i],
    ["plain", "💬", "In plain English", /plain[- ]english|^in one line|^the idea\b|^what it is\b|^the (everyday )?analogy|analogy\b|^picture this|^think of it/i],
    ["limits", "🚧", "Limits and exceptions", /boundary|^hard boundaries|^watch out|^avoid it when|^when not to|^ivory tower|^common mistake|exception|edge case|^gotcha|^caveat|where it breaks|^the catch|^red flags|^don't use it/i],
    ["challenge", "🧩", "Your turn", /mini-challenge|^try this|^quick check|^interview check|^your turn|^puzzle|^predict|^spot the bug/i],
    ["tip", "💡", "Tip", /^rule of thumb|tip$|^how to choose|^why it works|^remember|^key idea|^the rule\b|^use it when|^when to use/i],
  ];
  // Special sections get a soft box; other headings take a colour in turn
  const BOXES = { "h-learning-objectives": "goals", "h-check-your-knowledge": "quiz", "h-summary": "sum", "h-next-steps": "next", "h-words-you-need": "words", "h-in-short": "short" };
  const ALERTS = { note: "ℹ️ Note", tip: "💡 Tip", important: "📌 Important", caution: "⚠️ Caution", warning: "🛑 Warning" };
  const colourSections = (prose) => {
    let n = -1;
    prose.querySelectorAll(":scope > h2").forEach((h) => {
      const els = [];
      for (let e = h.nextElementSibling; e && e.tagName !== "H2"; e = e.nextElementSibling) els.push(e);
      const box = BOXES[h.id];
      if (box) {
        els.unshift(h);
        els.forEach((e) => e.classList.add("box", "box-" + box));
        h.classList.add("box-first");
        els[els.length - 1].classList.add("box-last");
      } else {
        const hue = "hue-" + (++n % 5);
        [h, ...els.filter((e) => e.tagName === "H3")].forEach((e) => e.classList.add(hue));
      }
    });
    // > [!NOTE] and friends
    prose.querySelectorAll("blockquote").forEach((bq) => {
      const p = bq.querySelector("p");
      const t = p && p.firstChild && p.firstChild.nodeType === 3 ? p.firstChild : null;
      const m = t && t.data.match(/^\[!(NOTE|TIP|IMPORTANT|CAUTION|WARNING)\]\s*/);
      if (!m) return;
      const kind = m[1].toLowerCase();
      t.data = t.data.slice(m[0].length);
      if (!p.textContent.trim() && !p.children.length) p.remove();
      bq.classList.add("alert", "alert-" + kind);
      const title = document.createElement("p");
      title.className = "alert-t";
      title.textContent = ALERTS[kind];
      bq.prepend(title);
    });
  };
  const diagramColours = (light) => {
    const soft = light ? ["#e3effc", "#e1f3ee", "#ece8fb", "#fbf0dc", "#fbe7ef", "#e5f2fa", "#eef4e2", "#f3eaf7"]
      : ["#23344f", "#1d3a3a", "#2d2a4d", "#3d3222", "#43283a", "#1f3547", "#2b3a25", "#382a48"];
    const ink = light ? "#1f2a3d" : "#e6ecf5", line = light ? "#66758f" : "#93a3bd", paper = light ? "#faf9f6" : "#141b29";
    const v = {
      fontSize: "16px", darkMode: !light, background: paper, textColor: ink, lineColor: line,
      primaryColor: soft[0], primaryBorderColor: light ? "#5b93cf" : "#7cc4f0", primaryTextColor: ink,
      secondaryColor: soft[1], secondaryBorderColor: light ? "#3f9c87" : "#6fd0bf", secondaryTextColor: ink,
      tertiaryColor: light ? "#f3f6fb" : "#1b2538", tertiaryBorderColor: light ? "#b4c2d8" : "#47597a", tertiaryTextColor: ink,
      noteBkgColor: soft[3], noteBorderColor: light ? "#cf9a45" : "#efc07a", noteTextColor: ink,
      actorBkg: soft[2], actorBorder: light ? "#8a77d1" : "#b7a8f2", actorTextColor: ink,
      edgeLabelBackground: paper, labelBoxBkgColor: soft[0], activationBkgColor: soft[1],
    };
    v.xyChart = { backgroundColor: paper, titleColor: ink, xAxisTitleColor: ink, yAxisTitleColor: ink, xAxisLabelColor: ink, yAxisLabelColor: ink,
      xAxisTickColor: line, yAxisTickColor: line, xAxisLineColor: line, yAxisLineColor: line, plotColorPalette: light ? "#3f7fc4,#d9822b,#2f8f79,#8a5fd0,#c2577f" : "#7cc4f0,#efb067,#6fd0bf,#b7a8f2,#f09bbd" };   // clear lines and bars
    soft.forEach((c, i) => { v["cScale" + i] = c; v["cScaleLabel" + i] = ink; v["pie" + (i + 1)] = light ? c : line; });
    return v;
  };
  const callouts = (prose) => {
    const kindOf = (el) => {
      const b = el.firstElementChild;
      if (!b || b.tagName !== "STRONG" || el.firstChild !== b && el.firstChild.textContent.trim()) return null;
      const label = b.textContent.trim().replace(/:$/, "");
      if (label.length > 48) return null;
      const hit = CALLOUT.find(([, , , re]) => re.test(label));
      return hit ? { hit, label } : null;
    };
    prose.querySelectorAll("blockquote").forEach((bq) => {
      const p = bq.querySelector("p");
      const k = p && kindOf(p);
      if (!k) return;
      bq.classList.add("co", "co-" + k.hit[0]);
      bq.dataset.ico = k.hit[1];
    });
    prose.querySelectorAll(":scope > p").forEach((p) => {
      const k = kindOf(p);
      if (!k || !["plain", "limits", "story"].includes(k.hit[0])) return;
      p.classList.add("co-line", "co-" + k.hit[0]);
      p.dataset.ico = k.hit[1];
    });
    // Answers: a tap-to-reveal card
    prose.querySelectorAll("details").forEach((d) => {
      const sm = d.querySelector("summary");
      if (!sm || d.closest(".toc")) return;
      d.classList.add("reveal");
      if (/^(answer|show answer|solution|hint)$/i.test(sm.textContent.trim())) sm.dataset.hint = "tap to reveal";
    });
  };
  /* ---------- What you've learned: highlights, "explain more" asks, notes and ratings ----------
     Everything stays in this browser (localStorage). "Copy for Claude" turns your asks into a
     message you can paste into a chat, so the right passages get a fuller explanation. */
  let marks = store.get("lab-marks", []);     // { id, s: slug, sec, secT, q: quote, k: "hl"|"ask"|"note", n: note, t, done }
  let rates = store.get("lab-rate", {});      // slug -> 1 lost me, 2 mostly, 3 got it
  let days = store.get("lab-days", {});       // "YYYY-MM-DD" -> [slugs opened or read that day]
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  function logDay(slug) {
    const k = dayKey();
    const list = days[k] || (days[k] = []);
    if (!list.includes(slug)) { list.push(slug); store.set("lab-days", days); }
  }
  const saveMarks = () => { store.set("lab-marks", marks); meBadge(); };
  const openAsks = () => marks.filter((m) => m.k === "ask" && !m.done);
  const meBadge = () => { const b = document.getElementById("me-badge"); if (b) b.textContent = openAsks().length ? openAsks().length + " ask" + (openAsks().length > 1 ? "s" : "") : ""; };
  meBadge();
  const KIND = { hl: "Highlight", ask: "Explain more", note: "Note" };
  const norm = (t) => t.replace(/\s+/g, " ").trim();

  // Text nodes of the note that readers can select (not diagrams, code blocks stay selectable)
  const textNodes = (prose) => {
    const w = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => n.parentElement.closest(".mermaid, .fig-bar, .learn-box, .sec-ask, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const out = []; while (w.nextNode()) out.push(w.currentNode); return out;
  };
  // Find a saved quote again in the rendered note, preferring the section it came from
  const locate = (prose, m) => {
    const nodes = textNodes(prose);
    let flat = "", map = [], prevSpace = true;
    nodes.forEach((n, ni) => {
      for (let i = 0; i < n.data.length; i++) {
        const ch = /\s/.test(n.data[i]) ? " " : n.data[i];
        if (ch === " " && prevSpace) continue;
        flat += ch; map.push([ni, i]); prevSpace = ch === " ";
      }
      if (!prevSpace) { flat += " "; map.push([ni, n.data.length]); prevSpace = true; }
    });
    const q = norm(m.q);
    if (!q) return null;
    const head = m.sec && document.getElementById(m.sec);
    let at = -1, from = 0;
    while ((from = flat.indexOf(q, from)) >= 0) {
      const [ni] = map[from];
      if (at < 0) at = from;
      if (!head || head.compareDocumentPosition(nodes[ni]) & Node.DOCUMENT_POSITION_FOLLOWING) { at = from; break; }
      from++;
    }
    if (at < 0) return null;
    const [sn, so] = map[at], [en, eo] = map[at + q.length - 1];
    return { nodes, sn, so, en, eo: eo + 1 };
  };
  const paint = (prose, m) => {
    const r = locate(prose, m);
    if (!r) return false;
    for (let i = r.sn; i <= r.en; i++) {
      const n = r.nodes[i];
      const a = i === r.sn ? r.so : 0, b = i === r.en ? Math.min(r.eo, n.data.length) : n.data.length;
      if (b <= a || !n.data.slice(a, b).trim()) continue;
      const rg = document.createRange();
      rg.setStart(n, a); rg.setEnd(n, b);
      const span = document.createElement("span");
      span.className = `u-mark k-${m.k}${m.done ? " done" : ""}`;
      span.dataset.mark = m.id;
      span.title = KIND[m.k] + (m.n ? ": " + m.n : "");
      try { rg.surroundContents(span); } catch (e) { /* crosses an element edge; skip that piece */ }
    }
    return true;
  };
  const unpaint = (prose, id) => prose.querySelectorAll(`.u-mark[data-mark="${id}"]`).forEach((sp) => sp.replaceWith(...sp.childNodes));
  const secOf = (prose, node) => {
    let h = null;
    prose.querySelectorAll("h2, h3").forEach((x) => { if (x.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) h = x; });
    return h;
  };
  const secTitle = (h) => (h ? h.textContent.trim() : "Introduction");

  // One floating toolbar, reused by every note
  const tb = document.createElement("div");
  tb.className = "sel-bar"; tb.hidden = true;
  document.body.append(tb);
  let tbState = null;
  const hideBar = () => { tb.hidden = true; tbState = null; };
  const placeBar = (rect) => {
    tb.hidden = false;
    const touch = matchMedia("(pointer: coarse)").matches;
    const w = tb.offsetWidth, h = tb.offsetHeight;
    let top = touch || rect.top < 110 ? rect.bottom + 10 : rect.top - h - 10;
    top = Math.min(Math.max(70, top), innerHeight - h - 10);
    const left = Math.min(Math.max(10, rect.left + rect.width / 2 - w / 2), innerWidth - w - 10);
    tb.style.top = top + "px"; tb.style.left = left + "px";
  };
  const noteForm = (title, value, onSave, extra = "") => {
    tb.innerHTML = `<form class="sb-form"><label>${esc(title)}</label>
      <textarea rows="3" placeholder="Optional: what exactly is unclear, or what you'd like added">${esc(value || "")}</textarea>
      <div class="sb-row">${extra}<button type="button" data-a="cancel">Cancel</button><button type="submit" class="pri">Save</button></div></form>`;
    const f = tb.querySelector("form");
    f.addEventListener("submit", (e) => { e.preventDefault(); onSave(f.querySelector("textarea").value.trim()); hideBar(); });
    f.querySelector('[data-a="cancel"]').addEventListener("click", hideBar);
    f.querySelectorAll("[data-x]").forEach((b) => b.addEventListener("click", () => { onSave(null, b.dataset.x); hideBar(); }));
    setTimeout(() => f.querySelector("textarea").focus({ preventScroll: true }), 0);
  };
  const addMark = (x, prose, k, q, h, n) => {
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s: x.slug, sec: h ? h.id : "", secT: secTitle(h), q: q.slice(0, 600), k, n: n || "", t: Date.now(), done: false };
    marks.push(m); saveMarks();
    if (q) paint(prose, m); else if (h) h.classList.add("has-ask");
    logDay(x.slug);
    flash(k === "ask" ? "Saved. Find it under My learning → Needs more explanation." : k === "note" ? "Note saved." : "Highlighted.");
  };
  const flash = (msg) => {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.append(t); }
    t.textContent = msg; t.classList.add("on");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600);
  };

  // A bulb beside each topic that has a hidden, spoken explanation. Hover shows it as a tooltip, a click plays it
  const tip = document.createElement("div");
  tip.className = "ex-tip"; tip.hidden = true; tip.setAttribute("role", "tooltip"); tip.id = "ex-tip";
  document.body.append(tip);
  let tipT, castMap = null;                          // castMap: the people in the stories and their voices
  const hideTip = (ms = 0) => { clearTimeout(tipT); tipT = setTimeout(() => { tip.hidden = true; }, ms); };
  tip.addEventListener("pointerenter", () => clearTimeout(tipT));
  tip.addEventListener("pointerleave", () => hideTip(200));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") tip.hidden = true; });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".ex-tip, .sec-ex")) tip.hidden = true; });
  detail.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });
  const explainLayer = async (x, prose) => {
    tip.hidden = true;
    if (window.LabReader) LabReader.greet();
    if (!window.LabReader || x.slug.startsWith("cv-")) return;
    const get = (f) => fetch(`explain/${f}.json?v=${V}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [why, talk, who] = await Promise.all([get(x.slug), get(x.slug + ".blocks"), castMap = castMap || get("cast")]);
    LabReader.setCast(who);
    if (!(why || talk) || !prose.isConnected) return;
    prose.why = why; prose.talk = talk;
    // The recap of the whole chapter is only spoken: the page shows a button for it, not the text
    const recap = why && why["recap:page"], done = prose.parentElement.querySelector(".done-box");
    if (recap && done) {
      done.insertAdjacentHTML("beforebegin", `<div class="recap-box"><p><b>Quick recap</b> The whole chapter again, in ${Math.max(1, Math.round(recap.split(/\s+/).length / 140))} minutes. Only to listen to.</p><button type="button">🎧 Listen to the recap</button></div>`);
      const box = done.previousElementSibling; box.querySelector("button").addEventListener("click", () => LabReader.explain(box));
    }
    // Diagrams get a bulb too, in the corner of the picture
    const all = [...LabReader.explains(prose.parentElement), ...[...LabReader.talks(prose.parentElement)].filter(([, t]) => t.type === "fig").map(([el, t]) => [el, `${t.b}\n${t.a}`])];
    all.forEach(([h, text]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "sec-ex"; b.setAttribute("aria-label", `Listen to an explanation of this ${h.matches(".figure") ? "diagram" : "topic"}`); b.setAttribute("aria-describedby", "ex-tip");
      const play = () => { tip.hidden = true; LabReader.explain(h); };
      const show = () => {
        clearTimeout(tipT);
        tip.innerHTML = `<b>💡 Explanation</b><button type="button">🎧 Listen</button>${text.split("\n").map((p) => `<p>${esc(p)}</p>`).join("")}`;
        tip.querySelector("button").addEventListener("click", play);
        tip.hidden = false;
        const r = b.getBoundingClientRect(), w = tip.offsetWidth, t = tip.offsetHeight;
        tip.style.left = Math.min(Math.max(10, r.left - 20), innerWidth - w - 10) + "px";
        tip.style.top = (r.bottom + 8 + t < innerHeight ? r.bottom + 8 : Math.max(10, r.top - t - 8)) + "px";
      };
      let touch = false;
      b.addEventListener("pointerdown", (e) => { touch = e.pointerType !== "mouse"; });
      b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { clearTimeout(tipT); tipT = setTimeout(show, 250); } });
      b.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideTip(300); });
      b.addEventListener("focus", () => { if (b.matches(":focus-visible")) show(); });
      b.addEventListener("blur", () => hideTip(200));
      b.addEventListener("click", (e) => { e.preventDefault(); if (touch) show(); else { clearTimeout(tipT); play(); } });
      h.append(b);
    });
    LabReader.sync(); if (window.LabStudy) LabStudy.refresh();
  };

  // Called once a note has rendered: paint saved marks, wire selection, section asks and the rating
  const learnLayer = (x, pane, prose) => {
    hideBar();
    marks.filter((m) => m.s === x.slug).forEach((m) => {
      if (m.q) paint(prose, m);
      else if (m.k === "ask" && !m.done) { const h = m.sec && document.getElementById(m.sec); if (h) h.classList.add("has-ask"); }
    });
    // A small "explain more" button on every section heading (handy on phones, where selecting is fiddly)
    prose.querySelectorAll("h2, h3").forEach((h) => {
      if (/^(sources|key takeaways)$/i.test(h.textContent.trim())) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "sec-ask"; b.setAttribute("aria-label", "Ask for more explanation of this section");
      b.title = "This section needs more explanation";
      b.addEventListener("click", (e) => {
        e.preventDefault();
        tbState = { x, prose };
        noteForm(`Explain more: “${secTitle(h)}”`, "", (n) => { if (n !== null) addMark(x, prose, "ask", "", h, n); });
        placeBar(h.getBoundingClientRect());
      });
      h.append(b);
    });
    explainLayer(x, prose);
    // How well did this page land?
    const rate = document.createElement("div");
    rate.className = "learn-box";
    const drawRate = () => {
      const r = rates[x.slug];
      rate.innerHTML = `<p><b>How well did this page land?</b> Your answer stays in this browser and shows up under <a href="#me">My learning</a>.</p>
        <div class="rate-row">${[[3, "Got it"], [2, "Mostly"], [1, "Lost me"]].map(([v, l]) => `<button type="button" data-v="${v}" class="${r === v ? "on" : ""}">${l}</button>`).join("")}</div>
        ${r === 1 ? `<p class="rate-tip">Tip: press the <span class="sec-ask demo"></span> next to any heading, or select a sentence, and choose <b>Explain more</b>. Then use <b>Copy for Claude</b> on My learning.</p>` : ""}`;
      rate.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
        const v = +b.dataset.v;
        if (rates[x.slug] === v) delete rates[x.slug]; else rates[x.slug] = v;
        store.set("lab-rate", rates); logDay(x.slug); drawRate();
      }));
    };
    drawRate();
    const before = pane.querySelector(".path-next, .pager");
    if (before) before.before(rate); else prose.after(rate);
  };

  // Selecting text in a note shows the toolbar
  let selT;
  const onSel = () => {
    clearTimeout(selT);
    selT = setTimeout(() => {
      if (tb.contains(document.activeElement) && tb.querySelector("textarea")) return;
      const sel = getSelection();
      const prose = detail.querySelector(".prose");
      if (!shown || !prose || !sel.rangeCount || sel.isCollapsed) { if (tbState && tbState.sel) hideBar(); return; }
      const rg = sel.getRangeAt(0);
      if (!prose.contains(rg.commonAncestorContainer) || (rg.commonAncestorContainer.parentElement || rg.commonAncestorContainer).closest?.(".mermaid")) return;
      const q = norm(sel.toString());
      if (q.length < 3) return;
      const x = bySlug.get(shown);
      tbState = { sel: true, x, prose, q: q.slice(0, 600), h: secOf(prose, rg.startContainer), r: rg.cloneRange() };
      tb.innerHTML = `${window.LabReader ? `<button type="button" data-k="listen">🎧 Listen from here</button>` : ""}<button type="button" data-k="ask" class="pri">❓ Explain more</button><button type="button" data-k="hl">🖍 Highlight</button><button type="button" data-k="note">✎ Note</button>`;
      tb.querySelectorAll("button").forEach((b) => {
        b.addEventListener("pointerdown", (e) => e.preventDefault());
        b.addEventListener("click", () => {
          const st = tbState; if (!st) return;
          const k = b.dataset.k;
          getSelection().removeAllRanges();
          if (k === "listen") { hideBar(); window.LabReader.from(st.r); return; }
          if (k === "hl") { addMark(st.x, st.prose, "hl", st.q, st.h); hideBar(); return; }
          noteForm(k === "ask" ? "What needs more explanation?" : "Your note", "", (n) => { if (n !== null) addMark(st.x, st.prose, k, st.q, st.h, n); });
        });
      });
      placeBar(rg.getBoundingClientRect());
    }, 220);
  };
  document.addEventListener("selectionchange", onSel);
  document.addEventListener("pointerdown", (e) => { if (!tb.hidden && !tb.contains(e.target) && !e.target.closest(".sec-ask")) { if (!tb.querySelector("textarea") || !tb.querySelector("textarea").value) hideBar(); } });
  detail.addEventListener("scroll", () => { if (!tb.hidden && !tb.querySelector("textarea")) hideBar(); }, { passive: true });

  // Clicking one of your marks opens it
  detail.addEventListener("click", (e) => {
    const sp = e.target.closest(".u-mark");
    if (!sp || !getSelection().isCollapsed) return;
    const m = marks.find((z) => z.id === sp.dataset.mark);
    if (!m) return;
    const prose = detail.querySelector(".prose");
    const other = Object.keys(KIND).filter((k) => k !== m.k).map((k) => `<button type="button" data-x="${k}">Make it ${KIND[k].toLowerCase()}</button>`).join("");
    noteForm(`${KIND[m.k]}${m.done ? " (explained)" : ""}`, m.n, (n, to) => {
      if (to === "del") { marks = marks.filter((z) => z.id !== m.id); saveMarks(); unpaint(prose, m.id); flash("Removed."); return; }
      if (to) { m.k = to; m.done = false; } else m.n = n;
      saveMarks(); unpaint(prose, m.id); paint(prose, m);
    }, `${other}<button type="button" data-x="del" class="danger">Remove</button>`);
    placeBar(sp.getBoundingClientRect());
  });

  /* ---------- My learning ---------- */
  const claudeText = (list) => {
    const by = new Map();
    list.forEach((m) => { if (!by.has(m.s)) by.set(m.s, []); by.get(m.s).push(m); });
    let out = `Please give me a fuller explanation of these places in my Learning Lab (repo theHemSingh, learning/notes). For each one, expand the explanation in place: plain English first, an analogy, a small worked example or diagram where it helps, then link to deeper material. Keep the page's style and facts rules.\n`;
    by.forEach((ms, slug) => {
      const x = bySlug.get(slug);
      out += `\n## ${x ? x.title : slug} (learning/notes/${slug}.md)\n`;
      ms.forEach((m) => {
        out += `- Section: "${m.secT}"${m.sec ? ` (#${slug}/${m.sec})` : ""}\n`;
        if (m.q) out += `  Passage: "${m.q}"\n`; else out += `  The whole section\n`;
        if (m.n) out += `  My question: ${m.n}\n`;
      });
    });
    const lost = Object.entries(rates).filter(([s, v]) => v === 1 && bySlug.has(s)).map(([s]) => s);
    if (lost.length) out += `\nPages I rated "Lost me" overall: ${lost.map((s) => `${bySlug.get(s).title} (${s})`).join("; ")}\n`;
    return out;
  };
  const copyText = async (t) => {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const ta = document.createElement("textarea"); ta.value = t; document.body.append(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (e2) { /* ignore */ }
      ta.remove(); return ok;
    }
  };
  const streak = () => {
    let n = 0; const d = new Date();
    if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  };
  let meFilter = "all";
  const meOpen = new Set();                        // modules left open on My learning
  const stateOf = (z) => (isRead(z.slug) ? "done" : pos[z.slug] && pos[z.slug].p > 0.02 ? "doing" : "todo");
  const continueHtml = () => {
    const open = lastOpen();
    const card = ([slug, v], main) => {
      const x = bySlug.get(slug);
      return `<a class="cont${main ? " main" : ""}" href="#${slug}" data-resume="${v.p}"><span class="cont-t">${icon(x.track.icon)}<span><small>${esc(x.track.title)}</small>${esc(x.title)}${v.p >= 0.97 ? "<i>You reached the end. Open it to mark it done.</i>" : v.h ? `<i>Stopped at: ${esc(v.h)}</i>` : ""}</span></span>
        <span class="cont-p"><i style="width:${Math.round(v.p * 100)}%"></i></span><em>${Math.round(v.p * 100)}% · ${v.p >= 0.97 ? "Open" : "Continue"} ›</em></a>`;
    };
    if (open.length) return `<div class="cont-list">${open.slice(0, 4).map((e, i) => card(e, !i)).join("")}</div>`;
    // Nothing half-read: offer the next chapter of the module you last finished something in
    const last = Object.entries(readSet).filter(([s]) => bySlug.has(s)).sort((a, b) => b[1] - a[1])[0];
    const nx = last && chapters(bySlug.get(last[0]).track).find((z) => !isRead(z.slug));
    return nx ? `<div class="cont-list"><a class="cont main" href="#${nx.slug}"><span class="cont-t">${icon(nx.track.icon)}<span><small>Next in ${esc(nx.track.title)}</small>${esc(nx.title)}</span></span><span></span><em>Start ›</em></a></div>`
      : `<p class="empty-note">Open any chapter and it will wait for you here. <a href="#">Pick a reading path</a>.</p>`;
  };
  const moduleHtml = (t) => {
    const all_ = chapters(t), r = doneIn(t);
    const list = all_.filter((z) => meFilter === "all" || stateOf(z) === meFilter);
    if (!list.length) return "";
    const next = all_.find((z) => stateOf(z) === "doing") || all_.find((z) => !isRead(z.slug));
    let group = null;
    return `<details class="mod${r === all_.length ? " full" : ""}" data-mod="${t.id}"${meOpen.has(t.id) ? " open" : ""}>
      <summary>${icon(t.icon)}<span class="mod-t">${esc(t.title)}<small>${r === all_.length ? "All done" : `Next: ${esc(next.title)}`}</small></span>
        <i class="mod-bar"><b style="width:${share(r, all_.length)}%"></b></i><em>${r}/${all_.length}</em></summary>
      <div class="mod-body">
        <div class="mod-act">${next ? `<a class="btn-go" href="#${next.slug}"${pos[next.slug] ? ` data-resume="${pos[next.slug].p}"` : ""}>${r || pos[next.slug] ? "Continue" : "Start"} ›</a>` : ""}
          ${r < all_.length ? `<button type="button" data-all="${t.id}">Mark all done</button>` : ""}${r ? `<button type="button" data-none="${t.id}">Clear module</button>` : ""}</div>
        <ul>${list.map((z) => {
          const head = z.group && z.group !== group ? `<li class="ch-group">${esc((group = z.group))}</li>` : "";
          const v = pos[z.slug], st = stateOf(z);
          return `${head}<li class="ch ${st}"><label><input type="checkbox" data-done="${z.slug}"${st === "done" ? " checked" : ""}><span class="sr">Done</span></label>
            <a href="#${z.slug}"${st === "doing" ? ` data-resume="${v.p}"` : ""}>${esc(z.title)}</a>
            <em>${st === "done" ? "Done" : st === "doing" ? `In progress · ${Math.round(v.p * 100)}%` : ""}</em></li>`;
        }).join("")}</ul>
      </div></details>`;
  };
  const trackerHtml = () => {
    const count = (k) => notes.filter((z) => stateOf(z) === k).length;
    const tabs = [["all", "All", notes.length], ["doing", "In progress", count("doing")], ["todo", "Not started", count("todo")], ["done", "Done", count("done")]];
    const body = SHELVES.map((sh) => {
      const mods = TRACKS.filter((t) => t.shelf === sh.id && chapters(t).length).map(moduleHtml).join("");
      return mods ? `<h3 class="mod-shelf">${esc(sh.title)}</h3>${mods}` : "";
    }).join("");
    return `<div class="me-filter" role="group" aria-label="Show chapters">${tabs.map(([k, l, n]) => `<button type="button" data-f="${k}" aria-pressed="${meFilter === k}">${l} <em>${n}</em></button>`).join("")}</div>
      ${body || `<p class="empty-note">No chapters here yet.</p>`}`;
  };
  const wireTracker = (pane) => {
    pane.querySelectorAll("[data-resume]").forEach((a) => a.addEventListener("click", () => { resumeP = +a.dataset.resume; }));
    const redraw = (focus) => {
      const y = detail.scrollTop; showMe(); detail.scrollTop = y;
      const el = focus && detail.querySelector(focus); if (el) el.focus({ preventScroll: true });
    };
    pane.querySelectorAll(".mod").forEach((d) => d.addEventListener("toggle", () => { if (d.open) meOpen.add(d.dataset.mod); else meOpen.delete(d.dataset.mod); }));
    pane.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { meFilter = b.dataset.f; redraw(`[data-f="${meFilter}"]`); }));
    pane.querySelectorAll("[data-done]").forEach((c) => c.addEventListener("change", () => { setRead(c.dataset.done, c.checked); redraw(`[data-done="${c.dataset.done}"]`); }));
    pane.querySelectorAll("[data-all], [data-none]").forEach((b) => b.addEventListener("click", () => {
      const on = "all" in b.dataset, t = TRACKS.find((z) => z.id === (b.dataset.all || b.dataset.none));
      if (!confirm(`${on ? "Mark every chapter done" : "Clear all done ticks"} in “${t.title}”?`)) return;
      chapters(t).forEach((z) => { if (on) { if (!isRead(z.slug)) readSet[z.slug] = Date.now(); } else delete readSet[z.slug]; });
      store.set("lab-read", readSet); markTree(); redraw();
    }));
  };
  const showMe = () => {
    shown = null; hideBar();
    document.title = "My learning | Learning Lab";
    const read = notes.filter((x) => isRead(x.slug));
    const asks = openAsks(), doneAsks = marks.filter((m) => m.k === "ask" && m.done);
    const hls = marks.filter((m) => m.k !== "ask");
    const week = new Set(); for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); (days[dayKey(d)] || []).forEach((s) => week.add(s)); }
    // 12-week activity grid, Monday first
    const cells = []; const end = new Date(); const start = new Date(); start.setDate(end.getDate() - 83 - ((end.getDay() + 6) % 7));
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) { const n = (days[dayKey(d)] || []).length; cells.push(`<i class="l${n ? Math.min(4, Math.ceil(n / 2)) : 0}" title="${dayKey(d)}: ${n} page${n === 1 ? "" : "s"}"></i>`); }
    const markItem = (m) => {
      const x = bySlug.get(m.s);
      return `<li data-id="${m.id}"><a class="mi-where" href="#${m.s}${m.sec ? "/" + m.sec : ""}"><small>${esc(x ? x.track.title : "")} · ${esc(x ? x.title : m.s)}</small>${esc(m.secT)}</a>
        ${m.q ? `<blockquote>${esc(m.q)}</blockquote>` : `<p class="mi-whole">The whole section</p>`}
        ${m.n ? `<p class="mi-note">${esc(m.n)}</p>` : ""}
        <div class="mi-act">${m.k === "ask" ? `<button type="button" data-a="done">${m.done ? "Reopen" : "✓ Explained"}</button>` : ""}<button type="button" data-a="del">Remove</button></div></li>`;
    };
    const rated = Object.entries(rates).filter(([s]) => bySlug.has(s));
    detail.innerHTML = `
      <div class="pane me-pane">
        <p class="crumb">${icon("cap")}Your progress</p>
        <h1>My learning</h1>
        <p class="lead">Carry on where you stopped, and tick chapters as you finish them. It's saved in this browser only; use Backup at the bottom to move it to another device.</p>
        <div class="lab-stats">
          <div><b>${read.length}</b>of ${notes.length} chapters done</div><div><b>${streak()}</b>day streak</div>
          <div><b>${week.size}</b>${week.size === 1 ? "page" : "pages"} this week</div><div><b>${asks.length}</b>open ${asks.length === 1 ? "ask" : "asks"}</div><div><b>${hls.length}</b>${hls.length === 1 ? "highlight or note" : "highlights and notes"}</div>
          ${picked("d").length ? `<div><b>${picked("d").filter((v) => v.dr).length}/${picked("d").length}</b>good decisions</div>` : ""}${picked("g").length ? `<div><b>${picked("g").filter((v) => v.gr).length}/${picked("g").length}</b>right guesses</div>` : ""}
        </div>
        <div class="me-total"><i><b style="width:${share(read.length, notes.length)}%"></b></i><em>${read.length && !share(read.length, notes.length) ? "&lt;1" : share(read.length, notes.length)}% of everything</em></div>
        <section class="ov-sec"><h2>Continue learning</h2>${continueHtml()}</section>
        <section class="ov-sec"><h2>Practise today</h2><p class="ov-sub">${dueCards().length ? `${plural(dueCards().length, "question")} to repeat today.` : read.length ? "Five questions from chapters you've done." : "Five questions from any module you choose."} It takes about 10 minutes.</p>
          <div class="me-tools"><a class="btn-go" href="#practise">Practise ›</a></div></section>
        <section class="ov-sec"><h2>Speak and build</h2><p class="ov-sub">Answer an interviewer aloud, or repair something in the browser.</p>
          <div class="me-tools"><a class="btn-go" href="#mock">Mock interviews<span data-px="mock"></span> ›</a><a class="btn-go" href="#labs">Hands-on labs<span data-px="labs"></span> ›</a></div></section>
        <section class="ov-sec"><h2>Your modules</h2><p class="ov-sub">Open a module and tick each chapter you finish.</p>${trackerHtml()}</section>
        <section class="ov-sec"><h2>Last 12 weeks</h2><div class="heat">${cells.join("")}</div></section>
        <section class="ov-sec" id="asks"><h2>Needs more explanation</h2>
          <p class="ov-sub">Select any sentence in a note and choose <b>Explain more</b>, or press the <span class="sec-ask demo"></span> next to a heading. Then copy the list into a chat with Claude to get those places expanded.</p>
          ${asks.length ? `<div class="me-tools"><button type="button" class="btn-go" data-a="copy">Copy for Claude</button></div><ul class="mark-list">${asks.map(markItem).join("")}</ul>` : `<p class="empty-note">Nothing flagged yet.</p>`}
          ${doneAsks.length ? `<details class="me-more"><summary>Explained already (${doneAsks.length})</summary><ul class="mark-list">${doneAsks.map(markItem).join("")}</ul></details>` : ""}
        </section>
        ${rated.length ? `<section class="ov-sec"><h2>How pages landed</h2><div class="rated">${[[1, "Lost me"], [2, "Mostly"], [3, "Got it"]].map(([v, l]) => {
          const ps = rated.filter(([, r]) => r === v); return ps.length ? `<div><h3>${l} <em>${ps.length}</em></h3>${ps.map(([s]) => `<a href="#${s}">${esc(bySlug.get(s).title)}</a>`).join("")}</div>` : "";
        }).join("")}</div></section>` : ""}
        <section class="ov-sec"><h2>Highlights and notes</h2>${hls.length ? `<ul class="mark-list">${hls.slice().reverse().map(markItem).join("")}</ul>` : `<p class="empty-note">Select text in any note and choose Highlight or Note.</p>`}</section>
        ${window.LabStudy ? `<section class="ov-sec"><h2>Reminders</h2><label class="px-opt"><input type="checkbox" data-rest${store.get("lab-rest", 1) ? " checked" : ""}> <span><b>Remind me to stand up</b>After 25 minutes of learning.</span></label></section>` : ""}
        <section class="ov-sec"><h2>Backup and other devices</h2>
          <p class="ov-sub">Export here and import on your phone or another browser. Importing merges; nothing is lost.</p>
          <div class="me-tools"><button type="button" data-a="export">Export my learning</button><label class="file-btn">Import<input type="file" accept="application/json" hidden></label></div></section>
      </div>`;
    const pane = detail.querySelector(".me-pane");
    wireTracker(pane);
    const rm = pane.querySelector("[data-rest]"); if (rm) rm.addEventListener("change", () => store.set("lab-rest", rm.checked ? 1 : 0));
    practice().then((p) => p.counts()).then((n) => pane.querySelectorAll("[data-px]").forEach((e) => { const [a, b] = n[e.dataset.px]; e.textContent = ` ${a}/${b}`; })).catch(() => {});
    pane.querySelectorAll(".mark-list li button").forEach((b) => b.addEventListener("click", () => {
      const id = b.closest("li").dataset.id, m = marks.find((z) => z.id === id);
      if (!m) return;
      if (b.dataset.a === "del") marks = marks.filter((z) => z.id !== id); else m.done = !m.done;
      saveMarks(); const y = detail.scrollTop; showMe(); detail.scrollTop = y;
    }));
    const cp = pane.querySelector('[data-a="copy"]');
    if (cp) cp.addEventListener("click", async () => flash((await copyText(claudeText(openAsks()))) ? "Copied. Paste it into a chat with Claude." : "Couldn't copy; try again."));
    pane.querySelector('[data-a="export"]').addEventListener("click", async () => {
      const practised = await practice().then((p) => p.backup()).catch(() => undefined);
      const data = { v: 1, practised, at: new Date().toISOString(), read: readSet, pos, recent, marks, rates, days, picks, cards, path: store.get("lab-path", null) };
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
      a.download = `learning-lab-${dayKey()}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    pane.querySelector(".file-btn input").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        Object.entries(d.read || {}).forEach(([k, v]) => { readSet[k] = Math.max(readSet[k] || 0, v); });
        Object.entries(d.pos || {}).forEach(([k, v]) => { if (v && (!pos[k] || v.t > pos[k].t)) pos[k] = v; });
        store.set("lab-pos", pos);
        picks = { ...(d.picks || {}), ...picks }; store.set("lab-picks", picks);
        Object.entries(d.cards || {}).forEach(([k, v]) => { if (v && v.t && (!cards[k] || v.t > cards[k].t)) cards[k] = v; }); saveCards();
        const ids = new Set(marks.map((m) => m.id)); (d.marks || []).forEach((m) => { if (m && m.id && m.s && !ids.has(m.id)) marks.push(m); });
        Object.entries(d.rates || {}).forEach(([k, v]) => { if (!(k in rates)) rates[k] = v; });
        Object.entries(d.days || {}).forEach(([k, v]) => { days[k] = [...new Set([...(days[k] || []), ...v])]; });
        if (d.practised) (await practice()).merge(d.practised);
        store.set("lab-read", readSet); store.set("lab-rate", rates); store.set("lab-days", days); saveMarks(); markTree();
        flash("Imported and merged."); showMe();
      } catch (err) { flash("That file isn't a Learning Lab export."); }
    });
  };

  /* ---------- Practise today: five questions, and the hard ones come back ----------
     The questions are read straight from the notes: quiz questions, mini-challenges, scenarios and
     interview questions. Only your results are stored: "slug~id" -> { b: step, d: day it comes back, t: time }. */
  const BACK = [1, 3, 7, 16, 35, 90];             // days until a question returns, by step
  let cards = store.get("lab-cards", {});
  let run = store.get("lab-run", null);           // today's set: { day, src, keys, i, ok: [1 or 0] }
  let pracId = 0;
  const dayNo = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
  const slugOf = (k) => k.split("~")[0];
  const isMock = (s) => s.startsWith("mi-");       // a question from a mock interview, not from a chapter
  const inDays = (n) => (n === 1 ? "tomorrow" : `in ${n} days`);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const sources = {
    done: () => notes.filter((x) => isRead(x.slug)),
    open: () => notes.filter((x) => stateOf(x) === "doing"),
    all: () => notes,
  };
  const pool = (src) => (sources[src] ? sources[src]() : notes.filter((x) => x.track.id === src));
  const dueCards = (src = "done") => {
    const inSrc = src === "done" ? null : new Set(pool(src).map((x) => x.slug));
    return Object.entries(cards).filter(([k, c]) => c.d <= dayNo() && (isMock(slugOf(k)) ? !inSrc || src === "all" : bySlug.has(slugOf(k)) && (!inSrc || inSrc.has(slugOf(k))))).sort((a, b) => a[1].d - b[1].d).map(([k]) => k);
  };
  const pracBadge = () => { const b = document.getElementById("prac-badge"), n = dueCards().length; if (b) b.textContent = n ? `${n} to repeat` : ""; };
  const saveCards = () => { store.set("lab-cards", cards); pracBadge(); };

  const startsQ = (e) => e.tagName === "OL" || (e.tagName === "P" && /^\d+[.)]\s/.test(e.textContent)) || (e.tagName === "BLOCKQUOTE" && /mini-challenge|your turn|try this/i.test(e.textContent.slice(0, 40)));
  const questionsIn = (slug, md) => {
    const doc = new DOMParser().parseFromString(marked.parse(md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, ""), { gfm: true }), "text/html").body;
    const out = [], ids = new Set(); let head = null, inQ = false;
    const add = (q, a, sec, full) => {
      const text = q.map((e) => e.textContent).join(" "), html = (els) => els.map((e) => e.outerHTML).join("");
      if (text.trim().length < 12 || !a.length || !a.map((e) => e.textContent).join("").trim()) return;
      let h = 2166136261;
      for (const c of text.toLowerCase().replace(/[^a-z0-9]/g, "")) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
      const id = h.toString(36);
      if (ids.has(id)) return;
      ids.add(id); out.push({ key: `${slug}~${id}`, slug, sec, full, q: html(q), a: html(a) });
    };
    const div = (html) => { const d = doc.ownerDocument.createElement("div"); d.innerHTML = html; return d; };
    doc.querySelectorAll("pre code.language-mermaid").forEach((c) => c.parentElement.replaceWith(div("<p><em>There's a diagram here. You'll find it in the chapter.</em></p>")));
    doc.querySelectorAll('a[href^="#h-"]').forEach((a) => a.setAttribute("href", `#${slug}/${a.getAttribute("href").slice(1)}`));
    doc.querySelectorAll("h2, h3, details").forEach((e) => {
      if (e.tagName !== "DETAILS") {
        head = { id: "h-" + (kebab(e.textContent) || "section"), text: e.textContent };
        inQ = e.tagName === "H3" && /^Q\d+\.\s/.test(head.text);
        if (!inQ) return;
        // An interview question: the title and its scenario. The answer is the idea and the short answer
        const q = [div(`<p><strong>${esc(head.text.replace(/^Q\d+\.\s*/, ""))}</strong></p>`)], a = [];
        const rest = []; let short = false;
        for (let n = e.nextElementSibling; n && !/^H[1-4]$/.test(n.tagName); n = n.nextElementSibling) {
          const t = n.textContent.trim();
          if (n.tagName === "BLOCKQUOTE" && /^Scenario\b/.test(t)) q.push(n);
          else if (n.tagName === "BLOCKQUOTE" && /^The idea\b/.test(t)) a.push(n);
          else if (/^(Short answer|In plain English)\b/i.test(t)) { short = true; a.push(n); }
          else if (n.tagName === "P" && /^[A-Z][\w ]{2,30}:/.test(t) && n.firstElementChild && n.firstElementChild.tagName === "STRONG" && t.startsWith(n.firstElementChild.textContent.trim())) short = false;
          else if (short) a.push(n);
          else rest.push(n);
        }
        add(q, a.length ? a : rest, head.id, true);
        return;
      }
      const sum = e.querySelector("summary"), label = sum ? sum.textContent.trim() : "", pick = /^our pick/i.test(label);
      if (inQ || !(pick || /^(show )?answer$/i.test(label)) || e.parentElement.closest("details")) return;
      let q = [];
      if (e.parentElement.tagName === "LI") {
        const d = div(""); for (let n = e.previousSibling; n; n = n.previousSibling) d.prepend(n.cloneNode(true)); q = [d];
      } else {
        for (let n = e.previousElementSibling, k = 0; n && k < 9 && !/^(H[1-6]|DETAILS|HR)$/.test(n.tagName); n = n.previousElementSibling, k++) { q.unshift(n); if (!pick && startsQ(n)) break; }
        if (!pick && q.length && !startsQ(q[0])) q = q.slice(-1);
        q = q.map((n) => (n.tagName === "OL" ? div(n.lastElementChild.innerHTML) : n.cloneNode(true)));
        if (pick && head) q.unshift(div(`<p><strong>${esc(head.text.replace(/^\d+ · /, ""))}</strong></p>`));
        // "3." belongs to the page, not to the question
        const first = q[0] && document.createTreeWalker(q[0], 4).nextNode();
        if (first && !pick) first.data = first.data.replace(/^\s*\d+[.)]\s*/, "");
      }
      const a = e.cloneNode(true); a.querySelector("summary").remove();
      add(q, [div(a.innerHTML)], head && !/^check your/i.test(head.text) ? head.id : "", false);
    });
    return out;
  };
  const asked = new Map();                        // slug -> its questions, once loaded
  const questionsOf = async (slug) => {
    if (!asked.has(slug) && isMock(slug)) asked.set(slug, await (await practice()).cardsOf(slug).catch((e) => { if (e.message === "404") return []; throw e; }));
    if (!asked.has(slug) && isCv(bySlug.get(slug))) asked.set(slug, []);
    if (!asked.has(slug)) {
      const r = await fetch(`notes/${bySlug.get(slug).md}.md`, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      asked.set(slug, questionsIn(slug, await r.text()));
    }
    return asked.get(slug);
  };
  const findCard = async (k) => (await questionsOf(slugOf(k))).find((c) => c.key === k);
  // Old questions first, then new ones from different chapters
  const newRun = async (src) => {
    const keys = [];
    for (const k of dueCards(src)) {
      if (keys.length === 5) break;
      if (await findCard(k)) keys.push(k); else { delete cards[k]; saveCards(); }   // the question was changed or removed
    }
    const list = pool(src).map((x) => [Math.random(), x.slug]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
    for (let round = 0, more = true; keys.length < 5 && more && round < 5; round++) {
      more = false;
      for (const s of list) {
        if (keys.length === 5) break;
        const fresh = (await questionsOf(s)).filter((c) => !cards[c.key] && !keys.includes(c.key));
        if (fresh.length) { keys.push(fresh[Math.floor(Math.random() * fresh.length)].key); more = true; }
      }
    }
    return { day: dayNo(), src, keys, i: 0, ok: [] };
  };
  const showPractise = async (src) => {
    const id = ++pracId, live = () => id === pracId && location.hash === "#practise";
    shown = null; hideBar();
    document.title = "Practise today | Learning Lab";
    const want = src || store.get("lab-prac-src", "done");
    const opt = (v, l) => { const n = pool(v).length; return `<option value="${v}"${v === want ? " selected" : ""}>${esc(l)} (${n})</option>`; };
    const page = (inner) => {
      detail.innerHTML = `<div class="pane prac-pane">
        <p class="crumb">${icon("cycle")}10 minutes a day</p>
        <h1>Practise today</h1>
        <p class="lead">Five questions. Answer first, aloud if you can. Then open the solution.</p>
        <label class="prac-src">Questions from <select>${opt("done", "Chapters I've done")}${opt("open", "Chapters I've started")}${opt("all", "All chapters")}
          ${SHELVES.map((sh) => `<optgroup label="${esc(sh.title)}">${TRACKS.filter((t) => t.shelf === sh.id && t.id !== "cv" && chapters(t).length).map((t) => opt(t.id, t.title)).join("")}</optgroup>`).join("")}</select></label>
        ${inner}</div>`;
      detail.scrollTop = 0;
      detail.querySelector(".prac-src select").addEventListener("change", (e) => { store.set("lab-prac-src", e.target.value); run = null; showPractise(e.target.value); });
      return detail.querySelector(".pane");
    };
    const again = (pane) => pane.querySelectorAll("[data-more]").forEach((b) => b.addEventListener("click", () => { run = null; showPractise(); }));
    if (!pool(want).length && !dueCards(want).length) {
      page(`<div class="prac-card"><p>${want === "open" ? "You have no half-read chapters." : "You haven't marked a chapter as done yet."} Choose a module in the list above, or take questions from everywhere.</p>
        <div class="prac-act"><button type="button" class="btn-go">Use all chapters</button></div></div>`)
        .querySelector(".prac-act button").addEventListener("click", () => { store.set("lab-prac-src", "all"); run = null; showPractise("all"); });
      return;
    }
    let card;
    try {
      if (!run || run.day !== dayNo() || run.src !== want || !run.keys.length) {
        page(`<p class="note-loading">Choosing your questions…</p>`);
        const r = await newRun(want);
        if (!live()) return;
        run = r; store.set("lab-run", run);
      }
      while (run.i < run.keys.length && !(card = await findCard(run.keys[run.i]))) run.keys.splice(run.i, 1);
    } catch (e) {
      if (live()) again(page(`<div class="prac-card"><p>The questions couldn't be loaded. Check your connection and try again.</p><div class="prac-act"><button type="button" class="btn-go" data-more>Try again</button></div></div>`));
      return;
    }
    if (!live()) return;
    if (!card) return void pracEnd(page, again);
    const x = bySlug.get(card.slug) || { track: { icon: "users", title: "Mock interview" }, title: await (await practice()).title(card.slug) }, was = cards[card.key], step = was ? Math.min(was.b + 1, BACK.length - 1) : 1;
    const pane = page(`
      <p class="prac-dots" role="img" aria-label="Question ${run.i + 1} of ${run.keys.length}">${run.keys.map((k, n) => `<i class="${n < run.i ? (run.ok[n] ? "yes" : "no") : n === run.i ? "now" : ""}"></i>`).join("")}<span>Question ${run.i + 1} of ${run.keys.length}${was ? " · you've seen this one before" : ""}</span></p>
      <div class="prac-card">
        <p class="prac-from">${icon(x.track.icon)}<span>${esc(x.track.title)} · ${esc(x.title)}</span></p>
        <div class="prose" tabindex="-1"><div class="prac-q">${card.q}</div></div>
        <div class="prac-act"><button type="button" class="btn-go" data-show>Show the answer</button><button type="button" data-read>🎧 Read it to me</button></div>
      </div>`);
    const prose = pane.querySelector(".prose"), act = pane.querySelector(".prac-act");
    const tidyUp = (el) => {
      if (window.hljs) el.querySelectorAll("pre code").forEach((c) => hljs.highlightElement(c));
      el.querySelectorAll("a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
    };
    const read = (el) => { if (!window.LabReader) return; const r = document.createRange(), t = document.createTreeWalker(el, 4); let n = t.nextNode(); while (n && !n.data.trim()) n = t.nextNode(); if (!n) return; r.selectNodeContents(n); LabReader.sync(); LabReader.from(r); };
    tidyUp(prose);
    if (run.i) prose.focus({ preventScroll: true });
    act.querySelector("[data-read]").addEventListener("click", () => read(prose));
    act.querySelector("[data-show]").addEventListener("click", () => {
      const a = document.createElement("div"); a.className = "prac-a"; a.tabIndex = -1;
      a.innerHTML = `<h4>Answer</h4>${card.a}`;
      prose.append(a); tidyUp(a);
      act.innerHTML = `<p>Did you know it?</p><button type="button" data-ok="1">✓ I knew it <small>back ${inDays(BACK[step])}</small></button><button type="button" data-ok="0">↺ Not yet <small>back tomorrow</small></button>
        <span class="prac-more"><button type="button" data-read>🎧 Read the answer</button><a href="#${isMock(card.slug) ? "mock/" : ""}${card.slug}${card.sec ? "/" + card.sec : ""}">${isMock(card.slug) ? "Open the interview" : card.full ? "Full answer" : "Open the chapter"} ›</a></span>`;
      a.focus({ preventScroll: true });
      act.querySelector("[data-read]").addEventListener("click", () => read(a));
      act.querySelectorAll("[data-ok]").forEach((b) => b.addEventListener("click", () => {
        const ok = +b.dataset.ok, n = ok ? step : 0;
        cards[card.key] = { b: n, d: dayNo() + BACK[n], t: Date.now() };
        run.ok[run.i++] = ok; store.set("lab-run", run); saveCards(); logDay(card.slug);
        showPractise();
      }));
    });
  };
  const pracEnd = (page, again) => {
    const n = run.keys.length, ok = run.ok.filter(Boolean).length, no = run.keys.filter((k, i) => !run.ok[i]);
    if (!n) return void again(page(`<div class="prac-card"><p>There are no new questions here. You've seen them all, and none has to be repeated today. Choose another module in the list above.</p></div>`));
    const total = Object.keys(cards).length, due = Object.values(cards).filter((c) => c.d === dayNo() + 1).length;
    const pane = page(`<div class="prac-card prac-end">
        <h2 tabindex="-1">${ok === n ? "All of them. Very good!" : `You knew ${ok} of ${n}.`}</h2>
        <p>${no.length ? `${no.length === 1 ? "One question comes" : `${no.length} questions come`} back tomorrow. Read about ${no.length === 1 ? "it" : "them"} again:` : "They'll come back later, to check that you still know them."}</p>
        ${no.length ? `<ul>${[...new Set(no.map(slugOf))].map((s) => (bySlug.has(s) ? `<li><a href="#${s}">${esc(bySlug.get(s).title)}</a></li>` : `<li><a href="#mock/${s}">The mock interview</a></li>`)).join("")}</ul>` : ""}
        <div class="prac-act"><button type="button" class="btn-go" data-more>Five more</button><a href="#me">My learning ›</a></div>
        <p class="prac-sum">You've practised ${plural(total, "question")} so far. Tomorrow: ${due} to repeat.</p>
      </div>`);
    again(pane);
    pane.querySelector("h2").focus({ preventScroll: true });
  };

  /* ---------- Routing: /learning/#<slug> ---------- */
  const route = () => {
    const raw = location.hash.slice(1);
    const st = history.state || {};
    if (raw === "search" || raw.startsWith("search/")) {
      let query = "";
      try { query = decodeURIComponent(raw.slice(7).replace(/\+/g, " ")); } catch (e) { /* keep empty */ }
      if (document.activeElement !== q) { q.value = query; filter(); }
      tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
      showSearch(query);
      setSide(false);
      return;
    }
    if (raw === "me") {
      tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
      const me = tree.querySelector(".me-link"); me.classList.add("on"); me.setAttribute("aria-current", "page");
      showMe(); detail.scrollTop = st.y || 0; setSide(false); return;
    }
    if (raw === "practise") {
      tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
      const pr = tree.querySelector(".prac-link"); pr.classList.add("on"); pr.setAttribute("aria-current", "page");
      showPractise(); setSide(false); return;
    }
    if (/^(mock|labs)(\/[\w-]+)?$/.test(raw)) {
      tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
      const a = tree.querySelector(`.px-link[href="#${raw.split("/")[0]}"]`); a.classList.add("on"); a.setAttribute("aria-current", "page");
      loadId++; shown = null; hideBar(); setSide(false);
      practice().then((p) => { if (location.hash === "#" + raw) return p.show(raw); }).catch(() => { detail.innerHTML = `<div class="pane"><p class="note-loading">This page couldn't be loaded. Check your connection and reload.</p></div>`; });
      return;
    }
    if (raw.startsWith("path/")) {
      const p = pathById.get(raw.slice(5));
      tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
      if (p) { showPath(p); detail.scrollTop = st.y || 0; setSide(false); return; }
    }
    let slug = raw, section;
    try { [slug, section] = decodeURIComponent(raw).split("/"); } catch (e) { /* malformed link */ }
    // In-note heading links (#h-...) just scroll within the open note
    const target = slug.startsWith("h-") && document.getElementById(slug);
    if (target) { unfold(target); target.scrollIntoView(); return; }
    const x = bySlug.get(slug);
    const pane = detail.querySelector(".pane");
    // Words to highlight: from a result just opened, remembered on this history entry,
    // or carried over while moving around the same note
    let query = st.q || null, fromSearch = !!st.fromSearch;
    if (pendingQ != null) { query = pendingQ; fromSearch = true; }
    else if (!("q" in st) && x && shown === slug && pane) query = pane.dataset.q || null;
    pendingQ = null;
    if (x && (st.q !== query || !!st.fromSearch !== fromSearch)) history.replaceState({ ...st, q: query, fromSearch }, "");
    tree.querySelectorAll("a").forEach((a) => {
      const on = x ? a.dataset.slug === slug : a.matches('.home-link[href="#"]');
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (x) {
      tree.querySelector(`[data-track="${x.track.id}"]`).open = true;
      const sub = tree.querySelector(`a[data-slug="${slug}"]`).closest(".sub-grp");
      if (sub) sub.open = true;
      const sec = section && section.startsWith("h-") ? section : null;
      if (shown === slug && pane) {
        // Same note already open: no reload, just move (and re-highlight if the words changed)
        if ((pane.dataset.q || null) !== query) searchBar(pane, detail.querySelector(".prose"), query, sec);
        const el = sec && document.getElementById(sec);
        if (st.y != null) { if (pane.openPart) pane.openPart(st.pt); detail.scrollTop = st.y; } else if (el) { unfold(el); el.scrollIntoView(); } else if (!sec) detail.scrollTop = 0;
      } else {
        detail.scrollTop = 0;
        showTopic(x, sec, st.y, query);
      }
    } else { shown = null; overview(); detail.scrollTop = st.y || 0; }
    setSide(false);
  };
  window.addEventListener("hashchange", route);
  pracBadge();
  // After a reload the browser may have forgotten the last scroll position
  try { const l = JSON.parse(sessionStorage.getItem("lab-y")); if (l && l.h === location.hash && history.state && history.state.y != null) history.replaceState({ ...history.state, y: l.y, pt: l.pt }, ""); } catch (e) { /* start at the top */ }
  route();
})();
