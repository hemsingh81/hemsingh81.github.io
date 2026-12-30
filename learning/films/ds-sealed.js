LabFilm.kit("ds-sealed", `
# ds-sealed | 🔐 | Where is / the key?
@title 🔐 ❓
- A letter is locked. But who's holding the key? {hop 1}
@scene office night | Raju, builds the page ; Shweta, looks after security
- Raju has locked all the letters on his computer. {table 🔒💻}
Raju: Now I only see nonsense. Nobody can read them!
Shweta: And where's the key? {look shweta}
Raju: In a file. On the same computer.
- Nobody says a word. {dark}
@place | 💾 The disk | +🗄️ Database | +📱 The app | +👩 The reader
- Every lock is opened again somewhere. The question is: where?
- With a locked disk, the database reads everything. {show 2} {bubble 2 I can read it}
- With a key in the app, the app reads it. {show 3} {bubble 3 Me too}
- Only here, nobody in between can read it. {show 4} {ok 4}
@stall
p: I've got a piggy bank. Everybody may put something in. {table 🐷🪙}
j: And do they need a key for that?
p: No! Only I need one, to take it out. {table 🐷🔑}
@map a ✍️ Writer > b 🔒 Padlock ; b > c 🗄️ Database ; c > +d 👩 Reader
- So the writer shuts the letter with an open padlock. {a>b letter}
- The database only keeps it. {b>c ???}
- And the reader opens it with her own key. {show d} {c>d letter}
- Her key was never on Raju's computer. {rule Everybody may shut it. | One person opens it.}
@decide One person has the only key | 🔑
- The letters are safe now. What do you do today?
A* Copy the key = Good choice! Make two copies in two places, and try each one. If the only key is gone, the letters are gone, too.
B Lock it twice = Two locks don't help if you lose the key. A is better.
C Give it to Raju = Then he can read everything again. A is better.
@lesson 🐷 | Ask where the key is | Shutting needs no key | Opening does
r: A lock is as good as the place of its key.
j: And everybody may shut it!
p: Please do. There's room for more coins. {hop thing}
- On the page, somebody cleans a telephone a little too well.
`);
