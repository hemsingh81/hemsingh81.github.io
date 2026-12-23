---
title: All tests are green, and the app is broken
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Swati
role: Test engineer
read: net-testing
summary: Tests that hate every change, a database that is too friendly, a test that fails at night, old code without tests and 100 percent coverage.
---

## Intro

Hello, I am Swati, and I work on testing and quality. I don't count tests. I ask what a red test tells us, and what a green one hides. I have five cases for you from projects that had many tests and still had trouble.

## Q1 · I moved some code from one class to another. The app does exactly the same as before, but sixty tests are red. What does this tell you about the tests?

seconds: 90

### Points

- The tests check how the code works, not what it does
- Too many mocks inside our own code
- A good test stays green when only the structure changes
- Tests a group of classes through its public entrance
- Mocks only at the border: mail, payment, clock

### Good answer

The tests know too much about the inside.

I think each class is tested alone, and everything around it is a mock. The test then says: "the order service must call the price helper once with these values". I move the helper, the result for the customer is the same, but sixty tests complain. They protect the structure and not the behaviour.

This is expensive in two ways. People stop improving the code, because it hurts. And a red test loses its meaning. After some time the team changes the tests until they are green, without thinking.

I would test through the entrance that others use. "When I order two tickets for a child, the price is this." Which classes work behind it is not the test's business.

I keep mocks for the border of our system, where I don't want the real thing: a payment provider, a mail server, the clock.

The price is that a failing test points to a group of classes, not to one line. I accept that.

### Many people say

"A unit test must test exactly one class and mock all others." Many teams learned it like this. But a unit can also be one behaviour with three small classes behind it. With one class per test, every change of the structure breaks the tests.

### Follow-up

You now have these sixty red tests. Do you repair them or delete them?

### Follow-up answer

I look for the behaviours behind them. Perhaps the sixty tests protect only eight real rules. I write eight tests through the public entrance, check that they fail when I break a rule on purpose, and then I delete the old ones. I don't delete first, because one of them may know something.

## Q2 · Our nine hundred tests use the in-memory database of EF Core, and all are green. In production, one save fails because of a duplicate email, and searching for "anna" finds other people than in the test. Why?

seconds: 120

### Points

- The in-memory database is not a real relational database
- It doesn't check unique rules or foreign keys
- Upper and lower case are compared in another way
- Queries run as C#, the real SQL is never tested
- Tests the database code on the real product in a container
- Keeps business rules in quick tests without any database

### Good answer

The tests talk to a very friendly imitation. The in-memory database keeps objects in a dictionary. It has no unique index, so two equal emails are fine. It has no real transactions. And it compares text like C# does, where "Anna" and "anna" are different. In SQL Server, with the usual settings, they are equal. So our tests prove that the code works with a database that nobody uses.

There is one more thing: our LINQ is never translated to SQL. A query that can't be translated is green in the test and throws an error in production.

I run these tests against the same product as in production, in a container. With Testcontainers, the test run starts it and throws it away afterwards.

"Too slow" is the usual worry. So I start one container for the whole run, and each test uses its own data or rolls back at the end.

And I look at the nine hundred tests. Rules like "a child pays half" need no database at all. Those stay very quick.

### Many people say

"Use SQLite in memory, it is a real database." It is better, because it knows unique rules and foreign keys. But it's still another product, with other types, other text comparison and other SQL. For database code, only the same product gives a real answer.

### Follow-up

The build server is not allowed to run containers. What do you do?

### Follow-up answer

I ask why first, because sometimes it's only an old setting. If the rule stays, I use a shared test database server, and each run creates its own database with a unique name and deletes it afterwards. The important thing is the same product with the same settings, not the container.

## Q3 · One test of our train ticket app fails only when somebody in India runs it between midnight and half past five in the morning. Everybody says: just run it later. What is your guess?

seconds: 120

### Points

- India is five and a half hours ahead of UTC
- In these hours, UTC still has yesterday's date
- One part uses local time, another part uses UTC
- The app itself may have this fault, not only the test
- Passes the clock in, so a test can choose the time
- Decides whose "today" counts for a ticket

### Good answer

The time is the best hint. India is five and a half hours ahead of UTC. So between midnight and half past five, our calendar already says Tuesday, and UTC still says Monday. I guess that one place uses the local date and another place uses the UTC date.

And I don't think it's only a problem of the test. A real person who buys a ticket at two in the morning may get yesterday's date on it. So "run it later" hides a fault that costs our customers money. I thank the test.

For the repair, I first ask the business: which "today" counts? For a train, it is the date at the station, not the date of the server.

Then the code gets the time from outside. .NET has TimeProvider for this. In the test I set a fake clock to two in the morning, Indian time, and check the date. Now the result is the same for everybody, at each hour.

### Many people say

"It is a flaky test, let it run three times and take the best result." But this test fails at a clear time, so a repeat at two in the morning fails again. The pattern is a gift: it shows where to look.

### Follow-up

Which other days or hours would you try with the fake clock?

### Follow-up answer

The last second of a month and of a year, and the 29th of February. For countries that change their clocks, the night of the change: one hour is missing in spring, and one hour comes twice in autumn. And a ticket that is bought before midnight and paid after it.

## Q4 · A class with three thousand lines calculates the salaries of a factory. No tests, and the person who wrote it has left. On Friday, one rule must change. How do you work until then?

seconds: 150

### Points

- Does not clean up or rewrite before the change
- Collects real inputs and stores today's results
- These tests describe what the code does, right or wrong
- Makes only the small openings needed, like date and database
- Changes one rule, then compares old and new results
- Every difference must be explained by the new rule

### Good answer

I don't try to understand three thousand lines in a week, and I don't clean up now. I put a net under the class first.

I take the inputs of the last months, with night shifts, sick days and people who left. I run today's code and store the results. Now I have a test: same input, same result. It doesn't say that the result is right. It only says "nothing changed". That is exactly what I need.

Usually something is in the way, for example the class reads the date or the database directly. I make a small opening there, so the test can give a fixed date and fixed data. Nothing more.

Then I write a test for the new rule and change the code. I run the old and the new version over all stored inputs and compare. If the rule is about night shifts, only workers with night shifts may differ. One other difference, and I stop.

At the end, somebody from the salary office checks ten changed cases by hand.

### Many people say

"First I write unit tests for all methods, then I change." With three thousand lines and four days, this doesn't finish. And we don't know the right results. Storing today's behaviour takes a day and covers much more.

### Follow-up

The stored results show that some workers have been paid wrongly for years. Do you repair it on Friday too?

### Follow-up answer

No, not in the same release. If I mix two changes, I can't explain the differences anymore. But I tell the salary office on the same day, with examples, because it's about people's money. They decide what happens. Then it becomes its own change with its own test.

## Q5 · Our refund module has one hundred percent test coverage. On Sunday, this module sent money to the wrong customers. The director asks what our tests are good for. What do you say?

seconds: 120

### Points

- Coverage says that a line ran, not that it was checked
- A test without a real check also gives coverage
- Code that nobody wrote can't be missing in the number
- A low number is a useful warning, a high one is no proof
- Changes the code on purpose and sees if a test turns red
- Writes a test for Sunday's fault first

### Good answer

I would say: our number was good, but it answered another question.

Coverage tells us which lines ran during the tests. It doesn't say that anybody looked at the result. A test that calls the refund and checks only "no error" gives full coverage. The money can go to the wrong person, and the test stays green.

There is a second hole. If we forgot a rule, for example "pay back only to the card of the buyer", there is no line for it. So coverage can't show that it's missing.

What do we do? First, a test that repeats Sunday's fault and is red. Then the repair. After that, for this module, I test the tests. A tool changes small things in the code, a plus to a minus, and runs the tests. If nothing turns red, nobody checks this line. In .NET, Stryker does it. It is slow, so I use it only for money.

I still use coverage, but from the other side: ten percent in a critical module tells me where to begin.

### Many people say

"One hundred percent is not realistic, eighty is a good goal." Then we talk about the number again. If people must reach a number, they write tests that reach the number. Ask what a test would notice, then the refund fault has a chance to be found.

### Follow-up

The director still wants one number about quality in the monthly report. Which one do you offer?

### Follow-up answer

I offer the number of faults that customers found before we did, per month, with one sentence about each serious one. It can't be improved by writing empty tests. If a number from the code is needed, I take the coverage of changed lines, and only as a hint for the review.

## Tips

- For each test, say which fault it would catch. If you can't, the test is not worth much.
- Use the word "behaviour" more often than "method".
- When a test fails in a strange way, first ask if the test is right.
