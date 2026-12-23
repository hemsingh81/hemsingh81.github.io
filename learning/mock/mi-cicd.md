---
title: Release on a normal Tuesday
topic: Operations
level: Senior
minutes: 25
interviewer: Vivek
role: Full-stack developer
read: services-deployments, net-azure-devops, db-schema-migrations, azs-observability-devops
summary: Pipelines people trust, ways to deploy without downtime, database changes in small steps, and what rollback can't repair.
---

## Intro

Hi, I am Vivek. In my last project, we released only at night, and everybody was afraid. Now we want to release on a normal day, in office hours. I want to know how you would take us there.

## Q1 · Describe a good pipeline to me, from the pull request to production.

seconds: 90

### Points

- Runs a quick build and tests on every pull request
- Builds the package once and uses the same one everywhere
- Checks code and packages for known security problems
- Uses short-lived identity, no saved cloud passwords
- Tests the running app after each deployment
- Production goes in steps, with an automatic stop

### Good answer

On the pull request, I want a quick answer, in less than ten minutes. Build, unit tests, code rules, and a check for known security problems in our packages. Another person reviews the change.

After the merge, we build the package one time. The same package goes to test, then to staging, then to production. Only the settings are different.

The pipeline signs in to Azure with a federated identity. So there is no cloud password saved in the pipeline that somebody could steal.

After each deployment, some short tests run against the real address. Can I sign in? Can I create an order?

For production, we start with a small part of the users and watch the errors and the response time. If they get worse, the pipeline stops by itself.

So the release is a boring event. For example, a small text change can be live in one hour, on a Tuesday, with nobody waiting at night.

### Many people say
"Build, test, deploy to staging, and then to production after an approval." The order is right, and most pipelines look like this. But who notices a bad release, and what stops it? Some teams also build again for each stage. Then production gets a package that nobody has tested.

### Follow-up

Do you still want a person to approve before production?

### Follow-up answer

It depends on the rules of the company. If a bank needs a second person, we keep it, and the pipeline records the name and time. But an approval where nobody looks at anything gives no safety. I prefer good tests, small changes and a slow start in production. Then the person approves with facts.

## Q2 · Rolling, blue-green or canary. Which one do you choose for a payments API, and why?

seconds: 120

### Points

- Rolling replaces the copies step by step, simple and cheap
- Blue-green has two full environments and switches the traffic
- Canary sends a small part of real traffic first
- Chooses canary for payments, because a mistake hurts few customers
- Says what is measured before going from step to step
- Old and new version run together, so both must understand the data

### Good answer

Rolling is the simple way. We replace the copies one after another. It is cheap, but a problem reaches more users with every step.

Blue-green means two full environments. The new version waits on green. We test it, then switch all the traffic. We can go back very quickly. But we pay for two environments, and after the switch, all users get the new version at the same time.

Canary sends a small part of real traffic to the new version, for example five percent. If all is good, we go to twenty-five, and then to everybody.

For payments, I choose canary. If there is a mistake, it touches few customers. But I need good numbers. I compare failed payments, response time and declined cards between the old and the new version, for at least half an hour in each step.

In all three ways, both versions can run together for some time. So both must understand the same database and the same messages.

### Many people say
"Blue-green, because there is no downtime and we can switch back at once." Both are true. But the other two can also work without downtime, so this isn't the difference. For payments, ask how many customers use the new version before we notice a mistake. After a blue-green switch, it's everybody.

### Follow-up

Our payments API has very little traffic at night. Is a canary at night a good idea?

### Follow-up answer

No. With few payments, five percent is maybe two requests. That tells us nothing, and the first real traffic in the morning becomes the test. I would release in the day, when there is enough traffic and the team is awake. Or I send test payments through the new version first.

## Q3 · We must rename a column in the customer table. The application must stay online the whole time. How do you do it?

seconds: 150

### Points

- Never renames directly, because running code uses the old name
- First adds the new column, and the old one stays
- New code writes to both columns
- Copies the old data in small batches
- Moves reading to the new column, then stops writing the old
- Removes the old column in a later release

### Good answer

If I rename it directly, every running copy of the app that uses the old name fails in the same second. So I do it in small steps, and each step is safe alone. People call this expand and contract.

Step one: I add the new column. It may be empty. The old code does not notice it.

Step two: I release code that writes to both columns but still reads the old one.

Step three: I copy the old values into the new column. I do it in small batches, for example a thousand rows at a time, so that I don't lock the table for long.

Step four: I check that both columns are equal, and then I release code that reads the new column.

Step five: after some days without problems, the code stops writing to the old column. In a later release, I remove it.

It is four or five small releases. But at each step, I can go back.

### Many people say
"I do it at night in a short maintenance window, a rename takes only a second." The rename itself is really quick. But the condition was to stay online the whole time. The app and the database must also change in the same moment. If one of them fails, both must go back, at night and in a hurry.

### Follow-up

Who runs the database change? The app when it starts, or the pipeline?

### Follow-up answer

The pipeline, as its own step before the new code. If the app does it at the start, several copies can try it at the same time. Then every app also needs the right to change tables, and that is too much power. I also want to see the SQL in the pull request before it runs.

## Q4 · Our pipeline takes seventy minutes, and one time in four it fails for no clear reason. People just press run again. What do you do?

seconds: 120

### Points

- Says the danger is that nobody trusts a red result anymore
- Measures which steps are slow and which tests fail randomly
- Moves random tests out of the way, with an owner and a date
- Repairs the usual reasons: shared data, time and order of tests
- Runs steps in parallel and keeps only quick tests before merge

### Good answer

The slow time is bad, but the random failures are worse. When people press run again without looking, one day they will do it with a real bug.

First I measure for two weeks. Which steps take the most time? Which tests fail, and then succeed with the same code?

I take these tests out of the main path into a separate run, so they don't block people. Each one gets an owner and a date. If nobody repairs it, we delete it and say so openly.

The reasons are often the same. Tests share the same data, or they wait a fixed two seconds, or they need another test to run first. Each test should make its own data.

Then the time. I run independent steps in parallel and cache the packages. Before the merge, I keep the unit tests and a few important integration tests. The long browser tests run after the merge.

My goal is ten to fifteen minutes, and every red result means something.

### Many people say
"I add an automatic retry, so a failed test runs up to three times." The pipeline is green more often, and people are happy. But a random failure can also be a real bug, for example when two requests come in the same moment. The retry hides exactly this kind of bug from us.

### Follow-up

The manager says there is no time for this, the features are more important. What do you say?

### Follow-up answer

I use his numbers. If twenty people wait one hour a day and repeat one run in four, we lose many working hours every week. I ask for one person for two weeks, with one goal, less than twenty minutes. Then I show the result. I don't ask for a big project.

## Q5 · A developer says, we don't need more tests, because we can always roll back to the old version in two minutes. When is he wrong?

seconds: 120

### Points

- Rollback brings back the code, not the data
- The old code may not understand data written by the new code
- Emails, payments and messages already sent can't be taken back
- Wrong data must be repaired even after the rollback
- Checks before the release that the old version still works
- Uses a feature switch to turn off one part quickly

### Good answer

Quick rollback is very good, and I want it too. But it brings back only the code. It does not bring back the world.

Think of a new version that saves the order status as a new word, for example, partly shipped. After twenty minutes, we roll back. The old code reads this word, does not know it, and fails. Now the old version is broken too.

Or a bug calculates the wrong price for ten minutes. The rollback stops it, but three hundred orders are wrong. Emails are sent, and cards are charged. Somebody must repair each one.

So I do three things. Before a release, we test that the old version can work with the new data. If a database change can't go back, it goes in a separate release. And risky features are behind a switch, so I can turn off one feature without a deployment.

Tests are still needed, because the cheapest bug is the one that never reached a customer.

### Many people say
"He's wrong, because tests are best practice and we need good coverage." Few people will disagree, but it doesn't answer his argument. He believes that every mistake can be taken back. One question is stronger than a rule: "How do you roll back an email that the customer has already read?"

### Follow-up

Sometimes rollback is not possible. What is your plan then?

### Follow-up answer

Then we go forward with a small repair. That works only if the pipeline is quick and we trust it, also in an emergency. First I turn off the feature or stop the damage at the gateway. Then we change only what is needed, review it with two people, and release with the same steps.

## Tips

- Speak about small changes. Small releases are the reason why the other ideas work.
- When you hear "database", say that old and new code run at the same time.
- Give one number for speed and one for safety, for example minutes to production and failed releases.
