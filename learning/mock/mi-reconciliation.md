---
title: When two lists do not agree
topic: Domain
level: Senior
minutes: 25
interviewer: Ashok
role: Finance
read: fin-risk-settlement, fin-ledger, fin-payments
summary: Matching our books with the bank when references are missing, amounts are bundled, and open items get old.
---

## Intro

Hello, I am Ashok from finance. Every morning my team compares our books with the bank. When it works, nobody talks about it. When it doesn't, everybody calls me. Let us look at five mornings from my work.

## Q1 · A school gets its fees by bank transfer. The bank line says only "transfer from Lata, two thousand rupees". Three pupils have an open fee of exactly this amount. How would you match it?

seconds: 120

### Points

- Matches in steps, from sure to unsure
- Books automatically only when exactly one match is possible
- Gives a person the likely matches with reasons
- Keeps the money visible as "not yet assigned"
- Repairs the source: a unique reference for each payer
- Remembers the confirmed payer for next time

### Good answer

I would not let the program guess here. If it picks the wrong pupil, a family that has paid still gets a reminder.

I match in steps. Step one: a clear reference, like the invoice number. Then it is booked automatically. Step two: amount, name and date together. If exactly one open fee fits, the program may book it, or suggest it, depending on how careful you want to be. Step three: more than one fits, as here. A person decides, and the program shows the three pupils and what speaks for each.

Until then the money is not lost. It sits in an account called "received, not yet assigned".

But the real repair is at the start. Each pupil gets a separate payment reference, or a separate virtual account number if the bank offers it.

And when a person confirms that Lata pays for Sonu, we remember her account for next month. We still check it, because she may have two children at the school.

### Many people say

"I match by amount and date, and take the oldest open item." This gives a high matching rate and looks good in a report. But with equal amounts it books some money to the wrong person, and nobody sees it until they complain.

### Follow-up

Lata pays 1,500 and not 2,000. What does your program do now?

### Follow-up answer

It does not close the fee, and it does not refuse the money. I book 1,500 as a part payment, and 500 stay open. If the difference is tiny, like a bank fee, a rule may close it. For 500 rupees the school decides, maybe there was an agreement. The program should suggest the match, because the name and the known account fit.

## Q2 · A cinema sold 312 tickets by card yesterday. The bank shows one single amount from the card company, and it is lower than our sales. How do you match one line with 312 sales?

seconds: 120

### Points

- The card company pays many sales in one amount
- Fees and refunds are already taken off
- Needs the detail file of the card company
- Checks each sale against the detail file
- Checks the file total against the bank line
- Books fees and refunds as separate entries

### Good answer

I can't do it in one step, so I put a third list in the middle: the detail file of the card company. It says which sales are in this payment, with fees and refunds.

Then I have two easy comparisons. First, our 312 sales against the lines in the file, one by one, with the payment reference. Second, the total of the file against the one line at the bank.

An example: we sold for 100,000 rupees. The company took 2,000 as a fee and gave 1,550 back to customers. So the bank shows 96,450. The file explains each part of the difference.

I book the full sales, then the fee as a cost, and the refunds separately. If I only booked 96,450 as sales, our reports would show too little income and no fees at all.

One warning: don't let a program search for a group of sales that fits the amount by chance. With 312 sales, there are often many groups with the same total.

### Many people say

"I add up the sales of the day and accept a small difference for the fee." Then a missing sale of the same size hides behind the word "fee". A difference must be explained, not only be small.

### Follow-up

Three sales from yesterday are not in the file. Is that a problem?

### Follow-up answer

Not yet. They were probably made after the cut-off time of the card company and will come in the next file. I mark them as "expected tomorrow". If they are in the next file, good. If not, I ask the company with the payment references. And I check on our side that we really sent these three sales for payout.

## Q3 · Each morning about sixty payments don't match, and by the next morning nearly all of them are gone. The team has stopped looking at the list. Is that fine?

seconds: 90

### Points

- Most are only timing, because the days end differently
- The danger is the one real case among them
- Gives each open item an expected date
- Shows people only items that are late or unexplained
- Follows the age of each item, not only the count

### Good answer

No, it is not fine. Fifty-eight of the sixty are only timing. We close our day at midnight, the bank closes earlier, so late payments arrive in the next file. But two may be real problems, and nobody will see them, because the list looks the same every day.

I would not tell people to be more careful. I would change the list.

When a payment is made, the system knows when it should arrive: today, tomorrow, or after the weekend. So each open item gets an expected date. Until this date, it is "on the way", and nobody needs to look. After this date, it is "late" and goes to a person.

Then the morning list has two lines and not sixty, and people read it again.

I also watch the group that is on the way. If it suddenly grows from sixty to four hundred, a file is probably missing. For this I need a good calendar with bank holidays.

### Many people say

"It solves itself, so there is no problem." It is true for most of them. But "nearly all" is not "all". The few that stay are exactly the reason why we do this work, and they get lost in the crowd.

### Follow-up

One payment left the list after a day, but it was matched with the wrong bank line. How would you ever find this?

### Follow-up answer

The right partner is still somewhere, so soon another item will be open that has no partner. That is a sign, but a late one. So I save for each match which rule made it. Matches by a weak rule, like amount and date only, are checked by hand in a small sample each week. If a rule makes mistakes, we switch it off.

## Q4 · You take over the reconciliation of a hospital group. There are 1,900 open items, and the oldest are more than a year old. The month ends in five days. Where do you begin?

seconds: 150

### Points

- Stops new open items first, by finding their cause
- Groups by cause and by size, not one by one
- Looks at plus and minus separately, not only the total
- Clears large and risky items before many small ones
- Tells finance honestly what will not be finished
- Writes off only with approval, never deletes

### Good answer

I don't start with item number one. While I work on it, new ones come every day.

First hour: I look at the total, but in two columns. If the plus side is 600,000 rupees and the minus side is 590,000, the total of 10,000 looks harmless. In truth, we have more than a million of unclear money. Because the total was small, probably nobody worried for a year.

Next, I group. Which clinic, which kind of payment, which week? Usually a few causes explain most of it. Maybe one insurance company changed its reference in March, and since then nothing matches. One new rule can close eight hundred items. And it stops the new ones.

Then I take the ten largest items by hand.

After two days, I tell you clearly: this part is explained, this part is not, and here is the amount.

Old small items without any chance to be explained can be written off, with a reason and the approval of finance. We never just delete them.

### Many people say

"We take five people and work through the list from the oldest." It shows energy, but the cause stays. After the big effort, the list grows again, and the large risky items were perhaps at the end.

### Follow-up

A manager says: just book all old items to "other costs", then the list is empty for the month end. What do you answer?

### Follow-up answer

I say no to the booking, but I offer something. An empty list without an explanation can hide a real loss, or money that belongs to patients. I can show the open amount in one clear line, with causes and a date for each group. Only finance may approve a write-off, item by item or group by group, and their name stands next to it.

## Q5 · For bus tickets, a developer wants the program to close every difference under ten rupees by itself. My team would love it. Should I allow it?

seconds: 120

### Points

- Yes, but only with limits and full visibility
- Small differences with many tickets become a large sum
- Books them to a separate account, doesn't hide them
- Limits the total per day, not only per ticket
- Alarms when the same small difference comes again and again
- Never changes the original entries

### Good answer

Yes, but not in this form. "Small" must be true for the sum too, not only for one ticket.

Imagine a price table is wrong, and each ticket is five rupees too low. We sell 20,000 tickets per day. The program closes every difference quietly, and we lose 100,000 rupees a day. Every report says "all matched". Without the automatic rule, we would see it on the first morning.

So I set conditions. Each closed difference is booked to a separate account called "small differences", with the ticket number. There is a limit for one ticket, and a limit for the whole day. When the day limit is reached, the program stops and calls a person.

And it looks at patterns. If the difference is five rupees eight hundred times, that is not chance, and it raises an alarm.

The original entries stay as they are. The price is a little more work at the start, but then your team can really trust the empty list.

### Many people say

"Ten rupees is nothing, so yes." For one ticket this is right. But a program repeats its decision thousands of times without getting tired or surprised, and then nothing becomes a lot.

### Follow-up

The account for small differences has grown to 40,000 rupees this month. How do you read this number?

### Follow-up answer

First I look at plus and minus separately and at the number of items. Then I sort by exact amount, by route and by day. If it is real chance, the values are mixed and spread over all days. If one route or one amount comes much more often, I have found a cause. I also compare it with last month. The growth tells me more than the size.

## Tips

- Explain each difference with a name: timing, fee, refund, mistake. "Small" is not an explanation.
- Say which matches the program may do alone, and which need a person.
- Think of plus and minus separately. A total near zero can hide two large problems.
