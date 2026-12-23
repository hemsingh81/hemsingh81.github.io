---
title: The Service that finds no pods
kind: yaml
topic: Operations
level: Easy
minutes: 20
read: k8s-networking, k8s-interview-tier1
summary: Repair the labels and ports between a Service and its pods, so that requests arrive.
---

## Story

Ritu moves the orders service of a shop to Kubernetes. The pods are running and healthy. But every call to `http://orders` ends with "connection refused". The team restarts everything and loses two hours. Nothing helps, because no pod is broken. A Service in Kubernetes is only a stable name in front of pods. It finds its pods by labels, and it sends requests to a port that you write down. Ritu looks at the list of addresses behind the Service, and it is empty. The labels in one file don't fit the labels in the other. When she repairs this, she finds a second fault in the port.

## Your task

The Deployments are correct. Change only the Service.

1. The Service `orders` must select the pods of the Deployment `orders-api`.
2. It must not select the pods of `orders-worker`, which reads messages and has no HTTP port.
3. Callers use port 80. The Service must send the requests to the port on which the container listens.

## Starter

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders-api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: orders-api
  template:
    metadata:
      labels:
        app: orders-api
        team: shop
    spec:
      containers:
        - name: api
          image: registry.example.com/orders-api:1.4.0
          env:
            - name: ASPNETCORE_HTTP_PORTS
              value: "8080"
          ports:
            - name: http
              containerPort: 8080
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders-worker
spec:
  replicas: 1
  selector:
    matchLabels:
      app: orders-worker
  template:
    metadata:
      labels:
        app: orders-worker
        team: shop
    spec:
      containers:
        - name: worker
          image: registry.example.com/orders-worker:1.4.0
---
# Work here: nobody gets an answer from this Service.
apiVersion: v1
kind: Service
metadata:
  name: orders
spec:
  selector:
    app: orders
  ports:
    - port: 80
      targetPort: 80
```

## Check

```js
const dep = (name) => docs.find((d) => d.kind === "Deployment" && d.metadata?.name === name) || {};
const pod = (name) => dep(name).spec?.template || {};
const svc = kind("Service");
const selects = (name) => {
  const want = Object.entries(svc.spec?.selector || {});
  const have = pod(name).metadata?.labels || {};
  return want.length > 0 && want.every(([k, v]) => have[k] === v);
};

test("The Service finds the pods of orders-api", () => {
  ok(selects("orders-api"), "No pod of orders-api has all the labels in the selector of the Service.");
});

test("The Service doesn't send requests to the worker", () => {
  ok(Object.keys(svc.spec?.selector || {}).length > 0, "The Service has no selector.");
  ok(!selects("orders-worker"), "The selector also fits the pods of orders-worker, and they can't answer.");
});

test("Callers still use the name orders and port 80", () => {
  equal(svc.metadata?.name, "orders", "The name of the Service changed.");
  ok((svc.spec?.ports || []).some((p) => p.port === 80), "The Service has no port 80 any more.");
});

test("Requests arrive at the port on which the container listens", () => {
  const p = (svc.spec?.ports || []).find((x) => x.port === 80) || {};
  const target = p.targetPort ?? p.port;
  const open = (pod("orders-api").spec?.containers || []).flatMap((c) => c.ports || []);
  const hit = open.find((x) => x.name === target || x.containerPort === target);
  equal(hit?.containerPort, 8080, `The Service sends requests to ${target}, but the container listens on 8080.`);
});

test("The Deployments are unchanged", () => {
  equal(pod("orders-api").metadata?.labels, { app: "orders-api", team: "shop" }, "The labels of the orders-api pods changed.");
  equal(pod("orders-api").spec?.containers?.[0]?.ports?.[0]?.containerPort, 8080, "The port of the container changed.");
  equal(pod("orders-worker").metadata?.labels, { app: "orders-worker", team: "shop" }, "The labels of the worker pods changed.");
});
```

## Hint 1

Compare two places: `spec.selector` of the Service, and `template.metadata.labels` of the Deployment. Every label in the selector must be on the pod, with exactly the same value.

## Hint 2

The label `team: shop` is on both kinds of pods. If you select only by this label, half of the requests can go to the worker. Which label is only on the API pods?

## Hint 3

A Service has two ports. `port` is for the callers. `targetPort` is the port of the container, as a number or as the name of the port. Look at `containerPort` in the Deployment.

## Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders-api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: orders-api
  template:
    metadata:
      labels:
        app: orders-api
        team: shop
    spec:
      containers:
        - name: api
          image: registry.example.com/orders-api:1.4.0
          env:
            - name: ASPNETCORE_HTTP_PORTS
              value: "8080"
          ports:
            - name: http
              containerPort: 8080
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders-worker
spec:
  replicas: 1
  selector:
    matchLabels:
      app: orders-worker
  template:
    metadata:
      labels:
        app: orders-worker
        team: shop
    spec:
      containers:
        - name: worker
          image: registry.example.com/orders-worker:1.4.0
---
apiVersion: v1
kind: Service
metadata:
  name: orders
spec:
  selector:
    app: orders-api        # the label that only the API pods have
  ports:
    - port: 80             # for the callers
      targetPort: http     # the named port of the container, 8080
```

## Why it works

A Service doesn't know a Deployment. It only asks: which ready pods have these labels? Kubernetes keeps their addresses in a list, called EndpointSlice. An empty list means that nobody can answer, and Kubernetes shows no error, because an empty list is allowed.

So check from the outside to the inside: `kubectl get endpointslices -l kubernetes.io/service-name=orders`. If it is empty, look at the labels, then at the readiness of the pods. If it has addresses but no answer comes, look at the port. New .NET container images listen on 8080 and not on 80, and this is a common reason after an upgrade. With the name `http` as target, you can change the number later in one place.

## Try next

Set the selector to `team: shop` and run. Watch which check fails. In a real cluster, this fault is worse than an empty list, because only some of the requests fail.
