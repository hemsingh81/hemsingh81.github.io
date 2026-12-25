---
title: A platform that teams choose themselves
topic: Operations
level: Architect
minutes: 25
interviewer: Vikram
role: CTO
read: ea-governance, k8s-gitops, services-deployments, ea-tech-strategy
summary: When a platform team makes sense, how it stops being a ticket desk, what to do when teams stay away, and how to see its value.
---

## Intro

Good morning, I am Vikram, the CTO. I am paying for a platform team, and some days I am not sure what I get. Please talk to me like to a person who must decide about people and money.

## Q1 · I have twelve development teams, and each one builds its own pipeline and monitoring. Do I need a platform team now, or is it too early?

seconds: 120

### Points

- Asks how much time teams lose with the same work
- Twelve teams with equal needs: yes, it is time
- For two or three teams, a shared template is enough
- Starts small, with a few people and one problem
- Takes people who built real applications before
- The first result must help a real team within weeks

### Good answer

With twelve teams, I think yes, but start small.

I would check one thing first. I ask each team how many hours a week they spend on pipelines, access rights and monitoring. Suppose it is six hours per person in every team, and they all solve the same problems. Then you already pay for a platform, twelve times.

If the teams have very different work, there is less to share. And with two or three teams I wouldn't build a separate team. There, a good template and one person who looks after it are enough.

I would take three or four people, and some of them must come from your product teams. They know what hurts.

They choose one problem, for example "a new service needs three weeks until production", and solve it with one real team in about six weeks. If this works, the second team will ask for it.

I would not plan a big platform for one year.

### Many people say

"Yes, every modern company has a platform team." This is a fashion, not a reason. A platform team costs salaries, and in the beginning it slows others down with changes. It is worth it only if many teams really lose time with the same work.

### Follow-up

You get three people for six months. What do you deliberately not build?

### Follow-up answer

No own portal with a beautiful start page, and no own tool where a cloud service exists. I also support only the most common kind of application, for example web APIs in .NET. The team with the special case waits. Three people can do one way very well, or five ways badly.

## Q2 · My platform team has four hundred open tickets. New database, new access, new pipeline. The lead asks me for three more people. Do I say yes?

seconds: 120

### Points

- Not yet, first looks at what the tickets are
- A few kinds probably make most of the tickets
- Builds self-service for the most frequent kind
- Safe rules are inside the self-service, so no approval is needed
- Protects time for building, away from the daily tickets
- Counts how many tickets don't come any more

### Good answer

Not yet. With three more people, you get a faster ticket desk. The teams still wait, and next year the lead asks for three more.

I would sort the tickets first. I expect that a few kinds make the largest part. Say, a hundred and fifty are "please create a database".

Now I ask, why does a person do this? Mostly to check the rules: right region, backup on, correct name, not too big. A program can do this. So a team writes five lines in a file, the pipeline checks the rules and creates the database in ten minutes. Nobody waits for an approval.

For this, the lead needs free time. So I split the team. Each week, two people do tickets, and the others build.

Then I watch one number: how many "new database" tickets still come? If it goes to nearly zero, we take the next kind.

If the queue then still grows because of really new work, more people are a good idea.

### Many people say

"Yes, the team is clearly too small." It looks like that from the queue. But every ticket stands for two people who wait. If the same request comes a hundred and fifty times, it isn't a request any more. It is a missing product.

### Follow-up

The self-service works so well that teams have created three hundred databases, and many are empty. Was it a mistake?

### Follow-up answer

No, but it was only half finished. Creating is easy now, so removing must be easy too. Each database gets an owner and, in test, an end date. If nobody extends it, it is stopped, and some time later deleted. And each team sees the cost of its own list every month.

## Q3 · We built a standard way for new services, our golden path. After half a year, five of twenty teams use it. My head of operations wants to make it mandatory. What is your advice?

seconds: 120

### Points

- Not yet, the fifteen teams are telling us something
- Talks with the teams that left or never came
- Moving an old service costs them, and gives little back
- A few rules are mandatory, such as security and logging
- The path itself must be the easiest way to keep them
- Accepts other ways, if the team carries the work itself

### Good answer

I would wait with "mandatory". If it is an order, all twenty teams will use it, and you will never learn why it was bad.

Fifteen teams said no by staying away. I would visit five of them. I expect answers like these: "It only works for web APIs, and we have background jobs." "Moving our old service costs three weeks, and what do we get?" "It broke twice, and nobody answered."

These need three different repairs.

But I separate two things. Some rules are not open for discussion. Every service has a scan, logs without personal data, and an owner. This is mandatory for all twenty. The golden path is the comfortable way to get it. Who goes another way, must build and prove these things alone.

So most teams come because it is less work, not because of a letter.

I would become stricter later, when almost all teams are there and the last two old ways cost us more than they are worth.

### Many people say

"Make it mandatory, standards only work when they are an order." Then teams use the path on paper and build their own scripts behind it. You see twenty of twenty on your slide, and nobody tells you any more what is missing.

### Follow-up

One very good team wants its own way for ever, with another language and another database. Do you allow it?

### Follow-up answer

Yes, with a clear price. The team carries everything alone: security updates, on-call at night, and new people who must learn it. They show each quarter that the mandatory rules are kept. And we write down when we look at it again, for example if two of the experts leave.

## Q4 · On Tuesday the platform team changed the shared pipeline template. Thirty-five services couldn't release for a whole day. The teams are angry, and some want to go back to their own pipelines. What do you do?

seconds: 150

### Points

- Goes back to the old template first, then searches the cause
- The template needs versions, and teams choose when to move
- A new version goes first to the platform's own services
- Then to a few volunteers, and then to all
- Old versions work for a clear time, then they end
- Says sorry openly, and shows what is different now

### Good answer

First, all teams must be able to release again. We put the old template back and look for the fault afterwards.

Then the real problem. One change went to thirty-five services in one second. For us, the pipeline is a tool. But for the teams, it is production.

So the template gets versions, like a library. A service says, "I use version seven." When we make version eight, nothing changes for anybody at first. We use it ourselves. Then three friendly teams try it. After a week, the others get an automatic pull request, and they merge it when it suits them.

The price: several versions are in use. So an old version has an end date, maybe three months. For a security hole, we can go faster.

And I would talk with the angry teams myself. We were wrong, here is what happened, here is what changed. If they build thirty-five own pipelines now, they pay for it each week. But first we must earn their trust again.

### Many people say

"The platform team must test better before a change." Yes, but no test knows thirty-five different services. Some fault will get through again. The size of the damage matters more: a mistake should hit three services, not all of them.

### Follow-up

Half a year later, twelve teams are still on the oldest version and ignore the pull requests. What now?

### Follow-up answer

I ask two of them why. Often the new version needs manual work, or it brings nothing for them. If we can do the step automatically, we do it for them. Then I name the end date three times, with help on offer. After this date the old version stops, and their manager knows it before.

## Q5 · The platform team shows me its results: forty services moved, two hundred pipeline runs a day, and it was available almost all the time. So the platform is a success, yes?

seconds: 120

### Points

- These numbers show activity, not value for the teams
- Asks what is faster or safer than before
- Needs a number from before the platform to compare
- Measures the time from idea to production, and the waiting
- Asks the teams if they would choose it again
- Looks at both sides: time saved and cost of the team

### Good answer

I don't know yet. These numbers say that the platform runs. They don't say that anybody is better off.

Two hundred runs a day could be good. It could also mean that each run fails twice, and people start it again.

I would ask for three other numbers. How long does a new service need until it is in production? Before, it was three weeks, and now? How long does a finished change wait until customers have it? And how often does a developer have to wait for a person from another team?

This needs a number from before. If nobody measured it, I ask some teams that haven't moved yet.

Then I ask people one simple question: "If you were free to choose, would you stay?"

Last, I put the cost next to it. Six people are about a hundred and twenty working days a month. If a hundred developers save two days each, that is a good deal. If they save an hour, it isn't.

### Many people say

"Yes, the numbers are all going up." The number of moved services goes up even when teams are forced and unhappy. A team counts what is easy to count. A CTO needs to know what would get worse if the platform were gone tomorrow.

### Follow-up

Releases are now twice as fast, but the number of incidents has also grown. Is the platform still good?

### Follow-up answer

I compare per release. If we release four times more and have a few more incidents, each release is in fact safer. If the part of bad releases has grown, we made it easy to be fast, but not easy to be safe. Then the next work is clear: gradual release and a quick way back in the standard pipeline.

## Tips

- Speak about the developers as customers who can say no.
- With a CTO, put time saved and salaries next to each other.
- Always say what the platform will not do. It shows that you can choose.
