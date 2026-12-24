LabFilm.kit("rag-vs-long-context", `
# rag-vs-long-context | 📰 | Don't learn / the newspaper by heart
@title 📰 🧠
- Somebody learns today's newspaper by heart. Very good! And tomorrow? {hop 1}
@scene office | Sunita, chief executive ; Vikram, technical chief ; Pankaj, head of support ; Shweta, security lead
Sunita: Why do we need a search? Let's train the model on all our files! {sign 50,000 files}
- It's a fair question. Nobody answers. {dark}
Vikram: Or do we send all the files, with every question? {dark off} {sign Or send everything?}
Pankaj: But my articles change every week. {look pankaj}
Shweta: And not everybody may read everything. {look shweta}
@place | 🧠 Train it | 📚 Send it all | 🔍 Look it up
- So there are three ways: train it, send it all, or look it up. {hop 1 2 3}
- Send it all? The files don't fit into one question. {no 2} {num 814 | times too big}
@time 11:00 ⚠️ Advice changes | +11:35 🔍 Search is new | +Weeks later 🧠 Model is new
- At eleven, some advice for a device changes. It's urgent. {hot 1}
- With a search, the new advice is there at 11:35. {show 2} {1>2 35 min}
- Training takes days or weeks. {show 3} {no 3}
@stall
p: My neighbour learned the train times by heart. Then the times changed. {table 🚉🧠}
j: And now?
p: He's still waiting!
@decide New facts every week, and each needs a source | 🔍
- Now you. The files change every week, and people want to see the source. What do you do?
A* Search, and send the page = Good choice! Change the page, and the next answer is new. And everyone can see the source.
B Train it every week = It still can't show you the page. A is better: search, and send the right page.
C Send all the files = They don't fit, and you pay for each page. A is better: search, and send the right page.
@scene office | Sunita, chief executive ; Vikram, technical chief
Sunita: So nobody needs training? {look sunita}
Vikram: We do, but for the style. And one long contract, we send as a whole. {table 📄} {sign Three ways, three jobs}
Vikram: But a search is more work, and it can miss a page. {rule Look up the facts, | train the style.}
@lesson 📰 | Facts change, so look them up. | Training teaches a style. | Fresh page, fresh answer
r: Facts change, so keep them outside the model.
j: Training is for how it speaks, not for what it knows.
p: I read the newspaper. Then I wrap the snacks in it! {hop thing}
- On the page, two people ask one question and get two answers. Both are right.
`);
