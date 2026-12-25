---
title: The old application must leave the building
topic: Architecture
level: Architect
minutes: 25
interviewer: Sandeep
role: CIO
read: why-architecture, why-app-service
summary: One old .NET Framework application, with IIS, Windows accounts, a shared folder and nightly jobs. Five decisions on its way to Azure.
---

## Intro

Good morning, I am Sandeep, the CIO of a company that makes laboratory instruments. Our service portal is twelve years old, and our data centre closes. All five questions are about this one application. With each question, you learn a little more.

## Q1 · Our portal runs on .NET Framework, on two IIS servers, with SQL Server beside it. The data centre closes in seven months. One team wants to write it new with microservices, another wants to copy the servers as they are. What do you recommend?

seconds: 120

### Points

- A new system in seven months is too risky
- Copied servers work, but all the daily care stays with us
- Chooses the middle: same code, small changes, managed services
- Moves first, modernises later, one part after the other
- Makes a list first of everything the portal needs from Windows

### Good answer

I recommend neither, but something between the two.

Writing it new is the biggest risk. After twelve years, nobody knows all the rules that are in this code. If we aren't ready in seven months, the building closes and we have nothing.

Copying the servers is fast. But then we still install Windows updates, watch disks and plan for a broken server. We have only paid for a new address.

So I take the same code and give it a better home. The web part goes to App Service, the database to a managed SQL service. We change only what the new home demands.

I don't change and move at the same time. If a price is wrong after the move, I want to know that the move did it, not new code.

The first two weeks are only questions: accounts, folders, jobs, installed programs, other systems. There we'll find the surprises.

When it runs quietly, we replace the parts that change often. That can take two years, because no building closes then.

### Many people say

"Rewrite it now, or we never will." The feeling is honest, I have seen it often. But it connects a wish without a date to a date that can't move. If the wish is late, the portal is gone. Keep the two apart.

### Follow-up

Bad news. The building closes in six weeks, not in seven months. What do you do now?

### Follow-up answer

Now I copy the servers as virtual machines. It is not beautiful, but it is the way with the fewest unknown things. The network, the accounts and the size still need all of these six weeks. And I ask you for one more signature: a date for the second step. Without it, these machines will stand there for the next twelve years.

## Q2 · Our list is ready. The portal uses an old Windows component to print labels, which must be installed on the machine. And our staff sign in automatically with their Windows account. Which home in Azure do you choose now?

seconds: 150

### Points

- Normal App Service can't install the old component
- Managed Instance on App Service can, but has no domain login
- Staff sign-in moves to Entra ID, with the same accounts
- A virtual machine keeps both, and also all the work
- Checks first if the component can be replaced

### Good answer

Now we have two hooks, and each one pulls in another direction.

The component must be installed. A normal App Service doesn't allow that. There is a newer form, Managed Instance on App Service. It was made for old Windows applications and can install such things. I must check if our region has it.

The automatic Windows sign-in needs a machine in our domain. App Service has no domain, in both forms. So the sign-in must change. The staff can use Entra ID with the same account and a second factor. In the code, this is a limited change: how the user comes in, not what the user may do.

So my choice is App Service with Entra ID. Before that, I ask a developer for two days: can a modern library print the labels? If yes, a normal App Service is enough, and that is the cheapest way.

A virtual machine would keep everything as it is. It is my plan B, if one of the two hooks doesn't open.

### Many people say

"Windows component means virtual machine, finished." Some years ago, this was correct. It is still a safe answer. But the CIO pays for this sentence every month, with updates and night work. It is worth one day to check the newer way.

### Follow-up

We find a test machine in the lab that calls the portal every minute. It can only sign in with a Windows account, and its maker doesn't exist any more. Does this overturn your choice?

### Follow-up answer

Not for the whole portal. One machine should not decide for five hundred people. I'd build a small bridge in our own network. The test machine signs in there with its Windows account, and the bridge calls the portal with a modern identity. If there were twenty such machines, the bill would look different, and I'd think about the virtual machine again.

## Q3 · Now the database. SQL Server has twenty-two scheduled jobs, and it reads prices from a second server over a direct link. A consultant writes, "Target: Azure SQL Database, the most modern option." Do you sign this?

seconds: 120

### Points

- Azure SQL Database has no SQL Agent jobs
- Direct links to another server don't work there
- Chooses SQL Managed Instance, both work there
- Azure SQL Database is right for new applications
- A virtual machine only if Managed Instance misses something

### Good answer

I don't sign it, and "most modern" is the word that makes me careful.

Azure SQL Database is excellent for new applications. But it is only a database, not a whole server. Our jobs need the SQL Agent, and it isn't there. Azure has another tool for jobs, but we'd have to move all twenty-two. The direct link to the second server doesn't exist there either. That is a lot of change during the move.

SQL Managed Instance is nearly a full SQL Server that Microsoft looks after. The jobs run, and the link to the other server works. We get updates and backups without work.

What do we pay? It costs money also at night, it lives in its own part of the network, and changing its size takes longer.

There is another gain. Azure can copy our old server to it and keep both the same, until the evening when we switch. So the break is short.

I'd look again in two years. If the jobs are small functions by then, Azure SQL Database can be the next step.

### Many people say

"A database is a database, we only change the connection." For the tables, yes. What breaks is everything around them: jobs, logins, links to other servers. Ask for these on the first day, because they choose the target.

### Follow-up

You look closer. Nineteen of the twenty-two jobs are dead, nobody needs them. And the prices on the second server come from an old price list that has a web API today. What now?

### Follow-up answer

Then the consultant can be right in the end, but with a real reason. Three small jobs become functions with a timer, and the prices come from the API. Then Azure SQL Database fits. I'd plan some weeks for this change and for tests. It costs less every month and grows further. This shows why we clean up before we choose.

## Q4 · Beside the database, five small programs start at night from the Windows scheduler. One of them reads files that the lab instruments write into a shared folder. A young developer wants to put all five into Container Apps jobs. Your opinion?

seconds: 150

### Points

- Container Apps runs only Linux containers
- Old .NET Framework programs need Windows
- WebJobs beside the portal can run them unchanged
- The shared folder goes to Azure Files, the instruments keep a folder
- Checks that each job runs only once and reports a failure

### Good answer

I like the goal, but it doesn't work today. Container Apps runs Linux containers, and our programs are .NET Framework. They need Windows.

I look at the five one by one: is it still needed, and how long does it run?

For small ones, I take WebJobs. App Service can start a normal Windows program on a timetable, next to the portal. We don't change the code. They share the machine with the portal, but at night it is quiet. The portal runs in two copies, so I check that each job starts only once.

One condition: if we need the special App Service for the label component, WebJobs don't work there. Then the programs become functions with a timer, or they get a small Windows machine for the first year.

For the folder, I choose Azure Files. The instruments can only write into a folder, and it stays a folder, only in a new place. The network must allow this way.

And from now on, each job reports its end, and silence is an alert.

### Many people say

"We take Windows containers and put everything into Kubernetes." It is possible, AKS has Windows machines. But then we run a cluster for five small programs at night. The solution would be bigger than the problem, and it needs people whom we don't have.

### Follow-up

One of the five needs four hours and uses the full processor. In the morning, the portal is slow. Do you leave it there?

### Follow-up answer

No, this one must move out. It is a good first piece for modern .NET. We port only this program, test it against the old one for some nights, and put it into a Linux container. Then the young developer gets the Container Apps job, with its own power and its own timeout. The other four can stay where they are.

## Q5 · Monday after the move. Everybody can sign in with Entra ID, there is no error. But all our people say, "My saved reports are gone, and I am not an administrator any more." The data is complete. What happened, and what should we have asked?

seconds: 120

### Points

- The old database stores the Windows name as the user key
- Entra ID sends another name for the same person
- So the portal sees everybody as a new user
- Builds a table that connects old and new names
- Uses a number that never changes, not the mail address

### Good answer

The people are the same, but for the portal they are strangers.

The old application got a name like "company, backslash, user" from Windows. It wrote this name into many tables: who owns this report, who is an administrator. Now Entra ID sends another name, maybe a mail address. The portal looks for reports of this name, finds none, and thinks, "a new user, welcome."

So nothing is lost. We need a bridge between the two names. I build one table: old Windows name, new identity. We can fill it from the company directory, because it knows both. At sign-in, the portal looks up the person there.

As the new key, I don't take the mail address. People marry, and the address changes. Entra ID has a fixed number for each person, and I use that.

Today, I give the administrators their rights first, so they can help the others.

What should we have asked? "Where in the database is a user name written?" That is one search, and it belongs on our first list.

### Many people say

"The migration has lost data, we go back." Going back would work, but new entries from Monday would be lost. Before I turn around, I look into one table for ten minutes. If the old names are there, the data is safe, and only the connection is missing.

### Follow-up

During the repair, you see that the portal also writes these names into signed test records, and an auditor reads them each year. Do you replace the old names there as well?

### Follow-up answer

No, never. A signed record shows what was true on that day, and a changed record is worth nothing. The old names stay in it. The table that connects both names becomes part of the documentation, so the auditor can see who it was. New records get the new identity. I'd tell the auditor before the visit, not during it.

## Tips

- Ask what the old application needs from Windows before you name a service.
- Say "move first, change later", and give the second step a date.
- Look for the small things: jobs, folders, names in tables. They decide the plan.
