---
title: From the click to the trade
topic: Domain
level: Architect
minutes: 25
interviewer: Vikram
role: CTO
read: fin-trading-anatomy, fin-matching-engine
summary: The life of an order, checks that stop costly mistakes, fair time order, a price feed that stops, and a replay you can trust.
---

## Intro

Hi, I am Vikram, the CTO. We build a platform where people buy and sell shares. You don't need years in finance for this talk. I want to see if you find the dangerous places, and if you can explain them in simple words.

## Q1 · A customer pressed cancel on an order to buy two hundred shares. Our app showed "cancelled" at once. Two seconds later the shares were bought. What did we do wrong?

seconds: 120

### Points

- A cancel is only a request, the exchange decides
- The trade happened before the cancel arrived there
- The app must show "cancel requested" first
- The trade is real and must be booked
- The money stays reserved until the exchange confirms
- The order can also be partly bought and partly cancelled

### Good answer

We told the customer something that we did not know yet. The order was no longer with us. It was at the exchange, and only the exchange can end it.

Both messages were on the way at the same time. Our cancel went out, and in the same moment a seller was found. The trade came first, so the cancel was too late.

So the app needs one more state: "cancel requested". Only when the exchange answers, we show "cancelled" or "too late, already bought". There is also a third result: 120 shares bought, 80 cancelled.

The money is the second half of the problem. If we free the reserved money at the click, the customer can spend it on another order, and then the trade arrives. So the money stays reserved until the final answer.

For this customer, the trade is valid. We book it and explain honestly that our screen was wrong. If they lose money because of our screen, the business must decide what we offer.

### Many people say

"The late trade is a mistake, so we ignore it or send it back." But the seller on the other side has a valid trade too. If we ignore it, our books and the exchange no longer agree, and we owe money.

### Follow-up

The exchange does not answer your cancel at all. Ten minutes later, the state is still "cancel requested". What now?

### Follow-up answer

I don't let a timer decide that it is cancelled. We ask the exchange or the broker for the status of this order, with our own order number. If the connection is down, an alarm goes to a person who can call them. The customer sees that we are checking. At the end of the day we compare all open orders with their list.

## Q2 · A trader wanted to sell fifty thousand shares and typed a price ten times too low. Our system sent the order to the exchange. Which checks were missing, and where should they be?

seconds: 150

### Points

- A price check against the current market price
- A limit for size and value of one order
- A check that the customer really has the shares
- The last gate before the market checks every channel
- Quick simple checks first, the reservation last
- A stop switch, because many small orders also do harm

### Good answer

First, what happens? Say the price is 2,500 rupees, and the trader typed 250. This does not mean that all shares are sold for 250. A sell order takes the best buyers first. The first shares go near 2,500, but with fifty thousand the price can fall a long way. Many exchanges also refuse a price that is too far away, but I don't rely on that.

I want three checks. The price must be near the current price, for example not more than some percent away. The value of one order has a limit. And the customer must own the shares.

The place matters more than the list. Orders come from the screen, from the mobile app and from programs. So the checks stand in one gate, directly before the market, and nobody can go around it.

Cheap checks run first. The reservation of shares comes last, because it changes data.

A strict gate also stops some good orders. So a large customer can have higher limits, or a second person can release the order. And I want one switch that stops everything from a customer or a program.

### Many people say

"I add a box on the screen: are you sure?" People click such boxes without reading, and programs never see them. It helps a little against typing mistakes, but it can't be the only protection.

### Follow-up

A program sends orders of only ten shares, each one is fine, but one thousand per minute. Which check finds this?

### Follow-up answer

None of the checks for one order. I need sums over time: number of orders per minute, total value per day and the whole open position. When a limit is reached, the gate stops new orders from this program, but still allows cancels. Then a person looks. This is how a wrong loop in the code is stopped in seconds.

## Q3 · Four servers receive orders for the same share. Each server writes its own time on the order, and the matching engine sorts by this time. Is this fair?

seconds: 120

### Points

- Not fair, because server clocks are never exactly equal
- Sorting means waiting for orders that may come late
- One sequencer gives each order the next number
- The number decides, the time is only for reports
- One sequencer per share, so different shares run in parallel
- Says openly at which point the order counts as arrived

### Good answer

No. The clocks of four servers are never exactly the same. If one clock is three milliseconds behind, its customers always look a little earlier.

There is a second problem. If the engine sorts by time, it must wait, because an older order could still be on its way from a slow server.

I use one single place that gives numbers, called a sequencer. Every order for this share goes through it and gets the next number: 1, 2, 3. The engine works strictly in this order. We still save the time, for reports, but it does not decide.

People fear that one place is too slow. But giving a number is a tiny job. And each share, or group of shares, can have its own sequencer, because orders for different shares do not compete.

It is honest only if we also say where the line begins. "First" means first at the sequencer, not first at the finger of the customer.

### Many people say

"We synchronise the clocks very well, then it is fair." Good clocks make the error smaller, but never zero. When two orders are nearly equal, the error still decides who wins, and we can't prove that it was right.

### Follow-up

The server with the sequencer dies in the middle of the day. How do you continue without mixing the order?

### Follow-up answer

Every numbered order is saved on a second machine before we act on it. So the second one knows the last number and continues from there. Before that, the old one must be locked out, so that two never give numbers together. Orders that got no number were never accepted. We tell these senders to send again.

## Q4 · At eleven in the morning, the price of one small share has not changed for ninety seconds. Is our price feed broken, or does nobody trade? How do you know, and what does the system do?

seconds: 120

### Points

- The price alone can't tell the difference
- Looks for heartbeats and at other shares of the feed
- Missing message numbers show lost data
- Marks the price as old and stops risky new orders
- Cancelling must still be possible
- After a gap, loads a full picture before new changes

### Good answer

From this one price I can't know it. A small share can be quiet for ten minutes. So I look at the feed, not at the price.

A good feed sends a small sign of life every second or so, a heartbeat. If the heartbeats come and other shares move, then this share is simply quiet. If the heartbeats stop, the feed is dead. And each message has a number. After 501 must come 502. If 505 comes instead, I lost three messages, and one of them could be this price.

If the feed is broken, the screen says "price is old" with the time. I stop market orders, because these buy or sell at any price. I allow cancels, always.

Then the feed comes back. Now many teams make a mistake: they just continue with the next change. But changes only make sense on top of a correct picture. So I first load a full snapshot, then I add the changes that came after it.

### Many people say

"If there is no new price for sixty seconds, we show an error." For a busy share sixty seconds is far too long, and for a quiet one it is a false alarm. One fixed time for all shares can't be right.

### Follow-up

You have a second feed from another company. The two show different prices for the same share. Which one do you use?

### Follow-up answer

A tiny difference for a moment is normal, because one is faster. I decide before the day which feed is the leading one, and I use the second to check it. If the difference stays for some seconds, I trust neither and mark the price as unclear. I never jump between the two all the time, because then prices move without any trade.

## Q5 · We sent yesterday's orders again through our matching engine, with the same code. Three of the trades are different. The team says: that's only three out of forty thousand. What do you say?

seconds: 150

### Points

- Three differences mean the engine is not repeatable
- Something came in that was not recorded
- Names suspects: clock, chance, parallel threads, changed settings
- Compares step by step to the first difference
- Every input goes into the numbered log, also time and settings
- Without this, recovery and proof are not reliable

### Good answer

I say: the number is small, but the message is big. The same input must give the same result, always. Here something came in that we don't know.

I look for the hidden inputs. Does the code read the clock, for example to end an order at a certain time? Does it use chance? Do two threads work on the same share? Does it read a setting, like the price step, that somebody changed in the evening?

To find it, I don't start with the three trades. I compare both runs step by step and stop at the very first difference.

The repair is a rule: everything that can change a result goes into the same numbered log. "It is now 15:30" becomes a message with a number. A changed setting too. The engine never asks the clock itself.

Why is it worth the work? After a crash we rebuild the engine from this log. And if a customer complains, the log is our proof.

### Many people say

"Such small differences are normal in a busy system with many threads." In many systems that is true and acceptable. In a matching engine, each difference is a customer who got a share or did not get it.

### Follow-up

Next month you change one rule on purpose. How does the replay help you then?

### Follow-up answer

I run ten old days through the old and the new version and compare the trades. Now differences are expected, but only where the new rule applies. I sort them into "explained by the rule" and "not explained". The second group must be empty before we release. That is better than any test I could invent, because it is real traffic.

## Tips

- Say who really decides. For an order at the exchange, it is the exchange.
- Think about the bad moment first: feed gone, cancel too late, server dead. Trading people live in these moments.
- If you don't know a finance word, say so and ask. Rules differ between markets, so say that you would check them.
