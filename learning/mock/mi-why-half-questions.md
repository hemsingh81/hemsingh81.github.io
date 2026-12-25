---
title: Only half a question
topic: Architecture
level: Senior
minutes: 25
interviewer: Kavita
role: Staff engineer
read: why-half, why-short
summary: You get a situation, and then a very short follow-up such as "Why?" or "What about files?". Say what is really asked, and answer that.
---

## Intro

Hello, I am Kavita. I will describe a small situation, and then I will ask only a few words. That is how colleagues really ask. First find out what I want to know. If my question can mean two things, ask me back, and I will like it. And if something looks wrong to you, also say what you would change.

## Q1 · A shop writes each order to a database and also puts it into Service Bus. An event service then tells the mail program, the audit and the reports. My question is only: why two messaging services?

seconds: 120

### Points

- Says that there are two kinds of messages: jobs and news
- Payment or stock is a job and must not get lost
- A failed job waits in the dead-letter queue
- News can have many receivers, and the shop doesn't know them
- With one or two receivers, a topic alone is enough

### Good answer

Because the shop sends two different kinds of messages.

"Take the payment for this order" is a job. It must be done, also if the payment service is down for ten minutes. Service Bus keeps it, tries again, and puts it into the dead-letter queue if it never works. Then a person can look at it.

"This order is paid" is news. The shop doesn't wait for anybody. The mail program, the audit and the reports each do something different with it. Next month a fourth program can listen, and the shop doesn't change. That is the strength of Event Grid.

Now the honest part. Two services mean two places to look when something is missing. If only one or two programs listen, I would take a Service Bus topic for both and leave the second service out.

### Many people say

"Service Bus is for messages, and Event Grid is for events." That sounds like a reason, but it only repeats the names. A strong answer says what would go wrong with only one of them, and when one of them is enough.

### Follow-up

And if Event Grid can't reach the audit program for two days?

### Follow-up answer

Event Grid tries again for 24 hours at most, and then it drops the event. For mail that may be fine. For an audit it isn't. So I set a storage account for undelivered events, and we send them again later. Or I put a queue in front of the audit program. Then its events wait until it is back.

## Q2 · You have said: three copies of the API, nothing in memory, and the cart is in Redis. Good. What about files?

seconds: 90

### Points

- Sees the gap: a file on one server is invisible to the others
- A replaced server loses its local files
- Files go to shared storage, such as Blob Storage
- The database keeps the path and the owner
- Short-lived links let the browser load the file directly

### Good answer

Thank you, I forgot them.

If copy one writes an invoice to its own disk, copy three can't find it. The customer clicks again and gets an error, and sometimes it works. When copy one is replaced, the file is gone completely. So the servers did keep something: files on their own disk.

I put the files into Blob Storage. The database keeps the path, the owner and the date. When the customer wants the invoice, the API checks the rights and gives out a link that is valid for a few minutes. The browser loads the file directly, so the API doesn't carry it.

A local disk is still fine for a file that lives for one request only. For example, we make a PDF, upload it and delete it.

### Many people say

"We use a shared network folder for all servers." It works, and for an old program it can be right. But for new code, you now have a drive that everybody depends on. And you still need a way to give one customer one file safely.

### Follow-up

The customers now upload videos of two gigabytes. What changes?

### Follow-up answer

The upload must not go through the API. The API gives out a link that allows writing one file, for a short time. The browser sends the video in blocks directly to the storage. If the network stops, it only sends the missing blocks again. Then an event starts the virus scan, and before that nobody else can open the video.

## Q3 · A program had a key for the database in its settings. Now it has a managed identity, and there is no password anywhere. Your manager looks at it and asks: how does the login actually happen?

seconds: 150

### Points

- The program asks a local address of its host for a token
- Entra ID gives a signed token that ends after a while
- The program sends this token to the database
- The database checks the token and then the rights
- An identity without rights still can't read anything

### Good answer

For a manager, I'd say it like this. Before, the program had a copy of a key. Now it shows a visitor card that Azure makes for it, and the card ends by itself.

In detail: the program asks a local address, which exists only on its own host in Azure. The platform knows which identity belongs to this host and asks Entra ID for a token. The token is signed, it is only for the database, and it ends after a while. The program opens the connection with this token.

Then the database does two checks. Is the token real and still valid? And is there a user for this identity, with the right to read these tables? Without a user, the login fails, although the token is perfect. With a user but no rights, the login works, and the first query fails.

So nobody can copy a password, because there is none. But the rights stay my job.

### Many people say

"Azure handles it automatically." Yes, but the manager asked how. And this answer hides the step that is forgotten most often: somebody must give the identity its rights inside the database.

### Follow-up

It works in Azure, but not on the laptop of a new developer. Why?

### Follow-up answer

The local address for tokens exists only in Azure. On the laptop, the code must use the developer's sign-in, for example from the Azure CLI. `DefaultAzureCredential` in .NET tries both ways. The developer also needs their own rights, on the test database only. Nobody should copy a password into the settings to get around it.

## Q4 · Our assistant answers questions about company rules. One answer uses about five thousand tokens on the way in, and the question of the user is only forty of them. Do you notice something?

seconds: 120

### Points

- Nearly everything that goes in comes from us, not from the user
- Documents and the earlier talk are the big parts
- Fewer and better pieces, sorted again before sending
- Shortens the earlier talk to a summary
- Tests with real questions that answers stay right

### Good answer

Yes. The user is not the reason for the cost. We are.

Less than one percent is the question. The rest is what our program adds: the rules for the model, the pieces from the documents, and the earlier talk. So a shorter question saves nothing.

First I'd print one complete request and look at it. Often there are ten pieces, and only two belong to the question. Then I search for many, sort them again with a better model, and send the best three. The earlier talk becomes a short summary.

But I don't cut blindly. Before that, I collect fifty real questions with good answers. After each change, I check if the answers are still right. A wrong answer about a company rule can cost much more than the tokens.

Last, I look at the answer too. A word that comes out usually costs more than a word that goes in.

### Many people say

"Take a smaller model." That can help, but it doesn't touch the problem. The small model then also reads five thousand tokens, of which most are useless. And it may find the right sentence in them less often.

### Follow-up

After your change, the answers are cheaper, but questions with "and what about part-time staff?" are answered wrongly. What happened?

### Follow-up answer

This question points back to the one before. The search only sees "part-time staff" and finds any page about it. So before the search, a small step writes the question completely: "How many days of leave do part-time staff get?" Then the search finds the right piece. My test questions should have had such follow-ups too.

## Q5 · A payment is saved in our database. Then the program crashes, and the message for the monthly report is never sent. It happens about once a week. How would you prevent it?

seconds: 150

### Points

- Two systems have no common transaction
- Saves payment and message together in the same database
- A second program sends the stored messages
- A message can arrive twice, so the reader must notice that
- Compares report and payments regularly, to notice a gap early

### Good answer

The database and Service Bus can't be saved together in one step. Between the two, the program can always crash. Turning the order around doesn't help. Then we can have a message about a payment that was never saved.

So I save only in one place. In one transaction, I write the payment and also a row with the message into a table, the outbox. Both are there or none.

A second program reads this table, sends the message and marks the row. If it crashes after sending and before marking, it sends the same message again. So the report must remember which payment numbers it has already counted.

And two things that are easily forgotten. The missing payments of the last months must be found and added once. And from now on, a small check compares both sums every night. If they differ, somebody gets a message.

### Many people say

"I send the message in a try-catch and try three times." That helps when Service Bus has a problem. But here our own program has stopped. Nothing is left that could try again.

### Follow-up

The second program is down for a whole weekend. What do you see on Monday?

### Follow-up answer

No payment is lost, but the report is two days behind, and many rows wait in the outbox. When the program starts again, it sends everything in one wave, so it should go slowly. And I'd ask why nobody noticed. We need an alarm when the oldest row in the outbox is older than a few minutes.

## Tips

- Say the situation in one sentence before you answer. It shows that you've heard the hidden half.
- "Why" wants a reason, "how" wants steps, and "what about" shows a gap. Listen for this first word.
- If a question can mean two things, ask back with two choices. Then wait.
