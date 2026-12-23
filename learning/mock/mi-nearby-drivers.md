---
title: Find me a driver, now
topic: System design
level: Architect
minutes: 25
interviewer: Arjun
role: Architect
read: sd-case-proximity, sd-coordination
summary: Moving points on a map, a crowded city and an empty village, and one driver who must get only one trip.
---

## Intro

Welcome, I am Arjun, an architect. We design one feature today: a customer presses a button, and a driver who is near gets the trip. There is a map in it, but the hardest parts are not on the map. Please say your decision first, and then tell me what it costs.

## Q1 · Thirty thousand drivers are online, and each phone sends its position every four seconds. A developer wants to update each position in our main SQL database, in the driver table. What do you say?

seconds: 120

### Points

- Works out about 7,500 writes per second
- Only the newest position matters for the search
- Losing a position is harmless, the next one comes in seconds
- Keeps live positions in memory, with a short life
- Sends the trip history another way, in batches
- Protects the main database, where orders and money are

### Good answer

I say no, and I start with the number. Thirty thousand drivers, divided by four seconds, is seven thousand five hundred writes per second. All of them compete with orders and payments in the same database.

Then I ask how valuable one position is. After four seconds it is worthless, because the next one is there. If we lose one, nobody notices. A database works hard so that nothing is ever lost. We would pay for a promise that we don't need.

So I keep the live positions in memory, for example in Redis with its geo commands. Each driver has one entry, and I remove it when no signal came for thirty seconds. So a driver whose phone is off disappears from the search.

But there is a second need. For the price of a trip and for a complaint, we want the route. So the same positions also go into a stream, and a worker writes them in large batches to cheap storage. One signal, two uses, two different promises.

### Many people say

"SQL can handle it if we add an index on the position." An index makes the search faster but each write more expensive, because the index changes with every movement. And it does not solve the main point: this traffic can hurt orders and payments.

### Follow-up

Redis restarts, and all live positions are gone. How bad is this?

### Follow-up answer

Less bad than it sounds. The phones send again within four seconds, so after five to ten seconds the map is full again. In this time the app says "searching for drivers" and does not say "no driver available". Trips that are running must not depend on Redis at all. They are in the main database.

## Q2 · Our app chose a driver who was only two hundred metres away. The drive took eleven minutes. The position was right, and the distance was right. What did we get wrong?

seconds: 120

### Points

- Straight-line distance is not travel time
- River, railway or one-way street can lie between them
- Uses map cells only to get a short list of candidates
- Looks in the neighbour cells too, not only the customer's cell
- Asks for road time only for the best ten or so
- The direction in which the car moves also counts

### Good answer

We measured the wrong thing. Two hundred metres in a straight line can mean the other side of a river, a railway or a one-way street. For the customer, only the minutes count, not the metres.

But I can't calculate the road time for all thirty thousand drivers. That is slow and expensive. So I do two steps.

Step one is rough and quick. The map is cut into cells. I take the cell of the customer and the cells around it, because the best driver can stand just over the border. From maybe eighty drivers, I keep the nearest fifteen.

Step two is exact. For these fifteen I ask the routing service for the travel time, with the direction of the car. A car that drives away from the customer on a motorway may need the longest way.

So the straight line is a good filter and a bad judge.

### Many people say

"The GPS of the phone was not exact." It can happen, but the question says the position was right. This answer repairs the wrong thing. A better position does not build a bridge over the river.

### Follow-up

The routing service is down for ten minutes. Do we stop taking orders?

### Follow-up answer

No. I go back to the straight line, multiplied by a factor that we know from old trips in this area, for example one point six. The arrival time in the app then says "about". Some matches will be worse, but people still get a car. I also keep the last results per pair of areas for some minutes.

## Q3 · In the city centre, one cell of our map holds four hundred drivers. In a village, the search finds nobody. One developer wants smaller cells, another wants bigger cells. Who is right?

seconds: 120

### Points

- Neither: one size can't fit both places
- Searches until there are enough drivers, not a fixed radius
- Starts with small cells and goes wider step by step
- Stops at a travel time that a customer accepts
- Tells the village customer the truth early
- Notices that a wide search in the village is cheap

### Good answer

Both are right for one place and wrong for the other. The mistake is that we fixed the area. I would fix the number of drivers.

So I ask: "Give me fifteen free drivers." I start with small cells. In the centre, the first look is enough, and I never touch all four hundred. In the village, I find nobody, so I go to the next ring, and then to bigger cells.

People fear that the wide search is slow. But where drivers are few, a large area still holds little data. It is the full cells that cost, not the big ones.

And I need an end. I stop at a travel time, for example twenty-five minutes, and not at a number of kilometres. Then I tell the customer honestly: "Nobody near you now, the next car would need forty minutes. Do you want to book for later?" A clear no after two seconds is better than a wheel that turns for three minutes.

### Many people say

"Make the radius a setting for each city." It works for ten cities. But every city has a full centre and empty edges, and it changes between noon and night. Soon somebody must look after hundreds of settings that are always a little wrong.

### Follow-up

A football match ends. Twenty thousand people ask within ten minutes, all in one cell. What breaks first?

### Follow-up answer

The single cell. All searches and updates go to the same key, so to the same Redis node. I split this key into several parts and read them together. But the business problem is bigger: there are not enough cars. So I show the waiting time, guide people to pickup points some streets away, and offer a booking for later.

## Q4 · Geeta and Raju press order in the same second. Both searches find driver Shyam, and both send him a trip. How do you build it so that he gets only one, and what happens if he answers too late?

seconds: 150

### Points

- Finding a driver in the search does not reserve the driver
- One conditional write: from free to offered, only if still free
- The one who loses goes on to the next driver at once
- The offer ends by itself after some seconds
- Each offer has a number, and the answer must carry it
- The truth is in the database, not in the map store

### Good answer

The search only says "he was free a moment ago". It does not reserve him. So I separate finding from taking.

Taking is one conditional write in the database: set Shyam to "offered to Geeta, offer number 51", but only if he is free. The database lets one of the two win. Raju's request sees that nothing was changed and takes the next driver on its list, without a new search.

The offer has an end, for example fifteen seconds. After this time it is not valid any more, and Geeta's trip goes to another driver.

Now the part that many forget. Shyam's phone was in a tunnel. After sixteen seconds he presses "accept". Meanwhile he may already have offer number 52, for another customer. If his answer only says "accept", we give him the wrong trip. So the answer carries the offer number. Number 51 is over, and the server says kindly: "This trip is gone." The phone never decides, it only asks.

### Many people say

"I put a lock on the driver in Redis until they decide." A lock with a time limit can end while the phone still shows the offer. Then the late "accept" goes through. The time limit is needed, but without an offer number nobody can see that the answer is an old one.

### Follow-up

Shyam says that he never saw the offer, but his rating went down because he "refused". What do you change?

### Follow-up answer

I must separate "refused" from "not reached". The phone confirms when the offer is really on the screen. Without this sign, the offer counts as not delivered and does no harm to him. We also see then which phones or areas lose many offers. That is a technical fault, not a lazy driver.

## Q5 · Today every order goes to the nearest free driver at once. The team wants to wait five seconds, collect orders, and then match them together. The product manager says: "Waiting makes us slower." Who is right?

seconds: 150

### Points

- Taking the best driver for one can be bad for the next
- Gives a small example with real minutes
- Waiting pays when many orders and drivers are near
- At night or in a village it only costs time
- Measures from pressing the button until pickup, not until match
- Chooses the waiting time by the load

### Good answer

In a busy city the team is right, though it sounds strange.

A small example. Driver one needs two minutes to Geeta and three minutes to Raju. Driver two needs four minutes to Geeta and twelve to Raju. Geeta presses first. If I give her the nearest driver at once, she waits two minutes and Raju waits twelve. Together fourteen.

If I wait some seconds and look at both, I give driver two to Geeta and driver one to Raju. That is four plus three, together seven minutes.

But the product manager is right in a village at night. With one order and one driver, waiting brings no better choice.

So the waiting time follows the load: zero when it is quiet, a few seconds when it is full. And we must measure the right thing. Not "how quickly did we find a driver", but the time from pressing the button until the car is there, and how many people cancel.

### Many people say

"The nearest driver is always the best, so waiting makes no sense." It is true for each single customer. But one driver taken now is missing for the next person ten seconds later. Many best single choices don't make the best total.

### Follow-up

At the airport, drivers wait two hours in a line. Your clever matching gives the trip to a driver who has just arrived. What now?

### Follow-up answer

There, fairness is more important than one saved minute. I mark the airport as a special area where the first in the line gets the first trip. All cars stand at the same place, so the travel time is nearly equal anyway. If it feels unfair, drivers stop coming, and then every customer waits longer.

## Tips

- Separate three things aloud: finding a driver, choosing one, and reserving that driver.
- Give a tiny example with minutes when you defend a strange idea. It convinces faster than a formula.
- Always say what the customer sees when there is no good answer.
