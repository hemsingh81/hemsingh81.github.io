---
title: Which AI service, and do we need one?
topic: AI
level: Architect
minutes: 25
interviewer: Nikhil
role: AI engineer
read: why-ai, why-sql, azure-models
summary: Search, SQL or a model. AI Search or your own database, fine-tuning or a better prompt, quota on a busy day, and where the text is processed.
---

## Intro

Hello, I am Nikhil. In AI projects, I hear many product names and few reasons. Today I want the reasons. It is a good answer to say, "For this, I don't need a model."

## Q1 · An electricity company wants an assistant for its customers. Three questions come most often: "How do I read my meter?", "When does my contract end?" and "How much power did our town use in May?" One solution for all three?

seconds: 120

### Points

- The first answer is in a document, so search helps
- The contract end comes from an API, with the user's login
- The town total is a sum, so SQL calculates it
- The model chooses the way and writes the sentence
- The model itself doesn't know the facts

### Good answer

No, these are three different kinds of answers.

"How do I read my meter?" is a text. It stands in a guide. We search for the right paragraph, give it to the model, and the model explains it with the source. That is what people call RAG.

"When does my contract end?" is one fact about one person. It isn't in a document that we should search. The assistant calls our contract API, with the customer's login. The API decides what this person may see.

"How much power did our town use in May?" is a sum over many rows. A model can't add up a million values. A database does it with one query. I'd prepare such queries and let the model only choose one and fill in the town and the month.

So the model is the friendly person at the desk. It understands the question and sends it to the right office. It doesn't know the answers by heart.

The price: three connections to build and to test, not one.

### Many people say

"We put everything into the vector database, then the assistant knows it." For the guide, it works. The contract is old after the first change, and a sum can't be found, only calculated. One tool for all three gives two confident wrong answers.

### Follow-up

A customer asks, "How much does my neighbour pay?" Which of your three ways answers this?

### Follow-up answer

None of them, and this must not depend on the politeness of the model. The API gets the identity of the customer from the login, not from the text. So it can only return their own contract, no matter how the question is written. The model then has nothing to tell. I'd put this question into our tests, in ten different forms.

## Q2 · A law firm has all its texts in PostgreSQL, about two hundred thousand short pieces. The architect has ordered Azure AI Search for the new assistant, "because it is the standard". Would you have ordered it?

seconds: 120

### Points

- Two hundred thousand pieces are small for PostgreSQL
- The vector extension keeps text and data in one place
- A second system needs a copy that must stay fresh
- AI Search is strong with words and meaning together
- Tests with real questions before paying for more

### Good answer

Perhaps not yet. I look at what is there. The texts live in PostgreSQL, and PostgreSQL can store vectors with an extension. Two hundred thousand pieces are a small number for it.

So I'd start there. The text, the client number and the rights are in one database. When a document changes, the text and the vector change in one transaction. There is no copy that can be old, and no second service.

AI Search does more. It mixes the search for words and the search for meaning in one call, and it sorts the best results again with a ranking model. In PostgreSQL, we must build this with our own SQL. For exact things such as a file number, it matters.

So I'd take fifty real questions from the lawyers and test. Is the right text among the first five? If PostgreSQL finds it in ninety-five percent, we are finished. If not, I know why I pay for AI Search.

The architect may be right in the end. But "standard" isn't a test result.

### Many people say

"For AI, you need a real vector database." Vectors are only lists of numbers, and many databases can store them now. The question is how many there are, how people search, and who keeps the copy up to date.

### Follow-up

The firm buys two other firms. Now there are ten million pieces, lawyers search by file number and by meaning, and each document has its own list of allowed people. Do you change?

### Follow-up answer

Yes, now AI Search earns its place. It does both kinds of search in one call, ranks the results, and can filter by the rights of each document. I accept the price: a second copy and a pipeline for changes. When a right is taken away, the copy must learn it quickly. I'd measure this delay and tell it to the firm.

## Q3 · Our assistant for car mechanics finds the right facts. But the answers are long and polite. The mechanics want three short lines: fault, part number, time. The team plans a better search. Or should we fine-tune a model? What do you do first?

seconds: 120

### Points

- The search is good, so a better one changes nothing
- First writes the form into the prompt, with two examples
- A fixed output schema forces the three fields
- Fine-tuning teaches a form, but costs work for each new model
- The part number is checked against the real list

### Good answer

The facts are right and the form is wrong. So a better search repairs something that isn't broken.

Fine-tuning can teach a form, that is true. But it is my third step, not my first.

First, I say in the prompt exactly what I want, and I show two good examples. This takes an hour. Second, I use structured output. I give the model a schema with three fields: fault, part number, time. Then it must answer in this form, and our app shows three lines. The model has no place left for polite sentences.

I think this solves it in most cases.

If a very small and cheap model should do it a million times a day, fine-tuning gets interesting. Then we need some hundred good examples, a test, and the same work again when the base model is retired.

One more thing: a correct form can still hold a wrong number. So our code checks if the part number exists.

### Many people say

"Fine-tuning, then it speaks like a mechanic." It would. But the team would collect examples for weeks and pay for training and hosting, before anybody has tried two clear sentences in the prompt. Try the cheap things first, and in the right order.

### Follow-up

The mechanics are happy. Now they also want the current price of each part, and prices change every day. A developer wants to train the prices into the model. Good idea?

### Follow-up answer

No. Tomorrow the price is another one, and the model still says the old one, very politely. Training is for how it speaks, not for what is true today. The price comes from the shop system through an API, in the moment of the question. It goes directly into the fourth field, so the model can't even change it.

## Q4 · We launch a campaign, and our assistant gets errors with the number 429. The portal shows that we use only half of our quota for each minute. A developer adds: "On an error, ask again at once." What do you think, and what do you do?

seconds: 150

### Points

- The limit is also checked in windows of some seconds
- Asking again at once makes the wave higher
- Waits as long as the answer says, then with growing pauses
- Moves work that can wait into a queue
- Sends fewer tokens before asking for more quota

### Good answer

Both numbers can be true. The quota is given for a minute, but the service looks at short windows, some seconds. A campaign sends everybody at the same moment. So we are over the limit for five seconds, and the minute looks half empty.

"Ask again at once" is the worst reaction. Each failed call counts too. So the wave gets higher, because it is afraid of itself.

I change three things today. The app reads how long it should wait, and waits, with growing and slightly random pauses. After three tries, it shows a friendly message. And all work without a waiting person, such as summaries, goes into a queue.

Then I look at the size of our requests. If we send twenty text pieces and five are enough, we save most of the tokens. This is the cheapest quota that we can get.

If it is still not enough, I ask for more quota, or add a second deployment in another region that our privacy rules allow.

### Many people say

"We buy reserved capacity, then it never happens." With reserved capacity, you can also get a 429, when you go over it. And you pay for it at four in the morning. For one campaign, that is an expensive insurance.

### Follow-up

The campaign is over, but the load stays. It is high and even, from morning to night, and each slow answer costs us customers. Do you think again about reserved capacity?

### Follow-up answer

Yes, now it fits. An even load fills the capacity that we pay for, and the answer times are more stable. I reserve only the base, not the peak. What goes above it runs over to a normal deployment with payment for each token. Before that, I calculate the point where both cost the same, with our real numbers and the current prices.

## Q5 · Our model resource is in Sweden, and the deployment type is "Global", because it has the biggest quota. A customer's privacy officer asks if texts leave the European Union. The developer says, "No, the resource is in Sweden." Is this correct?

seconds: 120

### Points

- The place of the resource isn't the place of processing
- "Global" means that any region may process the text
- Stops sending personal data until it is changed
- Chooses a Data Zone deployment for the EU, or a regional one
- Accepts less quota or fewer models as the price

### Good answer

No, this answer is wrong, and it is a very common mistake.

The resource has an address in Sweden. Stored data stays there. But the deployment type decides where the model works on the text. "Global" says: take any place in the world with free power. This is why it has the biggest quota. So a text can be processed outside of Europe, even when nothing is stored there.

I tell the privacy officer the truth on the same day, before we send more personal data. Then I change the deployment to a "Data Zone" type for the European Union. The text is processed in the zone, but maybe not in Sweden. If the contract says "only Sweden", I need the regional type.

What do we pay? Usually less quota, sometimes a higher price, and new models can come later there. I'd check the current list of models for each type.

And I make it a rule in our infrastructure code: nobody can create a global deployment for customer data.

### Many people say

"Microsoft doesn't train with our data, so it is fine." This may be true, but it answers another question. The officer didn't ask what happens with the text. The question was where it goes. Listen for the word "where".

### Follow-up

Another application only writes short texts for our public product catalogue. There is no personal data in it. Must it use the European type as well?

### Follow-up answer

No, for public product texts, "Global" is fine. We get more quota and often the newest models first. I'd keep the two applications in separate resources, so that nobody mixes them by mistake. And I write down why this one is allowed. If somebody later adds customer names to the texts, the reason is gone, and the decision must be made again.

## Tips

- Sort the question first: a text, a fact about one person, or a sum?
- Find out if the search or the answer is wrong before you change anything.
- Try the cheap steps first, and say in which order.
