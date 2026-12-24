LabFilm.kit("llmops-rag-eval", `
# llmops-rag-eval | 🎂 | Don't shout at the baker. / Look in the bag
@title 🎂 🧂 😖
- The cake is salty. Everybody looks at the baker. But was it the baker? {shake 1}
@map a ❓ Question > b 🔍 Search > c 📄 Pages > d 🤖 Model
- I'm late with my card. Do I pay a fee? A search looks for the right page. {a>b late fee?} {b>c pages}
- The model reads it, and says: no, the first time is free! {c>d read}
- It sounds good. It's wrong. {no d} {sign Who was it?}
@scene office | Seema, finance chief ; Nikhil, AI engineer ; Anita, head of engineering
Seema: 212 customers believed us, and then they had to pay. {table 🧾} {sign 212 customers}
- Nobody says a word. {dark}
Nikhil: I'll tell the model: take the newest page! {dark off}
Anita: Three of four answers are better now. And the fourth? {sign 3 of 4. Why?}
@stall
p: My brother's cake was salty, and I shouted at him. But I had bought the wrong bag! {table 🎂🧂}
j: So first look in the bag, and then at the baker?
@place 📚 Is it there? | 🔍 Was it found? | 🔝 High enough? | 🤖 Did it arrive?
- So follow the right page. Is it in the library? Did the search find it? {hot 1} {hot 2}
- Was it high in the list? Did it get to the model? {hot 3} {hot 4}
- The first no shows you the place. {rule Look for the first no. | Repair it there.}
@bars 50 wrong answers | The model = 10 = 10 | +Before it = 40 = 40
- They check 50 wrong answers. In ten, it was the model. {hot 1}
- And 40 went wrong before that. {show 2} {hot 2}
@decide The search didn't find the page | 🔍
- Now you. The right page is in the library. But the search didn't bring it. What do you do?
A Take a bigger model = A better baker, but the same salt. C is better: repair the search.
B Write a better prompt = The model still can't see the page. C is better: repair the search.
C* Repair the search = Good choice! Now the model can read the right page.
@scene office | Seema, finance chief ; Swati, evaluation lead
Swati: No old page gets through now. But people must mark the right pages, for 550 questions. {table 📄📄📄}
Seema: That's still better than my last bill. {hop seema}
@lesson 🎂 | Two makers: search and model. | Look for the first no. | First the bag, then the baker
r: Each answer has two makers: the search and the model.
j: Look for the first no, and repair it there.
p: Now my brother goes shopping, and I bake. It's worse! {hop thing}
- On the page, that wrong answer gets 5 out of 5 points. Find out why.
`);
