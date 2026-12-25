---
title: Every rupee has two sides
topic: Domain
level: Senior
minutes: 25
interviewer: Ashok
role: Finance
read: fin-ledger, fin-cheatsheet
summary: Whose money is it, how to correct a closed month, where the last paisa goes, and why balanced books can still be wrong.
---

## Intro

Good morning, I am Ashok from finance. I don't write code, but I use what you build every day. I will bring you some cases from our books. Please explain your answers so that a finance person and a developer both understand them.

## Q1 · A customer puts five hundred rupees into our wallet app. The developer books it as income for our company. What do you tell the developer?

seconds: 90

### Points

- The money still belongs to the customer
- For us it is a debt, not income
- Two entries: bank goes up, our debt goes up
- Income starts only when we earn something, like a fee
- Names a real harm: reports show profit that is not there

### Good answer

I tell them: this is not our money. We only keep it. The customer can spend it or ask for it back tomorrow, so for us it is a debt.

In the ledger I write two entries. Our bank account goes up by 500. And the account "money we owe to customers" goes up by 500 too. An accountant says: debit bank, credit customer wallet.

Many developers find this strange, because in the app the customer sees plus 500, and in our books it is a debt. But both are right. It is the same money, seen from two sides.

Income comes later. If the customer sends money to a friend and we take a fee of 5 rupees, then their wallet goes down by 5 and our fee income goes up by 5.

If we book it wrong, our reports show a big profit. Somebody may spend this money. For a real booking plan I would still ask you or the accountant, because the details depend on the business.

### Many people say

"Money came in, so it is income. We can subtract it when they spend it." It looks logical in the bank account. But the books then say that we are rich with money that belongs to other people.

### Follow-up

We give the customer fifty rupees as a welcome gift in the wallet. Which entries now?

### Follow-up answer

No money came from outside, so the bank account does not change. The gift is a cost for us: marketing cost goes up by 50, and the money we owe to the customer goes up by 50. If the gift can only be used in our shop or ends after a month, I keep it in a separate account, because other rules apply.

## Q2 · A gym membership was booked last month with nine hundred rupees. It should be ninety. The month is closed, and the report is already with the bank. How do you correct it?

seconds: 120

### Points

- Does not change or delete the old entry
- Does not open the closed month without finance
- Books an opposite entry and then the right one, today
- Connects both new entries with the wrong one
- Keeps two dates: when it happened, when it was booked
- A second person approves, with a written reason

### Good answer

I leave last month exactly as it is. The bank has a report, and if I change an entry today, nobody can produce this report again.

So I correct it in the open month. First an opposite entry: minus 900. Then the right entry: plus 90. Together it is 810 less. I could also book only the difference, but with two clear entries everybody understands the story later.

Both entries carry the number of the wrong one and a reason, "typing mistake in the price". A second person approves it.

And I keep two dates. The membership belongs to last month, that is the date of the business event. But the correction was booked today. So I can answer two different questions: what do we know now about last month, and what did we know when we sent the report?

If the amount were very large, I would call you before I do anything. Then finance must decide if the old report has to be corrected.

### Many people say

"I update the amount in the database and send the bank a new report." The number is right afterwards, but the history is gone. At the next check, nobody can explain why two reports for the same month are different.

### Follow-up

The same mistake was made for four thousand members. Do you still correct them one by one?

### Follow-up answer

Yes, but with a script, not by hand. Each member gets their own two entries, so every single account is right. All entries carry the same batch number. First I run it as a test and show finance the total and ten examples. After approval it runs once, and a second start with the same batch number does nothing.

## Q3 · Three shops share a delivery fee of one hundred rupees in equal parts. Our ledger refuses to save it. Why, and what do you do?

seconds: 120

### Points

- Three rounded parts give 99.99, not 100
- The refusal is right, because both sides must be equal
- Works with whole paise, never with floating point numbers
- Gives the remaining paisa by a fixed, written rule
- Saves the parts, and uses them again for refunds

### Good answer

The ledger is right, and our calculation is wrong. One third of 100 is 33.33 and a bit. Three times 33.33 is 99.99. One paisa is missing, so the two sides are not equal.

I work in whole paise. 100 rupees are 10,000 paise. Each shop gets 3,333, and one paisa is left. Now I need a rule for who pays it. For example: the leftover paise go one by one to the shops in the order of their number. So the parts are 3,334, 3,333 and 3,333, and the sum is exact.

The rule can be simple, but it must always give the same result.

There is a second trap: the refund. If the delivery is cancelled, I don't calculate again. I take the saved parts and turn them around. If the rule changed in the meantime, a new calculation could give one paisa more to somebody.

One paisa is not much. But with a million deliveries per month, an unclear difference becomes a real question from the auditor.

### Many people say

"I use the decimal type, then there is no rounding problem." Decimal is much better than floating point. But one third has no end in decimal either. The problem is who gets the rest, and no data type decides that.

### Follow-up

The first shop complains: I always pay one paisa more than the others. Is that a good reason to change the rule?

### Follow-up answer

It is a fair point, so I would look at the sum. If one shop always comes first, I can start with a different shop each time, chosen from the delivery number. This is still a fixed rule, and anybody can check it. I would only change it for new deliveries, and I would write down the date.

## Q4 · In the app, a customer's balance is forty rupees higher than the sum of all entries of this customer. Which number do you believe, and what do you do next?

seconds: 120

### Points

- Believes the entries, the balance is only a saved result
- Does not just overwrite the balance and forget it
- Holds large payouts for the affected accounts for now
- Checks all accounts, because one case is rarely alone
- Looks for the cause, like balance and entry saved separately
- Compares both numbers automatically every day

### Good answer

I believe the entries. The balance is only a saved sum, so that the app is fast. When the two differ, the entries win.

But I don't only write the right number over the wrong one. Then tomorrow it happens again.

First I look at how big it is. I compare the balance with the entries for all customers. Maybe it is one account, maybe three hundred. For these accounts, I stop large payouts for now, because somebody could take out money that does not exist.

Then I look for the cause. When did the difference start? Often the code saves the entry and the balance in two separate steps. Or a message comes twice, and the balance grows twice, but the entry exists only once.

I repair the cause, then I calculate the balances again from the entries.

And one honest point: perhaps the balance is right and an entry was never saved. So I check a few cases with the bank or the shop before I touch anything.

### Many people say

"I set the balance to the sum of the entries, done." The number looks right again, and nobody learns why. The customer may already have spent the forty rupees, and the fault keeps producing new cases.

### Follow-up

The customer has already spent the forty rupees that did not exist. Who pays?

### Follow-up answer

That is a business decision, and it was our fault, so for a small amount I suggest that we pay. In the ledger I book it openly: cost for errors goes up by 40, and the customer's account gets 40. So the books agree with reality again, and at the end of the month everybody sees what this fault cost us.

## Q5 · A teammate says: the total of all debits is equal to the total of all credits. So nothing is missing in our ledger. Is this proof enough for you?

seconds: 120

### Points

- No, it only shows that each entry has two sides
- A payment that was never booked stays invisible
- A double booking or a wrong account is balanced too
- Compares with an outside source, like the bank
- Counts orders against bookings at the source
- Protects old entries against silent changes

### Good answer

No. It shows that every booking has two equal sides. It does not show that every payment was booked.

Think of a payment of 700 rupees that our program lost. Both sides are missing, so the totals are still equal. The same if a payment is booked twice, or to the wrong customer. Everything is balanced, and everything is wrong.

So I need proof from outside. First, the bank: each line there must have a partner in our ledger. Second, the source: if the shop had 8,412 paid orders yesterday, I want to find 8,412 bookings. Third, nobody may change old entries silently. For that, each entry can carry a fingerprint that includes the one before, and we keep the last fingerprint in another safe place.

One trap: people look for gaps in the automatic numbers of the database. But a gap there is normal, because a cancelled transaction also uses up a number. If I want numbers without gaps, I must build this on purpose, and it makes writing slower.

### Many people say

"Yes, double-entry bookkeeping guarantees that the books are right." It guarantees that they are balanced. A forgotten or doubled payment is balanced as well, so the most expensive faults stay invisible.

### Follow-up

The number of orders and bookings is equal, and the bank agrees too. What could still be wrong?

### Follow-up answer

The account. A payment from Raju can sit on the account of Shyam. The number, the total and the bank are all fine. Only the two customers see the mistake. So I also compare the customer number of each order with the one in the booking, and I take every complaint about a balance seriously.

## Tips

- Start with the question "Whose money is it?" It solves half of the ledger questions.
- Say "opposite entry", not "update". Finance people listen for this word.
- Always name a check from outside the system. A system can't prove by itself that it is complete.
