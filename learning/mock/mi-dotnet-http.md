---
title: Status 200, but nothing arrived
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Vivek
role: Integration developer
read: net-http-resilience
summary: The right life of an HttpClient, a server that calls an old address, waiting times that add up, big downloads and a silent redirect.
---

## Intro

Hi, I am Vivek, and most of my days are about calling other people's services. The code for one call is a single line. Around this line, a lot can go wrong. I have five true-to-life cases, and I would like to hear how you search.

## Q1 · In a review, each call to the weather service creates a new HttpClient inside a using block. The developer says: it is disposable, so this is the clean way. What do you answer?

seconds: 90

### Points

- Normally right, but HttpClient is an exception
- Each new client opens a new connection
- Closed connections still keep a port busy for some time
- With much traffic, the machine runs out of ports
- Takes clients from IHttpClientFactory, or shares one

### Good answer

I would say: your rule is good, and this class is the famous exception.

The expensive part is not the HttpClient. It's the handler inside, which owns the connections. A new client brings a new handler, so each call opens a new connection, with name lookup and encryption, and then closes it. That's slow, and the other side has more work too.

The bigger problem comes later. After closing, the operating system keeps the port reserved for a while, often about a minute. With five calls per second nobody sees it. With hundreds per second, we run out of ports. Then calls fail with socket errors, and the CPU is almost sleeping.

So I let IHttpClientFactory give me the client. The factory keeps the handlers and uses them again, and it's one place for the address, headers and timeouts. I can still dispose the client from the factory, that does no harm.

One shared client for the whole app is also fine, if I limit the life of its connections.

### Many people say

"Make it static, and the problem is solved." The ports are fine then. But a client that lives forever can hold on to an old connection when the other side moves to a new address. We need both: use connections again, and renew them sometimes.

### Follow-up

This code runs only in a small tool that makes ten calls every night. Do you still ask for a change?

### Follow-up answer

I explain it, but I don't block the pull request. Ten connections per night hurt nobody. Still, one client outside the loop is one line less and quicker, so I'd suggest it. I save my strong words for the services with real traffic.

## Q2 · A partner moved its service to a new address. Four of our five servers changed over in minutes. The fifth, our busiest one, still called the old address two days later. Same code everywhere. Why?

seconds: 120

### Points

- The name is looked up only when a connection opens
- A busy server keeps its connection always open
- The quiet servers closed idle ones and looked up again
- Sets a maximum life for connections, for example five minutes
- For the moment, a restart of this server helps

### Good answer

The word "busiest" is the key for me.

Our code calls a name, not an address. The name is looked up when a new connection is opened, and only then. After that, the connection is used again and again.

On the four quiet servers, connections had pauses. An idle connection is closed after a short time. The next call opens a new one, asks DNS again and gets the new address. On the busy server there was never a pause. So the same connection stayed open for two days, to the old address. And the partner had left the old server running, so nothing broke the connection.

Right now, I restart this one server. That's enough for today.

In the code, I set a maximum life for pooled connections, for example five minutes. When it is over, the connection closes after its current call, and the next one looks up the name. IHttpClientFactory does something similar: it changes its handlers from time to time.

The price is one new connection every few minutes. That's nothing.

### Many people say

"The DNS cache on this server is broken, clear it." The cache may be perfect. Nobody asked it, because no new connection was opened. A quick test shows it: a lookup on the server gives the new address, while our process still talks to the old one.

### Follow-up

We already use IHttpClientFactory, and it still happens in one service. What could be the reason?

### Follow-up answer

Perhaps a singleton took a client in its constructor and keeps it forever. Then the factory can't change the handler inside it. A typed client in a singleton is the usual case. I either ask the factory for a client at each use, or I set the maximum life of the connections directly on the handler.

## Q3 · The checkout page waits ten seconds for a delivery price. Behind it, our call has five seconds per try and three more tries. What does the customer see on a bad day, and how do you set the times?

seconds: 120

### Points

- Four tries of five seconds are more than twenty seconds
- The page gives up after ten, the calls go on
- Begins with the customer's time and divides it
- One limit per try, and one limit for everything
- HttpClient's own timeout counts all tries together
- Has an answer ready when no price comes

### Good answer

The customer sees an error after ten seconds. And behind the page, our service still works for nobody. Four tries with five seconds are twenty seconds, plus the pauses between them. If the customer presses again, a second row of calls starts.

I plan from the outside to the inside. The page waits ten seconds, so my service must answer in maybe eight. Inside these eight, how long does a good call take? If it is normally 300 milliseconds, a limit of two seconds per try is generous. Then one or two repeats fit in.

So I need two limits: one for each try and one for all tries together. The standard resilience handler in .NET has both. And there's a trap. The Timeout of HttpClient itself counts everything, with all tries and pauses. If somebody sets it to five seconds, the second try hardly gets a chance.

Then I ask the business: what do we show without a price? "Delivery from 50 rupees, we confirm it later" sells more than an error page.

### Many people say

"Make the page wait thirty seconds, then all tries fit." The numbers fit then, but no customer waits thirty seconds. And each waiting request holds memory and connections, so a slow partner fills up our own service.

### Follow-up

The delivery service itself also tries three more times when it calls the parcel company. What changes?

### Follow-up answer

The tries multiply. Four from us and four from them make up to sixteen calls to a company that is already in trouble. I agree with them on one place that repeats, ideally the one nearest to the problem. We call once with a clear limit, and the delivery service decides about repeats inside this time.

## Q4 · Our service saves map files of one gigabyte from a city office. Each download fills one gigabyte of memory. After some timeouts, somebody switched the time limit off, and now a download sometimes hangs forever. What do you change?

seconds: 120

### Points

- By default, HttpClient reads the full answer into memory
- Asks to continue after the headers and reads a stream
- Copies the stream to storage in small pieces
- The normal timeout then no longer covers the body
- Adds a separate time limit for a stopped download
- Checks size or checksum before using the file

### Good answer

The normal call waits until the whole answer is in memory. For a small JSON that's fine, for one gigabyte it's not. Above two gigabytes it even fails, with the default settings.

So I tell HttpClient to come back when the headers are there. The option is called ResponseHeadersRead. Then I take the body as a stream and copy it to the storage in small pieces. Now a download needs less than a megabyte of memory, and ten can run together. I must dispose the response, or the connection stays busy.

Now the hanging. Many people just switch the normal timeout on again. But with this option, it ends with the headers. If the city's server stops in the middle of the file, my code still waits forever. So I add my own limit with a cancellation token: if no new piece arrives for thirty seconds, I stop.

After a stop, I don't want to start again from zero. If their server supports ranges, I ask only for the missing part.

At the end I compare the size, or a checksum if they give one.

### Many people say

"Give the service more memory, or download one file at a time." It keeps the service alive this week. But the next file is larger, and the hanging download is not touched at all. The file doesn't need to be in our memory at any moment.

### Follow-up

The city office now sends us a checksum, and once a month it doesn't match. What does your code do?

### Follow-up answer

It keeps the old map, marks the new file as bad and tries once more from zero. I write the new file under a temporary name and rename it only after the check, so users never see a broken one. If the second try also fails, a person gets a message, because maybe the checksum itself is wrong.

## Q5 · For three weeks, our stock service sent updates to a warehouse with POST. Every answer was status 200. But the warehouse received nothing. They had just moved from http to https. What do you suspect?

seconds: 150

### Points

- Suspects a redirect that HttpClient follows silently
- After a 301 or 302, a POST becomes a GET
- The GET without data succeeds, so we see 200
- Compares the final address and method with ours
- Repairs the address and forbids redirects for writing calls
- Checks the content of the answer, and compares stock numbers

### Good answer

I suspect a redirect.

Our settings probably still have the old http address. Their server answers "moved, please go to https". HttpClient follows this by default and tells us nothing. But here is the surprise: for the old redirect codes, 301 and 302, it changes the POST to a GET, like browsers do. Our data is not sent again. The GET finds a normal page or an empty list, and the answer is 200.

I prove it with one call on a test system. The response knows its final request. If the method there says GET, that's it.

The repair is small: the correct address. Then I switch off automatic redirects for clients that write. A 301 is then visible on the first day.

But the lesson is bigger: we believed the status alone. I want the warehouse to return a number for each accepted update, and we save it. And every night we compare the stock of both sides. Three weeks of silence is the real fault.

### Many people say

"Status 200 means that it was received, so the warehouse has lost it." It sounds fair, but 200 only says that some request was answered. Before we blame the partner, we should know which request really arrived there.

### Follow-up

Next time they answer with status 500. Does PostAsync throw an exception then?

### Follow-up answer

No. HttpClient throws when it gets no answer, for example for a lost connection or a timeout. A 500 is an answer, so the code continues. I must look at the status, or call EnsureSuccessStatusCode. If nobody does this, the update is lost and the log stays clean.

## Tips

- Say what the customer sees while your code waits. It shows that you think from the outside.
- Ask when a connection opens and when it closes. Many strange cases end there.
- Never trust the status alone for data that matters. Name one thing you compare.
