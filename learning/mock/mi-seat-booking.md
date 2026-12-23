---
title: Row F, seat twelve
topic: System design
level: Senior
minutes: 25
interviewer: Kavita
role: Architect
read: sd-case-flash-sale, sd-coordination, db-concurrency
summary: Cinema seats that are held, forgotten, paid too late and wanted by everybody at the same time.
---

## Intro

Hi, I am Kavita, an architect. Everybody has booked a cinema seat, so I don't need to explain the product. That is why I like this question: the difficult parts are hidden behind something simple. We go step by step, and I will bring you some bad news on the way.

## Q1 · On our cinema site, a seat is held for you as soon as you tap it on the map. On Friday evening, half of the hall looks taken, but only a few tickets are sold. What would you change?

seconds: 90

### Points

- A tap costs nothing, so many holds are only curiosity
- Holds the seat later, when the person goes on to pay
- Makes the hold short and shows the time that is left
- Limits how many seats one person can hold
- Measures how many holds become tickets

### Good answer

The hold comes too early. A tap is only curiosity. People tap a seat, look at the price, and go to eat. Each of them blocks a seat for some minutes, and real buyers see a full hall and leave.

I would first measure one number: how many holds become tickets? If only one of ten does, the hold is at the wrong step.

Then I move it. Tapping only marks the seat on my own screen. When I press "continue to payment", the server holds it. This is a clear sign that I want to buy.

The hold is short, for example seven minutes, and I see the clock. One person can hold at most eight seats, or a single script could block the full hall for free.

There is a price. Now two people can choose the same seat, and one hears "sorry, just taken" at the button. I accept this, but it must come before the card details, not after. And the message should offer the next best seats directly.

### Many people say

"Make the hold shorter, two minutes." Then slow buyers lose their seat while they look for their card, and the curious people still block seats. The length is not the main fault. We reserve at a moment when nobody has decided anything.

### Follow-up

The cinema owner wants to show on the map which seats are held and which are sold. Good idea?

### Follow-up answer

Yes, I like it. A held seat may come back in some minutes, a sold one does not. If the hall looks full, people can see that waiting makes sense. I would not show a clock for the seats of others, because then everybody presses refresh at the same second. Only a third colour is enough.

## Q2 · Holds are removed by a cleaning job that runs every minute. On Saturday the job stopped, and the hall stayed blocked for two hours. How would you build holds that don't need this job at all?

seconds: 150

### Points

- Saves the end time with the hold
- A seat is free when nothing is sold and the end time is over
- Checks this rule at the moment when somebody takes the seat
- Does check and change in one single statement
- Uses one clock, the database clock
- The job may stay, but only to tidy up

### Good answer

The mistake is that a seat becomes free only when somebody does something. I want it to become free because time passes.

So with each hold I save an end time. And I define "free" like this: the seat is not sold, and there is no hold, or the end time of the hold is over. An old hold has no meaning any more.

When Lata takes the seat, one single statement does the check and the change together: set the hold to Lata until ten past eight, where the seat is not sold and the old hold is over. If one row was changed, she has it. If zero rows were changed, somebody else has it.

One detail: I compare with the clock of the database, because web servers can differ.

The cleaning job may stay, to keep the table small. But now, if it stops, no customer feels it. I like designs where a forgotten job is only untidy, not harmful.

### Many people say

"Add an alarm for the job, and run a second one." This is good care for a weak design. The hall is still blocked until somebody reacts. With an end time inside the data, there is nothing to repair on a Saturday evening.

### Follow-up

Why not simply keep holds in Redis? There a key disappears by itself after seven minutes.

### Follow-up answer

It works well for the hold, and it is quick. But now the hold is in Redis and the sold ticket in the database, so two places must agree. If Redis restarts, holds can be lost, and two people reach the payment for one seat. So the database needs a unique rule for show and seat in any case.

## Q3 · Lata paid for seat F twelve. The message from the payment company reached us after nine minutes, and her hold was already over. The seat now belongs to Sonu. What do you do for Lata, and how do you make this rare?

seconds: 150

### Points

- Sonu keeps his ticket, we never take it away
- Lata gets her money back automatically, or a seat of her choice
- Her screen says "we are checking", not "booked", before we know
- Makes the hold longer than the payment page can live
- Asks the payment company before we give up a hold in payment
- Better: first only reserve the money, take it when the seat is sure

### Good answer

Sonu has a valid ticket, so he keeps it. Lata did nothing wrong, so she should not have to fight. As soon as the late message arrives and we see that the seat is gone, the system starts the refund by itself. In the same message we offer her similar seats in this show for some minutes.

If her screen said "booked", we lied. It should say "we are checking your payment".

To make it rare, I compare two clocks. Our hold was seven minutes, but the payment page was open for fifteen. When she goes to pay, I extend the hold to twelve minutes, and the payment page closes after ten.

And before a hold in the state "paying" ends, we ask the payment company: what happened with this payment?

If the company allows it, there is an even better way. First we only reserve the money on her card. Then we make the seat final. Only then do we take the money.

### Many people say

"The hold was over, so she must book again." By the rule this is right, but we have her money. In her eyes, she paid and got nothing. A rule that is only good for our table creates angry calls and payments that the bank takes back.

### Follow-up

The automatic refund also fails, because the payment company is down. What now?

### Follow-up answer

The refund is not a call, it is a task in our database with a state. It stays "open" until the company confirms it, and a worker tries again with the same key, so she doesn't get it twice. After a day, a person in finance sees it on a list. Lata gets a message that the money is on the way.

## Q4 · A family wants four seats together. Our code holds the seats one after another. Sometimes two families want the same row, each gets two seats, and both fail. What do you change?

seconds: 120

### Points

- All four seats or none, in one transaction
- Always takes seats in the same order
- So two families wait for each other in a line, no deadlock
- Checks that really four rows were changed
- No payment call inside this transaction

### Good answer

For the family, two seats have no value. So this must be all or nothing.

I put the four seats in one transaction. The change has a condition: only seats that are free. Then I look at the number of changed rows. Four means success. Three means that one was gone, so I roll back, and the other three are free again at once.

Then the order. Suppose family one takes seats five, six, seven, eight, and family two takes eight, seven, six, five. Each has a part, and each waits for the other. That is a deadlock. So the code first locks all its seats, sorted by number, and only then changes them. One update for four seats alone doesn't promise an order. Now the second family simply waits a few milliseconds, sees that the seats are gone, and hears it immediately.

The transaction must be very short. If we wait three seconds for a payment company there, we block the row for everybody else.

And for the family, the answer should not be "failed". We look for four other seats together and offer them.

### Many people say

"If one seat fails, we free the others in the catch block." Usually it works. But if the server stops between seat two and three, nobody frees anything, and the row stays blocked. In a transaction, the database cleans up, even when our code is dead.

### Follow-up

The owner adds a rule: no booking may leave one single empty seat between people. Two bookings follow the rule, but together they leave a single seat. How?

### Follow-up answer

Each booking checked the row before the other one was saved. So each was right with old information, and both wrote different seats, so there was no conflict. I need something that both must touch: I lock one record for the whole row of seats, then check, then write. Now the second booking sees the first one.

## Q5 · The seat map in our app is refreshed every ten seconds. A developer wants to make it live, "so nobody ever clicks on a taken seat again". Would you build it?

seconds: 120

### Points

- Even a live map is old when the finger touches the screen
- The correct decision is made at the hold, never on the map
- Asks how often people really lose a seat
- A friendly reaction to a lost seat helps more
- Offers "choose the best seats for me", so fewer people fight
- Would do it later, for a few very full shows

### Good answer

Not as the first step, because the promise is wrong. The map can never be exact. The picture travels to the phone, I look at it for four seconds, and I tap. So the correct decision is always made at the hold, on the server. The map is only a good guess.

So I ask for a number. How many people lose a seat between map and hold? If it is one in three hundred, a live connection for every visitor is much work for little gain.

I would rather look at why people collide. Everybody wants the same seats in the middle of row F. So I add a button: "choose the best four for me". The server gives different families different good seats, and there is no fight at all.

And when it happens, the reaction must be good: the map refreshes at once and marks two similar seats.

For a premiere with many collisions, I could make the map refresh every two seconds, only for this show.

### Many people say

"Yes, with WebSocket the problem is solved." It makes the wrong moment smaller, but it doesn't remove it. So the server still has to say "sorry, taken", and this case must be built anyway. If this answer is not friendly, the live map only hides the weak part.

### Follow-up

A star comes to the premiere. Five thousand people look at one map with three hundred seats. Does the map still make sense?

### Follow-up answer

No. Whatever they tap is gone. For this show I would turn the map off. People say how many seats they want and in which price group, and the system chooses. Or I let in small groups, maybe one hundred people at a time, so each group sees seats that they can really get.

## Tips

- Say for each state who can change it and when it ends: free, held, paying, sold.
- When money and seats disagree, begin with the customer, then explain the technology.
- Name the single point where the decision is final. In this design it is one write in the database.
