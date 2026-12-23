LabFilm.kit("sre-interview-tier2", `
# sre-interview-tier2 | 🔘 | 48,000 drawers, / one button in each
@title 🗄️ 🔘
- A tailor sorts his buttons by colour. Then he has a new idea: one drawer for each customer! {hop 1}
@stall
r: At PulsePay, a small team counts payments. How many, how fast, how many failed. {sign 📊 How many? How fast?}
j: Then count them for each shop too! It's only one more label.
r: Somebody added that label. There were 48,000 shops. {sign 🏷️ 48,000 shops}
p: I count my cups. I don't keep one notebook for each customer! {table 🥤📒}
@place 1 | 🗄️ By service | +🏭 By shop
- Every mix of labels needs its own drawer. By service and by result, that's a small cupboard. {num 54,000 | drawers before}
- With the new label, everything is multiplied. The cupboard becomes a warehouse. {show 2} {num 3.8 million | drawers after}
- Most drawers are almost empty. But you pay for each one. {shake 2} {bubble 2 Pay for all!}
@decide One shop calls: payments fail | 📞
- Now you. You need to find the problems of one single shop. Where do you put the shop's number?
A On every counter = Then you pay for millions of drawers. C is better: write it in the notes.
B Nowhere = Then you can't help the shop when it calls. C is better: write it in the notes.
C* In the notes of each request = Good choice! A note is paid for once. And you can search for the shop.
@map a 💳 Payment > b 🔢 Counter ; a > c 📝 Notes
- So each payment goes two ways. The counter gets only labels with few values. {a>b paid, failed}
- The notes get the details, like the number of the shop. {a>c shop number} {hot c}
@compare 🔢 Counters | 📝 Notes
- Counters are cheap and quick, so they can wake you up. {left Cheap and quick} {left Good for alarms}
- Notes know the details, but searching them is slower, and you pay for each note. {right Know the details} {right Slower to search}
- Few values go on the counter. Many values go in the notes. {rule Few values: on the counter. | Many values: in the notes.}
@lesson 🔘 | Labels multiply. | Details belong in the notes. | Sort buttons by colour
r: Labels multiply, so keep them few.
j: And the number of the shop goes in the notes.
p: And the tailor? He's still opening drawers. My shirt has no button! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
