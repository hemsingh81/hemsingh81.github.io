---
title: Functions, Logic Apps or a job?
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Vivek
role: Integration developer
read: why-functions, why-container-apps
summary: Small pieces of work that start by themselves. Choose between Functions, Logic Apps, WebJobs and container jobs, and defend it.
---

## Intro

Hi, I am Vivek. I connect systems, so I have built many small things that start at night or after an event. I will give you some of them. For each one I want to hear where it lives, and what would make you move it.

## Q1 · When a new employee signs, HR wants a folder, a message in the team chat and a new line in a list. This happens forty times a month. A developer offers a function in C sharp, ready in three days. What do you say?

seconds: 90

### Points

- Chooses Logic Apps for this work
- The connections to chat and files are ready there
- HR can read the flow and see where it stopped
- Forty runs a month make the price per action unimportant
- Code is better when the rules get complicated

### Good answer

I say thank you, and I take Logic Apps.

The work has no difficult rule. It connects three systems, and Logic Apps has ready connectors for files, chat and lists. In a function, the developer writes each of these calls, with sign-in, errors and retries. That is where the three days go.

The second reason is who looks at it. When a folder is missing, HR can open the run and see that step two failed. With a function, they must ask a developer to read the logs.

Logic Apps counts each action. Forty runs with five actions are two hundred actions a month. That is nearly nothing.

The price is that rules in a designer get ugly quickly. If HR comes with fifteen exceptions for each country, I put this part into a small function, and the flow calls it. The two work well together.

### Many people say

"A function, because real developers write code." The code would work. But somebody must maintain it for years, for forty runs a month. And HR loses the picture that shows them where their new colleague got stuck.

### Follow-up

A city uses the same idea for parking tickets. It has eight actions, and it runs two hundred thousand times a day. Still Logic Apps?

### Follow-up answer

No. That is 1.6 million actions a day, and in the pay-per-use plan each one is counted. Now I write a function that reads the tickets from a queue. It handles many of them on one machine, and I can test the rules like normal code. Two or three days of work are worth it here.

## Q2 · Drivers send fifty thousand photos of delivery papers each day. Each photo needs three seconds of our C sharp code. We already pay for a website on App Service. Why not simply use a WebJob there?

seconds: 120

### Points

- A WebJob is free, but it uses the website's machines
- Calculates the work: about forty-two hours of computing a day
- The photos come when the website is busy too
- Functions scale with the queue, apart from the website
- Sets a maximum number of instances to protect the database

### Good answer

It is a fair question, because a WebJob has no extra price. But let me calculate. Fifty thousand photos with three seconds are one hundred and fifty thousand seconds. That is about forty-two hours of work, every day.

So one worker, one photo after the other, never finishes. I need several at the same time, and most photos come in the afternoon. In a WebJob, this work takes the CPU of the website. A WebJob also scales only together with the website.

I choose Functions with a queue in front. When many photos wait, more copies start. At night, nothing runs and nothing costs.

I give it one brake: the maximum number of instances. Without it, hundreds of runs could hit the database at the same moment.

What do I pay? A second thing to deploy, and the photo work isn't free any more. I also have to accept that a photo sometimes comes twice, so the code must allow that.

### Many people say

"A WebJob, because we have already paid for the server." The money argument is good, but only for small work. Here nobody has done the multiplication. After it, everybody sees that the website would work for the photos and not for its visitors.

### Follow-up

The company sells the delivery part. Now two hundred photos come each day. Do you move back to a WebJob?

### Follow-up answer

For a new system, I would take the WebJob now. Two hundred photos are ten minutes of work, and the website doesn't feel it. But I would not move the running function back. It costs almost nothing at this size, and a move costs days and brings new errors. The better design isn't always worth a change.

## Q3 · On the first of each month, a Python program with special system tools calculates for five hours. A colleague read that newer Functions plans have no maximum running time. So we use Functions, right?

seconds: 120

### Points

- No maximum time doesn't mean that nobody stops the run
- Azure can remove the instance during a platform update
- Special system tools are easier in a container
- Chooses a Container Apps job with its own timeout and retries
- Saves the progress, so five hours aren't lost

### Good answer

Your colleague is right about the text, but I would not do it.

The Flex Consumption plan has no fixed maximum for a run. But the machine below can still go away. When Azure updates the platform, a running function gets only some minutes to finish. For a run of three seconds, nobody notices. For five hours, we begin again at zero.

The second fact is the tools. The program needs special system packages. In a container, I install them and test the same image on my laptop. In a normal function app, I get what the platform offers.

So I choose a Container Apps job. It has a timetable, a timeout that I set, and retries. After the work it costs nothing.

A container can also stop in the middle. So I write the result after each step into storage, and the next run continues there.

The price: we have an image, and somebody must update it every month.

### Many people say

"Functions can't run longer than ten minutes, so no." This is the rule of the old Consumption plan only. Newer plans start with a limit of thirty minutes, and we can switch it off. The answer is right, but the reason isn't.

### Follow-up

The calculation is for four hundred shops, and each shop is independent. One shop needs less than a minute. Does this change your mind?

### Follow-up answer

Yes, very much. Now it isn't one long job. It is four hundred short ones. I put one message for each shop into a queue, and functions work on them at the same time. If one shop fails, only that one runs again. Only the Python tools must fit into the function app. If not, the same idea works with container jobs.

## Q4 · In our credit process, a person must agree, and that can take three weeks. Today a timer asks the database each minute: "Is there an answer?" Two cases got lost last month. How would you build it, and with which service?

seconds: 150

### Points

- The wait must be stored, not sit in the memory of a program
- Chooses Durable Functions or Logic Apps, and gives a reason
- The answer of the person wakes up the process
- Adds an end time and a reminder
- Each step must be safe to run twice

### Good answer

The problem isn't the timer. It is that no place knows the whole case. The state is spread over tables, and two cases fell between them.

I want a service that remembers the steps. In Azure I have two: Durable Functions, where I write the steps in code, and Logic Apps, where I draw them.

For credits I choose Durable Functions. The rules are real code: limits, risk classes, exceptions. I want tests and reviews for them. The process saves its progress and then sleeps. It uses no computing time while it waits. When the person clicks "agree", an event wakes it up.

At the same time I start a second timer. After five days, it sends a reminder. After three weeks, the case goes to the team lead.

The price is some strict rules. The code of the process runs again from the start after each pause, so it must not read the clock directly. And a step can run twice after a crash, so "pay the money" first checks if it is already done.

### Many people say

"I check the table every ten seconds, not every minute." Now we ask six times more often, and the two lost cases are still lost. The question isn't how often we look. It is who is responsible for the next step.

### Follow-up

The credit department says: "We change this process every month, and we want to see each step ourselves." Is your choice still right?

### Follow-up answer

Then Logic Apps gets much stronger. They can see each run and each step in a picture, and a small change needs no release of code. I'd keep the risk calculation in a function, and the flow calls it. One limit to check: a run in the pay-per-use plan can last ninety days at most, so three weeks are fine.

## Q5 · A partner is angry: "You called us thirty times for one broken order." The team wants to rebuild the function as a Logic App, because retries are built in there. Does this solve it?

seconds: 120

### Points

- Two layers of retries multiply: three tries times ten deliveries
- Another service brings its own retries and the same problem
- A broken order never gets better by repeating
- Wrong data goes aside at once, only short faults are repeated
- Retries belong in one layer only

### Good answer

No. I think I know where the thirty comes from. The code tries three times. Then the function fails, and the message goes back into the queue. Service Bus delivers it up to ten times by default. Three times ten is thirty.

Each part is harmless alone. Together they are a small attack on our partner.

Logic Apps doesn't help, because it also repeats calls after a timeout or a server error. We would only move the multiplication to another place.

So I repair two things. First, I sort the errors. If the partner says "this order is wrong", a second try can't help. The message goes to the dead-letter queue at once, with a reason, and a person looks at it. If the partner has a timeout, I try again.

Second, only one layer repeats. I take the retries out of the code and leave them to the queue. Or I keep two quick ones in the code and lower the deliveries to three. Then the worst case is six, and I know this number.

### Many people say

"I remove the retries completely." Then the partner is happy, until the first short network problem. Now good orders fail too, and people must repeat them by hand. The difference between a broken order and a broken line is what counts.

### Follow-up

The partner now closes the system each night for two hours. What happens with your orders in this time, and what do you change?

### Follow-up answer

With quick deliveries, all tries are used up in a few minutes, and good orders land in the dead-letter queue. So during these hours I don't call at all. The order goes back as a scheduled message for the time after the break. The closing hours are a setting, because the partner will change them.

## Tips

- Multiply first: number of runs, seconds for each run, actions for each run.
- For each small service, say who sees it when it fails at night.
- Say when you would not move something that works. That is also a decision.
