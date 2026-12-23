---
title: Four terabytes on the move
topic: Data
level: Architect
minutes: 25
interviewer: Nisha
role: Data engineer
read: db-cloud-migrations, db-cheatsheet
summary: Plan the move of a large database to the cloud, prove that the copy is right, decide at night, and survive the first weeks.
---

## Intro

Hello, I am Nisha. I have moved several large databases to the cloud, and the copying was never the hardest part. Imagine we have a database of four terabytes in our own data centre, and the building closes soon. Let us walk through the move together, from the first meeting to the weeks after.

## Q1 · Our old database has four terabytes, and it must be in the cloud in eight weeks. Everybody already talks about tools. Which facts do you want first, before you choose one?

seconds: 120

### Points

- Who connects to it: apps, jobs, reports, partners, spreadsheets
- How long the business can live without writing
- How much data changes in one hour, not only the size
- Which special features the new database doesn't have
- What the way back is, and who decides
- The size mostly decides how long the first copy takes

### Good answer

I want five facts.

First, who uses this database? I don't only ask people, I look at the real connections for some weeks, also at the end of a month. There is almost always a forgotten report or a partner with a direct login. These break on the first day.

Second, how long may writing stop? Ask the business for a real number. Four hours on Sunday and five minutes are two different projects.

Third, how much changes per hour? The four terabytes tell me how long the first copy takes. But the changes tell me if the copy can ever catch up.

Fourth, which special things do we use? Jobs inside the database, links to other servers, old data types. Some of them don't exist in the target.

Fifth, how do we go back, and who may decide that?

With these answers, the tool is often clear in ten minutes. If I start with the tool, I find the forgotten partner on the night of the move.

### Many people say

"Four terabytes is a lot, so I would first look for the fastest copy tool." The copy can run for days while people work, so its speed is rarely the real problem. Unknown users and a wrong stop time are what break these projects.

### Follow-up

You find a login that is used only on the first day of each month. Nobody knows what it is. What do you do?

### Follow-up answer

I look at which tables it reads and from which computer it comes. That often leads to a department. If I still don't know, I block it for a short time after I tell everybody, and I wait for the phone call. This must happen before the move, on the first of a month, and not after it.

## Q2 · A consultant has a very simple plan: backup on Saturday night, restore in the cloud, ready on Sunday. Many people in the room laugh. When would you say yes to it?

seconds: 120

### Points

- Yes, if the business can stop writing for that long
- Calculates the transfer: four terabytes need many hours
- Adds time for restore, checks and a second try
- It must be tested in full before, with a clock
- Simple plans have fewer parts that can fail
- Otherwise: copy early and send only the changes

### Good answer

If the business is closed on Sunday, this can be the best plan, because it has the fewest parts.

I calculate it. Four terabytes over a line of one gigabit per second need about nine hours, and only if we get the full speed. Then comes the restore, then the checks, and I want time for one second try. So Saturday evening to Sunday evening is possible, but not comfortable.

I say yes with three conditions. The business accepts one day without writing. We did it before in full, with a clock. And the old system stays untouched, so on Sunday afternoon we can still say stop.

If people buy and book all day and night, I say no. Then I make the first copy in the week before, while everybody works. After that, a tool sends only the changes, again and again, until the copy is seconds behind. In the night, we stop writing for some minutes. This is more work, so the business must really need it.

### Many people say

"Backup and restore is old, today we do it without any downtime." Continuous copying needs setup, watching and more tests. For a system that nobody uses on Sunday, this work brings nothing. The need for minutes must come from the business.

### Follow-up

The line to the cloud gives us only a tenth of this speed. Is the plan dead?

### Follow-up answer

For one weekend, yes. Ninety hours don't fit. But the first copy can start two weeks earlier, and then only the changes must fit through the line. Cloud companies also lend a disk box that travels by truck. In both cases, I must keep all changes from the moment of the copy until the switch.

## Q3 · The copy is ready. The project lead shows you a table: every count of rows is the same, on the old and the new side. "So we are safe," they say. What else do you want to see?

seconds: 120

### Points

- Equal counts say nothing about the values inside
- Compares sums and checksums for groups of rows
- Looks at dates, time zones, decimals and special letters
- Checks how text is sorted and compared, big and small letters
- Runs real queries on both sides and compares the answers
- Also tests writing: the first new id must not exist already

### Good answer

The counts tell me that no rows are missing. They don't tell me that the rows are right.

A date can move by five and a half hours, because one side thinks in local time. An amount can lose its last decimals. A name with a special letter can turn into question marks. The count is perfect in all three cases.

So I cut the tables into groups, say one per day, and compare a sum and a checksum for each. When one group is different, I look only there.

Then I compare behaviour. In the old database, "Anjali" and "anjali" were maybe equal. In the new one they are different, and the login by email fails. I find this only with real queries. For two weeks, I send a copy of the read traffic to the new database and compare the answers.

And I test one insert. If we copied the ids, the counter for new ids may still stand at one, and the first new order fails.

### Many people say

"I would also check some random rows by hand." Fifty rows of four terabytes find almost nothing. A checksum for every group reads all the data, and the computer does it. Looking by hand is good only for understanding a difference.

### Follow-up

One group differs, but only sometimes. You compare again, and it is equal. What is happening?

### Follow-up answer

The copy is some seconds behind, and I compared rows that were just changing. So this is probably not an error. I compare again only the groups that were different, after a short wait. If a group stays different after some rounds, it is real. For old days that nobody changes, one difference is enough.

## Q4 · It is half past one at night. Writing stopped at one. At two, the shop must open again. The new database is still twelve minutes behind the old one. The director on the phone asks, "Do we go or not?"

seconds: 150

### Points

- Uses the rules that were agreed before this night
- Looks at how fast the delay is getting smaller
- Never switches before the last change has arrived
- Keeps time for checks and for opening the old system
- Says "no" early, a stop is not a failure
- Gives the director one clear recommendation, with the reason

### Good answer

I don't answer from feeling. Before this night we wrote down the rules. Zero delay, the checks are green, and a latest time to decide, for example a quarter to two. Opening the old system again needs ten minutes.

Now I look at the direction. Ten minutes ago it was sixteen behind, now it is twelve. Then we need thirty more minutes, and it will not fit. If it fell from forty to twelve in this time, we are ready in about five.

I tell the director one clear sentence: "With this speed we don't reach it, so I recommend that we stop now and open the old system at two." The old database has all the data, and the copy continues.

What I never do is switch with the last minutes missing, and "bring them later". New orders would come on top, and then we have two different truths.

The next day we find out why the copy was slow. Perhaps a nightly job was still running.

### Many people say

"We are so close, I would ask for twenty more minutes." In the middle of the night, everybody wants to finish. This is exactly why the rule was written in daylight. Twenty minutes become an hour, and the shop is closed.

### Follow-up

The delay is zero at twenty to two, and you switch. On Tuesday the new database has a serious fault. Can you go back to the old one?

### Follow-up answer

Only if we prepared it. Since the switch, all new orders are only in the new database. So from the first minute after the switch, I send the changes in the other direction, into the old one. Then we can go back with all orders. Without this, going back means losing all orders since the switch, so we must repair forward.

## Q5 · First night in the cloud. The database has the same power and answers each query as quickly as before. But the billing job, which stayed in our own building, now needs three hours instead of forty minutes. Why?

seconds: 150

### Points

- The way between job and database is longer now
- The job sends very many small queries, one after another
- A few milliseconds more, a million times, are hours
- Counts the queries and measures the time of the way
- Moves the job near the database, in the same region
- Better: reads and writes in larger groups

### Good answer

I look at the way between them, not at the database.

Before, the job and the database stood in the same building. A question and its answer needed less than one millisecond on the network. Now every question travels to the cloud and back. Say this takes seven milliseconds more.

One query doesn't feel it. But a billing job often works like this: read one customer, read their contract, read their usage, write one line, next customer. That can be 1.2 million small queries. Seven milliseconds multiplied by 1.2 million is about two hours and twenty minutes. And that is exactly our difference.

The quick repair is to run the job in the cloud, near the database. The better repair is in the code: read a thousand customers with one query, and write a thousand lines together. Then the distance is almost not important.

Before the next move, I would list the programs that talk a lot, and move them on the same night.

### Many people say

"The cloud database is slower, so we take a bigger one." But the question says that each query is as quick as before. A bigger database only waits with more power. The time is lost on the way, not in the machine.

### Follow-up

The job is bought software, and nobody can change its code. It also can't move for three months. What do you do?

### Follow-up answer

I look for a way to give it a database that is near. A read copy in our building can help if it mostly reads, and only the writes travel. I also check if we can run several billing groups at the same time, each with its own customers. And finance knows that the job starts earlier for three months.

## Tips

- Talk about people and programs that use the database before you talk about tools.
- Give a time limit for the decision at night, and say who decides.
- Do one small calculation aloud. Hours for the copy, or milliseconds multiplied by queries.
