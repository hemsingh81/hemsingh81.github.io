---
title: Change the table while everybody is using it
topic: Data
level: Senior
minutes: 25
interviewer: Rahul
role: Database engineer
read: db-schema-migrations
summary: Quick and slow table changes, a lock queue, filling 600 million rows, a hidden writer, and a real way back.
---

## Intro

Good morning, I am Rahul from the database team. When a table is small, you change it and nobody notices. When it has hundreds of millions of rows and people use it day and night, one line can stop the company. I will give you some of these lines, and we look at them together. Think of PostgreSQL if you want, or tell me which database you mean.

## Q1 · I want three changes on a table with 800 million rows: a new empty column, a rule that an existing column must never be empty, and an index. Which one worries you the most, and which one not at all?

seconds: 120

### Points

- The new empty column only changes the description of the table
- The "never empty" rule must read all rows to check them
- A normal index build stops all writes while it runs
- Builds the index online, "concurrently" in PostgreSQL
- Adds the rule for new rows first, checks old rows later
- Removes the broken index if the online build fails

### Good answer

For each change I ask two things. Does it only change the description of the table, or does it touch all rows? And what does it block in this time?

The new empty column doesn't worry me. The database only writes down that there is one more column. That takes milliseconds.

The index worries me the most. A normal index build in PostgreSQL blocks every insert and update until it is finished, and on this table this can be a very long time. So I use CREATE INDEX CONCURRENTLY. It takes longer, but people can work. If it fails, it leaves a broken index, and I must remove it.

The rule is in the middle. If I set it directly, the database reads the complete table and blocks everybody. So I do it in two steps. First I add the rule as "not valid", so it counts only for new and changed rows. In older versions, I use a check constraint for this. Then I validate the old rows, and this doesn't stop reads or writes.

### Many people say

"I would do all three at night, when nobody works." Night is a good idea, but it isn't a plan. If the index needs four hours, the morning users will still wait. And for a shop or a hospital there is no empty night.

### Follow-up

Now the new column is not empty. It gets the value "active" for all rows. Is it still quick?

### Follow-up answer

In current PostgreSQL versions, yes. A fixed value is stored once in the description of the table, and old rows get it when they are read. But if the value is different for each row, like a random id, the database must write the whole table new. So a small change in the default makes a big difference.

## Q2 · Our change needed ten milliseconds in the test. In production, it stopped all train ticket sales for six minutes. In the log, the change itself again took only ten milliseconds. How can this be?

seconds: 150

### Points

- The change waited for its lock, it didn't work
- A long report or open transaction was using the table
- All later queries line up behind the waiting change
- So a waiting change blocks even simple reads
- Sets a short lock timeout, and tries again later
- Looks for long transactions before it starts

### Good answer

The six minutes were not work. They were waiting.

To change a table, the database needs an exclusive lock for a moment. Suppose somebody was running a report on this table, and it took six minutes. The report only reads, so ticket sales worked fine next to it. Now our change comes and asks for the exclusive lock. It must wait for the report.

And here is the painful part. The database has a waiting line for locks. Every new query comes behind our change, also simple reads. They could work together with the report, but not pass the change that is waiting. So one report and one waiting change stopped all sales. When the report ended, the change took its ten milliseconds.

The protection is one line: a lock timeout of two or three seconds. If the change doesn't get its lock, it gives up, and the line behind it moves again. My script waits a little and tries again. And before I start, I look for long transactions.

### Many people say

"Production has more data, so the change needs longer there." This is often true, but the log says ten milliseconds. The size of the table was not the problem. The change was standing in a line, and everybody else stood behind it.

### Follow-up

With the timeout, the change has now failed twenty times. There is always some long query. What do you do?

### Follow-up answer

I find out who these long queries are. If it is a report, I move it to a replica, or we agree on ten minutes without it. If it is a forgotten open transaction, I end it with the owner's okay. I don't make the timeout longer, because each second more is a second in which customers wait.

## Q3 · A new column must be filled for 600 million old rows, while the shop is open. A colleague shows you the solution: one update statement. What do you say, and how would you do it?

seconds: 150

### Points

- One update is one huge transaction with many locks
- If it fails near the end, everything is rolled back
- Works in small groups by primary key, with a commit each
- Remembers the last key, so it can continue after a stop
- Watches replicas and load, and slows down when needed
- New code writes the column before the filling starts

### Good answer

The logic is probably right. Only the size is wrong.

One update for 600 million rows is one transaction, and it may run for hours. It holds locks on all changed rows, so customers who change an old order must wait. The log grows, and the replicas fall behind. And if it stops at ninety-five percent, the database throws everything away.

I do it in groups. I take rows by primary key, perhaps five thousand at a time, update them, commit, and write down the last key. If the job stops, it continues from there. Between the groups it looks at the delay of the replicas. If they are too far behind, it waits.

The order is also important. First, I release the code that writes the new column for all new orders. Only then do I start with the old rows. If I do it the other way, rows that change during the work are never filled.

It may take two days, but nobody feels it.

### Many people say

"I would run the update in small groups." That is right, but the answer often stops there. How does it continue after a crash? How does it know that it is too fast? And who fills the rows that arrive while it runs?

### Follow-up

The job calculates the new value from the old row. A customer changes this row at the same moment. What can go wrong?

### Follow-up answer

The job can read the old address, then the customer saves a new one, and then the job writes a value from the old address. So I calculate and write in one statement, inside the database, and only where the new column is still empty. If the calculation must happen outside, I check a version number when I write.

## Q4 · A hospital moves the phone number to a new column. The app writes both columns. For a week, more and more rows have different values in the two. Every app server has the new version. Who is doing this?

seconds: 150

### Points

- Somebody writes the old column without going through the app
- Suspects imports, stored procedures, support scripts, other services
- Looks at the different rows: time, user, department, pattern
- Doesn't switch the reading to the new column yet
- A trigger can copy the value for every writer
- Repairs the rows and compares again until it stays zero

### Good answer

If every app server writes both, then the writer is not the app. Other programs use this database too.

I look at the different rows. When were they changed? Maybe all at two in the morning. Then it is a nightly import, from the insurance system for example. Maybe they belong to one department, and support corrects numbers with its own script. It can also be an old stored procedure. If I still don't see it, I turn on auditing for this column and note which login writes it.

In this time, we don't switch the reading to the new column. Otherwise a nurse sees an old phone number.

To close the hole, I have two ways. I change the writer, that is the clean one. Or I put a trigger on the table that copies the value, whoever writes it. The trigger also catches writers that I haven't found.

Then I repair the different rows, and compare every day. I go on only when the difference stays at zero.

### Many people say

"There must be a bug in the new code, so I would check the code again." One look is fine. But when all servers have the same version, the rows themselves tell more. The time and the user of the change lead to the writer quickly.

### Follow-up

The writer is a program from another company, and nobody can change it this year. How do you finish the move?

### Follow-up answer

I keep the old name for this program. For example, the table gets the new form, and I create a view with the old name and the old columns. The program writes into the view, and the database puts the value in the right place. I write down why it exists and who tells us when the program is replaced.

## Q5 · Yesterday we switched the app from the old column to the new one. Today we find a serious fault. "No problem," says the developer, "the old column is still there. We just install the old version." What do you ask?

seconds: 120

### Points

- Asks if the new version still writes the old column
- If not, all changes since yesterday are missing there
- Then the old version would show old data as true
- Keeps writing both until nobody wants to go back
- Stops writing the old column only much later
- Now: copy the changes back first, or repair forward

### Good answer

I ask one question: since yesterday, who has written the old column?

If the new version still writes both, then the developer is right. The old column is up to date, and we go back in two minutes.

But often the switch and the end of the double writing come in the same release. Then the old column stopped yesterday. A customer who changed the delivery address this morning has the new address only in the new column. With the old version, the parcel goes to the old address, without any error message.

In this case, I don't go back at once. I copy the changes since yesterday into the old column first. Or we repair the fault in the new version, if that is quicker.

For the next time, I plan four steps. Write both, fill the old rows, read the new one, and only much later stop writing the old one. A column that nobody writes is not a way back.

### Many people say

"We kept the old column, so we have a rollback." The column alone is not enough. The question is whether its data is still fresh. Many teams find out only after they have gone back.

### Follow-up

The new column can hold several phone numbers, the old one only one. Can you still write both?

### Follow-up answer

Only with a loss. I would write the main number into the old column, and we agree on this before. If we go back, the extra numbers are not visible, but they are still stored in the new column. If the business can't accept that, there is a point of no return, and somebody must decide it knowingly.

## Tips

- For each change, say two things: does it touch all rows, and whom does it block?
- Always mention the lock timeout. It is one line, and it shows that you did this for real.
- Tell the way back before the interviewer asks for it.
