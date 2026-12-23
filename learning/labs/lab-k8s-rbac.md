---
title: The robot that was only allowed to read
kind: yaml
topic: Security
level: Hard
minutes: 30
read: k8s-security, k8s-secrets-config
summary: Give the account of a deploy pipeline the smallest rights that still let it do its work.
---

## Story

A pipeline deploys the orders service. It signs in to the cluster as the service account `deploy-bot`, an account for programs. Somebody gave it one role with two rules. The first one is for Deployments. The second one says "look at everything", and in the review people said: "This is fine, it only reads." Sanjay from security makes a test. With the account of the robot, he can read every Secret of every team, with passwords and keys. Reading is enough for this. The robot can also delete Deployments that belong to other teams. Sanjay asks for a list of what the pipeline really does. The list is very short.

## Your task

The account `deploy-bot` lives in the namespace `ci`. The service runs in the namespace `shop`. This is all that the pipeline does:

1. It works with one Deployment, `orders` in `shop`: get, list, watch and patch. (To follow one Deployment by its name, it needs list and watch.)
2. When a release fails, it looks at the pods in `shop` (get, list) and reads their logs (get).

Give the account these rights and no others. No Secret, no other namespace, no other Deployment. Don't change the ServiceAccount.

## Starter

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: deploy-bot
  namespace: ci
---
# Work here: what may the robot do, and where?
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: deploy-bot
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["*"]
  # Only for reading, so this is harmless
  - apiGroups: [""]
    resources: ["*"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: deploy-bot
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: deploy-bot
subjects:
  - kind: ServiceAccount
    name: deploy-bot
    namespace: ci
```

## Check

```js
const ns = (d) => d.metadata?.namespace ?? "default";
const isBot = (s) => (s.kind === "ServiceAccount" && s.name === "deploy-bot" && s.namespace === "ci")
  || (s.kind === "User" && s.name === "system:serviceaccount:ci:deploy-bot")
  || (s.kind === "Group" && ["system:serviceaccounts", "system:serviceaccounts:ci", "system:authenticated"].includes(s.name));
const bindings = docs.filter((d) => ["RoleBinding", "ClusterRoleBinding"].includes(d.kind));
// All rules that the account has in one namespace, as Kubernetes finds them
const rules = (space) => bindings
  .filter((b) => (b.kind === "ClusterRoleBinding" || ns(b) === space) && (b.subjects || []).some(isBot))
  .flatMap((b) => docs.filter((d) => d.kind === b.roleRef?.kind && d.metadata?.name === b.roleRef?.name && (d.kind === "ClusterRole" || ns(d) === space)))
  .flatMap((r) => r.rules || []);
const has = (list, x) => (list || []).some((y) => y === "*" || y === x);
const can = (verb, group, resource, name, space = "shop") => rules(space).some((r) =>
  has(r.verbs, verb) && has(r.apiGroups, group) && (has(r.resources, resource) || (r.resources || []).includes("*/" + resource.split("/")[1])) && (!r.resourceNames?.length || r.resourceNames.includes(name)));
const must = (verb, group, resource, name) => ok(can(verb, group, resource, name), `The pipeline can't do its work: "${verb}" on ${resource}${name ? " " + name : ""} in the namespace shop is refused.`);
const never = (verb, group, resource, name, space = "shop") => ok(!can(verb, group, resource, name, space), `The robot may still "${verb}" ${resource}${name ? " " + name : ""} in the namespace ${space}.`);

test("The pipeline can release the orders service", () => {
  for (const v of ["get", "list", "watch", "patch"]) must(v, "apps", "deployments", "orders");
});

test("The pipeline can look at the pods and read their logs", () => {
  must("get", "", "pods", "orders-7d9f");
  must("list", "", "pods");
  must("get", "", "pods/log", "orders-7d9f");
});

test("The robot can't read any Secret", () => {
  for (const space of ["shop", "ci", "payments"]) for (const v of ["get", "list", "watch"]) never(v, "", "secrets", "orders-db", space);
});

test("The robot has no rights outside the namespace shop", () => {
  for (const space of ["ci", "payments", "kube-system"]) equal(rules(space).length, 0, `The number of rules for the robot in the namespace ${space} is wrong.`);
});

test("Other Deployments are safe, and orders can't be deleted", () => {
  for (const v of ["get", "list", "watch", "patch", "update", "delete"]) never(v, "apps", "deployments", "billing");
  for (const v of ["delete", "create", "update", "deletecollection"]) never(v, "apps", "deployments", v === "create" || v === "deletecollection" ? undefined : "orders");
});

test("The robot gets no other way to more rights", () => {
  for (const v of ["create", "delete", "patch"]) never(v, "", "pods", "orders-7d9f");
  for (const v of ["get", "create"]) never(v, "", "pods/exec", "orders-7d9f");
  never("get", "", "configmaps", "orders-config");
  never("create", "", "serviceaccounts/token", "deploy-bot");
  for (const v of ["create", "patch"]) never(v, "rbac.authorization.k8s.io", "rolebindings", "deploy-bot");
});

test("Nobody else gets the rights of the robot", () => {
  const who = bindings.flatMap((b) => b.subjects || []);
  ok(docs.some((d) => d.kind === "ServiceAccount" && d.metadata?.name === "deploy-bot" && ns(d) === "ci"), "The ServiceAccount deploy-bot in the namespace ci is missing.");
  ok(who.length > 0 && who.every((s) => isBot(s) && s.kind !== "Group"), "A binding gives the rights to somebody else, or to a whole group.");
});
```

## Hint 1

There are two questions: "what may it do?" and "where?". A ClusterRoleBinding answers the second one with "everywhere". Which kind of binding is only for one namespace?

## Hint 2

A star for resources includes the Secrets. Write each resource by its name. The logs of a pod are a resource of their own, with a slash in the name. Rights in Kubernetes only add up. There is no rule that forbids something.

## Hint 3

You need a `Role` and a `RoleBinding`, both with `namespace: shop`. The subject keeps `namespace: ci`. One rule is for `deployments` in the group `apps`, with `resourceNames: ["orders"]`. The other two are for `pods` and `pods/log`, in the group `""`.

## Solution

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: deploy-bot
  namespace: ci
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role                      # a role for one namespace
metadata:
  name: release-orders
  namespace: shop
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    resourceNames: ["orders"]   # only this one
    verbs: ["get", "list", "watch", "patch"]
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list"]
  - apiGroups: [""]
    resources: ["pods/log"]     # the logs have their own right
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: release-orders
  namespace: shop               # the rights are valid here
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: release-orders
subjects:
  - kind: ServiceAccount
    name: deploy-bot
    namespace: ci               # the account lives here
```

## Why it works

The namespace of the binding decides where the rights are valid. The account can live in another namespace.

"It only reads" is a dangerous sentence. For a Secret, reading is the whole damage. And the right `list` returns the values too, not only the names.

One risk stays. Who may patch a Deployment can change its pods, and a pod can use any Secret of its own namespace. So the namespace is the real border. Keep one team or one product in it. A tool such as Flux or Argo CD goes one step further: it runs inside the cluster and reads the files from Git, so the pipeline needs no rights in the cluster.

Test rights with `kubectl auth can-i --list` and `--as` for this account.

## Try next

Add the verb `create` to the rule with `resourceNames` and run. All checks stay green. Why? When somebody creates an object, Kubernetes checks the right before it knows the name. So a rule with names never allows `create`.
