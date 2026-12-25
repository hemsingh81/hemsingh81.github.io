---
title: With the client, before anything is built
topic: Leadership
level: Architect
minutes: 25
interviewer: Sandeep
role: Head of department
read: daily-client-ideas-to-projects, daily-stakeholder-management, daily-influence-negotiation, daily-case-studies-architect, daily-difficult-conversations
summary: First meeting, unclear needs, honest estimates and saying no in a full room. Shows if a client can trust you.
---

## Intro

Hello, I am Sandeep, I lead the department that works with our clients. Before I send an architect to a client, I want to know how he or she behaves in the room. So please answer as if I were watching you there.

## Q1 · Tomorrow you meet a new client for the first time. How do you prepare, and what do you want to have at the end?

seconds: 90

### Points

- Learns about the client's business before the meeting
- Finds out who will be in the room and what they decide
- Brings a few open questions, not a finished solution
- Lets the client talk most of the time
- Ends with goal, open questions and a next step in writing

### Good answer

I prepare for the people and the business, not the technology. I read how the company earns money, what is new there, and what our sales colleague already knows. I ask who will be in the room, who decides, and who will use the system later. These are often three different people.

Then I write five or six open questions. For example: "What happens today, step by step?" "Why is this important now?" "How would you see in one year that it was a success?" I don't bring a finished solution. If I do, we talk about my solution and not about their problem.

In the meeting, the client should talk about 70 percent of the time. I listen and repeat what I understood.

At the end I want three things: the goal in one sentence that everyone agrees with, a list of what we don't know yet, and a next step with a date. The same day, I send this in a short email, so mistakes show early.

### Many people say
"I prepare slides about our company, our projects and a possible architecture." Some clients want to see this, so it's good to have it ready. But after forty slides, the hour is over, and we know as little as before. Many clients are also too polite to say that our picture doesn't fit.

### Follow-up

After ten minutes the client says: "Stop the questions, show me what you can do." What do you do?

### Follow-up answer

I respect it. I tell a short example of a similar problem, without the client's name, and what we did. Then I connect it: "There the difficult part was old data. How is it with you?" So the client gets something, and I still learn. Next time I would start with the example.

## Q2 · A client says: "We need an AI platform." More he cannot tell you. How do you get to something we can build?

seconds: 120

### Points

- Does not say yes or no to the word platform
- Asks which problem or number should get better
- Watches real users at their work, not only managers
- Chooses one small use case with clear value
- Agrees how success is measured before building
- Writes down what is not included

### Good answer

I don't argue about the word platform. Behind it there is usually a worry or a wish. Maybe the board asked, "what do we do with AI?" So I ask: "Which work is too slow or too expensive today? If one thing were better in six months, what should it be?"

Then I ask to see the real work. I sit one day with the people who do it. Managers tell me how it should be. The users show me how it is.

For example, an insurance client wanted an AI platform. We saw that people spent three hours per day reading letters and typing data. That was a real problem with a number.

So we proposed one small thing: read one type of letter, with a person who checks the result. Eight weeks. Success means that 80 percent of letters need no correction. We also wrote what is not included.

If it works, we add the next letter type.

### Many people say
"I organise a workshop and collect all the requirements." A workshop is useful, but a little later. This client can't say more than "AI platform" today. In the room, we'd get a long list of wishes, and each one is important to somebody. Still nobody has seen one user at work.

### Follow-up

Two managers of the client want completely different things. Who do you follow?

### Follow-up answer

Neither of them alone. I write both wishes down, side by side, with the value and the cost. Often there is a common part to start with. If not, the person who pays must decide, and I ask for that decision in a short meeting. It isn't my job to choose, but I must make the choice clear.

## Q3 · The client wants a price and a date by tomorrow. Half of the requirements are not clear. What do you give him?

seconds: 120

### Points

- Gives a range, not one exact number
- Writes the assumptions that the range depends on
- Names the biggest unknowns and what they could change
- Offers a short paid discovery phase to make it exact
- Compares with similar projects and asks the team
- Does not cut the number only to please the client

### Good answer

I give him something tomorrow, because "I can't say" doesn't help him. But I give a range, not one number.

I cut the work into parts, compare with similar projects, and ask one or two people from the team. Then I say, for example: "With what we know today, it is four to seven months. I will tell you why the range is wide." The two largest unknowns are the old data and the connection to the billing system. If the billing system has a good interface, we are near four. If not, near seven.

I write the assumptions next to the number.

Then I offer the next step: three weeks of discovery at a small fixed price. We look at the data, test the connection and agree the first release. After that, the range is much smaller.

What I don't do is say three months because he looks unhappy. Then I am friendly for one day, and we have a problem for a year.

### Many people say
"I can't give a number before the requirements are clear." This is honest, and I understand it. But the client must tell somebody something tomorrow. Without our number, they invent one or take it from another company. People remember this first number, and our conditions are not written next to it.

### Follow-up

He says: "Another company told me three months." What do you answer?

### Follow-up answer

I stay calm and don't speak badly about them. I say: "Maybe they know something I don't, or they plan a smaller part. Ask them what is included, especially old data and testing." Then I offer: "If three months is the fixed point, let us see what we can really deliver in three months." That's an honest choice.

## Q4 · In a workshop, the client's sales head tells everyone that offline mode will be in the first release. You know that is not possible. All look at you. What do you say?

seconds: 120

### Points

- Speaks up now, because silence sounds like agreement
- Stays polite and does not make the person look bad
- Asks what need is behind the wish
- Explains the reason in simple words, without technical detail
- Offers something that is possible in the first release
- Speaks with the person alone afterwards and writes it down

### Good answer

I have to speak now. If I stay silent, everyone believes that it is agreed.

But I stay polite. I say: "Offline is important, I understand that. Before we fix it for the first release, let me check one thing. When do your people need it?" Maybe he says: "At the customer, in the basement, there is no network. They must see the prices."

Then I explain simply: "To see data without a network is possible early. To change data without a network is much harder, because two people can change the same order, and we must decide who wins. I can't promise this second part for the first release."

And I give an offer: "In release one, the price list and customer data can be read offline. Changing orders offline, we plan for release two, and I will bring you a date next week."

After the workshop, I talk to him alone, so he does not feel attacked. Then I send the agreement in writing to all.

### Many people say
"I say nothing in the workshop and talk to him alone later, to be polite." The intention is kind. But everybody leaves the room with a promise and tells their own teams. One private talk doesn't reach all these people. Later they remember that the architect was there and didn't disagree.

### Follow-up

He gets angry and says: "Then you are the wrong partner for us." What now?

### Follow-up answer

I don't argue in front of everyone. I say: "I hear that this is very important. Let us two talk directly after the meeting." Alone, I ask what is behind it, and I repeat the honest limit. I also inform my manager the same day. I'd rather lose some peace today than promise something that fails in six months.

## Q5 · The client has already decided: microservices and Kubernetes, for an internal app with two hundred users. He pays for it. Do you just build it?

seconds: 120

### Points

- Does not start building silently, and does not refuse at once
- Asks why he wants it, there may be a good reason
- Shows the cost of running it, in people and money
- Offers a simpler option that can grow later
- Accepts his decision if he understands the risk, in writing
- Says where the border is: safety, law or harm to users

### Good answer

I don't just build it, and I don't refuse either. First I ask why. Maybe the company already runs twenty systems on Kubernetes and has a good team for it. Then it can be sensible.

If the reason is "everybody does it", I show what it means. We would have ten services to deploy, watch and repair. He needs people for this every month, not only now. I put two options on one page: cost to build, cost per year, time to the first release.

My recommendation is one application with clear modules. If one part must grow later, we can take it out.

Then it is his decision. He pays, and he may know something that I don't. If he still wants it, and it does no harm, I write down my advice and his decision, and then I do it as well as I can. I don't complain later.

There is a border. If it is unsafe for users or against the law, I don't build it.

### Many people say
"The client pays, so we build what he wants." It's true that the decision is his. But he also pays for our advice. When the monthly cost surprises him in a year, he will ask, "Why did nobody tell me?" The answer "you wanted it" will not save the relationship.

### Follow-up

Does it not look weak, when you build something you advised against?

### Follow-up answer

No. Weak is to say nothing, or to say yes and complain in the kitchen. I gave clear advice with numbers, and an adult person decided. I also agree on a check: after three months we look at the cost and the speed together. If I was right, changing is easier. If I was wrong, I have learned something.

## Tips

- Say the exact words you would use in the room. This is much stronger than "I would communicate it well".
- A "no" is easier to hear when an offer comes in the next sentence.
- The examples here are invented. Prepare two true client stories of your own, without the client's name.
