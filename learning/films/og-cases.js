LabFilm.kit("og-cases", `
# og-cases | 👒 | Leave the price tag / on Grandma's hat
@title 👒 ✂️
- A new hat for Grandma. Quick, cut off the price tag! Stop. What if she doesn't like it? {shake 2}
@scene site | Amit, senior developer ; Robert, completions manager
Robert: Four sensors are dead. There's water inside. {table 💧🎛️}
Amit: I found four of the same kind, over there. That part is finished, and nobody needs it now.
Robert: Finished, tested and signed. {sign ✅ Signed: complete}
Amit: Perfect. We borrow them! {look robert}
@time Day 2 🔧 Borrowed | Day 9 🔥 Start | +Day 49 📦 New parts
- In nine days, the plant needs its fuel gas. {hot 2}
- New sensors need 49 days. {show 3} {shake 3}
- Borrowing takes two. It's so tempting! {hot 1} {sign Each late day: 90,000 credits}
@stall
j: Take them! They come back anyway.
p: Like Grandma's hat. It can go back, if the price tag is still on. {table 👒🏷️}
r: And what's the price tag of a borrowed sensor? {sign 🏷️❓}
@decide May we borrow four sensors? | 🎛️
- Now you. What do you do with the signed paper?
A Touch nothing, it's signed = That's honest, but the start is 40 days late. B is better: an open loan.
B* Borrow, and pause the paper = Good choice! Now both parts of the plant tell the truth.
C Borrow, and leave it green = Then green says complete, with four holes. B is better: an open loan.
@map a 📄 Certificate > b 🕳️ Four holes ; c 📒 Loan > b
- The certificate isn't complete now. So it says: suspended. {no a} {sign Suspended}
- And the loan has an owner. No pressure here before the four are back! {hot c} {c>b owner}
@scene site | Robert, completions manager ; Amit, senior developer
Amit: Fuel gas started on the planned day! {sign 🔥 On time}
Robert: And in our walk, we found three older loans. Nobody had written them down. {num 3 | older loans, without a note}
Amit: Three hats without a price tag. {rule If the thing changes, | its status changes too.}
@lesson 👒 | Green is a promise about today. | Write down what must go back. | The price tag stays on the hat
r: Green must be true today, not three weeks ago.
j: And a loan needs a note and an owner.
p: Grandma loves her hat. She wears it with the price tag! {hop thing}
- On the page, eight more cases wait. Decide first, then open the answer.
`);
