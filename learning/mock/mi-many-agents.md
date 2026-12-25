---
title: Five agents and nobody is responsible
topic: AI
level: Architect
minutes: 25
interviewer: Arjun
role: Architect
read: azure-agents, agentic-what-is, llmops-agent-eval, aic-c25
summary: When to split an agent, what gets lost in a handover, how loops end, and how to test and own the whole.
---

## Intro

Hello, I'm Arjun, an architect. Many clients now show me a drawing with five or ten agents, and it looks like a small company. Some of these systems work well, and some only talk to themselves. I'd like to hear where you draw the lines.

## Q1 · Give me one good reason to split one agent into two, and one reason that sounds good but is not.

seconds: 90

### Points

- Good reason: different rights, for example reading mails and paying
- Good reason: independent work that can run at the same time
- Good reason: a side job would fill the context
- Bad reason: copying the roles of a human team
- Names the price: each handover loses facts and costs calls
- Starts with one agent and splits when a measurement shows it

### Good answer

My best reason is rights. One agent reads emails from strangers. Another one can change orders. If this is the same agent, a bad email could make it change an order. With two agents and a fixed, small message between them, the reader has no dangerous tool.

A second good reason is a big side job. Suppose the agent must read sixty pages to find one date. A helper reads the pages and returns only the date. The main agent keeps a clean context. Three such helpers can work at the same time.

The reason that sounds good but isn't: "We have a researcher, a writer and an editor, like in our office." The same model with three names doesn't know more than before.

And each split has a price. The second agent knows only what the first one tells it. There are also more calls and more waiting.

So I start with one agent and split when a test shows the need.

### Many people say

"Specialised agents are better, because each one is an expert in its field." An own prompt can help. But often a better tool or one clear step in code gives the same result, without a handover between two agents.

### Follow-up

Your one agent now has thirty tools and chooses badly. Is this the moment to split?

### Follow-up answer

Maybe, but first I try something cheaper: join similar tools, and load only the group that fits the task. If the tools belong to really different jobs, like travel booking and salary questions, I put a simple router in front and make two agents. They don't need to talk to each other, and that's the best kind of split.

## Q2 · A travel assistant learns that the guest uses a wheelchair, and hands the case to the hotel agent. The hotel agent books the third floor, in a house without a lift. How do you repair this?

seconds: 120

### Points

- Finds the handover text and looks at what was missing
- Says a free summary drops facts that look unimportant
- Uses a fixed form: goal, hard limits, decisions, open questions
- Keeps the facts about the guest in one shared place
- Lets code check the hard limits before the booking
- Tests each handover with facts that must survive

### Good answer

First, I read the message between the two agents. Probably it says: "Guest needs a room in Jaipur, two nights, quiet." The wheelchair isn't there. The first agent wrote a summary, and for a flight question the wheelchair didn't look important.

The one who writes a summary doesn't know what the next one needs. So I don't allow only free text. A handover has a form: the goal, the hard limits, what is already decided, and what is open. "Room must be reachable with a wheelchair" is a hard limit, and the field may not be empty. If there are none, the agent must say "none".

Better still, facts about the guest live in one shared record. Every agent reads it, and nobody has to pass them on.

And before the booking, code compares the hotel data with the hard limits. No lift means no booking.

For the test, I take ten cases with one important fact at the beginning, and check if it's still there at the end.

### Many people say

"Give the hotel agent the complete conversation, then nothing is lost." It's a fair first step for short talks. But with long ones the wheelchair is one line in forty pages, and every agent pays for reading all of it.

### Follow-up

The guest says in the middle of the booking, "My brother comes too, he can walk." How does this reach the hotel agent?

### Follow-up answer

The change goes into the shared record, with a new version number. The hotel agent started with version three, and before it books, the code sees version four. So it reads again and plans two guests. Without a version, it would book with old facts, and both agents would believe that they were right.

## Q3 · One agent writes product texts, a second one checks them. Last night they sent one text back and forth sixty times. Both did exactly what we told them. What is wrong?

seconds: 120

### Points

- Says a checker who is asked for problems always finds one
- Gives the checker fixed criteria with yes or no
- Allows two or three rounds, counted in code
- After that, keeps the best version and asks a person
- Stops when the text changes but does not improve
- Sets a budget for the whole job, not for each agent

### Good answer

Nobody has the job to finish. The writer was told to repair everything, and the checker was told to find problems. If you ask a model for problems, it finds some, also in a good text. First it wants the text shorter, then longer.

First, I change the question to the checker. Not "What could be better?" but five fixed points: are the facts from the product data, is the size mentioned, is it under eighty words, and so on. Each one is yes or no. If all are yes, the text is finished, even if it isn't perfect.

Second, the loop belongs to my code. It stops after three rounds, or earlier if the points don't rise. It keeps the best version, and a person sees what is open.

Third, there is one budget for the whole job, in calls and minutes. Limits for each agent don't help, because both agents were cheap and polite, sixty times.

Simple points, like the number of words, need no agent at all.

### Many people say

"We tell both agents in the prompt not to argue too long." An agent sees its own turn, not the sixty rounds. Counting is the easiest thing in the world for code, so the limit should be there.

### Follow-up

The text passes all five points, but the marketing team says it is boring. Do you add a sixth point, "not boring"?

### Follow-up answer

Not with this word, because then the loop begins again. I ask marketing for ten texts that they like and ten that they don't, and look for a difference that can be checked. Perhaps the good ones begin with a use and not with a material. This can be a point. The last taste stays with a person.

## Q4 · A factory needed one thousand screws, and ten thousand were ordered. Four agents worked on this order, each owned by another team. All four teams prove that their agent was right. How do you find the truth?

seconds: 150

### Points

- Follows one order id through all four agents
- Reads what each one received and sent, not what teams say
- Looks at the borders: units, names and silent assumptions
- Understands that all four can be right and the whole wrong
- Names one owner for the complete result
- Adds a check in code before the order goes out

### Good answer

I believe all four teams. The mistake is probably between the parts.

I take the order id and lay the messages in a row: what came in, what went out. Let's say agent two writes, "We need 1,000." It means pieces. Agent three talks to the supplier's catalogue, where the unit is a box of ten. It orders 1,000 boxes. Ten thousand screws arrive.

So the first repair is the message. A number without a unit isn't allowed: quantity 1,000, unit piece. And a small program converts it, not a model.

The second repair is a check before the order goes out. "This is ten times our normal quantity" is one line of code. Such an order waits for a person.

The third is the most important. Four teams own agents, but nobody owns the order. I want one name for the complete result: the head of purchasing for the business, and one team for the technical chain. This team may change the messages.

### Many people say

"We ask each team to test its agent better." They did, and all tests were right. None of these tests contained the border between two agents, and that's the place where the screws got lost.

### Follow-up

One of the four agents belongs to the supplier. You can't see inside. What do you do?

### Follow-up answer

I treat it like any foreign system. I log what I send and what comes back. I don't ask for its thoughts, I ask for a clear confirmation: article, quantity, unit, date. My code compares it with our order before we accept. What we do with a difference is written in the contract between people.

## Q5 · We have five agents in a row. Each one is right in ninety-five percent of its tests. So the team tells the client that the system is ninety-five percent right. Is that true?

seconds: 120

### Points

- Says no: small errors add up along the chain
- Calculates about seventy-seven percent if errors are independent
- Says the real number can be lower or higher
- Tests complete cases from the first input to the final result
- Uses the real output of step one as input for step two
- Adds checks between steps, so errors stop early

### Good answer

No. If each step is right in ninety-five of a hundred cases, and one mistake spoils the result, I multiply. 0.95 five times is about 0.77. So if the mistakes are independent, about seventy-seven of a hundred cases are right at the end.

It can be worse, because each agent was tested with clean input. In real life, step two gets the slightly wrong output of step one. It was never tested with that. It can also be better, if a later step notices a mistake.

So I test the whole chain with maybe a hundred complete cases, from the first request to the final result. The client gets this number.

When it's too low, I have three ways. I remove steps: do we need five? I replace a step with plain code where it's possible. Or I put a check between two steps, so a bad case stops and goes to a person. Then the client gets fewer automatic results, but they are right.

### Many people say

"Ninety-five is the average of all agents, so it's correct for the system." It would be, if a case needed only one of them. Here every case goes through all five, and one mistake is enough.

### Follow-up

You have money to improve only one of the five. How do you choose?

### Follow-up answer

I don't take the one with the lowest score. I make an experiment: I replace one step by the perfect answer, written by a person, and look at the end result. If all steps are equally good, each brings about four points, from 77 to 81. If step two brings eleven, that's my step.

## Tips

- Before you say "agent", say what plain code could do in this place.
- Always name who owns the result, not only who owns each part.
- Do the small multiplication aloud. It convinces a client more than a long explanation.
