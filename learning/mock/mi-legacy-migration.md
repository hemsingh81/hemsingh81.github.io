---
title: Moving a legacy system step by step
topic: Architecture
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: arch-change-scale-patterns, dp-strangler-acl, atl-c18, db-cloud-migrations
summary: Replace an old system in small safe steps, move its data, and control the risk.
---

## Intro

Good morning, I am Meera, the CTO. We have a billing system that is eighteen years old, and it still brings in most of our money. I want to know how you would replace it without a bad surprise for the business.

## Q1 · My team wants to stop everything and write the whole system new in one year. What do you tell me?

seconds: 90

### Points

- Advises against one big rewrite, in clear words
- The old system has rules that nobody wrote down
- No value and no feedback until the last day
- The business can't wait a year without changes
- Suggests small steps, each one live and reversible
- Names a case where a full rewrite is fine

### Good answer

I would not do it, and I would say this clearly. First, an eighteen-year-old system has many rules that nobody wrote down. We find them only when something breaks. In a big rewrite, we find all of them on one night. Second, for one year you pay and see nothing. Third, the business will not wait. New tax rules will come, and then we must build them twice, in the old and in the new system. I would go step by step. We take one part, for example the invoice PDF, build it new, send a small number of customers to it, and compare. If it is bad, we go back in minutes. After three months you can see something real. A full rewrite can be right for a small system with few users and clear rules. Your billing system is not that. I would also ask why we want to replace it at all, because that decides which part comes first.

### Many people say
"Good idea. With new technology and clean code, we finally get rid of the old mistakes." Every developer understands this wish. But "one year" is a guess about a system that nobody knows completely. And while the best people build the new one, who looks after the old one that earns the money?

### Follow-up

And if I ask, "Why not just leave it as it is"?

### Follow-up answer

Sometimes that is right. If it is stable, safe and rarely changes, we can leave it. I would check three things: can we still get security updates, do we still have people who understand it, and how long does a change take? If one answer is bad, waiting has a cost too.

## Q2 · Explain the strangler fig approach for our billing system. What do you move first, and how do users reach the right system?

seconds: 120

### Points

- New parts grow around the old, until it is empty
- Puts a routing layer in front of the old system
- First piece: small, useful, with few connections
- Doesn't start with the most dangerous part
- Uses a translation layer, so old models don't spread
- Moves users in small groups, and can go back

### Good answer

The name comes from a plant that grows around a tree. We build new parts around the old system, and piece by piece they take over, until the old one has nothing to do. First I put a layer in front, for example an API gateway or a reverse proxy. On the first day it sends everything to the old system. Nothing changes, but now we have a switch. Then I choose the first piece. It should be useful for the business, but have few connections. For you, maybe sending invoices by email. I don't start with the price calculation. It is the most dangerous part, and the team must first learn the way. The new part talks to the old system through a small translation layer, often called an anti-corruption layer. So the strange names and codes of the old system don't enter our new code. Then I move the users in groups: our own staff, then five percent, then more. If the errors go up, I switch back.

### Many people say
"We move the customer data first, because everything depends on it." It sounds like building a house from the ground. But "everything depends on it" is a reason against it. We must connect each old part to the new one before anybody sees a result. A first step should have few connections.

### Follow-up

The old system is a desktop program with a shared database. There is no web request to route. What now?

### Follow-up answer

Then I look for another place to cut. It can be the database, where I follow the changes with change data capture. It can be a nightly file that other systems read. Or I add a small switch inside the old code that calls the new service. It is slower, but the idea is the same.

## Q3 · During the move, both the old and the new system need customer data. How do you keep it correct?

seconds: 150

### Points

- One system owns each piece of data at any time
- Avoids writing to both systems from the application code
- Copies changes one way, with change data capture or events
- Compares both sides regularly with counts and sums
- Changes the owner in one planned step per area
- Keeps a way back until the new side is proven

### Good answer

My first rule is one owner. For each piece of data, only one system can change it at a time. At the beginning, the old system owns the customers. The new one has a copy that it only reads. I fill the copy once, and then I follow each change with change data capture, a tool that reads the database log. I don't let the application write into both databases. Second rule, I compare. Every night, a job checks counts and sums and also some full rows. Then I change the owner for this area. In a short planned window, we stop writes in the old system, wait until the last changes have arrived, and open writes in the new one. Now I copy in the other direction, so the old reports still work, and I have a way back. I try not to have two-way copying for the same field, because then two people can change the same thing.

### Many people say
"The application writes every change into both databases, so they are always the same." It is quick to build, and it works in the test. In real life, one write succeeds and the other one fails. An old nightly job also changes data without using our code. The two sides become different, and nobody gets an error.

### Follow-up

We find thousands of customers with broken data, such as birth dates in the year 1900. Do you clean them during the move?

### Follow-up answer

I separate the two things. First I ask why. Maybe 1900 means "unknown", and some code depends on it. During the move I translate it to a clear "unknown", and I keep the original value. The real cleaning is a business task with an owner. If I mix both, I can't compare old and new.

## Q4 · It is the first night of the new invoice part. Three percent of the new invoices have a different total than the old system. What do you do?

seconds: 150

### Points

- Holds the new invoices, so none go to customers
- Switches back to the old system as planned
- Groups the differences and looks for a common reason
- Checks if the old or the new number is right
- Lets finance decide on the correct rule
- Next time, runs both in parallel before going live

### Good answer

First, no wrong invoice goes out. I stop the sending, and I switch these customers back to the old system. We agreed on this limit before the night, so it is not a discussion at two o'clock. If some invoices were already sent, I tell you and finance immediately, with the list. Then we study the three percent. I group them. Maybe all have a discount and two tax rates. Often it is one or two reasons, such as rounding each line instead of rounding the total. Then comes the interesting question: who is right? It can be the new system, because the old one has a bug. I don't decide this alone. Finance decides which rule is correct, and we write it down as a test. The better way is a parallel run. For two months, both systems calculate each invoice, only the old one sends it, and a job compares them. We go live when we can explain every difference.

### Many people say
"Three percent is not much. We correct these by hand and continue." For a search page, this could be fine. But a wrong invoice goes to a customer, and it also enters the accounts. And this was only one night. At the end of the month, other kinds of invoices come, and we don't know their mistakes yet.

### Follow-up

How do you explain the delay to the board next morning?

### Follow-up answer

I say it in three sentences. No customer got a wrong invoice because our safety check worked. We found one rounding rule that nobody had written down. We correct it, compare for two weeks, and then try again. I give a date for the next decision, not a promise that nothing will happen.

## Q5 · Should the new system do exactly the same as the old one, including its strange behaviour?

seconds: 120

### Points

- Not simply yes or no, decides case by case
- Many old functions are not used by anybody
- Measures real use before building anything again
- Some strange behaviour is a rule others depend on
- Keeps behaviour first, changes it later as separate step
- The business owner decides, and the decision is written

### Good answer

"Exactly the same" sounds safe, but it can be the most expensive answer. So I look at three groups. First, functions that nobody uses. In old systems, there are always some. I measure the real use for some months, including month end and year end, and then I ask to drop them. We don't build them again. Second, real business rules that only look strange. Maybe one customer gets invoices on the third day, because of a contract. We keep these, and now we write down why. Third, real bugs that others got used to. Perhaps another system subtracts one cent, because it knows about our bug. Here I keep the behaviour during the move, and I correct it later as a separate change. If I move and improve at the same time, I can't say why a number is different. For every strange thing, a person from the business decides, and we write it in a list. The developer shouldn't decide alone at his desk.

### Many people say
"Yes, exactly the same. Then nobody can complain, and we can compare both systems." Easy comparing is a real advantage. But the team would also rebuild screens that nobody has opened for years. At the end, the CTO asks what is better now, and the honest answer is "nothing yet".

### Follow-up

When do you tell me that the migration is finished?

### Follow-up answer

When the old system is switched off, not when the new one is live. Many projects stop at ninety percent, and then you pay for two systems for years. So I plan the end from the start: the last users, the old reports, the archive for the law, and the date to turn it off.

## Tips

- Start with the business risk and the money, then speak about technology.
- For every step, say how you go back.
- Mention the end: switching off the old system is part of the plan.
