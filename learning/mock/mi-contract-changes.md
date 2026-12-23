---
title: It was only a small change
topic: Architecture
level: Senior
minutes: 25
interviewer: Vivek
role: API developer
read: messaging-schemas, arch-gateway-bff
summary: Change APIs and events without breaking others - new values, optional fields, unknown callers, old events and contract tests.
---

## Intro

Hi, I am Vivek. I build APIs, and many teams and partners use them. Most of our trouble started with the sentence, "It was only a small change." So let us look at some small changes together.

## Q1 · We have an order status with four values. Now we want to add a fifth one: "partly delivered". A developer says, "We only add something, so nothing can break." Is that right?

seconds: 120

### Points

- A new optional field is usually safe, a new value often is not
- Some callers can't read an unknown value and fail
- Others go on silently and show something wrong
- Asks what callers do today with an unknown value
- Can keep the old status and add the detail in a new field
- Writes in the contract how unknown values must be handled

### Good answer

No, this one is dangerous. A new field is normally ignored by old callers. But a new value arrives in a field that they already use.

I'd expect three reactions. A strict client can't turn the text into its own list of values and throws an error. Then the full order can't be read, not only the status. A second client has a rule like "everything else is cancelled", and tells the customer something wrong. A third one simply shows an empty place.

The silent mistakes are worse than the errors, because nobody calls us.

So I'd keep the old field, and it still says "in delivery". I add a second, optional field with the detail. New clients read it, and old clients live well without it.

For the future, I write into the contract that new values can come, and what to show then. The price is that we now have two fields for one idea.

### Many people say

"Adding is always safe, only removing and renaming break clients." This is the rule for fields, and it is a good rule. But a list of values works the other way: the caller must understand each value that we send.

### Follow-up

Is a new value also dangerous when the client sends it and we receive it?

### Follow-up answer

No, that is much easier. We are the reader now, and we release our side first. Old clients simply never send the new value. So the question is always who must understand the value. If it's us, we prepare first and then allow it.

## Q2 · Two changes are planned. The phone number becomes optional when a client sends us an order. The delivery date becomes optional when we send an order back. Is the risk the same?

seconds: 90

### Points

- The first change is safe, because old clients still send the number
- The second can break clients that always expect a date
- In a request, we may ask for less
- In an answer, we may give more, but not less
- Our own systems must also accept an empty phone number
- For the date: a new version or a new field that explains it

### Good answer

No, they look the same, but the risk is opposite.

The first change is safe for clients. Old clients still send a phone number, and we accept it as before. We ask for less, so nobody is hurt. I'd only check our own side, because maybe the delivery service believes that a number is always there.

The second change is a break. Until today, we promised a date in each answer. Somewhere, a client puts this date directly into a calendar. When it's missing, that client fails, even though we only made something "optional".

So I remember one rule. In a request I can ask for less. In an answer I can give more. The other way round, I need a plan.

For the date, I'd ask why it can be missing. If these are digital products, I could add a field like "delivery type", and send such orders only to clients that said they can handle them. If this isn't possible, it is a new version of the API.

### Many people say

"Optional is always the soft and safe change." It feels softer than removing a field. But for the reader of the answer, "optional" means "it can be missing from now on". That is the same as removing it on some days.

### Follow-up

A developer wants to send the first of January 1900 when there is no date, so nothing breaks. What do you think?

### Follow-up answer

It breaks later and more quietly. The client can read the answer, but then it shows a delivery in 1900, or it sends a complaint about a very late parcel. An error is easier to find than a false fact. I'd rather have a clear break with a plan.

## Q3 · We want to switch off an old version of our API. We wrote emails and changed the documentation. Six months later, it still gets three hundred calls a day, and nobody knows from whom. What do you do?

seconds: 150

### Points

- Looks in the gateway logs: key, address, kind of program, time
- Looks at what they call, reading or creating something
- Asks what happens to the caller if it stops
- Switches it off for short, announced times to wake up owners
- Then a final date, with a clear error that says where to go
- In future, no caller without a name and its own key

### Good answer

First I try to give the callers a name. The gateway log shows the network address, the key if there is one, the kind of program, and the time. If three hundred calls come each night at two, it's a job on a forgotten server, maybe even our own.

Then I look at what they do. If they create orders, I'm much more careful than with simple reads.

If I still don't know them, I use a planned short stop. On a Tuesday at ten in the morning, the old version answers with an error for fifteen minutes. The error text says why, and where the new version is. We announce it before. Somebody will call us, and now we have a name. Then we do it again, a little longer.

At the end there's a final date, and after that, a clear answer that this version is gone.

The real mistake was at the start: we allowed callers without a name. Now each caller gets its own key and a contact person.

### Many people say

"We informed everybody, six months is enough, so we switch it off." This can be correct as a rule. But if one of these calls is the order of a hospital, the rule doesn't help. A short planned stop shows this before the final stop does.

### Follow-up

After the first short stop, a large partner calls and says they need another year. What do you offer?

### Follow-up answer

I ask what makes it difficult for them, and I look for the smallest help. Maybe they need only two calls of the old version. Then I can keep these two and translate them to the new one inside our gateway. There's a date and a responsible person on both sides. For everybody else, the old version ends as planned.

## Q4 · Our bank keeps all account events for years, and the format changed twice. A new service reads them from the beginning and crashes in the first hour. The team wants to correct the old events. What do you suggest?

seconds: 150

### Points

- Old events are history, so they stay as they were written
- Translates them while reading, step by step: one to two, two to three
- The business code knows only the newest form
- Missing data stays "unknown", nobody invents it
- Real samples of each old version go into the automatic tests
- Each event carries its version number

### Good answer

I'd leave the old events alone. They are the history of the bank, and perhaps a proof. If we rewrite them, nobody can trust them any more.

I put a translator at the door of the new service. It looks at the version of each event. A small function changes version one to version two, another one changes two to three. So an event from the first year goes through both, and the business code sees only version three.

The difficult part is missing data. Suppose version one had no currency. If the bank had only one currency at that time, and somebody can confirm it, the translator may add it. If we aren't sure, the value is "unknown", and the business decides. The translator must never guess.

To be safe, I take some real events of each version, without personal data, and put them into the tests. So next year nobody deletes the old steps by mistake.

The price is that this code stays as long as the old events stay.

### Many people say

"The new service should simply ignore events that it can't read." Then it starts without errors, and all balances are wrong, because the first years are missing. In a history of money, each event counts.

### Follow-up

After ten years we have fourteen versions, and reading takes a very long time. What then?

### Follow-up answer

Then I write a second, new stream in the newest form, and I keep the original untouched in cheap storage. New services read the clean stream. Before we use it, we compare the balances of both. For speed, a service can also start from a saved state of a certain day and read only what came after.

## Q5 · We have contract tests with every client, and all tests are green. After the release, one shop shows all prices without tax. How is this possible?

seconds: 120

### Points

- Contract tests check the form, not the meaning
- The field had the same name and type, but another meaning
- A client's test covers only what the client wrote down
- The test may also run against another version than the live one
- Never changes the meaning of a field, adds a new one
- Puts the meaning into the name, the text and the examples

### Good answer

Because a contract test normally checks the form. Is there a field "price"? Is it a number? Both are still true. But somebody changed what the number means: before with tax, now without. No test sees this.

I'd check a second reason too. The tests may have run with a new version of the shop, while an older one is live. The tool must test against the version that is really in production.

For the repair, I bring back the old meaning at once, because each hour gives wrong prices. Then I add a new field with a clear name, like "price without tax". The old field stays until all clients have moved.

My rule is: the meaning of a field never changes.

To see it earlier, I put a real example into the contract: this product costs one hundred, tax is eighteen, so "price" must be one hundred and eighteen. The test then compares the number, and not only the type. I do this for the most important fields, not for all.

### Many people say

"Then the tests are bad, we need more end-to-end tests." A few of them help. But the real fault is that a field changed its meaning. With a new field and an example in the contract, this can't happen without somebody noticing.

### Follow-up

Which fields get such an example with real numbers?

### Follow-up answer

Those where a wrong meaning costs money or trust: amounts, dates with a time zone, units like gram or kilogram, and percentages. For a percentage, the question is always if it is written as 18 or as 0.18. For names and descriptions, checking the form is enough.

## Tips

- For each change, ask two questions: who reads this, and what do they do with something they don't know?
- Say the rule in one sentence: ask for less, give more, and never change a meaning.
- Speak about switching off as a project with a plan, a date and a contact person.
