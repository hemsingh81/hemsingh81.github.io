LabFilm.kit("rag-hybrid-rerank", `
# rag-hybrid-rerank | 💊 | Almost / the right medicine
@title 💊 🤏
- Almost the right medicine is the wrong medicine. {shake 1}
@stall
p: I asked for a medicine with a long name. I got one with a similar name. And a smile! {table 💊🙂}
r: One Monday, our support bot did the same.
@scene desk | Pankaj, customer support ; Anjali, search engineer
- An update is out. A customer types one exact code. {sign ERR-9042B}
Pankaj: The bot says: install it again. With links to three real articles. {table 💻📄📄📄}
Anjali: And the article about this code?
Pankaj: Here. The first line is in bold. "Do not reinstall. It deletes your drafts." {look pankaj}
- By three o'clock, 11 customers have lost their work. {num 11 | customers without their drafts}
- Every source was real. {dark}
@compare 🧠 By meaning | 🔤 By words
- The bot searched by meaning. That's good when people use other words. {left Other words: fine}
- But two codes look like twins to it. The right page was ninth. The bot read five. {left Codes: all the same}
- Search by words understands nothing. But it finds the exact code. {right Meaning: no idea} {right Exact code: found}
@map q 🙋 Question > m 🧠 Meaning > l 📋 One list > r 🧐 Second look ; q > w 🔤 Words > l
- So now both search, and two lists become one. {q>m} {q>w} {hot l}
- Then a careful reader looks at the first 50 again, and keeps five. {l>r 50 pages} {ok r}
@decide The right page isn't among the 50 | 🔎
- Now you. The page isn't in the first 50 at all. What helps?
A A better second look = It only sorts what it gets. B is better: repair the first search.
B* Repair the first search = Good choice! Keep each code as one whole word. Then the search can find it.
C Ask the customer again = They gave the exact code already. B is better: repair the first search.
@bars Right page in the first five (1 = always) | Only meaning = 0.62 = 0.62 | +Both, then sorted = 0.88 = 0.88
- Anjali tests it with real questions. Before, about six of ten were fine. {hot 1}
- Now it's nearly nine. But every question waits a little longer. {show 2} {sign 🧾 The price: more time}
- {rule Meaning finds the topic, | words find the code.} You need both of them.
@lesson 💊 | Search by meaning and by words. | Then look at the best again. | The exact name, please
r: Search by meaning and by words, together.
j: Then a careful reader sorts the best ones.
p: And I write the name of my medicine on paper! {hop thing}
- On the page, you calculate why one rare code counts more than the word "error".
`);
