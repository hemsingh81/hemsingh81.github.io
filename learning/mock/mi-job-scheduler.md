---
title: The scheduler that never forgets
topic: System design
level: Architect
minutes: 25
interviewer: Vikram
role: CTO
read: sd-coordination, arch-resilience
summary: Jobs that must run at night, workers that die in the middle, clocks that jump, and a green light that means nothing.
---

## Intro

Hello, I am Vikram, the CTO. In every company that I know, there is a small scheduler that somebody wrote years ago. Salaries, reports and invoices depend on it. We design a better one today. I am less interested in tools, and more in what you promise to the teams.

## Q1 · Our scheduler is one server with timers in its memory. Last month it restarted at midnight and forgot nine jobs. The team now wants three servers and talks about electing a leader. What do you ask them to build first?

seconds: 150

### Points

- The plan must be saved, not only live in memory
- Each planned run becomes a record before it starts
- After a restart, looks for runs that are due but not done
- Job name plus planned time is unique, so no run is made twice
- Starting a run is a conditional write, so several schedulers do no harm
- A leader only saves work, it is not the safety

### Good answer

Three servers with timers in memory can forget nine jobs three times. The problem is not the number of servers. The plan exists only in memory.

So first, every planned run becomes a record in a database: job "invoices", planned for the third of May at two o'clock, state "waiting". Then it is started and changes to "running" and "done". After a restart, the scheduler asks one simple question: which records are due and not done?

Second, job name plus planned time must be unique in the table. Now I can run three schedulers at the same time. All three try to create the record for two o'clock. One wins, two get "already there". Starting works the same way: "waiting" changes to "running" only once.

That is the surprise for many teams. They want a leader so that no job starts twice. But these two rules already give this. A leader only avoids that three servers do the same small work. I can add one later.

### Many people say

"We use leader election, then exactly one server is responsible." While the leader changes, there can be some seconds with no leader, or with two that both believe it. If the safety depends only on the leader, exactly these seconds bring lost or double jobs.

### Follow-up

The scheduler was off for four hours. One job runs every five minutes, so forty-eight runs are missing. Do you start all of them?

### Follow-up answer

The job must tell us, when it is created. For "copy new orders", one run is enough, because it takes everything that is new. For "report for each hour", every missed run is needed. For "remind people about today's lunch", none. So there are three choices: only the last, all, or skip. A job without a choice is not accepted.

## Q2 · A worker pays one thousand suppliers in a nightly job. After about six hundred payments it dies. Should your scheduler start the job again by itself?

seconds: 150

### Points

- The scheduler can't know how far the worker came
- It can promise "at least once", not "exactly once"
- Starts again only if the job says that repeating is safe
- Gives each run a fixed id that stays the same on a retry
- Each payment has its own key, so it is made only once
- Splits the big job into small ones

### Good answer

Only if the job is built for it. The scheduler sees that no signal comes any more. It can't see if six hundred payments were made, or six hundred and one.

So I say clearly what I promise: each job is started at least once. "Exactly once" for a payment is something that the payment job must do itself. I help with one thing. Each planned run has a fixed id, and a second try gets the same id.

The job then gives every payment a key: this run, this supplier. Before a payment, it saves the key. The bank gets the same key too. So finished payments are recognised. The doubtful one, number six hundred and one, goes to the bank again with the same key, and the bank knows it.

Even better, the nightly job should not pay at all. It only creates one thousand small tasks. Then one death touches one payment, and not a thousand.

In my scheduler, "safe to repeat" is a setting for each job, and the default is no.

### Many people say

"Sure, a good scheduler repeats failed jobs automatically." For a report this is nice. For payments, six hundred suppliers get their money twice, and nobody pressed a wrong button. A retry is only a help when the work behind it can recognise what is already done.

### Follow-up

The bank connection is old and accepts no key. What do you do with payment number six hundred and one?

### Follow-up answer

I don't guess. Payments with a clear "done" are finished, and payments never started can go on. The one in the middle gets the state "unclear". In the morning we compare it with the statement of the bank, by a program or by a person in finance. One supplier waits a day. That is better than paying twice and asking for it back.

## Q3 · A worker takes a job and gets a lock, so nobody else runs it. The same monthly report needs sometimes five minutes, sometimes three hours. How long should the lock live?

seconds: 150

### Points

- One fixed time is always wrong here
- A short lock that the worker renews while it works
- If the worker dies, another one starts after a minute
- Renews only when there is real progress, not from a timer alone
- A paused worker can still write after it lost the lock
- Each lock gets a rising number, and old numbers are refused

### Good answer

If it lives three hours and the worker dies after two minutes, everybody waits for nearly three hours. If it lives five minutes, a second worker starts while the first is still busy. So no fixed number is right.

I take a short lock, one minute, and the worker renews it every twenty seconds. If it dies, another worker takes the job soon.

Two traps are left. In the first one, the renewal runs in its own little timer, and the real work hangs on a dead connection. The lock is renewed all night, and the job never ends. So I connect the renewal with progress: "I am at row forty thousand". If there is no progress for ten minutes, the lock is given up.

The second trap is a pause. The worker freezes for two minutes, for example with its virtual machine. Then it wakes up and continues to write. So each lock comes with a rising number. The storage remembers the highest and refuses a writer with an older number.

### Many people say

"Take the longest time and add some reserve, so four hours." On normal nights nobody sees a problem. After the first crash, the report is four hours late, and somebody deletes the lock by hand. Then two workers can run, because perhaps the first was not dead.

### Follow-up

The old report tool can't check such a number when it writes. How do you protect the result then?

### Follow-up answer

Each try writes its own file, with the try number in the name, and never over another. At the end, one small step in the database says "try number two is the valid report", and this step accepts only the current number. So a worker that wakes up late can write whatever it wants, but nobody reads its file.

## Q4 · A job in Berlin is planned for half past two, every night. One Sunday in spring it doesn't run. One Sunday in autumn it runs twice. The code didn't change. What is your rule for such jobs?

seconds: 120

### Points

- The clock change: in spring this hour doesn't exist
- In autumn the same hour comes twice
- Saves the local time and the name of the time zone
- Calculates the exact next moment in UTC from that
- Decides openly what happens in the missing and the double hour
- Moves jobs out of this hour if possible

### Good answer

It is the clock change. In spring, Berlin jumps from two to three o'clock, so half past two doesn't exist on this Sunday. In autumn, the clock goes from three back to two, so half past two comes twice.

Many people say "use UTC and it is solved". But then the job runs at half past two in winter and at half past three in summer. If the shop opens at a fixed local time, this is wrong for half of the year.

So I save what the person means: "half past two, Europe/Berlin", with the name of the zone. From this, I calculate the next run as an exact moment in UTC.

For the two strange nights, I need a written rule. Mine is: in the missing hour, run at three o'clock. In the double hour, run only the first time. The unique key uses the local date, so a second run on the same date is refused.

And the cheapest advice: in Berlin, plan nightly jobs for one or four o'clock. In other countries, the strange hour can be another one.

### Many people say

"All servers run in UTC, so we have no problem with time." The servers are fine, but the plan came from a person who thinks in local time. The clock change is still there, only in another place: now the report is ready one hour too late for half of the year.

### Follow-up

Another country decides to stop changing its clocks, with only some months of notice. What in your design must change?

### Follow-up answer

If I saved only UTC times for the next year, all of them would be wrong. But I saved the wish, local time and zone name. So I install the new time zone data, which comes with updates of the system or the runtime, and I calculate the open runs again.

## Q5 · All four hundred nightly jobs start at midnight. At three the finance report is still not ready. The scheduler team shows a green page: "Every job started on time." Did they do a good job?

seconds: 120

### Points

- The business needs the end on time, not the start
- For each job: by when must it be ready, and who waits?
- Most jobs don't need midnight, so spreads them
- Limits how many jobs touch the same database at once
- Starts a job when the one before has finished, not at a guessed time
- Warns when a deadline is in danger

### Good answer

They measured what is easy for them. Nobody in finance needs a report that starts on time. They need one that is ready at six.

So I ask each team one question: by when must it be ready? I think that most of the four hundred run at midnight only because somebody typed a zero. Many can start at any time before five. The scheduler can spread them. Then I limit how many jobs may use one database together, maybe ten.

But spreading has a trap. Somebody plans the report for one o'clock, because the import is "always finished by then". One night the import needs longer, and the report runs with half of the data. It is on time, green and wrong. So the report must start because the import is finished, and not because it is one o'clock.

The page should show: ready before the deadline, yes or no. And it should warn at four, when we can still do something.

### Many people say

"Then we need a bigger database for the night." It could help for some months. But all jobs would still start in the same second, and the machine would sleep from three o'clock until the next midnight. We should first ask who really needs midnight.

### Follow-up

One job didn't start at all for three weeks. There was no error, because nothing ran. How do you find such a case on the first day?

### Follow-up answer

I turn the alarm around. The system expects a sign of life: "job backup check finished", every day before seven. If the sign is missing, the alarm rings. This check must live outside the scheduler, because a dead scheduler can't report its own death. Silence must count as a failure here.

## Tips

- Say clearly what you promise, and what the team with the job must do itself.
- For each step, ask what happens if the machine stops exactly here.
- Talk about the end of a job and who waits for it. Most candidates only talk about the start.
