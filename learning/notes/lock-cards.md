---
title: The trick cards · 24 tricks, one card each
track: The Security Case Files
date: 2026-12-23
summary: Twenty-four common tricks on one small card each. What was trusted, the first sign, how to stop it, notice it and limit the damage, and the cheapest first step.
---

Somebody at work has said a word like "consent" or "sharing link", and you have five minutes before the meeting. This page is made for that moment. It's also the page to keep open when you review a design.

## Learning objectives

After reading this page, you'll be able to:

- Recognise 24 common tricks by their first sign.
- Name one guard that stops each trick, one that notices it, and one that limits the damage.
- Choose a cheap first step for the tricks that worry you most.
- Explain the difference between tricks that people often mix up.

## In short

Here's how to use this page. Don't read it from top to bottom.

1. Look at the table "24 tricks at a glance". Mark each trick that could happen to you.
2. Read those cards. Start with "What was trusted", and ask, "Do we trust that too?"
3. Look at the three guards. Do you have at least one of each kind?
4. Do the cheapest first step this week. Plan the rest.
5. If two cards sound alike, look at "Pairs that people mix up".

Each card has the same rows. The last row names the case that teaches the trick, or the case that comes closest.

> [!NOTE]
> A card explains a trick in the open. If you'd like to solve the case yourself, read the case first and come back later.

> **Related tracks:** [The map of all cases](#lock-story) · [24 practice situations](#lock-scenarios) · [OWASP for web and APIs](#sec-owasp-web-api) · [Security cheat sheet](#sec-cheatsheet)

## Words you need

These words come back on many cards.

| Word | Simple meaning |
|---|---|
| **The visitor** | Our name for whoever comes in without being invited |
| **Session** | The time after a sign-in in which the system still remembers you |
| **Token** | A small digital pass. Often, whoever holds it can use it |
| **Passkey** | A sign-in with a key pair on your device. It works only on the site where you made it |
| **Second step** | Something more than a password, such as a code, an app or a passkey |
| **Scope** | How much a key or token may open |
| **Least privilege** | Only the rights that the job needs, and no more |
| **Allow list** | A list of what's permitted. Everything else is refused |
| **Vault** | A guarded store for secrets, with a log of who took what |
| **Managed identity** | An identity that the cloud gives to a program, so that you store no secret |
| **Pipeline** | The machines that build, test and release your code |
| **Out of band** | Over a second, separate channel that you already know |

## How the three guards work together

Every card has the same three guards. This drawing shows why you need more than one.

```mermaid
flowchart LR
  v["A trick"] --> s{"Stop it<br/>does it fail?"}
  s -- "yes" --> ok["Nothing<br/>happens"]
  s -- "no" --> n{"Notice it<br/>does anybody<br/>see it?"}
  n -- "soon" --> small["Small<br/>damage"]
  n -- "late, or never" --> l["Limit it<br/>decides how bad"]
```

- **Stop** is the best guard, until the day when it fails.
- **Notice** only helps if a person knows what to do next.
- **Limit** works even when nobody is awake. It's the guard that most teams forget.

## 24 tricks at a glance

This table shows each trick with its three guards in a few words. Choose a name to jump to its card.

| Trick | Stop it | Notice it | Limit it |
|---|---|---|---|
| [The sign-in page in the middle](#h-the-sign-in-page-in-the-middle) | Passkeys | Session from a new place | Short, bound sessions |
| [The reused password](#h-the-reused-password) | Second step, leaked-password list | Many failed sign-ins | One password opens one thing |
| [The tired approval tap](#h-the-tired-approval-tap) | Number matching, passkeys | Many refused prompts | Few rights each day |
| [The help desk reset](#h-the-help-desk-reset) | Call back a known number | Reset, then new device | Waiting time after a reset |
| [The look-alike address](#h-the-look-alike-address) | Bookmarks, passkeys | Watch new similar names | Fast takedown, fast warning |
| [The changed bank account](#h-the-changed-bank-account) | Call back, two people | Alarm on changed details | Waiting time, bank hotline |
| [The key that got out](#h-the-key-that-got-out) | No stored key at all | Secret scanning | Narrow scope, quick revoking |
| [The app that asks for consent](#h-the-app-that-asks-for-consent) | Approved apps only | New consent, wide rights | Small permissions |
| [The home-made pass](#h-the-home-made-pass) | A signature | Same pass twice | Short life, used list |
| [The shared or forgotten account](#h-the-shared-or-forgotten-account) | One account, one owner | Sign-in after the last day | End dates |
| [The neighbour's record](#h-the-neighbour-s-record) | Ownership check in one place | One user, many numbers | Few fields, slow counting |
| [Text that becomes an order](#h-text-that-becomes-an-order) | Parameters, output encoding | Strange errors | Weak database account |
| [Orders hidden in text for an AI](#h-orders-hidden-in-text-for-an-ai) | No dangerous tools | Log every tool call | A person confirms |
| [The file with a surprise](#h-the-file-with-a-surprise) | Allow list, new name | Odd types and sizes | A separate place |
| [The package with a similar name](#h-the-package-with-a-similar-name) | Lock file, waiting time | New names in a review | Builds without keys |
| [The pipeline that holds all the keys](#h-the-pipeline-that-holds-all-the-keys) | Build and deploy apart | Release without a request | Short-lived identity |
| [The generous link](#h-the-generous-link) | Narrow, short links | Reads from outside | Less old data |
| [The forgotten subdomain](#h-the-forgotten-subdomain) | Delete the name first | Names that lead nowhere | Narrow cookies |
| [The open admin page](#h-the-open-admin-page) | Not on the internet | Scan yourself | Strong sign-in, few rights |
| [The flood and the open wallet](#h-the-flood-and-the-open-wallet) | Limits for each caller | Cost and traffic alarms | A hard ceiling |
| [The visitor in the noise](#h-the-visitor-in-the-noise) | Fewer, better alarms | Honey tokens | An owner and a playbook |
| [The log that knew too much](#h-the-log-that-knew-too-much) | Don't write it | Search your own logs | Short storage |
| [The laptop on the train](#h-the-laptop-on-the-train) | Encrypted disk, screen lock | A phone call | End sessions, wipe |
| [The backup that was deleted first](#h-the-backup-that-was-deleted-first) | A separate account | Alarm on deletions | A copy nobody can change |

> [!WARNING]
> A card is a start, not a proof. Test a guard before you trust it, and only on systems that are yours or with written permission.

## Cards for sign-in and people

These six tricks don't break any software. They use normal doors, and people who are helpful, tired or in a hurry.

### The sign-in page in the middle

You sign in on a page that looks right. It passes everything to the real site, second step included, and keeps the session for the visitor.

| Card | The sign-in page in the middle |
|---|---|
| **The trick** | A copy of the page stands between you and the real one, in real time |
| **What was trusted** | "The second step was right, so the session belongs to our colleague" |
| **First sign** | One session, and suddenly another country or another kind of device |
| **Stop it** | Passkeys or security keys. They're bound to the real address, so they don't answer on a copy. Require them, because an old way in beside them stays open |
| **Notice it** | Compare place, network and device at the sign-in with each later use |
| **Limit the damage** | Shorter sessions, sessions bound to a device, and a fresh sign-in before money moves |
| **Cheapest first step** | Give passkeys to the people who handle money or admin rights. Start with ten |
| **People mix it up with** | [The reused password](#h-the-reused-password). There, nobody needs you at all |
| **Case** | [Case 1 · The login from two cities](#lock-c01) |

### The reused password

A shop loses its password list. The visitor tries the same pairs of mail address and password everywhere else.

| Card | The reused password |
|---|---|
| **The trick** | Old passwords from one site open accounts on another |
| **What was trusted** | "Only our user knows this password" |
| **First sign** | Many accounts, one or two tries each, and a few of them succeed |
| **Stop it** | A second step. Also compare new passwords with a list of leaked ones, as NIST asks |
| **Notice it** | Count failed sign-ins for the whole site, not only for each account |
| **Limit the damage** | Ask again before a change of address, mail or payment. Tell the user about new devices |
| **Cheapest first step** | Switch on the check against leaked passwords. Give the team a password manager |
| **People mix it up with** | Guessing, where the visitor tries many passwords on one account. A lock after ten tries stops guessing, but hardly helps here |
| **Case** | Closest: [Case 1](#lock-c01) |

### The tired approval tap

It's 1 a.m., and the phone asks, "Is this you?" It asks again, and again. At the twentieth time, a tired person taps "yes" to get some sleep.

| Card | The tired approval tap |
|---|---|
| **The trick** | The visitor already has the password, and sends prompts until somebody gives up |
| **What was trusted** | "A tap means that a person has thought about it" |
| **First sign** | Several refused prompts, and then one approval |
| **Stop it** | Passkeys. If you can't have them yet, number matching: you type the number from the sign-in screen. If you didn't start the sign-in, you don't see one |
| **Notice it** | An alarm after three refused prompts. Each one means that a password is known |
| **Limit the damage** | No permanent admin rights, so that one tap opens little |
| **Cheapest first step** | Switch on number matching. Tell everybody: "A prompt you didn't start is a reason to call us" |
| **People mix it up with** | [The sign-in page in the middle](#h-the-sign-in-page-in-the-middle). There, you started the sign-in yourself |
| **Case** | [Case 1](#lock-c01) |

### The help desk reset

The visitor doesn't attack the lock. They call the people who hand out new keys, and say, "I've lost my phone."

| Card | The help desk reset |
|---|---|
| **The trick** | A friendly caller gets a new password or a new second step for somebody else's account |
| **What was trusted** | A name, a birthday and a staff number. All three are easy to find |
| **First sign** | A reset, then a new device, then a sign-in from a new place, all within an hour |
| **Stop it** | Call back on the number in the staff list. If that phone is lost, call the person's manager on a known number |
| **Notice it** | Send a message about each reset to the old address, to the old phone and to the manager |
| **Limit the damage** | After a reset, no payments and no admin rights for a day |
| **Cheapest first step** | Write the reset steps on one page. Add the sentence, "You may always say no and call back" |
| **People mix it up with** | [The changed bank account](#h-the-changed-bank-account). It's the same game, but the prize is money and not access |
| **Case** | [Case 1](#lock-c01) |

The help desk isn't the weak point here. A help desk that's measured only by speed is.

### The look-alike address

One letter is different, or the ending is new. On a phone screen, at the end of the day, nobody sees it.

| Card | The look-alike address |
|---|---|
| **The trick** | A domain that looks like yours, for mail or for a copy of your page |
| **What was trusted** | The eye. People read the first letters and the logo |
| **First sign** | A customer asks about a mail that you never sent |
| **Stop it** | Passkeys and password managers. They compare the address letter by letter, and people don't |
| **Notice it** | A service that reports newly registered names close to yours. Mark mail from outside, too |
| **Limit the damage** | A short page called "How we write to you", and a known way to report a copy to its host |
| **Cheapest first step** | Register the two or three most likely variants. Never use surprising new domains yourself |
| **People mix it up with** | Mail with your real domain as a false sender. SPF, DKIM and DMARC help against that, but not against a look-alike |
| **Case** | [Case 3 · The invoice with the right logo](#lock-c03) |

### The changed bank account

The supplier is real, the invoice is real, and the amount is right. Only the account number is new.

| Card | The changed bank account |
|---|---|
| **The trick** | A mail asks you to send the next payment somewhere else. It may even come from the supplier's real mailbox |
| **What was trusted** | The channel. The question and its confirmation came the same way |
| **First sign** | New bank details, and then a payment within days. Later, a supplier who's still waiting |
| **Stop it** | Call a number that you already had, before you change anything. A second person approves |
| **Notice it** | An alarm for each changed account, and a list of changes for the finance head every week |
| **Limit the damage** | A small first payment, or a few days of waiting. Keep the bank's fraud hotline on the wall |
| **Cheapest first step** | One sentence as a rule: "We never change bank details because of a mail" |
| **People mix it up with** | [The look-alike address](#h-the-look-alike-address). A real mailbox passes each address check |
| **Case** | [Case 3](#lock-c03) |

The FBI counted about 55 billion US dollars of exposed loss from such mail fraud between October 2013 and December 2023. That's why this dull card stands beside the technical ones.

## Cards for secrets and keys

A key doesn't ask who's holding it. These four tricks use that.

### The key that got out

A key lands in the code, in a chat or in a screenshot. Later, somebody deletes the line. The key still works.

| Card | The key that got out |
|---|---|
| **The trick** | Search public and private places for keys, and try them |
| **What was trusted** | "We've deleted it, so it's gone." History keeps it, and so does each copy |
| **First sign** | The key is used from a new network, or for a service that you never use |
| **Stop it** | Don't have the key. A managed identity or a federated sign-in leaves nothing to copy |
| **Notice it** | Secret scanning in the repository, with push protection, so that the key never arrives |
| **Limit the damage** | One key for one job, with a narrow scope and an end date. Practise how to change it |
| **Cheapest first step** | Switch on secret scanning today. If it finds a key, make it invalid first and tidy up later |
| **People mix it up with** | [The generous link](#h-the-generous-link). A key should never leave the house. A link was made to be given away |
| **Case** | [Case 2 · The key nobody took back](#lock-c02) |

GitHub reported more than 39 million leaked secrets on its platform for the year 2024. So this isn't a rare accident.

### The app that asks for consent

A window says, "Mail Helper would like to read your mailbox." You click "Accept". No password was stolen, and no password change will help.

| Card | The app that asks for consent |
|---|---|
| **The trick** | A foreign app gets its own token to your data, with your permission |
| **What was trusted** | The word "app", a nice icon, and the sign-in page, which really was the right one |
| **First sign** | A new app with rights such as "read all mail", used by one or two people |
| **Stop it** | Let users accept only apps from checked publishers with small rights. The rest needs an admin |
| **Notice it** | A weekly list of new consents, and an alarm for wide rights |
| **Limit the damage** | Remove the app's permission and its tokens. Changing the password isn't enough |
| **Cheapest first step** | Open the list of apps that already have consent. Ask about the three widest ones |
| **People mix it up with** | [The sign-in page in the middle](#h-the-sign-in-page-in-the-middle). There, the page was false. Here, the page is real and the guest is the problem |
| **Case** | Closest: [Case 9](#lock-c09). For the technology, see [scopes, roles and consent](#sec-oauth-flows/h-scopes-roles-and-consent) |

### The home-made pass

A ticket, a voucher or a link carries its own data: seat, price, user number. It looks like nonsense, so everybody thinks that it's safe.

| Card | The home-made pass |
|---|---|
| **The trick** | Read the pass, change it or copy it, and show it at the gate |
| **What was trusted** | "Nobody can read it, so nobody can make it" |
| **First sign** | Two people with the same pass, or a pass for something that you never sold |
| **Stop it** | A signature, which the gate checks each time. Use a known library, never your own idea |
| **Notice it** | Write down each used pass. Raise an alarm when one comes back |
| **Limit the damage** | A short life, one use, and a key that you can change without printing everything again |
| **Cheapest first step** | Ask one question: "If I change one character, what refuses it?" Then try it on your own test system |
| **People mix it up with** | [The generous link](#h-the-generous-link). There, the pass is genuine, but it opens too much |
| **Case** | [Case 6 · The ticket anybody could print](#lock-c06) |

### The shared or forgotten account

Five people know the password of "admin2". Or a person left, and the account stayed. In both cases, a name in the log points at nobody.

| Card | The shared or forgotten account |
|---|---|
| **The trick** | Use an account that no single person watches |
| **What was trusted** | "Somebody surely looks after it" |
| **First sign** | A sign-in after somebody's last day, or from two places at once |
| **Stop it** | One person, one account. For programs, an account with a named owner and no password that a person knows |
| **Notice it** | Compare all accounts with the staff list each month. The accounts left over are your work |
| **Limit the damage** | End dates on accounts, admin rights only for some hours, and few rights for night jobs |
| **Cheapest first step** | Export the accounts of your three most important systems. Write a name beside each one |
| **People mix it up with** | [The reused password](#h-the-reused-password). There, the account has an owner who'd notice something |
| **Case** | [Case 9 · The colleague who left in March](#lock-c09) |

A shared account also hurts honest people. When something goes wrong, nobody can prove that it wasn't them.

## Cards for applications

These four tricks live in the code that you write. In all of them, the application believes something that came from outside.

### The neighbour's record

You're signed in, and you look at your own invoice, number 7001. You ask for 7002, and you get it.

| Card | The neighbour's record |
|---|---|
| **The trick** | Ask for somebody else's object with your own valid sign-in |
| **What was trusted** | "Who's signed in will only ask for their own things" |
| **First sign** | One user reads many different records in a short time, often in order |
| **Stop it** | Check in one central place, on the server: does this object belong to this user? |
| **Notice it** | Count different objects for each user and hour. Also count refusals |
| **Limit the damage** | Send only the fields that the screen needs. Slow down a user who's counting |
| **Cheapest first step** | One test with two users: B asks for A's object, and must get "not found" |
| **People mix it up with** | A missing sign-in. Here the sign-in works well, and that's why nobody looks further |
| **Case** | [Case 4 · The neighbour's report](#lock-c04) |

OWASP puts this hole at number 1 in its list for APIs. Long random numbers make it harder to guess, but they aren't a lock.

### Text that becomes an order

A visitor writes into a search box. Your code glues the text into a command, and the machine can't see where the data ends.

| Card | Text that becomes an order |
|---|---|
| **The trick** | `[text that closes the quote and adds a condition]`, sent to a database, a page or a shell |
| **What was trusted** | "What comes from the form is only text" |
| **First sign** | Database errors after a search, or a page that suddenly loads a script from elsewhere |
| **Stop it** | Parameters for the database, output encoding for the page. Data never becomes a part of the command |
| **Notice it** | Log database errors with the route, and send reports from your content security policy |
| **Limit the damage** | A database account that can only do what this page needs. No rights to change tables |
| **Cheapest first step** | Search your code for queries that are built by gluing strings. Repair the public ones first |
| **People mix it up with** | "Bad characters". You can't list them all. Separate order and data, and characters don't matter |
| **Case** | [Case 5 · The search box that took orders](#lock-c05) |

### Orders hidden in text for an AI

Your assistant reads a mail, a web page or a CV. Between the lines stands a sentence that's meant for the machine, not for you.

| Card | Orders hidden in text for an AI |
|---|---|
| **The trick** | `[a sentence that asks the assistant to do something else]`, in white letters or far down in a document |
| **What was trusted** | "The model knows the difference between a document and an instruction." It often doesn't |
| **First sign** | The assistant calls a tool that has nothing to do with the user's question |
| **Stop it** | You can't stop the sentence. Stop the action: give the assistant no tool that could hurt |
| **Notice it** | Log each tool call with its reason. Compare it with what the user asked |
| **Limit the damage** | The assistant gets the rights of this one user, and a person confirms money, deletion and mail to outside |
| **Cheapest first step** | List the assistant's tools. Remove those that nobody has missed for a week |
| **People mix it up with** | [Text that becomes an order](#h-text-that-becomes-an-order). A database has parameters as a clean cure. A model has no such cure yet |
| **Case** | [Case 5](#lock-c05), and [the gate in the AI Chronicles](#aic-c11) |

### The file with a surprise

People may upload a photo. What arrives calls itself a photo, and is something else.

| Card | The file with a surprise |
|---|---|
| **The trick** | A file with a false type, a difficult name, or a size that fills the disk after unpacking |
| **What was trusted** | The file name and the type that the sender wrote on it |
| **First sign** | Files with odd types, or somebody opens the upload folder directly |
| **Stop it** | An allow list of types, a check of the real content, a size limit, and a new name made by you |
| **Notice it** | A malware scan before anybody can download it. Count refused files |
| **Limit the damage** | Store files on another host or outside the web folder. Nothing there may run as a program |
| **Cheapest first step** | Give each upload a random name and a fixed size limit |
| **People mix it up with** | [Text that becomes an order](#h-text-that-becomes-an-order). A file can also carry such text, for example in its name |
| **Case** | Closest: [Case 5](#lock-c05) |

Making a new picture from an uploaded one removes most hidden extras. It isn't perfect, so keep the picture software up to date.

## Cards for supply chain and pipeline

Most of your software was written by people you've never met. These two tricks use the road on which that code reaches you.

### The package with a similar name

A developer wants a well-known package and types one letter wrong. A package with exactly that name exists, and somebody has waited for this.

| Card | The package with a similar name |
|---|---|
| **The trick** | A foreign package with a familiar name, or a new bad version of a package that you know |
| **What was trusted** | The name, and the number of downloads |
| **First sign** | A new name in the lock file that nobody can explain. Or a build that talks to an unknown address |
| **Stop it** | A lock file, exact versions, and some days of waiting before you take a new version |
| **Notice it** | Show each new package in the code review. Use a scanner for known bad versions |
| **Limit the damage** | No install scripts, and no production keys on the machine that builds |
| **Cheapest first step** | Let the build fail if the lock file doesn't match. It's usually one setting |
| **People mix it up with** | A known hole in an honest package. There you should update soon. Here you should wait a little |
| **Case** | [Case 7 · The package with the friendly name](#lock-c07) |

In September 2025, a worm that spread by itself got into more than 500 npm packages. The waiting time gives others the chance to notice such a thing before you install it.

### The pipeline that holds all the keys

The build machine downloads code from strangers, runs it, and has the right to change production. That's three jobs for one machine.

| Card | The pipeline that holds all the keys |
|---|---|
| **The trick** | Get any code to run in the build, for example through an action whose version label was moved |
| **What was trusted** | "Only our own code runs there" |
| **First sign** | A release without a pull request, or secrets in a build log |
| **Stop it** | Build and deploy in separate jobs. Pin foreign actions to a full commit number, not to a label |
| **Notice it** | An alarm for each use of the deploy identity outside the normal pipeline |
| **Limit the damage** | A short-lived identity for each run, in place of a stored key |
| **Cheapest first step** | List all secrets that your build job can read. Move the deploy key out of it |
| **People mix it up with** | [The key that got out](#h-the-key-that-got-out). There, a key lies around. Here, a stranger works in the room where the keys hang |
| **Case** | [Case 7](#lock-c07) |

In March 2025, version labels of a popular GitHub Action were moved to bad code. More than 23,000 repositories used that action, and secrets could land in their build logs.

## Cards for cloud and data

In the cloud, a door is only a setting. That's comfortable, and it's the reason for these four tricks.

### The generous link

You want to share one file. The tool offers a link for the whole store, valid for years, and it works at once.

| Card | The generous link |
|---|---|
| **The trick** | Use a real link that opens more than its maker thought |
| **What was trusted** | "Only the person who got the link will use it, and only for this file" |
| **First sign** | Reads from networks that you don't know, or your files in a search engine |
| **Stop it** | A link for one file, only for reading, for hours or days. Keep public access off |
| **Notice it** | Access logs of the store, and a policy that reports stores with open doors |
| **Limit the damage** | Delete what you don't need any more. Make links that you can revoke without changing all keys |
| **Cheapest first step** | Look for links that never end. Write down who made each one, and why |
| **People mix it up with** | [The neighbour's record](#h-the-neighbour-s-record). There, the application forgets a check. Here, the store does exactly what the link says |
| **Case** | [Case 8 · The cupboard on the pavement](#lock-c08) |

In 2023, the security company Wiz found such a link from an AI research team at Microsoft. It opened 38 terabytes of private data, and it was valid until 2051.

### The forgotten subdomain

The summer campaign is over, and the web server is deleted. The name `summer.example.com` still points to its old place. Now somebody else rents that place.

| Card | The forgotten subdomain |
|---|---|
| **The trick** | Take over the address behind a name that you still own |
| **What was trusted** | "The name is ours, so the page is ours" |
| **First sign** | A name of yours that shows an error from a hosting company, or a page that nobody knows |
| **Stop it** | Delete the name first, and the server after it. Some clouds can tie the two together |
| **Notice it** | A weekly job that opens all your names and reports the ones that lead nowhere |
| **Limit the damage** | Cookies only for the exact host, not for all names under your domain |
| **Cheapest first step** | Print the list of your DNS names. Ask an owner for each one, and delete the rest |
| **People mix it up with** | [The look-alike address](#h-the-look-alike-address). There, the name is false. Here, the name is truly yours |
| **Case** | Closest: [Case 8](#lock-c08) |

### The open admin page

A test database, a dashboard or a control page is reachable from the whole internet. "Nobody knows the address", says the team. Machines try all addresses, every day.

| Card | The open admin page |
|---|---|
| **The trick** | Find management pages and try default passwords or known holes |
| **What was trusted** | "It's only for us, and nobody will find it" |
| **First sign** | Sign-in attempts from everywhere, a few hours after you switched it on |
| **Stop it** | No public address. Reach it over a private network or a gate that asks for your company sign-in |
| **Notice it** | Look at yourself from outside, each week. Only your own addresses |
| **Limit the damage** | No default passwords, a second step, quick updates, and no way from there into the rest |
| **Cheapest first step** | Make a list of everything that has a public address. Switch off what nobody needs |
| **People mix it up with** | A normal public sign-in page. That one must be open. This one must not |
| **Case** | Closest: [Case 12](#lock-c12), about finding weak points. See also [Zero Trust](#sec-zero-trust) |

In Verizon's report for 2026, known weak points became the most common first way in, before stolen passwords. So a management page with an old version is urgent.

### The flood and the open wallet

Too many requests arrive at once. In the old world, your site went down. In the cloud it grows with them, and the bill arrives later.

| Card | The flood and the open wallet |
|---|---|
| **The trick** | Use up your machines (denial of service) or your money (denial of wallet) |
| **What was trusted** | "Automatic growth is always good" |
| **First sign** | More requests, but not more customers. Or a daily cost far above last week's |
| **Stop it** | Limits for each caller, protection in front of the site, and a size limit for each request |
| **Notice it** | An alarm on cost for each day, and on requests for each customer |
| **Limit the damage** | A hard ceiling for growth, short time limits, and expensive jobs only after sign-in |
| **Cheapest first step** | Set a maximum number of copies. Then choose what should happen when you reach it |
| **People mix it up with** | A good day. A film star names your shop, and the curve looks the same. Look at what people do after the first page |
| **Case** | Closest: [Case 2](#lock-c02), with a cloud bill that triples |

A budget alarm isn't a brake. Azure's page on budgets says that resources aren't affected when a budget is exceeded. The cost data can also be many hours old.

## Cards for noticing and recovering

The last four cards are about the days when something gets through. Two of them aren't even tricks. They're accidents that a visitor is glad about.

### The visitor in the noise

The alarm system rings 300 times a day. The visitor doesn't need to hide. It's enough to be number 212.

| Card | The visitor in the noise |
|---|---|
| **The trick** | Do something visible where everybody has stopped looking |
| **What was trusted** | "We have an alarm for that" |
| **First sign** | Alarms that are closed within seconds, always with the same comment |
| **Stop it** | Remove or repair each alarm that never made anybody do something |
| **Notice it** | Honey tokens: a false key or file that no honest person ever touches. One ring is enough |
| **Limit the damage** | For each alarm an owner, a time to answer, and a short playbook |
| **Cheapest first step** | Take the loudest alarm of last week. Repair it, or switch it off with a written reason |
| **People mix it up with** | Missing logs. More logs don't help here. Better questions do |
| **Case** | [Case 10 · The alarm that rang four thousand times](#lock-c10) |

### The log that knew too much

A request fails, and the log saves everything, to be helpful: name, phone number, card, token. Now the log is the best database in the house, with the weakest door.

| Card | The log that knew too much |
|---|---|
| **The trick** | Read private data or live tokens where nobody guards them |
| **What was trusted** | "It's only technical data" |
| **First sign** | You search your own logs for your own phone number, and find it |
| **Stop it** | Log an allow list of fields. Hide secrets in one central place, before the line is written |
| **Notice it** | A test that sends a false card number through the system, and then looks for it in the logs |
| **Limit the damage** | Keep logs only as long as you need them. Few people may read them, and reading is logged too |
| **Cheapest first step** | Search one day of logs for the word "password" and for mail addresses |
| **People mix it up with** | "Then let's log nothing." You need logs to notice a visitor. Log who, what, when and the result, but not the content |
| **Case** | [Case 10](#lock-c10) |

### The laptop on the train

A bag stays on the train. In it are a laptop, a signed-in browser and, on a yellow note, a password.

| Card | The laptop on the train |
|---|---|
| **The trick** | Open the device, or take out the disk and read it elsewhere |
| **What was trusted** | "It has a password." That alone doesn't protect the disk |
| **First sign** | A phone call from an unhappy colleague. Make sure that they dare to call |
| **Stop it** | Full disk encryption, and a screen that locks after a few minutes |
| **Notice it** | A number that people know by heart, and a thank-you for a quick call |
| **Limit the damage** | End all sessions, block the device, and wipe it when it's next online. Keep little data on it |
| **Cheapest first step** | Check that encryption is switched on for every device, and that you hold the recovery keys |
| **People mix it up with** | A broken laptop. There, the backup matters. Here, the open sessions matter first |
| **Case** | Closest: [Case 1](#lock-c01), about sessions |

A wipe is an order that waits. A device that stays offline never gets it. So encryption does the real work.

### The backup that was deleted first

You have a backup every night. The visitor has an administrator account, and looks for the backups before anything else.

| Card | The backup that was deleted first |
|---|---|
| **The trick** | Delete or lock the copies, and only then the real files |
| **What was trusted** | "We have backups", and "a backup means that we can restore" |
| **First sign** | Backup jobs are switched off, or the storage time becomes shorter, some days before |
| **Stop it** | Another account, another place, and another way to sign in for the backups |
| **Notice it** | An alarm on each deleted copy and each changed storage time. It goes to a person outside IT, too |
| **Limit the damage** | One copy that's offline, or that nobody can change for some weeks |
| **Cheapest first step** | Restore one important system this month, on an empty machine, with a clock |
| **People mix it up with** | A second live copy. It follows each change at once, also a bad one |
| **Case** | [Case 11 · The morning every file had the same ending](#lock-c11) |

Case 11 is about ransomware. The same guard also helps against a tired colleague and a wrong script, and those come more often.

## Pairs that people mix up

These words sound alike in a meeting. For each group, one question makes the difference. Two of the tricks here, the open redirect and the cross-site request, don't have a card of their own.

### Look-alike, forgotten or redirected

Ask, "Whose address is it?"

| Trick | Whose address | The guard |
|---|---|---|
| **Look-alike address** | It belongs to the visitor, and looks like yours | Tools that compare each letter, and a warning to customers |
| **Forgotten subdomain** | It's yours, but the place behind it isn't | Tidy DNS names |
| **Open redirect** | It's truly your page, and it sends people on to any place that the link names | An allow list of targets, or no free target at all |

An open redirect looks harmless in a report. But the link in the mail begins with your real name, and that's its whole value. Search for parameters such as "next page after sign-in".

### Cross-site script or cross-site request

Ask, "Whose code is running?"

- **Cross-site script (XSS):** foreign code runs *inside* your page. It's the page version of [text that becomes an order](#h-text-that-becomes-an-order). Output encoding and a content security policy help.
- **Cross-site request (CSRF):** a foreign page makes the browser send a request to your site. The browser adds the cookie, so your site thinks that the user wanted it.

Against CSRF, first use the protection of your framework. If it has none, use an anti-forgery token for each request that changes something. The cookie setting `SameSite` helps too, but OWASP calls it an extra layer and not the main guard. The code is in [CSRF and SameSite](#sec-owasp-web-api/h-6-csrf-and-samesite-requests-the-user-never-meant).

### Authentication or authorisation

Ask, "Is the question *who*, or *may they*?"

- **Authentication:** who are you? The [sign-in page in the middle](#h-the-sign-in-page-in-the-middle) and the [reused password](#h-the-reused-password) attack this one.
- **Authorisation:** may you do this, with this object? [The neighbour's record](#h-the-neighbour-s-record) goes round this one.

A better sign-in never repairs a missing check for rights.

### Encoded, encrypted, hashed or signed

Ask, "What do we want to be true afterwards?"

| Word | What it gives you | What it doesn't give you |
|---|---|---|
| **Encoded** | Another way to write the same thing | Any protection at all |
| **Encrypted** | Nobody without the key can read it | Proof that nobody changed it, unless the method also checks that |
| **Hashed** | A fingerprint. You can't calculate the way back | Safety for short or simple inputs, because they can be guessed |
| **Signed** | Proof of who made it, and that nobody changed it | Secrecy, or protection against a copy |

A pass needs a signature. A copied pass needs a list of used ones. [Case 6](#lock-c06) sorts all four slowly.

### Deleted or revoked

Ask, "Does the old key still open the door?"

- **Deleted:** you can't see the key any more. Others may have a copy.
- **Revoked:** the lock refuses the key, no matter who holds it.

For keys, tokens, links, passkeys of lost devices and app permissions, only "revoked" counts. Test it: use the old one yourself, and look at the refusal.

### Password change or end of sessions

Ask, "Does the visitor need the password again?"

If somebody holds a session or an app token, a new password may change nothing for them. So do both: change the password *and* end all sessions. Then look at new devices, mail forwarding rules and app permissions. Even then, an access token that's already out can work until its end. For Entra ID that's normally 60 to 90 minutes, unless the application can hear about the end of a session at once.

### Backup, copy or archive

Ask, "Can yesterday's mistake reach it?"

- **A live copy** is for a broken machine. It repeats each mistake at once.
- **An archive** is for the law or for history. It may take days to open.
- **A backup** is for going back in time. It's only real after a restore that worked.

## Use the cards with your team

This exercise takes 40 minutes and needs three to eight people. A table and one drawing of your system are enough.

1. **Pick (5 minutes).** Everybody takes the glance table and marks the three tricks that would hurt you most.
2. **Count (5 minutes).** Put the marks together. Take the two tricks with the most marks, and one that only a single person marked.
3. **Ask (20 minutes).** For each one, read "What was trusted" aloud. Do you trust that too? Who checks it? Write a name, a test or a question mark.
4. **Choose (10 minutes).** Take one cheapest first step. Give it an owner and a date in the next two weeks.

Don't choose five steps. One that's finished is worth more than five that are planned.

> [!TIP]
> Look at the third guard first. Teams argue for a long time about how to stop a trick. "How bad can it get by Monday?" is often answered in a minute, and repaired in a day.

## Check your understanding

1. A colleague typed her password into a false page an hour ago. She has already changed the password. What else do you do, and why?

<details><summary>Answer</summary>

End all her sessions, because the visitor may hold one and doesn't need the password. Then look for new devices for the second step, new mail rules and new app permissions. And thank her for the quick call.

</details>

2. The scanner finds a cloud key in a repository that only your company can read. Somebody says, "It's private, so let's just delete the line." What do you do first?

<details><summary>Answer</summary>

Revoke the key, and put a new one or a managed identity in its place. The line stays in the history, on each laptop and in each copy. Then look in the logs to see if anybody else has used it.

</details>

3. An API checks a valid token for each request. A tester reads other people's orders with her own token. Which guard is missing?

<details><summary>Answer</summary>

Authorisation for the object. The server knows who she is, but it doesn't ask if this order belongs to her. Put the check in one central place, and add a test with two users.

</details>

4. Why does a list of forbidden characters not protect a search box well?

<details><summary>Answer</summary>

There's always one more way to write something, and some honest names need these characters. Parameters keep order and data apart. Then the database reads the text as text, whatever stands in it.

</details>

5. Your assistant reads customer mails and can also send refunds. What would you change first, and why?

<details><summary>Answer</summary>

Take away the right to send refunds alone. It may prepare one, and a person confirms it. You can't be sure that the model ignores orders inside a mail, so limit what an order could reach.

</details>

6. A new version of a package came out this morning. When do you wait, and when do you hurry?

<details><summary>Answer</summary>

For a normal new version, wait some days, so that others can notice a bad one. If it repairs a known hole that's already being used, hurry. Check the source, test it and release it quickly.

</details>

7. Your site suddenly gets ten times more requests. How can you tell a flood from a happy day?

<details><summary>Answer</summary>

Look at what the visitors do. Real people look at several pages, and some of them buy. A flood often repeats one request from many places. Your ceiling for growth protects the bill in both cases, while you find out.

</details>

8. The team says, "Our data is copied to a second region every second, so we don't need a backup." What do you answer?

<details><summary>Answer</summary>

The second copy protects you from a broken region. A deletion, or a locked file, is copied within a second too. You also need older copies that the normal admin account can't delete, and a restore that you've tried.

</details>

## Key takeaways

- Most tricks use something that works as designed. The trust behind it was the hole.
- Look for three guards on each card. One of them is usually missing.
- Bind a sign-in to the real site, and a right to a person, a purpose and an end date.
- Keep data and orders apart: in queries, in pages and in what an AI may do.
- Revoke first, and tidy up later.
- A cheap step this week is better than a perfect plan for next year.

## What next?

- Use what you've learned in [the 24 practice situations](#lock-scenarios).
- See how the tricks are found in real life: start with [Case 1](#lock-c01) or go to [the map of all cases](#lock-story).
- Learn to find tricks that stand on no card: [Case 12](#lock-c12) and [practical threat modelling](#sec-threat-modeling).

Two questions for your team:

1. For which card do we have a stop, but nothing that notices?
2. Which "What was trusted" line did you read and think, "Oh. We say that too"?

## Sources

The guards are common practice in the words of this course. These pages stand behind the facts and the most important advice.

- NIST SP 800-63B-4, passwords and authenticators: https://pages.nist.gov/800-63-4/sp800-63b.html
- CISA, phishing-resistant sign-in and number matching: https://cisa.gov/news-events/alerts/2022/10/31/cisa-releases-guidance-phishing-resistant-and-numbers-matching
- OWASP, credential stuffing prevention: https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html
- FBI IC3, business email compromise: https://www.ic3.gov/PSA/2024/PSA240911
- GitHub, leaked secrets in 2024: https://github.blog/security/application-security/next-evolution-github-advanced-security/
- Microsoft, how users consent to applications: https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-user-consent
- Microsoft, revoke user access in an emergency: https://learn.microsoft.com/en-us/entra/identity/users/users-revoke-access
- OWASP API Security, broken object level authorization: https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/
- OWASP, SQL injection prevention: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- OWASP, prompt injection: https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- OWASP, file upload: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- OWASP, cross-site request forgery: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP, unvalidated redirects: https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html
- CISA, the npm worm of September 2025: https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem
- CISA, the changed GitHub Action of March 2025: https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066
- The Hacker News, with the number of repositories that used this action: https://thehackernews.com/2025/03/github-action-compromise-puts-cicd.html
- Microsoft, how long access tokens live: https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens
- GitHub, secure use of actions: https://docs.github.com/en/actions/reference/security/secure-use
- Microsoft, sharing links for storage: https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview
- Wiz, 38 terabytes opened by one link: https://www.wiz.io/blog/38-terabytes-of-private-data-accidentally-exposed-by-microsoft-ai-researchers
- Microsoft, forgotten DNS names and subdomain takeover: https://learn.microsoft.com/en-us/azure/security/fundamentals/subdomain-takeover
- Verizon, data breach report 2026: https://www.verizon.com/about/news/breach-industry-wide-dbir-finds
- Microsoft, budgets for cloud costs: https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets
- OWASP, denial of service: https://cheatsheetseries.owasp.org/cheatsheets/Denial_of_Service_Cheat_Sheet.html
- OWASP, logging, with a list of data to leave out: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- CISA, ransomware guide: https://www.cisa.gov/stopransomware/ransomware-guide
