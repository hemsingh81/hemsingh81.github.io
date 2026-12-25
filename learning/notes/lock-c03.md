---
title: Dhaga Exports · Case 3 · The invoice with the right logo
track: The Security Case Files
date: 2026-12-23
summary: Three invoices are correct to the last rupee, and all three are paid on time. Only the supplier has never seen the money. Two tins and a red thread help to explain why.
guess: A
decide: B
---

This case has no broken program and no stolen password at the client. Everything is correct: the logo, the amounts, the mail address, even the answer to a careful question. Still, 6 million rupees go to the wrong bank account. You'll learn what mail checks can do, what they can't do, and why the best guard here is a normal phone call.

## Learning objectives

After reading this page, you'll be able to:

- Explain what SPF, DKIM and DMARC prove, and why a real mail can still carry a false message.
- Design a change of bank details that one mailbox alone can't push through.
- Build that rule into the program and the database, and not only into a manual.
- Handle voices and faces that may be copied, without mistrusting your colleagues.
- Lead the first hour after a wrong payment.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Dhaga Exports has bought dyed yarn from the same supplier for 11 years. One day, a mail asks for payments to a new bank account. A careful colleague at Dhaga asks back: is that right? The answer comes after 25 minutes: yes. So three invoices are paid to the new account.

But a visitor has been sitting in the *supplier's* mailbox for two weeks. The mail was real, and so was its address. The visitor wrote the request, and also the answer.

**The change was confirmed over the same channel that had asked for it.**

The repair: call back on a number that you already knew. Let two people decide. Build both into the payment program. And if it happens, call the bank before anything else.

This card sums up the case.

| Card | The borrowed mailbox |
|---|---|
| The trick | Somebody reads along in a real mailbox, waits for an invoice, and sends new bank details at the right moment |
| What was trusted | "It comes from the right address, and they confirmed it" |
| Who should have checked | A second person, over a second channel, with a contact that was known before |
| First sign in the logs | New bank details for an old supplier, shortly before a payment |
| Guard that stops it | A call back to a known number before any bank details change |
| Guard that notices it | An alert for a payment to an account that's new, and a message to the old contact |
| Guard that limits the damage | A waiting time, a limit for first payments, and a fast call to the bank |
| Cheapest first step | One sentence on the wall: we never change bank details because of a mail |
| What the guards can't do | Help if the "known number" was itself changed by mail last week |

> **Related tracks:** [How bank payments move](#fin-payments/h-bank-rails-how-money-moves-without-a-card) · [Matching payments and invoices](#fin-payments/h-reconciliation-proving-the-money-actually-moved) · [Leading an incident](#sre-incident-command) · [Reviews without blame](#sre-postmortems-chaos)

## Words you need

Half of these words are about mail, and half are about money.

| Word | Simple meaning |
|---|---|
| Business email compromise (BEC) | Fraud with a mail that seems to come from a boss, a partner or a supplier |
| Channel | A way to talk: mail, phone, chat, a visit |
| Out of band | Over a *different* channel from the one that brought the request |
| Call-back | You end the contact and call a number that you already had |
| SPF | A public list: which servers may send mail for this domain |
| DKIM | A signature on the mail by a domain. It shows that the signed parts weren't changed |
| DMARC | A rule that connects both with the visible sender, and says what to do if it fails |
| Domain | The name behind the @ sign |
| Look-alike domain | A name that differs in one letter or one dot |
| Supplier master data | The stored facts about a supplier: name, bank account, contact |
| Payment run | The moment when all open payments go to the bank together |
| Recall | A request to the bank to bring a payment back or to stop it |

## 1 · The call

**Wednesday, 25 March 2026, 10:28. Tala Chabi, Lucknow.**

The woman who comes running up the stairs has two empty tins in her hand. A red thread hangs between them.

"Linda," she says. "Finance head at Dhaga Exports. We're only two streets from here. My phone is busy with the bank's music, so I *ran*."

"And the tins?" asks Rohan.

"Oh. We were packing for the trade fair. It's a telephone for children. We give them away. *Dhaga* means thread, you know." She puts them on the table. "Three payments are gone. Six million rupees."

"When was the last one?" asks Sunita.

"On Monday."

"Then sit down, and keep the bank on the line. What did you trust?"

"Everything was *right*!" says Linda. "That's what I can't understand."

Dhaga sends embroidered cloth from Lucknow to 30 countries. For 11 years, Neel Rang has dyed the yarn. It's a small firm in another town. This morning at 10:02, the owner of Neel Rang called. She was very polite. She was sorry to disturb, but three invoices were still open. She'd written a reminder, too. Was there perhaps a problem?

"I had all three on my screen," says Linda. "Paid. Paid. Paid. To the new account. And she said: which new account?"

She takes a breath. "The mail about the new account had their logo. It had the right invoice numbers. My colleague even *asked back*, because he's careful. And they confirmed it! With a letter!"

"Somebody has painted a copy of their mail address," says Rohan. He's writing quickly. "One letter is different. An artist. In a hoodie."

Gopal holds one of the tins to his ear. "Nobody there," he says. He puts it back between his four glasses, and the red thread falls into the sugar.

Suresh pulls it out. "Ten thirty-six, minus four. Ten thirty-two," he says. "Numbers, please."

| What | Value |
|---|---|
| Suppliers | 420 |
| Changes of bank details | 38 in the last 12 months |
| Payment run | Each Monday at 11:00 |
| Monday 9 March, to the new account | 1,840,000 rupees |
| Monday 16 March | 2,260,000 rupees |
| Monday 23 March | 1,900,000 rupees |
| **Together** | **6,000,000 rupees** |
| Waiting for Monday 30 March | 1,750,000 rupees, to the same account |

**Your guess.** The invoices were right, and somebody even asked back. What went wrong?

- **A.** The change of the bank account was confirmed over the same mailbox that had asked for it, and a stranger sat in that mailbox.
- **B.** The mail came from a look-alike domain with one different letter, and neither the mail filter nor the careful colleague saw it.
- **C.** A stranger got into Dhaga's payment program with a colleague's password, and changed the supplier's account in there.

## 2 · How it should work

A payment to a supplier needs three things to be true. The goods came. The amount is right. And the account belongs to the supplier. Dhaga checks the first two very well.

```mermaid
flowchart TD
  supplier["Supplier<br/>Neel Rang"]
  mail["Mail"]
  clerk["Accounts team"]
  match["Check<br/>order, delivery, amount"]
  master["Supplier master data<br/>name, account, phone"]
  run["Payment run<br/>Monday 11.00"]
  bank["Bank"]
  supplier -- "invoice" --> mail
  supplier -- "new bank details" --> mail
  mail --> clerk
  clerk --> match
  clerk -- "types it in" --> master
  match --> run
  master --> run
  run --> bank
```

- **The invoice** is compared with the order and the delivery. A wrong amount is found on the same day.
- **The master data** say where the money goes. Look at the arrow that leads there. It comes from a mail, and passes no check at all.

Mail has its own checks. The table shows what each one proves, and what it doesn't.

| Check | What it really proves | What it doesn't prove |
|---|---|---|
| SPF | This server may send for this technical sender domain | That the *visible* sender is the same |
| DKIM | This domain has signed the mail, and the signed parts are unchanged | That the person is honest, or who's at the keyboard |
| DMARC | The visible sender domain matches SPF or DKIM, and here's what to do if not | Anything about look-alike names or a taken-over mailbox |

DMARC is useful. It makes it hard to send mail in the name of *your* domain. Since February 2024, Gmail asks everybody who sends more than 5,000 messages a day for all three. But the newest DMARC standard, RFC 9989 from May 2026, says it openly: similar-looking domains and tricks with the display name aren't covered.

### One request, step by step

This is how a change of bank details works when it's done well.

```mermaid
sequenceDiagram
  participant S as Supplier
  participant A as Colleague A
  participant P as Payment program
  participant B as Colleague B
  S->>A: Mail, we have a new account
  A->>P: Enter it as a proposal
  P-->>A: Shows the phone number from the contract
  A->>S: Calls this number
  S-->>A: Reads the new account aloud
  A->>P: Spoken with, number called, time
  P->>B: Please check this change
  B->>P: Released
  P->>S: Message to all old contacts
  P->>P: Wait 48 hours, then use it
```

1. The mail is only a *wish*. It never changes anything by itself.
2. The number comes from the program or the contract, and never from the mail.
3. The supplier reads the account to you. You don't read it to them, because a tired person just says "yes".
4. The old contacts get a message. If the change is false, somebody there will call.

### Who trusts whom

This table shows Dhaga on Thursday, 5 March.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Mail filter | That the mail really comes from neelrang.example | Yes | SPF, DKIM, DMARC |
| Colleague | That Neel Rang's people write from Neel Rang's mailbox | **No** | He asked, but in the same mailbox |
| Payment program | That typed bank details are right | **No** | One person types and saves |
| Payment run | The master data | **No** | Nobody |
| Neel Rang | That Dhaga's silence means a delay | **No** | They're polite, and they wait |

### Its family

These tricks are relatives. They all want a person to send money willingly.

| Relative | How it works, in one line | What helps most |
|---|---|---|
| Taken-over mailbox | Real mail, real conversation, false message | Call-back |
| Look-alike domain | One letter or dot is different | Mail filter, a mark on outside mail, call-back |
| "The boss is in a meeting" | An urgent, secret request from the top | A rule that's also valid for the boss |
| New salary account | HR gets a mail "from" an employee | Change only in the staff portal, with a passkey |
| Copied voice or face | A call or a video meeting with a copy of somebody you know | Hang up, and call back |

This is big business. The FBI counted about 305,000 cases between October 2013 and December 2023, with 55 billion US dollars of exposed loss.

And copied faces aren't science fiction. The engineering company Arup confirmed such a case in 2024. In Hong Kong, a finance worker joined a video call with copied faces of colleagues, and then sent about 200 million Hong Kong dollars in 15 transfers.

## 3 · The day it went wrong

It was the day after Holi. Half of the office still had green ears.

### Why it looked right

Dhaga had always done it like this. Suppliers change their bank now and then, 38 times in the last year. They write a mail, somebody types it in. It had never gone wrong.

And the colleague was *more* careful than the rule. No rule asked him to check. The mail came in the middle of an old conversation, below a real question about a real delivery. He still asked back. He got a letter on the right paper, with a stamp and a signature. What else should he have done?

### What happened

These are the events as Dhaga saw them.

| Time | Event |
|---|---|
| Thursday 5 March, 11:20 | A mail in a running conversation: Neel Rang has a new bank account |
| 11:41 | The colleague asks back by mail: is that right? |
| 12:06 | The answer: yes, with a letter |
| 14:30 | He changes the account in the program. In the note, he writes "confirmed" |
| Monday 9 March, 11:00 | First payment, 1,840,000 rupees |
| Monday 16 March, 11:00 | Second payment, 2,260,000 rupees |
| Wednesday 18 March | A reminder from Neel Rang. The colleague answers: it's all paid. "Thank you, our mistake," comes back |
| Monday 23 March, 11:00 | Third payment, 1,900,000 rupees |
| Wednesday 25 March, 10:02 | The owner of Neel Rang calls, and says sorry for calling |

### The war room

Linda's phone lies on the table, on loudspeaker. The bank is still playing a flute.

```plaintext
#case-3-dhaga-exports                             Wednesday

suresh       10:34  payment 3 left 47 hours ago. log starts
rohan        10:34  I'll compare the letters in the mail address. one is false!
linda        10:35  my colleague is crying. he thinks it's his fault
sunita       10:35  tell him he's the only one who asked a question at all
linda        10:36  he can write to neel rang and get a statement?
sanjay       10:36  to which address?
linda        10:36  the one we always
linda        10:37  oh no
shweta       10:38  may I ask who's on the phone with the bank, please?
linda        10:38  a flute
suresh       10:39  the money is moving while we type. decide
```

### You decide

It's 10:40. You can do one thing first.

- **A.** Write to the supplier's mailbox and ask for a full written statement, so that the bank gets a complete file and not half a story.
- **B.** Call the emergency number of your bank from the contract, ask to recall and freeze all three payments, and report it at once.
- **C.** Disconnect the mail system and change all passwords at Dhaga, because the visitor may be reading every message right now.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** The visitor reads that mailbox. You'd tell them that you've noticed, and they'd empty the account within minutes. And a complete file isn't needed yet. The bank needs three things: from where, to where, and how much.

**B.** This is the best choice. Stolen money usually moves on quickly, from account to account. Each hour counts, and nothing else on this list gets better by being fast. The FBI also says it: contact your bank at once and ask for a recall. Then report it, because the police and the banks can freeze money together.

**C.** It sounds thorough. But no sign points to Dhaga's own mailboxes yet, and you'd lose the tool that you need to look for traces. It costs hours. The money wouldn't wait for you.

</details>

## 4 · Following the tracks

At 10:43, a second phone reaches the bank's emergency desk. Linda reads three numbers aloud. At 11:55, the bank calls back. The first two payments are gone. Of the third one, 1,240,000 rupees are still in the account, and now they're frozen.

She puts her head on the table, between the tins. Then she sits up again. "How did they do it?"

### Step 1 · Is the mail real?

Rohan has printed the mail address in very big letters. He compares it with an old invoice, letter by letter. Then he does it backwards.

"It's the same," he says. He sounds personally hurt.

So Sanjay opens the hidden part of the mail, the headers. The receiving server writes its results there.

```plaintext
From:                    accounts@neelrang.example
Date:                    Thu, 5 Mar 2026 11:20
In-Reply-To:             a mail from Dhaga, sent on 3 March
Authentication-Results:  mx.dhaga.example;
    spf=pass    smtp.mailfrom=neelrang.example
    dkim=pass   header.d=neelrang.example
    dmarc=pass  header.from=neelrang.example
```

Three times "pass". To see what that means, here's the heart of DMARC in a few lines of Python, with three mails.

```python
def same_firm(a, b):
    """Relaxed comparison. Real tools find the main domain with public rules."""
    return a.split(".")[-2:] == b.split(".")[-2:]

def dmarc(mail):
    spf  = mail["spf"]  == "pass" and same_firm(mail["spf_domain"],  mail["from"])
    dkim = mail["dkim"] == "pass" and same_firm(mail["dkim_domain"], mail["from"])
    return "pass" if spf or dkim else "fail"

mails = {
    "forged sender":     {"from": "neelrang.example", "spf": "pass", "spf_domain": "cheap-server.example",
                          "dkim": "none", "dkim_domain": ""},
    "look-alike domain": {"from": "neel-rang.example", "spf": "pass", "spf_domain": "neel-rang.example",
                          "dkim": "pass", "dkim_domain": "neel-rang.example"},
    "our mail, 5 March": {"from": "neelrang.example", "spf": "pass", "spf_domain": "neelrang.example",
                          "dkim": "pass", "dkim_domain": "neelrang.example"},
}
for name, mail in mails.items():
    print(f"{name:18} {dmarc(mail)}")
```

It prints "fail", "pass" and "pass".

- The forged sender is caught. That's what DMARC is for.
- The look-alike domain passes, because it's a real domain with correct settings. It just belongs to somebody else.
- And our mail passes, because it *is* a mail from Neel Rang's system.

### Step 2 · What did the sender know?

Shweta makes a list of everything that the letter gets right.

| Detail | Where could somebody know it from? |
|---|---|
| Numbers of three open invoices | Only from mails between the two firms |
| The delay of a delivery on 3 March | Only from the last mail |
| That Dhaga pays on Mondays | From two years of mails |
| Logo, paper and stamp | From any old invoice |

"That isn't an artist," says Shweta. "That's a reader."

And look at the times. The question went out at 11:41, and the answer with a letter came at 12:06. That's 25 minutes. "Neel Rang never answers in 25 minutes," says Linda slowly. "They usually need two days."

### Step 3 · Who sits in the mailbox?

Sanjay calls the owner of Neel Rang, on the number from the contract of 2015. She agrees at once that he may look at the settings of her mailbox, together with her small IT partner. In the log of the mail system, they search for new rules.

```kql
OfficeActivity
| where TimeGenerated > ago(60d)
| where Operation in ("New-InboxRule", "Set-InboxRule", "UpdateInboxRules")
| where UserId == "accounts@neelrang.example"
| project TimeGenerated, Operation, ClientIP, Parameters
```

One line comes back. The IT partner reads it aloud.

```plaintext
Thu 19 Feb 03:12   New-InboxRule   198.51.100.23   server network, first seen on this day
   if the sender is in:  dhaga.example
   then:                 mark as read, move to the folder "Old newsletters"
```

- Since 19 February, no mail from Dhaga has reached the owner's eyes. They all lay in a folder that nobody opens.
- So the visitor saw the question at 11:41, and she didn't.
- Her reminder of 18 March was real. Dhaga's answer fell into the folder, and the visitor wrote "thank you".

The same search in Dhaga's own mailboxes finds nothing.

"So we asked, and *they* answered," says Linda.

"You asked the right question," says Sunita. "You asked it at the wrong door."

### Step 4 · What did our own program let through?

The last track is at home. This query looks for payments to Neel Rang, soon after a change of bank details.

```sql
SELECT p.paid_on, p.amount, p.paid_on - c.changed_on AS days_after_change,
       c.typed_by, c.released_by, c.confirmed_by
FROM   payment p
JOIN   account_change c ON c.supplier_id = p.supplier_id
WHERE  c.supplier_id = 118                 -- Neel Rang
  AND  p.paid_on >= c.changed_on
  AND  p.paid_on <  c.changed_on + INTERVAL '30 days'
  AND  c.confirmed_by = 'mail'
ORDER  BY p.paid_on;
```

| paid_on | amount | days_after_change | typed_by | released_by | confirmed_by |
|---|---|---|---|---|---|
| 2026-03-09 | 1,840,000 | 4 | desk-4 | desk-4 | mail |
| 2026-03-16 | 2,260,000 | 11 | desk-4 | desk-4 | mail |
| 2026-03-23 | 1,900,000 | 18 | desk-4 | desk-4 | mail |

The same desk typed and released the change. The program had a field for a second person, and it accepted the same name twice.

How often does that happen? Of the 38 changes in 12 months, 35 were confirmed by mail, and only 3 by phone. On this afternoon, four people call all 35 suppliers. One change was false, and it's ours. The other 34 are fine.

### Red herring: "The false domain was registered in February"

At 14:10, Rohan jumps up. He's found it after all! There's a domain `dhaga-exports.example`, with a small line in the middle. It isn't on Dhaga's list of domains. It was registered on 27 February, one week before the mail. It has Dhaga's logo on the page. And it has sent 6,000 mails.

It fits perfectly. A visitor who prepares a trick needs exactly such a name.

Linda reads the page. Then she reads the small text at the bottom. "Holi sale," she says. "Twenty per cent on all cotton." She makes a short call. The domain belongs to Dhaga's own advertising agency. They'd told marketing, and marketing had told nobody.

**Ruled out.** Our mail came from `neelrang.example`, and this domain isn't in any of the headers. But Rohan gets a biscuit. A domain in your own name that you don't know about is a real hole. Your customers can't tell it from a false one, either.

### The root cause

**The change of bank details was confirmed over the same channel that asked for it.**

Sunita takes the two tins. She gives one to Rohan and sends him into the next room, with the red thread through the gap of the door.

"Ask if it's really me," she calls after him.

"Are you really Sunita?" they hear from far away.

Shweta takes the second tin out of Sunita's hand. "Yes," she says into it, very politely. "This is really Sunita."

"It's her!" calls Rohan.

Linda begins to laugh, for the first time today. Then she stops. "That was us," she says.

- The colleague's question was good. But if somebody sits at the other end of the thread, they answer *every* question. A second question over the same thread proves nothing.
- Nobody at Dhaga was careless. No rule named a second channel, and the program didn't ask for one.
- The program let one person type and release. So one friendly mail was enough to move 6 million rupees.
- That a visitor was in the supplier's mailbox was the *trigger*. Dhaga can't prevent that at 420 other firms. So it needs a rule that still works when a supplier's mailbox is lost.

## 5 · The repair

"I'll never trust a mail again," says Linda.

"You may trust mails," says Sunita. "For lunch, for meetings, for the colour of the yarn. Just not for *where the money goes*."

### Phase A · Stop the harm

This is the first day. The order matters.

| Time | Action | Side effect |
|---|---|---|
| 10:43 | Bank: recall and freeze three payments, on the emergency number | 1,240,000 rupees are frozen. The other 4,760,000 are gone for now |
| 10:50 | Block the new account in the program, and hold Monday's payment | Neel Rang waits a little longer, and knows why |
| 11:05 | Report to the police. In India, 1930 is the national helpline for money fraud online | An hour on the phone, and a case number that the bank asks for |
| 11:20 | Call Neel Rang on the old number. They end all sessions, remove the rule and change their sign-in. Then they call their *other* customers | Their mail stands still for half a day. The visitor may have written to others, too |
| 14:30 | Call the other 34 suppliers whose change was confirmed by mail | Four people, one afternoon |
| 16:00 | Tell the management, the insurance and the legal team | They clear up who carries the loss, and who must be told. The rules differ by country |
| 17:00 | Thank the colleague for asking, in front of the team | Two others tell of strange mails that they'd kept to themselves |

### Phase B · Close the door for good

This takes only two weeks.

**1. A second channel, always the same way.**

The rule fits on a postcard. It hangs next to every screen in the accounts team.

1. A wish for new bank details is never fulfilled in the channel that brought it.
2. Call the number that was in the system *before* the request. If there's none, look in the signed contract.
3. Say: "Please read me the new account." Never read it out yourself.
4. If you reach nobody, nothing changes. An invoice may be paid late. That's allowed.

The last line is the most important one. The management has signed it. So nobody has to be brave.

**2. The program knows the rule too.**

A rule on a postcard is forgotten on a bad day. So the payment program checks it. Here's its heart in TypeScript.

```typescript
type Change = {
  typedBy: string;
  calledBy?: string;
  calledNumber?: string;
  releasedBy?: string;
  releasedAt?: Date;
};
type Supplier = { knownNumber: string; numberSince: Date };

const HOURS = 3_600_000;

export function mayPay(c: Change, s: Supplier, now: Date): string {
  if (!c.calledBy || c.calledNumber !== s.knownNumber) return "no: call the known number";
  if (now.getTime() - s.numberSince.getTime() < 30 * 24 * HOURS) return "no: the number itself is new";
  if (!c.releasedBy || !c.releasedAt) return "no: a second person must release it";
  if (c.releasedBy === c.typedBy || c.releasedBy === c.calledBy) return "no: same person twice";
  if (now.getTime() - c.releasedAt.getTime() < 48 * HOURS) return "no: wait 48 hours";
  return "yes";
}
```

- The second check closes a small back door. Otherwise a visitor changes the phone number on Monday, and the account on Thursday.
- Every "no" says what to do next.

**3. The database keeps the last line.**

Programs change, and somebody writes an import script on a Friday. So the most important rules also stand in the table itself.

```sql
CREATE TABLE bank_account_change (
  id             integer PRIMARY KEY,
  supplier_id    integer NOT NULL,
  new_account    text    NOT NULL,
  typed_by       text    NOT NULL,
  called_by      text,
  called_number  text,
  released_by    text,
  CHECK (released_by IS NULL OR (called_by IS NOT NULL AND called_number IS NOT NULL)),
  CHECK (released_by <> typed_by),
  CHECK (released_by <> called_by)
);

-- this works: typed by one person, called by the same, released by another
INSERT INTO bank_account_change VALUES (1, 77, 'NEW-1', 'desk-4', 'desk-4', '0522-555-0100', 'desk-9');
-- this is refused by the table: INSERT ... with released_by equal to typed_by
```

**4. Supplier data are treasure.**

- Only two people may *propose* changes, and four others may release them. Nobody can do both for the same supplier.
- Phone numbers and mail addresses follow the same rule as bank accounts.
- For a new account, the first payment has a limit of 100,000 rupees. The rest follows when the supplier confirms the first one *by phone*.
- The bank shows the name of the account holder before the payment. In India, the central bank told banks to offer this look-up by 1 April 2025, for the transfer systems RTGS and NEFT. Ask your bank if it also works for a whole payment file. It's a good second pair of eyes. It isn't enough alone, because names can be similar.

**5. The mail checks, for what they can do.**

Dhaga sets up its own domain properly, so that nobody can easily write in *its* name. This is the record in the public list of names (DNS).

```plaintext
_dmarc.dhaga.example   TXT   "v=DMARC1; p=none; rua=mailto:dmarc-reports@dhaga.example"
```

With `p=none`, it only watches and sends reports. After some weeks, when all real senders are known, comes `quarantine`, and later `reject`. The reports soon show two forgotten senders: the advertising agency, and the coffee machine. Mails from outside also get a mark.

**6. Voices and faces.**

"And if *I* call them?" asks Linda. "They know my voice!"

"A voice can be copied today," says Sanjay. "A face in a video call, too. So the rule isn't about how real it sounds."

If somebody asks for money, data or haste, you say: "I'll call you right back." Then you call the known number. It's not an insult. The managing director has told everybody in a meeting: "If you hang up on me and call me back, I'll buy you lunch." It has cost her three lunches so far.

**7. Prove it, with permission.**

Shweta has a signed letter from the management. For one morning, she plays a supplier in the *test* system. She proposes a change without a call, with a wrong number, with the same person twice, and after 47 hours. "May I have my money now, please?" she asks each time.

This test does the same thing on every build. It runs the four wrong ways and the right one.

```python
from datetime import datetime, timedelta

def may_pay(c, known_number, number_age_days, now):
    if not c.get("called_by") or c.get("called_number") != known_number:
        return "call the known number"
    if number_age_days < 30:
        return "the number itself is new"
    if not c.get("released_by") or c["released_by"] in (c["typed_by"], c["called_by"]):
        return "a second person must release it"
    if now - c["released_at"] < timedelta(hours=48):
        return "wait 48 hours"
    return "yes"

t = datetime(2026, 4, 1, 10, 0)
good = {"typed_by": "desk-4", "called_by": "desk-4", "called_number": "0522-555-0100",
        "released_by": "desk-9", "released_at": t}
later = t + timedelta(hours=49)
NUMBER = "0522-555-0100"

assert may_pay(good, NUMBER, 4000, later) == "yes"
assert may_pay({**good, "called_by": None}, NUMBER, 4000, later) != "yes"           # only a mail
assert may_pay({**good, "called_number": "0522-555-0199"}, NUMBER, 4000, later) != "yes"
assert may_pay({**good, "released_by": "desk-4"}, NUMBER, 4000, later) != "yes"     # one person
assert may_pay(good, NUMBER, 4000, t + timedelta(hours=47)) != "yes"
assert may_pay(good, NUMBER, 3, later) != "yes"                                     # new number
print("Five wrong ways are closed, one right way is open")
```

> **Wait, why this?** Rohan asks: *"Why do people have to phone? Can't a clever program find the false mails?"*
>
> **Reasons and costs** (Shweta, with a tin at her ear):
> - This mail was real in every technical way. A program could only have said "unusual", and people click such a warning away.
> - A call takes four minutes. With 38 changes a year, that's about two and a half hours a year.
> - *When software is the better guard:* if you have thousands of changes a day. Then nobody can phone, and you need automatic checks and limits.
> - *When a mail is good enough:* for changes that move no money and open no door.

### The design after

The mail is still there. But it only leads to a proposal.

```mermaid
flowchart TD
  mail["Mail, letter, chat or call<br/>a wish, nothing more"]
  prop["Proposal<br/>in the payment program"]
  back["Call-back<br/>known number"]
  second["Second person<br/>releases it"]
  wait["48 hours<br/>message to old contacts"]
  master["Supplier master data"]
  run["Payment run<br/>limit for the first payment"]
  bank["Bank<br/>shows the name"]
  bell["Bell<br/>new account in the run"]
  mail --> prop
  prop --> back
  back --> second
  second --> wait
  wait --> master
  master --> run
  run --> bank
  run --> bell
```

A bank account now has a life with clear steps. A false one can stop at each of them.

```mermaid
stateDiagram-v2
  [*] --> Proposed: somebody asks
  Proposed --> Called: known number, account read aloud
  Called --> Released: second person
  Released --> Active: 48 hours without a protest
  Proposed --> Refused: nobody knows about it
  Called --> Refused: second person says no
  Released --> Refused: old contact protests
  Refused --> [*]: tell the team, keep the traces
  Active --> [*]
```

### Did it work?

These are the numbers on Thursday, 9 April, after two weeks.

| Measure | Before | After |
|---|---|---|
| Changes confirmed by a call to a known number | 3 of 38 in a year | 3 of 3 in two weeks |
| Changes released by a second person | Not enforced | All, and the table refuses the rest |
| Suppliers with a confirmed phone number | Nobody knew | 288 of 420 |
| Time from request to active account | 3 hours | 3 days |
| First call to the bank after a doubt | 41 minutes | 6 minutes, in a practice |
| Rupees that a first payment can lose | No limit | 100,000 |

And what got worse?

- **Checking 288 phone numbers took 19 hours.** The other 132 come until the end of April.
- **One payment was three days late.** The supplier was angry for a day, and then asked for a copy of the postcard.
- **The lost money isn't back.** The frozen 1,240,000 rupees are still with the bank, and the rest is a question for the insurance.

## 6 · Same trick, five other places

Whenever a message can move something valuable, ask over which thread it's confirmed. In one of the five places, a phone call is the wrong guard.

### Scenario 1 · Internal tool: the salary that moved

A company with 5,000 staff has a small HR team. Two days before payday, an employee asks by mail to change the salary account. The mail comes from a private address, "because I'm on holiday". HR is friendly and helps.

It's the same trick, with smaller sums and very sad mornings. And here, the person has a much better channel: the staff portal.

So HR changes nothing by mail any more. The employee signs in to the portal with a passkey and changes it there. The portal sends a message to the old mail address and to the phone. A change in the last five days before payday counts for the next month.

Watch the exceptions. Somebody will really be in hospital, without a laptop. For them, a manager who knows the person calls on the known number.

### Scenario 2 · Film: the voice of the producer

A film team works at night in three cities. At 1 a.m., the accountant gets a voice message from the producer. The boat for tomorrow needs a deposit of 900,000 rupees, now, to a new firm. It's her voice, with the little laugh.

The producer has given a hundred interviews. That's plenty of material for a copy.

The guard is a rule that the producer made herself on the first day: "I never order money by voice. If I do, it isn't me." Payments need a second person, and new payees start in the morning. For real emergencies, there's a card with a limit of 50,000.

Watch the culture. Film people are proud of saying yes quickly. If the producer shouts at the first person who calls back, the rule is dead.

### Scenario 3 · AI assistant: the invoice that talks

A start-up lets an AI assistant read incoming invoices, compare them and prepare 200 payments a day. One PDF contains a line in very small letters. It's addressed to the assistant and says that the bank details have changed.

For the assistant, the document is both data and channel. If it can also change the supplier file, a sentence in a PDF moves money.

So the assistant may read and compare, but it has no tool to change master data. A difference between the invoice and the file becomes a task for a person, who calls. The payment itself stays in a normal program with fixed rules.

Watch "human approval" with 200 clicks a day. Show the person only the unusual ones, with the reason. There's more in [hidden orders to an AI](#aic-c11).

### Scenario 4 · Game studio: the name that almost left

A studio with 12 people owns a web domain. Its game, its shop and all its mail hang on that name. One day, the company that manages domains gets a mail "from the founder": please move the domain to another account.

Whoever has the domain can receive all mail. And with the mail, they can reset the password of almost everything else.

A call-back would help, but the better guard is already for sale. A lock at the domain company stops every move, until a named person removes it with a strong sign-in.

Watch the contact data. The mail address for the domain account was `founder@` the same domain. If the name is gone, the rescue mail is gone too. Use a contact that doesn't depend on it.

### Scenario 5 · Marketplace: 300 changes a day

An online market has 40,000 small sellers. They sell soap, shirts and second-hand phones. About 300 of them change their bank account each day. After a fraud, the management orders: "Call every one of them back!"

After a week, six people do nothing but phone. Half of the sellers don't pick up, because an unknown number is calling them. Honest sellers wait 11 days for their money. This guard is too much here.

The better choice is automatic. The seller signs in again with a fresh check. A service compares the name of the account with the name of the seller. A message goes to all old contacts, and payouts wait 72 hours. People only call in the few cases that look strange, perhaps five a day.

Watch the total: many small false changes on one day, with the same new account. No single case is big enough to be noticed.

## 7 · A new key on the board

**Friday, 10 April 2026, 10:45. Tala Chabi.**

Linda walks up the stairs. Today she isn't running. She has a flat parcel under her arm, and a man is with her. He looks at the floor.

"This is the colleague who asked back," she says.

Sunita gets up and shakes his hand for a long time. "You're the only one in this whole story who had a doubt," she says. "We've built the new rule around your question. It just has a better address now."

He looks up for the first time. "On Wednesday, there was another one," he says quietly. "New bank details, a friendly letter. I called the old number. They had no idea." He coughs. "It took four minutes."

Sanjay puts his glass down. "How much?"

"Three hundred and ten thousand."

Rohan claps, and then everybody claps, and the poor man looks at the floor again. But now he's smiling.

Linda unpacks the parcel. It's a picture frame. In it hang the two tins, with the red thread between them. Under it, somebody has embroidered in blue, with very small stitches: *If you doubt the thread, don't ask the thread.*

"That's for the accounts team," she says. "But they made two."

Sunita opens the drawer. The hairpin has a lot of work this year. She finds a tiny key from an old cash box, and this time the colleague writes the label. He needs three tries.

*We asked if it was true. We asked the same mailbox.*

The key goes on the board, beside the flat one from the fridge. "Three," says Sanjay.

At 11:01, the telephone rings. The real one. Shweta picks up.

"Swasth Lab? Yes, of course," she says. She listens. Her eyebrows go up, slowly, one after the other. "A music teacher. Seventy-one. And he's expecting a *what*, please?"

**→ Next: [Case 4 · The neighbour's report](#lock-c04)**

## Which guard, when

The question is always: how much can this message move, and how many of them are there?

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| New bank details of a supplier | Call-back to a known number, second person, 48 hours | Call-back by one person, with a note | An answer by mail, a letter with a stamp |
| Urgent payment ordered by the boss | The normal way, also for the boss | Hang up and call back | A voice or a face that you know |
| Thousands of small payees | Fresh sign-in, name check, waiting time, limits | Waiting time and a message to old contacts | Phone calls by hand |
| Mail in your own domain's name | SPF, DKIM and DMARC up to `reject` | DMARC with `none`, and somebody reads the reports | SPF alone |
| A supplier's mailbox may be lost | Call them, and trust no mail until it's clean | Hold their payments | Writing to them |

The three layers, in one line each:

- **Stop it:** a second channel and a second person before the account changes.
- **Notice it:** a bell for new accounts in a payment run, and a message to the old contact.
- **Limit it:** a waiting time, a small first payment, and the bank's number on the wall.

## Use it in your own project

On Monday, begin with the wall, and not with the software.

- [ ] Find the emergency number of your bank for wrong payments. Write it on paper, next to the screens.
- [ ] Ask your finance team: what do you do when a supplier sends new bank details? Listen, and don't correct.
- [ ] List all changes of the last 12 months. How was each one confirmed? Call the ones that were confirmed by mail.
- [ ] Try in a *test* system if one person can type and release the same change.
- [ ] Ask the most senior person to say in public: "Please call me back. I'll thank you."

This is a decision record, ready to copy.

```markdown
# Decision 003: New bank details need a second channel

## Context
- A mail can be technically real and still not come from our supplier.
- We paid 6,000,000 rupees to an account that was confirmed only by mail.
- One person could type and release a change.

## Decision
- We call a number that we knew before the request. The supplier reads the account aloud.
- A second person releases the change. The program and the database enforce it.
- A new account waits 48 hours. The first payment has a limit.
- This is also valid for the managing director, and for urgent cases.

## Consequences
- Good: a lost mailbox at a supplier can't move our money.
- Bad: a change takes 3 days, not 3 hours. Some payments will be late.

## When we look again
- When we have more than 20 changes a week. Then we need automatic checks.
- After each false change.
```

This check runs before each payment run. It doesn't look at mails. It only asks what's new since the last time, and if the proof is there.

```python
changes = {   # supplier -> last change of the account
    "Neel Rang":   {"days_ago": 4,   "called_known_number": False, "people": {"desk-4"}},
    "Button House": {"days_ago": 6,  "called_known_number": True,  "people": {"desk-4", "desk-9"}},
    "Box & Paper": {"days_ago": 700, "called_known_number": False, "people": {"desk-2"}},
}
run = [("Neel Rang", 1_840_000), ("Button House", 64_000), ("Box & Paper", 12_500)]

def stopped(run, changes, watch_days=90):
    for supplier, amount in run:
        c = changes.get(supplier)
        if c is None or c["days_ago"] > watch_days:
            continue                                   # old and proven account
        why = []
        if not c["called_known_number"]:
            why.append("no call-back")
        if len(c["people"]) < 2:
            why.append("only one person")
        if why:
            yield f"HOLD {supplier}, {amount:,} rupees: {', '.join(why)}"

print("\n".join(stopped(run, changes)))
```

It prints one line: hold Neel Rang, 1,840,000 rupees, no call-back, only one person. On 9 March, that line would've saved everything.

These tools help. Check the current docs and your bank's terms, because both change.

| Need | Azure and Microsoft | Open source | The plain option |
|---|---|---|---|
| Mail checks | Exchange Online Protection, Defender for Office 365 | OpenDKIM, OpenDMARC, Rspamd | A mark on every outside mail |
| Rule with two people | Approvals in Power Automate or your ERP | A small web form with this table | Two signatures on a paper form |
| Bell for new accounts | A query in Sentinel or in the ERP | Metabase with an alert | A printed list before each payment run |

## What the story left out: who can change your own domain name

The story is about a stranger's words that looked like a supplier. There's a bigger version of the same trick. Somebody gets into the account where your **domain name** is managed, the part after the @ in your mail. Then they can point your mail and website somewhere else. Your own real address now works for them.

Think of the post office record that says where your letters go. If a stranger can change it, a good lock on your door doesn't help.

Two accounts matter. The **registrar** is the company where you bought the name. The **DNS host** keeps the records that say where mail and web traffic go. DNS is the internet's address book.

Guard both in these steps.

1. List every domain that the firm owns, with its owner, registrar and renewal date.
2. Keep them in company accounts, never in the private account of one person or a web designer.
3. Use a long, unique password and a second step, a passkey where it's offered.
4. Turn on the **registrar lock**, which blocks a move to another registrar. It helps, but it isn't perfect.
5. Turn on automatic renewal, and check that the payment card still works.
6. Use a contact mail address on another domain, so that warnings still reach you.
7. Let few people change DNS records, and log every change.
8. Raise an alarm when the name server, mail (MX), SPF, DKIM or DMARC records change.

Two extra records can help. **DNSSEC** signs your DNS answers, so a checking resolver can reject false ones. It doesn't help if somebody signs in to your account and changes them properly. A **CAA** record names who may issue certificates for your domain.

For illustration, Linda could keep this small table beside the payment rules.

| Check, each month | Good answer |
|---|---|
| Who can sign in to the registrar? | Two named people, both with a second step |
| When does each domain end? | More than 60 days away, renewal on |
| Did any mail record change? | Only changes with a ticket |

If you lose control, call the registrar at once, using a number that you saved earlier. Don't trust mail on that domain until it's back. Warn suppliers by phone, and pause payments that depend on mail.

A tiny firm can do steps 1 to 6 in one morning. DNSSEC needs more care, because a wrong setting can make your domain stop working for some users.

The mistake people make is to guard every mailbox and forget the account that decides where the mailboxes are.

## In plain English

Two children play telephone with two tins and a thread, from one garden to the next. One afternoon, a voice comes out of the tin: "My mother says that you should bring me your red bicycle."

The girl isn't stupid. She has a doubt. So she says into the tin, "Is that really you?" And the tin says, "Of course it's me!"

She could ask ten more questions. She could ask for the name of the dog. But the boy's big brother is holding the tin, and he's heard everything that the two have said for weeks. He knows the dog.

What does she do? She puts the tin down, walks to the fence, and looks over it. It takes a minute. The bicycle stays at home.

**Where this example does not fit.** The girl can see the other garden from her fence. You can't see your supplier. So you need a fence that you've built on a quiet day: a phone number that you knew before there was a question.

## How to use this in an interview

These sentences show that you see a process, and not only a mail server.

- "DMARC protects a domain name. It doesn't protect me from a real mailbox in the wrong hands."
- "I never confirm a request over the channel that brought it."
- "The bank account in the supplier file is as sensitive as an admin password. So is the phone number next to it."
- "I put the rule into the program and the database, because a rule on paper has bad days."
- "In the first hour, I call the bank. Looking for the cause comes second."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "Users must learn to spot false mails" | "This mail was real. The process must hold even when the mail looks perfect" |
| "We have DMARC on reject, so we're safe" | "That stops mail in my name. Look-alike names and lost mailboxes still get through" |
| "The clerk made a mistake" | "One mail and one person could move the money. I change that, and I thank people who report" |
| "We'd recognise our director's voice" | "Voices and faces can be copied. We hang up and call the known number" |

**Follow-up question:** *"The managing director is on a plane, and a real, urgent payment to a new partner is needed. Your rule blocks it. What now?"*

A good answer: I've planned for that on a quiet day. There's a deputy who can release, and a small limit for emergencies. If the sum is bigger, it waits, and the partner gets an honest call. A real partner accepts one day.

## Check your understanding

Eight questions, and no thread between them.

1. SPF, DKIM and DMARC all say "pass". What do you know now, and what don't you know?

<details><summary>Answer</summary>

You know that the mail came from a system that may send for this domain, and that the visible domain is the real one. You don't know who sat at the keyboard, if the mailbox was taken over, or if the domain is a look-alike with correct settings.

</details>

2. You discover at 16:30 that a payment from this morning went to a false account. What do you do first, and why?

<details><summary>Answer</summary>

Call your bank's emergency number and ask to recall the payment and to freeze it at the receiving bank. Money moves on quickly, so this is the only step that gets worse with every minute. Then stop further payments to the account, and report it to the police.

</details>

3. Why should the supplier read the account number to you, and not the other way round?

<details><summary>Answer</summary>

If you read it aloud, a busy person may just say "yes, yes". If they have to read it, they need to look at their own papers. If they don't know about any change, you hear it at once.

</details>

4. A supplier sends two mails. On Monday comes a new phone number, and on Thursday a new bank account. What's the danger, and what do you do?

<details><summary>Answer</summary>

The "known number" may now belong to the visitor. Call the number that was there *before* Monday, or the one in the signed contract. Phone numbers need the same check as bank accounts, and a new number shouldn't count as "known" for some weeks.

</details>

5. Your director calls by video. You see her face, and she asks for a secret transfer within the hour. What do you do first, and why?

<details><summary>Answer</summary>

Say friendly that you'll call right back, end the call, and dial the number that you know. Faces and voices can be copied, and "secret" plus "urgent" is the typical pattern. If it's really her, you've lost two minutes. She should thank you.

</details>

6. Why does the rule also stand in the database, when the program already checks it?

<details><summary>Answer</summary>

Data also get into a table in other ways: an import, a repair script, a second program. A check in the table is the last line, and it's valid for all of them.

</details>

7. DMARC for your own domain has been on `none` for a year. Is that good?

<details><summary>Answer</summary>

It's a good start and a bad end. With `none`, you only get reports, and receivers aren't asked to do anything with false mails. Read the reports, bring all real senders in order, and then go to `quarantine` and `reject`.

</details>

8. A colleague has typed in a false account, and the money is gone. In the review, somebody asks for his name. What do you say?

<details><summary>Answer</summary>

The name doesn't help. The question is why one person and one mail were enough. If people are punished, the next one will call later, or not at all, and late calls cost the most money. So thank the person for speaking up, and change the process.

</details>

## Key takeaways

- **A real mail isn't always from the real person.** The mailbox can be in the wrong hands.
- **Never confirm a request over the channel that brought it.** Call a number that you knew before.
- **SPF, DKIM and DMARC protect domain names.** They don't see look-alikes or taken-over mailboxes.
- **Bank details and phone numbers of suppliers are treasure.** Two people, a waiting time and a small first payment protect them.
- **Put the rule into the program and the table.** Then nobody has to be brave on a bad day.
- **If it happens, call the bank first.** Look for the cause second.
- **Voices and faces can be copied.** "I'll call you right back" is a polite sentence, also to the boss.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The neighbour's report](#lock-c04)
- [Checking the name behind an account: verification of payee](#fin-payments/h-sepa-instant-and-verification-of-payee)
- [The first 15 minutes of an incident](#sre-incident-command/h-the-first-15-minutes)
- [Why blame makes systems less safe](#sre-postmortems-chaos/h-why-blame-makes-systems-less-safe)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Which single message could move the most money here, and who would check it over another channel?
2. When did we last thank somebody for being slow and careful?

## Sources

- FBI IC3, business email compromise: https://www.ic3.gov/PSA/2024/PSA240911
- RFC 9989, DMARC (May 2026): https://www.rfc-editor.org/rfc/rfc9989
- Gmail, rules for senders: https://support.google.com/a/answer/81126
- Arup and the copied video call: https://www.cfodive.com/news/scammers-siphon-25m-engineering-firm-arup-deepfake-cfo-ai/716501/
- Reserve Bank of India, look-up of the account name: https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12759&Mode=0
- India's national cybercrime portal: https://cybercrime.gov.in/
- ICANN, protecting a domain name against hijacking: https://www.icann.org/en/blogs/details/do-you-have-a-domain-name-heres-what-you-need-to-know-26-3-2018-en
- Azure DNS, DNSSEC overview: https://learn.microsoft.com/en-us/azure/dns/dnssec
- RFC 8659, CAA records: https://www.rfc-editor.org/rfc/rfc8659
