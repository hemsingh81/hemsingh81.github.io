LabFilm.kit("db-storage-internals", `
# db-storage-internals | 📷 | One new photo / in a full album
@title 📷 📚
- Your album is full, and sorted by name. Now comes a photo that belongs in the middle. {hop 1}
@stall
r: Flash sale at ShopScale. The checkout hangs, but the processor isn't even full. {sign Slow, but not busy}
j: Then what is the database doing?
r: It's moving old orders, to make room for new ones. {sign Moving old orders}
p: Like my mother with her photo album. One new baby, and she sorts all night! {table 📷👶}
@map o 🛒 New order > p 📄 Full page > n 📄 New page ; p > l 📒 Log
- A table is stored in pages. Each has room for 8 KB, some dozens of rows.
- Each order had a random number, so it belonged somewhere in the middle. {o>p in here!} {hot p}
- The page is full. So half of the rows move to a new page. {p>n half} {shake p}
- And all of it goes into the log, the diary of changes. {p>l all of it} {hot l}
@place | 📒 Log 100% | 📄 Page 58% full
- At 900 orders per second, the diary couldn't keep up. {shake 1} {num 900 | orders per second}
- And the pages were nearly half empty. That wastes memory. {hot 2}
- A bigger server hardly helped. {rule Everything lives in pages, | and the log comes first.}
@decide Which number does a new order get? | 🔢
- Now you. You can choose the number that sorts the table. Which one do you take?
A A random one = Then each order lands in the middle, and pages split again. C is better: a number that grows.
B The customer's name = Names are long, they change, and they land in the middle too. C is better: a number that grows.
C* A number that grows = Good choice! Each new order goes to the end. Short, and it never changes.
@compare 🎲 Random | 📈 Growing
- Random numbers cost you three times. {left Pages split} {left Half-empty pages} {left Long keys everywhere}
- A growing number fills page after page. Very big systems can get a queue at the end. {right Full pages} {right Queue at the end}
@lesson 📷 | Data lives in pages. | Random numbers split them. | Add at the end
r: Data lives in pages, and random numbers split them.
j: A growing number puts new rows at the end.
p: So I told my mother: new babies, last page! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
