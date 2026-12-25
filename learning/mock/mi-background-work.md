---
title: The work that nobody watches
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Manoj
role: Cloud engineer
read: net-aspire, net-aspnetcore, messaging-failures, why-app-service
summary: Where background work should live, a queue in memory, a clean stop, three servers with one job and a small worker that stops the whole app.
---

## Intro

Hi, I am Manoj, a cloud engineer. Users see the web page, but much of the real work happens behind it: letters, pictures, reminders. When it fails, nobody notices for days. So let us talk about the work that nobody watches.

## Q1 · A city office makes three thousand tax letters as PDF files every night. The team wants to put this into the web API as a hosted service, because it is quick to build. Where would you put it?

seconds: 90

### Points

- A hosted service lives and dies with the web app
- Heavy PDF work takes CPU from the users' requests
- A release or restart of the web app stops the job
- A separate job starts, does the work and ends
- A hosted service is good for small, light tasks

### Good answer

I'd put it into its own job that starts at night, makes the letters and ends.

A hosted service runs inside the web app. So it shares everything with it. PDFs need a lot of CPU, and a person who fills in a form at that time gets a slow page. The web app can also hurt the job: if we release the web app at eleven at night, the letters stop in the middle.

With a separate job, for example a scheduled container job, each side has its own life. I can give it more CPU, start it again alone, and see if it was successful.

The price is one more thing to deploy and to watch.

I do use hosted services in a web app for light things, like loading a list of settings every five minutes. My question is: may this work stop at any moment without harm? If yes, it can live there.

### Many people say

"At night there are no users, so it's no problem." Maybe today. But nights are also the time for releases, updates of the machines and scaling down. The CPU is the smaller risk. A job that dies quietly in the middle is the bigger one.

### Follow-up

The letters now need five hours, and soon the night is too short. What do you do?

### Follow-up answer

I cut the work into pieces. The job no longer makes the letters, it only writes three thousand small orders into a queue. Then five workers take them at the same time, and we are done in about one hour. A second gain: if one letter fails, only this one is tried again.

## Q2 · Users upload photos. The API puts each one into a list in memory, answers at once, and a background worker makes the small versions. What can go wrong on a normal day and on a very busy day?

seconds: 120

### Points

- A restart empties the memory, and the photos are lost
- The user has already seen "thank you"
- On busy days the list grows until the memory is full
- A channel with a maximum size makes this visible
- Work that must not be lost needs a stored queue

### Good answer

On a normal day, the danger is a restart. We release a new version, and everything that waits in memory is gone. The user has seen "thank you, upload complete", so nobody will send the photo again.

On a busy day, photos come faster than the worker can handle them. The list has no limit, so it grows until the app runs out of memory. Then we lose all of them at once.

If I stay in memory, I use a channel with a fixed size, for example two hundred. When it is full, the API must decide: wait a little, or say "please try later". That's honest, and the app stays alive.

But for photos of our users, I don't want memory at all. I save the original file first, and then I put a message in a real queue. After that I answer. Now a restart does no harm, and I can add more workers.

Memory is right for work that I may lose, for example counting page views.

### Many people say

"We use Channel, that is the modern way." A channel is a good tool. But it is still memory, so a restart empties it. And if somebody creates it without a limit, it has the same problem on a busy day as the simple list.

### Follow-up

Now every developer needs the API, the worker, a queue and a database on the laptop. New people need two days for it. What do you suggest?

### Follow-up answer

I describe the whole system in code, for example with Aspire. A small project says: this API, this worker, a queue and a database in containers. One command starts everything and passes the addresses to each part. There is also one page with all logs. It's for development and doesn't make the production system safer by itself.

## Q3 · After every release, a few orders stay in the state "in progress" forever. Our worker gets a stop signal and has thirty seconds. What should it do in this time, and what if the time is not enough?

seconds: 150

### Points

- Stops taking new work when the signal comes
- Finishes the current order, or puts it back
- The app and the platform must have fitting time limits
- A sudden crash gives no signal at all
- "In progress" needs an end time, then others take over
- Doing an order twice must be harmless

### Good answer

When the signal comes, the worker does two things. It takes no new order, and it finishes the current one. In .NET, the signal is the stopping token of the background service. I use it for waiting and for fetching the next order. But I don't pass it into the middle of an order that is nearly done.

If one order takes five seconds, thirty are enough. I also check two limits: the .NET host waits some time, and the platform must wait a bit longer before it kills the process.

If an order can take ten minutes, I cut it into steps and save each finished step.

But a clean stop is only half of the answer. A machine can also die without any signal. So the state "in progress" must not be forever. I store with it who works on it and until when, for example five minutes. A living worker extends this time. If it's over, another worker may take the order.

This can mean that a step runs twice. So each step first checks if its result already exists.

### Many people say

"We raise the time to ten minutes, then every order is finished." Now each release takes ten minutes longer, and a crash still leaves orders behind. The time limit helps with polite stops. The end time on the order helps with all of them.

### Follow-up

For the orders that already hang there, a developer wants a script: set all "in progress" back to "new". Do you run it?

### Follow-up answer

Not for all of them. Some are really being worked on now, and some may have a finished payment. I take only those that are older than, say, one hour, and I check for each one which step was done last. Then the script sets them back to this step. First I run it for five orders and look.

## Q4 · A hospital app sends appointment reminders by SMS from a background service. We went from one server to three, and now patients get three messages. The team wants to run the job only on server one. Good idea?

seconds: 150

### Points

- Each server starts its own copy of the service
- If server one is down, nobody gets a reminder
- Servers in the cloud have no fixed number
- A lock lets one server work, but it can run out
- One row per appointment and reminder, with a unique rule
- The row decides who sends, so three servers may run

### Good answer

It stops the triple messages, but I don't like it. When server one is down, no patient gets a reminder, and nobody notices it. And in the cloud, servers come and go. There's often no "server one".

The next idea is a lock: the first server takes it, and the others wait. That's better. But a lock has an end time, because its owner can die. If the owner is only slow, the lock runs out, a second server starts, and we have two messages again.

So I put the safety into the data. There's a table with one row for each appointment and each kind of reminder, with a unique rule. Before a server sends, it must insert the row or mark it as "mine". Only one of the three can succeed. The others go on to the next one, so three servers even share the work. The mark has an end time, or a dead server would block its reminder.

One hole stays: a server can die after sending and before it writes "sent". For a reminder, I would rather send twice than never. For a bill, I would decide in another way.

### Many people say

"We use a distributed lock, then it runs exactly once." The lock makes it rare, not impossible. A long pause of the owner is enough. The strong answer keeps the lock for order and speed, and lets the database decide who sends.

### Follow-up

The SMS provider says: we can remove duplicates, if you give each message an id. What do you use as the id?

### Follow-up answer

Something that is the same on every server and every try: the appointment id, the kind of reminder and the time of the appointment. A random id made at sending doesn't help, because each server makes another one. The time must be in it, so a moved appointment gets a new reminder.

## Q5 · Our cinema API goes down at night. The reason is a small background service that removes old baskets. One basket had broken data. Why does such a small task take the whole API with it?

seconds: 120

### Points

- Both run in the same process
- An unhandled error in a background service stops the host
- This is the default in modern .NET, and on purpose
- Before, the worker died quietly and nobody knew
- Catches errors for each basket, logs, and goes on
- After several failures, puts the broken basket aside

### Good answer

Because it isn't a small task beside the API. It's a part of it.

The broken basket caused an exception, and nobody caught it. In modern .NET, an unhandled exception in a background service stops the whole host, and so the API.

There's a reason. In older versions, the worker simply ended, and the web pages continued. Three weeks later somebody asked why no basket had been removed. A loud stop is better than a quiet one.

There is a setting to ignore such errors. I would not use it, because then we're back in the quiet world.

My repair is in the loop. Each basket gets its own try and catch. If one is broken, I log its id and take the next one. A second catch around the whole round means that a short database problem only skips one round.

And a basket that fails five times gets a mark and is not tried again, or it costs us time every night. A number on the dashboard shows how many are marked.

### Many people say

"Put a try and catch around everything and ignore the error." The API survives, but if the catch is outside the loop, the cleaning ends at the same broken basket each night. All baskets behind it stay forever, and nobody hears about it.

### Follow-up

How do you notice that a background worker is still running, but does nothing anymore?

### Follow-up answer

I let it write the time of its last successful round. An alert asks: is this older than two rounds? That finds all cases: stopped, hanging, or running with errors only. A health check that says "the process is alive" does not find a worker that waits forever for something.

## Tips

- For each background task, say what happens if the machine dies in the middle.
- Don't promise "exactly once". Say how a second run does no harm.
- Name one sign that shows the work was done, not only that the worker is alive.
