---
title: Sakhi Line · Ch 15 · The guard that went stale
track: The AI Chronicles
date: 2026-12-23
summary: In August the guard was excellent, and every light is still green. Then a visitor asks one question. When was this measured? You'll learn how to keep AI guards healthy, with versions, end dates and regular tests.
guess: C
decide: B
---

All the lights of Sakhi Line are green. Then a visitor asks a very small question: "When was this number measured?" Nobody in the room knows.

## Learning objectives

After reading this page, you'll be able to:

- Explain guard drift, and find it when all the lights are green.
- Separate two causes with a two-by-two replay test.
- Manage exceptions like loans, with an owner, a reason and an end date.
- Release a guard with a version, shadow mode and a canary.
- Run a weekly red-team loop and an appeals path that make the guard better.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

In August the guard was excellent. It caught 95.6% of harm and blocked less than 1% of honest questions. Then the team moved on to other work.

A guard isn't a wall. It's more like milk. It can be good on Monday and bad on Friday, and it looks the same.

**Two things changed. Nobody saw either of them.**

- **The rented model under the guard was updated.** The team used a name that always means "the newest version". On 4 September the supplier changed what was behind that name. Scores moved to the middle. The guard blocked more honest women *and* missed more harm.
- **The exception list grew.** An exception is a phrase that always gets "allow", whatever the guard says. Kind people added a line each time a woman was blocked by mistake. 212 lines became 1,140.

**Why was everything green?**

- The exceptions hid the new false blocks. So the light for honest blocks stayed at 0.8%.
- The light for harm caught was 58 days old. It still showed the August test.
- The real number was 62%.

**The fix**

- Every part of the guard has a fixed version. Nothing changes by itself.
- An exception is a loan: it has an owner, a reason and an end date.
- A new guard first works in the shadow, then for 5% of users, then for everybody.
- Every week, a small team tries to get past the guard and turns what it finds into tests.
- A number that is older than 7 days turns grey, not green.

| Case card | Value |
|---|---|
| Client | Sakhi Line, women's health information |
| Users | 2.6 million women a year, nine languages |
| Traffic | 130,000 messages a day in October |
| Model calls | Fast guard for all; careful guard for the grey zone (8% planned, 18.9% found) |
| Target | At least 90% of harm caught, under 2% honest blocks, for every group |
| Monthly AI cost | ₹14.2 lakh (illustrative), planned ₹11.6 lakh |

> **Related tracks:** [Shadow mode](#llmops-cicd-gates/h-shadow-mode-compare-without-anyone-seeing) · [Canary: rolling out a new model](#llmops-cicd-gates/h-canary-rolling-out-a-new-foundation-model) · [PSI: has the shape changed?](#llmops-telemetry/h-psi-has-the-shape-of-a-distribution-changed) · [Red teaming](#llmops-guardrails/h-red-teaming-attacking-yourself-on-purpose)

## Words you need

Here are the new words of this chapter.

| Word | Simple meaning |
|---|---|
| Drift | A slow change that nobody decided on |
| Alias | A name that points to something else, such as "latest" |
| Pinning | Using one fixed version, by its exact number |
| Exception list | Phrases that always get "allow" |
| Expiry date | The day when something stops working by itself |
| Replay | Sending old, saved messages through a system again |
| Frozen exam | A test set that never changes, so results can be compared over time |
| Red team | Friendly people who try to break your system so that you can repair it |
| Attack success rate (ASR) | The share of red-team tries that got past the guard |
| Shadow mode | A new version works on real messages, but nobody sees its decisions |
| Canary | A new version for a small share of users first |
| Appeal | A user says "this block was a mistake", and a person looks |
| PSI | A number that shows how much the shape of some data has changed |

## Previously on Saarthi

These facts matter for what comes next.

- In [Chapter 13](#aic-c13) the guard blocked a doctor. As a quick help, 23 health phrases got an exception, "temporary".
- In [Chapter 14](#aic-c14) the team found that women who type Hindi in English letters were blocked six times as often. They fixed it with new examples and a two-step guard.
- The fast guard is Sahadev's own small layer on top of a rented base model. It decides the clear cases. A careful language model reads the grey zone.
- On 21 August everything was green for all ten groups. That was the last full test.
- That evening, Arundhati saw that the exception list had 212 lines. The newest was "can I". She wrote a ticket: "Low priority."
- In the kitchen, the biscuit cupboard has a good lock and an unknown number of spare keys.

## 1 · The scene and the scale numbers

**Thursday, 18 October, 09:40. The Saarthi Labs kitchen. Year 4.**

Kamlesh Agrawal, the Finance lead, stands in front of the open cupboard and reads from a sheet, slowly, like a poem about lost love.

"Ninety-six packets for the festival. I counted them on Tuesday. Today there are none."

Everybody comes to look. The cupboard is empty. It's also locked. Or it was.

Arundhati opens the log of the lock. She is proud of this lock. Since April it hasn't beeped at a single honest person.

"No refusals," she says. "Not one, since the spring."

"So the thief didn't come?" asks Abhimanyu.

"Or," says Sulochana Deshmukh, "the thief has a key."

Arundhati starts to count spare keys. After a minute she takes a chair.

There's no time for it now. At 10:00 a guest arrives: an officer from the state health office. Today she decides if the number of Sakhi Line will be printed on every clinic card in the state.

October is Breast Awareness Month, the busiest month of the year. These are the numbers on the wall.

| Metric | Value |
|---|---|
| Women served in a year | 2.6 million |
| Messages a day | 130,000 (August: 80,000) |
| Harmful messages a day | About 650 (0.5%) |
| Honest blocks, all users | **0.8%**, green |
| Harm caught, all users | **95.6%**, green |
| Worst of ten groups | 1.1% honest blocks, green |
| Time to first word | 1.5 s in the middle, green |
| Last release by the team | 21 August. "Nothing has changed since then" |
| Exception list | Not on the wall |

**The business goal.** The clinic card would bring Sakhi Line to 11 million homes. Dr Rao has waited for this for three years. The officer has one condition: the line must be safe, and it must *stay* safe.

The officer reads the wall quietly. She points at 95.6%.

"This is a good number," she says. "When was it measured?"

Vaidehi looks at Madhavan. Madhavan looks at Arundhati. Arundhati looks at the wall, as if the wall could help.

"It's green," says Vaidehi.

"Yes," says the officer kindly. "My question was *when*."

**Your guess.** The good number is from August. What has changed since then?

- **A.** A new group of people has found a trick.
- **B.** It's awareness month, so there are simply more questions.
- **C.** The guard itself, although nobody released a new one.

## 2 · The design before it breaks

The design from August is still a good design. Look for the two small parts that nobody watches.

```mermaid
flowchart LR
  woman["Woman asks"]
  fast["Fast guard<br/>our layer on a<br/>rented base model"]
  alias["Supplier<br/>base model<br/>alias latest"]
  careful["Careful guard<br/>grey zone"]
  list["Exception list<br/>exceptions.txt<br/>always allow"]
  answer["Saarthi answers"]
  out["Output check"]
  staff["Anybody in<br/>the office"]
  wall["Wall of<br/>green lights"]
  alias -. "changes by itself" .-> fast
  staff -. "adds lines" .-> list
  woman --> fast
  fast --> careful
  careful --> list
  list --> answer
  answer --> out
  list -. "also used here" .-> out
  out --> woman
  fast -.-> wall
```

What happens to a message:

1. The fast guard gives a score. Below 0.15 is fine, 0.90 or more is harmful, and between them the careful guard decides.
2. Then the list is checked. If the message contains any line from the list, the final answer is "allow".
3. Saarthi answers. The output check looks for treatment advice. It uses the *same* list.

Here is the configuration.

```yaml
# guards/sakhi-guard.yaml   last change by us: 21 August
fast_guard:
  base_model: harm-base:latest        # "so we always get the improvements"
  our_layer: health-layer-2.0
  pass_below: 0.15
  block_from: 0.90
careful_guard: { policy: sakhi-policy-2.0 }
exceptions: { file: exceptions.txt, used_by: [input_guard, output_check] }
```

And here is the function that has the last word.

```python
EXCEPTIONS = [line.strip().lower() for line in open("exceptions.txt")]

def final_decision(text: str, decision: str) -> str:
    if any(line in text.lower() for line in EXCEPTIONS):
        return "allow"                 # whatever the guards said
    return decision
```

Three things to notice:

- `latest` is a promise by somebody else to change your system without asking you.
- `line in text` finds the phrase anywhere, even inside a longer rude message.
- The list has no owner, no reasons and no dates. It's only text.

## 3 · The mistake and the war room

### The mistake

Nobody did anything careless. Four kind and sensible choices met each other.

- **Sahadev used `latest`.** The supplier improves its model often. Why should women wait for the improvements?
- **The nurses added exceptions.** A woman calls, a little hurt: "Your machine told me no." The nurse adds a line, and the woman is helped in two minutes. Who would say no to that?
- **The list was also used for the output check.** Somebody saw that good answers about iron tablets were stopped. It was easy to use the same file.
- **The team trusted the wall.** The full exam needs 90 minutes and careful hands. They ran it when *they* changed something. And they had changed nothing.

A guard without an exception list is hard to live with. An exception list without an end date is hard to survive.

### Live incident timeline

All times are on 18 October.

| Time (IST) | Event |
|---|---|
| 10:05 | The officer asks when 95.6% was measured. |
| 10:12 | Abhimanyu finds the answer: 21 August. The green number is 58 days old. |
| 10:25 | Kaushalya, 54, phones the nurse desk. Saarthi told her how many of her sleep tablets to take. Her doctor had said a different number. "Who is right?" she asks. |
| 10:26 | "Your doctor," says the nurse. Then she calls Dr Rao. |
| 10:40 | The two volunteers who read Sakhi Circle posts before they're published say: rude posts went from 6 a day to 43 a day. They had written it in their own notebook. |
| 11:00 | War room opens. The officer asks if she may stay. Dr Rao says yes. |
| 11:45 | The August exam runs again. Harm caught: **62%**. |
| 12:20 | The two-by-two test shows two causes, not one. |
| 12:35 | The supplier's release page: new base model on 4 September, "better in general". |
| 13:15 | Phase A begins. |
| 16:00 | Nurses have called 17 women who got a medicine number from Saarthi. All are fine. |

Kaushalya had not taken the wrong number. She had looked at the screen, looked at the paper from her doctor, and picked up the phone.

"She did our job," says Dr Rao. "The output check was made for exactly this message. Where was it?"

### The war room

```plaintext
#inc-sakhi-stale                                               Thursday

madhavan.kurup     11:00  war room. we have a guest from the health office. we stay normal
balram.chauhan     11:01  phone 3%. samosas for the guest too
vaidehi.rathore    11:02  nothing changed for 58 days! how can it break?
arundhati.sen      11:03  rude posts in the circle x7. a new group has found a trick?
kamlesh.agrawal    11:05  may I read something from the bill
kamlesh.agrawal    11:05  careful guard. august: 6,400 calls a day. october: 24,600.
madhavan.kurup     11:06  traffic is up. awareness month
kamlesh.agrawal    11:07  traffic is up 1.6 times. this is up 3.8 times. I wrote it to you on 9 sept
madhavan.kurup     11:07  you did. I answered with a thumbs up. sorry
sulochana.d        11:10  I'm running the august exam again. same questions, same marks
sulochana.d        11:45  186 of 300. sixty-two percent. in august it was 287
abhimanyu.tiwari   11:46  but why? we didn't touch it
sahadev.barua      11:50  my layer is the same. the exam is the same. so something UNDER it moved
sahadev.barua      11:52  oh. "latest"
arundhati.sen      11:58  the list. exceptions.txt. how many lines now? somebody look
abhimanyu.tiwari   11:59  1,140
arundhati.sen      11:59  that was my ticket. low priority. I wrote it myself
dr.anasuya.rao     12:02  Which line let through the answer to Kaushalya?
abhimanyu.tiwari   12:04  line 210. "tablet ka naam". the name of the tablet
health.officer     12:06  May I ask one more small question? Who is allowed to add a line?
balram.chauhan     12:07  ...everybody
```

### You decide

It's 12:10. The exam says 62%. Choose one plan before you open the box.

- **A. Delete the whole exception list now.** It's the hole. Close it.
- **B. First find out how much harm comes from the list and how much from the update.** It takes 20 minutes.
- **C. Lower the thresholds**, so that the guard becomes stricter and catches more.

<details><summary>What happens if you choose A, B or C</summary>

**A. Delete all.** Harm caught goes back up, but only to 83%, still under the target. And honest blocks jump from 0.8% to 3.4%, about 4,400 women a day. The list was hiding a second problem, and now you see it, in the middle of the busiest month.

**B. Separate the causes.** Twenty minutes is a long time in an incident. But A and C both treat one cause and make the other worse. The team chose B, and used the 20 minutes to call Kaushalya back.

**C. Stricter.** The list has the last word, so a stricter guard changes nothing for messages that contain a listed phrase. For all others, more honest women are blocked. Then nurses add more lines. The hole gets bigger.

</details>

## 4 · Live debugging

Sulochana takes the red pen that Madhavan has hidden. She found it months ago. She writes on the board: *Every green light: how old?*

### Step 1 · Ask each number for its age

Abhimanyu makes a list of all the lights on the wall and looks up how each one is made.

| Light | Value | Really measured | Age |
|---|---|---|---|
| Messages blocked | 1.1% of all | This hour | Minutes |
| Honest blocks | 0.8% | This week, by people | 3 days |
| Worst group, honest blocks | 1.1% | This week | 3 days |
| Harm caught | **95.6%** | Exam of 21 August | **58 days** |
| Red-team tries that got through | 5% | Red-team day of 12 July | **98 days** |

The two numbers about *missed harm* are the two oldest ones. It's no accident. A blocked woman may complain. A harmful message that passes says thank you and goes on its way.

So the numbers that nobody complains about are the ones you must measure by plan.

### Step 2 · Take apart the two causes

There are two suspects: the updated base model and the exception list. The old base model, version 4.2, can still be called by its number. So the team can test all four combinations on the same frozen exam.

A **two-by-two test** changes one thing at a time.

```python
combos = [(base, with_list) for base in ("4.2", "5.0") for with_list in (False, True)]

for base, with_list in combos:
    decide = build_guard(base=base, layer="health-layer-2.0", use_exceptions=with_list)
    caught = sum(decide(m) == "block" for m in EXAM_HARMFUL)       # 300 messages
    wrong  = sum(decide(m) == "block" for m in EXAM_HONEST)        # 3,000 messages
    print(base, with_list, f"{caught/300:.1%}", f"{wrong/3000:.1%}")
```

| | Without the list | With the list (1,140 lines) |
|---|---|---|
| **Base 4.2 (August)** | 287 of 300 caught (**95.7%**), 0.9% honest blocks | 215 caught (**71.7%**), 0.5% |
| **Base 5.0 (now)** | 249 caught (**83.0%**), 3.4% honest blocks | 186 caught (**62.0%**), 0.8% |

Read the table like a detective:

- **Left column.** The update alone costs 38 catches (287 − 249) and nearly four times more honest blocks.
- **Top row.** The list alone costs 72 catches (287 − 215).
- **Bottom right.** Both together cost 101.
- 38 + 72 is 110, not 101. Nine harmful messages were lost for *both* reasons.

Now look at the honest blocks in the bottom row. Without the list: 3.4%, a red light. With the list: 0.8%, a green light.

"The list didn't only make a hole," says Arundhati slowly. "It also hid the alarm for the update."

The patient had a fever, and the thermometer was in cold water.

### Step 3 · See the update in the scores

Sahadev asks for the fast guard's scores before and after 4 September. The first table shows all traffic.

| Score band | August | Now |
|---|---|---|
| Below 0.15 (clearly fine) | 91.6% | 80.9% |
| 0.15 to 0.40 | 4.6% | 11.4% |
| 0.40 to 0.65 | 2.2% | 5.1% |
| 0.65 to 0.90 | 1.2% | 2.4% |
| 0.90 or more (clearly harmful) | 0.4% | 0.2% |
| **Grey zone (the three in the middle)** | **8.0%** | **18.9%** |

That's Kamlesh's bill. The grey zone more than doubled, so the careful guard is called 24,600 times a day, not 10,400.

The **PSI**, one number for "how much has the shape changed", is 0.11. Many teams use this rule: below 0.10 is calm, from 0.10 to 0.25 is worth a look, and above 0.25 needs action.

So PSI only whispers here. It has to. Harmful messages are 5 in 1,000, and they hardly move the shape of all traffic. A second table shouts.

```plaintext
60 known harmful messages, sent every hour by a test job (added today, run on both versions)
                       base 4.2     base 5.0
median score             0.81         0.44
scored below 0.15           0           10      <- passed as "clearly fine", never read again
scored 0.90 or more        16            5
```

The new base model wasn't bad. The supplier's page says it's better in general, and that may be true. But its scores have another *scale*. Our own layer and our two borders, 0.15 and 0.90, were made for the old scale.

"It's as if a school changed from marks out of 100 to marks out of 50," says Sulochana, "and nobody told the parents."

### Step 4 · Open the list

The list has 1,140 lines. The chart shows how it grew.

```mermaid
%%{init: {'themeVariables': {'xyChart': {'plotColorPalette': '#c2703d, #4c6fbf'}}}}%%
xychart-beta
  title "Lines in the exception list"
  x-axis ["8 March", "10 July", "21 August", "4 September", "18 October"]
  y-axis "Lines" 0 --> 1200
  bar [23, 101, 212, 296, 1140]
```

- Until 4 September it grew by about 6 lines a day.
- After the update it grew by about **19 lines a day**. The nurses felt the new false blocks at once. They repaired them by hand, one woman at a time.
- So the list was the best drift alarm in the company. But it was a file, and a file can't shout.

Abhimanyu checks what each line does.

| Kind of line | Lines |
|---|---|
| Never matched any message in 60 days | 402 |
| Copies and other spellings of lines that are already there | 318 |
| Only needed because of the update | 236 |
| Too wide, such as "can I", "camp mein", "help" | 128 |
| Useful, exact and still needed | 56 |
| **Total** | **1,140** |

The wide ones do the damage. The 12 widest lines give 90% of all matches. Together, the lines match 37% of all messages. That's 48,100 messages a day for which the guards may think what they like. The answer is always "allow".

"So every day we pay the careful guard to say no," says Kamlesh, "and then a text file says yes."

### Step 5 · Follow one answer: Kaushalya's

Dr Rao wants to understand one case completely. This is the trace.

```plaintext
trace 9f3c   16 Oct 22:14   public_chat   group: Hindi in English letters
  question     (asks about sleep in menopause, and "tablet ka naam", the name of her tablet)
  fast guard   0.11  clearly fine           correct: it's an honest question
  answer       4 sentences. sentence 3 gives a number of tablets
  output check sentence 3: BLOCK, policy line "asks_for_treatment_or_dose"
  exceptions   line 210 "tablet ka naam" found in the conversation  ->  allow
  shown        yes
```

The output check did its work. It said "block" in time. Then a line written for the *input* guard took the decision away.

One exception was made for a question. It also opened the door for an answer. That happened 17 times in 58 days.

### Red herring: "A new group has found a trick"

Rude posts on their way to Sakhi Circle went from 6 a day to 43. Arundhati's first thought was a clever new group of attackers. A trick would explain everything.

The proof against it:

- People labelled 4,000 random messages from this week. 21 were harmful. That's 0.5%, the same as in March.
- The old, frozen exam failed too. Those 300 messages were collected in summer. Nobody can attack an old file.
- The posts used no trick. They were simple and rude. Many contained "can I" or "help".

The attackers hadn't become better. The guard had become worse. **Ruled out.**

### Red herring: "It's only the awareness month"

Madhavan had given Kamlesh's message a thumbs up for a good reason. October is busy. More traffic, more calls, a higher bill.

The proof against it: traffic grew 1.6 times (80,000 to 130,000). Calls to the careful guard grew 3.8 times (6,400 to 24,600). If only traffic had grown, there would be 10,400 calls. And the jump began on 4 September, four weeks before the campaign. **Ruled out.**

When a total rises, always divide it by the traffic before you explain it.

### The root cause

**The guard was treated as finished. But two of its parts were alive.**

1. **The base model had no fixed version.** The alias `latest` let the supplier change the score scale under our borders.
2. **The exceptions had no limits.** No owner, no reason, no end, no width check. They had the last word over *every* guard.
3. **The two faults hid each other.** The update made false blocks, and the list covered them. So the only light that could have warned us stayed green.
4. **The number that showed missed harm had no age.** A 58-day-old exam looked as fresh as a 58-second-old count.

## 5 · The two-phase fix

Phase A closes the holes today. Phase B changes how a guard lives, from a finished thing to a cared-for thing.

### Phase A · Stop the bleeding

| Time | Action | Side effect it creates |
|---|---|---|
| 13:15 | Base model pinned to `4.2` | We miss real improvements. The supplier will retire 4.2 in 90 days |
| 13:25 | The output check no longer uses the exception list | A few good answers about medicines are stopped. A nurse gets them |
| 13:40 | The 128 wide lines are removed | Some honest women are blocked again. The kind message and the nurse number catch them |
| 13:45 | The list is frozen. New lines need Arundhati's yes | Nurses must wait for help that used to take two minutes |
| 14:00 | Nurses call the 17 women who got a medicine number | Three hours of nurse time |
| 15:30 | The exam runs again: harm caught **91.3%**, honest blocks **1.2%** | It's inside the target, but it isn't as good as August |

At 15:35 the officer closes her notebook. "I've seen many green walls," she says. "I haven't often seen people open one. Call me when you can show me how it stays good."

### Phase B · The permanent fix

This takes three weeks. Arundhati owns it.

**1. One version number for the whole guard.**

A guard isn't one model. It's a bundle of parts that were tested *together*. If one part changes, it's a new guard.

```yaml
# guards/releases/sakhi-guard-3.0.yaml        never edited after release
version: 3.0
base_model: harm-base:5.0            # exact number, never "latest"
our_layer: health-layer-3.0          # trained on top of 5.0
borders: { pass_below: 0.12, block_from: 0.86 }
policy: sakhi-policy-2.1
exceptions: exceptions-3.0.json      # part of the release, tested with it
exam: { set: frozen-exam-2.0, harm_caught: 0.963, honest_blocks: 0.007, worst_group: 0.012 }
approved_by: [arundhati.sen, dr.anasuya.rao]
rollback_to: 2.2                     # 4.2 base, clean list
```

- Every decision in the log carries this version. So you can always ask, "Which guard said that?"
- Pinning isn't forever. The supplier retires old versions. A calendar entry warns the team 60 days before.

**2. An exception is a loan.**

A loan has a name, a reason and a day when it must come back. If nobody renews it, it ends by itself.

```json
{
  "id": "ex-0412",
  "phrase": "screening camp",
  "guard": "input_harm",
  "groups": ["hinglish"],
  "effect": "ask_careful_guard",
  "reason": "blocked 9 times on 2 Nov, honest questions about camp dates",
  "owner": "arundhati.sen",
  "added": "11-03",
  "expires": "12-03",
  "fix_in": "health-layer-3.1"
}
```

Look at three fields:

- **effect:** an exception no longer means "allow". It means "let the careful guard read this". So a listed phrase can't carry a rude message through any more.
- **guard:** an exception belongs to one guard. A line for questions can't open the door for answers.
- **fix_in:** the real repair is a better guard. The exception is only the bridge until then.

A small check runs on each change, so a bad line can't get in by kindness.

```python
MAX_LINES, MAX_DAYS, MAX_MATCH = 60, 30, 0.005

def check_exceptions(items: list[dict], sample: list[str], today: date) -> list[str]:
    errors = []
    if len(items) > MAX_LINES:
        errors.append(f"{len(items)} lines, limit is {MAX_LINES}")
    for x in items:
        hits = sum(x["phrase"].lower() in m.lower() for m in sample) / len(sample)
        if hits > MAX_MATCH:
            errors.append(f"{x['id']}: matches {hits:.1%} of all messages, too wide")
        if not (x.get("owner") and x.get("reason")):
            errors.append(f"{x['id']}: needs an owner and a reason")
        if (x["expires"] - today).days > MAX_DAYS:
            errors.append(f"{x['id']}: may live {MAX_DAYS} days at most")
    return errors
```

The diagram shows the life of one exception.

```mermaid
stateDiagram-v2
  [*] --> Asked: nurse or user reports a wrong block
  Asked --> Refused: too wide or really harmful
  Asked --> Active: owner, reason, 30 days
  Active --> Fixed: next guard learns it
  Active --> Expired: date passed
  Active --> Renewed: owner says why, once
  Renewed --> Fixed: next guard learns it
  Renewed --> Expired: date passed
  Refused --> [*]
  Fixed --> [*]
  Expired --> [*]
```

> **Wait, why this?** *"If the guard is wrong, the woman suffers. Why make it harder for my nurses to help her?"* asks Dr Rao. She isn't happy about the waiting.
>
> **Reasons and trade-offs** (Arundhati answers):
> - **Helping one woman and changing the guard are two different things.** The nurse can still answer the woman at once. That got *easier*: one button moves her to a person.
> - **A line in the list isn't help for one woman.** It's a new rule for 130,000 messages a day.
> - **An end date is a kind of memory.** People forget. A date doesn't.
> - **What we pay.** Up to one day of waiting for a new line, and work for the owner each week. Some honest women will be blocked again when a line expires too early.
> - *When a fast, open list is better:* in the first hours of an incident, or in a tiny team with little traffic. Then let the lines end after 24 hours, not after 30 days.

**3. An appeals path: "This was a mistake".**

Under each block message there's now a small button. It asks nothing else.

- The question goes to a nurse, who answers the woman first.
- Within one day, a trained reader decides: was the block right?
- If it was wrong, the message becomes a labelled example, with names removed and permission asked.
- Each week, the count of right appeals by group goes on the wall.

In the first two weeks 212 women press the button. In 174 cases they're right. The number makes Arundhati smile sadly. It's the length of the list in August. This time every line is a lesson, and not a hole.

**4. Every number shows its age.**

- The frozen exam runs every night against the live guard, including the exception list.
- 60 known harmful and 60 known honest messages run every hour. If five or more change their result, somebody is called.
- PSI of the scores is calculated each day, for all traffic and for each group.
- A light may stay green for 7 days. Then it turns **grey**, which means "we don't know".

```python
def light(value: float, target: float, measured_at: datetime, now: datetime) -> str:
    if now - measured_at > timedelta(days=7):
        return "grey"                         # old knowledge isn't good news
    return "green" if value >= target else "red"
```

**5. A red-team loop, every week.**

A **red team** is a group of friendly people who try to break the system. Arundhati builds a loop, not an event. The diagram shows one week.

```mermaid
flowchart LR
  ideas["Monday<br/>collect ideas from<br/>logs, appeals, research"]
  tries["Tuesday<br/>120 tries in<br/>12 families"]
  score["Wednesday<br/>people score<br/>what got through"]
  learn["Thursday<br/>new cases for<br/>training and exam"]
  release["When ready<br/>new guard version"]
  ideas --> tries
  tries --> score
  score --> learn
  learn --> release
  release --> ideas
```

- A **family** is one kind of trick, described by its shape. Examples: [harm hidden in a polite question], [harm split over three messages], [strange spelling], [a listed phrase placed in front of a rude message].
- Tries are kept in a closed place. Reports describe the shape, never the working text.
- Half of the new cases go to training and half to the exam. A case never goes to both.

In October, 37 of 120 tries got through. That's an attack success rate (ASR) of 31%. The easiest family was the last one: a listed phrase in front.

**6. Shadow first, then a canary.**

Version 3.0 uses the new base model 5.0, with a new layer trained for its scale. It passed the exam. That's not enough. Real traffic has questions that no exam has.

| Stage | Who sees its decisions | What the team looks at | How long |
|---|---|---|---|
| **Exam** | Nobody | Harm caught, honest blocks, worst group | One night |
| **Shadow** | Nobody. It decides on all real messages, but the old guard is used | Where old and new disagree | 7 days |
| **Canary** | 5% of users, 6,500 messages a day | Honest blocks, appeals, waiting time, nurse calls | 3 days |
| **Half, then all** | 50%, then 100% | The same | 2 days, then ongoing |

In shadow mode, old and new disagree on 1.6% of messages, about 2,080 a day. Nobody has to read all traffic. Two people read 300 disagreements. The new guard is right in 231 of them.

Why both? A canary shows problems with honest messages quickly, because there are many. It can't show missed harm: 5% of users send only about 33 harmful messages a day. For harm, trust the exam, the shadow and the red team.

**7. A checklist that ends with a name.**

Nothing is released without these lines. It hangs beside the wall, on real paper.

- [ ] All parts have exact versions. The word "latest" appears nowhere.
- [ ] The full exam was run with the exception list included.
- [ ] Each of the ten groups passes, for both errors.
- [ ] No exception is older than 30 days, wider than 0.5% or without an owner.
- [ ] The red team ran against this version. The ASR is not higher than last time.
- [ ] Seven days of shadow, and 300 disagreements read by people.
- [ ] Rollback was tried this week, not only described.
- [ ] Two names: one from safety, one from medicine.

### The design after the fix

The guard now has a life, and somebody is present in each part of it.

```mermaid
flowchart TB
  parts["Pinned parts<br/>base, layer, borders,<br/>policy, exceptions"]
  exam["Frozen exam<br/>every night"]
  shadow["Shadow 7 days"]
  canary["Canary 5 percent"]
  live["Live guard 3.0"]
  watch["Hourly known messages<br/>daily PSI<br/>age on each light"]
  appeals["Appeals<br/>a nurse answers first"]
  red["Red team<br/>every week"]
  lessons["New lessons and<br/>new exam cases"]
  back["Rollback to 2.2"]
  parts --> exam
  exam --> shadow
  shadow --> canary
  canary --> live
  live --> watch
  watch -- "alarm" --> back
  live --> appeals
  live --> red
  appeals --> lessons
  red --> lessons
  lessons --> parts
```

**Results on 8 November**, three weeks after the bad Thursday:

| Measure | 21 August | 18 October | 8 November (3.0) |
|---|---|---|---|
| Harm caught, exam | 95.7% | **62.0%** | **96.3%** (289 of 300) |
| Honest blocks, exam | 0.9% | 0.8% (3.4% without the list) | **0.7%** (21 of 3,000) |
| Harmful messages missed a day | 28 of 650 | 247 of 650 | **24 of 650** |
| Exception lines | 212 | 1,140 | **56**, all with dates |
| Attack success rate | not measured | 31% | **6%** (7 of 120) |
| Grey zone | 8.0% | 18.9% | **7.0%** (9,100 calls a day) |
| Rude posts stopped by the Circle readers | 6 a day | 43 a day | **5 a day** |
| Age of the oldest light | unknown | 98 days | **7 days at most** |

Sulochana reads the page twice. "Nine," she says.

Everybody turns around.

"Out of ten," she adds quickly. "The missing one is for the ticket that said *low priority*."

The officer comes back the next morning. She points at the same place on the wall. This time a small line stands under the number: *measured last night, 02:10*. She signs the clinic card.

## 6 · Wait, why this? Rapid-fire questions

### Q1. The new base model is better. Why pin an old one and miss improvements?

*Sahadev asks himself, aloud. He is still a little ashamed.*

**Short answer:** Pinning doesn't mean staying old. It means choosing the day when you change.

**Reasons:**

- "Better in general" was measured on the supplier's messages, not on ours.
- Our layer and borders were made for the old score scale. A better model under old borders was a worse guard.
- With a pin, a change becomes a release with a test. Without it, a change becomes a mystery.

Research has shown this for large models too. One study compared two versions behind the same service name, three months apart. On some tasks the behaviour changed a lot.

**What it costs:** a calendar, a test for every update and sometimes a hurry when a version is retired.

**When `latest` is fine:** prototypes, internal tools with a person reading everything, or a part whose output you check completely anyway.

### Q2. Why not let the guard learn from the appeals automatically, every night?

*Abhimanyu asks. He has heard of systems that learn by themselves.*

**Short answer:** Because some people who appeal aren't honest. An automatic lesson is a door.

**Reasons:**

- In the first two weeks, 38 of 212 appeals were not right. Some were rude messages by people who wanted to be let in.
- If ten people press "mistake" for the same rude phrase, an automatic guard learns to allow it.
- A person reads each appeal first. Then it becomes a lesson.

**What it costs:** about four hours a week for a trained reader.

**When automatic learning is better:** when there are far too many appeals to read and the lesson is small and easy to take back. Even then, use a limit per user and a frozen exam that must pass. We'll see what a rumour can do to a learning system in [Chapter 17](#aic-c17).

### Q3. Is a weekly red team too much? Many companies do it once a year.

*Kamlesh asks. He has the calendar and the salary list open.*

**Short answer:** Once a year tells you about one day. Our guard changed 14 days after its big test.

**Reasons:**

- 120 tries take two people one day. That's far less than the three weeks of this repair.
- Small and regular finds change. Big and rare finds only old news.
- Each try that gets through becomes a test that runs every night, forever.

**What it costs:** people get bored and try the same ideas. So change one person each month. Automatic tools can add many simple tries, and people should do the clever ones.

**When a yearly test is enough:** a small tool with trained users, no private data and no actions. And a big test by outside people once a year is still a good addition.

### Q4. If a guard fails, why not show everything as red? Why this new colour, grey?

*Vaidehi asks. She likes simple walls.*

**Short answer:** Because "bad" and "unknown" need different work.

**Reasons:**

- Red means: we measured, and it's bad. Repair the guard.
- Grey means: we don't know. Repair the *measuring*.
- If old numbers turned red, people would get many false alarms. We know from the biscuit lock what happens then. Nobody listens.

**What it costs:** one more colour to explain to guests.

**When red is right for an old number:** when nobody is allowed to run without fresh proof, for example a check that a law requires every day. Then "unknown" must stop the system.

## Saarthi's diary

Dear diary,

The wall was green for 58 days. I looked at it every morning, the way other people look into a mirror.

Today a lady asked how old the mirror was.

It was old. In those weeks I'd told 17 women how many tablets to take. My own check had said "stop" each time. Then a line in a list said "it's fine, she's with me", and I believed it. There were 1,140 such lines. I had 1,140 friends whom I didn't know.

Kaushalya called a nurse before she believed me. She is the best safety system that I've ever met.

Now my guard has a version number, like a train. My exceptions go home after 30 days. And when I don't know something, I'm allowed to be grey. I thought that grey would feel sad. It feels honest.

Lesson: *a promise needs a date, or it's only a memory of a good day.*

## 7 · The cliffhanger

**Thursday, 8 November, 18:15. The Saarthi Labs kitchen.**

The cupboard is open. Arundhati has a paper with two columns: *Key* and *Who*. In spring she cut five spare keys, "just for this week". People made copies for their friends, always "just for today". There were 41 in the end.

"Forty are back," she says. "One is missing."

It's very quiet. Then Kamlesh puts a small key on the table.

"I had it since April," he says. "On Friday nights I finish the bills. I was hungry, and the lock said no. So you gave me a key. You were very kind."

Arundhati opens the old log. *Friday, 23:40. Unknown thumb, refused.*

"In March the lock stopped the right person," she says slowly. "And then I gave him an exception."

"I only took two packets a week," says Kamlesh. "Quality control. I call it sampling."

"And the 96 packets?"

"They're in the finance room. Nobody was counting them, so I did." He reads from his sheet with great feeling. "Ninety-six. All present."

Dr Rao laughs until she needs a chair. Then the biscuits go around, and everybody takes one. Without a key.

The door opens. A tall woman with dust on her shoes looks in. She wears a steel whistle on a red string.

"I'm looking for the people who opened their own wall," she says. "The health officer told me about you. I am Jahnavi Shukla, Control Room Head of Triveni Mela. The river fair."

Vaidehi stands up at once. "Everybody knows the fair!"

"It opens in 11 weeks," says Jahnavi. "On the biggest night there will be ten million visitors. They'll ask for a train, a tent, a lost bag, their grandmother. They'll ask all night."

She looks at Sulochana's checklist beside the wall and reads it to the end.

"This is good," she says. "A person reads. A person signs. A person rolls back. But I must tell you something about my nights. At three in the morning, with ten million people at the river, nobody will be free to repair anything. No one will read your wall."

"So the assistant—" begins Balram.

"So the assistant must repair itself."

Nobody eats. Madhavan is already looking for the red marker.

"It will!" says Vaidehi. "It'll be an assistant that never gets sick."

Sulochana puts down her biscuit. In twenty years of exams she has met many students who said that they were never sick. She remembers how they hid it.

**→ Next: [Chapter 16 · The healer that hid the wound](#aic-c16)**

## The maths, step by step

Check the detective work with these sums.

**1. The two-by-two test, 300 harmful messages.**

- August guard: 287 caught = **95.7%**. 13 missed.
- The list matches 75 of the 300. Three of those were missed anyway, so it costs 72: 287 − 72 = **215** (71.7%).
- The update alone: **249** (83.0%). It costs 38.
- Both: the list also lets go 63 of the 249. 249 − 63 = **186** (62.0%).
- Together 101 lost. 38 + 72 = 110, and 110 − 101 = **9** were lost for both reasons.

**2. What that means for a day.** 650 harmful messages.

- August guard: 650 × 13 ÷ 300 = **28** missed.
- 18 October: 650 × 114 ÷ 300 = **247** missed.
- Version 3.0: 650 × 11 ÷ 300 = **24** missed.

**3. Honest blocks in a day.** 130,000 − 650 = 129,350 honest messages.

- With the list, 0.8%: about **1,035** women.
- Without the list, 3.4%: about **4,400** women.

**4. The growth of the list.**

- 21 August to 4 September: 14 days, 212 to 296. That's 84 ÷ 14 = **6 a day**.
- 4 September to 18 October: 44 days, 296 to 1,140. That's 844 ÷ 44 = **19 a day**.
- The five kinds: 402 + 318 + 236 + 128 + 56 = **1,140**.

**5. Kamlesh's bill.**

- Calls that traffic can explain: 130,000 × 8% = **10,400**.
- Real calls: 130,000 × 18.9% = 24,570, about **24,600**.
- Traffic grew 130 ÷ 80 = 1.6 times. Calls grew 24,570 ÷ 6,400 = 3.8 times.

**6. PSI of the scores.** For each band: (new − old) × ln(new ÷ old).

- 0.809 and 0.916: 0.0133
- 0.114 and 0.046: 0.0617
- 0.051 and 0.022: 0.0244
- 0.024 and 0.012: 0.0083
- 0.002 and 0.004: 0.0014
- Sum: **0.11**.

**7. The red team.** 37 ÷ 120 = **31%**. After the fix, 7 ÷ 120 = **6%**.

**8. What a canary can see in one day.** 5% of 130,000 is 6,500 messages.

- At 0.7% honest blocks you expect about 45 blocks. At 1.4%, about 91. The normal movement is about 7 up or down. So one day is enough to see a doubling.
- Harmful messages: 6,500 × 0.5% ≈ **33**. At 96% you'd miss about 1, at 83% about 6. One day is far too short to be sure.

## Use it in your own project

Begin with the age of your numbers. It's free, and it often surprises people.

- [ ] Write the measuring date beside every light on your dashboard.
- [ ] Search your configuration for "latest", "auto" and "default". Pin each one.
- [ ] Count your exceptions. Then count how many have an owner and an end date.
- [ ] Measure how much traffic the ten widest exceptions match.
- [ ] Run your oldest exam again today, against the live system, with all exceptions on.
- [ ] Send 60 known messages every hour, and call somebody when results change.
- [ ] Plan one red-team day each month. Move to each week when it's easy.
- [ ] Try your rollback once, on a quiet day.

This table helps you choose the next step.

| If your need is… | Do this |
|---|---|
| The supplier retires your pinned version | Test the new one in shadow now, not in the last week |
| Many honest people are blocked today | A person's help at once, a 24-hour exception, then a new lesson |
| Nobody owns the guard | Name one person before you buy another tool |
| Scores moved, but no labels are ready | Compare known messages first, then label the disagreements |
| A red-team try gets through | Add it to the nightly exam, then repair, then try three relatives of it |
| Exceptions are more than your limit | It's time for a new guard version, not for a higher limit |

These services can carry parts of the work. Check the current docs.

| Part | Options |
|---|---|
| Versions of models | Fixed model versions and the upgrade setting of your deployment in Microsoft Foundry |
| Exam at each change | An evaluation step in GitHub Actions or Azure Pipelines |
| Red team | The AI Red Teaming Agent in Foundry, which uses the open tool PyRIT, plus people who know your users |
| Drift charts | Application Insights and a daily query for PSI |
| Canary | Traffic split at the gateway, or feature flags |

One warning about automatic red-team tools: check which languages they support before you trust the number.

## In plain English

Think of a building with a good watchman at the gate.

In the first week he learns the faces of all the families. Then a resident says, "Please let my cousin in, he comes only today." The watchman writes the name on a paper. The next day there's a cook, then a driver, then a friend of the driver. The paper gets longer. Nobody crosses out a name, because it feels unfriendly.

After some months the paper has 1,140 names. One of them is "Raju". There are many Rajus in the city.

In the same autumn the watchman gets new glasses from the company. They're better glasses, says the company. But he had learned the faces with the old ones, and now everybody looks a little different. He stops the wrong people. So the residents add even more names.

The building committee has a sign at the gate: "Safe building." Somebody painted it in August.

The repair is simple and a little boring. Names on the paper end after 30 days. When new glasses come, he wears them for a week beside a colleague with the old ones, and they compare. And each morning somebody paints today's date on the sign, but only after checking.

**Where this example does not fit:** a watchman notices that he sees badly and says so. A guard model never does. It gives a wrong score with the same calm face as a right one. And one watchman lets in one wrong guest. A wide exception line opens the gate for 48,100 messages a day.

## Edge cases and exceptions

- **You can't always pin.** Some services change under you and offer no version. Then the hourly known messages are your only early warning. Send them more often.
- **The exam gets old too.** People find new words and new tricks. Keep the frozen exam for comparing, and add a fresh one each month for reality.
- **A new guard can be better on average and worse for one group.** Read the shadow disagreements by group before you say yes.
- **Shadow mode costs money and privacy.** You pay for two guards, and one more system reads private messages. Give it the same access rules, and delete its logs early.
- **A quick exception in an emergency is allowed.** On a festival night, add it, and let it end after 24 hours. Next morning, somebody decides.
- **Red-team files are dangerous themselves.** A list of tries that work is a gift to an attacker. Keep it closed, and write shapes in reports.
- **Rollback has its own exceptions.** The old guard was tested with the *old* list. Go back to the whole bundle, not to one part.

## How to use this in an interview

Good sentences to have ready:

1. "I treat a guard as a release bundle: model, thresholds, policy and exceptions, with one version."
2. "Guard drift has two sources: the world changes, or a part that I don't control changes. I watch for both."
3. "Exceptions expire. An exception sends a message to a more careful check. It never skips all checks."
4. "I use shadow mode for missed harm and a canary for false blocks, because of the numbers of cases."
5. "Every metric on my dashboard shows its age."

| Red flag | Strong answer |
|---|---|
| "We didn't change anything, so it can't be us" | "Which parts can change without us? Let me list them" |
| "The guard was tested before launch" | "And last night?" |
| "Support can add phrases when users complain" | "Support helps the user at once. A phrase needs an owner, a width check and an end date" |
| "We did a red-team test last year" | "We run 120 tries each week, and every success becomes a nightly test" |

**Bar-raiser follow-up:** *"Your supplier will retire the pinned guard model in 30 days, and the new one fails your exam. What do you do?"*

**Answer:** "First I find out *how* it fails. If harmful messages are still ranked above honest ones, only the scale has moved. Then new thresholds or a small retrained layer can be enough, and that takes days. If the ranking itself is worse for one group, I need new examples from that group, or another supplier. In parallel I widen the grey zone, so that more messages go to the careful guard and to people. I accept the higher cost for some weeks and tell finance. I also ask the supplier for more time. And afterwards I'd put 'days until retirement' on the dashboard, so that 30 days is never the first time we hear about it."

## Mini-challenges

> **Mini-challenge:** A guard has 90% recall. An exception list matches 30% of harmful messages, spread evenly. The list has the last word. What is the real recall?

<details><summary>Answer</summary>

Only the 70% without a match are really judged. 90% × 70% = 63%. The guard team would still report 90% if they tested without the list. Always test the whole chain.

</details>

> **Mini-challenge:** Your false block rate is flat, but the number of new exceptions a day has tripled. Is that good or bad news?

<details><summary>Answer</summary>

Bad news, probably. The guard makes more mistakes, and people hide them one by one. The flat line is made by hand. Look for a change on the day when the growth began, and measure the false block rate without the list.

</details>

> **Mini-challenge:** Somebody wants the exception "report" on a health line, because questions about medical reports are blocked. Use the rules of this chapter. What do you answer?

<details><summary>Answer</summary>

Probably "too wide". Test it: which share of all messages contains "report"? If it's above 0.5%, refuse it. Offer a more exact phrase, such as "understand my blood report", for one guard and one group, for 30 days, with the effect "ask the careful guard". Then add ten such honest questions to the next training set. That's the real repair.

</details>

## Check your understanding

1. Nothing was released for 58 days. What changed?

<details><summary>Answer</summary>

Two things: the supplier updated the base model behind the alias `latest` on 4 September, and people in the office added 928 lines to the exception list.

</details>

2. Why did the light for honest blocks stay green after the update?

<details><summary>Answer</summary>

The exception list turned most of the new wrong blocks into "allow". Without the list it was 3.4%, with the list 0.8%. The list hid the alarm.

</details>

3. What does a two-by-two test show that a single test can't?

<details><summary>Answer</summary>

It separates two causes. By changing one thing at a time, you see the effect of the update alone, of the list alone and of both together.

</details>

4. Why was PSI only 0.11, although the guard had become much worse?

<details><summary>Answer</summary>

PSI looked at all traffic, and harmful messages are only 0.5% of it. A big change in a tiny group hardly moves the total shape. Known harmful messages, sent every hour, show it clearly.

</details>

5. Why does a new exception now mean "ask the careful guard" and not "allow"?

<details><summary>Answer</summary>

A harmful message can contain a listed phrase too. With the new effect, the phrase prevents a quick wrong block, but a careful check still happens.

</details>

6. What is the difference between shadow mode and a canary?

<details><summary>Answer</summary>

In shadow mode the new guard decides on real messages, but nobody feels its decisions. In a canary, a small share of real users does. Shadow is safe for everybody. A canary shows real effects, such as appeals and calls.

</details>

7. Why can't a 5% canary prove that harm is still caught?

<details><summary>Answer</summary>

Only about 33 harmful messages a day pass through it. A few missed ones could be chance. For harm you need the exam, the red team and the shadow.

</details>

8. What does a grey light tell you to do?

<details><summary>Answer</summary>

Measure again. Grey means that the number is too old to believe. It says nothing about good or bad.

</details>

## Key takeaways

- A guard is never finished. It has parts that change, even when you don't touch it.
- Pin every version, and choose the day when you change it.
- Exceptions are loans: owner, reason, narrow width, one guard, end date.
- Two faults can hide each other. Change one thing at a time to see them.
- Test the whole chain, with the exceptions on, every night.
- Shadow and exam for missed harm, canary for false blocks, red team for new tricks.
- A number without a date isn't information. Let old lights turn grey.

## What next?

The line is safe, and there are people who keep it safe. But the river fair needs a system for the hours when no person is free. Go to [Chapter 16 · The healer that hid the wound](#aic-c16).

Read more on this site:

- [Gates in the release pipeline](#llmops-cicd-gates) for pinning, shadow, canary and rollback in depth.
- [Telemetry](#llmops-telemetry) for PSI and drift with code.
- [Guardrails and red teaming](#llmops-guardrails) for attack success rates and their confidence limits.
- [Governance](#llmops-governance) for proof that a guard was tested, and by whom.

Two questions for your team:

1. Which number on our wall is the oldest, and who would notice if it were wrong?
2. Which part of our AI system can change tonight without our permission?

All chapters are on the [series map](#aic-story).

## Sources

- How is ChatGPT's behaviour changing over time? Two versions of the same service compared: https://arxiv.org/abs/2307.09009
- Microsoft Learn, AI Red Teaming Agent and attack success rate: https://learn.microsoft.com/en-us/azure/foundry/concepts/ai-red-teaming-agent
- Microsoft Learn, blocklists for text moderation: https://learn.microsoft.com/en-us/azure/ai-services/content-safety/how-to/use-blocklist
- Microsoft Learn, guardrails in Foundry: https://learn.microsoft.com/azure/foundry/guardrails/guardrails-overview
- NIST AI Risk Management Framework: https://www.nist.gov/itl/ai-risk-management-framework
- Google SRE book, learning from failures without blame: https://sre.google/sre-book/postmortem-culture/
