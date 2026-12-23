---
title: The queue that only gets longer
topic: Performance
level: Senior
minutes: 25
interviewer: Suresh
role: SRE
read: sd-resilience, messaging-operations, arch-resilience
summary: What a growing backlog tells you, which work to drop, and how retries turn a small problem into a big one.
---

## Intro

Hi, I am Suresh, and I look after our systems at night. Most of my bad nights began with a queue that got longer and longer. I will give you some situations, and I want to hear how you think under pressure.

## Q1 · The queue that sends report cards to parents is normally empty. Now it holds forty thousand messages. A colleague wants to wake up the whole team. What do you look at first?

seconds: 90

### Points

- The number alone does not say if it is bad
- Compares how many messages come in and go out
- Looks at the age of the oldest message
- Asks what was promised to the users
- Calculates how long until the queue is empty
- Knows that spare speed decides the time, not total speed

### Good answer

I don't wake anybody yet. I need three more facts.

First, is it growing or shrinking? I compare how many messages come in and how many go out. Second, how old is the oldest message? Third, what did we promise? If report cards must arrive today, one hour of delay is fine. For a login code, one minute is already bad.

Then I calculate. Say 100 messages come in each second and we finish 120. Only the difference helps us, so we win 20 per second. Forty thousand divided by 20 is 2,000 seconds, a bit more than half an hour.

This is also good news. If I make the workers a little faster, from 120 to 140, the difference doubles and the time is cut in half.

If more comes in than goes out, it will never be empty. Then I do wake somebody. And later I change the alarm: not on the number of messages, but on the age and on the time until empty.

### Many people say

"Forty thousand is too much, I add more workers." Maybe this helps, but the person does not know if the queue is already shrinking. And if a slow database is the reason, more workers make it even slower.

### Follow-up

You add ten more workers, and the queue empties even more slowly. What do you think now?

### Follow-up answer

The workers are not the limit. They all wait for the same thing, maybe the mail provider or one database table. More of them only fight harder for it. I go back to the old number, measure where one message spends its time, and look for the shared part. Then I repair that one.

## Q2 · An image service gets a little more work than it can do, all day long. A developer makes the waiting queue one hundred times bigger, so that we lose nothing. Does it help?

seconds: 120

### Points

- No, the queue will be full again, only later
- A queue helps with short bursts, not with constant overload
- A longer queue means a longer wait for everybody
- Users leave, and we work for people who are gone
- Sets the size from the longest useful wait
- Slows down the sender or adds real capacity

### Good answer

No. It only makes everybody wait longer.

A queue is good for a short burst. For one minute too much comes in, and then it is quiet and we catch up. But here it is too much all day. There is no quiet time, so every queue gets full, small or big.

And the big one hurts more. Suppose we do 200 images per second. With 1,000 waiting, a new image waits five seconds. With 100,000 waiting, it waits more than eight minutes. The user pressed reload long ago. So we use our full power for people who are gone.

I choose the size the other way round. How long is waiting still useful? If it is ten seconds, the queue may hold 2,000 images. When it is full, we say quickly: "We are busy, please try again in a minute." This tells the sender to slow down. That is back pressure.

The real repair is more capacity or less work. For a night job without a waiting user, I would accept a long queue.

### Many people say

"A bigger queue is safer, because no request is lost." It feels safe, but the request is lost anyway when the user has gone. A clear and quick "not now" is more honest than an answer after eight minutes.

### Follow-up

The sender ignores your "please slow down" and sends even more. What do you do?

### Follow-up answer

I protect my service at the front door. Each sender gets a fixed share, and everything above it is refused early, before it costs real work. So one loud sender can't take the places of the others. Then I talk to the team behind it, because usually their code just repeats the call without any pause.

## Q3 · Our hotel search is overloaded. It works through the waiting searches in a fair order, oldest first. Every search gets an answer, but nearly all users have already left. What would you change?

seconds: 120

### Points

- Each request carries a time after which it is useless
- Throws away expired searches before doing the work
- In overload, takes the newest search first
- The newest user is most probably still waiting
- Says openly that some old searches get no answer
- Does not do this for bookings or payments

### Good answer

I would change two things: throw away old work, and turn the order around during overload.

First, each search gets an end time. If users leave after four seconds, a search that is five seconds old is useless. The server checks this before it starts and drops it. This alone saves a lot of power.

Second, the order. Oldest first feels fair, but in overload everybody waits nearly four seconds, and then everybody is too late. If I take the newest first, that user is still there and gets an answer in half a second. The very old ones get nothing.

So with "oldest first" we make all users unhappy, and with "newest first" we make many users happy and some unhappy. In normal times the queue is nearly empty, and the order does not matter.

The price is that a few people get an error at once. And I only do it for searches. A booking is a promise, and there the order and every single message count.

### Many people say

"First come, first served is fair, so I keep it and add servers." More servers may be needed, but they take time. Until then, this fair order gives everybody an answer too late, and that helps nobody.

### Follow-up

Search calls a price service, and the price service calls a partner. How do you use the end time there?

### Follow-up answer

I pass the remaining time along with each call. If the user waits four seconds and three are used, the price service gets only one second. If the partner normally needs two, we don't even call it. We show the hotels without the live price. In this way no service works on something that is already too late.

## Q4 · The stock service of a supermarket suddenly gets nine times its normal traffic. There are no extra customers. Each team tells you: we only try three times. How do you explain this?

seconds: 120

### Points

- Tries of several layers multiply, three times three is nine
- The stock service was slow or failing first
- Only one layer should retry, close to the user or the fault
- Retries wait longer each time, with a random part
- Limits retries to a small share of the normal traffic
- A retry helps with one failure, not when everything fails

### Good answer

Everybody tells the truth, and together it is still a disaster. The tries multiply.

The app calls the shop service up to three times. For each of these calls, the shop service calls the stock service up to three times. Three times three is nine. With a third layer it would be twenty-seven. Normally nobody sees this. But when the stock service gets slow, all calls fail and all layers start to repeat. The weak service gets nine times the load, just when it needs rest.

First I stop it: we switch off the retries in all layers by a setting, so the service can recover.

After that, we agree on a rule. Only one layer retries. It waits longer each time, with a small random part.

And I add something that many teams miss: a retry budget. Repeated calls may be at most, say, ten percent of the normal calls. If one call fails, a retry is fine. If all calls fail, retrying is useless, and the budget stops it. The price is a few more visible errors.

### Many people say

"Somebody attacks us," or "we need more stock servers." Both are possible, so checking is fine. But without comparing the number of customers with the number of calls, the person repairs the wrong thing, and it comes back.

### Follow-up

How would you have seen this earlier on a dashboard?

### Follow-up answer

I count first tries and repeats as two separate lines. Normally the repeats are close to zero. When they rise, a service is in trouble, often some minutes before the users complain. I also compare calls per customer order between the layers. If one order suddenly makes nine stock calls, something repeats.

## Q5 · Our news portal has twice the load it can carry. A teammate says: we refuse every second request by chance, that is fair to everybody. Do you agree?

seconds: 120

### Points

- No, because one page needs several requests
- Shows with numbers that nearly no page is complete
- Decides per user or visit, not per request
- Protects important work and drops extras first
- Refuses early and cheaply, with a hint when to return
- The business chooses the order before the bad day

### Good answer

No. It sounds fair, but nearly nobody would get a working page.

Suppose one page needs five requests: the article, the menu, the pictures and so on. If each one has a chance of fifty percent, all five work in only about three of one hundred cases. So we carry half the load, and ninety-seven percent of the visitors see something broken.

I would do it in two steps. First, drop what nobody needs now: recommendations, comments, counters. Maybe that already saves a third.

If it is not enough, I decide per visitor. Half of the visitors get a complete, working site. The others get a simple page: "We are full, please come back in two minutes." We keep this choice for the whole visit, for example with a cookie.

The refusal must be cheap, so it happens at the front, before login and database. And the list of what is important is written with the business on a quiet day. Reading the news comes first, comments come last.

### Many people say

"Yes, chance is fair, because no group is treated worse." For single requests that is right. But people don't use single requests. They need a whole page or a whole purchase, and then chance breaks nearly everything.

### Follow-up

Now the load is ten times too high, and even saying "no" makes the servers busy. What now?

### Follow-up answer

Then the "no" must happen further outside. The CDN, that means servers close to the users, gives everybody a ready static page with the most important news. Only a small share of the visitors reaches our servers. For a news site this is even a good result, because most people only want to read the first page.

## Tips

- Give every answer about a queue in time, not in messages: how old, and how long until empty.
- Say clearly which work you would drop. Good candidates can choose, weak ones want to save everything.
- When traffic grows without new users, think of retries first.
