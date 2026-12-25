---
title: Patang Live · Ch 9 · The kite festival with a million strings
track: The Architecture Atlas
date: 2026-12-23
summary: On the biggest kite evening of the year, 300,000 people press Play and only 27,000 get a sky. The studio buys a machine four times bigger. It helps by eleven percent. Why so little?
guess: A
decide: A
---

A game studio has the best evening of its life, and the game stands still. This chapter shows what to do when many people change the same small data at the same moment. You'll learn two shapes that keep live data in memory: space-based architecture and actors.

## Learning objectives

After reading this page, you'll be able to:

- Explain why one busy row in a database sets a limit that no bigger machine removes.
- Draw a space-based architecture: processing units, data grid, data pump, reader and writer.
- Design with actors, where each thing has one owner that handles one message at a time.
- Find and split a hot actor before your users find it.
- Say exactly how much data you may lose when a machine dies, and test it.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Patang Live is an online kite-fighting game. On the festival evening, everything freezes at 27,000 players. A four times bigger database machine moves the limit to 30,000.

The database wasn't weak. It was **used as a meeting place**. Each time a kite was cut, the game changed one shared row, "top scores". Only one change at a time can hold a row. At 3.6 milliseconds each, that's 278 cuts a second, for all of India.

The first repair is small: count in memory, and write the row every ten seconds. The real repair moves live data out of the database:

- Each match gets one owner in memory, an **actor**.
- The top list is counted in 64 parts, then put together.
- Finished results travel to the database later, through a queue.

The price: a new way to test, a new way to release, and up to five seconds of lost moves when a machine dies.

This card sums up the shape.

| Card | Space-based | Actors |
|---|---|---|
| What it is | Units that hold logic and live data in memory; the database is written later | Many small owners, each with its own data, each doing one message at a time |
| Best for | Sudden, very high load on shared live data | Millions of separate things that change often: matches, devices, carts |
| Avoid it when | Data must be correct and saved at once, or the load is normal | Most work needs many things together, or long reports |
| Team it suits | Experienced, with strong testing and on-call | A team that can think in messages |
| Where it runs | A cluster with a data grid | A cluster with an actor framework |
| Hard part | Copies that disagree, and lost memory | One hot actor, and calls in a circle |
| First sign you've outgrown it | Copying data between units costs more than the work | A few actors do most of the work |
| Simple to build | 1 of 5 | 2 of 5 |
| Easy to change | 3 of 5 | 3 of 5 |
| Easy to test | 1 of 5 | 3 of 5 |
| Grows with load | 5 of 5 | 5 of 5 |
| Stays up | 4 of 5 | 4 of 5 |
| Fast for the user | 5 of 5 | 5 of 5 |
| Low cost | 1 of 5 | 3 of 5 |

The last seven rows are marks from 1 (weak) to 5 (strong). They're the team's own judgement for a normal case.

> **Related tracks:** [Scaling out](#sd-scaling) · [Distributed caching](#sd-caching) · [Locks in databases](#db-concurrency) · [The outbox](#messaging-outbox)

## Words you need

These words come back many times on this page.

| Word | Simple meaning |
|---|---|
| Row lock | While one change holds a row, all other changes to that row wait |
| Hold time | How long one change keeps the lock |
| Hot row, hot key | One piece of data that everybody wants at the same time |
| State | What the system remembers between two requests |
| Processing unit | A program that holds both the logic and the live data it needs |
| Data grid | Memory of many machines, used together as one fast store |
| Data pump | The part that carries changes from memory to the database, later |
| Writing behind | Answer the user first, save to the database a little later |
| Actor | A small owner of some data. It takes one message at a time from its mailbox |
| Virtual actor | An actor that the framework wakes up when a message comes, and puts to sleep after |
| Snapshot | A saved picture of the data at one moment |
| Idempotent | Doing it twice gives the same result as doing it once |
| Hot actor | An actor that gets more messages than it can handle |

## 1 · The client at the door

**Friday, 15 January, 09:10. Naksha House, Bhopal, above the bicycle shop.**

A woman stands in the door with a travel bag. There's pink chalk on her nose. She's Emma, head of the game studio Patang Live, and she has come straight from the night train.

"I need forty minutes and a lot of tea," she says.

Yesterday was Uttarayan, the great kite festival. In Gujarat, people stand on every roof and fight with kites. The thread is sharp. If you cut the other thread, you shout, and the whole street shouts with you.

Patang Live is the same thing on a phone. Six players share one **sky**. The match takes 90 seconds. Five kites are cut, and the last one wins. Everybody in India can see the list of today's top 100 kite cutters.

"Last night 300,000 people pressed Play," says Emma. "At 27,000 the game stopped. All kites hung in the air for 52 minutes. One grandmother wrote to us that it was very peaceful."

"And today?" asks Suresh. He's repairing the inside of an old radio.

"Today is the second festival day. Tonight they'll all come again." She holds up two fingers. "But we were awake all night. We've moved the database to a machine that is four times bigger. So tonight we're ready. I only want you to look at it, and to tell me that I'm right."

Nobody says that she's right. Rohan gives her tea, which is also an answer.

"Why do you have chalk on your nose?" asks Sunita.

Emma pulls something out of her pocket. It's a piece of pink chalk on a cut string.

"In our office there's a blackboard with *our* top scores. The chalk always disappeared. So I tied it to the board. One chalk, one string." She sighs. "Yesterday all 22 of us played at lunch. After each cut, everyone ran to the board. You've never seen such a queue. Two people pulled, and the string broke. My nose was near."

Sunita turns the chalk in her fingers for a long time. She draws a small rectangle with her carpenter's pencil, and says nothing.

These are the numbers that Emma has brought.

| What | Number |
|---|---|
| People who pressed Play last night | 300,000 |
| Most players in a sky at the same time | 27,000 |
| Players in one sky | 6 |
| Length of a match | 90 seconds, 5 cuts |
| Moves (pull, release, turn) | About one every 2 seconds for each player |
| Game servers | 24, all the same |
| Database | One. Last night 16 cores, tonight 64 |
| Normal evening in December | 2,000 players |
| Engineers in the studio | 9 |

"What does *ready* mean?" asks Shweta. "How will we know?" So they write the wish as tests with a number.

| When... | the system must... | measured by... |
|---|---|---|
| a player pulls the thread and 300,000 people are playing | show the move to all six players | 95 of 100 moves within 0.15 seconds |
| a kite is cut anywhere in India | show the new top list | the list is at most 5 seconds old |
| one server dies during matches | go on with those matches | they continue within 15 seconds, and no finished result is lost |

Emma looks at the third line. "What happens to a match today if a server dies?"

"Nothing," says Nisha. "Your servers remember nothing. Everything lives in the database. Each move, too."

"Isn't that good?"

"It's very tidy," says Nisha. She sticks a name tag on the table and leaves it empty.

**Your guess.** Tonight the machine is four times bigger. Will the game hold, and what stopped it last night?

- **A.** Every cut and every move waits for one shared place in the database.
- **B.** The database machine was simply too small for a festival evening.
- **C.** Robot players flooded the game with moves, faster than any human.

## 2 · The shape, drawn slowly

Most systems keep their servers empty and their database full. A server reads, thinks, writes and forgets. That's a very good normal design, because any server can answer any user.

It has one condition: the database must be fast enough for each small step. A **space-based architecture** is for the case where it isn't. It moves the live data into the memory of the servers, next to the logic. The database still exists, but the user never waits for it.

The name comes from "tuple space", an old idea of a shared memory space where programs leave data for each other. The drawing shows the parts.

```mermaid
flowchart TD
  phone["Phones"]
  grid["Messaging grid<br/>finds the right unit"]
  u1["Processing unit 1<br/>logic and live data"]
  u2["Processing unit 2<br/>logic and live data"]
  data["Data grid<br/>copies between units"]
  pump["Data pump<br/>a lasting queue"]
  writer["Data writer"]
  db["Database"]
  reader["Data reader"]
  phone --> grid
  grid --> u1
  grid --> u2
  u1 <--> data
  u2 <--> data
  u1 --> pump
  u2 --> pump
  pump --> writer --> db
  db -- "only at a cold start" --> reader --> data
```

Each part has one job.

- The **messaging grid** sends each request to a unit that can answer it. Often it's a load balancer that knows the key.
- A **processing unit** holds logic and data. It answers from memory.
- The **data grid** keeps a second copy, so that one dead machine isn't a disaster.
- The **data pump** takes changes out, and the **writer** saves them later.
- The **reader** works when a unit starts with empty memory.

Now the second shape. An **actor** is a very small processing unit for exactly one thing: one match, one lift, one shopping cart. It has a name, some data and a mailbox. It reads one message, finishes it, and then reads the next one. So its data never needs a lock.

With **virtual actors**, you don't create or delete them. You send a message to "sky 4418". If it sleeps, the framework wakes it up on some machine and loads its data. If nobody talks to it for a while, it goes back to sleep.

The two shapes fit together well. Space-based says *where* live data lives. Actors say *who* may touch it.

### One request, step by step

Here a player pulls the thread and cuts a kite, in a system built with actors.

```mermaid
sequenceDiagram
  participant P as Phone
  participant G as Gateway
  participant S as Sky actor
  participant T as Tally actor
  participant Q as Lasting queue
  participant D as Database
  P->>G: pull, move 17, sky 4418
  G->>S: message to the owner of sky 4418
  S->>S: check rules, change its own data
  S-->>P: new picture to all six phones
  S->>T: Player 9 has one more cut
  Note over S,Q: when the match is over
  S->>Q: final result, key is the sky id
  Q->>D: save 100 results together
```

- The phone waits for memory only. The database comes after the answer.
- The move has a number. If the phone sends move 17 twice, the second one changes nothing.
- The gateway doesn't know the machine. The framework finds the owner by name.

### Its rules

Break one of these, and you have the cost of the shape without the gain.

1. **The user never waits for the database.** Not for reading, not for saving.
2. **Each piece of live data has one owner.** If you keep copies that can all be changed, you must decide what happens when they disagree.
3. **Every message can arrive twice.** So each one carries a number or a key, and doing it twice is harmless.
4. **Any machine may die now.** You've written down how many seconds of data you can lose, and somebody agreed.
5. **An actor never waits idly.** If it waits two seconds for another service, its whole mailbox waits too.

### Its family

These relatives look similar. The difference matters when you choose.

| Relative | The difference |
|---|---|
| Replicated grid | Every unit has all the data. Reads are very fast, writes must reach every unit |
| Partitioned grid | Each unit has a part. It holds much more data, and each request must find its part |
| Cache in front of a database | Only reads get faster. All writes still go to the database |
| Classic actors (Erlang, Akka, Pekko) | You start, stop and watch the actors yourself, in a tree |
| Virtual actors (Orleans, Dapr) | The framework finds, wakes and moves them for you |
| Dedicated game server | One process for one match, started and stopped as a whole |
| Event sourcing | Saves each step for ever. It answers "how did we get here", not "how do we go faster" |

## 3 · The day it went wrong

It's Friday evening. Emma sits at the big table in Naksha House, with her laptop and her chalk. Her team is in Ahmedabad, on a video call.

### Why it looked right

The design was a careful one. Nine people built it in eight months, and three decisions were very sensible.

- **Servers without memory.** Any of the 24 servers can answer any phone. If one dies, nobody notices.
- **One row for the top list.** The list is always exact, to the last cut. The players love it.
- **A bigger machine.** Last night the database didn't answer. If something is too slow, more power is the first idea of every tired person at 3 a.m.

And it had worked for a year. With 2,000 players, there are about 19 cuts a second. The row was busy for 7% of the time. A road looks very wide when seven cars use it.

### What happened

This is the second evening, minute by minute.

| Time | Event |
|---|---|
| 18:00 | The doors open. 12,000 players in the first ten minutes |
| 18:24 | 27,000 players. Yesterday it stopped here. Today it doesn't. In Ahmedabad they clap |
| 18:29 | 30,000 players. A cut now needs a full second to be counted |
| 18:33 | All 640 database connections are busy. Moves freeze too |
| 18:36 | Four times as many requests as normal. People tap again, and the app also tries again |
| 18:38 | Emma opens the war room |
| 18:52 | The decision |
| 19:31 | The change runs on all 24 game servers |
| 20:10 | 75,000 players are in the sky |

### The war room

The numbers come in quickly. Look for the one that doesn't fit.

```plaintext
#patang-tonight                                              Friday

emma             18:38  it stopped. at 30,000. yesterday it was 27,000
rohan            18:39  then we need a machine that's ten times bigger!
manoj            18:40  I looked at the price. please sit down first
manoj            18:40  also: database CPU is at 11%. it isn't working hard
suresh           18:41  640 connections, all "active". active doing what?
nisha            18:42  waiting. 616 of 640 are waiting for a lock
rohan            18:43  there are addresses with 300 requests a minute. robots?
shweta           18:44  when did those start?
rohan            18:45  18:36
shweta           18:45  and the freeze?
rohan            18:46  18:33. hm
sunita           18:47  emma, how many people can hold your chalk?
emma             18:47  one. why?
emma             18:48  oh
nisha            18:49  table "scoreboard", id = 1. that's the chalk
suresh           18:50  three options, please. it's a festival, not a seminar
```

### You decide

It's 18:50. About 30,000 people look at kites that don't move. Another 270,000 wait outside. The evening ends at 22:00.

- **A.** Take the score row out of the game. Each server counts cuts in its own memory, and writes one update every ten seconds.
- **B.** Move the database to a machine that's ten times bigger than last night's. The studio's cloud can do it in 25 minutes.
- **C.** Let only 25,000 players in, and show all others a friendly waiting page until the evening is over.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. All cuts of 24 servers become 2.4 updates a second on the row. The code that counts is one small function, and it can be switched back. The top list will be up to ten seconds old. Nobody on a roof will notice.

**B.** It feels safe, because it changes no code. But four times the power gave 11% more players. The CPU is at 11%. You'd pay for a very large machine that also stands in the queue.

**C.** It's honest, and it's quick. As a second step it's even useful. But alone it means that 275,000 people get no festival. You'd protect the limit and not remove it.

</details>

## 4 · Finding the cause

The kites move again at 19:31. On Saturday the team starts to measure, with a copy of the database and a small army of robot players.

### Step 1 · Ask the waiting ones what they wait for

A database can tell you what each connection is doing. This query was saved on Friday at 18:42.

```sql
SELECT wait_event_type, wait_event, count(*)
FROM   pg_stat_activity
WHERE  state = 'active'
GROUP  BY 1, 2
ORDER  BY 3 DESC;
```

The answer is short.

| wait_event_type | wait_event | count |
|---|---|---|
| Lock | tuple | 607 |
| (none, really working) | | 7 |
| Lock | transactionid | 9 |
| IO | WALSync | 17 |

"Active" doesn't mean "working". 616 connections wait for a lock on a row. Another 17 wait for the disk. Only 7 really work, on 64 cores. That's why the CPU sits at 11%.

### Step 2 · Find the row

`pg_blocking_pids` tells who stands in front of whom. All paths end at the same statement.

```sql
UPDATE scoreboard
SET    cuts_today = cuts_today + 1,
       top100     = merge_top(top100, :this_cut)
WHERE  id = 1;
```

There's no other id. The table "scoreboard" has one row, for the whole country. Nisha writes *"Owned by everybody"* on her name tag, and then she crosses it out. "That's not an owner," she says.

### Step 3 · Measure how long one person holds the chalk

A lock is a queue for one. So its limit is easy to work out: one second, divided by the hold time.

| Machine | One update holds the row for | Cuts a second, at most | Players, at most |
|---|---|---|---|
| Thursday, 16 cores | 4.0 ms | 1,000 ÷ 4.0 = 250 | 27,000 |
| Friday, 64 cores | 3.6 ms | 1,000 ÷ 3.6 = 278 | 30,000 |

How do cuts become players? Six players make 5 cuts in 90 seconds. So 108 players make one cut each second. 250 × 108 = 27,000. The sum lands exactly on Thursday's number.

"So four times the machine gave us eleven percent," says Manoj. "I'd like to have that on a T-shirt."

More cores do more things *at the same time*. This row allows only one thing at a time. The hold time comes mostly from the disk and the network, and they didn't change much.

```mermaid
xychart-beta
  title "Players before the row is full, in thousands"
  x-axis ["Thursday 16 cores", "Friday 64 cores", "Needed"]
  y-axis "Thousand players" 0 --> 320
  bar [27, 30, 300]
```

- The first two bars are nearly the same, although the second one costs far more.
- The third bar needs 2,778 cuts a second. So one change could hold the row for only 0.36 ms. No bigger machine gives us that.

### Step 4 · Take the row away and look for the next limit

Now the robots play again on the copy, this time without the score row. It holds at 30,000. It holds at 50,000. At 80,000 it stops.

This limit has a different face. Each move is saved in the row of its match, and 80,000 players make 40,000 moves a second. That's the most small saves that this machine can do. No single row is hot any more. The *number of trips* is the problem.

"So there are two queues," says Rohan. "The second one was hiding behind the first."

"There's always one behind the first," says Manoj. "Write down both, or you'll be very happy for one week."

### Red herring: "Robots are playing"

Rohan had found 1,900 addresses with hundreds of requests a minute. No human pulls a thread so fast. Cheating is common in games, and people wrote angry comments about it.

Shweta draws two times on the board. The freeze: 18:33. The first strange address: 18:36. Something that comes later can't be the cause.

Then she looks inside. Behind one address there are often hundreds of phones, because mobile networks share addresses. The rest was the game's own app. When a move got no answer, it tried again after one second, and again, without a longer pause. The "robots" were real people with a frozen kite, and an app that wanted to help too much.

It wasn't harmless, though. It turned a slow evening into a stopped one. So it goes on the repair list, just not at the top.

### The root cause

**Every small action went through one shared place in the database.**

It happened twice, in two forms:

1. **One hot row.** Each cut, anywhere in India, changed the same row. A row is a queue for one. At 3.6 ms for each change, 278 cuts a second is the end.
2. **One long road.** Each move made a trip to the database, only so that the next server could find the match again. At 40,000 trips a second, that road is full.

The first one stopped the evening. The second one would have stopped the next. A bigger machine makes neither of them go away, because the problem isn't power. **It's waiting.**

The database is a wonderful place to keep things. The game had used it as a place to *meet*.

## 5 · The better shape

### Phase A · Stop the pain

This was done on Friday evening, between 18:52 and 20:10.

| Action | Side effect |
|---|---|
| Each game server counts cuts in memory and writes the row once in ten seconds | The top list is up to ten seconds old. If a server dies, ten seconds of its cuts are missing |
| The top list gets its own 40 connections; the moves keep the other 600 | A slow list can't freeze the kites any more. There's one more setting to look after |
| The app waits longer after each failed try, with a random part | After a real short fault, some players wait a few seconds more |
| A waiting page with a practice kite opens at 75,000 players, because saves get slow there | 225,000 people don't get a real sky tonight |

"Seventy-five thousand," says Emma at 22:00. "I should be sad. But this morning I'd have taken it." Somebody in Ahmedabad has tied the chalk to a longer string.

### Phase B · Change the shape

The next festival is Basant Panchami, the start of spring, on 11 February. That's 27 days. The rules of the game stay as they are. Only the place where the live data lives will change.

**1. One owner for each sky.**

A match becomes a virtual actor. The studio already writes C#, so the team takes Orleans, where an actor is called a **grain**.

```csharp
public interface ISkyGrain : IGrainWithStringKey
{
    Task<SkyView> Move(string playerId, int moveNo, string kind);
}

public sealed class SkyGrain(
    [PersistentState("sky", "skies")] IPersistentState<SkyState> sky,
    IResultOutbox results) : Grain, ISkyGrain
{
    private bool _changed, _sent;

    public override Task OnActivateAsync(CancellationToken ct)
    {
        this.RegisterGrainTimer(Snapshot, new GrainTimerCreationOptions
        {
            DueTime = TimeSpan.FromSeconds(5),
            Period  = TimeSpan.FromSeconds(5)
        });
        return Task.CompletedTask;
    }

    public async Task<SkyView> Move(string playerId, int moveNo, string kind)
    {
        if (sky.State.Apply(playerId, moveNo, kind)) _changed = true;   // false: seen before
        if (sky.State.IsOver && !_sent)
        {
            await results.Add(sky.State);             // lasting queue, key = sky id
            _sent = true;
            await Snapshot(CancellationToken.None);   // so a finished match stays finished
        }
        return sky.State.View();
    }

    private async Task Snapshot(CancellationToken ct)
    {
        if (!_changed) return;
        await sky.WriteStateAsync(ct);
        _changed = false;
    }
}
```

- There's no lock in this code. The grain handles one call at a time, so two moves can't mix.
- `Apply` returns false for a move number it has seen. So a second try is harmless.
- If the queue fails, `_sent` stays false. The phone tries again, and so does the result.
- The snapshot goes to a store that is split by sky id. 50,000 skies, each saved every 5 seconds, are 10,000 small writes a second, spread over many keys. None of them is hot.
- While a snapshot is being written, new moves wait in the mailbox. So this store must be quick, with a short time limit.

**2. Split the hot list, and put it together later.**

A single "top scores" actor would be the same old row with a modern name: 2,778 messages a second for one owner. So the count is split into 64 **tallies**. Each player always belongs to the same tally.

```python
import heapq, zlib
from collections import Counter

class Tally:
    """Owns the scores of one slice of the players. Only one worker uses it."""
    def __init__(self):
        self.cuts, self.seen = Counter(), set()

    def add(self, cut_id: str, player: str) -> None:
        if cut_id not in self.seen:          # the same cut may arrive twice
            self.seen.add(cut_id)
            self.cuts[player] += 1

    def top(self, n: int = 100):
        return self.cuts.most_common(n)

def tally_for(player: str, tallies: list) -> Tally:
    return tallies[zlib.crc32(player.encode()) % len(tallies)]   # same player, same tally

def board(tallies: list, n: int = 100):
    lists = (row for t in tallies for row in t.top(n))
    return heapq.nlargest(n, lists, key=lambda row: row[1])
```

- Each tally gets about 43 cuts a second. That's an easy life.
- Every 2 seconds, each tally sends its best 100 to the board. The board gets 32 messages a second.
- The result is exact, not a guess. Each player lives in one tally, so the best 100 of India must be among the best 100 of the tallies.
- In a real tally, `seen` must forget old cuts, or the memory grows all evening.

**3. Save finished matches a little later.**

At full load, 556 matches end each second. Each result goes into a lasting queue. A writer takes 100 at a time, so the old database sees about 6 inserts a second.

```sql
INSERT INTO match_result (sky_id, winner_id, cuts, ended_at)
SELECT sky_id, winner_id, cuts, ended_at
FROM   incoming_batch
ON CONFLICT (sky_id) DO NOTHING;     -- the same result twice changes nothing
```

The database now has a quiet job: history, money, prizes. It has never looked so relaxed.

**4. Write down what may be lost.**

Shweta makes this table, and Emma signs it. It's the most important page of the project.

| Data | Lives in | If a machine dies |
|---|---|---|
| A move | Memory, snapshot every 5 seconds | Up to 5 seconds are played again |
| A finished result | The queue, before the winner sees it | Nothing is lost |
| The top list | Memory of the tallies | It's counted again from saved results, in about a minute |
| A bought kite or a prize | The database, at once | Nothing is lost |

Money doesn't use the new shape at all. A purchase is still a boring transaction, and boring is best there.

**5. People who watch aren't players.**

In the first load test, a film star plays an exhibition match. 40,000 robots watch, and each one asks the sky for a new picture. That one sky freezes, while 49,999 others are fine. It's a **hot actor**.

So the sky sends one picture a second to a shared channel, and the watchers read there. The sky now talks to six players and one channel. It doesn't know that it's famous.

> **Wait, why this?** Rohan asks: *"Why don't we copy all skies to all machines? Then every machine can answer everything!"*
>
> **Reasons:**
> - One move needs one sky. Copies on the 11 other machines help nobody, and each move would have to travel there.
> - With one owner, there's never a question about who's right. With many copies, two players can cut each other's kite in the same moment, and both win.
> - All skies together need only 50,000 × 4 KB = 200 MB. The problem was never the size.
>
> *When the other option is better:* when each request needs the same small data and it's read much more than changed, such as price rules or a seat map. Then a copy on every unit is right.

### The design after

This is how Patang Live looks on 11 February.

```mermaid
flowchart TD
  phone["Players"]
  fans["Watchers"]
  gate["Gateway<br/>waiting page at the limit"]
  sky["Sky actors<br/>one for each match<br/>on 12 machines"]
  snap["Snapshot store<br/>split by sky id"]
  chan["Picture channel<br/>one a second"]
  tally["64 tally actors"]
  board["Board actor<br/>top 100"]
  queue["Lasting queue<br/>of results"]
  db["Database<br/>history, prizes, money"]
  phone --> gate --> sky
  sky -- "every 5 s" --> snap
  sky --> chan --> fans
  sky -- "each cut" --> tally
  tally -- "every 2 s" --> board
  sky -- "match over" --> queue
  queue -- "100 together" --> db
```

- No arrow goes from a player to the database, except when someone buys a kite.
- Ten machines are enough for 300,000 players. Twelve are running, so two can fail.

And this is the life of one sky. A machine can die at any moment, so that's part of the drawing.

```mermaid
stateDiagram-v2
  [*] --> Asleep
  Asleep --> Waking: first message
  Waking --> Playing: snapshot loaded
  Playing --> Playing: one move at a time
  Playing --> Lost: machine dies
  Lost --> Waking: next message, other machine
  Playing --> Finished: last cut
  Finished --> Asleep: result is in the queue
```

### Did it work?

First come the robots, then the people. These are the results, with the old design beside them.

| Measure | Friday, 18:30 | Test with 300,000 robots |
|---|---|---|
| Players at the same time | 30,000, then frozen | 300,000 |
| A move is seen by all six, 95 of 100 | 4.8 s | 0.085 s |
| Work for the main database | 15,000 saves a second | 6 batches a second |
| Age of the top list | Exact, when it worked | Up to 3 seconds |
| One machine switched off | No effect | 4,167 skies stop for 9 seconds, then go on |

On Basant evening, 214,000 people play at the same time. The slowest minute stays under 0.1 seconds. Emma sends one photo: her whole team, on the roof, with real kites.

Some things got worse, and Suresh reads them aloud so that nobody forgets.

- In a quiet month, the bill is 35% higher. Twelve small machines and a snapshot store cost more than the old set.
- A release needs care. Old machines must finish their matches first. That takes about 90 seconds.
- Finding a fault is harder. "Where is sky 4418 now?" is a new question, and the on-call person needs a tool for it.
- Five people had to learn to think in messages. Two of them still dream about mailboxes.

## 6 · Same shape, five other places

The kites are gone, but the question stays: who owns the live data, and what may be lost?

### Scenario 1 · Start-up: the car auction

A start-up sells used cars in live auctions. In the last ten seconds, 900 people bid on one car. In the old system they fought for one row, and two buyers saw "you've won".

An actor for each car fits very well. Bids arrive in one mailbox, one after another. There's always one highest bid and one end time, and nobody needs a lock.

But a bid is a promise about money. So you change one rule: the actor saves each *accepted* bid before it answers. That costs some milliseconds, and it's right. Bids that are too low are refused from memory, and they are most of the 900.

Watch the famous car. Thousands look at it, so send the price through a channel. Also decide what happens if the machine dies in the last ten seconds. Here, the auction gets 30 extra seconds.

### Scenario 2 · Factory: twelve hundred looms

A weaving mill has 1,200 looms, and each loom sends 10 readings a second. The supervisor wants a live wall screen and an alarm when a thread breaks. That's 12,000 readings a second. The first version saved every reading and then asked the database, "Is anything wrong?"

Give each loom one actor. It remembers the last minute, knows its own normal values, and speaks only when something changes. The wall screen reads the actors. The database gets one summary per loom each minute, which is 20 rows a second.

The change here: this can run on two computers in the mill, without any cloud. If the internet is down, the alarm still works.

Watch the word "live". If a loom is silent, its actor still shows the last value. So add a timer: "no news for 5 seconds" is news too.

### Scenario 3 · Bank: the savings society

A cooperative society has 60,000 members and wants a new system for savings accounts. A young engineer proposes an actor for each account. It sounds perfect: one owner, one message at a time, no locks. The kites did it!

It looks right, and it's wrong here. The society has 3,000 payments *a day*. In office hours, that's one every ten seconds. No row will ever be hot. A transfer touches two accounts at once, and two actors would need a careful conversation where one plain transaction does it alone. The auditor wants reports over all accounts, which actors are bad at.

The better choice is a [modular monolith](#atl-c04) with one good database. A transfer is one transaction with two rows. Watch the real risks instead: rights, audit and backups. If one account gets hot someday, such as a donation account after a flood, solve that one account.

### Scenario 4 · Media: two million hearts

A sports site shows cricket with a heart button. In a final, two million people press it like small drums, up to 90,000 hearts a second. The number on the screen must rise nicely. Nobody will ever count it by hand.

So this is a space-based design with a very relaxed rule about loss. Each of 30 servers counts in memory and sends its sum every second. One small service adds the 30 sums. The database gets one number each minute.

What changes: you don't need actors, message keys or snapshots. If a server dies, some hearts are lost, and that's fine. Write this down, because next year somebody will use the same counter for votes, and then it's *not* fine.

Watch the phones, too. Let the app collect taps for a second, and send "7 hearts" once.

### Scenario 5 · Small team tool: the shared drawing board

A company of 70 people has an internal drawing board for meetings. Up to 12 people draw on one board. Each line was saved in the database and loaded again by the others every second. It felt slow and jumpy.

The shape fits in its smallest form. One process keeps the open boards in memory, one object for each board. Lines go to the others at once. Every 5 seconds, the changed boards are saved.

What you change: no cluster, no framework, no grid. It's a dictionary, a lock for each board and a timer. That's about 200 lines of code. Boring is best here.

Watch the restart. When you release a new version, save all boards first, then stop. If one day you need a second server, send each board always to the same server. That's the first step on the road to actors.

## 7 · A new page in the Atlas

**Friday, 19 February, 15:30. Naksha House.**

Emma has come back, this time with a normal train and a clean nose. She has brought a real kite for the wall and the piece of pink chalk.

"How's the blackboard?" asks Sunita.

"Better. Everybody has their own little paper now. Every ten minutes, one person walks to the board and writes for all." She smiles. "Nobody has pulled anybody's nose since January."

Nisha opens the Atlas and Rohan writes, slowly and very neatly.

"So," he says, "should live data stay in memory? It depends."

*Clink.* He doesn't even look up. He has the rupee ready in his other hand.

"I can finish it," says Emma. "It depends on two things. How many people change the same thing at the same moment, and what one lost second costs. If it's a few people, use the database and go home early. If it's thousands and a lost second costs nothing, use memory. If a lost second costs money, save first and answer after."

The jar gets nothing. Suresh bows a little.

The new page says:

> **Space-based and actors.** For many small changes at the same moment. Give each thing one owner. Answer from memory, save behind. Costs: hard tests, careful releases, and a written answer to "what may we lose?" Don't use it because it's exciting. *A row is one piece of chalk.*

Sunita fixes the pink chalk next to the page with a pin.

In that moment, a cheerful voice comes up through the floor, from the bicycle shop. *"Payment received! Forty rupees!"* It's the little speaker box that stands beside the till. Suresh loves it. He says it's the only system that always tells him the truth.

"The man who makes those boxes comes at half past four," says Sunita. "He has 800,000 of them. He wrote that everything he owns is doubled, so nothing can happen to him."

Nobody says anything.

"I know," says Sunita. "That's why I said yes."

**→ Next: [Chapter 10 · The ship with twelve rooms](#atl-c10)**

## When to choose it, and when not

Use this table before you fall in love. Most systems belong in the right column.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Load | Sudden waves, ten times normal or more | Steady: [modular monolith](#atl-c04) with a good database |
| Data | Many people change the same small thing | Many people *read* the same thing: a cache |
| Loss | A few seconds may be lost or repeated | Nothing may be lost: plain transactions |
| Structure | Things are separate: matches, devices, carts | Each action needs many things: service-based |
| Work | Short steps, many a second | Long jobs: [web-queue-worker or batch](#atl-c06) |
| Questions | "What's the state of X now?" | "Show me all X by month": a database or warehouse |
| Team | Has time to learn, test and practise failure | Three people and a date in four weeks: buy or stay simple |

Before you go this far, try the cheap steps in this order:

1. Make the hold time shorter. Do only the one change inside the transaction.
2. Split the hot row into 16 or 64 rows, and add them up when you read.
3. Collect changes in memory for a few seconds, as Emma did in Phase A.
4. Only then move the live data out of the database.

You've outgrown the shape when units talk to each other more than to users, or when a few actors do most of the work. Then split those actors again, or put the talking ones together. If whole regions should fail alone, the next step is [cells](#atl-c10).

## Use it in your own project

On Monday, you don't need a data grid. You need one hour and one query.

1. Ask your database what its connections *wait* for. Save the answer at a busy hour.
2. Look for tables with one row, or one row that everybody changes: counters, "last number", stock of a famous product, settings.
3. For that row, measure the hold time. Divide 1 second by it. Compare it with your next peak.
4. Ask how often each kind of data is saved, and who needs it so often.
5. Write the "what may be lost" table with your product owner. Let them sign it.
6. Switch off one server in a test and see if the table tells the truth.

This decision record is ready to copy.

```markdown
# ADR 9: Live match data stays in memory

## Context
At the festival, 300,000 players make 150,000 moves and 2,778 cuts a second.
One shared score row allows about 278 changes a second, even on 64 cores.
Matches are separate from each other and last 90 seconds.

## Decision
Each match has one owner in memory (a virtual actor).
Scores are counted in 64 parts and put together every 2 seconds.
Snapshots every 5 seconds. Final results go through a lasting queue.
Purchases and prizes stay in normal database transactions.

## Consequences
Good: moves don't wait for the database; load grows with machines.
Bad: up to 5 s of moves can be lost; releases must let matches finish;
quiet months cost 35% more; on-call needs a tool to find a match.

## We look again when
a normal evening stays under 5,000 players for six months,
or one match has more than 50 players.
```

This check guards the first rule. It gives the game a database that shouts when someone touches it.

```python
class NoDatabase:
    def __getattr__(self, name):
        raise AssertionError(f"a move touched the database: {name}")

def test_a_move_never_touches_the_database():
    sky = new_sky(db=NoDatabase())
    for n in range(1, 101):
        play(sky, player=f"p{n % 6}", move_no=n, kind="pull")
    play(sky, player="p1", move_no=1, kind="pull")     # the same move again
    assert sky["moves"] == 100
```

These tools can help. Names and limits change, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Actors | Orleans on Container Apps or Kubernetes, Durable Entities | Orleans, Dapr, Apache Pekko, Erlang | One process, a dictionary, a lock for each key |
| Shared fast memory | Azure Managed Redis | Redis, Valkey, Apache Ignite, Hazelcast | Memory in one server |
| Top list | Sorted set in Redis | Sorted set in Redis or Valkey | A query with an index, stored for ten seconds |
| Snapshot store | Cosmos DB, Table Storage | Cassandra, PostgreSQL split by key | One table, one row for each thing |
| Data pump | Event Hubs, Service Bus | Kafka, RabbitMQ | An outbox table and a small loop |

> **Why Cosmos DB for the snapshots, and not Azure SQL?** 50,000 skies save themselves every five seconds. That's 10,000 writes a second, and each one is a whole document with its own key. Cosmos DB spreads the keys over many partitions by itself. In one SQL database, one server takes all of them. **I'd change when** a snapshot every minute is enough, or the results need joins and reports. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

Redis is fast, but it isn't magic. With its change log on and the usual setting, a crash can lose about one second of writes. With snapshots only, it can be minutes.

## In plain English

Think of a wedding kitchen with one salt pot.

There are 40 cooks. The salt pot stands on a shelf at the end of the room, because the head cook wants to know exactly how much salt is left. Each time a cook needs salt, he walks to the shelf, waits, takes some, and writes it in a small book.

With three cooks, it's a lovely system. With 40, there's a queue for salt, and the rice burns. The owner buys a bigger kitchen. Now there are 40 cooks in a bigger room, in the same queue.

So each cook gets a small bowl. In the evening, a boy goes round, looks in the bowls, and writes in the book. The book is a little late, and dinner is on time.

**Where this example does not fit:** if a bowl falls down, you lose some salt, and you can see it on the floor. If a server dies, you see nothing. That's why you must know before the evening how much one bowl may hold.

## How to use this in an interview

The question often sounds like this: **"Design a live leaderboard"** or "Design a multiplayer game." Many people start to draw Redis at once. Start with the hot data.

**Things to say:**

1. "First I look for data that many users change at the same moment. A row is a queue for one, so its limit is one second divided by the hold time."
2. "I give each match one owner, and send all its messages there. So I don't need locks."
3. "I split the counter, and put the parts together every few seconds. How old may the list be?"
4. "I answer from memory and save behind. Here's my table of what can be lost."
5. "Payments stay in a normal transaction. I don't use one shape for everything."

| Red flag | Strong answer |
|---|---|
| "We'll take a bigger database." | "Is it busy, or is it waiting? CPU at 11% means waiting." |
| "We'll put a cache in front." | "That helps reads. These are writes to one key." |
| "Actors never lose messages." | "They can. So the sender tries again, and each message has a number." |
| "In memory is always faster, so we use it everywhere." | "Where may we lose five seconds? Only there." |

**The follow-up question:** *"Two machines both think that they own the same match, after a network fault. What happens?"*

A strong answer: "It can happen for a short time, so I plan for it. Each snapshot carries a version. When the second owner saves, the store sees an old version and refuses. That owner then stops, and the next message wakes the match again from the good snapshot. The final result has the match id as its key, so it's saved only once."

## Check your understanding

1. **The database machine became four times bigger, and the limit rose by only 11%. Why?**

<details><summary>Answer</summary>

More cores do more work at the same time. A locked row allows only one change at a time. The hold time went from 4.0 to 3.6 ms, so the limit went from 250 to 278 changes a second.

</details>

2. **One update holds a row for 5 ms. How many updates a second can the row take, and what can you do first?**

<details><summary>Answer</summary>

1,000 ÷ 5 = 200 a second. First make the transaction shorter. Then split the row into several rows, or collect changes in memory and write them together.

</details>

3. **Why does an actor need no lock?**

<details><summary>Answer</summary>

It's the only one that touches its data, and it finishes one message before it starts the next. The mailbox puts the messages in a line.

</details>

4. **Which shape would you pick, and why? A chess site has 40,000 games at the same time. Each player moves about every 20 seconds, and no move may be lost.**

<details><summary>Answer</summary>

40,000 games × 2 players ÷ 20 seconds = about 4,000 moves a second, spread over 40,000 rows. A normal web app with a good database can do this, and it saves each move at once. Actors are possible for clocks and live pictures, but save each move before you answer. Start simple and measure.

</details>

5. **Which shape would you pick, and why? A company has 300 lifts. Each sends its state every second, and a control room wants alarms.**

<details><summary>Answer</summary>

One actor for each lift is a natural fit: separate things, small state, a timer for silence. But 300 messages a second is little. One process with 300 objects in memory is enough. The idea is the same, without the cluster.

</details>

6. **Which shape would you pick, and why? An online shop wants to sell 500 phones at noon, and 200,000 people wait.**

<details><summary>Answer</summary>

The stock of one phone is hot data. Give it one owner in memory that hands out 500 places. Then save each reservation before the buyer sees "yes", because it's money. Everybody else gets a quick "sold out" from memory. The [flash-sale case](#sd-case-flash-sale) shows the whole design.

</details>

7. **In the load test, one sky froze while 49,999 were fine. What was it, and what was the repair?**

<details><summary>Answer</summary>

A hot actor. 40,000 watchers asked one sky for pictures. The sky now sends one picture a second to a channel, and the watchers read there.

</details>

8. **Why is a result put in the lasting queue *before* the winner sees it?**

<details><summary>Answer</summary>

If the machine dies after the screen says "you've won", the win must still exist. What you've promised to a person, you must already have saved.

</details>

## Key takeaways

- **A row is a queue for one.** Its limit is one second divided by the hold time, on any machine.
- **Busy and waiting look the same from outside.** Low CPU and many active connections mean waiting.
- **Give each live thing one owner.** Then you need no locks, and nobody argues about the truth.
- **Split what's hot, put it together later.** A list that's three seconds old is fine for people.
- **Save behind, but write down what may be lost.** Let the business sign that page.
- **There's always a second queue behind the first.** Look for it before you celebrate.
- **Most systems don't need this.** Try the four cheap steps first.

## What next?

- **Next chapter:** [The ship with twelve rooms](#atl-c10). A man has doubled everything, and still one small file makes 800,000 boxes silent.
- **Go deeper on this site:**
  - [Concurrency, locks and deadlocks](#db-concurrency), for what happens inside the database.
  - [Global flash-sale checkout](#sd-case-flash-sale), the same hot data with real money.
  - [Distributed caching](#sd-caching), when many people read and few people change.
  - [The outbox](#messaging-outbox), for results that must not get lost on the way.
- **Talk about it with your team:**
  - Which row in our system is a piece of chalk on a string?
  - If we lost the last five seconds of everything, who'd call us first?
- **Map of the course:** [The Architecture Atlas](#atl-story)

## Sources

- GigaSpaces, Space-based architecture: https://docs.gigaspaces.com/16.3/overview/space-based-architecture.html
- Wikipedia, Space-based architecture: https://en.wikipedia.org/wiki/Space-based_architecture
- Richards and Ford, Fundamentals of Software Architecture, 2nd edition: https://nealford.com/books/SAF2e.html
- Microsoft, Orleans overview (virtual actors): https://learn.microsoft.com/en-us/dotnet/orleans/overview
- Microsoft, Orleans request scheduling: https://learn.microsoft.com/en-us/dotnet/orleans/grains/request-scheduling
- Microsoft, Best practices in Orleans (when it fits, bottleneck grains): https://learn.microsoft.com/en-us/dotnet/orleans/resources/best-practices
- Microsoft, Grain persistence (versions and refused writes): https://learn.microsoft.com/en-us/dotnet/orleans/grains/grain-persistence/
- PostgreSQL, Explicit locking: https://www.postgresql.org/docs/current/explicit-locking.html
- Redis, Persistence: https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/
- Redis, Sorted sets: https://redis.io/docs/latest/develop/data-types/sorted-sets/
