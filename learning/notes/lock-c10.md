---
title: Bijli Mitra · Case 10 · The alarm that rang four thousand times
track: The Security Case Files
date: 2026-12-23
summary: Strangers on the phone know the exact electricity bill of 43 homes. The company has 214 alarm rules and a person at the desk day and night. So why does everybody say that nothing rang?
guess: B
decide: C
---

An electricity company has bought a good alarm tool and switched everything on. Then a visitor reads customer records for 11 nights. This case teaches how to notice an attack: what to log, how to build an alarm that a person can use, and why "99% right" can mean "nearly always wrong". A yellow sock will help.

## Learning objectives

After reading this page, you'll be able to:

- Work out how many alarms of a rule will be real, before you switch it on.
- Decide what to log, and what must never stand in a log.
- Build an alarm from a real attack step, with an owner and a playbook.
- Plant a honey token, and protect the logs and the clocks.
- Measure how long you need to notice something, and test it safely.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

A visitor uses the account of a meter-reading partner at Bijli Mitra. For 11 nights, somebody copies names, phone numbers and bills of 198,000 homes. Then strangers phone the customers and ask for money.

The alarm did ring, two minutes after the start. It was number 2,871 of 4,112 in that week, and a person closed it after 11 seconds. All 214 rules had been switched on because the tool offered them. **Nobody had decided what each alarm should make a person do.** So the people at the desk learned to close them.

The repair: 26 rules in place of 214. Each has an owner, a question and a short playbook. A made-up customer record rings when anybody touches it. The logs move to a safe place, and all clocks agree. Now 63 alarms ring in a week, and 25 of them are useful.

This card sums up the case.

| Card | The buried alarm |
|---|---|
| The trick | Nobody hides. The visitor's traces lie among thousands of alarms that mean nothing |
| What was trusted | "If something bad happens, the tool will ring, and somebody will look" |
| Who should have checked | The owner of each rule: does it make a person do something useful? |
| First sign in the logs | A known account, a new address, an unusual hour, many records |
| Guard that stops it | A daily limit for each account, and sign-in only from approved places |
| Guard that notices it | A few rules built from real attack steps, and honey tokens |
| Guard that limits the damage | A playbook that lets the person on duty pause an account at once |
| Cheapest first step | Count last week's alarms, and count how many of them changed anything |
| What the guards can't do | Notice what you don't log, or replace a person with time to think |

> **Related tracks:** [KQL from the first query to root cause](#sre-kql) · [Alerts that respect people: burn rates](#sre-burn-rate) · [Incident response in the pipeline](#sec-devsecops) · [Who leads an incident](#sre-incident-command)

## Words you need

These words come back in every talk about noticing attacks.

| Word | Simple meaning |
|---|---|
| Log | A list of what happened, line by line, with the time |
| Rule (or detection) | A question that a machine asks the log again and again |
| Alarm (or alert) | The rule said yes, and now a person should do something |
| False alarm | The rule said yes, but nothing bad was going on |
| Base rate | How common the bad thing is, before any rule looks at it |
| Precision | Of all alarms that rang, the share that were real |
| Recall | Of all real cases, the share that rang |
| Triage | The first quick sorting: is this urgent, later, or nothing? |
| Playbook | A short list of steps for one kind of alarm |
| Honey token | A false key, record or file that nobody needs. Whoever touches it has lost the way, or is searching |
| SIEM | The central place that collects logs and runs the rules |
| ATT&CK | A public catalogue of steps that real attackers have used |
| Dwell time | The days until somebody notices an attacker; the middle value was 14 in one large report for 2025 |

## 1 · The call

**Tuesday, 13 October 2026, 09:14. Tala Chabi, Lucknow.**

"What time is it?" asks Somnath.

Ratnakar looks at his watch. "Nine eighteen," he says. "Minus four. Nine fourteen." He writes it on the call sheet.

"Why don't you set the watch right?"

"Because I know exactly how wrong it is," says Ratnakar. "Do you know that about yours?"

On the speaker is Suvarna Patil, head of operations at Bijli Mitra. The company sends electricity bills to 3 million homes. She speaks very calmly. Behind her, something says *brrrp*.

"Since Saturday, strangers have been phoning our customers. They say: your electricity will be cut off tonight, unless you pay now. That's an old trick. But these callers know the **exact amount** of the last bill. They know the meter number."

"How many customers?" asks Damayanti.

"43 have told us. 17 of them paid, about 8,000 rupees each. So 136,000 rupees."

"And did an alarm ring on your side?"

"I asked at once," says Suvarna. "We've got the best tool that we could buy. We've got a person at the desk day and night. The weekly report says: all alarms handled in time, 100%. So no. **Nothing rang.**"

Ratnakar stops writing.

"Tea," says Digambar. He's standing next to the big table, with two glasses in each hand. He puts one on the call sheet, exactly on the time.

"In that case, I'd like to see your desk," says Damayanti.

The security desk is a small room without a window. On one screen, a list moves upwards. It never stops. On the shelf stands a jam jar, and in the jar is a yellow woollen sock. The sock says *brrrp*.

"What's in the sock?" asks Kalindi politely.

The analyst on duty turns red. "The buzzer," he says.

Suvarna's team gives them these numbers.

| Metric | Value |
|---|---|
| Homes with a contract | 3,000,000 |
| Sign-ins and sessions inside the company | About 40,000 a day, 280,000 a week |
| Security desk | 5 people in shifts, one at a time, 168 hours a week |
| Alarm rules in the tool | 214, all switched on |
| Alarms in the week from 28 September | **4,112** |
| Accounts of machines and partners | 14 |
| Weekly report | "100% of alarms handled in time" |

"4,112," says Somnath. He opens his red notebook. "Then the visitor must be a genius. He walked past 214 rules!" He writes: *a genius, probably with a hoodie.*

"Perhaps," says Damayanti. "What did they trust?" And she waits.

**Your guess.** Bijli Mitra has a good tool, 214 rules and a person at the desk. Why did nobody notice?

- **A.** The visitor used a new method that left no trace in the logs, so none of the 214 rules was able to see it.
- **B.** The rules were switched on because the tool had them, and nobody had said what a person should do with each one.
- **C.** The person at the desk that night was tired and careless, and closed an important alarm without reading it.

## 2 · How it should work

This picture shows the whole chain, from a click to a person who acts.

```mermaid
flowchart TD
  act["Something happens<br/>sign-in, read, change"]
  log["Log line<br/>who, what, when, from where"]
  store["Central log store<br/>one clock, nobody can edit"]
  rule["Rule<br/>a question to the log"]
  alarm["Alarm<br/>with owner and playbook"]
  person["Person on duty<br/>decides and acts"]
  learn["Weekly look back<br/>better, or switch off"]
  act --> log
  log --> store
  store --> rule
  rule -- "yes" --> alarm
  alarm --> person
  person --> learn
  learn --> rule
```

Each part has one job, and each can break the chain.

- **The log line** must be written at all, and it must say *who*.
- **The store** must be a different place from the system it watches. Whoever breaks into a server can edit its logs.
- **The rule** asks a question that a machine can answer, such as "Is this address new for this account?"
- **The alarm** is a request to a person. If the person can't do anything with it, it isn't an alarm. It's a noise.
- **The look back** improves the rule. Most teams leave it out.

### One request, step by step

This is how one good alarm should travel. Read it with a clock in your mind.

```mermaid
sequenceDiagram
  participant P as Partner account
  participant S as Customer system
  participant L as Log store
  participant D as Person on duty
  participant O as Owner of the account
  P->>S: Read 200 records, from a new address
  S->>L: Account, address, number, time
  L->>L: Rule asks, is this address approved?
  L->>D: Alarm with playbook
  D->>S: Pause the account
  D->>O: Call the known number, is this you?
  O-->>D: No, we read only in the morning
  D->>D: Open an incident
```

The person pauses the account *first*, and asks *then*. That's only possible because somebody allowed it before, on a quiet day. At night, alone, few people dare to stop a partner.

### The sum that most people skip

The salesperson of the tool said: "Our rule for strange sessions is 99% right." Let's believe it. It rings for 99% of bad sessions, and it wrongly rings for only 1% of good ones.

Bijli Mitra has 280,000 sessions a week. In the week of the visitor, 3 of them were bad: one on Friday, one on Saturday, one on Sunday.

- Bad sessions that ring: 99% of 3, so about **3**.
- Good sessions that ring: 1% of 279,997, so about **2,800**.
- All alarms: 2,803. Real ones: 3. So 1 alarm in 934 is real, about 0.1%.

The rule is 99% right, and its alarm is wrong 99.9% of the time. Both are true. This is the **base rate** at work: if the bad thing is very rare, even a good rule rings mostly for good things.

This short program does the sum. Use it before you switch on any rule.

```python
def alarm_value(sessions, bad, catches, false_rate):
    """Returns real alarms, false alarms, and the share that is real."""
    real = bad * catches
    false = (sessions - bad) * false_rate
    return round(real), round(false), round(100 * real / (real + false), 1)

print("all sessions        ", alarm_value(280_000, 3, 0.99, 0.01))
print("only 14 accounts    ", alarm_value(2_940, 3, 0.99, 0.01))
print("and approved address", alarm_value(2_940, 3, 0.99, 0.001))
```

It prints three lines: 3 real and 2,800 false (0.1%), then 3 and 29 (9.2%), then 3 and 3 (50.3%).

- **Lever 1: a smaller crowd.** The 14 accounts of machines and partners have about 210 sessions each, so 2,940 a week. The visitor is still in it, and the crowd is 95 times smaller.
- **Lever 2: a sharper question.** "From an address that nobody approved" is rarely true for a good session. So the false rate falls from 1% to 0.1%.

The chart shows what the two levers do to the share of real alarms.

```mermaid
xychart-beta
  title "Real alarms out of 100 that ring"
  x-axis ["All sessions", "Only 14 accounts", "And new address"]
  y-axis "Real alarms in 100" 0 --> 60
  bar [0.1, 9.2, 50.3]
```

### Who trusts whom

Here's who relied on whom at Bijli Mitra, on the day before the case.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| The customers | That their bill is only seen by Bijli Mitra | No | Nobody |
| Suvarna | The report "100% handled in time" | Only the speed, not the result | The tool itself |
| The desk | That each rule has a reason | No | Nobody knows who chose it |
| The company | The account of the partner | A password, from any address | The sign-in page |

### Its family

The buried alarm has relatives.

| Relative | The difference in one line |
|---|---|
| Alarm fatigue | People stop hearing, because it always rings |
| The missing log | Nothing rings, because nobody wrote the line |
| The deleted log | The visitor had the right to clean up behind them |
| The automatic close | A helpful filter closes alarms of a known kind, also the wrong ones |

## 3 · The day it went wrong

It was a Friday evening. Somebody heard about it on a Tuesday, eleven days later.

### Why it looked right

Two years ago, Bijli Mitra bought the alarm tool after a hard question from an auditor. The tool came with 214 ready rules. On the first day, there was a page with 214 switches.

"Which ones do we need?" somebody asked. Nobody wanted to be the person who had switched one *off*. If something happened later, there'd be a question. So they switched on everything.

It was a sensible thought. The auditor was happy. But the buzzer rang every two or three minutes. A new colleague brought a sock from home.

### What happened

These are the true times. How the team found them is a part of the story.

| Time | Event |
|---|---|
| Friday 2 October, a holiday, 20:11 | Somebody signs in as `partner-meter`, from an address never seen before |
| 20:12 | The first customer records are read, about 100 a minute |
| 20:14 | **Alarm number 2,871 of the week rings** |
| 20:14, 11 seconds later | It's closed: "known, bill run" |
| 23:12 | The visitor stops, after 18,000 homes |
| Saturday 3 and Sunday 4 October | The same again. Two more alarms, both closed |
| Monday 5 October, 09:30 | A helpful filter goes live: this rule now closes itself |
| 5 to 12 October | Eight more nights, and no person sees anything |
| Saturday 10 October | The first customers call about strange callers |
| Tuesday 13 October, 09:14 | Suvarna calls Tala Chabi |

That's 11 nights with 18,000 homes each, so 198,000 homes.

### The war room

They sit in the room without a window. Every message goes into one channel.

```plaintext
#case-10                                            Tuesday, 13 October

suvarna     10:02  nothing rang. I have the report here
ratnakar    10:03  who writes the report?
suvarna     10:03  the tool
ratnakar    10:04  about itself
somnath     10:06  no trace at all means a genius. I've seen it in films
kalindi     10:07  may I ask, please: how many rang on 2 October?
desk        10:09  571
kalindi     10:09  oh
padmaja     10:12  who chose the 214 rules?
suvarna     10:14  they came with it
damayanti   10:15  and when one rings, what should the person do?
desk        10:17  close it
damayanti   10:17  and before that?
desk        10:19  ...find a reason to close it
trivikram   10:22  partner-meter has one password for 60 people
ratnakar    10:25  don't change anything on the servers yet
sock        10:26  brrrp
```

### You decide

It's 10:30. The visitor was there last night, and may come back tonight at eight. You can do one thing first.

- **A.** Set all 214 rules to a more sensitive level now, so that you'll surely hear it when the visitor comes back tonight.
- **B.** Switch off the noisy rules at once, so that the desk has a quiet list and can finally see what matters.
- **C.** Save a copy of the logs, end the sessions of the one partner account, close it, and follow what it did.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** The list now moves twice as fast. The visitor comes at eight, and again there's an alarm, somewhere between a printer and a forgotten password.

**B.** This is the right idea at the wrong moment. The list must become shorter, and it will. But today you don't know which rules saw the visitor. You might switch off the only witness. And the partner account is still open.

**C.** This is the best choice. The harm stops tonight, because the account is dead. The copy of the logs is safe, even if the visitor could edit the originals. And you can follow one account from start to end. The price: the partner's 60 meter readers have no list tomorrow morning. Somebody must send it to them in another way.

</details>

## 4 · Following the tracks

By 11:10, the account is closed, and the logs lie in a separate place. Now there's time to think.

### Step 1 · Start with the 43 people who called

The strangers knew the bills of these 43 customers. So somebody must have read exactly these records. Which accounts did?

```sql
SELECT r.account, count(DISTINCT r.customer_id) AS of_the_43
FROM   customer_reads r
JOIN   callers c ON c.customer_id = r.customer_id
WHERE  r.read_at >= '2026-10-01' AND r.read_at < '2026-10-14'
GROUP  BY r.account
ORDER  BY of_the_43 DESC;
```

| account | of_the_43 |
|---|---|
| svc-billing | 43 |
| partner-meter | 43 |
| helpdesk | 6 |
| partner-print | 2 |

"Billing reads everybody," says Suvarna. "That's its job. So 43 of 43 means nothing."

"And the meter readers?" asks Ratnakar. "How many homes do they need in a day?"

"About 9,000. Tomorrow's round."

Ratnakar does the sum aloud. In 13 days, that's 117,000 homes out of 3 million, or 3.9%. So by pure chance, about 2 of the 43 callers should be on the partner's lists. It isn't 2. It's all 43.

A number alone says nothing. Next to the *expected* number, it says a lot.

### Step 2 · Ask the alarm list the question that the report didn't

The weekly report counted closed alarms. So the team looks at the alarms of this one account.

```plaintext
no.    opened (tool clock)   rule                          account        closed after  reason
2871   Fri 2 Oct 20:14:10    88 Unusual number of reads    partner-meter  11 s          known, bill run
3451   Sat 3 Oct 20:13:52    88 Unusual number of reads    partner-meter  14 s          known, bill run
4029   Sun 4 Oct 20:14:31    88 Unusual number of reads    partner-meter   9 s          known, bill run
----   from Mon 5 Oct 09:30  rule 88 closes itself         (filter "bill run", all accounts)
```

It's very quiet in the room. "So it did ring," says Suvarna slowly.

- Rule 88 rang 412 times that week. In 409 cases, it was the nightly bill run, which really does read a lot.
- So "known, bill run" isn't a lie. It's a habit that the rule has taught.
- On Monday, somebody built a filter to help the desk. It closed the whole *rule*. So from then on, the visitor was filtered too.

Bijli Mitra is in good company. A report for the US Senate describes the retailer Target in 2013. Its tool gave warnings, and nobody acted on them.

### Step 3 · Put all clocks on one time

Somnath compares two logs. Suddenly he jumps up. "Look! The alarm rang at 20:14:10. But the database says that the first record was read at 20:16:05. **The alarm rang before it happened!** Somebody inside knew!"

He's already writing it into the red notebook. And that really is what the screen says.

Ratnakar looks at his watch. Then he asks all servers for the time.

```plaintext
time server          11:42:00
sign-in gateway      11:42:00   difference    0 s
alarm tool           11:42:00   difference    0 s
customer database    11:46:00   difference +240 s   last sync: 9 July
```

"Four minutes fast," says Ratnakar, almost tenderly. "Like me. But *it* didn't know."

In July, a firewall change cut the database off from the time server. After a restart, its clock was set by hand, four minutes fast. So he subtracts: 20:16:05 minus 4:00 is 20:12:05. Now the story has the right order: the sign-in at 20:11:40, the first record at 20:12:05, the alarm at 20:14:10.

No prophet, and no insider. The rule rang after 2 minutes and 5 seconds, and 208 records.

### Step 4 · Count what the alarms were worth

The five people at the desk go through the week again. For each alarm, they mark one thing: was there something useful for a person to *do*?

```sql
SELECT rule_no,
       count(*) AS rang,
       count(*) FILTER (WHERE useful) AS useful,
       round(100.0 * count(*) FILTER (WHERE useful) / count(*), 1) AS percent
FROM   alarms
WHERE  opened_at >= '2026-09-28' AND opened_at < '2026-10-05'
GROUP  BY rule_no
ORDER  BY rang DESC
LIMIT  5;
```

These are the five loudest rules. The names and the last two lines were added by hand.

| Rule | Rang | Useful | Percent |
|---|---|---|---|
| 12 · Password wrong three times | 1,480 | 6 | 0.4 |
| 31 · New device | 903 | 11 | 1.2 |
| 140 · Somebody looks at many machines (it's their own inventory tool) | 688 | 0 | 0.0 |
| 88 · Unusual number of reads | 412 | 3 | 0.7 |
| 57 · Big file leaves the company | 322 | 9 | 2.8 |
| The other 209 rules together | 307 | 11 | 3.6 |
| **All 214 rules** | **4,112** | **40** | **1.0** |

So 1 alarm in 103 was useful. "And the other 4,072?" asks Suvarna.

"They taught your people to close alarms," says Damayanti.

### Red herring: "Eleven seconds is a person who doesn't care"

Suvarna has the name of the person at the desk on that Friday. Eleven seconds! Who can read an alarm in eleven seconds?

Ratnakar asks for two more numbers before anybody says that name aloud. The first is the middle closing time of each person at the desk. The five values are 17, 18, 19, 20 and 22 seconds. So at this desk, half a minute is already long.

The second is the time that they *have*. A week has 604,800 seconds. Divided by 4,112 alarms, that's 147 seconds for each one, day and night, without a glass of water.

A proper look at one alarm takes about 12 minutes. For 4,112 alarms, that's 822 hours a week. One person sits here for 168. **Ruled out.** You'd need five people at every hour. Almost anybody on that chair would have closed number 2,871 too.

Later, Suvarna tells the person on duty: "You were given a job that can't be done. That's ours to repair."

### The root cause

**The alarms were switched on because a tool offered them. Nobody had decided what each one should make a person do.**

- The *trigger* was the partner's shared password. But some account will always be stolen one day.
- The rule worked. The tool worked. The person worked. Only the *question behind the alarm* was missing: "What do you want from me?"
- The report measured how fast alarms were closed. So people got better at closing.

"So what did we trust?" says Damayanti.

Suvarna looks at the jar. "That a bell is the same as somebody who comes."

## 5 · The repair

"I'd like to delete 188 rules," says Padmaja. Her eyes shine.

"Not yet," says Ratnakar. "First, tonight."

### Phase A · Stop the harm

This happens on Tuesday and Wednesday.

| Action | Side effect |
|---|---|
| Close `partner-meter`, end its sessions, and check the other 13 accounts for the same address | The partner gets tomorrow's rounds as a file, by a person, for eight days |
| Copy all logs since 1 September to a separate place that nobody can edit | It costs storage, and somebody must own it |
| Remove Monday's filter, and let the desk answer only five rules | For two weeks, 209 rules ring for nobody. Everybody knows it, and it's written down |
| Tell the 198,000 homes: "We never ask for money by phone" | The help line gets 9,000 calls in two days |
| Ask the legal team whom to tell and how fast. The rules differ by country | A long evening |

### Phase B · Close the door for good

This takes 12 days. The team doesn't ask "What can the tool see?" any more. It asks "What would a visitor do here, and what should we do then?"

**1. Start with the attack steps, not with the switches.**

The catalogue **MITRE ATT&CK** lists steps that real attackers have used. Take your three worst stories and write down their steps. This is the story of the copied bills.

| Step of the visitor | ATT&CK name and number | What we could see | Alarm? |
|---|---|---|---|
| Signs in with a real account | Valid Accounts, T1078 | Address and hour of the sign-in | Yes, for the 14 accounts |
| Looks at which accounts exist | Account Discovery, T1087 | Many questions to the directory | No, only a log |
| Reads many records with a script | Automated Collection, T1119 | Number of records for each account | Yes |
| Takes them from a store of information | Data from Information Repositories, T1213 | Touching the honey record | Yes, always |
| Sends them out | Exfiltration Over Web Service, T1567 | Large amounts to a new place | Yes, for servers only |

You don't need to hear every step. You need to hear **one of them early**.

**2. Give each alarm a card.**

No card, no alarm. The most important line on the card is `do_first`.

```yaml
# alarms/partner-new-address.yaml
name: Partner account reads from an address nobody approved
owner: customer-data team            # a team, never one person
question: Is this really our partner?
do_first: Pause the account. You may do this alone, at any hour
then: Call the partner on the number in the contract, not in the alarm
attack_step: T1078, T1119
expected: about 2 a week
test: tests/alarms/partner_new_address.py
look_again: 2027-01-15               # after this day, the pipeline complains until the owner decides
```

- `do_first` gives permission, so a person alone at night doesn't have to be brave.
- `expected` is a promise. If it rings ten times more often, or never, somebody looks at the rule.
- `look_again` makes the owner decide: keep it, or switch it off. It never goes silent by itself. Without this line, you'll have 214 again in two years.

**3. Write the rule with both levers.**

A small crowd and a sharp question. This is KQL, the query language of several Azure tools. The approved addresses are in a list that people maintain.

```kusto
let approved = _GetWatchlist('partner-addresses')
    | project Account, SourceAddress;
CustomerReads
| where TimeGenerated > ago(10m)      // runs every 5 minutes, so late lines still count
| where AccountKind == "partner"
| join kind=leftanti approved on Account, SourceAddress
| summarize Records = dcount(CustomerId), First = min(TimeGenerated)
    by Account, SourceAddress
| where Records > 100
```

Why not "an address that we haven't seen in the last 30 days"? Because then a patient visitor becomes "known" after the first quiet visit.

**4. Prove it with a replay.**

Each rule gets a test with saved, harmless copies of old events. This one replays the real Friday and three normal days.

```python
APPROVED = {("partner-meter", "office-a"), ("partner-print", "office-b")}

def rings(event):
    if event["kind"] != "partner":
        return False                                  # lever 1: a small crowd
    if (event["account"], event["address"]) in APPROVED:
        return False                                  # lever 2: a sharp question
    return event["records"] > 100

replay = [
    ("bill run at night",        False, dict(account="svc-billing",   kind="machine", address="server-7", records=90_000)),
    ("normal morning round",     False, dict(account="partner-meter", kind="partner", address="office-a", records=9_000)),
    ("partner checks one bill",  False, dict(account="partner-meter", kind="partner", address="phone-x",  records=1)),
    ("the visitor on 2 October", True,  dict(account="partner-meter", kind="partner", address="never-seen", records=208)),
]
for name, expected, event in replay:
    assert rings(event) == expected, name
print(len(replay), "replays, all as expected")
```

It prints "4 replays, all as expected". It runs each time somebody changes a rule. The filter of 5 October wouldn't have passed it.

And what about a visitor who reads only 90 records every ten minutes, or who sits in the partner's own office? This rule stays silent. So there are more guards. The 60 meter readers now sign in with their own names and a second step. The partner can read 12,000 homes a day, and no more. And there's a trap.

**5. Plant a honey token.**

In the customer table, there's now a home that doesn't exist. It has a meter, a bill and a name that looks normal. No customer owns it, and no job needs it.

So who reads it? Only somebody who reads *everything*. That makes it the best alarm in the building, and it cost one morning.

- Exclude the few jobs that must read all homes, such as the bill run. Write it on the card.
- Don't call it "honey" where a visitor can read it.
- Other kinds: a false file, an account that nobody uses, a cloud key that opens nothing.

**6. Log enough, and never too much.**

Many people read a log. So treat it like customer data. One old log here held full phone numbers.

| Always log | Never log |
|---|---|
| Sign-in, good and bad, with account and address | Passwords, also wrong ones: people type the right one a moment later |
| Refused access, with the reason | Session tokens, keys, one-time codes |
| Changes to rights, rules, filters and the logs themselves | Card numbers and bank details |
| Reads of many personal records, as a *number* | The personal records themselves |

In code, use a list of allowed fields. A list of forbidden ones always forgets one. This is TypeScript.

```typescript
const ALLOWED = ["account", "address", "action", "result", "records"] as const;
type LogFields = Partial<Record<(typeof ALLOWED)[number], string | number>>;

export function auditLine(input: Record<string, unknown>, now: Date): string {
  const out: LogFields = {};
  for (const key of ALLOWED) {
    const value = input[key];
    if (typeof value === "number") out[key] = value;
    if (typeof value === "string") out[key] = value.replace(/[\r\n]/g, " ").slice(0, 200);
  }
  return JSON.stringify({ time: now.toISOString(), ...out });   // always UTC
}
```

- Fields that nobody approved are dropped, so a password field can't slip in by accident.
- Line breaks are removed. Otherwise, in a tool that shows plain text, a name could look like a second, false log line.

**7. Protect the logs and the clocks.**

The logs go to a separate account within a minute. The servers may *add* lines, and they can't change or delete any. The administrators of the servers don't administer the store. For the clocks, there's a rule from Ratnakar: any difference over one second is an alarm. And if a server sends no lines for an hour, that's one too.

> **Wait, why this?** Suvarna asks: *"Why don't we buy more people? Or let an AI read all 4,112?"*
>
> **Reasons and costs** (Ratnakar, minus four minutes):
> - More people would close more alarms. 1 in 103 stays 1 in 103.
> - A machine can collect facts and group alarms that belong together. But it also makes mistakes, and the base rate is still against it.
> - *When more people are right:* if the alarms are good, and there still isn't time.
> - *When automatic answers are right:* if the action is cheap and can be undone, such as ending one session.

### The design after

This is the new life of an alarm. Notice that the last state changes the rule, not only the alarm.

```mermaid
stateDiagram-v2
  [*] --> Rang
  Rang --> Paused: playbook says pause
  Rang --> Checked: playbook says ask
  Paused --> Checked: call the owner
  Checked --> Incident: it is real
  Checked --> Harmless: it is not
  Incident --> Reviewed
  Harmless --> Reviewed
  Reviewed --> [*]: weekly look at the rule
```

An alarm that is "harmless" twice for the same reason goes back to the owner of the rule. The owner makes the question sharper, or switches the rule off.

### Did it work?

The team compares the bad week with the first full week after the change, 26 October to 1 November. Then Kalindi tests it, with written permission and a phone number to stop at any time. She walks through six harmless steps on Bijli Mitra's own system.

| Measure | Before | After |
|---|---|---|
| Rules | 214 | 26 |
| Alarms in a week | 4,112 | 63 |
| Useful alarms | 40 (1 in 103) | 25 (2 in 5) |
| Time that a proper look needs | 822 hours a week | 12.6 hours a week |
| Rules with an owner and a playbook | 0 | 26 |
| Time until a person acts | 10 days and 13 hours, after a call from customers | 9 minutes, middle value in the test |
| Steps noticed in Kalindi's test | Not tested | 5 of 6 |
| Records that `partner-meter` can read in a day | All 3 million | 12,000 |

Even with an answer after 18 minutes, the visitor would have read about 1,800 homes, not 198,000. The new daily limit alone would have kept it to 12,000 a night.

And what got worse?

- **There are blind spots, and they're written down.** 188 rules are off. A wrong setting on a test server stayed for 6 days. An old rule would have rung.
- **One step of six was missed.** Large amounts sent out *slowly* didn't ring. The rule now looks at a whole day too.
- **The honey record rang at 3 a.m.** A developer had copied the whole table for a test. It wasn't a visitor, but it wasn't harmless either.
- **It costs two hours a week.** Rule owners and the desk meet and look back.

## 6 · Same trick, five other places

In one of these five places, the usual guard would be wrong.

### Scenario 1 · Game: two million players and one support team

An online game has 2 million players. Each day, about 900 accounts are stolen, because people reuse passwords. A rule finds strange sign-ins and rings 14,000 times a day.

No team can read that. But look at the base rate: 900 in 14,000 is about 6%. That's too low for a person, and high enough for a **cheap automatic answer**. The game doesn't block the account. It ends the session and asks for a fresh sign-in with a code. For an honest player, that costs 30 seconds.

People look only at *groups*: 400 accounts from one new address is one alarm. Watch the players who fail the check. Behind some of them stands a real child with a new tablet. A good way back into the account is a part of the guard.

### Scenario 2 · Bank: ask the only person who knows

A bank checks 5 million card payments a day. About 1 in 5,000 is a fraud, so 1,000 a day. The model finds 80% of them and wrongly marks 0.2% of good payments. That's 800 real alarms and about 10,000 false ones. So 1 alarm in 13 or 14 is real.

The bank could let staff look at 10,800 payments a day. But one person already knows the answer: **the owner of the card**. So the phone shows "Was this you?", and one tap decides.

Watch two things. If the question comes too often, people tap "yes" without reading. And the message must never ask for a code or a password. Otherwise it teaches customers to obey the next false one.

### Scenario 3 · Factory: a network where nothing new ever happens

A bakery for biscuits runs 70 machines. Their controllers talk to the same three servers, with the same kind of messages, for years.

An office network changes every minute. A factory network is boring, and that's a gift. Here, one simple rule is strong: **ring for anything that isn't on the list**. A new device, a new pair of talkers, a program change outside the maintenance hour. Harmless surprises are rare.

The team only *listens* to a copy of the traffic. Test messages could stop an old controller.

Watch the maintenance days. A technician brings a laptop, and the list explodes. So maintenance is announced, with a start and an end. The playbook starts with a phone call to the hall, not with a cut cable.

### Scenario 4 · Start-up: four people and no night

A start-up with four people makes an app for guitar lessons. An investor asks for "a SIEM and a security desk, 24 hours a day".

This is where the usual guard is **too much**. A central tool with 200 rules needs somebody who looks after it. In a team of four, nobody would.

The better choice is small. Turn on the audit logs of the cloud, the code platform and the mail, and keep them for a year. Then choose **three alarms** that go to a phone: a new administrator, a honey key that somebody uses, and a bill that's twice as high as yesterday. The sign-in uses passkeys, so less can happen at all.

Watch the day when this stops being enough, for example with the first health data. A service that watches for you is then often cheaper than a desk of your own.

### Scenario 5 · AI assistant: the log that knows too much

A travel company has an AI assistant that can change bookings. It has 25,000 talks a day. After a strange refund, somebody demands: "Log everything, every word!"

But people tell an assistant about illness, divorce and passport numbers. A full log of all talks would be the most dangerous table in the company. So log the **actions**: which tool was called, for whom, with what kind of values, and whether it was allowed. Keep the text for a few days only, with names removed, and with few readers.

Alarms sit on actions too: more than three refunds in one talk, or a booking that belongs to somebody else. A honey booking helps: no honest customer asks for it.

Watch hidden orders in texts that the assistant reads. The strange *action* is easier to hear than the text. See [guards for language models](#llmops-guardrails).

## 7 · A new key on the board

**Saturday, 7 November 2026. Tala Chabi, the day before Diwali.**

On the windowsill stand forty small clay lamps.

Suvarna has come herself, with a box of sweets and a jam jar. She puts the jar on the table. The sock is inside, washed and folded. It's silent.

"The buzzer is on the wall now," she says. "Without anything around it. It rang nine times yesterday. Each time, somebody stood up." She thinks. "The first time, he stood up so fast that the chair fell over."

Somnath holds an old key and a paper label. He opens the red notebook first. *Case 10: a genius. Then: a prophet inside the company. Real answer: 4,111 other alarms.* He has underlined the last line twice.

He writes on the label: ***"It rings, so somebody will come."*** Trivikram hangs the key on the board, in the tenth place, and puts the sock over it. It looks like a key in winter.

Ratnakar looks at his watch. "Six thirty-four," he says. "Minus four."

"Couldn't you set it right for Diwali?" asks Suvarna.

"I could," says Ratnakar. "But then I'd start to trust it."

Damayanti opens the post. There are greeting cards from half of the city. One comes from Kanpur, printed on thick, beautiful paper. *Kagaz Press, printers of school books, wishes you light and safety. We'll talk about your security review in January, after the busy weeks. Don't worry about us. We have backups! Yours, Narayani Deshpande.*

Everybody smiles. Only Damayanti reads the last line once more.

"Has anybody ever asked her," she says, "if they've tried them?"

But it's nearly seven, and the lamps want oil.

**→ Next: [Case 11 · The morning every file had the same ending](#lock-c11)**

## Which guard, when

Start on the left with your own situation.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| Thousands of alarms, one person | Count useful alarms by rule, and switch off or sharpen the loudest five | Let five rules ring, and only log the rest | More people, or a faster closing time |
| Valuable data in one table | A limit for each account, plus a honey record | A daily count of records for each account | A rule for "unusual" over all staff |
| Accounts of partners and machines | Approved places, a short playbook, the right to pause | A weekly list of new addresses | A strong password |
| Several systems in one story | All clocks synced, all times in UTC | Write down each clock's difference | Trusting the time in the log |

The three layers in one line each:

- **Stop:** limits and approved places, so that a stolen account can't read everything.
- **Notice:** few rules from real attack steps, each with a person who knows what to do.
- **Limit:** the right to pause an account alone, at any hour, without fear.

## Use it in your own project

This list for Monday needs no new tool.

- [ ] Count last week's alarms. Divide by the hours of the people who read them. Can it be done at all?
- [ ] For each of the five loudest rules, ask who did something because of it last month.
- [ ] Do the base-rate sum for one rule before you switch it on.
- [ ] Look at the clock of each server. Write down the difference.
- [ ] Plant one honey token, and tell only the people who must know.
- [ ] Ask the person on duty: "What may you switch off alone, at 3 a.m.?"

Here's the policy, ready to copy.

```markdown
# Policy: No alarm without a card

## Context
- 214 rules rang 4,112 times in one week. 40 alarms were useful.
- A real alarm was closed after 11 seconds, because nobody had said what to do.

## Decision
- A rule may ring for a person only if it has a card: owner, question,
  first action, expected number a week, test, date to look again.
- Everything else is logged and can be searched, but it doesn't ring.
- The person on duty may pause any partner or machine account alone.
- Filters are changes to a rule. They need a second person and a replay test.
- Logs go to a separate account. Clocks may differ by 1 second at most.

## Consequences
- Good: an alarm means "stand up".
- Bad: some things won't ring any more. Everybody can read the list of blind spots.

## When we look again
- More than 100 alarms a week, or less than 1 useful in 5.
- After each incident that a customer noticed first.
```

This automatic check runs in the pipeline. It reads all cards and stops a rule that isn't finished.

```python
import datetime

NEEDED = ["owner", "question", "do_first", "expected", "test", "look_again"]

def problems(card, today):
    found = [f"{card['name']}: '{k}' is missing" for k in NEEDED if not card.get(k)]
    due = card.get("look_again")
    if due and due < today:
        found.append(f"{card['name']}: look again, it was due on {due}")
    return found

cards = [
    dict(name="partner-new-address", owner="customer-data", question="Is this our partner?",
         do_first="pause the account", expected=2, test="partner_new_address.py",
         look_again=datetime.date(2027, 1, 15)),
    dict(name="unusual-reads", owner="", question="", do_first="", expected=0,
         test="", look_again=None),
]
for card in cards:
    print(card["name"], "->", problems(card, datetime.date(2026, 10, 26)) or "ok")
```

It prints "ok" for the first rule and a list of six missing things for the second. Rule 88 would never have gone live.

These tools fit. Check the current docs, because names and prices change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Collect logs, run rules | Microsoft Sentinel, Azure Monitor | Wazuh, OpenSearch | One separate database, and a timed query |
| Rules in a portable form | Analytics rules in KQL | Sigma | A folder with queries and cards |
| Honey tokens | Honeytoken tags in Defender for Identity | Canarytokens, OpenCanary | One false record and one query |
| Logs that can't be edited | Immutable blob storage | A store with object lock | A second account that only takes lines in |
| Same time everywhere | The time service of the platform | chrony | A daily list of clock differences |

## In plain English

Think of a house with a dog.

The dog barks at the postman. It barks at the cat, at the rain and at its own tail. In the first week, somebody goes to the window each time. In the third week, nobody hears it any more. One night, a stranger walks through the garden. The dog barks. "Quiet!" says somebody, half asleep.

The next morning, the family doesn't need a second dog. They need to teach the dog one thing: bark when somebody opens the *back gate*. And they agree on who gets up, and what that person does then.

**Where this example does not fit.** A dog learns by itself what a stranger is. A rule never does. So you must write down what it should hear, and what you've decided not to hear.

## How to use this in an interview

These sentences show that you've met a real alarm list.

- "Before I switch on a rule, I do the base-rate sum. A rule that's 99% right can still be wrong in 999 of 1,000 alarms."
- "An alarm is a request to a person. If I can't write down what the person should do, I only log it."
- "I start from real attack steps, as in ATT&CK, and I need to hear one of them early."
- "I measure the time until somebody acts, and the share of useful alarms."
- "Honey tokens have almost no false alarms, because nobody has a good reason to touch them."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We've got full coverage, all rules are on" | "Coverage isn't noticing. How many alarms made somebody do something?" |
| "The analyst missed it" | "At 147 seconds an alarm, anybody would. I'd repair the job, not the person" |
| "We log everything, to be safe" | "Logs leak too. I log actions and numbers, never passwords, tokens or full records" |

**Follow-up question:** *"You've cut the rules from 214 to 26. How do you know that you haven't switched off the important one?"*

A good answer: I don't know it for sure, so I test it. The events are still logged, only the bell is off. I replay the steps of our three worst stories, with written permission. I keep a signed list of blind spots. And after each incident, I ask if a quiet rule would have rung. If yes, it comes back, with a card.

## Check your understanding

Eight questions. The clock is right.

1. A rule catches 95% of bad mails and wrongly marks 2% of good ones. You get 10,000 mails a day, and 20 are bad. How many alarms are real?

<details><summary>Answer</summary>

Real alarms: 95% of 20 is 19. False alarms: 2% of 9,980 is about 200. So 19 of 219 are real, which is about 9%.

</details>

2. It's 2 a.m., and you're alone at the desk. A partner account reads 200 records a minute from an unknown address. What would you do first, and why?

<details><summary>Answer</summary>

Pause the account, and then call the partner on the known number. A pause can be undone in a minute, and copied data can't be brought back.

</details>

3. Why did the filter from Monday, 5 October, make everything worse?

<details><summary>Answer</summary>

It closed the whole rule, not only the alarms of the bill run. So for eight nights, no person had a chance. A filter is a change to a rule. It needs a narrow condition, a second person and a replay test.

</details>

4. The database log says that a record was read *after* the alarm about it. What do you check first, and why?

<details><summary>Answer</summary>

Check the clocks. Compare each server with the time server, and write down the difference. Without this step, the team would have looked for an insider who didn't exist.

</details>

5. Why is a honey record a good alarm, even without any clever rule?

<details><summary>Answer</summary>

Nobody has a good reason to read it. So nearly every alarm is worth a look. It fails if jobs that read everything aren't excluded, or if the visitor never touches that table.

</details>

6. Your manager wants a goal: "Close 95% of alarms within five minutes." What would you do first, and why?

<details><summary>Answer</summary>

Ask what the goal should improve. A goal for speed teaches people to close alarms, as at Bijli Mitra. Offer two other goals: the share of useful alarms, and the time to notice in a test.

</details>

7. Which three of these belong in a log: a wrong password, the account name, the number of records read, a session token, the reason for a refusal?

<details><summary>Answer</summary>

The account name, the number of records and the reason for the refusal. A wrong password is often the right one with one typing mistake. And whoever reads a session token in a log may be able to use it.

</details>

8. After an incident, somebody wants to delete old logs to save money. What would you do first, and why?

<details><summary>Answer</summary>

Stop the deletion and make a protected copy, because the incident may be older than you think. Then decide with the legal team how long each kind of log is kept, because logs hold personal data too.

</details>

## Key takeaways

- **An alarm is a request to a person.** If nobody knows what to do, it's only noise.
- **Do the base-rate sum first.** "99% right" can mean that 1 alarm in 934 is real.
- **Use two levers:** a smaller crowd, and a sharper question.
- **Closing in 11 seconds is a sign of a bad job, not of a bad person.**
- **Honey tokens are the cheapest good alarm.** Nobody has a reason to touch them.
- **Logs need a safe place, one clock and no secrets in them.** Otherwise they mislead you, or they leak.
- **Test your alarms with permission, and measure the time until somebody acts.**

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The morning every file had the same ending](#lock-c11)
- [From a first query to the root cause in KQL](#sre-kql/h-the-forensics-funnel)
- [Don't wipe the crime scene](#sec-devsecops/h-forensics-basics-don-t-wipe-the-crime-scene)
- [Reviews without blame](#sre-postmortems-chaos/h-why-blame-makes-systems-less-safe)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Which of our alarms would make somebody stand up from a chair, and what would that person do next?
2. Where in our company is the yellow sock?

## Sources

- MITRE ATT&CK: https://attack.mitre.org/
- OWASP Top 10:2025, A09 Security Logging and Alerting Failures: https://owasp.org/Top10/2025/A09_2025-Security_Logging_and_Alerting_Failures/
- OWASP Logging Cheat Sheet, with the list of data to exclude: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- Best practices for event logging and threat detection, by several national agencies: https://www.cyber.gov.au/publication/best-practices-for-event-logging-and-threat-detection
- Target 2013, report of the US Senate committee staff: warnings that weren't acted on: https://www.commerce.senate.gov/services/files/24d3c229-4f2f-405d-b8db-a3a67f183883
- M-Trends 2026, with the middle dwell time of 14 days for 2025: https://cloud.google.com/blog/topics/threat-intelligence/m-trends-2026
- NIST SP 800-61 Rev. 3, incident response: https://csrc.nist.gov/pubs/sp/800/61/r3/final
- Google SRE book, on alarms that need an action: https://sre.google/sre-book/monitoring-distributed-systems/
- Honeytoken tags in Defender for Identity: https://learn.microsoft.com/en-us/defender-for-identity/entity-tags
- Canarytokens guide: https://docs.canarytokens.org/guide/
- Sigma, a portable form for detection rules: https://sigmahq.io/
