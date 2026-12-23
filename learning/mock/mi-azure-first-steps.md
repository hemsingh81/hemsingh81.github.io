---
title: Your first week in Azure
topic: Azure and .NET
level: Junior
minutes: 25
interviewer: Ritu
role: Cloud engineer
read: az-hierarchy-alz, azs-chooser
summary: Resource groups, who does which work, access to secrets, and a bill that nobody expected.
---

## Intro

Hi, I am Ritu, a cloud engineer. I help new people with their first weeks in Azure, so I know what is confusing at the start. I will give you small situations from daily work. You don't need to know every service name. I want to hear how you think.

## Q1 · You get an empty Azure subscription. You must build a small website with a database for a school. What do you do before you create the website itself?

seconds: 90

### Points

- Asks who uses the site and what data it keeps
- Picks one region near the users, and checks data rules
- Makes separate resource groups for test and production
- Sets a budget with an email alert on the first day
- Knows that a budget alert only informs and stops nothing
- Agrees on simple names and an owner tag

### Good answer

First I ask two things: who uses the site, and what data do we keep? A school has data about children, so the place of the data can matter.

Then I choose one region near the users. The app and the database go to the same region, because every call between far regions takes time.

Next I create two resource groups, one for test and one for production. So I can delete the whole test part without touching the real site. I give them clear names, and a tag that says who the owner is.

Then I set a budget with an email alert. It only sends a message. It doesn't stop the spending, so somebody must read that email.

Only now I create the website. This preparation takes maybe one hour. For a test of one afternoon I would do less: one group, one budget, and I delete the group in the evening.

### Many people say

"I open the portal and create the web app and the database." It works, but later nobody knows what belongs together, who pays, or what is safe to delete. One hour of order at the start saves many questions after half a year.

### Follow-up

After three months, a second school wants the same website. Would you put it in the same resource group?

### Follow-up answer

Normally no. The second school can leave us one day, and then I want to delete its parts without risk. So it gets its own group. And I would not click everything again. I would write the setup as code, for example in Bicep, so both schools get the same setup.

## Q2 · A teammate puts a small event app, its database and the company network into one resource group. "Then everything is together," they say. The event ends next month. What worries you?

seconds: 90

### Points

- Deleting a resource group deletes everything inside it
- The network is used by others and must live longer
- A group is for things that live and die together
- The database may hold data that we must keep
- Moves the network to its own group before the end

### Good answer

I worry about the day when somebody cleans up. When you delete a resource group, Azure deletes everything inside it. The event app would go, but also the company network, and other apps need this network.

My rule is simple: a resource group is for things that live and die together. The app and its database start together and end together, so they fit in one group. The network was there before, and it stays after the event. It belongs in its own group, with its own owner.

The database needs a second look too. Maybe finance needs the ticket sales after the event. So before I delete the group, I ask who still needs the data, and I export it.

I would repair this now, not next month. Many resources can be moved to another group, but not all of them, and a network with connected parts can be difficult. The price is a little work today. The other way is a big outage on a cleaning day.

### Many people say

"A resource group is just a folder, so it doesn't matter." It looks like a folder, but the delete button works on the whole group. It is also the place where we often give access rights. So the grouping decides who can touch what, and what disappears together.

### Follow-up

The database is in the same group, but in another region. Is it safe when somebody deletes the group?

### Follow-up answer

No. The region doesn't protect it. Resources in one group can be in different regions, and the group is only the logical place where they are managed. When the group is deleted, the database goes too, wherever it runs. A delete lock or a separate group helps. The region doesn't.

## Q3 · A bakery's web shop runs on one virtual machine in Azure. The owner asks: "It is in the cloud now, so Microsoft installs the security updates, right?" What do you answer, and what would change with App Service?

seconds: 120

### Points

- On a virtual machine, updates of the system are our job
- Microsoft looks after the building, the hardware and the host
- App Service takes over the operating system and web server
- Our own code and its packages stay our job everywhere
- A virtual machine is right when software needs the full machine

### Good answer

My answer is: not on a virtual machine. Microsoft looks after the building, the power and the physical servers. But the Windows or Linux inside the machine is ours. We must plan the updates, and also the restarts.

With App Service, Microsoft also looks after the operating system and the web server. We only bring our application. For a bakery with one developer that is a big help, so I would move the shop there.

But one part stays with us in both cases: our own code and the packages in it. If we use an old library with a known hole, App Service doesn't repair it. So we still check our NuGet packages and move to a supported .NET version in time.

I would stay on a virtual machine if the shop needs something special, for example a program that must be installed on the machine. The price is that somebody has to do the updates every month, and we need a name for this somebody.

### Many people say

"In the cloud, the provider does everything." This is dangerous, because then nobody does the updates. The work is divided, and the line is in a different place for each service. The more the service takes over, the less we do, but our code and our data always stay with us.

### Follow-up

The owner now wants to know who looks after backups if we move to App Service and Azure SQL Database.

### Follow-up answer

Azure SQL Database makes backups automatically, and we can go back to a point in time. But we decide how long they are kept, and we must try a restore at least once. The code of the site is in Git, so I can deploy it again. Pictures that customers upload need their own protection.

## Q4 · Your app reads a password from Azure Key Vault. On your laptop it works. In Azure, the same code gets "access denied". What is different?

seconds: 120

### Points

- On the laptop, the app uses my own login
- In Azure, the app has its own identity, or none yet
- Turns on a managed identity for the app
- Gives this identity only the right to read secrets
- Being owner of the vault doesn't always mean reading secrets

### Good answer

The code is the same, but the person is different. On my laptop, the library uses my own Azure login, and I have the right to read the secret. In Azure, the app runs as itself. The vault doesn't know it, so it says no.

So I give the app a managed identity. Azure looks after its password, so I never see one. Then I give this identity a role that can read secrets in this one vault, and nothing more. The code can stay the same.

One thing surprises many people. The right to manage the vault and the right to read the secrets inside are two different rights. So even an owner of the vault can get "access denied".

And I would not solve it by copying the password into a settings file. It would work today, but then the password is in Git, and many people can read it. The better question is even: does the database need a password at all? Often the managed identity can log in there directly.

### Many people say

"I put the password into appsettings, then it works." The error is gone, but now the secret is in the code and stays in the Git history. "Access denied" was a correct answer from the vault. The app needs its own right, not a copy of the secret.

### Follow-up

You gave the role to the app one minute ago, and it still says "access denied". What now?

### Follow-up answer

First I wait some minutes, because a new role needs time until it works everywhere. Then I check if I gave the role to the correct identity and on the correct vault. If that is fine, I look at the network. The vault can have a firewall that doesn't accept calls from the app.

## Q5 · On Friday you shut down your test server from inside Windows, like a normal PC. On Monday you see that it cost money the whole weekend. Is the bill wrong?

seconds: 90

### Points

- The bill is correct: the machine was still reserved for me
- Shutting down inside Windows doesn't give the hardware back
- Stopping it in Azure gives the machine free, called deallocated
- Disks still cost money, also when the machine is stopped
- Automatic shutdown or deleting the test group solves it

### Good answer

The bill is right, and I made a typical mistake. When I shut down from inside Windows, Azure still keeps the hardware for me. So I pay as if it runs.

I must stop it from outside, in the portal or with a command. Then the state is "stopped, deallocated". Azure takes the hardware back, and I don't pay for the computing any more.

But the cost is not zero even then. The disk is still there with my data, and storage costs money. A fixed public address can cost too.

For a test server I do two things. I turn on the automatic shutdown for every evening. And when the test is over, I delete the whole resource group, not only the machine.

There is a price for giving the hardware back. In a busy region, the machine may not start again at once, because the size is not available. For a test server that is fine. For production I would not stop it like this without thinking.

### Many people say

"A stopped server costs nothing." In the office that feels true. In the cloud, the question is not if Windows runs. The question is if the hardware is still kept for you. And the disk is a separate resource with its own price.

### Follow-up

You delete only the virtual machine now. Can something still cost money next month?

### Follow-up answer

Yes. The disk, the public address and old snapshots are separate resources, and they can stay when the machine is gone. It depends on the options at creation and at deletion. So I look into the resource group afterwards. If everything there was for this test, I delete the group, and then I am sure.

## Tips

- When you name an Azure service, also say which work it takes from you and which work stays.
- Say who the app is when it calls another service. Many Azure problems are only that.
- Think about the end too: how do I delete this, and what must stay?
