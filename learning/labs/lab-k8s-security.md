---
title: A container with no extra rights
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: k8s-security, k8s-containers
summary: Take away the rights that a web service never needs, and keep it working.
---

## Story

Before a big client goes live, Shweta checks the cluster for security. In the file of the invoice service she finds `privileged: true`. Somebody added it a year ago to solve a problem with file permissions, and nobody removed it. The container runs as root and can change its own files. It also has a token for the Kubernetes API that it never uses. Today nothing is wrong. But if an attacker finds a hole in the service one day, all these rights are his too, and perhaps the complete node. The service needs none of them. It only answers requests on port 8080 and writes temporary files to `/tmp`.

## Your task

1. Remove the privileged mode. Run as a user that isn't root, and forbid getting more rights later.
2. Drop all Linux capabilities (small parts of the root rights) and use the seccomp profile `RuntimeDefault`, which blocks unusual system calls.
3. Make the root file system read-only. The service must still be able to write to `/tmp`, so mount an `emptyDir` there.
4. Don't put the token for the Kubernetes API into the pod.

## Starter

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: invoices
spec:
  replicas: 2
  selector:
    matchLabels:
      app: invoices
  template:
    metadata:
      labels:
        app: invoices
    spec:
      # The settings for the complete pod go here.
      containers:
        - name: api
          image: registry.example.com/invoices:5.1.0
          ports:
            - containerPort: 8080
          securityContext:
            privileged: true      # far too much
            runAsUser: 0          # root
```

## Check

```js
const pod = kind("Deployment").spec?.template?.spec || {};
const all = [...(pod.containers || []), ...(pod.initContainers || [])];
const each = (fn) => { ok(all.length > 0, "The pod has no containers."); all.forEach((c) => fn(c.securityContext || {}, c)); };
// A setting on the container wins over the same setting on the pod
const has = (s, key) => s[key] ?? pod.securityContext?.[key];

test("The service doesn't run as root", () => each((s) => {
  equal(has(s, "runAsNonRoot"), true, "runAsNonRoot is wrong.");
  ok(has(s, "runAsUser") !== 0, "runAsUser is still 0, and this is root.");
}));

test("It has no privileged mode and can't get more rights", () => each((s) => {
  ok(s.privileged !== true, "The container is still privileged.");
  equal(s.allowPrivilegeEscalation, false, "allowPrivilegeEscalation of the container is wrong.");
}));

test("All Linux capabilities are dropped", () => each((s) => {
  ok((s.capabilities?.drop || []).includes("ALL"), "The container still has capabilities.");
  equal(s.capabilities?.add || [], [], "The service listens on 8080, so it needs no capability.");
}));

test("Unusual system calls are blocked", () => each((s) => {
  equal(has(s, "seccompProfile")?.type, "RuntimeDefault", "The type of the seccomp profile is wrong.");
}));

test("Only /tmp can be written", () => each((s, c) => {
  equal(s.readOnlyRootFilesystem, true, "readOnlyRootFilesystem of the container is wrong.");
  const m = (c.volumeMounts || []).find((x) => String(x.mountPath).replace(/\/$/, "") === "/tmp");
  ok(m && !m.readOnly, "Nothing that can be written is mounted at /tmp, so the service can't write its temporary files.");
  const v = (pod.volumes || []).find((x) => x.name === m.name);
  ok(v && "emptyDir" in v, `The pod has no emptyDir volume with the name ${m.name}.`);
}));

test("The pod gets no token for the Kubernetes API", () => {
  equal(pod.automountServiceAccountToken, false, "automountServiceAccountToken of the pod is wrong.");
});
```

## Hint 1

There are two places with the name `securityContext`: one for the pod and one for the container. The user and the seccomp profile can be on the pod. The other settings are only for a container.

## Hint 2

Delete the two bad lines. On the container you need `allowPrivilegeEscalation`, `readOnlyRootFilesystem` and `capabilities`. On the pod you need `runAsNonRoot` and `seccompProfile`.

## Hint 3

For `/tmp`, write `volumes` on the pod with a name and `emptyDir: {}`. Then write `volumeMounts` on the container with the same name and `mountPath: /tmp`. The line for the token, `automountServiceAccountToken`, is next to `containers`.

## Solution

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: invoices
spec:
  replicas: 2
  selector:
    matchLabels:
      app: invoices
  template:
    metadata:
      labels:
        app: invoices
    spec:
      automountServiceAccountToken: false   # it never calls the Kubernetes API
      securityContext:
        runAsNonRoot: true
        runAsUser: 1654                     # the user "app" in .NET images
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: api
          image: registry.example.com/invoices:5.1.0
          ports:
            - containerPort: 8080
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          volumeMounts:
            - name: tmp
              mountPath: /tmp
      volumes:
        - name: tmp
          emptyDir: {}
```

## Why it works

Each line takes away one step that an attacker needs. He can't become root, can't change the program, can't ask the Kubernetes API, and can't use rare system calls. The service doesn't notice anything, because it never used these rights.

The .NET images have a user with the name `app` and the number 1654, but you must choose it: with `USER $APP_UID` in the Dockerfile, or as here. `runAsNonRoot` is a second guard: if an image wants to start as root, the pod doesn't start. To make this a rule for everybody, put the label `pod-security.kubernetes.io/enforce: restricted` on the namespace. Then Kubernetes refuses pods without most of these settings. The read-only file system and the token aren't part of that rule, so check them in the pipeline.

## Try next

Remove the `emptyDir` and think about what happens in a real cluster: which parts of a .NET service write files? Look for uploads, reports and diagnostics.
