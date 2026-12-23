---
title: Sixty old projects and one new .NET
topic: Azure and .NET
level: Architect
minutes: 25
interviewer: Arjun
role: Architect
read: net-modern-dotnet, dp-strangler-acl, agentic-legacy
summary: Why move at all, where to begin, old and new side by side, differences that no compiler shows, and life after the move.
---

## Intro

Hi, I am Arjun, an architect. Many companies still earn their money with .NET Framework, and that is no shame. Let us say you are the architect for such a move. I will play the manager, the user and the worried developer.

## Q1 · I am the head of a travel company. Our booking system runs on .NET Framework 4.8. It works, and Microsoft still supports it. Why should I pay to move it?

seconds: 120

### Points

- Is honest: there is no emergency, it's still supported
- New features and most new libraries go to modern .NET
- Modern .NET runs on Linux and in small containers
- Connects the move with a goal of the business
- Some parts can stay where they are
- Starts with one small part and measures the result

### Good answer

First, you are right. Version 4.8 is supported as a part of Windows. Nobody has to hurry.

But it stands still. New features come only to modern .NET, and more and more libraries stop supporting the old one. Each year, changes become a little harder, and good developers prefer newer tools.

So I ask what you want to do in the next three years. If you want many small releases, connections to partners and lower server costs, the old platform slows you down. Modern .NET runs on Linux, in containers, and it often needs fewer servers for the same work. If the system only has to live two more years, I would leave it as it is.

I don't ask you for money for everything. Let us take one part that changes often, for example the search for trips. We move it in a few weeks and measure: speed, server cost, time for a change. Then you decide about the next part with real numbers.

And some parts may never move. That's fine.

### Many people say

"The old framework is dead, and it's a security risk." It isn't true today, and a manager can check it in one minute. After that, they don't believe the good reasons either. An honest "no emergency" makes the rest stronger.

### Follow-up

A competitor of yours promises to move everything in three months with AI. Why should I not take them?

### Follow-up answer

AI tools really help with the typing, and I use them too. But most of the time goes into other things: finding out what the system does, testing it and switching over safely. I would ask them two questions. How do you prove that the bookings are still correct? And what is the way back on the first day?

## Q2 · You open the solution: sixty projects. A website with Web Forms, some WCF services, and many shared libraries. In which order do you move, and what will not move at all?

seconds: 150

### Points

- Makes a list first: projects, packages, who uses what
- Libraries that depend on nothing go first
- Shared libraries build for old and new at once
- Then a service with few users, to learn
- Web Forms has no successor, its pages are rewritten
- WCF servers need CoreWCF, or a new API

### Good answer

I start with a map, not with code. Which project uses which? Which packages have a version for modern .NET? Which projects does nobody use anymore? Those we delete. That's the cheapest move.

Then I go from the bottom to the top. The libraries at the bottom use no others, so they move first. I let them build for both worlds, for example with .NET Standard 2.0. So the old website keeps running with the same code. If a library uses System.Web somewhere, I must cut that out first.

After that, I take one service that is real but not critical.

The hard parts come last. Web Forms doesn't exist in modern .NET, so each page is written new, and I ask for each page if somebody still needs it. For WCF servers there is CoreWCF, a community project. It helps when partners can't change their side. For our own clients, I prefer a normal web API.

The price: the visible part comes late, so I show progress in other ways.

### Many people say

"I start with the website, because users see it." It's the part with the most work and the most dependencies. After six months, nothing is finished. When the libraries are ready first, the website becomes a job of small steps.

### Follow-up

One important library was bought ten years ago. The company behind it is gone, and there's no source code. What now?

### Follow-up answer

I test it first. Some old libraries still run on modern .NET on Windows, if they use only things that exist there. If not, I keep it in a small old service with a clear API around it, and the new code calls this service. Then we can look for a replacement without stopping the whole move.

## Q3 · We moved three pages to the new ASP.NET Core app. A proxy sends users to the old or new app under the same address. Now people must log in twice, and their basket is empty. Why, and what are the choices?

seconds: 150

### Points

- Old and new app can't read each other's cookies
- The basket lives in the session of the old app
- The new app can ask the old one during the move
- Or both use a shared login cookie or login service
- Moves the basket from the session to a database
- Chooses which pages to move by what they share

### Good answer

For the user it's one website, but for us it's two programs.

The login is in a cookie that is encrypted in the way of the old ASP.NET. The new app can't read it, so it thinks that nobody is logged in. The basket is in the session, and that's in the memory of the old app.

There are quick ways and clean ways. The quick way: the System.Web adapters from Microsoft let the new app ask the old one, "who is this user, and what is in the session?" It works soon, but every request costs an extra call, and the old app must stay up.

The clean way: both apps use the same login service, and each gets its own cookie without a second password. And the basket moves to a database that both can read.

I'd take the quick way for a few weeks and plan the clean one. And next time, I choose the first pages better: public pages, like a trip description, need neither login nor basket.

### Many people say

"We tell the users that they must log in again during the move." For one evening, yes. But such a move takes many months. People meet the border several times a day, and then they say that the new system is bad.

### Follow-up

The move is half done, and the new app has a serious fault on Friday evening. What is your way back?

### Follow-up answer

The proxy is the way back. Each page has its own switch, so I send only this page to the old app again, in a minute. It works only if the old page is still there and both use the same data in the same form. So I delete an old page only after some quiet weeks.

## Q4 · The insurance letters service now builds on modern .NET, and all tests are green. In staging, it can't connect to the database, and the customer list has another order. Nobody touched the data. What is going on?

seconds: 150

### Points

- Building and green tests don't show changed behaviour
- The newer SQL client wants an encrypted, trusted connection
- Modern .NET sorts text with other language rules
- Some old calls still build, but throw an error when used
- Runs the same input through both versions and compares

### Good answer

Our code is the same, but the libraries under it have changed.

The connection first. The newer SQL client encrypts by default and checks the certificate of the server. Our staging database probably has a certificate that nobody trusts. The right repair is a proper certificate. Many people switch on "trust server certificate", and then the check is gone.

The order of the list is another change. Modern .NET sorts text with other language rules than the old one on Windows. Names with a hyphen or special letters can move. If the insurance letters are packed in this order, it matters.

There are more of these. Old text encodings must be registered first. Some calls, like stopping a thread by force, still compile but throw an error at run time.

I don't try to know them all. I take a thousand real letters, make them with the old and the new version, and compare the files. Each difference gets a decision: wanted, harmless or fault.

### Many people say

"If it compiles and the tests are green, we're done." The tests check what we thought of. Nobody writes a test for "the sorting stays the same as ten years ago". Only the comparison with the old system shows what we didn't think of.

### Follow-up

The comparison shows 900 different letters. The release is on Friday. How do you handle so many?

### Follow-up answer

I group them by reason, not by letter. Often 900 differences have only three or four reasons, for example one date format that explains 850. I repair the biggest reason and compare again. What is left on Friday is a short list, and the business looks at it with me and decides.

## Q5 · After fourteen months, the move to modern .NET is finished. The director is happy: good, now we have peace for ten years, like before. What do you tell them?

seconds: 90

### Points

- Modern .NET versions are supported for a few years only
- A new version comes every year
- These steps are small if we take them regularly
- Plans fixed time for upgrades, like service for a car
- Automatic tests and updates make it a normal task

### Good answer

I say congratulations first, and then I tell the truth: ten years of peace are not part of this deal.

The old framework was part of Windows and hardly changed. Modern .NET is different. There is a new version every year, and each one is supported for two or three years. We check the exact dates in the current docs. After that there are no more security updates.

That sounds bad, but it is the smaller pain. We needed fourteen months because we had waited for many years. From one version to the next, a service often needs some days, if we have good tests.

So I ask for a fixed habit. About every two years, we go to the next long-supported version, and the dates are in the plan. A tool opens pull requests for new packages each week. And we have one list that shows which service runs on which version.

If we skip this, somebody will sit here in eight years and ask for the next fourteen months.

### Many people say

"Yes, now we are modern." It's nice to hear on this day. But the first version will be out of support in a few years, and nobody has planned time or money for it. Then the old problem starts again, only faster.

### Follow-up

You have forty services, and all of them need the next version. Do forty teams do the same work forty times?

### Follow-up answer

No. One team moves two services and writes down each problem. Common things, like the build, the base image and shared settings, live in one place, so one change helps everybody. Then the others follow in groups, with a script or an AI agent for the boring part. Each team tests and releases its own service.

## Tips

- Begin with the business reason, and say honestly what can stay old.
- Always name the way back. In a long move, you will need it.
- Say "compare old and new with real data" early. It is stronger than "we have tests".
