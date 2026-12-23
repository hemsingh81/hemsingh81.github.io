---
title: RAG in production
topic: AI
level: Architect
minutes: 25
interviewer: Arjun
role: Principal architect
read: rag-hybrid-rerank, rag-memory-security, rag-ingestion, llmops-rag-eval
summary: Wrong answers, access rights, fresh data, hybrid search and reranking in a RAG system that real people use.
---

## Intro

Hello, I'm Arjun, and I work as an architect on our knowledge platforms. A RAG demo is easy, but production is hard, so today we talk about production. I will interrupt you with small questions, and that is a good sign.

## Q1 · The RAG demo was a big success. What is missing before ten thousand employees can use it?

seconds: 90

### Points

- Access rights: each user finds only the documents they may read
- A test set, to measure quality before each change
- A pipeline that keeps the index fresh and deletes old documents
- Monitoring, tracing and a way for users to give feedback
- Limits for cost and speed, and a plan when the model is down
- A business owner for the content

### Good answer

A demo uses fifty clean documents and friendly questions. Production has old files, secret files and strange questions. So I look at six things.

First, access rights. The search must return only documents that this user may read. Second, a test set with real questions, so we can measure the quality before each change. Third, a pipeline for the data. New documents must arrive, changed ones must be updated and deleted ones must disappear.

Fourth, tracing. For each answer, I want to see the question, the chunks, the prompt version and the user feedback. Fifth, cost and speed: limits per user, and a clear message or a second model when the first one is not available.

Sixth, an owner in the business. If two policies say different things, no technology can decide which one is right.

Then I start with one department, learn for a few weeks, and open it step by step.

### Many people say
"We must scale it: more servers, a load balancer and autoscaling." Ten thousand users need some capacity, that is true. But a RAG project rarely stops because of servers. It stops because somebody sees a secret file, or because nobody trusts the answers. The word "scale" hides these two harder problems.

### Follow-up

You can finish only two of these before launch. Which two?

### Follow-up answer

Access rights and the test set. A leak of salary data ends the project on the first day. And without a test set, I can't say if the answers are good or if a change makes them worse. The others I start small, with a pilot group and manual work.

## Q2 · When is vector search alone not enough, and how do hybrid search and reranking help?

seconds: 120

### Points

- Says vector search is good for meaning but weak for exact words
- Gives examples: product codes, names, short forms
- Explains hybrid: keyword and vector search run together
- Merges both lists by rank, for example with reciprocal rank fusion
- Explains reranking: a second model scores question and chunk together
- Names the price of reranking: more time and cost, so only the top results

### Good answer

Vector search finds meaning. That is great for "How do I get my money back?" when the text says "refund process." But it is weak for exact things: a part number, a clause number, a person's name or an internal short form. There, classic keyword search is better.

Hybrid search runs both at the same time. Their scores can't be compared directly, so we merge the two lists by position. A common way is reciprocal rank fusion.

Then comes reranking. The first search is fast but not so exact, because the question and the chunk were embedded separately. A reranker reads both together and gives a better score. This is slower, so I use it only for the first results, maybe fifty, and I send only the best few to the model.

I add these steps one by one, and I measure each one with our test questions. If reranking gives no better result for our data, I leave it out.

### Many people say
"Hybrid search is always better, so I switch it on together with reranking." It is often better, but not always. If both come at once and the results change, nobody knows which part helped. The candidate also doesn't mention that users wait longer. A good answer names a question where vector search fails.

### Follow-up

Which number tells you that the search part got better?

### Follow-up answer

I measure recall at k: in how many test questions is the right chunk in the top k results? I also look at the position of the first right chunk. I measure this without the language model. So I know if a change helped the search, and not only the wording of the answer.

## Q3 · How do you make sure that nobody gets an answer from a document they are not allowed to open?

seconds: 150

### Points

- Filters by rights in the search, before the model sees any text
- Never asks the model in the prompt to keep secrets
- Stores the allowed groups or tenant as metadata with each chunk
- Takes the user's identity from the validated token, on the server
- Updates the index when rights change, and knows the delay
- Watches caches, logs and chat history, which can also leak

### Good answer

The main rule is: the model must never see text that the user may not read. If the text is in the prompt, it can come out. A sentence in the prompt is not a security control.

So I filter in the search. When we load a document, we store its rights with each chunk: tenant, and allowed groups or users. For each question, the server reads the user from the validated token and gets the groups. The search runs with this filter.

The hard part is change. So I sync rights often, and I tell the business how long the delay is. For very sensitive sources, I check the right again in the source system, just before the chunk goes into the prompt.

I also look at side doors. A shared answer cache must include the rights in its key. Logs and chat history contain the same secret text, so they need the same protection. And I test it: two users, one question, different results.

### Many people say
"I write in the system prompt that the model must not show confidential documents." It sounds like a clear rule. But the model doesn't know who is allowed to see what, and a clever question can lead it around the rule. An access right should give the same result every time, and a model can't promise that.

### Follow-up

Why not search first and remove forbidden results afterwards?

### Follow-up answer

It can work as a second check, but alone it is weak. If all ten results are forbidden, the user gets nothing, although allowed documents exist at place eleven. And one forgotten filter in the code leaks data. So I filter inside the search and check again afterwards for sensitive sources.

## Q4 · Support agents say, "Since last Tuesday the assistant tells customers the old return rule." The new rule was published on Monday. Walk me through it.

seconds: 150

### Points

- Reduces the damage first: a note to agents, or a block on the topic
- Reads the trace: which chunks and versions were used
- Checks the pipeline: did the new document arrive in the index?
- Checks for old versions that are still in the index
- Checks the caches for old answers
- Adds a freshness alert and a test, so it can't return quietly

### Good answer

First, I reduce the damage. Support agents get a short note with the right rule, and if needed the assistant gives only a link for this topic.

Then I take one wrong answer and read its trace. Which chunks came back, from which document and version? There are three usual cases. One: the new document never came into the index, because the job failed or the file has a new format. Two: the new one is there, but the old one is too, and the search picks the old one. Three: the search is right, but a cached answer from before Monday is still served.

The fix depends on the case. But the design must also change. Each document gets a stable id, a version and a date from which it is valid. A new version replaces the old chunks, and clears the cached answers. I add an alert when the source is newer than the index for too long. And this question goes into our test set.

### Many people say
"I start the indexing job again, then the new rule is there." Maybe the answers are right after that. But a new run often only adds documents, so the old rule may still be in the index. And while the job runs, agents continue to give wrong information to customers. They need a message first.

### Follow-up

Is it enough to tell the model, "Always prefer the newest document"?

### Follow-up answer

It helps a little, if the date is visible in each chunk. But the model may still mix two rules, and the old chunk uses space. I prefer to solve it in the data: only valid versions are in the normal search. If people need history, that is a separate filter with a date.

## Q5 · Your report shows that 95 percent of the answers are "faithful to the sources". The business still says many answers are wrong. How can both be true?

seconds: 120

### Points

- Explains faithful: the answer agrees with the retrieved text
- Says the retrieved text itself can be wrong, old or not relevant
- Says the test questions may not look like real questions
- Measures the parts apart: retrieval, faithfulness, relevance, correctness
- Compares with answers approved by experts
- Reads the bad cases together with the business

### Good answer

Both can be true, because faithful is not the same as correct. Faithful means that the answer agrees with the text we found. If we found an old document, the answer repeats it. It is faithful, and still wrong.

There are more reasons. The answer can be faithful, but miss the question: the user asks about India, and we explain the rule for Germany. Or our test questions are too easy, because the project team wrote them. Real users write short, unclear questions with spelling mistakes.

So I measure the parts separately. Did the search find the right chunks? Is the answer supported by them? Does it answer the question? And is it correct, compared with an answer that an expert approved? The last one is what the business means.

Then I sit with the business and read fifty bad answers. We sort them by reason. Usually, two or three reasons explain most of them. Then I put real questions into the test set and report correctness first.

### Many people say
"Then the measurement is wrong, or the business only sees the bad cases." The second part can happen, because people report mistakes more than good answers. But the number is probably right. It just answers another question than the one the business asks. First, both sides should agree on what "wrong" means.

### Follow-up

Experts have no time to write hundreds of approved answers. What do you do?

### Follow-up answer

I start with about fifty, taken from the most common and the most risky real questions. A model can write first drafts, and the expert only corrects them, which is faster. Each bad answer that a user reports becomes a new case. So the set grows from daily work.

## Tips

- Split every quality problem into search, answer and data. Then find the guilty part.
- Say clearly that access rights belong in the search, not in the prompt.
- Bring numbers for the search alone, not only for the final answer.
