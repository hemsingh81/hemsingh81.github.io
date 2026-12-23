---
title: Design a URL shortener
topic: System design
level: Senior
minutes: 25
interviewer: Arjun
role: Architect
read: sd-case-url-shortener, sd-coordination, sd-caching, sd-numbers
summary: One design from the first numbers to a link that gets fifty thousand clicks a second.
---

## Intro

Hello, I am Arjun, an architect in this team. We will design one system together: a URL shortener, where a long web address becomes a short one. I will go a little deeper with every question, so keep your first answers simple.

## Q1 · We expect one hundred million new short links every month. Which numbers do you work out first, and what do they tell you?

seconds: 120

### Points

- About 40 new links per second on average
- Assumes many more reads than writes, for example 100 to 1
- That gives about 4,000 redirects per second, and more at peak
- Estimates storage: about 6 billion links and 3 terabytes in five years
- Concludes that the redirect must be fast, and the writes are easy

### Good answer

A month has about 2.6 million seconds. So one hundred million links a month is about forty new links per second. That is small.

Reads are different. A link is made once and clicked many times. I assume one hundred clicks for each link, so about four thousand redirects per second on average. At peak I plan for five times more, about twenty thousand.

Now the storage. In five years we have six billion links. If one row is five hundred bytes, that is three terabytes, without copies and indexes. This is large for one machine, but not frightening.

What do the numbers tell me? Writes are easy. The read path decides the design. Every read is a simple lookup: give me the long address for this code. So I need a store that is good at reading by key, and a cache in front of it. I would also ask you if the one hundred to one guess is right.

### Many people say
"One hundred million a month is a lot, so we need a sharded NoSQL database." The number sounds huge until it is divided by the seconds of a month. The candidate has chosen the most complex part before the easy calculation. They also don't ask about the clicks. That number is much bigger, and the question didn't give it.

### Follow-up

Which of these numbers would change your design the most if it was wrong?

### Follow-up answer

The read number. With ten clicks per link, a normal database with one replica is enough. With one thousand clicks per link, I must answer most clicks from the edge, near the user. Storage and writes can be wrong by three times and the design stays the same.

## Q2 · How do you create the short code, so that two links never get the same one?

seconds: 120

### Points

- Uses 62 characters: small letters, capital letters and digits
- Seven characters give about 3.5 trillion codes
- Option one: a unique number, turned into base 62
- Each server takes a range of numbers, so no central call per link
- Option two: a random code with a unique constraint and a retry
- Counting numbers can be guessed, so mixes them or uses random codes

### Good answer

I use small letters, capital letters and digits. That is sixty-two characters. Seven of them give about 3.5 trillion codes, far more than our six billion links.

There are two good ways. The first is a counter. Every link gets a unique number, and I write the number in base sixty-two. To avoid one central call for every link, each server takes a range, for example one thousand numbers, and uses them from memory.

The second is a random code. I make seven random characters and insert them with a unique constraint in the database. If the code already exists, I try again. With so many free codes, this happens rarely.

The counter has one weakness. The codes come in order, so a person can guess the next link and read links of others. So I would choose random codes here. They are simple, they need no counter service, and the database guarantees that no code is used twice.

### Many people say
"I generate a GUID and take the first seven characters." A full GUID is practically unique, so this feels safe. But the cut part is not. It has only the digits and the letters a to f, so seven characters give about 268 million codes. With one hundred million links a month, doubles come very soon.

### Follow-up

With the counter, a server crashes and half of its range is never used. Is this a problem?

### Follow-up answer

No. The codes must be unique, but they do not need to be without gaps. We lose at most one thousand numbers out of trillions. Trying to give them back would add complexity and a risk of using one twice, so I just leave the gap.

## Q3 · Follow one click for me. A person taps a short link on the phone. What happens until the real page opens?

seconds: 120

### Points

- The load balancer sends the request to any stateless server
- The server looks in the cache first, then in the database
- Unknown or expired codes get a clear 404 or 410 answer
- Answers with a redirect: 301 is permanent, 302 is temporary
- Chooses 302, because a browser can remember 301 and hide later clicks
- Sends the click event to a queue and counts it later

### Good answer

The request reaches a load balancer, and then any of our servers, because they keep no state. The server takes the code and looks in the cache, for example Redis. Most clicks end here. If it is not there, it reads the database by key and puts the result in the cache.

If the code does not exist, I answer 404. If the link has expired, 410 is a good answer, which means "gone".

If I find the long address, I answer with a redirect. There is a choice. 301 means moved permanently, and the browser can remember it. Then the next click never comes to us. That is cheap, but we cannot count it, and we cannot change the target. So I choose 302, or 301 only if nobody needs statistics.

For the statistics I put a small click event on a queue. Another process counts it later. The user never waits for the counting. The whole answer should need only a few milliseconds in our servers.

### Many people say
"The server finds the long URL in the database and redirects the user." This is the correct core, in one sentence. But the interviewer said "follow one click", so they want the decisions on the way. Which redirect code? What if the link is unknown? The difference between 301 and 302 decides if we see later clicks.

### Follow-up

Why not simply add one to a counter in the same database row on every click?

### Follow-up answer

Because then every read becomes a write. A popular link would mean thousands of updates to one row, and they wait for each other. With a queue I can collect the clicks and write one update of plus five thousand every few seconds.

## Q4 · A cricket star shares one of our links. It gets fifty thousand clicks a second, and one Redis node is at one hundred percent CPU. What do you do?

seconds: 120

### Points

- Names the problem: one hot key lives on one node
- Adding more Redis nodes does not help, the key stays on one
- Keeps hot links in the memory of each web server for seconds
- Lets the CDN or edge answer the redirect for a short time
- Checks that the other links are healthy again after the change

### Good answer

This is a hot key. In a Redis cluster each key belongs to one shard. All fifty thousand clicks ask for the same key, so one node does all the work, and the others are nearly idle. Adding more nodes does not help, because the key still lives in one place.

The quick repair is a small cache in the memory of every web server. A link almost never changes, so I can keep it for ten seconds. With twenty servers, Redis now gets about two requests per second for this link, not fifty thousand.

The second step is the edge. The CDN can keep the redirect for a few seconds and answer close to the user. Then most clicks never reach us. But I must then take the click numbers from the CDN logs, or the statistics are wrong.

After the change I check two things: the CPU of that Redis node, and the response time of all the other links, because they suffered too.

### Many people say
"I add read replicas for Redis." This is not wrong: if the clients read from replicas, the load is shared. But every click still makes a network call for a value that almost never changes. With the next star, we need more replicas again. A short copy in each web server needs no network call at all.

### Follow-up

The owner now changes the target of this hot link. How soon do people see it?

### Follow-up answer

After the longest cache time in the chain, so here a few seconds at the edge plus ten seconds in the server memory. For most owners this is fine, and I would tell them. For a harmful link I need it faster, so I also send a purge to the CDN and a message to the servers.

## Q5 · Two customers shorten exactly the same long address. Should they get the same short code?

seconds: 120

### Points

- Normally no: each customer gets an own code
- Statistics, expiry date and delete belong to one owner
- A short hash of the address can also collide for different addresses
- Finding duplicates needs an extra lookup or index on every write
- Reusing a code for the same customer can be a useful option

### Good answer

My answer is normally no. It looks clever to save space with one code, but it causes trouble.

Think of two shops that share the same product page. Shop one wants to see only its own clicks. Shop two wants the link to expire on Sunday, or wants to delete it. If they share one code, the action of one customer changes the link of the other. So the link belongs to an owner, not to the address.

Some people say: take a hash of the long address and use the first seven characters. Then the same address gives the same code. But a hash that is cut so short can be equal for two different addresses, so I still need a collision check.

Also, to find duplicates I need an index on long addresses, and I pay for it on every write.

What I would offer is reuse inside one account: "You already have a link for this address. Use it again?"

### Many people say
"Yes, the same address gives the same code, so we save storage." It is tidy, and developers don't like doubles. But one row is only some hundred bytes, so the saving is small. The candidate thinks about data, while the question is about people: who may change, stop or count this link?

### Follow-up

Someone uses our service to hide links to a fraud page. How do we protect people?

### Follow-up answer

I check new links against a list of known bad sites, and I check again later, because a page can turn bad after some days. Each link has a status. When it is blocked, we purge the caches and show a warning page. I also limit how many links one account can create.

## Tips

- Do the arithmetic aloud and round it hard. The interviewer wants the size, not the exact number.
- When you name two options, always finish with the one you choose and one reason.
- Keep one design for the whole session, and say which part you change when a new problem comes.
