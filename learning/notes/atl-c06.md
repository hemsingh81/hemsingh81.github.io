---
title: Kathputli Studio · Ch 6 · Nine hundred films before Friday
track: The Architecture Atlas
date: 2026-12-23
summary: Ten machines are 100% busy all afternoon, and no film comes out. What are they doing in there, and what does a wooden camel know about it?
guess: A
decide: C
---

A puppet studio must make 900 short films before Friday evening. This chapter shows the shapes for heavy work: the pipeline, the web-queue-worker, big compute, and small functions that run on demand. You'll also meet a camel that doesn't fit through a door.

## Learning objectives

After reading this page, you'll be able to:

- Take heavy work out of a web request, and give the user an honest progress page.
- Tell the pipeline, web-queue-worker, batch, big compute and serverless shapes apart, and combine them.
- Cut a job into steps that can be repeated safely, one at a time.
- Work out how many machines you need for a deadline, and see why "more machines" has a limit.
- Decide when cheap machines that can disappear are a good choice.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Kathputli Studio makes puppet films in 11 languages. Its web app does an hour of film work inside one click, so the browser gives up long before the film is ready.

Naksha House puts a **queue** (a waiting line for jobs) between the web app and ten worker machines. It works for 35 hours. Then one film of three hours enters the line. A worker may hold a job for only one hour, so the line gives the same film to a second worker, then to a third. By evening all ten machines work on the same film.

The cause isn't the number of machines. **Work of very different sizes shares one line, and no step can be repeated alone.**

The fix: cut each film into scenes and steps. Each job is six minutes at most, each step saves its result, and big films get their own lane. The long film now takes 9 hours, not 84.

This card sums up the shape.

| Card | Pipeline | Web-queue-worker | Batch and big compute | Serverless functions |
|---|---|---|---|---|
| What it is | Data flows through small steps, one after another | A web app takes orders, a queue holds them, workers do them | A large pile of work runs on many machines, then they go away | Small pieces of code that the platform starts when something happens |
| Best for | Work with clear steps: files, documents, data | A simple app with some heavy jobs | Thousands of independent jobs and a deadline | Short, uneven, event-started work |
| Avoid it when | The user needs an answer in milliseconds | Every request is short | The parts must talk to each other all the time and the network is slow | Work is long, constant, or needs memory between calls |
| Team it suits | 1-8 people | 2-10 people | 2-6, plus someone who watches cost | 1-8 people |
| Where it runs | In one program, or as steps with queues between | App service or containers, plus a queue | A pool of machines, a cluster, container jobs | A functions platform |
| Hard part | The steps depend on the format between them | Repeats, and jobs of different sizes | Cutting the work and joining it again | Time limits, cold starts, finding out what happened |
| First sign you've outgrown it | Steps need to jump back and ask questions | Web and worker have become two big blocks | Joining takes longer than the work | You build workarounds for the limits |
| Simple to build | 4 of 5 | 4 of 5 | 3 of 5 | 4 of 5 |
| Easy to change | 4 of 5 | 3 of 5 | 3 of 5 | 3 of 5 |
| Easy to test | 4 of 5 | 4 of 5 | 3 of 5 | 3 of 5 |
| Grows with load | 3 of 5 | 4 of 5 | 5 of 5 | 5 of 5 |
| Stays up | 3 of 5 | 3 of 5 | 3 of 5 | 4 of 5 |
| Fast for the user | 3 of 5 | 3 of 5 | 5 of 5 | 3 of 5 |
| Low cost | 4 of 5 | 4 of 5 | 3 of 5 | 4 of 5 |

The marks are the team's own judgement for a normal case: 1 is weak and 5 is strong.

> **Related tracks:** [Claim check and async request-reply](#dp-claim-check-async) · [Serverless on Azure](#arch-serverless) · [Scaling with queues: KEDA](#messaging-dapr-keda) · [System design: a video platform](#sd-case-video)

## Words you need

These words come back on every page of this chapter.

| Word | Simple meaning |
|---|---|
| Queue | A waiting line for jobs; each job is given to one worker |
| Worker | A program that takes a job from the queue, does it, and takes the next one |
| Lock on a message | "I'm working on this one": for a set time, nobody else gets the job |
| Delivery count | How many times the queue has handed out the same job |
| Dead-letter queue | A side line for jobs that failed too often |
| Pipe and filter | A filter is one step of a pipeline; a pipe is the way between two steps |
| Idempotent | Doing it twice gives the same result as doing it once |
| Claim check | The message carries only a ticket; the big file waits in storage |
| Checkpoint | A saved point in the work; after a stop you go on from there |
| Fan out, fan in | Cut one job into many, then join the results |
| Spot machine | A cheap cloud machine that the cloud can take back at any time |
| Cold start | The extra wait when a platform must first start your code |

## 1 · The client at the door

**Monday, 10:00. Naksha House, Bhopal, above the bicycle repair shop.**

Two men carry a camel up the stairs.

It's made of wood, it's painted red and gold, and it's two metres long. It fits up the stairs. It doesn't fit through the office door.

"It has to come in," says Robert, producer of Kathputli Studio, from somewhere behind the camel. "The tail is broken, and the bicycle man downstairs has glue."

A *kathputli* is a string puppet from Rajasthan. The camel is stuck, half in and half out. Behind it stand Robert, Suresh with the morning tea, and a boy who only wanted to ask about a bicycle.

"Then let's talk through the camel," says Sunita, and takes the carpenter's pencil from behind her ear. "What's the trouble?"

"Nine hundred films," says the voice. "By Friday, six in the evening."

A school TV channel has bought them: 900 puppet stories of two minutes each, in 11 languages. Every film must be converted to the channel's format, get subtitles in each language, and be rendered. **Rendering** means drawing the final pictures, here with the subtitles in them.

"We have a web app," says Robert. "You choose a film and you press *Make film*. Then it thinks for four minutes. Then it says *Error*. So my people press again."

"Do the films get made?" asks Shweta.

"Sometimes twice."

Manoj has already drawn a small price tag next to the word *Error*. He measures one film on a test machine, step by step.

| Step for one short film | Machine time |
|---|---|
| Convert to the channel's format | 6 min |
| Subtitles, 11 languages × 0.5 min | 5.5 min |
| Render, 11 languages × 4 min | 44 min |
| Package and check | 0.5 min |
| **One film** | **56 min** |
| **900 films** | 900 × 56 min = **840 machine hours** |
| Time until Friday 18:00, if we start tonight at 22:00 | 92 hours |
| Machines needed | 840 ÷ 92 = 9.1, so **10** |

"Four minutes," says Sunita. "And the work takes 56. The app isn't slow, Robert. It's *polite*. It's trying to do an hour of work while somebody stands at the counter."

Shweta turns the wishes into sentences that can be tested.

| When... | the system must... | measured by... |
|---|---|---|
| a user presses *Make film*, on any day | say "accepted" and show a progress page | 95 of 100 answers in under 1 second |
| 900 short films arrive together | deliver all of them before the deadline | last film ready within 92 hours of the start |
| a worker machine dies in the middle of a film | finish the film without a person's help | nothing lost, and at most one hour of extra waiting |
| the same button is pressed twice | make the film once | one set of files for each film and version |

That evening the team builds the new shape. The web app only takes orders. A queue holds them. Ten machines do the work. At 22:00, Robert's people press one big button, and the whole folder goes into the line.

The screen says: **901 jobs accepted.**

"Nine hundred and one?" asks Nisha. She'd like to put a name tag on that last one.

"Somebody has counted wrong," says Robert happily. "Or it's a bonus."

By then the bicycle man has mended the tail, on the stairs. Nobody has solved the door.

**Your guess.** On Wednesday, the ten machines will be 100% busy, and films will stop coming out. Why?

- **A.** Tiny jobs and a giant job stand in the same line, and each job is one big block of work.
- **B.** Ten machines were never enough for so many films, and the line has simply grown too long.
- **C.** The new subtitle program is heavier than the old one, and each film now takes more time.

## 2 · The shape, drawn slowly

Rohan has fallen in love with functions this Monday, and Suresh loves queues. Sunita says they're both right, and draws two shapes that belong together.

The first is the **web-queue-worker**. It answers the question "who does the work, and when?"

```mermaid
flowchart TD
  user["User presses<br/>Make film"]
  web["Web app<br/>takes the order"]
  db[("Orders and<br/>progress")]
  store[("File storage<br/>films and results")]
  queue["Queue<br/>waiting jobs"]
  w1["Worker 1"]
  w2["Worker 2"]
  w3["Worker 10"]
  user --> web
  web --> db
  web -- "ticket only" --> queue
  queue --> w1
  queue --> w2
  queue --> w3
  w1 --> store
  w2 --> store
  w3 --> store
  w3 -- "progress" --> db
```

- **The web app** checks the order, writes it down, puts a job in the queue and answers at once. It never does heavy work.
- **The queue** holds the jobs. If 900 orders come in one minute, the line gets long, but nothing falls over.
- **The workers** take one job at a time. They're *competing consumers*: whoever is free takes the next one.
- **The storage** keeps the big files. The message is only a ticket, such as "film 214, file here". That's the **claim check**.

The second shape is the **pipeline**, also called *pipes and filters*. It answers the question "how is the work itself built?"

```mermaid
flowchart LR
  a["Convert"] --> b["Subtitle"] --> c["Render"] --> d["Package"]
```

Each step is a filter. It knows its input and its output, and nothing about its neighbours. So you can test it alone, repeat it alone, or replace it.

On Monday evening, all four steps run inside one worker, one after the other. That's a pipeline too, just a short one.

### One request, step by step

This is the life of one film in the new system.

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web app
  participant Q as Queue
  participant K as Worker
  participant S as Storage
  U->>W: Make film 214
  W->>W: Write the order
  W->>Q: Job with a ticket
  W-->>U: Accepted, see progress page
  Q->>K: Job, locked for this worker
  K->>S: Fetch the film
  K->>K: Convert, subtitle, render, package
  K->>S: Save the results
  K->>Q: Done, delete the job
  U->>W: How far is it
  W-->>U: Ready, here are 11 films
```

The job is deleted only **after** the work is done. If the worker dies, the lock ends, and the queue gives the job to somebody else.

There's a price: a job can be done twice. Most queues promise *at least once*, not *exactly once*. So the work must be safe to repeat.

One small trap: if the web app stops after it writes the order and before it sends the job, the job is lost. An [outbox](#messaging-outbox) closes this gap.

### Its rules

These four rules make it this shape. Break one, and you have something else.

1. **The request only takes the order.** Heavy work never runs while a user waits for the page.
2. **The message is small.** It carries a ticket, not the film.
3. **Each step can run twice without harm.** It checks if the result exists, and it writes the result in one move.
4. **Steps don't share memory.** A step reads its input from storage and writes its output to storage.

On Thursday, the team will write a fifth one. You'll find it below the root cause.

### Its family

These shapes are cousins. They differ in who starts the work and where it runs.

| Relative | The difference in one line |
|---|---|
| Pipeline in one program, or with queues between | One program is fast and simple; with queues, each step grows alone and there's more to watch |
| Web-queue-worker | An order comes from a person; one or a few kinds of heavy job |
| Batch | A pile of work with a start time and an end, often at night, without a waiting user |
| Big compute | Batch with hundreds or thousands of cores for a short time |
| Tightly coupled big compute | The parts talk all the time, such as a flow simulation; they need a very fast network |
| Serverless functions | The platform starts your code for each event, and stops it when there's nothing to do |
| Serverless jobs | A container runs to its end and goes away; good for longer work than a function likes |

**Serverless** doesn't mean "no servers". It means that you don't look after them. You pay mostly for use, and the platform starts more copies when more events come.

- Functions are a good home for *small* steps: check a file, write a progress line, send a message.
- They're a poor home for long ones. Some plans end a function after a set time, and an HTTP answer has its own limit. Check the current docs for your plan.

## 3 · The day it went wrong

It's Wednesday. The team has slept, the line is getting shorter, and Suresh has time to repair his radio.

### Why it looked right

The queue has one setting that somebody must choose: how long may a worker keep the lock? If a machine dies, its job stays invisible until the lock ends. So a short lock is better.

Manoj had measured 56 minutes for a film. The team chose 60.

```yaml
# queue-films.yaml            Monday, 21:40
queue: films
workers: 10
lock_minutes: 60                 # a film takes 56, so there is room
max_delivery_count: 100          # Tuesday, 08:15: the network was shaky,
                                 # we don't want to lose a film
```

Both lines are sensible. The first one limits the wait after a crash. The second one saved a dozen films on Tuesday.

### What happened

The table shows the films that were ready, and who was working on what.

| Time | Event |
|---|---|
| Monday 22:00 | 901 jobs in the line, ten workers start |
| Tuesday 08:15 | The delivery count goes from 10 to 100 |
| Wednesday 08:50 | A new version of the subtitle font goes live |
| 09:00 | 366 films ready. One worker takes job number 376 |
| 10:02 | A second worker takes job number 376 |
| 12:05 | Four workers have it. 392 films ready |
| 15:10 | Seven workers have it. 410 films ready |
| 18:14 | The tenth worker brings film number 420 and takes job 376. After that, nothing comes out |
| 19:40 | Rohan looks at the wall counter while he eats, and stops eating |

This chart shows how many films came out in each hour of that Wednesday.

```mermaid
xychart-beta
  title "Short films finished per hour on Wednesday"
  x-axis ["9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19"]
  y-axis "Films" 0 --> 12
  bar [9, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
```

- It goes down like stairs, one step an hour.
- The machine dashboard shows ten green lines at 100% all day.

### The war room

Everybody joins from home. Robert joins from the studio, where the camel has been tied to a pillar.

```plaintext
#kathputli-friday                                     Wednesday

rohan       19:41  counter says 420. it said 420 an hour ago too
suresh      19:42  who is down?
rohan       19:42  nobody. ten machines, all at 100%
manoj       19:44  so we're paying for ten and getting zero
robert      19:45  the channel has already printed the programme
shweta      19:46  what changed today?
rohan       19:47  the subtitle font, 08:50. ten minutes before it began!
sunita      19:48  is it the font, or is it only standing next to it?
nisha       19:51  what are the ten machines working on? names, please
rohan       19:55  worker 1: job 376. worker 2: job 376. worker 3
rohan       19:55  oh
suresh      19:56  all ten?
rohan       19:56  all ten
nisha       19:57  and who is 376?
robert      19:58  "The king's whole night". that's my father's film
robert      19:58  it's three hours long. it was in the folder. it's the bonus
```

### You decide

It's 20:00. There are 46 hours left, and 480 short films are missing. That's 480 × 56 minutes = 448 machine hours.

- **A.** Start 20 more machines on the same line now, and let the ten busy ones finish what they're doing.
- **B.** Let a worker keep a job for 90 hours, so nobody else takes the long film, and restart the ten machines.
- **C.** Stop the workers, take the long film out of the line, and start again with 12 machines for the short films only.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** For one evening it looks wonderful. But the long film is still in the line, and it may be handed out 100 times. Each hour, it catches one more machine. Twenty machines that lose one an hour give 20 + 19 + ... + 1 = 210 machine hours. You need 448.

**B.** Now only one machine works on the long film, and nine do the rest. Nine machines × 46 hours = 414 machine hours, so about 36 films are late. It's also dangerous: if a machine dies, its film is hidden for up to 90 hours, and nobody hears about it.

**C.** This is the best choice. It takes an hour, and 12 machines need 448 ÷ 12 = 37.3 hours. The last film is ready on Friday at about 10:20. The long film waits, but the channel didn't order it. Robert only has to say so aloud.

</details>

## 4 · Finding the cause

The machines are working again on Wednesday at 21:00. On Thursday morning, the team wants to understand it. The camel is back too. Its tail has come off again.

### Step 1 · Ask the queue, not the machines

The queue knows who works on what. Rohan reads the log of all jobs that were handed out.

```sql
SELECT job_no, count(*) AS times_taken,
       min(taken_at) AS first_time, max(taken_at) AS last_time
FROM   job_log
GROUP  BY job_no
HAVING count(*) > 3
ORDER  BY times_taken DESC;
```

The answer has one line.

| job_no | times_taken | first_time | last_time |
|---|---|---|---|
| 376 | 10 | Wed 09:00 | Wed 18:14 |

Between two "takes" there are always 61 or 62 minutes. "That's not a random fault," says Shweta. "That's a clock."

### Step 2 · Follow one worker

The log of worker 1 tells the rest. It's a polite worker. It doesn't even notice that it has lost the job.

```plaintext
09:00:04  worker-1  job 376  taken, delivery 1, locked until 10:00
09:00:09  worker-1  job 376  convert started, length 03:00:00
10:00:04  queue     job 376  lock of worker-1 ended, job is visible again
10:01:50  worker-2  job 376  taken, delivery 2, locked until 11:01
10:01:55  worker-2  job 376  convert started, length 03:00:00
19:40:00  worker-1  job 376  convert 100%, subtitles 20%, render 0%
```

- Worker 2 starts from zero. It can't use anything that worker 1 has done.
- Worker 1 goes on, although its lock is gone. At the end, the queue would refuse its "done". A worker should check its lock, and stop when it's lost.

### Step 3 · Measure the sizes

Nisha asks for a simple list: how long are the films in the folder?

| Length | Films | Machine time for one | Share of all jobs | Share of all work |
|---|---|---|---|---|
| About 2 min | 900 | 56 min | 99.9% | 91% |
| 180 min | 1 | 84 hours | 0.1% | 9% |

The long film is 90 times as long, so it needs 90 times the work: 90 × 56 minutes = 84 hours. Nobody had asked for the longest film. Everybody had asked for the *normal* one.

"The mean is a very friendly number," says Manoj. "It never tells you about the camel."

By 20:00 the ten workers had spent 64 machine hours on it, each doing the same first part again. The best of them had finished 11 of 84 hours.

### Red herring: "The new subtitle font did it"

It went live at 08:50, and the trouble began at 09:00. The machines are at 100%. Rohan wants to roll it back, and most of us would.

So Shweta asks for one test. They render the same short film twice, once with the old font and once with the new one. The old one takes 56 minutes and 10 seconds. The new one takes 56 minutes and 4 seconds. The short films that came out at noon also took 56 minutes, as they did on Tuesday.

If the font were slow, *every* film would take longer. But the films weren't slow. There were only fewer workers making them. **Ruled out.**

### The root cause

**Work of very different sizes shared one line, and a step couldn't be repeated alone.**

It needed three things together:

1. **One line for everything.** A job of 56 minutes and a job of 84 hours looked the same in the queue: one message each.
2. **One big block.** A film was one job. When the lock ended, the whole film started again from zero, on another machine.
3. **A promise that fitted only the normal case.** One hour is enough for a two-minute film. For a three-hour film, it's a trap that opens once an hour.

Nobody did anything silly here. The team had measured one film, and it had measured well. **The shape needed an answer to a question that nobody asked: how big is the biggest job?**

So rule 5 is written on Thursday: *jobs in one line have about the same size.* Otherwise, the biggest one decides for everybody.

## 5 · The better shape

On Friday at 10:20, the last of the 900 films is ready. Now there's time to do it properly, because next month the studio sends 900 more, and Robert still wants his father's film.

### Phase A · Stop the pain

These steps were done between Wednesday 20:00 and Friday.

| Action | Side effect |
|---|---|
| Take the long film out of the line and tell Robert | It isn't made this week |
| Start 12 workers, for short films only | Two more machines to pay for |
| Refuse new jobs over 10 minutes of film at the web app, with a clear message | Somebody must handle them by hand for now |
| Set the delivery count down to 5, and send an alert for each dead letter | A few films with network trouble wait for a person |
| Show "films finished per hour" on the wall, next to "machines busy" | One more number that somebody must look at |

The last line is the smallest one, and Suresh likes it most. **Busy isn't the same as useful.**

### Phase B · Change the shape

It takes two weeks. The camel explains the idea better than the diagram.

On Thursday, the bicycle man had looked at it for a long time. Then he pulled out four wooden pins. Head, neck, body, legs and tail lay on the stairs. Each part went through the door in ten seconds. Inside, he put it together again.

"It was *made* to come apart," says Robert. "How else would we carry it to a village?"

**1. Cut the film into scenes and steps.**

A film becomes many small jobs. The cut is at a scene change, about every two minutes. This function makes the plan, and does no work itself.

```python
LANGUAGES = ["hi", "ta", "te", "bn", "mr", "gu", "kn", "ml", "pa", "or", "en"]
SCENE_MINUTES = 2
MINUTES = {"convert": 6, "subtitle": 0.5, "render": 4, "package": 0.5}

def plan(length_min):
    """Return (step, scene, language) for one film. No work is done here."""
    scenes = -(-length_min // SCENE_MINUTES)            # round up
    jobs = []
    for scene in range(scenes):
        jobs.append(("convert", scene, None))
        for lang in LANGUAGES:
            jobs.append(("subtitle", scene, lang))
            jobs.append(("render", scene, lang))
        jobs.append(("package", scene, None))
    return jobs

for name, length in [("The clever crow", 2), ("The king's whole night", 180)]:
    jobs = plan(length)
    hours = sum(MINUTES[step] for step, _, _ in jobs) / 60
    print(f"{name}: {len(jobs)} jobs, {hours:.1f} machine hours, "
          f"longest job {max(MINUTES.values())} min")
```

It prints this:

```plaintext
The clever crow: 24 jobs, 0.9 machine hours, longest job 6 min
The king's whole night: 2160 jobs, 84.0 machine hours, longest job 6 min
```

The total work is the same. But the *longest job* is now 6 minutes for both films, and that's what matters for the line.

The plan is a list, not yet the line. A job enters the line only when its input is ready. When "convert" is done, a small function sends the 11 subtitle jobs of that scene, and so on.

**2. Make each step safe to repeat.**

The result gets a name that's made from its input: the step, its version, the files and the settings. The same work has the same name. So a step can look first: is it already there?

```python
import hashlib, json, uuid
from pathlib import Path

STORE = Path("store")                       # in the cloud: a blob container

def key_for(step, version, inputs, settings):
    """Same work, same name. Different work, different name."""
    text = json.dumps([step, version, inputs, settings], sort_keys=True)
    return f"{step}/{hashlib.sha256(text.encode()).hexdigest()[:16]}"

def run_step(step, version, inputs, settings, work):
    key = key_for(step, version, inputs, settings)
    target = STORE / key
    if target.exists():                     # somebody has done it already
        return key
    data = work([(STORE / k).read_bytes() for k in inputs], settings)
    target.parent.mkdir(parents=True, exist_ok=True)
    draft = target.with_name(f"{target.name}.{uuid.uuid4().hex}.part")
    draft.write_bytes(data)                 # write under another name first
    draft.replace(target)                   # then rename, in one move
    return key
```

- `inputs` holds tickets, not films. That's the claim check again.
- The rename at the end means that nobody ever reads half a file. Normal blob storage has no such rename, but a finished upload appears in one move too.
- If two workers do the same step at once, the second result replaces an equal one. Nothing breaks.
- When you improve the renderer, raise `version`. Then only the render steps run again, not the conversion.

**3. Give big work its own lane.**

Cutting isn't enough. The long film now makes 2,160 small jobs. If they all enter first, a short film must wait behind them. So there are two lines, and the web app chooses by the number of jobs.

```yaml
# lanes.yaml                      owner: Suresh
lanes:
  short:                          # films with up to 10 scenes
    machines_at_most: 30
    alert_if_nothing_finished_for_minutes: 15
  long:                           # everything bigger
    machines_at_most: 10          # so 30 always stay free for "short"
    alert_if_nothing_finished_for_minutes: 30
rules:
  longest_allowed_job_minutes: 15 # a longer one is refused: cut it first
  lock_minutes: 20
  max_delivery_count: 5
```

Some queues allow only a short lock (Azure Service Bus: five minutes at most). Then a living worker renews it, here for up to 20 minutes in all. That's even better: after a crash, the job is free again in minutes.

**4. Put each step where it fits.**

The steps aren't the same kind of work, so each one gets its own home.

| Step | Home | Why |
|---|---|---|
| Take the order, show progress | Web app, always on | A person is waiting |
| Plan the jobs, send the next ones, write progress | Serverless functions | Seconds of work, very uneven, almost free when idle |
| Convert, subtitle, render, package | A pool of 40 spot machines, from zero | Heavy, cut into small parts, repeatable |
| Join the scenes of a long film | One normal machine for each job | Can't be cut further, so it shouldn't be interrupted |

The cloud may take a spot machine back at any moment, and its data is gone. With 84-hour jobs, that would be a disaster. With six-minute jobs, it's a small annoyance.

On some days, the cloud has no spot machines at all. So when a deadline comes close, the pool may start normal ones, at the normal price.

> **Wait, why this?** Rohan asks: *"Why don't we put everything into functions? No machines at all!"*
>
> **Reasons and costs** (Manoj, with his price tags):
> - Rendering keeps a processor busy for four minutes without a pause. You pay for functions because they can sleep. Rendering never sleeps.
> - *When functions are better:* if the studio made five films on some days and none on others, we'd use them for all steps that fit the time limit. Then nobody looks after a pool.

**5. Start from zero, and go back to zero.**

A container platform can start one job for each group of messages. This example uses KEDA, an open tool that scales by the length of a queue. Check the current docs before you copy it.

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledJob
metadata:
  name: film-steps-short
spec:
  pollingInterval: 30             # look at the queue every 30 seconds
  maxReplicaCount: 30
  jobTargetRef:
    backoffLimit: 0               # the queue repeats, not the job
    template:
      spec:
        restartPolicy: Never
        containers:
          - name: step
            image: registry.example/film-steps:3
  triggers:
    - type: azure-servicebus
      metadata:
        queueName: films-short
        messageCount: "1"
        connectionFromEnv: BUS_CONNECTION
```

### The design after

This is the drawing that goes on the wall.

```mermaid
flowchart TD
  web["Web app<br/>takes the order"]
  plan["Plan function<br/>cuts film into jobs"]
  short["Short lane"]
  long["Long lane"]
  pool["Pool of 0 to 40<br/>spot machines"]
  join["Join job<br/>only for long films"]
  store[("Storage<br/>one result per step")]
  board[("Progress table")]
  dead["Dead letters<br/>with an alert"]
  web --> plan
  plan -- "up to 10 scenes" --> short
  plan -- "more" --> long
  short --> pool
  long --> pool
  pool <--> store
  pool --> board
  pool -- "failed 5 times" --> dead
  board -- "all scenes ready" --> join
  join --> store
```

When the progress table shows that the last scene is ready, the join job starts. This "wait for all, then go on" is called **fan in**.

### Did it work?

Next month, the studio sends 900 new short films, and also "The king's whole night".

| Measure | Monday's design | New design |
|---|---|---|
| One short film, when the line is empty | 56 min | 11 min |
| 900 short films | 84 h planned, 84 h 20 min in real life with 12 machines after Wednesday | 28 h |
| The three-hour film | Never finished | 9 h, in its own lane of 10 machines |
| Work lost when a machine disappears | Up to 56 min | Up to 6 min; it happened 38 times |
| Machine cost, illustrative | 840 h × ₹20 = ₹16,800 | 950 h × ₹6 = ₹5,700, with the long film and the repeats |

The 11 minutes come from working side by side: convert 6, subtitle 0.5, render 4, package 0.5. All 11 languages run at the same time. The time to start the machines comes on top.

The 28 hours are 840 machine hours ÷ 30 machines. The long film needs 84 ÷ 10 = 8.4 hours, and then the join.

What got worse?

- **More messages.** 900 films were 900 messages. Now they're 900 × 24 = 21,600. Without the progress table, nobody could answer "where's my film?"
- **More storage.** Each step leaves a file behind. A rule deletes them after 14 days.
- **Seams.** In the first test, the music jumped a little at each scene change. The join step now also mixes the sound of the whole film.
- **More machines isn't always faster.** One film can't be faster than its longest chain, which is 11 minutes, even with a thousand machines. It's called the [critical path](https://en.wikipedia.org/wiki/Analysis_of_parallel_algorithms).

## 6 · Same shape, five other places

Here are five other places. One of them is a trap.

### Scenario 1 · Science: 40,000 pictures of the night sky

An observatory takes 40,000 pictures in a clear night. Each one needs 3 minutes of cleaning and star counting. That's 2,000 machine hours, and the astronomers want the result before the next evening.

This is **big compute** in its easiest form: no picture needs another one. With 200 machines the work takes about 10 hours, and then the machines go away. Results are saved for each picture, so spot machines are a good fit.

Change one thing: astronomers improve their program every week. So the version of the program must be part of the result's name. Otherwise, old and new results mix, and a paper is wrong.

Watch the last step. Joining 40,000 small lists on one machine can take hours, so join by sky region first.

### Scenario 2 · Public service: certificates after the exam

A state education office publishes results at 09:00. In the next hour, 60,000 students ask for a signed PDF certificate. On other days there are about 200.

A **web-queue-worker** fits well. The web page says "we're preparing it", and most people have their file in minutes. The queue takes the wave, so the signing service sees a calm, even flow.

Change one thing: make the certificates *before* 09:00, as a batch in the night. Then the morning is only a download. The queue stays for corrections and late requests.

Watch the button. Nervous people press it many times. The job's name is the student number plus the version of the result, so ten clicks give one certificate.

### Scenario 3 · Small team tool: bills that arrive by email

A property office with nine people gets about 120 bills a day by email. Someone types each one into the accounting program.

Here, **serverless functions** are lovely. An email arrives, and a function saves the attachment. A second one reads the amount and the date. A third one puts a draft into the accounting program, and a person accepts it. For most of the day nothing runs, and nearly nothing is paid.

Change one thing: one queue with a dead-letter line is enough for 120 bills. You don't need one between each pair of steps.

Watch the unreadable bill. It must land in a list with an owner, not in a log. A scanned contract of 300 pages isn't a bill either: refuse it kindly at the first step.

### Scenario 4 · Bank: interest in the night

A savings bank works out interest for 3 million accounts every night between 01:00 and 04:00. If it's late, the branches open with wrong balances.

This is classic **batch**. The accounts are cut into 300 groups of 10,000. Each group is one transaction with a checkpoint. If the run stops at group 170, it goes on from there, and nobody gets interest twice.

Change one thing compared with the films: here "the same result twice" isn't enough. Adding interest twice is a real mistake. So each booking carries a unique key, account plus date, and the database refuses the second one.

Watch the end time, not only the failures. The team sends an alert at 02:30 if fewer than half of the groups are done.

### Scenario 5 · Live media: subtitles during a cricket match

A sports channel wants live subtitles in four languages. The idea looks natural: sound comes in, one step makes text, one translates, one draws. Surely it's a pipeline with queues?

The steps are right, but the queues are wrong. The channel allows a delay of about two seconds. Each hop through a queue and a storage account costs time, and the pictures come 25 times a second.

The better choice is **one streaming process** that keeps all steps in memory, with a second copy ready to take over. Amazon's Prime Video published a similar story in 2023. Its team moved a stream-checking tool from separate serverless steps into one process. They reported 90% lower running cost. Moving frames through storage was one of the expensive parts.

The lesson: the *steps* can stay. What goes is the distance between them.

## 7 · A new page in the Atlas

**Friday, 18:00.** The channel has its films. Robert has brought sweets and the camel. This time it comes in quickly, in five pieces, and Suresh puts in the pins.

"So," says Sunita, and opens the big paper book. "How small should a job be?"

"It depends," says Rohan.

It's quiet. Everybody looks at the glass jar. Rohan sighs, takes out a rupee, and then stops with his hand in the air.

"It depends on how much work I'm ready to lose," he says. "If a machine can disappear at any minute, then I cut it into a few minutes. If the machine is safe and starting a job is expensive, then I make it bigger. And if I can't cut it at all, it gets its own lane."

"Put the rupee back," says Sunita.

On the new page, there's a camel in five parts. Under it, the team writes three lines:

- *Take the order at the counter. Do the work in the workshop.*
- *Ask for the biggest job before you choose the door.*
- *If it can come apart, each part can be done twice, and nobody cries.*

Robert looks at the wall for a while. "My father built that film over 40 nights," he says. "One scene each night. He always said that nobody can make a whole night in one night."

Then the phone rings. Suresh picks it up and listens. He writes one number on his hand and puts the phone down.

"A hotel booking company," he says. "They have a cupboard with tea in it. They say it takes half an hour to open it."

"Why?"

"She says we must come and see. She'll bring the keys. All 40."

**→ Next: [Chapter 7 · Forty services, eleven people](#atl-c07)**

## When to choose it, and when not

Use this table with your own system in mind. Look at how many signs point to the left.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| How long is the work? | Seconds to hours | Under 200 ms: do it in the request, in a [modular monolith](#atl-c04) |
| Must the user wait for the result? | No, a progress page is fine | Yes, and quickly: one process that keeps its data in memory |
| Is the load even? | It comes in waves | Constant and high: long-running workers, not functions |
| Can the work be cut? | Yes, into independent parts | No, the parts talk all the time: tightly coupled big compute |
| Are there clear steps with files or records between? | Yes | Steps jump back and forth: a workflow with a memory, see [Chapter 8](#atl-c08) |
| How many different consumers want to know about it? | One | Many, and they change: [event-driven](#atl-c08) |

These are the first signs that you've outgrown the simple version:

- One kind of job makes the others wait. Next step: lanes by size or by customer.
- You repeat an hour of work after a short fault. Next step: save results between the steps.
- The worker has nine job types and four owners. Next step: split it by business part, not by size.

## Use it in your own project

This list for Monday morning needs a few hours.

- [ ] Find each web request that takes more than two seconds. Ask what it's doing for the user while they wait.
- [ ] For each kind of job, write down the normal size **and the biggest size** you've ever seen.
- [ ] Compare the biggest job with your lock time, your time limit and your deployment time.
- [ ] Stop a worker in the middle of a job, in a test system. Does the job finish? Is anything done twice?
- [ ] Put "jobs finished per hour" and "age of the oldest job" on the dashboard, next to "machines busy".

This decision record is ready to copy. Change the names and numbers.

```markdown
# ADR 006: Film work runs as small, repeatable steps in two lanes

## Status
Accepted, reviewed by Operations

## Context
- 900 short films a month (56 machine minutes each) and a few of up to 3 hours.
- One long film took all ten workers, because a film was one job in one line.
- Users can wait for a film, but not for a page.

## Decision
- The web app only takes orders. Heavy work runs in workers behind a queue.
- A film is cut into scenes and steps. No job is planned for more than 15 minutes.
- Each step saves its result under a name made from its input and version.
- Short and long films have separate lanes. Workers run on spot machines.

## Consequences
- Good: a lost machine costs minutes. Long films no longer block short ones.
- Bad: 24 times as many messages, more storage, and a join step to look after.

## When we look again
- A job runs longer than 15 minutes more than 5 times in a month.
- Users ask for a preview in under 5 seconds.
```

Now guard the most important rule. This small test fails when somebody writes a step that isn't safe to repeat. A test like this is called a **fitness function**: an automatic check of one quality of the architecture.

```python
import tempfile
from pathlib import Path
import pipeline as p                         # the code from part 2

calls = 0
def fake_render(files, settings):
    global calls
    calls += 1
    return files[0] + settings["lang"].encode()

def test_twice_is_the_same_as_once():
    p.STORE = Path(tempfile.mkdtemp())
    (p.STORE / "scene-1").write_bytes(b"camel ")
    first = p.run_step("render", 3, ["scene-1"], {"lang": "ta"}, fake_render)
    again = p.run_step("render", 3, ["scene-1"], {"lang": "ta"}, fake_render)
    other = p.run_step("render", 3, ["scene-1"], {"lang": "hi"}, fake_render)
    assert first == again and calls == 2     # one for ta, one for hi
    assert first != other
    assert (p.STORE / first).read_bytes() == b"camel ta"

test_twice_is_the_same_as_once()
print("safe to repeat")
```

In the live system, add an hourly query on `job_log` for steps that ran over 15 minutes or were taken more than twice. Any row goes to the lane's owner.

These tools fit the shape. Products change, so check the current docs.

| Part | Azure | Open source | The plain option |
|---|---|---|---|
| Queue | Service Bus, Storage Queues | RabbitMQ | A table with a `status` column and `SKIP LOCKED` |
| Workers | Container Apps jobs, App Service | Kubernetes jobs with KEDA | One program on one machine |
| Big compute | Azure Batch | Slurm, Argo Workflows | A script and a big machine for one night |
| Small steps | Azure Functions | Knative | A timer and a script |
| Step results | Blob Storage | An S3-compatible store | A folder with good names |
| Steps with memory | Durable Functions | Temporal, Airflow | A progress table |

For 120 jobs a day, the last column is easier to run than anything else here.

> **Why Container Apps jobs, and not Azure Functions?** A film step runs up to 15 minutes and needs video tools in an image. A Container Apps job starts from the queue, does one step and ends. Functions is lovely for the small steps, but one instance on Flex Consumption has at most 4,096 MB of memory. **I'd change when** a step only moves a file or writes a line in the log. [Duel in detail](#why-container-apps/h-container-apps-or-functions)

> **Why Service Bus, and not Storage queues?** Each film becomes many small jobs, and some of them will fail. Service Bus sets a job aside after 10 tries, and the lane's owner sees it. A Storage queue also works well for small work slips, but the team must count the tries itself. **I'd change when** more than 80 GB of messages could wait, or when nobody needs topics and sessions. [Duel in detail](#why-messaging/h-service-bus-or-storage-queues)

## In plain English

Think of a tailor's shop before a wedding. If the tailor sews while you stand at the counter, the queue goes out into the street. So he takes your cloth, gives you a paper ticket, and says "Thursday". That's the web app, the message and the claim check.

In the back room, one person cuts, one sews, one adds buttons. If the buttons are wrong, they do the buttons again, not the whole suit. That's the pipeline.

One day a customer brings the curtains for a cinema. If they go on the only table, forty wedding shirts wait. So the tailor cuts them into panels, and keeps a second table for them.

Six cousins come to help. They're cheap, but any of them may leave when a cricket match begins. So each one gets a small piece, and puts it in the basket when it's done.

**Where this example does not fit.** A tailor can look at the curtains and see that they're big. A queue can't: each message looks the same. You must tell it the size.

## How to use this in an interview

Say these things in your own words.

- "I'd take the work out of the request. The web app stores the order, answers with 'accepted', and the user gets a progress page."
- "Queues usually deliver at least once, so each step must be idempotent. I'd name results after their input."
- "Before I choose a lock time, I ask for the biggest job, not for the mean."
- "Jobs of very different sizes get separate lanes, and I'd watch jobs finished and the age of the oldest job."

The table shows what makes an interviewer nervous, and what helps.

| Red flag | Strong answer |
|---|---|
| "The queue makes it scalable" | "The queue moves the waiting. 840 machine hours in 92 hours still need 10 machines" |
| "Functions for everything" | "Functions for short and uneven steps; a pool for hours of steady work" |
| "The dashboard was green" | "Processors were busy, but no films came out. I measure results" |
| "We raise the time limit" | "I make the job smaller; a long limit only hides a crash for longer" |

**Follow-up question:** *"Your job has 1,000 steps and one of them always fails. What happens to the other 999?"*

A good answer: they're finished and saved. The bad step is tried five times, goes to the dead-letter queue and sends an alert with its inputs. When the fault is repaired, only that one step runs again, and then the join. I'd also ask the product owner if a result with one missing part is useful.

## Check your understanding

Try each question before you open the answer.

1. A page makes a yearly tax report in 25 seconds, for 40 users a day. The team plans a queue, a worker and a progress table. What do you say?

<details><summary>Answer</summary>

First look if the report can be faster, or can be made in the night. If not, keep it plain: a table with a status column and one worker is enough for 40 jobs a day.

</details>

2. In the story, why did it take until 18:14 for all ten machines to be caught?

<details><summary>Answer</summary>

Each worker held the lock for 60 minutes. After that, the film went back into the line, and the next free worker took it. So it caught one more machine about every hour: ten machines in a little over nine hours.

</details>

3. A company works out the shape of an aeroplane wing. Each part of the air needs the values of its neighbours at every step. Is this a queue with workers?

<details><summary>Answer</summary>

No. The parts talk all the time, so it's tightly coupled big compute. It needs machines with a very fast network between them.

</details>

4. You have 600 machine hours of independent work, and it must be ready in 12 hours. How many machines, and what do you add to the plan?

<details><summary>Answer</summary>

600 ÷ 12 = 50 machines, if nothing goes wrong. Add some reserve for lost machines and the join step, for example 60. Also check that no single job is longer than a small part of the 12 hours.

</details>

5. A chat app wants to check each message for bad words before it's shown. There are 300 messages a second. Which shape would you pick, and why?

<details><summary>Answer</summary>

Do the check inside the request, in memory, because the user is waiting and the work is tiny. A queue would add delay.

</details>

6. Why does the name of a result include the version of the step?

<details><summary>Answer</summary>

The same input with a better program gives a different result. Without the version, the step would find the old file and think that the work is done.

</details>

7. A shop makes a small picture for each uploaded product photo. There are 50 uploads on most days, and 20,000 on the day before a festival. Which shape would you pick?

<details><summary>Answer</summary>

A serverless function that starts for each uploaded file. The work is short, independent and very uneven. Set a limit on how many run at once, so the storage and the database don't get overloaded on the festival day.

</details>

8. The dashboard shows that all workers are busy. Which two numbers do you want next?

<details><summary>Answer</summary>

Jobs finished per hour, and the age of the oldest job in the line. "Busy" with nothing finished means that the work is being repeated, or that one giant job holds everything.

</details>

## Key takeaways

- **Take the order at the counter, do the work in the back.** A web request isn't a workshop.
- **Ask for the biggest job.** The mean tells you about cost; the biggest job tells you about trouble.
- **Cut work into steps that can be repeated alone.** Save each result under a name made from its input.
- **Different sizes need different lanes.** Otherwise the largest job decides for all.
- **Busy isn't useful.** Watch what comes out, not how warm the machines are.
- **Cheap machines fit small, repeatable jobs.** A lost machine should cost minutes.

## What next?

Go on with the story, or go deeper into one part:

- Next chapter: [Forty services, eleven people](#atl-c07)
- [Claim check, polling and valet keys in C#](#dp-claim-check-async)
- [Hosting plans and cold starts for functions](#arch-serverless/h-flow-2-scale-to-zero-and-the-cold-start)
- [Delivery promises: at least once and friends](#messaging-delivery)
- [The map of all shapes](#atl-story)

Two questions for your team:

1. What's the biggest job our system has ever seen, and what would happen if two of them came together?
2. If we switched off one worker right now, how much work would we lose?

## Sources

- Web-queue-worker style, Azure Architecture Center: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker
- Big compute style, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/guide/architecture-styles/big-compute
- Azure Batch overview: https://learn.microsoft.com/azure/batch/batch-technical-overview
- Spot machines in Azure Batch, with advice on short tasks and checkpoints: https://learn.microsoft.com/azure/batch/batch-spot-vms
- Azure Functions hosting options and time limits: https://learn.microsoft.com/azure/azure-functions/functions-scale
- Service Bus locks, renewal and settlement: https://learn.microsoft.com/azure/service-bus-messaging/message-transfers-locks-settlement
- Prime Video's move to one process, InfoQ: https://www.infoq.com/news/2023/05/prime-ec2-ecs-saves-costs/
- Fundamentals of Software Architecture, 2nd edition: https://nealford.com/books/SAF2e.html
- Fitness functions, InfoQ: https://www.infoq.com/articles/fitness-functions-architecture/
