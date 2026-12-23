---
title: Modern React, and what really happens on a render
topic: Frontend
level: Senior
minutes: 25
interviewer: Karan
role: Frontend developer
read: react-how-it-works, react-effects, react-performance, react-server-components
summary: Rendering, effects, server components and a slow product page. Shows if you understand React or only use it.
---

## Intro

Hello, I am Karan, I work on our web shop. I don't want definitions from the documentation, I want to hear how you think. Take a few seconds before you answer, that is no problem.

## Q1 · I click a button that sets some state. What happens until I see the change on the screen?

seconds: 90

### Points

- Says setting state asks for a new render, it changes nothing at once
- Says React calls the component function again with the new state
- Says React compares the new result with the old one
- Says only the differences are written to the page, the commit
- Says effects normally run after the browser has drawn the page

### Good answer

Setting state does not change the screen directly. It asks React for a new render. In the running click handler, the state variable still has the old value, because every render has its own fixed copy of the state. If I set state three times in one handler, React collects them and renders once.

Then comes the render. React calls my component function again, with the new state, and also its children. The result is a description of the screen, not the screen itself. React compares it with the previous description.

Then comes the commit. React writes only the differences to the real page. The browser draws it. After that, useEffect normally runs.

So a render is not the same as a page update. For example, if a counter shows the same text again, the function ran, but nothing in the page was changed. That is why a render is often cheap, and why I measure before I worry about it.

### Many people say
"React updates the virtual DOM, and that is why it is fast." The words are known, but the steps are missing. The interviewer asked what happens after a click. This answer also can't explain a common surprise: directly after setting the state, a console log in the same handler still shows the old value.

### Follow-up

I call set count with count plus one, three times. The number goes up by only one. Why?

### Follow-up answer

All three calls use the same count from this render. If count is zero, I ask three times for the value one. To build on the latest value, I pass a function: take the previous value and add one. React runs the three functions one after the other, and the result is three.

## Q2 · I see many useEffect calls in our code. When should there be no effect?

seconds: 120

### Points

- Says an effect is for connecting to something outside React
- Says a value that follows from state is calculated during render
- Says work caused by a click belongs in the click handler
- Resets a component with a new key, not with an effect
- Uses a library or framework to load data, and explains why

### Good answer

An effect is there to connect React with something outside: a web socket, a map library, a browser event. If nothing outside is involved, I probably don't need one.

The most common mistake is state that follows from other state. For example, we have a list and a filter, and an effect stores the filtered list in a second state. This gives one extra render. I just calculate the filtered list during render.

The second case is a user action. If a click sends an order, the code belongs in the click handler. An effect doesn't know why it runs, so the order can be sent at the wrong time.

The third case is a reset. When the user opens another profile, I give the form a new key, the profile id. Then React starts with fresh state.

And for loading data I prefer a library like TanStack Query or the framework. By hand, I must solve caching, errors and answers in the wrong order myself.

### Many people say
"We need an effect every time something must happen after a state change." It feels natural, because an effect really runs then. But with five such effects, one change starts the next one, and nobody can follow the order. In many cases, the value can be calculated, or the click handler can do the work.

### Follow-up

In development my effect runs twice. Is that a bug in React?

### Follow-up answer

No, Strict Mode does it on purpose, only in development. React mounts, cleans up and mounts again, to show me effects without a correct cleanup. If running twice breaks something, I repair the cleanup, for example close the connection. I don't switch Strict Mode off, because the same problem would appear for real users later.

## Q3 · What are React Server Components, and how are they different from server-side rendering?

seconds: 120

### Points

- Says server components run only on the server or at build time
- Says their code is not sent to the browser
- Says they cannot use state, effects or click handlers
- Says server-side rendering makes the first HTML and then hydrates
- Says the two work together, and gives an example of the split

### Good answer

A server component runs only on the server, or at build time. Its code never goes to the browser. So it can read the database directly, and a big library that it uses costs the user nothing. But it can't have state, effects or click handlers, because it does not live in the browser.

Server-side rendering is something else. It takes the components and makes HTML for the first view, so the user sees something quickly. Then the browser loads the JavaScript for the client components and connects it to this HTML. That step is called hydration.

So one is about where a component lives, and the other is about how the first page is made. They work well together. On a product page, the description and the reviews are server components. The "add to cart" button and the photo gallery are client components. I try to keep the client parts small and low in the tree, because everything they import goes to the browser too.

### Many people say
"Server components are the new name for server-side rendering in Next.js." They often appear together, so the mix is easy to understand. But with server-side rendering alone, the browser still loads the code of all components for hydration. If the two were the same, the page would not become lighter.

### Follow-up

Does "use client" mean that the component runs only in the browser?

### Follow-up answer

No, and many people think so. A client component normally also runs on the server for the first HTML, and then again in the browser. "use client" marks the border where code is sent to the browser. So the window object, used directly during render, can fail on the server. I use it in an effect.

## Q4 · On a cheap phone, our product page needs six seconds until people can use it. What do you do?

seconds: 150

### Points

- Looks at data from real users and tests on a slow phone
- Names the measures: LCP for loading, INP for reacting to input
- Opens the bundle and finds what is large and not needed
- Loads heavy parts later, only when they are needed
- Repairs images: right size, modern format, main image first
- Sets a size limit in the build, so it stays fast

### Good answer

First I look at numbers from real users, especially LCP, which is when the main content is visible, and INP, which is how fast the page reacts. Then I test with a slow phone profile, not on my fast laptop.

On a cheap phone, the usual problem is too much JavaScript. So I open the bundle with an analysis tool. I often find a date library, a chart, or an admin part that this page doesn't need. I remove it, or load it later with lazy. The reviews and the video player can load when the user scrolls down.

Then images. The main image gets the right size, a modern format, and high priority.

If our framework supports it, I move static parts to server components, so less code is sent.

In an example project, we went from 900 to 350 kilobytes, and from six seconds to about two and a half. Then I add a size limit to the build, so it doesn't grow again.

### Many people say
"I use memo, useMemo and useCallback everywhere, to avoid renders." It is a React answer to a loading problem. In these six seconds, the phone mostly loads, reads and starts JavaScript. Fewer renders later don't shorten this time. On a fast laptop nobody sees it, so the test device is important.

### Follow-up

The business says the chat tool and five tracking scripts must stay. What do you do?

### Follow-up answer

I measure what each script costs, and show it: "this one adds half a second on a cheap phone." Then the business can decide with numbers. For those that stay, I load them after the page is usable. The chat can start as a simple button, and the real script loads only when somebody clicks.

## Q5 · You wrapped a component in memo, but it still renders every time. How is that possible?

seconds: 120

### Points

- Says memo compares the props by reference
- Says a new object or function on each render breaks it
- Says JSX passed as children is also new each time
- Says own state and context still cause a render
- Asks first if the render is really slow

### Good answer

memo only skips a render when all props are the same, and "same" means the same reference. So the usual reason is a prop that is new each time. The parent writes an object, an array or an arrow function directly in the JSX. For memo, that is a different value on every render. JSX between the tags, the children, is also new each time.

Also, memo looks only at props. If the component has its own state, or reads a context, and that changes, it renders anyway. 

To repair it, I use useMemo and useCallback for these props, or I pass simple values like an id. Often it is even better to move the state down, near the place that uses it.

But first I ask: is this render slow at all? I look in the React Profiler. If it takes one millisecond, I leave it alone. memo also makes the code harder to read.

### Many people say
"Then memo doesn't work here, so I write my own compare function." A compare function can stop the renders. But if it forgets one prop, for example a click handler, the component keeps an old function and works with old data. Such a fault is harder to find than one render too many.

### Follow-up

Does the React Compiler make all this unnecessary?

### Follow-up answer

For a large part, yes. It adds this remembering automatically at build time, if the code follows the rules of React. But it doesn't help with too many elements on the page, a big bundle or slow requests. I would try it on one part first, check the current docs, and measure before and after.

## Tips

- Separate three words clearly: render, commit and paint. Many candidates mix them.
- For each hook you name, say also when you would not use it.
- If you have not used server components in production, say so, and explain what you understand.
