---
title: Eight teams, one Angular app
topic: Frontend
level: Architect
minutes: 30
interviewer: Pooja
role: Frontend developer
read: ng-state, ng-migration, ng-routing, ng-forms, ng-mental-model
summary: Structure, state, giant forms, upgrades without a stop, and a first download that stays too big.
---

## Intro

Hi, I am Pooja. I look after a large Angular app that many teams change every day. Today I want to know how you keep such an app healthy for years. For me, a clear decision with its price is better than a perfect picture.

## Q1 · Eight teams share one Angular app. Everybody puts helpers in the folder "shared". Last week a small repair there broke three pages of other teams. How do you bring order?

seconds: 150

### Points

- Cuts the app by business area, for example claims or customers
- Each area has one owner and one small public entry file
- A tool in the build stops forbidden imports
- Shared code gets an owner, or moves back to its area
- Sometimes two copies are better than one shared helper

### Good answer

I cut the app by business area, not by technical type. So we have claims, customers and payments, and each one has its pages, its services and one owner team. Each area has one entry file. Other areas may import only from there.

A rule on paper is forgotten in two weeks. So a lint rule checks the imports, and the build fails when somebody breaks the rule. For old code, I record the faults we have today and only stop new ones.

Then the shared folder. I look at each helper: who uses it? If only one area uses it, it moves there. Things that everybody really needs, like buttons and dates, get an owner and tests.

And I accept some copies. If two teams need nearly the same price helper for different reasons, I let both have their own. One shared helper connects two teams that have nothing else in common.

The price is some weeks of moving files. I start with the area that changes most.

### Many people say

"I create the folders core, shared and features, like in the style guide." That is a start for a small app. But nobody owns "shared", and nothing stops a wrong import. After one year, it is the same problem with better folder names.

### Follow-up

Two teams say the build rule slows them down, and they ask for exceptions each week. What do you do?

### Follow-up answer

I look at the exceptions, because they tell me something. If two areas always need each other, perhaps my border is in the wrong place, and I move it. If it is only hurry, the exception gets a name and an end date in the code. When the list grows, we talk about it in the monthly meeting.

## Q2 · Our app has one global store with four hundred actions. A new developer needed two days to add one field to a screen. A colleague says we chose the wrong library. Do you agree?

seconds: 150

### Points

- The library is probably not the main problem
- Asks for each piece of state who owns it
- Data from the server is a cached copy, not our own state
- Filters belong in the URL, input belongs in the form
- Only a small rest is really global, like user and language

### Good answer

I don't think so. The question is why everything is in one global place.

I sort the state by its owner. First, data from the server, like the list of claims. The server owns it, and we have only a copy. It needs loading, refreshing and an age. A small data service or a query library does this with much less code.

Second, the filter and the page number. They belong in the URL, so the back button and a shared link work. Third, what the user types belongs to the form. Fourth, "is the menu open" belongs to the component.

Then only a little is really global: the user, the rights, the language. For this, a service with signals is often enough.

I don't rewrite everything. New screens follow the new rule. An old screen changes when we work on it anyway. A strict store is still good where many actions change the same data and we need a history of them.

### Many people say

"Yes, that library has too much code around it. I would replace it with a modern one." Then the team spends months on the change, and server data, forms and menus are again mixed in one place.

### Follow-up

Two screens from different teams show the number of open tasks, and the numbers are different. Is this now a case for the global store?

### Follow-up answer

Not automatically. Both show the same server fact, so both should read it from the same data service, with one copy. If a task is closed, this service loads again or changes the number. The first thing I check is whether both count the same. One team may count tasks from today, the other all tasks.

## Q3 · A form for an insurance claim has two hundred fields. People lose an hour of work when the browser closes, and typing feels slow. How do you design this form?

seconds: 150

### Points

- Splits it into sections, each with its own small form
- Saves a draft on the server after each section
- Runs heavy checks when the user leaves a field, not on each key
- Keeps a version number in the draft, because forms change
- The server checks everything again at the end

### Good answer

I don't build one form with two hundred fields. I build maybe eight sections, and each one is its own small form: person, car, accident, documents. Only the open section is on the screen, so typing is fast again.

Second, a draft on the server. It is saved when the user leaves a section, and also after some quiet seconds. Then a closed browser costs one minute, not an hour. A draft may be incomplete. So "save draft" checks only the format, and "send claim" checks everything, again on the server.

Third, typing is often slow because each key starts all checks. I run heavy checks when the user leaves the field.

Now a point that people forget. A draft can be three weeks old, and in that time we changed the form. So each draft has a version number, and we have a small step from old to new.

And one Angular trap: disabled fields are missing in the normal value of a form. For the draft I use getRawValue, or data is lost without an error.

### Many people say

"I save the form in local storage on every change." It is quick, and it helps a little. But the draft is only on this one computer, private data stays in the browser, and a new form version can't read the old draft.

### Follow-up

Now two employees open the same claim, and both work on it. How do you stop one from removing the work of the other?

### Follow-up answer

Each section has its own version number on the server. When I save, I send the version that I started with. If it changed, the server refuses, and I show both values. Because we save by section, two people in different sections don't disturb each other. I also show "A colleague is working on this section".

## Q4 · Our Angular version is five major versions old. The client says two things: no stop for new features, and no branch that lives for months. How do you bring the app to a current version?

seconds: 150

### Points

- Goes one major version at a time and releases each step
- Lists the outside libraries first, because they block most
- Has tests for the main user journeys before the first step
- Uses the update tool, which also changes our code
- Keeps the new style, like signals, separate from the upgrade

### Good answer

I go one major version at a time, and each step goes to production. So there is no long branch, and the work on features continues.

Before the first step I do two things. I write maybe ten tests in a real browser for the most important journeys. And I make a list of all outside libraries. In my experience, our own code is not the big problem, because the update tool repairs a lot of it. The problem is an old date picker or grid that nobody maintains.

Then each step is the same: update, run the tests, look at the pages by hand, release to a few users, then to all.

I keep one rule: an upgrade is only an upgrade. We don't change to signals or standalone components in the same step. If something breaks, I want to know which change did it.

The price is that we pass through versions that we use only for two weeks. But each step is small, and we can go back.

### Many people say

"I create a new app with the current version and move all pages." This can be right when the old app is really broken. But for months two apps need every repair, and the client said no to exactly this kind of long project.

### Follow-up

In the third step you find that our data grid has no version for the next Angular. Two hundred screens use it. What now?

### Follow-up answer

I don't touch two hundred screens at once. First I put our own small component around the grid, with only the features we use, and the screens move to it step by step in the current version. Then I change the grid behind it once. It takes time, so I look for such libraries before step one.

## Q5 · All our routes are lazy, so each page should load only when it is needed. But the first download is still three megabytes. The team checked every route. How can that be?

seconds: 120

### Points

- One normal import from the start code pulls a page back in
- Often the import comes through a big index file
- A service used at the start can bring a large library
- Looks into the bundle with an analysis tool, doesn't guess
- Sets a size limit in the build that fails

### Good answer

A lazy route is only a wish. The build tool follows the imports. If any code at the start imports something from that page in the normal way, this code goes into the first download.

A typical case: the header needs one small type or helper from the reports page. It imports it from the index file of reports. This file also exports the chart components, and the charts come with it. One line brings in one megabyte. The tool can often remove unused code, but not always.

The second case is a service. It is used at the start, and it imports a PDF library for one button.

So I don't read the route list. I open the bundle report, take the biggest block, and ask: who imports you? For the PDF library, I load it inside the click with a dynamic import.

After the repair I add a budget to the build. If the start grows over the limit, the build fails, and we talk about it on the same day.

### Many people say

"Then Angular itself is too big, so we need a smaller framework." The framework is normally a small part of three megabytes. The answer skips the look into the bundle, and there the real reason is written down.

### Follow-up

Now the start is small. But after each release, some users click a menu and nothing opens until they reload the page. Why?

### Follow-up answer

These users still have the old app open. It asks for a page file with an old name, and our release deleted that file. So we keep the files of the last releases for some days. And when loading a page file fails, the app says "A new version is ready" and loads again, without losing typed text.

## Tips

- For each rule, say who checks it. A rule without a tool or an owner does not live long.
- Sort state by its owner before you name a library.
- In an upgrade question, talk about the outside libraries. It shows that you have really done one.
