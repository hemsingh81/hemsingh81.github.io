LabFilm.kit("de-vector-pipelines", `
# de-vector-pipelines | 🏷️ | One new price tag, / the whole shop painted
@title 🏷️ 🎨 🏪
- One price is new. So the man paints the whole shop again. Every night! {hop 2}
@stall
j: Our chatbot is so friendly. It knows every tent!
p: Does it also know today's price? {table 🏷️🎨}
@scene office | Nikhil, AI engineer ; Nisha, platform lead
- A customer asks for a tent for two. The bot says: 189. {sign 🤖 It costs 189}
- The shop page says 159, the same evening. {sign 🏕️ It costs 159}
Nikhil: 215 people want the difference back. {num 215 | customers}
Nisha: And tonight's copy isn't ready. It has been running for 30 hours. {clear} {table ⏳}
Nikhil: It was made for 2,000 products. Now we have 400,000. {look nikhil}
@map a 📦 Catalogue > b 🔢 Numbers > c 🔎 Search copy > d 🤖 Chatbot
- The bot doesn't read the shop. It reads a copy, with texts turned into numbers. {a>b texts} {b>c numbers}
- The price was inside the text. And everything was made again, every night. {no c} {c>d old price}
@decide One price changes today | 🏷️
- Now you. The price is new, the description is the same. What do you update?
A* Only the price = Good choice! The price gets a small field of its own. It's new in minutes.
B The whole copy, every night = Then it's old again by noon. A is better: only the price.
C Nothing, until the weekend = Then customers see old prices for days. A is better: only the price.
@bars Text for the AI, in millions a day | Before = 840 = 840 | +After = 2.1 = 2.1
- This much text went to the AI, every night. {hot 1}
- Now only changed texts go. {show 2} {sign 400 times less}
@scene office | Rekha, privacy lead ; Nikhil, AI engineer
Rekha: The tent that we took back is gone from the chat. Finally! {sign 🏕️ Gone}
Nikhil: Every delete now sends a note, too. {table 🗑️📝}
Rekha: And if a note gets lost?
Nikhil: Then we find it at night. We compare the copy with the shop. {sign 📋 A check every night}
- {rule Don't make it all again. | Send only what changed.}
@lesson 🏷️ | Send only what changed. | A delete is a change too. | Leave the paint alone
r: Send only what changed.
j: And a delete is a change too.
p: New price, new tag. The painter can finally sleep! {hop thing}
- On the page, a recalled tent leaves the search in 2 minutes. Watch every step.
`);
