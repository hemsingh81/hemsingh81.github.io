---
title: The database that was empty every Monday
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: k8s-stateful-storage
summary: Give a database a disk that lives longer than its pod, and make sure that it really writes there.
---

## Story

A small team runs a PostgreSQL database in Kubernetes. One Sunday the nodes are updated, and on Monday the database is empty. A developer reads that databases need a StatefulSet. They change the word `Deployment` to `StatefulSet`, and everybody is happy. Next Sunday, the data is gone again. Rahul from the data team looks at the file. A StatefulSet gives each pod a fixed name, but nobody has asked for a disk. The folder is an `emptyDir`, and this is deleted together with the pod. Then Rahul finds a second fault. Even with a real disk, the database would write next to it.

## Your task

1. Ask for one disk for each pod: 20Gi or more, and only one node may write to it (`ReadWriteOnce`).
2. Use the class that keeps the disk, even when somebody deletes the claim by mistake.
3. The database must write to this disk. The image `postgres:17` keeps its data in `/var/lib/postgresql/data` and puts a temporary volume there if nobody else does. So mount the disk exactly at this place.
4. The Service gives each pod its own fixed name in the network. For this, it must be a "headless" Service, and the StatefulSet must use its name.

## Starter

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast
provisioner: disk.csi.azure.com
reclaimPolicy: Delete             # no claim any more: delete the disk
volumeBindingMode: WaitForFirstConsumer
---
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast-keep
provisioner: disk.csi.azure.com
reclaimPolicy: Retain             # no claim any more: keep the disk
volumeBindingMode: WaitForFirstConsumer
---
apiVersion: v1
kind: Service
metadata:
  name: orders-db
spec:
  selector:
    app: orders-db
  ports:
    - port: 5432
---
# Work here (and look at the Service too).
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: orders-db
spec:
  serviceName: orders-database
  replicas: 1
  selector:
    matchLabels:
      app: orders-db
  template:
    metadata:
      labels:
        app: orders-db
    spec:
      containers:
        - name: postgres
          image: postgres:17
          env:
            # A folder of its own, because a new disk is often not quite empty
            - name: PGDATA
              value: /var/lib/postgresql/data/pgdata
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: orders-db
                  key: password
          ports:
            - containerPort: 5432
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgres/data
      volumes:
        - name: data
          emptyDir: {}
```

## Check

```js
const set = kind("StatefulSet").spec || {};
const c = set.template?.spec?.containers?.[0] || {};
const claims = set.volumeClaimTemplates || [];
const clean = (p) => String(p).replace(/\/+$/, "") || "/";
const inside = (dir, top) => dir === top || dir.startsWith(top === "/" ? "/" : top + "/");
const IMAGE = "/var/lib/postgresql/data";
const dataDir = clean((c.env || []).find((e) => e.name === "PGDATA")?.value ?? IMAGE);
// Where do the files of the database really go? The mount with the longest path wins.
const place = () => {
  const m = (c.volumeMounts || []).map((x) => ({ ...x, at: clean(x.mountPath) }));
  if (!m.some((x) => x.at === IMAGE)) m.push({ at: IMAGE, name: "(the temporary volume of the image)" });
  return m.filter((x) => inside(dataDir, x.at)).sort((a, b) => b.at.length - a.at.length)[0];
};
const claim = () => {
  ok(claims.length > 0, "The StatefulSet has no volumeClaimTemplates, so nobody asks for a disk.");
  return claims.find((x) => x.metadata?.name === place()?.name) || claims[0];
};
const size = (s) => { const m = /^([\d.]+)(Ki|Mi|Gi|Ti|k|M|G|T)?$/.exec(String(s)) || []; return Number(m[1]) * ({ Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, Ti: 2 ** 40, k: 1e3, M: 1e6, G: 1e9, T: 1e12 }[m[2]] ?? 1); };

test("Each pod asks for a disk of its own", () => {
  const s = claim().spec || {};
  equal(s.accessModes, ["ReadWriteOnce"], "The access mode of the claim is wrong.");
  ok(size(s.resources?.requests?.storage) >= 20 * 2 ** 30, `The claim asks for ${s.resources?.requests?.storage ?? "no size"}.`);
});

test("The database writes to this disk", () => {
  const p = place();
  ok(p && claims.some((x) => x.metadata?.name === p.name), `The database writes to ${dataDir}, and this folder is on: ${p ? p.name : "no volume at all"}. After a restart, it is empty.`);
  ok(!p.readOnly, "The disk is mounted read-only.");
});

test("The database can start on a new disk", () => {
  const p = place();
  ok(p.subPath || p.at !== dataDir, "The data folder is the top folder of the disk. A new disk can hold a folder with the name lost+found, and then PostgreSQL refuses to create the database.");
});

test("A claim that is deleted by mistake doesn't delete the disk", () => {
  const name = claim().spec?.storageClassName;
  const k = docs.find((d) => d.kind === "StorageClass" && d.metadata?.name === name);
  ok(k, `The claim uses the storage class ${name ?? "of the cluster, and nobody here knows its rules"}.`);
  equal(k.reclaimPolicy ?? "Delete", "Retain", `The class ${name} does the wrong thing when a claim is deleted.`);
});

test("Each pod has a fixed name in the network", () => {
  const s = docs.find((d) => d.kind === "Service" && d.metadata?.name === set.serviceName);
  ok(s, `The StatefulSet uses the Service ${set.serviceName}, and this Service doesn't exist.`);
  equal(s.spec?.clusterIP, "None", "The Service still has one address for all pods. The clusterIP is wrong.");
  const want = Object.entries(s.spec?.selector || {});
  ok(want.length > 0 && want.every(([k, v]) => set.template?.metadata?.labels?.[k] === v), "The Service doesn't select the pods of the database.");
});
```

## Hint 1

An `emptyDir` lives as long as the pod. A disk needs a claim: "please give me 20Gi". In a StatefulSet, one block at the end of `spec` writes a claim for each pod.

## Hint 2

Read the path of the mount and the path in `PGDATA` slowly. One says `postgres`, the other says `postgresql`. Kubernetes doesn't know that you mean the same folder.

## Hint 3

Remove `volumes`. Add `volumeClaimTemplates` at the depth of `template`, with `metadata.name: data`, because the mount has this name. Its `spec` has `accessModes`, `storageClassName` and `resources`. A headless Service has the line `clusterIP: None`.

## Solution

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast
provisioner: disk.csi.azure.com
reclaimPolicy: Delete
volumeBindingMode: WaitForFirstConsumer
---
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast-keep
provisioner: disk.csi.azure.com
reclaimPolicy: Retain
volumeBindingMode: WaitForFirstConsumer
---
apiVersion: v1
kind: Service
metadata:
  name: orders-db
spec:
  clusterIP: None                 # headless: each pod has its own name
  selector:
    app: orders-db
  ports:
    - port: 5432
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: orders-db
spec:
  serviceName: orders-db          # the Service above
  replicas: 1
  selector:
    matchLabels:
      app: orders-db
  template:
    metadata:
      labels:
        app: orders-db
    spec:
      containers:
        - name: postgres
          image: postgres:17
          env:
            - name: PGDATA
              value: /var/lib/postgresql/data/pgdata
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: orders-db
                  key: password
          ports:
            - containerPort: 5432
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:           # one claim for each pod: data-orders-db-0
    - metadata:
        name: data
      spec:
        accessModes: [ReadWriteOnce]
        storageClassName: fast-keep
        resources:
          requests:
            storage: 20Gi
```

## Why it works

The StatefulSet writes a claim with the name `data-orders-db-0`. When the pod comes back, also on another node, it has the same name and gets the same disk.

A wrong mount path gives no error. The disk is there, it is empty, and the database works until the next restart. So test it: write a row, delete the pod, and read the row again. Version 18 of the image uses another folder.

A disk is not a backup. It doesn't help when somebody deletes a table. And more replicas are only more empty databases: PostgreSQL copies no data between them by itself. This needs an operator, a program that runs databases in Kubernetes. For many teams, a managed service such as Azure Database for PostgreSQL is easier, with backups included.

## Try next

Set `replicas` to 3 and think: how many claims exist now, and what are their names? Then set it back to 1. By default, the other two claims and their disks stay. Who will notice them, and who pays for them?
