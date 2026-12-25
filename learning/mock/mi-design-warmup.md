---
title: System design warm-up
topic: System design
level: Junior
minutes: 25
interviewer: Anjali
role: Senior developer
read: sd-scaling, sd-load-balancing, sd-interview-framework, sd-numbers, why-architecture
summary: How to start a design, what stateless means, and why more servers do not always help.
---

## Intro

Hi, I am Anjali, a senior developer here. Today we will talk about the basics of system design, so there is no big drawing to make. Please think aloud, because I am more interested in your reasons than in a perfect answer.

## Q1 · I ask you to design a food ordering app. What do you do in the first five minutes?

seconds: 90

### Points

- Asks questions before drawing any boxes
- Picks two or three main features and leaves the rest out
- Asks how many users and orders, and when the peak is
- Asks what matters most: speed, correct data, or always being available
- Repeats the scope back and gets agreement before designing

### Good answer

I do not draw anything yet. First I ask questions. Who uses it: customers, restaurants, delivery people? Then I pick two or three main features. For example, see a menu, place an order, and follow the order. I say clearly that reviews and offers are out for now.

Next I ask for numbers. How many users, how many orders in a day, and when is the peak? Say one lakh orders a day, and half of them come in two hours at dinner. That is about seven orders each second, so orders are not a very big load. Many more people only look at menus.

Then I ask what matters most. An order must never be lost, but a menu can be one minute old. At the end I repeat the scope in two sentences and ask, "Is this what you want?" Only then I start to draw.

### Many people say
"I take microservices: one for orders, one for restaurants, one for payment, and Kafka between them." Maybe the design ends like this. But after five minutes, the interviewer says, "It is for one city with twenty restaurants." Now the drawing is much too big, and the candidate must defend it or start again.

### Follow-up

What if I refuse to give you any numbers?

### Follow-up answer

Then I make my own assumptions and say them aloud. For example, "I will assume one million users and ten percent active each day." I write them where you can see them. If you disagree, you can correct me early, and my design still has a clear base.

## Q2 · What does it mean that a web server is stateless, and why do we care?

seconds: 90

### Points

- Stateless means the server keeps no user data between two requests
- Any server can then answer any request
- Servers can be added, removed or restarted without losing users
- The state moves to a shared place, like a database or Redis
- Gives an example of state in memory that causes a problem

### Good answer

A stateless server does not remember the user between two requests. Everything it needs comes with the request, or from a shared place like a database.

We care because then any server can answer any request. If traffic grows, I add two more servers and they are useful at once. If one server crashes, the next request goes to another server and the user notices nothing.

Here is a bad example. We keep the shopping cart in the memory of server one. The next request goes to server two, and the cart is empty. Or we release a new version, server one restarts, and all carts are gone.

So I move the cart to a shared store, for example Redis or the database. The state still exists. It just does not live inside the web server. The same is true for uploaded files: I put them in blob storage, not on the local disk.

### Many people say
"Stateless means that we use a token and no session." A token really helps, because the login no longer sits in the memory of one server. But it moves only the login. A cart in memory, a file on the local disk or a list of running jobs still ties the user to one server.

### Follow-up

Could we just send each user to the same server every time?

### Follow-up answer

Yes, that is called a sticky session, and it works for a while. But the load can become uneven, and when that server dies its users lose their data. I use it only as a short-term step, and I move the state out later.

## Q3 · How does a load balancer choose a server, and how does it know that one is broken?

seconds: 90

### Points

- A load balancer spreads requests over several servers
- Names round robin: each server gets the next request in turn
- Names least connections: the least busy server gets the next request
- A health check calls every server again and again
- A server that fails several checks gets no traffic until it is well again

### Good answer

A load balancer stands in front of the servers and spreads the requests over them. The simplest way is round robin: server one, server two, server three, and then again from the start. This is fine when all requests cost about the same.

If some requests are slow, I prefer least connections. The next request goes to the server that has the fewest open requests now.

To find a broken server, it uses a health check. Every few seconds it calls a small address on each server, for example slash health. If a server fails, say, three times in a row, the load balancer stops sending traffic to it. When the check passes again, the server comes back.

I ask for several failures, not one, because a single slow answer can happen to a healthy server. The load balancer itself must also not be a single point of failure. A cloud load balancer normally runs on more than one machine for us.

### Many people say
"It sends the request to the server with the lowest CPU." Some products can do this, but the usual methods take turns or count open requests. And low CPU doesn't mean "free". A server that waits for a slow database has a quiet CPU and many open requests. How to find a broken server is also still open.

### Follow-up

What happens to requests that are running on a server when we take it out for a release?

### Follow-up answer

We drain it first. The load balancer sends no new requests, but the running ones get some time to finish, for example thirty seconds. Then we stop the server. Without this, users see errors in every release.

## Q4 · Our shop runs on one server. Tomorrow evening a TV show will talk about us, and we expect ten times the traffic. What do you do today?

seconds: 120

### Points

- Accepts that one day is too short to rebuild the system
- Runs a quick load test to find what breaks first
- Moves to a bigger server or database for the event
- Puts images and public pages on a CDN or in a cache
- Turns off heavy features that are not needed, like reports
- Watches the system live and has a simple backup page ready

### Good answer

I have one day, so I do not rebuild anything. I look for safe, simple steps.

First I run a short load test on a copy of the system, to see what breaks first. Is it the CPU, the memory or the database?

Then I buy time with a bigger machine. In the cloud I can move to a larger server and a larger database today, and go back next week.

Next I take work away from the server. Images, scripts and the public home page go to a CDN, which is a network of servers close to the users. TV visitors mostly look at the same few pages, so this helps a lot.

I also turn off heavy things for the evening, like big reports and night jobs.

Finally, I watch CPU, errors and response time during the show. I prepare a simple "please try again in a few minutes" page in case we still get too much. I test the whole plan today, not tomorrow evening.

### Many people say
"I switch on autoscaling, then the cloud solves it." For the future, it is a good direction. But this shop has never run on two servers, and today isn't the day to find out what breaks then. New servers also need some minutes to start, and TV viewers all come in the same minute.

### Follow-up

And what do you do next week, after the show?

### Follow-up answer

I look at what was close to breaking. Then I remove the single server: the state goes to a shared store, two or more web servers stand behind a load balancer, and scaling becomes automatic. I also go back to the smaller sizes, so we do not pay for empty machines.

## Q5 · We went from four web servers to eight, but the site is not faster. How is that possible?

seconds: 120

### Points

- More servers help only when the web servers were the bottleneck
- The database, shared by all servers, is a likely limit
- More servers open more database connections and can make it worse
- One slow request stays slow, even on an idle server
- Measures where the time goes before adding anything else

### Good answer

It is very possible. More web servers help only if the web servers were the slow part.

In most systems all web servers share one database. If the database is busy, eight servers only wait for it together. It can even get worse, because eight servers open twice as many database connections.

There is a second reason. More servers give more capacity, which means more users at the same time. They do not make one request faster. If one page runs forty database queries and needs two seconds, it still needs two seconds on an empty server.

So before I add anything, I measure. I follow one slow request and see where the time goes. For example, I find that 1.8 of the 2 seconds are in one query without an index. I add the index, and perhaps then four servers are enough again.

The rule I use is simple: find the narrowest place, repair it, and measure again.

### Many people say
"Then the load balancer is wrong, and the new servers get no traffic." This can happen, and it is checked in one minute. But the answer still believes that the web servers were the problem. If the first four were almost sleeping before, even a perfect load balancer can't make the site faster.

### Follow-up

Which numbers would you look at first?

### Follow-up answer

CPU of the web servers and of the database, the number of open database connections, and the slowest queries. If web CPU is at twenty percent and database CPU is at ninety-five percent, the answer is already clear. Then a trace of one slow request shows the exact place.

## Tips

- Say your assumptions aloud. A wrong assumption that the interviewer can hear is easy to correct.
- Start with the simplest design that works, and add a part only when you can say which problem it solves.
- Use small numbers in your examples. "Seven orders a second" is better than "a lot of traffic".
