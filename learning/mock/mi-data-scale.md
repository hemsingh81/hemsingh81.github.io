---
title: Replication, sharding and consistency
topic: System design
level: Architect
minutes: 25
interviewer: Nisha
role: Data architect
read: sd-replication-sharding, sd-consistency, sc-s1-c2, sd-coordination, why-sql
summary: How to grow a database step by step, and what "correct" means when there are many copies.
---

## Intro

Hello, I am Nisha, and I work with our databases. Today we talk about data that no longer fits on one comfortable machine. There is often no single right answer, so tell me what you win and what you lose with each choice.

## Q1 · Our main database is close to its limit. In which order do you try things before you split it into shards?

seconds: 120

### Points

- Measures first: is it reads, writes, storage or locks
- Repairs slow queries and missing indexes
- Takes a bigger machine to win time
- Moves reads to a cache and to read replicas
- Moves old data and other workloads, like reports, out
- Sharding comes last, because it is hard to undo

### Good answer

First I ask which limit we are near. Is it CPU from reads, disk from writes, storage, or requests that wait for locks?

Then I go from cheap to expensive. Step one is the queries. Very often five queries make most of the load, and an index or a rewrite gives us months. Step two is a bigger machine.

Step three is for reads: a cache for popular data, and read replicas, which are copies that answer reads. This does not help writes, because each replica must apply all writes too.

Step four is to move things out. Reports go to a separate system. Old orders go to an archive or to partitions, so the active tables stay small.

Only when writes or storage are still too much for one machine, I shard. That means rows live on different servers. I lose easy joins, transactions over all data, and simple reports. It is very hard to go back, so I want to be sure.

### Many people say
"We move to a NoSQL database, because it scales by itself." Such databases can grow very far. But they also split the data by a key, so the difficult choice of the key is still there. On top, we must rewrite the application, and nobody has asked yet which limit we are close to.

### Follow-up

Why not two primary databases that both accept writes? Then we have twice the write power.

### Follow-up answer

Not really. Each primary must also apply the writes of the other, so the total work stays. And now two people can change the same row in two places, and we must solve the conflict. I use this only for a region near the user, with data that rarely conflicts.

## Q2 · We must shard the orders table of a marketplace. How do you choose the shard key?

seconds: 150

### Points

- Starts from the most frequent queries, not from the table
- The key needs many different values and an even load
- The order date is bad: all new writes hit one shard
- The seller id is risky: one large seller makes one hot shard
- Chooses the customer id, and keeps a second copy by seller
- Uses many small logical shards, so moving them later is easy

### Good answer

I start with the queries. In a marketplace, the most frequent are "show my orders" for a customer, "place an order", and "show the orders of my shop" for a seller. A good key is in most of the queries, has many different values, and spreads the load evenly.

The order date is a bad key. All new orders have today's date, so one shard gets all the writes. The seller id is better, but one very large seller can fill a shard alone.

So I choose the customer id, with a hash. Placing an order and "my orders" then touch only one shard, and the transaction stays simple.

But the seller page would now ask all shards. For that I keep a second copy of the data, ordered by seller.

I also do not connect customers to servers directly. I make, for example, 1,024 logical shards and put them on eight servers. When we grow, I move some logical shards to a new server.

### Many people say
"I take the order id, because it is unique and spreads the data evenly." Both reasons are true. But no customer asks for a random order id. The page "my orders" must now ask every shard and wait for the slowest one. An even load is only half of a good key.

### Follow-up

One business customer now places a third of all orders. What do you do?

### Follow-up answer

A bigger number of shards does not help, because one key stays on one shard. First I give this customer an own server. If that is not enough, I split only this customer: the key becomes customer id plus a small number, for example zero to fifteen. Reading then asks sixteen places, so I do it only here.

## Q3 · Explain strong and eventual consistency to a product manager. Where in a shop do you need which one?

seconds: 120

### Points

- Strong: after a write, everybody sees the new value at once
- Eventual: copies may differ for a short time, then become equal
- Strong costs waiting time, and some requests fail during a network problem
- Payments and the last item in stock need strong
- Likes, reviews and search can be eventual
- Asks the business what an old value would cost

### Good answer

We keep several copies of the data. Strong consistency means that after a change, everybody sees the new value at once, as if there were only one copy. Eventual consistency means the copies may differ for a moment, and then they become equal.

"So why not always strong?" Because the copies must talk to each other before we answer. This takes time, and much more time if they are in different countries. And if the network between them is broken, some users get an error, because we refuse to guess.

So I ask for each feature: what does it cost if someone sees a value that is three seconds old? For the number of likes, nothing. For reviews and search, almost nothing. For the last item in stock at the moment of buying, or for a wallet balance, it costs real money. There I pay for strong.

There is also a useful middle way: a user always sees the own changes, and others see them a bit later.

### Many people say
"A bank needs strong consistency, and a social network can be eventual." This sorts companies, but the question is about parts of one shop. Even a bank has data that may be a little old, like the list of its branches. A product manager can't decide anything with this sentence.

### Follow-up

People often say: consistency, availability, partition tolerance, choose two. Do you agree?

### Follow-up answer

It is too simple. A network break will happen, so I cannot choose against it. The real choice is only during the break: refuse some requests, or answer with maybe old data. When the network is fine, the daily choice is a different one: a faster answer, or a more consistent one.

## Q4 · A customer saves a new address, the page reloads, and the old address is there again. We get fifty such tickets a day, but the database looks healthy. What is going on?

seconds: 150

### Points

- Suspects a read replica that is a little behind
- Proves it: compares the time of the tickets with the replica lag
- Reads a user's own data from the primary shortly after a write
- Or waits until the replica has reached the position of the write
- Finds the reason for the lag, like a large batch job
- Checks that no cache gives the same symptom

### Good answer

My first idea is replica lag. The save goes to the primary. The page reload reads from a replica, and the replica is one or two seconds behind. So the customer sees the old address, saves it again, and calls us.

I prove it before I change anything. I compare the time of the tickets with the lag of the replicas. I also check if a cache in between keeps the old address, because it looks exactly the same.

The repair is "read your own writes". After a save, this user reads from the primary for, let us say, ten seconds. A more exact way is to remember the log position of the write and use a replica only when it has reached this position.

Then I ask why the lag is there. Often it is a large batch update at a fixed time, or a long report on the replica. I cut the batch into small parts, and I add an alert on the lag.

### Many people say
"That is the browser cache. The customer should reload the page." It can be the cache, and it is quick to check. But be careful with the test. After a second reload, the address is often right, and this seems to prove the idea. Maybe the reload only gave a slow copy time to catch up.

### Follow-up

Why not make the replication synchronous and forget the problem?

### Follow-up answer

Then each write waits for the replica, and if the replica is down, writes can stop. That is a high price for an address page. Also, synchronous often means only that the replica has saved the change, not that readers can already see it. I keep it for a standby that must not lose data.

## Q5 · We have three copies. Each write waits for two of them, and each read asks two. So our reads are always correct, yes?

seconds: 150

### Points

- Two plus two is more than three, so read and write groups overlap
- So a read normally meets at least one copy with the newest write
- Two writes at the same time still need a rule for the winner
- Last write wins uses clocks and can silently lose a write
- A failed write can stay on one copy and appear later
- A quorum protects one key, not a transaction over several

### Good answer

It is a good start, but "always" is too strong.

The idea is right. We have three copies, write to two and read from two. Two plus two is more than three, so the groups share at least one copy. A read after a finished write normally sees the new value.

Now the problems. First, two people write the same key at the same moment. The quorum does not say who wins. Many systems take the later time, last write wins. But server clocks are never exactly equal, so a newer write can be thrown away without any error.

Second, a write reaches only one copy and then fails. The client gets an error, but that one copy keeps the value. A later read may see it, and another may not.

And a quorum works for one key. "Take from account A and add to account B" is not safe with it.

For money or unique names, I use a database with real transactions and a consensus protocol.

### Many people say
"Yes, two plus two is more than three. This is the quorum rule." The rule is remembered correctly. But it speaks about one finished write and then one read. Real users write at the same moment, and servers fail in the middle. A test with a single user would never show the problem.

### Follow-up

What does a consensus protocol like Raft give you that this does not?

### Follow-up answer

Raft has one elected leader, and the leader puts all writes into one ordered log. A write counts only when a majority has it. So all copies agree on the same order, and there is no guess with clocks. The price is that without a majority, no write is accepted at all.

## Tips

- Always say which problem a step solves: reads, writes or storage. Replicas do not solve writes.
- For the shard key, name one bad key and explain why. It shows real experience.
- Do not say "strong is better". Say what an old value costs in this feature.
