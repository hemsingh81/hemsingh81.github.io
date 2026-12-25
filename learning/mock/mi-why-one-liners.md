---
title: Which service, and why?
topic: Architecture
level: Senior
minutes: 25
interviewer: Arjun
role: Architect
read: why-short, why-aws
summary: Short questions about AWS and Azure services. A good answer has a name, a reason and a limit, and each question here hides one trap.
---

## Intro

Hello, I am Arjun. My questions today are short, and your answers may be short too. Please give me three things each time: the name, the reason, and the point where your choice is no longer right. If you only give me a name, I will ask "why" anyway.

## Q1 · A pizza chain puts each order into one SQS queue, and the kitchen reads it. Last week, the loyalty program started to read the same queue. Since then, some pizzas are never baked. Why, and which service is missing?

seconds: 90

### Points

- In a queue, each message is for one reader
- Kitchen and loyalty program take orders away from each other
- SNS in front, because two services need the same news
- Each service gets its own SQS queue behind it
- With only one receiver, the queue alone was right

### Good answer

SNS is missing, the topic service.

A queue is made for work: one message, one reader. When the loyalty program takes an order and deletes it, the kitchen never sees it. Both programs work correctly. They only steal from each other.

Now two services need the same news. So the shop sends each order to an SNS topic. The topic gives a copy to every receiver. Behind it, the kitchen has its own SQS queue, and the loyalty program has another one.

I keep the queues, because a normal SNS topic doesn't store messages for later. If the loyalty program is down for an hour, its copies wait in its own queue. The kitchen doesn't notice anything.

The limit: this makes sense from the second receiver on. As long as only the kitchen was there, one queue was the right answer. On Azure, a Service Bus topic does both jobs in one product.

### Many people say

"SNS is for many, SQS is for one." The words are correct, but they don't explain the lost pizzas. A strong answer says what happened to one order: the wrong program took it and deleted it. Then the name of the service comes by itself.

### Follow-up

The kitchen gets three more computers, and all four read the kitchen queue. Do the computers now also need a topic?

### Follow-up answer

No. The four computers do the same job, so it is good that each order goes to only one of them. That is how a queue shares work. My rule is: same job, same queue. Another job, another queue. But one order can arrive twice, so a computer first checks if this pizza is already in work.

## Q2 · An auditor asks two things about our Azure storage account. Who changed its settings eight months ago? And who read one salary file last week? The team opens the Activity Log and finds neither. Is the log broken, and what do you change?

seconds: 120

### Points

- The Activity Log records changes to resources, not reading of files
- It keeps entries for ninety days only
- The settings change was recorded, but it is too old
- Reading needs the resource logs of the storage account
- Sends both logs to a workspace before somebody asks

### Good answer

The log is fine. The two answers are missing for two different reasons.

The Activity Log on Azure writes down who created, changed or deleted a resource. So the settings change was in there. But Azure keeps these entries for ninety days, and eight months is much longer. If nobody sent the log to another place, this answer is gone.

The second one was never there. Reading a file isn't a change of the resource. For that, I need the resource logs of the storage account, and they are off by default.

So I'd tell the auditor honestly: we can't prove it for the past. Then I'd repair it today. Both logs go to a Log Analytics workspace, and we choose how long they stay there. And people read with their own sign-in, because a shared key leaves no name in the log.

The price is storage and cost for each logged read. So I switch on read logs for the accounts with sensitive files, not for product photos.

### Many people say

"Then we look in Application Insights." It shows how our own application feels: requests, errors, slow calls. A person who opens the file with a storage tool never passes through our application. So we would find nothing there either, and it would look as if nobody had read the file.

### Follow-up

The same auditor visits our AWS team tomorrow. Which service do they open, and will they have the same two holes?

### Follow-up answer

They open CloudTrail, and yes, the holes are nearly the same. The event history shows changes of the last ninety days. For longer, they need a trail that writes into S3, best in a separate account. Reading single files is a data event, and these are off by default. So tonight they should check both settings.

## Q3 · I asked two candidates, "Which service notices that somebody uses our stolen AWS key at night?" The first one said, "WAF, the firewall." The second one said, "CloudTrail." What do you say, and what do you add?

seconds: 120

### Points

- Says GuardDuty, because it looks for strange behaviour
- WAF only sees requests to our website or API
- CloudTrail writes everything down but judges nothing
- GuardDuty warns, it doesn't stop the key
- An alert must reach a person or an automatic rule

### Good answer

I say GuardDuty.

A thief with a key doesn't visit our website. The thief calls AWS directly and creates servers there. WAF stands at the door of the website, so it never sees this call.

The second candidate is closer. CloudTrail has the call, with the key, the time and the address. But it is a diary. It doesn't say, "This is strange." GuardDuty reads such logs and compares. A key that is suddenly used from another country is something that it reports.

Now the part that both forgot. GuardDuty only warns. If the message goes to a mailbox that nobody reads at night, the servers run until morning. So a serious finding must wake somebody up. Or a rule switches off the key by itself.

GuardDuty must also be switched on, in each region. Thieves like the regions that we never look at.

On Azure, my answer is Microsoft Defender for Cloud.

### Many people say

"We use GuardDuty, so we are protected." The name is right, and that is why the mistake is hard to hear. A smoke alarm doesn't put out a fire. Ask who hears it at three in the morning, and what this person is allowed to do.

### Follow-up

You let a rule switch off suspicious keys without asking a person. One night it switches off the key of our own shipping program. What did you learn?

### Follow-up answer

That an automatic brake can also stop our own car. For some keys, the rule should call a person first. But the better lesson is another one: a program shouldn't have a long-lived key at all. With an IAM role, it gets new access for a short time, and there is much less to steal.

## Q4 · An Azure Function makes a small copy of each uploaded photo and writes it into the same container. On the first day, we uploaded two hundred photos, and the function ran a million times. Is it the wrong service, and what do you do?

seconds: 120

### Points

- The function is right: short work, started by an event
- Its own result is a new file and starts it again
- Stops the function first, then repairs
- Writes the copies into a different container
- Sets an alert on the number of runs

### Good answer

No, the service is right. The way of the files is wrong.

The work is short, it starts from an event, and between two uploads nothing has to run. That is exactly what a function is for. A server would wait all day for some seconds of work.

But a small copy is also a new file. So storage reports, "There is a new file," and the function starts again. It makes a copy of the copy, and so on. Nobody sees an error, only a high bill.

First I stop the function. Then I send the results into a second container, and only the first one starts the function. I also set a filter for the event, so one wrong setting isn't enough to start the circle again.

For the future, I want an alert: two hundred uploads and more than a thousand runs can't be right. A maximum of parallel copies makes such a mistake slower and cheaper.

### Many people say

"I check in the code if the photo is already small." It works, until somebody changes the size. And the function still starts once more for each copy, and we pay for that. A separate container solves it without a line of code, and everybody can see the rule.

### Follow-up

Next month, customers upload long videos. Converting one of them takes two hours. Do you still take the function?

### Follow-up answer

No. Some plans allow very long runs, but the machine below can still go away in the middle, and then two hours are lost. The upload event puts a job into a queue, and a container job works on it. It saves its progress in pieces. The event is still the start, only the work happens in another place.

## Q5 · I asked, "Where do you store invoices on Azure?" The candidate said, "Blob Storage, because it is scalable, secure and highly available." Every word is true. I still gave no point. Why, and what would you say?

seconds: 90

### Points

- These three words fit nearly every cloud service
- A reason must rule out another possible choice
- The server's disk can disappear together with the server
- The browser can load the file directly from storage
- Changes the choice if a program needs a folder

### Good answer

Because these reasons don't decide anything. I can say "scalable, secure, highly available" about a database, a queue or a web server. So I haven't heard why it is Blob Storage and not something else.

A good reason hits the other candidates. I would say it like this.

"I put invoices into Blob Storage. The disk of the server is no place for them, because the server can be replaced at any time, and its disk goes with it. The database could hold them, but then it grows with files that nobody searches inside. And the browser can load a file directly from storage with a short-lived link, so our servers have no work.

I change my mind if an old program can only open a network folder. Then I take Azure Files."

That is half a minute. It has a name, a reason that rules out two others, and a limit. Then I stop talking, and you can ask.

### Many people say

"Maybe you wanted more details, such as tiers and redundancy." More details make the answer longer, but not better. The missing part isn't knowledge about Blob Storage. It is the sentence that begins with "and not", because an architect is paid for the choice.

### Follow-up

And if I ask you about a service that you have never used, for example Amazon Kinesis?

### Follow-up answer

I say so in the first sentence. Then I use what I know: "It takes in a stream of events, so its brother on Azure is Event Hubs. I'd choose it when several programs read many events." And I name what I would check first: how long it keeps the data, and how it splits it.

## Tips

- Practise one sentence with "and not": "I take this, and not that, because ..."
- Say your limit without being asked. It shows that you have used the service.
- Stop after half a minute. A short answer invites the next question.
