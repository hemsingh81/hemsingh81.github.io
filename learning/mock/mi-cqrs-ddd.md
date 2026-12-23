---
title: CQRS, event sourcing and bounded contexts
topic: Architecture
level: Architect
minutes: 25
interviewer: Kavita
role: Architect
read: arch-cqrs, dp-cqrs-event-sourcing, dp-modular-monolith-ddd, arch-event-driven
summary: Know when these patterns help, when they hurt, and how to find good borders.
---

## Intro

Hello, I am Kavita, and I am an architect in the platform team. Today we discuss some patterns that many people know by name, but use in the wrong place. I am more interested in your judgement than in definitions.

## Q1 · Many people think CQRS needs two databases. What is it really, in its smallest form?

seconds: 90

### Points

- Separates the model for writing from the model for reading
- Smallest form: two code paths and one database
- Writes protect the business rules, reads serve the screens
- Separate databases are an extra step, with delay and cost
- Doesn't need event sourcing or a message broker

### Good answer

In its smallest form, CQRS means that I use one model to change data and another model to read data. That's all. Both can use the same database. For example, when a customer changes an order, my code loads the order object, checks the rules and saves it. When a screen shows a list of orders, I don't need this rich object. I write a direct query that returns exactly the columns the screen needs. So the write side protects the rules, and the read side is simple and fast. The next step is a separate read store, for example a search index or a prepared table. I do this only when reads and writes have very different needs, because now I must copy the data, and the copy is a little late. CQRS also doesn't need event sourcing or a message broker. People often use them together, but they are separate decisions. I usually start with the smallest form, and only in the parts that need it.

### Many people say
"CQRS means a write database, a read database and events between them." This is one possible form, and many articles draw it like this. People who know only this form often say no to CQRS because of the effort. So they miss a small change that could make one difficult class simple.

### Follow-up

Would you use it in the whole system?

### Follow-up answer

No. Many parts are simple forms: save, load, change, delete. There, two models only mean more code. I use it in the part with difficult rules or very heavy reading, such as orders or the product search. The rest stays simple, and new developers thank me for it.

## Q2 · A client wants event sourcing for a new system, because they heard it is modern. When do you say yes, and when do you say no?

seconds: 120

### Points

- Stores every change as an event, not only current state
- Says yes when history is part of the business
- Says no for simple data entry systems
- Names the costs: event versions, rebuilding, harder queries
- Offers an audit table or change history as cheaper option
- Limits it to one part of the system

### Good answer

"Modern" is not a reason, so I ask what they need. Event sourcing means we don't store only the current state. We store every change, as a list of events, and we calculate the state from them. I say yes when the history itself is the business. A good example is a money ledger. "Why is the balance this number?" is a daily question there, and the answer must be exact. I say no when it is a simple system to enter and show data, for example a list of employees. The cost is real. Old events stay for years, so we must read every old version. We can't easily ask "show all customers in Pune", so we need read models. And rebuilding a read model from many events takes time. If the client only wants to know who changed what, a history table or temporal tables in SQL are much cheaper. If they really need event sourcing, I use it in one part, like the ledger, and not everywhere.

### Many people say
"Yes, because we get a full history and can go back to any point in time." Both are real advantages. But the candidate said yes before asking what the client needs. They also forget the people: many developers have never worked this way, and the client's team must maintain it for years.

### Follow-up

An account has two million events. Loading it is slow. What do you do?

### Follow-up answer

I save a snapshot, for example after every few hundred events. It holds the calculated state at that point. To load the account, I read the last snapshot and only the events after it. The snapshot is just a help. I can delete it and calculate it again. I also ask if the account can be closed by year.

## Q3 · You join a large insurance company. How do you find the bounded contexts?

seconds: 150

### Points

- Talks with business people, not only reads the code
- Looks for one word with different meanings
- Follows the business flow and its events in a workshop
- Checks which rules and data must change together
- Compares the borders with how teams work
- Starts with modules, because first borders are often wrong

### Good answer

I start with the people, not with the code or the tables. A bounded context is an area where each word has one clear meaning. So I listen for words that change. In insurance, "policy" is a good example. For the sales team, it is an offer with a price. For the claims team, it is a list of what is covered. For finance, it is a plan of payments. One word, three meanings, so probably three contexts. Then I do a workshop, often called event storming. We put the business events on a wall in order: offer made, policy signed, claim reported, claim paid. Where the people or the language change, I draw a possible border. I check which rules must be correct together at the same moment. Those stay on the same side. Then I look at the teams, because a context with three owners won't work well. My first borders will not be perfect. So I start with modules inside one application, and make separate services later.

### Many people say
"I look at the database and make one context for each group of tables." Tables are easy to get, and they do show something. But they show how somebody saw the business years ago. One big policy table looks like one thing, and inside it, the needs of three departments are mixed.

### Follow-up

Two contexts both need the customer's address. Who owns it?

### Follow-up answer

One context owns it, for example customer care, and only it can change the address. The others get an event and keep the small copy they need. But a signed contract keeps the address from that day. It looks like the same data, but it has a different meaning, so it must not change.

## Q4 · After we introduced a separate read database, users save a new address and still see the old one. The support team gets many calls. What do you do?

seconds: 120

### Points

- Explains the cause: the read copy is updated later
- Measures the delay first: normal, or something broken
- Reads the user's own fresh change from the write side
- Or shows the saved value and a clear message
- Sets a target for the delay and an alert
- Asks if this screen needs a separate read database

### Good answer

The read database is a copy, and it is updated a little after the write. Users read the copy too early. First I measure the delay. If it is normally half a second and today it is ten minutes, something is broken, maybe the process that updates the copy has stopped. If the delay is normal, I change how this screen works. The user must see their own change. The easiest way is to read this one page from the write database directly after a save. Another way is that the save returns a version number, and the read side waits for this version for a short time. Or the page shows the value that the user just entered, with a clear message. Then I set a target, for example that the copy is less than two seconds behind, and an alert when it isn't. And I ask an honest question. Does an address screen need a separate read database at all?

### Many people say
"This is eventual consistency, it's normal. Users should refresh the page." The name is right, and a short delay is normal. But a user who sees the old address thinks that the save has failed, so they type it again or call us. And who has checked that today's delay is the normal one?

### Follow-up

The read database has wrong data because of a bug. How do you repair it?

### Follow-up answer

I don't repair rows by hand. I correct the code and build the read model again from the source, next to the old one. When the new one has caught up and the numbers match, I switch to it. This is a big advantage, as long as rebuilding was planned and tested before.

## Q5 · You use event sourcing, and events must never change. Now a customer asks you to delete all personal data. What do you do?

seconds: 150

### Points

- Sees the conflict: fixed events against the right to delete
- Best way: keep personal data outside the events
- Events hold only an id for the person
- Other way: encrypt with one key per person, delete key
- Also cleans read models, snapshots, logs and other copies
- Asks legal, because some records must be kept by law

### Good answer

This is a real conflict, and it is best solved on the first day, not when the letter arrives. In a new system, I don't put personal data into events. The event says "customer 512 placed an order", and the name and address are in a normal table. When the person wants to be deleted, I delete the row in that table. If the personal data is already inside events, a known way is to encrypt it with a separate key for each person. To delete the person, I delete the key, and then nobody can read the data. I would ask our legal colleagues if this is accepted in our case, because opinions can be different. They also tell me what we must keep. Often invoices must stay for some years. And the event store is only one place. Read models, snapshots, search indexes, exports and logs have copies too. So I keep a list of all these places.

### Many people say
"I add an event 'customer deleted', and the read models remove the data." This is a useful part, because the screens are clean after it. But the old events still hold the name and the address, and each rebuild reads them again. The customer asked us to delete the data, not to hide it.

### Follow-up

Now a different problem: an event was correct, but its shape must change. A field is split in two. What do you do with old events?

### Follow-up answer

I leave the old events as they are. New events get a new version. When the code reads an old event, a small function changes it to the new shape in memory. This is often called upcasting. So the business code knows only the newest shape, and I test with real old events.

## Tips

- For each pattern, say one place where you would not use it.
- Use one business example, such as insurance or a ledger, and stay with it.
- Speak about the cost for the team, not only about the technical beauty.
