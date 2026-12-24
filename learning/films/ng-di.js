LabFilm.kit("ng-di", `
# ng-di | 🐷 | The second / piggy bank
@title 🐷 🐷
- One piggy bank is full. The other one is empty. Which one do you open? {shake 2}
@scene office night | Rohan, Angular developer
Rohan: Friday evening, and one test is still red. {sign 🔴 One red test}
- He adds one line. {sign 🟢 Green}
- A colleague reads the line, and says yes. {sign 👍 Approved}
Rohan: Done! Is that pizza? {table 🍕🍕} {hop rohan}
- It all looks right. And it goes to the customers. {look rohan}
@scene home | Geeta, loyal customer
Geeta: A phone, a charger, a case and a screen protector. Four things! {sign 🛒 4 items}
- She presses the button to pay. {clear}
Geeta: One? Only the phone? {sign 🧾 1 item} {shake geeta}
- A second ago, she saw all four. {dark}
@map a 💳 Checkout > b 🛒 Cart one ; c 📄 Cart page > b ; c > +d 🛒 Cart two
- Each page asks Angular for the cart. The nearest one wins. {a>b cart?} {c>b cart?}
- The new line put a second cart next to the cart page. {show d} {cut c>b} {c>d cart?}
- Her three things went in there. And nobody got an error. {hot d} {sign No error message}
@stall
p: My daughter saves in one piggy bank, and opens the other. Then she cries: thief! {table 🐷🐷}
j: And nobody took anything. There were just two!
@decide Where does the cart live? | 🛒
- Now you. Many pages need the cart. Where do you put it?
A On every page = Then every page has its own cart. C is better: once, at the top.
B On the cart page = That was the line from Friday. C is better: once, at the top.
C* Once, at the top = Good choice! Every page looks up, and finds the same cart.
@scene office | Rohan, Angular developer ; Pooja, Angular developer
Rohan: My new test asks: do both pages have the same cart? {sign 🟢 The same cart}
Pooja: Sometimes you want two of a thing. Then do it on purpose. {look pooja}
- And ask it before the pizza comes. {rule How many will there be, | and who shares them?}
@lesson 🐷 | One cart, at the top. | A second one only on purpose. | Which piggy bank?
r: One cart, at the top, for everybody.
j: And if something is empty, I ask: is there a second one?
p: My daughter now has one piggy bank. It's still empty. But now we know why! {hop thing}
- On the page, you follow Geeta's charger into the second cart.
`);
