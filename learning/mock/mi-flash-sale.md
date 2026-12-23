---
title: Design a flash sale checkout
topic: System design
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: sd-case-flash-sale, sc-s1-c1, arch-data-workflow-patterns, arch-change-scale-patterns
summary: One thousand phones, one million buyers, and no phone sold twice.
---

## Intro

Hello, I am Meera, the CTO. We will design one thing today: a flash sale that starts at twelve o'clock, with one thousand phones and about one million people who want one. I will play the business side too, so ask me if something is not clear.

## Q1 · Before you draw anything, which promises must this system keep, and which can we give up?

seconds: 120

### Points

- We never sell more phones than we have
- Nobody pays twice, and nobody pays without getting a phone
- The rest of the shop keeps working during the sale
- The order of buyers is fair and we can explain it
- Accepts that the shown stock number can be a little old
- Asks for the limit per customer and the time allowed to pay

### Good answer

I start with the promises, because they decide the design.

First, we never sell phone number one thousand and one. Second, nobody pays twice, and nobody pays and gets nothing. Third, the normal shop stays alive. If the sale kills the grocery orders, we lose more than we win. Fourth, the sale is fair, and customer support can explain how we chose the buyers.

Then I say what we can give up. The number "347 left" on the page may be two seconds old. Not everybody gets in at twelve, some people wait. The confirmation email can come five minutes later.

I would ask you two things. How many phones can one customer buy? And how long can a buyer hold a phone before paying? I will assume one phone each and ten minutes.

One more thought: 999,000 people will go home without a phone. So a quick and honest "sold out" is also a main feature, not an error case.

### Many people say
"The system must be fast, scalable and always available." Nobody will disagree, and this is the problem: it decides nothing. A very fast system that sells 1,200 phones has failed. A useful promise is one that a tester can check after the sale with yes or no.

### Follow-up

Which of these promises is the most expensive one?

### Follow-up answer

Fairness, I think. Exact stock is one careful database update. Fairness needs a waiting room, protection against bots, limits per customer and clear rules. So I would ask the business how fair is fair enough. A random draw among early visitors is cheaper than a perfect queue, and easier to defend.

## Q2 · A thousand people press buy in the same second. How do you make sure that you never sell more than you have?

seconds: 150

### Points

- Reading the stock first and writing it later is wrong
- One atomic step: reduce stock only if some is left
- Makes a reservation with an end time, not a final sale
- Expired reservations give the phone back to the stock
- A fast counter in Redis can turn most people away early
- The database makes the final decision

### Good answer

The classic mistake is two steps: read the stock, see one phone, then write zero. Two servers can both read one, and both sell it.

So I do it in one atomic step in the database: reduce the stock by one where the stock is greater than zero. If one row changed, you have a phone. If no row changed, it is sold out. The database lets only one update change that row at a time, so this is safe.

In the same transaction I write a reservation with the customer and an end time, ten minutes from now. If the payment succeeds, it becomes an order. If the time ends, a job gives the phone back.

One hot row can be slow with very many buyers. So I put a counter in Redis in front. It counts down atomically, and when it is empty, people are refused at once. Only a little more than one thousand requests reach the database. The database has the final word.

### Many people say
"I put a lock around the code, so only one request can read the stock." On one server, this works. But a second server has its own lock and knows nothing about the first. A shared lock in Redis is better, but it can expire while its owner is still working.

### Follow-up

The job that returns expired phones runs twice at the same moment. What stops it from returning a phone twice?

### Follow-up answer

The job changes the status from "reserved" to "expired" only where it is still "reserved". It adds the phone back in the same transaction, and only if a row really changed. The second run finds nothing to change, so it adds nothing.

## Q3 · One million people come for one thousand phones. How do you let them in, and how do you keep it fair?

seconds: 150

### Points

- Serves the sale page from the CDN, not from our servers
- Puts a waiting room in front of the checkout
- Gives everybody who came before the start a random place
- Lets people in only as fast as the checkout can work
- Checks a signed token at checkout, so nobody can jump in
- Tells the rest quickly when the phones are sold out

### Good answer

The sale page is static and comes from the CDN. One million people can refresh it, and our servers feel almost nothing.

Then there is a waiting room. People who come before twelve get a random place when the sale starts. So a person with a faster network has no advantage.

The waiting room lets people in at the speed that the checkout can take. If our test shows two hundred checkouts per second, it opens the door for about two hundred. Each person gets a signed token with a short life, tied to the account. The checkout refuses a request without a valid token, so nobody can call it directly.

For bots I require an account that existed before the sale, limit one phone per account and address, and limit requests.

When all phones are reserved, I tell the people in the queue honestly: "All phones are held now. A few may come back." When they are paid, I say "sold out" and close the queue.

### Many people say
"First come, first served. Everybody knows this rule, so it is fair." In a real shop, it is fair. Online, hundreds of thousands press in the same second, and the order depends on the network. A script is always faster than a finger, so this rule gives the phones to the bots.

### Follow-up

How do you keep the normal shop safe while this happens?

### Follow-up answer

The sale gets its own servers, its own Redis and its own stock table or database, with separate limits. Shared services like login and payment get a fixed share for the sale. So if the sale is full, only the sale is slow. The person who buys rice notices nothing.

## Q4 · It is five minutes past twelve. The payment provider now needs thirty seconds, and some calls end with a timeout. Hundreds of people hold a phone. What do you do?

seconds: 150

### Points

- A timeout does not mean that the payment failed
- Marks the payment as pending and never charges blindly again
- Uses the same idempotency key, so a retry cannot charge twice
- Asks the provider for the status, or waits for its message
- Gives pending buyers more time and tells them so
- Lets fewer new people in until the provider is healthy

### Good answer

The most important thing: a timeout is not a failure. The money may already be taken. So I never say "failed, please pay again".

The order goes to the state "payment pending". Every payment has an idempotency key, which is a unique id for this one payment. If I send it again with the same key, the provider does not charge a second time. Then I find the truth: I ask for the status, or I wait for the provider's callback.

For the buyers who hold a phone, I make the reservation longer and show a clear message: "Your phone is safe. We are checking your payment."

The waiting room lets fewer people in, because more payments only make the provider slower. If we have a second provider, I send only new payments there, never the pending ones.

After the sale I compare our orders with the provider's report. If somebody paid but has no phone, we refund at once, and we tell the person before they call us.

### Many people say
"We try three times, and then we tell the customer that the payment failed." Trying again is fine with the same key. But the word "failed" is dangerous. The customer takes another card and pays again. For the provider this is a new payment with a new key, so nothing stops the double charge.

### Follow-up

A payment succeeds after the reservation has ended, and the phone has gone to another person. What now?

### Follow-up answer

First I try to reserve another phone, because some may have come back. If there is none, I refund automatically and send an honest message. The business may add a small gift. To make this rare, a reservation with a pending payment does not expire before we know the result.

## Q5 · Your Redis counter says forty phones left. The Redis primary dies and a replica takes over. What can go wrong?

seconds: 150

### Points

- Redis copies data to replicas asynchronously, so last changes can be lost
- The new primary can show more phones than really exist
- Buyers pass the gate, but the database still refuses extra sales
- Closes the gate and calculates the counter again from the database
- Without the database check, we would really sell too many

### Good answer

Redis replication is normally asynchronous. The primary answers "yes, you have one", and copies the change to the replica a little later. If it dies in between, the last changes are lost. So the real number is forty, but the new primary may say forty-three. Three people too many can pass the gate.

In my design this is only a small problem. The gate is not the truth. Each of these people must still pass the database update, "reduce if greater than zero". The database refuses the last three, and they see "sold out".

If somebody uses Redis alone as the stock, this failover really sells three phones that do not exist.

To repair it, I close the gate for a few seconds. I calculate the free number again from the database: total, minus sold, minus active reservations. I set the counter and open again. The Redis command WAIT can make the loss less likely, but it does not give a full guarantee.

### Many people say
"Nothing, this is why we have a replica." The replica does its job: the sale continues after a short break. But "it runs again" doesn't mean "it knows everything". The difficult part is that no error appears. The counter shows a normal number, and it is a little wrong.

### Follow-up

And if the counter is too low instead of too high?

### Follow-up answer

Then we refuse people although phones are left, and no error tells us. So a small job compares the counter with the database every few seconds during the sale and corrects it. Unsold phones cost money too, so I also put this difference on the live dashboard.

## Tips

- State the promises first. An architect is judged on what must never happen.
- For every step ask yourself, "What if this happens twice, and what if I never get the answer?"
- Say what the customer sees in each failure. A CTO listens for this.
