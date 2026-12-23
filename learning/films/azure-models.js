LabFilm.kit("azure-models", `
# azure-models | 🍲 | Who needs / such a big pot?
@title 🍲 🥚
- You want to boil one egg. Do you take the biggest pot in town? {hop 1}
@stall
r: A team read the news: this new model is the best of all! {sign 🏆 The best of all!}
r: On Friday they changed to it. On Monday, the order numbers were missing. {sign Monday: order numbers missing}
j: But it won every test! How can it be worse?
p: The wedding pot is the best in town. My one egg waited an hour. {table 🍲🥚}
@place 1 | 🏆 Public test | +📋 Your own test
- A public test asks other people's questions. {hot 1}
- It doesn't know your tickets or your order numbers. {no 1}
- So write your own questions, with the right answers. {show 2}
- This is your answer key. {ok 2} {sign Your answer key}
@map a 🧺 All models > b 📏 Must-haves > c 📋 Your test > d 🥚 Smallest
- First the must-haves. For example, where may the data go? {a>b many} {hot b}
- The models that are left take your test, several times. {b>c a few} {cool b}
- Some will pass. Look at their price and their speed. {c>d passed}
- Then take the smallest one. {ok d} {rule Not the best model: | the smallest that passes.}
@decide Two models pass your test | 📋
- Now you. A big model and a small one both pass. The big one is more famous. What do you do?
A Take the famous one = You'd pay more and wait longer for the same result. C is better: the small one.
B Use both, to be safe = Then you pay twice, and look after two. C is better: the small one.
C* The small one, with a note = Good choice! It does the job for less. And the note says why you chose it.
@compare 👍 You get | 🧾 You pay
- You pay less, and people wait less. {left Lower cost} {left Faster answers}
- But you must write a good test, and keep it fresh. {right A good test}
- Every model also has an end date. Then you test again. {right Test again later}
@lesson 🍲 | Test with your own questions. | The smallest that passes wins. | One egg, one small pot
r: Don't trust the headline. Trust your own test.
j: And from those that pass, take the smallest.
p: The wedding pot can wait for a wedding! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
