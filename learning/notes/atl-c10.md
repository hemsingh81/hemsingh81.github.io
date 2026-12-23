---
title: Tring Pay · Ch 10 · The ship with twelve rooms
track: The Architecture Atlas
date: 2026-12-23
summary: A little speaker box calls out each payment in 800,000 shops. Every server behind it is doubled. One Friday evening all boxes go silent for 47 minutes. What did the doubling forget?
guess: B
decide: C
---

A man has two of everything, and he still loses everything at once. This chapter shows how to build a system in separate rooms, so that one fault can reach only a few people. You'll learn cell-based architecture, and what it costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain why copies protect you from a broken machine, but not from a bad change.
- Draw a cell-based architecture with a thin router, a partition key and a fixed maximum size.
- Choose a partition key by asking which things can break together.
- Release changes in waves, and keep working when the control system is away.
- Compare active-active and active-passive regions, and say which fault each one covers.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Tring Pay makes a speaker box for shops. When a customer pays by phone, the box says it aloud. It needs 12 servers and has 24, and there's a second region. Then one settings file for one chain of sweet shops stops every box in the country.

Copies didn't help, because each copy read the same file. **A copy repeats the mistake.** Only a wall stops it.

So the platform is cut into 12 **cells**. Each cell is a complete small system for at most 80,000 shops, with its own servers, queue, database and settings. A very thin router knows which shop lives where. Shops that share a settings file share a cell. Changes go to one cell first, then to three, then to eight.

The next bad change reaches 64,300 shops for 9 minutes, not 800,000 for 47. The price: a bill 38% higher, 12 of everything to look after, and no easy question over all shops.

This card sums up the shape.

| Card | Cell-based |
|---|---|
| What it is | Several complete, separate copies of the system; each serves a fixed part of the users |
| Best for | Very many users who must not all fail together |
| Avoid it when | You're small, or most actions need data from everybody |
| Team it suits | Strong platform team; releases and tests are already automatic |
| Where it runs | Cloud regions or zones, one deployment for each cell |
| Hard part | Choosing the key, moving users between cells, questions over all cells |
| First sign you've outgrown it | One customer is bigger than a cell, or you repair cells by hand |
| Simple to build | 1 of 5 |
| Easy to change | 2 of 5 |
| Easy to test | 3 of 5 |
| Grows with load | 5 of 5 |
| Stays up | 5 of 5 |
| Fast for the user | 4 of 5 |
| Low cost | 2 of 5 |

The last seven rows are marks from 1 (weak) to 5 (strong). They're the team's own judgement for a normal case.

> **Related tracks:** [Stamps and geodes](#dp-geode-stamps) · [Multi-region](#sd-multi-region) · [Bulkhead and circuit breaker](#dp-resilience) · [Zones and disaster recovery](#az-bcdr)

## Words you need

You'll meet these words in every talk about large systems.

| Word | Simple meaning |
|---|---|
| Blast radius | How many users one fault can reach |
| Redundancy | Having more than one, so that a broken one doesn't matter |
| Bulkhead | A wall inside a ship. In software: separate resources, so one full part can't fill the others |
| Cell | A complete, separate copy of the system for a fixed part of the users |
| Deployment stamp | One copy of a system, made from a template. A cell is a stamp with strict walls |
| Router | The small part that sends each request to the right cell |
| Partition key | The value that decides where something lives, such as a shop or a chain |
| Zone | One or more data centres in a region, with their own power and network |
| Active-active | Two regions both work all the time |
| Active-passive | One region works, the other waits |
| Static stability | The system goes on as it is when the part that controls it is away |
| Last good settings | The newest settings that are known to work, kept near the program |
| Wave | A small group of cells that gets a change together |
| Control plane | The part that changes things. The **data plane** does the daily work |

## 1 · The client at the door

**Friday, 19 February, 16:30. Naksha House, above the bicycle shop.**

Harishchandra Bhosale comes up the stairs with a box under each arm. He's head of platform at Tring Pay, and he likes things in pairs. He has two phones, two pens and two pairs of glasses. One pair is on his nose and one on his forehead.

"I don't need help," he says kindly. "I need a certificate. My platform can't fail."

From below, through the floor, comes a cheerful voice: *"Payment received! Sixty rupees!"*

Harishchandra smiles like a father at a school play.

The box is a small speaker with a SIM card. When a customer pays by phone, the money goes from bank to bank. The bank tells Tring Pay, and Tring Pay tells the box. The shopkeeper doesn't need to look at a screen. His hands can stay in the flour.

"What happens if a server dies?" asks Tukaram.

"I need 12. I have 24."

"And if a data centre dies?"

"They're spread over three zones."

"And if all of Mumbai is dark?"

"Then we switch to Hyderabad. It's a full copy, always up to date." He puts both boxes on the table. "I have two of everything. Even the settings go to Hyderabad in four seconds."

Gargi looks up. "And what do you have *one* of?"

Harishchandra opens his mouth, and closes it again.

Then he remembers why his other bag is wet. He takes out a toy: a boat made from an ice-cube tray, with a paper flag. Twelve little rooms for twelve pieces of ice.

"My granddaughter's school project," he says. "*Which ship is safest?* In the bath she made a hole in it with a compass. It still floats! She got a star." He turns it in his hands. "I don't know why I brought it. It was in the bag."

Gargi asks if she may borrow it.

The numbers of the platform look impressive.

| What | Number |
|---|---|
| Shops with a box | 800,000, in all states |
| Payments a day | 32 million, about 40 for each shop |
| Payments between 17:00 and 18:00 | About 1,400 a second |
| Connection servers | 24. Twelve are enough at the busiest hour |
| Regions | Mumbai works, Hyderabad waits |
| Databases, queues, settings services | One logical system of each, every one with copies |
| Promise to the shops | 99.95% a month, so at most 21.6 minutes of silence |

Maitreyi turns the promise into tests.

| When... | the system must... | measured by... |
|---|---|---|
| a customer's payment arrives | make the box speak | 99 of 100 payments within 3 seconds |
| one server or one zone dies | go on without help | no shop is silent for more than 30 seconds |
| any single change or fault goes wrong | keep it small | at most 1 shop in 10 is silent |

"The third line is new," says Harishchandra. "I've never measured that."

"What would you guess?" asks Maitreyi.

"I'd guess..." He stops, because something is missing.

It's 17:12. It's the busiest time in the shop below. For the last hour, the floor has said "payment received" every two minutes. Now it's quiet. Then they hear the bicycle mechanic: "Brother, did you pay? The box says nothing."

Harishchandra's left phone rings. Then the right one.

**Your guess.** All 800,000 boxes went silent within 20 seconds, in every state. What kind of cause can do that?

- **A.** The mobile network that carries the boxes has broken down.
- **B.** All copies share one thing, and that one thing has gone wrong.
- **C.** Friday evening brought more payments than 24 servers can carry.

## 2 · The shape, drawn slowly

There are two different ways to be safe, and they have similar names in people's heads.

- **A copy** helps when a machine breaks. The other one goes on.
- **A wall** helps when something bad *spreads*. It can't pass.

Most platforms have copies and no walls. A cell-based architecture adds the walls. It cuts the system into several complete small systems. Each cell serves its own part of the users, and shares no live data with the others.

```mermaid
flowchart TD
  box["Speaker boxes"]
  bank["Payment messages<br/>from the banks"]
  router["Thin router<br/>which cell has this shop"]
  subgraph c1["Cell 1"]
    s1["Servers in 3 zones"]
    q1["Queue"]
    d1["Database and<br/>last good settings"]
  end
  subgraph c2["Cell 2"]
    s2["Servers in 3 zones"]
    q2["Queue"]
    d2["Database and<br/>last good settings"]
  end
  more["Cells 3 to 12<br/>the same again"]
  plane["Control plane<br/>build, change, move, watch"]
  box --> router
  bank --> router
  router --> q1
  router --> q2
  router --> more
  q1 --> s1 --> d1
  q2 --> s2 --> d2
  plane -.-> c1
  plane -.-> c2
  plane -.-> more
```

These are the parts and their jobs.

- **The cell** does all the daily work alone. If the other eleven are gone, it doesn't notice.
- **The router** answers one question: which cell? It knows no business rules. It's the only part that everybody shares, so it must be small and dull.
- **The partition key** is the value the router looks at.
- **The control plane** builds cells, changes them and moves shops. The dashed lines mean that the cells can live without it for hours.
- **The maximum size** is a number that you test. A cell never grows beyond it. You add a cell.

### One request, step by step

A customer pays 60 rupees in the bicycle shop. This is the way through a system with cells.

```mermaid
sequenceDiagram
  participant B as Box in the shop
  participant R as Router
  participant C as Cell 5
  participant K as Bank network
  B->>R: morning, I'm shop 88214
  R-->>B: you live in cell 5
  B->>C: keep a line open
  C-->>B: your settings, volume 7, Hindi
  K->>R: 60 rupees for shop 88214
  R->>C: message for your shop
  C->>C: save, make it unique
  C-->>B: say sixty rupees
  Note over B,C: the box remembers cell 5 for tomorrow
```

- The box asks the router once, and then it remembers the answer. If the router is away tomorrow, the box still goes to cell 5.
- The payment message also carries the shop number, so the router can use the same small table. But each payment needs the router. So it runs as several copies, each with the table on its own disk.
- Both lines end in one cell. No step asks another cell for help.

### Its rules

With these five rules, it's a cell. Without them, it's only a server with a number.

1. **Cells share nothing that can stop them.** No common database, queue, cache or settings file.
2. **The router is thin.** It looks up a key and passes the message on. Every clever idea there is a risk for all.
3. **What breaks together lives together.** The key follows the possible faults, not only an even spread.
4. **A cell has a tested maximum.** When it's full, you build the next one.
5. **Changes travel cell by cell.** A change that goes everywhere at once goes through every wall.

### Its family

Many patterns are relatives of this one. The names are often mixed up.

| Relative | The difference |
|---|---|
| Bulkhead | The same idea, smaller: a separate pool of connections or threads inside one system |
| Deployment stamp | A copy of the system from a template. It becomes a cell when nothing vital is shared |
| Sharding | Only the *data* is split. The servers in front still serve everybody |
| Zone as a cell | Each zone works alone, and traffic can leave a sick zone. Slack chose this |
| Shuffle sharding | Each user gets a small, mixed hand of servers. Two users rarely have the same hand |
| Active-passive regions | A copy that waits. It's good against a dark region, not against a bad change |
| Active-active regions | Both work. You need free room in each, and an answer for data changed twice |
| Geode | Every region can serve everybody, with copied data. It's the opposite of walls |

[Stamps, geodes and data in many regions](#dp-geode-stamps) have their own chapter on this site.

## 3 · The day it went wrong

### Why it looked right

Harishchandra's platform was built with care. Each decision had a good reason.

- **Two of each server.** Each box keeps a second line open, to a server in another zone. Machines break every week. In three years, no shop ever noticed.
- **One settings service for all.** A shop chain could change its voice message once, and all its shops had it in 20 seconds. The chains loved it.
- **Every server knows all settings.** So any box can talk to any server. That makes doubling simple.
- **The second region copies everything in four seconds.** Old copies are a danger, so a fast copy sounded safest.

All four are true. Together they make one very large room.

### What happened

The chain **Meethi Mahal** has 1,140 sweet shops. For its birthday, it wanted a longer message: "Payment received, thank you for the sweet moment!"

| Time | Event |
|---|---|
| 17:12:00 | The new settings of Meethi Mahal go live |
| 17:12:20 | All 24 servers in Mumbai are down. 800,000 boxes are silent |
| 17:14 | Servers start again, live for 6 seconds, and die |
| 17:19 | Switch to Hyderabad. All servers there die too |
| 17:22 | The meeting table in Naksha House becomes a war room |
| 17:31 | The team finds the last change before the silence |
| 17:34 | The decision |
| 17:37 | Servers live with last good settings. Boxes start to come back |
| 17:59 | The last box is back. 47 minutes |

The money was never in danger. It went from bank to bank as always. Only the voice was missing. But a voice is what the shops had paid for. In front of half a million counters, people held up their phones and said, "Look, I *have* paid!"

### The war room

Harishchandra has a phone on each ear. The others look at his laptop.

```plaintext
#silence                                                     Friday

harishchandra.b  17:22  24 of 24 down. I have two of each! TWO!
tukaram.shinde   17:23  what do the servers do before they die?
harishchandra.b  17:23  start. load settings. memory fills. gone. 6 seconds
nachiket.p       17:24  the mobile operator has a fault in Pune since 17:05!
lopamudra.basu   17:25  the boxes use two operators. are both silent?
harishchandra.b  17:26  both. in all states
nachiket.p       17:26  then it isn't Pune
harishchandra.b  17:28  hyderabad is down too. how? it was asleep!
dhananjay.rao    17:28  it woke up and read something
maitreyi.joshi   17:29  what was the last change before 17:12:20?
harishchandra.b  17:31  settings 88121. a birthday text for sweet shops
gargi.v          17:32  how many shops need that text?
harishchandra.b  17:32  1,140
gargi.v          17:32  and how many servers read it?
harishchandra.b  17:33  all of them. every server reads every file
tukaram.shinde   17:33  so. three options
```

### You decide

It's 17:33. The bad file has been found. Every silent minute covers about 84,000 payments.

- **A.** Give all 24 servers four times the memory, and start them again with all settings.
- **B.** Build a clean, third region from the newest copy, and send all boxes there.
- **C.** Start from last night's saved settings, stop all changes, and let the boxes back in slowly.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It sounds quick. But nobody knows how much memory the file wants. The real answer is "all of it", because the text refers to itself. After ten minutes, you have the same failure on more expensive machines.

**B.** A third copy is made from the newest data. The newest data holds the file. This is the same step as Hyderabad, only slower. If the fault is *in* what you copy, one more copy is one more victim.

**C.** This is the best choice. It uses something that is known to work: the settings of 02:00 this morning. A few hundred shops lose a small change from today. The boxes must come back slowly, because 800,000 of them knock at the same door.

</details>

## 4 · Finding the cause

By eight in the evening, the box below is cheerful again. Harishchandra stays. He has taken off both pairs of glasses.

### Step 1 · Put the deaths in order

The team takes the last lines of the 24 server logs. Each server says goodbye in the same way.

```plaintext
17:12:03  srv-07  settings 88121 loaded (chain: meethi-mahal)
17:12:09  srv-07  memory 97%, stopping
17:12:05  srv-19  settings 88121 loaded (chain: meethi-mahal)
17:12:11  srv-19  memory 97%, stopping
17:12:14  srv-02  settings 88121 loaded (chain: meethi-mahal)
17:12:20  srv-02  memory 97%, stopping
```

Each one dies six seconds after it reads the file. It's always the same file, and always six seconds. Now they know *what* to read.

### Step 2 · Read the small file

The file is seven lines long. Lopamudra reads it twice, and then she laughs quietly.

```yaml
chain: meethi-mahal
shops: 1140
volume: 7
language: hi
texts:
  received: "{received}, thank you for the sweet moment!"
  refund:   "{amount} rupees returned"
```

The author wanted to say: take the old text, and add something. So he put `{received}` into the text called `received`. The server fills it in, finds `{received}` again, fills it in again, and never stops. The text grows until the memory is full.

"It's a very friendly bug," says Lopamudra. "It says thank you for ever."

The person who wrote it did nothing strange. The form allowed it, and the preview showed only the first 40 letters.

### Step 3 · Ask what each safety measure covers

Harishchandra makes a table with two columns. He's quiet while he fills it in.

| Safety measure | What it's good for | Did it help on Friday? |
|---|---|---|
| 24 servers, not 12 | A machine breaks | No. All 24 read the same file |
| Three zones | A data centre goes dark | No. The file was in all three |
| Hyderabad | A region goes dark | No. The file was there after four seconds |
| Automatic restart | A program hangs | No. It died again after six seconds |
| Backup of the settings at 02:00 | Somebody deletes something | **Yes** |

"All my measures protect me from broken *things*," he says at last. "Nothing broke. Everything worked, and did what the file said."

### Step 4 · Colour in the shared parts

Gargi puts the drawing of the platform on the table. She gives everyone a pencil. "Colour each part that can make *all* shops silent, if it does something wrong."

After five minutes, nearly the whole page is grey. These are the parts, with the share of shops that each one can stop.

| Part | Copies | Shops it can stop |
|---|---|---|
| One connection server | 24 | 0% |
| Settings service | 3 | 100% |
| Payment queue | 3 | 100% |
| Shop database | 2 | 100% |
| Server program, one release for all | 24 | 100% |
| Certificate for the box connections | 1 | 100% |

The picture shows the same thing as a bar chart. Look at how the number of copies doesn't matter at all.

```mermaid
xychart-beta
  title "Shops that one fault can silence, in percent"
  x-axis ["One server", "Settings", "Queue", "Database", "Release", "Certificate"]
  y-axis "Percent of shops" 0 --> 100
  bar [0, 100, 100, 100, 100, 100]
```

- Six kinds of faults, and five of them reach everybody.
- Friday's file was only the first of the five.

### Red herring: "The mobile network in Pune"

Nachiket had a strong clue. The operator's own page reported a fault in Pune at 17:05, seven minutes before the silence. The boxes need the mobile network. The time fits, and so does the picture of thousands of boxes that all drop off together.

He checks it properly on Saturday. About 9,000 boxes are in the area of that fault. A second SIM operator took them over within a minute, as planned. And at 17:12, boxes went silent in Kochi and Guwahati too, on both networks, in the same 20 seconds.

A network fault has a place on the map. This silence had no place. It was everywhere at once, and that points to something that is everywhere at once. The Pune fault was real, and it had nothing to do with Friday.

### The root cause

**The whole country lived in one room.**

- Every server was doubled, but every server read the same settings, ran the same release and used the same queue.
- One change for 1,140 shops was handed to the servers of 800,000 shops, all within 20 seconds.
- The spare region got the same file four seconds later. It was a copy, so it copied the fault too.
- The returning boxes made the end longer. All 24 servers together can greet about 600 boxes a second. 800,000 ÷ 600 = 1,333 seconds, which is 22 minutes.

The self-repeating text was only the spark. A wrong certificate, a slow query or a bad release would have found the same open space.

**Copies protect you from a part that breaks. Walls protect you from a part that's wrong.** Tring Pay had 24 copies and no wall.

## 5 · The better shape

### Phase A · Stop the pain

Friday evening and the next two weeks. None of these steps builds a wall yet, but each one makes the big room safer.

| Action | Side effect |
|---|---|
| Every server keeps last good settings on its own disk, and starts from them | After a fault, settings can be some hours old |
| A text is filled in only once, and each new file is checked with a size limit and a time limit | Two chains with very long texts must shorten them |
| Settings reach one server, then three, then all, over 30 minutes | Chains wait 30 minutes, not 20 seconds. Some complain |
| Hyderabad gets settings one hour later than Mumbai | After a switch, one hour of small changes is missing |
| After a fault, each box waits a random time before it calls, and longer after each failed try | A single shop may wait some minutes more than its neighbour |

The silent time had eaten more than two months of the promise: 47 minutes against 21.6 a month. Harishchandra writes to all chains himself. He signs once.

### Phase B · Change the shape

The work takes seven months. That's not slow. Slack needed about a year and a half for its own change to cells.

**1. Choose the key by asking what breaks together.**

Nachiket's first idea is to spread shops by shop number. It gives twelve beautiful, even cells. Then Lopamudra takes out her name tags.

"Who owns this settings file?" she asks.

"The chain. Meethi Mahal."

"And where are its 1,140 shops, in your plan?"

"Spread evenly over..." Nachiket puts his pencil down. "Over all twelve cells. So the birthday file goes into every room again."

So the key is the **group**: the chain for shops with a chain, and the shop itself for all others. What shares a file shares a cell.

```python
from dataclasses import dataclass, field

@dataclass
class Cell:
    name: str
    limit: int = 80_000
    groups: dict = field(default_factory=dict)      # group id -> number of shops

    @property
    def used(self) -> int:
        return sum(self.groups.values())

def group_of(shop: dict) -> str:
    """The key: shops that share a settings file live together."""
    return shop.get("chain_id") or shop["shop_id"]

def place(group: str, shops: int, cells: list[Cell]) -> Cell:
    for cell in cells:
        if group in cell.groups:                    # it already has a home
            return cell
    fits = [c for c in cells if c.used + shops <= c.limit]
    if not fits:
        raise RuntimeError("no room: build a new cell, never stretch one")
    home = min(fits, key=lambda c: c.used)
    home.groups[group] = shops
    return home
```

- The result is written in a table: group and cell. The router reads this table, and nothing else.
- A table is better here than a formula. With a formula, shops move when you add a cell. With a table, they move only when you say so.
- The last error is there on purpose. A cell that is "just a bit over" has never been tested.

**2. Choose the size.**

The team loads a test cell until it gets slow. That happens at 104,000 shops. They set the limit at 80,000, so a cell still has room on its worst day.

- 800,000 ÷ 80,000 = 10 cells at least.
- With 12 cells, each has about 66,700 shops, which is 83% of the limit.
- One cell is 8.3% of all shops. The test said "at most 1 in 10", so it passes.

**3. Make each cell from one template.**

Twelve cells built by hand would be twelve different cells. This Bicep file builds them all the same.

```bicep
@description('Two region names. Cells take turns between them')
param regions array

@description('A cell never serves more shops than this')
param maxShops int = 80000

module cell 'cell.bicep' = [for n in range(1, 12): {
  name: 'tring-cell-${n}'
  params: {
    cellName: 'cell-${padLeft(string(n), 2, '0')}'
    location: regions[(n - 1) % 2]      // six cells in each region
    maxShops: maxShops
    zones: ['1', '2', '3']
  }
}]
```

Not every region offers three zones, so check the current docs before you copy this.

**4. Let changes walk, not run.**

Each release, certificate and general setting now goes in waves. Wave 0 is a small cell with 200 boxes in staff canteens and one box at Harishchandra's home.

```yaml
# waves.yaml            owner: platform team
change_types: [release, certificate, general_setting, database_change]
waves:
  - name: canteens
    cells: [cell-00]
    wait_minutes: 60
  - name: one
    cells: [cell-01]
    wait_minutes: 60
  - name: three
    cells: [cell-02, cell-03, cell-04]
    wait_minutes: 120
  - name: rest
    one_at_a_time: true
    cells: [cell-05, cell-06, cell-07, cell-08, cell-09, cell-10, cell-11, cell-12]
stop_if:
  silent_boxes_percent_over: 1
  spoken_within_3s_percent_under: 99
on_stop: go_back_in_this_wave_only
```

A chain's own settings go only to the cell of that chain. A second birthday text could silence one cell, and never the country.

**5. Keep going when the control plane is away.**

This is **static stability**: a cell goes on with what it has. It never needs a "please may I" from outside to keep working, or to start again.

```python
import json

def load_settings(fetch, check, last_good):
    """Use new settings only if they pass. Otherwise keep what worked yesterday."""
    try:
        text = fetch(timeout=2)
        settings = json.loads(text)
        check(settings)                         # small, strict, with a size limit
    except Exception as problem:
        print("keeping last good settings:", problem)
        return json.loads(last_good.read_text())
    temp = last_good.with_suffix(".new")
    temp.write_text(text)
    temp.replace(last_good)                     # all or nothing
    return settings
```

- If the settings service is dead, the cell starts with yesterday's file.
- If the new file is wrong, the same thing happens. The two cases need no different plan.
- "Keeping last good settings" is a loud message. If it goes on for a day, somebody must look.

**6. Decide what happens when a region goes dark.**

Six cells run in each region, and both regions work: active-active. If one region is dark, its 400,000 shops need a new home. The other six cells have room for only 6 × 80,000 − 400,000 = 80,000 more.

Dhananjay writes two prices on the board. Full double room costs 60% more, every day of the year. The other idea is a **simple mode**: the boxes only say the amount, without chain texts, reports and refunds. In a test, a cell in simple mode carries 140,000 shops. 6 × 140,000 = 840,000, so everybody fits.

Harishchandra chooses simple mode. "In that hour, nobody wants a birthday text," he says.

What must the new home know? Only the shop, its language and its volume. That small list is copied to the other region every night. The amount comes with each payment. Reports and refunds need the dark cell's database, so they wait.

There's one honest gap. Until the boxes have moved, half of all shops are silent for some minutes. That breaks Maitreyi's third test. Harishchandra writes it down as an exception and signs it.

> **Wait, why this?** Nachiket asks: *"Why twelve cells? With a hundred cells, one fault reaches only one percent!"*
>
> **Reasons:**
> - Each cell has a minimum size: three servers for three zones, two database copies, one queue. A hundred cells would need 300 servers for the work of 12.
> - Each cell is one more thing to watch, change and pay.
> - Big chains must fit. One chain has 38,000 shops, and a tiny cell couldn't hold it.
>
> *When the other option is better:* many small cells are right when a cell is cheap, when customers are all small, or when the law wants each customer apart.

### The design after

This drawing shows what the walls look like seven months later. It also shows the three things that are still shared.

```mermaid
flowchart TD
  box["800,000 boxes and<br/>the payment messages"]
  router["Thin router in both regions<br/>one table of groups and cells"]
  west["Region Mumbai<br/>cells 1, 3, 5, 7, 9, 11"]
  south["Region Hyderabad<br/>cells 2, 4, 6, 8, 10, 12"]
  copy["Shared archive<br/>for reports, 5 minutes late"]
  plane["Control plane<br/>waves, moves, watching"]
  canteen["Cell 0<br/>200 canteen boxes"]
  box --> router
  router --> west
  router --> south
  west -- "copy, one way" --> copy
  south -- "copy, one way" --> copy
  plane -. "first" .-> canteen
  plane -. "then in waves" .-> west
  plane -. "then in waves" .-> south
```

- The archive takes copies and gives nothing back. If it dies, only reports are late.
- The router's table changes about 200 times a day. Each router keeps a copy on disk, and the boxes remember their own cell.
- The router's *program* changes twice a year, with a lot of tea and very slowly.

### Did it work?

In September, there's a real test that nobody planned. A new certificate for cell 7 has a wrong date. It goes out in the last wave, where the cells change one after another. Cell 7 goes silent. Cells 8 to 12 are still waiting for their turn, so nothing happens to them.

| Measure | February | September |
|---|---|---|
| Fault | A wrong settings file | A wrong certificate |
| Shops that went silent | 800,000 | 64,300 (8%) |
| Minutes | 47 | 9 |
| Shop minutes of silence | 37.6 million | 578,700 |
| Payments without a voice | About 3.9 million | About 61,000 |
| Who found it | 800,000 shopkeepers | The stop rule, after 2 minutes |

The 9 minutes were 2 to notice, 4 to go back to the old certificate, and 3 until all boxes were connected again. A box now keeps its own settings, so a server greets it about five times faster than in February.

The silence is 65 times smaller. Only a part of that comes from the shorter time. Most of it comes from the walls.

Some things got worse, and they stay on the wall in Tring Pay's kitchen.

- The bill is 38% higher. There were 24 servers, and now there are 36, plus 12 databases and 12 queues.
- "How many payments did we have today?" was one query. Now it needs the archive, and it's five minutes late.
- Moving a big chain to another cell takes one planned night. It happens about twice a month.
- A release needs a day, not twenty minutes. For urgent security repairs, there's a faster path with two signatures.

## 6 · Same shape, five other places

A good wall looks different in each building. In each case, ask first: what breaks together?

### Scenario 1 · Health: lab results for 340 hospitals

A company shows lab results to doctors in 340 hospitals. In March, one hospital loaded ten years of old results, and all others waited 40 minutes for a blood value.

Cells fit well. A hospital works with its own patients, so nothing has to cross a wall. The key is the hospital group, because a group shares its rules and its forms. Eight cells are enough, each with at most 60 hospitals.

What you change: patient data must often stay in one region, so the cell table also has a column "allowed region". And big imports run in a separate lane inside each cell. That's a bulkhead inside the bulkhead.

Watch the patient who changes hospital. Results must travel between two cells. Do it as a clear, logged message, not as a secret query into the other database.

### Scenario 2 · Game: voice chat for players

A game has voice chat for 2 million evening players. A bad release of the voice server once muted everybody, and in a team game that hurts more than a slow picture.

The key isn't the player. It's the **room**: the people who talk together must be in the same cell. A room lives for 30 minutes, so nothing has to be moved, ever. A new room simply goes to a healthy cell near the players.

That makes this the easiest kind of cell. If one is sick, the router stops sending new rooms there. After half an hour, it's empty. You can release that way too.

Watch the friends list. It's shared by all rooms, so it isn't in the cells. If it's away, the voice must still work, just without names.

### Scenario 3 · Small team tool: time sheets for ninety people

A firm of 90 people has a small tool for time sheets. After a bad release, nobody could enter hours on a Friday afternoon. The new team lead reads about cells and proposes three, "so that we never all stop".

It looks right, and it's wrong. Three cells for 90 people mean three databases, a router and a way to add up the hours of the whole firm. The boss needs exactly that sum each Monday. The team has two developers. They'd spend more time on the walls than on the tool.

The better choice is a boring one: a [layered or modular monolith](#atl-c04) on two servers. Release to one server first, and wait an hour. Keep the last good version and the last good settings ready. That's the *idea* of this chapter for almost no money. Two days without time sheets is also not a disaster. Ask what silence really costs.

### Scenario 4 · Factory group: nine plants

A maker of tiles has nine plants. One system in the head office plans all ovens. When the line to the head office was cut for five hours, two plants couldn't start a new batch.

Here the cell is the plant. Each plant gets the full planning system, small, in its own server room. The head office sends orders in the evening and collects numbers. The plant can work for a week alone.

What you change: there's no router. A worker is in the building or isn't. And the size is given by the walls of the plant, so small plants waste some capacity.

Watch the differences. After two years, nine plants want nine versions. Keep one program and put the differences in settings, or you'll have nine systems and no cells.

### Scenario 5 · Public service: electricity bills

A state has 11 million electricity customers in 28 districts. On the last day before a fee, 700,000 people want to pay at once. A slow report from one district office made the whole portal slow.

Seven cells with four districts each fit well. A customer has one address, and so one cell. The report of one office can now slow down only its own four districts.

The key has one weak point: a company with buildings in 20 districts wants one bill. So big customers get a page that asks the shared archive. It can be some minutes old, and the page says so.

Watch the calendar. If all districts have the same last day, all cells are full together. Walls don't create capacity. Give each cell its own last day, and you've solved a load problem with a letter.

## 7 · A new page in the Atlas

**Friday, 24 September, 18:00. Naksha House.**

Harishchandra has come with only one pair of glasses. He puts the ice-cube boat into a bucket of water on the balcony. The whole team stands around it, and so does the bicycle mechanic, with a very small drill.

"Room seven, please," says Harishchandra.

The mechanic makes a clean hole. Water comes in. Room seven fills up, and the boat leans to one side, like somebody who is thinking. The paper flag shakes. It floats.

*"Payment received! Twenty rupees!"* calls the box from below.

"Your old ship was a steel bathtub," says Tukaram. "Very strong. Two bathtubs, even, one inside the other. And one plug."

"So should everybody build cells?" asks Nachiket. He looks at the jar. He looks at the rupee in his hand. He takes a deep breath. "It depends on what silence for *everybody* costs in a year. If it's more than the walls cost, build walls. If not, release in small steps and keep the last good settings."

Nobody moves. Then Gargi holds out her hand, and Nachiket gives her the rupee. She puts it back into *his* pocket.

He writes the page himself:

> **Cells.** For very many users who must not all fail together. Whole small systems, a thin router, a tested size, changes in waves. Costs: a third more money, twelve of everything, no easy question over all. Before you draw the walls, ask what breaks together. *A copy repeats the mistake. A wall keeps it in one room.*

Then the phone rings. A woman speaks so quickly that Gargi has to put her on the loudspeaker.

"Your walls sound lovely," says Kadambari Kulkarni. "But my customers pay twelve rupees a month for each teacher. I can't give everyone a room! They all live in one house, with one water tank. And on the last day of the month, somebody upstairs takes a very, very long bath."

"When's the last day of the month?" asks Gargi.

"Thursday," says Kadambari.

**→ Next: [Chapter 11 · The noisy neighbour upstairs](#atl-c11)**

## When to choose it, and when not

Cells are strong and expensive. Check these signs before you start.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Users | Hundreds of thousands, or a few that are very important | A few thousand: [modular monolith](#atl-c04) and careful releases |
| Cost of silence | One hour for everybody is a headline | An hour is annoying: two servers and good backups |
| Data | Each user works with their own data | Everybody works with everybody: [event-driven](#atl-c08) or one strong database |
| Last bad days | Came from changes, settings, one heavy user | Came from broken machines: more copies and zones |
| Automation | You can build a full copy with one command | You build by hand: automate first |
| Size | You're near the limit of one database | One database is at 10%: wait |
| Isolation by contract | Some customers need their own system | [Multi-tenant, with limits](#atl-c11) is enough |

You've outgrown your cells when one customer no longer fits into the biggest tested size, or when people log in to single cells to repair things. The next steps are a cell for one customer, a better key, or more automation. Sometimes the right step is back: merge cells, if faults have become rare and the bill hurts.

## Use it in your own project

You can get half of the gain without any cell. Start there on Monday.

1. Draw your system. Colour every part that can stop *all* users if it does something wrong.
2. For each coloured part, write how a change reaches it. In one step, or in several?
3. Ask each service: can you start when the settings service is away? Try it in a test.
4. Take your last five bad days. How many came from a broken machine, and how many from a change?
5. Put the first wall where it's cheap: a separate connection pool, a separate queue for the biggest user.
6. If you still want cells, write down the key first. Then look for three requests that would cross a wall.

This decision record can be your first draft.

```markdown
# ADR 10: Cut the platform into cells

## Context
One wrong settings file made 800,000 shops silent for 47 minutes.
All servers were doubled, but shared settings, queue, database and releases.
Five of our six kinds of faults can reach every shop.

## Decision
12 cells, each with its own servers, queue, database and settings.
Key: the chain, or the shop if it has no chain. Limit: 80,000 shops.
A thin router with a table. Changes go in waves: 1 cell, 3 cells, 8 cells.
A cell starts from last good settings, without any outside help.

## Consequences
Good: one fault reaches about 8% of the shops.
Bad: 38% higher bill; reports come from an archive, 5 minutes late;
releases take a day; moving a large chain needs a planned night.

## We look again when
a chain has more than 60,000 shops, or a cell is over 90% full,
or two faults in one year get through the walls.
```

This check runs with each change to the infrastructure. It guards the walls, the size and the first wave.

```python
def check(cells, changes):
    for cell in cells:
        assert cell["shops"] <= cell["limit"], f"{cell['name']} is too full"
        for target in cell["connects_to"]:
            assert target.startswith((cell["name"] + "-", "shared-archive")), \
                f"{cell['name']} talks to {target}"
    for change in changes:
        assert len(change["cells_in_first_wave"]) <= 1, f"{change['id']} starts too wide"
```

Some tools that fit are below. Features differ between regions, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Thin router | Azure Front Door, API Management, a small service with a table | Envoy, NGINX, HAProxy | A different address for each group of customers |
| Cells from a template | Bicep, deployment stacks, one resource group for each cell | Terraform or OpenTofu, Helm, Argo CD | A script that builds a full copy |
| Waves | Azure Pipelines stages with approvals | Argo Rollouts, Flux | A list on paper: first this server, then those |
| Settings with a way back | App Configuration with snapshots | etcd, Git | A file in Git and a copy on disk |
| Practise a fault | Azure Chaos Studio | Chaos Mesh, Toxiproxy | Switch it off on a Tuesday morning, with everybody awake |

## In plain English

A big family lives in one large hall. It's lovely. Everybody hears everybody, and there's one lamp.

The father worries about the lamp, so he hangs up a second lamp, and a third. Now the light can never go out.

One evening, a small cousin comes to visit with a very bad cold. By Sunday, all 24 people are in bed. The father looks at his three lamps and doesn't understand it.

The next house has rooms with doors. The lamp is smaller in each room, and it costs more to heat. When the cousin comes again, one room catches a cold. The other rooms bring soup.

**Where this example does not fit:** people get well alone, and they can walk to another room. A shop can't. Somebody has to move it, with all its data, and that takes a planned night.

## How to use this in an interview

The question often sounds like this: **"How do you make this highly available?"** Most answers stop at two regions. Go one step further.

**Things to say:**

1. "First I ask about the fault. Copies help against broken machines. Bad changes go to all copies."
2. "I want to know the blast radius of each part: which share of users can it stop?"
3. "I choose the partition key by what breaks together, and I look for requests that cross the wall."
4. "Each cell has a tested maximum. We add cells; we never stretch one."
5. "Every change goes to one cell first. Otherwise the walls have a door that's always open."

| Red flag | Strong answer |
|---|---|
| "We have two regions, so we're safe." | "What do both regions read? A bad file is in both after four seconds." |
| "The router can also check rights and prices." | "The router is shared by all, so it stays small and dull." |
| "We split evenly by user number." | "Then one customer's bad data is in every cell." |
| "Ten cells give ten times the uptime." | "The same faults happen. Each one reaches a tenth of the users." |

**The follow-up question:** *"Isn't the router now your single point of failure?"*

A strong answer: "Yes, it's the part that I fear most, so I give it very little to do. It holds one table, with a copy on disk. The boxes remember their own cell, but each payment message still needs it. So it has several copies in both regions, and its program changes very rarely, one region at a time. I also test a day when one copy is away."

## Check your understanding

1. **There were 24 servers where 12 were enough. Why did that not help on Friday?**

<details><summary>Answer</summary>

All 24 loaded the same wrong file within 20 seconds. Doubling protects you when one machine breaks for its own reasons. Here, all had the same reason.

</details>

2. **Why did the switch to the second region fail?**

<details><summary>Answer</summary>

Settings were copied to Hyderabad within four seconds, so the bad file was already there. The copy was perfect, and that was the problem. Now it gets settings one hour later, and in the new design each region has its own cells.

</details>

3. **Shops spread by shop number would give very even cells. Why did the team choose the chain as the key?**

<details><summary>Answer</summary>

A chain shares one settings file. Spread over all cells, a bad file would enter each cell. With the chain as the key, it can reach only one.

</details>

4. **Each cell has 50,000 users and a limit of 80,000. There are 8 cells in 2 regions. One region goes dark. Is there enough room?**

<details><summary>Answer</summary>

There are 8 × 50,000 = 400,000 users. Four cells are left, with room for 4 × 80,000 = 320,000. So 80,000 users have no place. You need more room, a simple mode with a higher tested limit, or a decision about who waits.

</details>

5. **Which shape would you pick, and why? A bank app has 6 million users. Twice last year, a release stopped everybody for half an hour.**

<details><summary>Answer</summary>

Waves come first: a release that reaches 1% of the users, then more. That's cheap and quick. If the data can be split by customer and the cost of a stop is high, cells are a good second step. Payments between two customers will cross walls, so plan those messages early.

</details>

6. **Which shape would you pick, and why? A recipe site has 40,000 readers a day and one small server that sometimes breaks.**

<details><summary>Answer</summary>

Two servers and a cache in front, or static pages. The trouble is a broken machine, and a copy is the right answer to that. Cells would cost far more than they give.

</details>

7. **Which shape would you pick, and why? A video meeting tool wants to keep one bad server from stopping all meetings.**

<details><summary>Answer</summary>

Cells, with the meeting as the key. A meeting is short and separate, so there's nothing to move. New meetings go to healthy cells, and a sick cell becomes empty by itself.

</details>

8. **What does static stability mean for a cell that has to restart while the settings service is away?**

<details><summary>Answer</summary>

It starts with the last good settings from its own disk and does its normal work. It doesn't wait, and it doesn't need the control plane.

</details>

## Key takeaways

- **A copy repeats the mistake. A wall keeps it in one room.** You need both.
- **Measure the blast radius.** For each part, ask which share of users it can stop.
- **What breaks together lives together.** Choose the key by the fault, not by even numbers.
- **A cell has a tested maximum.** Build a new one; never stretch an old one.
- **Changes walk.** One cell, three cells, then the rest, with a rule that stops them.
- **Start without asking anyone.** Last good settings on the disk are cheap and save the evening.
- **Walls cost money every day.** If an hour of silence is cheap, use small releases and stay simple.

## What next?

- **Next chapter:** [The noisy neighbour upstairs](#atl-c11). When customers can't pay for their own room, they need fair rules in a shared house.
- **Go deeper on this site:**
  - [Geode, stamps and active-active](#dp-geode-stamps), with code and data questions.
  - [Multi-region and disaster recovery](#sd-multi-region), for a dark region.
  - [Zero-downtime deployments](#services-deployments), for waves and canaries.
  - [Circuit breaker, bulkhead, timeout and retry](#dp-resilience), for the small walls inside.
- **Talk about it with your team:**
  - What do we have only *one* of, although we have many copies?
  - Which change reached all our users at once this month?
- **Map of the course:** [The Architecture Atlas](#atl-story)

## Sources

- AWS, What is a cell-based architecture: https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html
- AWS, Cell-based architecture FAQ (cells and shuffle sharding): https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/faq.html
- AWS Builders' Library, Static stability using availability zones: https://aws.amazon.com/builders-library/static-stability-using-availability-zones
- AWS Builders' Library, Minimizing correlated failures in distributed systems: https://aws.amazon.com/builders-library/minimizing-correlated-failures-in-distributed-systems
- Slack, Migration to a cellular architecture: https://slack.engineering/slacks-migration-to-a-cellular-architecture/
- Microsoft, Deployment Stamps pattern: https://learn.microsoft.com/azure/architecture/patterns/deployment-stamp
