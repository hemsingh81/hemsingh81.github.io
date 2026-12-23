LabFilm.kit("azure-how-ai-thinks", `
# azure-how-ai-thinks | 🦜 | The parrot / that is always sure
@title 🦜 💬
- It speaks beautifully, and it's always sure. But does it know? {hop 1}
@stall
r: Sameer asked the new AI helper about a warranty. {sign How long is the warranty?}
r: It answered at once, with a number of years. The document has 40 pages, and that number isn't there. {sign 📄 40 pages, no such number}
j: Then it's broken. A computer can't just invent something!
p: My neighbour's parrot says good morning at midnight. It sounds very sure. {table 🦜🌙}
@map a 💬 See > b 🤖 Model > c 💬 You ; b > +d 💬 Tomorrow
- A language model has read a huge amount of text. It learned which word often comes next.
- You write: see. It thinks: you. {a>b see} {b>c you}
- Then it asks again: what comes next? Tomorrow! {show d}
- So it writes likely words. It doesn't look anything up. {hot b} {sign Likely isn't the same as true}
@map q 🙋 Question > m 🤖 Model > r 💬 Answer ; +f 📄 Your page > m
- Without your facts, it fills the hole with something likely. {q>m warranty?} {no r}
- So give it the right page, together with the question. {show f} {f>m facts}
- Now the likely words are also the true ones. {ok r}
- But still check the answer. {rule It predicts words. | You bring the facts.}
@decide The helper invents a warranty | 📄
- Now you. The helper gives a wrong number of years, and sounds sure. What do you do?
A Write: please don't lie = It didn't lie. It just doesn't have the fact. B is better: give it the page.
B* Give it the warranty page = Good choice! Now it reads the number, and you can check it.
C Ask it: are you sure? = It may say yes, and still be wrong. B is better: give it the page.
@compare 👍 Good at | ⚠️ Not alone
- It's great at writing, shortening and translating. {left Writing} {left Translating}
- For facts, it needs your documents and a check. {right Facts} {right Exact numbers}
@lesson 🦜 | It writes the likely next word. | Sounding sure is no proof. | Give the parrot a clock
r: A model writes what's likely, piece by piece.
j: So a confident answer can still be wrong.
p: Next time I'll show the parrot a clock! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
