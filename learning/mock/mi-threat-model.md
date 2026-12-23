---
title: Threat modelling and zero trust
topic: Security
level: Architect
minutes: 25
interviewer: Kavita
role: Architect
read: sec-threat-modeling, sec-zero-trust, sec-devsecops, sa-m19
summary: How an architect finds risks early, builds zero trust in steps, and stays calm in an audit or a leak.
---

## Intro

Hi, I'm Kavita, one of the architects here. I want to see how you make security decisions when time and money are limited. There is no perfect answer, so tell me what you would do first and what you would leave for later.

## Q1 · How do you run a threat modelling session with a team that has never done one?

seconds: 90

### Points

- Starts with a simple picture of the data flow
- Marks the trust boundaries, where data goes between different levels of trust
- Asks what can go wrong, with STRIDE as a help
- Ranks the risks by chance and damage
- Ends with tasks, owners and dates in the backlog
- Invites developers, operations and product, not only security

### Good answer

I keep it small: one feature, about ninety minutes, one board. I invite two or three developers, someone from operations, the product manager and a security person. The team knows the system best, so they must do the thinking.

First, we draw the data flow: users, services, databases and partners. Then we mark the trust boundaries. That is each place where data goes from one level of trust to another, for example from the internet to our API.

Then we ask at each boundary, "What can go wrong?" STRIDE helps us not to forget something. It stands for spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege. We write short sentences, not long reports.

After that we rank the risks by chance and damage, and we take the top five. Each one gets a decision: fix, reduce, move or accept. Each fix becomes a normal task in the backlog, with an owner and a date. Without that, the session was only a nice talk.

### Many people say
"I take the STRIDE list and go through all six points for every component." STRIDE is a good help, and this way is complete. But a new team with ten components has sixty boxes to fill. After one hour they are tired, and the important risk gets the same two minutes as a small one.

### Follow-up

When do you repeat the session?

### Follow-up answer

When something important changes: a new entry point, a new partner, a new kind of data or a new login method. I also look again once or twice a year for critical systems. For a small change, one question in the design review is enough: "Does this add a new trust boundary?"

## Q2 · A director says, "We bought a zero trust product, so we have zero trust now." How do you explain what is missing?

seconds: 120

### Points

- Says zero trust is a way to design, not a product
- Names the ideas: verify explicitly, least privilege, assume breach
- Says the inside network is not trusted automatically
- Starts with identity: strong login and healthy devices
- Goes in steps, beginning with the most valuable systems
- Measures progress with a few clear numbers

### Good answer

I would say, politely, that the product can help, but zero trust is a way to design. It has three ideas. First, verify each request: who is it, from which device, for which data? Second, give the least rights, for the shortest time. Third, assume that someone is already inside, and limit what they can reach.

In the old model, the inside network was trusted. One stolen laptop could then reach many systems. In zero trust, being inside gives you nothing for free.

I would go in steps. Step one is identity: multi-factor login for everybody, first for the admins, and no old login methods. Step two is the most valuable systems, for example payments. There, we split the network, use private endpoints, and give each service its own identity. Step three is admin rights only when needed, with an approval and an end time.

And I show progress with numbers: how many admins have permanent rights, and how many systems are still open to the whole network.

### Many people say
"Zero trust means never trust, always verify." The sentence is known and correct, but the director has probably heard it from the seller too. It doesn't show what is missing in this company. One concrete question works better: if one laptop is stolen today, which systems can it reach?

### Follow-up

Developers complain that all these checks slow them down. What do you do?

### Follow-up answer

I take it seriously, because people go around slow security. I measure where they wait. Single sign-on, automatic approval for low-risk rights and ready templates with safe settings remove most of the pain. The strict steps stay only for sensitive systems.

## Q3 · You find twenty risks in a system, but there is money for five. How do you choose, and what do you do with the others?

seconds: 120

### Points

- Ranks by chance and by business damage together
- Uses real facts: open to the internet, sensitive data, known attacks
- Looks for one fix that reduces several risks
- Uses cheap temporary controls for the others, such as monitoring
- Writes down accepted risks, with a business owner and a review date
- Says the business accepts a risk, not the architect alone

### Good answer

I don't choose by feeling. For each risk I ask two things: how likely is it, and how bad would it be for the business? I use facts. Is this part open to the internet? Does it hold customer data or money? Is this weakness already used in real attacks? A medium problem on a public payment page is often more urgent than a high one in a closed test system.

Then I look at the fixes, not only at the risks. Sometimes one fix closes four risks. For example, central login with multi-factor helps against many account problems. Such fixes go first.

For the others, I look for cheap temporary help: close a port, reduce some rights, add an alert. What stays is written in a risk list, with a short text in business language, an owner and a date to look again.

Important: I don't accept the risk myself. The business owner signs it, because the business has the damage. My job is to make the choice clear.

### Many people say
"I sort by severity and fix the five highest." It is a clear method, and better than no order. But the severity of a scanner doesn't know our business. It can't see that one system holds only test data. And the candidate forgets fifteen risks, which are still there and need a decision.

### Follow-up

The business owner doesn't want to sign. What now?

### Follow-up answer

That is useful information. If nobody wants to own the risk, then it is probably too big. I bring it to the next level with two options, fix or accept, and the cost of each. I stay neutral and factual. The worst result is an open risk that nobody has decided on.

## Q4 · Monday morning. A customer, Emma, calls: her company's reports were visible to another client on our platform over the weekend. You lead the technical side. Go.

seconds: 180

### Points

- Stops the leak first, even if the feature must be turned off
- Keeps the evidence: logs and system state, before changing much
- Finds the size: which clients, which data, since when
- Brings in legal, privacy and management early
- Tells the customer facts, with a time for the next update
- Fixes the cause and tests for the same mistake elsewhere

### Good answer

First, I stop the leak. If the report feature is the source, I turn it off for everybody. Before we change more, we save the logs and the current state, because we will need the evidence.

I declare a major incident with clear roles: one person leads, one writes the timeline, one speaks to customers. I call legal, privacy and management in the first hour. Many laws and contracts have short deadlines for reporting, and I don't decide that alone.

Then we find the size. Which clients saw which reports, and since when? The access logs help here. The usual cause on a shared platform is a missing tenant check or a cache key without the tenant.

Emma gets honest facts: what we know, what we don't know, and when we call again. No guesses.

After the fix, we test the same mistake in all other features. Then we do a review without blame, and the tenant check moves to one central place.

### Many people say
"I look into the code first, to find the bug and fix it quickly." A technical person wants to help in this way. But while they read code, the reports may still be visible to others. A quick fix can also overwrite traces that we need later. And nobody has talked to Emma since her call.

### Follow-up

The sales manager asks you to tell Emma that no data was seen, to calm her. What do you say?

### Follow-up answer

I say no. If it is wrong, we lose her trust and may have a legal problem. I offer another sentence: "We have closed the problem, we are checking the access logs, and we will send you the result today at four." That is calm and true.

## Q5 · An auditor asks, "Prove that only the right people can change production." Your team says, "We have a policy document." Is that enough?

seconds: 90

### Points

- Says no: a policy is a promise, an auditor wants evidence
- Shows evidence that the control worked over the whole period
- Uses pipeline records: who wrote, who approved, what was deployed
- Shows the list of people with rights, and regular reviews of it
- Explains emergency access: time limited, logged, checked later
- Is honest about gaps and brings a plan with dates

### Good answer

No. A policy says what we want to do. The auditor wants to see that we really did it, for the whole period and not only today.

So I collect evidence from the systems, not from memory. The pipeline is the best source. For each change, it shows who wrote the code, who approved it, which tests ran and when it was deployed. Authors can't approve their own changes, and nobody deploys by hand. The auditor can pick any ten changes, and we show the full path.

Then I show who has rights in production, and the records of our regular reviews. We remove rights when people change teams. For emergencies, there is a special access: it needs a reason, it ends after some hours, it is logged, and someone checks it the next day.

If I find a gap, I don't hide it. I tell the auditor, together with a plan and a date. Later, I automate the evidence.

### Many people say
"Yes, and every employee has signed the policy." It is good to have this, and the auditor will ask for it. But a signature shows that people know the rule, not that they followed it. The auditor will choose one change from March and ask who approved it. The answer must already exist then.

### Follow-up

The auditor finds two emergency changes with no review afterwards. How do you react?

### Follow-up answer

I accept the finding and don't argue. We review both changes now and write down the result, with today's date, never an old one. Then I fix the process: the ticket stays open and sends a reminder until the review is done. Last, I check whether there are more cases.

## Tips

- Say what you do first, second and later. An architect is judged on the order.
- Use business words for risk: customers, money, law, trust.
- In a leak story, never guess. Say what is known and when the next update comes.
