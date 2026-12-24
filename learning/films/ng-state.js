LabFilm.kit("ng-state", `
# ng-state | 👵 | Grandma has three ages. / Today is her birthday
@title 👵 🎈 🎂
- Three birthday cards for Grandma. One says sixty. One says seventy. One says eighty! {hop 1}
@scene home | Geeta, customer
- Saturday morning. Geeta puts cables into her cart at QuickCart, one after the other. {table 📱🔌}
Geeta: At the top it says 2. In the small window, 1. {sign 🛒 2? 1?}
Geeta: And on the cart page, 3! {sign 🛒 2? 1? 3?} {shake geeta}
Geeta: So which one is real? {look geeta}
@scene office | Meera, CTO ; Pooja, developer
- By Monday, support has 190 messages like hers. {num 190 | wrong cart numbers}
Meera: How many places keep this cart?
- Pooja counts at the whiteboard. She doesn't stop at three. {dark}
Pooja: Six. {dark off} {sign 6️⃣ Six copies of one cart}
Meera: And who may change them?
Pooja: Everybody. 61 files can do it. {sign 📂 61 files may change it}
@stall
j: Then let's repair all six!
p: And next year, a new grandchild writes a card. Did anybody ask Grandma? {table 👵🎂}
@map s 🛒 One cart > a 🔢 The top ; s > b 🪟 The window ; s > c 📄 The page
- So now there's one cart, and it has one owner. The others only read. {hot s}
- Geeta adds a cable, and all three hear it together. {s>a 3} {s>b 3} {s>c 3}
@decide A new button must show the number, too | 🔘
- Now you. You build one more button. Where does it get the number?
A It counts along = Then you have a second copy again, and one day it's wrong. B is better: read the one cart.
B* From the one cart = Good choice! It always says the same as the page.
C From the server, each second = That's many questions for one small number. B is better: read the one cart.
@scene home | Geeta, customer
- A few weeks later, Geeta needs one more cable. {table 📱🔌}
Geeta: 1, 1 and 1. How boring! I like it. {sign 🛒 1 = 1 = 1} {hop geeta}
- {rule One owner may change it. | All the others read.}
@lesson 👵 | One fact, one owner. | Read it, don't copy it. | Just ask Grandma
r: Every fact has one owner.
j: Everybody else reads it, and nobody writes it down again.
p: We asked Grandma. She says she's thirty! {hop thing}
- On the page, two quick taps race for one cart, and one of them fails.
`);
