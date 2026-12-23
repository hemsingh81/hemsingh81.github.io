---
title: Who owns this state?
topic: Frontend
level: Senior
minutes: 25
interviewer: Karan
role: Frontend developer
read: react-state, react-effects, react-server-state, react-context-state
summary: State in the URL, one context that renders everything, copies of server data, and flags that contradict each other.
---

## Intro

Hi, I am Karan. In our React projects, most bugs were not about React. They were about state that lived in the wrong place, or in two places. I have five cases for you, and I am interested in your reason more than in the name of a library.

## Q1 · A teacher filters the student list by class and date, and sends the link to a colleague. The colleague opens it and sees another list. Where should this state live, and what do you look out for?

seconds: 90

### Points

- Class and date belong in the URL
- Then a shared link, reload and the back button work
- Reads the values from the URL, without a second copy
- Checks the values, because anybody can change a URL
- Keeps names and other private data out of the URL

### Good answer

The class and the date belong in the URL. They say which page I am looking at. If they live only in useState, the link is the same for everybody, and a reload loses them.

I read them directly from the URL. I don't copy them into state, because then I have two values that can differ. When the teacher picks another class, I change the URL, and the page follows.

Three things I look out for. First, a URL is input from outside. Somebody can write a class that doesn't exist, so I check the value and use a safe default. And the server still checks if this colleague may see the class. A link gives no rights.

Second, no private data in the URL. It goes into the browser history and into log files. So I use a class number, not a student's name.

Third, not everything belongs there. An open menu or half-typed text stays in the component. My question is: would I send this to a colleague?

### Many people say

"I put the filter in a global store, so all components can read it." Inside one browser that works. But the colleague has another browser with another store. The link still doesn't contain the filter, so the problem is the same.

### Follow-up

Now we also put the search text in the URL. After typing one name, the user must press Back fifteen times to leave the page. What do you change?

### Follow-up answer

Each key makes a new entry in the history. While the user types, I replace the current entry and don't add one. A choice like another class still adds an entry, because Back should undo it. I also wait a short time after the last key, so the URL doesn't change with each letter.

## Q2 · User, theme, shopping cart and notifications live in one React context. A new notification comes every few seconds, and then the whole shop page renders again. What is going on, and how do you repair it?

seconds: 120

### Points

- Every component that reads the context renders when its value changes
- memo does not protect a component that reads the context
- Splits it into several contexts, by how often they change
- Keeps the value object the same when nothing has changed
- For data that changes often, uses a store with a selector

### Good answer

Context has no filter. If a component reads the context, it renders when the value changes, also when it needs only the theme. We have one object with four things. A new notification makes a new object, so every reader renders. memo doesn't help here, because memo looks only at props.

First I measure in the profiler if this is really slow. If yes, I split. Theme and user change almost never, so each one gets its own context. The cart gets one. Notifications get one, close to the bell icon and not around the whole app.

I also look at the value. If the provider makes a new object at each render, all readers render even when nothing changed. So I keep the object with useMemo.

For something that changes many times, context is the wrong tool. A small store with a selector is better: the bell reads only the number, and renders only when this number changes.

The price of splitting is more providers at the top of the app.

### Many people say

"I wrap all components in memo." It sounds right, but a component that reads the context renders anyway. The team adds memo in a hundred places, and the page is as slow as before.

### Follow-up

Now a page shows three hundred share prices, and each one can change twice a second. Does your answer still hold?

### Follow-up answer

Then split contexts are not enough. I keep the prices outside React, in a store, and each row reads only its own price with a selector. So one change renders one row. I also collect the changes and update the screen a few times per second, because nobody can read faster. And I show only the visible rows.

## Q3 · A user changes an order to "sent". The server saves it, but the list still shows "open" until a reload. The code loads the orders once and copies them into our store. What would you do in another way?

seconds: 120

### Points

- The orders belong to the server, the browser has only a copy
- A copy in the store has nobody who refreshes it
- Uses a query library with a key for this list
- After saving, marks the list as old, so it loads again
- For quick feedback, shows the change first and can take it back

### Good answer

The mistake is to treat the orders like our own state. The server owns them. We have a photo, and in our store nobody takes a new photo.

I use a library for server state, for example TanStack Query. The list has a key, like "orders" plus the filter. All components with this key share one copy. After the save, I mark all lists with "orders" as old, and the library loads them again. So I don't need to remember every place that shows an order.

If the user should see the change at once, I do an optimistic update. I write "sent" into the copy, send the request, and put the old value back if it fails. There is one trap. Perhaps a normal refresh is already on the way, with the old status. It arrives after my change, and "sent" jumps back to "open". So I cancel running loads first.

I use this only for changes that nearly always work. For a payment I wait for the server.

### Many people say

"After saving, I also change the order in the store by hand." It repairs this one screen. But the order is also in the search result and in the customer page. Each new screen needs another change by hand, and one is always forgotten.

### Follow-up

The change was shown at once, but after three seconds the server says no. The user is already on another page. What do you do?

### Follow-up answer

I put the old value back, and I must tell the user where they are now. A short message says "Order 512 could not be marked as sent", with a link to the order. A silent step back is the worst, because the user believes it is done. If this happens often, I stop using the optimistic way here.

## Q4 · A nurse changes quickly from one patient to the next. For a moment, the screen shows the new name with the notes of the previous patient. What are the possible reasons, and how serious is it?

seconds: 150

### Points

- Very serious: somebody may act on the wrong notes
- An old answer can arrive after the new one
- Or the component kept its state from the old patient
- Uses the patient id as key, so everything starts empty
- A setting that keeps old data while loading can cause it too

### Good answer

It is serious. A mix of two patients for one second is enough for a wrong decision. I would repair it today.

I see three possible reasons. First, two requests are running, and the old answer comes last. Then the effect must ignore an old answer, or cancel the old request when the patient changes.

Second, React keeps the state. The component stays in the same place, only the prop changes, so the old notes stay in useState until the new ones come. I give the component a key with the patient id. Then React makes a new one with empty state.

The third surprises people. Query libraries have a setting to keep the old data while the new data loads. For pages of a table it is nice, because nothing jumps. Here it shows exactly this bug, on purpose.

And I make it visible: the notes carry the patient id, and the screen shows them only if it is the same id as in the title.

### Many people say

"It is only a short flash, the right data comes after a moment." In a hospital, or in a bank, a moment is enough. The candidate looks at the technology and forgets who sits in front of the screen.

### Follow-up

The nurse types a new note, changes the patient, and the automatic save runs two seconds later. What must you make sure of?

### Follow-up answer

The save must use the patient id from the moment of typing, not the one that is open now. So the draft holds text and patient id together, as one thing. When the patient changes, I save the draft at once or ask the user. The server also checks that this note belongs to this patient.

## Q5 · A page has seven flags, like isLoading, isError and isSaved. Sometimes users see the error and the success message together. The developer wants to add an effect that corrects the flags. What do you suggest?

seconds: 120

### Points

- Seven flags allow many combinations that make no sense
- An effect repairs it late, after a wrong picture was possible
- Uses one status with a name: idle, saving, saved or failed
- Data belongs to its status, like the text of the error
- Two independent facts still get two separate states

### Good answer

I would not add the effect. It runs after the render, so the wrong picture can appear first. And it is one more place that changes the flags.

The real problem is that the state allows nonsense. Seven flags have more than one hundred combinations, and maybe five have a meaning. So I use one status: idle, saving, saved or failed. Now "error and success together" can't be written at all. The text of the error exists only in "failed". In TypeScript, I write this as a union type, and the compiler helps me.

If there are many steps, I put the changes in a reducer. Then all rules are in one function, and I can test it without a page.

But I don't press everything into one status. "The list is loading again" and "the save failed" are two facts, and both can be true. Two facts, two states.

A library for server state already gives such a status for loading and saving. Then I delete most flags.

### Many people say

"I set all other flags to false each time I set one to true." It works until somebody adds the eighth flag and forgets one place. The rule lives in the heads of the team, not in the code.

### Follow-up

The save fails, the error is shown, and the user presses Save again. What should the screen show now, and does your status allow it?

### Follow-up answer

The status goes from failed to saving, so the old error disappears and the button shows progress. If the business wants to keep the old error visible until the new result, I store "last error" inside the saving state. It is a decision I make on purpose. With flags, it happens by accident.

## Tips

- For each piece of state, first ask who owns it: the server, the URL, the form or the component.
- If you want to write an effect that corrects state, stop and look for the wrong shape of the state.
- Say what a wrong screen means for the person who uses it. It shows that you think about more than code.
