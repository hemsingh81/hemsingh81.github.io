---
title: Transactions, locks and race conditions
topic: Data
level: Senior
minutes: 25
interviewer: Nisha
role: Database engineer
read: db-concurrency, db-postgres-mvcc, sc-s5-c4, sc-s5-c3
summary: Keep data correct when many people change it at the same moment.
---

## Intro

Hi, I am Nisha, from the database team. Today I ask about things that work well on your laptop and fail when a thousand users come together. Take a moment to think before each answer, that is completely fine.

## Q1 · How would you explain isolation levels to a junior developer?

seconds: 90

### Points

- They decide how much parallel transactions see of each other
- A stronger level gives more safety, but more waiting or retries
- Read committed: only saved data, but it can change
- Repeatable read: a row I read stays the same
- Serializable: result as if one after the other
- The default is often read committed, so check it

### Good answer

I would say it like this. Many transactions run at the same time, and the isolation level decides how much they can disturb each other. With read committed, I see only data that others have saved. But if I read the same row twice, it can be different the second time. With repeatable read, a row that I have read stays the same for me until I finish. With serializable, the result is the same as if all transactions ran one after the other. There is a price. A stronger level means more waiting, or that the database stops my transaction and I must try it again. There is also read uncommitted, where I can see changes that are never saved. The default in SQL Server and PostgreSQL is read committed. Many developers think a transaction protects them from everything, but with the default it doesn't. And the same name can work differently in each database, so I read the documentation of the one I use.

### Many people say
"There are four levels: read uncommitted, read committed, repeatable read and serializable." All four are right, and the order too. But a junior developer can't do anything with a list. They need one small story: I read a price twice in one transaction, and the second time it is different. Is that a problem for me?

### Follow-up

In SQL Server, readers often wait for writers. Can we change that?

### Follow-up answer

Yes, with read committed snapshot. Readers then see the last saved version of the row and don't wait for the writer. The old versions need space, so I watch that. Azure SQL Database normally has it on for new databases. In an older system I test first, because some code may depend on the waiting.

## Q2 · Two people buy the last concert seat at the same moment, and both get a confirmation. Why does this happen, and how do you stop it?

seconds: 120

### Points

- Both read "one seat free" before either one writes
- Puts check and change into one update with a condition
- Checks the number of changed rows: zero means sold
- Can use a version column, called optimistic locking
- Can lock the row first, when conflicts are common
- Adds a constraint in the database as last protection

### Good answer

Person one reads "one seat free". Person two reads the same. Then both write. A transaction with the default level doesn't stop this. The best repair is to do the check and the change in one step. I write an update that sets the seat to sold, where the seat id is this one and the status is still free. The database lets only one of them change the row. Then I look at the number of changed rows. One means success. Zero means it is gone, and I tell the customer. If the work is longer, I can use a version column. I save only if the version is still the same. This optimistic locking is good when conflicts are rare. If many people fight for the same row, I lock the row when I read it, and keep the transaction very short. As a last protection, a unique constraint on event and seat makes sure that the table can never have two tickets for one seat.

### Many people say
"I put the code into a transaction, then nobody can come between." Many developers believe this, because a transaction is "all or nothing". That promise is about failures. It says nothing about a second buyer who reads at the same time. The code looks safe and passes every test with one user.

### Follow-up

Can we solve it with a lock in the application, inside the C# code?

### Follow-up answer

Only if there is one process, and that's rarely true. With three servers, each one has its own lock, and two buyers can be on different servers. A distributed lock is possible, but it can expire while I am still working. The database sees all writes, so the final check must be there.

## Q3 · What is a deadlock, and how do you design the code so that it happens less often?

seconds: 120

### Points

- Two transactions each wait for a lock of the other
- The database stops one of them, and it gets error
- Takes locks always in the same order
- Keeps transactions short, with no outside calls inside
- Good indexes help, because fewer rows are locked
- Runs the whole transaction again after a short random wait

### Good answer

A deadlock is a circle of waiting. Transaction one has account A and wants account B. Transaction two has account B and wants account A. The database sees this circle, stops one of them, and that one gets an error. My first rule is the same order. For a transfer between two accounts, I always lock the smaller account id first. Then a circle between these two can't happen. The second rule is short transactions. I prepare everything before, then I open the transaction, write, and commit. I never call another service or wait for a user inside it. The third rule is good indexes. If an update has no index for its condition, it reads many rows and may lock many more than it needs. And I accept that a few deadlocks will still happen in a busy system. So the code catches this error and runs the whole transaction again after a short random wait, maybe three times. If the number grows, I read the deadlock report.

### Many people say
"A deadlock is when a query waits too long for a lock." This describes blocking, and blocking ends when the other one is finished. A deadlock never ends alone, because both wait for each other. The difference matters: a longer timeout can help with blocking, but against a deadlock it does nothing.

### Follow-up

Why the whole transaction again, and not only the last statement?

### Follow-up answer

Because the database has rolled back everything in this transaction, also the first steps. And the values I read before can be old now. If I repeat only the last statement, I save half of the work with old numbers. So I start again from the first read.

## Q4 · Every payday at six in the evening our app stands still for some minutes. The database CPU is only at ten percent. What is your idea?

seconds: 150

### Points

- Low CPU with slow answers means sessions are waiting
- Looks at who blocks whom, at that moment
- Finds the first blocker, not only the waiting ones
- Suspects a long transaction, such as a salary batch
- Checks also if the connection pool is empty
- Splits the batch into small parts, or moves it

### Good answer

Low CPU and a slow app tell me that the database is not working hard. It is waiting, very probably for locks. At six o'clock I look at the active sessions and ask who is waiting for whom. Often one session at the top blocks all the others. On payday I think of a salary batch. Maybe it updates one hundred thousand accounts in one large transaction and holds all the locks until the end. In SQL Server, it could even change many row locks into one lock for the complete table. Now all users wait, the connection pool of the app gets empty, and even pages that don't need this table stop. To help today, I can stop the batch, but I know that the rollback also takes time. The real repair is to process small groups, maybe five hundred accounts, with a commit after each. The batch must remember where it was. I also set a lock timeout and an alert for long transactions.

### Many people say
"Payday means many users, so we need a bigger database server." The traffic is probably higher, that is right. But a bigger server gives more CPU, and ninety percent of it is free already. Locks don't become shorter through more cores. After the upgrade, the app would stand still on a more expensive machine.

### Follow-up

You find that the first blocker is sleeping. It has an open transaction and does nothing. How can that happen?

### Follow-up answer

Usually the application opened a transaction and then did something else. It calls a slow service, or an error happened and nobody did a rollback. In .NET, I check that each transaction is in a using block, so it always ends. And no HTTP call belongs between begin and commit.

## Q5 · A rule says at least one doctor must be on duty. We use snapshot isolation. One evening both doctors go off duty at the same time, and nobody is there. How is that possible?

seconds: 150

### Points

- Each transaction sees its own snapshot, with two doctors
- They change different rows, so there is no write conflict
- The name of this problem is write skew
- Snapshot isolation stops lost updates, but not this one
- Serializable isolation stops it, with retries in the code
- Or both must change or lock one common row

### Good answer

Both transactions begin with two doctors on duty. Each one checks the rule and sees two, so one can go. Doctor one changes her own row. Doctor two changes his own row. Snapshot isolation looks for two transactions that change the same row. Here the rows are different, so it sees no conflict and saves both. Now nobody is on duty. This problem is called write skew. Each one decides from data that the other one is changing. One way to stop it is the serializable level. In PostgreSQL, the database notices the dangerous situation and stops one transaction with an error. So my code must be ready to try again. In SQL Server, serializable uses locks, and one of them can end as a deadlock, so I need the retry too. The other way is to make the conflict visible. Both transactions first lock one common row, for example the row of this shift. Then the second one waits, reads again, sees only one doctor, and says no.

### Many people say
"Then there is a bug, because a snapshot should protect us from such things." The code of each doctor is correct, if you read it alone. So a review finds nothing. The rule is about several rows together, and the snapshot looks only at the rows that change. That is why this fault stays hidden for years.

### Follow-up

Where could the same problem be in a bank?

### Follow-up answer

A customer has two accounts, and the rule says that the sum can't go below zero. Two withdrawals start at the same time, one from each account. Each one checks the sum, and it looks fine. Together they break the rule. I would lock the customer row first, so the second one must wait.

## Tips

- Draw two timelines, or say "first A reads, then B reads". Step by step wins here.
- Say which database you mean, because the same level can work differently.
- Always mention the retry when you talk about deadlocks or serializable.
