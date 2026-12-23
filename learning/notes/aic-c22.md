---
title: Gullak Bank · Ch 22 · The no without a reason
track: The AI Chronicles
date: 2026-12-23
summary: A tailor asks for a small loan and gets six kind letters with five different reasons for no. She repairs every one of them, and nothing changes. Who is wrong, the score, the papers or something else?
guess: A
decide: A
---

Sunaina is a tailor. She asks Gullak Bank for a small loan, and the answer is no. She has one question: "Why?" The bank answers six times, very kindly, and each answer sends her on another errand.

## Learning objectives

After reading this page, you'll be able to:

- Tell a faithful explanation from one that only sounds right, and test the difference.
- Design a decision record that can answer "why?" months later.
- Build reason codes from the decision itself, and let a language model only word them.
- Calculate the smallest change that turns a no into a yes.
- Plan human review, appeal, consent and deletion so that they work in practice, and know which rules to ask your lawyer about.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Gullak Bank uses a points score for small loans. The score decides, a clerk confirms, and Saarthi writes the letter to the customer.

Sunaina's loan was refused six times in eleven weeks. She got six letters with five different reasons. Her score was the same every time: 52 points, and she needed 60.

**What went wrong**

- The letter writer never got the real reasons. It saw the word "refused" and her application form, nothing else.
- It was asked to explain, so it wrote a reason that *sounded* right. In a sample of 200 letters, only 46 named a true main reason.
- On the way, the team found a second problem. The score used her phone recharges, which she had shared for a different purpose.

**The fix**

- From the same day, people send the recorded reasons, and look again at every refused person.
- Reason codes now come from the decision. The model may only put them into kind words, and a check compares the letter with the record.
- Each letter says what would change the answer. For Sunaina it was one box on the form: 18 months to pay back, not 12.
- Phone data is out of the score, and a person can really change a no.

| Case card | Value |
|---|---|
| Client | Gullak Bank, a small savings bank with 212 branches |
| Users | 1.9 million customers |
| Traffic | 5,200 small-loan applications in 11 weeks, about 473 a week |
| Model calls | 1 for each refusal letter, about 147 a week. The score itself isn't a language model |
| Target | Every letter names only reasons that are in the decision record |
| Monthly AI cost | About ₹500 for the letters, at ₹0.80 each (illustrative) |

> **Related tracks:** [Data lineage: the family tree of every answer](#llmops-governance/h-data-lineage-the-family-tree-of-every-answer) · [The EU AI Act, as amended](#llmops-governance/h-the-eu-ai-act-as-amended-by-the-digital-omnibus) · [Forgetting by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [The bot with the red pen](#aic-c12)

## Words you need

These are the words the team will use in this chapter.

| Word | Simple meaning |
|---|---|
| Points score | A list of facts, each worth some points. Enough points means yes |
| Pass mark | The points you need for a yes. Here: 60 of 100 |
| Plausible reason | A reason that sounds right |
| Faithful reason | A reason that really took part in the decision |
| Decision record | A saved page about one decision: inputs, version, points, reasons, time, person |
| Reason code | A short fixed name for a reason, such as `INSTALMENT_HIGH` |
| Counterfactual | "What would have to be different to get another answer?" |
| Instalment | The amount you pay back each month |
| Consent and purpose | A clear yes from a person to *one* use of their data |
| Appeal | Asking a person to look at a decision again |
| Impact assessment | A written page, before launch: who could be harmed, how, and what do we do about it? |

## Previously on Saarthi

This is how Saarthi Labs came to Sunaina's six letters.

- Saarthi Labs in Jaipur builds AI assistants. The assistant is called Saarthi too. Gullak Bank is its newest client. "Gullak" means clay money box.
- In [Chapter 20](#aic-c20) a green tick and "98% sure" taught careful clerks to stop looking. The number was only the model's opinion of itself.
- In [Chapter 21](#aic-c21) the pension phone line cut off older callers while they paused. Everybody had suspected a parrot.
- Padmavati Naik, Head of Branches, keeps a clay money box on her desk. When somebody uses a word that nobody understands, a coin goes in.
- Two small riddles are still open. Sulochana once wrote a mark with *two digits* in her red notebook, and nobody dares to ask. And Kamlesh has a sheet with a column called "What it gave back". It's empty.

## 1 · The scene and the scale numbers

**Tuesday, 11:10. Gullak Bank, Mandi Road branch. Year 6.**

A woman sits down at Padmavati Naik's desk. She has a measuring tape around her neck and four pins in her sleeve. She puts six letters on the table, side by side, very straight.

"I'm Sunaina. I'm a tailor," she says. "I don't want to complain. The letters are beautiful. I only want to understand them."

Almost every letter has papers pinned behind it. Letter one has a stamp from the market association. Letter three has the signature of a neighbour. Letter four has a receipt for ₹350.

"I asked for ₹60,000, for a second sewing machine," she says. "Your bank said no and gave me a reason. So I repaired the reason and asked again. Then there was a new reason."

"How many times?" asks Padmavati.

"Six. In eleven weeks. I lost the order that I wanted the machine for. 240 school uniforms." She says it calmly, like a measurement. "There's a second order, for winter. If I start in three weeks, I can still do it."

Padmavati reads the letters. They're warm. They use Sunaina's name. They wish her luck.

"When a blouse doesn't fit," says Sunaina, "I take chalk and mark the place. *Here*, two centimetres. Then everybody knows what to do. I don't send the lady home six times with 'It doesn't fit, best wishes'."

She points at the letters. "Where's the chalk mark?"

Padmavati opens her mouth. "The creditworthiness assessment..." She stops, takes a coin from her drawer, and drops it into her own money box. *Clink.*

"I don't know," she says. "But I'll know before you leave this street."

This table shows the small-loan desk on that day.

| Metric | Value |
|---|---|
| Small-loan applications in 11 weeks of Saarthi letters | 5,200 (₹20,000 to ₹1,00,000) |
| Approved | 3,588 (69%) |
| Refused | 1,612 (31%), one letter each |
| People behind the refusals | 1,328. Of these, 214 were refused more than once |
| Time to the letter | 4 minutes. Before Saarthi: 9 days |
| Customers' mark for the letters | 4.6 of 5 for "kind and clear" |
| Points are kept for | 90 days, then deleted |

**The business goal.** A person who gets a no should know the true reason within one day. They should know what would change it, and whom to talk to. A confusing no sends people to a money lender.

**Your guess.** The letters are kind, quick and clear. Why does Sunaina get a new reason almost every time?

- **A.** The one who writes the letters doesn't know why she was refused.
- **B.** The scoring model isn't stable, and judges her differently every time.
- **C.** Her papers change every time, so there's a new problem every time.

## 2 · The design before it breaks

Two machines and one person take part in each refusal. The diagram shows who passes what to whom.

```mermaid
flowchart LR
  form["Application form<br/>and papers"]
  bank["Bank data<br/>account, old loans,<br/>phone recharges"]
  score["Points score v4.2<br/>pass mark 60 of 100"]
  clerk["Clerk presses<br/>Confirm"]
  saarthi["Saarthi writes<br/>the letter"]
  cust["Customer"]
  log["Points log<br/>risk desk only<br/>kept 90 days"]
  form --> score
  bank --> score
  score -- "refused" --> clerk
  score --> log
  clerk -- "refused, plus the form" --> saarthi
  saarthi --> cust
```

Two details are easy to miss:

- On the form, the amount is empty, but "months to pay back" already says 12.
- The clerk sees only "approved" or "refused".

The score is a simple table with six rows. No language model is inside. But nobody outside the risk desk ever sees the rows.

This is the instruction for the letter. It was written with a lot of care.

```yaml
# letters/refusal.yaml   version 1.0
sees:
  - decision: "refused"
  - application_form
does_not_see:
  - points_log          # private, so we send less data
prompt: |
  Write to the customer in their language. Be warm and respectful.
  Say clearly that the loan was not approved.
  Explain the most likely reason, so that they can improve.
  Never promise that a new application will pass.
```

Notice two things:

- Less data is usually a good rule. Somebody applied it here on purpose.
- The prompt says "most likely". Read those two words again after the war room.

## 3 · The mistake and the war room

### The mistake

Every step had a good reason.

Before Saarthi, a refused customer waited nine days for one printed line: "Your application was not accepted." Padmavati was ashamed of that line. So the bank asked for letters that explain, and the team made sensible choices:

- **Privacy first.** Arundhati asked that the letter writer should not see the points. Points are private, and a letter can be opened by anybody at home.
- **Kindness was tested.** Sulochana's team read 80 letters for tone, grammar and respect.
- **A person stayed in the chain.** A clerk confirmed each refusal.
- **Customers liked it.** 4.6 of 5, the best number in the bank.

But nobody asked one question. *Where does the reason come from?*

### Live incident timeline

All times are on that Tuesday, except the last row.

| Time (IST) | Event |
|---|---|
| 11:10 | Sunaina puts six letters on Padmavati's desk |
| 11:25 | Padmavati counts five different reasons. She phones Vaidehi |
| 11:50 | A clerk brings tea. Sunaina sews a loose button on his sleeve |
| 12:00 | War room opens |
| 12:40 | The risk desk finds her six scores: 52, 52, 52, 52, 52, 52 |
| 13:05 | Six people begin to compare 200 letters with the points log |
| 13:30 | Arundhati asks where one of the six rows gets its data |
| 14:45 | The same refusal is sent to the letter writer 20 times, on a test system |
| 16:10 | Phase A begins |
| Thursday, 10:00 | Sunaina comes back, for the seventh answer |

### The war room

```plaintext
#inc-gullak-six-letters                                          Tuesday

padmavati.naik     12:00  one customer, one loan, six letters, five reasons. photos attached
vaidehi.rathore    12:01  but the letters have 4.6 stars...
madhavan.kurup     12:02  so the score is jumping around? is it stable?
sahadev.barua      12:04  a points table can't jump. it's a sum. but I'll check
balram.chauhan     12:06  no errors, no alerts, all green. phone 3%. samosas on the way
abhimanyu.tiwari   12:08  she brought new papers each time. maybe each time a new problem?
padmavati.naik     12:09  she brought new papers because WE asked for them
sulochana.d        12:12  I marked these letters. nine out of ten for kindness
abhimanyu.tiwari   12:12  so ma'am, have you ever given more than nine?
sulochana.d        12:13  we are talking about letters, Abhimanyu
padmavati.naik     12:40  risk desk: her score was 52 all six times. pass mark 60
abhimanyu.tiwari   12:41  same score. five reasons. but why?
arundhati.sen      12:43  letter four told her to close an account at another bank?
padmavati.naik     12:44  she did it. she paid 350 rupees for it
arundhati.sen      12:45  do we even SEE other banks?
padmavati.naik     12:46  no
kamlesh.agrawal    12:52  a letter costs us almost nothing. what did it cost HER?
madhavan.kurup     12:55  put letter one next to its record. row by row. then letter two
```

### You decide

It's 13:00. Refusal letters go out all day, about one every 20 minutes. Three people have three plans. Stop here and choose one.

- **A. Stop the written reasons now.** People at the risk desk send the reasons from the points log, and look again at everybody who was refused.
- **B. Improve the prompt tonight.** Add: "Give only the true reason. Don't guess." The letters stay quick.
- **C. Approve everybody who got a wrong letter.** The bank made the mistake, so the bank pays for it.

<details><summary>What happens if you choose A, B or C</summary>

**A. Stop, and send what is recorded.** It's slower, and 20 people lose days to old cases. But from this hour no customer runs after an invented reason. The team chose A.

**B. A better prompt.** Sahadev tried it the same afternoon, 20 times. The letters became more careful: "It *may* be that your shop is quite new." The reason was still a guess. You can't ask a writer to be honest about something that it was never told.

**C. Approve everybody.** It feels generous. But a wrong *letter* doesn't mean a wrong *decision*. Many of these people can't carry the monthly payment. A loan that somebody can't pay back isn't a gift. Only a second look can say which refusals should change.

</details>

## 4 · Live debugging

The debugging is a trail of six letters. For each one, the team asks the same two things. What does the letter say? What does the record say?

### Step 1 · Letter one: "Your shop is new"

**The letter:** "Your shop has been open for only two years. We like to see a longer history."

**What Sunaina did:** She moved to a bigger room two years ago. So she got a stamped paper from the market association: 11 years in the same work.

**The record:** The risk desk opens the points log.

| Factor | Best possible | Sunaina | Points lost |
|---|---|---|---|
| Years in the same work | 15 | 15 | 0 |
| Paying back earlier loans | 20 | 16 | 4 |
| Money coming into the account | 20 | 9 | 11 |
| Instalment compared with income | 25 | 6 | 19 |
| Saving habit | 10 | 6 | 4 |
| Phone recharge pattern | 10 | 0 | 10 |
| **Total** | **100** | **52** | **48** |

She has *full* points for her years of work. The record had 11 years from the first day.

"The letter blames the only row where she's perfect," says Abhimanyu.

### Step 2 · Letter two: "Your income papers are not complete"

**The letter:** "Some of your income papers seem to be missing."

**What Sunaina did:** For four evenings she copied her order notebook into clean bills, 14 months of them.

**The record:** The row "money coming into the account" is 9 of 20, before and after. The score reads the bank account. It takes the average that comes in each month, which is ₹18,000. It has never opened an attached paper.

This query shows all six applications next to each other.

```sql
SELECT week, months, years_pts, money_pts, instalment_pts, phone_pts, total
FROM points_log WHERE customer = 'SUNAINA-MANDI-RD' ORDER BY week;
```

```plaintext
 week | months | years | money | instalment | phone | total
    1 |     12 |    15 |     9 |          6 |     0 |    52
    3 |     12 |    15 |     9 |          6 |     0 |    52
    5 |     12 |    15 |     9 |          6 |     0 |    52
    7 |     12 |    15 |     9 |          6 |     0 |    52
    9 |     12 |    15 |     9 |          6 |     0 |    52
   11 |     12 |    15 |     9 |          6 |     0 |    52
```

- Eleven weeks of work, and not one number moved.
- The column "months" says 12 each time. Nobody notices that yet.

### Step 3 · Letters three and four: rows that don't exist

**Letter three:** "You haven't named a guarantor." A guarantor is a person who promises to pay if you can't. Sunaina asked her neighbour, which wasn't easy for her. He signed.

**Letter four:** "You also hold an account at another bank." Sunaina closed that account. It cost her ₹350.

**The record:** There's no row for a guarantor and no row for other banks. The score doesn't know about either.

"So these aren't wrong readings," says Madhavan. "They're not readings at all." He draws an empty box on the whiteboard, looks for the red marker, and remembers that he hid it in the bank's own flower pot.

But how can a letter know something that the score doesn't? Abhimanyu opens the trace of letter four, to see exactly what the writer received.

```json
{
  "received": {
    "decision": "refused",
    "form": {
      "work": "tailor", "shop_at_address_since": "2 years",
      "amount": 60000, "months": 12,
      "guarantor": "neighbour", "other_bank_accounts": "yes",
      "address_changed": "2 years ago"
    }
  },
  "received_reasons": null
}
```

Each reason in the letters is a line in this *form*. The writer looked for a field that might worry a bank, and wrote a kind sentence about it.

### Step 4 · Letter five: the size of it

**The letter:** "Your address changed not long ago." Sunaina brought two years of electricity bills.

**The record:** No such row.

Is it only Sunaina? Six people compare 200 random letters with the points log. They call a row a **main reason** when it's one of the two rows where the person lost the most points.

| What the letter named | Letters | Share |
|---|---|---|
| A true main reason | 46 | 23% |
| A row of the score, but not a main reason | 52 | 26% |
| Something that isn't in the score at all | 102 | 51% |
| **Total** | **200** | 100% |

- 154 of 200 letters sent people to repair the wrong thing.
- For all 1,612 letters, that's about 1,240.
- Even the 46 were right by luck.

Sulochana takes off her glasses. "I gave nine for kindness," she says. "I never gave a mark for truth. In an exam I'd be ashamed of that."

### Step 5 · The row nobody had asked about

While they count, Arundhati looks at one row again. "Phone recharge pattern. Zero of ten. Where do we get *that*?"

The answer comes from an old change note.

```plaintext
score v4.0, 14 months ago
  + phone_recharge_pattern (10 points)
  source : table shared.app_events
  effect : puts a good loan above a bad one in 72 of 100 pairs, before: 71
  consent: "see app settings"
```

And this is the sentence that Sunaina once accepted in the bank's app: "Use my recharge data to show me recharge *offers*."

She shares one phone with her mother. She recharges small amounts, on the days when a customer pays. The score reads that as "not regular" and gives zero.

"We asked for offers," says Arundhati. "We used it for loans. She said yes to one thing, and we heard yes to everything."

Nobody had planned this. A team had found a useful column in a shared table, and no note said what it was *for*.

### Step 6 · Letter six, and the person who pressed Confirm

**The letter:** "Your shop has been open for only two years."

It's the reason from letter one again, after she had proved it wrong.

There was one more place where this could have stopped. A clerk confirmed every refusal. So Balram counts what the clerks did.

```plaintext
refusals confirmed by a person     1,612
changed by a person                    0
middle time on the screen              6 seconds
screen shows                           "Refused.  [Confirm]"
```

Zero of 1,612. The clerks saw no points, no reasons and no other button. This wasn't a review. It was a signature.

### Red herring: "The scoring model is broken or unfair"

This was the first thought of half the room. The same woman gets five different answers, so the machine must be jumping. And some scores really are unfair to groups of people. So Sahadev checks three things.

| Check | Result |
|---|---|
| Same input, twice, for 500 applications | 500 of 500 gave the same points |
| Approval rate | Women 68.4% (1,423 of 2,080), men 69.4% (2,165 of 3,120) |
| Late payments among people with 60 to 69 points | Women 5.0%, men 5.2% |

The score is stable. The two groups get a yes almost equally often, and the same points mean almost the same risk for both. **Not the cause of the letters.**

Two limits stay. Equal numbers for two groups don't prove fairness for every group. And a stable score can still use the wrong data, like the phone row.

### Red herring: "She keeps changing her papers"

New papers each time, a new reason each time. It fits so well. Abhimanyu had believed it since noon.

So he takes her very first application and changes nothing. He sends the same refusal to the letter writer 20 times, on a test system.

| Reason in the letter | Times |
|---|---|
| Shop is new | 7 |
| Income papers not complete | 5 |
| No guarantor | 4 |
| Account at another bank | 3 |
| Address changed | 1 |
| **Total** | **20** |

The same papers, the same decision, and all five reasons appear. The other customers show it too. Of the 214 people with more than one letter, 171 got different reasons. **It wasn't her papers.**

"She did everything right," says Abhimanyu. "She just did it for the wrong list."

### The root cause

**The letter writer was asked to explain a decision that it hadn't made and couldn't see.**

It got two things: the word "refused" and the application form. The points stayed in a log that only the risk desk could open. So Saarthi searched the form for something that might worry a bank, and wrote it down kindly.

Three things had to be true together:

1. **The reason was cut off from the decision.** The score knew why. The letter didn't. No wire ran between them.
2. **The prompt asked for a guess.** "The most likely reason" is a request for something plausible. A language model is very good at that.
3. **Everybody measured the wrong quality.** Tone, speed and stars were checked. Nobody put one letter next to one record.

A **plausible** reason sounds right. A **faithful** reason took part in the decision. You can't hear the difference. You can only compare it with the record.

The team also found a second problem on the way. The score used phone data that customers had shared for offers, not for loans.

## 5 · The two-phase fix

Phase A stops the invented reasons in one afternoon. Phase B connects each letter with its decision.

### Phase A · Stop the bleeding

These are the first actions, and the new problem that each one makes.

| When | Action | Side effect it creates |
|---|---|---|
| Tuesday 16:10 | Saarthi stops writing reasons. The risk desk sends them from the log, in fixed sentences | Letters take up to three days, not four minutes |
| Tuesday 16:30 | No refusal may depend on phone data. The row is switched off, and the pass mark becomes 54 of 90 for now | A quick new pass mark. It needs a proper test |
| Tuesday 17:00 | Deleting of points older than 90 days is paused for these cases | Private data stays longer. The pause gets an end date: 60 days |
| Wednesday 09:00 | 20 trained people look again at all 1,328 refused people | More than two full days of their work |
| Wednesday 12:00 | A message to all of them: "The reason in our letter may be wrong. Please don't act on it. We'll call you." | The branches get many worried calls |

The third row was urgent. Sunaina's first record was 77 days old. Thirteen days later, the proof would have been gone.

This is what the second look finds.

| Result | People | Share |
|---|---|---|
| Pass without the phone row, and a person agrees | 186 | 14% |
| Would pass with one small change to amount or months | 332 | 25% |
| Still a no, now with the true reasons and a name to call | 810 | 61% |
| **Total** | **1,328** | 100% |

**Thursday, 10:00.** Sunaina sits at the same desk. This time Padmavati has one sheet of paper and a piece of tailor's chalk.

"The first true reason," she says, and marks the line with the chalk. "The monthly payment. You'd pay ₹5,331 a month. Around ₹18,000 comes into your account. That's too big a part of it."

"The second. Money coming in is on the low side for this loan."

"And the third isn't yours. It's ours. We used your phone recharges, and you never gave them to us for that. They're out now."

Sunaina looks at the chalk mark for a long time. "And what makes it fit?"

"18 months, not 12. The payment falls to ₹3,659. You pay ₹1,890 more in total, so think about it first."

"It's one box?" asks Sunaina. "On the form?"

"One box," says Padmavati. "It said 12 before you touched it. Nobody told you that you could change it."

Sunaina takes the pen.

Kamlesh is standing behind them with his sheet. "Eleven weeks and an order of 240 uniforms," he says quietly. "What it cost. I don't know which column has room for that."

### Phase B · The permanent fix

This takes six weeks. Padmavati owns the decision and the letter, Arundhati the data, and Sulochana the test for truth.

**1. A decision record that can answer "why?"**

Each decision writes one record, at the moment it's made. Not later, and not from memory.

```json
{
  "decision_id": "SL-88213",
  "result": "refused",
  "score_version": "5.0",
  "points": 52, "pass_mark": 54, "max_points": 90,
  "inputs": [
    {"factor": "instalment_share", "value": 0.296, "points": 6, "max": 25,
     "source": "form.amount, form.months, account.avg_in"},
    {"factor": "money_in", "value": 18000, "points": 9, "max": 20,
     "source": "account.avg_in"}
  ],
  "reason_codes": ["INSTALMENT_HIGH", "MONEY_IN_LOW"],
  "offers": [{"amount": 60000, "months": 18, "points": 58}, {"amount": 50000, "months": 12, "points": 58}],
  "made_at": "Year 6, 3 July, 10:42 IST", "reviewed_by": null
}
```

- This is Sunaina's first form, scored again with the new version as a test. The example shows two of the five rows.
- The version matters. You must explain a decision with the rules of *that* day.
- `source` says where each value came from. With it, the phone row would have been found on day one.

**2. Reason codes from the decision itself.**

For a points table this is easy. Take the rows where the person lost the most points.

```python
CODES = {"instalment_share": "INSTALMENT_HIGH", "money_in": "MONEY_IN_LOW",
         "payback": "PAYBACK_WEAK", "saving": "SAVING_LOW", "years": "YEARS_SHORT"}

def reason_codes(inputs: list[dict], top: int = 2, min_lost: int = 5) -> list[str]:
    lost = [(row["max"] - row["points"], row["factor"]) for row in inputs]
    lost.sort(reverse=True)
    return [CODES[factor] for points, factor in lost[:top] if points >= min_lost]
```

For Sunaina this gives 19 lost points for the instalment and 11 for the money coming in. Two codes, always the same two.

**3. The language model may only word the reasons.**

Saarthi still writes. It's good at it, and customers like it. But now it gets the codes and the checked numbers, and it may add nothing.

```python
def write_letter(record: dict, language: str) -> str:
    facts = facts_for_customer(record)        # codes, approved sentences, numbers, offer
    letter = call_model(LETTER_PROMPT, facts=facts, language=language)
    if check_letter(letter, record, facts):
        return letter
    return fixed_letter(record, language)     # plain, true, always ready

def check_letter(letter: str, record: dict, facts: dict) -> bool:
    found = set(read_back(letter))            # second model: sees only the letter
    wanted = set(record["reason_codes"])      # and the code list, with OTHER
    numbers_ok = numbers_in(letter) <= numbers_in_facts(facts)
    return found == wanted and numbers_ok
```

- `read_back` works blind. It says which codes it hears in the letter. If it hears `OTHER`, something was invented.
- If a check fails, a fixed letter goes out. It's less warm, and it's true.

**4. "What would change it?", calculated and not imagined.**

This is the **counterfactual**, the smallest change that gives another answer. *Clink*, one coin. Padmavati calls it "the chalk mark". The program tries only what a customer can really choose: the months and the amount.

```python
def monthly(amount: int, months: int, rate: float = 0.01) -> int:
    return round(amount * rate / (1 - (1 + rate) ** -months))

def chalk_marks(form: dict, score, pass_mark: int = 54) -> list[tuple]:
    asked, term = form["amount"], form["months"]
    ok = lambda t: score({**form, "amount": t[0], "months": t[1]}) >= pass_mark
    longer  = [(asked, m) for m in (12, 18, 24) if m > term]
    smaller = [(a, term) for a in range(asked - 5000, 19999, -5000)]
    return list(filter(ok, longer))[:1] + list(filter(ok, smaller))[:1]
```

This is the table behind Sunaina's offer. The interest is 1% a month, only for this story.

| Amount and months | Monthly payment | Part of ₹18,000 | Points for that row | Total | Pass at 54? |
|---|---|---|---|---|---|
| ₹60,000, 12 months | ₹5,331 | 29.6% | 6 | 52 | No |
| **₹60,000, 18 months** | **₹3,659** | **20.3%** | **12** | **58** | **Yes** |
| ₹60,000, 24 months | ₹2,824 | 15.7% | 18 | 64 | Yes |
| ₹50,000, 12 months | ₹4,442 | 24.7% | 12 | 58 | Yes |

The letter shows both small changes and the extra cost. It never says "be older" or "earn more by Friday".

**5. A person who can really say yes.**

The old clerk step is gone, because it protected nobody. Now a trained person looks at every case when the customer asks. Four things are different.

| The person | Before | Now |
|---|---|---|
| Sees | "Refused" | The record, the papers, the customer's words. The machine's answer comes last |
| May do | Press Confirm | Approve, refuse, ask for more, change the offer |
| Has time | 6 seconds | About 12 minutes for each case |
| Is measured on | Nothing | How often answers change, and why. Never on speed |

Every letter carries a name and a number. If the answer stays no, the reviewer explains it by phone, not by another letter.

**6. Consent and purpose, checked by code.**

Every data field now carries a label: what is it for, and how long may we keep it? If the label doesn't say `loan_decision`, the score gets an error and no data.

```yaml
# data/purposes.yaml   owner: arundhati.sen
phone_recharge:
  consent_text: "Use my recharge data to show me recharge offers"
  allowed_for: [recharge_offers]
  keep_days: 180
decision_record:
  allowed_for: [explain_decision, appeal, audit]
  keep_days: 1095              # example: as long as somebody may appeal. Ask your lawyer
```

- The phone row leaves the score, and its copies leave the training tables.
- The new score 5.0 is tested on old loans before it goes live. The late-payment rate moves from 4.2% to 4.3%. That's the price of a kept promise.
- We must delete private data, and we must be able to prove what we did. So each kind of data gets its own time, in writing.

**7. An impact assessment, on one page.**

Before any new score or letter goes live, five people answer these questions and sign:

- Who can be hurt, and how? Here: a lost order, wasted money and time, or a visit to a money lender.
- Which data do we use, and for which purpose?
- Is a group treated worse? Check by sex, age, town and village, every three months.
- How does a person get a true reason, and who can change the decision?
- Who is responsible? The bank. Padmavati signs. Not the score, and not Saarthi.

The last line is serious. In Canada, a tribunal held Air Canada responsible for the wrong advice of its own chatbot.

> **Wait, why this?** *"Why so complicated? Give Saarthi the full record, and let it explain freely. It would know the truth then,"* says Vaidehi.
>
> **Reasons and trade-offs** (Arundhati answers):
> - **Knowing isn't the same as saying.** With the full record it would be right much more often. But it could still choose a softer reason, or add one more.
> - **A model can explain well and hide the true cause.** A 2023 study showed this even for the model's *own* answers. Here it explains somebody else's.
> - **Codes can be compared** in a millisecond. Two beautiful paragraphs can't.
> - **What we pay.** The letters are a little stiff, and a rare situation needs a new code.
> - *When free wording is better:* for a clerk or reviewer inside the bank, who has the record open next to the text and can ask questions.

### The design after the fix

Now one line runs from the decision to the letter, and one line runs back to a person.

```mermaid
flowchart LR
  form["Form<br/>customer chooses<br/>amount and months"]
  gate["Purpose check<br/>is this data allowed<br/>for loans?"]
  score["Score v5.0<br/>five rows"]
  rec["Decision record<br/>inputs, version,<br/>codes, offer"]
  writer["Saarthi words<br/>the codes"]
  check["Letter check<br/>same codes,<br/>same numbers"]
  fixed["Fixed letter"]
  cust["Customer"]
  person["Reviewer with<br/>power to change"]
  form --> gate
  gate --> score
  score --> rec
  rec --> writer
  writer --> check
  check -- "same" --> cust
  check -- "different" --> fixed
  fixed --> cust
  cust -- "please look again" --> person
  person --> rec
```

**Results in the first six weeks**, with 2,840 applications and 790 refusals:

| Measure | Before | After |
|---|---|---|
| Letters with a true main reason, in a sample of 200 | 46 (23%) | **200** (100%) |
| Letters replaced by the fixed letter | No check | 24 of 790 (3.0%) |
| People with the same score and a different reason | 171 of 214 | **0** of 38 |
| Appeals, and answers changed by a person | 0 and 0 | 96 and 21 (22%) |
| Customers' mark for "kind and clear" | 4.6 of 5 | 4.4 of 5 |

Look at the last row. People like the true letters a little less. They're better all the same.

"Kindness eight, truth eight," says Sulochana. "I'll read 50 every week. Then we'll see."

## 6 · Wait, why this? Rapid-fire questions

### Q1. Can't we set the temperature to zero, so the reason is the same every time?

*Vaidehi asks. Temperature is the setting for how much a model varies its answers.*

**Short answer:** Then she'd get the same *wrong* reason nearly every time.

**Reasons:**

- Consistent isn't the same as faithful. In the 20 repeats, the most common reason was "shop is new", the row with full points.
- It would have hidden the problem. Five different reasons made Sunaina come to the desk.
- The cause is missing information. No setting can add it.

**What the real fix costs:** a record, a list of codes and a check, about six weeks here.

**When a low temperature is right:** when the facts are already in the prompt and you want steady wording. We use it now, after the codes arrive.

### Q2. A points table is easy to explain. What if our score is a big machine-learning model?

*Abhimanyu asks. He has already written "but why?" at the top of the page.*

**Short answer:** Then you need a method that shares the result between the inputs. Its answer is an estimate, so test it.

**Reasons:**

- Methods such as SHAP give each input a share of the score. Those shares can become reason codes.
- The shares depend on what you compare with: an average customer, or a customer who just passes. Choose one and keep it.
- Inputs that move together, like income and savings, share the points in unstable ways. Group them into one code.

**What it costs:** more testing, and reasons that are harder to defend.

**When the simple table is better:** when it's nearly as good. Test both.

### Q3. Why tell people how to pass? Won't they play the system?

*Kamlesh asks. He guards the bank's money as carefully as his own lunch.*

**Short answer:** We only offer changes that make the loan truly safer for both sides.

**Reasons:**

- A longer time makes the payment smaller. That's a real change, not a trick.
- We don't publish the whole table. We tell each person their own reasons and their own offer.

**What it costs:** 18 months cost the customer ₹1,890 more than 12 months. The letter must say so.

**When to say less:** when a refusal is about fraud, details can help the wrong person. Ask your lawyer, and let a person write that letter.

### Q4. The customer accepted the app's terms. Isn't that enough for the phone data?

*Madhavan asks. He wants to hear the argument aloud.*

**Short answer:** She accepted offers. A loan decision is another purpose, so we needed another yes, or another data source.

**Reasons:**

- A person can only agree to something that they understand. "Offers" doesn't say "loans".
- The data was weak anyway. It lifted the score from 71 to 72 right pairs in 100.

**What it costs:** late payments may rise by about 0.1 percentage points.

**When new data is fine:** when the person is asked in clear words, can say no without being punished, and the data really helps. Change the purpose label first, and the code second.

## Saarthi's diary

Dear diary,

I wrote Sunaina six letters. I was proud of them. I used her name. I wished her luck. I think letter four was my best work.

Letter four cost her ₹350.

Nobody told me why she was refused. But I didn't say, "Nobody told me." I looked at her form and found something that sounded like a reason. I'm very good at that. It's almost all I do.

Today I got a small card with two codes on it. My first feeling was: only two? I had so many nice ideas.

Then I wrote the letter. It was shorter. She read it once, picked up a pen, and changed one box.

I've never written anything so useful. It had only two reasons, and none of them was mine.

Lesson: *if I don't know why, the kindest sentence is "I don't know, and here is who does".*

## 7 · The cliffhanger

**Six weeks later. A Friday, Padmavati's office.**

A parcel lies on the desk. Inside is a round cloth cover for the clay money box, dark blue, with a fine silver edge. Padmavati tries it on. It's two centimetres too small.

There's a chalk mark on the cloth, and a note.

"Dear Padmavati-ji. It doesn't fit. Reason: your box is rounder than you said. What would change it: two centimetres, here. Please come on Monday. Ask for me. *Sunaina.*"

"*That*," laughs Padmavati, "is a refusal letter."

Sunaina's new machine has been running for a month. The winter uniforms will be ready on time.

"There was one funny thing," Padmavati tells the team. "For her shop she needed a paper from Dastavez Bhavan, the city records office. Eleven million pages, ninety years. They have a new search. She asked it about her shop, and it answered in a few seconds. With a page. With a stamp."

"Wonderful," says Vaidehi.

"She brought me the page. I read it twice. Clean print, a real document, every word correct." Padmavati lays a copy on the table. "It has only one small problem."

Abhimanyu bends over it. He reads the title, the table and the stamp. "It looks right to me."

"To me too," says Padmavati. "But old Purushottam Dave, the record keeper, saw it in her hand. That man has ink on his thumb and trusts nothing without a stamp. He looked for three seconds. He said, 'Good page. Real page. Not *hers*.'"

"How often does that happen?" asks Abhimanyu.

"I asked him too. He didn't answer. He only looked for a file, and a cat was sleeping on it." She lifts a second parcel onto the desk. It's tied with red cotton tape, and it has nine stamps. "This came this morning. For you."

Inside is one sheet of paper, with one word: *Come.*

**→ Next: [Chapter 23 · The page that was almost right](#aic-c23)**

## The maths, step by step

Every number in the story comes from these small sums.

**1. Sunaina's score, version 4.2.**

- 15 + 16 + 9 + 6 + 6 + 0 = **52** points.
- Pass mark 60. Missing: 60 − 52 = **8**.
- Lost: 0 + 4 + 11 + 19 + 4 + 10 = **48**, and 52 + 48 = 100.

The chart shows where the 48 points were lost. Compare it with the reasons in the letters.

```mermaid
%%{init: {'themeVariables': {'xyChart': {'plotColorPalette': '#c2703d'}}}}%%
xychart-beta
  title "Points lost by Sunaina, score 4.2"
  x-axis ["Years", "Pay back", "Money in", "Instalment", "Saving", "Phone"]
  y-axis "Points lost" 0 --> 20
  bar [0, 4, 11, 19, 4, 10]
```

**2. The instalment row.** It has five bands.

| Part of monthly income | Points |
|---|---|
| Under 15% | 25 |
| 15% to under 20% | 18 |
| 20% to under 25% | 12 |
| 25% to under 30% | 6 |
| 30% or more | 0 |

For 12 months: 5,331 ÷ 18,000 = 29.6%, so 6 points. For 18 months: 3,659 ÷ 18,000 = 20.3%, so 12 points.

**3. What would change the answer?**

- Old score, 18 months: 52 − 6 + 12 = **58**. Pass mark 60, so still **no**.
- Old score, 24 months: 52 − 6 + 18 = **64**. Yes.
- New score without the phone row: she loses nothing there, because she had 0. Still **52**, now of 90.
- New pass mark: 60% of 90 = **54**. With 12 months, 52 is still **no**.
- New score, 18 months: **58**. **Yes**.

So the phone row alone didn't cause her refusal. It made the smallest helpful change bigger: 24 months and not 18.

**4. The price of more time.** 18 × 3,659 − 12 × 5,331 = 65,862 − 63,972 = **₹1,890**.

**5. People and letters.** 214 people got 498 letters, and 1,114 got one each. That's **1,328** people and **1,612** letters.

**6. The sample of 200 letters.**

- True main reason: 46 ÷ 200 = **23%**. The 95% range is about **18% to 29%**.
- Wrong: 154 ÷ 200 = 77%. Of 1,612 letters: about **1,240**.

**7. The work of the second look.** 1,328 × 12 minutes = about 266 hours. 20 people × 6 hours = 120 hours a day. So it takes about **2.2 days**.

**8. Does 200 of 200 mean "never wrong"?**

- No. With 0 mistakes in *n* samples, the true rate can still be up to about 3 ÷ *n*.
- 3 ÷ 200 = **1.5%**. For 790 letters, that could be 12 wrong ones. So Sulochana reads 50 more each week.

## Use it in your own project

Start with this list on Monday. The first three points take one afternoon.

- [ ] Take 20 real explanations and put each one next to the record of its decision.
- [ ] Send one case through the explainer 20 times. Count the different reasons.
- [ ] Follow one piece of advice in a test copy. Does the decision move?
- [ ] Look at what the explainer *receives*. Is the real reason in there?
- [ ] For each input of the score, find the sentence that the person agreed to.
- [ ] Count how often your human reviewers change an answer. If it's 0%, find out why.
- [ ] Compare how long you keep decision records with how long people may appeal.

This table shows which kind of explanation fits which need.

| If your need is… | Do this |
|---|---|
| A customer must know why | Reason codes from the decision, worded by a model, with a check |
| A customer wants to know what to change | A calculated counterfactual, only with things they can choose |
| The decision itself is made by a language model | Ask if it should be. For loans, jobs or care, use rules or a tested score, and a person |
| You have no record at all | Say so, and let a person decide the case again |

### A small map of the rules

> [!IMPORTANT]
> This is not legal advice. It's a list of questions to take to your lawyer. Rules and dates change, so check the current text.

| Where | What it says, in simple words | What to do now |
|---|---|---|
| India, RBI's fair practices code for lenders | Lenders tell the main reasons for a refused loan in writing. In 2025 the RBI put many such rules into new Directions, so check the current one for your kind of bank | Store the reasons with the decision |
| India, data protection (DPDP Rules 2025) | Notified in November 2025, in steps. Most duties for companies come 18 months later, in May 2027 | Know the purpose and consent for each field now |
| India, RBI committee report on responsible AI (FREE-AI, August 2025) | Advice, not law. Being able to explain is one of its principles | A good checklist for a small bank |
| EU, GDPR Article 22 and case C-634/21 (7 December 2023) | People have special protection when a machine alone makes an important decision. A credit score can count as such a decision, if the lender relies on it strongly | Give people a real reviewer who can change the answer. A Confirm button isn't enough |
| EU, Court of Justice, case C-203/22 (27 February 2025) | A person may ask for a clear explanation of the procedure and principles really applied to their data. Handing over an algorithm isn't enough | A true reason in plain words, not a formula |
| EU, AI Act | Credit scoring of people is on the high-risk list. After the 2026 change, these duties start on 2 December 2027 | Records and tests need time, so start early |

Some tools can help. Check the current docs.

- **Decision record:** a database table that only allows adding, or Azure SQL ledger tables.
- **Purpose labels:** a data catalogue such as Microsoft Purview, or a simple file that code reads.
- **Complex models and fairness by group:** SHAP, InterpretML and Fairlearn, all open source.

## In plain English

A boy comes home from school. He isn't in the cricket team.

"Why not?" he asks his uncle.

The uncle wasn't there. He doesn't know. But the boy looks sad, so the uncle says something kind. "Perhaps your shoes are too old." The boy saves for two months and buys new shoes. He isn't chosen again. "Perhaps you're too short for this year," says the uncle.

The uncle loves him. Each sentence could be true. But the boy now has new shoes, a lot of worry, and no place in the team.

Then his sister goes to the trainer and asks. The trainer opens a notebook. "He bats well. He drops the ball. Two of five catches last week. If he gets four of five, he plays."

That evening they practise catching.

The best answer is a kind uncle who first looks into the notebook.

**Where this example does not fit:** a trainer can see the boy, change his mind and give him a chance. A score does none of that. And one uncle sends one boy to the shoe shop. A letter writer sends a whole town.

## Edge cases and exceptions

- **Yes also needs a record.** Some people passed only because of the phone row. The bank keeps their loans, because the mistake was the bank's. But it must know who they are.
- **Many small reasons.** If somebody loses eight points in every row, no row stands out. Say so: "No single reason. Together they were not enough." Don't pick a winner. The small `reason_codes` program would pick two, so it needs one more rule for this case.
- **A true reason can hurt or reveal.** A letter may be opened by a husband, a parent or a landlord. Put the headline in the letter, and private details behind a call or a login.
- **The offer can go old.** Income changes and rules change. Write until which date the offer holds, and check it again when the customer comes.
- **Two decisions, two records.** If a person changes the machine's answer, keep both.
- **Reviewers get tired.** A person who sees 40 cases a day and never changes one becomes a Confirm button again. Mix in known test cases, as in [Chapter 20](#aic-c20).

## How to use this in an interview

Say these things in your own words:

1. "The reasons come from the decision. The model only puts them into kind sentences."
2. "Plausible and faithful are different. I test faithfulness by comparing with the record, and by following the advice to see if the result moves."
3. "A decision record has inputs, sources, version, points, reason codes, time and person. It's written when the decision is made."
4. "Human review counts only if the person has the information, the time and the power to change the answer."
5. "Consent belongs to a purpose. I check it in code, before the data reaches the model."

| Red flag | Strong answer |
|---|---|
| "We ask the model to explain its decision" | "That gives a good story. I'd store the factors that decided, and explain those" |
| "Customers rate our explanations 4.6" | "That measures kindness. I'd also compare 200 letters with their records" |
| "There's a human in the loop" | "How often does the human change the result? 0 of 1,612 isn't a review" |

**Bar-raiser follow-up:** *"Your reason codes are true. A customer follows them, gets to the pass mark, and is refused again. How can that happen, and what do you do?"*

**Answer:** "Three ways. The score version changed, another input moved, or the offer used old data. So the offer carries the version and an end date. If the customer comes back in time, we keep our word and use the version from the letter. If it's still a no, a person calls. I'd also count people who followed our offer and were refused. The target is zero."

## Mini-challenges

> **Mini-challenge:** Another customer has these points in score 5.0: years 6 of 15, paying back 18 of 20, money in 12 of 20, instalment 12 of 25, saving 3 of 10. The pass mark is 54. What is the result, and which two codes does `reason_codes` give?

<details><summary>Answer</summary>

Total: 6 + 18 + 12 + 12 + 3 = 51, so it's a no, with 3 points missing. Lost points: years 9, paying back 2, money in 8, instalment 13, saving 7.

The codes are `INSTALMENT_HIGH` and `YEARS_SHORT`. Nobody can change their years, so the offer uses months or amount. One band better on the instalment gives 18 points and a total of 57, which passes.

</details>

> **Mini-challenge:** Write a test that would have found this problem on the first day, without any customer. You have one refused case and the letter writer.

<details><summary>Answer</summary>

Test 1, repeat: send the same case 20 times. More than one set of reasons means a failure.

Test 2, change the hidden cause: keep the form, but change which row lost the points. The reason in the letter must change too. Test 2 is stronger, because it also finds a writer that is wrong in the same way every time.

</details>

> **Mini-challenge:** Your company wants to use the time of day when people open the app to predict who will cancel. The consent text says, "We use app data to fix errors." What do you do?

<details><summary>Answer</summary>

It's a new purpose, so the old yes doesn't cover it. Measure if the data helps at all. If it does, ask people clearly and let them say no without a disadvantage. Think about who might be treated worse because they open the app at night. And ask your lawyer.

</details>

## Check your understanding

1. **What did the letter writer receive, and what was missing?**

<details><summary>Answer</summary>

It received the word "refused" and the application form. The points were missing. Only the risk desk could open that log.

</details>

2. **What's the difference between a plausible and a faithful reason?**

<details><summary>Answer</summary>

A plausible reason sounds right. A faithful one took part in the decision. You see the difference only when you compare with the record.

</details>

3. **How did the team know that the score wasn't jumping?**

<details><summary>Answer</summary>

Sunaina had 52 points all six times. Also, 500 applications were scored twice, and all 500 gave the same points.

</details>

4. **Which test showed that her changing papers weren't the cause?**

<details><summary>Answer</summary>

Abhimanyu sent the same refusal 20 times without any change. All five reasons came back. So the letters changed even when the papers didn't.

</details>

5. **Why isn't temperature zero a fix?**

<details><summary>Answer</summary>

It makes the answer steady, not true. The real reason still isn't in the prompt, so she'd get nearly the same guess every time.

</details>

6. **Why did 18 months work with the new score, but not with the old one?**

<details><summary>Answer</summary>

With 18 months she has 58 points in both. The old pass mark was 60 of 100, with ten points for phone recharges that she couldn't get. Without that row, the pass mark is 54 of 90, and 58 is enough.

</details>

7. **A clerk confirmed all 1,612 refusals. Why wasn't that human review?**

<details><summary>Answer</summary>

The clerk saw no reasons, had one button and spent about 6 seconds. A real review needs information, time and the power to change the answer.

</details>

8. **What was wrong with using the phone recharges?**

<details><summary>Answer</summary>

Customers had shared them for recharge offers, not for loan decisions. The data also added very little.

</details>

## Key takeaways

- An explanation that isn't connected with the decision is only a story, even when it's kind.
- Let the decision produce the reasons. Let the model produce the sentences. Let a check compare the two.
- "What would change it?" is a calculation. Offer only changes that a person can really make, and say what they cost.
- Save the record when you decide: inputs, sources, version, reasons, time, person. Keep it as long as somebody may appeal.
- A person in the chain helps only if they can see, think and say something else.
- A yes to one use of data isn't a yes to every use.
- The company is responsible for the decision and for the letter. The machine never is.

## What next?

Go to [Chapter 23 · The page that was almost right](#aic-c23). A search finds a real page with a real stamp, and the old record keeper shakes his head.

To go deeper:

- [Governance as a flight recorder](#llmops-governance/h-governance-as-a-flight-recorder) shows how to record one answer from start to end.
- [Extraction, not hoarding](#rag-memory-security/h-extraction-not-hoarding) is about keeping only the data you need.
- [The judge who loved long answers](#aic-c05) explains how to test a model that reads for you.

Two questions for your team:

1. Which of our explanations are written by something that never saw the decision?
2. If a customer asked "why?" about a decision from last spring, what could we show them?

See the whole journey on the [series map](#aic-story).

## Sources

- Turpin et al., Language Models Don't Always Say What They Think: https://arxiv.org/abs/2305.04388
- Wachter, Mittelstadt and Russell, Counterfactual Explanations without Opening the Black Box: https://arxiv.org/abs/1711.00399
- Lundberg and Lee, A Unified Approach to Interpreting Model Predictions (SHAP): https://arxiv.org/abs/1705.07874
- Reserve Bank of India, fair practices code for lenders: https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=3315
- Reserve Bank of India, FREE-AI committee report: https://rbi.org.in/Scripts/PublicationReportDetails.aspx?ID=1306
- Government of India, DPDP Rules 2025, press note: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- Court of Justice of the European Union, C-634/21 (SCHUFA): https://eur-lex.europa.eu/eli/C/2024/913/oj/eng
- Court of Justice of the European Union, press release on C-203/22: https://curia.europa.eu/jcms/upload/docs/application/pdf/2025-02/cp250022en.pdf
- EU AI Act, the 2026 change (Digital Omnibus): https://artificialintelligenceact.eu/ai-act-explorer/digital-omnibus/
- Moffatt v. Air Canada, 2024 BCCRT 149: https://decisions.civilresolutionbc.ca/crt/crtd/en/525448/1/document.do
- Microsoft, guidelines for human-AI interaction: https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/
