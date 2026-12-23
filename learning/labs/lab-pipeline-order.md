---
title: The pipeline that deployed before the tests
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: azs-observability-devops, sec-managed-identity, services-deployments
summary: Put build, test and deploy in the right order, wait for an approval, and give each job only the rights it needs.
---

## Story

On Thursday, a broken version of the payment service went to production. The tests had found the fault, and they were red. But the pipeline had deployed three minutes earlier. In GitHub Actions, all jobs start at the same time when nobody gives an order. Ritu reads the workflow and finds more. It also deploys from pull requests, so code that nobody has reviewed can reach production. Nobody has to approve. And every job has the right to change everything in the repository. The deploy job needs one special right, but the test job needs almost none. Ritu wants to repair all of this in one file.

## Your task

1. `test` runs only after `build`, and `deploy` runs only after `test`.
2. `deploy` uses the environment `production`. There, GitHub can wait for a person who approves.
3. `deploy` runs only for the branch `main`, never for a pull request. Build and test still run for pull requests.
4. Set the permissions for the workflow to `contents: read`. Only `deploy` also gets `id-token: write`, for the login to Azure without a password.

## Starter

```yaml
name: payments

on:
  push:
    branches: [main]
  pull_request:

# Work here: every job can change everything.
permissions: write-all

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet publish src/Payments -c Release -o out
      - uses: actions/upload-artifact@v4
        with:
          name: app
          path: out

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet test -c Release

  # Work here: this job doesn't wait for anything or anybody.
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: app
          path: out
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - uses: azure/webapps-deploy@v3
        with:
          app-name: payments-prod
          package: out
```

## Check

```js
const jobs = doc.jobs || {};
const need = (n) => { ok(jobs[n], `The job ${n} is missing.`); return jobs[n]; };
const waitsFor = (n) => { const d = [].concat(jobs[n]?.needs || []); return [...d, ...d.flatMap((x) => (x === n ? [] : waitsFor(x)))]; };
// A job with its own permissions doesn't take anything from the workflow
const rights = (n) => { const p = need(n).permissions ?? doc.permissions; ok(p != null, `Nobody says which permissions the job ${n} has.`); return p; };
const writes = (n) => { const p = rights(n); return typeof p === "string" ? (p === "write-all" ? ["everything"] : []) : Object.keys(p).filter((k) => p[k] === "write"); };

test("The tests run after the build", () => {
  need("test");
  ok(waitsFor("test").includes("build"), "The job test doesn't wait for build.");
});

test("Nothing is deployed before the tests are green", () => {
  need("deploy");
  ok(waitsFor("deploy").includes("test"), "The job deploy doesn't wait for test.");
  ok(!/always\(\)|failure\(\)|cancelled\(\)/.test(String(jobs.deploy.if ?? "")), "Your condition lets the deploy run after red tests too.");
});

test("The deploy uses the environment production, where a person can approve", () => {
  const e = need("deploy").environment;
  equal(typeof e === "string" ? e : e?.name, "production", "The environment of the job deploy is wrong.");
});

test("Only the branch main is deployed, and pull requests are still tested", () => {
  const c = String(need("deploy").if ?? "");
  ok(/github\.ref\s*==\s*'refs\/heads\/main'|github\.ref_name\s*==\s*'main'/.test(c) && !c.includes("||"), "The job deploy has no condition that allows only the branch main.");
  const on = doc.on;
  ok(on === "pull_request" || (Array.isArray(on) ? on.includes("pull_request") : on && "pull_request" in on), "Pull requests don't start the workflow any more.");
  for (const n of ["build", "test"]) ok(!need(n).if, `The job ${n} must also run for pull requests.`);
});

test("Build and test can only read", () => {
  for (const n of ["build", "test"]) {
    equal(writes(n), [], `The job ${n} can write.`);
    equal(rights(n).contents, "read", `The job ${n} must read the code. Its right for contents is wrong.`);
  }
});

test("The deploy has one extra right and no more", () => {
  equal(writes("deploy"), ["id-token"], "The rights to write of the job deploy are wrong.");
});
```

## Hint 1

One word on a job makes it wait for another job. When the first job fails, the second doesn't start. Look for `needs`.

## Hint 2

The job `deploy` gets four new things: `needs`, `if`, `environment` and `permissions`. All of them are at the same depth as `runs-on`.

## Hint 3

The condition is `if: github.ref == 'refs/heads/main'`. For the rights, write `contents: read` at the top. In the job write both `contents: read` and `id-token: write`, because a job with its own list gets nothing from the top.

## Solution

```yaml
name: payments

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read              # for every job that says nothing else

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet publish src/Payments -c Release -o out
      - uses: actions/upload-artifact@v4
        with:
          name: app
          path: out

  test:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet test -c Release

  deploy:
    needs: test               # red tests stop here
    if: github.ref == 'refs/heads/main'
    environment: production   # waits for the approval
    permissions:
      contents: read
      id-token: write         # login to Azure without a password
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: app
          path: out
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - uses: azure/webapps-deploy@v3
        with:
          app-name: payments-prod
          package: out
```

## Why it works

`needs` builds a chain, and a red job stops everything after it. The deploy takes the files that `build` made, so production gets exactly the build of this run.

The word `environment` alone doesn't stop anything. In the settings of the repository, add "required reviewers" to the environment `production`, and allow only the branch `main` there. Which plans have this can change, so check the current docs. `id-token: write` lets the job ask GitHub for a short-lived token, which Azure accepts in place of a stored password. In Azure, trust only this repository and this environment. With few rights, a bad package in the test job can do much less harm. For more safety, use the full commit number of an action and not only `v4`.

## Try next

Add `concurrency` to the job `deploy`, with a group name such as `production`. Then two deploys can't run at the same time. What should happen with the older one that still waits?
