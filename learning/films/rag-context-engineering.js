LabFilm.kit("rag-context-engineering", `
# rag-context-engineering | 👵 | Grandmother / never said that
@title 👵 💬
- As grandmother always said! But did she really? Somebody should ask her. {bubble 1 Me? Never!}
@scene desk | Rekha, legal expert
- A customer asks the bot about a contract. The answer comes in three seconds. {table 📜}
- It sounds good, and it names its source. {sign Clause 14.2}
Rekha: Eleven. Twelve. Thirteen. {look rekha}
Rekha: And here it ends. There is no clause 14! {sign Only 13 clauses} {shake rekha}
- The customer has seen it, too. Nobody says a word. {dark}
@stall
j: Then we write in the prompt: never invent things!
p: My nephew promises that every day. Then he says: grandmother allowed the sweets! {table 👵🍬}
@map d 📜 Contract > m 🤖 Model > c 🔎 Checker > u 👩 Reader
- A promise isn't enough. So our own code stands behind the model. {hot c}
- Each piece of the contract gets a number. {d>m C-2041}
- The model must give the number, and the exact words. {m>c quote}
- Are these words really there? The code looks. {c>d really there?}
- Only then the reader sees the answer. {ok c} {c>u answer}
@decide The quote isn't in the contract | 🔎
- Now you. The code can't find the quote in the contract. What happens next?
A Show it with a warning = Busy people miss warnings, and trust the number. B is better: one repair, then "I don't know".
B* One repair, then "I don't know" = Good choice! The model gets one more chance. After that, "I don't know" is honest.
C Repair until it fits = That costs money, and it rarely works. B is better: one repair, then "I don't know".
@scene desk | Rekha, legal expert ; Divya, product head
- Six weeks later, Rekha asks the same question again. {table 📜}
Rekha: Clause 11.4. And look, it's really there! {sign Clause 11.4 ✅} {hop rekha}
Divya: But some people get no answer now. {look divya}
Rekha: That's better than a wrong one. {rule A quote counts | only when you find it.}
@lesson 👵 | A promise isn't a check. | Code looks for every quote. | Or: I don't know
r: A sentence in the prompt is only a wish.
j: So my code looks for every quote in the source.
p: And I call grandmother, before I give the sweets! {hop thing}
- On the page, a contract renews on 30 February. Find out who notices.
`);
