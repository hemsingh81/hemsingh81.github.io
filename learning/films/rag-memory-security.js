LabFilm.kit("rag-memory-security", `
# rag-memory-security | 🎁 | Don't tell uncle / about the surprise
@title 🎁 🤫
- You plan a surprise party. One uncle can't keep a secret. What do you tell him? {hop 2}
@stall
r: A manager asked our assistant a simple question. The answer spoke of closing 14 stores. {sign 🏬 14 stores will close?}
r: That was a secret plan. He should never see it. {sign 🤫 A secret plan}
j: Let's tell the model: please don't talk about secrets!
p: My uncle promises that too. Every time! {table 🎁🤫}
@map a 🧑 Manager > b 🔎 Search > c 🤖 Model ; b > +d 🗂️ Documents
- The model knows nothing about your company. It only gets what the search brings. {a>b question} {b>c pages}
- So the search must know who is asking. {show d} {hot b}
- It looks only at pages that this person may open. {b>d may he?} {ok b}
@place 1 | 🏢 Own company | +👥 Own groups | +📄 Pages
- First comes the wall between customers. Nobody sees another company's pages. {ok 1}
- Then come the groups. Is he in the leaders' group? No. {show 2} {no 2}
- Only then come the pages. The secret plan isn't there. {show 3} {bubble 3 No secret here}
@decide The list of groups can't be loaded | 👥
- Now you. You can't check this person's groups at the moment. What does the search do?
A Show everything = Then a secret can come out again. B is better: no check, no protected pages.
B* Refuse, and say so = Good choice! When you can't check, you say no. It's a short wait, not a leak.
C Let the model decide = The model would already have the secret. B is better: refuse before it gets there.
@compare 🔒 Safe | 🧾 It costs
- Now a secret can't slip out, because the model never had it. {left Secrets stay outside} {left Easy to test}
- But rights change, and the index learns it later. Measure that delay. {right Rights change late} {right Test it often}
- Remember this. {rule Check inside the search, | not after it.}
@lesson 🎁 | Ask first: who is asking? | Filter inside the search. | Don't tell uncle
r: Ask who is asking, before you search.
j: What the model never gets, it can never tell.
p: So my uncle hears about the party when the cake is cut! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
