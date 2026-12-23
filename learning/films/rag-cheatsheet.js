LabFilm.kit("rag-cheatsheet", `
# rag-cheatsheet | 🍅 | A kind note / brings no tomatoes
@title 📝 🍅
- You can write the cook a beautiful note. But are there tomatoes in the kitchen? {hop 2}
@stall
r: A bot gave a wrong answer. The team changed its instructions, again and again. {sign Please answer correctly!}
j: Better instructions, better answers. That's right, isn't it?
p: My cook had no tomatoes. I wrote him a very kind note. The soup was still white. {table 📝🍲}
@map q 🙋 Question > s 🔍 Search > m 🤖 Model > a 💬 Answer
- The bot works in steps. First, a search finds passages in the documents. {q>s question} {hot s}
- Then the model reads only those passages, and writes. {s>m passages} {m>a answer}
- If the right passage never arrives, the model can't use it. {cut s>m} {no a}
@place 1 | 📚 All papers | 🔍 Best 50 | 🏅 Best 5
- A good search works in two rounds. The first takes 50 candidates, fast. {1>2 fast} {num 50 | candidates}
- The second reads them carefully, and keeps the best 5. {2>3 careful} {num 5 | go to the model}
@decide The answer is wrong. The model is waiting | 🤔
- Now you. An answer is wrong. What do you check first?
A The words of the prompt = Nice words can't replace a missing passage. C is better: look at what the search found.
B A bigger model = It would read the same wrong passages, for more money. C is better: look at what the search found.
C* What the search found = Good choice! If the right passage isn't there, you repair the search.
@compare 🔍 Passage missing | 📄 Passage was there
- Is the passage missing? Then repair the search. {left Repair the search}
- Was it there? Then look at the prompt and the model. {right Look at the prompt}
- You need real questions with known answers for this. That's work, but it ends the guessing. {rule First look at the search, | then at the prompt.}
@lesson 🍅 | The model reads what it gets. | Is the right passage missing? | Repair the search
r: The model can only read what the search brings.
j: If the passage is missing, I repair the search, not the note.
p: And I buy tomatoes, before I write to the cook! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
