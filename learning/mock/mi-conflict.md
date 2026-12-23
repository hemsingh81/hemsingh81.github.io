---
title: When two good people stop talking
topic: Leadership
level: Senior
minutes: 25
interviewer: Divya
role: Product manager
read: daily-team-conflict, daily-difficult-conversations
summary: Silent seniors, endless code reviews, a quiet junior with an important point, and a decision of your lead that you don't like.
---

## Intro

Hi, I am Divya, a product manager. I work with six technical teams, and the hardest problems there were never about code. I will describe some moments from daily work. Tell me what you would really do, also when it is not comfortable.

## Q1 · A new team lead tells you proudly: "In my team, we never have a conflict." Are you happy for the team?

seconds: 90

### Points

- Not yet: no open conflict can also mean that people are afraid or don't care
- Looks for signs, like complaints after the meeting or decisions that come back
- Asks for one example of a disagreement and how it ended
- Separates conflict about the work from conflict about a person
- Conflict about the work is useful, conflict about a person does damage

### Good answer

Not yet. First I want to know if they agree, or if they are only silent.

People who build something together must see things differently sometimes. If I never hear it, it probably happens in another place: in private chats, or after the meeting. A typical sign is a decision that comes back every two weeks, because somebody never agreed and never said so.

So I would ask the lead one question: "When did somebody last change your mind?" If there is an example, I am happy. Then the team disagrees in a calm way, and the lead simply doesn't call it conflict. If there is no example, I get worried.

I also separate two things. A conflict about the work, for example "this design loses orders", is useful, and I want more of it. A conflict about a person, "they never listen", does damage, and I want to see it early. A team without the first kind often makes weak decisions, and everybody notices it too late.

### Many people say

"Yes, that is great, a good team works in harmony." It is a friendly answer, but it takes silence for agreement. The interviewer wants to hear how you would check which of the two it is.

### Follow-up

You sit in their next meeting. Everybody agrees with the lead after two minutes. What do you do?

### Follow-up answer

I don't criticise it in front of everybody. After the meeting I suggest one change to the lead: before the decision, everybody writes down one risk, alone, for two minutes. Then we read them out. It is much easier to name a risk when you were asked for one. If the lists are still empty, the decision was perhaps really simple.

## Q2 · Two of your seniors no longer speak to each other. A junior carries messages between them. Each senior tells you privately that the other one is the problem. What do you do first?

seconds: 150

### Points

- Frees the junior from the messages at once
- Hears each side alone, and asks for facts and examples
- Doesn't take a side, and doesn't carry messages either
- Brings both together to talk about the work that suffers
- Agrees on a few rules for working together, not on friendship
- Looks again after two weeks, with a clear next step if nothing changes

### Good answer

First I free the junior, on the same day. A junior can only lose in this place. I tell both seniors: "From today, you talk to each other or to me, not through a junior."

Then I speak with each one alone, for half an hour. I ask what happened, with examples, and what they need. I don't say who is right. And I don't tell one what the other said, or I become the new messenger.

After that we sit together. I start with the work, not with feelings: "The import was built two times last month, because you did not talk. That cost us eight days." Then each one says what they need, and we write two or three rules. For example, interface changes are discussed the same day, in a call.

They don't have to be friends. They have to work together.

After two weeks I check. If nothing has changed, I say clearly that this is now part of their job performance, and I involve their manager.

### Many people say

"I would bring them together in one room, and they must solve it like adults." Without a talk alone first, both only defend themselves. And this answer forgets the junior, who suffers most and has the least power.

### Follow-up

In the private talk, one of them says: "I tell you something, but please do nothing with it." What do you say?

### Follow-up answer

I stop before I hear it. I say: "I can keep many things private. But if a person is being hurt, or a rule is broken, I must act." Then the other person can decide. A promise of full silence that I have to break later would destroy more trust than an honest limit now.

## Q3 · A pull request is nine days old and has more than sixty comments. Author and reviewer are both good developers. Half of the comments are about names and style. How do you end this?

seconds: 120

### Points

- Ends the writing and brings both into a short call
- Sorts comments: must change before merge, or only an idea
- Taste goes to an automatic formatter or a written team rule
- Sees the deeper reason: a design decision was never made before the code
- Agrees on who decides when two people can't agree

### Good answer

I bring both into a call today, twenty minutes, with the code on the screen.

We sort the comments into two groups. "Must change": a mistake, a security problem, something that breaks. "Idea": all the rest. In a case like this, perhaps six of the sixty are real. The author repairs those six, and we merge tomorrow.

Then I look at why it happened. Names and style should not be a talk between people. A formatter does it, and a short list of team rules does the rest.

But often the style comments hide something bigger: the reviewer doesn't like the design, and they saw it for the first time when it was finished. The review is then the first design talk, nine days too late. So for bigger changes, we agree on the design with half a page before anybody writes code.

And we need one rule for the end: if two people can't agree in one call, the owner of this part of the system decides.

### Many people say

"We need a rule that a review must be finished in 24 hours." It sounds good, but then the same fight is only faster, or people approve without reading. The rule doesn't touch the reason for the sixty comments.

### Follow-up

The author had enough. They merged it at lunch, without approval. Now the reviewer is furious.

### Follow-up answer

First the risk: I check if one of the "must change" points is now in the main branch, and if yes, we take the change back. Then I talk to the author alone. I understand the frustration, but nobody goes around the review. And I close the hole: if the system allows this merge, the rule existed only on paper.

## Q4 · In the design meeting, two people spoke for fifty of sixty minutes. Afterwards Neha, a junior, writes to you: "I think the design loses data, but I didn't want to say it." What now?

seconds: 120

### Points

- Thanks her, and first checks if the data problem is real
- Asks her how she wants the point to be raised
- Names her as the source, if she agrees
- Changes the form of the meeting, for example first write, then speak
- Doesn't tell her only to be braver

### Good answer

I answer her at once: "Thank you. Can you show me?" The data problem comes before the people problem. We look at it for ten minutes. Let us say she is right: if the service restarts at a bad moment, orders are lost.

Then I ask her how she wants to bring it up. Perhaps she explains it herself in a small group. Perhaps I open the topic and she shows the example. If I present it alone, I say: "Neha found this." If I left out her name, she would never write to me again.

After that I change the meeting, not Neha. We share the design one day before. In the meeting, everybody writes questions for five minutes, in silence. Then each person reads one, and the juniors begin. The two loud people are not bad people. They only fill the empty space that we give them.

And I tell those two privately what almost happened. Most people who talk a lot don't know it.

### Many people say

"I would tell her that she must have more courage, and that nobody bites here." It is meant kindly, but it makes the problem hers. For two people who are heard, the meeting works. For the others, the form is wrong.

### Follow-up

You check it, and she is wrong: the data is safe. What do you do?

### Follow-up answer

I show her why it is safe, and I say that the question was good, because the document didn't explain it. Then we add that explanation to the design. If she only hears "you are wrong", this was her last message. I want ten warnings with nine mistakes, not one silence with a real problem.

## Q5 · Your lead, Arjun, chose a design that you find wrong. You told him, he listened, and he decided. On Friday a colleague asks you at the coffee machine: "What do you really think about it?" What do you answer?

seconds: 120

### Points

- Tells no lie: says openly that another way seemed better
- Gives the lead's reason fairly
- Says clearly: it is decided, and I help to build it well
- Knows what would open the decision again, and says it openly
- Exception: danger, broken law or harm to people goes higher, openly

### Good answer

I tell the truth, and I tell all of it. Something like this: "I preferred another way, and I told him. He sees a big value in being ready before the summer, and that is a fair reason. It is decided now, and I will help to make it good."

There are two easy mistakes here. One is to lie and say "I love it". My colleague knows me and will not believe me next time. The other is to roll my eyes and say "well, you know him". That feels honest, but it is not. It starts a second discussion behind his back.

I also want to know when we look at it again. So I asked him before: "If the import takes more than one hour, can we talk again?" This is written in the decision.

There is one exception. If people can be hurt, or we break a law, I don't just follow. Then I go to the next level. But I tell my lead first that I do it.

### Many people say

"I would say that the lead is always right and I follow him." It sounds loyal, but nobody believes it, and it hides information. Loyal means: honest to him before the decision, and fair about him after it.

### Follow-up

Two months later, the design fails exactly as you said. What do you tell your lead?

### Follow-up answer

Not "I told you so". He knows it. I say: "The import now takes ninety minutes. We agreed to talk again at sixty. I have two ideas for how we get out." If the team is asked what we learned, he can say it himself. When he does, it helps the team much more than my victory.

## Tips

- Say first what you do today, then what you change so that it doesn't come back.
- Never make one person in the story stupid or evil. The interviewer imagines that you talk about them like this one day.
- Bring one fact about the work, like eight lost days. It is easier to accept than a sentence about character.
