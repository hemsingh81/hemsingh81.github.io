---
title: I am the CEO, so explain it to me
topic: Leadership
level: Architect
minutes: 25
interviewer: Sunita
role: CEO, founder
read: ea-exec-communication, daily-jargon
summary: Old code, an outage, a bigger cloud bill, a red risk and one drawing for the board, all in words that lead to a decision.
---

## Intro

Good morning, I am Sunita. I started this company with one bakery, and today we have ninety, plus an online shop. I don't know much about software, but I decide about the money for it. So talk to me, not to a developer, and tell me what you need from me.

## Q1 · Your team wants three months for "technical debt". My ninety bakeries need new things too. Why should I pay for work that no customer will ever see?

seconds: 120

### Points

- Begins with something the CEO notices herself, not with code
- Shows with her own numbers how changes became slower
- Asks for one small part first, not for three months
- Promises a result that she can check
- Says that some old code can stay as it is

### Good answer

You do see it, but under another name. Two years ago, a new cake in the online shop needed two days. The last one needed three weeks. The people are the same. The price rules are in five different places now, and each time we must find and test all five.

So you already pay for it, a little with every wish that you have.

But I don't ask you for three months. I ask for three weeks, only for the price rules. After that, a new product with a special price should again be online in three days. You can check this yourself with the next festival cake. If it isn't true, you don't give me more time.

And I'm honest about the rest. We also have old code that is ugly, but nobody touches it, and it works. That one can stay.

So what I need from you today is: three weeks, and the festival cake as the test.

### Many people say

"Technical debt is like a loan, and we must pay the interest." The picture is right, and every CEO has heard it. But it gives no reason to act now. Her own three weeks for one cake is a fact, and she can't forget it.

### Follow-up

I say no. We need the new customer card first. What do you do?

### Follow-up answer

I accept it, and I tell you one thing before: "The card also needs the price rules. In the plan, about two weeks are only for the five places. If we first bring them together, the card costs nearly the same time, and the next thing gets cheaper." So I connect the repair with something you want.

## Q2 · Yesterday nobody could order online for fifty minutes. In one minute I call our biggest customer, a hotel group. I will repeat your words. What do I say?

seconds: 90

### Points

- Begins with what the customer felt, in time and orders
- Says what is true now
- Says what is safe only if it has been checked
- Gives no cause that is not sure yet
- Promises one next message with a day and time

### Good answer

You can say this:

"Yesterday, from ten past nine until ten o'clock, you could not order. It works again since then. We checked your orders: the ones you sent before are all here, and nothing was charged twice. Two of your hotels tried to order in this time. We have called both, and their bread is coming this morning. We don't know the full reason yet. I will call you tomorrow at four and tell you what we changed."

That is all. Let me explain two things quickly.

I say "we checked" because we really did. If we had not finished, I'd say: "We are still checking the orders." A nice sentence that is wrong tomorrow costs more than the outage.

And I don't give you a cause. We have an idea, but it is only an idea. If you say today that it was the database, and tomorrow it was something else, the customer thinks that we don't know our own system.

### Many people say

"The connection pool was exhausted after a deployment, but we did a rollback." Every word may be true. But the CEO can't repeat it, and the customer still doesn't know if the orders are safe. Say first what it meant for them.

### Follow-up

The customer asks me: "Can you promise that it never happens again?" What do I answer?

### Follow-up answer

Please don't promise that. Say: "Nobody can honestly promise this. What I can promise: we find the reason and repair it. And if anything stops the shop, you get a call within fifteen minutes, with a phone number where your hotels can order." The second part helps them more, because they can plan with it.

## Q3 · Our cloud bill grew by a third in one year. The number of orders grew by half. Finance wants to start a big saving programme. Should I sign it?

seconds: 120

### Points

- Compares cost with orders: each order costs less than last year
- So the bill alone is not a sign of waste
- Still asks which part grows with orders and which part doesn't
- Suggests a small check, not a big programme
- Gives the CEO one number to follow each month

### Good answer

Not yet. First look at both numbers together. Last year, let us say, the cloud cost one hundred for one hundred orders. Now it costs one hundred and thirty-three for one hundred and fifty orders. So one order costs about eleven percent less than before. That is a sign of health, not of waste.

But I don't say that everything is perfect. The average can hide something. So I'd split the bill into two parts. One part should grow with orders: the shop, the payments. The other part should not: test systems, old copies of data, machines that run at night for nobody. If the second part grew too, we have real waste there.

Two people can check this in one week. Then we talk about a programme, or only about a list of five things to switch off.

And from now on I would show you one number each month: the cloud cost per order. If this number goes up two times in a row, ask me hard questions.

### Many people say

"Yes, there is always something to save in the cloud." It is often true, and finance will like it. But it answers another question. The CEO wants to know if the growth is a problem, and nobody has compared it with the business yet.

### Follow-up

In summer our orders fall by half. Will the cloud bill also fall by half?

### Follow-up answer

No. One part goes down with the orders, if it is built to become smaller by itself. Another part stays: the database, stored data, the monitoring, and contracts for a fixed amount. So in summer the cost per order goes up, and this is normal. I would compare July with last July, not with December.

## Q4 · Your risk list says: "Database failure. Probability medium, impact high." It is red. I looked at it for a long time, and I don't know what you want from me. Make it better.

seconds: 120

### Points

- Admits that a colour is not a question she can decide on
- Describes what happens in the business, with hours and shops
- Gives two or three choices with their cost and remaining risk
- Recommends one of them
- Says until when a decision is needed

### Good answer

You are right. The list tells you to be worried, but not what to do. Let me say it again.

"All online orders are in one database. If its data gets damaged, we need about nine hours to bring it back. In this time, nobody can order. We tested it in May.

You have three choices. One: we leave it. Then please know that a full morning can be lost. Two: we practise and prepare the recovery better. It takes two people three weeks, and we come down to about two hours. Three: we keep a second system ready all the time. That is much more expensive, each month, and it brings us to some minutes.

I recommend number two. I'd like your answer before October, because in November the festival orders start."

"Medium" means something different for each person who reads it. A lost morning means the same for all of us.

### Many people say

"I would explain what probability and impact mean and add more colours." Then the list is easier to read, but still nobody decides anything. She did not fail to understand the table. The table failed to ask her something.

### Follow-up

I choose number one. We leave it. What do you do with that?

### Follow-up answer

I write it down: you accept that we may lose up to a full morning, the reason, and the day when we look again, for example after the festival. Then I do the free things anyway: a list of phone numbers for the hotels, and a paper form for orders in the bakeries.

## Q5 · Tomorrow the board decides if we replace the order system. You have one drawing. Your architect made one with thirty boxes, and every box is correct. What is on yours?

seconds: 120

### Points

- Starts from the decision: what must the board say yes or no to?
- Draws the way of one order, in five or six steps
- Uses business words, no product names
- Shows where it hurts today, and what changes after the yes
- Tests it with a person who was not in the project

### Good answer

The drawing with thirty boxes answers the question "how is it built?". The board has another question: "Why should we pay, and what do we get?"

I draw the way of one order, from left to right. The customer orders, we check the stock, we bake, we pack, we deliver, we get the money. Six steps, in words that a baker would use.

Then I mark one place in red. Between "order" and "stock", a person types the orders again each morning. Below it I write: "Four hours a day, and about ten wrong deliveries each week."

Under this line I draw the same six steps after the project. The red place is gone. The rest stays in grey, because the board should also see what we don't touch.

Before the meeting I show it for half a minute to somebody from accounting. Then I take it away and ask: "What do we want from the board?" If they can't tell me, I draw it again.

The thirty boxes stay in my bag, for questions.

### Many people say

"I take the big one and explain it slowly, so that they see how complex it is." Then ten minutes go into boxes, and somebody asks about a small one in the corner. The board doesn't need to feel that it is complex. It needs to decide.

### Follow-up

One board member knows IT well. They say: "This is too simple. Where is security?" What do you do?

### Follow-up answer

I say: "You are right, it is not on this page." Then two sentences: customer data stays in our own system, and an outside company tests it before the start. I offer them thirty minutes with the detailed drawing after the meeting. I don't open it now, because the other people would lose the question that they must decide.

## Tips

- Begin with what you need: a decision, money, or only attention.
- Take the numbers of the business, like hours, orders and shops. Don't talk about CPU and pods.
- Listen to your last sentence. If the CEO can't repeat it to somebody else, make it shorter.
