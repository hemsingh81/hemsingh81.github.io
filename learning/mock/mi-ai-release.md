---
title: One changed word on its way to production
topic: AI
level: Architect
minutes: 25
interviewer: Swati
role: Quality engineer
read: llmops-cicd-gates, llmops-llm-judge, llmops-golden-datasets
summary: How to release prompts and models with small tests, fair gates, a slow start and a judge that does not move.
---

## Intro

Hi, I'm Swati. My team decides with the developers when an AI feature may go live. We made the gate too weak once, and too strict twice, so I know both kinds of pain. Tell me what you would check, and also what you would not check.

## Q1 · A developer changes one word in a prompt, "brief" to "short". They want to skip the tests. "It's only text," they say. It is Tuesday, and nothing is urgent. What do you require?

seconds: 90

### Points

- Says one word can change the length and format of all answers
- Requires a small, fast test for every change
- Runs the large test only for bigger or risky changes
- Releases prompt, model, settings and documents as one version
- Makes going back possible without a new build
- Keeps it easy, so nobody has a reason to skip it

### Good answer

It's a small change, that's right, but we can't see in the text how big the effect is. "Short" may give one sentence where "brief" gave four. And maybe a program behind it expects a list.

So each change runs a small test: forty questions, three minutes, automatic, in the pull request. It checks the format, the forbidden things and the most important answers. Then the developer sees which of the forty answers look different now.

The large test, with maybe six hundred questions, isn't needed here. It runs at night, and before we change the model, the documents or a big part of the prompt.

One thing I do require: a version is more than the prompt. It's the prompt, the model, its settings and the documents. If we note only the prompt, we can't explain a strange answer from last week.

And the old version must be back within a minute, without a new build.

If the test took two hours, people would avoid it.

### Many people say

"Every change needs the complete test and two approvals." It sounds safe. But then small improvements wait for weeks, or they're packed into one big change, and nobody knows which part made it worse.

### Follow-up

The small test is green, but six of forty answers look different. Who decides if different is fine?

### Follow-up answer

Somebody who knows the topic, not the developer alone. I show the six old and new answers side by side, without saying which one is new. It takes five minutes. If the same discussion comes again and again, we write the result as a rule in the test, for example, "must name the deadline".

## Q2 · The new version is better, 89 points and not 84. The gate is green, and we release. One week later, the team for cancellations complains: their answers got much worse. How did our gate miss this, and how do you build it better?

seconds: 120

### Points

- Says an average can hide a group that got worse
- Splits the test into topics with their own numbers
- Allows no fall in the important topics
- Has some cases that must always be right
- Shows which cases changed from right to wrong
- Has enough cases in small but important topics

### Good answer

One number can hide a lot. Let's say cancellations are twenty of our four hundred test questions. They fell from nineteen right to twelve. At the same time, the many simple questions got better. So the total goes up, and the gate is green.

I'd build the gate in three layers.

First, cases that must always be right. Maybe thirty: no medical advice, no data of other customers, the right cancellation date. One mistake stops the release, whatever the average says.

Second, a number for each topic. The important topics may not get worse than today, apart from a small tolerance.

Third, the total. It may go up slowly or stay the same.

And I always look at the list of cases that were right before and are wrong now. It's short, and it tells me more than 84 or 89.

Twenty questions are also too few for a topic that hurts so much. I'd make eighty from real conversations.

### Many people say

"We raise the limit to 90 points." A higher limit on the same average doesn't help. Cancellations could still fall, as long as other topics get better at the same time.

### Follow-up

The new version is much better for all other customers. Would you hold it back only because of cancellations?

### Follow-up answer

Perhaps I don't have to choose. If we know the topic at the beginning, cancellations stay on the old version, and the rest gets the new one. That's fine for two weeks, not for a year, because two versions mean double work. If we can't separate them, I hold it back. A wrong cancellation costs a customer money.

## Q3 · A letter from the provider: the model that you use will be switched off in four months. You have thirty-one prompts in nine products. How do you plan these four months?

seconds: 150

### Points

- Makes a list first: which prompt, which product, which owner
- Starts early with one difficult and one simple product
- Runs the old prompts on the new model, without changes
- Compares also length, format, speed, tool calls and refusals
- Expects that some prompt sentences are no longer needed
- Plans to finish a month early, and keeps this list alive

### Good answer

First, a list: which prompt, which product, which owner. I check the bills too, because there's often a forgotten night job.

Then I take two products as a trial: a simple one, and the one that worries me most. I run the old prompts on the new model with our test questions, and change nothing yet.

The surprise is often that the new model is better in general, but our product gets worse. Our prompts are full of small repairs for the old model. Some aren't needed anymore, and now they disturb. Or the new model writes longer, and the text doesn't fit on the phone. So I compare not only correct answers, but also length, format, speed, how it uses tools and what it refuses.

Then I sort the rest by risk. The old model is there for going back, but only until the last day. So I plan to be finished after three months.

This comes again next year. The list and the tests stay.

### Many people say

"We change the model name in the configuration, and the new one is better anyway." It's one line, that's true. But the other thirty lines around it were written for the old model, and you find that out from your customers.

### Follow-up

One product has no tests at all, and its developer has left. What do you do with it?

### Follow-up answer

I use the real traffic. I take two hundred real inputs with the answers of the old model, remove personal data, and give them to the new model. People compare the pairs. It isn't a perfect test, because the old answers have mistakes too. But it shows what changes. And I ask the business if they still need this product.

## Q4 · The new version is live for five percent of the visitors. After two days, chats are shorter, and there are fewer bad ratings. The team wants to go to everybody. But the phone support says that more people are calling. What do you think?

seconds: 120

### Points

- Says shorter chats can mean that people gave up
- Few bad ratings can mean that fewer people rate at all
- Compares calls from the new group and the old group
- Measures if the problem was solved, not how the chat looked
- Stops at five percent until this is clear
- Keeps each visitor on the same version all the time

### Good answer

I stay at five percent. Both good numbers can also be bad ones.

A short chat can mean, "I got my answer." It can also mean, "This thing doesn't understand me, I'll call." Then the chat is short, the visitor doesn't rate anything, and the phone rings.

So I need one number that tells me about the end: did the person call us within a day after the chat? I compare the five percent with visitors of the old version in the same two days. If six of a hundred call after the old version, and nine after the new one, we have our answer.

If both groups call equally often, the calls have another reason, maybe a delayed delivery. Then the new version is innocent.

And I read thirty of the short chats. In half an hour I'll know more than from the curves.

For this comparison, each visitor must stay on one version. Otherwise I can't say which one caused the call.

### Many people say

"The numbers are good, and the calls are only a feeling of the support team." Support people often notice a problem before the dashboard does. It costs one query to check, so we should take them seriously.

### Follow-up

You go back to the old version. What happens with visitors who are in the middle of a chat with the new one?

### Follow-up answer

Normally, they finish on the new version, and only new chats start on the old one. A change in the middle can confuse the conversation, because the old prompt may not know the steps of the new one. If the new version does real harm, I stop it at once, and these visitors get a person or a clear message.

## Q5 · Another model scores our answers, and it agrees with our experts in ninety-two of a hundred cases. Last week all our products got four points better, on the same day. Nobody has released anything. What happened, and was the judge ever good?

seconds: 150

### Points

- Says the judge changed, not the products
- Uses a fixed version of the judge model and its prompt
- After a change, scores stored old answers again
- Never compares points from two different judges
- Says ninety-two is weak if nearly all answers are good
- Checks how many of the bad answers the judge finds

### Good answer

If everything gets better on the same day, the judge has changed, not the products. Probably the provider updated the judge model behind the same name, or somebody touched its prompt.

I prove it with stored answers. I take two hundred from last month, where we know the old points, and let today's judge score them. If they also get four points more, it's clear. If not, the model behind our products has changed.

So the judge gets a fixed version. When we change it, we score the old answers again. We never compare points from two judges.

Now the second part. Ninety-two of a hundred sounds strong. But suppose ninety of the hundred answers were good. A judge that always says "good" would agree in ninety cases, without reading one word.

So I ask another question: of the ten bad answers, how many did the judge find? If it's only four, the judge isn't good enough for a gate. I'd collect more bad answers for this check, maybe a hundred, and improve the judge's instructions with them.

### Many people say

"Four points more is good news, and ninety-two percent agreement is excellent." Both numbers look friendly, so nobody asks. A gate with a judge that has moved lets worse versions through, and it does it quietly.

### Follow-up

Two of our experts agree with each other in only eighty-five of a hundred cases. What does that say about the judge?

### Follow-up answer

It says that our rules for "good" aren't clear. We can't measure the judge more exactly than our experts agree with each other. I put the experts together and we discuss the fifteen cases. Often one sentence is missing, for example whether a correct but unfriendly answer counts as good. After that, both the people and the judge get better.

## Tips

- Name the version of everything: prompt, model, settings, documents and judge.
- When you hear an average, ask which group is hidden in it.
- Say how you go back before you say how you go live.
