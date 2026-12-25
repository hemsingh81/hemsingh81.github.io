---
title: New here, and everybody is watching
topic: Leadership
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: ea-leading-influence, ea-what-is, dl-team
summary: The first weeks as an architect in a new company, with one question for everybody, a first small win, "we tried that", and the things you leave alone.
---

## Intro

Hi, I am Meera, the CTO. I have seen very good architects fail here in their first three months, and never because of technology. So imagine that you have started with us. I will take you through some moments of these weeks.

## Q1 · It is your first week. You can talk to fifteen people, but you may ask everybody only one question, the same one. Which question, and who is on your list?

seconds: 90

### Points

- An open question about daily pain, not about technology
- The same question for all, so the answers can be compared
- Not only managers: also support, operations and testing
- One person who joined some months ago and still sees strange things
- Writes down their words and gives the result back to them

### Good answer

My question is: "What was harder last week than it should be?"

If I ask "What do you think about our architecture?", I get opinions, and everybody is careful. With "last week" I get a real story. For example: "I waited two days until somebody gave me a test account."

On my list are some leads, of course. But the best answers come from other places. Somebody from customer support knows what breaks. Somebody from operations knows what wakes them up at night. A tester knows which part everybody is afraid of. And I want one person who started about three months ago. They still see what is strange here. After a year, nobody sees it any more.

I ask all fifteen the same thing. If seven people from different teams say "test accounts", I have found something, and nobody can say that it's only my opinion.

At the end of the second week I send all of them one page: "This is what I heard."

### Many people say

"I would ask for the documentation and the architecture diagrams first." You should read them too. But they show how somebody wanted the system to be, maybe three years ago. People can tell you how it is today, and what it feels like.

### Follow-up

Two people give you opposite answers. One says that releases are too slow, the other that they are too fast. Who is right?

### Follow-up answer

Maybe both. I ask each one for the last example. One waited three weeks for a small text, the other had two bad nights after big releases. So both have the same problem: releases are big and rare. If I had chosen a side in the first week, I would have lost one of them and missed the reason.

## Q2 · You want one good result in your first six weeks. Three ideas: a standard for all APIs, a new cloud plan, or the repair of a test system that breaks every Monday. Which one do you take?

seconds: 120

### Points

- The test system: many people feel it each week
- It can be finished in the time, and everybody sees the result
- Needs no permission, and nobody has to change their work for it
- First asks who has tried it before and why it is still broken
- A standard comes later, when people trust you
- The team that helped gets the thanks

### Good answer

The test system, without a doubt.

The cloud plan is only a document after six weeks. The API standard is typical for a new architect, and it's a mistake at this time. It gives work to everybody, and the use comes much later. After four weeks I have no right yet to ask for that.

The test system hurts forty people each Monday. If it works on a Monday, everybody notices before lunch. That is what I need: a result that I don't have to explain.

But I'm careful. When something is broken for so long, there is a reason. So I ask first: "Who tried to repair it?" Maybe somebody knows the cause exactly and never got two days of time. Then I get those two days for this person.

And when it works, I write: "Swati and Deepak repaired it." Not me. Next month I'll come to these people with the API standard. Then they remember who helped them on Mondays.

### Many people say

"The standard, because an architect should think about the big picture." The big picture is your job, that's true. But in week four it is only your picture. People follow somebody who has already solved one of their problems.

### Follow-up

Swati, who looks after the test system, says: "So the new architect thinks that I do bad work."

### Follow-up answer

I go to her first and ask: "What would you do if you had one week for it?" Then we do her plan, not mine, as long as it can work. And she shows the result in the team meeting. If I repair it without her, I win a test system and lose a colleague.

## Q3 · In your third week you suggest automatic checks between the teams' interfaces. The room goes quiet. Then somebody says: "We tried that two years ago." What do you say next?

seconds: 120

### Points

- Says "tell me about it", and really wants to hear it
- Asks what they hoped for and what stopped it
- Finds out if the reason still exists today
- Accepts that not doing it can be the right answer
- Offers one small try which avoids the old reason

### Good answer

I say: "Good, then you know more about it than I do. What happened?" And then I am quiet.

These people already paid for an experience that I can have for free. In my story they say: "We wrote the checks, and they were red all the time, because the other team changed things and didn't care. After two months we switched them off."

Now I know the real reason. One team broke the checks of the other, and nobody had to repair it.

So I ask: "Is this still the same today?" If yes, my idea will fail again, with the same end. Then I solve that first, or I leave the idea.

If something has changed, for example both teams now have the same lead, I offer something small: "One interface, two teams, four weeks. The check runs in the pipeline of the team that makes the change, so they see it first. If it's red for a week and nobody cares, we stop."

### Many people say

"I'd explain that it works well in other companies, and that it was probably done wrong." Maybe it was. But now you have told the whole room that they were not good enough, and you still don't know why it failed.

### Follow-up

Later you learn who stopped it two years ago. It was me, your boss. What do you do?

### Follow-up answer

I ask you directly, in our next talk: "I heard that you stopped the interface checks. What did you see at that time?" You had a reason, maybe the release was in danger. Then I ask what you would need to see today to try it again. I don't want you to hear about my small test from another person.

## Q4 · The documents say that the architecture board decides. After a month you notice the truth: nothing happens here without Suresh from operations. He has no title, and he has been here for fifteen years. What do you do with this knowledge?

seconds: 120

### Points

- Doesn't fight it: his influence comes from experience
- Talks to him early, before the meeting, not after it
- Asks for his reasons, because he knows what breaks in production
- Brings his reasons into the written decisions
- Sees the risk: all depends on one person, and new people don't know it

### Good answer

First, I don't treat it as a scandal. If people have asked him for fifteen years, he was probably right very often.

So with every bigger idea I go to him early, with a tea and a half-finished drawing. Not to get his permission, but to ask: "What will go wrong with this at night?"

But I also see a problem. His knowledge is only in his head. New colleagues don't know why their idea died, they only feel it. And if he is ill for a month, we decide without the most important knowledge.

So I write his reasons down, and he sees it. In the decision document we put: "Suresh: this needs a second network path, because of what happened in the storm." It has his name on it, and others can learn from it.

After some time I would ask the board if he should simply be a member.

### Many people say

"I would make clear that decisions belong to the board, as the process says." On paper you are right. But the board can decide, and then it is simply not done. You will have made an enemy of the one person who could tell you why.

### Follow-up

He says about your idea: "This will not work here." He gives no reason. What now?

### Follow-up answer

I don't argue. I ask for the picture in his head: "What do you see happening on the first bad day?" Mostly a story comes, and the story holds the reason. If really nothing comes, I offer him a test that he can design himself. When he chooses how to break it, and it doesn't break, he will tell the others.

## Q5 · You find a program from 2009. It runs every night, has no tests, and one line in it multiplies by 0.97 with no comment. Everything in you wants to clean this up. Do you?

seconds: 120

### Points

- Not in the first ninety days, if it works and nobody changes it
- The strange line probably answers a real case from that time
- Finds out who uses the result, and asks them about the number
- Real risk: can we still build it, start it and restore it?
- Writes down what was learned, and secures the code
- Old is not the same as dangerous

### Good answer

No, not in my first ninety days. It has worked every night for many years.

The line with 0.97 looks like a mistake. But somebody wrote it for a reason. Maybe a supplier gives three percent back. If I remove it because it is ugly, the first person to notice is that supplier, or our accountant at the end of the year.

So I look for the people, not for the code. Who gets the result of this program? I show them the number. Perhaps somebody in purchasing laughs and says: "Ah, the deal with the sugar factory!" I write that down.

Something else worries me more than the style. Is the source code in our repository, and is it the version that really runs? Could we start it on another machine tomorrow? If the answer is no, this is my real task, and it's a small one.

I would build it new only when it must change often, or when the machine under it goes away. Being old is not a reason.

### Many people say

"Of course, this is exactly what I'm here for: old code without tests is a risk." It is a risk when somebody changes it, and nobody does. In your first weeks, you would be the one who changes a thing that works, without knowing what it does.

### Follow-up

Operations tells you: the server where it runs will be switched off in two months.

### Follow-up answer

Then it moves up on my list. I first try to move it as it is, with the 0.97, to a new machine. We let both run side by side for some weeks, including one end of month, and compare the results each night. When they are the same, the old one goes off.

## Tips

- Talk about people by their problem, not by their position in the company.
- Say what you would not do in these weeks. It shows more experience than a long list of plans.
- Give away the success. The interviewer listens to whether you say "I" or "they" at the end of the story.
