---
title: One service that writes to every customer
topic: System design
level: Senior
minutes: 25
interviewer: Amit
role: Senior developer
read: sd-case-news-feed, messaging-failures, services-resilience
summary: Login codes, card alerts and advertising in one service. What comes first, what comes twice, and what should not come at three in the morning.
---

## Intro

Hello, I am Amit, a senior developer. In our bank story, many teams send messages to customers, and we want one service for all of them. It sounds like a small job: take a text, send a text. Let us see how much is hidden in it.

## Q1 · Six teams in our bank each send their own SMS and emails. Now we want one notification service for all. What do you put into this service, and what do you leave with the teams?

seconds: 90

### Points

- The service owns channels, customer choices, quiet hours and history
- The teams decide when something has happened
- Teams send the meaning and the data, not a finished SMS
- Teams own the content of their texts
- The service must not contain the business rules of the teams
- If it stops, all teams are silent, so it needs strong operation

### Good answer

I cut between "what happened" and "how do we tell the customer".

The teams know what happened. The card team says: card blocked, customer 17, last digits 4312, reason fraud. They also own the words of the text, because they answer the questions about it.

The service knows how to reach the customer: which language, which channel, whether they allowed it, and whether it is night. It keeps the history, so support can see what was sent and when.

What I keep out are business rules. If the service decides when a loan is late, every change of the loan team needs a change in our service. After a year, six teams wait for one.

And I say the risk aloud. Before, a mistake made one team silent. Now it makes the whole bank silent, also the fraud alerts. So this service needs more care than any of the six old ones. If we don't want to pay for that, I would start with a shared library and shared customer choices only.

### Many people say

"One API with phone number and text, so it stays simple." Then the service can't choose the language or the channel, and it can't know if this is a warning or advertising. It is only a new door to the SMS company. All hard questions stay with the six teams.

### Follow-up

The loan team is in a hurry. They ask for a way to send a finished text to a phone number, "only for now". Do you allow it?

### Follow-up answer

I would say no to the phone number, but I help with the speed. They get one general message type with their own text, but it still goes to a customer id, so the customer's choices and quiet hours work. And I put an end date on it. An open side door is used by all six teams after some months.

## Q2 · At six o'clock marketing sent two million offers. Geeta wanted to log in, and her code arrived after half an hour. A developer says: "We add a priority field to the message in the queue." Is that enough?

seconds: 150

### Points

- A field changes nothing when all wait in one line
- Separate queues and separate workers for urgent messages
- The SMS company also has a speed limit, the line can form there
- Keeps a part of this limit free for urgent messages
- A login code gets an end time and is dropped after it
- Sends the offers slowly on purpose

### Good answer

No. Some brokers can sort by priority, but most queues give out messages in order. The worker sees the field only when it has the message in its hand, and that is after half an hour.

So urgent messages get their own queue and their own workers.

But this is only half of the way. Behind our workers is the SMS company, and it accepts perhaps two hundred messages per second from us. If marketing uses all of that, the login code waits there, in a line that we don't even see. So I keep a part of this limit free. Marketing gets at most one hundred and twenty per second. The rest stays for urgent messages, also when it is unused.

Then the end time. A login code is worthless after five minutes. So a message carries "valid until", and the worker throws it away after this time.

And marketing does not need speed. Two million offers can go out over some hours.

### Many people say

"We scale the workers, then two million is no problem." More workers only push faster into the same limit of the SMS company. There the line gets longer, and the login code still stands behind the offers. The narrow place was not our workers.

### Follow-up

Now each team marks its messages as urgent. After a month, urgent is as full as normal. How do you stop this?

### Follow-up answer

The team doesn't set the priority with each message. It belongs to the message type, and new types are agreed once, with one simple question: what happens to the customer if it comes one hour later? "They can't log in" is urgent. "They miss a discount" is not. And I publish how many urgent messages each team sends. That works quietly.

## Q3 · We sent an SMS to Raju through our provider, and the call ended with a timeout. We tried again, and he got the message twice. When you can't avoid both, would you rather send twice or not at all?

seconds: 120

### Points

- After a timeout we don't know if it was sent
- The answer depends on the type of message
- Fraud alert: better twice than never
- Advertising: better never than twice
- Our own message id sent along, or a status question before the retry
- Texts that do no harm when they come twice

### Good answer

After a timeout there are two possibilities. The request never arrived, or it arrived and only the answer was lost. From our side both look the same. So I must choose which mistake is smaller, and I choose for each type.

A fraud alert: better twice than never. If we lose it, money may be gone. An offer for a credit card: better never than twice, because a second one only makes people angry.

Then I make the case rare. If the provider accepts an id from us, I send the same id with the second try, and the provider can see that it is the same message. If not, I first ask for the status of the message, and only then I send again.

And the text can help. "You paid 500 rupees" twice looks like two payments. "Payment number 8841 of 500 rupees at 14:05" twice is clearly the same one. That costs nothing, and it is the part that developers forget.

### Many people say

"Our queue delivers exactly once, so this can't happen." The queue ends at our worker. The SMS leaves our system through a normal network call, and no queue can promise anything about that. The doubt is born after the queue, so it must be solved there.

### Follow-up

The provider answers "accepted". Support asks: may we tell the customer that the message was delivered?

### Follow-up answer

No. "Accepted" means only that the provider has it. Delivery is reported later, in a second message to us, and sometimes not at all. I save three different states: sent by us, accepted, delivered. And even "delivered" means that the phone got it, not that Raju read it. Support should see these words with a short explanation.

## Q4 · Usha is travelling, eight time zones away. At three in the morning she got "Your new card is ready". She was angry and switched off all notifications, also the fraud alerts. What do you change in the design?

seconds: 150

### Points

- Quiet hours follow the time where the customer is
- A message that can wait is held until the morning
- Checks the choices again at the moment of sending
- Choices per kind of message, not one switch for all
- Fraud alerts ignore quiet hours, and the app explains why
- Waiting messages that are no longer true are dropped

### Good answer

There are two faults: the wrong hour, and a switch that is too big.

First the hour. Quiet hours must follow the time where Usha is, not where our server is. The app can tell us the time zone of the phone. The card message is not urgent, so it waits until eight in her morning. A fraud alert doesn't wait.

While a message waits, the world changes. Perhaps she picks up the card at seven, or switches off this kind of message in the night. So I check two things again just before sending: is it still true, and does she still want it?

Second, the switch. If there is only one, an angry person loses everything. So there are three or four groups: security, my account, reminders, offers. Offers can be off by default. For security, the app explains what she loses when she turns it off.

The big lesson for me: each unnecessary message makes the important ones weaker.

### Many people say

"We don't send anything between ten at night and seven in the morning, server time." For Usha the server time is the middle of her day or her night, by chance. And a rule without exceptions also stops the fraud alert, which was the only message worth waking her for.

### Follow-up

At eight in the morning we release all messages that waited. Since then our app is slow every day at eight. Why?

### Follow-up answer

We make our own rush hour. A message is an invitation: half a million phones ring, and many people open the app in the same minute. So I release them slowly, over an hour or more, and I join several messages for one person into one. The sending speed must follow what the app can carry, not only what the provider accepts.

## Q5 · We have two SMS providers. If the first one fails, our system switches to the second automatically. The team feels safe now. What can still go wrong on the day we need it?

seconds: 150

### Points

- The second provider was never used with full load
- Some traffic always goes through the second one
- The first can say "accepted" and deliver nothing
- Watches delivery or used login codes, not only errors
- Switching can send messages twice
- Has another way, like the app, when both fail

### Good answer

The switch waits for an error. The worst failure has no error. The provider says "accepted" to each message, and nothing arrives on the phones. For our code everything is green, so nothing switches.

So I look at a result that only a real customer can create. How many login codes are typed in within two minutes? If normally it is eighty percent and now it is thirty, something is broken, whatever the provider says.

The second danger is the second provider. If we never use it, we learn on the bad day that the password is old, our sender name is not registered there, or they accept only a tenth of our speed. So ten percent of the normal traffic always goes through them.

Third, switching creates doubles for messages that were on their way. I accept this for urgent types only.

And both companies can depend on the same phone network. So for login there should be another way, for example a confirmation inside the app.

### Many people say

"Two providers fail at the same time so rarely that we are fine." Perhaps. But the plan has a third part, the switch itself, and it was never tested. In most stories, it is not the second provider that fails. It is the moment of changing to it.

### Follow-up

The first provider works again for a minute, then fails, then works. Our system jumps between the two. What do you do?

### Follow-up answer

I make leaving quick and coming back slow. We leave after a bad minute. We come back only after, for example, twenty good minutes, and then with five percent of the traffic first, then more. A person can also fix one provider by hand for the night. Jumping is worse than staying with the slower one.

## Tips

- Sort messages by one question: what happens if it comes late, twice, or never?
- Follow the message to the phone. Many faults happen after our last line of code.
- Mention the customer's trust. A design that sends too much is a failure, even when it is fast.
