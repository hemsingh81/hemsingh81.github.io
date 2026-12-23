---
title: Rules that teams can live with
topic: Azure and .NET
level: Architect
minutes: 25
interviewer: Ritu
role: Cloud platform engineer
read: az-governance-policy, az-hierarchy-alz
summary: Order for many subscriptions, a new rule for old resources, exceptions with an end, and names that people accept.
---

## Intro

Hello, I am Ritu from the cloud platform team. I write rules for Azure, and forty teams must work with them. If a rule is too soft, the auditor is unhappy. If it is too hard, the teams go around it. So I am interested in the middle way, and in what you do when a rule doesn't fit.

## Q1 · In our Azure, the management groups look exactly like the company chart: HR, Sales, Production, Finance. What do you think about this?

seconds: 120

### Points

- Management groups are there to pass down rules and rights
- Departments mostly need the same rules
- Groups by need: open to the internet, internal, test
- The company chart changes, and every move changes rules
- Few levels, so people can understand what applies
- Cost per department comes from tags, not from the tree

### Good answer

I would build it in another way.

A management group is a place to hang rules and rights. Everything below gets them. So I ask: who needs different rules? HR and Sales mostly need the same ones. But a system that is open to the internet needs other rules than an internal one, and a test area needs softer rules than production.

So my groups are something like: shared platform, internal systems, internet systems, and a play area for tests. This is close to the landing zone design from Microsoft.

The company chart has another problem. It changes. When two departments become one, somebody moves subscriptions. At this moment, the inherited rules and rights change too. A team can lose its access on Monday, and nobody changed anything in its system.

For the question "what does Sales pay?", I use tags or the cost tool.

I would keep a department group only if it really has its own rules, for example a bank unit with its own supervisor.

### Many people say

"It is good, everybody finds their department." Finding things is useful, but a search or a tag can do it. The tree decides which rules apply. If it follows the chart, we write the same rule six times and forget it once.

### Follow-up

You must move one old production subscription into the new tree. How do you do it without a surprise?

### Follow-up answer

I compare before I move: which rules and rights does it have now, and which will it get? First I assign the new rules in watching mode to the old place and read the result. Then I repair what would break. People who have rights only from the old group get them directly. After that, the move itself is a small step.

## Q2 · Tomorrow you switch on a rule: no storage account may be open to the public network. We have six hundred storage accounts, and nobody knows how many break the rule. What happens tomorrow, and what would you do instead?

seconds: 150

### Points

- Existing accounts keep running, the rule only marks them
- But the next change or deployment of them can fail
- Begins with the audit effect, that means only watching
- Gives each owner a list, a way to repair and a date
- Blocks new accounts early, old ones later
- A repair run changes old resources, never without a test

### Good answer

Tomorrow it would look quiet. A deny rule doesn't stop or change things that already exist. It only marks them as breaking the rule. So people think that nothing happened.

The problem comes on Thursday. A team releases a small, different change. The pipeline updates the storage account as well, the rule looks at it again, and says no.

So I go in steps. First I assign the rule with the effect "audit". It only watches. After some days I know the number, say eighty accounts, and their owners.

Then the owners get a list, an example of the repair and a date.

In parallel, I block it for new accounts, so the number doesn't grow. For this, the old eighty get an exemption with an end date, and then the rule can deny. When an old one is clean, its exemption goes.

This takes six weeks and not one day. If we had an attack right now, I would accept broken releases and block at once.

### Many people say

"The policy repairs the old accounts automatically." Some policies can change old resources, but only with an extra repair task and the right permissions. And if it closes the public access of eighty accounts in one night, some applications stop. Automatic doesn't mean harmless.

### Follow-up

The six weeks are over. Seventy accounts are repaired, ten owners didn't answer at all. What now?

### Follow-up answer

I don't leave it open for ever. I check if the ten accounts are used at all. For the unused ones, I close the public access and watch. For the used ones, I speak to the head of the department, and they choose: repair until a date, or sign an exception. On the date, the old exemption ends.

## Q3 · A laboratory machine in a hospital can only send its files to a public storage address. Our rule forbids public access. The machine can't be changed, and the hospital needs it on Monday. What do you do?

seconds: 150

### Points

- Asks what is really needed, and looks for another way
- Gives an exception for this one account only
- The exception has an owner, a reason and an end date
- Adds other protection: only this address, short data life
- Prefers a visible exemption to changing the rule
- When the end date comes, the rule applies again

### Good answer

On Monday the machine sends its files. But I make the exception as small as possible.

First I look for another way. Perhaps a small server in the laboratory can take the files and send them on through the private connection. Until Monday we probably can't do it.

So I create an exemption in Azure Policy, for exactly one storage account. It has a reason, a name of an owner and an end date, for example three months. I don't change the rule itself, and I don't take the whole subscription out of the rule. Because the exemption is a separate object, I can always show the auditor a list.

Then I add other protection. The account accepts only the address of the hospital. The files go from there to a private place after some minutes, and the account holds nothing else.

One thing I tell the team clearly: when the end date comes, nothing stops by itself, but the next change of this account can fail. So we put the small server into the plan now, and not in the last week.

### Many people say

"Rules are rules, the hospital must buy a new machine." Then on Monday somebody finds another way, and we will not know about it. A small, visible exception with an end is safer than a hidden one. A rule without any exception isn't used for long.

### Follow-up

One year later you have one hundred and forty exceptions, and half of them are for the same rule. What does this tell you?

### Follow-up answer

Then the rule or our platform has a gap. If seventy teams need the same exception, they are not all wrong. I look at the reasons. Maybe we don't offer a simple private way, so I build this first. Or the rule is too wide, and I make it more exact. After that, most exceptions can end.

## Q4 · Our rule for names has eleven parts: country, department, project, owner and more. Teams hate it, and one third of the names are wrong. A colleague wants a policy that blocks wrong names. Do you agree?

seconds: 120

### Points

- No: first makes the rule shorter, then checks it
- Most names in Azure can't be changed later
- Things that change belong in tags, not in names
- Name keeps only: type, system, environment, maybe region
- Templates create the name, so nobody types it
- Demands only three or four tags that somebody uses

### Good answer

I don't agree yet. If one third is wrong, the rule is the problem, not the people.

The most important fact is this: for most resources in Azure, you can't change the name later. You must create the resource again. So a name should only hold things that never change. Owners and departments change.

I keep four parts: the type, the system, the environment and the region. Everything else goes into tags, because tags can be changed at any time.

Then I make it easy. Our templates build the name from the inputs, so nobody types it.

For tags I ask who uses them. The owner for a call at night, the cost centre for finance, how important the data is for security. If nobody reads a tag, I don't demand it. And a policy can copy tags from the resource group, so people fill them in only once.

After this, a check makes sense, and it will stop very few people. The old names stay. To rename them costs more than it brings.

### Many people say

"Yes, block it, then people learn it." They learn how to get through the check. You will see departments named "xxx" and owners named "test". A block makes the form correct, but it can't make the content true.

### Follow-up

Finance says: "We need the cost centre on every resource, or we can't divide the bill." Now a third of the resources has none.

### Follow-up answer

I demand it where it is easy: on the resource group. New groups without a cost centre are refused. A policy copies it to the new resources inside, and a repair run fills the old ones. The cost tool can pass tags down as well. For the last ones, finance and I go through the most expensive first, not through all.

## Q5 · A manager says: "We have deny rules for everything dangerous. So nobody can delete our production database by mistake." Is this right?

seconds: 120

### Points

- No: normal deny rules check creating and changing, not deleting
- Deleting needs its own protection, a lock or a deny-action rule
- An owner of the resource can also remove a lock
- Neither stops somebody from deleting tables inside
- Few people with permanent rights, backups tested
- Protects the few important things, not everything

### Good answer

Sadly not. A normal deny rule looks at a resource when somebody creates or changes it. Deleting is another action, and the deny rule doesn't look at it.

For deleting there are other tools. A delete lock on the database, or a policy with the special effect "deny action". This helps very well against mistakes, like cleaning up the wrong group.

But it is not a full protection. A person with owner rights can remove the lock and then delete. And there is a second way that people forget: the data inside. A lock protects the database as a resource. It doesn't stop a script that deletes all rows or a table.

So I need more layers. Nobody has permanent high rights in production, they get them for one hour with a reason. The app's own account can't delete tables. And we have backups that we have really restored once.

I put locks only on the important things: the database, the vault, the central network. A lock on everything makes trouble in daily work.

### Many people say

"Yes, Owner rights can't pass a deny policy, so we are safe." The first half is right for creating and changing. But the rule was never asked about deleting. Before you trust a protection, ask which action it really checks, and try it once in a test system.

### Follow-up

After this talk, the manager wants a delete lock on every production resource group. What do you expect in the next weeks?

### Follow-up answer

Releases that must remove or replace something will fail, also some automatic cleaning. So people remove the lock for a moment, and one day they forget to set it again. Then we believe in a lock that isn't there. I would lock a short list, and a nightly check would show if one of these locks is missing.

## Tips

- For every rule, say what happens to the resources that already exist.
- Show that you can say yes with conditions: small, visible, with an end date.
- Say which action a protection checks: create, change, delete or the data inside.
