---
title: The deploy without a password that was refused
kind: yaml
topic: Security
level: Hard
minutes: 30
read: net-azure-devops, sec-devsecops, sec-managed-identity
summary: Replace the stored Azure password of a pipeline with a short-lived token, and let Azure trust exactly one job.
---

## Story

The pipeline of the parcel service signs in to Azure with a password that is stored in GitHub. Nobody has changed it for two years. Sanjay from security wants it gone. GitHub can give each job a short-lived token, a signed paper that says who the job is. Azure compares this paper with its own note, the "federated credential", and lets the job in. A colleague has prepared the note for Azure. They wrote "the branch main", because only this branch is deployed. Ritu tries it in a copy of the workflow. Azure answers: no matching record for this subject. The branch is correct, and still Azure refuses.

## Your task

The file has two parts: the workflow, and the note for Azure. (A script of the platform team sends the note to Azure.)

1. `azure/login` uses `client-id`, `tenant-id` and `subscription-id`. No stored password any more.
2. The job `deploy` may ask GitHub for a token, and it may read the code. The job `test` gets no token.
3. The job `deploy` keeps its environment `production`, where a person approves.
4. The `subject` in the note must be exactly what GitHub writes for this job. This repository is from 2024, so its subject has only names in it, and no numbers.

## Starter

```yaml
name: parcels

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet test -c Release

  deploy:
    needs: test
    runs-on: ubuntu-latest
    environment: production
    # Work here: how does this job get its token?
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}
      - run: az deployment group create -g parcels-prod -f infra/main.bicep
---
# The note for Azure: which token may use the identity "parcels-deploy"?
# The repository is example-shop/parcels, made in 2024.
identity: parcels-deploy
federatedCredential:
  name: github-parcels
  issuer: https://token.actions.githubusercontent.com
  subject: repo:example-shop/parcels:ref:refs/heads/main
  audiences:
    - api://AzureADTokenExchange
```

## Check

```js
const flow = docs.find((d) => d.jobs) || {};
const note = docs.find((d) => d.federatedCredential)?.federatedCredential || {};
const jobs = flow.jobs || {};
const need = (n) => { ok(jobs[n], `The job ${n} is missing.`); return jobs[n]; };
// A job with its own permissions takes nothing from the top of the workflow
const right = (n, name) => { const p = need(n).permissions ?? flow.permissions; return typeof p === "string" ? (p === "write-all" ? "write" : p === "read-all" ? "read" : "none") : p?.[name] ?? "none"; };
const env = (n) => { const e = need(n).environment; return typeof e === "string" ? e : e?.name; };
const login = () => { const s = (need("deploy").steps || []).find((x) => /^azure\/login@/.exec(x.uses || "")); ok(s, "The job deploy doesn't use azure/login any more."); return s.with || {}; };

test("No stored password is used any more", () => {
  const w = login();
  ok(!w.creds, "azure/login still gets a stored password.");
  ok(!/secrets\.\w*(CREDENTIAL|PASSWORD|CLIENT_SECRET|_KEY)/i.exec(JSON.stringify(flow)), "The workflow still reads a stored password.");
});

test("The login says which identity it wants", () => {
  const w = login();
  for (const k of ["client-id", "tenant-id", "subscription-id"]) ok(String(w[k] ?? "").trim(), `azure/login has no ${k}.`);
});

test("Only the job deploy may ask for a token", () => {
  equal(right("deploy", "id-token"), "write", "The job deploy may not ask GitHub for a token.");
  ok(right("test", "id-token") !== "write", "The job test may ask for a token too. Every package that the tests load could use it.");
});

test("The job deploy can still read the code, and can change nothing", () => {
  equal(right("deploy", "contents"), "read", "The right of the job deploy for contents is wrong.");
  const p = need("deploy").permissions ?? flow.permissions;
  ok(typeof p !== "string", "The job deploy has a right for everything.");
  equal(Object.keys(p || {}).filter((k) => p[k] === "write"), ["id-token"], "The rights to write of the job deploy are wrong.");
});

test("A person still approves the deploy", () => {
  equal(env("deploy"), "production", "The environment of the job deploy is wrong.");
  ok([].concat(need("deploy").needs || []).includes("test"), "The job deploy doesn't wait for test.");
});

test("Azure trusts exactly the token of this job", () => {
  equal(note.issuer, "https://token.actions.githubusercontent.com", "The issuer in the note is wrong.");
  equal(note.audiences, ["api://AzureADTokenExchange"], "The audience in the note is wrong.");
  const s = String(note.subject ?? "");
  ok(!s.includes("*"), "The subject has a star. Azure compares this text letter by letter, so it fits no token.");
  // This is what GitHub writes into the token
  const token = "repo:example-shop/parcels:" + (env("deploy") ? "environment:" + env("deploy") : "ref:refs/heads/main");
  ok(s === token, `Azure refuses the login: no matching record for this subject. Your note says "${s}".`);
});
```

## Hint 1

The error speaks about the subject. This is one line of text in the token that says who the job is. Which facts about the job `deploy` could be in this line? The branch is one of them, but not the only one.

## Hint 2

A job without an environment has the branch in its subject. A job with an environment has the name of the environment there, **in place of** the branch.

## Hint 3

The subject is `repo:example-shop/parcels:environment:production`. The job needs its own `permissions` with `id-token: write`. This list replaces the one at the top, so write `contents: read` there again.

## Solution

```yaml
name: parcels

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: dotnet test -c Release

  deploy:
    needs: test
    runs-on: ubuntu-latest
    environment: production
    permissions:
      contents: read
      id-token: write         # may ask GitHub for a token
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:                 # three names, and none of them is a password
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: az deployment group create -g parcels-prod -f infra/main.bicep
---
identity: parcels-deploy
federatedCredential:
  name: github-parcels
  issuer: https://token.actions.githubusercontent.com
  # The job has an environment, so the environment is in the subject
  subject: repo:example-shop/parcels:environment:production
  audiences:
    - api://AzureADTokenExchange
```

## Why it works

There is no password to steal or to forget. The token lives only for a short time, and Azure accepts it only from this repository and this environment.

The environment in the subject is also safer than the branch. A job gets this subject only when it uses `production`, and there the approval waits. But the branch is no longer in the subject. So also allow only `main` in the settings of the environment.

Repositories made after 15 July 2026 also have numbers in the subject: `repo:example-shop@123/parcels@456:...`. So copy it from the error message of Azure. Give the identity only the roles that it needs. At the end, delete the old password in Azure too. If you delete it only in GitHub, it still works.

## Try next

Add a job `preview` that runs for pull requests and has no environment. Its subject ends with `:pull_request`. Would you let it use the same identity? What could a pull request that nobody has read do with it?
