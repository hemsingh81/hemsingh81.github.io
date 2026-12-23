---
title: The nine-second mystery
topic: Performance
level: Senior
minutes: 30
interviewer: Deepak
role: Test engineer
read: perf-m01, sre-pillars, sd-numbers
summary: One story in five steps, from one slow request in a hundred to the real reason and the proof that it is gone.
---

## Intro

Hi, I am Deepak, I test performance. Today we have one story: a city office, where people book an appointment online. Something is slow, and after each answer I give you one more piece of news. Take your time, a good hunt starts slowly.

## Q1 · One request in a hundred takes nine seconds. The rest are fast. The manager says, "Ninety-nine percent are good, so it is a small problem." One page of our site sends thirty requests. What do you answer?

seconds: 120

### Points

- A person feels the whole page, not one request
- With thirty requests, about one page in four has a slow one
- It asks if the page really waits for each request
- Five pages for one booking make it even worse
- Then asks who is affected: always the same people or all

### Good answer

I say: for the servers it is one percent, for the people it is much more.

Let us calculate. A page sends thirty requests. The chance that all thirty are fast is 0.99, thirty times multiplied. This gives about 74 percent. So about one page in four has a request of nine seconds. For a booking, a person opens perhaps five pages. Then most people meet it at least once.

This calculation has a condition. It is true if the slow requests are spread by chance. Perhaps they all hit the same few people, or come at the same time. Then fewer pages are touched, but these people suffer much more. So I check this first.

I also look at which requests the page waits for. If a small picture in the footer is slow, nobody cares. If the list of free times is slow, the page is useless.

So I would tell the manager one sentence: "Perhaps every fourth page is broken for our citizens."

### Many people say

"One percent is normal, every system has some slow requests." Some are always slower, that is true. But nine seconds against a normal time of 40 milliseconds is not "a bit slower". Something special happens there, and it can be found.

### Follow-up

A developer wants to join the thirty requests into one big request. "Then we have the problem only once per page." Is this a good idea?

### Follow-up answer

Fewer requests can help the page. But it doesn't remove the reason. If the big request does the same thirty steps inside, the nine seconds are inside too, and now everything waits for them. I would keep the idea for later. First I want to know what these nine seconds are.

## Q2 · We drew all slow requests in one picture. They all take between 9.0 and 9.2 seconds. Between one second and nine seconds, there is nothing at all. What does this strange picture tell you?

seconds: 120

### Points

- Real overload gives many different times, not one fixed time
- A fixed time looks like a number in a setting
- Thinks of a time limit together with a second and third try
- For example 4 seconds, short wait, 4 seconds, short wait, then success
- Looks for these settings, also in libraries and proxies

### Good answer

This is the best clue so far. If a system has too much work, the times are spread: two seconds, five, eleven. Here nobody is working for nine seconds. Somebody is waiting, and a clock decides when the waiting ends.

So I look for a number in a setting. It is not always nine. I try to build nine from smaller parts. For example: a time limit of four seconds, half a second of waiting, a second try with four seconds, again half a second. Together this is nine. Then the third try works at once, in some milliseconds. That also explains why nobody saw an error.

I search all places with a time limit: our code, the HTTP client, the database driver, the proxy. Many libraries try again by themselves, and it isn't written in our code.

And I learn something for later: a hidden second try should always write a log line. We were blind because it worked in the end.

### Many people say

"Nine seconds is long, so I look for slow queries in the database." It is a normal first idea. But a slow query is sometimes six and sometimes twelve seconds. The empty space between one and nine seconds says that we search for a clock.

### Follow-up

Suppose the picture was different, and the slow ones were spread from two to twenty seconds. Where would you start then?

### Follow-up answer

Then I think of waiting in a queue or of very different work. I compare slow and fast requests: the same user, the same server, the same minute, the same size of data? If they come together in time, something shared is full, like a pool or a lock. If they belong to a few users, those probably have much more data.

## Q3 · You were right. Our app tries a database call up to three times, with four seconds each. But the database team says, "We answered everything in twenty milliseconds. It is not us." Both sides show you their logs. Who is right?

seconds: 150

### Points

- Both can be right, they measure at different places
- A database can only log what has reached it
- So the first two tries probably never arrived there
- Counts: tries sent by the app against queries received
- Looks at the way between: pool, connection, firewall, network

### Good answer

I believe both. The app starts its clock when it sends the call. The database starts its clock when the query arrives. If the query never arrives, the database has nothing to write down. Its log is clean and true.

So the first two tries were lost on the way. I want to prove it with counting. For one slow request, the app says three tries. If the database has seen only one, the other two disappeared between them.

Then I look at what is in between. The app takes a connection from its pool, sends the query, it goes through a firewall and the network. I make each step visible in the trace: waiting for a connection, opening one, sending, getting the answer.

Say we see: a connection was there at once, the query was sent, and then silence. So it is not a pool that is too small. The connection itself is dead, but the pool doesn't know it.

### Many people say

"The database team only looks at its own dashboard, they should check again." This makes a fight and brings no new fact. A better answer finds one measurement that both teams accept, like counting the same request on both sides.

### Follow-up

You have no tracing in this app, and you can't add it this week. How do you get the same proof?

### Follow-up answer

I add one log line per try, with a request number, the number of the try, and the time. If I can put the request number as a comment into the SQL text, I can also search for it in the database log. If not, I use exact times and look at one quiet minute. Ten slow requests are enough.

## Q4 · New facts. It happens only after more than five quiet minutes, when our pool holds just two open connections. And last month, a new firewall was put between the app and the database. What is the story now, and what do you change today?

seconds: 180

### Points

- The firewall forgets quiet connections and tells nobody
- The pool still thinks that they are good
- The first two tries take the two dead connections, the third opens a new one
- Today: the pool closes quiet connections before five minutes
- Later: a shorter time limit and an agreement with the network team

### Good answer

A firewall keeps a list of open connections. If one is quiet for five minutes, this firewall removes it from the list and says nothing. Our pool still has the connection and thinks it is fine.

A request comes, takes this connection and sends a query. The firewall throws it away without an answer. The app waits four seconds. Then it tries again, and here is the sad part: it takes the second connection from the pool, and this one is dead too. Now the pool is empty. The third try opens a new connection and works. That's why it is always nine seconds.

Today I change one setting: the pool closes a connection when it was quiet for, let us say, two minutes. Or it sends a small sign of life every minute.

This week, I make the time limit shorter. If a normal answer takes 20 milliseconds, four seconds is too much for this kind of query.

Then I sit with the network team. They did nothing wrong, but nobody told us about the five minutes. This number belongs in our documents.

### Many people say

"I restart the app every night, then all connections are new." It would help for five minutes. After the first quiet time, the connections are dead again. A restart that helps for a short time is a clue, and not a repair.

### Follow-up

Before your repair, a colleague had doubled the number of servers, "to make it faster". What do you think happened to the nine seconds?

### Follow-up answer

It probably got worse. The same traffic is now spread over double the servers, so each connection is quiet for longer, and more of them die. It is a strange thing: the problem is biggest when we have little work. This also explains why no load test found it. Under load, no connection rests for five minutes.

## Q5 · The repair is live, and all slow requests are gone. In the old reports, the average was 130 milliseconds, and nobody was worried. Which number would have warned us on the first day?

seconds: 150

### Points

- The average hides them: ninety-nine fast ones cover one slow one
- Counts the share of requests that are slower than one second
- p99 alone is not safe, here it is exactly at the border
- Looks at the full spread, and at the maximum
- Also counts second tries and has an alert for them

### Good answer

Let us see how the average hides it. Ninety-nine requests take 40 milliseconds and one takes nine seconds. The average is about 130.

Many people now say "p99", the time under which 99 percent of the requests are. Here this is a trap. Our problem is one percent, so it is exactly at the border. On Monday p99 shows 40 milliseconds, on Tuesday nine seconds.

I like a simpler number: how many requests in a hundred were slower than one second? The answer is one, and it should be nearly zero. Everybody understands it, also the manager. And I can put an alert on it.

Next to it I want a picture of all times. The empty space between one and nine seconds would have been visible on day one.

And the best warning is another one: the number of second tries. It went up on the day of the new firewall. That is the shortest way from the sign to the reason.

### Many people say

"We need more dashboards." Probably there were enough. The values were there, but in a form that hides the rare case. One right number with an alert is better than twenty graphs that nobody opens.

### Follow-up

We have twenty servers. Each one sends its own p99, and the dashboard shows the average of these twenty numbers. Is this a good number?

### Follow-up answer

No, an average of p99 values is not the p99 of all users. A server with ten requests counts as much as one with ten thousand. And one bad server disappears between nineteen good ones. Each server should send counts for time ranges. These counts can be added, and then I calculate one p99 for all.

## Tips

- Draw the times first. A fixed number means a clock, and spread numbers mean a queue or different work.
- When two teams both say "not us", look at the space between them and count on both sides.
- Finish the story: say how you prove that it is gone, and which signal will warn you next time.
