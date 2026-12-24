---
title: Interview · 40 questions on delivery and teams
track: Running the project
date: 2026-12-24
summary: Forty interview questions on methods, Scrum, flow, reviews, releases, clients, teams, measures and rescue. Each has a spoken answer with a place for your own example, and a weak answer to avoid.
---

The door closes, and somebody gives you a glass of water. "So, tell me about a project that went wrong." You know the answer, because you were there. But the first sentence doesn't come.

After this page, you'll have a first sentence for 40 such questions, and a fixed place in each answer for your own true example.

## Learning objectives

After reading this page, you'll be able to:

- Answer 40 common questions on projects and teams in about one minute each
- Put your own true example into the right place
- Hear the difference between a strong and a weak answer
- Say honestly what you have not done yet

## In short

Interviewers want to know how you think and what you really did. A good answer has four parts: a clear position, two or three steps, a real example, and a limit. The answers here give you the first, second and last part. The example must be yours. That's why you see **[your example]** in many answers. Never read an answer as your own story. If you don't have an example, say: "I haven't done this myself. I would start like this." The small examples and numbers inside the answers are invented too, except for the named studies and guides. Replace them, and say "I would" where you don't work in this way yet.

## How to use these answers

Answer aloud before you read, even if only the cat is listening. The other way round, you only remember our words.

```mermaid
flowchart TB
  A["Read the question and answer aloud, one minute"] --> B["Read the answer here"]
  B --> C["Put your true example in its place"]
  C --> D["Change the words until they sound like you"]
  D --> E["Say it again next day without the page"]
```

Most examples are too long. You have 20 to 30 seconds for the place marked **[your example]**, so take one sentence for each part.

| Part | One sentence | Take care |
|---|---|---|
| Situation | "At a client in the energy sector..." | No client name if it's secret |
| Problem | "Two teams changed the same interface" | One problem, not five |
| Your part | "I wrote the agreement and led the talk" | Say "I" for your work, "we" for the team |
| Result | "After that, we had no surprise in three releases" | Only numbers that you can defend |

## Group 1: Project life and methods

Chapters: [From first meeting to handover](#dl-lifecycle) and [Which method fits?](#dl-method)

### Q1. How do you start a new project?

"I start with three questions: what should be better for the client at the end, how will we measure it, and who can decide? Then I look for the biggest unknown. It may be old data, another supplier or a legal rule. In the first weeks I want a small piece that runs through all parts of the system, even if it does very little. It shows problems that no document shows. I also agree how we work: meetings, the meaning of done, and how we handle change. [your example] A long plan can come after that, when we know more. I tell the client openly which parts of the plan are still guesses."

**Weak answer:** "I make a detailed plan for all months and then we begin." (No goal, no unknowns, no client.)

### Q2. Waterfall or agile: which one do you prefer?

"It depends on three things: how clear the need is, how expensive a late change is, and how often the client can give feedback. If the need is unclear and a change is cheap, short cycles fit. If something can't be changed later, like a building or a legal date, I want clear stages and approvals. Many projects need both: fixed gates for money and safety, and short cycles for the software inside. [your example] I also say what the choice costs. Short cycles need a client who has time every week. If nobody has it, the method will not save us."

**Weak answer:** "Agile is always better, waterfall is old." (An opinion without a reason.)

### Q3. When would you not use Scrum?

"Scrum helps when a team builds one product and needs to learn in steps. I'd look for something else when the work comes in without warning, for example support tickets. There, a flow system like Kanban fits better, because nobody can plan two weeks of incidents. I'd also be careful when no one can act as Product Owner, because then decisions wait. And for a very small job of a few days, the meetings cost more than they give. [your example] In such cases I keep the useful ideas: small steps, visible work and a regular look back. I don't call it Scrum only to please somebody."

**Weak answer:** "Scrum works for everything if people have the right mindset." (It blames people for a bad fit.)

### Q4. What does an architect do during delivery, after the design is ready?

"The design is never fully ready, so I stay close to the work. I do four things. I explain the reasons behind decisions, so that the team can decide small things alone. I look at the risky code changes and interfaces. I check that qualities like speed and security are tested, not only promised. And I update decisions when we learn something new. [your example] I try not to be the person everybody waits for. If each question must come to me, I'm a bottleneck. A good sign is that developers bring a proposal with options and not only a question."

**Weak answer:** "I give the documents to the developers and move to the next project." (Nobody owns the result.)

### Q5. How do you hand over a finished project?

"A handover starts in the middle of the project, not in the last week. I write a list of topics: release, monitoring, common errors, contacts, open risks. For each topic I want one person on the other side. A topic is done when this person has done it once without our help. A document supports that, but it's not the proof. Before we leave, we agree how long we help after go-live and which rule ends that period. [your example] I also hand over the uncomfortable parts, like known defects and shortcuts. If I hide them, the next team finds them on a bad day."

**Weak answer:** "We send all documents and have a final call." (No proof that anyone can run it.)

## Group 2: Scrum and the backlog

Chapters: [Scrum, one full sprint](#dl-scrum) and [Stories, slices, ready and done](#dl-backlog)

### Q6. Explain Scrum in one minute.

"Scrum is a light framework for work where we learn on the way. A small team, typically ten people or fewer, works in Sprints of one month or less. The Product Owner decides the order of the work. The Developers decide how to build it and how much fits. The Scrum Master helps everybody to use Scrum well. Each Sprint has a goal. Every day the Developers check the way to that goal. At the end, they look at the result with the stakeholders, and then at their own way of working. What matters to me is the loop: make something usable, look at it, change the plan."

**Weak answer:** "Daily stand-up, story points and two-week sprints." (Only habits. Story points are not even in the Scrum Guide.)

### Q7. What do you do when the team doesn't finish the Sprint?

"One time is information, not a crisis. I ask first if we reached the Sprint Goal. If yes, some open items don't matter much. If no, I look for the cause with the team. Did we take too much? Was a story too big? Did other work come in from outside? Did testing start only on the last day? Unfinished work goes back to the backlog, and we don't show it as done. [your example] Then we change one thing in the next Sprint, for example smaller stories or space for support. If it happens again and again, our planning is a wish and we must take less."

**Weak answer:** "We extend the Sprint or work at the weekend." (It hides the cause and tires the team.)

### Q8. What makes a good user story?

"A good story says who needs something and why, and it is small enough to finish in a few days. I like a story that gives the user something visible, even if it's simple. So I cut through all layers and don't make one story for the screen and one for the database. Then I ask for two or three examples: given this, when I do that, then this happens. The examples often show questions that nobody asked before. [your example] The text can be short, because the talk about it matters more. If a story needs two pages, I think it's three stories."

**Weak answer:** "It follows the format 'As a user I want'." (A form without value, size or examples.)

### Q9. What is the difference between acceptance criteria and the Definition of Done?

"Acceptance criteria belong to one story. They say what this feature must do, for example: a user without the right role can't approve. The Definition of Done is the same for all work. It is our quality level: reviewed, tested, security checked, notes written, ready to release. A story needs both. If the criteria are met but the test is missing, it is not done. I agree the Definition of Done with the client too, because the word causes many conflicts. [your example] When somebody says 'done', I like to ask: could a user work with it tomorrow?"

**Weak answer:** "They are more or less the same." (This is how 'done, but not tested' starts.)

### Q10. A Product Owner has no time for the team. What do you do?

"Waiting for answers costs money, so I show that with facts and without blame: these five questions waited six days, and this story was built twice. Then I ask what would work for them. Perhaps one fixed half hour each day is easier than many messages. If they really have no time, we need a person who may decide in their place, in writing and with clear limits. [your example] A person from our side can prepare options and details, but should not silently decide about the client's business. If nothing changes, I bring it to the steering meeting as a risk, with the effect on the date."

**Weak answer:** "We make the decisions ourselves and hope they agree." (It looks fast until the first demo.)

## Group 3: Flow, distance and many vendors

Chapters: [Kanban and flow](#dl-flow) and [Teams far apart](#dl-distributed)

### Q11. Why do you limit work in progress?

"Started work gives no value. Only finished work does. When everybody has four open tasks, each task waits most of the time. People switch, forget details and find problems late. With a limit, a person who has finished helps to finish something else before starting new work. It feels slow in the first week, because somebody may have to stop and help. Then the time per item usually becomes shorter and easier to predict. [your example] I choose the first limit with the team and change it when we see data. A limit that nobody notices is too high."

**Weak answer:** "So that people don't have too much stress." (True in part, but it misses the flow.)

### Q12. How do you handle support tickets beside project work?

"Hidden support is a common reason for missed plans, so I put both kinds of work in one place. Then I look at the numbers of the last weeks: how much time did support really take? I reserve that part and plan the project with the rest. One person per week can take the tickets first, so that the others can work without breaks. We also agree what really is urgent, with the client. [your example] And I look at the repeated tickets. If the same problem comes ten times, a fix is better than ten quick answers."

**Weak answer:** "The team does tickets when they have free time." (There is never free time.)

### Q13. The client asks when a piece of work will be finished. How do you answer without guessing?

"Our finished work gives me the answer. Perhaps, for work of the same kind, 85 of the last 100 items took eight days or less. Then I say: 'Eight days or less, in about 85 of 100 cases.' So the client gets a time and how sure I am. For a larger group of work, I look at how many items we finish per week. With a low and a high value, I give a range. [your example] I say what the range depends on and when I'll update it. If we have no history, I tell them that too, and offer a date for a better answer."

**Weak answer:** "Two weeks, no problem." (It pleases today and hurts in two weeks.)

### Q14. How do you work with a team that has almost no common hours with you?

"With so few common hours, we can't talk about everything. So writing becomes part of the work. At the end of the day, each side leaves a short note in one fixed place. It says what is done, what is blocked, the next step, and which decision we need by when. The few common hours are for decisions and difficult topics, not for status. We share the early and late calls fairly, so that it's not always the same side. [your example] I also give each side work that it can finish alone. If every task needs an answer from the other side of the world, each question costs a day."

**Weak answer:** "Our team is flexible and works at night." (It works for some weeks, then people leave.)

### Q15. Five vendors, one system, and everybody blames the others. What do you do?

"Usually one owner is missing. Each vendor does its own part well, and nobody owns the space between. So I ask the client to name one person who owns the integration, with the right to decide. Then we write a one-page agreement for each interface. It names the owner on both sides, the data, the errors, the version, and the notice before a change. We test together early with simple data, not at the end. [your example] When something breaks, we look at the message and the time it was sent, not at the company. Facts make the talk calmer. The contract still matters, but it should not be the first tool."

**Weak answer:** "I escalate to the client and prove it's not our fault." (Perhaps right, but the system still doesn't work.)

## Group 4: Reviews

Chapters: [The code review cycle](#dl-code-review), [The architecture review](#dl-arch-review) and [The UI and UX review](#dl-ux-review)

### Q16. What do you look for in a code review?

"The purpose comes first: does this change solve the right problem, and is this the right place for it? Then design, correctness, security and tests. Names and style come last, and tools can check most of that. I don't ask for perfect code. I ask if the system is clearly better after the change than before. My comments say why, and I mark small wishes as optional, so the author knows what blocks. [your example] I also say when something is good. If a change is too big to understand, I don't pretend. I ask the author to split it or to walk me through it."

**Weak answer:** "I check naming, formatting and comments." (A tool can do this. The risk stays unseen.)

### Q17. Reviews take days in your team. How do you make them faster?

"Do we lose the time before the first look, or in many rounds? I measure that before I change anything. Most often it's the waiting. Then we agree that a review gets an answer within one working day, and that reviews come before new work. Smaller changes help the most. Google published that its middle change was only 24 lines and that the full review took less than four hours. That's one company, not a target for us, but it shows the direction. [your example] For teams in different time zones, I like to approve with small comments, so that the author doesn't lose a day. For a hard topic, a short call is faster than ten comments."

**Weak answer:** "I remind people every day." (It treats the sign and not the cause.)

### Q18. How do you review code written with AI tools?

"The same rules apply: the person who opens the change owns it and must be able to explain it. I look more closely at a few things. Does the library really exist, and do we allow it? Are errors and permissions handled? Do the tests check behaviour, or do they only repeat the code? AI makes it easy to produce a lot of code, so I'm strict about size. [your example] An AI reviewer can do a first pass, but a person approves. I also ask the client which tools are allowed and what data may go into them. That must be clear before the first line."

**Weak answer:** "AI code is tested by the AI, so we approve faster." (Nobody owns it.)

### Q19. How do you run an architecture review without making people afraid?

"People are afraid when they feel judged. So my first sentence is: we review the design, not the person. Then I ask the team to describe two or three situations that matter. For example: the data platform is two hours late, what happens? Such situations lead to better talks than general questions about quality. We write down risks, open questions and decisions, each with an owner. I ask questions before I give advice, because the team knows things that I don't. [your example] I like to do it early and small, when a change is still cheap. A review shortly before go-live mostly produces fear and excuses."

**Weak answer:** "A board checks the design against the standards and approves it." (It checks rules and may miss the real risk.)

### Q20. Why do you write down architecture decisions?

"After six months, nobody remembers why. A short record of one page is enough: the situation, the decision, the other options and the consequences, also the bad ones. New people understand the system faster, and we don't have the same discussion three times. When a decision changes, I don't edit the old record. I write a new one that replaces it, so the history stays. [your example] I don't write one for each small choice. My test is: would it be expensive to change, or will somebody ask why? If yes, it gets a record."

**Weak answer:** "The client wants documents." (No use for the team, so nobody will read them.)

## Group 5: Quality and release

Chapter: [Quality gates, acceptance, release and the first weeks live](#dl-release)

### Q21. How do you decide if a release can go live?

"We agree the criteria weeks before, when everybody is calm. For example: no critical defect is open, and users have accepted the main work flows. The way back is tested, and support is ready. At the meeting we go through the list with evidence, not with feelings. One named person decides, normally on the client's side, and we write the decision down. [your example] If a criterion isn't met, the owner may still say yes. But then we name the risk and who accepts it. What I want to avoid is a date that decides for us."

**Weak answer:** "If testing is finished and the date is there, we go." (No criteria, no owner, no way back.)

### Q22. The client wants to skip testing to keep the date. What do you say?

"'What makes this date fixed?' That's my first question, because there may be a good reason. Then I offer choices. We can keep the date with fewer functions, all tested. We can go live with a small group of users first. Or we can move the date. What I don't offer is to skip the tests silently. I explain in business words: 'If we skip this, we may find out in front of your customers that payments fail.' [your example] If the client still decides to take the risk, I ask for the decision in writing and prepare the way back. For safety or legal topics, I would say no clearly."

**Weak answer:** "The client pays, so we do it." (The client pays for our honest advice too.)

### Q23. What is user acceptance testing for?

"It answers one question: can the people do their real work with this? So business users test their own daily tasks, with data that looks real. It should not be the first full test. If users find simple defects there, we did our job badly before. I plan it early, because these users have a normal job too. Before it starts, we agree what must be true to accept. [your example] During the test, I sort the findings into three groups: defect, new wish and question. New wishes are welcome, but they go to the backlog and not into this release."

**Weak answer:** "It's the phase when the client tests the system." (It sounds like the client does our testing.)

### Q24. What do you do in the first weeks after go-live?

"I keep the people who built it close to the users. Each morning we have a short call: what happened yesterday, what is open, who takes it. We watch a few numbers, like errors, speed and questions to support. New features wait, because the team needs its time for real problems. Before go-live, we agree how this period ends. For example: no critical problem for two weeks, and the support team solves most questions alone. [your example] Without such a rule, the extra support never ends. Or it ends on a date, whatever the state of the system is."

**Weak answer:** "The support team takes over from day one." (They meet the problems without the knowledge.)

### Q25. A release went wrong. What are your first steps?

"The users come first, the cause comes second. If we can go back to the last version safely, we do that before we look for the cause. One person leads, one writes down the times, and one informs the client. The first message is short: what users see, what we do, and when they hear from us again. After it works again, we look for the causes without blaming a person. I ask how the system made this mistake possible, and we choose one or two real changes. [your example] I check after some weeks if we did them. A list that nobody follows only makes people tired."

**Weak answer:** "I find out who made the mistake." (Next time, nobody will tell you early.)

## Group 6: Clients and governance

Chapters: [Twelve types of client](#dl-clients) and [Status, risks, steering and change requests](#dl-governance)

### Q26. How do you build trust with a new client?

"With small promises that I keep. In the first week I may promise a list by Thursday, and it's there on Thursday. I repeat their problem in their own words, so they see that I listened. I say openly what I don't know and when I'll come back with an answer. And when something goes wrong, they hear it from me first. [your example] I also ask how they want to work: calls or messages, details or summary. Trust grows slowly in normal weeks, but it's tested on a bad day. That's why I don't try to look perfect at the beginning."

**Weak answer:** "I have good relationships with all clients." (A claim, not a way of working.)

### Q27. How do you say no to a client?

"Behind most requests there's a real need, so I ask about that first. Then I say no to the way, not to the person, and I offer what is possible. For example: 'We can't add this to the March release without moving something else. You can have it instead of the export function, or in April. Which one helps you more?' I give one clear reason, not five. [your example] A quick yes that I can't keep hurts more than a no today. There are also hard limits, for example security or law. There I say no without a trade, and explain what the risk is."

**Weak answer:** "I never say no to a client." (Then somebody else must say it later, with a missed date.)

### Q28. The client asks for many small extras. How do you handle this?

"Each small extra gets one line on the same day: what, why, effort and effect. For very small things we can agree a small free budget at the start, so that nobody discusses ten minutes. When the list grows, I show it to the client: these twelve requests are together 18 days. Then they choose: move something out, move the date, or pay for more. [your example] Most clients don't do this to be unfair. They just don't see the sum. If I stay silent for two months and then complain, the mistake is mine. A simple change form protects both sides."

**Weak answer:** "We do them for a good relationship." (Each yes is small, and the project gets late without a reason that anyone can see.)

### Q29. What belongs in a good status report?

"One page that helps somebody to decide. At the top I put one honest sentence about the state. Then what was accepted since last time, what comes next, the three biggest risks with owners, and the decisions we need with a date. If I use colours, we define them before the project starts. Red then has a rule and is not a feeling. [your example] I also ask the testers and developers if they agree with the report. A study of 56 software project managers found that most reports had a bias, usually too positive. So I don't trust my own green too much."

**Weak answer:** "The tasks done, the hours spent and a green light." (It shows effort, not progress.)

### Q30. How do you bring bad news to senior people?

"Early, short and with a way forward. I start with the fact and not with the history: 'We will miss the date for the second part by about three weeks.' Then the effect on their business, two options, and what I recommend. I say what I know and what I don't know yet. I don't bring a guilty person into the room. [your example] Before the meeting, I tell the sponsor in private, so that nobody is surprised in front of others. The hard part is to do it when I still have hope. But an early warning gives them choices, and a late one takes them away."

**Weak answer:** "I wait until I have a solution, then I tell them." (By then, the best options may be gone.)

## Group 7: Teams and people

Chapter: [Build, lead and keep a team](#dl-team)

### Q31. How do you build a new team?

"The work tells me which skills we need, now and in six months. I look for a mix: some people with deep experience, some who learn fast, and at least two people for each important skill. In the first week, the team agrees how it works: core hours, how we decide, what done means. New people get access before the first day, a partner to ask, and a small real task. [your example] I don't expect full speed in the first weeks, and I tell the client that. I also watch if quiet people speak. If only two people talk, we lose half of the ideas."

**Weak answer:** "I hire the best people and they know what to do." (Good people still need a goal and rules.)

### Q32. One strong developer does everything alone. Is this a problem?

"It's a strength and a risk. If this person is ill or leaves, the work stops. And others don't grow. I talk to the developer alone first and thank them, because they often carry a lot. Then I ask which parts they would like to give away. We work in pairs on the critical parts. For the next change there, another person leads and the expert reviews. I make a simple table of skills and people, so that the team sees the gaps. [your example] It costs some speed for a few weeks. I say this to the client openly, as the price for less risk."

**Weak answer:** "No, every team needs a hero." (Until the hero goes on holiday.)

### Q33. How do you deal with a person who doesn't deliver?

"Soon, alone and with facts. For example: 'These three tasks came a week later than agreed. What happened?' Then I listen. Often the cause is not laziness. The task was unclear, the skill is missing, or there is a private problem. We agree one or two clear steps and look at them each week. I offer help, like a partner or a smaller task. [your example] If nothing changes after a fair time, I'm honest about the consequences and involve the people manager. It's not fair to the others to ignore it. And I never discuss one person's work in front of the whole team."

**Weak answer:** "I replace the person." (Fast for you, but the cause may come back with the next one.)

### Q34. Two senior people disagree about a technical decision. What do you do?

"I'm happy that they care, and I separate the topic from the persons. First, each one explains the view of the other until the other says 'yes, that's it'. Then we write down what matters most for this decision, for example cost, speed or risk. Often they agree on the facts but give them a different weight. If a small test can answer it, we do the test in two days. If not, one person decides, and we write down why. [your example] After that, both support the decision. We also note which sign would make us look at it again. That makes it easier to let go."

**Weak answer:** "I decide, because I'm the architect." (Fast, but one of them will not support it.)

### Q35. How do you keep good people in a team?

"I can't change the salary alone, but I can change many days of their work. People stay when they learn, when their work has a meaning, and when somebody sees it. So I talk with each person regularly, and the talk is about them, not about project status. I ask what they want to learn this year and look for a task that fits. I give credit by name in front of the client. I also protect them from long weekends of extra work. [your example] Sometimes a person must leave to grow. Then I help, and we plan the handover well. That also shows the others how we treat people."

**Weak answer:** "With team lunches and bonuses." (Nice, but it doesn't repair boring or unfair work.)

## Group 8: Measures and rescue

Chapters: [Measure performance without harm](#dl-measures) and [Case study: the red project](#dl-rescue)

### Q36. How do you measure a team's performance?

"No single number can show it. So I use a few together, and I look at the trend of the same team. For delivery, I like the DORA measures. They show how fast a change goes live and how often we release. They also show how often a release fails, how fast we recover, and how much unplanned rework we have. I add one measure for the user, for example how many people really use the feature, and I ask the team how the work feels. [your example] I don't compare teams, because their systems are different. And I don't make a number a goal. If people get a reward for the number, the number gets better and the work may not."

**Weak answer:** "By velocity. It must grow each Sprint." (The points grow. The product doesn't have to.)

### Q37. A manager wants to compare developers by lines of code or tickets. What do you say?

"There's usually another question behind this one, so I ask for it. Perhaps it's: 'Is the team fast enough?' or 'Does somebody need help?' Both are fair questions, but this number doesn't answer them. A person who deletes old code, helps two juniors and prevents an incident looks weak in such a list. And people will write more code or split tickets to look good. [your example] I offer something better: team results over time, and regular talks between each person and their lead with concrete examples. So I don't only say no. I give an answer to the question behind the request."

**Weak answer:** "OK, I'll send a list every month." (You get more lines and less help between colleagues.)

### Q38. How do you show that a project was worth the money?

"That work starts before we build. I ask: which number should change, what is it today, and who owns it? It can be hours of manual work, errors, waiting time or income. Then we measure the same number some weeks after go-live. I'm careful with the claim. Other things change at the same time, so I say 'after the release' and not always 'because of the release'. [your example] If nobody measured the start, I say so and use a range with the client's own estimate. Delivered on time is good, but it's not value. A feature on time that nobody uses is only a cost."

**Weak answer:** "We delivered on time and on budget." (It says nothing about the benefit.)

### Q39. You take over a red project. What are your first two weeks?

"In the first two days, I make sure that the client's daily business is safe, and I tell them when they'll hear from me. I don't give a new date yet. In the first week I stop new work and make one list of what is open. Then I look at evidence: what runs, what is tested, what has the client accepted? I talk to people alone, because they often know the real problem. At the end of week two, I bring options with ranges: continue, cut, re-plan or stop, and what I recommend. [your example] After the decision, we need a new approved plan. I'm careful with adding many people, because they need help from those who are already busy."

**Weak answer:** "I make a new plan and we work harder." (A new date without knowing the state.)

### Q40. What did you learn from a project that failed?

"[your example: choose a real one, with a part that was your responsibility.] I tell it in four steps. First the goal, and what really happened, in two sentences. Then my own part, for example: I saw a warning and did not say it clearly enough. Then what I changed after that, as a habit that you could observe today. And last, one sign that this habit helps. I don't blame the client or my old team, even if they had a part in it. I also say what is still difficult for me. For me, the useful question is not who was wrong, but which sign I would take seriously earlier next time."

**Weak answer:** "I never had a failed project." (After many years, nobody believes this.)

## What the weak answers have in common

Look at the 40 weak answers again. Most of them fall into five groups. Find the one that you use yourself on a tired day.

| Pattern | Sounds like | Better |
|---|---|---|
| A claim without a way | "I'm good with clients" | Say what you do in the first week |
| A tool instead of a reason | "We use Scrum" | Say which problem it solves |
| Blame | "The vendor was bad" | Say what you could influence |
| No limit | "Always", "never" | Say when you would do it differently |
| Pleasing | "No problem" | Give a range and what it depends on |

> **Limit:** these answers are one good way, not the only one. An interviewer may work differently and have good reasons. Then ask: "How do you do it here?" It's a better reaction than defending each word.

> **Mini-challenge:** the interviewer asks about something that you have never done, for example a team of 60 people. What do you say?

<details><summary>Answer</summary>

"I haven't led a team of that size. The largest was [your number]. What I would take from it is small teams with clear borders and few dependencies. What I would have to learn is how to lead through other leads. I'd ask somebody here who has done it." It's true, it shows how you think, and it doesn't sound small.

</details>

## Self-check

- For which five questions do I have no real example yet?
- Which of my examples has a number that I can defend?
- Do my answers stay under 90 seconds when I say them aloud?

## Sources

- [The Scrum Guide](https://scrumguides.org/scrum-guide.html), Schwaber and Sutherland, 2020 (Q6, Q7, Q9).
- [The Kanban Guide](https://kanbanguides.org/english/), May 2025 (Q11, Q13).
- [The standard of code review](https://google.github.io/eng-practices/review/reviewer/standard.html) and [Speed of code reviews](https://google.github.io/eng-practices/review/reviewer/speed.html), Google (Q16, Q17).
- [Modern Code Review: A Case Study at Google](https://research.google/pubs/modern-code-review-a-case-study-at-google/), Sadowski and others, 2018 (Q17).
- [Documenting Architecture Decisions](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions), Michael Nygard, 2011 (Q20).
- [The Pitfalls of Project Status Reporting](https://sloanreview.mit.edu/article/the-pitfalls-of-project-status-reporting/), MIT Sloan Management Review, 2014 (Q29).
- [DORA's software delivery metrics](https://dora.dev/guides/dora-metrics/), 2026 (Q36).
