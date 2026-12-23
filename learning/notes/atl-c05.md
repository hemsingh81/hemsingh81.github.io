---
title: Ganak · Ch 5 · The plug-in that ate the shop
track: The Architecture Atlas
date: 2026-12-23
summary: Three days before Holi, every bill in one state takes 84 seconds longer. In the other states all is well. The last thing in the log is a small picture of a lemon.
guess: B
decide: A
---

Ganak makes billing software for small shops, and lets other people add parts to it. There are 64 such parts now. One of them prints a lemon at the bottom of the bill. This chapter shows how to let strangers build inside your house, without giving them the key to every room.

## Learning objectives

After reading this page, you'll be able to:

- Explain a plug-in architecture, also called microkernel, and name its four parts.
- Write a contract for a plug-in: version, permissions, time limit and a fallback.
- Choose where a plug-in runs: in the core, in its own process, or in a WebAssembly box.
- Design what happens when a plug-in is slow, broken, or lies.
- Say when a plug-in system is too much, and a table or a plain interface is enough.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Ganak's billing core calls each plug-in in turn, on every bill, and waits for the answer. One plug-in checks the tax list of its state on a server. In the week of Holi, that server is switched off. The plug-in waits 84 seconds, so the bill waits too. In 1,140 shops the queues reach the street.

The plug-in isn't the real problem. A stranger's code will always fail one day. **The core had no contract, no time limit and no wall between itself and the plug-ins.**

So the team first switches the plug-in off by remote settings. Then plug-ins move out of the core. They get a budget of milliseconds, a list of permissions, and a fallback answer. Three failures, and a plug-in is switched off by itself.

This card sums up the shape.

| Card | Plug-in (microkernel) |
|---|---|
| What it is | A small core that does the main job, and add-ons that connect at fixed points |
| Best for | Products where many customers need the same core and different extras |
| Avoid it when | One team writes all the parts, or the extras are only data |
| Team it suits | A small core team that likes to write contracts, and many outside makers |
| Where it runs | Desktop apps, browsers, editors, tills; also inside one server product |
| Hard part | A contract that stays stable for years, and plug-ins that fail |
| First sign you've outgrown it | Plug-ins need each other, or most bills run mostly plug-in code |
| Simple to build | 3 of 5 |
| Easy to change | 4 of 5 |
| Easy to test | 3 of 5 |
| Grows with load | 2 of 5 |
| Stays up | 2 of 5 |
| Fast for the user | 3 of 5 |
| Low cost | 5 of 5 |

The marks are Naksha House's own judgement for a normal case. With good walls around the plug-ins, "stays up" can be better than a 2.

> **Related tracks:** [Ports and adapters](#dp-layered-hexagonal-clean/h-pattern-hexagonal-architecture-ports-and-adapters) · [Timeouts and deadlines](#sd-resilience/h-timeouts-and-deadline-propagation) · [Circuit breakers](#services-resilience/h-circuit-breakers-the-fuse-box) · [Threat modelling](#sec-threat-modeling)

## Words you need

These words come back on each page about plug-ins.

| Word | Simple meaning |
|---|---|
| Core, or microkernel | The small part that does the main job and must never stop |
| Plug-in | An extra part that you can add or remove without changing the core |
| Extension point | A fixed place where the core asks plug-ins for something |
| Contract | The written promise between core and plug-in: data, version, limits |
| Manifest | A small file that comes with a plug-in and says who it is and what it needs |
| Registry | The list of all known plug-ins, their versions and their state |
| Host | The program that starts the plug-ins and talks to them for the core |
| Process | A running program with its own memory; one can stop without the other |
| Budget | The time that a plug-in gets to answer |
| Fallback | The answer that the core uses when no good answer comes |
| Permission | A right that must be given, such as "may use the network" |
| Sandbox | A closed box in which code can only do what it's allowed to do |
| WebAssembly | A format for small programs that run in such a box |
| Strike | One failure that is counted; after three, the plug-in is switched off |

## 1 · The client at the door

**Tuesday, 9 March, 11:30. Naksha House, Bhopal.**

It has taken Mrinalini Iyer seven weeks to find a free day. She's the product owner of Ganak, in Pune. A *ganak* is somebody who counts. The software prints bills in 9,000 small shops.

She puts a small computer on the table, and next to it a cloth bag. Out of the bag comes a lemon on a string, with seven green chillies.

Many shops in India hang this at the door against bad luck. "The first customer gave it to us," she says. "It hangs over our server. Nobody dares to take it down."

"Has it worked?" asks Tukaram Shinde.

"So far."

She shows a bill. Milk, soap, rice, tax, total. And at the very bottom, a small drawing of a lemon with seven chillies.

"That's a plug-in?" asks Nachiket Pathak. His eyes are shining. "I read about this on Monday! A small core, and everything else is a plug-in! We could make *everything* a plug-in. Even the total!"

"The nephew of a shopkeeper wrote the lemon," says Mrinalini. "In his school holidays. 2,100 shops use it."

She explains the idea. The core scans, adds up and prints. The rest differs from shop to shop: state rules, printers, loyalty points. Ganak has eight developers, and they can't write all of that. So eight years ago they opened the program for others.

| Metric | Value |
|---|---|
| Shop computers | 9,000, mostly one counter per shop |
| Plug-ins | 64: 29 for state rules, 14 for printers, 9 for loyalty, 12 others |
| Makers of plug-ins | 23, most of them outside the company |
| Plug-ins on a normal shop computer | 5 |
| Bills in a busy hour | 36 per shop, one every 100 seconds |
| Core developers | 8 |
| Plan for this year | A public market place with 300 plug-ins |

A note before we go on: the tax rules in this story are invented, and much simpler than real ones.

"Let me see one bill," says Dhananjay Rao. The little computer is set up like a shop in Jaipur. Mrinalini scans a soap and presses *Total*. The screen stands still. One second. Two. Then the total appears.

"What was that?"

"It does that sometimes," she says. "It's thinking."

Dhananjay writes something on a small price tag and sticks it on the lemon. It says: *2 seconds. Who?*

These are the wishes, with numbers.

| When... | the system must... | measured by... |
|---|---|---|
| a cashier presses *Total* | show the total | under 1 second, for 99 of 100 bills |
| a plug-in is slow, broken or gone | finish the bill without it | the same 1 second, with any plug-in failing |
| a maker sends a bad update | keep it away from most shops | at most 1% of shops ever run it |
| a new plug-in is added | tell the owner what it may touch | a list in plain words before the first start |

"And when's your busiest week?" asks Gargi Vishwakarma.

"The week before Holi. Colours, sweets, water guns. It starts on Monday." Mrinalini packs the lemon carefully. "What could go wrong?"

**Your guess.** On Friday of next week, billing will freeze in the shops of just one state. Why?

- **A.** The festival rush is too much for the old computers in that state.
- **B.** A small part that hangs on the bill waits for something outside, and the bill waits with it.
- **C.** The last update of the core has a fault that only shows with that state's rules.

## 2 · The shape, drawn slowly

A plug-in architecture has **a small core and many extras**. The core does the main job, and it can do it alone. At a few fixed places it asks: "Does anybody want to add something?"

```mermaid
flowchart TD
  core["Core<br/>scan, add up, print, save"]
  e1(["Point: bill total"])
  e2(["Point: print bill"])
  e3(["Point: bill paid"])
  reg["Registry<br/>who is installed"]
  core --> e1
  core --> e2
  core --> e3
  reg --> core
  e1 --> p1["State rules"]
  e1 --> p2["Loyalty points"]
  e2 --> p3["Printer"]
  e2 --> p4["Lucky lemon"]
  e3 --> p2
```

These are the four parts and their jobs.

- **The core** knows bills. It doesn't know lemons, printers or states. It must work with zero plug-ins.
- **Extension points** are the doors. Each has a name, an input and an expected answer. A few good ones are better than fifty.
- **The contract** describes a door in detail: data, version, time and rights. It's the most expensive part, because 23 makers depend on it.
- **The registry** knows which plug-ins exist, which version runs where, and which are switched off.

The word *microkernel* comes from operating systems. You use this shape each day: browsers with extensions, editors, music programs.

### One request, step by step

Here's one bill as the shape wants it. See what the core does with a silent plug-in.

```mermaid
sequenceDiagram
  participant C as Core
  participant H as Plug-in host
  participant S as State rules
  participant L as Loyalty
  C->>H: copy of the bill, 300 ms
  H->>S: your proposal?
  S-->>H: tax 10
  H->>L: your proposal?
  L--xH: no answer
  H-->>C: tax 10, loyalty silent
  C->>C: check, use fallback
```

- The core sends a **copy** of the bill. A plug-in can't change the real one.
- It gets **proposals** back. The core checks them and decides.
- The loyalty plug-in is silent. The bill doesn't care.

Ganak's real program looked a little different.

### Its rules

These rules make the difference between a plug-in system and code that somebody else wrote.

1. **The core works alone.** Remove all plug-ins, and you can still make a bill.
2. **The core never knows a plug-in by name.** No `if plugin == "lemon"`.
3. **Everything goes through the contract.** No plug-in opens the core's database or files behind its back.
4. **Each question has a time limit and a fallback.** The core always knows what to do without an answer.
5. **Plug-ins don't know each other.** If two must talk, the core offers a point for it.

### Its family

Several shapes let you add parts later. They differ in who writes the part and where it runs.

| Relative | The difference |
|---|---|
| In-process plug-ins | Loaded into the core's own process; fastest, and no wall at all |
| Plug-ins in their own process | A crash or a wait stays outside; each call costs a little more |
| Sandboxed plug-ins, WebAssembly | Small programs in a closed box; they get only what you hand in |
| Scripts and rules | The customer writes small formulas; good for prices and checks |
| Webhooks | Your server calls the maker's server; no code of theirs runs at yours |
| Ports and adapters ([Chapter 3](#atl-c03)) | The same idea inside one team; you write all the adapters |
| Modular monolith ([Chapter 4](#atl-c04)) | Modules are always there; plug-ins may be missing |

## 3 · The day it went wrong

It's the Friday before Holi. The lemon hangs over the server and does its best.

### Why it looked right

Eight years ago there were two plug-ins, and Ganak's own people wrote both. So the core loaded them into its own process and called them one after the other. It took ten lines of code.

- It was fast and simple. The plug-in got the bill and changed it directly.
- There was nothing to protect against. The author sat at the next desk.

Then came more makers, one at a time. The ten lines never changed, because they always worked. The company had grown a market around a design for two friends.

### What happened

All times are from Friday, 19 March. The state is Rajasthan, with 1,140 shops.

| Time | Event |
|---|---|
| 17:15 | A normal Friday. No release, no new setting, no change at Ganak all day |
| 17:21 | The first shop in Jaipur waits 84 seconds for a total |
| 17:45 | 30 calls, all from one state. The queues reach the street |
| 18:05 | Support sees the lemon in the log and asks shops to remove it. 40 shops do. No change |
| 18:25 | Ganak calls Naksha House |
| 18:40 | A decision |
| 19:20 | New remote settings are ready. Each shop computer fetches them within 90 minutes |
| 20:50 | The last shop in Rajasthan is fast again |

Nothing was lost and nothing crashed. A cashier needs 100 seconds for a customer in a busy hour. Now it was 184. Between 17:20 and 19:20, a shop would normally serve 72 people. Now it served 39. Over 1,140 shops, that's **37,620 customers** in two hours who waited, left, or got a bill written by hand.

In one shop in Jodhpur, a girl waited 40 minutes for a water gun. She told the shopkeeper that she'd remember his face on Monday.

### The war room

Naksha House joins by phone. In Pune, everybody stands under the server.

```plaintext
#bills-stand-still                                       Friday 19 March

mrinalini.i    18:26  one state. only one. the rest of india is buying water guns
nachiket.p     18:27  what's the last line in the log before it stops?
mrinalini.i    18:28  "lucky-lemon: done"
nachiket.p     18:28  the lemon!
mrinalini.i    18:29  40 shops took it out. still slow
tukaram.s      18:30  you removed the LEMON? in this week?
dhananjay.r    18:31  how slow exactly?
mrinalini.i    18:32  84 seconds. every bill. not 83, not 85
dhananjay.r    18:33  a busy computer isn't that exact. 84 is somebody's timeout
lopamudra.b    18:34  what comes after the lemon?
mrinalini.i    18:35  rajasthan-rules. it asks a server if the tax list is new
maitreyi.j     18:36  and if the server doesn't answer?
mrinalini.i    18:37  I don't know. it isn't our code
gargi.v        18:38  but it's your till. what does the core do while it waits?
mrinalini.i    18:39  ...it waits
```

### You decide

It's 18:40. The shops close at 22:00, and Saturday will be busier. What do you do first?

- **A.** Switch the state plug-in off with the remote settings, only in this state, and use the simple tax table in the core.
- **B.** Build an emergency update of the core with a time limit for plug-ins, and send it to all 9,000 computers tonight.
- **C.** Find the owner of the silent server, ask him to start it again, and tell the shops to write bills by hand until then.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. It uses a switch that exists, touches 1,140 computers and not 9,000, and can be undone. The core's own table is from January, so about 1 bill in 300 gets a wrong rate. These bills can be found and corrected next week. A queue in the street can't.

**B.** It's the right idea for next month. Tonight it means a new core, written in an hour, on every computer in the country, in the busiest week. If it has one mistake, one slow state becomes all of them.

**C.** Do look for him, of course. But he may be on the way to his family, and his server isn't in your hands.

</details>

## 4 · Finding the cause

The switch works. On Monday India plays with colours. On Tuesday the team opens the log, and some of them still have green ears.

### Step 1 · Compare the states

Dhananjay first checks that it's really only one state.

| Friday | Rajasthan | All other states |
|---|---|---|
| Shops | 1,140 | 7,860 |
| Time for *Total*, 16:00 | 0.4 s | 0.4 s |
| Time for *Total*, 18:00 | 84.4 s | 0.4 s |
| Bills per hour and shop, 18:00 | 19.6 | 36 |
| Processor use, 18:00 | 6% | 11% |

The last line is the interesting one. The computers in Rajasthan weren't busy. They were *idle*. A machine that's slow and idle is waiting for somebody.

### Step 2 · Read the log with a clock in your hand

This is one bill from the shop in Jodhpur. The numbers on the left are the time.

```log
18:04:09.102 core            hook bill_total starts, 5 plug-ins
18:04:09.114 discount-days   done     12 ms
18:04:09.133 gift-wrap       done     19 ms
18:04:09.136 lucky-lemon     done      3 ms
18:05:33.171 rajasthan-rules done  84035 ms
18:05:33.180 village-points  done      9 ms
18:05:33.181 core            hook bill_total ends, 84079 ms
```

- The log writes a line only when a plug-in is **done**. While the bill stands still, the last visible line is the lemon.
- Plug-ins run in the order of their names. "l" comes just before "r". That's all the lemon ever did.

### Red herring: "The lemon is in the slow shops"

Support wasn't silly. They had looked at the numbers. In Rajasthan, 912 of 1,140 shops had the lemon, which is 80%. In the rest of the country it was 1,188 of 7,860, or 15%. And a school boy had written it.

But 228 shops in Rajasthan had no lemon, and they were just as slow. And 1,188 shops elsewhere had it, and were fast.

- "It's common where the trouble is" isn't enough. Ask for a case *with* the suspect and without the trouble.
- Think about what a log *can't* show: things that have started and not finished.

### Step 3 · Look inside the slow plug-in

The maker sends the code at once. He's embarrassed, but he doesn't have to be.

```csharp
// rajasthan-rules, called for every bill
public void OnBillTotal(Bill bill)
{
    if (_client.IsListNewer(_localVersion))   // asks a server, each time
        _rates = _client.DownloadList();
    bill.Tax = _rates.TaxFor(bill.Items);     // changes the core's own bill
}
```

At 17:20 a supplier of the maker had switched off this old server. He'd sent a mail about it in February, to an address that nobody reads.

A machine whose program has stopped usually says "no" at once. A machine that's switched off says nothing at all. On these computers, one try to connect waits 21 seconds, and the client tries 4 times: 4 × 21 = **84 seconds**.

Normally this call took 40 ms, and nobody noticed. The two seconds in Bhopal were the same call, over a bad mobile connection.

### Step 4 · Look at the caller

Now they turn around and read the core. It's the original code, eight years old.

```csharp
foreach (var plugin in _plugins)      // sorted by name
    plugin.OnBillTotal(bill);         // same process, same thread, no limit
```

Maitreyi Joshi asks how many others could do the same.

| Question about the 64 plug-ins | Count |
|---|---|
| Use the network during a bill | 11 |
| Of these, have their own time limit | 1 |
| Write directly into the bill | 38 |
| Read files of the core | 7 |
| Have a contact person who answers | 41 |

So there are nine more plug-ins like this one. Friday was only the first.

### The root cause

**The core gave its own time, memory and data to strangers, with no contract and no limit.** Each plug-in was a part of the core, only without a review.

- The *spark* was an old server that somebody switched off. Servers disappear, that's normal.
- The plug-in waited too long. But no rule told its maker how long is too long.
- The core called it and waited, because nobody had written what "no answer" means for a bill.

A customer doesn't care whose code it is. If it runs in your till, it's your queue.

## 5 · The better shape

The first job is small and urgent. The second is a new treaty with 23 makers.

### Phase A · Stop the pain

This happens between Friday, 18:40, and the end of the next week.

| Action | Side effect |
|---|---|
| Switch off `rajasthan-rules` by remote settings in 1,140 shops. The switch was once built for makers who didn't pay | The core uses its January tax table until the repaired plug-in arrives on Wednesday. 2,300 bills need a small correction later |
| Write to the makers of the nine similar plug-ins: ask your server once a day, never during a bill | Six answer within a week. Three don't, and their plug-ins are switched off |
| Add a "starts" line to the log. It would have saved an hour | The log is nearly twice as long |
| Stop accepting new plug-ins for ten weeks | The market place moves to autumn |
| Say sorry to 40 shops, and give them their lemon back | None. This one is free |

### Phase B · Change the shape

Four developers work for ten weeks. The order matters: the contract comes before any code.

**1. Write the contract down.** Each plug-in now comes with a manifest. It says who it is and what it wants.

```yaml
# rajasthan-rules/manifest.yaml
id: rajasthan-rules
version: 4.1.0
contract: 2                   # the version of our promise, not of the plug-in
maker:
  name: Example Rules Works
  contact: help@rules.example
points:
  - bill_total
permissions:
  network: [rates.rules.example]
  files: none
  customer_data: none
background_jobs:
  - name: refresh-list
    every: 24h
```

- `contract: 2` lets the core support old and new plug-ins side by side. Ganak promises to keep each contract version for 18 months.
- A new optional field is a small change. Removing a field or changing its meaning needs contract 3.
- The owner of the shop sees the permissions in plain words: "This plug-in may talk to one address. It can't see your customers."

**2. Give a copy, take a proposal.** A plug-in no longer changes the bill. It gets a copy with only the data it needs, and proposes: "tax is 10". The core checks if the answer makes sense, and then decides.

**3. Give each point a budget and a fallback.** Here Mrinalini has to work, not the developers. What does the *shop* want when nobody answers?

| Extension point | Budget | If there's no good answer |
|---|---|---|
| `bill_total`, state rules | 300 ms | Use the table in the core, and mark the bill "check the tax" |
| `bill_total`, loyalty | 150 ms | No points now; add them later from the saved bill |
| `print_bill`, printer | 3 s | Offer another printer or a bill by message |
| `print_bill`, pictures | 50 ms | No picture |
| `bill_paid`, all | none, runs later | Try again from a list, up to 24 hours |

There's also one limit for all plug-ins at `bill_total` together: 500 ms. Many small waits make a long one.

The last row is the best trick on the page. **The fastest plug-in call is the one the customer doesn't wait for.** Loyalty points can be counted when she's already at the bus stop.

**4. Move plug-ins out of the core.** A time limit inside one process is hard to enforce, because you can't safely stop a stranger's thread. So plug-ins now run in a separate process, the host. If one hangs, the core kills the process and goes on.

This is the idea in short form. The real host stays running between bills, so that no time is lost with starting. It also gives a switched-off plug-in a new chance after an hour.

```python
# host.py
import json
import subprocess


class PluginHost:
    """Runs one plug-in outside the core, with a time budget and a strike count."""

    def __init__(self, command, budget_s, max_strikes=3):
        self.command, self.budget_s = command, budget_s
        self.max_strikes, self.strikes = max_strikes, 0

    def ask(self, request, fallback, is_valid):
        if self.strikes >= self.max_strikes:
            return fallback, "switched off"
        try:
            run = subprocess.run(self.command, input=json.dumps(request), text=True,
                                 capture_output=True, timeout=self.budget_s, check=True)
            answer = json.loads(run.stdout)
            if not is_valid(answer):
                raise ValueError("answer breaks the contract")
        except (subprocess.SubprocessError, OSError, ValueError) as problem:
            self.strikes += 1
            return fallback, type(problem).__name__
        self.strikes = 0
        return answer, "ok"
```

- Every road through `ask` ends with an answer. That's the promise that the old loop didn't have.
- `is_valid` belongs to the core. A plug-in that answers "tax is 999,999" counts as broken.

The team doesn't put everything into the same kind of box. This table helped them choose.

| Where it runs | Good for | Price |
|---|---|---|
| Inside the core | Ganak's own two oldest parts | No wall. A crash or a wait hits the bill |
| Own process | Printers and loyalty, which need devices or, in the background, the network | More memory, a little time for each call |
| WebAssembly box | State rules and the lemon: data in, answer out | Makers must build in a new way; no direct access to devices. It still needs a time limit |
| Maker's own server | Monthly reports for the accountant | Doesn't work without a network |

A process protects the core from a crash. It does *not* stop a plug-in from reading your files, unless you also take away its rights. Microsoft says clearly that you can't safely load untrusted code into a trusted .NET process. VS Code runs its extensions in a separate process. Shopify chose WebAssembly for code from its partners. There, the code can do nothing until you hand it something.

**5. Three strikes.** A plug-in that fails three times in a row is switched off in that shop, and the maker gets a message. After an hour it may try once more.

```mermaid
stateDiagram-v2
  [*] --> Installed
  Installed --> Healthy: permissions accepted
  Healthy --> Shaky: one failure
  Shaky --> Healthy: a good answer
  Shaky --> Off: third failure in a row
  Off --> Trial: one hour later
  Trial --> Healthy: a good answer
  Trial --> Off: fails again
  Off --> Removed: maker is silent for 30 days
  Removed --> [*]
```

**6. A registry with rings.** An update no longer goes to all shops at once. First it goes to 90 shops that have volunteered, which is 1%. After three quiet days it goes to 10%, and then to all. The registry stops the update by itself when strikes go up.

This is also how the market place will work. A new plug-in passes an automatic test, a person reads its permissions, it's signed (sealed, so that nobody can change it on the way), and it starts in the first ring.

> **Wait, why this?** Why not just add a time limit to the old loop? It's one line, and Friday would have been fine.
>
> It would help, and if your own team writes all plug-ins, it may be enough. But a limit in the same process has a weak side. The core stops *waiting*, and the plug-in still runs. It keeps its memory, its locks and its half-changed bill. With 23 makers you also need a wall against crashes and curious eyes. So the time limit protects the customer today, and the process protects you from the day that you can't imagine.

### The design after

Here's the till in June. The core has become smaller, and stricter.

```mermaid
flowchart TD
  core["Core<br/>decides, checks, prints"]
  gate["Plug-in gate<br/>copy, budget, fallback, strikes"]
  core --> gate
  gate --> wasm["WebAssembly box<br/>state rules, lemon"]
  gate --> proc["Own process<br/>printers, loyalty"]
  core --> later["List of paid bills"]
  later --> bg["Background jobs<br/>points, refresh of lists"]
  reg["Registry<br/>rings, switches"] --> gate
  bg --> net["Makers' servers"]
```

- Only background jobs talk to the makers' servers. So a bill never waits for one.

### Did it work?

In June they do something that nobody would have dared in March. At noon on a working day, they make five plug-ins go silent, on purpose, in the 90 volunteer shops.

| Measure | Before | After |
|---|---|---|
| Extra time per bill with a silent plug-in | 84 s, on every bill | At most 0.3 s on three bills, then on one bill an hour |
| *Total* under 1 second, 99 of 100 bills | No, 96 of 100 | Yes, 99.7 of 100 |
| Plug-ins with a time limit | 1 of the 11 that need one | All |
| Bad updates stopped in the first ring | Not possible | 2 in the first three weeks |
| Shops that run a bad update | Up to all | 90 at most |

And these things got worse.

- A normal bill spends 150 ms in plug-ins. Before, it was 85 ms.
- Each shop computer needs about 70 MB more memory. On 300 very old machines, that hurts.
- 9 of the 64 plug-ins never moved to the new contract. One maker wrote an angry blog post.
- A new plug-in needs six days to get in. Before, it was one afternoon.
- Changing contract 2 needs a meeting, a letter and 18 months.

## 6 · Same shape, five other places

The core and the extras change. The question stays: what happens to the main job when an extra fails?

### Scenario 1 · Internal tool: the helpful chat bot

A company of 200 people has a chat bot. It says who's on holiday, books rooms and restarts test servers. Twelve people from five teams have written 20 small commands for it.

**Why the shape fits.** The bot is a core with one job: read a message, find the command, send the answer. Each command is a plug-in with a name, a help text and a function. A new one takes an hour.

**What you change.** You know all makers, so a light version is enough. Load the commands from folders, give each one ten seconds, and catch each error. No market, no signing.

**What to watch.** Permissions. "Who's on holiday" and "restart the server" shouldn't run with the same rights. Give each command its own key. And write the owner into the file.

### Scenario 2 · Science: pictures from a microscope

A free program opens pictures from microscopes. About 6,000 biologists use it. Laboratories write plug-ins that count cells or find edges. A picture can be 8 GB, and a run can take an hour.

**Why the shape fits.** Opening, zooming and saving is the same for all. The analysis is different in each laboratory, and it's the reason why they use the program.

**What you change.** A budget of milliseconds makes no sense. The plug-in runs as a job in its own process, with a progress bar and a *Stop* button. Don't send 8 GB as a message. Share the file for reading, and let the plug-in write a new one.

**What to watch.** Repeatable results. A paper from 2024 must be checked in 2029. So the program saves the name and exact version of each plug-in next to the result.

### Scenario 3 · Factory: machines from fourteen makers

A factory for steel cups has 85 machines from 14 makers. Each speaks its own language. A small computer in the hall collects temperature and speed, once a second.

**Why the shape fits.** The core wants one simple thing: machine, time, value. One driver for each maker translates. When a new press arrives, someone writes one driver and touches nothing else.

**What you change.** Drivers need cables and special libraries, so each runs in its own process. If one dies, a watcher starts it again. The core marks the machine as "no data", which is different from "zero". The [chapter about the edge](#atl-c15) goes further.

**What to watch.** Reading is harmless, writing isn't. A driver that may *stop* a press needs another permission, another review and a hardware safety switch that no software can overrule.

### Scenario 4 · Media: effects in a sound studio

A program for recording music loads effects from other makers: echo, choir, old radio. While a singer sings, the sound must come back to her ears within a few milliseconds. Above about 10, many singers notice the delay.

**Why the shape fits.** Musicians choose the program for its effects, and there are thousands. Without plug-ins, there's no product.

**What you change.** Here speed is a reason to run effects *inside* the core's process, at least while recording. Moving sound to another process and back may cost too much of this time. So the wall must stand elsewhere. Scan each effect once in a separate process. If it crashes there, don't load it.

**What to watch.** A crash takes the song with it. Save the recording itself in a separate small process, all the time. Then the worst crash costs an echo, and not the singer's best evening.

### Scenario 5 · Start-up: the plug-in system with one plug-in

Four people build software for small hotels. "One day we'll support every payment company," they say. So they build a registry, a manifest format, a loader and a page for makers. It takes seven months. There's one plug-in in it, and they wrote it themselves.

**Why it looks right.** Payment companies do differ. The core shouldn't know them by name. All the rules from section 2 sound wise.

**Why it's wrong here.** A plug-in system pays off when **strangers** add parts, or when customers choose very different sets. Here one team writes, tests and releases everything together. They have the cost of a public contract, and no public.

**The better choice.** One interface in the code, with one class for each payment company. That's a [port with an adapter](#atl-c03). It takes a week. If one day outsiders want to join, open it then, with real examples in your hand.

## 7 · A new page in the Atlas

**Saturday, 19 June, 16:00. Pune.**

The market place opens in autumn, but Mrinalini has invited everybody to see it now. There are 55 plug-ins in it. In the first row, in the first place, is the lemon.

"It was the first to pass," she says. "The nephew sent it on the second day. Look at his manifest."

Maitreyi reads it aloud. "Network: none. Files: none. Customer data: none. Time needed: 3 milliseconds." She takes off her glasses. "That's the best manifest I've ever read."

"He's fifteen now," says Mrinalini. "He's asked for a job."

Nachiket looks around the office. "So, should a plug-in run inside the core or outside? It dep..."

Tukaram hasn't brought the jar. He holds out his tea cup.

"It depends on *who wrote it, and what it can break*," says Nachiket. "If I wrote it and it needs every microsecond, inside. If a stranger wrote it, outside, with a time limit. And if it only calculates, in a closed box, where it can't touch anything."

Tukaram drinks his tea.

The page goes into the Atlas that evening.

> **The core and its guests.** A small core, a few doors, many makers.
> *Fits:* products that every customer wants a little different.
> *Costs:* a promise that you keep for years, and a plan for each guest who doesn't answer.
> *Remember:* a guest may be late. Dinner isn't.

Under the server, the real lemon still hangs on its string. It's quite dry by now. Next to it, somebody has put a new sign with the time limits for all extension points.

"Which of the two protects you?" asks Gargi.

Mrinalini thinks about it for a moment. "The sign," she says. "But I'm not taking down the lemon."

On the way to the station, Gargi's phone rings. The line is bad. A man says that he has 900 films, and a deadline, and that he's coming on Monday. "One question," he says. "How wide is your door?"

**→ Next: [Chapter 6 · Nine hundred films before Friday](#atl-c06)**

## When to choose it, and when not

Ask first who will write the extra parts. The rest of the table follows from that.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Who writes the extras | Outsiders, or many teams | One team: ports and adapters |
| How customers differ | Each wants another set of extras | All want the same: a [modular monolith](#atl-c04) |
| What differs | Behaviour, such as devices and calculations | Only numbers and lists: a table of settings |
| Main job | It makes sense with zero extras | Nothing works without them: they're modules |
| Where it runs | On the customer's machine, or offline | Partners with their own servers: webhooks or events |
| Load | One user or one shop per copy | Thousands of requests a second in shared servers: services |

You've outgrown it when you see these signs.

- Plug-ins start to need other plug-ins, in a certain order. Next step: make the shared part a feature of the core.
- One extra is installed by nearly everybody. Next step: bring it into the core, and thank the maker.

## Use it in your own project

Perhaps you have a plug-in system and don't call it that. Scripts, hooks and custom reports all count.

- [ ] List every place where code from others runs inside your process.
- [ ] For each place, write down what the user sees if that code never answers.
- [ ] Find the calls that go over the network while a user waits. Move them to the background.
- [ ] Log "starts" and "done", not only "done".
- [ ] Check that you can switch off one extra, in one region, without a release. Try it on a quiet day.
- [ ] Write the contract: data, version, budget, permissions, fallback.
- [ ] Look for extras without an owner who answers. Decide about them now, not in the festival week.

This is an ADR to copy.

```markdown
# ADR 019: Plug-ins run outside the core, with a budget and a fallback

Status: accepted, 29 March 2027
Decided by: the core team and the product owner

## Context
64 plug-ins from 23 makers run in the core's process, with no time limit.
On 19 March one waited for a dead server: 84 s per bill in 1,140 shops.
Nine more plug-ins could do the same.

## Decision
Plug-ins get a copy of the data and return a proposal. The core decides.
Each extension point has a budget and a fallback, chosen by the product owner.
Calculations run in WebAssembly, devices and network in their own process.
Three failures in a row switch a plug-in off for one hour.

## Consequences
Good: no plug-in can stop a bill. Updates go out in rings.
Bad: 65 ms more per bill and about 70 MB more memory.
Bad: we must keep contract 2 for 18 months. Some makers will leave.

## When we look again
If a budget is missed in more than 1% of bills, or when contract 3 is asked for.
```

The fitness function for this shape is a small zoo of bad plug-ins. If one of them can stop a bill, the build fails.

```python
# test_bad_plugins.py
import sys
import time
from host import PluginHost

BAD = {
    "silent":   "import time; time.sleep(60)",
    "crashes":  "raise SystemExit(1)",
    "nonsense": "print('hello')",
    "greedy":   "import json; print(json.dumps({'tax': 999999}))",
}


def valid_tax(answer):
    return isinstance(answer, dict) and isinstance(answer.get("tax"), int) and 0 <= answer["tax"] <= 200


def test_no_plugin_can_stop_a_bill():
    for name, code in BAD.items():
        host = PluginHost([sys.executable, "-c", code], budget_s=0.3)
        for bill in range(4):
            start = time.monotonic()
            answer, status = host.ask({"amount": 200}, {"tax": 10}, valid_tax)
            assert answer == {"tax": 10}, name
            assert time.monotonic() - start < 1, name
        assert status == "switched off", name
```

- Each real accident becomes a new animal in this zoo.
- The test proves the time limit. It doesn't prove that a plug-in can't read a file, so test the permissions too.

Here are tools for the main needs. Products change, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| A closed box for small calculations | WebAssembly inside your own container | Wasmtime, Extism | A table of rules in place of code |
| A separate process or container | Container Apps, or a sidecar (a helper container next to the app) | Podman, Docker, systemd limits | A child process with a timeout |
| Switches by region | Azure App Configuration with feature flags | OpenFeature, Unleash | A settings file that each client fetches |
| Registry and signed packages | Azure Container Registry | An OCI registry and Sigstore | A folder with checksums and a list |

## In plain English

Your aunt gives a big dinner. She cooks rice, lentils and bread herself. That's the core. Everybody will be full, whatever happens.

The guests bring extras: a salad, a pickle, and a cake from the uncle who lives across town.

At eight, everyone is hungry. The uncle hasn't come. In the old days your aunt waited for him, because he'd promised a cake. The rice went cold, and thirty people looked at the door.

Now dinner starts at eight. Who comes later puts the dish on the side table. If there's no cake, there's fruit, and she bought the fruit in the morning.

She still loves the uncle. She just doesn't let him decide when thirty people eat.

**Where this example doesn't fit.** Your aunt can see that a guest is missing. A program sees only silence, so it needs a clock. And a guest can't change the rice in secret. A plug-in in the same process can, and that's why it gets a copy.

## How to use this in an interview

This shape comes up with questions such as "design a till", "design an editor" or "how would you let partners extend our product?" Say these things.

- "I keep the core so small that it does its main job with zero plug-ins."
- "The contract is the product. It has a version, a budget, permissions and a fallback. I write it before the loader."
- "I ask who writes the plug-ins. My own team can run in the process. For strangers I want a process border or a WebAssembly box."
- "The user never waits for something that can happen later. So I split the points into *now* and *afterwards*."
- "I need a switch per plug-in and per region that works without a release, and I test it before I need it."

And this is how the same knowledge sounds weak or strong.

| Red flag | Strong answer |
|---|---|
| "We make everything a plug-in, so it's flexible" | "Few extension points, chosen with real makers. Each one is a promise for years" |
| "We review the plug-ins, so they're safe" | "Review helps, but servers die later. I also need limits while it runs" |
| "We catch exceptions from plug-ins" | "Good, but silence isn't an exception. I need a time limit too" |
| "Plug-ins get the database connection" | "They get a copy of the data they need, and return a proposal" |

**A follow-up question:** "You must change the contract, and 300 plug-ins use it. What do you do?"

**A good answer:** "I add before I remove. New fields are optional, so old plug-ins still work. If the meaning changes, I publish a new contract version, and the core speaks both for a fixed time. I look in the registry to see who still uses the old one, and I write to exactly those makers."

## Check your understanding

Answer first, then open.

1. The computers in Rajasthan used only 6% of their processor. What did that tell the team?

<details><summary>Answer</summary>

They were waiting, not working. A machine that is slow and busy needs more power or better code. A machine that is slow and idle waits for a lock, a disk or a network. That pointed away from the festival rush.

</details>

2. Why was "lucky-lemon: done" the last line in the log?

<details><summary>Answer</summary>

The log only wrote a line when a plug-in had finished. The plug-in after the lemon had started and was still waiting, so it was invisible. A "starts" line would have shown its name.

</details>

3. **Which shape would you pick, and why?** A tax office has 500 rates that change each year. The formula is always the same.

<details><summary>Answer</summary>

No plug-ins. The difference is data, not behaviour. Put the rates in a table with start dates, and let one well-tested module calculate. Plug-ins would turn 500 numbers into 500 programs.

</details>

4. **Which shape would you pick, and why?** A drawing program wants outside makers to add new brushes and file formats. It runs on the user's laptop.

<details><summary>Answer</summary>

Plug-ins. Strangers add behaviour, each user wants another set, and the core works alone. Brushes need speed, so check them once in a separate process or run them in a WebAssembly box. File formats can run in their own process, because opening a file may take a moment.

</details>

5. What's the difference between a permission and a time budget? Which one would have helped on Friday?

<details><summary>Answer</summary>

A permission says what a plug-in may touch. A budget says how long it may take. On Friday, the budget would have helped at once. But the permission list would have helped earlier: it shows that 11 plug-ins use the network during a bill.

</details>

6. **Which shape would you pick, and why?** An online shop with 50 developers wants partners to react when an order is paid. The partners have their own servers.

<details><summary>Answer</summary>

Webhooks or events, not plug-ins. No partner code has to run in the shop. The shop sends a signed message, tries again if there's no answer, and never lets the customer wait. [Chapter 8](#atl-c08) goes deeper into events.

</details>

7. A plug-in for printers works perfectly, but it's slow for the first bill of the day. It gets three strikes each morning. What would you change?

<details><summary>Answer</summary>

Not the budget for everybody. Let the host start the plug-in when the shop opens, before the first bill. You can also allow a longer time for the first call only.

</details>

8. Why does the product owner choose the fallback, and not the developer?

<details><summary>Answer</summary>

It's a business decision. "Print a bill with an old tax table and correct it later" has a price and a risk. "Stop selling" has another. The person who answers to the shops must choose.

</details>

## Key takeaways

- **If it runs in your product, it's your failure.** The customer doesn't care who wrote the plug-in.
- A core must do its main job with zero plug-ins.
- A contract is more than data. It has a version, a time budget, permissions and a fallback.
- Silence isn't an error. Only a time limit turns it into one.
- Give a copy, take a proposal, check it, and let the core decide.
- Let strangers run outside: in their own process, or in a WebAssembly box. Pay the few milliseconds.
- If one team writes all the parts, you don't need plug-ins. An interface is enough.

## What next?

So far, all our work was quick: a fee, an order, a bill. The next client has work that takes an hour for each piece: [Chapter 6 · Nine hundred films before Friday](#atl-c06).

These pages go deeper:

- [Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)
- [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)
- [Walking a flow: where the threats sit](#sec-threat-modeling/h-walking-a-flow-where-the-threats-sit)
- [Build, buy, rent or compose](#ea-build-buy/h-build-buy-rent-and-the-fourth-verb-compose)

Two questions for your team:

1. Which code in our product was written by people we can't phone?
2. If it went silent right now, what would our customer see?

The map of all shapes is on the [Atlas overview](#atl-story).

## Sources

- Fundamentals of Software Architecture, second edition (2025), with a chapter on the microkernel style: https://nealford.com/books/SAF2e.html
- Visual Studio Code, extension host: https://code.visualstudio.com/api/advanced-topics/extension-host
- Microsoft Learn, create a .NET application with plug-ins: https://learn.microsoft.com/en-us/dotnet/core/tutorials/creating-app-with-plugin-support
- Wasmtime, security: https://docs.wasmtime.dev/security.html
- Wasmtime, interrupting a running program: https://docs.wasmtime.dev/examples-interrupting-wasm.html
- Shopify, how it runs outside code with WebAssembly: https://shopify.engineering/shopify-webassembly
- Extism, a plug-in system on WebAssembly: https://extism.org/
- Python, subprocess: https://docs.python.org/3/library/subprocess.html
- Semantic versioning: https://semver.org/
- Shure, latency in live sound: https://shure.com/en-US/insights/shure-whiteboard-digital-wireless-latency-explained
