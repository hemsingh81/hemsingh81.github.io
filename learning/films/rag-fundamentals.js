LabFilm.kit("rag-fundamentals", `
# rag-fundamentals | 📖 | The exam / with an open book
@title 📖 ✏️
- An exam, and the book may stay open. What can still go wrong? {hop 1}
@stall
p: My son answers every question at once, very nicely. Then I look into his book! {table 📖✏️}
r: An AI does that, too. It has never seen your book. And it doesn't tell you.
@scene desk | Pankaj, head of support
- Ten past nine. A customer asks: can I delete this folder? {table 📁} {sign 📁 Can I delete it?}
- The AI is quick and friendly: yes, it's safe. {sign ✅ Yes, it's safe}
Pankaj: Stop! In our program, files are still waiting in there! {shake pankaj}
- Delete the folder, and they're gone. {dark}
Pankaj: How do we make it read our manual first? {dark off} {look pankaj}
@map q 🙋 Question > s 🔍 Search > m 🤖 AI > a 💬 Answer ; b 📖 Manual > s
- Like this. First, we search our own manual. {q>s folder?} {b>s pages}
- The AI gets the question and the right pages. {s>m pages}
- Only then, it answers. This is called RAG. {m>a answer} {sign First find, then answer}
@place 1 | 📖 140 pages | +✂️ 300 pieces | +🎯 The best 4
- The manual has 140 pages. Nobody wants to send them all. {hot 1}
- So at night, it's cut into about 300 pieces. {show 2} {1>2 cut}
- And each question gets only the best four. {show 3} {2>3 search}
@decide The search finds only monthly plans | 🤷
- Now you. A customer has a yearly plan, and wants a refund. The search finds only monthly plans. What does the AI say?
A* I can't confirm that = Good choice! Then a person looks, and nobody gets a wrong promise.
B The rule for monthly plans = It looks right, with a real source, and it's wrong. A is better: say it openly.
C A friendly guess = It sounds good, and the customer gets the wrong refund. A is better: say it openly.
@scene desk | Pankaj, head of support
- The folder again. This time: no, files are waiting. See page 87. {sign ❌ No. Page 87}
Pankaj: Page 87. And it's really there! {hop pankaj} {table 📁📖}
- But a new manual needs a new night, or the answer is old. {rule First find the page, | then answer from it.}
@lesson 📖 | Find the page, then answer. | Show where it came from. | "I can't find it" is fine
r: First find the right page, then answer from it.
j: And show the page, so that everybody can check.
p: So my son may open the book. But please, the right page! {hop thing}
- On the page, fifteen lines of code do all this. Find out what they forget.
`);
