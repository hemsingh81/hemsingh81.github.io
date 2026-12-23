---
title: Kagaz Press · Case 11 · The morning every file had the same ending
track: The Security Case Files
date: 2026-12-23
summary: At six in the morning, a printer of school books can't open a single file. School starts in three weeks. There were 14 backups last night, and now there are none. Help lies in a biscuit tin.
guess: C
decide: B
---

A company that prints school books finds all its files locked, three weeks before school starts. This case teaches what ransomware does, what to do in the first hour, and in which order you bring a company back. It also shows what a backup must survive before it deserves its name.

## Learning objectives

After reading this page, you'll be able to:

- Lead the first hour of a ransomware case without destroying traces.
- Build backups that are still there on your worst day.
- Work out a restore time with real numbers, and test it.
- Choose the order in which systems come back, with identity first.
- Prepare the decision about paying, and the talk with staff and customers.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

A visitor comes into Kagaz Press through an old box for remote access. After 19 quiet days, they know the network. In one night, they delete all 14 backups and lock every file.

That's possible because one administrator account opens everything: the servers, the PCs **and the backup server**. Nobody had ever tried a full restore either. So nobody knew that the plan on paper, "4 hours", was a wish.

Two things save the school year. One is a shelf of metal printing plates. The other is a disk in a biscuit tin: a colleague makes her own copy every few weeks, takes it off the network, and *opens one file to check*.

The repair: separate administrator accounts for each level, copies that nobody can delete, a restore test with a stopwatch, and a plan on paper.

This card sums up the case.

| Card | Locked files, deleted backups |
|---|---|
| The trick | Take an administrator account, delete the copies, lock the files, and ask for money |
| What was trusted | "We have backups" |
| Who should have checked | The owner of the business process, with a full restore and a stopwatch |
| First sign in the logs | Backup jobs switched off, or old copies deleted, at an odd hour |
| Guard that stops it | Separate admin accounts, passkeys, and quick updates of everything that faces the internet |
| Guard that notices it | An alarm when anybody touches the backup jobs or copies |
| Guard that limits the damage | One copy that can't be changed or reached, and a network in parts |
| Cheapest first step | Restore one important file today, and one full server this month |
| What the guards can't do | Bring back data that was copied and taken away |

> **Related tracks:** [Disaster recovery on Azure](#az-bcdr) · [Who leads an incident](#sre-incident-command) · [Zero trust and segments](#sec-zero-trust) · [Reviews without blame](#sre-postmortems-chaos)

## Words you need

These words come back in every meeting about ransomware.

| Word | Simple meaning |
|---|---|
| Ransomware | A program that locks your files, so that somebody can ask money for the key |
| Double extortion | The visitor also copies the data first, and threatens to publish it |
| Isolate | Take a machine off the network, but leave it switched on |
| Restore | Bring data or a system back from a copy |
| RPO | How much work you may lose, in time: "one day" |
| RTO | How long you may be down: "five days" |
| Offline copy | A copy with no connection to anything |
| Immutable copy | A copy that nobody can change or delete for a fixed time, not even an administrator |
| Directory | The system that knows all accounts and passwords of a company |
| Tier | A level of power. An account for one level never signs in on another |
| Segment | A part of the network with a door to the next part |
| Tabletop exercise | You play an emergency at a table, with paper and questions |

## 1 · The call

**Monday, 9 November 2026, 06:20. Tala Chabi, the morning after Diwali.**

Damayanti has come early to wipe the oil of forty lamps off the windowsill. It's still dark outside.

Digambar stands next to the key board with four glasses of tea. He looks at the empty chairs, and then at the glasses. "One person," he says. "Then I'll drink with you."

The phone rings. It's Narayani Deshpande, managing director of Kagaz Press in Kanpur. In the background, there should be the noise of printing machines. There isn't any.

"I sent you a card," she says.

"I've read it," says Damayanti. "*We have backups.*"

A long breath. "At six, the early shift came. No file opens. The books, the invoices, the photos of the summer party. Every file has the same new ending. And on each screen there's a note that asks for money."

"And the backups?"

"We make one every night. 14 of them. The IT man is on a train, and I can't reach him. So I looked myself." Her voice gets smaller. "The list is empty. It says: *0 copies. Status: OK.*"

"What do you print at the moment?"

"School books. Four states. School starts on Monday the 30th. 1.1 million books are still missing."

Damayanti takes the car keys. By 08:30, the whole team stands in a printing hall that smells of ink and paper. It's so quiet that you can hear the clock.

These are the numbers on the first page of the case file.

| Metric | Value |
|---|---|
| Staff | 260 |
| Servers and PCs | 38 servers, 240 PCs |
| Data | 22 TB, of which 3 TB are needed for printing |
| Backups | Every night, 14 copies, on one backup server |
| Restore time in the emergency plan | "4 hours" |
| Books still to print | 1,100,000 in 214 titles |
| Printing | Two halls, 45,000 books a day each |
| Binding and delivery | 3 days |
| School starts | Monday, 30 November, in 21 days |

"All files on 278 machines in one night," says Somnath. He writes into the red notebook: *An unknown super weapon. Hoodie: black.*

"14 copies," says Damayanti, "and none this morning. What did they trust?"

**Your guess.** The backup ran every night, and the report was always green. Why is there nothing to restore this morning?

- **A.** The backup jobs had been failing for weeks, and the green report only said that they had started.
- **B.** The locked files were copied over the good ones that night, because the backup ran after the attack.
- **C.** The backups obeyed the same administrator account as everything else, so that account could delete them.

## 2 · How it should work

A backup has one job: to be there on your worst day. So it must survive the things that destroy the original. There are more of these than a broken disk.

| What can happen | Does a nightly copy on a server in the same network help? |
|---|---|
| A disk breaks | Yes |
| Somebody deletes a folder by mistake | Yes |
| The server room is under water | No, if the copy stands in the same room |
| A stolen administrator account | **No**, if the account also works on the backup server |
| A mistake that nobody notices for 20 days | No, if you keep only 14 days |

This picture shows a design that survives all five. Follow the arrows: production *gives* a copy, but it can never *delete* one.

```mermaid
flowchart TD
  prod["Servers<br/>admin account A"]
  near["Near copy<br/>quick to restore"]
  far["Far copy<br/>can't be changed for 30 days"]
  vaultadm["Backup admin B<br/>other directory, passkey"]
  offline["Offline disk<br/>weekly, in a safe"]
  test["Test room<br/>restore and measure"]
  prod -- "fetched each night" --> near
  near -- "copied on" --> far
  near -- "once a week" --> offline
  vaultadm -- "two people for changes" --> far
  far -- "every quarter" --> test
  test -- "hours, missing parts" --> vaultadm
```

- **The near copy** is for small accidents. It's fast, and a visitor may reach it.
- **The far copy** is for the bad day. It has its own administrators, in another directory. For 30 days, even they can't delete it.
- **The offline disk** is the last guard. No network means no visitor.
- **The test room** turns a hope into a number.

People remember it as **3-2-1-1-0**: 3 copies, on 2 kinds of storage, 1 in another place, 1 offline or unchangeable, and 0 errors in the last restore test.

### One request, step by step

A backup is only finished when it has been read back. Here's the whole way.

```mermaid
sequenceDiagram
  participant S as Print server
  participant B as Backup service
  participant V as Far vault
  participant T as Test room
  participant O as Owner of printing
  S->>B: Tonight's files and a list of checksums
  B->>V: Store, locked for 30 days
  V-->>B: Stored, 1 new copy
  B->>O: Alarm if a copy is missing or a job changed
  O->>T: Once a quarter, please restore
  T->>V: Read a copy
  T->>T: Start the systems, compare checksums
  T-->>O: 11 hours, 2 files missing
```

The last arrow matters most: the person who needs the books gets a number in hours.

### Who trusts whom

This is how it really was at Kagaz Press.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Narayani | "We have backups" | No | Nobody |
| The emergency plan | "4 hours" | Never measured | Nobody |
| The backup server | The account `kp-admin` | Only its password | The company directory |
| All 278 machines | The same account `kp-admin` | Only its password | The company directory |
| The company network | The old box for remote access | Its last update was in spring | Nobody |

### Its family

These are other forms that you may meet.

| Relative | The difference in one line |
|---|---|
| Lock and publish | Data is copied first, so a restore solves only half |
| Publish only | Nothing is locked; somebody only threatens to publish |
| Locked from the cloud | A stolen cloud account deletes or locks storage, without touching a single PC |
| Through a supplier | One provider is hit, and all its customers stand still |

It isn't rare. In Verizon's report for 2026, ransomware was part of 48% of the breaches they studied.

## 3 · The day it went wrong

### Why it looked right

Six years ago, Kagaz Press had one IT person and 30 PCs. He made one account, `kp-admin`, that could do everything. It was practical. When he was ill, a colleague could help.

Then the company grew. New servers came, and each one learned to know `kp-admin`. The backup server was number 12. The program asked: "Which account may manage the copies?" Everybody knew the answer.

And a restore test? It was on the list for each summer. In summer, they print school books.

### What happened

The team puts this table together during the day. In the morning, they only knew the last three lines.

| Time | Event |
|---|---|
| Wednesday 21 October, 22:40 | Somebody signs in through the old remote access box |
| 22 October to 8 November | Quiet visits at night. Somebody looks around |
| Sunday 1 to Tuesday 3 November | 90 GB leave the company at night |
| Friday 6 November, 17:00 to 17:40 | The maker of the big machine in hall 1 installs an update from afar |
| Sunday 8 November | Diwali. Nobody is in the building |
| Monday 9 November, 01:50 | `kp-admin` signs in on the backup server |
| 02:10 | All backup jobs are switched off |
| 02:14 to 02:31 | The 14 copies are deleted, one by one |
| 03:05 | The first files are locked, on the controller in hall 1 |
| 05:40 | The last server is finished |
| 06:00 | The early shift arrives |
| 06:20 | Narayani calls |

### The war room

Mail and chat of the company are down, and nobody knows who's listening there. So they use a new group on private phones.

```plaintext
kagaz-emergency (private phones)                    Monday, 9 November

narayani    06:31  my production head wants to wipe everything and start again
ratnakar    06:32  please don't. 06:32 by the right clock
somnath     06:33  278 machines in one night. that's a super weapon
padmaja     06:34  or one account
narayani    06:36  the note has a clock. 72 hours, then the price doubles
damayanti   06:37  that clock is theirs. yours says 21 days
trivikram   06:40  who knows the password of kp-admin?
narayani    06:41  three people. and a sticker in the server room
trivikram   06:41  ...
kalindi     06:44  may I ask, please: does anything still print?
narayani    06:47  hall 2 is old. it has no network. we put the plates in by hand
kalindi     06:48  that's the best news today
ratnakar    06:50  write the time on everything you do. on paper
narayani    06:52  the computers are down. on what else?
```

### You decide

It's 06:25, just before that chat. People stand in the hall and look at you. You can do one thing first.

- **A.** Switch off and wipe all machines at once, and install everything again, because each lost day costs 90,000 books.
- **B.** Pull the network cables and switch off the wifi, leave the machines on, and use another channel for talking.
- **C.** Write to the address in the note immediately and ask for the price, because their clock of 72 hours is running.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** You destroy the only witnesses. After that, you can't find out how the visitor came in, or what was copied. You'd install new machines behind the same open door.

**B.** This is the best choice. Nothing more can be locked, sent out or steered from outside. A machine that stays on keeps its memory, and there may be traces in it. If you *can't* disconnect a machine, then switch it off: that's also what the guide of the US agency CISA says. The price: also the healthy parts stand still for some hours.

**C.** Perhaps somebody will talk to them later, but not now, and not you. At 06:25 you don't know what's broken, what's left, or what the law says. A hurried first message only tells them how afraid you are.

</details>

## 4 · Following the tracks

By 09:00, all cables lie on the floor. Each has a paper label with a time. Ratnakar is almost happy.

### Step 1 · Draw the night on one line

The locked files themselves are useful. Each one has a time of change. Padmaja connects one server to a separate laptop, read-only, and counts files by time and place.

```plaintext
first locked file per machine (clocks checked, all correct)

03:05:12   hall1-controller        (the big machine, updated on Friday)
03:06:40   file-01                 (print files)
03:06:58   file-02                 (office)
03:07:15   backup-01               (only the empty folders)
  ...      34 more servers and 240 PCs
05:40:03   hr-01                   last
account on every machine:  kp-admin
```

- 278 machines, but only **one** account. It isn't a super weapon. It's a master key.
- The machines did what their administrator said, as they do with a normal update.

### Step 2 · Ask the backup server who was there

The backup server keeps its own list of actions. This query, in KQL, shows everything that touched jobs or copies during that night. The log keeps UTC, and the table shows Indian time.

```kusto
BackupAudit
| where TimeGenerated between (datetime(2026-11-08 20:00) .. datetime(2026-11-09 06:00))
| where Action in ("SignIn", "DisableJob", "DeleteCopy")
| summarize Count = count(), First = min(TimeGenerated), Last = max(TimeGenerated)
    by Account, Action
| order by First asc
```

| Account | Action | Count | First | Last |
|---|---|---|---|---|
| kp-admin | SignIn | 1 | 01:50 | 01:50 |
| kp-admin | DisableJob | 6 | 02:10 | 02:12 |
| kp-admin | DeleteCopy | 14 | 02:14 | 02:31 |

"One sign-in," says Trivikram. "Then 14 copies in 17 minutes. No second question. No second person."

And the report at 06:00? It counted failed jobs. There were none, because there were no jobs any more. So: *Status: OK.*

This step is so common that the catalogue ATT&CK has a name for it: Inhibit System Recovery, T1490.

### Step 3 · Look for the first trace, not for the last one

When did the visitor come in? This matters a lot. A copy that's younger than the first visit could bring the visitor back.

The remote access box has kept its own log. The team looks for sign-ins that no member of staff can explain.

```sql
SELECT min(signed_in_at) AS first_visit,
       max(signed_in_at) AS last_visit,
       count(*)          AS visits
FROM   remote_access_log
WHERE  account = 'kp-admin'
  AND  explained_by_staff = FALSE;
```

The answer: first visit on 21 October, 22:40, last one on 9 November, and 23 visits. That's 19 days before the locked files. The maker of the box had offered an update for a known hole since September. It wasn't installed.

Ratnakar draws a line on the floor with chalk. "Here's the first visit. And here are your 14 nightly copies." He puts down 14 plates of cardboard. All of them lie on the *right* side of the line. "Even if they were still here: **each one was made while the visitor was in the house.** You couldn't trust any of them without a long check."

### Step 4 · Ask who has a copy that the network doesn't know

"Is there anything that hangs on no cable?" asks Padmaja. "A disk in a drawer? An old laptop?"

People shake their heads. Then an elderly colleague from the plate room raises her hand. She has worked here for 31 years. She goes to her locker and comes back with a round tin. On the lid is a picture of butter biscuits.

Everybody looks hopeful. It's nearly noon.

She opens it. Buttons, needles, a measuring tape. Under the measuring tape lies a disk, in a small bag against dust.

"The network was slow in 2010," she says. "So I began to copy the files of the open titles for myself. Every few weeks. The last time was Friday, 16 October."

Ratnakar walks along the chalk line. 16 October lies five days *left* of it.

"And do you know if it works?" asks Damayanti softly.

The lady looks at her as if the question were strange. "I always open one book and look at a page. Otherwise, how would I know?"

Nobody says a word. She's the only person in the company who has ever tested a restore.

Padmaja doesn't plug it in anywhere yet. First, she makes two copies on a clean laptop, read-only. There's only one.

Then they count. 214 titles are still to be printed. For 71 of them, metal plates already stand on the shelf in hall 2. The disk has 131 more. For the last 12, the school boards have proof copies. And 71 + 131 + 12 = **214**.

### Red herring: "The machine supplier was the last one in"

The locking began at 03:05 on the controller in hall 1. On Friday evening, somebody from outside had worked on exactly this controller: the maker of the machine. It was the last connection before the holiday. Suppliers are a common way in. So Ratnakar asks for three facts.

- The supplier's account worked only on this one controller, and its session ended on Friday at 17:40.
- The locking used `kp-admin`. The supplier never had this account.
- The first strange visit was on 21 October. That's 16 days *before* the update.

Why did hall 1 come first, then? This controller is the one machine that nobody ever switches off. The visitor had used it as a starting place since 23 October, as old traces on its disk show. **Ruled out.** The supplier gets a friendly call, and a request to check their own side too.

The *last* strange thing before a disaster catches the eye. The *first* one tells you the cause.

### The root cause

**The backups trusted the same administrator account as everything else. And nobody had ever tried a full restore.**

- The *trigger* was an old remote access box with a known hole. Next time, it could be a mail or a stolen password.
- The *amount* of damage came from one account with power over 278 machines, and over the copies.
- The untested plan hid it. A single real restore test would have asked: who may delete this, and why does it take so long?
- What saved the books was a disk in a biscuit tin. A colleague from the plate room made her own copies, unplugged them, and *checked* them.

Nobody here was careless. The IT man had built everything alone, and he had asked twice for a second person. On Tuesday, he gets off the train and wants to apologise. Narayani doesn't let him. "I sent the card," she says.

## 5 · The repair

Hall 2 begins to print on Tuesday morning. It's loud, old and beautiful. Now the team knows how much time there is.

### Phase A · Stop the harm

These things happen on the first two days, in this order.

| Action | Side effect |
|---|---|
| Isolate everything: cables out, wifi off, remote access box off | The healthy parts stand still too |
| Talk on another channel, and keep a time list on paper | Slower, and somebody must write |
| Save traces from six machines before anybody cleans them | Two people are busy for a day |
| Call the insurer, the police and the legal team. Which duty has which deadline? Rules differ by country | Many calls, and no quick answers |
| Tell all 260 people at noon what's known, and what isn't | Worry. The salary lists were in the 90 GB, so they have a right to know |
| Tell the four school boards: "We're late in some titles. Here's our plan, and the next news comes tomorrow at five" | Hard calls. But they hear it from Narayani first |
| Block `kp-admin` everywhere, for ever | Everything that used it stops. That's now a useful list |

### The decision about paying

On Monday afternoon, Narayani sits at a table with her finance head, a lawyer, the insurer, Ratnakar and Damayanti. They don't ask "Are we brave?". They go through a list.

| Question | What they knew on Monday |
|---|---|
| May we pay at all? | The legal team must check: sanctions and rules differ by country |
| Can we work without the key? | Yes for printing: 214 of 214 titles found |
| How long would a restore take, and how long a key? | Both need days. Unlocking is slow too, and it may fail for some files |
| Does paying bring back the 90 GB? | No. Nobody can prove that a copy was deleted |
| Is there a free tool for this kind? | Not today. Ask the police, and look at the project No More Ransom |
| Who decides, and who signs? | Narayani, in writing, with the reasons |

Kagaz Press decides not to pay, because it can print without the key. Another company may decide differently, and this isn't legal advice. In the data of Verizon for 2026, 69% of the victims didn't pay.

### Phase B · Close the door for good

The team doesn't repair the old network. It builds a clean one next to it, and moves in piece by piece.

**1. Bring things back in the right order.**

What do we need to print a book? Not the mail. The chart sorts the systems by two questions.

```mermaid
quadrantChart
  title What comes back first
  x-axis "Quick to rebuild" --> "Slow to rebuild"
  y-axis "Not needed to print" --> "Needed to print"
  quadrant-1 "Start now, it takes time"
  quadrant-2 "First"
  quadrant-3 "Later"
  quadrant-4 "Last"
  "Accounts": [0.35, 0.95]
  "Network and clocks": [0.15, 0.85]
  "Plate room": [0.4, 0.75]
  "Print files": [0.7, 0.8]
  "Delivery lists": [0.2, 0.62]
  "Mail": [0.3, 0.35]
  "Finance": [0.75, 0.4]
  "Old archive": [0.9, 0.1]
```

**Identity comes first**, because every other system asks: "Who are you?" If the old directory comes back with the visitor's accounts inside, you've restored the visitor too. So the team builds a new directory, by hand, with 60 people first.

Maersk learned in 2017 how much depends on it. As Wired tells it, only one of its domain controllers survived the NotPetya attack. A power cut in Ghana had taken it offline in time.

**2. Do the sum for the time.**

How long may the plate room be down? The start of school gives the answer.

- 1,100,000 books at 90,000 a day need 12.2 days.
- Binding and delivery take 3 days, and all books must be in the schools on 27 November. So 24 November is the last printing day.
- Hall 2 can start on 10 November. Its plates are enough for 310,000 books, or almost 7 days.

This program finds the last possible day for hall 1.

```python
from datetime import date, timedelta

def last_print_day(hall1_from, books=1_100_000, per_hall=45_000, start=date(2026, 11, 10)):
    day = start
    while True:
        books -= per_hall + (per_hall if day >= hall1_from else 0)
        if books <= 0:
            return day
        day += timedelta(days=1)

for d in (13, 14, 15, 16):
    end = last_print_day(date(2026, 11, d))
    print(f"hall 1 from {d} Nov: finished on {end:%d %b}", "ok" if end <= date(2026, 11, 24) else "too late")

def copy_hours(terabytes, mb_per_second=110):
    return round(terabytes * 1_000_000 / mb_per_second / 3600, 1)

print("copy 22 TB:", copy_hours(22), "hours,  copy 3 TB:", copy_hours(3), "hours")
```

If hall 1 starts on the 13th, 14th or 15th, the answer is "ok". On the 16th, it's "too late". So the RTO for the plate room is **six days**, counted from the 9th. That's a number with a reason.

The second part explains why "4 hours" was a wish. A normal cable of 1 gigabit carries about 110 MB a second. All 22 TB would need 55.6 hours, only for copying. The 3 TB for printing need 7.6 hours.

**3. Split the power of the administrator.**

One account for everything becomes three levels. An account of one level can't sign in on another.

| Level | What it controls | Who | How they sign in |
|---|---|---|---|
| 0 | Directory, backups, firewall | 2 people, separate accounts | Passkey, from a special laptop only |
| 1 | Servers | 3 people, separate accounts | Passkey, for a limited time |
| 2 | PCs and help desk | 4 people, separate accounts | Passkey |
| None | Daily work: mail, web, documents | Everybody, also administrators | Normal account without any admin rights |

Why so strict? A visitor often starts on one PC. If an account of level 0 has signed in there, it can be stolen from there.

**4. Make one copy that nobody can delete.**

The far copy goes to a vault in another tenant, with its own accounts. This Bicep file switches on the lock. Look at the word `Unlocked`.

```bicep
// backup-vault.bicep: check the current API version before you use it
param location string = resourceGroup().location

resource vault 'Microsoft.RecoveryServices/vaults@2024-04-01' = {
  name: 'rsv-kagaz-far'
  location: location
  sku: { name: 'RS0', tier: 'Standard' }
  properties: {
    publicNetworkAccess: 'Disabled'                 // then you need a private endpoint
    securitySettings: {
      immutabilitySettings: { state: 'Unlocked' }   // test first, then 'Locked'
    }
  }
}
```

- `Unlocked` already refuses to delete copies early, but an administrator can still switch it off. It's for the test weeks.
- `Locked` can't be undone by anybody. The 30 days stand in the backup policy, not in this file. Choose them carefully, because you pay for each one.
- This vault doesn't fetch by itself. A small backup server, in its own room of the network, fetches from the servers and sends on to the vault. Only this machine holds the key.
- Once a week, a second copy goes to an encrypted disk in a safe. That's the grown-up version of the biscuit tin.

**5. Put doors into the network.**

Before, each PC could reach each of the 278 machines. Now there are five rooms with doors, and everything that isn't on the list is closed.

```yaml
# network/doors.yaml: from -> to, only these. Everything else is refused.
- { from: office,   to: file-servers, port: 443,  why: open and save documents }
- { from: plates,   to: print-files,  port: 443,  why: read pages }
- { from: plates,   to: hall-1,       port: 9100, why: send plates to the machine }
- { from: backup,   to: servers,      port: 443,  why: the backup side fetches, nobody pushes }
- { from: backup,   to: vault,        port: 443,  why: send copies on }
- { from: supplier, to: hall-1,       port: 443,  why: updates, opened for 2 hours on request }
```

The fourth line is a small trick. The backup side *fetches* the data. So no server needs a key for the backup side.

**6. Test the restore with a stopwatch.**

A restore test needs three answers. Is everything there? Is it unchanged? Was it quick enough? This program answers them. It runs after each test, and each night for one random file.

```python
import hashlib

def checksum(data):
    return hashlib.sha256(data).hexdigest()

def restore_report(expected, restored, hours, rto_hours):
    missing = sorted(set(expected) - set(restored))
    changed = sorted(n for n in restored if n in expected and checksum(restored[n]) != expected[n])
    good = not missing and not changed and hours <= rto_hours
    return {"good": good, "missing": missing, "changed": changed, "hours": hours}

originals = {"maths-5.pdf": b"pages of maths", "hindi-3.pdf": b"pages of hindi"}
expected = {name: checksum(data) for name, data in originals.items()}   # kept in the vault

print(restore_report(expected, dict(originals), hours=11, rto_hours=24))
broken = {"maths-5.pdf": b"something else"}
print(restore_report(expected, broken, hours=19, rto_hours=24))
```

The first line says `'good': True`. The second one finds the missing book and the changed one.

**7. Notice it before the files are locked.**

Between the sign-in at 01:50 and the first locked file at 03:05 lay **75 minutes**. In [Case 10](#lock-c10), we saw what a good alarm needs. This one has a first action: "Block the account, and cut the network of the servers. You may do this alone."

```kusto
BackupAudit
| where TimeGenerated > ago(15m)                // runs every 5 minutes, because lines can arrive late
| where Action in ("DisableJob", "DeleteCopy", "ChangeRetention")
| where Account !in ("vault-lifecycle")          // the normal cleaning of old copies
| project TimeGenerated, Account, Action, Target
```

On a normal day, this rings zero times. So each time is worth a phone call.

> **Wait, why this?** Narayani asks: *"Why don't we just put everything into a cloud service? Then somebody else has to worry."*
>
> **Reasons and costs** (Padmaja, who has just switched off 11 old servers, singing):
> - A cloud service protects you against broken disks and floods. It does what your administrator says, and a thief can be your administrator.
> - Deleted files often stay for some weeks. Look up how long, and try it.
> - *When a cloud service alone is right:* small teams with standard tools, and an export that you've tested.
> - *When it isn't:* large machines, a lot of data, or work that must go on without internet.

### The design after

These are the new rooms.

```mermaid
flowchart LR
  subgraph work["Daily work"]
    pc["Office PCs<br/>no admin rights"]
    plates["Plate room"]
  end
  subgraph core["Servers"]
    files["Print files"]
    id["New directory<br/>level 0"]
  end
  subgraph far["Backup side, own admins"]
    bak["Backup server<br/>own room"]
    vault["Vault, other tenant<br/>30 days locked"]
  end
  safe["Safe<br/>weekly disk"]
  pc --> files
  plates --> files
  pc --> id
  bak -- "fetches" --> files
  bak --> vault
  bak --> safe
```

There's no arrow from the servers to the backup side. That's the whole idea in one missing arrow.

### Did it work?

Hall 1 starts again on Saturday, 14 November. The last book is printed on 24 November, and the last lorry arrives on the 27th. Then the team plays the disaster on purpose, three times, with written permission and with the machines of the test room.

| Measure | Before | After |
|---|---|---|
| Copies that survive a stolen administrator | 0 official ones, and a biscuit tin | 2 |
| Restore time for printing | "4 hours" on paper, 5 days in truth | 19, then 14, then **11 hours**, measured |
| Titles lost | Feared: 214 | 0. In 38 titles, corrections were done again by hand |
| Machines that one account can open | All 278 | The servers only, and no backup |
| Time to notice that somebody touches the backups | Never | 4 minutes in the test |

And what got worse?

- **Administrators carry two laptops.** They sigh.
- **Storage costs about 40% more.** Copies can't be deleted early, even when somebody backs up the wrong 2 TB.
- **The machine supplier must call first.** An update now needs an appointment. Once, hall 1 waited for 90 minutes.
- **The 90 GB are gone for ever.** No backup brings that back. Kagaz Press now deletes salary lists after the time that the law asks for, and not after "some day".

## 6 · Same trick, five other places

Each of these places can lose its files in one night. In one of them, a copy that nobody can delete is the wrong answer.

### Scenario 1 · Dairy: the machine that remembers the recipe

A dairy fills 80,000 bottles a day. Its 26 controllers hold programs that were adjusted over ten years. The office has good backups. Nobody has ever copied the controllers.

Without the office, the dairy can write orders on paper. Without the controllers, milk goes sour.

So the first copy goes to the *machines*: programs, settings and a list of versions, after each change, on an offline disk. A door separates the office from the production network. And there's a spare controller on a shelf, because a copy needs something to run on.

Watch the test. You can't stop a dairy to try a restore. But you can restore on the spare controller, with water in place of milk.

### Scenario 2 · Game studio: 40 terabytes of dragons

A game studio has 40 TB of drawings, sounds and code, and 120 people who change it every hour. The release is in ten weeks.

A nightly copy means an RPO of one day. That's up to 120 lost working days in one night.

So the studio sorts its data. Work in progress is copied every hour to a store that keeps old versions. Finished art goes once to an unchangeable store. Test builds aren't copied, because a machine can make them again.

Watch the restore time. 40 TB at 110 MB a second need about 101 hours. So the studio also writes down which 2 TB the next release needs, and tests only those.

### Scenario 3 · Science: too much to copy

A climate institute stores 900 TB of measurements and models. A full second copy costs more than two scientists a year.

Here the first question isn't "How do we back it up?" but "What can never be made again?" Measurements of last Tuesday can't. Results of a model can, if you have the program, the settings and the input.

So 60 TB of raw measurements get two extra copies, one of them on tape in another town. For the rest, the *recipe* is protected: code, settings and a list of checksums.

Watch the shared account of the computing cluster. Forty visiting researchers know it, and it may delete everything. Better: everybody reads, each person writes in one folder, and deleting waits a week.

### Scenario 4 · Health diary app: the copy that must forget

A small company runs an app in which 300,000 people write about sleep, mood and medicine. After reading about ransomware, somebody proposes: "Every copy is locked for seven years!"

That's the wrong guard. People have a right to ask for deletion in many countries. With a seven-year lock, the company can't keep its promise. And if a copy leaks, it leaks seven years of private thoughts.

The better choice: lock copies for a *short* time, such as 30 days. That's longer than most teams need to notice an attack. Give each person's data its own key, and destroy the key, and its copies, when they leave. Then old copies can't be read any more.

Watch the keys. If they're lost, everything is lost. And ask your legal team before you choose the number of days.

### Scenario 5 · City library: the provider is hit

A city library rents its whole system from a provider: catalogue, loans, membership. One morning, the provider is locked, and 200 libraries stand still.

The library's own backups are no help, because there are none. "The provider does that," says the contract.

The guard is an **exit copy**. Once a week, the library exports its catalogue and open loans in a simple format, and keeps them itself. On a bad day, it can lend books with paper and a list on a laptop.

Ask three questions before you sign. How quickly are we told? How long did your last full restore take? Can we get our data in a form that others can read?

## 7 · A new key on the board

**Monday, 30 November 2026, the first day of school. Tala Chabi, late afternoon.**

Narayani Deshpande has brought a maths book for class 5. It still smells of ink. "Number 1,100,000," she says. "There's a mistake on page 44."

She has also brought a tin with a picture of butter biscuits on the lid.

"Is that...?" asks Padmaja.

"Open it."

Padmaja opens it, very carefully. Inside are butter biscuits. There's one second of silence, and then everybody shouts, because nobody in this room has ever seen that before.

"She's still got the other one," says Narayani. "With the buttons. The disk is in the safe now, and it's encrypted. And her job has a new line: *she tests the restore*. Every quarter. With a stopwatch, and with tea."

Somnath turns to a new page in the red notebook. *Case 11. My guess: a super weapon. Real answer: one key for everything, also for the spare key.*

He writes the label for the board: ***"We have backups."*** Trivikram looks for a fitting key. He chooses two that are exactly the same, on one ring, and hangs them up together.

"The spare key was on the same ring," he says. "Of course."

They drive Narayani to the station. On the way back, they stop at the river. High above the water, there's a new cable. A single empty cabin hangs in the evening light and moves a little in the wind.

Damayanti's phone buzzes. *Good evening. I'm building a ropeway. We open in less than three weeks, and I've just got a list with 34 security problems. I hear you ask only one question. Indumati Hegde, Udan Khatola.*

"Which question does she mean?" asks Somnath.

"You know it," says Damayanti.

**→ Next: [Case 12 · The man with four glasses of tea](#lock-c12)**

## Which guard, when

Find your own situation on the left.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| All servers trust one admin account | Levels with separate accounts and passkeys | A separate account for the backup server, today | A longer password for the same account |
| Backups on a server in the same network | A far copy with a time lock, in another tenant | An encrypted disk that you unplug each week | More copies on the same server |
| Nobody has tried a restore | A full test each quarter, with a stopwatch | One random file each day, one server each month | A green report |
| A box that faces the internet | Quick updates, or switch it off | A weekly list of versions and known holes | A firewall in front of it |
| Files are being locked right now | Cut the network, keep machines on, use another channel | Switch off what you can't disconnect | Wiping, before traces are saved |
| Your data lies with a provider | An export that you've tested, and questions in the contract | A monthly export of the important lists | "They do backups" |

The three layers in one line each:

- **Stop:** no account opens everything, and nothing with a known hole faces the internet.
- **Notice:** any hand on the backup jobs rings at once.
- **Limit:** doors in the network, one copy out of reach, and a restore that you've practised.

## Use it in your own project

This list for Monday begins with one file.

- [ ] Restore one important file from last week. Write down how many minutes it took.
- [ ] Ask: which accounts can delete our backups? Do the same accounts manage our servers?
- [ ] Do the sum: terabytes, divided by the speed of your line. Compare it with your plan.
- [ ] Write down the five systems that you need first, in the right order.
- [ ] Print the emergency plan and the phone numbers.
- [ ] Play an hour at a table: "It's 6 a.m., and all files are locked." CISA offers free packages for this.

Here's the decision record, ready to copy.

```markdown
# ADR 011: Backups that survive our own administrator

## Context
- One account could manage all servers and delete all backups.
- 14 copies were deleted in 17 minutes. A full restore had never been tried.
- To print in time, the plate room must be back within 6 days.

## Decision
- Three levels of admin accounts. Backups are level 0, in another tenant.
- 3 copies, 2 kinds of storage, 1 elsewhere, 1 locked for 30 days, 0 errors in the test.
- The backup side fetches. No server holds a key for the backup side.
- A restore of the printing systems every quarter, target 24 hours, measured.
- Any change to backup jobs or copies calls the person on duty.

## Consequences
- Good: a stolen admin account can't take our last copy.
- Bad: about 40% more storage. Mistakes stay in the copies for 30 days.

## When we look again
- The measured time goes over 24 hours, or data grows by half.
- New rules about keeping or deleting personal data.
```

This automatic check runs every night. It asks two questions about the *accounts*, not about the files.

```python
def backup_risks(can_delete_backups, server_admins, days_since_restore_test, days_locked):
    risks = []
    both = sorted(can_delete_backups & server_admins)
    if both:
        risks.append(f"same account manages servers and backups: {both}")
    if days_since_restore_test > 100:
        risks.append(f"last full restore test was {days_since_restore_test} days ago")
    if days_locked < 21:
        risks.append(f"copies are locked for {days_locked} days, visitors may stay longer")
    return risks

print("before:", backup_risks({"kp-admin"}, {"kp-admin"}, 9999, 0))
print("after: ", backup_risks({"vault-1", "vault-2"}, {"srv-a", "srv-b", "srv-c"}, 2, 30))
```

"Before" lists three risks, and "after" is an empty list. In the real check, the names come from the directory and the vault.

These tools can help. Check the current docs, because products change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Copy with a time lock | Azure Backup with an immutable vault, immutable blob storage | restic to a store with object lock | An encrypted disk that somebody unplugs |
| Two people for a dangerous change | Multi-user authorization for Azure Backup | An approval step in your pipeline | Two halves of a password |
| Admin rights for a limited time | Entra Privileged Identity Management | Teleport and similar tools | Separate accounts, and a paper list |
| Known holes | Defender for Cloud | OpenVAS, on your own systems only | A monthly list of versions |

## In plain English

A careful family has a spare key. It hangs on a nail in the hall, next to the first key. When the first key gets lost, everybody praises the nail.

Then one night, somebody comes into the house. Now both keys are gone, together. The nail was a good place for a *forgetful* family. It was no place for a visitor.

So the family gives a spare key to the aunt in the next village. The visitor doesn't know her. Once a year, they visit her and try the key in the lock at home. The first time, it was the key of the old door.

**Where this example does not fit.** A key is small, and the aunt's trip takes an hour. A company is large, and its trip may take 55 hours. So you must do the sum too, and decide what comes back first.

## How to use this in an interview

These sentences show that you've thought about the bad day.

- "I ask who can delete the backups. If it's the same account that runs the servers, we don't have a backup yet."
- "In the first hour, I isolate, I keep the machines on, and I move the talk to another channel."
- "Identity comes back first, and clean. Otherwise I restore the visitor too."
- "RTO comes from the business. Then I measure the restore, because the speed of the line sets the limit."
- "A restore doesn't help against copied data. So we also keep less, and we prepare the talk with the people concerned."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We have backups every night" | "We restored everything in 11 hours last month. Here's what was missing" |
| "We'd restore from yesterday" | "First I find the first visit. Copies made after it need a check" |
| "We'd never pay" | "It's a decision with legal, police and insurer. We've prepared the questions, and we can work without the key" |
| "Replication protects us" | "It copies the damage in seconds. It helps against broken hardware" |

**Follow-up question:** *"You have a locked copy, but the visitor was inside for 40 days, and copies are kept for 30. What now?"*

A good answer: I separate data and systems. The *systems* I build new, from clean installation files and code, not from a copy. The *data*, such as documents and tables, I take from the newest good copy, and I check it in a closed room before it goes back. Afterwards I'd ask if a few older copies, one a month, are worth their price.

## Check your understanding

Eight questions, and some of them have a stopwatch.

1. Why are 14 copies on one backup server not 14 times as safe as one?

<details><summary>Answer</summary>

They share the same dangers: one server, one room, one network and one administrator account. Safety comes from copies with *different* weak points.

</details>

2. It's 6 a.m. Files on your servers are being locked, one after the other. What would you do first, and why?

<details><summary>Answer</summary>

Cut the network, for servers and wifi, and leave the machines on. This stops the spread and the control from outside, and it saves traces in memory. Only switch off machines that you can't disconnect. Then talk on a channel that doesn't run on your own systems.

</details>

3. Your restore plan says "4 hours" for 10 TB. The line carries 110 MB a second. What do you say?

<details><summary>Answer</summary>

10 TB are 10,000,000 MB. Divided by 110, that's about 90,900 seconds, or 25 hours, only for copying. So the plan can't be right. Find a faster way, or decide which small part comes first.

</details>

4. The IT team wants to restore the mail first, because everybody asks for it. What would you do first, and why?

<details><summary>Answer</summary>

Bring back identity first, in a clean form, together with network and clocks. Every other system asks the directory who somebody is. After that comes whatever earns money or keeps a promise. People can write to each other on another channel.

</details>

5. The visitor came in on 21 October. You find copies from 16 October and from 30 October. Which one do you prefer?

<details><summary>Answer</summary>

The one from 16 October is older than the first known visit, so it's the safer start. But check it too, because you may have missed an earlier visit. You can take single documents from the newer copy, after a check in a closed room.

</details>

6. What's the danger of setting an immutable vault to `Locked` on the first day?

<details><summary>Answer</summary>

Nobody can undo it. If the number of days is wrong, or if a job copies far too much, you pay until the time is over. Personal data also can't be deleted early. So test it unlocked first, choose the days with the legal team, and then lock it.

</details>

7. A colleague clicked on a strange file and calls you, very upset, five minutes later. What would you do first, and why?

<details><summary>Answer</summary>

Thank them, and ask them to take the PC off the network, but to leave it on. If the first reaction is anger, the next person will wait until the evening.

</details>

8. Why does the backup side fetch the data, and why don't the servers push it?

<details><summary>Answer</summary>

If servers push, each server holds a key for the backup side. A visitor on a server could use this key. If the backup side fetches, the servers know nothing about it. The price: it needs a read account on the servers, and this account must be guarded well.

</details>

## Key takeaways

- **"We have backups" is a hope. "We restored in 11 hours" is a fact.**
- **No account may run the servers and delete the copies.** Give the backups their own administrators, in another place.
- **Keep one copy that nobody can change or reach.** Offline, or locked for a time.
- **First hour: isolate, keep machines on, use another channel, write down the time.**
- **Identity comes back first, and clean.** Then the few systems that keep your promise.
- **The RTO comes from the business, and the sum tells you if it's possible.**
- **Prepare the question of paying on a quiet day,** with legal, insurer and police.

## What next?

Go on with the story, or go deeper into one part:

- The last case: [The man with four glasses of tea](#lock-c12)
- [RPO and RTO, slowly](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything)
- [Practising a disaster, with a runbook](#az-bcdr/h-dr-drills-and-runbooks)
- [The first 15 minutes of an incident](#sre-incident-command/h-the-first-15-minutes)
- [Rights only for a limited time](#sec-zero-trust/h-just-in-time-access-and-pim)
- [The map of all cases](#lock-story)

Two questions for your team:

1. If all our files had a new ending tomorrow at six, what would still work, and who'd know it?
2. Who in our company is the lady with the biscuit tin, and have we ever thanked her?

## Sources

- CISA StopRansomware guide: https://www.cisa.gov/stopransomware/ransomware-guide
- Verizon DBIR 2026, news page: https://www.verizon.com/about/news/breach-industry-wide-dbir-finds
- Verizon DBIR 2026, summary by Help Net Security: https://helpnetsecurity.com/2026/05/20/verizon-2026-dbir-findings
- Wired on Maersk and NotPetya: https://www.wired.com/story/notpetya-cyberattack-ukraine-russia-code-crashed-the-world/
- MITRE ATT&CK, Inhibit System Recovery: https://attack.mitre.org/techniques/T1490/
- NIST SP 800-61 Rev. 3, incident response: https://csrc.nist.gov/pubs/sp/800/61/r3/final
- NIST SP 800-184, guide for recovering from an incident: https://csrc.nist.gov/pubs/sp/800/184/final
- Azure Backup, immutable vault: https://learn.microsoft.com/en-us/azure/backup/backup-azure-immutable-vault-concept
- Azure Backup, multi-user authorization: https://learn.microsoft.com/en-us/azure/backup/multi-user-authorization-concept
- Microsoft, enterprise access model (levels of admin accounts): https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-access-model
- No More Ransom, free tools by police and companies: https://www.nomoreransom.org/
- CISA tabletop exercise packages: https://www.cisa.gov/cisa-tabletop-exercises-packages
