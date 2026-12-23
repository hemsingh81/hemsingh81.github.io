---
title: Streams, signals and lost clicks
topic: Frontend
level: Senior
minutes: 25
interviewer: Pooja
role: Frontend developer
read: ng-rxjs, ng-signals
summary: Choose the right operator, share a stream, survive errors, find leaks, and know where signals end.
---

## Intro

Hello, I am Pooja. I build Angular apps, and most of our strange bugs lived in streams. So I brought five of them. Tell me first what you think happens, and then what you would change.

## Q1 · In our warehouse app, every scanned box sends a save request. We used switchMap. On busy days some boxes are missing, and nobody can see a rule in it. Which operator do you choose, and why?

seconds: 120

### Points

- switchMap leaves the running request when a new box comes
- The server may already have saved it, so the loss looks random
- Boxes are independent, so mergeMap is right here
- Limits how many requests run at the same time
- Uses concatMap when the order of the saves matters

### Good answer

I choose mergeMap with a limit, because each box counts and the boxes don't depend on each other.

switchMap means: only the newest one is important. When a new box is scanned, it unsubscribes from the running request, and the browser cancels it. That is good for a search, but bad for a save.

And it explains why the loss looks random. Cancelling happens in the browser. Sometimes the server has already received the request and saves the box anyway. So some boxes are there and some are not. Nobody can see a clear rule.

mergeMap lets all requests run. I give it a limit, for example four at a time, so a fast worker doesn't fill the network. The others wait in a queue in memory. If the page is closed, this queue is lost. So for a real warehouse I also keep the scans on the device until the server has confirmed them.

If the order is important, I use concatMap, one after the other. It is safe but slower.

### Many people say

"switchMap is best practice for HTTP calls in Angular." It is best for reading, when only the last answer counts. For saving, it silently throws work away. The question to ask is: may I lose the earlier one?

### Follow-up

Now a worker can scan the same box twice, to correct the weight. The second weight must win. Is mergeMap still fine?

### Follow-up answer

No. With mergeMap, the first save can finish last, and the old weight wins. I group the stream by box number with groupBy, and use concatMap inside each group. So one box is saved in order, and different boxes still run together. A version number in the request also helps the server to refuse an old value.

## Q2 · Three parts of a hospital screen use the same patient stream from one service. In the network tab we see three equal requests. Why, and how do you make it one?

seconds: 120

### Points

- An HttpClient stream is cold: each subscriber starts a new request
- The async pipe is also a subscriber, so three pipes count
- Shares it with shareReplay and a buffer of one
- Sets refCount to true, so it stops when nobody listens
- Decides how long the shared patient data may live

### Good answer

A stream from HttpClient is cold. It is only a recipe. Each subscriber starts the recipe again. We have three async pipes, so we get three subscribers and three requests.

I put shareReplay in the service, with a buffer of one. The first subscriber starts the request. The others get the same result, also when they come later.

I always write refCount true. Then the source stops when the last subscriber leaves. Without it, a source that never ends goes on in the background, even when no screen uses it. For one HTTP call it makes little difference, because the call ends by itself. For a timer or a socket it is a leak.

The price is that shared data gets old. The replay gives the same patient until somebody loads again. In a hospital that is dangerous. So I decide it clearly: reload when the patient changes, and after each save.

A signal in the service is also a good way.

### Many people say

"I load the patient in the parent and pass it down." This can be right for a small screen, and it gives one request. But the candidate doesn't say why there were three. The next person who adds an async pipe gets a fourth.

### Follow-up

The patient now refreshes every thirty seconds. The nurse leaves the screen, but the requests continue all night. What did we do wrong?

### Follow-up answer

Probably shareReplay is used with only the number one, so refCount is false. It keeps its subscription to the timer, and a timer never ends. With refCount true, the last part of the screen leaves, the count goes to zero, and the timer stops. I check it in the network tab after leaving the page.

## Q3 · A farm market shows live prices from a web socket. One message was broken this morning. Since then the screen shows the same price, with no error. What happened, and what do you build differently?

seconds: 150

### Points

- An error ends the stream, and no more values come
- The screen keeps the last value, so nobody sees the problem
- Checks each message and skips a bad one, with a log entry
- Reconnects with a delay only when the connection is broken
- Shows the age of the price on the screen

### Good answer

A stream can have only one error. After it, the stream is finished. Our code that reads the message threw an error, the stream ended, and the last price stayed on the screen. An old price that looks live is worse than an error message, because a farmer may sell with it.

I separate two kinds of trouble. One bad message is not a broken connection. So I check each message in a small function. If it is bad, I write a log entry, skip it, and the stream goes on.

If the connection itself breaks, I use retry with a delay that grows. retry subscribes again, so a new connection opens.

And I show the truth to the user. Next to the price, I show "from 10:42". If the price is older than one minute, it turns grey with a clear text.

The small price is that skipped messages can hide a bigger fault. So I count them and get an alert.

### Many people say

"I add catchError and return an empty stream." Then the red error in the console is gone. But the stream is still finished, and the old price is still on the screen. The fault is now only better hidden.

### Follow-up

The next day the connection is open and there is no error, but no message has come for two minutes. How do you notice that?

### Follow-up answer

Silence can mean "no change" or "dead". So the server sends a small sign of life, for example every fifteen seconds. In the client, the timeout operator raises an error when nothing comes for forty seconds, and then retry connects again. Without this signal, the client can't know the difference.

## Q4 · After one hour in our office app, each click on Refresh sends four requests and the pages get slow. After a reload it is fine again. How do you find it and stop it?

seconds: 120

### Points

- Old components still listen, although their pages are closed
- They subscribe to something that lives longer, like a service
- Opens and closes one page several times and counts the requests
- Uses the async pipe, toSignal or takeUntilDestroyed
- takeUntilDestroyed belongs at the end of the operator chain

### Good answer

It looks like a leak. The user opened the orders page four times. Each time, the component subscribed to a refresh stream in a service. The service lives as long as the app, so the old subscriptions stay.

To prove it, I open and close the page five times, open it once more and press Refresh. If I see six requests, I have it. A memory snapshot also shows the old components.

The best repair is not to subscribe by hand. The async pipe and toSignal clean up by themselves. If I need subscribe, I add takeUntilDestroyed.

Its place is important. It should be last, just before subscribe. If switchMap comes after it, the outer stream ends, but an inner stream that already runs can live on.

And a single HTTP request ends by itself, so it is not this kind of leak. But its answer can still arrive after the page is closed, and then do something, for example open a message.

### Many people say

"Angular cleans up subscriptions when the component is destroyed." It does it for the async pipe, because the pipe does the work. A normal subscribe stays until the source ends or somebody stops it. This belief is the reason for most of these leaks.

### Follow-up

We find three hundred places with subscribe in the code. You have two days. Where do you start?

### Follow-up answer

I don't touch all of them. First I look for sources that never end: subjects in services, timers, router events, sockets and form changes. Then I take the pages that people open most often. Single HTTP calls come last. And I add a lint rule for new code, so the number can't grow again.

## Q5 · A teammate says, "We have signals now, so let us delete RxJS." Our app has a cart, a big form and a live stream of bus door alarms. What do you say?

seconds: 150

### Points

- Signals are very good for state: the value now
- A signal keeps only the newest value, not every event
- Fast alarms could be lost if they go through a signal
- Keeps RxJS for events, time, retry and cancelling
- Turns the stream into a signal at the border to the screen

### Good answer

I agree for one half only.

The cart is state. I want to know what is in it now. A signal for the items and a computed for the total is simple and has nothing to clean up. For most of the form it is the same.

The door alarms are events. Each one counts. And here is the trap. A signal holds only the current value. If three alarms arrive quickly, one after the other, an effect may run only once and see only the last alarm. Two buses disappear, and there is no error.

So the alarms stay in RxJS. There I can also collect them, wait, retry and cancel. In the end, I collect them into a list, and this list becomes a signal with toSignal. The template reads only signals.

My rule is: "What is it now?" is a signal. "What happened, and when?" is a stream. The price is that the team must know both.

### Many people say

"Yes, signals are the future and RxJS is old." Signals are the better tool for state in the screen. But they don't replace streams of events. The candidate repeats news and has not looked at the three cases.

### Follow-up

We use toSignal for the alarm list. Then the stream gets an error. What does the user see?

### Follow-up answer

toSignal gives the error to whoever reads the signal. So the template reads it, and the error is thrown there, during the update of the screen. A part of the page can stop working. So I handle errors before toSignal: I turn them into a normal value, for example a state "connection lost", and the template shows it.

## Tips

- For each operator, say what happens to the earlier request. This is what the interviewer wants to hear.
- Ask about every stream: when does it end, and who stops it?
- Use the two words "state" and "event". They make the choice between signals and RxJS easy to explain.
