---
title: The old system stays, now connect to it
topic: Architecture
level: Senior
minutes: 25
interviewer: Anjali
role: Senior developer
read: dp-strangler-acl, arch-change-scale-patterns, atl-c12
summary: Work with an old system that you can't change - no API, night files, strange codes, few connections and wrong data.
---

## Intro

Hi, I am Anjali. In every company there is one old system that nobody may touch, and everybody needs its data. I like these problems, because you can't solve them with a new tool alone. Let us look at some of them.

## Q1 · We need the stock numbers from a warehouse system that is twenty years old and has no API. A developer says, "Easy, I read directly from its database." What do you answer?

seconds: 120

### Points

- Asks first which other ways exist: export, report, help from the maker
- Reading is possible, but the tables are not a promise to us
- Heavy queries can slow down the warehouse itself
- Uses a copy of the database or a user that can only read
- Only one small service does it, not every application
- Never writes into the tables, because the rules live in the program

### Good answer

I'd say: maybe, but not as the first idea, and only in one place.

First I ask what the system can already do. Many old systems can write a file, or there's a report that we can read.

If the database is the only door, I open it carefully. We use a user that can only read, and if possible a copy of the database. If our query is slow or locks something, the people in the warehouse can't pack parcels, and that is much worse than an old number on our website.

Then I allow only one small service to know these tables. It reads the stock and offers it to all others in our own words. If the tables change with an update, we repair one service and not nine.

And one thing I refuse: writing into the tables. The old program does many things when stock changes. If we write directly, we skip all of this without knowing it.

### Many people say

"Never read the database of another system, this is an anti-pattern." As a rule it's good. But here there may be no other way, and the business still needs the number. A strong answer says how to do it with the least harm.

### Follow-up

The numbers may be ten minutes old, but the web shop asks a thousand times per minute. How do you do it?

### Follow-up answer

The shop never asks the old system. Our small service reads the changed rows every few minutes and keeps its own copy. The shop reads this copy. So the old database sees one small query from time to time, even if the shop has ten times more visitors. We also show how old the number is.

## Q2 · Every night at two, a factory system puts a file with all open orders on a server for us. Last night the file had only half of the lines, and our import ended without an error. What should the import have checked?

seconds: 150

### Points

- Was the file complete? The factory may still have been writing it
- A second small file, or a new name, says "I am finished"
- A last line with the number of lines and a sum
- Compares with a normal night and stops if it is very different
- Loads beside the live data first, then switches in one step
- Missing lines are not a reason to delete orders

### Good answer

The import trusted that a file is a full file.

The most likely reason is time. At two o'clock we started to read, and the factory was still writing. So I'd ask them for a sign, like a second, empty file with the ending "done", or a new file name at the end.

Then the file should have a last line with the number of orders and the total amount. We count and compare. If they can't change anything, I compare with last week. If we normally get about eight thousand lines, and today there are four thousand, we stop and tell a person.

I also never load directly over the live data. We load into a separate table, check it, and then switch in one step. If the check fails, people work with yesterday's orders.

The dangerous part is this: a full file also tells us what is gone. If a line is missing, many imports delete the order. With half a file, we'd delete half of the factory's orders.

### Many people say

"The import should have an error handler and send an email." But there was no error. Every line in the file was fine. The problem is what wasn't there, and an error handler never sees that. You must know what a normal file looks like.

### Follow-up

The holiday week starts, and the file is really only half as big. Now your check stops everything. What do you do?

### Follow-up answer

The check shouldn't decide alone. It stops, shows the numbers, and a person who knows the business can say "this is correct, go on" with one click. We record who did it. For known quiet days, we can lower the limit before. A false stop costs ten minutes, a false import costs days.

## Q3 · In the old system, a customer with status seven is blocked, but only if a second field is empty. Now I find this seven in the code of five new services. What went wrong, and how do you repair it?

seconds: 150

### Points

- The language of the old system has moved into the new code
- One translator at the border was missing
- New services should see a clear word, like "blocked"
- Unknown codes stop at the border, nobody guesses
- Repairs step by step: first adds the clear word, then removes seven
- An automatic check forbids old codes outside the translator

### Good answer

The number itself is not the problem. The problem is that five teams now must know a strange rule of the old system.

What was missing is a translator at the border. It's often called an anti-corruption layer: one small part that knows the old codes. It reads status seven and the empty field, and it says to the others: "This customer is blocked." The new services use only our own words.

The translator also has a rule for surprises. If tomorrow the status eleven comes, it must not guess. It puts this customer aside and tells us.

I'd repair it in steps. First I write down the list of codes, together with somebody who knows the old system. Then our customer data gets a new, clear field, and the old number stays beside it. One service after the other moves to the new field. When the last one is done, the number disappears.

Then a check in the build looks for the old codes outside the translator.

### Many people say

"We make a shared constant with the name BLOCKED for the seven." This is nicer to read, but the rule with the second field is still copied five times. And if the old system goes one day, all five services must change.

### Follow-up

We buy a new customer system next year. What does your translator give us then?

### Follow-up answer

We write a second translator for the new system, and the five services don't notice. For some months both can run, and we can compare: do both say "blocked" for the same customer? The work isn't zero, but it's in one place. Without the translator, the purchase would touch every service.

## Q4 · Citizens apply for a parking permit on our city website. The site calls an old system, which can handle only five requests at a time and is closed every night for two hours. People see errors. What do you change?

seconds: 150

### Points

- Accepts and saves the request first, without the old system
- Gives the citizen a number and an honest message
- A queue feeds the old system with at most five at a time
- At night the queue waits, and nothing is lost
- Checks before a repeat if the old system already has the request
- An alert looks at the age of the oldest waiting request

### Good answer

Today the citizen must wait for the old system. I'd cut this direct line.

The website checks the form, saves the request in our own database, and gives a number. The message must be honest. Not "your permit is approved", but "we have your request, you'll get an answer by tomorrow".

Behind it is a queue. A worker sends the requests to the old system, never more than five at a time. At night the worker stops, and the requests wait.

One detail needs care. Suppose we send a request and get no answer. If we just send it again, the citizen may get two permits and two bills. So we put our own number into a free text field, and before each repeat we search for it. If this isn't possible, a person looks at these few cases.

And I set an alert on the age of the oldest request.

The price is that nobody gets a permit at once any more. The city must agree to that.

### Many people say

"We add retries, then most errors disappear." With five places and many citizens, more tries fill the places even faster. And during the nightly pause, all tries are useless. The old system needs less pressure, not more.

### Follow-up

The mayor wants people to see at once if their street has free places. Can you do that?

### Follow-up answer

Yes, if a small delay is fine. We copy the number of free places from the old system from time to time and show it with the hour of the last update. But it's only information. The real decision still happens in the old system, so the page says "probably free", and never promises a place.

## Q5 · The old system sends us the birth date first of January 1900 for eight thousand customers. A developer wants to repair this in our import and set these dates to "empty". Good idea?

seconds: 120

### Points

- The idea is half right: it is surely not a real birth date
- Asks first what 1900 means there, it can have several meanings
- Keeps the original value beside the translated one
- "Unknown" with a reason is better than only "empty"
- The source stays wrong, so its owner gets a list
- The rule is visible and counted, not hidden in the code

### Good answer

The direction is right, but I'd not do it silently.

First I ask somebody who works with the old system. Perhaps 1900 was typed because the field had to be filled. But perhaps it means, "this customer is a company". Those are two different things, and with "empty" we lose the difference for ever.

Then I translate it into something clear: birth date unknown, reason "placeholder in the old system". I also keep the original value.

Then the source. We've hidden the problem on our side, but it's still there. Another team will read the same data and send eight thousand people a birthday card for more than 120 years. So the owner of the data gets a list, and perhaps the call centre asks for the date when these customers call.

And I count. If there are eight thousand today and nine thousand next month, somebody still types 1900 every day.

One more check: who uses the date? For an age limit, "unknown" must not mean "old enough".

### Many people say

"Yes, clean data at the border is good practice." It is good practice to translate at the border. But deleting a strange value without asking also deletes a hint. And nobody at the source ever learns that something is wrong.

### Follow-up

The owner of the old system says, "We have no time to correct this." What do you do?

### Follow-up answer

I accept it, but I make the cost visible: how many letters came back, how many calls we had, how many customers we couldn't check. And I look for the cheapest way to get new data right, maybe our own website asks for the date at the next login. The old eight thousand can then shrink slowly.

## Tips

- Say what must never happen to the old system: too much load, or writing around its rules.
- For each file or call, name how you notice that something is missing. Missing data makes no error.
- Speak with respect about old systems. They have earned money for twenty years, and their strange rules often have a reason.
