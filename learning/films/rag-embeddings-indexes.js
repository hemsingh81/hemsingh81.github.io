LabFilm.kit("rag-embeddings-indexes", `
# rag-embeddings-indexes | 💺 | My seat / in another cinema
@title 🎟️ 💺
- Your ticket has a seat number. But it belongs to the cinema next door. {hop 1}
@stall
r: One Monday, German users got strange answers. They asked about notice periods, and got data protection. {sign The wrong clauses}
r: Nothing was down. There were no errors at all. {sign No errors}
j: No errors? Then the search must be fine!
p: I found my seat number, too. But in the wrong cinema. A lady was sitting there! {table 🎟️🍿}
@map t 📄 Text > m 🤖 Model > p 📍 Map
- A model turns each text into a list of numbers. It's like a seat on a map of meaning. {t>m text} {m>p seat}
- Texts that mean the same sit close together. {hot p}
@map a 📄 Papers > n 🆕 New model > x 🗺️ New map ; q 🙋 Question > o 🤖 Old model > y 🗺️ Old map
- The team gave the German papers a new model. {a>n German} {n>x new seats}
- But the questions still used the old one. {q>o question} {o>y old seat}
- Two models draw two different maps. The same numbers mean different places. {no x} {no y}
@decide A better model arrives. Millions of texts are stored | 🆕
- Now you. You want to change to a better model. How do you do it?
A Only new texts use it = Then two maps are mixed in one place. B is better: a second index, and then you switch.
B* Build a second index, then switch = Good choice! All texts get new seats first. You compare, switch, and keep the old one for a while.
C Only the questions use it = Then the questions look on the wrong map. B is better: a second index, and then you switch.
@compare 👍 You get | 🧾 You pay
- Now texts and questions share one map. {left One map for all} {left A way back}
- But all texts go through the model again, and you keep two indexes for a time. {right All texts again} {right Two indexes}
- So write the model's name on every list of numbers. {rule One model, one map. | Never mix two.}
@lesson 💺 | Each model draws its own map. | Texts and questions: same model. | Write its name on it
r: Every model draws its own map of meaning.
j: So texts and questions must use the same model.
p: And I read the name of the cinema, before I sit down! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
