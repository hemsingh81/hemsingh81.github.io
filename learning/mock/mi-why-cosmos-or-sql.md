---
title: Cosmos DB or Azure SQL?
topic: Data
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: why-cosmos, why-sql
summary: Flexible fields are no reason, and growth alone isn't one either. Which facts really choose the database, and what a second region costs.
---

## Intro

Hello, I am Meera, the CTO here. A wrong database costs me two years, so I ask hard questions about it. Don't tell me what a product can do. Tell me what our data needs, and which fact made you choose.

## Q1 · A museum chain wants an app for its exhibits. The team has chosen Cosmos DB, "because every exhibit has different fields". A vase has a material, a film has a length. Is that a good reason?

seconds: 90

### Points

- Different fields alone don't decide, SQL can store JSON too
- Asks for the most common questions to the data
- Asks how much data and how many visitors there are
- Chooses Azure SQL or PostgreSQL for a small, searchable collection
- Names the facts that would make Cosmos DB right

### Good answer

No, not alone. Azure SQL and PostgreSQL can also keep a JSON document in a column, and they can search in it. So flexible fields are possible in both worlds.

I ask the team for the five most common questions. I expect "show one exhibit", but also "all paintings from this century in Pune" or "what is new this month". People will want to combine things freely. That is what SQL is good at.

Then I ask about size. A museum chain has maybe a hundred thousand exhibits and some hundred visitors at the same time. For one small SQL database, this is an easy day.

So I choose Azure SQL, with normal columns for name, place and year. The special fields go into a JSON column.

What do I lose? If the app gets very big, one server takes all the writes. But exhibits are written rarely and read often. A cache can help there for a long time.

### Many people say

"Yes, no fixed schema, so NoSQL." This was a strong argument fifteen years ago. Today it isn't one. And the fields don't disappear: the code must know them, or the page shows an empty line.

### Follow-up

The app becomes a big success. Visitors on three continents always open an exhibit by its number, and on free Sundays the traffic is fifty times higher. Do you change your mind?

### Follow-up answer

For this one question, yes. Reading by a known key, near the user, with wild peaks: this is where Cosmos DB is strong. I'd copy the finished exhibit pages into it, with the exhibit number as the key. The staff still work in SQL, where they can search and correct. But first I'd test if a content network with a cache is already enough.

## Q2 · A taxi company has rides, drivers and invoices. At the busiest time, forty rides a second come in. Every week the management has a new question about the data. The developers want Cosmos DB, "because we grow fast". What do you choose?

seconds: 120

### Points

- Chooses SQL, because the questions change every week
- Forty rides a second are little for Azure SQL
- A ride, a driver and an invoice change together
- Growth needs a number and a date, not a feeling
- Cosmos DB needs the questions before the design

### Good answer

I choose Azure SQL, and the word "new question" has decided it.

With Cosmos DB, I design the data for the questions that I know. A new question may need another copy of the data with another key. If the management has a new idea each week, we build copies each week. SQL answers with a join, on the same afternoon.

Then the size. For a SQL database, forty rides a second are little. Even ten times more is possible on a bigger server.

And the rules: at the end of a ride, we change the ride, the driver's account and the invoice together. SQL does this in one transaction. In Cosmos DB, a transaction works only inside one partition key.

"We grow fast" is a wish until there is a number. I ask: how many rides in two years? If the answer is four hundred a second, I stay calm.

The price of SQL is that one server takes all writes. I'd look at this limit once a year.

### Many people say

"NoSQL scales, SQL doesn't." SQL scales very far, only in another way: a bigger server, copies for reading, less waste in the queries. Most companies never reach the end of this road. The changing questions come in the first month.

### Follow-up

Each taxi now sends its technical state all the time. That makes one hundred thousand small messages a second, always read by car. Do they go into the same database?

### Follow-up answer

No. These writes would push the rides aside. Here everything is different: simple writes, one clear key, no joins. If we must open the last hours of one car quickly, Cosmos DB with the car number as key fits, and old data deletes itself. If nobody opens it directly, a stream into cheap files is even better. The rides stay in SQL.

## Q3 · In our loyalty program, a customer can give points to a friend. The data is in Cosmos DB, with the customer number as partition key. The code changes first one customer, then the other. What can go wrong, and where should these points live?

seconds: 120

### Points

- A crash between the two changes loses points
- A transaction in Cosmos DB covers only one partition key
- Points are like money and need an exact history
- Chooses a SQL database for the points
- Or stores the transfer first and finishes it in safe steps

### Good answer

The program can stop between the two changes. Then the first customer has lost a hundred points, and the friend has nothing.

Cosmos DB has transactions, but only for items with the same partition key. Two customers have two keys. So a normal transaction can't put these two changes into one. Transactions over several keys are only a preview today, and I don't put points on a preview.

Points are nearly money. So I'd put the points into Azure SQL. One transaction writes two lines: minus a hundred for one, plus a hundred for the other. Both or none. The sum over all customers must not change, and I can check that every night.

If the team must stay in Cosmos DB, there is a way. First we save the transfer as one document: "open". A program does the two steps, each one safe to repeat, and then writes "done". It works, but for some seconds the points are on the road. And we must build and test all of it.

### Many people say

"We set the consistency to strong, then it is safe." Strong means that everybody reads the newest value. It doesn't connect two writes. After a crash in the middle, everybody would read the wrong number, very fresh.

### Follow-up

The business simplifies the rule. Points can only be moved inside a family, and a family has at most six members. Does this help your design?

### Follow-up answer

Yes, a lot. Now the family number can be the partition key. All members and their points have the same key, so one transaction covers the transfer. The families are small, so no partition gets too big. Then Cosmos DB is fine, if the rest of the program is there already. A small change in the business rule can save a lot of technology.

## Q4 · Every morning at eight, sales starts a big report on our Cosmos DB. For ten minutes, customers get errors with the number 429. The team wants to double the throughput. What do you decide?

seconds: 120

### Points

- Report and customers use the same paid capacity
- Doubling a fixed throughput pays all day for ten minutes
- Moves the report away from the live data
- Uses a copy for analysis, for example in Microsoft Fabric
- Asks how fresh the numbers for sales must be

### Good answer

I don't double it. With a fixed throughput, we'd pay all day for ten hungry minutes. With autoscale, we'd pay more only in this hour. That is fairer, but the report still fights with the customers. And next month, there will be a second report.

The number 429 means that the paid capacity is used up. The report reads very many documents, across all partitions, and takes the capacity away from customers.

For today, we move the report to seven in the morning, or it reads in small portions with breaks.

Then I ask sales, "How fresh must your numbers be?" Usually it is "until last night". So the report doesn't need the live data at all. We mirror the data into a system for analysis, for example Microsoft Fabric, and the report runs there. It can take as long as it wants, and no customer feels it.

What do we pay? A copy of the data, a second place with access rights, and numbers that are a little old. For a morning report, that is fine.

### Many people say

"The report is written badly, we optimise the query." Try it, sometimes it helps. But a report that adds up a whole month must read a whole month. Cosmos DB is made for many small questions, and this is a big one.

### Follow-up

You talk to sales, and it turns out that they need only one number from this big report: the orders of each hour. Do you still build the copy for analysis?

### Follow-up answer

No, that would be too much. I use the change feed, the list of changes that Cosmos DB gives us. A small function reads it and adds each new order to one little document for this hour. Sales opens this document, and it costs almost nothing. The function must notice an order that comes twice, or the number is too high.

## Q5 · For more safety, a colleague adds a second region to our Cosmos DB. "The data is only copied, so we pay a bit more for storage." Then the bill is nearly twice as high. Explain it to me. Would you keep the second region?

seconds: 120

### Points

- The paid throughput exists in each region, not only the data
- Storage is usually the smaller part of the bill
- Asks how long the business can be down
- Zones in one region protect against most failures
- Keeps the region only if the business needs it

### Good answer

The colleague thought of a copy like a backup. But a region in Cosmos DB is a full second home. The throughput that we ordered exists there too, ready all the time. So with ten thousand units a second in two regions, we pay for twenty thousand. The storage is only the small part.

Would I keep it? That isn't a technical question. I ask the business: what does one hour without this system cost, and how much data may be lost?

If customers can't buy without it, the second region is right, and then it costs what it costs. We can also use it for reading, near other users.

If it is an internal system that may be down for half a day, I'd take it out. First I'd check that the first region uses several zones. That protects against the failure of one data centre, and it is far cheaper.

Before the month ends, I also look at the maximum throughput. Many teams still pay for the peak of last year.

### Many people say

"Safety costs money, so we keep it." This is a decision without a question. Maybe it is right. But with the same money, the shop could perhaps get zones, a tested restore and a better query. Safety needs a goal, for example "back in thirty minutes".

### Follow-up

The business answers: "Half a day down is fine, but never lose more than some minutes of data." What do you build now?

### Follow-up answer

Then I don't need a running second region. I take zones in the first one and continuous backup, which can restore to a point in the past. For the loss of a whole region, I check what the current backup option allows, because it can depend on the type. And I practise the restore once, with a clock. Half a day is a promise too.

## Tips

- Ask for the five most common questions to the data before you name a database.
- "It scales" needs a number: how much today, how much in two years?
- Say what a transaction covers in your choice. It is often the fact that decides.
