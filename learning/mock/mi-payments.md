---
title: Money must never be lost or counted twice
topic: Domain
level: Architect
minutes: 25
interviewer: Arjun
role: Architect
read: fin-ledger, fin-payments, fin-risk-settlement, fin-interview-tier2
summary: Ledger, double payments, settlement and a morning when the bank and our books don't agree.
---

## Intro

Hi, I am Arjun, I am an architect for our payment and trading systems. In this field a small mistake is real money of a real person. I will ask how you keep the numbers right when things fail. You can draw if it helps, but please explain in words too.

## Q1 · Why do we need a ledger? Is one balance column per customer not enough?

seconds: 90

### Points

- Says a balance column shows the result, not how we got there
- Explains double entry: every movement has two sides that are equal
- Says entries are never changed or deleted
- Corrects a mistake with a new, opposite entry
- Says the balance is calculated from entries, and may be stored for speed

### Good answer

One column is not enough, because it only shows the result. If a customer says "yesterday I had 5,000 rupees, now I have 3,000", I can't explain it. And if a program writes a wrong value, the old one is gone.

A ledger stores each movement. With double entry, every movement has at least two sides, and they must be equal. If a customer pays 500 rupees to a shop, the customer's account goes down by 500 and the shop's account goes up by 500. The total stays zero. So money can't appear or disappear without someone seeing it.

Entries are never changed and never deleted. If we made a mistake, we add a new entry in the other direction. Then the history shows the mistake and the correction. An auditor wants exactly this.

The balance is the sum of the entries. For speed, I also store a balance and update it in the same database transaction. But the entries are the truth, and a check compares both every day.

### Many people say
"One balance column is enough, and we write every change to a log file." The candidate feels that history is needed, which is good. But a log is written separately, so a line can be missing after a crash. Nothing forces the log and the balance to agree. For money, the history must be the main data.

### Follow-up

Which data type would you use for the amounts?

### Follow-up answer

Never a floating point number, because it can't store many decimal values exactly, like 0.10. I use an exact decimal type, or whole numbers in the smallest unit, such as paise. The currency is always stored with the amount, because not all currencies have two decimal places. And the rounding rule is written down once.

## Q2 · A customer presses Pay, the network breaks, and he presses Pay again. How do you make sure he pays only once?

seconds: 120

### Points

- Uses an idempotency key, one unique number per payment intention
- Creates the key before the first try and reuses it
- Stores the key with a unique rule in the database
- Returns the first result again for the second request
- Sends the same key to the payment partner too
- Says that only disabling the button is not enough

### Good answer

I use an idempotency key. That is one unique number for one payment intention. The app creates it when the checkout page opens, before the first press. Every retry sends the same number.

On the server, I first insert this key into a table with a unique rule. If it is already there, I don't pay again. I return the stored result. If the first request is still running, I say "in progress". The unique rule is important, because two requests can arrive in the same millisecond. First reading and then writing would let both through.

I also store what the request said, the amount and the order. The same key with another amount is an error.

Then I send a key to the payment partner as well, because our own retry could also create a second payment there.

Disabling the button in the app is nice for the user, but it's not protection. The phone can restart, or the network can repeat the request.

### Many people say
"Before I pay, I check if there is already a payment for this order." The idea is near the right one, and it works in every test with one user. In real life, both requests check at the same moment and both find nothing. The database must refuse the second one, not an "if" in the code.

### Follow-up

The customer really wants to buy the same thing twice. Do you block him?

### Follow-up answer

No. A second purchase is a new checkout, so it gets a new key. The key belongs to the intention, not to the content. If I compared only customer and amount, I would block honest purchases. But I can show a friendly question: "You paid the same amount one minute ago. Do you want to pay again?"

## Q3 · The screen says "payment successful". Is the money now in the shop's bank account?

seconds: 120

### Points

- Says no, the message and the movement of money are different steps
- Explains authorisation: the bank agrees and holds the amount
- Explains capture: the shop asks for the money
- Explains settlement: banks really move the money, often days later
- Shows these steps as separate states in the system and ledger

### Good answer

Usually not. With a card payment there are several steps. First authorisation: the customer's bank says yes and holds the amount. No money has moved yet. Then capture: the shop asks for the money, often when the goods are sent. Then clearing and settlement: the banks exchange the details, calculate who owes whom, and really move the money. That is often one or more working days later, and fees are taken away.

Other payment types are different. An instant bank transfer can reach the receiver in seconds, but the banks may still settle between themselves in groups later.

For the design this means: "successful" is not one state. I have authorised, captured, settled, refunded, and failed. In the ledger, captured money first goes to an account like "receivable from the payment partner". Only when the bank file arrives, I move it to the bank account.

If a team forgets this, the shop sees money that is not there yet, and pays it out too early. That is a real loss.

### Many people say
"Yes, because the bank confirmed the payment." The bank did confirm something, but only that the customer has the money and that it is held. A held amount can also be released again, if nobody captures it in time. So a shop can have a successful message and still never get the money.

### Follow-up

In share trading, people say T plus one. What does it mean for our system?

### Follow-up answer

The trade happens today, and shares and money change hands on the next working day. So after the trade, we have only a short time to confirm details, repair mistakes and make sure that shares and money are there. If a job at night fails, there is little time to repeat it. I need holiday calendars and early alerts.

## Q4 · This morning the bank file has 1,240 payments, but our ledger has only 1,236. What do you do?

seconds: 150

### Points

- Matches both lists by a unique reference, not only by count
- Checks both directions and also the amounts
- Looks at usual reasons: cut-off time, lost message, crash after payment
- Books the open items to a suspense account until they are clear
- Corrects with new entries, approved by a second person
- Repairs the reason and makes the check automatic

### Good answer

First, I don't touch the ledger to make the numbers equal. I match both lists by the unique payment reference. I check both directions, because it could also be five missing on our side and one at the bank. And I compare the amounts.

Say the bank has four payments that we don't. I look at the times. Close to midnight, it may only be a different cut-off time. If not, maybe the bank finished the payment, but our service crashed or lost the message.

The money is real, so I book it, but to a suspense account. That is an account for money we can't explain yet. The customers must also get their orders or their money back today, so support gets the list.

When the reason is clear, we make a correcting entry, and a second person approves it. Then I repair the cause. For example, we ask the bank about every payment that stays open too long. And this matching runs automatically each morning, with an alert.

### Many people say
"I find the four missing payments and insert them into the ledger." Then the numbers are equal, and everybody is calm. But nobody knows why they were missing, so tomorrow there may be six. And if they arrive late by themselves, they are in the ledger twice. The reason comes before the correction.

### Follow-up

The counts are equal, 1,240 and 1,240. Can we go home?

### Follow-up answer

No. Equal counts can hide two mistakes: one payment missing and another one double. I also compare the sum, and then each payment by reference, amount, currency and status. Only when every line has a partner, the day is closed. And the age of open items is important. Something open for ten days needs a person.

## Q5 · We call the payment partner and get a timeout. Do you mark the payment as failed?

seconds: 120

### Points

- Says no, a timeout means we don't know the result
- Keeps a state like pending or unknown
- Asks the partner for the status with our own reference
- Repeats only with the same idempotency key
- Tells the customer honestly and does not ask to pay again
- Has an end: a time limit, then reconciliation or a person

### Good answer

No. A timeout does not mean "failed". It means "I don't know". Maybe the request never arrived. Maybe the partner took the money, and only the answer was lost. If I write "failed", the customer pays again, and now he has paid twice.

So the payment gets the state "pending". I stored it before the call, with our own reference. Then a background job asks the partner: what is the status of this reference? If I send the payment again, I use the same idempotency key, so the partner doesn't create a second one.

I also listen for the partner's message, but I don't depend on it, because messages can be lost or come twice.

The customer sees: "We are checking your payment. Please don't pay again." That is better than a wrong answer.

And there must be an end. After a fixed time, for example 30 minutes, we cancel or refund, or a person looks at it. The daily reconciliation is the last safety net.

### Many people say
"After a timeout I retry three times, and then I set it to failed." This is a normal pattern for reading data. Here, each retry can be a new payment, if it has no key. And after three timeouts we still know nothing. "Failed" would be a guess, written down like a fact.

### Follow-up

You cancelled the order after 30 minutes, and then the partner says "successful". What now?

### Follow-up answer

This will happen, so I design for it. The late success is a real payment, so it goes into the ledger. Because the order is cancelled, the system starts a refund automatically, and the customer gets a message. I never ignore the late message. If the goods are still there, the business can also decide to open the order again.

## Tips

- Use the word "unknown" early. Good payment people think about the unknown state all the time.
- Never say "I update the wrong entry". Say "I add a correcting entry".
- Payment rules and times differ by country and by partner. Say that you would check them.
