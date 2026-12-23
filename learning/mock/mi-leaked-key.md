---
title: Nine hours in public
topic: Security
level: Architect
minutes: 25
interviewer: Sanjay
role: Security engineer
read: lock-c02, sre-incident-command, sec-zero-trust
summary: One story from the first call to the auditor. A storage key was public, and you decide what comes first and whom to tell.
---

## Intro

Hello, I am Sanjay. Today we play one real morning together. Our company runs an online school. You are the architect on duty, and I bring the news step by step. Tell me what you do, in which order, and why.

## Q1 · It is eleven in the morning. A stranger writes: a key for your storage account is in a public repository, since two at night. What do you do in the first fifteen minutes?

seconds: 150

### Points

- Checks the message with own tools, without clicking its links
- Finds out which account it is and what is inside
- Calls an incident, with one leader and a written timeline
- Acts as if the key is already copied
- Making the key useless is more important than deleting the page
- Saves the logs and a picture of the page first

### Good answer

I check it myself, and I don't click the link in the message. I find the repository myself and compare the first letters of the key with ours.

If it is ours, I open an incident. One leads, one writes down each step with the time.

Then I ask, which account is it, and what is in it? An account with school logos is a different case from one with exam papers and names of students.

The key was public for nine hours. Programs search public code for keys all the time, so I act as if somebody has it. This decides my order. Deleting the page feels good, but it helps very little. I must make the key useless. Before the page goes away, somebody makes a picture of it with the time.

In parallel, one person makes sure that the logs of the account are saved, in a place that this key can't reach.

The stranger gets a short, friendly answer: thank you, we are working on it.

### Many people say

"I delete the repository immediately." It is a natural first step, but the key still works for everybody who copied it. You also lose information: who added it, when, and what else was in there. The page should go away soon, but after the key.

### Follow-up

The repository is not ours. It belongs to a freelancer who worked for us last year. What changes?

### Follow-up answer

The first step stays the same, because the key is ours and we can switch it off alone. Then somebody calls the freelancer, politely, and asks to take it down and to tell us what else is there. If not, we use the report form of the website. Later, we check which accesses of old partners are still open.

## Q2 · You want to replace the key at once. A developer stops you: "The exam runs until one, with three thousand students. The exam app uses the same key!" What do you decide?

seconds: 150

### Points

- Asks what the key allows: read, change and delete everything
- Looks for a step that locks others out without stopping the exam
- Allows the account only for our own networks right now
- Moves the exam app to the second key, then replaces the first
- Has a clear limit: signs of misuse mean switch off now
- The business leader decides with me, and it is written down

### Good answer

I don't want to choose between the exam and security. I look for a third way, and I give it ten minutes.

This key can do everything: read, change, delete. That includes the exam answers. So waiting is not safe for the exam either.

First step: the storage account has a firewall. I allow only the networks of our own apps. A stranger with the key is then outside. It takes some minutes, and the exam goes on.

Second step: a storage account has two keys, exactly for such a change. We check if the second one is also in the repository. If not, the exam app moves to the second key, one server after the other. Then we replace the public one.

But I set a limit. If the logs show that somebody is deleting or changing files now, I switch the key off immediately, with or without the exam.

The school director agrees. The decision and the time go into our list.

### Many people say

"Security first, I replace the key now." It is brave, but you create a sure damage to prevent a possible one, and you didn't look for another way. "We wait until one" is weak too. It gives a stranger two more hours.

### Follow-up

The firewall is not possible, because the students' phones load files directly from this storage. What now?

### Follow-up answer

Then I look at how they do it. Usually, phones get temporary links that were signed with this key. If I replace the key, all these links die. So the app must first sign new links with the second key. How long do old links live? If it is one hour, I replace the public key after that.

## Q3 · The key is dead, and the exam went well. The director comes to you: "Did somebody take the data of our students? Yes or no." How do you find out, and what do you tell them?

seconds: 150

### Points

- Says honestly: three answers are possible, not two
- Looks who used the account, from which addresses, and when
- Separates our own apps, because they used the same key
- Compares the amount of data that left with normal nights
- Missing logs mean "we don't know", not "nothing happened"
- Gives the director a time for the next answer

### Good answer

I tell the director that there are three possible answers. Yes, we see it. No sign, and our logs are complete. Or, we can't know, because the logs are missing.

Then I look. The access log of the storage shows each read: time, address, file. Our own apps used the same key, so I take out their known addresses. Did an unknown address first ask for a list of all files, and then read them one after the other? People don't do this. Programs do.

But this detailed log must be switched on before. In many projects it isn't. Then I still have simple numbers, for example how much data left the account each hour. If normally it is two gigabytes at night, and last night it was ninety, that is a clear sign.

Without logs, I don't say "we found nothing". I say, "We can't exclude it, so we must act as if it happened."

And I promise, "At four o'clock you hear from me again."

### Many people say

"We checked and found no sign of misuse." Check first where you looked. If the detailed log was never switched on, this sentence is true and still misleading. A director will repeat it outside, and must correct it later.

### Follow-up

You see many reads from an address of a big cloud provider. A colleague says: it is a cloud, so it is surely one of our own services. Do you agree?

### Follow-up answer

No. Anybody can rent a machine in a cloud. I compare the address with the list of our own services and ask each team. I also look at the behaviour: our apps read single files during the exam. This one read everything in order, at five in the morning. If nobody knows the address, it counts as unknown.

## Q4 · Now you know it. At five in the morning, an unknown address read twelve thousand files with names and marks of students. Who must hear this from you today, and what do you say?

seconds: 150

### Points

- The management and the privacy and legal people at once
- Law and contracts may set short deadlines, so legal checks today
- One person speaks to the outside, and all say the same
- Facts: what, when, how many, what is safe now
- No guesses, no names, and nothing made to look small
- The people concerned learn what they can do themselves

### Good answer

First, inside. The management, our privacy officer Rekha, and legal, all in one call. I bring the facts: twelve thousand files, names and marks, read at five in the morning, the key is dead now.

Rekha decides with legal what we must report, to whom, and until when. There can be a short deadline from the law or from our contracts. So I don't wait until I know everything.

Then outside, with one voice. The support team gets a text, because the first parents will call them, not me. All of us say the same.

The message is simple. What happened. Which data. What was not in there, for example payment data, but only if we have really checked it. What we have done. What you can do: be careful with emails that know your child's marks. And where you can ask.

What I don't say: "Your data's security is very important to us" as the first sentence. And not "only marks". For a parent, that isn't small.

### Many people say

"We wait until the investigation is finished, so we say nothing wrong." This can take weeks, and deadlines may pass. If parents read it somewhere else first, they don't believe us any more. We can say little today, but it must be true.

### Follow-up

The marketing head wants to write "a small number of files was accessed". Is this acceptable?

### Follow-up answer

No. Twelve thousand is not small, and the number will become known. I suggest the plain number and what it means: files with names and marks of students from this school year. If we must correct a nice text later, nobody believes the next one. Legal has the last word, not marketing.

## Q5 · Two weeks later, an auditor asks you: "Prove to me that the stranger is not still inside, and that this can't happen again." What do you answer?

seconds: 180

### Points

- Nobody can prove "never", so shows what was checked
- Looked for things that live longer than the key
- Read the taken files for other passwords, and changed them
- Checked for changed files and new accounts
- Keys are switched off, and apps use identities
- Shows a test: a planted key is found within minutes

### Good answer

I start honestly. I can't prove "never". I can show what we checked, what we changed, and how quickly we would see it now.

Still inside? The key is dead, but it could have opened other doors. So we looked for things that live longer. Were there other secrets in the twelve thousand files? We found two passwords in an old settings file, and we changed both. Did somebody put new or changed files there? We compared with the backup. Are there new accounts, or logins from the same address in other systems? We found none.

Again? The storage no longer accepts keys at all. The apps use managed identities, so there is no such key to publish. For the few secrets that remain, a check stops them before they reach a repository.

And the auditor can test it. We put a harmless test key into a test repository. After four minutes, a person on call had the message.

One risk is still open: old partners. We finish that in March.

### Many people say

"The key was replaced, and all developers had a training." This repairs yesterday's key. It doesn't answer the first question, what the stranger could have found during nine hours. And training alone is not a proof, because people still make mistakes.

### Follow-up

The auditor asks why you speak about the open risk with old partners. Your boss is not happy about it either. Was it wise?

### Follow-up answer

Yes. An auditor finds such things anyway, and then they trust the rest of my report less. With an owner and a date, an open risk shows that we know our system. But I should have told my boss before the meeting, not in it. That is my mistake, and I would say so.

## Tips

- Say your order aloud: make it useless, save the traces, find out, tell, repair.
- Learn the sentence "we don't know yet, and you hear from me at four".
- Ask what the key could open next. One leaked key often leads to the next secret.
