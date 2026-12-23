---
title: Forty minutes for one changed word
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: net-azure-devops, services-deployments
summary: Make a slow pipeline fast with parallel jobs and a cache that works, without stopping the runs of other people.
---

## Story

Vivek corrects one word in a message. The pipeline needs 40 minutes to say "green". People start to put many changes into one big pull request, because waiting costs so much. Vivek looks at the times. Each of the three jobs waits for the one before it. Each job loads all packages again for 6 minutes. There is a cache, but its key has never changed, so it still holds the packages of the very first run. And there is a new complaint. Since somebody added "cancel old runs", Pooja's run stops each time when Vivek pushes his own branch.

## Your task

The comments show the minutes of each step. Loading the packages takes 6 minutes, and only 1 minute with a good cache.

1. `unit` and `api` run at the same time. `package` still waits for both.
2. Change the key of the cache. It must change when a file `packages.lock.json` changes.
3. A new push stops only the old run of the **same** branch or pull request.
4. A run on `main` is never stopped in the middle.
5. The whole pipeline needs at most 20 minutes.

## Starter

```yaml
name: catalog

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

# Work here: whose runs are stopped?
concurrency:
  group: catalog
  cancel-in-progress: true

jobs:
  unit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/cache@v4
        with:
          path: ~/.nuget/packages
          key: nuget-packages
      - run: dotnet restore --locked-mode    # 6 minutes, or 1 with a good cache
      - run: dotnet test tests/Unit          # 8 minutes

  api:
    needs: unit
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/cache@v4
        with:
          path: ~/.nuget/packages
          key: nuget-packages
      - run: dotnet restore --locked-mode    # 6 minutes, or 1 with a good cache
      - run: dotnet test tests/Api           # 12 minutes

  package:
    needs: api
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/cache@v4
        with:
          path: ~/.nuget/packages
          key: nuget-packages
      - run: dotnet restore --locked-mode    # 6 minutes, or 1 with a good cache
      - run: dotnet publish src/Catalog      # 2 minutes
```

## Check

```js
const jobs = doc.jobs || {};
const before = (n) => [].concat(jobs[n]?.needs || []);
const waits = (n, seen = []) => before(n).flatMap((x) => (seen.includes(x) ? [] : [x, ...waits(x, [...seen, x])]));
const LOCK = /hashFiles\([^)]*packages\.lock\.json[^)]*\)/;
// Does this step bring the right packages back?
const goodCache = (s) => (/^actions\/cache(\/restore)?@/.exec(s.uses || "") && /\.nuget\/packages/.exec(String(s.with?.path)) && LOCK.exec(String(s.with?.key)))
  || (/^actions\/setup-dotnet@/.exec(s.uses || "") && String(s.with?.cache) === "true" && /packages\.lock\.json/.exec(String(s.with?.["cache-dependency-path"] ?? "packages.lock.json")));
const WORK = [[/dotnet test .*Unit/, 8], [/dotnet test .*Api/, 12], [/dotnet publish/, 2]];
const own = (n) => {
  let cached = false, sum = 0;
  for (const s of jobs[n]?.steps || []) {
    if (goodCache(s)) cached = true;
    if (/dotnet restore/.exec(s.run || "")) sum += cached ? 1 : 6;
    for (const [what, min] of WORK) if (what.exec(s.run || "")) sum += min;
  }
  return sum;
};
const end = (n, depth = 0) => (depth > 20 ? 999 : own(n) + Math.max(0, ...before(n).map((x) => end(x, depth + 1))));
const all = (what) => Object.values(jobs).flatMap((j) => j.steps || []).some((s) => what.exec(s.run || ""));
// Fill in the values of GitHub for one run
const RUNS = {
  vivek: { "github.workflow": "catalog", "github.event_name": "pull_request", "github.ref": "refs/pull/7/merge", "github.ref_name": "7/merge", "github.head_ref": "fix-word", "github.event.pull_request.number": "7", "github.run_id": "101", "github.sha": "a101" },
  vivekAgain: { "github.workflow": "catalog", "github.event_name": "pull_request", "github.ref": "refs/pull/7/merge", "github.ref_name": "7/merge", "github.head_ref": "fix-word", "github.event.pull_request.number": "7", "github.run_id": "102", "github.sha": "a102" },
  pooja: { "github.workflow": "catalog", "github.event_name": "pull_request", "github.ref": "refs/pull/8/merge", "github.ref_name": "8/merge", "github.head_ref": "new-page", "github.event.pull_request.number": "8", "github.run_id": "103", "github.sha": "a103" },
  main: { "github.workflow": "catalog", "github.event_name": "push", "github.ref": "refs/heads/main", "github.ref_name": "main", "github.head_ref": "", "github.event.pull_request.number": "", "github.run_id": "104", "github.sha": "a104" },
  mainAgain: { "github.workflow": "catalog", "github.event_name": "push", "github.ref": "refs/heads/main", "github.ref_name": "main", "github.head_ref": "", "github.event.pull_request.number": "", "github.run_id": "105", "github.sha": "a105" },
};
const value = (e, run) => {
  const one = (x) => { x = x.trim(); if (/^'.*'$/.exec(x)) return x.slice(1, -1); if (x === "true" || x === "false") return x === "true"; if (x in run) return run[x]; throw new Error(`The check can't read this part: ${x}. Please write it in a simpler way.`); };
  const cmp = (x) => { const starts = /^\s*(!?)\s*startsWith\((.+),(.+)\)\s*$/.exec(x); if (starts) return String(one(starts[2])).startsWith(String(one(starts[3]))) !== Boolean(starts[1]); const m = /^(.+?)(==|!=)(.+)$/.exec(x); return m ? (one(m[1]) === one(m[3])) === (m[2] === "==") : one(x); };
  let last = "";
  for (const o of e.split("||")) { for (const a of o.split("&&")) { last = cmp(a); if (!last) break; } if (last) return last; }
  return last;
};
const conc = () => { const c = doc.concurrency; return typeof c === "string" ? { group: c } : c || {}; };
const fill = (v, run) => String(v ?? "").replace(/\$\{\{(.*?)\}\}/g, (_, e) => String(value(e, RUNS[run])));
const stops = (run) => fill(conc()["cancel-in-progress"], run) === "true";

test("The two test jobs run at the same time", () => {
  ok(jobs.unit && jobs.api, "The job unit or the job api is missing.");
  ok(!waits("api").includes("unit") && !waits("unit").includes("api"), "One test job still waits for the other.");
});

test("The package is built only after both test jobs", () => {
  const w = waits("package");
  ok(w.includes("unit") && w.includes("api"), `The job package waits only for: ${w.join(", ") || "nobody"}.`);
  ok(!/always\(\)|failure\(\)|cancelled\(\)/.exec(String(jobs.package?.if ?? "")), "The job package also runs after red tests.");
});

test("New packages give a new cache", () => {
  for (const n of ["unit", "api", "package"]) ok((jobs[n]?.steps || []).some(goodCache), `The cache of the job ${n} doesn't change when packages.lock.json changes.`);
});

test("The pipeline needs at most 20 minutes, with all its work", () => {
  for (const [what] of WORK) ok(all(what), "One of the steps for the tests or the package is missing.");
  const min = Math.max(0, ...Object.keys(jobs).map((n) => end(n)));
  ok(min <= 20, `The pipeline still needs ${min} minutes.`);
});

test("Vivek's push stops his own old run, but not Pooja's run", () => {
  const g = (r) => fill(conc().group, r);
  ok(g("vivek"), "The workflow has no group for its runs.");
  ok(g("vivek") !== g("pooja") && g("vivek") !== g("main"), "Runs of different branches are in the same group.");
  equal(g("vivekAgain"), g("vivek"), "Two runs of the same pull request are in different groups, so the old one never stops.");
  ok(stops("vivek"), "An old run of a pull request isn't stopped.");
});

test("A run on main is finished", () => {
  ok(!stops("mainAgain") || fill(conc().group, "main") !== fill(conc().group, "mainAgain"), "A new push to main stops the run before it in the middle.");
});
```

## Hint 1

Draw the three jobs with arrows. Which arrow has no good reason? The unit tests give nothing to the API tests.

## Hint 2

A cache is never changed after it is saved. Only a new key makes a new cache. So a part of the key must come from the content of the lock files.

## Hint 3

The key is `nuget-${{ hashFiles('**/packages.lock.json') }}`. The group is `catalog-${{ github.ref }}`. And `cancel-in-progress` can be a question: `${{ github.event_name == 'pull_request' }}`.

## Solution

```yaml
name: catalog

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: catalog-${{ github.ref }}      # one group for each branch or pull request
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}   # never on main

jobs:
  unit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/cache@v4
        with:
          path: ~/.nuget/packages
          key: nuget-${{ hashFiles('**/packages.lock.json') }}
      - run: dotnet restore --locked-mode
      - run: dotnet test tests/Unit

  api:                                  # waits for nobody
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/cache@v4
        with:
          path: ~/.nuget/packages
          key: nuget-${{ hashFiles('**/packages.lock.json') }}
      - run: dotnet restore --locked-mode
      - run: dotnet test tests/Api

  package:
    needs: [unit, api]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/cache@v4
        with:
          path: ~/.nuget/packages
          key: nuget-${{ hashFiles('**/packages.lock.json') }}
      - run: dotnet restore --locked-mode
      - run: dotnet publish src/Catalog
```

## Why it works

The time of a pipeline is the time of its longest chain, not the sum of all jobs. Here it is `api` (13 minutes) and then `package` (3). To save more, look only at this chain. Faster unit tests change nothing now.

The old cache looked fine: "cache restored" was in every log. But a cache with a fixed key can never get new packages. The hash of the lock files solves this.

Stopping old runs saves time on a pull request, where only the newest code counts. On `main` it is dangerous. A deploy that stops in the middle can leave half of the work done.

Parallel jobs have a price: the same machine time, or a little more. You buy waiting time of people with it.

## Try next

The API tests need 12 minutes, and they are now the longest part. Think about a `matrix` that splits them into three groups. What does the pipeline need then, and which part becomes the longest?
