LabFilm.kit("azure-rag-search", `
# azure-rag-search | 📖 | The exam / with the open book
@title 📖 🎓
- In this exam, you may open the book. But can you find the right page? {hop 1}
@scene home | Geeta, customer
- Geeta's air purifier rattles. She has asked one question. {sign 💬 Is my fan covered?}
Geeta: An answer! Yes, the fan is covered for 2 years. {sign ✅ Covered for 2 years}
Geeta: And here's the page. I can read it myself! {sign 📖 Manual, section 7.1} {hop geeta}
- But the first draft of this answer was very different. {dark}
@scene desk | Pankaj, support agent ; Kavya, support lead
Pankaj: A friendly draft. The fan is covered for 5 years. {sign ✉️ Covered for 5 years}
Kavya: Stop! Since when do we give 5 years? {shake kavya}
- One more click, and it's a promise. {alarm}
@stall
j: Why did the helper write 5?
r: It never read our manual. It wrote what sounds right. {sign It never read the manual}
p: Like my niece in her exam! {table 👧🎓}
@map q 💬 Question > s 🔎 Search > p 📄 Pages > m 🤖 Model
- So now, our code opens the book first. It searches our own documents. {q>s fan?} {hot s}
- It gives the best pages to the model. {s>p find} {p>m read this}
- The model answers only from these pages. This is called RAG. {ok m} {sign RAG: find first, then answer}
@decide The book has no answer | 🤷
- Now you. A customer asks something, and no page has the answer. What should the helper do?
A* Say: I can't find that = Good choice! It's honest, and a person can help the customer now.
B Give a friendly guess = That's how we got the 5 years. A is better: say it honestly.
C Show the nearest page = It's about something else, and that confuses people. A is better: say it honestly.
@scene desk | Pankaj, support agent ; Kavya, support lead
Pankaj: A new draft. This time with a sentence from the manual. {sign 📖 Covered for 2 years}
Kavya: And is that sentence really in there? {look kavya}
- The code has already checked it. {rule No page, | no promise.}
@lesson 📖 | First find the page, then answer. | Not found is a good answer. | Open the book, then talk
r: First find the right page, then answer from it.
j: And when there's no page, say so.
p: My niece opens the book now. Her answers are shorter, and true! {hop thing}
- On the page, you cut the manual into pieces, like a cake.
`);
