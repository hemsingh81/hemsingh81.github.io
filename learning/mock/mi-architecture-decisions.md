---
title: Why did we decide that?
topic: Architecture
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: ea-adr-rfc, arch-decision-matrix
summary: Make technical decisions that hold - write the reason, know what can be undone, decide with little data, and change an old decision.
---

## Intro

Hello, I am Meera, the CTO. I don't need an architect who is always right. I need one whose decisions I can still understand in three years. So today I will ask how you decide, and what you write down.

## Q1 · I open one of your decision records. It says, "We chose PostgreSQL because it is reliable, fast and well known." I am not happy with it. Can you guess why?

seconds: 120

### Points

- The reasons would fit almost any good database
- It doesn't name the other options and why they lost
- The situation is missing: load, team, date, what was urgent
- It doesn't say what we pay for this choice
- It doesn't say when we should look at it again
- Keeps it to one or two pages

### Good answer

Yes. The text is true, but it doesn't help you. I could replace the name with another good database, and every word would still fit.

In three years somebody will ask, "Is this still right for us?" To answer, that person needs the situation of today. For example: we have six developers, all know SQL, our orders need transactions, and we expect two hundred writes per second at most.

Then I name the options that lost, and the honest reason. "A document database would be easier for the product catalogue, but nobody here has run one."

Then comes the price, and people often leave it out. "Large text search will be weaker than in a real search engine. We may need a second system for it."

And one line for the future: "We look at this again if we pass two thousand writes per second."

All this fits on one page. If a record names no price at all, I don't trust it, because then somebody wanted to sell the decision and not to explain it.

### Many people say

"It needs more technical details, like version and settings." Details about how it is built belong to the documentation. A decision record answers another question: why this, why not the other one, and what do we pay for it?

### Follow-up

The real reason was that one senior developer likes PostgreSQL. Do you write that?

### Follow-up answer

I write it in a fair form, without the name: "One team member has run it in production for years, the others would start from zero." This is a real reason, because skills are part of the situation. It is also useful later. If this person leaves, we know that one reason has gone.

## Q2 · The team has discussed two logging libraries for three weeks. In the same time, one developer alone chose the format of our customer ids, and partners will store these ids. What do you say to the team?

seconds: 120

### Points

- They spent the time on the wrong decision
- Sorts by how hard a decision is to undo, not by how loud it is
- The logging library can be changed later with little work
- An id that partners store can't be taken back
- Easy ones: one person decides, today
- Hard ones: more eyes, a trial, and time

### Good answer

I'd say that we used our energy in the wrong place. Everybody has an opinion about logging. The customer id looks boring.

I sort decisions by one question: what does it cost to change this in a year? For the logging library, maybe a week, if it sits behind one small interface. So one person chooses today, and we go on.

The customer id is different. When partners have saved it in their own systems, we can't call it back. If the id contains the country code, and the customer moves, we have a problem for years. So here I want three people to look at it, and an example with one partner.

Sometimes I can make a hard decision easier. We could give partners a public id, and keep our inner id separate. Then we can change our side later.

So the rule for the team is: fast when we can go back, slow when we can't.

### Many people say

"Both decisions are important, so both need a review." This is fair, but then the review becomes slow, and people start to go around it. If everything is important, nobody sees the one decision that will stay for ten years.

### Follow-up

How do you find such quiet but important decisions before it is too late?

### Follow-up answer

I look for things that leave our house: ids, addresses, event formats, file formats, names in contracts. Also for data that we don't collect, because we can't get it back later. A short question in each pull request helps: "Will somebody outside our team store or depend on this?" If yes, a second person looks.

## Q3 · We must choose a message broker this week. Real traffic numbers will come only in six months. The team says, "Without data we can't decide." What do you do?

seconds: 120

### Points

- Waiting is also a decision, and it has a price
- Asks which number would really change the choice
- Works with a low and a high guess
- Tests the biggest doubt in two days with a small trial
- Prefers the choice that is easier to leave
- Writes down the assumptions and when to look again

### Good answer

I'd ask one question first: which number would change our choice? For example, "If we have more than fifty thousand messages per second, option B wins."

Then we make two guesses, a low one and a high one. Let us say between two hundred and three thousand per second. Even the high guess is far below the line. So the number that we don't have isn't important, and we can decide today.

If the guess is on both sides of the line, I do a small trial for two days. I test only the biggest doubt, not everything.

If it's still open, I take the one that is easier to leave. The code talks to the broker in one place.

Then I write it down: we assumed at most three thousand per second. If we ever see ten thousand, we look again, long before the line.

I'd wait only if waiting is cheap and the choice can't be undone.

### Many people say

"Then we take the biggest one, so we are safe for all cases." This feels safe, but the team pays each day for the power it doesn't use: more to learn, more to run, more that can fail. Also this choice needs a reason.

### Follow-up

Six months later the traffic is twenty times higher than your high guess. Was the decision wrong?

### Follow-up answer

The guess was wrong, but the way of deciding was good, because we notice it now and know what to do. The record shows the line that we have crossed. I'd check what else was built on the same guess. Then we make a new decision with real numbers, and nobody has to defend the old one.

## Q4 · Three years ago, our architects wrote, "No customer data in the cloud." Today, teams send this data around in spreadsheets, because the old system can't do what they need. The author of the rule is now your boss. What do you do?

seconds: 150

### Points

- Reads first why the rule was made
- Asks what is different today, not who was wrong
- Shows that the way around is more dangerous than the cloud
- Speaks with the boss alone, before any meeting
- Brings security and legal people in early
- Writes a new decision that replaces the old one, and keeps both

### Good answer

First I read the old record. Perhaps the reason was a contract, or no cloud region in our country, or no experience. I check each reason today. Some may still be true.

Then I look at the real life. The rule should protect customer data. But now this data lies in spreadsheets in mailboxes, without any control. So the rule has the opposite effect.

I talk to my boss alone, before any meeting. I don't say, "Your rule was wrong." I say, "In that situation I'd probably have decided the same. Two of the three reasons are gone, and I found forty spreadsheets. Can we look at it together?"

Then I invite security and legal, because they must agree. We start with one kind of data and clear conditions.

At the end there's a new decision record. It says, "replaces number twelve", and number twelve gets the note, "replaced". The next architect must see both.

And the spreadsheets need a date when they end. If not, we have both problems.

### Many people say

"I'd show with a presentation that the old decision was a mistake." Maybe the facts are right, but now the boss must defend themselves in front of others. The rule was made for another time. Speaking about what has changed makes it easy to agree.

### Follow-up

Your boss says, "No, the rule stays." What now?

### Follow-up answer

I ask what would have to be true for a yes, so I know if there is a way. Then I ask for help with the real danger: the spreadsheets must stop, so the teams need another tool inside our own data centre. I write down the risk and who accepts it. I don't build a secret way around the rule.

## Q5 · Two senior developers fight about GraphQL or REST for a month. You let the team vote, and it ends nine to seven. Was this a good solution?

seconds: 120

### Points

- Not for this one: a vote counts opinions, not reasons
- Nearly half the team lost and may work against it
- First agrees on what is important, then compares the options
- Each side explains the strong points of the other side
- One named person decides after hearing all, with a date
- A vote is fine for small things that are easy to change

### Good answer

It ended the fight, but I don't think it was good. Nine to seven tells me that people have different wishes. And seven people now wait for the first problem to say, "We told you."

I'd go one step back. In most such fights, the two people don't disagree about facts. They have different goals. One thinks of the mobile team, which wants to get many things in one call. The other one thinks of partners and caching. So first we agree on the goals and their order, without naming any technology.

Then I ask each of them to explain the best points of the other option, until the other one says, "Yes, that's it."

Then one person decides, with a date that everybody knows before. This can be me, or better the lead of the team that must live with it. The decision and the open doubts of the others are written down.

A vote is fine for small things, like the name of a meeting room or the code style.

### Many people say

"A vote is fair, and the team must accept the result." It's fair as a way to count. But the people who vote don't all know the topic, and not all of them must run it at night. A technical choice needs reasons that still help when someone asks later.

### Follow-up

The one who lost follows the decision, but complains in each meeting. What do you do?

### Follow-up answer

I talk with them alone. I ask which of their worries we didn't answer. If there is a real one, we write it down with a sign to watch, like "if caching becomes a problem, we look again". Then I ask them clearly to support the decision until that sign appears. Most people can do this when they feel heard.

## Tips

- Always say the price of your own choice. It makes the rest of your answer believable.
- Before you compare options, say if the decision can be undone. This decides how much time it deserves.
- Speak about old decisions with respect: "It was right for that time. This is what has changed."
