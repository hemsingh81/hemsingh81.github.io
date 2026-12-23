---
title: The bank file that was sent three times
kind: yaml
topic: Operations
level: Medium
minutes: 25
read: k8s-pod-lifecycle, arch-data-workflow-patterns
summary: Set up a job by the clock that never overlaps, never hangs for ever and starts at the right hour.
---

## Story

Every night, a job looks for new payment files and sends them to the bank. It starts every 30 minutes, from 01:00 to 04:30 in India. Normally it needs 5 minutes. On the last day of the month there are many files, and one run took 70 minutes. Kubernetes didn't wait. It started the next run, and one more. Three jobs worked at the same time, and all three sent the same file. Suresh is on call. He finds something else: the job runs in the morning, because the cluster counts the hours in UTC. And last week one job waited nine hours for an answer that never came.

## Your task

1. A new run must never start while an old one still works. The old one must be able to finish.
2. Kubernetes stops a run that hangs. Allow 75 to 120 minutes for the whole job, with all its retries.
3. Keep the schedule `*/30 1-4 * * *`, but let it count in Indian time (`Asia/Kolkata`).
4. After a failure, try at most 2 more times.

## Starter

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: send-bank-files
spec:
  # Work here: in which time zone? And when the last run still works?
  schedule: "*/30 1-4 * * *"
  jobTemplate:
    spec:
      # Work here: how long, and how many tries?
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: sender
              image: registry.example.com/bank-files:1.9.0
              args: ["send", "--all-new"]
```

## Check

```js
const cron = kind("CronJob").spec || {};
const job = cron.jobTemplate?.spec || {};
const pod = job.template?.spec || {};

test("The job starts at the same times as before", () => {
  const s = String(cron.schedule).trim().split(/\s+/).join(" ");
  ok(["*/30 1-4 * * *", "0,30 1-4 * * *", "*/30 1,2,3,4 * * *", "0,30 1,2,3,4 * * *"].includes(s), `The schedule is now "${cron.schedule}".`);
  ok(cron.suspend !== true, "The CronJob is switched off.");
});

test("One o'clock means one o'clock in India", () => {
  equal(cron.timeZone, "Asia/Kolkata", "The time zone of the CronJob is wrong.");
});

test("Two runs never work at the same time, and no run is cut off by the next one", () => {
  equal(cron.concurrencyPolicy ?? "Allow", "Forbid", "The rule for a run that still works when the next one should start is wrong.");
  equal(job.parallelism ?? 1, 1, "One run starts more than one pod at the same time.");
});

test("A run that hangs is stopped, so the next night can work", () => {
  const all = job.activeDeadlineSeconds;
  ok(all != null, pod.activeDeadlineSeconds != null
    ? "Your limit is for one pod. After it, the job starts a new pod, and this one can hang again. The limit must be for the whole job."
    : "The whole job has no time limit. A run that hangs blocks all later runs.");
  ok(all >= 4500, `The job is stopped after ${Math.round(all / 60)} minutes. At the end of the month it needs 70, and you want some reserve.`);
  ok(all <= 7200, `A job that hangs is stopped only after ${Math.round(all / 60)} minutes.`);
});

test("A broken run isn't tried again and again", () => {
  const n = job.backoffLimit ?? 6;
  ok(n <= 2, `After a failure, Kubernetes tries ${n} more times.`);
  ok(["Never", "OnFailure"].includes(pod.restartPolicy), "The restartPolicy of a job must be Never or OnFailure.");
});
```

## Hint 1

A CronJob has three levels: the clock, the job, and the pod. The rule for two runs belongs to the clock. The time limit and the number of tries belong to the job.

## Hint 2

`concurrencyPolicy` knows three words: `Allow`, `Forbid` and `Replace`. `Replace` stops the old run in the middle. What happens then to a file that is half sent?

## Hint 3

At the depth of `schedule`, add `timeZone` and `concurrencyPolicy: Forbid`. At the depth of the first `template`, inside `jobTemplate.spec`, add `backoffLimit` and `activeDeadlineSeconds`. 90 minutes are 5400 seconds.

## Solution

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: send-bank-files
spec:
  schedule: "*/30 1-4 * * *"
  timeZone: Asia/Kolkata            # not the time zone of the cluster
  concurrencyPolicy: Forbid         # the old run still works: skip the new one
  jobTemplate:
    spec:
      activeDeadlineSeconds: 5400   # 90 minutes for all tries together
      backoffLimit: 1               # one more try after a failure
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: sender
              image: registry.example.com/bank-files:1.9.0
              args: ["send", "--all-new"]
```

## Why it works

`Forbid` skips a run when the old one still works. But there is a danger. A run that hangs blocks all later runs, and nobody sees an error: there is simply no new job. So `Forbid` and a time limit belong together.

A skipped run is no problem here, because the next one takes all new files.

`Forbid` isn't a full promise. The Kubernetes docs say that in rare cases a CronJob can create two jobs for one time, or none. And a retry can start after half of the work is done. So the program must also be safe: write down each sent file, and never send it twice. Also watch the time of the last good run, and give an alarm when it is too old.

## Try next

Change `Forbid` to `Replace` and think it through for a job that only builds a report. For which jobs is it the better word? Then look up `startingDeadlineSeconds` in the docs: what happens to a run when the cluster was down at 01:00?
