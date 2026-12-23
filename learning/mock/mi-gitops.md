---
title: Git says one thing, the cluster another
topic: Operations
level: Senior
minutes: 25
interviewer: Kiran
role: SRE
read: k8s-gitops, k8s-secrets-config
summary: Who can really change production, how a version moves between environments, and what to do at night when Git is down.
---

## Intro

Hello, I am Kiran from operations. In our company, a tool in the cluster reads a Git repository and makes the cluster look the same. We like it, but it surprised us more than once. Let us talk about these surprises.

## Q1 · Since we use GitOps, no developer has write access to the cluster any more. So who can change production now?

seconds: 90

### Points

- Everybody who can merge into the Git repository
- So the main branch needs review and protection
- Nobody should approve their own change to production
- The GitOps tool has very strong rights itself
- Limits the tool per team, so one folder can't touch all
- A few people keep emergency access, and it is logged

### Good answer

Everybody who can merge into the repository. We did not remove the power, we moved it. Before, it was in the cluster. Now it is in Git.

That is good, because each change has a name, a date and a review. But only if we protect the door. The main branch needs a second person, and for production nobody approves their own change. Direct pushes are closed, also for administrators.

Then there is a second power, which people forget. The GitOps tool itself. It often has full rights in the cluster. So a small file from the cinema team could change something in the payment team's area, and the tool would do it. I give the tool a separate, limited account for each team. The cinema team's folder can then only change the cinema team's namespace.

And a few on-call people keep emergency access. It is given for a short time, with a reason, and we get a message when somebody uses it.

### Many people say

"Nobody can, only Git changes production." It sounds safe, but Git does nothing alone. A person merges. If twenty people can merge without review, then twenty people have production access, and they perhaps don't know it.

### Follow-up

The program that builds our images also writes the new version into this repository. What do you think about that?

### Follow-up answer

It is useful, but this program is now a person with production access. For test, it may write directly. For production, it only opens a pull request, and a human merges. Its key works for this one repository only, and it may change version numbers, not access rules.

## Q2 · We have three branches: development, test and production. To release, we merge one branch into the next, like normal code. What problems do you expect?

seconds: 120

### Points

- The environments must differ, so merges bring wrong settings along
- A single urgent change is hard to move alone
- After some months the branches are really different
- Prefers one branch with a folder for each environment
- Promotion means copying one version number to the next folder
- The same image goes through all the environments

### Good answer

It is fine for a month and then painful.

With code, all branches should become the same in the end. With environments, that is not true. Test has two pods and a test database. Production has twenty pods and the real one. So in every merge, somebody must remember which lines must not go over. One day a test address lands in production.

The second problem is order. Five changes wait in test, and only the third one is urgent. Now you pick single commits by hand, and after half a year, nobody knows the real difference.

I prefer one branch. It has a common base, and one small folder per environment with the differences. A release is then a pull request with one line: in the production folder, version 41 becomes version 42.

The image is built once, and the same one goes through all environments. The price is some discipline: a change in the common base reaches all the environments, so it needs a careful review.

### Many people say

"We use branches because that is how Git works." Branches are good for work that comes together again. Environments never come together, because they must stay different. That is why the merge gets harder every month.

### Follow-up

A change in the common base goes to all environments at the same time. How do you make this less dangerous?

### Follow-up answer

I give the base a version too. Test uses the new version of the base first, and production stays on the old one until we change its number. If this is too much for a small team, I put the change into the test folder first, and move it to the base only when it has worked for some days.

## Q3 · A developer encrypted the database password and put it into the GitOps repository. "It is encrypted, so it can stay there for ever," they say. Do you agree?

seconds: 120

### Points

- Encrypted in Git is acceptable, but not without a plan
- Git keeps every old version of the file for ever
- If the decryption key leaks, all old passwords are open
- Then the passwords must change, not only the key
- Kubernetes Secrets files are only encoded, not encrypted
- Prefers a vault, with only a reference in Git

### Good answer

I agree with the first half. Encrypted in Git can be fine. First I check that it is really encrypted. A normal Kubernetes Secret is only written in base64. Anybody can read that.

"For ever" is the problem. Git never forgets, and every developer has a full copy. Suppose in two years somebody gets the decryption key. Then they can open the password of today and all the old ones too. If we only change the encryption key, the old copies still open with the old key. So we must change the passwords themselves.

So with this way I want three things: the decryption key lives outside Git, few people can use it, and we practise changing the passwords.

For a new system, I prefer a vault. In Git there is only a reference: "take the password with this name". The cluster reads the value with its own identity. If the password changes, Git doesn't change.

The price is one more system that must work, with some tools at every start of a pod.

### Many people say

"Never put a secret in Git, not even encrypted." It is a safe rule, but it doesn't explain anything. Encrypted secrets in Git are a known way, and some small teams use it well. The real question is what happens on the day the key leaks.

### Follow-up

You use the vault now. The password changes there. Does the application get the new one?

### Follow-up answer

Not by itself. A tool can copy the new value into the cluster after some minutes. But a program that read the password at start still has the old one in memory. So it must read it again, or the pods must restart. I test this, because Git shows no change that would start a release.

## Q4 · Two at night. A wrong setting breaks the ticket sale of a cinema chain. You know the one-line repair, but the Git server is down. What do you do?

seconds: 150

### Points

- The cluster still runs, only new changes don't arrive
- Uses the emergency access, together with a second person
- First pauses the GitOps tool for this one application
- Then changes the line directly in the cluster
- Writes down the change, the time and the reason
- Puts it into Git before the tool starts again

### Good answer

I repair it by hand, but in the right order.

The cluster doesn't need Git to run. Only new changes can't arrive.

I use the emergency access and call a second person, so that two people read the line. Then comes the step that many people forget: I pause the GitOps tool for this application. The tool often has a copy of the last version. If it repairs differences automatically, it sees my change as a mistake and puts the wrong setting back. It can do this even while Git is down.

Then I change the line and test a purchase. I write down what I changed, when, and why.

In the morning, Git is back. Now I make the same change there, with a normal review. Only when Git and the cluster say the same, I switch the tool on again. If I switch it on first, the fault from the night comes back.

And I tell everybody that this application is paused. A forgotten pause is dangerous. New releases would not arrive.

### Many people say

"With GitOps, manual changes are forbidden, so I wait for Git." The rule is good for normal days. But customers can't buy tickets. A good process has an emergency door. It has a log, and you know how to close it again.

### Follow-up

The next day, somebody finds eleven applications that are paused, some since spring. What do you change?

### Follow-up answer

A pause gets an owner and an end. The tool shows its state as a metric, so I set an alert: paused for more than one day means a message to the team. For the eleven, I compare Git and cluster one by one before I switch on. The real settings may live only in the cluster.

## Q5 · Every ten minutes our shop goes from twelve pods to three, and then slowly up again. Autoscaling is on, and the cluster follows Git. Nobody touches anything. What happens here?

seconds: 120

### Points

- Two controllers fight about the same number
- Git says three replicas, and the autoscaler wants twelve
- Every sync puts the number from Git back
- Only one of them may own the number of pods
- Removes the replica number from Git, or ignores it there
- Sets the lower and upper limit of the autoscaler in Git

### Good answer

Two robots fight. In Git, somebody wrote "replicas: three". The autoscaler sees much traffic and goes to twelve. Then the GitOps tool compares the cluster with Git. It finds twelve, reads three, and says: this is a mistake. So it goes back to three. The autoscaler starts again. Ten minutes later, the same.

The fault is that one number has two owners.

So I decide who owns it. It must be the autoscaler, because only it knows the traffic. I take the replica number out of the file in Git, or tell the tool to ignore this field. In Git, I keep the rules for the autoscaler: at least three pods, at most twenty.

This is a general lesson for GitOps. "Everything is in Git" is not fully true. Git holds what people decide. Values that a machine decides while the system runs don't belong there. Other tools also write fields into objects, for example certificates. For each fight, I ask the same question: who is the owner?

### Many people say

"The autoscaler settings are wrong, I would give it a longer waiting time." This makes the up and down slower, but it doesn't stop it. A pattern with an exact time, every ten minutes, points to a program with a timer.

### Follow-up

You remove the replica number from Git during the busiest hour. Is this small change safe?

### Follow-up answer

Not fully. When the field disappears from the file, Kubernetes can go back to the standard value for a moment, and that is one pod. The autoscaler then brings it up again, but customers feel it. So I test it on another cluster first, and do it in a quiet hour.

## Tips

- Ask for every setting: who owns it, a person in Git or a program in the cluster?
- For an emergency change, say the order aloud: pause, repair, write down, Git, start again.
- Whoever can merge can change production. This one sentence shows real experience.
