LabFilm.kit("why-ai", `
# why-ai | 🛕 | Left at the temple, sir! / He only arrived today
@title 🧍 🛕
- You ask for the way. He smiles and points left. But he's new here, too! {hop 1}
@scene office | Divya, product manager ; Kavita, architect
- Divya shows the new assistant for the fruit sellers. {table 💻🥭}
Divya: How long do I have to report damaged mangoes? {sign ⌨️ How long do I have?}
- The answer comes at once, and very friendly. {sign 💬 You have 7 days.}
Kavita: The contract says 24 hours. {look kavita}
- Nobody speaks. {dark}
@map s 🧑‍🌾 Seller > m 🤖 Model ; c 📄 Contract > m
- The model writes what sounds likely. Many shops give 7 days. {s>m how long?} {hot m}
- But it never saw our contract. {cut c>m} {no c}
@bars Text, in million tokens | The model reads = 1 = 1 | +Our contracts = 500 = 500
- So let it read everything? It can take 1 million tokens, small pieces of words. {hot 1}
- Our contracts have 500 million. {show 2} {hot 2}
@decide Every week, 500 contracts change | 📄
- Now you. How does the assistant get the right answer?
A Train the model on them = Next week, it's old again. And you can't take one seller's contract out. C is better: search first.
B Take a bigger model = It writes even nicer. But it still never saw the contract. C is better: search first.
C* Search first, then write = Good choice! The search brings the right page, and the model writes the answer from it.
@map s 🧑‍🌾 Seller > f 🔎 Search > m 🤖 Model ; c 📄 Contracts > f
- First, the search looks into the contracts. Only those that this seller may see. {s>f how long?} {c>f 24 hours}
- Then the model gets the page, and writes. This is called RAG. {f>m 24 hours} {ok m}
@scene office | Divya, product manager ; Nikhil, AI developer
Divya: Damaged mangoes, once more. {table 💻🥭}
- And the answer shows where it comes from. {sign 📄 24 hours. See your contract}
Divya: Can we stop training, then? {look divya}
Nikhil: For facts, yes. But we must keep the search fresh. {rule Search brings facts, | training teaches style.}
@lesson 🛕 | A model writes well. | Search brings it your facts. | Give the man a map
r: The model writes well, but it doesn't know your company.
j: So don't train it on facts. Search, and give it the page.
p: I gave that man a map. Now he points right, and he is right! {hop thing}
- On the page, you calculate why 1.3 million pieces need only 8 GB.
`);
