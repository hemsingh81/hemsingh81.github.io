---
title: Ch 8 · Money, coding, claims and denials
track: Health Domain
date: 2026-12-24
summary: How a hospital in the US gets paid. Eligibility, prior authorisation, coding, claims and answers from the insurer, with worked sums for denials, rework and days in A/R, and a rules engine that catches a missing field.
---

Picture a form with forty fields. Thirty-nine are filled in, clean and correct. One is empty, and so the hospital gets no money. After this page, you can follow such a form from the front desk to the bank, calculate what the empty field costs, and design the check that finds it early. The examples are from the US, where this process is most complex.

## Learning objectives

After reading this page, you'll be able to:

- Follow a claim from the appointment to the payment, and name the X12 message at each step
- Tell apart a rejected claim, a denied claim and a normal reduction of the price
- Calculate denial rate, cost of rework and days in accounts receivable
- Explain prior authorisation and the US rules, as of December 2026
- Design a claims pipeline with a rules engine, versions and a replay test
- Say where software must stop, so that it doesn't push people to wrong coding

## In short

A **claim** is an invoice to an insurer. It says who the patient was, what was done, why it was needed, and what it costs. The insurer, called the **payer**, checks it against a contract and thousands of rules. Then it pays, reduces or refuses.

When a payer refuses, this is a **denial**. Many denials have nothing to do with medicine. A number is missing, or a deadline has passed. Or a name is different, for example with a hyphen on the insurance card and without one in the record. So the best place to repair a denial is not the billing office. It's the screen where the data was born.

## The story

Monday, nine o'clock. Mary, head of billing and claims, puts a printed list on John's desk. It's thick.

"October," says Mary. "We sent 60,000 claims. 6,600 came back without money. That's 11%."

John, the CIO, turns a few pages. "And normally?"

"About five, until July. My people work on Saturdays. I asked for four more of them."

"Maybe the insurer just wants to pay less," says John.

"That's what I thought too," says Mary. "I was angry for two months. Then I sorted the list."

Arjun and David come closer. Mary has marked one code in yellow. It's on almost every page: *197*.

"Authorisation missing," reads David. "But we do ask for authorisation. I know the team. They're good."

"They are," says Mary. "I called them. They have the number. For every single one of these patients." Mary opens a record. In the referral screen, there is a field with a number: BP7741920. Then Mary opens the claim of the same patient. The same field is empty.

Rohan looks from one screen to the other. "It's in our own house? We have the number, and we don't send it?"

"Beacon Plan always looked it up on their side," says Mary slowly. "Until the first of August. They wrote us a letter about it."

"Who got the letter?" asks Arjun.

Mary looks at the yellow lines. Then at the pile. "I did," says Mary quietly. "It was on page four."

(Numbers of the story.)

## Words you need

If you remember only one line, take *Remittance*. The reason for each refusal stands there.

| Word | Simple meaning |
|---|---|
| Payer | The one who pays: an insurer such as Beacon Plan, or a public programme |
| Eligibility | Is this person insured today, and for what? |
| Prior authorisation | The payer agrees before the care that it's needed and covered |
| Charge capture | Writing down each service that must be billed |
| Coding | Translating notes into diagnosis and procedure codes |
| Claim scrubber | Software that checks a claim before it leaves |
| Clearing house | A company between hospitals and payers that checks and forwards messages |
| Remittance | The payer's answer: what is paid, reduced or refused, and why |
| Denial | The payer worked on the claim and refuses to pay |
| Allowed amount | The price in the contract for this service |
| A/R | Accounts receivable: money that others still owe you |
| Clean claim | A claim that can be processed the first time, without questions |

## From appointment to payment

People call the whole way the **revenue cycle**. The numbers in the diagram are messages of **X12**, the US standard, and HIPAA makes many of them mandatory. Look how much happens before the care.

```mermaid
sequenceDiagram
  participant H as Hospital
  participant C as Clearing house
  participant B as Payer
  H->>B: 270, is this person insured?
  B-->>H: 271, yes, with these conditions
  H->>B: 278, may we do this scan?
  B-->>H: 278, approved, number
  Note over H: Care, notes, coding
  H->>C: 837, the claim
  C-->>H: 999, the file is readable
  C->>B: 837
  B-->>H: 277CA, claim accepted or rejected
  Note over B: Checks contract and rules
  B-->>H: 835, paid, reduced or denied, with reasons
  H->>B: 276, where is my claim?
  B-->>H: 277, status
```

- Money and message are two things. The 835 explains the payment. The money itself comes through the bank. More about that way is in [how money actually moves](#fin-payments).
- In reality, most 270, 278 and 276 messages also go through a clearing house or a web portal.
- The first two steps happen **before** the care. Most data mistakes start there.

### Rejected, denied or reduced?

These three are often counted together. But each one needs another repair, and one needs none.

| Word | What happened | Message | What to do |
|---|---|---|---|
| Rejected | The claim never entered the payer's system | 999 or 277CA | Repair and send again as a new claim |
| Denied | The payer decided: no money | 835, paid amount 0 with a reason | Correct it, or appeal with reasons |
| Reduced | Paid at the price of the contract | 835, reason CO 45 | Usually nothing. This is normal |

The dangerous one is **rejected**. No decision comes, and no letter. For example, a claim with a wrong member number goes out in March and is turned away the same day. If nobody reads the 277CA, somebody asks in June where the money is. The deadline didn't wait. Payers have a time limit for claims. For Medicare it's usually one year. For private plans it's often much shorter.

> **Mini-challenge:** a new dashboard says: "38% of all billed money was refused." The billing team says that this is nonsense. What did the dashboard count?

<details><summary>Answer</summary>

It probably added the CO 45 lines. They show the difference between the hospital's list price and the price in the contract. That was never expected money. Count a denial only when the claim or line was refused, and measure against the expected payment, not the list price.

</details>

## From care to codes

A payer doesn't read the whole record. It reads codes. This is done by trained people, the **coders**, today often with software that proposes codes.

- **Diagnosis codes** (ICD-10-CM) say **why** the patient needed care.
- **Procedure codes** say **what** was done. Clinics and doctors use CPT and HCPCS. For hospital stays, the hospital uses ICD-10-PCS.
- Both must fit together. For example, a scan of the knee with a diagnosis of the ear will come back.

There are two main kinds of claims. The **professional** claim (837P) is for the work of a doctor. The **institutional** claim (837I) is for the hospital: room, staff, material. One operation can create both.

### The idea of a DRG

"So we write each bandage on the bill?" asks Rohan.

"Not for a hospital stay," says Mary. "Medicare and many other payers pay one amount for the case. Three days or six days, it's the same." The codes put the stay into a group, called a **DRG** (diagnosis-related group). Each group has a weight.

The base sum is simple: weight × base rate. For example, 1.4 × 5,000 credits = **7,000 credits**. There are extra rules for very expensive cases and for other situations.

So a longer stay costs the hospital money. And one forgotten second diagnosis can move the case into a group with a lower weight.

"Then software should look for forgotten ones," says Rohan.

"It can," says Mary. "But one day somebody will ask it to find some that aren't there." We come back to this risk at the end.

A garage works like this when it offers "new brakes" for a fixed price. The comparison ends quickly. A car doesn't get a new problem because it left the garage too early.

### One claim, line by line

This is a part of a professional claim, shortened. All numbers are invented.

```text
CLM*LV-88213*1000***11:B:1*Y*A*Y*Y~
REF*G1*BP7741920~
HI*ABK:M1711~
LX*1~
SV1*HC:73721:RT*1000*UN*1***1~
DTP*472*D8*20260903~
```

- `CLM` has the hospital's claim number, the amount and the place. The last `1` in `11:B:1` means "first version". A `7` means "replacement" and an `8` means "cancel". Both also need the payer's own claim number, in the line `REF*F8`.
- `REF*G1` is the authorisation number. **This line was missing in 3,696 claims.**
- `HI` is the main diagnosis. `SV1` is the service with a mark for "right side". `DTP` is the date.

The payer answers with an 835. The first claim here is paid. In the second one, look for a zero and the code from Mary's list.

```text
CLP*LV-88213*1*1000*512*128*12*BPC55190~
CAS*CO*45*360~
CAS*PR*2*128~
CLP*LV-88214*1*1000*0**12*BPC55191~
CAS*CO*197*1000~
```

Read the first claim like a sum: 1,000 billed − 360 contract reduction − 128 patient's part = **512 paid**. `CO` means that the hospital carries this part by contract. `PR` means that the patient pays it. The second claim is denied: 0 paid, reason 197.

Both claims have status `1`, which only means "processed as the first payer". Status `4` is called "denied", but it's meant for a patient whom the payer doesn't know. So find denials by the paid amount and the reason, not by the status alone.

The reason codes are public. Useful ones for your first report are:

- `16` information is missing or wrong
- `18` exact duplicate
- `27` insurance had ended
- `29` too late
- `50` not seen as medically necessary
- `197` authorisation is missing

## Prior authorisation

**Prior authorisation** means that the payer must agree before the care. The payer wants to avoid care that isn't needed. The hospital sees forms, phone calls and waiting patients. Both views are real.

The hard part is not sending the request. It's three questions before it:

1. Does **this** plan need an authorisation for **this** service today?
2. Which documents does it want to see?
3. Where does the number go afterwards, so that the claim has it?

### The rules, as of December 2026

Four points, four dates. The third one is only a proposal.

- **CMS-0057-F** is a US rule for certain payers. Examples are Medicare Advantage plans, Medicaid and children's programmes. Since 1 January 2026 they must decide in **72 hours** for urgent requests and in **7 calendar days** for standard ones. They must give a specific reason for a denial. The rule doesn't cover medicines.
- From 1 January 2027, these payers mainly need **FHIR APIs**, also one for prior authorisation.
- **Medicines:** in April 2026, CMS proposed similar rules for them. We found no final rule in the Federal Register, so treat it as a proposal. Check the current state.
- **Attachments:** a separate rule from March 2026 adopts X12 messages for sending documents with claims. Payers and providers must follow it from 26 May 2028.

"So Beacon must answer in seven days," says David. "I'll put that in."

"Which Beacon?" asks Mary. "Their Medicare Advantage plan, yes. Their private employer plans aren't directly under this rule."

David deletes the line again. The software needs the rule **for each plan**, not for each insurer.

The HL7 Da Vinci project has FHIR guides for this. Remember three short names. **CRD** asks at the order: is an authorisation needed? **DTR** collects the documents. **PAS** sends the request and gets the answer.

> **Limit:** an API doesn't change the medical rules of a payer. It makes the question and the answer faster. If the request goes out without the right document, you only get a faster "no".

## Three sums that every hospital talks about

These sums use Mary's October. An average claim should bring 420 credits.

### Denial rate

Denial rate = claims that came back ÷ claims that were sent = 6,600 ÷ 60,000 = **11%**.

Always ask what is counted: claims or money? Only denied, or rejected too? First answer, or final? For example, two hospitals both say "8%", but only one of them counts rejected claims. Mary counts rejected and denied claims, at the first answer.

How does this compare? In a vendor survey from August 2026, 40% of 204 people from the billing side said that 10% or more of their claims are denied. It's a survey with opinions, not a measurement.

### Cost of rework

Each returned claim takes about 40 minutes and costs 35 credits of work.

- 6,600 × 35 = **231,000 credits a month**
- 6,600 × 40 minutes = 4,400 hours, or about 29 full-time people with 150 hours each

And some money never comes. If 30% of these claims are never paid: 1,980 × 420 = **831,600 credits a month**. So lost money is bigger than the rework.

### Days in accounts receivable

**Days in A/R** says how many days of income are still outside. For example, with 10 credits of income a day and 300 credits of open bills, it's 30 days.

- Income for each day = 60,000 × 420 ÷ 30 = 840,000 credits
- Open money today = 45,360,000 credits
- Days in A/R = 45,360,000 ÷ 840,000 = **54 days**

"We repair the number, and then we're at 30," says John.

"Let me calculate before you tell anybody," says Nisha, who knows the data. 3,696 claims × 420 = 1,552,320 credits a month, or 51,744 a day. Each of these claims waits about 45 days longer. So 51,744 × 45 = 2,328,480 credits are stuck. Divided by 840,000, that's **2.8 days**.

John hoped for 24 days, and the repair can bring 2 or 3. The rest has other causes. So do this sum first, and promise later.

> **Mini-challenge:** you have three denied claims and one hour. A: 900 credits, 80% chance, 20 minutes. B: 4,000 credits, 30% chance, 120 minutes. C: 120 credits, 90% chance, 10 minutes. Which one first?

<details><summary>Answer</summary>

Calculate amount × chance ÷ minutes. A gives 36 credits a minute, B gives 10, C gives 10.8. So A first, then C. But look at the deadline too. If B ends tomorrow, it can go first. A good work list sorts by value **and** by time left.

</details>

## Which rule version applies to each case

Prices, limits and approval steps change. Cases don't finish on the same day that they start. So the system must know which version of a rule belongs to each case.

A train ticket bought before a price change keeps its old price. The new price is for new tickets, and the old price list isn't thrown away.

First ask which date decides. It can be the day of the event, the day the request arrived or the day of the decision. That's a business and contract question, so don't choose it in code. In claims, the day of care or of the loss often matters, but check the contract.

Then build it like this:

1. Give each rule a "valid from" and a "valid to" date.
2. Never overwrite an old rule. Add a new version.
3. Store on each case the version it used.
4. Also store when the rule was entered, to explain late corrections.

The table shows an example with illustrative numbers.

| Version | Valid from | Valid to | Patient pays |
|---|---|---|---|
| 1 | 1 January | 31 May | 10% |
| 2 | 1 June | open | 15% |

Care on 30 May that arrives on 8 June uses version 1, if the event day decides.

Work that is half done needs the same care. If a new step is added to a process, there are three choices: open cases finish on the old flow, they move to the new one, or only some move. A move is a recorded action with a reason. Some workflow engines replay a run's history through the code, so a changed flow can break running cases. Keep the old version until its runs end.

The mistake people make is to read "today's rule" at the moment of calculation.

## When claims arrive many times faster

After a disaster, claims can arrive many times faster than on a normal day. More servers help the software. They don't add trained people, so the queue moves from the computer to the desk and the phone.

A restaurant can seat 300 guests with extra tables. With the same two cooks, the guests still wait.

Plan each step of the work, not only the first screen:

1. **Take in little.** Ask for what you need to find and sort the case: who, where, what happened, a photo. Collect the rest later.
2. **Sort by need.** People in danger or without a safe home come first, not the first in line.
3. **Make a fast path** for small, clear cases, with limits agreed by the business and checks afterwards.
4. **Tell people what happens next,** and when. Silence makes them call again.
5. **Find double claims,** because the same loss may come by phone and by web.
6. **Prepare extra helpers** before the season, with a short guide and limited rights.

A sum shows the gap, with illustrative numbers. 40 handlers who each finish 20 cases can do 800 a day. If 6,000 arrive, the backlog grows by 5,200 on that day alone.

The fast path has a price: some wrong payments and more room for fraud. The business must accept that openly.

The mistake people make is to load test the servers and never the people.


## The data behind it

"I'd make one row for each claim, with a status," says Rohan. "Paid or denied."

"In March they pay," says Mary. "In June they take the money back. What does your row say then?"

A claim has versions and several answers. So treat it like a ledger: you add events, and you never overwrite. The idea is the same as in [the immutable ledger](#fin-ledger).

The states of a claim have only two exits. One brings money, and the other one needs a signature.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Held: a rule finds a problem
  Held --> Draft: repaired at the source
  Draft --> Sent: all stop rules are fine
  Sent --> Rejected: 999 or 277CA
  Rejected --> Draft
  Sent --> InProcess: accepted by the payer
  InProcess --> Paid: 835
  InProcess --> Denied: 835, nothing paid
  Denied --> Replaced: corrected claim, code 7
  Denied --> Appealed: we don't agree
  Replaced --> InProcess
  Appealed --> Paid
  Appealed --> WrittenOff
  Denied --> WrittenOff: decision with a name
  Paid --> [*]
  WrittenOff --> [*]
```

- `Held` is a good state. The problem is still in your house, and it's cheap to repair.
- `WrittenOff` needs a person and a reason. If a program does it silently, nobody learns.
- A state without movement for 14 days needs an alarm. "No answer" is also an answer.

Three of these six records have a start and an end date. Forget one date, and a correct fact becomes a wrong one.

| Record | Important fields | Trap |
|---|---|---|
| Coverage | Payer, plan, member number, from, to | The plan changed on 1 January, the record didn't |
| Authorisation | Number, service, units, from, to | Approved for one scan, two were done |
| Charge | Service, date, place, person | Booked twice after a system retry |
| Claim | Number, version, state | A correction without the link to the first claim, so it looks like a duplicate |
| Adjustment | Group, reason, amount | Reasons stored as text |
| Rule | Payer, plan, valid from, valid to, owner | No start date, so old claims get new rules |

This query shows Mary the top reasons each morning, by money and with the payer.

```sql
SELECT c.payer, a.reason_code,
       COUNT(DISTINCT c.claim_id) AS claims,
       SUM(c.expected_amount)     AS expected_money
FROM claim c
JOIN (SELECT DISTINCT claim_id, reason_code FROM adjustment) a   -- one line for each reason
  ON a.claim_id = c.claim_id
WHERE c.first_answer = 'denied'
  AND a.reason_code <> '45'
  AND c.answered_at >= '2026-10-01' AND c.answered_at < '2026-11-01'
GROUP BY c.payer, a.reason_code
ORDER BY expected_money DESC;
```

A claim with two reasons is counted in two lines. So don't add the lines to a total.

## Build it

The pipeline for Lantern Valley checks at two points: early, at the appointment, and late, before sending. Follow the arrow with the word "stop". It goes back, not down.

```mermaid
flowchart TB
  R["Record system<br/>appointments, referrals, notes"] --> E["Early check<br/>insured, authorisation needed?"]
  E --> F["Work list at the source<br/>front desk, authorisation team"]
  R --> B["Claim builder<br/>charges, codes, authorisation"]
  B --> G["Rules engine<br/>rules with payer, plan, dates"]
  G -- "stop" --> F
  G -- "fine" --> S["Sender<br/>837, one message for each version"]
  S --> C["Clearing house and payers"]
  C --> A["Answer reader<br/>999, 277CA, 835"]
  A --> P["Posting and bank check"]
  A --> D["Denial work list<br/>value, deadline, reason"]
  D --> L["Weekly rule meeting"]
  L --> G
```

- A stopped claim goes back to **the place where the data was born**, not to a general billing queue.
- The weekly meeting turns a repeated denial into a rule. It also reads the letters of the payers.
- The answer reader compares each sent claim with an answer. Claims without an answer show up after some days.

### Decisions, and when the other option is better

"When a payer writes on Monday, I want the new rule on Tuesday," says Mary. "Without waiting for a release."

"Then the rules can't live in the code," says Arjun. "But a second person looks at each change." That's row two.

| Decision | Why here | The other option is better when |
|---|---|---|
| Own rules engine next to the bought scrubber | Local rules change each week | You have few payers. The scrubber of the clearing house is enough |
| Rules as data with dates | Mary's team can change them, with review | Complex logic. Then write code with tests |
| Check at the appointment | A repair costs a minute, not 40 | Emergency care. There you treat first and check later |
| X12 for claims, FHIR for authorisation | X12 is required for claims, FHIR grows for authorisation | A payer offers only a portal. Then plan for manual work and count it |

This small engine shows the most important detail: **the rule date is compared with the service date**, not with today. For example, a scan from July that is billed in September needs no number.

```python
from datetime import date

RULES = [  # payer, rule id, valid from, needed field, kinds of service, level
    ("BEACON", "PA-01", date(2026, 8, 1), "auth_number", {"imaging", "surgery"}, "stop"),
    ("*",      "EL-01", date(2025, 1, 1), "member_id",   None,                  "stop"),
]

def check(claim: dict) -> list[str]:
    found = []
    for payer, rule, start, needed, kinds, level in RULES:
        if payer not in ("*", claim["payer"]):   continue
        if claim["service_date"] < start:        continue
        if kinds and claim["kind"] not in kinds: continue
        if not claim.get(needed):
            found.append(f"{level} {rule}: {needed} is empty")
    return found

def balances(billed, paid, adjustments) -> bool:
    """billed - all reductions must be the paid amount"""
    return billed - sum(amount for _, _, amount in adjustments) == paid

c = {"payer": "BEACON", "kind": "imaging", "service_date": date(2026, 9, 3), "member_id": "BP-1"}
assert check(c) == ["stop PA-01: auth_number is empty"]
assert check(c | {"auth_number": "BP7741920"}) == []
assert check(c | {"service_date": date(2026, 7, 31)}) == []      # before the rule
assert balances(1000, 512, [("CO", "45", 360), ("PR", "2", 128)])
```

This first version still misses one case. Do you see it? If not, the replay in the worked example will find it.

**What to log and test**

1. **Send once.** The key is claim number plus version. A retry of the sender must not create a second claim. See [delivery and idempotency](#messaging-delivery).
2. **Balance every 835.** If billed minus reductions isn't the paid amount, stop the automatic posting.
3. **Replay.** Before a new rule goes live, run it on last month's claims. How many would it stop? How many of these were paid without a problem? The second number is the damage of a bad rule.
4. **End-to-end field test.** For each required field: type it on the first screen and look for it in the 837. This test would have found the missing number in July.
5. **Keep PHI out of logs.** Claim number and rule are enough for support.

### Where software must stop

Money puts pressure on codes. So write down some limits before somebody asks you for "more revenue by AI".

- **Upcoding** means billing a more serious illness or a bigger service than the real one, for example a long visit for a five-minute talk. **Unbundling** means billing parts separately that belong together. In the US, both can lead to cases under the False Claims Act.
- Money that a public programme paid by mistake must be reported and returned. For Medicare, the basic deadline is 60 days after it's identified. Since 2025, it can pause for up to 180 days while you investigate in good faith. So when your new report finds old mistakes, call the compliance team first.
- A coding assistant may **propose** a code and show the sentence in the note that supports it. A coder decides.
- Measure both directions: codes that were too high and codes that were too low. A tool that finds only missing money isn't neutral.
- Never pay people or rank teams by the value of codes.

A review process with evidence and sampling is described in [evaluating agents and tools](#llmops-agent-eval). The idea fits coding help too.

## A worked example

**Step 1 · Sort before you hire.** Nisha splits the 6,600 returned claims of October by the first reason.

| Reason | Claims | Part |
|---|---|---|
| Authorisation number missing | 3,696 | 56% |
| Not insured, or wrong member data | 924 | 14% |
| Code or information missing | 660 | 10% |
| Seen as not medically necessary | 462 | 7% |
| Duplicate | 396 | 6% |
| Too late | 132 | 2% |
| Other | 330 | 5% |
| **All** | **6,600** | **100%** |

One field creates more than half of the work. And only 7% are a real medical discussion.

**Step 2 · Follow the field.** 6,200 of Beacon's claims in October needed an authorisation. In two hospitals, people typed the number a second time into the billing screen: 2,504 claims, all paid. In the other two hospitals nobody did. David finds the reason in the interface description. The referral message has a place for the number. But the mapping to billing says "not used". It was true for nine years.

**Step 3 · Repair in three layers.**

1. The interface now carries the number, with its service and its dates.
2. Rule `PA-01` stops a claim without a number, from 1 August 2026.
3. The early check looks two days before the appointment. The authorisation team gets a list of patients without a number.

**Step 4 · Replay.** The team runs the rule on the October claims. It stops 3,696 claims that were denied. It also stops 41 claims that Beacon had paid. These are emergency scans, where no number is needed. So the rule gets an exception for emergencies. Without the replay, 41 good claims would wait each month.

**Step 5 · Save the old claims.** The 3,696 claims don't need an appeal. They need a replacement claim (code 7) with the authorisation number and Beacon's own claim number. Amit builds a job for this, and a person checks a sample of 50 first. Other payers may want another way, so check the guide of each payer. The deadline for the oldest ones is in 12 days. So these go first.

**Step 6 · Three months later.** The repair stops 90% of these denials: 3,326 claims a month.

| Number | October | January |
|---|---|---|
| Returned claims | 6,600 | 3,274 |
| Denial rate | 11.0% | 5.5% |
| Cost of rework, credits | 231,000 | 114,590 |
| Days in A/R | 54 | 51.5 |

Mary doesn't need the four extra people. And no one works on Saturdays.

**The next pile on John's desk.** It's smaller. 370 claims a month still come without a number that fits, mostly because the scan changed on the day. Then the approved service and the done service are different. And A/R fell by only 2.5 days. John now sees that slow answers of two payers are the bigger topic. That is a talk about contracts, not about software.

And the letter? Letters of payers now go to a shared mailbox with two readers. Each rule change becomes a ticket with a start date. It's the cheapest part of the project, and Mary calls it the best one.

## What goes wrong

Rows one, five and six are mistakes that people make while they repair something.

| Mistake | What you see | What to do |
|---|---|---|
| Denials are repaired only in billing | The same reason every month | Send the problem back to its source |
| Normal reductions are counted as denials | A frightening dashboard | Leave out CO 45, use the expected amount |
| Nobody reads the 277CA | Claims disappear until the deadline | Each sent claim needs an answer, else an alarm |
| Rules have no dates | Old claims are stopped by new rules | Compare with the service date |
| A correction is sent as a new claim, code 1 | "Duplicate" denials | Code 7, with the payer's claim number |
| Rule goes live without a replay | Good claims wait | Run it on last month first |
| The authorisation is a yes/no field | Wrong service, dates or number of units | Store number, service, units, from and to |
| AI is measured only by more income | Risk of wrong coding | Measure both directions, a coder decides |

## Say it in an interview

**1. "A hospital has 11% denials. How do you start?"**

> "I start with a sorted list, not with a tool. I ask what they count: rejected or denied, claims or money, first or final answer. Then I group by reason code and by payer. Usually a few reasons make most of the work, and many of them are data problems. For the top reason, I take five real claims and follow the field back to the first screen. The repair belongs there. After that I add a rule before sending, and I test it on last month's claims. I'm also careful with promises. I calculate how many days in A/R this one reason can bring, because it's often less than people hope."

Put your own example here: a problem that was repaired at the end of a process for years, and started at the beginning.

**2. "How would you design a rules engine for claims?"**

> "Rules are data: payer, plan, kind of service, needed field, valid from and to, level, and an owner. The date is compared with the service date, because old claims follow old rules. Each result explains itself with the rule number and a clear text. A stopped claim goes to the team that can repair it. Before a rule goes live, I replay it on past claims and look at two numbers: denials that it would catch, and good claims that it would stop. Complex logic stays in code with tests. And there's a weekly meeting that adds, changes and also deletes rules."

Put your own example here: business rules that you moved from code to data, or back.

**3. "Can AI do the coding?"**

> "It can help, but I'd keep a person responsible. A good assistant proposes a code and shows the exact sentence in the note. The coder accepts or rejects it, and we keep that decision. I'd measure errors in both directions, too high and too low, with a random sample by an experienced coder. If a tool only finds more money, I get worried, because wrong coding can become a legal problem. I also check that the note itself is right. If an AI wrote the note and another AI reads it, a mistake can travel through the whole chain."

Put your own example here: a place where you kept a human decision, although automation was possible.

## Check your understanding

**1. A claim was sent four weeks ago. There is no payment and no denial. What do you check?**

<details><summary>Answer</summary>

Look for the 999 and the 277CA. The claim may have been rejected before it entered the payer's system. Then no 835 will ever come. If it was accepted, ask for the status with a 276.

</details>

**2. Billed 800, contract reduction 300, patient's part 100. What should the 835 pay?**

<details><summary>Answer</summary>

800 − 300 − 100 = 400. If the message shows another amount, stop the automatic posting and let a person look at it.

</details>

**3. A hospital sends 20,000 claims a month, and 1,600 come back. Rework costs 35 credits each. Give the denial rate and the cost.**

<details><summary>Answer</summary>

1,600 ÷ 20,000 = 8%. The rework costs 1,600 × 35 = 56,000 credits a month. Lost payments come on top.

</details>

**4. Why does rule PA-01 not stop a claim for a scan of 31 July 2026?**

<details><summary>Answer</summary>

The rule starts on 1 August 2026, and it is compared with the date of the service. The claim is sent later, but the old rule still counts.

</details>

**5. Does the 7-day limit for standard requests count for each insurance plan in the US?**

<details><summary>Answer</summary>

No. The rule CMS-0057-F is for certain payers, such as Medicare Advantage plans and Medicaid programmes. Many private employer plans aren't directly included. State rules or contracts may set other limits. So store the limit for each plan.

</details>

## Key takeaways

- A claim is a long data chain. Most problems start **before** the care, at the front desk or the referral.
- **Rejected, denied and reduced** are three different things with three different repairs.
- Sort by reason first. In the story, one field made 56% of the work.
- Rules need a payer, a plan, an owner and dates. Compare them with the **service date**.
- Replay a new rule on old claims before you switch it on.
- Software proposes codes and shows evidence. **People decide**, and you measure errors in both directions.

## What next?

Next: [telehealth, monitors and connected devices](#hc-devices), where the data comes from the patient's home.

Go deeper on this site:

- [How money actually moves](#fin-payments): the bank side of a payment
- [The dual-write trap and the outbox](#messaging-outbox): how a claim is stored and sent exactly as planned
- [Risk, fraud and guardrails](#fin-compliance): controls in another industry with strict rules

Questions for your own team:

- Which field do our users type twice, because two systems don't share it?
- Who reads the letters and release notes of our partners?

## Sources

- CMS, [Interoperability and Prior Authorization final rule, CMS-0057-F](https://www.cms.gov/newsroom/fact-sheets/cms-interoperability-and-prior-authorization-final-rule-cms-0057-f), and ASHA, [summary of the rule](https://www.asha.org/news/2024/cms-finalizes-a-new-prior-authorization-and-health-information-exchange-rule/), 2024: affected payers, 72 hours, 7 days, APIs from 2027
- US Federal Register, [proposed rule on prior authorisation for drugs, CMS-0062-P](https://www.federalregister.gov/documents/2026/04/14/2026-07205/medicare-and-medicaid-programs-patient-protection-and-affordable-care-act-interoperability-standards), April 2026
- US Federal Register, [standards for claims attachments, CMS-0053-F](https://www.govinfo.gov/content/pkg/FR-2026-03-24/html/2026-05676.htm), March 2026: compliance date 26 May 2028
- X12, [claim adjustment reason codes](https://x12.org/codes/claim-adjustment-reason-codes), read 2026: codes 16, 18, 27, 29, 45, 50, 197
- X12, [interpretation 1885](https://x12.org/resources/requests-for-interpretation/rfi-1885-5010-835-claim-status-4): when claim status 4 is right in the 835
- Experian Health, [State of Claims 2026](https://www.experian.com/blogs/healthcare/state-of-claims-2026/), November 2026: vendor survey of 204 people
- HHS Office of Inspector General, [physician relationships with payers](https://oig.hhs.gov/compliance/physician-education/i-physician-relationships-with-payers/): upcoding and correct records, and [fraud and abuse laws](https://oig.hhs.gov/compliance/physician-education/fraud-abuse-laws/): the False Claims Act
- US regulation, [42 CFR 401.305, returning overpayments](https://www.govinfo.gov/content/pkg/CFR-2025-title42-vol2/xml/CFR-2025-title42-vol2-sec401-305.xml), edition of 2025: 60 days, and the pause for an investigation
- HL7, [Da Vinci guide for CRD](https://hl7.org/fhir/us/davinci-crd/2.2.1/en/burden.html): how CRD, DTR and PAS work together
- All hospital numbers, prices and claims are numbers of the story.
