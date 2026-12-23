---
title: Stop the thief, not the customer
topic: Domain
level: Architect
minutes: 25
interviewer: Prakash
role: Risk and compliance
read: fin-payments, fin-compliance, fin-risk-settlement
summary: Quick decisions, false alarms, rules and models together, learning from late results, and how to explain a no.
---

## Intro

Hello, I am Prakash, and I am responsible for risk. My job is strange: if I am too soft, thieves are happy, and if I am too strict, honest customers leave. Let us talk about how a system can help me to find the middle. We only talk about protection today.

## Q1 · A supplier says: our fraud check is right in ninety-nine percent of all cases. With us, about one payment in a thousand is fraud. What will our support team experience after we switch it on?

seconds: 120

### Points

- Most alarms will hit honest customers
- Shows it with a simple count, for example 100,000 payments
- Fraud is rare, so small error rates become many people
- Asks separately for missed fraud and false alarms
- Counts the cost of a wrongly refused customer
- Runs it silently first, without blocking anybody

### Good answer

They will get many calls from honest customers. Let me count.

Take 100,000 payments. About 100 of them are fraud. Let us say the check is right in 99 percent for both groups. Then it finds 99 of them. Very good. But 99,900 payments are honest, and the check is wrong for one percent of these. That is 999 people. So we get about 1,100 alarms, and nine out of ten are honest customers.

The supplier did not lie. But when something is rare, "99 percent right" says very little.

So I ask two separate questions. Of all fraud, how much do you find? And of all your alarms, how many are really fraud?

Then I put a cost on both mistakes. A missed fraud costs us the amount. A refused honest customer costs a phone call, and maybe the customer.

I would first let it run silently for some weeks. It gives its opinion, but it blocks nobody. For doubtful cases later, I would ask for one more confirmation and not refuse at once.

### Many people say

"Ninety-nine percent is excellent, only one percent of the alarms will be wrong." This mixes up two things. One percent of all honest payments is a very large group, much larger than the whole group of thieves.

### Follow-up

The supplier can make the check stricter or softer with one number. Who should set this number?

### Follow-up answer

Not the developers alone. We show the business a table: with this value we stop so much fraud and disturb so many honest customers. Then risk, sales and support choose together. I would also use different values, for example stricter for a new account with a large amount and softer for a customer of ten years. And we look at it again every month.

## Q2 · A payment must be answered in less than a second. One evening, our fraud service does not answer in time for five minutes. Do we let payments through, or do we refuse all of them?

seconds: 120

### Points

- Neither for all, it depends on the risk of the payment
- Simple local rules work without the fraud service
- Small amounts of known customers may pass
- Large or final transfers wait or need a confirmation
- Everything that passed is checked again afterwards
- The business decided this before, not that evening

### Good answer

Neither. If we refuse everything, thousands of people stand at a cash desk with no payment. If we accept everything, a thief only needs to wait for such a moment.

So the payment service keeps a few simple rules itself. They need no other service. A known customer pays 300 rupees in the usual supermarket: go. A two-day-old account sends a large amount to a new receiver: hold it, or ask the customer to confirm.

It also matters if we can get the money back. A card payment can often be stopped before the goods are sent. An instant bank transfer is usually final, so there I am stricter.

All payments that passed without the full check get a mark. When the fraud service is back, it checks them again.

The limits are a decision about money, so the business writes them down on a quiet day. And we test it: we switch the fraud service off on purpose and watch. The price is that we accept some losses during these minutes.

### Many people say

"Security first, so we block everything." For a very large transfer I agree. For all payments, we punish every honest customer because our own service has a problem, and the shop loses a whole evening.

### Follow-up

The service is not down, only slow. It answers after two seconds, but we may only wait for a small part of a second. Is this the same case?

### Follow-up answer

For the customer it is the same, for the system there is one difference: the answer still comes. So I decide in time with the simple rules, and I don't throw the late answer away. If it says "this is bad", we act on it, for example we stop the delivery. I also limit how many calls may wait, so that the slow service doesn't block us.

## Q3 · The data team wants to throw away eighty old fraud rules and use one machine learning model. The risk manager wants to keep the rules. How do you settle this?

seconds: 120

### Points

- Uses both, because they are good at different things
- Rules for hard limits and for a quick reaction
- The model finds combinations that people don't see
- A model needs examples, so it learns new tricks late
- Checks each old rule: does it still find something?
- Moves step by step, comparing both on the same payments

### Good answer

Both are right about their own half, so I keep both, but not all eighty rules.

A model is good when many weak signs come together: a new phone, a strange hour, an unusual shop. Nobody can write this as rules. But a model learns from old examples. If thieves use a new trick today, it has never seen it.

A rule can be live in ten minutes. "Stop transfers above this amount to accounts that are one day old." There are also things that are always forbidden, and there I don't want a model with an opinion.

Then I clean up. For each old rule I ask: how much fraud did it find in the last months that nothing else found? How many honest people did it stop? And who is the owner?

The model starts silently next to the rules. We compare, then we give it the unclear cases, and later more. The price is that we look after two systems, so the number of rules must stay small.

### Many people say

"The model replaces the rules, because it learns by itself." It learns only from what we show it, and the results come late. In the first hours of a new attack, a person with a simple rule is faster.

### Follow-up

Six months later, there are again seventy rules. How do you stop this?

### Follow-up answer

Each new rule gets an owner, a reason and an end date, for example after sixty days. When the date comes, the rule stops, unless the owner shows with numbers that it still helps. We also test a new rule on last week's payments before it goes live. Then we see how many honest people it would hit.

## Q4 · Geeta, an angry customer, calls. She was refused three times at a hospital pharmacy. Our support person sees only "score 87" and can't help. What must the system give to support, and what should they not say?

seconds: 120

### Points

- Support needs clear reasons, saved at the moment of decision
- And a next step, like confirming the identity
- Support or a trained person can correct the decision
- Does not reveal exact limits or how the check works
- Speaks politely and never accuses the customer
- The result goes back as "this was a real customer"

### Good answer

A score helps nobody on the phone. With each refusal, the system must save the main reasons in words: new phone, first payment in this city, three tries in two minutes. It must save them at once, because tomorrow the data looks different.

Support also needs a way forward. We confirm that it is really her, with a safe method that we already have, not with a question that anybody can answer. Then a trained person can release payments for this customer for a short time, so she can buy her medicine now.

What they don't say: the exact limits. "You were stopped because it was above this amount" teaches a thief to stay one rupee below. A good sentence is: "The payment looked unusual, and we wanted to protect your account. Let us check it together." They never say: "You are suspected."

In some countries, customers can ask for an explanation of an automatic decision, or for a person to check it. So the legal team agrees to the text.

At the end, support marks it as a false alarm. This is valuable, because the check learns from it.

### Many people say

"Support should say that the system decided and that they can't do anything." It is honest about a bad design. But a real person now has no medicine, and we lose the best source of information about wrong decisions.

### Follow-up

Thieves also call support and pretend to be the customer. How do you protect this way?

### Follow-up answer

The person on the phone proves who they are with something strong, for example a confirmation in the app on the old phone. If the phone number was changed yesterday, we are extra careful. One support person alone can't release large amounts. And we watch which releases later become fraud. If it happens often, we change the process and don't blame the person.

## Q5 · The data team tests a new fraud model with last month's payments. The result looks excellent. Why should I not believe this number yet?

seconds: 150

### Points

- Fraud is often reported weeks after the payment
- Last month still contains fraud marked as honest
- For refused payments we never learn the truth
- The model learns the opinion of the old system
- Tests on older data, with results that are complete
- Lets a small, safe sample through to learn

### Good answer

Because last month is not finished. A customer sees a strange payment on the statement and complains weeks later. So today many bad payments still look honest in our data. If the model says "this is fraud", we count it as a mistake, and if it misses it, we see nothing.

So I test on older months, where nearly all complaints have arrived. I train on the time before and test on the time after, never mixed.

The second problem is harder to see. We refused some payments. Were they really fraud? Nobody knows, because they never happened. If we mark them all as fraud, the new model only learns to copy the old system, with all its mistakes.

To learn the truth, I let a small random part of the doubtful, small payments through. Some will be fraud, and this costs money, so the risk department must agree to the amount.

And then a silent run on live payments comes first. If that is still good after two months, I believe it.

### Many people say

"The test data was separate from the training data, so the number is fine." That is an important rule, but here the answers themselves are not finished. A clean test with wrong answers gives a wrong number.

### Follow-up

We can't wait two months each time. How do you see earlier that a model becomes worse?

### Follow-up answer

I watch signs that come quickly. Does the share of refused payments change from one day to the next? Do more customers prove that they are real? Are the scores spread differently than last week? None of this is proof, but it tells me where to look. I also let people check a small random sample every day, which gives answers within hours.

## Tips

- Always speak about both mistakes: the missed thief and the refused honest customer.
- Count with a simple group of 100,000 payments. It makes percent numbers clear at once.
- In fraud talks, explain protection, not tricks. A good interviewer notices this.
