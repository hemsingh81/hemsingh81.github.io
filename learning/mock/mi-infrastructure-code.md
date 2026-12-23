---
title: The plan says destroy
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Ritu
role: Cloud engineer
read: az-iac
summary: Bicep or Terraform, a repair by hand in the night, a locked state, and a plan that you must not approve.
---

## Intro

Hello, I am Ritu, a cloud engineer. Our whole Azure setup is written as code, and most days that is wonderful. On the other days, one small line can remove a database. So I want to hear how you read a plan, and what makes you stop. Take your time with each case.

## Q1 · A team of five works only in Azure. One person wants Bicep, another wants Terraform. They have discussed it for two weeks. How do you end this?

seconds: 120

### Points

- Both are good: the choice matters less than using one
- Asks what the team knows, and what else it must manage
- Terraform keeps a state file that needs care
- Bicep has no state file and asks Azure directly
- But plain Bicep forgets a resource that you remove from code
- Sets a short test and a date for the decision

### Good answer

First I ask: do you manage only Azure, or also other things, like DNS at another provider or a monitoring service? Terraform speaks to all of them in one language. For Azure alone, Bicep is enough and usually gets new Azure features first.

Second: what do you know already? If three of five have used Terraform for years, that counts more than a list of features.

Then I explain the real difference. Terraform writes down what it has created, in a state file. We must protect it, because it can hold secrets, and only one run may use it at a time. Bicep doesn't have this file. But if I delete a resource from a normal Bicep file, the resource stays in Azure, and nobody tells me. For this, Bicep has deployment stacks, which remember what belongs together.

For five people with only Azure and no history, I would take Bicep. They build one small real system in two days, and on Friday we decide.

Both would work. Only two languages in one small team would be a mistake.

### Many people say

"Terraform, because then we can move to another cloud." The language is the same, but the resources are not. A network in Azure is described differently than in another cloud, so you write it again. Take Terraform when you really manage several platforms today.

### Follow-up

Now the company buys a second firm that uses Terraform for everything. Do you move your Bicep code to Terraform?

### Follow-up answer

Not only because of this. Working code that nobody touches can stay. I look where both teams change the same things, for example the shared network. This part gets one language and one owner. For new systems we agree on one standard together. If I rewrite everything, we have risk for months, and the users get nothing.

## Q2 · At two in the night, somebody opened a firewall rule by hand in the portal, and the outage was over. At ten in the morning, a colleague's pipeline runs with a very different small change. What can happen?

seconds: 120

### Points

- The pipeline can remove the rule, and the outage is back
- Code describes the wanted state, and the rule isn't in it
- It depends: some separate resources are not noticed at all
- Reads the plan and stops at lines nobody expects
- Brings the rule into the code first thing in the morning
- A nightly check shows changes made by hand

### Good answer

The outage can come back at ten, and the colleague will not understand why. The code describes how things should be. The new rule isn't in the code. So the tool wants to put everything back, and it removes the rule together with the small change.

But this is not always so, and that makes it difficult. If the list of rules is part of a resource in our code, the tool owns the whole list and removes the new rule. If the rule is a separate resource, Terraform doesn't know it and says nothing. Then it stays there, open, maybe for years. Both cases are bad.

So the change by hand was right in the night. People come first. But first thing in the morning, before the next pipeline run, the rule must be in the code.

And the colleague should read the plan. I expect one changed line, and I see "remove a firewall rule". Then I stop and ask.

I also run the plan each night without applying it. If it isn't empty, somebody changed something by hand.

### Many people say

"Nobody may change anything by hand, then we don't have this problem." It is a good rule for the day. In a real outage at night, a person must be able to act. Better plan the way back into the code than hope that it never happens.

### Follow-up

The nightly check now reports thirty differences each morning, and after two weeks nobody reads it. What do you do?

### Follow-up answer

I look at the kinds. Most are probably harmless, for example a default value that Azure fills in. I write these values into the code, or I tell the tool to ignore exactly this field. My goal is an empty report on normal days. Then one line in the morning means something, and people look at it again.

## Q3 · A developer says: "I only gave our Terraform modules better names." The plan says: twelve to destroy, twelve to add. One of them is the production database. What happened, and what do you do?

seconds: 150

### Points

- Doesn't approve it, and says so clearly
- Terraform finds resources by their address in the code
- A new name looks like: old one gone, new one wanted
- Tells Terraform that the thing has moved, not changed
- Expects the new plan to show nothing to destroy
- Protects the database against deleting in several ways

### Good answer

First: nobody presses apply. This plan would delete our data.

Terraform knows each resource by its address in the code, for example "module shop, database". Behind this address, the state holds the real thing in Azure. If I rename the module, the old address is gone. So Terraform thinks: the old database is not wanted any more, and a new, empty one is wanted. It doesn't understand that I only changed a name.

The repair is to say it. In Terraform we write a "moved" block: this old address is now this new address. Then I run the plan again. I want to see zero to destroy and zero to add. If a single line is left, I look at it.

Then I protect us for the next time. The database gets a setting in the code that refuses a plan which destroys it, and a delete lock in Azure. And the pipeline asks for a second person when a plan destroys something.

### Many people say

"Destroy and add are equal, so at the end everything is there again." The database is there again, but it is empty. The number at the end of a plan isn't enough. Read which resources are in it, and ask for each one if it holds data.

### Follow-up

Next month you see "must be replaced" for the same database, but this time nobody renamed anything. What can be the reason?

### Follow-up answer

Then a property was changed that Azure can't change on a living resource, for example its region or, for some resources, the name. The plan marks the line that forces it. I ask if we really need this change. If yes, we build the new database next to the old one, move the data and switch the app.

## Q4 · A pipeline was stopped in the middle of a Terraform run. Now every new run says: "The state is locked." A colleague wants to force the unlock. What do you ask before?

seconds: 120

### Points

- Is really nobody running at this moment?
- The lock shows who took it and when
- Two runs at the same time can damage the state
- After unlocking, makes a plan and reads it, no apply
- Things may exist in Azure that the state doesn't know
- Keeps old versions of the state file

### Good answer

I ask one question: how do you know that nobody is working?

The lock is there so that only one run changes the state. The message shows who took it and when, so I look for exactly this run. If its machine is gone, unlocking is right. If I am not sure, I wait. Two runs at the same time can damage the state.

But unlocking isn't the end. The run was stopped in the middle. Maybe it created a network and a server, but it couldn't write the server into the state. Now the server exists in Azure, and Terraform doesn't know it.

So the next step is a plan, not an apply. If it wants to create something that is already there, I import this resource into the state, or I delete it if it is empty and new.

I am calm in this case, because our state is in a storage account that keeps old versions. If something is really broken, I can go back.

For the next time, I set up the pipeline so that it finishes a running apply and doesn't kill it.

### Many people say

"The lock is always wrong when a pipeline breaks, so I force it." Often that is true, and that is the danger. After ten times, nobody looks any more. The eleventh time, a colleague is really in the middle of a run.

### Follow-up

You look at the lock. It comes from a laptop, from a colleague who is now in a plane for nine hours. And production needs a change today.

### Follow-up answer

First I check in the activity log if this account is still changing something in Azure. If nothing has happened for an hour, I save a copy of the state, unlock, and read the plan very carefully together with a second person. Later we change the real cause: only the pipeline may apply to production, never a laptop.

## Q5 · A colleague creates a database with Terraform. The password is a variable marked as sensitive, and in the logs we see only stars. "So the password is safe," they say. Is it?

seconds: 120

### Points

- No: sensitive only hides it on the screen
- The state file normally holds the password in plain text
- Everybody who can read the state can read it
- Protects the state: few readers, encryption, no Git
- Better no password: login with a managed identity
- Newer Terraform can avoid storing it, checks the docs

### Good answer

No, not yet. The mark "sensitive" is only for the output. Terraform doesn't print the value on the screen or in the logs. But it still needs to know what it created, so the password is normally written into the state file, in plain text.

So the question is: who can read the state? If all developers can read the storage account, all of them have the production password.

I do two things. First I protect the state like a secret. It is in its own storage account, only the pipeline and very few people can read it, and it is never in Git.

Then I try to remove the password. For Azure SQL, the app can log in with its managed identity, and the server can be set to accept only Entra logins. Then there is no password that can be in a file.

If we need a password, newer Terraform versions can pass a value without saving it, with ephemeral values and write-only arguments. I check if our version and provider support it.

### Many people say

"The stars show that Terraform encrypts it." The stars only hide the text on the screen. The storage may encrypt the whole file on its disk, but everybody with the right to read the file gets it in clear text. Hidden and protected are two different things.

### Follow-up

You look, and the password has been in the state for a year. Twenty people could read it. What do you do today?

### Follow-up answer

I treat it as known to others. I change the password, in an order that keeps the app running. Then I reduce who can read the state. The old versions of the file still hold the old password, but after the change it opens nothing. And I look in the database logs if somebody used this login from an unusual place.

## Tips

- When you talk about a plan, speak first about what is destroyed or replaced.
- Say what the tool knows and what it doesn't know. Most surprises come from this gap.
- For every change by hand, say how it comes back into the code.
