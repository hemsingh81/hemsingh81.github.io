LabFilm.kit("db-indexing", `
# db-indexing | 📖 | The cookbook / that only says: page 212
@title 📖 👆
- You look for a recipe. The list at the back only says: page 212. {hop 2}
@stall
p: I look for rice in the list. Then I turn to the page. Wrong dish! Back to the list. {table 📖🍚}
j: And how many dishes with rice are there?
p: Yesterday, we ate at midnight. {sign Dinner at midnight}
@scene desk | Kiran, on-call SRE ; Amit, checkout lead
Kiran: People open My orders, and wait six seconds. {sign Tuesday, 11:20} {table 📱}
Amit: But it uses an index! That's a sorted list, for finding things fast.
Kiran: Then why does it read 1.6 million pages? {look kiran}
- For three orders. {dark}
@map q 📱 App > i 📇 Index > t 🗄️ Table
- The index is sorted by status. It doesn't know whose order it is. {hot i}
- So the database walks to the table, and looks. {i>t whose?}
- Somebody else's. Back to the list. {i>t whose?} {shake t}
- 500,000 walks. {num 500,000 | walks for 3 orders}
@decide What do you build for My orders? | 📇
- Now you. The page must be fast again. What do you build?
A* One list for this question = Good choice! Sorted by shopper and date, and it carries all that the page shows.
B An index on every column = Then each new order must be written in all of them. A is better: one list for this question.
C A bigger server = It walks faster, but it still walks 500,000 times. A is better: one list for this question.
@bars Pages read | Before = 1612407 = 1.6 million | +After = 5 = 5
- Before, a mountain of pages. {hot 1}
- Now, five. {show 2} {sign No more walks}
@scene office | Vikram, CTO ; Rahul, senior DBA
Vikram: Great! So why don't we index everything?
Rahul: Every index is a copy. Each new order must be written into it. {table 📇📇📇}
- They try it. With eleven indexes, the nightly import is 40 percent slower. {sign 🐌 40 percent slower}
Rahul: Reading got cheap. Saving pays for it. {rule Start from the question, | not from the table.}
@lesson 📖 | Sort it by the question. | Carry what the page shows. | Every copy costs
r: Sort the list by what you ask.
j: And let it carry the answer, so nobody has to walk.
p: So write the recipe there, not only the page number! {hop thing}
- On the page, there are eleven indexes. Only six may stay.
`);
