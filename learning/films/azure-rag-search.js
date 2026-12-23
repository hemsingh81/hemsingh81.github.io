LabFilm.kit("azure-rag-search", `
# azure-rag-search | 📖 | The exam / with the open book
@title 📖 🎓
- In this exam, you may open the book. Isn't that much better than guessing? {hop 1}
@stall
r: Priya asked if the warranty covers her noisy fan. {sign Does the warranty cover it?}
r: The AI helper wrote: yes, for 5 years! The real warranty is 2 years. {sign It said 5. The truth is 2.}
j: Then we must teach the model all our documents.
p: My niece writes nice answers, even when she hasn't read the book. {table 👧📖}
@map q 🙋 Question > s 🔎 Search > p 📄 Pages > m 🤖 Model
- The model never read your manuals. So your code opens the book first.
- It searches your own documents for this question. {q>s warranty?} {hot s}
- It finds the best pages, and gives them to the model. {s>p find} {p>m read this}
- The model answers from these pages. This is called RAG. {ok m} {sign RAG: find first, then answer}
@place | 📄 Which page? | +✅ Is it there? | +🤷 Not found
- The answer must say which page it comes from. {hot 1}
- Your code checks that this page was really there. {cool 1} {show 2}
- And if no page fits, it says: not found. That's a good answer too. {show 3}
- And search only what this user may read. {rule No page, | no promise.}
@decide The book has no answer | 🤷
- Now you. A customer asks something, and no page has the answer. What should the helper do?
A* Say: I can't find that = Good choice! It's honest, and a person can help the customer now.
B Give a friendly guess = The customer would believe it, and be angry later. A is better: say it honestly.
C Show the nearest page = It's about something else, and that confuses people. A is better: say it honestly.
@compare 👍 You get | 🧾 You pay
- When a rule changes, you change the document, not the model. {left Fresh answers} {left A page for each}
- But the books need care. Clean them, and cut them into good pieces. {right Clean documents}
- And test the search and the answers separately. {right Two tests}
@lesson 📖 | First find the page, then answer. | Not found is a good answer. | Open the book, then talk
r: First find the right page, then answer from it.
j: And when there's no page, say so.
p: My niece opens the book now. Her answers are shorter, and true! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
