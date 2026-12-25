---
title: From the cart to the refund
topic: Domain
level: Senior
minutes: 25
interviewer: Divya
role: Product manager
read: sc-s1-c1, sd-case-flash-sale, why-architecture, fin-payments
summary: Which price counts, one order in two parcels, refunds that get lost, stock in many places, and vouchers after a return.
---

## Intro

Hi, I am Divya, product manager for our online shop. Selling one item to one person is easy. The interesting part begins when prices change, parcels are split and people send things back. I will bring you five cases, and please think also about the customer, not only about the code.

## Q1 · On Monday a customer puts a lamp into the cart for nine hundred rupees. On Wednesday the lamp costs eleven hundred, and now they pay. Which price is right, and what do you save?

seconds: 90

### Points

- It is a business rule, so asks or proposes one clearly
- The cart shows the current price and says that it changed
- The price is fixed from checkout for a short time
- The server calculates the price, never the browser
- The order keeps its own copy of price, name and tax

### Good answer

Both can be right, so I propose a rule, and you as product manager decide. My proposal: the cart is not a promise. On Wednesday we show the new price, with a clear line: "The price changed from 900 to 1,100."

When the customer starts the checkout, we fix the price for a short time, for example 15 minutes. Otherwise it could change while they type the address.

The browser only shows the price. The server calculates it again before the payment, because anybody can change what a browser sends.

And then the important part: the order saves its own copy. The name of the lamp, the price, the discount and the tax, as they were at this moment. Many teams save only the product number and read the price from the product table. That works until the next price change. Then the old invoice shows a new price, and a refund pays back a wrong amount.

An order is a document. It must not change when the shop changes.

### Many people say

"I take the current price from the product table, there it is always right." It is right for the shop window of today. But an order from last month must show last month's price, and this answer loses it.

### Follow-up

You are a friendly shop and want to keep the old price of nine hundred for people who already have the lamp in the cart. What do you need for that?

### Follow-up answer

I save the price in the cart together with a date until which it is valid, for example two days. The server decides if it still counts, not the browser. I also set a limit for the number of items. Otherwise somebody fills a cart with a hundred lamps on the last cheap day and buys them later.

## Q2 · A customer orders a table and four chairs. The chairs can leave today, the table in two weeks. Our order has one status field. What goes wrong, and how would you model it?

seconds: 120

### Points

- One status can't describe two parcels
- Splits into order, order lines and shipments
- Each shipment has its own status and tracking number
- The status of the order is calculated from its parts
- Decides when to take the money, per shipment or at once
- Asks the customer: two parcels or everything together

### Good answer

With one field we must lie. If we write "sent", the customer expects the table tomorrow.

I use three levels. The order is what the customer agreed to. The lines are the table and the four chairs. And a shipment is one parcel, with its own status and its own tracking number. One line can even be in two shipments, for example two chairs today and two tomorrow. So between lines and shipments, I save the number of pieces.

The order has no status that somebody sets by hand. We calculate it from the parts, and we show "partly sent".

Then the money. With many card payments, the bank first reserves the amount, and we take it when the goods leave. Taking it in two parts is possible with some payment companies, but not with all of them. And a reservation ends after some days, often after about a week, so two weeks can be too long. So I check this before I promise anything.

And we should ask the customer. Perhaps they prefer one delivery.

### Many people say

"I add more values: partly sent, partly delivered, partly returned." With two parcels it still works. With returns and cancelled items, the list grows without end, and nobody knows which piece is where.

### Follow-up

The chairs are delivered. Now the supplier says that the table will never come. What happens with the order?

### Follow-up answer

The table line gets cancelled, with its reason, and the money for it goes back or is never taken. The chairs stay delivered. But I would ask the customer first, because chairs without a table may be useless for them. So we offer another table, or a free return of the chairs. The order is finished only when every line has an end.

## Q3 · A customer cancelled a paid order and got our email "your order is cancelled". Two weeks later, there is still no money back. The refund call had failed, and nobody saw it. How should this work?

seconds: 120

### Points

- Cancelled and refunded are two different facts
- The refund is a separate record with its own status
- Saved together with the cancel, then sent by a worker
- Tries again with the same key, so nobody is paid twice
- An alarm for refunds that are open too long
- The email says only what is already true

### Good answer

The fault is that we have one word for several things. "Cancelled" means that we will not send the goods. It does not mean that the money is back.

So a refund is its own record, with an amount and a status: planned, sent, confirmed, failed. When the customer cancels, we save the cancel and the planned refund together, in one database transaction. So one can't exist without the other. Then a worker sends it to the payment company. If the call fails, it tries again with the same key, and so the customer never gets the money twice.

Some refunds will never work by trying again. The card may be closed. Such a case must go to a person who asks the customer for another way.

I also want an alarm: every refund that is not confirmed after some days is on a list.

And the email changes: "Your order is cancelled. We started your refund, it can take some days." Later a second mail: "The money is on its way."

### Many people say

"We put the refund call and the cancel in one step, and if the refund fails, the cancel fails too." Then the customer can't cancel because the payment company has a problem, and the warehouse sends goods that nobody wants.

### Follow-up

The customer cancelled only five minutes after paying, and the money was only reserved, not taken. Is it still a refund?

### Follow-up answer

No. If we have not taken the money, we release the reservation, and nothing appears on the statement, or it disappears after some time. This depends on the bank. If it was already taken, we need a real refund. The program must look at the state of the payment and choose. For the customer, both are "you don't pay", but the text should be right.

## Q4 · Our website says: one coat left. It hangs in our shop in Jaipur, and a visitor there is just trying it on. At the same moment, somebody buys it online. What do we do, and how do we design this better?

seconds: 120

### Points

- The stock number of a shop is never fully exact
- Helps this customer now: other shop, other colour or refund
- Sells online only above a small reserve per shop
- The order is a request until the shop has the coat
- Shop staff confirm within a fixed time, else next shop
- Stock per place, not only one total number

### Good answer

First the customer. We look if another shop has the coat and send it from there. If not, we say it openly and quickly, and give the money back or offer something similar.

Now the design. The number in a shop is always a little wrong. Somebody carries the coat around, somebody stole one, a return is not booked yet.

So I don't sell the last piece of a shop online. I keep a reserve, for example one or two.

When an order goes to a shop, it is a request. The staff look for the coat, put it aside and confirm within, say, two hours. If they can't find it, the system asks the next shop.

And I show stock per place. Three items in total can mean one piece in each of three cities. An order for all three needs three parcels.

The price of the reserve: we lose a few sales. So we measure cancelled orders and set the reserve per shop.

### Many people say

"The systems must be connected in real time, then the number is right." A faster connection helps with sales. But the coat in the hands of a visitor is in no system, so even the fastest number can be wrong.

### Follow-up

One shop confirms late nearly every time, and customers complain. The shop manager says: we have customers standing in front of us. What do you do?

### Follow-up answer

I believe the manager and look at the numbers: how many online orders arrive, and at which hour? Then the system can send fewer orders to this shop in busy hours, or none on Saturday. It also matters who gets the sale in the report. If the online shop gets it, the shop works for nothing, and that is a reason to be slow.

## Q5 · A customer used a voucher: three hundred rupees off, if you spend at least two thousand. Now they send one of three items back, and the rest is below two thousand. How much do we pay back?

seconds: 150

### Points

- Not the full price, because the customer paid less
- One way: split the discount over all items
- Other way: check the voucher rule again for the rest
- The rule is chosen and shown before the purchase
- The share of each item is saved in the order
- All refunds together never exceed what was paid

### Good answer

Let me take three items for 1,000, 800 and 600, together 2,400. With the voucher, the customer paid 2,100. The 800 one comes back. We don't pay 800, that is the first trap.

There are two fair ways. One: we split the discount over the items when they buy. The 800 item is one third of 2,400, so it carries 100 of the discount. We pay back 700.

Two: we ask what the customer would have paid without this item. The rest is 1,600. This is below 2,000, so there is no voucher. They paid 2,100, they should pay 1,600, so they get 500.

The second way protects us from people who fill the cart for the voucher and send things back. But many customers don't understand it. I would choose the first one, because it is simple to explain, and watch if somebody uses it too often. It is your decision, together with the legal team.

For the code: the share of each item is saved in the order at the moment of buying. And one check stands above everything: all refunds together can never be more than 2,100.

### Many people say

"We pay back the full price of the item." It is quick and friendly. But if the customer sends back all three items one by one, we pay back three hundred rupees more than we got.

### Follow-up

You chose the first way. Now the customer sends back the other two as well. What do they get, and does the voucher come back?

### Follow-up answer

The 1,000 item carries 125 of the discount, and the 600 item carries 75. So they get 875 and 525. Together with 700 it is exactly 2,100. If the shares have a rounding rest, the last item takes it. For the voucher we need a rule. If everything comes back, I would make it valid again, with its old end date.

## Tips

- Calculate one small example aloud. In shop questions, numbers show faults that words hide.
- Separate what the customer wants, what the warehouse did and where the money is.
- When a question is a business rule, propose one rule and say who decides.
