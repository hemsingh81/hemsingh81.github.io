LabFilm.kit("de-oltp-ingestion", `
# de-oltp-ingestion | 🍽️ | Dinner for the guest / who went home
@title 🍽️ 🧳
- Every evening, the hotel cooks for him. But he went home last week. {hop 1}
@stall
r: Our sales report had 3,100 orders too many. {sign 🧾 3,100 orders too many}
r: Customers had cancelled them, and the shop had deleted them. {sign 🗑️ Cancelled and deleted}
j: But we copy all changes, every hour!
p: Do you ask only who came? Or also who left? {table 🧳🚪}
@map a 🛒 Shop data > b 🔖 Bookmark > c 📊 Report copy
- The copy job keeps a bookmark: the time of the last change it copied. {hot b}
- Every hour it asks: which rows are newer? It copies only those. {a>b newer rows} {b>c newer rows}
- That's cheap. But a deleted row can't answer. It isn't there. {sign 🕳️ A deleted row can't answer}
- So the old order stays in the copy, for ever. {no c}
@decide A row is deleted in the shop | 🗑️
- Now you. How does the copy find out?
A Copy everything, every hour = That's correct, but too heavy for a big table. B is better: read the diary.
B* Read the database's own diary = Good choice! It writes down every change, and deletes too.
C Ask every minute = A deleted row still can't answer. B is better: read the diary.
@map a 🛒 Shop data > b 📖 Diary > c 📊 Report copy
- This is called change data capture. The database writes down: new, changed, deleted. {a>b deleted}
- The job reads it in the right order, and takes the row out. {b>c take it out} {ok c}
@compare 📖 It helps | 🧾 It costs
- You see deletes, and only changes travel. {left Sees deletes} {left Only changes travel}
- But old pages are thrown away. Keep them longer than your longest failure. {right Old pages go away} {right Someone must watch it}
- So choose well. {rule A bookmark sees who came. | The diary also sees who left.}
@lesson 🍽️ | A bookmark can't see deletes. | The diary can. | Ask who went home
r: A bookmark is fine, if rows are only added.
j: If rows can go away, read the diary.
p: Ask who went home! But slowly, please. I'm eating his dinner. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
