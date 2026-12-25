---
title: Gaadi Seva · Case 7 · The package with the friendly name
track: The Security Case Files
date: 2026-12-23
summary: At 10 in the morning, a car repair platform merges a normal weekly update. At 11, a stranger signs in with the key that can change production. A nodding plastic dog knows why.
guess: B
decide: B
---

Almost every program is built from parts that strangers wrote. That's normal, and it's mostly wonderful. This chapter is about the machine that puts the parts together, and about what it carries in its pocket while it does so.

## Learning objectives

After reading this page, you'll be able to:

- Draw the path of a package from a stranger's keyboard to your production system.
- Explain what a lock file, a waiting time and a pinned action protect, and what they don't.
- Split a pipeline so that strangers' code and production keys never share a machine.
- Replace a stored deploy key with a short-lived identity, in correct GitHub Actions YAML.
- Lead the first two hours after a bad package has run in your build.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Gaadi Seva takes bookings for car repair shops. Every Tuesday, a bot updates its packages. One of them, a small helper with a friendly name, had been changed by a visitor that same morning. When it was installed, it ran a script on the build machine.

That machine also held the key for production, for the whole job. So the script could read it. One hour later, the visitor signed in with it.

**The build machine ran the code of strangers while it held the keys of production.** Nobody had made a mistake that day.

The fix: one job builds and holds no key. Another job deploys and runs no strangers' code. The stored key is gone. In its place, the deploy job proves who it is and gets a pass that ends soon. New package versions wait seven days.

This card sums up the case.

| Card | The friendly package |
|---|---|
| The trick | A visitor changes a part that many programs use, and waits until their build machines run it |
| What was trusted | Each new version of each package, the moment it appeared |
| Who should have checked | The pipeline: a person can't read a thousand packages |
| First sign in the logs | The build machine talks to an address it has never needed before |
| Guard that stops it | No production key in the job that installs, tests and builds |
| Guard that notices it | An alert when the deploy identity signs in from anywhere but the deploy job |
| Guard that limits the damage | A short-lived identity with rights for one application only |
| Cheapest first step | A waiting time of some days for new versions |
| What the guards can't do | Prove that a package is good. Bad code can still travel into your product |

> **Related tracks:** [DevSecOps in depth](#sec-devsecops) · [Federation, step by step](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [Case 2 · The key nobody took back](#lock-c02) · [Agents and their tools](#agentic-security)

## Words you need

These words come back all the time.

| Word | Simple meaning |
|---|---|
| Dependency | A package that your program needs |
| Transitive dependency | A package that your package needs. You never chose it yourself |
| Registry | The public shop where packages are published, such as npm |
| Lock file | A list with the exact version and fingerprint of every package you use |
| Install script | A small program inside a package that runs when it's installed |
| Pipeline | The automatic steps from a code change to production |
| Runner | The machine that carries out these steps; here also "the build machine" |
| Action | A ready-made step for GitHub Actions, usually written by somebody else |
| Commit SHA | The long fingerprint of one exact state of the code |
| OIDC token | A short-lived, signed pass that says which workflow is running |
| Federation | One system accepts the signed pass of another, so no secret is stored |
| SBOM | Software bill of materials: the list of ingredients of a program |
| Provenance | A signed note that says from which code, where and how a file was built |
| SLSA | Public levels for how much you can trust a build |

## 1 · The call

**Tuesday, 7 July 2026, 11:41. Tala Chabi, Lucknow. It's raining sideways.**

The door sticks in the wet season, so Sunita has closed it with her shoulder. The telephone rings. Suresh looks at his watch. "Eleven forty-five. Minus four. Eleven forty-one," he says aloud, and writes it down.

"David, platform lead at Gaadi Seva," says a voice. "We take bookings for car repair shops. I've got a very polite question. If our deploy key is deploying, and none of us is deploying... who is?"

He turns his camera on. In the middle of a tidy desk stands a small plastic dog, the kind that people put in the back window of a car. Its head is on a spring. Each time David touches the table, the dog nods.

"That's our build monitor," says David, a bit embarrassed. "There's a little motor in it. When a build is fine, it nods. Fourteen developers are very fond of it."

"And today?" asks Shweta.

"Today it nodded all morning."

He tells the story in order. Every Tuesday, a bot opens one change with all package updates of the week. Today there were 31. The tests were green. A colleague read the notes of the important packages and approved. At 10:09, it was live, and all was well.

At 11:20, the cloud sent him a mail. *Request denied by policy: 8 virtual machines, region not allowed.* The request came from the deploy identity.

"So I asked in the chat, who's deploying? Everybody answered 'not me'. That's when I stopped drinking my coffee."

"Better take tea," says Gopal. He puts four glasses on the table, between the laptop and the wet umbrellas. Then he looks at the screen. "Nice dog. Does it ever say no?"

"No," says David slowly. "It's only got the one spring."

Sunita asks her question, and waits. "What did we trust?"

While he thinks, Ritu asks for the numbers.

| Metric | Value |
|---|---|
| Repair shops and bookings | 1,400 shops, about 38,000 bookings a week |
| Developers and code repositories | 14 developers, 11 repositories |
| Packages that the team chose for the booking app | 23 |
| Packages in total, with the parts of the parts | 1,187, so 1,164 came along unseen |
| Packages with an install script | 9 |
| Releases to production | About 6 on a working day |
| Build machine | One, their own, called *garage*. It's never restarted without need |
| Rights of the deploy key | "Contributor" on the whole production subscription |

"One thousand one hundred and eighty-seven," says Rohan. "And 23 of them invited."

He opens his red notebook. *Guess 1: a genius in a hoodie sits in a car outside their office.* He underlines *car*. It seems to fit the theme.

**Your guess.** The key was used by a stranger, one hour after a normal update. How did the stranger get it?

- **A.** A developer had a copy of the key on his laptop, and somebody took it from there the evening before.
- **B.** The build machine ran code from a package while the key was lying within reach in the same job.
- **C.** The key had been printed in an old build log months ago, and somebody has only now found it there.

## 2 · How it should work

First, the path of a package. This drawing shows Gaadi Seva's pipeline as it was on that Tuesday.

```mermaid
flowchart TD
  author["Author of a package"]
  reg["Public registry"]
  bot["Update bot<br/>every Tuesday"]
  repo["Code repository<br/>and lock file"]
  garage["Build machine garage<br/>install, test, build, deploy"]
  store["Secret store<br/>of the pipeline"]
  prod["Production<br/>in the cloud"]
  author -- "publishes a version" --> reg
  reg -- "newer version" --> bot
  bot -- "one change a week" --> repo
  repo -- "starts a job" --> garage
  reg -- "1,187 packages" --> garage
  store -- "deploy key" --> garage
  garage -- "new release" --> prod
```

Each part has one job:

- **The registry** checks who's publishing. It can't promise that the code is good.
- **The bot** brings new versions, because old ones have known holes. Updating is right. The question is how fast.
- **The lock file** says: exactly these versions, with exactly these fingerprints. Without it, two builds of the same code may get different parts.
- **The secret store** keeps the deploy key safe, until a job asks for it.

Now look at the garage once more. Two arrows end there: 1,187 packages from strangers, and one key for production.

### One request, step by step

Here's a normal Tuesday. Nothing bad happens in this drawing.

```mermaid
sequenceDiagram
  participant B as Update bot
  participant R as Repository
  participant G as Build machine
  participant N as Registry
  participant P as Production
  B->>R: 31 newer versions, new lock file
  R->>G: Start the check build
  G->>N: Give me the packages from the lock file
  N-->>G: Packages
  G->>G: Install, and run install scripts
  G->>G: Run the tests
  G-->>R: All green
  R->>R: A person approves and merges
  R->>G: Start the release build, with the deploy key
  G->>N: Give me the packages again
  G->>G: Install, test, build
  G->>P: Sign in with the key and deploy
```

The code of a package can run on the build machine at three moments:

1. **At installation**, if the package has an install script.
2. **During the tests**, because the tests load your program, and your program loads its packages.
3. **During the build**, because the tools that pack your program are packages too.

If you switch install scripts off, the other two remain.

### Who trusts whom

This table asks Sunita's question for every arrow in the first drawing.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Registry | The author's sign-in | Yes | The registry |
| Reviewer | The notes of 23 chosen packages | Yes, by reading | A person |
| Reviewer | The other 1,164 | No | Nobody could |
| Lock file | The fingerprint of a package | Yes, at every installation | The package tool |
| Build machine | Every line in every package | No | Nobody |
| Cloud | Whoever shows the deploy key | Only that the key is right | The cloud |

The fingerprint in the lock file proves that you got the *same* file as before. It doesn't prove that the file is good. If a bad version gets into the lock file, the lock file guards it faithfully.

### Its family

This trick has many relatives. They all use the same door: something from outside that your build believes.

- **Taken-over author.** A visitor signs in as the real author and publishes a new version. That's the kind of trick in most of the big stories.
- **Look-alike name.** A package has nearly the same name as a famous one, and waits for a typing mistake.
- **Mixed-up shops.** A public package has the same name as your private one, and your tool takes the public one.
- **Moved label.** An action is used as `@v4`. The label is moved to other code, and your pipeline follows it. In March 2025 this happened to `tj-actions/changed-files`, which more than 23,000 repositories used.
- **Spreading by itself.** In September 2025, a worm called "Shai-Hulud" got into more than 500 npm packages. It used the keys it found to publish itself again.
- **Changed build.** The code is clean, but the build machine isn't. So the release contains something that no reviewer has seen.

OWASP put software supply chain failures at number 3 of its Top 10:2025.

## 3 · The day it went wrong

### Why it looked right

Three years ago, Gaadi Seva had four developers. They built on a laptop and copied files by hand. Then David made one job for everything. A change is merged, and seven minutes later it's live. It was a big step forward.

The last step needs the key. So he wrote it at the top, once, for all steps. It was the shortest way.

```yaml
# .github/workflows/release.yml, as it was (don't copy)
name: release
on:
  push:
    branches: [main]
jobs:
  build-test-deploy:
    runs-on: [self-hosted, garage]
    env:
      AZURE_CREDENTIALS: ${{ secrets.AZURE_CREDENTIALS }}   # every step can read this
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci                 # code of 1,187 packages arrives here
      - run: npm test               # ...and runs here
      - run: npm run build          # ...and here
      - run: ./deploy.sh            # only this step needs the key
```

- The team did many things well: a lock file, tests, a review, weekly updates.
- The key was in a proper secret store, and never in the code. The store gave it to the machine that asked.

### What happened

Suresh collected these times later.

| Time | Event |
|---|---|
| Monday 18:10 | The deploy key is renewed, as planned. The new one goes straight into the secret store |
| Tuesday 09:18 | Version 2.4.1 of the package `dosti-dates` appears in the registry |
| 09:45 | The bot opens its weekly change with 31 updates |
| 09:46 | The check build runs. This job has no key. The dog nods |
| 10:02 | A colleague approves and merges |
| 10:03 | The release build starts, with the key |
| 10:09 | The new release is live. The dog nods |
| 11:04 | The deploy identity signs in from an address that nobody knows |
| 11:06 to 11:19 | It reads the settings of 6 applications |
| 11:20 | It asks for 8 virtual machines in a far region. A policy says no, and a mail goes out |
| 11:41 | David calls Tala Chabi |

`dosti-dates` turns "2026-07-08" into "tomorrow". *Dosti* means friendship. It's 40 lines long, and nobody at Gaadi Seva had ever heard of it. The calendar on their booking page uses it.

### The war room

The chat fills quickly, and nobody hides.

```plaintext
#garage-is-strange                                       Tuesday

david       11:43  nobody is deploying. the key is deploying
suresh      11:44  please nobody restart anything yet. write times
rohan       11:45  someone very clever broke the secret store?
sanjay      11:46  or someone was simply given the key
ritu        11:46  what can this key do?
david       11:47  contributor. all of production. i know. i know
ritu        11:47  then it can read settings. are there passwords in them?
david       11:48  database, payment partner, text messages, storage. four
ritu        11:48  so it isn't one key any more. it's five
shweta      11:49  may i ask what changed today, please?
david       11:49  31 packages. we read the notes. all green
shweta      11:50  whose notes?
david       11:50  the authors' notes
suresh      11:51  key first seen 11:04. release build at 10:03. one hour
david       11:51  the dog is nodding again. a new build has started!!
```

### You decide

It's 11:52. A colleague has just merged a small text change, so another release build is on its way. You can do one thing first.

- **A.** Find the bad package, go back to last week's lock file, and build a clean release as fast as you can.
- **B.** Stop the pipeline, make the deploy key invalid now, and then replace the four secrets it could read.
- **C.** Leave the key alive for an hour, watch each step of the visitor, and collect evidence for later.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** You repair the way in, and the visitor is already inside. The key still works. And your "clean" release would be built on the same machine, with the same key in the same job. Clean later. Lock first.

**B.** This is the best choice. The stopped pipeline protects the new build. The dead key stops new sign-ins. But a pass that the cloud has already given out can live on for about an hour, so take away the role of the identity as well. The order matters: first the key in use now, then the ones that may be used next. The price is small: no releases today. The website keeps running, because it doesn't need the deploy key.

**C.** Watching sounds clever, and a large team with a prepared plan sometimes does it. But this key can change all of production, and each minute can cost data or money. The logs are written anyway. You can read them when the key is dead.

</details>

## 4 · Following the tracks

At 12:02, the key is dead. Ritu did it herself, and she took away the role of the deploy identity too. "Fifty-eight minutes," says Suresh. "From 11:04 to 12:02."

Now they want to know how the key got out.

### Step 1 · Which key was it, exactly?

Deploy identities leave traces in their own sign-in log. This KQL query lists each address together with the key that was used. The times below are shown in Indian time.

```kusto
AADServicePrincipalSignInLogs
| where TimeGenerated > ago(7d)
| where ServicePrincipalName == "gaadi-deploy"
| summarize first = min(TimeGenerated), last = max(TimeGenerated), signins = count()
    by IPAddress, ServicePrincipalCredentialKeyId
| order by first asc
```

| IPAddress | Key id ends with | first | last | signins |
|---|---|---|---|---|
| 203.0.113.10 (garage) | 4e1c | 1 July 09:14 | 6 July 16:52 | 23 |
| 192.0.2.44 (office) | 4e1c | 6 July 17:38 | 6 July 17:38 | 1 |
| 203.0.113.10 (garage) | 9b70 | 7 July 10:08 | 7 July 10:08 | 1 |
| 198.51.100.77 (unknown) | 9b70 | 7 July 11:04 | 7 July 11:31 | 6 |

- The visitor used the key that ends with 9b70. That's the *new* one, from Monday evening.

"Whoever has it got it after Monday, 18:10," says Sanjay. He puts one of his 40 keys on the table. The label says *spare, cellar, 2019*.

### Step 2 · Where has this key ever been?

Sanjay asks this for every key. He says that a key has a biography.

| Place | Was 9b70 there? | How do we know? |
|---|---|---|
| Code repository and its history | No | Secret scan over all commits |
| Build logs | No | Searched all logs since Monday |
| Laptops | No | A script made it and put it straight into the store |
| Secret store of the pipeline | Yes | Its own record: written Monday 18:10 |
| Job `build-test-deploy` | Yes, once | Tuesday 10:03 to 10:09 |

So the key has only been in the store and in one job: the release build at 10:03.

"Six minutes," says Shweta. "May I look at these six minutes, please?"

### Step 3 · What did the garage do in those six minutes?

The build machine stands in Gaadi Seva's own network. The firewall lets everything out, but it writes down who talks to whom. Here are the lines for that morning, without the usual addresses.

```plaintext
time      from    to                       bytes_out  seen_before
09:46:52  garage  registry (packages)         88,120  yes, daily
09:47:09  garage  [unknown host]:443           2,214  never
10:03:41  garage  registry (packages)         88,346  yes, daily
10:03:58  garage  [unknown host]:443           9,730  never
10:08:20  garage  cloud management           611,402  yes, daily
```

- Both builds spoke to a host that the garage had never needed before.
- Both times it was during `npm ci`.
- The second message was much bigger.

"It asked twice," says Suresh quietly. "The first time, the pocket was empty."

### Step 4 · Which of the 31?

The lock file also says which packages have an install script. So this Python script compares the old lock file with the new one. It looks for new install scripts and for very young versions.

```python
from datetime import datetime

old = {"kal-calendar": ("5.1.0", False), "dosti-dates": ("2.4.0", False)}
new = {"kal-calendar": ("5.1.3", False), "dosti-dates": ("2.4.1", True)}
published = {"kal-calendar": "2026-07-02 08:30", "dosti-dates": "2026-07-07 09:18"}   # from the registry
bot_saw_it = datetime(2026, 7, 7, 9, 45)

for name, (version, script) in new.items():
    age = bot_saw_it - datetime.strptime(published[name], "%Y-%m-%d %H:%M")
    notes = []
    if script and not old[name][1]:
        notes.append("NEW install script")
    if age.days < 7:
        notes.append(f"only {age.days} days {age.seconds // 60} min old")
    print(f"{name:13} {version}  {'; '.join(notes) or 'ok'}")
```

For the two packages in this short version, it prints:

```plaintext
kal-calendar  5.1.3  only 5 days 75 min old
dosti-dates   2.4.1  NEW install script; only 0 days 27 min old
```

A date helper with 40 lines doesn't need an install script. And this version was 27 minutes old when the bot found it. One minute later, it was already running in the garage.

They open the package on a separate machine without a network, and they only read it. The 40 lines are unchanged. Beside them is one new file of 380 kilobytes. It was squeezed into one unreadable line, and the install script calls it.

The registry removed version 2.4.1 at 14:20, five hours after it appeared. The author, who looks after the package for free in the evenings, had lost the account to a visitor. Shweta's mail to the author begins with *thank you for your work*.

### Red herring: "The key was on a laptop that evening"

On Monday at 17:20, a developer copied the deploy key from the team's password safe to his laptop. He'd started at Gaadi Seva eight days earlier. A release had failed, and David had asked him to try it by hand. He repaired it at 17:41. Then he took the laptop home by train.

The young developer turned pale and said, "Then it was me."

But the query in step 1 has already answered. The key on the laptop ended with 4e1c. That was the old one. It was switched off at 18:10 on Monday, when the new one was made. The visitor used 9b70, and 9b70 has never been on any laptop. **Ruled out.**

"You did what you were asked, and you repaired it," David tells him in front of everyone. Then he adds a line to his list. Nobody should ever *need* to copy a deploy key.

### The root cause

**The build machine ran the code of strangers while it held the keys of production.**

- The bad package was the *trigger*. Next time it'll be another package, an action or a tool.
- Tests, build and deployment shared one job. So each of 1,187 packages could read a key that only the last step needed.
- The key lived for a year, and it opened the whole of production. So a leak of one second was enough for a long visit.
- The settings of the applications held four more secrets. One key opened a box of keys.
- New versions were trusted at once. No one had decided this.

The author isn't to blame, and neither are the reviewer or the new developer. Each of them did a normal thing on a normal Tuesday. **The dog nodded, because the dog was only asked whether the build was fine.**

## 5 · The repair

"I want to delete the garage," says Ritu. Her eyes shine.

"First a copy of the disk," says Suresh. "Then the garage."

### Phase A · Stop the harm

This is the order of Tuesday afternoon.

| Action | Side effect |
|---|---|
| Stop all pipelines; make deploy key 9b70 invalid and remove its role, at 12:02 | No releases until Wednesday noon. The website stays online |
| Put Monday's release back online, by hand. Nobody can trust the one from 10:09 | The 31 updates are gone for a day |
| Replace the database password, the payment, text message and storage keys, done by 14:30 | Two short restarts |
| Copy the disk of the garage, then take the machine out of service for good | Two people work on a loan machine |
| Go back to `dosti-dates` 2.4.0, and block 2.4.1 in all 11 repositories | 3 hours 10 minutes by hand, because nobody had a list |
| Tell both partners and their own legal adviser | Two uncomfortable calls, and both partners say thank you |

The visitor had seen the settings, so all four secrets counted as known. The database accepts connections only from inside, and the change log shows that nobody touched this rule. So the password was useless from outside. The payment partner refused one call from the unknown address. No customer data left the house, as far as the logs can show.

"Three walls held," says Sunita. "The region policy, the closed database, and the partner's address list. Write that down too. People should know what worked."

### Phase B · Close the door for good

This took three weeks. The idea fits on the back of a repair bill: **the one who opens parcels has no keys, and the one who has keys opens no parcels.**

**1. Two jobs, two machines, one small bridge.**

The build job may read the code, and nothing else. It hands over one file. The deploy job takes this file and never installs anything. The zeros are placeholders.

```yaml
# .github/workflows/release.yml
name: release

on:
  push:
    branches: [main]

permissions: {}                      # start with no rights at all

jobs:
  build:
    runs-on: [self-hosted, fresh]    # our label: a machine for one job, then deleted
    permissions:
      contents: read                 # may read this repository, nothing more
    steps:
      # 000... = PLACEHOLDER. Use the full SHA of the release you reviewed.
      - uses: actions/checkout@0000000000000000000000000000000000000000  # vX.Y.Z
        with:
          persist-credentials: false # don't leave the repository token on disk
      - uses: actions/setup-node@0000000000000000000000000000000000000000  # vX.Y.Z
        with:
          node-version: 24
      - name: This job must not hold a key
        run: python3 tools/no_keys_here.py
      - run: npm ci --ignore-scripts
      - run: npm test
      - run: npm run build           # writes the folder dist
      - run: cd dist && zip -r ../booking.zip .
      - uses: actions/upload-artifact@0000000000000000000000000000000000000000  # vX.Y.Z
        with:
          name: booking
          path: booking.zip
          if-no-files-found: error

  deploy:
    needs: build
    runs-on: ubuntu-24.04            # another machine, clean, not ours
    environment: production          # its rules: only main, and one approval
    permissions:
      id-token: write                # may ask for a signed pass; no stored key
    steps:
      - uses: actions/download-artifact@0000000000000000000000000000000000000000  # vX.Y.Z
        with:
          name: booking
      - uses: azure/login@0000000000000000000000000000000000000000  # vX.Y.Z
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: >
          az webapp deploy
          --resource-group rg-booking
          --name gaadi-booking
          --src-path booking.zip
          --type zip
```

- `permissions: {}` removes every right. Each job gets back only what it needs.
- `id-token: write` sounds dangerous, but it only allows the job to *ask* for a pass. What the pass opens is decided in the cloud.
- The deploy job doesn't check out the code, and it runs no packages. That's the whole trick.
- `environment: production` must also be set up in the repository settings: only the branch `main`, and one person who approves.

**2. A pass in place of a key.**

GitHub signs a small token: "I'm this repository, in the environment production." The cloud trusts exactly that sentence and gives back access that ends soon. This Bicep code writes down the trust.

```bicep
resource deployer 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-booking-deploy'
  location: resourceGroup().location
}

resource trust 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployer
  name: 'github-production'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:gaadi-seva/booking:environment:production'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}
```

- The subject must match exactly. A build job without the environment has another subject, so the cloud refuses it.
- GitHub changed the form of the subject for repositories that are created after 15 July 2026: it also contains fixed ids. So check the current docs before you copy the line.
- The new identity may only change the booking app. The four secrets moved to a vault, and the deploy identity can't read them.

**3. A test that proves the empty pocket.**

This is the small script that runs before any package is installed. It fails if somebody, one day, puts a key back into the build job.

```python
# tools/no_keys_here.py
import os, re, sys

LOOKS_LIKE_A_KEY = re.compile(r"SECRET|PASSWORD|CREDENTIAL|PRIVATE_KEY|ID_TOKEN_REQUEST", re.I)

def keys_in(env):
    return sorted(name for name in env if LOOKS_LIKE_A_KEY.search(name))   # names, never values

if __name__ == "__main__":
    # the proof that the test itself works
    assert keys_in({"PATH": "/bin", "AZURE_CREDENTIALS": "x"}) == ["AZURE_CREDENTIALS"]
    assert keys_in({"ACTIONS_ID_TOKEN_REQUEST_URL": "x"}) == ["ACTIONS_ID_TOKEN_REQUEST_URL"]
    assert keys_in({"PATH": "/bin", "HOME": "/home/build"}) == []

    found = keys_in(os.environ)
    print("keys in this job:", found or "none")
    sys.exit(1 if found else 0)
```

- The second check matters. If a job has `id-token: write`, GitHub puts such a variable into it. Then every package in the job could ask for a pass.
- It's an alarm for honest mistakes. A key with a strange name can still slip through, so a person also reviews the workflow files.

**4. Waiting time, and scripts off.**

Many bad versions are found and removed within hours or days. So Gaadi Seva lets others go first.

```ini
# .npmrc (npm 11.10 or newer; other tools have a similar setting, some count in minutes)
min-release-age=7
ignore-scripts=true
```

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    cooldown:
      default-days: 7
```

- Of the nine packages with an install script, seven work without it. The other two run in one extra step, by name. From version 12 (July 2026), npm runs no install scripts of packages unless you allow them.
- Dependabot's waiting time is for normal updates. Security updates aren't held back. Since July 2026, it waits three days if you set nothing.
- With npm, Dependabot looks at the packages that you chose. `dosti-dates` was a part of a part. So set the npm rule as well: it works where the lock file is written. And the script from step 4 now checks each new lock file.

**5. A list of ingredients, and a note about the origin.**

The build now writes an SBOM for each release. So "do we use this package?" is a search and not an afternoon. A small third job, between build and deploy, signs the provenance of `booking.zip`. It's separate, because signing needs an `id-token`, and that must stay away from the packages.

The job calls `actions/attest`, and the deploy job checks the note with `gh attestation verify`. For private repositories, this depends on your GitHub plan, so check the current docs. GitHub says that these notes alone give SLSA build level 2.

**6. Make the garage talk.**

The new build machines may only reach three addresses: the repository, the registry and the artifact store. Everything else is refused, and the refusal is an alert. And one rule watches the old deploy identity.

```kusto
AADServicePrincipalSignInLogs
| where ServicePrincipalName == "gaadi-deploy"      // the old identity: must be silent for ever
| project TimeGenerated, IPAddress, ResourceDisplayName, ResultType
```

A single row wakes David up.

> **Wait, why this?** Rohan asks: *"If the build has no key any more, why do we need the waiting time and all the rest?"*
>
> **Reasons** (Ritu, while she deletes a machine):
> - The empty pocket protects *our cloud*. It doesn't protect *our customers*. A bad package can still travel inside the release and run in their browsers.
> - So the waiting time and the short list of packages protect the product. The split protects the keys. You need both.
> - *When the simple way is better:* a hobby page without keys and without customers can stay in one job.

### The design after

Here's the new path. The two arrows that met in the garage now end on different machines.

```mermaid
flowchart TD
  reg["Public registry"]
  wait["Waiting time<br/>7 days for new versions"]
  repo["Repository<br/>and lock file"]
  build["Build job<br/>no keys, 3 addresses"]
  sign["Sign job<br/>note of origin"]
  person["One person approves"]
  deploy["Deploy job<br/>runs no packages"]
  cloud["Cloud identity service<br/>checks the signed pass"]
  app["Booking app<br/>and nothing else"]
  reg --> wait
  wait --> repo
  repo --> build
  build -- "one file" --> sign
  sign --> person
  person --> deploy
  deploy -- "signed pass" --> cloud
  cloud -- "access that ends soon" --> deploy
  deploy --> app
```

### Did it work?

On a Friday, they replay the bad day with a harmless package of their own, in a test copy of the pipeline. David has signed the permission. The package looks for a key and tries to send it out.

| Measure | Before | After |
|---|---|---|
| Keys within reach of a package in the build | 1, for all of production | 0 |
| Call to an unknown address | Allowed, written down, read by nobody | Refused, alert after 40 seconds |
| Stored secrets for releases | 1, valid for a year | 0 |
| What the deploy identity can change | Everything in production | One application |
| Age of a new version when it first runs | 28 minutes | At least 7 days |
| "Do we use this package?" | 3 hours 10 minutes | 40 seconds |

And what got worse?

- **Releases are slower.** The automatic part takes 10 minutes and not 6. The approval adds 11 minutes on a normal day.
- **At lunchtime, nobody approved.** Now there's a small duty list.
- **Two packages broke** without their install scripts. For a day, all photos were upside down.
- **Seven days can be too long.** When a package has a known hole, someone must decide to skip the wait. That has happened once.

## 6 · Same trick, five other places

One of these five should not use the usual waiting time.

### Scenario 1 · Game studio: the seal of the house

A studio with 60 people builds a game for phones. The build machine also signs the app, so that the shops accept it. Artists install small helper tools on this machine, about two a month.

The signing key is worth more than any deploy key. With it, someone could sign a different app in the studio's name. And in many shops, a signing key can't simply be changed.

The guard that fits is a **separate signing service**. The build machine sends a file, the service signs it, and the key never leaves the service. A person approves each signature for the public version.

Watch the daily test versions. If they use the same key, the service signs 40 times a day and nobody looks any more. So test versions get their own key.

### Scenario 2 · Science: the notebook with a typing mistake

A climate group has 25 researchers and one shared computer with 40 terabytes of measurements. Everybody installs Python packages for their own notebooks. One evening, someone types a package name with one letter too many.

A package with exactly this name exists. It was put there for tired evenings. It runs with the researcher's rights, and these include *write* access to all measurements.

There's no pipeline here that could help. The best guards are simple. Researchers install from the group's own **package mirror**, which only holds known names. And the raw measurements are read-only for everybody, with results in another place.

Watch the speed. If a new package needs two weeks to get into the mirror, people will go around it. The group promises one working day, and a student has the job of saying yes.

### Scenario 3 · Machine maker: the part inside the pump

A company builds pumps for irrigation. 9,000 of them stand in fields, with software that contains a network library from a supplier. The supplier delivers a finished file, and no code.

One morning, a hole in a popular open-source part is in the news. Is it inside the supplier's file? The answer takes three weeks. The pumps live for 15 years.

The guard here is written into the **contract**: with each delivery comes an SBOM, and an answer about a known hole within five days. The pump also accepts only updates that the company has signed.

Watch the old pumps. The company keeps some pumps of each age in the laboratory, and tests each update on them first.

### Scenario 4 · AI assistant: the model that runs code

A team builds an assistant for travel agents. They download a language model of 14 gigabytes, plus six ready-made tools that others have shared. All of it starts on a machine that can read customer trips.

A model feels like data. But some older file formats for models can run code while they're being loaded. And a shared tool *is* code, with a friendly description that nobody has checked.

What fits: only **formats that contain numbers and no code**, a pinned version with a fingerprint, and a first start on a machine without network and without data. Each tool gets its own narrow rights.

Watch the descriptions too. The assistant reads them as text, and a text can hold an order. [An earlier story](#aic-c11) tells this other trick.

### Scenario 5 · Public service: the fix that must not wait

A state runs an information page for flood warnings, with 2 million visits on a bad day. The team has learned its lesson. Every new version waits ten days. No exceptions.

On a Wednesday, the web framework gets a new version. It closes a hole that visitors are already using. The rule says: come back on Saturday next week.

Here the usual guard is **wrong**. A waiting time protects against bad *new* code. It doesn't help against a hole in the code that you already run, and that everybody knows about now. The better choice is a fast lane. Two people check three things: is the notice real, does the change come from the real project, and what's in the difference? Then it goes out the same day.

Watch that the fast lane stays special. If half of all updates use it, it's just the old road.

## 7 · A new key on the board

**Thursday, 30 July. Tala Chabi. The door still sticks.**

A parcel has come from Gaadi Seva. Nobody opens it at once. This has become a habit.

"Sender?" asks Sanjay.

"David called and said that he sent it," says Shweta. "I called him back on his known number."

Inside is the plastic dog. Around its neck hangs a small sign. *Retired. Nodded 4,316 times. Was asked the wrong question every time.*

"We have a new one," says David on the screen. It's a cat. "The motor turns its head from left to right. It does this whenever the build job asks for a key. So far, it has moved twice. Both times it was me."

Suresh puts the dog on the window sill. The rain drums, the sill shakes, and the dog agrees with everything.

Rohan opens the red notebook and crosses out *hoodie* and *car park*. Under them he writes: *We let 1,187 people into the kitchen, and the keys were on the table.* He thinks for a moment. "They weren't even bad people," he says. "One of them had just lost his own key."

"That's a good sentence," says Sunita. "Somebody at the start of the chain had this day as well."

She takes an old car key from the drawer, with a hairpin and some patience, because the drawer sticks too. On the paper label she writes one sentence and hangs it on the board.

*"The machine that says yes to everybody, with our key in its pocket."*

The dog nods.

Then the telephone rings. It's a woman who speaks very calmly, in the way of people who aren't calm at all.

"Lisa, from Shiksha Setu. We organise school admissions. A mother typed her daughter's name into a search engine this morning. She was looking for a swimming certificate." A pause. "She found us. She found *all* of us."

**→ Next: [Case 8 · The cupboard on the pavement](#lock-c08)**

## Which guard, when

Use this table when you look at your own pipeline.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| A stored key for releases | Federation with a short-lived pass | A key with narrow rights that changes often | A key in a secret store |
| Build and release in one job | Two jobs on two machines | The key only in the last step, and scripts off | Hiding the key in the log |
| New package versions | Waiting time plus a fast lane for security fixes | Update once a week, by hand | Reading the release notes |
| Actions from others | Pinned to a full commit SHA | Only actions from a short list | A version label such as `@v4` |
| "Are we affected?" | An SBOM for every release, searchable | A search over all lock files | Asking in the chat |

The three layers in one line each:

- **Stop:** the job that runs strangers' code holds no key.
- **Notice:** an unknown address in the build, or a deploy sign-in from outside the pipeline, is an alert.
- **Limit:** the pass ends soon, and it opens one application.

## Use it in your own project

This list for Monday is sorted by price. The first two cost an hour.

- [ ] Open your release workflow. Mark each step that runs other people's code, and each one that can see a key. Has any step two marks?
- [ ] Set a waiting time for new versions, in the package tool and in the update bot.
- [ ] Set `permissions: {}` at the top of each workflow, and give rights back job by job.
- [ ] Replace each action label with a full commit SHA, and let the bot propose new ones.
- [ ] Move the release into its own job. Then replace the stored key with federation.

Here's the decision record, ready to copy.

```markdown
# ADR 007: Builds hold no keys, releases run no packages

## Status
Accepted

## Context
- Our build runs code from more than 1,000 packages that we haven't read.
- One job used to install, test, build and deploy, with a production key.
- A changed package read this key on a normal day.

## Decision
- The build job has no secrets and no id-token. A script checks this.
- The deploy job runs no packages. It signs in with federation, not with a key.
- New versions wait 7 days. Security fixes may skip this if two people agree.
- Actions are pinned to a full commit SHA. Every release has an SBOM.

## Consequences
- Good: a package can't reach production through our keys.
- Bad: a release takes longer, and someone must approve it.
- Still open: a bad package could travel inside the product itself.

## When we look again
- The fast lane is used more than twice a month, or in one year at the latest.
```

This check runs in the pipeline for every change of a workflow file. It finds actions that aren't pinned to a full SHA.

```python
import re

USES = re.compile(r"^\s*(?:-\s*)?uses:\s*([^\s@#]+)@([^\s#]+)", re.M)

def not_pinned(workflow_text):
    out = []
    for action, ref in USES.findall(workflow_text):
        if not re.fullmatch(r"[0-9a-f]{40}", ref):
            out.append(f"{action}@{ref}: a label, and labels can be moved")
    return out

before = "steps:\n  - uses: actions/checkout@v4\n  - uses: azure/login@v2\n"
after = "steps:\n  - uses: actions/checkout@" + "a1b2c3d4e5" * 4 + "  # v4.x\n"

for text in (before, after):
    print(not_pinned(text) or "ok")
```

It prints two complaints for the first text, and `ok` for the second.

It only looks at the form. A person must still make sure that the SHA belongs to the real project. GitHub also has a setting that demands full SHAs.

These tools fit. Check the current docs, because products change quickly here.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Release without a stored key | Workload identity federation | Any cloud or registry that accepts OIDC | A key for one app, changed each month |
| Waiting time | Own feed in Azure Artifacts, filled with care | Settings in npm, pnpm, Renovate | Update by hand, always one week late |
| List of ingredients | Defender for Cloud, container registry tools | Syft, CycloneDX tools, Dependency-Track | All lock files in one searchable folder |

## What the story left out: which known hole to fix first

The story is about a package that was made to do harm. Most of the time, your scanner reports something else: an honest package or server with a **known vulnerability**. That's a published flaw, usually with a CVE number (its public ID). You can get hundreds, so you need an order.

Think of a house with many small faults. You mend the broken front lock before the loose tile on the roof.

Three public signals help, and each one answers a different question.

| Signal | What it tells you | What it doesn't tell you |
|---|---|---|
| CVSS score, 0 to 10 | How bad the flaw can be | Whether anybody is using it |
| CISA KEV list | Attackers are already using it | Whether it can be reached in your system |
| EPSS score, 0 to 1 | The chance of use in the next 30 days | How much it would hurt you |

Add two facts that only you know: can a stranger reach it, and what sits behind it? Then decide in this order.

1. Is it on the KEV list, or reported by the maker as used in attacks? Treat it as urgent.
2. Is the thing open to the internet, or does it handle sign-in, money or personal data? Move it up.
3. Is a high EPSS score or a high CVSS score left? Plan it soon.
4. Everything else goes into the normal weekly update.

Give each level a deadline and an owner. For illustration, David's team could choose this.

| Level at Gaadi Seva | Example | Deadline |
|---|---|---|
| Now | On the KEV list and open to the internet | 2 days |
| Soon | On the KEV list but inside, or severe and open | 7 days |
| Planned | Severe but hard to reach | 30 days |
| Routine | The rest | Next normal update |

A fix isn't done when the change is merged. Check that the new version runs in production. If the hole was already in use, a patch closes the door but doesn't remove a visitor. Look for new accounts, new keys and strange programs.

Sometimes there's no patch yet. Then switch the feature off, or limit who can reach it. A web firewall rule can buy a few days. Write down who accepted the risk, and until when. [Reachability](#sec-devsecops) also helps, which means whether your code can really get to the flaw. Treat it as a hint, not as proof.

The mistake people make is to sort by CVSS alone. The team then spends a week on a severe flaw in a tool that nobody can reach. Meanwhile a medium one, already used by attackers, waits on the booking page.

## What the story left out: the old server that nobody needs

A scan finds an old machine that gets no more updates. The first ideas are a firewall in front of it, or a rewrite. Ask an easier question first: does anybody still need it?

Think of an old shed with a broken lock. You can buy a better lock. If the shed is empty, you can also take the shed away, and never think about it again.

A thing that no longer exists needs no updates, no alarms and no watching. So find out what it does:

1. **Look at the connections** for a full business cycle. A month shows most of them, but some jobs run once a quarter or once a year.
2. **Ask the people** who might know, and write down who said what.
3. **Search for its name** in scripts, settings and scheduled jobs.

Then switch it off in steps that you can undo:

1. Save a copy of the data. Ask how long the law or a contract needs it.
2. Cut its network connection, but leave the machine there. This is a test: does anybody call?
3. Wait for an agreed time that includes a month-end.
4. Remove it, and with it the accounts, the keys, the DNS name and the firewall rules. A forgotten name or key is a new hole.

This table shows when each way fits.

| Situation | Best way |
|---|---|
| Nobody needs it | Switch it off for good |
| One small part is needed | Move that part, then switch off the rest |
| A machine in a factory depends on it | Keep it, cut it off from other networks, and plan a date |

Until you know, make sure today that the internet can't reach it.

The mistake people make is to protect something for years because nobody dared to ask. A rewrite can be worse: you copy a program that perhaps nobody uses.

## In plain English

Imagine a large wedding kitchen.

Boxes arrive all day: rice, spices, sweets, from 40 different shops. The cook's helper opens every box, tastes a little, and puts it on the shelf. In his apron he has the key to the room with the gifts. He also carries the gifts to the hall in the evening, so he simply has it with him.

One box is from a friendly shop. But this morning, somebody else packed it. While the helper bends over it, a hand comes out and takes the key. The helper feels nothing. He nods and opens the next box.

A wise aunt changes two things. The helper who opens boxes has an apron without pockets. The gifts are carried by her cousin, who has never opened a box in his life. When he needs the key, he goes to the grandmother. She looks at his face, and he gets it for five minutes.

**Where this example does not fit.** In a kitchen, somebody would see the hand. In a build, everything looks perfect, and even the tests are green.

## How to use this in an interview

These sentences show that you think about the whole path, and not only about scanners.

- "I ask which job runs code we didn't write, and which job holds a key. It must never be the same one."
- "A lock file gives me the same package every time. It doesn't tell me that the package is good."
- "I replace stored deploy keys with federation, and I limit the subject to one repository and one environment."
- "New versions wait some days, with a fast lane for security fixes."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We scan all packages, so we're safe" | "Scanners know old problems. A version that's 28 minutes old is in no list" |
| "Our key is safe, it's in the secret store" | "It leaves the store at each build. What runs next to it then?" |
| "We pin everything and never update" | "Then we collect known holes. I update calmly, and fast when it's a security fix" |
| "We have an SBOM, so the supply chain is done" | "It answers 'are we affected?' quickly. It doesn't stop anything" |

**Follow-up question:** *"You've found out that a bad package ran in your build an hour ago. What are your first steps?"*

A good answer: I stop the pipelines. Then I make every key invalid that the job could read, beginning with the most powerful one. I check where these keys have been used, and what else they could open. I keep a copy of the build machine and replace it.

Then I look at the releases since that moment, because the bad code may be inside them. I tell the partners, and I ask our legal team about duties to report.

## Check your understanding

Eight questions. The dog can't help you, because it would say yes to all of them.

1. What does the fingerprint in a lock file prove, and what doesn't it prove?

   <details><summary>Answer</summary>

   It proves that you get exactly the same file as when the lock file was written. It doesn't prove that this file was good. A bad version in the lock file is installed just as faithfully.

   </details>

2. Install scripts are switched off. Can a bad package still run code on the build machine?

   <details><summary>Answer</summary>

   Yes. The tests load your program and its packages, and the build tools are packages too. So the job itself must hold no keys. Scripts off is a useful guard, but it only closes one of three doors.

   </details>

3. You're on duty. A deploy identity signs in from an unknown address at 15:10. What would you do first, and why?

   <details><summary>Answer</summary>

   Make its key invalid, and stop the pipelines. This identity can change production, so each minute counts. The logs stay. Then list what the identity could read, because other secrets may have to be replaced as well.

   </details>

4. Why does the deploy job have `id-token: write`, while the build job must not have it?

   <details><summary>Answer</summary>

   With this permission, every step in the job can ask for a signed pass. In the deploy job, there are only a few known steps. In the build job, any package could ask.

   </details>

5. Your framework has a hole that's being used right now, and the fix came out two hours ago. Your rule says seven days. What would you do first, and why?

   <details><summary>Answer</summary>

   Use the fast lane. A known and used hole is more dangerous than an unknown risk in the fix. Two people check that the notice and the release are real, and send it out the same day. Until then, switch off the affected feature if you can.

   </details>

6. How did the team know that the developer's laptop wasn't the way out?

   <details><summary>Answer</summary>

   The sign-in log shows which key was used. The visitor used the new key from Monday 18:10. The laptop only had the old one, which was already switched off.

   </details>

7. An action is used as `some-org/tool@v3`. What can go wrong, and how do you repair it?

   <details><summary>Answer</summary>

   The label `v3` can be moved to other code. Your pipeline would run it without any change in your repository. Pin the full commit SHA, write the version as a comment beside it, and let a bot propose updates.

   </details>

8. A start-up has three people, one web app, one stored deploy key and one free afternoon. What would you do first, and why?

   <details><summary>Answer</summary>

   Move the release into its own job, and use federation for it. This removes the stored key and separates the release from the packages. If time is left, set a waiting time. The SBOM and the signed origin can wait.

   </details>

## Key takeaways

- **The job that runs strangers' code holds no key.** The job that holds a key runs no strangers' code.
- **A stored key can be copied. A short-lived pass is worth little an hour later.** Use federation where you can.
- **Package code runs at three moments:** installation, tests and build.
- **Let new versions wait a few days, and keep a fast lane for security fixes.**
- **On the day: stop, make the key invalid, then replace everything that this key could read.** Clean up after that.
- **A lock file, an SBOM and a signed origin tell you what you have**, and not that it's good.
- **Green means "the build works".** It never meant "the build is honest".

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The cupboard on the pavement](#lock-c08)
- [Lock files, pinning, install scripts and age gates](#sec-devsecops/h-dependencies-lockfiles-pinning-install-scripts-and-age-gates)
- [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label)
- [The map of all cases](#lock-story)

Two questions for your team:

1. If one of our packages turned bad this morning, which keys could it read by lunchtime?
2. What nods at everything in our house, and which question do we ask it?

## Sources

- CISA about the changed GitHub Action tj-actions/changed-files: https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066
- The Hacker News, how many used it: https://thehackernews.com/2025/03/github-action-compromise-puts-cicd.html
- CISA about the npm worm Shai-Hulud: https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem
- OWASP Top 10:2025: https://owasp.org/Top10/2025/0x00_2025-Introduction/
- GitHub, secure use of actions: https://docs.github.com/en/actions/reference/security/secure-use
- GitHub, OpenID Connect reference with the forms of the subject: https://docs.github.com/en/actions/reference/security/oidc
- GitHub, OpenID Connect in Azure: https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-azure
- GitHub, artifact attestations: https://docs.github.com/en/actions/concepts/security/artifact-attestations
- GitHub, Dependabot options with cooldown: https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference
- npm configuration, min-release-age and ignore-scripts: https://docs.npmjs.com/cli/v11/using-npm/config
- Microsoft, workload identity federation: https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation
- SLSA: https://slsa.dev/
- CISA, Known Exploited Vulnerabilities catalogue: https://www.cisa.gov/known-exploited-vulnerabilities
- FIRST, Exploit Prediction Scoring System (EPSS): https://www.first.org/epss/
- FIRST, CVSS 4.0 user guide: https://www.first.org/cvss/v4.0/user-guide
