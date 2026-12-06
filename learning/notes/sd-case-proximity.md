---
title: Case study 6 · Proximity search
track: System Design
date: 2026-12-01
summary: Design "PulseStream Local", a nearby search for pop-up shops, creator events and moving sellers at 100 million daily users, covering geohashes, quadtrees, S2 and H3 cells, caching per cell, ranking, hot areas, location privacy and the Azure options from Cosmos DB to Redis GEO and Azure Maps.
---

## In short

"Show me things near me" sounds like one SQL query. At 100 million daily users it's a **spatial indexing** problem:
- turn a 2D question ("within 3 km of this point") into a 1D lookup a database can do fast
- keep that index fresh when some of the "things" are **moving**
- cache results per area so festival crowds don't melt the index.

> **Related tracks:** [Databases in Depth: Ch 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale).

Geohashes, quadtrees and hexagon cells are the three classic tools. Azure gives you ready-made geo indexes in Cosmos DB, Azure SQL, Azure AI Search and Redis. This page shows when to use which.

## The story

At 100 million daily users, PulseStream has a new idea: **PulseStream Local**. Creators run pop-up shops, meet-and-greets and live-shopping events in real places. Street sellers and food trucks go into "live mode", and their pins move on a map. Buyers want pickup points near home.

Ishaan Kapoor demos it on launch day in Pune. Kunal opens the Local tab near FC Road and sees… nothing for six seconds, then pins from **Mumbai**.

Sid pulls up the query:

```sql
SELECT * FROM Places
WHERE Lat BETWEEN @lat - 0.03 AND @lat + 0.03
  AND Lon BETWEEN @lon - 0.03 AND @lon + 0.03;
```

"It uses the `Lat` index," Sid says, "then scans every place in a **horizontal stripe across the whole planet** at that latitude, and filters longitude row by row. And 0.03 degrees of longitude isn't the same distance everywhere." Tanvi Reddy, who owns the data stores, adds the second problem: "The Mumbai pins come from the cache. We cached results by **city name**, and the city lookup for that coordinate was wrong."

Then the festival weekend arrives. Two hundred thousand sellers switch on live mode, each phone sends its location every few seconds, and the `Places` table spends its life updating rows.

Ira Deshpande sets the target: **"Nearby results in under 100 ms, correct to the street, live sellers fresh within 30 seconds, and nobody's home address leaked."** This page is that design.

> **Aha!** Databases are brilliant at **one-dimensional** ordering: B-trees sort by a single key. Space is **two-dimensional**. Every proximity technique on this page is a trick for squashing 2D into 1D (or into a tree) **while keeping nearby points close together**.

## Step 1 · Requirements

### Functional

1. **Nearby search:** given a location and a radius (500 m to 25 km), return places (pop-up shops, events, pickup points) and **live sellers**, sorted by a mix of distance and relevance, with paging.
2. **Map view:** return what's inside the visible map rectangle (a bounding box), with clustering when zoomed out.
3. **Filters:** category, "open now", "has a live Drop", minimum rating.
4. **Place management:** creators add and edit places (rare writes) and take them down.
5. **Live mode:** a moving seller's position updates while live; buyers see it move.
6. **Place details** and **directions** (hand-off to routing).

### Non-functional

| Requirement | Target | Why |
|---|---|---|
| Search latency | p95 under **100 ms** server time | It's a map; people pan and zoom constantly |
| Freshness, static places | New place searchable within **1 minute** | Creators preview their pin straight away |
| Freshness, live sellers | Position within **30 seconds** of reality | "It says the truck is here, but it left" is a bad experience |
| Availability | 99.95% | Local is a revenue feature during Drops |
| Accuracy | Correct distances (great-circle), no cross-city errors | Trust |
| Privacy | Exact positions of individual sellers shown only to the extent they consented; no location history beyond what's needed | Law and safety |

### Out of scope

Turn-by-turn navigation (we hand off to Azure Maps or the device's maps app), delivery dispatch, and indoor maps.

## Step 2 · Back-of-the-envelope

See [Numbers every engineer should know](#sd-numbers) for the method.

### Searches (the read side)

```text
DAU                               = 100,000,000
Share opening Local each day      = 20%            → 20,000,000 users
Searches per Local user per day   = 5 (plus map pans)
Map pans that trigger a fetch     = ×3
Search requests per day           = 20M × 5 × 3 = 300,000,000
Average QPS                       = 300,000,000 / 86,400 ≈ 3,500 QPS
Peak QPS (evening ×3, festival ×2) ≈ 3,500 × 6 ≈ 21,000 QPS
```

### Places (static data)

```text
Static places                     = 5,000,000 (shops, events, pickup points)
Record size                       ≈ 1 KB (name, category, hours, rating, location)
Total place data                  ≈ 5 GB
Geo index entry                   ≈ 8-byte cell ID + 16-byte place ID + overhead ≈ 40 bytes
Geo index size                    ≈ 5,000,000 × 40 B ≈ 200 MB  → fits in memory on one machine
New/edited places per day         ≈ 50,000 → under 1 write/s on average
```

> **Aha!** The static index is **tiny**: 200 MB fits in RAM many times over. Static places are **not** a big-data problem. The hard parts are **QPS** (21k/s), **live sellers** (lots of writes) and **hot areas** (everyone searching the same festival square).

### Live sellers (the write side)

```text
Sellers live at peak              = 200,000
Naive update interval             = every 5 s
Naive write rate                  = 200,000 / 5 = 40,000 writes/s
Throttled (every 15 s, or on moving > 50 m, whichever is later)
                                  ≈ 200,000 / 15 ≈ 13,000 writes/s worst case
Most sellers stand still (a stall moves rarely); realistic ≈ 3,000–5,000 writes/s
Memory for live positions         = 200,000 × ~100 bytes ≈ 20 MB
```

### Cache

```text
Cache key                         = (cell at precision 6, category filter, radius bucket)
Precision-6 geohash cell          ≈ 1.2 km × 0.6 km
Active cells at peak (urban India + other markets) ≈ 200,000
Payload per cached result page    ≈ 4 KB (top 50 IDs + distances + small fields)
Cache memory                      ≈ 200,000 cells × ~10 filter combos × 4 KB ≈ 8 GB
```

8 GB sits comfortably in Azure Managed Redis.

### Bandwidth

```text
Response size                     ≈ 6 KB (50 results, compressed JSON)
Peak egress                       = 21,000 × 6 KB ≈ 126 MB/s ≈ 1 Gbps (easy)
```

## Step 3 · API design

```http
GET /v1/local/nearby?lat=18.5204&lon=73.8567&radiusM=3000&category=popup&openNow=true&limit=50&cursor=…
200 OK
{ "results": [
    { "placeId": "pl_01JD…", "type": "popup", "name": "Anushka's Diwali Pop-up",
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

Design notes:

- **Never trust a client-sent city or area name.** The server derives the cell and region from the coordinates, which is what went wrong in the launch demo.
- The response for live sellers includes **`precisionM`**: we deliberately **snap** an individual's position to a coarser grid (Deep dive 7).
- `GET /nearby` is cacheable per cell (Deep dive 5); the cursor encodes the cell set and ranking snapshot so pages are stable.

## Step 4 · Data model

### Places (static): Cosmos DB container `places`

Partition key: **hierarchical** `/regionCell` + `/geohash5`, where `regionCell` is a precision-3 geohash (about 156 km × 156 km) and `geohash5` is about 4.9 km. A nearby query for a 3 km radius touches a handful of logical partitions **within one region cell**, not the whole container.

Here's what that nesting means for one query:

```mermaid
flowchart TB
  q["Nearby query<br/>3 km around Kunal in Pune"] --> rc["Level 1: regionCell tek<br/>precision 3, about 156 km"]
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
  "name": "Anushka's Diwali Pop-up",
  "creatorId": "c_anushka",
  "location": { "type": "Point", "coordinates": [73.8542, 18.5231] },
  "category": ["fashion", "drops"],
  "hours": [ { "day": "Sat", "open": "11:00", "close": "21:00", "tz": "Asia/Kolkata" } ],
  "rating": 4.8,
  "status": "active",
  "updatedAt": "…"
}
```

Note the GeoJSON order: **`[longitude, latitude]`**. Mixing up the order is the most common geo bug in the world. Your pins end up in the ocean or in another country.

### Live sellers: Azure Managed Redis

```text
GEO set per region cell:    live:geo:{regionCell}        member = sessionId, position = (lon, lat)
Last-seen sorted set:       live:seen:{regionCell}       member = sessionId, score = unix time
Session hash:               live:s:{sessionId}           name, sellerId, precisionM, category … (TTL 2 min, refreshed)
```

Live positions are **ephemeral**: if Redis loses them, sellers re-send within seconds. The durable record of *that a session happened* goes to Cosmos DB, with only the coarse area and timestamps.

### Search index: Azure AI Search (optional, for text + geo)

An `Edm.GeographyPoint` field for `location`, plus searchable `name` and `category`. It's used when the query has words ("vegan pop-up near me").

## Step 5 · High-level design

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

The two data shapes go to two stores:
- **Static places** (few writes, many reads, need durability) live in Cosmos DB with a spatial index, mirrored to AI Search for text queries.
- **Live sellers** (many writes, need freshness, can be lost and re-sent) live in Redis GEO.

The query layer merges both, the ranker orders them, and a per-cell cache in front absorbs repeated questions.

## Step 6 · Deep dives

### Deep dive 1 · Why the naive query fails, and what "squash 2D into 1D" means

The `BETWEEN` query fails in three ways:

1. **Indexes are one-dimensional.** An index on `Lat` finds the stripe of the planet between two latitudes. That stripe holds every place at that latitude, from Pune to Mexico. The database then filters longitude row by row. An index on `(Lat, Lon)` doesn't help much either: within a latitude range the longitudes aren't contiguous.
2. **Degrees aren't distances.** One degree of latitude is about 111 km everywhere, but one degree of longitude is about 111 km × cos(latitude): roughly 105 km in Pune, 56 km in Oslo, 0 km at the poles. A square in degrees is a squashed rectangle on the ground.
3. **A box isn't a circle.** "Within 3 km" is a circle. You still have to compute the **great-circle distance** (the haversine formula, or the database's geodesic functions) and drop the corners.

The fix: **divide the world into cells**, give every cell an ID that **sorts so that nearby cells have nearby IDs**, and index the cell ID. The query becomes:
1. Find the few cells covering the circle.
2. Look up those cell IDs (fast 1D index lookups).
3. Compute exact distances on the small candidate set and drop the extras.

Geohash, quadtrees, S2 and H3 are four ways to define the cells.

```text
   naive:  scan a stripe of the planet          cells:  look up 9 small boxes
   ┌──────────────────────────────────┐         ┌───┬───┬───┐
   │##################################│         │   │   │   │
   │####### all of this latitude #####│         ├───┼───┼───┤
   │##################################│         │   │ ● │   │   ● = you
   └──────────────────────────────────┘         ├───┼───┼───┤
                                                │   │   │   │
                                                └───┴───┴───┘
```

### Deep dive 2 · Geohash, step by step

A **geohash** is a short string like `tek92es` that names a rectangle on Earth. Each extra character makes the rectangle about 32 times smaller. Strings that **share a prefix are (usually) close together**, so a prefix query becomes "everything in this area".

**The algorithm in plain English** (encoding a point):

1. Start with the whole world: longitude range −180 to +180, latitude range −90 to +90.
2. **Bisect longitude.** If the point's longitude is at or above the middle, write bit `1` and keep the upper half; otherwise write `0` and keep the lower half.
3. **Bisect latitude** the same way, and write a bit.
4. **Alternate**: longitude, latitude, longitude, latitude… Each bit halves one dimension.
5. Every **5 bits** become one character from the base-32 alphabet `0123456789bcdefghjkmnpqrstuvwxyz` (no a, i, l or o).
6. Stop at the precision you want.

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

The next five bits, `01101` = 13, give **`e`**. Keep going and Pune's centre comes out as **`tek92es`** at precision 7. A shop a few hundred metres away on FC Road gets **`tek92mq`**. Both start with `tek92`: same precision-5 cell, roughly 5 km across.

**Precision table** (cell size at the equator; cells get narrower east–west as you move away from it):

| Characters | Cell width × height (approx.) | Typical use |
|---|---|---|
| 3 | 156 km × 156 km | Region/shard key |
| 4 | 39.1 km × 19.5 km | City-level |
| 5 | 4.9 km × 4.9 km | Neighbourhood partition |
| **6** | **1.2 km × 0.61 km** | **Cache key, "nearby" default** |
| 7 | 153 m × 153 m | Street block |
| 8 | 38 m × 19 m | Building |
| 9 | 4.8 m × 4.8 m | Door-level (too precise for privacy) |

**The edge problem.** Two points 10 metres apart can sit on opposite sides of a cell boundary and share **no** prefix at all. The classic example is the equator or the prime meridian, but it happens at every boundary. **Always search the cell plus its 8 neighbours**, then compute real distances.

**The query algorithm in plain English:**

1. Choose a precision whose cell is about the size of the search radius (3 km → precision 5; 500 m → precision 6 or 7).
2. Compute the user's cell and its **8 neighbours**: 9 cells.
3. Fetch all places whose geohash starts with any of those 9 prefixes. That's 9 range scans on an indexed string column, or 9 point lookups if you store the cell at that precision.
4. Compute the haversine distance for each candidate and drop those outside the radius.
5. If there are too few results, drop one character (bigger cells) and repeat.

The same query as a flowchart, including the widening loop:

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

> **Watch out!** Geohash cells are **rectangles of unequal size**: they shrink east–west towards the poles, and the grid breaks at the antimeridian (±180°). For India, Europe and the Americas it works fine with the neighbour rule. For a truly global, equal-area need, look at S2 or H3 (Deep dive 4).

### Deep dive 3 · Quadtrees: cells that adapt to density

A fixed geohash precision has a problem: a precision-6 cell in central Pune holds **hundreds** of places, while the same-sized cell in a quiet suburb holds **none**. A **quadtree** adapts. It splits busy areas into smaller cells and leaves empty areas as one big cell.

**Building it, in plain English:**

1. Start with one node covering the whole world (or one country).
2. Insert places one by one into the leaf whose rectangle contains them.
3. When a leaf holds more than **K** places (say 100), **split it into 4 children** (NE, NW, SE, SW) and move its places down.
4. Repeat. Dense city centres end up deep in the tree with tiny cells; deserts stay as huge single leaves.

Here's the shape that produces. Only crowded quarters keep splitting:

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

1. Descend from the root to the leaf containing the user's point. That's O(depth), about 15–20 levels.
2. Collect that leaf's places, then visit **neighbouring leaves** (in practice: every leaf whose rectangle intersects the search circle) until you have enough candidates.
3. Compute exact distances and rank.

**Running it at PulseStream scale:**

- 5 million places with K = 100 gives roughly 50,000+ leaves. The tree plus place IDs is **hundreds of MB in memory**.
- Build it **in memory** on each "geo index server" from a snapshot of `places`, which takes seconds to minutes. Then apply **incremental updates** from the Cosmos DB change feed.
- Run **many replicas** behind the Local API. It's read-only between updates, so it scales out trivially.
- On deploy, new servers **warm up** (load the snapshot) before taking traffic: readiness probes.

| | Geohash | Quadtree |
|---|---|---|
| Cell size | Fixed per precision | **Adapts to density** |
| Storage | A string column + an ordinary index in **any** database | A custom in-memory structure |
| Updates | Trivial (recompute the string) | Insert/split; deletes may need merges |
| Distribution | Easy: shard by prefix | Replicate whole trees, or shard by subtree |
| Best for | Databases, caches, partition keys | Very high QPS on static data in dedicated index servers |

> **Aha!** Quadtrees and geohashes are cousins. A geohash is what you get if you **always** split to a fixed depth (alternating longitude and latitude halves). A quadtree splits **only where there's data**. That's why quadtrees work beautifully for "the 50 nearest places" in uneven cities, and geohashes are perfect as **keys**.

### Deep dive 4 · S2, H3 and R-trees, in two minutes each

**S2** (open-sourced by Google): project the Earth onto the **six faces of a cube**, then subdivide each face with a quadtree. Number the cells along a **Hilbert space-filling curve**, which keeps nearby cells' 64-bit IDs close together much better than geohash's Z-order. A **region coverer** turns any circle or polygon into a small set of cells at mixed levels. It's great for global, accurate coverage.

**H3** (open-sourced by Uber): a global grid of **hexagons**, 16 resolutions, with each hexagon split into about 7 children. Hexagons have one superpower: **all 6 neighbours are the same distance away**. That makes "k-ring" searches (me plus one ring of neighbours) and aggregations like "demand per area" clean and uniform. It's popular for ride-hailing, delivery and analytics.

**R-trees**: the classic database spatial index. They group nearby **bounding boxes** into a balanced tree, much like a B-tree for rectangles. PostGIS uses GiST-based R-tree-style indexes. They're great for shapes (polygons, routes), not just points.

| Technique | Cell shape | Strength | Weakness | Where you meet it |
|---|---|---|---|---|
| **Geohash** | Rectangles, fixed grid | Simple strings; works in any DB or cache | Edge effects; unequal area; antimeridian | Partition keys, cache keys, Redis GEO internally |
| **Quadtree** | Rectangles, adaptive | Adapts to density; fast in memory | A custom structure; harder to distribute | Dedicated geo index servers |
| **S2** | Projected quads on a cube | Accurate global coverage; region coverer; Hilbert locality | More complex; cells aren't equal area | Large map and geo platforms |
| **H3** | Hexagons | Uniform neighbours; great for aggregation | Hexagons don't nest perfectly | Ride-hailing, delivery, heatmaps |
| **R-tree** | Bounding boxes | Shapes and polygons; built into databases | Write-heavy updates cost more | PostGIS, spatial DB engines |

### Deep dive 5 · Caching per cell, the trick that absorbs festivals

At 21,000 QPS, many queries are **almost identical**. Thousands of people around the same festival square ask "what's near me, pop-ups, open now" within the same minute. Their coordinates differ by metres, so a naive cache keyed on exact coordinates hits **nothing**.

**The algorithm in plain English:**

1. Snap the user's location to a **precision-6 cell** (about 1.2 km × 0.6 km).
2. Build a cache key from the **cell, the filters and the radius bucket** (500 m / 1 km / 3 km / 10 km): `near:v3:tek92e:popup:open:3km`.
3. On a miss, compute the result for the **cell centre** with a radius = requested radius + half the cell diagonal. That candidate set covers anyone standing anywhere in the cell. Store the top 200 candidates with their coordinates, **TTL 60 seconds** for static places.
4. On a hit, **re-rank per user**: compute exact distances from the user's actual position to those 200 candidates (cheap, in memory), drop anything beyond their radius, and return the top 50.
5. **Live sellers aren't cached this way**: they're fetched fresh from Redis GEO each time (it's already in memory and fast), then merged.
6. **Invalidate** by cell when a place in that cell changes: the change feed handler deletes `near:*:{cell}:*` for the cell and its neighbours. Or simply let the 60-second TTL expire if a minute of staleness is acceptable.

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

> **Aha!** The cache stores **candidates**, not **answers**. The expensive part (searching the index) is shared by everyone in the cell. The cheap part (exact distances and the final sort) stays personal. This "coarse shared, fine personal" split is reusable for feeds, recommendations and pricing too.

Cache-stampede protection matters here: when a festival cell's entry expires, thousands of requests would recompute it at once. Use a short **lock or single-flight** per key, or refresh-ahead before the TTL ends. See [Chapter 6](#sd-caching).

### Deep dive 6 · Moving sellers: write-heavy, freshness-sensitive, loss-tolerant

Live sellers flip every assumption about static places:

| | Static places | Live sellers |
|---|---|---|
| Writes | Rare (~1/s) | Thousands per second |
| Reads | Very many | Many |
| Freshness | A minute is fine | Seconds matter |
| Durability | Must not lose | Can lose; re-sent within seconds |
| Best store | Cosmos DB + spatial index (+ search) | **In-memory geo set (Redis GEO)** |

**The algorithm in plain English** (the seller's phone):

1. While live, take a position fix every 5 seconds.
2. **Send only if** at least 15 seconds have passed since the last send **and** the seller moved more than 50 metres, **or** 60 seconds have passed (a heartbeat). A stall that doesn't move sends one heartbeat a minute instead of 12 updates.
3. Include the accuracy (metres) and a timestamp. The server drops fixes with very poor accuracy, or older than the last one it accepted (out-of-order delivery).

**The server, per update:**

1. Validate that the session is live and owned by this seller (identity from the token, never the body).
2. **Snap** the coordinates to the seller's chosen precision (privacy, Deep dive 7).
3. `GEOADD live:geo:{regionCell} lon lat sessionId` and `ZADD live:seen:{regionCell} now sessionId`.
4. If the seller crossed into a new region cell, remove them from the old one.
5. A sweeper every 30 seconds removes members whose last-seen time is older than 2 minutes: `ZRANGEBYSCORE live:seen:{cell} -inf (now-120)`, then `ZREM` and `ZREM` from the GEO set. Sorted-set members have no individual TTL, which is why we keep the side set.

A live seller's pin, from start to finish:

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

    var tx = db.CreateTransaction();
    _ = tx.GeoAddAsync($"live:geo:{cell}", new GeoEntry(lon, lat, fix.SessionId));   // note: longitude first
    _ = tx.SortedSetAddAsync($"live:seen:{cell}", fix.SessionId, DateTimeOffset.UtcNow.ToUnixTimeSeconds());
    _ = tx.KeyExpireAsync($"live:s:{fix.SessionId}", TimeSpan.FromMinutes(2));
    await tx.ExecuteAsync();
}

public async Task<GeoRadiusResult[]> NearbyLiveAsync(double lat, double lon, double radiusKm)
{
    IDatabase db = _redis.GetDatabase();
    string cell = GeoHash.Encode(lat, lon, 3);
    // GEOSEARCH key FROMLONLAT lon lat BYRADIUS r km ASC COUNT 50 WITHDIST
    return await db.GeoSearchAsync($"live:geo:{cell}", lon, lat,
        new GeoSearchCircle(radiusKm, GeoUnit.Kilometers),
        count: 50, demandClosest: true, order: Order.Ascending,
        options: GeoRadiusOptions.WithDistance | GeoRadiusOptions.WithCoordinates);
    // Near a region-cell border, also query the neighbouring region cells and merge.
}
```

> **Aha!** Redis GEO is a **sorted set** underneath. Each member's score is a **52-bit interleaved geohash** of its position, and `GEOSEARCH` does a few range scans over neighbouring cells, then filters by exact distance. It's this page's geohash trick, packaged as a command.

For **watchers** (a buyer viewing a moving truck on the map), push position updates over a real-time channel instead of polling, such as **Azure Web PubSub** with a group per seller session. Throttle pushes to about one every 5–10 seconds per viewer. See [Case study 4](#sd-case-chat) for real-time fan-out.

### Deep dive 7 · Ranking, filters, sharding, hot areas and privacy

**Ranking.** Distance alone gives a bad list: the closest pin is often a closed pickup point. Use **two phases**:

1. **Candidate generation**: geo query + hard filters (category, status) → up to 200 candidates.
2. **Scoring**: a simple, explainable formula first, perhaps a learned model later.

```text
score = 0.45 × distanceScore      (1 at 0 m, falling to 0 at the radius; e.g. 1 − d/r or a decay curve)
      + 0.20 × ratingScore        (rating / 5, shrunk towards the average for places with few ratings)
      + 0.20 × openNowBoost       (1 if open now in the place's own time zone, else 0)
      + 0.10 × liveDropBoost      (1 if a Drop is live)
      + 0.05 × followsCreator     (1 if the viewer follows the creator)
```

Keep the weights in configuration and A/B test them. Show "420 m away" with **straight-line** distance. If travel time matters (traffic, rivers), re-rank the top 20 with an **Azure Maps route matrix** call, which costs a little latency and money per call.

**Sharding.** Static places total 5 GB, so sharding isn't about size; it's about **throughput and locality**:
- Cosmos DB uses hierarchical partition keys (`/regionCell`, `/geohash5`), so queries hit a few partitions in one region cell.
- Redis GEO keys live per region cell, so keys spread across shards.
- Deploy Local APIs in the **Azure regions near users** (India, Europe, Americas), each serving its continent's region cells. The global search problem becomes many independent regional ones. See [Chapter 11](#sd-multi-region).

**Hot areas.** During Ganesh Chaturthi in Pune or a big Drop, one precision-5 cell can take a big share of all queries:
- The **per-cell cache** (Deep dive 5) absorbs repeated queries.
- **Replicate hot keys**: for a known hot cell, keep 4 copies of the cache entry (`…:r0` to `…:r3`) and pick one at random per request to spread the load across Redis shards.
- **Rate-limit map pans** per client ([Chapter 8](#sd-resilience)): fetch at most every 300 ms while panning.
- **Pre-warm** the cells around announced events.

**Privacy.** A moving seller's exact live position is personal data, and in some cases a **safety** risk: a home address, a daily routine.
- **Consent and control:** live mode is opt-in, clearly shown, and one tap stops sharing. The pin disappears immediately (`DELETE` removes it from GEO).
- **Snap to a grid** (`precisionM`, default 100 m) for individuals; businesses with a public address can show exact pins.
- **No history by default:** keep live positions only in memory with a short expiry; store sessions with a coarse area and times, not tracks.
- **Don't let the API become a triangulation tool.** Distances are rounded ("about 600 m"), search origins are rate-limited per user, and a suspicious pattern (many queries from many origins around one seller) triggers an alert.
- **Regional law:** India's DPDP Act 2023, GDPR in Europe and others apply to location data. Get legal review of retention and consent texts.

### Deep dive 8 · Choosing among the Azure geo options

All of these can answer "within X km". They differ in **what else** they do well.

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

```text
Azure AI Search filter + sort (OData):
$filter=geo.distance(location, geography'POINT(73.8567 18.5204)') le 3 and category/any(c: c eq 'drops')
$orderby=geo.distance(location, geography'POINT(73.8567 18.5204)') asc
(geo.distance is in kilometres; POINT takes "lon lat")
```

```text
Azure Managed Redis:
GEOADD live:geo:tek 73.8590 18.5251 sess_7731
GEOSEARCH live:geo:tek FROMLONLAT 73.8567 18.5204 BYRADIUS 3 km ASC COUNT 50 WITHDIST
```

> **Watch out!** Note the four coordinate orders above: GeoJSON `[lon, lat]`, SQL `Point(lat, lon)`, OData `POINT(lon lat)`, Redis `lon lat`. Write **one helper type** (`GeoPoint(Lat, Lon)`) and one converter per store, and unit-test each with a known landmark, such as Pune city centre at tek92es, so a swapped order fails loudly in CI instead of quietly in production.

| Option | Strength | Weakness | Best for at PulseStream |
|---|---|---|---|
| **Cosmos DB geospatial** | Spatial index + JSON + global distribution + change feed | RU cost per query; cross-partition queries cost more | **Static places** (source of truth) |
| **Azure SQL `geography`** | Rich spatial functions, polygons, joins with relational data | Scaling writes and reads needs replicas or sharding | Teams already relational; complex shapes (delivery zones) |
| **Azure Managed Redis GEO** | Microsecond-fast, in memory, high write rates | Points only; no rich filters; memory-bound; ephemeral by design | **Live sellers**, hot caches |
| **Azure AI Search geo** | Text + geo + filters + relevance scoring in one query, including distance-based scoring | An indexing delay (seconds); not for high-rate position updates | **"Vegan pop-up near me"**: text + geo queries |
| **Azure Maps** | Geocoding, reverse geocoding, routing and route matrix, map tiles, search for points of interest | Per-transaction pricing; not your private place store | Address → coordinates, travel times, client maps |
| **Custom quadtree service** | Fastest at very high QPS, adapts to density | Custom code to build, run and update | Only if the above can't meet latency or cost at scale |

Azure Maps APIs and versions change; check the current Search, Route and Render API versions before building on them.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

| Failure | Symptom | Prevention / response |
|---|---|---|
| **Swapped lat/lon** | Pins in the ocean or another country | One `GeoPoint` type; per-store converters; landmark unit tests; reject impossible coordinates |
| **Cell-edge misses** | "The shop across the road doesn't show up" | Always query neighbours; widen the radius by half a cell for cache centres |
| **Festival hot cell** | Redis shard CPU or Cosmos RU spike on one partition | Per-cell cache, hot-key replication, pre-warm, pan rate limits |
| **Live-seller write storm** | Redis write saturation at a mega-event | Client throttling (time + distance), server-side drop of excess fixes, more Redis shards by region cell |
| **Stale live pins** | A truck left but its pin stays | Last-seen sweeper (2-minute expiry), "updated 40 s ago" in the UI, heartbeat |
| **Redis failover** | Live layer empty for seconds | Accept it: sellers re-send within 15–60 s; static results still work; the UI says "live positions updating" |
| **Cosmos DB partition hot** | 429s on one logical partition | Hierarchical partition keys; finer second level in dense cities; autoscale RU/s |
| **Geocoding outage** | New places can't be created | Queue creations, retry later; let creators drop a pin manually (lat/lon from the map) |
| **Privacy incident** | Someone tracks an individual seller | Snapping, rate limits on search origins, rounding distances, anomaly alerts, immediate stop-sharing |

**Scaling to 10×** (210k QPS peak, 2M live sellers):
- **Reads:** more API replicas, a bigger cache (still single-digit GB per region), and possibly in-memory quadtree replicas for static places if Cosmos DB RU costs dominate.
- **Live writes:** about 50k writes/s spread across Redis shards by region cell, with stricter client-side throttling.
- **Global:** independent regional stacks per continent, with Front Door routing users to the nearest stack.

## The Azure blueprint

| Concern | Azure service | Why |
|---|---|---|
| Entry, WAF, rate limits | **Azure Front Door Premium** | Global entry, bot and abuse protection, rate limiting on search and live updates |
| Local API | **Azure Container Apps** (HTTP autoscale) | Stateless, scales on requests |
| Static places (truth) | **Cosmos DB for NoSQL**, spatial index, hierarchical partition key, change feed | Geo queries plus durable, globally distributed data |
| Text + geo search | **Azure AI Search** (`Edm.GeographyPoint`, geo filters, distance scoring) | Words plus location in one query |
| Live sellers + per-cell cache | **Azure Managed Redis** (GEO commands, clustered, zone-redundant) | High write rate, low latency, ephemeral data |
| Live map updates | **Azure Web PubSub** (group per seller session) | Push instead of poll |
| Geocoding, routing, tiles | **Azure Maps** | Addresses to coordinates; travel-time ranking; map rendering |
| Cache invalidation | **Azure Functions** on the Cosmos DB change feed | Clears affected cells when places change |
| Observability | **Application Insights**, **Azure Monitor** | p95 latency per region, cache-hit ratio per cell, live-update rate, 429s |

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

- **Cosmos DB indexing policy:** add a spatial index on `/location/?` (Point); keep the other indexes lean; hierarchical partition key `["/regionCell", "/geohash5"]`.
- **Redis:** clustered, zone-redundant; keys hashed by region cell so they spread; memory alerts; no persistence needed for `live:*` (it's ephemeral), but the cache can be rebuilt either way.
- **AI Search:** a `location` field as `Edm.GeographyPoint` with `filterable` and `sortable`; a scoring profile with a **distance function** to boost nearby results.
- **Container Apps:** scale on concurrent requests; deploy regionally; readiness checks wait for Redis and Cosmos connectivity.
- **Front Door:** WAF rate-limit rules per client IP and per user for `/local/nearby` and `/live/*/location`.

## Trade-offs we chose

| Decision | We chose | Over | Because | We accept |
|---|---|---|---|---|
| Static place store | Cosmos DB + spatial index | A custom quadtree service | Durable, managed, change feed, good enough latency | RU cost per query; tune with the cache |
| Live seller store | Redis GEO, ephemeral | Writing every fix to the database | Thousands of writes/s, freshness in seconds | Loss on failover (re-sent within a minute) |
| Partitioning | Hierarchical `/regionCell/geohash5` | A single region key | Locality and spread in dense cities | Queries near borders touch two region cells |
| Cache | Per precision-6 cell, candidates + per-user re-rank | Exact-coordinate keys | Shares work across nearby users | 60 s staleness for static places |
| Ranking | Two-phase, an explainable weighted score | Pure distance | Better results; easy to tune and explain | Weights need experiments |
| Distance shown | Straight-line, rounded; route matrix for the top few | Travel time for everything | Cost and latency | Rivers and traffic can mislead |
| Privacy | Snap individuals to 100 m, no history | Exact live tracks | Safety and law | Slightly less precise pins |

## Interviewer follow-ups

**1. "Why not just use a 2D index on (lat, lon)?"**
A composite B-tree index orders by `lat` first, then `lon` *within each exact lat*. A latitude **range** still scans a whole stripe of the planet. True 2D indexes (R-trees, a database's spatial index, geohash cells) exist precisely because a 1D order can't keep both dimensions local. Today you'd use the database's spatial index (Cosmos DB, Azure SQL `geography`) or a cell key you control.

**2. "A user is standing on the boundary of two geohash cells. What goes wrong?"**
Places a few metres away may be in the neighbouring cell, with a totally different prefix. If you query only the user's cell, they vanish. Always query the cell **plus its 8 neighbours** (or use a region coverer in S2 or k-rings in H3), then filter by exact distance.

**3. "How would you find the 10 nearest places when the area is very sparse, such as a village?"**
Start at a fine precision and **expand**: if the cell plus neighbours returns fewer than 10, drop a character (cells 32× bigger) and repeat, up to a cap such as 50 km. A quadtree does this naturally: sparse areas are already big leaves. Return a "nothing within 50 km" state rather than searching forever.

**4. "Two hundred thousand sellers send locations every 5 seconds. How do you keep writes manageable?"**
Throttle **on the client** (time + distance + heartbeat), validate and **drop** excess on the server, store in **Redis GEO** (in memory, no durable write per fix), and shard keys by region cell. Of 40k naive writes/s, realistically 3–5k reach Redis. Watchers get pushed updates no more than every 5–10 seconds.

**5. "How do you rank 'open now' correctly across time zones?"**
Store opening hours with the **place's own time zone** (IANA, e.g. `Asia/Kolkata`). Compute "open now" at query time from UTC now, converted into the place's zone. Never use the server's or the user's time zone. Cache the computed flag only for short periods (it changes on the hour), or compute it in the per-user re-rank step.

**6. "The cache says a pop-up exists, but the creator deleted it a minute ago. Is that acceptable?"**
For static places, the product owner agreed to up to **60 seconds** of staleness. To shorten it, the change-feed handler **invalidates the cell and its neighbours** on delete, usually within seconds. The details endpoint always reads the source of truth, so tapping a deleted place shows "no longer available" instead of a broken page.

**7. "How would you support delivery zones ('we deliver within this polygon')?"**
Points-in-polygon is a different query: "which zones contain this point?" Store zones as **polygons** (Azure SQL `geography` with `STContains`/`STIntersects`, or Cosmos DB `ST_WITHIN` with Polygon types), pre-index them by the cells they cover (an S2/H3 cover set) for a fast candidate lookup, then do the exact containment test. It's still the same idea: cells first, exact geometry second.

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
Snap individuals' positions (100 m) and round displayed distances; **rate-limit the number of distinct search origins** per user per hour (a stalker must query from many points to triangulate); give sellers one-tap stop-sharing that takes effect at once; never expose historical tracks; alert on query patterns concentrated around one seller. Privacy is a design input with requirements and tests, not a policy page.

## Key takeaways

- Proximity search is **squashing 2D into 1D** while keeping neighbours close. Geohash (fixed grid), quadtree (adaptive), S2 (cube + Hilbert curve) and H3 (hexagons) are the standard tools.
- **Cells first, exact distance second.** Always include neighbouring cells, and always compute great-circle distance at the end.
- **Static places and moving sellers are different problems.** A durable spatial index for the first, an in-memory geo set (Redis GEO) with client throttling for the second.
- **Cache candidates per cell, re-rank per user.** It absorbs festival crowds without serving wrong distances.
- **Rank in two phases** with a simple, explainable score; use travel time only for the top few.
- **Pick the Azure option by what else you need:**
  - Cosmos DB for durable places
  - Azure SQL for polygons and joins
  - AI Search for text + geo
  - Redis for speed
  - Azure Maps for geocoding and routes.
- **Coordinate order differs by store.** One `GeoPoint` type and landmark tests save you from pins in the ocean.
- **Location privacy is a requirement:** consent, snapping, no history, anti-triangulation limits.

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
