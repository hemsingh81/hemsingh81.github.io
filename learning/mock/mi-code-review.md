---
title: Would you press the approve button?
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Anjali
role: Senior developer
read: net-interview-tier2, agentic-testing-review, dl-code-review
summary: Which comments to write, money and rounding, a shared dictionary, a very large pull request and one small "improvement" that breaks.
---

## Intro

Hello, I am Anjali. In our team, every change is read by a second person, so your reviews matter as much as your code. I will describe some code in words, and you tell me what you would write to the author. The tone counts too.

## Q1 · It is Neha's first pull request. You find twenty-two things: one real bug, some weak names, and many small things you would write in another way. What do you write to her?

seconds: 90

### Points

- Puts the real bug first and explains what can happen
- Marks what must change and what is only an idea
- Chooses a few useful comments, not all twenty-two
- Leaves format and style to a tool
- Says something true that is good
- Offers to talk or to work on it together

### Good answer

I don't write twenty-two comments. On a first pull request, that is discouraging for anybody. And the one important thing gets lost between the small ones.

I start with the bug, and I explain it with an example: "If the basket is empty, this line throws an error, and the customer sees a white page. Can you add a test for it?" I mark it as "must change".

Then I choose two or three things that she can use again next time, for example a name that hides what a method does. I mark these as "idea, you decide".

Spaces and such things I don't mention at all. A formatter must do that, not a person.

I also say one good thing that is true, for example that her tests are easy to read. And because it's the first time, I offer fifteen minutes to look at the bug together. After that she has learned something and wants to send the next one.

### Many people say

"I write everything, honest feedback is the best help." Honest is right, but twenty-two comments with the same weight are not clear. A new person can't see which one is dangerous. Often the bug gets a quick fix, and the energy goes into names.

### Follow-up

Now the same twenty-two things are in the pull request of a very experienced colleague. Do you write something else?

### Follow-up answer

The bug comment is the same, word for word. For the rest, I ask more questions: "I expected another name here, is there a reason?" Maybe I learn something. But I don't stay silent because of the title. If I would mark it for Neha, I mark it here too.

## Q2 · You review an invoice method. It uses double for the prices, rounds each line with Math.Round and adds the lines. The author says: the difference is less than one paisa. What do you comment?

seconds: 120

### Points

- Double can't store many decimal numbers exactly
- Uses decimal for money, everywhere on the way
- Rounding each line or only the sum gives different totals
- Math.Round goes to the even number at exactly half
- Asks the business for the rounding rule, tests it
- Blocks this, because invoices must be exact

### Good answer

I block it, politely, because it's money.

A double stores numbers in a binary form, and even a simple 0.1 is not exact there. One line looks fine. But small errors add up, and a comparison like "paid equals total" can suddenly be false. The type decimal stores such numbers exactly, so I ask for decimal on the whole way: class, calculation and database column.

Then the rounding. Three lines of 0.333: if I round each line to two digits, the sum is 0.99. If I add first and round then, it's 1.00. Neither is a bug. It's a decision, and the finance team must make it, not we.

And there is a surprise in Math.Round. At exactly half, it goes to the even number. So 2.5 becomes 2, and 3.5 becomes 4. Many people learned at school that half always goes up. We can tell .NET which way we want, so the code should say it.

My comment ends with a request: one test with the example from finance, with exactly half in it.

### Many people say

"One paisa is not important, let it pass." For the customer, maybe. But the total on the invoice must be equal to the total in the books. With a hundred thousand invoices, somebody in finance searches for these paisas every month.

### Follow-up

The author changes everything to decimal, but the data still comes in as a double from a partner's JSON. Is it fine now?

### Follow-up answer

It depends on how we read it. JSON only has the text 0.1. If our class has a decimal there, .NET reads the text directly as decimal, and nothing is lost. If it goes through a double first, the small error can already be inside. So the property for the JSON must be decimal too.

## Q3 · A singleton service keeps currency rates in a normal Dictionary. Before each add, the code checks if the key is already there. The author says: so it is safe. Do you approve?

seconds: 120

### Points

- A singleton is used by many requests at once
- Two requests can both see "not there" and both add
- A normal Dictionary can break when threads write together
- ConcurrentDictionary with GetOrAdd makes this one safe step
- GetOrAdd can still load the rate twice
- Asks how old a rate may become

### Good answer

No, not yet. And it's a dangerous one, because on every laptop it works.

A singleton exists once, and all requests use it at the same time. Two requests ask for the dollar rate in the same moment. Both check, both see "not there", and both add. The second one gets an error. And it can be worse: a normal Dictionary isn't made for writing from several threads, so its inner state can break.

I suggest ConcurrentDictionary with GetOrAdd. The check and the add are one step for the caller.

I also mention a detail that many people don't know. If two requests come together, GetOrAdd may run the loading code twice, and only one result is kept. For a rate that's fine. For something expensive, I store a Lazy object or use HybridCache.

Then my last question to the author: when does a rate leave this dictionary? Rates change. At the moment it stays until the next restart, and I think that's the bigger fault for our customers.

### Many people say

"Put a lock around it." That's a correct answer, if the lock also covers all reads. But if loading the rate is an async call, we can't await inside a normal lock. And with one lock for everything, a slow load of one currency stops all the others.

### Follow-up

How would you show the author the problem, if it never happens on their machine?

### Follow-up answer

With a small test. It starts a hundred tasks that ask for the same missing key at the same time, and repeats this a thousand times on new objects. It doesn't fail each time, but it fails soon. I like this more than a long comment, because then we look at a fact and not at my opinion.

## Q4 · Friday, four o'clock. You get a pull request with 2,300 lines, mostly written with an AI tool. The release is tonight. The author says: it is tested, please just approve. What do you do?

seconds: 150

### Points

- Says openly that this can't be reviewed well tonight
- Asks what must really go out tonight, and cuts that out
- Looks first at money, data changes, access and deleted tests
- The author must be able to explain every part
- Checks if the tests would find a fault
- Agrees on smaller pull requests from now on

### Good answer

I don't just approve. My name under it means "I have understood this", and nobody understands 2,300 lines in an hour.

But "no" alone doesn't help. So I call the author and ask: what do the customers need tonight? Often it is one small part, maybe 150 lines. We cut this out, I review it now, and it can go. The rest waits until Monday.

If they say that everything belongs together, I ask who decides about the risk. Then the product manager must know that a big change goes out unread on a Friday evening. When we say it like this, most people choose Monday.

That AI wrote it is not the problem. But I ask the author to explain it to me step by step. If they say "I don't know, the tool made this", this part doesn't go in.

And I read in a certain order: changes of data, money and access first. Then the tests, because tools sometimes change a test until it's green.

On Monday, we agree on smaller steps.

### Many people say

"I look over it quickly and approve, we have a good test environment." A quick look finds spelling mistakes, not a missing access check. On paper, the change now has two responsible people. In truth, it has none.

### Follow-up

The change repairs a fault that costs the shop many orders tonight. Do you still say no?

### Follow-up answer

Then waiting has a price too. I look for the smallest repair, perhaps switching off the new feature or going back to the old version. If we need new code, two of us read only the lines that matter, we release it to a few users first, and both stay online. The other 2,000 lines still wait.

## Q5 · A method opens a database connection with using, and awaits a query. A colleague removes async and await and returns the task directly. "Less code and faster," the comment says. Do you approve?

seconds: 120

### Points

- No: now the method ends before the query is finished
- The using closes the connection too early
- A try and catch in the method also stops working
- The saved time is tiny next to a database call
- Returning the task is fine if nothing follows the call

### Good answer

No. It looks like a clean-up, but it changes what the method does.

With await, the method pauses until the query is finished. After that, the using block ends and closes the connection. That's the right order.

Without await, the method starts the query, gets a task, and returns it at once. When it returns, the using block ends, and the connection is closed while the query is still running. The caller awaits the task and usually gets an error about a closed connection.

The same is true for try and catch. The method has already left the block when the error comes, so our catch never sees it.

What did we gain? Some nanoseconds and a small object. The query itself takes milliseconds.

The idea isn't always wrong. If a method only calls another async method and does nothing after it, returning the task directly is okay. But my rule for the team is simple: keep await, except where a measurement says something else.

### Many people say

"Yes, I read that you should avoid unnecessary await." The advice exists, and it's right for a method that only passes a call on. Here the await is necessary, because the using block has to wait for it. The word "unnecessary" is the whole question.

### Follow-up

The colleague found forty more methods where await could go away. Is this a good use of a day?

### Follow-up answer

I don't think so. Even if all forty are safe, no user will feel it. And each one needs a careful look. I would thank them for the interest in speed and show them our slowest page. A day there, on one bad query, brings more than forty removed words.

## Tips

- Say for each comment if it blocks or not. It's the clearest kindness in a review.
- Explain what will happen to a user, not which rule is broken.
- If you can't review something well, say it. It is a strong answer, not a weak one.
