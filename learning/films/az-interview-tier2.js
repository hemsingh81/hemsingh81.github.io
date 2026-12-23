LabFilm.kit("az-interview-tier2", `
# az-interview-tier2 | 🛺 | Bus, boat, rickshaw: / will you be on time?
@title 🚌 ⛵ 🛺
- Each one is nearly always on time. Are you on time too? {hop 1 2 3}
@stall
r: The sales team promised a customer 99.99 percent. The portal is nearly always up. {sign We promised 99.99}
r: Nobody had done the maths. {sign Who did the maths?}
j: Every part has about that number. So the whole has it too, right?
p: To my village I take a bus, a boat and a rickshaw. One is late, and I'm late. {table 🚌🛺}
@map a 🚪 Front Door > b 📱 App > c 🗄️ Database ; b > d 🔑 Key Vault
- A customer opens the portal. The call needs all four parts. {a>b call} {b>c data} {b>d key}
- The front has 99.99 percent, and the app only 99.95. These are examples. {hot b}
- If one part stops, the customer sees nothing. {no c} {shake a}
- So we multiply all four. {num 99.92 | percent, not 99.99}
@compare 🔗 In a row | 👯 Side by side
- Parts in a row: all must work. The total is lower than the weakest one. {left All must work} {left Total goes down}
- Two copies side by side: one is enough. The total goes up. {right One is enough} {right Total goes up}
- That's why a spare copy helps, and one more part in the row doesn't. {hot right}
@decide The app is the weakest part | 📱
- Now you. The app is the weakest part in the row. How do you raise the total?
A* Run a second copy = Good choice! If one copy stops, the other one answers. It costs more, but the total goes up.
B Add a checking service = If every call needs it, that's one more part that can stop. A is better: a second copy.
C Promise it anyway = The customer believes you, until the first bad day. A is better: a second copy.
@place | 🎯 Ask first | +🧮 Multiply | +👯 Add a copy
- In the interview, ask first: how long may it be down? {hot 1}
- Then multiply the parts in the row. {cool 1} {show 2}
- Then add copies, but only where it's worth the money. {show 3} {rule In a row it goes down, | side by side it goes up.}
@lesson 🛺 | In a row, risks add up. | A spare copy helps. | Maths, then promise
r: Parts in a row make the total lower.
j: A second copy makes it higher, and it costs money.
p: So I tell my mother: I come today, maybe! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
