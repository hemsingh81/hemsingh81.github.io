LabFilm.kit("rag-fundamentals", `
# rag-fundamentals | 📖 | The exam / with an open book
@title 📖 ✏️
- An exam, and the book may stay open. That's the best kind of exam! {hop 1}
@stall
r: A customer asked: can I delete this folder? The AI said: yes, it's safe. {sign Yes, it's safe}
r: But files were waiting in that folder. Delete it, and they're gone. {sign Files gone}
j: Did the AI read our manual wrong?
p: Maybe it never saw the book. My son also answers very nicely then. {table 📖✏️}
@map q 🙋 Question > s 🔍 Search > m 🤖 AI > a 💬 Answer ; b 📖 Manual > s
- Right. The AI knew many things, but not this manual.
- So first, we search our own manual for the useful pages. {q>s question} {b>s pages}
- The AI gets the question and the pages, and answers from them. {s>m pages} {m>a answer}
- This is called RAG: first find, then answer. {sign First find, then answer}
@place 1 | 📖 Manual | ✂️ Pieces | 🗄️ Store
- Before the first question, we prepare the book. We cut it into small pieces. {1>2 cut}
- Then we store them by meaning, so the search finds them fast. {2>3 store}
@decide The manual says nothing about the question | 🤷
- Now you. The search finds nothing useful. What should the AI say?
A A friendly guess = It sounds good, and somebody may lose their files. C is better: say that it isn't there.
B Something from another page = Then the source looks right, but the answer is wrong. C is better: say that it isn't there.
C* I can't find this = Good choice! An honest gap is safer than a confident guess.
@compare 🔬 Small pieces | 📜 Big pieces
- How big should a piece be? Small ones match exactly, but the text around them is missing. {left Exact match} {left Little around it}
- Big ones keep the text, but the match is less clear. {right More text} {right Less clear}
- So test the size with real questions. That takes time. {rule First find the page, | then answer from it.}
@lesson 📖 | Find the page, then answer. | Show where it came from. | "I can't find it" is fine
r: First find the right page, then answer from it.
j: And always show the source.
p: So my son may open the book. But he must open the right page! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
