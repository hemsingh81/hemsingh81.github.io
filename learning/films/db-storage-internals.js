LabFilm.kit("db-storage-internals", `
# db-storage-internals | 📷 | One new photo / in a full album
@title 📷 📚
- The album is full, and sorted by name. Now one more photo belongs in the middle. {hop 1}
@scene home night | Geeta, shopper ; Sonu, shopper
Geeta: I pressed Pay. Now a little circle turns. {sign Friday, sale night} {table 📱🎧}
Sonu: Perhaps the shop is full?
Geeta: How can a shop in my phone be full? {look geeta}
- She presses Pay again. So does everybody else. {dark}
@bars How full is it? | Processor = 70 = 70% | +Log = 100 = 100%
- The processor still has time. {hot 1}
- But the log is full. That's the diary of all changes. {show 2} {hot 2}
@map o 🎧 Her order > p 📄 Full page > +n 📄 New page ; p > l 📒 Log
- Orders live on pages, about forty on each.
- Geeta's order has a random number. It belongs in the middle of a full page. {o>p in here!} {shake p}
- So half of the rows must move out. {show n} {p>n half}
- And every move goes into the diary. {p>l all of it} {no l}
@stall
p: That's my mother with her photo album! One new baby, and she moves photos all night. {table 📷👶}
r: One new row, and about twenty old ones move. {sign 1 new, 20 moved}
@decide Which number sorts the orders? | 🔢
- Now you. One number decides where a new order goes. Which one do you take?
A A random one = Then it lands in the middle, and pages split again. C is better: a number that grows.
B The merchant's number = Many orders have the same one, and they land in the middle too. C is better: a number that grows.
C* A number that grows = Good choice! Each new order goes to the end, and no old row moves.
@place | 📄 Full page | 📄 Full page | +📄 Last page
- Now Geeta's order goes to the end. {show 3} {hot 3}
- Only the last page gets busy, when very many come at once. {bubble 3 One by one!}
- But nobody has to move out. {ok 3} {rule Add at the end, | and nobody has to move.}
@lesson 📷 | Rows live in pages. | Random numbers split them. | Add at the end
r: Rows live in pages, and random numbers split the pages.
j: A growing number puts the new row at the end.
p: I told my mother: new babies, last page! {hop thing}
- On the page, you follow one order from Pay down to the disk.
`);
