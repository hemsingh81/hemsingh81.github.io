---
title: Ch 13 · Nine cases to decide
track: Health Domain
date: 2026-12-24
summary: Six invented decisions at Lantern Valley, where you choose between A, B and C before you read on, and three public cases from official reports and papers. Each case ends with one lesson for your own work.
---

A nurse scans a new package at the bed. The scanner says *Unknown product*. The wards need this medicine tonight, and a developer can make the scanner green in two minutes. Yes or no? You have ten seconds.

Both answers cost something, and you'll meet the package again in case 3. Six cases here are invented, and three are public. After them, you can decide under pressure with three short questions. And you can say why the wrong option looked so good.

## Learning objectives

After reading this page, you'll be able to:

- Decide between three reasonable options with facts from the ward, the pharmacy and the billing office
- Find the side effect of a technical repair before it reaches a patient
- Use an official accident report without blaming single people
- Read the numbers of an alert model like a careful buyer
- Write a one-page case sheet for your own team

## In short

The mistakes on this page aren't made by careless people. They come from a good idea that looks at one side only. The software is right, and the nurse gets a wrong green light. The message queue is right, and a patient gets a text about a visit that was cancelled.

So use the same three questions in each case. **Who gets hurt if this is wrong? Who would notice, and when? Can we take it back?** An option that you can't take back needs much more proof than one that you can.

## How to work with these cases

Read the situation, choose A, B or C, and say your reason aloud. Only then open the answer. If you're stuck, walk through this diagram. It has two exits: try it small, or ask the owner.

```mermaid
flowchart TB
  A["Read the facts"] --> B{"Could a patient<br/>be harmed?"}
  B -->|"yes"| C["Make it safe today<br/>small, simple, by hand if needed"]
  B -->|"no"| D["Take the time to measure"]
  C --> E{"Who would notice<br/>if you are wrong?"}
  D --> E
  E -->|"nobody"| F["Add a check first"]
  E -->|"a named person"| G{"Can you take it back?"}
  F --> G
  G -->|"yes"| H["Try it small, measure"]
  G -->|"no"| I["Ask the owner,<br/>get it in writing"]
```

- The first question is always about the patient, also in a billing case.
- "Nobody would notice" is the most dangerous answer. Then even a small error can live for months. In case 5, one does.

Short of time? Begin with case 3. The right column names the chapter that teaches the skill. The people and numbers of cases 1 to 6 are invented (numbers of the story).

| Case | Topic | Chapter |
|---|---|---|
| 1 · The blood test that never ends | Orders | [One patient's way](#hc-journey) |
| 2 · 46,000 messages after a weekend | Exchange with a partner | [HL7, FHIR and the engine](#hc-interop) |
| 3 · The new package from another maker | Medicines | [Medicines and decision support](#hc-medication) |
| 4 · 120,000 notes for research | Privacy | [Privacy, consent and security](#hc-privacy) |
| 5 · Paid twice | Claims | [Coding, claims and denials](#hc-claims) |
| 6 · The very friendly answer | AI in care | [AI in care](#hc-ai) |
| 7 · Therac-25 | Safety of device software | [Connected devices](#hc-devices) |
| 8 · The attack on Ireland's health service | Ransomware | [Going live and downtime](#hc-golive) |
| 9 · A sepsis model, tested from outside | Prediction | [AI in care](#hc-ai) |

> **Limit:** one case is an example, not a proof. Use it to find a question for your own hospital, not a rule.

## Six cases from Lantern Valley

### Case 1: The blood test that never ends

**The situation.** Shyam has been at Riverside for nine days. Every morning at five, somebody wakes Shyam and takes blood. On day nine Shyam asks Emma, the head nurse: "What are you looking for? You must have found it by now."

Emma looks it up. On day one, a doctor ordered a blood test "every morning". The order has no end. Four doctors have worked on this ward since then. Each of them thought that somebody else still needed it.

**The numbers.** On a normal morning, 290 patients at Riverside have blood taken because of a repeating order. Dr Sarah and two colleagues look at 300 of these tests. In 96 cases, nobody opened the result in time to use it, or the test had no reason any more. That's 32%. Each blood draw takes about 6 minutes.

Emma wants the 6 minutes back, 290 times a morning. Shyam wants to sleep. And the doctors want one thing: no missing result when they need it.

**You decide.**

- **A.** The system ends each repeating order after three days. It's simple, and doctors can order again. It works from tonight, and Shyam can sleep.
- **B.** The system shows a window from day three: "This test has run for three days. Do you want to go on?" It takes nothing away and costs one click.
- **C.** Each repeating order needs an end or a reason. On day three, it's on the list for the daily ward round: go on or stop? Without an answer, the test goes on, and a nurse asks. The round is already too long.

<details><summary>Our answer</summary>

**C.** The doctors decide in the ward round, where the whole team talks about the patient. So the question comes at the right time and to the right people.

**Why A is tempting.** It's one line of code, and most of these tests really can stop. But some must not. Some medicines, for example, are only safe with regular blood tests. If the system ends an order **silently**, a needed result is missing, and nobody sees what isn't there. An automatic stop can be right for some orders, with a clear message before it happens. It's a clinical decision for each type of test.

**Why B is tempting.** It asks before it acts. But the window opens when a doctor wants to do something else, perhaps for another patient. Lantern Valley already knows what happens then: the window is clicked away.

</details>

**What happened.** After eight weeks, 205 patients had a repeating test each morning, down from 290. That's 29% fewer. The morning shift won 85 × 6 = 510 minutes, or 8.5 hours. In a new sample of 300 tests, 39 had no use (13%).

The team also looked at the other direction. They checked 200 stopped orders. In 3 cases, a doctor ordered the test again on the same day. No treatment was late.

Emma still isn't happy with Sundays. The ward round is short then, more questions stay open, and the number of tests fell by only 12%.

**Lesson:** a repeating action needs an end and an owner. And if software takes something away, it must say so.

### Case 2: 46,000 messages after a weekend

**The situation.** CarePetal, the partner with the app for clinics, had a failure from Friday 18:00 to Monday 06:00. That's 60 hours. The interface engine of Lantern Valley kept every message for CarePetal. Now 46,000 are waiting: 31,000 about appointments, 9,000 about results and 6,000 about patient data.

At 06:10, CarePetal's engineer calls David, head of integration. "We're back. Send everything. We're built for this." The first clinics open at 08:00. David's hand is already on the button.

Rohan asks: "What does the app do when it gets a message about an appointment?"

"It sends a text to the patient," says the engineer. Then it's quiet on the line.

**You decide.**

- **A.** Replay all messages in the right order, but marked as "replay", with the original time. The app stores them and sends nothing to patients. Then compare both systems, and only after that send one correct message where it's needed. It takes the whole morning.
- **B.** Forget the 46,000. Send one fresh copy of all current appointments and results. It's faster and has no old messages.
- **C.** Send everything as normal, in the right order. The app can handle each message, the end state will be correct, and it's done before the clinics open.

<details><summary>Our answer</summary>

**A.** The data needs every event. The patients need only the final truth. So the replay must separate **storing** from **acting**.

**Why C is tempting.** Technically it's correct. In the end, the app shows the right data. But on the way, a patient gets "Your visit is booked", then "Your visit has moved", then "Your visit is cancelled", all in one minute and all about last Saturday.

**Why B is tempting.** A fresh copy is a good repair for many systems. But it shows only what exists **now**. A cancelled appointment isn't in the copy, so the app may keep it for ever. A corrected result arrives without the sign that it was corrected. If you choose this way, you need a second step that removes what no longer exists.

**What all three options forget.** 9,000 results are in this queue, and some can be urgent. They can't wait for any replay. A person must check the urgent ones first and call the clinics.

</details>

In this diagram, look for the first moment when a patient hears something. It's almost the last step.

```mermaid
sequenceDiagram
  participant E as Interface engine
  participant P as CarePetal app
  participant D as Comparison job
  participant G as Patients
  E->>P: Replay mode on, texts are off
  E->>P: 46,000 messages, original time, in order
  P-->>E: Each one stored
  D->>E: List of all current appointments
  D->>P: Same list from the app
  D-->>P: Differences to repair
  P->>G: One message for each patient who needs it
  E->>P: Replay mode off
```

**What happened.** The laboratory had phoned each critical result during the weekend. At 06:30, David's team compared that phone list with the queue, and nothing was missing. Then they tried the replay on a copy of the app. It would have sent 7,900 texts, and 2,300 of them were about past or cancelled visits. In the real run, 4,100 patients got one text each. The comparison of 12,400 open appointments found 38 differences. Most came from changes that a clinic had made in the app just before the failure.

The price was the morning. The work took until 11:30, and the clinics had to use the hospital's own screen to see appointments. Then David asked the six other partners: "Can you store without acting?" Six times, the answer was: not yet.

**Lesson:** before a replay, ask what each message **does**, not only what it says.

### Case 3: The new package from another maker

**The situation.** Medicine B can't be delivered at the moment. This happens often in hospitals. Robert, the pharmacist, finds another maker. 1,200 packages arrive on Tuesday at 15:00. There's one difference: the new product has another strength, so the same amount of liquid contains more medicine.

At 18:20, the first nurse scans it at the bed. The scanner says: *Unknown product*. The nurse calls the pharmacy. At 21:00 there are 38 such calls. The wards need the medicine tonight.

Amit, senior developer, has the drug table open. "I can add the new bar code to the old product. Two minutes. Then it scans green everywhere."

**You decide.**

- **A.** Switch off the bar-code check for medicine B tonight. The nurses check with a second person, until the table is ready. No ward has to wait.
- **B.** Create a new product with its own strength. The pharmacy puts its own label on each package. Until a package is labelled, it doesn't leave the pharmacy. The most urgent wards come first, and the last ones wait until morning.
- **C.** Add the new bar code to the old product now, as Amit says, and repair the table tomorrow. The calls stop, and every ward has its medicine tonight.

<details><summary>Our answer</summary>

**B.** The scanner is right. It says "I don't know this", and that's exactly its job. The new package needs its own truth: name, strength, code. A second pharmacist checks the new entry and the first label, because one error here would be on 1,200 packages.

**What B still needs.** Some packages are already on the wards. They go back to the pharmacy tonight. And the amount to give changes with the strength. So the pharmacy also checks each open order for medicine B.

**Why C is tempting.** All calls stop in two minutes. But then the scanner shows green and the screen shows the **old strength**. The nurse gets a confirmation for something that's wrong. A check that says "unknown" is annoying. A check that says "yes" to a wrong fact is dangerous.

**Why A is tempting.** It's honest, and a second person helps. But people are tired at night, and the two packages look different while the screen shows the old text. A second person may read the same wrong line. As a plan for some minutes in an emergency, with the pharmacist at the bed, it can be right. It isn't a plan for the whole night.

</details>

**What happened.** Four people in the pharmacy labelled about 150 packages an hour, so 1,200 packages took 8 hours. The wards with the greatest need had theirs at 22:15. Until then, a pharmacist came to the bed for each dose that couldn't wait. The infusion pumps with a stored drug list needed the new strength, too. James, who leads imaging and lab IT and also the device network, found 14 pumps that were offline and didn't get the new list. They were taken out of use for this medicine.

A week later, the team looked at older changes. In two earlier cases, somebody had added a new code to an old product. Both had the same strength, so nothing happened. It was luck.

The team now has a checklist with seven systems that must know a new product. It takes 90 minutes.

"My way took two," says Amit.

"Yours was faster," says Robert. "And wrong on 1,200 packages."

**Lesson:** never make a safety check green by teaching it something false.

> **Mini-challenge:** the label shows the right strength, and the drug table too. Which system can still have the old value?

<details><summary>Answer</summary>

Any system with its own copy: infusion pumps, medicine cabinets on the ward, prepared order sets, the downtime forms on paper. A new product is a change in many places, so it needs a list of all of them.

</details>

### Case 4: 120,000 notes for research

**The situation.** A university wants to study how patients describe pain. Its team asks Lantern Valley for 120,000 clinical notes. The ethics committee has agreed to a study with **de-identified** data. That means data in which people can't reasonably be recognised.

Nisha, who leads data, has a tool that finds names, dates, addresses and numbers in free text and removes them. In a test, it found 99.2% of them. "That's better than people," says Nisha. The university needs the file on Friday. A student's scholarship depends on it.

**The numbers.** A note contains about three such details on average. So there are 360,000 in all notes. The tool misses 0.8% of them: 360,000 × 0.008 = **2,880**.

**You decide.**

- **A.** Run the tool and send the file on Friday, together with a contract that forbids any search for persons. The ethics committee has said yes, and 99.2% is an excellent value.
- **B.** Refuse. Free text can never be made safe, so research with notes isn't possible. A file that never leaves can't hurt anybody.
- **C.** Keep the notes in the house. The researchers work in a closed research room, with cleaned notes. They can't copy text out. Results leave only after a check. A sample of notes is read by people first. Friday is lost.

<details><summary>Our answer</summary>

**C.** The tool lowers the risk. The room limits what can happen with the rest. No single step must be perfect.

**What C still needs.** The room isn't a way around the law. The researchers can still see a detail that the tool missed. The ethics committee has only agreed to de-identified data. So Linda must first get a new approval for this way, or a written expert opinion that the risk is very small.

**Why A is tempting.** 99.2% sounds nearly complete. But 2,880 details would leave the house, for example a rare name or a village. And after sending, you can't take a file back. The contract helps, but it's only one layer. Also ask what the approval really says. "De-identified" is a legal term, and a tool with a good test isn't automatically enough.

**Why B is tempting.** It's safe for Lantern Valley, and it's quick. But patients also lose something when nobody learns from their stories. "No" is right if there's no safe way. Here there's one.

</details>

**What happened.** Linda, the privacy officer, and Nisha read 400 cleaned notes together. They found 11 with a detail that pointed to a person. Two contained no name at all. One said: "The mayor came with the same problem." No tool looks for that.

The ethics committee approved the new way, and the researchers started 12 days after the first date. The student wrote a part of the method first, and nobody lost a scholarship. In the first three months, 26 results left the room, and Linda's team stopped 2 of them because the groups were too small.

The university still complains, and it has a point. The room is slower than a laptop. Each new tool must be checked first, and that takes about a week.

**Lesson:** multiply the error rate by the amount. A small percentage of a very large number is still a lot of people.

### Case 5: Paid twice

**The situation.** Nisha compares payments and finds something strange. In the last six months, 260 claims look as if they were paid twice. The cause is a job that Amit wrote. When a payer's system didn't answer in time, the job sent the claim again with a **new number**. Most payers noticed the double claim. Some didn't.

Amit feels terrible. "I can repair it this evening. And I can send the money back this evening, too. All of it."

Mary, head of billing and claims, puts a hand on the desk. "One moment. Sit down, please."

**The numbers.** The average payment is 180 credits. Of the 260 pairs, 63 belong to Medicare, the US public programme for older people.

**You decide.**

- **A.** Stop the job now. Tell Mary and the compliance officer today. Check each pair, then return the money in the way that each payer asks for, and keep the proof. It takes days, and the mistake becomes official.
- **B.** Repair the job and wait. Payers have their own checks for double claims. If they want money back, they'll write a letter.
- **C.** Repair the job and start a second job tonight that sends 260 refunds at once. It's honest, and it's fast.

<details><summary>Our answer</summary>

**A.** The first step is to stop the source. The second is to tell the people who are responsible. Then comes the careful check, because a pair isn't always an error.

**Why C is tempting.** It's honest, and it feels good. But 46 of the 260 pairs were **no** mistakes. A patient can really have two X-rays of the same kind on one day. And a refund isn't just a payment. Each payer has its own form and reference. Money that arrives without a reference makes a new problem.

**Why B is tempting.** The repair is done, and the payer has a duty, too. But now you **know**. In the US, an overpayment from Medicare must be reported and returned, in general within 60 days after it's identified. The clock can stop while you search honestly and quickly for related cases. It runs again at the latest 180 days after the first one was identified. The rule looks back six years, so also ask when the error began. Knowing and waiting isn't an option. Let the lawyers check the details.

</details>

**What happened.** The check took nine working days. 214 pairs were real double payments: 214 × 180 = 38,520 credits. 46 were correct. All 63 Medicare pairs were real, and they went back first, through the official way. Beacon Plan, the private insurer, took the money from the next payment. Mary's team also checked the patients' own shares, because a double claim can become a double bill for a patient.

Amit's new version keeps the **same claim number** when it sends again, and it first asks the payer for the status. A daily check now counts pairs with the same patient, day and service.

One question kept Amit awake: why did nobody see it for six months? The log knew it all the time. It called each repeated sending "info", and nobody reads "info". Now the team reads the ten most common "info" lines once a month.

**Lesson:** a retry without a fixed number creates new facts. And when you find money that isn't yours, the first message goes to a person, not to a job.

> **Mini-challenge:** a payer doesn't answer in 30 seconds. Name two possible reasons, and say why the difference matters.

<details><summary>Answer</summary>

The claim never arrived, or it arrived and only the answer was lost. From outside, both look the same. So sending again must be safe: same number, and the receiver can recognise it. This is called an idempotent operation.

</details>

### Case 6: The very friendly answer

**The situation.** Patients write about 1,400 messages a day to the clinics of Lantern Valley. Nurses answer in the evening, often tired. A new AI tool drafts a reply for each message. In a pilot with 500 messages, patients rate the drafts as friendlier than the nurses' answers. The nurses save time.

Then Dr Sarah reads all 500. In 9 messages, somewhere in the text, there's a sentence that needed a call on the same day. Asha wrote about a bill, and in the last line: "By the way, I can't feel two of my fingers since Sunday." The draft answered the question about the bill in warm words. About the fingers it said: "I'm sorry to hear that. I hope it gets better soon."

The nurse saw it and called Asha. Asha is fine. But this happened in 9 of 500 messages. For 1,400 messages, that's about 25 a day.

**You decide.**

- **A.** Go live in all clinics. A nurse reads each message and each draft before sending. So the human check exists already, patients like the tone, and the nurses get their evenings back.
- **B.** Split the work. Fixed rules and a nurse look for signs of illness first, before any draft. Drafts exist only for appointments, bills and forms. For a message with a symptom, the tool shows the patient's own sentence in large letters and writes no answer. The nurses save less time.
- **C.** Stop the project. A tool that can miss such a sentence has no place in care.

<details><summary>Our answer</summary>

**B.** The tool is good at friendly, simple answers and weak at seeing what's important. So use it for the first and keep it away from the second.

**The hole in all three options.** Nurses answer in the evening. A message about numb fingers from nine in the morning would wait all day, with or without AI. So the rules must run when a message arrives, and a nurse must be on duty for the results.

**Why A is tempting.** The check exists on paper. But a finished, polite draft changes how people read. They read the draft and no longer the message. The nurse in the pilot knew that the tool was new. In week 30, that will be different. If you want A, first measure how many of such sentences the nurses find.

**Why C is tempting.** It protects patients from this error. But the evening work stays, and tired people miss sentences too. Nobody had measured how many the nurses miss **without** the tool. So C feels safe, but nobody can prove it.

</details>

**What happened.** Two nurses sorted 2,000 old messages by hand. 58% were only about appointments, bills or forms. The rules look for about 300 words and phrases, such as "can't feel" or "since Sunday", and send each doubtful message to a nurse. They run at once, and a nurse looks at this list all day. Before writing, patients now read: "In an emergency, don't write. Call." In a test with 80 known urgent messages, the rules found 77. The other three contained spelling mistakes or a picture.

So the rules are not the last net. Nurses still open **every** message, and the simple ones come second. A draft never appears before the message was opened. A message with a picture always counts as doubtful.

Jennifer, who leads quality and safety, asked one more question before the start: "The tool now puts messages in an order of urgency. Is that still a normal office program?" A specialist for medical device rules answered it in writing.

**Who pays for the caution?** The nurses do: 30% of the messages are "doubtful", and most of them are harmless. So do patients who write in other languages. Their messages always go to a nurse, and they wait a little longer. Rules for the two most common languages come next.

**Lesson:** a friendly tone is not a sign of quality. Test what the tool does with the one sentence that matters.

## Three public cases

These cases are about real organisations. People were hurt in case 7. So the aim is to learn, not to accuse. We tell only what we could read in the named reports and papers.

### Case 7: Therac-25, when software takes over the last barrier

**What happened.** The Therac-25 was a machine for radiation treatment. Eleven were installed in the US and Canada. Between June 1985 and January 1987, there were six known accidents in which patients got a massive overdose. People died, and others were seriously injured. In 1987, the machine was recalled for large changes.

Nancy Leveson and Clark Turner studied the documents and published their investigation in 1993. It's still one of the most important texts about safe software.

**What the investigation shows.**

- **Barriers were removed.** An older model, the Therac-20, had independent circuits and mechanical locks. The Therac-25 left more of this protection to the software. The older model contained the same software error. There, the hardware barriers limited the harm. At one centre, the fuses blew again and again, and for a long time nobody knew why.
- **Software was reused.** Code from older machines came into the new one. The manager for quality didn't know this for some parts.
- **The error depended on speed.** One failure appeared only when an experienced operator changed the input quickly. A hospital physicist and the operator repeated it with patience, until they could show it. At first, the maker couldn't repeat it.
- **The message didn't help.** The screen showed "Malfunction 54". The manual didn't explain it. Operators saw many such stops without harm. They could go on with one key, and this was normal practice.
- **The risk analysis left software out.** An analysis of 1983 looked at hardware failures. Remaining errors in the software were not part of it.
- **The first answers were too quick.** After an early accident, the maker suspected a switch, changed it, and claimed a very large gain in safety. It hadn't proved the cause.

In the end, the US regulator asked for hardware protection that works independently of the software. Read the right column as if somebody asked you in a review.

| Finding | Question for you |
|---|---|
| The last barrier was software | If my program is wrong, what else stops the harm? |
| Reused code with an unknown history | Which old limits does this module expect? |
| Error appears only with fast input | Do we test with people who work fast? |
| Number in place of a clear message | Can a tired person understand this at night? |
| Going on with one key | Do our users click this away every day? |
| "Can't repeat it" closed the topic | Who keeps a report open until the cause is known? |

**Lesson for you:** the authors say it clearly: safety is a quality of the whole system, not of the software alone. Fixing one bug after another isn't enough. Case 3 of this page is a small relative: the scanner at the bed is a barrier. Don't teach it to say yes.

> **Mini-challenge:** a user reports a dangerous event. Your team can't repeat it. A colleague wants to close the ticket. What do you say?

<details><summary>Answer</summary>

"Not repeated" is a fact about us, not about the event. Keep it open as a safety report. Go to the user, watch how this person works, and save the input with exact times. Check if others have reported the same. If harm is possible, add a barrier before you know the cause.

</details>

### Case 8: The attack on Ireland's health service, 2021

**What happened.** On 14 May 2021, criminals locked systems of the Health Service Executive (HSE), which runs Ireland's public health service. The HSE had more than 70,000 devices in about 4,000 places. It shut down its whole network to stop the spread. So systems that were not attacked were gone as well. The attackers had also copied data, and some of it was published.

The HSE's board ordered an independent review by PwC, and the HSE published it in December 2021. Ireland's Comptroller and Auditor General also examined the case. In this timeline from both reports, read the line of 31 March twice.

| Date in 2021 | Event |
|---|---|
| 16 to 18 March | A user gets an e-mail with a harmful Excel file and opens it. The attacker has a first computer |
| 31 March | The virus protection sees two known attack tools there. It's set to "only watch", so it doesn't block them |
| 7 to 12 May | The attacker reaches servers of the HSE and systems in seven hospitals |
| 12 and 13 May | A hospital and the provider of the virus protection send warnings |
| 14 May, about 01:00 | The locking software starts |
| 20 and 21 May | The attackers publish a key. It's tested, and it works |
| 14 June | About 47% of the servers are unlocked |
| 21 September | All servers are unlocked, and 1,075 of 1,087 applications are back |

From the first computer to the attack, it took 57 days. From the attack to the end of the recovery, it took 130 days. The HSE says that it paid no ransom.

**What it meant for care.** Radiation treatment stopped in five centres, and urgent patients had to go elsewhere. Staff couldn't see old images or share new ones across the country. Over half of the hospitals cancelled at least some outpatient visits. People went back to paper. Later, a lot of information had to be typed in, and some data is lost for good.

**What the reviews found.**

- Several signs were seen before the attack. But the HSE didn't treat them as a security incident, and one short check came to a wrong conclusion.
- Two connected organisations, a hospital and the Department of Health, watched their networks, saw the danger and stopped the attack in their own systems. So early detection worked, where somebody acted on it.
- The network was "flat": connected without strong borders, to make access easy.
- There was no single person responsible for cyber security at a high level.
- There was no ready list of clinical systems by priority. The teams had to make it during the crisis.
- Backups went to offline tape only from time to time. Without the key, recovery would probably have taken much longer, and a lot of data would probably have been lost.

The review also says why care went on at all: because of the commitment and the ideas of the people who worked there. It names no guilty person, and that's a good example for your own reviews.

> **Limit:** the reviews describe a large public service in the middle of the COVID-19 pandemic. A small clinic has other risks. But the missing priority list is a gap that you can check in every organisation in one hour.

**Lesson for you:** write two lists on a quiet day. List one: which clinical systems come back first, and what do they depend on? List two: who gets a security warning at night, and may this person switch something off? The second list costs almost nothing. In this case, the warnings existed.

> **Mini-challenge:** your virus protection reports a dangerous tool on one office computer. It's set to "only watch", because blocking once stopped a clinical program. What do you do today, and what this month?

<details><summary>Answer</summary>

Today: take this computer off the network and treat it as an incident, with a named owner. Look for the same signs elsewhere. This month: switch to "block" in steps. Start with office computers, test clinical programs, and write down each exception with an owner and an end date.

</details>

### Case 9: A sepsis model, tested from outside

**What happened.** Sepsis is a dangerous reaction of the body to an infection, and time matters. A large vendor of record systems offered a model that gives each patient a risk score. Hundreds of US hospitals used it. Few independent tests had been published.

Researchers at the University of Michigan tested it with their own patients. JAMA Internal Medicine published the result in 2021. The study covers 38,455 hospital stays between December 2018 and October 2019.

**The numbers.** The study looked at a score of 6 or more. Start with the last two rows, which we calculated from the published counts.

| Measure | Value |
|---|---|
| Stays with sepsis | 2,552 of 38,455, about 7% |
| Stays with an alert | 6,971 of 38,455, about 18% |
| Sepsis missed by the model | 1,709 of 2,552, so 67% |
| Sensitivity | 33% |
| Specificity | 83% |
| Right alerts (PPV) | 12% |
| Sepsis with an alert | 2,552 − 1,709 = 843 |
| Alerts without sepsis | 6,971 − 843 = 6,128 |

So a team must look at about 8 patients to find 1 with sepsis, if each patient counts only once. If the score is checked again and again, the work grows.

The overall quality number (AUC) was 0.63. A value of 0.5 is like throwing a coin, and 1.0 is perfect. The vendor's own documents gave 0.76 to 0.83.

**Why so different?** One reason is the question "what does the model know, and when?" A second study from the same university looked at this in 2024, with 77,582 hospital stays. Watch the AUC of the same model when later information is taken away.

| Which scores count? | AUC |
|---|---|
| All scores until the patient goes home | 0.87 |
| Only scores before the signs of sepsis were complete | 0.62 |
| Only scores before doctors ordered tests or treatment for it | 0.47 |

The last value is no better than a coin. A model that sees the doctors' orders isn't warning any more. It's repeating what the team knows.

One more number from the first study is important. The model gave an alert for 183 patients with sepsis who had **not** received antibiotics in time. That's 7% of all sepsis cases. This is where a warning could really add something.

**What the studies don't say.** Both come from one centre. Experts don't fully agree on the definition of sepsis. They tested the version of that time, so they say nothing about later versions or other models. And they don't say that prediction is useless.

**Lesson for you:** before you buy a model, ask for a test from outside, on patients like yours. Then run it silently in your own hospital and count three things: alerts a day, missed patients, and cases where the team did **not** already know.

> **Mini-challenge:** a vendor shows an AUC of 0.83 for your ward. Which question do you ask first?

<details><summary>Answer</summary>

"Which data could the model see at the moment of the score?" If orders and treatments after the first suspicion are included, the number looks better than the real help. The second question is about your own threshold: how many alerts a day, and how many of them are right?

</details>

## A case sheet for your own team

Write your own case on one page while people still remember it. This is the sheet for case 3, after the review. Copy it and change the words after each colon.

```text
CASE SHEET (one page, no names of guilty people)
Case:              new package of medicine B, unknown bar code
Known that day:    another strength, 38 calls, wards need it tonight
Options:           A switch check off / B new product and label / C add code to old one
Decision:          B, by the pharmacist, at 21:05
Who could be hurt: a patient who gets too much
Who would notice:  with C nobody, the scanner shows green
Can we undo it:    B yes. C no, a wrong dose can't be taken back
Result:            urgent wards 22:15, all packages after 8 hours
Not perfect:       14 pumps were offline
One change:        checklist with seven systems for each new product
Owner and date:    pharmacist on duty, from the next delivery
```

Such reviews need one rule: people who speak openly aren't punished for an honest mistake. Otherwise you'll read only nice stories. How to lead this talk is in [incident command](#sre-incident-command) and in [delivery case studies](#dl-cases).

Look again at the six answers. None of them is the fastest option, and none says only "no". They have a pattern:

| Case | The good option did this |
|---|---|
| 1 · Blood test | Asked the right people at the right moment, and took nothing away in silence |
| 2 · Replay | Separated storing from acting |
| 3 · New package | Kept the barrier honest |
| 4 · Notes | Used several layers, none of them perfect |
| 5 · Paid twice | Stopped the source, told a person, checked, then acted |
| 6 · Friendly answer | Gave the tool only the work that it does well |

## Key takeaways

- Ask three things: **who gets hurt, who would notice, can we take it back?**
- A check that says "unknown" is a friend. **Never teach it to say yes to something false.**
- A replay or a retry isn't only data. It **acts** on people and money.
- Multiply a small error rate by the real amount before you call it small.
- Warnings are worth nothing without a person who may act on them.
- Test a model from outside, on your own patients, and ask what it knew at that moment.

## What next?

The last page of this track lets you practise aloud: [40 interview questions on health care systems](#hc-interview). Three of the cases here are good material for your answers.

Related pages in other tracks:

- [Delivery, ordering and idempotency](#messaging-delivery): the technique behind cases 2 and 5
- [The morning every file had the same ending](#lock-c11): ransomware, step by step, for defenders
- [Agent evaluation](#llmops-agent-eval): how to test an assistant that acts

Questions for your own team:

- Which of our safety checks could somebody make green in two minutes?
- Which case from last year would fill a page like the one above?

## Sources

- Case 5: US government, [42 CFR 401.305](https://www.govinfo.gov/content/pkg/CFR-2025-title42-vol2/xml/CFR-2025-title42-vol2-sec401-305.xml), edition of 2025: 60 days, the pause of up to 180 days for an investigation, and six years back
- Case 7: Leveson and Turner, [An Investigation of the Therac-25 Accidents](https://web.mit.edu/6.033/2004/wwwdocs/papers/Therac_1.html), IEEE Computer, July 1993, reprint at MIT, with the [parts on Tyler](https://web.mit.edu/6.033/2004/wwwdocs/papers/Therac_2.html), [the corrective plan](https://web.mit.edu/6.033/2004/wwwdocs/papers/Therac_4.html) and [the lessons](https://web.mit.edu/6.033/2004/wwwdocs/papers/Therac_5.html)
- Case 8: PwC for the HSE, [Conti cyber attack on the HSE, independent review](https://about.hse.ie/publications/conti-cyber-attack-on-the-hse-independent-post-incident-review/), December 2021: timeline, network, recovery
- Case 8: Comptroller and Auditor General, Ireland, [Financial impact of cyber security attack](https://www.audit.gov.ie/en/find-report/publications/2022/12-financial-impact-of-cyber-security-attack.pdf), 2022: effects on care, 57 and 130 days, lost data
- Case 9: Wong and others, [External Validation of a Widely Implemented Proprietary Sepsis Prediction Model](https://jamanetwork.com/journals/jamainternalmedicine/fullarticle/2781307), JAMA Internal Medicine, 2021
- Case 9: Kamran and others, [Evaluation of Sepsis Prediction Models before Onset of Treatment](https://par.nsf.gov/servlets/purl/10522981), NEJM AI, 2024, copy in the archive of the US National Science Foundation: AUC before and after treatment starts
- Cases 1 to 6 and all their numbers are invented. This page is no medical or legal advice.
