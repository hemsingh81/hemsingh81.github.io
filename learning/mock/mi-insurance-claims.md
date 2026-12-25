---
title: The storm, the claim and the old rule
topic: Domain
level: Architect
minutes: 25
interviewer: Prakash
role: Risk and compliance
read: arch-data-workflow-patterns, dp-saga, hc-claims
summary: Rules that change by date, missing documents, what a machine may decide, a storm with twenty times more claims, and an honest explanation.
---

## Intro

Good morning, I am Prakash. I look after risk and rules at an insurance company. When something breaks in the life of a customer, they send us a claim, and they want a fair answer soon. Let us see how you would build the system behind it.

## Q1 · A car accident happened in March. On the first of April, the part that the customer must pay went up. The claim reaches us on the tenth of April. Which rule does your system use?

seconds: 120

### Points

- Normally the rule of the accident day counts
- Checks the contract, because it has the final answer
- Every rule has a "valid from" and "valid until" date
- Old rules are never overwritten or deleted
- Also saves when we entered a rule in the system
- The claim remembers which rule version it used

### Good answer

Normally the rule from the day of the accident, so the old, lower amount. This part is called the deductible, the customer's own share. But I would check it with you, because the contract decides. Some contracts, often for professional liability, count the day when the claim is made.

For the system it means: "the current rule" does not exist. Each rule has a date from and a date until. The program always asks: which rule was valid on this day? In the code, today's date must never be used by accident.

There is a second date that many people miss. Suppose somebody enters a change on the fifth of April, but it is valid from the first of March. A claim from the second of April was already paid with the old rule. Was it a mistake? With the knowledge of that day, no. So I save two things: from when the rule is valid, and when we entered it.

And each claim saves the version of the rule that it used. It is more work, but for claims I accept that.

### Many people say

"The system uses the rules that are active when the claim arrives." It is simple, but then the customer who writes slowly gets another result than the customer who writes on the same day. That is hard to defend.

### Follow-up

The damage was not one day. Water came through a wall from February until April. Which date now?

### Follow-up answer

The system can't decide this alone. An expert or the contract must say which day counts, for example the day when somebody first saw it. So the date is a field that a person fills in, with a reason. The program then takes the rules of this day. I would also let them try two dates and see the difference before they decide.

## Q2 · Our claims stay open for five weeks on average, but our people work on each one for only about an hour. The board wants to buy faster software. What would you look at first?

seconds: 120

### Points

- Most of the time is waiting, not work
- Measures who we wait for in each step
- Asks for all missing documents at once, on the first day
- Checks photos and papers directly while uploading
- Sends reminders, and each waiting step has an end
- Faster software helps little if nobody is working

### Good answer

I would look at the waiting. One hour of work and five weeks of time: most of the time, the claim only waits. If software makes the hour twice as fast, the customer wins thirty minutes.

So I measure each step: waiting for the customer, for the expert, for the garage, for us. A typical case: the customer sends two photos. After six days, somebody sees that the invoice is missing and writes a letter. The invoice comes, but the photo is too dark. Another week.

I change the first day. The app knows the kind of claim and asks for everything at once, with an example picture. While the photo is uploading, we check it: is it sharp, can we read the number? The customer can repair it at once, standing next to the car.

Then each waiting step gets a date. After five days comes a friendly reminder, after more days a call. And no claim may wait for something without a name and a date.

### Many people say

"We need automatic workflows and a modern platform, then it goes faster." Maybe later. But a modern platform waits for a missing invoice just as long as the old one, if nobody asks for it on day one.

### Follow-up

Now customers must send seven documents on the first day, and one third of them give up in the app. What do you change?

### Follow-up answer

I ask which of the seven we really use. Perhaps two are enough for a small damage, and we ask for the others only for large ones. The customer can also stop and continue later, and the claim already has its number. So the rule is not "everything on the first day", but "tell them on the first day what will be needed, and why".

## Q3 · The board wants every claim to be decided by the system, with no people. Today our staff decide each one. Where would you start, and where would you stop?

seconds: 120

### Points

- Starts with small, clear and frequent claims
- The system may say yes alone, not no
- A person decides refusals, injuries and large amounts
- First runs silently next to the staff and compares
- Later, people check a random sample
- Watches amounts just below the automatic limit

### Good answer

I start where a mistake is cheap and the case is clear. A broken phone screen, below a small amount, the contract is active, the invoice is there. The system can pay in minutes.

I stop at the word "no". The system may say yes alone. When it wants to refuse, a person looks at it. A wrong yes costs us some rupees. A wrong no hurts a customer in a bad moment, and it can become a complaint in public. Injuries, large amounts and unusual cases also stay with people.

Before it decides anything, it runs silently for some weeks. We compare: system and staff, same claim, same result?

After the start, people still check a random sample, for example two of one hundred automatic payments. And I look at the amounts. If the limit is 5,000 and suddenly many claims are 4,900, somebody has learned our limit.

So my answer to the board is: perhaps half of the claims without people, but not all.

### Many people say

"With enough data, AI can decide everything, and people only make mistakes." People do make mistakes. But somebody must be responsible for a refusal and be able to talk to the customer, and a model can't do that.

### Follow-up

After three months, staff agree with the system's proposal in ninety-nine of one hundred cases. Can we remove the person for refusals too?

### Follow-up answer

I would first ask if they really check. Perhaps they only click "yes", because the system is nearly always right. I test this: we put some wrong proposals into the list, in a controlled way, and see who finds them. If many are missed, the number of ninety-nine proves nothing. Then we must improve the check, not remove it.

## Q4 · A storm on Saturday. Normally we get four hundred claims a day, now eight thousand. Our servers scale well. On Tuesday, customers still wait on the phone for an hour. What did we forget, and what do you do?

seconds: 150

### Points

- The servers scaled, but the people did not
- First a short claim: number, place, damage, a photo
- Sorts by need, people without a safe home first
- Quick simple rule for small storm damage
- One clear message, so people don't call again
- Finds double claims, prepares extra helpers for next time

### Good answer

We forgot that a claim needs people. Twenty times more claims arrive, but we have the same staff and the same experts who visit houses.

Today I do four things. First, a short form: contract number, place, what is broken, one photo. The customer gets a number, and the details come later.

Second, sorting. A family without a roof comes before a broken garden fence. The form asks one question: "Can you live safely in your home?"

Third, small damages. If the storm in this area is confirmed and the amount is low, we pay with one simple rule and a photo. No expert drives there. We will pay a few wrong ones, but the experts are free.

Fourth, a clear message on the phone line and the website: "We have your claim. We call you by Friday." Then they don't call again. Some also sent the claim twice, so we look for doubles.

And for the next storm, we write this plan now, with extra helpers who know one simple step each.

### Many people say

"We put all claims in a queue and work through it, no claim is lost." Technically it is right. But with twenty times more work, the last customer in this queue waits for many weeks, and perhaps it is the family without a roof.

### Follow-up

Two months later, you find that some small damages were paid twice, because people sent the claim by app and by phone. How do you handle it?

### Follow-up answer

I first count how many cases and how much money. Then business and legal decide if we ask for the money back. For small amounts, it may cost more than it brings, and these people had a storm. For the next time, I compare contract, address and date before paying, and a second claim for the same house goes to a person.

## Q5 · A customer asks why they got fourteen thousand rupees and not twenty thousand. Nobody can explain it. A developer says: easy, an AI model writes a friendly explanation from the final result. Good idea?

seconds: 120

### Points

- No, the model would invent a reason that sounds good
- The true reason must be saved while calculating
- Each step: amount before, rule, amount after
- Also saves manual changes, with name and reason
- AI may put true steps into friendly words
- Somebody checks the text against the steps

### Good answer

Not in this form. The model sees 20,000 and 14,000 and must guess what is between them. The text will be nice, and perhaps not true. A wrong explanation is worse than none, because the customer can use it against us, and they are right to do so.

The explanation must be created when we calculate, not later. Each step writes one line: asked for 20,000. Minus 3,000, because the old carpet is not in the contract. Minus 3,000, your own share. Result 14,000. The same code that calculates also writes the line, so both can never differ.

Then there are people. If somebody in our office changed an amount by hand, the line needs the name and a reason.

Now AI can help. It gets the true lines and writes them in simple, friendly language, maybe in Hindi. It may not add a reason or a number. A small check compares the numbers in the text with the lines, and at the start a person reads each letter.

### Many people say

"Yes, the model is good at texts, and support saves time." It is good at texts, but the question is about facts. A friendly letter with a wrong reason brings the customer back, now with less trust.

### Follow-up

With these new lines, you see that the own share was too high for three hundred customers since June. Do you calculate all claims again?

### Follow-up answer

I calculate again, but next to the old results, not over them. So we get a list with old amount, new amount and difference. The old decision stays in the history. Each customer who got too little gets a second decision and the rest of the money, with a letter. If some got too much, you and the legal team decide what we do.

## Tips

- With every rule, say the date. "Which rule was valid on that day?" is a strong question.
- Look at waiting time and at people, not only at software.
- Say who is responsible for a refusal. In insurance this is the heart of the design.
