---
title: Two seconds that nobody can explain
topic: Operations
level: Senior
minutes: 25
interviewer: Suresh
role: On-call lead, SRE
read: sre-otel, sre-async-tracing, sre-pillars
summary: Log lines that help at night, traces through a queue, what to keep and what to drop, and names of patients in the logs.
---

## Intro

Hi, I am Suresh, and I lead the on-call group. We collect a lot of logs and traces, and in the middle of the night they still don't always help. I would like to hear how you make them useful.

## Q1 · It is three in the morning, and the only log line says "Payment failed, unknown error". What should the line say, so that I don't have to wake the developer?

seconds: 90

### Points

- What the program tried to do, and for which order
- Which system answered, with its code and the waiting time
- What happens next: a new try, or finally failed
- The trace id, to find all other lines of this request
- Fields with fixed names, not only a sentence
- No card number, password or full request body

### Good answer

A good line answers three questions: what did we try, what went wrong, and what happens now.

For example: "Payment for order 8812 failed. The bank partner didn't answer in five seconds. Try two of three, next try in ten seconds." Now you know that it is the partner, that it is a timeout, and that you can wait.

The last part is the one that most logs don't have. At three in the morning, my real question is: must I do something? A failed first try that repairs itself is only a warning. A payment that is finally lost is an error.

I write the values as separate fields: order id, partner, time, number of the try, trace id. So I can count: are all failures from one partner? A plain sentence can only be read, but fields can be counted.

Card numbers, passwords and the complete request must not be in the line. With the order id, an allowed person can look up the rest.

### Many people say

"We should log more, every step and the full request." Then the important line is hidden between thousands of others, the bill grows, and private data gets into the logs. One good line at the place of the decision is better than fifty small ones.

### Follow-up

The same failure happens forty thousand times in ten minutes. Do you want forty thousand such lines?

### Follow-up answer

No. The number comes from a metric, which costs the same for one or for forty thousand failures. From the logs, I need the first few examples and then a small part, for example one in a hundred. But a finally lost payment I always log, because every one of them needs a repair.

## Q2 · Every night, one job takes eight hundred hotel bookings from a queue and sends them to a partner in one file. In the traces, to which guest's booking does this job belong?

seconds: 120

### Points

- To none of them alone: the job gets its own trace
- The job's trace has links to all the bookings
- Parent and child is for one cause and one effect
- The trace context must travel inside each message
- One huge trace would be unreadable and wrong in time
- From a booking, support can find the job, and back

### Good answer

To none of them alone. The job has eight hundred causes, and in a trace a step can have only one parent.

If I choose the first booking as parent, the other seven hundred ninety-nine lose their way. If I put everything into one trace, I get a picture that nobody can read. And a booking from noon would look as if it took twelve hours.

So the job starts its own trace. It then gets links to the bookings. A link says: this belongs together, but it isn't my parent. OpenTelemetry has exactly this, called span links.

For this, each message must carry the trace context, a small text with the id of the trace. The service that puts the booking into the queue writes it into the message. The job reads it. If not, the trace ends at the queue.

I also save the job's id with each booking. When a guest calls, support opens the booking and sees in which file it went out.

### Many people say

"The trace id goes through automatically, the library does it." For normal web calls this is mostly true. With queues, it depends on the library and on the settings. And a batch with many parents needs a decision, no library can guess it well.

### Follow-up

Now we change it. Each booking is sent alone, two seconds after it arrives. Do you still use links?

### Follow-up answer

No, then I use parent and child. One booking causes one send, and it comes soon. The guest's trace shows the full way, including the time in the queue. Links are for many-to-one, or when the work comes hours later and would make the first trace useless.

## Q3 · To save money, we keep one percent of all traces. Yesterday a customer's order failed, and its trace is not there. The team wants to keep everything now. What do you propose?

seconds: 150

### Points

- Keep all errors and slow requests, and few normal ones
- Decide at the end of the trace, not at the start
- All parts of a trace must reach the same collector
- Count requests before anything is thrown away
- A small service with little traffic can keep everything
- The price is more memory and one more system to run

### Good answer

I would not keep everything. I would choose better.

Today we decide by chance at the start of a request. At this moment nobody knows if it will fail. So we throw away ninety-nine of a hundred failures, and these are the ones we need.

I move the decision to the end. A collector holds the parts of a trace for some seconds. Then it looks at the result. Error: keep. Slower than two seconds: keep. A normal request: keep one in a hundred, so we know what normal looks like.

There is one difficulty that surprises teams. With several collectors, the parts of one trace can land on different ones, and then nobody sees the full picture. So all parts with the same trace id must go to the same collector.

Also, we count requests and errors before we throw anything away.

The price is memory in the collectors, and a system that must be watched. For a small service with little traffic, I would really keep everything.

### Many people say

"Then we keep ten percent." It costs ten times more, and nine of ten failures are still missing. The problem is not the size of the part. The problem is that the decision comes before we know what happened.

### Follow-up

A big customer says: something is strange in my orders, but there is no error and nothing is slow. How do you get their traces?

### Follow-up answer

I add a rule for a limited time: keep all the traces of this customer for the next two days. The customer number is a field on the trace, so the collector can see it. For yesterday it is too late, there I use the logs and the order history. And the rule gets an end date.

## Q4 · In our hospital portal, a tester finds names and phone numbers of patients in the logs. Forty people and one outside company can read them. What do you do?

seconds: 150

### Points

- Stops the leak at its source with a quick change
- Closes the access to these logs for most people today
- Informs the privacy officer, and doesn't decide alone
- Finds all copies: exports, backups, tools of the outside company
- Finds out since when, and who opened the logs
- Later logs only allowed fields, not everything except bad ones

### Good answer

I treat it as an incident, not as a small bug.

First I stop new data. We switch off the line that writes the patient record. At the same time, I close these logs for most people, and also for the outside company.

Then I call the person who is responsible for privacy. It is not my decision if we must inform somebody. They need facts from me: which fields, since when, who opened the logs. So I save the access list before anything is deleted.

Next, I look for copies: a second tool, a monthly export, a ticket with a screenshot. We delete them everywhere, in agreement with the privacy person.

For the future, I don't like a list of forbidden words. Somebody adds a new field, "contact person", and the list doesn't know it. I turn it around. Only fields that we have allowed may be written. In our pipeline, a test sends a patient with a very special name and then searches the logs for it.

### Many people say

"We mask the names with a search pattern, then it is solved." A pattern can find phone numbers, but it can't know every name. And it changes only new lines. The old ones, the copies and the question who has read them stay open.

### Follow-up

The support team says: without the name, we can't find a patient's problem in the logs. What do you give them?

### Follow-up answer

An internal number. Support opens the patient in the portal, where access is checked and written down. There they see the number, and with it they search the logs. The number should mean nothing outside our system. So the logs stay useful, and nobody finds a name by accident.

## Q5 · Service A says: my call to service B took two seconds. Service B says: I needed only one tenth of a second. Both show you their trace, and both teams say, it is not us. Where are the two seconds?

seconds: 120

### Points

- Both can be right, the time is between them
- A may wait for a free connection before it sends
- B may let the request wait before its code starts
- A gateway or proxy in the middle also takes time
- Compares durations, because clocks of two servers can differ
- Measures the waiting places, and doesn't ask who is guilty

### Good answer

Both are right. A measures from "I want to call" until "I have the answer". B measures only its own work. The two seconds are in the gap, and nobody looks there.

I see three places. First, inside A. If all connections to B are busy, the request waits in A before it leaves. A's trace still counts this time.

Second, between them: name lookup, a new secure connection, a gateway, or a big answer over a slow network.

Third, at the door of B. The request has arrived, but all threads are busy. B's measurement starts only when its code starts. So B honestly says, one tenth of a second.

If it happens only under load, I think of the first or the third place. Then I add measurements for waiting: time for a free connection in A, and waiting requests in B.

One warning. I don't compare the start times of A and B. Two servers can have clocks that differ a little. I compare the lengths.

### Many people say

"It must be the network." The network is the usual suspect, because it has no team to defend it. But inside one data centre, it rarely takes two seconds. Waiting for a free connection or a free thread is much more common.

### Follow-up

You find it: A waits for a free connection. The team wants to double the number of connections. Good idea?

### Follow-up answer

Maybe, but first I ask why they are busy. If B became slow, more connections send more work to a service that is already in trouble. If B is fast and has room, a bigger pool is right. I also check that A gives connections back, and reads every answer to the end.

## Tips

- A trace shows what somebody measured. Ask also what nobody measured.
- For each log line, ask: what would a tired person do after reading it?
- Say what you throw away and why. Keeping everything is not a plan.
