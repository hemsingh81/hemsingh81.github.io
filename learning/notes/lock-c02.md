---
title: Chaska · Case 2 · The key nobody took back
track: The Security Case Files
date: 2026-12-23
summary: A cloud bill triples in one weekend, while the offices are closed and the cooks are at home. Forty big machines are running, and nobody at Chaska has started them. And why is the jar of pickle half empty again?
guess: C
decide: A
---

A company deletes a secret from its code within nine minutes, and feels safe for 14 months. Then forty strange machines start on a Friday night. This case shows what a leaked key really needs, how to change a key without stopping anything, and how to have far fewer keys. A jar of mango pickle knows the answer from the start.

## Learning objectives

After reading this page, you'll be able to:

- Say what to do first when a secret has leaked, and why cleaning the code comes later.
- Work out what a key could open, and what it really did open.
- Change a key without downtime, with two valid keys and a waiting time.
- Replace stored keys with managed identity and workload identity federation.
- Put scanning in three places: before the push, in the history, and in the list of keys.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Fourteen months ago, a developer at Chaska put a cloud key into a program by mistake. Nine minutes later, the next commit (saved change) took it out. Everybody thought that it was gone. But a code repository remembers every version. In February, Chaska makes this repository public. After 22 minutes, a visitor finds the key and uses it. It starts 40 machines, and the bill triples.

**The key was deleted from the file. It was never made invalid. And it opened everything.**

The repair: make the key invalid first. Then give programs an identity that needs no stored key, keep the few remaining keys in a vault with an owner, and give each one a small job.

This card sums up the case.

| Card | The key in the history |
|---|---|
| The trick | Somebody finds an old secret in code, a log or a chat, and tries if it still works. Often, it does |
| What was trusted | "We removed it, so it's gone" |
| Who should have checked | The owner of the key: is it invalid now, and did somebody try it? |
| First sign in the logs | A program's identity works from a new network, or does something it has never done |
| Guard that stops it | No stored keys: managed identity and federation. For the rest, scanning before the push |
| Guard that notices it | An alert for a program's identity on a new network, and for tries with retired keys |
| Guard that limits the damage | One small job for each key, short lifetimes, and limits for cost and machines |
| Cheapest first step | A list of all keys with owner, age and rights |
| What the guards can't do | Undo what was read before the key became invalid |

> **Related tracks:** [Managed identity and Key Vault](#sec-managed-identity) · [Federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [Secret scanning](#sec-devsecops/h-secret-scanning-and-push-protection) · [Secrets in Kubernetes](#k8s-secrets-config)

## Words you need

Keys have many names. These are the ones we need.

| Word | Simple meaning |
|---|---|
| Secret | Any text that opens something: password, key, token, certificate file |
| Commit | One saved change in a code repository. The old version stays in the history |
| Revoke | Make a key invalid at the place that checks it |
| Rotate | Bring in a new key, move everybody to it, and revoke the old one |
| Scope | What a key may do, and where |
| Blast radius | Everything that can be harmed if this one key is stolen |
| Service principal | An account for a program, not for a person |
| Vault | A guarded store for secrets, with access rules and a log |
| Managed identity | An identity that the cloud gives to a machine or program. There's no key to store |
| Workload identity federation | The cloud trusts a short-lived proof from another system, such as a build service |
| Push protection | A check that stops a commit with a secret *before* it reaches the server |

## 1 · The call

**Monday, 16 February 2026, 10:00. Tala Chabi, Lucknow.**

Vikramaditya Sen puts two things on the long table. One is a printed bill. The other is a big glass jar of mango pickle, half full. He keeps his hand on the jar.

"I'm head of engineering at Chaska," he says. "We bring hot lunch to 900 office canteens. I need help with the bill. The pickle is private."

"Then why did you bring it?" asks Kalindi Sharma, very politely.

He sighs. "My mother sends me one jar a month. It stands in the office fridge. That fridge has a *number lock*. And every Monday, somebody has eaten from my jar! So now it travels with me."

"How does somebody know the number?" asks Damayanti.

"Nobody knows it! When we got the lock, there was a note with the number on the door. It hung there for one day. It looked terrible, so I took it away myself. That was in December. Not last December. The one before."

Damayanti looks at him for a moment. Then she looks at the bill. "Later," she says. "What did you trust?"

"That nothing happens at the weekend," says Vikramaditya. "Our customers are *offices*."

But something did happen. A normal Saturday and Sunday cost Chaska 96,000 rupees in the cloud. This one cost 290,880.

"Saturday was Valentine's Day," says Padmaja Reddy. "You had free gulab jamun for two."

"For the offices that work at night. Yes. It was a big success!" He looks worried. "Do you think that was it?"

"Or a genius," says Somnath Bose. The red notebook is already open. "In a hoodie. He's taken over the whole cloud."

Digambar moves the jar a little to the side, and four glasses of tea take its place. "With that," he says and nods at the pickle, "you need parathas, sir." He takes the empty glasses from Friday with him.

Ratnakar Jena asks for the numbers. He writes the time on the top of the page. "Ten-fourteen, minus four. Ten-ten."

| What | Value |
|---|---|
| Canteens | 900 |
| Developers | 31, in five teams |
| Cloud cost on a normal day | 48,000 rupees |
| Normal weekend | 96,000 rupees |
| **This weekend** | **290,880 rupees**, about three times as much |
| Big machines that run right now | 40, for 100 rupees an hour each |
| So each hour costs extra | 40 × 100 = 4,000 rupees |
| Who started them? | An account called `kitchen-deploy`. It isn't a person |

"What's `kitchen-deploy`?" asks Padmaja.

Vikramaditya calls the office. Then he calls the office again. "It's an account for programs," he says. "Three of our jobs may be using it. Or four."

**Your guess.** Nobody at Chaska started these machines. What happened?

- **A.** The Valentine offer brought so many orders that the automatic scaling started more and more machines, without any upper limit.
- **B.** Somebody took over the laptop of a developer on Friday evening, and worked in the cloud with that person's open session.
- **C.** An old key was removed from the code long ago, but it was never made invalid, and somebody found it and tried it.

## 2 · How it should work

People prove who they are with a passkey. But how does a *program* prove who it is? This is Chaska's system, and each arrow needs an answer to that question.

```mermaid
flowchart TD
  repo["Code repository"]
  build["Build service<br/>tests and deploys"]
  cloud["Cloud<br/>doors check identity and rights"]
  web["Order website"]
  pics["Storage<br/>menu pictures"]
  orders["Storage<br/>order reports"]
  sms["Message partner<br/>another company"]
  repo --> build
  build -- "who are you?" --> cloud
  cloud --> web
  cloud --> pics
  cloud --> orders
  web -- "who are you?" --> sms
```

There are four kinds of answers. They get better from top to bottom.

| How a program proves itself | Lives for | What can leak |
|---|---|---|
| Key in the code | Until somebody thinks of it | The key, with every copy of the code |
| Key in a vault | Weeks or months | The key, but fewer places know it |
| Federation: a proof from the build service is exchanged for a ticket | Minutes to about an hour | Only a ticket that ends soon |
| Managed identity: the cloud itself knows its own machine | The ticket ends by itself | No key exists that you could lose |

And a key has a life. This is the most important picture of the chapter.

```mermaid
stateDiagram-v2
  [*] --> Valid: made, with owner and small job
  Valid --> Replacing: a new key is ready
  Replacing --> Invalid: nobody uses the old one
  Valid --> Invalid: leaked, no waiting
  Invalid --> Watched: every try rings a bell
  Watched --> [*]
```

- Look for a state called "removed from the code". It isn't there. The door doesn't read your code.
- There are two ways to "invalid". One is calm, and one is for a bad day.
- A retired key is still useful: whoever tries it shows you a forgotten job, or a visitor.

### One request, step by step

This is how a deployment works *without* a stored key.

```mermaid
sequenceDiagram
  participant J as Deploy job
  participant G as Build service
  participant I as Cloud identity service
  participant S as Storage
  J->>G: I need a proof of who I am
  G-->>J: Signed proof, repository menu, environment production
  J->>I: Here is the proof
  I->>I: Do I trust this signer, and this exact repository?
  I-->>J: Ticket for one job, ends soon
  J->>S: Upload picture, with the ticket
  S->>S: May this identity write here?
  S-->>J: Done
```

1. The build service knows which repository and environment a job belongs to. It signs that.
2. The cloud has one rule: "I trust proofs from this signer, but only for *this* repository and *this* environment."
3. The job gets a ticket. It's valid for a short time, and only for its own work.
4. Nothing is stored between two runs. So there's nothing to find.

### Who trusts whom

This is the list as it was on Friday, 13 February.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Cloud | Whoever shows the key of `kitchen-deploy` | Only: is the key valid? | The identity service |
| The team | That a deleted line is gone | **No** | Nobody |
| The team | That `kitchen-deploy` only uploads pictures | **No** | Its name sounds small |
| Publisher of the code | That today's files are the whole repository | **No** | A checklist about licences |
| Finance | That somebody reads the cost alarm | **No** | It goes to a shared mailbox |

### Its family

A secret gets out in many ways. The file is only the most famous one.

| Where it hides | Why nobody sees it |
|---|---|
| History of a repository | Today's version is clean |
| Build logs | A program prints all its settings when it fails |
| Chat and tickets | "I'll send you the password quickly" |
| Container images | A deleted file still lies in an older layer |
| Notebooks and screenshots | The key stands in an output cell or at the edge of the picture |
| Mobile apps and web pages | Everybody can unpack what you give out |
| Notes and memory of an AI assistant | It remembers what somebody pasted |

It's a big problem. GitHub counted more than 39 million leaked secrets on its platform in 2024. And GitGuardian, a company that sells scanners, tested old findings again. 64% of the valid secrets that it found in 2022 still worked years later.

## 3 · The day it went wrong

There are two days in this story, and 14 months lie between them.

### Why it looked right

It was December 2024. A new job had to upload the pictures of the menu, before a big customer opened on Monday. A developer tried it with the key in the program, saw that it worked, and saved. Nine minutes later came the thought: *this shouldn't be here!* The next commit moved the key into a setting. A colleague looked at it and wrote "good catch".

It *was* a good catch. The team had a rule, "no secrets in the code", and it was followed within nine minutes. The rule only forgot to say what happens to the key.

And `kitchen-deploy` had the right "Contributor" for the whole cloud account. With less, the first try had failed at 6 p.m., and nobody knew which right was missing. "We'll make it smaller later" is written in the ticket. The ticket is still open.

### What happened

This table puts the two days together.

| Time | Event |
|---|---|
| Wednesday 11 December 2024, 18:04 | The key is saved in the program |
| 18:13 | The next commit removes it |
| Friday 13 February 2026, 17:30 | Chaska publishes the repository of its menu page: "We've opened our code to the world!" |
| 17:52 | `kitchen-deploy` signs in from a new network |
| 17:58 to 18:20 | It looks at all storage, and opens 3 menu pictures |
| 23:52 | The first strange machine starts. Before midnight, there are 40 |
| Saturday 14 February | Valentine offer. Three extra web servers start automatically |
| Sunday 15 February, 03:00 | A cost alarm goes to a shared mailbox |
| Monday 16 February, 09:10 | Vikramaditya opens the mailbox |

### The war room

The pickle now stands next to the screen, with a sticker: *evidence*.

```plaintext
#case-2-chaska                                     Monday

padmaja     10:12  40 machines. nobody owns them. may I? please?
ratnakar    10:12  not yet. what else can that account do?
vikram      10:13  it uploads pictures
padmaja     10:14  it's Contributor. on EVERYTHING
vikram      10:14  ...it uploads pictures, and everything
somnath     10:15  a genius with a supercomputer. he calculates something evil
trivikram   10:15  where does kitchen-deploy keep its key?
vikram      10:16  not in the code! we took it out in 2024. I'm proud of that
damayanti   10:17  like the note on the fridge?
vikram      10:17  exactly like the
vikram      10:18  oh
ratnakar    10:19  4,000 rupees an hour. decide
```

### You decide

It's 10:20. The machines are running. You can do one thing first.

- **A.** Make the key of `kitchen-deploy` invalid right now, although three or four jobs will stop working and nobody knows exactly which.
- **B.** Make the repository private again and clean its whole history, so that no other person can find the key in there.
- **C.** Delete the 40 machines, because each minute costs money, and look calmly for the open door when they're gone.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. It closes the door for everybody who has a copy of the key, known or not. Yes, some jobs stop. Stopped jobs show you who uses the key, and nobody misses a menu picture for an hour. Four minutes later, you can delete the machines, and they won't come back.

**B.** The code was public for nearly three days. You can't know who has a copy. GitHub's own guide says it clearly: revoke or rotate the secret first. After that, you generally don't need to rewrite the history at all. Cleaning takes hours, and in these hours the key still works.

**C.** It feels wonderful, and Padmaja would love it. But the visitor still has the key. A small program can start 40 new machines within minutes, perhaps in a place where you don't look. And you've destroyed traces before anybody has read them.

</details>

## 4 · Following the tracks

At 10:20, Trivikram makes the key invalid. He also takes the rights away from the account, because a ticket that's already out can live on for an hour or so. At 10:24, after a copy of the list and of one disk, Padmaja may delete 40 machines. She does it one by one, because it's nicer. Then the work begins.

### Step 1 · Read the bill like a log

A bill is a very honest log. This query groups the cost of the weekend.

```sql
SELECT region, owner_tag,
       count(DISTINCT resource_id) AS resources,
       sum(cost_rupees)            AS rupees
FROM   cloud_cost
WHERE  usage_date IN (DATE '2026-02-14', DATE '2026-02-15')
GROUP  BY region, owner_tag
ORDER  BY rupees DESC;
```

| region | owner_tag | resources | rupees |
|---|---|---|---|
| far-north | *(empty)* | 40 | 192,000 |
| central-india | order-team | 212 | 96,000 |
| central-india | valentine | 3 | 2,880 |

- 40 machines × 48 hours × 100 rupees = 192,000 rupees. That's exactly the extra.
- They're in a region where Chaska has never had anything. And they have no owner.
- The Valentine offer cost 2,880 rupees. It needed three small servers.

The chart shows the cost of each day.

```mermaid
xychart-beta
  title "Cloud cost for each day, in thousand rupees"
  x-axis ["Wed", "Thu", "Fri", "Sat", "Sun"]
  y-axis "Thousand rupees" 0 --> 160
  bar [48, 48, 49, 145, 145]
```

### Step 2 · Who asked for the machines?

Every change in the cloud leaves a line in the activity log. This is the question in KQL.

```kql
AzureActivity
| where TimeGenerated > ago(4d)
| where Caller == "6f1c-kitchen-deploy"        // shortened: the ID of the account
| summarize Calls = dcount(CorrelationId), First = min(TimeGenerated), Last = max(TimeGenerated)
    by CallerIpAddress, OperationNameValue
| order by First asc
```

One call can write several lines (started, accepted, done). So the query counts the ID that they share. The answer has two very different groups. The times are changed to Indian time.

```plaintext
address         operation                              calls  first
build network   deployments/write                          6  Thu 11:20
203.0.113.77    storageAccounts/listKeys/action            2  Fri 17:58
203.0.113.77    virtualMachines/write                     40  Fri 23:52
```

- The same account works from two places. The first is known. The second has never been seen before.
- No laptop and no person appears. Somebody has the *key*, and that's enough.
- The second line is bad news. `listKeys` means that the visitor asked for the keys of two storage accounts. One key has given them two more.

"So if we'd only made *our* key invalid," says Vikramaditya, "they'd still have those two."

"Yes," says Trivikram. He writes two more labels.

### Step 3 · When did the key get out?

This log only keeps changes. So Trivikram also opens the sign-in log for programs. The first visit from the strange address was on Friday, at 17:52. What happened before? Vikramaditya looks at the calendar. At 17:30, the repository became public. That's 22 minutes.

"But I've read every file!" he says. "There's no key in there."

"May I look at the files that *aren't* in there?" asks Kalindi. She asks the repository for each change, ever, that touched a line with this key.

```plaintext
commits that touch the text of the key, all branches, all time

  9b41e07   2024-12-11 18:13   "read key from settings"      line removed
  3c7d2aa   2024-12-11 18:04   "upload menu pictures"        line added

files of today that contain it: 0
key of kitchen-deploy: made 2024-12-11, valid until 2026-12-11, changed 0 times
```

Nobody says anything. The key in the settings, the key in the history and the key in the visitor's hand are the *same* key.

### Step 4 · What could it open, and what did it open?

Now comes the most important table of such a day. The left side is about rights. The right side is about proof in the logs.

| Thing | Could the key open it? | Did it? |
|---|---|---|
| Start machines, everywhere | Yes | Yes, 40 |
| Menu pictures | Yes | 3 pictures were read |
| Order reports, with names of 5,200 customers | Yes, with the listed storage keys | Listed, but no file was opened |
| Payment data | No, it lies with the payment partner | No |
| New accounts and new rights | No | No. All lists were checked |

Who *read* a file stands in a third log, the storage log. In Azure, you must switch it on before the bad day, and Chaska had. Without it, you can only say "we don't know".

"Was listed but not opened" is a sentence for the legal team. Names of people are involved, so they decide if somebody must be told. The rules differ by country.

### Red herring: "The Valentine offer started the machines"

It fits so well! The offer began on Saturday, and the costs jumped on Saturday. Everybody remembers a company whose own scaling has produced a frightening bill. Orders were 40% higher than on a normal Saturday. And Vikramaditya *hopes* that it's true, because then it would be a success.

So Padmaja compares two things. The offer began on Saturday at 08:00. The first machine started on Friday at 23:52. And the scaling uses small servers, in one region, with the tag `valentine`. It has an upper limit of 12, and it reached 9.

**Ruled out.** The offer explains 2,880 rupees, which is 1% of the weekend. It only stood next to the real cause, on the same day.

### The root cause

**The key was deleted from the file, but never made invalid. And it opened everything.**

- The code and the door are two different places. A key is in the code, but only the *door* decides if it's valid. In 14 months, nobody told the door.
- "Removed" sounds like "finished". So nobody asked the next question, and no list showed that this key was still alive.
- Contributor on the whole account made a small mistake big. A key that can only upload pictures would've caused a funny menu, and not 40 machines.
- Publishing the repository was only the *trigger*. A former partner with an old copy could've used the key on any day before.

"But I took it away *myself*," says Vikramaditya. He looks at his jar. "I took the note away. And the number is still..."

"What's the number?" asks Damayanti.

"One, two, three, four," says Somnath and Padmaja, at the same moment. They've never been there.

## 5 · The repair

"How many keys do we have?" asks Trivikram, who has 40, and knows each of them.

"I don't know," says Vikramaditya. It's the best sentence of the day.

### Phase A · Stop the harm

These steps are finished on Monday evening.

| Action | Side effect |
|---|---|
| Make the key invalid, and take all rights from the account | Three jobs stop: menu pictures, invoices at night, and the deployment. The fourth job was a rumour |
| Renew the keys of the two storage accounts that were listed | Two more jobs must get the new key |
| Save the list of machines and one disk, then delete the machines | They cost about 234,000 rupees in all. The cloud provider looks at the case, but promises nothing |
| Search for anything the key has *made*: accounts, rights, sharing links, other keys | Two hours. It finds nothing more |
| Set the repository to private | The open-source friends ask what's wrong. They get an honest answer |
| Write down what was listed and what was opened, for the legal team | None |
| Give the three jobs a new key each, with one small right, for one week | Three keys for now, and none of them opens everything |

### Phase B · Close the door for good

This takes five weeks. It starts with a list, and not with a tool.

**1. A list of all keys.**

Each key gets a row: what it opens, who owns it, how old it is, and who used it last. This query finds the ones to worry about.

```sql
SELECT key_name, owner_team, opens, created_on, last_used_on
FROM   key_list
WHERE  invalid_on IS NULL
  AND (owner_team IS NULL
       OR created_on   < CURRENT_DATE - INTERVAL '90 days'
       OR last_used_on IS NULL        -- never used
       OR last_used_on < CURRENT_DATE - INTERVAL '30 days')
ORDER  BY created_on;
```

Chaska finds 47 living keys. 38 are older than 90 days, and 11 have no owner. Six haven't been used for a month, so they're made invalid on the same day. Nobody calls.

**2. The best key is no key.**

Two of the three jobs run inside the cloud. They don't need a key at all. The cloud knows its own machines. This is the whole change in C#.

```csharp
// before: new BlobContainerClient(connectionStringWithKey, "menu-pictures")
var identity = new ManagedIdentityCredential(ManagedIdentityId.SystemAssigned);

var pictures = new BlobContainerClient(
    new Uri("https://chaskamenus.blob.core.windows.net/menu-pictures"), identity);

await pictures.GetBlobClient("dal-makhani.jpg")
              .UploadAsync(BinaryData.FromStream(photo), overwrite: true);
```

There's no secret in the code, in the settings or in the history. But any code that runs on this machine can use its identity. So the right must be small here too. Then the storage account gets one more setting: access by key is switched off. Check first who still uses it.

**3. The build service shows a proof, not a key.**

The deployment runs outside the cloud, at the build service. Here, **federation** helps. This part of a Bicep file says whom the cloud trusts, and gives a small right. `location` and `menuPictures` are defined above it.

```bicep
resource deployer 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-menu-deploy'
  location: location
}

resource trust 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployer
  name: 'menu-production'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:chaska-example/menu:environment:production' // exactly this one
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}

resource mayWritePictures 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: menuPictures // one container, not the whole account
  name: guid(menuPictures.id, deployer.id, 'blob-writer')
  properties: {
    principalId: deployer.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions',
      'ba92f5b4-2d11-453d-a403-e96b0029c9fe') // Storage Blob Data Contributor
  }
}
```

And this is the job. It contains three IDs, and none of them is a secret.

```yaml
permissions:
  id-token: write      # the job may ask for a signed proof
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production      # with an approval by a second person
    steps:
      - uses: actions/checkout@FULL_COMMIT_SHA   # pin it, see Case 7
      - uses: azure/login@FULL_COMMIT_SHA
        with:
          client-id: ${{ vars.DEPLOY_CLIENT_ID }}
          tenant-id: ${{ vars.TENANT_ID }}
          subscription-id: ${{ vars.SUBSCRIPTION_ID }}
      - run: ./deploy.sh
```

- The line `subject` is the lock. If it's too wide, other repositories or branches can get in.
- GitHub repositories made after 15 July 2026 have ID numbers in the subject, too. Copy the form from the current docs.
- Whoever can change the deploy job can use its rights. So the environment needs an approval.

**4. The keys that must stay: two at a time.**

The message partner only offers keys. These go into a vault, and they're changed every 60 days. The trick for no downtime is simple. The partner accepts *two* keys at once. You change the one that nobody uses, move everybody over, wait, and only then change the other one.

This small simulation runs one hour. A job keeps a key in its memory for 10 minutes. It counts the failed calls of a patient and an impatient change.

```python
def one_hour(plan):
    """plan: minute -> list of (action, slot or key name, new value)"""
    partner = {"one": "k1", "two": "k2"}     # the partner accepts both
    vault = {"key": "k1"}                    # what jobs should use
    memory, read_at, failed = None, -99, 0
    for minute in range(60):
        for action, name, value in plan.get(minute, []):
            (partner if action == "partner" else vault)[name] = value
        if minute - read_at >= 10:           # the job reads the vault every 10 minutes
            memory, read_at = vault["key"], minute
        if memory not in partner.values():
            failed += 1
    return failed

patient = {5:  [("partner", "two", "k3")],   # nobody uses slot two
           6:  [("vault", "key", "k3")],     # everybody moves
           26: [("partner", "one", "k4")]}   # 20 minutes later: k1 is dead
impatient = {5: [("partner", "one", "k3"), ("vault", "key", "k3")]}

print("patient:", one_hour(patient), "failed calls")
print("impatient:", one_hour(impatient), "failed calls")
assert one_hour(patient) == 0
```

It prints 0 failed calls for the patient change, and 5 for the impatient one. After a leak, you choose the impatient way, and accept the five.

**5. Look for keys in three places.**

| Where | What it does | What it misses |
|---|---|---|
| Before the push | Stops the commit on the developer's side of the door | Kinds of keys it doesn't know |
| In the whole history, each night | Finds what's already in there | Keys in chats and tickets |
| In the key list | Finds keys that are alive, old or without an owner | Keys that nobody has written down |

This test shows why the history matters. It makes a small repository, repeats Chaska's nine minutes, and scans twice.

```python
import pathlib, re, subprocess, tempfile

SECRET = re.compile(r"demo_key_[0-9a-f]{16}")        # the form of our own keys

def git(folder, *args):
    who = ["-c", "user.name=demo", "-c", "user.email=demo@chaska.example"]
    return subprocess.run(["git", "-C", folder, *who, *args],
                          check=True, capture_output=True, text=True).stdout

def scan_today(folder):
    return {hit for f in pathlib.Path(folder).glob("*.py")
            for hit in SECRET.findall(f.read_text())}

def scan_history(folder):
    return set(SECRET.findall(git(folder, "log", "--all", "-p")))

with tempfile.TemporaryDirectory() as repo:
    git(repo, "init", "-q")
    program = pathlib.Path(repo, "upload_menu.py")
    program.write_text('KEY = "demo_key_0123456789abcdef"\n')
    git(repo, "add", "."); git(repo, "commit", "-qm", "upload menu pictures")
    program.write_text('KEY = os.environ["UPLOAD_KEY"]\n')
    git(repo, "add", "."); git(repo, "commit", "-qm", "read key from settings")
    print("today:", len(scan_today(repo)), "| history:", len(scan_history(repo)))
```

It prints `today: 0 | history: 1`. In a real project, take a ready scanner. It knows hundreds of forms of keys.

**6. Limits, for the day when a guard fails.**

- Machines may only start in one region. A policy refuses all others.
- The account has a limit for the number of big machines. 40 at once is impossible now.
- The cost alarm goes to the phone of the person on duty. In Azure, a budget only *tells* you, unless you connect an action to it.
- A repository goes public as a *copy without history*, after a scan and a look by a second person.

**7. Prove it.**

On Tuesday, Kalindi asks: "May I try your old key, please?" Vikramaditya signs the permission. The door says no. The bell rings, and 50 seconds later the person on duty calls her. She's delighted.

> **Wait, why this?** Vikramaditya asks: *"We have a vault now. Why don't we just put all 47 keys in there and go home?"*
>
> **Reasons and costs** (Padmaja, with her list of things she's switched off):
> - A vault protects the place where the key lies. It doesn't make the key smaller, and a program that reads it can still lose it.
> - A key that doesn't exist needs no owner, no change and no alarm.
> - *When a vault is the better option:* for partners who only offer keys, for certificates, and for old software that can't do anything else.
> - *When a plain setting is good enough for now:* in a test system with false data, with a key that opens only that.

### The design after

Each program has its own identity, and one small right.

```mermaid
flowchart TD
  repo["Repository<br/>push check, history scan"]
  build["Build service<br/>signs a proof"]
  idp["Cloud identity service<br/>trusts one repository"]
  pics["Menu pictures<br/>write only here"]
  menu["Menu job<br/>managed identity"]
  web["Order website<br/>managed identity"]
  night["Night job<br/>managed identity"]
  orders["Order reports"]
  vault["Vault<br/>9 keys with owner and date"]
  sms["Message partner"]
  bell["Bell<br/>new network, retired key, cost"]
  repo --> build
  build -- "proof" --> idp
  idp -- "short ticket" --> pics
  menu --> pics
  night --> orders
  web --> vault
  web --> sms
  idp --> bell
```

### Did it work?

These are the numbers after five weeks, on 23 March.

| Measure | Before | After |
|---|---|---|
| Living stored keys | 47 | 9, all in the vault |
| Keys without an owner | 11 | 0 |
| Keys older than 90 days | 38 | 0 |
| Accounts of programs with rights on everything | 4 | 0 |
| Time from "it leaked" to "it's invalid" | Unknown: 14 months | 4 minutes, in a practice |
| Failed calls during a key change | Nobody dared to try | 0 |

And what got worse?

- **Push protection stopped 23 commits**, and 9 of them were false alarms. Each one takes a developer about five minutes.
- **Rights that are too small** stopped the night job twice in the first week. Finding the missing right takes patience.
- **A deployment waits for a second person.** On average, that's 12 minutes.
- **Two old programs** can't use an identity. They keep a key, and a date in the calendar.

## 6 · Same trick, five other places

Keys lie everywhere. In one of these five places, the big search for keys is the wrong answer.

### Scenario 1 · Mobile app: the key in two million pockets

An app shows bus times and a small map. The key for the map service is packed into the app, and 2 million people have installed it. "It's hidden deep inside," says the team.

What you give to everybody isn't secret. Anyone can unpack an app. One day, the map bill is 30 times higher, because somebody uses the key for their own website.

So the app calls your own server, and only that server knows the key. It also counts: 60 maps a minute for each user are enough. If the map service must be called directly, use a key that only works for your app, and set a daily limit.

Watch old versions. When you make the old key invalid, the app of people who never update stops showing maps. Plan a kind message for them.

### Scenario 2 · Science: the notebook with the friendly output

Sixty researchers share notebooks: text, code and results on one page. To find a fault, somebody prints the settings. The key of a data archive stands in the output, under a pretty chart. The notebook goes to a journal, together with the article.

Scanning the code isn't enough here, because the key is in the *output*. So outputs are removed automatically before a notebook is shared, and the scanner reads all cells.

The better guard is a personal ticket for each researcher. It lives for eight hours and can only read. If it's printed in an article, it was dead long before the first reader.

Watch the comfort. Researchers work at midnight, on trains, on borrowed machines. If a new ticket takes more than a minute, they'll go back to one shared key.

### Scenario 3 · Water meters: 12,000 devices, one password

A town has 12,000 smart water meters. All of them use the same password, which was burned in at the factory. Someone opens one old meter from a rubbish heap, and can now speak for all of them.

Here, "revoke first" hurts: 12,000 meters fall silent. That's the price of one key for everybody.

For new meters, each device makes its own key in a small chip. The town keeps a list, and one stolen meter is one crossed-out line. The old ones get new software over the air, in groups of 200.

Until then, limit the damage. A meter may only *send* its own numbers. The server refuses impossible values, and it notices two meters with the same name in two streets.

### Scenario 4 · AI assistant: it never forgets a password

A help desk assistant can read tickets and restart printers. To make it useful, somebody has written an admin key into its instructions. Also, staff paste passwords into the chat: "Try it with this one."

Text that a model can read is text that it can repeat. A clever question may bring it out, and the chats are stored for a year. So the key mustn't be in the text at all.

The assistant asks for an *action*, "restart printer 12". A normal program checks if this user may do that, and uses its own managed identity. The model never sees a key. There's more in [the OWASP list for AI applications](#sec-owasp-llm).

Watch the stored chats. Run the scanner over them too, and make every key invalid that it finds.

### Scenario 5 · Web shop: the key that's meant to be seen

A small web shop buys a scanner. On the first day, it shows a red alarm: "Payment key in the public web page!" The team works through the night. They change the key, rewrite the history, and the shop can't take payments until noon.

But it was the *public* key of the payment partner. Many partners give you two. The public one stands in the page and can only begin a payment. The secret one stays on the server. The public key was never a secret.

So here, the usual guard was too much. The better choice is a short list: "These forms are public by design, says the partner's documentation, with this link." The scanner knows the list, and rings only for the secret kind.

Watch this list like a guest list. Each entry needs a reason and a name. Otherwise, one tired evening, somebody puts a real secret on it.

## 7 · A new key on the board

**Wednesday, 25 March 2026, 10:05. Tala Chabi.**

Vikramaditya Sen comes up the stairs with a jar of pickle. It's completely full.

"It's Wednesday," he says. "It was in the fridge the whole weekend. Look at it!"

"You've changed the number," says Damayanti.

"On that same Monday. And then I did what Ratnakar told me. A retired key is still useful." He gets a small notebook out of his bag. "I put a chair next to the fridge, and I wrote down who came and typed one, two, three, four."

"And?" asks Somnath. His pen is ready.

"The whole finance team. Two people from the board. The night guard. The man who repairs the lift. *My own deputy*, twice." He closes the notebook. "Nineteen people. In 14 months, nobody had told anybody. Everybody just remembered the note."

"Was there a hoodie?" asks Somnath.

"No. But my mother is very proud. She sends two jars now. One is mine. The other one stands on the table in the kitchen, without a lock, with nineteen spoons."

Padmaja nods slowly. "The best key is no key."

Damayanti opens the stuck drawer with her hairpin. She takes out a small flat key from a fridge that was made before Somnath was born. This time, Padmaja writes the label.

*We took the note away. The number still worked.*

The key goes on the board, next to the brass one from the hotel. "Two," says Trivikram.

Ratnakar looks at his watch. "Ten thirty-two, minus..."

He doesn't get any further. Somebody is running up the stairs.

**→ Next: [Case 3 · The invoice with the right logo](#lock-c03)**

## Which guard, when

Choose by the question "where does this program run?", and not by the tool you know.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| A key has leaked | Make it invalid, then search for what it did and made | Take its rights away | Delete the line, clean the history |
| Program inside the cloud | Managed identity with one small right | Key in a vault, changed every 60 days | Key in a settings file |
| Build service outside the cloud | Federation, bound to repository and environment | Short-lived key, only for the deploy step | A masked key in the settings of the build |
| Partner who only offers keys | Vault, two keys, practised change | Vault with a date in the calendar | A key that "we'll change one day" |
| Developers' own machines | Personal sign-in and push protection | A scan before the commit | A rule in the wiki |

The three layers, in one line each:

- **Stop it:** no stored keys, and a check before the push.
- **Notice it:** a bell for a new network, for a retired key and for strange costs.
- **Limit it:** one small job for each key, short lives, and a limit for machines and regions.

## Use it in your own project

Start on Monday with the list. It costs nothing.

- [ ] Write down ten keys that you know. For each: what does it open, who owns it, when was it changed?
- [ ] Choose the most powerful one. Practise making it invalid in a test system. How many minutes does it take?
- [ ] Scan the *whole history* of your three most important repositories, and make every finding invalid.
- [ ] Look for accounts of programs with rights on everything.
- [ ] Ask who gets the cost alarm on a Saturday night.

Here's a policy, ready to copy.

```markdown
# Policy 002: Keys and secrets

## Context
- A deleted line stays in the history. A key ends only when the door refuses it.
- We had 47 keys. 11 had no owner, and 4 opened everything.

## Decision
- A leaked key is made invalid first. We accept that jobs stop. Nobody needs to ask.
- Programs in the cloud use a managed identity. Pipelines use federation.
- All other keys live in the vault, with an owner, one small right and an end date.
- A repository becomes public as a copy without history, after a scan.

## Consequences
- Good: most keys don't exist any more. A leak costs minutes, not months.
- Bad: false alarms at the push, more work with small rights, slower deployments.

## When we look again
- When more than 10 keys are in the vault, or after any leak.
- When a partner offers something better than a key.
```

This automatic check guards the policy. It reads the key list each night. The first rule would have found Chaska's problem on 12 December 2024.

```python
from datetime import date

TODAY = date(2026, 2, 13)
keys = [
    {"name": "kitchen-deploy", "owner": None, "opens": "everything",
     "created": date(2024, 12, 11), "leaked": date(2024, 12, 11), "invalid": None},
    {"name": "message-partner", "owner": "order-team", "opens": "send messages",
     "created": date(2026, 1, 20), "leaked": None, "invalid": None},
    {"name": "old-printer", "owner": "office", "opens": "print",
     "created": date(2023, 5, 2), "leaked": date(2023, 6, 1), "invalid": date(2023, 6, 1)},
]

def findings(keys, today):
    for k in (k for k in keys if k["invalid"] is None):
        if k["leaked"]:
            days = (today - k["leaked"]).days
            yield f"{k['name']}: was in the code, and is STILL VALID after {days} days"
        if k["owner"] is None:
            yield f"{k['name']}: nobody owns it"
        if k["opens"] == "everything":
            yield f"{k['name']}: opens everything"
        if (today - k["created"]).days > 90:
            yield f"{k['name']}: older than 90 days"

for line in findings(keys, TODAY):
    print(line)
```

It prints four lines, all about `kitchen-deploy`. The first says: still valid after 429 days.

These tools fit. Check the current docs, because products change.

| Need | Azure and GitHub | Open source | The plain option |
|---|---|---|---|
| Identity without a key | Managed identity, workload identity federation | SPIFFE and SPIRE | One account for each job, never shared |
| Vault | Key Vault | OpenBao, HashiCorp Vault (check the licence) | The secret store of your build service |
| Scan | Secret scanning, push protection | Gitleaks, TruffleHog | A search for the form of your own keys |
| Limits | Azure Policy, quotas, budgets | Open Policy Agent | One region, one phone number for the alarm |

## In plain English

You give the key of your flat to a neighbour, so that she can water the plants. She writes on it, "Flat 12, blue door". One day, she loses it in the park.

What do you do? You could go to the park and look for the key. You could ask the park to cut the grass very short. Perhaps you even find it. But somebody may have made a copy in the meantime.

A calm person calls the locksmith and changes the lock. Then it doesn't matter where the old key is. It may lie in the park for a hundred years.

And next time, you don't give away the key of the whole flat. You put the plants on the balcony, and she gets a key for the balcony door.

**Where this example does not fit.** You notice when a key is gone from your pocket. A digital key can be copied, and the original stays where it was. So you'll never miss it. That's why you need a list, and a bell.

## How to use this in an interview

These sentences show that you've cleaned up after a leak, and not only read about it.

- "Revoke first, then investigate, then clean. The history isn't the door."
- "I ask what the key could do, and what it did. Those are two different lists."
- "I also look for what the key has *made*: other keys, accounts, sharing links."
- "In the cloud I use managed identity, and for pipelines federation with a narrow subject."
- "For the keys that remain, I use two slots, and I change the unused one first."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We removed it from the repository" | "Is it invalid at the provider? When was it last used, and from where?" |
| "The repository is private, so it's fine" | "Private means many laptops, forks and backups. A secret there has still leaked" |
| "Our secrets are in a vault, so we're done" | "The vault is for the few that must exist. First I try to remove the need for them" |
| "We change all keys once a year" | "Can we change one *today*, in minutes? That's the skill that counts" |

**Follow-up question:** *"You find a leaked key. If you make it invalid now, the shop stops for ten minutes. What do you do?"*

A good answer: I ask two quick questions. What can the key open, and was it used from an unknown place? If it opens customer data or everything, I make it invalid now and accept the ten minutes. If its right is tiny and nobody has used it, I bring in the second key first, and that takes an hour, not a week. I write down who decided, and why.

## Check your understanding

Eight questions. Please close the fridge.

1. A developer removes a key from the code nine minutes after the push. Which question must follow?

<details><summary>Answer</summary>

"Is the key invalid?" The history keeps the old version, and somebody may already have a copy. Only the service that checks the key can end it.

</details>

2. You get a message: "Your cloud key is in our public repository." What do you do first, and why?

<details><summary>Answer</summary>

Make it invalid, or take away all its rights, right now. As long as it works, everybody with a copy can use it. After that, read the logs from the moment it got out, look for new accounts and keys that it made, and clean the repository last.

</details>

3. Why was it not enough to make the key of `kitchen-deploy` invalid?

<details><summary>Answer</summary>

With this key, the visitor had listed the keys of two storage accounts. Those are separate keys, and they stay valid. So a search for everything that a key has read or made belongs to the first day.

</details>

4. You rotate a key. The new one is in the vault, and you switch off the old one at once. Some calls fail. Why?

<details><summary>Answer</summary>

Programs keep a key in memory for some time. They still used the old one. Keep both keys valid until each program has surely read the new one, and check in the log that nobody uses the old one.

</details>

5. The cost alarm rings on Sunday: three times the normal cost. Your team has just started a big offer. What would you check first?

<details><summary>Answer</summary>

Group the cost by region, owner and kind of machine, and compare the start times with the offer. That takes five minutes, and it separates growth from a stranger. Machines without an owner, in a new region, are a security case, and not a success.

</details>

6. In a federation rule, the subject is "any repository of our organisation". What's the danger?

<details><summary>Answer</summary>

Every repository can then get this identity, also a test project of a trainee or one with weak rules. The subject should name one repository and one environment or branch. The narrow rule is the real lock.

</details>

7. A partner sends you an API key by mail. What do you do first, and why?

<details><summary>Answer</summary>

Ask the partner to make this key invalid and to give you a new one in a safe way, such as their portal. Mail is copied and stored in many places. Then put the new key into the vault, with an owner and a date.

</details>

8. Your scanner has 300 findings in old repositories. Where do you begin?

<details><summary>Answer</summary>

With the question which of them are still valid, and then with what they open. A valid key for everything comes first. An invalid key in the history isn't a danger any more, so it can wait, or stay.

</details>

## Key takeaways

- **Removed isn't invalid.** A key ends only when the door refuses it.
- **Make it invalid first.** Then read the logs, delete what's strange, and clean the code last.
- **Ask what the key could do, and what it did.** Also look for other keys that it could read.
- **The best key is no key.** Use managed identity inside the cloud, and federation for pipelines.
- **For the rest: owner, small job, end date, two slots.** Practise the change before you need it.
- **Scan the history, and not only today's files.** Publish code as a copy without history.
- **A retired key is a good bell.** Whoever still tries it has something to tell you.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The invoice with the right logo](#lock-c03)
- [What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is)
- [A runbook for a leaked secret](#sec-managed-identity/h-template-5-leaked-secret-runbook)
- [Push protection, replayed step by step](#sec-devsecops/h-worked-example-week-1-replayed-with-push-protection-on)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Which key would hurt us most, and could we make it invalid in the next ten minutes?
2. Which note did we once take away without changing the number?

## Sources

- GitHub, removing sensitive data (revoke first): https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository
- GitHub, 39 million leaked secrets in 2024: https://github.blog/security/application-security/next-evolution-github-advanced-security/
- GitGuardian, State of Secrets Sprawl 2026: https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/
- GitHub, the subject of a signed proof (OIDC): https://docs.github.com/en/actions/reference/security/oidc
- Workload identity federation: https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation
- Storage keys and how to rotate them: https://learn.microsoft.com/en-us/azure/storage/common/storage-account-keys-manage
- Switching off access by storage key: https://learn.microsoft.com/en-us/azure/storage/common/shared-key-authorization-prevent
- Cost alerts and budgets in Azure: https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/cost-mgt-alerts-monitor-usage-spending
