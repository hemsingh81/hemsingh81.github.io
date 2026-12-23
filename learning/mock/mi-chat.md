---
title: Design chat and presence
topic: System design
level: Senior
minutes: 25
interviewer: Vivek
role: Full-stack developer
read: sd-case-chat, sd-networking, sc-s3-c2, atl-c14
summary: How a message reaches the right phone in the right order, also when the network is bad.
---

## Intro

Hi, I am Vivek, a full-stack developer. Let us design a chat app for phones, with one-to-one chats, groups and the green dot that shows who is online. Please remember that our users are often on trains and have a weak network.

## Q1 · Why would you use WebSocket for chat? Would normal HTTP requests not be enough?

seconds: 90

### Points

- With HTTP, the server can only answer, not start talking
- Polling means asking again and again, mostly with no new message
- WebSocket keeps one connection open in both directions
- New messages reach the phone at once, with little extra data
- The price: open connections are state and make scaling harder

### Good answer

With normal HTTP the phone asks and the server answers. The server cannot start. So for new messages the phone must ask every few seconds: "Anything new?" This is polling. Most answers are "no", so we waste battery, network and server work. And a message still comes some seconds late.

A WebSocket is one connection that stays open, and both sides can send at any time. When a message arrives, the server pushes it at once. Each message carries very little extra data.

There is a price. My servers now hold state, because each phone is connected to one certain server. This makes load balancing, releases and scaling harder.

So I use WebSocket for live messages, typing signs and read marks. I still use normal HTTP for things like login, old history and picture upload. And if WebSocket is blocked in some company network, long polling is a fallback: the server holds the request open until there is news. SignalR in .NET does this choice for us.

### Many people say
"We need WebSocket because it's faster than HTTP." There is some truth in it, because each message carries less extra data. But the main point is who may speak first. People who only think of speed also send big picture uploads through the WebSocket, where plain HTTP is simpler.

### Follow-up

Does round robin in the load balancer still work well here?

### Follow-up answer

It is weak. It spreads new connections evenly, but connections live for hours. After I add a new server, it stays almost empty while the old ones are full. Least connections is better, because the new server gets the next phones. The balance then comes back slowly.

## Q2 · Radha is connected to server one, and Usha is connected to server seven. How does a message from Radha reach Usha?

seconds: 120

### Points

- Server one saves the message before anything else
- Radha then gets a confirmation: one tick, sent
- A shared registry knows which server holds Usha's connection
- The message goes to server seven by a broker or direct call
- Usha's phone confirms, and Radha sees delivered
- An entry in the registry expires if a server dies

### Good answer

Radha's phone sends the message to server one. The first step is to save it in the message store. Only then does Radha get the confirmation, the first tick.

Now I must find Usha. When a phone connects, its server writes an entry to a shared registry, for example Redis: "Usha is on server seven." The entry has a short life and is refreshed, so it disappears if server seven dies.

Server one looks there and sends the message to server seven, through a broker such as Redis pub/sub, or with a direct call. Server seven pushes it down Usha's connection. Usha's phone answers "I have it", and this goes back to Radha as the second tick, delivered.

If the push gets lost on the way, nothing bad happens, because the message is already saved. When Usha's phone connects or notices a gap, it asks for everything it missed. So the live push is for speed, and the store is for safety.

### Many people say
"Every server listens to one Redis channel, and all messages go there." It's quick to build and works with a few servers. With a hundred servers, each one reads everything, mostly for phones that it doesn't have. And Redis pub/sub keeps nothing: if server seven is away for a second, the message is gone.

### Follow-up

And if Usha is offline?

### Follow-up answer

Then the registry has no entry for her. The message is already saved, so I only send a push notification through Apple or Google to wake her phone. When the app connects again, it sends its last known message number, and the server sends everything after it.

## Q3 · How do you make sure that messages come in the right order, and that none is lost or shown twice?

seconds: 150

### Points

- Does not trust the clock of the phone for the order
- The server gives each message a number inside its conversation
- The phone creates a unique id for each message it sends
- A repeated send with the same id is saved only once
- A gap in the numbers tells the phone to ask for the missing ones

### Good answer

For the order I do not use the time of the phone. Phone clocks can be wrong by minutes. The server gives the order. Each conversation has its own counter, so messages get the numbers 56, 57, 58. All members show them by this number.

Now the doubles. A phone in a train sends a message, and the network breaks before the confirmation comes. The phone does not know if it worked, so it must send again. For this, the phone creates a unique id before the first try, and uses the same id every time. The server has a unique constraint on this id. The second send finds the first one, and just returns the same confirmation.

And nothing gets lost, because of the numbers. If the phone has 57 and now gets 59, it knows that 58 is missing. It asks: "Give me everything after 57."

So we deliver at least once, and we remove doubles with the id. To the user it looks like exactly once.

### Many people say
"We use Kafka, it guarantees the order and exactly once." Kafka keeps the order, but only inside one partition. And its promises begin at our servers, not on the phone. When the phone in the train sends the same message again, Kafka sees a second, new message.

### Follow-up

Why not one counter for all messages in the whole system?

### Follow-up answer

Because every message in the system would wait for one counter, and that limits us. Nobody needs to know if a message in chat A came before one in chat B. The order matters only inside one conversation, so a small counter per conversation is enough, and it spreads well.

## Q4 · We release a new version. One server with two hundred thousand connections restarts, all phones reconnect in the same second, and the login service falls over. What do you do?

seconds: 150

### Points

- Now: accepts new connections slowly, and adds login capacity
- Phones wait a random time before they reconnect
- The waiting time grows after each failed try
- Reconnecting uses a valid token, without a full new login
- Releases drain a server slowly, group by group
- Runs more, smaller servers, so one restart hurts less

### Good answer

First I stop the pain. I limit how many new connections per second we accept. The others get a clear "try later". I give the login service more capacity, and I pause the release, because the next server would do the same again.

Then I repair the reasons. The first is in the app. All phones reconnect at once. They must wait a random time, for example between zero and thirty seconds, and wait longer after each failed try. This spreads two hundred thousand connections over half a minute.

The second is login. A phone that was connected one minute ago still has a valid token. The chat server can check the signature of the token itself. So a reconnect does not need the login service at all.

The third is the release. Before a server stops, it drains: it takes no new phones, and asks its phones in small groups to move to another server.

I would also use smaller servers, so that one crash moves fewer phones.

### Many people say
"We make the login service bigger, so it can take two hundred thousand logins." More capacity helps today. But then we pay the whole year for one minute on release day, and with more users the minute gets worse. We make this wave ourselves, so we can also avoid it.

### Follow-up

How do you decide how many connections one server should hold?

### Follow-up answer

I test it. I open idle connections and connections that really send, and watch memory, CPU and delay. Then I stay well below that limit. I also ask a second question: if this server dies, can the others take its phones? That limit is often the smaller one.

## Q5 · Let us talk about the green dot. A user's train goes into a tunnel. When does the dot go off, and what does one change cost?

seconds: 120

### Points

- A lost network often sends no signal, so the server does not know
- The phone sends a heartbeat, a small sign of life
- After some missed heartbeats, the user counts as offline
- Waits a little, so the dot does not switch on and off
- One change can mean hundreds of messages to contacts
- Sends it only to people who look at this user now

### Good answer

A common mistake is to say: the connection closes, so we set the user offline. In a tunnel nobody closes anything. The phone just disappears, and the server can believe for minutes that the connection is fine.

So the phone sends a small heartbeat, for example every thirty seconds. In Redis I keep "online" with a life of about seventy seconds. Each heartbeat renews it. If two are missed, the entry disappears, and the user is offline. So a short tunnel changes nothing, and the dot does not switch on and off.

This means that the dot can be wrong for about a minute. That is fine.

Now the cost. If Radha has five hundred contacts and I tell all of them about each change, one tunnel makes a thousand messages. With millions of users, presence would cost more than the chat itself. So I tell only people who have Radha's chat or her name on the screen now. All others get the state when they open the page.

### Many people say
"The phone sends a heartbeat every second, then the dot is always exact." A heartbeat is the right idea. But a signal every second uses a lot of battery, and millions of users make millions of messages per second for a small dot. Ask first how exact it must be. A dot that is a little late hurts nobody.

### Follow-up

What do you do for a group with five thousand members?

### Follow-up answer

I do not show live dots there. I show a number, "about three hundred online", and I calculate it every minute or when somebody opens the group page. The details are loaded only for the members on the screen. Nobody watches five thousand dots.

## Tips

- Always say when the message is saved. Before that moment you may not promise anything to the sender.
- Speak about the bad network without being asked: send twice, come late, disappear.
- Separate what must be correct, the messages, from what may be a little wrong, the green dot.
