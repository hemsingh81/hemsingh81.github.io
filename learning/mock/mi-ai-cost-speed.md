---
title: Cost and speed of AI features
topic: AI
level: Architect
minutes: 25
interviewer: Seema
role: FinOps lead
read: azure-tokens-cost, llmops-finops, rag-multimodal-latency, aic-c03
summary: What drives the cost of an AI feature, how to make it faster, and how to scale it without a bad surprise.
---

## Intro

Hi, I'm Seema, and I take care of cloud and AI costs. I am not a developer, so please explain it in clear words. I want to know how you keep an AI feature fast and affordable when many people start to use it.

## Q1 · What decides how much one AI answer costs us?

seconds: 90

### Points

- Says we pay mostly for tokens, small pieces of text
- Counts input and output, and output is usually more expensive
- Says the input is bigger than people think: rules, documents, history
- Says the size of the model changes the price a lot
- Says agents and retries make many calls for one answer
- Measures cost per solved task, not per call

### Good answer

We mostly pay for tokens. A token is a small piece of text, often a part of a word. We pay for the text we send and for the text we get back. With most providers, the output is more expensive per token than the input.

The surprise is the input. The user writes ten words. But we also send our rules, five document parts and the whole chat history. In a long chat, the history is sent again with each message.

The second factor is the model. A large model can cost many times more than a small one. The third is the number of calls. An agent may call the model ten times for one answer, and each retry costs again.

So I don't only look at the price per call. I calculate the cost per solved task, for example per closed support ticket. A cheap model that solves only half of the tickets can be the expensive one in the end.

### Many people say
"It depends on the model, so we look at the price list and take a cheap one." The model matters a lot, that is true. But the list shows a price per token, not how many tokens we send. Two features on the same model can have very different costs, and Seema doesn't hear what we can control.

### Follow-up

How do you estimate the monthly cost before the feature exists?

### Follow-up answer

I build a small version and measure the tokens of about one hundred typical tasks. Then I multiply: users, tasks per user, tokens per task, and the current price from the provider's page. I add a part for retries and growth. I show a low, a normal and a high case, not one number.

## Q2 · Users say the assistant is slow. How do you make it faster without making it worse?

seconds: 120

### Points

- Measures each step first: search, model, tools
- Separates the time to the first word from the full time
- Streams the answer, so users can read early
- Asks for shorter answers, because output takes most of the model time
- Runs independent steps at the same time
- Uses a smaller model where the test set says it is good enough

### Good answer

First, I measure each step: search, model calls, tools. I look at slow cases too, not only at the average. Often a slow search or three calls in a row are the problem, and not the model.

I separate two times: the time to the first word, and the time to the full answer. Users feel the first one most. So I stream the answer. The total time is the same, but the user starts to read after a short moment.

Then I reduce the work. The model writes one token after another, so a long answer takes long. If the user needs three sentences, I ask for three sentences. A shorter input helps the first word. Steps that don't need each other run at the same time, for example two searches.

After that, I check the model size. For sorting a question into a topic, a small model is often good enough.

After each change, I run our test set. A fast wrong answer is no improvement.

### Many people say
"We take a smaller model and stream the answer." Both are good tools. But if the search before the model takes four seconds, the user still looks at an empty screen for four seconds. And nobody has checked if the smaller model still gives correct answers.

### Follow-up

You must check the answer for harmful content before the user sees it. Does streaming still work?

### Follow-up answer

Partly. I can hold back a little text and check it sentence by sentence before I show it. That is a small delay, and a sentence can be fine alone but bad together with others. For risky topics, I don't stream. I show a progress message, check the full answer and then display it.

## Q3 · Explain prompt caching and semantic caching. When is each one a good idea, and what can go wrong?

seconds: 120

### Points

- Prompt caching: the provider reuses the work for the same start of a prompt
- Puts fixed text first and changing text last
- Semantic caching: we return an old answer for a similar question
- Says similar questions can need different answers
- Puts user rights and tenant in the key, to avoid leaks
- Sets an expiry, and clears the cache when documents change

### Good answer

With prompt caching, the provider keeps the work for the beginning of a prompt. If the next prompt starts with exactly the same text, this part is cheaper and faster. The model still writes a new answer, so the risk is low. I only need the right order: fixed rules and documents first, and the user's question last.

Semantic caching is on our side. We compare the new question with old questions. If the meaning is close enough, we return the old answer and don't call the model. This saves the most, but it is risky. "Can I cancel within ten days?" and "Can I cancel after ten days?" look very similar, but need different answers.

So I use it only for general questions with stable answers, such as opening hours. Personal answers never go into a shared cache. The tenant and the rights are part of the key. Answers expire, and they are removed when the document behind them changes. And I check samples of the hits.

### Many people say
"Both save the answer, so the same question doesn't cost twice." This is true only for semantic caching. With prompt caching, the model writes a new answer each time. People who mix them up are afraid of the safe one, or they use the risky one for personal questions.

### Follow-up

How do you choose the limit for "similar enough"?

### Follow-up answer

With real data. I take pairs of real questions and mark which ones may share an answer. Then I test different limits and count the wrong matches. I start very strict and accept fewer hits. A wrong answer costs more than one saved call.

## Q4 · It is the tenth of the month, and the AI budget for the full month is already used. The product manager asks if we must switch the feature off. What do you do?

seconds: 150

### Points

- Finds out who and what uses the money: feature, customer, version
- Looks for a normal reason and for an error, such as a loop
- Stops the waste first, and does not switch everything off
- Puts limits per user, per customer and per run
- Uses smaller models or shorter prompts where quality allows
- Compares the cost with the business value, then plans alerts

### Good answer

I don't switch it off yet. First, I want to know where the money goes. Each call should have labels: feature, customer, model, prompt version. Then I can see it in some minutes.

There are two kinds of reasons. One is success: twice as many users. The other is waste: an agent in a loop, a retry without a limit, one customer with a script, or a new prompt that sends the whole document each time. I compare the start of the rise with our releases.

I stop the waste today: limits for each user, each customer and each run. Then I look at the largest use and make it cheaper, for example with a smaller model for simple questions or a shorter history.

If it is real success, then it is a business question. What does one answer cost, and what does it save us? Maybe more budget is right.

And for the future, I set alerts for the daily cost.

### Many people say
"We set a hard limit for the month, so this can't happen again." A limit is useful, but it doesn't explain where the money went. Perhaps one customer's script uses most of it. With one common limit, the script uses everything again, and all the normal customers lose the feature.

### Follow-up

Should the system stop automatically when the budget is reached?

### Follow-up answer

For a test system, yes. For customers, I prefer steps. At eighty percent, people get an alert. Then low-priority jobs stop, and simple questions go to a smaller model. A hard stop is only for one user or one run that is out of control. A full stop is a decision for a person.

## Q5 · We expect ten times more users next month. The developers say, "No problem, our app scales automatically." What are they forgetting?

seconds: 120

### Points

- Says the bottleneck is the model service, with limits per minute
- Explains that more app servers only hit the limit faster
- Handles "too many requests" with waiting, random delay and a maximum
- Puts work that can wait in a queue
- Checks quota, reserved capacity or a second region early
- Tests with realistic text lengths, and plans what users see when full

### Good answer

They are forgetting the model service. Our app servers can grow, but the model has limits for requests and tokens per minute. With more servers, we only reach this limit faster. Then we get "too many requests," and if every server repeats at once, it gets worse.

So I do several things. I calculate the need: users at the busiest minute, times tokens per question. Then I ask for more quota now, because this can take time. For a steady and high load, reserved capacity may be a good choice. A second region or a second model is my plan B, and it must pass our test set first.

In the app, I split the work. A user in a chat goes first. Reports and summaries go to a queue and can wait. Retries wait longer each time, with a random part and a maximum.

Then we do a load test with real text lengths. And we decide what users see when it is full, for example an honest message.

### Many people say
"They're forgetting the database, it doesn't grow as easily as the app." In many systems, this is the right place to look. Here, the narrow place is probably the model service. We can make our own database bigger ourselves. A higher quota is a decision of the provider, and we may have to wait for it.

### Follow-up

One large customer uses half of the capacity, and the small ones suffer. What do you change?

### Follow-up answer

I give each customer a token limit per minute at the gateway, so nobody can take everything. The limits can follow the contract. The large customer can get its own capacity, and pay for it. I also show the use per customer, so the talk is about facts.

## Tips

- Never say a price from memory. Say how you would measure and calculate it.
- Give costs per solved task. Finance people understand this at once.
- For speed, name the step that is slow before you name a solution.
