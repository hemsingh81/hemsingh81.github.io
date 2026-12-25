---
title: Which token, and where does it sleep?
topic: Security
level: Senior
minutes: 25
interviewer: Shweta
role: Security engineer
read: why-identity, why-apim, sec-tokens
summary: Choose the right login flow, keep tokens away from bad hands, live without secrets, and know what you can't do after a theft.
---

## Intro

Hello, I am Shweta, and I work in security. We talk only about protection today. I will not ask you for definitions. I want to know why you choose one way, and what is still open after your choice.

## Q1 · Three programs need a token for our API: a website where customers sign in, a job that runs at night, and an app on a television without a keyboard. Which way does each one use, and why not the same way for all?

seconds: 120

### Points

- Website: authorization code flow with PKCE
- Night job: client credentials, because no user is there
- Television: device code, the user signs in on the phone
- The two questions are: is there a user, can it keep a secret
- Device code is blocked where nobody needs it

### Good answer

I ask two questions. Is there a person? And can the program keep a secret?

On the website, a person is there. I use the authorization code flow with PKCE. The customer types the password only at the sign-in service, never in our page. PKCE makes sure that a stolen code is useless for others.

At night, nobody is there. The job signs in as itself, with client credentials. So its rights belong to the job, and I keep them very small. In Azure, a managed identity does this without a secret.

On the television, a person is there, but typing is terrible. The screen shows a short code, and the person enters it on the phone. This is the device code flow.

Why not one way for all? A job can't click on "allow". And the device code can be misused: somebody sends you a code by mail and asks you to enter it. So I switch it off everywhere except where a television needs it.

### Many people say

"The app asks for name and password and gets a token, one request for all three." It is short, and that's why people like it. But then our program sees every password, and the second factor doesn't work any more.

### Follow-up

The night job should now send each customer a summary of their own documents. A developer says, "Then the job needs a token of each user." What do you answer?

### Follow-up answer

No, at night no user is there who could agree. Collecting thousands of user tokens would be a big danger. It gets its own right to read these documents, only reading, and only this kind. The code decides which customer gets which document, so this needs a good test. The log shows that the job was reading, not the customer.

## Q2 · We build a website for tax returns. The library keeps the access token in the browser's local storage, "everybody does it this way". You would like a server part that holds the tokens. What do you win, what do you pay, and is it worth it?

seconds: 120

### Points

- Every script in the page can read local storage
- With a server part, the browser holds only a protected cookie
- A bad script can't carry the token away any more
- Pays with a server, a session store and a CSRF protection
- Worth it for tax data, not for every small tool

### Good answer

The danger is one bad script in our page. It can come in through a text field or a library that we use. Local storage is open for every script of the page. So the script copies the token and sends it away. Then somebody can use it from another place, while our customer sleeps.

With a server part, also called a backend for the frontend, the tokens never reach the browser. The browser has only a session cookie. It is marked "HTTP only", so no script can read it.

I must be honest: a bad script can still do things while the page is open. But it can't take the key home.

What do I pay? A server that runs all the time, a store for the sessions, and one more stop for each request. Cookies are also sent by themselves, so I need protection against requests from foreign pages.

For tax data, this is clearly worth it. One stolen token shows a person's whole income.

### Many people say

"We make the token valid for five minutes, then local storage is fine." It makes the damage smaller, and I like short times. But the script can wait and take each new token. If there is a refresh token next to it, five minutes mean nothing.

### Follow-up

Now it is an internal page that shows the menu of our canteen. Staff sign in, and that is all. Do you ask for the server part here too?

### Follow-up answer

No. Here the code flow with PKCE in the browser is fine. I'd keep the token in memory and not in local storage, that costs nothing extra. If somebody steals it, they learn what we eat on Friday. Security has a price, and I spend it where the damage is large. But the token must be valid only for the canteen API.

## Q3 · One of our services runs in our own data centre and must read secrets from Azure Key Vault. A developer says, "Managed identity works only inside Azure. So I use a client secret, valid for two years." Is this the only way?

seconds: 120

### Points

- The server can be connected with Azure Arc and get an identity
- Second choice is a certificate, not a text secret
- Two years is a long time for a stolen secret
- A secret needs an owner and a date for the change
- Small rights: only reading, only this one vault

### Good answer

No, there are better ways, and I'd go through them in order.

First, Azure Arc. With it, a server outside of Azure can be connected to Azure. Then this server gets a managed identity too. No secret lies in a file, and nobody must change one.

If Arc isn't allowed on this server, I take a certificate. The private key stays on the machine, and only a signed proof travels. A text secret is different: whoever sees it once can use it from everywhere.

A client secret is my last choice. Then please not for two years. In two years, the developer has another job, and nobody knows why payments stop on a Sunday. I'd take some months, a named owner, and an alert before the end.

In all three cases, the identity gets only one right: read secrets in this one vault.

The original plan stores a secret in a file, only to protect other secrets. That doesn't help much.

### Many people say

"The secret is in an encrypted file, so it is safe." Then where is the key for this file? Usually next to it. Each secret needs another secret, until one of them lies open. An identity from the platform ends this chain.

### Follow-up

The service moves to Azure Container Apps next month. It is deployed every day, in several copies. What changes, and which kind of managed identity do you take?

### Follow-up answer

Now the certificate can go, and we delete it, not only forget it. I take a user-assigned identity. I create it once, give it the right on the vault, and every new version uses it. A system-assigned one belongs to one app and disappears with it. If somebody builds the app again, all rights are missing. One identity for each service, not one for all.

## Q4 · It is ten at night. In the log, the token of one customer is used from two countries at the same time. It is valid for another fifty minutes. What do you do in the next minutes, and what can't you do?

seconds: 150

### Points

- Blocks the account and cancels the refresh token
- The access token still works until its end
- A deny list for this token can stop it, if we have one
- Looks at what was read or changed with it
- Later: shorter times and checks for dangerous actions

### Good answer

First I stop new tokens. I block the sign-in of this customer and cancel all sessions and refresh tokens. This takes a minute.

Now the part that many people don't like to say. The stolen access token still works. Our API checks the signature and the end time, and both are fine. The API doesn't ask anybody if the customer was blocked. So without preparation, I must wait fifty minutes.

If we have a deny list, I put the number of this token on it. The API looks there with each request and refuses it. If not, I can block the strange address at the edge. That helps a little, because the address can change.

Then I look at the log. What was done with the token? Did somebody read data or change something? The customer must hear it from us, and maybe the law asks for a report.

The next day, we make the time shorter. And I'd ask for a new sign-in before dangerous actions, such as a new bank account.

### Many people say

"I delete the token." Where? A signed token is like a train ticket in somebody's pocket. We can stop selling new tickets, and we can tell the guards about one number. We can't pull it out of the pocket.

### Follow-up

The same thing happens in a bank, and this API sends money. The bank says, "Even five minutes is too long." What could be different by design?

### Follow-up answer

Then the token alone must be useless. It can be bound to a key that only the real app has. A copy in another place can't show this key, so the API refuses it. There are standards for this, with a certificate or with DPoP. Also, each transfer needs a fresh confirmation by the customer.

## Q5 · Six of our APIs check tokens with one common secret, the same one that signs them. "Simpler than public keys," says the team. One of the six is a small, badly protected API for holiday requests. What worries you?

seconds: 120

### Points

- Who can check with a common secret can also create tokens
- The weakest API protects all six
- A thief could make a token for the payment API
- Chooses a key pair: private to sign, public to check
- Changing the common secret means changing six systems together

### Good answer

With one common secret, checking and signing are the same thing. Each API that can check a token can also make one.

So look at the holiday API. It is small, nobody cares about it much. If somebody takes over this server, they find the secret. Now they can write their own token: "I am the head of finance, I may use the payment API." The payment API checks it, and everything is correct. The weakest of the six has become the guard of all six.

With a key pair, it is different. Only the sign-in service has the private key, and it can sign. The APIs have the public key. They can check, and nothing more. Everybody may see a public key.

There is a second gain. If the common secret must change, six teams have to do it in the same minute. Public keys are loaded from an address, old and new next to each other, and the change goes quietly.

The library does it for us, so "simpler" isn't even true.

### Many people say

"The secret is long, nobody can guess it." I believe this. But nobody wants to guess it. They read it from a settings file of the smallest system. The number of places decides, not the number of letters.

### Follow-up

One single application signs its own short tokens, for the link "reset my password". It also checks them, and nobody else ever sees them. Key pair here too?

### Follow-up answer

No, here one secret is fine. The same program signs and checks, so there is no second party that could misuse it. It is also faster and has fewer parts. The secret belongs in Key Vault, not in the code. The link must work only once and only for some minutes. The rule is simple: one secret for one owner, a key pair for several.

## Tips

- Start with two questions: is there a person, and can the program keep a secret?
- Say honestly what is still possible after your protection.
- Count the places where a secret lives. Each one is a door.
