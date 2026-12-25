---
title: Small JavaScript bugs, big lessons
topic: Frontend
level: Junior
minutes: 25
interviewer: Karan
role: Frontend developer
read: react-how-it-works, ng-mental-model, react-state
summary: Five real bugs about waiting, copying, "this" and comparing, and what they teach about JavaScript.
---

## Intro

Hi, I am Karan, a frontend developer. I will not ask you for definitions today. I will tell you about five small bugs from real pages, and you tell me what happened. Please think aloud, because I want to hear how you search.

## Q1 · A cinema page shows a spinner and then calculates free seats for two seconds. The code that shows the spinner comes first, but nobody ever sees it. Why?

seconds: 90

### Points

- JavaScript and drawing the page share one main thread
- The browser can only draw after the running code has finished
- Clicks and typing also wait during these two seconds
- Waiting for a finished promise does not give time to draw
- Splits the work into small parts, or moves it to a worker

### Good answer

The spinner is in the page, but the browser never gets the time to draw it. JavaScript and drawing share one main thread. The code changes the page, and then the calculation starts at once. The browser can draw only when the running code is finished. At that moment the spinner is already removed again. Clicks and typing also wait for these two seconds.

One thing surprises many people. An "await" on a promise that is already finished does not help. This code continues before the browser draws. I must really give the thread back, for example with a timer.

So I split the work. I calculate five hundred seats, give the thread back with a short timer, and then do the next five hundred. Now the spinner moves and the page answers. The price is a little more total time and more code. And first I ask why it needs two seconds. Maybe the server should send the result.

### Many people say

"JavaScript is asynchronous, so I make the function async." But the word async doesn't move work to another thread. The calculation inside still blocks the page. The candidate mixes waiting for something with working on something.

### Follow-up

Now the hall plan is much bigger, and the calculation takes twenty seconds. What do you change?

### Follow-up answer

I move it to a web worker, a second thread in the browser. The page stays free and can show progress. A worker can't touch the page itself, so it sends the result back as a message. That data is normally copied, so I send only what is needed. I also add a cancel button.

## Q2 · A school page saves ten students. It uses forEach with an async function and "await" inside. The message "All saved" appears at once, but two students are missing. What is wrong?

seconds: 120

### Points

- forEach does not wait for the promises of its function
- So the message comes before the saves are finished
- Errors of the two students are not caught by our code
- Uses for-of with await to save one after the other
- Uses Promise.all to save together and wait for all

### Good answer

The await is in the wrong place to help us. It stops only the small function inside. forEach calls this function ten times, gets ten promises, and throws them away. So the next line, "All saved", runs at once.

The second problem is worse. Two saves failed, but nobody was listening. A try-catch around forEach doesn't catch these errors, because they happen later. So the user sees a success message, and the data is lost.

I have two repairs. With a for-of loop and await, the students are saved one after the other. It is slower, but it is simple and keeps the order. With map and Promise.all, I start all ten together and wait for all. For ten students that is fine. For a thousand, I would not start all at once. I would use small groups, or one request that sends the whole list.

And the message comes only after the await, inside a try-catch.

### Many people say

"I add a setTimeout of one second before the message." Then it looks right on a fast network. On a slow one, the message is still wrong, and the two failed students are still hidden.

### Follow-up

One student has a wrong birth date, the other nine are fine. What does Promise.all do, and is it what you want?

### Follow-up answer

Promise.all fails at the first error, but it does not stop the other nine. They may be saved, and I don't know it. Here I use Promise.allSettled. It waits for all and gives me a result for each one. Then I can say: "Nine are saved. Please check the birth date of one student."

## Q3 · In a bank form, we copy the customer with three dots, the spread syntax. We change the city in the copy, and the original city changes too. The developer says, "But I made a copy!" What do you explain?

seconds: 120

### Points

- Spread copies only the first level of the object
- The address inside is still the same shared object
- Repairs it by copying the address too, on the way down
- structuredClone makes a full copy, but fails with functions
- The JSON way changes dates to text and loses undefined values

### Good answer

The developer made a copy, but only of the first level. The customer has a name and an address. The name is a simple value, so it is really copied. The address is an object, and only the reference is copied, a kind of pointer. So both customers point to the same address.

For a small change I copy the way down to the value. I make a new customer, inside it a new address, and in there the new city. Everything else stays shared, and that is fine if nobody changes it.

If I need a completely separate copy, I use structuredClone. It keeps dates as dates. But it throws an error if there is a function inside, and an object of a class loses its methods.

I avoid the old way with JSON text. It changes a date to a text, and fields with undefined disappear. In a bank form, this can hide for weeks.

### Many people say

"Use JSON.stringify and JSON.parse, that is a real deep copy." It works for simple data. But dates become text and some fields disappear without any error. A good answer knows this limit, or uses structuredClone.

### Follow-up

Then we could simply make a full copy before every change. The object holds ten thousand rows. What do you think?

### Follow-up answer

No. It costs time and memory at each key press. And there is a second problem. After a full copy, every row is a new object, so React or Angular thinks that every row has changed. If I copy only the changed row and the list, all other rows keep their reference and can be skipped.

## Q4 · A shop page works when the code calls cart dot save directly. When we give cart dot save to a timer, the items inside are suddenly undefined. It is the same function. How can that be?

seconds: 90

### Points

- "this" depends on how a function is called, not where it is written
- With cart dot save(), "this" is the cart
- The timer gets only the function, without the cart
- An arrow function around the call repairs it
- Another way is bind, which fixes "this" for good

### Good answer

It is the same function, but it is called in another way. In a normal function, "this" is decided at the moment of the call. When I write cart dot save with brackets, the part before the dot becomes "this". So "this" is the cart, and the items are there.

When I give cart dot save to a timer without brackets, I give away only the function. The connection to the cart is lost. Later the timer calls it alone, and "this" is something else. So this dot items is undefined.

The simple repair is an arrow function: the timer gets a small function that calls cart dot save. Now the dot is back. The arrow function remembers the variable "cart" from the place where it was written. This is called a closure.

I can also use bind, which makes a new function with a fixed "this". I prefer the arrow function, because everybody can read it. The same bug comes with click handlers and with promises.

### Many people say

"'this' is always the object where the function is written." That is true for many other languages, for example C#. In JavaScript the call decides. So this answer cannot explain why the same function works once and fails once.

### Follow-up

We use bind when we add a scroll listener, and bind again when we remove it. But after leaving the page, the old listener still runs. Why?

### Follow-up answer

Each bind makes a new function. So we ask the browser to remove a function that was never added, and it does nothing, without an error. I call bind once, keep the result in a variable, and use this variable to add and to remove. The same is true for arrow functions.

## Q5 · A colleague says, "I always use three equals signs, so comparing is safe in JavaScript." Where can they still get a surprise?

seconds: 120

### Points

- Three equals signs avoid the automatic change of types
- Two objects with the same content are still not equal
- Two date objects of the same moment are not equal
- 0.1 plus 0.2 is not exactly 0.3
- NaN is not equal to itself, so it uses Number.isNaN

### Good answer

Three equals signs are a good rule, and I use them too. They stop the automatic type change, where the text "0" and the number 0 are suddenly equal. But that is only one kind of surprise.

The biggest one is objects. Two objects with the same content are not equal, because JavaScript compares the reference: is it the same object? The same is true for arrays and dates. So "is the selected date equal to today" is false, even when both show the same moment. I compare getTime of both dates.

The second is decimal numbers. 0.1 plus 0.2 is a very little more than 0.3. For money I calculate in the smallest unit, for example paise, as whole numbers.

The third is NaN, "not a number". It comes when a text can't be changed to a number. It is not equal to itself, so I check it with Number.isNaN.

So I always ask: do I compare the same thing, or the same content?

### Many people say

"Yes, with three equals signs nothing can happen. Only two equals signs are dangerous." This is a rule learned by heart. The next bug comes when the person compares two dates or two objects, and the "if" is never true.

### Follow-up

A user wants to add a product that is already in the cart. How do you check it, when the product comes fresh from the server?

### Follow-up answer

The fresh product is a new object, so includes will not find it. I compare the id, for example with "some": is there an item with this product id? If size or colour matters, these belong to the check too. I don't compare the whole content, because the price may have changed since yesterday.

## Tips

- Say what the user sees, then the reason, then the repair. This order is easy to follow.
- If you don't know the reason, say how you would find it: a breakpoint, a log line, a smaller example.
- For each repair, name one case where you would do it in another way.
