LabFilm.kit("rag-chunking", `
# rag-chunking | 😂 | Half a joke, / and nobody laughs
@title 😂 ✂️
- Tell only the first half of a joke. Nobody laughs. Documents have the same problem. {hop 1}
@stall
r: A lawyer asked our assistant about a contract. It quoted clause 12.1, very sure. {sign 📄 Clause 12.1}
r: But the exception stood in clause 12.3. It never arrived. {sign ❓ Where is 12.3?}
j: Then we need a cleverer model!
p: If you tell me half a joke, does a clever man laugh? {table 😂✂️}
@map a 📄 Contract > b ✂️ Cut > c 🔎 Search > d 🤖 Model
- Before the search, every document is cut into pieces. They're called chunks. {a>b text} {hot b}
- The model sees only the pieces that the search finds. {b>c chunks} {c>d 12.1}
- Our cut came after 1,000 letters, in the middle of clause 12. {no b} {sign Cut after 1,000 letters}
@place 📏 By size | +📑 By headings | +🧩 With labels
- So don't cut by size first. {no 1}
- Follow the headings and clauses. Then each piece keeps its meaning. {show 2} {ok 2}
- And write on each piece: title, version, start date. {show 3} {bubble 3 Version 2}
@decide Small pieces are found easily, but say little | 🔎
- Now you. A small piece matches the question well. What does the model get?
A Only the small piece = Then the exception may be missing again. C is better: find small, but hand over the whole section.
B The whole contract = That's too much to read, and costs more. C is better: find small, hand over the section.
C* The section around it = Good choice! Small pieces are easy to find, and the section tells the whole story.
@compare 😂 The whole joke | 🧾 It costs
- The answer now gets the rule with its exception. {left Rule and exception} {left Clear labels}
- But bigger sections cost more, and cutting well needs tests with real questions. {right More text to read} {right Tests with questions}
- Remember this. {rule Cut along the headings, | not through the middle.}
@lesson 😂 | Cut along the headings. | Find small, hand over the section. | Tell the whole joke
r: Cut along the headings, and label each piece.
j: Find the small piece, but hand over the whole section.
p: And never stop a joke before the end. My guests are still waiting! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
