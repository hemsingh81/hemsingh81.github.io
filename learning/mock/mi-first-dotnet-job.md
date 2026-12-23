---
title: First .NET job, five small puzzles
topic: Azure and .NET
level: Junior
minutes: 25
interviewer: Kavita
role: Architect
read: net-modern-dotnet, net-cheatsheet
summary: A copy that is not a copy, a silent catch, a long stack trace, a query that runs three times and a setting from nowhere.
---

## Intro

Hi, I am Kavita, an architect here. This is a talk for your first .NET job, so I don't expect that you know everything. I will tell you small things that go wrong in real code. Think aloud, and it is fine to say "I would try this and look".

## Q1 · I put a customer object into a second variable and change the city in the second one. Now the first one has the new city too. Why, and how do I get a real copy?

seconds: 90

### Points

- A class is a reference type, both variables point to one object
- The assignment copies the reference, not the object
- With a struct, the values themselves are copied
- A record with the word "with" makes a new object
- A simple copy still shares the lists inside

### Good answer

A class in C# is a reference type. The variable doesn't hold the customer. It holds the way to the customer, like an address on paper. When I write "second equals first", I copy the paper. There is still only one house, so both see the new city.

With a value type, like an int or a struct, the assignment copies the value itself.

For a real copy I must create a new object. A record makes this easy: I write "first with city equals Pune" and get a new customer. The old one stays as it was.

But this copy is not deep. If the customer has a list of orders, both customers still share the same list. If I add an order to one, the other has it too. So for lists I also make a new list.

I would not change all classes to structs for this. Structs are good for small values, like a price or a point on a map.

### Many people say

"Classes are on the heap and structs are on the stack." This is what many books say first, and it isn't always true. More important, it does not explain the bug. Say what the assignment copies: the reference or the values.

### Follow-up

I give the customer to a method, and the method sets its parameter to a new customer. Does my variable change?

### Follow-up answer

No. The method got its own copy of the reference. If it points this copy to a new customer, my variable still points to the old one. But if the method changes the city of the customer it received, I see it, because we share this object. Only with the word ref could it change my variable.

## Q2 · In a bakery's order app, a developer put a try with an empty catch around the save. The developer says: the app does not crash anymore. You are new in the team. What is your answer?

seconds: 90

### Points

- The error is still there, now nobody can see it
- The user believes that the order is saved
- Catch only where I can do something useful
- Otherwise it goes up to one central handler that logs
- To pass it on, writes throw alone, without the variable

### Good answer

I would ask a friendly question: what does the customer see when the save fails?

Today they see "thank you for your order", and there is no order. The bakery bakes nothing. A crash is ugly, but it is honest. The empty catch turned a loud fault into a silent one, and silent faults cost more, because we find them days later.

My rule is: I catch an error only where I can do something with it. For example, the save fails because the order number exists. I know this case, so I show a clear message. All other errors I don't catch here. They go up to one central place, which logs them and shows a friendly error page.

If I must add something to the log and pass the error on, I write only "throw". If I write "throw ex", the stack trace starts again at this line, and the real place of the fault is lost.

So together we would remove the catch, or handle one exact case.

### Many people say

"At least write the error to the log in the catch." It's a step forward, because we can see it. But the program still continues as if the order was saved. The log doesn't bake the bread: the user must also hear that it failed.

### Follow-up

Is there any case where it is right to catch an error and just continue?

### Follow-up answer

Yes, when the work is optional. If the shop page can't load the "people also bought" list, I show the page without it. But I still log it, and I catch it only around this small part. The question is: can the user still do what they came for?

## Q3 · The log shows "object reference not set to an instance of an object", and then forty lines of stack trace. Most lines are from Microsoft libraries. How do you find the fault?

seconds: 90

### Points

- Reads the message and the inner exception first
- Looks for the first line from the top with our own code
- Lines below show who called whom
- The null often comes from an earlier place
- Repeats the fault with the same data, ideally in a test

### Good answer

A stack trace looks bad, but I read only a few lines.

First the type and the message. Here something was null, and the code tried to use it. If there is an inner exception, I read that too, because it often holds the real reason.

Then I go from the top down and look for the first line from our own code. The top line is the place where it happened. The lines below show who called it. If I'm lucky, it says "OrderService, line 84". The Microsoft lines in between I can normally skip.

In line 84 I find what can be null, for example customer dot address. But this line is only where the problem became visible. The real question is why the address is empty. Perhaps the customer came from an old import, or we forgot to load the address from the database.

So I take the order number from the log and repeat it with the same data. I write a small test that fails, then I repair it.

### Many people say

"I add a check: if it is not null, then continue." The red line disappears. But maybe every customer must have an address, and now the letter is simply not sent. First ask why it is null, then decide if the check is right.

### Follow-up

Line 84 has three dots in it: order dot customer dot address dot city. How do you see which one was null?

### Follow-up answer

The message doesn't tell me. In the debugger I stop at this line and look at each part. If it happens only in production, I split the line into steps, or log which part is missing. The nullable warnings of the compiler help too: they show me before the release where a null is possible.

## Q4 · A method returns the open invoices as IEnumerable. My code counts them, loops over them and counts again. The database got three queries, and the two counts are different. How can this be?

seconds: 120

### Points

- A LINQ query is a plan, it does not run yet
- It runs each time somebody counts or loops
- Another user changed the invoices between two runs
- Calls ToList once and works with this list
- Filters before ToList, so the database does the work

### Good answer

The method didn't return invoices. It returned a plan for getting them.

LINQ waits. When I write "where open", nothing happens yet. The query runs when I really need the result: when I count, loop or call ToList. We call this deferred execution. So count, loop and count again are three runs, and each one goes to the database.

Between the first and the last run, a colleague paid or added an invoice. So the counts are different. Both are correct, but for different moments.

I repair it by calling ToList once. Then the data is in memory, and I can count and loop without new queries. All three steps see the same invoices.

But the place of ToList matters. If I call it first and filter after, the database sends all invoices of the company, maybe a million, and we filter them in our memory. So first the filter, then ToList.

And I would like the method to return a list. Then the next developer can't make the same mistake.

### Many people say

"Then always write ToList directly after the table, to be safe." Safe, but expensive: this loads the whole table. The order is the important thing. The database filters, then ToList takes the small result.

### Follow-up

The same thing without a database: the query filters a list of numbers in memory. Can this also surprise us?

### Follow-up answer

Yes. If I write the query, then add a number to the list, and loop after that, the new number is in the result. The query runs only when I loop. And if the filter does heavy work, for example it reads a file for each item, every loop does this work again.

## Q5 · Your app sends test emails to a real customer address. You open appsettings dot json, and the address there is correct. Where can the wrong value come from?

seconds: 120

### Points

- Settings come from several places, the later one wins
- A second file for the environment, like Development or Production
- User secrets on my own machine
- Environment variables on the server win over the files
- Prints which source gave the value, but never secrets

### Good answer

The file is only one of several places. .NET reads them one after the other, and the last one wins.

First comes appsettings dot json. Then the file for the environment, for example appsettings dot Development dot json. On my own machine, also user secrets, which are stored outside the project. After that environment variables, and at the end the command line.

So I first ask: in which environment does this app think it runs? If nobody sets the environment name, it is Production. Then the app reads the production file, even on a test server. That alone can explain the real address.

If the environment is right, I look at the environment variables of the server or the container. The name looks a bit different, with two underscores between the parts, so a search for the normal name finds nothing.

.NET also has a debug view of the configuration. It shows each value and where it comes from. I use it only on my machine, because it shows passwords too.

### Many people say

"I restart the app and clean the build, then it works." Sometimes a restart does help, when a value was changed while the app was running. But here it would read the same wrong value again. Knowing the order of the sources is quicker than trying.

### Follow-up

How do you make sure that a test system can never write to a real customer again?

### Follow-up answer

I don't trust one setting. On test systems, I use a mail server that only collects mails and sends nothing out. And the app checks at the start: if this isn't production and the address is not one of our own, it stops with a clear message. A wrong setting then hurts nobody.

## Tips

- Say what you would look at first, and why. For a first job, the way of thinking counts most.
- Don't only repair the line. Ask why the value was wrong.
- If you don't know a word, say so and explain what you do know.
