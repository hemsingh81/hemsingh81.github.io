---
title: A bad week on AWS
topic: Operations
level: Architect
minutes: 25
interviewer: Kiran
role: On-call engineer
read: why-aws, why-recovery
summary: A zone is gone, a region may go, a flood of functions, and a bucket that somebody deleted. What you do first, and which design would have helped.
---

## Intro

Hi, I am Kiran, and I am on call this week. I will bring you the problems of five different clients. I want to hear your first look, your first action, and then the choice that makes the next week quieter.

## Q1 · A client runs nine containers in three zones, three in each. On a normal evening, each one works at seventy percent. Now one zone fails. What happens in the next minutes? Would you have chosen nine?

seconds: 120

### Points

- Six containers must carry the work of nine
- Seventy percent becomes about one hundred and five
- New ones start, but in a bad hour this isn't guaranteed
- Would run at least twelve, so eight stay
- The database must survive the zone too

### Good answer

The load balancer sees that three containers don't answer and stops sending requests there. That is good. But the work doesn't get less. Six containers now carry what nine did. Nine times seventy, divided by six, is one hundred and five percent. So all of them are too full, answers get slow, and some calls fail.

ECS starts new containers in the other two zones. It may take a minute or two. But at this moment, all other customers of the region do the same, so I don't want to depend on it.

I would have chosen twelve. Then eight are left, and each one works at about eighty percent. The users notice very little.

It costs three more containers all the time. This is the price for a quiet evening, and I'd show it to the client in exactly these words.

Then I ask about the rest. Is the database in several zones? Does anything else live only in the lost zone? Twelve healthy containers without a database help nobody.

### Many people say

"We use three zones, so we are highly available." Three zones are a good start, but they are only the places. The spare room in the other two is what saves the evening. Without the calculation, nobody sees that it is missing.

### Follow-up

The client wants to save money and use only two zones in the future. How many containers do you need now for the same evening?

### Follow-up answer

With two zones, one of them must be able to carry everything. The evening needs eight containers at about eighty percent, so I need eight in each zone, sixteen together. With three zones, it was twelve. So two zones are more expensive for the same safety. People often expect the opposite, but fewer zones mean more spare room.

## Q2 · An online pharmacy wants a plan for the loss of a whole region. It may be down for one hour and lose one minute of orders. An adviser has offered "active-active in two regions, because that is the best". What do you recommend?

seconds: 150

### Points

- One hour and one minute don't ask for active-active
- Two places that write bring conflicts about stock and orders
- Chooses a live copy of the data and a small running application
- A person decides about the switch, a script does it
- Practises it twice a year and measures the time

### Good answer

I'd recommend one level less. The numbers decide: one hour down, one minute lost.

One minute means that the data must be copied all the time. For example, an Aurora database can follow in a second region, usually about a second behind. So far, I agree with the adviser.

One hour means that we have time to switch. So the second region doesn't have to serve customers every day. I let a very small copy of the application run there. This proves daily that image, rights and network work. In the bad hour, a person decides, a script makes the database the main one, the application grows, and Route 53 moves the users.

Active-active would be faster. But then both regions sell the last pack of a medicine. We need rules for conflicts in every part of the code, for ever. For a goal of one hour, this is too much.

The danger of my plan is that nobody practises it. So twice a year, we do it with a clock.

### Many people say

"Active-active, then we never have to switch." It is a nice thought, and for reading it is easy. The cost isn't the second region. It is every discussion about two people who changed the same order in two places in the same second.

### Follow-up

The client looks at the price and says, "To be honest, a day without the shop is acceptable. And losing half a day of orders too." What do you take away?

### Follow-up answer

Then nearly everything can go. I copy the backups to a second region several times a day, together with the images. The plan of the infrastructure is code, so we can build it there when we need it. We pay mostly for storage. But the restore must be practised with the real size, or the one day is only a hope.

## Q3 · At midnight, a partner puts two hundred thousand files into our S3 bucket. Each file starts a Lambda function. Ten minutes later, the database refuses connections. And strangely, the login of another application also fails. What is going on, and what do you change?

seconds: 150

### Points

- All functions in the account share one limit
- The files use it up, so the login gets no copy
- Stops the flow first, the files stay safe in S3
- Puts SQS between S3 and Lambda, with a maximum of parallel runs
- Reserves some copies for the login function

### Good answer

The functions start by the hundred, and each opens a connection to the database. It accepts maybe two hundred and refuses the rest.

The login has another reason. All Lambda functions of an account in one region share one limit, one thousand by default. Our files eat all of it. The login isn't sick, it finds no free place.

First I set the limit of the import very low, and soon the login works again. The files are safe in S3. But Lambda drops a waiting event after six hours by default. So later I compare the list of files with the results.

Then I change the way. S3 writes an event for each file into an SQS queue. Lambda reads from it, with a maximum of, say, fifty at the same time. Two hundred thousand files with two seconds each need a bit more than two hours. I ask the business if this is fine before the morning.

And I reserve some copies only for the login.

### Many people say

"We ask AWS for a higher limit." Then the login works again, and the database gets even more connections. The limit was the last brake that we had. I raise it only when I have built better brakes of my own.

### Follow-up

The partner changes the format. Each file is now very large and needs forty-five minutes. How does your design change?

### Follow-up answer

The front stays: S3, then the queue. But a normal Lambda run ends after thirty minutes, so the worker must change. I take containers on Fargate that read the same queue, with a fixed maximum. The queue must hide a message for longer than forty-five minutes, or a second worker takes the same file. Or the worker extends this time while it runs.

## Q4 · Monday morning. The bucket with all scanned contracts is gone. The team has searched CloudWatch for an hour and found nothing. Where do you look, how do you get the contracts back, and what do you change?

seconds: 120

### Points

- CloudTrail knows who did what, CloudWatch doesn't
- Looks for the event "delete bucket", with role and time
- AWS can't bring a deleted bucket back
- Restores from a copy in a second account
- A bucket must be empty before deletion, so files went first

### Good answer

The team looks in the wrong place. CloudWatch tells me how systems feel: load, errors, logs. CloudTrail tells me who did what. It keeps the last ninety days of such changes without any setting. In the region of the bucket, I search for "delete bucket" and see the role, the time and the address.

AWS deletes only an empty bucket. So all files were removed first. It can be a script with a wrong name. But until I know more, I treat it as an attack, and security joins us.

The contracts can't come back from AWS. We need a copy. If there is one in a second account, I restore from there. If not, I ask who else has the documents.

Then I change the design. The copy goes into another account, and the people from the first one have no rights there. A lock for a fixed time makes sure that nobody can delete it early. And nearly nobody needs the right to delete a bucket at all.

### Many people say

"Versioning is on, so we can restore." Versioning helps when somebody deletes or overwrites a file. But the versions live inside the same bucket. Whoever could remove all versions and then the bucket has also removed this safety net.

### Follow-up

Another client: the bucket is still there, but twelve single files are missing. In CloudTrail, they find nothing about it. Why, and what helps now?

### Follow-up answer

Deleting a single file is a so-called data event, and CloudTrail doesn't record these by default. If neither this nor the access log of the bucket was on, we probably won't learn who it was. The files can still come back, if versioning is on: the old versions are there, below a delete mark. So for important buckets, I switch on both before the first contract arrives.

## Q5 · One zone failed for forty minutes. Our containers in the other two zones were healthy, the database switched over, the load was low. Still, no customer could pay. How can that be?

seconds: 120

### Points

- Paying needs a call out to the payment partner
- All private subnets used one NAT gateway
- It stood in the zone that failed
- One NAT gateway in each zone, or a regional one
- Tests the loss of a zone with a real order

### Good answer

I ask: what does paying need that the other pages don't? It must call a partner on the internet.

Our containers are in private subnets. Their only way out is the NAT gateway. I think we have just one, and it stood in the failed zone. So the containers in the two healthy zones were fine, but their way out went through a dead house. Everything inside worked. Everything outside didn't.

It is a typical mistake, because the drawing shows three zones and looks perfect. The routes aren't in the drawing.

The repair: one NAT gateway in each zone, and each subnet uses its own. AWS also has a regional type now that covers several zones by itself. I'd compare both for this region.

Then I look for more such single things: a small server for a licence, a fixed address, one endpoint in one zone.

And we test it. We switch off one zone on a quiet morning and buy something. A green health page doesn't prove that a customer can pay.

### Many people say

"The payment partner had a problem in the same zone." It is possible, and I'd ask them. But I look at my own side first. The partner has other customers who paid that evening. That is one phone call, and it answers the question.

### Follow-up

The client has eight test environments with the same network. The finance team asks why each of them should have three NAT gateways. What do you say?

### Follow-up answer

They shouldn't. For a test system, one NAT gateway is enough. It has no off switch, but a script can delete it in the evening and build it again in the morning. If a zone fails, the testers wait. Only one test environment must look like production, or our zone test tells us nothing. Safety is a thing that I buy where a customer would feel the loss.

## Tips

- For each failure, say the first look, the first action and the lasting repair.
- After "we have three zones", calculate what the two others must carry.
- Ask what the broken function needs that the working ones don't.
