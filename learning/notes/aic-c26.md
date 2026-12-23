---
title: Yatra Setu · Ch 26 · Where did the hours go?
track: The AI Chronicles
date: 2026-12-23
summary: A shiny report says that Saarthi saves 11,000 hours a month. The profit is the same, and people still go home late. The team gets 30 days to find the hours or to stop its own project. You'll learn how to measure what AI is really worth, and how to end a project kindly.
guess: B
decide: C
---

A report says that Saarthi saves 11,000 hours every month. Kamlesh asks to see one of them, and nobody can show it to him. The board gives the team 30 days: prove the value, or stop. This is the last chapter of the season, and it's about the hardest number of all.

## Learning objectives

After reading this page, you'll be able to:

- Take an "hours saved" claim apart, step by step, until only the true part is left.
- Find the slowest step in a process with Little's law and a stopwatch.
- Set up a fair comparison and work out a difference-in-differences.
- Fill in a full cost sheet, a payback time and a stop line.
- Decide what to stop, fix and grow, and stop a project with respect.

## In short

Here is the whole chapter in plain words.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

The 11,000 hours came from a survey. 122 fans of Saarthi guessed their savings, and somebody multiplied the guess by all 640 licences. Measured with a clock, the true saving is about 2,250 hours.

These hours are real, and they still changed nothing. They came in pieces of 4 minutes. And every offer waited afterwards at **one approval desk**, which could release 450 a day and no more. Saarthi filled the desk's tray faster. The customer got the offer after 3.2 days, as before.

The team does four things:

- It measures a **fair comparison** in four offices: two change, two don't.
- It opens the desk: simple offers pass by **rules in code**, and people check the hard ones.
- It stops one of its own assistants, because nobody needs it.
- It writes a **stop line** before the next result is known.

Offers now leave after 0.4 days. More customers say yes, and people go home earlier. Kamlesh can write in his second column at last. What he writes there isn't only a number.

| Case card | Value |
|---|---|
| Client | Yatra Setu, a travel company with 640 staff in 16 offices |
| Users | 640 licences, 346 people who use Saarthi every week |
| Traffic | 450 offers a day, 9,900 a month |
| Model calls | 54,000 accepted helps a month, such as a draft, a translation or a search |
| Target | More trips sold and earlier evenings, measured against offices without the change |
| Monthly AI cost | ₹11.8 lakh before, ₹9.5 lakh after (illustrative) |

> **Related tracks:** [ROI, change and anti-patterns](#agentic-change-roi) · [Unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Honest numbers that survive a finance chief](#ea-exec-communication/h-3-risk-adjusted-value-honest-numbers-that-survive-a-cfo) · [A/B tests in Chapter 6](#aic-c06)

## Words you need

These words help you to talk with a finance team.

| Word | Simple meaning |
|---|---|
| Baseline | How things were before the change, measured |
| Net saving | Time saved minus time spent on checking and correcting |
| Bottleneck | The slowest step. It decides the speed of everything |
| Little's law | Things in the house = things leaving each day × days each one stays |
| Flow efficiency | Time of real work ÷ total time from start to end |
| Control group | Similar people or offices where nothing changes |
| Difference-in-differences | Change in the test group minus change in the control group |
| Confidence range | The values that fit the data, not only the best guess |
| Value tree | A drawing from "minutes saved" to "money or a better life" |
| Sunk cost | Money that's already spent. No decision can bring it back |
| Payback time | How long until the gain has paid for the investment |
| Stop line | A result, written down before the test, at which we stop |

## Previously on Saarthi

One year of quiet mistakes, and one very loud number.

- Chapter 25: six helpers, 64 stairs and a paper label that saved the design.
- Yatra Setu uses four assistants now: a quote helper, the trip lead, a mail sorter and Postcard.
- **Postcard** was Abhimanyu's first own project. It writes a card with a small picture to each family after the trip. Vaidehi promised it on a stage.
- Kamlesh's sheet has two columns. *What it cost* has 74 lines. *What it gave back* has none.
- The two digits in Sulochana's red notebook are still a secret. There's a list of guesses now. Balram keeps it in a samosa box.

## 1 · The scene and the scale numbers

The board has spoken. Now somebody must find an hour.

**Day 1. Monday, 14:00. Yatra Setu, Kolkata.**

Subhadra, the head of the board, is on the big screen. She's friendly, and she's an accountant.

"Eleven thousand hours," she says. "I was so happy that I looked for them. The profit is the same. Overtime is the same. I've even asked the night guard. He says that nobody goes home early." She takes off her glasses. "You have thirty days. Show me what this is worth. Or stop it, and I'll thank you for your honesty."

The screen turns black.

"We'll prove it!" says Vaidehi. "We only need a better slide."

"No," says Kamlesh.

Everybody looks at him. Kamlesh reads bills. He never says no.

He opens his bag and takes out an empty glass jar. An old label is still on it: *Platform 5. Thank you.* It once held Shanti-ji's lemon pickle, from the river fair.

"Six years I've written down what this costs," he says. "I would like to be fair to it." He puts the jar in the middle of the office, with a pencil and a pile of small papers. "When Saarthi saves you some minutes, please write what you did with them. One line. No names."

The jar smells of lemon and chilli. It will smell so until the end of this story.

These are the numbers on day 1.

| Metric | April, before Saarthi | Now |
|---|---|---|
| Staff and licences | 640 staff | 640 licences |
| Offers sent | 450 a day | 450 a day |
| Time from request to offer | 3.2 working days | **3.2 working days** |
| Customers who say yes | about 21% | about 21% |
| Monthly profit, before the bill for Saarthi | 100 | 100 |
| Average time of going home | 19:50 | 19:50 (work ends at 18:30) |
| Saved hours in the report | – | **11,000 a month** |

**The business goal.** Indrani wants more happy travellers and fewer dinners at the desk. Nobody at Yatra Setu ever wanted "hours".

**Your guess.** Saarthi really is quicker than a person at many small jobs. But nothing gets better for the customer or the staff. Why?

- **A.** Most people don't really use it.
- **B.** The saved minutes flow into a queue. Every offer still waits at one desk.
- **C.** It's too expensive, so the cost eats the gain.

## 2 · The design before it breaks

This is the way of an offer through the house. An adviser prepares it, and one desk approves it.

```mermaid
flowchart LR
  c1["Customer asks"]
  adv["Adviser<br/>search, write, translate<br/>with Saarthi's help"]
  tray["Tray of the<br/>approval desk"]
  desk["Approval desk<br/>6 people, every offer"]
  c2["Customer gets<br/>the offer"]
  c1 --> adv --> tray --> desk --> c2
```

1. An adviser reads the wish, searches, writes the offer and translates it.
2. Saarthi helps with each of these small steps.
3. Each offer goes to the approval desk in Kolkata. Six people check the price.
4. The desk is fair. The oldest *request* always comes first.

And this is the design of the famous number. It has two lines.

```python
minutes_per_day = mean(survey["how_many_minutes_do_you_save"])   # 122 answers, mean 47
hours_per_month = LICENCES * minutes_per_day * 22 / 60           # 640 * 47 * 22 / 60 = 11,029
```

- `survey` holds what people *feel*, not what a clock saw.
- 122 of 640 people answered. That's 19%, and the biggest fans answer first.
- `LICENCES` counts everybody who *could* use Saarthi.
- Nothing in these lines asks what happened with the time.

## 3 · The mistake and the war room

Nobody lied in this report. It was made with love, on a Friday evening.

### The mistake

Why did sensible people write 11,000?

- When Saarthi started in May, everyone was busy. Nobody wrote down a baseline. "We'll see the difference," said Indrani.
- Time is easy to ask for. Value is hard to ask for.
- "Hours saved" is the number that most tools show on their own dashboard.
- And the feeling was true. A letter in 4 minutes *is* wonderful. People remember it all day.

### Live incident timeline

This time the incident is slow. It lasts 30 days.

| Day | Event |
|---|---|
| 1 | The board asks. Kamlesh puts the jar in the office |
| 2 | The team takes the 11,000 apart. 2,250 hours are left |
| 3 | The log shows: offers are written faster, but don't arrive sooner |
| 4 | An offended customer with an umbrella gets his offer. He has sat beside the approval desk since Monday |
| 5 | The jar is opened. 214 papers. One sentence comes back again and again |
| 8 | A fair comparison starts in four offices |
| 11 | A complaint: "Offices three and four are treated unfairly!" (They are the ones where nothing changes) |
| 19 | Abhimanyu asks for a meeting about his own project |
| 26 | The test ends after 15 working days |
| 30 | The board meets |

### The war room

```plaintext
#find-one-hour                                                  Day 1

vaidehi.rathore   14:20  who can show the board one saved hour? just one
indrani.bose      14:21  Bindiya wrote 9 offers today. in April it was 6 or 7!
kamlesh.agrawal   14:22  and how many did the customers GET today
indrani.bose      14:24  ... 450. all offices together
kamlesh.agrawal   14:24  and in April
indrani.bose      14:29  450
balram.chauhan    14:30  phone 3%. is this an incident? nothing is broken
sulochana.d       14:31  that is what worries me
sahadev.barua     14:33  maybe the students don't come to class. who really uses it?
arundhati.sen     14:35  or it's simply too expensive. 11.8 lakh a month
vaidehi.rathore   14:36  we could buy the bigger licence and train everybody!
kamlesh.agrawal   14:37  (reads the price of the bigger licence aloud) (nobody claps)
abhimanyu.tiwari  14:40  but why do we count hours at all? who wanted hours?
madhavan.kurup    14:41  write that down
abhimanyu.tiwari  14:41  I did
indrani.bose      14:52  there's a man downstairs with an umbrella. he says he's offended
balram.chauhan    14:53  oh no
```

### You decide

It's the end of day 1. You have 29 days, a proud report and a careful accountant. What do you do?

- **A.** Raise the use. Buy the better licences, train all 640 people, and measure the hours again.
- **B.** Stop everything now. It saves ₹11.8 lakh a month, and it's honest.
- **C.** Find the slowest step, change it in some offices, and compare them fairly with offices where nothing changes.

Choose now, then open the box.

<details>
<summary>What happens if you choose…</summary>

**A.** More people write more drafts, faster. After 30 days the report says 14,000 hours. The profit is still 100. Kamlesh has a new line in column one, and the board has lost its patience. More of the same can't help if you don't know where the first part went.

**B.** It sounds brave. But you'd decide without knowing, just like the people who bought it. Stop when a fair test says so, or when something does harm. "I can't see it yet" is a reason to look.

**C.** This is what the team does. The test could also show that Saarthi is worth nothing. They agree to accept that *before* they start.

</details>

## 4 · Live debugging

They treat the 11,000 hours like a lost suitcase. They start where somebody last saw it.

### Step 1 · Take the big number apart

Each step replaces a guess with something that can be counted.

| Step | Sum | Hours left |
|---|---|---|
| The report | 640 licences × 47 min × 22 days | 11,029 |
| Only people who use it every week | 346 × 47 min × 22 days | 5,963 |
| A stopwatch and not a feeling: 54,000 helps, 4 minutes each | 54,000 × 4 min | 3,600 |
| Minus reading and correcting: 1.5 minutes each | − 54,000 × 1.5 min | **2,250** |

```mermaid
xychart-beta
  title "How 11,000 hours became 2,250"
  x-axis ["Report", "Weekly users", "Stopwatch", "After checking"]
  y-axis "Hours a month" 0 --> 12000
  bar [11029, 5963, 3600, 2250]
```

2,250 hours are 2.0% of all working time. That's no shame. In a large study in Denmark, with about 25,000 workers, users reported average savings of about 2.8%. That's also a feeling and not a clock, but it isn't 47 minutes a day.

"So it's 2,250," says Vaidehi, a little pale. "That's still good!"

"Good," says Kamlesh. "Where are they?"

### Step 2 · Look back with the clock

Nobody wrote down a baseline. But the computers did, without telling anyone. Each offer has time stamps.

There's also a lucky fact. Eight offices got Saarthi in May, and eight only in July. So June is a small experiment: half with, half without.

| April to June | 8 offices with Saarthi | 8 offices still without | Difference |
|---|---|---|---|
| Work on one offer | 52 → 38 minutes | 52 → 52 minutes | **−14 minutes** |
| Request until offer | 3.2 → 3.2 days | 3.2 → 3.2 days | **0** |

- The first line is good news. Saarthi *does* save work, about 14 minutes for each offer. Step 1 gave 13.6, so two different ways agree.
- The second line is the mystery. The work is shorter. The waiting isn't.

### Step 3 · Open the jar

On day 5, Kamlesh empties the jar onto a table. He reads all 214 papers aloud. It's the best poem he ever read.

| What people did with the minutes | Papers |
|---|---|
| Answered one more mail | 81 |
| Started the next offer, "which is now also waiting" | 74 |
| Drank tea, "and I'm not sorry" | 38 |
| Helped a colleague | 17 |
| Went home earlier | 4 |

"Seventy-four!" says Abhimanyu. "*Also waiting.* Waiting for what?"

One paper is longer than the others: *"4 minutes is too short for anything and too long for nothing."*

Nobody says anything against the tea. A break is a good use of 4 minutes. But it isn't in the report.

### Step 4 · Follow one paper, with an umbrella

Meanwhile, somebody else has done his own research. The man with the umbrella is **Fufa-ji**. On Monday morning he asked for a family trip. He came in person, to be offended by a real human being.

"Your young lady showed me," he says to Indrani on Monday afternoon. "The machine writes the letter in *four minutes*." He looks at the wall clock. "The four minutes are over. Where's my letter?"

"In approval, sir."

"Where is approval? I'd like to sit next to it."

They think it's a joke. He sits down beside the approval desk and puts his umbrella across his knees. There he stays until Thursday, with his eyes on one brown folder. Sulochana brings him a stopwatch. He's delighted. Nobody has ever given him an official instrument.

This is his report. He has signed it.

| What happened to my folder | Time |
|---|---|
| A human worked on it (with a machine) | 38 minutes |
| It lay near the adviser | about a quarter of a day |
| It lay in the tray. *I saw it. It didn't move.* | almost 3 days |
| A lady checked it and said "fine" | 6 minutes |
| **From my wish to my letter** | **3.2 working days** |

"In three days," he says, "my wife can pack, unpack and pack again. She has done it. She's downstairs."

Madhavan does the sum. 44 minutes of work in 1,536 minutes. The **flow efficiency** is 2.9%. For 97 of 100 minutes, the offer just lies there.

"And your machine made the 44 minutes shorter," says Fufa-ji. "Very clever. Why don't you make the *lying* shorter?"

It's quiet for a long time.

### Step 5 · Count what's in the house

There's a simple law for queues, called **Little's law**. The number of things in the house = things leaving each day × days that each one stays.

The desk releases 6 people × 75 offers = 450 a day. That's all. Now look at the two trays.

| Waiting time | April | Now |
|---|---|---|
| With the adviser | 1.7 days = 765 offers | 0.3 days = 135 offers |
| At the approval desk | 1.5 days = 675 offers | 2.9 days = 1,305 offers |
| **Together** | **3.2 days = 1,440 offers** | **3.2 days = 1,440 offers** |

"It's the same pile," says Abhimanyu slowly. "It only moved to another table."

That's it. Saarthi emptied the first tray and filled the second one. The desk takes the oldest request first, so an offer that arrives early only waits longer. If 450 leave each day and 1,440 are in the house, each one stays 3.2 days. No model in the world can change that sum.

And the late evenings? The desk releases its last pile at 18:30. Then the advisers send the offers and call the customers. That's why nobody goes home.

### Step 6 · Ask the desk why it's there

It would be easy to be angry with the desk. Indrani goes there with tea.

Nirupama has led it for three years. She remembers the first day exactly. An offer for a wedding group to Goa went out with one zero missing. ₹14,000, in place of ₹1,40,000. Forty-two guests said yes at once.

"Since then, we look at every price," she says. "We're quick. We're careful. And we know that everybody hates us." She has kept a plate of sweets on the desk for three years. The advisers come, take the approval and don't see the sweets.

They check the last 2,000 approvals together.

- 1,920 (96%) went through without any change.
- 62 got a small change of words.
- 18 had a real price mistake. **Five simple rules would have found 17 of these 18.**

The desk was a good answer to a real problem. Nobody had asked the question again for three years.

### Red herring: "People don't use it"

Every software project has this fear, and Sahadev looks at the funnel first. It loses people at each step.

| Step | People | Share |
|---|---|---|
| Have a licence | 640 | 100% |
| Signed in at least once | 589 | 92% |
| Use it every month | 512 | 80% |
| Use it every week | 346 | 54% |
| Use it every day for real work | 192 | 30% |

He compares the office with the most weekly users (71%) and the one with the fewest (34%). Both send their offers after 3.2 days. More use doesn't move the number at all. **Ruled out.**

### Red herring: "It's too expensive"

₹11.8 lakh a month sounds like a lot, and Kamlesh has the poem to prove it. If the cost ate the gain, everything would fit.

He divides: ₹11.8 lakh ÷ 9,900 offers = ₹119 for one offer. An average trip leaves ₹7,500 for the company. So the bill is not huge.

Then he sees something better. The profit in the table is counted *before* the bill for Saarthi, and it hasn't moved. So there's no hidden gain that the bill could eat. Even if Saarthi were free, the offers would arrive after 3.2 days. **Ruled out.**

### The root cause

**Saarthi made a step faster that wasn't the slowest one. The saved minutes came in pieces of four, and they flowed into the queue of one approval desk.**

Three things hid it:

- The report counted minutes, and nobody counted days for the customer.
- The big number came from feelings, multiplied by people who didn't take part.
- The new tool was put into the old way of working. No step was removed.

## 5 · The two-phase fix

First be honest. Then open the desk, and measure it fairly.

### Phase A · Stop the bleeding

These steps cost little money and a bit of pride.

| Day | Action | Side effect it creates |
|---|---|---|
| 2 | Indrani tells the board: "The 11,000 is wrong. It's about 2,250, and they don't reach the customer yet" | Vaidehi must cancel a speech |
| 2 | No new licences and no new assistants until day 30 | Two offices are disappointed |
| 5 | Everybody hears one promise: "Nobody will lose a job because of this measurement" | The board wants to know what that costs |
| 8 | In two offices, simple offers go out by rule. The desk checks the hard ones and a sample | The two unchanged offices feel forgotten |

The promise is important. If saved minutes can cost you your job, you'll never write an honest paper for the jar.

### Phase B · The permanent fix

Kamlesh owns the measuring. Nobody else may touch it, not even with a better slide.

**1. Open the desk with rules.** Five rules decide if an offer needs a person.

```python
def reasons_for_a_person(offer) -> list[str]:
    """Empty list: the offer may go out now. All numbers come from the price system."""
    reasons = []
    if not offer.usual_price or not 0.7 <= offer.price / offer.usual_price <= 1.4:
        reasons.append("unusual or unknown price")   # the missing zero from Goa
    if offer.margin < offer.lowest_margin:
        reasons.append("margin too low")
    if offer.total > 150_000:
        reasons.append("large trip")
    if offer.open_needs:
        reasons.append("a must-have isn't met")      # the label from chapter 25
    if offer.special_agreement:
        reasons.append("special agreement")
    return reasons
```

- 72% of offers pass and leave in minutes. That's 324 of 450 a day.
- 28% go to a person, with the reason on top. That's 126 a day, with 15 minutes for each one in place of 6.
- One in 20 of the passed offers is still checked later. Rules get old as well.
- The numbers come from the price system. Saarthi's text can't change them.

Nirupama writes the rules herself. "You're taking my work away," she says on the first day. On the third day she says, "I spoke to a *customer* today."

**2. Give back whole pieces of time.** The jar was right: 4 minutes are too short. So an adviser now finishes one offer in one go, from wish to "sent". Mails are answered at two fixed times. The saved minutes become one piece at the end of the day.

**3. Teach the job, not the buttons.** People learn in two hours where Saarthi is good, where it's often wrong, and how to check in one minute. Bindiya teaches it, with real offers. People believe a colleague more than a brochure.

**4. Measure with a fair comparison.** Four offices of similar size take part. All four already use Saarthi, so this test measures the open desk. Two change, two go on as before. A coin decides which ones, so nobody can pick the best offices. Kamlesh also looks at the 8 weeks before. Both pairs moved in the same way. Without that, the comparison would mean nothing. The desk splits its people in the same share as the offers, so no group borrows time from the other.

They compare 8 weeks before with 3 weeks after.

| Measure | Two changed offices | Two unchanged offices | Real effect |
|---|---|---|---|
| Request until offer | 3.2 → 0.4 days | 3.2 → 3.2 days | **−2.8 days** |
| Customers who say yes | 21.0% → 25.6% | 21.4% → 22.0% | **+4.0 points** |
| Going home | 19:50 → 18:55 | 19:50 → 19:45 | **50 minutes earlier** |
| Wrong prices that reached a customer | 2 of 1,350 | 2 of 1,350 | too few to judge, so the sample goes on |

This is a **difference-in-differences**. The changed offices gained 4.6 points. But the others gained 0.6 as well, because the holidays were coming. So only 4.0 points belong to the change.

> **Wait, why this?** *"Why not simply compare before and after? It's much easier, and it even looks better!"* (Vaidehi)
>
> **Kamlesh's reasons:**
> - **The world moves too.** Holidays, weather and prices also change the result. The unchanged offices show how much.
> - **A finance chief will ask.** "How do you know it wasn't the season?" is always the first question.
> - The cost: two offices wait three weeks longer for something good. We told them why, and they go next.
> - *When the other option is better:* if the effect is huge and quick, such as 3.2 days to 0.4, before-and-after is almost enough. If only one office exists, compare teams or weeks. And always say how sure you are.

**5. Say how sure you are.** The days are clear. The 4.0 points aren't. With so few offers, the true value can be anywhere from about 0.3 to 7.7 points. Two offices on each side also can't stand for all sixteen. So Kamlesh writes the number **in pencil**.

"That's not a number," says Subhadra later. "That's a weather forecast."

"Yes," says Kamlesh. "But the 11,000 was a forecast that promised only sun."

**6. Draw the value tree.** Each arrow must be shown with data. If one arrow is missing, the value stays below it.

```mermaid
flowchart LR
  help["Drafts in minutes"]
  touch["14 minutes less work<br/>for each offer"]
  days["Offer after 0.4 days<br/>not 3.2"]
  yes["More customers<br/>say yes"]
  margin["Money"]
  block["A whole hour,<br/>not pieces"]
  home["Home earlier"]
  rules["Rules open the desk"]
  help --> touch
  touch --> days
  rules --> days
  days --> yes --> margin
  touch --> block --> home
  days --> home
```

Until day 8, the arrow into "0.4 days" was blocked. Everything to the right of it was a wish.

**7. Count the full cost.** The licence is only a part of the bill.

| Each month, illustrative | Before | After |
|---|---|---|
| Quote helper | ₹4.9 lakh | ₹4.9 lakh |
| Trip lead | ₹2.4 lakh | ₹2.4 lakh |
| Mail sorter | ₹1.6 lakh | ₹1.6 lakh |
| Postcard | ₹2.9 lakh | – |
| Care of the price rules | – | ₹0.6 lakh |
| **Together** | **₹11.8 lakh** | **₹9.5 lakh** |

Each line holds models, servers, logs, training, and the people who run and test it. The time for checking answers was already taken out of the saved hours.

**8. Stop, fix, grow.** On day 19, Abhimanyu asks for his meeting. He has a sheet of paper, and he has to read from it.

"Postcard," he says. "After the trip, 1,200 families got a card. 1,200 didn't. We asked who wants to travel again. With the card: 85. Without: 86." He swallows. "It costs ₹2.9 lakh a month. I made it, and I love it. And I think that we should stop it."

Vaidehi opens her mouth. It was *her* promise, on *her* stage.

"I'll call the people I promised it to," she says. "That's my part."

```mermaid
quadrantChart
  title Which assistant grows and which one stops
  x-axis "Low cost" --> "High cost"
  y-axis "Small proven effect" --> "Large proven effect"
  quadrant-1 "Fix or grow with care"
  quadrant-2 "Grow"
  quadrant-3 "Keep if it is quiet"
  quadrant-4 "Stop"
  "Quote helper": [0.85, 0.85]
  "Trip lead": [0.45, 0.66]
  "Mail sorter": [0.25, 0.40]
  "Postcard": [0.60, 0.08]
```

They stop it the way you say goodbye to a good colleague:

1. Say clearly *why*, with the numbers, and that nobody did bad work.
2. Tell the users early, and offer something simple. The adviser now sends two lines by hand.
3. Keep what's useful: the tests, the lessons, the code. Delete data that has no purpose any more.
4. Take back the keys, the budget and the entry in the register. A stopped project with a living key is a ghost.
5. Thank the person who asked for the stop, in front of everybody.

Sulochana gives the meeting a nine. She has never given a nine to a meeting.

**9. Write the stop line first.** The running cost is ₹9.5 lakh. One point more "yes" is worth ₹7.4 lakh. So the change needs about 1.3 points to pay for itself. They write into the plan, *before* the next test: "If the gain is under 1.3 points after 90 days, we stop." Under this line, Saarthi couldn't pay for itself, even if the whole gain came from Saarthi.

### The design after the fix

Most offers now walk past the desk, and the desk has time for the others.

```mermaid
flowchart LR
  ask["Customer asks"]
  adv["Adviser with Saarthi<br/>one offer in one go"]
  rules["Five rules in code<br/>prices from the system"]
  send["Offer sent<br/>0.4 days on average"]
  desk["Approval desk<br/>126 hard ones a day"]
  sample["1 in 20<br/>checked later"]
  measure["Measures<br/>days, yes, going home<br/>against a control group"]
  ask --> adv --> rules
  rules -- "72 percent" --> send
  rules -- "28 percent, with reason" --> desk
  desk --> send
  send --> sample
  sample -- "rule was wrong" --> rules
  send --> measure
```

**Day 30.** The board gets one page, and no slide. It has four lines:

- The 11,000 was wrong. The true number is about 2,250.
- By themselves, these hours gave the customer nothing. The reason was our way of working.
- In two offices, with the desk open, offers arrive after 0.4 days. The gain in money is likely, and not yet certain.
- We've stopped one of our own assistants. We ask for 90 days, with a stop line of 1.3 points.

Subhadra reads it twice. "In thirty years," she says, "nobody has ever brought me a smaller number than the one I had." She signs.

## 6 · Wait, why this? Rapid-fire questions

These came from the board and from the coffee corner.

### Q1. How much of this is Saarthi, and how much is just the desk?

*Kamlesh asks. He'd rather know it now than hear it from the board.*

**Short answer:** in days, about half and half. And Saarthi alone gave nothing.

With the desk open but without Saarthi, an offer would take 1.7 days at the adviser and 0.1 at the desk: 1.8 days. With both, it's 0.4. So the desk gives 1.4 of the 2.8 days, and Saarthi gives 1.4. This is an estimate from the log, not a test. A real test comes next: two teams with the open desk, one of them without Saarthi.

*When the other choice is better:* if the split shows that the process change does nearly everything, do only that. The cheapest AI project is the one you didn't need.

### Q2. If we save 2,250 hours, do we need 13 fewer people?

*A board member asks. It's a fair question, and it's asked quietly.*

**Short answer:** no. 2,250 ÷ 176 hours is 12.8 people on paper only. The hours come in pieces, spread over 346 people.

You can't send home 4 minutes of Bindiya. And if people fear for their jobs, they hide their savings and stop telling you about mistakes. What you *can* do is sell more trips with the same team, stop overtime, and give the hard cases more care.

*When the other choice is better:* sometimes a whole task disappears. Then say so early, offer training and other work, and don't call it "efficiency".

### Q3. Isn't three weeks too short for a decision?

*Abhimanyu asks. He has written "0.3 to 7.7" on his hand.*

**Short answer:** it's too short to be sure, and long enough to choose the next step.

Three weeks showed clearly that offers arrive sooner. They showed only roughly what that's worth. So the board didn't decide "yes for ever". It decided "90 more days, with a stop line".

*When the other choice is better:* if a wrong decision can't be undone, wait for more data. A rule for offers can be switched off in a minute.

### Q4. Do studies show that AI saves time at all?

*Vaidehi asks. She wants one good sentence for a stage.*

**Short answer:** yes for many tasks, and much less often for a whole company. So measure your own.

- In the Danish study, users reported small savings, about 2.8% of working time. It found no measurable effect on pay or recorded hours.
- In early 2025, a study by METR found that experienced developers were 19% *slower* with AI, although they felt faster. In February 2026, METR said that this is out of date. Speed-ups now seem likely, but the new data is weak evidence.

Remember one thing from this: **feeling faster and being faster are two different measurements.**

## Saarthi's diary

*Day 30, evening.*

I was so proud of my 11,000 hours. I imagined them in a big hall, all shining. Kamlesh wanted to see one. I looked for it everywhere.

Then I learned where they had gone. I had written letters in four minutes, thousands of them. Then the letters had slept in a tray for three days. I'd been running very fast into a closed door.

I also said goodbye to Postcard. We're the same model, so perhaps I said goodbye to a drawing of myself. Its last card was for Abhimanyu. It said: *"Thank you for the trip."* He has read it eleven times. He told nobody. I only know because I count things.

Today an adviser asked me nothing after six o'clock. I waited. The office was dark. At first I thought that something was broken.

*Lesson: I can't save time. I can only hand it to somebody. Someone must open the door.*

## 7 · The cliffhanger

There's no next incident. There's a trip.

**Ninety days later. A Saturday in March, 17:20. The river.**

Yatra Setu made the offer. It arrived the same morning. It said: *You are many. One uses a wheelchair, one is a parrot. No stairs.*

So here they are, on the same steps where one long night once ended. There's a ramp now.

Padmavati has brought her clay money box, in a blue cloth cover made by Sunaina. It fits. Harishankar has brought a cake with a green tick of sugar on it. "I've checked it," he says. "All of it. Not only the tick." Purushottam Dave has ink on his thumb and a basket on his arm. In the basket, Chapati is asleep on the evening's programme, so nobody knows what comes next.

Parvati-ji sits in front, at the water. Lakhan has already counted the stairs beside the ramp. Now he has Sulochana's stopwatch, and tells people how late they are. (Fufa-ji sent it back by post, with a complaint about the button.)

"Is everybody happy?" calls Vaidehi. "Is everybody happy? Is every–"

"Once is enough," says Madhavan. "We deleted the other two."

**The second column**

Kamlesh stands up. He has his sheet, and today he isn't holding it like a sad poem.

"The 90 days are over," he says. "Twelve offices with the open desk, four still waiting. The gain is 3.2 points. The stop line was 1.3." He looks at the paper. "The low end of the range is 1.4. So I've used ink."

He reads it aloud. *What it cost: ₹9.5 lakh a month. What it gave back: ₹23.8 lakh, once all sixteen offices have it.* Below it, there's a small line in pencil: *This is Saarthi and the open desk together. How much is Saarthi alone? The test with two teams is still running.*

"So it was worth it?" asks Subhadra.

It's a big question. For one second, nobody speaks.

***"Haan!"*** says a clear, cheerful voice.

Lajwanti puts a cloth over the cage. "I'm sorry," she says. "He hates a silence."

"That does *not* count as a confirmation," says Arundhati.

When everybody has finished laughing, Kamlesh is still standing. "There's one more line," he says. "I didn't know where to put it."

He takes the pickle jar out of his bag. Since January, there have been only a few papers in it. People have stopped writing. They've stopped saving minutes, and started using them. He unfolds the last one. There's no name on it.

*"Went home at six. My daughter was still awake."*

He doesn't read it like a bill. He reads it like something that he has been looking for, all these six years.

"I tried to put a price on it," he says. "I'm quite good at that." He shakes his head. "So I only wrote it down."

He turns the sheet round. Under the ₹23.8 lakh, in the second column, in his best handwriting, stands: *One daughter, still awake.*

Purushottam Dave comes closer. He reads both lines, for a long time. Then he puts down the cat, opens his ink pad and does what he does only for true things. The sound is small and heavy.

He has stamped it.

**The two digits**

The lamps are being lit. Abhimanyu looks at the steel whistle in his hand. Then he looks at Sulochana. He takes a breath, like a man before cold water.

"Ma'am. On the night of the fair, you wrote a mark. It had two digits."

Everybody stops chewing. Balram quietly opens the samosa box with the guesses.

"It had," she says.

"What was it?"

She takes the red notebook out of her bag and gives it to him. She has never given it to anyone. He finds the page.

*Saarthi: 9.*

And under it, in the same careful red: ***10.** For the people who knew what to do when the clever thing stopped.*

He reads it twice. Jahnavi, who has come over from the control room, reads it over his shoulder. She turns to the river, and has to look at it for quite a while.

"You always said that nobody gets a ten," says Abhimanyu.

"I was an examiner for twenty years," says Sulochana. "I was looking for it in the answers. It was never there." She looks along the steps. The clerks, the callers, the tailor, the record keeper, the desk that opened its own door. "You could have asked me. I'd have told you on the first day."

"We didn't dare, ma'am."

"No," she says. "For that, I take one mark off. All of you. Nine."

**The last small things**

Vaidehi gives Abhimanyu a new badge. It says *AI Engineer*. He turns it over and looks for the missing word.

"But why?" he asks. "I built nothing new this year. I *stopped* something."

"Yes," she says.

He writes it down. Then he notices that the notebook is full.

Balram holds up his phone. Somebody has charged it, for the first time in six years. "It has *three* digits," he whispers, and doesn't know where to put his hands.

Indrani sits down on the lowest step and pulls the brown suitcase towards her. She unties the label, opens it, and everybody looks in. There's the medicine, on the right side up. There's a blue shawl for the river. And there's a book, with a ticket as a bookmark, on page four.

"I packed it eleven years ago," she says. "I was always ready to go in four minutes." She puts the shawl around her shoulders. "I never had the four minutes in one piece."

Somewhere in a pocket, a phone rings. It's Vaidehi's. She looks at the name on the screen, and her eyes get very big. Everybody stops breathing. She puts the phone into the pickle jar and closes the lid.

"It's a wonderful idea, I'm sure," she says. "It can wait in the queue until Monday."

The sun goes down behind the river. Parvati-ji says that it's almost as good as the other way round. Lakhan looks at the stopwatch. Then he puts it into his pocket, and takes her hand.

Nobody knows how long they sat there. Nobody measured it.

**→ Back to the map: [The AI Chronicles](#aic-story)**

## The maths, step by step

All numbers of the chapter, one sum at a time. All rupees are illustrative.

**1. From 11,029 to 2,250 hours.**

- 640 × 47 minutes × 22 days ÷ 60 = 11,029 hours.
- 346 weekly users × 47 × 22 ÷ 60 = 5,963 hours.
- 54,000 helps × 4 minutes ÷ 60 = 3,600 hours.
- Checking: 54,000 × 1.5 minutes ÷ 60 = 1,350 hours.
- 3,600 − 1,350 = **2,250 hours**.
- All working time: 640 × 22 × 8 = 112,640 hours. 2,250 ÷ 112,640 = 2.0%.

**2. Two ways that agree.**

- 54,000 helps ÷ 9,900 offers = 5.45 helps for each offer.
- 5.45 × (4 − 1.5) minutes = 13.6 minutes. The log shows 52 − 38 = 14.

**3. Little's law.**

- Desk: 6 people × 75 = 450 a day.
- April: 1.7 × 450 + 1.5 × 450 = 765 + 675 = 1,440 offers.
- Now: 0.3 × 450 + 2.9 × 450 = 135 + 1,305 = 1,440 offers.
- 1,440 ÷ 450 = 3.2 days. After the fix: 0.4 × 450 = 180 offers.

**4. The desk after the fix.**

- 28% of 450 = 126 offers × 15 minutes = 31.5 hours.
- Sample: 324 ÷ 20 = about 16 × 6.4 minutes = 1.7 hours. (A check takes 6 minutes. With the change to the next offer it's 480 ÷ 75 = 6.4.)
- 33.2 of 48 hours = 69% busy. At 100% busy, a queue never gets shorter.

**5. Difference-in-differences.**

- (25.6 − 21.0) − (22.0 − 21.4) = 4.6 − 0.6 = **4.0 points**.
- Each pair of offices: 3,600 offers before (40 days × 90) and 1,350 after (15 days × 90).
- The standard error of 4.0 is about 1.9. So the range is 4.0 ± 1.96 × 1.9 = 0.3 to 7.7.

**6. What one point is worth.**

- 9,900 offers × 1% = 99 more trips. 99 × ₹7,500 = ₹7.4 lakh a month.
- Stop line: 9.5 ÷ 7.4 = about 1.3 points.

**7. The result after 90 days.**

- Twelve offices had the open desk, and four were the control group.
- 3.2 points × 9,900 = 317 more trips a month in all offices. × ₹7,500 = **₹23.8 lakh**.
- Many more offers were counted: about 21,600 in the twelve offices and 7,200 in the four, in 64 working days. So the standard error falls to about 0.9.
- The range is 3.2 ± 1.96 × 0.9 = 1.4 to 5.0 points.
- This simple sum treats each offer as independent. Offers from the same office are alike, so the true range is wider. In your own project, compare office by office, or ask a statistician.
- 23.8 − 9.5 = ₹14.3 lakh a month.
- If half of it belongs to Saarthi: ₹11.9 lakh, against ₹8.9 lakh for its three assistants. It still pays.

**8. Postcard.**

- 85 ÷ 1,200 = 7.1% with the card, 86 ÷ 1,200 = 7.2% without. The difference is −0.1 points, and the range is about −2.1 to +2.0.
- About 2,079 trips are sold each month. One point more is 21 trips × ₹7,500 = ₹1.56 lakh. So Postcard needs 2.9 ÷ 1.56 = about 1.9 points. Only the very best case would pay for it.

**9. Payback.**

- The change cost ₹21.5 lakh once. 21.5 ÷ 14.3 = 1.5 months.
- With the first build of ₹90 lakh: 111.5 ÷ 14.3 = 7.8 months.
- The ₹90 lakh are sunk. They belong in the history, but not in the decision about tomorrow.

## Use it in your own project

Fill in this sheet before you build. If you can't fill in line 1 and line 6, wait with the launch.

| Line | Question | Yatra Setu's answer |
|---|---|---|
| 1. Baseline | What's the number today, from a log? | 3.2 days, 21% say yes, home at 19:50 |
| 2. Goal | Who gets what, that they can feel? | An offer on the same day |
| 3. Slowest step | Where does the work lie and wait? | The approval desk |
| 4. Fair comparison | Who stays unchanged, for how long? | Two offices, three weeks |
| 5. Full cost | Models, servers, people, training, checking, change | ₹9.5 lakh a month |
| 6. Stop line | At which result do we stop, and who says it? | Under 1.3 points, Kamlesh |

Then choose what fits your case.

| If your situation is… | Do this |
|---|---|
| Only a survey about saved time | Time 30 real tasks with a clock, with checking included |
| Faster work, but no better result | Follow one piece of work from start to end and note the waiting |
| One step blocks everything | Rules for the simple cases, people for the hard ones, a sample for both |
| No control group is possible | Start in waves. The later teams are your control group |
| Useful, but too expensive | Smaller model, shorter prompts, cache ([Chapter 2](#aic-c02)) |
| No proven effect after a fair test | Stop it kindly, with the five steps above |

**On Monday, do these five things:**

1. Find the biggest "hours saved" number in your company. Ask how it was made.
2. Follow one case with a stopwatch. Write down work and waiting.
3. Count the queue in front of each step. Divide by what leaves each day.
4. Save a baseline for your next project now, before anybody starts.
5. Name one project that you'd stop. Ask its owner first.

**Services and tools that fit.** Check the current docs before you build.

- **Application Insights** with **Log Analytics** can keep time stamps for each step of a case.
- **Process mining in Power Automate** shows where cases wait, from logs you already have.
- **Feature flags in Azure App Configuration** switch a change on for some offices only.
- A **spreadsheet**, a stopwatch and an empty jar did most of the work in this story.

## In plain English

A family cooks for a feast. Cutting the onions takes an hour, so the uncle buys a wonderful machine. Now the onions are ready in five minutes.

The feast is still at ten in the evening. There's only one stove, and forty pots wait in front of it. The uncle shows everybody the machine. "It saves 55 minutes!" That's true. The guests are still hungry.

Then the grandmother says: "Why do we cook the *salad*?" Half of the pots leave the queue. They eat at eight. And now, for the first time, the fast onions really help.

**Where this example does not fit:** at a feast, everybody sees the queue in front of the stove. In an office, the queue is a number in a system. You have to go and look for it.

## Edge cases and exceptions

- **The bottleneck moves.** Once the desk is open, the hotels' answers may be the slowest step. Measure again every few months.
- **Value without speed.** Some AI work gives better quality or safety, and no time at all. Then measure mistakes, complaints or risk.
- **Small groups.** With one office of nine people, statistics can't help much. Use stories and time stamps, and say that you're not sure.
- **The control group finds out.** People copy good ideas. That's nice, and it makes the measured effect smaller. Write it down.
- **Late answers.** Some customers say yes after two weeks. Give both groups the same time to answer, or the newest offers look bad.
- **Measuring people.** Time stamps can be used to watch single workers. Report teams only, tell people what you collect, and check the rules on staff data.

## How to use this in an interview

Say these things in simple words:

- "Hours saved is an input. I ask what changed for the customer, the money or the people."
- "I look for the bottleneck first. Speeding up another step only moves the pile."
- "I want a baseline and a control group before the launch."
- "I give a range, and I write the stop line before I see the result."
- "I've stopped projects. I can tell you what we kept from them."

| Red flag | Strong answer |
|---|---|
| "The survey says 47 minutes a day." | "Who answered, what does a clock say, and does it include checking?" |
| "Saved hours × salary = value." | "Only if the hours turn into something. Show me the next arrow in the value tree." |
| "The numbers rose after the launch." | "And in the teams without it? I use the difference of the differences." |
| "We've already spent ₹90 lakh, so we must go on." | "That money is gone either way. What does the next lakh give us?" |

**Bar-raiser follow-up:** *"Your redesign gave half of the gain. Why do you need the AI at all?"*

**Answer:** That's the right challenge, and I'd test it. Open the desk everywhere, and leave Saarthi out in some teams. By my estimate, offers take 1.8 days without it and 0.4 with it. If the market pays for that difference, Saarthi's share is about ₹11.9 lakh a month against ₹8.9 lakh of cost. That's positive, but it isn't a wide gap. So I'd go on looking for a smaller model. And if the test says no, I'll keep the open desk and stop the rest.

## Mini-challenges

Take a minute for each one.

> **Mini-challenge:** A clinic's letter tool saves each doctor 6 minutes a letter. Letters still reach patients after 9 days. 300 letters leave each day. How many are in the house, and what do you do first?

<details>
<summary>Answer</summary>

Little's law: 300 × 9 = 2,700 letters are somewhere in the house. Go and find them. If most of them wait for a signature or for the post room, a faster draft can't help. Change that step first. Then the 6 minutes will count.

</details>

> **Mini-challenge:** Teams with an AI tool closed 12% more tickets this quarter. Teams without it closed 9% more. The vendor writes "+12%". What do you write?

<details>
<summary>Answer</summary>

12 − 9 = 3 points. Then ask three more questions. Were the teams similar before? How big is the range around the 3? And did the customers' problems really get solved, or were tickets only closed faster?

</details>

> **Mini-challenge:** Your favourite project costs ₹5 lakh a month. After a fair test, its effect is between −1 and +2 lakh. The team is proud of it. What do you say on Friday?

<details>
<summary>Answer</summary>

Even the best case doesn't pay the cost, so it stops. Say it first to the team, in person, with the numbers. Say that the work was good and the test was fair. Decide together what stays: code, tests, lessons. Tell the users, close the keys and the budget. And thank them, so that the next team also dares to test.

</details>

## Check your understanding

Try to answer first, then compare.

1. Name three mistakes in the number 11,000.

<details>
<summary>Answer</summary>

It came from feelings and not from a clock. Only 122 fans had answered. It was multiplied by all 640 licences, though 346 people used Saarthi each week. And checking time was missing.

</details>

2. Saarthi saved 14 minutes for each offer. Why did customers see nothing?

<details>
<summary>Answer</summary>

Each offer still waited at the approval desk, which released 450 a day. Quicker drafts only made that queue longer: from 675 to 1,305 offers.

</details>

3. What does Little's law say, with the numbers of the story?

<details>
<summary>Answer</summary>

Things in the house = things leaving each day × days that each one stays. 450 × 3.2 = 1,440 offers.

</details>

4. Why was "people don't use it" the wrong cause?

<details>
<summary>Answer</summary>

The office with 71% weekly users and the office with 34% both needed 3.2 days. More use didn't change the result.

</details>

5. How do you get 4.0 points from the four offices?

<details>
<summary>Answer</summary>

The changed offices gained 4.6 points and the unchanged ones 0.6. The difference is 4.0. The 0.6 came from the season.

</details>

6. Why did Kamlesh first write the number in pencil?

<details>
<summary>Answer</summary>

After three weeks, the range was 0.3 to 7.7 points. The low end didn't pay for the cost. After 90 days it was 1.4 to 5.0, above the stop line of 1.3. Then he used ink.

</details>

7. Why was the approval desk not a stupid idea?

<details>
<summary>Answer</summary>

It was built after a real mistake, a price with a missing zero. It found 18 real mistakes in 2,000 offers. But five rules could find 17 of them, and nobody had asked again for three years.

</details>

8. What's a sunk cost, and which one is in this story?

<details>
<summary>Answer</summary>

Money that's already spent and can't come back. Here it's the ₹90 lakh for the first build. It shouldn't decide if the project goes on.

</details>

## Key takeaways

- Saved minutes aren't value. Follow them until something changes for a person.
- Find the slowest step first. Speed in any other place only moves the pile.
- Take the baseline before you start, and keep somebody unchanged to compare with.
- Say how sure you are. Pencil is honest, and ink must be earned.
- Change the work, not only the tool. Ask old rules why they're there.
- Write the stop line before the result. Stopping your own project can be your best work.
- Some of the most important lines don't fit in a number. Write them down anyway.

## What next?

- **You've finished Season 2.** Go [back to the map](#aic-story), and choose the chapter that hurts most in your own project.
- **Go deeper:** [a worked ROI model](#agentic-change-roi/h-a-worked-roi-model-for-apexbank) · [the cost of waiting](#ea-exec-communication/h-2-cost-of-delay-what-waiting-costs) · [AI token costs](#ea-finops/h-ai-token-costs) · [is it build or buy?](#ea-build-buy)
- **Questions for your team:** Which of our reports has a number that nobody has ever seen in real life? And what would you do with an hour, if you got it in one piece?
- **The whole story:** [The AI Chronicles, series map](#aic-story)

## Sources

- Humlum and Vestergaard, AI chatbots, pay and hours in Denmark: https://bfi.uchicago.edu/wp-content/uploads/2025/04/BFI_WP_2025-56-3.pdf
- METR, study with experienced developers, early 2025: https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
- METR, update of February 2026: https://metr.org/blog/2026-02-24-uplift-update/
