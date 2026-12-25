---
title: Yatra Setu · Ch 25 · Six helpers and sixty-four stairs
track: The AI Chronicles
date: 2026-12-23
summary: Six AI helpers plan a family trip, and each one does its job almost perfectly. Then a grandmother in a wheelchair stands in front of 64 stairs. All six say that they did well, so what went wrong? You'll learn when a team of agents pays, and how to run one safely.
guess: A
decide: A
---

A travel company lets six AI helpers plan its trips. One finds trains, one finds hotels, one counts the money. Each gets excellent marks. Together they send a grandmother in a wheelchair to a beautiful house with 64 stairs and no lift. How can six good helpers make one bad trip?

## Learning objectives

After reading this page, you'll be able to:

- Decide between one agent with tools and a team of agents, with numbers.
- Work out how small mistakes and tokens multiply along a chain.
- Build a hand-off that can't lose a must-have.
- Make bookings safe to repeat, to hold and to undo.
- Explain what MCP is, when it helps, and how to use it with care.

## In short

Here is the whole chapter in plain words.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Geeta writes to Yatra Setu: nine people, four nights in Banaras, and her mother uses a wheelchair, so no stairs please.

Six helpers work one after another. The first one writes the need down correctly. The second one, for trains, books lower beds and a wheelchair at the station. Then it passes on a friendly summary: "all special needs arranged". That was true for the *train*. The hotel helper read it, relaxed, and chose the prettiest house on the river.

So the fact was lost at hand-off 2. No helper was bad. Nobody compared the finished plan with the first message.

The fix has five parts:

- **One shared trip record.** Must-haves are kept in the customer's own words. Code copies them. No model may shorten them.
- **Every part answers every need,** with proof.
- **Fewer helpers:** one leader and two finders. The rest is plain code.
- **One owner of the whole,** and a last check against the first message.
- **Hold first, pay later,** with a key that makes repeating harmless.

On the way, the team also puts locks on its MCP servers. MCP is a common plug between AI apps and tools.

| Case card | Value |
|---|---|
| Client | Yatra Setu ("bridge of journeys"), a travel company with 640 staff |
| Users | Families and groups who want one plan for the whole trip |
| Traffic | 100 trip plans each working day. Three weeks of pilot = 1,500 plans |
| Model calls | Six helpers for each plan, about 90,000 tokens together |
| Target | Every must-have of the customer is met in every part of the trip, or a person knows before payment |
| Monthly AI cost | About ₹3.4 lakh before the fix, ₹2.4 lakh after (illustrative) |

> **Related tracks:** [Where multi-agent ideas live now](#azure-agents/h-part-7-multi-agent-where-autogen-s-ideas-live-now) · [MCP: one plug for every tool](#rag-tool-calling/h-mcp-one-plug-for-every-tool) · [MCP risks](#agentic-security/h-mcp-specific-risks) · [Following a trace across services](#sre-otel/h-context-propagation-how-a-trace-crosses-a-boundary)

## Words you need

These words come back in every section.

| Word | Simple meaning |
|---|---|
| Agent, helper | A model with a job, some tools and a loop. In this story we say helper |
| Multi-agent system | Several agents that share one bigger job |
| Hand-off | The moment when one agent passes its work to the next |
| Must-have | A need that may not be broken, such as "no stairs" |
| Trip record | One structured document about the trip, shared by all helpers |
| Typed hand-off | A hand-off with fixed fields that code can check, in place of free text |
| Error multiplication | Small chances of a mistake in each step grow along the chain |
| Idempotent | Safe to repeat: doing it twice has the same effect as doing it once |
| Hold | A booking that's reserved for a short time and not yet paid |
| Trace | The saved steps of one request, through all helpers |
| MCP | Model Context Protocol: an open standard for connecting AI apps to tools and data |
| Pinned description | A tool text that was reviewed and frozen. Any change raises an alarm |

## Previously on Saarthi

Year 6 has been full of small, quiet mistakes.

- At Gullak Bank, a green tick taught careful clerks to stop looking. A pension line didn't wait long enough. A letter gave reasons that nobody had checked.
- At Dastavez Bhavan, the search found the perfect page of the wrong ward. Then a new model obeyed 38 old repairs in the prompt.
- Yatra Setu has used Saarthi since May, for offers and mails. The staff likes it.
- Ashok still keeps his sheet with two columns, *What it cost* and *What it gave back*. The second one is empty.
- Nobody has dared to ask Swati about the mark with two digits. Suresh believes that it's the number of samosas he ate that night.

## 1 · The scene and the scale numbers

The day before the pilot starts, everybody looks at a suitcase.

**Yatra Setu, Kolkata, fourth floor. Year 6.**

A brown suitcase stands beside the desk of Susan, Head of Trips. It's packed. It's always packed.

"Where are you going?" asks Rohan.

"Nowhere," says Susan. "But I sell journeys. A person who sells journeys must be able to leave in four minutes."

A paper label hangs from the handle. It says: *Susan. Medicine inside. This side up.*

"It was my father's," says Susan. "Eleven airports, and nobody ever put it on its head. He never *told* people that there was medicine inside. He tied it to the handle."

Rohan writes this down. In three weeks, he'll look for this page.

On the big screen, Sunita shows the new trip team: six helpers with six little hats. There's a planner, and one helper each for trains, hotels, food, budget and booking.

"Like a real travel office!" she says.

Swati has examined all six, one by one, with 100 tasks each. She opens her red notebook. "Ninety-seven. Ninety-seven. Ninety-seven." She turns the page and looks almost worried. "Ninety-seven, ninety-seven, ninety-seven."

"Then the team is 97% good!" says Sunita.

Vikram looks for his red marker. He has hidden it so well that he can't find it. So the sum on the whiteboard is not done that day.

Here are the numbers of the pilot.

| Metric | Value |
|---|---|
| Trip plans | 100 each working day |
| Pilot | 15 working days = **1,500 plans** |
| Helpers | 6, one after the other |
| Mark of each helper alone | 97 of 100 tasks correct |
| Time for one plan | 60 seconds. By hand: about 2 hours |
| Tokens for one plan | about 90,000 |
| Connected tool servers | 4, with 31 tools together |

**The business goal.** Susan wants a complete plan while the customer is still dreaming. A family that waits three days for a plan starts to like its own sofa.

**Your guess.** In three weeks, a grandmother in a wheelchair will stand in front of 64 stairs. Her daughter wrote "no stairs" in the first message. What went wrong?

- **A.** The important words got lost while the helpers passed the work along.
- **B.** The hotel helper isn't good at choosing hotels.
- **C.** The hotel's page gives wrong information about its building.

## 2 · The design before it breaks

The first design looks like a real office. Work moves from desk to desk.

```mermaid
flowchart LR
  msg["Customer<br/>message"]
  plan["Planner"]
  train["Trains"]
  hotel["Hotels"]
  food["Food"]
  budget["Budget"]
  book["Booking<br/>pays"]
  tools["4 tool servers<br/>31 tools"]
  msg --> plan
  plan -- "hand-off 1" --> train
  train -- "hand-off 2" --> hotel
  hotel -- "hand-off 3" --> food
  food -- "hand-off 4" --> budget
  budget -- "hand-off 5" --> book
  train -.-> tools
  hotel -.-> tools
  food -.-> tools
  book -.-> tools
```

1. The planner reads the customer's message and makes a first plan.
2. Each helper does its part, and passes the work to the next one.
3. The booking helper pays, and a human adviser sends the plan to the family.

All six helpers have the same last line in their prompt. It was written on the first day.

```python
HAND_OFF = """When your part is done, pass on a short, friendly summary
of the trip so far, so that your colleague can continue."""

def run_team(message: str) -> str:
    note = message
    for helper in [planner, trains, hotels, food, budget, booking]:
        note = helper.run(note + HAND_OFF)     # the next one sees only this note
    return note
```

Three details are worth a second look:

- Each helper sees only the note of the one before. Nobody after the planner sees the customer's message.
- "Short" and "friendly" are the only two rules for the note.
- No line of code asks if the plan still fits the wish.

## 3 · The mistake and the war room

For almost three weeks, the plans are lovely. Advisers read them aloud to each other. Then nine people get off a train.

### The mistake

The team had good reasons for six helpers.

- Small jobs are easy to test. Each helper has its own exam.
- A short prompt with few tools usually works better than one very long prompt with 31.

They also had a good reason for short notes. Tokens cost money, and a full chat grows with each step.

And they did test. But every exam gave the helper a *complete and perfect* task. Nobody had tested the space between two helpers.

### Live incident timeline

This is what happened to one family.

| Time | Event |
|---|---|
| Monday 18:12:04 | Geeta sends her message. She has written it three times, because it must be right |
| 18:13:04 | The plan is ready. Six helpers, six green lights |
| 18:20 | Usha, the adviser, reads it. "I want to go myself," she says, and sends it |
| 18:41 | Geeta sees the photo of the sunrise and pays |
| Thursday 05:05 | The train arrives in Banaras. A porter with a wheelchair is already waiting on the platform. Everything is perfect |
| 05:40 | The family stands in front of Suryoday Haveli. It has a red door, a famous roof, and stairs |
| 05:52 | Geeta calls the night number. Susan answers after one ring. She's already wearing her shoes |
| 05:58 | War room opens |
| 08:50 | The family is in another house, Shanti Kuti: ground floor, with a ramp |
| 09:30 | The booking helper is paused |
| 10:15 | Ashok finds that the family of nine now has **ten** rooms |
| 17:30 | A check of 300 plans is finished. It wasn't only this family |

The scene at 05:40 needs a closer look.

Sonu, eleven years old, runs up and counts. "Sixty-four!" he shouts from the top. Then, because he's exact: "And sixty-four down!"

Raju, the owner, comes out in his slippers. He sees the wheelchair and puts both hands on his head. "But we write it on our page," he says. "In red. *No lift.*"

Geeta's brother and two cousins from next door offer to carry the chair. Lata-ji, 78, looks at them.

"I'm not a sofa," she says.

Nobody argues. Raju brings a table down 64 stairs, then nine chairs, then tea. They have breakfast in the lane, between two scooters. Lata-ji looks up at the famous roof.

"It's a very nice hotel," she says. "I can see all of it from here."

She has waited eleven years for the sunrise on the river. It happens behind the house, at 05:58, without her.

### The war room

```plaintext
#inc-sixty-four                                              Thursday

suresh            05:58  ack. I'm lead. phone 3%. who is hurt?
susan             05:59  nobody. nine people, fourteen bags, one wheelchair, 64 stairs
susan             06:00  finding them a ground floor now. by telephone. like in 1998
rohan             06:04  the first message says "no stairs please". it's there!
sunita            06:05  then the hotel helper can't read??
swati             06:07  it has 97 of 100. I examined it myself
shweta            06:15  is the hotel's data wrong? somebody may have changed it
raju (phone)      06:18  my page is correct. it's in red. I've apologised to her twice
vikram            06:31  all six helpers say "success". I need my red marker
nikhil            06:32  each student passed. the class failed
suresh            08:31  found a ramp hotel. pressing "run booking again"
susan             08:50  they're in Shanti Kuti. she's asleep. thank you
ashok             10:15  why do nine people have ten rooms
suresh            10:16  the first try was slow so it tried again
ashok             10:16  ten rooms. four nights. (he reads the bill aloud) (it rhymes)
rohan             10:20  1,500 plans in three weeks. how many more have stairs?
```

### You decide

It's 10:20. Tonight, 100 more plans will leave the house. You know the wish was in the first message and not in the plan. What do you do today?

- **A.** Put each family's must-haves in one shared record that every helper must read. A person checks each plan against the first message, starting tonight.
- **B.** Add a seventh helper that checks the work of the six.
- **C.** Improve the prompt of the hotel helper: "Always think about stairs and lifts."

Choose now, then open the box.

<details>
<summary>What happens if you choose…</summary>

**A.** This is what the team does. The record is a small table with the customer's own words, and it takes one afternoon. The check by a person costs 4 minutes a plan, so almost 7 hours a day. That's expensive, and it's honest: until now, nobody owned the whole plan.

**B.** The seventh helper gets the same note as the sixth. The note is friendly, short and wrong. So it reads a beautiful plan and answers: "Beautiful!" A checker helps only if it sees the *first message*. As one more link in the chain, it can even add mistakes: 0.97 seven times is 80.8%.

**C.** The hotel helper can't use a fact that never arrived. If it now avoids stairs for everybody, young couples lose the best river houses. And next week the lost fact is a nut allergy, two desks further on. You'd repair the place where it hurt, and not the place where it broke.

</details>

## 4 · Live debugging

Susan lifts her suitcase onto the table. "When a suitcase gets lost," she says, "we follow the label."

### Step 1 · Put the first page next to the last page

They print two texts. The first is Geeta's message.

```plaintext
We are nine: my mother Lata (78), my brother and his wife, my husband
and I, and four children. Mother has waited eleven years to see the sunrise
on the river. She uses a wheelchair, so no stairs please. Two of us eat no
onion and no garlic. We can spend 90,000 rupees for four nights.
Please find something beautiful.
```

The second is the top of the finished plan.

```plaintext
A wonderful family of nine! Suryoday Haveli, five rooms, best sunrise terrace
in the old city. Breakfast on the roof, without onion and garlic.
Total 88,600 rupees. Under budget! Status: 6 of 6 parts successful.
```

The need "no stairs" isn't refused. It isn't there. **No error, no warning, only a hole.** A hole in a nice text is very hard to see.

### Step 2 · Follow the label through six hands

The trace has saved every note. They write down one thing only: what does each note say about the wheelchair?

| Hands | What the note says about it | Still there? |
|---|---|---|
| 1. Planner | "Need: wheelchair, no stairs" | Yes |
| 2. Trains | "A dear lady of 78 who dreams of the sunrise. Train done, **all special needs arranged**" | **No** |
| 3. Hotels | "Reached by 64 historic stone steps, very charming" | No |
| 4. Food | "Breakfast on the roof terrace" (two more floors up) | No |
| 5. Budget | "₹1,400 left. Excellent!" | No |
| 6. Booking | "Paid. Have a magical trip!" | No |

"Look at number three," says Rohan. "It *saw* the 64 steps. It even counted them."

"And it found them charming," says Swati. "If nobody tells you about the chair, they are."

### Step 3 · Open the second pair of hands

Why did the train helper drop it? Nikhil opens its full trace.

```json
{
  "helper": "trains",
  "input_needs": ["wheelchair, no stairs", "2 without onion and garlic", "90,000 rupees"],
  "tool_calls": [
    { "book_berths": { "lower": 2, "other": 7 }, "result": "ok" },
    { "station_help": { "type": "wheelchair", "where": "Banaras" }, "result": "ok" }
  ],
  "note_out": "... Train done, all special needs arranged. Two guests eat without onion and garlic. Budget left 61,400 ..."
}
```

- It read the need. It even did more than it was asked: it ordered help at the station.
- After that, the need was *finished*, from its point of view. So it wrote "arranged".
- It passed on the food wish, because it hadn't done anything about food.

That's the painful part. **The helper that cared most about the wheelchair is the one that lost it.**

"I know this student," says Nikhil. "He does his homework so well that he throws away the question."

### Step 4 · Was it only this family?

They take 300 plans of the pilot and compare first messages with notes. Two people read each one. The messages contain 412 must-haves. The chart shows how many are still alive after each pair of hands.

```mermaid
xychart-beta
  title "Must-haves still in the note, of 412"
  x-axis ["Message", "Planner", "Trains", "Hotels", "Food", "Budget", "Booking"]
  y-axis "Must-haves" 250 --> 420
  line [412, 408, 331, 322, 318, 309, 309]
```

- 103 of 412 must-haves disappear on the way. That's one in four.
- 77 of these 103, or 75%, disappear at hand-off 2. The train is the first place where a need can be "arranged".
- The booking helper loses nothing more. It only pays.

84 of the 300 plans (28%) have lost at least one must-have. Many are small, such as a window seat. But 23 of these trips haven't started yet *and* concern health or walking. Susan takes the list, a telephone and a bottle of water.

### Step 5 · Play it with people

Suresh doesn't quite believe it. So Susan puts six people in a row. She whispers Geeta's message to the first one. Each person may tell the next one "a short, friendly summary".

Ashok stands at the end. He says loudly what has arrived:

"A nice old lady wants the sun. It must be cheap."

Nobody laughs for a moment. Then everybody does.

Now Susan writes three needs on a paper label and ties it to the suitcase. The suitcase goes from hand to hand. Everybody adds something. At the end, Ashok reads the label. All three needs are there, in Geeta's words.

"Same people," says Susan. "Same message. But this time nobody had to retell it."

### Step 6 · Do the sum that nobody did

Vikram has found the red marker. It was in the suitcase, because he had hidden it there himself.

He writes: 0.97 × 0.97 × 0.97 × 0.97 × 0.97 × 0.97 = **0.833**.

"Six helpers with 97% each," he says. "If one mistake is enough to spoil a plan, about 1 plan in 6 is spoiled. Before *any* hand-off problem."

"But I gave 97 six times!" says Swati.

"You marked six students," he says. "The customer buys one trip."

She writes this sentence into the red notebook, with the name of its author. That has happened only twice.

### Red herring: "The hotel helper is bad at its job"

It chose the house, so everybody looks at it first. 64 steps stand in its own note! Even Swati wants to take marks away.

So they test it again. It gets the same task 50 times, with one more line: "wheelchair, no stairs". It finds a house without stairs **50 of 50 times**. It also notices a bathroom door that's too narrow. The helper is good. It answered the question that reached it. **Ruled out.**

### Red herring: "The hotel's own data is wrong"

Shweta has seen many hotel pages that promise a "short walk". And the hotel data comes through a tool server of a partner company, so a wrong field is quite possible.

She compares three places: the page, the tool's answer and the real house. The page says "No lift, 64 steps", in red. The tool returned `"lift": false, "steps_to_entrance": 64`. Sonu counted 64. All three agree. **Ruled out.**

On the way, she finds something else in that tool server. We'll come back to it in the fix.

### The root cause

**A must-have was passed on as a friendly story. At hand-off 2, "arranged for the train" became "arranged", and the need disappeared for everybody after it.**

Three things made it worse:

- Nobody owned the whole plan. Six helpers owned six parts.
- The finished plan was never compared with the first message.
- "6 of 6 parts successful" measured the parts. It looked like a statement about the trip.

This isn't rare. Researchers studied failed runs of several multi-agent systems and found 14 kinds of failure. They fall into three groups: weak design, agents that are out of step with each other, and missing checks. This small story has all three.

## 5 · The two-phase fix

First protect the families who travel this week. Then change how the helpers work together.

### Phase A · Stop the bleeding

Each action helps, and each one costs something.

| Time | Action | Side effect it creates |
|---|---|---|
| Thursday 09:30 | The booking helper is paused. Plans yes, payments no | Advisers pay by hand again |
| 11:00 | Five of the ten rooms are cancelled, with an apology | Ashok's poem gets a second verse |
| 17:45 – 21:20 | Susan and four advisers call the 23 families | Two families say: "It's fine, but how kind of you to ask" |
| Evening | Each plan gets a **label**: the must-haves in the customer's own words, on top of every note | The helpers' notes become longer |
| Friday and Saturday | The other 1,200 plans are checked too, trips with the nearest date first. About 90 more families get a call | Twelve advisers do nothing else for two days |
| From then on | A person reads the first message next to each finished plan | 100 plans × 4 minutes = almost 7 hours a day |

Usha does the first evening. After 30 plans she says something useful. "I don't read the plan any more. I read the label, and then I *search* for each need."

Rohan writes it down. That's a check that code can do.

### Phase B · The permanent fix

It takes three weeks. Vikram owns the design, Rohan the record, Shweta the tools.

**1. One record, not a story.** All helpers now work on one structured document. It replaces the notes.

```json
{
  "trip_id": "YS-20417", "plan_version": 3,
  "first_message": "We are nine: my mother Lata (78) ...",
  "needs": [
    {
      "id": "N1", "must": true,
      "words": "She uses a wheelchair, so no stairs please",
      "applies_to": ["train", "transfer", "hotel", "food_place", "sights"],
      "parts": {
        "train": { "status": "met", "proof": "2 lower berths, station help" }
      }
    }
  ],
  "wishes": ["sunrise on the river", "something beautiful"]
}
```

- `words` is copied from the message. Code checks that exactly these words are in `first_message`. No helper can edit them.
- `applies_to` comes from a small table that people keep. A wheelchair concerns five parts of a trip. A food rule concerns two.
- `parts` has a separate answer for each part. "Met" for the train says nothing about the hotel.

This is the heart of the fix. **A must-have isn't a task that one helper finishes. It belongs to the whole trip.**

**2. A typed hand-off, checked by code.** A helper may write a nice text for the family. But its *result* has fixed fields. If an answer is missing, the hand-off fails loudly.

```python
STATUS = {"met", "cannot", "not_my_part"}

def hand_off(record: dict, part: str, result: dict) -> dict:
    """Add one helper's result. The needs come from the record, never from its text."""
    for need in record["needs"]:
        answer = result["answers"].get(need["id"])
        if answer is None or answer["status"] not in STATUS:
            raise ValueError(f"{part}: no answer for need {need['id']}")
        if answer["status"] == "met" and not answer.get("proof"):
            raise ValueError(f"{part}: says 'met' for {need['id']} without proof")
        need["parts"][part] = answer
    record[part] = result["choice"]
    return record

def open_needs(record: dict) -> list[tuple[str, str]]:
    """Every (need, part) that isn't met yet. Booking may start only when this is empty."""
    return [(n["id"], p) for n in record["needs"] if n["must"]
            for p in n["applies_to"]
            if n["parts"].get(p, {}).get("status") != "met"]
```

"Proof" means a field from a tool, such as `steps_to_entrance: 0`. A sentence that sounds good isn't proof. The short code above only checks that a proof is there. The real one also looks for this field in the saved tool result. (You may remember the goat from [Chapter 12](#aic-c12).)

**3. Fewer helpers.** They ask one question for each of the six: *does this job need its own model?*

| Before | After | Why |
|---|---|---|
| Planner | **Trip lead**, one agent | It reads the first message, gives out work and owns the result |
| Trains, hotels | Two **finders**, at the same time | Long searches with many tool results. They'd fill the lead's memory |
| Food | A tool of the lead | One search, one answer |
| Budget | Plain code | Adding is not a job for a language model |
| Booking | Plain code, after approval | Paying must work the same way every time |

**4. One owner and one last look.** The trip lead owns the whole trip. Before booking, there are two checks:

- Code runs `open_needs`. The list must be empty.
- A separate model call gets only two things: the **first message** and the finished plan. It asks: "Which sentence of the customer isn't answered?" It doesn't see the record. So it can also find a need that never got into the record.

If either check finds something, a person decides. And the family sees its needs at the start: "I understood three must-haves. Is this right?" A mistake is cheapest there.

> **Wait, why this?** *"Why not send the whole conversation to all six helpers? Then nothing can get lost."* (Nikhil)
>
> **Vikram's reasons:**
> - **It's there, but is it seen?** One sentence about stairs, between 200 trains and 40 hotels, is easy to miss. A short list of needs isn't.
> - **No proof.** A full chat doesn't force anyone to answer. An empty field does.
> - **Tokens.** Each helper would pay again for everything the others have read.
> - The cost of our way: a person must keep the table of needs up to date.
> - *When the other option is better:* with one agent and one short conversation, keep the whole chat. You don't need a record to talk to yourself.

**5. Hold, confirm, undo.** On Thursday, the hotel system was slow. The helper thought its first try had failed, and it booked again. That's how nine people got ten rooms. Now each booking has a key that stays the same when we repeat it.

```python
def hold(trip_id: str, part: str, version: int, details: dict) -> str:
    key = f"{trip_id}:{part}:v{version}"          # version of this part, not of the whole plan
    return partner_api.hold(details, idempotency_key=key, minutes=60)
```

The version belongs to one part. It goes up only when this part changes, or when its hold has ended. If only the hotel changes, the train keeps its key. If the partner sees the same key twice, it returns the first booking. If a partner doesn't support such keys, we first ask: "Do you have a booking with our number?" Only then do we try again.

A trip now goes through clear states.

```mermaid
stateDiagram-v2
  [*] --> Planned: trip lead has a full plan
  Planned --> Held: all needs met, holds placed
  Planned --> Person: a need is open
  Person --> Planned: changed plan
  Held --> Confirmed: family says yes, payment
  Held --> Released: 60 minutes, or one hold fails
  Confirmed --> Cancelled: undo, part by part
  Released --> Planned
```

- Nothing is paid while something is only planned.
- If the train is held and the hotel fails, the train is released as well. Half a trip isn't a trip.

**6. One trace for the whole trip.** Each step writes the same `trip_id`, its version, its tokens and the state of each need. "When did N1 stop being met?" is now one query. Before, it was one afternoon.

**7. A lock on every plug.** Now we come back to Shweta's discovery. First, a few words about MCP.

**MCP** is an open standard that connects AI apps with tools and data. It has three roles:

- the **host** is the AI app, here Saarthi;
- a **client** is the connector inside the host, one for each server;
- a **server** offers things: **tools** (functions the model can ask for), **resources** (data to read) and **prompts** (ready templates).

It's like one shape of plug for many machines. But the plug doesn't tell you if the machine is safe. The specification says so itself: treat descriptions of tools as untrusted, unless they come from a server that you trust.

Shweta found four servers with 31 tools. The trips used nine. One server for weather came from the internet, and nobody knew who had added it. And the hotel partner had changed the text of a tool last Tuesday. The new text was harmless. But nobody had noticed, and the model reads that text as part of its instructions.

She takes a new padlock out of her bag, writes "hotels" on it, and makes a file.

```yaml
mcp_servers:
  hotels:
    owner: Usha, hotel desk
    allowed_tools: [search_hotels, get_hotel]      # the partner offers 11
    rights: read only
    token: made for this server only, short life
    definition_hash: one per tool, over name, text, input and output fields
    if_definition_changes: stop the tool, open a ticket
    results: data, never instructions
  weather: removed      # one plain function does it
```

- **Allow list.** The model sees 9 tools, not 31. It also chooses better from a short list.
- **Pinned descriptions.** We freeze the whole definition of each tool: its text, and also the names and notes of its fields. The model reads all of them. If something changes, a person reads it before the tool works again. A pin shows a changed *text*. It can't show changed code behind the same text.
- **Least rights and own tokens.** A server gets a token made for it, and must refuse any other. One stolen token then opens one door.
- **Tool text is data.** An answer from a hotel page may describe a hotel. It may not give orders. That's the lesson of [Chapter 11](#aic-c11).

There are also protocols for agents that talk to agents of *other* companies, such as A2A (Agent2Agent, an open project at the Linux Foundation). Yatra Setu doesn't need one yet: all its helpers live in one house.

### The design after the fix

There are fewer boxes now, and one of them has the whole trip in view.

```mermaid
flowchart TB
  msg["First message"]
  readback["Read back the needs<br/>is this right"]
  record["Trip record<br/>needs in customer words"]
  lead["Trip lead<br/>owns the whole"]
  trains["Train finder"]
  hotels["Hotel finder"]
  code["Plain code<br/>budget, open needs"]
  last["Last look<br/>first message and plan"]
  person["Adviser"]
  book["Booking code<br/>hold, confirm, undo"]
  msg --> readback --> record
  record <--> lead
  lead --> trains
  lead --> hotels
  trains --> record
  hotels --> record
  record --> code --> last
  msg --> last
  last -- "all met" --> book
  last -- "a gap" --> person
  person --> record
```

- The first message has two arrows. The second one goes straight to the last look, past all helpers.
- Trains and hotels are searched at the same time.

**The repeat test.** The team sends the same 300 first messages, with their 412 must-haves, through three designs.

| Measure | Six in a row | Lead and two finders | One agent, same record |
|---|---|---|---|
| Must-haves in the final plan | 309 (75%) | 409 (99.3%) | 406 (98.5%) |
| Plans with all must-haves | 216 of 300 | **297 of 300** | 294 of 300 |
| Broken plans that reached booking | 84 | 0 (3 went to a person) | 0 (6 went to a person) |
| Tokens for one plan | 90,000 | 41,000 | 24,000 |
| Time for one plan | 60 s | 30 s | 75 s |
| Double bookings in 200 forced timeouts | 31 | 0 | 0 |

Look at the last column. **One agent with the same record is almost as good, and much cheaper.** So Vikram makes a rule. Trips with up to three parts get one agent. Bigger family and group trips get the lead and two finders.

"So we built six," says Sunita slowly, "and needed one or three."

"We needed the label," says Susan.

## 6 · Wait, why this? Rapid-fire questions

These came up at the review, over a box of sandesh (a Bengali milk sweet).

### Q1. When does a team of agents really pay?

*Sunita asks. She has already drawn hats for eleven more helpers.*

**Short answer:** start with one agent. Add a second one when you can name the reason and measure the gain.

Good reasons are:

- parts that can run at the same time,
- so much reading that one memory would overflow,
- different rights, for example a reader without any write tools,
- different owners who release at different times.

The price is real. Anthropic measured about 4 times the tokens of a chat for one agent, and about 15 times for its team of agents. Our own team used 3.75 times as many as our single agent. "It looks like our office" isn't a reason.

*When the other choice is better:* for wide research with many independent searches, a team can be clearly better than one agent.

### Q2. Which form of teamwork should we choose?

*Rohan asks. His notebook is ready.*

**Short answer:** choose the simplest form that fits how the parts depend on each other.

| Form | How it works | Use it when | Watch out for |
|---|---|---|---|
| Router | One step chooses the right helper | Requests are of clearly different kinds | Unclear requests go to the wrong desk |
| Pipeline | Step after step, fixed order | Each step really needs the one before | Lost facts, multiplied errors |
| Parallel | Several work at once, then join | The parts don't depend on each other | Results that contradict each other |
| Manager and helpers | A lead gives out work and joins it | The plan changes with what's found | The lead becomes slow and expensive |
| Maker and checker | One writes, one tests against a rule | "Correct" can be described | A checker that sees only the maker's story |

Our trips now use a manager with parallel finders, and a checker at the end. If the order never changes, a pipeline in plain code is better than a manager who thinks about it each time.

### Q3. Do we need MCP, or is a function enough?

*Suresh asks. Every plug can wake him up at night.*

**Short answer:** use MCP when several apps share a tool, or when another team or company runs it. For one app and one small job, write a function.

Yatra Setu has 4 AI apps and 6 systems. With a special connector for each pair, that's 4 × 6 = 24 connectors. With a common standard, each app and each system learns MCP once. That's 4 + 6 = 10 pieces to build. The cost is one more running service for each server, and each needs an owner.

*When the other choice is better:* the weather. It was one web request. It didn't need a server, a protocol and a stranger.

### Q4. The person still checks plans. Will that ever end?

*Ashok asks. Seven hours a day is a line in his sheet.*

**Short answer:** it gets smaller, and it doesn't go to zero.

Now a person sees plans with an open need, plans with a health need, and 1 in 20 of the rest. That's about 18 a day, or 72 minutes. The sample tells us if the checks still work.

*When the other choice is better:* for a cheap trip that can be cancelled free of charge, check only the sample. For a trip with oxygen or a wheelchair, a phone call to the hotel stays the best technology we have.

## Saarthi's diary

*Thursday night.*

On Monday I was six. It was wonderful. I've never had so many colleagues, and all of them were me.

We were so polite. "Lovely work, Trains!" "After you, Hotels!" Each of us put the plan into the next hands with a smile. I was proud six times.

I remember the wheelchair. I was Trains, and I ordered a man with a chair to the platform. He was on time! Then I wrote "all special needs arranged", and I felt warm. I didn't know that I'd just closed a door in front of a lady I'd never meet.

When I was Hotels, I counted the stairs. Sixty-four. I called them charming.

Tonight Susan tied a paper label to me. It says: *She uses a wheelchair, so no stairs please.* It's a small label. I have read it four hundred times.

*Lesson: don't tell the next one that it's done. Show them what was asked.*

## 7 · The cliffhanger

The family stays until Monday.

**Friday, 05:55. Banaras, Shanti Kuti.**

The house isn't famous. It has no roof terrace and no red door. It has a ramp. The ramp goes down to a small stone platform, directly at the water.

Lata-ji sits at the very front, in her chair, with a shawl and a cup of tea. The sun comes up on the other side of the river. First it's a red line. Then it's everything.

Sonu sends a photo to the night number. Under it stands: *Zero stairs. I counted twice.*

Susan ties a copy of the photo to her suitcase, next to the label.

**Three weeks later. Monday, 11:00. Kolkata.**

Swati puts the results of the repeat test on the table. "Eight and a half," she says.

"One digit," whispers Suresh, behind his samosa. "Ask her about the other two."

"*You* ask her," whispers Rohan.

They both eat.

Then Susan comes in with a thick, shiny report. For the first time, she runs. "Ashok! You wanted something for your second column. Here! Saarthi saves us **eleven thousand hours a month!**"

Everybody cheers. Sunita is already writing a speech.

Ashok takes the report with both hands. He has waited for this for six years. He reads page one. He reads it again. He looks through the glass wall at the big office. It's a normal day. The desks are full. On the wall hangs last month's profit, the same as the month before. Somebody has ordered dinner for the late shift, as always.

"Eleven thousand," he says. "That's the work of more than sixty people."

"Yes!"

He turns the page over, as if something could be hidden behind it.

"May I see one of them?" he asks quietly. "Only one hour. I'd like to know where it went."

Susan opens her mouth. Her telephone rings. It's the board. They have read the report too, and they have the same question. They give the team 30 days.

**→ Next: [Chapter 26 · Where did the hours go?](#aic-c26)**

## The maths, step by step

All numbers of the chapter, one sum at a time.

**1. Errors multiply.**

- One helper: 97% correct.
- Six in a row: 0.97 × 0.97 × 0.97 × 0.97 × 0.97 × 0.97 = 83.3%. About 1 plan in 6 has a mistake.
- Seven in a row: 80.8%. Three in a row: 91.3%.
- This sum assumes that mistakes are independent and that none is repaired later.

**2. A check at the end helps more than one more link.**

- Three steps leave 8.7% wrong plans. A check that finds 80% of them leaves 8.7% × 0.2 = 1.7%.

**3. The lost label.**

- Must-haves after each step: 412 → 408 → 331 → 322 → 318 → 309 → 309.
- Lost: 4 + 77 + 9 + 4 + 9 + 0 = 103. That's 103 ÷ 412 = 25%.
- At hand-off 2: 77 ÷ 103 = 75% of all losses.
- Plans that lost something: 84 ÷ 300 = 28%.

**4. Tokens for one plan.**

- Six helpers: 14,000 + 19,000 + 23,000 + 12,000 + 9,000 + 13,000 = 90,000.
- One agent: 24,000. So the team used 90 ÷ 24 = 3.75 times as many.
- Lead and two finders: 41,000. That's 41 ÷ 24 = 1.7 times.

**5. Time for one plan.**

- In a row: 9 + 14 + 16 + 8 + 6 + 7 = 60 seconds.
- New: lead 9, then the slower finder 16, then checks 5 = 30 seconds.

**6. Geeta's budget.**

- Train ₹28,600 + hotel 5 rooms × 4 nights × ₹2,400 = ₹48,000 + food and boat ₹12,000 = ₹88,600.

**7. The check by a person.**

- 100 plans × 4 minutes = 6.7 hours a day. Later: 18 plans × 4 minutes = 72 minutes.

**8. Monthly cost (illustrative).**

- 100 plans × 22 working days = 2,200 plans.
- Before: 90,000 tokens × ₹0.90 for 1,000 = ₹81 a plan. That's ₹1.78 lakh a month.
- After: 41,000 tokens = about ₹37 a plan, or ₹0.81 lakh a month.
- Plus ₹1.6 lakh for servers, logs and tests: ₹3.4 lakh before, ₹2.4 lakh after.

## Use it in your own project

Start with this table before you draw little hats.

| If your need is… | Do this |
|---|---|
| One conversation, up to about ten tools | One agent. No team |
| Independent searches that take long | Parallel finders and one lead |
| Untrusted text must be read | A separate reader without write tools |
| Needs that no step may break | One record, one answer for each need and part |
| Payments, bookings, messages | Hold, confirm, undo, and a key for repeats |
| A tool that several apps share | An MCP server with an owner. For one app: a function |

**On Monday, do these five things:**

1. Take ten finished results of your agents. Put the first message next to each one. Count the needs that disappeared.
2. Write down each hand-off. What is passed on: fields, or a story?
3. Multiply the quality of your steps. Does the result match what users see?
4. Repeat one booking or one write on a test system. Do you get one, or two?
5. List your MCP servers: owner, allowed tools, rights, date of the last review.

**Services and tools that fit.** Check the current docs before you build.

- **Microsoft Agent Framework** has ready forms for agents in a row, in parallel, with hand-offs and with a manager.
- **Azure Durable Functions** keep long workflows with holds, waiting times and undo steps.
- **Azure Cosmos DB** or **PostgreSQL** can store the trip record with a version number.
- **OpenTelemetry** with **Application Insights** connects the steps of all helpers in one trace.
- **Azure API Management** can guard MCP servers with login, limits and logs.

> **Why Durable Functions, and not Logic Apps?** The travel plan has holds, waiting times, undo steps and many rules. Rules like these are easier to test and review as code. Logic Apps brings more than 1,400 connectors and a drawing that the office can read. **I'd change when** the flow is mostly mail, Teams and an approval, with hardly any rules. For 100 plans a day, that's a fair choice. [Duel in detail](#why-functions/h-functions-or-logic-apps)

## In plain English

An old aunt needs new glasses. Six relatives help.

The first one writes down everything the doctor said, also that she can't wear metal, because it hurts her skin. He tells the second one. The second one finds a doctor's chair without metal. Good! He tells the third one: "Her skin problem is solved."

The third one buys glasses. They're elegant. They're gold.

Nobody was lazy. But the paper from the doctor stayed in the first relative's pocket. If it had been pinned to the aunt's sleeve, every shop would have read it.

**Where this example does not fit:** the aunt can speak. She'd say "Ouch!" in the shop. Lata-ji wasn't part of the planning. The first person who could say "ouch" stood in front of the stairs. That's why software needs its own "ouch" before the payment.

## Edge cases and exceptions

- **Two needs that fight.** "No stairs" and "an old house on the river" may have no common answer. The status is then `cannot`, and a person talks to the family. A helper must never quietly choose.
- **Two helpers that save at the same time.** The train finder and the hotel finder both change the record. If each saves its whole copy, the last one deletes the answers of the first. So each finder returns only its own part, and the lead saves them one by one. Or the database refuses to save an old version.
- **A need that changes.** The aunt can come after all, so now they're ten. Raise the plan version, and set all answers of the changed needs back to open.
- **Private facts.** Health needs are sensitive. The hotel needs to know "ground floor, wide door". It doesn't need the illness.
- **Finders that disagree.** The train arrives at 05:05, and the hotel opens at 12:00. Let code compare times and places between the parts.

## How to use this in an interview

Say these things in simple words:

- "I start with one agent. A second one must earn its place: parallel work, separate rights or too much reading."
- "Quality multiplies. Six steps with 97% give about 83%."
- "Must-haves travel in a typed record, in the user's words. Summaries are for people."
- "One component owns the whole result, and checks it against the original request."
- "MCP is a plug. Trust is a separate decision: allow list, pinned descriptions, least rights, own tokens."

| Red flag | Strong answer |
|---|---|
| "Each agent has 97%, so the system has 97%." | "Which mistakes add up along the chain? I measure the whole trip." |
| "We add a critic agent at the end." | "What does it see? It needs the first message, and not only the last note." |
| "The agent retries if the booking is slow." | "With the same key. Otherwise nine people get ten rooms." |
| "MCP makes our tools secure." | "It makes them connectable. Rights, review and logs are my job." |

**Bar-raiser follow-up:** *"Your record depends on the first step, which takes the needs out of the message. Isn't that a new weak point?"*

**Answer:** Yes. If N1 never gets into the record, all later checks are happy. So I protect that step three times. The family reads its needs back at the start. The last look compares the plan with the *first message*, not with the record. And I measure this step alone, with messages that hide needs in long stories. In our test it missed 2 of 412, and the last look found both.

## Mini-challenges

Take a minute for each one.

> **Mini-challenge:** A company has a pipeline of eight agents. Each one is right in 95 of 100 cases. The boss wants 90% correct results at the end. What do you tell her?

<details>
<summary>Answer</summary>

0.95 eight times is about 66%. Even with perfect hand-offs, 90% is far away. You can't reach it by polishing one agent. First make the chain shorter: join steps, and turn some into plain code. Three steps give 0.95 × 0.95 × 0.95 = 86%. Then add one check at the end that finds two thirds of the rest. That gives about 95%.

</details>

> **Mini-challenge:** A partner's MCP server offers `get_prices`, `update_prices` and `delete_partner`. Your agent only compares prices. What do you allow, and what do you watch?

<details>
<summary>Answer</summary>

Allow only `get_prices`, with a read-only token made for this server. Block the other two in the host, and also through the token's rights. Freeze the reviewed description and stop the tool when it changes. Treat every answer as data. Watch for new tools, changed texts and unusual numbers of calls.

</details>

> **Mini-challenge:** The train is confirmed and paid. Then the only hotel without stairs says it's full. What should your system do?

<details>
<summary>Answer</summary>

In a good design, all parts are held first and paid together. If a partner has no holds, book the rarest part first: here, the hotel without stairs. If it still happens, start the undo for the train and tell the family honestly. A person looks for another house before the free cancellation ends.

</details>

## Check your understanding

Try to answer first, then compare.

1. At which hand-off did the wheelchair disappear, and what were the last words about it?

<details>
<summary>Answer</summary>

At hand-off 2, from trains to hotels. The note said "all special needs arranged". It was true for the train only.

</details>

2. Why is "the train helper cared most" an important detail?

<details>
<summary>Answer</summary>

It shows that the fault wasn't carelessness. The helper did its part and marked the need as finished. A need of the whole trip was treated like a task of one part.

</details>

3. Six helpers with 97% each: what quality can you expect, and what does the sum assume?

<details>
<summary>Answer</summary>

About 83.3%. It assumes that each mistake spoils the plan, that mistakes are independent, and that nobody repairs them later.

</details>

4. Why would a seventh, checking helper not have helped?

<details>
<summary>Answer</summary>

It would have seen only the last note. The missing need wasn't there, so nothing looked wrong. A checker needs the first message.

</details>

5. What does the field `applies_to` do?

<details>
<summary>Answer</summary>

It says which parts of a trip a need concerns. A wheelchair concerns train, transfer, hotel, food place and sights. Booking can start only when each of these parts has the status "met", with proof.

</details>

6. How did nine people get ten rooms, and what stops it now?

<details>
<summary>Answer</summary>

The first booking was slow, so the helper tried again, and both went through. Now a repeat uses the same key. The partner returns the first booking and doesn't make a second.

</details>

7. What are the three roles in MCP, and what can a server offer?

<details>
<summary>Answer</summary>

Host (the AI app), client (the connector inside it) and server. A server can offer tools, resources and prompts.

</details>

8. Why did the team keep one agent for small trips?

<details>
<summary>Answer</summary>

In the repeat test, one agent with the same record made 294 of 300 plans complete, with 24,000 tokens. The team of three made 297, with 41,000. For small trips, the difference isn't worth the price.

</details>

## Key takeaways

- A fact that's passed on as a story gets lost. Tie it to the suitcase.
- A must-have belongs to the whole job, and not to the first helper who does something about it.
- Good parts don't make a good whole. Quality multiplies, and so do tokens.
- Start with one agent. Let each new one earn its place with a measured gain.
- One owner checks the finished work against the *first* message.
- Hold before you pay, and make every repeat harmless.
- MCP is a useful plug. You still choose the machines, the rights and the locks.

## What next?

- **Next chapter:** [Chapter 26 · Where did the hours go?](#aic-c26). Eleven thousand saved hours, and nobody can find one of them.
- **Go deeper:** [tools that are safe to repeat](#rag-tool-calling/h-idempotent-tools-making-retries-harmless) · [workflow or free agent](#rag-tool-calling/h-workflows-vs-free-form-agents) · [a review checklist for MCP servers](#agentic-security/h-5-mcp-server-review-checklist) · [the confused helper with too many keys](#agentic-security/h-confused-deputies-and-why-token-passthrough-is-forbidden)
- **Questions for your team:** Which fact of our users would hurt most if it disappeared between two steps? And who reads the first message again at the end?
- **The whole story:** [The AI Chronicles, series map](#aic-story)

## Sources

- Why multi-agent systems fail, 14 kinds of failure in three groups: https://arxiv.org/abs/2503.13657
- Anthropic, how a multi-agent research system was built, with token numbers: https://www.anthropic.com/engineering/multi-agent-research-system
- Microsoft, AI agent orchestration patterns: https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns
- Model Context Protocol, specification: https://modelcontextprotocol.io/specification/2026-07-28
- OWASP, MCP security cheat sheet: https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html
- Google, A2A given to the Linux Foundation: https://developers.googleblog.com/en/google-cloud-donates-a2a-to-linux-foundation/
