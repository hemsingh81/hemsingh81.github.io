---
title: The spell checker that could see the token
kind: yaml
topic: Security
level: Medium
minutes: 25
read: sec-devsecops, net-azure-devops
summary: Take away the rights and the token that foreign code in a pipeline doesn't need.
---

## Story

Pooja's team builds a small library for buttons and publishes it for all teams. People outside the team can send pull requests. One job checks each pull request: a spell checker from the internet, then the tests. Shweta from security reads the file and gets worried. The token for publishing is set at the top, so every step can see it, also the spell checker. Its version is `main`, so its owner can change the code tomorrow, and the pipeline runs it without a question. And the event `pull_request_target` runs with the rights and secrets of the team, while the job loads the code of a stranger.

## Your task

1. A pull request starts the workflow with the normal event `pull_request`. The workflow still runs for `main`, too.
2. All jobs may only read the code.
3. Pin every action to a full commit number, the 40 signs in the comment. Shweta has read these versions.
4. Only the job `publish` gets `NPM_TOKEN`. It uses the environment `release`, where a person approves, and it runs only for `main`, after `check`.

## Starter

```yaml
# Commits that Shweta has read:
#   actions/checkout            de0fac2e4500dabe0009e67214ff5f5447ce83dd
#   actions/setup-node          48b55a011bda9f5d6aeb4c2d9c7362e8dae4041e
#   example-tools/spell-check   3f1c9a7e5b2d4860c1e7f9a3b5d6082e4c7a9b10
name: buttons

on:
  pull_request_target:
  push:
    branches: [main]

# Work here: who needs these rights, and who needs this token?
permissions: write-all

env:
  NPM_TOKEN: ${{ secrets.NPM_TOKEN }}

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          ref: ${{ github.event.pull_request.head.sha }}
      - uses: example-tools/spell-check@main
      - uses: actions/setup-node@v6
        with:
          node-version: 24
      - run: npm ci
      - run: npm test

  publish:
    needs: check
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 24
          registry-url: https://npm.example.com
      - run: npm ci
      - run: npm publish
        env:
          NODE_AUTH_TOKEN: ${{ env.NPM_TOKEN }}
```

## Check

```js
const jobs = doc.jobs || {};
const need = (n) => { ok(jobs[n], `The job ${n} is missing.`); return jobs[n]; };
const events = typeof doc.on === "string" ? [doc.on] : Array.isArray(doc.on) ? doc.on : Object.keys(doc.on || {});
const steps = () => Object.entries(jobs).flatMap(([n, j]) => (j.steps || []).map((s) => ({ job: n, ...s })));
// Secrets in a part of the file. GITHUB_TOKEN has only the rights of "permissions".
const secretsIn = (x) => [...JSON.stringify(x ?? null).matchAll(/secrets\.(\w+)|secrets\[/g)].map((m) => m[1] ?? "a secret").filter((s) => s !== "GITHUB_TOKEN");
const GOOD = { "actions/checkout": "de0fac2e4500dabe0009e67214ff5f5447ce83dd", "actions/setup-node": "48b55a011bda9f5d6aeb4c2d9c7362e8dae4041e", "example-tools/spell-check": "3f1c9a7e5b2d4860c1e7f9a3b5d6082e4c7a9b10" };

test("The code of a stranger runs without the rights of the team", () => {
  ok(!events.includes("pull_request_target"), "The event pull_request_target still gives the rights and the secrets of the team to the run.");
  ok(events.includes("pull_request"), "Pull requests aren't checked any more.");
  ok(events.includes("push"), "The workflow doesn't run for main any more.");
});

test("Every job may only read the code", () => {
  for (const n of Object.keys(jobs)) {
    const p = jobs[n].permissions ?? doc.permissions;
    ok(p != null, `Nobody says which rights the job ${n} has. Then a setting outside this file decides.`);
    ok(typeof p !== "string", `The job ${n} has a right for everything.`);
    equal(Object.keys(p).filter((k) => p[k] === "write"), [], `The job ${n} can write.`);
    equal(p.contents, "read", `The job ${n} must read the code. Its right for contents is wrong.`);
  }
});

test("Nobody can change an action without your knowledge", () => {
  const used = steps().filter((s) => s.uses && !s.uses.startsWith("./"));
  ok(used.length > 0, "The workflow uses no actions any more.");
  for (const s of used) {
    const [name, version] = s.uses.split("@");
    ok(!/^[0-9a-f]{7,39}$/.exec(version ?? ""), `The commit number of ${name} is too short. GitHub wants all 40 signs.`);
    ok(/^[0-9a-f]{40}$/.exec(version ?? ""), `${name} uses "${version}" in the job ${s.job}. Its owner can move this name to other code.`);
    ok(GOOD[name] === version, `Shweta hasn't read this commit of ${name}.`);
  }
});

test("The spell checker and the tests can't see the token", () => {
  equal(secretsIn(doc.env), [], "A secret at the top is visible for every step of every job.");
  equal(secretsIn(need("check")), [], "The job check still gets a secret.");
});

test("The check still does its work", () => {
  const c = need("check").steps || [];
  ok(c.some((s) => /spell-check@/.exec(s.uses || "")), "The spell checker is gone.");
  ok(c.some((s) => /npm (run )?test/.exec(s.run || "")), "The tests are gone.");
});

test("A person approves before the token is used, and only for main", () => {
  const p = need("publish"), e = p.environment;
  equal(typeof e === "string" ? e : e?.name, "release", "The environment of the job publish is wrong.");
  const c = String(p.if ?? "");
  ok(/github\.ref\s*==\s*'refs\/heads\/main'|github\.ref_name\s*==\s*'main'/.exec(c) && !c.includes("||"), "The job publish has no condition that allows only main.");
  ok([].concat(p.needs || []).includes("check"), "The job publish doesn't wait for check.");
  const pub = (p.steps || []).find((s) => /npm publish/.exec(s.run || ""));
  ok(pub, "Nobody publishes the library any more.");
  const token = String(pub.env?.NODE_AUTH_TOKEN ?? p.env?.NODE_AUTH_TOKEN ?? "");
  const from = /env\.(\w+)/.exec(token)?.[1];
  ok(/secrets\.NPM_TOKEN/.exec(from ? String(p.env?.[from] ?? "") : token), "The step npm publish doesn't get the token.");
});
```

## Hint 1

Ask for each step: who wrote this code, and what can it see? The spell checker and the tests of a pull request are code from other people. They need no token and no right to write.

## Hint 2

There are three changes near the top: the event, `permissions`, and the block `env`, which goes away. In the job `check`, the line with `ref` isn't needed for `pull_request`. One more change is in every line with `uses`.

## Hint 3

Write `- uses: actions/checkout@de0fac2e…` with all 40 signs. In `publish`, add `environment: release`, and give the token only to the last step: `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`.

## Solution

```yaml
name: buttons

on:
  pull_request:               # a pull request from a fork gets no secrets
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      # The commit decides. The version is only for people.
      - uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - uses: example-tools/spell-check@3f1c9a7e5b2d4860c1e7f9a3b5d6082e4c7a9b10
      - uses: actions/setup-node@48b55a011bda9f5d6aeb4c2d9c7362e8dae4041e # v6.4.0
        with:
          node-version: 24
      - run: npm ci
      - run: npm test

  publish:
    needs: check
    if: github.ref == 'refs/heads/main'
    environment: release      # waits for the approval
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - uses: actions/setup-node@48b55a011bda9f5d6aeb4c2d9c7362e8dae4041e # v6.4.0
        with:
          node-version: 24
          registry-url: https://npm.example.com
      - run: npm ci
      - run: npm publish
        env:                  # only this step sees the token
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

## Why it works

You can't read all the code that a pipeline runs. But you can decide what it can reach. When the spell checker turns bad one day, it finds no token and can change nothing.

A tag such as `v6` is only a name, and the owner can move it to other code. The number of a commit can't move. A tool such as Dependabot or Renovate suggests newer commits, so you still get repairs.

The word `environment` alone protects nothing. In the settings of the repository, add the people who approve, allow only `main`, and store `NPM_TOKEN` in this environment. If it stays a secret of the whole repository, any other workflow there can read it. Which plans have these rules can change, so check the current docs.

## Try next

Add a step that prints the title of the pull request. The title is a text from a stranger. Put it into `env` first and use the variable in `run`. Why is it unsafe to write the expression directly into the script?
