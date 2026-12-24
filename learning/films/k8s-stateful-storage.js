LabFilm.kit("k8s-stateful-storage", `
# k8s-stateful-storage | 🏖️ | The sandcastle / and the sea
@title 🏖️ 🌊
- In the morning, the beach is clean and perfect. Only the castle is missing. {hop 2}
@scene home | Radha, customer
- Saturday morning. Radha counts her points again. {look radha}
Radha: I ordered last night. Where are my points? {table 📱🛍️}
- Thirteen other customers ask the same. {num 14 | customers without points}
@place | 🛒 Checkout | 🔎 Search | 📨 Messages
- Kiran opens the dashboard in her dressing gown. Everything is green. {ok 1 2 3}
- Nothing is broken now. That's what worries her. {bubble 3 I'm fine!}
@time 02:16 ⏳ Pod waits | +03:20 🎫 Claim gone | +03:24 🟢 All green
- At night, the pod with the messages found no room near its disk. {hot 1}
- Somebody wanted to help, and deleted its claim, the ticket for the disk. {show 2}
- Four minutes later, the pod was running. {show 3} {ok 3}
@map a 📦 Pod > c 🎫 Claim > d 💾 Disk
- But the default rule says: no ticket, no disk. {no c}
- And the disk was gone. {cut c>d} {no d}
- The new disk was empty. {num 3,100 | messages lost}
@decide A pod with important data doesn't start | ⏳
- Now you. The pod waits, and its data is on the disk. What do you do?
A Delete the claim = The pod starts, and the data may be gone. C is better: make room near the disk.
B Delete pod and claim = Then the disk may go too. C is better: make room near the disk.
C* Make room near the disk = Good choice! The pod finds its place, and its disk is still there.
@scene control night | Kiran, on-call lead ; Ritu, platform lead
Kiran: A pod is waiting again. {sign ⏳ One pod waits}
Ritu: And its claim? {look ritu}
Kiran: Nobody touches it. And we keep every disk now. {sign 💾 The disk stays}
Ritu: Then somebody must clean up the old ones. {table 🧾}
@stall
p: My son always builds near the water. {table 🏖️🌊}
r: Files inside a pod are that castle. {rule Pods come and go. | Choose what stays.}
@lesson 🏖️ | Files in a pod are sand. | Never delete a claim to start a pod. | Choose what stays
j: So I put the data on a disk that stays.
p: My son takes a photo of his castle now. That's his backup! {hop thing}
- On the page, you play that night again, with one setting changed.
`);
