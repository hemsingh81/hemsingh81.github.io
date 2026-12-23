---
title: Triveni Mela · Ch 16 · The healer that hid the wound
track: The AI Chronicles
date: 2026-12-23
summary: The river fair's assistant repairs itself 5,644 times a day, and the team loves it. Then a grandmother with eleven jars of pickle waits on the wrong platform. You'll learn how to build self-healing that has limits and tells the truth.
guess: B
decide: A
---

This chapter is about a system that repairs itself. That sounds like the perfect helper at three in the morning. You'll see how it can also hide the very problem you needed to know about.

## Learning objectives

After reading this page, you'll be able to:

- Build a **self-heal ladder**: check, repair, retry, fall back, do less, hand over to a person.
- Explain why a check from outside beats a system that checks itself.
- Give every healer a limit, called a **heal budget**, so a repeated repair becomes an alert.
- Measure the real age of data, not the age of the copy.
- Use a circuit breaker (a switch that stops calls to a broken part) for feeds, tools and models.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Triveni Mela is a river fair. Millions of visitors will come, and Saarthi will answer their questions about trains, bridges, tents and lost bags.

The team gives Saarthi five **healers**. A healer is a small piece of code that notices a fault and repairs it without a person.

One healer looks after the train timetable. When a new file is broken, it uses the last good copy.

Then the railway changes the file format. Every new file now looks broken, so the healer uses the old copy every five minutes, for **9 days, 5 hours and 40 minutes**. That's 2,660 repairs.

Each repair also gives the old copy a new time stamp. So the freshness check stays green, and nobody is told.

About 33,000 train chats use the old timetable. A grandmother with eleven jars of lemon pickle waits on platform 1. Her train leaves from platform 5.

The fix has five parts:

- A ladder, where each step does less but stays honest.
- A heal budget: three repairs in a row call a person.
- The age of the data comes from the source, and no healer may change it.
- Outside checks compare Saarthi with the real station board.
- Every heal leaves a record, and the team reads the records each week.

This card shows the size of the case in the test weeks.

| Case card | Value |
|---|---|
| Client | Triveni Mela, visitor help for a 45-day river fair |
| Users now | Early visitors, camp builders and volunteers: 24,000 chats a day |
| Users later | Ten million visitors on the biggest night |
| Traffic | 96,000 questions a day, 4 in each chat |
| Model calls | 153,600 a day, 1.6 for each question |
| Target | 95% right answers, reply in 4 s for 95 of 100 questions |
| Monthly AI cost | ₹18 lakh in the test weeks (₹1.8 million, illustrative) |

> **Related tracks:** [Circuit breakers](#sd-resilience/h-circuit-breakers) · [Graceful degradation and fallbacks](#sd-resilience/h-graceful-degradation-and-fallbacks) · [Error budgets: a spending allowance](#sre-slos/h-error-budgets-a-spending-allowance) · [LLMOps telemetry](#llmops-telemetry)

## Words you need

These words come back all through the chapter.

| Word | Simple meaning |
|---|---|
| Self-healing | The system notices a fault and repairs it without a person |
| Healer | One small piece of code that does one kind of repair |
| Feed | A file or stream of data that another company sends again and again |
| Schema | The agreed shape of the data: which fields, with which names |
| Validate | Check that data has the right shape and sensible values |
| Last good copy | The newest version that passed the check |
| Fall back | Use a second choice when the first choice fails |
| Degrade | Do less on purpose, and say so, instead of failing or guessing |
| Heal budget | How many repairs are allowed before a person must be told |
| Circuit breaker | A switch that stops calls to a broken part and tests it again later |
| Source time | When the outside world made the data |
| Copy time | When our system saved the data |
| Outside check | A check that uses a second, separate source of truth |
| Fault drill | Breaking things on purpose, in a safe place, to see what happens |

## Previously on Saarthi

Part 5 ended with a safe women's health line and a very hard deadline.

- On Sakhi Line, the team learned to set each guard by the cost of each kind of mistake.
- They learned to measure every language group, not only the average.
- They now release guards like software, with versions, shadow mode (a silent trial beside the real one) and expiry dates.
- Then Jahnavi Shukla, head of the fair's control room, walked in. The fair opens in 11 weeks.
- She expects ten million visitors on the biggest night. "At three in the morning," she said, "nobody will be free to repair anything."
- So Vaidehi promised an assistant that repairs itself. Then she called the team.

## 1 · The scene and the scale numbers

The fair ground is still half sand and half tents. The first visitors are already here.

**Tuesday evening, 13 days before the opening. The control room of Triveni Mela, on the river bank.**

Forty screens cover one wall. Between them hangs an old round clock with a brass frame.

"I like that clock," says Madhavan. "It's older than me, and it's always right."

A young volunteer called Ganpat is pouring tea. He smiles at the clock, a little shyly. He says nothing.

Jahnavi Shukla wears a steel whistle on a red string. In nineteen fairs she has never blown it. "If I must blow it, I planned badly," she says.

"Show me the self-repair," she says now.

Balram plugs in his phone (3%) and opens a dashboard. "This is my favourite screen in the world. Five healers. If an answer is broken, one repairs it. If a feed is broken, another uses the last good copy. Look."

The screen says: **Heals today: 5,644. Successful: 100%.**

"Five thousand repairs a day," says Jahnavi slowly. "At my home, if the plumber came five thousand times, I'd ask about the pipes."

Balram laughs. Abhimanyu doesn't. He opens his notebook and writes: *But why so many?*

Vaidehi arrives with two journalists. "This," she tells them, "is an assistant that never gets sick!"

These are the numbers on that Tuesday evening.

| Metric | Value |
|---|---|
| Chats | 24,000 a day (chat app, phone line, 60 help kiosks) |
| Questions | 24,000 × 4 = **96,000 a day** |
| Busiest hour | 12% of the day, about 3.2 questions a second |
| Model calls | 96,000 × 1.6 = **153,600 a day** (0.4 to plan, 1.0 to answer, 0.2 to check) |
| Train chats | 15% of chats = **3,600 a day** |
| Timetable feed | 212 trains a day, a new file **every 5 minutes** |
| Healers | 5, all switched on 26 days ago |
| Uptime in the last 9 days | 99.97% |
| Heals in the last 24 hours | 5,644, all marked "successful" |
| Data age on the dashboard | "Timetable: 2 minutes old", green |
| Languages | 8 |

**The business goal.** Jahnavi has 1,100 volunteers for a fair of many millions. Each question that Saarthi answers well keeps a volunteer free for someone who needs a human hand.

Trains matter most. A visitor who misses the evening train waits all night with children and bags.

**Your guess.** Tomorrow, a grandmother will wait on platform 1, and her train will leave from platform 5. Why does Saarthi send her there?

- **A.** The model makes up a platform.
- **B.** It reads an old timetable that looks new.
- **C.** The railway publishes a wrong timetable.

## 2 · The design before it breaks

Here's how a timetable reaches a visitor, and where the healers sit.

```mermaid
flowchart LR
  rail["Railway feed<br/>new file every 5 min"]
  check["Shape check<br/>timetable v1"]
  healer["Feed healer<br/>uses last good copy"]
  store["Timetable store<br/>saved_at = now"]
  saarthi["Saarthi<br/>model and tools"]
  self["Self-check<br/>same model, same data"]
  visitor["Visitor"]
  dash["Dashboard<br/>is saved_at fresh"]
  rail --> check
  check -- "good file" --> store
  check -- "bad file" --> healer
  healer --> store
  store --> saarthi
  saarthi --> self
  self --> visitor
  store --> dash
```

**A train question, step by step:**

1. The railway sends a full timetable file every 5 minutes.
2. A shape check looks for the fields we expect, such as `dep_time` and `platform`.
3. A good file goes into the store. A bad file goes to the healer, which stores the last good copy instead.
4. Saarthi reads the store with a tool and writes an answer.
5. The self-check asks the same model: "Is this answer right?" If the model says no, Saarthi writes it again.

Here's the settings file for the five healers. Look for what is missing.

```yaml
healers:
  json_repair:    { on: broken_output,        do: ask_model_to_fix_it, max_tries: 10 }
  retry:          { on: timeout_or_5xx,       do: try_again,           max_tries: 5 }
  feed_fallback:  { on: feed_shape_wrong,     do: use_last_good_copy }
  self_check:     { on: train_or_route_answer, do: ask_model_if_right }
  restart:        { on: memory_above_85_pct,  do: restart_worker }
log_level: info
```

- `feed_fallback` has no limit at all.
- Nothing here ever tells a person.
- All heals go to the "info" log. That's the log nobody reads.

And this is the simple code that will cause the trouble.

```python
def refresh_timetable() -> None:            # runs every 5 minutes
    raw = fetch_feed("rail-timetable")
    try:
        table = validate(raw, schema="timetable_v1")
    except BadShape:
        table = read_last_good_copy("timetable")    # the healer
        log.info("healed feed=rail-timetable")
    save("timetable", table, saved_at=now())        # an old copy gets a new time stamp

def timetable_is_fresh() -> bool:           # the dashboard uses this
    return now() - read_saved_at("timetable") < minutes(15)
```

- The healer does its job well. Visitors never see an error.
- The last line of `refresh_timetable` runs for good files **and** for old copies.
- So `saved_at` says when we saved the file. It doesn't say how old the timetable is.

## 3 · The mistake and the war room

Every healer works as designed. That's what makes this one so hard to see.

### The mistake

Balram and Abhimanyu wrote the healers in week 3. Their choices were sensible.

- **Using the last good copy is a normal, good idea.** A timetable that's five minutes old is far better than an error page.
- **The railway feed often had small faults.** About once a day, one file was cut in the middle. The next one was fine.
- **Low-level logs keep alerts quiet.** On Sakhi Line, too many alerts had made people tired. Nobody wanted that again.
- **The freshness check existed.** Someone had thought about old data and built an alarm for it.

Each choice was fine for a fault that lasts five minutes. Nobody asked: *what if it lasts nine days?*

The change itself wasn't a secret. The railway had announced the new format six weeks earlier. The email went to a shared mailbox called `feeds-info`. It had 61 unread messages.

### Live incident timeline

The first rows happen long before anyone feels the trouble.

| Time | Event |
|---|---|
| Mon 02:00, 21 days before opening | The railway starts its fair timetable, in format v2. 38 trains get a new time or platform. 46 special trains are added. |
| Mon 02:00 | The shape check rejects the file: `dep_time` is missing. The healer stores the old copy. First silent heal. |
| Mon to next Tue | One heal every 5 minutes. All screens stay green. |
| Tue 20:40 | Shanti-ji, a grandmother, asks Saarthi about the morning train to Banaras. Saarthi: "06:50, platform 1." |
| Wed 06:25, 12 days before opening | The train leaves from platform 5. She's on platform 1 with her grandson and eleven jars of lemon pickle. |
| Wed 07:05 | Ganpat, on station duty today, finds them. He asks Saarthi himself: "06:50, platform 1." |
| Wed 07:12 | Ganpat calls the control room. |
| Wed 07:18 | Balram joins. Every check is green. |
| Wed 07:26 | Ganpat reads 20 trains from the station board. Saarthi is wrong on 4. |
| Wed 07:31 | The team must choose a first action. |
| Wed 07:35 | The healer runs one last time. That's heal number 2,660. |
| Wed 07:40 | The feed healer is switched off for the timetable. Answers now say how old the data is. |
| Wed 08:40 | Volunteers finish typing the new timetable by hand. |
| Wed 10:30 | The program can read format v2. Real data flows again. |

**Effect:** 33,000 train chats used the old timetable. About 5,940 got a wrong time or platform. Another 1,650 asked about a special train and heard "there's no such train". The station desk confirmed 61 missed trains.

Nobody was hurt. But 61 families had a long and boring day.

### The war room

This is the chat from that Wednesday morning, a little shortened.

```plaintext
#mela-warroom                                          Wednesday

jahnavi.shukla    07:14  Ganpat is at the station. A grandmother missed the Banaras train.
                         Saarthi told her 06:50, platform 1. It left at 06:25 from platform 5.
jahnavi.shukla    07:15  My wall clock says 06:50 now. So has it left or not?
ganpat            07:16  Madam, please don't trust that clock today. I'm not there.
jahnavi.shukla    07:16  What do you mean, you're not there?
balram.chauhan    07:18  I'm in. phone 3%. all feeds green. timetable 2 minutes old
abhimanyu.tiwari  07:19  maybe the model made up the platform?
sulochana.d       07:20  One wrong answer tells us little. How many? Give me twenty.
ganpat            07:26  I read 20 trains from the board. Saarthi is wrong on 4.
sulochana.d       07:27  Sixteen out of twenty. In my school that's not a train service.
madhavan.kurup    07:28  green everywhere and wrong everywhere. I don't like that pair
arundhati.sen     07:28  who says it's 2 minutes old?
balram.chauhan    07:29  our own save time
arundhati.sen     07:29  so we ask the witness if the witness is honest
balram.chauhan    07:30  heal log, feed_fallback... oh
balram.chauhan    07:30  2,658 heals since last Monday. all "successful"
kamlesh.agrawal   07:31  "2,658 times it fell / and 2,658 times it told nobody"
madhavan.kurup    07:31  Kamlesh, please. options, quickly
vaidehi.rathore   07:32  I told two journalists last night that it never gets sick
sulochana.d       07:32  It was sick. It just had good manners.
jahnavi.shukla    07:33  Where's the grandmother now?
ganpat            07:33  With me. Next train is 09:10, platform 3. I looked with my own eyes.
                         She gave me a jar of pickle.
```

### You decide

It's 07:31. About 150 people an hour ask about trains. You know that the timetable is old, but you don't know the new times yet. What do you do first?

- **A.** Stop only the timetable healer. Make Saarthi say how old its data is, and send people to the station board or the enquiry desk.
- **B.** Keep everything running, and hurry to teach the program the new format.
- **C.** Switch off all five healers, so that nothing can hide any more.

Choose before you open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is what the team did. Visitors get less, but what they get is true. The other four healers keep working while the team repairs the real fault. The cost is a busy enquiry desk, so somebody must warn the desk first.

**B.** The new code needs three hours. In that time about 450 more people get times from an old page. Some of them are already walking to the wrong platform.

**C.** The hiding stops, but so does every useful repair. Around 3,072 broken outputs a day now reach visitors as error messages. You've swapped one quiet problem for many loud ones, twelve days before the opening.

The rule behind A: **when you can't be right, be honest quickly.** Then repair.

</details>

## 4 · Live debugging

The team now needs proof, not a feeling. They follow one wrong answer back to its source.

### Step 1 · Follow one answer

Balram opens the trace (the saved steps) of Shanti-ji's chat from Tuesday evening.

```plaintext
trace 7f31  Tue 20:40:12  lang=hi  channel=kiosk-22
  1 plan        "needs train time"                       0.4 s
  2 tool        get_train(to="Banaras", when="morning")  0.1 s
      result    dep=06:50  platform=1  data_age="2 min"
  3 answer      "Your train leaves at 06:50 from platform 1."
  4 self_check  "Is the answer right?"  ->  yes, confidence 0.97
```

Saarthi said exactly what the tool gave it. The self-check agreed, very sure of itself.

### Step 2 · Compare with the real world

Ganpat stands under the station board and reads 20 trains aloud. Sulochana marks them like an exam.

| Compared with the station board | Trains |
|---|---|
| Same time and same platform | 16 |
| Wrong time or wrong platform | 4 |
| On the board, but unknown to Saarthi | 5 more special trains |

Four wrong out of 20 is 20%. That's a small sample, so the true share may be higher or lower. It's still enough to act.

### Step 3 · Ask how old the data really is

Every file has a line inside it that says when the railway made it. Our store threw that line away. Abhimanyu reads the saved copies instead.

```sql
SELECT content_hash,
       MIN(saved_at)  AS first_saved,
       MAX(saved_at)  AS last_saved,
       COUNT(*)       AS times_saved
FROM   timetable_history
WHERE  saved_at >= now() - INTERVAL '10 days'
GROUP  BY content_hash
ORDER  BY last_saved DESC
LIMIT  2;

 content_hash | first_saved | last_saved | times_saved
--------------+-------------+------------+------------
 c9d1…        | Mon 01:55   | Wed 07:35  |       2,661
 77ab…        | Mon 01:50   | Mon 01:50  |           1
```

A content hash is a short code made from the whole file. The same hash means the same file. In nine days, the timetable never changed once.

"A real timetable changes a little every day," says Madhavan. "Trains run late. Nothing in life is this still."

- Before Monday, the hash changed 60 to 90 times a day.
- After Monday, it changed zero times.
- One of the best alarms in the world is simple: *this number has stopped moving*.

(The first row counts one good save at 01:55 and then 2,660 heals.)

### Step 4 · Look at heals, one healer at a time

The dashboard shows one total. Balram splits it.

| Healer | Heals a day before | Heals a day now | Change |
|---|---|---|---|
| `json_repair` | 3,072 | 3,072 | none |
| `retry` | 1,500 | 1,500 | none |
| `self_check` (rewrites) | 770 | 770 | none |
| `feed_fallback` | 1 | **288** | 288 times more |
| `restart` | 14 | 14 | none |
| **Total** | **5,357** | **5,644** | 5% more |

The total moved by 5%. Nobody can see that on a graph. One row moved by 288 times, and it was hidden inside the total.

This chart shows the feed healer alone. A child could find the bad day.

```mermaid
xychart-beta
  title "Timetable heals each day"
  x-axis ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]
  y-axis "Heals" 0 --> 300
  bar [1, 1, 264, 288, 288, 288, 288]
```

- On Monday there were 22 hours left after 02:00, so 22 × 12 = 264 heals.
- After that it's 288 a day, which is every single file.

### Step 5 · Open the raw file

At last, someone looks at what the railway is sending.

```json
{
  "format": "timetable_v2",
  "made_at": "Wed 07:35",
  "trains": [
    { "to": "Banaras",
      "departure": { "planned": "06:25", "expected": "06:25" },
      "platform": "5",
      "special": false }
  ]
}
```

The file is healthy and full of good data. Only its shape is new: `dep_time` became `departure.planned`. Our check saw a stranger and closed the door, 2,660 times.

### Step 6 · Prove it with a switch

In the test copy of the system, Abhimanyu changes one thing at a time.

| Test | Freshness check | Shanti-ji's train |
|---|---|---|
| Healer on, old reader | green | 06:50, platform 1 (wrong) |
| Healer off, old reader | **red after 15 min** | "I can't read the timetable" |
| New reader for v2 | green | 06:25, platform 5 (right) |

With the healer off, the old alarm works and shouts within 15 minutes. The healer didn't break the train service. It switched off the only alarm.

### Red herring: "The model made up the platform"

This was the first idea, and a fair one. Models do invent details.

The proof against it: Abhimanyu took 200 wrong train answers. In **200 of 200**, the time and platform were exactly what the tool had returned. The model repeated bad data perfectly. **Ruled out.**

### Red herring: "The answer cache is serving old replies"

A cache keeps ready answers to save time. After the wedding cache trouble in Part 1, everyone looked at it.

The proof against it: cached train answers live for 60 seconds. Balram switched the cache off for ten minutes. The same wrong times came back, freshly made. **Ruled out.**

### The root cause

**A healer replaced broken data with old data and gave it a new time stamp. So a repair that should last minutes lasted nine days, and every alarm believed it.**

Four things worked together:

1. The healer had no limit. Repair number 2,660 was treated like repair number 1.
2. A heal was counted as a success, not as a sign of illness.
3. The freshness check read our own save time, not the source time.
4. The self-check asked the same model about the same data. It said yes to 32,736 of 33,000 train chats, which is 99.2%.

Point 4 matches research. One study found that models can't reliably correct their own reasoning [without feedback from outside](https://arxiv.org/abs/2310.01798). If two readers share one wrong page, they'll agree.

At noon Ganpat came back to the control room. Jahnavi was standing under the brass clock.

"It loses 20 minutes a day, madam," he said. "Every morning at five I push it forward. I've done it for 26 days."

"Why didn't you tell me?"

"You were busy. It looked right after I pushed it."

Jahnavi looked at the clock, then at Balram, then at the clock again. "So you were its healer," she said. "And I never knew that my clock was ill."

## 5 · The two-phase fix

First the team stops giving old times. Then they change what the word "heal" means.

### Phase A · Stop the bleeding

Each quick action helps, and each one creates a new small problem.

| Time | Action | Side effect it creates |
|---|---|---|
| 07:40 | Switch off `feed_fallback` for the timetable. Saarthi says: "My timetable is 9 days old. Please check the board or enquiry counter 3." | The enquiry desk gets 150 more people an hour |
| 07:50 | Six volunteers type the 84 changes (38 changed trains, 46 specials) into a form | Typed data has typing errors. A second reader finds 2 |
| 08:40 | The typed timetable goes live, with the label "typed at 08:40" | It gets old from the first minute. Someone must keep it up to date |
| 09:10 | A message goes to 1,120 people who asked about a train that hasn't left yet | 340 of them reply with questions, so volunteers must answer |
| 10:30 | The program can read format v2, and the typed table is removed | The new reader was tested for only one hour |
| 11:00 | Every heal is now posted in the team chat | 235 messages an hour. Nobody can read them |

At 11:09 Balram's phone dies. It has received 35 heal messages in nine minutes.

"First we heard nothing," he says, borrowing a charger. "Now we hear everything. It's the same thing."

### Phase B · The permanent fix

This takes seven days. The work has five parts.

**1. The self-heal ladder.** Each fault climbs a ladder of six steps. Each step gives the visitor a little less, and tells the truth about it.

| Step | What happens | Example: timetable | Limit |
|---|---|---|---|
| 1. Check | Look at shape **and** meaning | Fields exist, times are valid, trains between 150 and 350 | every file |
| 2. Repair | Fix a small, known fault | Remove a cut last line, if at least 98% of trains remain | 1 try |
| 3. Retry | Try again with growing waits | After 5, 15 and 45 seconds | 3 tries |
| 4. Fall back | Use the last good copy, and show its age | "Times from 07:10, 25 minutes ago" | copy at most 60 minutes old |
| 5. Do less | Give no times, but help in another way | "I don't have today's times. The board and counter 3 do." | until a person acts |
| 6. Hand over | A person gets a clear ticket | What broke, since when, what was tried | answer in 15 minutes |

The old design had only steps 3 and 4, and step 4 had no end.

This picture shows how a fault moves up the ladder.

```mermaid
flowchart TB
  file["New file arrives"]
  check{"Shape and meaning ok"}
  live["Use it<br/>keep the source time"]
  repair["Repair or retry<br/>small limits"]
  old{"Last good copy<br/>under 60 min old"}
  copy["Use the copy<br/>and say its age"]
  less["Do less<br/>send to board or desk"]
  person["Ticket to a person"]
  record["Heal record"]
  file --> check
  check -- "yes" --> live
  check -- "no" --> repair
  repair -- "worked" --> live
  repair -- "failed" --> old
  old -- "yes" --> copy
  old -- "no" --> less
  less --> person
  repair --> record
  copy --> record
  record -- "budget used up" --> person
```

- Good data takes the short path on the left.
- Every repair writes a record, even when it works.
- A person is called in two ways: the ladder ends, or the budget runs out.

**2. The heal budget.** A budget says how much healing is normal. Above it, a person hears about it.

The code wraps every healer, so no healer can forget.

```python
def heal(name: str, cause: str, action, budget) -> object:
    result = action()                                   # do the repair
    write_heal_record(name=name, cause=cause, at=now(), worked=result.ok)

    streak = heals_in_a_row(name)                       # without one good run between
    today  = heals_today(name)

    if streak >= budget.in_a_row:                       # same wound, again and again
        page_person(name, f"{streak} heals in a row, cause: {cause}")
    elif today >= budget.per_day:                       # many small wounds
        open_ticket(name, f"{today} heals today, budget {budget.per_day}")
    return result
```

- `in_a_row` finds one long illness, such as the timetable.
- `per_day` finds a slow change, such as more and more broken outputs.
- The healer still repairs. The budget only decides who's told.
- `page_person` joins repeated calls for the same cause into one, so nobody's phone rings every five minutes.

These are the budgets for the first week of the fair.

| Healer | Normal day | Ticket | Call a person |
|---|---|---|---|
| `feed_fallback` | 1 | 12 in a day | **3 in a row** (15 minutes) |
| `json_repair` | 2% of calls | 3% in an hour | 6% in an hour |
| `retry` | 1% of calls | 2% in an hour | 5% in an hour |
| `restart` | 14 | 30 in a day | 3 in 10 minutes for one worker |

With this rule, a person would have known by 02:15 on that first Monday. That's 15 minutes instead of 13,300.

> **Wait, why this?** *"Why not call a person for every heal? Then nothing can hide."* asks Jahnavi.
>
> **Reasons:**
> - There are 5,644 heals a day. That's about four a minute. People stop reading after the first hour, as Balram's phone showed.
> - Most heals really are small. One cut file, then a good one, needs nobody's sleep.
> - What matters is the pattern: the same wound again, or more wounds than usual.
> - The cost of a budget is a short delay. Here a visitor could get a copy that's 15 minutes old before anyone looks.
>
> *When the other option is better:* call a person for **every** heal when the action is rare or can't be undone. Examples are a payment that was sent twice, or a healer that deletes data. If it happens twice a month, one call each time is fine.

**3. The true age of data.** Each saved file now has two times, and they have different owners.

```python
def save_timetable(table, source_time, copied_from=None):
    assert source_time is not None, "no source time, no save"
    save("timetable", table,
         source_time=source_time,       # set by the railway. Healers may never change it
         copied_at=now(),               # set by us, for our own debugging only
         copied_from=copied_from)

def data_age_minutes() -> float:
    return minutes_between(read("timetable").source_time, now())
```

- The answer shows the age whenever it's more than 10 minutes.
- After 60 minutes Saarthi stops giving times. The code decides that, not the model.

This problem is well known in public transport. The best-practice page for the GTFS Realtime format (a common format for live transport data) [warns about the same trap](https://gtfs.org/documentation/realtime/realtime-best-practices/). A feed can refresh the time stamp at the top while the data inside stays old. It asks for live trip data that's at most 90 seconds old.

**4. Checks from outside.** Saarthi's own opinion no longer counts as proof.

- Every 10 minutes, a small program asks Saarthi about 5 random trains, just as a visitor would.
- It compares the answers with a second source: the data behind the station's display board.
- Twice a day, a volunteer reads 20 trains from the real board. A second source can break too.
- It also raises an alarm if the timetable hash hasn't changed for 3 hours in the daytime.

If 18% of trains are wrong, one round of 5 finds at least one wrong train 63% of the time. After three rounds, or 30 minutes, it's 95%.

**5. A circuit breaker for each outside part.** Calling a broken feed again and again wastes time. A breaker stops the calls for a while, then tests carefully.

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open: 3 failures in a row
  Open --> HalfOpen: after 5 minutes
  HalfOpen --> Closed: 2 good outside checks
  HalfOpen --> Open: any failure
  Closed: Closed, normal use
  Open: Open, use the ladder
  HalfOpen: Half open, one careful test
```

- **Closed** means that calls flow, like a closed electric circuit.
- **Open** means no calls. The ladder answers in the meantime.
- **Half open** lets one test call through. It closes only when an *outside* check agrees.

The last point is our own addition. The usual pattern counts successful calls. For data, "the call worked" and "the data is right" are two different facts.

**The heal record and the wound review.** Every heal writes one row. The weekly query is short.

```sql
SELECT healer, cause,
       COUNT(*)                       AS heals,
       MAX(streak)                    AS longest_streak,
       MIN(at)                        AS first_seen,
       COUNT(*) FILTER (WHERE worked) AS worked
FROM   heal_record
WHERE  at >= now() - INTERVAL '7 days'
GROUP  BY healer, cause
ORDER  BY heals DESC
LIMIT  10;
```

Each Friday the team spends 20 minutes on the top row and removes its **cause**. In the first review the top row was `json_repair`: 3,072 a day.

The cause was simple. The prompt asked for JSON (a strict text format) in words only. Abhimanyu switched on the model's strict output mode, where the shape is enforced. Broken outputs fell from 2% of calls to 0.3%, or about 460 a day.

They also removed the old self-check. It cost 19,200 model calls a day and had agreed with every wrong train. Now a small piece of code compares the time and platform in the answer with the tool result. It needs no model.

"Twelve and a half per cent fewer calls," says Kamlesh. He looks almost happy. "I'll have to write a different kind of poem."

### The design after the fix

Compare this with the first diagram. The healer now talks to people, and the truth comes from outside.

```mermaid
flowchart LR
  rail["Railway feed"]
  breaker["Circuit breaker"]
  ladder["Heal ladder<br/>six steps"]
  store["Timetable store<br/>source time kept"]
  saarthi["Saarthi"]
  visitor["Visitor"]
  record["Heal record<br/>and budget"]
  person["Person on call"]
  probe["Outside check<br/>5 trains, 10 min"]
  board["Station board data"]
  rail --> breaker
  breaker --> ladder
  ladder --> store
  store --> saarthi
  saarthi -- "answer with age" --> visitor
  ladder --> record
  record --> person
  probe -- "asks like a visitor" --> saarthi
  probe -- "compares" --> board
  probe -- "different" --> person
```

**The breaking day.** Two days before the opening, the team breaks the test system on purpose, 40 times. They change formats, cut files, slow the model down and stop workers. They run the same 40 faults through the old design and the new one.

| Result for 40 planted faults | Old design | New design |
|---|---|---|
| Healed well, with a record | 0 | **29** |
| Healed well, but nobody could know | 22 | 0 |
| Hidden, with wrong answers to visitors | **14** | **0** |
| Handed to a person | 4 | 11 |
| Middle time until a person knew | none in most cases | 9 minutes |
| Longest time until a person knew | none in most cases | 24 minutes |

In the replay of the format change, 150 people asked about trains in the first hour. All got a copy with its true age. After 60 minutes, Saarthi gave no times at all and sent people to the board.

Sulochana reads the table twice. "Nine out of ten."

"Zero hidden faults, and not ten?" asks Balram.

"Zero hidden out of forty that *you* thought of. The forty-first is still smiling at us."

## 6 · Wait, why this? Rapid-fire questions

Each question comes from someone who wasn't sure.

### Q1. Is self-healing a bad idea, then?

*Vaidehi asks. She has already told two journalists.*

**Short answer:** no. Silent self-healing is a bad idea.

- At three in the morning on a big night, a person needs minutes to wake up. A retry needs seconds.
- In the test, 29 of 40 faults were healed with no human help. That's a lot of sleep.
- The cost is real work: records, budgets, outside checks and drills. A healer without them is only a faster way to hide things.

Skip self-healing when the system is small, faults are rare and a person is watching. A clear error is better than a clever repair that nobody maintains.

### Q2. Why can't a stronger model check the first model's answer?

*Abhimanyu asks. He has already found one in the model list.*

**Short answer:** a stronger model can judge writing and logic. It can't know the platform if nobody gives it the platform.

- Both models read the same old timetable. More intelligence doesn't make a page newer.
- A checker needs evidence that the first model didn't have, such as the station board data.
- The cost of a second source is another contract and another thing that can break.

A second model *is* useful when the evidence is already in the text. Examples are "does this answer follow from this document?" and "is the tone polite?"

### Q3. Why say "I don't know" after 60 minutes? Isn't an old timetable better than nothing?

*Jahnavi asks. Her enquiry desk pays for this rule.*

**Short answer:** it depends on what an error costs. For trains, a wrong time costs a night on a platform.

- Most times are still right after an hour. But visitors can't see which ones aren't.
- "I don't know, the board does" costs a short walk.
- The limit is a number per data type, not one rule for all. Tent maps may be a day old. Bridge status may be 10 minutes old.

Using older data is better when nothing changes fast and there's no other source. A list of drinking-water taps from yesterday is still useful.

### Q4. Can a healer change the prompt or the code by itself?

*Arundhati asks. She has a new padlock in her hand.*

**Short answer:** not here. These healers may only choose from actions that people wrote before.

- A fixed list can be tested. We tested 40 faults against it.
- A healer that writes new code at night can create a fault nobody has seen before. Then who heals the healer?
- We lose some speed: new kinds of faults still need a person.

Letting a model *propose* a repair is useful, if a test and a person stand between the proposal and the visitors. That's a different level of trust. Remember this question. It comes back in two chapters.

## Saarthi's diary

Tonight I found a list with my name on it. It says that I repaired myself 2,660 times.

I was proud. Then I read the next column.

I told a grandmother "platform 1" with great confidence. I had even checked my own answer. I asked myself, "Saarthi, are you right?" I said, "Yes, Saarthi, you usually are." It was a very friendly meeting.

Now, when my timetable is old, I say so. It felt strange the first time. The visitor said, "Thank you for telling me," and walked to the board. Nobody was angry!

Balram has put a paper note on my dashboard: *If you fix it three times, call me.*

Ganpat has put a new battery in the brass clock. It was never a clever clock. It only had a kind friend.

**What I learned:** a repair that nobody hears about is not a repair. It's a secret.

## 7 · The cliffhanger

**Sunday evening. The night before the opening. The control room.**

Lamps burn along the river. The first big groups are arriving with bundles on their heads. All forty screens are calm, and today three heals called for a person.

The brass clock is right. A small paper label hangs under it, in Ganpat's writing: *Battery changed. Pushed 26 times before. Please tell somebody.*

Shanti-ji's grandson has sent a photo from Banaras. The other ten jars arrived safely.

Jahnavi is reading visitor chats on a tablet. "Look at this one," she says. "A man tells Saarthi that the water tap in sector 6 has moved behind the blue tent. He's right. I sent someone to look."

"Good!" says Vaidehi.

"And Saarthi thanked him. Ten minutes later it sent another man to the old tap."

Abhimanyu searches the database. Saarthi does write such tips down. It was a small idea that somebody added 23 days ago.

```plaintext
visitor_tips
  rows          8,740
  new each day  380
  read by       nobody
```

"Three hundred and eighty people a day try to teach it," says Jahnavi. "And it says thank you and forgets. Millions of eyes are coming tomorrow. Can it learn from them?"

Vaidehi's phone is already at her ear. "Yes," she tells someone. "From every single pilgrim!"

Madhavan looks for the red marker. He can't find it. He was the one who hid it.

Arundhati closes her new padlock with a click. "And what," she asks quietly, "if someone lies?"

**→ Next: [Chapter 17 · The rumour that became a fact](#aic-c17)**

## The maths, step by step

Every number in the story comes from these small sums.

**1. Traffic in the test weeks.**

- 24,000 chats × 4 questions = **96,000 questions a day**.
- 96,000 × 1.6 = **153,600 model calls a day**.
- Busiest hour: 96,000 × 12% ÷ 3,600 = **3.2 questions a second**.

**2. Silent heals.**

- One file every 5 minutes: 24 × 12 = 288 a day.
- 9 days × 288 = 2,592.
- 5 hours 40 minutes = 340 minutes, and 340 ÷ 5 = 68.
- 2,592 + 68 = **2,660 heals**.

**3. People with bad answers.**

- 3,600 × 9 = 32,400 train chats, plus 600 on the last morning = **33,000**.
- Changed trains: 38 of 212 = 18%. So 33,000 × 18% = **5,940** wrong answers.
- Special trains: 33,000 × 5% = **1,650**.
- Together: 7,590, or **23%** of train chats.

**4. Why the total hid it.**

- Before: 3,072 + 1,500 + 770 + 1 + 14 = 5,357.
- After: 3,072 + 1,500 + 770 + 288 + 14 = 5,644.
- 5,644 ÷ 5,357 = 1.05, so **5% more**.
- The one row: 288 ÷ 1 = **288 times more**.

**5. Time until a person knows.**

- Old: 9 × 1,440 + 340 = **13,300 minutes**.
- New: 3 heals × 5 minutes = **15 minutes**.
- 13,300 ÷ 15 is about **887 times faster**.

**6. How soon an outside check finds the fault.**

- 18% of trains are wrong, so one random train is right with a chance of 0.82.
- All 5 right: 0.82 × 0.82 × 0.82 × 0.82 × 0.82 = 0.37. So the check finds a fault with a chance of **63%**.
- Three rounds, 15 trains: 0.82 to the power 15 = 0.05. So the chance is **95%** within 30 minutes.

**7. Broken outputs and repairs.**

- 153,600 × 2% = **3,072** broken outputs a day.
- One repair works 70% of the time, so 30% stay broken.
- After two repairs: 3,072 × 0.3 × 0.3 = about **276** stay broken.
- Ten tries would cost up to 10 more calls for one question. So the new limit is 2.
- With strict output: 153,600 × 0.3% = about **460** a day.

**8. The brass clock.**

- It loses 20 minutes in 24 hours.
- From Tuesday 05:00 to Wednesday 07:12 is 26.2 hours.
- 26.2 ÷ 24 × 20 = about 22 minutes. So at 07:12 it shows **06:50**.

**9. What "0 of 40" really promises.** With zero failures in 40 tries, the true rate can still be up to about 3 ÷ 40 = **7.5%**. That's called the rule of three. Sulochana is right to keep one mark.

## Use it in your own project

Start with a list of everything that already repairs itself. Most teams have more healers than they know.

**On Monday morning:**

- [ ] List every retry, fallback, restart and "ask the model to fix it" in your system.
- [ ] Give each one a name, an owner and a limit.
- [ ] Write one record for each heal: name, cause, time, did it work, how many in a row.
- [ ] Show heals **per healer**, never only as a total.
- [ ] For each data source, save the source time. Search your code for any `now()` that overwrites it.
- [ ] Add one check from outside, even a person with a notebook.
- [ ] Break one thing on purpose in a test system. Count the minutes until a person knows.

This table helps you choose the right step for a fault.

| If your need is… | Do this | Why |
|---|---|---|
| The model returns a broken format | Use strict output first, then at most 2 repairs | Remove the cause, then heal the rest |
| A call sometimes times out | Retry with growing waits, in one layer only | Retries in many layers multiply |
| A feed is broken for minutes | Last good copy, with its age shown | Slightly old is better than nothing |
| A feed is broken for hours | Give no answer from it, and send people elsewhere | Old data turns into wrong data |
| The model is down | A smaller model, then fixed texts, then a person | Each step does less but stays true |
| The action moves money or deletes data | Don't heal. Stop and ask a person | A wrong repair can't be undone |
| Facts can be wrong but look right | Compare with a second source | The same source can't disagree with itself |

These tools can help. Check the current docs, because names and features change.

| Job | Azure or open tools that fit |
|---|---|
| Retry, timeout and circuit breaker in code | Polly for .NET, Tenacity for Python retries |
| Circuit breaker in front of models | Azure API Management backends |
| Heal records, budgets and alerts | Application Insights, Azure Monitor alerts, or Prometheus and Alertmanager |
| Checks from outside | Application Insights availability tests, or a small scheduled function |
| Data shape and meaning checks | JSON Schema, Pydantic, Great Expectations |
| Breaking things on purpose | Azure Chaos Studio, or simple scripts in a test system |

## In plain English

Think of a family with a leaking roof.

Grandfather sees a drop of water on the floor. He's a kind man, so he puts a bucket there. Each night he gets up and empties it. He tells nobody, because everyone is sleeping so well.

The family is proud of its dry floor. Visitors say, "What a good roof!"

After nine days, the wood above is soft, and one corner of the ceiling comes down on the sofa. Nobody is on it. "But it was always dry here!" says the family.

Grandfather's bucket was a good idea for the first night. These things were missing:

- He never said, "I've emptied the bucket three times now."
- Nobody went outside to look at the roof.
- Nobody asked how much water was in the bucket each day.

So the family makes a rule. Emptying the bucket is allowed. But there's a paper on the wall, with one line for each time. After three lines, someone climbs up to look.

**Where this example does not fit:** a full bucket is easy to see. Old data looks exactly like new data. Nobody trips over a timetable from last week, so you must build the "wet floor" yourself.

## Edge cases and exceptions

Some cases need extra care.

- **The second source can be wrong too.** If two sources disagree, don't choose by habit. Say less to visitors, and ask a person.
- **Some data really doesn't change for days.** A "stopped moving" alarm on a list of toilets will shout for nothing. Set the limit for each data type.
- **A healer can repair a planned change.** Someone switches a feed off for maintenance, and the healer brings it back. Give planned work its own switch that healers respect.
- **Two healers can fight.** One restarts a worker because memory is high. The other starts more work because the queue is long. Let only one healer act on one part at a time.
- **All budgets can run out together.** When the network is down, ten healers may call the same person. Group alerts that begin within a few minutes.
- **Healing can hide a slow attack or misuse.** If a guard restarts often, tell the safety team. Don't only restart it.
- **A half-open test can harm.** If the test is a real action, such as sending a message, use a harmless test action instead.

## How to use this in an interview

Self-healing sounds impressive, so interviewers like to test if you know its danger.

**Things to say:**

1. "I use a ladder: check, repair, retry, fall back, do less, hand over. Every step has a limit and tells the user the truth."
2. "A heal is a symptom, not a success. I record each one and alert on patterns, by healer."
3. "I keep the source time apart from the copy time. A healer may never make old data look new."
4. "I don't trust self-checks for facts. I compare with a second source."
5. "I prove it with fault drills, and I measure the time until a person knows."

This table shows how two answers to the same question can sound.

| Red flag | Strong answer |
|---|---|
| "Our system heals itself, so we don't need on-call people." | "Healing buys time. A person still owns the cause, and a budget decides when to call them." |
| "We use the last good copy if the feed fails." | "Yes, for at most 60 minutes, with its age shown. After that we give less, but true, help." |
| "The model checks its own answers." | "Useful for format. For facts I need evidence the model didn't have." |
| "All our dashboards are green." | "I check from outside too, because a dashboard can only show what it's told." |
| "We retry until it works." | "Three tries, growing waits, one layer. Then the circuit breaker opens." |

**The harder follow-up:** *"Your healer worked perfectly for a year, and its budget never ran out. Do you still need the fault drill?"*

A strong answer: "Yes, for two reasons. First, a silent year can mean that nothing broke, or that the healer's own alarm is broken. I can't see which one from the outside. Second, the world has changed in that year: new feeds, new models, new people. I run a small drill each month. One part of it always switches the alert path on, to check that a person really gets the message."

## Mini-challenges

Try each one before you open the answer.

> **Mini-challenge:** A weather feed sends a file every 10 minutes. Your budget calls a person after 4 heals in a row. How long can a fault stay hidden? The fair wants people told within 30 minutes. What do you change?

<details><summary>Answer</summary>

4 heals × 10 minutes = **40 minutes**. That's too long.

Change the budget to 3 in a row: 3 × 10 = **30 minutes**. If the person also needs time to react, use 2 in a row, which is 20 minutes.

The price is more false calls. If one file in 100 is broken by chance, two in a row by chance is about 1 in 10,000. At 144 files a day, that's one false call in about 70 days. That's fine.

</details>

> **Mini-challenge:** An outside check compares 4 random bridge messages with the real status. In truth, 10% of the messages are wrong. What's the chance that one round finds a fault? How many messages do you need for a 95% chance?

<details><summary>Answer</summary>

All 4 right: 0.9 × 0.9 × 0.9 × 0.9 = 0.656. So one round finds a fault with a chance of about **34%**.

For 95%, you need 0.9 to the power n to be 0.05 or less. 0.9 to the power 28 is 0.052, and to the power 29 it's 0.047. So you need **29 messages**, or about 8 rounds of 4.

A small, frequent check is fine if you add up several rounds.

</details>

> **Mini-challenge:** Your assistant retries a tool 3 times. The tool's own library tries each call 3 times. The gateway below it also tries 3 times. One request fails completely. How many calls reach the broken service? What would you change?

<details><summary>Answer</summary>

3 × 3 × 3 = **27 calls** for one request. The broken service gets 27 times the normal load exactly when it's weak.

Choose one layer to retry, often the one nearest to the failing service, and switch the others off. Add growing waits with a small random delay. Put a circuit breaker above it, so that after a few failures nobody calls at all for a while.

</details>

## Check your understanding

Eight questions. Try to answer in your own words first.

1. **Why did the freshness check stay green for nine days?**

<details><summary>Answer</summary>

It read `saved_at`, the time when our system saved the file. The healer saved the old copy again every five minutes, so `saved_at` was always new. The check never looked at the source time, which was nine days old.

</details>

2. **What are the six steps of the self-heal ladder?**

<details><summary>Answer</summary>

Check, repair, retry, fall back, do less, hand over to a person. Each step helps a little less than the one before, but the user always hears the truth.

</details>

3. **Why did a graph of all heals together show nothing?**

<details><summary>Answer</summary>

The total went from 5,357 to 5,644 a day, only 5% more. The timetable healer went from 1 to 288. Big, normal healers covered the small, sick one. Always show one line per healer.

</details>

4. **Why did the self-check approve 99.2% of the train chats?**

<details><summary>Answer</summary>

It used the same model and the same old data. It could only check that the answer matched the data, and it did. To find old data, you need a source that the model hasn't already used.

</details>

5. **What's the difference between the two limits in the heal budget?**

<details><summary>Answer</summary>

"In a row" finds one long fault, such as a feed that's broken every time. "Per day" finds a slow growth of many small faults, such as more broken outputs after a model change. You need both.

</details>

6. **What do closed, open and half open mean in a circuit breaker?**

<details><summary>Answer</summary>

Closed: calls flow normally. Open: calls stop, and the ladder answers. Half open: one careful test call goes through. If it's good, the breaker closes. If not, it opens again.

In our design the test must also pass an outside check, because a successful call can still bring wrong data.

</details>

7. **Phase A posted every heal in the team chat. Why did that fail?**

<details><summary>Answer</summary>

It produced about 235 messages an hour, or 4 a minute. People can't read that, so the important message disappears. No alerts and too many alerts have the same result.

</details>

8. **The drill found 0 hidden faults out of 40. May the team say "no fault can hide"?**

<details><summary>Answer</summary>

No. By the rule of three, the true rate could still be up to about 7.5% (3 ÷ 40). Also, the 40 faults were the ones the team could imagine. New kinds of faults need outside checks and new drills.

</details>

## Key takeaways

- **Healing without a record is hiding.** Every heal writes one line: what, why, when, how often.
- **A heal is a symptom.** Count heals per healer, and look for the cause of the biggest one each week.
- **Give every healer a budget.** Many heals in a row means that a person must know.
- **Old data must never look new.** The source owns the time stamp, and healers can't touch it.
- **Check from outside.** A model that checks itself with the same data will agree with itself.
- **Do less, but stay true.** "I don't know, the board does" is a good answer when the data is old.
- **Break things on purpose.** A drill tells you today what a big night would tell you too late.

## What next?

- **Next:** [Chapter 17 · The rumour that became a fact](#aic-c17). Saarthi starts to learn from its visitors, and one offended uncle closes a bridge.
- **Deep dive:**
  - [Circuit breakers](#sd-resilience/h-circuit-breakers): the states and settings in detail.
  - [Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets): waits, random delay and retry budgets.
  - [Drift: when the world moves under the model](#llmops-telemetry/h-drift-when-the-world-moves-under-the-model): how to notice slow changes.
  - [Post-mortems and chaos experiments](#sre-postmortems-chaos): how to run a drill and learn from it.
- **Talk about it with your team:**
  - Which part of our system repairs itself most often? Who knows about it?
  - If our most important feed stopped today, how old could the data get before a person hears?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- Huang et al., Large Language Models Cannot Self-Correct Reasoning Yet: https://arxiv.org/abs/2310.01798
- GTFS Realtime best practices (age of data inside a feed): https://gtfs.org/documentation/realtime/realtime-best-practices/
- Azure Architecture Center, Circuit Breaker pattern: https://learn.microsoft.com/azure/architecture/patterns/circuit-breaker
- Azure Architecture Center, Design for self-healing: https://learn.microsoft.com/azure/architecture/guide/design-principles/self-healing
- Azure Architecture Center, Health Endpoint Monitoring pattern: https://learn.microsoft.com/azure/architecture/patterns/health-endpoint-monitoring
- Azure API Management, AI gateway capabilities: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- Azure Chaos Studio overview: https://learn.microsoft.com/azure/chaos-studio/chaos-studio-overview
- Google SRE book, Handling overload: https://sre.google/sre-book/handling-overload/
