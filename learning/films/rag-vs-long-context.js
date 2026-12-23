LabFilm.kit("rag-vs-long-context", `
# rag-vs-long-context | 📰 | Don't learn / the newspaper by heart
@title 📰 🧠
- Somebody learns today's newspaper by heart. Very good! And tomorrow? {hop 1}
@stall
r: A company has 50,000 documents. The boss asked: why don't we train the AI on them? {sign 50,000 documents}
j: Yes! Then it knows everything, and we need no search.
p: My neighbour learned the train times by heart. Then the times changed. He's still waiting! {table 🚉🧠}
@place | 🧠 Train it | 📚 Send it all | 🔍 Look it up
- There are three ways. You can train the model on your papers. {hop 1}
- You can send all the papers with every question. {hop 2}
- Or you search, and send only the right pages. {hop 3}
@map p 📰 New facts > i 🗂️ Index > a 💬 Answer ; t 🧠 Trained AI > b 💬 Old answer
- Facts change. With a search, you change the page, and the next answer is new. {p>i new page} {i>a new} {ok a}
- A trained model still says the old thing, and it sounds sure. {t>b old} {no b}
- And 50,000 documents don't fit into one question. They're about 814 times too big. {num 814 | times too big}
@decide Prices change every week. Users want to see the source | 🏷️
- Now you. A bot answers questions about prices. They change every week. Which way?
A Train it every week = It takes long, and it can't show the page. B is better: search and send the right page.
B* Search, and send the page = Good choice! The answer is fresh, and everyone can see where it came from.
C Send all papers = It's slow, and you pay for every page. B is better: search and send the right page.
@compare 🔍 Searching | 🧠 Training
- So does training have a job? Yes. It teaches a style or a format. {left Facts} {right Style and format}
- And one long contract with many questions? Send all of it. {left Sources}
- But a search is one more part to build, and it can miss a page. {left Can miss a page} {rule Look up the facts, | train the style.}
@lesson 📰 | Facts change, so look them up. | Training teaches a style. | Fresh page, fresh answer
r: Facts change, so keep them outside the model.
j: Training is for how it speaks, not for what it knows.
p: I read the newspaper. Then I wrap the snacks in it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
