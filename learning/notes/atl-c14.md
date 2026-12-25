---
title: Van Rakshak · Ch 14 · No signal in the valley
track: The Architecture Atlas
date: 2026-12-23
summary: Two forest guards count sixty trees together. In the evening, their phones agree on thirty. Nobody did anything wrong, and a monkey has phone 17.
guess: C
decide: A
---

In a forest without a signal, a phone is alone for the whole day. This chapter teaches the shape in which the phone is a full place of work, not a window on a server. You'll learn how two copies can grow apart and come together again without losing anybody's work.

## Learning objectives

After reading this page, you'll be able to:

- Explain the steps from "online only" to offline-first and local-first, and choose the right one.
- Design an outbox on the phone, a sync engine and safe repeats.
- Choose a conflict rule for each field, and know when a CRDT helps.
- Handle the hard cases: deleted records, old app versions, and a phone that comes back after weeks.
- Limit the damage when a phone is lost.

## In short

Here's the whole chapter in plain words. **Sync** means that two copies of the same data exchange their changes until they match.

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

4,200 forest guards count trees, in pairs. Most of the forest has no signal. When both guards of a pair send their work in the evening, one half disappears. In the first week, 25,680 trees are lost, and the server reports success each time.

The clocks aren't the cause, and neither is the weak signal. **The app sends a whole plot as one piece, and the last phone to arrive replaces the other one's work.** It treats the phone as a window on the server.

First, the server keeps every upload and joins plots tree by tree. Then the app gets a new shape. Each phone has its own database. Each change goes into an outbox. Each field has its own conflict rule. Deleted trees leave a mark behind, and old app versions stay welcome.

No tree is lost after that. But the app is about twice as much work to build and test.

This card sums up the shape. The seven marks are the team's own judgement for a normal case, from 1 (weak) to 5 (strong).

| Card | Local-first |
|---|---|
| What it is | The device holds the real working copy; sync happens in the background |
| Best for | Work without a safe network, and tools that must react at once |
| Avoid it when | Two people must never both get the same thing, such as a seat or money |
| Team it suits | A steady team that will look after the sync rules for years |
| Where it runs | On each device, with a server as meeting point and backup |
| Hard part | Conflicts, deletes, and old versions of the app |
| First sign you've outgrown it | Most rules need one central decision before people can go on |
| Simple to build | 2 of 5 |
| Easy to change | 2 of 5 |
| Easy to test | 2 of 5 |
| Grows with load | 4 of 5 |
| Stays up | 5 of 5 |
| Fast for the user | 5 of 5 |
| Low cost | 4 of 5 |

> **Related tracks:** [Consistency models](#sd-consistency) · [Replication and conflicts](#sd-replication-sharding) · [Outbox and inbox](#messaging-outbox) · [Delivery and repeats](#messaging-delivery)

## Words you need

These words help you talk about copies that live apart.

| Word | Simple meaning |
|---|---|
| Offline-first | The app works fully without a network and sends changes later |
| Local-first | Offline-first, and the copy on your device is the main one, not a cache |
| Replica | A copy of data that can be read, and often changed |
| Partial replica | A copy that holds only the part you need |
| Sync engine | The code that sends and receives changes until copies match |
| Outbox | A list of changes that wait on the device until they're delivered |
| Idempotent | Doing it twice has the same result as doing it once |
| Conflict | Two copies changed the same thing, and neither knew about the other |
| Last write wins (LWW) | The newer value replaces the older one, and the older one is gone |
| CRDT | Conflict-free replicated data type: a data shape that merges the same way in any order |
| Tombstone | A mark that says "this was deleted" |
| Peer-to-peer | Devices exchange data directly, without a server |

## 1 · The client at the door

**Monday, 15:40. A forest camp above Uttarkashi, 2,300 metres high.**

The road ended two hours ago. Rohan carries the jar in his backpack, and it rattles at each step. Everybody wears two pairs of socks.

*Van Rakshak* means forest guard. The camp has a stove, twelve beds and a notice board. On the board hangs a photo of a langur, a large grey monkey with a black face. Under it, somebody has written: *THE INSPECTOR. He checks every bag. Wanted for phone 17.*

"He took it on day three, at 12:20," says John, the field head. He has a white moustache and very straight shoulders. "He looked at the screen for a long time. Then he climbed that tree. We sang to him. It didn't help."

He pours tea for everyone and explains the work.

Every five years, the forest is counted. Guards walk in pairs to a **plot**, a marked square with about 60 trees. Each tree has a small metal tag with a number. For each one, they write down the species, the girth (the distance around the trunk) and the health.

"For fifty years we did it on paper," he says. "This year we have an app. It's quick, and it has nice colours. But listen."

He calls two guards. They worked in the same plot on the first Tuesday, side by side. "I took trees 1 to 30," says the older one. "He took 31 to 60. In the evening, on the ridge, we both had a green tick."

"And the next morning?" asks Nisha.

"Thirty trees," says the older one. "His."

They both look embarrassed, as if they'd lost the trees in the forest.

These are the numbers of the count.

| Metric | Value |
|---|---|
| Guards and pairs | 4,200 guards = 2,100 pairs |
| Work of one pair on one day | 4 plots = 240 trees, 120 for each guard |
| Trees on a full day | 2,100 × 240 = **504,000** |
| Season | 60 days, before the rain |
| Plots without any signal | 7 of 10 |
| Pairs in the first week that used two phones in one plot | 214 |
| Trees missing after the first week | **25,680** |
| Error messages in the first week | 0 |

"214 pairs times 120 trees is 25,680," says Manoj. "So for each of these pairs, one person's whole day is gone."

"Since day six, each pair uses only one phone," says John. "Nothing is lost now. But they do 150 trees a day, not 240. The rain won't wait."

Rohan has been in love with something new since this morning. "CRDTs!" he says. "Data that merges itself. We put everything in CRDTs, and it's solved."

"What happens if one guard writes *spruce* and the other writes *deodar* for the same tree?" asks Sunita.

He opens his mouth, and closes it again.

Shweta asks for four promises that can be tested in the camp.

| When... | the system must... | measured by... |
|---|---|---|
| a guard saves a tree without a signal | keep it on the phone at once | under 0.1 seconds, and safe if the battery dies |
| two phones work in the same plot all day | keep the work of both | 0 lost trees, in any order of sending |
| a phone comes back after three months | join in without damage | 0 deleted trees come back |
| a phone is lost | protect the data | no reading without the PIN; blocked at the next contact |

**Your guess.** Two guards count 60 trees, and 30 disappear. The server says that all is well. What's the cause?

- **A.** The clocks of the phones are wrong, so the server takes old data for new data.
- **B.** The weak signal on the ridge cuts the uploads in the middle, and half is lost.
- **C.** The app sends the whole plot as one piece, and the later one replaces the earlier.

## 2 · The shape, drawn slowly

Most apps are windows. You look through the phone at data that lives far away. If the line is cut, the window goes dark.

In a local-first app, the phone is a small house with its own store room. You work inside. A messenger carries news in and out when the road is open.

```mermaid
flowchart TD
  subgraph a["Phone of guard one"]
    s1["Screen"] --> d1["Own database"]
    d1 --> o1["Outbox"]
  end
  subgraph b["Phone of guard two"]
    s2["Screen"] --> d2["Own database"]
    d2 --> o2["Outbox"]
  end
  subgraph c["Server"]
    sync["Sync door"] --> rules["Merge rules"]
    rules --> log["Numbered list of changes"]
  end
  o1 -. "when there is a signal" .-> sync
  o2 -. "when there is a signal" .-> sync
  log -. "news since your last visit" .-> d1
  log -. "news since your last visit" .-> d2
```

Each part has one job.

- **The own database** answers the screen. Nothing on the screen ever waits for a network.
- **The outbox** keeps each change until the server says "I have it".
- **The sync door** takes changes, also twice, and never does them twice.
- **The merge rules** decide what happens when two people changed the same thing.
- **The numbered list** lets a phone say: "I've seen everything up to 48,211. What's new?"

### One request, step by step

This is one tree on one day. The signal comes back only in the evening.

```mermaid
sequenceDiagram
  participant G as Guard
  participant P as Phone one
  participant S as Server
  participant Q as Phone two
  G->>P: Tree 31, deodar, 142 cm
  P->>P: Save tree and outbox entry together
  P-->>G: Saved on this phone
  Note over P,S: Eight hours without a signal
  P->>S: 120 changes, each with its own number
  S->>S: Merge, then add to the list
  S--xP: The answer gets lost
  P->>S: The same 120 changes again
  S-->>P: I have them all
  Q->>S: What is new since 48211
  S-->>Q: 120 changes from phone one
  Q->>Q: Merge into the own database
```

- The first tick comes at once. It means "saved here", and nothing more.
- The answer may get lost, so the phone sends again. Each change has a number that was made on the phone. The server sees the same number and doesn't add it twice.
- Phone two receives changes, not a whole plot. So it has something to merge.

### Its rules

These rules make it local-first.

1. **All reading and writing happens on the device.** The network is never in the way of a touch.
2. **Send small changes, not whole documents.** Two small changes rarely touch each other. Two documents always do.
3. **IDs are made on the device.** Waiting for a number from the server means waiting for a signal.
4. **Every field has a conflict rule,** and somebody from the business chose it.
5. **Nothing disappears silently.** A change is applied, merged or shown to a person.

### Its family

The steps go from "always connected" to "no server at all". More independence means more work with copies.

| Relative | Where the real data lives | Good at | The price |
|---|---|---|---|
| Online only | Server | One truth, simple rules | No signal, no work |
| Read cache | Server; the device keeps old answers | Looking things up on the way | You can't change anything offline |
| Offline-first | Server decides; device queues changes | Field work, forms, deliveries | An outbox and conflict rules |
| Local-first | The device; the server helps | Daily tools, teams in weak networks | Every device is a small database to look after |
| Peer-to-peer | All devices together | A camp, a ship, a festival field | Finding each other, and no central backup |

The name *local-first* comes from a 2019 essay by the research lab Ink & Switch. It lists seven ideals: fast, on several devices, offline, together with others, long-living, private, and under the user's control.

There are also three ways to bring copies together.

| Way | How it works | Choose it when |
|---|---|---|
| Last write wins | The newest value stays | Only one person changes it, or an old value has no worth |
| Rules for each field | Your code decides: keep both, take the worse, ask | The business has an opinion, which is usual |
| CRDT | The data shape itself merges, in any order | Several people edit one text, list or drawing |

A **CRDT** promises that all copies end up *equal*. It doesn't promise that the result is what you *want*. If two people set the same field at the same time, the Automerge library picks one value by a fixed rule. It keeps the other one as a visible conflict. A person or a rule must still look at it.

## 3 · The day it went wrong

The app was built in a city, by people whose phones always have a signal.

### Why it looked right

The first version worked only online. The team chose simple things that nearly every app uses.

- One plot is one document. The screen loads it, shows it and saves it back.
- The server is the truth. Phones only show it.
- When the guards asked for offline work, the team added a "draft". The phone keeps the opened plot and sends it when the signal returns.
- For the rare case that two people change one plot, there was a well-known rule: the last write wins.

"Rare" was a good guess for an office. The team didn't know about pairs. On paper, guards had always split a plot in two halves, because it's faster and you can talk.

### What happened

Here's the first Tuesday, for one pair and one plot.

| Time | Phone 16 (older guard) | Phone 18 (younger guard) | On the server |
|---|---|---|---|
| 07:10, camp | Opens plot 4412 | Opens plot 4412 | Version 7, no trees yet |
| 08:00 to 15:30 | Counts trees 1 to 30 | Counts trees 31 to 60 | Hears nothing |
| 17:42, ridge | Sends the plot. Green tick | | Version 8, **30 trees** |
| 17:44, ridge | | Sends the plot. Green tick | Version 9, **30 other trees** |
| 17:50 | Loads the news. Trees 1 to 30 vanish | Sees its own 30 trees | Says that all is well |

So whoever reaches the ridge first loses.

"The slower walker wins," says Suresh. "In my whole life, I've never seen that rule."

### The war room

The camp has no internet, only one stone outside with a weak signal. But it has the forest radio, so this war room says "over" a lot.

```plaintext
forest radio, channel 4                              Monday, 18:05

john           field office, do you hear the camp? over
field-office   loud and clear. how are the socks? over
john           warm. question. where are my trees? over
field-office   the server shows no error since day one. over
suresh         no error is not the same as no loss. over
rohan          maybe the clocks. some phones are three hours wrong. over
field-office   yes! 380 phones have a wrong clock. over
nisha          does the server look at the phone's clock at all? over
field-office   ...I'd have to ask. over
manoj          each day with one phone costs 90 trees for each pair. over
shweta         what does the server do with the first plot, when the second comes? over
field-office   it replaces it. like always. over
sunita         do you keep what arrived, before it's replaced? over
field-office   the raw messages, yes. for 14 days. then a night job deletes them. over
sunita         today is day 15. please stop that night job. now. over
field-office   stopped. day one is already gone. sorry. over
john           don't be sorry. be quick. over
```

### You decide

It's 18:20 on day 15. Tomorrow at seven, 2,100 pairs walk into the forest again. What do you do first?

- **A.** From today, keep every upload, and let the server join the plots tree by tree.
- **B.** Stay with one phone for each pair until a completely new app is ready.
- **C.** Allow counting only where there's a signal, so the server always has the newest plot.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. The phones can stay as they are, and that matters, because you can't update 4,200 phones in a valley tonight. Each tree has a tag number. So the server can put 1 to 30 and 31 to 60 next to each other. Both guards can work again tomorrow.

**B.** It loses no trees, so it feels safe. But each pair does 150 trees a day and not 240. The new app needs about ten weeks, and the season has 60 days.

**C.** It sounds clean. But 7 of 10 plots have no signal. You'd count the forest next to the road and guess the rest.

</details>

## 4 · Finding the cause

The server joins plots from Tuesday on. Now the team looks for proof, because "it replaces it" is only a sentence on the radio.

### Step 1 · Follow one plot through the log

Nisha asks for everything that the server heard about plot 4412.

```plaintext
17:42:09  PUT /plots/4412  device=p16  opened_version=7  trees=30  -> 200, version 8
17:44:51  PUT /plots/4412  device=p18  opened_version=7  trees=30  -> 200, version 9
17:50:13  GET /plots/4412  device=p16                              -> 200, trees=30
```

- Both phones say honestly: "I started from version 7."
- When phone 18 arrives, the server is at version 8. So phone 18 has never seen the work of phone 16.
- The server had this information in its hand. It didn't look at it. A server that compares versions can refuse the second upload (**optimistic concurrency**).

### Step 2 · Count how often it happened

One plot could be bad luck. So she asks for all plots where two different phones started from the same version.

```sql
SELECT COUNT(*) AS overwritten_plots
FROM (
  SELECT plot_id, opened_version
  FROM   upload_log
  WHERE  received_at >= '2027-03-02'            -- day 2, the oldest day we still have
  GROUP  BY plot_id, opened_version
  HAVING COUNT(DISTINCT device_id) > 1
) AS x;
```

The answer is **684** plots. That's 171 pairs with four plots each. The other 43 pairs lost their work on day one, and that log is gone.

| Group | Pairs | Trees lost | What can be done |
|---|---|---|---|
| Days 2 to 5, raw messages still there | 171 | 20,520 | Read them again and join them |
| Day 1, messages deleted | 43 | 5,160 | Count again |
| **All** | **214** | **25,680** | |

### Step 3 · Play it again with potatoes

"I don't believe a table," says John. "Show me."

So Suresh puts 60 potatoes on the kitchen table and gives each one a number. Two guards take two phones and switch the network off. One counts potatoes 1 to 30, the other 31 to 60. Then they walk outside, one after the other, to the one stone that has a signal.

They come back and open the plot. Thirty potatoes.

They do it again, and the other guard goes first. Again thirty, but the other thirty.

John looks at the potatoes for a while. "So it isn't the forest," he says. "And it isn't us."

The two guards sit up a little straighter. The cook asks if he can have his potatoes back.

### Red herring: "The phones have wrong clocks"

380 phones, or 9 in 100, show the wrong time, and some are three hours off. The rule says that the *last* write wins. If a clock is wrong, "last" is wrong too.

But the log shows how this server decides: by the order of arrival. It never reads the phone's clock. Among the 171 pairs, only 14 have a phone with a wrong clock.

Now give everybody a perfect clock. Then the server knows exactly which guard was later, and it throws away the work of the other one. **Ruled out.** A better clock only changes who loses.

### Red herring: "The signal on the ridge cuts the uploads"

On the ridge, 3 in 100 uploads do break in the middle. A half-sent plot would explain half a plot of trees.

So Manoj takes the 684 plots. They have 1,368 uploads, two for each plot. Each message carries its length and a checksum, which is a short number made from the content. All 1,368 are complete.

**Ruled out.** Every tree reached the server. Some of them lived there for two minutes.

### The root cause

**The app treats the phone as a window on the server, and it saves the whole plot as one piece. So the last phone to arrive throws the other one's work away.**

Four decisions made it possible, and none of them is silly in an office:

1. **The piece was too big.** Two people worked on different trees. But for the app, both changed the same thing: plot 4412.
2. **The conflict was invisible.** Both phones said "I started from version 7", and nobody compared the numbers.
3. **"Last write wins" sounded like a technical detail.** It was a business rule: "forget one guard's day". No one had asked John.
4. **The tick promised too much.** It meant "sent". The guards read it as "safe".

The work arrived, and then it was replaced, politely, with a green tick.

## 5 · The better shape

Phase A saves the season with the old app. Phase B gives the phone its own house.

### Phase A · Stop the pain

This runs from Monday evening to the end of the week.

| Action | Side effect |
|---|---|
| Keep all raw uploads until the season ends | The storage grows, and this copy needs protection too |
| Join plots on the server by tree number. Never replace a tree that the sender hasn't seen | If both changed the same tree, it goes to a list for a person: 60 trees in the first week |
| Read the messages of days 2 to 5 again: 20,520 trees are back | The totals in last week's report change. John must explain it to his minister |
| Count 5,160 trees again | 43 pairs, one more morning each |
| Both guards may use their phones again | They don't trust the app. For two weeks, they also write on paper |

"Let them," says Shweta. "Paper is a good test. If the paper and the phone agree for two weeks, they'll stop by themselves."

### Phase B · Change the shape

This takes ten weeks. The new app arrives before the second forest. It lies in a dry valley, where the count goes on until autumn.

**1. The phone gets its own database.**

It's SQLite, a small database that lives in one file on the phone. The screen reads and writes only there. Each tree is its own record. The phone makes its ID from the plot and the tag number. So two guards who measure the same tree get the same ID, and their work can be merged.

**2. Save the change and the outbox entry together.**

If the battery dies between the two, one of them would be missing. So they go into one transaction: both or none.

```python
import json, sqlite3, uuid

db = sqlite3.connect("van.db")
db.executescript("""
CREATE TABLE IF NOT EXISTS tree   (id TEXT PRIMARY KEY, body TEXT);
CREATE TABLE IF NOT EXISTS outbox (op_id TEXT PRIMARY KEY, body TEXT, sent INTEGER DEFAULT 0);
""")

def save_tree(plot: str, tag: int, data: dict, guard: str) -> str:
    """data = species, girth_cm, health and the reason if the tree is sick."""
    tree_id, op_id = f"{plot}/{tag}", str(uuid.uuid4())   # same tree, same ID on every phone
    op = {"op_id": op_id, "schema": 3, "kind": "tree.measured", "tree": tree_id, "by": guard,
          "data": data}
    with db:                                          # both rows, or none
        db.execute("INSERT OR REPLACE INTO tree VALUES (?, ?)", (tree_id, json.dumps(data)))
        db.execute("INSERT INTO outbox (op_id, body) VALUES (?, ?)", (op_id, json.dumps(op)))
    return tree_id

def push(send) -> int:
    rows = db.execute(
        "SELECT op_id, body FROM outbox WHERE sent = 0 ORDER BY rowid LIMIT 200").fetchall()
    if not rows:
        return 0
    accepted = send([json.loads(body) for _, body in rows])    # the server answers with op_ids
    with db:
        db.executemany("UPDATE outbox SET sent = 1 WHERE op_id = ?", [(i,) for i in accepted])
    return len(accepted)
```

- This short version replaces the phone's own row. The real app merges here, with the rules from part 3.
- `push` marks only what the server has accepted. Everything else stays and goes out next time.
- If the server refuses a change again and again, a person must see it. Otherwise, it blocks the line for the others.
- The server keeps each `op_id`. If one comes twice, it answers "I have it" and does nothing.

**3. A rule for each field, chosen by the forest.**

Nisha brings one question for each field, and John answers. No developer decides alone.

| Field | If two guards differ | Why |
|---|---|---|
| Girth | Keep both measurements | Two numbers are better than one |
| Notes | Keep both | Nobody's words disappear |
| Health | The worse one stays | A false alarm costs a walk; a missed sick tree costs a hillside |
| Species | Ask a senior guard | A tree can't be half spruce |
| Deleted | The delete stays, and a person sees newer work on that tree | See part 4 |
| Number of trees in a plot | Never stored, always counted | A stored total is a copy that can be wrong |

This function takes two states of the same tree and returns one.

```python
WORSE = ["good", "sick", "dead"]                       # later in the list wins

def merge(a: dict, b: dict) -> dict:
    """Two states of one tree in, one state out. The order never matters."""
    return {
        "girths": sorted(set(a["girths"]) | set(b["girths"])),       # keep every measurement
        "notes": sorted(set(a["notes"]) | set(b["notes"])),          # keep every note
        "health": max(a["health"], b["health"], key=WORSE.index),    # the worse one stays
        "species": sorted(set(a["species"]) | set(b["species"])),    # two names? ask a person
        "deleted": a["deleted"] or b["deleted"],                     # the tombstone wins
    }
```

- Any order gives the same result, and so does a repeat. So this small function is already a simple CRDT.
- "The worse one stays" is right within one count. A tree that gets well is a new observation next season, not a merge.
- The senior guard's answer is also saved as a new observation. Otherwise, an old phone would bring the wrong species back.

> **Wait, why this?** Why not take a ready CRDT library for everything, as Rohan wanted?
> For this data, the hard part isn't merging. It's knowing what the forest wants. A library would pick one species by its own rule, and it may keep a long history of changes on a small phone.
> Plain records with clear rules are easier to read, to query and to explain.
> **A CRDT library is the better choice** when people write one text or draw one plan together. Automerge and Yjs are made for that.

**4. Leave a tombstone.**

A guard deletes a tree that got a wrong number. If the record simply vanishes, a phone that was away still has it. At its next visit, it brings the tree back from the dead.

So a delete is a change like all others: `deleted: true`. These marks stay for 180 days, which is three seasons long. What if a phone was away even longer? It may send its outbox, but then it must load a fresh copy.

Large databases know the problem too. In Cassandra, a machine that was away longer than the tombstones live can bring deleted data back.

**5. A phone carries only its own part.**

All forest data together is 31 GB. A guard needs one **beat**, the area that he walks: 14 MB. The server sends only that. A lost phone also holds less.

**6. Old apps stay welcome.**

Some phones see a network once in two weeks. So each change carries the number of its data shape, and the server lifts old ones up.

```python
def upcast(op: dict) -> dict:
    """The server lifts old changes, one version at a time."""
    if op["schema"] == 1:                       # version 1 had the girth in inches
        cm = round(op["data"]["girth_in"] * 2.54)
        op = {**op, "schema": 2, "data": {**op["data"], "girth_cm": cm}}
    if op["schema"] == 2:                       # version 2 had no reason for a sick tree
        op = {**op, "schema": 3, "data": {**op["data"], "reason": "not recorded"}}
    return op
```

**7. Plan for the monkey.**

A lost phone is a normal event. In 4,200 phones, about three get lost each week.

- The database on the phone is encrypted. The key sits in the phone's secure storage and needs the guard's PIN.
- The office blocks a lost phone. But a block can reach it only when it comes online, so the phone must be harmless until then.
- The exact places of rare trees stay off all phones except those of their beat. Thieves would like that list.
- The server checks each change: does this guard work in this beat?

When a phone knocks, the server first decides how to talk to it.

```python
from datetime import datetime, timedelta

KEEP_TOMBSTONES = timedelta(days=180)
OLDEST_SHAPE_WE_READ = 1

def how_to_sync(last_pull: datetime, now: datetime, blocked: bool, schema: int) -> str:
    if blocked:
        return "quarantine"          # keep its outbox for a person, send nothing back
    if schema < OLDEST_SHAPE_WE_READ:
        return "update_app_first"    # we can't read it, so the outbox stays on the phone
    if now - last_pull > KEEP_TOMBSTONES:
        return "push_then_reload"    # it may not know about old deletes
    return "normal"
```

**8. Show the truth on the screen.**

Now each tree has a clear state, and the guard can see it.

```mermaid
stateDiagram-v2
  [*] --> OnPhone: guard saves
  OnPhone --> Sending: signal is back
  Sending --> OnPhone: signal is lost
  Sending --> AtOffice: server has it
  AtOffice --> NeedsPerson: two species
  NeedsPerson --> AtOffice: senior guard decides
  AtOffice --> [*]
```

One tick means "safe on this phone". Two ticks mean "at the office". At the camp, the app says: "38 trees are only on this phone. Don't drop it."

### The design after

This drawing shows the whole path. In a camp, two phones can also exchange their news directly.

```mermaid
flowchart TD
  p1["Phone one<br/>own beat, 14 MB"]
  p2["Phone two<br/>own beat, 14 MB"]
  camp["Camp Wi-Fi<br/>phones swap changes"]
  door["Sync door<br/>who are you, which version"]
  quar["Quarantine<br/>blocked phones"]
  merge["Merge rules<br/>one for each field"]
  list["Numbered list of changes<br/>with tombstones"]
  person["Senior guard<br/>decides hard cases"]
  report["Reports<br/>counted, not stored"]
  p1 <-.-> camp
  p2 <-.-> camp
  p1 -.-> door
  p2 -.-> door
  door --> merge --> list --> report
  door --> quar --> person
  merge --> person --> merge
```

- The camp exchange is **peer-to-peer**. If one phone falls into the river on the way home, the other one has a copy.
- It needs no new merge rules, because changes can arrive in any order.
- But it needs proof. Phones swap only with phones that carry a certificate from the office, and the list of blocked phones travels with the news.

### Did it work?

In the first full week of the second forest, the team measures all 2,100 pairs, with two phones in each plot.

| Measure | Before | After |
|---|---|---|
| Lost trees in a week | 25,680 | **0** |
| Trees of one pair on one day | 150 with one phone | 240 |
| Time to save a tree on weak signal | 9 seconds | 0.04 seconds |
| Changes that met in the same field | unknown | 4,200 of 2,520,000 records |
| of these: solved by a rule | | 3,990 |
| of these: solved by a person | | 210 |
| Data on one phone | one opened plot | one beat, 14 MB |

And here's what got worse.

- **Twice the work.** The team needed about double the time of a normal app, mostly for testing.
- **The office is always a bit behind.** At 08:00, it has 96% of yesterday's trees. The report now says so in its first line.
- **Three versions live together.** Each change in the data shape must also work for the two versions before it.
- **Two ticks need words.** John explains them in each camp, with potatoes.

## 6 · Same shape, five other places

Local-first is for more than forests. But it asks one hard question, and in the fifth place, the answer is no.

### Scenario 1 · Science: forty days at sea

A research ship takes water samples for 40 days. Thirty scientists write 9,000 records and 300 GB of pictures. The satellite line is thin, expensive and often gone.

The shape fits in two layers. Each laptop has its own copy, and the ship has a small server where they meet.

What you change: not everything travels. Records and small tables go over the satellite each night. Pictures wait for the harbour. So each item has a priority, and a sample record says "my picture comes later".

What to watch: IDs. Somebody will stick the same printed label on two bottles. So the database needs its own ID next to the label.

### Scenario 2 · Start-up: the notebook for two devices

Four people build a notebook app. A user writes on a laptop in the train and on a phone in the queue. In a shared shopping list, two people edit at once. Every key must feel instant.

Local-first is the main reason to buy this product. If the company closes, the notes are still there.

What you change: use a CRDT library for the text, because two people write in one paragraph. Let the server only store and pass on changes. Then you can also encrypt them, so that the start-up itself can't read them.

What to watch: size. The history of a long note grows, so test with a note that's two years old. And taking back somebody's access doesn't delete the copy that they already have.

### Scenario 3 · Game: the puzzle on two sofas

A puzzle game has three million players. Many play on a phone in the bus and on a tablet at home. They get angry if level 212 is gone.

Progress fits local-first very well. The rule is simple: the highest level and the most stars win. The merge is one line, and the order never matters.

What you change: coins that cost real money must not merge like stars. If both devices spend the same 100 coins offline, someone gets a present. So the shop needs the server, while the game doesn't.

What to watch: cheating. A player can change the file on his own phone. For a public list of best players, let the server check if the result is possible.

### Scenario 4 · Events: the festival field

A music festival has a crew of 180 people, 60 tents and 900 tasks: cables, lamps, water. When 40,000 visitors arrive, the mobile network breaks down.

A few small boxes make a local Wi-Fi on the field, and one of them works as the meeting point.

What you change: tasks are small records with clear rules. "Done" wins over "open", and all comments stay. A task has one owner at a time. If two people take it, both see it and talk.

What to watch: battery. The app must not search for other devices all day. Load all data the evening before, and test on the empty field without internet. And print the emergency plan. Paper is also local-first.

### Scenario 5 · Theatre: seat F12

A travelling theatre has 30 ticket sellers in small towns with a weak signal. A developer has just read this chapter. He gives each seller their own copy of all 500 seats. They sell offline, and the phones sync in the evening.

It looks right: weak network, field work, many devices. **But it's the wrong shape for this part.** On Saturday, two families hold a ticket for seat F12. No merge rule can put both of them there. "Last write wins" would send one child home.

**The better choice:** when only one can have it, one place must decide. Ask the server for each sale. If the signal is too weak for that, split the stock. Each seller gets 15 own seats for the day, and 50 stay in a central pool. Inside his 15, a seller can work offline safely.

What to watch: the last seats sit in the wrong pocket, so call unsold ones back an hour before the show.

## 7 · A new page in the Atlas

**Eleven weeks later. Tuesday, 07:30. The same camp.**

The count here is finished, and the new app leaves for the next forest today. A goatherd comes up the path with something in a cloth. "This lay under a deodar," he says. "I think it's yours."

It's phone 17. The screen has a crack and four small fingerprints. Someone has bitten into the corner, thought about it, and stopped.

John puts it on a charger. Everybody stands around the table. Since last week, the camp Wi-Fi has a small satellite line to the office. After ten minutes, the phone wakes up, finds the Wi-Fi and begins to speak.

The server's answer appears on Nisha's laptop.

```plaintext
device p17      last seen 90 days ago      status: blocked
sync mode       quarantine
in its outbox   62 trees from day 3, schema 1 -> lifted to 3
also brings     19 trees that were deleted in week 2   -> tombstones hold, 0 come back
sent to phone   nothing
```

A senior guard goes through the 62 trees. They were counted again in March, and the tags match. In 60 of them, the girth is the same to the centimetre.

"So the Inspector did honest work," says John. He takes the pen and changes the poster. Under *Wanted*, he now writes: *Thank you for your cooperation.*

Rohan is warm, happy and full of tea. "Every app should work offline," he says.

"Every app?" asks Sunita. He hears it himself, and he laughs.

"It depends on **whether both people can be right**," he says. "Two notes about one tree can both stay, so the phones may work alone. But for one seat in a theatre, one place must decide."

Suresh has already opened the jar. He looks nearly sorry when he closes it.

In the evening, by the stove, they write the page for the Atlas.

> **Local-first.** For work without a safe network, and for tools that must answer at once. Send small changes. Give each field a rule, and let the business choose it. *It costs:* double the work, and copies that you can't call back. *Remember:* a tick is a promise. Say exactly what is safe, and where.

The cook brings the last round of tea. Manoj takes a sip and stops. White flakes swim in his cup.

"The milk is sour," says the cook. "All of it. The whole village got sour milk yesterday. The cooler at the milk centre stood still for six hours."

"Was the power gone?" asks Suresh.

"No," says the cook. "The power was fine. The *internet* was gone."

Suresh puts down his cup very slowly. "Why," he asks, "does a cooler need the internet?"

**→ Next: [Chapter 15 · The milk that phoned home](#atl-c15)**

## When to choose it, and when not

Ask these questions for each kind of data. One app can use two shapes.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Network where people work | Missing or weak for hours | Always there: a [server-rendered page](#atl-c13) or a normal app |
| Two people change the same thing | Both changes can stay, or a rule is clear | Only one can win: ask one server, or split the stock |
| Need for speed | Every touch must answer at once | A second is fine: a simple form app |
| Who owns the data | One person or a small group | Everybody needs the newest total at once |
| Size of the part that one user needs | Fits on the device | Too big: ask the server |
| Life of the devices | Yours, or updated in weeks | You can't reach old versions at all: keep the logic on the server |
| Danger if a device is stolen | Small, or limited to one part | Very high: keep the data off the device |

For a simple form on a good network, local-first is too much.

These signs show that you've outgrown it.

- More and more fields get the rule "ask the server first".
- People spend real time each day on the list of conflicts.
- Each device needs nearly all data of the company.

**The next step:** keep notes, drafts and measurements on the device. Move the shared decisions, such as stock and money, to one server or to one [actor](#atl-c09) for each item.

## Use it in your own project

Start with paper and two phones, before you choose a library.

- [ ] Stand where your users work, and look at the signal.
- [ ] Play the potato test: two devices offline, the same record, both orders of sending.
- [ ] List all fields. Ask the business for each one: "What if two people differ?"
- [ ] Choose the smallest piece that you can send. It's rarely the whole document.
- [ ] Make IDs on the device. Save the change and the outbox entry in one transaction.
- [ ] Decide how long tombstones live, and what happens with a phone that was away longer.
- [ ] Put a schema number into every change from day one.
- [ ] Write the plan for a lost device, and test it with a real one.

This decision record is ready to copy.

```markdown
# ADR 014: The phone holds the working copy of a beat

## Status
Accepted. Owner: field head. Technical owner: app team.

## Context
7 of 10 plots have no signal. Two guards share a plot. Whole-plot
uploads with "last write wins" lost 25,680 trees in one week.

## Decision
- Each phone has its own database with one beat of data.
- We send small changes through an outbox. Repeats are harmless.
- Each field has a merge rule, chosen by the field head.
- Deletes are tombstones and live for 180 days.

## Consequences
- Good: guards can work all day without a signal, and no work is replaced.
- Bad: about double the work to build and test. Reports are some hours behind.
- The server must read the last three data shapes.

## When we look again
When more than 1 in 100 changes needs a person, or all plots have a signal.
```

The automatic check guards the most important promise: any order gives the same tree. It uses the `merge` function from Phase B.

```python
from itertools import permutations

def tree(girths=(), notes=(), health="good", species=("deodar",), deleted=False):
    return dict(girths=list(girths), notes=list(notes), health=health,
                species=list(species), deleted=deleted)

def test_any_order_gives_the_same_tree():
    copies = [tree([("p16", 142)]), tree([("p18", 151)], ["hollow"], "sick"),
              tree(species=["spruce"]), tree(deleted=True)]
    results = []
    for order in permutations(copies):
        state = order[0]
        for other in order[1:]:
            state = merge(merge(state, other), other)     # twice: a repeat changes nothing
        results.append(state)
    assert all(r == results[0] for r in results)
```

If somebody adds a "newest wins" shortcut next year, this test fails before the guards notice it. These tools can help. Check the current docs, because this field moves fast.

| Need | On Azure | Open source | The plain option |
|---|---|---|---|
| Database on the device | (runs on the phone) | SQLite, IndexedDB in a browser | One file for each record |
| Ready sync | A small API on App Service or Container Apps | CouchDB with PouchDB | The outbox in this chapter |
| Merging text and drawings | The same libraries | Automerge, Yjs | One writer at a time |
| List of changes | Azure SQL, Cosmos DB change feed | PostgreSQL | A table with a rising number |
| Protection on the phone | Intune for company phones | SQLCipher | Phone encryption and a PIN |

> **Why Azure SQL for the list of changes, and not Cosmos DB?** A tree and its line in the list of changes must be saved together. Azure SQL does it in one transaction, and the forest office gets its reports with joins. In Cosmos DB, that works only inside one partition key value. 4,200 guards are also no crowd for one database. **I'd change when** each guard only ever reads one plot. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

One warning for web apps. A browser may delete stored data when space gets low, and background sync doesn't work in every browser. For a full day of field work, a native app is the safer house.

## What the story left out: peer-to-peer over the internet

The story stops with two phones that swap changes on the same camp Wi-Fi. There, finding each other is easy. **Peer-to-peer** over the internet is harder. It means that two devices send data to each other, without your server in the middle of the data.

The trouble is that most devices sit behind a router that hides their address. So other devices can't simply call them.

Think of two people in two large office buildings. Each can phone out, but nobody outside knows their desk number.

WebRTC, the standard way to do this in browsers and apps, uses helpers:

| Helper | Its job |
|---|---|
| **Signalling server** | Your own server. It passes the first messages, so the two can agree to connect |
| **STUN server** | Tells a device which address the outside world sees |
| **TURN server** | A relay. It passes the data on when no direct path works |

A method called **ICE** tries the possible paths and picks one that works. This drawing shows the order.

```mermaid
sequenceDiagram
  participant A as Phone one
  participant S as Signalling server
  participant B as Phone two
  A->>S: I want to reach phone two
  S->>B: Phone one is calling
  B->>S: Here are my possible addresses
  S->>A: Addresses of phone two
  A->>B: Try the direct path
  Note over A,B: If it fails, the data goes through a TURN relay
```

So "no server" is rarely true. You still run signalling, and you pay for relay traffic when the direct path fails. Test on real mobile networks, because an office test says little.

For illustration, suppose Van Rakshak wants a live video talk between a guard and a senior guard about a sick tree. Peer-to-peer fits: two people, large data, and nothing that the office must change. The tree record still goes through the sync door, where rules and permissions are checked.

Use peer-to-peer for calls, live sharing between a few people, and places where devices are near each other. Don't use it when the server must check every change, or keep a full record. It's also a poor fit when the other device is often off. For large group calls, products usually send the streams through a media server.

The common mistake is to think that no server in the middle means safe. WebRTC encrypts the connection. But you must still check **who** is on the other side, in signalling. And the other device can learn your network address, unless you force all traffic through the relay.

## What the story left out: new records and honest ticks offline

The story is about two guards who change one plot. Two other questions come up in every offline app. Who names a new record? And when may the phone say "sent"?

**Let the phone make the id.** Suppose a guard records a new tree with three photos, far from any signal. The server can't hand out a number. So the phone creates a **UUID**, a long random value that two phones will practically never share. The photos point to it at once. Later the server keeps the same id. If the answer gets lost and the phone sends the tree again, the server sees the id and stores it only once. If people need a short number, the server can add one later, as a second field. Send large photos on their own, and let the record say how many to expect. An id from a phone is not a permission, so the server still checks who sent it.

**Confirm each item, not the whole call.** A green tick often means only "my list is empty". That is not the same as "the office has it". The phone may remove an item when it sends it, before any answer. Or it sends ten items, the server saves nine, and still answers "success". So the server replies with the ids it really saved, and why it refused the others. Only confirmed ids leave the phone's outbox. Save a record and its outbox line in one local transaction, so a closed app can't keep one without the other.

This table shows one reply to a batch, for illustration.

| Item | Server says | Phone does |
|---|---|---|
| Tree A | saved | removes it from the outbox |
| Tree B | saved before | removes it from the outbox |
| Tree C | refused: unknown plot | keeps it, and shows the reason |

To test it, cut the connection after the server saves and before the reply arrives. Then compare counts from both sides for each phone.

## In plain English

Two sisters plan a wedding dinner, and each has a notebook.

In the first family, there's only one true notebook, and it lies at the grandmother's house. The sisters copy it in the morning and write all day. In the evening, each one puts her copy on the table, and Grandmother keeps the last one that arrives. The sister who walked faster has worked for nothing.

In the second family, each sister writes small notes: "Aunt comes with two children." "No nuts for the neighbour." In the evening, they put all notes on one table. For two of them, they have to talk: is the cake red or white?

Nobody loses a note.

**Where this example does not fit.** Two sisters remember what they threw away. Phones don't, so a delete must leave its own note. And at a wedding, two people meet each evening. A phone can be away for three months and come back full of old news.

## How to use this in an interview

These points show that you know the hard parts, not only the nice ones.

- "First I'd ask which data can have two right answers. That part can work offline."
- "I send small changes with an ID from the device, so a repeat does no harm."
- "Last write wins is a business rule. I'd never choose it silently."
- "A CRDT makes copies equal. It doesn't make them right."

The same topic, weak and strong:

| Red flag | Strong answer |
|---|---|
| "We'll cache the pages, then it works offline" | "Reading is easy. What happens when two people write?" |
| "The newest timestamp wins" | "Phone clocks are often wrong, and the older work may still matter" |
| "CRDTs solve conflicts" | "They merge. The species of a tree still needs a rule or a person" |

**Follow-up question:** "A phone comes back after a year, with 40 unsent changes. What do you do?"

**Answer:** The server accepts the 40 changes and lifts them to the current shape. Those that touch deleted records go to a person. Then the phone loads a fresh copy, because our tombstones only cover 180 days. If the phone was blocked, all 40 go to quarantine, and nothing goes back.

## Check your understanding

Try each question before you open the answer.

1. Why did the server report no error while trees disappeared?

<details><summary>Answer</summary>

Each upload was complete, and the server replaced the plot exactly as it was told. A lost update isn't an error for a machine. You need a check that compares the version each phone started from.

</details>

2. Would perfect clocks have saved the trees?

<details><summary>Answer</summary>

No. With perfect clocks, the server knows exactly who was later. It still throws away the other guard's work. The piece was too big, and the rule was wrong.

</details>

3. Why are the ID and the outbox entry made on the phone, in one transaction?

<details><summary>Answer</summary>

The phone has no signal, so it can't ask the server for a number. And if the battery dies between two separate steps, you'd have a tree that's never sent, or a message without a tree.

</details>

4. Which shape would you pick, and why? Nurses visit patients at home and write a report. Three of ten villages have no signal.

<details><summary>Answer</summary>

Offline-first, with an outbox. One nurse writes one report, so conflicts are rare. Each phone carries only today's patients, encrypted. For a change by the office during the visit, show both versions to a person.

</details>

5. Which shape would you pick, and why? A bank wants people to transfer money without a signal.

<details><summary>Answer</summary>

Keep the decision on the server. Two phones could spend the same money. The app can prepare a transfer offline and clearly say "not sent yet". The transfer itself happens only when the bank answers.

</details>

6. Which shape would you pick, and why? Office workers book meeting rooms on a good network.

<details><summary>Answer</summary>

A plain online app with one database. Only one team can have the room at ten o'clock.

</details>

7. What does a tombstone do, and why does it have an end date?

<details><summary>Answer</summary>

It tells other copies that a record was deleted, so an old phone can't bring it back. Without an end, the marks would grow forever. After the end date, a phone that was away longer must load a fresh copy.

</details>

8. John chose "the worse one stays" for health. Name one danger of this rule.

<details><summary>Answer</summary>

One wrong touch makes a healthy tree sick, and a normal merge can't make it healthy again. So there must be a way for a person to correct it, as a new observation with a name and a date.

</details>

## Key takeaways

- An app that only shows the server's data stops working when the line does. A local-first app has its own database.
- The size of the piece decides how often people collide. Send small changes, not whole documents.
- "Last write wins" means "forget somebody's work". Let the business choose the rule for each field.
- A CRDT makes copies equal in any order. It doesn't know what's right.
- Deletes need tombstones, changes need a schema number, and lost phones need a plan.
- If only one person can have a thing, let one place decide, or split the stock first.
- Tell people exactly what a tick means.

## What next?

Go on with the story, or go deeper into one part.

- Next chapter: [The milk that phoned home](#atl-c15)
- How much agreement do copies need? [Consistency models](#sd-consistency)
- Several places that all accept writes: [Multi-leader replication](#sd-replication-sharding/h-multi-leader-replication)
- Why messages come twice, and how to live with it: [Idempotency](#messaging-delivery/h-idempotency-making-repeats-harmless)
- Changing a data shape without a big day: [Schema migrations](#db-schema-migrations)
- The map of all shapes: [The Architecture Atlas](#atl-story)

Two questions for your team:

1. Where in our product does the last writer win, and who decided that?
2. What does our green tick really promise?

## Sources

- Ink & Switch, Local-first software (2019): https://www.inkandswitch.com/essay/local-first/
- Smashing Magazine, The architecture of local-first web development (2026): https://smashingmagazine.com/2026/05/architecture-local-first-web-development/
- Android developers, Build an offline-first app: https://developer.android.com/topic/architecture/data-layer/offline-first
- Automerge, Conflicts: https://automerge.org/docs/reference/documents/conflicts/
- Yjs docs: https://docs.yjs.dev/
- CRDT resources: https://crdt.tech/
- CouchDB, Replication and conflict model: https://docs.couchdb.org/en/stable/replication/conflicts.html
- Apache Cassandra, Tombstones: https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/tombstones.html
- MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN, Background Synchronization API: https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API
- OWASP Mobile Application Security Verification Standard: https://mas.owasp.org/MASVS/
- MDN, Signalling and video calling: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling
- RFC 8445, Interactive Connectivity Establishment (ICE): https://www.rfc-editor.org/rfc/rfc8445
- RFC 8656, Traversal Using Relays around NAT (TURN): https://www.rfc-editor.org/rfc/rfc8656
