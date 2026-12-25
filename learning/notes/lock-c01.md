---
title: Yatra Mitra · Case 1 · The login from two cities
track: The Security Case Files
date: 2026-12-23
summary: A careful colleague has a strong password and confirms each sign-in on her phone. Still, somebody changes 22 refunds in her name while she sits on the bus. How can one person be in two cities?
guess: B
decide: C
---

A travel agency does what everybody recommends: long passwords, and a second step on the phone. Then money leaves in the name of a colleague who did nothing wrong. This first case shows what a second step proves, what it doesn't prove, and why a cardboard pilot is a security problem.

## Learning objectives

After reading this page, you'll be able to:

- Explain what each kind of second step proves, and which kinds a copied sign-in page can pass on.
- Show in code why a passkey is bound to its website.
- End a stolen session properly, in the sign-in service and in each application.
- Choose session times, device rules and extra checks by risk, and not by habit.
- Protect the back door of every sign-in: the help desk and account recovery.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

A colleague at Yatra Mitra follows a link and signs in on a page that looks like the company's own. It's a copy. It hands everything she types to the real page, at the same moment. The real page asks for the second step, and she confirms it on her phone. So the real service opens a session, and the copy keeps it.

The visitor then changes the bank accounts of 22 refunds. A new password doesn't help, because the session is already open.

**The second step proved who signed in. It didn't prove at which door.**

The repair: end all sessions, use passkeys that only work on the real website, and ask again before money moves.

This card sums up the case.

| Card | The door in the middle |
|---|---|
| The trick | A copied sign-in page passes everything on to the real one, live, and keeps the open session |
| What was trusted | "The second step was confirmed, so it's our colleague, on our page" |
| Who should have checked | The sign-in method itself: it must know which website is asking |
| First sign in the logs | One account, active in two places at once, and one of them is a rented server |
| Guard that stops it | Passkeys or certificates (phishing-resistant sign-in), required and not only offered |
| Guard that notices it | An alert for a new device on a server network that opens an application with money |
| Guard that limits the damage | Short sessions, a managed device, and a fresh check before a sensitive change |
| Cheapest first step | Passkeys for the ten people who can move money or change accounts |
| What the guards can't do | Help when the device itself is taken over, or when the help desk gives away a new key |

> **Related tracks:** [MFA and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods) · [Why tokens are hard to take back](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Sender-constrained tokens](#sec-tokens/h-sender-constrained-tokens-dpop-and-mtls) · [Sign-in flows with PKCE](#sec-oauth-flows)

## Words you need

These words come back in every chapter.

| Word | Simple meaning |
|---|---|
| MFA | Multi-factor authentication: at least two kinds of proof, from something you know, have or are |
| Phishing | A message or page that pretends to be somebody you trust, so that you hand something over |
| Relay | A copy that stands between you and the real page, and passes everything on. Also called "adversary in the middle" |
| Session | The time after a sign-in in which the application remembers you |
| Session cookie, token | The small ticket that your browser shows on each click, in place of a password |
| Identity service | The one place that checks people and then sends them on to the applications |
| Passkey | A pair of keys for one website. The secret half stays in your device or in your password manager |
| Origin | The exact address of a website, as the browser sees it: `https://` + host name (+ port) |
| Phishing-resistant | A sign-in method that simply doesn't work on a copied page |
| Conditional access | Rules that look at person, device, place and application before they open the door |
| Step-up | One more check, right before something sensitive |

## 1 · The call

**Wednesday, 14 January 2026, 09:55. Lucknow, in a narrow street with a lot of fog.**

Above a locksmith's shop, one flight of stairs up, there's a room with a long table and a wall full of keys. On the door stands *Tala Chabi*, "lock and key". The locksmith downstairs opens doors. Upstairs, his daughter's small security practice finds out why they were open.

This morning, a cardboard pilot comes up the stairs.

He's life-size. He has a white cap, a perfect smile, and a pocket on his chest for brochures. Behind him comes a woman, quite out of breath.

"Mary," she says. "Head of operations at Yatra Mitra. We sell journeys. I was at the travel fair when they called me, and I didn't dare to leave him there."

Sunita shuts the door behind the two of them. The old lock falls into place with a click. She's the founder, and she never begins with a computer. She begins with a question.

"What did you trust?"

"Everything!" says Mary. "That's my problem. We did it *right*."

These are the people at the long table, in every case.

| Name | What they do | What to know about them |
|---|---|---|
| Sunita | Founder | Asks "What did we trust?" and waits. Opens stuck drawers with a hairpin |
| Sanjay | Identity and access | Carries 40 keys, and every one has a label |
| Shweta | Tests applications, always with written permission | Very polite: "May I change this number, please?" |
| Suresh | Detection and incident lead | Writes the time on everything. His watch is four minutes fast |
| Ritu | Cloud and platforms | Loves to switch things off. She keeps a list |
| Rohan | Junior analyst | Writes his wrong guesses in a red notebook, and learns most |

And then there's the wall. It's called **the key board**. After each case, the team hangs up one old key from the shop, with a paper label. On the label stands one sentence: the thing that everybody trusted and nobody checked. Sunita's father started it with house doors. The labels ask the same question again and again. *What did we trust, and who checked it?*

"Now tell us," says Sunita.

Mary tells them. There has been fog for nine days. Hundreds of flights were cancelled, so her refund team is working late. Yesterday and today, somebody changed the bank accounts of 22 refunds.

"And the changes were made by one of my best colleagues," she says. "In her name, I mean. This morning, she was on the *bus*. She saw it herself and called four minutes later."

"Then she's the reason why we have a chance today," says Sunita. "Please thank her, before you do anything else."

"A genius," whispers Rohan, and opens his red notebook. "He sits in a dark room, in a hoodie, and he has broken the password."

"It has 19 characters," says Mary. "And then you type a two-digit number into the phone app. We had a *training*."

Four glasses of tea are steaming on the table. Gopal, who sells tea downstairs, puts the last one down. He carries four glasses in two hands, so everybody always holds the door open for him. "The pilot doesn't take sugar?" he asks, and is gone.

Sanjay draws the system on a brochure. Staff sign in once, at the company's identity service. From there, they reach mail, files and **Safar**, the booking and refund application. Safar collects all refunds and sends them to the bank in one file a day.

Here are the numbers.

| What | Value |
|---|---|
| Staff | 340 |
| People who can change a refund account | 26, the refund team |
| Refunds in a normal week | 1,900. In this week of fog: 3,100 |
| File to the bank | Each day at 18:00 |
| Refunds with a strange account | **22**, together 1,034,000 rupees |
| Already sent on Tuesday evening | 9, together 423,000 rupees |
| Still waiting for tonight's file | 13, together 611,000 rupees |
| How long Safar remembers you | 14 days |

"So she was on the bus, and she was also in Safar," says Suresh. He looks at his watch. "Ten-oh-six, minus four. Ten-oh-two."

**Your guess.** The password was strong, and the second step was confirmed on the right phone. How did the visitor get in?

- **A.** The help desk gave a new second step to a stranger on the phone, because it asked only for a staff number and a birthday.
- **B.** The sign-in page she used was a copy that passed everything on to the real one, and nothing checked at which page she was.
- **C.** Her password came from an old leak, and the visitor asked for the second step again and again, until she confirmed one by mistake.

## 2 · How it should work

First, the healthy system. A sign-in has three parts: you prove who you are, you get a ticket, and then you only show the ticket.

```mermaid
flowchart TD
  person["Colleague<br/>with laptop and phone"]
  idp["Identity service<br/>checks the person"]
  rules["Access rules<br/>who, device, place, app"]
  ticket["Session<br/>ticket in the browser"]
  safar["Safar<br/>refunds"]
  bank["Bank<br/>one file at 18.00"]
  person -- "password, then number" --> idp
  idp --> rules
  rules --> ticket
  ticket --> safar
  safar --> bank
```

- **The identity service** is the guard at the main door. It's the only place that sees the password.
- **The access rules** decide who may enter which application now. At Yatra Mitra, there was one rule: "ask for the second step".
- **The session** is the ticket. While it's valid, nobody asks for a password again. That's comfortable for you, and for anybody who holds your ticket.
- **Safar** makes its own ticket after the first visit. So there are *two* sessions, and that will matter.

The kinds of second step are very different when somebody copies the sign-in page.

| Second step | What it proves | Can a copied page pass it on? |
|---|---|---|
| Code by text message | You can read messages for this phone number | Yes. The number can also be moved to another SIM card |
| Code from an app | You have the app with the shared secret | Yes, within its short lifetime |
| Number that you type into the app | You're looking at a sign-in page right now | Yes, if the copy shows you the real number |
| Passkey or hardware key | You have the key, **and you're on the right website** | No |
| Certificate on a managed device | This device belongs to the company | No |

CISA, the cyber security agency of the USA, recommends phishing-resistant methods. Number matching is its best step on the way for people who can't do that yet.

This picture puts the kinds on a map. The positions are the team's own judgement.

```mermaid
quadrantChart
  title Which second step stands up to a copied page
  x-axis "Easy to start with" --> "More work to start with"
  y-axis "Can be passed on" --> "Can't be passed on"
  quadrant-1 "For people with much power"
  quadrant-2 "For everybody"
  quadrant-3 "Better than nothing"
  quadrant-4 "Avoid"
  "Text message": [0.12, 0.10]
  "Code in an app": [0.28, 0.20]
  "Number match": [0.40, 0.34]
  "Synced passkey": [0.42, 0.76]
  "Hardware key": [0.70, 0.92]
  "Certificate": [0.86, 0.80]
```

### One request, step by step

This is a sign-in with a passkey. Look at the third arrow: the *browser* adds the address, and not the person.

```mermaid
sequenceDiagram
  participant P as Colleague
  participant B as Browser
  participant K as Passkey in the device
  participant I as Identity service
  P->>B: Opens the sign-in page
  I-->>B: Random challenge
  B->>K: Challenge, and the address of this page
  K->>P: Finger, face or PIN, please
  P-->>K: Here I am
  K-->>B: Signature over challenge and address
  B->>I: Signature
  I->>I: Right key? Right challenge? Right address?
  I-->>B: Session
```

1. The **challenge** is a random value that's used once. An old answer is worth nothing.
2. The browser looks for a passkey for *this* website. On another website, it finds none.
3. Your finger, face or PIN stays inside the device.
4. The service checks the signature with the public half of the key, and it checks the address.

### Who trusts whom

This is how it was on Tuesday morning.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Identity service | That the password belongs to the colleague | Yes | The service itself |
| Colleague | That the page is the company's page | **No** | She was told to "look carefully" |
| Phone app | That the number on her screen comes from the real page | **No** | Nobody |
| Safar | Whoever brings a valid ticket | Only the date on the ticket | Safar |
| Help desk | Callers who know a staff number and a birthday | Hardly | A friendly person in a hurry |

A person can be careful at ten, and tired at 10:38. So "look carefully" isn't a guard. It's a wish.

### Its family

These close relatives all want the same thing: an open session.

| Relative | How it works, in one line | What helps most |
|---|---|---|
| Leaked passwords | Passwords from other leaks are tried at your door | A check against lists of leaked passwords, and MFA |
| Tired confirmation | Many requests, until somebody taps "yes" | Number match; better a passkey |
| Relay | A copied page passes all on, live | Phishing-resistant sign-in |
| Stolen session | A bad program copies the ticket | Managed devices, token binding, short sessions |
| Device code | You type somebody else's code into the *real* page | Block this flow where nobody needs it |
| Help desk call | "I've lost my phone, please help me" | A strong check before each reset |

## 3 · The day it went wrong

It was a Tuesday, and there was fog.

### Why it looked right

Two years ago, Yatra Mitra only had passwords. Then came the second step, and it was a real success. Guessed and leaked passwords stopped working overnight. Later came the number match, so nobody could confirm by mistake.

Safar remembered people for 14 days, for a good reason too: signing in five times a day means a longer queue of travellers. Each decision was sensible for the tricks of that time.

### What happened

The team knows this at ten o'clock.

| Time | Event |
|---|---|
| Monday 12 January, 16:05 | The colleague has a new phone. The help desk sets up her second step again, after a call of five minutes |
| Tuesday 13 January, 10:36 | A mail about a shared list of fog refunds reaches all 26 people of the refund team |
| 10:38 | She opens the link, signs in, and confirms on her phone. The list is empty. She goes on with her work |
| 12:10 to 12:52 | In her name, the bank accounts of **9** refunds change |
| 18:00 | The daily file goes to the bank, with those 9 |
| Wednesday 14 January, 08:15 to 08:40 | **13** more refunds change. She's on the bus |
| 09:20 | She starts work and sees 13 changes that she didn't make |
| 09:24 | She calls the help desk |
| 09:31 | The help desk gives her a new password |
| 09:47 | In her name, somebody opens the next refund |

Read the last two lines again.

### The war room

The table fills up with laptops. The captain watches over all of them.

```plaintext
#case-1-yatra-mitra                              Wednesday

suresh      10:07  watch says 10:11, minus four. log starts now
mary        10:08  password changed at 09:31. so he's out. good?
suresh      10:09  at 09:47 "she" opened another refund
mary        10:09  that was her!
suresh      10:10  she was on the phone with the help desk. without a keyboard
rohan       10:11  so he cracked the NEW password in 16 minutes. a genius!!
sanjay      10:12  or he never needed it
sunita      10:14  what does the captain's uniform prove?
rohan       10:14  that he's a pilot?
sunita      10:15  he's cardboard, Rohan
sanjay      10:16  mary, who else can end a session in Safar?
mary        10:17  end a... we can change passwords. is that not the same?
sanjay      10:18  no
suresh      10:19  13 refunds wait for the 18:00 file
```

### You decide

It's 10:20. The next file goes to the bank at 18:00. You can do one thing first.

- **A.** Give the colleague one more new password and a new second step, because the visitor must know the old ones by now.
- **B.** Block the strange network address at the identity service, and watch quietly what the visitor tries to do next.
- **C.** End all her sessions, in the identity service and in Safar, and hold back tonight's file until somebody has checked it.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It's not enough. The password was already changed at 09:31, and 16 minutes later the visitor was still working. An open session doesn't ask for a password. You'd lose half an hour, and everybody would feel safe.

**B.** An address is easy to change. After a minute, the visitor comes back from another one, and now they know that you've seen them. Blocking is a fine extra step later, but the open ticket stays valid.

**C.** This is the best choice. It takes away what the visitor really holds: the open sessions. And it protects the money even if you've overlooked something. The price is small: some travellers wait one more day.

</details>

## 4 · Following the tracks

At 10:31, all sessions of the account are ended, and tonight's file is on hold. Ritu was allowed to press the button in Safar. She's very happy. Now there's time to think.

### Step 1 · One person, two cities

Sanjay asks the sign-in log for everything about this account since Tuesday morning. The query is written in KQL, the language of the log system.

```kql
SigninLogs
| where TimeGenerated >= datetime(2026-01-12T18:30:00Z)   // midnight in India
| where UserPrincipalName == "refund14@yatramitra.example"
| extend City = tostring(LocationDetails.city),
         Managed = tostring(DeviceDetail.isManaged)
| project TimeGenerated, ResultType, City, IPAddress, AutonomousSystemNumber,
          AuthenticationRequirement, AppDisplayName, Managed
| order by TimeGenerated asc
```

These lines come back, in Indian time and with names for the networks.

```plaintext
Tue 09:05:12  ok  Lucknow  office network    second step: number ok   mail    managed
Tue 10:41:07  ok  Mumbai   server provider   second step: number ok   files   unknown device
Tue 10:42:30  ok  Mumbai   server provider   session, no new check    Safar   unknown device
Tue 11:15:44  ok  Lucknow  office network    session, no new check    mail    managed
```

- At 10:41, she's in Lucknow and in Mumbai. Both are "ok".
- Silent renewals stand in another table, `AADNonInteractiveUserSignInLogs`.
- The Mumbai address isn't a home or a hotel. It belongs to a company that rents out servers.
- The second step of the Mumbai sign-in was *right*. The phone app says that the number was typed at 10:41:05, on a phone in Lucknow.

"So she let him in herself," says Rohan.

"Somebody asked her to open a door," says Sanjay. "Let's find out which door she *saw*."

### Step 2 · What her laptop saw

The office network keeps a list of the names that each computer looks up. For Tuesday at 10:38, there are two interesting lines.

```plaintext
Tue 09:05:03  LAP-114   login.yatramitra.example      known since 2021
Tue 10:38:52  LAP-114   login-yatramitra.example      first seen today, registered 10 January 2026
```

Mary reads them aloud. She reads them again. Then she puts her finger on the screen.

"There's a *dot*," she says. "And there's a *line*."

- `login.yatramitra.example` ends in `.yatramitra.example`, so it belongs to the company.
- `login-yatramitra.example` is a completely different website. Anybody can register it. This one was three days old.

The colleague describes the page on the phone. It had the logo and the picture of the mountains. "And it was the right number," she says. "The app accepted it. I thought that if it's the wrong page, the number can't be right!"

It's a very good thought. It's just not true.

### Step 3 · What survived the new password

Next question: why was "she" still working at 09:47? Suresh compares two lists. The first one is from Safar. The second one is from the identity service.

```plaintext
SAFAR, open sessions of refund14
  S-7702   created Mon 09:02   last seen Wed 09:23   Lucknow
  S-7781   created Tue 10:42   last seen Wed 09:47   Mumbai      valid until 27 January

IDENTITY SERVICE, sign-in methods of refund14
  password        changed Wed 09:31 by help desk
  phone app       added   Mon 16:05   "new phone"
  phone app       added   Tue 10:49   "phone 2"
```

- The help desk changed the password. Session **S-7781** never noticed. Safar only looks at the date on its own ticket, and that date was 14 days away.
- On Tuesday at 10:49, a *second* phone app was added to her account. She has one phone. So the visitor had prepared a way back in.

"If we'd only changed the password, he would've come back with his own second step," says Mary slowly.

"*They*," says Sunita. "We don't know who. We only know the visitor."

What did the visitor do with S-7781? One query on Safar's change log tells it.

```sql
SELECT CAST(changed_at AS date) AS day,
       count(*)                 AS refunds,
       sum(amount)              AS rupees
FROM   payout_changes
WHERE  session_id = 'S-7781'
GROUP  BY CAST(changed_at AS date)
ORDER  BY day;
```

| day | refunds | rupees |
|---|---|---|
| 2026-01-13 | 9 | 423,000 |
| 2026-01-14 | 13 | 611,000 |

All 22 changes belong to one session. And that session belongs to nobody at Yatra Mitra.

### Step 4 · Is she the only one?

The mail went to 26 people. The name log shows that 4 of them opened the link, and only one signed in. The other three had no time. That's luck, and not security.

Then Sanjay asks about all 340 accounts. How many sign-ins came from a server network, on an unknown device, into an application with money? In 30 days, there were 3. One is our case. Two are from a colleague with a private VPN (a tunnel through somebody else's network).

"And how many accounts were in two cities within an hour?" asks Rohan.

"In 30 days? 412," says Sanjay. "Phones change their network on every train. If you ring a bell for that, nobody listens after Thursday."

### Red herring: "A stranger called the help desk on Monday"

On Monday at 16:05, less than a day before, the help desk set up a new second step for exactly this account. The caller gave a staff number and a birthday. Nobody called back. For Rohan, the case is closed: the caller was the visitor.

It happens in real companies. So Sanjay checks two facts.

- The phone from Monday is in the colleague's hand. She reads its device name aloud, and it's the same.
- Until Tuesday at 10:41, every sign-in came from her laptop or her phone.

**Ruled out.** The caller on Monday was really her. But the team writes it down in bold letters: nobody at the help desk could have known.

### The root cause

**The second step proved WHO signed in, but not WHERE. Nothing in the sign-in was bound to the real page.**

This is what happened between 10:38 and 10:42.

```mermaid
sequenceDiagram
  participant C as Colleague
  participant M as Copied page
  participant R as Real identity service
  participant S as Safar
  C->>M: Password
  M->>R: The same password, one moment later
  R-->>M: Please confirm number 47
  M-->>C: Please confirm number 47
  C->>R: 47, typed into the real phone app
  R-->>M: Welcome, here is your session
  M-->>C: An empty list
  M->>S: Opens Safar with the session
```

- She answered a real question from the real service. Only the *messenger* in the middle was false. So for the service, everything was perfect.
- The ticket went to the one who had asked: the copy. Safar's ticket lived for 14 days, and no other check stood in front of the money.

Sunita walks over to the cardboard pilot. She takes a brochure out of his pocket.

"Yesterday at the fair, somebody trusted him, too," says Mary. "An old gentleman. He put his *passport* in that pocket, and then he waited for his boarding card. For ten minutes. When I found him, he said: but he's wearing a uniform!"

"We ask our people to prove who they are, at every door," says Sanjay. "And we've never asked the door."

## 5 · The repair

"First we stop the loss," says Sunita. "Then we change the door. And not on the same day."

### Phase A · Stop the harm

These steps are done by Wednesday evening.

| Action | Side effect |
|---|---|
| End all sessions of the account, in the identity service **and** in Safar | She must sign in again. Tickets that are already out may still work for a short time, so watch the log |
| Remove the second phone app, "phone 2", from her account | None. Her own phone is set up again, in the office, face to face |
| Check what else the visitor did: files, mail rules, app permissions | Two hours. Nothing more is found |
| Hold back the 18:00 file and check every changed account | About 500 travellers get their money one day later, with an honest message |
| Call the bank about the 9 payments, on the number from the contract | The bank gets back 5 of them, together 235,000 rupees |
| Block the copied website in mail and in the office network, and report it | It helps against this copy, and not against the next one |
| Tell the refund team, and thank the colleague in front of all | Two more people report strange mails |

Four payments, together 188,000 rupees, are gone. Yatra Mitra pays the four travellers itself. Must an authority be told? Ask your legal team, because the rules differ by country.

### Phase B · Close the door for good

This takes four weeks for the refund team and the administrators. The others follow until the end of March.

**1. Passkeys, for the people with money first.**

The 26 people of the refund team and the 6 administrators get two hardware keys each. One is for the bag, and one is for the drawer. Everybody else gets a passkey on the laptop or phone. The important word is *require*. If the old way still works, the visitor takes the old way.

How does a passkey know the right door? This small model shows it. A real passkey uses a public and a private key. Here, a shared secret stands in for them.

```python
import hashlib, hmac, json, secrets

SITE = "yatramitra.example"
REAL = "https://login.yatramitra.example"
COPY = "https://login-yatramitra.example"

class Device:
    """Holds one key for each website, and never shows it."""
    def __init__(self):
        self.keys = {}

    def register(self, site):
        self.keys[site] = secrets.token_bytes(32)
        return self.keys[site]              # real life: only the public half leaves

    def answer(self, challenge, origin, careless=False):
        host = origin.split("//")[1]
        for site, key in self.keys.items():
            if careless or host == site or host.endswith("." + site):
                data = json.dumps({"challenge": challenge, "origin": origin})
                return data, hmac.new(key, data.encode(), hashlib.sha256).hexdigest()
        return None                         # no key for this website: nothing to send

def service_accepts(key, challenge, answer):
    if answer is None:
        return False
    data, signature = answer
    good = hmac.new(key, data.encode(), hashlib.sha256).hexdigest()
    seen = json.loads(data)
    return (hmac.compare_digest(good, signature)
            and seen["challenge"] == challenge
            and seen["origin"] == REAL)

device = Device()
key = device.register(SITE)
c = secrets.token_hex(16)

assert service_accepts(key, c, device.answer(c, REAL))                    # normal day
assert not service_accepts(key, c, device.answer(c, COPY))                # no key offered
assert not service_accepts(key, c, device.answer(c, COPY, careless=True)) # wrong address signed
assert not service_accepts(key, secrets.token_hex(16), device.answer(c, REAL))  # old answer
print("The real page works, the copy gets nothing")
```

- The first wall is the second test: on the copied page, the device finds no key at all.
- The second wall is the third test. Even if a device answered, the wrong address would be inside the signed text.
- In a real project, use a maintained WebAuthn library.

**2. Rules about the device, and not only about the person.**

Safar now opens only on managed devices, and only with a phishing-resistant sign-in. In Entra, that's a conditional access rule with the built-in strength "phishing-resistant MFA". The strange device from Mumbai would've been stopped here.

A second rule guards "add a sign-in method": only from a managed device.

Two emergency accounts stay outside the rules. They have hardware keys too. These lie in a safe, and each use rings a bell. More in [conditional access](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine).

**3. Shorter tickets, and tickets that belong to one device.**

- Safar's session goes down from 14 days to 8 hours. That's one sign-in in the morning.
- For the change of a bank account, the last check may be about 10 minutes old at most.
- The session of the identity service lasts 12 hours. Where the platform offers it, it's bound to the device.

Safar also learns to *listen*. When the identity service ends a session, Safar ends its own too. Look for "continuous access evaluation" or "back-channel logout".

**4. One more question before money moves.**

This is the step-up in Safar, in C#. The label `c1` comes from the access rules. Its rule says: passkey, managed device, and ask *every time*. The label is in the token, in the claim `acrs`.

```csharp
builder.Services.AddAuthorization(options =>
    options.AddPolicy("RefundEditor", policy => policy.RequireRole("Refund.Editor")));

app.MapPut("/refunds/{id:int}/payout-account",
    async (int id, NewAccount account, RefundService refunds, HttpContext http) =>
    {
        var user = http.User;
        long issued = long.Parse(user.FindFirstValue("iat") ?? "0");
        bool young = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - issued < 300;
        if (!young || !user.HasClaim("acrs", "c1"))
        {
            var wish = """{"access_token":{"acrs":{"essential":true,"value":"c1"}}}"""u8;
            http.Response.Headers.WWWAuthenticate =
                $"Bearer error=\"insufficient_claims\", claims=\"{Convert.ToBase64String(wish)}\"";
            return Results.Unauthorized();
        }
        await refunds.ProposeAccountAsync(id, account, user);
        return Results.Accepted();              // proposed: a second person releases it
    })
   .RequireAuthorization("RefundEditor");
```

- Without the extra check, the answer is 401 with a *claims challenge*: "bring me a token with `c1`". The page must read it and send the person to the passkey.
- `acrs` says *that* the check was done, and not *when*. So the token must also be younger than five minutes.
- Card payments now simply go back to the card.
- The traveller gets a message: "Your refund account was changed. Was that you?"

**5. A help desk that can say "I'll call you back".**

A passkey is only as strong as the way to get a new one. So the help desk gets a rule that protects both sides.

1. Nobody gets a new sign-in method because of facts that others can know, such as a birthday.
2. The help desk calls back on the number from the staff list, or a known manager confirms.
3. The colleague gets a message about each new method on all old channels.
4. For the 32 people with money or admin rights, a new method is only set up face to face.

**6. A bell that means something.**

This rule looks for three signs together.

```kql
let ServerNetworks = _GetWatchlist('server-networks') | project Asn = tostring(SearchKey);
SigninLogs
| where ResultType == "0"
| where AppDisplayName in ("Safar", "Payments")
| where tostring(AutonomousSystemNumber) in (ServerNetworks)
| where tostring(DeviceDetail.isManaged) != "true"
| project TimeGenerated, UserPrincipalName, IPAddress, AppDisplayName
```

It would've rung 3 times in 30 days, once for our case. The alert text says what to do: end the sessions, then call the colleague.

**7. Prove it, with permission.**

Shweta tests the new door. She has a letter for that, signed by Mary, with the dates and the test accounts. "May I stand between you and your door, please?" she asks.

On the company's own test system, the old method lets her in within a minute. With the passkey, the laptop says that there's no key for this page. She thanks everybody and goes home early.

> **Wait, why this?** Rohan asks: *"Why don't we just train people better? They could've seen the line in place of the dot!"*
>
> **Reasons and costs** (Sanjay, with 40 keys on the table):
> - People read what they expect. In a full inbox, on a small screen, with 3,100 refunds, nobody compares dots.
> - Training is still useful for one thing: that people *call quickly*. One call saved 611,000 rupees.
> - *When number matching is good enough for now:* for people without power over money, until their passkeys arrive.
> - *When a hardware key is better:* for administrators. A synced passkey is only as safe as the account that keeps it.

### The design after

The door now checks the person, the page and the device. And the money has its own small door.

```mermaid
flowchart TD
  person["Colleague<br/>passkey"]
  copy["Copied page"]
  idp["Identity service<br/>checks key and address"]
  rules["Access rules<br/>managed device only"]
  safar["Safar<br/>session of 8 hours"]
  step["Fresh check<br/>before a bank change"]
  second["Second person<br/>releases it"]
  bank["Bank"]
  bell["Bell<br/>server network, unknown device"]
  person --> idp
  person -. "finds no key" .-> copy
  idp --> rules
  rules --> safar
  safar --> step
  step --> second
  second --> bank
  idp --> bell
```

The passkey stops the visitor, the bell notices them, and the last two boxes limit the damage.

### Did it work?

These are the numbers on Friday, 13 February, after four weeks.

| Measure | Before | After |
|---|---|---|
| Refund team and administrators with passkeys only | 0 of 32 | 32 of 32 |
| All staff with a passkey | 0 of 340 | 211 of 340 (62%) |
| Longest session in Safar | 14 days | 8 hours |
| Time until a strange session is noticed | 22 hours 43 minutes, by the colleague | 9 minutes, in Shweta's test |
| Time for a normal sign-in | 21 seconds | 6 seconds |

And what got worse?

- **The help desk had 61 extra calls** in the first two weeks. Most of them were about keys that lay at home.
- **Refunds to a bank account take longer**, because a second person must release them.
- **Private laptops can't open Safar any more**, and two people are still angry about it.

## 6 · Same trick, five other places

A door that nobody checks exists everywhere. In one of these five places, a second step for people is simply wrong.

### Scenario 1 · Factory: the tablet with 30 owners

In a factory for pumps, 30 people share six tablets. They sign in to report finished parts and to release machine settings. The password is on a sticker, and the second step goes to the phone of the shift leader. He confirms about 80 requests a day, with gloves, without reading.

A request that comes 80 times a day isn't a check any more. The guard that fits is a badge with a chip. Each person taps, and the tablet knows who it is. Reporting a part needs only the tap. Releasing a machine setting needs the tap and a PIN.

Watch the end of the shift. If the tablet remembers the last person, the next one works in the wrong name. So the session ends when the badge leaves, or after two quiet minutes.

### Scenario 2 · Game: the sword worth a month's rent

An online game has 4 million players. Some of them own rare objects that others buy for real money. Each week, about 900 players write: "My sword is gone, and I had the code from the app!"

It's the same relay, on pages that promise free objects. But you can't send a hardware key to 4 million people.

So the game *offers* passkeys and makes them attractive: with a passkey, trades are instant. Without one, a new device must wait 48 hours before it can give anything away.

Watch the support team. Soon, the visitors write there: "I've lost my phone." The waiting time must count for them as well.

### Scenario 3 · Open source: one tired volunteer

A small library for dates has one volunteer who looks after it, and 2 million downloads a week. A mail says that her account on the package site must be confirmed. She signs in on a copy at midnight. Now somebody else can publish a new version, and it lands in thousands of programs.

Two guards fit. A passkey or hardware key protects her account. And publishing shouldn't need a person's session at all. The build system publishes with an identity that lives for a few minutes, and the package site only accepts that way. We'll come back to this in [Case 7](#lock-c07).

Watch old access tokens. One from 2021 never asks for a passkey, and it may still be valid.

### Scenario 4 · Television: the code that belonged to somebody else

A streaming service lets you sign in on a television. You see a short code on the big screen, open the *real* page on your phone, and type it.

Now a stranger sends you *their* code, with a friendly reason. You type it into the real page. Your passkey works, because the address is right! And the stranger's screen is signed in as you.

So the passkey isn't enough here. The page must say clearly: "A device in another city will get access to your account." For a company, the better choice is to block this flow for everybody, and to allow it only for the meeting-room screens.

Watch for sign-ins by device code in the logs. Microsoft recommends blocking this flow wherever possible.

### Scenario 5 · Weather stations: the machine without a thumb

A research institute has 600 weather stations on mountains. They send data every ten minutes, and they sign in with the account of a technician. The director orders: "A second step for every account!"

On Monday, the technician's phone rings 600 times. By noon, he has switched the second step off, for himself as well.

This is the wrong guard. A machine has no thumb. The better choice is an identity for each station: its own certificate, or a key in a small chip, that can only *send* data. If a station is stolen, you close that one identity.

Watch the opposite too. A person must never use a machine's identity because it's comfortable.

## 7 · A new key on the board

**Friday, 13 February 2026, 17:50. Tala Chabi.**

The fog is gone. Mary comes up the stairs with a paper bag from the sweet shop, and this time she's alone.

"Where's the captain?" asks Rohan. He sounds a little disappointed.

"At our entrance, where he was before," she says. "But I've taken away his pocket. The brochures are on a table now. You see, I can't teach every traveller to look at his knees and notice that he's flat. They're in a hurry. They've got three suitcases and a grandmother. So he can smile as much as he likes. There's simply no place on him to put a passport."

Sanjay has been explaining sign-ins for eleven years. He's never found a sentence as good as that.

Sunita opens the drawer with the old keys. It's stuck, as always. She pulls a hairpin out of her hair, and it isn't stuck any more. She takes out a big brass hotel key and looks at Rohan.

"You write it."

Rohan thinks for a while. He crosses something out in the red notebook. It was a drawing of a hoodie. He writes on the paper label, in his best handwriting:

*We checked who she was. Nobody checked the door.*

The key goes on the board. It swings a little.

"Dinner?" asks Ritu. She's reading something on her phone. "Oh, look. Chaska has news. They bring food to 900 office canteens. Tomorrow is Valentine's Day, so there's free gulab jamun for two. And since 17:30 today, a part of their program is public. 'We've opened our code to the world!'"

She scrolls down, and then a little more. "I wonder what else they've opened."

**→ Next: [Case 2 · The key nobody took back](#lock-c02)**

## Which guard, when

In this table, "good enough for now" means: with a date in the calendar for the better one.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| Administrators, people who move money | Two hardware keys each, managed device, required by rule | Passkey on a managed laptop | Number match |
| Normal office staff | Passkey on laptop or phone | Number match | Codes by text message, training |
| Customers of an app | Passkey offered, extra check before money or a new address | App code, waiting time for new devices | A longer password |
| A session may be stolen | End sessions everywhere, remove new sign-in methods | End the session in the identity service, short lifetimes | A new password |

The three layers, in one line each:

- **Stop it:** a sign-in that's bound to the website, on a device you know.
- **Notice it:** a bell for an unusual network, an unknown device and an important application, together.
- **Limit it:** short sessions, a fresh check before money, and one button that ends everything.

## Use it in your own project

This is a list for Monday.

- [ ] Write down all people who can move money, change bank accounts or give rights to others. Do they use a phishing-resistant sign-in?
- [ ] Ask for each important application: how long does its *own* session live, and who can end it?
- [ ] Take a test account, open a session, and change its password. Is the session still alive after ten minutes?
- [ ] Call your own help desk, with permission, and say that you've lost your phone. What do they ask?

Here's a decision record, ready to copy.

```markdown
# Decision 001: Phishing-resistant sign-in for money and admin rights

## Context
- A copied sign-in page can pass on passwords, codes and number matches, live.
- 32 people can change refund accounts or give rights to others.
- The booking application keeps its own session, and a new password doesn't end it.

## Decision
- These 32 people sign in with a hardware key on a managed device. No other method works.
- All other staff get a passkey by 31 March. Until then: number match.
- Sessions: 8 hours. A fresh check before any change of a bank account.
- New sign-in methods only after a call back.

## Consequences
- Good: a copied page gets nothing. A stolen session is short, and can be ended.
- Bad: lost keys, more help desk calls, no private laptops.

## When we look again
- After any case of a lost key that stops work for more than half a day.
- In six months.
```

This check reads the exported access rules every night. It complains about weak rules and new exceptions.

```python
IMPORTANT = {"Safar", "Payments"}
EMERGENCY = {"emergency-1", "emergency-2"}

rules = [  # in real life: exported from the identity service
    {"app": "Safar", "state": "on", "strength": "phishing-resistant",
     "managed_device": True, "excluded": ["emergency-1", "emergency-2", "old-scanner"]},
    {"app": "Payments", "state": "report-only", "strength": "phishing-resistant",
     "managed_device": True, "excluded": ["emergency-1", "emergency-2"]},
]

def problems(rules):
    good = set()
    for r in rules:
        strong = r["strength"] == "phishing-resistant" and r["managed_device"]
        if r["state"] == "on" and strong:
            good.add(r["app"])
        for name in sorted(set(r["excluded"]) - EMERGENCY):
            yield f"{r['app']}: '{name}' walks past the rule"
    for app in sorted(IMPORTANT - good):
        yield f"{app}: no strong rule is switched on"

for line in problems(rules):
    print(line)
```

It prints two lines: the old scanner walks past the rule, and Payments has a rule that only watches.

These tools fit. Check the current docs, because products and names change.

| Need | Azure and Microsoft | Open source | The plain option |
|---|---|---|---|
| Sign-in with passkeys | Entra ID, authentication strengths | Keycloak, or a WebAuthn library | Two hardware keys for five people |
| Rules about device and place | Conditional access, Intune | A proxy that knows identities, such as Pomerium | Important applications only from the office network |
| Tickets bound to a device | [Token protection](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-token-protection), for some applications | DPoP in your own APIs | Short sessions |
| Notice strange sign-ins | Entra ID Protection, Sentinel | Wazuh | A daily list of new devices, read by a person |

## What the story left out: recovery calls and reporting mails

Strong sign-in leaves two ways around it: the help desk, and the person who reads mail. The examples here are for illustration.

**Account recovery is a sign-in too.** A colleague says, "My phone is broken, and I must work now." It may well be true. But a name, a birthday and a staff number prove little, because many people know them. So prove identity in a stronger way, such as a video call that compares the face with the staff photo. A manager can confirm through a channel you already hold. Then give a pass that works once and ends soon, rather than switching off the second step. A second step that's switched off often stays off. Tell the account owner about every reset, through another channel, and log who approved it. Write the path down before the busy day, so nobody has to invent it under pressure. To test it, let a colleague call with only public facts. The answer should be a kind "not this way", followed by the right way.

**Measure reporting, not clicking.** Some firms send false mails and shame the people who click. Among hundreds of people, somebody will always click. What protects you is the person who reports it in five minutes, so the rest can be warned and sessions ended. Someone who fears blame waits, or says nothing. So give one button or one address. Thank every reporter, also the one who clicked. Count how long the first report takes and how many people report. Don't use traps about pay or health, because they damage trust. Passkeys then lower the harm that a click can do.

## In plain English

You're at a big wedding, and you give your coat to a man in a black suit. He asks for your name, and he checks your invitation. He even calls your brother, and your brother confirms it: yes, that's him. He gives you a friendly nod, and you go in to eat.

But the man doesn't work there. He takes your coat to the real counter, repeats your name and your brother's words, and gets the ticket with number 47. An hour later, he collects the coat.

What would have helped? Not a second brother. What helps is a ticket machine that's screwed to the real counter. A passkey is screwed to the website.

And don't change your name afterwards. Tell the real counter that number 47 isn't valid any more.

**Where this example does not fit.** You'd notice that your coat is gone. A session can be copied, and nobody misses anything, until the money is missing.

## How to use this in an interview

These sentences go further than "we have MFA".

- "Not every second step is equal. I ask if it can be passed on by a copied page."
- "A passkey signs the address of the website. So it isn't the person who must see the false page."
- "After a stolen session, I end the sessions first. A new password alone doesn't close an open one."
- "I check for sign-in methods that the visitor may have added."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We have MFA, so phishing is solved" | "Codes and number matches can be passed on live. For money and admin rights, I require phishing-resistant methods" |
| "We changed the password, so it's over" | "I end sessions in the identity service and in each app, and I remove new methods and app permissions" |
| "We alert on every sign-in from two cities" | "That rings all day because of phones and VPNs. I combine network, device and importance" |

**Follow-up question:** *"You can only protect ten people this month. Whom do you choose?"*

A good answer: I ask who can change the most with one session. That's usually the administrators of the identity service, the help desk, and the people who release payments. The managing director comes later, although that's hard to explain.

## Check your understanding

Eight questions. The captain can't help you.

1. The number match was correct. Why did the visitor still get in?

<details><summary>Answer</summary>

The number came from the real service, and the copied page showed it to her. By typing it, she confirmed the visitor's sign-in. Number matching proves that somebody is looking at a sign-in page. It doesn't prove that it's the right page.

</details>

2. A colleague calls: "I think I've just signed in on a wrong page." What do you do first, and why?

<details><summary>Answer</summary>

Thank them, then end all sessions of the account, in the identity service and in the important applications. The open session is what the visitor holds right now. After that, change the password, check for new sign-in methods and mail rules, and look at what the session has done.

</details>

3. Why can't a person type their passkey into a copied page, even if they want to help?

<details><summary>Answer</summary>

There's nothing to type. The browser only offers a passkey to the website for which it was made. And the signed answer contains the address of the page, so the real service would refuse it.

</details>

4. You see one account in Delhi and in Bengaluru within ten minutes. What would you check first, before you wake somebody up?

<details><summary>Answer</summary>

Look at the network, the device and the opened application. A phone network and a managed laptop usually explain it. A rented server and an unknown device don't. Only the combination is worth a call at night.

</details>

5. Your application makes its own session cookie after the sign-in. What can go wrong when somebody leaves the company?

<details><summary>Answer</summary>

The account in the identity service is closed, but your application still trusts its own cookie until it ends. So keep it short, and let the application hear about ended sessions.

</details>

6. A caller says: "I'm the finance head, I'm at the airport, and I've lost my phone. I need access in ten minutes." You work at the help desk. What do you do first, and why?

<details><summary>Answer</summary>

Say yes to helping, and no to the hurry. Call back on the known number, or let a known manager confirm face to face. If that isn't possible, nobody gets access today.

</details>

7. Why were hardware keys given to the refund team, and not to all 340 people at once?

<details><summary>Answer</summary>

These 26 people and the 6 administrators can do the most harm with one session. With 32 people, the team could learn how to handle lost keys before the big roll-out.

</details>

8. Somebody proposes to end every session after five minutes. What do you answer?

<details><summary>Answer</summary>

It limits the damage only a little, because a visitor needs just a few minutes. And it hurts everybody all day. Better: normal sessions of a working day, bound to a device, and a fresh check right before sensitive actions.

</details>

## Key takeaways

- **A second step proves who you are. It doesn't always prove where you are.** Codes and numbers can be passed on by a copied page.
- **A passkey is bound to its website.** The browser checks the address, so a tired person doesn't have to.
- **Require it, don't only offer it.** An old way in next to the new one is still a way in.
- **A new password doesn't end an open session.** End sessions in the identity service and in each application, and remove new sign-in methods.
- **Put a small door in front of the money:** a fresh check and a second person.
- **Recovery is a sign-in too.** Protect the help desk with a rule that lets it say "I'll call you back".
- **Thank the person who calls quickly.** No tool was faster here.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The key nobody took back](#lock-c02)
- [One phishing mail, two outcomes](#sec-entra-authz/h-worked-example-one-phishing-email-two-outcomes)
- [The map of all cases](#lock-story)

Two questions for your team:

1. If a session of our most powerful colleague were stolen right now, who could end it, and in how many minutes?
2. What would our help desk do for a friendly caller who knows a birthday?

## Sources

- NIST SP 800-63B-4, authentication: https://pages.nist.gov/800-63-4/sp800-63b.html
- CISA, phishing-resistant MFA: https://www.cisa.gov/sites/default/files/publications/fact-sheet-implementing-phishing-resistant-mfa-508c.pdf
- CISA, number matching as a step on the way: https://cisa.gov/news-events/alerts/2022/10/31/cisa-releases-guidance-phishing-resistant-and-numbers-matching
- OWASP, Passkey Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html
- W3C, Web Authentication: https://www.w3.org/TR/webauthn-3/
- Entra, authentication strengths: https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths
- Entra, step-up with authentication context: https://learn.microsoft.com/en-us/entra/identity-platform/developer-guide-conditional-access-authentication-context
- Entra, continuous access evaluation: https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation
- Entra, blocking device code flow: https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-block-authentication-flows
