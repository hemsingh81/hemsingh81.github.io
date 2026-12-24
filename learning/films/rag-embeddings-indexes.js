LabFilm.kit("rag-embeddings-indexes", `
# rag-embeddings-indexes | 💺 | My seat / in another cinema
@title 🎟️ 💺
- Your ticket has a seat number. But it belongs to the cinema next door. {hop 1}
@map e 🙋 In English > s 🔎 Search > a 💬 Answer ; g 🙋 In German > s
- Monday morning. A question in English finds the right clause. {e>s} {s>a} {ok e}
- A question in German asks about payment. It finds a list of definitions. {g>s payment?} {s>a words} {no a}
@scene control | Manoj, platform lead ; Pankaj, customer support
Manoj: All lights are green. No errors. {sign 🟢 No errors}
Pankaj: My German users are angry.
Manoj: And the English ones?
Pankaj: Happy. All of them. {look pankaj}
- One language is wrong, and no machine says a word. {dark}
@stall
j: No errors? Then the search must be fine!
p: My seat number was fine, too. But I was in the wrong cinema. A lady was sitting there! {table 🎟️🍿}
@map t 📄 Texts > n 🤖 New model > x 🗺️ New map ; q 🙋 Question > o 🤖 Old model > y 🗺️ Old map
- A model gives every text a place on a map of meaning. {t>n} {n>x place}
- On Friday, the German texts got a new model. It was an experiment. {hot n}
- But the questions still used the old one. {q>o} {o>y place}
- Two models, two maps. The same numbers mean other places. {no x y}
@decide A better model for millions of texts | 🆕
- Now you. You want to change to a better model. How do you do it?
A* Build a second index, then switch = Good choice! All texts move first. Then you switch texts and questions together.
B Only new texts use it = Then two maps are mixed in one place. A is better: a second index, then switch.
C Only the questions use it = Then they look on the wrong map. A is better: a second index, then switch.
@scene control | Manoj, platform lead ; Anjali, search engineer
Anjali: Every list of numbers now has the name of its model. I'll send a wrong one. {sign 🏷️ Model name on each}
- A red light goes on. {alarm} {sign 🛑 Wrong model}
Manoj: At last! A light that isn't green. {hop manoj}
- So with a new model, every text must move. That takes days. {rule One model, one map. | Never mix two.}
@lesson 💺 | Each model draws its own map. | Texts and questions: same model. | Which cinema?
r: Every model draws its own map of meaning.
j: So texts and questions need the same model.
p: And I read the name of the cinema, before I sit down! {hop thing}
- On the page, Manoj has the next problem: 492 gigabytes must become 41.
`);
