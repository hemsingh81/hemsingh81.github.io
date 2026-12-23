---
title: The best password is no password
topic: Security
level: Senior
minutes: 25
interviewer: Sanjay
role: Security engineer
read: sec-managed-identity, lock-c02, net-azure-sdk-identity
summary: Managed identities, a new laptop, a password change that hurts hours later, a partner with one key, and an old secret in Git.
---

## Intro

Hello, I am Sanjay from the security team. Most of my work with secrets is to make them disappear. Some we can't remove, and then we must live with them safely. I will ask you about both kinds.

## Q1 · With a managed identity in Azure, there is no password in our app. So how does the database know that it is really our app?

seconds: 120

### Points

- Azure knows which app runs there, and confirms it
- The app asks a local address for a short-lived token
- The database trusts Entra ID and checks this token
- The identity needs its own small rights in the database
- Whoever can run code in this app can use its identity
- So the right to deploy is also a right to data

### Good answer

Azure confirms it. Azure started the app, so it knows which one it is.

The app asks an address that only it can reach, inside its own environment: please give me a token for the database. A token is a signed ticket that is valid for a short time. It comes from Entra ID, the identity service. The app shows it to the database. The database trusts Entra ID, checks the signature and the name.

But knowing who it is doesn't give any rights. In the database, we create a user for this identity and allow only what it needs, for example read and write in the order tables.

Now the part that people forget. The identity belongs to the place, not to our good code. Whoever can run code in this app gets the same token. So a developer who may deploy can also reach the data, without knowing any password.

So we removed the password, but not the responsibility. I now look carefully at who may deploy.

### Many people say

"Managed identity means Azure stores the password for us in a safe place." It is only half of the idea. The important part is that the app never holds a long-lived secret. It gets a ticket for a short time, and a stolen ticket soon loses its value.

### Follow-up

Five apps share one identity, because it was easier to set up. What is the problem?

### Follow-up answer

All five have the rights of all. The small picture service can read the salary table, only because another app needs it. In the logs, I can't see which app read something. And I can't take away one right without a risk for the others. So I prefer one identity for each app.

## Q2 · Neha starts today and must run our app on her laptop. A colleague wants to send her the settings file with all the keys in the chat. What do you do instead?

seconds: 90

### Points

- She signs in with her own account, not with shared keys
- The code uses her sign-in locally and the identity in Azure
- Her account reaches only the development environment
- No copy of real customer data for development
- Remaining keys stay outside the project folder
- When she leaves, we close one account and change nothing else

### Good answer

I stop the message, because the chat keeps it for years.

Instead, she signs in as herself. The Azure library in .NET can take her sign-in from the command line or from Visual Studio. In Azure, the same code uses the managed identity of the app. So the settings contain only the address of the database.

Her account gets rights in the development environment only. There we have invented customers, never a copy of the real ones.

Some keys will stay, for example for a test payment partner. These she takes from the development vault with her own account. The user secrets of .NET keep them outside the project folder, so they don't land in Git by accident. But they are not encrypted, so only weak test keys belong there.

I test it with one question: what do we do when Neha leaves? The right answer is: we close her account, and no key must change.

### Many people say

"Send the file by email, but with a password on it." Now one more secret travels around, and the keys still land on another laptop. The problem is not the way of sending. The problem is that a person gets shared keys at all.

### Follow-up

It works on her laptop, but in Azure the app gets "access denied" from the vault. Same code. Where do you look first?

### Follow-up answer

At who is calling. On her laptop it was Neha, and she has the right. In Azure it is the app's identity, and perhaps nobody gave it this right. I check that the identity is switched on, then its role on the vault. In production, I also tell the code exactly which kind of sign-in to use.

## Q3 · We changed the password of our database user at noon and updated the vault. All was well. At six in the evening, the app suddenly got login errors. Why so late, and how do you do it better?

seconds: 150

### Points

- Open connections go on working after a password change
- The app still had the old password in memory
- New connections at the evening peak used the old password
- Works with two users, so both passwords are valid
- Moves all apps, checks, and only then closes the old one
- Practises the change, and removes the password where possible

### Good answer

At noon, the app had open connections to the database. A connection checks the password only at the beginning. So the old connections continued, and all looked good.

But the app had read the password at its start and kept it in memory. In the evening more people came. The app needed new connections, tried the old password, and the database said no. The fault happened at noon, we saw it at six.

I do it with two users, A and B, with the same rights. The app uses A. I set a new password for B, put B into the vault, and restart the apps one after the other. Then I look in the database: does anybody still come as A? Only when nobody does, I change A. At every moment, there is a valid password.

And the app should read the vault again when a login fails.

Best of all, where the database supports it, I use a managed identity. Then there is no password to change.

### Many people say

"Update the vault, and the app gets the new password automatically." Many apps read it once, at the start. And a quick look after the change proves nothing, because the old connections still work. You must test with a new connection.

### Follow-up

The database is old and allows only one user with one password. What can you do?

### Follow-up answer

Then there is a short moment that I can't avoid, so I plan it. In a quiet hour, I change the password in the database and the vault directly one after the other. Then I restart the app right away. Short login errors get a new try. And I practise it once in test.

## Q4 · A delivery partner accepts only one API key. It never ends, it works for all our customers, and they offer nothing better. How do you live with such a key?

seconds: 120

### Points

- Keeps it in a vault, readable by one service only
- All calls to the partner go through this one service
- Asks the partner about a second key and fixed addresses
- Watches for unusual calls and compares with the partner's count
- Has a tested plan to change the key quickly
- Writes the risk down, with an owner

### Good answer

I can't make the key better, so I let it do as little as possible.

The key lies in our vault. Only one service may read it, the delivery service. All other apps call this service, not the partner. The service also allows only what we need: create a parcel, ask for its state. If the partner has a function "delete all", our service doesn't offer it.

Then I talk to the partner. Even a simple system can often accept calls only from our fixed addresses, or give us a second key for a change.

I also watch the use. If we normally send three hundred parcels an hour and suddenly there are five thousand, I want to know it. And I compare our number with their number each day. If they count more, somebody else has our key.

Last, a page with the steps: whom do we call, how long does it take, and who may decide. We practise it, and somebody from the business signs the open risk.

### Many people say

"We put it in the Key Vault, so it is safe." The vault protects the key while it lies there. But the app must take it out to use it. If seven apps can read it, seven teams can lose it.

### Follow-up

The partner says: a new key takes us five working days, and the old one stops at once. What do you do with this information?

### Follow-up answer

This is a business risk, not only a technical one. After a leak, we would either leave the key open or send no parcels for five days. So I ask for a second key now, before we need it, and keep it unused in the vault. If they refuse, we plan another way, for example a second delivery company.

## Q5 · In our private repository, a developer finds a storage key from three years ago. They delete the file and say: "Nobody outside could see it, and now it is gone." Can we close this?

seconds: 120

### Points

- No, the first question is if the key still works
- Git keeps the old version, and every copy has it
- In three years, many people and tools could read it
- Changes the key first, after finding out who uses it
- Cleaning the Git history is second, and not enough
- Blocks new secrets before they reach the repository

### Good answer

No. First, Git keeps all old versions. Everybody who downloaded this repository in three years has the key on a laptop. This includes people who left, the outside company from last year, and the build server.

Second, "private" is only true for today. Repositories get opened, moved and shared.

So the only question that counts is: does the key still work? If yes, we change it. After that, the old text in Git has no value, no matter who has it.

Before I change it, I find out who still uses it. A three-year-old key often keeps some forgotten job alive. I look into the access logs, move this job to an identity, and then make the key useless.

Cleaning the Git history can come later. It is a lot of work, it disturbs everybody, and it doesn't reach the copies.

Last, I search all the repositories for more, because one is rarely alone. And I switch on a check that refuses a push with a key in it.

### Many people say

"We remove it from the Git history, then it is clean." It sounds thorough, but it doesn't make the key useless. Copies on other laptops stay. As long as the key works, the history is not our main problem.

### Follow-up

The search finds two hundred possible secrets in all repositories. Many are surely test values. How do you go on?

### Follow-up answer

I test nothing by hand first. I sort by damage: production before test, cloud and payment keys before the rest. Then we check which ones still work, with the teams who own them. Working ones get changed this week. Test values are marked once, so they never come back in the list. And from today, no new one gets in.

## Tips

- For every secret, ask first: can we remove it? Only then: how do we store it?
- Say how a key gets changed without downtime. Many candidates speak only about storing it.
- A deleted file is not a changed key. Say this sentence.
