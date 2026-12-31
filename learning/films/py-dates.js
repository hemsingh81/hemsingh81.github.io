LabFilm.kit("py-dates", `
# py-dates | 🤵 | A suit from / the seventh of March
@title 🤵 📅 ❓
- A suit is lost in July. But the list says March. {hop 1}
@stall
p: I painted a six on a cup. Now a man wants cup nine. {table ☕6️⃣}
j: He's holding it upside down!
p: Yes! And both numbers look fine. {sign 6 or 9?}
@scene desk | Raju, has lost a suit ; Suresh, looks after lost things
- In Jaipur, a list hangs on the wall. All these things are too old, so they have to go. {table 📄📌}
Raju: A grey suit, from the seventh of March. Mine was the third of July. {sign 🤵 7 March}
Suresh: A three and a seven. A seven and a three! {hop suresh}
@place | 📄 07/03/2026 | +🌷 7 March | +🌧️ 3 July
- This is what Kota has written. {hot 1}
- The program reads the day first. So it's March. {show 2} {no 2}
- But Kota writes the month first. It was July! {show 3} {ok 3}
@scene desk | Nisha, data engineer ; Suresh, looks after lost things
Suresh: And there was no error?
Nisha: No. I looked for dates in the future. There were 0. {sign 0 from the future}
Nisha: The seventh of March is a possible day. So nobody noticed. {look nisha}
@decide Four rooms write their dates in different ways | 📅
- Now you. How do you read these dates?
A* One format for each room = Good choice! What doesn't fit gives an error, and you can ask.
B Let the program guess = It guesses for each line, and it doesn't tell you. A is better: one format.
C Always the day first = Then Kota is wrong again. A is better: one format for each room.
@map a 📄 Text > b 📏 One format > c 📅 Real date ; b > +d ✋ Error
- Give each room its own format. {a>b} {b>c}
- What doesn't fit stops here. That's a good error. {show d} {hot d}
- And now the dates can be counted. {rule Don't guess a date. | Ask how it was written.}
@scene warehouse night | Kavya, keeps the room in Kota
- But the suit is in a locked van, and the van leaves at seven.
Kavya: The driver has the key. But I have tape! {sign 📄 Nothing leaves today!}
@lesson 🤵 | A date in a file is only text | One format for each source | No error doesn't mean it's right
r: Ask each source how it writes its dates.
j: And a zero only says that I've found nothing yet.
p: I've painted a line under the six. {hop thing}
- On the page, you look into the pocket of the suit.
`);
