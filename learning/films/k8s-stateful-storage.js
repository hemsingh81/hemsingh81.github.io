LabFilm.kit("k8s-stateful-storage", `
# k8s-stateful-storage | 🏖️ | The sandcastle / and the sea
@title 🏖️ 🌊
- You build a beautiful castle on the beach. Where is it tomorrow? {shake 1}
@stall
r: One Saturday, 14 customers missed their points. But every light was green. {sign 🟢 Everything looks fine}
r: At night, two pods couldn't start. Somebody helped, and their data was gone. {sign 💾 Data gone}
j: But a pod keeps its files. Or not?
p: My son builds castles in the sand. The sea comes every night. {table 🏖️🌊}
@map a 🏖️ Pod > c 🎫 Claim > d 💾 Disk
- A pod's own files are the sandcastle. A new pod starts with clean sand. {hot a}
- So the pod asks for a real disk, with a ticket called a claim. {a>c 1 disk} {c>d 1 disk}
- A new pod comes. The disk stays. {ok d} {sign Pods go, the disk stays}
@map a 📦 Pod > c 🎫 Claim > d 💾 Disk
- That night, the disk was in one zone, one group of buildings. The pod found no room there. {hot d}
- So it waited. Somebody deleted the claim, to help it. {no c}
- And the default rule says: no claim, no disk. {cut c>d} {no d}
- The pod started at once, with an empty disk. {ok a} {sign Running, but empty}
@decide A pod with important data doesn't start | ⏳
- Now you. The pod waits. The data is on its disk. What do you do?
A Delete the claim = The pod starts, and the data may be gone. C is better: make room near the disk.
B Delete pod and claim = Then the disk may go too. C is better: make room near the disk.
C* Make room near the disk = Good choice! The pod finds its place, and its disk is still there.
@place | 🛟 Keep the disk | 🧪 Test a restore | ☁️ Managed store
- So set the rule to keep the disk, also without a claim. {ok 1}
- Keep a copy elsewhere, and try to bring it back. {ok 2}
- Often, a database that Azure looks after is best. {ok 3}
- The price: you must clean up old disks. {sign 🧾 Clean up old disks} {rule Pods come and go, | data needs its own home.}
@lesson 🏖️ | Pods are temporary. | Never delete a claim to start a pod. | Test your restore
r: A pod is temporary. Data needs a disk that stays.
j: And I never delete a claim, only to start a pod.
p: My son takes a photo of his castle now. That's his backup! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
