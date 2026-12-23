---
title: Data pipelines you can trust
topic: Data
level: Senior
minutes: 25
interviewer: Ritu
role: Platform engineer
read: de-elt-medallion, de-oltp-ingestion, de-delta-streaming, de-quality-governance
summary: Choose batch or streaming, handle late data and reruns, and find wrong numbers early.
---

## Intro

Hello, I am Ritu, and my team runs the data platform. At night we run several hundred jobs, and some of them fail, as in every company. I want to know how you build pipelines that are easy to run again, and that don't give wrong numbers.

## Q1 · The finance team wants a sales report each morning, and the fraud team wants a warning in seconds. Do you build one pipeline or two?

seconds: 90

### Points

- Asks how fresh the data must be for each use
- Batch is enough for the morning report
- Streaming is needed for the fraud warning
- Streaming costs more to build, run and repair
- Both can start from the same raw events
- Shares the business rules, so numbers don't differ

### Good answer

I ask each team what they do with the data. Finance reads it at nine in the morning, so data from last night is enough. A batch job is simple. If it fails, I run it again. The fraud team must stop a payment in seconds, so for them I need streaming. That means a job that runs all the time, and somebody must look after it also at three in the morning. So I use streaming only where a late answer has a real cost. Both can start from the same place. The sales events arrive in one stream. The fraud job reads them directly, and the same events are also saved as raw files, and the night batch reads those. I don't want each team to connect to the sales system in its own way. One warning: if both calculate "net sale" with different code, the numbers will differ and people will stop trusting us. So the common rules live in one shared place, and we test them.

### Many people say
"One streaming pipeline for both, then we have only one system." One system sounds simpler, and the wish is good. But finance needs a finished day. A number that still moves while they read it isn't a report for them. And the simple report now depends on the most difficult part of the platform.

### Follow-up

Finance now says "we also want real time". What do you do?

### Follow-up answer

I ask which decision they will make faster with it. Often "real time" means "every fifteen minutes is fine". Then I run small batches more often, and that is much easier than true streaming. If the final numbers need corrections until the evening, real time would only show unfinished numbers faster.

## Q2 · A job fails in the middle of the night, and the operator just starts it again. How do you make sure that nothing is counted twice?

seconds: 120

### Points

- Each run gives the same result, also the second time
- The run gets its date as input, not "today"
- Replaces the whole day, instead of only adding rows
- Or uses merge with a unique business key
- Writes in one atomic step, no half results visible
- Keeps the raw data, so it can start again

### Good answer

I design each job so that running it twice gives the same result as running it once. First, the job gets the date as a parameter. It never asks the clock for "today", because at one o'clock in the morning, today is a different day. Second, it doesn't simply add rows. For a daily table, it replaces the complete partition of that day. When I can't replace a whole day, I use a merge with a business key, like the order number and the line number. Existing rows are updated, and new ones are inserted. The source must have only one row for each key, so I remove duplicates before. Third, readers must not see a half-finished result. With a table format like Delta Lake, the write is one transaction. It is there completely, or not at all. And I always keep the raw data as it arrived. If my logic was wrong, I can calculate it again without asking the source system.

### Many people say
"Before the start, the job checks if it has already run today, and then it stops." This helps when somebody starts a finished job again. But here the job died in the middle. Half of the rows are written. If it stops, the other half is missing. If it runs, the first half comes twice.

### Follow-up

The last step sends the numbers to a partner by API. Is it safe to run that again?

### Follow-up answer

Not automatically. My table can be replaced, but a sent message is outside. So I keep a small table with what was sent, and I give each delivery a stable id for the partner. I also make it a separate step, so running the calculation again doesn't send anything by itself.

## Q3 · Our drivers' phones lose the signal, and some events arrive two hours late. We count deliveries per hour in a stream. How do you get correct numbers?

seconds: 150

### Points

- Separates event time from the time of arrival
- Counts by the time when the delivery happened
- Watermark: how long we wait for late events
- Waiting longer gives better numbers, but more memory and delay
- Shows an early result, and corrects it later
- Very late events go aside, a batch repairs them

### Good answer

Each event has two times: when the delivery happened, and when we received it. I count by the first one, the event time. If I counted by arrival, a driver who leaves a tunnel at noon would move his morning deliveries to noon. Now the question is how long I wait. For this, streaming tools use a watermark. It says, "I believe that events older than this have arrived". If I set it to two hours, the count for ten o'clock can still change until about one o'clock. The tool keeps these open hours in memory, so a long wait costs more. I first measure how late events really are. Maybe ninety-nine percent come in ten minutes. Then I show an early number quickly, and I update it when late events come. Events that are later than the limit are not simply lost. I save the raw events, and a nightly batch counts the day again. The people who pay the drivers use this final number, not the live one.

### Many people say
"I use the time on our server, because the clocks of the phones can be wrong." The worry about the clocks is fair. But this counts messages that arrived, not parcels that were delivered. The hour after a network failure would then look like the best hour of the day.

### Follow-up

A phone has a wrong clock and sends events from next year. What happens?

### Follow-up answer

It can be dangerous. The watermark follows the newest event time, so it may jump forward, and then all normal events look late and are dropped. So I check the time first. Events too far in the future go to a separate place, and I also save the arrival time to compare.

## Q4 · The dashboard shows only half of yesterday's sales. All jobs are green. What do you do?

seconds: 150

### Points

- Warns the users first, the number is wrong
- Follows the data back, step by step, comparing counts
- Green means "the job ended", not "data is right"
- Checks usual reasons: missing file, lost join rows, time zone
- Repairs the cause and runs the day again
- Adds checks for volume, freshness and missing keys

### Good answer

First I put a note on the dashboard, "yesterday is not complete". Then I go back through the pipeline. How many sales does the dashboard table have, the table before it, the raw files, and the source system? Where the number drops to half, there is my problem. I have seen a few usual reasons. One of two files came late, and the job ran without it. A join lost rows, because new products were not yet in the product table. Or half of the day is under another date, because of the time zone. All jobs are green, because green only says that the program ended without an error. When I know the reason, I repair it and run yesterday again. Then I add checks inside the pipeline. Is the number of rows near the normal value for this weekday? Is the newest record fresh? Do all products exist? If a check fails, we don't publish, and the users see older but correct data.

### Many people say
"I start all jobs again, then the numbers will be right." It works if a late file has arrived in the meantime. But if a join loses the rows, the second run loses them too. And the new run may overwrite the tables that could show us where the half disappeared.

### Follow-up

A volume check gives a false alarm on every holiday. The team starts to ignore it. What do you change?

### Follow-up answer

An alarm that nobody reads is worse than no alarm. I compare with the same weekday, and I add a holiday calendar. I also make two levels. A small difference gives a note for the morning, and only a big one stops the publishing. And each check has an owner who may change it.

## Q5 · We found a calculation mistake that is two years old. Somebody says, "just run the job again for all days". What can go wrong?

seconds: 150

### Points

- Today's lookup data can be different from data then
- Raw data of two years may no longer exist
- Seven hundred runs can overload the source and the platform
- Later tables, reports and exports must be calculated again
- Published numbers will change, so asks finance first
- Builds next to the old table, compares, then switches

### Good answer

It sounds easy, but I see several traps. The first is history. If the job joins with the customer table of today, a sale from two years ago gets the customer's city of today. I need the lookup data as it was at that time. The second is the raw data. Perhaps we keep it for only one year. The third is the load. Seven hundred daily runs at the same time can block the night jobs and also the source system. I run them in groups, with a limit, or I write one job for a full month. The fourth is what comes after. Other tables, monthly totals and exports use this data and must be calculated again, in the right order. And the biggest one is not technical. Finance has already published these numbers. I can't change them silently. So I build the corrected data next to the old table, show the difference per month, let finance decide, and then switch.

### Many people say
"I test it with one day, and then I run everything at the weekend." A test and a quiet time are both good ideas. But most people test with a day from last week. The old days are the difficult ones, with other columns and other codes. And on Monday, finance finds new numbers without a warning.

### Follow-up

The source changes a column name without telling us. How do you protect the pipeline?

### Follow-up answer

I check the form of the data at the entrance. A missing column stops the load with a clear message, and it doesn't fill the table with empty values. For the long term, I agree on a data contract with the source team: names, types, and how they announce a change. Best is a check in their own build.

## Tips

- Say "event time" and "arrival time" early when the topic is late data.
- Explain how to run a job again. Interviewers in operations love this answer.
- Remember the people who use the numbers: tell them when something is wrong.
