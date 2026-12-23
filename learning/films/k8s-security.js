LabFilm.kit("k8s-security", `
# k8s-security | 🚢 | One hole, / one wet room
@title 🚢 🕳️
- A ship gets a small hole. One ship goes down, another one sails on. Why? {shake 1}
@stall
r: Shekhar tested the cluster with a strange start: one pod is already hacked. {sign One pod is already hacked}
r: He began at nine. At 10:24 the testers had the whole cluster. {sign 09:00 → 10:24}
j: Then we must build a better outer wall!
p: My uncle was a sailor. He said: a good ship has many small rooms. {table 🚢🚪}
@map p 🖼️ Pictures > m 🪪 Machine ID > f 📦 Backups ; p > c 💳 Checkout
- It began in a small picture service. It opens files from strangers all day. {hot p}
- From there, it could borrow the identity of its machine. {p>m who am I?} {hot m}
- This identity could read the backups. {m>f open} {no f}
- And no door inside was closed. It reached checkout too. {p>c hello} {no c}
@place 1 | 🪪 Own identity | +🚪 Closed doors | +🧰 Few rights | +🔔 Alarm
- So we build rooms. Each pod gets its own identity, and never the machine's. {ok 1}
- Traffic inside is closed, except what we allow. {show 2} {ok 2}
- A pod gets few rights on its machine. {show 3} {ok 3}
- And an alarm tells us when something is strange. {show 4} {ok 4}
@decide The picture service needs to save its pictures | 🖼️
- Now you. It needs the storage for pictures. Which rights does it get?
A All storage, for later = Then a hacked pod reads the backups too. B is better: only its own pictures.
B* Only its own pictures = Good choice! If it's hacked, only the picture room gets wet.
C The machine's identity = Then every pod on this machine has the same key. B is better: only its own pictures.
@compare 👍 You get | 🧾 You pay
- One hacked pod stays one small problem. {left A small problem}
- But every service needs its own list of rights. {right Many small lists}
- And if you close too fast, good services stop. {right Go step by step}
- Still, plan for the hole before it comes. {rule Expect one hole, | and keep the water in one room.}
@lesson 🚢 | One pod will be hacked one day. | Give each one only its own key. | Close first, then allow
r: Plan as if one pod is already hacked.
j: Then ask: what can it reach from there?
p: One hole, one wet room. And my uncle came home every time! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
