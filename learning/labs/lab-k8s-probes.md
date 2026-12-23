---
title: The slow start that never ends
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: k8s-pod-lifecycle, k8s-interview-tier1
summary: Give each of the three health checks its own job, so that Kubernetes doesn't kill a pod that is only starting.
---

## Story

Suresh is on call. A new version of the price service is out, and the pods restart again and again. The service loads a large price list when it starts, and this takes up to 100 seconds. But Kubernetes asks "are you alive?" after 5 seconds, gets no answer three times, and kills the container. It starts again, and is killed again. Last month there was another problem with the same file. The database was slow for two minutes, the health page reported an error, and Kubernetes restarted all pods at once. A small problem became a big one. Suresh wants to repair both.

## Your task

The service has two pages. `/health/live` answers when the process works. `/health/ready` also checks the price list and the database.

1. Add a `startupProbe` on `/health/live` that gives the service at least 120 seconds to start, but not more than 300.
2. The `livenessProbe` must not depend on the database, and must accept at least 3 failures.
3. The `readinessProbe` must use the page that knows if the pod can do its work.

## Starter

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: prices
spec:
  replicas: 3
  selector:
    matchLabels:
      app: prices
  template:
    metadata:
      labels:
        app: prices
    spec:
      containers:
        - name: api
          image: registry.example.com/prices:2.0.0
          ports:
            - name: http
              containerPort: 8080
          # Work here. A failed liveness probe restarts the container.
          livenessProbe:
            httpGet:
              path: /health/ready
              port: http
            initialDelaySeconds: 5
            periodSeconds: 5
            failureThreshold: 3
          # A failed readiness probe only stops the requests to this pod.
          readinessProbe:
            httpGet:
              path: /health/live
              port: http
            periodSeconds: 5
          # The startup probe is missing.
```

## Check

```js
const c = kind("Deployment").spec?.template?.spec?.containers?.[0] || {};
const need = (name) => { ok(c[name], `The container has no ${name}.`); return c[name]; };
const pathOf = (p) => p.httpGet?.path;
const goodPort = (p) => [8080, "http"].includes(p.httpGet?.port);

test("A start of 100 seconds isn't killed", () => {
  const p = need("startupProbe");
  const time = (p.initialDelaySeconds ?? 0) + (p.periodSeconds ?? 10) * (p.failureThreshold ?? 3);
  ok(time >= 120, `The startup probe gives only ${time} seconds. The service needs up to 100, and you want some reserve.`);
});

test("A start that hangs is still noticed", () => {
  const p = need("startupProbe");
  const time = (p.initialDelaySeconds ?? 0) + (p.periodSeconds ?? 10) * (p.failureThreshold ?? 3);
  ok(time <= 300, `Kubernetes waits ${time} seconds before it restarts a pod that hangs. This is too long.`);
  equal(pathOf(p), "/health/live", "The startup probe asks the wrong page.");
});

test("A slow database doesn't restart the pods", () => {
  equal(pathOf(need("livenessProbe")), "/health/live", "The liveness probe asks the wrong page.");
});

test("One lost answer doesn't restart a pod", () => {
  const n = need("livenessProbe").failureThreshold ?? 3;
  ok(n >= 3, `The liveness probe kills the container after ${n} failure(s).`);
});

test("A pod without a price list gets no requests", () => {
  equal(pathOf(need("readinessProbe")), "/health/ready", "The readiness probe asks the wrong page.");
});

test("All probes ask the port of the container", () => {
  for (const n of ["startupProbe", "livenessProbe", "readinessProbe"]) ok(goodPort(need(n)), `The ${n} asks port ${c[n].httpGet?.port}, but the container listens on 8080.`);
});
```

## Hint 1

Ask what happens after each failure. Liveness: restart the container. Readiness: send no requests for now. Would a restart repair a slow database?

## Hint 2

The two pages in the starter are in the wrong places. After you change them, the slow start is still a problem: liveness begins after 5 seconds.

## Hint 3

While the startup probe has not succeeded, the other two probes wait. Its longest time is `periodSeconds` times `failureThreshold`, for example 5 and 30.

## Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: prices
spec:
  replicas: 3
  selector:
    matchLabels:
      app: prices
  template:
    metadata:
      labels:
        app: prices
    spec:
      containers:
        - name: api
          image: registry.example.com/prices:2.0.0
          ports:
            - name: http
              containerPort: 8080
          # Has it started? 5 x 30 = up to 150 seconds
          startupProbe:
            httpGet:
              path: /health/live
              port: http
            periodSeconds: 5
            failureThreshold: 30
          # Does the process still work? If not, restart it.
          livenessProbe:
            httpGet:
              path: /health/live
              port: http
            periodSeconds: 10
            failureThreshold: 3
          # Can it do its work now? If not, send no requests.
          readinessProbe:
            httpGet:
              path: /health/ready
              port: http
            periodSeconds: 5
```

## Why it works

Each probe has one question. Startup: has it started? Liveness: must I restart it? Readiness: can I send requests to it? The startup probe holds the other two back, so a slow start is no problem. After the start, liveness can react quickly.

A restart doesn't repair a database. So a check of another system never belongs in liveness. In readiness it can be useful, but be careful: when all pods use the same database, all of them become "not ready" together, and the callers get no answer. Many teams check only their own start work there. In ASP.NET Core, use `MapHealthChecks` two times, with tags to choose which checks belong to which page. The page for liveness has no checks at all.

## Try next

Set `failureThreshold` of the startup probe to 10 and run. Then think about a new version that needs 200 seconds: is a longer probe the right answer, or a price list that loads in the background?
