LabFilm.kit("rag-context-engineering", `
# rag-context-engineering | 👵 | Grandmother / never said that
@title 👵 💬
- As grandmother always said! But did she really say it? Somebody should ask her. {bubble 1 Me? Never!}
@stall
r: A lawyer asked a bot about a contract. It named clause 14.2 as its source. {sign Source: clause 14.2}
r: But the contract had only thirteen clauses. {sign Only 13 clauses}
j: Then we write in the prompt: never invent things!
p: My nephew promises that every day. Then he says grandmother allowed the sweets. {table 👵🍬}
@place | 🙏 Promise | 🔎 Check
- A sentence in the prompt is only a promise. The model wants to help, and may still invent. {shake 1}
- We need a check. So our own code stands behind the model. {hot 2}
@map d 📄 Contract > m 🤖 Model > c 🔎 Checker > u 👩 Lawyer
- The model gets pieces of the contract. Each piece has a number. {d>m pieces}
- It must answer with the number and the exact words. {m>c quote} {hot c}
- The code looks for these words in the contract. {c>d really there?}
- Found? Only then the lawyer sees the answer. {ok c} {c>u answer}
@decide The quote isn't in the contract | 🔎
- Now you. The code can't find the quote in the contract. What happens next?
A* One repair, then "I don't know" = Good choice! The model gets one more chance. After that, an honest "I don't know" is best.
B Show it with a warning = Busy people miss warnings, and trust the number. A is better: one repair, then "I don't know".
C Repair until it fits = That costs money, and it rarely works. A is better: one repair, then "I don't know".
@compare 📐 Right shape | ✅ Right facts
- A tidy answer isn't always a true one. {left Looks tidy} {right Is it true?}
- The model can fill every field, and still be wrong. {left All fields filled} {right Checked by code}
- The check takes some time, and sometimes the user gets no answer. {rule A quote counts | only when you find it.}
@lesson 👵 | A promise isn't a check. | Code looks for every quote. | Or: I don't know
r: A sentence in the prompt is only a wish.
j: So my code looks for every quote in the source.
p: And I call grandmother, before I give the sweets! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
