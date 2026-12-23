---
title: Tell me about a time when it was difficult
topic: Leadership
level: Senior
minutes: 25
interviewer: Divya
role: Product manager
read: daily-team-conflict, daily-feedback, daily-difficult-conversations, ea-leading-influence
summary: Hard feedback, conflict, failure and leading people who don't report to you. Five stories, told in the STAR order.
---

## Intro

Hi, I am Divya, I am a product manager and I work with your future team every day. I will not ask about technology. I want to hear real situations from your work, also the ones that did not go well. Please tell me what you did yourself, not only what the team did.

## Q1 · Tell me about feedback that was hard to hear. What did you do with it?

seconds: 90

### Points

- Situation: names who gave the feedback and what they said
- Admits that it hurt or surprised
- What I did: asked for an example, did not defend myself
- Result: shows a change that others could see, with a number
- What I learned: one clear sentence

### Good answer

Two years ago, my manager told me: "In design meetings you answer so fast that the younger people stop talking." I was surprised, and honestly it hurt. I thought I was helping.

I did not defend myself. I asked for an example, and he gave me two from the same week. He was right. In one meeting, a junior had the correct idea, and I had moved on before she finished.

So I changed one thing. In each design meeting I speak last. First I ask two other people for their view.

After about two months, we counted. Before, nearly all design proposals came from me and one other senior. Now four of ten came from the rest of the team. And one of them, about caching prices, saved us a full server.

I learned that being fast is not the same as being helpful. And I now ask for feedback every three months. I don't wait until someone is brave enough.

### Many people say
"My manager said that I work too hard and should take more breaks." Many say this, because real criticism feels dangerous in an interview. But it's praise, and Divya notices it at once. She still doesn't know how they react to a hard sentence. A small true story is less risky than a perfect one.

### Follow-up

And feedback that you think is wrong? What do you do then?

### Follow-up answer

I say thank you and wait one day, because at first everything feels wrong. Then I ask one or two people that I trust if they see it too. If they do, I was the one who was wrong. If not, I go back and explain my view calmly. Even then, there is often a small true part.

## Q2 · Tell me about a time you and a colleague did not agree on a technical decision.

seconds: 120

### Points

- Situation: explains both views fairly, also the other one
- Talks to the colleague alone, not in front of everyone
- What I did: agreed on measures first, then tested both ideas
- Result: gives the decision and a number
- What I learned: something about myself or about conflict
- Shows the relationship was still good after it

### Good answer

In a delivery project, a senior colleague wanted to use a message queue between two services. I wanted a simple direct call. In the team meeting we both repeated our view three times, and the others looked at the table.

So I asked him for a tea, only the two of us. I first said his argument in my own words: if the second service is down, orders must not be lost. Then mine: we were four people, and a queue is one more thing to operate.

We agreed on what matters before we looked at solutions: no lost orders, and an answer in under one second. Then we tested both for two days. With the direct call, we lost 40 of 10,000 orders when we restarted the other service. With the queue, none.

So he was right, and I said it in the next team meeting, by his name.

I learned to agree on the measure first. After that we worked together very well.

### Many people say
"We discussed it, and in the end I convinced him with good arguments." It may be true, and it sounds strong. But we don't hear what the colleague wanted, or why. If the candidate is right in every story, the interviewer asks herself how it feels to work next to this person.

### Follow-up

And what if the test had shown no clear winner?

### Follow-up answer

Then we take the option that is easier to change later, or the person who will run it decides. I don't want a third week of discussion. We write down the reason and a date to look at it again. If it isn't my option, I support it fully, also when others ask me.

## Q3 · Tell me about a failure that was really your fault.

seconds: 120

### Points

- Situation: a real failure with a real effect, not a hidden strength
- Says "I" clearly and does not blame others
- What I did: informed people early and repaired the damage
- Result: gives a number for the damage and the recovery
- What I learned: a change in the process, not only "be careful"

### Good answer

I once stopped our order system for 50 minutes, in the middle of the day. I had written a script to change a large table. I had tested it only with a few thousand rows. In production there were 60 million. The table was locked, and no customer could order. We lost about 700 orders.

The mistake was mine alone. A colleague had asked, "did you test it with real size?" and I said it would be fine.

When I saw the alarm, I told the team at once: "This is my change, I am stopping it." Then I wrote to the business what had happened, and helped support to contact customers. Around 400 of them ordered again.

Every database change is now tested on a copy with realistic size, and the pipeline stops scripts that would lock a large table. In the next year we had more than 90 changes and no stop.

I learned to take a question like that as help, not as an attack.

### Many people say
"One project was late because the requirements changed all the time." Perhaps it happened exactly like this. But then it's the fault of somebody else, and Divya asked for their own. She will ask, "When did you notice it, and whom did you tell?" Often the real story begins there.

### Follow-up

How did your manager react, and how did you feel?

### Follow-up answer

I felt terrible for some days, I will not hide it. My manager asked for two things: the full truth, and a plan. She got both on the same day. I think this kept her trust. Since then, when a younger colleague makes a mistake, I first ask how we can help, and later how we can prevent it.

## Q4 · You need three teams to change something this quarter. None of them reports to you, and all are busy. How did you do that in the past?

seconds: 150

### Points

- Situation: says why the change was needed, with a number
- Asks each team what is in it for them
- What I did: made the change small and did a part myself
- Starts with one willing team and shows its result
- Result: how many teams moved, by when
- What I learned: people follow a benefit that they can see

### Good answer

In my last project, a customer problem could touch four services, but each one wrote its logs in a different way. To find one failed order took two hours on average. I needed three other teams to add one common number, a correlation id, to all logs.

First I asked each team about their problems. One team was often called at night. For them, faster searching was a real benefit. So I started there.

I wrote a small library and made the first change for them myself, so their work was half a day. After two weeks, they found a night problem in ten minutes. Their lead showed it in the common meeting.

The second team came by itself. The third said, "next quarter". I asked their manager for half a day, with the numbers. All three were ready in ten weeks, and the search time went from two hours to 15 minutes.

I learned that people follow a benefit that they can see, not a good argument.

### Many people say
"I escalated it to management, and then the teams had to do it." Sometimes this is necessary, and it can work once. But the teams do only the minimum, and next time they answer more slowly. The question asks what the candidate can reach without an order from above.

### Follow-up

When do you go to the manager above, and how do you do it without making enemies?

### Follow-up answer

Only after I have talked to the team directly and really offered help. And I tell them first: "I will ask your manager for half a day, because I can't solve the priority with you alone." So it is not a surprise. To the manager I speak about priorities, never about bad people.

## Q5 · Who is the most difficult person you have ever worked with?

seconds: 120

### Points

- Describes behaviour, not character, and gives no name
- Shows interest in why the person behaved like that
- What I did: spoke directly about one clear example
- Names my own part in the problem
- Result: what became better, and what did not
- What I learned: something I still use

### Good answer

I will not use a name. In one project, a tester sent back almost everything I delivered, with long comments, visible for the whole team. I was angry. For two weeks I answered in the same tone. That was my part, and it made things worse.

Then I asked him for a talk. I used one example: "Yesterday I got 14 comments on a small change. Four were bugs, and ten were about style." He told me that in his last project he was blamed for a serious bug in production. So now he wrote down everything.

We agreed on two things. He marks which comments must be repaired before the release. And I show him a change early, before it is finished.

The comments fell from around twelve to three or four per change, and we released two days earlier on average. We did not become friends, and that is fine.

I learned to ask "what is this person afraid of?" before I decide that someone is difficult.

### Many people say
"I get on well with everybody, I've never had a difficult colleague." It's meant to sound friendly. But after some years at work, hardly anybody believes it. Divya may think that they avoid problems or don't notice them. The question is less about the other person and more about the candidate.

### Follow-up

And if talking had not helped at all?

### Follow-up answer

I would have tried a second time, with a clear wish: "please send style comments to me directly". If nothing changes and the work suffers, I would go to our common lead, tell him that I am doing it, and bring examples, not feelings. I must work well with everyone, but I don't have to solve it alone.

## Tips

- These stories are invented. Use a true story of your own, because a good interviewer asks three more questions.
- Prepare six true stories in this order: situation, what I did, result with a number, what I learned.
- Say "I" for your own work and "we" for the team. If you only say "we", nobody knows what you did.
