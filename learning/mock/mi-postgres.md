---
title: PostgreSQL after two years in production
topic: Data
level: Senior
minutes: 25
interviewer: Rahul
role: Database engineer
read: db-postgres-mvcc, db-postgres-scale
summary: Full disks, a busy autovacuum, too many connections, and one small index that slows down every write.
---

## Intro

Hello, I am Rahul, and I look after our PostgreSQL databases. In the first months, PostgreSQL is quiet and easy. After two years, with a lot of data, it shows its real character. I will tell you about days like that, and you tell me what you think is going on.

## Q1 · Last night we deleted half of the rows in a very large table. This morning, the disk is as full as before. A junior asks if the delete failed. What do you tell them?

seconds: 90

### Points

- The delete worked: the rows are only marked as dead
- Other transactions may still need to see the old rows
- Vacuum makes the space free for new rows in this table
- Vacuum normally doesn't give the space back to the disk
- Asks if we need the disk space, or will fill it again
- To get it back, the table must be rebuilt, with care for locks

### Good answer

I tell them the delete worked. PostgreSQL doesn't remove a row at once. It marks the row as dead, because another transaction that started earlier may still need to see it.

Later, vacuum comes and cleans up. But here is the part that surprises people. Vacuum makes the space free inside the table. New rows of this table can use it. The file on the disk normally keeps its size.

So my first question is: do we need this space for something else? If the table grows by one gigabyte a day, it will fill the free space again, and I do nothing.

If we need the disk, the table must be written new. VACUUM FULL does this, but it locks the table completely, also for reads. For a table in use I prefer a tool like pg_repack. It needs only short locks, but it needs enough free disk for a second copy. So I check that before I start. The newest PostgreSQL versions can also do this themselves, with REPACK CONCURRENTLY.

### Many people say

"The delete probably failed, or you must run vacuum by hand, then the disk is free." The first part is wrong, and the second part leads to disappointment. Normal vacuum lets the table use the space again, but the disk usually stays full.

### Follow-up

Now this happens every month: you delete all rows that are older than one year. What would you build?

### Follow-up answer

I would split the table by month, with partitioning. Then I don't delete millions of rows. I remove the oldest partition, which takes a moment and gives the disk space back at once. There are no dead rows and little extra log. The price is planning: queries should filter by date, and new partitions must be created in time.

## Q2 · Autovacuum works on our parcel table all day, but the table still grows. A colleague says, "It only eats resources, let's switch it off." What is your answer?

seconds: 120

### Points

- Doesn't switch it off, that makes the problem bigger
- Vacuum can't remove rows that an old transaction may still see
- Looks for the oldest open transaction, often "idle in transaction"
- Checks also replication slots and forgotten prepared transactions
- Sets a time limit for sessions that sit in a transaction
- Without vacuum, transaction numbers run out and writes stop

### Good answer

I would not switch it off. Autovacuum is working, but probably it isn't allowed to remove anything.

Vacuum may only remove a dead row if no open transaction can still see it. Suppose somebody opened a transaction on Monday, changed one row, went into a meeting, and never closed it. Now it is Thursday. Every old row version since Monday must stay. Autovacuum comes, reads the table, removes almost nothing, and comes again.

So I look for the oldest transaction in the list of sessions. Often its state is "idle in transaction", and the reason is code that forgot to commit. I also check replication slots and prepared transactions, because they can hold old rows too.

I talk to the owner and end that session. Then I set a time limit for idle transactions, so that it can't happen again.

Switching it off is dangerous for one more reason. Vacuum also keeps the transaction numbers healthy. If they run out, PostgreSQL stops accepting writes to protect the data.

### Many people say

"I would give autovacuum more workers and more memory." This helps when vacuum is too slow. Here it isn't slow, it is blocked by an old transaction. More workers would only read the same dead rows more often.

### Follow-up

There is no old transaction. The table has 500 million rows, and vacuum simply comes too rarely. What do you change?

### Follow-up answer

By default, vacuum waits until about one fifth of the table has changed. For this table that is 100 million rows, so each run is huge. I change the setting only for this table, to one percent for example. Then vacuum comes more often, and each run has less to do. All other tables keep the default.

## Q3 · We run forty pods, and each one may open fifty database connections. Now PostgreSQL says, "too many clients". A developer wants to raise the limit. Do you do it?

seconds: 120

### Points

- Calculates it: up to two thousand connections are possible
- Each connection is its own process and needs memory
- Far more active queries than processor cores makes everything slower
- Most connections are open but do nothing
- Puts a pooler like PgBouncer between the pods and the database
- Knows that session settings don't survive transaction pooling

### Good answer

Not as the first step. Forty times fifty is two thousand possible connections. In PostgreSQL, each connection is a process of its own, with its own memory. And if a server with sixteen cores gets five hundred queries at the same moment, they don't run faster. They wait for each other.

I first look at what the connections do. In most systems, nearly all of them are idle. The pods only keep them open.

So I put a pooler between them, PgBouncer for example. The pods connect to the pooler, and the pooler keeps maybe sixty real connections. In transaction mode, a pod gets a real connection only for the time of one transaction.

This has a price. After the transaction, the next one may use another connection. So things that belong to a session, like a SET command or a session lock, don't work as before. I search the code for them first.

I also make the pool in each pod smaller. Fifty is almost never needed.

### Many people say

"We raise max_connections to two thousand and take a bigger server." The error is gone, but the waiting moves into the database. On a busy evening, all queries become slow together, and that is harder to repair than a clear error.

### Follow-up

We now have the pooler, and requests wait there for a free connection. Do you make its pool bigger?

### Follow-up answer

Only if the database has free capacity. I look at how long each transaction holds its connection. Often the code opens a transaction, calls another service, and commits after that. The connection is busy for two seconds, but works for ten milliseconds. If I move the call out of the transaction, the same pool is enough.

## Q4 · On Sunday we removed a test replica. Today is Thursday, and the disk of the main server is nearly full. The tables have not grown. What do you look for?

seconds: 150

### Points

- Looks at which folder grew, and suspects the write-ahead log
- A replication slot keeps the log for a reader that is gone
- Lists the slots and finds the inactive one
- Makes sure nobody needs it, then drops the slot
- Never deletes log files by hand
- Adds an alert and a maximum size for kept log

### Good answer

I think of the write-ahead log. This is the diary in which PostgreSQL writes each change first.

The word "replica" gives me the idea. A replica often uses a replication slot. The slot is a promise: the main server keeps all log until this reader has it. We removed the replica, but did we remove the slot? If not, the server has kept four days of log for a reader that never comes back.

I list the slots and see which one is not active and how much log it holds. I ask the owner if it was really only the test replica. Then I drop the slot, and at the next checkpoints PostgreSQL removes the old log.

One thing I never do is delete the log files by hand. That can destroy the database.

After that, I set a maximum for the log that a slot may keep, and an alert for inactive slots. Removing a replica gets a checklist with this step.

### Many people say

"I would delete old log files, or add more disk." More disk is fine to win a few hours, but it will fill too. And deleting files from the log folder can leave a database that doesn't start any more.

### Follow-up

Same picture, but the slot belongs to a tool that copies changes to the data warehouse. It has been down for four days and is still needed. What now?

### Follow-up answer

I add disk to win time and get the tool running, so it can read the four days. If the disk will be full before that, the main database is more important. I drop the slot, tell the warehouse team, and they must take a fresh full copy, because the changes in between are lost for them.

## Q5 · Each parcel gets about twenty status updates. We added one small index on the "last changed" column. Now writes are much slower, and all indexes grow. "One index can't do that," says a colleague. Can it?

seconds: 150

### Points

- Yes, it can, because it changes how every update works
- An update writes a new version of the row
- If no indexed column changes, PostgreSQL can skip all indexes
- "Last changed" changes every time, so this shortcut is lost
- Now each update writes into every index of the table
- Checks if the index is needed, or removes it

### Good answer

Yes, it can. In PostgreSQL, an update writes a new version of the row. Normally, each index then needs a new entry for this version, even if its own column didn't change.

But there is a shortcut, called a HOT update. If no indexed column has changed, and the new version fits on the same page, PostgreSQL doesn't touch the indexes at all.

Before the new index, the updates changed the status and the time, and both had no index. So most updates used the shortcut. Now the time column has an index, and it changes with every update. The shortcut is gone. If the table has six indexes, each update writes into all six.

I can prove it. The table statistics show how many updates were HOT, before and after.

Then I ask who needs this index. If it is for one report each night, I remove it and find another way. If a screen really needs it, we keep it, but now we know its true price.

### Many people say

"An index costs a little on each write, that is normal." This is true for one index. But it doesn't explain why the other indexes grow too. The missing part is that one changed indexed column makes the update write to all of them.

### Follow-up

We removed the index, but only half of the updates are HOT again. What is the second condition?

### Follow-up answer

The new version must fit on the same page as the old one. If the pages are completely full, it goes to another page, and the indexes are written again. I set a lower fill factor for this table, eighty percent for example. New pages then keep some free room. Old pages change only after a rebuild.

## Tips

- Say what PostgreSQL does with an old row version. Many of its problems start there.
- Before you change a setting, say what you would measure to prove your idea.
- Name the thing you would never do, like deleting log files by hand. It shows real experience.
