---
title: The answer that never came back
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Manoj
role: Network engineer
read: az-hub-spoke, az-private-endpoints-dns, az-load-balancing, azs-networking
summary: Address plans, one-way traffic, calls that fail at lunch, and a calm hunt for a blocked port.
---

## Intro

Hi, I am Manoj, and I look after our networks in Azure. When something is slow or broken, people say "it is the network". Sometimes they are right. I want to see how you search, step by step, and which facts you ask for. You can draw in the air, I will follow.

## Q1 · A new team needs a network in Azure. They ask for a very large address range, "so we never run out". Do you give it to them?

seconds: 90

### Points

- No: asks what they will run and how it grows
- Ranges must not overlap with office or other networks
- Networks with the same range can't be connected directly
- A subnet is hard to resize when things run in it
- Azure keeps five addresses in every subnet for itself
- Keeps one common plan of all ranges

### Good answer

Not without questions. Private addresses look free, but in a company they are limited. Every network that we want to connect, also the offices, needs its own range. If two ranges overlap, Azure refuses to connect them.

So I ask what will run there. A few web apps need little, a Kubernetes cluster can need a lot.

Then I give a range with space to grow, maybe double of what they need, and I leave free space next to it. I also plan the subnets well, because a subnet with running things in it is hard to change. And in every subnet Azure keeps five addresses for itself. So a very small subnet of eight addresses gives us only three.

All ranges are in one list that belongs to one person or a tool.

The price of being strict is that a team may come back and ask for more. That is fine. We can add a second range to the network later. A too large range that overlaps with an office is much harder to repair.

### Many people say

"Private addresses cost nothing, so take a big range." They cost nothing on the bill. The problem comes a year later, when we want to connect this network to another one and both use the same addresses. Then somebody has to move a running system.

### Follow-up

We buy a company, and its network uses exactly the same range as ours. Next month their app must call our API.

### Follow-up answer

I don't move networks in one month. I publish only the one API to them, for example with Private Link. Then our API gets an address inside their network, and the ranges don't matter. Later we decide if they get a new range. A full connection of both networks is often not needed at all.

## Q2 · A factory is connected to Azure by VPN. Its request reaches our server, and the server answers. But the factory never gets the answer. The firewall team says: "We see only the answer, never the request." What do you think?

seconds: 150

### Points

- The way there and the way back are different
- The request goes around the firewall, the answer goes through it
- A firewall drops an answer when it never saw the request
- Checks the real routes at the server and at the gateway
- Adds the missing route, so both ways use the firewall

### Good answer

The sentence of the firewall team is the best hint. The way there and the way back are not the same.

The request comes through the VPN gateway and goes directly to the server, around the firewall. The server has a route that says "everything to the factory goes through the firewall". So the answer arrives at the firewall. But a firewall remembers open conversations. It sees an answer without a question, so it drops it.

I check this with facts. On the network card of the server I look at the effective routes, that means the routes that really count. Then I look at the route table of the gateway subnet. I expect that there is no route for our server's network.

The repair is one route on the gateway side: traffic to this network goes to the firewall first. Now it sees both directions.

I would not remove the route at the server. Then it would work too, but the traffic is not checked any more.

### Many people say

"The firewall blocks it, so we need an allow rule." A rule doesn't help here, because the firewall never saw the start of the conversation. More open rules only make the network less safe. In network problems, always ask for the way back too.

### Follow-up

You add the route, and the factory works. The next day, another network that we connected last week has the same problem. What do you change?

### Follow-up answer

Then it is not one mistake, it is missing in our process. The route at the gateway must be part of the template for every new network. I also run a check each night that compares the list of networks with the routes at the gateway. A person will forget it again, a check won't.

## Q3 · Every day at lunch, our food app can't reach the payment partner for some minutes. The CPU is low, the partner is healthy, and other calls work. It happens only when many people order. Where do you look?

seconds: 150

### Points

- Suspects too many outgoing connections to one address
- Each connection needs its own port on our public address
- Free ports to the same target can run out
- Looks in the code: is each call a new connection?
- Reuses connections first, then adds a NAT Gateway
- Checks failed connections in the metrics as proof

### Good answer

I think of outgoing ports. When our app calls the partner, Azure translates our private address to a public one. This is called SNAT. Each open connection to the same target needs its own port. When the free ports are used up, new connections to this one partner fail. Other targets still work, and the CPU has little to do. That fits all the facts.

First I look for proof. The metrics show failed outgoing connections, and I compare the time with lunch.

Then I look at the code. The usual reason is that the app creates a new HttpClient for every payment. Then each payment opens a new connection, and a closed connection still keeps its port for a while. The repair is to reuse connections. That is often enough, and it also makes each call faster.

After that I add capacity, for example with a NAT Gateway, which has many more ports. I do it second, because otherwise I only move the problem to next year.

If we truly have very many open payments at the same time, I need the gateway anyway.

### Many people say

"I add more servers, because it happens with many users." In some setups this helps for a time, in others nothing changes. CPU was never the limit. If each payment opens a new connection, more traffic brings the same failure again, only with a higher bill.

### Follow-up

The partner accepts calls only from addresses on their list. Now you want to add the NAT Gateway. What do you have to think of?

### Follow-up answer

Our public address changes with it. If I just switch it on, all payments fail. So I create the gateway address first, send it to the partner, and wait until they confirm it. Then I test from one small subnet and switch at a quiet hour. The old address stays on their list until we are sure.

## Q4 · After a change last night, the hospital app can't connect to its database. The network team says the network is fine. The developers say the code is fine. How do you find the truth in twenty minutes?

seconds: 150

### Points

- Tests from the place where the app runs, not a laptop
- First the name: which address does the app get?
- Then the port: does it open, is it refused, or silent?
- Silence means a rule drops it, refused means it arrived
- A login error means the network is already fine
- Compares with the change from last night

### Good answer

I stop the discussion and test together with both teams, from the place where the app runs. A test from my laptop proves nothing, because it uses another way.

I go in four steps. First the name: what address does the app get for the database? If it is a public address, but we expect a private one, the problem is DNS.

Second the port. There are three different results. If nothing comes back until the time is over, something drops the packets, like a security rule or a wrong route. If the answer is "refused", I normally reached a machine, but nothing listens there. If the connection opens, the network is fine.

Third, the login. An error about user or password means that the network has done its job.

Fourth, Azure can tell me which rule blocks. Network Watcher shows the name of the rule.

In parallel, one person reads the list of last night's changes. If the hospital stands still, I take the change back first and search afterwards.

### Many people say

"I open all ports for a moment to see if it is the firewall." In a hospital that is a real risk, and such a moment often lasts for months. The three results, silent, refused or connected, tell us more, and nothing has to be opened for them.

### Follow-up

The port opens from the app's server, but the app itself still can't connect. What now?

### Follow-up answer

Then I leave the network and go to the app. Maybe it uses another name or port in its settings than I tested. Maybe it holds an old address in memory, then a restart helps. Or the certificate doesn't match the name. I read the exact error text of the app, because now it is more useful than any network tool.

## Q5 · Our servers have no public address, and nobody can call them from the internet. The security report says: "So our data can't leave to the internet." Do you sign this sentence?

seconds: 120

### Points

- No: coming in and going out are two different things
- Servers without a public address can still call outside
- Outgoing traffic goes through NAT, a load balancer or firewall
- Allows only known targets for outgoing calls
- Checks and logs who tried to call something else

### Good answer

No, I don't sign it. The report speaks about traffic that comes in. Data leaves with traffic that goes out.

A server without a public address can often call the internet. A NAT Gateway, a load balancer or a firewall gives it a way out, and we need that for updates and partners. Many older Azure networks even have a hidden way out by default. If somebody gets bad software onto the server, this software uses the same way to send data out.

So I would first look at what is really possible today. Then I change the rule from "everything is allowed" to "only these targets are allowed". All outgoing traffic goes through a firewall, which knows the list and writes a log. Services like storage get private endpoints, so this traffic doesn't use the public way.

This has a price. Teams must tell us their targets, and in the first weeks something will be missing on the list. So I start with only watching for two weeks, then I block.

For a small test system without real data, I would not do all this.

### Many people say

"No public address means the server is isolated." Isolated from callers, yes. But most data that is stolen leaves through a connection that was opened from inside. A door that opens only from inside is still a door.

### Follow-up

A team says: "Then allow all addresses of our cloud provider, everything we use is there." Is that good enough?

### Follow-up answer

No, it is too wide. Other customers, and also attackers, can rent storage from the same provider. So data could still go to a storage account that isn't ours. I allow our own accounts by name, or better with private endpoints. A broad rule is acceptable only for a short time, with an end date.

## Tips

- Always describe both directions: the request and the answer.
- Say what "timeout", "refused" and "login failed" each tell you. This shows real experience.
- Test from where the app runs. Say it before the interviewer asks.
