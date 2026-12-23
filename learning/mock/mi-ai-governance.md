---
title: AI rules that people really follow
topic: AI
level: Architect
minutes: 25
interviewer: Rekha
role: Risk and compliance
read: llmops-governance, ea-data-ai, agentic-enterprise
summary: Find all uses of AI, sort them by risk, make human checks real, and show an auditor what happened.
---

## Intro

Good morning, I'm Rekha, from risk and compliance. People think that my job is to say no, but I want rules that work on a normal Tuesday. We won't talk about law articles today. I want to know what you would really set up in a company, and how you'd notice that it isn't working.

## Q1 · The board wants a list of all AI in our company. We sent a form to forty departments, and eleven uses came back. Do you believe this list?

seconds: 90

### Points

- Says no: people don't know, or don't want to say
- AI often sits inside software that we bought
- Asks about tasks, not about the word AI
- Compares with bills, logins and network records
- Promises that nobody is punished for an honest answer
- Each entry gets an owner, and new uses come in automatically

### Good answer

No. Eleven is the number of people who like forms.

Some people don't know that they use AI, because it came with an update of the HR software. Some use a free website and are afraid to say it.

So I ask differently. Not "Do you use AI?" but "How do you translate? How do you sort applications? Who writes your meeting notes?" I sit with five departments for an hour each. And we say clearly: nobody is punished for telling us.

At the same time, I look at what we already have. The purchase list shows software with AI inside. The login system shows which outside tools people have connected. Our cloud account shows which teams call a model.

For each use, I write four things: what for, which data, who is affected, and who owns it.

A list is old after a month. So I connect it with things that happen anyway: no new software is bought, and no model access is given, without an entry.

### Many people say

"We send the form again, with a reminder from the CEO." You get twenty entries and more fear. People can't report what they don't know, and they won't report what they think is forbidden.

### Follow-up

You find eighty uses. The board asks, "Is that good or bad?" What do you say?

### Follow-up answer

The number alone is neither. It means that people find it useful. I show the board another number: how many of the eighty touch customers, money or jobs, and have no owner. Let's say it's seven. We work on these seven first and report again in six weeks. The other seventy-three don't need the board.

## Q2 · Two requests are on your desk. One tool writes texts for our web shop. The other one sorts job applications. Both use the same model from the same provider. Do they need the same check?

seconds: 90

### Points

- Says no: the risk is in the use, not in the model
- Asks who can be harmed, and how badly
- Asks if a mistake is seen, and if it can be undone
- Shop texts: short check, clear basic rules, go
- Applications: tests for unfair results, a real human decision, records
- Shares the common part, like the contract and data rules

### Good answer

No. The model is the same, but the harm is very different.

I ask four questions. Who feels a mistake? How bad is it? Will somebody notice? And can we undo it?

A wrong shop text says that a shirt is blue when it's green. We correct it. So this one gets a short check: no secret data, a person looks before publishing, and the team can start this week.

With the applications, a mistake costs a person a job. And nobody notices, because these people only get a polite letter. So this needs much more: a test if some groups are sorted out more often, a person who really decides, a record of each case, and advice from our legal colleagues before we begin.

One part I check only once for both: the provider. Where does the data go, and is it used for training?

So I need two or three levels, not one long process. If the shop texts wait three months, nobody asks me again.

### Many people say

"The model is approved, so both can start." Or the opposite: "AI is AI, so both need the full process." The first one misses the applications, and the second one teaches the harmless teams to avoid you.

### Follow-up

Six months later, the shop team uses its tool to answer complaints. Nobody told you. How could you have noticed?

### Follow-up answer

The approval was for a use, not for a tool, and I'd write this in the first line of it. To notice changes, I look at simple signals: a new data source, a new user group, or ten times more calls. Then we ask. And once a year, each owner confirms in five minutes what the tool does today.

## Q3 · A foundation gives money for studies. An AI suggests yes or no for each student, and an employee confirms it. How do you design the screen and the work, so that this person really decides?

seconds: 150

### Points

- Shows the facts of the student before the suggestion
- In some cases, the employee decides first and then sees the AI's opinion
- Shows what is missing or unsure, not only a yes or no
- Asks for a short reason in both cases, also for agreeing
- Gives enough time and the right to disagree
- Mixes in known wrong suggestions and measures if they are found

### Good answer

If the screen says "No, 87 percent" and has a big green button, everybody will press it. That's normal, not lazy.

So I change the order. First the screen shows the student: marks, family income, the letter. Then the suggestion comes, with its reasons and with the gaps: "The income paper is from last year."

In every tenth case, the suggestion stays hidden until the employee has decided. So they stay in practice.

Agreeing and disagreeing must be the same work. If only disagreeing needs a long text, everybody agrees. Two short lines are enough for both.

Then the working day. Two hundred cases a day mean about two minutes for each, and no screen can help. I'd plan maybe forty.

And I test it. Each week, we put in some prepared cases where the suggestion is wrong. If the employee finds nine of ten, the check works. If it is only three, we have no human check, only a human signature. Then I change the system, I don't blame the person.

### Many people say

"A person has the last word, so the control is there." The rule on paper is fine. But if the person sees the machine's answer first and has one minute, the machine has the last word.

### Follow-up

The employee disagrees with the AI in thirty of a hundred cases. Is that a problem?

### Follow-up answer

It's a good sign for the employee, and a question for the AI. I take these thirty cases to a second experienced person, who sees only the facts. If this person mostly agrees with the employee, the AI is too weak for this task or doesn't know something important. If they mostly agree with the AI, we talk about the criteria together.

## Q4 · Security finds that sixty employees copy customer letters into a free AI website, to get summaries. The head of IT wants to block all AI websites today. What do you advise?

seconds: 120

### Points

- Stops customer data on this website today
- Says a block alone moves people to their private phones
- Offers an approved tool for summaries soon
- Asks the sixty people what they need, without punishment
- Finds out which data has left, and tells the privacy team
- Writes one short rule: which data in which tool

### Good answer

I'd stop it, but a stop alone isn't enough. We block this website for now and tell people the reason in two sentences.

But why did sixty people do it? Because they have long letters and little time. If we only block, some of them will take a photo with their private phone. Then the data still leaves, and we can't even see it anymore.

So on the same day, I start with the second half. We already have a contract with a cloud provider. A simple page where people can summarise a text inside our own environment is possible in one or two weeks.

Which letters were copied, since when, and what does this website do with the texts? The privacy team must know this today, because they decide if somebody has to be informed.

Nobody is punished. I ask the sixty what they need, because they've shown us where AI is useful. And I give everybody one rule on half a page: this kind of data in this tool, this kind never.

### Many people say

"Block everything and send a warning to the sixty people." It looks good in tomorrow's report. Next time, nobody uses the company network for it, and nobody tells you what they need.

### Follow-up

One month later, forty of the sixty use the new tool. Twenty still try the old website. What now?

### Follow-up answer

I ask the twenty before I judge. Perhaps our tool can't read scans, or it's too slow. If something is missing, we repair it. If somebody knows the rule, has a good tool and still copies customer data outside, it isn't a tool problem anymore. Then the manager must talk to this person, like with any other rule.

## Q5 · An auditor picks one loan that our system refused last March and asks why. The team says, "No problem. We run the case again and ask the model for the reason." Is this good proof?

seconds: 150

### Points

- Says no: a new run shows today, not last March
- Model, prompt, rules or data can be different now
- A reason written afterwards is a nice story, not a record
- Saves at the moment of decision: input, versions, result, person
- Lets clear rules decide, and logs which rule said no
- Protects the records against changes and deletes them on time

### Good answer

No. Two things are wrong with it.

First, a new run shows what the system does today. Since March we have a new model version, two changes in the prompt, and the customer has another income. Maybe today the answer is yes.

Second, the reason. If I ask a language model, "Why did you say no?", it writes something that sounds right. But it has no memory of March. That's not proof.

Proof is made in the moment of the decision. For each case we save the data that came in, the version of model, prompt and rules, the result, and what the employee saw and decided. Nobody can change this record later. Few people may read it, and it's deleted after a fixed time.

And I'd build the decision itself differently. The model may read the income from the documents. The no comes from a clear rule: "Monthly rate is above forty percent of the income." Then we can explain it to the auditor and to the customer.

### Many people say

"We log everything, so we can show it." Then the auditor asks for one case from March, and there are ten million log lines without a case number. Proof means that you find this one decision in five minutes.

### Follow-up

For March, we really have no such records. What do you tell the auditor?

### Follow-up answer

The truth: "We can show the input and the result, but not the reason." I don't produce an explanation now and present it as an old one. Then I show what we record today, and offer that experienced people decide the March cases again by hand. A gap with a plan is much better than a story that breaks.

## Tips

- Begin with the harm to people, then talk about the technology.
- For every control, say how you would test that it works.
- Offer a fast way for harmless cases. Rules without it are avoided.
