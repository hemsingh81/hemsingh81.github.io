---
title: The test address that went to production
kind: yaml
topic: Operations
level: Easy
minutes: 20
read: k8s-secrets-config
summary: Move settings and a password out of the Deployment, with names and keys that really match.
---

## Story

Neha copies the file of the order service from test to production. She changes the image and forgets one line. For two hours, the production service reads its prices from the test system. After this, Amit creates a ConfigMap, an object that holds the settings of one environment. But he is called away, and his work is only half done. The new pods don't start: "CreateContainerConfigError". In the review, Shweta from security finds one more thing. The password of the database is in the file, so everybody who can read the repository knows it. Neha will finish the job.

## Your task

The container needs three environment variables: `Catalog__BaseUrl`, `Catalog__PageSize` and `ConnectionStrings__Orders`.

1. The first two take their values from the ConfigMap. Production uses `http://catalog.shop` and 50.
2. The platform team has already created the Secret `orders-db` in the cluster. Its key is `connection`. Take `ConnectionStrings__Orders` from there.
3. No password may stay in this file, also not in a comment.

## Starter

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: orders-config
data:
  catalogUrl: http://catalog.shop
  pageSize: 50
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders
spec:
  replicas: 2
  selector:
    matchLabels:
      app: orders
  template:
    metadata:
      labels:
        app: orders
    spec:
      containers:
        - name: api
          image: registry.example.com/orders:4.0.1
          env:
            # Work here: Amit changed only one of the three.
            - name: Catalog__BaseUrl
              value: http://catalog.test
            - name: Catalog__PageSize
              valueFrom:
                configMapKeyRef:
                  name: order-config
                  key: PageSize
            - name: ConnectionStrings__Orders
              value: Host=orders-db;Username=orders;Password=example-only-7
```

## Check

```js
const c = kind("Deployment").spec?.template?.spec?.containers?.[0] || {};
const maps = Object.fromEntries(docs.filter((d) => d.kind === "ConfigMap").map((d) => [d.metadata?.name, d.data || {}]));
// What the platform team has in the cluster
const secrets = { "orders-db": { connection: "(the connection string)" } };
const look = (all, what, ref) => {
  ok(all[ref.name], `The pod can't start: there is no ${what} with the name ${ref.name}.`);
  ok(ref.key in all[ref.name], `The pod can't start: the ${what} ${ref.name} has no key ${ref.key}.`);
  return { value: all[ref.name][ref.key], from: what };
};
// The variables that the container really gets
const env = () => {
  const out = {};
  for (const f of c.envFrom || []) for (const [all, what, ref] of [[maps, "ConfigMap", f.configMapRef], [secrets, "Secret", f.secretRef]]) if (ref) {
    ok(all[ref.name], `The pod can't start: there is no ${what} with the name ${ref.name}.`);
    for (const k of Object.keys(all[ref.name])) out[(f.prefix || "") + k] = { value: all[ref.name][k], from: what };
  }
  for (const e of c.env || []) {
    const v = e.valueFrom || {};
    out[e.name] = v.configMapKeyRef ? look(maps, "ConfigMap", v.configMapKeyRef) : v.secretKeyRef ? look(secrets, "Secret", v.secretKeyRef) : { value: e.value, from: "Deployment" };
  }
  return out;
};
const get = (name) => { const e = env()[name]; ok(e, `The container gets no variable with the name ${name}.`); return e; };

test("Kubernetes accepts the ConfigMap", () => {
  ok(Object.keys(maps).length > 0, "There is no ConfigMap.");
  for (const [m, data] of Object.entries(maps)) for (const [k, v] of Object.entries(data)) equal(typeof v, "string", `Kubernetes refuses the ConfigMap ${m}: every value must be a text, but look at ${k}.`);
});

test("Every name and every key exists, so the pod can start", () => {
  ok(Object.keys(env()).length >= 3, "The container needs three variables.");
});

test("The prices come from the production catalogue", () => {
  const e = get("Catalog__BaseUrl");
  equal(e.from, "ConfigMap", "Catalog__BaseUrl comes from the wrong place.");
  equal(e.value, "http://catalog.shop", "The address of the catalogue is wrong.");
});

test("The page size comes from the ConfigMap", () => {
  const e = get("Catalog__PageSize");
  equal(e.from, "ConfigMap", "Catalog__PageSize comes from the wrong place.");
  equal(String(e.value), "50", "The page size is wrong.");
});

test("The connection string comes from the Secret", () => {
  equal(get("ConnectionStrings__Orders").from, "Secret", "ConnectionStrings__Orders comes from the wrong place.");
});

test("The file contains no password", () => {
  ok(!/example-only-7|password\s*=\s*\S/i.exec(text), "Everybody who reads this file can still see a password.");
  ok(!docs.some((d) => d.kind === "Secret"), "The Secret is in this file. Base64 only looks like protection: everybody can read it.");
});
```

## Hint 1

`CreateContainerConfigError` means: the pod asks for a name or a key that doesn't exist. Compare the two parts of the file. Capital letters count.

## Hint 2

Values in a ConfigMap must be text. YAML reads `50` as a number. How do you write a number as text?

## Hint 3

For a value from a Secret, use `valueFrom`, then `secretKeyRef`, with `name: orders-db` and `key: connection`. It has the same form as `configMapKeyRef`.

## Solution

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: orders-config
data:
  catalogUrl: http://catalog.shop
  pageSize: "50"            # a text, not a number
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders
spec:
  replicas: 2
  selector:
    matchLabels:
      app: orders
  template:
    metadata:
      labels:
        app: orders
    spec:
      containers:
        - name: api
          image: registry.example.com/orders:4.0.1
          env:
            - name: Catalog__BaseUrl
              valueFrom:
                configMapKeyRef:
                  name: orders-config
                  key: catalogUrl
            - name: Catalog__PageSize
              valueFrom:
                configMapKeyRef:
                  name: orders-config
                  key: pageSize
            - name: ConnectionStrings__Orders
              valueFrom:
                secretKeyRef:       # only the name is here, not the value
                  name: orders-db
                  key: connection
```

## Why it works

Now the Deployment is the same in test and production. Only the ConfigMap is different. ASP.NET Core reads two underscores as one step down, so `Catalog__BaseUrl` becomes `Catalog:BaseUrl` in your code.

A wrong name is a loud fault: the new pod doesn't start, and the old pods keep working. This is good. With `optional: true` the pod would start without the setting, and you would find the fault much later.

A password that was in Git stays in the history. Taking the line out isn't enough. The team must also change the password. On Azure, Key Vault with the Secrets Store CSI driver is a common place for it. And remember: a running container doesn't see a changed environment variable. The pods need a restart.

## Try next

Rename the keys in the ConfigMap to `Catalog__BaseUrl` and `Catalog__PageSize`. Then replace the two entries with `envFrom` and one `configMapRef`. It is shorter. What happens when somebody adds a new key that your service doesn't know?
