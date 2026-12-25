---
title: Does this API need a guard at the door?
topic: Architecture
level: Architect
minutes: 25
interviewer: Kavita
role: Architect
read: why-apim, why-network
summary: API Management or nothing, Application Gateway, or a gateway you write yourself. What it costs, and the check that no gateway can do for you.
---

## Intro

Hello, I am Kavita. In many diagrams I see an API gateway, and nobody can tell me why it is there. So today, every box must earn its place. If you say "it depends", please tell me on what.

## Q1 · A company has one website and one API behind it. Both belong to the same team. A consultant has put API Management in front of the API. Would you leave it there?

seconds: 90

### Points

- Asks who calls the API besides the own website
- One API and one team have no repeated rules
- ASP.NET Core can check tokens and limit calls itself
- Each extra station costs time, money and releases
- It is strong when many callers need different rules

### Good answer

I would probably take it out. But first I ask one question: does anybody call this API except our own website?

If the answer is no, I don't see its job. API Management is strong when many callers need different rules: keys, limits, versions, a page where partners find the contract. Here we have one caller, and it is us. The check of the token and a simple limit can live in the ASP.NET Core application.

The box isn't free. Each request makes one more stop. There is one more service to pay, to deploy and to look at when something is slow. And the rules are written in XML, which few people test well.

What I need in front is something else: protection against attacks and floods from the internet. That is a web application firewall, for example with Front Door. API Management doesn't have one.

So the consultant has chosen a guard who checks tickets, and the house needs a strong door.

### Many people say

"It is best practice to have a gateway." Best practice for whom? For six APIs with four teams and many partners, yes. For one website, the sentence only hides that nobody knows the reason.

### Follow-up

In spring, three travel agencies will call the same API from their own systems. Does the box come back?

### Follow-up answer

Yes, now it has a job. I want a separate access for each agency, a separate limit, and a switch to stop one of them without the others. I also give them a smaller contract, not our internal one. Our own website can still go directly. It doesn't need the detour.

## Q2 · Our partner API stands behind an Application Gateway with a firewall. An engineer says, "The firewall can limit calls too. So we don't have to pay for API Management." Is that enough for you?

seconds: 120

### Points

- The firewall counts by address, not by partner
- Many partners can share one address, one partner can have many
- It knows no contracts, versions or partner portal
- The two services complete each other
- Chooses API Management for real partner rules

### Good answer

It is a good idea to use what we already have. But the two services count different things.

The firewall counts by address, or by country. It can say "this address sends too much". That is right against a flood. But an address isn't a partner. Two partners can run in the same cloud and come from one address. Then one of them is blocked for the mistake of the other. And a big partner can have fifty addresses and never reach the limit.

API Management knows who is calling. It reads the token or the key. So I can say: this partner has bought a thousand calls a minute, that one ten thousand. I can also run version one and version two next to each other.

So I would have both. The gateway with the firewall stops bad requests. API Management applies the contract. It has no firewall of its own, so it doesn't replace the first one.

We pay for this with one more hop and a second place with rules.

### Many people say

"The one is layer seven, the other one too, so they do the same." Both read web requests, that is true. But one asks, "Is this request dangerous?" The other one asks, "Who are you, and what is in your contract?" These are different questions.

### Follow-up

I give you more facts. There is only one partner, with one fixed address and two hundred calls an hour. This will not change for two years. Your decision?

### Follow-up answer

Then I leave API Management out. The firewall allows this one address, and our API checks the partner's token and has a small limit in the code. I write down what would change my mind: a second partner, or the wish for a second version. With one partner, a phone call does the work of a portal.

## Q3 · A strong developer offers, "I write our partner gateway myself, in C sharp, with YARP. Two weeks, no XML, and it is faster." YARP is a proxy library for .NET. Do you say yes?

seconds: 120

### Points

- Two weeks builds the forwarding, not the whole product
- Keys, limits, portal and reports are missing work
- A shared counter is needed when several servers run
- The own gateway needs patches and somebody at night
- YARP fits when special code for one app is needed

### Good answer

For partners, I say no. But I like the offer, and I explain why.

In two weeks, we have a program that forwards requests and checks a token. That is the easy part. Then the partners arrive. They want keys, and new keys when they lose one. They want a page with the documentation. Sales wants to know who called how often. One partner must be stopped tonight. The limit has to be correct when three servers count together, so we need a shared counter.

After a year, we have built a small product. It is known by one person, and this person also wants to go on holiday.

API Management has these parts ready. Yes, rules in XML aren't nice, and an extra service costs some milliseconds. I would measure this time. For partner calls, it nearly never matters.

The developer's skill is better used in our business code. Nobody chooses us because of our gateway.

### Many people say

"Never build what you can buy." As a rule it is a bit lazy. It doesn't help the developer to understand. If we list what partners need in the first year, they usually see it themselves, and nobody feels small.

### Follow-up

Now the gateway is for our own website only. It holds the login session in a cookie, and joins the answers of three services into one. Is your answer the same?

### Follow-up answer

No, now I choose YARP and our own code. This is a backend for one website. A session and joined answers are application logic, and I want them in C sharp, with tests. No partner needs keys or a portal here. In API Management, the same thing would become long XML rules that nobody likes to touch.

## Q4 · Our forty services also call each other through API Management, "so that everything goes one way". Yesterday the gateway was full for ten minutes, and everything stopped, even the warehouse. What do you change, today and later?

seconds: 150

### Points

- Today: adds units and limits the caller with the most traffic
- Finds out who filled the gateway before changing more
- Internal calls go directly from service to service
- Only calls that cross a border go through the gateway
- Services still check who is calling them inside

### Good answer

Today I need air. I look at which caller fills the gateway, and give this one a lower limit. I also add units, but that takes time.

Then I look at the design. The gateway was made as the front door, and we use it as the corridor. The warehouse asks the stock service, both are in our own network, and the call still goes out to the door and back. So a problem at the door closes the whole house.

I change it in steps. Calls between our own services go directly, by the internal name of the service. I start with the warehouse. Calls from partners and from the internet still use the gateway.

People often use the gateway inside because it checks the token. This job must not get lost. Each service accepts only known identities, with managed identity for example. Timeouts and a few retries live in a common library.

The price: we lose the one picture of all calls. We get it back with tracing.

### Many people say

"We make the gateway bigger and highly available." This is good for the partners. But all services still share one part, and the next wrong rule, not only the next load, can stop all of them. One door for forty services is a decision, not a size problem.

### Follow-up

One internal service is used by thirty teams in the company. They don't know each other, and the owner can't talk to all of them. Direct calls for this one too?

### Follow-up answer

No, this one can go through the gateway. Thirty unknown callers inside are nearly the same as partners outside. The owner needs a contract with versions, a limit for each team, and a list of who uses it. So the border isn't the edge of the network. It is the point where people don't talk to each other any more.

## Q5 · API Management checks every token of our hotel partners. So the team removed the checks in the API behind it, "to do it only once". An auditor signs in as hotel A and reads the bookings of hotel B. Who made the mistake?

seconds: 120

### Points

- The gateway did its job, the token was real
- Only the API knows which booking belongs to which hotel
- The owner check belongs into the code of the API
- Takes the hotel from the token, never from the address
- The API must refuse calls that go around the gateway

### Good answer

The team made it, not the gateway. The token was real, and hotel A may read bookings. That is all the gateway can see. It doesn't know that booking 4711 belongs to hotel B. This fact is in our database.

There are two checks. "Is this caller real, and may it use this operation?" The gateway can do that. "Is this booking yours?" Only the API can do that.

The repair is in the query. The API takes the hotel number from the token and reads only bookings of this hotel. I never take the number from the address, because the caller can change it. If the booking belongs to somebody else, I answer "not found".

There is a second hole. Without any check, anybody inside the network can call the API directly. So it checks the token again itself, and it accepts calls only with the certificate of the gateway.

And I add a test: sign in as A, ask for a booking of B, expect nothing.

### Many people say

"Then we write the owner check as a rule in the gateway." It would have to ask the database for each request, in XML. Now business rules live in two places, and the next endpoint is forgotten again. The check belongs next to the data.

### Follow-up

The team swings to the other side: "Then the API does all checks, and the gateway none." Is this better?

### Follow-up answer

It is safer than before, but I'd still check in both places. The gateway throws away bad tokens early, so a flood of them doesn't reach our API. It also needs to know the partner for the limits. The API checks again and adds the owner. Checking a token twice costs almost nothing.

## Tips

- For each box, say what breaks if you take it away.
- A gateway knows the caller. It doesn't know who owns the data.
- Say the first sign that would bring the gateway back, for example a second partner.
