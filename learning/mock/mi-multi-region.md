---
title: Two regions, one truth
topic: System design
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: sd-multi-region, sd-consistency, az-bcdr
summary: When two regions help, when they make it slower, and who decides when both of them are right.
---

## Intro

Good morning, I am Meera, the CTO. We book hotel rooms, and everything runs in Frankfurt today. Somebody in the company wants a second region. I have heard many nice drawings with two circles and arrows between them. I want to know what happens on the arrows.

## Q1 · Our sales head says: "We need the system in Singapore too, both sides active." You sit together for ten minutes. What do you want to know before you draw anything?

seconds: 120

### Points

- Which problem: slow pages, fear of an outage, or a law
- Each of the three leads to a different design
- Which data must really be changed in both regions
- What an hour without the system costs the business
- The price: more running cost, and every change gets harder
- Begins with the smallest step that solves the real problem

### Good answer

I ask the sales head what hurts today. Normally it is one of three problems.

If the pages are slow in Asia, we may only need pictures and search results near the user. The booking itself can stay in Frankfurt.

If the fear is an outage, a second region that waits is often enough. Then I ask what one hour without booking costs, because this pays for the second region.

If a law says that data must stay in a country, we need separated data, nearly the opposite of copying.

Only when people in both regions must change the same data, quickly and at any time, do we talk about both sides active. And then I name the price. We pay for two systems, and that is the smaller part. Every new feature must answer the question: what if both sides do this at the same second?

I would end with one step: a read copy in Singapore, in some weeks, and then we measure.

### Many people say

"Active-active is the best, because then we are fast and safe." It joins two different wishes in one word. It is fast only if data can be written on the near side, and then conflicts come. The candidate chose the hardest design before knowing the need.

### Follow-up

The sales head says: "It is only about speed. Customers in Singapore leave because the search is slow." What is your smallest step?

### Follow-up answer

Search only reads, and results that are one minute old are fine. So I put a copy of the search data and the pictures in Singapore. The search never crosses the world. When somebody really books, the request goes to Frankfurt, and one long trip of perhaps two hundred milliseconds is acceptable there. There are no conflicts, because only one side writes.

## Q2 · To help users in Singapore, the team put web servers there. The database stayed in Frankfurt. Now the pages are slower than before. How can that be?

seconds: 120

### Points

- One page makes many calls to the database
- Before, these calls were short, and one long trip went to the user
- Now each call crosses the world, one after another
- Shows it with numbers
- Keeps the code near its data, or brings a read copy
- Distance has a lower limit that no money removes

### Good answer

They moved the wrong part.

Say one trip between Singapore and Frankfurt and back takes 160 milliseconds, and a page makes eight database calls, one after another. Before, the request crossed the world once, and the eight calls stayed inside Frankfurt. Together about 170 milliseconds.

Now the user reaches the server quickly, but each of the eight calls crosses the world. That is nearly 1.3 seconds.

So code that talks a lot with the database must live near the database. Either I send the servers back and only keep pictures and scripts near the user. Or I put a read copy of the database in Singapore, and then all eight calls are short again, if they only read.

The team didn't see it in the tests, because in the test everything was in one region. I would add an artificial delay there.

And no bigger machine helps. Even in a perfectly straight cable, light needs about one hundred milliseconds for this way and back.

### Many people say

"The servers in Singapore are probably too small." A bigger server waits just as long for an answer from Frankfurt. During these 1.3 seconds, it does almost nothing. The time is on the way, not in the machine, and a look at the number of calls per page would show it.

### Follow-up

The servers must stay in Singapore, and we can't have a read copy this year. What can you still do?

### Follow-up answer

I make fewer trips. The eight calls become one call to a small service in Frankfurt. It stands next to the database, does the eight queries there, and sends one answer. That is one trip, not eight. Calls that don't need each other can also run at the same time.

## Q3 · Both regions now sell rooms. For five minutes, the line between them is broken. In both, somebody books the last room of the same hotel for the same night. Which designs are possible, and who must choose?

seconds: 150

### Points

- During the break, one side refuses or both risk a double booking
- One home region for each hotel, only this side sells
- Or gives each side some rooms of its own
- Or sells twice, and has a plan with a partner hotel
- Newest time wins would silently delete one guest's booking
- The business chooses, not the developers

### Good answer

When the line is broken, no technology lets both sides know the truth. So we can only choose which problem we like more.

Design one: each hotel has a home region. Rooms in Bangkok are sold only in Singapore. If the line is broken, guests on the other side must try later. No double booking, but some lost sales.

Design two: we divide. Of ten rooms, each side gets some and can sell them alone. That works well until the last rooms. Then one side is sold out while the other has two left.

Design three: both sell, and we repair later. Somebody calls the second guest and offers a better hotel.

What I would never do is "the newest one wins" without telling anybody. Then the system looks clean, and a family stands at the reception at midnight without a room.

The business must choose. I would propose design one, because it is easy to explain and to test.

### Many people say

"The database replicates and solves conflicts automatically." It does solve them, for the database: one row stays, the other goes. But the lost row was a paid booking. The database can't know that a phone call and another hotel would be the right answer.

### Follow-up

You chose a home region. Now Singapore is really down, for hours. Are the hotels in Bangkok closed for us?

### Follow-up answer

Until we move them. Frankfurt has a copy, perhaps some seconds old. A person decides, and we then write down one fact in a safe place: the home of these hotels is now Frankfurt, change number eight. When Singapore wakes up, it must read this before it sells anything. Without that rule, we have two homes, and that is the double booking again.

## Q4 · In spring we practised the move from Frankfurt to Singapore. It took ten minutes, everybody was happy. In autumn Frankfurt really failed, and it took three hours. What did our practice not show?

seconds: 150

### Points

- During the practice, Frankfurt was still alive and helped
- Hidden needs: secrets, login, build pipeline or names in Frankfurt
- The second side was too small for the full traffic
- Nobody wanted to decide to lose the last seconds of data
- Things changed between spring and autumn
- Better: blocks Frankfurt completely, and runs in Singapore for days

### Good answer

In spring, Frankfurt was healthy. It said goodbye politely. All data was copied before we moved, and everything that Singapore still needed from Frankfurt answered. In a real failure, nobody says goodbye.

So I would look for four things. First, hidden needs: a secret store, the login service, the container images, the pipeline that we use to change settings. If one lives only in Frankfurt, we can't start anything in Singapore.

Second, size. In autumn, all users came at once to machines that were half as big.

Third, people. The last forty seconds of bookings were not copied yet. Somebody had to say "we accept this loss and move". I guess that one hour of the three was this discussion.

Fourth, time. Between spring and autumn we had perhaps fifty releases.

So the next practice must hurt a little. We block all network traffic to Frankfurt and then move. We stay in Singapore for a week with real customers. And one named person may decide alone, with a written limit for the loss.

### Many people say

"The team was nervous, we need better documents." Documents help, but they describe the spring. The practice tested only the friendly case: a planned move between two healthy regions. The real one is a move away from something that doesn't answer any more. These are two different procedures.

### Follow-up

The next day Frankfurt is back. It holds forty seconds of bookings that Singapore never got. What do you do with them?

### Follow-up answer

First, Frankfurt must not sell or send anything. It comes back as a reader. Then I take out these bookings, perhaps sixty, and compare them with Singapore. Rooms that are still free are booked now. For the others, support calls the guests today. I never copy one side over the other blindly.

## Q5 · A new customer demands: "Personal data of Europeans stays in Europe." The team shows me the database in Frankfurt and says: "Done." Do you believe them?

seconds: 120

### Points

- The database is only one place, copies travel
- Logs, search index, reports, emails and support tools
- The second region for emergencies must be in Europe too
- People outside who can look at the data may count as well
- The data home belongs to the account, not to where the person travels
- Asks the legal team what the contract really means

### Good answer

Not yet. A database is where data lives, but data also travels.

I follow one booking of Emma from Berlin. Her name is in the database, fine. But an error writes her email into a log, and the logs go to a central place in Singapore. The search index is copied to both regions. The nightly report collects all guests worldwide. The company that sends our emails has its servers somewhere. And our emergency copy is in Singapore, so on the day of a failure we break the promise with one click.

Then people. If a support colleague outside Europe opens her booking, does this count? I ask Rekha from the legal side.

For the design, each account gets a home, for example Europe. All services ask for it before they store something. A central list knows only: this account number lives in Europe. There is no name in it.

And we test it: a job looks for European test names in the other region.

### Many people say

"Yes, the cloud provider guarantees the region." The provider keeps a resource where we put it. But our own code sends the log, builds the report and calls the email company. The promise to the customer is about the data, not about one database.

### Follow-up

Emma flies to Singapore and opens our app there. Which side should answer her?

### Follow-up answer

Her account lives in Europe, so her data is read from Frankfurt, also when she is in Asia. The nearest server can receive her request, look up the home of the account, and send her on. The pages are a little slower on this trip. Deciding by location would copy her data on each holiday.

## Tips

- Separate three reasons for a second region: speed, safety and law. They need different designs.
- Put a number on distance, and count the trips. It explains more than any drawing.
- In a conflict, say who loses what, and how they hear about it.
