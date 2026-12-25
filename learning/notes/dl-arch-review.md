---
title: Ch 8 · The architecture review
track: Running the project
date: 2026-12-24
summary: A design is shown on 62 slides after five weeks of work, and one question breaks it. You learn a review cycle that takes one page and one hour, and see a real design with questions, answers and a decision.
---

"We can't change that now." Somebody says this in many projects, and usually right after a very good question. An architecture review brings that question to the table while the answer is still cheap. After this page, you can lead one with a single page of paper and one hour, and the author will thank you for it.

## Learning objectives

After reading this page, you'll be able to:

- Choose the right size of review for a decision
- Run the full cycle from the request to the check after go-live
- Turn wishes like "fast" and "safe" into scenarios with numbers
- Lead a 60-minute review that ends with a decision
- Tell a colleague that a design has a serious problem, and stay friends

## In short

Review a design **before** it becomes code. The author writes **one page**: goal, scenarios, options, picture, open questions. Three to five reviewers read it alone and write questions. Then everybody meets for one hour. They walk through the hard scenarios, for example "the data comes two hours late". The result is a short list of risks, a decision with a name on it, and a record. After some weeks you check whether the promise came true. A review isn't an exam. It is the cheapest place to find a mistake.

## The story

NeemTree Digital builds the new morning reports for Harbor & Pine, an asset manager on the US west coast. After five weeks of building (numbers of the story), the team presents the architecture to the client. Anjali, a senior developer, has prepared 62 slides.

Everybody is friendly. On slide 40, John, head of investment operations, says "impressive". There are twelve minutes left.

Then Sarah from compliance asks a question. "In March an auditor will ask me about one report from last June. Can I see which data that report used?"

Anjali looks at Arjun, the solution architect. The platform delivers new data every night, and the design writes it over the old data.

"No," says Anjali. "It's gone after one day."

"Then we can't use it," Sarah answers. "I'm sorry. I would have told you in week one."

The change costs three weeks. That evening Anjali is angry, mostly with herself. "Sixty-two slides. And the most important question wasn't on any of them."

"The question was fine," Arjun says. "The day was wrong. And I'm the one who set the day."

The next big decision is already on the table: what happens on a morning when the data arrives late? "This time," says Arjun, "one page. And Sarah reads it before anybody writes code."

## Words you need

| Word | Simple meaning |
|---|---|
| Quality scenario | One concrete situation with a number: what happens, and how the system must react |
| ADR | Architecture decision record: a short note of a decision and its reasons |
| Two-way door | A decision that is easy to undo |
| One-way door | A decision that is expensive to undo |
| Risk | A decision that can hurt a goal |
| Sensitivity point | A place where a small change has a big effect |
| Trade-off point | A place where one quality gets better and another gets worse |
| Condition | Something that must be done before the approval counts |
| Fitness function | An automatic check that a quality still holds |

## Key takeaways

- Review **early**. A question on day 3 costs an hour, and in week 5 it costs weeks.
- One page and good questions beat 60 slides.
- Talk about scenarios with numbers, not about tastes.
- Each review ends with a **decision, a name and a date**.
- Check later if the design really does what you promised.

## Choose the size of the review

After the lost three weeks, Anjali wants to be safe. "From now on, everything gets a review."

"The name of a log file too?" asks Arjun. "Ask two things. How hard is it to undo? How many people does it touch? Then choose your line."

| Size | When | Who | Time |
|---|---|---|---|
| **Small** | Easy to undo, one team | Author and one colleague | 30 minutes |
| **Medium** | Hard to undo, or touches the client, data or another team | Author, moderator, 3 to 5 reviewers | One page, 60 minutes |
| **Large** | New core system, many teams, high risk | Reviewers from outside the project too | Half a day to several days |

For the large one there is a well-known method called **ATAM**, from the Software Engineering Institute. It has nine steps and usually takes three to four days. The medium review on this page borrows its best idea: test the design with scenarios. Then write down risks, sensitivity points, trade-off points and non-risks (things we checked that are fine).

Who may decide? In the **advice process**, anyone may take a decision after asking the people it touches and the people who know the subject. Advice is not permission. For example, Anjali may choose the tool for the report pages, after a talk with the people who run it at night. In a client project, add one line: what costs the client money, time or risk is decided by the client.

> **Limit:** a big board that must approve everything slows teams. A 2019 survey by DORA found no evidence that formal approval from outside lowers the share of failed changes. How to run a good one is in [ADRs, RFCs and review boards](#ea-adr-rfc).

## The cycle in ten working days

"Ten days?" asks John. "For one page?"

"The meeting is one hour of it," says Arjun. "In the other days, people read alone and find the hole. Not on slide 40, in front of you."

Follow the arrow "not yet". It goes back to one page, not to five weeks of code:

```mermaid
flowchart TB
  A["Day 1: ask for a review<br/>author picks the size"] --> B["Day 2 and 3: one page<br/>author"]
  B --> C["Day 4 and 5: read alone<br/>reviewers write questions"]
  C --> D["Day 6: meet for 60 minutes<br/>moderator leads"]
  D --> E{"Decision?"}
  E -->|yes| F["Day 7: write the record<br/>author"]
  E -->|with conditions| G["Until day 10: do the conditions<br/>named owners"]
  E -->|not yet| B
  G --> F
  F --> H["After 6 weeks and 3 months<br/>check the promise"]
```

Read the last column before you invite people. They'll ask:

| Role | Task | Time needed |
|---|---|---|
| **Author** | Writes the page, answers, writes the record. Owns the design | 4 to 6 hours |
| **Moderator** | Keeps the time, asks quiet people, doesn't defend or attack | 2 hours |
| **Reviewers** | Read alone, send up to 5 questions, say what they would worry about | 1 to 2 hours |
| **Operations** | Always asks: "What do I do at night when this fails?" | 1 to 2 hours |
| **Decider** | One person. For client matters, somebody from the client | 1.5 hours |

Three rules keep the cycle honest:

1. The page goes out **two working days** before the meeting. No page, no meeting.
2. Author and moderator are never the same person. For example, Arjun leads the review of Anjali's design, and Anjali leads the review of Arjun's next one.
3. "Not yet" is allowed once. After that, the decider decides with the open risks written down.

> **Limit:** if the team can test the question in two days, test it. For example: "Can the tool make all reports in one hour?" Don't discuss that. Try it.

## Turn wishes into scenarios

"It must be reliable," says John. "Of course," says Anjali. Both nod, and each of them means something else. A wish can't be reviewed. A scenario can. Use this sentence:

> *When* [something happens] *while* [situation], *the system* [reaction] *within* [number].

| Wish | Scenario with a number |
|---|---|
| "Reliable" | When the job breaks at the last step, the reports are still ready by 6:00 |
| "Traceable" | When an auditor asks about any report of the last 7 years, we show its data within one day |
| "Easy to change" | When the client wants a new column, it is live within 5 working days |

Five or six scenarios are enough. Ask the client to put them in order. Say it word for word: *"If we could make only two of these really good, which two?"* John needs a long minute for the answer. "Ready by 6:00," says John. "And whatever Sarah needs."

For security, use the four questions of [threat modelling](#sec-threat-modeling). The first two are: What are we working on? What can go wrong? For example, somebody forwards the link to a report, and it opens without a login.

> **Mini-challenge:** make a scenario from this wish: "The reports page must be fast."

<details><summary>Answer</summary>

For example: "When 40 people open the reports page between 6:00 and 6:10, each of them sees the first page within 2 seconds." The client must confirm the numbers.

</details>

## Lead the 60 minutes

Half of the hour belongs to the scenarios. If the author still presents in minute 20, stop kindly and go there:

| Minutes | What happens | The moderator says |
|---|---|---|
| 0 to 5 | Goal and decision | "At the end we want one decision. John decides." |
| 5 to 10 | The author adds what isn't on the page | "We've all read it. What changed since then?" |
| 10 to 40 | Walk through the 3 hardest scenarios | "The data comes at 4:30. What happens now, step by step?" |
| 40 to 50 | List risks and non-risks | "Which of these could stop us?" |
| 50 to 60 | Decide, name owners and dates | "Say it in one sentence, please. I'll write it down." |

Good questions sound curious: *"What did you decide against, and why?"* · *"What do you know least about?"* · *"How do we notice that it's broken?"*

### Hard things, said kindly

Most sentences on the right bring a number, a question or an offer. None of them brings an adjective for the author:

| The hard thing | A way to say it |
|---|---|
| The design doesn't reach the goal | "At 4:30 I can't get to 6:00 with these numbers. Can you show me where I'm wrong?" |
| It's far too complicated | "Four people must run this at night. Which part could we leave out in version one?" |
| The author defends everything | "You don't have to win this. If we find a hole today, that's a good day for you." |
| The answer is no | "I can't support this version, because of point 2. If the copy is solved, I'm in. I'll help on Thursday." |

Tell the author about a big problem **before** the meeting, never for the first time in front of a client. If the design belongs to another vendor, ask first: *"What did you have to accept when you made this?"* For very hard talks, see [difficult conversations](#daily-difficult-conversations).

## Look at a whole system in one week

Sometimes a client says: "We have many services and everybody is tired. You have one week." That isn't a design review. You can't read everything, so you look for where it hurts.

Think of a doctor who sees a new patient. First comes "Where does it hurt?", and only then the tests.

Work in this order. The days are for illustration.

| Day | What you do | What you learn |
|---|---|---|
| 1 | Ask what hurts the business | Late changes, outages, lost customers or cost |
| 2 | Follow one real change from wish to production | Where it waits, and for whom |
| 3 | Read the version history | Which parts always change together |
| 4 | Look at live calls, alerts and night calls | What really depends on what |
| 5 | Give first findings | What you know, and what you only suspect |

Three signs deserve attention. If two services always change together, they may really be one. If a part has no owner, nobody will improve it. If one request passes through many services, one slow service can delay all of it.

Trust the live system more than an old drawing. Ask the people too, because tired teams usually know the worst spot.

At the end, don't give a final verdict or a big rewrite plan. Say: "These are the two places that cost you most. This is how I'd check them next month. This is what I didn't look at."

The common mistake is to start with the technology you like, and then find reasons to use it.

## A worked example

Anjali needs five hours for this page. The last two lines are the hardest: what is *not* clear?

```text
DESIGN PAGE   Morning reports when the data is late     Version 1
Author: Anjali   Moderator: Arjun   Decider: John   Meeting: day 6

GOAL      Reports ready by 6:00 Pacific, also on a bad morning
TODAY     File arrives 2:30. Load 40 min, checks 20, reports 50,
          publish 10. Total 120 min. Ready 4:30. Reserve 90 min
SCENARIOS 1 Job breaks at the end of "reports": still ready by 6:00
          2 File arrives after 4:00: John's team can still work
          3 Auditor asks for an old report: data shown in one day
OPTIONS   A Wait for the file, be late, send a message
          B Use yesterday's data for the missing part, clearly marked
          C Buy a second data source
PROPOSAL  B, with a saved step after load, checks and reports.
          Each day's data is kept and never written over
COST      About 25 person-days. Option C: about 90, plus yearly fees
NOT SURE  Is old data allowed in every report?
          How long do we keep the daily copies?
```

**Questions before the meeting**

Three questions have an answer. Rahul, the data specialist, finds the hole:

| From | Question | Anjali's answer |
|---|---|---|
| Suresh, operations | It breaks at 4:20. What do I do? | You start again at the last saved step, with one command |
| Rahul, data | What if the file is there, but half empty? | Good point, not solved. We need a count check |
| Sarah, compliance | Who sees that a number is from yesterday? | A line on top of the page. Is that enough? |
| John | How often is the file late? | 7 times in the last 250 working days |

**In the meeting: calculate scenario 1.** The job breaks at 4:20. Finding it takes 10 minutes.

- *Without* saved steps, all 120 minutes start again at 4:30. Ready at **6:30**. Too late.
- *With* saved steps, only reports and publishing run again: 50 + 10 minutes. Ready at **5:30**.

Then Rahul asks: "What is the latest time for the file, if one break happens too?" They add it up: 110 minutes until the break, 10 to notice, 60 to repeat. That's 180 minutes. So the file must be there by **3:00**. Without a break, 4:00 is enough.

**What they write down**

Five findings, and only the last one needs no owner:

| Kind | Finding | Owner |
|---|---|---|
| Risk | A half-empty file looks normal | Rahul: count check, by day 9 |
| Risk | Old data in a risk report could mislead a trader | John and Sarah: list of reports, by day 8 |
| Sensitivity point | The 50 minutes for reports. After a break they count twice. 15 more, and the 30 minutes of reserve are gone | Anjali: measure each night |
| Trade-off point | Keeping daily copies helps audits and costs storage | Sarah gives the period |
| Non-risk | Publishing twice doesn't create doubles | none |

**The decision, after 58 minutes**

> **Decided by John:** option B, with saved steps. If the file isn't there at 3:00, the job starts with yesterday's data. If the file comes later, a corrected version follows, clearly marked, and both versions are kept. **Conditions:** the count check works, and Sarah signs the list of reports where old data is allowed. In all other reports, the part stays empty with the text "data not yet available". **Rejected:** A, because the desk can't work without numbers. C, because 7 late days don't justify the cost. **Look again** if the file is late more than 3 times in one month.

This is how a bad morning works now:

```mermaid
flowchart TB
  A{"File there at 3:00?"} -->|yes| B["Load, save the step"]
  A -->|no| Y["Take yesterday's data<br/>and mark it"]
  Y --> C
  B --> C["Check and count, save the step"]
  C --> D["Make reports, save the step"]
  D --> E["Publish"]
  D -.->|break| D
```

Anjali writes the ADR the next morning. The format is in the [template collection](#ea-templates).

**After three months.** The file was late twice. Both times the desk had its reports before 6:00. An automatic check now warns the team when the report step takes more than 60 minutes. Such a check is called a **fitness function**.

On the wall, Anjali keeps a list of the things that the review missed. The daily copies grow faster than planned. And nobody thought of holidays. On the first US holiday without a file, the system sent a false alarm. Suresh checked it, wished everybody a happy holiday and added a line to the list.

> **Mini-challenge:** the report step has become slower, from 50 to 75 minutes. The file arrives at 2:30, and the job breaks at the end of the reports. When are the reports ready, with saved steps?

<details><summary>Answer</summary>

40 + 20 + 75 = 135 minutes until the break, so 4:45. Plus 10 minutes to notice: 4:55. Plus 75 + 10 to repeat: 6:20. Too late. The team must act before that, for example by running reports in parallel.

</details>

**The checklist to copy**

```text
ARCHITECTURE REVIEW   Design: ________   Date: ________
Before
[ ] One page, sent 2 working days ahead. Decider named
[ ] 3 to 6 scenarios with numbers, confirmed by the client
[ ] At least two real options
In the meeting
[ ] Goal: which number must be reached?
[ ] Bad day: late, double, half empty, broken in the middle
[ ] Data: who owns it, who sees it, how long do we keep it?
[ ] Security: what can go wrong?
[ ] Operations: how do we notice, what do we do at night?
[ ] Cost: to build, and each month
[ ] Change: which part will change most? How do we get out?
[ ] Simple: what can we leave out in version one?
After
[ ] Decision: yes / yes with conditions / not yet    By: ________
[ ] Risks with owner and date. Record written within 1 day
[ ] Check on: ________ (6 weeks) and ________ (3 months)
```

## What goes wrong

In the story, the first two happened in one afternoon:

| Mistake | What you see | What to do |
|---|---|---|
| The review comes after the build | "We can't change that now" | Ask for it when the first option is on paper |
| A presentation fills the hour | Questions start in minute 50 | Send the page, start with scenario 1 |
| Nobody decides | The same topic comes three times | Name the decider on the page |

## Say it in an interview

**How do you run an architecture review?**

> "I do it early, before code. The author writes one page: goal, scenarios with numbers, options and open questions. Reviewers read it alone and send questions two days later. Then we meet for an hour and walk through the hardest situations, for example late data or a broken job. I always invite operations and security or compliance. At the end one named person decides, with conditions and dates. Later I check whether the design did what we promised."

Put your own example here: a review in which one question changed the design.

**A senior colleague's design has a serious mistake. How do you say it?**

> "I say it before the meeting, alone. I bring numbers and not opinions, and I ask them to check my calculation. For example: if the file comes at four thirty, I can't reach six o'clock. Where am I wrong? That leaves room for both of us. Sometimes I am wrong. If I'm right, the author can present the better version and keep the respect of the group. And I clearly say which parts I like."

Put your own example here: a hard message to an experienced person, and how the work together went on.

**Do you need an architecture board?**

> "For a few things, yes: large trade-offs, shared platforms and big costs. For the daily decisions I prefer advice. The team asks the people who are touched and the experts, then it decides and writes a short record. A board that approves everything becomes a queue, and I know of no good evidence that it makes changes safer. If a client has a board, I respect it. I bring one page, a clear question and a proposal, and I ask for a date."

Put your own example here: a board that helped you, or a queue that you made shorter.

## Check your understanding

**1. When is a 30-minute chat enough?**

<details><summary>Answer</summary>

When the decision is easy to undo and touches only one team.

</details>

**2. What makes a scenario better than a wish?**

<details><summary>Answer</summary>

It names a situation, a reaction and a number, so you can test the design.

</details>

**3. What is a sensitivity point in the example?**

<details><summary>Answer</summary>

The 50 minutes for the reports. After a break they count twice, so a slower step quickly endangers the 6:00 goal.

</details>

**4. The decider can't attend. What do you do?**

<details><summary>Answer</summary>

Move the meeting, or ask for a deputy with the right to decide.

</details>

## Self-check

- Which decision in my project is hard to undo and was never reviewed?
- Can I write its three hardest scenarios with numbers today?
- Which past decision should I check now: did the promise come true?

## Sources

- [ATAM collection, Software Engineering Institute](https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/): nine steps, three to four days, risks and other findings.
- [Streamlining change approval, DORA](https://dora.dev/capabilities/streamlining-change-approval/) and the [2019 report](https://dora.dev/publications/pdf/state-of-devops-2019.pdf). This is about change approval in general, not about architecture boards.
- [Architecture advice process, InfoQ, 2026](https://www.infoq.com/news/2026/03/architecture-advice-process).
- [Threat Modeling Cheat Sheet, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html): the four questions.
- [Architectural fitness function, Thoughtworks](https://www.thoughtworks.com/radar/techniques/architectural-fitness-function).
