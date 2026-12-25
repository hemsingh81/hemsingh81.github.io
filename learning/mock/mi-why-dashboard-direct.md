---
title: The finance dashboard, asked directly
topic: Data
level: Senior
minutes: 25
interviewer: Amit
role: Senior developer
read: why-scenarios, db-execution-plans
summary: A page that got slow without a change, customers who wait while others don't, 25 seconds that nobody measured, free dates, and a switch to a new table.
---

## Intro

Hello, I am Amit. I look after a dashboard for finance, and in the last months nearly everything happened to it. I will give you five of these days. Tell me what you look at first, and please don't begin with a bigger server.

## Q1 · Since Monday, our finance dashboard needs eight seconds. Last week it was two. Nobody changed the code. In these eight seconds, the database CPU is almost sleeping. A colleague wants a bigger server. What does the sleeping CPU tell you, and what do you check?

seconds: 120

### Points

- The query isn't working hard, it is waiting
- More CPU doesn't make waiting shorter
- Looks at what it waits for: locks or disk
- Asks what is new since Monday
- Compares the old and the new plan in Query Store

### Good answer

The query is probably not calculating, but waiting. I check this first: its own CPU time must be small against the eight seconds, because one busy core also looks quiet on a large server. Then a bigger server waits just as long.

Next, I look at what it waits for. If it is a lock, somebody else is writing to the same rows. If it is the disk, the query perhaps reads much more than before.

Then I ask the simple question: what is new since Monday? A new export job, a new report, a much longer period that users choose.

Let me say an import holds its locks for seconds, again and again. Then I make its transactions shorter. Or our readers use the last saved version of the rows, so they don't have to wait for writers.

If the waits show nothing, I open Query Store. It keeps old plans, so I can see if the database has chosen another way to the data.

### Many people say

"The data has grown, so it takes longer." Data grows a little every day, and the page would get slower little by little. From two to eight seconds in one weekend is a jump. A jump has a cause with a date, and I should look for this date.

### Follow-up

Now the other case: since Monday the CPU is high, and Query Store shows a new plan for the same query. What do you do in the next ten minutes?

### Follow-up answer

I force the old plan, because it was good last week. This takes a minute, and finance can work. But it is first aid. Then I look for the reason: old statistics, or a first call with a very unusual customer. I write down that the plan is forced, or nobody remembers it next year.

## Q2 · Our wholesale order list opens at once for small shops. A hotel chain with three hundred thousand orders waits nine seconds. After a restart, small shops are sometimes slow too. Same query, and the customer has an index. Why, and what do you change?

seconds: 150

### Points

- The index finds the rows, other columns need extra steps
- Hundreds of thousands of extra steps are slow
- The plan is made for the first customer and kept
- After a restart, another customer can be the first
- Shows only the newest fifty orders, with a fitting index

### Good answer

I see two things together.

First, the index knows the customer, but it doesn't hold all columns of the list. So for each order, the database takes an extra step into the table. Forty steps for a small shop are nothing. Three hundred thousand steps for the hotel chain are slow.

Second, the restart. The database makes a plan for the first customer who comes, and it keeps this plan for all the others. This is called parameter sniffing. If a small shop comes first, the plan is good for small ones. If the hotel chain comes first, the plan may read the whole table, and then a small shop waits too.

I could tune this, but I'd rather change the question. No person reads three hundred thousand orders. So the page shows the newest fifty. The index has the customer first, then the date, and it includes the columns that we show.

Now each customer costs fifty rows, large or small. And it doesn't matter who comes first.

### Many people say

"The index is damaged, I rebuild it." After that it is often faster, and this is the trap. The rebuild also refreshes the statistics, and the database makes a new plan. So we repaired it by chance. One day the wrong customer comes first again, and we are back at the beginning.

### Follow-up

The accountant of the hotel chain calls: "But I really need all orders of the year, for my own system." What do you give them?

### Follow-up answer

A different way, not a longer page. They press "export", and a job in the background writes a file. When it is ready, they get a link. It may take a minute, because nobody sits in front of it. It can also read from a copy of the database. So the small shops don't feel it.

## Q3 · Our monitoring says each payment is processed in two seconds. The finance head points at the screen: the newest payment there is twenty-five seconds old. "Your monitoring is lying." Who is right, and how do you find and shorten the lost time?

seconds: 120

### Points

- Both are right, they measure different things
- Two seconds is only one part of the way
- Measures from the saved payment to the screen
- Writes down a time at each station
- Repairs the largest gap first

### Good answer

Both are right. The monitoring measures my worker. The finance head measures the whole way, and only this counts for a user.

So I write down the time at each station: payment saved, message sent, total written, value in the cache, number on the screen. Then I look at the gaps.

I expect something like this. A small program looks for new payments only every eight seconds. The worker needs two. The cache keeps the old total for five. And the page asks for new numbers every ten seconds. In a bad case, that is eight plus two plus five plus ten, so twenty-five.

It is interesting that no part is broken. Each one waits only a little, and somebody found each wait reasonable.

I begin with the largest one, the page that asks every ten seconds. I also change what we measure: the age of the newest payment on the screen. And the screen shows "as of 14:10", so nobody has to guess.

### Many people say

"We make the worker faster." It is the part that we can see best, so everybody starts there. But if I bring the worker from two seconds to one, the finance head sees twenty-four and not twenty-five. The measurement led us to the wrong place.

### Follow-up

Three in the morning, the screen says, "Newest payment forty minutes ago." Is something broken, or does nobody buy at this hour?

### Follow-up answer

With this number alone, I can't know it. So I send a test payment of zero rupees through the whole way each minute. If it arrives, the way is fine, and the shop is only quiet. If it doesn't, an alert goes out, also at three. In the reports, I leave these test rows out.

## Q4 · Our totals are stored for each month. Now finance wants to choose any two dates. A developer says, "Then the summary table is useless. We must read all ninety million payments each time." Do you agree?

seconds: 120

### Points

- Keeps the summary, but one row for each day
- Any period is then a sum of days
- Months stay useful for very long periods
- Fixes the time zone of a day when writing
- Uses "before the next day" as the upper end

### Good answer

No. The summary isn't useless. Its pieces are too big.

Finance chooses dates, so the smallest piece is a day. I store one row for each shop and day. Then every period is only a sum of days. A whole year for one shop is 365 small rows, and the database adds them up in milliseconds. If somebody wants ten years for all shops, I can keep the months too, and read only the two ends from the days.

The difficult part is: what is a day? A payment at two in the morning in India belongs to the first of March. But in UTC, the world time, it is still February. So we decide the time zone once and write the business date into the row when the payment is saved.

And at the end of the period, I write "before the next day". If I write "until the 15th", the database may stop at the beginning of this day. Then a whole day is missing.

### Many people say

"We put the most popular periods into a cache." For "last month", this works. But with free dates, there are thousands of possible pairs, and nearly every request is a new one. The cache is mostly empty when somebody asks. Smaller pieces solve it for all pairs.

### Follow-up

On the same page, finance also wants the number of different customers in the period. Can you add up the days for this too?

### Follow-up answer

No. A customer who buys on Monday and on Tuesday is counted on both days, but is one person. So I can't add up. I need a second small table with one row for each customer and day, and I count the different customers in it. It is larger, but still smaller than all payments. Averages have the same trap.

## Q5 · We rebuilt all totals in a new table and checked them. Every number is right. The plan for tomorrow at noon: rename the tables, delete the old one, finished. What can still go wrong, and what do you change?

seconds: 150

### Points

- Payments that arrive during the switch can be missing
- The worker writes into both tables until later
- The switch can wait behind a long report
- The cache still holds totals from the old table
- Keeps the old table for a way back

### Good answer

The numbers are right today. The plan forgets tomorrow at noon.

First, new payments don't stop. If the worker knows only the old table, a payment at one minute to twelve is missing in the new one. So before the switch, the worker writes each payment into both tables.

Second, the switch itself. The dashboard should read a view, and I only change the view. This needs a very short lock. But if a long report is running, my change waits, and all new readers wait behind me. So I give it three seconds. If it doesn't work, it stops, and I try again.

Third, the cache. It may still show totals from the old table. I use new names for the keys.

And I don't delete anything. The old table gets all payments for one more week. If somebody finds a mistake on Wednesday, I change the view back, and we have lost nothing.

A deleted table is the only step in this plan that I can't take back.

### Many people say

"We take the dashboard offline for one hour." For a small internal tool this can be the best answer, really. But payments go on in this hour, so the problem with the missing ones stays. The break hides the screen, it doesn't stop the money.

### Follow-up

Ten minutes after the switch, all numbers are correct. But the page now needs four seconds, and before it was one. What do you do?

### Follow-up answer

I compare the plan of the new query with the old one. Usually an index is missing, or the statistics are from the time when the new table was nearly empty. Perhaps the cache is still cold. If I don't know it after some minutes, I change the view back. Both tables are complete, so I can search without pressure.

## Tips

- Ask first if the database is working or waiting.
- Measure from the event to the eye of the user, not only your own part.
- Before each change, say how you would come back from it.
