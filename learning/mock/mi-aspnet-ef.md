---
title: ASP.NET Core and EF Core in real projects
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Anjali
role: Backend developer
read: net-aspnetcore, net-efcore, sa-m10, messaging-outbox
summary: The request pipeline, the N+1 problem, change tracking, lost background work, and two users who save the same record.
---

## Intro

Hello, I am Anjali, and I work on our order services. We use ASP.NET Core and EF Core every day, so my questions come from bugs we really had. Please talk as you would talk to a colleague in the team.

## Q1 · A request comes into an ASP.NET Core application. Tell me its way to the endpoint and back, and why the order of the middleware matters.

seconds: 90

### Points

- Middleware forms a chain, and the request goes through it
- The response goes back through the same chain in reverse
- Any middleware can stop the request and answer itself
- Exception handling stands near the start to catch later errors
- Authentication must come before authorization

### Good answer

A request goes through a chain of small parts called middleware. Each part can do something, then call the next one. At the end is the endpoint, which runs our code. Then the response goes back through the same chain in the opposite direction.

A middleware can also stop the request and answer by itself. For example, static files are returned without reaching our endpoint.

So the order matters. Exception handling must be near the start, because it can only catch errors from the parts that come after it.

Authentication must come before authorization. The first asks, who are you? The second asks, are you allowed? If the order is wrong, the second one does not know the user, and good users get an error.

A small example from daily work: if I put request logging at the very end, I never see the requests that were refused earlier. So I put it near the start, and it also measures the full time.

### Many people say
"The order matters because middleware runs from top to bottom." This is right, but it's only the way in. The response goes from bottom to top. Without the way back, a candidate can't explain why error handling at the top catches an error from the very end, or how one middleware measures the full time.

### Follow-up

When would you use an endpoint filter and not a middleware?

### Follow-up answer

Middleware is for things that every request needs, such as logging or error handling. An endpoint filter runs only for the endpoints I choose, and it can see the method arguments after they are read. So checking the input of one group of endpoints is a good job for a filter.

## Q2 · A page shows fifty orders with the customer name, and it is slow. You find fifty-one SQL queries. What is this, and how do you repair it?

seconds: 120

### Points

- Names it as the N+1 problem
- One query for the list, then one more for each row
- The usual reason is lazy loading or a query in a loop
- Repairs it by selecting only the needed fields in one query
- Mentions Include as the other way, when full entities are needed
- Finds it early by looking at SQL logs or traces

### Good answer

This is the N+1 problem. One query reads the fifty orders. Then for each order, one more query reads the customer. Each query is fast, but fifty trips to the database cost time.

It usually comes from lazy loading. The code only touches order dot customer inside a loop, and EF Core quietly goes to the database. A query written inside a loop does the same.

For a page that only shows data, I write one query with Select. I take the order number, the date and the customer name into a small class. EF Core makes one SQL query with a join, and we read only the columns we need.

If I need the full entities, because I will change them, I use Include for the customer.

To find it early, I look at the SQL in the development log. In production, a trace shows it very clearly: many small database calls in one request. I also like a test that counts the queries for the important pages.

### Many people say
"I'd put the customers in a cache." The page gets faster, so it looks like a success. But the code still asks fifty times, now mostly the cache. When the cache is empty, all the queries are back. And we have a new question: how old may a customer name be?

### Follow-up

You add Include for order lines and also Include for payments. Now it is one query, but slower. Why?

### Follow-up answer

The join multiplies the rows. An order with ten lines and three payments comes back as thirty rows, with the same data again and again. EF Core can use AsSplitQuery to send separate queries. That costs more trips, and the data can change between them. Or I select only what the page needs.

## Q3 · What does change tracking do in EF Core, and when do you turn it off?

seconds: 90

### Points

- EF Core remembers loaded entities and their first values
- On save it compares them and updates only what changed
- This costs memory and time for many rows
- Turns it off for data that is only read
- Keeps it on when the entities will be changed and saved

### Good answer

When I load an entity, EF Core keeps a reference to it and a copy of its original values. When I call SaveChanges, it compares both and sends an update only for the columns that changed. That is very comfortable, because I just set a property and save.

But it costs memory and time. If I load ten thousand rows for a report, EF Core remembers all ten thousand, and I never change one of them.

So for reading, I turn it off with AsNoTracking. If I select into a small class that is not an entity, there is nothing to track anyway.

I keep tracking on when I load something, change it and save it in the same request.

One mistake I have seen: somebody loads a product with no tracking, changes the price, calls SaveChanges, and nothing happens. There is no error. EF Core simply did not know about this object. So I make the difference clear in the name of the method.

### Many people say
"I always use AsNoTracking, because it's faster." For lists and reports, this is a good habit. The word "always" is the problem, because a later change to such an object is not saved. And for a single row, the gain is tiny. The trip to the database costs much more than the tracking.

### Follow-up

You use ExecuteUpdate to change a thousand prices. What must you remember?

### Follow-up answer

It sends the SQL directly and does not use the change tracker. So products that I already loaded still have the old price in memory. It also runs immediately, without waiting for SaveChanges. I run it before loading, or load again after it. If it must succeed together with other changes, I open a transaction.

## Q4 · After an order is saved, our code sends the confirmation email with Task.Run, so the customer gets a quick answer. Some customers never receive the email. What is going on, and what do you change?

seconds: 150

### Points

- Work started with Task.Run is lost when the app restarts
- Errors in that task are not seen by anybody
- The scoped database context may already be disposed
- Saves the email job in the database, in the order's transaction
- A background worker sends it, with retries
- Makes sending safe, because it can happen two times

### Good answer

This work belongs to nobody. The request is finished, and the task runs alone in memory. If we deploy or the server restarts at this moment, the email is lost. If sending fails, nobody sees the error.

There is another trap. The task may use the DbContext of the request. When the request ends, that object is disposed, and the task fails.

My change has two parts. First, when I save the order, I also save a row that says, send this email. Both are in the same transaction. So either we have both or none. This is the outbox pattern.

Second, a background service reads these rows and sends the emails, or gives them to a queue. For each batch, it creates its own scope, and so its own DbContext. If sending fails, it tries again later.

An email can now go out two times after a crash. So I use the order number as a key and check it before sending.

### Many people say
"The mail server is not stable, so I add a try-catch and a retry inside the task." It helps when the mail server is slow. But the retry lives in the same memory and dies with the same restart. A simple check could show it: are the missing emails from the minutes around our deployments?

### Follow-up

We have three instances of the app. How do you stop all three from sending the same email?

### Follow-up answer

Each worker must claim a row before it works on it. For example, it updates the row with its own name and a time limit, and only one update can win. If this worker dies, the claim ends and another worker takes the row. Or I send the rows to a queue, which gives each message to one consumer.

## Q5 · Two people open the same product, both change it, and the second save removes the first change. A developer says, put SaveChanges in a transaction and it is solved. Is it?

seconds: 120

### Points

- Says no, SaveChanges already uses a transaction
- The problem is old data read in an earlier request
- Adds a version column as a concurrency token
- EF Core then gives an error if the version has changed
- Shows the user the newer data and lets them decide

### Good answer

No. SaveChanges already puts its updates in one transaction, so this adds nothing here.

Look at the time. Both people read the product at ten o'clock. The first saves at five past ten. The second saves at ten past ten, with a form that still shows the old values. These are separate requests. A transaction around the last save can't know that the form is old. And we can't keep a transaction open while a person thinks.

The right tool is optimistic concurrency. I add a version column, for example rowversion in SQL Server, and send it to the browser with the product. When the user saves, the version comes back, and EF Core puts it in the where part of the update. If the version is different now, no row is updated, and EF Core throws a concurrency exception.

Then I answer with a conflict. The page shows, somebody changed this product, here is the new data. The user decides.

### Many people say
"Yes, but we also need the isolation level Serializable." It sounds like expert knowledge, and this level does protect a read and a write inside one transaction. Here, the read happened minutes earlier, in another request. Even the strictest level can't protect a value that is already on somebody's screen.

### Follow-up

I set the version on the entity after loading it, but the conflict is never found. What did I do wrong?

### Follow-up answer

EF Core compares with the original value, not with the current value. You loaded the product again in the save request, so the original value is already the newest one. You must set the original value of the version to the one that came from the browser. Then the check works.

## Tips

- Tell what the database sees. Good answers about EF Core speak about SQL and round trips.
- Say how you would notice the problem in production, not only how to repair it.
- If a question has a quick answer inside it, like "use a transaction", test it with a small timeline.
