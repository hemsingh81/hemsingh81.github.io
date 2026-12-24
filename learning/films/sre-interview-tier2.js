LabFilm.kit("sre-interview-tier2", `
# sre-interview-tier2 | 🔘 | 48,000 drawers, / one button in each
@title 🔘 🗄️
- A tailor sorts his buttons by colour. Now he wants one drawer for each customer. {hop 1}
@stall
p: I count my cups. Now I also want to know who drinks them. It's only one more column! {table 🥤📒}
r: A team at PulsePay had the same small wish. One more label: the shop. {sign 🏷️ Only one more label}
j: That sounds easy.
r: They had 48,000 shops.
@place 1 | 🗄️ A cupboard | +🏭 A warehouse
- Every mix of labels needs its own drawer. {num 54,000 | drawers before}
- Then the shop is added, and the cupboard becomes a warehouse. {show 2} {num 3.8 million | drawers after}
- Most drawers are almost empty. But you pay for each one. {shake 2} {bubble 2 Pay for all!}
@scene office | Divya, Head of Product ; Manoj, platform engineer
Divya: The sales team called me. Their screen says: no data. {sign 📉 No data}
Manoj: It must open millions of drawers. It gives up before the end. {table 🗄️🗄️🗄️}
Divya: Since when?
Manoj: For two weeks. {look manoj}
- They wanted to see every shop. Now they see none. {dark}
@decide A shop calls: our payments fail | 📞
- Now you. You want to help this one shop. Where do you write its number?
A On every counter = Then you pay for the warehouse again. C is better: write it in the notes.
B Nowhere = That's cheap. But the shop is on the phone, and you can't help. C is better: write it in the notes.
C* In the notes of each payment = Good choice! One payment, one note. And you can search for the shop.
@map a 💳 Payment > b 🔢 Counter ; a > c 📝 Notes
- The counter learns only: paid, or failed. {a>b paid, failed}
- The notes keep the number of the shop. {a>c shop number} {hot c}
- You pay for each note, too. So the alarm listens to the counter. {hot b} {rule Few values: on the counter. | Many values: in the notes.}
@scene office | Divya, Head of Product ; Manoj, platform engineer
Divya: Can I still see my 50 biggest shops? {table 🏬🏬🏬}
Manoj: 50 names, and one drawer for all the others. {num 51 | drawers for the shops}
Divya: And if I wish for one more?
Manoj: Then I bring my calculator. {hop manoj}
@lesson 🔘 | Labels don't add. They multiply. | Details belong in the notes. | Sort buttons by colour
r: One more label is never only one more.
j: So the number of the shop goes in the notes.
p: The tailor is still opening drawers. And my shirt has no button! {hop thing}
- On the page, you build the warehouse yourself, label by label.
`);
