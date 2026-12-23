---
title: Who may see this page?
topic: Security
level: Senior
minutes: 25
interviewer: Shweta
role: Security engineer
read: sec-entra-authz, sec-owasp-web-api
summary: Three hundred stations and one role, an app that wants all calendars, forgotten side doors, and support staff who look like customers.
---

## Intro

Hello, I am Shweta from security. Login is solved in most companies. What a person may do after the login is where I find the faults. So today we talk only about the second part.

## Q1 · We have three hundred railway stations. A station manager may see only the staff plan of their own station. The team wants to create three hundred roles, one for each station. What do you say?

seconds: 120

### Points

- No, one role "station manager" is enough
- The station is a fact about the person, not a role
- The rule compares the manager's station with the plan's station
- The check happens on the server, near the data
- The station comes from our staff data, not from the request
- Roles are easy to list, rules with facts need more tests

### Good answer

I would say no. Today it is three hundred roles. Tomorrow there is a deputy manager, and we have six hundred. After a year nobody knows who has which role.

There are two different things in the sentence. "Station manager" is a job, so it is a role. "Their own station" is a fact about the person. So I need one role and one rule: a station manager may read a plan if it belongs to their station.

The server does this check for each request. I take the manager's station from our staff data, never from the address or the form, because the user can change that.

For lists I put the same rule into the query. The database returns only the rows of this station.

The price is that it is harder to answer the auditor's question, "Who can see station twelve?" With roles, it is a list. With a rule, I must calculate it. So I build this report early.

### Many people say

"Roles are simple and the framework supports them, so we use roles." For five kinds of jobs this is right. But when the role's name contains a place, a customer or a project, it is really data, and the number of roles grows without end.

### Follow-up

The manager moves to another station today. When do they lose the old plan?

### Follow-up answer

It depends on where the station is stored. If my server reads it from the staff data at each request, the manager loses it at once. If it is written into the login token, they keep the old one until the token ends, maybe an hour. So I put facts that change often into data, not into the token.

## Q2 · Our meeting room app shows me my own calendar. The developer asks for the right to read the calendars of all four thousand employees, without a user. "It is easier," they say. Do you approve it?

seconds: 120

### Points

- No, the app can act for the signed-in user
- Then it never sees more than this user sees
- With the app-only right, any fault shows all calendars
- App-only is right for jobs without a user
- Even then, limits it to the calendars it needs
- One stolen secret of this app would open everything

### Good answer

Not in this form. The app shows me my own calendar while I sit in front of it. So it can ask in my name. This is called a delegated right. The app then can do only what it was allowed and what I can do myself.

With the other kind, the app-only right, no user is involved. The app reads everything, and our own code must decide who sees what. One forgotten check, and an employee opens the calendar of the CEO. A stolen secret of this app would open four thousand calendars.

"Easier" is true for the developer, but we would pay with a much bigger risk.

There are good cases for app-only. For example, a program that checks at night which rooms were booked and stayed empty. Nobody is signed in. Then I would say yes, but only for the room calendars, not for the people. Exchange Online, for example, can limit an app to some mailboxes.

### Many people say

"It is an internal app, so it is fine." Most people who see something they shouldn't see are inside the company. And "internal" doesn't make the app's secret harder to steal. The question is how much one mistake can show.

### Follow-up

The app got the big right two years ago, and it is live. How do you take it away without breaking it?

### Follow-up answer

First, I look in the logs at which calendars it really reads, and for which functions. Then we change the user pages to the delegated right, one after the other. For the night job, we add a small right, only for the rooms. At the end we remove the big right in a quiet hour. Until then, the small one limits nothing.

## Q3 · On our marketplace, every page checks the rights, and we tested all of them. Still, one seller saw the sales numbers of a competitor. Where do you look?

seconds: 150

### Points

- Not at the pages, but at the side doors to the data
- Exports and reports that a background job creates
- Search results, suggestions and total counts
- Files with a link that works for everybody
- A cache where the seller is missing in the key
- One place for the rule, so all doors use it

### Good answer

The pages are good, so I look for other doors to the same data.

First, exports. A seller presses "send me the report", and a background job creates it later. This job often runs with full rights. If the seller id gets lost on the way, the report contains everything.

Second, search and totals. Perhaps the list shows only my orders, but the line above says "eighteen thousand orders in this category". That tells me something too.

Third, files. The invoice page is protected, but the PDF has a direct link that anybody can open.

Fourth, the cache. If the key is only "sales, March", the second seller gets the first one's numbers.

To find it quickly, I ask the seller what they saw and when, and look in the logs.

For the future, the rule must not live in the pages. It lives in one place near the data, and pages, jobs and exports go through it. A job without a seller id must stop, and not return everything.

### Many people say

"Then one page was not tested well." Perhaps. But if the team tests only pages, it will test the same pages again and find nothing. Data leaves a system in many ways, and most of them have no page.

### Follow-up

You find it: the cache key had no seller id. You repair it in one line. Are you finished?

### Follow-up answer

No. First I clear the cache, because the wrong entries are still in there. Then I look in the logs at which sellers got numbers of others, and since when. This goes to the privacy and legal people. And I search for other keys without the seller id. A small function that always adds it prevents the next one.

## Q4 · Kavya from support wants to see exactly what a customer sees. A developer builds a button: "Log in as this customer". Under which conditions do you agree?

seconds: 150

### Points

- Only looking, no changes, no payments, no password change
- A reason or ticket number, and an end after some minutes
- The log shows both: Kavya, acting for the customer
- Very private fields stay hidden, unless they are needed
- A clear sign on the screen that this is a support view
- Somebody looks at the use regularly

### Good answer

The wish is fair. Without it, support asks customers for screenshots, or even for their password, and that is worse. So I agree, with conditions.

The most important one is the log. If Kavya really logs in as the customer, our records say that the customer did it. After a complaint, nobody can prove who pressed the button. So the system must always know two people: Kavya is acting, and she is looking at the account of the customer. Both names are in every log line.

Then I make it small. She can only look. She can't pay, change an address or change a password. The server refuses it, it is not only a hidden button. She enters a ticket number, and after fifteen minutes it ends. Card data and health data are covered.

On the screen there is a coloured line: "Support view".

And once a month, somebody looks at the list. A person who opens a famous customer without a ticket must explain it.

### Many people say

"Only support people get the button, so it is fine." The role answers who may press it. It doesn't answer why, how long, and what happened after that. One stolen support account would then be the key to every customer.

### Follow-up

Sometimes support must also change something, for example a wrong delivery address. Do you open the support view for changes?

### Follow-up answer

No, I build a separate function for this one change, in the support tool. It runs under Kavya's own name, shows the old and the new address, and sends the customer a message. So each allowed change is chosen on purpose. "Change everything as the customer" would be quicker to build, but nobody could control it.

## Q5 · We have nine hundred tests, and all are green. In each one, a user with the correct role logs in and gets the correct page. The team says our access rules are well tested. What do you think?

seconds: 120

### Points

- They prove that allowed people get in, nothing more
- Missing are tests that somebody is refused
- Same role, but the data of another customer
- Without any check in the code, all tests stay green
- A test finds every new address without a rule
- Everything is closed until a rule opens it

### Good answer

They test only that the right people get in.

Imagine that we delete all access checks from the code and run the nine hundred tests. I expect that all of them are still green, because every user in them may be there.

I need the opposite cases. A normal user calls the admin address and gets a no. A person without login gets a no. And the most important one: a customer with the correct role asks for the order of another customer. The role is right, but the data belongs to somebody else.

I wouldn't write them by hand for each page. I make a table: roles on one side, actions on the other, and yes or no in the fields. A test runs through all fields.

And one test protects the future. It goes through the list of all addresses in the app. If one has no rule, the build fails. By default, everything is closed.

### Many people say

"Nine hundred is a lot, maybe we need a scanner too." A scanner finds many things. But it doesn't know that order 71 belongs to somebody else. Only your team knows this rule, so only your team can write this test.

### Follow-up

Which answer should the server give when a customer asks for a foreign order: "forbidden" or "not found"?

### Follow-up answer

I prefer "not found". With "forbidden", the server admits that this order exists, and somebody could count our orders. In our own log I write the true reason, so support and security can see it. For a page that everybody knows, like the admin area, "forbidden" is fine and more helpful.

## Tips

- After each rule, ask: what happens with the same role but another customer's data?
- Speak about jobs, exports, files and caches. Most candidates stop at the pages.
- Say who is acting and for whom. Good logs always know both.
