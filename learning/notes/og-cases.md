---
title: Ch 13 · Nine cases to decide
track: Oil and Gas Domain
date: 2026-12-24
summary: Six invented decisions at Banyan Gulf Energy and three public cases from official reports. For each one you get the facts, choose A, B or C, and then see what happened and what it teaches a software architect.
---

You have ten seconds. Your system must start in nine days, and four small parts are broken. The same four parts sit in a finished system that nobody needs for ten weeks. Do you take them?

Keep your answer in mind, it's case 1. You'll make six decisions like this, each with a wrong answer that sounds good. Then come three cases that really happened, told from the official reports.

## Learning objectives

After reading this page, you'll be able to:

- Decide with incomplete facts, and say which fact would change your mind
- Compare three good-looking options with simple numbers
- See when a green status is no longer true
- Name what a report found, and what one side only says
- Tell a case in an interview in two minutes, with respect

## In short

In most of these cases, nobody was lazy or careless. The wrong option looks sensible, because it saves time or keeps a promise. The better one often starts with a small, boring question: **is this still true?**

If you chose another letter than the team, compare the reasons. Yours may show a risk that the team didn't see.

## How to use a case

Choose a letter and say one reason aloud. Only then open the solution. These five steps help, also with your own cases.

```mermaid
flowchart TB
  A["1 · Known<br/>What did people know at that moment?"]
  B["2 · Unknown<br/>What did they only assume?"]
  C["3 · Decide<br/>Which option, and why?"]
  D["4 · Result<br/>What happened, with numbers?"]
  E["5 · Change<br/>What do we do in another way now?"]
  A --> B --> C --> D --> E
  E -.->|"next case"| A
```

Step 2 is the one that people skip. Most surprises live there.

Only time for one case? Take the question that you'd like to ask your own team.

| Case | The question | Chapter |
|---|---|---|
| 1 · The borrowed transmitters | May we take parts from a finished system? | [Completions](#og-completions) |
| 2 · Fifteen more minutes | The permit system is down. Who works on? | [Safety](#og-safety) |
| 3 · The code that didn't arrive | May a vendor in without the second factor? | [Control systems](#og-ot) |
| 4 · The factor that fell | The total is right. Is that enough? | [Production](#og-production) |
| 5 · Day 12 of the shutdown | Repair now, or later? | [Maintenance](#og-maintenance) |
| 6 · The machine that read old files | How much must a person check? | [Data platform](#og-data-platform) |
| 7 · Deepwater Horizon, 2010 | Two readings disagree | [Wells](#og-wells) |
| 8 · Buncefield, 2005 | The level stands still | [Pipelines and terminals](#og-pipelines) |
| 9 · Colonial Pipeline, 2021 | Can you run by hand? | [Control systems](#og-ot) |

> **Limit:** a case gives you questions, not rules. At a real site, its procedures count, and qualified people decide about safety and pressure equipment.

## Six cases from Banyan

All people, places and numbers in these six cases are invented.

### Case 1: The borrowed transmitters

**The situation.** Lagoon Train 2 is in commissioning. In nine days, the fuel gas system must start. All later systems wait for it. Then the team finds water inside four pressure transmitters. A transmitter is a sensor that sends its value as a signal. They are dead, and new ones need seven weeks.

Amit finds four of the same model on the other side of the plant. They sit in subsystem 77-03, water treatment. 77-03 has had its **mechanical completion certificate** for three weeks. This paper says that it's built and tested as designed. Nobody needs 77-03 for the next ten weeks.

"Perfect," says Amit. "We borrow them."

"You borrow nothing," says the contractor's site manager. "We're paid for finished systems. That one is finished, and I want it to stay finished."

Robert, the completions manager, looks at both. Robert has promised fuel gas in nine days.

**The numbers:**

- Waiting for new parts: 49 days, so the start is 40 days late
- Each day of delay costs 90,000 story credits, so 40 days are 3.6 million
- Moving four transmitters takes two days

**You decide.**

- **A.** Don't touch 77-03. A certified system stays closed, or a certificate means nothing.
- **B.** Borrow them as a registered loan. Suspend the certificate of 77-03 and reopen the check sheets of the four tags.
- **C.** Borrow them and write four punch items (open points on a list) for 77-03. The certificate stays, because the parts come back anyway.

<details><summary>What the team chose, and why</summary>

**The team chose B.**

A is honest, and the contractor likes it. But it costs 3.6 million credits to protect a system that nobody needs now.

C is the tempting one, and nothing seems hidden. But then the certificate says "complete", and four instruments are missing. Everybody who trusts the green status, now or in six weeks, is wrong. The next team may put pressure on open connections. By Banyan's own rule, a missing instrument is a punch item of category A, and with an open A item no certificate is allowed.

With B, both systems tell the truth. The four open connections in 77-03 were closed with tested plugs and got a tag. Robert signed the loan. The software did four things:

1. The certificate of 77-03 changed to "suspended", with the reason and the date.
2. Eight check sheets were opened again, two for each tag.
3. The serial numbers moved to the new places, with dates.
4. A loan record named an owner and the gate that it blocks: no pressure and no start in 77-03 before the four parts are back and tested.

**What happened.** An instrument engineer compared the data sheets first. Material and approval for areas with gas were right. But two of the four had the wrong pressure range, so the workshop set and tested them again. The team also searched for the way in for the water, and checked the other transmitters nearby. Fuel gas started on the planned day. The new parts arrived in week seven, and 77-03 got version 2 of its certificate in week eight.

**What still isn't perfect.** The contractor complained, because its number of certificates went down by one. So the rule now says: if the owner borrows, the payment stays. A walk through the site then found three older loans that nobody had written down.

**Lesson:** a status is a statement about today. If the thing behind it changes, the status must change too, also when it was signed.

</details>

### Case 2: Fifteen more minutes

**The situation.** It's 10:20 at the existing Lagoon plant. A power fault stops the server of the electronic permit system. A **permit** is the written permission for one dangerous job. Linda, head of process safety, has a rule for this day:

- Jobs with high risk stop at once. Nine jobs did.
- Other jobs may go on for 60 minutes, because each holder has a paper copy.
- After 60 minutes, everything stops until the paper process is running.

Now it's 11:20. The 60 minutes are over. IT has said "fifteen more minutes" for the third time.

**The numbers:**

- The last snapshot is from 10:00 and shows 38 permits that aren't closed
- By this list, 29 jobs are still working, with 58 people
- One hour of standing still costs 58 working hours

"They've got their papers," says John, the operations director. "Nothing changes in fifteen minutes. And if we stop, every crew loses its morning."

The IT person on the phone sounds sure this time. Linda looks at the clock.

**You decide.**

- **A.** Stop the 29 jobs now and make them safe. Count all open permits on site before anybody starts again.
- **B.** Give IT the last fifteen minutes. The jobs are low risk, and the papers are valid.
- **C.** Print the 38 permits from the 10:00 snapshot and continue on paper at once.

<details><summary>What the team chose, and why</summary>

**40 open permits, not 38.** That was the result of the count, because the team chose A.

"Stop" didn't mean "drop everything and leave". A load on a crane was put down first, and the crews closed the pipes that they had opened. All locks and isolations stayed in place. Then teams walked the areas and counted with radios for 50 minutes.

Two new jobs had started after 10:00. And one job had changed from live to suspended. Its mechanics had left, and a pipe was still open behind a temporary cover. The snapshot showed people at work there.

With C, the prepared paper process, they would have started from this wrong picture. It was 80 minutes old. And B? It was the third time for the same fifteen minutes. A paper copy shows only its own job. It doesn't show a new job next to it.

At 12:15, work started again on paper, after a fresh check at each job. That was 55 minutes for 58 people, about 53 hours. The server came back at 13:00, and not at 11:35.

**What they changed.** The system now saves a snapshot after each change of state, not once an hour. The local copy has its own power. And twice a year, Linda's team pulls the plug on purpose.

"You stopped us for nothing," said one mechanic at lunch. "For one open pipe," said Linda. "And today it was quiet there. That was luck, not planning."

**Lesson:** decide the limit before the bad day, and then respect it. And a snapshot is history. Someone must look at the present.

</details>

> **Mini-challenge:** you design the snapshot. Which three facts must stand on top of each printed page?

<details><summary>Answer</summary>

The time of the data, not the time of printing. The number of open permits, so that people can compare it with a count. And a sentence that says what isn't in it, for example "changes after 10:00 are missing".

</details>

### Case 3: The code that didn't arrive

**The situation.** It's 02:40 at Lagoon. One of the two generators has stopped with a fault in its controller. The plant now runs on the other one. If that one stops too, all gas production stops.

The vendor's engineer can help from far away, through the access gateway. But the gateway asks for a second factor, a code on the phone. Tonight, the mobile network has a fault. No code arrives.

David, who leads the control systems, has the vendor on the plant's fixed line. "I know the voice," says David. "It's the same engineer as last month. In 40 minutes we could all sleep again."

**The numbers:**

- With remote access, the vendor needs about 40 minutes
- With a technician on site and a phone call, about three hours
- A complete stop would cost 120 million standard cubic feet of gas a day

**You decide.**

- **A.** Switch off the second factor for this vendor for two hours. David watches the session and records it.
- **B.** Wait for the morning, until the codes work again. No exception to a security rule.
- **C.** No remote session. The technician on site reads the values and does the steps. The vendor guides by phone, after a call back to the number in the contract.

<details><summary>What the team chose, and why</summary>

**The team chose C.**

A is what many good engineers would do. It has a time limit, a watcher and a recording. But look at it from outside. It's night, it's urgent, the second factor "doesn't work", and somebody asks for an exception. An attacker would build exactly this scene.

A known voice is no proof any more, because voices can be copied. And Sanjay, the security engineer, asked one more question on the phone. "Which switch do you mean, David? This one isn't for one vendor. It's for all of them."

B protects the rule and forgets the plant. Hours on one generator are a real risk too.

**The rest of the night.** The control room first prepared for the worst case, a stop of the second generator. David called the vendor back on the number in the contract. It was the right person. The technician didn't work alone, and touched nothing without a yes from the control room. The technician read 22 values aloud and sent two log files through the file check in the buffer network. One value was written down wrongly, and this cost 25 minutes. At 05:50 the cause was clear: a broken temperature sensor. The day shift replaced it with a permit, and the generator ran at 09:30.

**What they changed.** The vendor's named engineers now have hardware keys as a second factor. These work without a mobile network. Two more keys, for Banyan's own people on call, lie in a sealed box in the control room. Sanjay tests this way every three months. For steps that need a change in the controller, a change request is needed also at night.

And there's now a form with the 22 values, their units and their normal range.

**Lesson:** the emergency way is a part of the design. If you don't build and test it, somebody will invent one at 02:40.

</details>

### Case 4: The factor that fell

**The situation.** Platform B at Heron has 14 wells. Their oil flows together into one meter. So each day, the measured total is shared between the wells. The **allocation factor** is the measured total divided by the sum of what the wells should have made. It's a health check: a value near its normal level is good.

For months, the factor was 0.94. In the last five days it fell to 0.88. The export meter was tested last week, and it's fine.

**The numbers:**

- The wells should make 21,000 barrels a day, from their last tests
- Before: 19,740 measured. Now: 18,480
- So 1,260 barrels a day are missing
- One test separator can test one well a day

Amit looks at the contract. "All wells at Heron have the same owners with the same shares. So if we share the total in a wrong way, no partner loses money. Right?"

"Right," says Sarah, the hydrocarbon accountant.

Mary, the production manager, has other plans for the test separator this week. "Give me one good reason to change them," says Mary.

**You decide.**

- **A.** Let the factor do its job. The total is right, and the partners get the right shares.
- **B.** Look at pressure and temperature of each well, pick the three most unusual ones and test these first. Mark the days as provisional.
- **C.** Test all 14 wells again, one a day, in a fixed order. It's complete and fair.

<details><summary>What the team chose, and why</summary>

If you chose A, you were right about the money. That's what makes A dangerous. Allocation has a second user: Mary's engineers decide with these numbers which well to repair. With A, the loss disappears into all 14 wells, and nobody acts.

So **the team chose B**. C finds the answer too, but perhaps only on day 14.

**What happened.** Sarah first checked the simple things: the open hours of each well and the typed values. They were right. Three wells had an unusual trend, so Mary gave up the plan. On the second day, the test of Heron 9 showed the reason.

| Heron 9 | Old test | New test |
|---|---|---|
| Liquid a day | 3,000 | 3,000 |
| Water in the liquid | 20% | 62% |
| Oil a day | 2,400 | 1,140 |

The difference is 1,260 barrels, exactly the missing part. Water had found a way into the well. With the new test, the wells should make 19,740. The factor is 18,480 ÷ 19,740 = 0.936, so it's back at its normal level.

With option A, Heron 9 would still show 2,400 × 0.88 = 2,112 barrels a day. The truth is about 1,067. And each normal well would look 6% worse than it is.

The engineers now let Heron 9 flow less. This made room in the water treatment for other wells, and brought back about 400 barrels a day.

**Don't expect it so clean.** The numbers fit exactly, because it's a story. In real life, two wells often change a little, and the meter too. That's why "provisional" stayed on the days until all three tests were done.

**Lesson:** one number can be right for one user and wrong for another. Before you say "it doesn't matter", ask who else reads it.

</details>

### Case 5: Day 12 of the shutdown

**The situation.** The old Lagoon plant is in its planned shutdown of 28 days. On day 12, people open a large pressure vessel and measure the wall. James, the maintenance manager, gets a bad message: the wall is thinner than expected.

**The numbers:**

- Six years ago: 16.1 mm. Today: 13.1 mm. So the loss is 0.5 mm a year
- Smallest allowed wall at normal pressure: 12.5 mm
- Remaining life: (13.1 − 12.5) ÷ 0.5 = **1.2 years**
- The next planned shutdown is in four years
- The plant sends 120 million standard cubic feet of gas a day

John has promised the date of the restart to the national grid. "Fourteen months of life," says John. "So we've got time, haven't we?"

**You decide.**

- **A.** Repair now. The restart is about five days late.
- **B.** Restart on time with lower pressure. At 15% less pressure, 10.6 mm are enough, so the wall lasts five years. But the plant loses 8% of its capacity.
- **C.** Restart on time with full pressure. Measure every three months, order the parts, and plan an extra stop of nine days in about a year.

<details><summary>What the team chose, and why</summary>

**The team chose A.** A qualified inspector and the pressure vessel engineer decided if the vessel may run, and how. This isn't a decision for John, for the planner or for software. These sums were on the table:

| Option | Gas that isn't delivered, million standard cubic feet |
|---|---|
| A. Repair now | 5 × 120 = 600 |
| B. Lower pressure for four years | 8% × 120 × 1,460 days = 14,016 |
| C. Extra stop of nine days next year | 9 × 120 = 1,080 |

C is the tempting one, because the promise to the grid stays. It even has regular checks. But the speed of 0.5 mm is only an average of six years. Nobody knew *why* the wall got thinner. If the speed has grown, 1.2 years can be much less.

B is safer than C, and it can be a good bridge for some months if parts are missing. But lower pressure is a formal change: new calculation, safety valves set lower, approval. And the five years come from the same uncertain speed. A common rule says: measure again after half of the remaining life at the latest. That's 2.5 years, long before the next shutdown.

**The call.** On day 13, John called the grid operator with a new date and one clear reason. The repair took six days, not five, with a pressure test at the end. So the loss was 720. During the work, the team found the cause: a broken plate at the inlet sent the gas stream directly against the wall. With B or C, the plate would have stayed broken for a year or longer.

**What it means for software.** The old measurement existed, but its position was only described as "north side". The first new measurement was 40 cm away from it, and it looked healthy. So now each point has a drawing, a photo and a number on the steel.

**What John would do differently.** The grid operator asked for compensation, and the talks took months. "I'd choose A again," says John. "But I'd never again promise a date before the vessel is open."

**Lesson:** a remaining life is a sum with an assumption inside. Ask for the cause before you trust the speed.

</details>

> **Mini-challenge:** in case 5, the wall loss of the last year was really 1.0 mm, not 0.5. How long would the vessel last at normal pressure?

<details><summary>Answer</summary>

(13.1 − 12.5) ÷ 1.0 = 0.6 years, so about seven months. The extra stop "in about a year" would come too late. That's why the average speed alone wasn't enough.

</details>

### Case 6: The machine that read old files

**The situation.** Banyan has 251 wellbores. Their history sits in 6,400 old files, many of them scans from paper. Emma, the drilling engineer, needs 14 values for each wellbore. Four of these are **barrier values**. They say how the well is closed against the pressure below, for example the depth of a cement plug.

Nikhil has built an AI reader. It finds the values and shows how sure it is.

**The numbers:** the reader must deliver 251 × 14 = 3,514 values. Before the start, people checked a test of 200 values.

| Kind | Tested | Wrong | Right |
|---|---|---|---|
| Barrier values | 57 | 7 | 87.7% |
| Other values | 143 | 5 | 96.5% |
| **All** | **200** | **12** | **94%** |

Of the 12 wrong values, five had a confidence above 0.95. Reading everything by hand takes about three hours for each wellbore.

"94%, on scans from paper!" says Nikhil. "Let it run tonight, and you have your list tomorrow."

Emma wants that list. But it also says which wells are safely closed.

**You decide.**

- **A.** Load each value with a confidence above 0.95, and let people check the rest.
- **B.** Don't use the reader. People read all files, because this is about safety.
- **C.** People check all barrier values against the page. For the other values, they check a sample of 10%. Everything unchecked gets a mark.

<details><summary>What the team chose, and why</summary>

**The team chose C.**

A is the standard answer in many AI projects. But five of 12 errors would pass without a look, and some of them would be barrier values. The model is sometimes very sure and wrong. B feels safe. It costs 251 × 3 = 753 hours, almost 19 weeks for one person. And tired people make mistakes too.

The effort for C is small, because the reader shows the page for each value. A check takes about four minutes. The person also looks if the page belongs to this wellbore, and if a newer report exists.

- Barrier values: 251 × 4 = 1,004 values, about 67 hours
- Sample of the others: 251 of 2,510 values, about 17 hours
- Together **84 hours in place of 753**

**What happened.** The check needed 97 hours, because some scans were hard to read. Of the 1,004 barrier values, 119 were wrong. That's 11.9%, very near to the test. Nine of them were feet that the reader took for metres. For two closed wells, no file proved the depth of the plug. That was the most important result, and no accuracy number had promised it. Emma opened a review for both.

**What Emma still worries about.** In the unchecked rest, probably 3 to 4% of the values are wrong, if the test was typical. An old file can be wrong too. They carry the mark "read by AI, not checked", and no safety decision may use them.

**Lesson:** don't ask "how good is the model?" Ask "what happens when this value is wrong?" Then spend the time of your people there.

</details>

## Three public cases

These events really happened. In two of them, people died or were hurt. We look at systems and information, not at the guilt of single persons. The details come from the official documents in the sources.

### Case 7: Deepwater Horizon, a test that was believed

**What happened.** On 20 April 2010, the drilling rig Deepwater Horizon lost control of the Macondo well in the Gulf of Mexico. Oil and gas reached the rig and caught fire. **Eleven people died, and 17 were injured.** The rig sank, and the sea and the coast were badly damaged.

**The test.** The crew was closing the well for a time. Cement at the bottom should hold back the oil and gas. To prove it, they did a **negative pressure test**. You lower the pressure above the cement on purpose. If the cement holds, nothing flows and no pressure builds up.

Two pipes led to the same space. The National Commission, which investigated for the US president, reports these readings:

- The drill pipe rose to 1,400 psi and stayed there
- The other pipe, called the kill line, was at 0 psi and showed no flow for 30 minutes

Both pipes should have shown the same pressure. On the rig, an explanation for the 1,400 psi was discussed, called the "bladder effect". The test was accepted. The Commission writes that no such effect could explain this pressure. It came from a leak into the well.

**What the reports found.** The US Chemical Safety Board (CSB) writes that people of BP, the operator, and Transocean, the owner of the rig, misinterpreted the test. So they believed that the oil and gas zone was sealed. Then they removed the heavy drilling mud, which also held back the pressure. The oil and gas flowed for almost an hour without being detected. Transocean saw one point in another way: it said that its people weren't responsible for interpreting the test.

Both reports look at the conditions too. The Commission found no standard procedure for this test, not in the rules and not in the two companies. People had no formal training in it either. According to the CSB, BP's written instructions reached the crew only on the same afternoon.

Follow the dotted arrows. They show how one test, wrongly believed, took away a second barrier.

```mermaid
flowchart TB
  A["Oil and gas zone<br/>high pressure"] --> B["Barrier 1<br/>cement at the bottom"]
  B --> C["Barrier 2<br/>heavy mud"]
  C --> D["Barrier 3<br/>blowout preventer, must be closed in time"]
  D --> E["Rig and people"]
  T["Negative pressure test<br/>two readings disagree"] -.->|"believed to prove"| B
  T -.->|"so it was removed"| C
```

- Barrier 1 had failed, but people believed in it.
- So barrier 2 was removed. Then only barrier 3 was left, and it needed people to see the danger in time. According to the CSB, an automatic emergency system later tried to close the well, without success.

**You decide.** Your system shows two sensors for the same pressure. One says 0, the other says 1,400. The value 0 fits the plan. What does the screen show?

<details><summary>Answer</summary>

It shows both values, side by side, and the state "not proved". It must not show an average, and it must not choose the value that fits. Next to it stands the rule that was written before the test: which result means "pass", and who must agree if the readings differ.

</details>

**Lesson for you:** write down what "pass" means before the test starts. If two signals disagree, the disagreement is the result. The same is true for a load test, a data migration or a restore test.

### Case 8: Buncefield, the level that stood still

**What happened.** On the night of 10 December 2005, petrol flowed through a pipeline into Tank 912 at the Buncefield oil depot in the UK. The tank overflowed. A cloud of vapour formed and exploded in the early morning. **Nobody died, but more than 40 people were injured.** The fire reached more than 20 tanks, and polluted liquid got into the groundwater.

The authorities that supervise such sites wrote this time line in their report. Between the second and the third row lie about two and a half hours.

| Time | What happened |
|---|---|
| 18:50, 10 December | Petrol starts to flow into Tank 912 |
| 03:05, 11 December | The level on the screen stops rising. The real level goes on |
| By 05:37 | Petrol flows out of the vents in the roof |
| 06:01 | The fire alarm button is pressed. The explosion follows almost at once |

**Two protections, both blind.** The tank had a gauge with three alarms. But all three used the reading of the stuck gauge, so they stayed silent. A separate high-level switch should close the valves. It didn't work either. It needed a padlock to hold a test lever in the right position. The supplier hadn't made clear how important this lock was, so it was never fitted.

**What was behind it.** The report looks far beyond the two devices:

- The gauge had stuck **14 times** in about three months. This wasn't in the defect log, and the operations manager didn't know how often it happened.
- One screen showed the tanks in windows on top of each other. That night, Tank 912 was at or near the back.
- A red "stop" button on the screen had never been connected. Some supervisors didn't know that.
- Staff worked long hours, and the site had little control over two of its three pipelines.

**A small check.** The report says that later versions of the gauge system could raise an alarm when level and filling data don't fit. This Python function shows the idea.

```python
def level_is_suspicious(levels_mm, inflow_m3h, minutes=10, min_rise_mm=2):
    """levels_mm: one value per minute. True means: flow comes in, level stands still."""
    if inflow_m3h <= 0 or len(levels_mm) <= minutes:
        return False
    return levels_mm[-1] - levels_mm[-1 - minutes] < min_rise_mm

rising = [9000 + 3 * m for m in range(20)]
assert level_is_suspicious(rising, 500) is False
assert level_is_suspicious([9000] * 20, 500) is True    # stuck gauge
assert level_is_suspicious([9000] * 20, 0) is False     # nothing flows in
```

- From the stuck reading to the overflow, 152 minutes passed. A check after 10 minutes leaves more than two hours to act.
- The values here are examples. For a real tank, the control and safety engineers choose them.
- This check helps the operator. It doesn't replace the independent switch.

**Lesson for you:** a value that doesn't move isn't always a calm value. Look for data that should change and doesn't. And if people repair the same small fault again and again, make this visible. Fourteen quick fixes are one big message.

### Case 9: Colonial Pipeline, can you run by hand?

**What happened.** On 7 May 2021, Colonial Pipeline found ransomware in its office IT. This software locks data and asks for money. The company stopped its whole pipeline system of about 5,500 miles, so that the attack couldn't reach the control systems. [The chapter on control systems](#og-ot) describes the way in. Here we look at the way back.

**Restarting.** The head of the company told the US Senate that the backups were good, but going through them still took days. The team also discussed running the pipeline by hand. They did this for small parts. For the whole system, it seemed quicker to repair the IT. The Senate also heard that people with experience in manual operation are getting older and retire.

According to the US pipeline safety agency PHMSA, the first parts started again on 9 May. The full system followed on 12 May. Some other official pages name 12 May as the beginning of the restart.

**What the agency said, and how it ended.** PHMSA had inspected the control rooms already in 2020, before the attack, and again in autumn 2021. In May 2022 it published a notice with *alleged* violations. The largest point: the company had not tested its internal communication plan for manual operation in all control rooms, each year. PHMSA said that this added to the risks and delays of the restart.

The company saw it in another way. It believed that a test in one control room was enough, because all of them use the same plan. In September 2023, both sides signed an agreement:

- The company neither admitted nor denied this point. But to settle, it accepted that PHMSA records a violation
- It agreed to pay 948,400 US dollars for all points together
- It tested the plan in each of its control rooms in 2022, and promised to do so every year
- PHMSA stated that it doesn't say the company caused the attack
- The company denied that it had left out the tests on purpose

So say "PHMSA alleged it, and they settled without admitting it". Don't say "they were found guilty". And don't say "nothing was found".

**You decide.** Your client has an excellent plan for manual operation, 40 pages long. Nobody has ever tried it. The client asks you what to buy first. What do you say?

<details><summary>Answer</summary>

Nothing yet. First, spend one morning on a drill at one site. Switch off the screens in an agreed and safe way, or play it at a table. Ask people to do the first hour with radio and paper. You'll learn which phone numbers are wrong, which valve needs three people and which data is only in the office network. After that, you know what to buy.

</details>

**Lesson for you:** a backup and a plan are promises. A drill is a proof. Design systems so that people can work without them for some days, and practise it. A good place to start is [incident command](#sre-incident-command).

## What the nine cases share

In each case, something looked fine. Cover the third column and look for the question yourself. Then take one of them into your next design review.

| Case | What looked fine | The question that helps |
|---|---|---|
| 1 | A signed certificate | What must happen to the status when a part is taken away? |
| 2 | A clean printed list | How old is this, and what isn't in it? |
| 3 | A known voice | Which safe way still works when the normal one fails? |
| 4 | A correct total | Who else decides with the details? |
| 5 | More than a year of life | Do we know the cause, or only the speed? |
| 6 | 94% right | What happens when one of the others is wrong? |
| 7 | One good reading | What does the second signal say? |
| 8 | A calm level | Should this value be moving? |
| 9 | A written plan | When did we last try it? |

### A case sheet that you can copy

One page for each case from your own work is enough. Here is case 2.

```text
CASE SHEET (one page)
Known:        permit server down since 10:20, snapshot of 10:00, rule with 60 minutes
Assumed:      nothing changed after 10:00; IT needs 15 minutes
Decision:     stop 29 jobs at 11:20, count on site, go to paper
Result:       40 open permits, not 38; work again at 12:15; server back at 13:00
Cost:         about 53 working hours
Not perfect:  one open pipe was found by the count, not by a system
One change:   snapshot after each change of state; a drill twice a year
Owner, date:  Linda and David, before the end of next month
```

- "Assumed" is the most valuable line. Write it before you know the end.
- The sheet has no names of guilty people, because then nobody would fill it in.

## Say it in an interview

**1. "Tell me about a decision where the quick way was wrong."**

> "First a case that I studied, not my own project. A team needed four parts quickly and wanted to take them from a finished area. The quick way was to leave the certificate green and write a note. But a green status is a promise to people who don't read notes. In the case, the team suspended the certificate, opened the tests of these parts again and recorded the loan with an owner. The start was still on time. I took a rule from it: if the thing behind a status changes, the status changes on the same day, also when somebody has signed it. Now an example from my own work: [your example]."

Put your own true example here: a green light in your project that was no longer true. If you don't have one, say so, and stop after the rule.

**2. "What did you learn from a big accident in this industry?"**

> "I studied the case of Buncefield in 2005, where a petrol tank overflowed. The level gauge had stuck, and its three alarms used the same reading, so all were silent. The official report says that this gauge had stuck 14 times in about three months, and it wasn't in the defect log. For me as an architect, there are two lessons. First, protections must be independent, or one fault removes all of them. Second, I look for values that should move and don't. More than 40 people were injured there, so I speak about it with respect. The report looks at the whole system, not at one person."

Put your own example here: a small fault in your system that came back again and again.

**3. "How do you decide what an AI may do without a check?"**

> "I start with the damage and not with the accuracy. If a value is wrong, what happens? For old well files, a wrong plug depth can lead to a dangerous decision, so a person checks each one against the page. A wrong year of drilling is less important, so a sample is enough. I also don't trust the confidence of the model alone. I measure how often it's sure and wrong. I studied a training case with invented numbers: there, people worked about 100 hours and not 750, and they worked where it mattered. And everything unchecked stays visible as unchecked."

Put your own example here: a place where you kept a person in the process, and the reason.

## Check your understanding

**1. In case 1, why isn't a punch item enough?**

<details><summary>Answer</summary>

The certificate would still say that 77-03 is complete. People and other systems trust the status and may not read the list. So the status itself must change.

</details>

**2. In case 4, the partners' shares were right with every option. Why was it still worth finding the well?**

<details><summary>Answer</summary>

Engineers use the values of each well to decide about repairs. With a wrong split, the real problem disappears in 14 wells, and nobody acts.

</details>

**3. At Buncefield, the tank had three alarms and a switch. Why wasn't this four protections?**

<details><summary>Answer</summary>

The three alarms used one gauge, so one fault silenced all of them. That's one protection, not three. The switch was independent, but it didn't work, and this wasn't known.

</details>

**4. What can you safely say about Colonial Pipeline and the agency PHMSA?**

<details><summary>Answer</summary>

PHMSA alleged that the plan for manual operation wasn't tested in all control rooms. The company neither admitted nor denied it. In the agreement of 2023, it accepted a recorded violation to settle the case, and the company agreed to pay 948,400 US dollars for all points together.

</details>

## Key takeaways

- **A status is true only as long as the thing behind it doesn't change.**
- A limit that you move three times isn't a limit. Decide it before the bad day.
- Build and test the emergency way, or people will invent one at night.
- When two signals disagree, the disagreement is the result.
- A calm value can be a broken sensor. Compare it with something that must move with it.
- Spend human checks where a mistake hurts most, not where the model feels unsure.
- With real accidents: facts, sources, respect, and no guilty single person.

## What next?

- Next: [Interview · 40 questions on oil and gas](#og-interview)
- Go back to the map: [Start here](#og-story)
- Cases from software projects, with the same kind of decisions: [the case studies of NeemTree](#dl-cases)
- How a system goes on when one part fails: [rate limiting and fault tolerance](#sd-resilience)

Questions for your own team:

- Which green status in our system can become false without anybody changing it?
- Which plan do we have on paper that nobody has ever tried?

## Sources

- Case 7: US Chemical Safety Board, [Macondo investigation, executive summary](https://csb.gov/assets/1/20/20160412_Macondo_Full_Exec_Summary.pdf), 2016: people harmed, the misread test, the undetected flow, late instructions
- Case 7: National Commission on the BP Deepwater Horizon Oil Spill, [report to the President](https://www.govinfo.gov/content/pkg/GPO-OILCOMMISSION/pdf/GPO-OILCOMMISSION.pdf), January 2011: pressure readings, the "bladder effect", missing procedures and training, and what Transocean said
- Case 8: Competent Authority for major hazard sites, UK, [Buncefield: Why did it happen?](https://www.icheme.org/media/10706/buncefield-report.pdf), 2011: time line, gauge, switch, fault log, screens, work pressure
- Case 9: US Senate, [hearing on the Colonial Pipeline attack](https://www.govinfo.gov/content/pkg/CHRG-117shrg46569/html/CHRG-117shrg46569.htm), 8 June 2021: size, backups, manual operation
- Case 9: PHMSA, [notice of probable violation](https://primis.phmsa.dot.gov/enforcement-documents/32022026NOPV/32022026NOPV_PCP%20PCO_05052022_%2820-173062%29_text.pdf), 5 May 2022: allegations and dates of the restart
- Case 9: PHMSA, [consent agreement and order](https://primis.phmsa.dot.gov/enforcement-documents/32022026NOPV/32022026NOPV_Consent%20Agreement%20and%20Order_09012023_%2820-173062%29.pdf), 1 September 2023, and [case record](https://primis.phmsa.dot.gov/enforcement-data/case/32022026NOPV): no admission, recorded violation, amount, tests in 2022
- Cases 1 to 6 are invented. All their numbers are numbers of the story.
