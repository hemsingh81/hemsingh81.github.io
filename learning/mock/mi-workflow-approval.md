---
title: The approval that takes six weeks
topic: Architecture
level: Senior
minutes: 25
interviewer: Arjun
role: Architect
read: dp-saga, arch-data-workflow-patterns, arch-serverless, why-functions
summary: Build business processes that run for weeks - waiting safely, reminders, engine or own code, and new rules while cases are open.
---

## Intro

Hi, I am Arjun. Most code runs for some milliseconds. But a business process can run for weeks, because it waits for people. I will show you a purchase process in a factory, and we look at what makes such a process difficult.

## Q1 · In our factory, a large purchase needs an approval, and this can take six weeks. A developer writes a method that simply awaits the answer of the manager. What do you tell them?

seconds: 120

### Points

- The waiting would live only in the memory of one process
- The next release or restart deletes it
- The state belongs in a database, and then the code ends
- The click of the manager loads the case and continues
- Also a time limit is stored as data, not as a sleeping task
- With a durable workflow engine, such code can be correct

### Good answer

With a normal await, I'd say no. The method waits in the memory of one server. The first restart kills it, and nobody notices, because there's no error. The purchase just stays silent.

I think in short steps. Step one: save the purchase with the state "waiting for approval", send a message to the manager, and end. Weeks later, the manager clicks. This is a new request. It loads the purchase, checks that it's still waiting, saves "approved", and starts the next step.

A time limit is also only data: "remind on Friday". A small job looks regularly for what is due.

But I'd ask one question before I refuse. Which framework is this? In a durable engine, like Durable Functions, you do write code that waits for an outside event. The engine saves the progress, and after a restart it goes on at the same place. There, this code can be right.

### Many people say

"Await doesn't block a thread, so it can wait for six weeks." The first half is true. But the memory that remembers what comes next is still in one process. It's not about threads. It's about the next restart.

### Follow-up

The manager clicks two times on "approve", because the page is slow. What happens in your design?

### Follow-up answer

The first click changes the state from "waiting" to "approved". This change has a condition: only if the state is still "waiting". The second click finds nothing to change, so it doesn't order the machine again. The user sees "already approved". The condition must be in the database update itself, because both clicks can arrive together.

## Q2 · Today we have one status column and some ifs for our purchase process. A vendor shows us a workflow engine with nice pictures. How do you decide if we need it?

seconds: 120

### Points

- A column and clear rules are enough for a small process
- Writes down which change of state is allowed
- An engine helps with many timers, parallel steps and escalations
- Also when business people must see and discuss the process
- The engine costs: learning, running, testing, new versions
- Looks at how many processes will come, not only at this one

### Good answer

I look at the process, not at the pictures.

If a purchase has five states, one approver and one reminder, I stay with the column. But I make it cleaner. One table in the code says which step is allowed after which. And a history table keeps who did what and when. This is a small state machine, and any developer can read it.

I think about an engine when some of these things come together. Several approvals run at the same time. After three days, a deputy gets the case. After ten days, somebody must be called. Steps must be undone. And we have not one process like this but eight. Then we'd build our own engine, step by step, without wanting it.

The engine has its price. The team must learn it, it must run at night, and tests are different.

I'd try one real process for two weeks, with the ugliest special case that we have. The demo of the vendor always shows the simple one.

### Many people say

"An engine is better, because business people can change the process themselves." I've rarely seen this work without developers. A picture can be understood by all, and that's worth a lot. But a change still needs data, tests and a release.

### Follow-up

You stay with the column. Which sign tells you a year later that this was wrong?

### Follow-up answer

I see it in the columns. If the table has "status", "sub status" and "waiting since", and nobody knows which combinations are allowed, we have passed the line. Another sign: we often repair cases by hand in the database, because they hang in a state that the code doesn't know.

## Q3 · From Monday, every purchase also needs an approval by the security team. Two hundred purchases are already on their way. What do you do with them?

seconds: 150

### Points

- This is first a business question, not a technical one
- Three choices: old rule, new rule, or move some of them
- Each case remembers with which version it started
- Often: open cases end with the old rule
- Moving a case is a recorded step, not a silent change
- In a durable engine, changed code can break running cases

### Good answer

I'd ask the business before I write code. Does the new rule count for purchases that start on Monday, or for everything that isn't ordered yet?

Then I need one technical thing: each case knows its version.

The simplest way is that open cases end with version one, and new ones use version two. For some weeks both versions live side by side. Then the last old one is finished, and I remove the old code.

If security wants to see the open ones too, I move only those that aren't ordered yet. This is a real step with a list, a date and a name. In the history we read, "moved to version two on Monday".

There's one danger if we use a durable engine that repeats the code to find its place. If I put a new step in the middle, the old cases repeat a story that no longer fits, and they break. There, a new version beside the old one is a must.

### Many people say

"We release the new process, and all purchases get the new step automatically." Some purchases have already passed that point. They'll never get the approval, or they jump back and the machine is ordered twice. "Automatically" is exactly the dangerous part.

### Follow-up

After three months, four old cases are still open, and you want to delete version one. What do you do?

### Follow-up answer

I look at the four, and I talk with the people. Probably two are forgotten, and somebody can close them. The other two can move to version two by hand, with a note in the history. I don't keep old code for four cases. But I also don't delete it before the last one has a decision.

## Q4 · Managers get a reminder when they haven't answered for three days. On Monday morning, six hundred reminders go out at once, many for purchases that were already approved. What happened, and how do you repair it?

seconds: 150

### Points

- The reminder job was probably down and did all the work at once
- It didn't look again if the purchase was still waiting
- Checks the state in the moment of sending, not when planning
- An approval also removes the planned reminder
- One message per manager with a list, and working days only
- An alert when due reminders are late

### Good answer

I see two faults that met each other.

The first one: the job was probably down since Friday. On Monday it came back, found everything that was due, and did it at once. The log will show it.

The second fault is the worse one. The job planned the reminder on Wednesday, and it never looked again. The purchase was approved on Friday, but the reminder didn't know it. So at the moment of sending, the job must load the purchase and ask, "Are you still waiting, in the same step?" Only then it sends.

I'd also remove the reminder when the approval comes. But the check at the end is what makes it safe.

Then the late case. After a break, a manager with thirty open purchases should get one message with a list, not thirty. And three days should mean three working days.

Finally, an alert: if a reminder is more than an hour late, we want to know.

### Many people say

"We delete the old reminders after a break, then nothing is sent twice." Then the purchases that really wait get no reminder at all, and they stay for weeks. Being late is fine. Sending without a new look at the case is the fault.

### Follow-up

Two copies of the reminder job run, so that one can fail. How do you make sure that each manager gets only one message?

### Follow-up answer

Before sending, a copy takes the reminder in the database: it changes "due" to "in work" with a condition, so only one can win. If this copy dies, the mark ends after some minutes, and the other one takes over. A double message is still possible in rare cases. For a reminder, I accept that.

## Q5 · A manager approves a purchase of one machine. An hour later, the buyer changes it to three machines. The status is still "approved", and the order goes out. Everybody followed the process. Where is the mistake?

seconds: 120

### Points

- The manager approved a certain content, not the purchase for ever
- The approval must point to the exact version
- A change after the approval needs a new approval
- Before ordering, checks that approved and ordered version are equal
- The click must carry the version that the manager saw
- The business may allow small changes without a new approval

### Good answer

The mistake is in the word "approved". Our system stores it as a property of the purchase. But the manager said yes to one machine, at this price.

So I give each purchase a version number. The approval says, "Anita approved version two." When the buyer changes something, version three is born, and it has no approval. The status goes back to waiting.

Before the order goes out, there's one last check: is the version that we order the same as the approved one? If not, we stop.

There's also a smaller hole that people miss. The manager opens the page and drinks a coffee. In this time, the buyer changes the number. Then the manager clicks "yes" and doesn't know it. So the click must bring the version from the screen. If it's old, the page says, "This purchase has changed, please look again."

It shouldn't become annoying. The business tells me which fields count: number, price, supplier. I'd write this list down, because an auditor will ask for it.

### Many people say

"After the approval, we lock the purchase, so nobody can change it." This is a good and simple start. But real life needs changes, and then people cancel and begin again, or call the database team. A version keeps it possible and still safe.

### Follow-up

The buyer makes three small purchases of one machine each, so none of them needs an approval. Can your system see that?

### Follow-up answer

Not with a check on a single purchase. I need a look over time: the same buyer, supplier and kind of machine within some weeks. If the sum is over the limit, a person looks at it. I'd not block it automatically, because there can be a good reason. The rule comes from finance, and the system only shows the pattern.

## Tips

- For each step that waits, say where the state is saved and who wakes it up.
- Bring up open cases yourself when somebody says "the process changes". It is the question behind the question.
- Say "check again at the moment of action". It solves late reminders, double clicks and old approvals.
