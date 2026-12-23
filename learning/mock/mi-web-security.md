---
title: Web and API security
topic: Security
level: Senior
minutes: 25
interviewer: Shweta
role: Security engineer
read: sec-owasp-web-api, sec-devsecops, react-security, sec-managed-identity
summary: Access checks, injection, secrets and the OWASP lists, and how you find and close a weakness.
---

## Intro

Hi, I'm Shweta, and I work in the security team. Today I want to hear how you protect a normal web application and its API. I am not looking for hacking tricks. Tell me how you think, and use examples from your own work.

## Q1 · What is the OWASP Top 10, and how do you really use it in a project?

seconds: 90

### Points

- Says it is a list of the most common and serious web risks
- Says it is for awareness, not a complete security standard
- Names two or three risks, such as broken access control and injection
- Mentions that there is a separate OWASP list for APIs
- Says how the team uses it, for example in design and code reviews

### Good answer

The OWASP Top 10 is a list of the most common and serious risks in web applications. OWASP is an open community, and it updates the list every few years. Examples are broken access control, injection and wrong security settings. There is also a separate list for APIs, because APIs often fail in a different way. There, the first problem is usually a missing check on who owns a record.

I use it to build awareness. It is not a full security standard, so I never say, "We checked ten items, now we are safe." When I need a detailed list of requirements, I use OWASP ASVS, the verification standard.

In my team, we use the list in two places. In design, we ask which of these risks fits the new feature. In code review, we have a few short questions, such as, "Where do we check that this user may see this order?" That one question has found more problems for us than any tool.

### Many people say
"It is a list of ten attacks, like SQL injection and XSS, and we follow it." The list has ten groups of risks, and both examples belong to the same group, injection. Many people forget access control, because it has no famous attack name. It belongs at the top. And "we follow it" needs an example from a real project.

### Follow-up

Can a scanner find all of these risks for you?

### Follow-up answer

No. A scanner is good at known patterns, such as an old library or a missing header. It is weak at business rules. It does not know that Amit must not see an order of Neha. For access checks I need people, reviews and automatic tests with two different users.

## Q2 · A user changes the order number in the URL and sees another customer's order. What is wrong, and how do you fix it everywhere?

seconds: 120

### Points

- Names it: broken object level authorisation, a missing owner check
- Explains that login alone is not enough
- Puts the check on the server, for every request
- Takes the user from the token, never from the request body or URL
- Puts the rule in one shared place, such as a policy or query filter
- Adds a test where user B asks for data of user A

### Good answer

This is broken object level authorisation. The API knows who the user is, but it does not check that the order belongs to this user. So login works, and the access check is missing.

The fix must be on the server and it must run on every request. Hiding a button in the browser does not help. I take the user id from the validated token, never from the URL or the body. Then I load the order with both conditions: this order id and this customer id. If nothing comes back, I return 404, so I don't tell the caller that the order exists.

To fix it everywhere, I don't want each developer to remember it. I put the rule in one place, for example an authorisation policy in .NET or a query filter for the tenant. Then I add automatic tests: user B asks for the order of user A and must get 404. I also search all other endpoints that take an id.

### Many people say
"I encrypt the order number in the URL, so nobody can change it." Then guessing is hard, which is something. But a user can still share, copy or find a link of another person, and the server would open it. The number is not the secret. The missing question is: whose order is this?

### Follow-up

Would it help to change the order numbers to random GUIDs?

### Follow-up answer

It makes guessing much harder, so it is a useful second layer. But it is not the fix. Ids appear in links, logs and emails, so they can leak. When someone has the id, the server must still ask, "Is this person allowed to see this order?"

## Q3 · How do you protect an application against injection, and is an ORM enough?

seconds: 120

### Points

- Explains injection: input is treated as a part of a command
- Uses parameters for SQL, never text joined together
- Says an ORM helps, but raw SQL inside it can still be unsafe
- Uses an allow list where parameters are not possible, such as sort columns
- Mentions cross-site scripting: encode output, and use a content security policy
- Gives the database account only the rights it needs

### Good answer

Injection happens when input from outside becomes a part of a command. The main defence is simple: keep data and command separate. For SQL, that means parameters, always. I never build a query by joining text with user input.

An ORM such as Entity Framework Core uses parameters for normal queries, so it helps a lot. But it is not enough alone. Developers can still write raw SQL and join text inside it. So I look for that in reviews, and a code scanner looks for it in the pipeline. Some things can't be a parameter, for example a column name for sorting. There I use an allow list: only these four names are accepted.

The same idea is true in the browser. For cross-site scripting, the framework encodes the output, and we avoid functions that insert raw HTML. A content security policy is a second layer. Last, the database account of the app has only the rights it needs. Then a mistake costs us less.

### Many people say
"We use Entity Framework, so SQL injection is not possible." For normal LINQ queries this is nearly true, so the team feels safe. Then one report needs a special query, and somebody writes the SQL as text. The question also said "injection", not only SQL: a shell command or an LDAP query has the same problem.

### Follow-up

We validate all input at the front door. Why do you still want parameters?

### Follow-up answer

Validation checks that the data makes sense, for example a date or a length. But a correct name can contain a quote mark, so I can't block all special characters. Parameters make the input safe for the database in every case. I use both, and parameters are the real defence.

## Q4 · Friday afternoon: a developer pushed a production database password to a public Git repository ten minutes ago. What do you do?

seconds: 150

### Points

- Treats the password as already leaked, even after ten minutes
- Changes or disables the password first
- Says that deleting the commit is not enough
- Checks the logs for strange access from the first moment
- Informs security and follows the incident process, without blame
- Prevents it: secret scanning, a vault, managed identity

### Good answer

I treat the password as leaked. Programs watch public repositories all the time, so ten minutes is enough. The first step is to change the password, not to clean Git. If I only delete the commit, the secret is still in the history, in forks and in copies.

So I call the security contact and open an incident. We create a new password, put it in the vault, restart the services that need it, and disable the old one.

At the same time, someone checks the database logs: logins from unknown addresses, large reads, new users. If we see something, or if we can't be sure, the legal and privacy people must know early, because there may be reporting duties.

After that we clean the repository, and we talk about prevention without blaming the developer. We turn on secret scanning that stops a push. And the best answer is to have no password at all: a managed identity for the database.

### Many people say
"I delete the file, force-push, and make the repository private." It is a natural first wish, to make it disappear. But somebody who has copied the password can still log in. These steps take time, and they only feel like a solution. Only a changed password makes the copy useless, so it comes first.

### Follow-up

Changing the password will stop orders for five minutes. The product manager says, "Wait until night." Your answer?

### Follow-up answer

I explain the risk in business words: a stranger may be able to read all customer data right now. Five minutes without orders is a small cost. If the platform allows two valid credentials, I add the new one first, move the services, and then remove the old one. Then there is almost no stop.

## Q5 · Our API allows calls only from our own website with CORS. So other people can't call it, right?

seconds: 90

### Points

- Says clearly: no, CORS does not protect the API from callers
- Explains that the browser applies CORS, not the server
- Says scripts, mobile apps and other servers ignore CORS
- Says real protection is a token check plus an access check
- Warns against reflecting any origin together with credentials
- Adds rate limits against too many calls

### Good answer

No, that is a common mistake. CORS is a rule for browsers. It decides if JavaScript from one website may read an answer from another website. The browser applies the rule, not our API. A script, a mobile app or another server doesn't care about CORS. It can call the API directly.

So CORS is not a door lock. The real protection is on the server. Every call needs a valid token. Then the API checks what this user may do, and which records this user may see. For too many calls, I add rate limits, per user and also per client.

I still set up CORS with care. I list the exact websites that we trust. A dangerous setting is when the server accepts every origin and also allows credentials such as cookies. Then a bad website can read data in the name of a user who is logged in. So a strict CORS list is good, but it is only one small part.

### Many people say
"Right, I tested it with another website, and the browser showed a CORS error." The test is real, and the error looks like a closed door. But the test used a browser, and the browser made the error. The same call from Postman gets an answer. A test should use the way a stranger would use.

### Follow-up

Does CORS at least protect us against cross-site request forgery?

### Follow-up answer

Not fully. The browser still sends some simple requests; it only blocks reading the answer. So a change on the server can happen. If we use cookies, I use SameSite cookies and an anti-forgery token. With a bearer token in a header, the browser does not add it alone, so this risk is much smaller.

## Tips

- Say first what goes wrong, then the main fix, then the second layer.
- For every access question, use the words "on the server" and "for every request".
- When there is a leak, your first action is to stop the damage, not to clean up.
