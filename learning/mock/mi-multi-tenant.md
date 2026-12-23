---
title: Two hundred gyms in one system
topic: Architecture
level: Architect
minutes: 25
interviewer: Kavita
role: Architect
read: atl-c11, arch-decision-matrix, dp-geode-stamps
summary: Share one system between many customers, keep their data apart, and know what to do when one customer is special.
---

## Intro

Hi, I am Kavita, an architect here. We sell one system to many customers, and we call each customer a tenant. Today I want to hear how you share machines without sharing data, and what you do when one customer wants something different.

## Q1 · We sell software to two hundred small gyms, all in one database. Now a chain with ninety gyms wants to buy, but only with its own database. What do you answer?

seconds: 120

### Points

- First asks why they want their own database
- Separate database is fine, separate code is not
- Decides for each part: shared app, separate data
- A tenant directory says where each customer's data lives
- Names the price: more updates, backups and things to watch
- The customer pays for this extra wall

### Good answer

I'd probably say yes to the database, and a clear no to a separate version of the product.

But first I ask why. Maybe a law or an auditor demands it. Maybe they are afraid that others see their data. Maybe they want speed at the start of January. For each reason there can be a cheaper answer.

If they really need it, I separate only the data. The app stays shared. A small tenant directory says: this customer lives in the common database, that one lives in database two. The code asks the directory on each request. So all customers have the same version.

The price is real. Each change of a table must now run in two places, and later perhaps in twenty. Backups and alerts also grow. So we automate this first, and the chain pays a higher price for it.

I'd say no if they want a special database for every small gym. That is too much work for too little money.

### Many people say

"Yes, the customer is big, so we install a separate copy for them." It wins the contract, but after two years the copy has its own changes, and each repair must be done twice. The danger is the second version, not the second database.

### Follow-up

Two years later, thirty customers have their own database. What starts to hurt first?

### Follow-up answer

The table changes. One of the thirty updates will fail, and then two versions of the tables exist at the same time. So the app must work with the old and the new form. The update must run in groups, stop after errors, and show me which customer is on which version.

## Q2 · Every customer may send one hundred requests per minute. The limit works. Still, one customer makes the system slow for all others. How is that possible?

seconds: 120

### Points

- The limit counts requests, but requests have very different costs
- One big report can cost more than a thousand small reads
- Imports and night jobs often go around the limit
- Limits how much work one tenant runs at the same time
- Gives tenants turns in the queue, not first come, first served
- Measures database time for each tenant

### Good answer

The limit counts the wrong thing. It counts requests, but the system feels the work behind them.

One request opens a member's profile and needs two milliseconds. Another request makes a yearly report and keeps the database busy for forty seconds. For our limit, both count as one. So a customer with ten reports per minute is far below the limit and still takes everything.

I also look at the doors without a limit. File imports, night jobs and queues often have none.

I'd change three things. First, a limit on work at the same time: one tenant may run two reports, and the third one waits. Second, in the job queue the tenants take turns, so a small gym doesn't wait behind five hundred jobs of the chain. Third, I put the tenant id on every measurement, so I can see database time for each customer.

The price is that a big customer sometimes waits, even when they pay more. So the limits must be part of the plan they buy.

### Many people say

"Then we lower the limit to fifty requests." This punishes the customers with many small, cheap requests. The customer with three heavy reports doesn't even notice. The limit must follow the cost of the work, not the number of calls.

### Follow-up

It is night, nobody else is working, and the big customer still gets only two reports at a time. Is that right?

### Follow-up answer

No, that is waste. I guarantee each tenant a small share, and free power may be used by anyone. When another tenant arrives, the big one gets no new slots until the share is fair again. Running reports may finish. For this, single reports must not run for hours.

## Q3 · A developer forgot the filter on the tenant id in one query, and a customer saw invoices of another company. The team says, "We will be more careful in reviews." What do you build instead?

seconds: 150

### Points

- People will forget again, so the safe way must be automatic
- Takes the tenant from the checked login, never from the request
- One central filter in the data layer
- The database itself is the second wall, with row-level security
- Also cache keys, files, search and messages carry the tenant
- An automatic test tries to read foreign data

### Good answer

I build it so that forgetting is not dangerous.

First, the tenant id comes from the checked login token. It never comes from a field in the request.

Second, there is one central filter. EF Core can add the tenant condition to every query of a table.

But somebody can switch this filter off, or write SQL by hand. So the database is the second wall. With row-level security, the database hides the rows of other tenants. In PostgreSQL, the owner of a table is normally not checked by these rules. So the app must log in as another user, not as the owner.

Then I look outside the database. The cache key, the file path, the search index and each queue message also need the tenant.

Finally, a test in the pipeline logs in as customer A and asks for data of customer B on every endpoint.

The price is some extra work in each query, and support tools need their own, recorded way in.

### Many people say

"We add a point to the review checklist." This works for some weeks. But a system with three hundred queries needs three hundred correct filters, and one mistake is enough. A review is the last help, not the wall.

### Follow-up

Our own support person must see data of all customers. Do you switch the walls off for them?

### Follow-up answer

No. The support person chooses one customer, gives a reason, and gets access for a short time. The system then works with this tenant id, so the same walls stay. Every such access is recorded, and the customer may see the list. An "all customers" login would be the most dangerous account we have.

## Q4 · All customers share one database. One customer calls. This morning they imported a wrong file, and their data is destroyed. They want yesterday evening back. We have a good backup. What do you do?

seconds: 150

### Points

- Does not restore the shared database, others would lose a day
- Restores the backup beside it, as a second database
- Copies back only the rows of this one tenant
- Stops this customer's writes first and agrees on today's work
- Thinks of files, search index and emails already sent
- Builds and practises a restore for one tenant

### Good answer

The backup is good, but it is a backup of everybody. If I restore it, one customer is happy and all others lose a day. So I never restore over the live system.

First, I stop the writing for this one customer, so it doesn't get worse. Then I restore yesterday evening into a second database, beside the live one. From there I take only the rows of this tenant. I replace their broken rows in the right order: first members, then invoices.

Before that, I ask one question: what about the correct work you did today, after the import? Maybe we keep the rows that are newer than the import. The customer decides.

Then I check the things outside the database: files, the search index, and reminders that were already sent.

The lesson comes later. We write a tool that restores one tenant, and we practise it twice a year. Doing this by hand for the first time, with a customer on the phone, is a big risk.

### Many people say

"We have point-in-time restore, so we go back to yesterday." That is correct for a system with one customer. Here it repairs one and harms all the others. A strong candidate notices the word "share" in the question.

### Follow-up

And if this customer had its own database, is the restore then simple?

### Follow-up answer

Much simpler, because I can go back without touching others. This is one of the best reasons for separate databases. But two questions stay: what happens with the correct work since the import, and what about files and other systems that already know today's state?

## Q5 · Our largest customer wants one special rule on the invoice. A developer writes, "if the customer is number seventeen", and says, "It is only one line." Do you let it pass?

seconds: 120

### Points

- Not in this form, but doesn't refuse the wish either
- Every such line doubles the cases to test
- Turns the wish into a setting that any customer can have
- The code asks for the setting, never for the customer number
- Some wishes belong outside, through an API or an event
- The product manager decides, not the developer

### Good answer

Not in this form. The line is short, but the idea behind it is expensive.

With one special rule we have two kinds of invoices to test. With ten such rules that can be combined, there are more than a thousand combinations. Nobody tests them all.

But I don't just say no. I ask what they really need. Maybe the wish is, "show the cost centre on the invoice". Then it is a setting with a clear name. Customer seventeen has it switched on, and tomorrow another one can use it too. The code asks, "is the cost centre on?" It never asks, "who are you?"

If the wish is really strange, I keep it outside. We send an event "invoice created", and the customer changes the document in its own system.

And the product manager must agree, because each setting must be kept alive for years. For an urgent case, I'd accept a temporary switch with an end date and an owner.

### Many people say

"Clean code has no special cases, so I reject it." This is right about the code and wrong about the business. The largest customer has a real need. A good answer finds a form in which we can say yes without a customer number in the code.

### Follow-up

You find that we already have sixty such lines. What do you do?

### Follow-up answer

I make a list: which line, which customer, and is it still used? Usually some can go at once, because the customer has left or never uses it. Lines that look alike become one setting. And a check in the pipeline stops new customer numbers in the code. Then the list can only get shorter.

## Tips

- Say for each part if it is shared or separate: app, data, queue, keys. One answer for everything sounds like theory.
- Talk about the life of a tenant: moving in, moving to another database, getting data back, leaving.
- When you hear "limit", ask what is counted. The best answers count work, not calls.
