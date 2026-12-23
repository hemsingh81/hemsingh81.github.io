LabFilm.kit("ng-interview-tier1", `
# ng-interview-tier1 | 🐑 | Excuse me, / which sheep are you?
@title 🐑 🐑 🐑
- Three sheep, and all look the same. Which one came home yesterday? {shake 2}
@stall
r: A favourite interview question is about lists. Why does Angular want a word called track? {sign Why track?}
j: Because without it, there's an error!
r: True. But they want to know why. What does Angular do with a list? {sign What happens to a list?}
p: My cousin has sheep. He can't tell one from the other. Every evening, he thinks they're all new! {table 🐑🐑🐑}
@place 📄 Row | 📄 Row | 📄 Row
- A page shows a list of products. Then the list comes again from the server. {hop 1 2 3}
- Without a name tag, Angular doesn't know the rows. {bubble 2 Who am I?}
- So it throws them away, and builds all of them again. {no 1 2 3} {sign All built again}
@map a 🗄️ Server > b 🏷️ Track > c 📱 Screen
- With track, you tell Angular how to know each row. {a>b new list} {hot b}
- Same tag, same row. It just stays on the screen. {b>c only the changes} {ok c}
@decide What's the name tag? | 🏷️
- Now you. How should Angular know a product in the list?
A By its place in the list = One new product at the top, and every place is different. B is better: its number.
B* By its product number = Good choice! The number stays the same, wherever the product stands.
C By its name = Two products can have the same name. B is better: each number exists only once.
@compare 💬 Short answer | 🔎 Then more
- In the interview, begin with a short answer. {left In 20 seconds} {left Rows need a name tag}
- Then say why, and give a real example. {right Rows are used again} {right A real example}
- For the list, keep this. {rule Give each row a tag | that never changes.}
@lesson 🐑 | Short answer first. | Then the why, and an example. | Name tags for sheep
r: Give a short answer first. Then the why.
j: Track is the name tag, so rows can stay.
p: My cousin now has tags on his sheep. One of them isn't even his! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
