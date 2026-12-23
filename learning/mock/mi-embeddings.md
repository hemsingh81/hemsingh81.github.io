---
title: Close is not the same as correct
topic: AI
level: Senior
minutes: 25
interviewer: Nikhil
role: AI engineer
read: rag-embeddings-indexes, azure-embeddings, rag-hybrid-rerank
summary: What vector search really finds, why it misses without an error, and how to change the model safely.
---

## Intro

Hi, I'm Nikhil, and I build the search behind our AI assistants. Vector search looks like magic in a demo, and then it does strange things with real users. I will give you some of these strange things. Think aloud, please, I like to hear the way to the answer.

## Q1 · In our online shop, a customer searches for "shoes without laces". The first result is a shoe with very nice laces, and its similarity score is high. Is our embedding model broken?

seconds: 90

### Points

- Says no: the model finds texts about the same topic
- Explains that small words like "without" change the vector only a little
- Says a high score is not a proof of a correct result
- Puts hard facts, like the closure type, in a filter field
- Adds a reranker for wishes that no field can express
- Tests with real searches that contain "without" or "not"

### Good answer

No, it does what it was made for. An embedding puts texts with a similar topic near each other. "Shoes with laces" and "shoes without laces" have nearly the same topic, so they are neighbours. The small word "without" changes the vector only a little.

So a high score means "this is about the same thing". It does not mean "this is what the customer wants".

I repair it in two places. The closure of a shoe is a fact, so it belongs in a product field: laces, zip or none. We read the wish from the search text and use it as a filter.

For wishes that have no field, I add a reranker. This is a second model that reads the question and each result together, so it can notice the "without". It's slow, so it sees only the best fifty results.

And I collect real searches with "not" and "without" as a test.

### Many people say

"The model is too weak, we need a bigger one." A bigger model may be a little better here. But it still measures how near two texts are, and a hard fact should not depend on that.

### Follow-up

Can we just hide all results with a score below 0.8?

### Follow-up answer

Not with a number from a blog. Scores differ from model to model, and here the wrong shoe has a high score. I could find a limit with our own test searches, and use it to say "nothing found". But it removes texts from another topic, not wrong shoes.

## Q2 · Technicians in a factory search for the error code E-4417. We already use hybrid search, so keywords and vectors together. Still, the right page is only in place six. How can that be?

seconds: 120

### Points

- Says a code has no meaning, so the vector search only guesses
- Explains that the fusion rewards pages that are in both lists
- So a page that only the keyword search finds can lose
- Checks if the text search cut the code into pieces
- Finds codes by their pattern and searches for them exactly
- Looks at both lists separately before changing anything

### Good answer

First, I look at the two lists separately, before they are joined.

Probably the keyword search has the right page in first place. The vector search doesn't have it at all, because a code has no meaning for it. It returns pages about other error codes.

Now the two lists are joined, often with reciprocal rank fusion. Each page gets points for its place in each list. A page that is fifth in both lists gets more points than a page that is first in only one. So five average pages can stand before the right one.

I also check how the text index cuts words. Perhaps it made "E" and "4417" from the code, or it removed the hyphen in only one place.

My repair is simple. A code has a clear pattern. If the search text contains one, we first look for exactly this code, and those pages come first. The price is a small extra rule that somebody must maintain when new code formats come.

### Many people say

"Hybrid search solves exact words, so the page must be missing in the index." Hybrid search only makes sure that keywords are heard. Joining the lists can still push the exact hit down, so you must look at each list alone.

### Follow-up

Could you simply give the keyword list more weight for all searches?

### Follow-up answer

It helps for codes, but it hurts other searches, like "machine makes a loud noise", where the page uses different words. One weight for all is always a compromise. I'd rather look at the type of the search first. If I change the weight, I measure both types separately.

## Q3 · A better embedding model is out, with the same number of dimensions. A developer wants to use it for new documents from today, and leave our two million old vectors as they are. What do you say?

seconds: 120

### Points

- Says no: each model has its own space, they can't be mixed
- Warns that the same length means no error, only bad results
- Creates new vectors for all documents in a second index
- Compares both indexes with the same test questions
- Switches documents and questions together, and keeps the old index
- Stores the name of the model with each vector

### Good answer

No. Each model has its own map. The same sentence has a different place on each map. So a distance between an old and a new vector means nothing.

The dangerous part is that both vectors have the same length. So there is no error, and users slowly find less.

So I build a second index next to the first one. We create new vectors for all two million chunks in the background. New and changed documents go to both indexes in this time.

Then I run the same test questions on both. If the new one is really better, we switch. The question must use the same model as the index, so both change in one step. The old index stays for some weeks, so we can go back.

The price is double storage for some time and the cost of the new vectors. If the gain is small, I stay with the old model.

### Many people say

"The dimensions are equal, so it fits." It fits only technically. The numbers have the same count but another meaning, like two maps with the same paper size. Nobody sees an error, and that makes it worse.

### Follow-up

We can't pay for all two million now. Is there a middle way?

### Follow-up answer

Yes. I look at which documents were really used in answers in the last months. Often it is a small part. I move this part first, as a separate index with its own model, and search both. But I don't compare the scores of the two. I join them by rank, or a reranker decides.

## Q4 · On our flat rental site, we take the ten nearest flats and then filter by town. In a small town the page is empty, although we have forty flats there. What happens, and how do you repair it?

seconds: 120

### Points

- Says the filter comes too late, after the ten were chosen
- Explains that big cities fill the ten places
- Moves the filter into the search, not behind it
- Knows that a strict filter is hard for a vector index
- With only forty flats, compares all of them exactly
- Tests with small towns, not only with the big city

### Good answer

The order is wrong. We first take the ten nearest flats of the whole country, and then we filter. Almost all ten are in big cities, so after the filter nothing is left. The forty flats were never looked at.

The better way is to filter inside the search. Most vector databases can do this, but I check how. Many indexes are a graph: the search walks from neighbour to neighbour. If only very few neighbours pass the filter, the walk can end too early, or it becomes slow.

Here is the nice part. With forty flats I don't need a vector index at all. A normal index on the town finds the forty, and the database compares all of them exactly. That's fast and complete.

So my rule is: few rows after the filter, compare all. Many rows, use the vector index with the filter. Some databases choose this themselves, and I test it with the smallest town.

### Many people say

"Then we take the first thousand and not ten." It repairs the towns you tested and makes each search heavier. In the smallest town the page can still be empty, and nobody tells you.

### Follow-up

Now each flat owner may see only own flats. Is this the same kind of filter?

### Follow-up answer

Technically yes, but a mistake is much worse. An empty page is annoying, a stranger's flat on the page is a data leak. So this filter is set by the server from the login, for every query, and can't be left out. If there are few large customers, I'd even use separate indexes.

## Q5 · We grew from one hundred thousand to five million text chunks. The search still answers in eight milliseconds, without errors. But users find less than before, with the same model. How can we find out why?

seconds: 150

### Points

- Says a vector index is approximate and may miss the nearest texts
- Fast and without errors says nothing about what is missing
- Compares the index with an exact search for some hundred questions
- If the index misses texts, lets it search wider and accepts more time
- If the index is fine, sees that more similar texts compete now
- Repairs this with filters, a reranker or fewer useless documents

### Good answer

There are two suspects, and I must separate them first.

The first is the index. A vector index doesn't compare the question with all five million texts. It takes a short way and finds most of the nearest ones. This is called approximate search. With more data and the old settings, it can miss more. It's still fast, and there is no error.

I can measure it. I take three hundred real questions and run each one twice: with the index, and as an exact search over everything. If the index finds only eighty of a hundred true neighbours, I let it look wider. It gets slower, and that's fine.

If the index finds ninety-eight of a hundred, it is innocent. Then the second suspect is the data. With fifty times more texts, many similar but useless ones stand before the right one. A better index setting doesn't help. I need filters, a reranker, or I remove old and double documents.

This test takes one day.

### Many people say

"The database is healthy, eight milliseconds is great, so the model must be bad." The speed is exactly the point: the index is fast because it doesn't look at everything. You must measure what it leaves out.

### Follow-up

To save memory, someone wants to store shorter, rounded vectors. Would you allow it?

### Follow-up answer

Yes, with a test. Rounded vectors need much less memory, but near neighbours get mixed up. A common way is to find two hundred candidates with the small vectors, and then sort them again with the full ones from disk. I run the same three hundred questions and accept it if we lose almost nothing.

## Tips

- Separate three things aloud: what the model finds near, what the index misses, and what the user needs.
- When something is fast and has no errors, say how you would measure what is missing.
- For each change, name the test questions you would run before and after.
