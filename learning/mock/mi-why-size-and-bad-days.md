---
title: Ten times more, and one bad day
topic: Performance
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: why-short, why-architecture
summary: Sudden traffic without a reason, a recovery plan that is only paper, sessions that seem repaired, five copies that can't all write, and a very large table.
---

## Intro

Hello, I am Meera. I don't expect that you know every limit by heart. I want to hear how you think when a number suddenly gets big, or when something is gone. Take a moment before each answer, and calculate aloud if you like.

## Q1 · Our site for train times suddenly has ten times more requests. It is a normal Tuesday, and we don't sell more tickets than usual. A colleague is already starting more servers. What do you want to know first, and what do you do?

seconds: 120

### Points

- Asks who sends these requests
- Same ticket sales, so probably not more customers
- It can be a bot or our own retries
- Limits the bot or the bad app version
- Watches the database before more servers come

### Good answer

I want to know who is asking. If people came, we would sell more tickets. We don't. So I think of two others: a bot that copies our timetable, or our own app.

Our own app is the one that people forget. Maybe it got a new version this morning, and it tries each failed call three times. If the service behind it does the same, and the next one too, then one click becomes twenty-seven calls. It looks like success, but it is our own echo.

So I group the requests by address, by app version and by page. That takes some minutes. A bot gets a limit, with the answer 429, "too many requests". A bad app version gets a limit too, and we turn the new function off.

More servers are fine as a bridge. But I look at the database while they start. Each new server opens more connections, and a slow site can become a dead one.

### Many people say

"Autoscale handles this, that's why we have the cloud." It will really start servers, and the bill grows with them. But it can't see the difference between a customer and a loop. If our own retries are the reason, more servers only make room for more retries.

### Follow-up

You were wrong. Heavy snow, all trains are late, and real people look at the times again and again. What do you do now?

### Follow-up answer

Now everybody asks the same question, so one answer can serve all of them. I put the times into a cache for some seconds, best at the edge of the network, near the users. I switch off extras such as maps and offers. Then I add servers. And buying tickets gets its own reserve, so it still works.

## Q2 · Our recovery plan says, "Back within minutes, at most five minutes of lost data." We make a backup every hour, and one person knows how to restore it. Nobody has tried it. Which numbers do we really have, and what do you do?

seconds: 120

### Points

- Lost data can be up to one hour, not five minutes
- It is more if the last backup is broken
- The time to come back is unknown until tested
- Asks the business what an hour really costs
- Changes the copies first, then practises with a clock

### Good answer

We have two wishes on paper and two different numbers in real life.

Lost data: the backup runs each hour. If the server dies one minute before the next one, fifty-nine minutes are gone. If the last backup can't be read, it is nearly two hours. So our real number is one hour or more.

Time: nobody knows it. How long does the restore take with the full size? Does the person answer the phone at night? Until somebody has done it with a clock, "within minutes" is only a hope.

Before I spend money, I go to the business. What does one hour of lost orders cost? Perhaps five minutes are needed for orders, but not for the archive.

For the orders, I'd use a copy that follows all the time. The backups stay, because the copy repeats each wrong delete. Then we write the steps down, and a second person, not the expert, restores a backup. The time that we measure goes into the plan.

### Many people say

"We run the backup every five minutes, then the plan is right." This repairs one of the two numbers, if the backup is ready that fast. The other one doesn't move. We still don't know if the restore works, or how long it takes. And one person still knows the way.

### Follow-up

The board says, "For payments, not one may be lost, even if the whole region is gone." What does this wish cost?

### Follow-up answer

Then each payment must be saved in two regions before we say yes to the customer. The second region is far away, so every payment gets slower. And if the line between the regions is cut, we must stop or break the promise. I'd offer this for payments only. For all other data, a copy some seconds behind is enough.

## Q3 · We went from one server to three. Since then, users are sometimes signed out, and some uploaded files can't be found. A colleague made the load balancer send each user to the same server every time. The complaints stopped. Is it solved?

seconds: 120

### Points

- It is hidden, the state still lives on one server
- When a server goes, its sessions and files go too
- Sessions go to Redis, files to Blob Storage
- All servers share the keys for the login cookies
- Tests it by stopping one server at midday

### Good answer

It is quiet, but it isn't solved.

The session and the files still live on one server. The colleague only made sure that each user comes back to the right one. On the next release, or when a server dies, the sessions are gone. And the files too, and that is worse: a session can be made again, an uploaded contract can't.

So the state must leave the servers. Sessions go to Redis. Files go to Blob Storage. The files that are already on the three disks must be copied there first.

There is one more thing that people often miss in ASP.NET Core. The login cookie is encrypted, and each server can have its own key. Then server two can't read the cookie of server one, and the user is signed out. All servers must share these keys.

Then I switch off the rule in the load balancer and make a test. At midday, I stop one server. If nobody calls, it is solved.

### Many people say

"Sticky sessions are a normal feature, so it's fine." They are, and as a bridge for one week, I'd keep them too. But we bought three servers so that one may fail. With this rule, each failure still hurts a third of our users. So we pay for three and get the safety of one.

### Follow-up

Each server also keeps the price list in its own memory. Must this list move out as well?

### Follow-up answer

No. My question is, "Can the server create it again?" The list comes from the database, so nothing is lost. That is a cache, and it is allowed. After a price change, the three lists can be different for some seconds. On the shop page, that's fine. At the checkout, I read the price from the database.

## Q4 · A trainee asks you, "We can read from five copies of our database. That is great. Why don't we also write to all five, then writing is five times faster?" What do you explain?

seconds: 120

### Points

- Every write must reach all copies anyway
- So more copies bring no more room for writing
- Two people can change the same thing on different copies
- One place must decide who was first
- Splitting the data shares the writes, with a price

### Good answer

It is a good question, so I take a cinema with one free seat.

Reading is easy. Five people ask, "Is the seat free?" Five copies can answer.

Now two people buy it at the same second, one on copy one and one on copy four. Both copies say yes. We have sold one seat twice. So one place must decide who was first, and that is why most relational databases have one writer.

And it wouldn't be faster either. If each copy should have all data, each copy must do every write. A thousand writes a second are a thousand on each of the five. Nobody has less work.

If we really want to share the writes, the copies must stop being copies. We split the data: the cinemas in the north live on server one, the south on server two. Each seat then has one home and one judge. The price is that a report over all cinemas must ask everybody. So we do this last, not first.

### Many people say

"It works, there are databases with several writers." This is true, they exist. But each of them needs a rule for the case of the last seat: somebody wins, and somebody's write is thrown away or refused. The trainee should hear about this rule before hearing the name of the product.

### Follow-up

On a voting evening, forty thousand votes come within one minute. The database can save two hundred a second. Does a queue in front of it help?

### Follow-up answer

Yes, because the rush is short. The queue takes all votes, and the database needs two hundred seconds for them, a bit more than three minutes. If the show can wait, that's fine. But the queue doesn't make writing faster. If so many votes came all day, it would only grow. Then I save many votes in one step.

## Q5 · A parcel company has a table with six hundred million rows. The director has heard this number and says, "No SQL database can do that. We need NoSQL." What do you want to know before you agree?

seconds: 150

### Points

- The number of rows alone is no problem
- An index finds one parcel with a few steps
- Asks which queries must touch very many rows
- Totals go into a summary, old months move out
- NoSQL only if nearly all access is by one key

### Good answer

I want to know what people ask this table. The number alone doesn't frighten me.

An index is like a tree. To find one parcel, the database goes down a few levels. With a hundred times more rows, the tree gets perhaps one or two levels higher. So "where is parcel 88?" is quick today, and it will be quick with two billion rows.

Trouble comes from questions that touch many rows. "How many parcels were late this year?" reads millions of them. For this I keep a small table with one row for each day.

Then I ask how old the rows are. If nobody needs parcels from four years ago, I store the table in monthly parts, and old months move to cheap storage.

NoSQL is right if nearly every access is "give me this one parcel", very often, with nearly no reports. But then joins and free questions become hard, and the director likes reports. So first I'd repair the three slowest queries.

### Many people say

"Then we split it over several servers, that scales." It can be right one day, if one server can't take all the writes. But this step makes joins, reports and backups harder for ever. The director told us a number of rows. Nobody has told us yet that something is slow.

### Follow-up

One thing is really slow. People click through the list of parcels, and page eight thousand needs half a minute, although an index exists. Why?

### Follow-up answer

Because the database counts from the beginning. To show page eight thousand, it reads all pages before it. So I don't ask for a page number. I ask for the next fifty parcels after the last one on the screen, and the index jumps there directly. And I offer a search. Nobody clicks so often for fun.

## Tips

- For a big number, ask who or what creates it.
- Say the real number, not the one from the plan, and how you would measure it.
- Copies help reading. For writing, somebody must decide who was first.
