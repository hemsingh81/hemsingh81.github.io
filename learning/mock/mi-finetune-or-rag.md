---
title: Teach it, show it, or just ask better
topic: AI
level: Senior
minutes: 25
interviewer: Nikhil
role: AI engineer
read: rag-vs-long-context, azure-models, rag-fundamentals
summary: Real cases for fine-tuning, RAG, long context and small models, and what each one costs you a year later.
---

## Intro

Hello, I'm Nikhil. Every month somebody asks me to train a model for them, and most of the time I say no. Sometimes I say yes with pleasure. I will give you a few cases, and you decide. Please tell me also what your choice costs later.

## Q1 · A bank wants to fine-tune a model on its product handbook. "Then it knows our products," they say. Is this a good way?

seconds: 90

### Points

- Says no: fine-tuning is good for behaviour, weak for facts
- Facts change, and then the training must be done again
- The model can't show which page a fact came from
- Can't hide a learned fact from some users
- Uses RAG: finds the right page and gives it to the model
- Would fine-tune for a fixed style, format or simple task

### Good answer

I'd say no, because they want knowledge, and fine-tuning mostly teaches behaviour.

Fine-tuning means that we train a finished model a bit more with our own examples. It learns how to answer: the tone, the format, the choice between categories. It can pick up some facts too, but not reliably. It may mix the fees of two accounts.

There are three more problems. When a fee changes on Monday, the model still knows the old one, and we must train again. It can't show the page where the fact comes from, and a bank needs that. And if there's one internal chapter in the handbook, we can't hide it from customers anymore.

So I use RAG here. For each question we search the right page, give it to the model, and it answers from this page with a link. A new fee means one changed page.

If the bank later wants the same form for every answer, then we can talk about fine-tuning.

### Many people say

"Fine-tuning is for experts with more money, RAG is the cheap version." They solve different problems. One changes how the model behaves, the other changes what it can read. Some systems use both.

### Follow-up

The bank says, "But then every question needs a search, and that is slower." Is this a reason?

### Follow-up answer

The search is a small part, maybe a few hundred milliseconds. Writing the answer takes longer. And I'd ask what a wrong fee costs the bank. If the speed really matters for some questions, I prepare checked answers for the twenty most common ones. That's faster than any model.

## Q2 · A railway company has one rule book for its conductors, only one hundred and fifty pages. A modern model can read it completely with each question. Do we still need RAG?

seconds: 120

### Points

- Says probably not: small, stable and the same for everybody
- Sees a gain: no chunks, no search that misses a page
- Uses prompt caching, because the book is the same each time
- Names the price: each question carries the full book
- Tests questions whose answer is in the middle or in two places
- Would change to RAG with many books, or with different rights

### Good answer

Probably not. RAG is for cases with too many texts, and one book isn't too much.

If the full book is in the context, many faults disappear. No chunk is cut in the wrong place, and no search misses the page. The model also sees an exception forty pages later.

The price is that every question carries the whole book. So I put the book first and the question at the end. Then the provider can cache the first part, if it offers prompt caching, and it gets cheaper and faster.

I also test. Models can miss a detail in a long text. So I write sixty questions: some from the beginning, some from the middle, and some that need two pages. I also ask the model to name the rule number, and my code checks if it exists.

I change my mind when there are twenty books, when the book changes every hour, or when some people may not see all pages. Then a search is better.

### Many people say

"Serious AI projects need a vector database." For one book, it brings a new system and new mistakes. A simple solution that you can test in two days is also serious.

### Follow-up

Next year there will be thirty rule books, for different regions. What do you change?

### Follow-up answer

Not everything. A conductor works in one region, so my code already knows which book is right. We choose this one book and put it completely in the context, as before. It's a very simple kind of search: first choose the document, then read all of it. Only questions over several regions need more.

## Q3 · An insurer sorts three hundred thousand damage reports a month into forty categories. A large model with a long prompt does it well, but it is too slow and too expensive. What do you suggest?

seconds: 120

### Points

- Says this is a good case for a small, trained model
- The task is narrow, repeated often, and has fixed answers
- Takes examples checked by people, also from rare categories
- Keeps some checked reports away from training, for the test
- Sends unsure cases to the large model or to a person
- Plans new training when categories change

### Good answer

Here I say yes to training. The task is small, always the same, and very frequent.

I take a small model and fine-tune it for these forty categories. I'd also try something even simpler: turn each report into an embedding and train a normal classifier on it. Sometimes that's enough.

I need good examples. The insurer has years of sorted reports, but people sorted some of them carelessly. So experts check a few thousand, and I look that rare categories, such as hail on a glasshouse, have enough examples too. Eight hundred checked reports are never used for training. They are my test.

The small model won't be sure every time. If it isn't, the report goes to the large model, and the really strange ones to a person. Perhaps ninety of a hundred stay with the small one.

The price comes later. When category forty-one arrives, a prompt needs one new sentence, but my model needs new examples and new training. So somebody must own this.

### Many people say

"Wait, large models get cheaper every year." Perhaps, but the insurer has the problem now. And for a narrow task that runs all day, a small model will normally stay cheaper and faster than a large one.

### Follow-up

May we use the answers of the large model as training examples, to save the experts' time?

### Follow-up answer

Technically it works well, but I check two things. The provider's terms must allow this use. And the small model learns the mistakes of the large one too, so experts still check a sample, mainly the difficult categories. My test set is made only by people. Otherwise I'd measure how similar the two models are, and not how correct.

## Q4 · We fine-tuned a model on two thousand real answers from our support team. Now it writes in our friendly style. But it also invents delivery dates and promises discounts. How did it learn that?

seconds: 150

### Points

- Says it learned this from our own examples
- People took the date from another system that the example doesn't show
- So the model learned to write a date without a source
- Some people gave discounts, and that looked normal
- Each example must contain all facts that its answer uses
- Adds examples where the right answer is "I don't know yet"

### Good answer

We taught it. An example has a question and an answer. The customer writes, "Where is my sofa?" Our colleague answers, "Hello Radha, your sofa comes on 12 May." The colleague looked at the delivery system. But this isn't in the example. The model sees only: somebody asks for a sofa, and a friendly date is the right answer. So it learns to write a date without a source.

The discounts are the same. Some colleagues gave ten percent to calm people down. In the data, it looks normal.

So I repair the data. Every example must contain what the answer needs: question, delivery status, rule, and then the answer. If I can't find the facts anymore, I throw the example away, and the discounts too.

And I add examples for the other side: no status is given, so the good answer is, "I'll check this and come back to you."

Then I train again. Eight hundred clean examples can be better than two thousand quick ones.

### Many people say

"The model hallucinates because it was trained too little, so add more examples." More of the same examples teach the same habit more strongly. The number wasn't the problem, the missing facts were.

### Follow-up

Could we keep this model and simply forbid dates and discounts in the prompt?

### Follow-up answer

For the first days, yes, together with a check in code that stops each date that isn't in our data. But the prompt now fights against two thousand examples, and sometimes the examples win. For a lasting repair, I clean the data. I'd also ask if style alone needs training. A few good examples in the prompt may be enough.

## Q5 · A colleague shows a slide: "Our fine-tuned model has 91 points, the normal model with a prompt has 82. So fine-tuning wins." Which questions do you ask before you believe it?

seconds: 120

### Points

- Asks how much work went into the prompt of the normal model
- Wants a fair try for both, also with good examples in the prompt
- Checks if test cases, or near copies, were in the training
- Asks where the nine points come from: form or content
- Looks at new kinds of questions, not only at known ones
- Adds the cost of upkeep to the comparison

### Good answer

My first question is, "How long did you work on the prompt?" Often the team worked six weeks on the training and one afternoon on the prompt. I'd give the normal model two more days, with eight good examples in the prompt. Perhaps it reaches 88.

The second question: where do the test cases come from? If you mix all old tickets and cut off a part for the test, nearly the same ticket can be in both parts. Many people report the same fault, for example. Then the model remembers and doesn't understand. I'd train with tickets until June, and test with tickets from July.

Third, what are the nine points? If the normal model only used a wrong format, a schema repairs it without training.

Fourth, what happens with something new, like a product from last week?

And then the price. A trained model must be stored, tested and trained again when the world changes. For three points I wouldn't do it, for nine real ones I would.

### Many people say

"Nine points is a clear difference, so the question is answered." The numbers are honest, but the comparison may not be. A strong method against a weak opponent always looks good on a slide.

### Follow-up

You check everything, and the nine points are real. In a year, the provider retires the base model. What is lost?

### Follow-up answer

The trained model is lost, but not the important part. The clean examples and the test set belong to us, and with them we can train the next model in days. Before that, I test the new normal model with a good prompt. It may be at 91 without any training. Then I'm happy and stop training.

## Tips

- Ask first what is missing: knowledge, behaviour, or only a clear instruction.
- For each choice, say what happens when a fact changes on Monday.
- Compare fairly: the simple solution needs a good try too.
