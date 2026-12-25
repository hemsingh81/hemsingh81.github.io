---
title: Containers without a cluster
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Kiran
role: SRE
read: k8s-aks-vs-aca, azs-compute, messaging-dapr-keda, why-container-apps
summary: What Azure Container Apps takes from you, and the surprises with sleeping apps, secrets, long calls and careful releases.
---

## Intro

Hi, I am Kiran, an SRE. Some of our teams run their containers on Azure Container Apps, and I am happy about it, because they call me less at night. But each comfortable platform has its own surprises. I will tell you about some that we have really seen, and you help me to find the reason.

## Q1 · A team of six has three small APIs and five workers that read from queues, all in containers. One person says AKS, another says App Service. Why could Container Apps be the better idea, and what would they lose?

seconds: 120

### Points

- Workers can grow with the queue and go down to zero
- No cluster to upgrade and to look after
- App Service is strong for web apps, less for queue workers
- They lose the Kubernetes API and its many tools
- Goes to AKS when one real need asks for it

### Good answer

I look at the workers first, because they are the majority. A worker should follow the queue: many messages, many copies, no messages, no copies. Container Apps can do this with a rule. In App Service, this is not the natural way. It is made for web apps that are always there.

AKS can do everything of this too. But somebody must upgrade the cluster, look after the nodes and know the security settings. In a team of six, I want these people to work on the product.

What do they lose? There is no Kubernetes API. You can't use kubectl, and you can't install something from a Helm chart.

So I ask: do you have one concrete thing that needs Kubernetes? If the answer is "maybe later", I take Container Apps. The containers themselves can move to AKS later. The setup around them must be written again, and that is the price.

### Many people say

"AKS, because then we are ready for everything." Being ready has a price each month: upgrades, nodes, security, knowledge. For eight small containers, the cluster can be more work than the application. A real need is a good reason, "everything" is not.

### Follow-up

Half a year later, the team must run a product from a vendor. It is delivered only as a Helm chart. What now?

### Follow-up answer

A Helm chart needs Kubernetes, so this product can't run on Container Apps as it is. First I ask if the vendor offers it as a service, or if we can use another product. If not, it goes to an AKS cluster, best to one that another team already runs. Our eight containers stay where they are.

## Q2 · To save money, you let all apps scale to zero. Next day you hear three complaints: the login is slow in the morning, a partner's calls fail now and then, and the nightly cleaning never ran. Explain all three.

seconds: 150

### Points

- Login: the first user wakes the app and waits
- Partner: their time limit is shorter than our start
- Cleaning: a timer inside a sleeping app never fires
- Only a call or a scale rule can wake an app
- Keeps one copy running where somebody waits
- Makes the cleaning a scheduled job

### Good answer

The login is slow because at night there is no copy. The first user wakes the app and waits until the container is loaded and started. Then it is fast for everybody.

The partner has the same problem, but a machine is less patient than a person. If their limit is five seconds and our start needs eight, the call fails. After a quiet hour it happens again.

The cleaning is the interesting one. The timer is inside our code. But if there is no copy, our code isn't there, so nobody looks at the clock. An app wakes up only for a call from outside or for a scale rule, like messages in a queue. A clock in a sleeping app wakes nobody.

So login and partner API get a minimum of one copy, better two for production. The cleaning becomes a Container Apps job with a schedule. It starts, works and ends, and we pay only for this time.

The internal tools can still sleep. There, eight seconds in the morning hurt nobody.

### Many people say

"Then scale to zero is not for production." It is very good for queue workers, jobs and rare tools. The question isn't production or test. The question is: who waits for the first answer, and what is able to wake this app?

### Follow-up

One worker reads from a queue and also scales to zero. Nobody calls it from outside. Why does this one work well?

### Follow-up answer

Because it has a scale rule for the queue. The platform looks at the number of messages from outside, also when no copy is running. When there is work, it starts a copy. Without this rule, the worker would go to sleep and never wake up. So for each app with zero copies I check what will wake it.

## Q3 · You change the database password of an app in Container Apps. The portal says "saved". One hour later, the app still uses the old password. What did we miss?

seconds: 120

### Points

- The secret belongs to the app, not to one version of it
- Running copies read the value when they start
- Changing a secret alone starts no new revision
- Restarts the revision or makes a new one
- Old and new password must both work for a time
- Better: no password, a managed identity

### Good answer

We missed the restart. In Container Apps, a secret is saved at the app. The running container got its value at the start, as an environment variable. When I change the secret, the container doesn't notice it.

There is a second surprise. Other changes, like a new image, create a new version of the app, called a revision, and new copies start. A changed secret does not do this.

I restart the running revision or create a new one. Then the new copies read the new password.

But I also think about the order. If I change the password in the database first, the app fails until the restart. So I prefer two logins. The app uses login A. I give login B a new password, switch the app to B, restart, check, and then I change A. Nobody feels it.

If the secret is only a reference to Key Vault, the platform can bring the new value by itself, but not at once. The best solution is a managed identity for the database. Then this problem is gone.

### Many people say

"Saved means active, so the problem must be the database." The portal says only that the value is stored. For every setting, ask when the program reads it. If it reads only at the start, somebody must start it again.

### Follow-up

You restart, and now half of the calls work and the other half fail with a login error. How can that be?

### Follow-up answer

Probably two versions run at the same time, and only one was restarted. I look at the list of active revisions and how the traffic is divided. Or a second app uses the same login, and I forgot it. So before I change a password, I write down all who use it. In a hurry, I set back the old password first.

## Q4 · On your laptop, the yearly report needs six minutes and works. In Container Apps, the browser shows an error after about four minutes, every time. Our code writes no error. What do you do?

seconds: 150

### Points

- Always the same time points to a limit, not a crash
- The entrance of the platform ends long web calls
- Doesn't keep a person waiting in one long call
- Accepts the order, gives a number, answers at once
- A job or worker makes the report and saves the file
- The user sees the state and gets a link

### Good answer

The hint is "every time about four minutes". A crash comes at different moments. A fixed time is a limit. The call goes through the entrance of the platform, and this entrance ends a web call that takes too long. On my laptop there is no entrance, so it works. I would check the exact limit in the current docs.

Our code sees nothing special. And the user presses the button again, so we do the work twice.

The limit can be raised in the premium mode of the entrance, for extra money. But I don't like it as the first idea. Six minutes today are ten next year, and every short network problem starts it from zero.

So I change the way. The user asks for the report. We save this wish, answer at once with a number, and put a message in a queue. A Container Apps job makes the report and saves the file. The page asks for the state every few seconds, and then it shows a link.

If a report needed only twenty seconds, I would leave it as a normal call.

### Many people say

"The container is too small, I give it more CPU." With more CPU it may need five minutes, and it still fails after four. If something breaks always at the same second, look for a limit first and for speed later.

### Follow-up

The job runs well now. But when we release a new version in the afternoon, the report in progress sometimes starts again from the beginning.

### Follow-up answer

If the report runs in a normal worker, a release ends the old copy after a short waiting time. So long work belongs in a job run of its own, because a running one isn't replaced by a release. And I save the progress, for example after each month of data. Then a new start continues and doesn't begin at zero.

## Q5 · We wanted a careful release, so we gave the new version ten percent of the traffic. It is a worker that reads from a queue. After five minutes, it had handled half of all messages. Why?

seconds: 120

### Points

- The traffic percent works only for web calls
- A worker takes messages by itself, nobody sends them
- Both versions take from the same queue as fast as they can
- Shares the work with a switch in the code instead
- Or uses a separate small queue for the new version
- Both versions must understand the same messages

### Good answer

Because the ten percent never touched it. The traffic setting works at the entrance, for web calls. There, the platform decides which version gets the next call. But nobody sends messages to a worker. The worker takes them itself. Two active versions read from one queue, so each takes about half. If the new one is faster, it takes even more.

For a worker I need another way to be careful. The simplest is a switch in the code. The new version contains the old and the new way, and the order number decides: numbers ending with zero go the new way. This is ten percent, and I can switch it off without a release.

Another way is a separate queue. The sender or a filter puts a small part of the messages there, and only the new version reads it. It is cleaner, but there is more to set up.

In both cases, the two versions live at the same time. So both must understand the same messages and the same tables.

### Many people say

"The percent needs some time until it is exact." With web calls and a small number, this can be true. Here the setting has nothing to do with the queue at all. Before you use a safety tool, ask at which place it works and if your work passes there.

### Follow-up

The new version has a fault, and it wrote wrong results for these messages. You go back to the old version. Is everything good again?

### Follow-up answer

New messages are fine, but the wrong results are still there. So I need to know which messages the new version handled. That's why each result should store the version that wrote it. Then I find them, send these messages again, and the old version writes the correct result over the wrong one. Without this mark, I must check them all.

## Tips

- For every sleeping app, say what can wake it.
- When something fails always after the same time, say "limit" before you say "bug".
- Say what the platform does for you and what you lose. Both halves are part of a good answer.
