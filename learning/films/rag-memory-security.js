LabFilm.kit("rag-memory-security", `
# rag-memory-security | 🎁 | Don't tell uncle / about the surprise
@title 🎁 🤫
- You plan a surprise party. And one uncle can't keep a secret. {hop 2}
@scene desk | Pankaj, support operations
- A shop manager talks to the assistant. It's the seventh question. {sign Question 7}
Pankaj: Now it asks: which contract do you mean? They said it at the start! {look pankaj}
- It forgets what you tell it. That's only embarrassing. {sign It forgets}
@scene office | Vikram, technical chief ; Shweta, security lead
- A week later, Vikram's phone rings. {sign 📞 10:05}
Vikram: A manager asked a normal question. The answer spoke of closing 14 stores. {sign 🏬 14 stores will close?}
Shweta: That's a secret plan. Who else has seen it? {look shweta}
- Nobody has an answer. {dark}
@stall
j: Let's tell the model: please don't talk about secrets!
p: My uncle promises that too. Every time! {table 🎁🤫}
@map a 🧑 Manager > b 🔎 Search > c 🤖 Model ; b > +d 🗂️ Pages
- The search brought all pages. A check afterwards should take the secrets out. {b>c all pages}
- One morning, the check couldn't load the rights. So it let everything through. {no b}
- Now the search asks first: what may this person open? {show d} {b>d may they?} {ok b}
@decide The list of rights doesn't load | 👥
- Now you. It's nine o'clock, and the search can't check this person's rights. What does it show?
A Everything, as before = Then a secret can come out again. B is better: public pages only.
B* Public pages, and says so = Good choice! When you can't check, you show less. It's less helpful, but nothing leaks.
C The model decides = Then the model has the secret already. B is better: public pages only.
@scene office | Vikram, technical chief ; Shweta, security lead
Vikram: It says: some pages aren't available now. People will complain. {sign 🔒 Not available now}
Shweta: Let them complain. Nobody reads a secret. {rule Check inside the search, | not after it.}
@lesson 🎁 | First ask: who is asking? | Search only what they may open. | Don't tell uncle
r: First ask who is asking. Then search.
j: What the model never gets, it can never tell.
p: So my uncle hears about the party when we cut the cake! {hop thing}
- On the page, you hide a secret word yourself, and hope that it never comes back.
`);
