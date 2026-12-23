---
title: Enterprise architecture that people really use
topic: Leadership
level: Architect
minutes: 25
interviewer: Anita
role: CIO
read: ea-what-is, ea-governance, ea-tech-strategy, ea-capabilities
summary: Forty teams, two bought companies, old systems and a new database. Shows if you can guide without stopping people.
---

## Intro

Good afternoon, I am Anita, the CIO. We have had architects who made beautiful drawings that nobody used. So I will ask how you make architecture useful for the business and for the teams. Please use examples, not frameworks.

## Q1 · What would I lose if I had no enterprise architect?

seconds: 90

### Points

- Says every project would be good alone, but not together
- Gives a business example, such as paying twice for one thing
- Names the link between business plan and systems
- Says the work is about decisions, not about drawings
- Compares with a solution architect, who looks at one solution

### Good answer

You would not notice it in the first month. Every project would still have its own architect and make good choices for itself. But nobody would look at all of them together.

After two years you would see it. Three teams have bought three different tools for the same job. The customer has a different address in four systems. And when the business wants to open in a new country, nobody can say which systems must change.

A solution architect asks: is this a good solution for this project? I ask: is it good for the whole company, and does it fit where the business wants to go? So my main product is not a drawing. It is better decisions about where to put money, what to share and what to switch off.

For example, if your plan is to grow in online sales, I would show which five systems stop that today, and in which order we should change them.

### Many people say
"You would have no standards and no documentation, and every team would use a different technology." It may be true, but the CIO asked about a loss. Different technology is only the reason. The loss is what follows: we pay three times for the same thing, or a customer must tell us a new address four times.

### Follow-up

How would I see after one year that you were useful?

### Follow-up answer

I would agree on three or four numbers with you at the start. For example: how many old systems we have switched off, how long a new partner connection takes, and how fast a team gets an architecture decision. And one softer sign: teams call me before a decision, not after it.

## Q2 · My teams say the architecture board is slow and only says no. I have forty teams. How would you guide them?

seconds: 120

### Points

- Uses a few principles, each with a reason and a cost
- Lets teams decide alone when a choice is easy to change back
- Keeps the board for few, large, expensive decisions
- Puts rules into templates and automatic checks in the pipeline
- Gives answers in days, with a written decision
- Measures how long teams wait for an answer

### Good answer

I would first measure how long a team waits for an answer. Then I split the decisions. If a choice is small and easy to change back, the team decides alone and writes one page about it. Only the large ones, which are expensive and hard to change, come to the board. That is maybe five percent.

For the rest, I use a few principles, not fifty. A good principle has a reason and costs something. "We use good quality" helps nobody. "We buy standard functions and build only what makes us different" helps a team to decide.

Most rules should be automatic. A template for a new service already has logging, security and cost tags. The pipeline checks it. Nobody needs a meeting for that.

And the board must answer in five working days, in writing. If it says no, it must say what would be a yes. In one example company, only 12 of 200 decisions needed the board after this change.

### Many people say
"We meet every week and not every month, and we invite the teams." That is friendlier and a bit faster. But forty teams still wait for one small group. Some teams will stop asking and decide in secret. Then the board sees only the harmless questions, and the dangerous ones pass by.

### Follow-up

A team ignores a principle and is successful with it. What do you do?

### Follow-up answer

I go and ask why. Maybe the principle is old or wrong, and then I change it for everyone. If it is still right, I explain the cost for the others, for example support at night. We can agree on an exception, written down, with an end date. Success alone doesn't remove the cost.

## Q3 · Every team says they have technical debt and wants time for it. How do you decide what gets money?

seconds: 120

### Points

- Says technical debt is only important where it costs something
- Asks for the cost: lost time, incidents, risk or blocked plans
- Leaves ugly code alone if nobody changes it
- Connects the repair to a business plan that needs it
- Gives small repairs a fixed part of the normal work
- Checks after the repair if the promised effect came

### Good answer

I don't pay for ugly code. I pay for debt that costs us something. So each team answers three questions. What does it cost today, in hours or incidents? What happens if we wait one year? And which business plan is blocked by it?

An old system that nobody changes and that runs well can stay ugly. But a module that changes every week and breaks every month is expensive.

Then I use two ways. Small repairs belong to normal work. Each team keeps about 15 to 20 percent of its time for this, and doesn't need to ask. Large repairs are investments. They go on the roadmap next to business projects, with a cost and a result.

For example, one team wanted six months for a new order module. We found that only the price part caused 70 percent of the incidents. We repaired that part in seven weeks, and incidents fell from ten to three per month. We checked that number afterwards, so next time finance believes us.

### Many people say
"Every team gets twenty percent of its time for technical debt." For small repairs, a fixed part of the time is good. But it gives the same to a team without problems and to a team with ten incidents a month. And a large repair never gets finished on one day per week.

### Follow-up

And debt that is a security risk, like a system without updates?

### Follow-up answer

That is not a normal priority discussion. I show the risk, and somebody with the right level must accept it by name, or we repair it. If we can't replace it quickly, we protect it: less access, a separate network, more monitoring. And there is a fixed end date, not "later".

## Q4 · We bought two companies. Now we have three customer systems and three lists of customers. What do you do in the first six months?

seconds: 180

### Points

- Asks what the business wants from the purchase, before choosing systems
- Makes a simple map of functions, systems, owners and contract dates
- Gives early value with a shared customer view, without a big move
- Chooses the target system with clear reasons, not by politics
- Moves in steps, and plans the switch-off of old systems
- Shows a roadmap with now, next and later

### Good answer

First I ask why we bought them. To sell to each other's customers? To save cost? That decides the order of everything.

In the first six weeks I make a simple map. Which functions do we have three times, on which systems, who owns them, and when do the contracts end?

Then an early result. The three systems stay, but we match the customers and make one shared view for sales, only for reading. That can be possible in about three months.

At the same time we choose the target. We compare the three systems on function, cost and how hard the move is. Not simply the system of the largest company. People from all three companies help to decide.

After six months you have a roadmap: now, next, later. Now is the shared view. Next, the smallest company moves first, so we learn with low risk. Later, the second one. Each step has a switch-off date, because three systems plus a new one would be worse than today.

### Many people say
"We choose the best of the three systems and move all customers into it." It is a clear goal, and one system may be right at the end. But the same customer can be in all three lists, each time written differently. If we move first and match later, we get three copies in one system.

### Follow-up

The people of one bought company fight against the change. What do you do?

### Follow-up answer

I listen first. They often know something that we don't see, for example a special process for their best customers. I write these needs down and show what happens with each. One of their people gets a real role in the move. But the decision itself stays, and their leader and ours must say it together.

## Q5 · One team wants a new database. For their case it is really better than our standard. Do you allow it?

seconds: 120

### Points

- Says better for one team is not automatically better for the company
- Counts the full cost: support, security, backup, skills, hiring
- Asks how much better, and if the standard is good enough
- Offers a small trial with an end date and clear measures
- Decides openly: becomes a new standard, or is removed

### Good answer

My first answer is not yes and not no. I believe them that it is better for their case. But who repairs it at two in the night? Who does backups, security updates and licences? Can we hire people? The team pays the building cost, but the company pays the rest for ten years.

So I ask how much better. If it is twenty percent faster and the standard still meets the goal, I say no, and I explain why. If the standard really can't do it, for example searching a hundred million documents by meaning, then we need something new.

Then I offer a trial. One service, three months, no critical data, and clear measures. The team also writes what running it would need.

At the end we decide openly. Either it becomes an official choice, with support, so other teams can use it too. Or we remove it. What I don't accept is the middle: a trial that quietly becomes production and belongs to nobody.

### Many people say
"No, we have a standard. If I allow one exception, everybody will come." The fear is understandable, and standards save money. But today's standard was also new once. A company that never tests anything keeps old tools too long. And a team that only hears "no" may not ask the next time.

### Follow-up

What if they have already put it into production, without asking?

### Follow-up answer

I don't start with punishment. First I make it safe: backup, access, who is on call. Then I ask why they did not come to us. Maybe our process was too slow, and that is my problem. After that it goes through the same decision as every other trial: official with support, or removed by a date.

## Tips

- Use business words first: money, risk, time, customers. Then add the technical reason.
- For every rule you name, say what it costs the teams.
- Have one story ready where you changed your own rule because a team was right.
