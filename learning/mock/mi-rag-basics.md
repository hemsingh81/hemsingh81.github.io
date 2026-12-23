---
title: RAG from the start
topic: AI
level: Junior
minutes: 25
interviewer: Nikhil
role: AI engineer
read: rag-fundamentals, rag-chunking, rag-embeddings-indexes, azure-rag-search
summary: What RAG is, how chunks, embeddings, search and the prompt work together, and the first mistakes to avoid.
---

## Intro

Hi, I'm Nikhil, and I build AI features here. We will talk about RAG, from the first document to the final answer. Please explain it as you would to a new colleague, with small examples. It is fine to think for a moment first.

## Q1 · Explain RAG to me as if I were a new developer in your team. Why do we need it?

seconds: 90

### Points

- Says RAG means retrieval-augmented generation: search first, then answer
- Says the model does not know our private or new documents
- Describes the steps: question, search, add text to the prompt, answer
- Says the answer can show its sources
- Says RAG reduces wrong answers, but does not remove them

### Good answer

RAG means retrieval-augmented generation. In simple words: search first, then answer. We need it because a language model learned from general text, up to some date. It doesn't know our leave policy or a contract from last week. If we ask anyway, it may invent something that sounds right.

So with RAG, we do it in steps. The user asks a question. Our system searches in our documents and finds the few best pieces of text. We put these pieces into the prompt, together with the question. Then the model writes an answer from this text.

It is like an exam with an open book. The student doesn't need to remember everything, but must find the right page.

There are two more advantages. We can show the source, so the user can check it. And when a document changes, we update the search index, and we don't train a model. But RAG only reduces wrong answers. If the search finds the wrong page, the answer will also be wrong.

### Many people say
"RAG means we connect the model to a vector database." This is a common way to build it, but it names a part and not the purpose. The new colleague still doesn't know why we do it. RAG also works with a simple keyword search. The important thing is that the text is found first.

### Follow-up

Why don't we just train the model on our documents?

### Follow-up answer

Training is good for teaching a style or a format, but it is not a reliable way to store facts. It costs time, we must repeat it when documents change, and it can't show a source. It also can't hide a document from one user. For facts that change, search is simpler.

## Q2 · What is an embedding, and how does it help us to find the right text?

seconds: 90

### Points

- Says an embedding is a list of numbers for the meaning of a text
- Says texts with similar meaning are close to each other
- Gives an example with different words and the same meaning
- Explains the search: embed the question, find the nearest chunks
- Uses the same embedding model for documents and questions
- Knows a weakness: exact codes and numbers

### Good answer

An embedding is a list of numbers that describes the meaning of a text. A special model makes it. Texts with a similar meaning get numbers that are close to each other.

Here is an example. One user asks, "How many holidays do I get?" The document says, "Employees have twenty days of annual leave." There are almost no equal words, so a simple word search may fail. But the meaning is close, so the embeddings are close.

The search works like this. First, we make an embedding for each piece of our documents and store it in a vector index. When a question comes, we make an embedding for the question too. Then we ask the index for the nearest pieces. We must use the same embedding model for both sides, because numbers from two models can't be compared.

There is a weakness: exact things, like the error code "E-4711" or a product number. There, a normal keyword search is often better, so many systems use both.

### Many people say
"An embedding converts text into a vector." It is correct, and many people stop here. But this says only the format, not the use. The interviewer waits for the word "near": two texts with the same meaning lie near each other. Without this, nobody understands how a search can work with numbers.

### Follow-up

You want to change to a better embedding model. What must you do?

### Follow-up answer

I must make new embeddings for all documents, because old and new numbers don't fit together. I build a second index next to the old one, test it with real questions, and then switch. The old index stays for a short time, so I can go back.

## Q3 · How do you cut a long document into chunks, and what goes wrong with a bad size?

seconds: 120

### Points

- Explains why we cut: search finds small parts, and the prompt has limited space
- Says too small loses the context
- Says too big mixes several topics and costs more
- Cuts at natural places, such as headings and paragraphs
- Uses a small overlap between chunks
- Keeps metadata, and tests the size with real questions

### Good answer

We cut a document because the search should find the exact part, not a book of a hundred pages. Also, the space in the prompt is limited, and tokens cost money.

The size is a balance. If a chunk is too small, it loses its context. "This is allowed after six months" is useless if we don't know what "this" is. If a chunk is too big, it mixes several topics. Then the embedding is not clear, and the model gets a lot of text that it doesn't need.

I start with natural borders: headings, then paragraphs. A table should stay together with its header. I add a small overlap, so a sentence at the border is not lost. With each chunk, I store metadata, such as the document name, the page and the date. That helps to show the source.

There is no perfect number for all documents. So I take a normal size, test it with twenty or thirty real questions, change it and compare the results.

### Many people say
"I use chunks of 500 tokens with an overlap of 50, that is the standard." As a first try, such values are fine. But there is no standard that fits every text. A price table, a contract and a chat need different cuts. The number sounds like experience, and the reason for it is missing.

### Follow-up

Your documents are scanned PDF files with tables. What changes?

### Follow-up answer

A scan is only a picture, so I first need text recognition that also understands the layout. Then I check the result by eye, because mixed columns are common. I keep each table as one piece, with its title. If the text is wrong at this step, no later step can repair it.

## Q4 · You built a chatbot for the HR handbook. A colleague asks about parental leave, and the bot gives a wrong number. How do you find the reason?

seconds: 120

### Points

- Repeats the same question and looks at each step
- Looks first at the chunks that the search returned
- If the right text is missing, checks the search and the chunks
- If the right text is there, checks the prompt and the model
- Checks for an old version of the document
- Adds the question to a test set after the fix

### Good answer

I don't change the prompt first. I look at each step, because the mistake can be in the search or in the answer.

I ask the same question again and look at the chunks that the search returned. This is the most important step. If the right paragraph is not there, the problem is in the search. Maybe the chunk was cut in the middle of a table. Maybe the document was never loaded. Or the handbook says "family leave," and the search didn't connect the words.

If the right paragraph is there, but the answer is wrong, I look at the prompt. Did we tell the model to use only the given text? Did it get two different numbers? That happens often: the old handbook from last year is still in the index, together with the new one.

I repair the real cause, for example by removing the old version. Then I put this question and the correct answer into a small test set.

### Many people say
"I would improve the prompt and tell the bot to be more careful." It is quick to try, so many people begin there. But if the bot never got the right paragraph, no careful wording can create it. And a changed prompt also changes all the other answers, which were good until now.

### Follow-up

The answer is not in any document. What should the bot say?

### Follow-up answer

It should say clearly that it didn't find this in the handbook, and tell the user whom to ask. I write this rule into the prompt. I also test it with some questions that have no answer. A bot that says "I don't know" is better than a bot that guesses.

## Q5 · The bot misses some answers. A teammate says, "Let's just send fifty chunks to the model and not five." Good idea?

seconds: 90

### Points

- Says more text is not automatically better
- Explains that the model can overlook the right part in long text
- Mentions more cost and slower answers
- Asks first whether the right chunk is in the fifty
- Suggests: get many chunks, reorder them, send only the best
- Decides with a test, not with a feeling

### Good answer

It is a common idea, but I would not start there. More text is not always better. When the right sentence is between forty-nine other pieces, the model can overlook it or use a wrong one. We also pay for all these tokens each time, and the user waits longer.

But the idea gives us a useful test. I look at the fifty results for the questions that fail. If the right chunk is not in the fifty, then more chunks will not help. Then I must repair the chunking or the search, for example by adding keyword search.

If the right chunk is there, but at place thirty, then the order is the problem. Then I use reranking. That means a second model reads the question together with each chunk and sorts them again. I get fifty, sort them, and send only the best five or so.

And I compare both ways with the same test questions: correct answers, cost and time.

### Many people say
"Yes, today's models have a big context, so we can send more." The space is really there. But "it fits" and "it is used well" are two different things. The teammate also doesn't know why answers are missing. If the document was never loaded, five hundred chunks won't bring it back.

### Follow-up

Some models can read very long texts now. Do we still need the search?

### Follow-up answer

For one or two documents, I can put the full text in the prompt, and that is simple. For thousands of documents, it is too slow and expensive, or it doesn't fit. Search also lets me filter by user rights and show the exact source. So it depends on the amount of data.

## Tips

- Explain RAG as steps in order: cut, embed, store, search, prompt, answer.
- For a wrong answer, always look at the found chunks before the prompt.
- Say "I would test it with real questions" when you are asked for a number.
