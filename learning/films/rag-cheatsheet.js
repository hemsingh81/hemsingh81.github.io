LabFilm.kit("rag-cheatsheet", `
# rag-cheatsheet | 🍅 | A kind note / brings no tomatoes
@title 📝 🍅
- You can write the cook a beautiful note. But are there tomatoes in the kitchen? {hop 2}
@compare 📝 We tell the bot | 💬 The answer
- Please be exact! {left Please be exact} {right Wrong}
- Please check it twice! {left Please check it twice} {right Still wrong}
- You are the best expert in the world! {left You're the best!} {right Wrong, but proud}
@scene desk | Pankaj, head of support ; Anjali, search engineer
- A customer has one error code, and nothing works. {sign ERR-9042B} {table 📞}
Pankaj: The bot is very friendly. But it talks about another problem. {look pankaj}
Anjali: And what did the search find?
- Nobody has looked. {dark}
Anjali: Here. The right article is in place nine. The bot only gets the first five. {dark off} {num 9 | and only 5 go to the bot}
@map q 🙋 Question > s 🔍 Search > m 🤖 Model > a 💬 Answer
- The model reads only what the search brings. {q>s code} {hot s}
- And the right article never arrived. {cut s>m} {no a}
@stall
j: So all our nice words went to the wrong place!
p: My cook had no tomatoes. I wrote him a very kind note. The soup was still white! {table 📝🍲}
@decide Another answer is wrong | 🤔
- Now you. Tomorrow, another answer is wrong. What do you check first?
A The words of the prompt = Nice words can't replace a missing article. C is better: look at the search.
B A bigger model = It would read the same wrong articles. C is better: look at the search.
C* What the search found = Good choice! If the right text isn't there, repair the search.
@place 1 | 🧠 By meaning | +🔤 Exact words | +🧐 Second look
- The old search knows only the meaning. That's place nine. {hot 1} {bubble 1 Place 9}
- Now it looks for the exact words, too. Place four! {show 2} {bubble 2 Place 4}
- And a careful second look puts it first. {show 3} {bubble 3 First!}
@scene desk | Pankaj, head of support ; Anjali, search engineer
Pankaj: That's the right article! {hop pankaj} {table 📞📄}
- The second look takes a little time, on every question. {rule First look at the search, | then at the prompt.}
@lesson 🍅 | The model reads what it gets. | Is the right text missing? | Repair the search
r: The model can only read what the search brings.
j: So first I look there, and then at my words.
p: And I buy tomatoes before I write to the cook! {hop thing}
- On the page, you calculate place four by hand. Bring a pencil.
`);
