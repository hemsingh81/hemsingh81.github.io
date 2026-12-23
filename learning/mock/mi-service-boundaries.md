---
title: Where would you cut this system?
topic: Architecture
level: Architect
minutes: 25
interviewer: Arjun
role: Architect
read: services-breaking-monolith, dp-modular-monolith-ddd, services-data
summary: Find borders between services that last, decide who owns data, and join services again when the cut was wrong.
---

## Intro

Hi, I am Arjun, an architect. To cut a system into services is easy, but to cut it in the right place is hard. I will give you some real cuts, and you tell me if you like them. There can be more than one good answer.

## Q1 · A travel company has a customer service, a hotel service, a price service and a booking service. Every booking calls all four. They ask you, "Where should we have cut?" What do you say?

seconds: 120

### Points

- They cut by things, not by what the business does
- Such services are often only tables behind an API
- Cuts by jobs like search, booking, and paying hotels
- "Hotel" means something else in search and in accounting
- Each service keeps the data it needs for its own job
- Tests a cut with the most important use cases

### Good answer

They cut by things: customer, hotel, price. But almost every job needs all things, so it runs through all services.

I'd cut by what the business does. One part helps people to find a trip. One part makes the booking. One part pays the hotels. These jobs change for different reasons.

The surprise for many teams is that the hotel then lives in several places. For the search, a hotel has photos and stars. For accounting, it's a company with a bank account. These are two different things with the same name. Each service keeps its own small part.

I test such a cut on paper. I take the five most important use cases, walk through them, and count how often I cross a border. "Book a room" should stay inside one service nearly until the end.

The price is that some data exists twice, like the hotel name. We must keep it up to date. I accept that, because a name changes rarely, and a booking happens every second.

### Many people say

"One service for each entity, this is clean and follows single responsibility." It is easy to draw. But a table with an API has no business rules inside, so the rules move into the callers, and each change touches many services.

### Follow-up

They have no money for a new cut. What is the one thing you repair first?

### Follow-up answer

The booking path. I let the booking service keep its own copy of hotel names and room types. Then two of the calls are no longer needed when somebody books. The price is still asked, because it must be exact. The other borders can stay ugly for a while.

## Q2 · Shipping and invoicing both store the customer's address. A colleague says, "The same data in two services is always wrong. One service must own it, and the other one must ask." Do you agree?

seconds: 120

### Points

- Agrees that each fact needs one owner who may change it
- But a copy for reading is allowed
- Delivery address and invoice address are two different facts
- An old invoice must keep the old address
- Copies are updated by an event and may be a little late
- Asks who may change it and which rules apply

### Good answer

I agree with one half. Each fact needs exactly one owner, and only the owner may change it. But others may have a copy.

First I check if it is really the same data. The delivery address is where the parcel goes. The invoice address belongs to the person or company that pays. These are two facts with two sets of rules.

Then comes time. An invoice from March must show the address of March, even if the customer moves in June. So this address isn't a copy that is too old. It's part of the invoice and must never change.

For the normal address, I'd say that the customer profile owns it. If it changes, there is an event, and shipping updates its copy.

If shipping had to ask each time, no parcel could leave when the profile service is down. That's the price of having no copies.

The one thing I forbid is that two services both change the same fact.

### Many people say

"Yes, we must avoid duplicates, like in a normal database design." Inside one database this is a good rule. Between services, a rule of "always ask" makes every service depend on every other one. And history, like an old invoice, is not a duplicate.

### Follow-up

The customer moves while the parcel is being packed. Which address is on the label?

### Follow-up answer

This is a business rule, not a technical question. For example: until the label is printed, a new address changes the parcel. After that, it doesn't, and the customer is told so. The shipping service owns this rule, because only shipping knows if the label is already printed.

## Q3 · Eight services read and write the same orders table. Everybody knows it is bad, but the shop can't stop for even one day. How do you get to one owner?

seconds: 150

### Points

- First finds out who really reads and who writes
- Gives each service its own database login to see this
- Moves the writers first, one after the other, behind one owner
- Then gives the readers an API, a view or their own copy
- Takes away the database rights after each step
- Moves the table itself only at the end

### Good answer

I do it in small steps, and I begin with the writers.

First I need the truth. Often all eight services use the same database user, so nobody knows who does what. I give each service its own login. After two weeks I can see who reads and who writes.

Then I choose the owner, the service with most of the order rules. The other writers now call this owner. I move one writer at a time. After each move, I take away its right to write in the database. Without this step, somebody will write directly again next month.

Writers come first, because two writers can break a rule, like "a paid order can't be deleted". A reader can only get a wrong picture.

Then the readers. Some call the API. A report gets its own copy. For others, a database view helps for a while, so I can change the table behind it.

Only at the end, the table moves to the owner's own database. It takes months, but the shop never stops.

### Many people say

"We build a new order service with its own database, move the data, and switch all services over one weekend." Eight services at once is a big risk, and one forgotten report will write into the old table. Small steps with rights taken away are slower but safe.

### Follow-up

One writer is an old program that nobody can change. What now?

### Follow-up answer

Then I give it a place of its own. It writes into a small table, or a view, that looks like the old one. A job reads from there and calls the owner, with all the rules. So the old program changes nothing, but it can no longer touch the real orders.

## Q4 · Last year a school platform split timetable and room planning into two services. Now the team wants to join them again. The manager says, "We paid for this split. That would be a step back." How do you decide?

seconds: 150

### Points

- Money already spent is not a reason
- Asks if they always change and release together
- Asks if a job needs a transaction over both
- Reasons to stay apart: other team, other load, other safety needs
- Joins the running part first, and keeps two clear modules inside
- Keeps the old addresses so that callers notice nothing

### Good answer

The money is gone in both cases. I look for four signs. Do both parts change together in most tasks? Does one call the other in nearly every request? Does one team look after both? And do we write difficult code because a lesson and its room must be saved together? If most answers are yes, I join them.

I keep them apart if there's a real reason. For example, two teams, a very different load, or data that needs stronger protection.

Joining is also small steps. First, both run in one process, but as two modules with a clear border. The database can stay as it is. Later, the tables come together. The old web addresses stay, so callers notice nothing.

And I'd tell the manager: "We learned where the border is. We now pay less for each change." The clear modules also mean that we can split again, if we have a reason one day.

### Many people say

"We should keep it, small services are the modern way." The number of services isn't a goal. If one team needs two releases and extra repair code for each small change, the split gives nothing back.

### Follow-up

How would you see the mistake earlier next time, before the split?

### Follow-up answer

I make the border inside the one application first, as modules, and I watch it for some months. If nearly every change crosses the border, it's in the wrong place, and moving it costs only a few days. A module that stays quiet behind its border is ready to become a service.

## Q5 · A hospital page shows fifty appointments. For each one, the appointment service asks the patient service for the name. A developer replaces the fifty calls with one big call, and it is fast now. Is the problem solved?

seconds: 120

### Points

- The speed problem is solved, and that is worth doing
- The dependency is still there: no patient service, no page
- One big call can also fail or be answered only in part
- Could keep the name in the appointment service as a copy
- With patient data, copies only the few fields that are needed
- Asks if the border is right when each page needs both

### Good answer

Half of it. The page is fast, and I'd release this change today. But only the speed is repaired.

If the patient service is down, nobody in the hospital sees today's appointments. One big call or fifty, the dependency is the same.

So I ask what the page really needs. It is a name and maybe the year of birth. The appointment service could keep these two fields and update them by an event when they change. Then the list works even when the patient service is down.

But this is patient data, so I'm careful. Each copy needs protection, and each copy must be deleted when the original is deleted. So I copy two fields, never the full record.

If we don't want a copy, the page should at least show times and rooms without the names, and not only an error.

And if we find ten such pages, I'd ask a bigger question: is the border between these two services in the right place?

### Many people say

"Yes, the N plus one problem is solved." This is the right name for the slow part. But it hides the second problem, because in normal weeks nobody sees it. It comes back on the day when the patient service has a fault.

### Follow-up

A patient changes their name, but the update event is lost. How do you notice?

### Follow-up answer

Without a check, I don't. So each copy keeps the version number of the patient record. Once a night, a job compares ids and versions with the patient service and repairs the differences. It also counts them. If the number grows, something is wrong with our events.

## Tips

- Test each border with a real use case, and count how often you cross it.
- Say "one owner, many readers". It is short, and it answers most questions about data.
- Joining two services again is a normal decision. Say calmly what it costs and what it saves.
