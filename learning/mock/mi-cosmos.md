---
title: Cosmos DB and the bill behind each request
topic: Data
level: Senior
minutes: 25
interviewer: Nisha
role: Data engineer
read: db-cosmos-partitioning, db-cosmos-modeling
summary: Cheap and expensive reads, one very big tenant, costly writes, and errors that begin after you lower the throughput.
---

## Intro

Hi, I am Nisha, and I work with data in several teams that use Cosmos DB. I like this database, but it shows every design mistake directly on the bill. So today we talk about costs, keys and a few strange days. Please think aloud, I am more interested in the way than in the last detail.

## Q1 · Two developers load the same small customer document. One pays about one request unit, the other pays forty. Both get the correct result. What did they do differently?

seconds: 90

### Points

- Request units measure the work of an operation, not the result
- The cheap one is a point read: id and partition key
- The other one ran a query, without the partition key
- Such a query asks every physical partition
- A query by id is still a query
- Replaces lookups by id with point reads in the code

### Good answer

I think the first one made a point read, and the second one made a query.

For a point read, I give Cosmos DB two things: the id and the partition key. It then knows exactly where the document is and takes it. For a document of one kilobyte, this costs about one request unit.

The second developer probably wrote a query: select everything where the id is this one. It looks the same, but it goes through the query engine. And if the partition key is missing, the query must ask every physical partition. Most of them answer "nothing here", and we pay for each of these answers.

A request unit measures the work, not the size of the result. So the same document can cost one or forty.

In code reviews I look for queries that return one document by its id, and I replace them with point reads. When I really need a query, I give it the partition key if I can.

### Many people say

"The second one has no index, so we must add one." In Cosmos DB, all fields have an index by default, and the id too. The cost comes from asking all partitions and from using a query for a simple lookup.

### Follow-up

The screen has only the customer's email address, and the partition key is the customer id. What do you do?

### Follow-up answer

I keep a small second document for each customer. Its key is the email, and it contains only the customer id. So I do two point reads, and that is much cheaper than asking all partitions. The price is that I must update this small document when the email changes, and it can be late for a moment.

## Q2 · Our school software uses the school id as partition key. Thousands of schools are small. Now a chain with two million pupils signs up. What worries you, and what do you change?

seconds: 150

### Points

- One key value has a limit for storage and for throughput
- Small schools are fine, the big chain can hit both limits
- Hierarchical key: school id first, then pupil id
- Queries for one school still go only to its partitions
- The key can't be changed in place, so it needs a copy
- Decides before the big customer goes live

### Good answer

I am worried about one single value. All data with the same partition key value lives together in one logical partition. This has a maximum size, and it can only get a limited throughput. A small school never comes near that. Two million pupils with marks and messages will.

The school id is not a bad key. Most screens ask for one school, so I want to keep that. I would use a hierarchical key: first the school id, then the pupil id. Now the limit counts for school plus pupil, and the big chain can spread out. A query with only the school id still goes only to the partitions of this school, not to all.

But I can't change the key of the existing container just like that. I need a new container, copy the data, follow the changes, compare, and switch. So I want to do it before the chain goes live.

The order of the levels is also fixed, so I test our common queries first.

### Many people say

"I would use a random id as the partition key, then everything is spread perfectly." The writes are spread, yes. But now "show me class 7B" must ask every partition. The answer solves one problem for one customer and makes all the others pay.

### Follow-up

The chain also wants its data completely separate from the other schools. Does the hierarchical key do this?

### Follow-up answer

No. The key only decides where the data lives. It is still one container, with the same access and shared throughput. For real separation I would give this customer its own container or its own account. I can do that for one big customer. For thousands of small schools, it would be too much to run.

## Q3 · Sensors on a farm send one document every few seconds. We never search in these documents, we read them only by id. But writing them is most of our bill. Where do you look first?

seconds: 120

### Points

- Looks first at the indexing policy
- By default, every field of every document is indexed
- Each write pays for all these index entries
- Excludes the fields that no query uses
- Groups several readings into one document, if a delay is fine
- Lets old readings expire automatically

### Good answer

I look at the indexing policy. Cosmos DB indexes every field by default. This is comfortable at the start, because each query finds an index. But for each write we pay for the document and for all index entries. A sensor document with sixty values gets a lot of index work, and here nobody uses it.

They read only by id and partition key, and this doesn't need these indexes. So I exclude all fields, and later I add only the ones that a query really needs. Then I measure the cost of one write, before and after. The number is in each response, so I don't have to guess.

The second idea is fewer, bigger writes. If the farm accepts one minute of delay, the gateway can put twenty readings into one document. That is one write and not twenty. I keep these documents small, because a large one costs more to read.

And I give each document an end of life, so that old readings disappear by themselves.

### Many people say

"I would reduce the throughput, then the bill is lower." The work stays the same. With less throughput, the sensors get "too many requests" errors and send again. First make each write cheaper, then lower the throughput.

### Follow-up

A new report needs "all readings above forty degrees". The fields have no index now. What happens, and what do you do?

### Follow-up answer

The query still works, but it reads all documents, and that is expensive. If the report runs often, I add an index only for the temperature, and Cosmos DB builds it in the background. If it is one report a month over all data, I would send the readings to an analytics store and ask the question there.

## Q4 · For a film premiere we raised the throughput ten times, and on Sunday we set it back. Since then, normal traffic gives us error 429. It worked fine before the premiere. What has changed?

seconds: 150

### Points

- For the high throughput, Cosmos DB created more physical partitions
- After going back, these partitions don't disappear by themselves
- The throughput is divided between all of them
- So each partition has a smaller share than before
- A busy key now reaches its limit much earlier
- Proves it with the use of each partition

### Good answer

Traffic and total throughput are the same, so I think that the inside has changed: the number of physical partitions.

One physical partition can give only a limited throughput. When we asked for ten times more, Cosmos DB split the partitions, and now there are more of them. When we went back on Sunday, they stayed.

The throughput is divided between all physical partitions. Say we had 20,000 units on four partitions, so 5,000 each. For 200,000 units we got twenty partitions. Back at 20,000, each one has only 1,000. A popular film that needs 1,500 units was fine before. Now it is too much for its partition.

I check this in the metrics: the number of partitions, and the use of each one. For today I raise the throughput enough for the busiest partition.

Then I look for a lasting way. Cosmos DB has a function to merge partitions. It has many conditions, so I check in the current docs if our account can use it. If not, I copy the data into a new container.

### Many people say

"The premiere brought new users, so we need more throughput now." The question says the traffic is normal, so this is a guess. More throughput hides it, but we pay every day for shares that go to quiet partitions.

### Follow-up

The next premiere is in two months. What do you do differently?

### Follow-up answer

I calculate how much we really need and don't take ten times "to be safe". I also make the big moment cheaper: the film page comes from a cache, and only the sale goes to the database. And I test the way up and down in a copy, so we know how many partitions we have afterwards.

## Q5 · Two servers read the same wallet document, both change it, and one change is lost. The team now wants strong consistency for the whole account. Does this solve it?

seconds: 150

### Points

- No, both servers read the newest value and still overwrite each other
- Consistency levels are about how fresh a read is
- The lost change needs a check at write time
- Uses the ETag: write only if nobody changed the document
- On a conflict: read again, calculate again, write again
- Strong consistency costs more for reads and slower writes between regions

### Good answer

No, it doesn't. Let us play it. The wallet has 100. Server A reads 100, server B reads 100. Both values are perfectly fresh. A adds 50 and writes 150. B takes away 30 and writes 70. The 50 are gone. Strong consistency only promises that a read gives the newest value. It doesn't stop the second write.

What we need is a check when we write. Each document in Cosmos DB has an ETag, a kind of version mark that changes with each write. B sends its write with the condition: only if the ETag is still the one I have read. Now the write of B fails. B reads again, sees 150, and writes 120.

So this is a small change in the code, not in the account. And strong consistency has a price. Reads cost about double, and with a second region, each write must wait for the far region.

For money, I would also store each movement as its own document, not only a balance.

### Many people say

"Yes, with strong consistency everybody sees the same value, so nothing gets lost." It sounds logical, because the word "strong" sounds like a lock. But nothing is locked. Between reading and writing, another server can always be faster.

### Follow-up

Many servers now change the same wallet, and the ETag check fails very often. What then?

### Follow-up answer

Then "read, change, try again" is the wrong form for this document. I would only add movements, because two new documents never conflict. The balance comes from the movements, updated by one process that reads the change feed. For a simple counter, Cosmos DB can also add a number on the server, without reading first.

## Tips

- Know what one read and one write in your system cost. Every response from Cosmos DB tells you.
- Explain the difference between the total throughput and the share of one partition.
- When you hear "strong consistency", ask which exact mistake it should prevent.
