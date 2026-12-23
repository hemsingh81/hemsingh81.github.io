---
title: When a longer prompt makes it worse
topic: AI
level: Senior
minutes: 25
interviewer: Nikhil
role: AI engineer
read: azure-prompt-engineering, rag-context-engineering
summary: Prompts that grow, examples that teach the wrong thing, JSON that is valid but false, and problems no prompt can solve.
---

## Intro

Hello, I'm Nikhil. In my team, prompts are part of the product, so we test them and we argue about them. I don't want to hear secret words that make a model clever. Tell me how you find out what is wrong, and what you change first.

## Q1 · A prompt that answers guest emails for a hotel is now three pages long. It is full of "never" and "important". Each time we repair one mistake, another one comes back. What do you do?

seconds: 90

### Points

- Stops adding rules and collects real emails as a test first
- Looks for rules that say opposite things
- Removes rules one by one and checks if anything gets worse
- Explains the reason of a rule, not only the ban
- Moves hard rules into code
- Splits the prompt if it does several different jobs

### Good answer

I stop adding sentences. Without a test, every repair is a guess.

First, I collect maybe sixty real emails, also the ones that went wrong before, and I write down what a good answer must contain. Now I can see when an old mistake comes back.

Then I clean up. In three pages I usually find rules that disagree: "always be brief" and "always explain all options". I remove rules one by one and run the test. Many of them do nothing anymore.

The rules that stay get a reason. "Don't promise early check-in, because only the front desk knows the free rooms" works better than "NEVER promise". With the reason, the model can also handle a case that we didn't write down.

Some rules leave the prompt completely. If an answer may never contain a card number, my code checks it.

And if the prompt does three jobs, like sorting, answering and translating, I make separate steps. That costs one more call, but each part is easy to test.

### Many people say

"I write the rule in capital letters and put it at the end." That can help today. But without a test you don't see what it breaks, and next month there are five sentences in capital letters.

### Follow-up

You removed half of it and the test is still green. The hotel manager is afraid. What do you tell them?

### Follow-up answer

I show the manager the emails and not the prompt. We read twenty old and new answers side by side, without saying which is which. If one case is a special worry, it goes into the test set. That gives more safety than a sentence in a long prompt that nobody checks.

## Q2 · A city office sorts letters from citizens with a model. We added five example letters to the prompt, and the sorting got worse. How can good examples do harm, and how do you choose better ones?

seconds: 120

### Points

- Says the model copies patterns that we didn't want to teach
- Checks if one category appears too often in the examples
- Checks if examples share something accidental, like length or tone
- Chooses difficult cases near the border between two categories
- Includes a case for "none of these"
- Keeps the examples out of the test set

### Good answer

The model learns from everything in an example. So I read the five letters like a stranger. Maybe four of them are complaints about noise. Then the model thinks that noise is the normal answer. Maybe all of them are long and angry, so a short, friendly letter looks strange.

Then I choose again. Easy cases are a waste, the model already knows them. I look at the letters where it was wrong, or where two employees didn't agree. For example, a broken street lamp: is it "roads" or "electricity"? One example on each side of this border teaches more than ten easy ones.

I mix categories and lengths, and I add one letter that fits nowhere, with the answer "a person must look". Otherwise the model always forces a category.

The examples must not be in my test, or the result looks better than it is. And sometimes the best number is zero: a clear definition of each category can be enough.

### Many people say

"More examples are always better, so I'd add twenty." If all twenty have the same accident in them, it teaches the wrong thing more strongly. It also makes every call longer.

### Follow-up

We have forty categories. Do you need an example for each one?

### Follow-up answer

No, not in every call. I write one clear sentence for each category. Then for each new letter, I search the most similar letters that people have already sorted, and show the model only those four or five. So the examples always fit the case. But someone must check these stored letters, because a wrong one now teaches too.

## Q3 · We read supplier invoices with a model. The JSON always fits our schema, every time. Still, invoices without a delivery date get an invented one, and some totals are wrong. Why doesn't the schema protect us?

seconds: 120

### Points

- Says a schema checks the form, not the truth
- Sees that a required date forces the model to invent one
- Allows an empty value and says when to use it
- Checks sums in code: do the lines add up to the total?
- Asks for the exact text from the page as evidence
- Sends invoices that fail a check to a person

### Good answer

A schema promises the form: this field contains a date. It doesn't promise that this date is on the paper.

And here the schema even causes the mistake. The date is required, so the model must write something. When the invoice has none, it takes the invoice date or invents one. So I allow an empty value, and I say clearly: "If it isn't printed on the invoice, leave it empty." An honest gap is much better than a wrong date.

For the totals, I don't trust the reading. My code adds the lines and the tax and compares the result with the printed total. If they differ, something was read wrong.

For important fields, I also ask for the exact text on the page, like "Delivered on 3 May". My code checks that this text really is on the invoice.

What fails a check goes to a person, with the page next to it. Maybe that's six of a hundred invoices, much less work than before.

### Many people say

"We use structured output, so the result is reliable." It is reliable for the parser. The program doesn't crash, and exactly for this reason a wrong date goes quietly into the books.

### Follow-up

The team asks the model for a confidence from 0 to 100 for each field. Is that useful?

### Follow-up answer

Only after a check. This number is also just text from the model, and it often says 95 when it's wrong. I compare it with two hundred invoices that people have checked. If low numbers really mean more mistakes, I use it to sort the work. My sum check stays the stronger signal.

## Q4 · We keep our prompt in a database, so the product manager can change it at once, without a release. On Friday evening they changed one sentence. On Monday we saw that no orders were imported all weekend. What do you change?

seconds: 120

### Points

- Goes back to the old prompt first, then repairs the lost orders
- Says the prompt is part of the program, because code reads the output
- Lets the product manager change the tone, but not the output format
- Runs a short automatic test before a change goes live
- Gives every change a version, a name and a way back
- Adds an alert when no orders arrive

### Good answer

First, I bring back the old prompt and import the orders of the weekend again.

Then I look at the real mistake, and the product manager didn't make it. Our code reads what the prompt produces. So the prompt is part of a contract, like an API. We gave them a way to change this contract without any test.

I don't want to take this speed away. I split the prompt. The part with the tone and the business rules belongs to the product manager. The part with the output format belongs to the code and is changed with the code.

When they save, a small test runs with thirty stored orders. It takes two minutes. If the output can't be read, the change doesn't go live. Each version has a number, a name and a reason, and one click brings the old one back. We also write the version into each log line.

Last, zero orders for two days must raise an alert.

### Many people say

"Only developers may change prompts, and only with a full release." It is safe but slow. The product manager knows the customers best. The mistake was the missing test, not the right to change.

### Follow-up

The change is urgent, and the test fails for one of thirty orders. Does the product manager have to wait?

### Follow-up answer

We look at the one order together. If the output can't be read, yes, the change waits, because that order would be lost. If only a word is different and still correct, the test was too strict, and we repair the test. The product manager may decide about the quality of the text, but not that an order gets lost.

## Q5 · We give a model eight hundred customer comments and ask how many are about late delivery. Each time, we get another number. The team is now at prompt version twenty-three. What do you tell them?

seconds: 120

### Points

- Says stop: this is the wrong tool for counting, not a bad prompt
- Lets the model judge one comment, or a small group, at a time
- Lets code count the results
- Checks a sample against people
- Gains a list that can be checked, not only a number
- Names other limits: missing facts, fresh data and access rights

### Good answer

I tell them to stop at twenty-three. No sentence in the prompt repairs this.

A language model writes text. It doesn't keep a counter while it reads eight hundred comments. It gives a number that looks right.

But it is good at a smaller question: "Is this one comment about late delivery, yes or no?" So I turn the work around. The model gets one comment at a time, or maybe ten with a number for each. It answers yes or no. Then three lines of code count the yes.

Now I also have a list. When the manager asks, "Which 143 comments?", I can show them. And I read a hundred of them to see how often the model is wrong.

It means more calls, but a small model is enough.

I use the same idea in other cases. If the model doesn't know our prices, a prompt can't help, it needs the data. If a user may not see something, a prompt isn't a lock.

### Many people say

"Write: count carefully, step by step, and check the result." It can make the number a bit better, and that's the danger. It looks correct more often, but still nobody can check it.

### Follow-up

Then let the model write a small program that counts. Is that better?

### Follow-up answer

For things that a program can see, yes: counting rows, dates or sums. But "late delivery" is a meaning. "Still waiting for my parcel" has no word "late" in it, so a word search misses it. Here I need both: the model judges the meaning, and the code does the counting.

## Tips

- Say "I collect real cases first" before you talk about any wording.
- For every rule, decide aloud: does it belong in the prompt or in the code?
- Name one problem that you would not solve with a prompt. It shows experience.
