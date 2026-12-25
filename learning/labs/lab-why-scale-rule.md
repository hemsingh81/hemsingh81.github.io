---
title: The worker that never slept, and then came too late
kind: yaml
topic: Azure and .NET
level: Medium
minutes: 25
read: why-container-apps, why-messaging
summary: Repair the scale rule of a Container App that reads a Service Bus queue, from zero copies to a safe maximum.
---

## Story

The stock worker runs in Azure Container Apps. It reads a Service Bus queue and changes the stock in the database. Ritu, a platform engineer, looks at one month. At night the queue is empty, but one copy runs and costs money. In the evening 900 messages wait, and still only one copy works. On the day of the sale it started 90 copies, and the database refused new connections.

Then Shweta from security asks: "Why is there a connection string with a key in this file?"

These numbers are measured: one copy finishes 100 messages in a minute. One copy opens 10 database connections, and the database keeps 200 for this worker.

## Your task

Change only the YAML. Use the field names of Azure Container Apps.

1. With an empty queue, no copy runs. (The queue rule can start the first one again.)
2. `messageCount` is the number of waiting messages for one copy. The messages that wait must be finished in about one minute, and one copy must get at least 20. All values under `metadata` are texts, so keep the quotes.
3. The copies together never open more than 200 connections. But at least 10 copies are allowed, for the sale.
4. The rule signs in with the system-assigned identity of the app. No connection string, no secret and no `auth` stays in the file. The queue is in the Service Bus namespace `sb-shop`.

## Starter

```yaml
type: Microsoft.App/containerApps
name: stock-worker
location: centralindia
identity:
  type: SystemAssigned
properties:
  environmentId: /subscriptions/0000/resourceGroups/rg-shop/providers/Microsoft.App/managedEnvironments/env-shop
  configuration:
    activeRevisionsMode: Single
    secrets:
      - name: bus-connection
        value: put-the-connection-string-here
  template:
    containers:
      - name: stock
        image: registry.example.com/stock:1.8.2
        resources:
          cpu: 0.5
          memory: 1Gi
        env:
          - name: QUEUE_NAME
            value: stock
    # Work here
    scale:
      minReplicas: 1
      maxReplicas: 100
      rules:
        - name: stock-queue
          custom:
            type: azure-servicebus
            metadata:
              queueName: stock
              messageCount: "1000"
            auth:
              - secretRef: bus-connection
                triggerParameter: connection
```

## Check

```js
const p = doc.properties || {};
const scale = p.template?.scale || {};
const rule = (scale.rules || []).find((r) => r?.custom?.type === "azure-servicebus")?.custom || {};
const meta = rule.metadata || {};
const target = Number(meta.messageCount ?? 5);
const max = scale.maxReplicas ?? 10;

test("The rule still watches the queue of the worker", () => {
  equal([rule.type, meta.queueName], ["azure-servicebus", "stock"], "The type of the rule and its queueName are wrong.");
  const wrong = Object.entries(meta).filter(([, v]) => typeof v !== "string").map(([k]) => k);
  equal(wrong, [], "These values under metadata are not texts:");
});

test("Nothing runs when the queue is empty", () => {
  equal(scale.minReplicas ?? 0, 0, "The number of copies at night is wrong.");
});

test("New copies start before the messages wait too long", () => {
  ok(target <= 100, `One copy gets ${target} waiting messages. It finishes 100 in a minute, so it needs ${target / 100} minutes.`);
  ok(target >= 20, `A new copy for each ${target} messages is too much. Give each copy at least 20.`);
});

test("All copies together fit into the database", () => {
  ok(max * 10 <= 200, `${max} copies open up to ${max * 10} connections. The database keeps 200 for this worker.`);
  ok(max >= 10, `At most ${max} copies are too few for the sale. Allow at least 10.`);
});

test("The rule signs in without a password", () => {
  const app = String(doc.identity?.type || "");
  ok(/SystemAssigned/.test(app), "The app has no system-assigned identity.");
  ok(rule.identity === "system", "The rule doesn't use the system-assigned identity of the app. An identity for the app alone is not enough, the rule has its own login.");
  equal(meta.namespace, "sb-shop", "The connection string also said where the queue is. Without it, the rule needs the name of the Service Bus namespace, only the short name.");
});

test("No secret stays in the file", () => {
  equal([(p.configuration?.secrets || []).length, (rule.auth || []).length], [0, 0], "Number of secrets and of auth entries:");
  ok(!/connection|SharedAccessKey/i.test(JSON.stringify(doc)), "Somewhere in the file there is still something about a connection string.");
});
```

## Hint 1

The platform divides: wanted copies = waiting messages ÷ `messageCount`, rounded up. Calculate it for the evening with 900 messages. Then calculate the biggest number of copies from the side of the database.

## Hint 2

`minReplicas: 0`, and a `maxReplicas` from 10 to 20. For `messageCount`, take a number from 20 to 100, in quotes. Then remove `secrets` and `auth`.

## Hint 3

The identity belongs to the rule: write `identity: system` under `custom`, on the same level as `type` and `metadata`. The scaler also needs the name of the Service Bus namespace now, because the connection string is gone. Add `namespace: sb-shop` under `metadata`.

## Solution

```yaml
type: Microsoft.App/containerApps
name: stock-worker
location: centralindia
identity:
  type: SystemAssigned
properties:
  environmentId: /subscriptions/0000/resourceGroups/rg-shop/providers/Microsoft.App/managedEnvironments/env-shop
  configuration:
    activeRevisionsMode: Single
  template:
    containers:
      - name: stock
        image: registry.example.com/stock:1.8.2
        resources:
          cpu: 0.5
          memory: 1Gi
        env:
          - name: QUEUE_NAME
            value: stock
    scale:
      minReplicas: 0             # the queue rule starts the first copy again
      maxReplicas: 20            # 20 x 10 connections = 200
      rules:
        - name: stock-queue
          custom:
            type: azure-servicebus
            identity: system     # the identity of the app, no key
            metadata:
              queueName: stock
              namespace: sb-shop
              messageCount: "100"  # one copy finishes 100 in a minute
```

## Why it works

With 900 waiting messages, the rule wants 9 copies. With 5,000 it wants 50, but the maximum says 20. The queue holds the rest, and that is its job. More copies would only move the problem into the database.

Zero has a price. The platform checks the queue every 30 seconds by default, and then the container must start. For stock numbers this is fine. For a customer who waits, it isn't.

The scaler has its own login. If its identity has no right on the queue, the worker stays at zero although messages wait. The docs of KEDA, the scaler inside, say which right it needs.

Never remove the rule and keep the zero: without a rule and without web traffic, nothing can wake the app.

## Try next

One message now takes 6 seconds, so a copy finishes only 10 in a minute. Which numbers change, and which one must stay as it is? What does this mean for the waiting time on the day of the sale?
