---
title: Ninety-eight points, but still slow
topic: Frontend
level: Senior
minutes: 25
interviewer: Pooja
role: Frontend developer
read: react-performance, ng-ssr, ng-change-detection
summary: Test data against real users, a late main picture, a page that jumps, a button that doesn't answer and a small script with a big price.
---

## Intro

Hello, I am Pooja. I work on the speed of our web pages, for people with cheap phones and weak networks. I will describe five things that we really saw on screens. Tell me where you would look, and why there.

## Q1 · A laboratory tool gives our page 98 points. But in the data from real visitors, one in four waits more than five seconds for the main content. Why do the two not agree?

seconds: 120

### Points

- The laboratory is one device, one network and one empty visit
- Real visitors have weaker phones, networks and more scripts
- The test often sees another page: no login, no cookie window
- Decides with real user data, and uses the laboratory to search
- Splits real data by device, country and page type

### Good answer

Both are right, but they measure different things. We call them lab data and field data. The laboratory loads one page, on one simulated phone, from one place. Real visitors come with old phones, in trains, with other apps open.

There is another reason that people forget. The test often sees another page than the user. It is not logged in, it has an empty cart, it never presses "accept" in the cookie window. After this click, perhaps twenty scripts start. The laboratory never sees them.

So real user data tells me if we have a problem, and where. I split it: phone or computer, country, page type, first or second visit.

Then I use the laboratory to find the reason. I copy this situation: slow phone, logged in, cookies accepted. Now the number is bad there too, and I can repair it and measure again.

I would also use the laboratory in the pipeline, to catch a big step back before the release. But the goal is the waiting time of real people, not 98 points.

### Many people say

"Real user data is not exact, there are too many different devices." But these different devices are our customers. A clean number from one simulated phone is easier to compare, and it can still be the wrong number to believe.

### Follow-up

You repaired the page yesterday, and your own test is good. But the public report from the browser company still shows bad values. What do you tell the team?

### Follow-up answer

I tell them to wait and not to change more things. Such public reports collect visits over several weeks, about 28 days in the Chrome report, so a good day changes the number only a little. For a quick answer, we measure real visitors ourselves and compare the days before and after the release.

## Q2 · The big picture on our hotel page appears after four seconds. But the download of the file takes only half a second. Where did the other time go?

seconds: 120

### Points

- Splits the four seconds into parts before changing anything
- The server may be slow with the first HTML
- The browser may find the picture very late
- A picture set by JavaScript or CSS is found late
- The main picture must not use lazy loading

### Good answer

Most people make the file smaller. Here this can save only a part of half a second. So first I split the four seconds.

One: how long until the HTML arrives? Two: how long until the browser starts the picture? Three: the download. Four: how long from the finished file until it is on the screen? The network view shows me all four.

Normally the big part is number two. The browser reads the HTML and looks early for pictures. If our picture is put in by JavaScript, or it is a background in a CSS file, the browser can't see it early. It finds it only after the script or the CSS has arrived.

The second classic mistake is lazy loading on all pictures. For the main picture this is wrong. The browser waits until it knows the layout.

So the picture goes into the HTML as a normal image, without lazy, and with high priority. If number four is big, something hides the page, for example a test script or a slow fade-in.

### Many people say

"I change the picture to a modern format and make it smaller." This is good work and helps weak networks. But the question gave the number: the download is half a second. The other three and a half seconds stay.

### Follow-up

It worked so well that the team now gives high priority to all twelve pictures on the page. What happens?

### Follow-up answer

If everything is important, nothing is important. The twelve pictures share the same network, so the main one gets slower again. They can also take time from the CSS and the fonts. I give high priority to one picture, the biggest in the first view. The pictures below stay lazy.

## Q3 · Usha reads a news page and wants to tap "Read more". The page jumps, and she taps an advertisement. How do you find the reason, and how do you stop the jump?

seconds: 120

### Points

- Something without a reserved place arrived late above the button
- Records the loading on a slow network and looks for shifts
- Gives pictures and videos a width and height
- Reserves a place for the advertisement before it comes
- New content comes below, or only after a tap

### Good answer

Something came late and pushed the text down. Typical things are a picture without a size, an advertisement, a cookie bar at the top, or a new font with wider letters.

On my fast computer I don't see it. So I use a slow network in the browser tools and record the loading. The tool shows each jump and which element moved. The one that moved is the victim. I look for what appeared above it.

Then I reserve the place. Pictures get width and height, so the browser knows the shape before the file comes. The advertisement gets a box with a fixed minimum height. The cookie bar lies over the page at the bottom and pushes nothing. "New articles" appear as a small button, and the user decides.

One thing about the measured value: a jump directly after a tap is not counted, because the user expects a change there. So a good number is not the full truth.

### Many people say

"I show a loading spinner until everything is ready." Then nothing jumps, true. But now Usha waits some seconds in front of an empty page, only because one advertisement is slow. We changed one bad thing for another.

### Follow-up

The advertisement partner says, "The height can be 100 or 300 pixels. We know it only at the end." What do you do?

### Follow-up answer

I look at our data: which height comes most often? I reserve this one. If the advertisement is smaller, some empty space stays, and that is better than a jump. If bigger ones are important for the business, they go to a place where they push nothing, for example at the side or at the end of the article.

## Q4 · On a phone, a customer taps "Add to cart", and for almost a second nothing happens. The server needs only one hundred milliseconds. Where do you look?

seconds: 150

### Points

- Looks at the phone: its main thread is busy
- Time before our code starts, because other code runs
- Time inside our own click code, for example tracking
- Time to calculate and draw the new screen
- Shows a reaction first, and does the rest after it

### Good answer

The customer should see a sign directly after the tap, before any answer comes. So I look at the phone, not at the server.

Three things can take time. The tap waits, because another script runs on the main thread. Our own click code is slow. Or the new screen needs long to calculate and draw.

I record one tap in the browser tools, with a slowed processor. I often find something like this: the click code first writes three tracking events and calculates all prices. The button changes only at the end.

I turn the order around. First the button shows "Adding", and then I give the browser the time to draw. After that comes the cart, and tracking at the very end.

If a render is the slow part, I check what changes. A new number on the cart icon should not render three hundred products.

The measure for this is INP: the time from the tap to the next picture on the screen. It doesn't include the wait for the server.

### Many people say

"I make the API faster or put a cache in front of it." The API needs only a tenth of a second. Even with zero, the customer still waits almost a second, because the phone is busy with our own scripts.

### Follow-up

The data shows one more thing: this happens only in the first five seconds after the page opens. Later the button is fast. What does it tell you?

### Follow-up answer

Then the click code is probably fine. In the first seconds the phone is busy starting the page: running our bundle, hydration and outside scripts. The button is visible, but nobody is free to answer. So I send less JavaScript at the start, make this button ready first, and start the other scripts later.

## Q5 · Marketing wants to add a small script that shows different headlines to visitors, to see which one sells more. "It is only thirty kilobytes, and we load it async, so it costs nothing." What do you answer?

seconds: 120

### Points

- Size is not the price, running it on the phone is
- Async only means that the download does not block the page
- Such tools often hide the page until they are ready
- It can load more scripts that nobody checked
- Measures with and without it, then the business decides

### Good answer

I would not say no at once, because the test can be worth a lot. But "costs nothing" is not true.

Async helps only with the download. When the file is there, it runs on the main thread, and in this time taps wait. A small file can also do a lot of work, or load ten other files.

For this kind of tool there is a special price. It changes the headline. So that visitors don't see the old headline first, it often hides the page until it is ready. So everybody waits in front of a white page. I would look for this first.

And it is code from another company, which can read our page. So not on the payment page.

So I offer two ways. We choose the headline on our server, and the page comes ready. Or we try the script for two weeks on one page type, with half of the visitors, and compare the speed and the sales.

Each such script also gets an owner and an end date.

### Many people say

"No, scripts from outside are bad for performance." It may be right, but marketing will ask somebody else, and the script comes in by another way. A good answer gives numbers and a second possibility.

### Follow-up

The script is live. One evening the company behind it has an outage and its server doesn't answer. What do our visitors see?

### Follow-up answer

It depends on how we built it in. With async, the page loads normally. But if the page is hidden until the script is ready, visitors see white until a time limit ends, often some seconds. So I test this case: I block their address in the browser and look. The limit must be short, and the page must appear anyway.

## Tips

- Split a waiting time into parts before you repair anything. Then name the biggest part.
- Say which data you believe: real visitors to find the problem, the laboratory to find the reason.
- Always say which phone you test on. A fast laptop hides nearly all of these faults.
