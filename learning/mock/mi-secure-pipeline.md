---
title: Can you trust what you release?
topic: Security
level: Senior
minutes: 25
interviewer: Shweta
role: Security engineer
read: sec-devsecops, lock-c06
summary: Which checks go where, what to do with 640 findings, a fresh library, a build with too many rights, and two versions with one name.
---

## Intro

Hi, I am Shweta. I work on security in our delivery pipeline. If I put in too many checks, the developers go around me. If I put in too few, I am the one who gets the call. Let us find a good way together.

## Q1 · You have five security checks, and together they need fifty minutes. Which ones run on every pull request, and which ones don't?

seconds: 120

### Points

- On a pull request only checks that are quick and clear
- Search for secrets first, because it can't wait
- Checks new libraries and only the changed code
- Slow tests against a running app go to the night
- A pull request stops only for serious and sure findings
- Night findings need an owner, or nobody reads them

### Good answer

My rule is: on a pull request, a check must be quick, and it must be right most of the time. I give all checks together about five minutes.

First comes the search for secrets. This one can't wait until night.

Next, I check the libraries that this change adds. And a code check, but only on the changed lines. The developer still knows this code and can repair it now.

The slow ones go to the night: the full code scan, and the test that attacks a running copy of our app, in our own test environment. The image is scanned at build, and again every night. The image doesn't change, but the world learns about new holes.

Only serious and sure findings stop a merge. The others are a comment. If we stop people for false alarms, they learn to press "ignore".

And the night results need a name. Each morning, they go to the team that owns the service.

### Many people say

"All checks on every pull request, security comes first." After two weeks, the developers wait an hour for each small change. They make bigger pull requests or look for a way around. The checks are complete on paper, but the result is less safe.

### Follow-up

Tonight we must close a serious hole, and the full pipeline needs three hours. The team lead asks you to switch the checks off. Do you?

### Follow-up answer

Not all of them. We have a fast lane, and it was written down before. The review by a second person stays, and the short tests and the secret search too. The slow scans run after the release, the same night. The use of this lane is logged, and we look at it the next morning.

## Q2 · We sell software for farm machines. On its first day, a new scanner reports six hundred and forty problems. The manager says: no release until this number is zero. What do you answer?

seconds: 120

### Points

- Zero is the wrong goal, and stopping releases stops repairs
- Many findings often have one common cause, like the base image
- Sorts by: is it used, reachable, and already attacked?
- Holds old findings in a list, and stops only new ones
- Each group gets a time limit and an owner
- Accepted risks have a reason and an end date

### Good answer

This rule makes us less safe. Without releases, we also can't release the repairs.

Then I look at what the number is made of. Often one old base image brings hundreds of findings. We take a newer and smaller image, and maybe four hundred disappear in one day.

The rest I sort with three questions. Is this code really used by our app? Can somebody from outside reach it? Is this hole already used in real attacks? A medium finding on our login page is more urgent than a critical one in a tool that never runs.

Perhaps twelve are left that need work this week. The others get a time limit, for example thirty or ninety days, and an owner.

For the pipeline, I draw a line today. The old findings are known and in the list. Only a new serious one stops a release. So the number can only go down.

And if we decide not to repair something, we write down why and until when.

### Many people say

"We repair all the critical ones first." The word critical comes from a general score. It doesn't know your system. A critical hole in an unused part can wait. A medium one on an open page may be the real danger.

### Follow-up

After three months the number is still four hundred. The manager asks, is it better or not? What do you show them?

### Follow-up answer

Not the total number, because new holes are found in the world every day. I show how long serious findings stay open. In spring it was sixty days, now it is nine. And I show how many are over their time limit. These two numbers say if we are quick enough, and that is what protects us.

## Q3 · This morning, a new version of a small library came out. Our robot opened a pull request, all tests are green, and it wants to merge alone. Do you allow it?

seconds: 120

### Points

- Not on the first day, except for an urgent security repair
- Somebody can steal the author's account and add hidden code
- Tests show that our functions work, not hidden bad code
- Waits some days, because others often find it first
- The build takes exact versions from a lock file
- Install steps already run code on the build machine

### Good answer

Not today. I let it wait some days, and then small updates may merge alone.

I am not afraid of a normal fault, my tests find most of these. But somebody may have stolen the account of the library's author. Then the new version does everything it did before, plus one hidden thing. All tests stay green.

Such versions are often found by others within days. So waiting a little is a cheap protection.

There is one exception. If the update closes a hole that is already attacked, waiting is the bigger risk. Then a person looks at it today.

One more thing. With some package managers, a library can run a small program while it is being installed. So the danger starts on the build machine, even before our tests. That is why this machine has no production keys, and why we switch off such install steps where we can.

The build takes exact versions from a lock file, so nothing new comes in without a pull request.

### Many people say

"Always take the newest version, it is the most secure." Old versions are a risk, that is true. But the newest one is only a few hours old, and nobody has looked at it yet. We want to be up to date, but not the first tester in the world.

### Follow-up

Then a developer says: so we never update, our lock file protects us. What do you tell them?

### Follow-up answer

The lock file protects us against surprises, not against age. After two years, a hole is found, and the repair exists only for the new version. Then we must jump over three big versions in one night. Small updates every week are like cleaning the kitchen every day. It is never much work.

## Q4 · A developer changes the pipeline file in their own branch. The pipeline starts immediately, before any review, and it holds the keys for production. How serious is this?

seconds: 150

### Points

- Very serious: one person can reach production without a review
- A stolen developer account can do the same
- Separates building from deploying, with different rights
- Production rights only for the reviewed main branch
- The approval is outside the file that the developer can change
- Short-lived sign-in for the deployment, no stored keys

### Good answer

It is very serious. The pipeline file is a program, and it runs with the rights of the pipeline. So everybody who can make a branch can do what the pipeline can do.

I trust our developer. But one stolen laptop is enough.

I would split it in two. The first pipeline builds and tests every branch. It has no keys at all, so it may be changed freely.

The second one deploys. It starts only from the main branch, after a review. It doesn't have a stored key. It signs in to Azure with a short-lived token, and Azure gives it only if the call comes from this repository and from the production environment.

And one detail is important: the approval must not stand in the pipeline file. If it does, I can delete it in my branch. It belongs in the settings of the environment, where developers can't change it.

Changes to the pipeline file itself need a review by a person from the platform team.

### Many people say

"Our main branch is protected, so nothing can happen." The protection is about the merge. The pipeline of a side branch runs earlier, and it already had the keys. The keys must be where only the main branch can use them.

### Follow-up

We are three developers in a small company. Do we need all of this too?

### Follow-up answer

The split, yes. It takes about a day, and then it works for years. I would leave out the special reviewers and long approval lists. One other person says yes before production, and the production rights belong to the main branch only. With three people, a stolen account is as dangerous as with three hundred.

## Q5 · We tested version 2.4 of our shop, and everything was good. Production also runs version 2.4, but it has a fault that the test never showed. The settings are the same. How can this be?

seconds: 120

### Points

- The same name is not a proof of the same content
- Perhaps somebody built it again, and the name was used twice
- A second build can take in newer parts
- Builds once, and moves the same image through all environments
- Deploys by the fingerprint of the content, called a digest
- Forbids overwriting a version, and signs the image

### Good answer

Perhaps it is not the same 2.4. A version is only a label on a box. Somebody can put the same label on another box.

I see two ways. Perhaps a developer repaired a small thing, built again, and used the name 2.4 a second time. Or the pipeline builds once for test and again for production. The code is the same, but the second build on Thursday took a newer base image than the one on Monday.

I can check it in a minute. Each image has a digest. This is a fingerprint, calculated from the content. So I compare the two.

Then I change the way. We build once. The image from test goes to production, and only the settings are different. We deploy with the digest, not with the name. The registry refuses to overwrite a version. And our build signs the image, so production accepts only images from our own pipeline.

### Many people say

"Then the test environment is different from production." It is a good second idea, and it is often true. But it takes days to search there. Comparing two fingerprints takes one minute, so I do this first.

### Follow-up

Both fingerprints are identical. What is your next step?

### Follow-up answer

Then the program is the same, and the world around it is different. I compare data, traffic and neighbours: more customers, old records with strange values, another version of a service that we call, or a feature switch. I also check the settings myself. People often mean the file, not the running values.

## Tips

- For each check, say what it stops, how long it takes and who reads the result.
- Speak about the pipeline as a production system. It has keys and it needs protection.
- Don't promise zero findings. Promise a time in which serious ones are repaired.
