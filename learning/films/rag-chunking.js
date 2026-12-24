LabFilm.kit("rag-chunking", `
# rag-chunking | 😂 | Half a joke, / and nobody laughs
@title 😂 ✂️
- Tell only the first half of a joke. Nobody laughs. With a contract, it's worse. {hop 1}
@place 1 | 📄 The rule | +✂️ The cut | +📄 The exception
- A contract has a rule, clause 12.1. And it has an exception, clause 12.3.
- A program counts 1,000 letters. Then it cuts. {show 2} {shake 2}
- Now the exception is on another piece. Remember that piece. {show 3} {cool 3}
@scene desk | Rekha, legal expert ; Divya, head of product
- A customer's lawyer asks: our supplier leaked data. Is there a limit to what they pay? {table 📄💻}
Divya: The bot says yes. Clause 12.1. And the quote is exact. {sign ✅ Exact quote}
Rekha: Read me the first six words.
Divya: "Except as provided in clause 12.3." Oh. {look divya}
- Clause 12.3 was number 63 on the list. The bot never saw it. {num 63 | place of clause 12.3}
Rekha: Every word is true. And the answer is wrong. {dark}
@stall
j: Then we need a cleverer model!
p: If I tell you half a joke, does a clever man laugh? {table 😂✂️}
@decide A small piece fits the question well | 🔎
- Now you. Small pieces are easy to find, but they say little. What does the model get?
A Only the small piece = Then the exception may be missing again. C is better: find small, give the whole section.
B The whole contract = That's a lot to read, for every question. C is better: find small, give the whole section.
C* The section around it = Good choice! The small piece finds the place. The section tells the whole story.
@map q ❓ Question > s 🃏 Small piece > w 📖 Clause 12 > m 🤖 Model
- The question finds one small piece. {q>s} {hot s}
- The piece brings its whole family: the rule and the exception. {s>w} {w>m all of it} {ok m}
@bars Both clauses found (1 = always) | Before = 0.38 = 0.38 | +After = 0.89 = 0.89
- Rekha tests it with questions that need two clauses. Before, not even four of ten worked. {hot 1}
- Now it's nearly nine of ten. The model reads more text, and that has its price. {show 2} {sign 🧾 More text to read}
- So the headings decide, not a number of letters. {rule Cut along the headings, | not through the middle.}
@lesson 😂 | Cut along the headings. | Find small, give the whole section. | Tell the whole joke
r: Cut where the author made a break.
j: Find the small piece, but give the whole section.
p: And never stop a joke before the end. My guests are still waiting! {hop thing}
- On the page, one contract is cut in seven ways. Watch where clause 12.3 goes.
`);
