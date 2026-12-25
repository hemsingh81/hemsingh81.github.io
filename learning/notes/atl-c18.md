---
title: Chhatravritti · Ch 18 · Moving the temple stone by stone
track: The Architecture Atlas
date: 2026-12-23
summary: The new scholarship portal is 90% finished, and has been for a long time. The golden scissors for the opening are polished every month. Then the ribbon is really cut, and by lunch everybody wants the old portal back.
guess: A
decide: A
---

This chapter isn't about a shape. It's about the road from one shape to another, while people are using the building. You'll learn how to replace an old system in small parts, how to prove that each part is right, and when a full rewrite is still the better choice.

## Learning objectives

After reading this page, you'll be able to:

- Replace an old system part by part with a strangler fig, and choose a good first part.
- Compare old and new answers with a parallel run before anybody depends on the new one.
- Change a database that's in use with expand and contract.
- Use Conway's law to shape teams and parts together, and merge services that never needed to be apart.
- Decide between repairing, moving, rewriting, buying and leaving alone.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

A state scholarship portal from 2009 is being rewritten. It's 19 months late and "90% finished", and no student has ever used it.

On the big day, 2,140 of 18,600 students get a wrong "not eligible". After three and a half hours, the old portal is back.

**The plan had one big day.** So nothing could be used or learned before it. Meanwhile, the old rules changed 46 times, and 17 changes never arrived in the new portal.

The better way moves one part at a time. A front door sends each request to the old or the new side. New rules first run beside the old ones, and the answers are compared. Each part goes live for a few people, then for all. Then the old part is deleted.

The first part is live after 6 weeks. After 14 months, 98% of all visits go to the new side.

This card sums up the shape. It's a way of changing a system, not a system.

| Card | Change in small moves |
|---|---|
| What it is | Replace a running system part by part, with proof and a way back for each part |
| Best for | Systems that people need every day, with rules that nobody has fully written down |
| Avoid it when | The system is small, or it can't be split, or it has a natural stop |
| Time it takes | First part in weeks, the whole move in months or years |
| Who takes part | The people who know the old system, the builders, operations, and somebody who may say no |
| Hard part | Finishing. The last tenth of the old system likes to stay for ever |

> **Related tracks:** [Strangler fig and its helpers, in depth](#dp-strangler-acl) · [Taking a monolith apart](#services-breaking-monolith) · [Safe database changes](#db-schema-migrations) · [Build or buy](#ea-build-buy)

## Words you need

These words describe the small, safe moves.

| Word | Simple meaning |
|---|---|
| Big switch | Everything changes on one day. Also called big bang |
| Strangler fig | A new system grows around the old one and takes over part by part. Named after a tree |
| Front door, or facade | The place that sends each request to the old or the new side |
| Slice | One part that's small, and useful to somebody |
| Branch by abstraction | An interface inside the code, with the old and new way behind it |
| Parallel run | Old and new both do the work. Only one answer counts, and you compare them |
| Expand and contract | Add the new form, move everybody, then remove the old form |
| Backfill | Fill the new columns with the old data, in small batches |
| Cut-over | The moment when the new side starts to count |
| Conway's law | Systems get the shape of the organisation that builds them |
| Technical debt | Extra work later, because of a quicker way today |
| Fitness function | An automatic check that guards one quality of the architecture |

## 1 · The client at the door

We begin with an invitation, printed on thick paper with a gold edge.

**Monday, 28 June, 10:05. Naksha House, Bhopal.**

Robert comes up the stairs slowly, because he's carrying a velvet box. He's the secretary of a state department that pays scholarships. The portal is called Chhatravritti, which simply means *scholarship*.

"You're all invited," he says. "Next Monday, we open the new portal. There'll be a ribbon."

He opens the box. Inside lie golden scissors.

"They're beautiful," says Rohan, the junior architect. "Are they new?"

"We bought them for the opening." The secretary gives a small cough. "That was 19 months ago. A colleague has polished them on the first of each month."

Suresh, who runs operations here, bends over the box. "Have they ever cut anything?"

"They're for the opening," says Robert, a little surprised.

Sunita, the founder, puts down her carpenter's pencil. "And why have you come to us, if it opens on Monday?"

He closes the box. For a moment he looks less like a department, and more like a man who sleeps badly.

"I need a paper that says we're ready," he says. "The new team says it's 90% finished. They said so last July, too."

These are the numbers that he has brought.

| Fact | Value |
|---|---|
| Old portal | From 2009: one application, one database, 480,000 lines of code |
| Applications a year | 740,000, and 512,000 students get a scholarship |
| People who look after the old portal | 2 |
| New portal | 11 services, built by 4 teams with 34 people |
| Planned time | 14 months |
| Time so far | **33 months** |
| Functions planned at the start | 94. Today the list has 120 |
| Functions finished | 108 of 120 = 90% |
| Rule changes in the old portal since the start | **46** |
| Students who have used the new portal | **0** |

Manoj, who looks after speed and cost, reads the last line twice.

"Zero? Not even a test school?"

"It isn't finished," says Robert. "How can one use something that isn't finished?"

Shweta, who looks after quality, asks her usual question. "How will we know on Monday that it's right?" Then she writes four scenarios with him.

| When... | The system must... | Measured by... |
|---|---|---|
| a function moves to the new portal | give the same answer as before, or a better one with a reason | last year's cases: 99.9% equal, and each difference explained |
| the new part gives trouble | let us go back | under 10 minutes, no application lost |
| the state changes a rule | follow it, in one place | live within 5 working days |
| six months pass | have given students or officers something new | at least one part in real use |

"The last one is strange," says the secretary. "First you build, then you open."

"Could we open one small thing first?" asks Nisha, the data architect.

"The ribbon is 50 metres long," says Robert.

**Your guess.** The portal has been "90% finished" for a year, and Monday will go badly. What's the real cause?

- **A.** The plan has one big day, so nobody can use or check anything real before it.
- **B.** The old code is a jungle, so nobody can find or copy the rules inside it.
- **C.** The new team is too small, so the old portal always runs ahead of it.

## 2 · The shape, drawn slowly

There's a kind of fig tree that begins its life high on another tree. It sends its roots down around the old trunk. Years later, the fig can stand alone, and the old tree may be gone. At no moment was there a hole in the forest.

Martin Fowler gave this name to a way of replacing software. He writes that simple full replacements usually go wrong. A serious system takes a long time to replace, users can't wait for new features, and nobody knows exactly what the old one does.

This is the **strangler fig** in one drawing.

```mermaid
flowchart TD
  user["Student or officer"]
  door["Front door<br/>one address, one login"]
  new1["New: status page"]
  new2["New: documents"]
  old["Old portal<br/>everything else"]
  ndb[("New data")]
  odb[("Old data")]
  user --> door
  door -- "status" --> new1
  door -- "documents" --> new2
  door -- "all other pages" --> old
  new1 --> ndb
  new2 --> ndb
  old --> odb
  odb -- "copy, every minute" --> ndb
  ndb -- "new documents, copied back" --> odb
```

- The user sees one address. She doesn't know which side answers.
- The front door holds the plan. Moving a part means changing one line there, and going back is the same line, if the part only reads.
- A part that writes needs more. Copy its new data back to the old side, or going back will lose work.
- The copy between the two databases is the difficult part. For each piece of data, only one side may write.

### One request, step by step

A front door is enough for pages. For *rules*, you need proof before you switch. So the new code first works in the shadow. This is one renewal.

```mermaid
sequenceDiagram
  autonumber
  participant S as Student
  participant D as Front door
  participant O as Old rules
  participant N as New rules
  participant L as Difference log
  S->>D: Please renew my scholarship
  D->>O: Decide case 5512
  O-->>D: Eligible, 24,000 a year
  D-->>S: Eligible, 24,000 a year
  D->>N: Decide case 5512, in the shadow
  N-->>D: Not eligible
  D->>L: Case 5512 differs, gap year
  Note over N,L: The student never sees the second answer
```

- The student gets the old answer, and she doesn't wait for the new one.
- Each line in the log is a lesson. Here, the new side doesn't know a rule about gap years.

One part goes through these states. Notice the arrows that go back.

```mermaid
stateDiagram-v2
  [*] --> OldOnly
  OldOnly --> Shadow: new code runs, answers are compared
  Shadow --> OldOnly: too many differences
  Shadow --> SmallShare: differences explained
  SmallShare --> Shadow: trouble, one switch back
  SmallShare --> AllNew: 5, 25, then 100 percent
  AllNew --> SmallShare: trouble, one switch back
  AllNew --> OldDeleted: quiet for one full period
  OldDeleted --> [*]
```

### Its rules

These rules make it a safe move, and not just two systems.

1. **Each slice is useful alone.** A student or an officer notices it. "The database layer" isn't a slice.
2. **Each slice has a way back,** and somebody has tried it.
3. **Each piece of data has one writer at a time.** The other side only reads a copy.
4. **Compare before you trust.** Real cases, both answers, each difference with a name.
5. **A part is finished when the old one is deleted.** Not when the new one works.

### Its family

These moves belong together. Each fits a different place.

- **Strangler fig**: at the edge, where requests come in. You need a place to stand in between.
- **Branch by abstraction**: inside the code, where no request passes, such as the part that writes the bank file.
- **Parallel run**: for rules and sums, where a wrong answer looks like a right one.
- **Expand and contract**: for tables, messages and interfaces that others use.
- **Big switch with rehearsals**: for things that can't be split. It's honest, if you practise it.
- **Moving back together**: the same small steps in the other direction, when services were cut too small.

The code is in [the strangler chapter](#dp-strangler-acl). Here we look at the order and the people.

## 3 · The day it went wrong

Naksha House didn't write the paper. Sunita wrote a letter with one question: "What happens if it goes wrong at eleven?" The invitations were already sent.

### Why it looked right

Three years ago, a full rewrite was a sensible idea.

- The company that had built the old portal no longer existed.
- One contract with one price and one date is easy to approve. A plan with 20 small dates looks like a plan without an end.
- Nobody wanted to pay for two portals at the same time.
- And a new building feels cleaner than repairs.

So the department ordered one new portal, to be opened on one day.

### What happened

On Saturday evening, the old portal closed. All data of 3.1 million students since 2009 had to move.

| Time | What happened |
|---|---|
| Sat 3 July, 18:00 | The old portal closes. The copy starts |
| Sun 4 July, 23:00 | The copy is ready, nine hours late. 41,300 records didn't fit |
| Mon 5 July, 11:05 | The ribbon. The golden scissors don't cut. They've been polished for 19 months, and they're as sharp as a spoon. Suresh gives the minister his pliers |
| 11:10 | The portal opens. People clap |
| 11:52 | A nursing student phones. She's in her second year, and the portal says *Not eligible* |
| 12:30 | The help desk has 340 calls |
| 14:10 | 18,600 renewals checked by the new portal, **2,140** wrong |
| 14:40 | The old portal is open again |
| Thu 8 July | All 2,140 answers are corrected. No student has lost money |

2,140 of 18,600 is 11.5%. The nursing student had gone to a village internet shop, 9 km by bicycle, to press one button. She'd read *Not eligible* and pressed it three more times.

### The war room

They sat behind the stage, between flowers and cables.

```plaintext
#new-portal-day                                          Monday

helpdesk       12:31  340 calls. they all say "but last year I was eligible"
new-team       12:33  the service is healthy. all 11 are green
shweta         12:34  healthy, and wrong. which students?
helpdesk       12:36  many are nurses. some have a gap year
new-team       12:38  what's the rule for a gap year?
old-team       12:39  since last year, one gap year is allowed. we changed it in June
new-team       12:39  we have it on the list. for after the opening
nisha          12:41  what else is on that list?
new-team       12:44  17 rules
robert         12:45  the minister is asking if he can go for lunch
suresh         12:47  can we go back?
new-team       12:49  we never tried. the plan has no page for that
old-team       12:50  the old one is still warm. I didn't switch it off. sorry
suresh         12:50  don't be sorry. sit down, have my tea
robert         13:55  I have to say something at 14:10. what do I say?
```

### You decide

It's 14:10. The ribbon lies on the floor in two pieces. What does the secretary say?

- **A.** Go back to the old portal today. Then move one small part, and compare both answers first.
- **B.** Stay on the new portal, and repair the 17 rules live, now that the ribbon is cut.
- **C.** Go back, add ten people and four months, and prepare a second, better opening day.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. The students get right answers after 30 minutes. It's embarrassing for one evening. And from now on, each mistake can only be as big as one small part.

**B.** It sounds brave. But one rule change needs four teams and 23 days on average in the new portal. In the meantime, new applications arrive only there, so the way back closes a little more each hour. And 17 is only the number of rules that they know about.

**C.** It feels responsible, and most big projects do exactly this. But it's the same plan again. In four months, the state will change five or six more rules. New people need weeks to learn the work. And on the second big day, you'll again see real students for the first time.

</details>

## 4 · Finding the cause

The next morning, the flowers are still fresh. The team sits with both groups in one room. It turns out that they'd never met.

### Step 1 · Compare "finished" with "used"

Manoj draws two lines from the monthly reports.

```mermaid
xychart-beta
  title "Functions finished, and functions used by a student"
  x-axis "Month" ["6", "12", "18", "24", "30", "33"]
  y-axis "Functions" 0 --> 120
  line [24, 52, 87, 99, 105, 108]
  line [0, 0, 0, 0, 0, 0]
```

- The upper line is what the reports showed. It climbs each month, so nobody worried.
- Last July it was 93 of 103, also 90%. The list grew as fast as the work.
- The lower line is what students could use. In 33 months, it never moved.

"Finished" meant that a developer had finished it. For a student, 0 of 120 were finished.

### Step 2 · Follow one rule

Nisha takes the gap-year rule. In the old portal, she finds it in one stored procedure, changed by one person.

```sql
-- old portal, procedure decide_renewal, changed on 11 June last year
IF gap_years <= (CASE WHEN course_type IN ('nursing', 'apprentice')
                      THEN 1 ELSE 0 END)
```

Then she looks for it on the new side. There's an email from the same week, a ticket, and a label: *after go-live*. She does this for all 46 changes. 29 arrived in the new portal, and **17 didn't**.

This is where the 2,140 wrong answers come from.

| Cause | Wrong answers |
|---|---|
| Gap year for nurses and apprentices | 1,312 |
| Higher income limit since April | 466 |
| Bank data that didn't fit | 207 |
| All other missing rules | 155 |
| **Total** | **2,140** |

### Step 3 · Open the 41,300 strange records

The new database has clean fields: account number, bank code. The old one has a single text field called `bank_details`.

```plaintext
bank_details                          how many
50100234417/SBIN0004411               3,058,700   fits
50100234417 SBIN0004411 (new one)        28,150   nearly
as last year                             11,240   a promise
same as brother                           1,910   which brother?
```

For many years, people had been polite to this field, and it had accepted everything. The new team had tested with 500 tidy examples that they'd made themselves.

### Step 4 · Draw who talks to whom

Sunita draws the teams on the left and the new system on the right.

| Teams | What they built |
|---|---|
| Screen team | 3 services for pages |
| Logic team | 5 services for rules |
| Database team | 2 services for data |
| Test team | 1 service for test data |

The system looks exactly like the list of teams. **Conway's law** describes this: a system gets the communication structure of the organisation that builds it. Melvin Conway wrote it in 1968.

So one small rule passes through screen, logic, database and test. It needs four teams and 23 days. In the old portal, two people do it in 3 days. No wonder that every urgent rule went into the old one.

### Red herring: "The old code is a jungle"

Everyone has said this for years, also the old team. It explains the delay very well. If nobody can understand the old rules, nobody can copy them.

Nisha makes a test. She has never seen this code. She picks five rules by chance and looks for them, with a clock. All five are found in one afternoon. The slowest takes 70 minutes.

The code isn't pretty. There are 640 stored procedures, and one is called `final_new_2`. But the old team changed it 46 times in 33 months, and each rule was live on time. **Ruled out.** It's ugly and well known. The new code is tidy, and no student had ever tested it.

And it wasn't the number of people. There were 34 on the new side, and 2 on the old one.

### The root cause

**The plan had one big day, so nothing was useful and nothing could be learned before it.**

Everything else follows from this:

1. **No real test.** Without real students, 17 missing rules and 41,300 strange records stayed invisible until the last weekend.
2. **Two moving targets.** The old portal had to change with the law. So the new one was copying a picture that kept moving.
3. **A false measure.** "90% finished" counted work. It didn't count use.
4. **No way back.** When there's only one day, going back means failure. So nobody wrote that page.
5. **Teams by layer.** They fitted one big delivery. They didn't fit small, complete parts.

Nobody was lazy or careless. The date was the design mistake.

## 5 · The better shape

"In my mother's village, they once had to move a small temple, because of a new road," says Robert. It's the first thing he has said for an hour. "They wrote a number on each stone with chalk. And each evening the lamp was lit. Sometimes here, sometimes there. But each evening."

Sunita gives him the pencil. "Then let's number the stones."

### Phase A · Stop the pain

This happens between Monday afternoon and Friday.

| Action | Side effect |
|---|---|
| The old portal is open again, and the front address points to it | 612 new applications from Monday sit in the new portal. Eleven people type them in again |
| The 2,140 students get a message and a call. All deadlines move by ten days | The payment calendar moves too, and three banks must agree |
| A new rule goes to one place only: the old portal, until its part has moved | The new team has nothing to finish for two weeks, and that's hard for them |
| No second date for a big day | The contract must be changed. The secretary needs four signatures, and one honest letter |

> [!IMPORTANT]
> Try the way back before you need it. If going back has never been tested, you don't have it. You only hope to have it.

### Phase B · Change the shape

The move takes 14 months. The first part is live after six weeks.

**1. Choose the first stone.**

A good first slice is small and useful, and it can't do much harm. Manoj counts page visits. The answer surprises everybody.

| Slice | Share of visits | Risk if wrong | Order |
|---|---|---|---|
| "Where's my application?" | **71%** | Low, it only reads | 1st, live after 6 weeks |
| Upload documents | 9% | Medium | 2nd, month 4 |
| Eligibility rules, and the officers' screens | 3% | High | 3rd, month 9, after a long parallel run |
| Payment file for the bank | 0%, it's a night job | Very high | 4th, month 11 |
| Apply and renew | 15% | High, busy season | 5th, month 14 |
| Reports from 2009 to 2015 | 2% | Low, few readers | Stays old for now |

71% of all visits asked one question that only needs reading. For 33 months, it had waited behind the other 119 functions.

**2. Put a front door in front.**

It's a few lines of routing. Before anything moves, all traffic runs through it to the old side for a week.

```nginx
upstream old_portal { server old.internal:8080; }
upstream new_portal { server new.internal:8080; }

server {
  listen 443 ssl;
  server_name scholarship.example;
  # ssl_certificate lines left out here
  proxy_set_header Host $host;        # both sides see the real address

  location /status/ {
    proxy_pass http://new_portal;     # slice 1. Way back: change this name
  }
  location / {
    proxy_pass http://old_portal;     # everything that hasn't moved
  }
}
```

- The login needs care. Both sides must accept the same signed-in student, or she'll log in twice.
- The door is now a part that can fail. Run two copies of it.

**3. Let the new rules work in the shadow.**

This function always gives the old answer. The new one is only compared. GitHub published a small library for this, called Scientist. It used it for critical code of its own.

```python
import random

def decide(case, old_rules, new_rules, log, share=1.0):
    answer = old_rules(case)                 # the student always gets this one
    if random.random() < share:
        try:
            second = new_rules(case)
            if second != answer:
                log({"case": case["id"], "old": answer, "new": second})
        except Exception as error:           # a fault in the shadow hurts nobody
            log({"case": case["id"], "old": answer, "new": repr(error)})
    return answer

old = lambda c: "yes" if c["gap"] <= (1 if c["course"] == "nursing" else 0) else "no"
new = lambda c: "yes" if c["gap"] == 0 else "no"
print(decide({"id": 5512, "gap": 1, "course": "nursing"}, old, new, print))
# {'case': 5512, 'old': 'yes', 'new': 'no'}
# yes
```

- In production, run the second call in the background, so that the student doesn't wait.
- The shadow must not write or send anything. A second email isn't a comparison.

They run last year's 52,000 renewals through both sides. In the first round, 96.1% are equal. That sounds good, until you count the rest: 2,028 students.

| Reason for the difference | Cases |
|---|---|
| Rules that the new side didn't know | 1,690 |
| Faults in the new code | 214 |
| **Faults in the old code** | **124** |
| Total | 2,028 |

The last line makes the room silent. Last year, 124 students had been refused by mistake, and nobody had known. They get a letter, and their money. After five rounds, 6 cases still differ, and each has a name and a reason.

**4. Inside the code, use an interface.**

No request passes the front door when the bank file is made at night. So here the switch lives in the code. This is **branch by abstraction**.

```csharp
public interface IPaymentFile
{
    Task<PaymentFile> CreateAsync(PayRun run, CancellationToken ct);
}

public sealed class SwitchingPaymentFile(
    OldPaymentFile oldWay, NewPaymentFile newWay, ISwitches switches) : IPaymentFile
{
    public Task<PaymentFile> CreateAsync(PayRun run, CancellationToken ct) =>
        switches.IsOn("payment-file-new", run.District)
            ? newWay.CreateAsync(run, ct)
            : oldWay.CreateAsync(run, ct);
}
```

One district goes first, for one month. When all 33 districts use the new way, the old class, the switch and this wrapper are deleted.

**5. Change the data in small steps.**

**Expand and contract** means: add the new form, let both live for a while, then remove the old one. No running program loses its column.

```sql
-- 1. Expand: old programs don't notice
ALTER TABLE student ADD COLUMN account_no text, ADD COLUMN ifsc text;

-- 2. From now on, the program writes both forms.
-- 3. Backfill in batches of 5,000, only rows that really fit
UPDATE student
SET account_no = split_part(bank_details, '/', 1),
    ifsc       = split_part(bank_details, '/', 2)
WHERE id BETWEEN 1 AND 5000
  AND account_no IS NULL
  AND bank_details ~ '^[0-9]{9,18}/[A-Z]{4}0[A-Z0-9]{6}$';

-- 4. Check: who is left?
SELECT count(*) FROM student
WHERE account_no IS NULL AND bank_details IS NOT NULL;

-- 5. Contract: only when step 4 gives 0, and nobody reads or writes the old column
ALTER TABLE student DROP COLUMN bank_details;
```

- Step 4 finds the 41,300. Now there are months to phone people, not one Sunday night.
- "Same as brother" turned out to be 1,910 real families, and 1,910 real brothers.
- Locks and long tables need more care. See [safe schema changes](#db-schema-migrations).

**6. Give each part one team, and put services together again.**

The four teams by layer become three teams by journey: **Apply**, **Decide** and **Pay**. Each has people for screens, rules, data and tests. Each also gets one person who knows the old portal. This is Conway's law, used on purpose.

The 11 services don't fit these teams, so they become 3. That works with the same small steps: bring two services into one program, keep their old addresses, move the callers, delete the old addresses. A rule change now needs one team.

**7. Write down when each old part dies.**

Each slice has two dates: "all users on the new side" and "old code deleted". Between them lies one full period, for example a month with a payment run. The second date is on the wall, in red.

> **Wait, why this?** Robert asks: *"Two portals for 14 months, and code that we'll throw away. Isn't that more expensive than one good jump?"*
>
> **Reasons and costs** (Sunita, with the calculator of Manoj):
> - **Yes, it costs more each month.** Running both sides costs about 1.6 times the old bill. The front door and the copy job are thrown away later.
> - **But you learn for that money.** The jump cost 33 months and found its first missing rule at lunchtime.
> - **You can stop at any time.** If the budget ends in month 5, students still have a better status page. A half-finished jump is worth nothing.
> - *When the other option is better:* the system is small enough to replace in a few weeks, or it can't be split, or it has a natural stop, such as a summer without users. Then jump, but rehearse the jump and the way back.

### The design after

This is the portal in month 14.

```mermaid
flowchart TD
  user["Students and officers"]
  door["Front door<br/>two copies"]
  apply["Apply<br/>forms, documents, status"]
  decide["Decide<br/>all rules in one place"]
  pay["Pay<br/>bank file"]
  db[("New database<br/>one part for each team")]
  old["Old portal<br/>reports 2009 to 2015, read only"]
  bank["Banks"]
  user --> door
  door -- "98 percent" --> apply
  door -- "2 percent" --> old
  apply -- "asks for a decision" --> decide
  decide -- "approved cases" --> pay
  pay -- "file, every night" --> bank
  apply --> db
  decide --> db
  pay --> db
```

- There are three parts for three teams. Each team writes only its own tables.
- The old portal is still there, small and honest. It's read only, and its end date is known.

### Did it work?

These numbers compare the two ways after 14 months.

| Measure | One big day | Stone by stone |
|---|---|---|
| Time until a student could use something | Never, in 33 months | **6 weeks** |
| Wrong answers on the worst day | 2,140 | 3, seen by 5% of users for 20 minutes |
| Time to go back | 3.5 hours, never tried before | 4 minutes, tried for each slice |
| Page visits on the new side | 0% | 98% |
| Time for one rule change | 23 days | 4 days |
| People | 36 | 24 |

**What got worse.** For five months, officers had to work with two screens that looked different. For more than a year, the running cost was 1.6 times the old bill. Once, the front door had a wrong line, and both portals were away for 9 minutes.

## 6 · Same shape, five other places

Small moves with proof work in many places. In one of these five, they're the wrong idea.

### Scenario 1 · Insurance: the night run that nobody dares to touch

An insurance company works out 1.8 million bills each night, on a mainframe program from 1991. The last person who wrote it has retired. A new program is ready, and nobody wants to press the button.

There's no web page here, so a front door doesn't help. The right move is a long **parallel run**. Both programs get the same input for 60 nights. Only the old bills are sent. A third small program compares all 1.8 million pairs, to the last cent.

What you change: group the differences by kind, not by bill. 40,000 differences may be one rounding rule. Fix the biggest group first.

What to watch: the calendar. A leap year, the year's end and a tax change don't happen in 60 normal nights. So also run old dates again: last December, and the last 29 February.

### Scenario 2 · Media: ninety thousand old articles

A newspaper has 90,000 articles in an old publishing system. The editors want the new one before the elections. A full move would take a year.

The **strangler fig** fits very well, because each article has its own address. The front door can decide page by page. Sport moves first, with 6 editors who like new things. Then culture, then politics. New articles are written in the new system from the first day. Old ones stay where they are.

What you change: the direction of the data. Old articles don't need two-way copying. They need one import, and a list of pages that look wrong.

What to watch: search engines and old links. If 90,000 addresses change, readers land on empty pages. Keep the addresses, or forward each one. And if 70,000 articles get three visits a year, a read-only copy may be the best home for them.

### Scenario 3 · Factory: the machine that stops once a year

A bottling line runs day and night on a control system from 2004. It fills 36,000 bottles an hour. A new control system is ready. A young engineer has read about strangler figs, and wants to move one valve at a time.

**Here the shape looks right, and it's wrong.** One controller drives all valves, the belt and the safety stop, within milliseconds. Two brains for one belt means that nobody is sure who stops it. A half-moved line isn't a smaller risk. It's a new and dangerous machine.

The better choice is a **big switch with rehearsals**. The factory stops for ten days each summer anyway. Before that, build the new control on a test bench, and feed it with recorded signals from the real line. Practise the switch three times, with a clock. Practise the way back too, and write down the hour at which you must decide.

The spirit is the same: learn before the day. But here you learn in a rehearsal, not in small slices.

### Scenario 4 · Travel: an interface with three hundred partners

A hotel booking company offers an interface for partners. 300 travel sites call it. One field, `price`, must become two: `net` and `tax`. If the company simply changes it, 300 sites break on the same morning.

This is **expand and contract** on a contract with strangers. First, the answer gets both new fields, and `price` stays. Then partners move, each at its own speed. When nobody reads the old field, it goes.

What you change: you can't see inside your partners' code. So measure. The company adds a version to each partner's key and counts who still uses the old answer. After three months, 262 have moved. After six, 294.

What to watch: the last six. They never read emails. Give a clear date a year ahead. Before it, switch the old field off for ten minutes on a quiet morning, and tell people that you'll do it. Phones will ring, from exactly the right people.

### Scenario 5 · Start-up: seven services for nine people

A start-up lets people cut short videos in the browser. Nine people look after seven services: upload, cut, sound, text, export, users and bills. Nearly each new feature touches four of them. Two evenings a week go into keeping them running.

Here the move goes the other way: **back together**. Upload, cut, sound, text and users change together, so they become one program with clear modules inside. Export stays alone, because it needs strong machines for a short time. Bills stay alone, because they change twice a year.

What you change: it's still a strangler fig, only the new home is the larger one. Move one service at a time. Keep its old address until the callers have moved. Join the databases last, with expand and contract.

What to watch: pride. Merging can look like failure. It's not. The company tried a shape, measured it, and now knows more. [Chapter 7](#atl-c07) has the full story of such a move.

## 7 · A new page in the Atlas

Fourteen months later, on a Monday, Robert comes up the stairs quickly. He's holding a much smaller box.

"Slice five is live," he says. "Everybody can apply on the new side. On Friday, we opened it for all 33 districts. And do you know what happened?"

"What?" asks Rohan.

"Nothing!" The secretary smiles. "I sat in my office with a sandwich. Nobody phoned. It was the best opening of my life."

He opens the box. There are no golden scissors in it. There's an ordinary pair from a kitchen, and what's left of a very long red ribbon.

"After the first day, we didn't know what to do with it," he explains. "Then we cut a small piece for each slice. The first piece went to the nursing student. She was the first person to use the new status page. She's in her third year now."

Sunita has opened the Atlas. It's thick now. "What do we write?"

"How long such a move takes, perhaps," says Rohan, and looks at the secretary. "How long would you say?"

"Oh, it depends," says Robert.

It's very quiet. Nisha moves the jar a little. There's hardly any room left in it.

"On the last old part that you're ready to delete," he goes on calmly. "If nobody decides it, it takes for ever. If there's a date on the wall, you can count." He puts in a rupee anyway. "For the first half of the sentence," he says. "And I'll need a receipt. In three copies."

They write the page:

> *Don't plan one big day. Plan the first small one. Move the part that many people need and that can't hurt them. Compare before you trust. Try the way back. And delete the old stone, or you'll carry two temples.*
>
> *Costs: two systems for a while, some code that you throw away, and no big party.*

He ties a piece of ribbon into the book as a bookmark. Suresh cuts it with his pliers, like the first time.

When the secretary has gone, Sunita turns the calendar to next Monday. Six names stand there, between ten and one o'clock.

"Six clients in one morning?" says Rohan. "Which ones do I prepare?"

She takes the flat carpenter's pencil from behind her ear. She looks at it for a moment. Then she gives it to him.

"All of them," she says.

**→ Next: [Chapter 19 · The morning of six clients](#atl-c19)**

## When to choose it, and when not

Moving in parts is one of five answers. This table helps you find the right one.

| Sign | Points to moving part by part | Points to something else (which) |
|---|---|---|
| People need the system every day, and its rules change | Yes | |
| Requests come through one place that you can control | Yes, start with a front door | |
| Nobody can list all the rules | Yes, with a long parallel run | |
| It's ugly, but it changes easily and works | | Leave it. Repair where you work anyway |
| It's small: a few weeks of work | | A rewrite with one switch |
| It can't be split, and it has a natural stop | | A big switch with rehearsals |
| It does the same job as in every other company, such as payroll | | Buy a product. See [build or buy](#ea-build-buy) |
| Nearly nobody uses it | | Switch it off, and keep a readable copy of the data |

### Is it debt, or is it only old?

**Technical debt** means that a quick way today costs extra work later. Not everything old is debt. Ask, "What does it cost us each month?" If nobody can answer, it may only be ugly.

Martin Fowler sorts debt by two questions. Was it taken on purpose? And was it careful or careless? A careful choice, such as "we ship before the exam and tidy up in March", is a normal business tool. It needs a date and a name, like every loan.

So don't ask for "six months to clean up". Ask for the one part whose interest is highest: the part that changes often *and* hurts each time.

**The first signs that your move is in trouble:**

- Two slices are live, and no old code has been deleted.
- New features are built on the old side again, "only this once".
- The number of open differences no longer falls, and people begin to call them normal.
- The report shows percent finished, and not percent used.

The next step: stop new slices, and finish one.

## Use it in your own project

Start with the first small stone. You can find it on Monday.

1. Count visits or calls for each function of the old system. Look for one that's used a lot and only reads.
2. Ask what has changed in the old system since your project began. Compare it with the new one.
3. Look at 1,000 real old records, chosen by chance, in a protected place. Write down the ten strangest.
4. Put a front door in place that changes nothing. Let it run for a week.
5. Write the way back for the first slice on one page. Then try it, on a normal Tuesday.
6. Draw your teams beside your parts. Count how many teams one small change needs.

Here's the ADR of the department, ready to copy.

```markdown
# ADR-0031: We replace the old portal part by part

Status: accepted, 16 July. Decided by: Robert, with both teams

## Context
The rewrite with one opening day took 33 months, and 0 students could use it.
On 5 July, 2,140 of 18,600 answers were wrong, because 17 rule changes were missing.
The old portal works. Two people can change it in about 3 days.

## Decision
A front door sends each request to the old or the new side.
Rules run in the shadow until each difference is explained.
A rule lives on one side only: old until its part has moved, new after that.

## Consequences
+ Students get something useful every few months.
+ We can go back within 10 minutes, and we test that for each slice.
- We run two systems for about 14 months, at about 1.6 times the cost.
- The front door is a new part that can fail.

## When we look again
If two slices are live and no old code is deleted, we stop and finish first.
```

This check guards the move. It works like a ratchet, a wheel that turns only one way: the old side may shrink, but it must never grow. It also stops new code that reads old tables.

```python
import re

def check(routes: dict[str, str], last_count: int, new_code: dict[str, str]) -> list[str]:
    old = [path for path, side in routes.items() if side == "old"]
    found = []
    if len(old) > last_count:
        found.append(f"old side grew: {last_count} -> {len(old)} routes")
    for name, text in new_code.items():
        for table in re.findall(r"\bold_portal\.\w+", text):
            found.append(f"{name} reads {table}")
    return found

routes = {"/status": "new", "/documents": "new", "/apply": "old",
          "/reports": "old", "/quick-fix": "old"}
code = {"apply.py": "SELECT name FROM old_portal.student", "pay.py": "SELECT 1"}

for line in check(routes, last_count=2, new_code=code):
    print(line)
# old side grew: 2 -> 3 routes
# apply.py reads old_portal.student
```

Run it with each change. The allowed number is kept in a file, and people may only make it smaller. The copy job is the one exception, and it's written down.

These tools can help. Names and features change, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Front door | Application Gateway, Front Door, API Management | nginx, Envoy, YARP | A routing rule in the old application |
| Switch for a small share | App Configuration feature flags | Unleash | A table with district and yes or no |
| Compare two answers | Your own code with Application Insights | Scientist and its ports to other languages | Two files and a compare script |
| Copy data all the time | Data Factory, change feeds | Debezium | A job every minute, with a count check |

> **Why Front Door, and not Traffic Manager?** The first slice is only `/status/`, so the door must read the path. Traffic Manager works with DNS names and sees no path. It also takes about three minutes until browsers use another address. Front Door sends each request on its own, so the way back is one changed route. **I'd change when** whole systems switch under one name, and not page by page. [Duel in detail](#why-network/h-front-door-or-traffic-manager)

## In plain English

A family runs a small tea shop at the bus station, and the old kitchen must go. The son has a plan: close for one day, tear it out, put the new one in, open again at six.

His grandmother has made tea there for 40 years. "And if the new stove doesn't like our milk?" she asks.

So they do it her way. On Monday, only the sink moves. On Wednesday, the new stove stands *beside* the old one. For three days, she makes each pot twice and lets the bus drivers taste from the old one only. She tastes both. On Friday she says, "Now they're the same." Only then do the drivers get tea from the new stove.

The last job is the one that everybody forgets. The old stove stays in the corner "for a few days". In spring, there are still onions on it.

**Where this example does not fit:** two stoves don't share anything. Two systems share data, and that's the hard part. Grandmother never had to keep one pot of milk the same in two kitchens.

## How to use this in an interview

The question often sounds like this: **"We have a 15-year-old system. How would you modernise it?"** They want to hear how you think about risk, not which cloud you like.

**Things to say:**

1. "First I'd ask what hurts. Old isn't a reason. Slow change, faults or cost can be."
2. "I'd put a front door in place, and move a slice that's used a lot and does little harm."
3. "For rules, I'd run both sides and compare. The old system is the only full list of rules that we have."
4. "I'd measure how much is *used* on the new side, and how much old code is deleted."
5. "I'd look at the teams. If four teams must touch one rule, new technology won't help."

| Red flag | Strong answer |
|---|---|
| "I'd rewrite it with microservices." | "I'd choose the target shape from the needs. Maybe it's one tidy application." |
| "We freeze the old system for a year." | "The law won't wait. So each rule has exactly one home, and I plan for changes." |
| "It's 90% done." | "How many real users are on it, and since when?" |
| "We'll migrate the data at the weekend." | "We'll copy it for months, check counts and sums, and clean the strange rows early." |

**A follow-up question:** *"The parallel run shows a difference, and the old system is wrong. What do you do?"*

A strong answer: "I don't fix it silently, and I don't copy it silently. I show it to the owner of the rule, with the number of people it touches. Then there are two choices. We fix both sides and repair the old cases, or we copy the fault for now, with a date. Either way, the difference gets a name in the log. It's a business decision, and I bring the facts."

## Check your understanding

Eight questions. Three of them ask you to choose a way, and to say why.

1. **Why was "90% finished" a dangerous number?**

<details><summary>Answer</summary>

It counted work that developers had finished. No student had used any of it, so nobody knew if it was right. The better number is the share of real use on the new side.

</details>

2. **Why was the status page a good first slice?**

<details><summary>Answer</summary>

It has 71% of all visits, so many people gain something. It only reads, so a mistake can't change any data. And it tests the front door, the login and the data copy.

</details>

3. **Which way would you pick, and why? A shop's price engine has 900 rules, and nobody knows them all. It's called inside one big program.**

<details><summary>Answer</summary>

Branch by abstraction with a parallel run. There's no request at the edge to catch, so the switch goes into the code. Because the rules aren't fully known, compare old and new prices on real baskets, and explain each difference before you switch.

</details>

4. **Which way would you pick, and why? A club with 80 members has a small booking page from 2012. A student could rebuild it in two weeks.**

<details><summary>Answer</summary>

A simple rewrite with one switch, or a ready product. A front door, a data copy and two running systems would cost more than the page itself. Keep the old one for a month as the way back.

</details>

5. **What are the steps of expand and contract?**

<details><summary>Answer</summary>

Add the new form beside the old one. Write both. Fill the new one with old data, in batches. Move all readers, and check that nobody uses the old form. Then remove it. Each step can go live alone.

</details>

6. **Which way would you pick, and why? A hospital wants to replace its own pay system. The rules are the same as in every other hospital.**

<details><summary>Answer</summary>

Buy a product. Pay is needed, but it doesn't make this hospital special, and the law changes each year for everybody. Still use the methods of this chapter: run both for two or three months, and compare each payslip.

</details>

7. **What does Conway's law say, and how did the department use it?**

<details><summary>Answer</summary>

A system gets the communication structure of the organisation that builds it. Four teams by layer had made a system in which each rule needed all four. Three teams by journey made three parts that can change alone.

</details>

8. **The first parallel run was 96.1% equal. Why wasn't that enough?**

<details><summary>Answer</summary>

3.9% of 52,000 cases is 2,028 students. And the average hides groups: nearly all nurses with a gap year were wrong. What counts is that each difference is explained, not that the percent looks high.

</details>

## Key takeaways

- **One big day is a design mistake.** Before it, nothing is useful, and nothing is really tested.
- **Move a slice that many people use and that can't hurt them.** In this story, it had 71% of all visits.
- **The old system is the only full list of its rules.** Let both sides work, and compare the answers.
- **Try the way back for each part.** An untested way back is only a hope.
- **Count what's used and what's deleted.** "Percent finished" can stay at 90 for a year.
- **Teams and parts change together.** And sometimes a jump, a product or doing nothing is better.

## What next?

- **Next chapter:** [The morning of six clients](#atl-c19). Rohan has the pencil now, and nobody will tell him the answer.
- **Go deeper on this site:**
  - [Strangler fig, branch by abstraction and anti-corruption layer](#dp-strangler-acl), with code.
  - [Breaking a monolith](#services-breaking-monolith), step by step.
  - [Database changes without a stop](#db-schema-migrations), with locks and batches.
  - [Technical debt as a loan](#ea-governance/h-technical-debt-the-loan-you-took-without-reading-the-terms), with a debt register.
- **Talk about it with your team:**
  - Which of our projects has one big day in its plan?
  - Which old part did we replace, but never delete?
- **Course map:** [The Architecture Atlas](#atl-story)

## Sources

- Martin Fowler, Strangler Fig: https://martinfowler.com/bliki/StranglerFigApplication.html
- Martin Fowler, Branch by Abstraction: https://martinfowler.com/bliki/BranchByAbstraction.html
- Martin Fowler's site, Parallel Change (expand and contract): https://martinfowler.com/bliki/ParallelChange.html
- Microsoft, Strangler Fig pattern: https://learn.microsoft.com/azure/architecture/patterns/strangler-fig
- GitHub, Scientist (comparing old and new code): https://github.blog/developer-skills/application-development/scientist/
- Melvin Conway, How do committees invent? (1968): https://www.melconway.com/Home/Committees_Paper.html
- Team Topologies, key concepts for shaping teams: https://teamtopologies.com/key-concepts
- Martin Fowler, Technical debt quadrant: https://martinfowler.com/bliki/TechnicalDebtQuadrant.html
- Fitness functions for architecture (InfoQ): https://www.infoq.com/articles/fitness-functions-architecture/
- Segment, why they joined over 140 services into one: https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices/
