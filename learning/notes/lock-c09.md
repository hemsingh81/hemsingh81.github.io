---
title: Godown Grid · Case 9 · The colleague who left in March
track: The Security Case Files
date: 2026-12-23
summary: At night, somebody changes the stock limits of nine grain stores. The account belongs to a colleague who left five months ago. Everybody has an opinion about him, and nobody has asked the log.
guess: A
decide: C
---

An account has a name on it. So when an account does something strange, we think that we know who it was. This chapter is about the space between a name and a person. It's also about how you treat somebody who isn't there to answer.

## Learning objectives

After reading this page, you'll be able to:

- Plan what must happen to accounts when people join, move and leave.
- Give each night job its own identity, with an owner and an end date.
- Replace standing admin rights with rights on loan, and keep a safe way in for emergencies.
- Run access reviews that people really read.
- Investigate a colleague's account fairly: facts first, few listeners, and no names in the chat.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Godown Grid runs 85 grain stores. In August, an account changes the limits of nine stores at night, and trucks are sent away. The account belongs to a planner who left in March. People are sure that he did it.

He didn't. A night job still ran under his name, with old numbers. And a night supervisor knew the password. She used it to *repair* the wrong limits, because she had no right of her own.

**In 31 systems, accounts were made by hand. Nobody could say which person or which job stood behind an account.** The planner had even warned them in writing before he left.

The fix: the staff list decides who has an account. Jobs have their own identities. The night supervisor gets her own small right. And the planner gets his money, his reference, and an apology in front of everybody who had heard the rumour.

This card sums up the case.

| Card | The account without a person |
|---|---|
| The trick | Something or somebody works under a name that belongs to someone else |
| What was trusted | That the name on an account is the person behind it |
| Who should have checked | The owner of each system, together with the people who keep the staff list |
| First sign in the logs | One account with two rhythms, or an account that's active after the last working day |
| Guard that stops it | Accounts that begin and end with the staff list; jobs with their own identity |
| Guard that notices it | A daily comparison: accounts without a living owner |
| Guard that limits the damage | Rights on loan, small limits, and a second person for large changes |
| Cheapest first step | Compare one account list with the staff list, today |
| What the guards can't do | Give back a good name. People must do that |

> **Related tracks:** [Entra and authorisation](#sec-entra-authz) · [Identities for programs](#sec-managed-identity) · [Rights just in time](#sec-zero-trust/h-just-in-time-access-and-pim) · [Reviews without blame](#sre-postmortems-chaos)

## Words you need

Some of these words come from the personnel office, and some from the server room.

| Word | Simple meaning |
|---|---|
| Joiner, mover, leaver | The three moments when a person's rights must change |
| Single sign-on (SSO) | One sign-in for many systems |
| SCIM | A standard way for one system to create, change and close accounts in another |
| Service account | An account for a program, not for a person |
| Managed identity | An identity for a program without a password that people could know |
| Orphaned account | An account without a living owner |
| Standing rights | Rights that you have all day, even when you don't need them |
| Just in time | You get a right when you need it, and it ends by itself |
| Access review | The regular question: does this person still need this? |
| Emergency account | An account for the day when the normal sign-in is broken |
| Two-person rule | One person asks, and a different person says yes |
| Audit trail | A record of who did what, when, and on whose behalf |

## 1 · The call

**Tuesday, 1 September 2026, 16:35. Tala Chabi, Lucknow.**

"What do they know?" asks Sunita.

It takes Robert a moment to answer. He's the head of IT at Godown Grid, and he hasn't slept well for a week.

"In August, the limits of nine stores went wrong at night. A limit says how much grain a store may take. If it's too low, the gate stays closed. 46 trucks were sent away. Some drivers waited for two days." He turns a page. "Every change was made by one account. GG-0417. It belongs to a planner who left us on 31 March. His name is..."

"Don't tell me," says Sunita.

"Pardon?"

"Not yet. At the moment you have a number and not a person. If I hear a name, I'll start to imagine a face. Let's call him *the colleague*."

"Everybody here uses his name," says Robert, a little ashamed. "On 24 August, somebody wrote in the staff chat: *we all know who it was.* 140 people read it."

"Oh," says Sanjay. That's a long speech for him.

"He was unhappy with some decisions in February," says Robert. "And his last mail to the team says, *You'll miss my limits when I'm gone.* With a smiling face."

Rohan has already opened the red notebook. *Guess 1: revenge. Hoodie possible.*

Gopal stands at the end of the table with four glasses. "In my cousin's shop, the scale was wrong for a year," he says. "Everybody was angry with the boy at the counter. It was the scale." He puts a glass in front of Rohan, on top of the word *revenge*.

"One more thing," says Robert. "Every one of us has a mug with the staff number. His is still on the shelf, 0417, with a blue duck. Since the chat, nobody wants to touch it."

Sunita asks for the numbers.

| Metric | Value |
|---|---|
| Grain stores | 85 |
| Staff | 640 |
| Systems with their own accounts | 31 |
| How accounts are made | By hand, after a mail or a call |
| Accounts in all systems together | 6,214 |
| Changes at the nine stores, 11 to 31 August | 212, all by GG-0417 |
| Systems where the colleague had an account | 23 |
| Closed on his last day | 1, the remote access |

"We need proof that he did it, for the lawyer," says Robert.

"We'll look for what happened," she says. "If it's proof, you'll get it. If it's something else, you'll get that. Is that all right?"

It's quiet for a while. "Yes," says Robert. "Actually, I'd prefer something else."

**Your guess.** The account of a colleague who left in March writes limits at night in August. Why?

- **A.** The account never stood for one person only, and inside the company something else still works under its name.
- **B.** The colleague still knows his password, and he signs in from home, because nobody has closed the account.
- **C.** A visitor found the old password in a leaked list, and uses an account that nobody watches any more.

## 2 · How it should work

An account has a life, like a library card. It begins with a reason, it changes with the person, and it ends. Three moments matter: somebody **joins**, somebody **moves** to another job, somebody **leaves**.

```mermaid
stateDiagram-v2
  [*] --> Active: joins, gets rights for the job
  Active --> Active: moves, old rights go, new rights come
  Active --> Paused: long leave
  Paused --> Active: comes back
  Active --> Closed: last working day
  Closed --> Deleted: after the agreed time
  Deleted --> [*]
```

- **Joiner.** The person gets what the job needs, on the first morning.
- **Mover.** The most forgotten moment. New rights are added, because the person asks. Old rights stay, because nobody misses them.
- **Leaver.** The account is closed first, and deleted later. So the records keep their meaning.

A **program** has a life as well. But it never joins and never leaves, so no one tells the personnel office about it. It needs an identity of its own, an owner, and an end date.

### One request, step by step

This is how a last working day looks when the systems work together. Nobody has to remember anything.

```mermaid
sequenceDiagram
  participant H as Staff list
  participant I as Sign-in service
  participant A as Stock system
  participant O as Owner of the work
  H->>I: Last working day is today, 17:00
  I->>I: Block the account and end the sessions
  I->>A: Set the account to inactive
  A-->>I: Done
  I->>O: These 3 jobs and 12 files need a new owner
  O-->>I: Taken over, with my name
  I->>H: Closed in all connected systems
```

The message in the third arrow is often sent with SCIM. It's a small standard request, and it looks like this.

```json
{
  "schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
  "Operations": [
    { "op": "replace", "path": "active", "value": false }
  ]
}
```

- `active: false` closes the account and keeps its history.
- It isn't instant. Entra, for example, works in rounds. For many connected apps, the time between them is about 40 minutes. For an urgent case, there's a button for one person.
- Closing an account doesn't always end sessions that are already open. That's a step of its own.

### Who trusts whom

This is how it was at Godown Grid before the case.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Stock system | The right password for GG-0417 | Yes | The system |
| Personnel office | That IT closes the accounts | No | Nobody |
| IT | That somebody will tell them | No | Nobody |
| Reader of the log | That the name on an account is a person | No | Nobody even notices the question |
| Night shift | That a borrowed password is allowed, because everybody does it | No | Nobody |
| Team | A shared mailbox for handovers | No | Nobody |

A log proves that *somebody who could use the account* did something. The step from the account to a person is a guess, until you check it.

### Its family

The account without a person has many brothers and sisters.

- **The orphan.** The person has left, and the account is still open.
- **The shared account.** Five people use `warehouse1`. The log is correct, and it says nothing.
- **The program in a coat.** A job runs under the name of the person who built it. When the person leaves, you either break the job or keep the ghost.
- **The collector.** Somebody has moved through four teams and still has the keys of all four.
- **The permanent admin.** Full rights all day, for ten minutes of need each month.

## 3 · The day it went wrong

### Why it looked right

Ten years ago, there were 12 stores and four systems. Robert made every account himself, and he knew each person. Then the company grew, and each new system came with its own user list.

Harvest is a busy time, and everybody wants the trucks to move. A new account needed a form, a meeting and three weeks. So people solved small problems with what they had, and their bosses said thank you.

And when someone left? The personnel office collected the badge and the laptop. The rest was "something with IT". Each of these habits helped somebody on the day it began. None of them had an end date.

### What happened

Suresh puts it together from Robert's mails.

| Time | Event |
|---|---|
| 31 March | The colleague's last day. There's cake. The remote access is closed |
| April to July | No trouble at all |
| 10 August | The new season starts |
| 11 to 31 August | Nine stores have wrong limits in the morning. Sometimes they're right again at 4 a.m., and wrong the next night |
| 24 August | *We all know who it was*, says the staff chat |
| 25 August | Somebody in the office puts the colleague's harvest bonus on hold, "until this is clear" |
| 26 August | His new employer asks for a reference. No one answers |
| 1 September | Robert calls Tala Chabi |

"Up, down, up, down," says Robert. "It feels as if somebody is laughing at us."

### The war room

In the evening, the team drives to the main office in Kanpur. Sunita opens a new chat with only seven people in it. The first line is a rule.

```plaintext
#gg-0417                            Tuesday, 7 people, closed

sunita      19:02  rule 1: we write the number, never the name
sunita      19:02  rule 2: nothing leaves this chat until we know
suresh      19:04  first wrong night: 11 aug. season start: 10 aug
rohan       19:05  he waited for the harvest to hurt them most!
shweta      19:06  may i ask how "he" knew the start date?
robert      19:07  everyone knows it. it's on the calendar
sanjay      19:09  who else has the password of 0417?
robert      19:10  nobody. of course. why would they?
sanjay      19:10  that's an opinion. i'll write "unknown"
ritu        19:12  is anything automatic running under 0417?
robert      19:15  i don't think so
ritu        19:15  also "unknown" then
robert      19:18  tonight at 2 it'll happen again. 85 gates open at 5
```

### You decide

It's 19:20. In less than seven hours, the account may write again. You can do one thing first.

- **A.** Close the account GG-0417 in all systems at once, and tell the staff that the problem has been solved.
- **B.** Call the colleague tonight, tell him what you have, and ask him to explain the 212 changes to you.
- **C.** Let nobody sign in as GG-0417, send its new limits to a waiting list, and save the logs. Accuse no one.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** For a leaver on the last day, this *is* right. But now it's five months later, and you don't know what hangs on this account. Two answers in the chat are "unknown". If something important stops tonight, 85 gates may stay closed in the middle of the harvest. And the sentence "the problem has been solved" would point at one man for ever.

**B.** If he didn't do it, he can't explain it. Then the call is an accusation at dinner time. You'd ask him to prove his innocence, before you've read your own logs. And if he did do it, you've just warned him.

**C.** This is the best choice. No person can use the account any more, so a visitor or a borrower is stopped too. If the account writes again, two planners read the numbers before they count. That costs two people a night's sleep. The logs are safe, and nobody has been judged.

</details>

## 4 · Following the tracks

At 19:45, Sanjay sets the lock. Two planners make coffee and wait for 02:10.

### Step 1 · One name, two rhythms

The stock system writes an audit trail. It keeps the account, the time and also the machine and the program that a change came from. Nobody had ever asked it for the last two. This query looks at the nine stores.

```sql
SELECT source, client,
       count(*)                         AS changes,
       count(DISTINCT changed_at::date) AS nights,
       min(changed_at::time)            AS earliest,
       max(changed_at::time)            AS latest
FROM   limit_audit
WHERE  account = 'GG-0417'
  AND  changed_at >= DATE '2026-08-11'
  AND  changed_at <  DATE '2026-09-01'
  AND  store IN (SELECT store FROM trucks_sent_away)
GROUP  BY source, client
ORDER  BY changes DESC;
```

| source | client | changes | nights | earliest | latest |
|---|---|---|---|---|---|
| app-server-2 | limit-calc 1.4 | 189 | 21 | 02:10:00 | 02:10:07 |
| control-room-pc | web browser | 23 | 8 | 02:35:12 | 03:48:50 |

"189 and 23 make 212," says Suresh. "Nine stores in 21 nights, that's 189. Every night within seven seconds."

"No human being is that punctual," says Shweta. She looks at his watch. "I beg your pardon."

- The first rhythm is a machine. It's never late, never tired, and it always touches all nine stores.
- The second rhythm is a person. It comes on 8 nights only, at different times.
- The person always comes *after* the machine.

### Step 2 · Up and down

Now they look at one store. The number is the limit in tonnes.

```plaintext
store 37     by                    old      new
15 aug 02:10 limit-calc 1.4        4,000    4,000
16 aug 02:10 limit-calc 1.4        4,000    4,000
16 aug 02:52 control-room browser  4,000    7,500
17 aug 02:10 limit-calc 1.4        7,500    4,000
```

"The machine makes it wrong," says Rohan slowly. "And the person makes it... right?"

Robert checks. Store 37 got a second hall in spring. Its true size is 7,500 tonnes. The machine doesn't know about the new hall. The person does.

All nine stores were enlarged this spring. All 23 changes by hand go to the true size. Not one of them did any harm.

"That's a strange kind of revenge," says Sunita.

### Step 3 · The mug

On Wednesday at 07:20, Rohan comes running. "Mug 0417! It's *wet*! It's still warm! He was here tonight!"

They all look at the blue duck. It does look very pleased with itself.

"May I ask the kitchen?" says Shweta. She comes back with a woman in a warm jacket, the night supervisor of the control room. She has just finished her shift, and she's holding a tea bag.

"Is that forbidden?" she asks. "My own mug broke in April. He'd left his here. I always wash it."

Nobody says anything for a second. Then Sunita pulls out a chair for her.

"Before we ask you anything," she says, "one thing. Nobody will lose their job because of an honest answer in this room. Robert?"

"I promise it," says Robert. "In writing, if you like."

Then she tells them. When a truck stands at a gate at three in the morning, the driver calls the control room. She can see that the limit is wrong. But her own account may only *read*. She asked for the right to correct it, in 2024 and again in 2025. Both requests were closed with "please use the normal process". The normal process starts at 9 a.m.

"So I used his password," she says. "He gave it to me in 2024, for one night. His boss knew. It still worked. I wrote every change in the shift book. I thought that somebody would read it."

The shift book lies in the control room. There are 23 lines, each with a time, a store and a licence plate.

### Step 4 · The list that he left

So what's the machine? Ritu finds it on a server. It's a small night job that calculates the limits of all stores. The planner built it in 2023, ten days before the harvest. There was no time for the form, so he ran it under his own account. His boss had agreed.

Did anybody else know? The answer lies in a shared mailbox called `planning@`. After a reorganisation in February, no one had been given the task of reading it. On Friday, 27 March, the colleague sent his handover list to this address: 19 points. The team had ticked 16 of them, because he'd gone through these with them in person. Three were open. This is one of the three.

```plaintext
14. IMPORTANT, please before August!
    The night job for the limits runs under MY account (0417).
    It needs its own account, and somebody who looks after it.
    Also: 9 stores get new halls. The sizes are in the file
    store_sizes. Please change them, or the limits will be
    too low in the new season. I can explain it any time,
    also after I've left. My number is below. :)
```

Nobody speaks. Robert reads it twice. Then he takes off his glasses and cleans them for a long time.

"He told us," he says. "He told us exactly this. And he offered to help."

"What did we trust?" asks Sunita.

"A name," says Robert. "And I never checked it."

### Red herring: "You'll miss my limits when I'm gone"

A quarrel in February, access that was still open, and a mail that sounds like a threat. For a week, this was the whole case. Everything seemed to fit.

Now the team checks it like any other idea. Did GG-0417 come from outside even once since 31 March? No. The remote access was closed on his last day. Of the 212 changes, 189 came from the server and 23 from the control room.

And the mail? In the original, there's one more line, which nobody had quoted: *"So please look at point 14 on my list!"* **Ruled out.**

"Should we ask him where he was in those nights?" asks Rohan.

"No," says Sunita. "He doesn't need an alibi. *We* needed evidence, and we've got it. It has never pointed at him."

Rohan crosses out *revenge* in the red notebook. He goes over it until the word can't be read.

### The root cause

**In 31 systems, accounts were made by hand. Nobody could say which person or which job stood behind an account.**

- The start of the season was the *trigger*. The job had worked with old sizes since spring, and no one could see it.
- A job ran under a person's name, because the right way took three weeks.
- A supervisor used another person's password, because the right way was closed twice.
- No one owned the end of an account. The personnel office thought of IT, and IT waited for a message.
- And the log was read too quickly. It said "GG-0417", and people heard a name.

The job was built to help. The password was given to help. The 23 corrections were made to help. **An account isn't a person. Whoever forgets that will sooner or later accuse somebody who isn't there.**

## 5 · The repair

"Which repair first?" asks Ritu.

"The person," says Sunita. "Accounts can wait until lunch."

### Phase A · Stop the harm

This is the order of Wednesday and Thursday.

| Action | Side effect |
|---|---|
| Correct the nine sizes; the two planners release the limits by hand each night | Two short nights, for one week |
| Release the harvest bonus and send the reference, on Wednesday before noon | None. It should never have stopped |
| Robert calls the colleague, and then visits him | One hour that he's afraid of |
| Write a correction in the same staff chat, to the same 140 people | Some people are embarrassed. That's all right |
| Give the night supervisor her own right to correct a limit | Ten minutes of work, after two years of waiting |
| Block GG-0417 for good, once the job has a new identity | The old records stay readable |

The apology is the hardest part. Robert writes four drafts. In the first one, there's an *if*: "If you feel that you've been treated unfairly..." Sunita crosses it out with her hairpin.

"No *if*," she says. "What did we do? That it was wrong. What we've put right. And then stop. Don't ask him to make you feel better."

Before the message goes out, he asks the colleague what he wants to have in it. A person decides himself how often his name is used. Then he posts this on Thursday, 3 September, at 10:00.

> *On 24 August, it was said here that a former colleague had changed our limits. This was wrong. He had nothing to do with it. He warned us about this exact fault in March, in writing, and we didn't read it. We also held back his bonus and a reference. Both have been put right. I'm sorry that I didn't stop the rumour on the first day. It was my job.*
>
> *Robert*

Under it, the person who wrote the sentence of 24 August adds two words: "Me too."

### Phase B · Close the door for good

It takes six weeks, and it starts with a count.

**1. Count the accounts, and give each one a person or a job.**

They compare the user lists of all 31 systems with the staff list and a new list of jobs. This SQL query finds the accounts that belong to no one.

```sql
SELECT a.system, a.account, a.last_used
FROM   accounts a
LEFT   JOIN staff s ON s.staff_no = a.staff_no
                       AND (s.left_on IS NULL OR s.left_on >= CURRENT_DATE)
LEFT   JOIN jobs  j ON j.account  = a.account  AND j.review_by >= CURRENT_DATE
WHERE  s.staff_no IS NULL
  AND  j.account  IS NULL
ORDER  BY a.last_used DESC NULLS LAST;
```

It finds 388 of 6,214 accounts.

| Kind | Accounts | What happens to them |
|---|---|---|
| People who have left, without a job behind them | 171 | Closed |
| Jobs under the name of somebody who has left | 96 | Get their own identity, one after the other |
| Shared accounts | 74 | Replaced by personal ones where possible |
| Unknown | 47 | Blocked for 30 days, then deleted. Four people called |

171 + 96 + 74 + 47 = 388. The planner's job was one of the 96. "So we have 95 more point fourteens," says Robert.

The query has a blind spot: jobs under the names of people who still work here. For those, each owner is asked.

**2. Let the staff list decide.**

From now on, there's one source for people. If somebody joins, moves or leaves, the personnel office changes *one* line, and the sign-in service does the rest.

| How a system is connected | Systems | What happens on the last day |
|---|---|---|
| Single sign-on and SCIM | 19 | The sign-in is blocked, and the account is closed automatically |
| Single sign-on only | 7 | The sign-in is blocked. The empty account is removed each month |
| Neither | 5 | A task with a name and a deadline: the same day, and a check on the next |

Two of the five are old weighing systems without any interface. A signed list on paper is better than nothing.

**3. A coat of its own for every job.**

The night job now runs under a managed identity. It has no password, so nobody can lend it on the telephone. (A server outside Azure can get one through Azure Arc.) It may do one thing: propose limits. And each job has a line in the list with an owner, a deputy and a date.

This check runs every morning, and in the pipeline when somebody adds a job.

```python
from datetime import date

def problems(jobs, staff, today):
    out = []
    for j in jobs:
        for role in ("owner", "deputy"):
            if j[role] not in staff:
                out.append(f"{j['name']}: {role} {j[role]} doesn't work here any more")
        if j["owner"] == j["deputy"]:
            out.append(f"{j['name']}: owner and deputy are the same person")
        if j["runs_as"].startswith("GG-"):
            out.append(f"{j['name']}: runs under a person's account")
        if j["review_by"] < today:
            out.append(f"{j['name']}: review is overdue")
    return out

staff = {"GG-0112", "GG-0388", "GG-0560"}
before = [{"name": "limit-calc", "owner": "GG-0417", "deputy": "GG-0417",
           "runs_as": "GG-0417", "review_by": date(2023, 12, 31)}]
after = [{"name": "limit-calc", "owner": "GG-0112", "deputy": "GG-0388",
          "runs_as": "job-limit-calc", "review_by": date(2027, 2, 1)}]

for line in problems(before, staff, date(2026, 10, 1)):
    print(line)
assert len(problems(before, staff, date(2026, 10, 1))) == 5
assert problems(after, staff, date(2026, 10, 1)) == []
```

It prints five lines for the old state and none for the new one. If an owner leaves, the list turns red on the next morning, and not in the next harvest.

**4. Rights that fit the night.**

The night supervisor broke a rule because the rule didn't fit her work. So the work gets a proper way:

- She may correct a limit up to the true size of the store, with her own account. She writes a reason, and the change ends the next noon.
- For anything larger, a **second person** must agree. The database itself refuses if both are the same person.

```sql
CREATE TABLE limit_change (
  id           integer PRIMARY KEY,
  store        integer NOT NULL,
  new_limit    integer NOT NULL CHECK (new_limit >= 0),
  store_size   integer NOT NULL,
  requested_by text NOT NULL,
  approved_by  text,
  reason       text NOT NULL,
  CHECK (new_limit <= store_size OR approved_by IS NOT NULL),
  CHECK (approved_by IS NULL OR approved_by <> requested_by)
);

INSERT INTO limit_change VALUES
  (1, 37, 7500, 7500, 'GG-0388', NULL, 'truck at the gate, new hall');
-- the same with 9000 and 'GG-0388' as approver is refused: she can't approve herself
```

The program fills in `store_size` and both names, from the store list and the sign-in. Nobody types them by hand.

**5. Big rights on loan.**

Eleven people had full admin rights all day. Now nobody has them all day. Whoever needs them asks for a time, writes a reason, and has them for two hours at most. In Entra, this is called Privileged Identity Management. [Just-in-time access](#sec-zero-trust/h-just-in-time-access-and-pim) shows how to set it up.

Two **emergency accounts** stay outside this system, for the day when the normal way in is broken: the second step, a sign-in rule, or the loan system itself. (They can't help if the whole sign-in service is down.)

Their hardware keys lie in two safes in two buildings. Each use rings an alarm for everybody. Microsoft recommends at least two such accounts, and a test at least every 90 days, and also when IT staff change.

**6. Reviews that a human being can answer.**

Once a year, each manager got a table with 900 lines and a button *approve all*. Guess which button they used.

| Before | Now |
|---|---|
| Once a year, 900 lines | Every three months, about 25 lines |
| Goes to a manager | Goes to the owner of the data or the system |
| Role names such as `STK_LIM_W2` | A plain sentence: "may change limits of all stores" |
| No answer means "keep" | No answer means "remove", after two reminders |
| Nothing about use | "Last used: 214 days ago" |

**7. An audit trail that says who and for whom.**

A record now shows the identity, the person or job behind it, the machine, and the reason. If someone acts for another person, both names are there.

> **Wait, why this?** Rohan asks: *"Why don't we simply forbid sharing passwords? One line in the rules, and a punishment."*
>
> **Reasons** (Sanjay, who hangs up a key while he speaks):
> - There *was* such a line. The trucks stood at the gate anyway.
> - A shared password is a sign: somebody needs a right and can't get it. If you punish it, you lose the sign and keep the need.
> - So ask first, "What did you need it for?" Then give the right a proper form.
> - *When a strict rule is better:* payments, medicines, signing keys. There, the second way must be closed. But then the first way has to work at 3 a.m. too.

### The design after

One list decides about people, another one about jobs. Everything else follows.

```mermaid
flowchart TD
  hr["Staff list<br/>joins, moves, leaves"]
  jobs["Job list<br/>owner, deputy, date"]
  idp["Sign-in service"]
  auto["26 connected systems"]
  manual["5 old systems<br/>task with a deadline"]
  loan["Big rights on loan<br/>2 hours, with a reason"]
  safe["2 emergency accounts<br/>in two safes"]
  check["Daily comparison<br/>who belongs to nobody"]
  hr --> idp
  jobs --> idp
  idp --> auto
  idp --> manual
  idp --> loan
  safe -. "only if the normal way is broken" .-> auto
  auto --> check
  manual --> check
  check -- "list to the owners" --> hr
```

### Did it work?

These are the numbers after six weeks.

| Measure | Before | After |
|---|---|---|
| Accounts without a person or a job | 388 | 6, all in the weighing systems |
| Closed on the last working day | 1 of the colleague's 23 systems | 26 of 31 within an hour, the other 5 on the same day |
| People with full admin rights all day | 11 | 0, plus 2 accounts in the safes |
| Borrowed passwords that are known | At least 1 | 0. Nine people reported one, and got a right of their own |
| A wrong limit at night | Until 9 a.m. | 6 minutes, by the supervisor, under her own name |

And what got worse?

- **Admins are slower.** A right on loan costs about three minutes.
- **Reviews cost** each owner 35 minutes, four times a year.
- **The "unknown" list caused trouble once.** One of the 47 blocked accounts was the lamp control of store 12. It was dark for an evening. That's why they block first and delete later.
- **Movers complain.** They lose old rights on the day they change. Now they may keep them for 14 days.

## 6 · Same trick, five other places

In one of these five places, the strict answer would do harm.

### Scenario 1 · News: one login for nine people

A newspaper has a social media account with 2 million followers. Nine people use the same password. It's in a note with a sunflower on it. An editor leaves for a competitor. A week later, a joke appears that nobody finds funny.

Was it the editor? Nobody can say, and it's unfair even to ask. With one login for nine, the log has no name at all.

What fits: a **publishing tool** in front of the account. Each person signs in with their own name. The tool holds the one password, and it writes down who posted what.

Watch the nights. If the tool is down, the team needs a second way that's agreed beforehand. Otherwise the sunflower comes back.

### Scenario 2 · Bank: the man with eleven years of keys

A clerk has worked in four departments in eleven years. In the first, he could enter payments. In the third, he got the right to approve them. Nobody took the first one back. He's never misused it, and he doesn't even know it.

This is a **mover** problem. The two rights are harmless alone and dangerous together. A single stolen login would now be enough to enter *and* approve.

The guard is a list of pairs that no person may have at the same time. A daily check compares it with all rights.

Watch the tone of the mail. "You have a forbidden combination" sounds like a crime. "We forgot to take something back, sorry" is nearer to the truth.

### Scenario 3 · AI agent: who booked the flight?

A company gives its staff an AI agent that books trips and moves meetings. For simplicity, the agent works with the full rights of the person who starts it. In the log, all actions look the same.

One day, a flight for 9 people to the wrong city is booked. "I didn't do that," says a manager. She's right. And the log says it was her.

The agent needs an **identity of its own**, and the log needs both: *agent X, on behalf of person Y*. Its rights are smaller than hers: it may book up to a certain sum, and above it she must confirm.

When she leaves the company, the agent's open tasks and tokens must end too. See [agentic security](#agentic-security).

### Scenario 4 · Start-up: everything belongs to one founder

Three friends start a company. One of them registers the internet name, the cloud and the app shop with his private mail address. It's quick, and they're friends. After two years, he wants to do something else.

Four months later, the credit card behind the internet name expires. The reminder goes to a mailbox that he rarely opens. On a Sunday, the website is gone.

Nobody was angry, and still the company stood still. The guard costs an afternoon: a **company address and a company account** for everything important, with two people who can get in, and one page that lists them all.

Don't forget the newsletter tool.

### Scenario 5 · Factory: the panel next to the machine

A factory makes glass. Beside the oven is a screen where any worker on the shift can slow the line down. An auditor sees that it has no personal sign-in. "Everyone needs their own login, with a time-out after two minutes," he writes.

Here, the usual guard is **wrong**. If the glass jams, a worker needs the screen in one second, with gloves on. A sign-in window at that moment costs a whole batch. In practice, one person would sign in each morning for all, and you'd have a shared account again.

The better choice: *slowing down and stopping* are always possible without a sign-in. The room itself is the guard, because only the shift gets in, and the shift plan says who was there. *Changing the recipe* needs a personal badge that you touch to the panel.

Decide the border between the two together with the workers, and not only with the auditor.

## 7 · A new key on the board

**Tuesday, 13 October, 09:05. Tala Chabi.**

A small parcel has come from the colleague. Robert has asked for his permission to send the address, and he's on the screen now, with a clean pair of glasses.

Inside is the mug. The blue duck is still smiling. But next to the number 0417, someone has painted a line in small red letters: *Ask first who's drinking.*

"I took it to him, with a box of sweets," says Robert. "I'd learned my sentence by heart. He listened to the end. Then he said that the worst thing wasn't the money. It was that in five months, no one had called him. *You had my number*, he said."

"And then?" asks Shweta.

"Then he asked whether the new halls are nice." Robert has to look away for a moment. "He's helping his sister with her tree nursery now. He's given me a lemon tree. He says I should water it before I make a decision."

"How's the night supervisor?" asks Sanjay.

"She has a mug of her own. We asked what she'd like to have on it. She wanted a truck." He smiles. "And she's the deputy of the night job now. She reads the handover mailbox, too. Every day."

Rohan turns a page in the red notebook. "*I had a motive, a mail and a wet mug,*" he reads. "*I had everything except a reason to believe it. The log said a number, and I read a man.*"

"Who's going to write the label?" asks Sunita.

"He should," says Rohan, and points at the mug.

So the label carries the duck's sentence, a little longer. Sanjay takes a key from his own ring, the one marked *spare, belongs to nobody*. He looks at it with sudden suspicion, and hangs it on the board.

*"We trusted the name on the account. Nobody asked who was drinking."*

The mug goes to the window, between a plastic dog and a red shoe.

Then the telephone rings. Before Rohan has said "Tala Chabi", they can all hear something in the background, thin and steady. *Brrrp. Brrrp. Brrrp.*

"Is that an alarm?" asks Suresh.

"Where?" says a very calm voice. "Oh, that. That's always there."

**→ Next: [Case 10 · The alarm that rang four thousand times](#lock-c10)**

## Which guard, when

Look for your situation in the first column.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| Somebody leaves | The staff list closes the accounts automatically | A checklist with one responsible name, on the same day | A mail to IT |
| Somebody changes the team | Old rights end on an agreed day | The new manager confirms every old right | Adding the new rights |
| A job needs rights | Its own identity without a password, with owner and deputy | A service account in a vault | The account of the person who built it |
| A dangerous change | Two people | A limit, and a message to a second person | A note in the rules |
| Night and emergencies | A small right for the person who's there | A sealed way in, with an alarm | "Call us at 9" |
| A strange action in the log | Check machine, program and time before you think of a person | Ask the owner of the account, kindly | The name on the account |

The three layers in one line each:

- **Stop:** accounts end with the reason that they were made for.
- **Notice:** each morning, a list of accounts that belong to nobody.
- **Limit:** rights on loan, small limits, and a second person.

## Use it in your own project

This list for Monday begins with one system, not with all of them.

- [ ] Export the users of your most important system. Compare them with the staff list. Count the strangers.
- [ ] List all jobs that run at night. Under whose name? Does this person still work here?
- [ ] Ask your night or weekend shift, without any blame: "Which password have you had to borrow?"
- [ ] Find out who reads the handover lists. Open the last one, and look at the points without a tick.
- [ ] Agree now on how you'd investigate a colleague: who may know, and who speaks to the person.

Here's the policy, ready to copy. The second half is the one that most companies don't have.

```markdown
# Accounts and people: our rules

## Context
- 388 of 6,214 accounts belonged to nobody.
- We suspected a former colleague because of the name on an account. He was innocent.

## Decision: accounts
- The staff list is the only source for people. Accounts close on the last working day.
- Jobs have their own identity, an owner, a deputy and a review date.
- Admin rights are lent for 2 hours at most. Emergency use rings an alarm.
- No answer in an access review means "remove".

## Decision: people
- Every leaver gets a talk, a thank you, and a named reader for the handover list.
- A log shows an account, not a person. We check machine, program and time first.
- During an investigation we use numbers, in a closed group, with a lawyer's advice.
- Pay and references are never held back because of a rumour.
- If we suspected someone aloud, we apologise aloud, to the same people.

## When we look again
- After every investigation, and at least once a year.
```

One automatic check guards it every morning. This KQL query looks for sign-ins by people whose last day has passed. `Leavers` is a watch list that the personnel office fills.

```kusto
let leavers = _GetWatchlist('Leavers')
    | project staff_no = tostring(staff_no), last_day = todatetime(last_day);
StockSignIns_CL
| where TimeGenerated > ago(1d)
| join kind=inner leavers on $left.StaffNo == $right.staff_no
| where TimeGenerated > last_day + 1d
| summarize signins = count() by StaffNo, SourceMachine, ClientProgram
```

- `StockSignIns_CL` is a table of your own, so the names will differ in your house.
- It shows the machine and the program right away. So the first reader sees "a server at 02:10", and not "him". Treat a hit as a question.

These tools fit. Check the current docs, because products change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| One sign-in for all | Entra ID | Keycloak, authentik | One system less with its own passwords |
| Create and close accounts | Entra provisioning with SCIM | midPoint | A checklist with a signature for each leaver |
| Identity for jobs | Managed identities | SPIFFE and SPIRE | A service account, password in a vault |

## What the story left out: group changes in very large groups

Automatic account tools often use **SCIM**, a standard for creating, changing and closing accounts. It also keeps group membership up to date. It usually sends only the changes: add these members, or remove that one.

The trap is on the receiving side. Suppose a tool at Godown Grid takes every change and then deletes all members and inserts the whole list again. With 20 members, nobody notices. With 20,000, each small change rewrites thousands of rows and locks the group. The first load arrives in many calls, so the work grows with the square of the group size. Calls time out, the sender tries again, and after many failures it may slow down or pause the whole job. Then leavers aren't removed on time, which is a security problem.

The repair is to do exactly what the message says. Add only the listed members, and remove only the listed ones. Make both safe to repeat: adding a member who is already there succeeds and changes nothing. A unique rule on group and member helps. Answer quickly. The standard allows an empty "no content" reply for a successful change, so you needn't send the whole group back.

This table compares the two ways, for illustration.

| One call adds 100 members to a group of 20,000 | Rows written |
|---|---|
| Rewrite the whole list | about 20,000 |
| Apply only the change | 100 |

To see that it works, test with a group as large as your biggest. The time for one call should stay the same as the group grows. Then remove one test person at the source, and check that the access is gone.

## What the story left out: a rumour that files are leaving

The story is about access that stayed open too long. Sometimes the worry is about somebody who still works with you. A colleague says, "I heard that somebody sends our drawings to a private address." You have a rumour, and no fact.

Think of a kitchen where spoons go missing. You could search every bag at the door. Or you could first look whether the drawer has a hole.

Hard guards look like a quick answer: block every USB port, record every screen. Look at the price first.

- People still have to send large files to customers. If the good way is closed, they use private mail, and then you see less than before.
- You treat everybody as a suspect. Honest people stop telling you things.
- Watching staff has strict legal limits in many countries. Ask the legal team and HR before you even plan it.

This order works better:

1. **Bring in HR and the legal team** before anybody asks or checks one person. A rumour can hurt somebody who did nothing.
2. **Ask what the work needs.** Often a person copies files because the official way fails with large ones.
3. **Give one good way** to send large files, with a log and an end date for each link.
4. **Tidy up who can open what.** Most people need a few projects, not all of them.
5. **Then close the bad ways**, for example with rules that warn or stop when marked files go outside.

If you find a real sign, don't play detective. Keep the evidence, and let security, HR and the legal team lead.

The mistake people make is to buy the strongest lock against a rumour. A guard that stops honest work pushes that work into the dark.

## In plain English

Think of a large house where the grandfather has a chair by the window.

He moves to his daughter in another town. The chair stays, and everybody calls it *his* chair. One night, somebody eats the last piece of the wedding cake, and in the morning there are crumbs on the chair.

"Grandfather!" say the aunts. "He always loved cake." They aren't even surprised. Somebody remembers that he was offended at New Year.

But grandfather is far away and asleep. The crumbs come from the girl who studies at night, because the light is good by the window. She'd left a note: *I ate the cake, I'll bake a new one.* The note had fallen behind the chair.

Had they looked at the *time* and the *crumbs*, and not at the *name of the chair*, they'd have found her in a minute.

**Where this example does not fit.** A family laughs about it at the next wedding. At work, a rumour can cost someone a bonus, a new job and his good name. And he may never hear why.

## How to use this in an interview

These sentences show that you think of people *and* of accounts.

- "I plan three moments: joiner, mover, leaver. The mover is the one that most teams forget."
- "A program never runs under a person's name. It has its own identity, an owner, a deputy and a date."
- "A log gives me an account. Before I think of a person, I look at the machine, the program and the time."
- "If people share a password, I first ask which right was missing."
- "Admin rights are lent, not owned. And I test the emergency account before I need it."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "The log proves that he did it" | "It proves that his account did it. Who could use the account?" |
| "We delete the account on the last day" | "We block it and end its sessions. We delete it later, when nothing depends on it" |
| "We have a yearly access review" | "How many lines per person, and what happens if nobody answers?" |
| "Everyone in the team is an admin, it's faster" | "Rights on loan cost three minutes. A stolen admin costs weeks" |

**Follow-up question:** *"An administrator leaves on bad terms today. What do you do?"*

A good answer: I prepare it before the talk begins, together with the personnel office. During the talk, we block the sign-in, end the sessions, and take back devices and keys. Then I change every shared secret that this person could know, and I check that we still have a way in.

I look at the logs of the last weeks, only as far as our rules allow. And I treat the person with respect. A bad mood isn't evidence.

## Check your understanding

Eight questions. Before each answer, ask who's drinking.

1. The log says that account GG-0417 changed a limit at 02:10. What does this prove, and what doesn't it prove?

   <details><summary>Answer</summary>

   It proves that someone or something with access to this account made the change. It doesn't prove who it was. For that, you need the machine, the program, the time, and the list of all who could use the account.

   </details>

2. How did the team see in step 1 that two different "hands" used the account?

   <details><summary>Answer</summary>

   They grouped the changes by source and program. One part came from a server, every night within seven seconds. The other part came from a browser in the control room, on 8 nights and at different times. A machine and a person have different rhythms.

   </details>

3. A colleague left yesterday. Today you see that a job still runs under this name. What would you do first, and why?

   <details><summary>Answer</summary>

   Block the sign-in for people, but keep the job alive for now, with as few rights as possible. If you simply close the account, something important may stop. Then find an owner, and give the job its own identity in the next few days.

   </details>

4. You see strange changes by the account of a former employee, and the staff chat is already naming the person. What would you do first, and why?

   <details><summary>Answer</summary>

   Two things in the same hour. Stop people from using the account, and save the logs. And stop the rumour: write that nothing is known yet, and that names don't belong in the chat. The technical harm can be repaired later. A good name is much harder to repair.

   </details>

5. Why did the managers press *approve all* in the old access review?

   <details><summary>Answer</summary>

   They got 900 lines with names of roles that they didn't understand. No one could do that honestly. A short list in plain words, with the date of the last use, can be answered.

   </details>

6. The night supervisor used a password that wasn't hers. How should the company react, and why?

   <details><summary>Answer</summary>

   Thank her for the honest answer, and give her the right that she needs, with limits and under her own name. If she's punished, the next person won't tell you, and the need is still there.

   </details>

7. You have one day to begin with joiner, mover, leaver. You have 31 systems. What would you do first, and why?

   <details><summary>Answer</summary>

   Take the system where a wrong change hurts most, and compare its users with the staff list. It's one export and one query. This gives you numbers, and with numbers you get time for the other 30.

   </details>

8. Why are the two emergency accounts not part of the system with rights on loan?

   <details><summary>Answer</summary>

   They're for the day when that system, or a rule in front of it, locks everybody out. If they depended on it, they'd fail at the same time. Hardware keys in safes, an alarm and regular tests protect them.

   </details>

## Key takeaways

- **An account isn't a person.** Check the machine, the program and the time before you think of a name.
- **People's accounts begin and end with the staff list.** Don't forget the ones who only change teams.
- **A job never wears a person's coat.** It has its own identity, an owner, a deputy and a date.
- **A borrowed password is a sign of a missing right.** Ask what it was needed for, and give the work a proper way.
- **Big rights are lent for hours.** Keep two emergency accounts, with an alarm, and test them.
- **Somebody must read the handover list.** The answer to your next incident may be in point 14.
- **Suspicion needs evidence, a small circle and no names.** If you were wrong aloud, apologise aloud.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The alarm that rang four thousand times](#lock-c10)
- [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine)
- [Managed identities, and how a program gets a token](#sec-managed-identity/h-what-a-managed-identity-really-is)
- ["Human error" is where the investigation starts](#sre-postmortems-chaos/h-human-error-is-where-the-investigation-starts)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Which of our night jobs would stop if we closed the accounts of everybody who left last year?
2. Who left us a list with a point 14, and has anybody called them since?

## Sources

- SCIM, the standard for creating and closing accounts, RFC 7644: https://www.rfc-editor.org/rfc/rfc7644
- Microsoft, how provisioning works in Entra: https://learn.microsoft.com/en-us/entra/identity/app-provisioning/how-provisioning-works
- Microsoft, SCIM and the time between two rounds: https://learn.microsoft.com/en-us/entra/identity/app-provisioning/use-scim-to-provision-users-and-groups
- Microsoft, take away a user's access: https://learn.microsoft.com/en-us/entra/identity/users/users-revoke-access
- Microsoft, Privileged Identity Management: https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-configure
- Microsoft, emergency access accounts: https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access
