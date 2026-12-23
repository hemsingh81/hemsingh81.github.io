LabFilm.kit("rag-hybrid-rerank", `
# rag-hybrid-rerank | 💊 | Almost / the right medicine
@title 💊 🤏
- At the chemist, almost the right medicine is the wrong medicine. {shake 1}
@stall
r: A program stopped with the error ERR-9042B. The support bot said: install it again. {sign ERR-9042B}
r: But that deleted people's drafts. The right article said: don't do that! {sign 11 customers lost drafts}
j: The bot searches by meaning. That's the clever way, no?
p: The chemist also understood me. I got something similar, with a similar name! {table 💊🤒}
@map q 🙋 Question > v 🧠 Meaning > l 📋 One list ; q > +w 🔤 Words > l
- Searching by meaning finds texts that say it in other words. {q>v error} {v>l similar}
- But a code has almost no meaning. The right article was only in place 9. {num 9 | only the first 5 count}
- So a second search looks for the exact words. {show w} {q>w ERR-9042B} {w>l exact!}
- Then both lists become one. A page that's high in both goes up. {ok l}
@place 1 | 📋 First 50 | 🧐 Careful look | 🏅 Best 5
- After that, a careful reader looks at the first 50. {1>2 50 pages}
- It keeps the best 5 for the bot. This is called reranking. {2>3 best 5}
@decide The right page isn't among the first 50 | 🔎
- Now you. The right page isn't even in the first 50. What helps?
A* Repair the first search = Good choice! For example, keep each code as one whole word. Then the search finds it.
B A better careful reader = It only sorts what it gets. The page isn't there. A is better: repair the first search.
C Ask the user again = The user gave the exact code already. A is better: repair the first search.
@compare 👍 You get | 🧾 You pay
- Now the bot finds meaning and codes. {left Finds meaning} {left Finds codes}
- But two searches and a careful look take more time. {right More time}
- So measure every step with real questions. {right More to measure} {rule Meaning finds the topic, | words find the code.}
@lesson 💊 | Search by meaning, and by words. | Then look carefully at the best. | A code must be exact
r: Search by meaning and by exact words, together.
j: Then let a careful reader choose the best few.
p: And I write the name of my medicine on paper! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
