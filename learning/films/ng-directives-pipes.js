LabFilm.kit("ng-directives-pipes", `
# ng-directives-pipes | 🐟 | Take the bones / out first
@title 🐟 🦴
- A fish is good food. But you don't give it to a child with the bones. {shake 2}
@compare 🐟 A fish | ✍️ A stranger's text
- We want both. The fish for dinner, and a seller who tells us the size. {left Good food} {right Good to know}
- But both can hide something small. {left Bones inside} {right Code inside}
@scene station | Geeta, loyal customer
Geeta: I only wanted to read about this wall mount. And now I must sign in again? {sign 🔑 Sign in again?}
Geeta: Hm. These letters look wrong. I don't type anything. {look geeta}
- She asks the shop: is this you? {sign 📩 Is this you?}
- It isn't. {clear} {dark}
- 37 other customers need a new password that day. {num 37 | new passwords}
@map a ✍️ Seller's text > b 🧼 Cleaner > c 📱 Page
- Angular has a cleaner, the sanitiser. The words go through, and code stays out. {a>b words + code} {b>c only words}
- But for this one text, the cleaner was switched off. {no b} {sign Cleaner: off}
@scene office | Rohan, Angular developer ; Simran, UX designer ; Pooja, Angular developer
Simran: My size table had colours. The cleaner took them out. {sign 🎨 No colours}
Rohan: And the top answer on the internet said: switch it off. So I did. {look rohan}
Pooja: That answer can fool anybody. Let's find a better one. {hop pooja}
@decide How do the colours come back? | 🎨
- Now you. Simran wants her colours. And nobody wants that box again. What do you do?
A Cleaner off for good sellers = This was a good seller. A stranger had the password. B is better: our own colours.
B* Words from them, colours from us = Good choice! The seller sends only words, and our page paints them.
C No texts from strangers = Then nobody knows if the thing fits. B is better: our own colours.
@scene station | Geeta, loyal customer
Geeta: Oh, a size table with colours. And nobody wants my password! {sign 🎨 Size table} {hop geeta}
- It was more work. The team paints every colour itself now. {rule Never switch the cleaner off | for other people's words.}
@lesson 🐟 | Other people's words: welcome. | The cleaner stays on. | First the bones
r: Other people's words are welcome. Their code isn't.
j: So the cleaner stays on, for everybody.
p: And never trust a fish that says: no bones, I promise! {hop thing}
- On the page, 48 prices never change. But something never stops calculating them.
`);
