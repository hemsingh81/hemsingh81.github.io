---
title: Where is my parcel?
topic: Domain
level: Senior
minutes: 25
interviewer: Pankaj
role: Business operations
read: arch-event-driven, atl-c10
summary: Scans in the wrong order, honest arrival times, parcels that go silent, drivers without a server, and partners with other words.
---

## Intro

Hello, I am Pankaj from operations. I know the vans, the drivers and the angry calls. You know the systems. So please explain your ideas in a way that I can use on Monday morning.

## Q1 · The tracking page says "delivered". One hour later, the same page says "in the sorting centre". The customer is confused and calls us. What probably happened, and what do you change?

seconds: 120

### Points

- An old scan arrived late and replaced the newer one
- Each scan needs two times: made and received
- Saves all scans, and calculates the status from them
- Scanner clocks can be wrong, so checks the logical order too
- "Delivered" changes only by a special event, like a return
- Tells the customer nothing that looks impossible

### Good answer

Probably the scan in the sorting centre was made in the morning, but the scanner had no network. It sent the scan in the afternoon, and our system took it as the newest one.

So each scan needs two times: when it was made and when we received it. And the system must not keep only one status. It saves all scans, and the status is calculated from the full list. Then a late scan simply finds its right place in the history, and the page still says "delivered".

But the clocks in the scanners can be wrong. If one scanner is two hours ahead, its scan looks newer than the delivery. So I also use the logical order: first the sorting centre, then the van, then the door. After "delivered", a normal scan can't move the parcel back.

For a real way back, like a refused parcel, I want a separate event, "return started".

And if a scan looks impossible, it goes on a list for your team. This way you also find broken scanners.

### Many people say

"I sort by the time of the scan and take the last one." This is much better than sorting by arrival. But it trusts every scanner clock. With hundreds of old devices, some are always wrong.

### Follow-up

You find a scanner with a clock that is one day behind. It made four hundred scans. What do you do with them?

### Follow-up answer

I don't change the original scans. I add a corrected time next to them, calculated from the difference between scanner time and our time when it sends directly. Then the status is calculated again for these four hundred parcels. For the future, the scanner compares its clock with the server at each connection and sends the difference with every scan.

## Q2 · Our arrival time is, on average, exactly right. We measured it. But every day, customers complain that the driver came late. How can both be true?

seconds: 120

### Points

- Right on average means about half come later
- Early and late cancel each other in the average
- Counts how many deliveries came inside the promised window
- Promises a time window, not one minute
- Chooses the window so that most deliveries fit in
- Makes the window smaller when the van comes nearer

### Good answer

Because the average hides the direction. If one driver is 40 minutes early and the next is 40 minutes late, the average error is zero. Usually, "right on average" means that about half of the deliveries come later than we said.

So I would change the promise. I don't say "at 14:10". I look at past deliveries on similar routes and give a window, for example 13:45 to 15:00, so that nine of ten deliveries fall into it.

Marketing may not like a wide window, but we make it smaller during the day. When the van is five stops away, it is twenty minutes, and the customer gets a message.

I don't change the time on the screen every minute, because this makes people nervous. Only when we leave the promised window, we send a new one, early and with one honest sentence.

And I change the measurement. Not the average error, but: how many deliveries were inside the first window that we promised? That is what the customer feels.

### Many people say

"The calculation must become better, with more traffic data." Better data makes the errors smaller, and that is good. But as long as we promise one exact minute, about half of the customers still see a late driver.

### Follow-up

Now nine of ten are inside the window, but one area always has six of ten. What do you do for this area?

### Follow-up answer

I look for the reason there: a bridge, a market day, large houses without a lift. If we can't remove it, this area gets its own wider window. One rule for the whole city hides it. I would also ask two drivers from there. They usually know the reason in one minute, and it is in no data.

## Q3 · A parcel with medicine was last scanned two days ago. Then nothing. No system gave an alarm. A pharmacy found it out by phone. Why was everything so quiet, and how do you build this better?

seconds: 120

### Points

- The system reacts to scans, and no scan came
- After each scan, writes down what should come next and when
- A timer raises an alarm if it does not come
- Shorter times for medicine than for normal parcels
- Groups silent parcels by last place or van
- The alarm goes to a person who can search

### Good answer

It was quiet because our system only wakes up when something happens. A scan comes, and the system reacts. Here nothing happened. And "nothing" sends no message.

So we must expect things. When a parcel is loaded in Pune at eight in the evening, the next scan should be in Mumbai before three in the morning. The system writes this down: "expected next scan, latest at three". A small job looks every few minutes for expected scans that are late. For medicine the time is short, for a book it can be a day.

Then the alarm must be useful. If one van breaks down, 180 parcels go silent together. I don't want 180 alarms. The system groups them by the last common place, and you get one: "180 parcels, all last seen on van 12."

The alarm goes to a team that can call the driver or walk through the hall.

There will be false alarms at first, so I start with medicine only and learn the real times.

### Many people say

"The customer sees the tracking page and can call us if something is wrong." That is what happened here. The customer did our work, two days late. With medicine, that can be too late.

### Follow-up

The search finds nothing. When do you say "it is lost", and what happens then?

### Follow-up answer

For medicine I don't wait for the end of the search. After a few hours we tell the pharmacy and send a new one. The search goes on in parallel. For normal parcels, we set a number of days with the business. If the old parcel appears later, the system must know both numbers belong together, so that we bring it back and don't deliver twice.

## Q4 · One o'clock, and our server can't be reached by any of our two hundred drivers. The vans are still full. What must the phone be able to do alone, and what do you give up for these hours?

seconds: 150

### Points

- The phone has the full route and addresses since the morning
- Deliveries are saved on the phone and sent later
- Changes by customers don't reach the driver, accepts this
- Secret delivery codes must not sit on the phone
- Valuable parcels follow a stricter rule
- When the server returns, phones don't all send at once

### Good answer

The vans must keep driving. So in the morning, the phone loads everything for the day: route, addresses, phone numbers, notes like "ring at the back". It works from this copy the whole day, not only when the server is down.

Each delivery is saved on the phone first, with time, photo and signature. When the server is back, the phone sends it.

What do we give up? New addresses and cancelled orders don't arrive. For some hours, we will bring a few parcels to the wrong door. I accept that.

The difficult one is the delivery code. For valuable parcels, the customer tells the driver a short code. Normally the server checks it. If the codes were on the phone, a thief with the phone could find them. So the driver types the code in, and we check it later. And for very valuable parcels the rule is: without the server, no delivery. They go back.

In the end, two hundred phones have hours of data. They send it with a random delay, photos last.

### Many people say

"We need a second server, so that this never happens." A second one is a good idea. But a driver in a cellar or in the hills has the same problem every day, with a perfect server. The phone must be able to work alone anyway.

### Follow-up

The server is back. One delivered parcel had been cancelled by the customer at two o'clock. The driver delivered it at three. What does the system do?

### Follow-up answer

Both things really happened, so the system keeps both. The parcel is at the customer's home, that is a fact, and the server must not refuse it because the order was cancelled. The case goes to support with a ready proposal: keep it and pay, or a free pick-up. The driver did nothing wrong, and this must be visible in the report.

## Q5 · In the villages, a partner company brings our parcels to the door. Our report says that ninety-nine percent are on time. But from these villages we get many complaints. Where do you look?

seconds: 120

### Points

- The partner's word "done" may mean something else
- Follows some real parcels from start to door
- One table translates each partner status into ours
- An unknown status stays unknown, nobody guesses
- Checks who closes the case and earns from it
- Measures with proof of delivery or questions to customers

### Good answer

I look at the words first. The partner sends "done", and we translate it to "delivered". But maybe "done" means: given to the small shop in the village. For the partner the work is finished. For the customer, nothing has arrived.

I would follow twenty parcels with complaints, step by step, together with somebody from the partner.

Then I repair the translation. For each partner there is one table: their status, our status, and an example that both companies have agreed. If a new status appears, we show "unknown" and ask.

There is also a human side. If the partner gets paid when a case is closed before six in the evening, cases will be closed before six. I don't call it cheating, it is what we asked for.

So I measure at the door: a photo, a code, or a short question to some customers, "Did you get it today?" This costs a bit, but then the number and the complaints tell the same story.

### Many people say

"The number is ninety-nine percent, so it is probably a few loud customers." It can be. But when a number and many people say different things, it is quicker to check twenty parcels than to discuss it.

### Follow-up

The partner says: our system is old, we can't send you more details. What do you do?

### Follow-up answer

I look for something small that they can do. Perhaps the driver can send us a photo with a simple web page on their own phone, without a change in the old system. Or we ask the customer directly by a message. And in the next contract, I write down which three events we need, and that payment depends on proof at the door.

## Tips

- Say what really happened to the parcel, then what the system believes. They are often different.
- Think about silence. A missing event is the most dangerous one.
- Ask the drivers. In an interview, this one sentence shows real experience.
