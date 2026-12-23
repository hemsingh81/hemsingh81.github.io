---
title: Modern Angular, from signals to a fast screen
topic: Frontend
level: Senior
minutes: 25
interviewer: Pooja
role: Frontend developer
read: ng-signals, ng-change-detection, ng-rxjs, ng-interview-tier2
summary: Signals, OnPush, RxJS and a slow list. Shows if you know why the screen updates, not only how to write it.
---

## Intro

Hi, I am Pooja, and I build the frontend here. We moved a large application to modern Angular last year, so I will ask about things we really met. Please think aloud, and tell me when you are not sure.

## Q1 · We already had RxJS in Angular. So why did Angular add signals?

seconds: 90

### Points

- Says a signal is a value that knows who reads it
- Says signals tell Angular exactly which views need an update
- Compares with Zone.js, which only says that something may have changed
- Says a signal always has a current value, read without subscribing
- Says RxJS stays the better tool for events over time

### Good answer

Because the two solve different problems. A signal is a value that knows who reads it. When it changes, Angular knows which views use it, and only those need an update. Before signals, Angular used Zone.js. Zone.js only tells Angular that something happened, like a click or a timer. It does not say what changed, so Angular had to check many components.

A signal is also simpler for state. It always has a current value. I read it like a function call, and there is no subscription to clean up. With computed I get a value that follows from other signals, and it is remembered until they change.

RxJS is still better for events over time: typing in a search box, a web socket, cancelling an old request. For example, in a cart I keep the items in a signal and the total in a computed. But the product search stays in RxJS. At the border I use toSignal.

### Many people say
"Signals are the new way, and they replace RxJS." They do replace many subjects that only held a value. But a signal holds only the value now. To wait until the user stops typing, or to cancel a request, we need something more: RxJS or, in new versions, the resource API. Without them, a team builds this by hand.

### Follow-up

Can an Angular application run without Zone.js today?

### Follow-up answer

Yes, that is called zoneless. In new Angular versions it is the default for new projects, so check the docs of your version. Then Angular updates the screen when a signal used in a template changes, a template event fires, or something calls markForCheck, as the async pipe does. Old code that changes a plain field in a timer will not update the screen.

## Q2 · A parent adds an item to an array, and the OnPush child does not show it. Why?

seconds: 90

### Points

- Says OnPush compares the input by reference, not by content
- Says push changes the same array, so the reference stays equal
- Names other things that make an OnPush component check again
- Fixes it with a new array instead of changing the old one
- Warns that a signal holding an array has the same problem

### Good answer

Because the array is still the same object. An OnPush child is checked when an input gets a new reference. The parent used push, so the content changed but the reference did not. Angular compares old and new, sees the same array, and skips the child.

There are other things that make an OnPush component check again. An event in its own template, an async pipe that gets a new value, or a signal read in its template that changes. That is why this bug sometimes hides: the user clicks inside the child, and suddenly the item appears.

The fix is to make a new array: the old items plus the new one. I don't call detectChanges to repair it, because that hides the real mistake.

With signals the rule is the same. If I update a signal and return the same array, the signal thinks nothing changed. So I always return a new array there too.

### Many people say
"OnPush has a problem with arrays, so I switch it off for this child." The item appears, and the bug looks solved. But OnPush does the same with every object, not only with arrays. The parent still changes data that others also hold, so the next OnPush component will show the same bug.

### Follow-up

Is copying the array not slow, if it is large?

### Follow-up answer

Usually not. Copying a few thousand references takes very little time compared with updating the page. If the list is really huge or changes many times per second, I would measure first. Then I can collect changes and update the list a few times per second, or show only one part of it.

## Q3 · The user types fast in a search box, and sometimes old results replace the new ones. How do you build it correctly?

seconds: 120

### Points

- Explains that answers can come back in another order
- Uses switchMap to drop the old request when a new one starts
- Uses debounceTime and distinctUntilChanged to send fewer requests
- Puts catchError inside the inner request, so the stream stays alive
- Says when switchMap is wrong, for example when saving data

### Good answer

The problem is that requests don't come back in the order we sent them. The user types "sho", then "shoes". If the first answer is slower, it arrives last and replaces the right one.

I would make a stream from the input. First debounceTime, about 300 milliseconds, so we wait until the user stops typing. Then distinctUntilChanged, so the same text is not sent twice. Then switchMap, which calls the server. When a new text comes, switchMap unsubscribes from the old request, and HttpClient cancels it. So an old answer can never win.

One detail is important. I put catchError inside switchMap, on the inner request. If I put it outside, one failed request ends the whole stream, and the search box is dead until the page is loaded again.

At the end I use toSignal for the template. But I would not use switchMap for saving. There, cancelling the old call can lose data. For saves I use concatMap, or exhaustMap for a submit button.

### Many people say
"I add debounceTime, then there is only one request." Debounce is useful, and the bug becomes rare. But a user can stop, wait a second and type again, and then two requests are on the way. Now the bug is harder to find: it works in our office, and fails for a customer with a slow network.

### Follow-up

Why exhaustMap for a submit button?

### Follow-up answer

exhaustMap ignores new clicks while the first request is still running. So a double click sends only one request. But this is only protection in the browser. A page reload or a network retry can still send it twice, so the server also needs its own check, for example an idempotency key, a unique number per action.

## Q4 · Our orders page shows five thousand rows. When the user types in the filter, the page freezes. What do you do?

seconds: 150

### Points

- Measures first with Angular DevTools and the browser performance tool
- Separates time in our JavaScript from time for drawing the page
- Shows fewer rows, with virtual scrolling or pages
- Uses track with a stable id in the loop
- Replaces function calls in the template with computed or a pure pipe
- Measures again and gives the result as a number

### Good answer

First I measure, because I don't want to guess. I record one key press in the browser performance tool, and I look at the profiler in Angular DevTools. Is the time in our JavaScript, or in layout and drawing?

With five thousand rows, the page probably has far too many elements. So the biggest step is to show fewer. I use virtual scrolling from the Angular CDK, which only creates the rows the user can see. Pages are also fine.

Then I check the loop. It must track by the order id, so Angular reuses rows and does not build them again. Then I look for function calls in the template, like formatting a price. They run again at every check. I move them to a computed or a pure pipe. And I debounce the filter.

Then I measure again. For example, in one project one key press went from 900 milliseconds to about 40. If the list grows more, I move the filter to the server.

### Many people say
"I set OnPush and use track in the loop." Both are good habits, and track helps when the list changes. But the page still holds five thousand rows, and the browser must calculate the place of each one. People who name tools before they measure can work for days in the wrong place.

### Follow-up

Virtual scrolling is in, but users complain that the browser search does not find an order. What now?

### Follow-up answer

That is a real cost of virtual scrolling: rows outside the screen are not in the page. I would give a good search box in our own page, and say clearly how many orders match. Screen readers also need care here. If this is important for users, pages with fifty rows may be the better choice.

## Q5 · When the user picks another country, the selected city must be cleared. Would you write an effect for that?

seconds: 120

### Points

- Says no, an effect is not the right tool to copy state
- Explains that effects run later, so wrong state can exist shortly
- Uses linkedSignal, which resets when its source changes and stays writable
- Says computed alone is not enough, because the user must write the value
- Says effects are for the world outside, like storage or a chart

### Good answer

No, I would not. It works in a demo, but it is the wrong tool. An effect does not run at once. It runs a little later. So for a short time we have the new country with the old city, and other code can read this wrong pair. Also, when effects write signals that start other effects, it becomes very hard to follow.

The city depends on the country, but the user can also change it. So computed alone is not enough, because it is read-only. The right tool is linkedSignal. Its source is the country. When the country changes, the city goes back to empty. Between changes, the user can set it like a normal signal.

I keep effects for the world outside of Angular state: writing to local storage, sending an analytics event, or updating a chart library. My simple rule is this: if an effect only sets another signal, I stop and look for computed or linkedSignal.

### Many people say
"Yes, an effect is made for this: when one signal changes, I do something." It sounds natural, because we'd describe the rule in the same way. But think of a saved address that is loaded into the form. Country and city are set together, then the effect runs and clears the correct city.

### Follow-up

Is there a simple way if our Angular version does not have linkedSignal?

### Follow-up answer

Yes. I write one method, for example changeCountry, that sets the country and clears the city together. Everybody uses this method, and the signals are read-only from outside. It is clear and easy to test. The weak point is that someone can add a second place that sets the country, so I keep it in one service.

## Tips

- Say why the screen updates before you say which function you would use.
- Angular changes fast. It is fine to say "in our version it was like this, I would check the current docs".
- For a slow page, always start with a measurement and end with a number.
