LabFilm.kit("pbi-story", `
# pbi-story | 🚌 | The map / without a van
@title 🗺️ 🚐 ❓
- A map with everything on it. Only one thing is missing: the place where you get on. {hop 1} {hop 2}
@scene office | Rohan, has drawn a map ; Kavya, stands at the counter
- Rohan has written down every word of the program. {table 🗺️🖍️} {sign Forty-one boxes}
Rohan: It's all on it! I've checked it twice.
Kavya: Then where's the van? {look kavya}
Rohan: Which van?
Kavya: The one that waited outside, with twelve rolls. And you ran into the street! {shake rohan}
@stall
j: But a van isn't Power BI!
p: I forget the names of my customers. But I know who spilled his tea! {table ☕💦}
r: You remember the trouble first. Then you remember what helped. {sign Trouble first}
@time 11:00 🚐 Van | +13:00 📞 Call | +16:00 🎫 Ticket | +18:00 ✍️ Signature
- So they write times on an old board from a bus station. At eleven, a van leaves. {hot 1}
- At one, somebody must phone the workshop. {show 2} {hot 2}
- At four, the ticket window closes. {show 3} {hot 3}
- And at six, somebody must sign. {show 4} {hot 4}
@map a ✍️ Typed > b 🧹 Cleaned ; b > c 🔗 Connected ; c > d 🧮 Calculated ; d > e 📊 Shown ; e > +f 👀 Read
- And each number has a way behind it, with six stops. {hot a} {a>b}
- It can go wrong at each stop. {hot c} {b>c} {c>d}
- On the page, it looks fine every time. {hot e} {d>e} {show f}
@decide Your number is too low, and there's no message | 📉
- Now you. Where do you begin to search?
A At the formula = It looks difficult, but often it's right. B is better.
B* At the end, and walk back = Good choice! First ask how old the copy is.
C Load everything again = You'd wait, and see the same number. B is better.
@scene office | Kavya, stands at the counter ; Rohan, has drawn a map
- The board has twelve lines, and there are eleven chapters. {sign 12:00}
Rohan: I'll cover the last one.
Kavya: Leave it. That one's mine! {hop kavya}
- {rule Look for your trouble. | Then get on there.}
@lesson 🚌 | Remember the trouble, not the word | A number has six stops | Start with one number that you know
r: Don't learn the whole map. Look for the line with your trouble.
j: And if I don't have any trouble?
p: Then start at eleven o'clock, with the van! {hop thing}
- On the page, you'll see what Kavya writes on the last line.
`);
