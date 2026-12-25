---
title: Mandi Bhav · Ch 13 · The page that woke up slowly
track: The Architecture Atlas
date: 2026-12-23
summary: The new price page wins a design prize. Six weeks later, farmers have stopped using it and ring the helpline again. A rooster knows why.
guess: B
decide: A
---

A market price is one number. A farmer needs it at sunrise, in one glance, on a cheap phone. This chapter shows the shapes of a front end, which is the part of a system that people see. You'll learn who should build the page: the server, the phone, or both.

## Learning objectives

After reading this page, you'll be able to:

- Explain multi-page, single-page, server-rendered, static, islands and server components by one question: who makes the page, and when?
- Work out by hand how long a page needs on a weak phone and a slow network.
- Say when micro-frontends help, and what they cost the user.
- Choose a front-end shape for each *type of page*, not for the whole company.
- Set a speed budget that stops a heavy page before it goes live.

## In short

Here's the whole chapter in plain words. **Rendering** means turning data into a page that a person can see.

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Mandi Bhav shows market prices to 2.1 million farmers. Its new page is beautiful, and it's made by four teams. Each team ships its own framework, which is a toolbox for building screens. On a cheap phone, the price appears after 21 seconds. So farmers ring the helpline.

The network isn't new, and the servers are quick. **The phone must download and run 2.8 MB of script before it can show one number.**

First, the team puts a plain page in front, ready-made by the server. Then it chooses a shape for each type of page. Prices come from the server, guides are static files, and only the traders' board stays an app in the browser. Each team owns whole pages, not pieces of one page. A budget in the build pipeline guards the result.

The price now appears in 1.4 seconds. In return, teams gave up some freedom.

This card compares two shapes. The seven marks are the team's own judgement for a normal case, from 1 (weak) to 5 (strong).

| Card | Server-rendered or static front end | Micro-frontends |
|---|---|---|
| What it is | The server sends a finished page; a little script is added where needed | Several teams each ship their own part of one screen |
| Best for | Pages that people read, search and leave | Very large products with many teams that must release alone |
| Avoid it when | People work in one screen for hours, or without a network | You have fewer than about five front-end teams |
| Team it suits | Any size, also one person | Many teams, plus one group for the shared parts |
| Where it runs | Server, content network, and a little on the phone | Mostly in the browser, or put together on a server |
| Hard part | Fresh data in many stored copies | Keeping it light, and looking like one product |
| First sign you've outgrown it | Every small click needs a whole new page | Users wait for frameworks that they already have |
| Simple to build | 4 of 5 | 1 of 5 |
| Easy to change | 3 of 5 | 4 of 5 |
| Easy to test | 4 of 5 | 2 of 5 |
| Grows with load | 5 of 5 | 4 of 5 |
| Stays up | 5 of 5 | 4 of 5 |
| Fast for the user | 5 of 5 | 2 of 5 |
| Low cost | 5 of 5 | 1 of 5 |

> **Related tracks:** [React Server Components](#react-server-components) · [Angular SSR](#ng-ssr) · [Micro-frontends in Angular](#ng-micro-frontends) · [Gateway and BFF](#dp-gateway-bff)

## Words you need

You'll hear these words in every talk about web pages.

| Word | Simple meaning |
|---|---|
| Multi-page app (MPA) | Each click loads a new, finished page from the server |
| Single-page app (SPA) | One page loads once; after that, script in the browser draws every screen |
| Server-side rendering (SSR) | The server makes the page when somebody asks for it |
| Static generation | All pages are made before anybody asks, and stored as files |
| Hydration | Script wakes up a finished page, so that its buttons work |
| Island | A small part of a page that has script; the rest is plain |
| Server component | A part of a page that runs only on the server and sends no script |
| Micro-frontend | A piece of a screen that one team builds and releases alone |
| BFF | Backend for frontend: a small server part made for one kind of screen |
| CDN | Content delivery network: many servers near the users that keep copies |
| LCP | Largest Contentful Paint: the moment when the main content is visible |
| PWA | Progressive web app: a web page that can be installed and can work offline |

## 1 · The client at the door

**Wednesday, 05:35. The vegetable and grain market of Sehore, an hour from Bhopal.**

A *mandi* is a market where farmers sell their harvest. *Bhav* means price. The sky is still grey. Tractors stand in a long row, and it smells of onions and tea.

On the gate sits a rooster. He belongs to nobody. Before the sun comes up, he crows once every three seconds, for a long time.

Sarah, product head of Mandi Bhav, has brought a cheap phone. It's four years old. "Now watch," she says. "This is our test. I open the soybean price at the first crow."

She touches the screen. The page shows a lovely green field, and a circle that turns.

The rooster crows. And again. Rohan counts on his fingers. At the seventh crow, the price appears.

"Seven crows," says Sarah. "The old page needed less than one. It was ugly and grey. But the farmer had his number before the rooster closed his beak."

A farmer next to them has watched too. He holds up his own phone and laughs. "I ring your helpline," he says. "The woman there is quicker than the picture of the field."

At a tea stall, she shows them the numbers.

| Metric | Value |
|---|---|
| Farmers who use Mandi Bhav | 2.1 million a month |
| Price pages | 1,150 markets × 40 crops = **46,000** |
| New prices | about 3 times a day for each market |
| Visits a day | 640,000 before the new page, 410,000 now |
| Calls to the helpline a day | 1,900 before, **11,400** now |
| Visits that end before a price shows | 38 in 100 |
| Front-end teams | 4, with 21 developers |
| The usual phone | 2 GB of memory, 4 years old, about 1.6 Mbit/s |

"It won a prize," she adds. She doesn't sound happy about it. "Four teams built it. Prices, Weather, Transport and Shop. Each works alone and releases when it wants."

Rohan has read about this on Monday. "Micro-frontends!" he says. "I love micro-frontends. Which framework?"

"Which one?" says Sarah. "All of them."

Shweta takes out a pencil. "How will we know that it's good again?"

They write it down on the paper that the snacks came in.

| When... | the system must... | measured by... |
|---|---|---|
| a farmer opens a price on a cheap phone at sunrise | show the price quickly | within 2.5 seconds in at least 75 of 100 visits |
| the script can't load | still show the price | the page works with script switched off |
| one team changes its part | let it go live without the other three | under 1 day, no shared release |
| the price is not the newest | say how old it is | a time is visible on every price |

The first line isn't a free choice. For web pages, a main content time of 2.5 seconds or less counts as good. It must hold for three in four visits.

"And who wakes up when the price is wrong?" asks Suresh.

"I do," says Sarah. "And the rooster."

**Your guess.** The price shows after seven crows. What takes so long?

- **A.** The servers are too slow, because thousands of farmers open the page at sunrise.
- **B.** The phone must download and run a lot of script before it can show a price.
- **C.** The village network is too weak today for any page with pictures and colours.

## 2 · The shape, drawn slowly

Every web page is made somewhere, at some moment. All front-end shapes come from one question: **who makes the page, and when?**

This picture shows four answers for the same price page.

```mermaid
flowchart TD
  data["Price data"]
  subgraph early["Before anybody asks"]
    st["Static<br/>files are ready"]
  end
  subgraph ask["When somebody asks"]
    ssr["Server-rendered<br/>server fills the page"]
  end
  subgraph both["Shared work"]
    isl["Islands<br/>finished page, small live parts"]
  end
  subgraph phone["On the phone"]
    spa["Single-page app<br/>script builds everything"]
  end
  data --> st
  data --> ssr
  data --> isl
  data --> spa
  st --> see["Farmer sees a price"]
  ssr --> see
  isl --> see
  spa --> see
```

From top to bottom, more and more work moves to the phone. That's the whole trade.

- **On the server,** you pay for the work, and your machines are strong.
- **On the phone,** the user pays: with time, with data and with battery.
- **Script gives you something for that price.** After the first load, a click can answer at once, even without a network.

So a front end has these parts, whatever shape you choose.

| Part | Its job | Who can do it |
|---|---|---|
| Page maker | Turns data into a visible page | Server, build step or browser |
| Data kitchen (BFF) | Collects everything that one screen needs, in one answer | A small server part |
| Live parts | React to touches: a menu, a search box, a chart | Script on the phone |
| Copy keeper | Keeps ready pages near the user | CDN, and the phone itself |
| Shell | The common frame: logo, menu, sign-in | Shared by all teams |

### One request, step by step

The same farmer opens the same price in two shapes. Watch how often the phone must wait.

```mermaid
sequenceDiagram
  participant P as Cheap phone
  participant C as CDN near the user
  participant S as Server
  Note over P,S: Shape one, single-page app
  P->>C: Give me the page
  C-->>P: An empty page
  P->>C: Give me the script
  C-->>P: Script, a lot of it
  P->>P: Read and run the script
  P->>S: Now give me the price
  S-->>P: 4620
  P->>P: Draw the price
  Note over P,S: Shape two, server-rendered
  P->>C: Give me the page
  C-->>P: A page with 4620 in it
  P->>P: Draw the price
```

- In shape one, the price is the last thing to arrive. It's asked for only when the script is awake.
- In shape two, the price travels inside the first answer.
- If the CDN has no fresh copy, it asks the server, which fills the page in well under a second.

### Its rules

A server-rendered front end stays fast only while the team keeps these rules.

1. **The first answer already holds the thing that people came for.**
2. **The page works before any script runs.** Links are links, and forms are forms.
3. **Script is added by the part, not by the page.** Each live part must earn its kilobytes.
4. **Data that is a copy shows its time.** An old price without a time is a small lie.
5. **A budget is checked by a machine.** Good intentions get heavier every week.

### Its family

These relatives answer the question in different ways. None of them is "the modern one".

| Shape | Who makes the page | Good at | The price |
|---|---|---|---|
| Multi-page app | Server, for each click | Forms, shops, public services | Each click loads a page |
| Static site | A build step, before the visit | Guides, docs, blogs | A file for each address; a new build for each change |
| Server-side rendering with full hydration | Server first, then the browser again | Personal pages that also feel like an app | The same work can happen twice |
| Islands | Server or build, plus small live parts | Reading pages with a few live parts | Islands can't share state easily |
| Server components | Some parts on the server, some in the browser | Large React apps that carry too much script | A new border to learn; needs a fitting framework |
| Single-page app | Browser | Tools that people use for hours | Slow first visit; heavy on weak phones |
| Micro-frontends | Each team its piece | Many teams on one product | Weight, looks and testing |
| Native app | The phone, with its own code | Camera, background work, daily use | Two platforms, store rules, installing |
| Hybrid app | A web page inside an app frame | One team for web and stores | Feels less native |
| PWA | Web page that also lives on the phone | Offline use without a store | Not every browser supports every part |

**Hydration** needs one more sentence. The server sends a finished page, and it looks ready. But the buttons sleep until the script has loaded and gone through the whole page again. For a moment, the user sees a button that does nothing.

That's why Google's web team generally prefers server or static rendering to full rehydration. Islands and server components are two ways to wake up less.

"And micro-frontends aren't really on this list," says Sunita. "The others say *where* a page is made. Micro-frontends say *who* makes it. You can mix the two."

## 3 · The day it went wrong

Nobody at Mandi Bhav wanted a slow page. They wanted four teams that don't wait for each other.

### Why it looked right

The old site was one program. Four teams worked in it, and they shared one release every two weeks. A new weather symbol waited five weeks because the shop team had a bug.

So they cut the page into four pieces. Each team got its own code, its own release and its own choice of tools.

- Releases went from 2 a month to 46.
- Each team chose the framework that it knew best. Hiring became easier.
- The home page looked wonderful. Prices, weather, trucks and shop lived together on one screen.
- They tested it with care, on new phones, on office Wi-Fi. The price showed in 1.9 seconds.

All of that was true. And teams that can release alone are a real advantage.

### What happened

There was no crash and no red light. The change was slow and quiet.

| Time | Event |
|---|---|
| Week 0, Monday | The new site goes live for everybody |
| Week 1 | The design prize. Calls to the helpline: 2,800 a day |
| Week 2 | 5,200 calls a day. "Farmers must get used to it" |
| Week 4 | 9,000 calls. Visits a day fall under 500,000 |
| Week 6, Monday | **11,400** calls, 410,000 visits. The helpline is six times as busy as before |
| Week 6, Tuesday 09:00 | A helpline worker says one sentence in the weekly meeting |
| Tuesday 14:00 | War room |
| Wednesday 05:35 | The test with the rooster |

The sentence was: "They don't ring because they need help. They ring because they need *the number*."

### The war room

This is the chat from Tuesday afternoon. Naksha House has just joined.

```plaintext
#price-page                                          Tuesday

helpline         14:02  11,400 calls yesterday. each one takes 40 seconds
helpline         14:03  most callers know us by name now. it's nice. it's too much
prices-team      14:05  all our servers are green. 180 ms at 05:45
weather-team     14:06  our part is fast. I just opened it
suresh           14:07  on which phone?
weather-team     14:07  mine
sarah            14:09  my phone is also fast. so is the prize jury's
rohan            14:11  weather, trucks and a shop on one page! it's like a museum
manoj            14:12  who pays the entry ticket?
transport-team   14:14  it's the network. you can't fix a village network
shop-team        14:15  we could compress more, and buy a bigger CDN
shweta           14:17  what does the farmer want in the first three seconds?
sarah            14:18  one number
sunita           14:19  and what do we send him first?
prices-team      14:21  ...a green field
sunita           14:22  who has an old, cheap phone? we meet at the mandi. 05:30
```

### You decide

It's Wednesday, 06:10. You're at the tea stall, and the tractors are moving. What should the teams do first?

- **A.** Tonight, put a plain page in front, made by the server: the price first, the rest behind links.
- **B.** Keep the new page, compress all files harder, and pay for a larger content network.
- **C.** Ask farmers to install a native app, because an app has its code on the phone already.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. The price data and its servers are healthy. A plain page is a day's work, and nothing is thrown away. The weather, the trucks and the shop still exist, one touch further. You also learn quickly if speed was the real reason.

**B.** It feels like progress, and nobody has to give up anything. But the files are already compressed. A nearer server saves less than half a second of 21. The phone must still read and run the same script.

**C.** An app can be right for people who use it all day. This one would be 46 MB. At 1.6 Mbit/s, that's nearly four minutes of loading, and many phones have no free space. For one number a day, that's a high price.

</details>

## 4 · Finding the cause

The plain page is on its way. Meanwhile, the team wants to know where 21 seconds go. They use the cheap phone, now called "the mandi phone".

### Step 1 · Film one visit and use a ruler

Manoj connects the phone to a laptop and records one visit. Then he writes a price on each part. This time, the price is seconds.

```mermaid
xychart-beta
  title "Where the seconds go on the mandi phone"
  x-axis ["Connect", "Download script", "Run script", "Ask for price"]
  y-axis "Seconds" 0 --> 15
  bar [0.7, 14, 5.1, 1.2]
```

- 0.7 + 14.0 + 5.1 + 1.2 = **21.0 seconds**. Seven crows of three seconds.
- The download is easy to check: 2,800 KB at 200 KB a second is 14 seconds. (1.6 Mbit/s is about 200 KB a second.)
- The price itself weighs almost nothing. It's the last thing on the list.

### Step 2 · Take the network away

"So it's the download," says the transport team. "With a better network, it's solved."

Manoj puts the same phone on fast office Wi-Fi. The download falls to 0.4 seconds, but the price still needs 6.9 seconds. Then he compares the two phones, both on Wi-Fi.

| Part of the visit | New office phone | Mandi phone |
|---|---|---|
| Connect and download | 0.6 s | 0.6 s |
| **Run the script** | **0.6 s** | **5.1 s** |
| Ask for the price and draw it | 0.7 s | 1.2 s |
| Total | 1.9 s | 6.9 s |

The same script takes more than eight times as long on the cheap phone. A script isn't like a picture. After the download, the phone must read it, prepare it and run it. That's work, and a cheap phone has a small engine.

### Step 3 · Open the four boxes

What's inside 2.8 MB? Nisha lays the four pieces next to each other and puts tags on them.

| Team | Framework and router | Design parts | Dates, charts, language | Own code | Total KB |
|---|---|---|---|---|---|
| Prices | 180 | 95 | 205 | 140 | 620 |
| Weather | 190 | 95 | 260 | 165 | 710 |
| Transport | 150 | 95 | 170 | 125 | 540 |
| Shop | 240 | 95 | 320 | 275 | 930 |
| **All** | **760** | **380** | **955** | **705** | **2,800** |

"The same date library is in here three times," she says. "In two versions. Who owns you?" she asks the date library. It doesn't answer.

- Only 705 KB, a quarter, is the teams' own code.
- The design parts are the same 95 KB, shipped four times.
- Each team looked at its own total, and each total looked normal.

### Step 4 · Look at the real farmers, not at the average

The office dashboard shows one number for speed: how fast the server answers. So the team adds a small measurement on the phones themselves. After two days, they sort the visits by phone.

| Phone memory | Share of visits | End before the price shows |
|---|---|---|
| 2 GB or less | 61% | 52% |
| 3 to 4 GB | 27% | 20% |
| More than 4 GB | 12% | 7% |
| **All** | **100%** | **38%** |

Nearly everybody at Mandi Bhav's office is in the last group. Most farmers are in the first one. Only 6 in 100 visits show the price within 2.5 seconds.

### Red herring: "The servers can't cope with sunrise"

Between 05:30 and 06:30, the traffic is nine times as high as at noon. And the page feels slowest just then. It fits perfectly.

But look at the server's own numbers at 05:45. The processors are at 41%, and 95 in 100 answers leave within 180 milliseconds. Manoj also repeats his test at 14:00, when nearly nobody is there. The mandi phone needs 20.8 seconds.

**Ruled out.** The page is slow at every hour. At sunrise, there are only more people who notice it.

### Red herring: "The village network is too weak"

At 1.6 Mbit/s, any page would be slow. That's what most people in the meeting believe.

One thing is left from the old site: a test recording from last year. It's the same market, the same phone and the same network. The old page weighed 90 KB in total, and the price showed after 1.8 seconds. And on fast Wi-Fi, the new page still needs 6.9 seconds.

**Ruled out** as the root cause. The network is weak, but it was always weak. The old page respected that.

### The root cause

**The phone must download and run 2.8 MB of script before a single price appears.** The page was built as four apps on one screen, and each app brought its own framework.

These decisions led to it, and each one was sensible alone:

1. **The phone got the server's work.** The page arrives empty. Only the script knows how to ask for the price.
2. **Teams were free, and users paid.** Four frameworks save meetings in the office. They cost seconds in the village.
3. **Nobody owned the total.** Each team knew its own weight. No one had written down a limit for the sum.
4. **The test phone was the wrong phone.** On a new phone with Wi-Fi, 21 seconds look like 1.9.

The price was in the database all the time, ready in milliseconds. It had to wait for a green field.

## 5 · The better shape

Phase A gives the farmers their number. Phase B finds a shape for each type of page.

### Phase A · Stop the pain

This took from Wednesday morning to the next Tuesday.

| Action | Side effect |
|---|---|
| Wednesday 23:00: a plain, server-made price page for the 200 largest markets | The other 950 markets stay slow until Tuesday |
| Weather, trucks and shop move behind links | Visits to the shop fall by 30%. The shop team isn't happy |
| The CDN keeps each price page for 60 seconds | A price can be one minute old, so each page shows its time |
| The helpline sends callers a link by SMS | Some people don't trust links, and they ring to ask if it's real |

On Thursday at 05:40, Sarah opens the page at the first crow. The price is there. The rooster looks offended.

### Phase B · Change the shape

This takes eleven weeks. The most important step comes first, and it needs no code.

**1. Sort the pages by their job.**

Mandi Bhav never had "a website". It had five types of pages with very different needs.

| Page type | How people use it | How often it changes | Shape |
|---|---|---|---|
| Price page, 46,000 addresses | One glance, then away | 3 times a day | Server-rendered, kept in the CDN |
| Farming guides, 300 pages | Read once, slowly | Once a month | Static files |
| Price alarm and market search | A few touches | Rarely | Islands on the price page |
| Traders' board | 3,100 traders, open for six hours, on laptops | Every few seconds | Single-page app |
| Truck drivers' delivery form | Photos, bad signal, every day | Rarely | PWA, with an outbox on the phone |

Two questions explain most of this table. How long does a visit last? And is the content the same for everybody?

```mermaid
quadrantChart
  title Which shape for which page
  x-axis Short visit --> Hours of work
  y-axis Same for everybody --> Personal
  quadrant-1 App in the browser or native
  quadrant-2 Server-rendered for each person
  quadrant-3 Static, or server-rendered with copies
  quadrant-4 Static page with islands
  "Farming guide": [0.20, 0.08]
  "Price page": [0.08, 0.25]
  "My price alarms": [0.18, 0.75]
  "Crop calendar": [0.62, 0.22]
  "Traders board": [0.88, 0.80]
```

**2. Let the server fill the page.**

This function is nearly the whole price page. It takes data in and gives text out, so it's very easy to test.

```typescript
type Price = { mandi: string; crop: string; perQuintal: number; yesterday: number; seenAt: string };

const HARMLESS: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const safe = (s: string) => s.replace(/[&<>"]/g, c => HARMLESS[c]);

export function pricePage(p: Price, nearby: Price[]): string {
  const diff = p.perQuintal - p.yesterday;
  const word = diff > 0 ? `up ${diff}` : diff < 0 ? `down ${-diff}` : "no change";
  const rows = nearby.map(n => `<li>${safe(n.mandi)}: <b>₹${n.perQuintal}</b></li>`).join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${safe(p.crop)} in ${safe(p.mandi)}</title>
<h1>${safe(p.crop)}, ${safe(p.mandi)}</h1>
<p class="price">₹${p.perQuintal} a quintal (${word})</p>
<p>Price from ${safe(p.seenAt)}</p><ul>${rows}</ul>
<form action="/alerts" method="get">
<input type="hidden" name="mandi" value="${safe(p.mandi)}">
<input type="hidden" name="crop" value="${safe(p.crop)}">
<button>Tell me when it goes up</button></form>
<script type="module" src="/islands/alert.js"></script></html>`;
}
```

- A **quintal** is 100 kilograms. Farmers think in this unit, so the page does too.
- The form works without script. It opens a page that asks for the phone number. The island `alert.js` only makes it nicer.
- `safe` turns special characters into harmless text. In a real project, use a template tool that does this by itself.

**3. One kitchen for each screen.**

The old page asked four services from the phone. Now a small BFF collects the data on the server, where the services are near. It also decides what may be missing.

```typescript
type Get = <T>(url: string, ms: number) => Promise<T>;    // stops after ms milliseconds

export async function priceScreen(get: Get, mandi: string, crop: string) {
  const m = encodeURIComponent(mandi), c = encodeURIComponent(crop);   // they come from the address
  const price = await get<object>(`http://prices/${m}/${c}`, 400);     // no price, no page
  const extra = await Promise.allSettled([
    get<object[]>(`http://prices/near/${m}/${c}`, 200),
    get<string>(`http://weather/${m}/line`, 200),
  ]);
  const value = <T>(r: PromiseSettledResult<T>, other: T) =>
    r.status === "fulfilled" ? r.value : other;
  return { price, nearby: value(extra[0], []), weather: value(extra[1], null) };
}
```

If the weather is slow, the page comes without weather. The price waits for it 200 milliseconds at most.

**4. Teams own whole pages, not pieces of a page.**

Price pages belong to the prices team, and the shop pages belong to the shop team. A link joins them. A link needs no shared framework and no shared release.

The common frame is small: a header, a menu and the colours, as plain HTML and CSS. All public pages now use one framework on the server. The traders' board keeps its own.

> **Wait, why this?** Why not keep micro-frontends, but with one shared framework?
> That would help. It would remove most of the 1,140 KB of frameworks and design parts. But one price would still wait for a script, and four teams would still meet on one small screen.
> With four teams, whole pages give nearly the same freedom for much less weight.
> **Micro-frontends are the better choice** when ten or more teams work on one screen for years, such as a big office tool. Then share one framework version, load a piece only when it's opened, and give each piece a budget.

**5. A budget that a machine guards.**

A promise in a meeting lasts about three weeks. So the build pipeline weighs the script of each page type, and it stops a heavy one.

```javascript
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";

const budgetKB = { price: 60, guide: 20, trader: 450 };      // script for each page type

let failed = false;
for (const [page, limit] of Object.entries(budgetKB)) {
  const dir = `dist/${page}`;
  const bytes = readdirSync(dir).filter(f => f.endsWith(".js"))
    .reduce((sum, f) => sum + gzipSync(readFileSync(`${dir}/${f}`)).length, 0);
  const kb = Math.round(bytes / 1024);
  console.log(`${page}: ${kb} KB of ${limit} KB ${kb > limit ? "TOO HEAVY" : "ok"}`);
  failed ||= kb > limit;
}
process.exit(failed ? 1 : 0);
```

A team may ask for a higher limit. Then it writes down what the farmer gets for the extra seconds.

**6. Keep the last price on the phone.**

A **service worker** is a small script that sits between the page and the network. It keeps the last price of the farmer's own markets. Without a signal, the page shows that price and its time: "from yesterday, 16:20". The network comes first. If it doesn't answer within two seconds, the copy appears. A weak signal is more common than none, so this limit matters.

### The design after

The public part and the traders' part now have different shapes. They share the data, not the screen.

```mermaid
flowchart TD
  farmer["Farmer<br/>cheap phone"]
  trader["Trader<br/>laptop, six hours"]
  cdn["CDN<br/>copies for 60 seconds"]
  srv["Page server and BFF<br/>price first"]
  guides["Static guides"]
  board["Traders board<br/>single-page app"]
  live["Live price feed"]
  prices["Price service"]
  extra["Weather and trucks<br/>may be missing"]
  farmer --> cdn
  cdn --> srv
  cdn --> guides
  srv --> prices
  srv -. "200 ms, then without" .-> extra
  trader --> board --> live --> prices
```

- The farmer's path has two stops, and usually only one: the CDN.
- The traders' board loads 310 KB of script once, in the morning. For six hours of work, that's fair.

### Did it work?

The team measures for four weeks, on the mandi phone and on real visits.

| Measure | Before | After |
|---|---|---|
| Price visible on the mandi phone | 21.0 s | **1.4 s** |
| Visits with the price within 2.5 s | 6% | **88%** |
| Visits that end before the price shows | 38% | 6% |
| Script on the price page | 2,800 KB | 38 KB |
| Visits a day | 410,000 | 705,000 |
| Helpline calls a day | 11,400 | 1,700 |
| Releases a month, all teams | 46 | 39 |

The 1.4 seconds are easy to check: 0.7 to connect, 0.3 on the server, 0.1 for 23 KB, and 0.3 to draw.

These things got worse, and the team says so openly.

- **Freedom.** Two teams gave up their favourite framework, and they needed weeks to learn the common one.
- **Smoothness.** Moving from price to weather loads a new page. It takes about half a second.
- **Visits to the shop** are still 18% lower than with the big common page.
- **More server work.** Five small page servers run where two were enough. If they stop, the CDN may show old copies with their time. The team had to switch that on.

## 6 · Same shape, five other places

The question is always the same: who makes the page, and when? The answers are quite different. In one of these places, the server is the wrong answer.

### Scenario 1 · Media: the newspaper on election night

A regional newspaper has 120,000 articles. On a normal day it gets 300,000 visits, and on election night two million. Readers come from a search or a message, read one article and leave.

The shape fits perfectly. An article is the same for everybody, so the server makes it once and the CDN gives it away. Two million visits hardly touch the newspaper's own servers.

What you change: a new version must replace the old copy within seconds. So the editor's Save button also removes the copy from the CDN. The live results are one island in the middle of a plain page.

What to watch: advertising and counting scripts from other companies. They often weigh more than the article. Put them into the same budget, and let one person say no.

### Scenario 2 · Internal tool: the drill that somebody borrowed

A building firm lends out 2,400 tools to its own workers. Forty people use the tool list. They search, press "borrow" and close the page. One developer looks after it, on Fridays.

A plain multi-page app is the best friend of this developer. The server makes a table and a form. There's no second program, no state in the browser, and no separate API to protect.

What you change: hardly anything. Add a small island for the bar code scanner. Everything else is links and forms.

What to watch: somebody will say that it looks old. Ask what people can't do today. If the answer is "nothing", spend one day on better colours and spacing. A rewrite as a single-page app would double the code that one person must look after.

### Scenario 3 · Public service: a form for everybody

A city lets people ask for a parking permit online. There are 90,000 requests a year, in five languages. Some people use an old phone, some a library computer, and some a screen reader.

Server-made pages with real forms fit this place best. Browsers and screen readers know them well. One question on each page keeps it calm, and the server checks every answer.

What you change: save after each page, so that a person can go on tomorrow. Send a code for coming back. Script is only an extra, such as a check of the number plate while typing.

What to watch: test with script switched off, and with the keyboard only. Also test on the oldest computer in the library. And count where people stop. A form that's quick but unclear is still a bad form.

### Scenario 4 · Travel: fourteen teams, one giant

A large travel portal sells flights, hotels, cars and insurance. It has 14 front-end teams and 60 million visits a month. Its signed-in area stays open while people plan a trip. A single shared release took 11 days to prepare.

Here micro-frontends earn their cost, because waiting is the bigger problem. Each team owns one stage of the trip, from search to payment.

What you change: public pages, such as "hotels in Goa", are still server-rendered. The pieces are joined on the server where possible. All teams use the same framework version and the same design parts, loaded once.

What to watch: weight and looks. One small group owns the shell, the shared parts and the budget for the *whole* page. A test opens the complete journey on a cheap phone every night.

### Scenario 5 · Design software: the kitchen planner

A furniture maker wants an online kitchen planner. People move cupboards for 45 minutes and look at the result. The head of the web team has just read about islands. He says, "Script is bad for users. The server will draw every step."

It looks right after this chapter. **But it's the wrong shape here.** One plan needs about 600 small moves. If each move asks a server, it takes 200 milliseconds or more, and the cupboard follows the finger like a sleepy dog.

**The better choice:** a single-page app, or even [local-first](#atl-c14). The plan lives in the browser, each move is immediate, and a copy goes to the server every few seconds. Loading 600 KB once is fair for 45 minutes of work.

What to watch: the page *before* the planner. The product pages and the price list are read in one glance, so they stay server-rendered. Load the planner only when somebody presses "Plan my kitchen".

## 7 · A new page in the Atlas

**A Friday in March, 06:30. The gate of the mandi in Sehore.**

The whole team has come. Sarah has brought the mandi phone. A few farmers stand around her, because they've heard that the rooster has a race today.

"Ready?" she says. The sun comes over the grain hall. The rooster takes a deep breath and stretches his neck.

She touches the screen. *Soybean, Sehore. ₹4620 a quintal, up 70. Price from 05:40.*

The rooster is still breathing in.

The farmers clap. The rooster looks at them, and then at the phone. He crows only half a crow, and walks away along the wall.

"Now he has nothing to do," says Nisha.

"He still wakes *me* up," says the tea seller. "Your page can't do that."

On the way back, Rohan sits quietly for a long time. "So single-page apps are wrong," he says.

"Always?" asks Sunita.

"It depends."

Five people look at the jar, which stands between the seats. Rohan puts his hand on the lid.

"It depends on **how long people stay**," he says quickly. "If they come for one glance, the server makes the page. If they work in it for hours, the browser may do more. And I look at *their* phone first, not at mine."

"Free," says Manoj, and writes 0 on the lid.

At Naksha House, the page for the Atlas is already half full.

> **Server-rendered or static front end.** For pages that people read and leave. The first answer holds what they came for. *It costs:* a new page for each click, and care with old copies. **Micro-frontends:** for many teams, not for many ideas. *It costs:* the user's time. *Remember:* measure in crows, on the farmer's phone.

The postman brings one letter. A real one, on paper, with a pine needle in the envelope and mud on the stamp. It's nine days old.

*"Dear Naksha House,"* reads Suresh. *"I write by hand because we have no signal here. My guards count trees. They count well. But the computer forgets half of them. Please come. Bring warm socks. With respect, John, Van Rakshak."*

He turns the page over.

*"P.S. A langur has taken phone 17."*

"What's a langur?" asks Shweta.

"A monkey," says Suresh. "A big one."

**→ Next: [Chapter 14 · No signal in the valley](#atl-c14)**

## When to choose it, and when not

Go through these signs for each *type of page*, not once for the whole product.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Length of a visit | Seconds or a few minutes | Hours: single-page or native app |
| Content | Mostly the same for everybody | Changes with every touch: single-page app |
| Phones and network | Cheap phones, weak signal, unknown devices | Company laptops: more script is fine |
| Search engines and shared links | Important | Everything is behind a sign-in |
| Offline work | Only "show me the last page" | Real work without a signal: [local-first](#atl-c14) |
| Camera, sensors, background work | Not needed | Needed daily: native app |
| Teams on one screen | One to four | Ten or more: micro-frontends, with one owner for the total |

These are the first signs that you've outgrown plain server pages.

- People press the same button ten times a minute, and each time a full page loads.
- Your islands start to talk to each other, and you write your own small framework to help them.
- Users ask for two things side by side, both live.

**The next step:** turn that one page into an app, and leave the other pages alone. You can have both shapes on one site.

## Use it in your own project

This list works for a new site and for an old one.

- [ ] Get the cheapest phone that your users really have. Put it on the desk, not in a drawer.
- [ ] Film one visit. Write the seconds next to connect, download, run and ask.
- [ ] Write down the one thing that people came for. Is it in the first answer from the server?
- [ ] List your page types, with length of visit and how often the content changes.
- [ ] Choose a shape for each type. Write one ADR for all of them.
- [ ] Set a script budget and a time budget, and let the pipeline check them.
- [ ] Switch script off. Can people still read and send the most important page?
- [ ] Measure on real phones. Look at the 75th percentile and at the weakest group.

Copy this decision record and change the numbers.

```markdown
# ADR 013: Public pages are made on the server

## Status
Accepted. Owner: head of product. Budget owner: prices team.

## Context
61% of our visits come from phones with 2 GB or less. The price needed
21 seconds, because 2.8 MB of script had to load and run first.

## Decision
- Price pages: server-rendered, kept in the CDN for 60 seconds.
- Guides: static files. Alarm and search: islands.
- Traders' board: single-page app, budget 450 KB of script.
- Each team owns whole pages. One framework for public pages.

## Consequences
- Good: price in 1.4 seconds on the mandi phone.
- Bad: less freedom for teams, and a page load for each click.
- Every price shows its time, because copies can be old.

## When we look again
When more than 25% of visits miss 2.5 seconds, or we have ten front-end teams.
```

The script budget in Phase B is the first automatic check. This second one opens the page on a slowed-down test phone and fails when it's too slow.

```yaml
# .lighthouserc.yaml        used by Lighthouse CI, check the current docs
ci:
  collect:
    url: ["http://localhost:8080/price/sehore/soybean"]
    numberOfRuns: 5
  assert:
    assertions:
      largest-contentful-paint: ["error", {maxNumericValue: 2500}]
      total-blocking-time: ["error", {maxNumericValue: 200}]
```

A laboratory test isn't the real world, so keep the measurement on real phones too. These tools can help. Check the current docs, because they change quickly.

| Need | On Azure | Open source | The plain option |
|---|---|---|---|
| Static pages | Static Web Apps, Blob Storage | Astro, Hugo, Eleventy | Files on a web server |
| Server-made pages | App Service, Container Apps | Next.js, Nuxt, ASP.NET Core, Django | Any template language |
| Copies near the user | Front Door | Varnish | Cache headers, and one good server |
| Micro-frontends | The same hosts, one for each piece | single-spa, Module Federation | Links between whole pages |
| Budget | Any pipeline | Lighthouse CI, size-limit | The small script in this chapter |
| Speed on real phones | Application Insights | web-vitals library | A short script that sends one number |

> **Why Front Door, and not Redis?** The price pages are the same for every farmer. Front Door keeps ready copies near the village, so a slow line has a shorter way to go. Redis would only make our own server quicker, and the long way to it stays. **I'd change when** the page is personal, or when many pages need the same small piece of data. [Duel in detail](#why-redis/h-redis-or-a-cdn)

## In plain English

Think of two ways to sell furniture.

In the first shop, you buy a chair. Somebody carries it to your car, and at home you sit down. It's not exciting, but you're sitting.

In the second shop, you get a box. There are 60 pieces in it, four tool sets and four instruction books. One book comes from each department. You carry it all up the stairs, and then you build. After an hour you have a chair, and it can also turn and light up.

If you need a workplace for the next five years, the second shop may be right. You build once and use it every day.

But if your grandmother just wants to sit down for a minute, bring her a chair.

**Where this example does not fit.** A chair is built once, but a web page may be built again on each visit. And the shop pays nothing when you build at home. On the web, a user who waits too long leaves, and then the shop pays too.

## How to use this in an interview

Use these points when a question touches web pages or mobile screens.

- "My first question is who makes the page, and when: at build time, on request, or in the browser."
- "I choose for each page type. A price page and a traders' board don't need the same shape."
- "Script costs twice: once for the download, and once for running it on a weak phone."
- "Micro-frontends solve a team problem. I'd want at least a handful of teams before I pay for them."
- "I'd put the budget into the pipeline, and measure the 75th percentile on real phones."

Here's the same topic, weak and strong.

| Red flag | Strong answer |
|---|---|
| "Single-page apps are the standard today" | "How long does a visit last, and on which phone?" |
| "We'll add server rendering, then it's fast" | "It shows faster. Hydration can still block the touch, so I'd cut script too" |
| "Each team picks its own framework" | "Freedom inside the server, one set of parts in the browser" |
| "It's fast on my phone" | "Here's the 75th percentile, and here's the weakest group" |

**Follow-up question:** "You keep price pages in a CDN for 60 seconds. What if a price was wrong?"

**Answer:** Three things help. Each page shows the time of its price. A correction removes the copy from the CDN by its address, so we don't wait for 60 seconds. And the phone's own copy is only used when the network doesn't answer, again with its time. If even one old minute can cost money, as on the traders' board, I don't use copies there. That's a live feed.

## Check your understanding

Try each question before you open the answer.

1. The mandi phone gets a network that's twice as fast: 400 KB a second. How long does the old page need?

<details><summary>Answer</summary>

The download takes 2,800 ÷ 400 = 7 seconds. With 0.7 + 7 + 5.1 + 1.2, the total is 14 seconds. It's better, but still far from 2.5. The phone's work stays the same.

</details>

2. What's the difference between static and server-rendered pages?

<details><summary>Answer</summary>

Static pages are made before anybody asks. Server-rendered pages are made on request. With a CDN copy, the two come close: the first visitor pays a little, and the next ones get a stored page.

</details>

3. A page looks ready after one second, but the button does nothing for four more. What's going on?

<details><summary>Answer</summary>

The server sent a finished page, and the script is still loading and hydrating it. Send less script, wake up only the parts that need it, and make the button a real form that works without script.

</details>

4. Which shape would you pick, and why? A school shows its timetable, menu and news. One teacher looks after it.

<details><summary>Answer</summary>

A static site, or a simple content system that makes pages on the server. The content is the same for everybody and changes a few times a week. There's little to run and little to break.

</details>

5. Which shape would you pick, and why? Doctors in a call centre look at a screen with a live queue, a chat and a patient form, eight hours a day, on company laptops.

<details><summary>Answer</summary>

A single-page app. The visit is long, the laptops are known, and several parts must be live together. Micro-frontends only make sense if many teams build this one screen.

</details>

6. Which shape would you pick, and why? A start-up with six developers wants micro-frontends "for later".

<details><summary>Answer</summary>

One front end with clear folders and rules for who may import what. Six people can talk to each other. Whole pages can move to another team later, joined by links.

</details>

7. Why did 46 releases a month hide the problem?

<details><summary>Answer</summary>

It was a true success, but it measured the teams and not the farmers. Nobody measured the time to the price on a cheap phone, or the weight of all four parts together.

</details>

8. What does a BFF add here that an ordinary gateway doesn't?

<details><summary>Answer</summary>

It's made for one screen. It collects exactly what the price page needs, and it knows that weather may be missing but the price may not. A gateway routes and protects, but it doesn't know the screen.

</details>

## Key takeaways

- All front-end shapes answer one question: who makes the page, and when?
- Put the thing that people came for into the first answer.
- Script costs twice, for the download and for running it. A cheap phone pays most for the second part.
- Choose a shape for each page type. One product can use three shapes.
- Micro-frontends solve a problem of many teams, and the user carries the weight. With few teams, share whole pages and links.
- Somebody must own the total. Let the pipeline guard the budget.
- Test on the phone of your users, at the place where they stand.

## What next?

Go on with the story, or look deeper into one part.

- Next chapter: [No signal in the valley](#atl-c14)
- Server components, streaming and actions: [React Server Components](#react-server-components)
- Rendering and hydration in Angular: [Angular SSR](#ng-ssr)
- When micro-frontends are worth it: [What a micro-frontend really is](#ng-micro-frontends/h-what-a-micro-frontend-really-is)
- The kitchen for each screen: [Gateway and BFF](#dp-gateway-bff)
- The map of all shapes: [The Architecture Atlas](#atl-story)

Two questions for your team:

1. What did our users come for, and after how many seconds do they see it on their own phone?
2. Who is allowed to say no when the page gets heavier?

## Sources

- web.dev, Rendering on the Web: https://web.dev/articles/rendering-on-the-web
- web.dev, Web Vitals: https://web.dev/articles/vitals
- web.dev, How the Core Web Vitals thresholds were defined: https://web.dev/articles/defining-core-web-vitals-thresholds
- web.dev, Performance budgets 101: https://web.dev/articles/performance-budgets-101
- Astro docs, Islands architecture: https://docs.astro.build/en/concepts/islands/
- React docs, Server Components: https://react.dev/reference/rsc/server-components
- Cam Jackson, Micro Frontends: https://martinfowler.com/articles/micro-frontends.html
- heise, on micro-frontends that come too early (German): https://heise.de/-10639162
- Sam Newman, Backends for Frontends: https://samnewman.io/patterns/architectural/bff/
- Azure Architecture Center, Backends for Frontends: https://learn.microsoft.com/azure/architecture/patterns/backends-for-frontends
- Lighthouse CI: https://github.com/GoogleChrome/lighthouse-ci
