---
title: Status 409, and what should I do now?
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Vivek
role: API developer
read: net-aspnetcore, arch-gateway-bff
summary: Helpful errors, checks in the right place, a safe second POST, very long imports and an update that deletes data.
---

## Intro

Hi, I am Vivek. I build APIs in ASP.NET Core, and I also have to use the APIs of others, so I know both sides. Let us talk about the small decisions that make an API pleasant or painful. Think of the person who calls it.

## Q1 · A customer sends support a screenshot: "Something went wrong." In this hour, our API wrote two million log lines. What do you change so that next time we find the reason in one minute?

seconds: 90

### Points

- Every error answer has an id that is also in the log
- A fixed error code and a sentence that helps the user
- One central place turns exceptions into answers
- No stack trace or SQL text goes to the client
- All errors have the same form, like problem details

### Good answer

I give every error answer an id. The user sees "We could not save your booking, number so and so". The same id is in every log line of this request, also in the services behind it. Support pastes it, and we have the story in one minute.

The answer itself has a standard form, called problem details. It has a status, a short title, a fixed error code for programs, and the trace id. ASP.NET Core can make it for us. The code must stay the same, because clients write logic for it. The text may change.

I do this in one central exception handler, not with a try and catch in each endpoint. So nobody can forget it.

And I am careful with details. A stack trace or an SQL message helps us, but it also helps an attacker. So it goes to the log only.

The price is small: the frontend must show the id, and support must learn to ask for it.

### Many people say

"We return the exception message, so that we see the problem directly." It helps us during development. In production, it shows table names and paths to strangers, and the customer still can't do anything with it. The id gives us more, and shows less.

### Follow-up

Now a user sends a wrong postcode fifty times a day. Should this be in our error dashboard?

### Follow-up answer

Not as an error. The API did its job and said no. I count these answers as a number, by error code. If "wrong postcode" suddenly goes from fifty to five thousand, something changed, maybe a new app version. So I alert on the change and not on the single case.

## Q2 · An order arrives with quantity zero. Another one asks for ten chairs, but only four are left. A third has the same order number as yesterday. Where do you check each one, and what does the client get back?

seconds: 120

### Points

- Quantity zero is a wrong request, checked at the edge, 400
- Four chairs is a business rule, checked in the domain code
- The double number is finally protected by a unique index
- The last two are conflicts with our data, for example 409
- Reports all wrong fields at once, not one by one

### Good answer

They look similar, but they are three different things.

Quantity zero is wrong in itself. I need no database to see it. I check it at the edge, before my business code runs, and answer 400. And I return all wrong fields together. Nobody likes to repair one field and then hear about the next one.

"Only four left" is not a bad request. Yesterday it was fine. It depends on our data now, so the business code checks it. I answer 409, conflict, with a code like "not enough stock" and the number four, so the client can offer it. Some teams use 422 here. That is fine, if the whole API does the same.

The same order number I can check in code too, but two requests can come in the same moment and both see "free". Only a unique index in the database is safe. I catch this one database error and also return 409.

So: form at the edge, rules in the business code, and the last word in the database.

### Many people say

"Validation belongs in the frontend, there the user gets quick feedback." The quick feedback is right. But a partner or an old app version calls the API without this frontend. The server must check again, and the database protects what only it can know.

### Follow-up

The client developer says: "I get 409 for two reasons. What should my program do?"

### Follow-up answer

A good question, because the status alone is not enough. The program reads the error code in the body. "Not enough stock" means: ask the user for a smaller number. "Order number exists" means: load the existing order. I write both codes with the right reaction in the API description.

## Q3 · Patients book a doctor's appointment in our app. On weak networks the app sends the POST again, and some people have two appointments. The team wants to block equal requests for ten seconds. Is that enough?

seconds: 150

### Points

- No: a repeat can also come after ten seconds
- Two real bookings can look equal, for example for two children
- The app makes one key per booking and sends it again
- The server stores the key together with the appointment
- A repeat gets the first answer again, not an error
- The same key with other data is refused

### Good answer

It makes the problem smaller, but it is a guess, in both directions.

A phone can lose the network for a minute and then repeat. Ten seconds don't catch this. And the other way: a mother books two free places in the same clinic for her two children. This looks like the same request, and we block a real booking.

The server can't know what the user means. The app knows. So the app creates a key when the user presses "book", a random id. If it must repeat, it sends the same key.

On the server I save the key and the appointment in one transaction, with a unique index on the key. If the key exists already, I create nothing. I return the first answer again, so the app is happy and shows the appointment. If the same key comes with other data, it is a fault in the app, and I refuse it.

The price is one more table, and a rule for how long we keep keys.

### Many people say

"We disable the button after the first click." Good for impatient fingers, and I would do it too. But here the app itself repeats after a lost answer, so nobody presses the button a second time. The server needs a way to recognise the repeat.

### Follow-up

The second request arrives while the first one is still running. What do you answer?

### Follow-up answer

The unique index stops the second one, but there is no finished answer yet. I can wait a short moment and look again, or return 409 with the hint "still in progress, try again soon". The important thing is that I don't start a second booking and don't say "failed".

## Q4 · A factory sends us a file with twenty thousand parts. The import needs six minutes, but the connection is cut earlier. The client then sends the file again. How should this API look?

seconds: 150

### Points

- Accepts the file quickly and answers 202
- Gives an address where the client can see the state
- A worker imports the file from a queue
- Reports the wrong rows with line number and reason
- Agrees what happens with good rows if some are wrong
- Recognises the same file when it comes again

### Good answer

I don't raise the time limit. Next year the file is double, and we have the same talk again. I separate "I have received it" from "I have finished it".

The client sends the file. I store it, create an import job and answer 202, accepted, within a second or two. The answer has an address for this job. There the client sees: waiting, running with eight thousand of twenty thousand, or finished. A worker does the real job from a queue.

At the end, the job shows a result per row. "Row 512: unknown material code." With twenty thousand rows, some will be wrong. So I ask the factory first: do we save the good rows, or all or nothing? Both are fine, but it must be clear.

And because they send files twice, the client gives each import its own id. The same id returns the same job.

The price is more work for the client, who must ask for the state. For ten rows I would keep the simple direct answer.

### Many people say

"Increase the timeout to ten minutes." It works today. But there is often more than one timeout on the way: client, gateway, load balancer. A long open request also dies with every release, and then nobody knows which rows were saved.

### Follow-up

The factory does not want to ask for the state every few seconds. What can you offer?

### Follow-up answer

We can call them: a webhook, so a small POST to their address when the job is finished. But their server can be down in this moment. So I try again for some hours, I sign the message so they can trust it, and the state address stays. The call is comfort, the state is the truth.

## Q5 · A client updates only the phone number of a customer with PUT. After that, the email address is empty. The client developer blames us, our team blames them. Who is right?

seconds: 120

### Points

- By the rules, PUT replaces the whole object
- A missing field and an empty field look the same in C#
- The API accepted a dangerous call without a warning
- PATCH, or a small separate endpoint, changes only one thing
- Makes important fields required, so mistakes are visible

### Good answer

By the book, our team is right. PUT means: here is the complete new version. No email was in it, so the email is gone.

But I'm not happy with that. We let somebody delete data without noticing it.

Look at what happens in C#. The JSON has no email. The property becomes null. If the client sends "email: null" on purpose, it also becomes null. My code can't see the difference. With a yes-or-no field it is worse: a missing value silently becomes false.

So for small changes I offer something else. A PATCH that changes only the fields that were sent, and there I must really keep the difference between "not sent" and "sent as empty". Or a clear small endpoint, "change phone number". I often like that one more, because the reason of the change is clear.

And in the PUT I mark the email as required. It may be empty, but it must be there. So the next client gets a 400, not a customer without an email.

### Many people say

"Ignore null values, then nothing is lost." Now the email survives. But a customer who really wants to remove the email can't do it anymore. The two meanings are still mixed, only the damage is on the other side.

### Follow-up

We add a new field "newsletter" to the customer. Old apps still send the PUT without it. What happens?

### Follow-up answer

Each time an old app saves something, the newsletter choice would be switched off. The app doesn't know the field, so it can't send it. So a new field in a PUT must be optional, and "not sent" means "keep the old value". This is one more reason why I like small endpoints.

## Tips

- Choose a status code by the question: what should the client do next?
- Say what happens when the same request comes twice. Many candidates forget it.
- Name the last line of defence, usually a rule in the database.
