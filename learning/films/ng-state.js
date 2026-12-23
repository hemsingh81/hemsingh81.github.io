LabFilm.kit("ng-state", `
# ng-state | 👵 | Grandma has three ages. / Today is her birthday
@title 👵 🎈 🎈
- It's Grandma's birthday. How old is she? Each child says another number. {hop 1}
@stall
r: A customer had a cart in our web shop. At the top it said 2. In the small window, 1. {sign 🛒 2? 1?}
r: And on the cart page, 3. She asked: which one is real? {sign 🛒 2? 1? 3?}
j: So one of them can't count!
r: No. Each part of the page had its own copy. {sign Many copies, one cart}
p: Like Grandma's birthday! Three children, three ages. And nobody had asked Grandma. {table 👵🎈}
@map a 🔢 Number > d 📋 Own copy ; b 🪟 Window > e 📋 Own copy ; c 📄 Page > f 📋 Own copy
- One part adds a cable, and changes only its own copy. {a>d +1} {hot d}
- The others hear nothing. {no e} {no f}
@map s 🛒 One cart > a 🔢 Number ; s > b 🪟 Window ; s > c 📄 Page
- Better: one cart, with one owner. All the others only read. {hot s}
- Now a change goes to all of them. {s>a 3} {s>b 3} {s>c 3}
- And whoever wants to change it, must ask the owner. {ok s} {rule One owner may change it. | All the others read.}
@decide A new button needs the cart | 🔘
- Now you. You build a new button. It must show how many things are in the cart. What do you do?
A Count along, in the button = Then there's one more copy, and one day it's wrong. C is better: read the one cart.
B Ask the server each second = That's many questions for one number. C is better: read the one cart.
C* Read the one cart = Good choice! The button always shows the same as the page.
@compare ✅ You get | 🧾 It costs
- All parts say the same. And you know who changed it. {left All say the same} {left You know who changed it}
- But nobody may change it quickly by himself. And a small thing can stay where it's used. {right You must ask the owner} {right Not for small things}
@lesson 👵 | One truth, one owner. | Read it, don't copy it. | Just ask Grandma
r: One truth, one owner, many readers.
j: Read it. Don't make your own copy.
p: We asked Grandma. She says: I'm still thirty! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
