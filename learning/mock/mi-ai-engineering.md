---
title: AI in the software team
topic: AI
level: Architect
minutes: 25
interviewer: Vikram
role: CTO
read: agentic-change-roi, agentic-testing-review, agentic-context, agentic-enterprise
summary: Coding agents, code reviews, measuring the real value and a rollout that people trust.
---

## Intro

Hi, I'm Vikram, the CTO. All my teams want AI tools for coding, and all vendors promise wonders. I want to hear from you what really works, what can go wrong, and how you would bring it to a hundred developers.

## Q1 · How do you use AI in your own daily work as an architect or developer? Be honest.

seconds: 90

### Points

- Gives two or three real tasks, not general praise
- Says where it helps: tests, reading old code, first drafts
- Says where it is weak: unclear goals, hidden business rules
- Checks the result and stays responsible for it
- Mentions what never goes into the tool, such as secrets

### Good answer

I use it every day. It is best for three things. One is reading: "Explain this old module and show me who calls it." Two is work with a clear result, such as tests, small changes in many files or a script. Three is a discussion partner. I describe my design and ask, "What did I forget?"

It is weak when the goal is not clear. If I don't know what I want, it still gives me a nice answer, and that is dangerous. It also doesn't know our unwritten rules. For example, one customer has a special contract, and nobody wrote it down.

So I have some habits. I give it the goal, the limits and an example. I read all the code before I commit it. My name is on the change, not the name of the tool. And secrets or customer data never go into a prompt.

Last month, it wrote a test that checked the wrong rule. I found it only because I read it.

### Many people say
"I use it for everything, and I'm twice as fast now." Perhaps it's true, but Vikram can't check it. He asked for honesty, and an answer without one bad example sounds like advertising. A short story about a wrong suggestion, and how they noticed it, says much more about the candidate.

### Follow-up

Do you think junior developers should use it too?

### Follow-up answer

Yes, but with a small rule: they must be able to explain each line that they commit. I also give them tasks where they first think alone and then compare. The risk is not the tool. The risk is that they get results without learning why. So reviews and pair work stay important.

## Q2 · A team gave a coding agent access to a large old repository. The results are poor. What do you change?

seconds: 120

### Points

- Says the agent lacks context, like a new employee
- Writes a short file with build commands, rules and structure
- Gives small, clear tasks with a definition of done
- Gives it a way to check itself: build, tests, linter
- Asks for a plan first, before the code
- Starts in a clean area with tests, not in the worst part

### Good answer

I think of the agent as a new employee without memory. So I look at three things: context, task and feedback.

Context: I add a short instruction file to the repository. How do we build? How do we test? Which folders are old and must not be changed? Which patterns do we use? Short is important. A file of thirty pages is not followed well.

Task: "Improve the order module" is a bad task. "Add a discount field to this API, follow the example in the price module, and add tests" is a good one. For larger work, I ask for a plan first. I correct the plan, and then it writes the code.

Feedback is the most powerful part. If the agent can run the build and the tests, it sees its own mistakes and repairs them. In an old repository without tests, the first task is to write tests that describe what the code does today.

And I start in a clean area.

### Many people say
"It needs more context, so we give it all our documentation." The direction is right. But in an old repository, the documents are often old too, and the agent believes them. A wrong page is worse than no page. And with all this text, it still can't notice its own mistakes.

### Follow-up

What rights do you give this agent on a developer's machine?

### Follow-up answer

As few as possible. It works in the project folder, on its own branch, and in a sandbox if we have one. It has no production access and no real customer data. Reading and testing can run freely. Installing packages, pushing code and calling outside addresses need approval.

## Q3 · With AI, the number of pull requests doubled. The senior people can't review everything. How do you solve it?

seconds: 120

### Points

- Says the review is now the bottleneck, not the writing
- Keeps changes small, with a clear description of the reason
- Lets machines check first: tests, linters, scanners, an AI review
- Says an AI review does not replace the human approval
- Sorts by risk: payment code gets more eyes than a text change
- Makes the author read and understand the change first

### Good answer

Writing code became cheap, so review is now the narrow place. If we only push people to review faster, they will stop reading.

First, I change the input. A pull request must be small and say why the change is needed. The author reads it completely before asking others, also when an agent wrote it.

Second, machines go first. Build, tests, linters, security scans and an AI review run before any person looks. The AI review finds many simple mistakes, such as a missing null check. But it can miss a wrong business rule, and it also reports things that are not problems. So it is a help, not the approval.

Third, I sort by risk. A change in a text needs one quick look. A change in payments, access rights or the database needs a senior person, and maybe two. We write down which folders are critical.

Then I measure how long a pull request waits and how many bugs come through. If both are fine, the system works.

### Many people say
"Every team lead must plan one hour a day for reviews." Time for reviews is needed, so this isn't wrong. But if the tools write even more next month, the hour is full again. It also treats all changes the same, so a payment change waits behind ten small text changes.

### Follow-up

Can the same agent write the code and also the tests?

### Follow-up answer

It can, but there is a trap. If it misunderstood the rule, the code and the test will have the same mistake, and everything is green. So a person decides the important test cases, at least as a list. For critical parts, I write the tests or examples first, and the agent must make them pass.

## Q4 · You get three months to bring a coding assistant to one hundred developers. After four weeks, only twenty use it. What do you do?

seconds: 150

### Points

- Asks the people why, before pushing them
- Separates the reasons: fear, no training, bad fit, slow access
- Uses the twenty as examples, with real work from our own code
- Gives time to learn, with short sessions inside the teams
- Makes the rules clear: what is allowed and what is not
- Doesn't force numbers, and looks at the results of the teams

### Good answer

I don't send an angry email. First, I talk to people: ten who use it and ten who don't. Some tried it once, got bad code and stopped. Some are afraid that it will replace them, or that they will break a rule. Some work on an old system where it really doesn't help much. And some are still waiting for access.

Each reason needs its own answer. For access, I repair the process this week. For the fear of rules, we write one clear page: which tools, which data, which code. For fear about jobs, the managers must speak honestly.

For the skills, I use the twenty. They show real tasks from our own code, thirty minutes a week, in each team. And people need time for it. For two weeks, we plan a little less work.

I would not make a rule like "everybody must use it daily." After three months, I look at the teams: is their work faster, and is the quality the same?

### Many people say
"I ask the managers to set a goal: everybody uses it three times a week." The number will go up, and that is the problem. People open the tool, ask something small and work as before. The report looks good, and nobody tells us any more why the tool doesn't help them.

### Follow-up

Your best senior developer refuses to use it at all. Is that a problem?

### Follow-up answer

Not alone. I listen, because there is often a good point about quality. I ask this person to help with the review rules and the critical parts. If the results are good, the tool is a choice. It becomes a problem only if this person blocks others or if the whole team loses a lot of time.

## Q5 · A vendor shows a chart: "Our tool writes 40 percent of your code." The board is happy. Are you?

seconds: 120

### Points

- Says more code is not more value, and may mean more upkeep
- Says accepted lines don't show what stayed in the product
- Measures delivery: lead time, release frequency, failures, repair time
- Watches the quality: bugs, reverted changes, review time
- Compares with a starting value from before the rollout
- Counts all costs: licences, tokens, training, review

### Good answer

Not yet. The number shows how much text the tool wrote, not more value. More code can even be a problem, because we must read it, test it and maintain it. And maybe half of these lines were deleted the next day.

I would show the board other numbers. How long does it take from the idea to the customer? How often do we release? How many releases cause a failure, and how fast do we repair it? Those are the known DORA measures. I add the review time, the share of changes that we had to take back, and what the developers say.

I need a starting value from before the tool. If we don't have one, I compare teams that use it with similar teams that don't, and I am careful, because the teams are different.

Then come the full costs: licences, tokens, training and the extra review work.

A better sentence for the board is: small changes reach customers two days earlier, with the same number of bugs.

### Many people say
"I'd first ask how they measured the forty percent." A fair question. But even a perfectly measured number answers the wrong question, because the board wants to know what customers get from it. Without our own numbers, the vendor's chart stays the only number in the room.

### Follow-up

Developers say they feel much faster, but the delivery time is the same. How do you explain that?

### Follow-up answer

Writing code is only a part of the way. If a change then waits four days for a review or a test system, faster writing changes nothing for the customer. The feeling can also be wrong. So I look at the whole way, find the longest waiting time and improve that first.

## Tips

- Give one good and one bad example of your own AI use. It sounds honest.
- Speak about the whole delivery, not only about writing code.
- Always say who is responsible: the person who commits, not the tool.
