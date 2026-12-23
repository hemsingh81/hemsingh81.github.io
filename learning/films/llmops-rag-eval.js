LabFilm.kit("llmops-rag-eval", `
# llmops-rag-eval | 🎂 | Don't shout at the baker. / Look in the bag
@title 🎂 🧂 😖
- The cake is salty. Everybody looks at the baker. But was it the baker? {shake 1}
@stall
r: A customer asked a chat helper about a late fee. The answer sounded good, but it was wrong. {sign 💬 Friendly, but wrong}
j: I'd write a better prompt. That's the text that tells the model what to do.
r: They tried that. Three of four answers got better. But nobody knew why. {sign 3 of 4 are better. Why?}
p: My brother's cake was salty. I shouted at him. But I had bought the wrong bag! {table 🎂🧂}
j: So first ask: was it the shopper, or the baker?
@map a ❓ Question > b 🔍 Search > c 📄 Pages > d 🤖 Model
- Each answer has two makers. First, a search brings some pages. {a>b late fee?} {b>c pages}
- Then the model reads these pages, and writes the answer. {c>d read}
- Is the page wrong? Then the best model writes a wrong answer. {no c} {sign Wrong page, wrong answer}
@place 📚 Is it there? | 🔍 Was it found? | 🔝 High enough? | 🤖 Did it arrive?
- So follow the right page. Is it in the library? Did the search find it? {hot 1} {hot 2}
- Was it high in the list? Did it get to the model? {hot 3} {hot 4}
- The first no shows you the place. {rule Look for the first no. | Repair it there.}
@decide The search didn't find the page | 🔍
- Now you. The right page is in the library. But the search didn't bring it. What do you do?
A* Repair the search = Good choice! Now the model can read the right page.
B Write a better prompt = The model still can't see the page. A is better: repair the search.
C Take a bigger model = A better baker, but the same salt. A is better: repair the search.
@compare ✅ You get | 🧾 It costs
- You repair the right part, and you know why it works. {left The right repair} {left You know why}
- But you must save each step. And people must mark the right page for each test question. {right Save every step} {right Mark the right pages}
@lesson 🎂 | Two makers: search and model. | Look for the first no. | First the bag, then the baker
r: Each answer has two makers: the search and the model.
j: Look for the first no, and repair it there.
p: Now my brother goes shopping, and I bake. It's worse! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
