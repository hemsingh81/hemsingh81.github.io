---
title: The last task that never ends
topic: Data
level: Senior
minutes: 25
interviewer: Ritu
role: Platform engineer
read: de-spark-internals, de-delta-streaming
summary: Find out why a Spark job is slow or dies: moving data, one heavy key, too many files, memory, and hidden repeated work.
---

## Intro

Hi, I am Ritu, from the platform team. When a Spark job is slow, people often come to me and ask for a bigger cluster. Sometimes they are right. Most of the time, the job has a problem that no cluster can solve. I would like to hear how you find it.

## Q1 · Two Spark jobs read the same table. The first keeps only the orders from May. The second counts the orders of each customer. The second needs ten times longer. What makes the difference?

seconds: 90

### Points

- The filter works on each piece of data alone
- Counting per customer needs all rows of one customer together
- So the data moves between the machines, called a shuffle
- A shuffle writes to disk, uses the network, and often sorts
- The filter may also skip files that have no May data
- Reduces the data before the shuffle

### Good answer

The first job can work without talking. Each machine takes its piece of the table, keeps the rows from May, and is done. If the table knows which file has which dates, Spark doesn't even open most of the files.

The second job needs something more. The orders of one customer lie on many machines. To count them, all partial results for this customer must come to one place. So Spark moves data through the network. This is called a shuffle. It writes to disk, sends, reads again, and only then goes on.

In a slow job, I first look for shuffles, because the time is mostly there.

I can't always avoid one, but I can make it smaller. I filter first, and I keep only the columns that I need. For a simple count, Spark helps already: each machine counts its own rows first, and only the small results travel. For a sort or a big join, this trick doesn't work, and nearly all rows must move.

### Many people say

"Counting is more difficult than filtering, so it needs more processor time." Counting itself is very cheap. The time goes into bringing the rows of each customer together, through disk and network. Who doesn't see this looks for the solution in the wrong place.

### Follow-up

The next step joins the result with a small list of two hundred countries. Is this another big shuffle?

### Follow-up answer

It doesn't have to be. Spark can send the complete small list to every machine, and then each one joins its own rows. This is a broadcast join, and the large table doesn't move. Spark often does it by itself when it knows that the table is small. I check the plan to be sure.

## Q2 · A join runs in two hundred tasks. After two minutes, 199 are finished. The last one runs for an hour. What do you suspect, and what do you do?

seconds: 150

### Points

- Suspects skew: one key has far more rows than others
- Compares the largest task with the middle one in Spark UI
- Counts rows per key to find the heavy one
- Often the heavy key is empty or "unknown"
- Takes empty keys out, they can't find a partner
- For a real big key: broadcast, adaptive execution or salting

### Good answer

I suspect skew. All rows with the same key go to the same task. If one key has forty percent of the rows, one task gets forty percent of the work.

I open the Spark UI and compare the tasks. If the middle one reads 200 megabytes and the largest 30 gigabytes, I am sure. Then I count the rows per key.

Very often, the heavy key is not a famous customer. It is an empty value, or something like "unknown". In a left join, all rows with an empty key land in one task, and none of them can find a partner. So I take these rows out before the join and add them again after it. This costs very little.

If it is a real key, I check if the other table is small enough for a broadcast. I also check that adaptive execution is on, because it can split such a piece in a join. As the last way, I split the key by hand with a random number.

### Many people say

"I would add more machines." The heavy key still goes to one task, and one task runs on one core. We would pay more, and 199 tasks would finish even earlier. The hour stays an hour.

### Follow-up

It isn't a join now. For each shop, we sort all sales by time and number them. One shop is very big. Does adaptive execution help?

### Follow-up answer

No, not for this. To number the sales of one shop, one task must see all of them in order. I ask if we really need one number over all years. If one number per shop and day is enough, I add the day to the group, and the big shop falls into small parts. The business must agree.

## Q3 · A table has only fifty gigabytes, but the job needs ten minutes before the real work starts. You look into the folder and find two million files. How did this happen, and what do you do?

seconds: 120

### Points

- Listing and opening files costs time, also for tiny ones
- Average is about 25 kilobytes, far too small
- A stream writes new files every few minutes
- Or the table is divided by a column with many values
- Joins small files into large ones, as a regular job
- Repairs the cause too: fewer writes, a coarser division

### Good answer

Fifty gigabytes in two million files is about 25 kilobytes for each file. For Spark, the content is nearly nothing. The work is to list all these files, plan them, open and close them. That is the ten minutes.

I know two usual reasons. One is a stream that writes every minute. Each write makes some new files, and after a year there are very many. The other reason is a wrong division of the table. If somebody divided it by shop and by day, with 3,000 shops, then each day makes at least 3,000 small files.

First I join the files. With Delta Lake, the OPTIMIZE command writes large files from the small ones. The old files stay in the folder until VACUUM removes them. I run both regularly at a quiet time.

Then I repair the cause. I divide only by month, or not at all, for a table of this size. And I ask if the stream really must write every minute. With every ten minutes, we get far fewer files.

### Many people say

"Fifty gigabytes is small, so the cluster must be too weak." The cluster is not reading, it is counting files. A stronger one opens them a little faster, but tomorrow there are more. The number of files is the problem, not the amount of data.

### Follow-up

You join all files into one file of fifty gigabytes. Is this even better?

### Follow-up answer

No, that is the other mistake. When a job needs only one day, it can skip files that don't have this day. With one giant file, there is much less to skip. And a small change may write a lot of data again. Files of some hundred megabytes are often good, and the tools often choose the size themselves.

## Q4 · A job died with "out of memory". The team doubled the number of machines, from ten to twenty. It died at the same place, and the manager asks what the extra money was for. What do you explain?

seconds: 150

### Points

- More machines don't give one task more memory
- First asks who died: the driver or an executor
- Driver: somebody collected a large result into one place
- Executor: one piece of data is too large for its task
- Makes the pieces smaller, or gives each task more memory
- Python code uses memory outside the normal Spark memory

### Good answer

Each task has its own part of the memory of one machine. More machines mean more tasks at the same time, but each one still has the same small part. If one piece of data is too big, it is too big on every machine.

So I first ask who died. If it was the driver, the machine that plans the work, then somebody probably brought a large result to it. The usual reasons are "collect", or converting the whole table to pandas. I remove that and write the result to a table.

If it was an executor, I look at the step. Perhaps the pieces are too large, then I make more and smaller ones. Perhaps one list explodes into millions of rows. Or we use our own Python functions, and these need memory outside the normal Spark area.

If nothing else helps, I take machines with more memory, not more machines. Then I would go back to ten.

### Many people say

"Spark works in parallel, so twice the machines means twice the memory." In total this is true. But no task can borrow memory from another machine. The error comes from the largest piece, not from the sum.

### Follow-up

The driver died, but nobody uses "collect". There is only a join with a table that was small last year. What do you think?

### Follow-up answer

I think of the broadcast join. To send the small table to all machines, the driver first builds it in its own memory. Last year it had ten megabytes, and now maybe two gigabytes. If somebody forced the broadcast in the code, Spark still does it. I remove this hint, or cut the table to the columns we need.

## Q5 · To be careful, a developer added a row count after each of six steps and prints the numbers. Now the job takes four times longer. "But a count is cheap," they say. What happened?

seconds: 120

### Points

- Spark only plans the steps, until somebody asks for a result
- Each count is such a request and starts real work
- Usually it calculates again from the beginning
- So step one runs many times, not once
- Fewer counts, or save a step that is used again
- Good numbers for control can come from Spark itself

### Good answer

Spark is lazy. When the code says filter, join, add a column, nothing happens yet. Spark only writes a plan. The work starts when somebody wants a result, for example a count or a write to a table.

So with six counts, there are six results, and then the final write. Spark doesn't keep the result of the steps. For the count after step six, it usually reads the table again and does steps one to six again. It may skip work that the count doesn't need, but step one can still run seven times in total.

I also want to know how many rows we lose in each step. But I keep one or two counts at important places. If I need one step several times, I save it, in memory or as a table. And Spark can collect simple numbers while it does the real work, so we get them without a second run.

In the review, I would show them the seven runs in the Spark UI.

### Many people say

"Printing to the log makes it slow." Seven printed lines take no time. If somebody doesn't know that Spark waits until a result is needed, the job looks strange: a harmless line costs twenty minutes, and the expensive join seems to take none.

### Follow-up

The developer now puts "cache" after every step. The job becomes even slower. Why?

### Follow-up answer

A cache isn't free. For each step, Spark must now calculate and save all columns, also those that a count never needs. The saved data takes the memory that the joins need, so more goes to disk. I would remove most counts, cache one step at most, the one that several results use, and free it afterwards.

## Tips

- Before you ask for more machines, say what one single task is doing.
- Name the page you open: the Spark UI, the largest task against the middle one.
- For every slow step, ask: is it reading files, moving data, or waiting for one piece?
