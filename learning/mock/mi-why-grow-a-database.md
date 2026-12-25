---
title: The database is too slow. What next?
topic: Data
level: Architect
minutes: 25
interviewer: Nisha
role: Database engineer
read: why-sql, why-architecture
summary: Index, replica, partition or shard. Each one repairs a different problem, and three of them can make yours worse.
---

## Intro

Hi, I am Nisha, a database engineer. When a database is slow, people come to me with a solution, and I ask them for the problem. We will do the same today. Please tell me what each step repairs, and what it doesn't.

## Q1 · A page in our payroll system needs eleven seconds. The vendor recommends a read replica, a second copy of the database. Before you agree, you may ask me for one number. Which one, and why?

seconds: 90

### Points

- Asks how many rows or pages the query reads
- Compares it with the number of rows shown
- A big gap means that an index is missing
- The copy would be just as slow for this query
- A replica helps with many good queries, not one bad one

### Good answer

I ask: how much does this query read, to show how little?

Say the page shows thirty salaries, and the database reads two million rows for them. Then I know enough. It looks through the whole table, because no index leads to the right place. With an index on the employee and the month, it reads maybe forty rows. The page then needs some milliseconds.

The replica is a full copy, with the same table and the same missing index. The query needs eleven seconds there too. We only suffer in two places, and we pay twice.

A replica repairs another problem: many good queries at the same time, more than one server can answer.

So I'd look at the plan of this query first. One index costs an hour of work and makes writes a little slower. That is a small price, and I can take it back.

If the query already reads only what it shows, I am wrong. Then I look for something that blocks it.

### Many people say

"I ask for the CPU." It isn't a bad question, but the number can be high for ten reasons. Rows read against rows shown leads directly to a decision. In an interview, the best number is the one that rules something out.

### Follow-up

You are lucky, the query reads exactly thirty rows. But the same page is opened nine hundred times a second, and now the CPU is full. What do you recommend?

### Follow-up answer

Now the query is good, and there are simply many of them. The first step is a cache for some seconds, if the page can be a little old. For salaries, each person has their own page, so a cache helps less. Then the replica gets its chance. The vendor's idea was not bad, it was only too early.

## Q2 · A table has four hundred million measurements. The search for one machine is slow. A colleague wants to cut the table into one partition for each month, "then it only looks into a small part". Will the search be faster?

seconds: 120

### Points

- Only if the search always contains the month
- Without the month, it must look into every partition
- An index on machine and time repairs the search
- Partitions make it easy to delete old months
- Partitions stay on one server, so they add no power

### Good answer

Probably not, and it can even get slower.

The search is "all values of machine 88". It has no month in it. So the database must open every partition and look for the machine there. With thirty-six months, it looks in thirty-six places, not in one.

What it needs is an index with the machine first and the time second. Then all values of machine 88 stand next to each other. It hardly matters if the table has four million rows or four hundred million.

Partitions also bring no extra power, because they all stay on the same server. But they are good for cleaning up. If we must delete the oldest month, we remove one partition in seconds. Without them, we delete eleven million rows, and that fills the log and blocks others.

So I ask the colleague, "Do we have a problem with searching or with deleting?" For the first, I build an index. For the second, partitions. We can have both, but then the query should contain the month.

### Many people say

"Smaller parts are always faster." It sounds like common sense. But looking into thirty-six small drawers takes longer than one look into a good list. The size of the part matters only if you know which part you need.

### Follow-up

Now the search is fast. But a new rule says: values older than two years must be gone on the first of each month. The delete job runs all night. What do you do?

### Follow-up answer

This is the moment for my colleague's idea. With one partition for each month, the old month is removed in seconds. The change itself is work, because four hundred million rows must move into the new form. I'd build it next to the old table and switch on a quiet evening. And I check that the index on machine and time fits to it.

## Q3 · A railway company saves each ticket scan and each door movement in its main database. The server is at ninety percent. They added three read replicas, and nothing got better. The replicas are quite busy too. Why, and what would you do?

seconds: 120

### Points

- The load is writing, and every copy must repeat each write
- Replicas only take away reads
- Collects scans and writes them in batches
- Moves door movements out of the main database
- Sharding or Cosmos DB only if writes still don't fit

### Good answer

They have too much writing, and they bought help for reading.

Each scan is a write. It goes to the main server, and then every replica must repeat it. So three more servers do the same work again. That is why they are busy, although nobody asks them anything.

I'd go in steps, from cheap to expensive. First, write smarter. One transaction for each scan is a lot of work around a tiny row. If we collect some hundred and write them together, the server needs much less.

Second, does everything belong here? A ticket scan has a meaning for money. A door movement is only interesting for the technicians. I'd send the doors through a stream into another store. Maybe half of the load is gone then.

Third, if ticket scans alone are too many for a big server, I split them over several databases, or use a store that splits by itself, such as Cosmos DB. This is the last step, because reports and joins get hard.

### Many people say

"Then we need more replicas, or bigger ones." The number of copies isn't the point. With writes, each new copy only means one more server that must do everything again. Reading can be shared. Writing the same data can't.

### Follow-up

You measure it before you build. Surprise: eighty percent of the load is passengers who look at the timetable. Does your plan change?

### Follow-up answer

Completely. Now it is a reading problem, and the three replicas could help. I guess the application still sends all timetable questions to the main server, because nobody changed the connection. I also look at what keeps the replicas busy. But a timetable is the same for everybody, so a cache or a content network is even better. This is why I measure before I plan.

## Q4 · Our customers are split over four databases by country. The one for Germany is full, the other three are nearly asleep. The team wants to add a fifth database and spread everybody by a calculation: customer number modulo five. What do you say?

seconds: 150

### Points

- Country was a bad key, few values and uneven sizes
- Modulo five means that nearly all customers must move
- With the next database, the same move comes again
- Uses many small groups and a table that says where each lives
- Checks laws before customers leave their country

### Good answer

The team sees the right problem. Country is a bad key. There are only four values, and one is much bigger. So one server works and three wait.

But the simple calculation has a trap. With modulo five, almost every customer gets a new place, about four of five. That is a huge move while people are working. And when we need a sixth database, we do it all again.

I would take one step in between. We divide the customers into many small groups, say a thousand, by a calculation that never changes. Then a small table says: group 17 lives in database two. To help the German server, we move some groups, one after the other. A new database takes some groups from everybody, and the rest stays.

This table must always be up, so each application keeps a copy in memory.

Before I start, I ask our legal colleagues. Maybe somebody chose the country for a reason, and the data may not leave Germany.

### Many people say

"Hash is always the best, it spreads evenly." It spreads well, that is true. But the question isn't only how it looks on the first day. It is what happens on the day when one more server comes. With a simple modulo, that day means moving nearly everything again.

### Follow-up

The customers aren't people any more, they are companies. Each one demands by contract that its data is in a database of its own. Does your design with groups still fit?

### Follow-up answer

No, now the contract has made the design. Each company gets its own database. In Azure SQL, many of them can share power in an elastic pool, so small customers don't cost much. Daily work never needs two companies at once, so the hard part of splitting nearly disappears. The new work is changing the tables in hundreds of databases, and this must run by itself.

## Q5 · We were proud. Every report got its own perfect index, and all fourteen reports are fast. But now, saving an order takes longer every week. The team asks for a bigger server. Do you give it to them?

seconds: 120

### Points

- Each saved order must also be written into every index
- Fourteen indexes make fifteen places for one new row
- Removes indexes that nobody has used for a long time
- Moves reports to a copy or a summary table
- A bigger server hides the reason for some months

### Good answer

No, not yet. They got what they ordered.

An index is a sorted copy of some columns. When we save one order, the database writes the table and all fourteen indexes. So one order is fifteen pieces of work. Reading got faster, and the bill comes when we write.

A bigger server helps for some months. Then report number fifteen arrives.

First I look at which indexes are really used. The database counts this, but the count begins again after a restart. I watch it for a whole month, because some reports run only at the end. In my experience, some are never touched, and others can be joined: one index can serve three reports.

Then I ask why the reports live next to the orders. If they add up many rows, an index for each one is the wrong tool. A columnstore index on a copy, or one summary table for each day, can serve many reports at once.

My rule: the order table belongs to the customers. Reports are guests there.

### Many people say

"Indexes make a database fast, so more is better." For reading, yes. This is why the problem hides so well. Each single index was a good decision. Only the sum of fourteen good decisions is bad.

### Follow-up

The head of reporting tells you, "Numbers from last night are fine for all fourteen reports." What do you do with this sentence?

### Follow-up answer

Then all reports move to a separate copy that we fill every night. There they can have many indexes, and no customer waits for them. In the order table, I keep the three or four that the application needs. We pay for a second database, but a small one, and it doesn't have to be awake all day.

## Tips

- Say "reading" or "writing" in your first sentence. It rules out half of the solutions.
- For each step, name the problem that it does not repair.
- Ask what happens on the day when one more server comes.
