---
title: EF Core and its quiet surprises
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Anjali
role: Senior developer
read: net-efcore
summary: An import that gets slower, too many rows, a missing audit trail, a merge that breaks migrations and orders that disappear.
---

## Intro

Hello, I am Anjali, a senior developer. EF Core saves us a lot of work, but after some time it surprises every team. I collected five of these surprises. Tell me what you think happened, and please say how you would check it.

## Q1 · A hotel chain imports a file with one hundred thousand bookings through EF Core. The first rows are quick, the last ones are very slow. The database is almost sleeping. What do you think?

seconds: 90

### Points

- The change tracker keeps every saved object in memory
- Each save looks through all tracked objects again
- Saves in groups of about a thousand rows
- Uses a new context, or clears the tracker, after each group
- For very big files, uses the bulk copy of the database

### Good answer

I think the DbContext lives too long. It is one context for the whole file.

The context remembers every object that it has loaded or saved. We call this change tracking. At each save, EF Core looks through all these objects to find changes. At the start there are ten objects, at the end one hundred thousand. So the same small save costs more and more, and the time goes into our own CPU, not into the database. That fits what you see.

I work in groups. I add a thousand rows, save once, and then take a new context or clear the change tracker. Now the last group is as quick as the first one.

I also store how far I am. If group forty fails, I repair the file and continue there.

If this happens every night with millions of rows, I would not use entities at all. I load the file with bulk copy into a helper table and move it with SQL.

### Many people say

"EF Core is slow, for imports you must use plain SQL." Sometimes SQL is the right end. But this answer doesn't explain why the first rows are quick. Two small changes repair most of it, and we keep our validation code.

### Follow-up

The hotel wants all or nothing: one bad row, and no booking may be saved. Do groups still work?

### Follow-up answer

I would not hold one huge transaction for that. First I load all rows into a helper table, in groups. Then I check them there. If everything is right, one SQL statement or one short transaction moves them to the real table. If not, the real table was never touched, and the hotel gets a list of the bad rows.

## Q2 · A page shows one customer with fifty orders and forty notes. EF Core loads both lists with Include, and the database sends two thousand rows. Why so many, and is a split query always better?

seconds: 120

### Points

- One joined query combines each order with each note
- Fifty times forty gives two thousand rows
- A split query sends one statement for each list
- Split means more round trips to the database
- Data can change between the split statements
- Often it's best to select only the needed columns

### Good answer

Both lists hang on the same customer, and we load them in one joined query. SQL then returns every order combined with every note, so fifty times forty, two thousand rows for ninety real things.

A split query sends one statement for the customer and one more for each list. Now we get about ninety rows. For two or more lists on the same level, this is normally my choice.

But not always. Each statement is an extra trip to the database. If the database is far away, three trips can cost more than some double rows. Second, the statements don't see the same moment. Somebody can delete an order in between, so the parts don't fit together. If that matters, I put them in a transaction with snapshot isolation.

And my first question is another one: does the page need all this? Often it shows the last five orders and a number of notes. Then I select exactly that, and the problem is gone.

### Many people say

"Always use AsSplitQuery, it is faster." It solves the multiplied rows. But with one list, the rows don't multiply, so normally we only pay for more trips. And few people mention that the parts may come from different moments.

### Follow-up

With a split query, page two of a customer list sometimes shows the wrong orders. What could be the reason?

### Follow-up answer

The order of the customers may not be unique. If I sort only by name and two customers have the same name, each statement can choose a different one for the page. So the lists belong to other rows. I add the id as a second sort column. The docs warn about this for versions before EF Core 10.

## Q3 · Changing eighty thousand prices took ten minutes. A developer used ExecuteUpdate, and now it is done in seconds. Later the auditor says: there is no history for these changes. What happened?

seconds: 120

### Points

- ExecuteUpdate sends SQL directly and skips SaveChanges
- Our history was written by code inside SaveChanges
- Objects already loaded in memory keep the old price
- Writes history and update together in one transaction
- Looks for other rules that live in SaveChanges

### Good answer

The developer did a good thing, but a hidden rule was lost.

I guess our history is written by an interceptor or by our own SaveChanges method. It looks at the change tracker and writes "old price, new price, who". ExecuteUpdate doesn't use the tracker. It sends one update statement directly to the database. That is why it is so quick, and that is why our history code never runs.

I keep the quick update and write the history myself. In one transaction, I first insert the old and new prices into the history table with one SQL statement, and then I update. Both succeed or none.

Then I ask what else lives in SaveChanges: the "last changed" date, checks for a concurrent change, events for other systems. All of these are skipped too. And objects that this context has already loaded still show the old price.

So my team rule is: ExecuteUpdate is welcome, but the pull request must say what happens with the history. Or we move the history into the database.

### Many people say

"ExecuteUpdate has a bug, let's go back to the loop." It works as designed. Going back costs ten minutes and many locks each time. The real fault is that an important rule was hidden in one place, and nobody knew it can be skipped.

### Follow-up

These few seconds now block the shop, because the statement locks many products. What do you change?

### Follow-up answer

I cut it into groups of maybe two thousand rows, each with a short transaction, so buyers wait only a moment. Then the shop has old and new prices for some seconds. If the business says no to that, I store the new price with a start time, long before, and the shop chooses by time.

## Q4 · Pooja and Vivek both added a migration. The merge showed a conflict in the model snapshot, and Vivek kept his version. Two weeks later, a new migration wants to add a column that already exists. Explain it, and repair it.

seconds: 150

### Points

- The snapshot is what EF Core remembers of the model
- A new migration is the difference between code and snapshot
- Vivek's version did not know Pooja's column
- Now: removes the double step and keeps the new snapshot
- Next time: merges first, then creates the own migration again
- A person reads every generated migration

### Good answer

The model snapshot is a file in which EF Core remembers how the model looked after the last migration. For a new migration it does not ask the database. It compares our classes with this file.

Vivek kept his version, so Pooja's column was missing in the snapshot. Her migration still ran, so the column is in the database. Two weeks later EF Core compares, finds the column in the class but not in the snapshot, and wants to add it again.

The repair is small. The new migration has a correct snapshot now. I delete only the lines for this column from its up and down steps, and I test it on a copy of the database and on an empty one.

For the future, we don't solve this conflict by hand. The second person removes their own migration, takes the main branch, and creates it again. The pipeline runs all migrations on an empty database. And in the review, somebody reads the generated steps.

### Many people say

"Just drop the column and run the migration again." On a laptop, that works. In production, it deletes the data in the column. The strong answer knows that the file is wrong and the database is right.

### Follow-up

The pull request says "rename column", but the generated migration drops one column and adds another. Would you let it pass?

### Follow-up answer

No, that loses the data. EF Core often can't know that I meant a rename, so it guesses. I change the step to a rename. And if the old application version still runs during the release, even a rename breaks it. Then I add the new column first and remove the old one in a later release.

## Q5 · We hide deleted customers with a global query filter. Since yesterday, the finance report misses three hundred orders. Nobody deleted an order, and the count of all orders is correct. Where did the orders go?

seconds: 120

### Points

- The filter on customers also works when orders load their customer
- A required customer makes an inner join
- An order with a hidden customer falls out of the result
- The count is right because it does not join customers
- Looks at the generated SQL to prove it
- The report must ignore this filter on purpose

### Good answer

The orders are still there. I think somebody marked some customers as deleted yesterday, and the filter took their orders with them.

The report loads orders together with their customer. In our model, each order must have a customer, so EF Core uses an inner join. The filter hides the deleted customers. An inner join returns only rows that have a partner, so orders of hidden customers fall out. The simple count doesn't touch the customer table, so it's correct. That difference is the best hint in your story.

I prove it. I print the SQL with ToQueryString and look for the join and the "is deleted" condition.

For this report, a deleted customer is still a real buyer. So I switch off the filter in this query with IgnoreQueryFilters. Or I make the relation optional in the model, then EF Core uses a left join, and the order stays with an empty customer. I write one test for it: an order of a deleted customer must be in the report.

### Many people say

"Somebody deleted data, let us restore the backup." The correct count speaks against that. A restore would cost hours and change nothing, because the rows are in the table. First compare the SQL of the two numbers.

### Follow-up

Our tenant check is also a global query filter on the same table. Does IgnoreQueryFilters worry you now?

### Follow-up answer

Yes, very much. By default it switches off all filters, so the report could show data of another company. Newer EF Core versions have named filters, and I can switch off only one. Otherwise I add the tenant condition again by hand. And a test with two tenants must protect this query.

## Tips

- Say "I look at the generated SQL" early. It turns a guess into a proof.
- For each EF Core shortcut, name what it skips: tracking, history or checks.
- Ask how many rows and how many trips. These two numbers explain most slow pages.
