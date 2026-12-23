LabFilm.kit("ng-di", `
# ng-di | 🐷 | The second / piggy bank
@title 🐷 🐷
- One piggy bank is full. The other one is empty. Which one do you open? {shake 2}
@stall
r: On Friday evening our test was green. On Saturday, customers found an empty cart. {sign 🛒 Empty!}
j: Somebody deleted everything!
r: No. Nothing was deleted. {sign Nothing was deleted}
p: My daughter saves in one piggy bank, and opens the other. Then she cries: thief! {table 🐷🐷}
@map a 🔝 Top line > b 🛒 Shared cart ; c 📄 Cart page > b ; c > +d 🛒 Second cart
- A part of the page doesn't build its own cart. It asks Angular for it. {a>b cart?} {c>b cart?}
- That's called dependency injection. Angular looks nearby first, then higher up. {hot c} {sign The nearest one wins}
- But somebody had listed the cart again, near the page. So a second one was made. {show d} {cut c>b} {c>d cart?}
@place 🛒 Cart one | 🛒 Cart two
- The customer put her things into one cart. {bubble 1 All here!}
- The other part of the page looked into the second one. {bubble 2 Empty} {shake 2}
- And there was no error. Each cart worked well, alone. {sign No error message}
@decide Where do you list the cart? | 🛒
- Now you. Many parts of the page need the cart. Where do you list it?
A In every part = Then every part gets its own cart. C is better: once, at the top.
B Where it's used first = Then only the parts below share it. C is better: once, at the top.
C* Once, at the top = Good choice! Everybody looks up, and everybody finds the same cart.
@compare 🏠 At the top | 📍 Lower down
- At the top, everybody shares one. {left One for all} {left Cart, sign-in}
- Lower down, each part gets its own. Sometimes you want that. {right Own copy for each} {right Its own data only}
- So the place isn't a detail. {rule Where you list it | decides who shares it.}
@lesson 🐷 | One copy, at the top. | A second one only on purpose. | Which piggy bank?
r: One copy, at the top, for everybody.
j: And when something is empty, I ask: is there a second one?
p: My daughter now has one piggy bank. It's still empty. But now we know why! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
