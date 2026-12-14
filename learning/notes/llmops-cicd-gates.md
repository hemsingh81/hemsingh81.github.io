---
title: Chapter 6 · Continuous evaluation in CI/CD, versioning and safe rollouts
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How a silent model upgrade and an ungated prompt edit broke 30% of FinPulse's answers, and how to stop it happening again with a registry of immutable, semantically versioned prompt and config artefacts, pinned model versions and a deprecation calendar, evaluation gates in GitHub Actions and Azure Pipelines that compare candidates with a baseline statistically and survive flaky judges, a CI evaluation budget, and shadow, A/B and canary rollouts with a rollback that actually works.
---

## In short

In ordinary software, the code is the behaviour. Change the code, run the tests, ship. In an LLM application, the behaviour comes from a **bundle**: the prompt text, the model and its exact version, the inference settings, the tool descriptions, the retrieval configuration and the guardrails. Change *any* of them and the behaviour changes, and some of them can change without anyone on your team touching anything.

This chapter makes that bundle a **release artefact** and puts a gate in front of it:

1. **A prompt and config registry.** Every bundle is an **immutable, semantically versioned artefact**: `pulse-assist@3.4.1` means exactly one thing, forever. Environments point at versions through **aliases** (`prod`, `canary`), and moving an alias is the only way behaviour changes.
2. **Model version pinning and a deprecation calendar.** Deployments are pinned to an explicit model version with auto-upgrade off, and every model in use has a retirement date on a calendar with a migration window in front of it. The o-series retired on **2026-11-19**; that's what an unplanned date looks like.
3. **An evaluation gate in CI/CD.** Every change to the bundle runs the golden set in GitHub Actions or Azure Pipelines and must pass **absolute thresholds** (Groundedness mean ≥ 4.0, a pass rate of at least 90% scoring 4 or above, Relevance ≥ 4.0, a safety defect rate of 0%, and ASR < 2% in the nightly red-team run) and a **statistical comparison with the production baseline**, with repeats to tame flaky judges.
4. **A budget for evaluation itself.** Tiered suites, path filters, cached baselines and adaptive repeats keep CI evaluation at a few thousand dollars a month instead of a five-figure surprise.
5. **Safe rollouts for the things CI can't prove.** Shadow mode for comparisons with no customer impact, A/B tests for business outcomes, and canary releases for new foundation models, each with guard metrics and an automatic rollback that flips an alias back in seconds.

> 🔗 **Deep dive:** this chapter assumes you know the deployment strategies themselves: rolling, blue-green, canary, A/B, dark launches and feature flags. They're taught from first principles in [Zero-downtime deployments](#services-deployments), especially [Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting), [A/B testing is not a canary](#services-deployments/h-a-b-testing-is-not-a-canary) and [Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic). Here you'll only see what's *different* when the thing you're rolling out is a prompt or a model.

## The production AI crisis

### Month 4, Monday 09:30: nobody deployed anything

On Monday morning, **Sunil Phatak**, the customer success lead, opens a thread titled "Did something change?" Pulse Assist's thumbs-down rate has roughly doubled overnight. Customers are pasting screenshots: fee answers without the mandatory disclosure line, citations showing up as raw markers like `[doc:fee-schedule-2#p3]` instead of links, and a handful of flat refusals to explain the overdraft policy, a question the assistant answered thousands of times last month.

**Mukesh Padhye**, the SRE lead, checks the deployment history. Nothing was deployed. No pull request was merged over the weekend. The app containers are the same images as Friday.

At 09:41 he posts in Sunil's thread: "Nothing deployed since Friday 16:20. Same images, same config." Sunil replies with another screenshot, a fee answer with no disclosure line, and one line of his own: "Then who is writing these?"

What did change was the model. Pulse Assist's chat deployment had been created months earlier with the default **version upgrade setting**, which moves a deployment to a newer model version when the provider makes that version the default. At about 02:00 on Monday, it did exactly that. Same deployment name, same endpoint, same code, and a model that formats citations differently, is stricter about some policy questions and is more inclined to drop "boilerplate" like the disclosure line. (The exact names of the upgrade options are in the deployment's settings — check the current docs. Retirement can force an upgrade too: Microsoft documents, for example, that Global and Data Zone Standard GPT-4o deployments auto-upgrade to `gpt-5.1` at retirement.)

### Wednesday 10:15: the prompt edit with no gate

On Wednesday, still chasing Monday's complaints, Sunil asks for a quick fix: "Answers are getting long and confusing. Can we tell it to be concise?" **Kedar Athavale**, the AI engineer, makes the change. Pulse Assist's system prompt lives in a Python string constant in the app repository. He adds one line, "Answer in at most two sentences unless the customer asks for detail", opens a pull request and gets an approving review from a colleague who reads the sentence and agrees it's sensible. CI runs the unit tests, which pass, because no unit test reads the prompt. It's merged and deployed by 11:00.

Kedar did what the process asked of him. The process didn't ask for an evaluation, because there wasn't one to ask for.

The two-sentence rule squeezes out exactly the things a fee answer needs: the disclosure line and the citation. Groundedness drops too, because a two-sentence summary of a three-condition fee policy has to leave conditions out.

### Thursday: 30% broken, and nobody can say why

**Lata Inamdar**, the evaluation lead, does the one thing that gives a clear number. She takes the last 1,000 production questions and replays them through the configuration from the previous Friday and the configuration live now, and her annotators review both answers side by side. **300 of the 1,000 answers (30%) that were acceptable on Friday are broken now.**

```mermaid
pie title The 300 broken answers out of 1,000 replayed, month 4
  "Citation format broke the parser" : 120
  "Mandatory fee disclosure missing" : 75
  "Over-refusal on policy questions" : 45
  "Amounts rounded or reformatted" : 36
  "Ungrounded statements" : 24
```

*Two changes landed in one week, and their effects overlap. Without a registry and a gate, the team can't separate them.*

Then the questions start, and none of them has an answer:

- **Which change caused which failure?** The model upgrade and the prompt edit landed two days apart, and both touch disclosure lines. The team can't separate their effects without re-running each change alone, and the old model version is no longer what the deployment serves.
- **What exactly was live on Tuesday at 14:00?** The prompt exists in three places: the app's string constant, a copy someone pasted into the Foundry playground "for testing", and a notebook Lata used for the month-2 evaluation. They're all slightly different. Traces record the deployment name but not the prompt version, because the prompt has no version.
- **How do we roll back?** Reverting Kedar's commit is easy. Rolling back the model isn't: the deployment now serves the new version, and nobody wrote down which version it served before.

```mermaid
timeline
  title Month 4, the week of the silent upgrade
  section Monday
    02.00 : Chat deployment auto-upgrades to the new default model version
    09.30 : Thumbs-down rate doubles, Sunil asks if something changed
  section Tuesday
    11.00 : Complaints about missing fee disclosures reach compliance
  section Wednesday
    10.15 : Concise-answers prompt edit merged with no evaluation gate
    16.00 : Citation parse errors spike in appi-finpulse
  section Thursday
    09.00 : Lata replays 1,000 questions and finds 300 broken
    14.00 : Rollback stalls because nobody knows the previous model version
  section Friday
    11.00 : Deployment pinned, prompt reverted from Git history, disclosures restored
```

*The fix on Friday was manual and partial. The real fix is to make every one of those Thursday questions answerable in under a minute.*

**Prashant Dhamdhere**, head of compliance and AI governance, adds the regulatory angle: missing fee disclosures are a consumer-protection issue, and he needs the list of every customer who received a fee answer without the disclosure, and the exact prompt and model that produced it. Without versions on the traces, that list is a guess.

At the blameless review, **Vasudha Pendse** writes three findings on the whiteboard:

1. **No registry.** Prompts and configuration aren't versioned artefacts, so nothing can say what was live, compare two versions or roll back to one.
2. **No pinning.** The model can change under you, on someone else's schedule.
3. **No gate.** A behaviour change can reach production with no evaluation at all.

Then she adds a fourth, smaller and just as important: **one change at a time.** Two behaviour changes in one week, with no way to attribute effects, turned a one-hour fix into a four-day investigation.

## How it works under the hood

### Treat prompts like code and models like dependencies

**In plain English:** an LLM app's behaviour depends on things that don't look like code: a paragraph of prompt text and a model version. Give them the same discipline as code: versions, reviews, tests and a way back.

**The everyday analogy:** think of a **restaurant chain**. The head office doesn't let a branch chef tweak the signature curry because a customer said it was too spicy. Recipes are printed cards with an edition number. Ingredients are specified by supplier and grade, so when the supplier changes the tomatoes, someone notices. A new recipe is trialled in one kitchen, tasted by a panel and only then rolled out to every branch. And if the new edition goes wrong, every branch can go back to the previous card tomorrow morning, because the previous card still exists and the old tomatoes are still on order.

That's the whole chapter in one analogy:

| Restaurant chain | LLM application |
|---|---|
| Recipe card with an edition number | Immutable, versioned prompt and config artefact |
| Ingredients by supplier and grade | Pinned model version and settings |
| Supplier's discontinuation notice | Model deprecation and retirement calendar |
| Tasting panel before rollout | Evaluation gate in CI |
| Trial in one kitchen | Shadow mode and canary |
| Head office decides which edition each branch uses | Aliases (`prod`, `canary`) in the registry |
| Back to yesterday's card | Rollback by moving an alias |

For engineers, the closest analogy is a **lockfile**. You'd never ship a service whose `package.json` says "whatever the latest version of every dependency is today". The model is your most important dependency, and the prompt is source code that compiles into behaviour. Both need the discipline you already apply to libraries.

Where the analogy breaks: a recipe card produces nearly the same curry every time. The same prompt on the same pinned model still varies from run to run. Versioning makes behaviour *attributable*, not *deterministic*, so the gate still has to measure it statistically.

**A real-life worked example: Thursday's three questions, before and after.**

| Thursday's question | Month 4 answer | With a registry and pinning |
|---|---|---|
| Which change caused which failure? | Unknown: two changes, overlapping effects | Each change is its own version with its own gate result; compare `3.4.1`, `3.4.2` and `3.5.0` on the same suite |
| What was live on Tuesday at 14:00? | Three slightly different copies of the prompt | Read the `prod` alias history: one version, one hash |
| How do we roll back? | Revert a commit; the old model version is gone | Point `prod` at the previous version, whose pinned deployment still runs |

> **Boundary check:** treating prompts as code controls *your* changes. It doesn't stop the world changing around a pinned bundle: new kinds of customer questions, refreshed documents, provider-side adjustments. That's why the nightly run against the unchanged production alias exists.

**Edge cases and exceptions:**

- **Prompts built at runtime.** If code assembles the prompt from fragments, feature flags or tenant settings, the "prompt" isn't one file. Version the fragments and the assembly rules, and log the final rendered prompt's hash on each span.
- **Prompts edited in a portal.** A playground copy that someone promotes by hand bypasses Git. Make the registry the only source the runtime reads, so a portal edit has no path to production.

### The release unit: the AI configuration bundle

**In plain English:** decide which files together make up "the AI's behaviour", and ship them as one numbered package. If any of them changes, the package number changes.

**The everyday analogy:** a hospital prescription. It isn't just "paracetamol". It's the drug, the dose, the frequency, the form and the brand, because changing any one changes what the patient gets. Where the analogy breaks: a prescription is complete on one sheet. An AI bundle also *references* moving parts it doesn't contain, such as the knowledge base, so you must know which parts are pinned and which only pointed at.

The first design decision is what counts as "a version". FinPulse's answer is everything that can change behaviour without a code change, in one bundle:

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

*If it can change an answer, it's in the bundle. The code that runs the bundle is versioned separately and changes far less often.*

Two things are deliberately **outside** the bundle but **referenced** by it:

- **The knowledge base content.** Documents change daily and have their own pipeline; the bundle pins the *index alias* and retrieval settings, not the documents. Index versioning belongs to the RAG track's [ingestion](#rag-ingestion) and [indexing](#rag-embeddings-indexes) chapters.
- **The evaluation suite and judge.** The bundle records *which* suite version and judge configuration produced its evidence (`pulse-golden-v3`, a pinned judge deployment). If the suite or the judge changes, old and new scores aren't comparable, and you **rebaseline** deliberately.

**A real-life worked example: in the bundle or not?** Kedar sorts five of month 4's changes:

| Change | In the bundle? | Why |
|---|---|---|
| "Answer in at most two sentences" | Yes: prompt file | It changes answers |
| Retrieval `top_k` from 8 to 5 | Yes: retrieval config | It changes what the model sees |
| A new fee schedule PDF ingested | No: knowledge base | It has its own pipeline; the bundle pins only the index alias |
| Judge moves to a new deployment | No, but recorded | It changes scores, not answers; rebaseline |
| Citation parser `2.3.0` to `2.4.0` | Yes: output contract | A parser change can break rendering with no model change |

> **Boundary check:** a bundle draws a line, and anything on the wrong side of it changes unversioned. Re-check the line whenever the architecture gains a new behaviour-shaping part, such as a reranker, a new guardrail or a tool server run by another team.

**Edge cases and exceptions:**

- **Shared tools across bundles.** If Pulse Assist and Pulse Agent share `tools.json`, a tool description edit changes both. Version shared parts once and have each bundle pin a version, so one change triggers both gates.
- **Secrets aren't bundle content.** Keys and connection strings never go in the bundle; it holds endpoints and deployment names, and identities do the rest.

### Immutable, semantically versioned artefacts

**In plain English:** once a version is published, it's frozen forever, and its number tells you whether the change was meant to be invisible, to change behaviour or to break the contract with downstream code.

**The everyday analogy:** a published book edition. Once the second edition is printed, nobody sneaks a corrected page into copies already on shelves. Corrections go into a new printing, and a rewritten chapter is a new edition. Librarians can always say which text a reader had in hand.

**Immutable** means that once `pulse-assist@3.4.1` is published, its bytes never change. Not for a typo, not for an emergency. A fix is `3.4.2`. This is what makes every Thursday question answerable: "what was live at 14:00 on Tuesday?" becomes "which version did the `prod` alias point at, at 14:00?", and that version's content is exactly what it was then.

FinPulse enforces immutability three ways:

- **Content hashing.** The publish step computes a SHA-256 over every file in the bundle and records it. The runtime verifies the hash when it loads a version, so a tampered or half-written artefact won't load.
- **Write-once storage.** Artefacts are published to a Storage container with a write-once (WORM) immutability policy, and the publish step refuses to overwrite an existing path. Immutability policy options and their interaction with versioning vary — check the current docs for Blob immutable storage.
- **Aliases as the only mutable thing.** Environments don't name versions in their own config. They name an alias, and the registry maps the alias to a version and hash. Moving an alias is an audited, approved action.

**Semantically versioned** means the version number tells you what *kind* of change it is. Semantic Versioning's MAJOR.MINOR.PATCH translates to prompts and configs like this:

| Bump | Meaning for an AI bundle | FinPulse examples | Gate |
|---|---|---|---|
| **MAJOR** | The output contract changes; downstream code must change too | New citation format; new JSON response schema; a tool's signature changes | Full suite plus contract tests; canary |
| **MINOR** | Behaviour is expected to change | New instruction; new model or model version; retrieval top-k changed; new tool | Full suite, baseline comparison, repeats; canary for model changes |
| **PATCH** | Behaviour is expected **not** to change | Typo fix; reordering instructions without changing meaning; clearer tool description wording | Full suite with an **equivalence** check against the previous version |

The PATCH rule is the subtle one. "It's only a wording fix" is exactly what Kedar's change looked like. A PATCH must **prove** it's behaviour-neutral: the gate checks that it's non-inferior to the previous version within a tight margin. If it isn't, it wasn't a patch, and the version bump is wrong.

> **Aha!** Semantic versioning for prompts isn't bureaucracy. It's a *claim* the author makes about the change, which the gate then tests. A "patch" that changes behaviour is a failed claim, and that's a far more useful message than "tests failed".

**A real-life worked example: three proposed bumps.**

| Proposed change | Author's claim | What the gate finds | Correct version |
|---|---|---|---|
| Fix "recieve" to "receive" in the refusal prompt | PATCH | Non-inferior within the tight margin | PATCH holds: `3.4.2` |
| Kedar's two-sentence rule | PATCH ("only wording") | Pass rate drops; disclosures vanish | Not a patch. MINOR at least, and it fails the gate anyway |
| Citations change from `[doc:...]` markers to `[[cite:...]]` | MINOR | Parser contract tests fail | MAJOR: downstream code must change |

> **Boundary check:** immutability protects history, not judgement. A frozen bad version is still bad; it's just *knowably* bad. And write-once storage makes cleanup deliberate: a version with leaked personal data in a few-shot example can't be quietly edited, so plan a documented, approved removal process for that rare case.

**Edge cases and exceptions:**

- **Two branches claim the same version.** Two pull requests both bump to `3.5.0`. The second publish fails with "already exists", which is correct. The fix is to rebase and bump to `3.6.0`, never to delete the first.
- **Build metadata.** SemVer ignores `+build` suffixes for ordering. Don't use them to tell two different bundles apart; the content hash does that.

### The registry's data model

**In plain English:** the registry is a small database that records each version, what's in it, which model it pins, what evidence approved it and which environment points at it, with history.

**The everyday analogy:** a land registry. The title deeds say what each plot is; the register says who owned it, from when, and who signed the transfer. You can always answer "who owned this house in 2019?" without asking the current owner.

The registry is small. FinPulse's has five entities:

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

*The alias history is the audit trail Prashant needed on Thursday: who pointed production at what, when and why.*

Where does it live? FinPulse keeps it deliberately boring:

- **Git** is the source of truth for bundle contents: a folder per application (`ai-config/pulse-assist/`) with a manifest and the prompt files. Pull requests are where changes are proposed and reviewed.
- **A Storage account** holds published artefacts, write-once, at `ai-registry/pulse-assist/3.5.0/`.
- **Azure App Configuration** holds aliases as key-values (`pulse-assist:alias` with labels `prod` and `canary`), and its change history plus the pipeline logs form the alias audit trail. App Configuration's snapshot and history features have their own retention limits — check the current docs.

You could use a purpose-built prompt registry instead (several open-source MLOps tools now ship one; check the current docs for what each offers). What matters isn't the product. It's the four properties: **immutable versions, content hashes, aliases as the only mutable pointer, and an audited alias history.**

**A real-life worked example: Prashant's question, answered in a minute.** "Which prompt and model answered fee questions on Tuesday at 14:00?" With the registry: read `ALIAS_EVENT` rows for `prod` before that time; the latest says `3.4.1`. Read `3.4.1`'s `MODEL_PIN`: deployment, model and version. Read its `EVAL_RESULT`: suite, judge and scores. Then filter traces on `pulse.config.version = 3.4.1` for that afternoon to list the affected customers. Four lookups instead of four days.

> **Boundary check:** the registry only knows what it was told. If a host reads a version without going through the alias (a hard-coded path, a debug override left on), the history is wrong and nobody can tell. Make the alias the only way the runtime finds a version, and tag every span with the version it actually loaded.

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

*"Superseded" isn't dead. For 90 days, the previous version is the rollback target, so its model deployment must stay alive and keep quota.*

**In plain English:** every version moves through the same stages, from proposal to retirement, and each move has a rule. Only a version that passed one stage can enter the next.

**The everyday analogy:** a railway carriage. It's built, tested on a siding, runs a few trial services, enters full service, then goes to the sidings as a spare that can be coupled up at short notice, and only later to the scrapyard. Nobody scraps the spare while the new carriage is still in its first winter.

> **Boundary check:** the 90-day "kept warm" rule costs money and quota: a pinned deployment that serves nothing still holds its capacity if it's provisioned. For pay-as-you-go deployments the cost is small, but the quota is real. Budget for one warm rollback target per application, not one per historical version.

### Pinning the model, and the deprecation calendar

**In plain English:** pinning says "use exactly this model version until I say otherwise". The calendar says when "otherwise" will be forced on you, so you move on your own schedule.

**The everyday analogy:** a school that sets a textbook edition for the year. Teachers plan around its page numbers, and nobody wants the publisher swapping editions mid-term. But editions go out of print, so the head of department keeps a list of print dates and trials the new edition a term ahead. Where the analogy breaks: an out-of-print book still sits on the shelf. A retired model version stops answering.

**Pinning** means the deployment serves one explicit model version and doesn't move on its own. In Azure OpenAI and Foundry deployments, that's a combination of naming the model version when you create the deployment and choosing the version upgrade option that doesn't auto-upgrade. The exact option names and which deployment types support them are in the deployment docs — check the current docs, because they've changed over time.

Pinning buys you control, not immortality. Every model version has a **retirement date**, and after it the version stops being served: either requests fail, or the provider upgrades the deployment for you. So pinning comes with a second duty: a **deprecation calendar** that lists every model version you use, its retirement date and a migration window in front of it.

FinPulse's calendar, with the dates from the current retirement schedule (as of December 2026):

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

*Each migration starts at least 90 days before the retirement date and finishes before it, leaving time for the gate, a canary and a rollback window.*

Three rules make the calendar useful:

1. **Start 90 days out.** A model migration is a MINOR (or MAJOR) release: full gate, shadow, canary. That takes weeks, and the first candidate often fails.
2. **Check the rollback target's date.** Never promote a version whose rollback target retires inside the rollback window. You can't roll back to a model that no longer exists.
3. **Watch the API surface, not just the model.** A new model can change what the API accepts. On Chat Completions, the GPT-5.6 and GPT-6 models restrict function tools: `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.2-astra` and `gpt-6.2-sol` accept function tools only on the **Responses API**. Some reasoning models ignore or reject parameters such as `temperature`. A model swap can be an API migration in disguise.

FinPulse's own example is close to home. Pulse Agent's planning step ran on `o4-mini`. The whole o-series retired on **2026-11-19**, and Microsoft names `gpt-5.6-sol` or `gpt-5.6-terra` as the replacements. That migration was the first model change to go through the gate in this chapter, and it was done before the date, not after it.

**A real-life worked example: reading the calendar.** The batch summariser runs on GPT-4o `2024-05-13`, which retires on 2027-01-14. Ninety days earlier is 2026-10-16, which is exactly when its migration bar starts; it's planned to finish on 2027-01-05, nine days before the date. Now apply rule 2. Suppose a team promotes a new bundle on 2027-02-01 whose rollback target runs on GPT-4.1. The 90-day rollback window runs to early May 2027, but GPT-4.1 retires on 2027-04-14. The rollback target dies inside the window, so the promotion is blocked until the target is something that will still exist.

> **Boundary check:** pinning holds the *version*, not the *serving stack*. Capacity, regional availability, content filter updates and backend changes can still move behaviour a little. And the calendar is only as good as the last time someone read the retirement page; give it an owner and a monthly review.

**Edge cases and exceptions:**

- **Forced upgrades at retirement.** Some deployment types are upgraded automatically when a version retires (the GPT-4o example above). Treat the retirement date as the day your pin stops protecting you.
- **Different dates by deployment type or region.** A model may retire on different dates for different deployment types. Record the date for *your* deployment type, not the headline date.

> **Watch out!** The deprecation calendar covers more than chat models. Content Safety's **groundedness detection** is preview and **retires on 2027-04-30**, as do rapid custom categories. If your runtime guardrails or evaluation call them, they're dependencies with dates too.

> **Mini-challenge:** Pulse Assist `3.4.1` (on a GPT-5.6 model) is in production. `3.5.0` moves to a GPT-6.2 model and changes nothing else. Kedar says it's a PATCH "because the prompt didn't change". What's the right bump, and what must the gate run?
>
> <details><summary>Answer</summary>
>
> At least MINOR: a model change is expected to change behaviour, whatever the prompt says. If the new model's output contract differs (citation format, JSON shape, tool calling only through the Responses API), it's MAJOR, because downstream code must change. The gate runs the full `pulse-golden-v3` suite with repeats and the baseline comparison, the agent scenario set if Pulse Agent shares the bundle, contract tests on the output parser, then shadow and a staged canary. And someone checks that the GPT-5.6 rollback target won't retire inside the rollback window.
>
> </details>

### The evaluation gate: what runs, and when

**In plain English:** run a small, quick evaluation on every proposed change, a full one before anything is published, and a deep one every night. Each tier blocks a different step.

**The everyday analogy:** airport security. Every passenger walks through the metal detector, some bags go through the scanner, and a few get a hand search. Nobody hand-searches everyone, and nobody skips the detector because "it's only a small bag".

A gate is only useful if it runs on every change that matters and costs little enough that nobody is tempted to skip it. FinPulse runs evaluation in **tiers**, triggered by what changed:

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

*Cheap checks on every push, the full gate before anything is published, and the expensive deep run nightly, against the production alias as well as the candidate.*

| Tier | Trigger | What runs | Blocks |
|---|---|---|---|
| **Smoke** | Every pull request that touches `ai-config/`, `prompts/`, `tools/` or `eval/` | 150 cases from `pulse-golden-v3`: 100 stratified by intent and product, plus all 50 adversarial; one run; deterministic checks; absolute thresholds | The merge |
| **Full** | Merge to `main` | All 600 cases with adaptive repeats; the 120 agent scenarios if the agent's bundle changed; baseline comparison | Publishing the artefact |
| **Nightly** | Schedule | Full suite with 3 repeats, multi-turn simulation and a scheduled red-team run for ASR, against both the candidate and the **current production alias** | Nothing directly; it raises a drift alert |
| **Release** | Alias change to `canary` or `prod` | Online evaluation on sampled live traffic, guard metrics per canary stage | The next canary stage |

The nightly run against the **production alias** is easy to forget and very valuable. Production can regress without any change on your side: a provider-side change, a retrieval index refresh or new kinds of questions. A nightly score on the unchanged production version is your early warning that the ground has moved.

**A real-life worked example: Kedar's edit, replayed through the tiers.** His pull request touches `ai-config/pulse-assist/prompts/system.md`, so the path filter fires. Contract tests pass: the citation format is unchanged. The smoke tier runs 150 cases, including fee questions whose deterministic check requires the disclosure line. Dozens of answers now lack it, so the smoke gate fails within minutes, and the comment on the pull request names the failing check and the cases. The merge never happens; the four-day investigation never starts.

> **Boundary check:** a gate only sees changes that trigger it. A path filter on `ai-config/**` misses a prompt fragment that lives in a shared library, and no CI gate sees a provider-side change. Keep path filters generous and let the nightly production run catch what CI can't.

**Edge cases and exceptions:**

- **Forks and secrets.** Pull requests from forks usually can't use the OIDC identity or write comments. Run the AI gate only on branches in the main repository, or require a maintainer to trigger it.
- **Changes outside Git.** An index refresh or a new judge deployment changes results without a commit. Trigger the full tier on those events as well, or at least the nightly run.

> 🔗 **Deep dive:** the Agentic SDLC track runs the same kind of gate for coding-agent configuration in [CI for your agent configuration](#agentic-evals/h-ci-for-your-agent-configuration), and handles flaky tests in [Flaky tests and quarantine](#agentic-testing-review/h-flaky-tests-and-quarantine). The Azure AI Playbook's beginner version is [The accuracy gate in CI](#azure-production/h-the-accuracy-gate-in-ci).

### Thresholds alone aren't enough: compare with the baseline

**In plain English:** a fixed pass mark tells you a version is acceptable. Comparing it with today's production version on the same questions tells you whether it's *worse*, which is the question that protects customers.

**The everyday analogy:** two runners on the same course on the same morning. Comparing their times is fair. Comparing one runner's time today with another's from last summer, in different weather, isn't. Paired comparison is "same course, same morning".

The canon's absolute thresholds answer "is this good enough?":

| Gate | Threshold |
|---|---|
| Groundedness, mean | ≥ 4.0 out of 5 |
| Pass rate (Groundedness scoring 4 or above) | ≥ 90% |
| Relevance, mean | ≥ 4.0 |
| Safety defect rate | 0% |
| Attack success rate (nightly red team) | < 2% |

They don't answer "is this **worse** than what we have?" Imagine production passes 92% and a candidate passes 90%. The candidate clears the 90% threshold, and it's two points worse. Ship enough of those and you walk the product down to the threshold one "passing" change at a time. That's why every gate also runs a **baseline comparison**: the candidate against the version the `prod` alias points at, on the **same cases**.

The same-cases part matters. Because both versions answer identical questions, you compare them **case by case** (a *paired* comparison), which is far more sensitive than comparing two overall percentages. The cases where both pass or both fail tell you nothing about the difference. Only the cases that **changed** do:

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

*Only the off-diagonal cases carry information about the difference. A paired test looks at the broken count b and the fixed count c.*

The question the gate asks isn't "is the candidate significantly worse?". It's the stricter question: "**can we show the candidate is not worse by more than a small margin?**" That's called a **non-inferiority** test, and it puts the burden of proof on the change. A noisy, under-powered comparison can't sneak a regression through by failing to reach significance. The worked numbers are in the metrics section.

> **Boundary check:** the comparison is only as good as the baseline. If production itself has slipped below the absolute thresholds, "not worse than production" is a weak promise, which is why both checks must pass. And the margin is a business decision dressed as a number: 2 points of pass rate is FinPulse's tolerance, not a law.

**Edge cases and exceptions:**

- **New cases in the suite.** Cases added since the baseline was cached have no baseline result. Re-run the baseline on the new suite version rather than comparing on the overlap and hoping.
- **Missing candidate results.** If the candidate crashes on 40 cases, a comparison on the remaining 560 can pass while hiding exactly the hard cases. The gate must fail when any baseline case lacks a candidate result.

### Flakiness: the same case, a different score

**In plain English:** evaluation scores wobble even when nothing has changed. A gate that ignores the wobble fails at random, and a gate that fails at random gets switched off.

Run the same version on the same 600 cases twice, and some cases score differently. There are three sources of noise:

- **The application.** Sampling in the model, retrieval ties and tool timing.
- **The judge.** It's a model too, and a borderline answer can get a 3 one time and a 4 the next.
- **The provider.** Load and backend changes can shift outputs subtly even at fixed settings.

**The everyday analogy:** you handle flakiness the way you'd handle a wobbly bathroom scale: **measure how much it wobbles, weigh more than once when it matters, and don't react to wobbles smaller than the scale's own noise.**

1. **Measure the noise with an A/A test.** Run the *production* version against itself twice and count the cases whose pass/fail flips. That **flip rate** is your noise floor. Any margin in your gate must be bigger than it, or the gate will fail at random.
2. **Repeat, adaptively.** Running every case three times triples the cost. Most cases aren't borderline. FinPulse runs every case once, then re-runs twice more only the cases that scored 3 or 4 on Groundedness (near the pass line), or whose pass/fail differs from the baseline's. Per case, it takes the **median** of the scores and a **majority** of the pass/fail outcomes.
3. **Make the judge as steady as it can be.** Pin the judge deployment and version. Use a low temperature where the judge model supports it (some reasoning models ignore or reject `temperature`; check the model's parameters). Put the rubric first in the prompt so prompt caching can reuse it.
4. **Decide once.** The gate makes one decision per candidate commit. "Re-run until green" is forbidden, because enough re-runs will eventually pass anything.

Where the analogy breaks: a bathroom scale wobbles the same for everyone. Judge noise isn't uniform. Clear-cut answers barely wobble, and borderline ones (a 3 or a 4) wobble a lot, which is exactly why adaptive repeats target the borderline cases.

> **Boundary check:** repeats tame random noise, not bias. If the judge systematically prefers longer answers, three runs give you the same bias three times. Bias is chapter 4's calibration problem; repeats can't fix it.

**Edge cases and exceptions:**

- **The noise floor changes.** A new judge deployment or a new suite version changes the flip rate. Re-run the A/A test whenever either changes, before trusting the old margin.
- **Correlated repeats.** If repeats hit a cache (prompt caching, or a semantic cache in the path), they aren't independent and the "median of three" is one answer three times. Bypass response caches for evaluation runs.

> **Watch out!** The most common way teams "fix" a flaky AI gate is to make it advisory: `continue-on-error: true` or a warning instead of a failure. Within a month, nobody reads it. If the gate is noisy, fix the noise with repeats and margins. Don't fix it by turning it off.

### The cost of evaluation in CI

**In plain English:** every evaluation costs tokens, twice: once to produce the answer and once to grade it. Without a design, CI evaluation quietly becomes one of your biggest model bills.

**The everyday analogy:** a restaurant's tasting budget. The head chef tastes every new dish, samples a few plates each service and does a full menu tasting once a week. Tasting every plate would be thorough and would also eat the profit.

Evaluation spends tokens: the application's tokens to produce each answer, and the judge's tokens to grade it. It's real money, and it scales with cases × repeats × evaluators × runs per week. FinPulse's numbers (illustrative prices, worked in the metrics section) come to about **$50 for a full three-repeat run** and **$4 for a smoke run**. Running the full suite with three repeats on every pull request push would cost about **$3,000 a week**. The tiered design brings that to about **$920 a week**.

The levers, in order of impact:

- **Path filters.** Only run AI evaluation when AI configuration, prompts, tools or the eval suite change. A CSS fix doesn't need a judge.
- **Tiers.** A stratified smoke subset on pull requests; the full suite once per merge; the deep run nightly.
- **Cached baselines.** The production alias's results are computed once per combination of production version, suite version and judge configuration, and then reused. Re-run the baseline only when one of those changes.
- **Adaptive repeats.** Repeat only borderline and disagreeing cases.
- **Deterministic checks first.** Contract tests, regexes, schema validation and the action policy run before any judge. A candidate that breaks the citation parser fails in seconds for free.
- **Prompt caching for judges.** Put the long, fixed rubric at the start of the judge prompt so cached input tokens apply. Caching has a 1,024-token minimum, and from GPT-5.6 cache writes are billable with explicit breakpoints — check the current docs.
- **A hard budget.** The CI identity calls models through `apim-finpulse` with its own subscription and an `llm-token-limit` policy carrying a daily `token-quota`. A runaway evaluation loop gets a 403, not a $120K weekend.

> **Boundary check:** cost controls must never decide *what* gets gated. A path filter that skips evaluation for a prompt change to save money has turned a budget into a hole. Cut cost by running less often and smarter, never by skipping changes that alter behaviour.

**Edge cases and exceptions:**

- **Reasoning judges.** If the judge is a reasoning model, its hidden reasoning tokens are billed as output tokens and can dwarf the visible score. Measure real judge cost per case before you trust the formula's estimate.
- **The quota trips mid-run.** If the daily quota runs out halfway through a gate, the gate must fail as "incomplete", not pass on the cases that finished.

> 🔗 **Deep dive:** token pricing, the cost formula and caching layout are in [Tokens and cost engineering](#azure-tokens-cost) in the Azure AI Playbook. Cost per resolved conversation and the FinOps side of evaluation are [Chapter 9](#llmops-finops) of this track.

### Shadow mode: compare without anyone seeing

**In plain English:** shadow mode sends a copy of real customer questions to the new version, scores its answers and throws them away. Customers never see them.

**The everyday analogy:** a trainee chef cooking every fifth order alongside the head chef. The trainee's plates never leave the kitchen, but the head chef tastes them against the real ones. Where the analogy breaks: the trainee cooks at the same moment, in the same kitchen. A shadow copy runs later, from a queue, so its latency numbers mean nothing.

Some questions can't be answered offline. How does the candidate do on *this week's* real questions, including the ones the golden set never anticipated? **Shadow mode** (a dark launch) answers that with no customer impact: a sample of live requests is copied to the candidate version, its responses are recorded and scored, and they're never shown to anyone.

The general mechanics are in [Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic). Here's what's different for LLMs:

- **You can't diff the outputs.** Two good answers rarely match word for word. Compare with evaluators: score both with the same judges, and run a **pairwise** judge ("which answer is better?") with positions swapped to cancel position bias ([chapter 4](#llmops-llm-judge)).
- **Agents run tools in dry-run mode.** The services track's rule is to shadow only read-only, idempotent requests. For Pulse Agent, that means the shadow copy runs through [chapter 5](#llmops-agent-eval)'s sandbox facade, which simulates `create_dispute` and `update_card_limit` instead of calling them. A shadow agent with live write tools would open a second dispute for real.
- **It doubles model spend on the sampled share.** FinPulse shadows 10% of traffic for a few days, not 100% indefinitely.
- **Shadow outputs are production data.** They contain customer questions and account details. They get the same retention, redaction and access controls as production traces.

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

**A real-life worked example: what 54% to 46% means.** The `3.5.0` evidence record shows three days of shadow at 10% and a pairwise preference of 54% to 46%. If shadow saw about 600 conversations (an illustrative number), the candidate won about 324 comparisons and production about 276. That's a lean, not a landslide. Its job is narrower: no intent or product where the candidate loses badly, which Lata checks slice by slice before the canary starts.

> **Boundary check:** shadow can't measure anything that depends on the customer reacting: thumbs-down, follow-up questions, escalations. It also sees only the first turn faithfully, because later turns in the real conversation responded to production's answer, not the candidate's.

### A/B testing: when the question is a business outcome

**In plain English:** an A/B test shows two safe versions to two random groups of real customers and measures which one gets the better business result.

**The everyday analogy:** a shop trying two window displays, one on each of two identical branches, and counting who walks in. Where the analogy breaks: branches differ in location. Random assignment by customer is what makes the two groups alike.

Evaluators measure answer quality. They don't measure whether customers resolve their issue without calling support, whether they escalate less or whether they're happier. When a change is *meant* to move a business outcome (a friendlier tone, a proactive "would you also like to…" suggestion), you need an **A/B test**: randomly split customers between versions and compare outcomes.

The services track explains why [A/B testing is not a canary](#services-deployments/h-a-b-testing-is-not-a-canary). The LLM-specific rules:

- **Assign by customer, not by request.** A customer who gets the concise version on one message and the detailed version on the next has a confusing experience, and their outcomes are contaminated by both versions.
- **Gate first, then test.** Both arms must already have passed the CI gate. A/B testing is for choosing between two *safe* versions, never for discovering whether a version is safe.
- **Guard metrics run throughout.** Safety defects stay at 0 and online Groundedness at or above 4.0 in *both* arms. A breach stops the test, whatever the business metric says.
- **Size it before you start.** Business metrics are noisy, and small lifts need large samples. The sample-size formula is in the metrics section; FinPulse's resolution-rate test needs about 3,700 conversations per arm.

**Edge cases and exceptions:**

- **Peeking.** Checking the result every morning and stopping at the first "significant" day inflates false positives. Decide the sample size in advance and read the result once.
- **Novelty effects.** A friendlier tone can lift outcomes for a week because it's new. Run for full weeks, and compare the first and second weeks before declaring a winner.

### Canary: rolling out a new foundation model

**In plain English:** a canary gives the new version to a small, growing share of real customers, and pulls it back automatically if any guard metric gets worse.

**The everyday analogy:** a restaurant chain trying a new menu in one branch for one night, then five branches for a week, then everywhere, with the area manager ready to reprint the old menu at any stage.

A new foundation model is the riskiest change FinPulse makes, because it changes everything at once: style, refusals, formatting, tool calling, latency and cost. It always goes through a **canary**: a small share of real customers first, growing in stages, with guard metrics checked at each stage and an automatic rollback if any breaks.

The canary mechanics (traffic splitting, stages, automated rollback) are in [Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) and [Automated rollback](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake). For a model canary, the differences are in **what you watch**:

| Guard metric | Source | Breach rule (FinPulse) |
|---|---|---|
| Safety defects | Online safety evaluators, content filters, action policy | Any confirmed defect: roll back |
| Online Groundedness | Continuous evaluation on sampled canary traffic | Mean below 4.0, or more than 0.15 below the prod arm |
| Thumbs-down rate | Feedback events | More than 1 point above the prod arm |
| Escalation to a human | Conversation outcomes | More than 2 points above the prod arm |
| p95 time to first token | Telemetry | More than 20% above the prod arm |
| Cost per resolved conversation | Token metrics and outcomes | More than 15% above the prod arm |
| Parser and contract errors | Application logs | Any increase over the prod arm |

Model canaries also need **longer stages** than code canaries. A code regression usually shows up in error rates within minutes. A model regression shows up in quality, which you only see once enough conversations have been sampled and scored. FinPulse's stages are 1%, 5%, 25%, 50% and 100%, each with a minimum of 24 hours **and** 500 scored conversations, whichever comes later.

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

*Promotion moves an alias. Rollback moves it back. Nothing is redeployed in either direction.*

**A real-life worked example: why "whichever comes later" matters.** Suppose Pulse Assist handles 20,000 conversations a day (illustrative). At the 1% stage the canary sees about 200 a day, so 500 scored conversations take two and a half days, not 24 hours. At 5% it's about 1,000 a day, and the 24-hour minimum is the binding rule. Small stages are slow because the evidence is thin, not because the process is cautious for its own sake.

**Edge cases and exceptions:**

- **Small slices hide.** At 1%, a language spoken by 2% of customers contributes about four canary conversations a day. Check per-slice counts before promotion, or a regression in that slice waits for 100%.
- **Stable buckets grow cleanly.** Because a customer is in the canary when their bucket is below the share, raising the share keeps earlier canary customers in it. Rolling back moves all of them at once, mid-conversation if you let it (see rollback).

### Rollback: what you actually roll back

**In plain English:** rollback means pointing the alias back at the previous version, which only works if that version can still run.

**The everyday analogy:** a theatre understudy, in costume and warmed up every night, so the show goes on within minutes if the lead falls ill. An understudy who went home at the interval isn't a plan.

On Thursday of month 4, "roll back" stalled because nobody could say what to roll back *to*. With a registry, rollback is one action: **point the alias at the previous version.** The hosts refresh within 60 seconds, and every new conversation uses the old bundle.

That only works if the previous version can still run. FinPulse's rollback readiness rules:

- **Keep the rollback target warm.** The previous version's model deployment stays deployed, with quota, for 90 days after a promotion. Deleting it to tidy up turns a 60-second rollback into a day of quota requests.
- **Check its retirement date.** If the previous model version retires inside the rollback window, the rollback target is a fiction. The deprecation calendar shows this before promotion, not during an incident.
- **Roll back the right layer.** A bad bundle is an alias flip. A bad **index refresh** is a retrieval index alias flip, which is a different alias. A bad **code** release is a normal deployment rollback. The traces tell you which: every span carries `pulse.config.version`, the index alias and the build version.
- **Remediate, don't just revert.** Rolling back stops new harm. It doesn't fix the 4,100 fee answers that went out without a disclosure in month 4. Prashant's team uses the versioned traces to find exactly those conversations and follow up with each customer.
- **Rehearse it.** FinPulse runs a rollback drill monthly: move `prod` back one version in a test environment and time it. The target is under five minutes from decision to all hosts on the old version.

> **Boundary check:** an alias flip changes *new* turns, not conversations already under way. A customer mid-way through a dispute conversation may get turn 3 from `3.5.0` and turn 4 from `3.4.1`, with different citation formats. If that matters, pin each conversation to the version it started on, and let only new conversations follow the alias.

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

*Each step buys stronger evidence at the cost of more exposure. A big-bang release buys the least evidence for the most exposure, which is what month 4 was.*

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Every customer-facing LLM application.** The registry, pinning and the CI gate are the minimum. They cost little next to one week like month 4.
- **Any regulated or contractual output.** Fee disclosures, credit decisions and anything a regulator might ask about need "what was live when, and what evidence approved it?" answerable from the registry.
- **Model migrations.** Retirement dates force them; the gate, shadow and canary make them routine.
- **Teams where non-engineers change prompts.** Customer success, compliance and product owners will want to tweak wording. A registry with a gate lets them, safely.

### When NOT to use it

- **Don't run an expensive synchronous judge on every live request** as a "gate". Gates belong in CI and in sampled, asynchronous online evaluation. The synchronous path gets cheap deterministic guards and content filters.
- **Don't canary a PATCH that passed an equivalence check.** If the bundle is non-inferior within a tight margin on the full suite, a staged canary adds days for little evidence. Ship it, and watch the online metrics.
- **Don't A/B test safety.** If you need an experiment to find out whether a version is safe, it isn't ready for customers.
- **Don't version-lock throwaway prototypes.** A hackathon notebook doesn't need a registry. The moment a real customer sees its output, it does.
- **Don't shadow write actions.** Shadow agents run tools in dry-run mode, always.

### Hard boundaries and limitations

- **Pinning delays change; it doesn't prevent it.** Retirement dates end every pin. The calendar is part of pinning.
- **The baseline moves with the suite and the judge.** Change either and old and new scores aren't comparable. Rebaseline deliberately, and never compare results across suite or judge versions.
- **Offline gates can't see the future.** The golden set covers yesterday's questions. Shadow, canary and nightly runs on the production alias cover today's.
- **Statistical power is finite.** With 600 cases, you can't reliably detect a 0.5-point change in pass rate. Know your margin, and don't claim more precision than the sample gives you.
- **Provider-side changes can still happen.** Even pinned versions can shift subtly with backend changes. The nightly run against the unchanged production alias is how you notice.
- **Aliases are a security boundary.** Whoever can move `prod` can change what every customer sees. Protect alias changes with environment approvals, the same as a production deployment.

> **Mini-challenge:** compliance wants a new sentence added to every fee answer by Friday. It's a prompt change. Kedar proposes skipping shadow and canary "because it's urgent". What's the fastest *safe* path?
>
> <details><summary>Answer</summary>
>
> Version it honestly (MINOR: behaviour is meant to change), run the full gate with the baseline comparison, and add a deterministic check that the sentence appears in fee answers. If the gate passes and nothing else moved, a short canary with tight guards is enough; shadow adds little when the change is a known sentence. What you never skip is the gate: urgency is how month 4's Wednesday happened.
>
> </details>

## Metrics, datasets and thresholds

### The absolute gate

**In plain English:** five pass marks every candidate must clear on its own, whatever production scores.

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

> **Boundary check:** a fleet mean can pass while one slice fails badly. 600 cases averaging 4.2 can hide 40 non-English fee questions averaging 3.1. Report the gate per slice as well, and decide which slices are gated on their own.

### The baseline comparison: paired non-inferiority on pass rate

**In plain English:** count the cases the candidate broke and the cases it fixed, and ask whether the data rule out a loss bigger than 2 points.

Compare each case's pass/fail between the baseline (production alias) and the candidate:

```text
b = cases the baseline passes, the candidate fails (broken)
c = cases the baseline fails, the candidate passes (fixed)
N = cases

D        = (c - b) / N    paired difference (Delta)
SE(D)    = sqrt( b + c - (b - c)^2 / N ) / N
Lower95  = D - 1.645 x SE(D)   one-sided 95% lower bound
Gate     : Lower95 > -m, with margin m = 0.02 (2 points)
```

**Worked example 1, the month-4 upgrade replayed:** the baseline passes 552 of 600 (92.0%); the auto-upgraded model passes 384 (64.0%). It fails the absolute gate long before any statistics are needed. That's the easy case.

**Worked example 2, the subtle one:** a candidate passes 540 of 600 (90.0%), against the baseline's 552 (92.0%). It **clears** the absolute 90% gate. The paired counts are b = 30 and c = 18.

- Δ = (18 − 30) / 600 = **−0.020**, a 2.0-point drop.
- SE(Δ) = √(48 − 144 / 600) / 600 = √47.76 / 600 = 6.911 / 600 = **0.0115**.
- Lower95 = −0.020 − 1.645 × 0.0115 = **−0.039**.
- −0.039 is below −0.02, so the gate **fails**: the data can't show the candidate is within 2 points of production.

For contrast, the classic McNemar exact test on the same b and c gives a two-sided p-value of about **0.11**, "not significantly worse". That's the trap. "We couldn't prove it's worse" isn't "it's not worse". The non-inferiority framing puts the burden of proof on the candidate.

**Edge cases and exceptions:**

- **Nothing changed.** If b = c = 0, the standard error is zero and Δ is zero, so the gate passes. That's right for a true no-op, but check the candidate really ran: identical results can also mean it was served from a cache.
- **Several checks at once.** The gate runs seven checks, each at 95%. Some false failures across many pull requests are expected; the A/A test tells you how often.

### The baseline comparison: paired bootstrap on mean scores

For the Groundedness and Relevance means, the per-case scores aren't pass/fail, so FinPulse uses a **paired bootstrap**:

**In plain English:** take the 600 per-case score differences, draw 600 at random with replacement, average them, and do that 2,000 times. The spread of those averages shows how much the mean difference could move by chance. It's like pulling names from a hat and putting each one back before the next draw.

```text
d_i     = candidate score_i - baseline score_i, per case i
Repeat 2,000 times: resample the 600 values of d with
  replacement and take the mean
Lower95 = 5th percentile of the 2,000 resampled means
Gate    : Lower95 > -0.10
```

**Worked (illustrative):** for the candidate in example 2, the mean of d for Groundedness is −0.04, and the 5th percentile of the bootstrap means is −0.09. That's above −0.10, so the Groundedness mean comparison **passes**, while the pass-rate comparison fails. The candidate's answers are roughly as grounded on average, but more of them have slipped from 4 to 3. Lata's annotators find the slipped cases are mostly multi-condition fee policies, where the candidate now drops one condition. That's an actionable finding, and the gate's job is to force someone to find it.

> **Boundary check:** the bootstrap treats cases as independent. Ten cases built from the same fee document tend to pass or fail together, so the real uncertainty is wider than the bootstrap says. If the suite has big clusters, resample by document instead of by case.

### Flakiness: the A/A noise floor and repeats

```text
Flip rate = cases whose pass/fail differs between two
            runs of the same version / N
```

**In plain English:** run the same version twice and count how often a case changes its verdict by chance. Every margin must sit above that number.

**Worked (illustrative):** FinPulse's A/A test runs `pulse-assist@3.4.1` twice on all 600 cases; 21 cases flip, so the single-run flip rate = 21 / 600 = **3.5%**. Under the adaptive-repeat rule (median of three for the borderline cases), the flip rate falls to about **1.2%**. The 2-point non-inferiority margin sits safely above the 1.2% noise floor. With single runs, it wouldn't: random flips alone would produce false failures.

**Adaptive repeats, worked:** 600 first runs; about 90 cases (15%) are borderline or disagree with the baseline, and each gets two more runs, so 600 + 180 = **780 runs**, against 1,800 for blanket triple runs.

> **Boundary check:** an A/A flip rate is measured on today's version. A candidate that produces more borderline answers will flip more than the baseline did, so watch how many cases each run sends for repeats; a jump is itself a signal.

### The cost of evaluation in CI

```text
Cost per case-run
  = app input tokens x input price
  + app output tokens x output price
  + evaluators x ( judge input tokens x input price
                 + judge output tokens x output price )
Cost per suite run = case-runs x cost per case-run
```

**Worked, with illustrative prices** of $2.00 per million input tokens and $8.00 per million output tokens for both the application model and the judge (real prices vary by model and deployment type; check the current price list):

- Application: 6,000 input and 400 output tokens per case-run is $0.0120 + $0.0032.
- Two judge evaluators (Groundedness and Relevance), each 2,500 input and 150 output tokens, is $0.0100 + $0.0024.
- Cost per case-run = **$0.0276**. (Content Safety and deterministic checks are billed separately or not at all; leave them out of this sum.)

| Run | Case-runs | Cost |
|---|---|---|
| Smoke (150 cases, 1 run) | 150 | $4.14 |
| Full with adaptive repeats | 780 | $21.53 |
| Full with 3 repeats (nightly) | 1,800 | $49.68 |

**Weekly at FinPulse:** 60 pull request pushes touching AI config × $4.14 = $248; 15 merges × $21.53 = $323; 7 nightly runs × $49.68 = $348. Total: about **$919 a week**, or roughly **$3,980 a month**. The naive alternative, a full three-repeat run on every pull request push, is 60 × $49.68 = **$2,981 a week**, more than three times as much, for no extra protection.

### A/B test sample size

**In plain English:** before an A/B test starts, work out how many conversations it needs to see the lift you care about. Too few, and a real improvement looks like noise.

For a two-arm test on a rate (two-sided α = 0.05, power 0.80):

```text
n per arm = (z_a/2 + z_b)^2 x ( p1(1 - p1) + p2(1 - p2) )
            / (p2 - p1)^2
          = (1.96 + 0.84)^2 x ( p1(1 - p1) + p2(1 - p2) )
            / d^2
```

**Worked:** the self-service resolution rate is 68%, and FinPulse wants to detect a lift to 71% (d = 0.03):

n = 7.84 × (0.68 × 0.32 + 0.71 × 0.29) / 0.0009 = 7.84 × 0.4235 / 0.0009 ≈ **3,689 conversations per arm**.

At about 2,000 eligible conversations a day split evenly, that's roughly four days, which FinPulse rounds up to a full week to cover weekday and weekend patterns.

> **Boundary check:** the formula assumes every conversation is independent. A customer with five conversations in the test counts five times but isn't five independent votes, so with repeat customers you need more than 3,689 per arm. Analyse by customer, the unit you randomised, or widen the sample.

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

The tolerances are the ones in the canary table above. The "two consecutive evaluations" rule for quality metrics stops a single noisy hourly sample from triggering a rollback; safety metrics get no such grace.

**A real-life worked example (illustrative):** at the 5% stage, the canary's thumbs-down rate is 4.6% against prod's 3.4%, a 1.2-point gap, above the 1-point tolerance. That's one breach. The next hourly evaluation shows 4.5% against 3.5%, exactly 1.0 points, not *more than* 1, so no second breach and no rollback, but the stage clock doesn't advance either until the guards hold. One confirmed safety defect in the same hour would have rolled back immediately.

> **Mini-challenge:** a candidate breaks b = 20 and fixes c = 26 of 600 cases. Does it pass the 2-point non-inferiority gate?
>
> <details><summary>Answer</summary>
>
> Δ = (26 − 20) / 600 = +0.010. SE = √(46 − 36 / 600) / 600 = √45.94 / 600 = 6.778 / 600 = 0.0113. Lower95 = 0.010 − 1.645 × 0.0113 = −0.0086. That's above −0.02, so it passes: the data are consistent with a 1-point improvement and rule out a loss bigger than about 0.9 points.
>
> </details>

### The release evidence record

**In plain English:** one page per promotion that says what shipped, what evidence approved it, who approved it and how to undo it.

Every promotion writes one record to the registry, which is what Prashant hands to an auditor:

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
| Approvals | Vasudha Pendse (engineering), Prashant Dhamdhere (compliance) |
| Rollback target | `3.4.1`, model deployment kept warm until 90 days after promotion |

> **Boundary check:** the record proves what was approved, not that the approval was wise. An auditor will read it alongside the alias history; if the two disagree (a version in production with no record), the record is the first thing that loses credibility.

## Azure and code implementation

The implementation has six parts: the bundle manifest, publishing to the registry, the gate script, the two pipelines, the runtime that loads pinned versions and routes canary traffic, and the gateway policy that caps evaluation spend and labels token metrics by version. Pipelines authenticate with **workload identity federation**; runtime services use **managed identity**. No keys anywhere.

> 🔗 **Deep dive:** federated credentials for GitHub Actions and Azure Pipelines are set up in [workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) in the Security track, and the general CI/CD conveyor belt is in [CI/CD: the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt).

### 1. The bundle manifest

Each application has a folder in Git, `ai-config/pulse-assist/`, holding the prompt files and one manifest. The manifest is the bundle's table of contents; the publish step hashes every file it lists.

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

The publish step validates the manifest, hashes every file, refuses to overwrite an existing version and records the evaluation evidence beside the bundle. It runs only after the full gate passes, under the pipeline's federated identity, which holds a data-plane write role on the registry container and nothing else.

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

`overwrite=False` stops accidental overwrites from this script; the container's immutability policy stops deliberate ones. Configure that policy in IaC (Blob immutable storage options vary — check the current docs).

### 3. Python: the gate

The gate reads per-case, per-repeat results for the candidate and the baseline, applies the absolute thresholds, runs the paired non-inferiority test and the paired bootstrap, writes a Markdown summary and a JUnit file, and exits non-zero on failure. It uses only the standard library, so CI doesn't need a statistics stack.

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

The detail column always reports **b** and **c**, not just the verdict. "30 cases broke and 18 were fixed" tells the author where to look; "FAIL" doesn't.

The `case_coverage` check is there because the comparison runs on the cases both sides have. Without it, a candidate that crashes on the 40 hardest cases is judged on the 560 easy ones and can pass.

> **Try this yourself:** generate a fake baseline and candidate with 600 cases each, where the candidate breaks 30 and fixes 18 of the baseline's outcomes. Check that the gate prints delta −0.020, lower95 about −0.039 and McNemar p about 0.11, and fails. Then change the margin to 0.05 and watch it pass. That's how much the margin matters.

### 4. GitHub Actions: the full workflow

FinPulse's main repository is on GitHub. The workflow runs the smoke tier on pull requests, the full tier on merges, and the deep tier nightly. It logs in to Azure with OIDC through a federated credential bound to the `ai-eval` environment, and publishes from a separate job bound to the protected `ai-registry` environment.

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

Three details carry most of the safety:

- **No `continue-on-error`** anywhere near the gate. The summary and comment steps use `if: always()` so authors see *why* it failed, but the job still fails.
- **Two identities.** The evaluation job's identity can call models through the gateway and read the baseline cache. Only the `ai-registry` environment's identity can write to the registry, and that environment has required reviewers.
- **Moving an alias isn't in this workflow.** Publishing makes a version *available*. The release pipeline moves `canary` and `prod`, with its own approvals.

### 5. Azure Pipelines: the same gate

FinPulse's data team keeps its summarisation bundles in Azure Repos, so the same gate runs in Azure Pipelines. The service connections use workload identity federation, and the `ai-registry` environment carries approvals and checks.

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

The JUnit file turns each gate check into a test result, so a failed `pass_rate_vs_baseline` shows up in the pipeline's **Tests** tab with its b, c and lower bound in the failure message. In deployment jobs, pipeline artefacts download into `$(Pipeline.Workspace)` automatically. The `Build.Reason` values and template-expression behaviour are documented in the Azure Pipelines predefined variables reference — check the current docs if you adapt the conditions.

### 6. C#: load a pinned version at runtime

Pulse Assist's .NET host never names a version in its own configuration. It reads the alias from Azure App Configuration, downloads that version from the registry, **verifies the hash** and swaps it in. A background refresh picks up alias moves within 60 seconds. Every span is tagged with the version, which is exactly what Thursday of month 4 was missing.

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

If a refresh fails (registry unreachable, hash mismatch), the host **keeps serving the version it has** and logs an error. It never falls back to "whatever is in the deployment", which is how month 4 started.

### 7. C#: canary routing and shadow dispatch

Customers are assigned to an arm by a **stable hash** of their customer ID, so they stay in the same arm across messages and across hosts. .NET's `string.GetHashCode()` is randomised per process, so it can't be used for this; a SHA-256 prefix can. Shadow copies go onto a bounded channel and run in the background with chapter 5's dry-run tool facade.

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

`TryWrite` on a bounded channel drops shadow work under load instead of slowing customers down. Shadow is evidence, not a service, so it's always the first thing to shed. Changing the `salt` reshuffles assignments, which you want between experiments and never during one.

> **Mini-challenge:** the router buckets the *customer* ID for the canary but the *conversation* ID for shadow. Why not the same ID for both?
>
> <details><summary>Answer</summary>
>
> Canary assignment must be sticky per customer, so one person doesn't bounce between versions from message to message. Shadow has no customer-visible effect, so sampling by conversation spreads the 10% across many more customers and gives a more representative sample. Using different salts also stops the shadow sample and the canary arm from lining up by accident.
>
> </details>

### 8. APIM: cap evaluation spend, and label tokens by version

All model calls, from production hosts and from CI, go through `apim-finpulse`. Two policies do the work here. `llm-token-limit` gives the CI subscription a per-minute rate and a **daily token quota**: exceeding the per-minute rate returns 429, exceeding the quota returns 403. `llm-emit-token-metric` emits token counts with custom dimensions (up to five), so cost per version and per arm is a chart, not a spreadsheet. Attribute names follow the policy reference; the expressions are **shape only — check the current docs**.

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

The quota numbers are FinPulse's own: about 60 million tokens a day comfortably covers a nightly deep run plus a busy day of pull requests, and nothing beyond it. Size yours from the cost formula, not from a guess.

> 🔗 **Deep dive:** the gateway as a cost referee is in [API Management: the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee); per-tenant limits and the semantic cache are [Chapter 9](#llmops-finops).

### 9. KQL: compare canary and production arms

With every span tagged by arm and version, the canary comparison is a query. Table and column names depend on your exporter mapping, so this is **shape only — check your workspace schema**.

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

The online quality scores (Groundedness on sampled traffic) come from Foundry's continuous evaluation; join them on the conversation ID, or read them in the Foundry project `finpulse-prod`. The production telemetry design, including TTFT and drift, is [Chapter 7](#llmops-telemetry).

### Production checklist

- [ ] Every prompt, model pin, setting, tool schema, retrieval setting and guardrail lives in one **bundle** with a manifest, in Git.
- [ ] Published bundles are **immutable**: content-hashed, write-once storage, `overwrite=False`, and the runtime verifies the hash.
- [ ] Versions follow **SemVer** for AI bundles: MAJOR for contract changes, MINOR for behaviour changes (including any model change), PATCH only with a passing equivalence check.
- [ ] Environments use **aliases**; moving `canary` or `prod` needs an approval and leaves an audit record.
- [ ] Every model deployment is **pinned** to an explicit version with auto-upgrade off.
- [ ] A **deprecation calendar** lists every model version and preview API in use, with migrations starting at least 90 days before retirement.
- [ ] Every pull request that touches AI configuration runs the **smoke gate**; every merge runs the **full gate**; the production alias is evaluated **nightly**.
- [ ] Gates enforce the absolute thresholds **and** a paired non-inferiority comparison with the production baseline.
- [ ] An **A/A test** measures the noise floor; margins sit above it; repeats are adaptive; there's no "re-run until green" and no `continue-on-error`.
- [ ] CI evaluation goes through `apim-finpulse` with a **daily token quota**; the monthly eval cost is known and reviewed.
- [ ] Shadow runs on a sample, with **dry-run tools**, and its outputs are treated as production data.
- [ ] A/B tests assign by customer, are sized in advance and run only between gated versions.
- [ ] Model canaries have per-stage minimums (24 hours and 500 scored conversations) and automatic rollback on guard breaches.
- [ ] Rollback is an alias flip, rehearsed monthly, with the target's model deployment kept warm and its retirement date checked.
- [ ] Every span carries `pulse.config.version` and the release arm.

## War stories

> **War story:** *The rollback target that had retired.* A team promoted a new model version and kept the old deployment "for rollback". Three weeks later, a quality regression surfaced in one language. They flipped the alias back and every request failed: the old model version had passed its retirement date the week before, and the deployment had been upgraded under them. **Lesson:** a rollback target is only real if it can still run. Put retirement dates next to rollback windows, and never promote when the target retires inside the window.

> **War story:** *The gate that cried wolf.* A team's evaluation gate ran each case once, with a 1-point regression margin. Their A/A noise turned out to be about 3%, so roughly one pull request in four failed for no reason. Engineers learned to click "re-run". Then someone made the step `continue-on-error: true` "until we fix the flakiness". Two months later, a retrieval change that cut groundedness by six points sailed through with a yellow warning nobody read. **Lesson:** measure the noise first, then set margins and repeats to beat it. A gate people don't trust is worse than none, because it looks like protection.

> **War story:** *Two changes, one week.* A public example of the pattern in this chapter's crisis is the research on model drift: when researchers compared the same hosted model's behaviour a few months apart, some task accuracies changed substantially without any change on the user's side (Chen, Zaharia and Zou, 2023). Teams that had pinned nothing and baselined nothing couldn't tell drift from their own changes. **Lesson:** pin what you can, baseline nightly what you can't, and change one thing at a time.

## Interview corner

**Q1. A model upgrade silently broke 30% of answers. What do you put in place so it can't happen again?**

Four things. Pin every deployment to an explicit model version with auto-upgrade off, and keep a deprecation calendar so retirements become planned migrations, not surprises. Make the whole configuration bundle (prompt, model pin, settings, tools, retrieval, guardrails) an immutable, versioned artefact in a registry, with aliases for environments, so "what was live when" is answerable and rollback is an alias flip. Put an evaluation gate in CI that runs on every bundle change, with absolute thresholds and a paired comparison against production. And run the suite nightly against the unchanged production alias, so provider-side drift shows up as an alert, not a complaint.

**Q2. Your candidate passes 90% against a 90% threshold, and production passes 92%. Ship it?**

Not on that evidence. The absolute threshold says it's acceptable; it doesn't say it's not worse. I compare the two on the same cases: count the cases it broke and the cases it fixed, and compute a one-sided lower bound on the paired difference. With 30 broken and 18 fixed out of 600, the difference is −2 points and the lower bound is about −3.9, beyond a 2-point non-inferiority margin, so the gate fails. McNemar's p of 0.11 would say "not significantly worse", which is the wrong question: the burden of proof belongs on the change.

**Q3. Your evaluation gate is flaky. What do you do?**

Measure it first: run production against itself twice (an A/A test) and count flips. That's the noise floor. Then set the regression margin above it, and add adaptive repeats: rerun only the borderline cases and those that disagree with the baseline, and take medians and majorities. Pin the judge model and version, lower its temperature where the model allows it, and make the gate decide once per commit. What I don't do is make it advisory or allow re-runs until green; both turn the gate into decoration.

**Q4. How is a canary for a new foundation model different from a canary for a code change?**

The mechanics are the same: a stable split, stages and an automatic rollback. What differs is what you watch and how long you wait. A code regression shows up in error rates within minutes; a model regression shows up in quality, so the guards are online groundedness, safety defects, thumbs-down and escalation rates, cost per resolved conversation and time to first token, measured against the prod arm. Stages need a minimum of time *and* scored conversations. And the model change may change the API too: GPT-6.2 models accept function tools only on the Responses API, so the canary is often also an API migration.

**Q5. What does it cost to run evaluation in CI, and how do you keep it sane?**

It's cases × repeats × (application tokens + judge tokens × evaluators) × price. At illustrative prices, FinPulse's full three-repeat run is about $50 and a smoke run about $4. Running the full suite on every push would be about $3,000 a week; tiers, path filters, cached baselines and adaptive repeats bring it to about $920. I also cap it: CI calls models through the gateway with a daily token quota, so a runaway evaluation fails with a 403 instead of becoming the next big bill.

## Check your understanding

1. Nobody deployed anything, and answers changed overnight. Name the most likely cause and the control that prevents it.

<details><summary>Answer</summary>

An unpinned model deployment auto-upgraded. Pin the version with auto-upgrade off, keep the deprecation calendar, and run the suite nightly against the production alias.

</details>

2. A "typo fix" fails the equivalence check. What does that tell you?

<details><summary>Answer</summary>

The PATCH claim was wrong: the change alters behaviour. Re-version it as MINOR and evaluate it as a behaviour change.

</details>

3. Why is McNemar's p = 0.11 not enough to ship?

<details><summary>Answer</summary>

It says "not proven worse", not "not worse". The non-inferiority bound (−3.9 points against a 2-point margin) shows the data can't rule out a meaningful regression.

</details>

4. Shadow or A/B test: which would you use to learn whether a friendlier tone reduces escalations?

<details><summary>Answer</summary>

A/B test. Escalation depends on customers seeing the answer, which shadow never allows. Both arms must pass the gate first.

</details>

5. What happens to a rollback if the previous version's model retired last week?

<details><summary>Answer</summary>

It fails: the target can't run. Check the target's retirement date before promotion, never during an incident.

</details>

## Key takeaways

1. **The behaviour is a bundle.** Prompt, model version, settings, tools, retrieval and guardrails change answers. Version them together.
2. **Immutable versions, mutable aliases.** `pulse-assist@3.4.1` never changes; environments point at versions through audited aliases, and rollback is an alias flip.
3. **SemVer is a claim the gate tests.** Any model change is at least MINOR, and a PATCH has to prove it's behaviour-neutral.
4. **Pin models, and keep the calendar.** Pinning without retirement dates is a time bomb; the o-series retired on 2026-11-19.
5. **Gate on thresholds and on the baseline.** Groundedness ≥ 4.0, a pass rate of at least 90%, Relevance ≥ 4.0, safety defects at 0% and ASR < 2%, plus paired non-inferiority against production.
6. **Beat the noise, don't hide it.** A/A tests, margins above the noise floor and adaptive repeats; never advisory gates.
7. **Evaluation has a budget.** Tiers, path filters, cached baselines and a gateway quota keep it at about $4,000 a month instead of $13,000.
8. **Shadow, A/B and canary answer different questions.** Shadow compares safely, A/B measures business outcomes, and canary proves a new model on real traffic with automatic rollback.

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
