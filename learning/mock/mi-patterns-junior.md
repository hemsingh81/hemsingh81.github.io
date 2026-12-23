---
title: Design patterns in daily code
topic: Architecture
level: Junior
minutes: 25
interviewer: Kavita
role: Architect
read: dp-layered-hexagonal-clean, dp-cheatsheet
summary: Strategy, adapter, decorator and repository in real tasks, and how to see that a pattern makes the code worse.
---

## Intro

Hello, I am Kavita, an architect. Please don't be afraid of the word "pattern". I will not ask you for a list of names. I give you small situations from daily work, and you tell me what you would do and why.

## Q1 · Our shop has one method for delivery costs with four cases: standard, express, pickup and island. Next month a fifth case comes. Would you change it to the strategy pattern?

seconds: 90

### Points

- Strategy: each rule gets its own class, all with the same interface
- Not automatically, four short cases can stay as they are
- Yes, if the rules are long or need different data
- Yes, if the same cases appear in several places of the code
- One place chooses the right rule
- Price: more files, harder to see all rules at once

### Good answer

It depends on the size of the rules, and I'd look at them first.

If each case is one line, like "express costs double", I just add a fifth line. Five new classes would make it harder.

I'd use the strategy pattern when the cases grow. Say the island rule needs the ferry times, and express needs the weight and the distance. Then each rule gets its own class. All have the same interface: give me the order, I give you the cost. One small place chooses the right class. The checkout doesn't know which rule it uses.

Then I can test the island rule alone, and a new rule doesn't touch the old ones.

There's one sign that I take very seriously: the same four cases appear in three places. Once for the cost, once for the delivery time, once for the text on the page. Then somebody will forget one of them with the fifth case. In a strategy, all three can live together in one class.

### Many people say

"Yes, because a switch is bad, and strategy follows the open-closed principle." The principle is real, but a short switch isn't a mistake. An interviewer wants to hear when the change is worth it, and what it costs.

### Follow-up

The prices of the rules now come from the business and change each week. Is a strategy class the right place for them?

### Follow-up answer

Not for the numbers. They belong in a table or the settings, so nobody needs a release for a new price. The class holds only the way to calculate. If two rules differ only in their numbers, they can even be the same class with different settings. That's often the case, so I'd check it.

## Q2 · We send text messages with the library of one company. Their classes are used directly in twenty-two places of our code. Now we must change to another company. What hurts, and what would have helped?

seconds: 120

### Points

- All twenty-two places know the foreign classes
- An adapter: one class that translates between us and them
- The interface uses our words, like "send message to customer"
- The adapter also translates their errors into ours
- Tests can use a simple fake instead of real messages
- Not every library needs an adapter

### Good answer

It hurts because the other company sits in our whole code. The new library has other names, so we must change and test all these places.

An adapter would have helped. I write a small interface in our own words, for example "send this text to this customer". Our code knows only this interface. Then one class, the adapter, uses the library of the company. When the company changes, I write one new adapter, and the twenty-two places stay the same.

Two things are easy to forget. First, the errors. If the adapter lets the foreign exceptions through, our code still depends on the company. So it translates them, for example to "number not valid" or "try again later". Second, the interface must come from what we need. If I only copy their methods, the next company won't fit.

There's also a nice effect on tests: they use a fake that only remembers the messages.

I wouldn't do this for each library. For normal date or text functions, it's too much.

### Many people say

"I use search and replace in all twenty-two places." It can work for the names. But the new library behaves in another way, for example with errors or long texts. So each place needs thinking, and next time the same work comes again.

### Follow-up

The new company can also send pictures. Does this go into your interface?

### Follow-up answer

Only when we need it. If the business wants pictures, I add it in our words, and I decide what happens with a company that can't do it: maybe a text with a link. If nobody asked for pictures, I leave it out. An interface that shows all functions of one company is no longer a protection.

## Q3 · A product search needs logging, then a cache, and next week retries too. A colleague puts all of it into the search class. Do you know another way, and is the order important?

seconds: 120

### Points

- The decorator pattern: same interface, wrapped around the search
- Each extra job lives in its own small class
- The search class only searches and stays easy to test
- The order matters: a found value in the cache needs no retry
- Logging outside sees all calls, inside only the real ones
- Price: harder to see what happens in one call

### Good answer

I know the decorator. It's a class with the same interface as the search, and it has the real search inside.

So I'd write three small classes. One writes the log, one looks into the cache, one tries again after an error. The search class only searches. I can test each one alone.

Yes, the order is important. If the cache is outside and the retry is inside, a value from the cache comes back at once. The retry works only for real calls, and that's what I want.

With logging it depends on the question. If it's on the outside, I see all calls and how fast the user gets an answer. If it's inside, behind the cache, I see only the calls that really reach the search.

In .NET I see a similar idea in the middleware of ASP.NET Core: one part around the other.

The price is that a new colleague must open four classes to understand one call.

### Many people say

"I make a base class with logging, cache and retry, and all searches inherit from it." It works for the first search. Then one search needs no cache, and the base class gets switches. With wrappers, you simply leave one out.

### Follow-up

The product search is wrong for one user, but only sometimes. Which of your wrappers do you suspect first?

### Follow-up answer

The cache. "Only sometimes" and "one user" sound like an old or a foreign value. I check the key: does it hold everything that changes the result, like language, city or customer group? I also call the search without the cache. If the result is then correct, I know where to look. With separate classes, this test is easy.

## Q4 · You are new in a team. There are thirty tables, and each one has a repository and a service that only passes the call on. For one new field, you must change six files. What do you think, and what do you do?

seconds: 120

### Points

- A repository should hide how data is stored
- A layer that only passes calls on gives little
- EF Core already does much of this work
- It's useful when a query has a business name or a complex rule
- Asks first why it was made this way
- Suggests a small trial for one new part, no big rewrite

### Good answer

I'd think that the pattern is used everywhere, but it helps only in some places.

A repository should give me useful questions, like "all bills that are overdue". Behind it I don't see how the data is stored. That's good for complex queries, and for rules that must be the same everywhere.

But if a method only says "get by id" and calls the next method with the same name, I read three files and learn nothing. In .NET, EF Core already gives us sets of objects and saves changes together. So this simple part is often done twice.

As the new person I'd ask first, and I'd really want to know the answer. Maybe they had two databases once.

I wouldn't change thirty tables. I'd wait for a new, small function and ask, "May I try this one without the middle layer, and we look at it together?" Then the team can compare two real examples.

Until then, I follow the style of the team. Two styles without an agreement would be worse.

### Many people say

"This is clean architecture, so six files are normal." Clean architecture is about the direction of dependencies: the business rules don't know the database. It doesn't ask for a layer that only passes calls on.

### Follow-up

A teammate says, "But with repositories we can change the database later." What do you answer?

### Follow-up answer

It's possible, but it happens rarely. And even then, repositories hide only the names of the calls. Transactions, speed and special queries are also different in another database. I'd not pay for it in each task of each day. If there's a real plan to change the database, then I'd see it in another way.

## Q5 · On the developer's computer, everything works. In production, Radha opens the page and sees the name of Shyam at the top. A colleague had saved the current customer in a singleton. Can you explain it?

seconds: 120

### Points

- A singleton exists once for the whole application, for all users
- Many requests run at the same time and overwrite the value
- Alone on your own computer, you never see it
- It is a data leak, not only a wrong name, so repair it fast
- Data of one request belongs to the request, for example scoped
- A singleton is fine for things without user data

### Good answer

Yes. A singleton means that there's only one object in the whole application. All users share it.

So Shyam opens a page, and the code writes "Shyam" into this one object. A moment later, the page of Radha reads it. She sees his name, and perhaps also his orders. So this isn't a small display fault. Private data went to the wrong person, so we repair it today.

The developer couldn't see it, because on their own computer there's only one user. The test is also green, for the same reason. A test with two users at the same time would find it.

The repair is to keep this value only for one request. In ASP.NET Core, I register such a class as scoped. Then each request gets its own object.

Singletons aren't bad. A price calculator without memory, or a cache that is made for many users, can be one. My question is always: does it remember something about one user?

### Many people say

"The singleton is not thread-safe, so I add a lock." The lock only makes them write one after the other. The object still has one place for the name, and Radha still sees the last one. The fault is sharing, not the speed of writing.

### Follow-up

We have two servers now. A colleague says that this makes the problem smaller. Is that right?

### Follow-up answer

A little bit, and that is bad. Each server has its own singleton, so fewer users meet in one object. The fault comes less often and is harder to find. But it's still there. A mistake with private data must be gone, not rare.

## Tips

- Name the problem first and the pattern second. "This rule grows, so I'd use a strategy" sounds much better than the other way round.
- For each pattern, know one case where you would not use it.
- If you don't know the name of a pattern, describe the idea. A good interviewer accepts this.
