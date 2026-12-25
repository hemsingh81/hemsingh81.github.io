---
title: OAuth, tokens and Entra ID
topic: Security
level: Senior
minutes: 25
interviewer: Sanjay
role: Identity and security engineer
read: sec-oauth-flows, sec-tokens, sec-entra-authz, sec-managed-identity, why-identity
summary: How users and services log in, what each token is for, and how to work without passwords in Azure.
---

## Intro

Hello, I'm Sanjay, and I look after identity for our platforms. We will talk about OAuth, OpenID Connect and Entra ID. If you don't remember an exact name, just explain the idea. That is more important to me.

## Q1 · OAuth 2.0 and OpenID Connect: what is the difference, in simple words?

seconds: 60

### Points

- Says OAuth 2.0 gives an app permission to call an API
- Says OpenID Connect adds login: who the user is
- Links the access token to the API
- Links the ID token to the client app
- Gives a small example with one login

### Good answer

OAuth 2.0 is about permission. It lets an application call an API for a user, without seeing the password of the user. The result is an access token. OpenID Connect is a thin layer on top of OAuth. It is about login. It tells the application who the user is, and the result is an ID token.

So the ID token is for the client application, and the access token is for the API. An API should never accept an ID token.

Take a small example. A user opens our expense website and signs in with Entra ID. The website gets an ID token, so it can show, "Hello Neha." It also gets an access token for the expense API and sends it with every call. The API checks this access token. It is one login for the user, but two tokens with two different jobs.

### Many people say
"OAuth is authorization, and OpenID Connect is authentication." This is correct, and many candidates stop here. But the two words sound almost the same, and they don't show what can go wrong. An app that takes any access token as proof of login may accept a token that was made for a different app.

### Follow-up

Can the website read the access token to show the user name?

### Follow-up answer

It should not. The access token belongs to the API, and its format can change or be encrypted. The client should treat it as a closed letter and only pass it on. For the name, it uses the ID token or calls the user info endpoint.

## Q2 · You build a single-page app that calls your API. Which login flow do you choose, and where do the tokens live?

seconds: 120

### Points

- Chooses the authorisation code flow with PKCE
- Explains PKCE: a stolen code is useless without the secret verifier
- Says the old implicit flow should not be used any more
- Says a browser app can't keep a client secret
- Explains the risk of tokens in the browser when a script is injected
- Offers a backend for frontend with a secure, HttpOnly cookie

### Good answer

I choose the authorisation code flow with PKCE. The old implicit flow should not be used any more, because it puts tokens in the URL. And a browser app can't keep a client secret, because everyone can read its code.

PKCE solves this. The app makes a random value and keeps it. It sends only a hash of this value at the start. Later, when it exchanges the code for a token, it must show the original value. So a stolen code alone is useless.

The next question is where the tokens live. If they are in the browser, an injected script can use them. For a normal internal app, I keep them in memory, with short lifetimes. For something sensitive, such as banking, I prefer a backend for frontend. That is a small server that keeps the tokens, and the browser gets only a secure, HttpOnly cookie. Then a script can't read a token, but I need protection against cross-site request forgery for the cookie.

### Many people say
"I save the token in local storage and send it in the header." Many tutorials do this, and it works. But every script on the page can read local storage, also one that comes with a package from outside. And the token stays there after the user has closed the tab.

### Follow-up

With this backend, is an injected script no longer a problem?

### Follow-up answer

It is still a problem. The script can't steal the token, but it can send requests from the open page in the name of the user. So the damage is smaller, not zero. We still need output encoding, a content security policy and checked libraries.

## Q3 · Your API receives a JWT. Tell me every check you do before you trust it.

seconds: 120

### Points

- Checks the signature with the public key of the issuer
- Checks the issuer and the audience
- Checks the expiry and the not-before time
- Accepts only the expected signing algorithm
- Checks scopes or roles, then rights on the exact record
- Uses a tested library, not own code

### Good answer

First, I don't write this code myself. I use a tested library, such as the JWT bearer middleware in ASP.NET Core, and I configure it strictly.

The library checks the signature with the public key of the issuer. It loads the keys from the metadata address, so key changes work without a deployment. I accept only the algorithm that I expect, and never a token without a signature.

Then come the claims. The issuer must be my tenant. The audience must be my API, because a real token for another API must not open mine. The token must not be expired, and the not-before time must be in the past, with a small tolerance for clocks.

Now I know that the token is good, but not what the caller may do. So I check the scope or the role, for example, "Orders dot Read." At the end, I check the record itself: does this order belong to this user? Many teams forget this last step.

### Many people say
"I decode the token and check the user id and the expiry date." Both must be read, that is true. But decoding isn't checking. The content of a normal JWT is only encoded text, and anybody can write a token with any name in it. Without the signature, we believe a stranger.

### Follow-up

A user leaves the company. The token is still valid for almost an hour. What do you do?

### Follow-up answer

A signed token is normally valid until it expires, because the API doesn't ask the issuer each time. So I keep access tokens short, disable the user and revoke the refresh tokens. For critical APIs, I use continuous access evaluation where it is supported, or I check a block list.

## Q4 · We have forty services in Azure, and each one has a client secret in its settings. Last month one expired and payments stopped. How would you clean this up?

seconds: 150

### Points

- Makes a list first: which secrets exist, who uses them, when they expire
- Sets alerts for expiry as a quick first help
- Moves Azure services to managed identities
- Gives each identity only the role it needs, on a small scope
- Uses federated credentials for pipelines and other clouds
- Moves in steps and removes the old secrets at the end

### Good answer

My goal is to have almost no secrets, because a secret that doesn't exist can't expire or leak. But first I stop the next failure. I make a list of all forty secrets, with owner, use and expiry date, and I set an alert some weeks before each date.

Then I move the services to managed identities. With a managed identity, Azure creates and changes the credentials, and our code never sees them. In .NET, the Azure Identity library does this. Each service gets its own identity, and only the role it needs, on one resource and not on the whole subscription.

For GitHub Actions or another cloud, I use workload identity federation. The pipeline shows its own short token, and Entra ID trusts it. If a partner still needs a real secret, it goes to Key Vault with automatic rotation.

I start with one low-risk service, then payments, then the others. In the end, I delete the old secrets. If they stay, the risk stays too.

### Many people say
"I put all secrets into Key Vault." This is better than secrets in settings, because access is controlled and logged. But a secret in a vault still has the same expiry date. Payments would stop again. And each service now needs a way to log in to the vault, so the first question comes back.

### Follow-up

System-assigned or user-assigned managed identity: which one do you take?

### Follow-up answer

System-assigned is simple: it lives and dies with one resource. User-assigned is separate, so several resources can share it, and I can give the rights before the deployment. For infrastructure as code and for blue-green deployments, I often take user-assigned. But I don't share one identity between services with different jobs.

## Q5 · A nightly job without any user calls your API. A developer copies the access token of an admin user into the job. It works. What is your reaction?

seconds: 90

### Points

- Says stop: a job must not act as a person
- Explains the problems: too many rights, wrong audit log, token expiry
- Uses client credentials or a managed identity for the job
- Explains application permissions compared with delegated permissions
- Gives the job one small app role only
- Revokes the copied token and sessions of the admin

### Good answer

It works today, but I would stop it. The job is now acting as a person. It has all the rights of an admin, the audit log shows the wrong name, and the token expires soon. Then the developer will copy a new one, or worse, store a refresh token.

A job without a user should have its own identity. In OAuth, this is the client credentials flow. In Azure, I use a managed identity, so there is no secret. The API gives this identity an application permission, also called an app role. That is different from a delegated permission, where an app acts for a user who is logged in.

The job gets only one small role, for example, "read closed invoices," and not admin. The API must check this role, because here we have no user to check.

Last, I revoke the sessions of the admin, because the token was copied into a file. And I explain the reason to the developer.

### Many people say
"We create a technical user with a password that never expires." It is one step better, because the log no longer shows the name of the admin. But a job can't confirm a login on a phone, so somebody makes an exception in the security rules. Then we have an old password with weak protection.

### Follow-up

What if a user calls API A, and API A must call API B for the same user?

### Follow-up answer

Then I use the on-behalf-of flow. API A exchanges the token of the user for a new token for API B. API B still sees the real user and can check the rights. I don't pass the first token through, because its audience is API A, not API B.

## Tips

- For each token, say who it is for: the client, the API or the login server.
- Draw the flow in words: the browser, the login server, the API, in this order.
- When you hear "secret", ask whether a managed identity can replace it.
