---
title: Case study 6 · Proximity search
track: System Design
date: 2026-12-01
summary: Design "PulseStream Local", a nearby search for pop-up shops, creator events and moving sellers for 100 million daily users, covering geohashes, quadtrees, S2 and H3 cells, caching by cell, ranking, busy areas, location privacy and the Azure choices from Cosmos DB to Redis GEO and Azure Maps.
---

Two hundred creators look up at the big screen on a café stage. The loading icon turns and turns. Then the pins appear, and they are in another city. After this page, you can find the right places near a person fast, even on a festival square. You can also show a moving seller on a map without telling everybody where they live.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a location can become a one-dimensional search key.
- Compare geohash, quadtrees and other cell systems.
- Store fixed places and moving sellers in different ways.
- Cache results by area and rank them for each user.
- Choose the Azure geo option that fits your needs.

## In short

"Show me things near me" sounds like one SQL query. At 100 million daily users it is a **spatial indexing** problem (finding things by location, fast):

- Turn a two-direction question ("within 3 km of this point") into a one-direction lookup that a database can do fast.
- Keep that index up to date when some of the "things" are **moving**.
- Cache results for each area, so festival crowds do not overload the index.

> **Related tracks:** [Databases in Depth: Ch 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale).

Geohashes, quadtrees and hexagon cells are the three classic tools. Azure gives you ready-made location indexes in Cosmos DB, Azure SQL, Azure AI Search and Redis. This page shows when to use which.

## Words you need

| Word | Simple meaning |
|---|---|
| Proximity | Being near |
| Latitude / longitude | Two numbers for a point on Earth: north–south and east–west |
| Spatial index | An index that helps find things by location |
| Cell | A small area of the map with its own ID |
| Geohash | A short text code that names a rectangle on Earth |
| Quadtree | A map that splits busy areas into 4 smaller squares, again and again |
| Partition key | The value that decides where a database stores a record |
| Cache | A fast temporary copy of results |
| TTL (time to live) | How long a cached item is kept |
| QPS | Queries per second |
| Hot area | An area that gets far more requests than others |
| Ephemeral | Short-lived. It is fine to lose it. |
| Great-circle distance | The real distance over the curved surface of the Earth |
| Trilateration | Finding a point from its distance to three other points |

## The story

PulseStream now has 100 million daily users and a new idea: **PulseStream Local**.

- Creators run pop-up shops (short-term shops), meet-and-greets and live-shopping events in real places.
- Street sellers and food trucks turn on "live mode", and their pins move on a map.
- Buyers want pickup points near home.

Rajesh shows it on launch day in Pune. Raju opens the Local tab near FC Road. He sees nothing for six seconds. Then he sees pins from **Mumbai**.

Rajesh is on a small stage in a café. The tab is shown on a large screen for 200 creators. The loading icon turns for six long seconds. Then the map jumps 120 km west. Somebody at the back laughs. Rajesh does not.

Amit opens the query:

```sql
SELECT * FROM Places
WHERE Lat BETWEEN @lat - 0.03 AND @lat + 0.03
  AND Lon BETWEEN @lon - 0.03 AND @lon + 0.03;
```

"It uses the `Lat` index," Amit says. "Then it scans every place in a **strip across the whole planet** at that latitude. It checks longitude row by row. Also, 0.03 degrees of longitude is not the same distance everywhere."

Nisha, who owns the data stores, adds the second problem: "The Mumbai pins come from the cache. We cached results by **city name**. The city lookup for that point was wrong."

Then the festival weekend comes. Two hundred thousand sellers turn on live mode. Each phone sends its location every few seconds. The `Places` table spends all its time updating rows.

Meera sets the target: **"Nearby results in under 100 ms, correct to the street, live sellers fresh within 30 seconds, and nobody's home address leaked."** This page is that design.

> **Aha!** Databases are very good at sorting in **one direction**: a B-tree (the normal database index) sorts by a single key. A map has **two directions**. Every method on this page is a trick to turn 2D into 1D (or into a tree) **while keeping nearby points close together**.

## Step 1 · Requirements

**In plain English:** nearby search promises three things:

- the right places
- fast enough to move the map around
- never more of a person's location than they agreed to share.

"Why do we need the third one?" asks Rajesh. "Buyers *want* to find the food truck."

"The truck, yes," says Meera. "Not the house where it stands at night."

**The everyday analogy:** a good hotel concierge (help desk person). She knows every shop you can walk to. She knows which food cart is at the gate right now. She would never tell a stranger where a seller lives. Unlike her, Local answers 21,000 guests a second.

### Functional

1. **Nearby search:** given a location and a radius (500 m to 25 km), return places (pop-up shops, events, pickup points) and **live sellers**. Sort them by a mix of distance and relevance, in pages.
2. **Map view:** return what is inside the visible map rectangle (a bounding box). Group pins into clusters when zoomed out.
3. **Filters:** category, "open now", "has a live Drop", minimum rating.
4. **Place management:** creators add and edit places (not often) and remove them.
5. **Live mode:** a moving seller's position updates while live, and buyers see it move.
6. **Place details** and **directions** (passed to a routing service).

### Non-functional

| Requirement | Target | Why |
|---|---|---|
| Search latency | p95 under **100 ms** server time | It is a map. People move and zoom all the time. |
| Freshness, static places (places that do not move) | A new place can be found within **1 minute** | Creators check their pin straight away |
| Freshness, live sellers | Position within **30 seconds** of the real one | "It says the truck is here, but it left" is a bad experience |
| Availability | 99.95% | Local earns money during Drops |
| Accuracy | Correct distances (great-circle), no errors between cities | Trust |
| Privacy | Show a person's exact position only as far as they agreed. Keep no more location history than needed. | Law and safety |

### Out of scope

We do not cover turn-by-turn navigation (we pass users to Azure Maps or the phone's maps app), delivery dispatch, or indoor maps.

> **Boundary check:** "correct to the street" is for **places**. Live people are shown only to about 100 m, on purpose. One field, `precisionM`, settles the accuracy and privacy rows. We do not have to weaken both everywhere.

**Edge cases and exceptions:**

- **A weak GPS signal.** Indoors, a phone may report 300 m accuracy. Use the reported `accuracyM`: search a little wider and label the location as approximate. Do not promise "420 m".
- **"Open now" across time zones.** The place's time zone decides, not the server's or the user's (follow-up 5).

> **Mini-challenge:** Rajesh wants live sellers "fresh within 5 seconds". What does that cost?

<details><summary>Answer</summary>

Every live phone would have to send every 5 seconds. That is 200,000 ÷ 5 = 40,000 writes a second at peak, and empty batteries for sellers. Offer 30 seconds for search results. Send faster updates only to buyers who are watching one seller's pin (Deep dive 6).

</details>

## Step 2 · Back-of-the-envelope

See [Numbers every engineer should know](#sd-numbers) for the method.

**The everyday analogy:** before a cricket match, a tea stall owner does not count tea leaves. He guesses crowd × cups each and checks he has enough gas. The tea is rarely the problem. Here, static places are the tea leaves (very small). Live writes and festival crowds are the gas.

### Searches (the read side)

DAU means daily active users.

```text
DAU                          = 100,000,000
Share opening Local each day = 20% -> 20,000,000 users
Searches per Local user/day  = 5 (plus map pans)
Map pans that trigger fetch  = x3
Search requests per day      = 20M x 5 x 3 = 300,000,000
Average QPS = 300,000,000 / 86,400 ~ 3,500 QPS
Peak QPS (evening x3, festival x2)
                             ~ 3,500 x 6 ~ 21,000 QPS
```

### Places (static data)

```text
Static places     = 5,000,000
                    (shops, events, pickup points)
Record size       ~ 1 KB (name, category, hours,
                    rating, location)
Total place data  ~ 5 GB
Geo index entry   ~ 8-byte cell ID + 16-byte place ID
                    + overhead ~ 40 bytes
Geo index size    ~ 5,000,000 x 40 B ~ 200 MB
                    -> fits in memory on one machine
New/edited places ~ 50,000 a day
                    -> under 1 write/s on average
```

> **Aha!** The static index is **very small**: 200 MB fits in memory many times over. Static places are **not** a big-data problem. The hard parts are:
> - **QPS** (21k/s)
> - **live sellers** (many writes)
> - **hot areas** (everyone searching the same festival square).

### Live sellers (the write side)

```text
Sellers live at peak  = 200,000
Naive update interval = every 5 s
Naive write rate      = 200,000 / 5 = 40,000 writes/s
Throttled (every 15 s, or on moving > 50 m,
whichever is later)
                      ~ 200,000 / 15
                      ~ 13,000 writes/s worst case
Most sellers stand still (a stall moves rarely):
realistic             ~ 3,000-5,000 writes/s
Memory for live positions
                      = 200,000 x ~100 bytes ~ 20 MB
```

### Cache

```text
Cache key        = (cell at precision 6,
                    category filter, radius bucket)
Precision-6 cell ~ 1.2 km x 0.6 km
Active cells at peak (urban India + other markets)
                 ~ 200,000
Payload per cached result page
                 ~ 4 KB (top 50 IDs + distances
                   + small fields)
Cache memory     ~ 200,000 cells x ~10 filter combos
                   x 4 KB ~ 8 GB
```

8 GB fits easily in Azure Managed Redis.

### Bandwidth

```text
Response size ~ 6 KB (50 results, compressed JSON)
Peak egress   = 21,000 x 6 KB ~ 126 MB/s
              ~ 1 Gbps (easy)
```

> **Boundary check:** these averages hide crowding. 21,000 QPS spread across India is easy. The real test is a few thousand a second on one festival square, all in one cell. Deep dives 5 and 7 are made for that.

> **Mini-challenge:** Nisha suggests caching at precision 7 (153 m cells) "for more accurate results". What happens to cache memory and hit rate?

<details><summary>Answer</summary>

Each precision-6 cell splits into 32 precision-7 cells. So a busy area could need up to 32× as many keys. Each key is shared by about 32× fewer people, so the hit rate falls.

Accuracy does not improve, because the re-rank for each user already computes exact distances. Keep large cells for keys, and do the exact ranking per user.

</details>

## Step 3 · API design

**The everyday analogy:** the Indian post office sorts by the six-digit PIN code, not by the city name you wrote. Write "Mumbai" with a Pune PIN and your letter goes to Pune. The API works the same way. Coordinates are the PIN code, and the server works out any name from them.

```http
GET /v1/local/nearby?lat=18.5204&lon=73.8567&radiusM=3000&category=popup&openNow=true&limit=50&cursor=…
200 OK
{ "results": [
    { "placeId": "pl_01JD…", "type": "popup", "name": "Priya's Diwali Pop-up",
      "distanceM": 420, "rating": 4.8, "openNow": true, "hasLiveDrop": true,
      "location": { "lat": 18.5231, "lon": 73.8542 } },
    { "placeId": "sl_live_7731", "type": "liveSeller", "name": "Chai on Wheels",
      "distanceM": 610, "updatedSecondsAgo": 12,
      "location": { "lat": 18.5251, "lon": 73.8590, "precisionM": 100 } } ],
  "nextCursor": "…" }

GET /v1/local/map?minLat=…&minLon=…&maxLat=…&maxLon=…&zoom=14
→ results inside the box, clustered server-side when zoom < 13 ("38 places here")

POST /v1/places                      (creator creates a place: address is geocoded server-side)
PATCH /v1/places/{placeId}
DELETE /v1/places/{placeId}

POST /v1/live/sessions               (seller starts live mode, consents to sharing)
PUT  /v1/live/sessions/{sessionId}/location
{ "lat": 18.5251, "lon": 73.8590, "accuracyM": 8, "ts": "…" }
DELETE /v1/live/sessions/{sessionId} (stop sharing: removes the pin immediately)
```

"The app knows the city," says Amit. "It could send `city=Pune` and save us a step."

"On launch day, a city name brought us pins from Mumbai," says Nisha. "Send me the coordinates. I'll work out the rest."

Design notes:

- **Never trust a city or area name sent by the app.** The server works out the cell and region from the coordinates. This is what went wrong in the launch demo.
- The response for live sellers includes **`precisionM`**. On purpose, we **snap** (round) a person's position to a rougher grid (Deep dive 7).
- `GET /nearby` can be cached per cell (Deep dive 5). The cursor (page marker) records the set of cells and the ranking used, so pages stay stable.

> **Boundary check:** working it out on the server fixes **wrong** area names, not **false** coordinates. An app can fake its GPS. For search, that harms only the person faking it. But a stalker could use it to find a seller's exact spot. That is why we limit the number of search starting points (Deep dive 7).

**Edge cases and exceptions:**

- **Swapped coordinates still look valid.** `lat=73.8567&lon=18.5204` is a real point in the Barents Sea, north of Norway. No error, and no results. Only a single `GeoPoint` type in the app code prevents this.
- **A map box across the antimeridian** (the ±180° line) has `minLon > maxLon` (Fiji, the Pacific). Split it into two boxes. Do not reject it.

## Step 4 · Data model

**In plain English:** places are stored in Cosmos DB under a two-level key: a big region, then a neighbourhood inside it. So a nearby search reads a few neighbourhoods in one region, not the whole container.

**The everyday analogy:** a PIN code. The first digit names a zone, the first three a sorting district, and all six a post office. A postman in Pune never opens Kolkata's bags. But PIN areas follow government borders and differ a lot in size. Geohash cells are only geometry.

### Places (static): Cosmos DB container `places`

"Two levels?" asks Amit. "The big region alone is simpler."

"Then all of Pune has one key," says Nisha. "And on a festival evening, everybody asks for it at once."

Partition key: **hierarchical** (two levels) `/regionCell` + `/geohash5`.

- `regionCell` is a precision-3 geohash (about 156 km × 156 km).
- `geohash5` is about 4.9 km.

A nearby query with a 3 km radius reads only a few logical partitions **within one region cell**, not the whole container.

Look at the dotted arrow. It leads to everything that the query never opens:

```mermaid
flowchart TB
  q["Nearby query<br/>3 km around Raju in Pune"] --> rc["Level 1: regionCell tek<br/>precision 3, about 156 km"]
  rc --> a["Level 2: geohash5 tek92<br/>about 4.9 km"]
  rc --> b["Level 2: a neighbouring<br/>geohash5 cell"]
  rc -.->|"never touched"| c["Every other geohash5<br/>partition in tek"]
  a --> d["Place documents<br/>geohash7 such as tek92es"]
  b --> e["Place documents"]
```

```json
{
  "id": "pl_01JD8M2…",
  "regionCell": "tek",
  "geohash5": "tek92",
  "geohash7": "tek92es",
  "type": "popup",
  "name": "Priya's Diwali Pop-up",
  "creatorId": "c_priya",
  "location": { "type": "Point", "coordinates": [73.8542, 18.5231] },
  "category": ["fashion", "drops"],
  "hours": [ { "day": "Sat", "open": "11:00", "close": "21:00", "tz": "Asia/Kolkata" } ],
  "rating": 4.8,
  "status": "active",
  "updatedAt": "…"
}
```

Note the GeoJSON order: **`[longitude, latitude]`**. Mixing up this order is the most common map bug in the world. Your pins end up in the sea or in another country. In one of our tests, Amit's favourite tea stall opened in the Barents Sea.

> **Boundary check:** the two-level key keeps a query inside one region cell only when the whole circle fits inside it. Near a precision-3 border, a 3 km search touches two region cells. The trade-offs table accepts this cost.

**Edge cases and exceptions:**

- **A pop-up moves.** A creator moves her pop-up 6 km, into a different `geohash5`. Cosmos DB cannot change a partition key value in place. So the edit handler must delete the record and create it again. It must also clear the caches of the old **and** new cells.
- **A mall with 300 shops at one point.** This is fine for the partition. But return one "300 places here" cluster, not 300 pins on top of each other.

### Live sellers: Azure Managed Redis

```text
GEO set per region cell:
  live:geo:{regionCell}    member = sessionId,
                           position = (lon, lat)
Last-seen sorted set:
  live:seen:{regionCell}   member = sessionId,
                           score = unix time
Session hash:
  live:s:{sessionId}       name, sellerId, precisionM,
                           category ...
                           (TTL 2 min, refreshed)

The braces in live:geo:{tek} and live:seen:{tek} are a
Redis hash tag: both keys land in the same cluster slot.
```

Live positions are **ephemeral** (short-lived). If Redis loses them, sellers send them again within a minute. For example, the pin of a food truck disappears. With the next message from its phone, it is back. The lasting record *that a session happened* goes to Cosmos DB, with only the rough area and times.

### Search index: Azure AI Search (optional, for text + geo)

It has an `Edm.GeographyPoint` field for `location`, plus `name` and `category` that can be searched. We use it when the query has words ("vegan pop-up near me"). "Geo" means based on location.

## Step 5 · High-level design

**The everyday analogy:** a railway station has a printed timetable (rarely changes, must be right). It also has a live tracker for each train (changes all the time, fine to lose for a minute). Nobody prints the tracker or puts the timetable on GPS. Places are the timetable. Sellers are the tracker.

```mermaid
flowchart TB
  subgraph Clients["Clients"]
    APP["PulseStream app<br/>Local tab + map"]
    SELL["Seller app<br/>live mode"]
  end
  APP --> FD["Front Door + WAF"]
  SELL --> FD
  FD --> API["Local API"]
  API --> CACHE["Redis: results per cell"]
  API --> GEO["Geo query layer"]
  GEO --> PL["Cosmos DB: places<br/>spatial index"]
  GEO --> LIVE["Redis GEO: live sellers"]
  GEO --> SRCH["AI Search: text + geo"]
  API --> RANK["Ranker"]
  API --> MAPS["Azure Maps<br/>geocode, route, tiles"]
  PL -.->|"change feed"| INV["Cache invalidator"]
  INV -.-> CACHE
```

The two kinds of data go to two stores:

- **Static places** (few writes, many reads, must not be lost) live in Cosmos DB with a spatial index. A copy goes to AI Search for text queries.
- **Live sellers** (many writes, must be fresh, can be lost and sent again) live in Redis GEO.

The query layer joins both, the ranker puts them in order, and a cache per cell in front answers repeated questions.

**Worked example:** Raju searches "pop-ups, open now, 3 km".

- The cell cache has 200 candidates (possible results).
- `GEOSEARCH` adds 12 live sellers.
- The server joins and ranks them, and returns 50 results in about 15 ms (illustrative).

> **Boundary check:** two stores mean two levels of freshness. A seller who also has a fixed shop can appear twice: as the shop and as a moving pin. Remove the duplicate by `sellerId` when joining. Keep the live pin while the session is live.

> **Mini-challenge:** why not keep live positions in Cosmos DB too, with a short TTL, and have only one store?

<details><summary>Answer</summary>

That means thousands of lasting writes a second. Each one pays for copying and indexing, for data that is useless 2 minutes later. Redis keeps it in memory at a much lower cost.

Losing it costs one minute of re-sends. Use the lasting store for what must survive, and the fast one for what must be fresh.

</details>

## Step 6 · Deep dives

> [!IMPORTANT]
> Search the neighbouring cells too, then check the exact distance. A close place can be just across a cell border.

### Deep dive 1 · Why the naive query fails, and what "squash 2D into 1D" means

"But the query uses an index," says Rajesh. "Isn't an index always fast?"

"It's fast for one question: who has this latitude?" says Nisha. "The answer is a strip around the whole planet. Raju wanted one street."

"Naive" means the simple first attempt. The `BETWEEN` query fails in three ways.

**The everyday analogy:** you look for your neighbours by first listing everyone born in your year. You get a long list, mostly strangers who live far away, and you still check addresses one by one. A spatial index is like asking the street directory instead.

1. **Normal indexes work in one direction.** An index on `Lat` finds the strip of the planet between two latitudes. That strip holds every place at that latitude, from Pune to Mexico. The database then checks longitude row by row. An index on `(Lat, Lon)` does not help much either: inside a range of latitudes, the longitudes are not sorted together.
2. **Degrees are not distances.** One degree of latitude is about 111 km everywhere. One degree of longitude is about 111 km × cos(latitude): roughly 105 km in Pune, 56 km in Oslo and 0 km at the poles. A square in degrees is a squeezed rectangle on the ground.
3. **A box is not a circle.** "Within 3 km" is a circle. You still have to compute the **great-circle distance** (with the haversine formula, or the database's own distance functions) and remove the corners.

The fix: **cut the world into cells**. Give every cell an ID that **sorts so that nearby cells have nearby IDs**, and index the cell ID. The query becomes:

1. Find the few cells that cover the circle.
2. Look up those cell IDs (fast one-direction index lookups).
3. Compute exact distances for the small set of candidates and remove the extra ones.

**Worked example:** the launch query's box is ±0.03°. North–south, that is ±3.3 km anywhere. East–west, it is ±3.2 km in Pune but ±1.7 km in Oslo. The same code returns a box half as wide in Norway.

> **Boundary check:** cells only make the candidate set smaller. They never replace the exact distance. Haversine treats the Earth as a perfect ball, and is off by well under 1%. That is fine at 3 km, not for land surveys.

Geohash, quadtrees, S2 and H3 are four ways to define the cells.

```text
naive: scan a stripe        cells: look up 9 boxes
+------------------------+  +---+---+---+
|########################|  |   |   |   |
|### all of this ########|  +---+---+---+
|### latitude, planet ###|  |   | * |   |  * = you
|########################|  +---+---+---+
+------------------------+  |   |   |   |
                            +---+---+---+
```

### Deep dive 2 · Geohash, step by step

A **geohash** is a short text like `tek92es` that names a rectangle on Earth. Each extra character makes the rectangle about 32 times smaller. Texts that **start the same way are (usually) close together**. So a "starts with" query means "everything in this area".

**The everyday analogy:** twenty questions with a map. "East of Greenwich?" Yes. "North of the equator?" Yes. Each answer cuts the map in half, and every five answers become one letter. But two people on either side of a line get opposite answers to one question, however close they stand. That is the edge problem below.

**The algorithm in plain English** (turning a point into a geohash):

1. Start with the whole world: longitude −180 to +180, latitude −90 to +90.
2. **Cut longitude in half.** If the point's longitude is at or above the middle, write bit `1` and keep the upper half. Otherwise write `0` and keep the lower half.
3. **Cut latitude in half** the same way, and write a bit.
4. **Take turns**: longitude, latitude, longitude, latitude… Each bit halves one direction.
5. Every **5 bits** become one character from the base-32 alphabet `0123456789bcdefghjkmnpqrstuvwxyz` (no a, i, l or o).
6. Stop at the precision (level of detail) you want.

**Worked example: Pune, 18.5204° N, 73.8567° E**

| Bit | Dimension | Range before | Middle | Point is… | Bit |
|---|---|---|---|---|---|
| 1 | lon | −180 … 180 | 0 | ≥ 0 | 1 |
| 2 | lat | −90 … 90 | 0 | ≥ 0 | 1 |
| 3 | lon | 0 … 180 | 90 | < 90 | 0 |
| 4 | lat | 0 … 90 | 45 | < 45 | 0 |
| 5 | lon | 0 … 90 | 45 | ≥ 45 | 1 |

The first five bits, `11001` = 25, are character 25 in the alphabet: **`t`**.

| Bit | Dimension | Range before | Middle | Point is… | Bit |
|---|---|---|---|---|---|
| 6 | lat | 0 … 45 | 22.5 | < 22.5 | 0 |
| 7 | lon | 45 … 90 | 67.5 | ≥ 67.5 | 1 |
| 8 | lat | 0 … 22.5 | 11.25 | ≥ 11.25 | 1 |
| 9 | lon | 67.5 … 90 | 78.75 | < 78.75 | 0 |
| 10 | lat | 11.25 … 22.5 | 16.875 | ≥ 16.875 | 1 |

The next five bits, `01101` = 13, give **`e`**. Keep going, and Pune's centre becomes **`tek92es`** at precision 7. A shop about 1.4 km away, near FC Road, gets **`tek92mq`**. Both start with `tek92`: the same precision-5 cell, roughly 5 km across.

**Precision table** (cell size at the equator; cells get narrower east–west as you move away from it):

| Characters | Cell width × height (approx.) | Typical use |
|---|---|---|
| 3 | 156 km × 156 km | Region/shard key |
| 4 | 39.1 km × 19.5 km | City level |
| 5 | 4.9 km × 4.9 km | Neighbourhood partition |
| **6** | **1.2 km × 0.61 km** | **Cache key, "nearby" default** |
| 7 | 153 m × 153 m | Street block |
| 8 | 38 m × 19 m | Building |
| 9 | 4.8 m × 4.8 m | Door level (too exact for privacy) |

**The edge problem.** Two points 10 metres apart can be on opposite sides of a cell border and share **no** starting letters at all. The classic example is the equator or the prime meridian, but it happens at every border. So **always search the cell plus its 8 neighbours**, then compute real distances.

**The query algorithm in plain English:**

1. Choose a precision whose cell is about the size of the search radius (3 km → precision 5; 500 m → precision 6 or 7).
2. Compute the user's cell and its **8 neighbours**: 9 cells.
3. Fetch all places whose geohash starts with any of those 9 prefixes (starting letters). That is 9 range scans on an indexed text column, or 9 single lookups if you store the cell at that precision.
4. Compute the haversine distance for each candidate and remove those outside the radius.
5. If there are too few results, drop one character (bigger cells) and repeat.

The same query as a flow chart, including the loop that widens the search:

```mermaid
flowchart TB
  start["Location and radius"] --> prec["Pick a precision<br/>cell about the radius size"]
  prec --> nine["The user's cell<br/>plus its 8 neighbours"]
  nine --> fetch["Fetch places in<br/>those 9 prefixes"]
  fetch --> dist["Haversine distance<br/>drop those outside the radius"]
  dist --> enough{"Enough results?"}
  enough -->|"yes"| done["Rank and return"]
  enough -->|"no"| wider["Drop one character<br/>cells about 32 times bigger"]
  wider --> nine
```

```csharp
// Geohash encode + neighbours — shape only, for teaching. Use a tested library in production.
public static class GeoHash
{
    private const string Base32 = "0123456789bcdefghjkmnpqrstuvwxyz";

    public static string Encode(double lat, double lon, int precision = 7)
    {
        double latMin = -90, latMax = 90, lonMin = -180, lonMax = 180;
        var sb = new StringBuilder(precision);
        bool evenBit = true;           // start with longitude
        int bit = 0, ch = 0;

        while (sb.Length < precision)
        {
            if (evenBit)
            {
                double mid = (lonMin + lonMax) / 2;
                if (lon >= mid) { ch = (ch << 1) | 1; lonMin = mid; }
                else            { ch <<= 1;           lonMax = mid; }
            }
            else
            {
                double mid = (latMin + latMax) / 2;
                if (lat >= mid) { ch = (ch << 1) | 1; latMin = mid; }
                else            { ch <<= 1;           latMax = mid; }
            }
            evenBit = !evenBit;
            if (++bit == 5) { sb.Append(Base32[ch]); bit = 0; ch = 0; }
        }
        return sb.ToString();
    }

    // The 8 neighbours: decode the cell centre, step by one cell size in each direction, re-encode.
    public static IReadOnlyList<string> WithNeighbours(string hash)
    {
        var (lat, lon, latErr, lonErr) = DecodeCentre(hash);   // centre + half the cell height/width
        var cells = new HashSet<string>();
        for (int dy = -1; dy <= 1; dy++)
            for (int dx = -1; dx <= 1; dx++)
            {
                double nLat = Math.Clamp(lat + dy * 2 * latErr, -89.999999, 89.999999);
                double nLon = lon + dx * 2 * lonErr;
                if (nLon > 180) nLon -= 360; if (nLon < -180) nLon += 360;   // wrap at the antimeridian
                cells.Add(Encode(nLat, nLon, hash.Length));
            }
        return cells.ToList();
    }
    // DecodeCentre omitted: reverse the bisection to get the cell's bounds.
}

public static double HaversineMetres(double lat1, double lon1, double lat2, double lon2)
{
    const double R = 6_371_000; // mean Earth radius in metres
    double dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
    double a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
               Math.Cos(lat1 * Math.PI / 180) * Math.Cos(lat2 * Math.PI / 180) *
               Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
    return 2 * R * Math.Asin(Math.Sqrt(a));
}
```

#### The edge problem, with the page's own data

- Pune's centre, 18.5204, 73.8567, is in cell `tek92e`.
- Priya's pop-up at 18.5231, 73.8542 is about 400 m away, but its code is `tek92s4`.
- Its precision-6 cell is `tek92s`, the cell to the **north**, because `tek92e` ends at latitude 18.5229.

A query for only Raju's cell misses the pop-up. With the 8 neighbours (`tek926`, `tek92d`, `tek92f`, `tek927`, `tek92g`, `tek92k`, `tek92s`, `tek92u`) it is found.

> **Boundary check:** if two codes start the same, the points are close. But close points do not always start the same. The 9-cell rule also assumes the radius is no bigger than a cell. A 25 km search at precision 5 needs bigger cells (lower precision), or many more cells.

**Edge cases and exceptions:**

- **The antimeridian and poles.** Fiji sits on the ±180° line, and cells near the poles are very thin. The neighbour code wraps longitude around and limits latitude. Test both.
- **A point exactly on a border.** The `>=` in the encoder decides its side. Any rule that is always the same works. Two libraries with different rules do not work together.

> **Mini-challenge:** Raju searches a 500 m radius, and the code picks precision 7 (153 m cells). Is "cell plus 8 neighbours" enough?

<details><summary>Answer</summary>

No. Nine 153 m cells cover only about 460 m by 460 m around him. So places 300–500 m away are missed. Pick the precision from the radius (here precision 6), or use all the cells the circle touches.

</details>

> **Watch out!** Geohash cells are **rectangles of different sizes**. They get narrower east–west towards the poles, and the grid breaks at the antimeridian (±180°). For India, Europe and the Americas, it works well with the neighbour rule. If you need the whole world with equal areas, look at S2 or H3 (Deep dive 4).

### Deep dive 3 · Quadtrees: cells that adapt to density

A fixed geohash precision has a problem. A precision-6 cell in central Pune holds **hundreds** of places. A cell of the same size in a quiet suburb holds **none**. A **quadtree** adjusts. It splits busy areas into smaller cells and leaves empty areas as one big cell.

**The everyday analogy:** a courier company splits a delivery area when it passes 100 drops a day. The old city ends up with many tiny areas, and a village district stays one big area.

**Building it, in plain English:**

1. Start with one node (box) that covers the whole world (or one country).
2. Add places one by one into the leaf (a box with no smaller boxes) that contains them.
3. When a leaf holds more than **K** places (say 100), **split it into 4 children** (NE, NW, SE, SW) and move its places down.
4. Repeat. Busy city centres end up deep in the tree with tiny cells. Deserts stay as very large single leaves.

This is the shape you get. Only crowded areas keep splitting:

```mermaid
flowchart TB
  root["Root: the whole country<br/>more than K places, so split"] --> q1["Quarter with a big city<br/>split"]
  root --> q2["Rural quarter<br/>leaf, few places"]
  root --> q3["Desert quarter<br/>leaf, almost empty"]
  root --> q4["Quarter with towns<br/>leaf"]
  q1 --> c1["City-centre quarter<br/>split again, many levels"]
  q1 --> c2["Suburb quarter<br/>leaf"]
  q1 --> c3["Suburb quarter<br/>leaf"]
  q1 --> c4["Park and river quarter<br/>leaf"]
  c1 --> d1["Tiny leaves<br/>at most K places each"]
```

**Querying it, in plain English:**

1. Walk down from the root (top box) to the leaf that contains the user's point. That is O(depth), about 15–20 levels.
2. Collect that leaf's places. Then visit **neighbouring leaves** (in practice: every leaf that touches the search circle) until you have enough candidates.
3. Compute exact distances and rank.

**Running it at PulseStream scale:**

- 5 million places with K = 100 gives roughly 50,000+ leaves. The tree plus place IDs takes **hundreds of MB of memory**.
- Build it **in memory** on each "geo index server" from a copy (snapshot) of `places`. This takes seconds to minutes. Then apply **small updates** from the Cosmos DB change feed (its list of changes).
- Run **many copies** behind the Local API. It is read-only between updates, so adding copies is very easy.
- On deploy, new servers **warm up** (load the snapshot) before they get traffic: readiness probes (checks that they are ready).

| | Geohash | Quadtree |
|---|---|---|
| Cell size | Fixed for each precision | **Changes with how crowded it is** |
| Storage | A text column + a normal index in **any** database | Your own structure in memory |
| Updates | Very easy (compute the text again) | Add and split; deletes may need merges |
| Distribution | Easy: shard by prefix | Copy the whole tree, or shard by branch |
| Best for | Databases, caches, partition keys | Very high QPS on static data, on special index servers |

> **Aha!** Quadtrees and geohashes are close relatives. A geohash is what you get if you **always** split to a fixed depth (cutting longitude and latitude in turn). A quadtree splits **only where there is data**. So quadtrees are great for "the 50 nearest places" in uneven cities, and geohashes are perfect as **keys**.

> **Boundary check:** a quadtree is a structure for **reading**, not a database. Nothing is saved, every start rebuilds it, and updates reach each copy at slightly different times. So two users may see different results for a short time. For example, Raju already sees a new pop-up, and the friend beside him doesn't.

**Edge cases and exceptions:**

- **Many points at one spot.** 300 shops in one mall share a point. Splitting never separates them, and a simple split repeats for ever. Set a maximum depth, and let a leaf at that depth hold more than K.
- **Deletes leave nearly empty leaves.** Merge four sibling boxes back into their parent when their total is well below K. Do it later, not at once, so a busy leaf does not split and merge on every edit.

### Deep dive 4 · S2, H3 and R-trees, in two minutes each

**The everyday analogy:** a beehive or a city grid. In a hive, all six neighbours of a cell are the same distance away. In a grid, a corner neighbour is about 41% farther than a side neighbour. That is why hexagons (six-sided shapes) make "everything within one ring" fair.

**S2** (open-sourced by Google):

- It projects the Earth onto the **six faces of a cube**, then splits each face with a quadtree.
- It numbers the cells along a **Hilbert curve** (a path that fills the whole area). This keeps the 64-bit IDs of nearby cells close together, much better than geohash's zig-zag order (Z-order).
- A **region coverer** turns any circle or polygon (shape with straight sides) into a small set of cells of different sizes.

It is very good for accurate coverage of the whole world.

**H3** (open-sourced by Uber): a world grid of **hexagons** with 16 levels of detail. Each hexagon splits into about 7 smaller ones. Hexagons have one great strength: **all 6 neighbours are the same distance away**.

This makes "k-ring" searches (me plus one ring of neighbours) and totals such as "demand per area" clean and even. Ride-hailing, delivery and analytics often use it.

**R-trees**: the classic database spatial index. They group nearby **bounding boxes** (rectangles around shapes) into a balanced tree, much like a B-tree for rectangles. PostGIS uses GiST-based R-tree-style indexes. They are great for shapes (polygons, routes), not only points. For example, the area where a stall delivers is a shape.

| Technique | Cell shape | Strength | Weakness | Where you meet it |
|---|---|---|---|---|
| **Geohash** | Rectangles, fixed grid | Simple text; works in any database or cache | Edge problems; areas not equal; antimeridian | Partition keys, cache keys, inside Redis GEO |
| **Quadtree** | Rectangles, adaptive | Adjusts to crowding; fast in memory | Your own structure; harder to spread over servers | Special geo index servers |
| **S2** | Projected four-sided cells on a cube | Accurate world coverage; region coverer; nearby IDs stay close | More complex; cells are not equal in area | Large map and geo platforms |
| **H3** | Hexagons | All neighbours equal; great for totals | Small hexagons do not fit exactly inside big ones | Ride-hailing, delivery, heatmaps |
| **R-tree** | Bounding boxes | Shapes and polygons; built into databases | Many updates cost more | PostGIS, spatial database engines |

> **Boundary check:** pick one grid for each job and never mix their IDs. H3 is also not all perfect hexagons. Every level has 12 pentagons (five sides), which have five neighbours. So ring code must handle them. (They are mostly in the oceans, which is why people forget.)

### Deep dive 5 · Caching per cell, the trick that absorbs festivals

At 21,000 QPS, many queries are **almost the same**. Thousands of people around one festival square ask "what is near me, pop-ups, open now" in the same minute. Their positions differ by a few metres. For example, Raju stands at one end of a snack stall and his friend at the other. For the computer, these are two different places. So a simple cache keyed on exact coordinates **never** finds a match.

**The everyday analogy:** on a festival day, a railway enquiry desk prints "today's trains from this station" once and gives everyone a copy. Each traveller circles their own train. The printing is shared. The circling is personal.

**The algorithm in plain English:**

1. Snap the user's location to a **precision-6 cell** (about 1.2 km × 0.6 km).
2. Build a cache key from the **cell, the filters and the radius group**, such as `near:v3:tek92e:popup:open:3km`. The groups are 500 m, 1 km, 3 km, 10 km and 25 km.
3. If the key is not in the cache (a miss), compute the result for the **cell centre**. Use the asked radius + half the cell's diagonal (corner-to-corner length). This set covers anyone standing anywhere in the cell. Store the top 200 candidates with their coordinates, **TTL 60 seconds** for static places.
4. If the key is there (a hit), **rank again for each user**. Compute exact distances from the user's real position to those 200 candidates (cheap, in memory). Remove anything beyond their radius, and return the top 50.
5. **Live sellers are not cached like this.** They are read fresh from Redis GEO each time (it is already in memory and fast), then added.
6. **Clear the cache** by cell when a place in that cell changes: the change feed handler deletes `near:*:{cell}:*` for the cell and its neighbours. Or just wait for the 60-second TTL, if data one minute old is fine.

Two people in the same festival cell, one miss and one hit:

```mermaid
sequenceDiagram
  participant A as First user in the cell
  participant B as Second user in the cell
  participant API as Local API
  participant R as Redis cell cache
  participant G as Geo query layer
  A->>API: nearby, pop-ups, open now, 3 km
  API->>R: get the key for cell tek92e, popup, open, 3 km
  R-->>API: miss
  API->>G: search from the cell centre, radius plus half the cell diagonal
  G-->>API: top 200 candidates with coordinates
  API->>R: store for 60 s
  API->>API: exact distances from A, keep the top 50
  API-->>A: results
  B->>API: same filters, a few metres away
  API->>R: same cell, same key
  R-->>API: hit, 200 candidates
  API->>API: exact distances from B, keep the top 50
  API-->>B: results
  Note over API: Live sellers come fresh from Redis GEO each time and are merged in
```

> **Aha!** The cache stores **candidates**, not **answers**. The expensive part (searching the index) is shared by everyone in the cell. The cheap part (exact distances and the final sort) stays personal. This "rough and shared, then exact and personal" idea also works for feeds, recommendations and pricing.

**Worked example:** cell `tek92e` is about 1.16 km × 0.61 km, so half its diagonal is about 0.65 km. A 3 km search is computed from the cell centre with a 3.65 km radius. Say 2,000 people in that cell search within one 60-second TTL.

That is 1 miss and 1,999 hits: one index query instead of 2,000.

> **Boundary check:** the top 200 are chosen by distance from the **centre**. In a very crowded cell, a user at a corner may have a near place that is 250th from the centre, so it is cut. Store more candidates in crowded cells, or use smaller cells there.

**Edge cases and exceptions:**

- **Filter combinations create many keys.** Cache the common ones. Apply rare filters when ranking for each user.
- **"Open now" changes on the hour.** A cached value is wrong at 21:00. Store opening hours with the candidates, and compute the value in the re-rank.

> **Mini-challenge:** the festival cell's key expires at 19:00:00, and 3,000 requests arrive in the next second. With no protection, what happens? What is the smallest fix?

<details><summary>Answer</summary>

All 3,000 miss and run the same geo query on the same partition. This uses many RUs (Cosmos DB request units) and may return 429s ("too many requests"), exactly when the cell is busiest. The smallest fix is single-flight per key in each API copy: each copy sends one query and the other requests wait for it. Refresh-ahead (renew before expiry) removes even that peak.

</details>

Protect against a cache stampede here. When a festival cell's entry expires, thousands of requests would compute it again at once. Use a short **lock or single-flight** per key, or refresh before the TTL ends. See [Chapter 6](#sd-caching).

### Deep dive 6 · Moving sellers: write-heavy, freshness-sensitive, loss-tolerant

Live sellers are the opposite of static places in almost every way.

**The everyday analogy:** a cricket scoreboard. It changes on every ball, nobody saves it, and if it goes blank for an over, the next ball fixes it. The scorebook, the lasting record, notes only what matters later. Redis is the scoreboard.

| | Static places | Live sellers |
|---|---|---|
| Writes | Rare (~1/s) | Thousands per second |
| Reads | Very many | Many |
| Freshness | A minute is fine | Seconds matter |
| Durability (not losing data) | Must not lose | Can lose; sent again within a minute |
| Best store | Cosmos DB + spatial index (+ search) | **In-memory geo set (Redis GEO)** |

**The algorithm in plain English** (the seller's phone):

1. While live, read the position every 5 seconds.
2. **Send only if** at least 15 seconds have passed since the last send **and** the seller moved more than 50 metres. **Or** send if 60 seconds have passed (a heartbeat, meaning "I am still here"). A stall that does not move sends one heartbeat a minute, not 12 updates.
3. Include the accuracy (in metres) and a timestamp. The server drops positions with very poor accuracy, or older than the last one it accepted (arrived out of order).

**The server, for each update:**

1. Check that the session is live and belongs to this seller (identity comes from the sign-in token, never from the request body).
2. **Snap** the coordinates to the seller's chosen precision (privacy, Deep dive 7).
3. `GEOADD live:geo:{regionCell} lon lat sessionId` and `ZADD live:seen:{regionCell} now sessionId`.
4. If the seller moved into a new region cell, remove them from the old one.
5. Every 30 seconds, a cleanup job removes sellers not seen for more than 2 minutes: `ZRANGEBYSCORE live:seen:{cell} -inf (now-120)`, then `ZREM` and `ZREM` from the GEO set. Items in a sorted set cannot expire one by one. That is why we keep the second set.

A live seller's pin, from start to end:

```mermaid
stateDiagram-v2
  state "Pin on the map" as Live
  state "Pin gone" as Gone
  [*] --> Live: seller starts live mode and consents
  Live --> Live: fix accepted, snapped, GEOADD and ZADD
  Live --> Gone: seller taps stop, DELETE removes it at once
  Live --> Gone: sweeper sees no update for 2 minutes
  Gone --> [*]
  note right of Live: phone sends after 15 s and 50 m moved, or every 60 s as a heartbeat
```

```csharp
// Shape only — StackExchange.Redis; check method names for your version.
public async Task UpdateLiveAsync(LiveFix fix, CancellationToken ct)
{
    IDatabase db = _redis.GetDatabase();
    string cell = GeoHash.Encode(fix.Lat, fix.Lon, 3);                 // region shard
    var (lat, lon) = Privacy.Snap(fix.Lat, fix.Lon, fix.PrecisionM);    // e.g. 100 m grid

    // {cell} is a hash tag: both keys share one cluster slot, so the transaction is allowed.
    var tx = db.CreateTransaction();
    _ = tx.GeoAddAsync($"live:geo:{{{cell}}}", new GeoEntry(lon, lat, fix.SessionId));   // note: longitude first
    _ = tx.SortedSetAddAsync($"live:seen:{{{cell}}}", fix.SessionId, DateTimeOffset.UtcNow.ToUnixTimeSeconds());
    await tx.ExecuteAsync();
    // The session key hashes to another slot, so refresh it outside the transaction.
    await db.KeyExpireAsync($"live:s:{fix.SessionId}", TimeSpan.FromMinutes(2));
}

public async Task<GeoRadiusResult[]> NearbyLiveAsync(double lat, double lon, double radiusKm)
{
    IDatabase db = _redis.GetDatabase();
    string cell = GeoHash.Encode(lat, lon, 3);
    // GEOSEARCH key FROMLONLAT lon lat BYRADIUS r km ASC COUNT 50 WITHDIST
    return await db.GeoSearchAsync($"live:geo:{{{cell}}}", lon, lat,
        new GeoSearchCircle(radiusKm, GeoUnit.Kilometers),
        count: 50, demandClosest: true, order: Order.Ascending,
        options: GeoRadiusOptions.WithDistance | GeoRadiusOptions.WithCoordinates);
    // Near a region-cell border, also query the neighbouring region cells and merge.
}
```

> **Aha!** Inside, Redis GEO is a **sorted set**. Each member's score is a **52-bit interleaved geohash** of its position. `GEOSEARCH` does a few range scans over neighbouring cells, then filters by exact distance. It is this page's geohash trick, packaged as a command.

> **Boundary check:** one GEO set per region cell is one key on one shard (one Redis server). Across the country, writes total 3,000–5,000 a second. But at a very big festival, most could go to one region cell's key. If that shard gets too busy, split the set by `geohash5` inside the busy region.

**Edge cases and exceptions:**

- **Keys in one transaction must share a slot** (a Redis Cluster storage group). A clustered Redis rejects a transaction that crosses slots. The code's `{cell}` hash tag keeps the GEO set and the last-seen set in one slot. The session key is refreshed outside the transaction.
- **Crossing a region border.** Adding to the new cell and removing from the old one cannot happen as one step (different slots). So a seller may appear in both for a moment. Remove duplicates by `sessionId` when joining.
- **GPS jitter** (small random jumps). A parked stall's position can jump 60 m and pass the 50 m rule. Make the movement limit at least the reported accuracy.

For **watchers** (a buyer watching a moving truck on the map), push position updates over a real-time connection, so the app does not keep asking. For example, use **Azure Web PubSub** with one group per seller session.

Limit pushes to about one every 5–10 seconds per viewer. See [Case study 4](#sd-case-chat) for sending real-time messages to many users.

### Deep dive 7 · Ranking, filters, sharding, hot areas and privacy

**Ranking.** Distance alone gives a bad list: the closest pin is often a closed pickup point. For example, Raju is hungry at 21:00. The stall 100 m away is closed, and the one 400 m away is open. He wants the second one first. So use **two phases**.

**The everyday analogy:** asking a local person where to have lunch. A good local does not just name the nearest restaurant. She thinks about distance, whether it is open and whether it is any good. The weights below are that judgement, written down.

1. **Candidate generation** (collect possible results): geo query + strict filters (category, status) → up to 200 candidates.
2. **Scoring**: a simple formula you can explain, first. Maybe a trained model later.

```text
score = 0.45 x distanceScore
          (1 at 0 m, falling to 0 at the radius;
           e.g. 1 - d/r or a decay curve)
      + 0.20 x ratingScore
          (rating / 5, shrunk towards the average
           for places with few ratings)
      + 0.20 x openNowBoost
          (1 if open now in the place's own
           time zone, else 0)
      + 0.10 x liveDropBoost  (1 if a Drop is live)
      + 0.05 x followsCreator
          (1 if the viewer follows the creator)
```

Keep the weights in settings and A/B test them (compare two versions on real users). Show "420 m away" using **straight-line** distance. If travel time matters (traffic, rivers), rank the top 20 again with an **Azure Maps route matrix** call (travel times to many points). It adds a little delay and money per call.

**Worked example: shrinking ratings.** A place with few ratings is pulled towards the average. Take an average of 4.2 and a weight of 20 ratings (illustrative).

| Place | Calculation | Score |
|---|---|---|
| New stall with one 5-star rating | (5 + 20 × 4.2) ÷ 21 | ≈ 4.24 |
| Pop-up with 400 ratings averaging 4.6 | (400 × 4.6 + 20 × 4.2) ÷ 420 | ≈ 4.58 |

One lucky review no longer beats a proven favourite.

**Sharding** (splitting data across servers). Static places total only 5 GB. So sharding is not about size. It is about **speed of requests and keeping nearby data together**:

- Cosmos DB uses two-level partition keys (`/regionCell`, `/geohash5`), so queries hit only a few partitions in one region cell.
- Redis GEO keys are one per region cell, so keys spread across shards.
- Run Local APIs in **Azure regions near users** (India, Europe, Americas), each serving its continent's region cells. One world-wide search problem becomes many separate regional ones. See [Chapter 11](#sd-multi-region).

**Hot areas.** During Ganesh Chaturthi in Pune, or a big Drop, one precision-5 cell can get a big share of all queries:

- The **cache per cell** (Deep dive 5) answers repeated queries.
- **Copy hot keys**: for a known busy cell, keep 4 copies of the cache entry (`…:r0` to `…:r3`). Pick one at random for each request, to spread the load across Redis shards.
- **Limit map moves** for each app ([Chapter 8](#sd-resilience)): while the user drags the map, fetch at most every 300 ms.
- **Pre-warm** (fill the cache early) the cells around announced events.

**Privacy.** A moving seller's exact live position is personal data. Sometimes it is a **safety** risk: a home address or a daily routine.

- **Consent and control:** live mode is off until the seller turns it on. It is clearly shown, and one tap stops sharing. The pin disappears at once (`DELETE` removes it from GEO).
- **Snap to a grid** (`precisionM`, default 100 m) for individuals. Businesses with a public address can show exact pins.
- **No history by default:** keep live positions only in memory with a short expiry. Store sessions with a rough area and times, not movement paths.
- **Do not let the API be used to find someone.** Distances are rounded ("about 600 m"). The number of search starting points is limited per user. A strange pattern (many queries from many points around one seller) raises an alert.
- **Local law:** India's DPDP Act 2023, GDPR in Europe and others cover location data. Ask a lawyer to review how long you keep data and the consent text.

**Worked example: why snap, and not add random error?**

- With exact distances from three search points, you can pin a person to one spot. This is trilateration, a well-known attack on apps that show "X km away".
- Random error disappears when you average a hundred queries.
- Snapping to a **fixed** 100 m grid gives the same answer every time. So a hundred queries show no more than one.

> **Boundary check:** snapping protects a seller standing still among many other places. A seller who goes live from home every morning can still be identified over days, from the cell alone. Warn sellers when live mode starts near their registered home address. Let them start sharing only after they leave it.

**Edge cases and exceptions:**

- **A grid cell with only one seller.** At night in a quiet suburb, "somewhere in this 100 m square" may mean one house. Use bigger squares when few people are around.

> **Mini-challenge:** a user searches Local from 40 different points in 10 minutes, all within 2 km of one seller. The API rounds distances to 100 m. What should happen?

<details><summary>Answer</summary>

The limit on different starting points should stop it long before 40. The queries centred on one seller should raise an alert. Rounding alone is not enough: many rounded readings from many points can still narrow down a position. Limits on starting points, a fixed grid and alerts work together.

</details>

### Deep dive 8 · Choosing among the Azure geo options

All of these can answer "within X km". They differ in **what else** they do well.

**The everyday analogy:** for a 3 km trip in Pune, you can take a bus, a taxi or an auto-rickshaw. All get you there. Your bags, the price and the traffic decide. Choose the store by its other strengths.

```sql
-- Azure Cosmos DB for NoSQL (GeoJSON, coordinates [lon, lat]; ST_DISTANCE returns metres)
SELECT TOP 200 c.id, c.name, c.rating, ST_DISTANCE(c.location, {"type":"Point","coordinates":[73.8567, 18.5204]}) AS d
FROM c
WHERE c.regionCell = "tek"
  AND ST_DISTANCE(c.location, {"type":"Point","coordinates":[73.8567, 18.5204]}) < 3000
  AND ARRAY_CONTAINS(c.category, "drops")
-- Needs a spatial index on /location/? in the indexing policy.
```

```sql
-- Azure SQL Database (geography, SRID 4326; STDistance returns metres)
DECLARE @me geography = geography::Point(18.5204, 73.8567, 4326);   -- note: lat, lon order here!
SELECT TOP (200) PlaceId, Name, Rating, Location.STDistance(@me) AS DistanceM
FROM dbo.Places WITH (INDEX(SIX_Places_Location))
WHERE Location.STDistance(@me) <= 3000 AND Status = 'active'
ORDER BY DistanceM;
-- CREATE SPATIAL INDEX SIX_Places_Location ON dbo.Places(Location) USING GEOGRAPHY_AUTO_GRID;
```

```plaintext
Azure AI Search filter + sort (OData):
$filter=geo.distance(location, geography'POINT(73.8567 18.5204)') le 3 and category/any(c: c eq 'drops')
$orderby=geo.distance(location, geography'POINT(73.8567 18.5204)') asc
(geo.distance is in kilometres; POINT takes "lon lat")
```

```plaintext
Azure Managed Redis:
GEOADD live:geo:{tek} 73.8590 18.5251 sess_7731
GEOSEARCH live:geo:{tek} FROMLONLAT 73.8567 18.5204 BYRADIUS 3 km ASC COUNT 50 WITHDIST
```

> **Watch out!** Note the four coordinate orders above:
>
> | Store | Order |
> |---|---|
> | GeoJSON | `[lon, lat]` |
> | SQL | `Point(lat, lon)` |
> | OData | `POINT(lon lat)` |
> | Redis | `lon lat` |
>
> Write **one helper type** (`GeoPoint(Lat, Lon)`) and one converter for each store. Test each with a known place, such as Pune city centre at tek92es. Then a swapped order fails clearly in CI (automatic build tests), not quietly in production.

| Option | Strength | Weakness | Best for at PulseStream |
|---|---|---|---|
| **Cosmos DB geospatial** | Spatial index + JSON + copies worldwide + change feed | Each query costs RUs; queries across partitions cost more | **Static places** (the main true copy) |
| **Azure SQL `geography`** | Rich location functions, polygons, joins with table data | More reads and writes need replicas or sharding | Teams already using SQL; complex shapes (delivery zones) |
| **Azure Managed Redis GEO** | Extremely fast (microseconds), in memory, many writes | Points only; no rich filters; limited by memory; temporary by design | **Live sellers**, busy caches |
| **Azure AI Search geo** | Text + location + filters + relevance score in one query, including scoring by distance | Takes seconds to index; not for very frequent position updates | **"Vegan pop-up near me"**: text + location queries |
| **Azure Maps** | Address to coordinates and back, routes and route matrix, map images (tiles), search for points of interest | You pay per call; it does not store your private places | Address → coordinates, travel times, maps in the app |
| **Custom quadtree service** | Fastest at very high QPS, adjusts to crowding | You must build, run and update the code | Only if the options above cannot meet speed or cost at scale |

> **Boundary check:** a Cosmos DB geo query without the `regionCell` filter searches all partitions and costs far more RUs. Always include the partition key. AI Search takes a few seconds to index new data. That is fine for places, never for live positions.

Azure Maps APIs and versions change. Check the current Search, Route and Render API versions before you build on them.

### Batch matching or nearest first for assignments

Suppose PulseStream Local assigns delivery riders to street-food orders. The simple rule is greedy: each new order takes the nearest free rider at once. It is fast, but an early choice can spoil a later one.

For illustration, rider 1 needs 2 minutes to order A and 3 to order B. Rider 2 needs 4 minutes to A and 12 to B. Order A comes first and takes rider 1, so B gets rider 2: 14 minutes in total. Look at both together and you give rider 2 to A and rider 1 to B: 7 minutes.

**Batched matching** means you wait a short window, collect the open orders and free riders, and choose the pairs together. Build the pairs only from nearby cells, then solve a small assignment problem that keeps total pickup time low.

The window costs waiting time, so it shouldn't be fixed. In a quiet area with one order and one rider, waiting brings no better choice, so use zero. In a busy area, a few seconds gives many more possible pairs. Let the window follow the load in each area, with an upper limit. Also give orders that have waited long a higher weight, so nobody is passed over again and again.

Measure what the user feels: the time from placing the order until the rider arrives, and the share who cancel. "Time to find a rider" will look worse even when the real result is better. Compare both rules on similar areas or times before you keep one.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

A bottleneck is the part that limits the whole system.

**The everyday analogy:** cleaning the drains before the monsoon. Each row below is a drain you check in the dry season, because the first heavy rain is a bad time to find a blockage.

| Failure | Symptom | Prevention / response |
|---|---|---|
| **Swapped lat/lon** | Pins in the sea or another country | One `GeoPoint` type; a converter for each store; tests with known places; reject impossible coordinates |
| **Missed results at cell edges** | "The shop across the road does not show up" | Always search neighbours; add half a cell to the radius when caching from the centre |
| **Busy festival cell** | A peak on one Redis shard's CPU, or Cosmos RUs, on one partition | Cache per cell, copy hot keys, pre-warm, limit map moves |
| **Too many live-seller writes** | Redis cannot keep up with writes at a very big event | The app sends less (time + distance), the server drops extra positions, more Redis shards by region cell |
| **Old live pins** | A truck left but its pin stays | Cleanup of not-seen sellers (2-minute expiry), "updated 40 s ago" on screen, heartbeat |
| **Redis failover** (switch to a backup) | The live layer is empty for seconds | Accept it: sellers send again within 15–60 s; static results still work; the screen says "live positions updating" |
| **Busy Cosmos DB partition** | 429s on one logical partition | Two-level partition keys; a finer second level in crowded cities; autoscale RU/s |
| **Address lookup (geocoding) outage** | New places cannot be created | Put creations in a queue and retry later; let creators drop a pin by hand (lat/lon from the map) |
| **Privacy incident** | Someone tracks one seller | Snapping, limits on search starting points, rounded distances, alerts on strange patterns, stop-sharing works at once |

**Scaling to 10×** (210k QPS peak, 2M live sellers):

- **Reads:** more API copies and a bigger cache (still under 10 GB per region). If Cosmos DB RU costs become the biggest, maybe in-memory quadtree copies for static places.
- **Live writes:** about 50k writes/s spread across Redis shards by region cell, with stricter limits in the app.
- **Global:** a separate full system (stack) per continent, with Front Door sending users to the nearest one.

**Worked example:** at 10×, live writes are 30,000–50,000 a second across perhaps 100 active region cells (illustrative). That is a few hundred per key on average, which is easy for Redis. The exception is a festival that pushes them into one key. That is why we split busy regions by `geohash5`.

> **Boundary check:** regional stacks assume people search where they are. A person in London planning a Pune trip needs Indian data. So route by the **searched** location, not the user's location.

> **Mini-challenge:** at 10×, which breaks first: static place reads, live writes or the cell cache?

<details><summary>Answer</summary>

Live writes that pile up on a few busy keys. The cell cache handles most static reads, and it stays under 10 GB per region. But writes cannot be cached, and festivals crowd them together. So splitting busy regions and limiting what apps send matter most.

</details>

## The Azure blueprint

**In plain English:** each kind of data gets the Azure service that suits it, and the front door (edge) protects all of them from misuse.

"Cosmos DB, AI Search and Azure Maps," Meera counts. "Do we pay three times for the same question?"

"They are three questions," you say. "Cosmos DB knows where the pop-up is. AI Search finds the word 'vegan'. Azure Maps knows how long the way takes."

| Concern | Azure service | Why |
|---|---|---|
| Entry, WAF (web firewall), rate limits | **Azure Front Door Premium** | One entry point worldwide, protection from bots and abuse, limits on search and live updates |
| Local API | **Azure Container Apps** (HTTP autoscale) | Keeps no state, grows with the number of requests |
| Static places (true copy) | **Cosmos DB for NoSQL**, spatial index, two-level partition key, change feed | Location queries plus safe data copied worldwide |
| Text + geo search | **Azure AI Search** (`Edm.GeographyPoint`, geo filters, distance scoring) | Words and location in one query |
| Live sellers + cache per cell | **Azure Managed Redis** (GEO commands, clustered, zone-redundant) | Many writes, fast replies, short-lived data |
| Live map updates | **Azure Web PubSub** (group per seller session) | The server pushes, so the app does not keep asking |
| Address lookup, routing, map tiles | **Azure Maps** | Turns addresses into coordinates; ranks by travel time; draws maps |
| Cache clearing | **Azure Functions** on the Cosmos DB change feed | Clears the affected cells when places change |
| Monitoring | **Application Insights**, **Azure Monitor** | p95 delay per region, cache-hit ratio per cell, live-update rate, 429s |

> **Why Functions for clearing the cache, and not a container?** A shop changes its place or its hours, and a few cache cells must go. That's a tiny job, and it starts from the change feed. Functions brings the trigger. In a container, you'd write the loop that reads the feed. **I'd change when** the worker is busy all day or keeps data in memory. Then a Container App fits better. [Duel in detail](#why-container-apps/h-container-apps-or-functions)

```mermaid
flowchart TB
  FD["Azure Front Door Premium<br/>WAF + rate limits"] --> ACA["Local API<br/>Container Apps"]
  ACA --> RED["Azure Managed Redis<br/>GEO live sellers + cell cache"]
  ACA --> COS["Cosmos DB<br/>places + spatial index"]
  ACA --> SRCH["Azure AI Search<br/>text + geo"]
  ACA --> MAPS["Azure Maps<br/>geocode + route matrix"]
  ACA --> WPS["Azure Web PubSub<br/>live pin updates"]
  COS -.->|"change feed"| FN["Functions<br/>indexer + cache invalidator"]
  FN -.-> SRCH
  FN -.-> RED
```

Key configuration:

- **Cosmos DB indexing policy:** add a spatial index on `/location/?` (Point). Keep other indexes small. Use the two-level partition key `["/regionCell", "/geohash5"]`.
- **Redis:** clustered and zone-redundant. Keys are split by region cell, so they spread out. Set memory alerts. `live:*` data does not need saving to disk (it is short-lived). The cache can be rebuilt either way.
- **AI Search:** a `location` field of type `Edm.GeographyPoint` with `filterable` and `sortable`. A scoring profile with a **distance function**, so nearby results rank higher.
- **Container Apps:** scale on the number of requests at the same time. Deploy in each region. Readiness checks wait until Redis and Cosmos are connected.
- **Front Door:** WAF rate limits per client IP and per user for `/local/nearby` and `/live/*/location`.

> **Boundary check:** limits per IP are rough. Many mobile users in India share one public IP (carrier-grade NAT). Prefer limits per signed-in user, with a generous limit per IP as a backup. Service limits change, so check the current docs.

> **Mini-challenge:** you add a Front Door rule that limits `/local/nearby` to 60 requests a minute per IP. Then complaints arrive from one college campus. Why?

<details><summary>Answer</summary>

The campus Wi-Fi puts thousands of students behind a few public IP addresses, so they share one limit. Set the limit on the signed-in user (in API Management or the API). Keep a much higher limit per IP only to stop abuse.

</details>

## Trade-offs we chose

"So the pin isn't exactly where the seller stands," says Rajesh. "And we do that on purpose?"

"For a person, yes," says Meera. "Read the last column. Pins that are a little less exact are the price. In return, it's harder to find out where somebody lives."

> [!CAUTION]
> Different tools may expect latitude and longitude in a different order. Use one location type and test it.

| Decision | We chose | Over | Because | We accept |
|---|---|---|---|---|
| Static place store | Cosmos DB + spatial index | Our own quadtree service | Saves data safely, managed, has a change feed, fast enough | RU cost per query; reduce it with the cache |
| Live seller store | Redis GEO, short-lived | Writing every position to the database | Thousands of writes/s, fresh within seconds | Data lost on failover (sent again within a minute) |
| Partitioning | Two-level `/regionCell/geohash5` | A single region key | Keeps nearby data together and spreads busy cities | Queries near borders touch two region cells |
| Cache | Per precision-6 cell, candidates + re-rank per user | Keys with exact coordinates | Nearby users share the work | Static places can be 60 s old |
| Ranking | Two phases, a weighted score you can explain | Distance only | Better results; easy to tune and explain | Weights need experiments |
| Distance shown | Straight line, rounded; route matrix for the top few | Travel time for everything | Cost and speed | Rivers and traffic can mislead |
| Privacy | Snap individuals to 100 m, no history | Exact live paths | Safety and law | Pins are a little less exact |

## Interviewer follow-ups

These questions test your understanding of location search. Answer aloud first.

**1. "Why not just use a 2D index on (lat, lon)?"**
A B-tree index on two columns sorts by `lat` first, then by `lon` *only within each exact lat*. So a **range** of latitudes still scans a whole strip of the planet. True 2D indexes (R-trees, a database's spatial index, geohash cells) exist because one sorted order cannot keep both directions close. Today you would use the database's spatial index (Cosmos DB, Azure SQL `geography`) or a cell key you control.

**2. "A user is standing on the border of two geohash cells. What goes wrong?"**
Places a few metres away may be in the next cell, with a completely different starting code. If you search only the user's cell, they disappear. Always search the cell **plus its 8 neighbours** (or use a region coverer in S2, or k-rings in H3). Then filter by exact distance.

**3. "How would you find the 10 nearest places when the area has very few, such as a village?"**
Start with small cells and **widen**. If the cell plus neighbours returns fewer than 10, drop a character (cells 32× bigger) and repeat, up to a limit such as 50 km. A quadtree does this by itself, because empty areas are already big leaves. Show "nothing within 50 km" instead of searching for ever.

**4. "Two hundred thousand sellers send locations every 5 seconds. How do you keep writes manageable?"**

- The **app** sends less (time + distance + heartbeat).
- The server checks and **drops** extra positions.
- Store them in **Redis GEO** (in memory, no lasting write for each position).
- Split keys by region cell.

Of 40k simple writes/s, only about 3–5k reach Redis. Watchers get updates no more often than every 5–10 seconds.

**5. "How do you rank 'open now' correctly across time zones?"**
Store opening hours with the **place's own time zone** (an IANA name, e.g. `Asia/Kolkata`). At query time, take the current UTC time, convert it to the place's zone, and check "open now". Never use the server's or the user's time zone. Cache the result only for a short time (it changes on the hour), or compute it when ranking for each user.

**6. "The cache says a pop-up exists, but the creator deleted it a minute ago. Is that acceptable?"**
For static places, the product owner agreed that data can be up to **60 seconds** old. To make it shorter, the change-feed handler **clears the cell and its neighbours** on delete, usually within seconds. The details page always reads the true copy. So tapping a deleted place shows "no longer available", not a broken page.

**7. "How would you support delivery zones ('we deliver within this polygon')?"**
This is a different query: "which zones contain this point?"

- Store zones as **polygons** (Azure SQL `geography` with `STContains`/`STIntersects`, or Cosmos DB `ST_WITHIN` with Polygon types).
- Record which cells each zone covers (an S2/H3 cover set), to find candidates quickly.
- Then do the exact "is the point inside" test.

It is the same idea: cells first, exact geometry second.

The zone lookup as a flow:

```mermaid
flowchart LR
  pt["Buyer's point"] --> cell["Cell ID for the point<br/>S2 or H3"]
  cell --> idx["Zones whose cover set<br/>includes that cell"]
  idx --> exact{"Exact test<br/>STContains or ST_WITHIN"}
  exact -->|"inside"| yes["Zone delivers here"]
  exact -->|"outside"| no["Drop the candidate"]
```

**8. "How would you stop someone using Local to track a specific seller?"**

- Snap individuals' positions (100 m) and round the distances you show.
- **Limit the number of different search starting points** per user per hour (a stalker must search from many points to find the spot).
- Give sellers one-tap stop-sharing that works at once.
- Never show past movements.
- Alert on query patterns centred on one seller.

Privacy is part of the design, with requirements and tests. It is not only a policy page.

## Check your understanding

**1. Why can't a B-tree index on latitude answer "within 3 km" well?**

<details><summary>Answer</summary>

It returns a strip around the whole planet at that latitude, which is then filtered row by row. Nearby search needs both directions kept close at the same time.

</details>

**2. Raju's cell is `tek92e`, and a pop-up 400 m away is in `tek92s`. How does the query find it?**

<details><summary>Answer</summary>

It searches the user's cell plus its 8 neighbours, which include `tek92s`. Then it filters by exact distance.

</details>

**3. What does the cache per cell store, and what stays personal?**

<details><summary>Answer</summary>

It stores up to 200 candidates for the cell, computed from the centre with a wider radius. Exact distances, the radius cut and the final sort are done for each user.

</details>

**4. Why are live sellers in Redis GEO and not Cosmos DB?**

<details><summary>Answer</summary>

There are thousands of writes a second, they must be fresh within seconds, and the data is useless after 2 minutes. Memory is cheap for that, and the next position repairs any loss.

</details>

**5. Why snap a seller to a fixed 100 m grid instead of adding random error?**

<details><summary>Answer</summary>

Averaging many readings removes random error. A fixed grid gives the same answer every time, so repeated queries show nothing new.

</details>

## Key takeaways

- Nearby search means **turning 2D into 1D** while keeping neighbours close. Geohash (fixed grid), quadtree (adaptive), S2 (cube + Hilbert curve) and H3 (hexagons) are the standard tools.
- **Cells first, exact distance second.** Always include neighbouring cells, and always compute great-circle distance at the end.
- **Static places and moving sellers are different problems.** Use a lasting spatial index for the first. Use an in-memory geo set (Redis GEO), with apps sending less, for the second.
- **Cache candidates per cell, rank again per user.** This handles festival crowds without showing wrong distances.
- **Rank in two phases** with a simple score you can explain. Use travel time only for the top few.
- **Pick the Azure option by what else you need:**
  - Cosmos DB for lasting place data
  - Azure SQL for polygons and joins
  - AI Search for text + location
  - Redis for speed
  - Azure Maps for address lookup and routes.
- **Coordinate order differs between stores.** One `GeoPoint` type and tests with known places keep your pins out of the sea.
- **Location privacy is a requirement:** consent, snapping, no history, and limits that stop people finding someone's position.

## Next steps

- [Chapter 6 · Distributed caching](#sd-caching)
- [Chapter 4 · Replication, partitioning and sharding](#sd-replication-sharding)

## Sources

- Alex Xu and Sahn Lam, *System Design Interview – An Insider's Guide*, Volume 2, chapters "Proximity Service" and "Nearby Friends".
- Gustavo Niemeyer, Geohash (2008); the public geohash specification and precision tables.
- Hanan Samet, *The Design and Analysis of Spatial Data Structures* (quadtrees).
- Antonin Guttman, "R-Trees: A Dynamic Index Structure for Spatial Searching", SIGMOD 1984.
- The S2 Geometry library documentation (s2geometry.io).
- The H3 documentation (h3geo.org): hexagonal hierarchical spatial index.
- Redis documentation: GEOADD and GEOSEARCH, and the geospatial data type.
- Microsoft Learn: Geospatial and GeoJSON data in Azure Cosmos DB, and the ST_DISTANCE and ST_WITHIN functions.
- Microsoft Learn: Index geospatial data with Azure Cosmos DB.
- Microsoft Learn: Hierarchical partition keys in Azure Cosmos DB.
- Microsoft Learn: Spatial data and spatial indexes in SQL Server and Azure SQL Database; `geography::Point`, `STDistance`.
- Microsoft Learn: Geo-spatial search in Azure AI Search (`geo.distance`, scoring profile distance functions).
- Microsoft Learn: Azure Maps Search, Route (route matrix) and Render services.
- Microsoft Learn: Azure Web PubSub groups.
- India's Digital Personal Data Protection Act, 2023; EU GDPR guidance on location data.
