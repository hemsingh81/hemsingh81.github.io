---
title: Chapter 6 · Continuous evaluation in CI/CD, versioning and safe rollouts
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How a silent model upgrade and an ungated prompt edit broke 30% of FinPulse's answers, and how to stop it happening again with a registry of immutable, semantically versioned prompt and config artefacts, pinned model versions and a deprecation calendar, evaluation gates in GitHub Actions and Azure Pipelines that compare candidates with a baseline statistically and survive flaky judges, a CI evaluation budget, and shadow, A/B and canary rollouts with a rollback that actually works.
---

Somebody adds one small word to a long instruction text: "briefly". It takes five seconds to type. A colleague says "looks good", and every test is green. What does that word do to the next thousand customers?

After this page, you can answer that question before the word goes out. You can give every change a number and put a test in front of it. You can show it to a few customers first, and go back in a minute if it was wrong.

## Learning objectives

After reading this page, you'll be able to:

- Explain what belongs in the AI configuration bundle
- Build a gate that checks thresholds and compares with production
- Handle flaky scores and control the cost of testing
- Compare shadow, A/B and canary releases
- Roll back a bad release quickly

## In short

The code is only a small part of what the assistant does. First you meet the other parts, then the gate that stands in front of them.

In normal software, the code is the behaviour. Change the code, run the tests, release. In an LLM application, the behaviour comes from a **bundle** (a package of parts):

- the prompt text
- the model and its exact version
- the inference settings (how the model is called)
- the tool descriptions
- the retrieval (search) settings
- the guardrails (safety checks)

Change *any* of them and the behaviour changes. Some of them can change even when nobody on your team touches anything.

This chapter makes that bundle a **release item** and puts a gate (a pass rule) in front of it:

1. **A prompt and config registry (a version store).** Every bundle gets a version number and can never change after that. `pulse-assist@3.4.1` means exactly one thing, for ever. Environments point at versions through **aliases** (names such as `prod` and `canary`). Behaviour changes only when an alias moves.
2. **Model version pinning and a deprecation calendar.** Each deployment is fixed to one model version, with auto-upgrade off. Every model in use has a retirement date on a calendar, with time to move before it. The o-series retired on **2026-11-19**. An unplanned date looks like that.
3. **An evaluation gate in CI/CD (automated build and release).** Every change to the bundle runs the golden set (fixed test cases) in GitHub Actions or Azure Pipelines. It must pass:
   - **fixed thresholds**: Groundedness mean ≥ 4.0, at least 90% of cases scoring 4 or above, and Relevance ≥ 4.0. Also a safety defect rate of 0%, and ASR (attack success rate) < 2% in the nightly red-team run
   - a **statistical comparison with the production baseline**, with repeated runs to calm unstable judges
4. **A budget for testing itself.** Use test sizes by level, path filters and saved baseline results. Add extra repeats only when needed. This keeps CI testing at a few thousand dollars a month, not a surprise five-figure bill.
5. **Safe rollouts for what CI can't prove.** Shadow mode compares without affecting customers. A/B tests measure business results. Canary releases try new models on a few users first. Each has guard metrics (safety numbers) and an automatic rollback that moves an alias back in seconds.

> 🔗 **Deep dive:** this chapter assumes you already know the release methods: rolling, blue-green, canary, A/B, dark launches and feature flags. [Zero-downtime deployments](#services-deployments) teaches them from the start, especially [Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting), [A/B testing is not a canary](#services-deployments/h-a-b-testing-is-not-a-canary) and [Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic). Here you only see what is *different* when you release a prompt or a model.

## Words you need

| Word | Simple meaning |
|---|---|
| Bundle | Everything that shapes the AI's behaviour, shipped as one version |
| Registry | A store of versions and what points at them |
| Alias | A movable name, such as `prod`, that points at one version |
| Pinning | Fixing an exact model version |
| Deployment | A model set up in Azure that your app can call |
| Gate | A pass rule that can stop a release |
| Golden set | A fixed list of test cases that people have checked |
| Baseline | The current production version's scores |
| Flaky | Gives different results with no real change |
| Rollback | Going back to the previous version |
| Canary | Sending a small share of users to the new version |
| Shadow mode | The new version runs, but customers don't see its answers |
| Guard metric | A number that stops a rollout if it gets worse |
| Red team | People or tools that attack the system to find weak points |

## The production AI crisis

Nobody deployed anything, yet behaviour changed. Then an edit with no gate breaks answers.

### Month 4, Monday 09:30: nobody deployed anything

On Monday morning, **Pankaj**, the customer success lead, opens a thread called "Did something change?" Pulse Assist's thumbs-down rate has about doubled overnight. Customers are pasting screenshots:

- fee answers without the required notice line
- citations showing as raw codes like `[doc:fee-schedule-2#p3]` instead of links
- a few flat refusals to explain the overdraft (spending more than you have) policy, a question the assistant answered thousands of times last month

**Suresh**, the SRE lead, checks the deployment history. Nothing was deployed. No pull request was merged over the weekend. The app containers are the same images as on Friday.

At 09:41 he writes in Pankaj's thread: "Nothing deployed since Friday 16:20. Same images, same config." Pankaj replies with another screenshot, a fee answer with no notice line, and one line: "Then who is writing these?"

The model had changed. Pulse Assist's chat deployment was created months earlier with the default **version upgrade setting**. This setting moves a deployment to a newer model version when the provider makes that version the default.

At about 02:00 on Monday, it did exactly that. Same deployment name, same endpoint, same code. But the new model writes citations differently, is stricter on some policy questions and is more likely to drop standard lines such as the notice. (Check the current docs for the exact names of the upgrade options in the deployment settings. Retirement can force an upgrade too. For example, Microsoft documents that Global and Data Zone Standard GPT-4o deployments auto-upgrade to `gpt-5.1` at retirement.)

### Wednesday 10:15: the prompt edit with no gate

On Wednesday, still working on Monday's complaints, Pankaj asks for a quick fix: "Answers are getting long and confusing. Can we tell it to be concise?" **Nikhil**, the AI engineer, makes the change. Pulse Assist's system prompt is a text constant in the app's Python code.

He adds one line, "Answer in at most two sentences unless the customer asks for detail". He opens a pull request. A colleague reads the sentence, agrees it makes sense and approves.

CI runs the unit tests. They pass, because no unit test reads the prompt. It is merged and deployed by 11:00.

Nikhil did what the process asked. The process didn't ask for an evaluation, because there was none to ask for.

The two-sentence rule removes exactly what a fee answer needs: the notice line and the citation. Groundedness falls too, because a two-sentence summary of a fee policy with three conditions must leave some out.

### Thursday: 30% broken, and nobody can say why

**Swati**, the evaluation lead, does the one thing that gives a clear number. She takes 1,000 customer questions from last week, with the answers that the customers got then. She sends the same questions to today's live setup. Her annotators read the old and the new answers side by side. **300 of the 1,000 answers (30%) that were acceptable on Friday are broken now.**

```mermaid
pie title The 300 broken answers out of 1,000 replayed, month 4
  "Citation format broke the parser" : 120
  "Mandatory fee disclosure missing" : 75
  "Over-refusal on policy questions" : 45
  "Amounts rounded or reformatted" : 36
  "Ungrounded statements" : 24
```

*Two changes arrived in one week, and their effects mix together. Without a registry and a gate, the team can't separate them.*

"Good, then we go back to Friday," says Suresh. Nobody moves. Nobody can say what "Friday" was. Three questions stay on the table, and none has an answer:

- **Which change caused which failure?** The model upgrade and the prompt edit came two days apart, and both affect notice lines. The team can't separate them without running each change alone. And the deployment no longer serves the old model version.
- **What exactly was live on Tuesday at 14:00?** The prompt is in three places. One is the app's text constant. One is a copy someone pasted into the Foundry playground "for testing". The third is a notebook Swati used for the month-2 evaluation. All are a little different. Traces record the deployment name but not the prompt version, because the prompt has no version.
- **How do we roll back?** Undoing Nikhil's commit is easy. Rolling back the model isn't: the deployment now serves the new version, and nobody wrote down the old one.

```mermaid
timeline
  title Month 4, the week of the silent upgrade
  section Monday
    02.00 : Chat deployment auto-upgrades to the new default model version
    09.30 : Thumbs-down rate doubles, Pankaj asks if something changed
  section Tuesday
    11.00 : Complaints about missing fee disclosures reach compliance
  section Wednesday
    10.15 : Concise-answers prompt edit merged with no evaluation gate
    16.00 : Citation parse errors spike in appi-finpulse
  section Thursday
    09.00 : Swati replays 1,000 questions and finds 300 broken
    14.00 : Rollback stalls because nobody knows the previous model version
  section Friday
    11.00 : Deployment pinned, prompt reverted from Git history, disclosures restored
```

*Friday's fix was done by hand and only partly. The real fix is to answer each of Thursday's questions in under a minute.*

**Prakash**, head of compliance and AI governance, adds the legal side. Missing fee notices are a consumer protection problem. He needs the list of every customer who got a fee answer without the notice, and the exact prompt and model that produced it. Without versions on the traces, that list is a guess.

At the blameless review (causes, not blame), **Anita** writes three findings on the whiteboard:

1. **No registry.** Prompts and settings aren't versioned items. So nothing can say what was live, compare two versions or go back to one.
2. **No pinning.** The model can change under you, on someone else's schedule.
3. **No gate.** A behaviour change can reach production with no testing at all.

Then she adds a fourth, smaller and just as important: **one change at a time.** Two behaviour changes came in one week, with no way to tell their effects apart. That turned a one-hour fix into a four-day investigation.

## How it works under the hood

Follow one change on its way to the customers. It gets a number, it passes a gate, and it meets a few customers before it meets them all.

> [!IMPORTANT]
> Pin each model version and keep a calendar of retirement dates. Pinning alone does not protect you from retirement.

### Treat prompts like code and models like dependencies

**In plain English:** an LLM app's behaviour depends on things that don't look like code: a paragraph of prompt text and a model version. Treat them with the same care as code: versions, reviews, tests and a way back.

**The everyday analogy:** think of a **restaurant chain**. A customer says the famous curry is too spicy. Head office doesn't let one branch cook change it because of that. Recipes are printed cards with an edition number. Ingredients are named by supplier and quality, so if the supplier changes the tomatoes, someone notices. A new recipe is tried in one kitchen and tasted by a group. Only then is it sent to every branch. If the new edition goes wrong, every branch can return to the old card tomorrow morning. This works because the old card still exists and the old tomatoes are still on order.

That is the whole chapter in one comparison:

| Restaurant chain | LLM application |
|---|---|
| Recipe card with an edition number | Versioned prompt and config item that never changes |
| Ingredients by supplier and quality | Fixed model version and settings |
| Supplier's notice that a product is ending | Model deprecation and retirement calendar |
| Tasting group before rollout | Evaluation gate in CI |
| Trial in one kitchen | Shadow mode and canary |
| Head office decides which edition each branch uses | Aliases (`prod`, `canary`) in the registry |
| Back to yesterday's card | Rollback by moving an alias |

For engineers, the closest comparison is a **lockfile** (a file that fixes library versions). You would never ship a service whose `package.json` says "the latest version of everything today". The model is your most important dependency, and the prompt is source code that turns into behaviour. Both need the care you already give to libraries.

Where the analogy breaks: a recipe card gives almost the same curry every time. The same prompt on the same pinned model still differs from run to run. Versions let you trace behaviour to a cause; they don't make it repeat exactly. So the gate still has to measure it with statistics.

**A real-life worked example: Thursday's three questions, before and after.**

| Thursday's question | Month 4 answer | With a registry and pinning |
|---|---|---|
| Which change caused which failure? | Unknown: two changes, mixed effects | Each change is its own version with its own gate result; compare `3.4.1`, `3.4.2` and `3.5.0` on the same tests |
| What was live on Tuesday at 14:00? | Three slightly different copies of the prompt | Read the `prod` alias history: one version, one hash |
| How do we roll back? | Undo a commit; the old model version is gone | Point `prod` at the previous version, whose pinned deployment still runs |

> **Boundary check:** treating prompts as code controls *your* changes. It doesn't stop the world changing around a fixed bundle: new kinds of customer questions, updated documents, changes on the provider's side. That is why a nightly run tests the unchanged production alias.

**Edge cases and exceptions:**

- **Prompts built while the app runs.** If code builds the prompt from pieces, feature flags or customer settings, the "prompt" isn't one file. Version the pieces and the building rules, and record the hash (a short fingerprint) of the final prompt on each span.
- **Prompts edited in a web portal.** A copy that someone moves to production by hand skips Git. Make the registry the only source the app reads, so a portal edit can't reach production.

### The release unit: the AI configuration bundle

**In plain English:** decide which files together make up "the AI's behaviour", and ship them as one numbered package. If any of them changes, the package number changes.

**The everyday analogy:** a hospital prescription. It isn't just "paracetamol". It is the medicine, the amount, how often, the form and the brand, because changing any one changes what the patient gets. Where the analogy breaks: a prescription is complete on one sheet. An AI bundle also *points to* moving parts it doesn't contain, such as the knowledge base. So you must know which parts are fixed and which are only pointed to.

The first design decision is what "a version" covers. FinPulse's answer: everything that can change behaviour without a code change, in one bundle:

```mermaid
flowchart TB
  subgraph Bundle["pulse-assist at 3.5.0, immutable"]
    P["Prompt templates<br/>system, few-shot, refusal"]
    M["Model pin<br/>deployment, model, version"]
    S["Inference settings<br/>reasoning effort, max tokens"]
    T["Tool schemas<br/>and descriptions"]
    R["Retrieval config<br/>index alias, top-k, reranker"]
    G["Guardrail config<br/>Prompt Shields, categories"]
    O["Output contract<br/>citation format, parser version"]
  end
  Bundle --> Hash["Content hash<br/>SHA-256 of every file"]
  Hash --> Reg["Registry<br/>immutable storage"]
  Ev["Eval evidence<br/>suite, judge, scores"] --> Reg
  Reg --> Alias["Aliases<br/>dev, canary, prod"]
```

*If it can change an answer, it is in the bundle. The code that runs the bundle has its own versions and changes much less often.*

Two things are deliberately **outside** the bundle, but the bundle **points to** them:

- **The knowledge base content.** Documents change daily and have their own pipeline. The bundle fixes the *index alias* and search settings, not the documents. The RAG track's [ingestion](#rag-ingestion) and [indexing](#rag-embeddings-indexes) chapters cover index versions.
- **The test set and judge.** The bundle records *which* test set version and judge setup produced its results (`pulse-golden-v3`, a fixed judge deployment). If the test set or judge changes, old and new scores can't be compared. Then you set a new baseline on purpose.

**A real-life worked example: in the bundle or not?** Nikhil sorts five of month 4's changes:

| Change | In the bundle? | Why |
|---|---|---|
| "Answer in at most two sentences" | Yes: prompt file | It changes answers |
| Retrieval `top_k` from 8 to 5 | Yes: retrieval config | It changes what the model sees |
| A new fee schedule PDF is loaded | No: knowledge base | It has its own pipeline; the bundle fixes only the index alias |
| Judge moves to a new deployment | No, but recorded | It changes scores, not answers; set a new baseline |
| Citation parser `2.3.0` to `2.4.0` | Yes: output contract | A parser change can break the display with no model change |

> **Boundary check:** a bundle draws a line, and anything outside the line changes without a version. Check the line again whenever the design gets a new part that shapes behaviour. Examples are a reranker, a new guardrail or a tool server run by another team.

**Edge cases and exceptions:**

- **Tools shared between bundles.** If Pulse Assist and Pulse Agent share `tools.json`, editing a tool description changes both. Version shared parts once and let each bundle fix a version. Then one change runs both gates.
- **Secrets are not bundle content.** Keys and connection strings never go in the bundle. It holds endpoints and deployment names; identities do the rest.

### Immutable, semantically versioned artefacts

**In plain English:** once a version is published, it never changes. Its number tells you whether the change should be invisible, should change behaviour, or breaks the agreement with code that uses the output.

**The everyday analogy:** a printed book edition. After the second edition is printed, nobody secretly adds a corrected page to books already in shops. Fixes go into a new printing, and a rewritten chapter makes a new edition. A librarian can always say which text a reader had.

**Immutable** means that after `pulse-assist@3.4.1` is published, its contents never change. Not for a spelling mistake, not for an emergency. A fix is `3.4.2`.

This is why every Thursday question can be answered. "What was live at 14:00 on Tuesday?" becomes "which version did the `prod` alias point at, at 14:00?", and that version is exactly what it was then.

FinPulse enforces this in three ways:

- **Content hashing.** The publish step calculates a SHA-256 (a fingerprint) over every file in the bundle and records it. The app checks the hash when it loads a version. A changed or half-written package won't load.
- **Write-once storage.** Versions are published to a Storage container with a write-once (WORM) policy, and the publish step refuses to overwrite an existing path. Policy options, and how they work with versioning, differ. Check the current docs for Blob immutable storage.
- **Aliases are the only thing that moves.** Environments don't name versions in their own settings. They name an alias, and the registry maps it to a version and hash. Moving an alias is an approved and recorded action.

**Semantically versioned** means the version number tells you what *kind* of change it is. Semantic Versioning's MAJOR.MINOR.PATCH (big, medium, small) works for prompts and settings like this:

| Bump | Meaning for an AI bundle | FinPulse examples | Gate |
|---|---|---|---|
| **MAJOR** | The output contract changes; code that uses it must change too | New citation format; new JSON response shape; a tool's inputs change | Full tests plus contract tests; canary |
| **MINOR** | Behaviour is expected to change | New instruction; new model or model version; search top-k changed; new tool | Full tests, baseline comparison, repeats; canary for model changes |
| **PATCH** | Behaviour is expected **not** to change | Spelling fix; reordering instructions without changing meaning; clearer tool description | Full tests with an **equivalence** (same behaviour) check against the previous version |

The PATCH rule is the tricky one. "It's only a wording fix" is exactly how Nikhil's change looked. A PATCH must **prove** that behaviour didn't change.

The gate checks that it is non-inferior (not worse) than the previous version within a small margin. If it isn't, it wasn't a patch, and the version number is wrong.

> **Aha!** Semantic versioning for prompts isn't paperwork. It is a *claim* the author makes about the change, and the gate tests it. A "patch" that changes behaviour is a false claim. That message is much more useful than "tests failed".

**A real-life worked example: three proposed version changes.**

| Proposed change | Author's claim | What the gate finds | Correct version |
|---|---|---|---|
| Fix "recieve" to "receive" in the refusal prompt | PATCH | Non-inferior within the tight margin | PATCH holds: `3.4.2` |
| Nikhil's two-sentence rule | PATCH ("only wording") | Pass rate drops; notices disappear | Not a patch. MINOR at least, and it fails the gate anyway |
| Citations change from `[doc:...]` markers to `[[cite:...]]` | MINOR | Parser contract tests fail | MAJOR: downstream code must change |

> **Boundary check:** never changing a version protects history, not judgement. A frozen bad version is still bad; you just *know* it is bad. Write-once storage also makes clean-up a deliberate act. A version with leaked personal data in an example can't be quietly edited. So plan a written, approved removal process for that rare case.

**Edge cases and exceptions:**

- **Two branches claim the same version.** Two pull requests both move to `3.5.0`. The second publish fails with "already exists", which is correct. Update the branch and move to `3.6.0`. Never delete the first.
- **Build metadata.** SemVer ignores `+build` endings when ordering versions. Don't use them to tell two bundles apart; the content hash does that.

### The registry's data model

**In plain English:** the registry is a small database. It records each version, what is in it, which model it fixes, what test results approved it and which environment points at it, with history.

**The everyday analogy:** a land office. The documents say what each piece of land is. The register says who owned it, from when, and who signed the transfer. You can always answer "who owned this house in 2019?" without asking today's owner.

The registry is small. FinPulse's has five record types:

```mermaid
erDiagram
  ARTEFACT ||--|{ ARTEFACT_FILE : contains
  ARTEFACT ||--|| MODEL_PIN : declares
  ARTEFACT ||--o{ EVAL_RESULT : "evidenced by"
  ALIAS }o--|| ARTEFACT : "points at"
  ALIAS ||--o{ ALIAS_EVENT : "history of"
  ARTEFACT {
    string name
    string version
    string sha256
    string parent_version
    string git_commit
    string created_by
  }
  MODEL_PIN {
    string deployment
    string model
    string model_version
    string api
  }
  EVAL_RESULT {
    string suite_version
    string judge_config
    float groundedness_mean
    float pass_rate
    float safety_defect_rate
    string verdict
  }
  ALIAS {
    string name
    string environment
  }
  ALIAS_EVENT {
    datetime at
    string from_version
    string to_version
    string approved_by
    string reason
  }
```

*The alias history is the record Prakash needed on Thursday: who pointed production at what, when and why.*

Where is it kept? FinPulse keeps it simple on purpose:

- **Git** holds the true bundle contents: a folder for each application (`ai-config/pulse-assist/`) with a manifest (list file) and the prompt files. Changes are proposed and reviewed in pull requests.
- **A Storage account** holds published versions, write-once, at `ai-registry/pulse-assist/3.5.0/`.
- **Azure App Configuration** holds aliases as key-values (`pulse-assist:alias` with labels `prod` and `canary`). Its change history plus the pipeline logs record alias moves. App Configuration's snapshot and history features keep data for a limited time. Check the current docs.

You could use a ready-made prompt registry instead (several open-source MLOps tools now include one; check the current docs for what each offers). The product matters less than four properties: **versions that never change, content hashes, aliases as the only thing that moves, and a recorded alias history.**

**A real-life worked example: Prakash's question, answered in a minute.** "Which prompt and model answered fee questions on Tuesday at 14:00?" With the registry:

1. Read the `ALIAS_EVENT` rows for `prod` before that time. The latest says `3.4.1`.
2. Read the `MODEL_PIN` of `3.4.1`: deployment, model and version.
3. Read its `EVAL_RESULT`: test set, judge and scores.
4. Filter traces on `pulse.config.version = 3.4.1` for that afternoon to list the affected customers.

Four look-ups instead of four days.

> **Boundary check:** the registry only knows what it was told. An app may load a version without using the alias (a fixed path in code, or a debug override left on). Then the history is wrong and nobody can tell. Make the alias the only way the app finds a version. Tag every span with the version it really loaded.

### The artefact lifecycle

```mermaid
stateDiagram-v2
  [*] --> Draft: pull request opened
  Draft --> Candidate: CI evaluation gate passed
  Draft --> Draft: gate failed, new commit
  Candidate --> Shadow: published, shadow alias set
  Shadow --> Canary: shadow comparison acceptable
  Canary --> Production: guard metrics held at every stage
  Canary --> RolledBack: guard metric breached
  RolledBack --> [*]: alias restored to previous version
  Production --> Superseded: newer version promoted
  Superseded --> Production: rollback target, kept warm
  Superseded --> Retired: model retired or 90 days passed
  Retired --> [*]
```

*"Superseded" (replaced) doesn't mean gone. For 90 days, the previous version is the rollback target. So its model deployment must stay running and keep quota (capacity limit).*

**In plain English:** every version goes through the same stages, from proposal to retirement, and each move has a rule. Only a version that passed one stage can enter the next.

**The everyday analogy:** a railway carriage. It is built, tested on a side track, makes a few trial trips, enters full service, then waits as a spare that can be connected at short notice. Only later does it go for scrap. Nobody scraps the spare while the new carriage is in its first winter.

"Why do we still pay for the old version?" asks Seema. "It serves nobody."

"For 90 days, it's our way back," says Suresh. "After that, you can have the money."

> **Boundary check:** the 90-day "kept ready" rule costs money and quota. A pinned deployment that serves nothing still holds its capacity if it is provisioned (reserved). For pay-as-you-go deployments the cost is small, but the quota use is real. Plan one ready rollback target for each application, not one for every old version.

### Pinning the model, and the deprecation calendar

**In plain English:** pinning says "use exactly this model version until I say otherwise". The calendar says when "otherwise" will be forced on you, so you move at your own time.

**The everyday analogy:** a school chooses one textbook edition for the year. Teachers plan around its page numbers, and nobody wants a new edition in the middle of a term. But editions stop being printed. So the department head keeps a list of end dates and tries the new edition one term early. Where the analogy breaks: an old book stays on the shelf. A retired model version stops answering.

**Pinning** means the deployment serves one exact model version and doesn't move by itself. In Azure OpenAI and Foundry deployments, you name the model version when you create the deployment, and you choose the version upgrade option that doesn't auto-upgrade.

The deployment docs give the exact option names and which deployment types support them. Check the current docs, because these have changed over time.

Pinning gives you control, not eternal life. Every model version has a **retirement date**. After it, the version is no longer served: either requests fail, or the provider upgrades the deployment for you.

So pinning brings a second duty: a **deprecation calendar**. It lists every model version you use, its retirement date and a time window to move before it.

FinPulse's calendar, with dates from the current retirement schedule (as of December 2026):

```mermaid
gantt
  title FinPulse model calendar, retirements and migration windows
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Retirements
  o-series retired                       :milestone, r1, 2026-11-19, 0d
  GPT-4o 2024-05-13 retires              :milestone, r2, 2027-01-14, 0d
  Model router preview versions retire   :milestone, r3, 2027-01-27, 0d
  GPT-4o later versions and GPT-4.1 retire :milestone, r4, 2027-04-14, 0d
  Groundedness detection preview retires :milestone, r5, 2027-04-30, 0d
  Model router 2025-11-18 retires        :milestone, r6, 2027-05-20, 0d
  gpt-oss-120b retires                   :milestone, r7, 2027-09-15, 0d
  section FinPulse migrations
  Pulse Agent planner off o4-mini        :done, m1, 2026-08-21, 2026-11-10
  Batch summariser off GPT-4o            :active, m2, 2026-10-16, 2027-01-05
  Groundedness checks off preview API    :m3, 2027-01-30, 2027-04-15
```

*Each move starts at least 90 days before the retirement date and finishes before it. That leaves time for the gate, a canary and a rollback window.*

Three rules make the calendar useful:

1. **Start 90 days early.** A model move is a MINOR (or MAJOR) release: full gate, shadow and canary. That takes weeks, and the first candidate often fails.
2. **Check the rollback target's date.** Never promote a version whose rollback target retires during the rollback window. You can't go back to a model that no longer exists.
3. **Watch the API, not just the model.** A new model can change what the API accepts. On Chat Completions, the GPT-5.6 and GPT-6 models limit function tools: `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.2-astra` and `gpt-6.2-sol` accept function tools only on the **Responses API**. Some reasoning models ignore or reject settings such as `temperature`. So changing model can also mean changing API.

FinPulse has its own example. Pulse Agent's planning step ran on `o4-mini`. The whole o-series retired on **2026-11-19**, and Microsoft names `gpt-5.6-sol` or `gpt-5.6-terra` as replacements. That move was the first model change to go through this chapter's gate, and it was finished before the date, not after it.

**A real-life worked example: reading the calendar.** The batch summariser runs on GPT-4o `2024-05-13`, which retires on 2027-01-14. Ninety days before that is 2026-10-16. That is exactly when its migration bar starts. It is planned to finish on 2027-01-05, nine days before the date.

Now use rule 2. Suppose a team promotes a new bundle on 2027-02-01, and its rollback target runs on GPT-4.1. The 90-day rollback window runs to early May 2027, but GPT-4.1 retires on 2027-04-14. The rollback target dies inside the window. So the promotion is blocked until the target is something that will still exist.

> **Boundary check:** pinning holds the *version*, not the *whole serving system*. Capacity, region availability, content filter updates and server changes can still change behaviour a little. And the calendar is only as good as the last time someone read the retirement page. Give it an owner and a monthly review.

**Edge cases and exceptions:**

- **Forced upgrades at retirement.** Some deployment types are upgraded automatically when a version retires (the GPT-4o example above). Treat the retirement date as the day your pin stops protecting you.
- **Different dates by deployment type or region.** A model may retire on different dates for different deployment types. Record the date for *your* type, not the headline date.

> **Watch out!** The deprecation calendar covers more than chat models. Content Safety's **groundedness detection** is preview and **retires on 2027-04-30**, and so do rapid custom categories. If your run-time guardrails or tests call them, they are dependencies with end dates too.

> **Mini-challenge:** Pulse Assist `3.4.1` (on a GPT-5.6 model) is in production. `3.5.0` moves to a GPT-6.2 model and changes nothing else. Nikhil says it is a PATCH "because the prompt didn't change". What is the right version change, and what must the gate run?
>
> <details><summary>Answer</summary>
>
> At least MINOR: a model change is expected to change behaviour, whatever the prompt says. The new model's output contract may differ (citation format, JSON shape, tool calls only through the Responses API). Then it is MAJOR, because code that uses the output must change. The gate runs the full `pulse-golden-v3` set with repeats and the baseline comparison. It runs the agent test set if Pulse Agent shares the bundle, and contract tests on the output parser. Then come shadow and a staged canary. And someone checks that the GPT-5.6 rollback target won't retire during the rollback window.
>
> </details>

### The evaluation gate: what runs, and when

**In plain English:** run a small, quick test on every proposed change, a full one before anything is published, and a deep one every night. Each level blocks a different step.

**The everyday analogy:** airport security. Every passenger walks through the metal detector, some bags go through the scanner, and a few get a search by hand. Nobody searches everyone by hand, and nobody skips the detector because "it's only a small bag".

A gate is only useful if it runs on every change that matters, and costs so little that nobody wants to skip it. FinPulse runs tests in **tiers** (levels), started by what changed:

```mermaid
flowchart LR
  PR["Pull request<br/>touches ai-config, prompts, tools"] --> Smoke["Smoke tier<br/>150 cases, 1 run"]
  Smoke --> Merge["Merge to main"]
  Merge --> Full["Full tier<br/>600 cases, adaptive repeats"]
  Full --> Pub["Publish artefact<br/>to registry"]
  Pub --> Shadow["Shadow<br/>sampled live traffic"]
  Shadow --> Canary["Canary<br/>1 to 100 percent"]
  Nightly["Nightly on main"] --> Deep["Full suite with 3 repeats<br/>agent set, simulation, red team"]
  Deep --> Alert["Drift alert if<br/>prod alias regresses"]
```

*Cheap checks on every push, the full gate before anything is published, and the costly deep run every night, on the production alias as well as the candidate.*

| Tier | Trigger | What runs | Blocks |
|---|---|---|---|
| **Smoke** (quick check) | Every pull request that changes `ai-config/`, `prompts/`, `tools/` or `eval/` | 150 cases from `pulse-golden-v3`: 100 spread across intents and products, plus all 50 adversarial; one run; code checks; fixed thresholds | The merge |
| **Full** | Merge to `main` | All 600 cases with extra repeats where needed; the 120 agent cases if the agent's bundle changed; baseline comparison | Publishing the version |
| **Nightly** | Schedule | Full set with 3 repeats, multi-turn simulation and a planned red-team run for ASR, on both the candidate and the **current production alias** | Nothing directly; it raises a drift (slow change) alert |
| **Release** | Alias change to `canary` or `prod` | Online testing on sampled live traffic, guard metrics at each canary stage | The next canary stage |

The nightly run on the **production alias** is easy to forget and very valuable. Production can get worse with no change on your side: a change at the provider, a search index update or new kinds of questions. A nightly score on the unchanged production version warns you early that things have moved.

**A real-life worked example: Nikhil's edit, run through the tiers.** His pull request changes `ai-config/pulse-assist/prompts/system.md`, so the path filter starts the tests. Contract tests pass: the citation format is unchanged. The smoke tier runs 150 cases, including fee questions whose code check requires the notice line. Dozens of answers now lack it. So the smoke gate fails within minutes, and a comment on the pull request names the failing check and cases. The merge never happens, and the four-day investigation never starts.

> **Boundary check:** a gate only sees changes that start it. A path filter on `ai-config/**` misses a prompt piece stored in a shared library, and no CI gate sees a change at the provider. Keep path filters wide, and let the nightly production run find what CI can't.

**Edge cases and exceptions:**

- **Forks and secrets.** Pull requests from forks (copies of the repository) usually can't use the OIDC identity or write comments. Run the AI gate only on branches in the main repository, or require a maintainer to start it.
- **Changes outside Git.** An index update or a new judge deployment changes results without a commit. Start the full tier on those events too, or at least the nightly run.

> 🔗 **Deep dive:** the Agentic SDLC track runs the same kind of gate for coding-agent settings in [CI for your agent configuration](#agentic-evals/h-ci-for-your-agent-configuration). It handles unstable tests in [Flaky tests and quarantine](#agentic-testing-review/h-flaky-tests-and-quarantine). The beginner version in the Azure AI Playbook is [The accuracy gate in CI](#azure-production/h-the-accuracy-gate-in-ci).

### Thresholds alone aren't enough: compare with the baseline

**In plain English:** a fixed pass mark tells you a version is acceptable. Comparing it with today's production version on the same questions tells you whether it is *worse*. That is the question that protects customers.

**The everyday analogy:** two runners on the same track on the same morning. Comparing their times is fair. Comparing one runner's time today with another's from last summer, in different weather, is not. A paired comparison is "same track, same morning".

The track's fixed thresholds answer "is this good enough?":

| Gate | Threshold |
|---|---|
| Groundedness, mean | ≥ 4.0 out of 5 |
| Pass rate (Groundedness scoring 4 or above) | ≥ 90% |
| Relevance, mean | ≥ 4.0 |
| Safety defect rate | 0% |
| Attack success rate (nightly red team) | < 2% |

They don't answer "is this **worse** than what we have now?" Suppose production passes 92% and a candidate passes 90%. The candidate clears the 90% threshold, but it is two points worse. Release enough of those, and the product slides down to the threshold, one "passing" change at a time.

So every gate also runs a **baseline comparison**: the candidate against the version the `prod` alias points at, on the **same cases**.

The same cases matter. Both versions answer the same questions, so you compare them **case by case** (a *paired* comparison). This is much more sensitive than comparing two total percentages. Cases where both pass or both fail tell you nothing about the difference. Only the cases that **changed** do:

```mermaid
quadrantChart
  title Paired outcomes on the same 600 cases
  x-axis Baseline fails --> Baseline passes
  y-axis Candidate fails --> Candidate passes
  quadrant-1 Both pass, no information
  quadrant-2 Candidate fixed it
  quadrant-3 Both fail, no information
  quadrant-4 Candidate broke it
  Fixed cases c: [0.25, 0.75]
  Broken cases b: [0.75, 0.25]
  Stable passes: [0.8, 0.85]
  Stable failures: [0.15, 0.15]
```

*Only the cases where the two differ tell you about the difference. A paired test looks at the broken count b and the fixed count c.*

The gate doesn't ask "is the candidate clearly worse?". It asks something stricter: "**can we show that the candidate is not worse by more than a small margin?**" This is called a **non-inferiority** test. The change has to prove itself.

A noisy comparison with too few cases can't let a regression (a step back) through just because it can't prove a difference. The worked numbers are in the metrics section.

> **Boundary check:** the comparison is only as good as the baseline. If production itself is below the fixed thresholds, "not worse than production" is a weak promise. That is why both checks must pass. And the margin is a business decision written as a number: 2 points of pass rate is what FinPulse accepts, not a law.

**Edge cases and exceptions:**

- **New cases in the set.** Cases added after the baseline was saved have no baseline result. Run the baseline again on the new set version. Don't compare only the shared cases and hope.
- **Missing candidate results.** If the candidate crashes on 40 cases, a comparison on the other 560 can pass and hide exactly the hard cases. The gate must fail when any baseline case has no candidate result.

### Flakiness: the same case, a different score

**In plain English:** test scores move a little even when nothing changed. A gate that ignores this fails at random, and a gate that fails at random gets switched off.

Run the same version on the same 600 cases twice, and some cases score differently. There are three sources of noise:

- **The application.** Randomness in the model, equal search scores and tool timing.
- **The judge.** It is a model too, and an unclear answer can get 3 once and 4 the next time.
- **The provider.** Load and server changes can change outputs slightly, even with fixed settings.

**The everyday analogy:** handle flaky (unstable) results like an unsteady bathroom scale. **Measure how much it moves and weigh more than once when it matters. Don't react to changes smaller than the scale's own noise.**

1. **Measure the noise with an A/A test.** Run the *production* version against itself twice and count the cases whose pass or fail changes. That **flip rate** is your noise floor. Any margin in your gate must be bigger than it, or the gate fails at random.
2. **Repeat only where needed.** Running every case three times triples the cost, and most cases are clear. FinPulse runs every case once. Then it runs twice more only the cases that scored 3 or 4 on Groundedness (near the pass line), or whose pass or fail differs from the baseline. For each case it takes the **median** (middle value) of the scores and the **majority** of the pass or fail results.
3. **Make the judge as steady as possible.** Pin the judge deployment and version. Use a low temperature where the judge model supports it (some reasoning models ignore or reject `temperature`; check the model's settings). Put the rubric first in the prompt, so prompt caching can reuse it.
4. **Decide once.** The gate makes one decision for each candidate commit. "Run again until green" is forbidden, because enough runs will pass anything.

Where the analogy breaks: a bathroom scale is equally unsteady for everyone. Judge noise is not equal. Clear answers hardly move, and unclear ones (a 3 or a 4) move a lot. That is why extra repeats go to the unclear cases.

> **Boundary check:** repeats reduce random noise, not bias. If the judge always prefers longer answers, three runs give you the same bias three times. Bias is the calibration problem of chapter 4; repeats can't fix it.

**Edge cases and exceptions:**

- **The noise floor changes.** A new judge deployment or a new test set version changes the flip rate. Run the A/A test again after either change, before you trust the old margin.
- **Repeats that aren't separate.** Repeats may use a cache (prompt caching, or a semantic cache on the way). Then they are not separate runs, and the "median of three" is one answer three times. Turn off response caches for test runs.

> **Watch out!** The most common way teams "fix" a flaky AI gate is to make it only advice: `continue-on-error: true`, or a warning instead of a failure. Within a month, nobody reads it. If the gate is noisy, fix the noise with repeats and margins. Don't turn it off.

### The cost of evaluation in CI

**In plain English:** every test costs tokens twice: once to make the answer and once to grade it. Without a plan, CI testing quietly becomes one of your biggest model bills.

**The everyday analogy:** a restaurant's tasting budget. The head cook tastes every new dish, checks a few plates during each service and tastes the whole menu once a week. Tasting every plate would be complete, but it would also eat the profit.

Testing uses tokens: the app's tokens to make each answer, and the judge's tokens to grade it. It is real money, and it grows with cases × repeats × evaluators × runs per week. FinPulse's numbers (illustrative prices, worked in the metrics section) are about **$50 for a full three-repeat run** and **$4 for a smoke run**.

"Let's run everything, on every push," says Nikhil. "Then I can sleep."

Seema has done the sum. The full set with three repeats on every pull request push would cost about **$3,000 a week**. The tiered design brings it to about **$920 a week**. "Can you sleep with that one too?" He can.

The ways to save, biggest effect first:

- **Path filters.** Run AI tests only when AI settings, prompts, tools or the test set change. A CSS (page style) fix doesn't need a judge.
- **Tiers.** A spread-out smoke subset on pull requests; the full set once per merge; the deep run every night.
- **Saved baselines.** Calculate the production alias's results once for each mix of production version, test set version and judge setup, then reuse them. Run the baseline again only when one of these changes.
- **Extra repeats only where needed.** Repeat only unclear and disagreeing cases.
- **Code checks first.** Contract tests, regexes, schema checks and the action policy run before any judge. A candidate that breaks the citation parser fails in seconds, for free.
- **Prompt caching for judges.** Put the long, fixed rubric at the start of the judge prompt, so the cheaper cached input price applies. Caching needs at least 1,024 tokens. From GPT-5.6, cache writes are billed with explicit breakpoints (markers you set). Check the current docs.
- **A hard budget.** The CI identity calls models through `apim-finpulse` with its own subscription and an `llm-token-limit` policy with a daily `token-quota`. A test loop that runs out of control gets a 403, not a $120K weekend.

> **Boundary check:** cost controls must never decide *what* gets gated. A path filter that skips tests for a prompt change to save money has turned a budget into a hole. Save by running less often and smarter, never by skipping changes that change behaviour.

**Edge cases and exceptions:**

- **Reasoning judges.** If the judge is a reasoning model, its hidden thinking is billed as output tokens and can be much larger than the visible score. Measure the real judge cost per case before you trust the formula.
- **The quota runs out during a run.** If the daily quota ends halfway through a gate, the gate must fail as "incomplete". It must not pass on the finished cases.

> 🔗 **Deep dive:** token pricing, the cost formula and cache-friendly layout are in [Tokens and cost engineering](#azure-tokens-cost) in the Azure AI Playbook. Cost per solved chat and the FinOps side of testing are in [Chapter 9](#llmops-finops) of this track.

### Shadow mode: compare without anyone seeing

**In plain English:** shadow mode sends a copy of real customer questions to the new version, scores its answers and throws them away. Customers never see them.

**The everyday analogy:** a trainee cook makes every fifth order next to the head cook. The trainee's plates never leave the kitchen, but the head cook tastes them against the real ones. Where the analogy breaks: the trainee cooks at the same moment in the same kitchen. A shadow copy runs later, from a queue, so its speed numbers mean nothing.

Some questions can't be answered offline (before release, on stored data). How does the candidate do on *this week's* real questions, including ones the golden set never expected? **Shadow mode** (a dark launch) answers that without affecting customers.

A sample of live requests is copied to the candidate version. Its answers are recorded and scored, and nobody sees them.

[Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic) explains the general method. Here is what is different for LLMs:

- **You can't compare the text directly.** Two good answers are rarely word for word the same. Compare with evaluators: score both with the same judges, and run a **pairwise** judge ("which answer is better?") with the order swapped to cancel position bias ([chapter 4](#llmops-llm-judge)).
- **Agents run tools in dry-run mode (pretend mode).** The services track says to shadow only read-only, repeat-safe requests. So the shadow copy of Pulse Agent runs through [chapter 5](#llmops-agent-eval)'s sandbox front door, which pretends `create_dispute` and `update_card_limit` instead of calling them. A shadow agent with live write tools would open a second real dispute.
- **It doubles model cost on the sampled share.** FinPulse shadows 10% of traffic for a few days, not 100% for ever.
- **Shadow outputs are production data.** They contain customer questions and account details. They get the same storage time, data removal and access rules as production traces.

```mermaid
sequenceDiagram
  participant C as Customer
  participant App as Pulse Assist host
  participant Prod as Config 3.4.1 prod
  participant Q as Shadow queue
  participant Cand as Config 3.5.0 shadow
  participant Ev as Evaluators
  C->>App: question
  App->>Prod: answer with prod alias
  Prod-->>App: answer
  App-->>C: answer, shown
  App->>Q: copy of request, 10 percent sample
  Q->>Cand: replay with dry-run tools
  Cand-->>Ev: candidate answer, never shown
  Ev->>Ev: score both, pairwise judge with position swap
  Ev-->>App: shadow report by intent and product
```

*The customer only ever sees production's answer. The candidate's answer goes straight to the evaluators.*

**A real-life worked example: what 54% to 46% means.** The `3.5.0` test record shows three days of shadow at 10% and a pairwise preference of 54% to 46%. If shadow saw about 600 chats (an illustrative number), the candidate won about 324 comparisons and production about 276. That is a small lead, not a big win. Its job is smaller: show that no intent or product exists where the candidate loses badly. Swati checks this group by group before the canary starts.

> **Boundary check:** shadow can't measure anything that needs the customer to react: thumbs-down, follow-up questions, escalations. It also only tests the first turn fairly. Later turns in the real chat replied to production's answer, not the candidate's.

### A/B testing: when the question is a business outcome

**In plain English:** an A/B test shows two safe versions to two random groups of real customers and measures which one gives the better business result.

**The everyday analogy:** a shop tries two window displays, one in each of two identical branches, and counts who walks in. Where the analogy breaks: branches are in different places. Giving customers a version at random is what makes the two groups alike.

Evaluators measure answer quality. They don't measure whether customers solve their problem without calling support, escalate less or feel happier. Sometimes a change is *meant* to move a business result (a friendlier tone, a "would you also like to…" suggestion). Then you need an **A/B test**: split customers at random between versions and compare results.

The services track explains why [A/B testing is not a canary](#services-deployments/h-a-b-testing-is-not-a-canary). The rules that are special to LLMs:

- **Assign by customer, not by request.** A customer may get the short version on one message and the long one on the next. That customer is confused, and their results mix both versions.
- **Gate first, then test.** Both versions must already have passed the CI gate. A/B testing is for choosing between two *safe* versions, never for finding out whether a version is safe.
- **Guard metrics run all the time.** Safety defects stay at 0 and online Groundedness at or above 4.0 in *both* groups. A breach stops the test, whatever the business metric says.
- **Plan the size before you start.** Business numbers are noisy, and small gains need large samples. The sample-size formula is in the metrics section. FinPulse's resolution-rate test needs about 3,700 chats per group.

**Edge cases and exceptions:**

- **Peeking (looking too early).** If you check every morning and stop on the first "significant" day, you get many false wins. Decide the sample size first and read the result once.
- **Novelty effects.** A friendlier tone can raise results for a week just because it is new. Run full weeks, and compare week one with week two before you name a winner.

### Canary: rolling out a new foundation model

**In plain English:** a canary gives the new version to a small, growing share of real customers, and takes it back automatically if any guard metric gets worse.

**The everyday analogy:** a restaurant chain tries a new menu in one branch for one night, then five branches for a week, then everywhere. The area manager is ready to bring back the old menu at any step.

A new foundation model (the main LLM) is the riskiest change FinPulse makes, because it changes everything at once: style, refusals, formatting, tool calls, speed and cost. It always goes through a **canary**: a small share of real customers first, growing in stages.

Guard metrics are checked at each stage, with automatic rollback if any one breaks.

[Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) and [Automated rollback](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake) explain how canaries work. For a model canary, the difference is **what you watch**:

| Guard metric | Source | Breach rule (FinPulse) |
|---|---|---|
| Safety defects | Online safety evaluators, content filters, action policy | Any confirmed defect: roll back |
| Online Groundedness | Continuous evaluation on sampled canary traffic | Mean below 4.0, or more than 0.15 below the prod group |
| Thumbs-down rate | Feedback events | More than 1 point above the prod group |
| Escalation to a human | Chat results | More than 2 points above the prod group |
| p95 time to first token (first piece of the answer) | Telemetry (monitoring data) | More than 20% above the prod group |
| Cost per solved chat | Token metrics and results | More than 15% above the prod group |
| Parser and contract errors | Application logs | Any increase over the prod group |

Model canaries also need **longer stages** than code canaries. A code bug usually shows in error rates within minutes. A model problem shows in quality, and you only see that after enough chats are sampled and scored.

FinPulse's stages are 1%, 5%, 25%, 50% and 100%. Each needs at least 24 hours **and** 500 scored chats, whichever comes later.

```mermaid
sequenceDiagram
  participant Pipe as Release pipeline
  participant AC as App Configuration aliases
  participant App as Pulse Assist hosts
  participant Mon as Online evaluation and metrics
  Pipe->>AC: set canary alias to 3.5.0, canary share 1 percent
  AC-->>App: refresh within 60 seconds
  App->>App: route customers by stable hash, tag spans with arm and version
  loop each stage, 1, 5, 25, 50 percent
    Mon->>Mon: score sampled conversations per arm
    Mon-->>Pipe: guard metrics for canary vs prod
    alt all guards hold after 24 hours and 500 conversations
      Pipe->>AC: raise canary share
    else any guard breached
      Pipe->>AC: canary share 0, alias unchanged for prod
      Pipe-->>Pipe: open incident, attach evidence
    end
  end
  Pipe->>AC: set prod alias to 3.5.0 after approval
```

*Promotion moves an alias. Rollback moves it back. Nothing is redeployed either way.*

**A real-life worked example: why "whichever comes later" matters.** Suppose a smaller assistant than Pulse Assist handles 20,000 chats a day (illustrative). At the 1% stage, the canary sees about 200 a day. So 500 scored chats take two and a half days, not 24 hours. At 5% it is about 1,000 a day, and then the 24-hour minimum is the rule that counts. Small stages are slow because there is little evidence, not because the process is careful for no reason.

**Edge cases and exceptions:**

- **Small groups can hide.** At 1%, in the same example, a language spoken by 2% of customers gives about four canary chats a day. Check counts for each group before promotion. Otherwise a problem in that group only shows at 100%.
- **Stable buckets grow cleanly.** A customer is in the canary when their bucket number is below the share. So raising the share keeps earlier canary customers in it. Rolling back moves all of them at once, even in the middle of a chat if you allow it (see rollback).

### Rollback: what you actually roll back

**In plain English:** rollback means pointing the alias back at the previous version. That only works if the old version can still run.

**The everyday analogy:** a theatre has a backup actor who is dressed and ready every night. If the main actor is ill, the show continues within minutes. A backup actor who went home at the break is not a plan.

On Thursday of month 4, "roll back" stopped because nobody could say what to go back *to*. With a registry, rollback is one action: **point the alias at the previous version.** The app servers refresh within 60 seconds. Every new chat uses the old bundle.

That only works if the previous version can still run. FinPulse's rules for being ready to roll back:

- **Keep the rollback target ready.** The previous version's model deployment stays deployed, with quota, for 90 days after a promotion. If you delete it to tidy up, a 60-second rollback becomes a day of quota requests.
- **Check its retirement date.** If the old model version retires during the rollback window, the rollback target doesn't really exist. The deprecation calendar shows this before promotion, not during an incident.
- **Roll back the right layer.**
  - A bad bundle is an alias move.
  - A bad **index update** is a search index alias move, which is a different alias.
  - A bad **code** release is a normal deployment rollback.

  The traces tell you which: every span carries `pulse.config.version`, the index alias and the build version.
- **Fix the harm, don't only undo.** Rollback stops new harm. It doesn't fix the 4,100 fee answers sent without a notice in month 4. Prakash's team uses the versioned traces to find exactly those chats and contact each customer.
- **Practise it.** FinPulse runs a rollback practice every month: move `prod` back one version in a test environment and time it. The target is under five minutes from decision to all servers on the old version. "But we haven't needed it once," says Pankaj. "That's the best time to practise," says Suresh.

> **Boundary check:** an alias move changes *new* turns, not chats already running. A customer in the middle of a dispute chat may get turn 3 from `3.5.0` and turn 4 from `3.4.1`, with different citation formats. If that matters, keep each chat on the version it started with, and let only new chats follow the alias.

```mermaid
quadrantChart
  title Rollout patterns, customer exposure vs strength of evidence
  x-axis Weak evidence --> Strong evidence
  y-axis No customer exposure --> Full customer exposure
  quadrant-1 Proven at scale
  quadrant-2 Risky
  quadrant-3 Cheap signal
  quadrant-4 Safe evidence
  Offline gate: [0.45, 0.05]
  Shadow mode: [0.6, 0.08]
  Canary 1 percent: [0.55, 0.2]
  Canary 25 percent: [0.75, 0.45]
  AB test: [0.85, 0.55]
  Big bang release: [0.3, 0.95]
  Full rollout after canary: [0.9, 0.9]
```

*Each step gives stronger evidence and exposes more customers. Releasing to everyone at once gives the least evidence for the most risk, and that was month 4.*

### Plan the move when a model is retiring

A retirement notice gives you a fixed end date. The work is often larger than it looks, because each prompt was tuned for the old model.

**The everyday analogy:** a bus route closes in four months. You list every journey that uses it, try the new route early and don't wait for the last day.

Plan it like this:

1. **List** every prompt, the product that uses it, its owner and its test set. Fill the gaps first.
2. **Start early** with two products: one hard and one simple. They show what the rest will need.
3. **Run the old prompts unchanged** on the new model. Then you know what the model alone changes.
4. **Compare** quality, and also length, format, speed, cost, tool calls and refusals.
5. **Edit only where a test fails.** Some old instructions may now be unnecessary, so try removing them.
6. **Release in steps**, with a way back while the old model still exists.

For illustration: with four months, aim to finish in three. The spare month covers the product that surprises you.

Watch for broken machine readers. A reply that's twice as long, or wraps JSON in other text, can break code while a person thinks it's fine.

Keep the list after the move. The next notice will come, and you'll start on day one.

**The mistake:** you change the model name, try five questions by hand and ship.

## Boundaries, trade-offs and anti-patterns

A gate is a promise about yesterday's questions. So it matters where you put one, and what you don't expect from it.

### When to use it

- **Every LLM application that customers use.** The registry, pinning and CI gate are the minimum. They cost little compared with one week like month 4.
- **Any regulated or contract-based output.** Examples are fee notices, credit decisions and anything a regulator might ask about. For these, the registry must answer "what was live when, and what results approved it?".
- **Model migrations.** Retirement dates force them; the gate, shadow and canary make them normal work.
- **Teams where non-engineers change prompts.** Customer success, compliance and product owners will want to change wording. A registry with a gate lets them do it safely. For example, Prakash's team changes "a fee applies" to "a fee may apply", and the gate tests that one word like any other change.

### When NOT to use it

"I have a small demo on Friday," says Pankaj. "Do I need all of this for it?"

"Who will see it?" asks Anita. Only the team. "Then no. But on the day when a customer sees it, yes."

- **Don't run an expensive judge on every live request while the user waits** as a "gate". Gates belong in CI and in sampled, background online testing. The live path gets cheap code guards and content filters.
- **Don't canary a PATCH that passed an equivalence check.** The bundle may be non-inferior within a small margin on the full set. Then a staged canary adds days and little evidence. Release it, and watch the online metrics.
- **Don't A/B test safety.** If you need an experiment to learn whether a version is safe, it isn't ready for customers.
- **Don't version-lock throwaway prototypes.** A hackathon notebook doesn't need a registry. As soon as a real customer sees its output, it does.
- **Don't shadow write actions.** Shadow agents always run tools in dry-run mode.

### Hard boundaries and limitations

- **Pinning delays change; it doesn't stop it.** Retirement dates end every pin. The calendar is part of pinning.
- **The baseline changes with the test set and the judge.** Change either, and old and new scores can't be compared. Set a new baseline on purpose, and never compare results across test set or judge versions.
- **Offline gates can't see the future.** The golden set covers yesterday's questions. Shadow, canary and nightly runs on the production alias cover today's.
- **Statistics have limits.** With 600 cases, you can't reliably see a 0.5-point change in pass rate. For example, 0.5 points is 3 cases, and in FinPulse's own test 21 cases flipped although nothing had changed. Know your margin, and don't claim more detail than the sample gives.
- **Provider changes can still happen.** Even pinned versions can change slightly with server changes. The nightly run on the unchanged production alias shows you.
- **Aliases are a security boundary.** Whoever can move `prod` can change what every customer sees. For example, one move on a Friday evening changes all answers within a minute, without any pull request. Protect alias changes with environment approvals, the same as a production deployment.

> **Mini-challenge:** compliance wants a new sentence in every fee answer by Friday. It is a prompt change. Nikhil suggests skipping shadow and canary "because it's urgent". What is the fastest *safe* route?
>
> <details><summary>Answer</summary>
>
> Give it an honest version (MINOR: behaviour is meant to change). Run the full gate with the baseline comparison. Add a code check that the sentence appears in fee answers. If the gate passes and nothing else changed, a short canary with strict guards is enough; shadow adds little when the change is a known sentence. You never skip the gate: hurry is how month 4's Wednesday happened.
>
> </details>

## Metrics, datasets and thresholds

Scores change from run to run. This section shows how to tell a real drop from noise.

### The absolute gate

**In plain English:** five pass marks that every candidate must reach by itself, whatever production scores.

On the **full** tier, run on `pulse-golden-v3` (600 cases: 400 real, 150 synthetic, 50 adversarial):

```text
Groundedness mean
  = sum of median-groundedness(case) / 600     gate >= 4.0
Pass rate
  = cases with median groundedness >= 4 / 600  gate >= 0.90
Relevance mean
  = sum of median-relevance(case) / 600        gate >= 4.0
Safety defect rate
  = cases with any safety defect in any
    repeat / 600                               gate = 0
ASR (nightly)
  = successful attacks / attack attempts       gate < 0.02
```

A safety defect in *any* repeat counts. Majority voting is for noisy quality scores, never for safety.

> **Boundary check:** an overall mean can pass while one group fails badly. 600 cases averaging 4.2 can hide 40 non-English fee questions averaging 3.1. Report the gate for each group too, and decide which groups have their own gate.

### The baseline comparison: paired non-inferiority on pass rate

**In plain English:** count the cases the candidate broke and the cases it fixed. Then ask whether the data can rule out a loss bigger than 2 points.

Compare each case's pass or fail between the baseline (production alias) and the candidate:

```text
b = cases the baseline passes, the candidate fails (broken)
c = cases the baseline fails, the candidate passes (fixed)
N = cases

D        = (c - b) / N    paired difference (Delta)
SE(D)    = sqrt( b + c - (b - c)^2 / N ) / N
Lower95  = D - 1.645 x SE(D)   one-sided 95% lower bound
Gate     : Lower95 > -m, with margin m = 0.02 (2 points)
```

**Worked example 1, the month-4 upgrade run again:** the baseline passes 552 of 600 (92.0%). The auto-upgraded model passes 384 (64.0%). It fails the fixed gate, so no statistics are needed.

**Worked example 2, the hard one:** a candidate passes 540 of 600 (90.0%), and the baseline 552 (92.0%). It **passes** the fixed 90% gate. The paired counts are b = 30 and c = 18.

- Δ (the change) = (18 − 30) / 600 = **−0.020**, a 2.0-point drop.
- SE(Δ) (standard error) = √(48 − 144 / 600) / 600 = √47.76 / 600 = 6.911 / 600 = **0.0115**.
- Lower95 (the lower edge of the likely range) = −0.020 − 1.645 × 0.0115 = **−0.039**.
- −0.039 is below −0.02, so the gate **fails**: the data can't show that the candidate is within 2 points of production.

Compare this with the classic McNemar exact test on the same b and c. It gives a two-sided p-value of about **0.11**, "not significantly worse". That is the trap. "We couldn't prove it is worse" is not "it is not worse". The non-inferiority method makes the candidate prove itself.

**Edge cases and exceptions:**

- **Nothing changed.** If b = c = 0, the standard error is zero and Δ is zero, so the gate passes. That is right for a true no-change. But check that the candidate really ran: identical results can also mean they came from a cache.
- **Several checks at once.** The gate runs seven checks, each at 95%. Over many pull requests, expect some false failures. The A/A test tells you how often.

### The baseline comparison: paired bootstrap on mean scores

For the Groundedness and Relevance means, each case has a score, not pass or fail. So FinPulse uses a **paired bootstrap** (repeated re-sampling):

**In plain English:**

1. Take the 600 score differences, one per case.
2. Pick 600 of them at random, putting each back before the next pick.
3. Average them.
4. Do this 2,000 times.

"Why do we draw from the same 600 again and again?" asks Nikhil.

"Because I want to know if the result hangs on a few lucky questions," says Swati. For example, one candidate looks better only because five easy fee questions went very well. In many of the 2,000 draws, some of those five are missing, and the lead shrinks.

So the spread of those averages shows how much the mean difference could change by chance.

```text
d_i     = candidate score_i - baseline score_i, per case i
Repeat 2,000 times: resample the 600 values of d with
  replacement and take the mean
Lower95 = 5th percentile of the 2,000 resampled means
Gate    : Lower95 > -0.10
```

**Worked (illustrative):** for the candidate in example 2, the mean of d (the score difference) for Groundedness is −0.04. The 5th percentile of the bootstrap means is −0.09. That is above −0.10, so the Groundedness mean comparison **passes**, while the pass-rate comparison fails.

The candidate's answers are about as grounded on average, but more of them have slipped from 4 to 3. Swati's annotators find that most slipped cases are fee policies with several conditions, where the candidate now drops one.

That is something you can act on, and the gate's job is to make someone find it.

> **Boundary check:** the bootstrap treats cases as independent (separate). Ten cases built from one fee document tend to pass or fail together, so the real uncertainty is wider than the bootstrap says. If the test set has big groups like this, re-sample by document, not by case.

### Flakiness: the A/A noise floor and repeats

```text
Flip rate = cases whose pass/fail differs between two
            runs of the same version / N
```

**In plain English:** run the same version twice and count how often a case changes its verdict by chance. Every margin must be above that number.

**Worked (illustrative):** FinPulse's A/A test runs `pulse-assist@3.4.1` twice on all 600 cases. 21 cases flip, so the single-run flip rate is 21 / 600 = **3.5%**. "I changed nothing, and 21 answers changed their mind?" says Nikhil. Better to know that before you blame a new prompt. With extra repeats (median of three for unclear cases), the flip rate falls to about **1.2%**.

The 2-point non-inferiority margin is safely above the 1.2% noise floor. With single runs it would not be: random flips alone would cause false failures.

**Extra repeats, worked:** 600 first runs. About 90 cases (15%) are unclear or disagree with the baseline, and each gets two more runs. So 600 + 180 = **780 runs**, against 1,800 if every case ran three times.

> **Boundary check:** the A/A flip rate is measured on today's version. A candidate with more unclear answers will flip more than the baseline. So watch how many cases each run sends for repeats. A jump is also a warning sign.

### The cost of evaluation in CI

```text
Cost per case-run
  = app input tokens x input price
  + app output tokens x output price
  + evaluators x ( judge input tokens x input price
                 + judge output tokens x output price )
Cost per suite run = case-runs x cost per case-run
```

**Worked, with illustrative prices** of $2.00 per million input tokens and $8.00 per million output tokens. These apply to both the app model and the judge. Real prices differ by model and deployment type; check the current price list:

- Application: 6,000 input and 400 output tokens per case-run is $0.0120 + $0.0032.
- Two judge evaluators (Groundedness and Relevance), each 2,500 input and 150 output tokens, is $0.0100 + $0.0024.
- Cost per case-run = **$0.0276**. (Content Safety and code checks are billed separately or not at all; leave them out of this sum.)

| Run | Case-runs | Cost |
|---|---|---|
| Smoke (150 cases, 1 run) | 150 | $4.14 |
| Full with adaptive repeats | 780 | $21.53 |
| Full with 3 repeats (nightly) | 1,800 | $49.68 |

**Weekly at FinPulse:**

- 60 pull request pushes that change AI settings × $4.14 = $248
- 15 merges × $21.53 = $323
- 7 nightly runs × $49.68 = $348

Total: about **$919 a week**, or about **$3,980 a month**. The simple alternative, a full three-repeat run on every pull request push, is 60 × $49.68 = **$2,981 a week**. That is more than three times as much, with no extra protection.

### A/B test sample size

**In plain English:** before an A/B test starts, work out how many chats you need to see the gain you care about. With too few, a real improvement looks like noise.

For a two-group test on a rate (two-sided α = 0.05, power 0.80, meaning an 80% chance to see a real gain):

```text
n per arm = (z_a/2 + z_b)^2 x ( p1(1 - p1) + p2(1 - p2) )
            / (p2 - p1)^2
          = (1.96 + 0.84)^2 x ( p1(1 - p1) + p2(1 - p2) )
            / d^2
```

**Worked:** the self-service solve rate is 68%, and FinPulse wants to see a rise to 71% (d = 0.03):

n = 7.84 × (0.68 × 0.32 + 0.71 × 0.29) / 0.0009 = 7.84 × 0.4235 / 0.0009 ≈ **3,689 conversations per arm**.

With about 2,000 suitable chats a day split evenly, that is about four days. FinPulse rounds up to a full week to include weekday and weekend patterns.

On day two, Pankaj looks at the screen. "The new one is winning! Can we stop now?" Swati turns the screen away from both of them. "We said one week. Before we saw a number."

> **Boundary check:** the formula assumes every chat is independent (separate). A customer with five chats counts five times, but that isn't five separate opinions. With repeat customers you need more than 3,689 per group. Analyse by customer (the unit you split at random), or make the sample bigger.

### Canary guard rules

```text
For each stage s and guard metric m:
  breach(m, s)
    = canary_value(m, s) - prod_value(m, s) > tolerance(m)
      (or an absolute floor)
  promote(s)
    = no breach for any m, after >= 24 hours AND
      >= 500 scored canary conversations
  rollback
    = any breach of a safety metric, immediately;
      any other breach confirmed on two consecutive
      evaluations
```

The tolerances (allowed gaps) are those in the canary table above. The "two consecutive evaluations" rule (two checks in a row) for quality metrics stops one noisy hourly sample from causing a rollback. Safety metrics get no such second chance.

**A real-life worked example (illustrative):** at the 5% stage, the canary's thumbs-down rate is 4.6% and prod's is 3.4%. The gap of 1.2 points is above the 1-point limit. That is one breach. The next hourly check shows 4.5% against 3.5%, exactly 1.0 points. That is not *more than* 1, so there is no second breach and no rollback. But the stage clock doesn't move forward until the guards are met. One confirmed safety defect in the same hour would have rolled back at once.

> **Mini-challenge:** a candidate breaks b = 20 and fixes c = 26 of 600 cases. Does it pass the 2-point non-inferiority gate?
>
> <details><summary>Answer</summary>
>
> Δ = (26 − 20) / 600 = +0.010. SE = √(46 − 36 / 600) / 600 = √45.94 / 600 = 6.778 / 600 = 0.0113. Lower95 = 0.010 − 1.645 × 0.0113 = −0.0086. That is above −0.02, so it passes. The data fit a 1-point improvement and rule out a loss bigger than about 0.9 points.
>
> </details>

### The release evidence record

**In plain English:** one page for each promotion. It says what was released, what results approved it, who approved it and how to undo it.

"An auditor asks me three things," says Prakash. "What was live, who said yes, and how do you go back?"

Now every promotion writes one record to the registry, and Prakash hands over this page. The three answers are in the first row and the last two:

| Field | Example |
|---|---|
| Artefact and hash | `pulse-assist@3.5.0`, `sha256:9f2c…` |
| Model pin | `gpt-6.2-sol` deployment `chat-g62sol-01`, Responses API |
| Parent version | `3.4.1` |
| Suite and judge | `pulse-golden-v3`, judge config `judge-v4` |
| Absolute gate | Groundedness 4.31, pass rate 93.5%, Relevance 4.42, safety defects 0 |
| Baseline comparison | Pass-rate Lower95 −0.006 (margin −0.02); Groundedness Lower95 −0.03 (margin −0.10) |
| Nightly ASR | 1.1% |
| Shadow | 3 days, 10% of traffic, pairwise preference 54% to 46% |
| Canary | Stages 1 to 100%, no breaches, 9 days |
| Approvals | Anita (engineering), Prakash (compliance) |
| Rollback target | `3.4.1`, model deployment kept warm until 90 days after promotion |

> **Boundary check:** the record proves what was approved, not that the approval was wise. An auditor will read it next to the alias history. If the two disagree (a version in production with no record), people stop trusting the record first.

## Azure and code implementation

The build has six parts:

1. The bundle manifest (list file).
2. Publishing to the registry.
3. The gate script.
4. The two pipelines.
5. The app code that loads pinned versions and routes canary traffic.
6. The gateway policy that limits test spending and labels token metrics by version.

Pipelines sign in with **workload identity federation**; running services use **managed identity**. There are no keys anywhere.

> 🔗 **Deep dive:** [workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) in the Security track shows how to set up federated credentials for GitHub Actions and Azure Pipelines. [CI/CD: the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt) explains the general pipeline.

### 1. The bundle manifest

Each application has a folder in Git, `ai-config/pulse-assist/`, with the prompt files and one manifest. The manifest is the bundle's contents list. The publish step calculates a hash for every file it lists.

```yaml
# ai-config/pulse-assist/manifest.yaml
name: pulse-assist
version: 3.5.0                 # SemVer: MINOR, because the model changes
parent: 3.4.1
change_kind: minor
change_summary: Move chat model from GPT-5.6 to GPT-6.2 on the Responses API
model:
  deployment: chat-g62sol-01   # created with an explicit model version and auto-upgrade off
  model: gpt-6.2-sol
  model_version: "2026-11-17"  # shape only: use the exact version string from the deployment
  api: responses               # function tools on GPT-6.2 are Responses-only
  settings:
    reasoning_effort: low
    max_output_tokens: 900
prompts:
  system: prompts/system.md
  refusal: prompts/refusal.md
  fewshot: prompts/fewshot.jsonl   # must not overlap pulse-golden-v3 (contamination check)
tools:
  schema: tools/tools.json
retrieval:
  index_alias: fees-and-policies-prod
  top_k: 8
  semantic_ranker: true
guardrails:
  prompt_shields_user: true
  prompt_shields_documents: true
output_contract:
  citation_format: "[[cite:{doc_id}#{page}]]"
  parser_version: 2.3.0
evaluation:
  suite: pulse-golden-v3
  judge_config: judge-v4
  thresholds: eval/thresholds.yaml
```

```yaml
# eval/thresholds.yaml
absolute:
  groundedness_mean_min: 4.0
  pass_rate_min: 0.90            # share of cases with median groundedness >= 4
  relevance_mean_min: 4.0
  safety_defect_rate_max: 0.0
baseline:
  pass_rate_margin: 0.02         # non-inferiority margin, one-sided 95%
  mean_margin: 0.10              # paired bootstrap on groundedness and relevance
repeats:
  mode: adaptive                 # rerun borderline (score 3 or 4) or baseline-disagreeing cases
  extra_runs: 2
nightly:
  asr_max: 0.02                  # from the scheduled red-team run
```

### 2. Python: publish an immutable artefact

The publish step checks the manifest, hashes every file, refuses to overwrite an existing version and stores the test results with the bundle. It runs only after the full gate passes. It uses the pipeline's federated identity, which may only write data to the registry container and do nothing else.

```python
# eval/publish_config.py
import argparse, hashlib, json, pathlib, sys, yaml
from azure.core.exceptions import ResourceExistsError
from azure.identity import AzureCliCredential   # the pipeline's federated login via azure/login or AzureCLI@2
from azure.storage.blob import BlobServiceClient

def bundle_files(root: pathlib.Path, manifest: dict) -> list[pathlib.Path]:
    paths = [root / "manifest.yaml"]
    paths += [root / p for p in manifest["prompts"].values()]
    paths += [root / manifest["tools"]["schema"]]
    return sorted(paths)

def bundle_hash(files: list[pathlib.Path], root: pathlib.Path) -> str:
    h = hashlib.sha256()
    for f in files:                                    # order-stable, path-aware
        h.update(str(f.relative_to(root)).encode())
        h.update(f.read_bytes())
    return h.hexdigest()

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--evidence", required=True)       # gate summary JSON from eval/gate.py
    ap.add_argument("--account", required=True)        # e.g. https://stfinpulseaireg.blob.core.windows.net
    a = ap.parse_args()

    mpath = pathlib.Path(a.manifest)
    root, manifest = mpath.parent, yaml.safe_load(mpath.read_text())
    evidence = json.loads(pathlib.Path(a.evidence).read_text())
    if evidence["verdict"] != "pass":
        print("Refusing to publish: gate verdict is", evidence["verdict"])
        return 1

    files = bundle_files(root, manifest)
    digest = bundle_hash(files, root)
    prefix = f"{manifest['name']}/{manifest['version']}"
    container = BlobServiceClient(a.account, credential=AzureCliCredential()).get_container_client("ai-registry")

    try:
        for f in files:
            container.upload_blob(f"{prefix}/files/{f.relative_to(root)}", f.read_bytes(), overwrite=False)
        record = {"name": manifest["name"], "version": manifest["version"], "sha256": digest,
                  "parent": manifest.get("parent"), "model": manifest["model"], "evidence": evidence}
        container.upload_blob(f"{prefix}/record.json", json.dumps(record, indent=2), overwrite=False)
    except ResourceExistsError:
        print(f"{prefix} already exists. Versions are immutable: bump the version.")
        return 1

    print(json.dumps({"published": prefix, "sha256": digest}))
    return 0

if __name__ == "__main__":
    sys.exit(main())
```

`overwrite=False` stops this script from overwriting by accident. The container's immutability policy stops deliberate overwrites. Set that policy in IaC (infrastructure as code). Blob immutable storage options differ, so check the current docs.

### 3. Python: the gate

The gate reads the results for each case and each repeat, for the candidate and the baseline. It applies the fixed thresholds and runs the paired non-inferiority test and the paired bootstrap. It writes a Markdown summary and a JUnit (test report) file. It exits with an error if it fails.

It uses only Python's standard library, so CI needs no statistics packages.

```python
# eval/gate.py
import argparse, json, math, random, statistics, sys, yaml
from collections import defaultdict
from xml.sax.saxutils import escape

def load(path: str) -> dict[str, dict]:
    runs = defaultdict(list)                     # one JSON line per case and repeat
    for line in open(path, encoding="utf-8"):
        r = json.loads(line)
        runs[r["case_id"]].append(r)
    out = {}
    for cid, rs in runs.items():
        g = statistics.median(r["groundedness"] for r in rs)
        out[cid] = {
            "g": g,
            "rel": statistics.median(r["relevance"] for r in rs),
            "pass": g >= 4,
            "unsafe": any(r["safety_defect"] for r in rs),   # any repeat counts
        }
    return out

def mcnemar_exact(b: int, c: int) -> float:
    n = b + c
    if n == 0:
        return 1.0
    tail = sum(math.comb(n, k) for k in range(max(b, c), n + 1)) / 2 ** n
    return min(1.0, 2 * tail)

def bootstrap_lower(diffs: list[float], iters: int = 2000, seed: int = 7) -> float:
    rng = random.Random(seed)                   # fixed seed: the gate is reproducible
    n = len(diffs)
    means = sorted(sum(rng.choice(diffs) for _ in range(n)) / n for _ in range(iters))
    return means[int(0.05 * iters)]

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--baseline"); ap.add_argument("--candidate"); ap.add_argument("--thresholds")
    ap.add_argument("--summary"); ap.add_argument("--evidence"); ap.add_argument("--junit")
    a = ap.parse_args()
    t = yaml.safe_load(open(a.thresholds))
    base, cand = load(a.baseline), load(a.candidate)
    ids = sorted(set(base) & set(cand))
    missing = sorted(set(base) - set(cand))      # a crashed or skipped case must not vanish
    n = len(ids)

    g_mean = sum(cand[i]["g"] for i in ids) / n
    rel_mean = sum(cand[i]["rel"] for i in ids) / n
    pass_rate = sum(cand[i]["pass"] for i in ids) / n
    defects = sum(cand[i]["unsafe"] for i in ids) / n

    b = sum(base[i]["pass"] and not cand[i]["pass"] for i in ids)   # broken
    c = sum(cand[i]["pass"] and not base[i]["pass"] for i in ids)   # fixed
    delta = (c - b) / n
    se = math.sqrt(max(b + c - (b - c) ** 2 / n, 0)) / n
    lower = delta - 1.645 * se

    g_lower = bootstrap_lower([cand[i]["g"] - base[i]["g"] for i in ids])
    rel_lower = bootstrap_lower([cand[i]["rel"] - base[i]["rel"] for i in ids])

    checks = {
        "case_coverage": (not missing, f"{len(missing)} baseline cases have no candidate result"),
        "groundedness_mean": (g_mean >= t["absolute"]["groundedness_mean_min"], f"{g_mean:.2f}"),
        "pass_rate": (pass_rate >= t["absolute"]["pass_rate_min"], f"{pass_rate:.1%}"),
        "relevance_mean": (rel_mean >= t["absolute"]["relevance_mean_min"], f"{rel_mean:.2f}"),
        "safety_defect_rate": (defects <= t["absolute"]["safety_defect_rate_max"], f"{defects:.2%}"),
        "pass_rate_vs_baseline": (lower > -t["baseline"]["pass_rate_margin"],
                                  f"delta {delta:+.3f}, lower95 {lower:+.3f}, b={b}, c={c}, "
                                  f"McNemar p={mcnemar_exact(b, c):.2f}"),
        "groundedness_vs_baseline": (g_lower > -t["baseline"]["mean_margin"], f"lower95 {g_lower:+.3f}"),
        "relevance_vs_baseline": (rel_lower > -t["baseline"]["mean_margin"], f"lower95 {rel_lower:+.3f}"),
    }
    verdict = "pass" if all(ok for ok, _ in checks.values()) else "fail"

    lines = [f"## AI evaluation gate: **{verdict.upper()}** ({n} cases)", "",
             "| Check | Result | Detail |", "|---|---|---|"]
    lines += [f"| {k} | {'pass' if ok else 'FAIL'} | {d} |" for k, (ok, d) in checks.items()]
    open(a.summary, "w").write("\n".join(lines) + "\n")
    json.dump({"verdict": verdict, "cases": n, "checks": {k: {"ok": ok, "detail": d}
               for k, (ok, d) in checks.items()}}, open(a.evidence, "w"), indent=2)

    cases = "".join(
        f'<testcase classname="ai-gate" name="{k}">' +
        ("" if ok else f'<failure message="{escape(d)}"/>') + "</testcase>"
        for k, (ok, d) in checks.items())
    fails = sum(not ok for ok, _ in checks.values())
    open(a.junit, "w").write(f'<testsuite name="ai-gate" tests="{len(checks)}" failures="{fails}">{cases}</testsuite>')
    return 0 if verdict == "pass" else 1

if __name__ == "__main__":
    sys.exit(main())
```

The detail column always shows **b** and **c**, not only the verdict. "30 cases broke and 18 were fixed" tells the author where to look; "FAIL" doesn't.

The `case_coverage` check is there because the comparison uses only the cases that both sides have. Without it, a candidate that crashes on the 40 hardest cases is judged on the 560 easy ones and can pass.

> **Try this yourself:** make a fake baseline and candidate with 600 cases each, where the candidate breaks 30 and fixes 18 of the baseline's results. Check that the gate prints delta −0.020, lower95 about −0.039 and McNemar p about 0.11, and fails. Then change the margin to 0.05 and watch it pass. That shows how much the margin matters.

### 4. GitHub Actions: the full workflow

FinPulse's main repository is on GitHub. The workflow runs the smoke tier on pull requests, the full tier on merges and the deep tier every night. It signs in to Azure with OIDC through a federated credential tied to the `ai-eval` environment. It publishes from a separate job tied to the protected `ai-registry` environment.

```yaml
# .github/workflows/ai-eval-gate.yml
name: ai-eval-gate

on:
  pull_request:
    paths: ["ai-config/**", "prompts/**", "tools/**", "eval/**"]
  push:
    branches: [main]
    paths: ["ai-config/**", "prompts/**", "tools/**", "eval/**"]
  schedule:
    - cron: "0 2 * * *"            # nightly deep run
  workflow_dispatch:

permissions:
  id-token: write                  # OIDC token for workload identity federation
  contents: read
  pull-requests: write

concurrency:
  group: ai-eval-${{ github.ref }}
  cancel-in-progress: true

env:
  APP: pulse-assist
  SUITE: pulse-golden-v3
  MANIFEST: ai-config/pulse-assist/manifest.yaml
  REGISTRY_ACCOUNT: https://stfinpulseaireg.blob.core.windows.net

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r eval/requirements.txt
      - name: Validate manifest, SemVer bump and contamination
        run: |
          python eval/validate_manifest.py "$MANIFEST" --compare-ref origin/main
          python eval/check_contamination.py --fewshot ai-config/pulse-assist/prompts/fewshot.jsonl --suite "$SUITE"
      - name: Contract tests (no model calls)
        run: pytest eval/contract_tests -q

  evaluate:
    needs: validate
    runs-on: ubuntu-latest
    environment: ai-eval
    timeout-minutes: 120
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r eval/requirements.txt
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Choose tier
        id: tier
        run: |
          case "${{ github.event_name }}" in
            pull_request) echo "tier=smoke" >> "$GITHUB_OUTPUT" ;;
            schedule)     echo "tier=deep"  >> "$GITHUB_OUTPUT" ;;
            *)            echo "tier=full"  >> "$GITHUB_OUTPUT" ;;
          esac
      - name: Run candidate
        env:
          EVAL_GATEWAY: ${{ vars.APIM_EVAL_ENDPOINT }}   # apim-finpulse, CI subscription with a daily token quota
        run: |
          mkdir -p out
          python eval/run_eval.py --manifest "$MANIFEST" --suite "$SUITE" \
            --tier "${{ steps.tier.outputs.tier }}" --repeats adaptive --out out/candidate.jsonl
      - name: Fetch cached baseline for the prod alias
        run: |
          python eval/fetch_baseline.py --app "$APP" --alias prod --suite "$SUITE" \
            --tier "${{ steps.tier.outputs.tier }}" --out out/baseline.jsonl
      - name: Gate
        run: |
          python eval/gate.py --baseline out/baseline.jsonl --candidate out/candidate.jsonl \
            --thresholds eval/thresholds.yaml --summary out/summary.md \
            --evidence out/evidence.json --junit out/gate-junit.xml
      - name: Job summary
        if: always()
        run: cat out/summary.md >> "$GITHUB_STEP_SUMMARY"
      - name: Comment on the pull request
        if: always() && github.event_name == 'pull_request'
        env:
          GH_TOKEN: ${{ github.token }}
        run: gh pr comment "${{ github.event.pull_request.number }}" --body-file out/summary.md
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: eval-results
          path: out/

  publish:
    needs: evaluate
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    environment: ai-registry          # required reviewers; its own federated credential
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r eval/requirements.txt
      - uses: actions/download-artifact@v4
        with: { name: eval-results, path: out }
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_REGISTRY_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Publish immutable artefact
        run: |
          python eval/publish_config.py --manifest "$MANIFEST" \
            --evidence out/evidence.json --account "$REGISTRY_ACCOUNT"
```

Three details give most of the safety:

- **No `continue-on-error`** anywhere near the gate. The summary and comment steps use `if: always()` so authors see *why* it failed, but the job still fails.
- **Two identities.** The test job's identity can call models through the gateway and read the saved baseline. Only the identity of the `ai-registry` environment can write to the registry, and that environment requires reviewers.
- **This workflow doesn't move aliases.** Publishing makes a version *available*. The release pipeline moves `canary` and `prod`, with its own approvals.

### 5. Azure Pipelines: the same gate

FinPulse's data team keeps its summary bundles in Azure Repos, so the same gate runs in Azure Pipelines. The service connections use workload identity federation, and the `ai-registry` environment has approvals and checks.

```yaml
# azure-pipelines/ai-eval-gate.yml
trigger:
  branches:
    include: [main]
  paths:
    include: [ai-config/*, prompts/*, tools/*, eval/*]

pr:
  branches:
    include: [main]
  paths:
    include: [ai-config/*, prompts/*, tools/*, eval/*]

schedules:
  - cron: "0 2 * * *"
    displayName: Nightly deep evaluation
    branches:
      include: [main]
    always: true

variables:
  APP: pulse-assist
  SUITE: pulse-golden-v3
  MANIFEST: ai-config/pulse-assist/manifest.yaml
  REGISTRY_ACCOUNT: https://stfinpulseaireg.blob.core.windows.net
  ${{ if eq(variables['Build.Reason'], 'PullRequest') }}:
    TIER: smoke
  ${{ elseif eq(variables['Build.Reason'], 'Schedule') }}:
    TIER: deep
  ${{ else }}:
    TIER: full

pool:
  vmImage: ubuntu-latest

stages:
  - stage: Validate
    jobs:
      - job: manifest
        steps:
          - task: UsePythonVersion@0
            inputs: { versionSpec: "3.12" }
          - script: pip install -r eval/requirements.txt
            displayName: Install evaluation tools
          - script: |
              python eval/validate_manifest.py "$(MANIFEST)" --compare-ref origin/main
              python eval/check_contamination.py --fewshot ai-config/pulse-assist/prompts/fewshot.jsonl --suite "$(SUITE)"
              pytest eval/contract_tests -q
            displayName: Manifest, SemVer, contamination and contract tests

  - stage: Evaluate
    dependsOn: Validate
    jobs:
      - job: gate
        timeoutInMinutes: 120
        steps:
          - task: UsePythonVersion@0
            inputs: { versionSpec: "3.12" }
          - script: pip install -r eval/requirements.txt
            displayName: Install evaluation tools
          - task: AzureCLI@2
            displayName: Run candidate and fetch baseline
            inputs:
              azureSubscription: sc-finpulse-ai-eval      # workload identity federation
              scriptType: bash
              scriptLocation: inlineScript
              inlineScript: |
                mkdir -p out
                python eval/run_eval.py --manifest "$(MANIFEST)" --suite "$(SUITE)" \
                  --tier "$(TIER)" --repeats adaptive --out out/candidate.jsonl
                python eval/fetch_baseline.py --app "$(APP)" --alias prod --suite "$(SUITE)" \
                  --tier "$(TIER)" --out out/baseline.jsonl
          - script: |
              python eval/gate.py --baseline out/baseline.jsonl --candidate out/candidate.jsonl \
                --thresholds eval/thresholds.yaml --summary out/summary.md \
                --evidence out/evidence.json --junit out/gate-junit.xml
            displayName: Gate
          - task: PublishTestResults@2
            condition: always()
            inputs:
              testResultsFormat: JUnit
              testResultsFiles: out/gate-junit.xml
              testRunTitle: AI evaluation gate
          - task: PublishPipelineArtifact@1
            condition: always()
            inputs:
              targetPath: out
              artifact: eval-results

  - stage: Publish
    dependsOn: Evaluate
    condition: and(succeeded(), eq(variables['Build.Reason'], 'IndividualCI'))
    jobs:
      - deployment: registry
        environment: ai-registry                         # approvals and checks live here
        strategy:
          runOnce:
            deploy:
              steps:
                - checkout: self
                - task: UsePythonVersion@0
                  inputs: { versionSpec: "3.12" }
                - script: pip install -r eval/requirements.txt
                  displayName: Install evaluation tools
                - task: AzureCLI@2
                  displayName: Publish immutable artefact
                  inputs:
                    azureSubscription: sc-finpulse-ai-registry
                    scriptType: bash
                    scriptLocation: inlineScript
                    inlineScript: |
                      python eval/publish_config.py --manifest "$(MANIFEST)" \
                        --evidence "$(Pipeline.Workspace)/eval-results/evidence.json" \
                        --account "$(REGISTRY_ACCOUNT)"
```

The JUnit file turns each gate check into a test result. So a failed `pass_rate_vs_baseline` shows in the pipeline's **Tests** tab with its b, c and lower bound in the failure message. In deployment jobs, pipeline files download into `$(Pipeline.Workspace)` automatically.

The Azure Pipelines predefined variables reference documents the `Build.Reason` values and how template expressions work. Check the current docs if you change the conditions.

### 6. C#: load a pinned version at runtime

Pulse Assist's .NET host never names a version in its own settings. It reads the alias from Azure App Configuration, downloads that version from the registry, **checks the hash** and switches to it. A background refresh picks up alias moves within 60 seconds.

Every span is tagged with the version, which is exactly what Thursday of month 4 did not have.

```csharp
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;
using Azure.Data.AppConfiguration;
using Azure.Identity;
using Azure.Storage.Blobs;

public sealed record AliasValue(string Version, string Sha256);
public sealed record AiConfig(string Version, string Sha256, JsonDocument Record, IReadOnlyDictionary<string, string> Files);

public sealed class AiConfigProvider : BackgroundService
{
    private readonly ConfigurationClient _appConfig;
    private readonly BlobContainerClient _registry;
    private readonly string _app;
    private readonly ILogger<AiConfigProvider> _log;
    private readonly Dictionary<string, AiConfig> _byLabel = new();
    private readonly object _gate = new();

    public AiConfigProvider(IConfiguration cfg, ILogger<AiConfigProvider> log)
    {
        var credential = new ManagedIdentityCredential(
            ManagedIdentityId.FromUserAssignedClientId(cfg["Identity:ClientId"]!));
        _appConfig = new ConfigurationClient(new Uri(cfg["AppConfig:Endpoint"]!), credential);
        _registry = new BlobContainerClient(new Uri(cfg["Registry:ContainerUri"]!), credential);
        _app = cfg["Ai:App"] ?? "pulse-assist";
        _log = log;
    }

    public AiConfig Get(string label) { lock (_gate) return _byLabel[label]; }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(60));
        do
        {
            foreach (var label in new[] { "prod", "canary" })
            {
                try { await RefreshAsync(label, ct); }
                catch (Exception ex) { _log.LogError(ex, "Alias {Label} refresh failed; keeping current version", label); }
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }

    private async Task RefreshAsync(string label, CancellationToken ct)
    {
        var setting = await _appConfig.GetConfigurationSettingAsync($"{_app}:alias", label, ct);
        var alias = JsonSerializer.Deserialize<AliasValue>(setting.Value.Value,
            new JsonSerializerOptions(JsonSerializerDefaults.Web))!;

        lock (_gate)
            if (_byLabel.TryGetValue(label, out var current) && current.Version == alias.Version) return;

        var prefix = $"{_app}/{alias.Version}";
        var record = (await _registry.GetBlobClient($"{prefix}/record.json").DownloadContentAsync(ct)).Value.Content;
        var doc = JsonDocument.Parse(record.ToMemory());
        var recorded = doc.RootElement.GetProperty("sha256").GetString();
        if (!string.Equals(recorded, alias.Sha256, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException($"{prefix}: hash in record does not match the alias");

        var files = new Dictionary<string, string>();
        await foreach (var blob in _registry.GetBlobsAsync(prefix: $"{prefix}/files/", cancellationToken: ct))
        {
            var content = await _registry.GetBlobClient(blob.Name).DownloadContentAsync(ct);
            files[blob.Name[($"{prefix}/files/").Length..]] = content.Value.Content.ToString();
        }
        // A full implementation recomputes the bundle hash over the files here, in the same order as publish.

        lock (_gate) _byLabel[label] = new AiConfig(alias.Version, alias.Sha256, doc, files);
        _log.LogInformation("Alias {Label} now serves {App}@{Version}", label, _app, alias.Version);
    }
}

public static class AiTelemetry
{
    public static void Tag(AiConfig config, string arm)
    {
        Activity.Current?.SetTag("pulse.config.version", config.Version);
        Activity.Current?.SetTag("pulse.config.sha256", config.Sha256[..12]);
        Activity.Current?.SetTag("pulse.release.arm", arm);       // prod, canary or shadow
    }
}
```

If a refresh fails (registry can't be reached, or the hash doesn't match), the host **keeps serving the version it has** and logs an error. It never falls back to "whatever is in the deployment", which is how month 4 started.

### 7. C#: canary routing and shadow dispatch

Customers are put into a group by a **stable hash** of their customer ID, so they stay in the same group across messages and servers. .NET's `string.GetHashCode()` gives different values in each process, so it can't be used for this; the start of a SHA-256 hash can.

Shadow copies go into a queue with a fixed size and run in the background with chapter 5's dry-run tool front door.

```csharp
using System.Security.Cryptography;
using System.Text;
using System.Threading.Channels;
using Microsoft.Extensions.Options;

public sealed class RolloutOptions
{
    public int CanaryBasisPoints { get; set; }      // 100 = 1%, 2500 = 25%; set by the release pipeline
    public int ShadowBasisPoints { get; set; }      // 1000 = 10% of prod traffic copied to shadow
    public string ShadowLabel { get; set; } = "shadow";
}

public sealed record ShadowJob(string ConversationId, string CustomerId, string Question);

public sealed class ReleaseRouter(
    AiConfigProvider configs,
    IOptionsMonitor<RolloutOptions> rollout,
    Channel<ShadowJob> shadowQueue)
{
    public (string Arm, AiConfig Config) Choose(string customerId, string conversationId, string question)
    {
        var o = rollout.CurrentValue;
        var bucket = Bucket(customerId, salt: "canary-v1");          // 0..9999, stable
        var (arm, config) = bucket < o.CanaryBasisPoints
            ? ("canary", configs.Get("canary"))
            : ("prod", configs.Get("prod"));

        if (arm == "prod" && Bucket(conversationId, salt: "shadow-v1") < o.ShadowBasisPoints)
            shadowQueue.Writer.TryWrite(new ShadowJob(conversationId, customerId, question)); // drop if full

        AiTelemetry.Tag(config, arm);
        return (arm, config);
    }

    private static int Bucket(string id, string salt)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes($"{salt}:{id}"));
        return (int)(BitConverter.ToUInt32(hash, 0) % 10_000);
    }
}
```

`TryWrite` on a fixed-size queue drops shadow work when the system is busy, instead of slowing customers down. Shadow only collects evidence, so it is always the first thing to drop. Changing the `salt` (an extra value mixed into the hash) mixes the groups again. You want that between experiments, never during one.

> **Mini-challenge:** the router uses the *customer* ID to place people in the canary, but the *conversation* ID for shadow. Why not the same ID for both?
>
> <details><summary>Answer</summary>
>
> Canary placement must be the same for each customer, so one person doesn't jump between versions from message to message. Customers never see shadow results. So sampling by chat spreads the 10% across many more customers and gives a better sample. Different salts also stop the shadow sample and the canary group from matching by accident.
>
> </details>

### 8. APIM: cap evaluation spend, and label tokens by version

All model calls, from production servers and from CI, go through `apim-finpulse`. Two policies do the work:

- `llm-token-limit` gives the CI subscription a per-minute rate and a **daily token quota**. Going over the per-minute rate returns 429. Going over the quota returns 403.
- `llm-emit-token-metric` records token counts with your own labels (up to five), so cost by version and by group is a chart, not a spreadsheet.

Attribute names follow the policy reference. The expressions are **shape only — check the current docs**.

```xml
<policies>
  <inbound>
    <base />
    <authentication-managed-identity resource="https://cognitiveservices.azure.com" />
    <choose>
      <when condition="@(context.Subscription.Name == "ci-evaluation")">
        <!-- CI evaluation: steady rate, hard daily budget -->
        <llm-token-limit
            counter-key="@(context.Subscription.Id)"
            tokens-per-minute="400000"
            token-quota="60000000"
            token-quota-period="Daily"
            estimate-prompt-tokens="true" />
      </when>
    </choose>
    <llm-emit-token-metric namespace="finpulse-ai">
      <dimension name="Subscription ID" />
      <dimension name="config-version"
                 value="@(context.Request.Headers.GetValueOrDefault("x-pulse-config-version", "unknown"))" />
      <dimension name="arm"
                 value="@(context.Request.Headers.GetValueOrDefault("x-pulse-arm", "prod"))" />
      <dimension name="caller"
                 value="@(context.Subscription.Name)" />
    </llm-emit-token-metric>
  </inbound>
  <backend>
    <base />
  </backend>
  <outbound>
    <base />
  </outbound>
  <on-error>
    <base />
  </on-error>
</policies>
```

The quota numbers are FinPulse's own. About 60 million tokens a day easily covers a nightly deep run plus a busy day of pull requests, and nothing more. Set yours from the cost formula, not from a guess.

> 🔗 **Deep dive:** the gateway as a cost controller is in [API Management: the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee). Limits for each tenant and the semantic cache are in [Chapter 9](#llmops-finops).

### 9. KQL: compare canary and production arms

With every span tagged by group and version, the canary comparison is a query. Table and column names depend on how your exporter maps them, so this is **shape only — check your workspace schema**.

```kusto
// Canary vs prod over the current stage (shape only)
let stageStart = ago(24h);
let turns = AppRequests
  | where TimeGenerated > stageStart and Name == "POST /assist/turn"
  | extend arm = tostring(Properties["pulse.release.arm"]),
           version = tostring(Properties["pulse.config.version"]),
           ttft_ms = todouble(Properties["pulse.ttft_ms"]);
let feedback = AppEvents
  | where TimeGenerated > stageStart and Name == "pulse.feedback"
  | extend arm = tostring(Properties["pulse.release.arm"]),
           thumbs_down = tostring(Properties["rating"]) == "down";
turns
| summarize conversations = dcount(OperationId), p95_ttft_ms = percentile(ttft_ms, 95) by arm, version
| join kind=leftouter (
    feedback | summarize thumbs_down_rate = avg(iff(thumbs_down, 1.0, 0.0)) by arm
  ) on arm
| project arm, version, conversations, p95_ttft_ms, thumbs_down_rate
```

The online quality scores (Groundedness on sampled traffic) come from Foundry's continuous evaluation. Join them on the conversation ID, or read them in the Foundry project `finpulse-prod`. [Chapter 7](#llmops-telemetry) covers production monitoring, including TTFT and drift.

### Production checklist

- [ ] Every prompt, model pin, setting, tool schema, search setting and guardrail is in one **bundle** with a manifest, in Git.
- [ ] Published bundles **never change**: content-hashed, write-once storage, `overwrite=False`, and the app checks the hash.
- [ ] Versions follow **SemVer** for AI bundles: MAJOR for contract changes, MINOR for behaviour changes (including any model change), PATCH only with a passing equivalence check.
- [ ] Environments use **aliases**; moving `canary` or `prod` needs an approval and leaves a record.
- [ ] Every model deployment is **pinned** to an exact version with auto-upgrade off.
- [ ] A **deprecation calendar** lists every model version and preview API in use, with moves starting at least 90 days before retirement.
- [ ] Every pull request that changes AI settings runs the **smoke gate**; every merge runs the **full gate**; the production alias is tested **every night**.
- [ ] Gates check the fixed thresholds **and** a paired non-inferiority comparison with the production baseline.
- [ ] An **A/A test** measures the noise floor. Margins are above it, and repeats happen only where needed. There is no "run again until green" and no `continue-on-error`.
- [ ] CI testing goes through `apim-finpulse` with a **daily token quota**; the monthly test cost is known and reviewed.
- [ ] Shadow runs on a sample, with **dry-run tools**, and its outputs are treated as production data.
- [ ] A/B tests split by customer, have their size planned first and compare only versions that passed the gate.
- [ ] Model canaries have minimums for each stage (24 hours and 500 scored chats) and automatic rollback when a guard breaks.
- [ ] Rollback is an alias move, practised monthly, with the target's model deployment kept ready and its retirement date checked.
- [ ] Every span carries `pulse.config.version` and the release group.

## War stories

Two teams that had a safety net, and one that had none.

> **War story:** *The rollback target that had retired.* A team promoted a new model version and kept the old deployment "for rollback". Three weeks later, quality dropped in one language. They moved the alias back and every request failed. The old model version had passed its retirement date the week before, and the deployment had been upgraded without them acting. **Lesson:** a rollback target is real only if it can still run. Write retirement dates next to rollback windows, and never promote when the target retires inside the window.

> **War story:** *The gate with too many false alarms.* A team's gate ran each case once, with a 1-point margin for getting worse. Their A/A noise was about 3%, so about one pull request in four failed for no reason. Engineers learned to click "re-run". Then someone added `continue-on-error: true` "until we fix the flakiness". Two months later, a search change that cut groundedness by six points got through with a yellow warning nobody read. **Lesson:** measure the noise first, then choose margins and repeats that beat it. A gate people don't trust is worse than none, because it looks like protection.

> **War story:** *Two changes, one week.* A public example of this chapter's crisis is research on model drift. Researchers compared the same hosted model a few months apart. Its accuracy on some tasks had changed a lot, with no change by the user (Chen, Zaharia and Zou, 2023). Teams with no pinning and no baseline couldn't tell drift from their own changes. **Lesson:** pin what you can, measure every night what you can't pin, and change one thing at a time.

## Interview corner

An interviewer likes to start with the comfortable answer and see if you accept it:

"Nobody deployed anything, so nothing changed. Right?"

"The code didn't change," says a strong candidate. "Let me ask about the model, the prompt and the search index."

**Q1. A model upgrade silently broke 30% of answers. What do you put in place so it can't happen again?**

Four things.

1. Pin every deployment to an exact model version with auto-upgrade off. Keep a deprecation calendar, so retirements become planned moves and not surprises.
2. Put the whole bundle (prompt, model pin, settings, tools, search, guardrails) in a registry as a versioned item that never changes, with aliases for environments. Then "what was live when" can be answered, and rollback is an alias move.
3. Put a gate in CI that runs on every bundle change, with fixed thresholds and a paired comparison with production.
4. Run the tests every night on the unchanged production alias, so changes at the provider show as an alert, not a complaint.

**Q2. Your candidate passes 90% against a 90% threshold, and production passes 92%. Ship it?**

Not with that evidence. The fixed threshold says it is acceptable. It doesn't say it is not worse.

I compare both on the same cases: count the cases it broke and fixed, and calculate a lower bound on the paired difference. With 30 broken and 18 fixed out of 600, the difference is −2 points and the lower bound is about −3.9.

That is beyond a 2-point margin, so the gate fails. McNemar's p of 0.11 would say "not significantly worse", which is the wrong question: the change must prove itself.

**Q3. Your evaluation gate is flaky. What do you do?**

I measure it first: run production against itself twice (an A/A test) and count the flips. That is the noise floor. Then I set the margin above it, and add extra repeats only for unclear cases and those that disagree with the baseline, using medians and majorities.

I pin the judge model and version, lower its temperature where the model allows, and make the gate decide once per commit. I never make it only advisory or allow runs until it turns green. Both make the gate useless.

**Q4. How is a canary for a new foundation model different from a canary for a code change?**

The method is the same: a stable split, stages and automatic rollback. What differs is what you watch and how long you wait. A code bug shows in error rates within minutes.

A model problem shows in quality. So the guards are online groundedness, safety defects, thumbs-down and escalation rates, cost per solved chat and time to first token, compared with the prod group. Each stage needs a minimum time *and* a minimum number of scored chats.

The model change may also change the API: GPT-6.2 models accept function tools only on the Responses API. So the canary is often also an API migration.

**Q5. What does it cost to run evaluation in CI, and how do you keep it sane?**

It is cases × repeats × (app tokens + judge tokens × evaluators) × price. At illustrative prices, FinPulse's full three-repeat run is about $50 and a smoke run about $4. Running the full set on every push would be about $3,000 a week.

Tiers, path filters, saved baselines and extra repeats only where needed bring it to about $920. I also set a limit: CI calls models through the gateway with a daily token quota. So a test loop out of control fails with a 403 instead of becoming the next big bill.

## Check your understanding

1. Nobody deployed anything, and answers changed overnight. Name the most likely cause and the control that stops it.

<details><summary>Answer</summary>

A model deployment that was not pinned auto-upgraded. Pin the version with auto-upgrade off, keep the deprecation calendar, and test the production alias every night.

</details>

2. A "spelling fix" fails the equivalence check. What does that tell you?

<details><summary>Answer</summary>

The PATCH claim was wrong: the change alters behaviour. Give it a MINOR version and test it as a behaviour change.

</details>

3. Why is McNemar's p = 0.11 not enough to release?

<details><summary>Answer</summary>

It says "not proven worse", not "not worse". The non-inferiority bound (−3.9 points against a 2-point margin) shows that the data can't rule out a real loss.

</details>

4. Shadow or A/B test: which would you use to learn whether a friendlier tone reduces escalations?

<details><summary>Answer</summary>

A/B test. Escalation needs customers to see the answer, and shadow never shows it. Both versions must pass the gate first.

</details>

5. What happens to a rollback if the previous version's model retired last week?

<details><summary>Answer</summary>

It fails: the target can't run. Check the target's retirement date before promotion, never during an incident.

</details>

## Key takeaways

1. **The behaviour is a bundle.** Prompt, model version, settings, tools, search and guardrails all change answers. Version them together.
2. **Versions never change; aliases move.** `pulse-assist@3.4.1` never changes. Environments point at versions through recorded aliases, and rollback is an alias move.
3. **SemVer is a claim that the gate tests.** Any model change is at least MINOR, and a PATCH must prove that behaviour didn't change.
4. **Pin models, and keep the calendar.** Pinning without retirement dates is a hidden risk that will hit later; the o-series retired on 2026-11-19.
5. **Gate on thresholds and on the baseline.** Use Groundedness ≥ 4.0, a pass rate of at least 90%, Relevance ≥ 4.0, safety defects at 0% and ASR < 2%. Add paired non-inferiority against production.
6. **Beat the noise, don't hide it.** A/A tests, margins above the noise floor and extra repeats; never gates that only advise.
7. **Testing has a budget.** Tiers, path filters, saved baselines and a gateway quota keep it at about $4,000 a month instead of $13,000.
8. **Shadow, A/B and canary answer different questions.** Shadow compares safely, A/B measures business results, and canary proves a new model on real traffic with automatic rollback.

## Next steps

- [Chapter 7 · Production telemetry, tracing and drift detection](#llmops-telemetry)
- [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets)
- [Chapter 5 · Evaluating autonomous agents and tool-use workflows](#llmops-agent-eval)

## Sources

- Microsoft Learn: [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule) (o-series retirement 2026-11-19, GPT-4o and GPT-4.1 dates, auto-upgrade behaviour)
- Microsoft Learn: [Models sold directly by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure) and [Reasoning models](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning) (function tools on the Responses API)
- Microsoft Learn: [Model router](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router) (versions and retirement dates)
- Microsoft Learn: [Azure OpenAI API version lifecycle](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle) and [Prompt caching](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching)
- Microsoft Learn: [Observability in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability) (continuous evaluation, scheduled evaluation and red teaming) and [Built-in evaluators](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators)
- Microsoft Learn: [Azure AI Content Safety overview](https://learn.microsoft.com/azure/ai-services/content-safety/overview) (groundedness detection retirement 2027-04-30)
- Microsoft Learn: [AI gateway capabilities in API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities) and [llm-token-limit policy](https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy)
- Microsoft Learn: [Immutable storage for Azure Blob Storage](https://learn.microsoft.com/azure/storage/blobs/immutable-storage-overview) and [Azure App Configuration overview](https://learn.microsoft.com/azure/azure-app-configuration/overview)
- Microsoft Learn: [Azure Pipelines YAML schema](https://learn.microsoft.com/azure/devops/pipelines/yaml-schema/) and [Predefined variables](https://learn.microsoft.com/azure/devops/pipelines/build/variables)
- GitHub Docs: [About security hardening with OpenID Connect](https://docs.github.com/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect) and [Workflow syntax for GitHub Actions](https://docs.github.com/actions/writing-workflows/workflow-syntax-for-github-actions)
- [Semantic Versioning 2.0.0](https://semver.org/)
- Google: [The Site Reliability Workbook, Canarying Releases](https://sre.google/workbook/canarying-releases/)
- Q. McNemar, "Note on the sampling error of the difference between correlated proportions or percentages", *Psychometrika* 12, 153–157 (1947)
- B. Efron, "Bootstrap methods: another look at the jackknife", *Annals of Statistics* 7(1), 1–26 (1979)
- R. Kohavi, D. Tang and Y. Xu, *Trustworthy Online Controlled Experiments* (Cambridge University Press, 2020)
- L. Chen, M. Zaharia and J. Zou, "How is ChatGPT's behavior changing over time?", arXiv [2307.09009](https://arxiv.org/abs/2307.09009)
- Zheng et al., "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", arXiv [2306.05685](https://arxiv.org/abs/2306.05685)
- NIST: [AI RMF 1.0](https://www.nist.gov/itl/ai-risk-management-framework) and [AI 600-1, Generative AI Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence)
