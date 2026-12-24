LabFilm.kit("ng-forms", `
# ng-forms | 🥛 | One glass of sugar. / But which glass?
@title 🥛 🎂
- Grandma's recipe says: one glass of sugar. My glass is bigger than hers. What a cake! {big 1} {shake 2}
@scene home | Lata, seller in Munich
- Her first day in the new shop. She sells an espresso machine. {table ☕💻}
Lata: The price, with a dot and a comma. As we all write it here. {sign 1.299,00}
- No red message. The form is happy. {sign 1.299,00 ✅}
@bars One espresso machine, in euros | Her price = 1299 = 1,299 | +In the shop = 1.30 = 1.30
- She wants 1,299 euros. {hot 1}
- The shop sells it for 1.30. {show 2} {shake 2}
- In half an hour, 23 people buy one. {sign 23 machines sold}
@scene office | Anjali, payments lead ; Rohan, junior developer
Anjali: 23 refunds, one by one. What did the seller do wrong? {look anjali}
Rohan: Nothing. We read her price the English way. {sign 1.299 ✋ ,00}
- At the comma, our form stopped reading. {dark}
@stall
p: Grandma's glass is tiny. She never told me. I never asked! {table 🥛🎂}
@map a ✍️ She types > b 🌍 Her country > c 🧾 Cents > d 🏪 Shop
- So first the form asks: how do people write prices there? {a>b 1.299,00} {hot b}
- Then it keeps whole cents. No dot, no comma. {b>c 129900} {ok c}
- And it shows her the price once more. {c>d 129900} {ok d}
@decide She types 1,299. Is that small or big? | ❓
- Now you. She types one, comma, two nine nine. In Germany, that's unclear. What does the form do?
A* Ask her to check = Good choice! One short question, and the price is right.
B Take 1.30 = Then we sell it for 1.30 again. A is better: ask her.
C Take the big price = Perhaps that's right. But you're guessing with her money. A is better: ask her.
@scene office | Anjali, payments lead ; Rohan, junior developer
Anjali: And the server? Does it believe the form?
Rohan: No. It checks everything again. {rule Read it the way she writes it. | If you're not sure, ask.}
@lesson 🥛 | She typed it right. | We read it wrong. | Whose glass is it?
r: The seller did nothing wrong. We read it with our own glass.
j: So I ask how she writes it, and I keep whole cents.
p: Now I bake with Grandma's glass. And she wants it back! {hop thing}
- On the page, people type six prices, and you guess what the form reads.
`);
