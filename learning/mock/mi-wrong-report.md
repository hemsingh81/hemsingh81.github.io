---
title: Eight percent are missing
topic: Data
level: Senior
minutes: 25
interviewer: Rahul
role: Data engineer
read: de-quality-governance, de-elt-medallion, atl-c16
summary: One story in five steps. The sales report is lower than finance, and you search, repair and explain it.
---

## Intro

Hello, I am Rahul. Today we don't jump between topics. We take one real morning, and I give you more news with every question. You work for a chain of sports shops, and you are responsible for the sales report. Ask me if you need a fact, and tell me what you would do next.

## Q1 · It is nine o'clock. Our sales report for November shows eight percent less than the number from finance. The sales head says your report is broken. What do you do in the first hour?

seconds: 120

### Points

- Doesn't decide yet which of the two numbers is wrong
- Tells the readers that the number is being checked
- Asks how each side defines "sales in November"
- Tax, returns, discounts, vouchers and dates can differ
- Takes one shop and one day, and compares there
- Wants to know: different counting, or lost data?

### Good answer

First I put a short note on the report: "The November number is being checked, next news at eleven." Then people don't make decisions with it, and they don't call me every ten minutes.

I don't say yet that my report is wrong. We have two numbers, and I don't know what either of them means. So I sit down with one person from finance and ask simple questions. Is tax inside? Are returns taken away? What about gift cards? And which date counts: the day of the order, or the day of the invoice?

Then I make the problem small. I don't compare a whole month. I take one shop and one day, maybe two hundred receipts. Finance gives me its list, and I put mine next to it. If they are equal there, I take another shop. After an hour, I want to know one thing: do we count differently, or do we lose something?

### Many people say

"I would open the code of the report and search for the mistake." Maybe there is no mistake in the code. If finance includes tax and the report doesn't, you can search all day. First compare what the two numbers mean.

### Follow-up

The sales head wants you to just show the finance number in the report until it is repaired. Do you do it?

### Follow-up answer

No, not inside the report. Then the total would not fit the shops and products below it, and nobody could follow it. But I can put the finance total in the note at the top, with its source, and say that the details are being checked. So the sales head has a number for the meeting, and we stay honest.

## Q2 · News: the definitions are the same. So real sales are missing in your report, somewhere in nine million receipt lines. You have access to both lists. How do you find the hole quickly?

seconds: 120

### Points

- Cuts the difference: by day, by shop, by product group
- Looks whether it is everywhere or only in some places
- Compares the number of receipts and the amount
- Lists the receipts that exist only on the finance side
- Looks what the missing ones have in common
- Knows that plus and minus errors can hide each other

### Good answer

I don't read rows. I cut the difference into pieces and look at its shape.

I calculate both sides per day, then per shop, then per product group. If every shop misses eight percent, it is something general, like a rule or an exchange rate. If ninety shops are perfect and ten are not, I know where to look. Does it begin on one date?

I always compare two numbers, the count of receipts and the amount. If the count is equal and the amount is lower, then lines or prices are wrong. If the count is lower, complete receipts are missing.

When I have a small area, I ask for the receipts that finance has and we don't. I look at a hundred of them. What do they have in common? The same cash desk, the same payment type, the same hour?

I also look for the opposite: receipts that only we have. Minus ten and plus two also make minus eight, and then there are two mistakes.

### Many people say

"I would check each step of the pipeline from the beginning." This works, but it is slow, because you don't know what you are looking for. If you first know which receipts are missing, you can follow one of them through all steps in minutes.

### Follow-up

Finance can't give you the list, only one total for each day and shop. Can you still find it?

### Follow-up answer

Yes, it only takes longer. The day and shop totals already show me where the hole is. For one bad shop and day, I go to another source: the cash desk itself. It has its own end-of-day total and its receipts. With those, I find the missing ones without finance. I need only one good example to follow.

## Q3 · News: only twelve shops lose sales, and it starts on the first of November. That day they got new cash desks. The raw data is complete. Then comes a step that removes double receipts by receipt number. What do you think happened?

seconds: 150

### Points

- The old receipt number was unique in the whole company
- The new cash desks probably each start at number one
- So different sales have the same number now
- The step keeps one and throws the others away as doubles
- Proves it: same number, but other shop, time and amount
- The right key is shop, desk, date and receipt number

### Good answer

Somebody once wrote the rule: the same receipt number means the same receipt, so keep only one. With the old cash desks this was right. They got their numbers from one central place.

Now twelve shops have new desks. I guess that each desk counts by itself and starts at one. So on the first of November, twelve shops all have a receipt number 57. These are twelve real sales. Our step sees twelve times the same number, keeps one, and removes eleven.

It is easy to prove. I take the removed rows and compare them with the row that we kept. A real double has the same shop, the same time and the same amount. These will be different.

The repair is a better key: shop, cash desk, date and receipt number together. But first I ask the people who know the new desks. Does the number begin again each day? I don't want to guess the next key as well.

### Many people say

"The new cash desks send wrong data." They send correct data in a new form. Nobody told the data team, and our rule had an assumption that was written nowhere. Blaming the shops ends the talk and doesn't repair anything.

### Follow-up

Why did no alarm go off, when thousands of sales were thrown away each day?

### Follow-up answer

Because throwing away was allowed. The step was built to remove rows, so it reported success. I would count what it removes each day. Normally it is perhaps one in a thousand. On the first of November it jumped. A step that removes data should always say how much, and stop when the number is unusual.

## Q4 · You were right, and the repair is one line. But the wrong report was read for three weeks, and bonuses for shop managers were already calculated from it. What is your plan until Friday?

seconds: 150

### Points

- Lists everything that used the wrong numbers
- Informs the bonus team first, before money is paid
- Builds the corrected November next to the old one
- Compares it with finance before people see it
- Keeps the old version, so that changes can be explained
- One clear message: what, since when, which shops, what now

### Good answer

First I make a list. Which tables, reports, files and people took data from this step since the first of November? The bonuses are the most urgent. I call that team now and ask them to hold the payment, because twelve shop managers would get too little.

Then I repair. I don't write over the old November. I calculate it again into a new table beside the old one. The raw data is complete, so this is possible. I compare the new result with finance, per shop and day. Only when I can explain the rest of the difference do I switch the report.

I keep the old numbers. In January somebody will ask why the November number changed, and I can show both.

And on Friday, everybody gets one message in simple words. What was wrong, since when, which shops, what we corrected, and whom to ask. I write "our rule didn't fit the new cash desks", and I name no person.

### Many people say

"I repair the code, run the job again and tell the team it is solved." The report is then right, but the bonus file still has the old numbers. Wrong data travels. Who corrects only the source leaves the copies wrong.

### Follow-up

Finance has already closed November, with its own right numbers. Do your corrections change anything for them?

### Follow-up answer

Their total stays, because it was right. But I ask if they used anything from our side, for example the split by product or by region. If yes, that split was wrong, and they decide how to correct it in a closed month. I give them the difference as a list and don't change their data myself.

## Q5 · Friday. The corrected report now shows 0.4 percent more than finance. A colleague is happy. "Less than one percent, that is normal. We are done." Do you agree?

seconds: 120

### Points

- Not yet: small is not the same as explained
- The direction changed, so it is a new difference
- Perhaps real double receipts now come through
- Cuts the new difference by shop and by day
- Agrees with finance on an allowed difference, with reasons
- Builds a daily comparison, so it doesn't depend on people

### Good answer

No. Before, we had less than finance. Now we have more. So this is not the rest of the old problem. It is something new, and I think of our own repair. The old step also removed real doubles, for example when a cash desk sent a receipt twice. With our new key, maybe some of them are not recognised any more.

So I do the same as before. I cut the 0.4 percent by shop and by day. If it is spread equally, it is perhaps only rounding.

It is fine to live with a difference. But we should know what it is made of, and finance should agree. Then we write it down: up to this amount, for this reason.

Finally, I build a daily check. Each morning, it compares our total per shop with the cash desk total. Then the next surprise is one day old, and not three weeks.

### Many people say

"No two systems are ever equal, one percent is always okay." There may be small differences that are fine. But 0.4 percent for all shops can be 100 percent for one shop. Without looking, nobody knows which case this is.

### Follow-up

You find it: 0.3 percent are real doubles, and 0.1 percent nobody can explain. You have spent two days. Do you go on?

### Follow-up answer

I repair the doubles, and for the rest I ask what it can harm. If it is spread over all shops and stays the same each day, I write it down as open and stop searching. The daily check watches it. If it grows, or comes from one shop, I go on. Stopping is fine when we say it openly.

## Tips

- Make the problem small first: one shop, one day, one receipt that you can follow.
- Tell the people who use the numbers before you repair the code.
- For each step that removes rows, say how you would count them.
