---
title: Only the API may reach the database
kind: yaml
topic: Operations
level: Hard
minutes: 25
read: k8s-security, k8s-interview-tier2, sa-m02
summary: Repair a NetworkPolicy where one small dash opens the database to a complete namespace.
---

## Story

In a Kubernetes cluster, every pod can normally talk to every other pod. Sanjay from security doesn't like this for the database. So the team wrote a NetworkPolicy, a small firewall for pods. In the review everybody read it as "pods of the API, in the namespace shop". Then Sanjay made a test. He opened a connection to the database from the web pod, and it worked. The web pod has no reason to talk to the database. The file looked right to five people, but a dash at the start of a line changes "and" into "or". There is also no word about the port in the file.

## Your task

The database pods have the label `app: orders-db` in the namespace `data`. The API pods have the label `app: orders-api` in the namespace `shop`. Each namespace has the label `kubernetes.io/metadata.name` with its own name.

1. Allow only the API pods in the namespace `shop`. A pod must fulfil **both** conditions.
2. Allow only TCP port 5432.
3. The policy stays in the namespace `data` and is for the database pods.

## Starter

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: orders-db-from-api
  namespace: data
spec:
  # For which pods is this policy?
  podSelector:
    matchLabels:
      app: orders-db
  policyTypes:
    - Ingress
  ingress:
    # Who may connect? Look closely at the dashes.
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: shop
        - podSelector:
            matchLabels:
              app: orders-api
      # And to which port?
```

## Check

```js
const list = (v) => (Array.isArray(v) ? v : []);
const fits = (sel, labels) => {
  const l = Object.entries(sel?.matchLabels || {}).every(([k, v]) => labels[k] === v);
  return l && list(sel?.matchExpressions).every((e) => ({
    In: list(e.values).includes(labels[e.key]), NotIn: !list(e.values).includes(labels[e.key]),
    Exists: e.key in labels, DoesNotExist: !(e.key in labels),
  })[e.operator]);
};
const nsLabels = (ns) => ({ "kubernetes.io/metadata.name": ns });
const inData = docs.filter((d) => d.kind === "NetworkPolicy" && d.metadata?.namespace === "data");
const isIngress = (p) => !p.spec?.policyTypes || p.spec.policyTypes.includes("Ingress");
const forPod = (labels) => inData.filter((p) => isIngress(p) && fits(p.spec?.podSelector, labels));

// The same rules as Kubernetes: may a pod connect to a database pod?
const may = (ns, app, port = 5432, protocol = "TCP") => {
  const active = forPod({ app: "orders-db" });
  if (!active.length) return true;                       // no policy means: everything is open
  return active.some((p) => list(p.spec.ingress).some((rule) => {
    const who = !list(rule?.from).length || rule.from.some((f) => !f.ipBlock &&
      (f.namespaceSelector ? fits(f.namespaceSelector, nsLabels(ns)) : ns === "data") &&
      (f.podSelector ? fits(f.podSelector, { app }) : true));
    const where = !list(rule?.ports).length || rule.ports.some((x) => (x.protocol || "TCP") === protocol &&
      (x.port == null || x.port === port || (x.endPort && port >= x.port && port <= x.endPort)));
    return who && where;
  }));
};

test("The API in the namespace shop reaches the database", () => {
  ok(may("shop", "orders-api"), "The API can't connect to port 5432, so the shop doesn't work.");
});

test("The web pod in the namespace shop is blocked", () => {
  ok(!may("shop", "web"), "A pod with app: web in the namespace shop can still connect. Its namespace alone is enough for your rule.");
});

test("A pod with the label of the API in another namespace is blocked", () => {
  ok(!may("test", "orders-api"), "A pod in the namespace test can connect.");
  ok(!may("data", "orders-api"), "A pod in the namespace data can connect, only because of its label.");
});

test("Only port 5432 is open", () => {
  ok(!may("shop", "orders-api", 22) && !may("shop", "orders-api", 8008), "The API can also reach other ports of the database pod.");
  ok(!may("shop", "orders-api", 5432, "UDP"), "UDP is open too, but PostgreSQL uses TCP.");
});

test("The policy is for the database pods and for no others", () => {
  ok(forPod({ app: "orders-db" }).length > 0, "No policy in the namespace data selects the database pods.");
  equal(forPod({ app: "reports" }).length, 0, "Your policy also closes other pods in the namespace data.");
});
```

## Hint 1

Each dash under `from` begins a new "who". One matching "who" is enough to connect. How many are there now?

## Hint 2

Two selectors in the **same** list item mean "and". Two list items mean "or". So the file says: everybody from shop, or a pod with this label in the own namespace.

## Hint 3

Remove the dash before `podSelector` and put it at the same depth as `namespaceSelector`. Then add `ports` at the depth of `from`, with one item: `protocol: TCP` and `port: 5432`.

## Solution

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: orders-db-from-api
  namespace: data
spec:
  podSelector:
    matchLabels:
      app: orders-db
  policyTypes:
    - Ingress
  ingress:
    - from:
        # One item with two selectors: both must be true
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: shop
          podSelector:
            matchLabels:
              app: orders-api
      ports:
        - protocol: TCP
          port: 5432
```

## Why it works

When at least one policy selects a pod, everything that isn't allowed is blocked for this pod. Several policies only add more permissions, they never take one away. So one rule that is too open can't be repaired by a second one.

A policy needs a network plugin that enforces it. Without one, Kubernetes accepts the file and nothing is blocked. On AKS you choose it for the cluster (check the current docs). Always make a real test, from an allowed pod and from a forbidden one. A good base is one policy in each namespace that blocks everything, and then small files that open one way each. When you also limit the outgoing direction, don't forget DNS. The database still needs a login.

## Try next

Write a second policy in the namespace `data` with `podSelector: {}` and no `ingress` rules. This is the "block everything" base. Run the checks: why does the API still reach the database? One check fails now: is this good or bad for the other pods?
