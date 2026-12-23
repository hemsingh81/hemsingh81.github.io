---
title: Choosing and modelling NoSQL
topic: Data
level: Senior
minutes: 25
interviewer: Anjali
role: Senior backend developer
read: db-cosmos-partitioning, db-cosmos-modeling, sd-storage-engines, sa-m14
summary: Decide when NoSQL fits, pick a Cosmos DB partition key, and model for your queries.
---

## Intro

Hello, I am Anjali, and I build the backend of our food delivery app. We use Cosmos DB in some places and a relational database in others. I want to hear how you decide, and what you learned when a decision was wrong.

## Q1 · A new project starts, and somebody says "let us use NoSQL, it scales". What do you ask before you agree?

seconds: 120

### Points

- Asks for the queries and the size, not the fashion
- Relational is a good default for most business systems
- NoSQL fits known queries, by key, at big scale
- NoSQL is a family: document, key-value, column, graph
- You lose easy joins and new questions get harder
- A system can use both, each for its part

### Good answer

I ask four things. How much data do we have? How many reads and writes per second? Which exact queries do we need? And which data must change together? One relational database can carry a lot, more than most projects need. For a normal business system, my default is relational. I get joins, transactions, constraints, and I can ask new questions next year. NoSQL is a good choice when I know my queries, most of them go by a key, and the size or the write load is very big. It also helps when each item has a different form, such as a product catalogue. And NoSQL is not one thing. There are document, key-value, wide-column and graph databases. A shopping cart is good in a key-value store, but a graph is better for "friends of friends". In your app, I would keep payments relational, and maybe put the live order status into Cosmos DB. The price is one more system to run, so I need a real reason.

### Many people say
"NoSQL is faster and scales better than SQL, so I agree." Some NoSQL databases do scale very well, but only for queries that fit the key. The candidate accepts the reason of the colleague without asking how big the project is. Many projects never reach a size where this matters.

### Follow-up

Can Cosmos DB do transactions?

### Follow-up answer

Yes, but with a border. A transactional batch or a stored procedure works on items in one container with the same partition key value. Across different partition key values, I don't get one transaction. So if two things must change together, I try to give them the same partition key.

## Q2 · In our food delivery app, we store orders in Cosmos DB. Which partition key do you choose, and why?

seconds: 150

### Points

- Starts with the most common reads and writes
- Wants many different values, and an even load
- Order date is bad: all today's writes go together
- City or status is bad: few values, big ones
- Customer id fits "show my orders" from one partition
- Restaurant view gets its own copy, from the change feed

### Good answer

I look at the queries first. Common ones are "show my orders" and "show this order" for a customer. So I choose customer id. There are very many customers, so the data and the load spread well. All orders of one customer are in one logical partition, and this list is a cheap read from one place. I say no to the order date, because all writes of today go to the same partition. I say no to the city or the status too. There are only a few values, and one big city would get most of the load. Also, one logical partition has a size limit, twenty gigabytes when I last checked, and a big city could reach it. Now the restaurants also want "my open orders". With customer id as the key, this query must ask all partitions. So I use the change feed to write a second container, with restaurant id as the key. The restaurant screen is maybe a second late.

### Many people say
"I take the order id, because it is unique and spreads perfectly." The spreading is really perfect, and reading one order is cheap. But "show my orders" is on the first screen of the app. With this key, that list must ask every partition. A good key serves the load and the queries.

### Follow-up

After one year you see that the key was wrong. Can you change it?

### Follow-up answer

Not on the items in place. I need a new container with the new key and copy the data into it. I copy the old data first, follow new changes with the change feed, compare, and then switch the application. It is a real migration, so it is worth testing the key with real numbers early.

## Q3 · When do you put data inside one document, and when do you split it? Use an order, its items and the restaurant's reviews.

seconds: 120

### Points

- Puts together what is read and changed together
- Order items go inside: few, and always read together
- Reviews are separate, because the list grows without end
- Every change writes the whole document, big ones cost more
- Copies restaurant name and price into the order
- Decides which copies are updated, and which stay

### Good answer

My rule is simple. Data that we read and change together goes together, if it stays small. An order has maybe five items. We always show them with the order, and they never live alone. So they go inside the order document. The reviews of a restaurant are different. There can be fifty thousand. If I put them inside the restaurant, the document grows without end. It will reach the size limit, and before that, every change gets more expensive, because the cost depends on the document size. So each review is its own document, with the restaurant id as partition key, and I read them page by page. In the restaurant, I keep only the average and the number. I also copy the restaurant name and the price into the order. This is not a mistake. The order must show the price of that day, also when the menu changes. But some copies must be updated later, so I write down which ones.

### Many people say
"In NoSQL we put everything into one document, because there are no joins." For the order and its items, this is right. For reviews it hurts in one more way: many customers write at the same time, and all of them change the same document. Then a save can fail with a conflict, or one review overwrites another.

### Follow-up

The customer places an order, and the next page says "no orders". Which consistency level do you think of?

### Follow-up answer

Session consistency. It is the default in Cosmos DB, and it promises that a client reads its own writes. But this works only inside one session. If a second server reads for the same user, I must pass the session token to it. I would check that before I choose a stronger and more expensive level.

## Q4 · It is a festival evening. We get many "too many requests" errors, status 429, but the total use of our Cosmos DB is only thirty percent. What do you do?

seconds: 150

### Points

- Suspects one hot partition, not the total capacity
- Explains that throughput is divided between physical partitions
- Looks at the use per partition and finds the key
- Tonight: retry with waiting, more throughput, cache hot items
- Knows that more throughput helps only partly
- Later: a better key, or spread one big value

### Good answer

Thirty percent in total, but errors: that sounds like a hot partition. The throughput is divided between the physical partitions. If one partition gets most of the calls, it is full, while the others sleep. So I open the metrics and look at the use per partition, not at the average. Then I find the key value behind it. Maybe one very popular restaurant has half of all orders tonight. For this evening, I check that the client waits and tries again. The SDK does this normally. I can raise the throughput, but it is shared between all partitions, so most of it goes to the quiet ones. There is also a maximum for each physical partition. A cache for the menu of this restaurant probably helps more, if the reads are the problem. After the festival I repair the real cause. I can add a number to the key, so one big restaurant is spread over ten partitions.

### Many people say
"The errors say too many requests, so I increase the throughput." The message really sounds like that. But the second number in the question, thirty percent, doesn't fit. If capacity was the problem, the total would be near the limit. Two numbers that don't fit together are the best clue here.

### Follow-up

How do you find such a problem before the next festival?

### Follow-up answer

I do a load test with a real shape. Many tests send equal traffic to all keys, and then everything looks fine. I send half of the traffic to one restaurant, because real life is like that. And I create an alert on the use of the hottest partition, not on the average.

## Q5 · A colleague says: "NoSQL has no schema, so we never need a migration again." What is your answer?

seconds: 120

### Points

- The schema still exists, it is now in the code
- Old documents keep their old form for years
- Every reader must understand all old forms
- Adds a version number to each document
- Changes old documents when read, or with background job
- New queries may still need a new key or copy

### Good answer

I would say that the schema has only moved. The database doesn't check it any more, so our code must do it. Imagine that last year the phone was one text, and today it is a list. The old documents still have the text. The mobile backend knows both, but the reporting job doesn't, and it fails at night. I put a schema version into each document. When the code reads an old version, it changes it to the new form in memory. When it saves, it writes the new form. For documents that nobody opens, a background job changes them in small groups. After that, I remove the old code, because if we never do, after three years we have seven forms. I also check documents before saving, with clear rules in the code. And there is a bigger migration. If the business wants a new query, the partition key can be wrong for it. Then I need a new container or a second copy.

### Many people say
"Yes, that is the big advantage, we just add a new field." Adding a field is really easy. The trouble comes when a field is renamed, split or gets a new meaning. Then no error appears in the database. A report simply shows wrong numbers, and somebody notices it weeks later.

### Follow-up

Is it then better to always use a relational database, where the schema is checked?

### Follow-up answer

Not always. A flexible form is useful when items are really different, like a phone and a shirt in one catalogue. I just don't choose NoSQL to avoid thinking about the form. Relational databases also have JSON columns, so sometimes I get fixed columns for the important parts and free form for the rest.

## Tips

- Ask for the queries before you name a database or a key.
- When you give a limit or number, add "I would check the current documentation".
- For each copy of data, say who updates it and how late it can be.
