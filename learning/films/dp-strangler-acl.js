LabFilm.kit("dp-strangler-acl", `
# dp-strangler-acl | 🌉 | The new bridge, / lane by lane
@title 🌉 🚗
- The old bridge must go. But cars cross it every day. {hop 2}
@stall
p: "We close the bridge for one weekend," they told us. {table 🌉🚧}
j: And on Monday, it was new?
p: On Monday, my customers came by boat. For a year! {sign 🛶 A year by boat}
@scene office | Vikram, CTO ; Amit, lead developer
Vikram: We made the same promise. One switch, and the old system is gone. {sign 🔌 One big switch}
Amit: After nine months, 96 things were still not right. {num 96 | things still not right}
Vikram: So we stopped. Never again. {look vikram}
@scene desk | Vivek, integration engineer
- So the old one still writes the bills. One Tuesday, it sends a new code. {sign 7Y}
Vivek: Hello? Yes, I'm still here. What does 7Y mean? {table 📞🧾}
- Forty minutes on the phone. Every program that reads the code has stopped. {num 1,140 | bills are stuck}
@map a 🧾 Bills > b 🚦 Front door > c 🏛️ Old ; b > +d ✨ New
- Now they go lane by lane. First, only a front door. {a>b bill} {b>c bill}
- Then the bills of a few small buyers go to the new system. {show d} {b>d a few}
- Then a few more. That's called a strangler fig. {hot d} {sign Strangler fig: piece by piece}
@decide Old and new work side by side | 🧾
- Now you. A buyer complains about an old bill. Which system takes care of it?
A The new one, it's better = But it has never seen this bill. C is better: the one that wrote it.
B Both, to be safe = One day they don't agree. C is better: one owner, the one that wrote it.
C* The one that wrote it = Good choice! It stays the owner to the end. You can see it in the number.
@scene office night | Vikram, CTO ; Vivek, integration engineer
Vikram: There was a new code today, 8Q. What broke? {sign 8Q}
Vivek: Nothing. We have a translator at the border now. {table 🛂🧾}
Vivek: It didn't guess. It asked me. {rule A translator translates. | It never decides.}
@lesson 🌉 | Move in small pieces. | One owner for each bill. | Lane by lane
r: Move in small pieces, and keep the road open.
j: One owner for each bill, and a translator at the border.
p: And I sell my boat! {hop thing}
- On the page, old and new work out the same bills, and three secrets come out.
`);
