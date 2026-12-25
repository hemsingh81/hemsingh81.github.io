---
title: Small functions, big surprises
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Vivek
role: Integration developer
read: arch-serverless, azs-compute, why-functions
summary: Slow first calls, workflows that repeat their steps, a growing queue, and a night job that runs twice.
---

## Intro

Hello, I am Vivek, and I connect systems with each other, often with Azure Functions. Functions are easy to start with. The interesting part comes after the first weeks in production, and that is what I want to talk about. Tell me also when you would not use them.

## Q1 · A city office has three jobs: a PDF for every form that people send, a status page that people open all day, and a report at night. Which of them would you give to Azure Functions, and which not?

seconds: 90

### Points

- The PDF is a good fit: an event, short, nobody waits
- The night report fits, if it is short or can be cut
- The status page is always busy, so it gains little
- People wait for the page, so a slow first call hurts
- Looks at the pattern of the work, not at the fashion

### Good answer

The PDF is the best fit. A form arrives, that is an event. The work is short and nobody waits. Functions grow with many forms and go back to zero.

The night report fits too, with a timer. But I ask how long it runs. If it needs an hour, I cut it into parts, for example one message for each department, or I use a container job.

The status page I would put on App Service or Container Apps. It is busy all day, so it never goes to zero, and I save nothing. And here people wait. A slow first call would be visible to them.

So I ask three questions for every job. Does something start it? Is it short? Does a person wait for it?

The price of Functions is that I give away some control, and testing the whole flow locally is harder. If the office already has an app with free capacity, a small background worker there can also be good enough for the PDFs.

### Many people say

"All three, then everything is the same and it is serverless." One technology is nice for the team. But a page that is busy all day gets the weak side, slow first calls on new instances, and nothing of the strong side, which is going down to zero.

### Follow-up

A new law comes, and everybody sends the form on the last day. You expect a hundred times more PDFs. What do you change?

### Follow-up answer

Probably nothing in the function itself. I check the parts around it: how many connections does the database accept, and how fast is the document store? I set an upper limit for the instances, so the function doesn't press them down. Then some PDFs come one hour later, and I tell people that on the page.

## Q2 · Every morning, the first parent who opens the school app waits eight seconds. After that it is fast all day. The API runs on Azure Functions. What do you do first?

seconds: 120

### Points

- Names it: a cold start after the quiet night
- First measures what happens in these eight seconds
- Often our own start code is the biggest part
- Makes the start light: fewer packages, nothing loaded too early
- Then keeps one or more instances always ready
- Says that ready instances cost money also when idle

### Good answer

This is a cold start. In the night there is no running instance. The first call waits until Azure starts one and loads our code.

But eight seconds is a lot. So first I measure. I look in Application Insights at what happens before the first line of the request. Very often a big part is our own code: it reads ten secrets one by one, builds a large model, or opens connections that this call doesn't even need.

So I make the start light. I load secrets together, and I create heavy things only when they are needed. Suppose we go from eight to three seconds.

Then I decide if three seconds are fine. If not, I keep one instance always ready, for this API only. Not every hosting plan offers this, so I check ours. That costs money the whole night, also when nobody comes. For parents in the morning it is worth it. For a night job I would never pay for it.

### Many people say

"I write a timer that calls the function every five minutes, so it stays warm." It can help a little, but it keeps only one instance warm, and nobody guarantees it. It also hides the real question: why does our own code need so long to start?

### Follow-up

At eight o'clock sharp, five hundred parents open the app in the same minute. You have one instance that is always ready. Is that enough?

### Follow-up answer

Not for all. The ready instance takes the first calls, and the others wait for new instances, which start cold. I know the time, so I raise the number of ready instances shortly before eight and lower it afterwards. And the light start helps here most, because it helps every new instance.

## Q3 · A trip booking runs as a Durable Functions workflow. In the logs, the line "booking started" appears six times for one trip, but the hotel was booked only once. The developer thinks it is a bug. What do you say?

seconds: 150

### Points

- It is normal: the workflow function is replayed after each step
- It reads its history, so finished steps don't run again
- Real work belongs in activities, not into the workflow function
- Workflow code must decide the same way every time
- Clock, random values and direct calls there are dangerous
- An activity can still run twice, so it needs a key

### Good answer

I say: this is how it works. The function that leads the workflow doesn't stay in memory. When it waits for a step, it goes away. When the step is finished, it starts again from the first line. It reads the saved history, and for each finished step it takes the old result. So the log line comes again, but the hotel is not booked again.

There is one important rule from this. The leading function must decide the same way every time. If it reads the clock or a random number directly, or calls an API, the second run can take another path. So it uses the time that the framework gives, and all real work goes into activities.

But I also warn the developer. An activity can run twice in rare cases, for example when it booked the hotel and crashed before it saved the result. So I send the trip number as a key to the hotel service. With the same key, a second call books nothing new.

### Many people say

"Then I put a flag in a static variable, so it runs only once." The flag is lost when another instance continues the workflow. The repeated line isn't the fault. The history is what makes the workflow safe, and we should write the code so that repeating is harmless.

### Follow-up

Tomorrow we release a version with a new step in the middle. Two hundred trips are still open. What can happen?

### Follow-up answer

The open trips replay their old history with the new code. The steps don't match any more, and they fail or do the wrong thing. So I keep the old workflow next to the new one. New trips start with the new version, the old ones finish with the old one, and later I delete it.

## Q4 · Fifty thousand orders wait in a queue. Azure Functions started many instances to help. But now the SQL database is at its limit, and we finish fewer orders per minute than before. What do you do?

seconds: 120

### Points

- The database is the narrow place, not the functions
- Lowers the parallel work: instances times calls per instance
- Fewer workers can finish more orders per minute
- Checks if failed orders come back and add load
- Then makes each order cheaper for the database
- Watches the age of the oldest order, not only the number

### Good answer

I take workers away, although it feels wrong.

The functions see a long queue, so more and more instances start. Each one works on several orders at the same time. If thirty instances take sixteen orders each, that is almost five hundred orders at once in one database. Some fail with a timeout and come back to the queue, so we do the same work twice.

There are two settings: how many instances may start, and how many messages one instance takes at the same time. The database only feels the product of both. I lower it step by step, and I watch how many orders we finish per minute. At some point this number is the best.

Then I look at the work itself. Maybe one missing index or a slow query makes every order expensive. After this repair I can raise the limit again.

And I tell the business how old the oldest order is, and when we will be finished.

### Many people say

"Serverless scales automatically, so I give it a higher limit." The functions do scale, but the database doesn't scale with them. More workers only press harder on the same narrow place. A platform that grows without a limit needs a limit from us.

### Follow-up

Now each order also calls a payment partner, and this partner allows only twenty calls at the same time.

### Follow-up answer

Then I separate this call. It gets its own queue and its own function app with a small limit, so instances times calls per instance stays below twenty. The rest can still run faster. And I still handle the answer "too many requests" with a wait, because a limit by scaling isn't exact in every second.

## Q5 · A timer function creates invoices every night at one o'clock. To be safer, we deployed the same function app to a second region. What happens tonight at one?

seconds: 120

### Points

- Both apps run the timer, so invoices are created twice
- In one app, a lock lets only one instance run it
- Two separate apps normally don't share this lock
- Makes the work safe: one run per date in the database
- Or keeps the second app switched off until it is needed

### Good answer

Tonight both apps create all invoices, and tomorrow customers get two.

This surprises people, because inside one function app it doesn't happen. If the app has five instances, only one of them runs the timer. They use a lock in the storage account of the app. But the second region is a separate app with its own storage, so it has its own lock.

I would repair it at the work, not only at the timer. Before the job starts, it writes a row "invoice run for this date" into the database, and the date must be unique. The second app can't write the row, so it stops. In addition, each invoice has a unique key from customer and billing period.

The simple way is to keep the timer in the second region switched off. But then a person must remember to switch it on in a real failure.

I prefer the first way for invoices. For a job that only cleans old files, running twice does no harm, and I would change nothing.

### Many people say

"Azure takes care that a timer runs only once." That is true for the instances of one app. It isn't true for two apps. "Only once" always needs one common place that both sides ask, and here it is our database.

### Follow-up

We remove the second region. But we have a staging slot next to production, where we test new versions. Are the invoices safe now?

### Follow-up answer

Not yet. A slot is a running app too, so its timer also fires. If it uses the production database, we have the same problem. I switch the timer off in the staging slot with a setting that stays with the slot. And I keep the unique row in the database, because it protects us from the next surprise too.

## Tips

- For every trigger, say what happens when it fires twice.
- Name the narrow place behind the function. The function itself is rarely the limit.
- Say who waits for the result. That decides if a cold start matters.
