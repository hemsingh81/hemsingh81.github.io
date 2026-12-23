---
title: Shiksha Setu · Case 8 · The cupboard on the pavement
track: The Security Case Files
date: 2026-12-23
summary: A mother looks for a swimming certificate and finds a list of 61,000 school applications. All the lights in the cloud portal are green, and nobody has broken in. An old red shoe helps to explain it.
guess: C
decide: A
---

The cloud is a very good cupboard. It never burns down, and it's never full. But who holds a key to it, and what lies inside? This chapter is about the moment when a company learns the answer from a stranger.

## Learning objectives

After reading this page, you'll be able to:

- Read a sharing link and say in one minute what it opens, for whom, and until when.
- Say which part of cloud safety is the provider's job and which part is yours.
- Build a data map: which data lies where, who owns it, and when it's deleted.
- Replace long links with short ones, and guard the settings with policy as code.
- Lead the first day after a data leak, including honest words to the people concerned.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Shiksha Setu organises admissions for 214 schools. In 2021, someone made a sharing link for one harmless brochure. The link opened the whole container behind it, and it was valid for ten years.

At first, the container held only brochures. Later, other teams put exports there, because it was handy. One of them was a list of 61,000 applications. In June 2026, a school's new website used the old link to show "all downloads". A search engine followed.

**One link, made for one file, opened the whole cupboard for ten years. And nobody had a list of which data lies where.**

The fix: public and private files live apart. Private files are opened with links for one file and 15 minutes. A policy blocks everything else. And each store has an owner, a class and a date for deletion.

This card sums up the case.

| Card | The link that opens too much |
|---|---|
| The trick | No trick at all: somebody simply uses a link that opens more than its maker knew |
| What was trusted | A setting, a link or a folder that was right on the day it was made |
| Who should have checked | The owner of the data, if there's a list that names one |
| First sign in the logs | Listing requests, and downloads by a search robot |
| Guard that stops it | Links for one file and a few minutes, made after a check of rights |
| Guard that notices it | A daily look from outside, and an alert on any listing from an unknown address |
| Guard that limits the damage | Keep less: what's deleted can't leak |
| Cheapest first step | List your storage accounts and ask for each one: who owns it, and what's inside? |
| What the guards can't do | Bring back a copy that somebody has already downloaded |

> **Related tracks:** [Storage on Azure](#azs-storage) · [Policy and governance](#az-governance-policy) · [Zero trust](#sec-zero-trust) · [Case 4 · The neighbour's report](#lock-c04)

## Words you need

Most of these words are about who may open what.

| Word | Simple meaning |
|---|---|
| Storage account | One big cupboard in the cloud, with a name and with settings |
| Container | One shelf or drawer in it; many cloud services call it a bucket |
| Blob | One file |
| Anonymous access | Anybody may read, without any sign-in |
| Account key | The master key of a storage account |
| SAS | Shared access signature: a signed link that opens something for a time |
| User delegation SAS | A SAS that's signed with a person's or program's sign-in, not with the master key |
| Shared responsibility | The provider guards the building; you guard your settings and data |
| Data map | A list: which data, where, whose, how sensitive, until when |
| Data class | A simple label such as public, internal, personal, special |
| Policy as code | Rules for settings, written as files and checked by a machine |
| Drift | The slow difference between how it was planned and how it is now |
| Posture tool | A tool that looks for dangerous settings in your cloud |
| Retention | How long you keep something before you delete it |

## 1 · The call

**Thursday, 30 July 2026, 10:20. Tala Chabi, Lucknow.**

"She found *all* of us," says Mandira Ghosh again. She's the director of services at Shiksha Setu, "the bridge to education". She has turned on her camera, and behind her is a shelf. On the shelf stands one red shoe.

"Tell us what the mother saw," says Damayanti.

"Her daughter has a rare name. She typed the name and the word *swimming* into a search engine. The second result was ours. A list. Names, dates of birth, addresses, telephone numbers, and who has asked for lower fees." Mandira breathes in. "Sixty-one thousand applications. She scrolled for a while. Then she did a very decent thing. She closed it and called us."

"Did you thank her?" asks Damayanti.

"I... I said, 'What?' I said it four times."

"Then thank her today," says Ratnakar. "She's the best alarm you've got."

"Has somebody broken in?" asks Mandira. "I've looked at our cloud portal. Everything is green. It says *Private*."

"Private with a hole," says Digambar. He's collecting the glasses from the window sill, next to a plastic dog that nods. "My sister has a cupboard like this. The front is locked. The back is missing."

Somnath writes in the red notebook. *Guess 1: a genius in a hoodie has broken into the search engine.* Kalindi reads it over his shoulder. "May I ask how he then found time for the swimming?" she says.

Mandira explains the system while they listen. Parents fill in one form for several schools. Schools read the applications, invite families and publish brochures. Files lie in the cloud.

| Metric | Value |
|---|---|
| Schools | 214 |
| Applications in the season of 2025 | 61,000 |
| Staff | 70, and 9 of them write software |
| Files in the container that was found | 4,870 |
| Storage accounts in the cloud | 26, or perhaps 27 |
| Owner of these accounts, as written in a list | There's no list |
| Audit last winter | Passed, with "storage is private" ticked |

"Perhaps twenty-seven?" asks Padmaja, very gently.

"And the shoe?" asks Somnath, who can't hold it any longer.

Mandira turns round. "Oh. Lost property. This was a school building once. Somebody left it here in 2016, and we've kept it. In case the child comes back."

"How old is the child now?" asks Damayanti.

Mandira counts. "Nineteen," she says slowly.

**Your guess.** The portal says that the storage is private. How could a search engine read the list?

- **A.** During a move to a new region, someone set the storage to public, and it was never set back again.
- **B.** A visitor learned the password of a staff member, copied the list, and put it on a page of his own.
- **C.** A link that was made for one harmless file could open much more, and for longer than anybody knew.

## 2 · How it should work

There are three ways to open a file in cloud storage. This drawing shows them for Shiksha Setu's account.

```mermaid
flowchart TD
  anyone["Anybody<br/>without a sign-in"]
  person["Staff or program<br/>with a sign-in"]
  holder["Whoever holds<br/>a sharing link"]
  gate["Storage account setushare"]
  brochures["Drawer: exchange<br/>brochures and exports"]
  other["Other drawers"]
  anyone -- "refused: anonymous access is off" --> gate
  person -- "role is checked" --> gate
  holder -- "signature is checked" --> gate
  gate --> brochures
  gate --> other
```

- **Without a sign-in**, the account says no. This is the switch that the portal calls "private".
- **With a sign-in**, the account checks the role of the person or the program.
- **With a sharing link**, it checks only the link: is the signature right, is it still valid, does it cover this file? It doesn't ask *who* you are.

So "private" means that nobody gets in *without* a key. It says nothing about how many keys exist.

And the provider can't tell you either. Microsoft's documentation says that Azure Storage doesn't track the links: a signature is calculated by whoever has the key, and no list is written anywhere.

### One request, step by step

Here's a good short link at work. The program makes it at the moment when somebody needs it.

```mermaid
sequenceDiagram
  participant S as School office
  participant A as Admissions app
  participant I as Identity service
  participant C as Cloud storage
  S->>A: Please show application 4711
  A->>A: Is this school allowed to see it?
  A->>I: Give me a signing key for a short time
  I-->>A: Signing key
  A->>A: Sign a link: one file, read only, 15 minutes
  A-->>S: Here is the link
  S->>C: Open the link
  C->>C: Signature right? Still valid? This file?
  C-->>S: The file
  S->>C: Open the link again, one hour later
  C-->>S: No, it has ended
```

Three small words decide everything: *one file*, *read only*, *15 minutes*. Now look at the parts of a real link. The signature is removed here, of course.

| Part of the link | Meaning | A good link | A dangerous link |
|---|---|---|---|
| `sr` | What's opened | `b`, one blob | `c`, the whole container |
| `sp` | What's allowed | `r`, read | `rl`, read **and list** |
| `se` | When it ends | In 15 minutes | In ten years |
| `sig` | The signature | Made with a sign-in | Made with the master key |

The letter `l` is small, and it's a big one. Without it, you can only open files whose names you know. With it, the storage hands you the list of everything.

### Who trusts whom

The provider and the customer share the work. This table shows where the line is, and who stood on it.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Storage | A right signature | Yes, every time | The provider |
| Shiksha Setu | That buildings, disks and network are safe | Yes | The provider and its auditors |
| The portal's green tick | The switch for anonymous access | Yes | A posture tool |
| Every holder of a link | That the link opens what it should | No | Nobody |
| Teams that store files | That the drawer is private | They looked at the tick | Nobody asked about links |
| Auditor | The answer on a form | One switch | Nobody looked inside |

This is **shared responsibility**. The provider promises that the lock works. Which doors you open, and what you put behind them, is your part.

### Its family

The same trouble comes in many forms. They all have one thing in common: no attack is needed.

- **The public switch.** A container is open to everybody. New accounts at Azure don't allow this by default, and Microsoft recommends keeping it off.
- **The generous link.** In 2023, researchers at Wiz found such a link from an AI team at Microsoft. It opened 38 terabytes of private data, and it was valid until 2051.
- **The forgotten copy.** A backup, an export or a test database has the same data as the real system, and fewer guards.
- **The open tool.** A dashboard, a search server or a notebook answers the whole internet, because somebody needed it for one afternoon.
- **The wide role.** "All staff may read" sounds internal. But then one stolen login is enough.

OWASP lists security misconfiguration as number 2 in its Top 10:2025. The bank Capital One learned how serious the authorities can be. After its incident of 2019, a US regulator fined it 80 million US dollars. The reason was weak risk assessment before the move to the public cloud.

## 3 · The day it went wrong

### Why it looked right

In August 2021, the storage account was new. The drawer `exchange` held nothing but brochures, and schools got links to them. Everybody was supposed to read them. It was a drawer full of advertising.

Then the drawer got a second life. In March 2023, a team needed a place to hand over files to a partner. The name `exchange` was perfect. The switch said *Private*. So they used it, and others followed.

It was quick, it was tidy, and an auditor had seen the switch. What more could you want?

### What happened

Ratnakar writes the times on the window with a marker. His watch says 10:44, so he writes 10:40.

| Time | Event |
|---|---|
| August 2021 | The drawer `exchange` is opened, for brochures |
| March 2023 | Teams begin to hand over private files in the same container |
| 12 March 2025 | An export with 61,000 applications is put there, "only until Friday" |
| February 2026 | The admissions app moves to a new region, in one hurried weekend |
| Some day before 30 July | A search engine reads the list |
| 30 July, 09:35 | A mother looks for a swimming certificate |
| 10:20 | Mandira calls Tala Chabi |

### The war room

Mandira's team joins the chat. Some of them have already seen the search result, and one can't stop looking at it.

```plaintext
#the-list                                              Thursday

mandira     10:31  portal says private. private!! i made a screenshot
padmaja     10:32  anonymous access is off. that's true. and not enough
kalindi     10:33  may i see the full address of the search result, please?
mandira     10:34  it's very long. it ends with sig= and noise
trivikram   10:35  that noise is a key. see se=2031? five more years
somnath     10:36  who gave our key to a search engine??
kalindi     10:37  nobody. a search engine reads what a page links to
mandira     10:38  what does "sr=c" mean
trivikram   10:39  c for container. the whole drawer
padmaja     10:39  how many files are in it?
mandira     10:41  4,870. i thought 200
damayanti   10:42  what else lies in there?
mandira     10:42  ...i don't know. nobody knows
```

### You decide

It's 10:45. The list is still open to everybody. You can do one thing first.

- **A.** Change the master key that signed the link, and accept that all other links from this key stop as well.
- **B.** Ask the search engine to remove the result, because that's where people will find the list today.
- **C.** Delete the list with the 61,000 applications from the drawer, so that nobody can open it any more.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. A link of this kind can't be called back one by one, because it isn't stored anywhere. Its strength comes from the key that signed it. With a new key, all old links die in the same minute: the known one, and the ones that nobody remembers. The price is real. Forty-one links that schools still use stop working, and the telephones will ring. Programs that sign in with this key stop too, until they get the new one. An Azure account has two such keys. If you aren't sure which one signed the link, change both. That's a good trade for 4,870 files.

**B.** You must do this too, and soon. But it only takes down the signpost, not the open door. Everyone who already has the link can still use it. Do it second, while the key is being changed.

**C.** One file is gone, and 4,869 are still open. You don't know yet what's in them. You'd also lose evidence: which people are in the list, and so whom you have to tell. First close, then copy safely, then delete.

</details>

## 4 · Following the tracks

At 10:52, Padmaja changes both keys. "Click," she says happily. "Sixty-three links that the logs know, and all the others. Gone." Then the first school calls.

At 10:55, Mandira sends the removal request to the search engine. At 11:10, she calls the mother and says thank you. This time, she says it four times.

### Step 1 · Who has opened the list?

Storage logs were on, and they went back 90 days. This KQL query asks for every successful visit to the list.

```kusto
StorageBlobLogs
| where TimeGenerated > ago(90d)
| where AccountName == "setushare" and AuthenticationType == "SAS"
| where OperationName == "GetBlob" and StatusCode startswith "2"
| where ObjectKey has "applications-2025-all.csv"
| extend ip = tostring(split(CallerIpAddress, ":")[0])
| extend who = iff(UserAgentHeader contains "bot", "search robot", "others")
| summarize downloads = count(), addresses = dcount(ip), first = min(TimeGenerated) by who
```

| who | downloads | addresses | first |
|---|---|---|---|
| search robot | 4 | 3 | 12 June 03:12 |
| others | 19 | 12 | 21 June 18:47 |

- Two of the 19 were made by the mother. So 17 downloads from 11 addresses remain, and nobody knows these people.
- A browser name can be invented. So "search robot" is a good guess, not a proof.
- From 12 June to 30 July, that's 48 days.
- The logs begin on 1 May. The list has lain there since March 2025. For the 14 months before, there's no answer.

"So can we say that only a few people saw it?" asks Mandira.

"We can say what we know, and what we don't," says Ratnakar. "Don't make the hole smaller than it is. People will forgive a leak sooner than a second letter."

### Step 2 · How did the robot find the link?

The logs show the page that visitors came from. The robot came from the website of one school, from a page called *All our downloads*.

Kalindi calls the school. A father looks after the website in his free time. On 9 June, he built a page that updates itself. It takes the link that the school had got for its brochure, asks for the list of files, and shows them all.

"I tested it," he says. "It showed our brochure! Then I noticed that it also showed the others. I thought, how nice, a service for all schools."

The link allowed listing, and he used it. The page had 4,870 lines, and no parent scrolls that far. A robot does.

Why could a brochure link do that? Mandira finds the old mail, from 3 August 2021. A colleague had made the link in the portal. The form offered "container", and that saved work for the next brochure. He chose ten years, so that no school would have to call again. On that day, there was nothing in the drawer that could be stolen.

### Step 3 · What else lies in the cupboard?

Now they have to know what was open. Nobody can read 4,870 files by hand. So a small Python script looks at the *column names* of each table, and not at the people in it. This short version shows the idea.

```python
import re
from collections import Counter

SPECIAL = re.compile(r"fee_help|health|religion|disability", re.I)
PERSONAL = re.compile(r"name|birth|phone|address|email", re.I)

def data_class(columns):
    text = " ".join(columns)
    if SPECIAL.search(text):
        return "special"
    if PERSONAL.search(text):
        return "personal"
    return "public?"                       # a person must confirm "public"

files = {
    "brochure-2021.pdf": [],
    "bus-times.csv": ["stop", "time"],
    "open-day-guests.csv": ["name", "email"],
    "applications-2025-all.csv": ["child_name", "birth_date", "phone", "fee_help"],
}
for name, columns in files.items():
    print(f"{data_class(columns):9} {name}")
print(Counter(data_class(c) for c in files.values()))
```

It calls the brochure and the bus times `public?`, the guests `personal`, and the applications `special`. The real run over the whole drawer gives this result.

| Class | Files | Example |
|---|---|---|
| Public | 4,102 | Brochures, photos of buildings, forms |
| Personal | 755 | Guest lists, lists for interviews |
| Special | 13 | Exports with requests for lower fees |

That's 755 + 13 = 768 private files between 4,102 harmless ones. "Like a love letter in a pile of newspapers," says Somnath.

### Step 4 · Is this the only cupboard?

Padmaja asks the cloud for all storage accounts. There are 29. Mandira had said 26, or perhaps 27.

For 11 of the 29, nobody can say who owns them. One is called `test2final`. It holds a full copy of the applications of 2022.

"It's not a storage problem," says Damayanti. "Storage worked perfectly. What's missing?"

"A list," says Mandira.

### Red herring: "Somebody set the storage to public"

Everybody's first thought was the famous switch. A container is made public by mistake, and a search engine finds it. That's how many stories of this kind begin. And there was that hurried weekend in February. One engineer remembered it, and couldn't eat lunch.

But the team keeps the change records of the account, and they show the switch. It was turned off in 2021, and it has never been touched since. In the logs of 90 days, there isn't one successful anonymous request. Every visit to the list had the type *SAS*, and all carried the same signature.

**Ruled out.** The switch was right. That was the trouble, really: it was so right that everyone stopped looking.

### The root cause

**One sharing link, made for one file, opened the whole cupboard for ten years. And nobody had a list of which data lies where.**

- The new download page was the *trigger*. Without it, the hole would have stayed quiet, and it would still have been open.
- The link was harmless when it was made. The *drawer* changed, and nobody thought of the old keys.
- No list of links existed, and none could exist. The only safe link is one that ends soon.
- No list of data existed either. So no one could notice that private files stood next to brochures.
- The green tick answered one question. Everybody read it as the answer to all questions.

The colleague of 2021 did a good job for a drawer full of brochures. The father built a helpful page. **Every step was reasonable on its day. Nobody had the job of looking again.**

## 5 · The repair

"Two repairs," says Trivikram. "The keys, and the cupboard."

"Three," says Mandira. "The families."

### Phase A · Stop the harm

This is the plan for Thursday and Friday.

| Action | Side effect |
|---|---|
| Change both master keys at 10:52; all 63 known links die | 41 schools have dead links. 29 of them call |
| Ask the search engine to remove the results and its stored copies | It takes two days. Other search engines need their own request |
| Copy logs and files to a closed place for evidence | One more copy of private data, so it gets an owner and an end date |
| Move the 768 private files out of the drawer | Two handovers to partners are late by a day |
| Ask the legal adviser which offices must be told, and by when | Some duties start within hours, so this call happens *before* lunch |
| Write to the families in plain words | Three days with four people on the telephone |

About the law, there's one rule at Tala Chabi: ask your legal team, because rules differ by country and they change.

In India, for example, the data protection rules of 2025 come into force in stages. They ask you to tell the board and the people concerned without delay, with a detailed report within 72 hours. Another direction, from CERT-In, asks for a report of certain incidents within 6 hours. Check the current rules with your legal team.

The letter to the families isn't a legal text. It has five short parts:

1. What happened, in two sentences.
2. Which data about your child was open: line by line, not "certain data".
3. What we know, and what we don't: "Before 1 May, we have no records."
4. What you can do: be careful with calls that mention the application. We'll never ask for a fee by telephone.
5. Who answers your questions: a name, a number, and hours after work.

"No sentence that begins with *We take your privacy very seriously*," says Damayanti. "They'll decide that themselves."

### Phase B · Close the door for good

This takes four weeks. It starts with the shoe.

**1. A list with owners.**

Every store gets one row in a data map. It's an ordinary table. The clever part is what you may *not* leave empty.

```sql
CREATE TABLE data_map (
  store        text PRIMARY KEY,
  holds        text NOT NULL,
  owner        text NOT NULL,              -- a role that a person fills today
  class        text NOT NULL CHECK (class IN ('public', 'internal', 'personal', 'special')),
  delete_after integer NOT NULL CHECK (delete_after > 0),   -- days
  last_checked date NOT NULL
);

SELECT store, owner, class, last_checked
FROM   data_map
WHERE  last_checked < CURRENT_DATE - 90
ORDER  BY (class IN ('special', 'personal')) DESC, last_checked;   -- private data first
```

The query is the weekly question: which stores hasn't their owner looked at for 90 days? A comparison with the cloud's own list finds stores that aren't in the map at all.

This picture shows where the team began. Up means more sensitive. Right means that more people are concerned.

```mermaid
quadrantChart
  title Which store first
  x-axis "Few people" --> "Many people"
  y-axis "Harmless" --> "Sensitive"
  quadrant-1 "Guard, shorten, delete"
  quadrant-2 "Guard and shorten"
  quadrant-3 "Look once a year"
  quadrant-4 "Publish openly"
  "Applications": [0.9, 0.92]
  "Old test copy": [0.75, 0.85]
  "Interview lists": [0.3, 0.7]
  "Staff rota": [0.2, 0.3]
  "Brochures": [0.85, 0.08]
```

**2. Keep less.**

Mandira's team kept every application since 2020: 287,000 in total. "In case the child comes back," says Damayanti.

They ask for each kind of data: who still uses it, and who demands that we keep it? Accepted applications belong to the schools. The others are deleted one year after the season, once the legal adviser has agreed. What stays: 64,000.

**3. Two houses in place of two drawers.**

Brochures move to a public website storage. There, everything is public *on purpose*, and nobody needs a link with a signature. Private files stay in an account that can't make master-key links at all. This Bicep code describes it. Check the current docs for the newest version.

```bicep
param location string = resourceGroup().location

resource vault 'Microsoft.Storage/storageAccounts@2026-09-01' = {
  name: 'setuprivate'
  location: location
  sku: { name: 'Standard_ZRS' }
  kind: 'StorageV2'
  properties: {
    allowBlobPublicAccess: false       // nobody without a sign-in or a link
    allowSharedKeyAccess: false        // no master key, so no links signed with it
    minimumTlsVersion: 'TLS1_2'
    sasPolicy: {
      sasExpirationPeriod: '00.01:00:00'   // days.hours:minutes:seconds, so 1 hour
      expirationAction: 'Block'            // longer links are refused
    }
  }
}

resource cleaning 'Microsoft.Storage/storageAccounts/managementPolicies@2026-09-01' = {
  parent: vault
  name: 'default'
  properties: {
    policy: {
      rules: [
        {
          name: 'handover-files-live-30-days'
          type: 'Lifecycle'
          enabled: true
          definition: {
            filters: { blobTypes: [ 'blockBlob' ], prefixMatch: [ 'handover/' ] }
            actions: { baseBlob: { delete: { daysAfterModificationGreaterThan: 30 } } }
          }
        }
      ]
    }
  }
}
```

- `allowSharedKeyAccess: false` is the strongest line. If you leave it out, it counts as *true*.
- "Only until Friday" is now a rule and not a hope. Files in `handover/` are deleted after 30 days. If soft delete, versions or backups are on, copies live longer, so count these days too.
- Before you switch the master key off, look in the logs for programs that still use it. At Shiksha Setu, there were two.

**4. A short link, made on demand.**

The admissions app checks the right first. Then it signs a link for one file. This is the C# method.

```csharp
public async Task<Uri> LinkForAsync(string blobName, SchoolUser user)
{
    if (!await _rights.MayReadAsync(user, blobName))         // first the right...
        throw new UnauthorizedAccessException();

    var now = DateTimeOffset.UtcNow;
    UserDelegationKey key = await _service.GetUserDelegationKeyAsync(
        new BlobGetUserDelegationKeyOptions(now.AddMinutes(20))
        { StartsOn = now.AddMinutes(-5) });                  // ...signed with our sign-in

    var blob = _service.GetBlobContainerClient("applications").GetBlobClient(blobName);
    var sas = new BlobSasBuilder
    {
        BlobContainerName = blob.BlobContainerName,
        BlobName = blob.Name,
        Resource = "b",                                      // one blob, never "c"
        StartsOn = now.AddMinutes(-5),                       // clocks differ a little
        ExpiresOn = now.AddMinutes(15),
        Protocol = SasProtocol.Https
    };
    sas.SetPermissions(BlobSasPermissions.Read);             // read, never list

    var parts = new BlobUriBuilder(blob.Uri)
    {
        Sas = sas.ToSasQueryParameters(key, _service.AccountName)
    };
    return parts.ToUri();
}
```

- The app signs with its own identity. There's no master key in any setting.
- Older versions of the library take the two times directly, without the options object.
- A link can still be passed on. But after 15 minutes, it's only noise.
- If you must stop such links earlier, you can revoke the delegation keys of the account.

**5. A test that reads links.**

This check runs in the pipeline over code, settings and web pages. It finds links that open too much.

```python
from datetime import datetime, timedelta
from urllib.parse import urlsplit, parse_qs

def complaints(link, max_life=timedelta(hours=1)):
    q = {k: v[0] for k, v in parse_qs(urlsplit(link).query).items()}
    if "sig" not in q:
        return []                                  # not a sharing link
    out = []
    if q.get("sr") != "b":
        out.append("opens more than one file")
    if set(q.get("sp", "")) - {"r"}:
        out.append("allows more than reading: " + q["sp"])
    when = lambda s: datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ")
    if "st" not in q or "se" not in q:
        out.append("no start or no end")
    elif when(q["se"]) - when(q["st"]) > max_life:
        out.append(f"lives for {(when(q['se']) - when(q['st'])).days} days")
    return out

base = "https://store.example/exchange/brochure.pdf"
old = base + "?sr=c&sp=rl&st=2021-08-03T09:00:00Z&se=2031-08-03T09:00:00Z&sig=REMOVED"
good = base + "?sr=b&sp=r&st=2026-08-20T09:00:00Z&se=2026-08-20T09:20:00Z&sig=REMOVED"

print(complaints(old))
print(complaints(good))
assert len(complaints(old)) == 3 and complaints(good) == []
```

For the old link, it prints three complaints. The last one says `lives for 3652 days`. For the good link, the list is empty.

**6. A guard for the settings, and a look from outside.**

Settings drift. Someone needs something quickly on a Friday. So a policy refuses the two dangerous settings for *every* storage account, new or old.

```json
{
  "if": {
    "allOf": [
      { "field": "type", "equals": "Microsoft.Storage/storageAccounts" },
      { "anyOf": [
        { "field": "Microsoft.Storage/storageAccounts/allowSharedKeyAccess", "notEquals": "false" },
        { "field": "Microsoft.Storage/storageAccounts/allowBlobPublicAccess", "notEquals": "false" }
      ] }
    ]
  },
  "then": { "effect": "deny" }
}
```

The brochure house has a written exception. Existing accounts aren't changed by `deny`. They show up as non-compliant until somebody repairs them. So begin with `audit`, count, repair, and switch to `deny` later. [Policy in depth](#az-governance-policy) explains the steps.

Then there's a small robot of their own. Every hour, it tries to open private addresses from outside, without a sign-in and with an old link. It must always fail. If it succeeds once, Mandira's phone rings. It only visits their own accounts, with written permission.

> **Wait, why this?** Somnath asks: *"Why do we use links at all? Let the app fetch the file and hand it over. Then no link can escape!"*
>
> **Reasons and costs** (Padmaja):
> - He's right for small and very private files. The app can check each request, and write down who read what.
> - But with links, large files don't flow through the app. In admission week, that's 900 gigabytes.
> - *When handing over by the app is better:* health data, few readers, or a rule that every reading must be logged with a name.
> - *When a public address is better:* things that everybody may see. A signature on a brochure only teaches people to pass signatures around.

### The design after

Public things are public, private things are private, and no drawer is both.

```mermaid
flowchart TD
  parent["Parents and<br/>search engines"]
  school["School office<br/>signed in"]
  app["Admissions app<br/>checks the right"]
  public["Public house<br/>brochures only"]
  private["Private house<br/>no master key"]
  map["Data map<br/>owner, class, end date"]
  policy["Policy<br/>refuses open settings"]
  probe["Own robot<br/>tries from outside"]
  parent --> public
  school --> app
  app -- "one file, 15 minutes" --> school
  school -- "short link" --> private
  policy --> private
  map --> policy
  probe -- "must always fail" --> private
```

### Did it work?

These are the numbers at the end of August.

| Measure | Before | After |
|---|---|---|
| Links that live longer than one hour | 63 known | 0, and the storage refuses them |
| Private files next to public ones | 768 | 0 |
| Applications that are kept | 287,000 | 64,000 |
| Stores with a named owner | 18 of 29 | 21 of 21; 8 were deleted |
| "Which data do you have about my child?" | 9 working days | 4 minutes |
| Time until an open store is noticed | 48 days, by a mother | At most 1 hour, by their own robot |

And what got worse?

- **15 minutes were too short** for big files on slow village lines. For big files, it's now 50 minutes, just under the limit of the storage.
- **Schools must sign in** to get private files. In the first week, there were 112 forgotten passwords.
- **Somebody missed a deleted file.** A teacher wanted to compare five years of applications. Now there's a yearly table with counts and no names. It's what she needed anyway.
- **The policy stopped a new project** for two days. The exception form now has five lines and an answer on the same day.

## 6 · Same trick, five other places

Here are five other cupboards. For one of them, more locks would be the wrong idea.

### Scenario 1 · Machine maker: the drawing that travels

A company builds packing machines. It sends drawings to 60 suppliers with sharing links, about 400 a month. A supplier forwards the mail to its own supplier. Three months later, a competitor's machine has a very familiar gearbox.

Nobody has broken in here either. The links were valid for a year, and nobody could see who used them.

What fits is a **portal with sign-in for each supplier**. A drawing opens for a named person, and the name of the company is printed faintly across it. The link from the mail leads only to the sign-in page.

Watch the small suppliers. If a workshop with three people needs a new password for each customer, they'll ask for the drawing by messenger. Let them sign in with a code by mail, and give access for the length of the order.

### Scenario 2 · Film: the episode before the premiere

A studio sends the last episode of a series to 14 partners for subtitles. The file has 22 gigabytes, and the premiere is in nine days. One early copy on the internet would spoil it.

A link for 15 minutes doesn't help, because the partner needs the film for a week. So the studio limits other things. Partners get a **version of low quality** with a mark that's different for each of them. They watch it in a player that streams and doesn't download.

If a copy appears, the mark shows where it came from. This guard doesn't stop the leak. It makes everybody careful, and it makes the search short.

Watch the good colleagues who ask for "the real file, just this once". Agree beforehand who may say yes, and write each yes down.

### Scenario 3 · AI assistant: the index that forgot the rules

A consulting firm lets its staff ask an assistant about 300,000 internal documents. To make this fast, a program copies all texts into a search index. The original folders have careful rights. The index has one drawer for everything.

A trainee asks, "What do managers earn here?" The assistant gives a friendly and complete answer.

The copy lost its rights. The fix: store **the rights next to each piece of text**, and filter by them *before* the assistant sees anything. A sentence in the instructions such as "don't talk about salaries" is no lock. See [guards for AI](#aic-c10).

Watch deletion as well. If a document disappears from the folder, it must disappear from the index too. The data map needs a row for the index, because an index is a store.

### Scenario 4 · Bank: the test copy

A bank tests its new app with a full copy of the customer database: 1.2 million people. The real database has all guards. The test system has a shared password, so that the 40 testers can work.

It's the forgotten copy from the family above. The data is the same, and the lock isn't.

The best guard is that **the real data never goes there**. A small generator makes 5,000 invented customers, including strange ones: very long names, birthdays on 29 February, accounts below zero. Testers like it more than real data, because each strange case is there on purpose.

Watch the one test that truly needs real data, such as a check before a big move. Do it in a closed place with the same guards as production, for a named number of days. Then delete the copy, and let a second person confirm it.

### Scenario 5 · City: the bus times behind a lock

A city has 90 data sets for the public: bus times, playgrounds, trees. After reading a story like this one, the new team locks everything. Links last one hour, and developers must sign in.

After a month, three bus apps stop working. A student who draws maps gives up. And somebody copies the data once a week and shares it on his own page, with old times.

Here the usual guard is **wrong**. This data has no secret. It *wants* to be read. The better choice is a public address that never changes, a clear licence, and fast delivery.

The guard moves to another place: the **door in**. Before a data set is published, a person checks that no names are hidden inside. A list of trees is harmless. A list of trees with the telephone numbers of their sponsors isn't.

## 7 · A new key on the board

**Tuesday, 1 September. Tala Chabi.**

Mandira has come herself. She puts a small box on the table. Inside is the red shoe.

"We've emptied the lost property," she says. "I made a list, as you taught me. What is it, whose is it, until when do we keep it? We had 43 umbrellas, a trumpet and this shoe. The trumpet had an owner! She's a dentist now. She cried a little."

"And the shoe?" asks Somnath.

"Nobody uses it. Nobody asks for it. No law tells me to keep it." Mandira smiles. "I couldn't throw it away. So I'm handing it over to you, with an owner and an end date."

A paper label hangs on the shoe. *Owner: Somnath. Class: harmless. Delete after: one year.*

Somnath is so proud that he forgets to be offended.

He opens the red notebook. Under *genius in a hoodie* he writes: *There was nobody. The cupboard stood on the pavement, and the door had been open since before I had this job.* He thinks. "It's almost worse," he says. "I'd like to be angry with somebody."

"That's why people invent the hoodie," says Damayanti.

Trivikram chooses the key for the board. It's a tiny one, from a letter box. Kalindi writes the label.

*"One small key for one small drawer. We never tried it on the big door."*

Mandira looks at it for a long time. "The mother has written to me," she says. "She found the swimming certificate. It was in the shoe cupboard."

At half past four, the telephone rings. A man speaks, and he keeps his voice low, as if someone could hear him.

"Shrinivas Kamath, Godown Grid. We look after 85 grain stores. Somebody is changing our numbers at night." He stops. "The account belongs to a colleague. He left us in March. And now everybody here says that they always knew."

Damayanti puts her tea down. "What do they know?" she asks.

It's quiet on the line. "That," says Shrinivas, "is why I'm calling."

**→ Next: [Case 9 · The colleague who left in March](#lock-c09)**

## Which guard, when

Start with the question "who should be able to read this?", and then look here.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| Everybody may read it | A public address, in its own account | A public container with public files only | A long link in a mail |
| One person needs one file now | A link for one file and some minutes | Handing it over through the app | A link for the container |
| A partner needs files for weeks | A sign-in for each partner | A link tied to a stored policy that you can cancel | A link for a year |
| Nobody knows what's stored | A data map with owners | A one-day search, sorted by risk | A posture tool |
| Settings drift | Policy that refuses | Policy that reports, with a weekly reader | A rule in a wiki |
| Old data | Automatic deletion | A clean-up day twice a year | "We might need it" |

The three layers in one line each:

- **Stop:** no master key, no long links, and no drawer with two purposes.
- **Notice:** your own robot tries the door each hour, and listing from outside is an alert.
- **Limit:** what you've deleted can't leak.

## Use it in your own project

This list for Monday needs no new tool.

- [ ] List all storage accounts and buckets. Write an owner next to each one. Count the empty lines.
- [ ] Search your code, wiki and mails for links with a signature. Read `sr`, `sp` and `se` in each.
- [ ] Check in the logs who still uses the master key.
- [ ] Turn on the read logs for your most private store, and decide how long you keep them.
- [ ] Find one export that was "only until Friday". Delete it.
- [ ] Type your own company's name and the word "confidential" into a search engine.
- [ ] Ask your legal team: if we leak data at 10:00, whom must we tell, and by when? Write the answer on one page.

Here's the policy, ready to copy.

```markdown
# Data and links: our rules

## Context
- One link for one file once opened 4,870 files for years.
- Nobody could say which data was where, or who owned it.

## Decision
- Every store has an owner, a class and a number of days until deletion.
- Public and personal data never share a storage account.
- Links open one file, for reading, for at most one hour.
- The master key is switched off. A cloud policy checks this.
- Exports go to "handover" and are deleted after 30 days.
- A robot tries our private stores from outside each hour. It must fail.

## Consequences
- Good: a lost link is worthless after an hour.
- Bad: partners must sign in, and old programs need changes.

## When we look again
- More than five exceptions are open, or after one year.
```

The automatic check for the pipeline is the Python script from the repair above. Give it all files of a repository, and let any complaint stop the release. For the running system, this KQL query finds listing from outside. Any row deserves a look.

```kusto
StorageBlobLogs
| where TimeGenerated > ago(1h)
| where OperationName == "ListBlobs" and StatusCode startswith "2"
| where AuthenticationType in ("SAS", "DelegationSas", "Anonymous")
| summarize lists = count() by AccountName, CallerIpAddress, UserAgentHeader
```

These tools fit. Check the current docs, because names and features change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Find dangerous settings | Defender for Cloud | Prowler, ScoutSuite | A monthly look with a checklist |
| Refuse dangerous settings | Azure Policy | Open Policy Agent, Checkov | A review of each change |
| Know which data is where | Microsoft Purview | OpenMetadata, DataHub | One table with an owner for each row |
| Delete on time | Lifecycle rules of the storage | A nightly job | A date in the calendar of the owner |

## In plain English

Think of a large family house with a cupboard in the entrance.

Years ago, the cupboard held umbrellas. The grandmother gave a key to the neighbour, so that he could take an umbrella when it rained. "Keep it," she said. "It's only umbrellas."

Then the family grew. Someone needed space for the photo albums. Someone put the school certificates there, and later the doctor's letters. The cupboard had a lock, so everybody felt safe. Every evening, the father shook the door. "Locked," he said. It was true each time.

The neighbour still had his key. He'd forgotten it himself. One day his nephew found it and thought, *how kind, a library.*

Nobody was bad here. The key was right for umbrellas. But nobody thought of the neighbour when the first album went in.

**Where this example does not fit.** You can ask the neighbour for the key. A link can be copied a thousand times, and no one can count the copies. So you can't collect it. You can only change the lock.

## How to use this in an interview

These sentences show that you look behind the green tick.

- "Private means that nobody gets in without a key. My next question is how many keys exist."
- "I read a sharing link in three parts: what it opens, what it allows, and when it ends."
- "I'd rather sign links with the app's identity than with the account key. Then I can switch the key off."
- "The cheapest protection for data is to delete it. So I ask who still needs it."
- "Policy as code stops the next mistake. The data map tells me where the last one is."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "The cloud provider takes care of security" | "Of the building, yes. The settings, the links and the data are ours" |
| "The address is so long that nobody can guess it" | "Nobody has to guess it. It gets forwarded, logged and indexed" |
| "We encrypt everything at rest" | "Good against stolen disks. A valid link still gets the readable file" |
| "Let's delete it before anyone notices" | "First close it and keep the evidence. We must be able to say who's concerned" |

**Follow-up question:** *"How do you call back a sharing link that has already been sent?"*

A good answer: it depends on who signed it. A link signed with the account key only dies when I change that key, and then all other links from this key die too. If it was tied to a stored access policy on the container, I can remove that policy. If it was signed with a user delegation key, I can revoke those keys, and it ends within days anyway.

That's why I decide *before* sending how I'll call it back.

## Check your understanding

Eight questions, and one of them is about you.

1. The portal says "anonymous access: off". What do you know now, and what don't you know?

   <details><summary>Answer</summary>

   You know that nobody can read without a key, a sign-in or a link. You don't know how many links and keys exist, what they open, and until when. You also don't know what's stored there.

   </details>

2. A link has `sr=c`, `sp=rl` and `se` in the year 2031. Say in one sentence what it does.

   <details><summary>Answer</summary>

   Until 2031, whoever holds it can see the list of all files in the container and read each of them.

   </details>

3. It's 16:00. You learn that a list with customer data is open through a link. What would you do first, and why?

   <details><summary>Answer</summary>

   Make the link invalid at its source, by changing the key that signed it. This stops all holders at once, also the unknown ones. Then save the logs and the files for evidence, ask search engines to remove copies, and call the legal team on the same day, because some duties have short time limits.

   </details>

4. The logs go back 90 days, but the file was open for 16 months. What do you tell the people concerned?

   <details><summary>Answer</summary>

   Both facts. "In the last 90 days, we saw these visits. For the time before, we have no records." Don't write "there's no evidence of misuse" if you couldn't have seen it.

   </details>

5. A team wants to keep all applications "for statistics". What would you do first, and why?

   <details><summary>Answer</summary>

   Ask which statistics they really make. Usually counts are enough: per year, per district, per school. So make a table without names and delete the rest after the agreed time. Then the value stays, and the risk goes.

   </details>

6. Why did the policy begin with `audit` and not with `deny`?

   <details><summary>Answer</summary>

   Nobody knew what would break. In audit mode, the policy only reports. The team counted the accounts, repaired them, wrote down the exceptions, and then switched to deny. A guard that stops good work on the first day gets switched off on the second.

   </details>

7. You find a storage account called `test2final`. Nobody knows it, and it has customer data inside. What would you do first, and why?

   <details><summary>Answer</summary>

   Close access to it, but don't delete it yet. If someone needs it, they'll call, and then you have an owner. Look at the logs: who reads it, and who has read it? If nobody claims it in the agreed time, delete it and write that down.

   </details>

8. Why isn't a strong lock the right answer for the city's bus times?

   <details><summary>Answer</summary>

   The data has no secret, and its value comes from being used. Locks break the apps and make people publish old copies. The care belongs before publishing: does the data set contain anything about persons?

   </details>

## Key takeaways

- **"Private" answers one question only.** Ask also which keys and links exist, and what's inside.
- **A link should open one file, for reading, for minutes.** Nobody can count long links, so nobody can call them back.
- **To stop a link signed with the master key, change the key.** Do that first, and accept the noise.
- **Public and private data never share a drawer.** Sooner or later, someone confuses them.
- **Every store needs an owner, a class and an end date.** What you've deleted can't leak.
- **Tell people quickly, in plain words, and say what you don't know.**
- **A setting that was right once must be checked again.** Let a policy do it, and a robot from outside.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The colleague who left in March](#lock-c09)
- [Storage on Azure, slowly](#azs-storage)
- [Azure Policy and governance](#az-governance-policy)
- [Private endpoints: when the internet shouldn't reach a store at all](#sec-zero-trust/h-private-endpoints-and-vnet-integration)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Which of our drawers began with umbrellas, and what's in it today?
2. What do we keep "in case the child comes back"?

## Sources

- Microsoft, sharing links (SAS), how they work and how to stop them: https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview
- Microsoft, expiration policy for sharing links: https://learn.microsoft.com/en-us/azure/storage/common/sas-expiration-policy
- Microsoft, prevent anonymous read access: https://learn.microsoft.com/en-us/azure/storage/blobs/anonymous-read-access-prevent
- Microsoft, switch off the account key: https://learn.microsoft.com/en-us/azure/storage/common/shared-key-authorization-prevent
- Microsoft, storage log table: https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/storagebloblogs
- Wiz, 38 terabytes of private data behind one link: https://www.wiz.io/blog/38-terabytes-of-private-data-accidentally-exposed-by-microsoft-ai-researchers
- OCC about Capital One: https://www.occ.gov/news-issuances/news-releases/2020/nr-occ-2020-101.html
- OWASP Top 10:2025: https://owasp.org/Top10/2025/0x00_2025-Introduction/
- India, Digital Personal Data Protection Rules 2025: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- EY about these rules: https://www.ey.com/en_in/insights/cybersecurity/transforming-data-privacy-digital-personal-data-protection-rules-2025
