---
title: Evaluating LLM apps
topic: AI
level: Senior
minutes: 25
interviewer: Swati
role: Quality engineer
read: llmops-golden-datasets, llmops-llm-judge, llmops-cicd-gates, llmops-telemetry
summary: Test sets, model judges, quality gates and drift, or how to know that an LLM app is good and stays good.
---

## Intro

Hello, I'm Swati, and I lead quality for our AI products. Many teams tell me, "We tried it, and it looks good." Today I want to hear how you would really prove it. Simple examples are welcome.

## Q1 · Why can't we test an LLM feature like normal code?

seconds: 90

### Points

- Says the same input can give different outputs
- Says many different answers can be correct
- Keeps normal tests for the code around the model
- Uses a set of examples and a score, not one pass or fail
- Says quality can change without a code change from us

### Good answer

In normal code, the same input gives the same output, so one test says pass or fail. With a language model, two things are different. The same question can give a different text the next time. And many texts can be correct: "Yes, within thirty days" and "You have thirty days" mean the same.

So I test in two layers. The code around the model gets normal tests: reading the input, calling tools, checking the output format, handling errors. That is most of the system, and it needs no new method.

For the model part, I use a set of examples and a score. For instance, one hundred real questions, and I measure how many answers are correct. Then I say, "This version has 91, the last one had 88."

There is one more difference. Quality can change although we changed nothing: the provider updates a model, or users begin to ask new things. So testing before the release is not enough. We also need to watch it in production.

### Many people say
"The model gives a different answer each time, so only people can check it." The first half is right. But people who try ten questions after every change get tired, and they ask other questions each time. So nobody can compare two versions. A fixed list of questions already makes a big difference.

### Follow-up

Can't you set the temperature to zero and get the same answer every time?

### Follow-up answer

It makes the answers more stable, but most providers don't promise exactly the same text. And stable is not the same as correct: it can be wrong in the same way each time. So I still need the test set. For important cases, I run each question several times.

## Q2 · You start with nothing. How do you build a good test set for a support assistant?

seconds: 120

### Points

- Starts with real user questions, with private data removed
- Lets business experts define what a good answer is
- Mixes common, difficult and risky cases, and questions with no answer
- Starts small, about fifty to one hundred, and grows it
- Uses generated examples only as an addition, checked by people
- Keeps versions, and a hidden part that nobody tunes on

### Good answer

I start with real questions. Support tickets and chat logs show how people really write: short, unclear, with mistakes. First, I remove names and other private data.

Then I choose with a plan, not by chance only. Most cases are common questions. Some are difficult, for example two questions in one. Some are risky, such as medical or legal topics. And some have no answer in our documents, because the assistant must learn to say, "I don't know."

For each case, an expert from support writes what a good answer must contain. I don't need a perfect text. A short list is better: "must mention thirty days, must mention the receipt, must not promise cash."

Fifty to one hundred good cases are enough to start. A model can generate more, but a person checks them, because generated questions are often too clean. The set has versions, like code. And I keep a part hidden. If we tune the prompt on all the cases, we only learn the test by heart.

### Many people say
"I let a model write five hundred questions from our documents, so we have a big set quickly." It is fast, and the number looks good. But then every question has its answer in the documents. The set never tests what the assistant does when it should say, "I don't know."

### Follow-up

When do you add new cases?

### Follow-up answer

Each time production teaches us something. A bad answer that a user reports becomes a case. A new product gives new cases. I also remove cases when the rule behind them has changed. Once a month, I compare the topics in the set with the topics of real users.

## Q3 · You use another model as a judge to score the answers. How do you know that you can trust this judge?

seconds: 120

### Points

- Compares the judge with human scores on the same examples
- Looks at the agreement, also separately for the bad answers
- Uses a clear, small question with a fixed scale, not "is it good?"
- Knows typical errors: long answers, the first position, its own style
- Asks the judge for a reason before the score
- Checks the judge again after a change of model or prompt

### Good answer

I treat the judge like a new employee: I test it first. I take around one hundred answers and let two people score them. Then the judge scores the same ones, and I compare. I look at the bad answers separately. If ninety percent of the answers are good, a judge that always says "good" agrees in ninety percent of the cases, and it is useless.

To make the judge better, I ask small and clear questions. Not "Is this a good answer?" but "Does the answer mention the deadline? Yes or no." And I ask for the reason first and then the score, so I can read why.

Judges have known weaknesses. They like long answers. When they compare two answers, the position can matter, so I change the order and ask again. They may also like their own style.

When I change the judge model or its prompt, I repeat the comparison with people.

### Many people say
"I take the strongest model as the judge, then the scores are right." A strong model can help. But it doesn't know our own rules, for example that the assistant must never promise cash. It will give a clear score anyway. A number looks sure, also when nobody has checked it.

### Follow-up

The two people disagree with each other in many cases. What does that mean?

### Follow-up answer

Then the rule is not clear, and no judge can be better than that. I let both people talk about the cases where they differ, and we write a more exact rule. Often one word, such as "complete," meant two things. After that, they score again, and then I test the judge.

## Q4 · You changed nothing for six weeks. Now the thumbs-down rate has doubled in ten days. How do you find out what happened?

seconds: 150

### Points

- Checks first whether the signal is real: how many votes, which users
- Splits the numbers by topic, language, channel and version
- Runs the fixed test set again to see if the model or system changed
- Compares new user questions with old ones, to find input drift
- Checks the data behind it: index, documents, tools
- Reads real conversations, fixes the cause and adds an alert

### Good answer

First, I check the signal. Only a few users click thumbs down. Is it twenty votes or two thousand? If it is real, I split it: by topic, language, app version and customer. Usually one group is very bad.

Then I run our fixed test set again. If the score is lower than six weeks ago, something in the system changed, although we did no release. Maybe the provider changed the model behind the same name. Maybe a document or a tool has changed.

If the test score is the same, then the users have changed. That is input drift. For example, a new product was launched, and people ask about it, but our documents say nothing. I compare the topics of this week with those of last month.

And I read about fifty bad conversations myself.

Then I fix the cause, add these cases to the test set, and set an alert per topic.

### Many people say
"The provider has changed the model, so I improve the prompt." The suspicion is fair, and it happens. But without a check, we now have a second change on top of the first. And if people ask about a new product that isn't in our documents, no prompt in the world can help.

### Follow-up

How do you protect yourself against a silent change of the model?

### Follow-up answer

I use a fixed model version where the provider offers it, and I note its end date. I save the model version in every trace. And I run a small test set every night in production settings. If the score drops, we get an alert, even without a release of our own.

## Q5 · A new prompt scores 87, the old one scored 85, on a set of one hundred questions. The team wants to release. Do you agree?

seconds: 120

### Points

- Says two points on one hundred cases can be chance
- Runs both versions several times to see the normal noise
- Compares case by case: which got better, which got worse
- Looks at serious mistakes, not only at the average
- Checks cost and speed too
- Releases to a small group first, with a way back

### Good answer

Not yet. On one hundred questions, two points are only two answers. The model gives different results in each run, so this can be pure chance. I would run both versions three to five times. If the old prompt moves between 83 and 88, the difference means nothing.

Then I compare case by case. Maybe the new prompt repaired eight cases and broke six. The average hides this. What are the six? If one of them is a wrong answer about a medicine or money, I say no, even if the total is higher.

I also look at cost and speed. If the new prompt is twice as long, the two points may not be worth it.

If everything looks fine, I release to a small part of the users, for example five percent, and compare real feedback. The old prompt stays ready, so we can go back in minutes. And I would make the test set larger, because we want to see small differences.

### Many people say
"Yes, 87 is more than 85, and we decide with numbers." It is good that the team measures. But maybe they tried ten prompts and kept the best score. Then the winner was perhaps only the luckiest one. The more versions we try on the same questions, the less a small win means.

### Follow-up

The team says all these checks take too long for each small prompt change. What do you offer?

### Follow-up answer

Two levels. For each change, a small set runs automatically in the pipeline in some minutes, with the critical cases inside. The full set, with several runs, runs at night or before a release. So a developer gets fast feedback, and the slow check protects the users.

## Tips

- Always ask how many cases stand behind a percentage.
- Say what a person checks, what code checks and what a judge model checks.
- Bring one story where a test set found a problem before the users did.
