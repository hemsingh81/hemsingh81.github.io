LabFilm.kit("llmops-interview-tier1", `
# llmops-interview-tier1 | 🚆 | When does it leave? / The train is blue
@title 🚆 🟦
- You ask: when does the train leave? The man says: the train is blue. True! But it doesn't help. {hop 1}
@stall
r: This is a question from interviews. When is an AI answer good? {sign When is an answer good?}
j: Easy. When it's true!
r: A customer asked about the fee on her Platinum card. {sign 💳 What's my fee?}
r: The answer was: we review our fees every year. It was true, word for word. {sign We review fees every year}
p: I ask for onions, and he tells me the price of fish. {table 🧅🐟}
@compare 📄 Is it supported? | 🎯 Does it answer?
- So there are two checks. First: is it in our documents? This is groundedness. {left Look at the documents} {hot left}
- Second: does it answer the question? This is relevance. {right Look at the question} {hot right}
@place 🟦 Fees reviewed | 🎈 The fee is 0% | +✅ Fee + page
- One answer was true, but no help. Another one sounded helpful, but it was invented. {no 1} {no 2}
- A good answer passes both checks. {show 3} {ok 3}
@decide The right page was never found | 🔎
- Now you. The assistant answers wrongly. The right page was never found. What do you repair first?
A The writing model = It can't use a page that it never got. B is better: repair the search first.
B* The search = Good choice! First find the part that failed. Then repair only that.
C Everything at once = Then you don't know what helped. B is better: one part, the one that failed.
@map a ❓ Question > b 🔎 Search > c 📄 Pages > d 💬 Answer
- So check each step. Did the search find the right pages? {b>c pages?} {hot b}
- Then check the answer. It costs time, but you know where to look. {c>d supported?} {hot d}
- Ask two things: is it supported, and does it answer? {rule Is it supported? | And does it answer the question?}
@lesson 🚆 | True is only half. | Supported, and on the question. | Blue is not a time
r: True is only half of a good answer.
j: It must be supported, and it must answer the question.
p: The train is blue, yes. And now it's gone! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
