LabFilm.kit("de-vector-pipelines", `
# de-vector-pipelines | 🏷️ | One new price tag, / the whole shop painted
@title 🏷️ 🎨 🏪
- One price is new. So the man paints the whole shop again. Every night! {hop 2}
@stall
r: Our chatbot said: this tent costs 189. The shop page said 159. {sign 🤖 189 or 🏕️ 159 ?}
j: So the bot invented a price?
r: No. It read an old copy. The new one wasn't ready after thirty hours. {sign ⏳ Thirty hours, not ready}
p: When my price is new, I change the tag. I don't paint the stall! {table 🏷️🎨}
@map a 📦 Catalogue > b 🔢 Numbers > c 🔎 Search copy > d 🤖 Chatbot
- The bot searches in a copy. There, all texts are turned into numbers. {a>b texts} {b>c numbers}
- Every night, the whole copy was made again. {num 400,000 | products, every night}
- With 2,000 products, that was fine. Now it's too slow, and the bot reads old prices. {no c} {c>d old price}
@decide One price changes today | 🏷️
- Now you. The price is new, the description is the same. What do you update?
A* Only the price = Good choice! The price is a small field of its own. It's new in minutes.
B The whole copy, every night = It's too slow, and old again by noon. A is better: only the price.
C Nothing, until the weekend = Then customers see old prices for days. A is better: only the price.
@place 1 | 🏷️ Price | +📝 Description | +🗑️ Deleted item
- Prices change often. So they're plain fields, not part of the text.
- Each text gets a fingerprint. Is it the same as before? Then there's no work. {show 2} {ok 2}
- And a deleted product needs a clear note, or it stays for ever. {show 3} {bubble 3 Take me out!}
@compare 🏷️ It helps | 🧾 It costs
- Prices are fresh, and only 6,100 pieces a day need new numbers. {left Fresh in minutes} {left 6,100 pieces a day}
- But small updates can miss something. So compare copy and shop every night. {right More parts to watch} {right A check every night}
- The copy is only a copy. {rule Don't make it all again. | Send only what changed.}
@lesson 🏷️ | Send only what changed. | A delete is a change too. | Leave the paint alone
r: Send only what changed.
j: And a delete is a change too.
p: New price, new tag. And the painter can finally sleep! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
