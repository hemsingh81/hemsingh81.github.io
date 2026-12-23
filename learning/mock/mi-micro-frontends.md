---
title: Seven teams on one page
topic: Frontend
level: Architect
minutes: 30
interviewer: Vikram
role: CTO
read: ng-micro-frontends, react-architecture
summary: When to split a frontend, what to share, how the parts talk, a white page on Friday, and the way back.
---

## Intro

Good morning, I am Vikram, the CTO. My teams talk about micro frontends: one website, built from parts that each team releases alone. I have to pay for it, so please talk to me about reasons and costs. Diagrams can wait.

## Q1 · Three teams work in one frontend. A small text change waits nine days for the common release. One team lead says, "We need micro frontends." What do you want to know before you say yes?

seconds: 120

### Points

- Asks where the nine days really go
- Slow builds and slow tests have a cheaper repair
- A half-finished feature can hide behind a switch
- Micro frontends help when teams must release on their own
- Names the price: more setups, more versions, harder faults

### Good answer

I want to see the nine days. I take five changes from last month and write down each day of waiting.

Often I find other things. The build needs an hour. Or somebody's feature is half finished, so nobody can release. For these there are cheaper answers. The build tests only what has changed. And an unfinished feature is in the code, but behind a switch, so it stops nobody. With this, three teams can release one app every day.

Micro frontends solve one special problem: teams that must release independently, because their area and their speed are really different. For example, checkout releases every day, and the catalogue follows a partner once a week.

The price stays forever. Every part has its own pipeline. Versions can differ. A fault on the page can belong to anybody. For three teams I would say: first repair the release, then measure again after two months. If one team still waits, I take out only this one part.

### Many people say

"Yes, then every team is independent, like with microservices." This is the hope. But they still share one page, one login and one design. If the release was slow because of tests by hand, now three teams have slow releases.

### Follow-up

You did all that, and releases are daily now. But next year we grow from three teams to twelve. Does your answer change?

### Follow-up answer

It may. With twelve teams, one queue for all is a real limit. So I prepare it now: clear areas in the code, each with one owner and a small public entry. This is useful in any case. Then I can take an area out later in some weeks. I still decide area by area, not "all twelve on Monday".

## Q2 · Five teams release parts for the same page. Each part brings its own copy of React and of our design buttons. The page is heavy, and the buttons look a little different. What do you share, and what do you risk?

seconds: 150

### Points

- Shares the framework, so that it is loaded only once
- Two copies of React on one page can break shared components
- Buttons come as a package with version numbers
- Every shared thing ties the releases of the teams together
- Only few things are shared, with a window of allowed versions

### Good answer

I share two things: the framework and the design system. Everything else, like a date helper, each team may have twice. A small copy is cheaper than a meeting.

The framework is loaded once by the outer app, and the parts use it. This saves a lot of download on a phone. It is also safer. If a shared component gets hooks from another copy of React, it breaks with strange errors.

The buttons come as a package with version numbers. Teams can be on this version or the one before, not older. So for some weeks there may be small differences.

And now the risk that people see too late. The more we share, the less independent we are. If the framework is shared, a new major version concerns all five teams at the same time. So I plan one date for such an update, two times a year, and one team prepares it.

If all five always need everything the same, I ask if they should be one app.

### Many people say

"Each team can choose its own framework, that is the big advantage." It is possible, and it helps during a migration. But as a normal state, the user downloads several frameworks, and nobody can move from one team to another.

### Follow-up

The outer app moves to a new major version of the framework. One of the five teams has no time for it in the next six months. What do you do?

### Follow-up answer

I let this part bring its own old copy for this time, closed inside its own area of the page. It costs download, so we measure it and show it to everybody. It gets an end date, and I, or you as CTO, find people for it. What I don't accept is that four teams wait six months for one.

## Q3 · A customer adds a product to the cart. The small number on the cart icon doesn't change. The button belongs to team A, and the header belongs to team B. How should such parts talk to each other?

seconds: 150

### Points

- Few and small messages, not one common store
- An event says what happened, for example "cart changed"
- The header reads the number from the server when it starts
- An event before the header is ready is lost
- The message is a contract, with an owner and a test

### Good answer

As little as possible. The address of the page says where we are. The server knows the truth about the cart. And small browser events say that something happened.

So team A saves the product and then sends the event "cart changed". Team B listens and gets the new number.

There is a trap. The parts load at different times. If the customer is quick, the event is sent before the header listens. Then it is lost, and the number is wrong. So the header must not live from events alone. When it starts, it asks for the current number. After that, events keep it fresh.

I would not give them one common store. After a few months, each team reads fields of the others, and nobody can change anything without asking.

The event is a contract like an API. It has a name, a few fields, an owner and a small test.

### Many people say

"We put a global state library in the outer app, and all parts use it." It works at once. But now all parts depend on the inside of one store and on one version of this library. A change for team A breaks team B.

### Follow-up

The header also shows the user's name. Now each team asks, "Should our part do its own login and keep its own token?" What is your decision?

### Follow-up answer

No, login happens once, in the outer app. Best is a session cookie that scripts can't read, and a small backend that keeps the tokens. The parts just call our own address, and the cookie goes with it. A part may ask "who is the user?" to show a name. But the rights are checked by the server, for each request.

## Q4 · Friday, six in the evening. The team for recommendations releases a fault, and the complete home page is white. They have already gone home, and the others say, "Not our part." What happens now, and what do you change on Monday?

seconds: 150

### Points

- Now: goes back to the last good version of this one part
- Everybody on call may do it, without the team
- A part that fails leaves a gap, not a white page
- The outer app sets a time limit for loading each part
- The whole page has one owner, and parts have one too

### Good answer

Now: we go back. The outer app reads a list that says which version of each part is live. The person on call sets recommendations to the version of yesterday. This must take two minutes and need nobody from the team.

Then, why was the whole page white? Recommendations are nice to have. If they fail, the customer should see the page without them. So each part gets an error boundary, a border that catches its errors, and a time limit for loading. For recommendations, we show nothing. For checkout, we show a clear message and a phone number.

But I am honest about the limit. All parts share one page and one main thread. If a part runs an endless loop, all parts stand still. So the parts must also be tested together before they go live, and first go to a few users.

And "not our part" is the real fault. One group owns the home page as the customer sees it, with its alerts.

### Many people say

"No releases on Friday." This can be a good habit for a tired team. But the same fault on Tuesday also makes the page white. We need a quick way back and a page that survives one broken part.

### Follow-up

On Monday you find that it was not even JavaScript. One CSS rule of their part made all other parts invisible. Do your borders help?

### Follow-up answer

No, an error border knows only errors in the code. CSS is valid for the whole page. So each part gets its own prefix for the class names, made by the build tool, and a check stops rules for general elements like div. A picture test of the full page finds the rest.

## Q5 · After one year we have seven micro frontends. Four of them are always released together, because each feature touches all four. My managers say, "Going back would look like a failure." What do you advise?

seconds: 120

### Points

- Joins the four, because they are one thing in reality
- Always releasing together means price without advantage
- The clear borders in the code stay, only the release is joined
- The other three stay if they really release alone
- Tells it as a result of measuring, not as a failure

### Good answer

I advise to join these four. They are one product that we cut into four pieces. We pay for four pipelines and four versions, and we get no independence.

It is less dramatic than it sounds. The code keeps its four areas, each with an owner and clear borders. Only the moment of joining changes. Today the browser puts them together, tomorrow the build does it. Then the compiler finds a wrong call before the release, and the customer downloads less.

The other three I check in the same way. How often did each one go live alone in the last three months? If it is often, it stays.

And why did we cut wrongly? Often the cut followed the steps of one process, like address, delivery, payment. Each new feature goes through all of them. A better cut follows areas that change for different reasons.

To the managers I would say: "We tested it for a year, we measured, and now we keep what works."

### Many people say

"We need better coordination, for example a release manager for the four." Then we have a new person whose job is to repair our cut. If parts always move together, the cheapest coordination is to make them one part.

### Follow-up

One of the four teams is against it. They say, "We lose our freedom, and we wait for the others again." What do you offer them?

### Follow-up answer

I take the fear seriously, because waiting was the reason for all this. So the joined app must be able to go live several times a day. Unfinished work is behind a switch, and the build is fast. We agree on one number: the time from "ready" to "live". If it gets worse after two months, we look at the cut again.

## Tips

- Ask first where the waiting time goes. Many teams split the frontend to repair a slow test phase.
- Say aloud what stays shared: the page, the main thread, the login, the customer.
- A CTO wants to hear a way back. Give one before they ask.
