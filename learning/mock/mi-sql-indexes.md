---
title: Slow queries, indexes and plans
topic: Data
level: Senior
minutes: 25
interviewer: Rahul
role: Database engineer
read: db-indexing, db-execution-plans, db-storage-internals, sa-m12
summary: Find why a query is slow, read its plan, and build the right index.
---

## Intro

Hello, I am Rahul, and I look after our databases. Most of my days start with "the database is slow", so I want to see how you search for the reason. You can use SQL Server or PostgreSQL in your answers, just tell me which one.

## Q1 · How does an index make a query faster, and what do we pay for it?

seconds: 90

### Points

- Without an index, the database reads the whole table
- An index is a sorted copy, usually a B-tree
- The search goes down a few levels to the row
- Every insert, update and delete must also change indexes
- Uses disk and memory, so unused indexes should go

### Good answer

Without an index, the database must read the whole table to find my rows. With an index, it has a sorted structure, usually a B-tree. It starts at the top, goes down three or four levels, and arrives at the right place. So to find one customer in fifty million, it reads only a few pages and not the whole table. It also helps with sorting and with ranges, such as "orders from last week", because the values are already in order. But it is not free. Each index holds a copy of its columns. When I insert a row, the database writes into the table and into every index. A table with fifteen indexes can have slow writes. The indexes also need disk, and they take space in memory that data could use. So I don't add an index for each query. I look at the important queries, build a few good indexes, and remove the ones that are never used.

### Many people say
"An index is like the index of a book, it makes the select faster." The picture is good, but it answers only half of the question. The price is missing. Somebody who knows only the good side will add an index for each slow query, and one day the nightly import becomes slow.

### Follow-up

What is a covering index?

### Follow-up answer

It is an index that has all columns that the query needs. Then the database can answer from the index alone and doesn't have to visit the table for each row. In SQL Server and PostgreSQL, I can add extra columns with INCLUDE. It is fast to read, but it makes the index bigger.

## Q2 · I give you the execution plan of a slow query. What do you look at first?

seconds: 120

### Points

- Uses the actual plan, with real row numbers
- Compares estimated rows with actual rows
- Finds the step with the most reads or time
- Looks for scans of big tables and many repeated lookups
- Checks sorts and hashes that go to disk
- Changes one thing, then measures again

### Good answer

I ask for the actual plan, not only the estimated one, because I need the real numbers. Then I compare two numbers in each step: how many rows the database expected, and how many it got. If it expected ten and got two million, the optimizer chose the plan with wrong information. That is often the true reason, and I look at the statistics and the conditions. Next I look for the expensive step. I go by the real reads and the real time, not only by the cost percent. Then I look for known signs. A scan of a big table when I need only a few rows. A lookup that runs one hundred thousand times. A sort or a hash that didn't fit in memory and went to disk. A scan alone is not bad. If I need most of the table, it is the best way. Then I change one thing, for example one index, and I run it again and compare the reads.

### Many people say
"I look for a table scan and add an index there." Often this really helps, so it became a habit. But the scan may take only a small part of the time, and a big sort takes the rest. SQL Server also suggests missing indexes, but a suggestion can be almost the same as an index that already exists.

### Follow-up

The plan shows a nested loop join with two million rows on the outer side. Is that a problem?

### Follow-up answer

Probably yes. A nested loop does the inner work once for each outer row, so two million times. It is excellent for a few rows. For this many, a hash join or a merge join is usually better. I would check if the optimizer expected only a few rows, and repair that estimate.

## Q3 · A query finds the open orders of one customer from the last thirty days, newest first. Which index do you build, and in which column order?

seconds: 120

### Points

- Columns with equals first: customer id and status
- The date comes last, because it is a range
- Explains it: after a range, later columns help less
- The date order also avoids an extra sort
- Adds shown columns with INCLUDE only if useful
- Checks if an existing index can be changed instead

### Good answer

I build one index on customer id, then status, then order date. The order matters. For customer and status, the query asks for one exact value, so they come first. The date is a range, from thirty days ago until now, so it comes last. Think of a phone book, sorted by surname and then first name. If I know the exact surname, I can go directly to a range of first names. With my index, the database jumps to this customer and the open orders, and reads the dates in order. It can read them backwards, so newest first needs no extra sort. If I put the date first, it must read all customers of thirty days and throw most away. If the query shows two or three more columns, like the total, I can include them. But I keep it small. And before I create it, I check if there is already an index on customer id alone. The new one can probably replace it.

### Many people say
"I create three indexes, one for each column." The database can sometimes combine them, so it isn't useless. But it then reads all orders of the customer, and a very long list of open orders, only to compare them. The result still needs a sort. Three indexes also cost more on every insert.

### Follow-up

Only one percent of all orders are open. Does this give you another idea?

### Follow-up answer

Yes, a filtered index in SQL Server, or a partial index in PostgreSQL. It contains only the open orders. So it is about one hundred times smaller, and closed orders cost almost nothing. The query must have the same condition, and in SQL Server a parameter for the status can stop its use.

## Q4 · Yesterday a report needed two seconds. Today it needs four minutes, and nobody changed the code. How do you search?

seconds: 150

### Points

- Checks first if it is waiting or working
- Looks for blocking by another transaction
- Compares today's plan with yesterday's plan
- Knows reasons: old statistics, more data, other parameter values
- Repairs quickly, for example with the old good plan
- Then removes the real cause and adds an alert

### Good answer

First I ask: is the query working or waiting? I look at the running session and its wait type. If it waits for a lock, the report is not the problem. Somebody has a long open transaction, and I find that person or job. If it is working hard, I compare the plans. In SQL Server, Query Store keeps the old plans, so I can see if the plan changed last night. A usual reason is old statistics after a large data load. Another one is parameter sniffing. This means that the plan was built for a small customer and is now used for a very big one. To help the users now, I update the statistics, or I force the old good plan. Then I look for a better index or change the query, so it is good for small and big customers. And I add an alert for queries that suddenly need much more time.

### Many people say
"The table has grown, so I add an index." Data does grow, but normally slowly. From two seconds to four minutes in one night is a jump, not growth. Something switched, or something blocks. A new index on a busy morning can also block writes, so it may add a second problem.

### Follow-up

You restart the server, and the report is fast again. Is the problem solved?

### Follow-up answer

No. The restart removed the plans from memory and ended the open sessions, so it hid the reason. It can come back tomorrow. And we lost some evidence. So before any restart, I save the plan, the waits and the list of sessions. That takes two minutes and saves the next day.

## Q5 · There is an index on the email column, but the database doesn't use it when we search by email. Why could that be?

seconds: 120

### Points

- A function on the column hides it from the index
- A search that starts with a wildcard can't use order
- Different data types force a conversion on the column
- If many rows match, a scan is really cheaper
- Small tables or old statistics also change the choice
- Reads the plan first, and doesn't force the index

### Good answer

Usually the database has a reason, so I look at the plan before I complain. The most common reason is a function on the column. If the query says "lower of email equals something", the index has the original emails, not the lower ones. I can create an index on the expression in PostgreSQL, or an indexed computed column in SQL Server. The second reason is a search with a wildcard at the start, like "everything that ends with this domain". The index is sorted from the first letter, so it can't jump. The third one is a type difference. In SQL Server, if the column is VARCHAR and my code sends NVARCHAR, the database may convert the column in each row. And sometimes the database is right. If my condition matches half of the table, reading the table is cheaper than half a million lookups. The same is true for a very small table. So I don't force the index with a hint. I repair the reason.

### Many people say
"The index is probably fragmented, so I rebuild it." Fragmentation can make reading an index slower, but it is rarely the reason to ignore it. A rebuild in SQL Server also updates the statistics of this index. So it sometimes helps by accident, and then people believe in the wrong reason.

### Follow-up

How do you prevent that type problem in .NET code?

### Follow-up answer

I tell the parameter its real type. In plain ADO.NET, I set VarChar with a length, and I don't let the library guess. In Entity Framework Core, I mark the column as not Unicode in the model. In code reviews I look for it, and in the plan I search for the implicit conversion warning.

## Tips

- Say "I measure first" and then name what you measure: reads, time, waits and rows.
- Explain an index with a phone book. It is simple and correct.
- Never say that a scan is always bad. A good interviewer waits for that mistake.
